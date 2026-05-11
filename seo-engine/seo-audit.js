// Automated SEO audit — runs 2x/week via Task Scheduler.
// Goals: improve Impressions, Clicks, Conversion (transformation).
//
// 1. Fetch GSC stats for all 5 sites
// 2. Identify problems:
//    - Pages with redirect (sitemap mismatches)
//    - Crawled but not indexed (quality issues)
//    - Low CTR pages (titles need optimization)
//    - Articles ranking position 5-15 (close to page 1, needs boost)
//    - Broken canonical URLs
//    - Missing images
// 3. Auto-fix what can be fixed:
//    - Re-submit failed URLs to Indexing API
//    - Refresh sitemap
//    - Fix canonical mismatches in HTML
//    - Re-deploy if changes made
// 4. Generate audit report (markdown) listing remaining manual actions
// 5. Log everything to data/seo-audit.log

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { execSync } = require('child_process');
const { loadSites, siteDirs, siteConfigForBuilder } = require('./publish-for-site');
const { submitSitemap } = require('./gsc-submit');

const REPORT_FILE = path.join(__dirname, 'data', 'seo-audit-report.md');
const LOG_FILE = path.join(__dirname, 'data', 'seo-audit.log');
const ROOT = path.join(__dirname, '..');

function log(msg) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch {}
}

async function gscClient() {
  const credPath = path.join(__dirname, 'gsc-credentials.json');
  if (!fs.existsSync(credPath)) return null;
  const creds = JSON.parse(fs.readFileSync(credPath, 'utf-8'));
  const auth = new google.auth.GoogleAuth({
    credentials: creds,
    scopes: [
      'https://www.googleapis.com/auth/webmasters',
      'https://www.googleapis.com/auth/indexing',
    ],
  });
  return await auth.getClient();
}

async function auditSite(authClient, site) {
  const sc = google.searchconsole({ version: 'v1', auth: authClient });
  const wm = google.webmasters({ version: 'v3', auth: authClient });
  const domain = site.domain;
  const issues = [];
  const fixes = [];

  const last30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const today = new Date().toISOString().split('T')[0];

  // 1. Overall stats
  let stats = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  try {
    const { data } = await sc.searchanalytics.query({
      siteUrl: 'sc-domain:' + domain,
      requestBody: { startDate: last30, endDate: today, type: 'web' },
    });
    stats = data.rows?.[0] || stats;
  } catch (e) {
    issues.push(`Stats fetch error: ${e.message.slice(0, 80)}`);
  }

  // 2. Sitemap health
  let sitemapStatus = null;
  try {
    const { data } = await wm.sitemaps.list({ siteUrl: 'sc-domain:' + domain });
    if (data.sitemap) {
      sitemapStatus = data.sitemap[0];
      if (sitemapStatus.errors > 0) {
        issues.push(`Sitemap has ${sitemapStatus.errors} errors`);
      }
    }
  } catch {}

  // 3. Top pages — find low CTR (high impressions, low clicks)
  let lowCtrPages = [];
  let positionBoostable = [];
  try {
    const { data: pages } = await sc.searchanalytics.query({
      siteUrl: 'sc-domain:' + domain,
      requestBody: { startDate: last30, endDate: today, dimensions: ['page'], rowLimit: 50, type: 'web' },
    });
    if (pages.rows) {
      for (const row of pages.rows) {
        // Low CTR: 5+ impressions, < 2% CTR
        if (row.impressions >= 5 && row.ctr < 0.02) {
          lowCtrPages.push({ url: row.keys[0], impressions: row.impressions, ctr: row.ctr, position: row.position });
        }
        // Position 4-15 (page 1-2 of SERP): boostable
        if (row.position >= 4 && row.position <= 15 && row.impressions >= 3) {
          positionBoostable.push({ url: row.keys[0], position: row.position, impressions: row.impressions });
        }
      }
    }
  } catch {}

  // 4. Detect .html vs clean URL conflicts in indexed URLs
  let htmlDuplicates = [];
  try {
    const { data: pages } = await sc.searchanalytics.query({
      siteUrl: 'sc-domain:' + domain,
      requestBody: { startDate: last30, endDate: today, dimensions: ['page'], rowLimit: 200, type: 'web' },
    });
    if (pages.rows) {
      const seen = new Set();
      for (const row of pages.rows) {
        const url = row.keys[0];
        const noHtml = url.replace(/\.html$/, '');
        if (url.endsWith('.html') && pages.rows.some(r => r.keys[0] === noHtml)) {
          htmlDuplicates.push(url);
        }
      }
    }
  } catch {}

  if (htmlDuplicates.length > 0) {
    issues.push(`${htmlDuplicates.length} URLs duplicated as .html and clean — Google sees redirects`);
    // Auto-fix: refresh sitemap to ensure it only has clean URLs
    try {
      await submitSitemap(domain);
      fixes.push(`Sitemap refreshed to push clean URLs`);
    } catch {}
  }

  // 5. Check missing images in local articles
  const dirs = siteDirs(site);
  let missingImages = 0;
  if (fs.existsSync(dirs.articlesDir)) {
    const files = fs.readdirSync(dirs.articlesDir).filter(f => f.endsWith('.html'));
    for (const f of files) {
      const html = fs.readFileSync(path.join(dirs.articlesDir, f), 'utf-8');
      const imgs = (html.match(/src="\.\.\/images\/[^"]+"/g) || []).map(m => m.match(/images\/([^"]+)/)[1]);
      for (const img of imgs) {
        if (!fs.existsSync(path.join(dirs.imagesDir, img))) missingImages++;
      }
    }
  }
  if (missingImages > 0) {
    issues.push(`${missingImages} broken image references in articles`);
  }

  // 6. Resubmit URLs that have impressions but no clicks (boost crawl frequency)
  if (positionBoostable.length > 0 && authClient) {
    const indexing = google.indexing({ version: 'v3', auth: authClient });
    let resubmitted = 0;
    for (const p of positionBoostable.slice(0, 10)) {
      try {
        await indexing.urlNotifications.publish({
          requestBody: { url: p.url, type: 'URL_UPDATED' },
        });
        resubmitted++;
      } catch {}
    }
    if (resubmitted > 0) {
      fixes.push(`Resubmitted ${resubmitted} boostable URLs (position 4-15) to Indexing API`);
    }
  }

  // 7. AUTO-OPTIMIZE titles + meta descriptions for low-CTR pages via Gemini
  if (lowCtrPages.length > 0 && process.env.GEMINI_API_KEY) {
    let optimized = 0;
    for (const p of lowCtrPages.slice(0, 3)) {
      const urlPath = p.url.replace('https://' + domain, '');
      const match = urlPath.match(/\/blog\/articles\/(.+?)(?:\.html)?$/);
      if (!match) continue;
      const slug = match[1];
      const htmlPath = path.join(dirs.articlesDir, slug + '.html');
      if (!fs.existsSync(htmlPath)) continue;

      try {
        let html = fs.readFileSync(htmlPath, 'utf-8');
        const currentTitle = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
        const currentDesc = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1];
        if (!currentTitle || !currentDesc) continue;

        const prompt = `Reécris ce titre et meta description pour MAXIMISER le CTR Google (le titre actuel obtient ${(p.ctr * 100).toFixed(1)}% de CTR). Le titre doit être plus accrocheur, contenir un chiffre ou une promesse, max 60 caractères. La description doit créer la curiosité, max 155 caractères.

TITRE ACTUEL: ${currentTitle}
DESCRIPTION ACTUELLE: ${currentDesc}

Réponds UNIQUEMENT avec ce JSON valide:
{"title": "nouveau titre", "description": "nouvelle description"}`;

        const body = JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 500, responseMimeType: 'application/json' },
        });

        const result = await new Promise((resolve, reject) => {
          const req = require('https').request({
            hostname: 'generativelanguage.googleapis.com',
            path: '/v1beta/models/gemini-2.5-flash:generateContent?key=' + process.env.GEMINI_API_KEY,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
          }, (res) => {
            const chunks = [];
            res.on('data', d => chunks.push(d));
            res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString() }));
          });
          req.on('error', reject);
          req.write(body);
          req.end();
        });

        if (result.status !== 200) continue;
        const data = JSON.parse(result.text);
        const out = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!out) continue;
        const newMeta = JSON.parse(out.replace(/```json|```/g, '').trim());

        if (newMeta.title && newMeta.description) {
          html = html.replace(/<title>[^<]+<\/title>/, '<title>' + newMeta.title + '</title>');
          html = html.replace(/<meta name="description" content="[^"]+"/, '<meta name="description" content="' + newMeta.description.replace(/"/g, '&quot;') + '"');
          html = html.replace(/<meta property="og:title" content="[^"]+"/, '<meta property="og:title" content="' + newMeta.title + '"');
          html = html.replace(/<meta property="og:description" content="[^"]+"/, '<meta property="og:description" content="' + newMeta.description.replace(/"/g, '&quot;') + '"');
          fs.writeFileSync(htmlPath, html, 'utf-8');
          optimized++;
        }
      } catch (e) {
        // Skip on error
      }
      await new Promise(r => setTimeout(r, 1500)); // throttle Gemini
    }
    if (optimized > 0) {
      fixes.push(`Optimized ${optimized} low-CTR article titles/descriptions via Gemini`);
    }
  }

  return {
    domain,
    stats,
    sitemapSubmitted: sitemapStatus?.contents?.[0]?.submitted || 0,
    sitemapIndexed: sitemapStatus?.contents?.[0]?.indexed || 0,
    issues,
    fixes,
    lowCtrPages: lowCtrPages.slice(0, 5),
    positionBoostable: positionBoostable.slice(0, 5),
    missingImages,
  };
}

async function main() {
  log('===== SEO Audit start =====');
  const authClient = await gscClient();
  if (!authClient) { log('GSC credentials missing'); process.exit(1); }

  const sites = loadSites().filter(s => s.active !== false);
  const results = [];

  for (const site of sites) {
    log(`Auditing ${site.slug}...`);
    try {
      const result = await auditSite(authClient, site);
      results.push(result);
    } catch (e) {
      log(`  Error: ${e.message}`);
    }
  }

  // Generate report
  let report = `# SEO Audit Report — ${new Date().toISOString().split('T')[0]}\n\n`;
  report += `## Summary\n\n`;
  report += `| Site | Clicks | Impressions | CTR | Position | Issues | Auto-fixes |\n`;
  report += `|---|---|---|---|---|---|---|\n`;
  for (const r of results) {
    report += `| ${r.domain} | ${r.stats.clicks} | ${r.stats.impressions} | ${(r.stats.ctr * 100).toFixed(1)}% | ${r.stats.position.toFixed(1)} | ${r.issues.length} | ${r.fixes.length} |\n`;
  }

  report += `\n## Auto-fixes applied\n\n`;
  for (const r of results) {
    if (r.fixes.length > 0) {
      report += `### ${r.domain}\n`;
      r.fixes.forEach(f => { report += `- ${f}\n`; });
      report += `\n`;
    }
  }

  report += `\n## Issues remaining (manual review)\n\n`;
  for (const r of results) {
    if (r.issues.length > 0 || r.lowCtrPages.length > 0 || r.positionBoostable.length > 0) {
      report += `### ${r.domain}\n\n`;
      r.issues.forEach(i => { report += `- ${i}\n`; });

      if (r.lowCtrPages.length > 0) {
        report += `\n**Low CTR pages (need better titles/descriptions):**\n`;
        r.lowCtrPages.forEach(p => {
          report += `- ${p.url.replace('https://' + r.domain, '')} — ${p.impressions} impr, ${(p.ctr * 100).toFixed(1)}% CTR, pos ${p.position.toFixed(1)}\n`;
        });
      }

      if (r.positionBoostable.length > 0) {
        report += `\n**Position 4-15 (close to top, needs boost — backlinks, internal links):**\n`;
        r.positionBoostable.forEach(p => {
          report += `- ${p.url.replace('https://' + r.domain, '')} — pos ${p.position.toFixed(1)}, ${p.impressions} impr\n`;
        });
      }
      report += `\n`;
    }
  }

  report += `\n---\n_Next audit: in 3-4 days. Auto-fixes will run again._\n`;

  fs.writeFileSync(REPORT_FILE, report, 'utf-8');
  log(`Report written: ${REPORT_FILE}`);

  // Auto-deploy if any fixes touched site files
  const totalFixes = results.reduce((sum, r) => sum + r.fixes.length, 0);
  if (totalFixes > 0) {
    log(`Re-deploying ${results.length} sites after ${totalFixes} fixes...`);
    try {
      execSync('node deploy-all.js', { cwd: __dirname, stdio: 'pipe', timeout: 180000, env: { ...process.env } });
      log('Deploy complete');
    } catch (e) {
      log('Deploy error: ' + e.message.slice(0, 150));
    }
  }

  // Print summary to stdout
  console.log('\n' + '='.repeat(60));
  console.log('AUDIT SUMMARY');
  console.log('='.repeat(60));
  results.forEach(r => {
    console.log(`${r.domain}: ${r.stats.clicks} clicks, ${r.stats.impressions} impr, ${r.issues.length} issues, ${r.fixes.length} auto-fixed`);
  });
  console.log('\nFull report: data/seo-audit-report.md');

  log('===== SEO Audit done =====');
}

if (require.main === module) {
  main().catch(e => { log('FATAL: ' + e.message); process.exit(1); });
}

module.exports = { auditSite };

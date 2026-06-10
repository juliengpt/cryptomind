// Publish ONE buyer-intent money page from money-topics-<slug>.json.
// Usage: node publish-money-page.js <site-slug> [topic-index]
//   - <site-slug>: e.g. epargne-ia
//   - [topic-index]: 0-based. If omitted, picks the next unwritten topic.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const fs = require('fs');
const path = require('path');
const https = require('https');
const { generateMoneyPage } = require('./llm-gemini');
const { extractParts } = require('./build-site-pages');
const { buildMoneyPage } = require('./build-money-page');

const ROOT = path.join(__dirname, '..');
const SITES_FILE = path.join(__dirname, 'sites.json');
const PEXELS_API_KEY = process.env.PEXELS_API_KEY;

function loadSites() { return JSON.parse(fs.readFileSync(SITES_FILE, 'utf-8')); }

function loadMoneyRegistry(slug) {
  const dir = path.join(__dirname, 'data', 'money-registries');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${slug}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : [];
}
function saveMoneyRegistry(slug, registry) {
  fs.writeFileSync(path.join(__dirname, 'data', 'money-registries', `${slug}.json`),
    JSON.stringify(registry, null, 2), 'utf-8');
}

function pexelsSearch(query) {
  return new Promise((resolve, reject) => {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=3&orientation=landscape&size=large`;
    https.get(url, { headers: { Authorization: PEXELS_API_KEY } }, (res) => {
      const chunks = [];
      res.on('data', d => chunks.push(d));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString()).photos || []); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}
function downloadFile(url, filePath) {
  return new Promise((resolve, reject) => {
    const follow = (u, redir = 0) => {
      if (redir > 5) return reject(new Error('Too many redirects'));
      https.get(u, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400) return follow(res.headers.location, redir + 1);
        if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
        const chunks = [];
        res.on('data', d => chunks.push(d));
        res.on('end', () => { fs.writeFileSync(filePath, Buffer.concat(chunks)); resolve(); });
      }).on('error', reject);
    };
    follow(url);
  });
}

async function downloadImages(slug, queries, imagesDir) {
  if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });
  const targets = [
    { key: 'hero', file: `${slug}.png` },
    { key: 'inline1', file: `${slug}-1.png` },
    { key: 'inline2', file: `${slug}-2.png` },
  ];
  let ok = 0;
  for (const t of targets) {
    try {
      const photos = await pexelsSearch(queries[t.key] || 'french finance modern');
      if (photos.length > 0) {
        const imgUrl = photos[0].src.landscape || photos[0].src.large;
        await downloadFile(imgUrl, path.join(imagesDir, t.file));
        ok++;
        console.log(`    [img] ${t.file}`);
      }
    } catch (e) {
      console.log(`    [img] ${t.key} error: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 400));
  }
  return ok;
}

async function main() {
  const slug = process.argv[2];
  const topicIdxArg = process.argv[3];

  if (!slug) { console.error('Usage: node publish-money-page.js <site-slug> [topic-index]'); process.exit(1); }
  if (!PEXELS_API_KEY) { console.error('PEXELS_API_KEY missing'); process.exit(1); }

  const site = loadSites().find(s => s.slug === slug);
  if (!site) { console.error(`Site not found: ${slug}`); process.exit(1); }

  const topicsFile = path.join(__dirname, `money-topics-${slug}.json`);
  if (!fs.existsSync(topicsFile)) { console.error(`Topics file missing: ${topicsFile}`); process.exit(1); }
  const topics = JSON.parse(fs.readFileSync(topicsFile, 'utf-8'));

  const registry = loadMoneyRegistry(slug);
  const existingSlugs = new Set(registry.map(r => r.slug));

  let topic;
  if (topicIdxArg !== undefined) {
    topic = topics[parseInt(topicIdxArg, 10)];
    if (!topic) { console.error('Topic index out of range'); process.exit(1); }
  } else {
    topic = topics.find(t => !existingSlugs.has(t.slug));
    if (!topic) { console.log('All money topics already written for this site.'); process.exit(0); }
  }

  console.log(`\n=== Money page for ${slug}: "${topic.title}" ===`);

  // 1. Generate via Gemini
  let page;
  try { page = await generateMoneyPage(site, topic); }
  catch (e) { console.error(`  LLM error: ${e.message}`); process.exit(1); }

  // Force slug + category from topic file (don't trust LLM)
  page.slug = topic.slug;
  page.category = topic.category || 'comparatifs';

  // 2. Download images (site root /images/, so ../images/ resolves from /comparatifs/)
  const siteDir = path.join(ROOT, 'sites', slug);
  const imagesDir = path.join(siteDir, 'images');
  console.log('  Downloading images...');
  const imgCount = await downloadImages(page.slug, page.imageQueries || {}, imagesDir);
  page.heroImage = imgCount > 0;
  page.heroAlt = page.title;

  // 3. Build HTML
  const now = new Date().toISOString();
  const indexPath = path.join(siteDir, 'index.html');
  const indexHtml = fs.readFileSync(indexPath, 'utf-8');
  const parts = extractParts(indexHtml);

  const pageObj = { ...page, generatedAt: now, readTime: Math.ceil((page.sections || []).reduce((s, sec) => s + (sec.content || '').split(/\s+/).length, 0) / 200) + ' min' };
  const html = buildMoneyPage({
    siteName: site.siteName, domain: site.domain, lang: site.lang || 'fr', parts,
    page: pageObj,
  });

  const outDir = path.join(siteDir, page.category);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${page.slug}.html`);
  fs.writeFileSync(outFile, html, 'utf-8');
  console.log(`  Wrote ${page.category}/${page.slug}.html`);

  // 4. Update registry
  registry.unshift({
    slug: page.slug,
    title: page.title,
    category: page.category,
    primaryKeyword: topic.primaryKeyword,
    intent: topic.intent,
    metaDescription: page.metaDescription,
    excerpt: page.tldr,
    readTime: pageObj.readTime,
    generatedAt: now,
    generatedBy: 'MoneyPage',
  });
  saveMoneyRegistry(slug, registry);
  console.log(`  Registry updated (${registry.length} pages total)`);

  // 5. Update sitemap
  try {
    const { buildSitemap } = require('./html-builder');
    const newsRegistry = (() => {
      try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'registries', `${slug}.json`), 'utf-8')); }
      catch { return []; }
    })();
    // Merge: blog articles + money pages (with their distinct paths)
    const moneyAsArticles = registry.map(r => ({
      slug: r.slug, generatedAt: r.generatedAt,
      _path: `${r.category}/${r.slug}`, // for buildSitemap to know it's not /blog/articles/
    }));
    // We can't directly customize buildSitemap's URL logic, so write a unified sitemap manually
    const allUrls = [
      `https://${site.domain}/`,
      `https://${site.domain}/blog/`,
      ...newsRegistry.map(a => `https://${site.domain}/blog/articles/${a.slug}`),
      ...registry.map(r => `https://${site.domain}/${r.category}/${r.slug}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls.map(u => `  <url><loc>${u}</loc><changefreq>weekly</changefreq><priority>${u === `https://${site.domain}/` ? '1.0' : (u.includes('/comparatifs/') || u.includes('/avis/') || u.includes('/guides/') ? '0.9' : '0.7')}</priority></url>`).join('\n')}
</urlset>`;
    fs.writeFileSync(path.join(siteDir, 'sitemap.xml'), xml, 'utf-8');
    console.log(`  Sitemap regenerated with ${allUrls.length} URLs`);
  } catch (e) {
    console.log(`  Sitemap update error: ${e.message}`);
  }

  console.log(`\n  URL: https://${site.domain}/${page.category}/${page.slug}`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

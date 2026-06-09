// Pull Google Search Console performance metrics for all sites.
// Requires the GSC service account (gsc-indexing@cryptomind-493312.iam.gserviceaccount.com)
// to be added as a User with at least "Restricted" access on each GSC property.
//
// Usage: node gsc-performance.js [days]
//   days defaults to 28.

const fs = require('fs');
const path = require('path');

const SITES_FILE = path.join(__dirname, 'sites.json');
const CRED_PATH = path.join(__dirname, 'gsc-credentials.json');

async function getClient() {
  const { google } = require('googleapis');
  const credentials = JSON.parse(fs.readFileSync(CRED_PATH, 'utf-8'));
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/webmasters.readonly'],
  });
  return google.searchconsole({ version: 'v1', auth: await auth.getClient() });
}

function isoDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function querySite(client, siteUrl, days) {
  const startDate = isoDate(days);
  const endDate = isoDate(1);

  // 1. Summary (total)
  let summary = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  try {
    const r = await client.searchanalytics.query({
      siteUrl,
      requestBody: { startDate, endDate, dimensions: [], rowLimit: 1 }
    });
    summary = r.data.rows?.[0] || summary;
  } catch (e) {
    return { error: e.message.slice(0, 120) };
  }

  // 2. Top queries
  let queries = [];
  try {
    const r = await client.searchanalytics.query({
      siteUrl,
      requestBody: { startDate, endDate, dimensions: ['query'], rowLimit: 10 }
    });
    queries = r.data.rows || [];
  } catch {}

  // 3. Top pages
  let pages = [];
  try {
    const r = await client.searchanalytics.query({
      siteUrl,
      requestBody: { startDate, endDate, dimensions: ['page'], rowLimit: 10 }
    });
    pages = r.data.rows || [];
  } catch {}

  return { summary, queries, pages };
}

async function main() {
  const days = parseInt(process.argv[2] || '28', 10);
  const sites = JSON.parse(fs.readFileSync(SITES_FILE, 'utf-8')).filter(s => s.active !== false);
  const client = await getClient();

  console.log(`# GSC Performance Report — last ${days} day(s)`);
  console.log(`Generated: ${new Date().toISOString()}`);
  console.log('');
  console.log('## Summary');
  console.log('');
  console.log('| Site | Property | Clicks | Impressions | CTR | Avg position |');
  console.log('|------|----------|-------:|------------:|----:|-------------:|');

  const results = {};

  for (const site of sites) {
    // Try sc-domain: form first (covers www + apex + http + https), fallback to https URL prefix.
    const candidates = [
      `sc-domain:${site.domain}`,
      `https://${site.domain}/`,
      `https://www.${site.domain}/`,
    ];
    let used = null;
    let r = null;
    for (const c of candidates) {
      r = await querySite(client, c, days);
      if (!r.error) { used = c; break; }
    }
    if (!used) {
      console.log(`| ${site.slug} | _all failed_ | – | – | – | – |`);
      results[site.slug] = { error: r?.error || 'no property accessible' };
      continue;
    }
    const s = r.summary;
    const ctr = ((s.ctr || 0) * 100).toFixed(2) + '%';
    const pos = (s.position || 0).toFixed(1);
    console.log(`| ${site.slug} | ${used} | ${s.clicks || 0} | ${s.impressions || 0} | ${ctr} | ${pos} |`);
    results[site.slug] = { property: used, ...r };
  }

  console.log('');

  // Per-site detail
  for (const site of sites) {
    const r = results[site.slug];
    if (!r || r.error) {
      console.log(`### ${site.slug}`);
      console.log('');
      console.log(`- ❌ ${r?.error || 'not accessible'}`);
      console.log(`- Add ${require(CRED_PATH).client_email} as User in GSC for ${site.domain}`);
      console.log('');
      continue;
    }
    console.log(`### ${site.slug} — ${r.property}`);
    console.log('');
    if (r.queries.length) {
      console.log('**Top queries:**');
      console.log('');
      console.log('| Query | Clicks | Impressions | CTR | Position |');
      console.log('|---|---:|---:|---:|---:|');
      for (const q of r.queries.slice(0, 10)) {
        console.log(`| ${q.keys[0]} | ${q.clicks} | ${q.impressions} | ${((q.ctr || 0) * 100).toFixed(1)}% | ${(q.position || 0).toFixed(1)} |`);
      }
      console.log('');
    } else {
      console.log('_No query data — site likely not ranking for any query in this window._');
      console.log('');
    }
    if (r.pages.length) {
      console.log('**Top pages:**');
      console.log('');
      for (const p of r.pages.slice(0, 5)) {
        console.log(`- ${p.clicks} clicks / ${p.impressions} imp / pos ${(p.position || 0).toFixed(1)} — ${p.keys[0]}`);
      }
      console.log('');
    }
  }
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });

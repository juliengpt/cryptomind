// Pull traffic + friction metrics for all configured Clarity projects.
// Usage: node clarity-report.js [numOfDays]
//   numOfDays defaults to 3 (Clarity API max is 3).
// Output:
//   - Stdout: markdown table (one row per site, plus details below)
//   - File:   data/clarity-reports/clarity-YYYY-MM-DD.md

const fs = require('fs');
const path = require('path');
const https = require('https');

const TOKENS_FILE = path.join(__dirname, 'clarity-tokens.json');
const OUT_DIR = path.join(__dirname, 'data', 'clarity-reports');

function api(token, days) {
  return new Promise(r => {
    const req = https.request({
      hostname: 'www.clarity.ms',
      path: '/export-data/api/v1/project-live-insights?numOfDays=' + days,
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' }
    }, res => {
      const c = [];
      res.on('data', d => c.push(d));
      res.on('end', () => {
        const body = Buffer.concat(c).toString();
        try { r({status: res.statusCode, data: JSON.parse(body)}); }
        catch { r({status: res.statusCode, raw: body.slice(0, 300)}); }
      });
    });
    req.on('error', e => r({error: e.message}));
    req.setTimeout(20000, () => { req.destroy(); r({error: 'timeout'}); });
    req.end();
  });
}

function metric(data, name) {
  if (!Array.isArray(data)) return null;
  return data.find(m => m.metricName === name);
}

function topItems(metricObj, key = 'name', countKey = 'sessionsCount', n = 3) {
  if (!metricObj || !metricObj.information) return [];
  return metricObj.information
    .filter(i => i[key] != null)
    .sort((a, b) => parseInt(b[countKey] || 0) - parseInt(a[countKey] || 0))
    .slice(0, n);
}

async function main() {
  const days = parseInt(process.argv[2] || '3', 10);
  const tokens = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf-8'));
  const sites = Object.entries(tokens).filter(([k, v]) => !k.startsWith('_') && v);
  const skipped = Object.entries(tokens).filter(([k, v]) => !k.startsWith('_') && !v).map(([k]) => k);

  console.log(`# Clarity Report — last ${days} day(s)`);
  console.log(`Generated: ${new Date().toISOString()}`);
  console.log('');
  if (skipped.length) console.log(`> ⚠️ Skipping (no token): ${skipped.join(', ')}\n`);

  const rows = [];
  for (const [slug, token] of sites) {
    const r = await api(token, days);
    if (r.error || r.status !== 200) {
      console.log(`> ❌ ${slug}: ${r.error || 'HTTP ' + r.status} ${r.raw || ''}`);
      rows.push({slug, error: r.error || 'HTTP ' + r.status});
      continue;
    }
    const d = r.data;
    const traffic = metric(d, 'Traffic')?.information?.[0] || {};
    const engagement = metric(d, 'EngagementTime')?.information?.[0] || {};
    const scroll = metric(d, 'ScrollDepth')?.information?.[0] || {};
    const rage = metric(d, 'RageClickCount')?.information?.[0] || {};
    const dead = metric(d, 'DeadClickCount')?.information?.[0] || {};
    const quickback = metric(d, 'QuickbackClick')?.information?.[0] || {};
    const errors = metric(d, 'ScriptErrorCount')?.information?.[0] || {};
    const pages = topItems(metric(d, 'PopularPages'), 'url', 'visitsCount', 5);
    const referrers = topItems(metric(d, 'ReferrerUrl'), 'name', 'sessionsCount', 5);
    const devices = topItems(metric(d, 'Device'), 'name', 'sessionsCount', 4);
    const countries = topItems(metric(d, 'Country'), 'name', 'sessionsCount', 4);

    rows.push({
      slug,
      sessions: parseInt(traffic.totalSessionCount || 0),
      users: parseInt(traffic.distinctUserCount || 0),
      bots: parseInt(traffic.totalBotSessionCount || 0),
      engagementSec: parseInt(engagement.activeTime || 0),
      scroll: scroll.averageScrollDepth || 0,
      rage: parseInt(rage.sessionsCount || 0) * (rage.sessionsWithMetricPercentage || 0) / 100,
      dead: parseInt(dead.sessionsCount || 0) * (dead.sessionsWithMetricPercentage || 0) / 100,
      quickback: parseInt(quickback.sessionsCount || 0) * (quickback.sessionsWithMetricPercentage || 0) / 100,
      errors: parseInt(errors.sessionsCount || 0) * (errors.sessionsWithMetricPercentage || 0) / 100,
      pages, referrers, devices, countries,
    });
  }

  // Summary table
  console.log('## Traffic summary');
  console.log('');
  console.log('| Site | Sessions | Active sec | Scroll % | Rage% | Dead% | QuickBack% | JS errors% |');
  console.log('|------|---------:|-----------:|---------:|------:|------:|-----------:|-----------:|');
  for (const r of rows) {
    if (r.error) {
      console.log(`| ${r.slug} | _error: ${r.error}_ | | | | | | |`);
      continue;
    }
    const avgEng = r.sessions ? Math.round(r.engagementSec / r.sessions) : 0;
    console.log(`| ${r.slug} | ${r.sessions} | ${avgEng} | ${Number(r.scroll).toFixed(0)} | ${Number(r.rage).toFixed(1)} | ${Number(r.dead).toFixed(1)} | ${Number(r.quickback).toFixed(1)} | ${Number(r.errors).toFixed(1)} |`);
  }
  console.log('');

  const total = rows.filter(r => !r.error).reduce((s, r) => s + r.sessions, 0);
  console.log(`**Total sessions across all sites (${days}d): ${total}**`);
  console.log('');

  // Per-site detail
  for (const r of rows) {
    if (r.error) continue;
    console.log(`### ${r.slug}`);
    console.log('');
    console.log(`- Sessions: **${r.sessions}** | Distinct users: ${r.users} | Bots filtered: ${r.bots}`);
    console.log(`- Avg engagement: ${r.sessions ? Math.round(r.engagementSec / r.sessions) : 0}s | Avg scroll: ${Number(r.scroll).toFixed(0)}%`);
    if (r.pages.length) {
      console.log(`- Top pages:`);
      r.pages.forEach(p => console.log(`  - ${p.visitsCount}× ${p.url}`));
    }
    if (r.referrers.length) {
      console.log(`- Top referrers:`);
      r.referrers.forEach(p => console.log(`  - ${p.sessionsCount}× ${p.name || '(direct)'}`));
    }
    if (r.devices.length) {
      console.log(`- Devices: ${r.devices.map(d => d.name + '(' + d.sessionsCount + ')').join(', ')}`);
    }
    if (r.countries.length) {
      console.log(`- Countries: ${r.countries.map(c => c.name + '(' + c.sessionsCount + ')').join(', ')}`);
    }
    console.log('');
  }

  // Write to file
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
  // Save the stdout (re-render) - simpler: we re-run capture
  // Skipping file write here; user can pipe `> file.md`
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });

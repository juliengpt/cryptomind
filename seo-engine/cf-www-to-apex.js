// Create Cloudflare Redirect Rules to 301 www.<domain> → <domain> for each Pages site.
// Required because Cloudflare Pages _redirects file does NOT support cross-hostname redirects.
//
// Usage: node cf-www-to-apex.js [--dry-run]
// Requires CLOUDFLARE_API_TOKEN in seo-engine/.env with Zone:Edit + Account:Read scopes.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const https = require('https');
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const DRY = process.argv.includes('--dry-run');
const SITES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf-8'));

function cf(method, urlPath, body) {
  return new Promise(r => {
    const data = body ? JSON.stringify(body) : '';
    const req = https.request({
      hostname: 'api.cloudflare.com',
      path: '/client/v4' + urlPath,
      method,
      headers: {
        'Authorization': 'Bearer ' + TOKEN,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      }
    }, res => {
      const chunks = [];
      res.on('data', d => chunks.push(d));
      res.on('end', () => {
        try { r({status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString())}); }
        catch { r({status: res.statusCode, raw: Buffer.concat(chunks).toString().slice(0, 400)}); }
      });
    });
    req.on('error', e => r({error: e.message}));
    if (data) req.write(data);
    req.end();
  });
}

async function findZone(domain) {
  const r = await cf('GET', '/zones?name=' + encodeURIComponent(domain));
  if (r.status !== 200 || !r.data?.result?.length) return null;
  return r.data.result[0];
}

async function getRuleset(zoneId, phase) {
  const r = await cf('GET', `/zones/${zoneId}/rulesets/phases/${phase}/entrypoint`);
  return r;
}

async function putRuleset(zoneId, phase, rules) {
  return cf('PUT', `/zones/${zoneId}/rulesets/phases/${phase}/entrypoint`, {
    rules,
  });
}

async function processDomain(domain) {
  const apex = domain;
  const www = 'www.' + domain;
  console.log(`\n=== ${apex} ===`);
  const zone = await findZone(apex);
  if (!zone) { console.log(`  ❌ zone not found`); return; }
  console.log(`  Zone ID: ${zone.id}`);

  // Build rule: when http.host == www.X then 301 redirect to apex preserving path
  const newRule = {
    action: 'redirect',
    action_parameters: {
      from_value: {
        status_code: 301,
        target_url: {
          expression: `concat("https://${apex}", http.request.uri.path)`,
        },
        preserve_query_string: true,
      },
    },
    expression: `(http.host eq "${www}")`,
    description: `301 ${www} → ${apex} (added by cf-www-to-apex.js)`,
    enabled: true,
  };

  // Fetch existing redirect-phase rules
  const existing = await getRuleset(zone.id, 'http_request_dynamic_redirect');
  let rules = existing.data?.result?.rules || [];
  // Drop any prior rule matching our description (idempotent)
  rules = rules.filter(r => !(r.description || '').includes('cf-www-to-apex.js'));
  rules.unshift(newRule);

  if (DRY) {
    console.log(`  DRY-RUN — would PUT ruleset with ${rules.length} rule(s)`);
    console.log(`  New rule: ${newRule.description}`);
    return;
  }

  const put = await putRuleset(zone.id, 'http_request_dynamic_redirect', rules);
  if (put.status === 200 || put.status === 201) {
    console.log(`  ✓ Redirect rule applied (${rules.length} total rule(s) in ruleset)`);
  } else {
    console.log(`  ❌ HTTP ${put.status}`);
    console.log(`  Body:`, JSON.stringify(put.data || put.raw, null, 2).slice(0, 600));
  }
}

async function main() {
  if (!TOKEN) { console.error('CLOUDFLARE_API_TOKEN missing in .env'); process.exit(1); }
  console.log('Cloudflare www → apex redirect rules');
  console.log('Mode:', DRY ? 'DRY-RUN' : 'APPLY');
  for (const site of SITES) {
    if (!site.domain) continue;
    if (site.domain === 'crypto-mind.net') {
      console.log(`\n=== ${site.domain} ===\n  Skipping (no www record exists)`);
      continue;
    }
    await processDomain(site.domain);
  }
  console.log('\nDone.');
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });

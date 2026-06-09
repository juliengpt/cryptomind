// Create Cloudflare Page Rules (legacy) to 301 www.<domain>/* → <domain>/$1
// Fallback when the new Redirect Rules API path is not authorized.
// Requires Zone.Page Rules:Edit on the token.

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
        catch { r({status: res.statusCode, raw: Buffer.concat(chunks).toString().slice(0, 600)}); }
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

async function listPageRules(zoneId) {
  const r = await cf('GET', `/zones/${zoneId}/pagerules`);
  if (r.status !== 200) return { error: r.status, body: r.data || r.raw };
  return { rules: r.data.result || [] };
}

async function deleteRule(zoneId, ruleId) {
  return cf('DELETE', `/zones/${zoneId}/pagerules/${ruleId}`);
}

async function createRule(zoneId, fromUrl, toUrl) {
  return cf('POST', `/zones/${zoneId}/pagerules`, {
    targets: [{
      target: 'url',
      constraint: { operator: 'matches', value: fromUrl },
    }],
    actions: [{
      id: 'forwarding_url',
      value: { url: toUrl, status_code: 301 },
    }],
    status: 'active',
    priority: 1,
  });
}

async function processDomain(domain) {
  const apex = domain;
  const www = 'www.' + domain;
  console.log(`\n=== ${apex} ===`);
  const zone = await findZone(apex);
  if (!zone) { console.log(`  ❌ zone not found`); return; }
  console.log(`  Zone ID: ${zone.id}`);

  const fromUrl = `*${www}/*`;
  const toUrl = `https://${apex}/$2`;

  if (DRY) {
    console.log(`  DRY-RUN — would create rule: ${fromUrl} → ${toUrl} (301)`);
    return;
  }

  // Drop any prior rule whose target matches our pattern (idempotent)
  const list = await listPageRules(zone.id);
  if (list.error) {
    console.log(`  ❌ list pagerules: HTTP ${list.error}`);
    console.log(`  Body:`, JSON.stringify(list.body, null, 2).slice(0, 400));
    return;
  }
  for (const r of list.rules) {
    const target = r.targets?.[0]?.constraint?.value || '';
    if (target.includes(www + '/')) {
      console.log(`  Removing prior rule: ${r.id}`);
      await deleteRule(zone.id, r.id);
    }
  }

  const created = await createRule(zone.id, fromUrl, toUrl);
  if (created.status === 200 || created.status === 201) {
    console.log(`  ✓ Page Rule created: ${fromUrl} → ${toUrl}`);
  } else {
    console.log(`  ❌ HTTP ${created.status}`);
    console.log(`  Body:`, JSON.stringify(created.data || created.raw, null, 2).slice(0, 600));
  }
}

async function main() {
  if (!TOKEN) { console.error('CLOUDFLARE_API_TOKEN missing'); process.exit(1); }
  console.log('Cloudflare Page Rules: www → apex');
  console.log('Mode:', DRY ? 'DRY-RUN' : 'APPLY');
  for (const site of SITES) {
    if (!site.domain) continue;
    if (site.domain === 'crypto-mind.net') {
      console.log(`\n=== ${site.domain} ===\n  Skipping (no www record)`);
      continue;
    }
    await processDomain(site.domain);
  }
  console.log('\nDone.');
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });

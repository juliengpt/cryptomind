// Manually inject Cloudflare Web Analytics beacon into every HTML page.
// Auto-injection on Pages with custom domain is unreliable — this guarantees the beacon loads.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// site slug → CF Web Analytics token
const TOKENS = {
  'crypto-mind': 'cbbca4ff9d5b4ca59a9794a75836049f',
  'epargne-ia':  '8329b670409f4b20b6754e49ee2aa204',
  'forex-bot':   '70c9bf43d83f42269c837271d11ab475',
  'gold-trade':  '4e4ea84da8b444f683d0cf3e69648a0f',
  'trade-pilot': '05c97faece574304ac034993686fc3c1',
  // 'assurvie' — no token yet, create via dashboard at https://dash.cloudflare.com/?to=/:account/web-analytics
};

function snippet(token) {
  return `<!-- Cloudflare Web Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${token}"}'></script><!-- End Cloudflare Web Analytics -->`;
}

function walkHtml(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(p));
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function inject(file, token) {
  let html = fs.readFileSync(file, 'utf-8');
  // Remove any previous CF beacon (avoid duplicates if token changes)
  html = html.replace(/<!-- Cloudflare Web Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->\s*/g, '');
  const tag = snippet(token);
  if (html.includes('</body>')) {
    html = html.replace('</body>', `${tag}\n</body>`);
  } else {
    html += '\n' + tag + '\n';
  }
  fs.writeFileSync(file, html, 'utf-8');
}

function main() {
  let total = 0;
  for (const [slug, token] of Object.entries(TOKENS)) {
    const dir = path.join(ROOT, 'sites', slug);
    const files = walkHtml(dir);
    files.forEach(f => inject(f, token));
    console.log(`  [${slug}] ${files.length} HTML files updated`);
    total += files.length;
  }
  console.log(`\nDone. ${total} files patched with CF Web Analytics beacon.`);
}

main();

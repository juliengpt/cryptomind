// Inject a Google Analytics gtag tag into every HTML page of a given site.
// Usage: node inject-ga.js <site-slug> <GA-ID>
// Example: node inject-ga.js epargne-ia G-WNP6XYP0SX

const fs = require('fs');
const path = require('path');

const slug = process.argv[2];
const gaId = process.argv[3];
if (!slug || !gaId) {
  console.error('Usage: node inject-ga.js <site-slug> <GA-ID>');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const SITE_DIR = path.join(ROOT, 'sites', slug);
if (!fs.existsSync(SITE_DIR)) { console.error(`Site dir not found: ${SITE_DIR}`); process.exit(1); }

const TAG = `\n<!-- Google tag (gtag.js) -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', '${gaId}');\n</script>\n`;

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(p));
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const files = walkHtml(SITE_DIR);
let injected = 0, skipped = 0;
for (const f of files) {
  let html = fs.readFileSync(f, 'utf-8');
  if (html.includes(gaId)) { skipped++; continue; }
  if (!html.includes('<head>')) { skipped++; continue; }
  html = html.replace('<head>', `<head>${TAG}`);
  fs.writeFileSync(f, html, 'utf-8');
  injected++;
}
console.log(`[${slug}] Injected GA ${gaId} into ${injected} files (${skipped} skipped — already had it).`);

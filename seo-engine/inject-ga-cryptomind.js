// Inject Google Analytics gtag (G-748LF742E8) into every HTML page of crypto-mind.
// Placed right after the opening <head> tag, idempotent (skips if already present).

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE_DIR = path.join(ROOT, 'sites', 'crypto-mind');
const GA_ID = 'G-748LF742E8';

const TAG = `\n<!-- Google tag (gtag.js) -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', '${GA_ID}');\n</script>\n`;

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
  if (html.includes(GA_ID)) { skipped++; continue; }
  if (!html.includes('<head>')) { skipped++; continue; }
  html = html.replace('<head>', `<head>${TAG}`);
  fs.writeFileSync(f, html, 'utf-8');
  injected++;
}
console.log(`Injected GA tag into ${injected} files (${skipped} skipped — already had it).`);

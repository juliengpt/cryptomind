// Inject <link rel="canonical"> into each landing index.html (it's currently missing).
// Reads domain from sites.json.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf-8'));

for (const site of SITES) {
  if (site.active === false) continue;
  const indexPath = path.join(ROOT, 'sites', site.slug, 'index.html');
  if (!fs.existsSync(indexPath)) { console.log(`[${site.slug}] index.html missing`); continue; }
  let html = fs.readFileSync(indexPath, 'utf-8');
  // Remove any existing canonical
  html = html.replace(/<link rel="canonical"[^>]*\/?>\s*/g, '');
  // Insert before </head> (or after favicon if present)
  const canonical = `<link rel="canonical" href="https://${site.domain}/" />\n`;
  if (html.includes('</head>')) {
    html = html.replace('</head>', `${canonical}</head>`);
    fs.writeFileSync(indexPath, html, 'utf-8');
    console.log(`[${site.slug}] canonical injected → https://${site.domain}/`);
  } else {
    console.log(`[${site.slug}] no </head> found, skipped`);
  }
}

// Inject Microsoft Clarity tracking snippet into every HTML page.
// Clarity gives heatmaps, session recordings, rage clicks, scroll depth — free, GDPR-friendly.
// Sign up: https://clarity.microsoft.com — create one project per site, copy the 10-char project ID.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// site slug → Clarity project ID (10-char alphanumeric, e.g. "abc123de45")
// Fill these in after creating projects at clarity.microsoft.com.
const PROJECTS = {
  'crypto-mind': 'x1b7002jt8',
  'epargne-ia':  'x1b96x668k',
  'forex-bot':   'x1ba9hcgi7',
  'gold-trade':  'x1bal4iezj',
  'trade-pilot': 'x1bavvds9f',
  'assurvie':    'x1bb6swd5x',
  'boutique-ia': 'x1bbk4x91w',
};

function snippet(projectId) {
  return `<!-- Microsoft Clarity -->
<script type="text/javascript">
(function(c,l,a,r,i,t,y){
  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", "${projectId}");
</script>
<!-- End Microsoft Clarity -->`;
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

function inject(file, projectId) {
  let html = fs.readFileSync(file, 'utf-8');
  html = html.replace(/<!-- Microsoft Clarity -->[\s\S]*?<!-- End Microsoft Clarity -->\s*/g, '');
  const tag = snippet(projectId);
  if (html.includes('</head>')) {
    html = html.replace('</head>', `${tag}\n</head>`);
  } else {
    html = tag + '\n' + html;
  }
  fs.writeFileSync(file, html, 'utf-8');
}

function main() {
  let total = 0;
  let skipped = 0;
  for (const [slug, projectId] of Object.entries(PROJECTS)) {
    if (!projectId) {
      console.log(`  [${slug}] SKIP — no project ID set`);
      skipped++;
      continue;
    }
    const dir = path.join(ROOT, 'sites', slug);
    const files = walkHtml(dir);
    files.forEach(f => inject(f, projectId));
    console.log(`  [${slug}] ${files.length} HTML files updated (project ${projectId})`);
    total += files.length;
  }
  console.log(`\nDone. ${total} files patched with Microsoft Clarity. (${skipped} sites skipped.)`);
}

main();

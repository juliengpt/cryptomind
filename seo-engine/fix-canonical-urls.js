// Regenerate sitemaps + blog indexes + patch all articles to remove .html from canonical/og:url/schema URLs.
// Fixes the GSC "Page with redirect" issue caused by sitemap pointing to .html versions that redirect to clean URLs.

const fs = require('fs');
const path = require('path');
const { buildBlogIndex, buildSitemap } = require('./html-builder');
const { loadSites, siteDirs, siteConfigForBuilder } = require('./publish-for-site');

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

for (const site of loadSites()) {
  const dirs = siteDirs(site);
  const cfg = siteConfigForBuilder(site);
  const regPath = path.join(__dirname, 'data', 'registries', site.slug + '.json');
  if (!fs.existsSync(regPath)) continue;
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf-8'));

  // Regenerate sitemap (clean URLs without .html)
  fs.writeFileSync(dirs.sitemapPath, buildSitemap(reg, cfg), 'utf-8');

  // Regenerate blog index
  fs.writeFileSync(path.join(dirs.blogDir, 'index.html'), buildBlogIndex(reg, cfg), 'utf-8');

  // Patch articles to remove .html from canonical, og:url, schema.org @id
  const articlesDir = dirs.articlesDir;
  if (!fs.existsSync(articlesDir)) continue;
  const files = fs.readdirSync(articlesDir).filter(f => f.endsWith('.html'));
  let patched = 0;
  for (const f of files) {
    const p = path.join(articlesDir, f);
    const slug = f.replace(/\.html$/, '');
    const slugEsc = escapeRegex(slug);
    let html = fs.readFileSync(p, 'utf-8');
    // Canonical
    html = html.replace(
      new RegExp('(<link rel="canonical" href="[^"]*?/blog/articles/' + slugEsc + ')\\.html(")', 'g'),
      '$1$2'
    );
    // og:url
    html = html.replace(
      new RegExp('(og:url" content="[^"]*?/blog/articles/' + slugEsc + ')\\.html(")', 'g'),
      '$1$2'
    );
    // schema.org @id
    html = html.replace(
      new RegExp('("@id":"[^"]*?/blog/articles/' + slugEsc + ')\\.html(")', 'g'),
      '$1$2'
    );
    fs.writeFileSync(p, html, 'utf-8');
    patched++;
  }
  console.log(site.slug + ': sitemap + blog + ' + patched + ' articles patched');
}

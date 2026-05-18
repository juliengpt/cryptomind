// Re-submit fresh sitemap for each active site to GSC.
// Call this after fixing canonicals so Google re-crawls with proper signals.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { submitSitemap, submitUrl } = require('./gsc-submit');

const SITES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf-8'));

(async () => {
  for (const site of SITES) {
    if (site.active === false) continue;
    console.log(`\n=== ${site.slug} (${site.domain}) ===`);

    // Refresh sitemap
    await submitSitemap(site.domain);

    // Also ping home + blog index so Google picks up the canonical fix on those
    await submitUrl(`https://${site.domain}/`);
    await submitUrl(`https://${site.domain}/blog/`);

    // Submit each article from registry (Indexing API)
    const regPath = path.join(__dirname, 'data', 'registries', `${site.slug}.json`);
    if (fs.existsSync(regPath)) {
      const articles = JSON.parse(fs.readFileSync(regPath, 'utf-8'));
      let ok = 0;
      // Submit only the first 30 to stay under daily quota (~200/day per project)
      for (const a of articles.slice(0, 30)) {
        const url = `https://${site.domain}/blog/articles/${a.slug}`;
        const success = await submitUrl(url);
        if (success) ok++;
        // Rate limit: 200ms between calls to be safe
        await new Promise(r => setTimeout(r, 200));
      }
      console.log(`  Submitted ${ok}/${Math.min(articles.length, 30)} top articles`);
    }
  }
})();

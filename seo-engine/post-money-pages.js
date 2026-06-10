// Post-publication tasks for money pages:
//   1. Generate /comparatifs/, /avis/, /guides/ index pages
//   2. Inject 2-3 "Pour aller plus loin" links into each news article body
//      pointing to relevant money pages (semantic match on tags + title keywords)
//   3. Update sitemap.xml to include money pages + indexes
//
// Usage: node post-money-pages.js <site-slug>

const fs = require('fs');
const path = require('path');
const { extractParts } = require('./build-site-pages');
const { buildMoneyIndexPage } = require('./build-money-page');

const ROOT = path.join(__dirname, '..');

function loadSites() { return JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf-8')); }
function loadMoneyRegistry(slug) {
  const f = path.join(__dirname, 'data', 'money-registries', `${slug}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : [];
}
function loadNewsRegistry(slug) {
  const f = path.join(__dirname, 'data', 'registries', `${slug}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : [];
}

// Score a money page against a news article: higher = more relevant
function relevanceScore(moneyPage, newsArticle) {
  let score = 0;
  const newsTitle = (newsArticle.title || '').toLowerCase();
  const newsTags = (newsArticle.tags || []).map(t => t.toLowerCase());
  const newsCategory = (newsArticle.category || '').toLowerCase();
  const newsExcerpt = (newsArticle.excerpt || '').toLowerCase();
  const moneyKeyword = (moneyPage.primaryKeyword || '').toLowerCase();
  const moneyTitle = (moneyPage.title || '').toLowerCase();

  // Tag match
  for (const t of newsTags) {
    if (moneyTitle.includes(t) || moneyKeyword.includes(t)) score += 3;
  }
  // Keyword overlap (very simple: tokens of money keyword in news content)
  for (const tok of moneyKeyword.split(/\s+/).filter(t => t.length > 3)) {
    if (newsTitle.includes(tok)) score += 2;
    if (newsExcerpt.includes(tok)) score += 1;
  }
  // Category affinity
  if (newsCategory.includes('assurance') && (moneyTitle.includes('assurance') || moneyKeyword.includes('assurance'))) score += 2;
  if (newsCategory.includes('placement') && (moneyTitle.includes('placement') || moneyKeyword.includes('placer'))) score += 2;
  if (newsCategory.includes('investissement') && (moneyTitle.includes('investiss') || moneyKeyword.includes('investiss'))) score += 1;
  return score;
}

function pickRelevantMoneyPages(newsArticle, moneyPages, n = 3) {
  const scored = moneyPages.map(mp => ({ mp, score: relevanceScore(mp, newsArticle) }));
  scored.sort((a, b) => b.score - a.score);
  // Always return n pages: top scored, but ensure diversity in category
  const picked = [];
  const seenCats = new Set();
  for (const { mp, score } of scored) {
    if (picked.length >= n) break;
    // Prefer first occurrence per category for diversity
    if (!seenCats.has(mp.category) || picked.length < 2) {
      picked.push(mp);
      seenCats.add(mp.category);
    }
  }
  // If still under n, fill with top-scored regardless of category
  for (const { mp } of scored) {
    if (picked.length >= n) break;
    if (!picked.includes(mp)) picked.push(mp);
  }
  return picked;
}

function moneyLinksBoxHtml(moneyPages, siteName, domain) {
  if (!moneyPages.length) return '';
  const links = moneyPages.map(mp =>
    `  <a href="/${mp.category}/${mp.slug}" class="ml-link">
    <span class="ml-cat">${mp.category}</span>
    <span class="ml-title">${mp.title}</span>
    <span class="ml-arr">→</span>
  </a>`
  ).join('\n');
  return `<div class="ml-box">
<h3>Pour aller plus loin</h3>
<p>Pour passer de l'analyse à la décision concrète, ${siteName} a produit plusieurs ressources sur le sujet&nbsp;:</p>
<div class="ml-list">
${links}
</div>
</div>
<style>
.ml-box{margin:48px auto;max-width:740px;padding:32px;background:#fff;border:1px solid #E6E1D6;border-left:3px solid #10B981;border-radius:2px}
.ml-box h3{font-family:'Fraunces',serif;font-size:22px;color:#0F2238;font-weight:500;margin:0 0 8px}
.ml-box>p{font-size:15px;color:#3B4A60 !important;margin:0 0 18px !important;max-width:none !important}
.ml-list{display:flex;flex-direction:column;gap:8px}
.ml-link{display:flex;align-items:center;gap:14px;padding:14px 18px;background:#FBFAF7;border:1px solid #E6E1D6;border-radius:2px;color:#0F2238;transition:all .2s;border-bottom:1px solid #E6E1D6 !important}
.ml-link:hover{background:#fff;border-color:#10B981;transform:translateX(3px)}
.ml-cat{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#10B981;font-weight:600;flex-shrink:0;min-width:90px}
.ml-title{font-size:14.5px;color:#0F2238;line-height:1.4;flex:1}
.ml-arr{color:#10B981;font-weight:700;flex-shrink:0}
</style>`;
}

function injectMoneyLinksIntoArticle(htmlPath, moneyPages, siteName, domain) {
  let html = fs.readFileSync(htmlPath, 'utf-8');
  // Don't double-inject
  if (html.includes('class="ml-box"')) {
    // Remove old block to refresh with new picks
    html = html.replace(/<div class="ml-box">[\s\S]*?<\/div>\s*<style>\s*\.ml-box\{[\s\S]*?<\/style>/, '');
  }
  const box = moneyLinksBoxHtml(moneyPages, siteName, domain);
  // Insert before the article-cta block
  if (html.includes('<div class="article-cta">')) {
    html = html.replace('<div class="article-cta">', box + '\n<div class="article-cta">');
    fs.writeFileSync(htmlPath, html, 'utf-8');
    return true;
  }
  return false;
}

async function main() {
  const slug = process.argv[2];
  if (!slug) { console.error('Usage: node post-money-pages.js <site-slug>'); process.exit(1); }
  const site = loadSites().find(s => s.slug === slug);
  if (!site) { console.error('Site not found: ' + slug); process.exit(1); }
  const moneyRegistry = loadMoneyRegistry(slug);
  if (!moneyRegistry.length) { console.error('No money pages for ' + slug); process.exit(1); }

  const siteDir = path.join(ROOT, 'sites', slug);
  const indexHtml = fs.readFileSync(path.join(siteDir, 'index.html'), 'utf-8');
  const parts = extractParts(indexHtml);

  // ===== 1. Build category index pages =====
  console.log('\n[1/3] Building category index pages...');
  const categories = [...new Set(moneyRegistry.map(p => p.category))];
  for (const cat of ['comparatifs', 'avis', 'guides']) {
    const dir = path.join(siteDir, cat);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const html = buildMoneyIndexPage({
      siteName: site.siteName, domain: site.domain, lang: site.lang || 'fr', parts,
      category: cat, pages: moneyRegistry,
    });
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf-8');
    const count = moneyRegistry.filter(p => p.category === cat).length;
    console.log(`  /${cat}/index.html — ${count} entries`);
  }

  // ===== 2. Inject money links into all news articles =====
  console.log('\n[2/3] Injecting money links into news articles...');
  const newsRegistry = loadNewsRegistry(slug);
  const articlesDir = path.join(siteDir, 'blog', 'articles');
  let injected = 0;
  let skipped = 0;
  for (const article of newsRegistry) {
    const f = path.join(articlesDir, `${article.slug}.html`);
    if (!fs.existsSync(f)) { skipped++; continue; }
    const picks = pickRelevantMoneyPages(article, moneyRegistry, 3);
    const ok = injectMoneyLinksIntoArticle(f, picks, site.siteName, site.domain);
    if (ok) injected++; else skipped++;
  }
  console.log(`  Injected: ${injected}, skipped: ${skipped}`);

  // ===== 3. Update sitemap =====
  console.log('\n[3/3] Updating sitemap.xml...');
  const newsArticles = newsRegistry;
  const moneyPages = moneyRegistry;
  const allUrls = [
    `https://${site.domain}/`,
    `https://${site.domain}/blog/`,
    `https://${site.domain}/comparatifs/`,
    `https://${site.domain}/avis/`,
    `https://${site.domain}/guides/`,
    ...moneyPages.map(p => `https://${site.domain}/${p.category}/${p.slug}`),
    ...newsArticles.map(a => `https://${site.domain}/blog/articles/${a.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls.map(u => `  <url><loc>${u}</loc><changefreq>weekly</changefreq><priority>${u === `https://${site.domain}/` ? '1.0' : (u.includes('/comparatifs/') || u.includes('/avis/') || u.includes('/guides/')) ? '0.9' : '0.7'}</priority></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(siteDir, 'sitemap.xml'), xml, 'utf-8');
  console.log(`  Sitemap: ${allUrls.length} URLs`);

  console.log('\nDone.');
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

// Publish ONE cornerstone article from the topic list.
// Usage: node publish-cornerstone.js <site-slug> [topic-index]
//   - <site-slug>: e.g. boutique-ia
//   - [topic-index]: 0-based. If omitted, picks the next unwritten topic.
// Cornerstone topics are stored in seo-engine/cornerstone-topics-<slug>.json

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const fs = require('fs');
const path = require('path');
const https = require('https');
const { generateCornerstone } = require('./llm-gemini');
const { extractParts, buildArticlePage, buildBlogIndexPage } = require('./build-site-pages');
const { buildSitemap } = require('./html-builder');

const ROOT = path.join(__dirname, '..');
const SITES_FILE = path.join(__dirname, 'sites.json');
const PEXELS_API_KEY = process.env.PEXELS_API_KEY;

function loadSites() { return JSON.parse(fs.readFileSync(SITES_FILE, 'utf-8')); }

function loadRegistry(slug) {
  const dir = path.join(__dirname, 'data', 'registries');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${slug}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : [];
}
function saveRegistry(slug, registry) {
  fs.writeFileSync(path.join(__dirname, 'data', 'registries', `${slug}.json`),
    JSON.stringify(registry, null, 2), 'utf-8');
}

function pexelsSearch(query) {
  return new Promise((resolve, reject) => {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=3&orientation=landscape&size=large`;
    https.get(url, { headers: { Authorization: PEXELS_API_KEY } }, (res) => {
      const chunks = [];
      res.on('data', d => chunks.push(d));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString()).photos || []); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}
function downloadFile(url, filePath) {
  return new Promise((resolve, reject) => {
    const follow = (u, redir = 0) => {
      if (redir > 5) return reject(new Error('Too many redirects'));
      https.get(u, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400) return follow(res.headers.location, redir + 1);
        if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
        const chunks = [];
        res.on('data', d => chunks.push(d));
        res.on('end', () => { fs.writeFileSync(filePath, Buffer.concat(chunks)); resolve(); });
      }).on('error', reject);
    };
    follow(url);
  });
}

async function downloadImagesForArticle(slug, queries, imagesDir) {
  if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });
  const targets = [
    { key: 'hero', file: `${slug}.png` },
    { key: 'inline1', file: `${slug}-1.png` },
    { key: 'inline2', file: `${slug}-2.png` },
    { key: 'inline3', file: `${slug}-3.png` },
  ];
  let ok = 0;
  for (const t of targets) {
    try {
      const photos = await pexelsSearch(queries[t.key] || 'business workspace modern');
      if (photos.length > 0) {
        const imgUrl = photos[0].src.landscape || photos[0].src.large;
        await downloadFile(imgUrl, path.join(imagesDir, t.file));
        ok++;
        console.log(`    [img] ${t.file}`);
      }
    } catch (e) {
      console.log(`    [img] ${t.key} error: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 400));
  }
  return ok;
}

async function main() {
  const slug = process.argv[2];
  const topicIdxArg = process.argv[3];

  if (!slug) { console.error('Usage: node publish-cornerstone.js <site-slug> [topic-index]'); process.exit(1); }
  if (!PEXELS_API_KEY) { console.error('PEXELS_API_KEY missing'); process.exit(1); }

  const site = loadSites().find(s => s.slug === slug);
  if (!site) { console.error(`Site not found: ${slug}`); process.exit(1); }

  const topicsFile = path.join(__dirname, `cornerstone-topics-${slug}.json`);
  if (!fs.existsSync(topicsFile)) { console.error(`Topics file missing: ${topicsFile}`); process.exit(1); }
  const topics = JSON.parse(fs.readFileSync(topicsFile, 'utf-8'));

  const registry = loadRegistry(slug);
  const existingSlugs = new Set(registry.map(r => r.slug));

  let topic;
  if (topicIdxArg !== undefined) {
    topic = topics[parseInt(topicIdxArg, 10)];
    if (!topic) { console.error('Topic index out of range'); process.exit(1); }
  } else {
    topic = topics.find(t => !existingSlugs.has(t.slug));
    if (!topic) { console.log('All cornerstone topics already written.'); process.exit(0); }
  }

  console.log(`\n=== Cornerstone for ${slug}: "${topic.title}" ===`);

  // 1. Generate via Gemini
  let article;
  try { article = await generateCornerstone(site, topic); }
  catch (e) { console.error(`  LLM error: ${e.message}`); process.exit(1); }

  // Force slug from topic (don't trust LLM)
  article.slug = topic.slug;

  // 2. Download images
  const siteDir = path.join(ROOT, 'sites', slug);
  const articlesDir = path.join(siteDir, 'blog', 'articles');
  const imagesDir = path.join(siteDir, 'blog', 'images');
  console.log('  Downloading images...');
  await downloadImagesForArticle(article.slug, article.imageQueries || {}, imagesDir);

  // 3. Build content with inline figures (interleave images between sections)
  let content = '';
  const availableInline = [1, 2, 3].filter(n => fs.existsSync(path.join(imagesDir, `${article.slug}-${n}.png`)));
  let imgIdx = 0;
  for (let i = 0; i < article.sections.length; i++) {
    const sec = article.sections[i];
    if ([2, 4, 6].includes(i) && imgIdx < availableInline.length) {
      const n = availableInline[imgIdx++];
      const altText = sec.title.replace(/"/g, '&quot;');
      content += `<figure><img src="../images/${article.slug}-${n}.png" alt="${altText}" loading="lazy"><figcaption>${sec.title}</figcaption></figure>\n`;
    }
    content += `<h2>${sec.title}</h2>\n${sec.content}\n\n`;
  }

  // 4. Build article HTML using build-site-pages
  const now = new Date().toISOString();
  const articleObj = {
    slug: article.slug,
    title: article.title,
    metaDescription: article.metaDescription,
    category: article.category || topic.category,
    tags: article.tags || [],
    author: site.siteName,
    datePublished: now,
    heroAlt: article.heroAlt,
    content,
    excerpt: article.metaDescription,
    readTime: Math.ceil(content.split(/\s+/).length / 200) + ' min',
    generatedAt: now,
    isCornerstone: true,
  };

  if (!fs.existsSync(articlesDir)) fs.mkdirSync(articlesDir, { recursive: true });
  const indexPath = path.join(siteDir, 'index.html');
  const indexHtml = fs.readFileSync(indexPath, 'utf-8');
  const parts = extractParts(indexHtml);
  const related = registry.filter(r => r.slug !== article.slug).slice(0, 3);
  const html = buildArticlePage({
    siteName: site.siteName, domain: site.domain, lang: site.lang || 'fr', parts,
    article: { ...articleObj, _related: related },
  });
  fs.writeFileSync(path.join(articlesDir, `${article.slug}.html`), html, 'utf-8');
  console.log(`  Wrote ${article.slug}.html`);

  // 5. Update registry
  registry.unshift({
    slug: article.slug,
    title: article.title,
    category: article.category || topic.category,
    tags: article.tags,
    excerpt: article.metaDescription,
    readTime: articleObj.readTime,
    generatedAt: now,
    generatedBy: 'Cornerstone',
    isCornerstone: true,
  });
  saveRegistry(slug, registry);

  // 6. Rebuild blog index
  const blogDir = path.join(siteDir, 'blog');
  fs.writeFileSync(path.join(blogDir, 'index.html'),
    buildBlogIndexPage({ siteName: site.siteName, domain: site.domain, lang: site.lang || 'fr', parts, articles: registry }),
    'utf-8');
  console.log('  Rebuilt blog index');

  // 7. Regenerate sitemap.xml so new cornerstone appears in /sitemap.xml
  const sitemapXml = buildSitemap(registry, { siteUrl: `https://${site.domain}`, siteName: site.siteName, lang: site.lang || 'fr' });
  fs.writeFileSync(path.join(siteDir, 'sitemap.xml'), sitemapXml, 'utf-8');
  console.log('  Regenerated sitemap.xml (' + (sitemapXml.match(/<loc>/g) || []).length + ' URLs)');

  // Word count + verification
  const wordCount = content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  console.log(`\n  Stats:`);
  console.log(`    Word count: ${wordCount}`);
  console.log(`    Sections: ${article.sections.length}`);
  console.log(`    Tags: ${(article.tags || []).join(', ')}`);
  console.log(`\n  URL: https://${site.domain}/blog/articles/${article.slug}`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

// Recovery script: for each article currently broken (empty article-body),
// walk git history backwards to find the latest commit where it had real content,
// and restore that version.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITES = ['crypto-mind', 'epargne-ia', 'forex-bot', 'gold-trade', 'trade-pilot', 'assurvie'];

function isBroken(html) {
  // Broken = empty <div class="article-body">..</div>
  const m = html.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>/);
  if (!m) return true; // no article-body container at all = broken
  return m[1].replace(/\s/g, '').length < 40;
}

function findLatestGoodCommit(filePath) {
  // git log --pretty=format:%H -- <path>
  let commits;
  try {
    commits = execSync(`git log --pretty=format:%H -- "${filePath}"`, { cwd: ROOT, encoding: 'utf-8' }).trim().split('\n').filter(Boolean);
  } catch (e) {
    return null;
  }
  for (const commit of commits) {
    try {
      const content = execSync(`git show ${commit}:"${filePath}"`, { cwd: ROOT, encoding: 'utf-8' });
      if (!isBroken(content)) {
        return { commit, content };
      }
    } catch (e) {
      continue;
    }
  }
  return null;
}

let stats = { total: 0, broken: 0, recovered: 0, unrecoverable: [] };

for (const slug of SITES) {
  const articlesDir = path.join(ROOT, 'sites', slug, 'blog', 'articles');
  if (!fs.existsSync(articlesDir)) continue;
  const files = fs.readdirSync(articlesDir).filter(f => f.endsWith('.html'));
  for (const f of files) {
    stats.total++;
    const filePath = path.join(articlesDir, f);
    const current = fs.readFileSync(filePath, 'utf-8');
    if (!isBroken(current)) continue;
    stats.broken++;
    const relPath = `sites/${slug}/blog/articles/${f}`;
    const found = findLatestGoodCommit(relPath);
    if (found) {
      fs.writeFileSync(filePath, found.content, 'utf-8');
      stats.recovered++;
      if (stats.recovered % 50 === 0) console.log(`  ... ${stats.recovered}/${stats.broken} recovered`);
    } else {
      stats.unrecoverable.push(relPath);
    }
  }
}

console.log(`\n=== Article Recovery Report ===`);
console.log(`Total articles scanned: ${stats.total}`);
console.log(`Broken (empty body): ${stats.broken}`);
console.log(`Successfully recovered from git: ${stats.recovered}`);
console.log(`Unrecoverable: ${stats.unrecoverable.length}`);
if (stats.unrecoverable.length > 0) {
  console.log(`First 10 unrecoverable:`);
  stats.unrecoverable.slice(0, 10).forEach(p => console.log('  ' + p));
}

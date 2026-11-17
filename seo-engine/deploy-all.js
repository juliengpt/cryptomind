// Deploy all active sites to Cloudflare Pages via Wrangler CLI.
// Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID from .env.
// No GitHub<->Cloudflare connection needed - direct upload.
//
// IMPORTANT (17/11/2026) : wrangler cherche le dossier « functions/ » dans le
// REPERTOIRE COURANT, pas dans le dossier qu'on lui demande de publier :
//
//   const functionsDirectory = custom || path.join(process.cwd(), 'functions');
//   if (!_workerJS && fs.existsSync(functionsDirectory)) { buildFunctions(...) }
//
// Tant que ce script tournait depuis la racine du depot, les fonctions de
// sites/boutique-ia/functions etaient ignorees **en silence** et le deploiement
// repondait quand meme « OK ». D'ou le cwd ci-dessous, et le controle explicite
// qui suit : un site qui a des fonctions doit voir ces fonctions partir.

require('dotenv').config();
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const SITES_FILE = path.join(__dirname, 'sites.json');
const ROOT = path.join(__dirname, '..');

// Map slug -> Cloudflare Pages project name (may differ from slug)
const PROJECT_NAMES = {
  'crypto-mind': 'cryptomind',
  // All others use the slug as project name
};

// Per-project production branch (must match what was set at project creation)
const PRODUCTION_BRANCHES = {
  'trade-pilot': 'main',
  'assurvie': 'main',
  // All others default to master
};

// Compiler des fonctions prend du temps : 60 s ne suffisaient meme pas a
// forex-bot en statique pur.
const DELAI_MS = 180000;

function main() {
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    console.log('[deploy-all] CLOUDFLARE_API_TOKEN not set in .env — skipping deploy');
    return;
  }

  const sites = JSON.parse(fs.readFileSync(SITES_FILE, 'utf-8'));
  const filtre = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  let active = sites.filter((s) => s.active !== false);
  if (filtre.length) active = active.filter((s) => filtre.includes(s.slug));

  console.log(`[deploy-all] Deploying ${active.length} sites via Wrangler...`);

  for (const site of active) {
    const projectName = PROJECT_NAMES[site.slug] || site.slug;
    const siteDir = path.join(ROOT, 'sites', site.slug);

    if (!fs.existsSync(siteDir)) {
      console.log(`  [${site.slug}] Directory not found: ${siteDir} — skipping`);
      continue;
    }

    // Y a-t-il des fonctions a embarquer pour ce site ?
    const avecFonctions = fs.existsSync(path.join(siteDir, 'functions'));

    try {
      const result = execSync(
        `npx wrangler pages deploy "${siteDir}" --project-name=${projectName} --commit-dirty=true --no-bundle --branch=${PRODUCTION_BRANCHES[site.slug] || 'master'}`,
        {
          env: { ...process.env },
          // cwd = le dossier du site, sinon wrangler ne voit pas « functions/ ».
          cwd: siteDir,
          timeout: DELAI_MS,
          stdio: 'pipe',
        }
      ).toString();

      const success = result.includes('Success') || result.includes('Deployment complete');
      const url = (result.match(/https:\/\/[^\s]+\.pages\.dev/) || [''])[0];

      // Controle explicite : des fonctions presentes doivent avoir ete compilees.
      let note = '';
      if (avecFonctions) {
        const parties = /Compiled Worker successfully|Functions bundle|_routes\.json|Uploading Functions/i.test(result);
        note = parties ? ' +functions' : ' !! FONCTIONS NON EMBARQUEES';
        if (!parties) console.log(`  [${site.slug}] sortie wrangler :\n${result.trim().split('\n').map((l) => '      ' + l).join('\n')}`);
      }

      console.log(`  [${site.slug}] ${success ? 'OK' : 'WARN'} ${url}${note}`);
    } catch (e) {
      console.log(`  [${site.slug}] DEPLOY ERROR: ${e.message.slice(0, 150)}`);
    }
  }

  console.log('[deploy-all] Done.');
}

main();

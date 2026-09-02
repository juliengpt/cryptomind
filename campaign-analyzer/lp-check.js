#!/usr/bin/env node
'use strict';
/**
 * Contrôle de rendu d'une landing page en conditions réelles : mobile 390 px,
 * captures haut/milieu/bas, erreurs JS, et détection des placeholders oubliés.
 *
 * Le trafic publicitaire est massivement mobile — vérifier au format desktop
 * ne prouve rien.
 *
 * Usage : node lp-check.js ../sites/trade-pilot/offre.html
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const target = process.argv[2] || path.join('..', 'sites', 'trade-pilot', 'offre.html');
const abs = path.resolve(__dirname, target);
if (!fs.existsSync(abs)) {
  console.error(`Fichier introuvable : ${abs}`);
  process.exit(1);
}
const outDir = path.join(__dirname, 'state');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

  const problems = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`JS: ${e.message}`));

  await page.goto(`file://${abs.replace(/\\/g, '/')}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  const shots = [];
  const shot = async (name, y) => {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(500);
    const p = path.join(outDir, `lp-${name}.png`);
    await page.screenshot({ path: p });
    shots.push(p);
  };
  await shot('haut', 0);
  await shot('milieu', 1500);
  await shot('bas', 99999);

  const height = await page.evaluate(() => document.body.scrollHeight);
  const placeholders = await page.evaluate(() =>
    Array.from(new Set(document.body.innerHTML.match(/__[A-Z_]+__/g) || []))
  );
  // Un débordement horizontal est le défaut n°1 des LP mobiles.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  const tapTooSmall = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button,a,input,label.plan'))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.height < 40;
      })
      .map((e) => (e.innerText || e.tagName).trim().slice(0, 34))
      .slice(0, 6)
  );

  console.log(`Hauteur totale      : ${height} px`);
  console.log(`Débordement latéral : ${overflow ? '❌ OUI' : '✅ non'}`);
  console.log(`Erreurs JS          : ${problems.length ? `❌ ${problems.join(' | ')}` : '✅ aucune'}`);
  console.log(`Placeholders        : ${placeholders.length ? `⚠️ ${placeholders.join(', ')}` : '✅ aucun'}`);
  console.log(`Cibles < 40 px      : ${tapTooSmall.length ? `⚠️ ${tapTooSmall.join(' / ')}` : '✅ aucune'}`);
  console.log(`Captures            : ${shots.map((s) => path.basename(s)).join(', ')}`);

  await browser.close();
})().catch((err) => {
  console.error(`ERREUR: ${err.message}`);
  process.exit(1);
});

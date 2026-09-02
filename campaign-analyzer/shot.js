#!/usr/bin/env node
'use strict';
/**
 * Capture une page locale ou distante à la largeur voulue.
 * Utilitaire : les chemins Windows passent mal en `node -e`, autant avoir un script.
 *
 * Usage : node shot.js <fichier|url> [largeur] [sortie.png] [--full]
 */
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const arg = process.argv[2];
if (!arg) {
  console.error('Usage : node shot.js <fichier|url> [largeur] [sortie.png] [--full]');
  process.exit(1);
}
const width = Number(process.argv[3]) || 1240;
const out = path.resolve(__dirname, process.argv[4] || 'state/shot.png');
const full = process.argv.includes('--full');
const url = /^https?:/.test(arg) ? arg : `file://${path.resolve(__dirname, arg).replace(/\\/g, '/')}`;

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out, fullPage: full });
  console.log(`Capture ${width}px → ${out}`);
  await browser.close();
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

// Exporte les créas HTML en PNG aux dimensions exactes Meta.
// Usage : NODE_PATH=<racine>/node_modules node shoot.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const HTML = 'file:///' + path.join(__dirname, 'creative.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, '..', 'out');
const FORMATS = [
  ['1x1', 1080, 1080],
  ['4x5', 1080, 1350],
  ['9x16', 1080, 1920],
];
const ANGLES = ['A', 'B', 'C'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  for (const angle of ANGLES) {
    for (const [suffix, w, h] of FORMATS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${HTML}?angle=${angle}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      const file = path.join(OUT, `${angle}-${suffix}.png`);
      await page.screenshot({ path: file });
      console.log('OK', path.basename(file), `${w}x${h}`);
    }
  }
  await browser.close();
  console.log('Terminé →', OUT);
})().catch((e) => { console.error('ERREUR:', e.message); process.exit(1); });

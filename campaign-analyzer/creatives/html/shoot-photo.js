// Export de la créa photo Angle A aux 3 formats Meta.
const { chromium } = require('playwright');
const path = require('path');

const HTML = 'file:///' + path.join(__dirname, 'creative-photo.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, '..', 'out');
const FORMATS = [
  ['1x1', 1080, 1080],
  ['4x5', 1080, 1350],
  ['9x16', 1080, 1920],
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  for (const [suffix, w, h] of FORMATS) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(HTML, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const file = path.join(OUT, `A-photo-${suffix}.png`);
    await page.screenshot({ path: file });
    console.log('OK', `A-photo-${suffix}.png`, `${w}x${h}`);
  }
  await browser.close();
})().catch((e) => { console.error('ERREUR:', e.message); process.exit(1); });

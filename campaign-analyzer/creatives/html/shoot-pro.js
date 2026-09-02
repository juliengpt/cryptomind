// Export du pack pro (3 angles × 3 formats) depuis creative-pro.html
const { chromium } = require('playwright');
const path = require('path');

const HTML = 'file:///' + path.join(__dirname, 'creative-pro.html').replace(/\\/g, '/');
const OUT = path.join(__dirname, '..', 'out');
const FORMATS = [['1x1', 1080, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]];
const ANGLES = ['A', 'B', 'C'];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  for (const angle of ANGLES) {
    for (const [suffix, w, h] of FORMATS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${HTML}?angle=${angle}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const file = path.join(OUT, `${angle}-pro-${suffix}.png`);
      await page.screenshot({ path: file });
      console.log('OK', path.basename(file));
    }
  }
  await browser.close();
})().catch((e) => { console.error('ERREUR:', e.message); process.exit(1); });

#!/usr/bin/env node
'use strict';
/**
 * Trouve les éléments qui débordent horizontalement d'une page, en mobile.
 * Un débordement latéral rend une landing page inutilisable au pouce — et
 * `overflow-x:hidden` masque le symptôme sans corriger la cause.
 *
 * Usage : node find-overflow.js ../sites/trade-pilot/offre.html [largeur]
 */
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const target = process.argv[2] || path.join('..', 'sites', 'trade-pilot', 'offre.html');
const width = Number(process.argv[3]) || 390;
const abs = path.resolve(__dirname, target);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  await page.goto(`file://${abs.replace(/\\/g, '/')}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  const result = await page.evaluate((vw) => {
    const out = [];
    document.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const right = r.left + r.width;
      if (right > vw + 1 || r.left < -1) {
        out.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && typeof el.className === 'string' ? el.className : '').slice(0, 44),
          id: el.id || '',
          left: Math.round(r.left),
          right: Math.round(right),
          w: Math.round(r.width),
          txt: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 34),
        });
      }
    });
    return {
      docWidth: document.documentElement.scrollWidth,
      viewport: vw,
      offenders: out.slice(0, 14),
    };
  }, width);

  console.log(`Viewport ${result.viewport} px | largeur document ${result.docWidth} px`);
  if (!result.offenders.length) {
    console.log('✅ Aucun débordement.');
  } else {
    console.log(`❌ ${result.offenders.length} élément(s) hors cadre :\n`);
    for (const o of result.offenders) {
      console.log(
        `  <${o.tag}${o.id ? '#' + o.id : ''}${o.cls ? '.' + o.cls.split(/\s+/).join('.') : ''}>`
      );
      console.log(`      x: ${o.left} → ${o.right} (largeur ${o.w})  « ${o.txt} »`);
    }
  }
  await browser.close();
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

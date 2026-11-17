'use strict';
/**
 * Incrustations texte du spot S1 -> clips-cartes/inc-*.mov (ProRes 4444, alpha)
 *
 * C'est le point que j'avais inverse dans la premiere version : chez Tison le
 * texte se pose EN POST, PAR-DESSUS l'image qui continue de tourner. Il ne
 * remplace jamais l'image. Une carte plein cadre fige le spot, et c'est ce qui
 * produisait la sensation de diaporama.
 *
 * Rendu image par image avec l'API Web Animations : toutes les animations sont
 * mises en pause puis on fixe currentTime, donc le rendu est deterministe.
 * Capture avec omitBackground pour garder le canal alpha.
 */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = __dirname;
const SORTIE = path.join(BASE, 'clips-cartes');
const IPS = 30;

const MARQUE = `<svg width="104" height="104" viewBox="0 0 320 320">
  <circle cx="252" cy="44" r="24" fill="#FF7755"/>
  <polygon points="160,40 300,110 160,180 20,110" fill="#1A8917"/>
  <polygon points="20,110 160,180 160,300 20,230" fill="#0F6A0E"/>
  <polygon points="300,110 160,180 160,300 300,230" fill="#38A832"/>
</svg>`;

const STYLE = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;background:transparent;overflow:hidden}
.zone{position:absolute;left:90px;right:90px;bottom:430px;
  font-family:'Inter',system-ui,sans-serif}
/* Voile sombre tres doux : le texte blanc doit rester lisible sur une image
   claire sans assombrir le plan. */
.voile{position:absolute;left:0;right:0;bottom:0;height:1000px;
  background:linear-gradient(to top,rgba(10,10,12,.62),rgba(10,10,12,0));
  opacity:0}
.regle{width:0;height:4px;background:#38A832;margin-bottom:26px}
.t{font-size:76px;font-weight:700;letter-spacing:-2.4px;line-height:1.08;color:#fff;
  text-shadow:0 2px 24px rgba(0,0,0,.45)}
.t em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#7CC46F;letter-spacing:-1px}
.l{display:block}
.sig{display:flex;align-items:center;gap:26px}
.sig .nom{font-size:84px;font-weight:700;letter-spacing:-2.8px;color:#fff;
  text-shadow:0 2px 24px rgba(0,0,0,.45)}
.url{margin-top:18px;font-size:34px;font-weight:600;letter-spacing:.5px;color:#9FE08F;
  text-shadow:0 2px 20px rgba(0,0,0,.5)}
`;

const INC = [
  { f: 'inc-1-notre-travail', sec: 1.91,
    corps: `<div class="regle"></div><div class="t">${'<span class="l">Ça, c\'est <em>notre travail.</em></span>'}</div>` },
  { f: 'inc-2-decider', sec: 2.60,
    corps: `<div class="regle"></div><div class="t">
      <span class="l">Le vôtre tient</span><span class="l">en un mot : <em>décider.</em></span></div>` },
  { f: 'inc-3-signature', sec: 1.03,
    corps: `<div class="sig">${MARQUE}<span class="nom">OuvreBox</span></div>
      <div class="url">ouvrebox.com</div>` },
];

function poser(dureeMs) {
  const E = 'cubic-bezier(.22,.9,.3,1)';
  const v = document.querySelector('.voile');
  if (v) v.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: 420, easing: 'linear', fill: 'both' });
  const r = document.querySelector('.regle');
  if (r) r.animate([{ width: '0px' }, { width: '120px' }],
    { duration: 520, delay: 120, easing: E, fill: 'both' });
  document.querySelectorAll('.t .l').forEach((l, i) =>
    l.animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }],
      { duration: 560, delay: 180 + i * 170, easing: E, fill: 'both' }));
  const s = document.querySelector('.sig');
  if (s) s.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }],
    { duration: 560, delay: 100, easing: E, fill: 'both' });
  const u = document.querySelector('.url');
  if (u) u.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: 480, delay: 360, easing: 'linear', fill: 'both' });
  // Sortie : tout se retire sur les 300 dernieres ms.
  const z = document.querySelector('.zone');
  z.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: Math.max(0, (dureeMs - 300) / dureeMs) },
             { opacity: 0, offset: 1 }], { duration: dureeMs, easing: 'linear', fill: 'both' });
  if (v) v.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: Math.max(0, (dureeMs - 300) / dureeMs) },
             { opacity: 0, offset: 1 }], { duration: dureeMs, easing: 'linear', fill: 'both' });
  document.getAnimations().forEach((a) => a.pause());
}

(async () => {
  fs.mkdirSync(SORTIE, { recursive: true });
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });

  for (const c of INC) {
    const n = Math.round(c.sec * IPS);
    const dir = path.join(SORTIE, '_f');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });

    await page.setContent(`<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet"/>
<style>${STYLE}</style></head><body>
<div class="voile"></div><div class="zone">${c.corps}</div></body></html>`,
      { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(poser, c.sec * 1000);

    for (let f = 0; f < n; f++) {
      await page.evaluate((ms) => {
        document.getAnimations().forEach((a) => { a.currentTime = ms; });
      }, (f / IPS) * 1000);
      await page.screenshot({
        path: path.join(dir, `f${String(f).padStart(4, '0')}.png`),
        omitBackground: true,
      });
    }

    // ProRes 4444 : seul format simple qui conserve proprement l'alpha.
    const mov = path.join(SORTIE, `${c.f}.mov`);
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
      '-framerate', String(IPS), '-i', path.join(dir, 'f%04d.png'),
      '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le',
      '-r', String(IPS), mov]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`  ${c.f}.mov  ${c.sec.toFixed(2)}s  ${n} images`);
  }

  await nav.close();
  console.log('\nIncrustations dans ' + SORTIE);
})();

#!/usr/bin/env node
'use strict';
/**
 * Photos de profil (1:1) et bannières (16:9) des 3 Pages Facebook.
 *
 * GPT Image rend mal le texte : on demande donc des emblèmes purement graphiques,
 * sans lettre ni chiffre. Le nom de la page est déjà affiché par Facebook à côté
 * de la photo, inutile de le répéter dans l'image.
 *
 * Usage : node page-visuals.js [decodes|radar|premier]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, 'creatives', 'pages');

const SANS_TEXTE =
  'Absolutely no text, no letters, no numbers, no words, no watermark, no signature anywhere in the image.';

const PAGES = {
  decodes: {
    nom: 'Marchés Décodés',
    profil:
      'Minimalist flat vector emblem centred on a solid deep navy background: a simple ' +
      'rising line chart made of three clean segments, drawn in warm off-white, enclosed ' +
      'in a thin circle. Generous margin around the emblem, perfectly centred, high contrast.',
    banniere:
      'Wide abstract banner, deep navy background with a very subtle geometric grid of thin ' +
      'off-white lines suggesting a chart, soft gradient, a lot of empty calm space, ' +
      'minimal editorial design, no focal object.',
  },
  radar: {
    nom: 'Le Radar des Marchés',
    profil:
      'Minimalist flat vector emblem centred on a solid dark teal background: concentric ' +
      'radar circles with a single small dot, drawn in pale mint, thin clean lines. ' +
      'Generous margin, perfectly centred, high contrast.',
    banniere:
      'Wide abstract banner, dark teal background with faint concentric radar arcs in pale ' +
      'mint, soft gradient, large areas of calm empty space, minimal editorial design.',
  },
  premier: {
    nom: 'Premier Pas en Bourse',
    profil:
      'Minimalist flat vector emblem centred on a solid forest green background: three ' +
      'simple ascending steps drawn in warm cream, clean geometric shapes, enclosed in a ' +
      'thin circle. Generous margin, perfectly centred, high contrast.',
    banniere:
      'Wide abstract banner, forest green background with faint ascending geometric steps ' +
      'in warm cream, soft gradient, large areas of calm empty space, minimal editorial design.',
  },
};

const hf = (args, timeout = 900000) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

(async () => {
  const only = process.argv[2];
  const noms = only ? [only] : Object.keys(PAGES);
  fs.mkdirSync(OUT, { recursive: true });

  for (const cle of noms) {
    const p = PAGES[cle];
    if (!p) throw new Error(`Page inconnue : ${cle}`);
    for (const [kind, ratio] of [['profil', '1:1'], ['banniere', '16:9']]) {
      console.log(`\n=== ${cle} / ${kind} ===`);
      let out;
      try {
        out = hf([
          'generate', 'create', 'gpt_image_2',
          '--prompt', JSON.stringify(`${p[kind]} ${SANS_TEXTE}`),
          '--aspect_ratio', ratio,
          '--resolution', '2k',
          '--wait', '--wait-timeout', '14m',
        ]);
      } catch (e) {
        console.log(`  ❌ ${String(e.message).split('\n')[0].slice(0, 120)}`);
        continue;
      }
      const url = (out.match(/https?:\/\/\S+\.(?:png|jpg|jpeg|webp)/i) || [])[0];
      if (!url) { console.log(`  ❌ pas d'URL : ${out.trim().slice(-140)}`); continue; }
      const dest = path.join(OUT, `${cle}-${kind}.png`);
      await download(url, dest);
      console.log(`  ✓ ${path.basename(dest)} (${Math.round(fs.statSync(dest).size / 1024)} Ko)`);
    }
  }
  console.log(`\nDossier : ${OUT}`);
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

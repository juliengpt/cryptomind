#!/usr/bin/env node
'use strict';
/**
 * Visuels des annonces Capital Nexus, en deux formats.
 *
 *  - 9:16 → Stories et Reels. Aucune légende n'est visible à l'écran, donc le message
 *    doit être dans l'image : overlay-ads.js incruste le texte au pixel près ensuite.
 *  - 1:1  → fil d'actualité. Le texte principal de l'annonce est affiché à côté,
 *    une image sans texte respire mieux et évite de répéter deux fois la même phrase.
 *
 * Comme pour les autres campagnes : GPT Image ne sait pas placer du texte, on ne lui
 * demande donc que la photo.
 *
 * Usage :
 *   node make-ads-capital-nexus.js            les 6 visuels
 *   node make-ads-capital-nexus.js A1         un seul angle
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, 'creatives', 'capital-nexus');

const STYLE =
  'Style photo iPhone authentique, non retouchee, lumiere naturelle, leger grain, ' +
  'interieur francais ordinaire et vecu. Pas une image de banque d images, pas de mannequin.';

const BANS =
  'INTERDIT : aucun chiffre, aucune courbe boursiere, aucun ecran de trading, aucun billet, ' +
  'aucun objet de luxe, aucun logo, aucun filigrane. AUCUN TEXTE, aucune lettre.';

const ANGLES = [
  {
    id: 'A1-part-de-zero',
    scene:
      "PHOTO : une femme d'une trentaine d'annees assise a la table de sa cuisine, telephone " +
      'en main, sourcils legerement fronces, concentree, une main contre la joue. Lumiere ' +
      'naturelle du matin par la fenetre.',
    l1: 'VOUS PARTEZ DE ZÉRO ?',
    l2: "C'est exactement à ça qu'on sert.",
    l3: 'Être rappelé →',
  },
  {
    id: 'A2-etf-explique',
    scene:
      "PHOTO : un homme d'une quarantaine d'annees assis dans un train en fin de journee, " +
      'telephone en main, regard attentif. Lumiere declinante par la fenetre, interieur de ' +
      'wagon sombre. Veste simple, pas de costume.',
    l1: "UN ETF, C'EST QUOI ?",
    l2: 'On vous explique avant que vous décidiez.',
    l3: 'Être rappelé →',
  },
  {
    id: 'A3-personne-ne-sait',
    scene:
      "PHOTO : un couple d'une trentaine d'annees a une table de salle a manger, l'un montrant " +
      "l'ecran de son telephone a l'autre qui se penche. Expressions curieuses et attentives, " +
      'ni euphoriques ni inquietes. Lumiere de fin d apres-midi.',
    l1: 'PERSONNE NE COMMENCE EN SACHANT',
    l2: 'Un conseiller vous rappelle sous 24 h.',
    l3: 'Être rappelé →',
  },
];

// Le bas du cadre doit rester sombre et vide : c'est la zone qui recevra le texte en 9:16.
const ZONE_TEXTE =
  "Le tiers inferieur de l'image est naturellement sombre et peu charge : aucun visage, " +
  'aucun objet important, aucun detail qui attire le regard.';

const hf = (args, timeout = 900000) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

(async () => {
  const only = process.argv.find((a) => /^A\d/.test(a));
  const liste = only ? ANGLES.filter((a) => a.id.startsWith(only)) : ANGLES;
  if (!liste.length) throw new Error(`Angle inconnu : ${only}`);
  fs.mkdirSync(OUT, { recursive: true });

  for (const ad of liste) {
    for (const [ratio, suffixe] of [['9:16', '916'], ['1:1', '11']]) {
      const dest = path.join(OUT, `${ad.id}-${suffixe}.png`);
      if (fs.existsSync(dest)) { console.log(`= ${path.basename(dest)} déjà là`); continue; }

      const prompt = [
        `Photographie verticale ${ratio}, cadree pour une publicite mobile.`,
        ad.scene,
        STYLE,
        ratio === '9:16' ? ZONE_TEXTE : '',
        BANS,
      ].filter(Boolean).join(' ');

      console.log(`\n=== ${ad.id} / ${ratio} ===`);
      let out;
      try {
        out = hf([
          'generate', 'create', 'gpt_image_2',
          '--prompt', JSON.stringify(prompt),
          '--aspect_ratio', ratio,
          '--resolution', '2k',
          '--wait', '--wait-timeout', '14m',
        ]);
      } catch (e) {
        console.log(`  ❌ ${String(e.message).split('\n')[0].slice(0, 160)}`);
        continue;
      }
      const url = (out.match(/https?:\/\/\S+\.(?:png|jpg|jpeg|webp)/i) || [])[0];
      if (!url) { console.log(`  ❌ pas d'URL : ${out.trim().slice(-160)}`); continue; }
      await download(url, dest);
      console.log(`  ✓ ${path.basename(dest)} (${Math.round(fs.statSync(dest).size / 1024)} Ko)`);
    }
  }
  console.log(`\nDossier : ${OUT}`);
  console.log('Incrustation du texte sur les 9:16 : voir overlay-ads.js');
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

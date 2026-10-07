#!/usr/bin/env node
'use strict';
/**
 * Génère les visuels publicitaires 9:16 avec texte incrusté (GPT Image 2),
 * les télécharge et vérifie leurs dimensions.
 *
 * Le texte étant rendu par le modèle, il faut TOUJOURS relire les accents à
 * l'écran avant diffusion : « Être », « ça », « € » sont les plus fragiles.
 *
 * Usage :
 *   node make-ads.js            génère toutes les créas définies ci-dessous
 *   node make-ads.js CR2        une seule
 *   node make-ads.js --cost     estimation, ne génère rien
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, 'creatives', 'ads');

// Mise en page commune : c'est elle qui a fonctionné sur la créa 1 après trois essais.
// Bloc entre 55 % et 72 % de la hauteur — plus bas, l'interface TikTok recouvre le bouton.
const LAYOUT =
  'MISE EN PAGE : bloc de texte entre 55% et 72% de la hauteur, jamais en dessous, ' +
  "car la zone basse est recouverte par l'interface TikTok. Le texte repose sur une zone " +
  'sombre et peu chargee de l image. Police sans-serif tres grasse et condensee, blanche. ' +
  'Ligne 2 a 45% de la taille de la ligne 1. Ligne 3 dans un bandeau clair arrondi a texte ' +
  'sombre, facon bouton. Aligne a gauche, marge laterale 8%.';

const BANS =
  'INTERDIT : aucun chiffre de performance, aucune courbe boursiere, aucun objet de luxe, ' +
  'aucun logo, aucun filigrane, aucun texte autre que les trois lignes indiquees.';

const STYLE =
  'Style photo iPhone authentique, non retouchee, lumiere naturelle, leger grain, ' +
  'interieur francais ordinaire. Pas une image de banque d images.';

const ADS = [
  {
    id: 'CR1-connaissez-cuisine',
    scene:
      "PHOTO : une femme d'une trentaine d'annees assise a la table de sa cuisine, telephone " +
      'en main, expression concentree et legerement hesitante, une main contre la joue. ' +
      "Lumiere naturelle du matin par la fenetre, interieur francais ordinaire et vecu. " +
      'Table en bois sombre occupant le bas du cadre.',
    l1: "VOUS N'Y CONNAISSEZ RIEN ?",
    l2: "C'est exactement pour ça qu'on vous appelle.",
    l3: 'Être rappelé →',
  },
  {
    id: 'CR2-199-train',
    scene:
      "PHOTO : un homme d'une quarantaine d'annees assis dans un train en fin de journee, " +
      'telephone en main, regard concentre. Lumiere declinante par la fenetre, interieur de ' +
      'wagon sombre. Veste simple, pas de costume. Le bas du cadre est occupe par une zone ' +
      'sombre et unie pour poser le texte.',
    l1: '199 € POUR COMMENCER',
    l2: 'Un conseiller ouvre votre compte avec vous.',
    l3: 'Être rappelé →',
  },
  {
    id: 'CR3-personne-couple',
    scene:
      "PHOTO : un couple d'une trentaine d'annees assis a une table de salle a manger, l'un " +
      "montrant l'ecran de son telephone a l'autre qui se penche pour regarder. Expressions " +
      'attentives et curieuses, ni euphoriques ni inquietes. Lumiere de fin d apres-midi. ' +
      'Table en bois sombre occupant le bas du cadre.',
    l1: 'PERSONNE NE COMMENCE EN SACHANT',
    l2: 'On vous accompagne au premier pas.',
    l3: 'Être rappelé →',
  },
];

/**
 * Deux modes :
 *  - photo seule (défaut) : le texte est incrusté ensuite par overlay-ads.js, au pixel
 *    près. GPT Image 2 ignore les consignes de position — il a placé le bouton à 82 %,
 *    86 % puis 90 % de la hauteur sur trois essais, alors que TikTok recouvre tout ce
 *    qui est sous 75 %. On ne lui confie donc plus la mise en page.
 *  - avec texte (--texte) : conservé pour comparaison, mais la position n'est pas fiable.
 */
function prompt(ad, avecTexte) {
  const base = [
    'Photographie verticale 9:16 (1080 x 1920), cadree pour une publicite mobile.',
    ad.scene,
    STYLE,
    "Le tiers inferieur de l'image doit etre naturellement sombre et peu charge : " +
      'aucun visage, aucun objet important, aucun detail qui attire le regard. ' +
      'Cette zone recevra du texte par la suite.',
  ];
  if (!avecTexte) {
    return base.concat([
      "AUCUN TEXTE dans l'image. Aucune lettre, aucun chiffre, aucun logo, aucun filigrane.",
      BANS,
    ]).join(' ');
  }
  return base
    .concat([
      'TEXTE A AFFICHER — reproduis-le EXACTEMENT, accents compris :',
      `Ligne 1, tres grande : « ${ad.l1} »`,
      `Ligne 2, moyenne : « ${ad.l2} »`,
      `Ligne 3, dans un bandeau plein clair : « ${ad.l3} »`,
      LAYOUT,
      BANS,
    ])
    .join(' ');
}

const hf = (args, timeout = 900000) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

(async () => {
  const args = process.argv.slice(2);
  const only = args.find((a) => !a.startsWith('--'));
  const costOnly = args.includes('--cost');
  const avecTexte = args.includes('--texte');
  const list = only ? ADS.filter((a) => a.id.startsWith(only)) : ADS;
  if (!list.length) throw new Error(`Aucune créa correspondant à « ${only} »`);
  fs.mkdirSync(OUT, { recursive: true });

  for (const ad of list) {
    const p = prompt(ad, avecTexte);
    if (costOnly) {
      const c = hf(['generate', 'cost', 'gpt_image_2', '--prompt', JSON.stringify(p), '--aspect_ratio', '9:16', '--resolution', '2k'], 120000);
      console.log(`${ad.id.padEnd(24)} ${c.trim().split('\n').pop()}`);
      continue;
    }

    console.log(`\n=== ${ad.id} ===`);
    console.log(`  « ${ad.l1} »`);
    let out;
    try {
      out = hf([
        'generate', 'create', 'gpt_image_2',
        '--prompt', JSON.stringify(p),
        '--aspect_ratio', '9:16',
        '--resolution', '2k',
        '--wait', '--wait-timeout', '14m',
      ]);
    } catch (e) {
      console.log(`  ❌ échec : ${String(e.message).split('\n')[0].slice(0, 120)}`);
      continue;
    }

    const url = (out.match(/https?:\/\/\S+\.(?:png|jpg|jpeg|webp)/i) || [])[0];
    if (!url) {
      console.log(`  ❌ aucune URL dans la réponse : ${out.trim().slice(-160)}`);
      continue;
    }
    const dest = path.join(OUT, avecTexte ? `${ad.id}.png` : `${ad.id}-photo.png`);
    await download(url, dest);
    const ko = Math.round(fs.statSync(dest).size / 1024);
    console.log(`  ✓ ${path.basename(dest)} (${ko} Ko)`);
  }

  if (!costOnly) {
    console.log(`\nDossier : ${OUT}`);
    console.log('⚠️ Relire les accents à l’écran avant diffusion : « Être », « ça », « € ».');
  }
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

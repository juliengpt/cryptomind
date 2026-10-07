#!/usr/bin/env node
'use strict';
/**
 * Incruste le texte publicitaire sur une photo, au pixel près, en 1080 × 1920.
 *
 * POURQUOI SÉPARER PHOTO ET TEXTE
 * GPT Image 2 produit d'excellentes photos mais ignore les consignes de position :
 * sur trois essais, il a placé le bouton à 82 %, 86 % puis 90 % de la hauteur, alors
 * que l'interface TikTok recouvre tout ce qui est en dessous de 75 %. Le texte était
 * donc invisible. Ici, la position est calculée, pas espérée.
 *
 * Le texte passe par des fichiers UTF-8 (option `textfile` de drawtext) : les accents
 * ne traversent jamais le shell, donc « Être », « ça » et « € » sortent toujours justes.
 *
 * Usage : node overlay-ads.js <photo.png> <sortie.png> "LIGNE 1" "Ligne 2" "Bouton →"
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const W = 1080;
const H = 1920;
const MARGIN = Math.round(W * 0.08); // 86 px

// Positions verticales, en fraction de la hauteur. Rien ne descend sous 0.72 :
// en dessous, TikTok superpose le pseudo, la légende et les boutons.
const Y_TITLE = 0.545;
const Y_SUB = 0.635;
const Y_BTN = 0.678;

const FONT_BOLD = 'C\\:/Windows/Fonts/impact.ttf'; // Impact : condensé et lourd, proche du rendu du modèle
const FONT_TXT = 'C\\:/Windows/Fonts/arialbd.ttf';

// Voile dégradé pré-calculé (transparent en haut → noir en bas). Un rectangle plein
// coupait l'image en deux ; un dégradé laisse la photo respirer tout en garantissant
// la lisibilité du texte.
const SCRIM = path.join(__dirname, 'creatives', 'ads', '_gradient.png');

const [, , src, dest, l1, l2, l3] = process.argv;
if (!src || !dest || !l1) {
  console.error('Usage : node overlay-ads.js <photo> <sortie> "LIGNE 1" "Ligne 2" "Bouton →"');
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tpads-'));
const textFile = (name, content) => {
  const p = path.join(tmp, `${name}.txt`);
  fs.writeFileSync(p, content, 'utf8');
  return p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
};

/**
 * Taille de police pour que la ligne tienne dans la largeur utile.
 * Le facteur est la largeur moyenne d'un caractère rapportée à la taille de police :
 * ~0,46 pour Impact (très condensé), ~0,55 pour Arial Bold.
 */
function fitSize(text, maxPx, base, facteur) {
  const est = text.length * base * facteur;
  return est > maxPx ? Math.floor((maxPx / est) * base) : base;
}

const usable = W - MARGIN * 2;
const sizeTitle = fitSize(l1, usable, 104, 0.46);
const sizeSub = l2 ? fitSize(l2, usable, 46, 0.55) : 0;
const sizeBtn = 44;

const filters = [
  `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}[bg]`,
  `[bg][1:v]overlay=0:0[v0]`,
  `[v0]drawtext=fontfile='${FONT_BOLD}':textfile='${textFile('l1', l1)}':fontcolor=white:` +
    `fontsize=${sizeTitle}:x=${MARGIN}:y=${Math.round(H * Y_TITLE)}[v1]`,
];

let last = 'v1';
if (l2) {
  filters.push(
    `[${last}]drawtext=fontfile='${FONT_TXT}':textfile='${textFile('l2', l2)}':fontcolor=white@0.92:` +
      `fontsize=${sizeSub}:x=${MARGIN}:y=${Math.round(H * Y_SUB)}[v2]`
  );
  last = 'v2';
}

if (l3) {
  // Bouton : drawtext avec fond plein. ffmpeg ne sait pas arrondir les coins ;
  // un bloc clair à fort contraste se lit quand même comme un bouton.
  filters.push(
    `[${last}]drawtext=fontfile='${FONT_TXT}':textfile='${textFile('l3', l3)}':fontcolor=0x0F172A:` +
      `fontsize=${sizeBtn}:x=${MARGIN + 32}:y=${Math.round(H * Y_BTN) + 28}:` +
      `box=1:boxcolor=white:boxborderw=32[v3]`
  );
  last = 'v3';
}

const r = spawnSync(
  FFMPEG,
  ['-y', '-loglevel', 'error', '-i', src, '-i', SCRIM, '-filter_complex', filters.join(';'), '-map', `[${last}]`, '-frames:v', '1', dest],
  { encoding: 'utf8' }
);
if (r.status !== 0) {
  console.error(`ERREUR ffmpeg :\n${(r.stderr || '').slice(0, 800)}`);
  process.exit(1);
}

const ko = Math.round(fs.statSync(dest).size / 1024);
console.log(`✓ ${path.basename(dest)} — ${W}×${H}, ${ko} Ko`);
console.log(`  titre ${sizeTitle}px à ${Math.round(Y_TITLE * 100)}% · bouton à ${Math.round(Y_BTN * 100)}%`);
fs.rmSync(tmp, { recursive: true, force: true });

#!/usr/bin/env node
'use strict';
/**
 * Montage d'un vrai spot publicitaire : plans muets + voix off + typographie.
 *
 *   node monter-spot.js <dossier> <sortie.mp4>
 *
 * Pourquoi ce fichier existe à côté de monter-ugc.js : ce dernier monte UN plan
 * où quelqu'un parle face caméra. Ici personne ne parle à l'image. La voix off
 * porte le film, les plans l'illustrent, et les questions s'affichent en grand.
 * Deux formats, deux monteurs — les mélanger produirait un script illisible.
 *
 * Ce que le montage fait, et pourquoi :
 *
 *  - il cale les coupes sur les SILENCES de la voix off. Une coupe au milieu
 *    d'une phrase s'entend ; une coupe dans une respiration est invisible ;
 *  - il applique le même étalonnage à tous les plans. Des plans générés
 *    séparément n'ont pas la même colorimétrie : sans cette passe, l'œil voit
 *    six images sans rapport au lieu d'un film ;
 *  - il ajoute une vignette discrète, qui fait le même travail de liant ;
 *  - les questions apparaissent en fondu et montent de quelques pixels. Un texte
 *    parfaitement immobile fait diaporama.
 *
 * La carte de fin n'est pas lue par la voix off : la mention légale récitée
 * casserait le ton. Elle s'affiche, c'est tout.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const W = 1080;
const H = 1920;
const VERT = '0x0B1F14';
const CREME = '#F2EADF';
const FIN = 3.2;                       // durée de la carte de fin, en secondes

const ANTON = 'C\\:/Windows/Fonts/impact.ttf';
const INTER = 'C\\:/Windows/Fonts/arialbd.ttf';

/**
 * Le découpage, calé sur les silences relevés dans la voix off.
 * `debut`/`fin` = position dans le film. `source` = le plan, `depuis` = où y entrer.
 * `vitesse` < 1 ralentit le plan (le dernier est ralenti pour tenir la fin).
 */
const SEQUENCE = [
  { source: 'plan1.mp4', depuis: 0, debut: 0.0,  fin: 4.0 },
  { source: 'plan3.mp4', depuis: 0, debut: 4.0,  fin: 5.6,  texte: 'Par où commencer ?' },
  { source: 'plan2.mp4', depuis: 0, debut: 5.6,  fin: 7.5,  texte: 'Comment ça marche\nvraiment ?' },
  { source: 'plan5.mp4', depuis: 0, debut: 7.5,  fin: 9.3,  texte: 'Pour combien\nde temps ?' },
  { source: 'plan4.mp4', depuis: 0, debut: 9.3,  fin: 13.3 },
  { source: 'plan6.mp4', depuis: 0, debut: 13.3, fin: 18.8, vitesse: 0.727 },
];

// Étalonnage commun + vignette : c'est ce qui fait tenir six plans ensemble.
const ETALONNAGE = 'eq=contrast=1.06:saturation=0.90:gamma=0.98,vignette=PI/5';

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 500)}`);
}

/** Écrit le texte dans un fichier : les accents ne traversent jamais le shell. */
function fichierTexte(texte, nom) {
  const p = path.join(require('os').tmpdir(), `${nom}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`);
  fs.writeFileSync(p, texte, 'utf8');
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

/** Incrustation d'une question : fondu en entrée et en sortie, léger mouvement vers le haut. */
function incrustation(texte, duree) {
  const f = fichierTexte(texte.toUpperCase(), 'question');
  const entree = 0.25;
  const sortie = Math.max(duree - 0.3, entree + 0.2);
  return (
    `drawtext=fontfile='${ANTON}':textfile='${f}':fontcolor=${CREME}:fontsize=104:` +
    `x=(w-text_w)/2:y=h*0.42-20*min(1\\,max(0\\,(t-${entree})/0.4)):line_spacing=14:` +
    `box=1:boxcolor=0x0B1F14@0.62:boxborderw=34:` +
    `alpha='if(lt(t,${entree}),0,if(lt(t,${entree + 0.35}),(t-${entree})/0.35,` +
    `if(lt(t,${sortie}),1,if(lt(t,${sortie + 0.3}),(${sortie + 0.3}-t)/0.3,0))))'`
  );
}

(async () => {
  const [dossier, sortie] = process.argv.slice(2);
  if (!dossier || !sortie) throw new Error('Usage : node monter-spot.js <dossier> <sortie.mp4>');

  const voix = path.join(dossier, 'vo-homme.wav');
  if (!fs.existsSync(voix)) throw new Error(`voix off absente : ${voix}`);

  const morceaux = [];

  // 1. Chaque plan : recadrage, vitesse, étalonnage, incrustation.
  SEQUENCE.forEach((s, i) => {
    const entree = path.join(dossier, s.source);
    if (!fs.existsSync(entree)) throw new Error(`plan absent : ${entree}`);
    const duree = s.fin - s.debut;
    const tmp = path.join(dossier, `_m${i}.mp4`);

    const filtres = [
      `scale=${W}:${H}:force_original_aspect_ratio=increase`,
      `crop=${W}:${H}`,
    ];
    if (s.vitesse) filtres.push(`setpts=${(1 / s.vitesse).toFixed(4)}*PTS`);
    filtres.push(ETALONNAGE);
    if (s.texte) filtres.push(incrustation(s.texte, duree));

    ff([
      '-ss', String(s.depuis), '-i', entree,
      '-t', duree.toFixed(3),
      '-an',
      '-vf', filtres.join(','),
      '-r', '30',
      '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-crf', '19', '-preset', 'medium', tmp,
    ]);
    morceaux.push(tmp);
    console.log(`  plan ${i + 1} : ${s.source} → ${duree.toFixed(1)} s${s.texte ? ' + texte' : ''}`);
  });

  // 2. Carte de fin, muette.
  const fMarque = fichierTexte('CAPITAL NEXUS', 'marque');
  const fCta = fichierTexte('Être rappelé', 'cta');
  const fRisque = fichierTexte(
    'Investir comporte un risque de perte en capital.\nContenu pédagogique — ni conseil, ni recommandation.', 'risque');
  const carte = path.join(dossier, '_fin.mp4');
  ff([
    '-f', 'lavfi', '-i', `color=c=${VERT}:s=${W}x${H}:d=${FIN}:r=30`,
    '-vf', [
      `drawtext=fontfile='${ANTON}':textfile='${fMarque}':fontcolor=${CREME}:fontsize=86:` +
        `x=(w-text_w)/2:y=h*0.36:alpha='min(1,t/0.4)'`,
      `drawtext=fontfile='${ANTON}':textfile='${fCta}':fontcolor=${CREME}:fontsize=128:` +
        `x=(w-text_w)/2:y=h*0.46:alpha='min(1,max(0,(t-0.25)/0.4))'`,
      `drawtext=fontfile='${INTER}':textfile='${fRisque}':fontcolor=0xF2EADF@0.6:fontsize=34:` +
        `x=(w-text_w)/2:y=h*0.82:line_spacing=12:alpha='min(1,max(0,(t-0.5)/0.4))'`,
    ].join(','),
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', '19', '-preset', 'medium', '-an', carte,
  ]);
  morceaux.push(carte);

  // 3. Collage de l'image, puis pose de la voix off sur toute la longueur.
  const liste = path.join(dossier, '_liste.txt');
  fs.writeFileSync(liste, morceaux.map((m) => `file '${path.basename(m)}'`).join('\n'));
  const muet = path.join(dossier, '_muet.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', liste, '-c', 'copy', muet]);

  ff([
    '-i', muet, '-i', voix,
    '-filter_complex', '[1:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart', sortie,
  ]);

  for (const f of [...morceaux, liste, muet]) { try { fs.unlinkSync(f); } catch {} }
  const mo = (fs.statSync(sortie).size / 1048576).toFixed(1);
  console.log(`\n✓ ${path.basename(sortie)} — ${(18.8 + FIN).toFixed(1)} s, ${W}×${H}, ${mo} Mo`);
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});

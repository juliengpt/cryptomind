#!/usr/bin/env node
'use strict';
/**
 * Montage d'une publicité UGC : on part du plan brut sous-titré d'Arcads et on en
 * fait une vraie annonce.
 *
 *   node monter-ugc.js <entree.mp4> <sortie.mp4> "ACCROCHE EN GROS"
 *
 * Ce que le montage ajoute, et pourquoi :
 *
 *  - une accroche en gros dès la première seconde : la personne doit comprendre
 *    de quoi on parle avant même d'écouter. C'est ce qui arrête le défilement ;
 *  - deux resserrages de cadre : un plan fixe de 16 s sur un visage, l'œil décroche.
 *    On ne coupe pas le son, on change juste l'échelle — la coupe reste invisible
 *    à l'oreille ;
 *  - une carte de fin de 2 s avec l'appel à l'action et l'avertissement légal.
 *    Elle n'est PAS dite par l'actrice : la faire réciter une mention légale
 *    casserait le ton du témoignage.
 *
 * Sortie en 1080 × 1920 : Arcads rend en 736 × 1312, en dessous de ce que Meta
 * recommande. On remonte à l'échelle attendue.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';
const FFPROBE = FFMPEG.replace('ffmpeg.exe', 'ffprobe.exe');

const W = 1080;
const H = 1920;
const FIN = 2.2;                       // durée de la carte de fin, en secondes
const VERT = '0x0B1F14';
const CREME = '#F2EADF';

// Chemins de polices pour drawtext : les deux-points doivent être échappés.
const ANTON = 'C\\:/Windows/Fonts/impact.ttf';
const INTER = 'C\\:/Windows/Fonts/arialbd.ttf';

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 400)}`);
}

const duree = (f) => Number(spawnSync(FFPROBE,
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f],
  { encoding: 'utf8' }).stdout.trim());

/** Écrit le texte dans un fichier : les accents ne traversent jamais le shell. */
function fichierTexte(texte, nom) {
  const p = path.join(require('os').tmpdir(), `${nom}-${Date.now()}.txt`);
  fs.writeFileSync(p, texte, 'utf8');
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

(async () => {
  const [entree, sortie, accroche] = process.argv.slice(2);
  if (!entree || !sortie || !accroche) {
    throw new Error('Usage : node monter-ugc.js <entree.mp4> <sortie.mp4> "ACCROCHE"');
  }
  if (!fs.existsSync(entree)) throw new Error(`fichier absent : ${entree}`);

  const d = duree(entree);
  console.log(`Plan source : ${d.toFixed(1)} s`);

  const fAccroche = fichierTexte(accroche.toUpperCase(), 'accroche');
  const fCta = fichierTexte('Être rappelé', 'cta');
  const fRisque = fichierTexte(
    'Investir comporte un risque de perte en capital.\nContenu pédagogique — ni conseil, ni recommandation.', 'risque');

  // 1. Le plan : mise à l'échelle, resserrages, accroche incrustée.
  //    Le zoom passe de 1.0 à 1.06 puis 1.12 d'un coup : ce sont les « coupes ».
  const tmp = path.join(path.dirname(sortie), '_plan.mp4');
  const zoom = `if(lt(t,5),1,if(lt(t,10),1.06,1.12))`;
  ff([
    '-i', entree,
    '-vf', [
      `scale=${W}:${H}:force_original_aspect_ratio=increase`,
      `crop=${W}:${H}`,
      `scale=iw*${'\''}${zoom}${'\''}:-2:eval=frame`,
      `crop=${W}:${H}`,
      // Accroche : présente de 0,2 s à 2,6 s, fondue en entrée et en sortie.
      `drawtext=fontfile='${ANTON}':textfile='${fAccroche}':fontcolor=${CREME}:fontsize=96:` +
        `x=(w-text_w)/2:y=h*0.13:line_spacing=10:` +
        `box=1:boxcolor=0x0B1F14@0.55:boxborderw=28:` +
        `alpha='if(lt(t,0.2),0,if(lt(t,0.5),(t-0.2)/0.3,if(lt(t,2.3),1,if(lt(t,2.6),(2.6-t)/0.3,0))))'`,
    ].join(','),
    '-c:a', 'aac', '-b:a', '192k', '-c:v', 'libx264', '-profile:v', 'high',
    '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', tmp,
  ]);

  // 2. Carte de fin, muette.
  const carte = path.join(path.dirname(sortie), '_fin.mp4');
  ff([
    '-f', 'lavfi', '-i', `color=c=${VERT}:s=${W}x${H}:d=${FIN}:r=30`,
    '-f', 'lavfi', '-i', `anullsrc=channel_layout=stereo:sample_rate=48000`,
    '-shortest',
    '-vf', [
      `drawtext=fontfile='${ANTON}':textfile='${fCta}':fontcolor=${CREME}:fontsize=120:` +
        `x=(w-text_w)/2:y=h*0.40`,
      `drawtext=fontfile='${INTER}':textfile='${fRisque}':fontcolor=0xF2EADF@0.6:fontsize=34:` +
        `x=(w-text_w)/2:y=h*0.80:line_spacing=12`,
    ].join(','),
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '20',
    '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', carte,
  ]);

  // 3. Collage, son normalisé au niveau des réseaux.
  ff([
    '-i', tmp, '-i', carte,
    '-filter_complex',
    '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a];[a]loudnorm=I=-14:TP=-1.5:LRA=11[an]',
    '-map', '[v]', '-map', '[an]',
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart', sortie,
  ]);

  for (const f of [tmp, carte]) fs.unlinkSync(f);
  const mo = (fs.statSync(sortie).size / 1048576).toFixed(1);
  console.log(`✓ ${path.basename(sortie)} — ${(d + FIN).toFixed(1)} s, ${W}×${H}, ${mo} Mo`);
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});

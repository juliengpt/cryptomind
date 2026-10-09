#!/usr/bin/env node
'use strict';
/**
 * Épisode de ~20 s d'un personnage viral, format Jean Phil :
 * un lieu calme, puis une rupture brutale et absurde.
 *
 * Seedance 2.0 plafonne à 15 s par plan. On fabrique donc :
 *   1. l'image de départ dans le NOUVEAU lieu, à partir de la référence du personnage
 *      (Nano Banana 2, guidé par l'image) — c'est ce qui garde son visage ;
 *   2. le plan A (10 s) depuis cette image ;
 *   3. le plan B (10 s) depuis la DERNIÈRE image du plan A — le mouvement continue ;
 *   4. le montage A+B, puis la normalisation du son à -14 LUFS.
 *
 * Contrainte Seedance connue : un seul mouvement continu par plan, aucun changement
 * de scène ou de temps décrit dans un même prompt, sinon échec silencieux.
 *
 * Usage : node persona-episode.js <episode>   (voir EPISODES)
 */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const DIR = path.join(__dirname, 'creatives', 'personas');
const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const COMMON =
  'One single continuous shot, handheld smartphone footage filmed by a passer-by, slight natural shake. ' +
  'Photorealistic, natural light. The character never speaks. Ambient sound of the place only, no music, ' +
  'no voice. No text, no subtitles, no logos.';

const EPISODES = {
  'gaston-louvre': {
    ref: 'gaston-reference.png',
    place:
      'The exact same elderly man from the reference image, identical face, white combed-back hair, ' +
      'bottle-green three-piece tweed suit, burgundy bow tie, gold padlock pin. He stands calmly in a ' +
      'grand Parisian museum gallery with classical paintings, a few visitors around, hands behind his ' +
      'back, contemplating a painting. Vertical smartphone photo, natural light, photorealistic.',
    shotA:
      'The elderly man stands calmly contemplating the painting, hands behind his back. After two ' +
      'seconds he suddenly turns toward the camera and breaks into a flawless, smooth, exaggerated ' +
      'moonwalk across the polished gallery floor, gliding backward with perfect rhythm. Visitors stop ' +
      'and stare, astonished.',
    shotB:
      'The elderly man keeps moonwalking smoothly across the gallery floor, then spins once and freezes ' +
      'in a perfect pose. He calmly straightens his bow tie, smooths his white hair, and walks away with ' +
      'dignity as if nothing happened, while astonished visitors watch him leave.',
  },
};

const hf = (args, timeout = 1500000) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

function urlOf(out, exts) {
  return (out.match(new RegExp(`https?:\\/\\/\\S+\\.(?:${exts})`, 'i')) || [])[0];
}

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 300)}`);
}

async function video(startImage, prompt, dest) {
  const out = hf([
    'generate', 'create', 'seedance_2_0',
    '--prompt', JSON.stringify(`${prompt} ${COMMON}`),
    '--start-image', `"${startImage}"`,
    '--duration', '10',
    '--aspect_ratio', '9:16',
    '--resolution', '720p',
    '--wait', '--wait-timeout', '24m',
  ]);
  const url = urlOf(out, 'mp4|mov|webm');
  if (!url) throw new Error(`pas d'URL vidéo : ${out.trim().slice(-160)}`);
  await download(url, dest);
}

(async () => {
  const name = process.argv[2];
  const ep = EPISODES[name];
  if (!ep) throw new Error(`Épisode inconnu. Disponibles : ${Object.keys(EPISODES).join(', ')}`);
  const p = (s) => path.join(DIR, `${name}-${s}`);

  // 1. Image de départ dans le nouveau lieu, guidée par la référence
  console.log('1/4 image de départ…');
  const out = hf([
    'generate', 'create', 'nano_banana_2',
    '--prompt', JSON.stringify(ep.place),
    '--image', `"${path.join(DIR, ep.ref)}"`,
    '--aspect_ratio', '9:16',
    '--wait', '--wait-timeout', '14m',
  ]);
  const imgUrl = urlOf(out, 'png|jpg|jpeg|webp');
  if (!imgUrl) throw new Error(`pas d'URL image : ${out.trim().slice(-160)}`);
  await download(imgUrl, p('start.png'));
  console.log('   ✓ start.png');

  // 2. Plan A
  console.log('2/4 plan A (10 s)…');
  await video(p('start.png'), ep.shotA, p('A.mp4'));
  console.log('   ✓ A.mp4');

  // 3. Plan B depuis la dernière image de A
  ff(['-sseof', '-0.1', '-i', p('A.mp4'), '-frames:v', '1', '-update', '1', p('A-last.png')]);
  console.log('3/4 plan B (10 s), enchaîné sur la dernière image de A…');
  await video(p('A-last.png'), ep.shotB, p('B.mp4'));
  console.log('   ✓ B.mp4');

  // 4. Montage + son normalisé à -14 LUFS (standard TikTok/Instagram).
  // Collage bout à bout = jonction visible (image répétée, élan qui repart de zéro).
  // On coupe donc les 0,25 s de début de B et on resserre B de 18 % : la coupe se lit
  // comme un jump cut voulu. Un fondu laisse le personnage en double sur 3-4 images.
  console.log('4/4 montage…');
  ff([
    '-i', p('A.mp4'), '-ss', '0.25', '-i', p('B.mp4'),
    '-filter_complex',
    '[0:v]fps=24,format=yuv420p,setsar=1[a];' +
      '[1:v]fps=24,setpts=PTS-STARTPTS,scale=iw*1.18:-2,crop=720:1280,format=yuv420p,setsar=1[b];' +
      '[a][b]concat=n=2:v=1:a=0[v];[0:a][1:a]acrossfade=d=0.15[ax];' +
      '[ax]loudnorm=I=-14:TP=-1.5:LRA=11[an]',
    '-map', '[v]', '-map', '[an]',
    // yuv420p obligatoire : en 4:4:4, ni Windows ni les téléphones ne lisent la vidéo
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium',
    '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart',
    p('final.mp4'),
  ]);
  const mo = (fs.statSync(p('final.mp4')).size / 1048576).toFixed(1);
  console.log(`   ✓ ${name}-final.mp4 (${mo} Mo)`);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.message).split('\n')[0].slice(0, 300)}`);
  process.exit(1);
});

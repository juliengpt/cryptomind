#!/usr/bin/env node
'use strict';
/**
 * Première vidéo de chaque personnage, en image-vers-vidéo (Seedance 2.0).
 *
 * On part TOUJOURS de l'image du personnage comme première image : redécrire le
 * personnage en texte seul produit un visage différent à chaque génération.
 *
 * Contrainte Seedance connue (25/08) : en plan unique, un prompt qui décrit un
 * changement de scène ou de temps échoue en silence. Une seule action continue.
 *
 * Usage : node persona-video.js [gaston|octave]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DIR = path.join(__dirname, 'creatives', 'personas');

const COMMON =
  'One single continuous shot, static camera, no cuts. Photorealistic, natural light, subtle film grain. ' +
  'The character never speaks. Ambient sound only, no voice, no music. ' +
  'No text, no subtitles, no logos anywhere.';

const VIDEOS = {
  gaston: {
    start: 'gaston-scene.png',
    prompt:
      'The elderly man in the green tweed suit sits at the cafe table holding his baguette. A stranger\'s ' +
      'hand enters the frame from the right, offering a few banknotes for the baguette. He slowly looks ' +
      'down at the baguette, then up at the hand, then calmly and slowly shakes his head, holding the ' +
      'baguette a little tighter against him. The hand withdraws. He looks back at the camera, unmoved.',
  },
  octave: {
    start: 'octave-scene.png',
    prompt:
      'The man with the platinum bob and glowing blue monocle stands on the stone esplanade. He slowly ' +
      'lowers his raised arm, pauses, then with his index finger traces one slow, precise diagonal line ' +
      'in the air from low left to high right, as if drawing a rising trend line. His monocle glows a ' +
      'little brighter. He gives one small satisfied nod, then turns and walks calmly out of frame.',
  },
};

const hf = (args) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout: 1500000, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

(async () => {
  const only = process.argv[2];
  const names = only ? [only] : Object.keys(VIDEOS);
  for (const name of names) {
    const v = VIDEOS[name];
    console.log(`\n=== ${name} ===`);
    let out;
    try {
      out = hf([
        'generate', 'create', 'seedance_2_0',
        '--prompt', JSON.stringify(`${v.prompt} ${COMMON}`),
        '--start-image', `"${path.join(DIR, v.start)}"`,
        '--duration', '8',
        '--aspect_ratio', '9:16',
        '--resolution', '720p',
        '--wait', '--wait-timeout', '24m',
      ]);
    } catch (e) {
      console.log(`  ❌ ${String(e.message).split('\n')[0].slice(0, 160)}`);
      continue;
    }
    const url = (out.match(/https?:\/\/\S+\.(?:mp4|mov|webm)/i) || [])[0];
    if (!url) {
      console.log(`  ❌ pas d'URL : ${out.trim().slice(-160)}`);
      continue;
    }
    const dest = path.join(DIR, `${name}-video-01.mp4`);
    await download(url, dest);
    console.log(`  ✓ ${path.basename(dest)} (${Math.round(fs.statSync(dest).size / 1024)} Ko)`);
  }
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

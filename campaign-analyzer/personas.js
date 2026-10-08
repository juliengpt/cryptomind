#!/usr/bin/env node
'use strict';
/**
 * Images de référence des personnages viraux (style Jean Phil).
 *
 * Pour chaque personnage : une référence neutre (fond uni, corps entier, visage net)
 * qui servira de base à TOUTES les vidéos pour garder un personnage identique, et une
 * mise en situation dans son décor récurrent.
 *
 * La description physique est volontairement identique mot pour mot entre les deux
 * prompts : c'est elle qui ancre la cohérence du personnage.
 *
 * Usage : node personas.js [gaston|octave]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, 'creatives', 'personas');

const STYLE =
  'Photorealistic, shot on a 35mm camera, natural light, subtle film grain, documentary realism. ' +
  'No text, no letters, no logos, no watermark anywhere in the image.';

const PERSONAS = {
  gaston: {
    look:
      'GASTON: a dapper French man in his early seventies, slim, upright posture, neatly combed-back ' +
      'white hair, clean-shaven, sharp blue eyes, calm stubborn expression. He wears a bottle-green ' +
      'three-piece tweed suit, crisp white shirt, burgundy bow tie, polished brown brogues, and a tiny ' +
      'gold padlock pin on his left lapel.',
    reference:
      'Full-body character reference, standing straight facing the camera, arms relaxed, plain warm grey ' +
      'studio background, even soft lighting, the whole figure visible from head to shoes.',
    scene:
      'Sitting alone at a small round table on a classic Parisian cafe terrace, a cafe creme in front of ' +
      'him, holding a baguette firmly on his lap, looking straight at the camera with a polite but ' +
      'unmovable expression, as if he just refused to sell it. Late afternoon light, blurred passers-by.',
  },
  octave: {
    look:
      'OCTAVE: a lean androgynous man in his early thirties, very pale skin, a perfectly geometric ' +
      'platinum-silver bob haircut with a razor-straight fringe, neutral focused expression. He wears a ' +
      'slim pearl-grey suit without a single crease, a matching grey turtleneck, and a round monocle over ' +
      'his right eye that emits a faint cool blue glow.',
    reference:
      'Full-body character reference, standing straight facing the camera, arms relaxed, plain cool light ' +
      'grey studio background, even soft lighting, the whole figure visible from head to shoes.',
    scene:
      'Standing on the vast stone esplanade of La Defense in Paris among glass skyscrapers, right arm ' +
      'raised, index finger slowly tracing an invisible diagonal line in the air toward the sky, ' +
      'satisfied calm look. Overcast soft daylight, a few blurred office workers in the distance.',
  },
};

const hf = (args) =>
  execFileSync('higgsfield', args, { encoding: 'utf8', timeout: 900000, maxBuffer: 32 * 1024 * 1024, shell: true });

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

(async () => {
  const only = process.argv[2];
  const names = only ? [only] : Object.keys(PERSONAS);
  fs.mkdirSync(OUT, { recursive: true });

  for (const name of names) {
    const p = PERSONAS[name];
    if (!p) throw new Error(`Personnage inconnu : ${name}`);
    for (const kind of ['reference', 'scene']) {
      const prompt = `${p.look} ${p[kind]} ${STYLE}`;
      console.log(`\n=== ${name} / ${kind} ===`);
      let out;
      try {
        out = hf([
          'generate', 'create', 'gpt_image_2',
          '--prompt', JSON.stringify(prompt),
          '--aspect_ratio', '9:16',
          '--resolution', '2k',
          '--wait', '--wait-timeout', '14m',
        ]);
      } catch (e) {
        console.log(`  ❌ ${String(e.message).split('\n')[0].slice(0, 140)}`);
        continue;
      }
      const url = (out.match(/https?:\/\/\S+\.(?:png|jpg|jpeg|webp)/i) || [])[0];
      if (!url) {
        console.log(`  ❌ pas d'URL : ${out.trim().slice(-150)}`);
        continue;
      }
      const dest = path.join(OUT, `${name}-${kind}.png`);
      await download(url, dest);
      console.log(`  ✓ ${path.basename(dest)} (${Math.round(fs.statSync(dest).size / 1024)} Ko)`);
    }
  }
  console.log(`\nDossier : ${OUT}`);
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

#!/usr/bin/env node
'use strict';
/**
 * Assemble la voix off a partir de segments generes phrase par phrase, et ecrit
 * le minutage des sous-titres tire des MEMES durees.
 *
 *   node batir-voix.js <dossier>
 *
 * Pourquoi passer par des segments plutot qu'une seule generation : un sous-titre
 * decale est pire que pas de sous-titre. En mesurant chaque phrase isolement, le
 * calage n'est plus devine, il est exact par construction. Ca donne en prime la
 * maitrise du rythme — le generateur expediait deux questions en une seconde.
 *
 * Sortie : <dossier>/vo.wav et <dossier>/plan-montage.json
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';
const FFPROBE = FFMPEG.replace('ffmpeg.exe', 'ffprobe.exe');

/**
 * Les phrases, dans l'ordre, avec le silence a menager APRES chacune.
 * Les respirations ne sont pas decoratives : elles donnent au spectateur le temps
 * de lire le sous-titre, et separent les trois questions pour qu'elles ne se
 * confondent pas.
 */
/**
 * Les phrases viennent de <dossier>/phrases.json quand il existe. La liste
 * ci-dessous n'est que le repli historique du premier spot : coder les phrases
 * en dur interdisait d'avoir deux montages en cours.
 */
const PHRASES_DEFAUT = [
  { fichier: '1.wav', texte: 'La bourse, tout le monde en parle.',          apres: 0.18 },
  { fichier: '2.wav', texte: 'Personne ne vous explique par où commencer.', apres: 0.30 },
  { fichier: '3.wav', texte: 'Un ETF ?',                                    apres: 0.16 },
  { fichier: '4.wav', texte: 'Combien pour débuter ?',                      apres: 0.16 },
  { fichier: '5.wav', texte: 'Et si j\'en ai besoin avant ?',               apres: 0.28 },
  { fichier: '6.wav', texte: 'Ce ne sont pas des questions de débutant.\nCe sont les bonnes.', apres: 0.22 },
  { fichier: '7.wav', texte: 'On vous rappelle.',                           apres: 0.00 },
];

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 400)}`);
}

const duree = (f) => Number(spawnSync(FFPROBE,
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f],
  { encoding: 'utf8' }).stdout.trim());

/** Retire le silence en tete et en queue : le generateur rembourre ses sorties. */
const DETOURE =
  'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,' +
  'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse';

(async () => {
  const dossier = process.argv[2];
  if (!dossier) throw new Error('Usage : node batir-voix.js <dossier>');
  const vo = path.join(dossier, 'vo');

  const surMesure = path.join(dossier, 'phrases.json');
  const PHRASES = fs.existsSync(surMesure)
    ? JSON.parse(fs.readFileSync(surMesure, 'utf8'))
    : PHRASES_DEFAUT;

  const morceaux = [];
  const cues = [];
  let t = 0;

  PHRASES.forEach((p, i) => {
    const src = path.join(vo, p.fichier);
    if (!fs.existsSync(src)) throw new Error(`segment absent : ${src}`);
    const net = path.join(vo, `_net${i}.wav`);
    ff(['-i', src, '-af', DETOURE, '-ar', '48000', '-ac', '2', net]);
    const d = duree(net);

    cues.push({ t0: Number(t.toFixed(3)), t1: Number((t + d).toFixed(3)), texte: p.texte });
    morceaux.push(net);
    console.log(`  ${String(i + 1).padStart(2)} ${t.toFixed(2)} → ${(t + d).toFixed(2)}  ${p.texte.split('\n')[0].slice(0, 44)}`);

    t += d + p.apres;
    if (p.apres > 0) {
      const blanc = path.join(vo, `_blanc${i}.wav`);
      ff(['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
        '-t', p.apres.toFixed(3), blanc]);
      morceaux.push(blanc);
    }
  });

  const liste = path.join(vo, '_liste.txt');
  fs.writeFileSync(liste, morceaux.map((m) => `file '${path.basename(m)}'`).join('\n'));
  const sortie = path.join(dossier, 'vo.wav');
  ff(['-f', 'concat', '-safe', '0', '-i', liste, '-c', 'copy', sortie]);

  for (const f of [...morceaux, liste]) { try { fs.unlinkSync(f); } catch {} }

  const plan = { voix: 'vo.wav', duree: Number(t.toFixed(3)), cues };
  fs.writeFileSync(path.join(dossier, 'plan-montage.json'), JSON.stringify(plan, null, 2) + '\n');
  console.log(`\n✓ vo.wav — ${t.toFixed(2)} s, ${cues.length} sous-titres`);
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});

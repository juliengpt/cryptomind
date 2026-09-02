#!/usr/bin/env node
'use strict';
/**
 * Normalise le volume d'une vidéo aux standards des plateformes sociales.
 *
 * Les vidéos sorties de Marketing Studio arrivent vers -24 LUFS, alors que
 * TikTok, Instagram et YouTube visent environ -14 LUFS. Une vidéo 10 dB sous
 * la cible s'entend deux fois moins fort que le reste du fil : le spectateur
 * scrolle avant même d'avoir compris qu'il fallait monter le son.
 *
 * Deux passes : la première mesure, la seconde applique la correction exacte.
 * Une passe unique se contente d'une estimation et rate souvent la cible.
 *
 * Usage : node normalize-audio.js <entree.mp4> [sortie.mp4] [cible_LUFS]
 */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const input = process.argv[2];
if (!input) {
  console.error('Usage : node normalize-audio.js <entree.mp4> [sortie.mp4] [cible_LUFS]');
  process.exit(1);
}
const abs = path.resolve(input);
if (!fs.existsSync(abs)) {
  console.error(`Fichier introuvable : ${abs}`);
  process.exit(1);
}
const out = path.resolve(process.argv[3] || abs.replace(/\.mp4$/i, '-son.mp4'));
const TARGET = Number(process.argv[4]) || -14; // standard des plateformes sociales
const TP = -1.5; // crête vraie : marge anti-saturation après ré-encodage

const ff = (args) =>
  execFileSync(FFMPEG, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });

/**
 * ffmpeg écrit ses mesures sur stderr MÊME quand il réussit. execFileSync ne
 * rend stderr que sur exception : avec un code de sortie 0, la mesure était
 * invisible. spawnSync, lui, rend toujours les deux flux.
 */
function ffStderr(args) {
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return (r.stderr || '') + (r.stdout || '');
}

function measure(file) {
  const out = ffStderr(['-hide_banner', '-i', file, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  const m = out.match(/I:\s*(-?[\d.]+)\s*LUFS/);
  return m ? Number(m[1]) : null;
}

(async () => {
  const before = measure(abs);
  console.log(`Avant : ${before !== null ? before + ' LUFS' : '(non mesurable)'}`);

  // Passe 1 — mesure destinée au filtre loudnorm
  const stats = ffStderr([
    '-hide_banner', '-i', abs,
    '-af', `loudnorm=I=${TARGET}:TP=${TP}:LRA=11:print_format=json`,
    '-f', 'null', '-',
  ]);
  const jsonMatch = stats.match(/\{[\s\S]*?\}/g);
  const measured = jsonMatch ? JSON.parse(jsonMatch[jsonMatch.length - 1]) : null;

  const filter = measured
    ? `loudnorm=I=${TARGET}:TP=${TP}:LRA=11:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:` +
      `measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`
    : `loudnorm=I=${TARGET}:TP=${TP}:LRA=11`;

  if (!measured) console.log('  (mesure de la passe 1 indisponible — correction en passe simple)');

  // Passe 2 — application. La vidéo est copiée telle quelle : aucune perte d'image.
  ff(['-y', '-loglevel', 'error', '-i', abs, '-af', filter, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', out]);

  const after = measure(out);
  console.log(`Après : ${after !== null ? after + ' LUFS' : '(non mesurable)'}  → cible ${TARGET}`);
  const kb = Math.round(fs.statSync(out).size / 1024);
  console.log(`Écrit : ${out} (${kb} Ko)`);
  if (after !== null && Math.abs(after - TARGET) > 1.5) {
    console.log(`⚠️ Écart de ${(after - TARGET).toFixed(1)} dB à la cible — à vérifier.`);
  }
})().catch((e) => {
  console.error(`ERREUR: ${e.message.split('\n')[0]}`);
  process.exit(1);
});

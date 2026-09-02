#!/usr/bin/env node
'use strict';
/**
 * Fabrique de créas : génère des vidéos publicitaires, puis les NOTE avant de les diffuser.
 *
 * Le point important est la notation. « Plus attirante » est une opinion ; le Virality
 * Predictor de Higgsfield (job `brain_activity`) donne une mesure — force du hook, rétention,
 * risque de décrochage. On génère plusieurs candidates, on les note, et on ne monte en
 * campagne que les meilleures. Tester une créa sur Meta coûte des dizaines de dollars ;
 * la noter en amont coûte quelques crédits.
 *
 * Format : 15 s (contre 8 s pour les créas actuelles), 9:16, son généré.
 *
 * Usage :
 *   node creative-factory.js --cost          estime le coût en crédits, ne génère rien
 *   node creative-factory.js --angle D-analyste-nuit
 *   node creative-factory.js                 génère tous les angles puis les note
 *   node creative-factory.js --score-only <fichier.mp4>
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CREATIVES = path.join(__dirname, 'creatives');
const OUT = path.join(CREATIVES, 'out');
const ANGLES = path.join(CREATIVES, 'angles.json');
const MANIFEST = path.join(__dirname, 'state', 'creative-manifest.json');

const args = process.argv.slice(2);
const COST_ONLY = args.includes('--cost');
const ANGLE_FILTER = args.includes('--angle') ? args[args.indexOf('--angle') + 1] : null;
const SCORE_ONLY = args.includes('--score-only') ? args[args.indexOf('--score-only') + 1] : null;

const log = (...m) => console.log(...m);

/** Appelle le CLI higgsfield. Les générations sont longues : timeout large. */
function hf(argv, { timeout = 1800000 } = {}) {
  return execFileSync('higgsfield', argv, {
    encoding: 'utf8',
    timeout,
    maxBuffer: 32 * 1024 * 1024,
    shell: true,
  });
}

function hfJson(argv, opts) {
  const raw = hf([...argv, '--json'], opts);
  const start = raw.indexOf('[') >= 0 && (raw.indexOf('[') < raw.indexOf('{') || raw.indexOf('{') === -1)
    ? raw.indexOf('[')
    : raw.indexOf('{');
  if (start === -1) throw new Error(`Sortie non-JSON : ${raw.slice(0, 200)}`);
  return JSON.parse(raw.slice(start));
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  } catch {
    return { generated: [] };
  }
}

function writeManifest(m) {
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 2));
}

/** Extrait la première URL de média d'une réponse de job. */
function mediaUrl(job) {
  const seen = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && /^https?:\/\/.*\.(mp4|webm|mov)(\?|$)/i.test(v)) seen.push(v);
      else if (typeof v === 'object') walk(v);
    }
  };
  walk(job);
  return seen[0] || null;
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Téléchargement échoué (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return dest;
}

/** Note une vidéo avec le Virality Predictor. Renvoie null si indisponible. */
function scoreVideo(file) {
  try {
    const jobs = hfJson(['generate', 'create', 'brain_activity', '--video', `"${file}"`, '--wait'], {
      timeout: 1200000,
    });
    const job = Array.isArray(jobs) ? jobs[0] : jobs;
    const flat = JSON.stringify(job);
    const overall = flat.match(/"overall[_a-z]*score"\s*:\s*([\d.]+)/i);
    const sustain = flat.match(/"sustain[_a-z]*"\s*:\s*([\d.]+)/i);
    const report = flat.match(/(https:\/\/[^"]*virality-predictor[^"]*)/);
    return {
      overall: overall ? Number(overall[1]) : null,
      sustain: sustain ? Number(sustain[1]) : null,
      report: report ? report[1] : null,
    };
  } catch (err) {
    log(`    (notation indisponible : ${String(err.message).split('\n')[0].slice(0, 90)})`);
    return null;
  }
}

(async () => {
  if (SCORE_ONLY) {
    log(`→ Notation de ${SCORE_ONLY}…`);
    const s = scoreVideo(path.resolve(SCORE_ONLY));
    log(s ? JSON.stringify(s, null, 2) : 'Notation impossible.');
    return;
  }

  const cfg = JSON.parse(fs.readFileSync(ANGLES, 'utf8'));
  let angles = cfg.angles;
  if (ANGLE_FILTER) angles = angles.filter((a) => a.id === ANGLE_FILTER);
  if (!angles.length) throw new Error(`Aucun angle correspondant à « ${ANGLE_FILTER} »`);

  fs.mkdirSync(OUT, { recursive: true });

  const baseArgs = (a) => [
    'generate',
    'create',
    'seedance_2_0',
    '--prompt',
    JSON.stringify(a.prompt),
    '--duration',
    String(cfg.duration),
    '--aspect_ratio',
    cfg.aspectRatio,
    '--resolution',
    cfg.resolution,
  ];

  if (COST_ONLY) {
    log(`Estimation pour ${angles.length} vidéo(s) de ${cfg.duration}s en ${cfg.resolution} :\n`);
    for (const a of angles) {
      try {
        const out = hf(['generate', 'cost', ...baseArgs(a).slice(2)], { timeout: 120000 });
        log(`  ${a.id.padEnd(20)} ${out.trim().split('\n').pop()}`);
      } catch (err) {
        log(`  ${a.id.padEnd(20)} (estimation indisponible : ${String(err.message).slice(0, 70)})`);
      }
    }
    log('\n(--cost : rien généré)');
    return;
  }

  const manifest = readManifest();
  const results = [];

  for (const a of angles) {
    log(`\n=== ${a.id} — ${a.label} ===`);
    log(`  « ${a.hook} »`);
    log(`  génération ${cfg.duration}s ${cfg.aspectRatio} ${cfg.resolution}…`);

    let job;
    try {
      const jobs = hfJson([...baseArgs(a), '--wait', '--wait-timeout', '25m']);
      job = Array.isArray(jobs) ? jobs[0] : jobs;
    } catch (err) {
      log(`  ❌ génération échouée : ${String(err.message).split('\n')[0].slice(0, 140)}`);
      continue;
    }

    const url = mediaUrl(job);
    if (!url) {
      log('  ❌ aucune URL vidéo dans la réponse.');
      continue;
    }

    const dest = path.join(OUT, `${a.id}-${cfg.duration}s-9x16.mp4`);
    await download(url, dest);
    const kb = Math.round(fs.statSync(dest).size / 1024);
    log(`  ✓ ${path.basename(dest)} (${kb} Ko)`);

    log('  notation (hook, rétention)…');
    const score = scoreVideo(dest);
    if (score && score.overall !== null) {
      log(`  → score ${score.overall}/100${score.sustain !== null ? ` | rétention ${score.sustain}` : ''}`);
      if (score.report) log(`     rapport : ${score.report}`);
    }

    const entry = {
      id: a.id,
      label: a.label,
      hook: a.hook,
      copy: a.copy,
      file: dest,
      durationSec: cfg.duration,
      aspectRatio: cfg.aspectRatio,
      createdAt: new Date().toISOString(),
      score,
      uploadedToMeta: false,
    };
    results.push(entry);
    manifest.generated = manifest.generated.filter((g) => g.id !== a.id).concat(entry);
    writeManifest(manifest);
  }

  if (!results.length) {
    log('\nAucune créa produite.');
    return;
  }

  const ranked = [...results].sort((x, y) => (y.score?.overall ?? -1) - (x.score?.overall ?? -1));
  log('\n=== Classement ===');
  ranked.forEach((r, i) => {
    log(`  ${i + 1}. ${r.id} — ${r.score?.overall ?? 'non noté'} — ${path.basename(r.file)}`);
  });
  log(`\nManifeste : ${MANIFEST}`);
  log(
    `\n⚠️ Le montage dans Meta reste MANUEL : l'app est en mode développement, l'API refuse\n` +
      `   la création de créatifs. Utiliser Ads Manager → Create → « Set up creative →\n` +
      `   Video ad → Upload » (méthode fiable), ou : node creative-upload.js <id>`
  );
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

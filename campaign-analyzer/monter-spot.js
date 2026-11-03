#!/usr/bin/env node
'use strict';
/**
 * Montage d'un vrai spot publicitaire : plans muets + voix off + typographie
 * + sous-titres incrustes.
 *
 *   node monter-spot.js <dossier> <sortie.mp4>
 *
 * Pourquoi ce fichier existe a cote de monter-ugc.js : ce dernier monte UN plan
 * ou quelqu'un parle face camera. Ici personne ne parle a l'image. La voix off
 * porte le film, les plans l'illustrent.
 *
 * Ce que le montage fait, et pourquoi :
 *
 *  - il cale les coupes sur les SILENCES de la voix off. Une coupe au milieu
 *    d'une phrase s'entend ; une coupe dans une respiration est invisible ;
 *  - il applique le meme etalonnage a tous les plans. Des plans generes
 *    separement n'ont pas la meme colorimetrie : sans cette passe, l'oeil voit
 *    huit images sans rapport au lieu d'un film ;
 *  - il incruste les sous-titres. Sur Meta l'ecrasante majorite des vues se font
 *    sans le son : un spot porte par une voix off et non sous-titre ne dit rien ;
 *  - les sous-titres restent AU-DESSUS du quart inferieur de l'image, que
 *    l'interface de Meta recouvre.
 *
 * Le minutage vient de plan-montage.json, ecrit par batir-voix.js a partir des
 * durees reelles de chaque phrase : le calage est exact, jamais estime.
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
const FIN = 2.5;                       // duree de la carte de fin, en secondes
const AMPLEUR_ZOOM = 0.09;             // 9 % de course : perceptible, jamais voyant

const ANTON = 'C\\:/Windows/Fonts/impact.ttf';
const INTER = 'C\\:/Windows/Fonts/arialbd.ttf';

/**
 * Le decoupage, cale sur le minutage de la voix off.
 * `texte` = la question en gros plein ecran. Quand un plan en porte une, les
 * sous-titres y sont supprimes : la meme phrase deux fois a l'ecran encombre.
 */
const SEQUENCE_DEFAUT = [
  { source: 'plan2.mp4', depuis: 0.0, debut: 0.00,  fin: 1.10,  zoom: 'avant' },
  { source: 'plan8.mp4', depuis: 0.3, debut: 1.10,  fin: 2.23,  zoom: 'arriere' },
  { source: 'plan1.mp4', depuis: 0.0, debut: 2.23,  fin: 3.30,  zoom: 'avant' },
  { source: 'plan7.mp4', depuis: 0.2, debut: 3.30,  fin: 4.61,  zoom: 'arriere' },
  { source: 'plan3.mp4', depuis: 0.0, debut: 4.61,  fin: 5.49,  zoom: 'avant',   texte: 'Un ETF ?' },
  { source: 'plan5.mp4', depuis: 0.0, debut: 5.49,  fin: 7.29,  zoom: 'arriere', texte: 'Combien pour\ndébuter ?' },
  { source: 'plan1.mp4', depuis: 1.8, debut: 7.29,  fin: 8.85,  zoom: 'avant',   texte: 'Et si j\'en ai\nbesoin avant ?' },
  { source: 'plan7.mp4', depuis: 1.8, debut: 8.85,  fin: 10.60, zoom: 'arriere' },
  { source: 'plan4.mp4', depuis: 0.0, debut: 10.60, fin: 12.45, zoom: 'avant' },
  { source: 'plan6.mp4', depuis: 0.6, debut: 12.45, fin: 13.28, zoom: 'arriere' },
];

// Etalonnage commun + vignette : c'est ce qui fait tenir huit plans ensemble.
const ETALONNAGE = 'eq=contrast=1.06:saturation=0.90:gamma=0.98,vignette=PI/5';

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 500)}`);
}

/** Ecrit le texte dans un fichier : les accents ne traversent jamais le shell. */
function fichierTexte(texte, nom) {
  const p = path.join(require('os').tmpdir(),
    `${nom}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`);
  fs.writeFileSync(p, texte, 'utf8');
  return p.replace(/\\/g, '/').replace(/:/g, '\\:');
}

/** Question en gros : fondu en entree et en sortie, leger mouvement vers le haut. */
function question(texte, duree) {
  const f = fichierTexte(texte.toUpperCase(), 'question');
  // Les fondus sont indexes sur la duree du plan : avec des valeurs fixes, un plan
  // d'une seconde n'atteint jamais sa pleine opacite et le texte reste fantomatique.
  const fondu = Math.min(0.22, duree * 0.16);
  const e = Math.min(0.14, duree * 0.10);
  const s = Math.max(duree - fondu, e + fondu + 0.1);
  return (
    `drawtext=fontfile='${ANTON}':textfile='${f}':fontcolor=${CREME}:fontsize=104:` +
    `x=(w-text_w)/2:y=h*0.42-20*min(1\\,max(0\\,(t-${e})/0.4)):line_spacing=14:` +
    `box=1:boxcolor=0x0B1F14@0.72:boxborderw=34:` +
    `alpha='if(lt(t,${e}),0,if(lt(t,${e + fondu}),(t-${e})/${fondu},` +
    `if(lt(t,${s}),1,if(lt(t,${s + fondu}),(${s + fondu}-t)/${fondu},0))))'`
  );
}

/** Sous-titre : a 70 % de la hauteur, donc au-dessus du quart que Meta recouvre. */
function sousTitre(texte, t0, t1) {
  const f = fichierTexte(texte, 'st');
  return (
    `drawtext=fontfile='${INTER}':textfile='${f}':fontcolor=${CREME}:fontsize=46:` +
    `x=(w-text_w)/2:y=h*0.70:line_spacing=12:` +
    `box=1:boxcolor=0x0B1F14@0.70:boxborderw=20:` +
    `enable='between(t,${t0.toFixed(3)},${t1.toFixed(3)})'`
  );
}

(async () => {
  const [dossier, sortie] = process.argv.slice(2);
  if (!dossier || !sortie) throw new Error('Usage : node monter-spot.js <dossier> <sortie.mp4>');

  // Un spot peut etre muet : la voix off et les sous-titres sont optionnels.
  const planFichier = path.join(dossier, 'plan-montage.json');
  const plan = fs.existsSync(planFichier)
    ? JSON.parse(fs.readFileSync(planFichier, 'utf8'))
    : { cues: [] };

  // Le decoupage vient de <dossier>/sequence.json quand il existe. Le laisser en
  // dur interdisait de monter deux spots differents sans editer ce fichier.
  const sequenceFichier = path.join(dossier, 'sequence.json');
  const SEQUENCE = fs.existsSync(sequenceFichier)
    ? JSON.parse(fs.readFileSync(sequenceFichier, 'utf8'))
    : SEQUENCE_DEFAUT;
  const voix = plan.voix ? path.join(dossier, plan.voix) : null;
  if (voix && !fs.existsSync(voix)) throw new Error(`voix off absente : ${voix}`);

  const morceaux = [];

  // 1. Chaque plan : recadrage, vitesse, etalonnage, question, sous-titres.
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

    // Zoom continu, alterne d'un plan a l'autre. Une image parfaitement fixe fait
    // diaporama ; une course de 9 % suffit a donner du mouvement sans se voir.
    if (s.zoom) {
      const z = s.zoom === 'avant'
        ? `1+${AMPLEUR_ZOOM}*t/${duree.toFixed(3)}`
        : `${1 + AMPLEUR_ZOOM}-${AMPLEUR_ZOOM}*t/${duree.toFixed(3)}`;
      filtres.push(`scale=iw*'${z}':-2:eval=frame`, `crop=${W}:${H}`);
    }

    filtres.push(ETALONNAGE);
    if (s.texte) filtres.push(question(s.texte, duree));

    // Sous-titres chevauchant ce plan, ramenes en temps local.
    let nst = 0;
    if (!s.texte) {
      for (const c of plan.cues) {
        if (c.t1 <= s.debut || c.t0 >= s.fin) continue;
        const t0 = Math.max(0, c.t0 - s.debut);
        const t1 = Math.min(duree, c.t1 - s.debut);
        if (t1 - t0 < 0.3) continue;      // un sous-titre trop bref clignote
        filtres.push(sousTitre(c.texte, t0, t1));
        nst++;
      }
    }

    ff([
      '-ss', String(s.depuis), '-i', entree,
      '-t', duree.toFixed(3),
      // Le son natif du plan est conserve dans tous les cas : c est l ambiance du
      // lieu. La voix off, quand il y en a une, viendra se MELANGER par-dessus,
      // pas la remplacer.
      '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
      '-vf', filtres.join(','),
      '-r', '30',
      '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-crf', '19', '-preset', 'medium', tmp,
    ]);
    morceaux.push(tmp);
    console.log(`  plan ${i + 1} : ${s.source} → ${duree.toFixed(2)} s` +
      `${s.texte ? ' + question' : ''}${nst ? ` + ${nst} sous-titre(s)` : ''}`);
  });

  // 2. Carte de fin, muette.
  // Pas de nom de marque : l'annonceur est deja declare au titre du DSA et nomme
  // dans la mention de consentement du formulaire.
  const carteFichier = path.join(dossier, 'carte.json');
  const C = Object.assign(
    { accroche: 'Vos questions. Un appel.', cta: 'Être rappelé' },
    fs.existsSync(carteFichier) ? JSON.parse(fs.readFileSync(carteFichier, 'utf8')) : {});
  const fAccroche = fichierTexte(C.accroche, 'accroche-fin');
  const fCta = fichierTexte(C.cta, 'cta');
  const fRisque = fichierTexte(
    'Investir comporte un risque de perte en capital.\nContenu pédagogique — ni conseil, ni recommandation.', 'risque');
  const carte = path.join(dossier, '_fin.mp4');
  ff([
    '-f', 'lavfi', '-i', `color=c=${VERT}:s=${W}x${H}:d=${FIN}:r=30`,
    // Les entrees doivent precéder les options de sortie : la piste silencieuse
    // de la carte de fin se declare ici, pas apres le filtre video.
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-vf', [
      `drawtext=fontfile='${INTER}':textfile='${fAccroche}':fontcolor=0xF2EADF@0.75:fontsize=52:` +
        `x=(w-text_w)/2:y=h*0.38:alpha='min(1,t/0.4)'`,
      `drawtext=fontfile='${ANTON}':textfile='${fCta}':fontcolor=${CREME}:fontsize=128:` +
        `x=(w-text_w)/2:y=h*0.46:alpha='min(1,max(0,(t-0.25)/0.4))'`,
      `drawtext=fontfile='${INTER}':textfile='${fRisque}':fontcolor=0xF2EADF@0.6:fontsize=34:` +
        `x=(w-text_w)/2:y=h*0.82:line_spacing=12:alpha='min(1,max(0,(t-0.5)/0.4))'`,
    ].join(','),
    '-shortest',
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', '19', '-preset', 'medium',
    '-c:a', 'aac', '-b:a', '160k',
    carte,
  ]);
  morceaux.push(carte);

  // 3. Collage de l'image, puis pose de la voix off sur toute la longueur.
  const liste = path.join(dossier, '_liste.txt');
  fs.writeFileSync(liste, morceaux.map((m) => `file '${path.basename(m)}'`).join('\n'));
  const muet = path.join(dossier, '_muet.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', liste, '-c', 'copy', muet]);

  if (voix) {
    // L ambiance passe sous la voix (28 %) au lieu de disparaitre : un spot ou le
    // son du lieu se coupe net quand quelqu un parle sonne faux.
    ff([
      '-i', muet, '-i', voix,
      '-filter_complex',
      '[0:a]volume=0.28[amb];[1:a]volume=1.1[vo];' +
      '[amb][vo]amix=inputs=2:duration=first:normalize=0,' +
      'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]',
      '-map', '0:v', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
      '-movflags', '+faststart', sortie,
    ]);
  } else {
    // Piste silencieuse : un fichier sans flux audio se comporte mal sur Meta.
    ff([
      '-i', muet,
      '-filter_complex', '[0:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]',
      '-map', '0:v', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
      '-movflags', '+faststart', sortie,
    ]);
  }

  for (const f of [...morceaux, liste, muet]) { try { fs.unlinkSync(f); } catch {} }
  const mo = (fs.statSync(sortie).size / 1048576).toFixed(1);
  const duree = SEQUENCE[SEQUENCE.length - 1].fin + FIN;
  console.log(`\n✓ ${path.basename(sortie)} — ${duree.toFixed(1)} s, ${W}×${H}, ${mo} Mo`);
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});

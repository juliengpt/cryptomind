#!/usr/bin/env node
'use strict';
/**
 * Ajoute les trois annonces vidéo (reels Remotion) dans l'ensemble existant.
 *
 * Les vidéos sont transmises à Meta par URL plutôt qu'en pièce jointe :
 * l'envoi multipart demande un code d'upload dédié, alors qu'un fichier
 * déployé sur Cloudflare Pages est accepté tel quel par /advideos.
 *
 * Usage :
 *   node create-video-ads-capital-nexus.js --client capital-nexus --dry
 *   node create-video-ads-capital-nexus.js --client capital-nexus
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const env = require('./lib/env');
const api = require('./lib/meta-api');

const DRY = process.argv.includes('--dry');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const REELS = path.join(__dirname, 'creatives', 'capital-nexus', 'reels');
const TMP = path.join(__dirname, 'state', 'upload');
const BASE = 'https://cn-assets-bto.pages.dev';

const ADSET_ID = '120255233756410547';
const FORM_ID = '2227500578110673';
const POLITIQUE = 'https://capital-nexus-privacy.pages.dev';

const AVERTISSEMENT =
  'Investir comporte un risque de perte en capital. Contenu pédagogique, ni conseil en ' +
  'investissement ni recommandation personnalisée.';

const VIDEOS = [
  {
    id: 'A1-part-de-zero',
    titre: 'On commence par les bases',
    description: 'Rappel sous 24 h ouvrées',
    texte:
      "Vous partez de zéro ? C'est exactement à ça qu'on sert. On vous explique les bases — " +
      `ETF, horizon, diversification — et un conseiller vous rappelle. ${AVERTISSEMENT}`,
  },
  {
    id: 'A2-etf-explique',
    titre: 'Les ETF, expliqués simplement',
    description: 'Contenu pédagogique',
    texte:
      "Un ETF, c'est un panier d'actions acheté en une seule fois. Ni magique, ni réservé aux " +
      `initiés. On vous explique avant toute décision. ${AVERTISSEMENT}`,
  },
  {
    id: 'A3-personne-ne-sait',
    titre: 'Personne ne commence en sachant',
    description: 'Un conseiller vous rappelle',
    texte:
      'Personne ne commence en sachant. On répond à vos questions sans jargon, et vous décidez ' +
      `ensuite — ou pas. ${AVERTISSEMENT}`,
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Vignette prise à 3 s : la photo, pas la carte d'accroche verte. */
function vignette(src, dest) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', '3', '-i', src,
    '-frames:v', '1', '-q:v', '3', dest], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 200)}`);
  return dest;
}

async function uploadImage(file) {
  const bytes = fs.readFileSync(file).toString('base64');
  const res = await api.post(`${api.acct()}/adimages`, { bytes });
  const premiere = Object.values(res.images || {})[0];
  if (!premiere || !premiere.hash) throw new Error(`Vignette refusée : ${JSON.stringify(res).slice(0, 200)}`);
  return premiere.hash;
}

/**
 * Le statut d'encodage n'est pas lisible avec ce jeton (« Permission Error »), quelle
 * que soit la route. On ne le lit donc pas : on retente la création de la créa, qui
 * échoue tant que la vidéo n'est pas prête et passe dès qu'elle l'est.
 */
async function creerAvecReprises(faire, essais = 12, pause = 15000) {
  let derniere;
  for (let i = 1; i <= essais; i++) {
    try { return await faire(); }
    catch (e) {
      derniere = e;
      if (i === essais) break;
      console.log(`  tentative ${i} : ${String(e.message).slice(0, 70)} — nouvel essai`);
      await sleep(pause);
    }
  }
  throw derniere;
}

/** Évite de ré-envoyer une vidéo déjà présente sur le compte. */
async function videoExistante(nom) {
  const liste = await api.getAll(`${api.acct()}/advideos`, { fields: 'id,title,status' });
  return liste.find((v) => v.title === nom) || null;
}

(async () => {
  const cfg = env.load();
  const pages = await api.getPages();
  const page = pages.find((p) => p.name === cfg.META_PAGE_NAME);
  if (!page) throw new Error(`Page « ${cfg.META_PAGE_NAME} » introuvable`);

  console.log(`Page      : ${page.name}`);
  console.log(`Ensemble  : ${ADSET_ID}`);
  console.log(`Vidéos    : ${VIDEOS.map((v) => v.id).join(', ')}`);

  for (const v of VIDEOS) {
    const fichier = path.join(REELS, `${v.id}.mp4`);
    if (!fs.existsSync(fichier)) throw new Error(`Reel manquant : ${v.id}.mp4`);
  }
  if (DRY) { console.log('\n(--dry : rien créé)'); return; }
  fs.mkdirSync(TMP, { recursive: true });

  for (const v of VIDEOS) {
    console.log(`\n=== ${v.id}`);
    const deja = await videoExistante(`Reel ${v.id}`);
    const up = deja || await api.post(`${api.acct()}/advideos`, {
      file_url: `${BASE}/${v.id}.mp4`,
      name: `Reel ${v.id}`,
    });
    if (!up.id) throw new Error(`Envoi refusé : ${JSON.stringify(up).slice(0, 200)}`);
    if (deja) console.log('  vidéo déjà envoyée, réutilisée');
    console.log(`  vidéo ${up.id} — encodage en cours…`);

    const hash = await uploadImage(vignette(path.join(REELS, `${v.id}.mp4`), path.join(TMP, `${v.id}-vignette.jpg`)));

    const creation = await creerAvecReprises(() => api.post(`${api.acct()}/adcreatives`, {
      name: `Créa vidéo ${v.id}`,
      object_story_spec: {
        page_id: page.id,
        video_data: {
          video_id: up.id,
          image_hash: hash,
          message: v.texte,
          title: v.titre,
          link_description: v.description,
          call_to_action: {
            type: 'SIGN_UP',
            value: { lead_gen_form_id: FORM_ID, link: POLITIQUE },
          },
        },
      },
    }));

    const annonce = await api.post(`${api.acct()}/ads`, {
      name: `${v.id} (reel)`,
      adset_id: ADSET_ID,
      creative: { creative_id: creation.id },
      status: 'PAUSED',
    });
    console.log(`  ✓ annonce ${annonce.id}`);
  }

  console.log('\n⏸  Les trois annonces vidéo sont en pause dans le même ensemble.');
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

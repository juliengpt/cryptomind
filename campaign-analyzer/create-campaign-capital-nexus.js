#!/usr/bin/env node
'use strict';
/**
 * Crée la campagne Capital Nexus de bout en bout par l'API : campagne, ensemble,
 * images, créations, annonces. Tout est créé EN PAUSE — le lancement est une
 * décision séparée (voir --activer).
 *
 * Pourquoi l'API et pas le Gestionnaire : un brouillon du Gestionnaire n'existe
 * que dans le navigateur tant qu'il n'est pas publié. Ici chaque objet existe
 * vraiment, avec les valeurs exactes qu'on a demandées, et la montée en budget
 * des semaines suivantes se rejoue en une commande.
 *
 * Usage :
 *   node create-campaign-capital-nexus.js --client capital-nexus --dry
 *   node create-campaign-capital-nexus.js --client capital-nexus
 *   node create-campaign-capital-nexus.js --client capital-nexus --activer
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const env = require('./lib/env');
const api = require('./lib/meta-api');

const DRY = process.argv.includes('--dry');
const ACTIVER = process.argv.includes('--activer');

const FFMPEG =
  'C:/Users/v2cloud/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe';

const SRC = path.join(__dirname, 'creatives', 'capital-nexus');
const TMP = path.join(__dirname, 'state', 'upload');

const FORM_ID = '2227500578110673';
const POLITIQUE = 'https://capital-nexus-privacy.pages.dev';

// Budget quotidien, en centimes de la devise du compte. Le compte est en USD.
const BUDGET_JOUR = 50000;
const FIN = '2026-10-30T10:30:00+01:00'; // vendredi 10h30, heure de Paris

// Déclaré publiquement dans la bibliothèque publicitaire européenne.
const BENEFICIAIRE = 'Capital Nexus';

const AVERTISSEMENT =
  'Investir comporte un risque de perte en capital. Contenu pédagogique, ni conseil en ' +
  'investissement ni recommandation personnalisée.';

const ANNONCES = [
  {
    id: 'A1-part-de-zero',
    titre: 'On commence par les bases',
    description: 'Rappel sous 24 h ouvrées',
    texte:
      "Vous partez de zéro ? C'est exactement à ça qu'on sert. On vous explique les bases — " +
      'ETF, horizon, diversification — et un conseiller vous rappelle pour répondre à vos ' +
      `questions. ${AVERTISSEMENT}`,
  },
  {
    id: 'A2-etf-explique',
    titre: 'Les ETF, expliqués simplement',
    description: 'Contenu pédagogique',
    texte:
      "Un ETF, c'est un panier d'actions acheté en une seule fois. Ni magique, ni réservé aux " +
      'initiés. On vous explique comment ça marche avant toute décision. ' +
      `${AVERTISSEMENT}`,
  },
  {
    id: 'A3-personne-ne-sait',
    titre: 'Personne ne commence en sachant',
    description: 'Un conseiller vous rappelle',
    texte:
      "Personne ne commence en sachant. On répond à vos questions sans jargon, et vous " +
      `décidez ensuite — ou pas. ${AVERTISSEMENT}`,
  },
];

function ff(args) {
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg : ${(r.stderr || '').slice(0, 300)}`);
}

/** Ramène l'image à 1080×1080 en JPEG : Meta recadre mal au-delà, et le base64 reste léger. */
function prepare(src, dest) {
  ff(['-i', src, '-vf', 'scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080',
    '-q:v', '3', dest]);
  return dest;
}

async function uploadImage(file) {
  const bytes = fs.readFileSync(file).toString('base64');
  const res = await api.post(`${api.acct()}/adimages`, { bytes });
  const images = res.images || {};
  const premiere = Object.values(images)[0];
  if (!premiere || !premiere.hash) throw new Error(`Upload échoué : ${JSON.stringify(res).slice(0, 200)}`);
  return premiere.hash;
}

(async () => {
  const cfg = env.load();
  const pages = await api.getPages();
  const page = pages.find((p) => p.name === cfg.META_PAGE_NAME);
  if (!page) throw new Error(`Page « ${cfg.META_PAGE_NAME} » introuvable`);

  const debut = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  console.log(`Page    : ${page.name} (${page.id})`);
  console.log(`Compte  : ${api.acct()}`);
  console.log(`Budget  : ${(BUDGET_JOUR / 100).toFixed(0)} / jour (devise du compte)`);
  console.log(`Période : ${debut.slice(0, 16)} → ${FIN}`);
  console.log(`Ciblage : France, 25-55 ans`);
  console.log(`Formulaire : ${FORM_ID}`);
  console.log(`Annonces : ${ANNONCES.map((a) => a.id).join(', ')}`);

  const manquantes = ANNONCES.filter((a) => !fs.existsSync(path.join(SRC, `${a.id}-11.png`)));
  if (manquantes.length) {
    throw new Error(`Visuels manquants : ${manquantes.map((a) => a.id).join(', ')} — lance make-ads-capital-nexus.js`);
  }

  if (DRY) { console.log('\n(--dry : rien créé)'); return; }
  fs.mkdirSync(TMP, { recursive: true });

  // 1. Campagne — réutilisée si elle existe déjà, pour pouvoir relancer sans doublonner.
  const NOM_CAMPAGNE = 'FR | Prospects | Premier Pas en Bourse | S1';
  const existantes = await api.getCampaigns();
  const dejaLa = existantes.find((c) => c.name === NOM_CAMPAGNE);
  const campagne = dejaLa || await api.post(`${api.acct()}/campaigns`, {
    name: NOM_CAMPAGNE,
    objective: 'OUTCOME_LEADS',
    status: 'PAUSED',
    special_ad_categories: [],
    buying_type: 'AUCTION',
    // Obligatoire dès qu'aucun budget n'est posé au niveau campagne, sinon Meta
    // renvoie un « Invalid parameter » (code 100, sous-code 4834011) sans rien expliquer.
    is_adset_budget_sharing_enabled: false,
  });
  console.log(`\n✓ Campagne ${campagne.id}`);

  // 2. Ensemble de publicités
  const ensemble = await api.post(`${api.acct()}/adsets`, {
    name: 'FR 25-55 | Large | Formulaire',
    campaign_id: campagne.id,
    daily_budget: BUDGET_JOUR,
    billing_event: 'IMPRESSIONS',
    optimization_goal: 'LEAD_GENERATION',
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    destination_type: 'ON_AD',
    promoted_object: { page_id: page.id },
    targeting: {
      geo_locations: { countries: ['FR'] },
      age_min: 25,
      age_max: 55,
      // Meta exige désormais que ce drapeau soit posé explicitement, sinon l'ensemble
      // est refusé (« Advantage Audience Flag Required »). À 0 : on garde le ciblage
      // demandé. Advantage+ élargirait au-delà de 25-55 ans.
      targeting_automation: { advantage_audience: 0 },
    },
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    start_time: debut,
    end_time: FIN,
    status: 'PAUSED',
    // Règlement européen sur les services numériques : toute publicité diffusée dans
    // l'UE doit nommer qui la paie et qui en bénéficie. Sans ces deux champs, Meta
    // refuse l'ensemble (code 100, sous-code 3858081) sans l'expliquer.
    dsa_beneficiary: BENEFICIAIRE,
    dsa_payor: BENEFICIAIRE,
  });
  console.log(`✓ Ensemble ${ensemble.id}`);

  // 3. Images, créations et annonces
  const faites = [];
  for (const a of ANNONCES) {
    const jpg = prepare(path.join(SRC, `${a.id}-11.png`), path.join(TMP, `${a.id}.jpg`));
    const hash = await uploadImage(jpg);

    const creation = await api.post(`${api.acct()}/adcreatives`, {
      name: `Créa ${a.id}`,
      object_story_spec: {
        page_id: page.id,
        link_data: {
          image_hash: hash,
          message: a.texte,
          name: a.titre,
          description: a.description,
          link: POLITIQUE,
          call_to_action: { type: 'SIGN_UP', value: { lead_gen_form_id: FORM_ID } },
        },
      },
    });

    const annonce = await api.post(`${api.acct()}/ads`, {
      name: a.id,
      adset_id: ensemble.id,
      creative: { creative_id: creation.id },
      status: 'PAUSED',
    });
    console.log(`✓ Annonce ${a.id} → ${annonce.id}`);
    faites.push(annonce.id);
  }

  if (ACTIVER) {
    await api.post(ensemble.id, { status: 'ACTIVE' });
    await api.post(campagne.id, { status: 'ACTIVE' });
    for (const id of faites) await api.post(id, { status: 'ACTIVE' });
    console.log('\n🚀 Campagne ACTIVE');
  } else {
    console.log('\n⏸  Tout est en pause. Pour lancer : relancer avec --activer, ou activer dans le Gestionnaire.');
  }

  console.log(`\nIdentifiants : campagne ${campagne.id} | ensemble ${ensemble.id}`);
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

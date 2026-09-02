#!/usr/bin/env node
'use strict';
/**
 * Insights Meta réels → bloc `ads` de config.js.
 *
 * Remplace la saisie manuelle depuis Ads Manager, qui datait du 17/08 et pointait
 * encore sur l'ancien compte TL 3 : le rapport quotidien décrivait donc une campagne
 * morte. Écrit aussi un bloc `perAd` (dépense et CPL par annonce) dont se sert
 * l'autopilot pour arbitrer entre les angles A, B et C.
 *
 * Usage :
 *   node sync-metrics.js                 fenêtre 30 j
 *   node sync-metrics.js --preset last_7d
 *   node sync-metrics.js --dry           affiche sans écrire
 */
const fs = require('fs');
const path = require('path');
const api = require('./lib/meta-api');

const CONFIG = path.join(__dirname, 'config.js');
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const PRESET = args.includes('--preset') ? args[args.indexOf('--preset') + 1] : 'last_30d';

const PRESET_LABELS = {
  today: "aujourd'hui",
  yesterday: 'hier',
  last_7d: '7 derniers jours',
  last_14d: '14 derniers jours',
  last_30d: '30 derniers jours',
  maximum: 'depuis le début',
};

const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v));

/** Somme d'un type d'action dans le tableau `actions` d'un insight. */
function actionValue(actions, types) {
  if (!Array.isArray(actions)) return 0;
  let total = 0;
  for (const a of actions) {
    if (types.includes(a.action_type)) total += num(a.value);
  }
  return total;
}

// Meta expose les leads de formulaire instantané sous plusieurs libellés selon la config.
const LEAD_ACTIONS = ['lead', 'onsite_conversion.lead_grouped', 'leadgen_grouped', 'offsite_conversion.fb_pixel_lead'];
const LINK_CLICK_ACTIONS = ['link_click'];

function summarise(rows) {
  const agg = {
    spend: 0,
    impressions: 0,
    reach: 0,
    clicks: 0,
    leads: 0,
    linkClicks: 0,
  };
  for (const r of rows) {
    agg.spend += num(r.spend);
    agg.impressions += num(r.impressions);
    agg.reach += num(r.reach);
    agg.clicks += num(r.clicks);
    agg.leads += actionValue(r.actions, LEAD_ACTIONS);
    agg.linkClicks += actionValue(r.actions, LINK_CLICK_ACTIONS);
  }
  return agg;
}

function round(n, d = 2) {
  return Number.isFinite(n) ? Number(n.toFixed(d)) : 0;
}

/** Remplace un bloc `cle: { … }` de config.js en respectant l'imbrication des accolades. */
function replaceBlock(source, key, replacement) {
  const start = source.indexOf(`${key}: {`);
  if (start === -1) return null;
  let depth = 0;
  let i = source.indexOf('{', start);
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) break;
    }
  }
  if (depth !== 0) return null;
  // On absorbe la virgule finale éventuelle pour la réécrire proprement.
  let end = i + 1;
  if (source[end] === ',') end++;
  // On repart de `start` (et non de l'accolade) : sinon le `cle:` d'origine
  // subsisterait devant le remplacement.
  return source.slice(0, start) + replacement + source.slice(end);
}

(async () => {
  console.log(`→ Insights Meta (${PRESET_LABELS[PRESET] || PRESET})…`);

  const [accountRows, adRows, ads] = await Promise.all([
    api.getInsights({ level: 'account', datePreset: PRESET }),
    api.getInsights({ level: 'ad', datePreset: PRESET }),
    api.getAds(),
  ]);

  const statusById = new Map(ads.map((a) => [a.id, a.effective_status]));
  const acc = summarise(accountRows);
  const first = accountRows[0] || {};

  const cpl = acc.leads ? acc.spend / acc.leads : 0;
  const cpm = acc.impressions ? (acc.spend / acc.impressions) * 1000 : 0;
  const linkCtr = acc.impressions ? (acc.linkClicks / acc.impressions) * 100 : 0;
  const allCtr = acc.impressions ? (acc.clicks / acc.impressions) * 100 : 0;

  // Une même annonce peut apparaître sur plusieurs lignes selon la ventilation :
  // on regroupe par ad_id avant de calculer quoi que ce soit.
  const byAd = new Map();
  for (const r of adRows) {
    const cur = byAd.get(r.ad_id) || { id: r.ad_id, name: r.ad_name, rows: [] };
    cur.rows.push(r);
    byAd.set(r.ad_id, cur);
  }
  const perAd = [...byAd.values()]
    .map((a) => {
      const s = summarise(a.rows);
      return {
        id: a.id,
        name: a.name,
        status: statusById.get(a.id) || 'UNKNOWN',
        spendUsd: round(s.spend),
        leads: s.leads,
        cplUsd: s.leads ? round(s.spend / s.leads) : null,
        impressions: s.impressions,
        linkClicks: s.linkClicks,
        linkCtr: s.impressions ? round((s.linkClicks / s.impressions) * 100) : 0,
      };
    })
    .sort((a, b) => b.spendUsd - a.spendUsd);

  const today = new Date().toISOString().slice(0, 10);
  const adsBlock = `ads: {
    // ⚙️ Bloc généré automatiquement par sync-metrics.js — ne pas éditer à la main.
    windowLabel: ${JSON.stringify(PRESET_LABELS[PRESET] || PRESET)},
    syncedAt: ${JSON.stringify(new Date().toISOString())},
    spendUsd: ${round(acc.spend)},
    leads: ${acc.leads},
    cplUsd: ${round(cpl)},
    impressions: ${acc.impressions},
    reach: ${acc.reach},
    frequency: ${round(num(first.frequency))},
    cpmUsd: ${round(cpm)},
    linkClicks: ${acc.linkClicks},
    linkCtr: ${round(linkCtr)},
    linkCpcUsd: ${acc.linkClicks ? round(acc.spend / acc.linkClicks) : 0},
    allClicks: ${acc.clicks},
    allCtr: ${round(allCtr)},
    qualityRanking: 'via API — voir ads.perAd',
    firstLeadDate: ${JSON.stringify(today)},

    // Détail par annonce. Imbriqué ici volontairement : un seul bloc à remplacer,
    // donc une synchro quotidienne strictement idempotente. Utilisé par autopilot.js
    // pour arbitrer entre les angles A, B et C.
    perAd: ${JSON.stringify(perAd, null, 6).replace(/\n/g, '\n    ')},
  },`;

  console.log(`\n  Dépense    : $${round(acc.spend)}`);
  console.log(`  Leads      : ${acc.leads}`);
  console.log(`  CPL        : ${acc.leads ? `$${round(cpl)}` : '— (aucun lead)'}`);
  console.log(`  Impressions: ${acc.impressions} | CPM $${round(cpm)} | CTR lien ${round(linkCtr)}%`);
  console.log(`\n  Par annonce :`);
  if (!perAd.length) console.log('    (aucune diffusion sur la fenêtre)');
  for (const a of perAd) {
    console.log(
      `    ${a.name} [${a.status}] : $${a.spendUsd} | ${a.leads} lead(s) | CPL ${
        a.cplUsd !== null ? `$${a.cplUsd}` : '—'
      }`
    );
  }

  if (DRY) {
    console.log('\n(--dry : config.js non modifié)');
    return;
  }

  const source = fs.readFileSync(CONFIG, 'utf8');
  const next = replaceBlock(source, 'ads', adsBlock);
  if (!next) throw new Error('Bloc `ads` introuvable dans config.js — structure inattendue.');
  fs.writeFileSync(CONFIG, next, 'utf8');

  // Un config.js cassé ferait échouer l'analyse ET l'autopilot : on vérifie tout de suite.
  delete require.cache[require.resolve(CONFIG)];
  require(CONFIG);
  console.log(`\n✅ config.js mis à jour et rechargé sans erreur.`);
})().catch((err) => {
  if (err.name === 'GraphError' && err.isAuthProblem) {
    console.error(`\n❌ Token Meta invalide ou expiré (code ${err.code}). Relance setup-token.js.`);
    process.exit(2);
  }
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

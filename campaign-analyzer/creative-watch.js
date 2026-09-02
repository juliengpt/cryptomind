#!/usr/bin/env node
'use strict';
/**
 * Surveillance des créas : qui fatigue, qui sous-performe, qui mérite d'être remplacée.
 *
 * Lit les insights JOUR PAR JOUR — une moyenne sur 7 jours masque un effondrement sur
 * les 2 derniers, or c'est exactement le signal qu'on cherche. Compare la période
 * récente à la précédente pour chaque annonce.
 *
 * Verdicts possibles :
 *   OK            — rien à faire
 *   FATIGUE       — fréquence trop haute ou CTR qui s'effondre → remplacer la créa
 *   SOUS-PERF     — CPL nettement au-dessus du meilleur du lot → pause
 *   DONNÉES INSUF.— pas assez dépensé pour juger
 *
 * Lecture seule : ce script ne modifie rien. C'est autopilot.js qui agit.
 *
 * Usage :
 *   node creative-watch.js              fenêtre 14 j
 *   node creative-watch.js --days 7
 *   node creative-watch.js --json       sortie machine (consommée par autopilot)
 */
const fs = require('fs');
const path = require('path');
const api = require('./lib/meta-api');
const { CFG } = require('./lib/ramp');

const args = process.argv.slice(2);
const DAYS = args.includes('--days') ? Number(args[args.indexOf('--days') + 1]) || 14 : 14;
const JSON_OUT = args.includes('--json');
const STATE = path.join(__dirname, 'state', 'creative-watch.json');

const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v));
const LEAD_ACTIONS = ['lead', 'onsite_conversion.lead_grouped', 'leadgen_grouped', 'offsite_conversion.fb_pixel_lead'];
const LINK_CLICKS = ['link_click'];

function actionValue(actions, types) {
  if (!Array.isArray(actions)) return 0;
  return actions.reduce((t, a) => t + (types.includes(a.action_type) ? num(a.value) : 0), 0);
}

function agg(rows) {
  return rows.reduce(
    (a, r) => ({
      spend: a.spend + num(r.spend),
      impressions: a.impressions + num(r.impressions),
      leads: a.leads + actionValue(r.actions, LEAD_ACTIONS),
      linkClicks: a.linkClicks + actionValue(r.actions, LINK_CLICKS),
      days: a.days + 1,
    }),
    { spend: 0, impressions: 0, leads: 0, linkClicks: 0, days: 0 }
  );
}

const ctrOf = (a) => (a.impressions ? (a.linkClicks / a.impressions) * 100 : 0);
const cplOf = (a) => (a.leads ? a.spend / a.leads : null);
const r2 = (n) => (Number.isFinite(n) ? Number(n.toFixed(2)) : null);

(async () => {
  const since = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);

  const [daily, ads] = await Promise.all([
    api.getInsights({ level: 'ad', timeRange: { since, until }, timeIncrement: 1 }),
    api.getAds(),
  ]);

  const meta = new Map(ads.map((a) => [a.id, a]));

  // Regroupe les lignes quotidiennes par annonce, triées chronologiquement.
  const byAd = new Map();
  for (const row of daily) {
    if (!byAd.has(row.ad_id)) byAd.set(row.ad_id, []);
    byAd.get(row.ad_id).push(row);
  }
  for (const rows of byAd.values()) rows.sort((x, y) => (x.date_start < y.date_start ? -1 : 1));

  const today = new Date().toISOString().slice(0, 10);
  const report = [];
  for (const [adId, rows] of byAd) {
    const info = meta.get(adId) || {};
    const total = agg(rows);

    // La journée en cours est incomplète : elle écraserait toute tendance vers le bas.
    const complete = rows.filter((r) => r.date_start !== today);

    // Coupe en deux moitiés pour lire la tendance plutôt qu'une moyenne — mais
    // seulement s'il y a assez de jours complets pour que ça veuille dire quelque chose.
    const trendOk = complete.length >= CFG.fatigue.minDaysForTrend;
    let ctrNew = null;
    let ctrDrop = null;
    if (trendOk) {
      const half = Math.floor(complete.length / 2);
      const ctrOld = ctrOf(agg(complete.slice(0, half)));
      ctrNew = ctrOf(agg(complete.slice(half)));
      ctrDrop = ctrOld > 0 ? ((ctrOld - ctrNew) / ctrOld) * 100 : 0;
    }

    // La fréquence n'est pas sommable (c'est un ratio) : on prend la dernière observée.
    const lastFreq = num(rows[rows.length - 1].frequency);

    report.push({
      id: adId,
      name: info.name || rows[0].ad_name,
      status: info.effective_status || '?',
      activeDays: total.days,
      spendUsd: r2(total.spend),
      impressions: total.impressions,
      leads: total.leads,
      cplUsd: r2(cplOf(total)),
      ctrPct: r2(ctrOf(total)),
      ctrRecentPct: ctrNew === null ? null : r2(ctrNew),
      ctrDropPct: ctrDrop === null ? null : r2(ctrDrop),
      trendReliable: trendOk,
      completeDays: complete.length,
      frequency: r2(lastFreq),
      verdict: null,
      reasons: [],
    });
  }

  // Verdicts. Le meilleur CPL du lot sert de référence pour juger les autres.
  const judgeable = report.filter((a) => a.spendUsd >= CFG.fatigue.minSpendToJudge);
  const cpls = judgeable.map((a) => a.cplUsd).filter((c) => c !== null);
  const bestCpl = cpls.length ? Math.min(...cpls) : null;

  for (const a of report) {
    if (a.spendUsd < CFG.fatigue.minSpendToJudge) {
      a.verdict = 'DONNÉES INSUF.';
      a.reasons.push(`$${a.spendUsd} dépensés (< $${CFG.fatigue.minSpendToJudge})`);
      continue;
    }
    if (a.frequency !== null && a.frequency > CFG.fatigue.maxFrequency) {
      a.verdict = 'FATIGUE';
      a.reasons.push(`fréquence ${a.frequency} > ${CFG.fatigue.maxFrequency}`);
    }
    if (a.trendReliable && a.ctrDropPct !== null && a.ctrDropPct > CFG.fatigue.ctrDropPct) {
      a.verdict = 'FATIGUE';
      a.reasons.push(`CTR en baisse de ${a.ctrDropPct}% sur la période récente`);
    }
    if (bestCpl !== null && a.cplUsd !== null && a.cplUsd > bestCpl * CFG.cplRatioToPause) {
      a.verdict = 'SOUS-PERF';
      a.reasons.push(`CPL $${a.cplUsd} > ${CFG.cplRatioToPause}× le meilleur ($${bestCpl})`);
    }
    if (a.spendUsd >= CFG.fatigue.minSpendToJudge && a.leads === 0) {
      a.verdict = 'SOUS-PERF';
      a.reasons.push(`$${a.spendUsd} dépensés sans aucun lead`);
    }
    if (!a.verdict) {
      a.verdict = 'OK';
      a.reasons.push('rien à signaler');
    }
  }

  const activeCount = report.filter((a) => a.status === 'ACTIVE').length;
  const needFresh = report.filter((a) => a.verdict === 'FATIGUE' || a.verdict === 'SOUS-PERF').length;
  const summary = {
    generatedAt: new Date().toISOString(),
    windowDays: DAYS,
    activeAds: activeCount,
    needFreshCreative: needFresh,
    // Objectif de rotation : garder assez de créas saines en lice.
    shortOfRotation: Math.max(0, CFG.fatigue.minAdsBeforeRefresh - (activeCount - needFresh)),
    bestCplUsd: bestCpl,
    ads: report.sort((x, y) => (y.spendUsd || 0) - (x.spendUsd || 0)),
  };

  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(summary, null, 2));

  if (JSON_OUT) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`=== Surveillance des créas — ${DAYS} derniers jours ===\n`);
  if (!report.length) {
    console.log('Aucune diffusion sur la fenêtre.');
    return;
  }
  for (const a of summary.ads) {
    console.log(`${a.name}  [${a.status}]`);
    console.log(
      `  $${a.spendUsd} sur ${a.activeDays}j | ${a.impressions} impr. | ${a.leads} lead(s)` +
        ` | CPL ${a.cplUsd !== null ? `$${a.cplUsd}` : '—'}`
    );
    const trend = a.trendReliable
      ? `récent ${a.ctrRecentPct}%, ${a.ctrDropPct >= 0 ? '-' : '+'}${Math.abs(a.ctrDropPct)}%`
      : `tendance non calculable (${a.completeDays}j complet(s) < ${CFG.fatigue.minDaysForTrend})`;
    console.log(`  CTR ${a.ctrPct}% (${trend}) | fréquence ${a.frequency}`);
    console.log(`  → ${a.verdict} : ${a.reasons.join(' ; ')}\n`);
  }
  console.log(
    `Bilan : ${activeCount} active(s), ${needFresh} à remplacer, ` +
      `${summary.shortOfRotation} créa(s) manquante(s) pour une rotation saine.`
  );
  console.log(`État écrit : ${STATE}`);
})().catch((err) => {
  if (err.name === 'GraphError' && err.isAuthProblem) {
    console.error(`\n❌ Token Meta invalide (code ${err.code}).`);
    process.exit(2);
  }
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

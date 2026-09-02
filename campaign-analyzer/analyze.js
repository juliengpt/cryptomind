#!/usr/bin/env node
/**
 * Système automatique d'analyse & de remise en question de la campagne Meta.
 *
 * Ce qu'il fait à chaque exécution :
 *  1. Récupère les leads + statuts CRM depuis la Google Sheet (session navigateur proxy).
 *  2. Reconstruit le funnel : impressions -> clics -> leads -> qualifiés -> clients.
 *  3. Calcule CPL, CAC, taux de conversion, et compare aux objectifs.
 *  4. Génère une liste de DRAPEAUX (anomalies) et de QUESTIONS à se poser.
 *  5. Écrit un rapport horodaté dans ./reports et l'affiche.
 *
 * Usage :
 *   node analyze.js                # lit la Sheet en direct via le navigateur (CDP)
 *   node analyze.js --csv fichier  # analyse un CSV déjà téléchargé (hors ligne)
 *
 * Le navigateur piloté par proxy doit être ouvert et connecté à la Sheet
 * (voir CDP_URL dans config.js) pour le mode en direct.
 */
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

// ---------- util ----------
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else { if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c === '\r') {} else f += c; }
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const f1 = (x) => x.toFixed(1);
const money = (x) => `$${x.toFixed(2)}`;

// ---------- récupération CRM ----------
const PROFILE_DIR = path.join(__dirname, '.browser-profile');

async function fetchSheetCSV() {
  const { chromium } = require('playwright');
  const url = `https://docs.google.com/spreadsheets/d/${cfg.crm.sheetId}/export?format=csv&gid=${cfg.crm.gid}`;

  // 1) Essayer le navigateur déjà ouvert (CDP), IPv4 puis IPv6
  for (const cdp of ['http://127.0.0.1:9222', 'http://[::1]:9222']) {
    try {
      const browser = await chromium.connectOverCDP(cdp, { timeout: 5000 });
      try {
        const context = browser.contexts()[0];
        const resp = await context.request.get(url, { timeout: 30000 });
        if (resp.status() !== 200) throw new Error('HTTP ' + resp.status());
        console.error(`(source: navigateur ouvert via ${cdp})`);
        return await resp.text();
      } finally { await browser.close(); }
    } catch (e) { /* essayer la suite */ }
  }

  // 2) Sinon, ouvrir le profil persistant en headless (session Google sauvegardée)
  console.error('(navigateur fermé — ouverture du profil persistant en headless)');
  const context = await chromium.launchPersistentContext(PROFILE_DIR, { headless: true });
  try {
    const resp = await context.request.get(url, { timeout: 30000 });
    if (resp.status() !== 200) throw new Error('HTTP ' + resp.status() + ' (session Google expirée ? Rouvrir le navigateur et se reconnecter)');
    return await resp.text();
  } finally { await context.close(); }
}

// ---------- analyse ----------
function analyze(csv) {
  const rows = parseCSV(csv);
  const h = rows[0];
  const I = (n) => h.indexOf(n);
  const data = rows.slice(1).filter((r) => r.length >= h.length && r[0]);
  const C = (r, n) => r[I(n)] || '';
  const { budgetField, objectiveField, timingField, clientMatchers, noFundsMatcher, justInfoMatcher } = cfg.crm;

  const isClient = (r) =>
    clientMatchers.leadStatus.test(C(r, 'lead_status')) || clientMatchers.metaStage.test(C(r, 'meta_stage'));
  const hasFunds = (r) => { const b = C(r, budgetField); return b && !noFundsMatcher.test(b); };
  const justInfo = (r) => justInfoMatcher.test(C(r, timingField)) || justInfoMatcher.test(C(r, objectiveField));

  const clients = data.filter(isClient);
  const noFunds = data.filter((r) => noFundsMatcher.test(C(r, budgetField)));
  const qualified = data.filter((r) => hasFunds(r) && !justInfo(r));
  const crmErrors = data.filter((r) => /erreur/i.test(C(r, 'CRM Status')));

  // par jour
  const byDay = {};
  for (const r of data) { const d = (C(r, 'created_time') || '').slice(0, 10); if (d) byDay[d] = (byDay[d] || 0) + 1; }
  const activeDays = Object.keys(byDay).length;

  // distributions
  const dist = (field) => {
    const m = {};
    for (const r of data) { const v = C(r, field) || '(vide)'; m[v] = (m[v] || 0) + 1; }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };

  // conversion par budget
  const budSeg = {};
  for (const r of data) {
    const b = C(r, budgetField) || '(vide)';
    budSeg[b] = budSeg[b] || { n: 0, c: 0 };
    budSeg[b].n++; if (isClient(r)) budSeg[b].c++;
  }

  // comparaison par publicité (les nouveaux angles apparaissent automatiquement)
  const byAd = {};
  for (const r of data) {
    const ad = C(r, 'ad_name') || '(inconnu)';
    byAd[ad] = byAd[ad] || { n: 0, funded: 0, justInfo: 0, clients: 0, first: null, last: null };
    const b = byAd[ad];
    b.n++;
    if (hasFunds(r)) b.funded++;
    if (justInfo(r)) b.justInfo++;
    if (isClient(r)) b.clients++;
    const d = (C(r, 'created_time') || '').slice(0, 10);
    if (d) { if (!b.first || d < b.first) b.first = d; if (!b.last || d > b.last) b.last = d; }
  }

  return {
    total: data.length, clients: clients.length, byAd,
    noFunds: noFunds.length, qualified: qualified.length, crmErrors: crmErrors.length,
    activeDays, leadsPerDay: data.length / activeDays,
    byDay, budgetDist: dist(budgetField), timingDist: dist(timingField),
    objectiveDist: dist(objectiveField), experienceDist: dist(cfg.crm.experienceField),
    budSeg, clientProfiles: clients.map((r) => ({
      name: C(r, 'full_name'), budget: C(r, budgetField),
      exp: C(r, cfg.crm.experienceField), timing: C(r, timingField), platform: C(r, 'platform'),
    })),
  };
}

// ---------- rapport ----------
function buildReport(a) {
  const t = cfg.targets, ads = cfg.ads;
  const cac = ads.spendUsd / Math.max(a.clients, 1);
  const leadToClient = pct(a.clients, a.total);
  const cplEur = ads.cplUsd / t.eurUsd;
  const formCompletion = pct(ads.leads, ads.linkClicks);
  const dailyBudgetForGoal = (t.leadsPerDayGoal * ads.cplUsd);

  const flags = [];
  const questions = [];

  // Comparaisons cibles
  if (cac > t.cacMaxUsd) flags.push(`CAC ${money(cac)} > cible max $${t.cacMaxUsd} (x${f1(cac / t.cacMaxUsd)}).`);
  if (cplEur > t.cplMaxEur) flags.push(`CPL ${f1(cplEur)}€ au-dessus de la cible ${t.cplMaxEur}€.`);
  else flags.push(`CPL ${f1(cplEur)}€ DANS la cible ${t.cplMinEur}-${t.cplMaxEur}€ (le CPL n'est pas le problème).`);
  if (a.leadsPerDay < t.leadsPerDayGoal) flags.push(
    `Volume ${f1(a.leadsPerDay)} leads/j vs objectif ${t.leadsPerDayGoal}/j : atteindre l'objectif exige ~${money(dailyBudgetForGoal)}/j de budget (x${f1(dailyBudgetForGoal / (ads.spendUsd / a.activeDays))}).`);
  if (ads.frequency > t.maxFrequency) flags.push(`Fréquence ${ads.frequency} > ${t.maxFrequency} (fatigue).`);
  if (/inférieur|moins bien/i.test(ads.qualityRanking)) flags.push(`Classement qualité faible : ${ads.qualityRanking} -> CPM élevé (${money(ads.cpmUsd)}).`);

  const noFundsPct = pct(a.noFunds, a.total);
  if (noFundsPct > 25) flags.push(`${f1(noFundsPct)}% des leads "sans fonds" (${a.noFunds}) -> 0 client. Budget gaspillé.`);
  if (pct(a.crmErrors, a.total) > 10) flags.push(`${a.crmErrors} leads en ERREUR CRM (doublons/invalides = ${f1(pct(a.crmErrors, a.total))}%).`);

  // Questions de remise en question
  questions.push(`Pourquoi le ciblage attire-t-il ${f1(noFundsPct)}% de leads non solvables ? (message/créa/audience trop larges ?)`);
  questions.push(`Le formulaire instantané maximise le volume mais pas la qualité : une landing page de qualification ferait-elle monter le taux lead→client (${f1(leadToClient)}%) assez pour diviser le CAC par 2 ?`);
  questions.push(`Meta optimise sur "Prospect (formulaire)". Faut-il basculer l'optimisation sur l'évènement "client/qualifié" (déjà renvoyé via CAPI, meta_stage=4) pour que l'algo cherche des solvables ?`);
  questions.push(`Seulement ${a.clients} clients sur ${a.total} leads : le goulot est-il la qualité du lead ou la vitesse/qualité du suivi commercial ?`);
  questions.push(`Faut-il exclure automatiquement (ou déprioriser) les réponses "pas les fonds" et "juste des infos" avant l'envoi au CRM/commerciaux ?`);

  // texte
  const L = [];
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  L.push(`# Rapport campagne — ${now}`);
  L.push(`Fenêtre pub : ${ads.windowLabel} | 1re lead : ${ads.firstLeadDate}\n`);

  L.push(`## Chiffres clés`);
  L.push(`| Métrique | Valeur | Cible | État |`);
  L.push(`|---|---|---|---|`);
  L.push(`| Dépense | ${money(ads.spendUsd)} | — | — |`);
  L.push(`| Leads | ${ads.leads} (CRM ${a.total}) | — | — |`);
  L.push(`| CPL | ${money(ads.cplUsd)} ≈ ${f1(cplEur)}€ | ${t.cplMinEur}-${t.cplMaxEur}€ | ${cplEur <= t.cplMaxEur ? 'OK' : 'HAUT'} |`);
  L.push(`| Clients | ${a.clients} | — | — |`);
  L.push(`| Taux lead→client | ${f1(leadToClient)}% | ~${f1(ads.cplUsd / t.cacMaxUsd * 100)}-${f1(ads.cplUsd / t.cacMinUsd * 100)}% | ${leadToClient >= ads.cplUsd / t.cacMaxUsd * 100 ? 'OK' : 'BAS'} |`);
  L.push(`| CAC | ${money(cac)} | $${t.cacMinUsd}-${t.cacMaxUsd} | ${cac <= t.cacMaxUsd ? 'OK' : 'TROP HAUT'} |`);
  L.push(`| Leads/jour | ${f1(a.leadsPerDay)} | ${t.leadsPerDayGoal} | ${a.leadsPerDay >= t.leadsPerDayGoal ? 'OK' : 'LOIN'} |`);
  L.push(`| Fréquence | ${ads.frequency} | <${t.maxFrequency} | ${ads.frequency < t.maxFrequency ? 'OK' : 'FATIGUE'} |`);
  L.push(`| CTR lien | ${ads.linkCtr}% | >${t.minLinkCtr}% | ${ads.linkCtr > t.minLinkCtr ? 'OK' : 'BAS'} |`);
  L.push(`| Compl. formulaire | ${f1(formCompletion)}% (clic→lead) | — | — |`);

  L.push(`\n## Funnel`);
  L.push(`${ads.impressions} impressions → ${ads.linkClicks} clics lien (${ads.linkCtr}%) → ${ads.leads} leads (${f1(formCompletion)}%) → ${a.qualified} qualifiés → ${a.clients} clients`);

  L.push(`\n## Qualité des leads`);
  L.push(`- Sans fonds : ${a.noFunds} (${f1(noFundsPct)}%) → 0 client`);
  L.push(`- Qualifiés (fonds≥250€ & pas "juste info") : ${a.qualified} (${f1(pct(a.qualified, a.total))}%)`);
  L.push(`- Erreurs CRM (doublons/invalides) : ${a.crmErrors} (${f1(pct(a.crmErrors, a.total))}%)`);
  L.push(`\n### Conversion par budget`);
  for (const [b, s] of Object.entries(a.budSeg).sort((x, y) => y[1].n - x[1].n))
    L.push(`- ${b} : ${s.n} leads, ${s.c} client(s) (${f1(pct(s.c, s.n))}%)`);
  L.push(`\n### Profil des clients`);
  for (const c of a.clientProfiles) L.push(`- ${c.name} | ${c.budget} | ${c.exp} | ${c.timing} | ${c.platform}`);

  L.push(`\n## Comparaison par publicité (source CRM)`);
  L.push(`| Publicité | Leads | Solvables | % solvables | "Juste infos" | Clients | Période |`);
  L.push(`|---|---|---|---|---|---|---|`);
  for (const [ad, s] of Object.entries(a.byAd).sort((x, y) => y[1].n - x[1].n)) {
    L.push(`| ${ad} | ${s.n} | ${s.funded} | ${f1(pct(s.funded, s.n))}% | ${s.justInfo} | ${s.clients} | ${s.first || '?'} → ${s.last || '?'} |`);
  }
  L.push(`\n_Le CPL/dépense par publicité vient d'Ads Manager (Exporter → CSV) — croiser à la main ou me demander._`);

  L.push(`\n## 🚩 Drapeaux`);
  flags.forEach((x, i) => L.push(`${i + 1}. ${x}`));
  L.push(`\n## ❓ Questions à se poser (remise en question)`);
  questions.forEach((x, i) => L.push(`${i + 1}. ${x}`));

  return L.join('\n');
}

// ---------- main ----------
(async () => {
  const csvArg = process.argv.indexOf('--csv');
  let csv;
  if (csvArg > -1) csv = fs.readFileSync(process.argv[csvArg + 1], 'utf8');
  else { console.error('Lecture de la Google Sheet via le navigateur…'); csv = await fetchSheetCSV(); }

  const a = analyze(csv);
  const report = buildReport(a);
  console.log('\n' + report + '\n');

  const dir = path.join(__dirname, 'reports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const file = path.join(dir, `rapport-${stamp}.md`);
  fs.writeFileSync(file, report);
  console.error('Rapport écrit :', file);
})().catch((e) => { console.error('ERREUR:', e.message); process.exit(1); });

#!/usr/bin/env node
'use strict';
/**
 * Collecte des leads Meta → onglet « Meta » de la Sheet CRM → crm-bridge → Trackbox.
 *
 * C'est la brique qui referme le circuit commercial : depuis le passage sur le compte
 * Xmeta, les leads tombaient dans le Leads Centre et n'atteignaient jamais les commerciaux
 * (la permission dataset est bloquée côté agence, donc l'intégration native Meta→Sheets
 * est indisponible). On va les chercher par l'API et on écrit exactement le même format
 * de ligne que l'intégration native produisait.
 *
 * Idempotent : la colonne A (lead id) de l'onglet fait foi. Relancer ne duplique pas.
 *
 * Usage :
 *   node collect-leads.js            collecte et écrit
 *   node collect-leads.js --dry      montre ce qui serait écrit, n'écrit rien
 *   node collect-leads.js --since 7  fenêtre de N jours (défaut : 30)
 */
const fs = require('fs');
const path = require('path');
const env = require('./lib/env');
const api = require('./lib/meta-api');
const sheet = require('./lib/sheet');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const SINCE_DAYS = args.includes('--since') ? Number(args[args.indexOf('--since') + 1]) || 30 : 30;

// Un profil client écrit dans son propre onglet et garde son propre état,
// sinon deux clients se marcheraient dessus.
const CLIENT = env.clientName();
const TAB = env.load().SHEET_TAB || 'Meta';
const STATE = path.join(__dirname, 'state', CLIENT ? `leads-state.${CLIENT}.json` : 'leads-state.json');

const log = (...m) => console.log(...m);

/** Normalise pour comparer un nom de champ API et un en-tête de colonne. */
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // diacritiques : « expérience » === « experience »
    .replace(/[^a-z0-9]/g, '');
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'));
  } catch {
    return { lastRun: null, totalWritten: 0 };
  }
}

function writeState(s) {
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(s, null, 2));
}

/**
 * Construit une ligne au format exact de l'onglet, en plaçant chaque réponse
 * du formulaire sous l'en-tête qui lui correspond.
 */
function buildRow(headers, lead, ctx) {
  // Réponses du formulaire, indexées par nom normalisé.
  const answers = new Map();
  for (const f of lead.field_data || []) {
    answers.set(norm(f.name), (f.values || []).join(', '));
  }

  // Champs structurels connus (hors réponses du formulaire).
  const direct = {
    id: lead.id,
    createdtime: lead.created_time,
    adid: lead.ad_id || '',
    adname: lead.ad_name || ctx.adNames.get(lead.ad_id) || '',
    adsetid: lead.adset_id || '',
    adsetname: ctx.adsetNames.get(lead.adset_id) || '',
    campaignid: lead.campaign_id || '',
    campaignname: ctx.campaignNames.get(lead.campaign_id) || '',
    formid: lead.form_id || ctx.formId || '',
    formname: ctx.formNames.get(lead.form_id || ctx.formId) || '',
    isorganic: 'false',
    platform: lead.platform || '',
    leadstatus: 'complete',
  };

  return headers.map((h) => {
    const key = norm(h);
    if (key in direct) return direct[key];
    if (answers.has(key)) return answers.get(key);
    // Colonnes de suivi CRM (T-Y) : laissées vides, c'est crm-bridge qui les remplit.
    return '';
  });
}

// Interrupteur de pause, même principe que veille-paiement.js : tant que ce fichier
// existe, la tâche planifiée sort sans appeler Meta. Tant que l'API est bloquée au
// niveau de l'application, chaque passage est un échec garanti — et 96 appels par jour
// contre une app bloquée, sur un compte en cours de révision, est un signal inutile.
const PAUSE = path.join(__dirname, 'state', 'COLLECTE-EN-PAUSE');

(async () => {
  if (fs.existsSync(PAUSE)) {
    log(`[${new Date().toISOString()}] collecte EN PAUSE (state/COLLECTE-EN-PAUSE) — aucun appel a Meta`);
    return;
  }
  const cfg = env.load();
  const state = readState();

  log('→ Vérification de l’accès API…');
  const health = await api.healthCheck();
  log(`  compte ${health.account.name} | ${health.account.currency} | statut ${health.account.account_status}`);

  // 1) Trouver la Page et ses formulaires.
  log('\n→ Formulaires de lead…');
  const pages = await api.getPages();
  if (!pages.length) throw new Error('Aucune Page accessible avec ce token (permission pages_show_list ?)');
  const wanted = norm(cfg.META_PAGE_NAME || 'Agent IA');
  const page = pages.find((p) => norm(p.name) === wanted) || pages[0];
  log(`  Page : ${page.name} (${page.id})`);

  // Les leads se lisent avec le token de la Page, pas celui de l'utilisateur.
  const pageToken = page.access_token;

  const forms = await api.getAll(`${page.id}/leadgen_forms`, {
    fields: 'id,name,status,leads_count',
    access_token: pageToken,
  });
  if (!forms.length) throw new Error(`Aucun formulaire sur la Page ${page.name}`);
  forms.forEach((f) => log(`  - ${f.name} (${f.id}) : ${f.leads_count} lead(s), ${f.status}`));

  // 2) Contexte de nommage (pour remplir ad_name / campaign_name / adset_name).
  const [ads, adsets, campaigns] = await Promise.all([api.getAds(), api.getAdSets(), api.getCampaigns()]);
  const ctx = {
    adNames: new Map(ads.map((a) => [a.id, a.name])),
    adsetNames: new Map(adsets.map((a) => [a.id, a.name])),
    campaignNames: new Map(campaigns.map((c) => [c.id, c.name])),
    formNames: new Map(forms.map((f) => [f.id, f.name])),
  };

  // 3) En-têtes réels de l'onglet + ids déjà présents (dédoublonnage).
  const headerRow = (await sheet.read(`${TAB}!A1:AD1`))[0] || [];
  if (!headerRow.length) throw new Error(`Onglet « ${TAB} » sans en-têtes`);
  const existingCol = await sheet.read(`${TAB}!A2:A`);
  const seen = new Set(existingCol.map((r) => String(r[0] || '').trim()).filter(Boolean));
  log(`\n→ Onglet « ${TAB} » : ${headerRow.length} colonnes, ${seen.size} lead(s) déjà présent(s).`);

  // 4) Récupérer les leads.
  const sinceUnix = Math.floor(Date.now() / 1000) - SINCE_DAYS * 86400;
  const fresh = [];
  for (const form of forms) {
    const leads = await api.getAll(`${form.id}/leads`, {
      fields: 'id,created_time,ad_id,ad_name,adset_id,campaign_id,form_id,field_data,platform',
      filtering: [{ field: 'time_created', operator: 'GREATER_THAN', value: sinceUnix }],
      access_token: pageToken,
    });
    log(`  ${form.name} : ${leads.length} lead(s) sur ${SINCE_DAYS} j`);
    for (const lead of leads) {
      if (seen.has(String(lead.id))) continue;
      fresh.push({ lead, ctx: { ...ctx, formId: form.id } });
    }
  }

  if (!fresh.length) {
    log('\n✓ Aucun nouveau lead à écrire.');
    writeState({ ...state, lastRun: new Date().toISOString() });
    return;
  }

  // Les plus anciens d'abord : l'ordre de la Sheet reste chronologique.
  fresh.sort((a, b) => new Date(a.lead.created_time) - new Date(b.lead.created_time));
  const rows = fresh.map(({ lead, ctx: c }) => buildRow(headerRow, lead, c));

  log(`\n→ ${rows.length} nouveau(x) lead(s) à écrire :`);
  for (const { lead } of fresh.slice(0, 10)) {
    const a = Object.fromEntries((lead.field_data || []).map((f) => [norm(f.name), (f.values || []).join(', ')]));
    log(
      `  ${lead.created_time.slice(0, 16)} | ${a.fullname || '?'} | ${a.email || '?'} | ${
        a.phonenumber || '?'
      } | ${ctx.adNames.get(lead.ad_id) || '?'}`
    );
  }
  if (fresh.length > 10) log(`  … et ${fresh.length - 10} autre(s)`);

  if (DRY) {
    log('\n(--dry : rien n’a été écrit)');
    return;
  }

  const res = await sheet.append(TAB, rows);
  const written = (res.updates && res.updates.updatedRows) || rows.length;
  log(`\n✅ ${written} ligne(s) écrite(s) dans « ${TAB} ». crm-bridge les enverra à Trackbox au prochain cycle.`);

  writeState({
    lastRun: new Date().toISOString(),
    totalWritten: (state.totalWritten || 0) + written,
    lastLeadIds: fresh.map((f) => f.lead.id).slice(-20),
  });
})().catch((err) => {
  if (err.name === 'GraphError' && err.isAuthProblem) {
    console.error(`\n❌ Token Meta invalide ou expiré (code ${err.code}). Relance setup-token.js.`);
    process.exit(2);
  }
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

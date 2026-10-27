'use strict';
/**
 * Accès à la Google Sheet CRM, en réutilisant le compte de service de crm-bridge.
 *
 * On n'installe pas googleapis une seconde fois : on emprunte celui de crm-bridge,
 * qui est déjà authentifié et déjà en production. Une seule source de vérité pour
 * les identifiants Google.
 */
const path = require('path');
const fs = require('fs');
const env = require('./env');

const BRIDGE = path.join(__dirname, '..', '..', 'crm-bridge');
const BRIDGE_MODULES = path.join(BRIDGE, 'node_modules');

function requireFromBridge(name) {
  return require(path.join(BRIDGE_MODULES, name));
}

/** Lit crm-bridge/.env — c'est lui qui détient l'ID de la Sheet et le chemin du compte de service. */
function bridgeEnv() {
  const envPath = path.join(BRIDGE, '.env');
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

let clientPromise = null;

async function getSheets() {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const { google } = requireFromBridge('googleapis');
    const cfg = bridgeEnv();
    // Un profil client peut fournir son propre compte de service ; sinon celui de crm-bridge.
    const local = env.load().GOOGLE_SA_KEY_PATH;
    const keyFile = local
      ? path.resolve(__dirname, '..', local)
      : path.resolve(BRIDGE, cfg.GOOGLE_SA_KEY_PATH || './service-account.json');
    const auth = new google.auth.GoogleAuth({
      keyFile,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return google.sheets({ version: 'v4', auth: await auth.getClient() });
  })();
  return clientPromise;
}

/** La Sheet du profil client si elle est définie, sinon celle de crm-bridge. */
const sheetId = () => env.load().GOOGLE_SHEET_ID || bridgeEnv().GOOGLE_SHEET_ID;

/** Noms de tous les onglets. */
async function listTabs() {
  const sheets = await getSheets();
  const res = await sheets.spreadsheets.get({ spreadsheetId: sheetId() });
  return res.data.sheets.map((s) => ({
    title: s.properties.title,
    rows: s.properties.gridProperties.rowCount,
    cols: s.properties.gridProperties.columnCount,
  }));
}

/** Lit une plage (ex. 'Meta!A1:Y5'). */
async function read(range) {
  const sheets = await getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId(),
    range,
  });
  return res.data.values || [];
}

/** Ajoute des lignes en fin d'onglet. `rows` = tableau de tableaux. */
async function append(tab, rows) {
  if (!rows.length) return { updates: { updatedRows: 0 } };
  const sheets = await getSheets();
  const res = await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId(),
    range: `${tab}!A1`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows },
  });
  return res.data;
}

/**
 * Crée l'onglet s'il n'existe pas et y pose la ligne d'en-têtes.
 * Ne touche à rien si l'onglet existe déjà : on ne réécrit jamais sur des leads.
 */
async function ensureTab(tab, headers) {
  const sheets = await getSheets();
  const tabs = await listTabs();
  if (tabs.some((t) => t.title === tab)) return { created: false };

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: sheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: tab } } }] },
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId(),
    range: `${tab}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [headers] },
  });
  return { created: true };
}

module.exports = { getSheets, listTabs, read, append, ensureTab, sheetId, bridgeEnv };

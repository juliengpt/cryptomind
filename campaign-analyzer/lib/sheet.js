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
    const keyFile = path.resolve(BRIDGE, cfg.GOOGLE_SA_KEY_PATH || './service-account.json');
    const auth = new google.auth.GoogleAuth({
      keyFile,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return google.sheets({ version: 'v4', auth: await auth.getClient() });
  })();
  return clientPromise;
}

const sheetId = () => bridgeEnv().GOOGLE_SHEET_ID;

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

module.exports = { getSheets, listTabs, read, append, sheetId, bridgeEnv };

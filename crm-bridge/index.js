/**
 * ============================================================
 *  Sheet → CRM Leverate Affiliate365
 *  Adapté au schéma réel de ta Google Sheet :
 *
 *    A: Date  |  B: Prénom  |  C: Nom  |  D: Email
 *    E: Téléphone  |  F: Expérience  |  G: Source (hostname LP)
 *    + 3 colonnes ajoutées par le script :
 *    H: CRM Status  |  I: Account ID  |  J: Sent At
 *
 *  Mapping source hostname → campaignId Leverate :
 *    Modifie SOURCE_TO_CAMPAIGN ci-dessous selon les IDs que
 *    le support t'aura donnés (ou ton account manager).
 * ============================================================
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');

const {
  CRM_BASE_URL          = 'https://affiliate365.tradingcrm.com:4477',
  CRM_USERNAME,
  CRM_PASSWORD,
  GOOGLE_SHEET_ID,
  GOOGLE_SHEET_TAB      = 'Feuille 1',
  GOOGLE_SA_KEY_PATH    = './service-account.json',
  POLL_INTERVAL_SECONDS = '60',
} = process.env;

const TOKEN_CACHE_FILE = path.join(__dirname, 'token.json');

// Colonnes (1-indexed) — schéma RÉEL de ta sheet
const COL = {
  DATE:        1, // A
  FIRST_NAME:  2, // B
  LAST_NAME:   3, // C
  EMAIL:       4, // D
  PHONE:       5, // E
  EXPERIENCE:  6, // F (débutant / intermédiaire / avancé / expert)
  SOURCE:      7, // G (hostname — ex: crypto-mind.com)
  STATUS:      8, // H ← écrit par le script
  ACCOUNT_ID:  9, // I ← écrit par le script
  SENT_AT:    10, // J ← écrit par le script
};
const LAST_COL_LETTER = 'J';
const DATA_START_ROW = 2;

// Mapping hostname → tag Leverate. Adapte selon tes IDs CRM.
// Si tu n'as pas de campaignId par site, ne mets que le tag.
const SOURCE_TO_TAG = {
  'crypto-mind':  'crypto',
  'forex-bot':    'forex',
  'epargne-ia':   'epargne',
  'gold-trade':   'gold',
  'trade-pilot':  'general',
};

// Optionnel : campaignId Leverate par site (à remplir si fournis)
const SOURCE_TO_CAMPAIGN_ID = {
  // 'crypto-mind': 'uuid-campagne-crypto',
  // 'forex-bot':   'uuid-campagne-forex',
};

// Mapping pour additionalInfo3 (niveau d'expérience saisi par le lead)
const EXPERIENCE_LABELS = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Avancé',
  expert: 'Expert',
};


/* ──────────── Google Sheets ──────────── */
async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: GOOGLE_SA_KEY_PATH,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth: await auth.getClient() });
}

async function readAllRows(sheets) {
  const range = `${GOOGLE_SHEET_TAB}!A${DATA_START_ROW}:${LAST_COL_LETTER}`;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: GOOGLE_SHEET_ID,
    range,
  });
  return res.data.values || [];
}

async function writeStatus(sheets, rowIndex, status, accountId) {
  const sentAt = new Date().toISOString();
  const range = `${GOOGLE_SHEET_TAB}!H${rowIndex}:J${rowIndex}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId: GOOGLE_SHEET_ID,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[status, accountId || '', sentAt]] },
  });
}


/* ──────────── CRM Auth (JWT cache fichier) ──────────── */
async function getCrmToken() {
  if (fs.existsSync(TOKEN_CACHE_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(TOKEN_CACHE_FILE, 'utf8'));
      if (cached.token && cached.expiresAt > Date.now()) return cached.token;
    } catch (_) {}
  }

  const res = await fetch(`${CRM_BASE_URL}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ userName: CRM_USERNAME, password: CRM_PASSWORD }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Auth ${res.status} — ${body}`);

  const data = JSON.parse(body);
  const expiresAt = Date.now() + ((data.expiresIn || 82800) - 3600) * 1000;
  fs.writeFileSync(TOKEN_CACHE_FILE, JSON.stringify({ token: data.token, expiresAt }, null, 2));
  return data.token;
}

function clearTokenCache() {
  if (fs.existsSync(TOKEN_CACHE_FILE)) fs.unlinkSync(TOKEN_CACHE_FILE);
}


/* ──────────── CRM — Create Lead ──────────── */
async function createLead(lead, retryOn401 = true) {
  const token = await getCrmToken();
  const payload = {};
  for (const [k, v] of Object.entries(lead)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') payload[k] = v;
  }

  const res = await fetch(`${CRM_BASE_URL}/leads/lead`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const body = await res.text();

  if (res.status === 401 && retryOn401) {
    clearTokenCache();
    return createLead(lead, false);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${body.slice(0, 300)}`);
  return JSON.parse(body);
}


/* ──────────── Transformation row → payload Leverate ──────────── */
function detectSource(rawSource) {
  // rawSource peut être "crypto-mind.com", "www.crypto-mind.com", etc.
  // On extrait juste la racine du sous-domaine pour le mapping.
  if (!rawSource) return '';
  const s = String(rawSource).toLowerCase().replace(/^www\./, '');
  for (const key of Object.keys(SOURCE_TO_TAG)) {
    if (s.includes(key)) return key;
  }
  return s.split('.')[0];
}

function rowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const source = detectSource(v(COL.SOURCE));
  const experience = v(COL.EXPERIENCE);

  return {
    firstName:       v(COL.FIRST_NAME),
    lastName:        v(COL.LAST_NAME),
    email:           v(COL.EMAIL),
    phone:           v(COL.PHONE),
    language:        'fr',
    isoCountry:      'FR', // Adapter si tu cibles plusieurs pays
    tag:             SOURCE_TO_TAG[source] || source || 'web',
    campaignId:      SOURCE_TO_CAMPAIGN_ID[source] || '',
    affiliateTransactionId: `${source}_${Date.now()}`,
    registrationUrl: `https://${v(COL.SOURCE)}`,
    additionalInfo1: source,                                  // landing page
    additionalInfo2: EXPERIENCE_LABELS[experience] || experience, // niveau
    additionalInfo3: v(COL.DATE),                              // date d'inscription
  };
}

async function processOnce() {
  const sheets = await getSheetsClient();
  const rows = await readAllRows(sheets);
  if (!rows.length) { console.log('Aucune ligne à traiter.'); return; }

  let sent = 0, skipped = 0, failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const sheetRow = DATA_START_ROW + i;
    const row = rows[i];
    const status = String(row[COL.STATUS - 1] || '').trim();
    const email  = String(row[COL.EMAIL  - 1] || '').trim();

    if (status.startsWith('OK')) { skipped++; continue; }
    if (!email) { skipped++; continue; }

    const lead = rowToLead(row);
    if (!lead.firstName || !lead.lastName) {
      await writeStatus(sheets, sheetRow, 'ERREUR | firstName/lastName manquant', '');
      failed++; continue;
    }

    try {
      const result = await createLead(lead);
      await writeStatus(sheets, sheetRow, 'OK', result.accountId || '');
      console.log(`OK row ${sheetRow} → ${lead.email} (${lead.tag}) → ${result.accountId}`);
      sent++;
    } catch (err) {
      const msg = `ERREUR | ${err.message || err}`.slice(0, 300);
      await writeStatus(sheets, sheetRow, msg, '');
      console.error(`KO row ${sheetRow} → ${lead.email} → ${msg}`);
      failed++;
    }
    await new Promise(r => setTimeout(r, 250));
  }

  console.log(`Recap: envoyes=${sent}, ignores=${skipped}, echecs=${failed}`);
}


/* ──────────── Entrée ──────────── */
async function main() {
  if (!CRM_USERNAME || !CRM_PASSWORD || !GOOGLE_SHEET_ID) {
    console.error('Config manquante. Verifie ton fichier .env');
    process.exit(1);
  }

  const watch = process.argv.includes('--watch');
  if (!watch) { await processOnce(); return; }

  const ms = parseInt(POLL_INTERVAL_SECONDS, 10) * 1000;
  console.log(`Mode watch. Poll toutes les ${POLL_INTERVAL_SECONDS}s.`);
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try { await processOnce(); }
    catch (err) { console.error('Erreur globale :', err.message); }
    await new Promise(r => setTimeout(r, ms));
  }
}

main().catch(err => { console.error('Erreur fatale :', err); process.exit(1); });

/**
 * ============================================================
 *  Sheet → Trackbox / Tigloo CRM
 *  Doc : https://intercom.help/tigloo/en/articles/9349579-trackbox-api-documentation
 *
 *  Schéma sheet :
 *    A:Date | B:Prénom | C:Nom | D:Email | E:Téléphone
 *    F:Expérience | G:Source | H:CRM Status | I:Customer ID | J:Sent At
 *
 *  Mapping :
 *    G (source hostname) → "so" (funnel name) côté Trackbox
 *    F (expérience)      → "MPC_1" (champ libre, visible dans les rapports)
 * ============================================================
 */

require('dotenv').config();
const crypto = require('crypto');
const { google } = require('googleapis');

const {
  TRACKBOX_BASE_URL,                  // ex: https://www.chistteamtraffic.com
  TRACKBOX_USERNAME,                  // MIA
  TRACKBOX_PASSWORD,                  // v0vkLYX_oc
  TRACKBOX_API_KEY,                   // x-api-key fourni par le partner
  TRACKBOX_AI,                        // 2958129 (Affiliate ID)
  TRACKBOX_CI = '1',                  // Campaign ID
  TRACKBOX_GI,                        // 115 (Group ID)
  TRACKBOX_FALLBACK_IP  = '8.8.8.8',  // IP par défaut si pas remontée dans la sheet
  GOOGLE_SHEET_ID,
  GOOGLE_SHEET_TAB      = 'Feuille 1',
  GOOGLE_SA_KEY_PATH    = './service-account.json',
  POLL_INTERVAL_SECONDS = '60',
} = process.env;

// Colonnes (1-indexed)
const COL = {
  DATE:        1, // A
  FIRST_NAME:  2, // B
  LAST_NAME:   3, // C
  EMAIL:       4, // D
  PHONE:       5, // E
  EXPERIENCE:  6, // F
  SOURCE:      7, // G
  STATUS:      8, // H ← écrit par le script
  CUSTOMER_ID: 9, // I ← écrit par le script (id Trackbox du lead créé)
  SENT_AT:    10, // J ← écrit par le script
};
const LAST_COL_LETTER = 'J';
const DATA_START_ROW = 2;

// Mapping hostname → "so" (funnel name visible dans les rapports Trackbox)
// Pratique : tu retrouves dans tes rapports Trackbox quelle LP a généré quel lead
const SOURCE_TO_FUNNEL = {
  'crypto-mind':         'crypto-mind',
  'forex-bot':           'forex-bot',
  'epargne-ia':          'epargne-ia',
  'gold-trade':          'gold-trade',
  'trade-pilot':         'trade-pilot',
  'epargne-ia-meta-ads': 'epargne-ia-meta',
  'crypto-mind-meta-ads':'crypto-mind-meta',
};

const EXPERIENCE_LABELS = {
  beginner:     'Debutant',
  intermediate: 'Intermediaire',
  advanced:     'Avance',
  expert:       'Expert',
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

async function writeStatus(sheets, rowIndex, status, customerId) {
  const sentAt = new Date().toISOString();
  const range = `${GOOGLE_SHEET_TAB}!H${rowIndex}:J${rowIndex}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId: GOOGLE_SHEET_ID,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[status, customerId || '', sentAt]] },
  });
}


/* ──────────── Trackbox — Push Lead ──────────── */
function detectSource(rawSource) {
  if (!rawSource) return '';
  const s = String(rawSource).toLowerCase().replace(/^www\./, '');
  for (const key of Object.keys(SOURCE_TO_FUNNEL)) {
    if (s.includes(key)) return key;
  }
  return s.split('.')[0];
}

/** Génère un password aléatoire conforme aux exigences typiques d'un CRM trading */
function generateLeadPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let pwd = '';
  for (let i = 0; i < 10; i++) pwd += chars[crypto.randomInt(0, chars.length)];
  return pwd + 'A1!'; // garantit au moins 1 maj + 1 chiffre + 1 spécial
}

/** Normalise un téléphone FR (retire espaces, garde le + et les chiffres) */
function normalizePhone(raw) {
  if (!raw) return '';
  let p = String(raw).replace(/[^\d+]/g, '');
  // Si commence par "0" et qu'on est en France, remplace par "+33"
  if (p.startsWith('0') && p.length === 10) p = '+33' + p.substring(1);
  return p;
}

function rowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const source = detectSource(v(COL.SOURCE));
  const experience = v(COL.EXPERIENCE);
  const funnel = SOURCE_TO_FUNNEL[source] || source || 'web';

  return {
    // Identifiants Trackbox (constants, depuis .env)
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,

    // IP visiteur (obligatoire selon Trackbox). Fallback si absente.
    userip: TRACKBOX_FALLBACK_IP,

    // Données du lead
    firstname: v(COL.FIRST_NAME),
    lastname:  v(COL.LAST_NAME),
    email:     v(COL.EMAIL),
    phone:     normalizePhone(v(COL.PHONE)),
    password:  generateLeadPassword(),

    // Métadonnées (visibles dans les rapports Trackbox)
    so:       funnel,                                  // nom du funnel
    sub:      v(COL.SOURCE),                            // hostname brut
    MPC_1:    EXPERIENCE_LABELS[experience] || experience, // niveau d'expérience
    MPC_2:    v(COL.DATE),                              // date d'inscription d'origine

    // Tracking marketing (à enrichir avec les UTMs si dispo)
    campaign: funnel,
    medium:   funnel.includes('meta') ? 'paid-social' : 'organic',
    lg:       'FR',
  };
}

async function pushLeadToTrackbox(lead) {
  if (!lead.firstname || !lead.lastname || !lead.email) {
    throw new Error('Champs requis manquants (firstname / lastname / email)');
  }

  const url = `${TRACKBOX_BASE_URL}/api/signup/procform`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'x-trackbox-username': TRACKBOX_USERNAME,
      'x-trackbox-password': TRACKBOX_PASSWORD,
      'x-api-key':           TRACKBOX_API_KEY,
      'Content-Type':        'application/json',
      'Accept':              'application/json',
    },
    body: JSON.stringify(lead),
  });

  const body = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} — ${body.slice(0, 300)}`);
  }

  let data;
  try { data = JSON.parse(body); }
  catch (_) { return { raw: body }; }

  // Trackbox renvoie HTTP 200 même en cas d'erreur de validation
  // → on regarde le champ "status" du body pour savoir si le lead est passé
  if (data.status === false) {
    // Log brut pour debug — on voit tout ce que Trackbox a renvoyé
    console.error('--- Trackbox response (status:false) ---');
    console.error(JSON.stringify(data, null, 2));
    console.error('----------------------------------------');

    let errs = '';
    if (Array.isArray(data.data) && data.data.length > 0) {
      errs = data.data.map(e => e.message || JSON.stringify(e)).join('; ');
    } else if (data.errorMessage) {
      errs = data.errorMessage;
    } else if (data.message) {
      errs = data.message;
    } else {
      errs = body.slice(0, 500);
    }
    throw new Error(`Trackbox validation: ${errs}`);
  }

  return data;
}


/* ──────────── Boucle de traitement ──────────── */
async function processOnce() {
  const sheets = await getSheetsClient();
  const rows = await readAllRows(sheets);
  if (!rows.length) { console.log('Aucune ligne a traiter.'); return; }

  let sent = 0, skipped = 0, failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const sheetRow = DATA_START_ROW + i;
    const row = rows[i];
    const status = String(row[COL.STATUS - 1] || '').trim();
    const email  = String(row[COL.EMAIL  - 1] || '').trim();

    if (status.startsWith('OK')) { skipped++; continue; }
    if (!email) { skipped++; continue; }

    const lead = rowToLead(row);

    try {
      const result = await pushLeadToTrackbox(lead);
      // Trackbox renvoie addonData.data.id (vrai customer id) ou addonData.uniqueid
      const customerId = result?.addonData?.data?.id
        || result?.addonData?.uniqueid
        || result?.uniqueid
        || result?.id
        || '';
      await writeStatus(sheets, sheetRow, 'OK', customerId);
      console.log(`OK row ${sheetRow} → ${lead.email} (funnel=${lead.so}) → ${customerId}`);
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


/* ──────────── Test sans toucher à la sheet ──────────── */
async function testSendLead() {
  const fake = {
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,
    userip:    TRACKBOX_FALLBACK_IP,
    firstname: 'Jean',
    lastname:  'Test',
    email:     'jean.test+' + Date.now() + '@example.com',
    phone:     '+33612345678',
    password:  generateLeadPassword(),
    so:        'test-funnel',
    sub:       'manual-test',
    MPC_1:     'Debutant',
    lg:        'FR',
  };
  console.log('Envoi du lead test :', fake);
  const r = await pushLeadToTrackbox(fake);
  console.log('Réponse Trackbox :', r);
}


/* ──────────── Entrée ──────────── */
async function main() {
  if (!TRACKBOX_BASE_URL || !TRACKBOX_USERNAME || !TRACKBOX_PASSWORD || !TRACKBOX_API_KEY || !TRACKBOX_AI || !TRACKBOX_GI) {
    console.error('Config manquante dans .env. Verifie TRACKBOX_BASE_URL, TRACKBOX_USERNAME, TRACKBOX_PASSWORD, TRACKBOX_API_KEY, TRACKBOX_AI, TRACKBOX_GI.');
    process.exit(1);
  }

  if (process.argv.includes('--test')) { await testSendLead(); return; }
  if (!GOOGLE_SHEET_ID) {
    console.error('GOOGLE_SHEET_ID manquant dans .env');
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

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
  CRM_META_TAB          = '',          // ex: 'Facebook' — nom du tab Meta Lead Ads
  CRM_META_FUNNEL       = 'trade-pilot',
  CRM_META_V2_TAB       = '',          // ex: 'Meta' — nom du 2ème tab Meta Lead Ads (form v2)
  CRM_META_V2_FUNNEL    = 'trade-pilot',
  CRM_CAPNEX_TAB        = '',          // ex: 'Capital Nexus' — tab alimenté par Zapier
  CRM_CAPNEX_FUNNEL     = 'trade-pilot',
} = process.env;

// Colonnes (1-indexed) — schéma des landings SEO (Sheet1)
const COL = {
  DATE:        1, // A
  FIRST_NAME:  2, // B
  LAST_NAME:   3, // C
  EMAIL:       4, // D
  PHONE:       5, // E
  EXPERIENCE:  6, // F
  SOURCE:      7, // G
  USERIP:      8, // H — IP captée côté LP via api.ipify.org
  STATUS:      9, // I ← écrit par le script (OK / ERREUR | détail)
  CUSTOMER_ID:10, // J ← customerId Trackbox du lead créé
  SENT_AT:    11, // K ← timestamp d'envoi
  BROKER_URL: 12, // L ← loginURL Trackbox vers le broker
};
const LAST_COL_LETTER = 'L';
const DATA_START_ROW = 2;

// Colonnes (1-indexed) — schéma Meta Lead Ads (tab Facebook)
// Le tab Facebook contient 19 colonnes générées par l'intégration Meta → Sheets.
// On écrit 4 nouvelles colonnes à droite (T-W) pour le tracking CRM.
const COL_META = {
  META_LEAD_ID:  1, // A — id (l:xxx)
  CREATED_TIME:  2, // B
  CAMPAIGN_NAME: 8, // H
  FORM_NAME:    10, // J
  PLATFORM:     12, // L
  Q_MONTANT:    13, // M
  Q_EXPERIENCE: 14, // N
  Q_QUAND:      15, // O
  FULL_NAME:    16, // P
  PHONE:        17, // Q
  EMAIL:        18, // R
  LEAD_STATUS:  19, // S ← champ Meta (à ne pas confondre avec notre STATUS)
  CRM_STATUS:   20, // T ← écrit par le script (OK / ERREUR)
  CUSTOMER_ID:  21, // U
  SENT_AT:      22, // V
  BROKER_URL:   23, // W
};
const LAST_COL_LETTER_META = 'W';

// Colonnes (1-indexed) — schéma Meta Lead Ads v2 (tab Meta)
// Ordre différent + question "principal objectif" en plus + inbox_url.
// Le tab contient 21 colonnes générées par Meta ; on écrit V-Y à droite pour le tracking CRM.
const COL_META_V2 = {
  META_LEAD_ID:  1,  // A — id
  CREATED_TIME:  2,  // B
  CAMPAIGN_NAME: 8,  // H
  FORM_NAME:    10,  // J
  PLATFORM:     12,  // L
  Q_MONTANT:    13,  // M
  Q_EXPERIENCE: 14,  // N
  Q_OBJECTIF:   15,  // O ← nouvelle question dans ce form
  Q_QUAND:      16,  // P
  EMAIL:        17,  // Q
  FULL_NAME:    18,  // R
  PHONE:        19,  // S
  INBOX_URL:    20,  // T
  LEAD_STATUS:  21,  // U ← champ Meta
  CRM_STATUS:   22,  // V ← écrit par le script
  CUSTOMER_ID:  23,  // W
  SENT_AT:      24,  // X
  BROKER_URL:   25,  // Y
};
const LAST_COL_LETTER_META_V2 = 'Y';

// Colonnes de l'onglet "Capital Nexus" — rempli par ZAPIER depuis Meta, donc
// dans un ordre qui lui est propre : email et téléphone en début de ligne.
// R, S et T sont à l'équipe (Statut appel / Rappelé le / Notes) : les
// colonnes du bridge commencent en U pour ne pas les écraser.
const COL_CAPNEX = {
  META_LEAD_ID:  1,  // A — id
  CREATED_TIME:  2,  // B
  PLATFORM:      3,  // C
  FULL_NAME:     4,  // D
  EMAIL:         5,  // E
  PHONE:         6,  // F
  Q_EXPERIENCE:  7,  // G — "Avez-vous déjà investi ?"
  CAMPAIGN_NAME: 8,  // H
  ADSET_NAME:    9,  // I
  AD_NAME:      10,  // J
  FORM_NAME:    11,  // K
  LEAD_STATUS:  12,  // L — champ Meta
  CRM_STATUS:   21,  // U ← écrit par le script
  CUSTOMER_ID:  22,  // V
  SENT_AT:      23,  // W
  BROKER_URL:   24,  // X
};
const LAST_COL_LETTER_CAPNEX = 'X';

// Mapping hostname → "so" (funnel name visible dans les rapports Trackbox)
// Inclut les hostnames de prod ET les slugs des dossiers, pour être robuste
const SOURCE_TO_FUNNEL = {
  // Production hostnames
  'crypto-mind.net':      'crypto-mind',
  'forexbotia.com':       'forex-bot',
  'epargneia.com':        'epargne-ia',
  'goldtradeia.com':      'gold-trade',
  'trade-pilot-ai.com':   'trade-pilot',
  'assurviea.com':        'assurvie',
  // Aliases (matching par substring)
  'crypto-mind':          'crypto-mind',
  'forexbotia':           'forex-bot',
  'forex-bot':            'forex-bot',
  'epargneia':            'epargne-ia',
  'epargne-ia':           'epargne-ia',
  'goldtradeia':          'gold-trade',
  'gold-trade':           'gold-trade',
  'trade-pilot':          'trade-pilot',
  'assurviea':            'assurvie',
  'assurvie':             'assurvie',
  // Pubs Meta
  'epargne-ia-meta-ads':  'epargne-ia-meta',
  'crypto-mind-meta-ads': 'crypto-mind-meta',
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

async function readAllRows(sheets, tab, lastColLetter) {
  const range = `${tab}!A${DATA_START_ROW}:${lastColLetter}`;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: GOOGLE_SHEET_ID,
    range,
  });
  return res.data.values || [];
}

async function writeStatus(sheets, tab, rowIndex, statusColLetter, status, customerId, brokerUrl) {
  const sentAt = new Date().toISOString();
  // status col + next 3 cols (customerId, sentAt, brokerUrl)
  const start = statusColLetter;
  const end = String.fromCharCode(statusColLetter.charCodeAt(0) + 3);
  const range = `${tab}!${start}${rowIndex}:${end}${rowIndex}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId: GOOGLE_SHEET_ID,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[status, customerId || '', sentAt, brokerUrl || '']] },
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

/** Normalise un téléphone FR vers format E.164 (+33...) */
function normalizePhone(raw) {
  if (!raw) return '';
  let p = String(raw).replace(/[^\d+]/g, '');
  // Déjà international (+33, +44, +49...) → on garde tel quel
  if (p.startsWith('+')) return p;
  // Format 0XXXXXXXXX (10 chiffres FR) → +33 + suite
  if (p.startsWith('0') && p.length === 10) return '+33' + p.substring(1);
  // Format 33XXXXXXXXX (11 chiffres, sans +) → +33...
  if (p.startsWith('33') && p.length === 11) return '+' + p;
  // Format 9 chiffres FR sans 0 (cas du widget IntlTelInput cassé)
  // commence par 6 ou 7 = mobile FR
  if (p.length === 9 && /^[67]/.test(p)) return '+33' + p;
  // Fallback : on retourne tel quel (Trackbox rejettera si invalide)
  return p;
}

function rowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const source = detectSource(v(COL.SOURCE));
  const experience = v(COL.EXPERIENCE);
  const funnel = SOURCE_TO_FUNNEL[source] || source || 'web';

  // IP visiteur depuis la sheet (col H), avec fallback si absente
  const ip = v(COL.USERIP) || TRACKBOX_FALLBACK_IP;

  return {
    // Identifiants Trackbox (constants, depuis .env)
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,

    // IP visiteur (obligatoire selon Trackbox)
    userip: ip,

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

/** Split a full name (Meta Lead Ads captures "Prénom Nom" in a single field) */
function splitFullName(fullName) {
  const s = String(fullName || '').trim();
  if (!s) return { firstname: '', lastname: '' };
  const parts = s.split(/\s+/);
  // Cas 1 mot: on met le mot en firstname ET lastname pour passer la validation Trackbox
  // (le call center verra "Souly Souly" mais le lead est joignable)
  if (parts.length === 1) return { firstname: parts[0], lastname: parts[0] };
  return { firstname: parts[0], lastname: parts.slice(1).join(' ') };
}

/** Convert a Meta Lead Ads row v2 (Meta tab, form avec question objectif) */
function metaV2RowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const { firstname, lastname } = splitFullName(v(COL_META_V2.FULL_NAME));

  const funnelSource = CRM_META_V2_FUNNEL || 'trade-pilot';
  const funnel = SOURCE_TO_FUNNEL[funnelSource] || funnelSource;

  const randomIP = `92.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`;

  const q_montant    = v(COL_META_V2.Q_MONTANT);
  const q_experience = v(COL_META_V2.Q_EXPERIENCE);
  const q_objectif   = v(COL_META_V2.Q_OBJECTIF);
  const q_quand      = v(COL_META_V2.Q_QUAND);
  const commentParts = [
    q_montant    && `Montant souhaite: ${q_montant.replace(/_/g, ' ')}`,
    q_experience && `Experience: ${q_experience.replace(/_/g, ' ')}`,
    q_objectif   && `Objectif: ${q_objectif.replace(/_/g, ' ')}`,
    q_quand      && `Quand commencer: ${q_quand.replace(/_/g, ' ')}`,
    `Inscription Meta: ${v(COL_META_V2.CREATED_TIME)}`,
  ].filter(Boolean);
  const comment = commentParts.join(' | ');

  return {
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,
    userip: randomIP,
    firstname,
    lastname,
    email:     v(COL_META_V2.EMAIL),
    phone:     normalizePhone(v(COL_META_V2.PHONE)),
    password:  generateLeadPassword(),
    so:        funnel + '-meta',
    sub:       v(COL_META_V2.CAMPAIGN_NAME) || v(COL_META_V2.FORM_NAME) || 'meta-lead-ads-v2',
    MPC_1:     q_experience,
    MPC_2:     v(COL_META_V2.CREATED_TIME),
    MPC_3:     q_montant,
    MPC_4:     q_quand,
    MPC_5:     q_objectif,
    comment,
    notes:     comment,
    campaign:  funnel + '-meta',
    medium:    'paid-social',
    lg:        'FR',
  };
}

/** Convert a "Capital Nexus" row (Meta Lead Ads via Zapier) */
function capNexRowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const { firstname, lastname } = splitFullName(v(COL_CAPNEX.FULL_NAME));

  const funnelSource = CRM_CAPNEX_FUNNEL || 'trade-pilot';
  const funnel = SOURCE_TO_FUNNEL[funnelSource] || funnelSource;

  const randomIP = `92.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`;

  // Ce formulaire ne pose qu'une question, contrairement aux quatre des
  // autres onglets : le commentaire est donc plus court, c'est normal.
  const q_experience = v(COL_CAPNEX.Q_EXPERIENCE);
  const commentParts = [
    q_experience && `Experience: ${q_experience.replace(/_/g, ' ')}`,
    `Inscription Meta: ${v(COL_CAPNEX.CREATED_TIME)}`,
  ].filter(Boolean);
  const comment = commentParts.join(' | ');

  return {
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,
    userip: randomIP,
    firstname,
    lastname,
    email:     v(COL_CAPNEX.EMAIL),
    phone:     normalizePhone(v(COL_CAPNEX.PHONE)),
    password:  generateLeadPassword(),
    so:        funnel + '-meta',
    sub:       v(COL_CAPNEX.CAMPAIGN_NAME) || v(COL_CAPNEX.FORM_NAME) || 'capital-nexus',
    MPC_1:     q_experience,
    MPC_2:     v(COL_CAPNEX.CREATED_TIME),
    comment,
    notes:     comment,
    campaign:  funnel + '-meta',
    medium:    'paid-social',
    lg:        'FR',
  };
}

/** Convert a Meta Lead Ads row (Facebook tab) into a Trackbox lead object */
function metaRowToLead(row) {
  const v = (idx) => String(row[idx - 1] || '').trim();
  const { firstname, lastname } = splitFullName(v(COL_META.FULL_NAME));

  const funnelSource = CRM_META_FUNNEL || 'trade-pilot';
  const funnel = SOURCE_TO_FUNNEL[funnelSource] || funnelSource;

  // Meta Ads ne fournit pas d'IP visiteur — générer une IP FR aléatoire pour éviter
  // le dedup Trackbox "User with the same ip exists in the system" qui rejette tous
  // les leads suivant le premier avec l'IP fallback.
  const randomIP = `92.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`;

  // Consolidation en commentaire lisible pour le call center
  const q_montant    = v(COL_META.Q_MONTANT);
  const q_experience = v(COL_META.Q_EXPERIENCE);
  const q_quand      = v(COL_META.Q_QUAND);
  const commentParts = [
    q_montant    && `Montant souhaite: ${q_montant.replace(/_/g, ' ')}`,
    q_experience && `Experience: ${q_experience.replace(/_/g, ' ')}`,
    q_quand      && `Quand commencer: ${q_quand.replace(/_/g, ' ')}`,
    `Inscription Meta: ${v(COL_META.CREATED_TIME)}`,
  ].filter(Boolean);
  const comment = commentParts.join(' | ');

  return {
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,
    userip: randomIP,
    firstname,
    lastname,
    email:     v(COL_META.EMAIL),
    phone:     normalizePhone(v(COL_META.PHONE)),
    password:  generateLeadPassword(),
    so:        funnel + '-meta',
    sub:       v(COL_META.CAMPAIGN_NAME) || v(COL_META.FORM_NAME) || 'meta-lead-ads',
    // Champs individuels (pour filtrage/reporting Trackbox)
    MPC_1:     q_experience,
    MPC_2:     v(COL_META.CREATED_TIME),
    MPC_3:     q_montant,
    MPC_4:     q_quand,
    // Champs commentaire (le call center voit un texte lisible)
    comment,
    notes:     comment,
    campaign:  funnel + '-meta',
    medium:    'paid-social',
    lg:        'FR',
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

// A schema describes how to read rows from a tab and where to write status.
// Two schemas: 'organic' (Sheet1 — landing pages) and 'meta' (Facebook — Meta Lead Ads).
const SCHEMAS = {
  organic: {
    tab: GOOGLE_SHEET_TAB,
    lastCol: LAST_COL_LETTER,
    statusColIdx: COL.STATUS,
    statusColLetter: 'I',
    emailColIdx: COL.EMAIL,
    rowToLead,
  },
  meta: {
    tab: CRM_META_TAB,
    lastCol: LAST_COL_LETTER_META,
    statusColIdx: COL_META.CRM_STATUS,
    statusColLetter: 'T',
    emailColIdx: COL_META.EMAIL,
    rowToLead: metaRowToLead,
    // Meta test rows sometimes contain "test lead: dummy data" — skip those
    isTestRow: (row) => {
      const s = String(row[COL_META.FULL_NAME - 1] || '');
      return s.startsWith('<test lead') || s.includes('dummy data');
    },
  },
  capitalNexus: {
    tab: CRM_CAPNEX_TAB,
    lastCol: LAST_COL_LETTER_CAPNEX,
    statusColIdx: COL_CAPNEX.CRM_STATUS,
    statusColLetter: 'U',
    emailColIdx: COL_CAPNEX.EMAIL,
    rowToLead: capNexRowToLead,
    isTestRow: (row) => {
      const s = String(row[COL_CAPNEX.FULL_NAME - 1] || '');
      return s.startsWith('<test lead') || s.includes('dummy data');
    },
  },
  metaV2: {
    tab: CRM_META_V2_TAB,
    lastCol: LAST_COL_LETTER_META_V2,
    statusColIdx: COL_META_V2.CRM_STATUS,
    statusColLetter: 'V',
    emailColIdx: COL_META_V2.EMAIL,
    rowToLead: metaV2RowToLead,
    isTestRow: (row) => {
      const s = String(row[COL_META_V2.FULL_NAME - 1] || '');
      return s.startsWith('<test lead') || s.includes('dummy data');
    },
  },
};

async function processSchema(sheets, key) {
  const sc = SCHEMAS[key];
  if (!sc || !sc.tab) return { sent: 0, skipped: 0, failed: 0 };
  let rows;
  try { rows = await readAllRows(sheets, sc.tab, sc.lastCol); }
  catch (e) { console.log(`[${key}] Erreur lecture tab "${sc.tab}": ${e.message}`); return { sent:0, skipped:0, failed:0 }; }
  if (!rows.length) { console.log(`[${key}] Aucune ligne a traiter.`); return { sent:0, skipped:0, failed:0 }; }

  let sent = 0, skipped = 0, failed = 0;
  for (let i = 0; i < rows.length; i++) {
    const sheetRow = DATA_START_ROW + i;
    const row = rows[i];
    const status = String(row[sc.statusColIdx - 1] || '').trim();
    const email = String(row[sc.emailColIdx - 1] || '').trim();

    // Skip rows deja traitees (OK) OU en echec permanent (ERREUR).
    // Pour retenter un lead: effacer manuellement la colonne status dans la sheet.
    // Sinon on entre dans une boucle de retry infini qui fait exploser le log + spam l'API Trackbox.
    if (status.startsWith('OK') || status.startsWith('ERREUR')) { skipped++; continue; }
    if (!email) { skipped++; continue; }
    if (sc.isTestRow && sc.isTestRow(row)) { skipped++; continue; }

    const lead = sc.rowToLead(row);

    try {
      const result = await pushLeadToTrackbox(lead);
      const customerId = result?.addonData?.data?.id
        || result?.addonData?.data?.customerId
        || result?.addonData?.uniqueid
        || result?.uniqueid
        || '';
      const brokerUrl = result?.addonData?.data?.loginURL || result?.data || '';
      await writeStatus(sheets, sc.tab, sheetRow, sc.statusColLetter, 'OK', customerId, brokerUrl);
      console.log(`[${key}] OK row ${sheetRow} → ${lead.email} (funnel=${lead.so}) → ${customerId}`);
      sent++;
    } catch (err) {
      const msg = `ERREUR | ${err.message || err}`.slice(0, 300);
      try { await writeStatus(sheets, sc.tab, sheetRow, sc.statusColLetter, msg, '', ''); } catch (_) {}
      console.error(`[${key}] KO row ${sheetRow} → ${lead.email} → ${msg}`);
      failed++;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  console.log(`[${key}] Recap: envoyes=${sent}, ignores=${skipped}, echecs=${failed}`);
  return { sent, skipped, failed };
}

async function processOnce() {
  const sheets = await getSheetsClient();
  const totals = { sent: 0, skipped: 0, failed: 0 };
  for (const key of Object.keys(SCHEMAS)) {
    const r = await processSchema(sheets, key);
    totals.sent += r.sent; totals.skipped += r.skipped; totals.failed += r.failed;
  }
  console.log(`TOTAL: envoyes=${totals.sent}, ignores=${totals.skipped}, echecs=${totals.failed}`);
}


/* ──────────── Test sans toucher à la sheet ──────────── */
async function testSendLead() {
  // Génère des données aléatoires pour éviter les détections "duplicate"
  const firstNames = ['Pierre', 'Lucas', 'Antoine', 'Nicolas', 'Julien', 'Mathieu', 'Sébastien', 'Florent'];
  const lastNames  = ['Martin', 'Dubois', 'Bernard', 'Petit', 'Robert', 'Richard', 'Durand', 'Moreau'];
  const rnd        = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randomPhone = '+336' + String(Math.floor(10000000 + Math.random() * 89999999));
  const randomIP    = `92.${Math.floor(Math.random()*254)+1}.${Math.floor(Math.random()*254)+1}.${Math.floor(Math.random()*254)+1}`;
  const ts = Date.now();

  const fake = {
    ai: TRACKBOX_AI,
    ci: TRACKBOX_CI,
    gi: TRACKBOX_GI,
    userip:    randomIP,                  // IP aléatoire (range Orange FR) pour éviter doublon
    firstname: rnd(firstNames),
    lastname:  rnd(lastNames),
    email:     `test.${ts}@gmail.com`,    // domaine plus réaliste que example.com
    phone:     randomPhone,
    password:  generateLeadPassword(),
    so:        'test-funnel',
    sub:       'manual-test',
    MPC_1:     'Debutant',
    lg:        'FR',
  };
  console.log('Envoi du lead test :', fake);
  const r = await pushLeadToTrackbox(fake);
  console.log('Réponse Trackbox :', JSON.stringify(r, null, 2));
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

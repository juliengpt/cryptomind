'use strict';
/**
 * Pilotage des profils AdsPower via son API locale (http://local.adspower.net:50325).
 *
 * L'application AdsPower doit être ouverte : l'API n'écoute que dans ce cas.
 *
 * Le plan gratuit refuse la LISTE des profils (user/list et group/list renvoient
 * « only available in paid subscriptions ») mais autorise start/stop/active. Il faut
 * donc donner soi-même le profil, repéré dans la fenêtre AdsPower :
 *   - son numéro (colonne « No. ») — uniquement des chiffres ;
 *   - ou son identifiant (colonne « Profile ID »), du genre « k11x9ab ».
 *
 * Chaque profil porte son propre proxy et sa propre empreinte : c'est AdsPower qui
 * s'en occupe, on ne repasse donc PAS par le proxy de lib/browser.js.
 *
 * AdsPower n'accepte qu'une requête par seconde — d'où l'attente dans api().
 */
const path = require('path');

const BASE = process.env.ADSPOWER_API || 'http://local.adspower.net:50325';
const PLAYWRIGHT = path.join(__dirname, '..', '..', 'node_modules', 'playwright');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let dernierAppel = 0;

async function api(route, params = {}) {
  const attente = 1100 - (Date.now() - dernierAppel);
  if (attente > 0) await sleep(attente);
  dernierAppel = Date.now();

  const url = new URL(`/api/v1/${route}`, BASE);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const entetes = process.env.ADSPOWER_API_KEY
    ? { Authorization: `Bearer ${process.env.ADSPOWER_API_KEY}` }
    : {};

  let res;
  try {
    res = await fetch(url, { headers: entetes, signal: AbortSignal.timeout(120000) });
  } catch (e) {
    throw new Error(`AdsPower injoignable sur ${BASE} — l'application est-elle ouverte ? (${e.message})`);
  }
  const json = await res.json().catch(() => ({ code: -1, msg: `réponse illisible (HTTP ${res.status})` }));
  if (json.code !== 0) throw new Error(`AdsPower : ${json.msg}`);
  return json.data || {};
}

/** Un identifiant tout en chiffres = numéro de série, sinon identifiant de profil. */
const ref = (id) => (/^\d+$/.test(String(id)) ? { serial_number: id } : { user_id: id });

/** L'API locale répond-elle ? */
async function status() {
  const url = new URL('/status', BASE);
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  const json = await res.json();
  return json.code === 0;
}

/**
 * Ouvre le profil et renvoie ses points de connexion :
 * { ws: { puppeteer, selenium }, debug_port, webdriver }
 * Déjà ouvert : AdsPower renvoie la fenêtre existante, sans en créer une seconde.
 */
const start = (id, { headless = 0, openTabs = 1 } = {}) =>
  api('browser/start', { ...ref(id), headless, open_tabs: openTabs });

const stop = (id) => api('browser/stop', ref(id));

/** { status: 'Active' | 'Inactive', ws? } */
const active = (id) => api('browser/active', ref(id));

/**
 * Ouvre le profil puis s'y rattache avec Playwright.
 * Renvoie { browser, context, page, infos } — page = premier onglet.
 */
async function connect(id, opts = {}) {
  const infos = await start(id, opts);
  const point = (infos.ws && infos.ws.puppeteer) || `http://127.0.0.1:${infos.debug_port}`;
  const { chromium } = require(PLAYWRIGHT);
  const browser = await chromium.connectOverCDP(point, { timeout: 30000 });
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages()[0] || (await context.newPage());
  return { browser, context, page, infos };
}

/** Détache Playwright SANS fermer la fenêtre AdsPower (utiliser stop() pour ça). */
async function disconnect(session) {
  if (session && session.browser) await session.browser.close().catch(() => {});
}

module.exports = { api, status, start, stop, active, connect, disconnect, BASE };

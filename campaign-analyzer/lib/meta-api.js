'use strict';
/**
 * Client Marketing API (Graph) — le noyau du pilotage automatique.
 *
 * Toutes les requêtes sortent par le proxy FR, comme les sessions navigateur :
 * le compte est jeune et en verticale sensible, une IP de sortie cohérente avec
 * le ciblage évite un signal d'anomalie inutile.
 *
 * Sans dépendance externe (tunnel CONNECT écrit à la main) : ces appels tournent
 * dans des tâches planifiées Windows qui doivent démarrer même si node_modules bouge.
 */
const https = require('https');
const net = require('net');
const tls = require('tls');
const env = require('./env');

const DEFAULT_VERSION = 'v21.0';

/** Agent HTTPS qui traverse un proxy HTTP par tunnel CONNECT. */
class ProxyTunnelAgent extends https.Agent {
  constructor(proxyUrl, opts = {}) {
    super({ keepAlive: false, ...opts });
    this.proxy = new URL(proxyUrl);
  }

  createConnection(options, callback) {
    const port = options.port || 443;
    const host = options.host;
    const socket = net.connect(Number(this.proxy.port), this.proxy.hostname, () => {
      let head = `CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\n`;
      if (this.proxy.username) {
        const user = decodeURIComponent(this.proxy.username);
        const pass = decodeURIComponent(this.proxy.password || '');
        head += `Proxy-Authorization: Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}\r\n`;
      }
      socket.write(`${head}\r\n`);
    });

    socket.once('data', (chunk) => {
      const status = chunk.toString('utf8').split('\r\n')[0];
      if (!/^HTTP\/1\.[01] 200/.test(status)) {
        socket.destroy();
        return callback(new Error(`Proxy CONNECT refusé : ${status}`));
      }
      const secure = tls.connect({ socket, servername: host }, () => callback(null, secure));
      secure.once('error', (err) => callback(err));
    });

    socket.once('error', (err) => callback(err));
  }
}

let agent;
function getAgent() {
  if (agent !== undefined) return agent;
  const cfg = env.load();
  if (!cfg.PROXY_SERVER) {
    agent = undefined;
    return agent;
  }
  const u = new URL(cfg.PROXY_SERVER);
  if (cfg.PROXY_USER) {
    u.username = encodeURIComponent(cfg.PROXY_USER);
    u.password = encodeURIComponent(cfg.PROXY_PASS || '');
  }
  agent = new ProxyTunnelAgent(u.toString());
  return agent;
}

function version() {
  return env.load().META_API_VERSION || DEFAULT_VERSION;
}

/** Erreur Graph enrichie : garde le code Meta pour que l'appelant décide. */
class GraphError extends Error {
  constructor(payload, status) {
    const e = (payload && payload.error) || {};
    // error_user_title porte la vraie cause ; e.message se contente souvent
    // d'« Invalid parameter », ce qui ne permet de rien diagnostiquer.
    const lisible = [e.error_user_title, e.error_user_msg].filter(Boolean).join(' — ');
    super(lisible || e.message || `Erreur Graph (HTTP ${status})`);
    this.name = 'GraphError';
    this.status = status;
    this.code = e.code;
    this.subcode = e.error_subcode;
    this.type = e.type;
    this.userTitle = e.error_user_title;
    this.userMsg = e.error_user_msg;
    this.payload = payload;
  }
  /** Le token est-il mort (expiré / révoqué / permissions retirées) ? */
  get isAuthProblem() {
    return this.code === 190 || this.code === 102 || this.status === 401;
  }
}

function request(method, path, { params = {}, body = null, token } = {}) {
  const cfg = env.load();
  // Un access_token passé dans les params (typiquement un token de Page, requis pour
  // lire les leads) prime sur le token utilisateur : sinon l'en-tête Authorization
  // l'emporterait silencieusement et Meta renverrait une erreur de permission.
  const { access_token: paramToken, ...restParams } = params;
  const accessToken = paramToken || token || cfg.META_ACCESS_TOKEN;
  if (!accessToken) throw new Error('META_ACCESS_TOKEN absent de .env — lance setup-token.js');

  const url = new URL(`https://graph.facebook.com/${version()}/${path.replace(/^\//, '')}`);
  for (const [k, v] of Object.entries(restParams)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : v);
  }

  let payload = null;
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
  if (body) {
    payload = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) {
      if (v !== undefined && v !== null) payload.append(k, typeof v === 'object' ? JSON.stringify(v) : v);
    }
    payload = payload.toString();
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    headers['Content-Length'] = Buffer.byteLength(payload);
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        method,
        hostname: url.hostname,
        path: url.pathname + url.search,
        headers,
        agent: getAgent(),
        timeout: 60000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          let parsed;
          try {
            parsed = data ? JSON.parse(data) : {};
          } catch {
            return reject(new Error(`Réponse non-JSON (HTTP ${res.statusCode}) : ${data.slice(0, 200)}`));
          }
          if (res.statusCode >= 400 || parsed.error) return reject(new GraphError(parsed, res.statusCode));
          resolve(parsed);
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Timeout Graph API (60s) — proxy lent ou mort ?')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const get = (path, params, token) => request('GET', path, { params, token });
const post = (path, body, token) => request('POST', path, { body, token });

/** Suit la pagination et renvoie toutes les pages agrégées. */
async function getAll(path, params = {}, { maxPages = 20 } = {}) {
  const out = [];
  let page = await get(path, { limit: 100, ...params });
  out.push(...(page.data || []));
  let n = 1;
  while (page.paging && page.paging.next && n < maxPages) {
    const nextUrl = new URL(page.paging.next);
    const nextPath = nextUrl.pathname.replace(new RegExp(`^/${version()}/`), '');
    const nextParams = Object.fromEntries(nextUrl.searchParams.entries());
    // Le token de la page suivante fourni par Meta est celui de l'appel d'origine ;
    // on réimpose explicitement le nôtre pour ne pas retomber sur le token utilisateur
    // au milieu d'une pagination faite avec un token de Page.
    delete nextParams.access_token;
    if (params.access_token) nextParams.access_token = params.access_token;
    page = await get(nextPath, nextParams);
    out.push(...(page.data || []));
    n += 1;
  }
  return out;
}

const account = () => (env.load().META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
const acct = () => `act_${account()}`;

// ─────────────────────────── Lecture ───────────────────────────

const CAMPAIGN_FIELDS = 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,bid_strategy,created_time';
const AD_FIELDS = 'id,name,status,effective_status,configured_status,adset_id,campaign_id,created_time';

const getCampaigns = () => getAll(`${acct()}/campaigns`, { fields: CAMPAIGN_FIELDS });
const getAdSets = () =>
  getAll(`${acct()}/adsets`, { fields: 'id,name,status,effective_status,daily_budget,campaign_id,optimization_goal' });
const getAds = () => getAll(`${acct()}/ads`, { fields: AD_FIELDS });

const INSIGHT_FIELDS =
  'ad_id,ad_name,campaign_id,campaign_name,spend,impressions,reach,frequency,clicks,cpm,ctr,cpc,actions,cost_per_action_type';

/**
 * Insights. `level` = 'ad' | 'adset' | 'campaign' | 'account'.
 * `datePreset` : 'today', 'yesterday', 'last_7d', 'last_30d', 'maximum'…
 */
const getInsights = ({ level = 'ad', datePreset = 'last_30d', timeRange = null, timeIncrement = null } = {}) => {
  const params = { fields: INSIGHT_FIELDS, level };
  if (timeRange) params.time_range = timeRange;
  else params.date_preset = datePreset;
  // time_increment=1 => une ligne par jour, indispensable pour lire une TENDANCE
  // (un CTR moyen sur 7 jours masque un effondrement sur les 2 derniers).
  if (timeIncrement) params.time_increment = timeIncrement;
  return getAll(`${acct()}/insights`, params);
};

/** Formulaires de lead rattachés à une Page. */
const getLeadForms = (pageId) => getAll(`${pageId}/leadgen_forms`, { fields: 'id,name,status,leads_count,page_id' });

/** Pages administrées par le titulaire du token. */
const getPages = () => getAll('me/accounts', { fields: 'id,name,access_token,category' });

/**
 * Leads d'un formulaire. `sinceUnix` borne la fenêtre pour éviter de tout retélécharger.
 * `field_data` contient les réponses du formulaire (nom, email, tél, questions filtrantes).
 */
const getLeads = (formId, sinceUnix = null) => {
  const params = { fields: 'id,created_time,ad_id,ad_name,adset_id,campaign_id,form_id,field_data,platform' };
  if (sinceUnix) params.filtering = [{ field: 'time_created', operator: 'GREATER_THAN', value: sinceUnix }];
  return getAll(`${formId}/leads`, params);
};

// ─────────────────────────── Écriture ───────────────────────────

/**
 * Budget quotidien d'une campagne (CBO). Meta attend des **centimes**.
 * Renvoie la réponse Graph ({success:true}).
 */
const setCampaignDailyBudget = (campaignId, dollars) =>
  post(campaignId, { daily_budget: Math.round(Number(dollars) * 100) });

/** Active ou met en pause une annonce. */
const setAdStatus = (adId, status) => {
  const s = String(status).toUpperCase();
  if (!['ACTIVE', 'PAUSED'].includes(s)) throw new Error(`Statut invalide : ${status}`);
  return post(adId, { status: s });
};

/** Active ou met en pause une campagne. */
const setCampaignStatus = (campaignId, status) => {
  const s = String(status).toUpperCase();
  if (!['ACTIVE', 'PAUSED'].includes(s)) throw new Error(`Statut invalide : ${status}`);
  return post(campaignId, { status: s });
};

// ─────────────────────────── Token ───────────────────────────

/** Échange un token court (1-2 h) contre un token longue durée (~60 j). */
async function exchangeForLongLivedToken(shortToken, appId, appSecret) {
  const res = await request('GET', 'oauth/access_token', {
    params: {
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken,
    },
    token: shortToken,
  });
  return res;
}

/** Diagnostic du token courant : validité, expiration, permissions. */
async function debugToken(token) {
  const cfg = env.load();
  const t = token || cfg.META_ACCESS_TOKEN;
  const appToken = `${cfg.META_APP_ID}|${cfg.META_APP_SECRET}`;
  return request('GET', 'debug_token', { params: { input_token: t }, token: appToken });
}

/** Vérifie que le token voit bien le compte pub. Utilisé au démarrage des boucles. */
async function healthCheck() {
  const me = await get('me', { fields: 'id,name' });
  const a = await get(acct(), { fields: 'id,name,account_status,currency,timezone_name,amount_spent,balance' });
  return { user: me, account: a };
}

module.exports = {
  request,
  get,
  post,
  getAll,
  GraphError,
  account,
  acct,
  getCampaigns,
  getAdSets,
  getAds,
  getInsights,
  getLeadForms,
  getPages,
  getLeads,
  setCampaignDailyBudget,
  setAdStatus,
  setCampaignStatus,
  exchangeForLongLivedToken,
  debugToken,
  healthCheck,
};

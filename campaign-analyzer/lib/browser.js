'use strict';
/**
 * Navigateur piloté, derrière le proxy FR.
 *
 * Deux modes :
 *  - connect() : se rattache à une fenêtre déjà ouverte (CDP) si elle existe ;
 *  - launch()  : ouvre le profil persistant (.browser-profile-2), sessions conservées.
 *
 * Le flag --disable-http2 est OBLIGATOIRE : sans lui le proxy bloque les domaines
 * Google/Meta (timeout au chargement). Voir la mémoire projet.
 */
const path = require('path');
const env = require('./env');

const PLAYWRIGHT = path.join(__dirname, '..', '..', 'node_modules', 'playwright');

function chromium() {
  return require(PLAYWRIGHT).chromium;
}

function proxyConfig() {
  const cfg = env.load();
  if (!cfg.PROXY_SERVER) return undefined;
  return {
    server: cfg.PROXY_SERVER,
    username: cfg.PROXY_USER,
    password: cfg.PROXY_PASS,
  };
}

/** URL du proxy au format curl/undici (http://user:pass@host:port). */
function proxyUrl() {
  const cfg = env.load();
  if (!cfg.PROXY_SERVER) return null;
  const u = new URL(cfg.PROXY_SERVER);
  if (cfg.PROXY_USER) {
    u.username = encodeURIComponent(cfg.PROXY_USER);
    u.password = encodeURIComponent(cfg.PROXY_PASS || '');
  }
  return u.toString();
}

/** Tente de se rattacher à une fenêtre déjà ouverte. Renvoie null si absente. */
async function connect({ timeout = 4000 } = {}) {
  const cfg = env.load();
  const port = cfg.CDP_PORT || '9222';
  // [::1] plutôt que 127.0.0.1 : c'est l'IPv6 qui répond sur cette machine.
  for (const host of ['[::1]', '127.0.0.1']) {
    try {
      const browser = await chromium().connectOverCDP(`http://${host}:${port}`, { timeout });
      const context = browser.contexts()[0];
      if (context) return { browser, context, mode: 'cdp' };
      await browser.close();
    } catch {
      /* fenêtre absente sur cet hôte — on essaie le suivant */
    }
  }
  return null;
}

/** Ouvre le profil persistant. headless=true pour les tâches planifiées. */
async function launch({ headless = false, startUrl = null } = {}) {
  const cfg = env.load();
  const profile = cfg.PROFILE_DIR || path.join(__dirname, '..', '.browser-profile-2');
  const port = cfg.CDP_PORT || '9222';
  const context = await chromium().launchPersistentContext(profile, {
    headless,
    proxy: proxyConfig(),
    args: [`--remote-debugging-port=${port}`, '--disable-http2'],
    viewport: headless ? { width: 1440, height: 900 } : null,
  });
  if (startUrl) {
    const page = context.pages()[0] || (await context.newPage());
    await page.goto(startUrl, { timeout: 90000, waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  return { browser: null, context, mode: 'persistent' };
}

/** connect() sinon launch() — ce que veulent la plupart des scripts. */
async function open(opts = {}) {
  const existing = await connect();
  if (existing) return existing;
  return launch(opts);
}

async function close(session) {
  if (!session) return;
  try {
    if (session.mode === 'cdp' && session.browser) await session.browser.close();
    else await session.context.close();
  } catch {
    /* déjà fermé */
  }
}

module.exports = { connect, launch, open, close, proxyConfig, proxyUrl };

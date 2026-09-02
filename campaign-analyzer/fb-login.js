#!/usr/bin/env node
'use strict';
/**
 * Ouvre la session Facebook du compte publicitaire, en générant le 2FA tout seul.
 *
 * Le profil persistant garde normalement la session : dans ce cas le script ne fait
 * que constater et sort. Il ne saisit les identifiants que si la session est tombée.
 *
 * Un CAPTCHA image reste à la charge de l'utilisateur : on le signale, on attend,
 * on ne le résout pas.
 *
 * Usage : node fb-login.js [--headless] [--keep] [--url <url>]
 *   --keep : garde la fenêtre ouverte après connexion (CDP :9222 dispo pour
 *            les autres scripts). Sans ce flag, le script sort et ferme.
 */
const env = require('./lib/env');
const browser = require('./lib/browser');
const { totp, secondsLeft } = require('./lib/totp');

const args = process.argv.slice(2);
const HEADLESS = args.includes('--headless');
const KEEP = args.includes('--keep');
const URL_ARG = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const START = URL_ARG || 'https://adsmanager.facebook.com/adsmanager/manage/campaigns';

const log = (...m) => console.log(...m);

/** Devine l'état de la page : connecté, formulaire de login, 2FA, captcha… */
async function detectState(page) {
  const url = page.url();
  if (/checkpoint/.test(url)) return 'checkpoint';
  if (/two_factor|login\/device|authentication/.test(url)) return '2fa';
  if (/\/login/.test(url)) return 'login';

  const hasPassField = await page.locator('input[type="password"]').count().catch(() => 0);
  if (hasPassField) return 'login';

  const codeField = await page
    .locator('input[name="approvals_code"], input[autocomplete="one-time-code"]')
    .count()
    .catch(() => 0);
  if (codeField) return '2fa';

  // Ads Manager chargé => connecté
  if (/adsmanager|business\.facebook|\/ads\//.test(url)) return 'connected';
  const nav = await page.locator('[aria-label="Facebook"], [role="navigation"]').count().catch(() => 0);
  return nav ? 'connected' : 'unknown';
}

async function fillLogin(page, cfg) {
  log('→ Session tombée : saisie des identifiants.');
  const user = page.locator('#email, input[name="email"]').first();
  const pass = page.locator('#pass, input[name="pass"]').first();
  await user.waitFor({ timeout: 20000 });
  await user.fill(cfg.FB_LOGIN);
  await pass.fill(cfg.FB_PASSWORD);
  await Promise.all([
    page.waitForNavigation({ timeout: 60000, waitUntil: 'domcontentloaded' }).catch(() => {}),
    page.locator('button[name="login"], #loginbutton, button[type="submit"]').first().click(),
  ]);
  await page.waitForTimeout(3000);
}

async function fill2fa(page, cfg) {
  // On évite de saisir un code qui expire dans 2 s.
  if (secondsLeft() < 5) {
    log(`→ Code 2FA sur le point d'expirer, attente de ${secondsLeft() + 1}s…`);
    await page.waitForTimeout((secondsLeft() + 1) * 1000);
  }
  const code = totp(cfg.FB_TOTP_SECRET);
  log(`→ 2FA : code ${code} (valide ${secondsLeft()}s)`);
  const field = page
    .locator('input[name="approvals_code"], input[autocomplete="one-time-code"], input[type="text"]')
    .first();
  await field.waitFor({ timeout: 20000 });
  await field.fill(code);
  await Promise.all([
    page.waitForNavigation({ timeout: 60000, waitUntil: 'domcontentloaded' }).catch(() => {}),
    page
      .locator('button[type="submit"], #checkpointSubmitButton, button:has-text("Continuer"), button:has-text("Continue")')
      .first()
      .click(),
  ]);
  await page.waitForTimeout(4000);

  // Facebook propose souvent « Enregistrer ce navigateur » — l'accepter évite un 2FA
  // à chaque exécution planifiée.
  const trust = page.locator('button:has-text("Enregistrer"), button:has-text("Save"), input[value="Continue"]').first();
  if (await trust.count().catch(() => 0)) {
    await trust.click().catch(() => {});
    await page.waitForTimeout(3000);
  }
}

(async () => {
  const cfg = env.load();
  const session = await browser.open({ headless: HEADLESS, startUrl: START });
  const page = session.context.pages()[0] || (await session.context.newPage());

  if (page.url() === 'about:blank') {
    await page.goto(START, { timeout: 90000, waitUntil: 'domcontentloaded' }).catch(() => {});
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const state = await detectState(page);
    log(`[${attempt}] état=${state} url=${page.url().slice(0, 90)}`);

    if (state === 'connected') {
      log('\n✅ Session Facebook active.');
      console.log(JSON.stringify({ ok: true, state, url: page.url() }));
      if (KEEP) {
        const cdpPort = env.load().CDP_PORT || '9222';
        log(`🔓 Fenêtre gardée ouverte — CDP sur :${cdpPort}. Ctrl+C pour fermer.`);
        session.context.on('close', () => process.exit(0));
        await new Promise(() => {}); // ne se résout jamais : garde le process vivant
      }
      if (HEADLESS) await browser.close(session);
      process.exit(0);
    }
    if (state === 'login') await fillLogin(page, cfg);
    else if (state === '2fa') await fill2fa(page, cfg);
    else if (state === 'checkpoint') {
      log('\n⚠️  CHECKPOINT / CAPTCHA — action manuelle requise dans la fenêtre ouverte.');
      log('   (je ne résous pas les CAPTCHA ; relance ce script une fois passé)');
      console.log(JSON.stringify({ ok: false, state, url: page.url() }));
      process.exit(2);
    } else {
      await page.goto(START, { timeout: 90000, waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(2000);
    }
  }

  log('\n❌ Impossible d’atteindre un état connecté après 6 tentatives.');
  console.log(JSON.stringify({ ok: false, state: 'failed', url: page.url() }));
  process.exit(1);
})().catch((err) => {
  console.error('ERREUR:', err.message.split('\n')[0]);
  process.exit(1);
});

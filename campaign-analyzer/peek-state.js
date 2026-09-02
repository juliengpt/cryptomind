#!/usr/bin/env node
'use strict';
/**
 * Constat visuel de l'état de la campagne : lit le tableau affiché dans Ads Manager
 * et prend une capture. Lecture seule, aucune action.
 *
 * Provisoire : sera remplacé par lib/meta-api.js dès que le token officiel existe.
 *
 * Usage : node peek-state.js [--url <url>]
 */
const path = require('path');
const browser = require('./lib/browser');
const env = require('./lib/env');

const args = process.argv.slice(2);
const URL_ARG = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;

(async () => {
  const cfg = env.load();
  const account = (cfg.META_AD_ACCOUNT_ID || 'act_2975861329420060').replace(/^act_/, '');
  const target =
    URL_ARG ||
    `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${account}&nav_source=no_referrer`;

  const session = await browser.connect();
  if (!session) {
    console.error('Aucune fenêtre pilotée sur CDP. Lance d’abord : node fb-login.js --keep');
    process.exit(1);
  }

  const pages = session.context.pages();
  const page = pages.find((p) => /facebook\.com/.test(p.url())) || pages[0];
  if (!page) {
    console.error('Aucun onglet Facebook ouvert.');
    process.exit(1);
  }

  console.log('→ Navigation vers la vue Annonces…');
  await page.goto(target, { timeout: 120000, waitUntil: 'domcontentloaded' }).catch((e) => {
    console.log(`  (chargement lent : ${e.message.split('\n')[0]})`);
  });

  // Le tableau se peuple en asynchrone bien après domcontentloaded.
  await page.waitForTimeout(15000);

  const shot = path.join(__dirname, 'state', 'adsmanager.png');
  await page.screenshot({ path: shot, fullPage: false }).catch(() => {});
  console.log(`→ Capture : ${shot}`);

  // Texte visible du tableau : suffisant pour lire nom/statut/dépense/résultats.
  const text = await page.evaluate(() => {
    const grid = document.querySelector('[role="grid"], [data-testid*="table"], table');
    const src = grid || document.body;
    return src.innerText.replace(/\n{3,}/g, '\n\n').slice(0, 6000);
  });

  console.log('\n===== TABLEAU ANNONCES (texte visible) =====');
  console.log(text);
  console.log('\n===== URL =====');
  console.log(page.url());
  process.exit(0);
})().catch((err) => {
  console.error('ERREUR:', err.message.split('\n')[0]);
  process.exit(1);
});

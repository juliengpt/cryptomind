#!/usr/bin/env node
'use strict';
/**
 * Teste le parcours de paiement SANS créer de vraie commande.
 *
 * L'appel à api.trade-pilot-ai.com et le webhook CRM sont interceptés : on
 * vérifie que la page envoie les bonnes données, sans générer de lien de
 * paiement réel ni polluer la Google Sheet.
 *
 * Usage : node pay-check.js [fichier|url]
 */
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const arg = process.argv[2] || path.join('..', 'sites', 'trade-pilot', 'index.html');
const url = /^https?:/.test(arg) ? arg : `file://${path.resolve(__dirname, arg).replace(/\\/g, '/')}`;
const ok = (b) => (b ? '✅' : '❌');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));

  let leadSent = null;
  let payBody = null;
  let polled = 0;

  await page.route('**script.google.com/**', (r) => {
    leadSent = r.request().url();
    r.abort();
  });
  // Faux back-end de paiement : on répond comme le vrai, sans rien créer.
  await page.route('**api.trade-pilot-ai.com/api/pay', (r) => {
    payBody = JSON.parse(r.request().postData() || '{}');
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'TEST-123' }) });
  });
  await page.route('**api.trade-pilot-ai.com/api/pay/*', (r) => {
    polled += 1;
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'error', message: 'test — aucune commande créée' }),
    });
  });

  page.on('dialog', (d) => d.dismiss().catch(() => {}));

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // ── Bouton tarifaire, formulaire vide : doit ramener au formulaire ──
  // Sélection par texte : un sélecteur d'attribut contenant des apostrophes se
  // fait mutiler par les couches d'échappement du shell.
  await page.locator('button[onclick^="tpChoose"]').first().click();
  await page.waitForTimeout(1400);
  const planDeclare = await page.locator('#pick').getAttribute('data-plan');
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  console.log(`${ok(planDeclare === 'signal')} offre déclarée par la page : « ${planDeclare} »`);
  console.log(`${ok(['prenom', 'nom', 'email', 'phone'].includes(focused))} bouton tarifaire (formulaire vide) — curseur placé dans le formulaire (${focused || 'aucun'})`);
  console.log(`${ok(payBody === null)} …sans déclencher de paiement prématuré`);

  // ── Parcours complet ──
  await page.fill('#prenom', 'Test');
  await page.fill('#nom', 'Paiement');
  await page.fill('#email', 'test@exemple.fr');
  await page.fill('#phone', '0612345678');
  await page.check('#cgu');
  await page.locator('#signupForm button[type=submit]').click();
  await page.waitForTimeout(6000);

  console.log(`\n${ok(!!leadSent)} lead envoyé au CRM avant le paiement`);
  if (leadSent) {
    const q = new URLSearchParams(leadSent.split('?')[1] || '');
    console.log(`    → ${q.get('firstName')} ${q.get('lastName')} · ${q.get('email')} · ${q.get('phone')}`);
    console.log(`    → ${q.get('experience')}`);
  }
  console.log(`${ok(!!payBody)} appel au back-end de paiement`);
  if (payBody) {
    console.log(`    → plan « ${payBody.plan} » | ${payBody.prenom} ${payBody.nom} | ${payBody.email} | ${payBody.phone}`);
    console.log(`    ${ok(payBody.website === '')} honeypot vide (anti-bot)`);
    console.log(`    ${ok(!JSON.stringify(payBody).match(/prix|amount|montant|249|499/i))} aucun montant envoyé par le client (verrouillé serveur)`);
  }
  console.log(`${ok(polled > 0)} attente du lien de paiement (${polled} interrogation(s))`);

  const overlayGone = (await page.locator('#tp-pay-overlay').count()) === 0;
  console.log(`${ok(overlayGone)} overlay retiré après l'échec simulé`);
  console.log(`\n${ok(jsErrors.length === 0)} erreurs JS : ${jsErrors.length ? jsErrors.join(' | ') : 'aucune'}`);

  await browser.close();
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

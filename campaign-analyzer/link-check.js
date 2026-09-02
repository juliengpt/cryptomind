#!/usr/bin/env node
'use strict';
/**
 * Vérifie que tous les liens et boutons d'une page fonctionnent réellement.
 *
 * Trois familles de défauts, toutes silencieuses en production :
 *   - une ancre #xxx qui ne correspond à aucun élément → le clic ne fait rien
 *   - un lien vers une page qui n'existe plus → 404
 *   - un bouton sans gestionnaire → le clic ne fait rien
 *
 * Usage : node link-check.js https://trade-pilot-ai.com/
 *         node link-check.js ../sites/trade-pilot/index.html
 */
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const arg = process.argv[2] || 'https://trade-pilot-ai.com/';
const target = /^https?:/.test(arg) ? arg : `file://${path.resolve(__dirname, arg).replace(/\\/g, '/')}`;
const isRemote = /^https?:/.test(target);

const ok = (b) => (b ? '✅' : '❌');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.goto(target, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // ── 1. Ancres internes ──────────────────────────────────────────────
  const anchors = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href^="#"]')).map((a) => ({
      href: a.getAttribute('href'),
      text: (a.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30),
      exists: a.getAttribute('href') === '#' || !!document.querySelector(a.getAttribute('href')),
    }))
  );
  console.log('── Ancres internes ──');
  const seenA = new Set();
  for (const a of anchors) {
    const key = a.href + a.text;
    if (seenA.has(key)) continue;
    seenA.add(key);
    console.log(`  ${ok(a.exists)} ${a.href.padEnd(14)} « ${a.text} »`);
  }

  // ── 2. Liens vers d'autres pages ────────────────────────────────────
  const links = await page.evaluate(() =>
    Array.from(new Set(
      Array.from(document.querySelectorAll('a[href]'))
        .map((a) => a.getAttribute('href'))
        .filter((h) => h && !h.startsWith('#') && !h.startsWith('mailto:') && !h.startsWith('tel:'))
    ))
  );
  console.log('\n── Liens sortants ──');
  const base = isRemote ? new URL(target) : null;
  for (const href of links) {
    if (!isRemote) {
      console.log(`  ·  ${href}  (non testé en local)`);
      continue;
    }
    const url = new URL(href, base).toString();
    let status = '???';
    try {
      const res = await page.request.get(url, { timeout: 20000, maxRedirects: 5 });
      status = res.status();
    } catch (e) {
      status = 'ERREUR';
    }
    console.log(`  ${ok(status === 200)} ${String(status).padEnd(7)} ${href}`);
  }

  // ── 3. Boutons : produisent-ils un effet ? ──────────────────────────
  console.log('\n── Boutons ──');

  // FAQ
  const faqCount = await page.locator('.faq-q').count();
  let faqOk = false;
  if (faqCount) {
    await page.locator('.faq-q').first().click();
    await page.waitForTimeout(600);
    faqOk = (await page.locator('.faq-a').first().evaluate((e) => e.getBoundingClientRect().height)) > 20;
    await page.locator('.faq-q').first().click();
    await page.waitForTimeout(400);
  }
  console.log(`  ${ok(faqOk)} accordéon FAQ (${faqCount} question(s)) — ouvre bien la réponse`);

  // Sélecteur de formule dans le formulaire
  await page.locator('#pick label[data-plan="pilote"]').click();
  await page.waitForTimeout(300);
  let sel = await page.locator('#pick label.sel').getAttribute('data-plan');
  console.log(`  ${ok(sel === 'pilote')} vignette « Pilote » — sélectionne la formule`);
  await page.locator('#pick label[data-plan="signal"]').click();
  await page.waitForTimeout(300);
  sel = await page.locator('#pick label.sel').getAttribute('data-plan');
  console.log(`  ${ok(sel === 'signal')} vignette « Signal » — sélectionne la formule`);

  // Boutons de la grille tarifaire
  for (const plan of ['signal', 'pilote']) {
    await page.locator(`[data-choose="${plan}"]`).click();
    await page.waitForTimeout(400);
    const s = await page.locator('#pick label.sel').getAttribute('data-plan');
    console.log(`  ${ok(s === plan)} bouton grille « Choisir ${plan} » — présélectionne la bonne formule`);
  }

  // Validation du formulaire : doit refuser un envoi incomplet
  await page.locator('#signupForm button[type=submit]').click();
  await page.waitForTimeout(500);
  const errShown = (await page.locator('#formMsg').textContent()).trim().length > 0;
  const stillOnForm = await page.locator('#stage-intro').isVisible();
  console.log(`  ${ok(errShown && stillOnForm)} soumission vide — bloquée avec message d'erreur`);

  // Parcours complet, webhook intercepté pour ne pas créer de faux lead
  let beaconSent = false;
  await page.route('**script.google.com/**', (r) => { beaconSent = true; r.abort(); });
  await page.fill('#prenom', 'Test');
  await page.fill('#nom', 'Boutons');
  await page.fill('#email', 'test@exemple.fr');
  await page.fill('#phone', '0612345678');
  await page.check('#cgu');
  await page.locator('#signupForm button[type=submit]').click();
  await page.waitForTimeout(1800);
  const payVisible = await page.locator('#stage-pay').isVisible();
  const amount = payVisible ? (await page.locator('#pay-amount').textContent()).trim() : '';
  console.log(`  ${ok(payVisible)} soumission valide — passe à l'étape paiement (${amount})`);
  console.log(`  ${ok(beaconSent)} lead transmis au CRM (intercepté ici, aucun faux lead créé)`);

  console.log(`\n── Erreurs JS ──\n  ${jsErrors.length ? `❌ ${jsErrors.join(' | ')}` : '✅ aucune'}`);

  const anchorFails = anchors.filter((a) => !a.exists).length;
  console.log(`\nBilan : ${anchorFails ? `❌ ${anchorFails} ancre(s) cassée(s)` : '✅ toutes les ancres résolvent'}`);

  await browser.close();
})().catch((e) => {
  console.error(`ERREUR: ${e.message}`);
  process.exit(1);
});

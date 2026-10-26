#!/usr/bin/env node
'use strict';
/**
 * Met la photo de profil et la bannière d'une Page Facebook.
 *
 * Usage : node fb-page-photos.js "<nom exact de la page>" <profil.png> <banniere.png>
 *
 * Le téléversement passe par l'événement « filechooser » de Playwright : les champs
 * input[type=file] de Facebook sont cachés et plusieurs cohabitent dans la page,
 * viser le bon à la main n'est pas fiable.
 */
const fs = require('fs');
const path = require('path');
const ads = require('./lib/adspower');

const PROFIL = process.env.ADSPOWER_PROFILE || 'k1id9dxg';

async function clicTexte(page, txt, pause = 5000, minX = 0) {
  const b = await page.evaluate(([t, mx]) => {
    const el = [...document.querySelectorAll('div,span,a,[role="button"],[role="menuitem"],li')]
      .filter((e) => e.offsetParent !== null && (e.innerText || '').trim() === t
        && e.getBoundingClientRect().x >= mx)
      .sort((x, y) => x.getBoundingClientRect().height - y.getBoundingClientRect().height)[0];
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, [txt, minX]);
  if (!b) throw new Error(`introuvable : ${txt}`);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(pause);
}

async function clicAria(page, label, pause = 5000) {
  const b = await page.evaluate((l) => {
    const el = [...document.querySelectorAll('[role="button"]')]
      .find((e) => e.offsetParent !== null && e.getAttribute('aria-label') === l);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, label);
  if (!b) throw new Error(`introuvable (aria) : ${label}`);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(pause);
}

async function aller(page, url) {
  for (let i = 1; i <= 3; i++) {
    try { return await page.goto(url, { timeout: 90000, waitUntil: 'domcontentloaded' }); }
    catch { await page.waitForTimeout(4000); }
  }
  throw new Error(`navigation impossible : ${url}`);
}

/** Clique `declencheur` et fournit le fichier au sélecteur qui s'ouvre. */
async function televerser(page, declencheur, fichier) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 25000 }),
    declencheur(),
  ]);
  await chooser.setFiles(fichier);
  await page.waitForTimeout(12000);
}

/** Valide le recadrage, quel que soit le libellé du bouton. */
async function valider(page) {
  for (const libelle of ['Save changes', 'Save', 'Enregistrer']) {
    try { await clicTexte(page, libelle, 10000); return libelle; } catch { /* suivant */ }
  }
  throw new Error('bouton de validation introuvable');
}

(async () => {
  const [nom, imgProfil, imgBanniere] = process.argv.slice(2);
  if (!nom || !imgProfil || !imgBanniere)
    throw new Error('Usage : node fb-page-photos.js "<nom>" <profil.png> <banniere.png>');
  for (const f of [imgProfil, imgBanniere])
    if (!fs.existsSync(f)) throw new Error(`fichier absent : ${f}`);

  const s = await ads.connect(PROFIL);
  const page = await s.context.newPage();
  await page.setViewportSize({ width: 1400, height: 950 });

  // bascule de profil
  await aller(page, 'https://www.facebook.com/');
  await page.waitForTimeout(9000);
  await page.mouse.click(1349, 28);
  await page.waitForTimeout(4000);
  try { await clicTexte(page, nom, 11000, 1000); }
  catch {
    await clicTexte(page, 'See all profiles', 6000, 1000);
    await clicTexte(page, nom, 11000);
  }

  await aller(page, 'https://www.facebook.com/me');
  await page.waitForTimeout(10000);
  const bonnePage = await page.evaluate((n) =>
    [...document.querySelectorAll('h1,h2,span')].some((e) => (e.innerText || '').trim() === n), nom);
  if (!bonnePage) throw new Error(`page « ${nom} » non active — rien modifié`);
  await clicAria(page, 'Use Page', 4000).catch(() => {});

  // bannière
  if (!process.argv.includes('--profil-seul')) {
    await clicAria(page, 'Add cover photo', 6000).catch(() => clicAria(page, 'Edit cover photo', 6000));
    await televerser(page, () => clicTexte(page, 'Upload photo', 3000), path.resolve(imgBanniere));
    console.log(`✓ bannière (${await valider(page)})`);
    await page.waitForTimeout(6000);
  }

  // photo de profil : le menu propose « See » / « Choose profile picture »
  await aller(page, 'https://www.facebook.com/me');
  await page.waitForTimeout(10000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await clicAria(page, 'Profile picture actions', 5000);
  await clicTexte(page, 'Choose profile picture', 5000);
  await televerser(page, () => clicTexte(page, 'Upload photo', 3000), path.resolve(imgProfil));
  console.log(`✓ photo de profil (${await valider(page)})`);

  await page.close();
  await ads.disconnect(s);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.message).split('\n')[0].slice(0, 300)}`);
  process.exit(1);
});

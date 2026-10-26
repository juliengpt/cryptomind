#!/usr/bin/env node
'use strict';
/**
 * Renseigne une Page Facebook (catégorie + bio) depuis un profil AdsPower.
 *
 * Usage :
 *   node fb-page-setup.js "<nom exact de la page>" "<bio>" [catégorie]
 *   (catégorie par défaut : Education)
 *
 * Pièges rencontrés sur l'interface « nouvelles Pages », tous traités ici :
 *  - la fenêtre « Welcome to your new Page! » bloque tous les boutons tant qu'on
 *    n'a pas cliqué « Use Page » ;
 *  - la hauteur de l'en-tête varie d'une page à l'autre : on ne clique donc JAMAIS
 *    sur des coordonnées fixes, on résout la position de l'élément au moment du clic ;
 *  - le panneau des notifications est aussi un [role="dialog"] : prendre le premier
 *    dialogue du DOM donne le mauvais ;
 *  - le champ bio n'a pas de vrai placeholder : on écrit par le setter natif de
 *    HTMLTextAreaElement, sinon React ignore la valeur ;
 *  - /me/ renvoie la page sur laquelle on est BASCULÉ, pas celle qu'on vient d'ouvrir :
 *    d'où la vérification du titre avant toute écriture.
 */
const ads = require('./lib/adspower');

const PROFIL = process.env.ADSPOWER_PROFILE || 'k1id9dxg';

/** Clique au centre de l'élément visible le plus petit dont le texte vaut `txt`. */
async function clicTexte(page, txt, pause = 5000, minX = 0) {
  const b = await page.evaluate(([t, mx]) => {
    const el = [...document.querySelectorAll('div,span,a,[role="button"],li')]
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

/** Le proxy du profil coupe de temps en temps : on retente. */
async function aller(page, url) {
  for (let i = 1; i <= 3; i++) {
    try { return await page.goto(url, { timeout: 90000, waitUntil: 'domcontentloaded' }); }
    catch { await page.waitForTimeout(4000); }
  }
  throw new Error(`navigation impossible : ${url}`);
}

const fermerAccueil = (page) => clicAria(page, 'Use Page', 4000).catch(() => {});

(async () => {
  const [nom, bio, categorie = 'Education'] = process.argv.slice(2);
  if (!nom || !bio) throw new Error('Usage : node fb-page-setup.js "<nom de la page>" "<bio>" [catégorie]');

  const s = await ads.connect(PROFIL);
  const page = await s.context.newPage();
  await page.setViewportSize({ width: 1400, height: 950 });

  // 1. basculer sur la page via le sélecteur de profil (menu en haut à droite)
  await aller(page, 'https://www.facebook.com/');
  await page.waitForTimeout(9000);
  await page.mouse.click(1349, 28);
  await page.waitForTimeout(4000);
  try {
    await clicTexte(page, nom, 11000, 1000); // minX : rester dans le menu, pas les raccourcis de gauche
  } catch {
    await clicTexte(page, 'See all profiles', 6000, 1000);
    await clicTexte(page, nom, 11000);
  }

  // 2. vérifier qu'on écrit bien sur la bonne page
  await aller(page, 'https://www.facebook.com/me/about/');
  await page.waitForTimeout(10000);
  const titre = await page.evaluate(() => document.title);
  if (!titre.includes(nom)) throw new Error(`mauvais profil actif (${titre}) — rien modifié`);
  await fermerAccueil(page);

  // 3. catégorie
  await clicTexte(page, 'Category');
  await clicAria(page, 'Edit categories');
  const champ = await page.evaluate(() => {
    const i = [...document.querySelectorAll('input')].filter((e) => e.offsetParent !== null).pop();
    if (!i) return null;
    const r = i.getBoundingClientRect();
    return { x: r.x + r.width - 20, y: r.y + r.height / 2 };
  });
  if (!champ) throw new Error('champ catégorie introuvable');
  await page.mouse.click(champ.x, champ.y);
  await page.waitForTimeout(1200);
  await page.keyboard.press('Backspace');   // retire la catégorie existante
  await page.waitForTimeout(2500);
  await page.keyboard.type(categorie, { delay: 110 });
  await page.waitForTimeout(6000);
  await page.keyboard.press('ArrowDown');   // 1re suggestion ; « Education » existe aussi dans le menu de gauche
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(4000);
  await clicTexte(page, 'Save', 8000);
  console.log(`✓ catégorie : ${categorie}`);

  // 4. bio
  await aller(page, 'https://www.facebook.com/me/about/');
  await page.waitForTimeout(9000);
  await fermerAccueil(page);
  await clicTexte(page, 'Intro');
  await clicTexte(page, 'About you');
  const ok = await page.evaluate((txt) => {
    const ta = [...document.querySelectorAll('textarea')].filter((e) => e.offsetParent !== null)[0];
    if (!ta) return false;
    ta.focus();
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(ta, txt);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }, bio);
  if (!ok) throw new Error('champ bio introuvable');
  await page.waitForTimeout(2500);
  await clicTexte(page, 'Save', 8000);
  console.log('✓ bio');

  await page.close();
  await ads.disconnect(s);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.message).split('\n')[0].slice(0, 300)}`);
  process.exit(1);
});

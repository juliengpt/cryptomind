#!/usr/bin/env node
'use strict';
/**
 * Publie une publication texte sur une Page Facebook, depuis le profil AdsPower.
 *
 * Usage : node fb-post.js "<nom exact de la page>" "<texte>"
 *
 * Mêmes pièges que fb-page-setup.js (fenêtre d'accueil, positions variables,
 * vérification du profil actif avant d'écrire). Deux points propres au composeur :
 *  - la zone de saisie est un contenteditable : on passe par insertText, sinon
 *    les accents sautent ;
 *  - le bouton final s'appelle « Post », parfois précédé d'un « Next ».
 *
 * Le sélecteur « AI label » du composeur reste sur off : ces publications sont du
 * texte écrit à la main. Une publication contenant une image générée par IA doit,
 * elle, être étiquetée.
 */
const ads = require('./lib/adspower');

const PROFIL = process.env.ADSPOWER_PROFILE || 'k1id9dxg';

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

async function aller(page, url) {
  for (let i = 1; i <= 3; i++) {
    try { return await page.goto(url, { timeout: 90000, waitUntil: 'domcontentloaded' }); }
    catch { await page.waitForTimeout(4000); }
  }
  throw new Error(`navigation impossible : ${url}`);
}

(async () => {
  const [nom, texte] = process.argv.slice(2);
  if (!nom || !texte) throw new Error('Usage : node fb-post.js "<nom de la page>" "<texte>"');

  const s = await ads.connect(PROFIL);
  const page = await s.context.newPage();
  await page.setViewportSize({ width: 1400, height: 950 });

  // 1. basculer sur la page
  await aller(page, 'https://www.facebook.com/');
  await page.waitForTimeout(9000);
  const actuel = await page.evaluate(() =>
    (document.querySelector('[aria-label="Manage Page"], h1')?.innerText || '').trim());
  if (actuel !== nom) {
    await page.mouse.click(1349, 28);
    await page.waitForTimeout(4000);
    try { await clicTexte(page, nom, 11000, 1000); }
    catch {
      await clicTexte(page, 'See all profiles', 6000, 1000);
      await clicTexte(page, nom, 11000);
    }
  }

  // 2. vérifier le profil actif AVANT de publier quoi que ce soit
  await aller(page, 'https://www.facebook.com/me');
  await page.waitForTimeout(10000);
  const bonnePage = await page.evaluate((n) =>
    [...document.querySelectorAll('h1,h2,span')].some((e) => (e.innerText || '').trim() === n), nom);
  if (!bonnePage) throw new Error(`page « ${nom} » non active — rien publié`);

  // 3. composer
  try { await clicTexte(page, "What's on your mind?", 7000); }
  catch { await clicTexte(page, 'Share a thought...', 7000); }

  const zone = await page.evaluate(() => {
    const e = [...document.querySelectorAll('[contenteditable="true"]')].filter((x) => x.offsetParent !== null)[0];
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 20 };
  });
  if (!zone) throw new Error('zone de saisie introuvable');
  await page.mouse.click(zone.x, zone.y);
  await page.waitForTimeout(1500);
  await page.keyboard.insertText(texte);   // insertText : les accents passent
  await page.waitForTimeout(3000);

  // 4. publier
  try { await clicTexte(page, 'Post', 9000); }
  catch {
    await clicTexte(page, 'Next', 5000);
    await clicTexte(page, 'Post', 9000);
  }
  console.log(`✓ publié sur ${nom}`);

  await page.close();
  await ads.disconnect(s);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.message).split('\n')[0].slice(0, 300)}`);
  process.exit(1);
});

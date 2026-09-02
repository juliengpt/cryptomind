#!/usr/bin/env node
'use strict';
/**
 * Pilote générique de la fenêtre déjà ouverte (CDP) : clique, remplit, capture.
 * Sert aux parcours UI ponctuels (création d'app Meta) où l'API n'existe pas encore.
 *
 * Usage :
 *   node drive.js shot                      capture + texte visible
 *   node drive.js click "Create App"        clique le premier élément portant ce texte
 *   node drive.js fill "#name" "Ma valeur"  remplit un sélecteur
 *   node drive.js goto "https://…"          navigue
 *   node drive.js press Enter               touche clavier
 *
 * Enchaînable : node drive.js click "Suivant" shot
 */
const path = require('path');
const browser = require('./lib/browser');

const SHOT = path.join(__dirname, 'state', 'drive.png');

async function getPage() {
  const session = await browser.connect();
  if (!session) {
    console.error('Aucune fenêtre pilotée. Lance : node fb-login.js --keep');
    process.exit(1);
  }
  const pages = session.context.pages();
  const page = pages.find((p) => /facebook\.com/.test(p.url())) || pages[0];
  if (!page) {
    console.error('Aucun onglet exploitable.');
    process.exit(1);
  }
  return page;
}

async function shot(page, label = '') {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: SHOT }).catch(() => {});
  const text = await page.evaluate(() =>
    document.body.innerText.replace(/\n{3,}/g, '\n\n').slice(0, 5000)
  );
  console.log(`\n===== ÉCRAN ${label} =====`);
  console.log(text);
  console.log(`\nURL: ${page.url()}`);
  console.log(`Capture: ${SHOT}`);
}

/** Clique par texte visible, en essayant plusieurs stratégies avant d'abandonner. */
async function clickText(page, needle) {
  const strategies = [
    () => page.getByRole('button', { name: needle, exact: false }).first(),
    () => page.getByRole('link', { name: needle, exact: false }).first(),
    () => page.locator(`[aria-label="${needle}"]`).first(),
    () => page.locator(`text="${needle}"`).first(),
    () => page.locator(`:text("${needle}")`).first(),
  ];
  for (const make of strategies) {
    try {
      const el = make();
      if (await el.count()) {
        await el.scrollIntoViewIfNeeded().catch(() => {});
        await el.click({ timeout: 8000 });
        console.log(`✓ cliqué : « ${needle} »`);
        await page.waitForTimeout(3000);
        return true;
      }
    } catch {
      /* stratégie suivante */
    }
  }
  console.log(`✗ introuvable : « ${needle} »`);
  return false;
}

(async () => {
  const page = await getPage();
  const argv = process.argv.slice(2);

  for (let i = 0; i < argv.length; i++) {
    const cmd = argv[i];
    if (cmd === 'shot') {
      await shot(page, argv[i + 1] && !isCmd(argv[i + 1]) ? argv[++i] : '');
    } else if (cmd === 'click') {
      await clickText(page, argv[++i]);
    } else if (cmd === 'fill') {
      const sel = argv[++i];
      const val = argv[++i];
      await page.locator(sel).first().fill(val);
      console.log(`✓ rempli ${sel}`);
      await page.waitForTimeout(1000);
    } else if (cmd === 'fillenv') {
      // Remplit depuis .env : évite de faire transiter un secret en ligne de commande.
      const sel = argv[++i];
      const key = argv[++i];
      const val = require('./lib/env').required(key);
      await page.locator(sel).first().fill(val);
      console.log(`✓ rempli ${sel} depuis ${key} (valeur masquée)`);
      await page.waitForTimeout(1000);
    } else if (cmd === 'goto') {
      const url = argv[++i];
      await page.goto(url, { timeout: 120000, waitUntil: 'domcontentloaded' }).catch((e) =>
        console.log(`  (lent : ${e.message.split('\n')[0]})`)
      );
      await page.waitForTimeout(5000);
      console.log(`✓ navigué : ${url}`);
    } else if (cmd === 'press') {
      await page.keyboard.press(argv[++i]);
      await page.waitForTimeout(2000);
    } else if (cmd === 'wait') {
      await page.waitForTimeout(Number(argv[++i]) || 3000);
    } else {
      console.log(`commande inconnue : ${cmd}`);
    }
  }
  process.exit(0);
})().catch((err) => {
  console.error('ERREUR:', err.message.split('\n')[0]);
  process.exit(1);
});

function isCmd(s) {
  return ['shot', 'click', 'fill', 'fillenv', 'goto', 'press', 'wait'].includes(s);
}

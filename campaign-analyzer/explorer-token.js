#!/usr/bin/env node
'use strict';
/**
 * Automatise l'étape de consentement OAuth dans le Graph API Explorer :
 * coche les permissions, génère le token, valide la fenêtre de consentement.
 *
 * Le token généré est écrit DIRECTEMENT dans .env par le script. Il n'est jamais
 * affiché ni retourné : seule une confirmation masquée sort sur la console. C'est
 * volontaire — un secret n'a pas à transiter par un log ou un historique de conversation.
 *
 * Usage : node explorer-token.js
 */
const env = require('./lib/env');
const browser = require('./lib/browser');

const REQUIRED = ['ads_read', 'ads_management', 'leads_retrieval', 'pages_show_list', 'pages_read_engagement'];
const OPTIONAL = ['pages_manage_ads', 'business_management'];

const log = (...m) => console.log(...m);

async function addPermission(page, name) {
  const box = page.locator('input[placeholder="Add a Permission"]').first();
  if (!(await box.count())) return { name, ok: false, why: 'champ introuvable' };

  await box.click();
  await box.fill('');
  await box.type(name, { delay: 40 });
  await page.waitForTimeout(1200);

  // L'option proposée porte exactement le nom de la permission.
  const option = page.locator(`[role="option"]:has-text("${name}"), li:has-text("${name}")`).first();
  if (await option.count()) {
    await option.click().catch(() => {});
    await page.waitForTimeout(800);
    return { name, ok: true };
  }

  // Repli : validation au clavier.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  const present = await page.locator(`text=${name}`).count();
  return { name, ok: present > 0, why: present ? '' : 'option non proposée' };
}

/**
 * Clique à travers la fenêtre de consentement Facebook.
 *
 * Le parcours enchaîne plusieurs écrans selon l'état du compte : bascule de compte
 * (« Switching accounts »), choix de la Page, confirmation des permissions. Les boutons
 * sont tantôt des <button>, tantôt des <input type="submit"> — d'où les deux familles
 * de sélecteurs.
 */
async function handleConsent(popup) {
  const labels = [
    'Continuer en tant que',
    'Continue as',
    'Continuer',
    'Continue',
    'OK',
    'Autoriser',
    'Allow',
    'Terminé',
    'Done',
    'Enregistrer',
    'Save',
    // Écran de confirmation final : le consentement est déjà accordé à ce stade,
    // ce bouton ne fait que refermer la fenêtre pour rendre la main à l'Explorer.
    'Got it',
    "J'ai compris",
  ];
  for (let step = 0; step < 8; step++) {
    if (popup.isClosed()) return true;
    // Le clic précédent a pu fermer la fenêtre entre-temps : l'attente doit tolérer
    // que la cible ait disparu, c'est le cas nominal du dernier écran.
    try {
      await popup.waitForTimeout(2500);
    } catch {
      return true;
    }
    if (popup.isClosed()) return true;
    let clicked = false;
    for (const label of labels) {
      const candidates = [
        `input[type="submit"][value="${label}"]`,
        `button:has-text("${label}")`,
        `[role="button"]:has-text("${label}")`,
        `a[role="button"]:has-text("${label}")`,
      ];
      for (const sel of candidates) {
        const btn = popup.locator(sel).first();
        if (await btn.count().catch(() => 0)) {
          await btn.click({ timeout: 5000 }).catch(() => {});
          log(`    consentement : « ${label} »`);
          clicked = true;
          break;
        }
      }
      if (clicked) break;
    }
    if (!clicked && step > 1) break;
  }
  return popup.isClosed();
}

/**
 * Récupère le token dans le champ de l'Explorer et l'écrit dans .env.
 * La valeur n'est jamais affichée : un secret n'a pas à finir dans un log.
 */
async function finish(page) {
  const field = page.locator('input[placeholder="Access Token"]').first();
  const token = ((await field.inputValue().catch(() => '')) || '').trim();

  if (!token || token.length < 50) {
    throw new Error(
      `Aucun token exploitable dans le champ (${token.length} caractères).\n` +
        '  Le consentement n’a probablement pas abouti — regarde la fenêtre.'
    );
  }

  env.update({ META_SHORT_TOKEN: token });
  log(`\n✅ Token court écrit dans .env (${token.length} caractères, se termine par …${token.slice(-4)}).`);
  log('   Sa valeur n’a été ni affichée ni journalisée.');
  log('\n→ Enchaîne avec : node setup-token.js --from-env');
  process.exit(0);
}

(async () => {
  const session = await browser.connect();
  if (!session) throw new Error('Aucune fenêtre pilotée. Lance : node fb-login.js --keep');

  let page = session.context.pages().find((p) => /tools\/explorer/.test(p.url()));
  if (!page) {
    page = session.context.pages()[0] || (await session.context.newPage());
    await page.goto('https://developers.facebook.com/tools/explorer/', {
      timeout: 120000,
      waitUntil: 'domcontentloaded',
    });
    await page.waitForTimeout(6000);
  }
  await page.bringToFront();

  // --resume : une fenêtre de consentement est déjà ouverte (bascule de compte,
  // écran intermédiaire). On reprend là où on s'était arrêté sans re-cocher.
  if (process.argv.includes('--resume')) {
    const others = session.context.pages().filter((p) => p !== page && !p.isClosed());
    const popup = others.find((p) =>
      /facebook\.com\/(forced_account_switch|v\d+\.\d+\/dialog|dialog|privacy\/consent)/.test(p.url())
    );
    if (popup) {
      log('→ Reprise du consentement en cours…');
      await popup.bringToFront();
      await handleConsent(popup);
      await page.bringToFront();
      await page.waitForTimeout(5000);
    } else {
      log('→ Aucune fenêtre de consentement à reprendre.');
    }
    return finish(page);
  }

  log('→ Ajout des permissions…');
  const results = [];
  for (const perm of [...REQUIRED, ...OPTIONAL]) {
    const r = await addPermission(page, perm);
    const required = REQUIRED.includes(perm);
    log(`  ${r.ok ? '✓' : required ? '✗' : '·'} ${perm}${r.why ? ` (${r.why})` : ''}`);
    results.push({ ...r, required });
  }

  const missingRequired = results.filter((r) => r.required && !r.ok).map((r) => r.name);
  if (missingRequired.length) {
    throw new Error(
      `Permissions indispensables non ajoutées : ${missingRequired.join(', ')}.\n` +
        "  Le cas d'usage Marketing API de l'app n'est peut-être pas actif."
    );
  }

  log('\n→ Génération du token (une fenêtre de consentement va s’ouvrir)…');
  const popupPromise = session.context.waitForEvent('page', { timeout: 30000 }).catch(() => null);
  await page.locator('button:has-text("Generate Access Token")').first().click();

  const popup = await popupPromise;
  if (popup) {
    log('  fenêtre de consentement détectée');
    await handleConsent(popup);
  } else {
    log('  (pas de fenêtre séparée — consentement probablement en ligne)');
    await handleConsent(page);
  }

  await page.bringToFront();
  await page.waitForTimeout(5000);

  return finish(page);
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

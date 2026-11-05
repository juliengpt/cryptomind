#!/usr/bin/env node
'use strict';
/**
 * Veille sur la diffusion du compte publicitaire Capital Nexus.
 *
 * Alerte sur Telegram quand Meta coupe la diffusion pour un paiement refusé —
 * c'est arrivé le 04/11/2026 et quatre heures de diffusion ont été perdues sans
 * que personne ne le voie.
 *
 * L'API Marketing n'est PAS utilisable ici : le jeton du dépôt vise l'ancien
 * compte Crypto-Mind, bloqué, et l'application elle-même est restreinte par Meta.
 * On lit donc Ads Manager dans le navigateur AdsPower.
 *
 * Deux filets :
 *   - la coupure DÉCLARÉE par Meta (bandeau de restriction, erreur de paiement) ;
 *   - l'arrêt SILENCIEUX, quand la dépense cesse de progresser sans aucun message.
 *     C'est ce qui est arrivé dans la nuit du 4 au 5/11 : onze heures sans une
 *     impression, trois campagnes affichées « Active », aucune alerte de Meta.
 *
 * N'alerte qu'au CHANGEMENT d'état : une coupure qui dure ne renvoie pas un
 * message toutes les quinze minutes. Le retour à la normale est signalé aussi.
 *
 * Usage : node veille-paiement.js [--test]
 */
const fs = require('fs');
const path = require('path');
const ads = require('./lib/adspower');
const tg = require('./lib/telegram');

const PROFIL = process.env.ADSPOWER_PROFILE || 'k1id9dxg';
const COMPTE = '1213269786328068';
const ETAT = path.join(__dirname, 'state', 'veille-paiement.json');
const VUE = `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${COMPTE}&date=2026-11-05_2026-11-05%2Ctoday`;

/**
 * Au-delà de ce délai sans un centime de plus, la diffusion est considérée à
 * l'arrêt. Uniquement en journée : la nuit, une dépense qui stagne est normale,
 * et réveiller quelqu'un pour ça userait la confiance dans l'alerte.
 */
const ARRET_HEURES = 3;
const JOURNEE = { debut: 6, fin: 23 };   // heures, fuseau de Paris

/** Les formulations par lesquelles Meta annonce une coupure pour paiement. */
const SIGNES = [
  'Ad account restricted',
  "couldn't process your last payment",
  'Payment error',
  'Your ads are not delivering',
];

const lireEtat = () => {
  try { return JSON.parse(fs.readFileSync(ETAT, 'utf8')); }
  catch { return { etat: 'inconnu', echecs: 0, depuis: null }; }
};
const ecrireEtat = (o) => {
  fs.mkdirSync(path.dirname(ETAT), { recursive: true });
  fs.writeFileSync(ETAT, JSON.stringify(o, null, 1));
};

async function inspecter() {
  const session = await ads.connect(PROFIL);
  // Onglet dédié, ouvert puis refermé : la veille ne doit pas détourner un
  // onglet en cours d'utilisation.
  const page = await session.context.newPage();
  try {
    await page.goto(VUE, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(22000);
    // La colonne « Amount spent » est hors champ : la grille defile horizontalement.
    await page.evaluate(() => {
      const sc = [...document.querySelectorAll('div')]
        .find((d) => d.scrollWidth > d.clientWidth + 200 && d.clientWidth > 600);
      if (sc) sc.scrollLeft = sc.scrollWidth;
    });
    await page.waitForTimeout(4000);
    const vu = await page.evaluate(() => document.body.innerText);
    const capture = path.join(__dirname, 'state', 'veille-derniere.png');
    await page.screenshot({ path: capture, timeout: 20000 }).catch(() => {});

    const touches = SIGNES.filter((s) => vu.includes(s));
    // Montant dû, quand Meta l'affiche.
    const du = (vu.match(/Outstanding balance[^$]*\$([\d.,]+)/) || [])[1] || null;

    // Dépense du jour. On ne lit PLUS un motif de texte (« $400 / Daily / $6.03 ») :
    // ce motif dépendait de l'ordre des colonnes et a cessé de correspondre le
    // 05/11/2026, dès l'ajout des colonnes CPM et CTR à la vue du compte — la
    // veille a alors lu 0,00 $ pendant une heure sans rien signaler.
    // On repère désormais la colonne « Amount spent » par sa position, ce qui
    // résiste à n'importe quel jeu de colonnes. Le viewport virtuel très large
    // évite de faire défiler la grille, dont le corps ne suit pas ses en-têtes.
    const ecran = await page.context().newCDPSession(page);
    await ecran.send('Emulation.setDeviceMetricsOverride', {
      width: 3400, height: 1200, deviceScaleFactor: 1, mobile: false,
    });
    await page.waitForTimeout(6000);
    const depense = await page.evaluate(() => {
      const col = [...document.querySelectorAll('[role="columnheader"]')]
        .map((c) => {
          const r = c.getBoundingClientRect();
          return { t: (c.innerText || '').replace(/\n+/g, ' ').trim(), x: r.left + r.width / 2, w: r.width };
        })
        .filter((h) => h.w > 0)
        .find((h) => h.t.indexOf('Amount spent') === 0);
      if (!col) return null;
      // Une seule valeur par ligne : on indexe par bande horizontale.
      const parLigne = new Map();
      for (const e of document.querySelectorAll('div,span')) {
        if (e.childElementCount !== 0) continue;
        const t = (e.textContent || '').trim();
        if (!/^\$[\d.,]+$/.test(t)) continue;
        const r = e.getBoundingClientRect();
        if (r.top < 300) continue;
        if (Math.abs(r.left + r.width / 2 - col.x) > col.w / 2 + 12) continue;
        parLigne.set(Math.round(r.top / 20), Number(t.slice(1).replace(/,/g, '')) || 0);
      }
      let total = 0;
      for (const v of parLigne.values()) total += v;
      return total;
    });
    await ecran.send('Emulation.clearDeviceMetricsOverride').catch(() => {});

    // depense === null : colonne introuvable. On ne la fait surtout pas passer
    // pour une dépense nulle, sinon la veille crierait à l'arrêt silencieux.
    return { coupe: touches.length > 0, touches, du, depense, capture };
  } finally {
    await page.close().catch(() => {});
    await ads.disconnect(session);
  }
}

(async () => {
  const test = process.argv.includes('--test');
  const avant = lireEtat();
  const horodatage = new Date().toISOString();

  let vu;
  try {
    vu = await inspecter();
  } catch (e) {
    // Un navigateur injoignable n'est pas une coupure de paiement : on ne crie
    // pas au loup. Mais au bout de quatre échecs d'affilée (une heure), la
    // veille est aveugle et il faut le dire une fois.
    const echecs = (avant.echecs || 0) + 1;
    ecrireEtat({ ...avant, echecs, dernier: horodatage });
    console.log(`inspection impossible (${echecs}e fois) : ${e.message}`);
    if (echecs === 4) {
      await tg.envoyerTexte(
        '⚠️ <b>Veille aveugle</b>\n\n' +
        "Je n'arrive plus à lire Ads Manager depuis une heure — AdsPower est peut-être fermé.\n" +
        'La surveillance du paiement ne fonctionne plus tant que ce n\'est pas rétabli.'
      ).catch((e2) => console.log(`Telegram : ${e2.message}`));
    }
    return;
  }

  const etat = vu.coupe ? 'coupe' : 'ok';
  const lisible = typeof vu.depense === 'number';
  console.log(`[${horodatage}] etat=${etat} | depense=${lisible ? vu.depense.toFixed(2) + '$' : 'illisible'}`
    + (vu.touches.length ? ' | ' + vu.touches.join(' / ') : ''));

  // --- second filet : l'arret silencieux -------------------------------------
  // La depense du jour repart a zero au changement de journee Meta (fuseau du
  // compte, Asia/Istanbul) : une baisse n'est donc pas un arret, c'est un
  // nouveau jour.
  // Depense illisible : on gele le compteur plutot que de supposer l'arret.
  const nouveauJour = lisible && vu.depense < (avant.depense || 0) - 0.01;
  const aProgresse = lisible && vu.depense > (avant.depense || 0) + 0.01;
  const bougeDepuis = !lisible
    ? (avant.bougeDepuis || horodatage)
    : ((aProgresse || nouveauJour || avant.bougeDepuis == null) ? horodatage : avant.bougeDepuis);

  const heureParis = Number(new Intl.DateTimeFormat('fr-FR',
    { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(new Date()));
  const enJournee = heureParis >= JOURNEE.debut && heureParis < JOURNEE.fin;
  const stagnationH = (Date.now() - new Date(bougeDepuis).getTime()) / 3600000;
  const aPlat = lisible && enJournee && !vu.coupe && stagnationH >= ARRET_HEURES;

  if (aPlat && !avant.aPlat) {
    const corps =
      "\u{1F7E0} <b>Diffusion a l'arret, sans message de Meta</b>" + "\n\n" +
      `Aucune depense depuis <b>${stagnationH.toFixed(1)} h</b> alors que les campagnes ` +
      "sont affichees Active." + "\n\n" +
      "Ce n'est pas un refus de paiement : Meta n'annonce rien. A verifier dans Ads Manager.";
    await tg.envoyerPhoto(vu.capture, corps).catch(async (e) => {
      console.log(`photo impossible (${e.message}), envoi en texte`);
      await tg.envoyerTexte(corps);
    });
    console.log('ALERTE arret silencieux envoyee');
  } else if (!aPlat && avant.aPlat && aProgresse) {
    await tg.envoyerTexte("\u{1F7E2} <b>La diffusion est repartie</b>" + "\n\n" + "La depense progresse de nouveau.")
      .catch((e) => console.log(`Telegram : ${e.message}`));
    console.log('reprise signalee');
  }

  if (test) {
    await tg.envoyerTexte(`🔎 <b>Test de la veille</b>\n\nÉtat lu : <b>${etat}</b>\nProchain contrôle dans 15 minutes.`);
    console.log('message de test envoye');
  }

  if (etat !== avant.etat && avant.etat !== 'inconnu') {
    if (etat === 'coupe') {
      const montant = vu.du ? `\nSolde dû : <b>${vu.du} $</b>` : '';
      await tg.envoyerPhoto(
        vu.capture,
        '🔴 <b>Diffusion coupée — paiement refusé</b>\n\n' +
        `Meta a restreint le compte publicitaire.${montant}\n\n` +
        'Les trois campagnes sont à l\'arrêt. Ouvrez Ads Manager et cliquez sur ' +
        '<b>Pay now</b> en haut de l\'écran.\n\n' +
        '<i>Je ne règle pas les paiements moi-même.</i>'
      ).catch(async (e) => {
        console.log(`photo impossible (${e.message}), envoi en texte`);
        await tg.envoyerTexte('🔴 <b>Diffusion coupée — paiement refusé</b>\n\nOuvrez Ads Manager et cliquez sur <b>Pay now</b>.');
      });
      console.log('ALERTE envoyee');
    } else {
      const duree = avant.depuis
        ? Math.round((Date.now() - new Date(avant.depuis).getTime()) / 60000)
        : null;
      await tg.envoyerTexte(
        '🟢 <b>Diffusion rétablie</b>\n\n' +
        (duree !== null ? `Coupure d'environ ${duree} minutes.` : 'Le compte diffuse de nouveau.')
      ).catch((e) => console.log(`Telegram : ${e.message}`));
      console.log('retour a la normale signale');
    }
  }

  ecrireEtat({
    etat,
    echecs: 0,
    depuis: etat !== avant.etat ? horodatage : avant.depuis || horodatage,
    dernier: horodatage,
    depense: lisible ? vu.depense : avant.depense,
    bougeDepuis,
    aPlat,
  });
})().catch((e) => {
  console.error(`ERREUR: ${String(e.stack || e.message).split('\n').slice(0, 3).join('\n')}`);
  process.exit(1);
});

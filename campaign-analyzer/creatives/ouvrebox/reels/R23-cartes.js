'use strict';
/**
 * Cartes typographiques 1080 x 1920 des reels R2 et R3.
 *
 * Meme identite et memes zones sures que R1 : le surtitre descend sous 270px,
 * le contenu reste au-dessus de 1440px, parce que l'interface de Reels mange
 * ~15 % en haut et ~25 % en bas.
 *
 * R2 « Ce que le dropshipping n'est pas »  — trois negations barrees.
 * R3 « Trois erreurs qui tuent une boutique » — liste numerotee.
 */
const { chromium } = require('C:/Users/v2cloud/Documents/Landing-page/node_modules/playwright');
const BASE = 'C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/reels';

const MARQUE = `<svg class="marque" width="118" height="118" viewBox="0 0 320 320">
  <circle cx="252" cy="44" r="24" fill="#FF7755"/>
  <polygon points="160,40 300,110 160,180 20,110" fill="#1A8917"/>
  <polygon points="20,110 160,180 160,300 20,230" fill="#0F6A0E"/>
  <polygon points="300,110 160,180 160,300 300,230" fill="#38A832"/>
</svg>`;

const STYLE = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden}
.toile{position:relative;width:1080px;height:1920px;background:#F7F5F0;
  font-family:'Inter',system-ui,sans-serif;padding:270px 90px 0;
  display:flex;flex-direction:column}
.surtitre{font-size:26px;font-weight:700;letter-spacing:3.8px;text-transform:uppercase;
  color:#1A8917;display:flex;align-items:center;gap:18px}
.surtitre::before{content:"";width:46px;height:3px;background:#1A8917;display:block;flex:none}
.centre{margin:auto 0;padding-bottom:120px}

.geant{font-size:230px;font-weight:700;letter-spacing:-11px;line-height:.94;color:#0E0E10}
.geant em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-5px}
.phrase{font-size:84px;font-weight:700;letter-spacing:-3px;line-height:1.1;color:#0E0E10}
.phrase em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-1.5px}
.note{font-size:36px;font-weight:500;color:#5F6770;line-height:1.4;margin-top:40px}

/* R2 : les negations barrees. Le trait corail porte le sens, il doit etre epais. */
.nies{display:flex;flex-direction:column;gap:34px}
.nies span{font-size:124px;font-weight:700;letter-spacing:-5px;line-height:1;color:#0E0E10;
  text-decoration:line-through;text-decoration-color:#FF7755;text-decoration-thickness:12px}
.nies span.pale{opacity:.2;text-decoration-color:#C9C3B6}

/* R3 : la liste numerotee */
.erreur{display:flex;align-items:flex-start;gap:34px}
.num{flex:none;width:96px;height:96px;border-radius:50%;background:#FF7755;color:#fff;
  font-size:46px;font-weight:700;display:flex;align-items:center;justify-content:center}
.erreur .txt{font-size:70px;font-weight:700;letter-spacing:-2.4px;line-height:1.12;
  color:#0E0E10;padding-top:6px}

.pied{position:absolute;left:90px;bottom:120px;font-size:34px;font-weight:600;
  color:#0F6A0E;letter-spacing:.5px}
.marque{position:absolute;right:86px;bottom:106px}
`;

// Les trois negations, revelees une par une : les suivantes restent en gris pale
// pour qu'on sente qu'il en reste.
function nies(actif) {
  const mots = ['Passif.', 'Gratuit.', 'Immédiat.'];
  return `<div class="nies">${mots
    .map((m, i) => `<span class="${i <= actif ? '' : 'pale'}">${m}</span>`)
    .join('')}</div>`;
}

const R2 = [
  {
    f: '01-trois-choses',
    sur: 'Avant de vous lancer',
    centre: `<p class="phrase">Trois choses qu'on<br><em>ne vous dira pas.</em></p>`,
  },
  {
    f: '02-trois-heures',
    sur: 'Dans une publicité',
    centre: `<div class="geant">3 h <em>du matin</em></div>
      <p class="note">L'heure où passent celles qui promettent.</p>`,
  },
  { f: '03-pas-passif', sur: "Ce n'est pas", centre: nies(0) },
  {
    f: '04-arbitrages',
    sur: 'Une boutique qui tourne',
    centre: `<p class="phrase">Des arbitrages<br><em>constants.</em></p>
      <p class="note">Sur les produits, et sur la publicité. Toutes les semaines.</p>`,
  },
  { f: '05-pas-gratuit', sur: "Ce n'est pas", centre: nies(1) },
  {
    f: '06-budget',
    sur: 'Avant la première vente',
    centre: `<p class="phrase">Il faut un budget<br><em>publicitaire.</em></p>
      <p class="note">Et il se consomme qu'il y ait des ventes ou non.</p>`,
  },
  { f: '07-pas-immediat', sur: "Ce n'est pas", centre: nies(2) },
  {
    f: '08-eliminer',
    sur: 'Les premières semaines',
    centre: `<p class="phrase">Trouver ce qui marche,<br><em>c'est éliminer le reste.</em></p>`,
  },
  {
    f: '09-on-vend-ca',
    sur: '',
    centre: `<p class="phrase">On vend ce service.<br><em>C'est pour ça qu'on le dit.</em></p>`,
  },
  {
    f: '10-signature',
    sur: '',
    centre: `<p class="phrase">Des mécaniques.<br><em>Pas des promesses.</em></p>`,
  },
];

const R3 = [
  {
    f: '01-trois-erreurs',
    sur: 'Ce qui coule un dossier',
    centre: `<p class="phrase">Trois erreurs qui<br><em>tuent une boutique.</em></p>`,
  },
  {
    f: '02-erreur-1',
    sur: 'Première',
    centre: `<div class="erreur"><div class="num">1</div>
      <div class="txt">Lancer sans budget publicitaire</div></div>`,
  },
  {
    f: '03-desert',
    sur: 'Sans trafic',
    centre: `<p class="phrase">Une vitrine<br><em>dans un désert.</em></p>`,
  },
  {
    f: '04-erreur-2',
    sur: 'Deuxième',
    centre: `<div class="erreur"><div class="num">2</div>
      <div class="txt">Changer de produit toutes les semaines</div></div>`,
  },
  {
    f: '05-test-interrompu',
    sur: 'Un test coupé',
    centre: `<p class="phrase">On n'apprend rien<br><em>d'un test qu'on interrompt.</em></p>`,
  },
  {
    f: '06-erreur-3',
    sur: 'Troisième',
    centre: `<div class="erreur"><div class="num">3</div>
      <div class="txt">Négliger la comptabilité</div></div>`,
  },
  {
    f: '07-radiee',
    sur: 'Companies House',
    centre: `<div class="geant" style="color:#FF7755">Radiée.</div>
      <p class="note">Une Limited qui ne dépose pas ses comptes disparaît du registre.</p>`,
  },
  {
    f: '08-signature',
    sur: '',
    centre: `<p class="phrase">C'est ennuyeux.<br><em>C'est ce qui coule les dossiers.</em></p>`,
  },
];

(async () => {
  const fs = require('fs');
  const nav = await chromium.launch();
  const page = await nav.newPage({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
  });

  for (const [nom, jeu] of [['cartes-r2', R2], ['cartes-r3', R3]]) {
    const sortie = `${BASE}/${nom}`;
    fs.mkdirSync(sortie, { recursive: true });
    console.log(`\n== ${nom} ==`);

    for (const c of jeu) {
      const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet"/>
<style>${STYLE}</style></head><body>
<div class="toile">
  ${c.sur ? `<div class="surtitre">${c.sur}</div>` : ''}
  <div class="centre">${c.centre}</div>
  <div class="pied">ouvrebox.com</div>
  ${MARQUE}
</div></body></html>`;

      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);

      const trop = await page.evaluate(() => document.body.scrollHeight - 1920);
      if (trop > 0) console.log(`  ! ${c.f} deborde de ${trop}px`);

      await page.screenshot({ path: `${sortie}/${c.f}.png` });
      console.log(`  ${c.f}.png`);
    }
  }

  await nav.close();
})();

'use strict';
/**
 * Cartes typographiques 1080 x 1920 du reel R1 « Ou part l'argent d'une vente ».
 *
 * Pourquoi en local et pas en IA : les modeles d'image massacrent encore le
 * francais accentue, et on a deja l'identite exacte du site. La machine genere
 * les plans photo, le texte reste sous controle.
 *
 * La barre de repartition se remplit segment par segment d'une carte a l'autre :
 * le mouvement vient du montage (coupe franche), pas d'une animation.
 */
const { chromium } = require('C:/Users/v2cloud/Documents/Landing-page/node_modules/playwright');
const SORTIE = 'C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/reels/cartes';

// Repartition d'une vente. Le « reste » a 10 % rejoint la part du gerant.
const SEG = [
  { cle: 'fourn', pct: 30, nom: 'Fournisseur', col: '#1A8917' },
  { cle: 'pub', pct: 35, nom: 'Publicité', col: '#FF7755' },
  { cle: 'trans', pct: 5, nom: 'Transaction', col: '#0F6A0E' },
  { cle: 'tva', pct: 12, nom: 'TVA', col: '#38A832' },
  { cle: 'logi', pct: 8, nom: 'Logistique', col: '#7CC46F' },
  { cle: 'reste', pct: 10, nom: 'Ce qui reste', col: '#0E0E10' },
];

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
/* Zones sures de Reels : l'interface mange ~15 % en haut et ~25 % en bas.
   Le surtitre descend sous 270px, le contenu reste au-dessus de 1440px. */
.surtitre{font-size:26px;font-weight:700;letter-spacing:3.8px;text-transform:uppercase;
  color:#1A8917;display:flex;align-items:center;gap:18px}
.surtitre::before{content:"";width:46px;height:3px;background:#1A8917;display:block;flex:none}
.centre{margin:auto 0;padding-bottom:120px}

/* Le chiffre plein cadre */
.geant{font-size:300px;font-weight:700;letter-spacing:-14px;line-height:.92;color:#0E0E10}
.geant em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-6px}
.phrase{font-size:84px;font-weight:700;letter-spacing:-3px;line-height:1.1;color:#0E0E10}
.phrase em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-1.5px}
.phrase s{text-decoration-color:#FF7755;text-decoration-thickness:10px}
.note{font-size:36px;font-weight:500;color:#5F6770;line-height:1.4;margin-top:40px}

/* La barre de repartition */
.barre{display:flex;height:150px;border-radius:18px;overflow:hidden;
  margin-top:56px;border:3px solid #E2DED4}
.barre i{display:block;height:100%;transition:none}
.etiq{margin-top:46px;display:flex;flex-direction:column;gap:20px}
.lig{display:flex;align-items:baseline;gap:22px;font-size:40px;font-weight:600;color:#0E0E10}
.lig .pastille{flex:none;width:26px;height:26px;border-radius:7px;align-self:center}
.lig .pc{margin-left:auto;font-weight:700;color:#5F6770}
.lig.off{opacity:.26}

/* La repartition finale 10 / 90 */
.duo{display:flex;height:170px;border-radius:18px;overflow:hidden;margin-top:50px}
.duo span{display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff}
.d90{flex:9;background:#1A8917;font-size:56px}
/* Le segment a 10 % ne fait que ~90px de large : son libelle doit tenir dedans. */
.d10{flex:1;background:#FF7755;font-size:26px;letter-spacing:-.5px}
.souduo{display:flex;gap:34px;margin-top:34px}
.souduo div{flex:1;font-size:32px;font-weight:500;color:#5F6770;line-height:1.38}
.souduo b{display:block;color:#0E0E10;font-weight:700;font-size:36px;margin-bottom:8px}

.pied{position:absolute;left:90px;bottom:120px;font-size:34px;font-weight:600;
  color:#0F6A0E;letter-spacing:.5px}
.marque{position:absolute;right:86px;bottom:106px}
`;

// Construit la barre a un etat donne : les segments jusqu'a `jusqu` sont
// colores, les suivants restent en gris. `vedette` entoure un segment.
function barre(jusqu, vedette) {
  const parts = SEG.map((s, i) => {
    const actif = i <= jusqu;
    const col = actif ? s.col : '#DED9CE';
    const bord = s.cle === vedette ? 'box-shadow:inset 0 0 0 6px #0E0E10;' : '';
    return `<i style="flex:${s.pct};background:${col};${bord}"></i>`;
  }).join('');
  return `<div class="barre">${parts}</div>`;
}

function etiquettes(jusqu, vedette) {
  const l = SEG.map((s, i) => {
    const off = i <= jusqu ? '' : ' off';
    const gras = s.cle === vedette ? 'font-weight:700;' : '';
    return `<div class="lig${off}" style="${gras}">
      <span class="pastille" style="background:${i <= jusqu ? s.col : '#DED9CE'}"></span>
      ${s.nom}<span class="pc">${s.pct} %</span></div>`;
  }).join('');
  return `<div class="etiq">${l}</div>`;
}

const CARTES = [
  {
    f: '01-soixante',
    sur: "Anatomie d'une vente",
    centre: `<div class="geant">60 <em>€</em></div>
      <p class="note">Une vente. Un panier moyen ordinaire.</p>`,
  },
  {
    f: '03-quarante',
    sur: 'Ce que les gens croient',
    centre: `<p class="phrase">Vous pensez qu'il<br>en reste <s>40 €</s></p>
      <p class="note">Regardons où ça part, ligne par ligne.</p>`,
  },
  {
    f: '05-fournisseur',
    sur: 'Première ligne',
    centre: barre(0, 'fourn') + etiquettes(0, 'fourn'),
  },
  {
    f: '07-publicite',
    sur: 'La plus grosse',
    centre: barre(1, 'pub') + etiquettes(1, 'pub'),
  },
  {
    f: '08-trente-cinq',
    sur: 'La publicité',
    centre: `<div class="geant" style="color:#FF7755">35 <em style="color:#FF7755">%</em></div>
      <p class="note">La première dépense d'une boutique, pas la dernière.</p>`,
  },
  {
    f: '09-cascade',
    sur: 'Puis le reste',
    centre: barre(4) + etiquettes(4),
  },
  {
    f: '11-ce-qui-reste',
    sur: 'Ce qui reste',
    centre: barre(5, 'reste') + etiquettes(5, 'reste'),
  },
  {
    f: '12-marges-affichees',
    sur: "Ce qu'on vous montre ailleurs",
    centre: `<p class="phrase">Les marges affichées<br><em>ne veulent rien dire.</em></p>`,
  },
  {
    f: '13-cout-acquisition',
    sur: 'Pourquoi les marges affichées mentent',
    centre: `<p class="phrase">Elles oublient le<br><em>coût d'acquisition.</em></p>
      <p class="note">La publicité est la première dépense d'une boutique,
      pas la dernière.</p>`,
  },
  {
    f: '15-repartition',
    sur: 'Chez OuvreBox',
    centre: `<div class="duo"><span class="d90">90 %</span><span class="d10">10 %</span></div>
      <div class="souduo">
        <div><b>Fournisseurs, publicité, taxes, gestion</b>Tout ce qui fait tourner
          la boutique.</div>
        <div><b>Reversés au gérant</b>Sur le chiffre d'affaires.</div>
      </div>`,
  },
  {
    f: '18-dix-pour-cent',
    sur: 'Au gérant de la boutique',
    centre: `<div class="geant">10 <em>%</em></div>
      <p class="note">Du chiffre d'affaires. C'est une structure contractuelle,
      pas une prévision de revenu.</p>`,
  },
  {
    f: '16-signature',
    sur: '',
    centre: `<p class="phrase">On préfère l'écrire<br><em>que le sous-entendre.</em></p>`,
  },
];

(async () => {
  const fs = require('fs');
  fs.mkdirSync(SORTIE, { recursive: true });

  const nav = await chromium.launch();
  const page = await nav.newPage({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
  });

  for (const c of CARTES) {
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

    await page.screenshot({ path: `${SORTIE}/${c.f}.png` });
    console.log(`${c.f}.png`);
  }

  await nav.close();
  console.log(`\n${CARTES.length} cartes dans ${SORTIE}`);
})();

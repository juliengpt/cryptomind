'use strict';
/**
 * Cartes ANIMEES 1080x1920 des reels OuvreBox -> clips-cartes/<nom>.mp4
 *
 * Pourquoi image par image et pas une capture video : on pilote le temps a la
 * main via l'API Web Animations (toutes les animations sont mises en pause,
 * puis on fixe currentTime frame par frame). Le rendu est donc deterministe —
 * aucune derive, aucune frame sautee, la duree tombe au centieme.
 *
 * La duree de chaque carte est LUE DANS LES .plan : une carte dure exactement
 * ce que le montage lui donne, donc l'animation ne se fait jamais couper.
 *
 * Le mouvement porte le sens, il n'est pas decoratif :
 *   - la barre de repartition se REMPLIT reellement (le segment pousse, le gris
 *     recule d'autant) au lieu d'etre une suite d'etats fixes ;
 *   - le trait corail des negations se TRACE de gauche a droite sur le mot ;
 *   - les pastilles numerotees arrivent avec un leger depassement ;
 *   - les lignes de texte montent en decale, l'italique serif arrive en dernier.
 */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = __dirname;
const SORTIE = path.join(BASE, 'clips-cartes');
const IPS = 30;

// ---------------------------------------------------------------- identite
const MARQUE = `<svg class="marque" width="118" height="118" viewBox="0 0 320 320">
  <circle cx="252" cy="44" r="24" fill="#FF7755"/>
  <polygon points="160,40 300,110 160,180 20,110" fill="#1A8917"/>
  <polygon points="20,110 160,180 160,300 20,230" fill="#0F6A0E"/>
  <polygon points="300,110 160,180 160,300 300,230" fill="#38A832"/>
</svg>`;

const STYLE = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;background:#F7F5F0}
.toile{position:relative;width:1080px;height:1920px;background:#F7F5F0;
  font-family:'Inter',system-ui,sans-serif;padding:270px 90px 0;
  display:flex;flex-direction:column}
.surtitre{font-size:26px;font-weight:700;letter-spacing:3.8px;text-transform:uppercase;
  color:#1A8917;display:flex;align-items:center;gap:18px;white-space:nowrap}
.surtitre .regle{width:46px;height:3px;background:#1A8917;display:block;flex:none}
.centre{margin:auto 0;padding-bottom:120px}

.geant{font-size:230px;font-weight:700;letter-spacing:-11px;line-height:.94;color:#0E0E10}
.geant em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-5px;display:inline-block}
.geant.corail{color:#FF7755}
.geant.corail em{color:#FF7755}
.phrase{font-size:84px;font-weight:700;letter-spacing:-3px;line-height:1.1;color:#0E0E10}
.phrase .l{display:block}
.phrase em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;
  color:#1A8917;letter-spacing:-1.5px}
.note{font-size:36px;font-weight:500;color:#5F6770;line-height:1.4;margin-top:40px}

/* Barre de repartition : largeurs en %, le segment neuf pousse, le gris recule. */
.barre{position:relative;height:150px;border-radius:18px;overflow:hidden;
  margin-top:56px;border:3px solid #E2DED4;font-size:0;white-space:nowrap;background:#DED9CE}
.barre .sg{display:inline-block;height:100%;vertical-align:top}
.etiq{margin-top:46px;display:flex;flex-direction:column;gap:20px}
.lig{display:flex;align-items:center;gap:22px;font-size:40px;font-weight:600;color:#0E0E10}
.lig .pastille{flex:none;width:26px;height:26px;border-radius:7px}
.lig .pc{margin-left:auto;font-weight:700;color:#5F6770}

/* Repartition finale 90 / 10 */
.duo{position:relative;height:170px;border-radius:18px;overflow:hidden;margin-top:50px;
  font-size:0;white-space:nowrap}
.duo .sg{display:inline-block;height:100%;vertical-align:top;position:relative}
.duo .sg span{position:absolute;inset:0;display:flex;align-items:center;
  justify-content:center;font-weight:700;color:#fff}
.souduo{display:flex;gap:34px;margin-top:34px}
.souduo div{flex:1;font-size:32px;font-weight:500;color:#5F6770;line-height:1.38}
.souduo b{display:block;color:#0E0E10;font-weight:700;font-size:36px;margin-bottom:8px}

/* Negations : le trait corail est un bloc dont la largeur se trace. */
.nies{display:flex;flex-direction:column;gap:34px}
.nie{position:relative;display:inline-block;align-self:flex-start;
  font-size:124px;font-weight:700;letter-spacing:-5px;line-height:1;color:#0E0E10}
.nie .trait{position:absolute;left:0;top:52%;height:12px;background:#FF7755;width:0}
.nie.pale{opacity:.2;color:#8C867A}

/* Liste numerotee */
.erreur{display:flex;align-items:flex-start;gap:34px}
.num{flex:none;width:96px;height:96px;border-radius:50%;background:#FF7755;color:#fff;
  font-size:46px;font-weight:700;display:flex;align-items:center;justify-content:center}
.erreur .txt{font-size:70px;font-weight:700;letter-spacing:-2.4px;line-height:1.12;
  color:#0E0E10;padding-top:6px}

.pied{position:absolute;left:90px;bottom:120px;font-size:34px;font-weight:600;
  color:#0F6A0E;letter-spacing:.5px}
.marque{position:absolute;right:86px;bottom:106px}
`;

// ------------------------------------------------------------- constructeurs
const SEG = [
  { cle: 'fourn', pct: 30, nom: 'Fournisseur', col: '#1A8917' },
  { cle: 'pub', pct: 35, nom: 'Publicité', col: '#FF7755' },
  { cle: 'trans', pct: 5, nom: 'Transaction', col: '#0F6A0E' },
  { cle: 'tva', pct: 12, nom: 'TVA', col: '#38A832' },
  { cle: 'logi', pct: 8, nom: 'Logistique', col: '#7CC46F' },
  { cle: 'reste', pct: 10, nom: 'Ce qui reste', col: '#0E0E10' },
];

// `neufs` = indices des segments qui poussent sur cette carte ; les precedents
// sont deja en place, le gris restant recule exactement d'autant.
function barre(dejaLa, neufs) {
  const acquis = SEG.slice(0, dejaLa + 1);
  const pousse = neufs.map((i) => SEG[i]);
  const largeurNeuve = pousse.reduce((s, x) => s + x.pct, 0);
  const grisFin = 100 - acquis.reduce((s, x) => s + x.pct, 0) - largeurNeuve;

  const fixes = acquis
    .map((s) => `<i class="sg" style="width:${s.pct}%;background:${s.col}"></i>`)
    .join('');
  const neuf = pousse
    .map((s) => `<i class="sg pousse" data-w="${s.pct}" style="width:0;background:${s.col}"></i>`)
    .join('');
  const gris = `<i class="sg recule" data-w="${grisFin}" style="width:${grisFin + largeurNeuve}%;background:#DED9CE"></i>`;
  return `<div class="barre">${fixes}${neuf}${gris}</div>`;
}

function etiquettes(dejaLa, neufs) {
  return `<div class="etiq">${SEG.map((s, i) => {
    const actif = i <= dejaLa;
    const neuf = neufs.includes(i);
    const cls = neuf ? 'lig eclot' : 'lig';
    const op = actif || neuf ? '' : 'opacity:.26;';
    const coul = actif || neuf ? s.col : '#DED9CE';
    return `<div class="${cls}" style="${op}">
      <span class="pastille" style="background:${coul}"></span>
      ${s.nom}<span class="pc">${s.pct} %</span></div>`;
  }).join('')}</div>`;
}

function nies(actif) {
  const mots = ['Passif.', 'Gratuit.', 'Immédiat.'];
  return `<div class="nies">${mots
    .map((m, i) => {
      if (i > actif) return `<div class="nie pale">${m}</div>`;
      // Le mot courant trace son trait ; les precedents l'ont deja.
      const cls = i === actif ? 'trait trace' : 'trait';
      const w = i === actif ? '' : 'width:100%;';
      return `<div class="nie">${m}<span class="${cls}" style="${w}"></span></div>`;
    })
    .join('')}</div>`;
}

const L = (s) => `<span class="l">${s}</span>`;

// ------------------------------------------------------------------- cartes
const JEUX = {
  R1: [
    { f: '01-soixante', sur: "Anatomie d'une vente",
      centre: `<div class="geant">60 <em>€</em></div>
        <p class="note">Une vente. Un panier moyen ordinaire.</p>` },
    { f: '03-quarante', sur: 'Ce que les gens croient',
      centre: `<p class="phrase">${L("Vous pensez qu'il")}${L('en reste <em>40 €</em>')}</p>
        <p class="note">Regardons où ça part, ligne par ligne.</p>` },
    { f: '05-fournisseur', sur: 'Première ligne',
      centre: barre(-1, [0]) + etiquettes(-1, [0]) },
    { f: '07-publicite', sur: 'La plus grosse',
      centre: barre(0, [1]) + etiquettes(0, [1]) },
    { f: '08-trente-cinq', sur: 'La publicité',
      centre: `<div class="geant corail">35 <em>%</em></div>
        <p class="note">La première dépense d'une boutique, pas la dernière.</p>` },
    { f: '09-cascade', sur: 'Puis le reste',
      centre: barre(1, [2, 3, 4]) + etiquettes(1, [2, 3, 4]) },
    { f: '11-ce-qui-reste', sur: 'Ce qui reste',
      centre: barre(4, [5]) + etiquettes(4, [5]) },
    { f: '12-marges-affichees', sur: "Ce qu'on vous montre ailleurs",
      centre: `<p class="phrase">${L('Les marges affichées')}${L('<em>ne veulent rien dire.</em>')}</p>` },
    { f: '13-cout-acquisition', sur: 'Pourquoi les marges affichées mentent',
      centre: `<p class="phrase">${L('Elles oublient le')}${L("<em>coût d'acquisition.</em>")}</p>
        <p class="note">La publicité est la première dépense d'une boutique, pas la dernière.</p>` },
    { f: '15-repartition', sur: 'Chez OuvreBox',
      centre: `<div class="duo">
          <i class="sg pousse" data-w="90" style="width:0;background:#1A8917"><span style="font-size:56px">90 %</span></i>
          <i class="sg pousse" data-w="10" style="width:0;background:#FF7755"><span style="font-size:26px;letter-spacing:-.5px">10 %</span></i>
        </div>
        <div class="souduo">
          <div><b>Fournisseurs, publicité, taxes, gestion</b>Tout ce qui fait tourner la boutique.</div>
          <div><b>Reversés au gérant</b>Sur le chiffre d'affaires.</div>
        </div>` },
    { f: '18-dix-pour-cent', sur: 'Au gérant de la boutique',
      centre: `<div class="geant">10 <em>%</em></div>
        <p class="note">Du chiffre d'affaires. C'est une structure contractuelle,
        pas une prévision de revenu.</p>` },
    { f: '16-signature', sur: '',
      centre: `<p class="phrase">${L("On préfère l'écrire")}${L('<em>que le sous-entendre.</em>')}</p>` },
  ],

  R2: [
    { f: '01-trois-choses', sur: 'Avant de vous lancer',
      centre: `<p class="phrase">${L("Trois choses qu'on")}${L('<em>ne vous dira pas.</em>')}</p>` },
    { f: '02-trois-heures', sur: 'Dans une publicité',
      centre: `<div class="geant">3 h <em>du matin</em></div>
        <p class="note">L'heure où passent celles qui promettent.</p>` },
    { f: '03-pas-passif', sur: "Ce n'est pas", centre: nies(0) },
    { f: '04-arbitrages', sur: 'Une boutique qui tourne',
      centre: `<p class="phrase">${L('Des arbitrages')}${L('<em>constants.</em>')}</p>
        <p class="note">Sur les produits, et sur la publicité. Toutes les semaines.</p>` },
    { f: '05-pas-gratuit', sur: "Ce n'est pas", centre: nies(1) },
    { f: '06-budget', sur: 'Avant la première vente',
      centre: `<p class="phrase">${L('Il faut un budget')}${L('<em>publicitaire.</em>')}</p>
        <p class="note">Et il se consomme qu'il y ait des ventes ou non.</p>` },
    { f: '07-pas-immediat', sur: "Ce n'est pas", centre: nies(2) },
    { f: '08-eliminer', sur: 'Les premières semaines',
      centre: `<p class="phrase">${L('Trouver ce qui marche,')}${L("<em>c'est éliminer le reste.</em>")}</p>` },
    { f: '09-on-vend-ca', sur: '',
      centre: `<p class="phrase">${L('On vend ce service.')}${L("<em>C'est pour ça qu'on le dit.</em>")}</p>` },
    { f: '10-signature', sur: '',
      centre: `<p class="phrase">${L('Des mécaniques.')}${L('<em>Pas des promesses.</em>')}</p>` },
  ],

  R3: [
    { f: '01-trois-erreurs', sur: 'Ce qui coule un dossier',
      centre: `<p class="phrase">${L('Trois erreurs qui')}${L('<em>tuent une boutique.</em>')}</p>` },
    { f: '02-erreur-1', sur: 'Première',
      centre: `<div class="erreur"><div class="num">1</div>
        <div class="txt">Lancer sans budget publicitaire</div></div>` },
    { f: '03-desert', sur: 'Sans trafic',
      centre: `<p class="phrase">${L('Une vitrine')}${L('<em>dans un désert.</em>')}</p>` },
    { f: '04-erreur-2', sur: 'Deuxième',
      centre: `<div class="erreur"><div class="num">2</div>
        <div class="txt">Changer de produit toutes les semaines</div></div>` },
    { f: '05-test-interrompu', sur: 'Un test coupé',
      centre: `<p class="phrase">${L("On n'apprend rien")}${L("<em>d'un test qu'on interrompt.</em>")}</p>` },
    { f: '06-erreur-3', sur: 'Troisième',
      centre: `<div class="erreur"><div class="num">3</div>
        <div class="txt">Négliger la comptabilité</div></div>` },
    { f: '07-radiee', sur: 'Companies House',
      centre: `<div class="geant corail">Radiée.</div>
        <p class="note">Une Limited qui ne dépose pas ses comptes disparaît du registre.</p>` },
    { f: '08-signature', sur: '',
      centre: `<p class="phrase">${L("C'est ennuyeux.")}${L('<em>C\'est ce qui coule les dossiers.</em>')}</p>` },
  ],
};

// ------------------------------------------- les durees viennent des .plan
function dureesDuPlan(nom) {
  const p = path.join(BASE, `${nom}.plan`);
  const d = {};
  for (const ligne of fs.readFileSync(p, 'utf8').split('\n')) {
    const t = ligne.trim();
    if (!t || t.startsWith('#')) continue;
    const [duree, fichier] = t.split('|');
    if (!fichier) continue;
    if (!/^cartes/.test(fichier) && !/^clips-cartes/.test(fichier)) continue;
    d[path.basename(fichier).replace(/\.(png|mp4)$/, '')] = parseFloat(duree);
  }
  return d;
}

// ------------------------------------------------------------- l'animation
// Injectee dans la page. Toutes les animations sont creees puis mises en pause ;
// le rendu avance ensuite en fixant currentTime image par image.
function poserAnimations(dureeMs) {
  const E = 'cubic-bezier(.22,.9,.3,1)';
  const monte = (el, delai, dist) =>
    el.animate(
      [{ opacity: 0, transform: `translateY(${dist}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 620, delay: delai, easing: E, fill: 'both' }
    );

  // Surtitre : la regle se trace, le texte suit.
  const regle = document.querySelector('.surtitre .regle');
  if (regle) regle.animate([{ width: '0px' }, { width: '46px' }],
    { duration: 480, delay: 60, easing: E, fill: 'both' });
  const surTxt = document.querySelector('.surtitre');
  if (surTxt) surTxt.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: 420, delay: 40, easing: 'linear', fill: 'both' });

  // Grand chiffre : il grossit, son unite arrive apres.
  const g = document.querySelector('.geant');
  if (g) {
    g.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }],
      { duration: 700, delay: 120, easing: E, fill: 'both' });
    const em = g.querySelector('em');
    if (em) em.animate(
      [{ opacity: 0, transform: 'translateY(34px) rotate(-4deg)' }, { opacity: 1, transform: 'none' }],
      { duration: 620, delay: 400, easing: E, fill: 'both' });
  }

  // Phrases : les lignes montent en decale.
  document.querySelectorAll('.phrase .l').forEach((l, i) => monte(l, 150 + i * 190, 34));

  // Barre : le segment neuf pousse, le gris recule d'autant, au meme instant.
  document.querySelectorAll('.pousse').forEach((el, i) => {
    el.animate([{ width: '0%' }, { width: el.dataset.w + '%' }],
      { duration: 760, delay: 320 + i * 130, easing: E, fill: 'both' });
  });
  const rec = document.querySelector('.recule');
  if (rec) rec.animate(
    [{ width: rec.style.width }, { width: rec.dataset.w + '%' }],
    { duration: 760, delay: 320, easing: E, fill: 'both' });

  // La ligne de legende correspondante eclot avec son segment.
  document.querySelectorAll('.lig.eclot').forEach((el, i) =>
    el.animate([{ opacity: .26, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 560, delay: 420 + i * 130, easing: E, fill: 'both' }));

  // Negation : le trait corail se trace sur le mot.
  const tr = document.querySelector('.trait.trace');
  if (tr) tr.animate([{ width: '0%' }, { width: '100%' }],
    { duration: 540, delay: 430, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'both' });
  document.querySelectorAll('.nie').forEach((el, i) =>
    el.animate([{ opacity: el.classList.contains('pale') ? 0 : 0, transform: 'translateY(22px)' },
                { opacity: el.classList.contains('pale') ? .2 : 1, transform: 'none' }],
      { duration: 520, delay: 120 + i * 140, easing: E, fill: 'both' }));

  // Pastille numerotee : arrivee avec un leger depassement.
  const num = document.querySelector('.num');
  if (num) num.animate(
    [{ opacity: 0, transform: 'scale(0)' },
     { opacity: 1, transform: 'scale(1.14)', offset: .68 },
     { opacity: 1, transform: 'scale(1)' }],
    { duration: 640, delay: 140, easing: E, fill: 'both' });
  const txt = document.querySelector('.erreur .txt');
  if (txt) monte(txt, 330, 26);

  // Elements secondaires.
  const note = document.querySelector('.note');
  if (note) monte(note, 640, 24);
  document.querySelectorAll('.souduo div').forEach((d, i) => monte(d, 700 + i * 120, 24));
  const pied = document.querySelector('.pied');
  if (pied) pied.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: 520, delay: 240, easing: 'linear', fill: 'both' });
  const mq = document.querySelector('.marque');
  if (mq) mq.animate(
    [{ opacity: 0, transform: 'translateY(16px) rotate(-8deg)' }, { opacity: 1, transform: 'none' }],
    { duration: 700, delay: 300, easing: E, fill: 'both' });

  // Respiration lente sur toute la carte : une derive quasi imperceptible
  // (1,5 %) qui empeche l'image de paraitre morte sans nuire a la lisibilite.
  document.querySelector('.centre').animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.015)' }],
    { duration: dureeMs, easing: 'linear', fill: 'both' });

  document.getAnimations().forEach((a) => a.pause());
}

// ----------------------------------------------------------------- rendu
(async () => {
  fs.mkdirSync(SORTIE, { recursive: true });
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });

  for (const [reel, jeu] of Object.entries(JEUX)) {
    const durees = dureesDuPlan(reel);
    console.log(`\n== ${reel} ==`);

    for (const c of jeu) {
      const sec = durees[c.f];
      if (!sec) { console.log(`  ! ${c.f} absent de ${reel}.plan — ignore`); continue; }
      const nFrames = Math.round(sec * IPS);
      const dossier = path.join(SORTIE, '_frames');
      fs.rmSync(dossier, { recursive: true, force: true });
      fs.mkdirSync(dossier, { recursive: true });

      await page.setContent(`<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet"/>
<style>${STYLE}</style></head><body><div class="toile">
  ${c.sur ? `<div class="surtitre"><span class="regle"></span>${c.sur}</div>` : ''}
  <div class="centre">${c.centre}</div>
  <div class="pied">ouvrebox.com</div>
  ${MARQUE}
</div></body></html>`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);

      const trop = await page.evaluate(() => document.body.scrollHeight - 1920);
      if (trop > 0) console.log(`  ! ${c.f} deborde de ${trop}px`);

      await page.evaluate(poserAnimations, sec * 1000);

      for (let f = 0; f < nFrames; f++) {
        await page.evaluate((ms) => {
          document.getAnimations().forEach((a) => { a.currentTime = ms; });
        }, (f / IPS) * 1000);
        await page.screenshot({ path: path.join(dossier, `f${String(f).padStart(4, '0')}.png`) });
      }

      const mp4 = path.join(SORTIE, `${c.f}.mp4`);
      execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
        '-framerate', String(IPS), '-i', path.join(dossier, 'f%04d.png'),
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
        '-r', String(IPS), mp4]);
      fs.rmSync(dossier, { recursive: true, force: true });
      console.log(`  ${c.f}.mp4  ${sec.toFixed(2)}s  ${nFrames} images`);
    }
  }

  await nav.close();
  console.log('\nCartes animees dans ' + SORTIE);
})();

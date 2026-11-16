'use strict';
/**
 * Neuf visuels 1080 x 1080 pour les posts Facebook OuvreBox.
 * Identite du site : vert 1A8917, corail FF7755, creme F7F5F0, Inter + Instrument Serif.
 * Aucun revenu chiffre sur aucun visuel (regle Meta).
 */
const { chromium } = require('C:/Users/v2cloud/Documents/Landing-page/node_modules/playwright');
const SORTIE = 'C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/visuels';

const STYLE = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1080px;overflow:hidden}
.toile{position:relative;width:1080px;height:1080px;background:#F7F5F0;
  font-family:'Inter',system-ui,sans-serif;padding:92px 92px 0;display:flex;flex-direction:column}
.surtitre{font-size:21px;font-weight:700;letter-spacing:3.4px;text-transform:uppercase;
  color:#1A8917;display:flex;align-items:center;gap:16px}
.surtitre::before{content:"";width:38px;height:2px;background:#1A8917;display:block;flex:none}
h1{margin-top:30px;font-size:78px;font-weight:700;letter-spacing:-2.8px;line-height:1.04;color:#0E0E10}
h1 em{font-style:italic;font-family:'Instrument Serif',serif;font-weight:400;color:#1A8917;letter-spacing:-1px}
/* Composition calee en haut : l'espace libre tombe au-dessus du pied, jamais
   entre le titre et le contenu (sinon les visuels peu charges se creusent). */
.corps{margin-top:58px;margin-bottom:auto;padding-bottom:30px}
.note{font-size:26px;font-weight:500;color:#5F6770;line-height:1.38}
.pied{position:absolute;left:92px;bottom:62px;font-size:24px;font-weight:600;
  color:#0F6A0E;letter-spacing:.4px}
.marque{position:absolute;right:88px;bottom:52px}

/* V2 : la barre de repartition */
.barre{display:flex;height:96px;border-radius:14px;overflow:hidden;margin-top:14px}
.barre span{display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff}
.b90{flex:9;background:#1A8917;font-size:30px}
.b10{flex:1;background:#FF7755;font-size:26px}
.legende{display:flex;gap:26px;margin-top:30px}
.legende div{font-size:25px;font-weight:500;color:#5F6770;line-height:1.35;flex:1}
.legende b{display:block;color:#0E0E10;font-weight:700;font-size:28px;margin-bottom:6px}

/* V3 / V6 : deux cartes */
.duo{display:flex;gap:28px;margin-top:10px}
.carte{flex:1;background:#fff;border:2px solid #E2DED4;border-radius:20px;padding:36px 34px}
.carte.vert{background:#E8F6E1;border-color:#C2E4B4}
.carte h3{font-size:31px;font-weight:700;color:#0E0E10;margin-bottom:16px}
.carte p{font-size:24px;font-weight:500;color:#5F6770;line-height:1.42}

/* V4 : les negations barrees */
.nies{display:flex;flex-direction:column;gap:18px}
.nies span{font-size:96px;font-weight:700;letter-spacing:-3.4px;color:#0E0E10;
  text-decoration:line-through;text-decoration-color:#FF7755;text-decoration-thickness:9px}

/* V5 / V8 : liste numerotee */
.etapes{display:flex;flex-direction:column;gap:24px}
.etape{display:flex;align-items:center;gap:26px}
.num{flex:none;width:62px;height:62px;border-radius:50%;background:#1A8917;color:#fff;
  font-size:28px;font-weight:700;display:flex;align-items:center;justify-content:center}
.etape .txt{font-size:34px;font-weight:600;color:#0E0E10;line-height:1.26}
.etape .txt i{display:block;font-style:normal;font-size:24px;font-weight:500;color:#5F6770;margin-top:4px}

/* V7 : la liste a coches */
.coches{display:flex;flex-direction:column;gap:26px}
.coche{display:flex;align-items:flex-start;gap:22px}
.coche svg{flex:none;margin-top:4px}
.coche p{font-size:32px;font-weight:600;color:#0E0E10;line-height:1.3}

/* V9 : les trois questions */
.questions{display:flex;flex-direction:column;gap:26px}
.q{font-size:40px;font-weight:600;color:#0E0E10;line-height:1.28;padding-left:28px;
  border-left:6px solid #FF7755}
`;

/** Le petit cube isometrique, repris de la couverture. */
const MARQUE = `<svg class="marque" width="132" height="132" viewBox="0 0 320 320">
  <circle cx="252" cy="44" r="24" fill="#FF7755"/>
  <polygon points="160,40 300,110 160,180 20,110" fill="#1A8917"/>
  <polygon points="20,110 160,180 160,300 20,230" fill="#0F6A0E"/>
  <polygon points="300,110 160,180 160,300 300,230" fill="#38A832"/>
</svg>`;

const CHECK = `<svg width="38" height="38" viewBox="0 0 24 24" fill="none">
  <circle cx="12" cy="12" r="11" fill="#E8F6E1" stroke="#1A8917" stroke-width="2"/>
  <path d="M7 12.4l3.2 3.2L17 9" stroke="#1A8917" stroke-width="2.6"
    stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const V = [
  {
    f: '01-bienvenue',
    sur: 'Boutique Shopify clé en main',
    h1: 'On ouvre votre boutique.<br><em>Vous suivez les ventes.</em>',
    corps: `<p class="note" style="font-size:31px">Société au Royaume-Uni, boutique, produits,
      publicité, comptabilité.<br>Vous gardez la décision. On fait le reste.</p>`,
  },
  {
    f: '02-ou-part-largent',
    sur: "Anatomie d'une vente",
    h1: 'Une vente à 60 €,<br><em>ça part où ?</em>',
    corps: `<div class="barre"><span class="b90">90 %</span><span class="b10">10 %</span></div>
      <div class="legende">
        <div><b>Fournisseurs, publicité, taxes, gestion</b>La publicité est la première
          dépense d'une boutique, pas la dernière.</div>
        <div><b>Reversés au gérant</b>On préfère l'écrire que le sous-entendre.</div>
      </div>`,
  },
  {
    f: '03-limited-ou-sas',
    sur: 'La question qui revient',
    h1: 'UK Limited<br><em>ou SAS ?</em>',
    corps: `<div class="duo">
      <div class="carte vert"><h3>La Limited</h3><p>Création en quelques jours auprès de
        Companies House. Capital symbolique possible, administratif annuel plus léger.</p></div>
      <div class="carte"><h3>Dans les deux cas</h3><p>Vous restez résident fiscal français et
        vous déclarez en France. Ce n'est pas un paradis, c'est un outil.</p></div>
    </div>`,
  },
  {
    f: '04-ce-que-ce-nest-pas',
    sur: 'Sans détour',
    h1: "Ce n'est pas…",
    corps: `<div class="nies"><span>passif</span><span>gratuit</span><span>immédiat</span></div>`,
    note: "On vend ce service. C'est exactement pour ça qu'on le dit.",
  },
  {
    f: '05-quatre-etapes',
    sur: 'Comment ça se passe',
    h1: 'Quatre étapes,<br><em>tout en ligne.</em>',
    corps: `<div class="etapes">
      <div class="etape"><div class="num">1</div><div class="txt">Le questionnaire<i>Dix minutes.</i></div></div>
      <div class="etape"><div class="num">2</div><div class="txt">Notre réponse, par écrit<i>Y compris quand c'est non.</i></div></div>
      <div class="etape"><div class="num">3</div><div class="txt">On construit<i>Société, boutique, produits, paiements.</i></div></div>
      <div class="etape"><div class="num">4</div><div class="txt">Mise en ligne<i>Puis les premières campagnes.</i></div></div>
    </div>`,
    note: "Pas d'appel, pas de rendez-vous à caler.",
  },
  {
    f: '06-france-uk',
    sur: 'Fiscalité',
    h1: 'Vous en France,<br><em>la société au UK.</em>',
    corps: `<div class="duo">
      <div class="carte"><h3>La société</h3><p>Corporation Tax britannique sur ses bénéfices,
        auprès de HMRC.</p></div>
      <div class="carte vert"><h3>Vous</h3><p>Résident fiscal français : vous déclarez en France
        ce que la société vous verse.</p></div>
    </div>
    <p class="note" style="margin-top:30px">La convention fiscale France-UK évite que la même
      somme soit taxée deux fois.</p>`,
  },
  {
    f: '07-choisir-un-produit',
    sur: 'Sélection produit',
    h1: 'Quatre questions<br><em>avant de se lancer.</em>',
    corps: `<div class="coches">
      <div class="coche">${CHECK}<p>Comprend-on à quoi ça sert sans explication ?</p></div>
      <div class="coche">${CHECK}<p>La marge supporte-t-elle le coût d'une publicité ?</p></div>
      <div class="coche">${CHECK}<p>Le fournisseur suit-il en volume ?</p></div>
      <div class="coche">${CHECK}<p>Combien de vendeurs sur le même angle ?</p></div>
    </div>`,
    note: 'La plupart des boutiques échouent à la première.',
  },
  {
    f: '08-trois-erreurs',
    sur: 'À éviter',
    h1: 'Trois erreurs<br><em>qui coulent une boutique.</em>',
    corps: `<div class="etapes">
      <div class="etape"><div class="num" style="background:#FF7755">1</div><div class="txt">Lancer sans budget publicitaire<i>Une boutique sans trafic est une vitrine dans un désert.</i></div></div>
      <div class="etape"><div class="num" style="background:#FF7755">2</div><div class="txt">Changer de produit chaque semaine<i>On n'apprend rien d'un test qu'on interrompt.</i></div></div>
      <div class="etape"><div class="num" style="background:#FF7755">3</div><div class="txt">Négliger la comptabilité<i>Une Limited qui ne dépose pas ses comptes est radiée.</i></div></div>
    </div>`,
  },
  {
    f: '09-vos-questions',
    sur: 'Vos questions',
    h1: 'On répond<br><em>en commentaire.</em>',
    corps: `<div class="questions">
      <div class="q">« Je dois m'occuper de quelque chose ? »</div>
      <div class="q">« Et si ça ne marche pas ? »</div>
      <div class="q">« Combien ça rapporte ? »</div>
    </div>`,
    note: 'Les trois qui reviennent le plus. Réponses honnêtes, même la troisième.',
  },
];

function page(v) {
  const note = v.note ? `<p class="note" style="margin-top:34px">${v.note}</p>` : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet">
<style>${STYLE}</style></head><body><div class="toile">
  <div class="surtitre">${v.sur}</div>
  <h1>${v.h1}</h1>
  <div class="corps">${v.corps}${note}</div>
  <div class="pied">ouvrebox.com</div>
  ${MARQUE}
</div></body></html>`;
}

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  for (const v of V) {
    await p.setContent(page(v), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(700);
    // Garde-fou : un debordement vertical casserait la composition sans prevenir.
    const debord = await p.evaluate(() => document.body.scrollHeight - 1080);
    await p.screenshot({ path: SORTIE + '/' + v.f + '.png', type: 'png' });
    console.log('rendu : ' + v.f + '.png' + (debord > 0 ? '   ⚠ DEBORDE de ' + debord + 'px' : ''));
  }
  await nav.close();
})().catch((e) => { console.log('ECHEC : ' + e.message); process.exit(1); });

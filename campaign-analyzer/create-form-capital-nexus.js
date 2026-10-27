#!/usr/bin/env node
'use strict';
/**
 * Formulaire de lead de la campagne Capital Nexus.
 *
 * Usage :
 *   node create-form-capital-nexus.js --client capital-nexus --dry
 *   node create-form-capital-nexus.js --client capital-nexus
 *
 * Choix de réglages, et pourquoi :
 *
 *  - is_optimized_for_quality = FALSE. J'avais prévu « intention supérieure », qui ajoute
 *    un écran de confirmation. Le dépôt contient le résultat de l'essai inverse sur
 *    CryptoMind : le formulaire en intention supérieure n'a produit aucun lead sur
 *    33 clics (voir create-form.js). C'est la question filtrante qui fait la qualité,
 *    pas l'écran de friction — on garde donc la question et on retire l'écran.
 *
 *  - block_display_for_non_targeted_viewer = FALSE : sinon le formulaire ne s'affiche
 *    pas aux personnes hors audience, ce qui bride la diffusion sans rien filtrer d'utile.
 *
 *  - locale fr_FR : campagne 100 % française.
 *
 * Les formulaires Meta sont immuables : on ne corrige pas, on recrée.
 */
const env = require('./lib/env');
const api = require('./lib/meta-api');

const DRY = process.argv.includes('--dry');
const POLITIQUE = 'https://capital-nexus-privacy.pages.dev';

const QUESTIONS = [
  {
    type: 'CUSTOM',
    key: 'deja_investi',
    label: 'Avez-vous déjà investi ?',
    options: [
      { key: 'jamais', value: "Jamais, je pars de zéro" },
      { key: 'un_peu', value: "Un peu, j'ai déjà essayé" },
      { key: 'regulierement', value: 'Régulièrement' },
    ],
  },
  { type: 'FULL_NAME' },
  { type: 'EMAIL' },
  { type: 'PHONE' },
];

/** Le consentement doit nommer qui rappelle, sinon il ne couvre rien. */
const CONSENTEMENT = {
  title: 'Ce que vous acceptez',
  body: {
    text:
      "J'accepte d'être recontacté par Capital Nexus par téléphone ou par e-mail au sujet " +
      "de ses services d'investissement. Mes données ne sont pas vendues. Je peux retirer " +
      'ce consentement à tout moment en écrivant à contact@capital-nexus.com.',
  },
  checkboxes: [
    {
      key: 'consentement_rappel',
      text: "J'accepte d'être rappelé par Capital Nexus.",
      is_required: true,
    },
  ],
};

(async () => {
  const cfg = env.load();
  const nomPage = cfg.META_PAGE_NAME;
  if (!nomPage) throw new Error('META_PAGE_NAME absent — lance avec --client capital-nexus');

  const pages = await api.getPages();
  const page = pages.find((p) => p.name === nomPage);
  if (!page) {
    throw new Error(`Page « ${nomPage} » introuvable. Disponibles : ${pages.map((p) => p.name).join(', ')}`);
  }
  console.log(`Page : ${page.name} (${page.id})`);

  const payload = {
    name: `Capital Nexus - Premier pas en bourse (${new Date().toISOString().slice(0, 10)})`,
    locale: 'fr_FR',
    questions: QUESTIONS,
    privacy_policy: { url: POLITIQUE, link_text: 'Politique de confidentialité' },
    custom_disclaimer: CONSENTEMENT,
    question_page_custom_headline:
      'Laissez vos coordonnées : un conseiller vous rappelle sous 24 heures ouvrées.',
    thank_you_page: {
      title: 'Merci, c’est enregistré.',
      body: 'Un conseiller Capital Nexus vous rappelle sous 24 heures ouvrées.',
      button_type: 'VIEW_WEBSITE',
      button_text: 'En savoir plus',
      website_url: POLITIQUE,
    },
    follow_up_action_url: POLITIQUE,
    block_display_for_non_targeted_viewer: false,
    is_optimized_for_quality: false,
    access_token: page.access_token,
  };

  console.log('\n--- Réglages ---');
  console.log(`  locale                   : ${payload.locale}`);
  console.log(`  intention supérieure     : ${payload.is_optimized_for_quality}`);
  console.log(`  bloque hors audience     : ${payload.block_display_for_non_targeted_viewer}`);
  console.log(`  questions                : ${QUESTIONS.map((q) => q.type).join(', ')}`);
  console.log(`  politique                : ${POLITIQUE}`);
  console.log(`  consentement             : case obligatoire nommant Capital Nexus`);

  if (DRY) {
    console.log('\n(--dry : rien créé)');
    return;
  }

  const res = await api.post(`${page.id}/leadgen_forms`, payload);
  if (!res.id) throw new Error(`Création échouée : ${JSON.stringify(res).slice(0, 400)}`);
  console.log(`\n✅ Formulaire créé : ${res.id}`);

  const check = await api.get(res.id, {
    fields: 'id,name,status,locale,is_optimized_for_quality,block_display_for_non_targeted_viewer,questions,privacy_policy_url',
    access_token: page.access_token,
  });
  console.log(`   nom       : ${check.name}`);
  console.log(`   statut    : ${check.status} | locale ${check.locale}`);
  console.log(`   questions : ${(check.questions || []).map((q) => q.type).join(', ')}`);
  console.log(`\n→ À rattacher à l'annonce dans le Gestionnaire de publicités.`);
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

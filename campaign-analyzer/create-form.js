#!/usr/bin/env node
'use strict';
/**
 * Crée un formulaire de lead corrigé sur la Page « Agent IA ».
 *
 * Le formulaire d'origine (1029719436573684) cumule trois freins :
 *   - is_optimized_for_quality = true  (« Higher intent » : écran de confirmation en plus)
 *   - block_display_for_non_targeted_viewer = true (ne s'affiche pas hors audience)
 *   - locale = en_US sur une campagne 100 % française
 * …et n'a produit aucun lead sur 33 clics.
 *
 * On garde EXACTEMENT la même question filtrante sur le capital : c'est elle qui fait la
 * qualité des leads (75-100 % de solvables contre 59 % sans). On ne change que les réglages
 * de friction, pour que la comparaison entre les deux formulaires isole bien la variable.
 *
 * Les formulaires Meta sont immuables : on ne peut pas corriger, seulement recréer.
 *
 * Usage :
 *   node create-form.js --dry    montre la charge utile, ne crée rien
 *   node create-form.js          crée le formulaire
 */
const api = require('./lib/meta-api');

const DRY = process.argv.includes('--dry');

const QUESTIONS = [
  {
    type: 'CUSTOM',
    key: 'capital_depart',
    label: 'Quel capital de départ pouvez-vous consacrer à votre compte de trading ?',
    options: [
      { key: 'de_250_a_500', value: '250 € à 500 €' },
      { key: 'de_500_a_1000', value: '500 € à 1 000 €' },
      { key: 'plus_de_1000', value: 'Plus de 1 000 €' },
      { key: 'moins_de_250', value: "Moins de 250 € pour l'instant" },
    ],
  },
  { type: 'EMAIL' },
  { type: 'FULL_NAME' },
  { type: 'PHONE' },
];

(async () => {
  const pages = await api.getPages();
  const page = pages.find((p) => /agent/i.test(p.name)) || pages[0];
  console.log(`Page : ${page.name} (${page.id})`);

  const payload = {
    name: `CryptoMind - Qualification FR v2 (${new Date().toISOString().slice(0, 10)})`,
    locale: 'fr_FR',
    questions: QUESTIONS,
    privacy_policy: {
      url: 'https://crypto-mind.net/privacy',
      link_text: 'Politique de confidentialité',
    },
    follow_up_action_url: 'https://crypto-mind.net/',
    // Les deux réglages qui bridaient l'affichage et ajoutaient une étape :
    block_display_for_non_targeted_viewer: false,
    is_optimized_for_quality: false,
    question_page_custom_headline:
      'Vos coordonnées servent uniquement à vous recontacter au sujet de CryptoMind AI. Elles ne sont ni vendues ni partagées.',
    access_token: page.access_token,
  };

  console.log('\n--- Réglages ---');
  console.log(`  locale                 : ${payload.locale}   (avant : en_US)`);
  console.log(`  is_optimized_for_quality: ${payload.is_optimized_for_quality}   (avant : true)`);
  console.log(`  block_display_non_ciblé : ${payload.block_display_for_non_targeted_viewer}   (avant : true)`);
  console.log(`  questions               : ${QUESTIONS.length} (identiques à l'original)`);

  if (DRY) {
    console.log('\n(--dry : rien créé)');
    return;
  }

  const res = await api.post(`${page.id}/leadgen_forms`, payload);
  if (!res.id) throw new Error(`Création échouée : ${JSON.stringify(res).slice(0, 300)}`);
  console.log(`\n✅ Formulaire créé : ${res.id}`);

  const check = await api.get(res.id, {
    fields: 'id,name,status,locale,is_optimized_for_quality,block_display_for_non_targeted_viewer,questions',
    access_token: page.access_token,
  });
  console.log(`   nom     : ${check.name}`);
  console.log(`   statut  : ${check.status} | locale ${check.locale}`);
  console.log(`   intent  : ${check.is_optimized_for_quality} | bloque non-ciblé : ${check.block_display_for_non_targeted_viewer}`);
  console.log(`   questions : ${(check.questions || []).map((q) => q.type).join(', ')}`);
  console.log(`\n→ Rattacher à l'Angle C : node swap-form.js ${res.id}`);
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

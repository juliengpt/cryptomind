#!/usr/bin/env node
'use strict';
/**
 * Rattache un autre formulaire de lead à une annonce existante.
 *
 * Les créatifs Meta sont immuables : on en fabrique un nouveau, identique en tout point
 * sauf le `lead_gen_form_id`, puis on le monte sur l'annonce. Le texte, la vidéo, le titre
 * et surtout `degrees_of_freedom_spec` sont recopiés tels quels — ce dernier porte les
 * OPT_OUT qui empêchent Meta de réécrire le texte, péniblement calibré pour passer la revue
 * en verticale restreinte.
 *
 * ⚠️ Modifier un créatif peut relancer une revue Meta. C'est pour ça qu'on ne le fait que
 * sur UNE annonce à la fois.
 *
 * Usage :
 *   node swap-form.js <form_id> [--ad "Angle C"] [--dry]
 */
const api = require('./lib/meta-api');

const args = process.argv.slice(2);
const FORM_ID = args.find((a) => /^\d+$/.test(a));
const AD_MATCH = args.includes('--ad') ? args[args.indexOf('--ad') + 1] : 'Angle C';
const DRY = args.includes('--dry');

(async () => {
  if (!FORM_ID) throw new Error('Usage : node swap-form.js <form_id> [--ad "Angle C"] [--dry]');

  const ads = await api.getAds();
  const ad = ads.find((a) => a.name.includes(AD_MATCH));
  if (!ad) throw new Error(`Annonce introuvable : « ${AD_MATCH} » (${ads.map((a) => a.name).join(', ')})`);

  const detail = await api.get(ad.id, {
    fields: 'id,name,status,effective_status,creative{id,name,object_story_spec,degrees_of_freedom_spec}',
  });
  const old = detail.creative;
  const spec = JSON.parse(JSON.stringify(old.object_story_spec));

  const media = spec.video_data || spec.link_data;
  if (!media) throw new Error('Créatif sans video_data ni link_data — structure inattendue.');

  // Meta renvoie en lecture image_url ET image_hash, mais refuse les deux à la création
  // (ObjectStorySpecRedundant, subcode 1443051). On garde le hash, qui est la référence
  // stable ; l'URL est une vue signée et temporaire.
  if (media.image_hash && media.image_url) delete media.image_url;
  const cta = media.call_to_action;
  if (!cta || !cta.value) throw new Error("Créatif sans call_to_action — ce n'est pas une annonce à formulaire.");

  const previousForm = cta.value.lead_gen_form_id;
  if (previousForm === FORM_ID) {
    console.log(`L'annonce « ${detail.name} » utilise déjà le formulaire ${FORM_ID}. Rien à faire.`);
    return;
  }
  cta.value.lead_gen_form_id = FORM_ID;

  console.log(`Annonce   : ${detail.name} (${detail.id}) — ${detail.effective_status}`);
  console.log(`Créatif   : ${old.id}`);
  console.log(`Formulaire: ${previousForm} → ${FORM_ID}`);
  console.log(`CTA       : ${cta.type} (inchangé)`);
  console.log(`Anti-réécriture IA préservé : ${old.degrees_of_freedom_spec ? 'oui' : 'ABSENT ⚠️'}`);

  if (DRY) {
    console.log('\n(--dry : rien appliqué)');
    return;
  }

  const created = await api.post(`${api.acct()}/adcreatives`, {
    name: `${old.name} [form v2]`.slice(0, 100),
    object_story_spec: spec,
    degrees_of_freedom_spec: old.degrees_of_freedom_spec,
  });
  if (!created.id) throw new Error(`Créatif non créé : ${JSON.stringify(created).slice(0, 300)}`);
  console.log(`\n✓ Nouveau créatif : ${created.id}`);

  await api.post(ad.id, { creative: { creative_id: created.id } });
  console.log(`✓ Annonce mise à jour.`);

  const after = await api.get(ad.id, {
    fields: 'id,name,status,effective_status,creative{id,object_story_spec}',
  });
  const nowForm =
    ((after.creative.object_story_spec.video_data || after.creative.object_story_spec.link_data || {})
      .call_to_action || {}).value || {};
  console.log(`\n--- Après ---`);
  console.log(`  créatif    : ${after.creative.id}`);
  console.log(`  formulaire : ${nowForm.lead_gen_form_id}`);
  console.log(`  statut     : ${after.effective_status}`);
  if (/PENDING_REVIEW|IN_PROCESS/i.test(after.effective_status)) {
    console.log(`  ⏳ L'annonce repasse en revue Meta — normal après modification du créatif.`);
  }
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

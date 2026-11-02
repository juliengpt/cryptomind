#!/usr/bin/env node
'use strict';
/**
 * Validation des publicités par Telegram.
 *
 *   node pub-review.js --envoyer           soumet les créations en attente
 *   node pub-review.js --ecouter           traite les réponses (boucle courte, pour une tâche planifiée)
 *   node pub-review.js --etat              résumé des décisions
 *
 * Boucle voulue : j'envoie une création → tu valides ou tu refuses → si tu refuses,
 * tu dis pourquoi → la raison est consignée dans creatives/retours.md, que je relis
 * avant de produire la suivante. C'est le fichier de retours qui fait progresser les
 * créations, pas le fait de refuser.
 *
 * Le « catalogue » des créations est un simple fichier JSON : chaque entrée décrit un
 * visuel ou une vidéo, son texte d'annonce et son angle.
 */
const fs = require('fs');
const path = require('path');
const tg = require('./lib/telegram');

const ETAT = path.join(__dirname, 'state', 'revue.json');
const CATALOGUE = path.join(__dirname, 'creatives', 'catalogue.json');
const RETOURS = path.join(__dirname, 'creatives', 'retours.md');

const args = process.argv.slice(2);
const lire = (f, defaut) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return defaut; } };
const ecrire = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2)); };

const etatInitial = { offset: 0, creations: {}, enAttenteDeRaison: null };
const charger = () => ({ ...etatInitial, ...lire(ETAT, {}) });

/**
 * Telegram invalide un clic de plus d'une minute. Si l'accusé de réception échoue,
 * la décision reste valable : on ne perd pas le choix de l'utilisateur pour autant.
 */
const sansCasser = async (promesse, quoi) => {
  try { return await promesse; }
  catch (e) { console.log(`  (${quoi} ignoré : ${String(e.message).slice(0, 60)})`); return null; }
};

const echapper = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function clavier(id) {
  return [[
    { text: '✅ Valider', callback_data: `ok:${id}` },
    { text: '❌ Refuser', callback_data: `no:${id}` },
  ], [
    { text: '✏️ Une variante', callback_data: `var:${id}` },
  ]];
}

function legende(c) {
  return [
    `<b>${echapper(c.titre)}</b>`,
    `<i>Angle : ${echapper(c.angle)}</i>`,
    '',
    echapper(c.texte),
    '',
    `<code>${echapper(c.id)}</code>`,
  ].join('\n');
}

/** Ajoute un retour au fichier que je relis avant de créer la suite. */
function consigner(creation, decision, raison) {
  const ligne = [
    `## ${creation.id} — ${decision}`,
    `*${new Date().toISOString().slice(0, 16).replace('T', ' ')} — angle : ${creation.angle}*`,
    '',
    raison ? `**Raison :** ${raison}` : '_Validée._',
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(RETOURS), { recursive: true });
  if (!fs.existsSync(RETOURS)) {
    fs.writeFileSync(RETOURS,
      '# Retours sur les créations publicitaires\n\n' +
      'Écrit par pub-review.js à chaque décision. À relire **avant** de produire\n' +
      'de nouvelles créations : c\'est la mémoire de ce qui a été refusé et pourquoi.\n\n');
  }
  fs.appendFileSync(RETOURS, ligne + '\n');
}

async function envoyer() {
  const catalogue = lire(CATALOGUE, []);
  if (!catalogue.length) throw new Error(`Catalogue vide ou absent : ${CATALOGUE}`);
  const etat = charger();
  let envoyees = 0;

  for (const c of catalogue) {
    if (etat.creations[c.id]) continue;              // déjà soumise
    const fichier = path.resolve(__dirname, c.fichier);
    if (!fs.existsSync(fichier)) { console.log(`  ⚠ fichier absent : ${c.fichier}`); continue; }

    const opts = { reply_markup: { inline_keyboard: clavier(c.id) } };
    const msg = /\.(mp4|mov|webm)$/i.test(fichier)
      ? await tg.envoyerVideo(fichier, legende(c), opts)
      : await tg.envoyerPhoto(fichier, legende(c), opts);

    etat.creations[c.id] = {
      statut: 'en_attente', chat: msg.chat.id, message: msg.message_id,
      envoyee: new Date().toISOString(), angle: c.angle,
    };
    envoyees++;
    console.log(`  → ${c.id}`);
  }
  ecrire(ETAT, etat);
  console.log(envoyees ? `\n✓ ${envoyees} création(s) soumise(s).` : '\nRien de nouveau à soumettre.');
}

async function ecouter() {
  const etat = charger();
  const catalogue = lire(CATALOGUE, []);
  const parId = Object.fromEntries(catalogue.map((c) => [c.id, c]));
  const majs = await tg.lireMessages(etat.offset ? etat.offset + 1 : undefined, 20);

  for (const maj of majs) {
    etat.offset = maj.update_id;

    // Clic sur un bouton
    if (maj.callback_query) {
      const q = maj.callback_query;
      const [action, id] = String(q.data || '').split(':');
      const c = parId[id];
      if (!c) { await sansCasser(tg.repondreBouton(q.id, 'Création inconnue'), 'accusé'); continue; }

      if (action === 'ok') {
        etat.creations[id] = { ...etat.creations[id], statut: 'validee', decide: new Date().toISOString() };
        consigner(c, 'VALIDÉE', null);
        await sansCasser(tg.repondreBouton(q.id, 'Validée'), 'accusé');
        await sansCasser(tg.modifierClavier(q.message.chat.id, q.message.message_id, [[{ text: '✅ Validée', callback_data: 'rien' }]]), 'clavier');
      } else if (action === 'no') {
        etat.enAttenteDeRaison = { id, chat: q.message.chat.id };
        await sansCasser(tg.repondreBouton(q.id, 'Dis-moi pourquoi'), 'accusé');
        await tg.envoyerTexte(
          `❌ <b>${echapper(c.titre)}</b> refusée.\n\n` +
          `Réponds à ce message en expliquant ce qui ne va pas — c'est ce qui me permet ` +
          `de corriger la suivante.`,
          { chat: q.message.chat.id });
      } else if (action === 'var') {
        etat.creations[id] = { ...etat.creations[id], statut: 'variante_demandee' };
        await sansCasser(tg.repondreBouton(q.id, 'Variante notée'), 'accusé');
        consigner(c, 'VARIANTE DEMANDÉE', 'Variante demandée sans refus.');
        await tg.envoyerTexte(`✏️ Variante notée pour <b>${echapper(c.titre)}</b>.`, { chat: q.message.chat.id });
      }
      continue;
    }

    // Message texte : soit la raison d'un refus, soit une commande
    const m = maj.message;
    if (!m || !m.text) continue;
    const texte = m.text.trim();

    if (etat.enAttenteDeRaison && !texte.startsWith('/')) {
      const { id } = etat.enAttenteDeRaison;
      const c = parId[id];
      etat.creations[id] = { ...etat.creations[id], statut: 'refusee', raison: texte, decide: new Date().toISOString() };
      if (c) consigner(c, 'REFUSÉE', texte);
      etat.enAttenteDeRaison = null;
      await tg.envoyerTexte('Noté. J\'en tiens compte pour les prochaines.', { chat: m.chat.id });
      continue;
    }

    if (texte.startsWith('/nouveau')) {
      const brief = texte.replace(/^\/nouveau\s*/, '').trim();
      fs.appendFileSync(RETOURS, `## Demande\n*${new Date().toISOString().slice(0,16).replace('T',' ')}*\n\n${brief || '(sans précision)'}\n\n`);
      await tg.envoyerTexte('Demande enregistrée. Je prépare de nouvelles créations.', { chat: m.chat.id });
    } else if (texte.startsWith('/etat')) {
      await tg.envoyerTexte(resume(etat), { chat: m.chat.id });
    } else if (texte.startsWith('/start') || texte.startsWith('/aide')) {
      await tg.envoyerTexte(
        '<b>Validation des publicités</b>\n\n' +
        'Je t\'envoie chaque création avec trois boutons : valider, refuser, ou demander une variante.\n' +
        'Si tu refuses, écris la raison : elle est conservée et je m\'en sers pour la suite.\n\n' +
        '<code>/nouveau &lt;brief&gt;</code> — demander de nouvelles créations\n' +
        '<code>/etat</code> — où en sont les décisions',
        { chat: m.chat.id });
      if (!etat.chatConnu) { etat.chatConnu = m.chat.id; console.log(`Identifiant de discussion : ${m.chat.id}`); }
    }
  }
  ecrire(ETAT, etat);
  console.log(`${majs.length} message(s) traité(s).`);
}

function resume(etat = charger()) {
  const v = Object.values(etat.creations);
  const n = (s) => v.filter((x) => x.statut === s).length;
  return [
    `<b>Décisions</b>`,
    `✅ validées : ${n('validee')}`,
    `❌ refusées : ${n('refusee')}`,
    `✏️ variantes : ${n('variante_demandee')}`,
    `⏳ en attente : ${n('en_attente')}`,
  ].join('\n');
}

(async () => {
  if (args.includes('--envoyer')) return envoyer();
  if (args.includes('--ecouter')) return ecouter();
  if (args.includes('--etat')) return console.log(resume().replace(/<[^>]+>/g, ''));
  console.log('Usage : node pub-review.js --envoyer | --ecouter | --etat');
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});

'use strict';
/**
 * Client Telegram minimal, sans dépendance.
 *
 * Volontairement séparé des bots de BotTG : ceux-là tournent en production sur le
 * CRM, la distribution des leads et les paiements. Un bot dédié à la validation des
 * publicités ne doit pas pouvoir perturber ces flux, ni l'inverse.
 *
 * Les appels sortent en direct, sans le proxy FR : Telegram n'a aucune raison de
 * voir la même IP que Meta, et le proxy tombe régulièrement.
 */
const fs = require('fs');
const path = require('path');
const env = require('./env');

const BASE = 'https://api.telegram.org';

function config() {
  const cfg = env.load();
  const token = cfg.TELEGRAM_PUB_TOKEN;
  const chat = cfg.TELEGRAM_PUB_CHAT_ID;
  if (!token) throw new Error('TELEGRAM_PUB_TOKEN absent — voir pub-review.md');
  return { token, chat };
}

async function appel(methode, params = {}) {
  const { token } = config();
  const res = await fetch(`${BASE}/bot${token}/${methode}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram ${methode} : ${json.description || 'échec'}`);
  return json.result;
}

/** Envoi d'un fichier local : Telegram exige du multipart, construit à la main. */
async function envoyerFichier(methode, champ, fichier, params = {}) {
  const { token } = config();
  const limite = `----cn${Date.now().toString(16)}`;
  const morceaux = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    morceaux.push(Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n` +
      `${typeof v === 'object' ? JSON.stringify(v) : v}\r\n`));
  }
  morceaux.push(Buffer.from(
    `--${limite}\r\nContent-Disposition: form-data; name="${champ}"; ` +
    `filename="${path.basename(fichier)}"\r\nContent-Type: application/octet-stream\r\n\r\n`));
  morceaux.push(fs.readFileSync(fichier));
  morceaux.push(Buffer.from(`\r\n--${limite}--\r\n`));
  const corps = Buffer.concat(morceaux);

  const res = await fetch(`${BASE}/bot${token}/${methode}`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/form-data; boundary=${limite}`, 'Content-Length': corps.length },
    body: corps,
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram ${methode} : ${json.description || 'échec'}`);
  return json.result;
}

const chatParDefaut = () => config().chat;

const envoyerTexte = (texte, opts = {}) =>
  appel('sendMessage', { chat_id: opts.chat || chatParDefaut(), text: texte, parse_mode: 'HTML', ...opts });

const envoyerPhoto = (fichier, legende, opts = {}) =>
  envoyerFichier('sendPhoto', 'photo', fichier,
    { chat_id: opts.chat || chatParDefaut(), caption: legende, parse_mode: 'HTML', ...opts });

const envoyerVideo = (fichier, legende, opts = {}) =>
  envoyerFichier('sendVideo', 'video', fichier,
    { chat_id: opts.chat || chatParDefaut(), caption: legende, parse_mode: 'HTML', supports_streaming: true, ...opts });

/** Accuse réception d'un clic sur un bouton, sinon Telegram affiche un sablier. */
const repondreBouton = (id, texte) => appel('answerCallbackQuery', { callback_query_id: id, text: texte });

const modifierClavier = (chat, messageId, clavier) =>
  appel('editMessageReplyMarkup', { chat_id: chat, message_id: messageId, reply_markup: { inline_keyboard: clavier } });

/** `offset` : identifiant de la dernière mise à jour traitée, + 1. */
const lireMessages = (offset, timeout = 25) =>
  appel('getUpdates', { offset, timeout, allowed_updates: ['message', 'callback_query'] });

module.exports = {
  appel, envoyerTexte, envoyerPhoto, envoyerVideo,
  repondreBouton, modifierClavier, lireMessages, chatParDefaut, config,
};

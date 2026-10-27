'use strict';
/**
 * Chargeur de configuration : lit campaign-analyzer/.env (gitignoré).
 *
 * Volontairement sans dépendance externe — ce fichier est chargé par des tâches
 * planifiées Windows qui doivent démarrer même si node_modules bouge.
 */
const fs = require('fs');
const path = require('path');

const ENV_PATH = path.join(__dirname, '..', '.env');

function parse(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

let cached = null;

/**
 * Nom du profil client à superposer : `--client <nom>` ou la variable CLIENT.
 * Sans profil, le comportement est celui d'avant — les tâches planifiées existantes
 * ne changent pas.
 */
function clientName() {
  const i = process.argv.indexOf('--client');
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  return process.env.CLIENT || null;
}

/**
 * Renvoie la config fusionnée, du moins au plus prioritaire :
 *   .env  →  .env.<client>  →  process.env
 *
 * Un compte client a son propre token, sa propre Page, son propre compte publicitaire
 * et sa propre Sheet : mélanger les deux dans un seul .env finirait par écrire les
 * leads d'un client dans la feuille d'un autre.
 */
function load() {
  if (cached) return cached;
  let fileVals = {};
  if (fs.existsSync(ENV_PATH)) fileVals = parse(fs.readFileSync(ENV_PATH, 'utf8'));

  const client = clientName();
  if (client) {
    const clientPath = `${ENV_PATH}.${client}`;
    if (!fs.existsSync(clientPath)) {
      throw new Error(`Profil client introuvable : ${path.basename(clientPath)}`);
    }
    fileVals = { ...fileVals, ...parse(fs.readFileSync(clientPath, 'utf8')) };
  }

  cached = { ...fileVals, CLIENT_PROFILE: client || '' };
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && v !== '') cached[k] = v;
  }
  return cached;
}

/** Lit une clé, en échouant clairement si elle manque. */
function required(key) {
  const val = load()[key];
  if (!val) throw new Error(`Config manquante : ${key} (à définir dans campaign-analyzer/.env)`);
  return val;
}

/**
 * Met à jour des clés dans .env en préservant commentaires et ordre.
 * Utilisé pour persister le token Meta une fois généré.
 */
function update(patch) {
  // Avec un profil client actif, on écrit dans SON fichier : le token d'un client
  // n'a rien à faire dans le .env principal.
  const client = clientName();
  const target = client ? `${ENV_PATH}.${client}` : ENV_PATH;
  const lines = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').split(/\r?\n/) : [];
  const remaining = { ...patch };
  const next = lines.map((raw) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return raw;
    const eq = line.indexOf('=');
    if (eq === -1) return raw;
    const key = line.slice(0, eq).trim();
    if (key in remaining) {
      const val = remaining[key];
      delete remaining[key];
      return `${key}=${val}`;
    }
    return raw;
  });
  for (const [k, v] of Object.entries(remaining)) next.push(`${k}=${v}`);
  fs.writeFileSync(target, next.join('\n'), 'utf8');
  cached = null;
  return load();
}

module.exports = { load, required, update, clientName, ENV_PATH };

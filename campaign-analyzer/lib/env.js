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

/** Renvoie la config fusionnée (.env + process.env, process.env gagne). */
function load() {
  if (cached) return cached;
  let fileVals = {};
  if (fs.existsSync(ENV_PATH)) fileVals = parse(fs.readFileSync(ENV_PATH, 'utf8'));
  cached = { ...fileVals };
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
  const lines = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/) : [];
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
  fs.writeFileSync(ENV_PATH, next.join('\n'), 'utf8');
  cached = null;
  return load();
}

module.exports = { load, required, update, ENV_PATH };

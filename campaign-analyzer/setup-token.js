#!/usr/bin/env node
'use strict';
/**
 * Transforme un token court (1-2 h) en token longue durée (~60 j) et l'installe dans .env.
 *
 * Étape unique et manuelle du système : Meta exige un consentement humain pour
 * délivrer un token utilisateur. Une fois fait, `refresh-token.js` le renouvelle seul.
 *
 * Prérequis dans .env : META_APP_ID, META_APP_SECRET.
 *
 * Usage :
 *   node setup-token.js <token-court>
 *   node setup-token.js --check          vérifie le token déjà installé
 *   node setup-token.js --url            affiche l'URL de génération du token
 */
const env = require('./lib/env');
const api = require('./lib/meta-api');

const SCOPES = [
  'ads_management',
  'ads_read',
  'leads_retrieval',
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_ads',
  'business_management',
];

function explorerUrl(appId) {
  return (
    `https://developers.facebook.com/tools/explorer/?app_id=${appId}` +
    `&permissions=${SCOPES.join('%2C')}`
  );
}

function fmtDate(unix) {
  if (!unix) return 'jamais (token permanent)';
  return new Date(unix * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

async function check() {
  const cfg = env.load();
  if (!cfg.META_ACCESS_TOKEN) {
    console.error('Aucun META_ACCESS_TOKEN dans .env.');
    process.exit(1);
  }
  console.log('→ Diagnostic du token…\n');

  let info = null;
  if (cfg.META_APP_SECRET) {
    try {
      const dbg = await api.debugToken();
      info = dbg.data || {};
      console.log(`  Valide      : ${info.is_valid ? 'oui' : 'NON'}`);
      console.log(`  App         : ${info.app_id} (${info.application || '?'})`);
      console.log(`  Type        : ${info.type}`);
      console.log(`  Expire le   : ${fmtDate(info.expires_at)}`);
      console.log(`  Permissions : ${(info.scopes || []).join(', ') || '—'}`);
      const missing = SCOPES.filter((s) => !(info.scopes || []).includes(s));
      if (missing.length) console.log(`  ⚠️  Manquantes : ${missing.join(', ')}`);
    } catch (err) {
      console.log(`  (debug_token indisponible : ${err.message.slice(0, 80)})`);
    }
  }

  console.log('\n→ Accès réel au compte publicitaire…\n');
  const health = await api.healthCheck();
  console.log(`  Utilisateur : ${health.user.name} (${health.user.id})`);
  console.log(`  Compte pub  : ${health.account.name} (${health.account.id})`);
  console.log(`  Devise      : ${health.account.currency} | Fuseau : ${health.account.timezone_name}`);
  console.log(`  Statut      : ${health.account.account_status === 1 ? 'ACTIF' : health.account.account_status}`);
  console.log(`  Dépensé     : ${(Number(health.account.amount_spent) / 100).toFixed(2)} ${health.account.currency}`);
  console.log('\n✅ Le token fonctionne.');
  return info;
}

(async () => {
  // On retire « --client <nom> » avant de lire l'argument : sinon le nom du profil
  // serait pris pour le token court.
  const brut = process.argv.slice(2);
  const i = brut.indexOf('--client');
  if (i !== -1) brut.splice(i, 2);
  const arg = brut[0];
  const cfg = env.load();

  if (arg === '--url') {
    if (!cfg.META_APP_ID) throw new Error('META_APP_ID absent de .env');
    console.log(explorerUrl(cfg.META_APP_ID));
    return;
  }

  if (arg === '--check') {
    await check();
    return;
  }

  // --from-env : le token court a été déposé dans .env par explorer-token.js.
  // Évite de le faire transiter par la ligne de commande ou l'historique du shell.
  const shortToken = arg === '--from-env' ? cfg.META_SHORT_TOKEN : arg;
  if (arg === '--from-env' && !shortToken) {
    throw new Error('META_SHORT_TOKEN absent de .env — lance d’abord : node explorer-token.js');
  }

  if (!arg) {
    console.log('Usage : node setup-token.js <token-court> | --from-env\n');
    if (cfg.META_APP_ID) {
      console.log('Génère le token court ici, puis recolle-le :');
      console.log(`  ${explorerUrl(cfg.META_APP_ID)}\n`);
      console.log(`Permissions à cocher : ${SCOPES.join(', ')}`);
    }
    process.exit(1);
  }

  if (!cfg.META_APP_ID) throw new Error('META_APP_ID absent de .env');
  if (!cfg.META_APP_SECRET) {
    throw new Error(
      'META_APP_SECRET absent de .env.\n' +
        `  → https://developers.facebook.com/apps/${cfg.META_APP_ID}/settings/basic/ (bouton « Show »)`
    );
  }

  console.log('→ Échange du token court contre un token longue durée…');
  const res = await api.exchangeForLongLivedToken(shortToken.trim(), cfg.META_APP_ID, cfg.META_APP_SECRET);
  if (!res.access_token) throw new Error(`Échange échoué : ${JSON.stringify(res).slice(0, 200)}`);

  // expires_in absent = token sans expiration (rare pour un token utilisateur).
  const expiresAt = res.expires_in ? Math.floor(Date.now() / 1000) + Number(res.expires_in) : '';
  env.update({
    META_ACCESS_TOKEN: res.access_token,
    META_TOKEN_EXPIRES: expiresAt,
  });

  console.log(`✓ Token longue durée installé dans .env`);
  console.log(`  Expire le : ${expiresAt ? fmtDate(expiresAt) : 'jamais'}\n`);

  await check();
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});

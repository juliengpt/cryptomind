#!/usr/bin/env node
'use strict';
/**
 * Pilotage en ligne de commande des profils AdsPower.
 *
 * L'application AdsPower doit être ouverte.
 * L'identifiant du profil se lit dans sa fenêtre : son numéro (colonne « No. »)
 * ou son identifiant (colonne « Profile ID »). Le plan gratuit interdit de lister
 * les profils par l'API, il faut donc le donner à la main.
 *
 * Usage :
 *   node adspower.js status            l'API locale répond-elle
 *   node adspower.js active <id>       le profil est-il ouvert
 *   node adspower.js start <id> [url]  ouvre le profil, va sur l'url, affiche le titre
 *   node adspower.js stop <id>         ferme la fenêtre du profil
 */
const ads = require('./lib/adspower');

(async () => {
  const [cmd, id, url] = process.argv.slice(2);

  if (cmd === 'status') {
    console.log((await ads.status()) ? `✓ API AdsPower active (${ads.BASE})` : '❌ pas de réponse');
    return;
  }
  if (!cmd || !id) throw new Error('Usage : node adspower.js <status|active|start|stop> [id] [url]');

  if (cmd === 'active') {
    const d = await ads.active(id);
    console.log(d.status === 'Active' ? '✓ profil ouvert' : 'profil fermé');
    return;
  }
  if (cmd === 'stop') {
    await ads.stop(id);
    console.log('✓ profil fermé');
    return;
  }
  if (cmd === 'start') {
    const session = await ads.connect(id);
    console.log(`✓ profil ouvert (port ${session.infos.debug_port})`);
    if (url) {
      await session.page.goto(url, { timeout: 90000, waitUntil: 'domcontentloaded' });
      console.log(`✓ ${url}\n  titre : ${await session.page.title()}`);
    }
    // On se détache seulement : la fenêtre reste ouverte pour la suite du travail.
    await ads.disconnect(session);
    return;
  }
  throw new Error(`Commande inconnue : ${cmd}`);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.message).split('\n')[0].slice(0, 300)}`);
  process.exit(1);
});

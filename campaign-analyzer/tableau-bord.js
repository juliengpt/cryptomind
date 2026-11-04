#!/usr/bin/env node
'use strict';
/**
 * Rassemble les chiffres du tableau de bord Capital Nexus.
 *
 * Deux sources, parce qu'aucune ne suffit seule :
 *   - la Google Sheet, alimentee par Zapier, donne les leads reellement
 *     recuperables et leur statut d'appel. C'est la verite pour le client.
 *   - Ads Manager, lu dans le navigateur AdsPower, donne le budget, l'etat de
 *     diffusion et le cout par lead. L'API Marketing n'est PAS utilisable ici :
 *     le jeton du depot vise l'ancien compte Crypto-Mind, bloque depuis le
 *     25/08/2026, et l'application elle-meme est restreinte par Meta.
 *
 * Les deux divergent et c'est normal : Meta attribue avec du retard, et un lead
 * ecrit dans la feuille peut ne pas encore compter dans Ads Manager.
 *
 * Usage : node tableau-bord.js [dossier-de-sortie]
 */
const fs = require('fs');
const path = require('path');
const sheet = require('./lib/sheet');
const ads = require('./lib/adspower');

const PROFIL = process.env.ADSPOWER_PROFILE || 'k1id9dxg';
const COMPTE = '1213269786328068';
const ONGLETS = [
  { tab: 'Capital Nexus', marche: 'France' },
  { tab: 'Afrique', marche: 'Afrique francophone' },
  { tab: 'Belgique-Suisse', marche: 'Belgique / Suisse' },
];

/** Les leads de test laisses par les essais de formulaire ne comptent pas. */
const estTest = (nom, email) =>
  /test lead|dummy data/i.test(String(nom)) || /@meta\.com$/i.test(String(email));

/** « 2026-11-04 14:04:18 » ou un ISO : on ne garde que le jour. */
const jour = (v) => String(v || '').trim().slice(0, 10);

async function lireLeads() {
  const leads = [];
  for (const { tab, marche } of ONGLETS) {
    let v = [];
    try {
      v = await sheet.read(`'${tab}'!A1:T500`);
    } catch (e) {
      console.error(`  onglet ${tab} illisible : ${e.message}`);
      continue;
    }
    for (const l of v.slice(1)) {
      if (!String(l[0] || '').trim()) continue;
      if (estTest(l[3], l[4])) continue;
      leads.push({
        marche,
        jour: jour(l[1]),
        campagne: String(l[7] || '').trim() || '(non attribue)',
        annonce: String(l[9] || '').trim() || '(non attribue)',
        statut: String(l[17] || '').trim() || 'a traiter',
      });
    }
  }
  return leads;
}

/** Lit la grille des campagnes. Ads Manager n'expose pas de tableau propre :
 *  on reconstitue les lignes a partir du texte, ancre sur le nom de campagne. */
async function lireCampagnes(page) {
  await page.goto(
    `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${COMPTE}&date=2026-10-01_2026-12-31%2Cthis_month`,
    { waitUntil: 'domcontentloaded', timeout: 90000 }
  );
  await page.waitForTimeout(24000);

  return page.evaluate(() => {
    const texte = document.body.innerText;
    const bloc = texte.slice(texte.indexOf('Customize columns'));
    const noms = [...bloc.matchAll(/^(FR|BE-CH|AFR) \| [^\n]+$/gm)].map((m) => m[0].trim());
    const out = [];
    for (let i = 0; i < noms.length; i++) {
      const debut = bloc.indexOf(noms[i]) + noms[i].length;
      const fin = i + 1 < noms.length ? bloc.indexOf(noms[i + 1]) : bloc.length;
      const seg = bloc.slice(debut, fin);
      const etat = (seg.match(/\b(Active|Paused|In review|Processing|Preparing|Payment error|In draft|Not delivering)\b/) || [])[1] || 'inconnu';
      const leads = (seg.match(/\n\s*(\d[\d,]*)\s*\n\s*Leads? \(Form\)/) || [])[1];
      const cpl = (seg.match(/\$([\d.,]+)\s*\n\s*Per Lead \(Form\)/) || [])[1];
      const budget = (seg.match(/\$([\d.,]+)\s*\n\s*Daily/) || [])[1];
      out.push({
        campagne: noms[i],
        etat,
        leads_meta: leads ? Number(leads.replace(/,/g, '')) : null,
        cpl: cpl ? Number(cpl.replace(/,/g, '')) : null,
        budget_jour: budget ? Number(budget.replace(/,/g, '')) : null,
      });
    }
    return out;
  });
}

(async () => {
  const sortie = path.resolve(process.argv[2] || path.join(__dirname, 'state', 'tableau-bord'));
  fs.mkdirSync(sortie, { recursive: true });

  console.log('→ leads depuis la feuille…');
  const leads = await lireLeads();
  console.log(`  ${leads.length} leads reels`);

  console.log('→ campagnes depuis Ads Manager…');
  const session = await ads.connect(PROFIL);
  let campagnes = [];
  try {
    campagnes = await lireCampagnes(session.page);
  } finally {
    await ads.disconnect(session);
  }
  for (const c of campagnes) {
    console.log(`  ${c.campagne} | ${c.etat} | leads=${c.leads_meta ?? '-'} | cpl=${c.cpl ?? '-'} | budget=${c.budget_jour ?? '-'}`);
  }

  // Le montant depense n'est pas lisible dans la grille : on le deduit de
  // leads x cout par lead, exactement comme Meta le calcule.
  for (const c of campagnes) {
    c.depense = c.leads_meta && c.cpl ? Math.round(c.leads_meta * c.cpl * 100) / 100 : null;
  }

  const releve = new Date().toISOString();
  fs.writeFileSync(path.join(sortie, 'leads.json'), JSON.stringify(leads, null, 1));
  fs.writeFileSync(path.join(sortie, 'campagnes.json'), JSON.stringify(campagnes, null, 1));
  fs.writeFileSync(path.join(sortie, 'releve.json'), JSON.stringify([{ releve }], null, 1));
  console.log(`✓ ecrit dans ${sortie} (releve ${releve})`);
})().catch((e) => {
  console.error(`ERREUR: ${String(e.stack || e.message).split('\n').slice(0, 3).join('\n')}`);
  process.exit(1);
});

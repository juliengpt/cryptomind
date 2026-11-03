#!/usr/bin/env node
'use strict';
/**
 * Verse un export CSV du Leads Center dans l'onglet du client.
 *
 *   node importer-leads-csv.js <fichier.csv> --client capital-nexus
 *   node importer-leads-csv.js <fichier.csv> --client capital-nexus --dry
 *
 * Pourquoi cet outil : l'API Meta est coupée (compte développeur signalé), donc
 * collect-leads.js ne peut plus relever les leads tout seul. En attendant, on
 * exporte à la main depuis le Leads Center et ce script fait le reste.
 *
 * Il garde la seule chose qui compte vraiment : le dédoublonnage par identifiant
 * de lead en colonne A. On peut réimporter dix fois le même export sans créer un
 * seul doublon, ce qui évite d'appeler deux fois la même personne.
 */
const fs = require('fs');
const path = require('path');
const env = require('./lib/env');
const sheet = require('./lib/sheet');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const fichier = args.find((a) => !a.startsWith('--') && /\.csv$/i.test(a));

/** Normalise pour apparier un en-tête de CSV et un en-tête de colonne. */
const norm = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]/g, '');

/**
 * Lecture CSV à la main : les exports Meta contiennent des virgules et des
 * retours à la ligne dans les réponses libres, qu'un split() massacrerait.
 */
function lireCsv(texte) {
  const lignes = [];
  let champ = '';
  let ligne = [];
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') { champ += '"'; i++; }
        else entreGuillemets = false;
      } else champ += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === ',' || c === '\t') { ligne.push(champ); champ = ''; }
    else if (c === '\n') { ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; }
    else if (c !== '\r') champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes.filter((l) => l.some((x) => String(x).trim()));
}

/** Meta exporte parfois en UTF-16 : on le détecte par la marque d'ordre des octets. */
function lireFichier(p) {
  const buf = fs.readFileSync(p);
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').replace(/^﻿/, '');
  return buf.toString('utf8').replace(/^﻿/, '');
}

(async () => {
  if (!fichier) throw new Error('Usage : node importer-leads-csv.js <fichier.csv> --client <nom>');
  if (!fs.existsSync(fichier)) throw new Error(`fichier introuvable : ${fichier}`);

  const TAB = env.load().SHEET_TAB || 'Meta';
  const lignes = lireCsv(lireFichier(fichier));
  if (lignes.length < 2) throw new Error('export vide');

  const enTetesCsv = lignes[0];
  const leads = lignes.slice(1).map((l) => {
    const o = {};
    enTetesCsv.forEach((h, i) => { o[norm(h)] = (l[i] || '').trim(); });
    return o;
  });
  console.log(`Export : ${leads.length} lead(s), ${enTetesCsv.length} colonnes`);

  const enTetesFeuille = (await sheet.read(`${TAB}!A1:AD1`))[0] || [];
  if (!enTetesFeuille.length) throw new Error(`onglet « ${TAB} » sans en-têtes`);
  const dejaLa = new Set(
    (await sheet.read(`${TAB}!A2:A`)).map((r) => String(r[0] || '').trim()).filter(Boolean)
  );
  console.log(`Onglet « ${TAB} » : ${enTetesFeuille.length} colonnes, ${dejaLa.size} lead(s) déjà présent(s)`);

  const nouveaux = leads.filter((l) => l.id && !dejaLa.has(l.id));
  if (!nouveaux.length) {
    console.log('\n✓ Aucun nouveau lead — tout est déjà dans la feuille.');
    return;
  }

  // Les plus anciens d'abord : la feuille reste chronologique.
  nouveaux.sort((a, b) => String(a.createdtime).localeCompare(String(b.createdtime)));
  const rows = nouveaux.map((l) => enTetesFeuille.map((h) => l[norm(h)] ?? ''));

  console.log(`\n${nouveaux.length} nouveau(x) lead(s) :`);
  for (const l of nouveaux.slice(0, 10)) {
    console.log(`  ${String(l.createdtime).slice(0, 16)} | ${l.fullname || '?'} | ${l.email || '?'} | ${l.phonenumber || '?'}`);
  }
  if (nouveaux.length > 10) console.log(`  … et ${nouveaux.length - 10} autre(s)`);

  // Colonnes de la feuille qu'aucune colonne du CSV ne vient remplir.
  const orphelines = enTetesFeuille.filter((h) => h && !(norm(h) in leads[0]));
  if (orphelines.length) console.log(`\n(colonnes laissées vides : ${orphelines.join(', ')})`);

  if (DRY) { console.log('\n(--dry : rien écrit)'); return; }

  const res = await sheet.append(TAB, rows);
  const n = (res.updates && res.updates.updatedRows) || rows.length;
  console.log(`\n✅ ${n} ligne(s) écrite(s) dans « ${TAB} ».`);
})().catch((e) => {
  console.error(`\n❌ ${e.message}`);
  process.exit(1);
});

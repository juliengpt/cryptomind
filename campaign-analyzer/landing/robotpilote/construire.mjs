#!/usr/bin/env node
/* Construit robotpilote.com dans dist/ et, sur demande, le met en ligne avec la CLI Vercel.

     node construire.mjs                    construit seulement (contenu repris du site en ligne)
     node construire.mjs --deployer         construit puis déploie en préversion
     node construire.mjs --deployer --prod  construit puis déploie en production
     node construire.mjs --defaut           ignore le site en ligne et repart du contenu par défaut
     node construire.mjs --reinitialiser=a,b  remet ces champs à leur valeur par défaut (ex. description d'une image changée)

   Le contenu modifié dans /admin vit sur le site (/_cms/contenu.json, historique, photos).
   Il est rapatrié avant chaque construction : un déploiement depuis ce dossier ne l'écrase pas.
   Si le site ne répond pas, la construction s'arrête plutôt que de repartir du contenu par défaut. */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(ICI, 'source');
const DIST = path.join(ICI, 'dist');
const SITE = 'https://robotpilote.com';
const LIEN_VERCEL = { projectId: 'prj_PuzOfr6hn5kvey57RNd7wEH177aU', orgId: 'team_BTi6X7ZtIUyLaJHL05hhjA6S', projectName: 'robotpilote' };
const options = new Set(process.argv.slice(2));

const N = await import(pathToFileURL(path.join(SOURCE, '_cms', 'noyau.js')).href);
const gabarit = await fs.readFile(path.join(SOURCE, '_cms', 'gabarit.html'), 'utf8');

async function lireEnLigne(chemin) {
  const r = await fetch(`${SITE}${chemin}?t=${Date.now()}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${chemin} : erreur ${r.status}`);
  return chemin.endsWith('.json') ? r.json() : Buffer.from(await r.arrayBuffer());
}

// 1. Contenu : celui du site en ligne, sinon le contenu par défaut (premier déploiement).
let contenu, historique = [];
if (options.has('--defaut')) {
  contenu = N.contenuParDefaut();
} else {
  const enLigne = await lireEnLigne('/_cms/contenu.json');
  if (enLigne) {
    contenu = N.normaliser(enLigne);
    historique = (await lireEnLigne('/_cms/historique.json')) || [];
    console.log(`Contenu repris du site : version ${contenu.version} (${historique.length} versions dans l'historique).`);
  } else {
    contenu = N.contenuParDefaut();
    console.log('Pas encore de contenu en ligne : contenu par défaut.');
  }
}
const reinit = [...options].find((o) => o.startsWith('--reinitialiser='));
if (reinit) {
  const avant = JSON.parse(JSON.stringify(contenu));
  for (const cle of reinit.split('=')[1].split(',').filter(Boolean)) {
    if (cle.startsWith('image.')) {
      const nom = cle.slice(6);
      if (!N.IMAGES_DEFAUT[nom]) throw new Error('Image inconnue : ' + nom);
      contenu.images[nom] = { ...N.IMAGES_DEFAUT[nom] };
      console.log(`Image remise par défaut : ${nom}`);
      continue;
    }
    const d = N.CHAMPS.find((x) => x.cle === cle);
    if (!d) throw new Error('Champ inconnu : ' + cle);
    console.log(`Champ remis par défaut : ${cle}`);
    contenu.champs[cle] = d.defaut;
  }
  const resume = N.differences(avant, contenu).map((x) => x.libelle);
  if (resume.length && historique.length) {
    contenu = { ...contenu, version: contenu.version + 1, maj: new Date().toISOString() };
    historique = [{ version: contenu.version, date: contenu.maj, resume, contenu }, ...historique].slice(0, 25);
    console.log(`Nouvelle version ${contenu.version} : ${resume.join(', ')}`);
  }
}
if (!historique.length) historique = [{ version: contenu.version, date: new Date().toISOString(), resume: ['Version de départ'], contenu }];

// 2. Copie des fichiers sources.
await fs.rm(DIST, { recursive: true, force: true });
await fs.cp(SOURCE, DIST, { recursive: true });
await fs.copyFile(path.join(SOURCE, '_cms', 'noyau.js'), path.join(DIST, 'api', '_noyau.js'));
await fs.writeFile(path.join(DIST, 'api', '_gabarit.js'), `// Généré par construire.mjs depuis source/_cms/gabarit.html : ne pas modifier.\nexport default ${JSON.stringify(gabarit)};\n`);

// 3. Photos envoyées depuis l'admin (référencées par le contenu ou l'historique).
const medias = new Set([contenu, ...historique.map((h) => N.normaliser(h.contenu))].flatMap(N.imagesUtilisees).filter((c) => c.startsWith('medias/')));
for (const chemin of medias) {
  const octets = await lireEnLigne('/' + chemin);
  if (!octets) throw new Error(`Photo introuvable sur le site : ${chemin}`);
  await fs.mkdir(path.dirname(path.join(DIST, chemin)), { recursive: true });
  await fs.writeFile(path.join(DIST, chemin), octets);
}
if (medias.size) console.log(`${medias.size} photo(s) rapatriée(s).`);

// 4. Page, contenu, historique.
await fs.writeFile(path.join(DIST, 'index.html'), N.rendrePage(gabarit, contenu));
await fs.writeFile(path.join(DIST, '_cms', 'contenu.json'), JSON.stringify(contenu, null, 1));
await fs.writeFile(path.join(DIST, '_cms', 'historique.json'), JSON.stringify(historique));

// 5. Manifeste : chaque fichier déployé et son empreinte SHA-1 (celle qu'utilise Vercel).
async function lister(dossier, prefixe = '') {
  const out = [];
  for (const e of await fs.readdir(dossier, { withFileTypes: true })) {
    const rel = prefixe + e.name;
    if (rel === '.vercel' || rel === '_cms/manifeste.json') continue;
    if (e.isDirectory()) out.push(...await lister(path.join(dossier, e.name), rel + '/'));
    else out.push(rel);
  }
  return out;
}
const fichiers = {};
for (const rel of (await lister(DIST)).sort()) {
  const octets = await fs.readFile(path.join(DIST, rel));
  fichiers[rel] = { sha: crypto.createHash('sha1').update(octets).digest('hex'), taille: octets.length };
}
await fs.writeFile(path.join(DIST, '_cms', 'manifeste.json'), JSON.stringify({ version: contenu.version, fichiers }, null, 1));
console.log(`dist/ prêt : ${Object.keys(fichiers).length + 1} fichiers.`);

// 6. Déploiement.
if (options.has('--deployer')) {
  await fs.mkdir(path.join(DIST, '.vercel'), { recursive: true });
  await fs.writeFile(path.join(DIST, '.vercel', 'project.json'), JSON.stringify(LIEN_VERCEL));
  const commande = `vercel deploy --yes${options.has('--prod') ? ' --prod' : ''}`;
  console.log(`> ${commande}`);
  execSync(commande, { cwd: DIST, stdio: 'inherit' });
}

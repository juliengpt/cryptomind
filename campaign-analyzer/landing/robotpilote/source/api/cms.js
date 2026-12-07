/* Fonction de l'administration de robotpilote.com (POST /api/cms).

   Actions (toutes exigent le mot de passe) :
     connexion       → vérifie le mot de passe
     tester-adresse  → appelle l'adresse de réception du formulaire (script Google) et dit si elle répond
     publier         → valide le contenu, refait index.html et crée un déploiement de production
     etat            → suit ce déploiement jusqu'à sa mise en ligne

   Variables d'environnement (projet Vercel « robotpilote », environnement Production) :
     ADMIN_MOT_DE_PASSE  mot de passe de l'administration, 12 caractères au moins
     VERCEL_TOKEN        jeton Vercel limité à l'équipe, utilisé pour publier
   Facultatives, pour les essais : CMS_SITE (site lu comme version en ligne), CMS_CIBLE=preview.

   Publier = nouveau déploiement qui reprend tous les fichiers en ligne (par leur empreinte,
   listés dans /_cms/manifeste.json) et ne remplace que index.html, le contenu, l'historique,
   le manifeste et les photos envoyées. Le site reste 100 % statique. */

import crypto from 'node:crypto';
import * as N from './_noyau.js';
import GABARIT from './_gabarit.js';

const EQUIPE = 'team_BTi6X7ZtIUyLaJHL05hhjA6S';
const PROJET = 'prj_PuzOfr6hn5kvey57RNd7wEH177aU';
const NOM_PROJET = 'robotpilote';
const API = 'https://api.vercel.com';
const SITE = (process.env.CMS_SITE || 'https://robotpilote.com').replace(/\/+$/, '');
const CIBLE = process.env.CMS_CIBLE === 'preview' ? undefined : 'production';
const HISTORIQUE_MAX = 25;
const MEDIAS_MAX = 4;
const MEDIA_OCTETS_MAX = 3_000_000;

class Refus extends Error {
  constructor(statut, code, message, extra = {}) { super(message); this.statut = statut; this.code = code; this.extra = extra; }
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (x) => crypto.createHash('sha256').update(String(x ?? '')).digest();
const egal = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new Refus(405, 'methode', 'Méthode non autorisée.');
    let corps;
    try { corps = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { corps = null; }
    if (!corps || typeof corps !== 'object') throw new Refus(400, 'requete', 'Requête illisible.');

    const mdp = process.env.ADMIN_MOT_DE_PASSE || '';
    if (!mdp) throw new Refus(503, 'configuration', 'L’administration n’est pas encore activée.', { manque: manquants() });
    if (mdp.length < 12) throw new Refus(503, 'configuration', 'Le mot de passe enregistré sur Vercel fait moins de 12 caractères.', { manque: ['ADMIN_MOT_DE_PASSE'], court: true });
    if (!egal(corps.motDePasse, mdp)) { await pause(1000); throw new Refus(401, 'mot_de_passe', 'Mot de passe incorrect.'); }

    let reponse;
    switch (corps.action) {
      case 'connexion': reponse = { ok: true, publication: !!process.env.VERCEL_TOKEN, manque: manquants() }; break;
      case 'tester-adresse': reponse = await testerAdresse(corps.adresse); break;
      case 'publier': reponse = await publier(corps); break;
      case 'etat': reponse = await etat(corps.id); break;
      default: throw new Refus(400, 'action', 'Action inconnue.');
    }
    res.status(200).json(reponse);
  } catch (e) {
    if (e instanceof Refus) return res.status(e.statut).json({ erreur: e.code, message: e.message, ...e.extra });
    console.error(e);
    res.status(500).json({ erreur: 'interne', message: 'Erreur inattendue : ' + (e?.message || e) });
  }
}

function manquants() {
  return ['ADMIN_MOT_DE_PASSE', 'VERCEL_TOKEN'].filter((k) => !process.env[k]);
}

function jeton() {
  const j = process.env.VERCEL_TOKEN;
  if (!j) throw new Refus(503, 'jeton', 'La publication n’est pas encore activée : le jeton Vercel manque.', { manque: ['VERCEL_TOKEN'] });
  return j;
}

/* ---------- Adresse de réception du formulaire ---------- */

async function testerAdresse(adresse) {
  adresse = String(adresse || '').trim();
  if (!adresse) return { statut: 'vide' };
  if (!N.RE_ADRESSE.test(adresse)) return { statut: 'invalide' };
  // Un appel GET sur Zapier déclencherait le Zap : on ne teste que les scripts Google.
  if (!adresse.startsWith('https://script.google.com/')) return { statut: 'non-teste' };
  try {
    const r = await fetch(adresse, { redirect: 'follow', signal: AbortSignal.timeout(10000) });
    return { statut: r.ok ? 'ok' : 'refus', code: r.status };
  } catch {
    return { statut: 'injoignable' };
  }
}

/* ---------- Publication ---------- */

async function lireSite(chemin, siAbsent) {
  let r;
  try { r = await fetch(`${SITE}${chemin}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) }); }
  catch { throw new Refus(502, 'lecture', `Le site ne répond pas (${chemin}).`); }
  if (r.status === 404 && siAbsent !== undefined) return siAbsent;
  if (!r.ok) throw new Refus(502, 'lecture', `Impossible de lire ${chemin} sur le site (erreur ${r.status}).`);
  return r.json();
}

async function vercel(methode, chemin, corps) {
  let r;
  try {
    r = await fetch(API + chemin, {
      method: methode,
      headers: { Authorization: `Bearer ${jeton()}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) },
      body: corps ? JSON.stringify(corps) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch { throw new Refus(502, 'vercel', 'Vercel ne répond pas. Réessayez dans un instant.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || `erreur ${r.status}`;
    if (r.status === 401 || r.status === 403) throw new Refus(503, 'jeton', `Vercel refuse le jeton (${msg}). Il a peut-être expiré : créez-en un nouveau.`);
    throw new Refus(502, 'vercel', `Vercel a refusé la publication : ${msg}`);
  }
  return j;
}

async function envoyerFichier(contenu) {
  const sha = crypto.createHash('sha1').update(contenu).digest('hex');
  let r;
  try {
    r = await fetch(`${API}/v2/files?teamId=${EQUIPE}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/octet-stream', 'x-vercel-digest': sha },
      body: contenu,
      signal: AbortSignal.timeout(20000),
    });
  } catch { throw new Refus(502, 'vercel', 'Envoi d’un fichier vers Vercel impossible. Réessayez.'); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) throw new Refus(503, 'jeton', 'Vercel refuse le jeton. Il a peut-être expiré : créez-en un nouveau.');
    throw new Refus(502, 'vercel', `Envoi d’un fichier refusé par Vercel : ${j?.error?.message || r.status}`);
  }
  return { sha, taille: contenu.length };
}

function lireMedia(m) {
  if (!m || typeof m !== 'object' || !N.RE_MEDIA.test(String(m.chemin))) throw new Refus(400, 'media', 'Nom de photo invalide.');
  const octets = Buffer.from(String(m.base64 || ''), 'base64');
  if (!octets.length) throw new Refus(400, 'media', 'Photo vide.');
  if (octets.length > MEDIA_OCTETS_MAX) throw new Refus(400, 'media', 'Photo trop lourde (3 Mo au maximum).');
  const webp = octets.subarray(0, 4).toString('latin1') === 'RIFF' && octets.subarray(8, 12).toString('latin1') === 'WEBP';
  const jpeg = octets[0] === 0xff && octets[1] === 0xd8 && octets[2] === 0xff;
  if (!(m.chemin.endsWith('.webp') ? webp : jpeg)) throw new Refus(400, 'media', 'Le fichier envoyé n’est pas une photo valide.');
  return [m.chemin, octets];
}

async function publier(corps) {
  jeton();
  let contenu;
  try { contenu = N.normaliser(corps.contenu, { strict: true }); }
  catch (e) { throw new Refus(400, 'contenu', e.message); }

  const [enLigne, manifeste, historique] = await Promise.all([
    lireSite('/_cms/contenu.json'),
    lireSite('/_cms/manifeste.json'),
    lireSite('/_cms/historique.json', []),
  ]);
  const base = Number(corps.base);
  if (enLigne.version !== base) {
    throw new Refus(409, 'conflit', 'Le site a été publié depuis un autre appareil pendant que vous travailliez.', { version: enLigne.version });
  }

  const fichiers = new Map(Object.entries(manifeste?.fichiers || {}));
  if (!fichiers.has('index.html') || !fichiers.has('api/cms.js')) throw new Refus(502, 'manifeste', 'Liste des fichiers du site incomplète : publication annulée par sécurité.');

  const medias = Array.isArray(corps.medias) ? corps.medias : [];
  if (medias.length > MEDIAS_MAX) throw new Refus(400, 'media', 'Trop de photos dans une seule publication.');
  const nouveaux = new Map(medias.map(lireMedia));
  const utilisees = N.imagesUtilisees(contenu);
  for (const chemin of utilisees) {
    if (!fichiers.has(chemin) && !nouveaux.has(chemin)) throw new Refus(400, 'media', `Photo introuvable : ${chemin}. Choisissez-la de nouveau.`);
  }

  const version = base + 1;
  const date = new Date().toISOString();
  const publie = { ...contenu, version, maj: date };
  const resume = N.differences(enLigne, publie).map((d) => d.libelle);
  const hist = [{ version, date, resume, contenu: publie }, ...(Array.isArray(historique) ? historique : [])].slice(0, HISTORIQUE_MAX);

  const aEnvoyer = [
    ['index.html', Buffer.from(N.rendrePage(GABARIT, publie))],
    ['_cms/contenu.json', Buffer.from(JSON.stringify(publie, null, 1))],
    ['_cms/historique.json', Buffer.from(JSON.stringify(hist))],
    ...[...nouveaux].filter(([chemin]) => utilisees.includes(chemin)),
  ];
  const envoyes = await Promise.all(aEnvoyer.map(([, octets]) => envoyerFichier(octets)));
  aEnvoyer.forEach(([chemin], i) => fichiers.set(chemin, envoyes[i]));

  fichiers.delete('_cms/manifeste.json');
  const liste = Object.fromEntries([...fichiers].sort(([a], [b]) => a.localeCompare(b)));
  const manif = await envoyerFichier(Buffer.from(JSON.stringify({ version, fichiers: liste }, null, 1)));

  const deploiement = await vercel('POST', `/v13/deployments?teamId=${EQUIPE}&skipAutoDetectionConfirmation=1`, {
    name: NOM_PROJET,
    project: PROJET,
    target: CIBLE,
    files: [
      ...Object.entries(liste).map(([file, f]) => ({ file, sha: f.sha, size: f.taille })),
      { file: '_cms/manifeste.json', sha: manif.sha, size: manif.taille },
    ],
    meta: { source: 'admin', version: String(version) },
  });
  return { id: deploiement.id, version, etat: deploiement.readyState };
}

async function etat(id) {
  if (!/^dpl_[A-Za-z0-9]+$/.test(String(id))) throw new Refus(400, 'id', 'Identifiant de publication invalide.');
  const d = await vercel('GET', `/v13/deployments/${id}?teamId=${EQUIPE}`);
  const pret = d.readyState === 'READY';
  return { etat: d.readyState, enLigne: pret && (CIBLE ? d.aliasAssigned !== false && !!d.aliasAssigned : true), url: d.url, message: d.errorMessage || '' };
}

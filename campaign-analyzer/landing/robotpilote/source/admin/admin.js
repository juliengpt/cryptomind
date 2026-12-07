/* Administration de robotpilote.com.
   Aperçu modifiable en direct, panneau de champs, brouillon gardé dans le navigateur,
   publication en un clic. Champs, limites et rendu viennent du noyau partagé avec la
   fonction de publication : ce que montre l'aperçu est ce qui sera publié. */

import * as N from '/_cms/noyau.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clone = (x) => JSON.parse(JSON.stringify(x));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const sansAccents = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const API = '/api/cms';
const CLE_MDP = 'rp-admin-mdp';
const CLE_BROUILLON = 'rp-admin-brouillon';
const LARGEUR_ORDINATEUR = 1280;
const LARGEUR_TELEPHONE = 390;

const etat = {
  mdp: '',
  gabarit: '',
  enLigne: null,      // contenu publié
  brouillon: null,    // contenu en cours de modification
  historique: [],
  medias: new Map(),  // chemin → { blob, url } (photos pas encore publiées)
  publicationActive: false,
  selection: null,
  onglet: 'textes',
  appareil: 'ordinateur',
  merci: false,
  publication: false,
  doc: null,
  ouverts: new Set(['hero']),
};

/* ---------- Petits outils ---------- */

function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // chaînes fixes uniquement (icônes)
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of enfants.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const ICONES = {
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  clic: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 9l11 4-5 2-2 5z"/><path d="M4 4l2.5 2.5M9 2v3M2 9h3"/></svg>',
  fermer: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  fleche: '<svg class="fleche" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  haut: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
  bas: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  poubelle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  cadenas: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  ok: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>',
  alerte: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>',
};

let minuterieToast;
function toast(message, genre = '') {
  const t = $('#toast');
  t.textContent = message;
  t.className = 'on ' + genre;
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(() => { t.className = genre; }, genre === 'erreur' ? 6500 : 3800);
}

async function appeler(action, donnees = {}) {
  let r;
  try {
    r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, motDePasse: etat.mdp, ...donnees }) });
  } catch {
    const e = new Error('Pas de connexion internet ?'); e.code = 'reseau'; throw e;
  }
  let j = {};
  try { j = await r.json(); } catch { /* réponse vide */ }
  if (!r.ok) {
    const e = new Error(j.message || `Erreur ${r.status}`);
    Object.assign(e, { code: j.erreur, statut: r.status, donnees: j });
    throw e;
  }
  return j;
}

async function lirePublic(chemin, json = true) {
  const r = await fetch(`${chemin}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${chemin} : erreur ${r.status}`);
  return json ? r.json() : r.text();
}

const blobEnBase64 = (blob) => new Promise((ok, ko) => {
  const fr = new FileReader();
  fr.onload = () => ok(String(fr.result).split(',')[1]);
  fr.onerror = ko;
  fr.readAsDataURL(blob);
});
const blobEnDataUrl = (blob) => new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = ko; fr.readAsDataURL(blob); });
function dataUrlEnBlob(url) {
  const [tete, donnees] = url.split(',');
  const type = /data:([^;]+)/.exec(tete)?.[1] || 'application/octet-stream';
  const octets = Uint8Array.from(atob(donnees), (c) => c.charCodeAt(0));
  return new Blob([octets], { type });
}

/* ---------- Démarrage et connexion ---------- */

async function demarrer() {
  try {
    const [gabarit, contenu, historique] = await Promise.all([
      lirePublic('/_cms/gabarit.html', false),
      lirePublic('/_cms/contenu.json'),
      lirePublic('/_cms/historique.json').catch(() => []),
    ]);
    etat.gabarit = gabarit;
    etat.enLigne = N.normaliser(contenu);
    etat.historique = Array.isArray(historique) ? historique : [];
  } catch (e) {
    $('#chargement').textContent = 'Impossible de charger le site : ' + e.message;
    return;
  }
  $('#chargement').hidden = true;

  const memorise = sessionStorage.getItem(CLE_MDP);
  if (memorise) {
    etat.mdp = memorise;
    try { return ouvrir(await appeler('connexion')); }
    catch (e) {
      if (e.code === 'configuration') return afficherConfig(e.donnees);
      sessionStorage.removeItem(CLE_MDP);
    }
  }
  afficherConnexion();
}

function afficherConnexion() {
  $('#connexion').hidden = false;
  $('#config').hidden = true;
  $('#form-connexion').hidden = false;
  $('#mdp').focus();
}

$('#voir-mdp').addEventListener('click', (e) => {
  const champ = $('#mdp');
  const visible = champ.type === 'password';
  champ.type = visible ? 'text' : 'password';
  e.currentTarget.textContent = visible ? 'Masquer' : 'Afficher';
  e.currentTarget.setAttribute('aria-pressed', String(visible));
});

$('#form-connexion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const bouton = $('#bouton-connexion');
  const erreur = $('#erreur-connexion');
  erreur.textContent = '';
  etat.mdp = $('#mdp').value;
  bouton.disabled = true;
  bouton.textContent = 'Vérification…';
  try {
    const infos = await appeler('connexion');
    sessionStorage.setItem(CLE_MDP, etat.mdp);
    ouvrir(infos);
  } catch (err) {
    if (err.code === 'configuration') return afficherConfig(err.donnees);
    erreur.textContent = err.code === 'mot_de_passe' ? 'Mot de passe incorrect.' : err.message;
    $('#mdp').select();
  } finally {
    bouton.disabled = false;
    bouton.textContent = 'Se connecter';
  }
});

function etapesConfig(manque, court) {
  const etapes = [];
  if (manque.includes('VERCEL_TOKEN')) {
    etapes.push(h('li', {}, 'Créez un jeton sur ', h('a', { href: 'https://vercel.com/account/settings/tokens', target: '_blank', rel: 'noopener' }, 'vercel.com › Account Settings › Tokens'),
      ' : nom « admin robotpilote », portée « juliengpt’s projects », expiration 1 an. Copiez-le.'));
  }
  etapes.push(h('li', {}, 'Ouvrez ', h('a', { href: 'https://vercel.com/juliengpts-projects/robotpilote/settings/environment-variables', target: '_blank', rel: 'noopener' }, 'le projet robotpilote › Settings › Environment Variables'),
    ' et ajoutez, pour l’environnement Production :',
    h('ul', { style: 'margin:8px 0 0;padding-left:18px;display:grid;gap:4px' },
      manque.includes('VERCEL_TOKEN') ? h('li', {}, h('code', {}, 'VERCEL_TOKEN'), ' : le jeton copié ;') : null,
      manque.includes('ADMIN_MOT_DE_PASSE') ? h('li', {}, h('code', {}, 'ADMIN_MOT_DE_PASSE'), court ? ' : un mot de passe plus long, 12 caractères au moins.' : ' : le mot de passe de votre choix, 12 caractères au moins.') : null)));
  etapes.push(h('li', {}, 'Dans l’onglet Deployments, ouvrez le menu ⋯ du dernier déploiement et choisissez « Redeploy ». Rechargez ensuite cette page.'));
  return etapes;
}

function afficherConfig(donnees = {}) {
  $('#chargement').hidden = true;
  $('#connexion').hidden = false;
  $('#form-connexion').hidden = true;
  $('#config').hidden = false;
  const manque = donnees.manque?.length ? donnees.manque : ['ADMIN_MOT_DE_PASSE'];
  $('#config-intro').textContent = donnees.court
    ? 'Le mot de passe enregistré est trop court. Remplacez-le, puis redéployez.'
    : 'L’administration a besoin d’un mot de passe et d’un jeton Vercel, enregistrés dans les réglages du projet. Comptez trois minutes.';
  $('#config-etapes').replaceChildren(...etapesConfig(manque, donnees.court));
}

function ouvrir(infos) {
  $('#connexion').hidden = true;
  $('#app').hidden = false;
  etat.publicationActive = !!infos.publication;
  restaurerBrouillon();
  construireListe();
  afficherOnglet('textes');
  afficherEdition();
  majCompteur();
  rendreApercu();
  ajusterCadre();
  verifierAdresse();
  if (!etat.publicationActive) {
    alerte('rouge', 'La publication n’est pas encore activée : le jeton Vercel manque. Vos modifications sont gardées dans ce navigateur en attendant.', 'Comment faire', () => montrerAideJeton());
  }
}

function montrerAideJeton() {
  const d = $('#d-publier');
  $('#d-titre').textContent = 'Activer la publication';
  $('#d-sous').textContent = 'Le site a besoin d’un jeton Vercel pour se mettre à jour.';
  $('#d-corps').replaceChildren(h('ol', { style: 'margin:0;padding-left:20px;display:grid;gap:10px' }, ...etapesConfig(['VERCEL_TOKEN'], false)));
  $('#d-pied').replaceChildren(h('button', { class: 'bouton sombre', type: 'button', onclick: () => d.close() }, 'Compris'));
  d.showModal();
}

/* ---------- Bandeau d'alerte ---------- */

const alertes = new Map();
function alerte(genre, texte, action, surAction, cle = 'principale') {
  if (!texte) alertes.delete(cle); else alertes.set(cle, { genre, texte, action, surAction });
  const zone = $('#alerte');
  zone.hidden = !alertes.size;
  zone.replaceChildren(...[...alertes.values()].map((a) => h('div', { class: 'alerte ' + (a.genre || '') },
    h('span', { html: ICONES.alerte }), h('span', {}, a.texte),
    a.action ? h('button', { class: 'bouton petit', type: 'button', onclick: a.surAction }, a.action) : null)));
}

/* ---------- Brouillon (gardé dans le navigateur) ---------- */

let minuterieBrouillon;
function sauverBrouillon() {
  clearTimeout(minuterieBrouillon);
  minuterieBrouillon = setTimeout(async () => {
    const n = N.differences(etat.enLigne, etat.brouillon).length;
    if (!n) { localStorage.removeItem(CLE_BROUILLON); return; }
    const medias = {};
    for (const chemin of N.imagesUtilisees(etat.brouillon)) {
      const m = etat.medias.get(chemin);
      if (m) medias[chemin] = await blobEnDataUrl(m.blob);
    }
    try {
      localStorage.setItem(CLE_BROUILLON, JSON.stringify({ base: etat.enLigne, brouillon: etat.brouillon, medias, date: Date.now() }));
    } catch {
      toast('Ce navigateur ne peut pas garder le brouillon (photo trop lourde ?). Publiez avant de fermer la page.', 'erreur');
    }
  }, 350);
}

/** Reporte les changements faits sur « ancienne » vers une base plus récente. */
function reporter(ancienne, brouillon, nouvelle) {
  const r = clone(nouvelle);
  for (const d of N.CHAMPS) if (ancienne.champs[d.cle] !== brouillon.champs[d.cle]) r.champs[d.cle] = brouillon.champs[d.cle];
  if (JSON.stringify(ancienne.faq) !== JSON.stringify(brouillon.faq)) r.faq = clone(brouillon.faq);
  for (const k of Object.keys(brouillon.images)) if (JSON.stringify(ancienne.images[k]) !== JSON.stringify(brouillon.images[k])) r.images[k] = clone(brouillon.images[k]);
  return r;
}

function restaurerBrouillon() {
  etat.brouillon = clone(etat.enLigne);
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CLE_BROUILLON) || 'null'); } catch { /* brouillon illisible */ }
  if (!s?.brouillon) return;
  for (const [chemin, url] of Object.entries(s.medias || {})) {
    try { const blob = dataUrlEnBlob(url); etat.medias.set(chemin, { blob, url: URL.createObjectURL(blob) }); } catch { /* photo perdue */ }
  }
  const base = N.normaliser(s.base);
  const brouillon = N.normaliser(s.brouillon);
  etat.brouillon = base.version === etat.enLigne.version ? { ...brouillon, version: etat.enLigne.version } : reporter(base, brouillon, etat.enLigne);
  const n = N.differences(etat.enLigne, etat.brouillon).length;
  if (n) setTimeout(() => toast(`Brouillon retrouvé : ${pluriel(n, 'modification non publiée', 'modifications non publiées')}.`), 600);
}

/* ---------- Aperçu ---------- */

const STYLE_EDITION = `
[data-cms]{cursor:text;outline:1.5px dashed transparent;outline-offset:3px;border-radius:3px;transition:outline-color .12s,background-color .12s;-webkit-user-modify:read-write}
body.cms-survol [data-cms]:hover{outline-color:rgba(255,157,46,.95)}
[data-cms].cms-modifie{outline-color:rgba(59,130,246,.8)}
[data-cms].cms-actif,[data-cms]:focus{outline:2px solid #ff9d2e!important;outline-offset:3px;background-color:rgba(255,157,46,.14)}
[data-cms].cms-trop-long{outline:2px solid #e5484d!important;background-color:rgba(229,72,77,.12)}
[data-cms]:empty::before{content:"(vide)";opacity:.5;font-style:italic;font-weight:500}
[data-cms-verrou]{cursor:not-allowed}
body.cms-survol [data-cms-verrou]:hover{outline:1.5px dashed #94a3b8;outline-offset:3px}
.cms-photo{position:absolute;right:16px;top:16px;z-index:3;display:inline-flex;align-items:center;gap:8px;padding:10px 15px;border:0;border-radius:999px;background:rgba(10,15,30,.86);color:#fff;font:700 14px/1 "Jakarta",system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 24px -10px rgba(0,0,0,.7)}
.cms-photo:hover{background:#ff9d2e;color:#111}
.hero-photo .cms-photo{left:10px;right:auto;top:10px;padding:8px 12px;font-size:13px}
.sticky{pointer-events:auto}
.si-vide-masque:empty{display:block!important}
`;

function urlsMedias() {
  const o = {};
  for (const [chemin, m] of etat.medias) o[chemin] = m.url;
  return o;
}

function rendreApercu() {
  const iframe = $('#apercu');
  const y = etat.doc?.defaultView?.scrollY || 0;
  let html;
  try { html = N.rendrePage(etat.gabarit, etat.brouillon, { apercu: true, medias: urlsMedias() }); }
  catch (e) { toast('Aperçu impossible : ' + e.message, 'erreur'); return; }
  iframe.onload = () => {
    etat.doc = iframe.contentDocument;
    brancher(etat.doc);
    etat.doc.defaultView.scrollTo({ top: y, behavior: 'instant' });
  };
  iframe.srcdoc = html;
}

function brancher(doc) {
  const style = doc.createElement('style');
  style.textContent = STYLE_EDITION;
  doc.head.append(style);
  doc.body.classList.add('cms-survol');

  for (const el of doc.querySelectorAll('[data-cms]')) {
    el.contentEditable = 'true';
    el.spellcheck = true;
  }
  for (const img of doc.querySelectorAll('[data-cms-image]')) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'cms-photo';
    b.dataset.image = img.dataset.cmsImage;
    b.textContent = img.closest('.hero-photo') ? 'Changer' : 'Changer la photo';
    img.parentElement.append(b);
  }
  majMarquesApercu();
  basculerMerci(etat.merci);

  doc.addEventListener('click', surClic, true);
  doc.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  doc.addEventListener('focusin', surFocus);
  doc.addEventListener('focusout', surSortie);
  doc.addEventListener('input', surSaisie);
  doc.addEventListener('keydown', surTouche, true);
  doc.addEventListener('paste', surColler, true);
  doc.addEventListener('drop', (e) => { if (e.target.closest?.('[data-cms]')) e.preventDefault(); }, true);
  if (etat.selection) marquerSelection(false);
}

const elementsDe = (cle) => (etat.doc ? [...etat.doc.querySelectorAll(`[data-cms="${CSS.escape(cle)}"]`)] : []);

let lienDit = false;
function surClic(e) {
  const t = e.target;
  const cadrePhoto = t.closest('.cms-photo') || t.closest('[data-cms-image]');
  if (cadrePhoto) {
    e.preventDefault();
    e.stopPropagation();
    const nom = cadrePhoto.dataset.cmsImage || cadrePhoto.dataset.image || 'photo';
    afficherOnglet('photo');
    afficherPhoto(nom);
    choisirPhoto(nom);
    return;
  }
  if (t.closest('[data-cms]')) { e.preventDefault(); return; }
  const verrou = t.closest('[data-cms-verrou]');
  if (verrou) { e.preventDefault(); montrerVerrou(verrou.dataset.cmsVerrou); return; }
  if (t.closest('summary')) return; // ouvrir ou fermer une question
  if (t.closest('a,button,label,input,select')) {
    e.preventDefault();
    if (!lienDit) { lienDit = true; toast('Dans l’aperçu, liens et boutons ne réagissent pas : cliquez sur un texte pour le modifier.'); }
  }
}

function surFocus(e) {
  const el = e.target.closest?.('[data-cms]');
  if (el && el.dataset.cms !== etat.selection) selectionner(el.dataset.cms, { depuisApercu: true });
}

function surSortie(e) {
  const el = e.target.closest?.('[data-cms]');
  if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
  const cle = el.dataset.cms;
  const d = N.definition(cle);
  const propre = N.nettoyer(N.lire(etat.brouillon, cle), d.type);
  if (propre !== N.lire(etat.brouillon, cle)) N.ecrire(etat.brouillon, cle, propre);
  el.innerHTML = N.versHtml(propre, d.type); // typographie appliquée à la sortie du champ
  majApresSaisie(cle, el, false);
}

/** Contenu d'un élément modifié → texte avec **gras**, [liens](…), [[à compléter]]. */
function depuisDom(noeud) {
  let s = '';
  for (const n of noeud.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) { s += n.nodeValue; continue; }
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = n.tagName;
    if (tag === 'BR') s += '\n';
    else if (tag === 'STRONG' || tag === 'B') { const x = depuisDom(n); s += x.trim() ? `**${x}**` : x; }
    else if (tag === 'A' && n.getAttribute('href')) s += `[${depuisDom(n)}](${n.getAttribute('href')})`;
    else if (tag === 'SPAN' && n.classList.contains('todo')) s += `[[${depuisDom(n)}]]`;
    else if (tag === 'DIV' || tag === 'P') s += (s && !s.endsWith('\n') ? '\n' : '') + depuisDom(n);
    else s += depuisDom(n);
  }
  return s;
}

function surSaisie(e) {
  const el = e.target.closest?.('[data-cms]');
  if (!el) return;
  const cle = el.dataset.cms;
  const d = N.definition(cle);
  let v = depuisDom(el).replace(/\u00a0/g, ' ');
  if (d.type !== 'texte') v = v.replace(/\n/g, ' ');
  N.ecrire(etat.brouillon, cle, v);
  majApresSaisie(cle, el, true);
}

function majApresSaisie(cle, source, depuisApercu) {
  const d = N.definition(cle);
  const v = N.lire(etat.brouillon, cle);
  for (const el of elementsDe(cle)) if (el !== source) el.innerHTML = N.versHtml(v, d.type);
  majMarquesApercu(cle);
  if (depuisApercu && etat.selection === cle) {
    const champ = $('#edition [data-champ]');
    if (champ && champ !== document.activeElement) { champ.value = v; ajusterHauteur(champ); }
  }
  majCompteChamp(cle);
  majCarte(cle);
  majItem(cle);
  majCompteur();
  sauverBrouillon();
  if (cle === 'formulaire.adresse') verifierAdresseDiffere();
}

function surTouche(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ouvrirPublication(); return; }
  const el = e.target.closest?.('[data-cms]');
  if (!el) return;
  const d = N.definition(el.dataset.cms);
  if (e.key === 'Enter') {
    e.preventDefault();
    if (d.type === 'texte' && !e.ctrlKey && !e.metaKey) {
      if (!el.ownerDocument.execCommand('insertLineBreak')) el.ownerDocument.execCommand('insertHTML', false, '<br>');
    } else el.blur();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    el.blur();
    deselectionner();
  } else if (d.type === 'brut' && (e.ctrlKey || e.metaKey) && ['b', 'i', 'u'].includes(e.key.toLowerCase())) {
    e.preventDefault();
  }
}

function surColler(e) {
  const el = e.target.closest?.('[data-cms]');
  if (!el) return;
  e.preventDefault();
  const d = N.definition(el.dataset.cms);
  let texte = e.clipboardData?.getData('text/plain') || '';
  if (d.type !== 'texte') texte = texte.replace(/\s*\n\s*/g, ' ');
  el.ownerDocument.execCommand('insertText', false, texte);
}

function majMarquesApercu(seulement) {
  if (!etat.doc) return;
  const els = seulement ? elementsDe(seulement) : [...etat.doc.querySelectorAll('[data-cms]')];
  for (const el of els) {
    const cle = el.dataset.cms;
    const d = N.definition(cle);
    const v = N.lire(etat.brouillon, cle);
    el.classList.toggle('cms-modifie', estModifie(cle));
    el.classList.toggle('cms-trop-long', !!d && N.nettoyer(v, d.type).length > d.max);
  }
}

function estModifie(cle) {
  const d = N.definition(cle);
  if (!d) return false;
  if (cle.startsWith('faq.')) {
    const [, i, k] = cle.split('.');
    return (etat.enLigne.faq[i]?.[k] ?? null) !== (etat.brouillon.faq[i]?.[k] ?? null);
  }
  return N.nettoyer(etat.enLigne.champs[cle], d.type) !== N.nettoyer(etat.brouillon.champs[cle], d.type);
}

function basculerMerci(afficher) {
  etat.doc?.getElementById('formulaire')?.classList.toggle('is-done', !!afficher);
}

function montrerVerrou(nom) {
  afficherOnglet('textes');
  deselectionner();
  $('#edition').replaceChildren(h('div', { class: 'carte edition' },
    h('div', { class: 'tete' }, h('div', {}, h('small', {}, 'Texte verrouillé'), h('strong', {}, nom)),
      h('button', { class: 'bouton discret icone', type: 'button', 'aria-label': 'Fermer', html: ICONES.fermer, onclick: () => afficherEdition() })),
    h('div', { class: 'cache' }, h('span', { html: ICONES.cadenas }),
      h('span', {}, 'Cette mention est obligatoire ou engage la conformité du site. Elle ne se modifie pas depuis l’administration : demandez la modification à la personne qui gère le code du site.'))));
}

/* ---------- Cadre d'aperçu (taille et échelle) ---------- */

function ajusterCadre() {
  const scene = $('#scene');
  const cadre = $('#cadre');
  const iframe = $('#apercu');
  const echelle = $('#echelle');
  const etroit = matchMedia('(max-width: 980px)').matches;
  const L = scene.clientWidth - (etroit ? 0 : 32);
  const H = scene.clientHeight - (etroit ? 0 : 32);
  cadre.classList.toggle('mobile', !etroit && etat.appareil === 'mobile');

  if (etroit) {
    Object.assign(cadre.style, { width: '100%', height: '100%' });
    Object.assign(iframe.style, { width: '100%', height: '100%', transform: 'none' });
    echelle.hidden = true;
    return;
  }
  if (etat.appareil === 'mobile') {
    const hauteur = Math.min(860, H);
    Object.assign(cadre.style, { width: LARGEUR_TELEPHONE + 20 + 'px', height: hauteur + 'px' });
    Object.assign(iframe.style, { width: LARGEUR_TELEPHONE + 'px', height: hauteur - 20 + 'px', transform: 'none' });
    echelle.hidden = true;
    return;
  }
  const largeur = Math.max(L, LARGEUR_ORDINATEUR);
  const k = Math.min(1, L / largeur);
  Object.assign(cadre.style, { width: L + 'px', height: H + 'px' });
  Object.assign(iframe.style, { width: largeur + 'px', height: H / k + 'px', transform: k < 1 ? `scale(${k})` : 'none' });
  echelle.hidden = k >= 0.995;
  echelle.textContent = `Aperçu à ${Math.round(k * 100)} %`;
}

new ResizeObserver(() => ajusterCadre()).observe($('#scene'));
for (const b of $$('.appareils button')) {
  b.addEventListener('click', () => {
    etat.appareil = b.dataset.appareil;
    $$('.appareils button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    ajusterCadre();
  });
}

/* ---------- Onglets ---------- */

const ONGLETS = ['textes', 'photo', 'questions', 'reglages', 'versions'];
function afficherOnglet(nom) {
  etat.onglet = nom;
  for (const o of ONGLETS) {
    const t = $('#t-' + o);
    t.setAttribute('aria-selected', String(o === nom));
    t.tabIndex = o === nom ? 0 : -1;
    $('#o-' + o).hidden = o !== nom;
  }
  if (nom === 'photo') afficherPhoto();
  if (nom === 'questions') afficherQuestions();
  if (nom === 'reglages') afficherReglages();
  if (nom === 'versions') afficherVersions();
}
for (const o of ONGLETS) $('#t-' + o).addEventListener('click', () => afficherOnglet(o));
$('.onglets').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const i = ONGLETS.indexOf(etat.onglet) + (e.key === 'ArrowRight' ? 1 : -1);
  const nom = ONGLETS[(i + ONGLETS.length) % ONGLETS.length];
  afficherOnglet(nom);
  $('#t-' + nom).focus();
});

/* ---------- Champ lié (panneau) ---------- */

function ajusterHauteur(t) {
  if (t.tagName !== 'TEXTAREA') return;
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
}

function blocChamp(cle, { libelle, sansAide = false, focus = false } = {}) {
  const d = N.definition(cle);
  const id = 'c-' + cle.replace(/\W/g, '-');
  const valeur = N.lire(etat.brouillon, cle);
  const champ = d.type === 'url'
    ? h('input', { type: 'url', id, 'data-champ': cle, spellcheck: 'false', autocomplete: 'off', placeholder: 'https://script.google.com/macros/s/…/exec' })
    : h('textarea', { id, 'data-champ': cle, rows: 1, spellcheck: 'true' });
  champ.value = valeur;
  const compte = h('span', { class: 'compte', 'data-compte': cle });
  const astuce = d.type === 'ligne' || d.type === 'texte'
    ? h('span', { class: 'astuce' }, '**gras** · [texte](https://…)' + (d.type === 'texte' ? ' · Entrée : à la ligne' : ''))
    : h('span');
  const bloc = h('div', { class: 'champ', 'data-bloc': cle },
    h('label', { class: 'libelle', for: id }, libelle || d.libelle),
    champ,
    h('div', { class: 'infos' }, astuce, compte),
    !sansAide && d.aide ? h('p', { class: 'aide' }, d.aide) : null);

  champ.addEventListener('input', () => {
    let v = champ.value;
    if (d.type !== 'texte') v = v.replace(/\n/g, ' ');
    N.ecrire(etat.brouillon, cle, v);
    ajusterHauteur(champ);
    majApresSaisie(cle, null, false);
  });
  champ.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && d.type !== 'texte') e.preventDefault();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ouvrirPublication(); }
  });
  champ.addEventListener('focus', () => {
    if (!cle.startsWith('page.') && !cle.startsWith('formulaire.') && etat.selection !== cle) { etat.selection = cle; marquerSelection(true); majListeCourante(); }
  });
  requestAnimationFrame(() => { ajusterHauteur(champ); if (focus) champ.focus(); });
  setTimeout(() => majCompteChamp(cle), 0);
  return bloc;
}

function majCompteChamp(cle) {
  const d = N.definition(cle);
  if (!d) return;
  const n = N.nettoyer(N.lire(etat.brouillon, cle), d.type).length;
  for (const c of $$(`[data-compte="${CSS.escape(cle)}"]`)) c.textContent = `${n} / ${d.max}`;
  for (const b of $$(`[data-bloc="${CSS.escape(cle)}"]`)) b.classList.toggle('trop-long', n > d.max);
}

/* ---------- Onglet Textes ---------- */

function aideAccueil() {
  return h('div', { class: 'accueil' }, h('span', { html: ICONES.clic }),
    h('div', {}, h('strong', {}, 'Cliquez sur un texte de l’aperçu'),
      h('p', {}, 'Il se modifie directement dans la page. Ou choisissez-le dans la liste ci-dessous. Rien n’est en ligne tant que vous n’avez pas cliqué sur « Publier ».')));
}

function afficherEdition() {
  const zone = $('#edition');
  const cle = etat.selection;
  if (!cle || !N.definition(cle)) { zone.replaceChildren(aideAccueil()); return; }
  const d = N.definition(cle);
  const section = N.SECTIONS.find((s) => s.id === d.section)?.titre || '';
  const publie = N.lire(etat.enLigne, cle);
  const cache = elementsDe(cle).every((el) => !el.getClientRects().length);
  const carte = h('div', { class: 'carte edition' },
    h('div', { class: 'tete' },
      h('div', {}, h('small', {}, section), h('strong', {}, d.libelle)),
      h('button', { class: 'bouton discret icone', type: 'button', 'aria-label': 'Fermer', title: 'Fermer (Échap)', html: ICONES.fermer, onclick: deselectionner })),
    blocChamp(cle, { libelle: 'Texte', focus: false }),
    cache ? h('div', { class: 'cache' }, h('span', { html: ICONES.info }), h('span', {}, d.aide && /visible|masqu|affiche|apparaît/i.test(d.aide) ? d.aide : 'Ce texte n’est pas visible à cette taille d’écran : essayez l’autre vue (Ordinateur ou Téléphone).')) : null,
    h('div', { class: 'avant', 'data-si-modifie': '', hidden: !estModifie(cle) }, h('b', {}, 'Texte publié'), N.texteSeul(publie) || '(vide)'),
    h('div', { class: 'actions' },
      h('button', { class: 'bouton petit', type: 'button', 'data-si-modifie': '', hidden: !estModifie(cle), onclick: () => retablir(cle) }, 'Rétablir le texte publié'),
      h('button', { class: 'bouton petit discret', type: 'button', onclick: () => marquerSelection(true) }, 'Voir dans la page')));
  zone.replaceChildren(carte);
}

function majCarte(cle) {
  if (etat.selection !== cle) return;
  const m = estModifie(cle);
  for (const el of $$('#edition [data-si-modifie]')) el.hidden = !m;
}

function retablir(cle) {
  N.ecrire(etat.brouillon, cle, N.lire(etat.enLigne, cle));
  for (const el of elementsDe(cle)) el.innerHTML = N.versHtml(N.lire(etat.brouillon, cle), N.definition(cle).type);
  majApresSaisie(cle, null, false);
  afficherEdition();
}

function selectionner(cle, { defiler = false, depuisApercu = false } = {}) {
  etat.selection = cle;
  if (etat.onglet !== 'textes' && !(cle.startsWith('faq.') && etat.onglet === 'questions')) afficherOnglet('textes');
  if (etat.onglet === 'textes') afficherEdition();
  marquerSelection(defiler && !depuisApercu);
  majListeCourante();
}

function deselectionner() {
  etat.selection = null;
  etat.doc?.querySelectorAll('.cms-actif').forEach((x) => x.classList.remove('cms-actif'));
  afficherEdition();
  majListeCourante();
}

function marquerSelection(defiler) {
  const doc = etat.doc;
  if (!doc) return;
  doc.querySelectorAll('.cms-actif').forEach((x) => x.classList.remove('cms-actif'));
  if (!etat.selection) return;
  const els = elementsDe(etat.selection);
  els.forEach((x) => x.classList.add('cms-actif'));
  const el = els[0];
  if (!el) return;
  const details = el.closest('details');
  if (details && !details.open) details.open = true;
  basculerMerci(etat.merci || !!el.closest('.done'));
  if (defiler) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function construireListe() {
  const liste = $('#liste');
  liste.replaceChildren();
  const filtre = sansAccents($('#recherche').value.trim());
  const groupes = N.SECTIONS.filter((s) => s.id !== 'reglages');
  for (const s of groupes) {
    let cles = N.CHAMPS.filter((d) => d.section === s.id).map((d) => d.cle);
    if (s.id === 'faq') cles = cles.concat(etat.brouillon.faq.flatMap((_, i) => [`faq.${i}.q`, `faq.${i}.r`]));
    if (filtre) cles = cles.filter((c) => sansAccents(N.definition(c).libelle + ' ' + N.texteSeul(N.lire(etat.brouillon, c))).includes(filtre));
    if (!cles.length) continue;
    const ouvert = !!filtre || etat.ouverts.has(s.id);
    const nbModifs = cles.filter(estModifie).length;
    const ul = h('ul', { id: 'g-' + s.id, hidden: !ouvert });
    for (const cle of cles) ul.append(h('li', {}, itemListe(cle)));
    if (s.id === 'faq' && !filtre) ul.append(h('li', {}, h('button', { class: 'lien-onglet', type: 'button', onclick: () => afficherOnglet('questions') }, 'Ajouter, retirer ou déplacer des questions →')));
    const entete = h('button', { type: 'button', 'aria-expanded': String(ouvert), 'aria-controls': 'g-' + s.id, onclick: () => {
      const o = entete.getAttribute('aria-expanded') !== 'true';
      entete.setAttribute('aria-expanded', String(o));
      ul.hidden = !o;
      if (o) etat.ouverts.add(s.id); else etat.ouverts.delete(s.id);
    } }, s.titre, nbModifs ? h('span', { class: 'nb' }, pluriel(nbModifs, 'modifié', 'modifiés')) : null, h('span', { html: ICONES.fleche }));
    liste.append(h('div', { class: 'groupe' }, entete, ul));
  }
  if (!liste.children.length) liste.append(h('p', { class: 'astuce', style: 'padding:12px 4px' }, 'Aucun texte ne correspond.'));
}

function itemListe(cle) {
  const d = N.definition(cle);
  const v = N.texteSeul(N.lire(etat.brouillon, cle));
  return h('button', { class: 'item' + (estModifie(cle) ? ' modifie' : ''), type: 'button', 'data-item': cle, 'aria-current': String(etat.selection === cle),
    onclick: () => { selectionner(cle, { defiler: true }); requestAnimationFrame(() => $('#edition [data-champ]')?.focus()); } },
    h('b', {}, d.libelle), h('span', { class: v ? '' : 'vide' }, v || '(vide)'));
}

function majItem(cle) {
  for (const it of $$(`[data-item="${CSS.escape(cle)}"]`)) it.replaceWith(itemListe(cle));
}
function majListeCourante() {
  for (const it of $$('[data-item]')) it.setAttribute('aria-current', String(it.dataset.item === etat.selection));
}
$('#recherche').addEventListener('input', construireListe);

/* ---------- Onglet Photo ---------- */

function urlImage(chemin) { return etat.medias.get(chemin)?.url || '/' + chemin; }

function cartePhoto(nom) {
  const info = N.IMAGES[nom];
  const p = etat.brouillon.images[nom];
  const modifiee = JSON.stringify(p) !== JSON.stringify(etat.enLigne.images[nom]);
  const depot = h('div', { class: 'depot' }, h('strong', {}, 'Glissez une photo ici'), h('span', {}, 'JPEG, PNG ou WebP. Elle est redimensionnée et allégée automatiquement.'));
  for (const ev of ['dragenter', 'dragover']) depot.addEventListener(ev, (e) => { e.preventDefault(); depot.classList.add('survol'); });
  for (const ev of ['dragleave', 'drop']) depot.addEventListener(ev, () => depot.classList.remove('survol'));
  depot.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) traiterPhoto(f, nom); });
  return h('div', { class: 'carte', id: 'photo-' + nom },
    h('div', {}, h('h3', {}, info.libelle), h('p', { class: 'sous' }, modifiee ? 'Nouvelle photo, pas encore publiée.' : 'Photo actuellement en ligne.')),
    h('img', { class: 'photo-actuelle', src: urlImage(p.s720), alt: '', style: `aspect-ratio:${nom === 'hero' ? '1296/1442' : '4/4.4'};max-width:${nom === 'hero' ? '280px' : 'none'};object-position:50% ${nom === 'hero' ? '10%' : '62%'}` }),
    h('div', { class: 'actions' },
      h('button', { class: 'bouton principal', type: 'button', onclick: () => choisirPhoto(nom) }, 'Changer la photo'),
      modifiee ? h('button', { class: 'bouton', type: 'button', onclick: () => { etat.brouillon.images[nom] = clone(etat.enLigne.images[nom]); apresChangementStructure(); afficherPhoto(); } }, 'Remettre la photo publiée') : null),
    depot,
    h('p', { class: 'aide astuce' }, info.conseil),
    blocChamp(info.alt));
}

function afficherPhoto(nomVise) {
  const z = $('#o-photo');
  z.replaceChildren(
    ...Object.keys(N.IMAGES).map(cartePhoto),
    h('div', { class: 'carte' }, blocChamp('pied.photos', { libelle: 'Mention en bas de page' })));
  if (nomVise) requestAnimationFrame(() => $('#photo-' + nomVise)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

let photoVisee = 'photo';
function choisirPhoto(nom = 'photo') {
  photoVisee = nom;
  const f = $('#fichier');
  f.value = '';
  f.click();
}
$('#fichier').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) traiterPhoto(f, photoVisee); });

async function traiterPhoto(fichier, nom = 'photo') {
  if (!/^image\//.test(fichier.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(fichier.name)) { toast('Ce fichier n’est pas une image.', 'erreur'); return; }
  if (fichier.size > 30e6) { toast('Image trop lourde (30 Mo au maximum).', 'erreur'); return; }
  toast('Préparation de la photo…');
  let source;
  try { source = await createImageBitmap(fichier); }
  catch { toast('Ce format d’image n’est pas lisible par le navigateur. Essayez une photo JPEG ou PNG.', 'erreur'); return; }
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
  const sorties = {};
  for (const cible of [720, 1200]) {
    const l = Math.min(cible, source.width);
    const hauteur = Math.round((source.height * l) / source.width);
    const canvas = document.createElement('canvas');
    canvas.width = l;
    canvas.height = hauteur;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, l, hauteur);
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86));
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const chemin = `medias/${id}-${cible}.${ext}`;
    etat.medias.set(chemin, { blob, url: URL.createObjectURL(blob) });
    sorties[cible] = { chemin, l, h: hauteur };
  }
  source.close?.();
  etat.brouillon.images[nom] = { s720: sorties[720].chemin, l720: sorties[720].l, h720: sorties[720].h, s1200: sorties[1200].chemin, l1200: sorties[1200].l };
  apresChangementStructure();
  if (etat.onglet === 'photo') afficherPhoto(nom);
  const petite = sorties[1200].l < 900;
  toast(petite ? 'Photo ajoutée, mais elle est petite : elle risque d’être floue sur grand écran.' : 'Photo ajoutée à l’aperçu. Pensez à mettre à jour sa description.', petite ? 'erreur' : '');
}

/* ---------- Onglet Questions ---------- */

function afficherQuestions() {
  const z = $('#o-questions');
  const faq = etat.brouillon.faq;
  const cartes = faq.map((x, i) => h('div', { class: 'carte question' },
    h('div', { class: 'tete-q' },
      h('strong', {}, `Question ${i + 1}`),
      h('button', { class: 'bouton discret icone', type: 'button', title: 'Monter', 'aria-label': `Monter la question ${i + 1}`, disabled: i === 0, html: ICONES.haut, onclick: () => deplacerQuestion(i, -1) }),
      h('button', { class: 'bouton discret icone', type: 'button', title: 'Descendre', 'aria-label': `Descendre la question ${i + 1}`, disabled: i === faq.length - 1, html: ICONES.bas, onclick: () => deplacerQuestion(i, 1) }),
      h('button', { class: 'bouton discret icone danger', type: 'button', title: 'Supprimer', 'aria-label': `Supprimer la question ${i + 1}`, html: ICONES.poubelle, onclick: () => supprimerQuestion(i) })),
    blocChamp(`faq.${i}.q`, { libelle: 'Question' }),
    blocChamp(`faq.${i}.r`, { libelle: 'Réponse' })));
  z.replaceChildren(
    h('p', { class: 'astuce' }, 'Les questions s’affichent dans cet ordre sur la page. Vous pouvez aussi cliquer sur une question dans l’aperçu pour la modifier.'),
    ...cartes,
    h('button', { class: 'bouton', type: 'button', disabled: faq.length >= N.FAQ_MAX, onclick: ajouterQuestion }, faq.length >= N.FAQ_MAX ? `${N.FAQ_MAX} questions au maximum` : '+ Ajouter une question'));
}

function deplacerQuestion(i, sens) {
  const faq = etat.brouillon.faq;
  const j = i + sens;
  if (j < 0 || j >= faq.length) return;
  [faq[i], faq[j]] = [faq[j], faq[i]];
  etat.selection = null;
  apresChangementStructure();
  afficherQuestions();
}

function supprimerQuestion(i) {
  const q = etat.brouillon.faq[i];
  if (!confirm(`Supprimer la question « ${N.texteSeul(q.q) || 'sans titre'} » ?\nVous pourrez la retrouver avec « Tout annuler » tant que vous n’avez pas publié.`)) return;
  etat.brouillon.faq.splice(i, 1);
  etat.selection = null;
  apresChangementStructure();
  afficherQuestions();
}

function ajouterQuestion() {
  etat.brouillon.faq.push({ q: 'Nouvelle question ?', r: 'Réponse.' });
  apresChangementStructure();
  afficherQuestions();
  const i = etat.brouillon.faq.length - 1;
  requestAnimationFrame(() => {
    const champ = $(`[data-champ="faq.${i}.q"]`);
    champ?.focus();
    champ?.select();
    champ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

function apresChangementStructure() {
  rendreApercu();
  construireListe();
  majCompteur();
  sauverBrouillon();
}

/* ---------- Onglet Réglages ---------- */

function afficherReglages() {
  const z = $('#o-reglages');
  const interrupteur = h('input', { type: 'checkbox', id: 'merci' });
  interrupteur.checked = etat.merci;
  interrupteur.addEventListener('change', () => { etat.merci = interrupteur.checked; basculerMerci(etat.merci); if (etat.merci) etat.doc?.getElementById('formulaire')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });

  z.replaceChildren(
    h('div', { class: 'carte' },
      h('div', {}, h('h3', {}, 'Réception des demandes'), h('p', { class: 'sous' }, 'Où partent les coordonnées laissées dans le formulaire.')),
      blocChamp('formulaire.adresse', { sansAide: false }),
      h('div', { class: 'etat-adresse attente', id: 'etat-adresse' }, 'Vérification…'),
      h('div', { class: 'actions' }, h('button', { class: 'bouton petit', type: 'button', onclick: () => verifierAdresse(true) }, 'Tester l’adresse'))),
    h('div', { class: 'carte' },
      h('div', {}, h('h3', {}, 'Onglet du navigateur et partage')),
      blocChamp('page.titre'),
      blocChamp('page.description')),
    h('div', { class: 'carte' },
      h('label', { class: 'interrupteur', for: 'merci' }, h('span', {}, h('strong', {}, 'Montrer l’écran de remerciement'), h('br'), h('span', { class: 'astuce' }, 'Celui qui s’affiche après l’envoi du formulaire.')), interrupteur)),
    h('div', { class: 'carte' },
      h('div', {}, h('h3', {}, 'Textes verrouillés'), h('p', { class: 'sous' }, 'Mentions obligatoires, modifiables seulement dans le code du site :')),
      h('ul', { class: 'verrous' }, ...[...new Set($$('[data-cms-verrou]', etat.doc || document).map((x) => x.dataset.cmsVerrou))].map((n) => h('li', {}, n)))),
    h('div', { class: 'carte' },
      h('div', {}, h('h3', {}, 'Session')),
      h('div', { class: 'actions' }, h('button', { class: 'bouton petit', type: 'button', onclick: deconnecter }, 'Se déconnecter'))));
  afficherEtatAdresse();
}

let dernierTest = null;
function afficherEtatAdresse() {
  const zone = $('#etat-adresse');
  if (!zone) return;
  const t = dernierTest;
  const texte = !t ? 'Vérification…'
    : t.statut === 'vide' ? 'Aucune adresse : le formulaire est en mode maquette. Les visiteurs voient « merci », mais rien n’est enregistré.'
    : t.statut === 'invalide' ? 'Adresse non reconnue. Collez l’adresse qui finit par /exec, donnée par Apps Script (Déployer › Gérer les déploiements).'
    : t.statut === 'ok' ? 'Le script répond : les demandes arrivent dans la feuille Google.'
    : t.statut === 'non-teste' ? 'Adresse Zapier : elle n’est pas testée automatiquement, pour ne pas déclencher le Zap.'
    : t.statut === 'refus' ? `Le script refuse les envois (erreur ${t.code}). Dans Apps Script, choisissez la fonction doGet, cliquez sur Exécuter et acceptez l’autorisation demandée par Google.`
    : t.statut === 'erreur' ? 'Test impossible : ' + t.message
    : 'Le script ne répond pas pour l’instant.';
  zone.className = 'etat-adresse ' + (!t ? 'attente' : t.statut === 'ok' ? 'ok' : t.statut === 'non-teste' ? '' : 'ko');
  zone.replaceChildren(h('span', { html: t?.statut === 'ok' ? ICONES.ok : ICONES.info }), h('span', {}, texte));
}

let minuterieAdresse;
function verifierAdresseDiffere() {
  clearTimeout(minuterieAdresse);
  minuterieAdresse = setTimeout(() => verifierAdresse(false), 900);
}

async function verifierAdresse(manuel = false) {
  const adresse = N.nettoyer(etat.brouillon.champs['formulaire.adresse'], 'url');
  dernierTest = null;
  afficherEtatAdresse();
  try {
    dernierTest = adresse && !N.RE_ADRESSE.test(adresse) ? { statut: 'invalide' } : await appeler('tester-adresse', { adresse });
  } catch (e) {
    dernierTest = { statut: 'erreur', message: e.message };
  }
  afficherEtatAdresse();
  const t = dernierTest;
  if (t.statut === 'vide') alerte('', 'Formulaire en mode maquette : les demandes ne sont enregistrées nulle part.', 'Régler', () => afficherOnglet('reglages'), 'adresse');
  else if (t.statut === 'refus' || t.statut === 'injoignable' || t.statut === 'invalide') alerte('rouge', 'Les demandes du formulaire ne sont pas enregistrées : le script Google ne les accepte pas encore.', 'Voir pourquoi', () => afficherOnglet('reglages'), 'adresse');
  else alerte('', null, null, null, 'adresse');
  if (manuel && t.statut === 'ok') toast('Le script répond.');
}

function deconnecter() {
  sessionStorage.removeItem(CLE_MDP);
  location.reload();
}

/* ---------- Onglet Versions ---------- */

const formatDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });

function afficherVersions() {
  const z = $('#o-versions');
  const versions = etat.historique;
  if (!versions.length) { z.replaceChildren(h('p', { class: 'astuce' }, 'Aucune version enregistrée pour l’instant.')); return; }
  z.replaceChildren(
    h('p', { class: 'astuce' }, 'Les 25 dernières publications. « Reprendre » charge une version dans l’aperçu : rien ne change en ligne tant que vous ne publiez pas.'),
    ...versions.map((v, i) => {
      const resume = Array.isArray(v.resume) ? v.resume : [];
      const texte = resume.length > 5 ? resume.slice(0, 5).join(', ') + ` et ${resume.length - 5} autre(s)` : resume.join(', ');
      return h('div', { class: 'carte version' },
        h('div', { class: 'ligne-v' }, h('strong', {}, `Version ${v.version}`), i === 0 ? h('span', { class: 'badge vert' }, 'EN LIGNE') : null),
        h('time', { datetime: v.date }, v.date ? formatDate.format(new Date(v.date)) : ''),
        texte ? h('p', {}, texte) : null,
        i === 0 ? null : h('div', { class: 'actions' }, h('button', { class: 'bouton petit', type: 'button', onclick: () => reprendreVersion(v) }, 'Reprendre cette version')));
    }));
}

function reprendreVersion(v) {
  const n = N.differences(etat.enLigne, etat.brouillon).length;
  if (n && !confirm(`Remplacer vos ${pluriel(n, 'modification en cours', 'modifications en cours')} par la version ${v.version} ?`)) return;
  etat.brouillon = { ...N.normaliser(v.contenu), version: etat.enLigne.version };
  etat.selection = null;
  apresChangementStructure();
  afficherEdition();
  toast(`Version ${v.version} chargée dans l’aperçu. Vérifiez, puis publiez pour la remettre en ligne.`);
}

/* ---------- Compteur, tout annuler ---------- */

function majCompteur() {
  const n = N.differences(etat.enLigne, etat.brouillon).length;
  const c = $('#compteur');
  c.textContent = n ? pluriel(n, 'modification non publiée', 'modifications non publiées') : 'Tout est publié';
  c.classList.toggle('actif', !!n);
  $('#publier').disabled = !n || etat.publication;
  $('#tout-annuler').hidden = !n || etat.publication;
  document.title = (n ? '● ' : '') + 'Administration — Robot Pilote';
}

$('#tout-annuler').addEventListener('click', () => {
  const n = N.differences(etat.enLigne, etat.brouillon).length;
  if (!n || !confirm(`Annuler ${pluriel(n, 'modification', 'modifications')} et revenir au site en ligne ?`)) return;
  etat.brouillon = clone(etat.enLigne);
  etat.selection = null;
  localStorage.removeItem(CLE_BROUILLON);
  apresChangementStructure();
  afficherEdition();
  if (etat.onglet !== 'textes') afficherOnglet(etat.onglet);
  toast('Modifications annulées.');
});

/* ---------- Publication ---------- */

$('#publier').addEventListener('click', ouvrirPublication);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ouvrirPublication(); }
});
addEventListener('beforeunload', (e) => { if (etat.publication) { e.preventDefault(); e.returnValue = ''; } });

function ouvrirPublication() {
  if (etat.publication || $('#d-publier').open) return;
  const diffs = N.differences(etat.enLigne, etat.brouillon);
  if (!diffs.length) { toast('Rien à publier : tout est déjà en ligne.'); return; }
  try { N.normaliser(etat.brouillon, { strict: true }); }
  catch (e) { toast(e.message, 'erreur'); return; }
  if (!etat.publicationActive) { montrerAideJeton(); return; }

  const d = $('#d-publier');
  $('#d-titre').textContent = 'Publier les modifications ?';
  $('#d-sous').textContent = `${pluriel(diffs.length, 'changement', 'changements')}. Les visiteurs les verront dans moins d’une minute.`;
  const court = (s) => { const t = N.texteSeul(s); return t.length > 140 ? t.slice(0, 137) + '…' : t; };
  $('#d-corps').replaceChildren(h('ul', { class: 'diff' }, ...diffs.map((x) => h('li', {},
    h('b', {}, x.libelle),
    x.avant ? h('span', { class: 'av' }, court(x.avant)) : null,
    h('span', { class: 'ap' }, court(x.apres) || '(vide)')))));
  $('#d-pied').replaceChildren(
    h('button', { class: 'bouton', type: 'button', onclick: () => d.close() }, 'Continuer à modifier'),
    h('button', { class: 'bouton principal', type: 'button', onclick: lancerPublication }, 'Publier maintenant'));
  d.showModal();
}

function phases(active, message) {
  const ETAPES = [['envoi', 'Envoi des modifications'], ['construction', 'Construction du site'], ['ligne', 'Mise en ligne']];
  const rang = ETAPES.findIndex(([k]) => k === active);
  return h('ol', { class: 'etapes' }, ...ETAPES.map(([k, texte], i) =>
    h('li', { class: active === 'fini' || i < rang ? 'fait' : i === rang ? 'encours' : '' },
      h('span', { class: 'pt', html: active === 'fini' || i < rang ? ICONES.ok : '' }), texte + (i === rang && message ? ` (${message})` : ''))));
}

async function lancerPublication() {
  const d = $('#d-publier');
  etat.publication = true;
  majCompteur();
  d.addEventListener('cancel', bloquerFermeture);
  const montrer = (phase, message) => {
    $('#d-titre').textContent = 'Publication en cours…';
    $('#d-sous').textContent = 'Gardez cette page ouverte, cela prend environ 30 secondes.';
    $('#d-corps').replaceChildren(phases(phase, message));
    $('#d-pied').replaceChildren();
  };
  try {
    montrer('envoi');
    const medias = [];
    for (const chemin of new Set(N.imagesUtilisees(etat.brouillon))) {
      const m = etat.medias.get(chemin);
      if (m) medias.push({ chemin, base64: await blobEnBase64(m.blob) });
    }
    const r = await appeler('publier', { base: etat.enLigne.version, contenu: etat.brouillon, medias });

    montrer('construction');
    const limite = Date.now() + 240e3;
    for (let tour = 0; ; tour++) {
      await pause(tour ? 2500 : 4000);
      const s = await appeler('etat', { id: r.id });
      if (s.etat === 'ERROR' || s.etat === 'CANCELED') throw new Error('La construction du site a échoué' + (s.message ? ' : ' + s.message : '.') + ' Le site en ligne n’a pas changé.');
      if (s.enLigne) break;
      if (s.etat === 'READY') montrer('ligne');
      if (Date.now() > limite) throw new Error('La mise en ligne prend plus de temps que prévu. Rechargez la page dans une minute pour vérifier.');
    }

    montrer('ligne');
    let publie = null;
    for (let i = 0; i < 20; i++) {
      publie = await lirePublic('/_cms/contenu.json').catch(() => null);
      if (publie?.version === r.version) break;
      await pause(1500);
    }
    etat.enLigne = N.normaliser(publie?.version === r.version ? publie : { ...etat.brouillon, version: r.version });
    etat.brouillon = clone(etat.enLigne);
    for (const m of etat.medias.values()) URL.revokeObjectURL(m.url);
    etat.medias.clear();
    localStorage.removeItem(CLE_BROUILLON);
    etat.historique = await lirePublic('/_cms/historique.json').catch(() => etat.historique);

    $('#d-titre').textContent = 'C’est en ligne';
    $('#d-sous').textContent = '';
    $('#d-corps').replaceChildren(phases('fini'), h('div', { class: 'reussite', style: 'margin-top:16px' }, h('span', { html: ICONES.ok }),
      h('span', {}, `Version ${r.version} publiée sur robotpilote.com. Si un visiteur voit encore l’ancienne page, un simple rechargement suffit.`)));
    $('#d-pied').replaceChildren(
      h('a', { class: 'bouton', href: '/', target: '_blank', rel: 'noopener' }, 'Voir le site'),
      h('button', { class: 'bouton sombre', type: 'button', onclick: () => d.close() }, 'Fermer'));
  } catch (e) {
    let message = e.message;
    if (e.code === 'conflit') {
      try {
        const nouveau = N.normaliser(await lirePublic('/_cms/contenu.json'));
        etat.brouillon = reporter(etat.enLigne, etat.brouillon, nouveau);
        etat.enLigne = nouveau;
        etat.historique = await lirePublic('/_cms/historique.json').catch(() => etat.historique);
        message = 'Le site a été publié depuis un autre appareil pendant que vous travailliez. Vos modifications ont été reportées sur cette nouvelle version : vérifiez l’aperçu, puis publiez de nouveau.';
      } catch { /* on garde le message d'origine */ }
    } else if (e.code === 'jeton') {
      etat.publicationActive = false;
    } else if (e.code === 'mot_de_passe') {
      message = 'Le mot de passe a changé. Reconnectez-vous : vos modifications restent gardées dans ce navigateur.';
    }
    $('#d-titre').textContent = 'La publication n’a pas abouti';
    $('#d-sous').textContent = 'Le site en ligne n’a pas changé. Vos modifications sont toujours là.';
    $('#d-corps').replaceChildren(h('p', { class: 'echec' }, message));
    $('#d-pied').replaceChildren(
      e.code === 'mot_de_passe' ? h('button', { class: 'bouton sombre', type: 'button', onclick: deconnecter }, 'Se reconnecter')
        : h('button', { class: 'bouton sombre', type: 'button', onclick: () => d.close() }, 'Fermer'));
  } finally {
    etat.publication = false;
    d.removeEventListener('cancel', bloquerFermeture);
    construireListe();
    afficherEdition();
    majCompteur();
    rendreApercu();
    if (etat.onglet !== 'textes') afficherOnglet(etat.onglet);
  }
}
function bloquerFermeture(e) { e.preventDefault(); }

demarrer();

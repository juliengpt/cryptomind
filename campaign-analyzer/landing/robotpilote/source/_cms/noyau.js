/* Noyau de l'administration de robotpilote.com.
   Le même fichier sert à la page /admin (navigateur) et à la fonction /api/cms (Node) :
   même liste de champs, mêmes limites, même rendu. Aucune dépendance, aucun module Node.

   Mise en forme autorisée dans les textes :
     **gras**            → <strong>
     [texte](adresse)    → lien (https://…, mailto:…, /chemin ou #ancre)
     [[à compléter]]     → surlignage jaune « à compléter »
     retour à la ligne   → <br> (champs « texte » seulement)
   Les espaces insécables du français (avant ? ! : ;, entre un nombre et son unité)
   et l'apostrophe typographique sont ajoutés au rendu : on tape du texte normal. */

export const SECTIONS = [
  { id: 'entete', titre: 'En-tête' },
  { id: 'hero', titre: 'Haut de page' },
  { id: 'formulaire', titre: 'Formulaire' },
  { id: 'robot', titre: '01 · Le robot' },
  { id: 'app', titre: 'Écran du robot (illustration)' },
  { id: 'temps', titre: '02 · Votre temps' },
  { id: 'etapes', titre: '03 · Comment ça marche' },
  { id: 'faq', titre: '04 · Questions fréquentes' },
  { id: 'final', titre: 'Appel final' },
  { id: 'pied', titre: 'Bas de page' },
  { id: 'reglages', titre: 'Réglages' },
];

// type : 'ligne' (une ligne), 'texte' (plusieurs lignes), 'brut' (sans mise en forme), 'url'
const C = (cle, section, libelle, type, max, defaut, aide = '') => ({ cle, section, libelle, type, max, defaut, aide });

export const ADRESSE_FORMULAIRE =
  'https://script.google.com/macros/s/AKfycbxeHIJbFeIJASyUJgBKC13-Kw2aDzceQUs99rBSlVnVmHepQBepxdgbvn4iubbOQl_ndg/exec';

export const CHAMPS = [
  C('marque', 'entete', 'Nom de la marque', 'brut', 40, 'Robot Pilote', 'Repris dans l’en-tête, le bas de page et l’écran du robot.'),
  C('entete.bouton', 'entete', 'Bouton en haut à droite', 'ligne', 30, 'Être rappelé', 'Visible sur ordinateur et tablette.'),

  C('hero.badge', 'hero', 'Badge au-dessus du titre', 'ligne', 50, 'Robot de trading automatique'),
  C('hero.titre', 'hero', 'Titre principal', 'ligne', 90, 'Pas le temps de suivre les marchés ?'),
  C('hero.titre2', 'hero', 'Titre principal, 2e ligne (orange)', 'ligne', 60, 'Le robot s’en charge.'),
  C('hero.sous_titre', 'hero', 'Texte sous le titre', 'texte', 240, 'La stratégie d’un trader professionnel, exécutée automatiquement pour vous. Vous gardez la main à chaque instant.'),
  C('hero.bouton1', 'hero', 'Bouton principal', 'ligne', 30, 'Être rappelé', 'Mène au formulaire.'),
  C('hero.bouton2', 'hero', 'Bouton secondaire', 'ligne', 30, 'Comment ça marche', 'Mène à la section « Comment ça marche ».'),
  C('hero.photo_phrase', 'hero', 'Photo du haut : phrase', 'ligne', 90, 'Pendant que le robot suit les marchés, vous gardez votre temps.'),
  C('hero.photo_legende', 'hero', 'Photo du haut : légende (prénom)', 'ligne', 60, '', 'Vide = pas de légende. Un prénom avec « client » seulement sur la vraie photo de ce client et avec son accord écrit : sur une photo d’illustration, ce serait un faux témoignage.'),
  C('hero.photo_alt', 'hero', 'Photo du haut : description', 'brut', 200, 'Un homme d’une cinquantaine d’années en veste sombre, souriant, regarde l’objectif, son téléphone à la main.', 'Lue à voix haute aux personnes malvoyantes. Décrivez ce que montre la photo.'),
  C('hero.point1', 'hero', 'Point fort 1', 'ligne', 70, 'Stratégie conçue par un trader professionnel'),
  C('hero.point2', 'hero', 'Point fort 2', 'ligne', 70, 'Exécution automatique, sans suivre les cours'),
  C('hero.point3', 'hero', 'Point fort 3', 'ligne', 70, 'Arrêt du robot à tout moment'),
  C('hero.chiffre1', 'hero', 'Chiffre 1', 'ligne', 12, '15 min'),
  C('hero.legende1', 'hero', 'Légende du chiffre 1', 'ligne', 40, 'de démo en ligne'),
  C('hero.chiffre2', 'hero', 'Chiffre 2', 'ligne', 12, '24 h'),
  C('hero.legende2', 'hero', 'Légende du chiffre 2', 'ligne', 40, 'pour être rappelé'),
  C('hero.chiffre3', 'hero', 'Chiffre 3', 'ligne', 12, '249 €'),
  C('hero.legende3', 'hero', 'Légende du chiffre 3', 'ligne', 40, 'pour activer le robot'),
  C('hero.vignette_titre', 'hero', 'Vignette flottante : titre', 'ligne', 30, 'Robot activé', 'Visible sur grand écran seulement.'),
  C('hero.vignette_texte', 'hero', 'Vignette flottante : texte', 'ligne', 40, 'Stratégie appliquée', 'Visible sur grand écran seulement.'),

  C('inscription.titre', 'formulaire', 'Titre à côté du formulaire', 'ligne', 90, 'Voyez le robot avant de décider.'),
  C('inscription.texte', 'formulaire', 'Texte à côté du formulaire', 'texte', 240, 'Un conseiller vous rappelle et vous montre le robot en ligne. Aucun paiement n’est demandé à cette étape.'),
  C('form.titre', 'formulaire', 'Titre du formulaire', 'ligne', 40, 'Être rappelé'),
  C('form.intro', 'formulaire', 'Phrase sous le titre', 'ligne', 120, 'Un conseiller vous montre le robot en **15 min**.', 'Masquée sur les écrans d’ordinateur peu hauts.'),
  C('form.question', 'formulaire', 'Question sur l’investissement', 'ligne', 100, 'Prêt à investir dès 249 € pour activer le robot ?'),
  C('form.choix1', 'formulaire', 'Réponse « oui »', 'ligne', 40, 'Oui, je suis prêt', 'Enregistrée « oui » dans la feuille, quel que soit le texte.'),
  C('form.choix2', 'formulaire', 'Réponse « pas encore »', 'ligne', 40, 'Je veux d’abord comprendre', 'Enregistrée « comprendre » dans la feuille, quel que soit le texte.'),
  C('form.consentement', 'formulaire', 'Case de consentement', 'ligne', 300, 'J’accepte d’être recontacté au sujet de cette offre ([politique de confidentialité](/confidentialite/)).', 'Ce texte est enregistré avec chaque demande, comme preuve de l’accord. Il doit rester cohérent avec la politique de confidentialité.'),
  C('form.bouton', 'formulaire', 'Bouton d’envoi', 'ligne', 30, 'Être rappelé'),
  C('form.rassurance1', 'formulaire', 'Réassurance 1', 'ligne', 30, 'Appel gratuit'),
  C('form.rassurance2', 'formulaire', 'Réassurance 2', 'ligne', 30, 'Sans engagement'),
  C('form.rassurance3', 'formulaire', 'Réassurance 3', 'ligne', 30, 'Données jamais revendues'),
  C('form.risque', 'formulaire', 'Avertissement sur les risques', 'texte', 700, 'Investir comporte un risque de perte en capital, jusqu’à la totalité de la somme investie. Aucune performance n’est garantie.', 'Mention obligatoire. Vous pouvez la réécrire ou la compléter, mais elle doit garder les mots « risque de perte en capital ».'),
  C('form.merci_note', 'formulaire', 'Écran de remerciement : conseil', 'texte', 180, 'Le numéro qui s’affichera peut vous être inconnu : pensez à décrocher.', 'S’affiche après l’envoi du formulaire.'),

  C('robot.etiquette', 'robot', 'Petit intitulé', 'ligne', 40, '01 // Le robot'),
  C('robot.titre', 'robot', 'Titre', 'ligne', 100, 'Une stratégie de trader. Exécutée par un robot.'),
  C('robot.intro', 'robot', 'Texte d’introduction', 'texte', 280, 'Le robot applique automatiquement une stratégie conçue par un trader professionnel. Vous n’avez rien à surveiller, et vous gardez la main.'),
  C('robot.tuile1_titre', 'robot', 'Encadré 1 : titre', 'ligne', 40, 'Une stratégie humaine'),
  C('robot.tuile1_texte', 'robot', 'Encadré 1 : texte', 'texte', 160, 'Conçue par un trader professionnel, pas improvisée par une machine.'),
  C('robot.tuile2_titre', 'robot', 'Encadré 2 : titre', 'ligne', 40, 'Exécution automatique'),
  C('robot.tuile2_texte', 'robot', 'Encadré 2 : texte', 'texte', 160, 'Le robot applique la stratégie à votre place, sans que vous ayez à suivre les cours.'),
  C('robot.tuile3_titre', 'robot', 'Encadré 3 : titre', 'ligne', 40, 'Vous gardez la main'),
  C('robot.tuile3_texte', 'robot', 'Encadré 3 : texte', 'texte', 160, 'Vous pouvez arrêter le robot quand vous le souhaitez.'),
  C('robot.tuile4_titre', 'robot', 'Encadré 4 : titre', 'ligne', 40, 'Vos fonds chez vous'),
  C('robot.tuile4_texte', 'robot', 'Encadré 4 : texte', 'texte', 160, 'Ils restent sur votre compte. Le robot n’exécute que la stratégie.'),

  C('robot.note', 'robot', 'Petite mention sous l’écran du robot', 'ligne', 160, 'Illustration. L’interface réelle vous est présentée pendant l’appel.'),
  C('app.titre', 'app', 'Titre de l’écran', 'ligne', 24, 'Mon robot'),
  C('app.statut_libelle', 'app', 'Libellé du statut', 'ligne', 20, 'Statut'),
  C('app.statut', 'app', 'Statut', 'ligne', 24, 'Robot activé'),
  C('app.direct', 'app', 'Ligne verte', 'ligne', 50, 'Stratégie appliquée automatiquement'),
  C('app.ligne1_libelle', 'app', 'Ligne 1 : libellé', 'ligne', 20, 'Stratégie'),
  C('app.ligne1_valeur', 'app', 'Ligne 1 : valeur', 'ligne', 28, 'Trader professionnel'),
  C('app.ligne2_libelle', 'app', 'Ligne 2 : libellé', 'ligne', 20, 'Exécution'),
  C('app.ligne2_valeur', 'app', 'Ligne 2 : valeur', 'ligne', 28, 'Automatique'),
  C('app.ligne3_libelle', 'app', 'Ligne 3 : libellé', 'ligne', 20, 'Vos fonds'),
  C('app.ligne3_valeur', 'app', 'Ligne 3 : valeur', 'ligne', 28, 'Sur votre compte'),
  C('app.ligne4_libelle', 'app', 'Ligne 4 : libellé', 'ligne', 20, 'Activation'),
  C('app.ligne4_valeur', 'app', 'Ligne 4 : valeur', 'ligne', 28, 'Dès 249 €'),
  C('app.bouton', 'app', 'Bouton du bas', 'ligne', 30, 'Arrêter le robot'),

  C('temps.etiquette', 'temps', 'Petit intitulé', 'ligne', 40, '02 // Votre temps'),
  C('temps.titre', 'temps', 'Titre', 'ligne', 100, 'Vous avez mieux à faire que surveiller des courbes.'),
  C('temps.texte', 'temps', 'Texte', 'texte', 280, 'Le robot applique la stratégie pendant que vous travaillez ou profitez de votre soirée. Un bouton suffit pour l’arrêter.'),
  C('temps.bouton', 'temps', 'Bouton', 'ligne', 30, 'Voir la démo'),
  C('photo.vignette_titre', 'temps', 'Vignette sur la photo : titre', 'ligne', 30, 'Robot activé'),
  C('photo.vignette_texte', 'temps', 'Vignette sur la photo : texte', 'ligne', 40, 'Vous, vous profitez.'),
  C('photo.alt', 'temps', 'Description de la photo', 'brut', 200, 'Un homme d’une quarantaine d’années, détendu sur son canapé, regarde par la fenêtre, son téléphone à la main.', 'Lue à voix haute aux personnes malvoyantes. Décrivez ce que montre la photo.'),

  C('etapes.etiquette', 'etapes', 'Petit intitulé', 'ligne', 40, '03 // Comment ça marche'),
  C('etapes.titre', 'etapes', 'Titre', 'ligne', 100, 'Trois étapes. Vous décidez.'),
  C('etapes.intro', 'etapes', 'Phrase à côté du titre', 'texte', 200, 'Rien n’est activé sans votre accord.'),
  C('etapes.e1_titre', 'etapes', 'Étape 1 : titre', 'ligne', 60, 'Vous laissez vos coordonnées'),
  C('etapes.e1_texte', 'etapes', 'Étape 1 : texte', 'texte', 240, 'Moins d’une minute. Aucun paiement n’est demandé à cette étape.'),
  C('etapes.e2_titre', 'etapes', 'Étape 2 : titre', 'ligne', 60, 'Un conseiller vous rappelle'),
  C('etapes.e2_texte', 'etapes', 'Étape 2 : texte', 'texte', 240, 'Sous 24 heures ouvrées. Il vous montre le robot en 15 minutes, frais et conditions de retrait compris.'),
  C('etapes.e3_titre', 'etapes', 'Étape 3 : titre', 'ligne', 60, 'Vous décidez'),
  C('etapes.e3_texte', 'etapes', 'Étape 3 : texte', 'texte', 240, 'Vous activez le robot à partir de 249 €, ou vous en restez là. Vous pouvez demander l’effacement de vos coordonnées à tout moment.'),

  C('faq.etiquette', 'faq', 'Petit intitulé', 'ligne', 40, '04 // Questions fréquentes'),
  C('faq.titre', 'faq', 'Titre', 'ligne', 100, 'Vos questions, nos réponses.'),

  C('final.titre', 'final', 'Titre', 'ligne', 100, 'Voyez le robot fonctionner en 15 minutes.'),
  C('final.texte', 'final', 'Texte', 'texte', 240, 'Un conseiller vous montre la stratégie, l’exécution et les conditions. Ensuite, vous décidez.'),
  C('final.bouton', 'final', 'Bouton', 'ligne', 40, 'Être rappelé par un conseiller'),
  C('final.petit', 'final', 'Petite ligne sous le bouton', 'ligne', 120, 'Appel gratuit et sans engagement · Activation à partir de 249 €'),
  C('barre.bouton', 'final', 'Bouton collant (téléphone)', 'ligne', 40, 'Être rappelé par un conseiller', 'Apparaît en bas de l’écran sur téléphone, une fois le formulaire dépassé.'),

  C('pied.editeur', 'pied', 'Mentions légales : éditeur', 'texte', 500, 'Éditrice du site : Delphine Mialhe, 14 Allée Claude Debussy, [[code postal et ville]], France · [mialhedelphine@proton.me](mailto:mialhedelphine@proton.me) · +33 6 81 94 88 08. Directrice de la publication : Delphine Mialhe.', 'Obligatoire : nom, adresse complète, téléphone ou e-mail, directeur de la publication.'),
  C('pied.hebergeur', 'pied', 'Mentions légales : hébergeur', 'texte', 300, 'Hébergeur : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis · privacy@vercel.com.'),
  C('pied.informatif', 'pied', 'Mention « contenu informatif »', 'texte', 300, 'Contenu informatif : ni conseil en investissement, ni recommandation personnalisée.'),
  C('pied.photos', 'pied', 'Mention sur les illustrations', 'texte', 300, 'Photos d’illustration générées par intelligence artificielle. Les écrans de l’application sont des illustrations. © 2026 Robot Pilote.', 'Si vous mettez une vraie photo, adaptez cette phrase.'),

  C('page.titre', 'reglages', 'Titre de l’onglet du navigateur', 'brut', 90, 'Pas le temps de suivre les marchés ? Le robot s’en charge — Robot Pilote', 'Affiché dans l’onglet et dans les résultats de recherche.'),
  C('page.description', 'reglages', 'Description (Google et partages)', 'brut', 200, 'La stratégie d’un trader professionnel, exécutée automatiquement par un robot. Démo de 15 minutes avec un conseiller, sans engagement.', 'Texte affiché sous le titre quand le lien est partagé.'),
  C('formulaire.adresse', 'reglages', 'Adresse de réception des demandes', 'url', 200, ADRESSE_FORMULAIRE, 'Adresse « /exec » du script Google de la feuille « Leads Robot Pilote ». Vide : le formulaire reste en mode maquette et n’envoie rien.'),
];

export const FAQ_MAX = 12;
export const FAQ_Q_MAX = 140;
export const FAQ_R_MAX = 700;
export const FAQ_DEFAUT = [
  { q: 'Combien faut-il investir pour démarrer ?', r: 'À partir de 249 €. C’est la mise de départ qui active le robot. Le conseiller vous présente les conditions pendant l’appel, avant toute décision de votre part.' },
  { q: 'Faut-il s’y connaître en trading ?', r: 'Non. La stratégie est conçue par un trader professionnel et appliquée automatiquement. Le conseiller vous explique son fonctionnement pas à pas.' },
  { q: 'Quels sont les frais et les conditions de retrait ?', r: 'Ils vous sont présentés avant toute activation. Ne décidez rien sans les avoir lus.' },
  { q: 'Puis-je arrêter le robot ?', r: 'Oui, quand vous le souhaitez. Vos fonds restent sur votre compte.' },
  { q: 'Comment vérifier que la société est autorisée ?', r: 'Le nom et le numéro d’agrément de la société partenaire figurent en bas de cette page. Vous pouvez les contrôler en France sur le registre [REGAFI](https://www.regafi.fr) et les listes noires de l’[AMF](https://www.amf-france.org), en Suisse auprès de la [FINMA](https://www.finma.ch/fr/).' },
  { q: 'Que deviennent mes coordonnées ?', r: 'Elles servent uniquement à vous rappeler au sujet de cette offre. Elles ne sont ni vendues ni cédées. Le détail figure dans notre [politique de confidentialité](/confidentialite/).' },
];

/** Photos modifiables : libellé, section, champ de description, cadrage conseillé. */
export const IMAGES = {
  hero: { libelle: 'Photo du haut de page', section: 'hero', alt: 'hero.photo_alt', conseil: 'Grande photo à droite du haut de page, fondue dans le bleu par la gauche. Portrait à peu près carré, personne au centre, fond sombre et uni, visage dans le tiers haut.' },
  photo: { libelle: 'Photo « Votre temps »', section: 'temps', alt: 'photo.alt', conseil: 'Cadre presque carré, recadré au centre : une photo verticale, sujet au centre, rend le mieux.' },
};

export const IMAGES_DEFAUT = {
  hero: { s720: 'img/accueil-pub-720.webp', l720: 720, h720: 801, s1200: 'img/accueil-pub-1200.webp', l1200: 1200 },
  photo: { s720: 'img/salon-720.webp', l720: 720, h720: 900, s1200: 'img/salon-1200.webp', l1200: 1200 },
};

export const RE_ADRESSE = /^https:\/\/(script\.google\.com\/macros\/s\/[\w-]{20,}\/exec|hooks\.zapier\.com\/hooks\/catch\/\d+\/\w+\/?)$/;
export const RE_IMAGE = /^(img|medias)\/[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.(webp|jpe?g|png)$/;
export const RE_MEDIA = /^medias\/[a-z0-9]{6,20}-(720|1200)\.(webp|jpg)$/;

const DEF = new Map(CHAMPS.map((d) => [d.cle, d]));
const RE_FAQ = /^faq\.(\d+)\.(q|r)$/;

/* ---------- Accès aux champs ---------- */

export function definition(cle) {
  const m = RE_FAQ.exec(cle);
  if (m) {
    const n = Number(m[1]) + 1;
    return m[2] === 'q'
      ? { cle, section: 'faq', libelle: `Question ${n}`, type: 'ligne', max: FAQ_Q_MAX, defaut: '', aide: '' }
      : { cle, section: 'faq', libelle: `Réponse ${n}`, type: 'texte', max: FAQ_R_MAX, defaut: '', aide: '' };
  }
  return DEF.get(cle) || null;
}

export function lire(contenu, cle) {
  const m = RE_FAQ.exec(cle);
  if (m) return contenu.faq?.[Number(m[1])]?.[m[2]] ?? '';
  return contenu.champs?.[cle] ?? '';
}

export function ecrire(contenu, cle, valeur) {
  const m = RE_FAQ.exec(cle);
  if (m) { const item = contenu.faq?.[Number(m[1])]; if (item) item[m[2]] = valeur; return; }
  if (DEF.has(cle)) contenu.champs[cle] = valeur;
}

/* ---------- Validation ---------- */

const sansAccents = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');

export function nettoyer(v, type) {
  let s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ');
  if (type === 'texte') s = s.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n');
  else s = s.replace(/\s+/g, ' ');
  return s.trim();
}

function imageValide(im) {
  if (!im || typeof im !== 'object') return false;
  const entier = (x) => Number.isInteger(x) && x > 0 && x <= 6000;
  return RE_IMAGE.test(im.s720) && RE_IMAGE.test(im.s1200) && entier(im.l720) && entier(im.h720) && entier(im.l1200);
}

/** Rend un contenu complet et propre. strict : refuse au lieu de corriger (publication). */
export function normaliser(entree, { strict = false } = {}) {
  const e = entree && typeof entree === 'object' ? entree : {};
  const src = e.champs && typeof e.champs === 'object' ? e.champs : {};
  const champs = {};
  for (const d of CHAMPS) {
    const v = nettoyer(typeof src[d.cle] === 'string' ? src[d.cle] : d.defaut, d.type);
    if (strict && v.length > d.max) throw new Error(`« ${d.libelle} » est trop long : ${v.length} caractères pour ${d.max} au maximum.`);
    if (strict && d.type === 'url' && v && !RE_ADRESSE.test(v)) throw new Error(`« ${d.libelle} » : adresse non reconnue. Collez l’adresse qui finit par /exec, donnée par Apps Script.`);
    champs[d.cle] = v;
  }

  if (strict && !sansAccents(texteSeul(champs['form.risque'])).includes('risque de perte en capital')) {
    throw new Error('« Avertissement sur les risques » : gardez les mots « risque de perte en capital » (mention obligatoire). Vous pouvez ajouter ce que vous voulez autour.');
  }

  const brute = Array.isArray(e.faq) ? e.faq : FAQ_DEFAUT;
  const faq = brute
    .filter((x) => x && typeof x === 'object')
    .map((x) => ({ q: nettoyer(x.q, 'ligne'), r: nettoyer(x.r, 'texte') }))
    .filter((x) => x.q || x.r);
  if (strict) {
    if (faq.length > FAQ_MAX) throw new Error(`${FAQ_MAX} questions au maximum.`);
    faq.forEach((x, i) => {
      if (!x.q) throw new Error(`Question ${i + 1} : la question est vide.`);
      if (x.q.length > FAQ_Q_MAX) throw new Error(`Question ${i + 1} : ${FAQ_Q_MAX} caractères au maximum.`);
      if (x.r.length > FAQ_R_MAX) throw new Error(`Réponse ${i + 1} : ${FAQ_R_MAX} caractères au maximum.`);
    });
  }

  const images = {};
  for (const [nom, defaut] of Object.entries(IMAGES_DEFAUT)) {
    const im = e.images?.[nom];
    // Les images fournies avec le site (img/…) suivent le gabarit ; seules les photos envoyées depuis l'admin (medias/…) sont du contenu.
    if (imageValide(im) && !im.s720.startsWith('img/')) images[nom] = { s720: im.s720, l720: im.l720, h720: im.h720, s1200: im.s1200, l1200: im.l1200 };
    else if (strict && im && !imageValide(im)) throw new Error(`${IMAGES[nom]?.libelle || 'Photo'} : fichier non valide. Choisissez-la de nouveau.`);
    else images[nom] = { ...defaut };
  }

  return {
    version: Number.isInteger(e.version) && e.version >= 0 ? e.version : 0,
    maj: typeof e.maj === 'string' ? e.maj.slice(0, 40) : '',
    champs, faq, images,
  };
}

export function imagesUtilisees(contenu) {
  return Object.values(contenu.images || {}).flatMap((im) => [im.s720, im.s1200]);
}

export function contenuParDefaut() {
  return normaliser({ version: 1 });
}

/* ---------- Différences (compteur, résumé de publication, historique) ---------- */

export function differences(a, b) {
  const A = normaliser(a), B = normaliser(b);
  const out = [];
  for (const d of CHAMPS) {
    if (A.champs[d.cle] !== B.champs[d.cle]) out.push({ cle: d.cle, section: d.section, libelle: d.libelle, avant: A.champs[d.cle], apres: B.champs[d.cle] });
  }
  if (A.faq.length !== B.faq.length) {
    out.push({ cle: 'faq', section: 'faq', libelle: 'Questions fréquentes', avant: `${A.faq.length} questions`, apres: `${B.faq.length} questions` });
  } else {
    B.faq.forEach((x, i) => {
      if (x.q !== A.faq[i].q) out.push({ cle: `faq.${i}.q`, section: 'faq', libelle: `Question ${i + 1}`, avant: A.faq[i].q, apres: x.q });
      if (x.r !== A.faq[i].r) out.push({ cle: `faq.${i}.r`, section: 'faq', libelle: `Réponse ${i + 1}`, avant: A.faq[i].r, apres: x.r });
    });
  }
  for (const nom of Object.keys(IMAGES_DEFAUT)) {
    if (JSON.stringify(A.images[nom]) !== JSON.stringify(B.images[nom])) out.push({ cle: 'image.' + nom, section: IMAGES[nom].section, libelle: IMAGES[nom].libelle, avant: '', apres: 'Nouvelle photo' });
  }
  return out;
}

/* ---------- Rendu ---------- */

const NB = '\u00a0';
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

/** Typographie française : apostrophe courbe et espaces insécables. */
export function typo(s) {
  return String(s)
    .replace(/(\p{L})'(?=\p{L})/gu, '$1’')
    .replace(/[ \u00a0]+([?!:;»])/g, NB + '$1')
    .replace(/«[ \u00a0]+/g, '«' + NB)
    .replace(/(\d)[ \u00a0]+(?=\d)/g, '$1' + NB)
    .replace(/(\d)[ \u00a0]+(?=(?:min|h|€|%|heures?|minutes?|secondes?|jours?|semaines?|mois|ans?|euros?|CHF|\$)(?!\p{L}))/gu, '$1' + NB);
}

const RE_MARQUES = /\*\*([\s\S]+?)\*\*|\[\[([\s\S]+?)\]\]|\[([^\[\]\n]+)\]\(([^()\s]+)\)|\n/g;
const RE_LIEN = /^(https:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|\/(?!\/)[^\s"'<>]*|#[\w-]*)$/;

function lien(texte, url) {
  if (!RE_LIEN.test(url)) return esc(typo(`[${texte}](${url})`));
  const onglet = /^(https:|\/)/.test(url) ? ' target="_blank" rel="noopener"' : '';
  return `<a href="${esc(url)}"${onglet}>${esc(typo(texte))}</a>`;
}

/** Texte saisi (avec **gras**, [liens](…), [[à compléter]]) → HTML sûr. */
export function versHtml(valeur, type = 'ligne') {
  let s = String(valeur ?? '');
  if (type !== 'texte') s = s.replace(/\s*\n\s*/g, ' ');
  if (type === 'brut' || type === 'url') return esc(typo(s));
  let out = '', i = 0, m;
  const re = new RegExp(RE_MARQUES.source, 'g');
  while ((m = re.exec(s))) {
    out += esc(typo(s.slice(i, m.index)));
    if (m[1] !== undefined) out += '<strong>' + versHtml(m[1], type) + '</strong>';
    else if (m[2] !== undefined) out += '<span class="todo">' + esc(typo(m[2])) + '</span>';
    else if (m[3] !== undefined) out += lien(m[3], m[4]);
    else out += '<br>';
    i = re.lastIndex;
  }
  return out + esc(typo(s.slice(i)));
}

/** Texte sans mise en forme (attributs, résumés). */
export function texteSeul(valeur) {
  return String(valeur ?? '')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/\[\[([\s\S]+?)\]\]/g, '$1')
    .replace(/\[([^\[\]\n]+)\]\(([^()\s]+)\)/g, '$1')
    .replace(/\s*\n\s*/g, ' ');
}

function rendreFaq(faq) {
  return faq.map((x, i) =>
    `<details data-cms-faq="${i}">\n` +
    `          <summary><span data-cms="faq.${i}.q">${versHtml(x.q, 'ligne')}</span></summary>\n` +
    `          <p data-cms="faq.${i}.r">${versHtml(x.r, 'texte')}</p>\n` +
    `        </details>`
  ).join('\n        ');
}

/**
 * Gabarit + contenu → page HTML complète.
 * Jetons du gabarit : {{champ:cle}} {{brut:cle}} {{json:cle}} {{image:nom.prop}} {{special:nom}} {{faq}}
 * apercu : ajoute <base href="/"> et accepte des adresses d'images locales (medias).
 */
export function rendrePage(gabarit, contenu, { apercu = false, medias = {} } = {}) {
  const c = normaliser(contenu);
  const img = (p) => (apercu && medias[p]) || p;
  const v = (cle) => texteSeul(c.champs[cle]);

  let html = gabarit.replace(/\{\{(?:(champ|brut|json|image|special):([\w.]+)|(faq))\}\}/g, (tout, genre, cle, faq) => {
    if (faq) return rendreFaq(c.faq);
    if (genre === 'image') {
      const [nom, prop] = cle.split('.');
      const x = c.images[nom]?.[prop];
      if (x === undefined) throw new Error('Gabarit : image inconnue ' + cle);
      return esc(typeof x === 'string' ? img(x) : String(x));
    }
    if (genre === 'special') {
      const srcset = /^(\w+)\.srcset$/.exec(cle);
      if (srcset && c.images[srcset[1]]) {
        const p = c.images[srcset[1]];
        return esc(`${img(p.s720)} ${p.l720}w, ${img(p.s1200)} ${p.l1200}w`);
      }
      if (cle === 'app.description') {
        const lignes = [1, 2, 3, 4].map((i) => `${v(`app.ligne${i}_libelle`)} : ${v(`app.ligne${i}_valeur`)}`);
        return esc(typo(`Illustration de l’application : ${v('app.statut')}, ${lignes.join(', ')}, bouton « ${v('app.bouton')} ».`));
      }
      throw new Error('Gabarit : jeton spécial inconnu ' + cle);
    }
    const d = DEF.get(cle);
    if (!d) throw new Error('Gabarit : champ inconnu ' + cle);
    if (genre === 'champ') return versHtml(c.champs[cle], d.type);
    if (genre === 'brut') return esc(typo(texteSeul(c.champs[cle])));
    return JSON.stringify(c.champs[cle]).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  });

  if (apercu) html = html.replace(/<head>/i, '<head><base href="/">');
  return html;
}

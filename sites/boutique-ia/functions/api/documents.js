/**
 * /api/documents — depot des pieces justificatives par le client.
 *
 *   POST   /api/documents          multipart: genre + fichier  -> depose
 *   DELETE /api/documents?id=...                               -> retire un depot
 *
 * Le fichier part dans R2 (liaison `DOCS`), la ligne de suivi dans D1. Les deux
 * doivent aller ensemble : si l'insertion en base echoue apres l'ecriture R2, on
 * efface l'objet, sinon la base ignorerait un fichier qui existe pourtant.
 *
 * Le telechargement n'est pas ici : seule l'equipe relit les pieces, et elle
 * passe par /api/admin/document. Le client voit ce qu'il a depose, pas le
 * contenu — il l'a deja sur son appareil.
 *
 * Verification de session recopiee comme dans dossier.js et messages.js : sous
 * Pages, chaque fichier de « functions/ » devient une route, et un module
 * partage n'est pas testable avant le premier deploiement.
 */

const GENRES = ['identite', 'domicile'];

/**
 * Types de piece d'identite acceptes, et les faces que chacun exige.
 *
 * C'est ici, et nulle part ailleurs, que se decide combien d'images sont
 * attendues. Un passeport se photographie en une page ; une carte et un titre
 * de sejour portent la moitie des informations au dos. Demander « une ou deux
 * images » sans dire laquelle est la meilleure facon de recevoir deux fois le
 * recto.
 */
const TYPES_PIECE = {
  cni:       ['recto', 'verso'],
  passeport: ['unique'],
  sejour:    ['recto', 'verso'],
};

const TAILLE_MAX = 8 * 1024 * 1024;     // 8 Mo : une photo de piece, pas un film
const MAX_PAR_DOSSIER = 12;             // garde-fou, pas une regle metier
const MAX_PAR_HEURE = 10;

/**
 * Types acceptes, avec leur signature. On ne fait **aucune** confiance au
 * type annonce par le navigateur : il est choisi par l'appelant. Un .html
 * renomme en .jpg passerait, et servi plus tard sur notre domaine il
 * executerait son script. On lit donc les premiers octets.
 */
const SIGNATURES = [
  { mime: 'image/jpeg', ext: 'jpg',  test: (b) => b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF },
  { mime: 'image/png',  ext: 'png',  test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47
                                                && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A },
  { mime: 'image/webp', ext: 'webp', test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
                                                && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 },
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
];

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
});

async function sessionCourante(request, DB) {
  const m = (request.headers.get('cookie') || '')
    .match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom, d.statut, d.transmis_le
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], new Date().toISOString()).first();
}

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Garde un nom lisible pour l'equipe sans laisser passer de chemin ni de
 * caractere de controle. Le nom n'est jamais utilise comme cle de stockage.
 */
function nomPropre(nom) {
  return String(nom || 'piece')
    .replace(/[\\/]/g, '-')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 120) || 'piece';
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  // La session d'abord : l'etat de notre stockage ne regarde pas un anonyme.
  const s = await sessionCourante(request, env.DB);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);
  if (!env.DOCS) return json({ ok: false, erreur: 'stockage_absent' }, 503);

  // Refus net plutot qu'un depot silencieux dans un dossier deja clos.
  if (s.statut === 'refuse' || s.statut === 'abandonne') {
    return json({ ok: false, erreur: 'dossier_clos' }, 409);
  }

  let form;
  try { form = await request.formData(); }
  catch { return json({ ok: false, erreur: 'formulaire' }, 400); }

  const genre = String(form.get('genre') || '');
  if (!GENRES.includes(genre)) return json({ ok: false, erreur: 'genre' }, 400);

  // Pour une piece d'identite, le type et la face sont exiges. Pour le reste,
  // ils sont imposes : le client n'a pas a les choisir.
  let typePiece = null;
  let face = 'unique';
  if (genre === 'identite') {
    typePiece = String(form.get('type_piece') || '');
    face = String(form.get('face') || '');
    if (!TYPES_PIECE[typePiece]) return json({ ok: false, erreur: 'type_piece' }, 400);
    if (TYPES_PIECE[typePiece].indexOf(face) < 0) return json({ ok: false, erreur: 'face' }, 400);
  }

  const fichier = form.get('fichier');
  if (!fichier || typeof fichier.arrayBuffer !== 'function') {
    return json({ ok: false, erreur: 'fichier_absent' }, 400);
  }
  if (fichier.size > TAILLE_MAX) return json({ ok: false, erreur: 'trop_lourd' }, 413);
  if (fichier.size === 0) return json({ ok: false, erreur: 'fichier_vide' }, 400);

  const octets = new Uint8Array(await fichier.arrayBuffer());
  const signature = SIGNATURES.find((t) => octets.length >= 12 && t.test(octets));
  if (!signature) return json({ ok: false, erreur: 'type_refuse' }, 415);

  const maintenant = new Date().toISOString();
  const ilYaUneHeure = new Date(Date.now() - 3600e3).toISOString();

  const [total, recents] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM documents WHERE dossier_id = ?')
      .bind(s.dossier_id).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM documents WHERE dossier_id = ? AND depose_le > ?')
      .bind(s.dossier_id, ilYaUneHeure).first(),
  ]);
  if (total && total.n >= MAX_PAR_DOSSIER) return json({ ok: false, erreur: 'trop_de_pieces' }, 429);
  if (recents && recents.n >= MAX_PAR_HEURE) return json({ ok: false, erreur: 'cadence' }, 429);

  // Coherence du volet identite : un seul type a la fois, une seule fois chaque
  // face. Sans ce controle on recoit deux rectos et on ne s'en apercoit qu'au
  // moment de relire le dossier. Une piece refusee ne compte plus : il faut
  // bien pouvoir renvoyer la face qu'on a demande de refaire.
  if (genre === 'identite') {
    const deja = await env.DB.prepare(
      `SELECT type_piece, face FROM documents
        WHERE dossier_id = ? AND genre = 'identite' AND etat != 'refuse'`
    ).bind(s.dossier_id).all();
    const lignes = (deja && deja.results) || [];
    if (lignes.some((l) => l.type_piece && l.type_piece !== typePiece)) {
      return json({ ok: false, erreur: 'type_incoherent' }, 409);
    }
    if (lignes.some((l) => l.face === face)) {
      return json({ ok: false, erreur: 'face_deja_deposee' }, 409);
    }
  }

  const id = crypto.randomUUID();
  // La cle est construite par nous seuls : ni le nom ni le type annonce n'y entrent.
  const cle = `dossiers/${s.dossier_id}/${id}.${signature.ext}`;
  const nom = nomPropre(fichier.name);

  await env.DOCS.put(cle, octets, {
    httpMetadata: { contentType: signature.mime },
    customMetadata: { dossier: s.dossier_id, genre },
  });

  try {
    await env.DB.prepare(
      `INSERT INTO documents (id, dossier_id, genre, type_piece, face, cle_r2,
         nom_origine, type_mime, taille, etat, depose_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'depose', ?)`
    ).bind(id, s.dossier_id, genre, typePiece, face, cle, nom,
           signature.mime, fichier.size, maintenant).run();
  } catch (e) {
    // La base n'a pas pris : on ne laisse pas un objet orphelin derriere nous.
    await env.DOCS.delete(cle).catch(() => {});
    return json({ ok: false, erreur: 'enregistrement' }, 500);
  }

  waitUntil(env.DB.prepare(
    'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
  ).bind(s.dossier_id, 'piece_deposee', `${genre} — ${nom}`, maintenant).run().catch(() => {}));

  // L'equipe doit savoir qu'il y a a relire. waitUntil, sinon l'envoi est
  // annule des que la reponse part.
  if (env.RESEND_API_KEY) {
    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [env.EMAIL_EQUIPE || 'contact@ouvrebox.com'],
        reply_to: s.email,
        subject: `Piece deposee (${genre}${typePiece ? ` ${typePiece}/${face}` : ''})`
          + ` — ${s.prenom} <${s.email}>`,
        html: `<p style="font-family:sans-serif">${echappe(s.prenom)} a depose une piece : `
          + `<b>${echappe(genre)}</b>${typePiece ? ` — ${echappe(typePiece)} (${echappe(face)})` : ''}`
          + ` — ${echappe(nom)} (${Math.round(fichier.size / 1024)} Ko).</p>`
          + `<p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe(s.dossier_id)}</p>`,
      }),
    }).catch(() => {}));
  }

  return json({
    ok: true,
    document: {
      genre, type_piece: typePiece, face,
      etat: 'depose', motif: null, nom_origine: nom, depose_le: maintenant,
    },
  });
}

/**
 * Retrait d'un depot. Possible tant que l'equipe ne l'a pas juge : une fois
 * accepte ou refuse, la piece fait partie de l'historique du controle et le
 * client ne peut plus la faire disparaitre.
 */
export async function onRequestDelete({ request, env, waitUntil }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const s = await sessionCourante(request, env.DB);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);
  if (!env.DOCS) return json({ ok: false, erreur: 'stockage_absent' }, 503);

  // Dossier en cours de controle : on ne retire plus. Sinon il suffirait de
  // transmettre puis de tout retirer pour laisser a l'equipe un dossier annonce
  // complet et vide. Le remplacement passe alors par la messagerie.
  if (s.statut === 'en_controle') return json({ ok: false, erreur: 'dossier_transmis' }, 409);

  const id = new URL(request.url).searchParams.get('id') || '';
  const d = await env.DB.prepare(
    'SELECT id, cle_r2, etat, genre, nom_origine FROM documents WHERE id = ? AND dossier_id = ?'
  ).bind(id, s.dossier_id).first();

  if (!d) return json({ ok: false, erreur: 'introuvable' }, 404);
  if (d.etat !== 'depose') return json({ ok: false, erreur: 'deja_controle' }, 409);

  await env.DB.prepare('DELETE FROM documents WHERE id = ? AND dossier_id = ?')
    .bind(id, s.dossier_id).run();
  await env.DOCS.delete(d.cle_r2).catch(() => {});

  waitUntil(env.DB.prepare(
    'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
  ).bind(s.dossier_id, 'piece_retiree', `${d.genre} — ${d.nom_origine || ''}`,
    new Date().toISOString()).run().catch(() => {}));

  return json({ ok: true });
}

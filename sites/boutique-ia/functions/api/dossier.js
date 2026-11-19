/**
 * GET /api/dossier — etat du dossier de la session en cours, et ses messages.
 *
 * Un seul appel sert toute la page de l'espace : etat, declarations, documents
 * attendus et fil de discussion. Moins d'allers-retours, et surtout un seul
 * controle de session.
 *
 * La verification de session est recopiee ici plutot que mise en commun : sous
 * Cloudflare Pages, chaque fichier de « functions/ » devient une route, et je
 * n'ai pas de moyen de tester le comportement des fichiers partages avant le
 * premier deploiement. Quinze lignes dupliquees valent mieux qu'une route
 * fantome en production.
 */

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
});

/**
 * Lit le cookie de session et renvoie le dossier, ou null.
 * `waitUntil` est exige : l'ecriture de la derniere activite se fait en arriere-plan,
 * et une promesse non enregistree est annulee des que le Worker repond.
 */
async function sessionCourante(request, DB, waitUntil) {
  const brut = request.headers.get('cookie') || '';
  const m = brut.match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;

  const maintenant = new Date().toISOString();
  const s = await DB.prepare(
    `SELECT s.jeton, s.dossier_id, d.email, d.prenom, d.nom, d.statut, d.cree_le, d.transmis_le,
            d.mandat_signe_le, d.mandat_version, d.societe_nom, d.societe_numero,
            d.d_identite, d.d_domicile, d.d_carte, d.d_dirigeant
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], maintenant).first();

  if (!s) return null;
  // Trace de derniere activite, sans bloquer la reponse.
  waitUntil(DB.prepare('UPDATE sessions SET vu_le = ? WHERE jeton = ?')
    .bind(maintenant, m[1]).run().catch(() => {}));
  return s;
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const s = await sessionCourante(request, env.DB, waitUntil);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);

  const [docs, msgs] = await Promise.all([
    env.DB.prepare(
      `SELECT id, genre, type_piece, face, etat, motif, nom_origine, taille, depose_le
         FROM documents WHERE dossier_id = ? ORDER BY depose_le`
    ).bind(s.dossier_id).all(),
    env.DB.prepare(
      `SELECT id, auteur, corps, cree_le
         FROM messages WHERE dossier_id = ? ORDER BY cree_le LIMIT 200`
    ).bind(s.dossier_id).all(),
  ]);

  // Marque comme lus les messages de l'equipe que le client vient de voir.
  waitUntil(env.DB.prepare(
    `UPDATE messages SET lu_le = ? WHERE dossier_id = ? AND auteur = 'equipe' AND lu_le IS NULL`
  ).bind(new Date().toISOString(), s.dossier_id).run().catch(() => {}));

  return json({
    ok: true,
    // Tant que R2 n'est pas lie, le depot ne peut pas aboutir. On le dit au
    // front plutot que de lui laisser afficher un bouton qui echouera.
    depot: !!env.DOCS,
    dossier: {
      prenom: s.prenom,
      nom: s.nom || '',
      email: s.email,
      statut: s.statut,
      ouvertLe: s.cree_le,
      transmisLe: s.transmis_le || null,
      mandatSigneLe: s.mandat_signe_le || null,
      mandatVersion: s.mandat_version || null,
      societe: s.societe_nom
        ? s.societe_nom + (s.societe_numero ? ' (n° ' + s.societe_numero + ')' : '')
        : null,
      declarations: {
        identite: !!s.d_identite,
        domicile: !!s.d_domicile,
        carte: !!s.d_carte,
        dirigeant: !!s.d_dirigeant,
      },
    },
    documents: (docs && docs.results) || [],
    messages: (msgs && msgs.results) || [],
  });
}

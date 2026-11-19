/**
 * /api/admin/* — cote equipe.
 *
 * Toutes les routes d'administration tiennent dans un seul fichier attrape-tout.
 * Raison : le controle de session est le meme partout, et le dupliquer dans six
 * fichiers finirait par produire une route ou on l'oublie. Ici il n'y a qu'un
 * seul point d'entree, donc une seule porte.
 *
 *   POST /api/admin/connexion     { motdepasse }      -> pose le cookie
 *   POST /api/admin/deconnexion                       -> revoque la session
 *   GET  /api/admin/dossiers                          -> liste
 *   GET  /api/admin/dossier?id=                       -> detail + fil
 *   POST /api/admin/message       { dossierId, corps }
 *   POST /api/admin/statut        { dossierId, statut }
 *
 * Liaisons attendues : DB (D1), ADMIN_MOTDEPASSE (secret), RESEND_API_KEY.
 */

const DUREE_SESSION_H = 12;      // une journee de travail, pas plus
const MAX_ECHECS = 10;           // sur la fenetre ci-dessous
const FENETRE_ECHECS_MIN = 15;

const STATUTS = ['nouveau', 'documents_attendus', 'en_controle', 'valide', 'refuse', 'abandonne'];

const json = (d, s = 200, entetes = {}) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...entetes,
  },
});

function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Comparaison a duree constante. Workers n'expose pas timingSafeEqual, et
 * comparer deux chaines avec === laisse fuir la longueur du prefixe correct.
 */
function memeSecret(a, b) {
  const A = new TextEncoder().encode(String(a || ''));
  const B = new TextEncoder().encode(String(b || ''));
  let diff = A.length ^ B.length;
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) diff |= (A[i] || 0) ^ (B[i] || 0);
  return diff === 0;
}

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sessionAdmin(request, DB, waitUntil) {
  const m = (request.headers.get('cookie') || '')
    .match(/(?:^|;\s*)ob_admin=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  const s = await DB.prepare('SELECT jeton FROM admin_sessions WHERE jeton = ? AND expire_le > ?')
    .bind(m[1], new Date().toISOString()).first();
  if (!s) return null;
  // waitUntil, sans quoi l'ecriture est annulee des que la reponse part.
  waitUntil(DB.prepare('UPDATE admin_sessions SET vu_le = ? WHERE jeton = ?')
    .bind(new Date().toISOString(), m[1]).run().catch(() => {}));
  return s;
}

async function corpsJson(request) {
  try { return JSON.parse(await request.text()); } catch { return null; }
}

export async function onRequest(ctx) {
  const { request, env, params, waitUntil } = ctx;
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const DB = env.DB;
  const segments = [].concat(params.chemin || []);
  const route = segments.join('/');
  const url = new URL(request.url);
  const maintenant = new Date().toISOString();

  // --------------------------------------------------------------- connexion
  if (route === 'connexion' && request.method === 'POST') {
    if (!env.ADMIN_MOTDEPASSE) return json({ ok: false, erreur: 'non_configure' }, 503);

    const depuis = new Date(Date.now() - FENETRE_ECHECS_MIN * 60e3).toISOString();
    const e = await DB.prepare(
      'SELECT COUNT(*) AS n FROM admin_essais WHERE reussi = 0 AND cree_le > ?'
    ).bind(depuis).first();
    if (e && e.n >= MAX_ECHECS) return json({ ok: false, erreur: 'verrouille' }, 429);

    const b = await corpsJson(request);
    const bon = b && memeSecret(b.motdepasse, env.ADMIN_MOTDEPASSE);

    await DB.prepare('INSERT INTO admin_essais (reussi, cree_le) VALUES (?, ?)')
      .bind(bon ? 1 : 0, maintenant).run();

    if (!bon) return json({ ok: false, erreur: 'refuse' }, 401);

    const jeton = jetonAleatoire();
    await DB.prepare('INSERT INTO admin_sessions (jeton, expire_le, cree_le) VALUES (?, ?, ?)')
      .bind(jeton, new Date(Date.now() + DUREE_SESSION_H * 3600e3).toISOString(), maintenant).run();

    // SameSite=Strict : contrairement au lien client, on n'arrive jamais ici
    // depuis un e-mail. Aucune raison de relacher la protection CSRF.
    return json({ ok: true }, 200, {
      'Set-Cookie': `ob_admin=${jeton}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DUREE_SESSION_H * 3600}`,
    });
  }

  // ------------------------------------------- tout le reste exige la session
  const admin = await sessionAdmin(request, DB, waitUntil);
  if (!admin) return json({ ok: false, erreur: 'non_connecte' }, 401);

  if (route === 'deconnexion' && request.method === 'POST') {
    await DB.prepare('DELETE FROM admin_sessions WHERE jeton = ?').bind(admin.jeton).run();
    return json({ ok: true }, 200, {
      'Set-Cookie': 'ob_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
    });
  }

  // ----------------------------------------------------------------- liste
  if (route === 'dossiers' && request.method === 'GET') {
    const r = await DB.prepare(
      `SELECT d.id, d.prenom, d.nom, d.email, d.statut, d.cree_le, d.maj_le,
              (SELECT COUNT(*) FROM messages m
                WHERE m.dossier_id = d.id AND m.auteur = 'client' AND m.lu_le IS NULL) AS non_lus,
              (SELECT MAX(cree_le) FROM messages m WHERE m.dossier_id = d.id) AS dernier_message
         FROM dossiers d
        ORDER BY non_lus DESC, COALESCE(dernier_message, d.cree_le) DESC
        LIMIT 200`
    ).all();
    return json({ ok: true, dossiers: (r && r.results) || [], statuts: STATUTS });
  }

  // ---------------------------------------------------------------- detail
  if (route === 'dossier' && request.method === 'GET') {
    const id = url.searchParams.get('id') || '';
    const d = await DB.prepare('SELECT * FROM dossiers WHERE id = ?').bind(id).first();
    if (!d) return json({ ok: false, erreur: 'introuvable' }, 404);

    const [msgs, docs, evts] = await Promise.all([
      DB.prepare('SELECT id, auteur, corps, cree_le, lu_le FROM messages WHERE dossier_id = ? ORDER BY cree_le')
        .bind(id).all(),
      DB.prepare('SELECT id, genre, type_piece, face, etat, motif, nom_origine, type_mime, taille, depose_le, controle_le FROM documents WHERE dossier_id = ? ORDER BY depose_le')
        .bind(id).all(),
      DB.prepare('SELECT genre, detail, cree_le FROM evenements WHERE dossier_id = ? ORDER BY cree_le DESC LIMIT 50')
        .bind(id).all(),
    ]);

    // Les messages du client sont lus a l'ouverture de la fiche.
    waitUntil(DB.prepare("UPDATE messages SET lu_le = ? WHERE dossier_id = ? AND auteur = 'client' AND lu_le IS NULL")
      .bind(maintenant, id).run().catch(() => {}));

    return json({
      ok: true, dossier: d, statuts: STATUTS,
      messages: (msgs && msgs.results) || [],
      documents: (docs && docs.results) || [],
      evenements: (evts && evts.results) || [],
    });
  }

  // --------------------------------------------------------------- reponse
  if (route === 'message' && request.method === 'POST') {
    const b = await corpsJson(request);
    const corps = String((b && b.corps) || '').trim();
    const id = String((b && b.dossierId) || '');
    if (!corps) return json({ ok: false, erreur: 'vide' }, 400);
    if (corps.length > 4000) return json({ ok: false, erreur: 'trop_long' }, 413);

    const d = await DB.prepare('SELECT id, email, prenom FROM dossiers WHERE id = ?').bind(id).first();
    if (!d) return json({ ok: false, erreur: 'introuvable' }, 404);

    const msgId = crypto.randomUUID();
    await DB.prepare(
      "INSERT INTO messages (id, dossier_id, auteur, corps, cree_le) VALUES (?, ?, 'equipe', ?, ?)"
    ).bind(msgId, id, corps, maintenant).run();

    // On previent le client : sans e-mail, il faudrait qu'il pense a revenir voir.
    // waitUntil, sinon l'envoi est annule des que la reponse part.
    if (env.RESEND_API_KEY) {
      const origine = url.origin;
      waitUntil(fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'OuvreBox <bonjour@ouvrebox.com>',
          to: [d.email],
          reply_to: 'contact@ouvrebox.com',
          subject: 'Nouveau message sur votre dossier',
          html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px">
<p style="font-size:15px;color:#2C2C30">Bonjour ${echappe(d.prenom)}, nous venons de vous répondre :</p>
<blockquote style="margin:16px 0;padding:14px 16px;background:#F7F5F0;border-left:3px solid #1A8917;
 border-radius:0 8px 8px 0;font-size:14.5px;color:#0E0E10;white-space:pre-wrap">${echappe(corps)}</blockquote>
<p style="margin-top:20px"><a href="${origine}/espace/" style="display:inline-block;background:#1A8917;
 color:#fff;font-size:15px;font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px">Répondre dans mon espace</a></p>
<p style="margin-top:22px;font-size:11.5px;color:#9AA0A8">OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni</p>
</div>`,
        }),
      }).catch(() => {}));
    }

    return json({ ok: true, message: { id: msgId, auteur: 'equipe', corps, cree_le: maintenant } });
  }

  // ------------------------------------------------------ relire une piece
  //
  // Le fichier vient du client : on ne le rend JAMAIS tel quel au navigateur.
  // Un SVG ou un HTML deguise s'executerait sur ouvrebox.com, avec le cookie
  // d'equipe a portee. Type neutre, telechargement force, nosniff.
  if (route === 'document' && request.method === 'GET') {
    if (!env.DOCS) return json({ ok: false, erreur: 'stockage_absent' }, 503);

    const id = url.searchParams.get('id') || '';
    const d = await DB.prepare('SELECT cle_r2, nom_origine FROM documents WHERE id = ?')
      .bind(id).first();
    if (!d) return json({ ok: false, erreur: 'introuvable' }, 404);

    const objet = await env.DOCS.get(d.cle_r2);
    if (!objet) return json({ ok: false, erreur: 'fichier_absent' }, 410);

    // Nom d'enregistrement reduit a l'ASCII sur : les guillemets et les
    // caracteres hauts cassent l'entete, et on garde le vrai nom en UTF-8
    // dans la forme filename* que les navigateurs modernes preferent.
    const brut = String(d.nom_origine || 'piece');
    const sobre = brut.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');

    return new Response(objet.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${sobre}"; filename*=UTF-8''${encodeURIComponent(brut)}`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  }

  // ------------------------------------------------------ juger une piece
  if (route === 'document' && request.method === 'POST') {
    const b = await corpsJson(request);
    const id = String((b && b.documentId) || '');
    const etat = String((b && b.etat) || '');
    const motif = String((b && b.motif) || '').trim().slice(0, 500);

    if (!['accepte', 'refuse'].includes(etat)) return json({ ok: false, erreur: 'etat_inconnu' }, 400);
    // Un refus sans motif oblige le client a deviner ce qui ne va pas.
    if (etat === 'refuse' && !motif) return json({ ok: false, erreur: 'motif_requis' }, 400);

    const r = await DB.prepare(
      'UPDATE documents SET etat = ?, motif = ?, controle_le = ? WHERE id = ?'
    ).bind(etat, etat === 'refuse' ? motif : null, maintenant, id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: 'introuvable' }, 404);

    const d = await DB.prepare(
      `SELECT doc.dossier_id, doc.genre, dos.email, dos.prenom
         FROM documents doc JOIN dossiers dos ON dos.id = doc.dossier_id
        WHERE doc.id = ?`
    ).bind(id).first();

    if (d) {
      await DB.prepare('INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)')
        .bind(d.dossier_id, 'piece_' + etat, `${d.genre}${motif ? ' — ' + motif : ''}`, maintenant).run();

      // Un refus se dit tout de suite : sans e-mail, le client attendrait une
      // validation qui ne viendra pas. waitUntil, sinon l'envoi est annule.
      if (etat === 'refuse' && env.RESEND_API_KEY) {
        waitUntil(fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'OuvreBox <bonjour@ouvrebox.com>',
            to: [d.email],
            reply_to: 'contact@ouvrebox.com',
            subject: 'Une piece de votre dossier est a renvoyer',
            html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px">
<p style="font-size:15px;color:#2C2C30">Bonjour ${echappe(d.prenom)}, nous n'avons pas pu retenir la piece que vous avez déposée :</p>
<blockquote style="margin:16px 0;padding:14px 16px;background:#F7F5F0;border-left:3px solid #C2410C;
 border-radius:0 8px 8px 0;font-size:14.5px;color:#0E0E10;white-space:pre-wrap">${echappe(motif)}</blockquote>
<p style="margin-top:20px"><a href="${url.origin}/espace/" style="display:inline-block;background:#1A8917;
 color:#fff;font-size:15px;font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px">Déposer à nouveau</a></p>
<p style="margin-top:22px;font-size:11.5px;color:#9AA0A8">OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni</p>
</div>`,
          }),
        }).catch(() => {}));
      }
    }

    return json({ ok: true, etat, motif: etat === 'refuse' ? motif : null, controle_le: maintenant });
  }

  // ---------------------------------------------------------------- statut
  if (route === 'statut' && request.method === 'POST') {
    const b = await corpsJson(request);
    const id = String((b && b.dossierId) || '');
    const statut = String((b && b.statut) || '');
    if (!STATUTS.includes(statut)) return json({ ok: false, erreur: 'statut_inconnu' }, 400);

    const r = await DB.prepare('UPDATE dossiers SET statut = ?, maj_le = ? WHERE id = ?')
      .bind(statut, maintenant, id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: 'introuvable' }, 404);

    await DB.prepare('INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)')
      .bind(id, 'statut', statut, maintenant).run();

    return json({ ok: true, statut });
  }

  // ---------------------------------------------------------------- societe
  // Denomination et numero Companies House, saisis des leur attribution. Le
  // mandat les designe sans avoir a etre resigne (cf. son preambule).
  if (route === 'societe' && request.method === 'POST') {
    let d;
    try { d = await request.json(); } catch { return json({ ok: false, erreur: 'json' }, 400); }

    const id = String(d && d.dossierId || '');
    const nom = String(d && d.nom || '').trim().slice(0, 160);
    const numero = String(d && d.numero || '').trim().slice(0, 30);

    // Un numero Companies House fait 8 caracteres (chiffres, ou 2 lettres puis
    // 6 chiffres pour l'Ecosse et l'Irlande du Nord). Vide est permis : on peut
    // enregistrer la denomination avant l'immatriculation.
    if (numero && !/^[A-Za-z]{0,2}[0-9]{6,8}$/.test(numero)) {
      return json({ ok: false, erreur: 'numero' }, 400);
    }

    const r = await DB.prepare(
      'UPDATE dossiers SET societe_nom = ?, societe_numero = ?, maj_le = ? WHERE id = ?'
    ).bind(nom || null, numero || null, new Date().toISOString(), id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: 'introuvable' }, 404);

    await DB.prepare('INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)')
      .bind(id, 'societe', (nom || '—') + (numero ? ' / ' + numero : ''), new Date().toISOString()).run();

    return json({ ok: true });
  }

  // ------------------------------------------------------------ discussions
  // Le chat public. Separe des dossiers : un visiteur qui ecrit depuis
  // l'accueil n'a ni compte ni dossier, et c'est tout l'interet.
  if (route === 'chats' && request.method === 'GET') {
    const r = await DB.prepare(
      `SELECT c.id, c.email, c.page, c.statut, c.cree_le, c.maj_le,
              (SELECT COUNT(*) FROM chat_messages m
                WHERE m.chat_id = c.id AND m.auteur = 'visiteur' AND m.lu_le IS NULL) AS non_lus,
              (SELECT corps FROM chat_messages m
                WHERE m.chat_id = c.id ORDER BY m.cree_le DESC LIMIT 1) AS dernier
         FROM chats c
        ORDER BY non_lus DESC, c.maj_le DESC
        LIMIT 200`
    ).all();
    return json({ ok: true, chats: (r && r.results) || [] });
  }

  if (route === 'chat' && request.method === 'GET') {
    const id = new URL(request.url).searchParams.get('id') || '';
    const c = await DB.prepare('SELECT id, email, page, utm, statut, cree_le FROM chats WHERE id = ?')
      .bind(id).first();
    if (!c) return json({ ok: false, erreur: 'introuvable' }, 404);

    const r = await DB.prepare(
      'SELECT id, auteur, corps, cree_le FROM chat_messages WHERE chat_id = ? ORDER BY cree_le LIMIT 200'
    ).bind(id).all();

    // Vus par l'equipe : la pastille de la liste s'eteint, et le visiteur voit
    // « vu » de son cote. Savoir qu'on a ete lu change l'attente.
    const vu = new Date().toISOString();
    await DB.prepare(
      `UPDATE chat_messages SET lu_le = ? WHERE chat_id = ? AND auteur = 'visiteur' AND lu_le IS NULL`
    ).bind(vu, id).run();
    await DB.prepare('UPDATE chats SET vu_equipe_le = ? WHERE id = ?').bind(vu, id).run();

    return json({ ok: true, chat: c, messages: (r && r.results) || [] });
  }

  if (route === 'chat' && request.method === 'POST') {
    let d;
    try { d = await request.json(); } catch { return json({ ok: false, erreur: 'json' }, 400); }

    const id = String(d && d.chatId || '');
    const corps = String(d && d.corps || '').trim().slice(0, 2000);
    const fermer = d && d.fermer === true;

    const c = await DB.prepare('SELECT id, statut FROM chats WHERE id = ?').bind(id).first();
    if (!c) return json({ ok: false, erreur: 'introuvable' }, 404);

    const maintenant = new Date().toISOString();

    // Signal de frappe : une seule ecriture, pas de message. Le visiteur voit
    // « écrit… » pendant dix secondes au plus — au-dela, le signal est perime
    // de lui-meme, donc rien ne reste allume si l'equipe ferme l'onglet.
    if (d && d.frappe === true) {
      await DB.prepare('UPDATE chats SET ecrit_le = ? WHERE id = ?').bind(maintenant, id).run();
      return json({ ok: true });
    }

    if (corps.length >= 1) {
      await DB.prepare(
        `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
         VALUES (?, ?, 'equipe', ?, ?)`
      ).bind(crypto.randomUUID(), id, corps, maintenant).run();
    } else if (!fermer) {
      return json({ ok: false, erreur: 'vide' }, 400);
    }

    await DB.prepare('UPDATE chats SET maj_le = ?, statut = ? WHERE id = ?')
      .bind(maintenant, fermer ? 'close' : c.statut, id).run();

    return json({ ok: true });
  }

  return json({ ok: false, erreur: 'route_inconnue' }, 404);
}

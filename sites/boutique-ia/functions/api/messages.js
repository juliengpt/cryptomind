/**
 * POST /api/messages — le client ecrit a l'equipe.
 *
 * La lecture du fil passe par /api/dossier : un seul appel sert toute la page.
 * Ici on ne fait qu'ecrire.
 *
 * Messagerie asynchrone et non temps reel : pour une procedure jalonnee de
 * documents et de validations, l'attente est la norme, pas l'exception. Un fil
 * relu a chaque chargement suffit, et represente une fraction du travail d'un
 * vrai canal temps reel.
 *
 * Verification de session recopiee pour la meme raison que dans dossier.js.
 */

const LONGUEUR_MAX = 4000;
const MAX_PAR_HEURE = 30;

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
    `SELECT s.dossier_id, d.email, d.prenom
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], new Date().toISOString()).first();
}

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const s = await sessionCourante(request, env.DB);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);

  let corps;
  try {
    const brut = await request.text();
    if (brut.length > LONGUEUR_MAX + 500) return json({ ok: false, erreur: 'trop_long' }, 413);
    corps = String(JSON.parse(brut).corps || '').trim();
  } catch {
    return json({ ok: false, erreur: 'json' }, 400);
  }

  if (!corps) return json({ ok: false, erreur: 'vide' }, 400);
  if (corps.length > LONGUEUR_MAX) return json({ ok: false, erreur: 'trop_long' }, 413);

  const maintenant = new Date().toISOString();
  const ilYaUneHeure = new Date(Date.now() - 3600e3).toISOString();

  const n = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM messages
      WHERE dossier_id = ? AND auteur = 'client' AND cree_le > ?`
  ).bind(s.dossier_id, ilYaUneHeure).first();

  if (n && n.n >= MAX_PAR_HEURE) return json({ ok: false, erreur: 'cadence' }, 429);

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, dossier_id, auteur, corps, cree_le)
     VALUES (?, ?, 'client', ?, ?)`
  ).bind(id, s.dossier_id, corps, maintenant).run();

  // Avertit l'equipe. Sans cela, un message attend qu'on pense a regarder la base.
  // L'echec de l'envoi ne doit jamais faire echouer l'enregistrement du message.
  // waitUntil : sans lui la promesse serait annulee des que la reponse part.
  if (env.RESEND_API_KEY) {
    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [env.EMAIL_EQUIPE || 'contact@ouvrebox.com'],
        reply_to: s.email,
        subject: `Message de ${s.prenom} <${s.email}>`,
        html: `<p style="font-family:sans-serif;white-space:pre-wrap">${echappe(corps)}</p>`
          + `<p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe(s.dossier_id)}</p>`,
      }),
    }).catch(() => {}));
  }

  return json({ ok: true, message: { id, auteur: 'client', corps, cree_le: maintenant } });
}

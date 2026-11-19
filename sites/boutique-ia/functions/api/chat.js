/**
 * /api/chat — discussion avec un visiteur qui n'a pas encore de dossier.
 *
 *   POST /api/chat   {corps, email?, page?, utm?}   ecrit, cree la discussion au besoin
 *   GET  /api/chat                                  relit le fil du visiteur
 *
 * Deliberement separe de /api/messages : celui-la suppose une session et un
 * dossier. Ici il n'y a ni compte ni e-mail obligatoire — juste quelqu'un qui
 * a une question avant de s'engager, et qu'on perd si on lui demande de
 * s'inscrire pour la poser.
 *
 * Le visiteur est identifie par un cookie `ob_chat` (64 hex). Ce n'est pas une
 * authentification : c'est un fil de conversation. Il ne donne acces a rien
 * d'autre qu'a ses propres messages, et ne touche jamais a un dossier.
 *
 * Verification recopiee plutot que partagee, comme ailleurs : sous Pages chaque
 * fichier de « functions/ » devient une route, un module commun n'est pas
 * testable avant deploiement.
 */

const LONGUEUR_MAX = 2000;
const MAX_PAR_HEURE = 20;        // par discussion
const MAX_MESSAGES = 200;        // garde-fou absolu
const DUREE_COOKIE_JOURS = 60;

const json = (d, s = 200, cookie) => {
  const h = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (cookie) h['Set-Cookie'] = cookie;
  return new Response(JSON.stringify(d), { status: s, headers: h });
};

function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function jetonDuCookie(request) {
  const m = (request.headers.get('cookie') || '')
    .match(/(?:^|;\s*)ob_chat=([0-9a-f]{64})(?:;|$)/);
  return m ? m[1] : null;
}

function cookieChat(jeton) {
  return [
    `ob_chat=${jeton}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${DUREE_COOKIE_JOURS * 86400}`,
  ].join('; ');
}

const emailPlausible = (v) => typeof v === 'string'
  && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v.trim())
  && v.trim().length <= 254;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);
  const jeton = jetonDuCookie(request);
  // Pas de cookie : ce n'est pas une erreur, c'est quelqu'un qui n'a jamais
  // ecrit. Le widget doit pouvoir demander sans craindre un 4xx.
  if (!jeton) return json({ ok: true, ouvert: false, messages: [] });

  // Les deux requetes partent du meme jeton, donc rien n'oblige a les enchainer.
  // En serie, la lecture coutait deux allers-retours D1 — a 2 s de cadence, ca
  // se voit.
  const [c, r] = await Promise.all([
    env.DB.prepare(
      'SELECT id, statut, email, vu_equipe_le, ecrit_le FROM chats WHERE jeton = ?'
    ).bind(jeton).first(),
    env.DB.prepare(
      `SELECT m.id, m.auteur, m.corps, m.cree_le
         FROM chat_messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.jeton = ? ORDER BY m.cree_le LIMIT 200`
    ).bind(jeton).all(),
  ]);
  if (!c) return json({ ok: true, ouvert: false, messages: [] });

  // « En train d'ecrire » : vrai seulement si le signal date de moins de dix
  // secondes. C'est la seule facon honnete de l'afficher — un drapeau booleen
  // resterait allume si l'equipe fermait l'onglet au milieu d'une phrase.
  const ecrit = !!(c.ecrit_le && (Date.now() - Date.parse(c.ecrit_le)) < 10000);

  return json({
    ok: true,
    ouvert: c.statut === 'ouvert',
    email: c.email || null,
    vuLe: c.vu_equipe_le || null,
    ecrit,
    messages: (r && r.results) || [],
  });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json({ ok: false, erreur: 'format' }, 415);
  }
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  let d;
  try {
    const brut = await request.text();
    if (brut.length > 8192) return json({ ok: false, erreur: 'trop_long' }, 413);
    d = JSON.parse(brut);
  } catch {
    return json({ ok: false, erreur: 'json' }, 400);
  }

  const corps = String(d && d.corps || '').trim().slice(0, LONGUEUR_MAX);
  if (corps.length < 2) return json({ ok: false, erreur: 'vide' }, 400);

  const email = emailPlausible(d && d.email) ? String(d.email).trim().toLowerCase() : null;
  const maintenant = new Date().toISOString();
  const DB = env.DB;

  try {
    let jeton = jetonDuCookie(request);
    let chat = jeton
      ? await DB.prepare('SELECT id, jeton, statut, email FROM chats WHERE jeton = ?')
          .bind(jeton).first()
      : null;

    let cookie = null;
    let premier = false;

    if (!chat) {
      // Nouvelle discussion. On genere un jeton neuf meme si le navigateur en
      // presentait un inconnu : un cookie oriente par l'appelant ne doit jamais
      // devenir un identifiant accepte.
      jeton = jetonAleatoire();
      const id = crypto.randomUUID();
      await DB.prepare(
        `INSERT INTO chats (id, jeton, email, page, utm, statut, cree_le, maj_le)
         VALUES (?, ?, ?, ?, ?, 'ouvert', ?, ?)`
      ).bind(
        id, jeton, email,
        String(d.page || '').slice(0, 200),
        JSON.stringify(d.utm || {}).slice(0, 500),
        maintenant, maintenant
      ).run();
      chat = { id, jeton, statut: 'ouvert', email };
      cookie = cookieChat(jeton);
      premier = true;
    } else {
      if (chat.statut !== 'ouvert') return json({ ok: false, erreur: 'close' }, 409);
      // L'e-mail peut arriver en cours de route : on le garde, sans l'ecraser
      // par un vide si le visiteur ne le redonne pas.
      if (email && email !== chat.email) {
        await DB.prepare('UPDATE chats SET email = ? WHERE id = ?').bind(email, chat.id).run();
        chat.email = email;
      }
    }

    const ilYaUneHeure = new Date(Date.now() - 3600e3).toISOString();
    const [recents, total] = await Promise.all([
      DB.prepare(`SELECT COUNT(*) AS n FROM chat_messages
                   WHERE chat_id = ? AND auteur = 'visiteur' AND cree_le > ?`)
        .bind(chat.id, ilYaUneHeure).first(),
      DB.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE chat_id = ?')
        .bind(chat.id).first(),
    ]);
    if (recents && recents.n >= MAX_PAR_HEURE) return json({ ok: false, erreur: 'cadence' }, 429, cookie);
    if (total && total.n >= MAX_MESSAGES) return json({ ok: false, erreur: 'trop_long_fil' }, 429, cookie);

    const idMsg = crypto.randomUUID();
    await DB.prepare(
      `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
       VALUES (?, ?, 'visiteur', ?, ?)`
    ).bind(idMsg, chat.id, corps, maintenant).run();

    // Accuse de reception immediat, et seulement au tout premier message.
    //
    // Il est annonce comme automatique, noir sur blanc. Un accuse qui se ferait
    // passer pour un conseiller ferait gagner trois secondes et perdre la
    // confiance a la premiere vraie reponse, une heure plus tard.
    let auto = null;
    if (premier) {
      auto = {
        id: crypto.randomUUID(),
        auteur: 'equipe',
        corps: 'Bien reçu — réponse automatique. Un conseiller vous répond ici même, '
          + 'aux heures ouvrées. Laissez votre e-mail si vous préférez être prévenu.',
        cree_le: new Date(Date.now() + 1).toISOString(),
      };
      await DB.prepare(
        `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
         VALUES (?, ?, 'equipe', ?, ?)`
      ).bind(auto.id, chat.id, auto.corps, auto.cree_le).run();
    }

    waitUntil(DB.prepare('UPDATE chats SET maj_le = ? WHERE id = ?')
      .bind(maintenant, chat.id).run().catch(() => {}));

    // Alerte equipe. Sans elle, une question posee a 22 h dort jusqu'a ce que
    // quelqu'un pense a ouvrir la console. waitUntil est obligatoire : une
    // promesse non enregistree est annulee des que la reponse part.
    if (env.RESEND_API_KEY) {
      waitUntil(fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'OuvreBox <bonjour@ouvrebox.com>',
          to: [env.EMAIL_EQUIPE || 'contact@ouvrebox.com'],
          ...(chat.email ? { reply_to: chat.email } : {}),
          subject: (premier ? 'Nouvelle discussion' : 'Discussion — nouveau message')
            + (chat.email ? ` — ${chat.email}` : ' — visiteur anonyme'),
          html: `<p style="font-family:sans-serif;font-size:15px">${echappe(corps)}</p>`
            + `<p style="font-family:sans-serif;color:#666;font-size:13px">`
            + (chat.email ? `Adresse laissée : <b>${echappe(chat.email)}</b><br/>` : 'Aucune adresse laissée.<br/>')
            + `Page : ${echappe(String(d.page || '—').slice(0, 120))}<br/>`
            + `Répondre depuis la console : /admin/ → Discussions</p>`,
        }),
      }).catch(() => {}));
    }

    return json({
      ok: true,
      message: { id: idMsg, auteur: 'visiteur', corps, cree_le: maintenant },
      auto,
    }, 200, cookie);
  } catch (e) {
    return json({ ok: false, erreur: 'base' }, 500);
  }
}

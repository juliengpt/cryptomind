var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// api/admin/[[chemin]].js
var DUREE_SESSION_H = 12;
var MAX_ECHECS = 10;
var FENETRE_ECHECS_MIN = 15;
var STATUTS = ["nouveau", "documents_attendus", "en_controle", "valide", "refuse", "abandonne"];
var json = /* @__PURE__ */ __name((d, s = 200, entetes = {}) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...entetes
  }
}), "json");
function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(jetonAleatoire, "jetonAleatoire");
function memeSecret(a, b) {
  const A = new TextEncoder().encode(String(a || ""));
  const B = new TextEncoder().encode(String(b || ""));
  let diff = A.length ^ B.length;
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) diff |= (A[i] || 0) ^ (B[i] || 0);
  return diff === 0;
}
__name(memeSecret, "memeSecret");
var echappe = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
async function sessionAdmin(request, DB, waitUntil) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_admin=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  const s = await DB.prepare("SELECT jeton FROM admin_sessions WHERE jeton = ? AND expire_le > ?").bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
  if (!s) return null;
  waitUntil(DB.prepare("UPDATE admin_sessions SET vu_le = ? WHERE jeton = ?").bind((/* @__PURE__ */ new Date()).toISOString(), m[1]).run().catch(() => {
  }));
  return s;
}
__name(sessionAdmin, "sessionAdmin");
async function corpsJson(request) {
  try {
    return JSON.parse(await request.text());
  } catch {
    return null;
  }
}
__name(corpsJson, "corpsJson");
async function onRequest(ctx) {
  const { request, env, params, waitUntil } = ctx;
  if (!env.DB) return json({ ok: false, erreur: "base_absente" }, 503);
  const DB = env.DB;
  const segments = [].concat(params.chemin || []);
  const route = segments.join("/");
  const url = new URL(request.url);
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  if (route === "connexion" && request.method === "POST") {
    if (!env.ADMIN_MOTDEPASSE) return json({ ok: false, erreur: "non_configure" }, 503);
    const depuis = new Date(Date.now() - FENETRE_ECHECS_MIN * 6e4).toISOString();
    const e = await DB.prepare(
      "SELECT COUNT(*) AS n FROM admin_essais WHERE reussi = 0 AND cree_le > ?"
    ).bind(depuis).first();
    if (e && e.n >= MAX_ECHECS) return json({ ok: false, erreur: "verrouille" }, 429);
    const b = await corpsJson(request);
    const bon = b && memeSecret(b.motdepasse, env.ADMIN_MOTDEPASSE);
    await DB.prepare("INSERT INTO admin_essais (reussi, cree_le) VALUES (?, ?)").bind(bon ? 1 : 0, maintenant).run();
    if (!bon) return json({ ok: false, erreur: "refuse" }, 401);
    const jeton = jetonAleatoire();
    await DB.prepare("INSERT INTO admin_sessions (jeton, expire_le, cree_le) VALUES (?, ?, ?)").bind(jeton, new Date(Date.now() + DUREE_SESSION_H * 36e5).toISOString(), maintenant).run();
    return json({ ok: true }, 200, {
      "Set-Cookie": `ob_admin=${jeton}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DUREE_SESSION_H * 3600}`
    });
  }
  const admin = await sessionAdmin(request, DB, waitUntil);
  if (!admin) return json({ ok: false, erreur: "non_connecte" }, 401);
  if (route === "deconnexion" && request.method === "POST") {
    await DB.prepare("DELETE FROM admin_sessions WHERE jeton = ?").bind(admin.jeton).run();
    return json({ ok: true }, 200, {
      "Set-Cookie": "ob_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
    });
  }
  if (route === "dossiers" && request.method === "GET") {
    const r = await DB.prepare(
      `SELECT d.id, d.prenom, d.nom, d.email, d.statut, d.cree_le, d.maj_le,
              (SELECT COUNT(*) FROM messages m
                WHERE m.dossier_id = d.id AND m.auteur = 'client' AND m.lu_le IS NULL) AS non_lus,
              (SELECT MAX(cree_le) FROM messages m WHERE m.dossier_id = d.id) AS dernier_message
         FROM dossiers d
        ORDER BY non_lus DESC, COALESCE(dernier_message, d.cree_le) DESC
        LIMIT 200`
    ).all();
    return json({ ok: true, dossiers: r && r.results || [], statuts: STATUTS });
  }
  if (route === "dossier" && request.method === "GET") {
    const id = url.searchParams.get("id") || "";
    const d = await DB.prepare("SELECT * FROM dossiers WHERE id = ?").bind(id).first();
    if (!d) return json({ ok: false, erreur: "introuvable" }, 404);
    const [msgs, docs, evts] = await Promise.all([
      DB.prepare("SELECT id, auteur, corps, cree_le, lu_le FROM messages WHERE dossier_id = ? ORDER BY cree_le").bind(id).all(),
      DB.prepare("SELECT id, genre, type_piece, face, etat, motif, nom_origine, type_mime, taille, depose_le, controle_le FROM documents WHERE dossier_id = ? ORDER BY depose_le").bind(id).all(),
      DB.prepare("SELECT genre, detail, cree_le FROM evenements WHERE dossier_id = ? ORDER BY cree_le DESC LIMIT 50").bind(id).all()
    ]);
    waitUntil(DB.prepare("UPDATE messages SET lu_le = ? WHERE dossier_id = ? AND auteur = 'client' AND lu_le IS NULL").bind(maintenant, id).run().catch(() => {
    }));
    return json({
      ok: true,
      dossier: d,
      statuts: STATUTS,
      messages: msgs && msgs.results || [],
      documents: docs && docs.results || [],
      evenements: evts && evts.results || []
    });
  }
  if (route === "message" && request.method === "POST") {
    const b = await corpsJson(request);
    const corps = String(b && b.corps || "").trim();
    const id = String(b && b.dossierId || "");
    if (!corps) return json({ ok: false, erreur: "vide" }, 400);
    if (corps.length > 4e3) return json({ ok: false, erreur: "trop_long" }, 413);
    const d = await DB.prepare("SELECT id, email, prenom FROM dossiers WHERE id = ?").bind(id).first();
    if (!d) return json({ ok: false, erreur: "introuvable" }, 404);
    const msgId = crypto.randomUUID();
    await DB.prepare(
      "INSERT INTO messages (id, dossier_id, auteur, corps, cree_le) VALUES (?, ?, 'equipe', ?, ?)"
    ).bind(msgId, id, corps, maintenant).run();
    if (env.RESEND_API_KEY) {
      const origine = url.origin;
      waitUntil(fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "OuvreBox <bonjour@ouvrebox.com>",
          to: [d.email],
          reply_to: "contact@ouvrebox.com",
          subject: "Nouveau message sur votre dossier",
          html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px">
<p style="font-size:15px;color:#2C2C30">Bonjour ${echappe(d.prenom)}, nous venons de vous r\xE9pondre :</p>
<blockquote style="margin:16px 0;padding:14px 16px;background:#F7F5F0;border-left:3px solid #1A8917;
 border-radius:0 8px 8px 0;font-size:14.5px;color:#0E0E10;white-space:pre-wrap">${echappe(corps)}</blockquote>
<p style="margin-top:20px"><a href="${origine}/espace/" style="display:inline-block;background:#1A8917;
 color:#fff;font-size:15px;font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px">R\xE9pondre dans mon espace</a></p>
<p style="margin-top:22px;font-size:11.5px;color:#9AA0A8">OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni</p>
</div>`
        })
      }).catch(() => {
      }));
    }
    return json({ ok: true, message: { id: msgId, auteur: "equipe", corps, cree_le: maintenant } });
  }
  if (route === "document" && request.method === "GET") {
    if (!env.DOCS) return json({ ok: false, erreur: "stockage_absent" }, 503);
    const id = url.searchParams.get("id") || "";
    const d = await DB.prepare("SELECT cle_r2, nom_origine FROM documents WHERE id = ?").bind(id).first();
    if (!d) return json({ ok: false, erreur: "introuvable" }, 404);
    const objet = await env.DOCS.get(d.cle_r2);
    if (!objet) return json({ ok: false, erreur: "fichier_absent" }, 410);
    const brut = String(d.nom_origine || "piece");
    const sobre = brut.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
    return new Response(objet.body, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${sobre}"; filename*=UTF-8''${encodeURIComponent(brut)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox"
      }
    });
  }
  if (route === "document" && request.method === "POST") {
    const b = await corpsJson(request);
    const id = String(b && b.documentId || "");
    const etat = String(b && b.etat || "");
    const motif = String(b && b.motif || "").trim().slice(0, 500);
    if (!["accepte", "refuse"].includes(etat)) return json({ ok: false, erreur: "etat_inconnu" }, 400);
    if (etat === "refuse" && !motif) return json({ ok: false, erreur: "motif_requis" }, 400);
    const r = await DB.prepare(
      "UPDATE documents SET etat = ?, motif = ?, controle_le = ? WHERE id = ?"
    ).bind(etat, etat === "refuse" ? motif : null, maintenant, id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: "introuvable" }, 404);
    const d = await DB.prepare(
      `SELECT doc.dossier_id, doc.genre, dos.email, dos.prenom
         FROM documents doc JOIN dossiers dos ON dos.id = doc.dossier_id
        WHERE doc.id = ?`
    ).bind(id).first();
    if (d) {
      await DB.prepare("INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)").bind(d.dossier_id, "piece_" + etat, `${d.genre}${motif ? " \u2014 " + motif : ""}`, maintenant).run();
      if (etat === "refuse" && env.RESEND_API_KEY) {
        waitUntil(fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "OuvreBox <bonjour@ouvrebox.com>",
            to: [d.email],
            reply_to: "contact@ouvrebox.com",
            subject: "Une piece de votre dossier est a renvoyer",
            html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px">
<p style="font-size:15px;color:#2C2C30">Bonjour ${echappe(d.prenom)}, nous n'avons pas pu retenir la piece que vous avez d\xE9pos\xE9e :</p>
<blockquote style="margin:16px 0;padding:14px 16px;background:#F7F5F0;border-left:3px solid #C2410C;
 border-radius:0 8px 8px 0;font-size:14.5px;color:#0E0E10;white-space:pre-wrap">${echappe(motif)}</blockquote>
<p style="margin-top:20px"><a href="${url.origin}/espace/" style="display:inline-block;background:#1A8917;
 color:#fff;font-size:15px;font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px">D\xE9poser \xE0 nouveau</a></p>
<p style="margin-top:22px;font-size:11.5px;color:#9AA0A8">OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni</p>
</div>`
          })
        }).catch(() => {
        }));
      }
    }
    return json({ ok: true, etat, motif: etat === "refuse" ? motif : null, controle_le: maintenant });
  }
  if (route === "statut" && request.method === "POST") {
    const b = await corpsJson(request);
    const id = String(b && b.dossierId || "");
    const statut = String(b && b.statut || "");
    if (!STATUTS.includes(statut)) return json({ ok: false, erreur: "statut_inconnu" }, 400);
    const r = await DB.prepare("UPDATE dossiers SET statut = ?, maj_le = ? WHERE id = ?").bind(statut, maintenant, id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: "introuvable" }, 404);
    await DB.prepare("INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)").bind(id, "statut", statut, maintenant).run();
    return json({ ok: true, statut });
  }
  if (route === "societe" && request.method === "POST") {
    let d;
    try {
      d = await request.json();
    } catch {
      return json({ ok: false, erreur: "json" }, 400);
    }
    const id = String(d && d.dossierId || "");
    const nom = String(d && d.nom || "").trim().slice(0, 160);
    const numero = String(d && d.numero || "").trim().slice(0, 30);
    if (numero && !/^[A-Za-z]{0,2}[0-9]{6,8}$/.test(numero)) {
      return json({ ok: false, erreur: "numero" }, 400);
    }
    const r = await DB.prepare(
      "UPDATE dossiers SET societe_nom = ?, societe_numero = ?, maj_le = ? WHERE id = ?"
    ).bind(nom || null, numero || null, (/* @__PURE__ */ new Date()).toISOString(), id).run();
    if (!r.meta || r.meta.changes !== 1) return json({ ok: false, erreur: "introuvable" }, 404);
    await DB.prepare("INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)").bind(id, "societe", (nom || "\u2014") + (numero ? " / " + numero : ""), (/* @__PURE__ */ new Date()).toISOString()).run();
    return json({ ok: true });
  }
  if (route === "chats" && request.method === "GET") {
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
    return json({ ok: true, chats: r && r.results || [] });
  }
  if (route === "chat" && request.method === "GET") {
    const id = new URL(request.url).searchParams.get("id") || "";
    const c = await DB.prepare("SELECT id, email, page, utm, statut, cree_le FROM chats WHERE id = ?").bind(id).first();
    if (!c) return json({ ok: false, erreur: "introuvable" }, 404);
    const r = await DB.prepare(
      "SELECT id, auteur, corps, cree_le FROM chat_messages WHERE chat_id = ? ORDER BY cree_le LIMIT 200"
    ).bind(id).all();
    const vu = (/* @__PURE__ */ new Date()).toISOString();
    await DB.prepare(
      `UPDATE chat_messages SET lu_le = ? WHERE chat_id = ? AND auteur = 'visiteur' AND lu_le IS NULL`
    ).bind(vu, id).run();
    await DB.prepare("UPDATE chats SET vu_equipe_le = ? WHERE id = ?").bind(vu, id).run();
    return json({ ok: true, chat: c, messages: r && r.results || [] });
  }
  if (route === "chat" && request.method === "POST") {
    let d;
    try {
      d = await request.json();
    } catch {
      return json({ ok: false, erreur: "json" }, 400);
    }
    const id = String(d && d.chatId || "");
    const corps = String(d && d.corps || "").trim().slice(0, 2e3);
    const fermer = d && d.fermer === true;
    const c = await DB.prepare("SELECT id, statut FROM chats WHERE id = ?").bind(id).first();
    if (!c) return json({ ok: false, erreur: "introuvable" }, 404);
    const maintenant2 = (/* @__PURE__ */ new Date()).toISOString();
    if (d && d.frappe === true) {
      await DB.prepare("UPDATE chats SET ecrit_le = ? WHERE id = ?").bind(maintenant2, id).run();
      return json({ ok: true });
    }
    if (corps.length >= 1) {
      await DB.prepare(
        `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
         VALUES (?, ?, 'equipe', ?, ?)`
      ).bind(crypto.randomUUID(), id, corps, maintenant2).run();
    } else if (!fermer) {
      return json({ ok: false, erreur: "vide" }, 400);
    }
    await DB.prepare("UPDATE chats SET maj_le = ?, statut = ? WHERE id = ?").bind(maintenant2, fermer ? "close" : c.statut, id).run();
    return json({ ok: true });
  }
  return json({ ok: false, erreur: "route_inconnue" }, 404);
}
__name(onRequest, "onRequest");

// api/chat.js
var LONGUEUR_MAX = 2e3;
var MAX_PAR_HEURE = 20;
var MAX_MESSAGES = 200;
var DUREE_COOKIE_JOURS = 60;
var json2 = /* @__PURE__ */ __name((d, s = 200, cookie) => {
  const h = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (cookie) h["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(d), { status: s, headers: h });
}, "json");
function jetonAleatoire2() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(jetonAleatoire2, "jetonAleatoire");
var echappe2 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
function jetonDuCookie(request) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_chat=([0-9a-f]{64})(?:;|$)/);
  return m ? m[1] : null;
}
__name(jetonDuCookie, "jetonDuCookie");
function cookieChat(jeton) {
  return [
    `ob_chat=${jeton}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${DUREE_COOKIE_JOURS * 86400}`
  ].join("; ");
}
__name(cookieChat, "cookieChat");
var emailPlausible = /* @__PURE__ */ __name((v) => typeof v === "string" && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v.trim()) && v.trim().length <= 254, "emailPlausible");
async function onRequestGet({ request, env }) {
  if (!env.DB) return json2({ ok: false, erreur: "base_absente" }, 503);
  const jeton = jetonDuCookie(request);
  if (!jeton) return json2({ ok: true, ouvert: false, messages: [] });
  const [c, r] = await Promise.all([
    env.DB.prepare(
      "SELECT id, statut, email, vu_equipe_le, ecrit_le FROM chats WHERE jeton = ?"
    ).bind(jeton).first(),
    env.DB.prepare(
      `SELECT m.id, m.auteur, m.corps, m.cree_le
         FROM chat_messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.jeton = ? ORDER BY m.cree_le LIMIT 200`
    ).bind(jeton).all()
  ]);
  if (!c) return json2({ ok: true, ouvert: false, messages: [] });
  const ecrit = !!(c.ecrit_le && Date.now() - Date.parse(c.ecrit_le) < 1e4);
  return json2({
    ok: true,
    ouvert: c.statut === "ouvert",
    email: c.email || null,
    vuLe: c.vu_equipe_le || null,
    ecrit,
    messages: r && r.results || []
  });
}
__name(onRequestGet, "onRequestGet");
async function onRequestPost({ request, env, waitUntil }) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    return json2({ ok: false, erreur: "format" }, 415);
  }
  if (!env.DB) return json2({ ok: false, erreur: "base_absente" }, 503);
  let d;
  try {
    const brut = await request.text();
    if (brut.length > 8192) return json2({ ok: false, erreur: "trop_long" }, 413);
    d = JSON.parse(brut);
  } catch {
    return json2({ ok: false, erreur: "json" }, 400);
  }
  const corps = String(d && d.corps || "").trim().slice(0, LONGUEUR_MAX);
  if (corps.length < 2) return json2({ ok: false, erreur: "vide" }, 400);
  const email = emailPlausible(d && d.email) ? String(d.email).trim().toLowerCase() : null;
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  const DB = env.DB;
  try {
    let jeton = jetonDuCookie(request);
    let chat = jeton ? await DB.prepare("SELECT id, jeton, statut, email FROM chats WHERE jeton = ?").bind(jeton).first() : null;
    let cookie = null;
    let premier = false;
    if (!chat) {
      jeton = jetonAleatoire2();
      const id = crypto.randomUUID();
      await DB.prepare(
        `INSERT INTO chats (id, jeton, email, page, utm, statut, cree_le, maj_le)
         VALUES (?, ?, ?, ?, ?, 'ouvert', ?, ?)`
      ).bind(
        id,
        jeton,
        email,
        String(d.page || "").slice(0, 200),
        JSON.stringify(d.utm || {}).slice(0, 500),
        maintenant,
        maintenant
      ).run();
      chat = { id, jeton, statut: "ouvert", email };
      cookie = cookieChat(jeton);
      premier = true;
    } else {
      if (chat.statut !== "ouvert") return json2({ ok: false, erreur: "close" }, 409);
      if (email && email !== chat.email) {
        await DB.prepare("UPDATE chats SET email = ? WHERE id = ?").bind(email, chat.id).run();
        chat.email = email;
      }
    }
    const ilYaUneHeure = new Date(Date.now() - 36e5).toISOString();
    const [recents, total] = await Promise.all([
      DB.prepare(`SELECT COUNT(*) AS n FROM chat_messages
                   WHERE chat_id = ? AND auteur = 'visiteur' AND cree_le > ?`).bind(chat.id, ilYaUneHeure).first(),
      DB.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE chat_id = ?").bind(chat.id).first()
    ]);
    if (recents && recents.n >= MAX_PAR_HEURE) return json2({ ok: false, erreur: "cadence" }, 429, cookie);
    if (total && total.n >= MAX_MESSAGES) return json2({ ok: false, erreur: "trop_long_fil" }, 429, cookie);
    const idMsg = crypto.randomUUID();
    await DB.prepare(
      `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
       VALUES (?, ?, 'visiteur', ?, ?)`
    ).bind(idMsg, chat.id, corps, maintenant).run();
    let auto = null;
    if (premier) {
      auto = {
        id: crypto.randomUUID(),
        auteur: "equipe",
        corps: "Bien re\xE7u \u2014 r\xE9ponse automatique. Un conseiller vous r\xE9pond ici m\xEAme, aux heures ouvr\xE9es. Laissez votre e-mail si vous pr\xE9f\xE9rez \xEAtre pr\xE9venu.",
        cree_le: new Date(Date.now() + 1).toISOString()
      };
      await DB.prepare(
        `INSERT INTO chat_messages (id, chat_id, auteur, corps, cree_le)
         VALUES (?, ?, 'equipe', ?, ?)`
      ).bind(auto.id, chat.id, auto.corps, auto.cree_le).run();
    }
    waitUntil(DB.prepare("UPDATE chats SET maj_le = ? WHERE id = ?").bind(maintenant, chat.id).run().catch(() => {
    }));
    if (env.RESEND_API_KEY) {
      waitUntil(fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "OuvreBox <bonjour@ouvrebox.com>",
          to: [env.EMAIL_EQUIPE || "contact@ouvrebox.com"],
          ...chat.email ? { reply_to: chat.email } : {},
          subject: (premier ? "Nouvelle discussion" : "Discussion \u2014 nouveau message") + (chat.email ? ` \u2014 ${chat.email}` : " \u2014 visiteur anonyme"),
          html: `<p style="font-family:sans-serif;font-size:15px">${echappe2(corps)}</p><p style="font-family:sans-serif;color:#666;font-size:13px">` + (chat.email ? `Adresse laiss\xE9e : <b>${echappe2(chat.email)}</b><br/>` : "Aucune adresse laiss\xE9e.<br/>") + `Page : ${echappe2(String(d.page || "\u2014").slice(0, 120))}<br/>R\xE9pondre depuis la console : /admin/ \u2192 Discussions</p>`
        })
      }).catch(() => {
      }));
    }
    return json2({
      ok: true,
      message: { id: idMsg, auteur: "visiteur", corps, cree_le: maintenant },
      auto
    }, 200, cookie);
  } catch (e) {
    return json2({ ok: false, erreur: "base" }, 500);
  }
}
__name(onRequestPost, "onRequestPost");

// api/connexion.js
var DUREE_SESSION_JOURS = 30;
var VALIDITE_JETON_MIN = 60;
var MAX_ENVOIS_PAR_HEURE = 5;
var EXPEDITEUR = "OuvreBox <bonjour@ouvrebox.com>";
var json3 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
function jetonAleatoire3() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(jetonAleatoire3, "jetonAleatoire");
var echappe3 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
function emailValide(v) {
  if (typeof v !== "string") return false;
  v = v.trim();
  if (v.length < 6 || v.length > 254) return false;
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return false;
  return !/\.\.|^\.|\.@|@\./.test(v);
}
__name(emailValide, "emailValide");
function page(titre, corps, statut) {
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>${titre} \u2014 OuvreBox</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:#F7F5F0;color:#0E0E10;font-family:'Inter',system-ui,-apple-system,sans-serif;
    display:grid;place-items:center;min-height:100vh;padding:24px;line-height:1.55}
  .c{background:#fff;border:1px solid #E6E6E1;border-radius:16px;padding:36px 32px;
    max-width:460px;width:100%;text-align:center;box-shadow:0 1px 2px rgba(14,14,16,.04)}
  @media(max-width:520px){.c{padding:28px 20px}}
  .m{width:30px;height:30px;border-radius:8px;background:#1A8917;color:#fff;display:grid;
    place-items:center;font-weight:800;font-size:16px;margin:0 auto 20px}
  h1{font-size:23px;font-weight:700;letter-spacing:-.025em;line-height:1.2}
  p{margin-top:13px;font-size:15px;color:#2C2C30}
  form{margin-top:22px;display:grid;gap:11px}
  input{font:inherit;font-size:16px;color:#0E0E10;background:#fff;border:1px solid #D7D7D1;
    border-radius:10px;padding:13px 14px;width:100%;text-align:center}
  input:focus{outline:none;border-color:#1A8917;box-shadow:0 0 0 3px rgba(26,137,23,.14)}
  button,a.b{display:inline-block;background:#1A8917;color:#fff;font:inherit;font-size:15px;
    font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px;border:0;
    cursor:pointer;width:100%}
  button:disabled{background:#9AA0A8;cursor:default}
  a.b{margin-top:24px}
  .s{font-size:14px;color:#0F6A0E;min-height:1px}
  .alt{margin-top:18px;font-size:13px;color:#9AA0A8}
  .alt a{color:#5F6770}
</style></head><body><div class="c"><div class="m">O</div>${corps}</div></body></html>`,
    { status: statut, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}
__name(page, "page");
var indisponible = /* @__PURE__ */ __name(() => page(
  "Indisponible",
  `<h1>Service momentan\xE9ment indisponible</h1>
   <p>R\xE9essayez dans quelques minutes. Votre dossier n'est pas affect\xE9.</p>`,
  503
), "indisponible");
var lienPerime = /* @__PURE__ */ __name(() => page(
  "Lien expir\xE9",
  `<h1>Ce lien n'est plus valable</h1>
   <p>Un lien de connexion vaut une heure. Celui-ci a expir\xE9.</p>
   <p><strong>Vous n'avez rien \xE0 recommencer :</strong> votre dossier est intact.
      Indiquez votre adresse, nous vous envoyons un nouveau lien.</p>
   <form id="r" novalidate>
     <input id="e" type="email" inputmode="email" autocomplete="email"
            placeholder="vous@exemple.fr" aria-label="Adresse e-mail" required />
     <button type="submit">Recevoir un nouveau lien</button>
   </form>
   <p class="s" id="s" aria-live="polite"></p>
   <p class="alt">Vous n'avez pas encore de dossier ?
      <a href="/inscription/">Ouvrir un dossier</a></p>
   <script>
   (function(){
     var f=document.getElementById('r'),e=document.getElementById('e'),
         s=document.getElementById('s'),b=f.querySelector('button');
     f.addEventListener('submit',function(ev){
       ev.preventDefault();
       var v=e.value.trim();
       if(v.length<6||v.indexOf('@')<1){s.style.color='#D33A1E';
         s.textContent='Cette adresse semble incompl\xE8te.';return;}
       b.disabled=true;b.textContent='Envoi\\u2026';s.textContent='';
       fetch('/api/connexion',{method:'POST',
         headers:{'Content-Type':'application/json'},
         body:JSON.stringify({email:v})})
       .then(function(r){ if(!r.ok) throw 0;
         f.style.display='none';s.style.color='#0F6A0E';
         s.textContent='C\\u2019est parti. Si cette adresse correspond \xE0 un dossier, '
           +'vous recevez un lien dans quelques instants. Pensez aux ind\xE9sirables.';})
       .catch(function(){b.disabled=false;b.textContent='R\xE9essayer';
         s.style.color='#D33A1E';
         s.textContent='L\\u2019envoi n\\u2019a pas abouti. R\xE9essayez dans un instant.';});
     });
   })();
   <\/script>`,
  410
), "lienPerime");
async function sessionValable(request, DB) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return false;
  const s = await DB.prepare("SELECT jeton FROM sessions WHERE jeton = ? AND expire_le > ?").bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
  return !!s;
}
__name(sessionValable, "sessionValable");
function cookieSession(jeton) {
  return [
    `ob_session=${jeton}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    // Lax et non Strict : le clic vient d'un client de messagerie, donc d'une
    // navigation externe. Strict empecherait le cookie d'etre envoye.
    "SameSite=Lax",
    `Max-Age=${DUREE_SESSION_JOURS * 86400}`
  ].join("; ");
}
__name(cookieSession, "cookieSession");
async function onRequestGet2({ request, env }) {
  const jeton = new URL(request.url).searchParams.get("j") || "";
  if (!env.DB) return indisponible();
  const DB = env.DB;
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  const forme = /^[0-9a-f]{64}$/.test(jeton);
  try {
    const l = forme ? await DB.prepare(
      "SELECT jeton, dossier_id, expire_le, utilise_le FROM jetons WHERE jeton = ?"
    ).bind(jeton).first() : null;
    if (!l || l.expire_le <= maintenant) {
      if (await sessionValable(request, DB)) {
        return new Response(null, {
          status: 303,
          headers: { Location: "/espace/", "Cache-Control": "no-store" }
        });
      }
      return lienPerime();
    }
    if (!l.utilise_le) {
      await DB.prepare(
        "UPDATE jetons SET utilise_le = ? WHERE jeton = ? AND utilise_le IS NULL"
      ).bind(maintenant, jeton).run();
    }
    const session = jetonAleatoire3();
    const expire = new Date(Date.now() + DUREE_SESSION_JOURS * 864e5).toISOString();
    await DB.prepare(
      "INSERT INTO sessions (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(session, l.dossier_id, expire, maintenant).run();
    await DB.prepare(
      "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(l.dossier_id, "connexion", l.utilise_le ? "lien rouvert" : null, maintenant).run();
    return new Response(null, {
      status: 303,
      headers: {
        Location: "/espace/",
        "Set-Cookie": cookieSession(session),
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return indisponible();
  }
}
__name(onRequestGet2, "onRequestGet");
function courrielLien(prenom, lien) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:32px 30px 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;">OuvreBox</div>
</td></tr>
<tr><td style="padding:14px 30px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">Votre nouveau lien${prenom ? ", " + echappe3(prenom) : ""}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Voici un nouveau lien vers votre espace. Il est valable une heure, et vous pouvez
    l'ouvrir autant de fois que n\xE9cessaire pendant ce d\xE9lai. Votre dossier est intact.
  </p>
</td></tr>
<tr><td style="padding:24px 30px 4px;" align="left">
  <a href="${lien}" style="display:inline-block;background:#1A8917;color:#fff;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;text-decoration:none;padding:14px 26px;border-radius:10px;">Ouvrir mon espace</a>
</td></tr>
<tr><td style="padding:18px 30px 30px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <p style="margin:0;font-size:12.5px;line-height:1.6;color:#5F6770;">
    Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :<br/>
    <span style="color:#0F6A0E;word-break:break-all;">${lien}</span>
  </p>
  <p style="margin:16px 0 0;font-size:12.5px;line-height:1.6;color:#9AA0A8;">
    Vous n'avez rien demand\xE9 ? Ignorez ce message : personne n'a acc\xE8s \xE0 votre espace sans ce lien.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}
__name(courrielLien, "courrielLien");
async function onRequestPost2({ request, env, waitUntil }) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    return json3({ ok: false, erreur: "format" }, 415);
  }
  if (!env.DB) return json3({ ok: false, erreur: "base_absente" }, 503);
  let d;
  try {
    const brut = await request.text();
    if (brut.length > 2048) return json3({ ok: false, erreur: "trop_long" }, 413);
    d = JSON.parse(brut);
  } catch {
    return json3({ ok: false, erreur: "json" }, 400);
  }
  const email = String(d && d.email || "").trim().toLowerCase();
  if (!emailValide(email)) return json3({ ok: false, erreur: "email" }, 400);
  const DB = env.DB;
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  try {
    const ilYaUneHeure = new Date(Date.now() - 36e5).toISOString();
    const compte = await DB.prepare(
      "SELECT COUNT(*) AS n FROM envois WHERE email = ? AND cree_le > ?"
    ).bind(email, ilYaUneHeure).first();
    if (compte && compte.n >= MAX_ENVOIS_PAR_HEURE) return json3({ ok: true });
    const dos = await DB.prepare("SELECT id, prenom FROM dossiers WHERE email = ?").bind(email).first();
    if (!dos) return json3({ ok: true });
    const jeton = jetonAleatoire3();
    const expire = new Date(Date.now() + VALIDITE_JETON_MIN * 6e4).toISOString();
    await DB.prepare(
      "INSERT INTO jetons (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(jeton, dos.id, expire, maintenant).run();
    await DB.prepare("INSERT INTO envois (email, cree_le) VALUES (?, ?)").bind(email, maintenant).run();
    await DB.prepare(
      "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(dos.id, "lien_renvoye", "depuis la page de lien expire", maintenant).run();
    const lien = `${new URL(request.url).origin}/api/connexion?j=${jeton}`;
    if (env.RESEND_API_KEY) {
      waitUntil(fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: EXPEDITEUR,
          to: [email],
          reply_to: "contact@ouvrebox.com",
          subject: "Votre nouveau lien OuvreBox",
          html: courrielLien(dos.prenom, lien)
        })
      }).catch(() => {
      }));
    }
    return json3({ ok: true });
  } catch {
    return json3({ ok: false, erreur: "base" }, 500);
  }
}
__name(onRequestPost2, "onRequestPost");

// api/documents.js
var GENRES = ["identite", "domicile"];
var TYPES_PIECE = {
  cni: ["recto", "verso"],
  passeport: ["unique"],
  sejour: ["recto", "verso"]
};
var TAILLE_MAX = 8 * 1024 * 1024;
var MAX_PAR_DOSSIER = 12;
var MAX_PAR_HEURE2 = 10;
var SIGNATURES = [
  { mime: "image/jpeg", ext: "jpg", test: /* @__PURE__ */ __name((b) => b[0] === 255 && b[1] === 216 && b[2] === 255, "test") },
  { mime: "image/png", ext: "png", test: /* @__PURE__ */ __name((b) => b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10, "test") },
  { mime: "image/webp", ext: "webp", test: /* @__PURE__ */ __name((b) => b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70 && b[8] === 87 && b[9] === 69 && b[10] === 66 && b[11] === 80, "test") },
  { mime: "application/pdf", ext: "pdf", test: /* @__PURE__ */ __name((b) => b[0] === 37 && b[1] === 80 && b[2] === 68 && b[3] === 70, "test") }
];
var json4 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
async function sessionCourante(request, DB) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom, d.statut, d.transmis_le
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
}
__name(sessionCourante, "sessionCourante");
var echappe4 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
function nomPropre(nom) {
  return String(nom || "piece").replace(/[\\/]/g, "-").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 120) || "piece";
}
__name(nomPropre, "nomPropre");
async function onRequestPost3({ request, env, waitUntil }) {
  if (!env.DB) return json4({ ok: false, erreur: "base_absente" }, 503);
  const s = await sessionCourante(request, env.DB);
  if (!s) return json4({ ok: false, erreur: "non_connecte" }, 401);
  if (!env.DOCS) return json4({ ok: false, erreur: "stockage_absent" }, 503);
  if (s.statut === "refuse" || s.statut === "abandonne") {
    return json4({ ok: false, erreur: "dossier_clos" }, 409);
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    return json4({ ok: false, erreur: "formulaire" }, 400);
  }
  const genre = String(form.get("genre") || "");
  if (!GENRES.includes(genre)) return json4({ ok: false, erreur: "genre" }, 400);
  let typePiece = null;
  let face = "unique";
  if (genre === "identite") {
    typePiece = String(form.get("type_piece") || "");
    face = String(form.get("face") || "");
    if (!TYPES_PIECE[typePiece]) return json4({ ok: false, erreur: "type_piece" }, 400);
    if (TYPES_PIECE[typePiece].indexOf(face) < 0) return json4({ ok: false, erreur: "face" }, 400);
  }
  const fichier = form.get("fichier");
  if (!fichier || typeof fichier.arrayBuffer !== "function") {
    return json4({ ok: false, erreur: "fichier_absent" }, 400);
  }
  if (fichier.size > TAILLE_MAX) return json4({ ok: false, erreur: "trop_lourd" }, 413);
  if (fichier.size === 0) return json4({ ok: false, erreur: "fichier_vide" }, 400);
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const signature = SIGNATURES.find((t) => octets.length >= 12 && t.test(octets));
  if (!signature) return json4({ ok: false, erreur: "type_refuse" }, 415);
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  const ilYaUneHeure = new Date(Date.now() - 36e5).toISOString();
  const [total, recents] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM documents WHERE dossier_id = ?").bind(s.dossier_id).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM documents WHERE dossier_id = ? AND depose_le > ?").bind(s.dossier_id, ilYaUneHeure).first()
  ]);
  if (total && total.n >= MAX_PAR_DOSSIER) return json4({ ok: false, erreur: "trop_de_pieces" }, 429);
  if (recents && recents.n >= MAX_PAR_HEURE2) return json4({ ok: false, erreur: "cadence" }, 429);
  if (genre === "identite") {
    const deja = await env.DB.prepare(
      `SELECT type_piece, face FROM documents
        WHERE dossier_id = ? AND genre = 'identite' AND etat != 'refuse'`
    ).bind(s.dossier_id).all();
    const lignes = deja && deja.results || [];
    if (lignes.some((l) => l.type_piece && l.type_piece !== typePiece)) {
      return json4({ ok: false, erreur: "type_incoherent" }, 409);
    }
    if (lignes.some((l) => l.face === face)) {
      return json4({ ok: false, erreur: "face_deja_deposee" }, 409);
    }
  }
  const id = crypto.randomUUID();
  const cle = `dossiers/${s.dossier_id}/${id}.${signature.ext}`;
  const nom = nomPropre(fichier.name);
  await env.DOCS.put(cle, octets, {
    httpMetadata: { contentType: signature.mime },
    customMetadata: { dossier: s.dossier_id, genre }
  });
  try {
    await env.DB.prepare(
      `INSERT INTO documents (id, dossier_id, genre, type_piece, face, cle_r2,
         nom_origine, type_mime, taille, etat, depose_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'depose', ?)`
    ).bind(
      id,
      s.dossier_id,
      genre,
      typePiece,
      face,
      cle,
      nom,
      signature.mime,
      fichier.size,
      maintenant
    ).run();
  } catch (e) {
    await env.DOCS.delete(cle).catch(() => {
    });
    return json4({ ok: false, erreur: "enregistrement" }, 500);
  }
  waitUntil(env.DB.prepare(
    "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
  ).bind(s.dossier_id, "piece_deposee", `${genre} \u2014 ${nom}`, maintenant).run().catch(() => {
  }));
  if (env.RESEND_API_KEY) {
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [env.EMAIL_EQUIPE || "contact@ouvrebox.com"],
        reply_to: s.email,
        subject: `Piece deposee (${genre}${typePiece ? ` ${typePiece}/${face}` : ""}) \u2014 ${s.prenom} <${s.email}>`,
        html: `<p style="font-family:sans-serif">${echappe4(s.prenom)} a depose une piece : <b>${echappe4(genre)}</b>${typePiece ? ` \u2014 ${echappe4(typePiece)} (${echappe4(face)})` : ""} \u2014 ${echappe4(nom)} (${Math.round(fichier.size / 1024)} Ko).</p><p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe4(s.dossier_id)}</p>`
      })
    }).catch(() => {
    }));
  }
  return json4({
    ok: true,
    document: {
      genre,
      type_piece: typePiece,
      face,
      etat: "depose",
      motif: null,
      nom_origine: nom,
      depose_le: maintenant
    }
  });
}
__name(onRequestPost3, "onRequestPost");
async function onRequestDelete({ request, env, waitUntil }) {
  if (!env.DB) return json4({ ok: false, erreur: "base_absente" }, 503);
  const s = await sessionCourante(request, env.DB);
  if (!s) return json4({ ok: false, erreur: "non_connecte" }, 401);
  if (!env.DOCS) return json4({ ok: false, erreur: "stockage_absent" }, 503);
  if (s.statut === "en_controle") return json4({ ok: false, erreur: "dossier_transmis" }, 409);
  const id = new URL(request.url).searchParams.get("id") || "";
  const d = await env.DB.prepare(
    "SELECT id, cle_r2, etat, genre, nom_origine FROM documents WHERE id = ? AND dossier_id = ?"
  ).bind(id, s.dossier_id).first();
  if (!d) return json4({ ok: false, erreur: "introuvable" }, 404);
  if (d.etat !== "depose") return json4({ ok: false, erreur: "deja_controle" }, 409);
  await env.DB.prepare("DELETE FROM documents WHERE id = ? AND dossier_id = ?").bind(id, s.dossier_id).run();
  await env.DOCS.delete(d.cle_r2).catch(() => {
  });
  waitUntil(env.DB.prepare(
    "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
  ).bind(
    s.dossier_id,
    "piece_retiree",
    `${d.genre} \u2014 ${d.nom_origine || ""}`,
    (/* @__PURE__ */ new Date()).toISOString()
  ).run().catch(() => {
  }));
  return json4({ ok: true });
}
__name(onRequestDelete, "onRequestDelete");

// api/dossier.js
var json5 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
async function sessionCourante2(request, DB, waitUntil) {
  const brut = request.headers.get("cookie") || "";
  const m = brut.match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  const s = await DB.prepare(
    `SELECT s.jeton, s.dossier_id, d.email, d.prenom, d.nom, d.statut, d.cree_le, d.transmis_le,
            d.mandat_signe_le, d.mandat_version, d.societe_nom, d.societe_numero,
            d.d_identite, d.d_domicile, d.d_carte, d.d_dirigeant
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], maintenant).first();
  if (!s) return null;
  waitUntil(DB.prepare("UPDATE sessions SET vu_le = ? WHERE jeton = ?").bind(maintenant, m[1]).run().catch(() => {
  }));
  return s;
}
__name(sessionCourante2, "sessionCourante");
async function onRequestGet3({ request, env, waitUntil }) {
  if (!env.DB) return json5({ ok: false, erreur: "base_absente" }, 503);
  const s = await sessionCourante2(request, env.DB, waitUntil);
  if (!s) return json5({ ok: false, erreur: "non_connecte" }, 401);
  const [docs, msgs] = await Promise.all([
    env.DB.prepare(
      `SELECT id, genre, type_piece, face, etat, motif, nom_origine, taille, depose_le
         FROM documents WHERE dossier_id = ? ORDER BY depose_le`
    ).bind(s.dossier_id).all(),
    env.DB.prepare(
      `SELECT id, auteur, corps, cree_le
         FROM messages WHERE dossier_id = ? ORDER BY cree_le LIMIT 200`
    ).bind(s.dossier_id).all()
  ]);
  waitUntil(env.DB.prepare(
    `UPDATE messages SET lu_le = ? WHERE dossier_id = ? AND auteur = 'equipe' AND lu_le IS NULL`
  ).bind((/* @__PURE__ */ new Date()).toISOString(), s.dossier_id).run().catch(() => {
  }));
  return json5({
    ok: true,
    // Tant que R2 n'est pas lie, le depot ne peut pas aboutir. On le dit au
    // front plutot que de lui laisser afficher un bouton qui echouera.
    depot: !!env.DOCS,
    dossier: {
      prenom: s.prenom,
      nom: s.nom || "",
      email: s.email,
      statut: s.statut,
      ouvertLe: s.cree_le,
      transmisLe: s.transmis_le || null,
      mandatSigneLe: s.mandat_signe_le || null,
      mandatVersion: s.mandat_version || null,
      societe: s.societe_nom ? s.societe_nom + (s.societe_numero ? " (n\xB0 " + s.societe_numero + ")" : "") : null,
      declarations: {
        identite: !!s.d_identite,
        domicile: !!s.d_domicile,
        carte: !!s.d_carte,
        dirigeant: !!s.d_dirigeant
      }
    },
    documents: docs && docs.results || [],
    messages: msgs && msgs.results || []
  });
}
__name(onRequestGet3, "onRequestGet");

// api/inscription.js
var EXPEDITEUR2 = "OuvreBox <bonjour@ouvrebox.com>";
var VALIDITE_JETON_MIN2 = 60;
var MAX_ENVOIS_PAR_HEURE2 = 5;
var TAILLE_MAX_CORPS = 8 * 1024;
var json6 = /* @__PURE__ */ __name((donnees, statut = 200) => new Response(JSON.stringify(donnees), {
  status: statut,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
function emailValide2(v) {
  if (typeof v !== "string") return false;
  v = v.trim();
  if (v.length < 6 || v.length > 254) return false;
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return false;
  return !/\.\.|^\.|\.@|@\./.test(v);
}
__name(emailValide2, "emailValide");
function ageRevolu(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const an = +m[1], mois = +m[2], jour = +m[3];
  const d = new Date(Date.UTC(an, mois - 1, jour));
  if (d.getUTCFullYear() !== an || d.getUTCMonth() !== mois - 1 || d.getUTCDate() !== jour) {
    return null;
  }
  const o = /* @__PURE__ */ new Date();
  const avantAnniversaire = o.getUTCMonth() + 1 < mois || o.getUTCMonth() + 1 === mois && o.getUTCDate() < jour;
  return o.getUTCFullYear() - an - (avantAnniversaire ? 1 : 0);
}
__name(ageRevolu, "ageRevolu");
function jetonAleatoire4() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(jetonAleatoire4, "jetonAleatoire");
var echappe5 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
async function envoyer(cle, { to, subject, html, replyTo }) {
  if (!cle) return { ok: false, raison: "RESEND_API_KEY absente" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: EXPEDITEUR2,
        to: [to],
        subject,
        html,
        ...replyTo ? { reply_to: replyTo } : {}
      })
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      return { ok: false, raison: `resend ${r.status} ${t.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, raison: String(e && e.message || e).slice(0, 200) };
  }
}
__name(envoyer, "envoyer");
function courrielLien2(prenom, lien) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:32px 30px 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;">OuvreBox</div>
</td></tr>
<tr><td style="padding:14px 30px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">Votre acc\xE8s, ${echappe5(prenom)}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Voici le lien qui ouvre votre espace. Il est valable une heure, et vous pouvez
    l'ouvrir autant de fois que n\xE9cessaire pendant ce d\xE9lai.
  </p>
</td></tr>
<tr><td style="padding:24px 30px 4px;" align="left">
  <a href="${lien}" style="display:inline-block;background:#1A8917;color:#fff;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;text-decoration:none;padding:14px 26px;border-radius:10px;">Ouvrir mon espace</a>
</td></tr>
<tr><td style="padding:18px 30px 30px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <p style="margin:0;font-size:12.5px;line-height:1.6;color:#5F6770;">
    Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :<br/>
    <span style="color:#0F6A0E;word-break:break-all;">${lien}</span>
  </p>
  <p style="margin:16px 0 0;font-size:12.5px;line-height:1.6;color:#9AA0A8;">
    Vous n'\xEAtes \xE0 l'origine d'aucune demande ? Ignorez ce message, aucun dossier ne sera trait\xE9.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}
__name(courrielLien2, "courrielLien");
async function onRequestPost4({ request, env, waitUntil }) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    return json6({ ok: false, erreur: "format" }, 415);
  }
  let d;
  try {
    const brut = await request.text();
    if (brut.length > TAILLE_MAX_CORPS) return json6({ ok: false, erreur: "trop_long" }, 413);
    d = JSON.parse(brut);
  } catch {
    return json6({ ok: false, erreur: "json" }, 400);
  }
  const email = String(d && d.email || "").trim().toLowerCase();
  const prenom = String(d && d.prenom || "").trim().slice(0, 80);
  const nom = String(d && d.nom || "").trim().slice(0, 80);
  const naissance = String(d && d.naissance || "").trim();
  const dec = d && d.declarations || {};
  if (!emailValide2(email)) return json6({ ok: false, erreur: "email" }, 400);
  if (prenom.length < 2) return json6({ ok: false, erreur: "prenom" }, 400);
  if (nom.length < 2) return json6({ ok: false, erreur: "nom" }, 400);
  const age = ageRevolu(naissance);
  if (age === null || age > 110) return json6({ ok: false, erreur: "naissance" }, 400);
  if (age < 18) return json6({ ok: false, erreur: "mineur" }, 403);
  const champs = ["d_identite", "d_domicile", "d_carte", "d_dirigeant"];
  if (!champs.every((c) => dec[c] === true)) return json6({ ok: false, erreur: "declarations" }, 400);
  if (d.consent !== true) return json6({ ok: false, erreur: "consentement" }, 400);
  if (!env.DB) return json6({ ok: false, erreur: "base_absente" }, 503);
  const DB = env.DB;
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  try {
    const ilYaUneHeure = new Date(Date.now() - 36e5).toISOString();
    const compte = await DB.prepare(
      "SELECT COUNT(*) AS n FROM envois WHERE email = ? AND cree_le > ?"
    ).bind(email, ilYaUneHeure).first();
    if (compte && compte.n >= MAX_ENVOIS_PAR_HEURE2) {
      return json6({ ok: true, mailSent: false, motif: "cadence" });
    }
    const existant = await DB.prepare("SELECT id, statut FROM dossiers WHERE email = ?").bind(email).first();
    let dossierId;
    if (existant) {
      dossierId = existant.id;
      await DB.prepare(
        `UPDATE dossiers SET prenom = ?, nom = ?, naissance = ?, d_identite = 1,
         d_domicile = 1, d_carte = 1, d_dirigeant = 1, declare_le = ?, maj_le = ?
         WHERE id = ?`
      ).bind(prenom, nom, naissance, maintenant, maintenant, dossierId).run();
    } else {
      dossierId = crypto.randomUUID();
      await DB.prepare(
        `INSERT INTO dossiers (id, email, prenom, nom, naissance, statut,
           d_identite, d_domicile, d_carte, d_dirigeant, declare_le,
           utm, referrer, locale, tz, cree_le, maj_le)
         VALUES (?, ?, ?, ?, ?, 'nouveau', 1, 1, 1, 1, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        dossierId,
        email,
        prenom,
        nom,
        naissance,
        maintenant,
        JSON.stringify(d.utm || {}),
        String(d.referrer || "").slice(0, 500),
        String(d.locale || "").slice(0, 20),
        String(d.tz || "").slice(0, 60),
        maintenant,
        maintenant
      ).run();
    }
    const jeton = jetonAleatoire4();
    const expire = new Date(Date.now() + VALIDITE_JETON_MIN2 * 6e4).toISOString();
    await DB.prepare(
      "INSERT INTO jetons (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(jeton, dossierId, expire, maintenant).run();
    await DB.prepare("INSERT INTO envois (email, cree_le) VALUES (?, ?)").bind(email, maintenant).run();
    await DB.prepare(
      "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
    ).bind(dossierId, existant ? "lien_renvoye" : "dossier_ouvert", null, maintenant).run();
    const origine = new URL(request.url).origin;
    const lien = `${origine}/api/connexion?j=${jeton}`;
    const auClient = await envoyer(env.RESEND_API_KEY, {
      to: email,
      subject: "Votre acc\xE8s OuvreBox",
      html: courrielLien2(prenom, lien),
      replyTo: "contact@ouvrebox.com"
    });
    waitUntil(envoyer(env.RESEND_API_KEY, {
      to: env.EMAIL_EQUIPE || "contact@ouvrebox.com",
      subject: `Nouveau dossier \u2014 ${prenom} ${nom} <${email}>`,
      html: `<p style="font-family:sans-serif">Dossier <strong>${echappe5(dossierId)}</strong> \u2014 ${echappe5(prenom)} ${echappe5(nom)} &lt;${echappe5(email)}&gt;</p><p style="font-family:sans-serif">N\xE9(e) le ${echappe5(naissance)} \u2014 <strong>${age} ans</strong>.</p><p style="font-family:sans-serif">Les quatre d\xE9clarations sont coch\xE9es. Lien de connexion envoy\xE9 : <strong>${auClient.ok ? "oui" : "NON \u2014 " + echappe5(auClient.raison)}</strong>.</p><p style="font-family:sans-serif;color:#666;font-size:13px">Provenance : ${echappe5(JSON.stringify(d.utm || {}))} \xB7 ${echappe5(String(d.referrer || "\u2014").slice(0, 200))}</p>`,
      replyTo: email
    }).catch(() => {
    }));
    if (!auClient.ok) {
      await DB.prepare(
        "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
      ).bind(dossierId, "envoi_echoue", auClient.raison, maintenant).run();
    }
    return json6({ ok: true, mailSent: auClient.ok });
  } catch (e) {
    return json6({ ok: false, erreur: "base", detail: String(e && e.message || e).slice(0, 200) }, 500);
  }
}
__name(onRequestPost4, "onRequestPost");

// api/mandat.js
var VERSION = "v1-2026-11-19";
var PAYS_ATTENDU = "France";
var json7 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
var echappe6 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
async function sessionCourante3(request, DB) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom, d.nom, d.naissance, d.statut,
            d.mandat_signe_le, d.societe_nom, d.societe_numero
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
}
__name(sessionCourante3, "sessionCourante");
function memeNom(saisi, prenom, nom) {
  const net = /* @__PURE__ */ __name((v) => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim(), "net");
  const s = net(saisi);
  return s === net(prenom + " " + nom) || s === net(nom + " " + prenom);
}
__name(memeNom, "memeNom");
function courriel(d) {
  const ligne = /* @__PURE__ */ __name((t) => `<p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#2C2C30;">${t}</p>`, "ligne");
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:30px 30px 8px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;">OuvreBox</div>
  <div style="font-size:21px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;margin-top:12px;">Votre mandat de gestion est sign\xE9</div>
</td></tr>
<tr><td style="padding:6px 30px 26px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  ${ligne(`Sign\xE9 le <strong>${echappe6(d.quand)}</strong> par <strong>${echappe6(d.nomSigne)}</strong>.`)}
  ${ligne(`Version du mandat : <strong>${echappe6(VERSION)}</strong>. Une version publi\xE9e n'est jamais modifi\xE9e : celle que vous avez sign\xE9e reste consultable \xE0 l'adresse ci-dessous.`)}
  <div style="margin-top:20px;padding:16px 18px;background:#F7F5F0;border:1px solid #E6E6E1;border-radius:11px;">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5F6770;">Les parties</div>
    ${ligne(`<strong>Mandataire</strong> \u2014 OCHRE INVEST II LTD (OuvreBox), n\xB0 15720163, 11 Rhondda Grove, London E3 5AP, Royaume-Uni, repr\xE9sent\xE9e par Claire Louise Grant.`)}
    ${ligne(`<strong>Mandant</strong> \u2014 ${echappe6(d.nomComplet)}, n\xE9(e) le ${echappe6(d.naissance)}, ${echappe6(d.adresse)}, ${echappe6(d.codePostal)} ${echappe6(d.ville)}, ${echappe6(d.pays)}. ${echappe6(d.email)}`)}
    ${ligne(`<strong>Soci\xE9t\xE9</strong> \u2014 ${d.societe ? echappe6(d.societe) : "soci\xE9t\xE9 \xE0 constituer ; sa d\xE9nomination et son num\xE9ro Companies House seront port\xE9s \xE0 votre dossier d\xE8s leur attribution."}`)}
  </div>
  <div style="margin-top:16px;padding:16px 18px;background:#F7F5F0;border:1px solid #E6E6E1;border-radius:11px;">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5F6770;">Ce que vous avez sign\xE9, en bref</div>
    ${ligne(`OuvreBox exploite la boutique de votre soci\xE9t\xE9 <strong>en votre nom et pour votre compte</strong>, sans jamais devenir dirigeante ni pouvoir c\xE9der la soci\xE9t\xE9.`)}
    ${ligne(`Vous conservez <strong>10 % du chiffre d'affaires encaiss\xE9</strong>. Les 90 % restants couvrent fournisseurs, frais de transaction, publicit\xE9, logistique, taxes et gestion, et font l'objet d'un virement chaque jour ouvr\xE9 depuis le compte de votre soci\xE9t\xE9.`)}
    ${ligne(`<strong>Aucun revenu n'est garanti.</strong> En l'absence de ventes, aucune somme n'est due de part ni d'autre.`)}
    ${ligne(`Le mandat est <strong>sans dur\xE9e d\xE9termin\xE9e</strong> et <strong>r\xE9vocable \xE0 tout moment</strong>, avec un pr\xE9avis de trente jours. Vous r\xE9cup\xE9rez alors tous les acc\xE8s, et la soci\xE9t\xE9 reste la v\xF4tre.`)}
  </div>
  ${ligne(`<a href="https://ouvrebox.com/mandat/" style="color:#0F6A0E;">Lire le mandat complet</a> &nbsp;\xB7&nbsp; <a href="https://ouvrebox.com/espace/" style="color:#0F6A0E;">Votre espace</a>`)}
  <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#9AA0A8;">
    Conservez ce message : il fait foi de votre signature. Une question ? R\xE9pondez simplement.
  </p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}
__name(courriel, "courriel");
async function onRequestPost5({ request, env, waitUntil }) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    return json7({ ok: false, erreur: "format" }, 415);
  }
  if (!env.DB) return json7({ ok: false, erreur: "base_absente" }, 503);
  let d;
  try {
    const brut = await request.text();
    if (brut.length > 4096) return json7({ ok: false, erreur: "trop_long" }, 413);
    d = JSON.parse(brut);
  } catch {
    return json7({ ok: false, erreur: "json" }, 400);
  }
  const s = await sessionCourante3(request, env.DB);
  if (!s) return json7({ ok: false, erreur: "non_connecte" }, 401);
  if (s.mandat_signe_le) {
    return json7({ ok: true, deja: true, signeLe: s.mandat_signe_le });
  }
  if (s.statut !== "valide") return json7({ ok: false, erreur: "dossier_non_valide" }, 409);
  const adresse = String(d.adresse || "").trim().slice(0, 200);
  const codePostal = String(d.codePostal || "").trim().slice(0, 20);
  const ville = String(d.ville || "").trim().slice(0, 100);
  const pays = String(d.pays || PAYS_ATTENDU).trim().slice(0, 60);
  const nomSigne = String(d.nomSigne || "").trim().slice(0, 160);
  if (adresse.length < 5) return json7({ ok: false, erreur: "adresse" }, 400);
  if (!/^[0-9A-Za-z \-]{4,10}$/.test(codePostal)) return json7({ ok: false, erreur: "code_postal" }, 400);
  if (ville.length < 2) return json7({ ok: false, erreur: "ville" }, 400);
  if (d.accepte !== true) return json7({ ok: false, erreur: "acceptation" }, 400);
  if (!memeNom(nomSigne, s.prenom, s.nom)) return json7({ ok: false, erreur: "nom_different" }, 400);
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  try {
    await env.DB.prepare(
      `UPDATE dossiers SET adresse = ?, code_postal = ?, ville = ?, pays = ?,
         mandat_signe_le = ?, mandat_version = ?, mandat_nom_signe = ?, maj_le = ?
       WHERE id = ? AND mandat_signe_le IS NULL`
    ).bind(
      adresse,
      codePostal,
      ville,
      pays,
      maintenant,
      VERSION,
      nomSigne,
      maintenant,
      s.dossier_id
    ).run();
  } catch {
    return json7({ ok: false, erreur: "base" }, 500);
  }
  waitUntil(env.DB.prepare(
    "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
  ).bind(s.dossier_id, "mandat_signe", VERSION, maintenant).run().catch(() => {
  }));
  if (env.RESEND_API_KEY) {
    const entete = {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    };
    const nomComplet = s.prenom + (s.nom ? " " + s.nom : "");
    const quand = new Date(maintenant).toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: entete,
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [s.email],
        reply_to: "contact@ouvrebox.com",
        subject: "Votre mandat de gestion sign\xE9",
        html: courriel({
          quand,
          nomSigne,
          nomComplet,
          email: s.email,
          naissance: s.naissance || "\u2014",
          adresse,
          codePostal,
          ville,
          pays,
          societe: s.societe_nom ? s.societe_nom + (s.societe_numero ? ` (n\xB0 ${s.societe_numero})` : "") : null
        })
      })
    }).catch(() => {
    }));
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: entete,
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [env.EMAIL_EQUIPE || "contact@ouvrebox.com"],
        reply_to: s.email,
        subject: `Mandat sign\xE9 \u2014 ${nomComplet}`,
        html: `<p style="font-family:sans-serif"><b>${echappe6(nomComplet)}</b> a sign\xE9 le mandat (${echappe6(VERSION)}) le ${echappe6(quand)}.</p><p style="font-family:sans-serif">Adresse d\xE9clar\xE9e : ${echappe6(adresse)}, ${echappe6(codePostal)} ${echappe6(ville)}, ${echappe6(pays)}</p><p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe6(s.dossier_id)}</p>`
      })
    }).catch(() => {
    }));
  }
  return json7({ ok: true, signeLe: maintenant, version: VERSION });
}
__name(onRequestPost5, "onRequestPost");

// api/messages.js
var LONGUEUR_MAX2 = 4e3;
var MAX_PAR_HEURE3 = 30;
var json8 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
async function sessionCourante4(request, DB) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
}
__name(sessionCourante4, "sessionCourante");
var echappe7 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
async function onRequestPost6({ request, env, waitUntil }) {
  if (!env.DB) return json8({ ok: false, erreur: "base_absente" }, 503);
  const s = await sessionCourante4(request, env.DB);
  if (!s) return json8({ ok: false, erreur: "non_connecte" }, 401);
  let corps;
  try {
    const brut = await request.text();
    if (brut.length > LONGUEUR_MAX2 + 500) return json8({ ok: false, erreur: "trop_long" }, 413);
    corps = String(JSON.parse(brut).corps || "").trim();
  } catch {
    return json8({ ok: false, erreur: "json" }, 400);
  }
  if (!corps) return json8({ ok: false, erreur: "vide" }, 400);
  if (corps.length > LONGUEUR_MAX2) return json8({ ok: false, erreur: "trop_long" }, 413);
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  const ilYaUneHeure = new Date(Date.now() - 36e5).toISOString();
  const n = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM messages
      WHERE dossier_id = ? AND auteur = 'client' AND cree_le > ?`
  ).bind(s.dossier_id, ilYaUneHeure).first();
  if (n && n.n >= MAX_PAR_HEURE3) return json8({ ok: false, erreur: "cadence" }, 429);
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, dossier_id, auteur, corps, cree_le)
     VALUES (?, ?, 'client', ?, ?)`
  ).bind(id, s.dossier_id, corps, maintenant).run();
  if (env.RESEND_API_KEY) {
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [env.EMAIL_EQUIPE || "contact@ouvrebox.com"],
        reply_to: s.email,
        subject: `Message de ${s.prenom} <${s.email}>`,
        html: `<p style="font-family:sans-serif;white-space:pre-wrap">${echappe7(corps)}</p><p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe7(s.dossier_id)}</p>`
      })
    }).catch(() => {
    }));
  }
  return json8({ ok: true, message: { id, auteur: "client", corps, cree_le: maintenant } });
}
__name(onRequestPost6, "onRequestPost");

// api/transmettre.js
var TYPES_PIECE2 = {
  cni: ["recto", "verso"],
  passeport: ["unique"],
  sejour: ["recto", "verso"]
};
var NOM_TYPE = {
  cni: "carte nationale d\u2019identit\xE9",
  passeport: "passeport",
  sejour: "titre de s\xE9jour"
};
var json9 = /* @__PURE__ */ __name((d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}), "json");
var echappe8 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "echappe");
async function sessionCourante5(request, DB) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom, d.nom, d.statut, d.transmis_le
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], (/* @__PURE__ */ new Date()).toISOString()).first();
}
__name(sessionCourante5, "sessionCourante");
function ceQuiManque(docs) {
  const vivants = docs.filter((d) => d.etat !== "refuse");
  const identite = vivants.filter((d) => d.genre === "identite");
  const domicile = vivants.filter((d) => d.genre === "domicile");
  const manques = [];
  if (!identite.length) {
    manques.push("votre pi\xE8ce d\u2019identit\xE9");
  } else {
    const type = identite[0].type_piece;
    const attendues = TYPES_PIECE2[type] || ["unique"];
    const presentes = identite.map((d) => d.face);
    const absentes = attendues.filter((f) => presentes.indexOf(f) < 0);
    if (absentes.length) {
      const dit = absentes.map((f) => f === "recto" ? "le recto" : f === "verso" ? "le verso" : "la page");
      manques.push(dit.join(" et ") + " de votre " + (NOM_TYPE[type] || "pi\xE8ce d\u2019identit\xE9"));
    }
  }
  if (!domicile.length) manques.push("votre justificatif de domicile");
  return manques;
}
__name(ceQuiManque, "ceQuiManque");
async function onRequestPost7({ request, env, waitUntil }) {
  if (!env.DB) return json9({ ok: false, erreur: "base_absente" }, 503);
  const s = await sessionCourante5(request, env.DB);
  if (!s) return json9({ ok: false, erreur: "non_connecte" }, 401);
  if (s.statut === "refuse" || s.statut === "abandonne" || s.statut === "valide") {
    return json9({ ok: false, erreur: "dossier_clos" }, 409);
  }
  if (s.statut === "en_controle") {
    return json9({ ok: true, transmisLe: s.transmis_le, deja: true });
  }
  const r = await env.DB.prepare(
    `SELECT genre, type_piece, face, etat FROM documents WHERE dossier_id = ?`
  ).bind(s.dossier_id).all();
  const manques = ceQuiManque(r && r.results || []);
  if (manques.length) {
    return json9({ ok: false, erreur: "incomplet", manques }, 409);
  }
  const maintenant = (/* @__PURE__ */ new Date()).toISOString();
  await env.DB.prepare(
    `UPDATE dossiers SET statut = 'en_controle', transmis_le = ?, maj_le = ? WHERE id = ?`
  ).bind(maintenant, maintenant, s.dossier_id).run();
  waitUntil(env.DB.prepare(
    "INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)"
  ).bind(s.dossier_id, "dossier_transmis", null, maintenant).run().catch(() => {
  }));
  if (env.RESEND_API_KEY) {
    const entete = {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    };
    const nomComplet = s.prenom + (s.nom ? " " + s.nom : "");
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: entete,
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [env.EMAIL_EQUIPE || "contact@ouvrebox.com"],
        reply_to: s.email,
        subject: `Dossier transmis \u2014 ${nomComplet} <${s.email}>`,
        html: `<p style="font-family:sans-serif"><b>${echappe8(nomComplet)}</b> a transmis son dossier. Les pi\xE8ces sont compl\xE8tes et attendent votre contr\xF4le.</p><p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe8(s.dossier_id)}</p>`
      })
    }).catch(() => {
    }));
    waitUntil(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: entete,
      body: JSON.stringify({
        from: "OuvreBox <bonjour@ouvrebox.com>",
        to: [s.email],
        reply_to: "contact@ouvrebox.com",
        subject: "Vos documents sont bien transmis",
        html: `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:32px 30px 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;">OuvreBox</div>
</td></tr>
<tr><td style="padding:14px 30px 30px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">C'est transmis, ${echappe8(s.prenom)}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Nous avons bien re\xE7u vos documents. Notre \xE9quipe les contr\xF4le, et
    <b>vous recevrez un message d\xE8s qu'ils seront valid\xE9s</b>.
  </p>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Vous n'avez rien d'autre \xE0 faire. Si une pi\xE8ce devait \xEAtre reprise, nous vous
    dirions pr\xE9cis\xE9ment laquelle et pourquoi.
  </p>
  <p style="margin:18px 0 0;font-size:12.5px;line-height:1.6;color:#9AA0A8;">
    Votre espace reste ouvert : vous pouvez y suivre l'avancement \xE0 tout moment.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD \u2014 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`
      })
    }).catch(() => {
    }));
  }
  return json9({ ok: true, transmisLe: maintenant });
}
__name(onRequestPost7, "onRequestPost");

// ../../../.wrangler/tmp/pages-z5XixF/functionsRoutes-0.7829614743576117.mjs
var routes = [
  {
    routePath: "/api/admin/:chemin*",
    mountPath: "/api/admin",
    method: "",
    middlewares: [],
    modules: [onRequest]
  },
  {
    routePath: "/api/chat",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet]
  },
  {
    routePath: "/api/chat",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost]
  },
  {
    routePath: "/api/connexion",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet2]
  },
  {
    routePath: "/api/connexion",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost2]
  },
  {
    routePath: "/api/documents",
    mountPath: "/api",
    method: "DELETE",
    middlewares: [],
    modules: [onRequestDelete]
  },
  {
    routePath: "/api/documents",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost3]
  },
  {
    routePath: "/api/dossier",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet3]
  },
  {
    routePath: "/api/inscription",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost4]
  },
  {
    routePath: "/api/mandat",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost5]
  },
  {
    routePath: "/api/messages",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost6]
  },
  {
    routePath: "/api/transmettre",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost7]
  }
];

// ../../../../../AppData/Roaming/npm/node_modules/wrangler/node_modules/path-to-regexp/dist.es2015/index.js
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");

// ../../../../../AppData/Roaming/npm/node_modules/wrangler/templates/pages-template-worker.ts
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
export {
  pages_template_worker_default as default
};

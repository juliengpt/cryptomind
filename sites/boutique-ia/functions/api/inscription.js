/**
 * POST /api/inscription — ouverture d'un dossier.
 *
 * Enchainement : on valide, on enregistre en base, on cree un jeton de connexion
 * a usage unique, puis on envoie deux e-mails — le lien au client, une alerte a
 * l'equipe.
 *
 * Regle qui gouverne tout le reste : **l'enregistrement ne depend jamais de
 * l'envoi**. Si Resend echoue (domaine pas encore verifie, panne, quota), le
 * dossier est deja en base et on repond 200 avec mailSent:false. La page affiche
 * alors « nous vous ecrivons prochainement » au lieu de « verifiez votre boite ».
 * On ne promet pas un e-mail qui n'est pas parti.
 *
 * Liaisons attendues sur le projet Pages :
 *   DB              — base D1 « ouvrebox »
 *   RESEND_API_KEY  — secret
 *   EMAIL_EQUIPE    — optionnel, destinataire des alertes (defaut contact@ouvrebox.com)
 */

const EXPEDITEUR = 'OuvreBox <bonjour@ouvrebox.com>';
const VALIDITE_JETON_MIN = 60;      // le lien vaut une heure
const MAX_ENVOIS_PAR_HEURE = 5;     // par adresse
const TAILLE_MAX_CORPS = 8 * 1024;

const json = (donnees, statut = 200) =>
  new Response(JSON.stringify(donnees), {
    status: statut,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

/** Meme exigence que cote navigateur : stricte sur la forme, permissive sur le reste. */
function emailValide(v) {
  if (typeof v !== 'string') return false;
  v = v.trim();
  if (v.length < 6 || v.length > 254) return false;
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return false;
  return !/\.\.|^\.|\.@|@\./.test(v);
}

/**
 * Age revolu aujourd'hui, a partir d'une date « AAAA-MM-JJ ».
 * Renvoie null si la date n'existe pas : un 31 fevrier est refuse, pas rattrape.
 * JavaScript rattrape silencieusement les dates impossibles (le 31/02 devient le
 * 03/03), on verifie donc que la date relue est bien celle qui a ete donnee.
 */
function ageRevolu(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const an = +m[1], mois = +m[2], jour = +m[3];
  const d = new Date(Date.UTC(an, mois - 1, jour));
  if (d.getUTCFullYear() !== an || d.getUTCMonth() !== mois - 1 || d.getUTCDate() !== jour) {
    return null;
  }
  const o = new Date();
  const avantAnniversaire = (o.getUTCMonth() + 1) < mois
    || ((o.getUTCMonth() + 1) === mois && o.getUTCDate() < jour);
  return o.getUTCFullYear() - an - (avantAnniversaire ? 1 : 0);
}

function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const echappe = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Envoi via Resend. Ne jette jamais : l'appelant decide quoi faire d'un echec. */
async function envoyer(cle, { to, subject, html, replyTo }) {
  if (!cle) return { ok: false, raison: 'RESEND_API_KEY absente' };
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EXPEDITEUR, to: [to], subject, html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      return { ok: false, raison: `resend ${r.status} ${t.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, raison: String(e && e.message || e).slice(0, 200) };
  }
}

function courrielLien(prenom, lien) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:32px 30px 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;">OuvreBox</div>
</td></tr>
<tr><td style="padding:14px 30px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">Votre accès, ${echappe(prenom)}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Voici le lien qui ouvre votre espace. Il est valable une heure, et vous pouvez
    l'ouvrir autant de fois que nécessaire pendant ce délai.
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
    Vous n'êtes à l'origine d'aucune demande ? Ignorez ce message, aucun dossier ne sera traité.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}

export async function onRequestPost({ request, env, waitUntil }) {
  // ---------------------------------------------------------------- entree
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json({ ok: false, erreur: 'format' }, 415);
  }

  let d;
  try {
    const brut = await request.text();
    if (brut.length > TAILLE_MAX_CORPS) return json({ ok: false, erreur: 'trop_long' }, 413);
    d = JSON.parse(brut);
  } catch {
    return json({ ok: false, erreur: 'json' }, 400);
  }

  const email = String(d && d.email || '').trim().toLowerCase();
  const prenom = String(d && d.prenom || '').trim().slice(0, 80);
  const nom = String(d && d.nom || '').trim().slice(0, 80);
  const naissance = String(d && d.naissance || '').trim();
  const dec = (d && d.declarations) || {};

  if (!emailValide(email)) return json({ ok: false, erreur: 'email' }, 400);
  if (prenom.length < 2) return json({ ok: false, erreur: 'prenom' }, 400);
  if (nom.length < 2) return json({ ok: false, erreur: 'nom' }, 400);

  // Majorite. Une societe britannique ne peut pas avoir un dirigeant mineur, et
  // nous n'avons aucun motif de conserver les donnees d'un mineur : le refus est
  // donc prononce AVANT le moindre enregistrement en base.
  const age = ageRevolu(naissance);
  if (age === null || age > 110) return json({ ok: false, erreur: 'naissance' }, 400);
  if (age < 18) return json({ ok: false, erreur: 'mineur' }, 403);

  // Les quatre declarations conditionnent l'immatriculation : sans elles, pas de dossier.
  const champs = ['d_identite', 'd_domicile', 'd_carte', 'd_dirigeant'];
  if (!champs.every((c) => dec[c] === true)) return json({ ok: false, erreur: 'declarations' }, 400);
  if (d.consent !== true) return json({ ok: false, erreur: 'consentement' }, 400);

  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const DB = env.DB;
  const maintenant = new Date().toISOString();

  try {
    // ------------------------------------------------- limitation des envois
    const ilYaUneHeure = new Date(Date.now() - 3600e3).toISOString();
    const compte = await DB.prepare(
      'SELECT COUNT(*) AS n FROM envois WHERE email = ? AND cree_le > ?'
    ).bind(email, ilYaUneHeure).first();

    if (compte && compte.n >= MAX_ENVOIS_PAR_HEURE) {
      // On repond comme en cas de succes : inutile de reveler l'activite d'une adresse.
      return json({ ok: true, mailSent: false, motif: 'cadence' });
    }

    // ------------------------------------------------------------- dossier
    // Une adresse = un dossier. Une seconde inscription rafraichit les
    // declarations et renvoie un lien, elle ne cree pas de doublon.
    const existant = await DB.prepare('SELECT id, statut FROM dossiers WHERE email = ?')
      .bind(email).first();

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
        dossierId, email, prenom, nom, naissance, maintenant,
        JSON.stringify(d.utm || {}),
        String(d.referrer || '').slice(0, 500),
        String(d.locale || '').slice(0, 20),
        String(d.tz || '').slice(0, 60),
        maintenant, maintenant
      ).run();
    }

    // ------------------------------------------------- jeton de connexion
    const jeton = jetonAleatoire();
    const expire = new Date(Date.now() + VALIDITE_JETON_MIN * 60e3).toISOString();
    await DB.prepare(
      'INSERT INTO jetons (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(jeton, dossierId, expire, maintenant).run();

    await DB.prepare('INSERT INTO envois (email, cree_le) VALUES (?, ?)')
      .bind(email, maintenant).run();

    await DB.prepare(
      'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(dossierId, existant ? 'lien_renvoye' : 'dossier_ouvert', null, maintenant).run();

    // ------------------------------------------------------------- envois
    const origine = new URL(request.url).origin;
    const lien = `${origine}/api/connexion?j=${jeton}`;

    const auClient = await envoyer(env.RESEND_API_KEY, {
      to: email,
      subject: 'Votre accès OuvreBox',
      html: courrielLien(prenom, lien),
      replyTo: 'contact@ouvrebox.com',
    });

    // Alerte equipe : sans elle, un dossier dort en base sans que personne ne le voie.
    // Son echec n'a aucune incidence sur la reponse faite au client.
    //
    // waitUntil est indispensable : une promesse laissee en suspens est ANNULEE
    // des que le Worker renvoie sa reponse. Sans lui, cette alerte ne partirait
    // qu'au hasard du moment ou l'envoi se termine — donc presque jamais.
    waitUntil(envoyer(env.RESEND_API_KEY, {
      to: env.EMAIL_EQUIPE || 'contact@ouvrebox.com',
      subject: `Nouveau dossier — ${prenom} ${nom} <${email}>`,
      html: `<p style="font-family:sans-serif">Dossier <strong>${echappe(dossierId)}</strong>`
        + ` — ${echappe(prenom)} ${echappe(nom)} &lt;${echappe(email)}&gt;</p>`
        + `<p style="font-family:sans-serif">Né(e) le ${echappe(naissance)}`
        + ` — <strong>${age} ans</strong>.</p>`
        + `<p style="font-family:sans-serif">Les quatre déclarations sont cochées.`
        + ` Lien de connexion envoyé : <strong>${auClient.ok ? 'oui' : 'NON — ' + echappe(auClient.raison)}</strong>.</p>`
        + `<p style="font-family:sans-serif;color:#666;font-size:13px">Provenance : `
        + `${echappe(JSON.stringify(d.utm || {}))} · ${echappe(String(d.referrer || '—').slice(0, 200))}</p>`,
      replyTo: email,
    }).catch(() => {}));

    if (!auClient.ok) {
      await DB.prepare(
        'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
      ).bind(dossierId, 'envoi_echoue', auClient.raison, maintenant).run();
    }

    // Le dossier est enregistre : c'est un succes, que l'e-mail soit parti ou non.
    return json({ ok: true, mailSent: auClient.ok });
  } catch (e) {
    // Echec reel de la base : on renvoie une erreur pour que la page bascule sur
    // le collecteur de secours plutot que de perdre le lead.
    return json({ ok: false, erreur: 'base', detail: String(e && e.message || e).slice(0, 200) }, 500);
  }
}

// On n'exporte que onRequestPost : Pages repond 405 de lui-meme sur les autres
// methodes. Exporter aussi un onRequest generique rendrait le routage ambigu.

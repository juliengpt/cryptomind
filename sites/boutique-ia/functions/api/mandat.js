/**
 * POST /api/mandat — signature electronique du mandat de gestion.
 *
 * Signature **simple** au sens du reglement (UE) 910/2014 : acceptation
 * expresse, saisie du nom, horodatage, le tout conserve en base et renvoye au
 * client par courriel. Elle vaut comme preuve ; elle ne beneficie pas de la
 * presomption de fiabilite d'une signature qualifiee. C'est un choix assume.
 *
 * Trois exigences, dans cet ordre :
 *   1. le dossier doit etre **valide** — on ne fait pas signer un mandat de
 *      gestion a quelqu'un dont on n'a pas encore controle l'identite ;
 *   2. l'adresse postale doit etre complete — un mandat sans adresse du
 *      mandant est un mandat faible ;
 *   3. le nom saisi doit correspondre a celui du dossier.
 *
 * On n'enregistre **pas** l'adresse IP : elle n'ajoute rien a la valeur
 * probatoire d'une signature simple et c'est une donnee personnelle de plus a
 * conserver et a justifier.
 *
 * Verification de session recopiee comme ailleurs : sous Pages, chaque fichier
 * de « functions/ » devient une route, un module partage n'est pas testable
 * avant le premier deploiement.
 */

const VERSION = 'v1-2026-11-19';
const PAYS_ATTENDU = 'France';

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
});

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sessionCourante(request, DB) {
  const m = (request.headers.get('cookie') || '')
    .match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return null;
  return DB.prepare(
    `SELECT s.dossier_id, d.email, d.prenom, d.nom, d.naissance, d.statut,
            d.mandat_signe_le, d.societe_nom, d.societe_numero
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], new Date().toISOString()).first();
}

/**
 * Comparaison tolerante : accents, casse, traits d'union et espaces multiples
 * ne doivent pas faire echouer une signature de bonne foi. L'ordre prenom/nom
 * est accepte dans les deux sens.
 */
function memeNom(saisi, prenom, nom) {
  const net = (v) => String(v || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const s = net(saisi);
  return s === net(prenom + ' ' + nom) || s === net(nom + ' ' + prenom);
}

function courriel(d) {
  const ligne = (t) => `<p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#2C2C30;">${t}</p>`;
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:30px 30px 8px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;">OuvreBox</div>
  <div style="font-size:21px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;margin-top:12px;">Votre mandat de gestion est signé</div>
</td></tr>
<tr><td style="padding:6px 30px 26px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  ${ligne(`Signé le <strong>${echappe(d.quand)}</strong> par <strong>${echappe(d.nomSigne)}</strong>.`)}
  ${ligne(`Version du mandat : <strong>${echappe(VERSION)}</strong>. Une version publiée n'est jamais modifiée : celle que vous avez signée reste consultable à l'adresse ci-dessous.`)}
  <div style="margin-top:20px;padding:16px 18px;background:#F7F5F0;border:1px solid #E6E6E1;border-radius:11px;">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5F6770;">Les parties</div>
    ${ligne(`<strong>Mandataire</strong> — OCHRE INVEST II LTD (OuvreBox), n° 15720163, 11 Rhondda Grove, London E3 5AP, Royaume-Uni, représentée par Claire Louise Grant.`)}
    ${ligne(`<strong>Mandant</strong> — ${echappe(d.nomComplet)}, né(e) le ${echappe(d.naissance)}, ${echappe(d.adresse)}, ${echappe(d.codePostal)} ${echappe(d.ville)}, ${echappe(d.pays)}. ${echappe(d.email)}`)}
    ${ligne(`<strong>Société</strong> — ${d.societe ? echappe(d.societe) : 'société à constituer ; sa dénomination et son numéro Companies House seront portés à votre dossier dès leur attribution.'}`)}
  </div>
  <div style="margin-top:16px;padding:16px 18px;background:#F7F5F0;border:1px solid #E6E6E1;border-radius:11px;">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#5F6770;">Ce que vous avez signé, en bref</div>
    ${ligne(`OuvreBox exploite la boutique de votre société <strong>en votre nom et pour votre compte</strong>, sans jamais devenir dirigeante ni pouvoir céder la société.`)}
    ${ligne(`Vous conservez <strong>10 % du chiffre d'affaires encaissé</strong>. Les 90 % restants couvrent fournisseurs, frais de transaction, publicité, logistique, taxes et gestion, et font l'objet d'un virement chaque jour ouvré depuis le compte de votre société.`)}
    ${ligne(`<strong>Aucun revenu n'est garanti.</strong> En l'absence de ventes, aucune somme n'est due de part ni d'autre.`)}
    ${ligne(`Le mandat est <strong>sans durée déterminée</strong> et <strong>révocable à tout moment</strong>, avec un préavis de trente jours. Vous récupérez alors tous les accès, et la société reste la vôtre.`)}
  </div>
  ${ligne(`<a href="https://ouvrebox.com/mandat/" style="color:#0F6A0E;">Lire le mandat complet</a> &nbsp;·&nbsp; <a href="https://ouvrebox.com/espace/" style="color:#0F6A0E;">Votre espace</a>`)}
  <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#9AA0A8;">
    Conservez ce message : il fait foi de votre signature. Une question ? Répondez simplement.
  </p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json({ ok: false, erreur: 'format' }, 415);
  }
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  let d;
  try {
    const brut = await request.text();
    if (brut.length > 4096) return json({ ok: false, erreur: 'trop_long' }, 413);
    d = JSON.parse(brut);
  } catch {
    return json({ ok: false, erreur: 'json' }, 400);
  }

  const s = await sessionCourante(request, env.DB);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);

  // Deja signe : double clic, pas une erreur.
  if (s.mandat_signe_le) {
    return json({ ok: true, deja: true, signeLe: s.mandat_signe_le });
  }
  if (s.statut !== 'valide') return json({ ok: false, erreur: 'dossier_non_valide' }, 409);

  const adresse = String(d.adresse || '').trim().slice(0, 200);
  const codePostal = String(d.codePostal || '').trim().slice(0, 20);
  const ville = String(d.ville || '').trim().slice(0, 100);
  const pays = String(d.pays || PAYS_ATTENDU).trim().slice(0, 60);
  const nomSigne = String(d.nomSigne || '').trim().slice(0, 160);

  if (adresse.length < 5) return json({ ok: false, erreur: 'adresse' }, 400);
  if (!/^[0-9A-Za-z \-]{4,10}$/.test(codePostal)) return json({ ok: false, erreur: 'code_postal' }, 400);
  if (ville.length < 2) return json({ ok: false, erreur: 'ville' }, 400);
  if (d.accepte !== true) return json({ ok: false, erreur: 'acceptation' }, 400);
  if (!memeNom(nomSigne, s.prenom, s.nom)) return json({ ok: false, erreur: 'nom_different' }, 400);

  const maintenant = new Date().toISOString();

  try {
    await env.DB.prepare(
      `UPDATE dossiers SET adresse = ?, code_postal = ?, ville = ?, pays = ?,
         mandat_signe_le = ?, mandat_version = ?, mandat_nom_signe = ?, maj_le = ?
       WHERE id = ? AND mandat_signe_le IS NULL`
    ).bind(adresse, codePostal, ville, pays, maintenant, VERSION, nomSigne,
           maintenant, s.dossier_id).run();
  } catch {
    return json({ ok: false, erreur: 'base' }, 500);
  }

  waitUntil(env.DB.prepare(
    'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
  ).bind(s.dossier_id, 'mandat_signe', VERSION, maintenant).run().catch(() => {}));

  if (env.RESEND_API_KEY) {
    const entete = {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    };
    const nomComplet = s.prenom + (s.nom ? ' ' + s.nom : '');
    const quand = new Date(maintenant).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });

    // L'exemplaire du client. waitUntil est obligatoire : une promesse non
    // enregistree est annulee des que la reponse part.
    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST', headers: entete,
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [s.email],
        reply_to: 'contact@ouvrebox.com',
        subject: 'Votre mandat de gestion signé',
        html: courriel({
          quand, nomSigne, nomComplet, email: s.email,
          naissance: s.naissance || '—',
          adresse, codePostal, ville, pays,
          societe: s.societe_nom
            ? s.societe_nom + (s.societe_numero ? ` (n° ${s.societe_numero})` : '')
            : null,
        }),
      }),
    }).catch(() => {}));

    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST', headers: entete,
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [env.EMAIL_EQUIPE || 'contact@ouvrebox.com'],
        reply_to: s.email,
        subject: `Mandat signé — ${nomComplet}`,
        html: `<p style="font-family:sans-serif"><b>${echappe(nomComplet)}</b> a signé le mandat `
          + `(${echappe(VERSION)}) le ${echappe(quand)}.</p>`
          + `<p style="font-family:sans-serif">Adresse déclarée : ${echappe(adresse)}, `
          + `${echappe(codePostal)} ${echappe(ville)}, ${echappe(pays)}</p>`
          + `<p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe(s.dossier_id)}</p>`,
      }),
    }).catch(() => {}));
  }

  return json({ ok: true, signeLe: maintenant, version: VERSION });
}

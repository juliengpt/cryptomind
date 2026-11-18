/**
 * POST /api/transmettre — le client declare son dossier complet.
 *
 * Jusqu'ici, deposer une piece et « avoir fini » etaient la meme chose : personne
 * ne savait quand le dossier etait pret a etre relu, ni le client ni l'equipe.
 * Cette route cree ce moment. Elle fait passer le dossier en `en_controle`,
 * previent l'equipe, et confirme au client qu'il n'a plus rien a faire.
 *
 * **La completude est verifiee ici, pas seulement dans la page.** Le bouton peut
 * etre grise cote navigateur, un appel direct n'a pas de bouton : si la verif
 * n'existait que dans la page, un dossier vide arriverait en controle.
 *
 * Verification de session recopiee comme ailleurs : sous Pages, chaque fichier
 * de « functions/ » devient une route, et un module partage n'est pas testable
 * avant le premier deploiement.
 */

const TYPES_PIECE = {
  cni:       ['recto', 'verso'],
  passeport: ['unique'],
  sejour:    ['recto', 'verso'],
};

const NOM_TYPE = {
  cni: 'carte nationale d’identité',
  passeport: 'passeport',
  sejour: 'titre de séjour',
};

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
    `SELECT s.dossier_id, d.email, d.prenom, d.nom, d.statut, d.transmis_le
       FROM sessions s JOIN dossiers d ON d.id = s.dossier_id
      WHERE s.jeton = ? AND s.expire_le > ?`
  ).bind(m[1], new Date().toISOString()).first();
}

/**
 * Dit ce qui manque, en clair. Une piece refusee ne compte pas : elle a
 * justement ete renvoyee pour etre refaite.
 */
function ceQuiManque(docs) {
  const vivants = docs.filter((d) => d.etat !== 'refuse');
  const identite = vivants.filter((d) => d.genre === 'identite');
  const domicile = vivants.filter((d) => d.genre === 'domicile');
  const manques = [];

  if (!identite.length) {
    manques.push('votre pièce d’identité');
  } else {
    const type = identite[0].type_piece;
    const attendues = TYPES_PIECE[type] || ['unique'];
    const presentes = identite.map((d) => d.face);
    const absentes = attendues.filter((f) => presentes.indexOf(f) < 0);
    if (absentes.length) {
      const dit = absentes.map((f) => (f === 'recto' ? 'le recto' : f === 'verso' ? 'le verso' : 'la page'));
      manques.push(dit.join(' et ') + ' de votre ' + (NOM_TYPE[type] || 'pièce d’identité'));
    }
  }

  if (!domicile.length) manques.push('votre justificatif de domicile');
  return manques;
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  const s = await sessionCourante(request, env.DB);
  if (!s) return json({ ok: false, erreur: 'non_connecte' }, 401);

  if (s.statut === 'refuse' || s.statut === 'abandonne' || s.statut === 'valide') {
    return json({ ok: false, erreur: 'dossier_clos' }, 409);
  }
  // Deja en controle : ce n'est pas une erreur, c'est un double clic. On repond
  // comme la premiere fois plutot que de faire peur avec un message d'echec.
  //
  // C'est le STATUT qui decide, pas `transmis_le` : quand l'equipe refuse une
  // piece, le dossier repasse en `documents_attendus` et doit pouvoir etre
  // transmis a nouveau une fois la piece refaite.
  if (s.statut === 'en_controle') {
    return json({ ok: true, transmisLe: s.transmis_le, deja: true });
  }

  const r = await env.DB.prepare(
    `SELECT genre, type_piece, face, etat FROM documents WHERE dossier_id = ?`
  ).bind(s.dossier_id).all();

  const manques = ceQuiManque((r && r.results) || []);
  if (manques.length) {
    return json({ ok: false, erreur: 'incomplet', manques }, 409);
  }

  const maintenant = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE dossiers SET statut = 'en_controle', transmis_le = ?, maj_le = ? WHERE id = ?`
  ).bind(maintenant, maintenant, s.dossier_id).run();

  waitUntil(env.DB.prepare(
    'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
  ).bind(s.dossier_id, 'dossier_transmis', null, maintenant).run().catch(() => {}));

  // Deux envois, en arriere-plan : une promesse non enregistree est annulee des
  // que la reponse part.
  if (env.RESEND_API_KEY) {
    const entete = {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    };
    const nomComplet = s.prenom + (s.nom ? ' ' + s.nom : '');

    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: entete,
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [env.EMAIL_EQUIPE || 'contact@ouvrebox.com'],
        reply_to: s.email,
        subject: `Dossier transmis — ${nomComplet} <${s.email}>`,
        html: `<p style="font-family:sans-serif"><b>${echappe(nomComplet)}</b> a transmis son `
          + `dossier. Les pièces sont complètes et attendent votre contrôle.</p>`
          + `<p style="font-family:sans-serif;color:#666;font-size:13px">Dossier ${echappe(s.dossier_id)}</p>`,
      }),
    }).catch(() => {}));

    waitUntil(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: entete,
      body: JSON.stringify({
        from: 'OuvreBox <bonjour@ouvrebox.com>',
        to: [s.email],
        reply_to: 'contact@ouvrebox.com',
        subject: 'Vos documents sont bien transmis',
        html: `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#F7F5F0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E6E6E1;border-radius:14px;">
<tr><td style="padding:32px 30px 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:17px;font-weight:700;color:#0E0E10;letter-spacing:-.02em;">OuvreBox</div>
</td></tr>
<tr><td style="padding:14px 30px 30px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">C'est transmis, ${echappe(s.prenom)}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Nous avons bien reçu vos documents. Notre équipe les contrôle, et
    <b>vous recevrez un message dès qu'ils seront validés</b>.
  </p>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Vous n'avez rien d'autre à faire. Si une pièce devait être reprise, nous vous
    dirions précisément laquelle et pourquoi.
  </p>
  <p style="margin:18px 0 0;font-size:12.5px;line-height:1.6;color:#9AA0A8;">
    Votre espace reste ouvert : vous pouvez y suivre l'avancement à tout moment.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`,
      }),
    }).catch(() => {}));
  }

  return json({ ok: true, transmisLe: maintenant });
}

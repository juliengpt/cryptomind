/**
 * GET /api/connexion?j=<jeton> — consomme un lien de connexion et ouvre la session.
 *
 * Le jeton recu par e-mail vaut une heure et ne sert qu'une fois. S'il est valable,
 * on le marque consomme, on cree une session de trente jours et on pose un cookie
 * avant de rediriger vers l'espace.
 *
 * Pourquoi une session en base plutot qu'un cookie signe : une ligne se supprime.
 * Un cookie signe reste valable jusqu'a son expiration, quoi qu'il arrive.
 *
 * Un lien perime ou deja utilise ne doit pas renvoyer une erreur seche : la personne
 * n'a rien fait de mal, elle a simplement clique deux fois ou trop tard. On lui
 * explique et on lui donne le chemin pour en redemander un.
 */

const DUREE_SESSION_JOURS = 30;

function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function page(titre, corps, statut) {
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>${titre} — OuvreBox</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:#F7F5F0;color:#0E0E10;font-family:'Inter',system-ui,-apple-system,sans-serif;
    display:grid;place-items:center;min-height:100vh;padding:24px;line-height:1.55}
  .c{background:#fff;border:1px solid #E6E6E1;border-radius:16px;padding:36px 32px;
    max-width:460px;text-align:center;box-shadow:0 1px 2px rgba(14,14,16,.04)}
  .m{width:30px;height:30px;border-radius:8px;background:#1A8917;color:#fff;display:grid;
    place-items:center;font-weight:800;font-size:16px;margin:0 auto 20px}
  h1{font-size:23px;font-weight:700;letter-spacing:-.025em;line-height:1.2}
  p{margin-top:13px;font-size:15px;color:#2C2C30}
  a.b{display:inline-block;margin-top:24px;background:#1A8917;color:#fff;font-size:15px;
    font-weight:600;text-decoration:none;padding:13px 24px;border-radius:10px}
</style></head><body><div class="c"><div class="m">O</div>${corps}</div></body></html>`,
    { status: statut, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );
}

const lienPerime = () => page('Lien expiré',
  `<h1>Ce lien n'est plus valable</h1>
   <p>Un lien de connexion vaut une heure et ne fonctionne qu'une fois. Celui-ci a expiré,
      ou il a déjà servi.</p>
   <p>Indiquez simplement votre adresse à nouveau : nous vous en renvoyons un.</p>
   <a class="b" href="/inscription/">Recevoir un nouveau lien</a>`, 410);

export async function onRequestGet({ request, env }) {
  const jeton = new URL(request.url).searchParams.get('j') || '';

  // Forme attendue : 64 caracteres hexadecimaux. Tout le reste est ecarte sans
  // toucher a la base.
  if (!/^[0-9a-f]{64}$/.test(jeton)) return lienPerime();
  if (!env.DB) return page('Indisponible',
    `<h1>Service momentanément indisponible</h1>
     <p>Réessayez dans quelques minutes. Votre dossier n'est pas affecté.</p>`, 503);

  const DB = env.DB;
  const maintenant = new Date().toISOString();

  try {
    const l = await DB.prepare(
      'SELECT jeton, dossier_id, expire_le, utilise_le FROM jetons WHERE jeton = ?'
    ).bind(jeton).first();

    if (!l || l.utilise_le || l.expire_le <= maintenant) return lienPerime();

    // Consomme d'abord, en exigeant qu'il soit encore vierge : deux clics simultanes
    // ne peuvent pas ouvrir deux sessions.
    const prise = await DB.prepare(
      'UPDATE jetons SET utilise_le = ? WHERE jeton = ? AND utilise_le IS NULL'
    ).bind(maintenant, jeton).run();

    if (!prise.meta || prise.meta.changes !== 1) return lienPerime();

    const session = jetonAleatoire();
    const expire = new Date(Date.now() + DUREE_SESSION_JOURS * 864e5).toISOString();
    await DB.prepare(
      'INSERT INTO sessions (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(session, l.dossier_id, expire, maintenant).run();

    await DB.prepare(
      'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(l.dossier_id, 'connexion', null, maintenant).run();

    // Lax et non Strict : le clic vient d'un client de messagerie, donc d'une
    // navigation externe. Strict empecherait le cookie d'etre envoye.
    const cookie = [
      `ob_session=${session}`,
      'Path=/',
      'HttpOnly',
      'Secure',
      'SameSite=Lax',
      `Max-Age=${DUREE_SESSION_JOURS * 86400}`,
    ].join('; ');

    return new Response(null, {
      status: 303,
      headers: { Location: '/espace/', 'Set-Cookie': cookie, 'Cache-Control': 'no-store' },
    });
  } catch {
    return page('Indisponible',
      `<h1>Service momentanément indisponible</h1>
       <p>Réessayez dans quelques minutes. Votre dossier n'est pas affecté.</p>`, 503);
  }
}

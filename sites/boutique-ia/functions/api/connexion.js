/**
 * /api/connexion — ouvre l'espace client depuis le lien recu par e-mail.
 *
 *   GET  /api/connexion?j=<jeton>    ouvre la session et redirige vers l'espace
 *   POST /api/connexion  {email}     renvoie un lien a une adresse deja connue
 *
 * Le jeton vaut une heure, et pendant cette heure il fonctionne **autant de fois
 * que necessaire**. C'est un choix, pas un relachement : un lien a usage
 * strictement unique est consomme par le navigateur interne de Gmail ou
 * d'Outlook, et la personne qui le rouvre ensuite dans son vrai navigateur se
 * retrouve dehors sans avoir rien fait de mal. Le risque ajoute est quasi nul —
 * le jeton dort de toute facon en clair dans la boite de reception pendant cette
 * meme heure. On garde la trace du premier usage dans `utilise_le`.
 *
 * Trois filets, dans cet ordre :
 *   1. un cookie de session encore valable : on va droit a l'espace, meme si le
 *      jeton de l'URL est perime — c'est le cas du second clic ;
 *   2. le jeton est encore dans sa fenetre : on ouvre une session ;
 *   3. plus rien de valable : une page qui renvoie un lien **sur place**, en un
 *      champ, au lieu de renvoyer vers l'inscription complete. La personne n'a
 *      pas a se reinscrire : son dossier existe deja.
 */

const DUREE_SESSION_JOURS = 30;
const VALIDITE_JETON_MIN = 60;
const MAX_ENVOIS_PAR_HEURE = 5;
const EXPEDITEUR = 'OuvreBox <bonjour@ouvrebox.com>';

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
});

function jetonAleatoire() {
  const o = new Uint8Array(32);
  crypto.getRandomValues(o);
  return [...o].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const echappe = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function emailValide(v) {
  if (typeof v !== 'string') return false;
  v = v.trim();
  if (v.length < 6 || v.length > 254) return false;
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return false;
  return !/\.\.|^\.|\.@|@\./.test(v);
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
    { status: statut, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );
}

const indisponible = () => page('Indisponible',
  `<h1>Service momentanément indisponible</h1>
   <p>Réessayez dans quelques minutes. Votre dossier n'est pas affecté.</p>`, 503);

/**
 * Page de secours. Elle ne renvoie plus vers l'inscription : un dossier existe
 * deja, le redemander serait un travail inutile et une invitation au doublon.
 * Un champ, un bouton, et la reponse est la meme que l'adresse soit connue ou
 * non — inutile de reveler qui a un dossier chez nous.
 */
const lienPerime = () => page('Lien expiré',
  `<h1>Ce lien n'est plus valable</h1>
   <p>Un lien de connexion vaut une heure. Celui-ci a expiré.</p>
   <p><strong>Vous n'avez rien à recommencer :</strong> votre dossier est intact.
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
         s.textContent='Cette adresse semble incomplète.';return;}
       b.disabled=true;b.textContent='Envoi\\u2026';s.textContent='';
       fetch('/api/connexion',{method:'POST',
         headers:{'Content-Type':'application/json'},
         body:JSON.stringify({email:v})})
       .then(function(r){ if(!r.ok) throw 0;
         f.style.display='none';s.style.color='#0F6A0E';
         s.textContent='C\\u2019est parti. Si cette adresse correspond à un dossier, '
           +'vous recevez un lien dans quelques instants. Pensez aux indésirables.';})
       .catch(function(){b.disabled=false;b.textContent='Réessayer';
         s.style.color='#D33A1E';
         s.textContent='L\\u2019envoi n\\u2019a pas abouti. Réessayez dans un instant.';});
     });
   })();
   </script>`, 410);

/** Lit le cookie de session et dit si elle est encore valable. */
async function sessionValable(request, DB) {
  const m = (request.headers.get('cookie') || '')
    .match(/(?:^|;\s*)ob_session=([0-9a-f]{64})(?:;|$)/);
  if (!m) return false;
  const s = await DB.prepare('SELECT jeton FROM sessions WHERE jeton = ? AND expire_le > ?')
    .bind(m[1], new Date().toISOString()).first();
  return !!s;
}

function cookieSession(jeton) {
  return [
    `ob_session=${jeton}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    // Lax et non Strict : le clic vient d'un client de messagerie, donc d'une
    // navigation externe. Strict empecherait le cookie d'etre envoye.
    'SameSite=Lax',
    `Max-Age=${DUREE_SESSION_JOURS * 86400}`,
  ].join('; ');
}

export async function onRequestGet({ request, env }) {
  const jeton = new URL(request.url).searchParams.get('j') || '';
  if (!env.DB) return indisponible();
  const DB = env.DB;
  const maintenant = new Date().toISOString();

  // Le jeton passe AVANT le cookie, volontairement : quelqu'un qui arrive avec
  // un lien valable veut ouvrir le dossier de ce lien, pas celui qui traine dans
  // son navigateur. Sans cet ordre, deux adresses testees sur le meme appareil
  // ouvriraient toujours le premier dossier.
  // Forme attendue : 64 caracteres hexadecimaux. Le reste est ecarte sans
  // toucher a la base.
  const forme = /^[0-9a-f]{64}$/.test(jeton);

  try {
    const l = forme ? await DB.prepare(
      'SELECT jeton, dossier_id, expire_le, utilise_le FROM jetons WHERE jeton = ?'
    ).bind(jeton).first() : null;

    // Seule l'heure compte. `utilise_le` est une trace, pas un verrou.
    if (!l || l.expire_le <= maintenant) {
      // Filet : deja connecte. Le lien peut bien etre perime, la personne est
      // chez elle — on ne la met pas dehors parce qu'elle a clique deux fois.
      if (await sessionValable(request, DB)) {
        return new Response(null, {
          status: 303,
          headers: { Location: '/espace/', 'Cache-Control': 'no-store' },
        });
      }
      return lienPerime();
    }

    if (!l.utilise_le) {
      await DB.prepare(
        'UPDATE jetons SET utilise_le = ? WHERE jeton = ? AND utilise_le IS NULL'
      ).bind(maintenant, jeton).run();
    }

    const session = jetonAleatoire();
    const expire = new Date(Date.now() + DUREE_SESSION_JOURS * 864e5).toISOString();
    await DB.prepare(
      'INSERT INTO sessions (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(session, l.dossier_id, expire, maintenant).run();

    await DB.prepare(
      'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(l.dossier_id, 'connexion', l.utilise_le ? 'lien rouvert' : null, maintenant).run();

    return new Response(null, {
      status: 303,
      headers: {
        Location: '/espace/',
        'Set-Cookie': cookieSession(session),
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return indisponible();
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
  <div style="font-size:22px;font-weight:700;color:#0E0E10;letter-spacing:-.025em;line-height:1.25;">Votre nouveau lien${prenom ? ', ' + echappe(prenom) : ''}</div>
  <p style="margin:14px 0 0;font-size:15px;line-height:1.6;color:#2C2C30;">
    Voici un nouveau lien vers votre espace. Il est valable une heure, et vous pouvez
    l'ouvrir autant de fois que nécessaire pendant ce délai. Votre dossier est intact.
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
    Vous n'avez rien demandé ? Ignorez ce message : personne n'a accès à votre espace sans ce lien.
  </p>
</td></tr>
</table>
<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#9AA0A8;">
  OCHRE INVEST II LTD — 11 Rhondda Grove, London E3 5AP, Royaume-Uni
</p>
</td></tr></table></body></html>`;
}

/**
 * POST /api/connexion — renvoie un lien a une adresse qui a deja un dossier.
 *
 * La reponse est la meme dans tous les cas : adresse inconnue, cadence depassee
 * ou envoi reussi. Repondre differemment transformerait cette route en annuaire
 * de nos clients.
 */
export async function onRequestPost({ request, env, waitUntil }) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) {
    return json({ ok: false, erreur: 'format' }, 415);
  }
  if (!env.DB) return json({ ok: false, erreur: 'base_absente' }, 503);

  let d;
  try {
    const brut = await request.text();
    if (brut.length > 2048) return json({ ok: false, erreur: 'trop_long' }, 413);
    d = JSON.parse(brut);
  } catch {
    return json({ ok: false, erreur: 'json' }, 400);
  }

  const email = String(d && d.email || '').trim().toLowerCase();
  if (!emailValide(email)) return json({ ok: false, erreur: 'email' }, 400);

  const DB = env.DB;
  const maintenant = new Date().toISOString();

  try {
    const ilYaUneHeure = new Date(Date.now() - 3600e3).toISOString();
    const compte = await DB.prepare(
      'SELECT COUNT(*) AS n FROM envois WHERE email = ? AND cree_le > ?'
    ).bind(email, ilYaUneHeure).first();
    if (compte && compte.n >= MAX_ENVOIS_PAR_HEURE) return json({ ok: true });

    const dos = await DB.prepare('SELECT id, prenom FROM dossiers WHERE email = ?')
      .bind(email).first();
    if (!dos) return json({ ok: true });

    const jeton = jetonAleatoire();
    const expire = new Date(Date.now() + VALIDITE_JETON_MIN * 60e3).toISOString();
    await DB.prepare(
      'INSERT INTO jetons (jeton, dossier_id, expire_le, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(jeton, dos.id, expire, maintenant).run();

    await DB.prepare('INSERT INTO envois (email, cree_le) VALUES (?, ?)')
      .bind(email, maintenant).run();
    await DB.prepare(
      'INSERT INTO evenements (dossier_id, genre, detail, cree_le) VALUES (?, ?, ?, ?)'
    ).bind(dos.id, 'lien_renvoye', 'depuis la page de lien expire', maintenant).run();

    const lien = `${new URL(request.url).origin}/api/connexion?j=${jeton}`;

    // waitUntil : une promesse laissee en suspens est annulee des que le Worker
    // repond. L'envoi ne partirait donc presque jamais.
    if (env.RESEND_API_KEY) {
      waitUntil(fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: EXPEDITEUR,
          to: [email],
          reply_to: 'contact@ouvrebox.com',
          subject: 'Votre nouveau lien OuvreBox',
          html: courrielLien(dos.prenom, lien),
        }),
      }).catch(() => {}));
    }

    return json({ ok: true });
  } catch {
    return json({ ok: false, erreur: 'base' }, 500);
  }
}

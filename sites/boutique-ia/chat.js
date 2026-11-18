/**
 * Widget de discussion — pages publiques d'OuvreBox.
 *
 * Pour un visiteur qui a une question AVANT d'ouvrir un dossier. Sans compte,
 * sans e-mail obligatoire : lui demander de s'inscrire pour poser sa question,
 * c'est le perdre.
 *
 * Trois partis pris :
 *
 * 1. **Shadow DOM.** Le widget vit sur une douzaine de pages aux styles
 *    differents ; en portee ouverte, la moindre regle « button{} » d'une page
 *    le defigurerait. Rien n'entre, rien ne sort.
 *
 * 2. **Aucun appel reseau pour un visiteur qui n'a jamais ecrit.** Le cookie de
 *    discussion est HttpOnly, donc illisible ici : on pose en plus un marqueur
 *    localStorage au premier message. Sans ce marqueur, le widget ne contacte
 *    l'API que si la personne ouvre le panneau.
 *
 * 3. **Le fil n'est interroge que panneau ouvert et onglet visible.** Un onglet
 *    oublie ne doit rien coûter.
 */
(function () {
  'use strict';
  if (window.__obChat) return;          // deux inclusions valent une
  window.__obChat = true;

  var MARQUEUR = 'ob_chat_actif';
  var ETAT_OUVERT = 'ob_chat_ouvert';
  var POLL = 5000;

  // localStorage peut lever (navigation privee, cookies bloques) : le widget
  // doit fonctionner sans, juste un peu moins bien.
  function lire(c) { try { return localStorage.getItem(c); } catch (e) { return null; } }
  function ecrire(c, v) { try { localStorage.setItem(c, v); } catch (e) {} }

  var CSS = ''
    + ':host{all:initial}'
    + '*{box-sizing:border-box;margin:0;padding:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif}'
    + '.bulle{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;'
    + 'background:#1A8917;border:0;cursor:pointer;box-shadow:0 6px 20px rgba(14,14,16,.22);'
    + 'display:grid;place-items:center;z-index:2147483000;transition:transform .15s}'
    + '.bulle:hover{transform:scale(1.06)}'
    + '.bulle svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:2;'
    + 'stroke-linecap:round;stroke-linejoin:round}'
    + '.pastille{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;border-radius:10px;'
    + 'background:#D33A1E;color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;'
    + 'padding:0 5px;border:2px solid #fff}'
    + '.panneau{position:fixed;right:20px;bottom:88px;width:360px;max-height:min(540px,calc(100vh - 120px));'
    + 'background:#fff;border:1px solid #E6E6E1;border-radius:16px;z-index:2147483000;'
    + 'box-shadow:0 18px 50px rgba(14,14,16,.18);display:flex;flex-direction:column;overflow:hidden}'
    + '.tete{padding:15px 16px;border-bottom:1px solid #E6E6E1;display:flex;align-items:center;gap:10px}'
    + '.pt{flex:1;font-size:15px;font-weight:700;color:#0E0E10;letter-spacing:-.01em}'
    + '.ps{display:block;margin-top:2px;font-size:12.5px;font-weight:400;color:#5F6770}'
    + '.x{background:none;border:0;cursor:pointer;font-size:22px;line-height:1;color:#9AA0A8;padding:2px 4px}'
    + '.x:hover{color:#0E0E10}'
    + '.fil{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:9px;min-height:120px}'
    + '.m{max-width:85%;padding:9px 12px;border-radius:13px;font-size:14px;line-height:1.5;'
    + 'white-space:pre-wrap;overflow-wrap:anywhere}'
    + '.m.visiteur{align-self:flex-end;background:#1A8917;color:#fff;border-bottom-right-radius:4px}'
    + '.m.equipe{align-self:flex-start;background:#F7F5F0;color:#0E0E10;border:1px solid #E6E6E1;'
    + 'border-bottom-left-radius:4px}'
    + '.h{display:block;margin-top:4px;font-size:10.5px;opacity:.65}'
    + '.vide{font-size:13.5px;color:#5F6770;line-height:1.55}'
    + '.bas{border-top:1px solid #E6E6E1;padding:11px 12px;display:grid;gap:8px}'
    + '.courriel{font:inherit;font-size:16px;border:1px solid #D2D2CC;border-radius:9px;padding:9px 11px;width:100%}'
    + '.ligne{display:flex;gap:8px;align-items:flex-end}'
    + 'textarea{flex:1;font:inherit;font-size:16px;border:1px solid #D2D2CC;border-radius:9px;'
    + 'padding:9px 11px;resize:none;max-height:110px;line-height:1.45;color:#0E0E10}'
    + 'textarea:focus,.courriel:focus{outline:none;border-color:#1A8917;box-shadow:0 0 0 3px rgba(26,137,23,.14)}'
    + '.env{background:#1A8917;border:0;border-radius:9px;color:#fff;font:inherit;font-size:14px;'
    + 'font-weight:600;padding:10px 15px;cursor:pointer}'
    + '.env:disabled{background:#C9CDD1;cursor:not-allowed}'
    + '.note{font-size:12px;color:#5F6770;line-height:1.45}'
    + '.note.bad{color:#D33A1E}'
    + '@media(max-width:520px){'
    + '.panneau{right:0;left:0;bottom:0;width:auto;border-radius:16px 16px 0 0;'
    + 'max-height:calc(100vh - 20px);height:min(560px,calc(100vh - 20px))}'
    + '.bulle{right:16px;bottom:16px}}';

  var hote = document.createElement('div');
  hote.setAttribute('data-ouvrebox-chat', '');
  var racine = hote.attachShadow({ mode: 'closed' });
  var style = document.createElement('style');
  style.textContent = CSS;
  racine.appendChild(style);

  // --- bulle ---------------------------------------------------------------
  var bulle = document.createElement('button');
  bulle.className = 'bulle';
  bulle.type = 'button';
  bulle.setAttribute('aria-label', 'Ouvrir la discussion');
  bulle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">'
    + '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.6-.7L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>'
    + '</svg>';
  racine.appendChild(bulle);

  var pastille = null;
  function marquer(n) {
    if (pastille) { pastille.remove(); pastille = null; }
    if (!n) return;
    pastille = document.createElement('span');
    pastille.className = 'pastille';
    pastille.textContent = n > 9 ? '9+' : String(n);
    bulle.appendChild(pastille);
  }

  // --- panneau -------------------------------------------------------------
  var panneau = null, fil = null, champ = null, bouton = null, note = null, courriel = null;
  var ouvert = false, tempo = null, ids = [], aEcrit = !!lire(MARQUEUR);

  function dire(texte, mauvais) {
    if (!note) return;
    note.textContent = texte || '';
    note.className = 'note' + (mauvais ? ' bad' : '');
  }

  function heure(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function construire() {
    panneau = document.createElement('div');
    panneau.className = 'panneau';
    panneau.setAttribute('role', 'dialog');
    panneau.setAttribute('aria-label', 'Discussion avec OuvreBox');

    var tete = document.createElement('div');
    tete.className = 'tete';
    var t = document.createElement('div');
    t.className = 'pt';
    t.textContent = 'OuvreBox';
    var s = document.createElement('span');
    s.className = 'ps';
    s.textContent = 'On vous répond par écrit, aux heures ouvrées.';
    t.appendChild(s);
    var x = document.createElement('button');
    x.className = 'x'; x.type = 'button';
    x.setAttribute('aria-label', 'Fermer la discussion');
    x.textContent = '×';
    x.addEventListener('click', function () { basculer(false); });
    tete.appendChild(t); tete.appendChild(x);

    fil = document.createElement('div');
    fil.className = 'fil';

    var bas = document.createElement('div');
    bas.className = 'bas';

    courriel = document.createElement('input');
    courriel.className = 'courriel';
    courriel.type = 'email';
    courriel.inputMode = 'email';
    courriel.autocomplete = 'email';
    courriel.placeholder = 'Votre e-mail (pour la réponse)';
    courriel.setAttribute('aria-label', 'Votre adresse e-mail, facultative');

    var ligne = document.createElement('div');
    ligne.className = 'ligne';
    champ = document.createElement('textarea');
    champ.rows = 1;
    champ.placeholder = 'Votre question…';
    champ.setAttribute('aria-label', 'Votre message');
    bouton = document.createElement('button');
    bouton.className = 'env'; bouton.type = 'button';
    bouton.textContent = 'Envoyer';
    ligne.appendChild(champ); ligne.appendChild(bouton);

    note = document.createElement('div');
    note.className = 'note';

    bas.appendChild(courriel); bas.appendChild(ligne); bas.appendChild(note);
    panneau.appendChild(tete); panneau.appendChild(fil); panneau.appendChild(bas);
    racine.appendChild(panneau);

    champ.addEventListener('input', function () {
      champ.style.height = 'auto';
      champ.style.height = Math.min(champ.scrollHeight, 110) + 'px';
    });
    // Entree envoie, Maj+Entree passe a la ligne — sauf sur telephone, ou la
    // touche sert a aller a la ligne et ou l'on vise le bouton.
    champ.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 520) {
        e.preventDefault();
        envoyer();
      }
    });
    bouton.addEventListener('click', envoyer);
  }

  function peindre(messages) {
    var neufs = messages.filter(function (m) {
      return m.auteur === 'equipe' && ids.indexOf(m.id) < 0;
    }).length;
    ids = messages.map(function (m) { return m.id; });

    fil.textContent = '';
    if (!messages.length) {
      var v = document.createElement('p');
      v.className = 'vide';
      v.textContent = 'Posez votre question ici : création de la société, pièces '
        + 'demandées, délais, ce que vous touchez. On répond par écrit, sans appel.';
      fil.appendChild(v);
    } else {
      messages.forEach(function (m) {
        var d = document.createElement('div');
        d.className = 'm ' + (m.auteur === 'equipe' ? 'equipe' : 'visiteur');
        d.textContent = m.corps;          // jamais innerHTML : texte d'origine externe
        var h = document.createElement('span');
        h.className = 'h';
        h.textContent = heure(m.cree_le);
        d.appendChild(h);
        fil.appendChild(d);
      });
    }
    fil.scrollTop = fil.scrollHeight;
    if (courriel && !courriel.value && window.__obChatEmail) courriel.value = window.__obChatEmail;
    return neufs;
  }

  function relire(silencieux) {
    return fetch('/api/chat', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (j.email) window.__obChatEmail = j.email;
        if (ouvert) {
          peindre(j.messages || []);
          marquer(0);
        } else {
          // Panneau ferme : on ne compte que ce que l'equipe a dit depuis la
          // derniere lecture, pour la pastille.
          var eq = (j.messages || []).filter(function (m) { return m.auteur === 'equipe'; });
          var nouveaux = eq.filter(function (m) { return ids.indexOf(m.id) < 0; }).length;
          if (nouveaux) marquer(nouveaux);
          ids = (j.messages || []).map(function (m) { return m.id; });
        }
      })
      .catch(function () { if (!silencieux) dire('Connexion interrompue.', true); });
  }

  function programmer() {
    clearTimeout(tempo);
    if (!ouvert || document.hidden) return;
    tempo = setTimeout(function () { relire(true).then(programmer); }, POLL);
  }

  function envoyer() {
    var texte = (champ.value || '').trim();
    if (texte.length < 2) { dire('Écrivez votre question.', true); return; }
    bouton.disabled = true;
    dire('');

    var charge = { corps: texte, page: location.pathname };
    var mail = (courriel.value || '').trim();
    if (mail) charge.email = mail;
    try {
      charge.utm = ['utm_source', 'utm_medium', 'utm_campaign', 'fbclid'].reduce(function (a, k) {
        var v = new URLSearchParams(location.search).get(k);
        if (v) a[k] = v;
        return a;
      }, {});
    } catch (e) {}

    fetch('/api/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(charge)
    }).then(function (r) {
      if (r.status === 429) throw new Error('Trop de messages d’affilée. Réessayez dans un moment.');
      if (!r.ok) throw new Error('Votre message n’est pas parti. Réessayez.');
      return r.json();
    }).then(function (j) {
      if (!j || !j.ok) throw new Error('Votre message n’est pas parti. Réessayez.');
      champ.value = '';
      champ.style.height = 'auto';
      aEcrit = true;
      ecrire(MARQUEUR, '1');
      dire('Message envoyé. Nous répondons par écrit.');
      return relire(true);
    }).catch(function (e) {
      dire(e.message || 'Votre message n’est pas parti. Réessayez.', true);
    }).then(function () {
      bouton.disabled = false;
      programmer();
    });
  }

  function basculer(vers) {
    ouvert = (vers === undefined) ? !ouvert : vers;
    if (ouvert) {
      if (!panneau) construire();
      panneau.style.display = 'flex';
      bulle.setAttribute('aria-label', 'Fermer la discussion');
      marquer(0);
      ecrire(ETAT_OUVERT, '1');
      relire(true).then(programmer);
      setTimeout(function () { try { champ.focus(); } catch (e) {} }, 60);
    } else {
      if (panneau) panneau.style.display = 'none';
      bulle.setAttribute('aria-label', 'Ouvrir la discussion');
      ecrire(ETAT_OUVERT, '');
      clearTimeout(tempo);
    }
  }

  bulle.addEventListener('click', function () { basculer(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearTimeout(tempo); }
    else if (ouvert) { relire(true).then(programmer); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ouvert) basculer(false);
  });

  (document.body || document.documentElement).appendChild(hote);

  // Une seule lecture au chargement, et uniquement si cette personne a deja
  // ecrit : sinon le widget ne coûte pas une requete.
  if (aEcrit) relire(true);
  if (lire(ETAT_OUVERT) === '1') basculer(true);
})();

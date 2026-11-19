/**
 * Widget de discussion — pages publiques d'OuvreBox.
 *
 * Pour un visiteur qui a une question AVANT d'ouvrir un dossier. Sans compte,
 * sans e-mail obligatoire : lui demander de s'inscrire pour poser sa question,
 * c'est le perdre.
 *
 * Partis pris :
 *
 * 1. **Shadow DOM ferme.** Le widget vit sur une douzaine de pages aux styles
 *    differents ; en portee ouverte, la moindre regle « button{} » d'une page
 *    le defigurerait. Rien n'entre, rien ne sort.
 *
 * 2. **Appel periodique, pas de connexion permanente.** Un vrai push exigerait
 *    un Durable Object par visiteur, donc un plan payant, pour une conversation
 *    ou l'on echange trois phrases. La cadence s'adapte a la place : 2 s tant
 *    que l'echange est vif, 8 s ensuite, **rien** si le panneau est ferme ou
 *    l'onglet cache.
 *
 * 3. **Aucun appel reseau pour un visiteur qui n'a jamais ecrit.** Le cookie de
 *    discussion est HttpOnly, donc illisible ici : on pose en plus un marqueur
 *    localStorage au premier message. Sans ce marqueur, le widget ne contacte
 *    l'API que si la personne ouvre le panneau.
 */
(function () {
  'use strict';
  if (window.__obChat) return;          // deux inclusions valent une
  window.__obChat = true;

  var MARQUEUR = 'ob_chat_actif';
  var ETAT_OUVERT = 'ob_chat_ouvert';
  var INVITE_VUE = 'ob_chat_invite';
  var POLL_VIF = 2000;                  // echange en cours
  var POLL_CALME = 8000;                // panneau ouvert, mais plus rien depuis 3 min
  var FENETRE_VIVE = 180000;
  var DELAI_INVITE = 25000;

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
    + '.bulle.appel{animation:pouls 2.6s ease-out infinite}'
    + '@keyframes pouls{0%{box-shadow:0 6px 20px rgba(14,14,16,.22),0 0 0 0 rgba(26,137,23,.45)}'
    + '70%{box-shadow:0 6px 20px rgba(14,14,16,.22),0 0 0 16px rgba(26,137,23,0)}'
    + '100%{box-shadow:0 6px 20px rgba(14,14,16,.22),0 0 0 0 rgba(26,137,23,0)}}'
    + '@media(prefers-reduced-motion:reduce){.bulle.appel{animation:none}}'
    + '.bulle svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:2;'
    + 'stroke-linecap:round;stroke-linejoin:round}'
    + '.pastille{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;border-radius:10px;'
    + 'background:#D33A1E;color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;'
    + 'padding:0 5px;border:2px solid #fff}'

    // Invitation : une bulle de texte au-dessus du bouton, jamais un panneau
    // qui s'ouvre tout seul par-dessus la page.
    + '.invite{position:fixed;right:20px;bottom:88px;max-width:290px;background:#fff;'
    + 'border:1px solid #E6E6E1;border-radius:14px;padding:13px 15px;z-index:2147483000;'
    + 'box-shadow:0 12px 34px rgba(14,14,16,.16);cursor:pointer;text-align:left;'
    + 'animation:entre .22s ease-out}'
    + '@keyframes entre{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    + '.invite p{font-size:14px;line-height:1.5;color:#0E0E10}'
    + '.invite .ix{position:absolute;top:4px;right:6px;background:none;border:0;cursor:pointer;'
    + 'font-size:17px;line-height:1;color:#9AA0A8;padding:4px 6px}'
    + '.invite .ix:hover{color:#0E0E10}'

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
    + '.vu{align-self:flex-end;font-size:10.5px;color:#5F6770;margin-top:-5px}'
    + '.vide{font-size:13.5px;color:#5F6770;line-height:1.55}'

    // « écrit… » : trois points qui respirent, a la place du message a venir.
    + '.frappe{align-self:flex-start;display:flex;gap:4px;align-items:center;'
    + 'background:#F7F5F0;border:1px solid #E6E6E1;border-radius:13px;'
    + 'border-bottom-left-radius:4px;padding:11px 13px}'
    + '.frappe i{width:6px;height:6px;border-radius:50%;background:#9AA0A8;display:block;'
    + 'animation:saute 1.3s infinite ease-in-out}'
    + '.frappe i:nth-child(2){animation-delay:.18s}.frappe i:nth-child(3){animation-delay:.36s}'
    + '@keyframes saute{0%,70%,100%{transform:translateY(0);opacity:.45}35%{transform:translateY(-4px);opacity:1}}'
    + '@media(prefers-reduced-motion:reduce){.frappe i{animation:none}}'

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
    + '.bulle{right:16px;bottom:16px}.invite{right:16px;left:16px;max-width:none;bottom:84px}}';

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

  // --- etat ----------------------------------------------------------------
  var panneau = null, fil = null, champ = null, bouton = null, note = null, courriel = null;
  var ouvert = false, tempo = null, ids = [], invite = null;
  var aEcrit = !!lire(MARQUEUR);
  var derniereActivite = 0;
  var dernierVu = null;

  function dire(texte, mauvais) {
    if (!note) return;
    note.textContent = texte || '';
    note.className = 'note' + (mauvais ? ' bad' : '');
  }

  function heure(iso) {
    try {
      return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  // --- invitation ----------------------------------------------------------
  // Une phrase qui parle de la page en cours. Une invitation generique sur un
  // article de blog ne dit rien a personne.
  function phraseInvite() {
    var p = location.pathname;
    if (p.indexOf('/inscription') === 0) {
      return 'Une question avant de remplir ? Écrivez-nous, on répond ici même.';
    }
    if (p.indexOf('/blog') === 0) {
      return 'Une question sur la création d’une société au Royaume-Uni ?';
    }
    if (p.indexOf('/contact') === 0 || p.indexOf('/about') === 0) {
      return 'Plus rapide qu’un e-mail : posez votre question ici.';
    }
    return 'Une question avant de vous lancer ? On vous répond par écrit, sans appel.';
  }

  function fermerInvite() {
    if (!invite) return;
    invite.remove();
    invite = null;
  }

  function montrerInvite() {
    if (ouvert || invite) return;
    invite = document.createElement('div');
    invite.className = 'invite';
    invite.setAttribute('role', 'button');
    invite.setAttribute('tabindex', '0');
    var p = document.createElement('p');
    p.textContent = phraseInvite();
    var x = document.createElement('button');
    x.className = 'ix'; x.type = 'button';
    x.setAttribute('aria-label', 'Masquer cette invitation');
    x.textContent = '×';
    x.addEventListener('click', function (e) { e.stopPropagation(); fermerInvite(); });
    invite.appendChild(p); invite.appendChild(x);
    invite.addEventListener('click', function () { fermerInvite(); basculer(true); });
    invite.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fermerInvite(); basculer(true); }
    });
    racine.appendChild(invite);
    // Elle s'efface d'elle-meme : une invitation qui s'installe devient une gene.
    setTimeout(fermerInvite, 18000);
  }

  // --- panneau -------------------------------------------------------------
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

  function peindre(messages, vuLe, ecrit) {
    var neufs = messages.filter(function (m) {
      return m.auteur === 'equipe' && ids.indexOf(m.id) < 0;
    }).length;
    if (neufs) derniereActivite = Date.now();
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

      // « Vu » seulement si le dernier message du fil est celui du visiteur :
      // une fois que l'equipe a repondu, la reponse prouve la lecture et le
      // « Vu » n'ajoute rien qu'une ligne de bruit.
      var dernier = messages[messages.length - 1];
      var dernierMien = (dernier && dernier.auteur === 'visiteur') ? dernier : null;
      if (dernierMien && vuLe && Date.parse(vuLe) >= Date.parse(dernierMien.cree_le)) {
        var vu = document.createElement('div');
        vu.className = 'vu';
        vu.textContent = 'Vu';
        fil.appendChild(vu);
      }
    }

    if (ecrit) {
      var f = document.createElement('div');
      f.className = 'frappe';
      f.setAttribute('aria-label', 'Notre équipe est en train d’écrire');
      f.innerHTML = '<i></i><i></i><i></i>';
      fil.appendChild(f);
      derniereActivite = Date.now();     // quelqu'un ecrit : on reste vif
    }

    fil.scrollTop = fil.scrollHeight;
    if (courriel && !courriel.value && window.__obChatEmail) courriel.value = window.__obChatEmail;
    return neufs;
  }

  function relire(silencieux) {
    var debut = Date.now();
    return fetch('/api/chat', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (j.email) window.__obChatEmail = j.email;
        dernierVu = j.vuLe || dernierVu;
        if (ouvert) {
          peindre(j.messages || [], j.vuLe, j.ecrit);
          marquer(0);
        } else {
          // Panneau ferme : on ne compte que ce que l'equipe a dit depuis la
          // derniere lecture, pour la pastille.
          var eq = (j.messages || []).filter(function (m) { return m.auteur === 'equipe'; });
          var nouveaux = eq.filter(function (m) { return ids.indexOf(m.id) < 0; }).length;
          if (nouveaux) { marquer(nouveaux); derniereActivite = Date.now(); }
          ids = (j.messages || []).map(function (m) { return m.id; });
        }
      })
      .catch(function () { if (!silencieux) dire('Connexion interrompue.', true); })
      .then(function () { return Date.now() - debut; });
  }

  /**
   * L'attente part de la FIN de la requete. Sans retrancher sa duree, une
   * reponse a 1,3 s transforme une cadence voulue de 2 s en 3,3 s reelles —
   * mesure en production avant correction. On garde un plancher pour ne jamais
   * enchainer les appels si le reseau devient tres lent.
   */
  function programmer(duree) {
    clearTimeout(tempo);
    if (!ouvert || document.hidden) return;
    var cible = (Date.now() - derniereActivite < FENETRE_VIVE) ? POLL_VIF : POLL_CALME;
    var delai = Math.max(500, cible - (duree || 0));
    tempo = setTimeout(function () { relire(true).then(programmer); }, delai);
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
      bulle.classList.remove('appel');
      derniereActivite = Date.now();
      dire('');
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
    fermerInvite();
    if (ouvert) {
      if (!panneau) construire();
      panneau.style.display = 'flex';
      bulle.classList.remove('appel');
      bulle.setAttribute('aria-label', 'Fermer la discussion');
      marquer(0);
      ecrire(ETAT_OUVERT, '1');
      derniereActivite = Date.now();     // on vient d'ouvrir : on reste vif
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
    if (e.key === 'Escape') { if (invite) fermerInvite(); else if (ouvert) basculer(false); }
  });

  (document.body || document.documentElement).appendChild(hote);

  // Une seule lecture au chargement, et uniquement si cette personne a deja
  // ecrit : sinon le widget ne coûte pas une requete.
  if (aEcrit) relire(true);
  if (lire(ETAT_OUVERT) === '1') basculer(true);

  // Appel du regard et invitation : seulement pour qui n'a jamais ecrit, et
  // une seule fois dans la vie du navigateur.
  if (!aEcrit && !ouvert) {
    bulle.classList.add('appel');
    if (!lire(INVITE_VUE)) {
      setTimeout(function () {
        if (ouvert || aEcrit) return;
        ecrire(INVITE_VUE, '1');
        montrerInvite();
      }, DELAI_INVITE);
    }
  }
})();

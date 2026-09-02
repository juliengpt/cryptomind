// Quick lead capture: sticky CTA + exit-intent modal
// Self-contained. Drop-in via <script src="quick-lead.js"></script>
// Reads window.QUICK_LEAD_CONFIG = { webhook, brand, accent, source, gaEvent } if set.
//
// Behavior:
//  - Floating CTA bottom-right (desktop) / sticky bottom bar (mobile) — appears after 600px scroll, hidden inside #inscription
//  - Exit-intent on desktop: cursor leaves top edge → modal "Avant de partir..."
//  - Mobile fallback: same modal triggered after 35s idle without scroll
//  - Modal asks: prénom, email, téléphone, accept CGU
//  - Submits to same Google Sheet webhook with source = "<hostname>_quick_lead" or "_exit_intent"
//  - Fires gtag('event', 'generate_lead_quick' | '_exit_intent') for FB Pixel-equivalent retargeting
//  - Shown max once per session

(function () {
  if (window.__QUICK_LEAD_LOADED) return;
  window.__QUICK_LEAD_LOADED = true;

  const CFG = Object.assign({
    webhook: 'https://script.google.com/macros/s/AKfycbxFSjheiMjGA9tYY5vA9M7j8r-yhb1BYl42BI4Epqk3v4cE_8ud-J8BENVl2DWiwN95Ug/exec',
    brand: document.title.split('—')[0].trim() || 'Notre équipe',
    accent: '#9C88FF',
    accentText: '#0A0612',
    bg: '#120A1F',
    fg: '#FAFAFA',
    fgMuted: '#A8A4B8',
    line: 'rgba(255,255,255,0.14)',
    field: 'rgba(255,255,255,0.04)',
  }, window.QUICK_LEAD_CONFIG || {});

  // ===== Styles =====
  const css = `
    .ql-cta-float{
      position:fixed;bottom:24px;right:24px;z-index:90;
      display:none;align-items:center;gap:8px;
      padding:14px 22px 14px 18px;border-radius:999px;
      background:${CFG.accent};color:${CFG.accentText};
      font:600 14.5px 'Inter',system-ui,sans-serif;letter-spacing:-.005em;
      box-shadow:0 0 0 1px rgba(255,255,255,0.1) inset, 0 20px 50px -10px rgba(0,0,0,0.5), 0 0 60px -10px ${CFG.accent}aa;
      cursor:pointer;border:none;
      transition:transform .35s cubic-bezier(0.16,1,0.3,1), box-shadow .35s;
      animation:qlSlideUp .5s cubic-bezier(0.16,1,0.3,1) both;
    }
    .ql-cta-float:hover{transform:translateY(-2px);box-shadow:0 0 0 1px rgba(255,255,255,0.18) inset, 0 28px 70px -12px rgba(0,0,0,0.55), 0 0 90px -10px ${CFG.accent}cc}
    .ql-cta-float.show{display:inline-flex}
    .ql-cta-float .arr{font-size:18px;line-height:1;margin-left:4px;transition:transform .25s}
    .ql-cta-float:hover .arr{transform:translateX(3px)}
    .ql-cta-float .pulse{
      position:absolute;top:8px;right:8px;width:8px;height:8px;border-radius:50%;
      background:#34D399;box-shadow:0 0 0 0 rgba(52,211,153,.7);
      animation:qlPulse 2s infinite;
    }
    @keyframes qlPulse{0%{box-shadow:0 0 0 0 rgba(52,211,153,.7)}70%{box-shadow:0 0 0 10px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}
    @keyframes qlSlideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}

    .ql-modal{
      position:fixed;inset:0;background:rgba(10,6,18,.78);backdrop-filter:blur(10px);
      display:none;align-items:center;justify-content:center;z-index:300;padding:20px;
      animation:qlFade .35s cubic-bezier(0.16,1,0.3,1);
    }
    .ql-modal.active{display:flex}
    @keyframes qlFade{from{opacity:0}to{opacity:1}}
    .ql-card{
      background:${CFG.bg};border:1px solid ${CFG.line};border-radius:22px;
      width:100%;max-width:460px;padding:38px 32px 32px;color:${CFG.fg};
      box-shadow:0 50px 120px -30px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.05) inset;
      animation:qlPop .45s cubic-bezier(0.16,1,0.3,1);position:relative;
    }
    @keyframes qlPop{from{transform:scale(.92);opacity:0}to{transform:scale(1);opacity:1}}
    .ql-close{
      position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:50%;
      background:rgba(255,255,255,.06);border:1px solid ${CFG.line};color:${CFG.fgMuted};
      display:grid;place-items:center;cursor:pointer;font-size:16px;line-height:1;
      transition:background .2s,color .2s;
    }
    .ql-close:hover{background:rgba(255,255,255,.12);color:${CFG.fg}}
    .ql-eyebrow{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:${CFG.accent};font-weight:600;margin-bottom:12px;display:inline-block}
    .ql-card h3{font:600 26px/1.15 'Inter',system-ui,sans-serif;letter-spacing:-.02em;color:${CFG.fg};margin-bottom:8px}
    .ql-card .ql-sub{font:400 14px/1.55 'Inter',system-ui,sans-serif;color:${CFG.fgMuted};margin-bottom:24px}
    .ql-field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
    .ql-field label{font:600 11px/1 'Inter',system-ui,sans-serif;color:${CFG.fgMuted};letter-spacing:.06em;text-transform:uppercase}
    .ql-field input{
      background:${CFG.field};border:1px solid ${CFG.line};
      padding:13px 14px;border-radius:10px;
      font:400 14px/1.4 'Inter',system-ui,sans-serif;color:${CFG.fg};
      transition:border-color .2s,background .2s;
    }
    .ql-field input::placeholder{color:${CFG.fgMuted}}
    .ql-field input:focus{outline:none;border-color:${CFG.accent};background:rgba(255,255,255,.06)}
    .ql-check{display:flex;gap:9px;align-items:flex-start;font:400 12px/1.5 'Inter',system-ui,sans-serif;color:${CFG.fgMuted};margin:6px 0 16px}
    .ql-check input{margin-top:3px;accent-color:${CFG.accent}}
    .ql-submit{
      display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;
      padding:14px 22px;border-radius:999px;cursor:pointer;border:none;
      background:${CFG.accent};color:${CFG.accentText};
      font:600 14px 'Inter',system-ui,sans-serif;letter-spacing:-.005em;
      transition:transform .25s,box-shadow .25s;
    }
    .ql-submit:hover{transform:translateY(-1px);box-shadow:0 14px 32px -8px ${CFG.accent}99}
    .ql-submit:disabled{opacity:.6;cursor:not-allowed}
    .ql-success{text-align:center;padding:12px 0}
    .ql-success .ic{width:60px;height:60px;border-radius:50%;background:rgba(52,211,153,.16);color:#34D399;display:grid;place-items:center;margin:0 auto 18px;border:1px solid rgba(52,211,153,.4)}
    .ql-card .ql-err{color:#F87171;font-size:12.5px;margin-top:4px}

    @media (max-width: 700px){
      .ql-cta-float{
        left:16px;right:16px;bottom:14px;justify-content:center;
        padding:15px 18px;border-radius:14px;font-size:14px;
      }
    }
  `;
  const style = document.createElement('style');
  style.id = 'ql-style';
  style.textContent = css;
  document.head.appendChild(style);

  // ===== Build CTA button =====
  const btn = document.createElement('button');
  btn.className = 'ql-cta-float';
  btn.type = 'button';
  btn.innerHTML = `<span class="pulse"></span>Activer mon agent en 1 min<span class="arr">→</span>`;
  document.body.appendChild(btn);

  // ===== Build modal =====
  const modal = document.createElement('div');
  modal.className = 'ql-modal';
  modal.innerHTML = `
    <div class="ql-card" role="dialog" aria-modal="true" aria-labelledby="ql-title">
      <button class="ql-close" aria-label="Fermer" type="button">×</button>
      <div class="ql-form-wrap">
        <span class="ql-eyebrow" data-eb>Réservez votre place</span>
        <h3 id="ql-title" data-title>Avant de partir.</h3>
        <p class="ql-sub" data-sub>Laissez-nous vos coordonnées, un conseiller vous rappelle sous 24 h. Sans engagement.</p>
        <form id="ql-form" novalidate>
          <div class="ql-field"><label for="ql-firstName">Prénom</label><input type="text" id="ql-firstName" name="firstName" placeholder="Thomas" required/></div>
          <div class="ql-field"><label for="ql-email">E-mail</label><input type="email" id="ql-email" name="email" placeholder="thomas@exemple.fr" required/></div>
          <div class="ql-field"><label for="ql-phone">Téléphone</label><input type="tel" id="ql-phone" name="phone" placeholder="6 12 34 56 78" required/></div>
          <label class="ql-check"><input type="checkbox" id="ql-terms" required/>J'accepte que Webpilot Limited collecte mes coordonnées pour être recontacté(e), et qu'elles soient transmises à un partenaire courtier régulé situé à Chypre (UE) pouvant me proposer l'ouverture d'un compte de trading. J'ai lu la <a href="privacy.html" style="color:${CFG.accent};text-decoration:underline" target="_blank">politique de confidentialité</a> et je comprends que le trading comporte un risque de perte en capital.</label>
          <button type="submit" class="ql-submit"><span data-btn-text>Activer mon agent IA avec 250&nbsp;€</span> <span class="arr">→</span></button>
        </form>
      </div>
      <div class="ql-success" style="display:none">
        <div class="ic">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 13l4 4L19 7"/></svg>
        </div>
        <h3>Demande reçue.</h3>
        <p class="ql-sub">Un conseiller vous recontacte sous 24 heures. Merci pour votre confiance.</p>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const card = modal.querySelector('.ql-card');
  const closeBtn = modal.querySelector('.ql-close');
  const form = modal.querySelector('#ql-form');
  const formWrap = modal.querySelector('.ql-form-wrap');
  const successWrap = modal.querySelector('.ql-success');
  const eyebrow = modal.querySelector('[data-eb]');
  const title = modal.querySelector('[data-title]');
  const sub = modal.querySelector('[data-sub]');

  function openModal(variant) {
    // session-flag blocks only the AUTO exit-intent firings, NOT the manual CTA click
    if (variant === 'exit' && sessionStorage.getItem('ql_shown')) return;
    if (variant === 'exit') sessionStorage.setItem('ql_shown', '1');
    if (variant === 'exit') {
      eyebrow.textContent = 'Avant de partir';
      title.textContent = 'Un dernier point ?';
      sub.textContent = 'Un conseiller va vous appeler sous 24 h pour finaliser votre inscription. Sans engagement, sans carte bancaire.';
    } else {
      eyebrow.textContent = 'Activation rapide';
      title.textContent = `Activer mon agent IA`;
      sub.textContent = 'Un conseiller va vous appeler sous 24 h pour finaliser votre inscription.';
    }
    // Always reset to form view (in case user already submitted earlier and re-opens)
    formWrap.style.display = '';
    successWrap.style.display = 'none';
    modal.classList.add('active');
    modal.dataset.variant = variant;
    setTimeout(() => modal.querySelector('#ql-firstName')?.focus(), 100);
  }

  function closeModal() {
    modal.classList.remove('active');
  }

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('active')) closeModal(); });

  btn.addEventListener('click', () => openModal('cta'));

  // ===== Capture user IP =====
  let userIP = '';
  fetch('https://api.ipify.org?format=json').then(r => r.json()).then(d => { userIP = d.ip || ''; }).catch(() => {});

  // ===== Submit =====
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('.ql-submit');
    const btnText = form.querySelector('[data-btn-text]');
    const orig = btnText.textContent;
    submitBtn.disabled = true;
    btnText.textContent = 'Envoi…';

    const data = Object.fromEntries(new FormData(form));
    const variant = modal.dataset.variant || 'cta';
    const sourceTag = window.location.hostname + (variant === 'exit' ? '_exit_intent' : '_quick_lead');

    if (!data.email) { btnText.textContent = 'E-mail requis'; submitBtn.disabled = false; return; }
    if (!document.getElementById('ql-terms').checked) { btnText.textContent = 'Acceptez les CGU'; submitBtn.disabled = false; return; }

    const lead = {
      firstName: data.firstName || '',
      lastName: '',
      email: data.email,
      phone: data.phone || '',
      experience: '',
      date: new Date().toLocaleString('fr-FR'),
      source: sourceTag,
      userip: userIP
    };

    const img = new Image();
    img.src = CFG.webhook + '?' + new URLSearchParams(lead).toString();

    try {
      if (typeof gtag !== 'undefined') {
        gtag('event', variant === 'exit' ? 'generate_lead_exit_intent' : 'generate_lead_quick', {
          currency: 'EUR', value: 0
        });
      }
    } catch (_) {}

    setTimeout(() => {
      formWrap.style.display = 'none';
      successWrap.style.display = 'block';
    }, 350);
  });

  // ===== Show sticky CTA after scroll =====
  let scrolled = false;
  function onScroll() {
    const inscription = document.getElementById('inscription');
    const inscriptionTop = inscription ? inscription.getBoundingClientRect().top : Infinity;
    const inViewport = inscriptionTop < window.innerHeight * 0.8;
    if (window.scrollY > 600 && !inViewport) {
      btn.classList.add('show');
      scrolled = true;
    } else {
      btn.classList.remove('show');
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  // ===== Exit intent (desktop) =====
  let exitFired = false;
  function fireExitIntent() {
    if (exitFired) return;
    if (sessionStorage.getItem('ql_shown')) return;
    exitFired = true;
    openModal('exit');
  }

  // Desktop: cursor leaves top of viewport
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget && e.clientY <= 0) fireExitIntent();
  });

  // Mobile: 35s idle no scroll
  let lastScrollAt = Date.now();
  window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { passive: true });
  setTimeout(() => {
    if (window.innerWidth < 700 && !exitFired && Date.now() - lastScrollAt > 30000) {
      fireExitIntent();
    }
  }, 35000);

  // Mobile alternative: page hide (tab switch / minimize)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && window.innerWidth < 700) fireExitIntent();
  });
})();

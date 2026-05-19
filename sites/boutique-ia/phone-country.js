// Auto-detect user country via IP → display flag + dial code next to phone input.
// Drop-in script: just add <script src="/phone-country.js"></script> or paste inline.
// Hooks itself to any <input type="tel"> on the page.

(function () {
  const COUNTRIES = {
    FR: { code: '+33',  flag: '🇫🇷', name: 'France',       sample: '6 12 34 56 78' },
    BE: { code: '+32',  flag: '🇧🇪', name: 'Belgique',     sample: '4 70 12 34 56' },
    CH: { code: '+41',  flag: '🇨🇭', name: 'Suisse',       sample: '78 123 45 67' },
    LU: { code: '+352', flag: '🇱🇺', name: 'Luxembourg',   sample: '621 123 456' },
    MC: { code: '+377', flag: '🇲🇨', name: 'Monaco',       sample: '6 12 34 56 78' },
    CA: { code: '+1',   flag: '🇨🇦', name: 'Canada',       sample: '514 555 1234' },
    US: { code: '+1',   flag: '🇺🇸', name: 'United States',sample: '212 555 1234' },
    GB: { code: '+44',  flag: '🇬🇧', name: 'UK',           sample: '7700 900123' },
    DE: { code: '+49',  flag: '🇩🇪', name: 'Allemagne',    sample: '1512 3456789' },
    ES: { code: '+34',  flag: '🇪🇸', name: 'Espagne',      sample: '612 34 56 78' },
    IT: { code: '+39',  flag: '🇮🇹', name: 'Italie',       sample: '312 345 6789' },
    PT: { code: '+351', flag: '🇵🇹', name: 'Portugal',     sample: '912 345 678' },
    NL: { code: '+31',  flag: '🇳🇱', name: 'Pays-Bas',     sample: '6 12345678' },
    MA: { code: '+212', flag: '🇲🇦', name: 'Maroc',        sample: '612 345 678' },
    DZ: { code: '+213', flag: '🇩🇿', name: 'Algérie',      sample: '551 23 45 67' },
    TN: { code: '+216', flag: '🇹🇳', name: 'Tunisie',      sample: '20 123 456' },
    SN: { code: '+221', flag: '🇸🇳', name: 'Sénégal',      sample: '70 123 45 67' },
    CI: { code: '+225', flag: '🇨🇮', name: "Côte d'Ivoire",sample: '07 12 34 56 78' },
    RE: { code: '+262', flag: '🇷🇪', name: 'La Réunion',   sample: '692 12 34 56' },
    GP: { code: '+590', flag: '🇬🇵', name: 'Guadeloupe',   sample: '690 12 34 56' },
    MQ: { code: '+596', flag: '🇲🇶', name: 'Martinique',   sample: '696 12 34 56' },
  };
  const DEFAULT = COUNTRIES.FR;

  function styleInjected(){
    if (document.getElementById('phone-cc-style')) return;
    const s = document.createElement('style');
    s.id = 'phone-cc-style';
    s.textContent = `
      .phone-wrap { position: relative; display: flex; align-items: stretch; gap: 0; }
      .phone-cc {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 0 12px; font-size: 14px; font-weight: 500;
        background: rgba(0,0,0,0.04); border: 1px solid rgba(0,0,0,0.12);
        border-right: 0; border-radius: 6px 0 0 6px; white-space: nowrap;
        color: inherit; cursor: pointer; user-select: none;
        height: auto;
      }
      .phone-cc .flag { font-size: 18px; line-height: 1; }
      .phone-cc .code { font-variant-numeric: tabular-nums; }
      .phone-wrap input[type="tel"] {
        flex: 1; border-radius: 0 6px 6px 0 !important;
        border-left: 0 !important;
      }
      .phone-cc-list {
        position: absolute; top: 100%; left: 0; z-index: 100;
        background: #fff; border: 1px solid rgba(0,0,0,0.12);
        border-radius: 8px; max-height: 280px; overflow-y: auto;
        min-width: 240px; box-shadow: 0 8px 24px rgba(0,0,0,0.12);
        display: none; margin-top: 4px; padding: 4px 0;
      }
      .phone-cc-list.open { display: block; }
      .phone-cc-list button {
        width: 100%; text-align: left; padding: 8px 14px; cursor: pointer;
        background: none; border: none; display: flex; align-items: center;
        gap: 10px; font-size: 14px; color: #1A1614;
      }
      .phone-cc-list button:hover { background: rgba(0,0,0,0.04); }
      .phone-cc-list .flag { font-size: 18px; }
      .phone-cc-list .name { flex: 1; }
      .phone-cc-list .code { color: #6B7280; font-variant-numeric: tabular-nums; }
    `;
    document.head.appendChild(s);
  }

  async function detectCountry() {
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch('https://api.country.is/', { signal: ctrl.signal });
      const json = await res.json();
      const code = (json.country || '').toUpperCase();
      return COUNTRIES[code] || null;
    } catch { return null; }
  }

  function init() {
    styleInjected();
    const phones = document.querySelectorAll('input[type="tel"]');
    if (phones.length === 0) return;

    detectCountry().then(detected => {
      const current = detected || DEFAULT;

      phones.forEach(phone => {
        // Wrap input with country code prefix
        const wrap = document.createElement('div');
        wrap.className = 'phone-wrap';
        phone.parentNode.insertBefore(wrap, phone);
        wrap.appendChild(phone);

        const cc = document.createElement('div');
        cc.className = 'phone-cc';
        cc.innerHTML = `<span class="flag">${current.flag}</span><span class="code">${current.code}</span><span style="font-size:10px;opacity:0.5">▾</span>`;
        wrap.insertBefore(cc, phone);

        // Update placeholder
        phone.placeholder = current.sample;
        phone.dataset.countryCode = current.code;

        // Dropdown picker
        const list = document.createElement('div');
        list.className = 'phone-cc-list';
        Object.entries(COUNTRIES).forEach(([iso, c]) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.innerHTML = `<span class="flag">${c.flag}</span><span class="name">${c.name}</span><span class="code">${c.code}</span>`;
          btn.addEventListener('click', () => {
            cc.querySelector('.flag').textContent = c.flag;
            cc.querySelector('.code').textContent = c.code;
            phone.placeholder = c.sample;
            phone.dataset.countryCode = c.code;
            list.classList.remove('open');
          });
          list.appendChild(btn);
        });
        wrap.appendChild(list);

        cc.addEventListener('click', (e) => {
          e.stopPropagation();
          list.classList.toggle('open');
        });
        document.addEventListener('click', () => list.classList.remove('open'));

        // On submit, format as <dialcode><number> with no '+' and no spaces (e.g. 33601020304)
        const form = phone.closest('form');
        if (form && !form.dataset.phoneCcWired) {
          form.dataset.phoneCcWired = '1';
          form.addEventListener('submit', () => {
            const raw = phone.value.trim();
            if (!raw) return;
            const ccDigits = (phone.dataset.countryCode || '+33').replace(/[^\d]/g, '');
            let digits = raw.replace(/[^\d]/g, '');
            if (digits.startsWith(ccDigits)) {
              // already prefixed (e.g. user typed +33 6...)
            } else {
              // Strip leading 0 (FR-style) then prepend dial code
              digits = digits.replace(/^0+/, '');
              digits = ccDigits + digits;
            }
            phone.value = digits;
          }, true);
        }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

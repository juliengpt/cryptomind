// Patch silent form validation across all 6 sites.
// - Replaces `return` with visible error + scroll-to-field + button state
// - Adds [LEAD] console traces so we can diagnose in production
// - Loosens validation: experience/lastName are nice-to-have, never block submission

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITES = ['crypto-mind', 'forex-bot', 'epargne-ia', 'gold-trade', 'trade-pilot', 'assurvie'];

const OLD = `        if (!data.firstName || !data.lastName || !data.email || !data.experience) return;
        if (!document.getElementById('terms').checked) return;`;

const NEW = `        // Diagnostic trace — visible in browser console
        console.log('[LEAD] submit start', { hasFirst: !!data.firstName, hasEmail: !!data.email, hasPhone: !!data.phone, hasTerms: document.getElementById('terms')?.checked });

        // Show error helper
        const showFieldError = (id, msg) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.style.borderColor = '#EF4444';
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus();
            const grp = el.closest('.form-group') || el.closest('.form-checkbox') || el.parentElement;
            let err = grp.querySelector('.field-error');
            if (!err) {
                err = document.createElement('div');
                err.className = 'field-error';
                err.style.cssText = 'color:#EF4444;font-size:13px;margin-top:4px;';
                grp.appendChild(err);
            }
            err.textContent = msg;
            setTimeout(() => { el.style.borderColor = ''; if (err) err.remove(); }, 5000);
        };

        // Only block on the truly essential fields: email + terms.
        // Missing firstName/lastName/phone/experience must NOT silently kill the lead.
        if (!data.email) {
            console.log('[LEAD] rejected: missing email');
            showFieldError('email', 'Adresse email requise');
            return;
        }
        if (!document.getElementById('terms').checked) {
            console.log('[LEAD] rejected: terms not accepted');
            showFieldError('terms', 'Veuillez accepter les conditions');
            return;
        }`;

let total = 0;
for (const slug of SITES) {
    const file = path.join(ROOT, 'sites', slug, 'script.js');
    if (!fs.existsSync(file)) { console.log(`  [${slug}] script.js missing`); continue; }
    const src = fs.readFileSync(file, 'utf-8');
    if (!src.includes(OLD)) { console.log(`  [${slug}] pattern not found (already patched?)`); continue; }
    fs.writeFileSync(file, src.replace(OLD, NEW), 'utf-8');
    console.log(`  [${slug}] patched`);
    total++;
}
console.log(`\nDone. ${total} sites updated.`);

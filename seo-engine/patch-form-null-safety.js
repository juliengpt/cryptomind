// Add null-safety + try/catch around form submit on all 6 sites
// so a single bug never leaves the user with a silent dead form.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITES = ['crypto-mind', 'forex-bot', 'epargne-ia', 'gold-trade', 'trade-pilot', 'assurvie'];

const OLD = `    const signupForm = document.getElementById('signupForm');
    const successModal = document.getElementById('successModal');

    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();`;

const NEW = `    const signupForm = document.getElementById('signupForm');
    const successModal = document.getElementById('successModal');

    if (!signupForm) {
        console.warn('[LEAD] signupForm not found in DOM — page broken?');
    } else signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = signupForm.querySelector('button[type="submit"]');
        const origBtnText = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = 'Envoi en cours...'; }
        const restoreBtn = () => { if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = origBtnText; } };
        try {`;

const OLD_END = `        signupForm.reset();
    });`;

const NEW_END = `        signupForm.reset();
        restoreBtn();
        } catch (err) {
            console.error('[LEAD] submit error:', err);
            restoreBtn();
            if (submitBtn) {
                submitBtn.innerHTML = '✗ Erreur — réessayez';
                submitBtn.style.background = '#EF4444';
                setTimeout(() => { submitBtn.innerHTML = origBtnText; submitBtn.style.background = ''; }, 4000);
            }
        }
    });`;

let total = 0;
for (const slug of SITES) {
    const file = path.join(ROOT, 'sites', slug, 'script.js');
    if (!fs.existsSync(file)) { console.log(`  [${slug}] script.js missing`); continue; }
    let src = fs.readFileSync(file, 'utf-8');
    let changed = false;
    if (src.includes(OLD)) { src = src.replace(OLD, NEW); changed = true; }
    else { console.log(`  [${slug}] start pattern not found`); }
    if (src.includes(OLD_END)) { src = src.replace(OLD_END, NEW_END); changed = true; }
    else { console.log(`  [${slug}] end pattern not found`); }
    if (changed) {
        fs.writeFileSync(file, src, 'utf-8');
        console.log(`  [${slug}] patched`);
        total++;
    }
}
console.log(`\nDone. ${total} sites updated.`);

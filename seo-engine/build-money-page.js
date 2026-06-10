// Build a buyer-intent "money page" (comparatif / avis / guide de décision).
// Re-uses extractParts() and pageTemplate() from build-site-pages.js so nav/footer/CSS stay identical.
// The body is distinct: hero with TL;DR card, big comparison table, pros/cons cards, verdict box,
// inline CTAs every ~3 sections, FAQ with schema.org JSON-LD.

const { pageTemplate } = require('./build-site-pages');

function injectInlineCTAs(content, siteName) {
  if (!content) return content;
  const h2Re = /<h2[\s>]/gi;
  const positions = [];
  let m;
  while ((m = h2Re.exec(content)) !== null) positions.push(m.index);
  if (positions.length < 4) return content;
  const ctaHtml = `<div class="mp-inline-cta">
  <p><strong>Vous voulez l'appliquer à votre situation&nbsp;?</strong> Un conseiller ${siteName} vous rappelle gratuitement sous 24&nbsp;h pour un audit personnalisé — sans engagement.</p>
  <a href="/#signupForm" class="btn btn-primary">Réserver mon audit gratuit <span class="arr">→</span></a>
</div>`;
  const insertBefore = [];
  for (let i = 3; i < positions.length - 1; i += 3) insertBefore.push(positions[i]);
  if (!insertBefore.length) return content;
  let out = '';
  let cursor = 0;
  for (const pos of insertBefore) {
    out += content.slice(cursor, pos) + ctaHtml + '\n';
    cursor = pos;
  }
  out += content.slice(cursor);
  return out;
}

function comparisonTableHtml(rows) {
  if (!Array.isArray(rows) || !rows.length) return '';
  const leftLabel = rows[0]?.leftLabel || 'Option A';
  const rightLabel = rows[0]?.rightLabel || 'Option B';
  return `<div class="mp-table-wrap">
<table class="mp-compare">
<thead><tr><th class="mp-crit">Critère</th><th>${leftLabel}</th><th>${rightLabel}</th></tr></thead>
<tbody>
${rows.map(r => `<tr>
  <td class="mp-crit">${r.criterion || ''}</td>
  <td class="${r.winner === 'left' ? 'mp-winner' : ''}">${r.winner === 'left' ? '<span class="mp-check">✓</span> ' : ''}${r.leftValue || ''}</td>
  <td class="${r.winner === 'right' ? 'mp-winner' : ''}">${r.winner === 'right' ? '<span class="mp-check">✓</span> ' : ''}${r.rightValue || ''}</td>
</tr>`).join('\n')}
</tbody>
</table>
</div>`;
}

function prosConsHtml(pc) {
  if (!pc || (!pc.left && !pc.right)) return '';
  function card(side) {
    if (!side) return '';
    const pros = (side.pros || []).map(p => `<li class="mp-pro">${p}</li>`).join('');
    const cons = (side.cons || []).map(c => `<li class="mp-con">${c}</li>`).join('');
    return `<div class="mp-pc-card">
      <h4>${side.label || ''}</h4>
      ${pros ? `<h5>Forces</h5><ul class="mp-pros">${pros}</ul>` : ''}
      ${cons ? `<h5>Faiblesses</h5><ul class="mp-cons">${cons}</ul>` : ''}
    </div>`;
  }
  return `<div class="mp-proscons">
${card(pc.left)}
${card(pc.right)}
</div>`;
}

function verdictHtml(v, page) {
  if (!v) return '';
  // Resolve labels with fallback chain: explicit → prosCons → comparisonTable
  const pc = page?.prosCons || {};
  const ct = page?.comparisonTable?.[0] || {};
  const leftLabel = v.rating?.leftLabel || pc.left?.label || ct.leftLabel || 'Option A';
  const rightLabel = v.rating?.rightLabel || pc.right?.label || ct.rightLabel || 'Option B';
  const winnerBadge = v.winnerLabel
    ? `<div class="mp-winner-badge"><span class="mp-eyebrow">Notre verdict</span><h3>🏆 ${v.winnerLabel}</h3></div>`
    : '<div class="mp-winner-badge"><span class="mp-eyebrow">Notre verdict</span></div>';
  const rating = v.rating
    ? `<div class="mp-ratings">
        ${v.rating.left != null ? `<div class="mp-rating"><span class="mp-rate-label">${leftLabel}</span><span class="mp-rate-score">${v.rating.left}/10</span></div>` : ''}
        ${v.rating.right != null ? `<div class="mp-rating"><span class="mp-rate-label">${rightLabel}</span><span class="mp-rate-score">${v.rating.right}/10</span></div>` : ''}
      </div>`
    : '';
  return `<div class="mp-verdict">
${winnerBadge}
<p class="mp-verdict-text">${v.recommendation || ''}</p>
${rating}
</div>`;
}

function faqHtml(faqs) {
  if (!Array.isArray(faqs) || !faqs.length) return '';
  return `<div class="mp-faq">
<h2>Questions fréquentes</h2>
<div class="mp-faq-list">
${faqs.map(f => `<details class="mp-faq-item">
  <summary>${f.question}</summary>
  <div class="mp-faq-answer">${f.answer}</div>
</details>`).join('\n')}
</div>
</div>`;
}

function faqJsonLd(faqs) {
  if (!Array.isArray(faqs) || !faqs.length) return '';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    'mainEntity': faqs.map(f => ({
      '@type': 'Question',
      'name': f.question,
      'acceptedAnswer': { '@type': 'Answer', 'text': f.answer }
    }))
  };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

function buildMoneyPage({ siteName, domain, lang, parts, page }) {
  const date = page.generatedAt ? new Date(page.generatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const content = injectInlineCTAs(
    (page.sections || []).map(s => `<h2>${s.title}</h2>\n${s.content}\n`).join('\n'),
    siteName
  );

  const heroImage = page.heroImage
    ? `<img class="mp-hero-img" src="../images/${page.slug}.png" alt="${(page.heroAlt || page.title || '').replace(/"/g, '&quot;')}" loading="eager" />`
    : '';

  const styles = `
.mp-hero{padding:60px 0 30px}
.mp-meta{display:flex;gap:18px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#6B7A8C);margin-bottom:18px;align-items:center}
.mp-meta .cat{color:var(--gold,#C8A560);font-weight:600}
.mp-eyebrow{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--navy-soft,#2E5A8C);font-weight:600;display:inline-block;margin-bottom:8px}
.mp-tldr{margin:30px 0 36px;padding:24px 28px;background:linear-gradient(135deg, var(--white,#fff), #FBFAF7);border:1px solid var(--line,#E6E1D6);border-left:4px solid var(--gold,#C8A560);border-radius:2px;max-width:740px}
.mp-tldr .mp-eyebrow{color:var(--gold,#C8A560)}
.mp-tldr p{font-size:17px;line-height:1.6;color:var(--ink,#0F2238);margin:0;font-family:'Fraunces',serif;font-style:italic}
.mp-hero-img{width:100%;max-height:380px;object-fit:cover;border:1px solid var(--line,#E6E1D6);border-radius:2px;margin:24px 0 0}

.mp-table-wrap{max-width:740px;margin:48px auto;overflow-x:auto}
.mp-compare{width:100%;border-collapse:collapse;border:1px solid var(--line,#E6E1D6);background:var(--white,#fff)}
.mp-compare th,.mp-compare td{padding:14px 18px;text-align:center;border-bottom:1px solid var(--line,#E6E1D6);font-size:15px}
.mp-compare th{background:var(--ink,#0F2238);color:var(--white,#fff);font-family:'Fraunces',serif;font-weight:500;font-size:17px;text-transform:none;letter-spacing:0}
.mp-compare th.mp-crit{background:transparent;color:var(--muted,#6B7A8C);font-size:11px;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid var(--ink,#0F2238)}
.mp-compare td.mp-crit{text-align:left;font-weight:600;color:var(--navy,#1B3A5C);background:#FBFAF7;width:30%}
.mp-compare td.mp-winner{background:rgba(52,211,153,.08);color:var(--ink,#0F2238);font-weight:600}
.mp-check{color:#10B981;font-weight:700;margin-right:4px}
.mp-compare tr:last-child td{border-bottom:none}

.mp-proscons{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:48px auto;max-width:740px}
.mp-pc-card{padding:24px;background:var(--white,#fff);border:1px solid var(--line,#E6E1D6);border-radius:2px}
.mp-pc-card h4{font-family:'Fraunces',serif;font-size:20px;color:var(--ink,#0F2238);font-weight:500;margin:0 0 16px}
.mp-pc-card h5{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#6B7A8C);margin:14px 0 8px;font-weight:600}
.mp-pc-card ul{list-style:none;margin:0;padding:0}
.mp-pc-card li{font-size:14px;line-height:1.55;color:#3B4A60;padding:6px 0 6px 22px;position:relative}
.mp-pro:before{content:"+";position:absolute;left:0;color:#10B981;font-weight:700}
.mp-con:before{content:"–";position:absolute;left:0;color:#DC2626;font-weight:700}

.mp-verdict{margin:56px auto;max-width:740px;padding:32px 36px;background:linear-gradient(135deg, #0F2238, #1B3A5C);border-radius:4px;color:#fff}
.mp-winner-badge .mp-eyebrow{color:#E0BD80}
.mp-winner-badge h3{font-family:'Fraunces',serif;font-size:28px;font-weight:500;color:#fff;margin:6px 0 16px}
.mp-verdict-text{font-size:17px !important;line-height:1.7 !important;color:#fff !important;font-weight:500 !important;margin-bottom:18px !important;max-width:none !important}
.mp-ratings{display:flex;gap:20px;margin-top:18px;flex-wrap:wrap}
.mp-rating{padding:14px 18px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);border-radius:2px;min-width:140px}
.mp-rate-label{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#E0BD80;font-weight:600}
.mp-rate-score{display:block;font-family:'Fraunces',serif;font-size:24px;color:#fff;margin-top:4px}

.mp-body{max-width:740px;margin:48px auto 0;font-size:17px;line-height:1.75;color:#3B4A60}
.mp-body h2{font-family:'Fraunces',serif;font-size:30px;line-height:1.15;color:var(--ink,#0F2238);font-weight:500;margin:48px 0 16px;letter-spacing:-.015em}
.mp-body h3{font-family:'Fraunces',serif;font-size:22px;color:var(--ink,#0F2238);font-weight:500;margin:32px 0 12px}
.mp-body p{margin-bottom:18px}
.mp-body ul,.mp-body ol{margin:8px 0 22px 24px}
.mp-body li{margin-bottom:8px}
.mp-body strong{color:var(--navy,#1B3A5C);font-weight:600}
.mp-body em{font-family:'Fraunces',serif;font-style:italic;color:var(--navy-soft,#2E5A8C)}
.mp-body a{color:var(--navy,#1B3A5C);border-bottom:1px solid currentColor}
.mp-body blockquote{margin:32px 0;padding:24px 28px;border-left:3px solid var(--gold,#C8A560);background:var(--white,#fff);font-family:'Fraunces',serif;font-size:20px;font-style:italic;color:var(--ink,#0F2238);line-height:1.5}
.mp-body table{width:100%;border-collapse:collapse;margin:24px 0;font-size:14px}
.mp-body table th,.mp-body table td{padding:10px 12px;border:1px solid var(--line,#E6E1D6);text-align:left}
.mp-body table th{background:#FBFAF7;font-weight:600;color:var(--navy,#1B3A5C)}

.mp-inline-cta{margin:36px 0;padding:22px 26px;background:#fff;border-left:3px solid #10B981;border-top:1px solid #E6E1D6;border-right:1px solid #E6E1D6;border-bottom:1px solid #E6E1D6;border-radius:2px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.mp-inline-cta p{margin:0 !important;font-size:15px !important;color:#3B4A60 !important;flex:1;min-width:240px;max-width:none !important}
.mp-inline-cta .btn,.mp-inline-cta .btn-primary{flex-shrink:0;white-space:nowrap;background:#10B981 !important;color:#fff !important;border:none !important;font-weight:600 !important}
.mp-inline-cta .btn:hover,.mp-inline-cta .btn-primary:hover{background:#059669 !important;color:#fff !important}

.mp-faq{max-width:740px;margin:64px auto 0}
.mp-faq h2{font-family:'Fraunces',serif;font-size:28px;color:var(--ink,#0F2238);font-weight:500;margin:0 0 24px}
.mp-faq-list{display:flex;flex-direction:column;gap:8px}
.mp-faq-item{background:var(--white,#fff);border:1px solid var(--line,#E6E1D6);border-radius:2px;padding:0}
.mp-faq-item summary{padding:18px 22px;cursor:pointer;font-weight:600;color:var(--ink,#0F2238);font-size:15.5px;list-style:none}
.mp-faq-item summary::-webkit-details-marker{display:none}
.mp-faq-item summary:after{content:"+";float:right;font-size:22px;color:var(--gold,#C8A560);font-weight:300;transition:transform .2s;line-height:1}
.mp-faq-item[open] summary:after{content:"−"}
.mp-faq-answer{padding:0 22px 22px;color:#3B4A60;font-size:15px;line-height:1.65}

.mp-final-cta{margin:64px auto;max-width:740px;padding:40px;background:#fff;border:1px solid #E6E1D6;text-align:center;border-radius:2px}
.mp-final-cta h3{font-family:'Fraunces',serif;font-size:26px;color:#0F2238;font-weight:500;margin-bottom:10px}
.mp-final-cta p{font-size:15px !important;color:#3B4A60 !important;margin-bottom:22px !important;max-width:54ch;margin-left:auto;margin-right:auto;line-height:1.6 !important}
.mp-final-cta .btn,.mp-final-cta .btn-primary{background:#10B981 !important;color:#fff !important;border:none !important;font-weight:600 !important;padding:16px 32px !important;font-size:16px !important}
.mp-final-cta .btn:hover,.mp-final-cta .btn-primary:hover{background:#059669 !important;color:#fff !important}

@media(max-width:680px){
  .mp-body{font-size:16px}
  .mp-body h2{font-size:24px}
  .mp-proscons{grid-template-columns:1fr}
  .mp-inline-cta{flex-direction:column;align-items:flex-start}
  .mp-inline-cta .btn{width:100%;text-align:center}
  .mp-compare th,.mp-compare td{padding:10px 12px;font-size:13px}
  .mp-verdict{padding:24px 22px}
  .mp-winner-badge h3{font-size:22px}
}
`;

  const bodyHtml = `<div class="mp-hero">
<nav class="breadcrumb"><a href="/">Accueil</a> · <a href="/${page.category || 'comparatifs'}/">${(page.category || 'comparatifs').replace(/-/g, ' ')}</a> · ${page.title || ''}</nav>
<div class="mp-meta">
  <span class="cat">${(page.category || 'comparatifs').replace(/-/g, ' ')}</span>
  <time>${date}</time>
  ${page.readTime ? `<span>${page.readTime}</span>` : ''}
</div>
<h1 style="font-size:clamp(34px,4.4vw,52px);line-height:1.1">${page.title || ''}</h1>
${page.tldr ? `<div class="mp-tldr"><span class="mp-eyebrow">En bref</span><p>${page.tldr}</p></div>` : ''}
${heroImage}
</div>

${comparisonTableHtml(page.comparisonTable)}

<div class="mp-body">
${content}
</div>

${prosConsHtml(page.prosCons)}

${verdictHtml(page.verdict, page)}

<div class="mp-final-cta">
  <h3>Et avec ${siteName}, ça donne quoi&nbsp;?</h3>
  <p>Réservez un audit gratuit avec un conseiller ${siteName}. 30&nbsp;minutes au téléphone, sous 24&nbsp;h, sans engagement — on regarde ensemble si notre approche est meilleure pour votre situation.</p>
  <a href="/#signupForm" class="btn btn-primary">Réserver mon audit gratuit <span class="arr">→</span></a>
</div>

${faqHtml(page.faq)}
${faqJsonLd(page.faq)}`;

  return pageTemplate({
    siteName, domain, lang, parts,
    title: page.title || 'Comparatif',
    description: page.metaDescription || page.tldr || '',
    bodyHtml: bodyHtml + `<style>${styles}</style>`,
    canonicalPath: `${page.category || 'comparatifs'}/${page.slug}`,
    isLegal: false,
  });
}

function buildMoneyIndexPage({ siteName, domain, lang, parts, category, pages }) {
  const CAT_META = {
    comparatifs: { title: 'Comparatifs', tagline: 'Comparez les solutions d\'épargne et d\'investissement en toute objectivité.', eyebrow: 'Comparatifs honnêtes' },
    avis: { title: 'Avis', tagline: 'Nos avis détaillés sur les principaux robo-advisors et courtiers.', eyebrow: 'Avis indépendants' },
    guides: { title: 'Guides', tagline: 'Décryptages, méthodes et stratégies pour décider en connaissance de cause.', eyebrow: 'Guides actionables' },
  };
  const meta = CAT_META[category] || { title: category, tagline: '', eyebrow: 'Ressources' };
  const filtered = pages.filter(p => p.category === category);

  const cardsHtml = filtered.map(p => {
    const date = p.generatedAt ? new Date(p.generatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return `<a href="${p.slug}" class="mi-card">
  <div class="mi-card-meta"><span class="mi-card-cat">${meta.title}</span><time>${date}</time></div>
  <h3 class="mi-card-title">${p.title || ''}</h3>
  <p class="mi-card-excerpt">${(p.excerpt || '').replace(/<[^>]+>/g, '').slice(0, 180)}…</p>
  <span class="mi-card-link">Lire <span class="arr">→</span></span>
</a>`;
  }).join('\n');

  const styles = `
.mi-hero{padding:80px 0 40px}
.mi-hero .lede{margin-top:20px;max-width:62ch}
.mi-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:32px;padding-bottom:120px}
.mi-card{display:flex;flex-direction:column;background:#fff;border:1px solid #E6E1D6;padding:32px;transition:all .25s ease;border-radius:2px;border-left:3px solid #10B981}
.mi-card:hover{border-color:#10B981;transform:translateY(-2px);box-shadow:0 14px 30px -10px rgba(16,185,129,.25)}
.mi-card-meta{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#6B7A8C;margin-bottom:16px}
.mi-card-cat{color:#10B981;font-weight:600}
.mi-card-title{font-family:'Fraunces',serif;font-size:22px;line-height:1.25;color:#0F2238;font-weight:500;margin-bottom:14px}
.mi-card-excerpt{font-size:15px;line-height:1.6;color:#3B4A60;flex:1;margin-bottom:20px}
.mi-card-link{font-size:13px;letter-spacing:.04em;color:#10B981;display:inline-flex;align-items:center;gap:6px;font-weight:600}
.mi-nav-tabs{display:flex;gap:14px;margin:24px 0 40px;flex-wrap:wrap}
.mi-nav-tabs a{padding:10px 20px;border:1px solid #E6E1D6;border-radius:999px;color:#6B7A8C;font-size:14px;font-weight:500;transition:all .2s}
.mi-nav-tabs a:hover{border-color:#10B981;color:#10B981}
.mi-nav-tabs a.active{background:#10B981;border-color:#10B981;color:#fff}
@media(max-width:680px){.mi-grid{grid-template-columns:1fr;gap:20px}}
`;

  const tabs = ['comparatifs', 'avis', 'guides'].map(c => {
    const cls = c === category ? 'active' : '';
    const lbl = (CAT_META[c]?.title) || c;
    return `<a href="/${c}/" class="${cls}">${lbl}</a>`;
  }).join('');

  const bodyHtml = `<div class="mi-hero">
<nav class="breadcrumb"><a href="/">Accueil</a> · ${meta.title}</nav>
<span class="eyebrow">${meta.eyebrow}</span>
<h1 style="margin-top:18px">Nos <em style="font-style:italic;color:#2E5A8C">${meta.title.toLowerCase()}</em><br/>${meta.tagline.split('.')[0]}.</h1>
<p class="lede">${meta.tagline}</p>
<div class="mi-nav-tabs">${tabs}</div>
</div>
<div class="mi-grid">${cardsHtml || '<p>Aucun contenu publié pour le moment.</p>'}</div>`;

  return pageTemplate({
    siteName, domain, lang, parts,
    title: meta.title,
    description: `${meta.tagline} ${meta.title} ${siteName}.`,
    bodyHtml: bodyHtml + `<style>${styles}</style>`,
    canonicalPath: `${category}/`,
    isLegal: false,
  });
}

module.exports = { buildMoneyPage, buildMoneyIndexPage };

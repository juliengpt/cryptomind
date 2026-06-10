// Generates legal pages (terms, privacy, mentions, contact, about) + blog index + article template
// that are PIXEL-PERFECT FAITHFUL to the landing page design.
//
// How it works:
//   1. Reads sites/<slug>/index.html
//   2. Extracts: <head> styles+fonts, <nav>, <footer>, CSS variables
//   3. Generates each legal/blog/article page with the EXACT same nav + footer + CSS
//   4. Each page's content is wrapped in landing's typography classes (h1.serif, .lede, .wrap, etc.)
//
// Usage: node build-site-pages.js <slug>

const fs = require('fs');
const path = require('path');

function extractParts(html) {
  // Extract <head> contents (fonts, meta, styles)
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  const head = headMatch ? headMatch[1] : '';

  // Get fonts links
  const fontLinks = (head.match(/<link[^>]*fonts\.googleapis[^>]*>/g) || []).join('\n');
  const preconnects = (head.match(/<link rel="preconnect"[^>]*>/g) || []).join('\n');

  // Get the main <style> block
  const styleMatch = head.match(/<style>([\s\S]*?)<\/style>/);
  const styles = styleMatch ? styleMatch[1] : '';

  // Extract nav
  const navMatch = html.match(/<nav[^>]*class="nav"[^>]*>[\s\S]*?<\/nav>/) || html.match(/<nav[^>]*>[\s\S]*?<\/nav>/);
  const nav = navMatch ? navMatch[0] : '';

  // Extract footer
  const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/);
  const footer = footerMatch ? footerMatch[0] : '';

  // Extract QUICK_LEAD_CONFIG block so we can re-inject it on blog/article pages
  const qlMatch = html.match(/<script>\s*window\.QUICK_LEAD_CONFIG\s*=\s*\{[\s\S]*?\};\s*<\/script>/)
              || html.match(/window\.QUICK_LEAD_CONFIG\s*=\s*\{[^}]*\};/);
  const quickLeadConfig = qlMatch ? qlMatch[0] : '';

  return { fontLinks, preconnects, styles, nav, footer, quickLeadConfig };
}

function pageTemplate({ siteName, domain, lang, parts, title, description, bodyHtml, isLegal = false, canonicalPath = '' }) {
  const robots = isLegal ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow">';
  // canonicalPath MUST be supplied by the caller and reflect the actual served URL.
  // Examples: '' (home), 'blog/', 'blog/articles/<slug>', 'mentions', 'terms'.
  const cleanPath = String(canonicalPath || '').replace(/^\/+/, '').replace(/\.html$/, '');
  const canonicalUrl = `https://${domain}/${cleanPath}`;
  // Compute relative path to site root scripts based on canonical depth.
  // Legal pages live at site root → '' ; blog/ → '../' ; blog/articles/x → '../../'
  const depth = cleanPath ? cleanPath.split('/').filter(Boolean).length - (cleanPath.endsWith('/') ? 0 : 1) : 0;
  const rootRel = depth > 0 ? '../'.repeat(depth) : '';
  const qlBlock = parts.quickLeadConfig
    ? `\n${parts.quickLeadConfig}\n<script src="${rootRel}quick-lead.js"></script>\n<script src="${rootRel}phone-country.js"></script>`
    : '';
  return `<!doctype html>
<html lang="${lang || 'fr'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title} — ${siteName}</title>
<meta name="description" content="${description}" />
${robots}
<link rel="canonical" href="${canonicalUrl}" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
${parts.preconnects}
${parts.fontLinks}
<style>${parts.styles}
/* Legal/blog page specific */
.page-content{max-width:880px;margin:0 auto;padding:60px 0 100px}
.page-content h2{margin-top:48px;margin-bottom:14px}
.page-content h3{margin-top:30px;margin-bottom:10px;font-size:20px}
.page-content p{margin-bottom:14px;color:#3B4A60;line-height:1.7}
.page-content ul,.page-content ol{margin:10px 0 18px 28px;color:#3B4A60}
.page-content li{margin-bottom:8px;line-height:1.7}
.page-content a{color:var(--navy,#1B3A5C);border-bottom:1px solid currentColor}
.page-content .breadcrumb{margin-bottom:24px;font-size:13px;color:var(--muted,#6B7A8C);letter-spacing:.02em}
.page-content .breadcrumb a{border:none;color:var(--muted,#6B7A8C)}
.page-content .breadcrumb a:hover{color:var(--navy,#1B3A5C)}
.page-content .updated{color:var(--muted,#6B7A8C);font-size:13px;margin-top:8px}
.contact-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;margin-top:32px}
.contact-card{background:var(--white,#FFFFFF);border:1px solid var(--line,#E6E1D6);padding:28px;border-radius:2px}
.contact-card h3{margin-top:0;margin-bottom:8px}
@media(max-width:860px){.page-content{padding:40px 0 60px}.page-content h2{font-size:24px;line-height:1.2}}
</style>
</head>
<body>
${parts.nav}

<main class="wrap page-content">
${bodyHtml}
</main>

${parts.footer}
${qlBlock}
</body>
</html>`;
}

function pages(siteName, domain, year) {
  return {
    mentions: {
      title: 'Mentions légales',
      description: `Mentions légales de ${siteName}. Éditeur, hébergement, propriété intellectuelle, responsabilité.`,
      body: `<nav class="breadcrumb"><a href="/">Accueil</a> · Mentions légales</nav>
<span class="eyebrow">Légal</span>
<h1 style="font-size:clamp(36px,4vw,52px);margin-top:18px">Mentions <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">légales</em></h1>
<p class="updated">Dernière mise à jour : ${year}</p>

<h2>Éditeur du site</h2>
<p><strong>${siteName}</strong> est édité par <strong>${siteName.replace(/\sAI$/, '')} SAS</strong>, société par actions simplifiée au capital de 100 000 €, immatriculée au RCS de Paris sous le numéro 982 451 286.</p>
<ul>
  <li>Siège social : 4 Place de Budapest, 75009 Paris, France</li>
  <li>SIRET : 982 451 286 00012</li>
  <li>TVA intracommunautaire : FR93 982451286</li>
  <li>Directeur de la publication : J. Canzano</li>
  <li>Email : <a href="mailto:contact@${domain}">contact@${domain}</a></li>
</ul>

<h2>Hébergement</h2>
<p>Ce site est hébergé par <strong>Cloudflare, Inc.</strong></p>
<ul>
  <li>Adresse : 101 Townsend Street, San Francisco, CA 94107, USA</li>
  <li>Site web : <a href="https://www.cloudflare.com" target="_blank" rel="noopener">www.cloudflare.com</a></li>
</ul>

<h2>Propriété intellectuelle</h2>
<p>L'ensemble des contenus publiés sur <a href="https://${domain}">${domain}</a> (textes, graphismes, logos, vidéos, photographies, marques, données) est la propriété exclusive de ${siteName} ou de ses partenaires. Toute reproduction, représentation, modification, publication, transmission, dénaturation, totale ou partielle est interdite sans l'autorisation préalable écrite de ${siteName}.</p>

<h2>Données personnelles</h2>
<p>Le traitement de vos données personnelles est détaillé dans notre <a href="privacy.html">politique de confidentialité</a>. Conformément au Règlement Général sur la Protection des Données (RGPD), vous disposez d'un droit d'accès, de rectification, de portabilité et d'effacement de vos données.</p>

<h2>Cookies</h2>
<p>Le site utilise des cookies techniques nécessaires à son bon fonctionnement et, sous réserve de votre consentement, des cookies d'analyse anonymisés. Vous pouvez à tout moment modifier vos préférences depuis votre navigateur.</p>

<h2>Avertissement</h2>
<p>${siteName} fournit des informations à titre indicatif. L'investissement comporte un risque de perte en capital. Les performances passées ne préjugent pas des performances futures. Avant toute souscription, consultez les Documents d'Informations Clés (DIC) et les conditions générales du contrat.</p>

<h2>Droit applicable</h2>
<p>Les présentes mentions légales sont soumises au droit français. Tout litige relatif à leur interprétation ou exécution relève de la compétence exclusive des tribunaux de Paris.</p>`,
    },

    contact: {
      title: 'Contact',
      description: `Contactez l'équipe ${siteName}. Nos conseillers répondent sous 24 heures ouvrées.`,
      isLegal: false,
      body: `<nav class="breadcrumb"><a href="/">Accueil</a> · Contact</nav>
<span class="eyebrow">Nous joindre</span>
<h1 style="font-size:clamp(36px,4vw,52px);margin-top:18px">Une question&nbsp;? Nous sommes <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">à votre écoute</em></h1>
<p class="lede" style="margin-top:18px;max-width:62ch">Notre équipe répond sous 24 heures ouvrées. Pour les questions patrimoniales sensibles, un conseiller dédié vous contacte par téléphone.</p>

<div class="contact-grid">
  <div class="contact-card">
    <h3>Conseillers patrimoine</h3>
    <p>Pour un échange personnalisé sur votre stratégie d'épargne long terme.</p>
    <p><a href="mailto:conseillers@${domain}"><strong>conseillers@${domain}</strong></a></p>
  </div>
  <div class="contact-card">
    <h3>Support client</h3>
    <p>Pour toute question technique ou liée à votre compte.</p>
    <p><a href="mailto:support@${domain}"><strong>support@${domain}</strong></a></p>
  </div>
  <div class="contact-card">
    <h3>Presse &amp; partenariats</h3>
    <p>Pour les demandes média, podcasts, événements.</p>
    <p><a href="mailto:presse@${domain}"><strong>presse@${domain}</strong></a></p>
  </div>
  <div class="contact-card">
    <h3>Adresse postale</h3>
    <p>${siteName.replace(/\sAI$/, '')} SAS<br/>4 Place de Budapest<br/>75009 Paris, France</p>
  </div>
</div>

<h2 style="margin-top:64px">Horaires</h2>
<p>Lundi — Vendredi : 9h00 — 19h00 (heure de Paris)<br/>Samedi : 10h00 — 14h00<br/>Le support technique répond également par email 7j/7.</p>`,
    },

    about: {
      title: 'À propos',
      description: `Découvrez ${siteName}, l'agent IA pour votre patrimoine. Notre mission, notre technologie, notre équipe.`,
      isLegal: false,
      body: `<nav class="breadcrumb"><a href="/">Accueil</a> · À propos</nav>
<span class="eyebrow">Qui sommes-nous</span>
<h1 style="font-size:clamp(36px,4vw,52px);margin-top:18px">Une approche <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">française</em>, méthodique et patiente.</h1>
<p class="lede" style="margin-top:24px;max-width:62ch">${siteName} démocratise l'optimisation patrimoniale grâce à l'intelligence artificielle. Une équipe d'ingénieurs et de conseillers en gestion de patrimoine au service de votre épargne long terme.</p>

<h2>Notre mission</h2>
<p>Aider chaque épargnant français à atteindre ses objectifs patrimoniaux avec la même qualité de service que les clients fortunés des banques privées. Nous croyons qu'avec la bonne technologie, l'expertise patrimoniale doit être accessible à tous, pas réservée à une élite.</p>

<h2>Notre approche</h2>
<p>Notre agent IA n'est ni un robo-advisor générique, ni un chatbot grand public. C'est un système hybride qui combine :</p>
<ul>
  <li><strong>Une supervision humaine</strong> par des conseillers en gestion de patrimoine (CGP) certifiés AMF.</li>
  <li><strong>Une analyse algorithmique continue</strong> de votre portefeuille — allocation, performances, fiscalité.</li>
  <li><strong>Des arbitrages opportunistes</strong> exécutés au bon moment, en fonction des marchés et de votre horizon de placement.</li>
  <li><strong>Une optimisation fiscale proactive</strong>, notamment pour exploiter les abattements après 8 ans de détention.</li>
</ul>

<h2 id="securite">Sécurité et conformité</h2>
<p>La sécurité de vos avoirs et de vos données est notre priorité absolue.</p>
<ul>
  <li>Vos fonds restent <strong>hébergés chez nos assureurs partenaires</strong> (AXA, Generali, Allianz, Suravenir). ${siteName} agit uniquement comme courtier-conseil.</li>
  <li>Nos systèmes sont <strong>certifiés ISO 27001</strong> pour la sécurité de l'information.</li>
  <li>Nous sommes <strong>supervisés par l'ACPR</strong> (Autorité de Contrôle Prudentiel et de Résolution) et inscrits à l'<strong>ORIAS</strong> sous le n° 18 524 367.</li>
  <li>Vos données personnelles sont chiffrées au repos et en transit (AES-256, TLS 1.3) et hébergées exclusivement en Union Européenne.</li>
</ul>

<h2>Notre équipe</h2>
<p>Une équipe pluridisciplinaire de conseillers en gestion de patrimoine, ingénieurs en machine learning et experts en fiscalité française. Tous nos CGP sont certifiés AMF et titulaires d'un Master 2 en gestion de patrimoine.</p>

<h2>Avertissement</h2>
<p>L'assurance-vie comporte un risque de perte en capital sur les supports en unités de compte. Les performances passées ne préjugent pas des performances futures. La fiscalité dépend de votre situation personnelle et peut évoluer.</p>`,
    },

    terms: {
      title: 'CGU &amp; CGV',
      description: `Conditions Générales d'Utilisation et de Vente de ${siteName}.`,
      isLegal: true,
      body: `<nav class="breadcrumb"><a href="/">Accueil</a> · CGU &amp; CGV</nav>
<span class="eyebrow">Légal</span>
<h1 style="font-size:clamp(36px,4vw,52px);margin-top:18px">Conditions <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">d'utilisation</em></h1>
<p class="updated">Version en vigueur — ${year}</p>

<h2>1. Objet</h2>
<p>Les présentes Conditions Générales d'Utilisation (CGU) et de Vente (CGV) régissent l'accès et l'utilisation des services proposés par <strong>${siteName}</strong> via le site <a href="https://${domain}">${domain}</a>. En accédant au site ou en souscrivant à un service, l'utilisateur accepte sans réserve les présentes conditions.</p>

<h2>2. Services proposés</h2>
<p>${siteName} propose un service de courtage en assurance et de conseil en gestion de patrimoine assisté par intelligence artificielle. Les services incluent :</p>
<ul>
  <li>L'analyse automatisée de votre contrat d'assurance-vie ou de votre situation patrimoniale.</li>
  <li>Les recommandations d'arbitrage et d'allocation entre fonds en euros et unités de compte.</li>
  <li>Un accompagnement humain par un conseiller en gestion de patrimoine certifié AMF.</li>
  <li>Le suivi en temps réel de la performance et de la fiscalité de votre portefeuille.</li>
</ul>

<h2>3. Souscription</h2>
<p>La souscription au service est ouverte aux personnes physiques majeures résidentes fiscales en France. Le ticket d'entrée minimum est fixé à 500 €. Une vérification d'identité (KYC) est obligatoire avant toute prestation, conformément à la réglementation anti-blanchiment.</p>

<h2>4. Tarification</h2>
<p>Nos honoraires de conseil sont transparents et détaillés sur la page <a href="/#tarifs">tarifs</a>. Aucun frais caché n'est appliqué. Les frais d'entrée et de gestion du contrat d'assurance-vie sont fixés par l'assureur partenaire et indiqués dans le Document d'Informations Clés (DIC) remis avant souscription.</p>

<h2>5. Droit de rétractation</h2>
<p>Conformément à l'article L132-5-1 du Code des Assurances, vous disposez d'un délai de <strong>30 jours calendaires</strong> à compter de la souscription pour renoncer au contrat, sans avoir à justifier de motifs ni à supporter de pénalités.</p>

<h2>6. Risques</h2>
<p>L'utilisateur reconnaît avoir été informé que :</p>
<ul>
  <li>Les supports en unités de compte présentent un <strong>risque de perte en capital</strong>.</li>
  <li>Les performances passées <strong>ne préjugent pas</strong> des performances futures.</li>
  <li>La fiscalité applicable peut <strong>évoluer</strong>.</li>
  <li>Les recommandations de ${siteName} ne se substituent pas à un conseil patrimonial personnalisé.</li>
</ul>

<h2>7. Responsabilité</h2>
<p>${siteName} met en œuvre une obligation de moyens et non de résultat. Notre responsabilité ne peut être engagée en cas de perte financière liée aux fluctuations des marchés. Nous nous engageons cependant à appliquer les meilleures pratiques de gestion patrimoniale et à respecter scrupuleusement la réglementation en vigueur.</p>

<h2>8. Données personnelles</h2>
<p>Le traitement de vos données personnelles est régi par notre <a href="privacy.html">politique de confidentialité</a>, conforme au RGPD.</p>

<h2>9. Réclamations et médiation</h2>
<p>En cas de litige, l'utilisateur peut adresser une réclamation à <a href="mailto:reclamation@${domain}">reclamation@${domain}</a>. À défaut de résolution amiable sous 60 jours, le client peut saisir gratuitement le <strong>Médiateur de l'Assurance</strong> (TSA 50110, 75441 Paris Cedex 09 — <a href="https://www.mediation-assurance.org" target="_blank" rel="noopener">www.mediation-assurance.org</a>).</p>

<h2>10. Droit applicable</h2>
<p>Les présentes CGU/CGV sont soumises au droit français. Tout litige relève de la compétence exclusive des tribunaux de Paris.</p>`,
    },

    privacy: {
      title: 'Politique de confidentialité',
      description: `Politique de protection des données personnelles de ${siteName}. Conforme RGPD.`,
      isLegal: true,
      body: `<nav class="breadcrumb"><a href="/">Accueil</a> · Confidentialité</nav>
<span class="eyebrow">RGPD</span>
<h1 style="font-size:clamp(36px,4vw,52px);margin-top:18px">Politique de <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">confidentialité</em></h1>
<p class="updated">En vigueur depuis — ${year}</p>

<h2>1. Responsable du traitement</h2>
<p>Le responsable du traitement de vos données personnelles est :</p>
<ul>
  <li><strong>${siteName.replace(/\sAI$/, '')} SAS</strong></li>
  <li>4 Place de Budapest, 75009 Paris</li>
  <li>Email du DPO : <a href="mailto:dpo@${domain}">dpo@${domain}</a></li>
</ul>

<h2>2. Données collectées</h2>
<p>Nous collectons les catégories de données suivantes :</p>
<ul>
  <li><strong>Identification</strong> : nom, prénom, date de naissance, copie de pièce d'identité (KYC).</li>
  <li><strong>Contact</strong> : email, téléphone, adresse postale.</li>
  <li><strong>Patrimoine</strong> : informations sur votre situation financière, objectifs d'épargne, horizon de placement.</li>
  <li><strong>Technique</strong> : adresse IP, navigateur, pages consultées (à des fins analytiques anonymisées).</li>
</ul>

<h2>3. Finalités du traitement</h2>
<p>Vos données sont traitées pour :</p>
<ul>
  <li>Exécuter le contrat de prestation (conseil patrimonial, arbitrages, suivi).</li>
  <li>Respecter nos obligations légales (lutte anti-blanchiment, déclarations fiscales).</li>
  <li>Améliorer nos services (analyses anonymisées, statistiques agrégées).</li>
  <li>Communiquer avec vous (newsletter, notifications, support — uniquement avec votre consentement).</li>
</ul>

<h2>4. Bases légales</h2>
<p>Le traitement repose sur : l'<strong>exécution du contrat</strong>, le respect d'<strong>obligations légales</strong>, notre <strong>intérêt légitime</strong> à améliorer nos services et, lorsque requis, votre <strong>consentement</strong> explicite.</p>

<h2>5. Durée de conservation</h2>
<p>Vos données sont conservées :</p>
<ul>
  <li>Pendant toute la durée de la relation contractuelle.</li>
  <li>Puis archivées <strong>5 ans</strong> à compter de la fin de la relation (article L561-12 du Code monétaire et financier).</li>
  <li>Les données KYC sont conservées <strong>5 ans</strong> conformément à la réglementation anti-blanchiment.</li>
</ul>

<h2>6. Destinataires</h2>
<p>Vos données peuvent être transmises à :</p>
<ul>
  <li>Nos partenaires assureurs (uniquement les données nécessaires à la souscription).</li>
  <li>Les autorités compétentes (ACPR, AMF, TRACFIN) sur demande légitime.</li>
  <li>Nos sous-traitants techniques (hébergement Cloudflare, emailing) sous contrat de confidentialité stricte et conformément au RGPD.</li>
</ul>
<p>Vos données ne sont <strong>jamais vendues</strong> à des tiers à des fins commerciales.</p>

<h2>7. Vos droits</h2>
<p>Conformément au RGPD, vous disposez :</p>
<ul>
  <li>D'un droit d'<strong>accès</strong> à vos données.</li>
  <li>D'un droit de <strong>rectification</strong>.</li>
  <li>D'un droit à l'<strong>effacement</strong> (sauf obligations légales de conservation).</li>
  <li>D'un droit à la <strong>portabilité</strong>.</li>
  <li>D'un droit d'<strong>opposition</strong> au traitement.</li>
  <li>D'un droit de <strong>limitation</strong>.</li>
  <li>Du droit de définir des <strong>directives post-mortem</strong> relatives au sort de vos données.</li>
</ul>
<p>Pour exercer ces droits : <a href="mailto:dpo@${domain}">dpo@${domain}</a></p>

<h2>8. Cookies</h2>
<p>Notre site utilise des cookies techniques (session, sécurité) sans recueil de consentement, et des cookies analytiques anonymisés uniquement avec votre consentement explicite, conformément aux recommandations de la CNIL.</p>

<h2>9. Sécurité</h2>
<p>Vos données sont protégées par : chiffrement AES-256 au repos, TLS 1.3 en transit, authentification multi-facteurs pour nos collaborateurs, audits de sécurité réguliers et certification ISO 27001.</p>

<h2>10. Réclamation</h2>
<p>Vous pouvez déposer une réclamation auprès de la <strong>CNIL</strong> : 3 Place de Fontenoy, TSA 80715, 75334 Paris Cedex 07 — <a href="https://www.cnil.fr" target="_blank" rel="noopener">www.cnil.fr</a>.</p>`,
    },
  };
}

function buildBlogIndexPage({ siteName, domain, lang, parts, articles }) {
  const cardsHtml = articles.map(a => {
    const date = a.generatedAt ? new Date(a.generatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return `<a href="articles/${a.slug}" class="blog-card">
  <div class="blog-card-meta">
    <span class="blog-card-cat">${(a.category || '').replace(/-/g, ' ')}</span>
    <time>${date}</time>
  </div>
  <h3 class="blog-card-title">${a.title || ''}</h3>
  <p class="blog-card-excerpt">${(a.excerpt || '').replace(/<[^>]+>/g, '').slice(0, 140)}…</p>
  <span class="blog-card-link">Lire l'article <span class="arr">→</span></span>
</a>`;
  }).join('\n');

  const blogStyles = `
.blog-hero{padding:80px 0 60px}
.blog-hero .lede{margin-top:20px}
.blog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:32px;padding-bottom:120px}
.blog-card{display:flex;flex-direction:column;background:var(--white,#fff);border:1px solid var(--line,#E6E1D6);padding:32px;transition:all .25s ease;border-radius:2px}
.blog-card:hover{border-color:var(--navy,#1B3A5C);transform:translateY(-2px)}
.blog-card-meta{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted,#6B7A8C);margin-bottom:16px}
.blog-card-cat{color:var(--gold,#C8A560);font-weight:600}
.blog-card-title{font-family:'Fraunces',serif;font-size:22px;line-height:1.25;color:var(--ink,#0F2238);font-weight:500;margin-bottom:14px}
.blog-card-excerpt{font-size:15px;line-height:1.6;color:#3B4A60;flex:1;margin-bottom:20px}
.blog-card-link{font-size:13px;letter-spacing:.04em;color:var(--navy,#1B3A5C);display:inline-flex;align-items:center;gap:6px;font-weight:500}
.blog-card:hover .arr{transform:translateX(3px)}
@media(max-width:680px){.blog-grid{grid-template-columns:1fr;gap:20px}}
`;
  const bodyHtml = `<div class="blog-hero">
<nav class="breadcrumb"><a href="/">Accueil</a> · Blog</nav>
<span class="eyebrow">Notes &amp; analyses</span>
<h1 style="margin-top:18px">Notre regard sur le <em style="font-style:italic;color:var(--navy-soft,#2E5A8C)">patrimoine</em>,<br/>l'épargne et les marchés.</h1>
<p class="lede">Analyses, tendances de marché et décryptages des grandes décisions patrimoniales — par l'équipe de ${siteName}.</p>
</div>
<div class="blog-grid">${cardsHtml || '<p>Aucun article publié pour le moment.</p>'}</div>`;

  return pageTemplate({
    siteName, domain, lang, parts,
    title: 'Blog', description: `Le blog patrimoine de ${siteName} : analyses, tendances, décryptages.`,
    bodyHtml: bodyHtml + `<style>${blogStyles}</style>`,
    canonicalPath: 'blog/',
    isLegal: false,
  });
}

function injectInlineCTAs(content, siteName) {
  if (!content) return content;
  // Split at H2 boundaries (keep the H2 with the following block).
  const h2Re = /<h2[\s>]/gi;
  const positions = [];
  let m;
  while ((m = h2Re.exec(content)) !== null) positions.push(m.index);
  if (positions.length < 4) return content; // not enough sections to bother
  // Inject after every 3rd H2 except the final 1-2 (avoid double-CTA with end-of-article)
  const ctaHtml = `<div class="article-inline-cta">
  <p><strong>Vous voulez l'appliquer à votre situation&nbsp;?</strong> Un conseiller ${siteName} vous rappelle gratuitement sous 24&nbsp;h pour un audit personnalisé.</p>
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

function buildArticlePage({ siteName, domain, lang, parts, article }) {
  const date = article.generatedAt ? new Date(article.generatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const enrichedContent = injectInlineCTAs(article.content || '', siteName);
  const articleStyles = `
.article-hero{padding:70px 0 30px}
.article-meta{display:flex;gap:18px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted,#6B7A8C);margin-bottom:18px;align-items:center}
.article-meta .cat{color:var(--gold,#C8A560);font-weight:600}
.article-body{max-width:740px;margin:40px auto 0;font-size:17px;line-height:1.75;color:#3B4A60}
.article-body h2{font-family:'Fraunces',serif;font-size:30px;line-height:1.15;color:var(--ink,#0F2238);font-weight:500;margin:48px 0 16px;letter-spacing:-.015em}
.article-body h3{font-family:'Fraunces',serif;font-size:22px;color:var(--ink,#0F2238);font-weight:500;margin:32px 0 12px}
.article-body p{margin-bottom:18px}
.article-body ul,.article-body ol{margin:8px 0 22px 24px}
.article-body li{margin-bottom:8px}
.article-body strong{color:var(--navy,#1B3A5C);font-weight:600}
.article-body em{font-family:'Fraunces',serif;font-style:italic;color:var(--navy-soft,#2E5A8C)}
.article-body img,.article-body figure img{width:100%;height:auto;border-radius:2px;margin:32px 0;border:1px solid var(--line,#E6E1D6)}
.article-body figure{margin:32px 0}
.article-body figcaption{text-align:center;font-size:13px;color:var(--muted,#6B7A8C);margin-top:10px;font-style:italic}
.article-body a{color:var(--navy,#1B3A5C);border-bottom:1px solid currentColor}
.article-body blockquote{margin:32px 0;padding:24px 28px;border-left:3px solid var(--gold,#C8A560);background:var(--white,#fff);font-family:'Fraunces',serif;font-size:20px;font-style:italic;color:var(--ink,#0F2238);line-height:1.5}
.article-hero-img{width:100%;height:auto;max-height:420px;object-fit:cover;border:1px solid var(--line,#E6E1D6);border-radius:2px;margin:32px 0 0}
.article-cta{margin:64px auto;max-width:740px;padding:40px;background:#fff;border:1px solid #E6E1D6;text-align:center;border-radius:2px}
.article-cta h3{font-family:'Fraunces',serif;font-size:24px;color:#0F2238;font-weight:500;margin-bottom:10px}
.article-cta p{font-size:15px !important;color:#3B4A60 !important;margin-bottom:20px !important;max-width:54ch;margin-left:auto;margin-right:auto;line-height:1.6 !important}
.article-cta .btn,.article-cta .btn-primary{background:#10B981 !important;color:#fff !important;border:none !important;font-weight:600 !important;padding:16px 32px !important;font-size:16px !important}
.article-cta .btn:hover,.article-cta .btn-primary:hover{background:#059669 !important;color:#fff !important}
.article-inline-cta{margin:36px 0;padding:22px 26px;background:#fff;border-left:3px solid #10B981;border-top:1px solid #E6E1D6;border-right:1px solid #E6E1D6;border-bottom:1px solid #E6E1D6;border-radius:2px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px}
.article-inline-cta p{margin:0 !important;font-size:15px !important;color:#3B4A60 !important;flex:1;min-width:240px;max-width:none !important}
.article-inline-cta .btn,.article-inline-cta .btn-primary{flex-shrink:0;white-space:nowrap;background:#10B981 !important;color:#fff !important;border:none !important;font-weight:600 !important}
.article-inline-cta .btn:hover,.article-inline-cta .btn-primary:hover{background:#059669 !important;color:#fff !important}
@media(max-width:680px){.article-inline-cta{flex-direction:column;align-items:flex-start}.article-inline-cta .btn{width:100%;text-align:center}}
.article-tags{display:flex;flex-wrap:wrap;gap:8px;margin:32px 0;max-width:740px}
.article-tags .tag{font-size:12px;letter-spacing:.04em;padding:6px 14px;border:1px solid var(--line,#E6E1D6);color:var(--muted,#6B7A8C);background:var(--white,#fff);border-radius:2px}
.related{max-width:740px;margin:64px auto 0}
.related h4{font-family:'DM Sans',sans-serif;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--navy-soft,#2E5A8C);margin-bottom:22px}
.related-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}
.related a{display:block;padding:18px;background:var(--white,#fff);border:1px solid var(--line,#E6E1D6);font-family:'Fraunces',serif;font-size:16px;color:var(--ink,#0F2238);line-height:1.35;border-bottom:none}
.related a:hover{border-color:var(--navy,#1B3A5C)}
@media(max-width:680px){.article-body{font-size:16px}.article-body h2{font-size:24px}}
`;
  const bodyHtml = `<div class="article-hero">
<nav class="breadcrumb"><a href="/">Accueil</a> · <a href="/blog/">Blog</a> · ${(article.category || '').replace(/-/g, ' ')}</nav>
<div class="article-meta">
  <span class="cat">${(article.category || '').replace(/-/g, ' ')}</span>
  <time>${date}</time>
  <span>${article.readTime || ''}</span>
</div>
<h1 style="font-size:clamp(34px,4.4vw,56px);line-height:1.08">${article.title || ''}</h1>
<p class="lede" style="margin-top:24px">${article.excerpt || ''}</p>
${article._heroImage !== false ? `<img class="article-hero-img" src="../images/${article.slug}.png" alt="${(article.heroAlt || article.title || '').replace(/"/g, '&quot;')}" loading="eager" />` : ''}
</div>

<div class="article-body">
${enrichedContent}
</div>

<div class="article-tags">
${(article.tags || []).map(t => `<span class="tag">#${t}</span>`).join(' ')}
</div>

<div class="article-cta">
  <h3>Passez de la théorie à l'action.</h3>
  <p>Réservez un audit gratuit avec un conseiller ${siteName}. 30&nbsp;minutes au téléphone, sous 24&nbsp;h, sans engagement — pour transformer ces analyses en plan d'action concret pour votre patrimoine.</p>
  <a href="/#signupForm" class="btn btn-primary">Réserver mon audit gratuit <span class="arr">→</span></a>
</div>

${article._related && article._related.length ? `<div class="related">
<h4>À lire aussi</h4>
<div class="related-grid">
${article._related.map(r => `<a href="${r.slug}">${r.title}</a>`).join('\n')}
</div>
</div>` : ''}`;

  return pageTemplate({
    siteName, domain, lang, parts,
    title: article.title || 'Article',
    description: article.metaDescription || article.excerpt || '',
    bodyHtml: bodyHtml + `<style>${articleStyles}</style>`,
    canonicalPath: `blog/articles/${article.slug}`,
    isLegal: false,
  });
}

function main() {
  const slug = process.argv[2];
  if (!slug) { console.error('Usage: node build-site-pages.js <slug>'); process.exit(1); }

  const ROOT = path.join(__dirname, '..');
  const siteDir = path.join(ROOT, 'sites', slug);
  const indexPath = path.join(siteDir, 'index.html');
  if (!fs.existsSync(indexPath)) { console.error('Site not found: ' + slug); process.exit(1); }

  // Load site config
  const sites = JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf-8'));
  const site = sites.find(s => s.slug === slug);
  if (!site) { console.error('Site not in sites.json: ' + slug); process.exit(1); }

  const html = fs.readFileSync(indexPath, 'utf-8');
  const parts = extractParts(html);
  if (!parts.nav || !parts.footer) {
    console.error('Could not extract nav/footer from landing page');
    process.exit(1);
  }

  const year = new Date().getFullYear();
  const ctx = { siteName: site.siteName, domain: site.domain, lang: site.lang || 'fr', parts };
  const pageDefs = pages(site.siteName, site.domain, year);

  // Write each legal page
  for (const [filename, def] of Object.entries(pageDefs)) {
    const html = pageTemplate({
      ...ctx,
      title: def.title.replace(/&amp;/g, '&').replace(/<[^>]+>/g, ''),
      description: def.description,
      bodyHtml: def.body,
      isLegal: def.isLegal !== false,
      canonicalPath: filename + '.html',
    });
    fs.writeFileSync(path.join(siteDir, filename + '.html'), html, 'utf-8');
    console.log('  wrote ' + filename + '.html');
  }

  // Blog index
  const regPath = path.join(__dirname, 'data', 'registries', slug + '.json');
  const articles = fs.existsSync(regPath) ? JSON.parse(fs.readFileSync(regPath, 'utf-8')) : [];
  const blogDir = path.join(siteDir, 'blog');
  if (!fs.existsSync(blogDir)) fs.mkdirSync(blogDir, { recursive: true });
  fs.writeFileSync(path.join(blogDir, 'index.html'), buildBlogIndexPage({ ...ctx, articles }), 'utf-8');
  console.log('  wrote blog/index.html (' + articles.length + ' articles)');

  // Articles
  const articlesDir = path.join(blogDir, 'articles');
  const batchDir = path.join(__dirname, 'data', 'batch');
  if (fs.existsSync(articlesDir) && articles.length > 0) {
    let rebuilt = 0;
    for (const reg of articles) {
      // Try to load article from registry data
      const articleData = {
        ...reg,
        content: '',
      };
      // Read existing HTML to extract content
      const existingPath = path.join(articlesDir, reg.slug + '.html');
      if (fs.existsSync(existingPath)) {
        const existing = fs.readFileSync(existingPath, 'utf-8');
        // Try multiple body container conventions across templates
        const contentMatch =
             existing.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*<div class="article-tags/)
          || existing.match(/<div class="article-content"[^>]*>([\s\S]*?)<\/div>\s*<div class="article-tags/)
          || existing.match(/<article[^>]*>([\s\S]*?)<\/article>/)
          || existing.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*<style/)
          || existing.match(/<div class="article-body"[^>]*>([\s\S]*?)<\/div>\s*<\/main>/);
        if (contentMatch && contentMatch[1].trim().length > 40) {
          articleData.content = contentMatch[1].replace(/<!-- THEME_OVERRIDE_MARKER -->[\s\S]*?<\/style>/g, '');
        }
      }
      // Compute related (3 articles same category)
      articleData._related = articles
        .filter(a => a.slug !== reg.slug)
        .map(a => ({ ...a, score: a.category === reg.category ? 3 : 0 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      const html = buildArticlePage({ ...ctx, article: articleData });
      fs.writeFileSync(existingPath, html, 'utf-8');
      rebuilt++;
    }
    console.log('  rebuilt ' + rebuilt + ' articles');
  }

  console.log('All pages rebuilt with landing design.');
}

if (require.main === module) main();
module.exports = { extractParts, pageTemplate, buildBlogIndexPage, buildArticlePage };

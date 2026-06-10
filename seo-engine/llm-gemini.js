// Free LLM article generator — Gemini primary, Mistral/Groq fallback chain
// Quotas (April 2026):
//   Gemini 2.0 Flash: 15 RPM, 1500 RPD free
//   Mistral large-latest: 1 RPS, 1B tokens/month free (phone-verified)
//   Groq llama-3.3-70b-versatile: 30 RPM, 1000 RPD free
require('dotenv').config();
const https = require('https');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

function postJson({ hostname, path, headers, body }) {
  return new Promise((resolve, reject) => {
    const buf = Buffer.from(body);
    const req = https.request({
      hostname, path, method: 'POST',
      headers: { ...headers, 'Content-Length': buf.length },
    }, (res) => {
      const chunks = [];
      res.on('data', (d) => chunks.push(d));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve({ status: res.statusCode, text });
      });
    });
    req.on('error', reject);
    req.write(buf);
    req.end();
  });
}

function extractJson(text) {
  // Strip markdown fences
  text = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON object found in LLM output');
  return JSON.parse(match[0]);
}

function buildPrompt(siteConfig, newsItem) {
  const cat = newsItem.category === 'crypto' ? 'crypto monnaies'
    : newsItem.category === 'ia' ? 'intelligence artificielle'
    : 'investissement';

  // Randomize article length and section count to look natural to Google
  const profiles = [
    { words: '800-1200', sections: 4, perSection: '200-300' },
    { words: '1200-1800', sections: 5, perSection: '250-350' },
    { words: '1800-2500', sections: 6, perSection: '300-400' },
    { words: '2500-3200', sections: 7, perSection: '350-450' },
    { words: '3000-3500', sections: 8, perSection: '375-440' },
  ];
  const profile = profiles[Math.floor(Math.random() * profiles.length)];
  const sectionPlaceholders = Array.from({ length: profile.sections - 1 }, (_, i) =>
    `    {"title": "Titre H2 section ${i + 2}", "content": "<p>...</p>"}`
  ).join(',\n');

  return `Tu es un journaliste tech/finance pour le blog français de "${siteConfig.siteName}" (niche : ${siteConfig.niche}).
Le produit promu sur ce site est : ${siteConfig.productPitch}.

Génère un article SEO de ${profile.words} mots en français sur cette actualité réelle :
TITRE SOURCE : ${newsItem.title}
RÉSUMÉ : ${(newsItem.summary || newsItem.title).slice(0, 500)}
CATÉGORIE : ${cat}
SOURCE : ${newsItem.source || 'actualité du jour'}

Réponds UNIQUEMENT avec ce JSON valide (aucun texte avant/après, pas de markdown) :
{
  "slug": "slug-court-en-francais-sans-accents-2026",
  "title": "Titre accrocheur 50-70 caracteres",
  "metaDescription": "Description SEO 150 caracteres max",
  "category": "${cat}",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "heroAlt": "Description courte image hero pour alt text",
  "imageQueries": {
    "hero": "english pexels search query 4-6 words",
    "inline1": "english pexels query 3-5 words",
    "inline2": "english pexels query 3-5 words",
    "inline3": "english pexels query 3-5 words"
  },
  "sections": [
    {"title": "Titre H2 section 1", "content": "<p>HTML ${profile.perSection} mots avec <strong>, <em>, <ul><li>...</p>"},
${sectionPlaceholders},
    {"title": "Conclusion", "content": "<p>...</p>"}
  ]
}

REGLES STRICTES :
- Francais journalistique haute qualite, ton naturel et varie (pas robotique)
- Faits reels, chiffres precis, analyse approfondie, opinions argumentees
- Integre subtilement la pertinence pour ${siteConfig.niche} sans publicite directe
- ${profile.sections} sections totales, ${profile.perSection} mots par section
- Varie le style : certaines phrases courtes, d'autres longues. Utilise des questions rhetoriques, des analogies, des citations fictives d'experts
- HTML uniquement dans content : <p>, <strong>, <em>, <ul><li>, <blockquote>
- imageQueries en ANGLAIS, termes visuels concrets et tres specifiques
- slug court (max 60 chars), kebab-case, sans accents, finissant par -2026
- AUCUN markdown, UNIQUEMENT JSON valide`;
}

// === GEMINI ===
// Tries multiple Gemini models in order — when one is overloaded (503), fall through to the next.
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash-lite'];

async function callGemini(siteConfig, newsItem) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY missing');
  const body = JSON.stringify({
    contents: [{ parts: [{ text: buildPrompt(siteConfig, newsItem) }] }],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
  });
  const errors = [];
  for (const model of GEMINI_MODELS) {
    const { status, text } = await postJson({
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (status === 200) {
      const data = JSON.parse(text);
      const out = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!out) { errors.push(`${model}: empty response`); continue; }
      try { return extractJson(out); }
      catch (e) { errors.push(`${model}: JSON parse error: ${e.message}`); continue; }
    }
    // Keep trying other models on 429 (quota) or 503 (overload)
    errors.push(`${model}: ${status} ${text.slice(0, 100)}`);
    if (status !== 429 && status !== 503 && status !== 500) break;
  }
  throw new Error(`All Gemini models failed: ${errors.join(' | ')}`);
}

// === MISTRAL ===
async function callMistral(siteConfig, newsItem) {
  if (!MISTRAL_API_KEY) throw new Error('MISTRAL_API_KEY missing');
  const body = JSON.stringify({
    model: 'mistral-large-latest',
    messages: [{ role: 'user', content: buildPrompt(siteConfig, newsItem) }],
    temperature: 0.7,
    response_format: { type: 'json_object' },
  });
  const { status, text } = await postJson({
    hostname: 'api.mistral.ai',
    path: '/v1/chat/completions',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${MISTRAL_API_KEY}` },
    body,
  });
  if (status !== 200) throw new Error(`Mistral ${status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  const out = data.choices?.[0]?.message?.content;
  if (!out) throw new Error('Mistral empty response');
  return extractJson(out);
}

// === GROQ ===
async function callGroq(siteConfig, newsItem) {
  if (!GROQ_API_KEY) throw new Error('GROQ_API_KEY missing');
  const body = JSON.stringify({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: buildPrompt(siteConfig, newsItem) }],
    temperature: 0.7,
    response_format: { type: 'json_object' },
  });
  const { status, text } = await postJson({
    hostname: 'api.groq.com',
    path: '/openai/v1/chat/completions',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_API_KEY}` },
    body,
  });
  if (status !== 200) throw new Error(`Groq ${status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  const out = data.choices?.[0]?.message?.content;
  if (!out) throw new Error('Groq empty response');
  return extractJson(out);
}

// === CHAIN WITH FALLBACK ===
async function generateArticle(siteConfig, newsItem) {
  const providers = [
    { name: 'Gemini', fn: callGemini, available: !!GEMINI_API_KEY },
    { name: 'Mistral', fn: callMistral, available: !!MISTRAL_API_KEY },
    { name: 'Groq', fn: callGroq, available: !!GROQ_API_KEY },
  ].filter(p => p.available);

  if (providers.length === 0) {
    throw new Error('No LLM API key set. Set at least GEMINI_API_KEY in .env');
  }

  const errors = [];
  for (const provider of providers) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`  [LLM] Trying ${provider.name} (attempt ${attempt}/2)...`);
        const article = await provider.fn(siteConfig, newsItem);
        if (!article.slug || !article.title || !article.sections) {
          throw new Error('Invalid article structure (missing slug/title/sections)');
        }
        console.log(`  [LLM] ${provider.name} OK: ${article.slug}`);
        return { ...article, _generatedBy: provider.name };
      } catch (err) {
        const msg = `${provider.name} attempt ${attempt}: ${err.message}`;
        console.log(`  [LLM] ${msg}`);
        errors.push(msg);
        // Wait before retry (exponential backoff)
        await new Promise(r => setTimeout(r, attempt * 2000));
      }
    }
  }
  throw new Error(`All LLM providers failed:\n${errors.join('\n')}`);
}

// === CORNERSTONE ARTICLES (high-value, intent-driven, 3000-4000 words) ===
function buildCornerstonePrompt(siteConfig, topic) {
  const secondary = (topic.secondaryKeywords || []).join(', ');
  return `Tu es un consultant senior et journaliste SEO pour le blog français de "${siteConfig.siteName}" (${siteConfig.domain}).
Le produit promu sur ce site est : ${siteConfig.productPitch}.

Tu vas écrire un article CORNERSTONE SEO de 3000-4000 mots en français, qualité magazine business (style Les Echos, Maddyness, Le Figaro Économie). Pas un article de news, mais un GUIDE de référence qui doit rester pertinent 12 mois.

=== SUJET ===
Titre : ${topic.title}
Mot-clé principal cible : "${topic.primaryKeyword}"
Mots-clés secondaires (à intégrer naturellement) : ${secondary}
Angle de l'article : ${topic.angle}
Intention de recherche : ${topic.userIntent}
Catégorie : ${topic.category}

=== STRUCTURE OBLIGATOIRE ===

1. Introduction (200-250 mots) : pose le problème concret, donne un chiffre choc ou une statistique réelle, promet la valeur de l'article. Pas de "Dans cet article nous allons voir..."

2. 7 à 9 sections H2 thématiques (350-450 mots chacune). Chaque section :
   - Titre H2 clair contenant un mot-clé naturellement
   - 2-3 sous-sections H3 quand pertinent (utilise <h3>)
   - Contenu dense : exemples chiffrés concrets, cas réels, citations d'experts fictives mais crédibles (avec nom + fonction)
   - Au moins UNE liste à puces <ul><li> ou liste numérotée <ol><li> par section
   - Au moins UN <blockquote> ou un encadré utile dans tout l'article
   - Si la section s'y prête : tableau HTML <table><thead><tr><th>...</th></tr></thead><tbody>... pour comparaisons/chiffres

3. Section FAQ (8 questions H3) — questions réelles que les lecteurs se posent (utiles pour Google Featured Snippets)

4. Conclusion (200-300 mots) : récapitule, ouvre sur l'action, mentionne ${siteConfig.siteName} et lie naturellement vers /candidature/ avec ancre <a href="/candidature/">

=== EXIGENCES SEO & E-E-A-T ===

- Densité du mot-clé principal : naturellement présent dans le H1, dans 3-4 H2, dans l'intro et la conclusion, et 5-8 fois dans le corps (densité 1-2%). Sans bourrer.
- Mots-clés secondaires : chacun apparaît 2-3 fois dans l'article, dans des contextes différents
- Voix active majoritaire, phrases variées (8 à 25 mots), ton expert mais accessible
- Cite des données chiffrées plausibles (taux, montants, pourcentages, années) — invente si nécessaire mais reste réaliste
- Mentionne au moins 3 outils, marques ou références concrètes (Stripe, Wise, Companies House, HMRC, Meta Ads Library, AliExpress, etc.)
- Author tone : journaliste qui maîtrise le sujet, pas un robot enthousiaste. Évite : "découvrez", "incroyable", "fou", "magnifique", "il suffit de"
- Ajoute au moins 2 liens internes contextuels vers d'autres pages : /candidature/, / (homepage avec ancre #services, #methode, #faq)
- Termine chaque article par une CTA-section : <p style="..."> ou <div class="cornerstone-cta"> avec un appel à action vers /candidature/

=== FORMAT DE SORTIE STRICT ===

Réponds UNIQUEMENT avec ce JSON valide (aucun texte avant/après, pas de markdown fences) :

{
  "slug": "${topic.slug}",
  "title": "${topic.title}",
  "metaDescription": "Meta description SEO 150-155 caractères, contient le mot-clé principal, donne envie de cliquer",
  "category": "${topic.category}",
  "tags": ["${topic.primaryKeyword}", "tag2", "tag3", "tag4", "tag5", "tag6"],
  "heroAlt": "Description alt text de l'image hero (en français)",
  "imageQueries": {
    "hero": "english pexels search query 4-6 words specific to topic",
    "inline1": "english pexels query 3-5 words",
    "inline2": "english pexels query 3-5 words",
    "inline3": "english pexels query 3-5 words"
  },
  "sections": [
    {"title": "Intro (H2 du sujet)", "content": "<p>Introduction 200-250 mots...</p>"},
    {"title": "Titre H2 section 2", "content": "<p>...</p><h3>Sous-titre</h3><p>...</p><ul><li>...</li></ul>"},
    {"title": "Titre H2 section 3", "content": "<p>...</p><table>...</table>"},
    {"title": "Titre H2 section 4", "content": "<p>...</p><blockquote>Citation experte</blockquote><p>...</p>"},
    {"title": "Titre H2 section 5", "content": "<p>...</p>"},
    {"title": "Titre H2 section 6", "content": "<p>...</p>"},
    {"title": "Titre H2 section 7", "content": "<p>...</p>"},
    {"title": "Questions fréquentes", "content": "<h3>Question 1 ?</h3><p>Réponse 80-120 mots...</p><h3>Question 2 ?</h3><p>...</p><h3>Question 3 ?</h3><p>...</p><h3>Question 4 ?</h3><p>...</p><h3>Question 5 ?</h3><p>...</p><h3>Question 6 ?</h3><p>...</p><h3>Question 7 ?</h3><p>...</p><h3>Question 8 ?</h3><p>...</p>"},
    {"title": "Conclusion", "content": "<p>Récap + ouverture vers <a href=\"/candidature/\">${siteConfig.siteName}</a>...</p><div class=\"cornerstone-cta\" style=\"margin-top:32px;padding:24px;background:var(--bg-alt,#F7F5F0);border-radius:12px;text-align:center\"><p style=\"margin:0 0 16px;font-size:17px;color:var(--fg,#0E0E10)\">Prêt à <strong>ouvrir votre boutique</strong> ?</p><a href=\"/candidature/\" style=\"display:inline-block;background:var(--shopify,#1A8917);color:#fff;padding:14px 28px;border-radius:10px;font-weight:600;text-decoration:none\">Évaluer mon profil →</a></div>"}
  ],
  "faqJsonLd": [
    {"q": "Question 1 ?", "a": "Réponse courte 50-80 mots"},
    {"q": "Question 2 ?", "a": "Réponse courte"},
    {"q": "Question 3 ?", "a": "Réponse courte"},
    {"q": "Question 4 ?", "a": "Réponse courte"}
  ]
}

VALIDATION FINALE — vérifie avant de répondre :
- Total mots toutes sections ≥ 3000 (vise 3500)
- ${topic.primaryKeyword} apparaît dans le H1 (title), au moins 2 H2, intro, conclusion
- 7+ sections + section FAQ + conclusion CTA = 9+ items dans "sections"
- AUCUN markdown, AUCUN texte hors JSON, JSON parsable strictement`;
}

async function callGeminiCornerstone(siteConfig, topic) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY missing');
  const body = JSON.stringify({
    contents: [{ parts: [{ text: buildCornerstonePrompt(siteConfig, topic) }] }],
    generationConfig: { temperature: 0.65, maxOutputTokens: 16384, topP: 0.95 },
  });

  for (const model of GEMINI_MODELS) {
    try {
      const res = await postJson({
        hostname: 'generativelanguage.googleapis.com',
        path: `/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.status !== 200) {
        console.log(`  [LLM] ${model} status ${res.status}, trying next…`);
        continue;
      }
      const data = JSON.parse(res.text);
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) { console.log(`  [LLM] ${model} returned empty, trying next…`); continue; }
      return { ...extractJson(text), _model: model };
    } catch (err) {
      console.log(`  [LLM] ${model} error: ${err.message.slice(0, 100)}, trying next…`);
    }
  }
  throw new Error('All Gemini models failed on cornerstone');
}

async function generateCornerstone(siteConfig, topic) {
  console.log(`  [Cornerstone] "${topic.title}" (${topic.primaryKeyword})`);
  const article = await callGeminiCornerstone(siteConfig, topic);
  if (!article.slug || !article.title || !article.sections || article.sections.length < 7) {
    throw new Error(`Invalid cornerstone structure: slug=${!!article.slug}, sections=${article.sections?.length}`);
  }
  return { ...article, _generatedBy: 'Gemini-Cornerstone', _isCornerstone: true };
}

// ============================================================================
// Money page (buyer-intent) — comparatifs / avis / guides de décision
// Structured output focused on conversion, not on news.
// ============================================================================

function buildMoneyPagePrompt(siteConfig, topic) {
  const competitorsBlock = (topic.competitors && topic.competitors.length)
    ? `Concurrents à citer nommément (factuellement, sans diffamation) : ${topic.competitors.join(', ')}.`
    : 'Aucun concurrent spécifique à citer — reste sur les notions génériques.';
  const intentBlock = {
    comparison: "L'utilisateur compare 2 options et veut savoir laquelle choisir. Sois tranchant : nomme un vainqueur clair en intro et explique pourquoi. Le verdict doit arriver dans les 3 premières sections.",
    review: "L'utilisateur considère un service spécifique. Donne un avis honnête : forces, faiblesses, à qui ça convient, à qui ça ne convient pas. Note finale chiffrée (ex : 7/10).",
    decision: "L'utilisateur hésite entre 2-3 voies. Aide-le à trancher selon son profil. Tableau de décision concret.",
    "how-to": "L'utilisateur veut une procédure actionnable étape par étape. Donne les étapes numérotées, les pièges à éviter, les chiffres concrets.",
    investigation: "L'utilisateur veut comprendre ce qu'on lui cache. Sois investigatif : chiffres précis, exemples chiffrés, ce qui surprend.",
    outcome: "L'utilisateur a un objectif chiffré et veut savoir quelle stratégie l'atteint. Donne 3-5 stratégies avec rendements simulés et leur trade-off."
  }[topic.intent] || "Réponds clairement à l'intention de l'utilisateur.";

  return `Tu es un journaliste financier français senior qui écrit pour ${siteConfig.siteName} (${siteConfig.domain}). ${siteConfig.siteName} est un agent IA qui ${siteConfig.productPitch || 'optimise les placements de ses clients'}.

INTENTION UTILISATEUR : ${topic.intent}
${intentBlock}

SUJET : ${topic.title}
Mot-clé principal : "${topic.primaryKeyword}"
Mots-clés secondaires : ${(topic.secondaryKeywords || []).join(', ')}
${competitorsBlock}

CONTRAINTES DE STYLE
- Français professionnel, ton journalistique, pas de marketing creux
- Tu cites des chiffres concrets (frais en %, rendements, tickets d'entrée en €) — invente des plages réalistes 2026 basées sur ta connaissance du marché français
- Tu parles à un Français qui veut prendre une décision financière, pas à un lecteur de news
- Tu peux nommer ${siteConfig.siteName} comme alternative quand c'est pertinent (max 2 fois dans le corps) — mais le ton reste celui d'un observateur indépendant
- Pas de fausses promesses de rendement, pas de "garanti", pas de "sans risque"
- Sois tranchant et opinion-driven : un comparatif sans verdict est un comparatif raté

LONGUEUR : 2500-3500 mots de contenu utile (hors balisage HTML)

STRUCTURE OBLIGATOIRE — réponds en JSON pur uniquement, sans markdown ni \`\`\` :

{
  "slug": "${topic.slug}",
  "title": "Le titre H1 final, accrocheur, ≤ 70 caractères",
  "metaTitle": "Titre SEO ≤ 60 caractères incluant le mot-clé principal",
  "metaDescription": "Meta description ≤ 155 caractères qui donne le verdict d'une phrase",
  "tldr": "2-3 phrases qui résument le verdict en haut de page. Mention explicite du gagnant si comparatif.",
  "comparisonTable": [
    { "criterion": "Frais annuels", "leftLabel": "Yomoni", "leftValue": "1,6 %", "rightLabel": "Nalo", "rightValue": "1,55 %", "winner": "right" }
    // 6-10 lignes pour comparison/review/decision ; tableau vide [] pour how-to/investigation/outcome
  ],
  "sections": [
    { "title": "Titre H2 de section", "content": "<p>Contenu HTML…</p><ul><li>…</li></ul>" }
    // 8-12 sections. Première = intro avec verdict TL;DR. Dernière = verdict détaillé.
    // Contenu HTML brut autorisé : <p>, <ul>, <ol>, <li>, <strong>, <em>, <h3>, <blockquote>, <table><tr><td>
  ],
  "prosCons": {
    "left": { "label": "Yomoni", "pros": ["3-5 points forts concrets"], "cons": ["3-5 faiblesses honnêtes"] },
    "right": { "label": "Nalo", "pros": ["…"], "cons": ["…"] }
    // Si pas de comparaison binaire (how-to, investigation), mets juste { "left": null, "right": null }
  },
  "verdict": {
    "winner": "left" ou "right" ou null si non comparatif,
    "winnerLabel": "Yomoni" si comparatif, sinon null,
    "recommendation": "1 paragraphe (3-5 phrases) qui tranche et dit à qui ça convient",
    "rating": null ou un objet { "left": 7.5, "right": 8.0 } pour les comparatifs/avis
  },
  "faq": [
    { "question": "Question fréquente courte", "answer": "Réponse concise en 2-3 phrases" }
    // 5-7 questions ciblant des recherches "People Also Ask" Google
  ],
  "imageQueries": {
    "hero": "requête Pexels pour image hero (ex: 'french investor laptop savings')",
    "inline1": "requête pour 2ème image",
    "inline2": "requête pour 3ème image"
  },
  "tags": ["3-5 tags courts", "lowercase", "avec-tirets"],
  "category": "${topic.category || 'comparatifs'}"
}

RAPPEL : JSON pur, pas de \`\`\` autour. ${topic.intent === 'comparison' || topic.intent === 'review' ? 'Le verdict doit être net.' : 'Sois utile au lecteur, pas neutre.'}`;
}

async function callGeminiMoneyPage(siteConfig, topic) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY missing');
  const body = JSON.stringify({
    contents: [{ parts: [{ text: buildMoneyPagePrompt(siteConfig, topic) }] }],
    generationConfig: { temperature: 0.6, maxOutputTokens: 16384, topP: 0.95 },
  });

  for (const model of GEMINI_MODELS) {
    try {
      const res = await postJson({
        hostname: 'generativelanguage.googleapis.com',
        path: `/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.status !== 200) {
        console.log(`  [LLM] ${model} status ${res.status}, trying next…`);
        continue;
      }
      const data = JSON.parse(res.text);
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) { console.log(`  [LLM] ${model} returned empty, trying next…`); continue; }
      return { ...extractJson(text), _model: model };
    } catch (err) {
      console.log(`  [LLM] ${model} error: ${err.message.slice(0, 100)}, trying next…`);
    }
  }
  throw new Error('All Gemini models failed on money page');
}

async function generateMoneyPage(siteConfig, topic) {
  console.log(`  [MoneyPage] "${topic.title}" (${topic.primaryKeyword})`);
  const page = await callGeminiMoneyPage(siteConfig, topic);
  if (!page.slug || !page.title || !page.sections || page.sections.length < 6) {
    throw new Error(`Invalid money page structure: slug=${!!page.slug}, sections=${page.sections?.length}`);
  }
  return { ...page, _generatedBy: 'Gemini-MoneyPage' };
}

module.exports = { generateArticle, generateCornerstone, generateMoneyPage, callGemini, callMistral, callGroq };

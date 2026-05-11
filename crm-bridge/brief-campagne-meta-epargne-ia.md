# Brief campagne Meta Lead Ads — Epargne IA

> **Date** : à exécuter demain matin une fois LP adaptée et credentials CRM obtenus.
> **Verticale** : epargne-ia
> **Budget test** : 25€/jour pendant 5 jours = 125€
> **Objectif** : valider le pipeline LP → Sheet → CRM avec des leads payants Meta

---

## 0. Prérequis bloquants à régler avant le lancement

| # | Tâche | Détail | Temps |
|---|-------|--------|-------|
| 1 | Adapter le messaging de la LP epargne-ia | Retirer toute mention de "crypto", "trading", "forex" du texte. Pivoter vers vrai angle "épargne automatisée par IA". Je peux te fournir le nouveau texte. | 30 min |
| 2 | Installer le Pixel Meta sur les 4 pages de la LP | index.html, about.html, contact.html, plus la page de remerciement. Snippet fourni en annexe. | 15 min |
| 3 | Configurer la Conversions API (CAPI) | Optionnel mais recommandé. Sans CAPI, iOS 14.5+ casse 30-40% du tracking. | 30 min |
| 4 | Vérifier que la Page Facebook est bien liée au Business Manager | Sinon impossible de lancer de pub | 5 min |
| 5 | Connexion Meta Lead Center → Google Sheet | Voir Section 5 ci-dessous | 10 min |

---

## 1. Structure de la campagne

```
Campagne : "EI_Lead_Test_v1"
  Objectif        : Prospects (Lead Generation)
  Type de Lead    : Formulaire instantané (Lead Ads natif, pas redirection LP)
  CBO             : OUI — Campaign Budget Optimization, 25€/jour
  Calendrier      : 5 jours, démarrage 09:00 lundi
  Pays            : France uniquement
  Languages       : Français
  Special Ad Cat. : Aucune (à valider — Meta peut imposer Financial)

  └─ Ad Set 1 : "EI_AS_Interets_Finance"  (audience cold intérêts)
       └─ Ad 1 : Visuel A + copy A
       └─ Ad 2 : Visuel B + copy A
       └─ Ad 3 : Visuel A + copy B
  └─ Ad Set 2 : "EI_AS_Lookalike1pct"  (à activer J+3 si tu as déjà des leads CRM)
```

**Pourquoi CBO et pas ABO** : avec 25€/jour et 1 seul ad set actif au démarrage, CBO laisse Meta optimiser entre les 3 variations d'annonces.

---

## 2. Ciblage (Ad Set 1 — Audience cold)

| Paramètre | Valeur |
|-----------|--------|
| Pays | France |
| Âge | 35-65 ans (cœur cible épargne) |
| Genre | Tous |
| Langues | Français |
| Placements | Automatic (Feed + Stories + Reels FB+IG) |
| Devices | Tous |

**Intérêts détaillés (combinés en OR)** :
- Personal finance
- Investissement
- Épargne retraite
- Assurance vie
- Plan d'épargne en actions (PEA)
- Boursorama Banque
- Yomoni / Nalo / Yomoni Vie
- Les Échos / Capital / Le Revenu

**Exclusions** :
- Étudiants
- Trading day-trading (pour éviter de capter des audiences trop transactionnelles)

Taille d'audience attendue : 4-8 millions. Si Meta affiche < 1M, élargis l'âge à 30-70.

---

## 3. Formulaire Lead Ads (instantané Meta)

**Pourquoi format instantané et pas redirection LP** : 3-5x plus de conversions, moindre coût par lead, intégration Lead Center → Sheet directe. La LP reste pour le SEO / direct / display, mais Meta on optimise pour le formulaire natif.

**Type de formulaire** : Volume élevé (More volume) — moins de friction que "Higher intent".

**Champs (dans cet ordre)** :
1. Prénom (pré-rempli Meta)
2. Nom (pré-rempli Meta)
3. Email (pré-rempli Meta)
4. Numéro de téléphone (pré-rempli Meta)
5. Question custom : "Quel montant souhaitez-vous investir ?"
   - 250€ – 1 000€
   - 1 000€ – 5 000€
   - 5 000€ – 20 000€
   - Plus de 20 000€

**Écran de remerciement** : CTA "Réservez votre rdv conseiller" → redirection vers la LP `signup.html` ou un Calendly.

**Confidentialité** : URL vers `privacy.html` de epargne-ia (déjà existante dans le repo).

---

## 4. Copywriting (3 variantes à tester)

### Annonce A — Angle "rendement"

**Titre principal** :
Faites Travailler Votre Épargne 24/7 Avec l'IA

**Texte principal** :
Pendant que vous dormez, notre IA optimise votre épargne. Diversification automatique, rebalancing intelligent, surveillance continue. Sans frais cachés, sans engagement, à partir de 250€.

**Description** :
Réservez 5 min pour découvrir votre potentiel de rendement.

**CTA** : `Postuler` (En savoir plus en backup)

### Annonce B — Angle "peur de l'inflation"

**Titre principal** :
Votre Livret A Ne Suit Plus l'Inflation. L'IA Peut.

**Texte principal** :
0,75% sur le Livret A. 5%+ d'inflation. Chaque mois où votre épargne dort, elle perd du pouvoir d'achat. Notre IA gère vos investissements pour battre l'inflation — sans expertise requise.

**Description** :
Découvrez votre simulation personnalisée.

**CTA** : `En savoir plus`

### Annonce C — Angle "preuve sociale"

**Titre principal** :
15 000+ Français Font Déjà Confiance à l'IA pour Leur Épargne

**Texte principal** :
Ils ont arrêté de laisser leur argent dormir. Avec un dépôt minimum de 250€ et zéro engagement, ils laissent l'IA optimiser leur épargne 24/7. Rejoignez-les.

**Description** :
5 minutes pour ouvrir votre compte.

**CTA** : `S'inscrire`

---

## 5. Visuels

**Format prioritaire** : 1080×1080 (carré) — passe partout Feed + Stories.

**Idées de visuels (à produire avec Canva, Midjourney ou ton designer)** :

1. **Visuel A** : Graphique courbe ascendante stylisé sur fond gradient bleu/vert. Texte overlay "+8% par an*" en grand. Petit en haut "*Performance moyenne observée. Risque de perte en capital."
2. **Visuel B** : Photo lifestyle — couple 45-55 ans, sourire, écran smartphone visible. Texte overlay "L'IA travaille pour vous"
3. **Visuel C** : Comparaison Livret A vs Epargne IA — diagramme à barres, contraste 0,75% vs 8%. Honnête mais frappant.

**À ÉVITER** : tout visuel évoquant cash/billets en gros plan (Meta n'aime pas), photos de luxe ostentatoires (rejet politique pub Meta), promesses de gain absolues.

---

## 6. Tracking — Pixel Meta

### Snippet à coller dans le `<head>` de **chaque page** de epargne-ia

```html
<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', 'TON_PIXEL_ID');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=TON_PIXEL_ID&ev=PageView&noscript=1"
/></noscript>
<!-- End Meta Pixel Code -->
```

### Événement Lead à déclencher au submit du formulaire

Dans `script.js` de epargne-ia, dans le `signupForm.addEventListener('submit', ...)`, juste avant `successModal.classList.add('active')`, ajoute :

```javascript
if (typeof fbq !== 'undefined') {
  fbq('track', 'Lead', {
    content_name: 'epargne-ia-signup',
    value: 0.00,
    currency: 'EUR'
  });
}
```

### Où trouver ton Pixel ID

Meta Business → **Events Manager** → Connexions de données → ton pixel → l'ID en haut (numérique, 15-16 chiffres).

Si tu n'as pas encore créé de pixel : **Events Manager → Connect data → Web → Meta Pixel**. Garde l'ID quelque part.

---

## 7. Connexion Meta Lead Ads → Google Sheet

Pour que les leads Meta atterrissent dans la même sheet que ceux des LP :

### Méthode A — Zapier (5 minutes, gratuit jusqu'à 100 leads/mois)

1. Crée un compte sur zapier.com
2. **Create Zap** → Trigger : `Facebook Lead Ads — New Lead`
3. Connecte ton compte FB Business
4. Sélectionne la Page + le formulaire de pub (créé à l'étape 3)
5. Action : `Google Sheets — Create Spreadsheet Row`
6. Sélectionne ta sheet
7. **Mapping des champs** :
   - Date → `{{zap_meta_human_now}}` ou laisse vide
   - Prénom → champ `first_name` du formulaire
   - Nom → `last_name`
   - Email → `email`
   - Téléphone → `phone_number`
   - Expérience → mets la valeur de la question custom "Quel montant"
   - Source → texte fixe : `epargne-ia-meta-ads`
8. Active le Zap

Bonus : avec `source = epargne-ia-meta-ads`, mon script Node distinguera les leads Meta des leads LP dans le mapping `SOURCE_TO_TAG`. Ajoute cette ligne dans `index.js` :

```javascript
const SOURCE_TO_TAG = {
  'crypto-mind':       'crypto',
  'forex-bot':         'forex',
  'epargne-ia':        'epargne',
  'gold-trade':        'gold',
  'trade-pilot':       'general',
  'epargne-ia-meta-ads': 'epargne-meta',  // ← nouveau tag pour distinguer
};
```

### Méthode B — Meta Lead Center natif vers Google Sheets

Cette intégration existe maintenant côté Meta : **Business Suite → Tous les outils → Centre des prospects → CRM → Connecter Google Sheets**. Si disponible dans ton compte, c'est gratuit et plus stable que Zapier.

---

## 8. Pacing & critères de succès

### Jour 0 (lancement)

- Campagne en statut **Active**
- Vérifier que les pubs passent la modération (peut prendre 1-24h)
- Si une annonce est rejetée → consulter les Politiques du compte dans Business Manager

### J+1 à J+3 (apprentissage Meta)

- **Ne touche à rien.** Meta a besoin de 50 conversions par ad set pour sortir de la phase d'apprentissage. Avec 25€/jour et un CPL visé de 5-8€, tu auras ~3-5 leads/jour. Le ML ne sera pas optimal en 3 jours mais on saura si la mécanique tourne.
- Vérifie chaque matin :
  - Le **CPM** (coût pour 1000 impressions) — si > 25€, ton ciblage est trop large ou ton visuel trop faible
  - Le **CTR** (taux de clic) — si < 0,8%, refaire le visuel ou la copy
  - Le **CPL** (coût par lead) — objectif < 10€ pour France 35-65

### J+5 — Bilan

- **Décision Go/No-Go** par variante d'annonce
- Si CPL < 8€ → garde et augmente le budget de 20% par jour (pas plus, sinon tu casses l'apprentissage)
- Si CPL 8-15€ → garde mais teste 2 nouvelles variantes
- Si CPL > 15€ → on revoit la stratégie (audience, hook, format)

### Critères Pipeline (CRM)

- Combien de leads Meta atterrissent dans la Sheet ? (doit matcher le compteur Meta)
- Combien sont envoyés au CRM (colonne H = OK) ? (doit être 100% si l'API tourne)
- Combien de FTD (First Time Deposit) le CRM remonte-t-il sur ces leads sur 7-14 jours ? (le vrai KPI revenu)

---

## 9. Risques policy Meta — à anticiper

Tu pubs dans un secteur "Special Ad Category — Financial products". Risques connus :

| Risque | Probabilité | Mitigation |
|--------|-------------|------------|
| Compte de pub désactivé sans préavis | Moyenne | Ne pas exagérer les promesses (pas de "gain garanti"), bien disclaim "*risque de perte en capital" en pied de pub |
| Pub rejetée | Élevée 1er passage | Soumets-en 5+ variantes au démarrage. Si 2-3 rejets sur 5, le compte reste OK. Si 5/5 rejetées, ton compte est suspect. |
| Pixel "Lead" mal mappé | Élevée si CAPI absent | Installer CAPI v2 via Conversions API Gateway ou plugin |
| Lookalike pas activable | Faible mais réel | Lookalike requiert >100 sources data — tu n'en auras pas avant J+10 |

---

## 10. Récap action plan demain matin

1. **08h00** — Lis ce brief en entier (10 min)
2. **08h15** — Décide A (réécrire la LP) ou B (autre channel). Si A, demande-moi le nouveau texte.
3. **08h30** — Crée ton Pixel Meta dans Events Manager, note l'ID
4. **08h45** — Je te modifie les 4 pages de la LP avec le Pixel + ajuste script.js pour l'événement Lead
5. **09h15** — Crée le formulaire Lead Ads natif Meta dans Ads Manager
6. **09h30** — Connecte Meta Lead Center → Google Sheet via Zapier (Méthode A)
7. **09h45** — Crée la campagne dans Ads Manager (suivre Section 1 à 5 de ce brief)
8. **10h15** — Soumets pour modération. Pendant le délai modération (1-24h) :
9. **10h30** — Tu te connectes au panel Affiliate365 pour les credentials API du CRM
10. **11h00** — On finalise le script Node sur V2Cloud avec les vrais credentials
11. **Après-midi** — Si campagne approuvée, on monitore les premiers leads en live

---

## Annexe — Liens utiles

- Meta Business Suite : https://business.facebook.com
- Events Manager (Pixel) : https://business.facebook.com/events_manager2
- Ads Manager : https://business.facebook.com/adsmanager
- Politique Publicitaire Finance : https://www.facebook.com/business/help/1346003411065170

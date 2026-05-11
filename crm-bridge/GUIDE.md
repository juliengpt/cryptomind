# CRM Bridge — Installation & Meta Lead Ads

## Architecture finale

```
                ┌─→ Telegram (notif perso)
LP forms (5) ───┤
                └─→ Apps Script webhook ──→ Google Sheet ──→ Node script V2Cloud ──→ CRM Leverate
                                                  ▲
Meta Lead Ads ────────────────────────────────────┘
(Lead Center → CRM intégration ou Zapier)
```

Tes 5 landing pages POSTent déjà vers ton Apps Script qui écrit dans la sheet. **On ne touche à rien côté LP.** Le script Node sur ton V2Cloud lit la sheet et envoie au CRM.

---

## Schéma sheet (déjà en place côté LP)

| Col | En-tête      |
|-----|--------------|
| A   | Date         |
| B   | Prénom       |
| C   | Nom          |
| D   | Email        |
| E   | Téléphone    |
| F   | Expérience   |
| G   | Source       |

**À ajouter manuellement à la sheet** (le script va écrire dedans) :

| Col | En-tête      |
|-----|--------------|
| H   | CRM Status   |
| I   | Account ID   |
| J   | Sent At      |

---

## Étape 1 — Service Account Google

1. https://console.cloud.google.com → nouveau projet `crm-bridge`
2. **API & Services → Library → Google Sheets API → Enable**
3. **Credentials → Create Credentials → Service Account** (nom: `sheet-to-crm`)
4. Sur le service account → **Keys → Add Key → Create new key → JSON**
5. Renomme le fichier téléchargé `service-account.json` et place-le dans `C:\Users\v2cloud\Documents\Landing-page\crm-bridge\`
6. Note l'email du service account (`xxx@xxx.iam.gserviceaccount.com`)
7. Ouvre la Google Sheet → **Partager** → colle l'email du service account → **Éditeur**

---

## Étape 2 — Credentials CRM

Trois options pour les récupérer :
- **Panel affilié** (URL fournie par ton account manager) → menu `API`, `Tools`, `Integrations` → générer username/password
- **Login affilié habituel** : teste-les comme credentials API, ça marche souvent
- **Mail au support** Affiliate365 si rien d'autre ne marche

**Whitelist IP** : récupère l'IP fixe de ton V2Cloud (`curl ifconfig.me` ou whatismyip.com) et envoie-la au support pour qu'il la whiteliste.

---

## Étape 3 — Installation sur V2Cloud

Ouvre PowerShell sur ton V2Cloud :

```powershell
cd C:\Users\v2cloud\Documents\Landing-page\crm-bridge
copy .env.example .env
notepad .env   # remplir CRM_USERNAME, CRM_PASSWORD, GOOGLE_SHEET_ID
```

Installe Node.js 20+ depuis https://nodejs.org si ce n'est pas fait, puis :

```powershell
npm install
node index.js          # un seul scan, à utiliser pour tester
node index.js --watch  # mode boucle, scan toutes les 60s
```

---

## Étape 4 — Tâche planifiée Windows (production)

Tu peux soit garder `--watch` ouvert dans une fenêtre PowerShell, soit créer une tâche planifiée pour que le script tourne en arrière-plan même session fermée.

1. `taskschd.msc` → **Créer une tâche**
2. Onglet **Général** : cocher "Exécuter même si l'utilisateur n'est pas connecté"
3. Onglet **Déclencheurs** → Nouveau → À l'heure programmée → Quotidien 00:00, **répéter toutes les 5 min pendant 1 jour**
4. Onglet **Actions** → Nouveau →
   - Programme : `C:\Program Files\nodejs\node.exe`
   - Arguments : `index.js`
   - Démarrer dans : `C:\Users\v2cloud\Documents\Landing-page\crm-bridge`
5. Onglet **Conditions** : décocher "Démarrer uniquement si l'ordinateur est sur secteur"

---

## Étape 5 — Connecter Meta Lead Ads à la Google Sheet

Tes futures campagnes FB/IG avec **Lead Ads** (formulaire natif dans le feed) doivent écrire dans la même Google Sheet pour qu'on les pousse au CRM. Trois options possibles :

### Option A — Zapier / Make (le plus simple, gratuit jusqu'à 100 leads/mois)

1. Va sur https://zapier.com → Create Zap
2. **Trigger** : `Facebook Lead Ads` → `New Lead`
3. Connecte ton compte Facebook Business
4. Sélectionne la Page + le formulaire de pub
5. **Action** : `Google Sheets` → `Create Spreadsheet Row`
6. Sélectionne ta sheet, mappe les champs Meta vers les colonnes :
   - `full_name` → split en Prénom (B) / Nom (C) — utilise un step "Formatter" pour split
   - `email` → Email (D)
   - `phone_number` → Téléphone (E)
   - Colonne F (Expérience) : laisser vide ou mettre une valeur par défaut
   - Colonne G (Source) : `facebook-ads` ou `instagram-ads`
7. Active le Zap

### Option B — Meta Lead Center natif (gratuit, sans Zapier)

1. https://business.facebook.com → ton compte business
2. **All tools → Lead Center → Settings → CRM integrations**
3. Cherche **Google Sheets** dans les intégrations disponibles (récemment ajouté par Meta)
4. Autorise l'accès, sélectionne la sheet, mappe les champs

Si Google Sheets n'apparaît pas dans Lead Center, passe par Option A.

### Option C — Webhook Meta direct (avancé)

Tu peux configurer un webhook Meta qui POST tes leads sur ton Apps Script existant (`https://script.google.com/macros/s/AKfycbxFSjheiMjGA9tYY5vA9M7j8r-yhb1BYl42BI4Epqk3v4cE_8ud-J8BENVl2DWiwN95Ug/exec`). Ça nécessite de configurer un Meta App + webhook dans le Developer Portal. Plus complexe mais évite Zapier.

---

## Étape 6 — Création des campagnes Meta via Claude (Adspirer)

Une fois que tu auras autorisé Adspirer dans ton navigateur (URL fournie plus haut), tu pourras me dire :
- "Crée une campagne Meta pour crypto-mind avec un budget de 30€/jour, ciblage France 25-55 ans intéressés par crypto"
- "Vérifie la performance de ma campagne crypto-mind d'hier"
- "Augmente le budget de la campagne forex-bot de 50%"

Et je le ferai via l'API Meta Ads (les campagnes seront créées en **PAUSED** par défaut pour que tu valides avant de lancer).

---

## Récap fichiers livrés dans `crm-bridge/`

| Fichier | Rôle |
|---------|------|
| `index.js` | Script Node — lit la sheet, envoie au CRM, écrit le statut |
| `package.json` | Dépendances npm |
| `.env.example` | À renommer en `.env` et remplir |
| `GUIDE.md` | Ce guide |
| `service-account.json` | À télécharger depuis Google Cloud (étape 1) |

---

## Mapping Source → Tag CRM

Le script convertit le hostname de chaque LP en tag Leverate :

| Hostname (Source col G) | Tag CRM |
|-------------------------|---------|
| crypto-mind.com         | `crypto`  |
| forex-bot.com           | `forex`   |
| epargne-ia.com          | `epargne` |
| gold-trade.com          | `gold`    |
| trade-pilot.com         | `general` |
| facebook-ads / instagram-ads | `facebook` / `instagram` (à ajouter dans `SOURCE_TO_TAG` du script) |

Modifie `SOURCE_TO_TAG` et `SOURCE_TO_CAMPAIGN_ID` dans `index.js` quand tu auras tes vrais campaignId Leverate.

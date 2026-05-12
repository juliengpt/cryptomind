# CRM Bridge — Sheet → Trackbox (Tigloo)

Architecture finale :

```
Landing pages ─┐
               ├─→ Apps Script ─→ Google Sheet ─→ Node script V2Cloud ─→ Trackbox
FB / IG Ads ───┘                       ▲
                                       └── Meta Lead Center → Sheet (via Zapier)
```

---

## API Trackbox — rappel

- **URL** : `https://{TON_DOMAINE}/api/signup/procform`
- **Méthode** : `POST`
- **Headers** : `x-trackbox-username` + `x-trackbox-password` + `x-api-key` + `Content-Type: application/json`
- **Body minimal** : `ai`, `ci`, `gi`, `firstname`, `lastname`, `email`, `phone`, `password`
- **Doc complète** : https://intercom.help/tigloo/en/articles/9349579-trackbox-api-documentation

Pas de token JWT, pas d'IP whitelist mentionnée, pas de rate limit documenté.

---

## Étape 1 — Récupérer la clé API (`x-api-key`)

C'est l'info qui te manque. Trois pistes :

1. **Panel Trackbox** : connecte-toi avec `MIA / v0vkLYX_oc` sur l'interface affilié (probablement `https://www.chistteamtraffic.com` ou un sous-domaine donné par ton partner). Cherche `API`, `Integration`, `Settings`, `Postback`. Une clé `x-api-key` doit être visible.
2. **Mail au partner Trackbox** : "Bonjour, pouvez-vous me transmettre ma clé API (`x-api-key`) pour l'endpoint `POST /api/signup/procform` ?"
3. **Tester sans** : si tu lances `node index.js --test` sans clé valide, tu auras une erreur `401 Unauthorized` confirmant que c'est elle qui manque.

---

## Étape 2 — Service Account Google

1. https://console.cloud.google.com → nouveau projet `crm-bridge`
2. **API & Services → Library → Google Sheets API → Enable**
3. **Credentials → Create Credentials → Service Account** (nom: `sheet-to-crm`)
4. Sur le service account → **Keys → Add Key → Create new key → JSON**
5. Renomme le fichier `service-account.json`, place-le dans `C:\Users\v2cloud\Documents\Landing-page\crm-bridge\`
6. Note l'email du service account (`xxx@xxx.iam.gserviceaccount.com`)
7. Sur la Google Sheet → **Partager** → colle l'email → **Éditeur**

---

## Étape 3 — Ajouter les colonnes H/I/J à la sheet

Dans la sheet, ligne 1 (en-têtes), ajoute :
- Colonne H : `CRM Status`
- Colonne I : `Customer ID`
- Colonne J : `Sent At`

Le script écrira dedans automatiquement à chaque lead poussé au CRM.

---

## Étape 4 — Configurer le `.env`

```powershell
cd C:\Users\v2cloud\Documents\Landing-page\crm-bridge
copy .env.example .env
notepad .env
```

À remplir :
```
TRACKBOX_BASE_URL=https://www.chistteamtraffic.com
TRACKBOX_USERNAME=MIA
TRACKBOX_PASSWORD=v0vkLYX_oc
TRACKBOX_API_KEY=<À RÉCUPÉRER>
TRACKBOX_AI=2958129
TRACKBOX_CI=1
TRACKBOX_GI=115
GOOGLE_SHEET_ID=1jilm-EgHPuPErOfw_KLSYMNXSMKGsCxC8jqIJOouQkQ
GOOGLE_SHEET_TAB=Feuille 1
```

---

## Étape 5 — Installer et tester

Installe Node.js 20+ depuis https://nodejs.org si pas déjà fait. Puis :

```powershell
cd C:\Users\v2cloud\Documents\Landing-page\crm-bridge
npm install
node index.js --test
```

`--test` envoie un lead bidon (Jean Test) directement à Trackbox **sans toucher à la sheet**. Tu dois voir :
- `Envoi du lead test : {...}`
- `Réponse Trackbox : {...}`

Si tu vois une réponse 200 avec un customerId ou un statut OK → l'API marche. Si erreur :

| Erreur | Cause |
|--------|-------|
| `HTTP 401` | Mauvais username/password ou x-api-key invalide |
| `HTTP 403` | API key OK mais permissions insuffisantes — contacte le partner |
| `HTTP 400` | Champs manquants ou format invalide (regarde le body retourné) |
| `getaddrinfo ENOTFOUND` | TRACKBOX_BASE_URL incorrect, vérifie le domaine |
| `ECONNREFUSED` | Le domaine ne répond pas, vérifier orthographe / vpn / firewall |

---

## Étape 6 — Lancer la synchro sheet

Une fois le test passé, traite la sheet :

```powershell
node index.js          # un seul scan
node index.js --watch  # boucle, scan toutes les 60s
```

Le script :
1. Lit toutes les lignes de la sheet
2. Skip celles dont la colonne H (Status) commence par `OK`
3. Pousse les autres à Trackbox
4. Écrit `OK | id=XXX` ou `ERREUR | détail` en colonne H

---

## Étape 7 — Tâche planifiée Windows (production)

Pour que ça tourne en arrière-plan sur V2Cloud même session fermée :

1. `Win+R` → `taskschd.msc` → **Créer une tâche**
2. Onglet **Général** : cocher "Exécuter même si l'utilisateur n'est pas connecté"
3. Onglet **Déclencheurs** → Nouveau → Quotidien 00:00, répéter toutes les 5 min pendant 1 jour
4. Onglet **Actions** → Nouveau :
   - Programme : `C:\Program Files\nodejs\node.exe`
   - Arguments : `index.js`
   - Démarrer dans : `C:\Users\v2cloud\Documents\Landing-page\crm-bridge`
5. Onglet **Conditions** : décocher "Démarrer uniquement si sur secteur"

---

## Mapping Source → Funnel Trackbox

Le script convertit le hostname de la LP en nom de funnel envoyé dans le paramètre `so` (visible dans les rapports Trackbox) :

| Hostname (col G) | Funnel `so` envoyé   |
|------------------|----------------------|
| crypto-mind.com      | crypto-mind        |
| forex-bot.com        | forex-bot          |
| epargne-ia.com       | epargne-ia         |
| gold-trade.com       | gold-trade         |
| trade-pilot.com      | trade-pilot        |
| epargne-ia-meta-ads  | epargne-ia-meta    |
| crypto-mind-meta-ads | crypto-mind-meta   |

Avantage : dans tes rapports Trackbox, tu vois exactement quelle LP / quelle source de pub a généré chaque lead, et donc chaque dépôt.

---

## Bonus — Récupérer les statuts/dépôts depuis Trackbox

Trackbox a aussi un endpoint **Pull** (`POST /api/pull/customers`) qui retourne les leads + leurs statuts (FTD ou non, montant déposé). On peut câbler un deuxième script qui, chaque jour, va chercher les statuts et les écrit dans la sheet (colonne K = `FTD Status`, L = `FTD Amount`). Demande-le moi quand on en sera là, ça fera la boucle complète revenue tracking.

---

## Sécurité

- Le `.env` contient tes credentials et n'est jamais committé (déjà dans `.gitignore`)
- Le `service-account.json` non plus
- Si tu pushes ce code sur GitHub, vérifie que ces 2 fichiers sont bien ignorés (`git status` ne doit pas les afficher)

---

## Récap fichiers livrés

| Fichier | Rôle |
|---------|------|
| `index.js` | Script Node — Sheet → Trackbox |
| `package.json` | Dépendances npm (dotenv, googleapis) |
| `.env.example` | Template config, à renommer en `.env` et remplir |
| `.gitignore` | Empêche de pusher les secrets |
| `GUIDE.md` | Ce guide |
| `service-account.json` | À télécharger depuis Google Cloud (étape 2) |
| `brief-campagne-meta-epargne-ia.md` | Brief campagne Meta Lead Ads (livré précédemment) |

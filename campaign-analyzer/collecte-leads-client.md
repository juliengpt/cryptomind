# Collecte des leads d'un compte client → Google Sheet

Reprend la chaîne déjà en place pour CryptoMind (`collect-leads.js` → `lib/sheet.js`),
avec un profil par client pour ne jamais mélanger deux comptes.

```
node collect-leads.js --client capital-nexus --dry     # montre, n'écrit rien
node collect-leads.js --client capital-nexus           # écrit dans la Sheet
```

Sans `--client`, rien ne change : les tâches planifiées existantes continuent de
tourner sur le compte CryptoMind.

## Comment ça marche

`lib/env.js` superpose trois sources, de la moins à la plus prioritaire :
`.env` → `.env.<client>` → variables d'environnement. Le profil client ne redéfinit
que ce qui lui est propre (compte publicitaire, Page, jeton, Sheet) et hérite du
reste, proxy compris.

Le dédoublonnage repose sur la **colonne A de l'onglet**, qui contient l'identifiant
du lead. Relancer la collecte dix fois n'écrit jamais deux fois la même ligne.
Chaque client a aussi son propre fichier d'état dans `state/`.

## Ce qu'il reste à fournir

### 1. Une application Meta sous le portefeuille du client

L'application utilisée pour CryptoMind est bloquée au niveau de l'app : elle ne peut
pas servir ici. Il en faut une nouvelle, créée depuis le compte du client.

1. developers.facebook.com → **Créer une application** → type **Entreprise**,
   rattachée au portefeuille `ADH 03654158692`.
2. Ajouter le produit **Connexion Facebook** et **Marketing API**.
3. Demander les permissions : `pages_show_list`, `pages_read_engagement`,
   `leads_retrieval`, `ads_read`.
4. Récupérer l'identifiant et la clé secrète de l'application.

Deux chemins pour `leads_retrieval` :

- **Rapide** — tant que l'application reste en mode développement et que le compte
  qui génère le jeton a un rôle dessus (administrateur ou développeur) **et** un
  rôle sur la Page, la permission fonctionne sans examen. C'est le chemin à prendre
  pour démarrer : notre collecte tourne avec un seul compte, le nôtre.
- **Complet** — passer l'application en production, ce qui impose l'examen Meta et
  la vérification de l'entreprise (nom légal, adresse, justificatif). Nécessaire
  seulement si d'autres comptes doivent s'y connecter.

À vérifier à la création : le portefeuille du client n'a toujours ni nom légal ni
adresse, ce qui interdit d'emblée le second chemin.

Ensuite, `node setup-token.js --client capital-nexus` échange le jeton court contre
un jeton longue durée et l'écrit dans `.env.capital-nexus`.

### 2. La Google Sheet

Dans `.env.capital-nexus` :

- `GOOGLE_SHEET_ID` : la partie entre `/d/` et `/edit` dans l'adresse de la feuille.
- `SHEET_TAB` : l'onglet de destination.

L'onglet doit avoir une ligne d'en-têtes. Les colonnes sont reconnues par leur nom,
accents et majuscules indifférents. Colonnes attendues :

| Colonne | Contenu |
|---|---|
| `id` | identifiant du lead — **obligatoire**, sert au dédoublonnage |
| `created_time` | date et heure de soumission |
| `full name`, `email`, `phone number` | réponses du formulaire |
| une colonne par question | ex. « Avez-vous déjà investi ? » |
| `campaign name`, `adset name`, `ad name` | d'où vient le lead |
| `form name`, `platform` | formulaire et réseau |

Les colonnes inconnues sont laissées vides : on peut en ajouter pour le suivi
commercial sans casser la collecte.

Enfin, partager la feuille en **Éditeur** avec l'adresse du compte de service
Google (celle de `crm-bridge/service-account.json`, ou un compte dédié indiqué
dans `GOOGLE_SA_KEY_PATH`).

### 3. Le formulaire

Il n'existe pas encore : sa création reste bloquée tant que la Page n'a pas accepté
les conditions des publicités à formulaire de Meta.

## Automatisation

Une fois les trois points réglés, une tâche planifiée Windows toutes les 15 minutes,
sur le modèle de `MetaCollecteLeads` :

```
node collect-leads.js --client capital-nexus
```

Le fichier `.bat` doit être en **ASCII pur avec fins de ligne CRLF** : un fichier en
LF sort en code 0 sans rien faire, panne déjà rencontrée et restée invisible treize
jours.

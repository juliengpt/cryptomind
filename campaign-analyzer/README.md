# Système d'analyse de campagne Meta

Analyse automatique + « remise en question constante » de la campagne de génération de leads
(compte pub **TL 3 – 1622233855985094**, campagne Crypto-Mind).

## Ce qu'il fait
À chaque exécution, le script :
1. Récupère les leads + statuts CRM depuis la Google Sheet (via la session du navigateur proxy).
2. Reconstruit le funnel : impressions → clics → leads → qualifiés → clients.
3. Calcule **CPL, CAC, taux de conversion** et les compare aux objectifs (`config.js`).
4. Génère des **drapeaux** (anomalies) et des **questions** de remise en question.
5. Écrit un rapport horodaté dans `reports/`.

## Prérequis
- Le navigateur piloté par proxy doit être **ouvert et connecté** à la Google Sheet
  (port de contrôle CDP `http://[::1]:9222`, cf. `config.js`).
- `playwright` (déjà installé dans le projet racine).

## Lancer
```bash
# Depuis la racine du projet (pour trouver playwright) :
set NODE_PATH=%CD%\node_modules   &&  node campaign-analyzer/analyze.js

# Mode hors-ligne sur un CSV déjà exporté :
node campaign-analyzer/analyze.js --csv leads.csv
```

## Mettre à jour les métriques pub
Le funnel CRM est automatique, mais les métriques **publicitaires** (dépense, CPL, CPM, CTR,
fréquence, classement qualité) se lisent dans Ads Manager (ligne de la pub, fenêtre 30 j) et
se saisissent dans le bloc `ads` de `config.js`. Dernière lecture : 2026-08-13.

## Automatisation (EN PLACE depuis le 17/08/2026)
Tâche planifiée Windows **`AnalyseCampagneMeta`** : tous les jours à **9h00**, lance
`run-daily.bat` qui exécute l'analyse et ajoute la sortie à `analyzer-daily.log`.
Le rapport du jour est écrit dans `reports/rapport-AAAA-MM-JJ.md`.

Le script se débrouille seul pour la source CRM : navigateur proxy ouvert (CDP) si
disponible, sinon ouverture headless du profil persistant `.browser-profile`
(sessions Google/Facebook sauvegardées).

Gestion de la tâche :
```powershell
schtasks /Query /TN "AnalyseCampagneMeta"    # état
schtasks /Run /TN "AnalyseCampagneMeta"      # lancer maintenant
schtasks /Delete /TN "AnalyseCampagneMeta"   # supprimer
```

## Fichiers
- `config.js` — objectifs, source CRM, métriques pub (à mettre à jour).
- `analyze.js` — moteur d'analyse + génération de rapport.
- `reports/` — rapports Markdown horodatés.

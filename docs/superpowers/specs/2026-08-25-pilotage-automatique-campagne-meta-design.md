# Pilotage automatique — campagne Meta lead-gen CryptoMind

**Date :** 2026-08-25
**Compte pub :** Xmeta 993599 (`act_2975861329420060`), business QK 395080, devise USD
**Campagne :** « CryptoMind - Leads FR » (CBO, publiée le 24/08/2026)
**Autonomie accordée :** totale — j'applique les décisions budget/pause/créa sans validation préalable.

## Problème

La campagne tourne mais rien ne la pilote. Trois trous constatés le 25/08 :

1. **Les leads n'arrivent nulle part.** Ils tombent dans le Leads Centre Meta. La Google Sheet
   CRM ne les reçoit pas (permission dataset bloquée côté agence), donc `crm-bridge` ne les
   pousse pas vers Trackbox. Les commerciaux ne les voient jamais. C'est le trou le plus cher.
2. **Les métriques pub sont saisies à la main** dans `config.js`. Dernière lecture : 17/08, sur
   l'ancien compte TL 3 qui ne diffuse plus. Le rapport quotidien décrit donc une campagne morte.
3. **Aucune décision n'est appliquée.** `budget-ramp.js` calcule un budget cible et l'écrit dans
   un log. Personne ne le reporte dans Ads Manager.

En prime, les identifiants (proxy, Facebook, TOTP) ne vivaient que dans des scratchpads de
session éphémères : reperdus à chaque nouvelle conversation.

## Décision d'architecture : Marketing API plutôt que navigateur

Tout passait jusqu'ici par Playwright sur Ads Manager. Intenable en automatique :
le proxy meurt régulièrement, l'UI change, et scripter Ads Manager sur un compte **neuf en
verticale restreinte** invite le bannissement.

On bascule sur la **Marketing API** : une app Meta + un token longue durée portant
`ads_management`, `ads_read`, `leads_retrieval`. Lecture des perfs, changement de budget,
pause d'annonce et **récupération des leads** deviennent de simples appels HTTPS. Le navigateur
ne sert plus qu'à ce que l'API ne couvre pas confortablement : le montage de nouvelles créas vidéo.

**Les appels API sortent par le même proxy FR** (Vélizy, `Europe/Paris`) que les sessions
navigateur. Le compte est jeune et sensible : une IP de sortie cohérente avec le ciblage évite
un signal d'anomalie inutile.

## Composants

Chaque unité a une responsabilité unique et se teste seule.

| Fichier | Rôle | Dépend de |
|---|---|---|
| `lib/env.js` | Lit/écrit `.env` (gitignoré). Sans dépendance externe. | — |
| `lib/totp.js` | Code 2FA à 6 chiffres (RFC 6238, validé sur vecteurs officiels). | — |
| `lib/browser.js` | Navigateur proxy : `connect()` (CDP) ou `launch()` (profil persistant). | `env` |
| `lib/meta-api.js` | Client Graph API : insights, budget, statut d'annonce, leads. Sort par le proxy. | `env` |
| `fb-login.js` | Ouvre la session Facebook, 2FA automatique. CAPTCHA laissé à l'utilisateur. | `browser`, `totp` |
| `setup-meta-app.js` | Crée l'app, échange le token court contre un token longue durée, l'écrit dans `.env`. | `browser`, `meta-api` |
| `collect-leads.js` | Leads API → Google Sheet → `crm-bridge` → Trackbox. Idempotent. | `meta-api` |
| `sync-metrics.js` | Insights par annonce → bloc `ads` de `config.js`. | `meta-api` |
| `analyze.js` | Existant. Nourri de vrais chiffres, désormais par annonce. | `config` |
| `autopilot.js` | Décide **et applique** : budget, pause, scale. Journalise chaque action. | `meta-api`, rapport |

## Flux de données

```
Meta Lead Ads ──API──> collect-leads.js ──> Google Sheet ──> crm-bridge ──> Trackbox ──> commerciaux
                                                  │
Meta Insights ──API──> sync-metrics.js ──> config.js ──> analyze.js ──> rapport-AAAA-MM-JJ.md
                                                                             │
                                                                             v
                                                          autopilot.js ──API──> budget / pause / scale
```

## Boucles planifiées

Tâches planifiées **Windows** — durables. (`CronCreate` expire au bout de 7 jours et ne survit
pas à la session : inadapté.)

| Fréquence | Tâche | Action |
|---|---|---|
| 15 min | `MetaCollecteLeads` | Pull des nouveaux leads → Sheet. Le circuit commercial se referme. |
| Quotidien 8h00 | `MetaSyncMetriques` | Insights réels par annonce → `config.js`. |
| Quotidien 9h00 | `AnalyseCampagneMeta` | Rapport (existant, données désormais vraies). |
| Quotidien 9h30 | `MetaAutopilot` | Décision + **application** : budget, pause, scale. |

Un watchdog surveille l'ensemble, sur le modèle de celui de `crm-bridge` (qui tourne bien).

## Règles de décision

Rampe budgétaire : **+12 %/jour** depuis $170 (24/08), plafond **$1000/j**. Garde-fous — on ne
scale pas si :

- CPL réel > **$26** (cible ~$22) ;
- une annonce est **rejetée** ou le compte signalé ;
- au-delà de **$400/j**, aucun client prouvé (`meta_stage=4`) n'est encore remonté.

Arbitrage par annonce (A/B/C) : sous **$50 dépensés**, on ne touche à rien (bruit statistique).
Au-delà, une annonce dont le CPL dépasse **1,5×** le meilleur des trois est mise en pause et son
budget rendu au CBO.

**Réserve maintenue :** scaler vers $1000/j un compte qui n'a pas encore prouvé une seule
conversion lead→client, avec un CAC historique de $692 pour une cible de $400-600, est agressif.
L'utilisateur a tranché en connaissance de cause ; les garde-fous sont ce qui protège le compte.

## Gestion d'erreur

- **Token expiré/révoqué** → l'autopilot s'arrête, ne devine pas, et le signale dans le rapport.
- **Proxy mort** (déjà arrivé : l'IP précédente a expiré sans prévenir) → détecté au premier appel,
  bascule en lecture seule, alerte.
- **CAPTCHA / checkpoint Facebook** → jamais résolu automatiquement ; on s'arrête et on signale.
- **Doublons de leads** → `collect-leads.js` est idempotent, clé = `lead_id` Meta, état dans `state/`.
- **Toute action de l'autopilot est journalisée** avant exécution : le rapport dit ce qui a été
  *fait*, pas ce qui est recommandé.

## Sécurité

`campaign-analyzer/` n'était couvert par aucune règle `.gitignore`, alors que le repo lance
`git add -A` toutes les heures — les cookies de session Facebook du compte client étaient à un
commit de se retrouver dans l'historique. Vérifié : rien n'a fuité. Corrigé le 25/08 (`.env`,
profils navigateur, logs, state).

## Hors périmètre

Montage de nouvelles créas vidéo (reste manuel/assisté, méthode « Set up creative → Video ad →
Upload »), refonte du formulaire, et bascule vers la landing page de qualification. À traiter une
fois le pilotage stable et la conversion lead→client prouvée.

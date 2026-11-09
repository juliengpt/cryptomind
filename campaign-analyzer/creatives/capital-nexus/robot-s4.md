# Capital Nexus — campagne « Robot de trading » (S4)

Prête à publier. **Rien n'est poussé** : le compte `act_1213269786328068` est restreint
pour impayé et `Review and publish` est `aria-disabled`.

## Pourquoi on refait tout

La créa et le formulaire précédents vendaient **« Premier pas en bourse »** : une
initiation, gratuite, grand public. Le téléphone propose un **robot de trading avec une
mise de départ**. Le prospect n'entendait parler ni du robot ni du paiement avant l'appel
— d'où des inscrits qui ne savent pas pourquoi ils se sont inscrits.

Le nouveau message dit le produit dès l'image, et annonce qu'il y a une mise de départ.
On aura moins de leads, mais des leads qui savent ce qu'on va leur proposer.

## Deux règles tenues dans toute la créa

1. **Aucune mention de Claude / d'une IA d'Anthropic.** Le robot n'est ni conçu ni validé
   par Anthropic ; l'écrire serait une fausse caution dans une publicité financière.
   L'argument retenu est celui qui est vrai et qui porte mieux sur les 50+ :
   *« stratégie conçue par un trader professionnel »*.
2. **Aucun chiffre de performance, aucun graphique de gains, aucune promesse de rendement.**
   Avertissement de risque présent sur l'image **et** dans le texte.

## Visuels

Quatre visuels photo, 1080 × 1350 (4:5 — le format qui occupe le plus de place dans le fil).

| Fichier | Image | Accroche |
|---|---|---|
| `images/fr-photo-A-terrasse.jpg` | Homme ~60, café, téléphone retourné sur la table | Vous ne suivez plus les marchés. **Le robot s'en charge.** |
| `images/fr-photo-B-logiciel.jpg` | Ordinateur sur une table de cuisine, interrupteur allumé | Une stratégie conçue par un trader. **Exécutée automatiquement.** |
| `images/fr-photo-C-femme.jpg` | Femme ~58 à sa table de cuisine | Pas besoin d'apprendre à trader. **Le robot applique la stratégie.** |
| `images/fr-photo-D-jardin.jpg` | Homme ~62 qui taille ses rosiers | Pendant que vous vivez, **le robot applique la stratégie.** |

Photos générées via Higgsfield (GPT Image 2.6, 2,75 crédits pièce), habillées par
`scratchpad/habille.py`. Les photos nues sont dans `images/photo/`.

**Trois éléments de texte par image, pas davantage** : une accroche, la ligne de
qualification, l'avertissement de risque. La version vectorielle précédente
(`fr-robot-A.jpg`, `fr-robot-B.jpg`) en comptait sept, illisibles à la taille d'un pouce
dans le fil. Elle reste au dépôt pour comparaison et **ne doit pas être publiée**.

**Accroches à la deuxième personne, délibérément.** Les personnes représentées sont
générées par IA. Leur faire porter une expérience client (« il ne regarde plus les
marchés ») fabriquerait un témoignage. « Vous » décrit le fonctionnement sans attribuer
de résultat à personne.

**Format Stories/Reels à produire** : le 9:16 se fera sur la seule accroche gagnante,
après le test — recadrer le 4:5 couperait le sujet.

> **À trancher :** la bande ne donne pas le montant, conformément à la consigne
> permanente de ne jamais afficher le dépôt. Si l'objectif est de filtrer plus dur,
> la remplacer par **« À partir de 249 € pour activer le robot »**. C'est le réglage
> le plus puissant sur la qualité des leads.

## Texte de l'annonce (identique sur les quatre visuels)

**Texte principal**

> Une stratégie de trading conçue par un trader professionnel, appliquée automatiquement
> par un robot.
>
> Vous n'avez pas à suivre les marchés : le robot exécute la stratégie à votre place.
> Vos fonds restent sur votre compte et vous pouvez l'arrêter quand vous voulez.
>
> L'activation demande une mise de départ — ce n'est pas un essai gratuit.
>
> Laissez vos coordonnées : un conseiller vous montre le fonctionnement en 15 minutes,
> sans engagement.
>
> Le trading automatisé comporte un risque de perte en capital pouvant aller jusqu'à la
> totalité du montant investi. Aucune performance n'est garantie. Contenu informatif, ni
> conseil en investissement ni recommandation personnalisée.

**Titre** — Un robot qui exécute. Une stratégie humaine.
**Description** — Démonstration en 15 minutes, sans engagement.
**Appel à l'action** — `En savoir plus`

## Formulaire instantané — à recréer

Le formulaire `Capital Nexus - Premier pas en bourse (2026-10-27)` ne doit plus servir :
son titre dément la créa.

- **Nom** — `Capital Nexus - Robot de trading (2026-11)`
- **Type** — Intention renforcée (`More volume` → `Higher intent`), écran de vérification
  activé. C'est le second filtre après le bandeau de l'image.
- **Titre d'accroche** — Découvrez le robot de trading
- **Description** — Un conseiller vous montre en 15 minutes comment la stratégie est
  appliquée automatiquement. L'activation du robot demande une mise de départ.
- **Questions** — Prénom, Nom, E-mail, Téléphone (préremplis), plus une question
  qualifiante à choix unique :
  - *« Êtes-vous prêt à investir une mise de départ pour activer le robot ? »*
    → `Oui, je veux connaître le montant` / `Je veux d'abord comprendre le fonctionnement`
- **Écran de fin** — Votre conseiller vous rappelle sous 24 h ouvrées.
- **Vérification SMS** — désactivée (elle a fait chuter le volume sans gain de qualité).

Zapier est branché au niveau de la **Page** (`Premier Pas en Bourse CRM Connection`),
pas du formulaire : un nouveau formulaire alimentera la feuille sans reconfiguration.

## Structure à créer

Campagne neuve et isolée, pour ne pas polluer l'historique de S1/S3 :

- **Campagne** `FR | Robot | S4` — objectif Leads, **catégorie spéciale
  « Financial products and services »** (obligatoire, et non reprise lors d'une
  duplication — à vérifier à la main).
- **Ensemble** `FR | Robot | Spot | S4` — France uniquement (**retirer Moldova**, valeur
  par défaut du champ Countries), budget **$100/jour** pour le test.
- **Annonces** `FR | Robot | A` à `FR | Robot | D` — **texte strictement identique**,
  seule l'image change : c'est la seule façon de savoir ce qui fait cliquer. Si le budget
  de test paraît mince pour quatre, ne garder que A (terrasse) et B (logiciel), les deux
  angles les plus éloignés l'un de l'autre.

## Ordre d'exécution dès que le compte rouvre

1. **Éteindre `AFR | Prospects | Spot | S1`** — 83 leads, zéro rappelé.
2. Laisser `FR | Prospects | UGC | S1` et `FR | Plateforme | Images | S3` **éteintes** le
   temps du test S4 (à confirmer).
3. Créer le formulaire, puis la campagne S4, puis les annonces.
4. Publier **en sélection** : la file contient 4 brouillons anciens, dont une édition
   dormante sur `FR | 50+ | Spot | S1` qui ne doit jamais partir.

# Capital Nexus — campagne « Robot de trading » (S4)

> ## 🔴 ARRÊT — compte désactivé par Meta, 10/11/2026 vers 10 h 20 UTC
>
> L'éditeur affiche, aux trois niveaux et après rechargement : **« Account has been
> disabled. You can't use this account to create ads. »** Le bouton **Publish est grisé**
> (`aria-disabled`), `Create` l'est aussi, et les six interrupteurs de la grille sont
> `disabled` + `pointer-events: none`. **Rien ne peut être publié ni allumé.**
>
> Ce n'est **pas** l'impayé du 09/11 : la grille ne porte aucun bandeau de paiement, et le
> message n'apparaît que dans l'éditeur. La veille `veille-paiement.js` ne l'a pas vu — elle
> ne cherchait que des formulations de paiement ; elle teste désormais le gel de l'interface.
>
> **Tout le travail est fait et sauvegardé en brouillon.** Rien n'est perdu. Il ne reste,
> le jour où le compte revient, que la seconde annonce et la publication sélective.
>
> Recours possible : **Request review** sur Account Quality. C'est une action sur le compte
> du client — elle revient à l'utilisateur, comme le paiement.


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

**Format Stories/Reels des visuels fixes** : le 9:16 se fera sur la seule accroche
gagnante, après le test — recadrer le 4:5 couperait le sujet.

### Vidéo

`reels/out/spot-robot-9x16.mp4` et `reels/out/spot-robot-4x5.mp4` — **24,8 s**, voix
française (ElevenLabs « Nadine »), sous-titres incrustés, construite sous Remotion
(`reels/src/SpotRobot.tsx`, compositions `spot-robot-9x16` et `spot-robot-4x5`).

Déroulé : *pas envie d'apprendre* → *pas le temps de suivre* → *stratégie de trader
appliquée automatiquement* → *vous gardez la main, vos fonds restent sur votre compte* →
**l'activation demande une mise de départ** → carte de fin avec l'avertissement de risque.

La phrase sur la mise de départ est isolée à l'écran, en menthe, près de deux secondes :
c'est le filtre de qualification, au même titre que la bande des visuels fixes. Le montant
n'est pas affiché. Aucun chiffre de performance, et l'avertissement de risque est
**affiché, jamais lu** — conformément à la doctrine de `scripts-ugc.md`.

La vidéo se comprend entièrement en muet, ce qui est la moitié du travail sur Reels.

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

## Formulaire instantané — ✅ CRÉÉ ET PUBLIÉ le 09/11/2026

**`Capital Nexus - Robot de trading (2026-11)`**, sur la Page *Premier Pas en Bourse*.
18 contrôles vérifiés un par un avant publication. Réglages effectifs :

| Réglage | Valeur | Remarque |
|---|---|---|
| Type | `More volume` | et non `Higher intent` — voir plus bas |
| Langue | **`fr_FR`** | le défaut était `en_US`, corrigé |
| Livraison flexible | **coupée** | activée par défaut, elle autorisait Meta à *retirer* la question filtrante |
| Vérification SMS | décochée | |
| Champs | E-mail, Nom complet, **Numéro de téléphone** | le téléphone n'est pas inclus par défaut |
| Question filtrante | « Êtes-vous prêt à investir une mise de départ pour activer le robot ? » | deux réponses, voir ci-dessous |
| Politique | `https://capital-nexus-privacy.pages.dev` | |
| Écran de fin | « Merci, c'est enregistré. » / « Votre conseiller vous rappelle sous 24 heures ouvrées. » | bouton « Voir le site Web » |

**Deux réserves à connaître :**

1. **Pas de case de consentement dédiée.** Le bloc « custom disclaimer » empêchait la
   publication : même complété, `Create form` échouait sans message, à cause de deux
   boutons radio du bloc restés non sélectionnés. Retiré, la publication est passée.
   Le formulaire garde le texte de confidentialité standard de Meta, qui nomme la Page et
   renvoie à la politique. Un formulaire étant **immuable**, ajouter la case impose d'en
   recréer un.
2. **Le bouton de l'écran de fin pointe vers la page de politique de confidentialité**,
   faute de site public connu pour Capital Nexus. À corriger si le client en a un.

L'ancien formulaire `Capital Nexus - Premier pas en bourse (2026-10-27)` ne doit plus
servir : son titre dément la créa. Il est **archivé** (il n'apparaît plus dans la liste
filtrée sur « Active »).

- **Nom** — `Capital Nexus - Robot de trading (2026-11)`
- **Type** — **`More volume` (volume standard)**, et **pas** `Higher intent`.
  C'est un changement par rapport à la version précédente de ce document, et il est
  important : l'ensemble `FR | 50+ | Spot | Form HI` tournait précisément avec un
  formulaire à intention renforcée et a fait **0 lead en deux jours** avant d'être mis
  en pause. Le remettre ici, sur une création neuve et à 100 $/jour, c'est risquer de
  finir à 48 h avec deux leads — et d'être incapable de dire si c'est la créa ou le
  formulaire qui a échoué. Un test qui ne peut pas être interprété ne sert à rien.
  La qualification est déjà faite trois fois en amont (bande de l'image, phrase de la
  vidéo, texte de l'annonce), puis une quatrième fois par la question qualifiante
  ci-dessous. C'est assez pour ce test.
  `Higher intent` redevient le bon réglage **après** le test, si le volume est là et que
  la qualité des leads ne suit pas.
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
- **Annonces** — **deux seulement**, décidé à cause du budget (voir le protocole
  ci-dessous), **texte strictement identique** sur les deux :
  - `FR | Robot | Vidéo` — le spot de 24,8 s. Charger le **9:16 et le 4:5 séparément**
    par groupe de placements : un seul média par groupe, sinon Meta recadre tout seul
    et coupe les sous-titres.
  - `FR | Robot | A` — la photo terrasse, 4:5.

  Pourquoi pas quatre : 200 $ sur 48 h achètent ~4 250 impressions au CPM France actuel.
  Réparties sur quatre annonces, cela fait ~1 060 impressions et une poignée de clics
  chacune — un CTR calculé là-dessus ne distingue rien. À deux, chaque annonce a de quoi
  être lue. Et Meta n'arbitrera pas 50/50 : il poussera celle qui démarre. C'est
  acceptable ici, parce que la question à 48 h n'est pas « quelle image gagne » mais
  « est-ce que l'angle robot + mise de départ produit des leads ».

  B, C et D restent prêts pour la montée en budget, quand il y aura de quoi les lire.

## Protocole de test — 100 $/jour, 48 h

Validé par l'utilisateur le 09/11/2026. **Le compte facture en dollars** (le solde dû est
libellé en $) : « 100 € » est posé à **100 $/jour**. Si le montant doit être exactement
100 €, c'est 108 $ — à dire, sinon je mets 100 $.

### Ce que 200 $ peuvent dire, et ce qu'ils ne peuvent pas dire

Au CPM France constaté (47 $), 200 $ achètent **~4 250 impressions**. Selon le CTR
obtenu, et avec le taux clic-vers-lead France de 27 % :

| CTR lien obtenu | Clics | Leads sur 48 h | CPL |
|---|---|---|---|
| 0,69 % (la pub UGC, le pire du compte) | 29 | **~8** | ~25 $ |
| 1,39 % (la créa Spot en France) | 59 | **~16** | ~13 $ |

Donc **8 à 16 leads attendus sur les 48 h**, soit 4 à 8 par jour. À comparer à
l'objectif de 20/jour : ce test ne le mesure pas, il mesure si l'angle mérite les
400 $/jour qui, eux, le mesureraient.

**La décision à 48 h se prend sur le CTR, pas sur le CPL.** Ce n'est pas une préférence
de méthode, c'est une question de taille d'échantillon : 4 250 impressions suffisent
largement à lire un CTR, 8 à 16 leads ne suffisent pas à lire un CPL — un lead de plus
ou de moins déplace le chiffre de 10 %. S'ajoute à cela la phase d'apprentissage, qui
demande ~50 conversions par semaine par ensemble : à ce budget on n'en sortira pas, et
le CPL affiché à 48 h sera donc **structurellement pessimiste**. Le juger sévèrement
serait condamner la créa pour une faute du budget.

### Seuils fixés à l'avance

Écrits maintenant, pour ne pas les négocier après coup devant un chiffre décevant.

| CTR lien à 48 h | Lecture | Décision |
|---|---|---|
| **≥ 1,4 %** | L'angle robot accroche mieux que tout ce que le compte a produit en France | Monter le budget, ajouter B/C/D, viser les 400 $/jour |
| **0,9 – 1,4 %** | Mieux que l'UGC, pas encore assez | Prolonger 48 h ou changer **l'accroche seule** — ne pas toucher à la structure |
| **< 0,9 %** | Pas mieux que la pub la plus faible du compte | Changer la **création**, garder la campagne et le formulaire |

Indicateurs secondaires à relever mais sur lesquels **on n'agit pas** à 48 h : CPM (ni le
ciblage ni les placements ne le feront baisser, les deux l'aggraveraient), taux
clic-vers-lead (il valide le nouveau formulaire ; en dessous de 15 %, c'est le formulaire
qui est en cause, pas la créa), et vidéo vs photo (indicatif seulement, la répartition du
budget n'étant pas égale).

### Pendant les 48 h : ne rien toucher

La campagne France a subi une perturbation par jour depuis sa création, et sa seule
journée calme est aussi sa meilleure (8 leads à 21,36 $). Toute édition relance
l'apprentissage et invalide le test. Donc pendant 48 h : pas de changement de budget,
pas d'ajout d'annonce, pas de retouche de texte, pas de bascule d'interrupteur. Je relève,
je ne corrige pas.

### Quand le chronomètre démarre

**La restriction n'est plus un obstacle.** Le compte en est sorti le 09/11 à 10 h 20 UTC
et le journal de veille le donne `etat=ok` sans interruption depuis — vérifié le 10/11 à
8 h 54 UTC, avec `depense=0.00$` sur la journée, donc rien ne diffuse. Conséquence à ne pas
perdre de vue : `Review and publish` est de nouveau **actif**. Une publication par mégarde
partirait pour de vrai, et la file contient encore des brouillons allumés.

Les 48 h courent à partir de la **première impression**, pas de la création de la
campagne. Prévoir que Meta met quelques heures à sortir les annonces de revue.

## Ordre d'exécution — état au 10/11/2026, 10 h 30 UTC

Tout ce qui suit est **construit et sauvegardé en brouillon** sur le compte
`act_1213269786328068`. Identifiants : campagne `120253438539810763`, ensemble
`120253438539820763`, annonce `120253438539830763`.

1. ✅ Anciennes campagnes éteintes (AFR, Images S3, UGC S1, BE-CH).
2. ✅ **Formulaire créé et publié** — `Capital Nexus - Robot de trading (2026-11)`.
3. ✅ **Campagne `FR | Robot | S4`** : objectif Leads, enchère au volume, A/B test off,
   budget au niveau de l'ensemble, partage de budget entre ensembles **coupé**,
   catégorie spéciale **Financial products and services**, pays **France**
   (la Moldavie pré-remplie a été retirée aux deux endroits où elle apparaît).
4. ✅ **Ensemble `FR | Robot | Spot | S4`** : destination **Instant forms** seul
   (le mixte « Website and instant forms » exigeait un Pixel que le compte n'a pas),
   Page **Premier Pas en Bourse** (le défaut était « Marchés Décodés » — le formulaire
   aurait été inaccessible), localisation **France seule**, **100 $/jour**,
   départ programmé au **11/11/2026 00 h 00 GMT+3 = 10/11 21 h UTC**, soit la frontière
   de journée Meta.
5. ✅ **Annonce `FR | Robot | Vidéo`** : format vidéo unique, spot **9:16** par défaut et
   **4:5 (1080 × 1350)** affecté au groupe *Feeds, In-stream* — sans cela Meta recadre le
   9:16 pour le fil et coupe les sous-titres incrustés. Texte principal, titre, description
   et **CTA « Learn more »** posés et relus. Formulaire rattaché. Case **« média créé ou
   édité avec de l'IA » cochée** : les personnes des visuels et la voix du spot sont
   générées, c'est la réponse vraie.
6. 🔴 **Seconde annonce `FR | Robot | A`** (photo terrasse 4:5) — **bloquée** : la
   duplication est refusée, `Permission Error (#1487194)`, compte désactivé.
7. 🔴 **Publication sélective** — **impossible**, `Publish` est grisé. Quand elle
   redeviendra possible : décocher ligne par ligne, la file contient des brouillons
   anciens dont `FR | Prospects | UGC 50+ | S2`, **interrupteur sur ON**, qui partirait
   en diffusion s'il était publié par mégarde. Notre propre campagne a elle aussi son
   interrupteur sur ON (normal pour un brouillon neuf).
8. 🔴 **Allumage** — sans objet tant que le compte est désactivé. Le départ programmé au
   11/11 00 h 00 GMT+3 sera à repousser : une date passée fait démarrer la diffusion
   immédiatement à la publication.


### Ce que le compte a coûté le 09/11 avant qu'on l'arrête

Sorti de restriction à 10 h 20 UTC, il a dépensé **156,40 $** jusqu'à 15 h 35 sur l'ancien
angle. Le bilan cumulé de cet angle, lui, justifie à lui seul le changement : **977 $ pour
6 leads réellement appelables** sur 30 (16 non qualifiés, 7 doublons, 1 à traiter), soit
~163 $ le lead exploitable contre un objectif de 20 $. Le CPL de 33 $ affiché par Meta
était un mirage : il compte les doublons et les non qualifiés.

**Conséquence sur la mesure du test S4 : compter les leads « à appeler », pas les leads.**

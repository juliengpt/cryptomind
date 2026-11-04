# Routage des leads Meta → Google Sheets

Mis en place le 04/11/2026. **À lire avant de renommer un formulaire Meta.**

## Le dispositif

| Zap | Identifiant | Déclencheur | Filtre | Destination |
|---|---|---|---|---|
| `Capital Nexus - Leads Meta vers Google Sheets` (v6) | `385577237` | Page « Premier Pas en Bourse », **Any Form** | Form Name **ne contient pas** `ique` | onglet `Capital Nexus` |
| `(Copy) Capital Nexus - Leads Meta vers Google Sheets` | `385721004` | Formulaire **Afrique francophone** (id `29129623460031472`) | — | onglet `Afrique` |
| `Capital Nexus - Leads Belgique-Suisse vers Google Sheets` | `385726372` | Formulaire **Belgique et Suisse** (id `913637448382715`) | — | onglet `Belgique-Suisse` |

Un Zap s'ouvre directement par `https://zapier.com/editor/<identifiant>`.

## Quelle campagne alimente quel onglet

| Campagne Meta | Budget | Pays | Formulaire | Onglet |
|---|---|---|---|---|
| `FR \| Prospects \| UGC \| S1` | 200 $/j | France | Premier pas en bourse | `Capital Nexus` |
| `BE-CH \| Prospects \| Spot \| S1` | 30 $/j | Belgique, Suisse | Belgique et Suisse | `Belgique-Suisse` |
| `AFR \| Prospects \| Spot \| S1` | 20 $/j | SN, CI, CM, GA, BJ, TG, MA, TN | Afrique francophone | `Afrique` |

Chaque marché a **sa propre campagne**, et non un ensemble ajouté à celle de
France. En budget de campagne partagé, Meta arbitre vers le coût par lead le plus
bas : l'Afrique, où les CPM sont bien plus faibles, absorberait tout et les deux
autres marchés cesseraient de diffuser sans qu'aucune alerte ne le signale.

Les trois ensembles sont restreints à la **langue française** (`French (All)`).
Sans cela, la Belgique diffuserait surtout en néerlandais, la Suisse en allemand
et le Maghreb en arabe, pour des créations et des formulaires en français.

## Le mappage des colonnes

Les trois Zaps écrivent les mêmes 16 colonnes et en laissent 4 vides
(`lead_status`, `is_organic`, `Statut appel`, `Rappelé le`, `Notes`). Les colonnes
`R` à `T` sont réservées au suivi d'appel, saisi à la main : un Zap qui y écrirait
écraserait le travail du téléprospecteur.

La colonne `phone_number` reçoit une **apostrophe collée devant le jeton**, sans
espace. Sans elle, Google Sheets avale le `+` de l'indicatif : il le supprime à
l'**analyse** de la valeur, avant même de regarder le format de la cellule, donc
passer la colonne en texte ne suffit pas.

Attention en recréant un mappage : le sélecteur de données propose deux champs
homonymes qui ne diffèrent que par la casse. `EMAIL` et `FULL NAME` (en capitales)
sont les **questions du formulaire** ; `Email` et `Full Name` sont les valeurs
**analysées par Meta**. Ce sont ces dernières qu'il faut prendre.

## Le filtre `ique` — pourquoi cette valeur bizarre

Le Zap France écoute **tous** les formulaires de la Page, pour qu'une modification de
formulaire ne coupe pas la collecte en silence. Il faut donc en écarter les marchés
qui ont leur propre onglet. L'interface de Zapier a refusé quatre tentatives
d'ajout d'une **seconde** règle : elle écrasait systématiquement la condition de la
première. J'ai donc cherché une valeur unique couvrant les deux exclusions.

```
Capital Nexus - Afr[ique] francophone      → écarté
Capital Nexus - Belg[ique] et Suisse       → écarté
Capital Nexus - Premier pas en bourse      → passe
Capital Nexus - Intention elevee + SMS     → passe
```

**Conséquence à connaître :** tout nouveau formulaire dont le nom contient la suite
de lettres `ique` sera **silencieusement exclu** de l'onglet France. Si un jour vous
créez « Capital Nexus - Pratique du PEA », ses leads disparaîtront. Dans ce cas :
soit renommer le formulaire, soit remplacer le filtre par deux règles explicites.

## Le piège des identifiants de formulaire

Meta attribue un **nouvel identifiant** à un formulaire dès qu'on le modifie —
Zapier l'affiche lui-même dans l'écran du déclencheur. Les Zaps qui ciblent un
formulaire précis (Afrique, Belgique) **s'arrêtent alors sans alerte**.

Après toute modification d'un formulaire : rouvrir le Zap concerné et resélectionner
le formulaire dans la liste déroulante.

## Dépendance payante

Les trois Zaps et le filtre reposent sur des fonctionnalités **Zapier Pro**. À
l'expiration de l'essai, la collecte s'arrête **pour les trois marchés en même
temps**, sans notification dans la feuille.

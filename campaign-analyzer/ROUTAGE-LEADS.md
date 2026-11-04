# Routage des leads Meta → Google Sheets

Mis en place le 04/11/2026. **À lire avant de renommer un formulaire Meta.**

## Le dispositif

| Zap | Déclencheur | Filtre | Destination |
|---|---|---|---|
| `Capital Nexus - Leads Meta vers Google Sheets` (v6) | Page « Premier Pas en Bourse », **Any Form** | Form Name **ne contient pas** `ique` | onglet `Capital Nexus` |
| `(Copy) Capital Nexus - Leads Meta vers Google Sheets` | Formulaire **Afrique francophone** (id `29129623460031472`) | — | onglet `Afrique` |
| *(à créer)* Belgique/Suisse | Formulaire **Belgique et Suisse** (id `913637448382715`) | — | onglet `Belgique-Suisse` |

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

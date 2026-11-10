# Recours — restriction du compte `act_1213269786328068` (ADHL PrimeCore 4743)

**Date de la restriction :** 10/11/2026
**Motif affiché par Meta :** *« It looks like this account was created or used with an
automation that doesn't follow our rules. This goes against our Advertising Standards on
Account Integrity. »*
**Délai pour demander une révision :** 179 jours (donc jusque vers le 08/05/2027).
**Chemin :** Account Quality → le compte → **Request review**.

---

## Les faits, avant d'écrire quoi que ce soit

Le motif est exact. Deux automatisations ont touché le compte :

1. **Une surveillance permanente.** `veille-paiement.js` ouvrait Ads Manager dans un
   navigateur piloté (Playwright via AdsPower) **toutes les 15 minutes, 96 fois par jour**,
   depuis plusieurs jours. Elle lisait l'état de diffusion et la dépense pour alerter sur
   Telegram en cas de coupure de paiement. Elle ne cliquait rien, ne publiait rien.
   → **Mise en pause le 10/11/2026** (`state/VEILLE-EN-PAUSE`).

2. **Une session de construction de campagne**, le 10/11/2026 entre ~08 h 50 et ~10 h 20 UTC :
   création d'une campagne, d'un ensemble et d'une annonce, deux téléversements vidéo,
   plusieurs dizaines de navigations et de clics enchaînés. C'est la pointe d'activité qui a
   vraisemblablement déclenché la détection.
   → **Arrêtée.**

Aucune des deux ne visait à contourner la revue des annonces, à fabriquer de l'activité, ni
à simuler des utilisateurs sur la plateforme. Mais la règle ne porte pas sur l'intention :
elle interdit l'automatisation de l'interface. Il n'y a rien à contester sur le fond.

---

## Texte à coller dans « Request review »

> **Écrit pour l'équipe de révision de Meta. En anglais : c'est la langue de traitement la
> plus sûre pour ce type de dossier.**

```
I'm requesting a review of the restriction placed on ad account 1213269786328068 on
November 10, 2026.

I understand why it was flagged, and I'm not disputing it. Automated browser tooling was
used on this account: a monitoring script that opened Ads Manager every 15 minutes to check
delivery and billing status, and a scripted session on November 10 that built one campaign,
one ad set and one ad. The monitoring script only read account state; it did not click
through ad delivery controls, submit ads, or interact with users or content on the platform.
The intent was operational monitoring for a client account, not evasion of ad review and not
generation of inauthentic activity.

That tooling has been stopped. The scheduled monitoring was disabled on November 10, 2026,
and no automation now connects to this account. All future campaign work will be done
manually in Ads Manager.

This account advertises a financial services product for a client, with the Special Ad
Category "Financial products and services" declared and targeting limited to France. I'd ask
you to reinstate the account, and I accept that any further automated access would end it
permanently.
```

### Version française (pour vous, pas à coller)

> Je demande la révision de la restriction du compte 1213269786328068, posée le 10/11/2026.
>
> Je comprends le motif et je ne le conteste pas. Des outils automatisés ont bien piloté ce
> compte : un script de surveillance qui ouvrait Ads Manager toutes les 15 minutes pour lire
> l'état de diffusion et la facturation, et une session scriptée le 10/11 qui a construit une
> campagne, un ensemble et une annonce. Le script de surveillance ne faisait que lire ; il ne
> touchait pas aux commandes de diffusion, ne soumettait pas d'annonces et n'interagissait ni
> avec des utilisateurs ni avec des contenus. L'objectif était la surveillance opérationnelle
> d'un compte client, pas le contournement de la revue ni la fabrication d'activité.
>
> Ces outils sont arrêtés. La surveillance planifiée a été désactivée le 10/11/2026 et plus
> aucune automatisation ne se connecte au compte. Tout le travail futur se fera à la main.
>
> Ce compte diffuse un produit financier pour un client, avec la catégorie spéciale
> « Financial products and services » déclarée et un ciblage limité à la France. Je demande
> la réactivation, et j'accepte qu'un nouvel accès automatisé y mette fin définitivement.

---

## Trois avertissements avant d'envoyer

1. **L'engagement doit être vrai.** La dernière phrase engage. Si l'automatisation reprend
   après réactivation, un second signalement est en général définitif. Ne l'envoyez que si
   vous acceptez de travailler ce compte à la main — ou de ne pas le reprendre du tout.

2. **Ne niez pas.** Le motif est automatique et documenté côté Meta. Un recours qui conteste
   les faits se fait rejeter sans examen. Reconnaître, expliquer l'usage, prouver l'arrêt :
   c'est le seul angle qui a une chance.

3. **Une seule demande.** Multiplier les demandes de révision est lui-même un signal négatif.
   Une demande, puis on attend.

---

## Ce qui reste si la révision échoue

- **Les brouillons** (`FR | Robot | S4` et sa structure) sont attachés à ce compte. Ils
  disparaissent avec lui. Le contenu, lui, est tout entier dans
  `creatives/capital-nexus/robot-s4.md` : textes, spécifications, décisions. Reconstructible
  sur un autre compte en une heure, à la main.
- **Le formulaire instantané** `Capital Nexus - Robot de trading (2026-11)` appartient à la
  **Page** *Premier Pas en Bourse*, pas au compte publicitaire. Il survit, et la connexion
  Zapier aussi.
- **La Page** n'est pas sanctionnée à ce stade. À surveiller : une sanction de compte
  publicitaire peut s'étendre au portefeuille business (c'est ce qui s'est passé en août
  2026 sur QK 395080).
- **Les 118 leads** déjà collectés sont dans la feuille, hors de Meta.

---

## ⚠️ Vérifié le 10/11/2026 au soir — les portefeuilles étaient déjà restreints le 2 novembre

Relevé dans Account Quality (profil AdsPower du client), onglet « Recent account issues »,
fenêtre Oct 12 → Nov 10 :

| Portefeuille | Statut | Date | Comptes pub |
|---|---|---|---|
| **ADH 03654158692** | 🔴 Restricted | **2 nov. 2026** | 1 |
| **Adhunt Apex Core 425** | 🔴 Restricted | **2 nov. 2026** | 0 |
| **Adhunt Apex Core 449** | pas dans les litiges en cours | — | 1 |

**Conséquence sur le récit du recours :** la restriction des portefeuilles **précède de huit
jours** la session d'automatisation du 10/11. Elle ne peut pas en découler. Ce qui reste
attribuable à l'automatisation, c'est la restriction du **compte publicitaire**
`act_1213269786328068` du 10/11, dont Meta affiche explicitement le motif « automation ».
Ce sont deux sanctions distinctes, à deux niveaux différents, à deux dates différentes.

**Ne pas empiler les demandes de révision.** Trois boutons « Request review » sont
disponibles (deux portefeuilles + le compte pub). Les envoyer ensemble le même jour est
exactement le signal de masse qu'on cherche à éviter. Ordre recommandé :
1. lire le **motif affiché** de chaque restriction de portefeuille (clic sur la ligne ou « … ») ;
2. vérifier l'état réel d'**Adhunt Apex Core 449** dans « View my accounts » — « Recent account
   issues » ne couvre que 30 jours, une sanction plus ancienne n'y figure pas ;
3. décider ensuite quoi contester, et une seule chose à la fois.

**Signal de réseau — à prendre au sérieux.** La nomenclature `Adhunt Apex Core 425` /
`Adhunt Apex Core 449` / `ADH 03654158692`, trois portefeuilles à **0 Page** et **2 personnes**
chacun, dont deux tombés le même jour, est le profil exact du réseau `Xmeta ###### / QK ######`
démantelé en août 2026 (voir `restriction-business-qk395080` en mémoire). Motif Meta
correspondant : « association avec des comptes non fiables ». Un recours sur un actif isolé
de ce type aboutit rarement.

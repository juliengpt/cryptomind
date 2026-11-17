# S1 — Spot télé OuvreBox « On construit, vous décidez »

Format spot de pub télé (format n°2 de la méthode Tison). Pas de témoignage,
pas de regard caméra, voix off. 9:16, ~20 s, **un plan par seconde**.

Méthode complète : `../../methode-video-ia.md`.

---

## 1. L'histoire

**Ce dont on ne part pas :** d'une page blanche. On part de la structure du spot
chicorée analysé dans la vidéo « 3 formats de pub » — une journée ordinaire,
le produit qui ponctue trois moments, puis la signature. C'est une forme de spot
de service éprouvée, et elle se transpose.

**L'histoire :** une journée de Claire. Trois moments où quelque chose lui
parvient de sa boutique. À chaque fois, ce n'est pas du travail : c'est **une
décision**, et elle prend dix secondes. Entre les trois, elle vit sa journée.
À la fin, elle referme l'ordinateur et sort.

**Pourquoi cette histoire-là.** Elle vient directement de la FAQ du site :
*« Je dois m'occuper de quelque chose ? — De la décision. Pas de la technique. »*
C'est la seule promesse que le service tient réellement.

**Ce que l'histoire ne doit PAS dire.** Surtout pas « revenu passif » : le post 4
du client dit noir sur blanc *« ce n'est pas passif »*. Le spot montre donc un
travail qui existe et qui se fait **ailleurs**, pas un travail qui n'existe pas.
Aucune notification de vente chiffrée, aucun compteur, aucun billet.

---

## 2. Le personnage

**Claire, 36 ans.** Française, profession indépendante ou cadre. Volontairement
ordinaire : ce n'est pas une femme d'affaires de banque d'images.

- Cheveux châtains mi-longs, attachés sans soin, quelques mèches qui s'échappent
- Pull uni, jean. Aucun logo, aucune marque
- Peu ou pas de maquillage, teint réel, cernes légers le matin
- Visage quelconque et crédible, pas un visage de mannequin

**Réalisme hérité, pas prompté.** La fiche part d'une **vraie photographie sous
licence** utilisée comme référence de lumière, de cadrage et de grain — jamais
pour reproduire la personne. Le prompt impose explicitement un visage différent.
Raison, citée dans deux des trois vidéos : une image générée depuis du texte seul
donne « ce look trop parfait, trop bien cadré, bien illuminé, on dirait un
shooting studio ».

**Fiche de référence :** close-up de face, close-up de profil, trois-quarts
gauche et droite, corps entier de face et de dos — **tête retirée sur les plans
de corps**, pour que le modèle s'appuie sur les close-ups pour le visage.

---

## 3. Les décors — une fiche par lieu

| Lieu | Moment | Lumière |
|---|---|---|
| **D1** Cuisine d'appartement français | 7 h 40 | fenêtre froide côté gauche, pièce sombre |
| **D2** Rue de ville, immeubles en pierre | 11 h | gris couvert, asphalte humide |
| **D3** Table de café, intérieur | 13 h | tungstène chaud, fond flou |
| **D4** Salon, canapé, lampe basse | 21 h | ambre, une seule source |

---

## 4. Les règles du film — verrouillées de scène en scène

À recopier à l'identique dans chaque prompt de génération. C'est ce qui empêche
les décors et la colorimétrie de se contredire d'un plan à l'autre.

- **Caméra :** à hauteur d'œil, légèrement portée, jamais sur trépied
- **Objectif :** 35 mm f/2 ; faible profondeur de champ sur les plans serrés
- **Colorimétrie :** désaturée. Verts et gris froids le jour, ambre le soir.
  Pas de bleu numérique, pas de contraste publicitaire
- **Grain :** argentique fin, visible dans les ombres
- **Jamais de regard caméra.** Ce n'est pas un témoignage, et le site n'en veut
  plus — voir la mémoire `revenus-ouvrebox`
- **Jamais de sourire publicitaire.** Expression neutre ou concentrée
- **Aucun logo, aucune marque, aucun texte lisible.** Le texte arrive en
  post-production, posé par-dessus l'image
- **Aucun écran lisible.** Un écran montre des formes, jamais des chiffres

---

## 5. La voix off

Texte, à retravailler à l'oral avant génération :

> Créer la société au Royaume-Uni.
> Monter la boutique. Choisir les produits.
> Lancer les campagnes. Tenir les comptes.
>
> Ça, c'est notre travail.
>
> Le vôtre tient en un mot : décider.
>
> OuvreBox. On construit, vous décidez.
> Tout se fait en ligne.

**Voix :** ElevenLabs « Nadine » (choix client du 03/11). Promptée : débit posé,
registre documentaire, aucune emphase commerciale.

**Conformité.** Aucun revenu, aucune projection, aucune interpellation
personnelle, aucune promesse d'appel. On parle du travail fourni, pas du gain.

---

## 6. Le texte à l'écran — en post, par-dessus l'image

Trois incrustations seulement, dans l'identité du site, **superposées à l'image
qui continue de tourner** :

| à ~5 s | `Notre travail` |
| à ~12 s | `Le vôtre : décider` |
| à ~17 s | `OuvreBox` + `ouvrebox.com` |

Jamais de carte plein cadre. C'est l'erreur qui avait transformé la première
version en diaporama.

---

## 7. Découpage — 15 plans pour 15,84 s

Segments de parole relevés au `silencedetect` : 0,00–1,86 / 2,19–3,13 /
3,37–4,39 / 4,63–5,73 / 5,94–6,84 / 7,07–8,63 / 8,98–11,27 / 11,81–14,41 /
14,77–15,70.

**Règle de mise en scène, non négociable :** la voix énumère *notre* travail,
donc l'image ne le montre jamais. Elle montre sa journée à elle. Un plan où on
la verrait monter la boutique détruirait le contraste et contredirait la
promesse. La seule action liée au service, dans tout le spot, est **un pouce qui
tape une fois** au plan 9.

| # | début | durée | plan | décor |
|---|---|---|---|---|
| 1 | 0,00 | 1,10 | De dos, elle verse le café | D1 |
| 2 | 1,10 | 1,09 | Gros plan : sa main pose la tasse | D1 |
| 3 | 2,19 | 1,18 | De profil, elle regarde par la fenêtre | D1 |
| 4 | 3,37 | 1,26 | Gros plan : elle renoue ses cheveux | D1 |
| 5 | 4,63 | 1,26 | De dos, elle marche dans la rue | D2 |
| 6 | 5,89 | 1,18 | Gros plan : ses pas sur l'asphalte mouillé | D2 |
| 7 | 7,07 | 0,95 | Elle s'assoit à la table du café | D3 |
| 8 | 8,02 | 0,96 | Gros plan visage, elle regarde dehors | D3 |
| 9 | 8,98 | 0,96 | **Gros plan : son pouce tape l'écran une fois** | D3 |
| 10 | 9,94 | 0,94 | Elle repose le téléphone face contre table | D3 |
| 11 | 10,88 | 0,93 | Elle sort du cadre, dans la rue | D2 |
| 12 | 11,81 | 1,00 | Elle s'assoit sur le canapé, lampe allumée | D4 |
| 13 | 12,81 | 1,00 | Gros plan : elle referme un ordinateur portable | D4 |
| 14 | 13,81 | 1,00 | Plan large : elle se lève et sort du cadre | D4 |
| 15 | 14,81 | 1,03 | Le canapé vide, la lampe, la pièce qui se pose | D4 |

Les coupes tombent sur les frontières de parole à 2,19 / 3,37 / 4,63 / 7,07 /
8,98 / 11,81.

**Surplus assumé.** On génère plus de plans que les quinze nécessaires. Sur les
quatorze plans qu'il génère pour une pub de 23 s, Tison en jette plusieurs à voix
haute ; le surplus n'est pas du gaspillage, c'est ce qui permet le choix
éditorial.

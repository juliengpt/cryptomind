# Méthode Maxence Tison — notes de lecture intégrale

**Source :** transcriptions complètes de trois vidéos de la chaîne
`youtube.com/@maxencetison_fr`, 17 162 mots, relues en entier le 16/11/2026.

- `tRzNdzGUQYA` — Pub UGC (5 347 mots)
- `BF_VMvkW9Q` — Trois formats de pub (7 616 mots)
- `JOMQi-4GCAc` — Vidéo ultra-réaliste (4 199 mots)

> **Note honnête.** Une première version de ce document, écrite le matin du
> 16/11, ne retenait que quatre principes de surface : voix off continue, clips
> générés longs et coupés court, B-roll sur les raccords, image de référence
> volontairement imparfaite. C'était une lecture en diagonale. Les trois reels
> OuvreBox produits à partir de cette version ne suivent pas la méthode : ils
> n'ont ni histoire, ni fiches de référence, ni cohérence verrouillée, et le
> texte y occupe le plein cadre au lieu d'être posé par-dessus l'image. Ce
> document-ci remplace l'autre.

---

## Les trois formats qu'il produit

Il ne fait pas « des vidéos IA ». Il fait trois choses précises, et il nomme
chacune :

1. **UGC** — une créatrice de contenu présente le produit. Le format qui
   convertit le mieux en publicité aujourd'hui, et celui que les marques payent
   plusieurs centaines d'euros la vidéo.
2. **Spot de pub télé** — pas de témoignage, une tranche de vie, voix off,
   ~15 plans pour 15 secondes.
3. **Dialogue animé** — deux personnages, champ/contre-champ, ton humoristique.

Aucun des trois n'est un explicatif à cartes typographiques.

---

## 1. L'histoire d'abord — l'étape que tout le monde saute

> « Cette étape c'est probablement la plus importante alors que beaucoup de
> personnes vont la bâcler voire la zapper totalement. Une bonne vidéo, avant
> d'être une bonne qualité d'image ou une bonne génération, c'est avant tout une
> **bonne histoire**. »

Et le remède au syndrome de la page blanche :

> « Ne pas chercher à réinventer la roue. Le but c'est de partir de quelque
> chose qui t'a marqué — un film, un livre, une histoire, une vidéo sur Insta —
> et de l'adapter à ta propre sauce. »

Sur la publicité UGC, la même chose, appliquée littéralement : il part d'une pub
TikTok concurrente qu'il **télécharge**, et il la décortique.

Puis on raconte l'histoire à Claude avec ses propres mots, et on en ressort une
**bible** :

> « Ton Claude va te sortir une bible avec les personnages, les décors, les
> lumières, les grandes règles du film. Et c'est ce document qui va servir de
> référence pour rédiger l'intégralité des prompts qui vont venir par la suite,
> et pour garantir une cohérence. »

## 2. Le brief — trois agents, pas un

Sur la pub UGC il monte ce qui imite un brief d'agence :

| Agent | Entrée | Sortie |
|---|---|---|
| Analyste vidéo | la pub concurrente | structure, plans, composition, actrice, décor |
| Transcripteur | la pub concurrente | le script mot à mot |
| Analyste produit | l'URL de la page produit | cible, arguments marketing, **et dans quel environnement le produit doit se trouver** |

> « L'idée là, c'est de venir mimer ce qu'on aurait comme brief de la part d'une
> agence. Je reçois des briefs tous les jours : voilà notre produit, qui on est,
> à qui ça s'adresse, ce qu'on veut mettre en avant, des exemples d'autres
> collaborations et le style qu'on aimerait que tu réutilises. »

Pour l'analyse d'une vidéo il utilise **Gemini 3.1 Pro**, « probablement l'un des
meilleurs modèles » sur ce point.

## 3. Le personnage part d'une vraie photo, jamais d'un prompt

C'est le point que j'avais complètement raté.

> « Moi ce que j'aime bien faire, c'est **ne pas** ouvrir Nano Banana ou ChatGPT
> et dire "fais-moi une athlète dans tel environnement". Je préfère toujours
> partir d'image d'inspiration. »

Il ouvre **Pinterest**, tape `female athlete`, et prend une **vraie photo d'une
vraie personne**. Puis il la régénère avec des modifications : changer
l'arrière-plan, enlever les logos, changer la couleur de cheveux, modifier
légèrement la forme du visage, la faire regarder caméra. Le but n'est pas de
copier la personne, c'est d'hériter de son réalisme.

La raison, dite deux fois dans deux vidéos différentes :

> « Quand vous générez sans référence image, vous allez avoir ce look un peu trop
> parfait, trop bien cadré, bien illuminé, la lumière est nickel, on dirait que
> c'est un shooting studio. Sauf que là ce qu'on veut c'est un style UGC, et
> c'est de base pas exactement là où l'IA est bonne. »

Et quand l'image est bonne, elle l'est par ses défauts :

> « L'image est **volontairement imparfaite**. Elle n'est pas parfaitement
> coiffée, il y a des petits cheveux qui partent partout, elle n'est pas
> parfaitement cadrée ni éclairée. Mais ça tombe bien, c'est ce qu'on veut. Ce
> n'est pas une image parfaite, c'est une image qu'**aurait pu prendre** cette
> créatrice chez elle. »

Sur le choix du modèle d'image, même logique : il compare GPT Image 2.5,
Nano Banana Pro et Seedream, et garde Seedream — « **c'est pas celles qui sont le
plus parfaites, mais justement c'est ce niveau d'imperfection que je viens
chercher** pour avoir quelque chose qui paraisse réel ».

## 4. Les fiches de référence — trois types, toutes obligatoires

**Fiche produit** — le produit sous tous ses angles, boîte ouverte et fermée.

> « Si vous donnez une seule image de votre produit, l'IA ne peut pas avoir
> toutes les informations, tous les angles, ce qu'il y a derrière, comment la
> boîte se comporte quand on l'ouvre. Alors que si on donne tous les angles, on
> réduit le risque d'incohérences. »

**Fiche personnage** — close-up de face, close-up de profil, 3/4 gauche et
droite, corps entier de face et de dos. Avec une finesse :

> « La tête sur ces corps-là a été enlevée explicitement dans le prompt pour
> éviter que le modèle se base sur l'intégralité de ce corps, où la tête serait
> en bien plus petit. Ça permet de s'assurer que le modèle prenne bien en compte
> ce close-up pour me recréer. »

Et la justification concrète du profil — l'exemple de la boucle d'oreille :

> « Si vous créez une image du côté gauche de son visage et qu'elle a une boucle
> d'oreille ici, mais que vous régénérez à partir d'une image de référence de
> face seulement, l'image de face ne sait pas qu'il y a une boucle d'oreille, et
> donc vous allez avoir des incohérences. »

**Fiche décor** — une par lieu, minimum.

> « C'est une étape que souvent les gens vont avoir tendance à oublier ou à
> bâcler. Ce sont ces lieux qui vont déterminer tout ce qui va se passer dans la
> vidéo. »

Dans les prompts de décor, au-delà de la description : **le type de caméra,
l'objectif, la colorimétrie et le grain** — « et ce qui est important, c'est que
ce soit **verrouillé de scène en scène** ».

## 5. Le script, puis une vingtaine d'idées de plans

Il demande les deux d'un coup :

> « Je voudrais que tu me donnes un script à faire dire à mon actrice qui va
> durer environ une vingtaine de secondes, **et une vingtaine d'idées de plans**
> à faire faire par mon actrice. »

Exemples de plans qu'il obtient : face caméra sur la piste, chaussures en main ;
gros plan visage ; déballage de la boîte ; gros plan chaussures ; contre-plongée
où elle montre la chaussure vers la caméra ; détail des lacets serrés ; deux
pieds qui tapent au sol ; selfie miroir vertical ; marche lente vers la ligne de
départ.

Puis un second agent transforme chaque idée en prompt vidéo, **séparés par un
tiret et un retour à la ligne** — uniquement pour pouvoir les découper
automatiquement et les passer en **batch** au générateur.

Et sur le script :

> « Rebossez toujours les scripts avec votre petit ton humain, comme si vous
> étiez en train de parler, parce que l'IA ça va toujours sonner un peu trop IA. »

## 6. La génération — en lot, avec les mêmes références partout

Chaque plan est généré avec **exactement les mêmes images de référence** : la
fiche personnage **et** les photos produit. C'est ça qui tient la cohérence.

Dans la vidéo cinématique, le prompt vidéo contient, dans cet ordre :
1. la découpe en plans **avec timecodes** — « trois plans : un sur les trois
   premières secondes, un de la seconde 3 à 5,5, et un de 5,5 à 8 » ;
2. le style, la texture, le réalisme de la peau ;
3. **le mappage explicite des références** — « image 1 c'est le voyageur, image 2
   le chien, image 3 le maître-chien, image 6 la scène » ;
4. ce qui se passe dans chaque plan.

Pour le spot télé, un seul prompt contient le **shot breakdown complet** :

> « On a une vidéo de 15 secondes et on voit qu'on a **15 shots. Donc une image
> par seconde.** Chaque shot est ultra bien détaillé. »

**Durées :** clips de 4 s (UGC) ou 5 s (cinéma), jamais 30 s d'un coup —
> « si tu as un problème de génération à un moment, c'est beaucoup plus facile à
> récupérer sur un petit clip de 5 secondes que sur une vidéo de 30 ».

**Résolution :** 720p pour tester, et
> « ça sert à rien d'aller au-delà de 1080p puisque quand vous allez publier sur
> les réseaux ça va être compressé ».

**La boucle brouillon → validation → montée en qualité** (vidéo cinématique) :
générer **tous** les clips en 480p, vérifier la cohérence de bout en bout, et
seulement ensuite passer en 1080p.
> « Avant d'augmenter la qualité, génère l'intégralité de tes clips pour être
> sûr qu'ils soient cohérents d'un clip à l'autre et qu'il n'y ait pas de
> problème dans l'histoire. »

**Dépenser sur l'image, pas sur la vidéo :**
> « Passe le plus de temps possible sur la génération des images parce que ça
> coûte bien moins cher. Il vaut mieux sécuriser autant que possible le réalisme
> du côté des images, puisque ce sont ces images-là qui vont générer les vidéos.
> Une bonne vidéo, c'est avant tout de bonnes images. »

## 7. On jette beaucoup — et c'est prévu

Sur 14 plans générés pour une pub de 23 secondes, il commente à voix haute :

> « Ce plan-là complètement nul, on dirait qu'elle se prend sur un miroir qui est
> sur une piste d'athlétisme, ça n'a aucun sens. »
> « On voit de l'autre côté de la chaussure, ça a complètement merdé, et on n'a
> pas le bon logo. **C'est pas grave, on pourrait éventuellement utiliser le
> début.** »
> « Ce plan-là, un petit peu bizarre, mais il y a peut-être une seconde ou deux à
> réutiliser. »
> « La fin est intéressante quand elle court, mais le début où elle part dans
> l'autre sens n'a aucun sens. »

Le plan de la montre n'est pas utilisé du tout. **Le surplus n'est pas du
gaspillage, c'est la méthode.**

## 8. La voix

Trois règles, confirmées dans deux vidéos :

1. **Jamais le modèle vidéo pour la parole française.** Sur Seedance :
   « quand il faut parler français il est très mauvais. Je m'en fous, c'est pas
   de l'audio que je veux, c'est uniquement de l'image. » Seule exception citée :
   Gemini Omni Flash 1.1, « il sait parler français plutôt bien ».
2. **La voix se prompte** comme une image — voix, langue, débit, tonalité,
   intonation, et les mots à accentuer : « insister avec énergie sur *super
   légère* ». Il fait écouter la version non promptée puis la version promptée :
   l'écart est net.
3. **La cohérence d'un clip à l'autre tient au bloc de description de la voix**,
   recollé à l'identique dans chaque génération.
   > « Autant pour l'image il n'y a pas de problème puisqu'on donne la même image
   > de référence. En revanche pour la voix, on n'a pas cette information. »

Il préfère **Gemini 3.1 Flash TTS** à ElevenLabs pour les voix publicitaires.

## 9. Le montage — et le point que j'avais inversé

**Le texte se pose PAR-DESSUS l'image, en post-production.**

> « Ce qu'on va aussi rajouter au montage, c'est le texte que je suis venu poser
> tout simplement **au-dessus de ma vidéo**. J'aurais pu le générer directement
> dans la vidéo, mais honnêtement ça rajoute une complexité qui n'est pas
> nécessaire, et c'est beaucoup plus facile de venir modifier ce texte, son
> positionnement, sa couleur, la police, en postprod. »

C'est exactement l'inverse de ce que j'avais fait : des cartes plein cadre qui
**alternent** avec l'image. Pendant la moitié de la durée, il n'y a alors plus
aucune image animée à l'écran — et c'est précisément ça qui produit la sensation
de diaporama.

Le reste du montage :

- **Le B-roll se pose sur le raccord.**
  > « Ces images de B-roll ont un usage caché : je vais les positionner au
  > montage **pile au-dessus du raccord** entre clip 1 / clip 2 et clip 2 /
  > clip 3, pour qu'il n'y ait pas de faux raccord bizarre. »
- **Extraction de frame pour enchaîner.** La dernière image du plan N devient
  l'image de référence du plan N+1, pour qu'un geste se poursuive.
- **Champ/contre-champ.** Un croquis de la géométrie de la scène fait dans Canva,
  pour que le modèle comprenne les axes — puis retournement horizontal de l'image
  pour obtenir le contre-champ.
- **Recaler la voix à la main.** Une réplique tombait trop tôt : il l'a découpée
  et décalée.
- **De la musique.** « J'ai rajouté l'audio et également une petite musique pour
  renforcer l'effet d'une publicité. »
- **Des fondus sur les sauts sonores.** Entre deux plans où le bruit du moteur
  n'était pas le même, un fondu plutôt qu'une coupe franche.

## 10. Ce qu'il dit du travail restant

> « Si vous vous dites "ah oui mais il y a encore du montage" — bah oui. Et il y
> en aura encore longtemps, parce que la vraie créativité c'est ce que vous
> faites de ces images. L'IA est très bonne pour générer. Mais **l'assemblage, le
> choix éditorial, le découpage, ça reste à vous**, et c'est comme ça que vous
> allez vous distinguer. »

Et sur l'enjeu, dans la vidéo cinématique :

> « Ce niveau de réalisme, c'est précisément pour ça que les marques sont prêtes
> à payer, et c'est ça qui va te distinguer de **l'océan de slop IA** qui inonde
> les réseaux. »

Les trois symptômes qu'il cite du slop : la peau qui fait plastique ; les
personnages qui changent de tête d'un plan à l'autre ; les décors incohérents.
Les trois se règlent par les fiches de référence.

---

## Chiffres

| | |
|---|---|
| Clip généré, UGC | 4 s |
| Clip généré, cinéma | 5 s |
| Clip monté | 1 à 2 s |
| Spot télé | 15 s = **15 plans**, un par seconde |
| Plans générés pour une pub de 23 s | ~14 à 20, dont plusieurs jetés |
| Test / livraison | 480p ou 720p, puis **1080p maximum** |
| Film cinéma d'une minute | 180 crédits en brouillon, 980 pour la montée en 1080p, 20 pour les fiches |

---

## Application à OuvreBox

**Le format UGC est à écarter**, malgré son efficacité. Il repose sur une fausse
créatrice qui témoigne. Le site porte déjà trois faux témoignages nominatifs
(photos Unsplash, identités inventées) que j'ai signalés comme pratique
commerciale trompeuse — en ajouter en vidéo aggraverait le problème sur un
service de création de société.

**Le format spot télé est le bon.** Pas de témoignage, une tranche de vie, voix
off, 15 plans pour 15 secondes. Reste à faire, dans l'ordre :

1. Décortiquer deux ou trois publicités existantes de services B2C — pas de
   concurrent direct crédible, donc chercher du côté des néobanques et des
   services comptables en ligne.
2. Écrire l'histoire, puis la bible.
3. Fiche personnage (depuis une vraie photo Pinterest, pas un prompt) et fiches
   décor pour chaque lieu, avec caméra, objectif, colorimétrie et grain
   verrouillés.
4. Script ~20 s retravaillé à l'oral, puis ~20 idées de plans.
5. Génération en lot, mêmes références partout, 4 s par clip, en brouillon.
6. Validation de l'enchaînement complet avant toute montée en qualité.
7. Montage : coupe à 1-2 s, B-roll sur les raccords, **texte posé par-dessus
   l'image**, voix off promptée, musique.

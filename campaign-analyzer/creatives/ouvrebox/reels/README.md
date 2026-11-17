# Reels OuvreBox

Trois reels 1080 × 1920 pour la Page `facebook.com/ouvrebox/`, tirés des posts
Facebook (`../posts-facebook.md`).

| | Sujet | Durée | Plans | Source |
|---|---|---|---|---|
| `R1.mp4` | Où part l'argent d'une vente à 60 € | 33,60 s | 22 | post 2 |
| `R2.mp4` | Ce que le dropshipping n'est pas | 30,72 s | 20 | post 4 |
| `R3.mp4` | Trois erreurs qui tuent une boutique | 29,44 s | 18 | post 8 |

---

## La méthode

Tirée de l'analyse de la chaîne Maxence Tison (`../methode-video-ia.md`).

**Voix off continue, images qui changent toutes les 1 à 2 secondes.** Personne ne
parle face caméra. Ça supprime la synchronisation labiale, et ça évite d'avoir à
inventer une cliente — voir la réserve sur les faux témoignages dans la mémoire
`revenus-ouvrebox`.

**Les coupes sont calées sur la voix.** Les pauses réelles de chaque piste sont
relevées avec `ffmpeg -af silencedetect=noise=-34dB:d=0.35`, et reportées en
commentaire en tête de chaque `.plan`. Chaque carte tombe sur une frontière de
phrase. `montage.sh` refuse de monter si l'écart entre l'image et la voix dépasse
0,15 s.

**Le texte en local, l'image animée en IA.** Les modèles massacrent encore le
français accentué, et l'identité du site existe déjà. Donc les cartes sont
fabriquées en HTML → Playwright, et les plans filmés viennent de l'IA. C'est ce
que Tison dit lui-même : la machine génère, l'assemblage reste humain.

**Les plans filmés sont de vrais clips, pas des images fixes animées.** Chaque
image de référence (`gpt_image_2`) est ensuite animée en clip de 4 s par
`cinematic_studio_video_v2` en `start_image`. La main qui scelle le carton bouge
réellement, la caméra avance réellement dans la rue. Un zoom appliqué par-dessus
une photo fixe ne produit qu'un diaporama, ce qui s'entend tout de suite à
l'écran.

**Générer long, couper court.** Les clips durent 4,04 s et on n'en garde que 1 à
1,8 s. Le champ `entree` du `.plan` choisit l'endroit où le mouvement est le
meilleur — et permet de récupérer la partie propre d'un clip raté, exactement la
technique de Tison.

**Un clip réutilisé repart d'un point d'entrée différent**, donc c'est un autre
morceau de pellicule, pas un recadrage déguisé. Dans R1 le carton revient à 2,4 s :
la main s'y retire et sort du cadre, rien à voir avec le premier passage.

**Le mouvement est vérifié, pas supposé.** Chaque clip passe au
`ffmpeg -vf freezedetect` et à un comptage d'images qui changent. Deux clips sont
revenus quasi figés (`c-bureau` à 3 images, `c-enveloppe` à 6) et ont été
régénérés jusqu'à 51 et 60. Pour un sujet immobile comme une enveloppe sur un
paillasson, seule l'instruction **caméra portée** a produit du mouvement réel.

**La vidéo couvre les raccords.** Entre deux cartes typographiques il y a presque
toujours un plan filmé, pour qu'aucune coupe texte-sur-texte ne tombe à nu.

**Tout se comprend sans le son.** Les cartes portent l'intégralité de
l'argumentation. Sur Facebook la majorité des vues sont muettes.

---

## Production

```bash
node R1-cartes.js          # cartes de R1 (la barre de répartition)
node R23-cartes.js         # cartes de R2 et R3
bash montage.sh R1         # lit R1.plan + sources/voix-R1.mp3 → R1.mp4
bash montage.sh R2
bash montage.sh R3
```

Un `.plan` est une ligne par plan : `durée|fichier|entrée`. L'entrée vaut `fixe`
(carte, aucun mouvement, le texte reste net) ou **un nombre** = le point d'entrée
en secondes dans le clip vidéo. Les lignes `#` sont ignorées.

Deux garde-fous dans `montage.sh` : il refuse de monter si l'image et la voix
divergent de plus de 0,15 s, et si un point d'entrée tombe trop tard dans un clip
pour que le plan tienne sa durée.

Pour un nouveau reel : générer la voix, relever les silences, générer les images
de référence, **les animer en clips**, vérifier le mouvement, écrire les cartes,
écrire le `.plan`, monter.

Coût observé : **~9 crédits par reel pour la voix et les images, plus 4 crédits
par clip animé.** Le modèle `cinematic_studio_3_0` coûte 20 crédits le clip pour
une qualité qui ne le justifiait pas ici.

Les clips sortent en 716 × 1280 à 24 i/s et sont remontés en 1080 × 1920 au
lanczos. Les cartes, elles, sont natives en 1080 × 1920 : le texte ne perd rien,
et c'est lui qui porte l'argumentation.

## Voix

ElevenLabs « Nadine », `165d9309-bb17-56ff-964a-5d6a38dab92f`, via
`generate_audio` avec `variant: "elevenlabs"`.

**Ne pas mettre d'indications de jeu dans le prompt** — ElevenLabs les lit à voix
haute. Le rythme se règle à la ponctuation et aux sauts de ligne.

## Règles de contenu respectées

- Aucun revenu chiffré, aucune projection. Voir la mémoire `revenus-ouvrebox`.
- Aucune personne nommée, aucun témoignage, aucun visage identifiable.
- Aucune interpellation personnelle (Meta interdit de laisser entendre qu'on
  connaît la situation du lecteur).
- Le seul pourcentage de rémunération est le 10 %, et R1 le qualifie
  explicitement : « une structure contractuelle, pas une prévision de revenu ».
- Les plans photo ne portent ni texte, ni logo, ni plaque d'immatriculation.

## Reste à faire

- **Pas de lit sonore.** Les trois reels sont en voix seule.
- **La publication est manuelle**, côté client : Business Suite → Planificateur.

---

# S1 — Spot télé « On construit, vous décidez »

`S1.mp4` — 15,70 s, **15 plans**, un par seconde. C'est le format n°2 de Tison,
refait après lecture intégrale des trois transcriptions. Il remplace R1, R2 et R3,
qui ne suivaient pas la méthode.

Histoire, personnage, décors et règles du film : `S1-bible.md`.

## Ce qui change par rapport à R1/R2/R3

| | R1-R3 | S1 |
|---|---|---|
| Histoire | aucune, les posts lus en voix off | une journée, écrite d'abord |
| Personnage | aucun | fiche 5 vues, cohérent sur 15 plans |
| Décors | 13 images sans lien | 4 fiches, caméra/objectif/colorimétrie/grain verrouillés |
| Texte | cartes **plein cadre**, alternant avec l'image | **incrusté par-dessus** l'image qui continue |
| Part de l'image animée | ~50 % | **100 %** |

## Production

```bash
node S1-incrustations.js   # 3 incrustations alpha -> clips-cartes/inc-*.mov
bash S1-montage.sh         # image + incrustations + voix -> S1.mp4
```

Les clips sont dans `clips-s1/`, les fiches de référence dans `s1/`.
18 plans générés pour 15 utilisés — le surplus est la méthode, pas du gaspillage.

## Contrôles passés

- `freezedetect` + comptage d'images qui changent sur chaque clip ; quatre plans
  trop mous régénérés en caméra portée (`s08` 3→34, `s11` 8→43, `s13`, `s15`).
- `s15` est resté figé malgré deux tentatives : une pièce vide ne bouge pas. Il
  a été remplacé par **`s14` à un autre point d'entrée** (3,0 s), là où elle sort
  du cadre — la technique du même clip relu ailleurs.
- Le logo Apple apparaissait sur le capot fermé à 3,8 s du plan 13 : point
  d'entrée recalé pour finir avant.
- Écart image/voix : 0,00 s.

## Reste à faire

- **Pas de musique.** Tison en ajoute systématiquement sur ses spots.
- La publication reste manuelle, côté client.

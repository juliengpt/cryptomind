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

**Le texte en local, la photo en IA.** Les modèles d'image massacrent encore le
français accentué, et l'identité du site existe déjà. Donc les cartes sont
fabriquées en HTML → Playwright, et seuls les plans photo viennent de
`gpt_image_2`. C'est ce que Tison dit lui-même : la machine génère, l'assemblage
reste humain.

**La photo couvre les raccords.** Entre deux cartes typographiques il y a presque
toujours un plan photo, pour qu'aucune coupe texte-sur-texte ne tombe à nu.

**Une photo réutilisée change de sens de zoom** (`avant` / `arriere`), ce qui la
fait lire comme un plan différent plutôt que comme une répétition.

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

Un `.plan` est une ligne par plan : `durée|fichier|mouvement`, mouvement valant
`fixe` (cartes, pour que le texte reste net) ou `avant` / `arriere` (photos).
Les lignes `#` sont ignorées.

Pour un nouveau reel : générer la voix, relever les silences, écrire les cartes,
écrire le `.plan`, monter. Coût observé : **~9 crédits Higgsfield par reel**
(une voix ElevenLabs + 6 ou 7 images).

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

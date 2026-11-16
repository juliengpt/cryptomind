# Reel 1 — « Où part l'argent d'une vente à 60 € »

Format 9:16, 1080 × 1920. Cible ~30 s. Issu du post 2.

Méthode : voix off continue, images qui changent toutes les 1 à 2 secondes.
Personne ne parle face caméra — ça supprime la synchronisation labiale **et** la
tentation d'inventer une cliente. Voir `../methode-video-ia.md`.

---

## Voix off — texte exact

> Une vente à soixante euros.
> Vous pensez qu'il en reste quarante.
>
> Le fournisseur en prend une part.
> La publicité qui a amené ce client, une autre. Et c'est la plus grosse.
> Les frais de transaction. La TVA. La logistique.
>
> Ce qui reste n'est jamais ce que les gens imaginent.
>
> C'est pour ça que les marges affichées dans les formations ne veulent rien dire.
> Elles oublient le coût d'acquisition.
>
> Chez OuvreBox, dix pour cent du chiffre d'affaires reviennent au gérant de la
> boutique. Les quatre-vingt-dix restants couvrent tout le reste.
>
> On préfère l'écrire que le sous-entendre.

**Voix :** ElevenLabs « Nadine ». Débit posé, ton factuel, jamais commercial.
Accentuer « quarante », « la plus grosse », « jamais », « rien dire », « sous-entendre ».

---

## Découpage — un plan par 1 à 2 secondes

| # | Type | Contenu | Durée |
|---|---|---|---|
| 1 | Typo | `60 €` plein cadre, fond crème | 1,4 s |
| 2 | Photo | Mains qui scellent un carton d'expédition, lumière d'atelier | 1,2 s |
| 3 | Typo | `Vous pensez qu'il en reste 40 €` | 1,6 s |
| 4 | Photo | Entrepôt, rayonnage de cartons, vue basse | 1,2 s |
| 5 | Typo | Barre qui se vide — segment **fournisseur** | 1,4 s |
| 6 | Photo | Écran d'ordinateur portable, tableau de bord de campagne | 1,3 s |
| 7 | Typo | Barre — segment **publicité**, le plus large | 1,8 s |
| 8 | Photo | Terminal de paiement, carte qui passe | 1,1 s |
| 9 | Typo | Barre — **transaction**, **TVA**, **logistique** en cascade | 2,2 s |
| 10 | Photo | Camion de livraison urbain, matin | 1,2 s |
| 11 | Typo | Le reste du segment, minuscule | 1,8 s |
| 12 | Photo | Bureau de comptable, papiers, calculatrice | 1,3 s |
| 13 | Typo | `Les marges affichées oublient le coût d'acquisition` | 2,4 s |
| 14 | Photo | Personne de dos devant une vitrine de boutique, ville | 1,4 s |
| 15 | Typo | `10 %` / `90 %` — la répartition OuvreBox | 2,6 s |
| 16 | Typo | Signature `ouvrebox.com` + cube isométrique | 2,0 s |

Les plans photo servent de **B-roll posé sur les raccords** entre les cartes
typographiques, pour qu'aucune coupe ne tombe à nu.

---

## Règles respectées

- Aucun revenu chiffré, aucune projection. Voir la mémoire `revenus-ouvrebox`.
- Aucune personne nommée, aucun témoignage.
- Aucune interpellation personnelle.
- Le seul chiffre de rémunération est `10 %`, qui est la structure contractuelle.
- Les « 60 € » sont un exemple de **répartition d'une vente**, pas un gain.

## Production

- Typo : `reels/R1-cartes.js` (Playwright, HTML → PNG 1080×1920), même palette que
  les visuels de posts — vert `#1A8917`, corail `#FF7755`, crème `#F7F5F0`,
  Inter + Instrument Serif.
- Photo : `gpt_image_2` en 9:16, puis animation `cinematic_studio_3_0`.
- Montage : ffmpeg, `reels/R1-montage.sh`.

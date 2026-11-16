#!/usr/bin/env bash
# Montage du reel R1 « Ou part l'argent d'une vente » — 1080x1920, 30 fps.
#
# Les coupes sont calees sur les pauses reelles de la voix off, relevees avec
# ffmpeg silencedetect (voir R1-ou-part-largent.md). La voix dure 33,60 s et la
# somme des plans vaut exactement 33,60 s.
#
# Cartes typographiques : fixes, pour que le texte reste net.
# Plans photo : leger mouvement d'appareil (zoompan), sens alterne, afin qu'une
# meme photo reutilisee plus loin se lise comme un plan different.
set -euo pipefail

BASE="C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/reels"
TMP="$BASE/tmp-plans"
SORTIE="$BASE/R1-ou-part-largent.mp4"
VOIX="$BASE/sources/voix.mp3"

rm -rf "$TMP"; mkdir -p "$TMP"

# duree | fichier | mouvement (fixe | avant | arriere)
PLANS=(
  "1.75|cartes/01-soixante.png|fixe"
  "1.20|sources/p02-carton.png|avant"
  "1.40|cartes/03-quarante.png|fixe"
  "1.10|sources/p04-entrepot.png|arriere"
  "1.40|cartes/05-fournisseur.png|fixe"
  "1.15|sources/p06-ecran.png|avant"
  "1.65|cartes/07-publicite.png|fixe"
  "1.25|cartes/08-trente-cinq.png|fixe"
  "1.10|sources/p08-terminal.png|avant"
  "1.40|cartes/09-cascade.png|fixe"
  "1.50|sources/p10-camion.png|arriere"
  "1.70|cartes/11-ce-qui-reste.png|fixe"
  "1.20|sources/p12-bureau.png|avant"
  "1.60|cartes/12-marges-affichees.png|fixe"
  "1.20|sources/p14-vitrine.png|avant"
  "1.90|cartes/13-cout-acquisition.png|fixe"
  "1.35|sources/p02-carton.png|arriere"
  "2.60|cartes/15-repartition.png|fixe"
  "1.40|sources/p04-entrepot.png|avant"
  "2.20|cartes/18-dix-pour-cent.png|fixe"
  "1.30|sources/p10-camion.png|avant"
  "2.25|cartes/16-signature.png|fixe"
)

LISTE="$TMP/liste.txt"
: > "$LISTE"
total=0
i=0

for p in "${PLANS[@]}"; do
  IFS='|' read -r duree fichier mouv <<< "$p"
  i=$((i+1))
  out=$(printf "%s/plan%02d.mp4" "$TMP" "$i")
  src="$BASE/$fichier"

  if [ ! -f "$src" ]; then echo "MANQUANT : $src" >&2; exit 1; fi

  case "$mouv" in
    avant)   z="z='min(1.0+0.00055*on,1.14)'" ;;
    arriere) z="z='max(1.14-0.00055*on,1.0)'" ;;
    fixe)    z="" ;;
  esac

  if [ -z "$z" ]; then
    # Carte : aucun mouvement, le texte doit rester parfaitement net.
    vf="scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p"
  else
    # Photo : on sur-echantillonne avant le zoom pour ne pas perdre en finesse.
    vf="scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,\
zoompan=${z}:d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30,format=yuv420p"
  fi

  ffmpeg -y -hide_banner -loglevel error \
    -loop 1 -framerate 30 -t "$duree" -i "$src" \
    -vf "$vf" -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$out"

  echo "file '$out'" >> "$LISTE"
  total=$(awk -v a="$total" -v b="$duree" 'BEGIN{printf "%.2f", a+b}')
  printf "  plan %02d  %5.2fs  %-34s %s\n" "$i" "$duree" "$(basename "$fichier")" "$mouv"
done

echo "--- duree image cumulee : ${total}s"
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$VOIX" \
  | xargs printf -- "--- duree voix off     : %ss\n"

# Assemblage, puis la voix. -shortest aligne sur la plus courte des deux pistes.
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$LISTE" \
  -i "$VOIX" \
  -c:v copy -c:a aac -b:a 192k -shortest \
  -movflags +faststart "$SORTIE"

rm -rf "$TMP"
echo ""
echo "Reel : $SORTIE"
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name \
  -of default=nw=1 "$SORTIE"

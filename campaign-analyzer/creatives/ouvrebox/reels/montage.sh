#!/usr/bin/env bash
# Montage d'un reel OuvreBox — 1080x1920, 30 fps.
#
#   bash montage.sh R2
#
# Lit <nom>.plan (une ligne par plan : duree|fichier|mouvement), assemble, puis
# colle la voix sources/voix-<nom>.mp3. La somme des durees du plan doit valoir
# la duree de la voix : le script le verifie et refuse de monter sinon.
#
# Les durees ne sont pas choisies au hasard : elles sont calees sur les pauses
# reelles de la voix, relevees avec `ffmpeg -af silencedetect`.
#
# Mouvements : fixe (cartes, pour que le texte reste net)
#              avant / arriere (photos, zoom lent ; le sens alterne pour qu'une
#              photo reutilisee plus loin se lise comme un plan different)
set -euo pipefail

NOM="${1:?usage: montage.sh <R1|R2|R3>}"
BASE="C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/reels"
PLAN="$BASE/$NOM.plan"
VOIX="$BASE/sources/voix-$NOM.mp3"
SORTIE="$BASE/$NOM.mp4"
TMP="$BASE/tmp-$NOM"

[ -f "$PLAN" ] || { echo "plan introuvable : $PLAN" >&2; exit 1; }
[ -f "$VOIX" ] || { echo "voix introuvable : $VOIX" >&2; exit 1; }

rm -rf "$TMP"; mkdir -p "$TMP"
LISTE="$TMP/liste.txt"; : > "$LISTE"
total=0; i=0

while IFS='|' read -r duree fichier mouv; do
  # Saute les lignes vides et les commentaires.
  case "${duree// /}" in ''|'#'*) continue ;; esac
  duree="${duree// /}"; fichier="${fichier// /}"; mouv="${mouv// /}"

  i=$((i+1))
  out=$(printf "%s/plan%02d.mp4" "$TMP" "$i")
  src="$BASE/$fichier"
  [ -f "$src" ] || { echo "MANQUANT : $src" >&2; exit 1; }

  case "$mouv" in
    avant)   z="z='min(1.0+0.00055*on,1.14)'" ;;
    arriere) z="z='max(1.14-0.00055*on,1.0)'" ;;
    fixe)    z="" ;;
    *) echo "mouvement inconnu : $mouv" >&2; exit 1 ;;
  esac

  if [ -z "$z" ]; then
    vf="scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p"
  else
    # Sur-echantillonnage avant le zoom, sinon le recadrage ramollit l'image.
    vf="scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,\
zoompan=${z}:d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30,format=yuv420p"
  fi

  ffmpeg -y -hide_banner -loglevel error \
    -loop 1 -framerate 30 -t "$duree" -i "$src" \
    -vf "$vf" -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$out"

  echo "file '$out'" >> "$LISTE"
  total=$(awk -v a="$total" -v b="$duree" 'BEGIN{printf "%.2f", a+b}')
  printf "  %02d  %5.2fs  %-30s %s\n" "$i" "$duree" "$(basename "$fichier")" "$mouv"
done < "$PLAN"

dvoix=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$VOIX")
ecart=$(awk -v a="$total" -v b="$dvoix" 'BEGIN{d=a-b; printf "%.2f", (d<0?-d:d)}')
printf -- "--- %d plans | image %ss | voix %.2fs | ecart %ss\n" "$i" "$total" "$dvoix" "$ecart"

# Au-dela de 0,15 s l'image et la voix se desynchronisent de facon visible.
if awk -v e="$ecart" 'BEGIN{exit !(e>0.15)}'; then
  echo "ECART TROP GRAND — plan non monte. Ajuster $NOM.plan." >&2
  rm -rf "$TMP"; exit 1
fi

ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$LISTE" -i "$VOIX" \
  -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$SORTIE"

rm -rf "$TMP"
echo ""
echo "Reel : $SORTIE"
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name \
  -of default=nw=1 "$SORTIE"

#!/usr/bin/env bash
# Montage du spot S1 — 1080x1920, 30 fps.
#
#   bash S1-montage.sh
#
# Trois etapes :
#   1. piste image : decoupe de S1.plan dans les clips de 4 s
#   2. incrustations texte composees PAR-DESSUS l'image, avec leur alpha
#   3. voix off
#
# La difference avec les reels precedents tient entierement a l'etape 2. Avant,
# le texte occupait le plein cadre et remplacait l'image une seconde sur deux ;
# c'est ce qui faisait le diaporama. Ici l'image ne s'arrete jamais.
set -euo pipefail

BASE="C:/Users/v2cloud/Documents/Landing-page/campaign-analyzer/creatives/ouvrebox/reels"
PLAN="$BASE/S1.plan"
VOIX="$BASE/sources/voix-S1.mp3"
SORTIE="$BASE/S1.mp4"
TMP="$BASE/tmp-S1"
INC="$BASE/clips-cartes"

rm -rf "$TMP"; mkdir -p "$TMP"
LISTE="$TMP/liste.txt"; : > "$LISTE"
total=0; i=0
CADRE="scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920"

# ---------------------------------------------------- 1. piste image
while IFS='|' read -r duree fichier entree; do
  case "${duree// /}" in ''|'#'*) continue ;; esac
  duree="${duree// /}"; fichier="${fichier// /}"; entree="${entree// /}"
  i=$((i+1))
  out=$(printf "%s/p%02d.mp4" "$TMP" "$i")
  src="$BASE/$fichier"
  [ -f "$src" ] || { echo "MANQUANT : $src" >&2; exit 1; }

  ffmpeg -y -hide_banner -loglevel error \
    -ss "$entree" -i "$src" -t "$duree" \
    -vf "${CADRE},fps=30,format=yuv420p" -an \
    -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$out"

  reel=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$out")
  if awk -v a="$reel" -v b="$duree" 'BEGIN{exit !(b-a>0.05)}'; then
    echo "CLIP TROP COURT ligne $i : $fichier @${entree}s -> ${reel}s au lieu de ${duree}s" >&2
    exit 1
  fi

  echo "file '$out'" >> "$LISTE"
  total=$(awk -v a="$total" -v b="$duree" 'BEGIN{printf "%.2f", a+b}')
  printf "  %02d  %5.2fs  %-24s @%ss\n" "$i" "$duree" "$(basename "$fichier")" "$entree"
done < "$PLAN"

dvoix=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$VOIX")
ecart=$(awk -v a="$total" -v b="$dvoix" 'BEGIN{d=a-b; printf "%.2f", (d<0?-d:d)}')
printf -- "--- %d plans | image %ss | voix %.2fs | ecart %ss\n" "$i" "$total" "$dvoix" "$ecart"
if awk -v e="$ecart" 'BEGIN{exit !(e>0.15)}'; then
  echo "ECART TROP GRAND — non monte." >&2; rm -rf "$TMP"; exit 1
fi

ffmpeg -y -hide_banner -loglevel error -f concat -safe 0 -i "$LISTE" \
  -c:v copy "$TMP/image.mp4"

# ------------------------------------- 2. incrustations par-dessus l'image
# Chaque .mov est decale a son instant d'apparition (setpts) puis compose.
# eof_action=pass : l'image continue une fois l'incrustation terminee.
ffmpeg -y -hide_banner -loglevel error \
  -i "$TMP/image.mp4" \
  -i "$INC/inc-1-notre-travail.mov" \
  -i "$INC/inc-2-decider.mov" \
  -i "$INC/inc-3-signature.mov" \
  -filter_complex "\
[1:v]setpts=PTS+7.07/TB,format=rgba[o1];\
[2:v]setpts=PTS+11.81/TB,format=rgba[o2];\
[3:v]setpts=PTS+14.81/TB,format=rgba[o3];\
[0:v][o1]overlay=0:0:eof_action=pass:enable='between(t,7.07,8.99)'[a];\
[a][o2]overlay=0:0:eof_action=pass:enable='between(t,11.81,14.42)'[b];\
[b][o3]overlay=0:0:eof_action=pass:enable='between(t,14.81,15.85)',format=yuv420p[v]" \
  -map "[v]" -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$TMP/avec-texte.mp4"

# ------------------------------------------------------------ 3. la voix
ffmpeg -y -hide_banner -loglevel error \
  -i "$TMP/avec-texte.mp4" -i "$VOIX" \
  -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$SORTIE"

rm -rf "$TMP"
echo ""
echo "Spot : $SORTIE"
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name \
  -of default=nw=1 "$SORTIE"

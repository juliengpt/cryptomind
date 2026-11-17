#!/usr/bin/env bash
# Montage d'un reel OuvreBox — 1080x1920, 30 fps.
#
#   bash montage.sh R2
#
# Lit <nom>.plan, assemble, puis colle la voix sources/voix-<nom>.mp3.
#
# Format d'une ligne de plan :  duree|fichier|entree
#
#   entree = "fixe"   -> image fixe (carte typographique), aucun mouvement,
#                        pour que le texte reste parfaitement net.
#   entree = un nombre -> point d'entree en secondes dans un CLIP VIDEO.
#                        On genere des clips de 4 s et on n'en garde que 1 a 2 s :
#                        le point d'entree choisit le morceau ou le mouvement est
#                        le meilleur, et permet de recuperer la partie propre d'un
#                        clip rate. C'est le « generer long, couper court ».
#
# Les durees sont calees sur les pauses reelles de la voix, relevees avec
# `ffmpeg -af silencedetect`. Le script refuse de monter si l'image et la voix
# divergent de plus de 0,15 s.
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
total=0; i=0; nclips=0; ncartes=0

# Les clips sortent en 716x1280 : on remonte en 1080x1920 au lanczos. Les cartes
# sont deja natives en 1080x1920, donc le texte ne perd rien.
CADRE="scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920"

while IFS='|' read -r duree fichier entree; do
  case "${duree// /}" in ''|'#'*) continue ;; esac
  duree="${duree// /}"; fichier="${fichier// /}"; entree="${entree// /}"

  i=$((i+1))
  out=$(printf "%s/plan%02d.mp4" "$TMP" "$i")
  src="$BASE/$fichier"
  [ -f "$src" ] || { echo "MANQUANT : $src" >&2; exit 1; }

  if [ "$entree" = "fixe" ]; then
    ncartes=$((ncartes+1))
    ffmpeg -y -hide_banner -loglevel error \
      -loop 1 -framerate 30 -t "$duree" -i "$src" \
      -vf "${CADRE},format=yuv420p" \
      -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$out"
    marque="carte"
  else
    case "$entree" in
      ''|*[!0-9.]*) echo "entree invalide ligne $i : '$entree'" >&2; exit 1 ;;
    esac
    nclips=$((nclips+1))
    # -ss avant -i : decodage rapide ; -t apres : duree exacte conservee.
    ffmpeg -y -hide_banner -loglevel error \
      -ss "$entree" -i "$src" -t "$duree" \
      -vf "${CADRE},fps=30,format=yuv420p" -an \
      -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p "$out"
    marque="clip @${entree}s"

    # Un clip tronque donnerait un plan trop court et desynchroniserait la suite.
    reel=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$out")
    if awk -v a="$reel" -v b="$duree" 'BEGIN{exit !(b-a>0.05)}'; then
      echo "CLIP TROP COURT ligne $i : $fichier @${entree}s donne ${reel}s au lieu de ${duree}s" >&2
      exit 1
    fi
  fi

  echo "file '$out'" >> "$LISTE"
  total=$(awk -v a="$total" -v b="$duree" 'BEGIN{printf "%.2f", a+b}')
  printf "  %02d  %5.2fs  %-30s %s\n" "$i" "$duree" "$(basename "$fichier")" "$marque"
done < "$PLAN"

dvoix=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$VOIX")
ecart=$(awk -v a="$total" -v b="$dvoix" 'BEGIN{d=a-b; printf "%.2f", (d<0?-d:d)}')
printf -- "--- %d plans (%d clips, %d cartes) | image %ss | voix %.2fs | ecart %ss\n" \
  "$i" "$nclips" "$ncartes" "$total" "$dvoix" "$ecart"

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

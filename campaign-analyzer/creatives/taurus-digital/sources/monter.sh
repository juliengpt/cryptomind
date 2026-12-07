#!/usr/bin/env bash
# Montage du spot TAURUS DIGITAL 9:16 : prise Kling 20 s + carton taureau, habillage, voix, musique.
# Usage : bash monter.sh <prise.mp4> <taureau.mp4> <sortie.mp4>
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PRISE="$1"; TAUREAU="$2"; SORTIE="$3"
DUREE=25
XF_OFF=19.45   # debut du fondu vers le carton (le logo arrive a 19.9 s)
XF_D=0.4

python "$ICI/habillage.py" "$DUREE" | ffmpeg -hide_banner -loglevel warning -y \
  -i "$PRISE" -i "$TAUREAU" \
  -f rawvideo -pix_fmt rgba -s 1080x1920 -r 30 -i - \
  -i "$ICI/vo/vo1.mp3" -i "$ICI/audio/musique.mp3" \
  -filter_complex "
    [0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,format=yuv420p[p];
    [1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,format=yuv420p[t];
    [p][t]xfade=transition=fade:duration=${XF_D}:offset=${XF_OFF},trim=0:${DUREE},setpts=PTS-STARTPTS[base];
    [base][2:v]overlay=0:0:format=auto,format=yuv420p[v];
    [3:a]aresample=48000,adelay=300|300,apad,atrim=0:${DUREE}[vo];
    [4:a]aresample=48000,atrim=0:${DUREE},asetpts=PTS-STARTPTS,volume='if(lt(t,22.3),0.30,0.30+min(1,(t-22.3)/0.8)*0.45)':eval=frame,afade=t=out:st=24.0:d=1.0[mus];
    [vo][mus]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=11,aresample=48000[a]
  " \
  -map "[v]" -map "[a]" -t "$DUREE" \
  -c:v libx264 -preset slow -crf 18 -profile:v high -pix_fmt yuv420p \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart \
  "$SORTIE"
echo "OK -> $SORTIE"

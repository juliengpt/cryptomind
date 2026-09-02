# Assemble les créas PNG en vidéos MP4 15s (zoom lent Ken Burns) pour Meta.
# Usage : powershell -File make_videos.ps1
$ff = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
if (-not $ff) { Write-Error "ffmpeg introuvable"; exit 1 }

$dir = Join-Path $PSScriptRoot "out"
$specs = @(
    @{ suffix = "1x1";  w = 1080; h = 1080 },
    @{ suffix = "9x16"; w = 1080; h = 1920 }
)

foreach ($angle in @("A", "B", "C")) {
    foreach ($s in $specs) {
        $png = Join-Path $dir "$angle-$($s.suffix).png"
        $mp4 = Join-Path $dir "$angle-$($s.suffix).mp4"
        if (-not (Test-Path $png)) { Write-Warning "manquant: $png"; continue }
        $w2 = $s.w * 2; $h2 = $s.h * 2
        # zoom 1.00 -> 1.10 sur 15s (375 frames a 25fps), upscale x2 pour eviter le jitter
        $vf = "scale=${w2}:${h2},zoompan=z='1+0.10*on/375':d=375:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=$($s.w)x$($s.h):fps=25,format=yuv420p"
        & $ff -y -loglevel error -loop 1 -framerate 25 -i $png -vf $vf -t 15 -c:v libx264 -preset medium -crf 20 -movflags +faststart $mp4
        if ($LASTEXITCODE -eq 0) { $kb = [math]::Round((Get-Item $mp4).Length / 1MB, 1); Write-Output "OK  $(Split-Path $mp4 -Leaf)  ($kb Mo)" }
        else { Write-Warning "ECHEC: $mp4" }
    }
}

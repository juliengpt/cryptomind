#!/usr/bin/env python
"""Génération des visuels IA (Gemini) pour les 3 angles de la campagne Crypto-Mind.

Usage :
    set GEMINI_API_KEY=AIza...   (ou $env:GEMINI_API_KEY='AIza...')
    python gen_visuals.py            # tous les angles, tous les formats
    python gen_visuals.py --angle A  # un seul angle
    python gen_visuals.py --pro      # modèle Pro (4K, plus lent)

Les visuels sont générés SANS texte (le texte/CTA est composé ensuite en HTML/CSS,
car Meta pénalise le texte incrusté et les modèles IA gèrent mal la typo française).
Sortie : ./out/<angle>-<format>.png
"""
import argparse
import os
import sys
from pathlib import Path

from google import genai
from google.genai import types

FLASH = "gemini-2.5-flash-image"
PRO = "gemini-3-pro-image-preview"

OUT = Path(__file__).parent / "out"

# Formats Meta : (suffixe, aspect ratio API)
FORMATS = [
    ("1x1", "1:1"),      # feed carré 1080x1080
    ("4x5", "3:4"),      # feed vertical ~1080x1350 (3:4 = plus proche dispo)
    ("9x16", "9:16"),    # story / reels 1080x1920
]

BASE_STYLE = (
    "Professional fintech advertising photography, cinematic lighting, deep navy blue and "
    "electric cyan color palette with subtle gold accents, premium modern aesthetic, "
    "high production value, sharp focus, no text, no letters, no words, no logos, no numbers"
)

ANGLES = {
    "A": {
        "name": "investisseur",
        "prompt": (
            "A confident French man in his 40s in an elegant home office at dusk, viewed from "
            "a three-quarter angle, looking thoughtfully at a sleek desktop screen displaying "
            "abstract glowing market data visualizations (blurred, unreadable), a cup of coffee "
            "and a notebook on the desk, warm interior light mixing with cool screen glow, "
            "conveying calm decision-making and financial seriousness. " + BASE_STYLE
        ),
    },
    "B": {
        "name": "preuve",
        "prompt": (
            "Macro close-up of a futuristic translucent glass interface floating above a dark "
            "desk surface, holographic candlestick chart patterns and neural network nodes made "
            "of light (abstract, unreadable), one human fingertip about to touch the interface, "
            "shallow depth of field, conveying transparency and cutting-edge technology. "
            + BASE_STYLE
        ),
    },
    "C": {
        "name": "debutant",
        "prompt": (
            "A relaxed young French woman in her early 30s at a bright kitchen table in the "
            "morning, learning on a laptop whose screen shows a clean minimal dashboard with "
            "soft glowing shapes (abstract, unreadable), a croissant and orange juice beside "
            "her, natural window light, genuine curious smile, conveying accessible guided "
            "learning and confidence. " + BASE_STYLE
        ),
    },
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--angle", choices=list(ANGLES), help="générer un seul angle")
    ap.add_argument("--pro", action="store_true", help="modèle Pro (4K)")
    ap.add_argument("--formats", default=None, help="ex: 1x1,9x16")
    args = ap.parse_args()

    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        print("Erreur : GEMINI_API_KEY non définie.")
        return 1

    client = genai.Client(api_key=key)
    model = PRO if args.pro else FLASH
    fmts = FORMATS if not args.formats else [f for f in FORMATS if f[0] in args.formats.split(",")]
    angles = {args.angle: ANGLES[args.angle]} if args.angle else ANGLES

    OUT.mkdir(exist_ok=True)
    ok = fail = 0
    for key_, spec in angles.items():
        for suffix, ratio in fmts:
            dest = OUT / f"{key_}-{spec['name']}-{suffix}.png"
            print(f"[{model}] angle {key_} ({spec['name']}) {ratio} -> {dest.name}")
            try:
                resp = client.models.generate_content(
                    model=model,
                    contents=spec["prompt"],
                    config=types.GenerateContentConfig(
                        response_modalities=["IMAGE"],
                        image_config=types.ImageConfig(aspect_ratio=ratio),
                    ),
                )
                saved = False
                for part in resp.candidates[0].content.parts:
                    if getattr(part, "inline_data", None) and part.inline_data.data:
                        dest.write_bytes(part.inline_data.data)
                        print(f"   OK ({dest.stat().st_size // 1024} Ko)")
                        saved = True
                        ok += 1
                        break
                if not saved:
                    print("   ECHEC : pas d'image dans la réponse")
                    fail += 1
            except Exception as e:  # noqa: BLE001
                print(f"   ECHEC : {e}")
                fail += 1
    print(f"\nTerminé : {ok} générés, {fail} échecs. Dossier : {OUT}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

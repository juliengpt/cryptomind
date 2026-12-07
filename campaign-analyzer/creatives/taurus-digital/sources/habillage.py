# Habillage du spot TAURUS DIGITAL : sous-titres + carton final.
# Ecrit des images RGBA 1080x1920 brutes sur stdout, a 30 i/s, pour ffmpeg.
# Usage : python habillage.py <duree_s> [--png t1,t2,...]  (--png : vignettes de controle)
import sys, os, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
ICI = os.path.dirname(os.path.abspath(__file__))
F = lambda w, s: ImageFont.truetype(os.path.join(ICI, "fonts", f"PlusJakartaSans-{w}.ttf"), s)

BLEU = (71, 123, 255)        # --electric #477BFF
BLANC = (255, 255, 255)
BLANC72 = (255, 255, 255, 184)

VO = 0.3  # decalage de la voix off dans le montage

# (debut, fin, texte) en temps de la voix off ; **...** = mot surligne en bleu
SOUS_TITRES = [
    (0.08, 1.62, "Vous postez tard le soir,"),
    (1.65, 2.90, "vous refaites votre site,"),
    (2.92, 4.62, "vous boostez une pub…"),
    (4.70, 6.05, "et rien ne **décolle.**"),
    (6.21, 7.98, "Le problème, ce n'est pas l'effort."),
    (8.08, 9.80, "C'est l'absence de **stratégie.**"),
    (9.94, 11.62, "**Taurus Digital** relie tout :"),
    (11.72, 14.10, "votre marque, vos réseaux, votre site,"),
    (14.21, 15.82, "dans **un seul plan clair.**"),
    (15.90, 16.70, "Et chaque mois,"),
    (16.75, 18.25, "un rapport que vous comprenez."),
    (18.37, 19.30, "**Sans jargon.**"),
]
CARTON = 19.40 + VO          # "Taurus Digital." -> logo
CTA = 20.61 + VO             # "Parlons de votre projet."

FONT_ST = F("ExtraBold", 64)
MAXW = 900
CY = 1270                    # centre vertical du bloc de sous-titres


def jetons(texte):
    """Decoupe en mots avec indicateur de surlignage."""
    out, hl = [], False
    for morceau in texte.split("**"):
        for mot in morceau.split():
            out.append((mot, hl))
        hl = not hl
    return out


def lignes(mots, font):
    sp = font.getlength(" ")
    res, cur, w = [], [], 0
    for mot, hl in mots:
        lw = font.getlength(mot)
        if cur and w + sp + lw > MAXW:
            res.append(cur); cur, w = [], 0
        w = w + (sp if cur else 0) + lw
        cur.append((mot, hl))
    if cur:
        res.append(cur)
    return res


def rendu_sous_titre(texte):
    font = FONT_ST
    mots = jetons(texte)
    ls = lignes(mots, font)
    asc, desc = font.getmetrics()
    lh = asc + desc + 18
    img = Image.new("RGBA", (W, lh * len(ls) + 60), (0, 0, 0, 0))
    txt = Image.new("RGBA", img.size, (0, 0, 0, 0))
    pills = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dt, dp = ImageDraw.Draw(txt), ImageDraw.Draw(pills)
    sp = font.getlength(" ")
    y = 30
    for ligne in ls:
        lw = sum(font.getlength(m) for m, _ in ligne) + sp * (len(ligne) - 1)
        x = (W - lw) / 2
        # pilules : mots surlignes consecutifs fusionnes
        i = 0
        while i < len(ligne):
            if ligne[i][1]:
                j, x0, xx = i, x, x
                while j < len(ligne) and ligne[j][1]:
                    xx += font.getlength(ligne[j][0]) + (sp if j + 1 < len(ligne) and ligne[j + 1][1] else 0)
                    j += 1
                dp.rounded_rectangle([x0 - 16, y + 4, xx + 16, y + asc + desc + 4], radius=18, fill=BLEU + (255,))
                for k in range(i, j):
                    x += font.getlength(ligne[k][0]) + sp
                i = j
            else:
                x += font.getlength(ligne[i][0]) + sp
                i += 1
        x = (W - lw) / 2
        for mot, hl in ligne:
            dt.text((x, y), mot, font=font, fill=BLANC + (255,))
            x += font.getlength(mot) + sp
        y += lh
    # ombre douce sous le texte (lisibilite sur fond clair ou sombre)
    a = txt.split()[3].filter(ImageFilter.GaussianBlur(9))
    ombre = Image.new("RGBA", img.size, (8, 12, 24, 0))
    ombre.putalpha(a.point(lambda v: int(v * 0.85)))
    img.alpha_composite(ombre, (0, 3))
    img.alpha_composite(pills)
    img.alpha_composite(txt)
    return img


def logo_mark(taille):
    s = 4  # sur-echantillonnage
    n = 40 * s
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=11 * s, fill=BLEU + (255,))
    sw = 2.6 * s

    def bez(p0, p1, p2, p3, k=40):
        return [tuple(((1 - t) ** 3) * a + 3 * ((1 - t) ** 2) * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e
                      for a, b, c, e in zip(p0, p1, p2, p3)) for t in (i / k for i in range(k + 1))]
    # M10 9.5 C10 15.1 14.5 18 20 18 S30 15.1 30 9.5
    pts = bez((10, 9.5), (10, 15.1), (14.5, 18), (20, 18)) + bez((20, 18), (25.5, 18), (30, 15.1), (30, 9.5))[1:]
    pts = [(x * s, y * s) for x, y in pts]
    d.line(pts, fill=BLANC + (255,), width=int(sw), joint="curve")
    for x, y in (pts[0], pts[-1]):
        r = sw / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=BLANC + (255,))
    cx, cy, r = 20 * s, 25 * s, 7 * s
    d.ellipse([cx - r - sw / 2, cy - r - sw / 2, cx + r + sw / 2, cy + r + sw / 2], outline=BLANC + (255,), width=int(sw))
    return im.resize((taille, taille), Image.LANCZOS)


def texte_espace(draw, xy, txt, font, fill, track):
    x, y = xy
    for ch in txt:
        draw.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + track
    return x


def largeur_espace(txt, font, track):
    return sum(font.getlength(c) + track for c in txt) - track


def rendu_lockup():
    fp, fs = F("ExtraBold", 54), F("Medium", 54)
    track = 54 * 0.12
    mark = logo_mark(104)
    w1 = largeur_espace("TAURUS", fp, track)
    w2 = largeur_espace("DIGITAL", fs, track)
    gap, esp = 26, fp.getlength(" ") + track
    tw = 104 + gap + w1 + esp + w2
    im = Image.new("RGBA", (int(tw) + 4, 120), (0, 0, 0, 0))
    im.alpha_composite(mark, (0, 8))
    d = ImageDraw.Draw(im)
    asc, desc = fp.getmetrics()
    ty = 8 + (104 - (asc + desc)) / 2 + 4
    x = texte_espace(d, (104 + gap, ty), "TAURUS", fp, BLANC + (255,), track)
    texte_espace(d, (x - track + esp, ty), "DIGITAL", fs, BLANC72, track)
    return im


def rendu_cta():
    f1, f2 = F("ExtraBold", 72), F("SemiBold", 44)
    im = Image.new("RGBA", (W, 230), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    t1 = "Parlons de votre projet."
    d.text(((W - f1.getlength(t1)) / 2, 10), t1, font=f1, fill=BLANC + (255,))
    t2 = "taurus-digital.com"
    x2 = (W - f2.getlength(t2)) / 2
    d.text((x2, 122), t2, font=f2, fill=(205, 219, 255, 255))
    d.rounded_rectangle([x2, 186, x2 + f2.getlength(t2), 192], radius=3, fill=BLEU + (255,))
    return im


def ease(u):
    u = max(0.0, min(1.0, u))
    return 1 - (1 - u) ** 3


def avec_alpha(im, a):
    if a >= 1:
        return im
    r = im.copy()
    r.putalpha(r.split()[3].point(lambda v: int(v * a)))
    return r


CACHE = {}


def degrade():
    # voile nuit #101827 sous le logo : transparent a y=980, 82 % a y=1300 et en dessous
    g = Image.new("RGBA", (W, H), (16, 24, 39, 0))
    a = Image.new("L", (1, H), 0)
    for y in range(H):
        u = min(1.0, max(0.0, (y - 980) / 320))
        a.putpixel((0, y), int(255 * 0.82 * (u * u * (3 - 2 * u))))
    g.putalpha(a.resize((W, H)))
    return g


def cache(cle, fabrique):
    if cle not in CACHE:
        CACHE[cle] = fabrique()
    return CACHE[cle]


def frame(t):
    can = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if t >= CARTON - 0.3:
        can.alpha_composite(avec_alpha(cache("_degrade", degrade), ease((t - CARTON + 0.3) / 0.6)))
    for (a, b, txt) in SOUS_TITRES:
        a, b = a + VO, b + VO
        if a - 0.01 <= t <= b + 0.12:
            im = cache(txt, lambda: rendu_sous_titre(txt))
            fi = ease((t - a) / 0.16)
            fo = 1 - max(0.0, (t - b) / 0.12)
            al = max(0.0, min(fi, fo))
            dy = int(18 * (1 - fi))
            can.alpha_composite(avec_alpha(im, al), (0, int(CY - im.height / 2 + dy)))
    if t >= CARTON:
        lk = cache("_lockup", rendu_lockup)
        u = ease((t - CARTON) / 0.45)
        sc = 0.88 + 0.12 * u
        im = lk.resize((max(1, int(lk.width * sc)), max(1, int(lk.height * sc))), Image.LANCZOS)
        can.alpha_composite(avec_alpha(im, u), (int((W - im.width) / 2), int(1150 - im.height / 2)))
    if t >= CTA:
        c = cache("_cta", rendu_cta)
        u = ease((t - CTA) / 0.35)
        can.alpha_composite(avec_alpha(c, u), (0, int(1270 + 16 * (1 - u))))
    return can


if __name__ == "__main__":
    duree = float(sys.argv[1])
    if "--png" in sys.argv:
        ts = [float(x) for x in sys.argv[sys.argv.index("--png") + 1].split(",")]
        for t in ts:
            frame(t).save(os.path.join(ICI, "controle", f"overlay-{t:05.2f}.png"))
        sys.exit(0)
    out = sys.stdout.buffer
    vide = bytes(W * H * 4)
    for i in range(int(round(duree * FPS))):
        f = frame(i / FPS)
        out.write(f.tobytes() if f.getbbox() else vide)

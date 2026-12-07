#!/usr/bin/env python3
"""gen-og-image.py — build site/icons/og-1200x630.png (1200x630).

Parchment & Kumkum brand card: a North-Indian chart skeleton (the
square with its diagonals and diamond) drawn in kumkum and gold, the
KundliVed wordmark, and the tagline "Your sky, the exact moment you
arrived". Pure PIL, no network. Run: python3 tools/gen-og-image.py
"""
from PIL import Image, ImageDraw, ImageFont
import os, sys

W, H = 1200, 630
PARCHMENT = (251, 245, 230)
SURFACE = (255, 253, 246)
INK = (42, 27, 22)
KUMKUM = (179, 38, 30)
GOLD = (200, 146, 27)
MUTED = (107, 88, 72)

FONT_DIRS = ["/usr/share/fonts/truetype/noto", "/usr/share/fonts/truetype/dejavu",
             "/usr/share/fonts/truetype/liberation"]

def font(candidates, size):
    for name in candidates:
        for d in FONT_DIRS:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    raise SystemExit(f"no font found among {candidates}")

SERIF_BOLD = ["NotoSerif-Bold.ttf", "DejaVuSerif-Bold.ttf", "LiberationSerif-Bold.ttf"]
SERIF = ["NotoSerif-Regular.ttf", "DejaVuSerif.ttf", "LiberationSerif-Regular.ttf"]
SERIF_IT = ["NotoSerif-Italic.ttf", "DejaVuSerif-Italic.ttf", "LiberationSerif-Italic.ttf"]
SANS = ["NotoSans-Regular.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf"]

img = Image.new("RGB", (W, H), PARCHMENT)
dr = ImageDraw.Draw(img)

# Frame: double border, kumkum outside, gold inside.
dr.rectangle([18, 18, W - 18, H - 18], outline=KUMKUM, width=5)
dr.rectangle([34, 34, W - 34, H - 34], outline=GOLD, width=2)

# North-Indian chart motif (left): square, both diagonals, the
# diamond joining the side midpoints, and the centre diamond.
cx, cy, s = 300, 315, 168
x0, y0, x1, y1 = cx - s, cy - s, cx + s, cy + s
dr.rectangle([x0, y0, x1, y1], outline=KUMKUM, width=6)
dr.line([x0, y0, x1, y1], fill=GOLD, width=3)
dr.line([x0, y1, x1, y0], fill=GOLD, width=3)
mx, my = (x0 + x1) // 2, (y0 + y1) // 2
dr.polygon([(mx, y0), (x1, my), (mx, y1), (x0, my)], outline=KUMKUM, width=4)
dr.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=KUMKUM)

# Wordmark: "Kundli" in ink + "Ved" in kumkum, one baseline.
f_word = font(SERIF_BOLD, 100)
tx = 525
w1 = dr.textlength("Kundli", font=f_word)
dr.text((tx, 140), "Kundli", font=f_word, fill=INK)
dr.text((tx + w1, 140), "Ved", font=f_word, fill=KUMKUM)

# Tagline.
f_tag = font(SERIF_IT, 44)
dr.text((tx + 4, 285), "Your sky, the exact moment", font=f_tag, fill=INK)
dr.text((tx + 4, 340), "you arrived", font=f_tag, fill=INK)

# Rule + subline.
dr.line([tx + 4, 432, W - 70, 432], fill=GOLD, width=3)
f_sub = font(SANS, 27)
dr.text((tx + 4, 452), "Free Vedic birth chart · Every setting printed", font=f_sub, fill=MUTED)
dr.text((tx + 4, 490), "Nothing stored · ", font=f_sub, fill=MUTED)
w2 = dr.textlength("Nothing stored · ", font=f_sub)
f_url = font(SANS, 27)
dr.text((tx + 4 + w2, 490), "kundlived.pages.dev", font=f_url, fill=KUMKUM)

out = os.path.join(os.path.dirname(__file__), "..", "site", "icons", "og-1200x630.png")
img.save(os.path.normpath(out), "PNG")
print("wrote", os.path.normpath(out), img.size)

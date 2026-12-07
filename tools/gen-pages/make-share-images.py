#!/usr/bin/env python3
"""F4: per-combination Open Graph preview images for /share/ pages.

144 PNGs (12 Lagna signs x 12 Moon signs), 1200x630, KundliVed
parchment/crimson/gold theme, drawn with PIL from the sign names only
— no birth data of any kind. The images are STATIC (sign pairs never
change), so they are generated once and committed; the daily
regeneration workflow does not need Pillow for them.

Usage: python3 tools/gen-pages/make-share-images.py [site-dir]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
         "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]

BG = (250, 246, 236)        # #FAF6EC parchment
SURFACE = (255, 255, 255)
INK = (31, 27, 22)          # #1F1B16
MUTED = (107, 98, 87)       # #6B6257
CRIMSON = (166, 28, 28)     # #A61C1C
GOLD = (198, 139, 23)       # #C68B17
BORDER = (232, 222, 203)    # #E8DECB

SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def draw_card(lagna, moon, out_path):
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    # Card
    d.rounded_rectangle([40, 40, 1160, 590], radius=28, fill=SURFACE, outline=BORDER, width=3)
    d.line([40, 118, 1160, 118], fill=GOLD, width=3)
    # Brand
    d.text((80, 62), "❖ KundliVed", font=font(SERIF_BOLD, 40), fill=INK)
    d.text((1120, 70), "कुंडली", font=font(SANS, 30), fill=MUTED, anchor="ra")
    # The pair
    d.text((600, 168), "LAGNA  ·  MOON", font=font(SANS_BOLD, 26), fill=GOLD, anchor="ma")
    pair = f"{lagna}  ·  {moon}"
    size = 84
    while size > 40:
        f = font(SERIF_BOLD, size)
        if d.textlength(pair, font=f) <= 1000:
            break
        size -= 4
    d.text((600, 216), pair, font=font(SERIF_BOLD, size), fill=CRIMSON, anchor="ma")
    d.text((600, 348), "A Vedic birth-chart combination, computed openly —",
           font=font(SERIF, 30), fill=INK, anchor="ma")
    d.text((600, 392), "Swiss Ephemeris, Lahiri ayanamsa, conventions printed.",
           font=font(SERIF, 30), fill=INK, anchor="ma")
    # CTA strip
    d.rounded_rectangle([330, 470, 870, 540], radius=14, fill=CRIMSON)
    d.text((600, 505), "Make your own kundli — free", font=font(SANS_BOLD, 28),
           fill=(255, 247, 234), anchor="mm")
    d.text((600, 566), "kundlived.pages.dev · nothing stored · no sign-up · no ads",
           font=font(SANS, 22), fill=MUTED, anchor="ma")
    img.save(out_path, "PNG", optimize=True)


def main():
    site = sys.argv[1] if len(sys.argv) > 1 else "site"
    outdir = os.path.join(site, "share", "img")
    os.makedirs(outdir, exist_ok=True)
    n = 0
    for lagna in SIGNS:
        for moon in SIGNS:
            name = f"{lagna.lower()}-{moon.lower()}.png"
            draw_card(lagna, moon, os.path.join(outdir, name))
            n += 1
    print(f"share images: {n} PNGs in {outdir}")


if __name__ == "__main__":
    main()

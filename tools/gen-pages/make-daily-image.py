#!/usr/bin/env python3
"""F5: the daily 1080x1080 Panchang image for /daily/.

Drawn with PIL from a small JSON spec the Node generator writes
(date, weekday, tithi, nakshatra, yoga, Rahu Kaal for Delhi), in the
KundliVed parchment/crimson/gold theme. If PIL is unavailable the
generator falls back to a themed SVG instead — this script is only
invoked when Pillow imports cleanly.

Usage: python3 tools/gen-pages/make-daily-image.py <spec.json> <out.png>
"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

BG = (250, 246, 236)
SURFACE = (255, 255, 255)
INK = (31, 27, 22)
MUTED = (107, 98, 87)
CRIMSON = (166, 28, 28)
GOLD = (198, 139, 23)
BORDER = (232, 222, 203)

SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
DEVA = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def fit(d, text, path, size, max_w):
    while size > 24:
        f = font(path, size)
        if d.textlength(text, font=f) <= max_w:
            return f
        size -= 4
    return font(path, size)


def main():
    spec = json.load(open(sys.argv[1], encoding="utf-8"))
    img = Image.new("RGB", (1080, 1080), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([36, 36, 1044, 1044], radius=32, fill=SURFACE, outline=BORDER, width=3)
    d.line([36, 150, 1044, 150], fill=GOLD, width=3)
    d.text((76, 76), "❖ KundliVed", font=font(SERIF_BOLD, 46), fill=INK)
    d.text((1004, 84), "दैनिक पंचांग", font=font(DEVA, 34), fill=MUTED, anchor="ra")
    d.text((540, 196), "TODAY'S PANCHANG · DELHI", font=font(SANS_BOLD, 28), fill=GOLD, anchor="ma")
    d.text((540, 244), spec["dateLong"], font=fit(d, spec["dateLong"], SERIF_BOLD, 56, 920), fill=INK, anchor="ma")
    rows = [
        ("Tithi", spec["tithi"]),
        ("Nakshatra", spec["nakshatra"]),
        ("Yoga", spec["yoga"]),
        ("Karana", spec["karana"]),
        ("Sunrise · Sunset", f'{spec["sunrise"]} · {spec["sunset"]}'),
        ("Rahu Kaal", spec["rahuKaal"]),
    ]
    y = 360
    for k, v in rows:
        d.text((110, y), k.upper(), font=font(SANS_BOLD, 25), fill=MUTED)
        d.text((970, y - 8), v, font=fit(d, v, SERIF_BOLD, 40, 620), fill=CRIMSON, anchor="ra")
        y += 84
        d.line([110, y - 22, 970, y - 22], fill=BORDER, width=2)
    d.rounded_rectangle([240, 896, 840, 972], radius=14, fill=CRIMSON)
    d.text((540, 934), "Full panchang — kundlived.pages.dev", font=font(SANS_BOLD, 26),
           fill=(255, 247, 234), anchor="mm")
    img.save(sys.argv[2], "PNG", optimize=True)
    print(f"daily image: {sys.argv[2]}")


if __name__ == "__main__":
    main()

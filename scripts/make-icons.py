#!/usr/bin/env python3
"""توليد أيقونات التطبيق (PWA) من علامة المنصة نفسها: مربع تركوازي متدرّج وعليه حرف «ن» بالكحلي.
   python3 scripts/make-icons.py
بيطلع: public/icons/icon-192.png · icon-512.png · maskable-512.png · apple-touch-icon.png · favicon-32.png
"""
from PIL import Image, ImageDraw, ImageFont
import os

NAVY = (11, 43, 60)
TEAL_DARK = (8, 145, 178)
TEAL_LIGHT = (34, 211, 238)
GLYPH = (4, 32, 44)
FONT = '/usr/share/fonts/truetype/noto/NotoKufiArabic-ExtraBold.ttf'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
os.makedirs(OUT, exist_ok=True)


def rounded_gradient(size, radius_ratio, inset_ratio, bg=NAVY):
    """خلفية كاملة + مربع متدرّج بحواف مدوّرة."""
    img = Image.new('RGB', (size, size), bg)
    grad = Image.new('RGB', (size, size))
    d = ImageDraw.Draw(grad)
    for i in range(size):
        t = i / max(size - 1, 1)
        d.line([(i, 0), (i, size)], fill=tuple(
            int(TEAL_LIGHT[c] + (TEAL_DARK[c] - TEAL_LIGHT[c]) * t) for c in range(3)))
    inset = int(size * inset_ratio)
    box = (inset, inset, size - inset, size - inset)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=int((size - 2 * inset) * radius_ratio), fill=255)
    img.paste(grad, (0, 0), mask)
    return img, box


def draw_glyph(img, box, size):
    """حرف «ن» مرسوم هندسيًا: نقطة فوق وقاعدة على شكل U سميك — أوضح على أي مقاس."""
    x0, y0, x1, y1 = box
    S = x1 - x0
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    stroke = S * 0.115
    r = S * 0.235
    base_cy = cy + S * 0.09

    layer = Image.new('L', img.size, 0)
    ld = ImageDraw.Draw(layer)
    ld.ellipse([cx - r, base_cy - r, cx + r, base_cy + r], fill=255)
    ld.ellipse([cx - r + stroke, base_cy - r + stroke, cx + r - stroke, base_cy + r - stroke], fill=0)
    ld.rectangle([cx - r - 2, base_cy - r - 2, cx + r + 2, base_cy], fill=0)
    for side in (-1, 1):
        ex = cx + side * (r - stroke / 2)
        ld.rectangle([ex - stroke / 2, base_cy - S * 0.16, ex + stroke / 2, base_cy], fill=255)
    dot_r = S * 0.062
    dot_cy = base_cy - r - S * 0.135
    ld.ellipse([cx - dot_r, dot_cy - dot_r, cx + dot_r, dot_cy + dot_r], fill=255)

    img.paste(Image.new('RGB', img.size, GLYPH), (0, 0), layer)
    return img


def make(size, path, inset_ratio=0.10, radius_ratio=0.30):
    img, box = rounded_gradient(size, radius_ratio, inset_ratio)
    draw_glyph(img, box, size)
    img.save(path, 'PNG')
    print('wrote', path, size)


make(192, os.path.join(OUT, 'icon-192.png'))
make(512, os.path.join(OUT, 'icon-512.png'))
# maskable: المحتوى جوه ٨٠٪ من المساحة الآمنة
make(512, os.path.join(OUT, 'maskable-512.png'), inset_ratio=0.16, radius_ratio=0.34)
# iOS: بيحط قناعه بنفسه، فالأفضل خلفية كاملة من غير شفافية
make(180, os.path.join(OUT, 'apple-touch-icon.png'), inset_ratio=0.08, radius_ratio=0.28)
make(32, os.path.join(OUT, 'favicon-32.png'), inset_ratio=0.04, radius_ratio=0.24)

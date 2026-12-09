#!/usr/bin/env python3
"""
Turn freshly generated pictures (white background, PNG) into the app's images:
background removed, trimmed with a little padding, at most 520 px, saved as WebP.

  python3 scripts/cutout-images.py <folder of PNGs> <output folder>

Needs Pillow and numpy (pip install pillow numpy). The background colour is read
from the corners; anything close to it that touches the edge becomes transparent,
so white inside the picture (eyes, highlights) is kept.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, '**', '*.png'), recursive=True)):
    im = Image.open(f).convert('RGB')
    a = np.asarray(im).astype(int)
    bg = np.median(np.array([a[2, 2], a[2, -3], a[-3, 2], a[-3, -3]]), axis=0)
    near = np.sqrt(((a - bg) ** 2).sum(axis=2)) < 38
    m = Image.fromarray(np.where(near, 255, 0).astype(np.uint8)).copy()   # copy: newer Pillow makes fromarray images read-only, so floodfill would do nothing
    H, W = near.shape
    for x in range(0, W, 8):
        for y in (0, H - 1):
            if m.getpixel((x, y)) == 255:
                ImageDraw.floodfill(m, (x, y), 128)
    for y in range(0, H, 8):
        for x in (0, W - 1):
            if m.getpixel((x, y)) == 255:
                ImageDraw.floodfill(m, (x, y), 128)
    alpha = np.where(np.asarray(m) == 128, 0, 255).astype(np.uint8)
    if alpha.min() == 255:
        print(f'⚠ {os.path.basename(f)}: no background found to remove — check this one')
    rgba = im.convert('RGBA')
    rgba.putalpha(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.8)))   # soften the cut edge
    bbox = Image.fromarray(alpha).getbbox() or (0, 0, W, H)
    pad = 12
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(W, bbox[2] + pad), min(H, bbox[3] + pad))
    out = rgba.crop(bbox)
    out.thumbnail((520, 520), Image.LANCZOS)
    name = os.path.splitext(os.path.basename(f))[0] + '.webp'
    out.save(os.path.join(dst, name), 'WEBP', quality=86, method=6)
    print(f'{name}  {out.size[0]}×{out.size[1]}  {os.path.getsize(os.path.join(dst, name)) // 1024} KB')

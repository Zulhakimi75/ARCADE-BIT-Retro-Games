"""Convert reference pictures into Gloombound sprites: mask the background, crop, shrink to a target height
with area averaging, map to the game palette (optionally restricted), add a black outline.
usage: python3 art/gloom_refs.py PHOENIX.png WOLF.png DRAGON.png   -> art/gloom_refs.ts and /tmp/g_refs.png
Each picture becomes a base form (~30 px tall) and a second stage (~42 px tall, brighter)."""
import os, sys
from PIL import Image
import numpy as np

PAL = "000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18"
pal = [tuple(int(PAL[i * 6 + k * 2:i * 6 + k * 2 + 2], 16) for k in range(3)) for i in range(16)]


def mask_phoenix(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r.astype(int) - b > 60) & (r > 120)                  # fire: red/orange/yellow


def mask_wolf(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    white = (r > 235) & (g > 235) & (b > 235)
    magenta = (r > 180) & (g < 80) & (b > 90)
    return ~white & ~magenta


def mask_dragon(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return ~((r > 235) & (g > 235) & (b > 235))


def convert(path, maskf, height, allowed, swaps=None, border=0, flip=False):
    im = Image.open(path).convert('RGB')
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    a = np.array(im)
    if border: a[:border, :] = 255; a[-border:, :] = 255; a[:, :border] = 255; a[:, -border:] = 255
    m = maskf(a)
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    a = a[y0:y1, x0:x1].astype(float); m = m[y0:y1, x0:x1]
    h = height
    w = max(1, round((x1 - x0) * h / (y1 - y0)))
    out = [[0] * (w + 2) for _ in range(h + 2)]
    for yy in range(h):
        for xx in range(w):
            ya, yb = int(yy * a.shape[0] / h), max(int(yy * a.shape[0] / h) + 1, int((yy + 1) * a.shape[0] / h))
            xa, xb = int(xx * a.shape[1] / w), max(int(xx * a.shape[1] / w) + 1, int((xx + 1) * a.shape[1] / w))
            mm = m[ya:yb, xa:xb]
            if mm.mean() < 0.45: continue
            c = a[ya:yb, xa:xb][mm].mean(axis=0)
            if allowed == 'grey':                                   # silver coat: by brightness, keep eyes and mouth
                lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
                if c[0] > 150 and c[1] > 140 and c[2] < 90: k = 5
                elif c[0] > 110 and c[0] - c[2] > 50: k = 2
                else: k = 15 if lum < 30 else (13 if lum < 75 else (12 if lum < 165 else 1))
            elif allowed == 'sky':                                  # blue body, orange / magenta / purple wings
                lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
                if lum < 35: k = 15
                elif c[0] > 190 and c[1] > 90 and c[2] < 100: k = 5 if c[1] > 175 else 4
                elif c[0] > 170 and c[2] > 80 and c[1] < 120: k = 2
                elif c[2] > c[0] + 25: k = 1 if lum > 175 else (6 if lum > 125 else (7 if lum > 70 else 11))
                elif c[2] > c[1] + 30 and c[0] > c[1] + 20: k = 10 if lum > 90 else 11
                else: k = min([1, 2, 4, 5, 6, 7, 10, 11, 15], key=lambda i: sum((c[j] - pal[i][j]) ** 2 for j in range(3)))
            else:
                k = min(allowed, key=lambda i: sum((c[j] - pal[i][j]) ** 2 for j in range(3)))
            if swaps and k in swaps: k = swaps[k]
            out[yy + 1][xx + 1] = k
    # drop lone specks (sparks), then outline
    H, W = len(out), len(out[0])
    for _ in range(2):
        out = [[out[y][x] if out[y][x] and sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))
                                               if 0 <= y + dy < H and 0 <= x + dx < W and out[y + dy][x + dx]) >= 2 else 0
                for x in range(W)] for y in range(H)]
    o = [r[:] for r in out]
    for y in range(H):
        for x in range(W):
            if out[y][x] == 0 and any(0 <= y + dy < H and 0 <= x + dx < W and out[y + dy][x + dx] not in (0, 15)
                                      for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                o[y][x] = 15
    return o


def lit(g):
    return "    img`\n" + "\n".join("        " + " ".join('%x' % v if v else '.' for v in r) for r in g) + "\n    `"


def png(g, s=6):
    im = Image.new('RGB', (len(g[0]), len(g)), (40, 34, 50))
    for y, r in enumerate(g):
        for x, v in enumerate(r):
            if v: im.putpixel((x, y), pal[v])
    return im.resize((im.width * s, im.height * s), Image.NEAREST)


if __name__ == "__main__":
    phoenix, wolf, dragon = sys.argv[1], sys.argv[2], sys.argv[3]
    SKY = 'sky'
    FIRE = [1, 2, 3, 4, 5, 15]
    GREY = 'grey'
    out = [
        convert(phoenix, mask_phoenix, 30, FIRE),                           # EMBERLING
        convert(phoenix, mask_phoenix, 42, FIRE, {3: 2}),                   # FLAREWING: hotter, no dark embers
        convert(wolf, mask_wolf, 26, GREY, border=20),                      # SILVERPUP
        convert(wolf, mask_wolf, 38, GREY, {13: 11}, border=20),            # SILVERFANG: violet-grey night coat
        convert(dragon, mask_dragon, 26, SKY, flip=True),                   # TIDELING
        convert(dragon, mask_dragon, 36, SKY, {2: 10}, flip=True),   # TIDEDRAKE: royal violet in the wings
    ]
    s = "    // phoenix, wolf and dragon lines from reference pictures (art/gloom_refs.py): base form, second stage\n"
    s += "    const REFS: Image[] = [\n" + ",\n".join(lit(g) for g in out) + "\n    ]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gloom_refs.ts'), 'w').write(s)
    ims = [png(g) for g in out]
    o = Image.new('RGB', (sum(i.width for i in ims) + 40, max(i.height for i in ims)))
    x = 0
    for i in ims:
        o.paste(i, (x, 0)); x += i.width + 10
    o.save('/tmp/g_refs.png')
    print([(len(g[0]), len(g)) for g in out])

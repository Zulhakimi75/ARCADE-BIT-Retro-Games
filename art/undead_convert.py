"""Gloombound creatures from three packs: Undead Monsters (4 colours), Golems (free), and a crawling skeleton.
usage: python3 art/undead_convert.py UNDEAD_DIR GOLEM_DIR SKELETON_DIR   -> art/undead.ts and /tmp/undead_preview.png
Each sprite is cropped, halved (drawn at 2x in game), mapped to the Gloombound palette and outlined in black."""
import os, sys
from PIL import Image

PAL = "000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18"
pal = [tuple(int(PAL[i * 6 + k * 2:i * 6 + k * 2 + 2], 16) for k in range(3)) for i in range(16)]


def near(c):
    return min(range(1, 16), key=lambda i: sum((a - b) ** 2 for a, b in zip(c, pal[i])))


def conv(im, k=2):
    im = im.convert('RGBA')
    im = im.crop(im.getbbox())
    w, h = max(1, im.width // k), max(1, im.height // k)
    g = [[0] * (w + 2) for _ in range(h + 2)]
    for y in range(h):
        for x in range(w):
            # pick the most opaque, most common colour in the k x k block
            cs = [im.getpixel((x * k + i, y * k + j)) for i in range(k) for j in range(k)
                  if x * k + i < im.width and y * k + j < im.height]
            cs = [c for c in cs if c[3] > 128]
            if len(cs) * 2 < k * k: continue
            dark = [c for c in cs if sum(c[:3]) < 120]
            c = dark[0] if len(dark) * 2 >= len(cs) else max(cs, key=lambda c: cs.count(c))
            r, gg, b = c[:3]
            lum = r * 0.3 + gg * 0.59 + b * 0.11
            if sum(c[:3]) < 90: k2 = 15
            elif b > gg + 18 and r > gg + 8: k2 = 10 if lum > 105 else 11      # keep purples purple
            else: k2 = near(c[:3])
            g[y + 1][x + 1] = k2
    H, W = len(g), len(g[0])
    o = [r[:] for r in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] == 0 and any(0 <= y + dy < H and 0 <= x + dx < W and g[y + dy][x + dx] not in (0, 15)
                                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                o[y][x] = 15
    return o


if __name__ == '__main__':
    U, G, S = sys.argv[1], sys.argv[2], sys.argv[3]
    srcs = [Image.open(os.path.join(U, 'Color A', 'Undead Monsters Color A%d.png' % i)) for i in (1, 2, 3, 4, 6, 8, 9)]
    srcs.append(Image.open(os.path.join(G, 'Golem_1', 'Blue', 'No_Swoosh_VFX', 'Golem_1_idle.png')).crop((0, 0, 72, 64)))
    srcs.append(Image.open(os.path.join(S, 'skeletonMove-Sheet64x64.png')).crop((0, 0, 64, 64)))
    names = ["pale lich", "banshee", "twin ghoul", "gargoyle", "gravewalker", "gravecaller", "bone guard", "colossus", "crawler"]
    gs = [conv(im) for im in srcs]
    lits = ["        img`\n" + "\n".join("            " + " ".join('%x' % v if v else '.' for v in r) for r in g) + "\n        `" for g in gs]
    out = ("    // creatures from the Undead Monsters, Golems and skeleton packs (art/undead_convert.py), drawn at 2x:\n"
           "    // " + ", ".join(names) + "\n    const UNDEAD: Image[] = [\n" + ",\n".join(lits) + "\n    ]\n")
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'undead.ts'), 'w').write(out)
    prev = []
    for g in gs:
        pv = Image.new('RGB', (len(g[0]), len(g)), (40, 34, 50))
        for y, r in enumerate(g):
            for x, v in enumerate(r):
                if v: pv.putpixel((x, y), pal[v])
        prev.append(pv.resize((pv.width * 6, pv.height * 6), Image.NEAREST))
    o = Image.new('RGB', (sum(p.width for p in prev) + 10 * len(prev), max(p.height for p in prev)))
    x = 0
    for p in prev:
        o.paste(p, (x, 0)); x += p.width + 10
    o.save('/tmp/undead_preview.png')
    print([(len(g[0]), len(g)) for g in gs], sum(len(g[0]) * len(g) for g in gs) // 2, "bytes")

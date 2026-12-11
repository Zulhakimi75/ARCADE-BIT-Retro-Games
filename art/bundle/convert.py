"""Convert the Roguelike Dungeon asset bundle's creatures into Gloombound sprites.
usage: python3 art/bundle/convert.py "/path/to/Roguelike Dungeon - Asset Bundle"
writes art/bundle/bundle.ts and /tmp/bundle_preview.png

The bundle draws at 4x, so each sprite is cropped and shrunk by 4 (the two big kings by 8).
Its near-black fill becomes slate and every sprite gets a black outline, so the creatures
read on Gloombound's dark battlefields."""
import os, sys
from PIL import Image

PAL = '000000f0eadcc8283c6a1428f08c28f8d86058d0d01c5a646a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18'
pal = [tuple(int(PAL[i * 6 + k * 2:i * 6 + k * 2 + 2], 16) for k in range(3)) for i in range(16)]
M = {(20, 12, 28): 13, (68, 36, 52): 3, (218, 211, 94): 5, (218, 212, 94): 5, (102, 204, 51): 8, (109, 170, 44): 8,
     (52, 101, 36): 9, (255, 51, 51): 2, (254, 51, 51): 2, (208, 70, 72): 2, (209, 125, 44): 4, (204, 119, 38): 4,
     (204, 120, 39): 4, (210, 126, 44): 4, (102, 51, 51): 3, (78, 74, 78): 11, (133, 149, 161): 12, (0, 102, 204): 6,
     (222, 238, 214): 1, (132, 76, 48): 14}
# (file, shrink) in BUNDLE order
FILES = [('Monsters/Goblin/Variant0/Goblin_Walk_0.png', 4), ('Monsters/Skeleton/Variant0/Skeleton_Walk_0.png', 4),
         ('Monsters/Slime/Variant0/Slime_Walk_0.png', 4), ('Bosses/Slime King/SlimeKing_Walk_0.png', 8),
         ('Bosses/Skeleton King/SkeletonKing_Walk_0.png', 8), ('Monsters/Goblin/Variant1/Goblin_Walk_0.png', 4),
         ('Monsters/Skeleton/Variant1/Skeleton_Walk_0.png', 4), ('Monsters/Slime/Variant1/Slime_Walk_0.png', 4),
         ('Bosses/Goblin King/GoblinKing_Walk_0.png', 4), ('Bosses/Dungeon Master/DungeonMaster_Walk_0.png', 4)]


def near(c):
    if c in M: return M[c]
    return min(range(1, 16), key=lambda i: sum((a - b) ** 2 for a, b in zip(c, pal[i])))


def conv(path, k):
    im = Image.open(path).convert('RGBA')
    im = im.crop(im.getbbox())
    im = im.resize((im.width // k, im.height // k), Image.NEAREST)
    W, H = im.width + 2, im.height + 2
    g = [[0] * W for _ in range(H)]
    for y in range(im.height):
        for x in range(im.width):
            p = im.getpixel((x, y))
            if p[3] > 128: g[y + 1][x + 1] = near(p[:3])
    o = [r[:] for r in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] == 0 and any(0 <= y + dy < H and 0 <= x + dx < W and g[y + dy][x + dx]
                                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                o[y][x] = 15
    return o


if __name__ == '__main__':
    root = os.path.join(sys.argv[1], 'Sprites')
    lits, prev = [], []
    for f, k in FILES:
        g = conv(os.path.join(root, f), k)
        lits.append("        img`\n" + "\n".join("            " + " ".join('%x' % v if v else '.' for v in r) for r in g) + "\n        `")
        pv = Image.new('RGB', (len(g[0]), len(g)), (30, 24, 40))
        for y, r in enumerate(g):
            for x, v in enumerate(r):
                if v: pv.putpixel((x, y), pal[v])
        prev.append(pv.resize((pv.width * 5, pv.height * 5), Image.NEAREST))
        print(f.split('/')[-1], pv.size)
    out = ("    // creatures from the Roguelike Dungeon asset bundle (art/bundle/convert.py): goblin, skeleton, slime,\n"
           "    // slime king, skeleton king, goblin raider, bone knight, bog ooze, goblin king, dungeon master\n"
           "    const BUNDLE: Image[] = [\n" + ",\n".join(lits) + "\n    ]\n")
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bundle.ts'), 'w').write(out)
    o = Image.new('RGB', (sum(p.width for p in prev) + 10 * len(prev), max(p.height for p in prev)))
    x = 0
    for p in prev:
        o.paste(p, (x, 0)); x += p.width + 10
    o.save('/tmp/bundle_preview.png')

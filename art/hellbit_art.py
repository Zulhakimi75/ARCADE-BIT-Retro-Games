import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from art import C, hexpal, sheet
# Hellbit palette: 1 white 2 red 3 orange 4 yellow 5 dk brown 6 brown 7 tan 8 dk grey 9 grey
# 10 lt grey 11 dk green 12 green 13 near-black brown 14 dark red 15 black
W, R, O, Y, DB, BR, T, DG, G, LG, DGN, GN, NB, DR, K = range(1, 16)
S = 24

def legs(c, x0, col, dk, boot, pose, top=16, w=3):
    # pose 0: stand, 1: left forward, 2: right forward
    lx, rx = 12 - 4 - w // 2 + 1, 12 + 2
    ly = [0, -1, 1][pose]; ry = [0, 1, -1][pose]
    c.rect(lx + (pose == 1) * -1, top, w, 7 + ly, col); c.rect(rx + (pose == 2), top, w, 7 + ry, col)
    c.rect(lx - 1 + (pose == 1) * -1, top + 6 + ly, w + 1, 2, boot); c.rect(rx + (pose == 2), top + 6 + ry, w + 1, 2, boot)

def grunt(pose):
    c = C(S, S)
    if pose == 'dead':
        c.ell(12, 21, 10, 2.5, DGN); c.ell(5, 20.5, 2.6, 2.2, T); c.rect(14, 19, 8, 2, NB)
        c.ell(12, 22.5, 11, 1.4, DR); c.px(4, 20, R); c.px(9, 21, R); c.rect(16, 21, 6, 1, G)
        c.outline(K); return c
    if pose == 'die':
        c.ell(12, 17, 7, 5, DGN); c.ell(11, 11, 3, 3, T); c.rect(8, 20, 8, 3, NB)
        c.px(10, 11, R); c.px(12, 11, R)
        for x, y in ((6, 9), (15, 8), (4, 13), (18, 12), (13, 6)): c.px(x, y, R)
        c.ell(12, 22.5, 9, 1.4, DR); c.outline(K); return c
    walk = {'w1': 1, 'w2': 2, 'atk': 0}[pose]
    legs(c, 0, NB, K, DB, walk)
    c.rect(7, 8, 10, 9, DGN)                       # torso armour
    c.rect(8, 9, 8, 3, GN); c.rect(11, 12, 2, 4, GN) # chest plate
    c.rect(7, 15, 10, 2, DB); c.px(12, 15, Y)       # belt
    c.ell(12, 5, 3.6, 3.8, T)                       # head
    c.rect(8, 1, 8, 3, DGN); c.rect(8, 3, 8, 1, GN) # helmet
    c.rect(9, 5, 2, 1, R); c.rect(13, 5, 2, 1, R); c.px(10, 5, Y); c.px(14, 5, Y)   # glowing eyes
    c.rect(10, 7, 4, 1, DR)                         # bloody mouth
    c.px(9, 10, DR); c.px(15, 13, DR); c.px(8, 14, DR)   # blood stains
    if pose == 'atk':
        c.rect(5, 9, 3, 3, DGN); c.rect(16, 9, 3, 3, DGN)
        c.rect(9, 10, 13, 2, DG); c.rect(9, 10, 13, 1, G); c.rect(11, 12, 2, 2, BR)   # rifle raised
        c.ell(22.5, 10.5, 1.6, 1.6, Y); c.px(23, 10, W); c.px(21, 9, O); c.px(21, 12, O)
    else:
        c.rect(5, 9, 2, 6, DGN); c.rect(17, 9, 2, 6, DGN); c.rect(5, 15, 2, 1, T); c.rect(17, 15, 2, 1, T)
        c.rect(15, 11, 8, 2, DG); c.rect(15, 11, 8, 1, G); c.rect(18, 13, 2, 2, BR)    # rifle low
    c.shade(DGN, NB, None, 1, 1, 1)
    c.outline(K); return c

def fiend(pose):
    c = C(S, S)
    if pose == 'dead':
        c.ell(12, 21, 10, 2.5, BR); c.ell(4, 20, 3, 2.4, BR); c.poly([(2, 18), (1, 15), (3, 18)], T)
        c.ell(12, 22.5, 11, 1.4, DR); c.px(6, 21, R); c.px(14, 21, R); c.px(18, 20, T)
        c.outline(K); return c
    if pose == 'die':
        c.ell(12, 16, 7, 6, BR); c.ell(12, 9, 4, 3.5, BR)
        c.poly([(8, 8), (6, 4), (9, 7)], T); c.poly([(16, 8), (18, 4), (15, 7)], T)
        for x, y in ((5, 10), (19, 9), (3, 15), (20, 15), (12, 4)): c.px(x, y, R)
        c.ell(12, 22.5, 9, 1.4, DR); c.outline(K); return c
    walk = {'w1': 1, 'w2': 2, 'atk': 0}[pose]
    legs(c, 0, BR, DB, DB, walk, top=15, w=3)
    for x in (8, 15): c.poly([(x, 22), (x + 1, 24), (x + 2, 22)], T)   # talons
    c.ell(12, 12, 6, 5.5, BR)                                      # body
    c.rect(9, 10, 6, 5, DB); c.line(9, 12, 14, 12, BR); c.line(9, 14, 14, 14, BR)   # ribs/belly
    for x in (7, 9, 15, 17): c.poly([(x, 8), (x + 1, 5), (x + 2, 8)], T)           # shoulder spikes
    c.ell(12, 5, 4, 3.6, BR)                                       # head
    c.poly([(8, 4), (5, -1), (9, 2)], T); c.poly([(16, 4), (19, -1), (15, 2)], T)   # horns
    c.rect(9, 4, 2, 2, O); c.rect(13, 4, 2, 2, O); c.px(10, 4, Y); c.px(14, 4, Y)  # eyes
    c.rect(10, 7, 4, 1, K); c.px(10, 8, W); c.px(13, 8, W)                         # fanged mouth
    if pose == 'atk':
        c.line(7, 10, 3, 4, BR, 2); c.line(17, 10, 21, 4, BR, 2)                    # arms up
        c.ell(21, 3, 2.6, 2.6, O); c.ell(21, 3, 1.6, 1.6, Y); c.px(21, 2, W)       # fireball
        c.ell(3, 3, 2, 2, O); c.px(3, 3, Y)
    else:
        c.line(7, 10, 4, 16, BR, 2); c.line(17, 10, 20, 16, BR, 2)
        for x in (3, 5, 19, 21): c.px(x, 17, T)                                      # claws
    c.shade(BR, DB, None, 1, 1, 1)
    c.outline(K); return c

def brute(pose):
    c = C(S, S)
    if pose == 'dead':
        c.ell(12, 20.5, 11, 3, R); c.ell(12, 22, 11.5, 1.5, DR); c.rect(4, 19, 5, 2, W); c.px(6, 18, W)
        for x in (10, 14, 18): c.px(x, 19, DR)
        c.outline(K); return c
    if pose == 'die':
        c.ell(12, 16, 9, 6, R); c.ell(12, 10, 6, 4, R); c.rect(7, 12, 10, 3, K); c.rect(8, 12, 8, 1, W)
        for x, y in ((3, 9), (20, 8), (2, 14), (21, 15), (12, 4)): c.px(x, y, DR)
        c.ell(12, 22.5, 10, 1.4, DR); c.outline(K); return c
    walk = {'w1': 1, 'w2': 2, 'atk': 0}[pose]
    legs(c, 0, R, DR, DR, walk, top=16, w=4)
    c.ell(12, 13, 10, 6.5, R)                        # massive body
    c.ell(12, 9, 8, 5, R)
    c.line(6, 12, 18, 12, DR)                        # muscle lines
    c.line(12, 13, 12, 18, DR)
    c.ell(12, 6, 6.5, 4.5, R)                        # head
    c.rect(8, 3, 2, 1, Y); c.rect(14, 3, 2, 1, Y); c.px(8, 3, W)   # small eyes
    c.rect(7, 2, 3, 1, DR); c.rect(14, 2, 3, 1, DR)                # brow
    if pose == 'atk':
        c.rect(6, 6, 12, 7, K); c.ell(12, 12, 6, 2, DR)           # jaws wide open
        for x in range(6, 18, 2): c.px(x, 6, W); c.px(x + 1, 12, W)
        c.px(6, 7, W); c.px(17, 7, W)
    else:
        c.rect(7, 7, 10, 3, K); for_x = [c.px(x, 7, W) for x in range(7, 17, 2)]; [c.px(x, 9, W) for x in range(8, 17, 2)]
    c.rect(1, 9, 3, 7, R); c.rect(20, 9, 3, 7, R)                  # arms
    c.rect(0, 15, 4, 3, DR); c.rect(20, 15, 4, 3, DR)              # fists
    c.shade(R, DR, None, 1, 1, 1)
    c.outline(K); return c

POSES = ['w1', 'w2', 'atk', 'die', 'dead']
MON = [[grunt(p) for p in POSES], [fiend(p) for p in POSES], [brute(p) for p in POSES]]
if __name__ == '__main__':
    pal = hexpal('000000ffffffd01010ff8c1affe0404a2c167a4a26b48454383838686868a0a0a02e5a1e60c83c2418107a0a0a000000')
    sheet([c for row in MON for c in row], pal, 5, '/tmp/hb.png', 5)
    out = "// ---- monster art, 24 x 24 (generated by art/hellbit_art.py): [kind][walk1, walk2, attack, dying, dead] ----\n"
    out += "const MON_ART: Image[][] = [\n" + ",\n".join("    [\n" + ",\n".join("    " + c.lit() for c in row) + "\n    ]" for row in MON) + "\n]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hellbit_art.ts'), 'w').write(out)

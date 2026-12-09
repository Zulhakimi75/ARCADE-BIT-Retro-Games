import sys; import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import C, hexpal, sheet
B, S = 3, 6          # body / shade placeholders (recoloured per monster in game)
K, W, R, Y, O, BR, BN = 15, 1, 2, 5, 4, 14, 13   # black white red yellow orange brown bone/tan

def fin(c, depth=2):
    c.shade(B, S, None, 1, 1, depth)
    c.outline(K)
    return c

def slime():
    c = C(24, 24)
    c.ell(12, 15.5, 10, 7.5, B); c.ell(12, 11, 7, 7, B)
    c.rect(2, 16, 20, 6, B)
    for x in range(3, 22, 4): c.ell(x, 21.5, 2, 1.6, B)
    fin(c, 3)
    c.ell(8, 9, 1.6, 2.2, W); c.px(7, 8, W)          # gloss
    for ex in (9, 15):
        c.rect(ex, 12, 2, 3, K); c.px(ex, 12, W)
    c.line(10, 17, 14, 17, K); c.px(9, 16, K); c.px(15, 16, K)
    return c

def bat():
    c = C(24, 24)
    c.poly([(11, 10), (1, 4), (3, 9), (0, 13), (5, 12), (7, 16), (10, 14)], B)
    c.poly([(13, 10), (23, 4), (21, 9), (24, 13), (19, 12), (17, 16), (14, 14)], B)
    c.ell(12, 12, 4, 5, B)
    c.poly([(8.5, 9), (9, 3), (11.5, 8)], B); c.poly([(15.5, 9), (15, 3), (12.5, 8)], B)
    fin(c, 1)
    for a, b in (((3, 9), (9, 12)), ((21, 9), (15, 12)), ((5, 12), (9, 13)), ((19, 12), (15, 13))): c.line(a[0], a[1], b[0], b[1], S)
    c.rect(10, 11, 1, 2, R); c.rect(14, 11, 1, 2, R); c.px(10, 11, Y); c.px(14, 11, Y)
    c.px(11, 15, W); c.px(13, 15, W); c.px(11, 16, W); c.px(13, 16, W)
    return c

def wolf():
    c = C(24, 24)
    c.ell(10, 13, 8, 4.5, B)                         # body
    c.ell(17, 9, 4, 4, B)                            # head
    c.poly([(19, 8), (24, 10), (23, 12), (18, 12)], B)   # snout
    c.poly([(14, 7), (15, 1), (17, 6)], B); c.poly([(17, 6), (19, 1), (20, 7)], B)   # ears
    c.poly([(3, 11), (0, 6), (1, 5), (5, 10)], B)    # tail
    for lx in (4, 7, 13, 16): c.rect(lx, 16, 2, 6, B)
    fin(c, 2)
    for lx in (4, 7, 13, 16): c.rect(lx, 21, 2, 1, K)
    c.px(23, 10, K); c.px(18, 8, R); c.px(19, 8, Y)
    c.line(19, 12, 23, 12, W); c.px(20, 13, W); c.px(22, 13, W)
    c.line(7, 9, 12, 9, S)
    return c

def goblin():
    c = C(24, 24)
    c.ell(11, 7, 5, 5, B)
    c.poly([(6, 6), (1, 3), (6, 9)], B); c.poly([(16, 6), (21, 3), (16, 9)], B)   # ears
    c.rect(7, 11, 9, 8, B)
    c.rect(5, 12, 3, 6, B); c.rect(15, 12, 3, 5, B)
    c.rect(8, 19, 3, 4, B); c.rect(12, 19, 3, 4, B)
    fin(c, 2)
    c.rect(7, 16, 9, 3, BR); c.line(7, 16, 15, 16, O)          # loincloth
    c.rect(9, 6, 2, 2, Y); c.rect(13, 6, 2, 2, Y); c.px(10, 7, K); c.px(14, 7, K)
    c.line(9, 10, 13, 10, K); c.px(10, 11, W); c.px(12, 11, W)
    c.line(18, 16, 22, 3, BR, 2); c.ell(21.5, 3.5, 2.4, 2.8, BR); c.px(21, 2, O); c.px(23, 4, BN)   # club
    c.outline(K)
    return c

def wisp():
    c = C(24, 24)
    c.poly([(12, 0), (16, 7), (19, 5), (19, 12), (21, 10), (20, 18), (12, 23), (4, 18), (3, 10), (5, 12), (5, 5), (8, 7)], B)
    c.shade(B, S, None, 1, 1, 2)
    c.ell(12, 15, 5, 5, Y, only=(B, S)); c.ell(12, 16, 3, 3, W)
    c.outline(K)
    c.rect(10, 15, 1, 2, K); c.rect(13, 15, 1, 2, K)
    return c

def shade_ghost():
    c = C(24, 24)
    c.ell(12, 9, 8, 8, B); c.rect(4, 9, 16, 10, B)
    for i, x in enumerate(range(4, 21, 4)): c.poly([(x, 18), (x + 2, 23 - (i % 2) * 2), (x + 4, 18)], B)
    c.poly([(4, 11), (0, 15), (1, 17), (5, 14)], B); c.poly([(20, 11), (24, 15), (23, 17), (19, 14)], B)
    fin(c, 2)
    c.ell(9, 9, 2, 3, K); c.ell(15, 9, 2, 3, K); c.px(9, 9, R); c.px(15, 9, R)
    c.ell(12, 15, 2, 1.5, K)
    return c

def golem():
    c = C(24, 24)
    c.rect(5, 5, 14, 13, B)
    c.rect(8, 1, 8, 6, B)
    c.rect(0, 6, 5, 11, B); c.rect(19, 6, 5, 11, B)
    c.rect(6, 18, 5, 5, B); c.rect(13, 18, 5, 5, B)
    fin(c, 2)
    c.rect(9, 3, 2, 2, R); c.rect(13, 3, 2, 2, R); c.px(9, 3, Y); c.px(13, 3, Y)
    for a, b in (((7, 8), (10, 12)), ((10, 12), (9, 15)), ((15, 7), (17, 11)), ((2, 9), (3, 13)), ((20, 9), (21, 12))): c.line(a[0], a[1], b[0], b[1], S)
    c.ell(12, 11, 2, 2, Y); c.px(12, 11, W)
    c.outline(K)
    return c

def scorpion():
    c = C(24, 24)
    for i in range(4): c.ell(6 + i * 3.5, 16, 3, 3.2, B)
    c.ell(18, 15, 3.5, 3, B)
    c.line(4, 15, 2, 9, B, 3); c.line(2, 9, 4, 4, B, 3); c.line(4, 4, 8, 2, B, 2)
    c.poly([(8, 1), (11, 3), (8, 4)], B)
    c.poly([(20, 13), (24, 9), (23, 13), (24, 16), (21, 16)], B)
    for lx in (7, 10, 13, 16): c.line(lx, 18, lx - 2, 22, B)
    fin(c, 1)
    c.px(10, 2, R); c.px(19, 14, R); c.px(20, 14, Y)
    for i in range(4): c.px(6 + i * 3.5, 14, S)
    return c

def skeleton():
    c = C(24, 24)
    c.ell(11, 5, 4.5, 4.5, B); c.rect(8, 8, 6, 2, B)
    c.rect(10, 10, 2, 9, B)
    for r in range(3): c.rect(7, 11 + r * 2, 8, 1, B)
    c.line(7, 11, 4, 17, B); c.line(15, 11, 18, 16, B)
    c.line(10, 19, 8, 23, B); c.line(12, 19, 14, 23, B)
    c.rect(8, 18, 6, 1, B)
    c.outline(K)
    c.rect(8, 4, 2, 2, K); c.rect(12, 4, 2, 2, K); c.px(8, 4, R); c.px(12, 4, R)
    c.px(11, 7, K); c.line(9, 9, 13, 9, K)
    c.line(18, 16, 22, 3, 11); c.line(19, 16, 23, 4, W); c.rect(16, 15, 5, 1, BR)   # sword
    return c

def eye():
    c = C(24, 24)
    for i in range(5): c.line(4 + i * 4, 17, 3 + i * 4 + (i % 2) * 2, 23, B)
    c.ell(12, 10, 9.5, 9.5, B)
    c.shade(B, S, None, 1, 1, 2)
    c.ell(12, 10, 7, 7, W)
    for a, b in (((6, 6), (9, 8)), ((17, 5), (15, 8)), ((6, 14), (9, 12)), ((18, 14), (15, 12))): c.line(a[0], a[1], b[0], b[1], R)
    c.ell(13, 10, 3.5, 3.5, B); c.ell(13, 10, 1.8, 1.8, K); c.px(12, 9, W)
    c.outline(K)
    return c

def wyrm():
    c = C(40, 40)
    c.poly([(14, 16), (24, 2), (27, 10), (36, 4), (33, 14), (40, 12), (31, 21), (18, 22)], S)   # back wing
    c.ell(18, 26, 11, 7, B)                                       # body
    c.poly([(8, 25), (1, 20), (0, 30), (6, 31)], B)               # tail
    c.line(26, 21, 31, 13, B, 5)                                  # neck
    c.ell(33, 11, 5, 4, B)
    c.poly([(35, 9), (40, 11), (40, 14), (35, 14)], B)            # jaw
    c.poly([(30, 8), (28, 1), (33, 7)], B); c.poly([(33, 7), (34, 1), (36, 8)], B)   # horns
    for lx in (11, 16, 22): c.rect(lx, 31, 4, 7, B)
    c.poly([(12, 18), (20, 4), (24, 12), (30, 7), (27, 17), (20, 21)], B)              # front wing
    c.shade(B, S, None, 1, 1, 2)
    c.outline(K)
    for lx in (11, 16, 22): c.rect(lx, 37, 4, 1, W)
    c.px(34, 10, R); c.px(35, 10, Y)
    c.line(36, 14, 40, 14, W); c.px(37, 15, W); c.px(39, 15, W)
    for i in range(5): c.px(12 + i * 3, 30, Y)                    # belly scales
    for i in range(4): c.line(20 + i * 2, 6 + i * 2, 16 + i * 2, 17, S)
    c.px(31, 2, BN); c.px(34, 2, BN)
    return c

def titan():
    c = C(40, 40)
    c.rect(11, 12, 18, 18, B)                         # torso
    c.rect(4, 13, 7, 16, B); c.rect(29, 13, 7, 16, B) # arms
    c.ell(20, 8, 6, 6, B)                             # head
    c.rect(12, 30, 6, 9, B); c.rect(22, 30, 6, 9, B)  # legs
    c.rect(2, 28, 9, 5, B); c.rect(29, 28, 9, 5, B)   # fists
    c.shade(B, S, None, 1, 1, 2)
    c.rect(11, 12, 18, 3, 11); c.rect(4, 13, 7, 3, 11); c.rect(29, 13, 7, 3, 11)   # pauldrons
    for i in range(5): c.poly([(13 + i * 3.5, 3), (14.5 + i * 3.5, -1), (16 + i * 3.5, 3)], Y)
    c.rect(13, 2, 14, 2, Y); c.px(20, 2, R)           # crown
    c.rect(16, 7, 3, 2, R); c.rect(22, 7, 3, 2, R); c.px(16, 7, Y); c.px(22, 7, Y)
    c.line(17, 11, 23, 11, K)
    c.ell(20, 20, 4, 4, R); c.ell(20, 20, 2.5, 2.5, Y); c.px(20, 19, W)          # void heart
    c.rect(11, 27, 18, 2, BR); c.rect(18, 27, 4, 2, Y)                          # belt
    c.outline(K)
    return c

FOES = [slime(), bat(), wolf(), goblin(), wisp(), shade_ghost(), golem(), wyrm(), titan(), scorpion(), skeleton(), eye()]
if __name__ == '__main__':
    pal = hexpal('000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad87f2ff8e2ec4a4839f5c406ce5cdc491463d000000')
    pv = []
    for c, col in zip(FOES, [7, 12, 11, 7, 9, 11, 14, 2, 10, 4, 13, 10]):
        d = C(c.w, c.h); d.p = [row[:] for row in c.p]
        dk = {1: 11, 2: 14, 4: 14, 5: 4, 7: 6, 9: 8, 10: 12, 11: 12, 12: 15, 13: 11, 14: 12}[col]
        d.replace(S, dk); d.replace(B, col); pv.append(d)
    sheet(pv, pal, 4, '/tmp/foes.png', 6)

import sys; import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import C, hexpal, sheet
K, W, R, PK, O, Y, T, G, BL, CY, PU, GR, DP, SK, BR = 15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14

def face(c, skin, skd, cx=12, cy=11, eye=K, brow=None, mouth=K):
    c.ell(cx, cy, 6, 7, skin)
    c.ell(cx - 6, cy + 1, 1.3, 2, skin); c.ell(cx + 6, cy + 1, 1.3, 2, skin)    # ears
    c.shade(skin, skd, None, 1, 1, 1)
    for ex in (cx - 3, cx + 2):
        c.rect(ex, cy, 2, 2, W); c.px(ex + (1 if ex < cx else 0), cy, eye); c.px(ex + (1 if ex < cx else 0), cy + 1, eye)
        if brow is not None: c.rect(ex - (1 if ex < cx else 0), cy - 2, 3, 1, brow)
    c.px(cx, cy + 3, skd)
    c.line(cx - 1, cy + 5, cx + 1, cy + 5, mouth)

def shoulders(c, col, dk, y=19):
    c.ell(12, y + 6, 11, 6, col)
    c.shade(col, dk, None, 1, 1, 1)

def arin():
    c = C(24, 24)
    shoulders(c, BL, DP); c.rect(6, 18, 12, 2, CY); c.rect(10, 19, 4, 5, GR)
    face(c, SK, GR, brow=BR)
    c.ell(12, 5, 7, 4, BR); c.rect(5, 4, 3, 7, BR); c.rect(16, 4, 3, 5, BR)
    c.poly([(9, 6), (13, 9), (15, 5)], BR); c.px(16, 9, BR)
    c.px(9, 3, O); c.px(13, 3, O)
    c.line(14, 12, 16, 15, R)                  # scar
    c.outline(K); return c

def lyra():
    c = C(24, 24)
    shoulders(c, PU, DP); c.poly([(9, 18), (12, 23), (15, 18)], Y)
    c.rect(4, 8, 16, 12, O)                    # hair behind
    face(c, SK, GR, eye=G, mouth=R)
    c.poly([(1, 8), (23, 8), (19, 5), (12, -2), (5, 5)], PU)       # wide hat
    c.rect(2, 7, 20, 2, DP); c.px(15, 1, Y); c.px(16, 2, Y)
    c.rect(5, 9, 2, 9, O); c.rect(17, 9, 2, 9, O); c.rect(7, 9, 4, 2, O)
    c.outline(K); return c

def bram():
    c = C(24, 24)
    shoulders(c, W, GR); c.rect(10, 18, 4, 6, Y); c.rect(8, 20, 8, 2, Y)
    c.ell(12, 9, 8, 8, W)                       # hood
    c.shade(W, GR, None, 1, 1, 1)
    face(c, BR, DP, cy=11, brow=K)
    c.ell(12, 16.5, 5, 3, K); c.rect(10, 15, 5, 1, BR); c.line(11, 16, 13, 16, PK)   # beard + mouth
    c.outline(K); return c

def elder():
    c = C(24, 24)
    shoulders(c, G, T)
    face(c, SK, GR, brow=W)
    c.ell(12, 5, 6, 3, GR); c.px(7, 7, W); c.px(17, 7, W)
    c.poly([(7, 14), (17, 14), (15, 22), (12, 24), (9, 22)], W)    # long beard
    c.line(11, 16, 13, 16, K)
    c.outline(K); return c

def captain():
    c = C(24, 24)
    shoulders(c, R, BR); c.rect(10, 18, 4, 6, W)
    face(c, O, BR, brow=K)
    c.rect(13, 10, 4, 3, K); c.line(7, 8, 18, 12, K)               # eyepatch
    c.ell(12, 16, 4, 2, BR); c.line(11, 16, 13, 16, K)
    c.poly([(2, 7), (22, 7), (18, 3), (12, 1), (6, 3)], K); c.rect(4, 6, 16, 2, Y); c.px(12, 3, W)
    c.outline(K); return c

def voidking():
    c = C(24, 24)
    shoulders(c, DP, K); c.poly([(1, 19), (6, 14), (8, 20)], PU); c.poly([(23, 19), (18, 14), (16, 20)], PU)
    c.ell(12, 11, 7, 8, DP)                     # helm
    c.shade(DP, K, None, 1, 1, 1)
    c.rect(7, 10, 10, 3, K); c.rect(8, 11, 2, 1, R); c.rect(14, 11, 2, 1, R); c.px(9, 11, Y); c.px(15, 11, Y)
    c.poly([(5, 6), (2, 0), (8, 4)], PU); c.poly([(19, 6), (22, 0), (16, 4)], PU)   # horns
    c.line(12, 3, 12, 8, PU)
    c.rect(9, 15, 6, 1, K); c.px(10, 16, K); c.px(12, 16, K); c.px(14, 16, K)
    c.outline(K); return c

def morg():
    c = C(24, 24)
    shoulders(c, GR, DP); c.rect(2, 18, 6, 4, BR); c.rect(16, 18, 6, 4, BR)
    face(c, T, DP, eye=R, brow=K)
    c.px(9, 16, W); c.px(15, 16, W); c.px(9, 15, W); c.px(15, 15, W)   # tusks
    c.ell(12, 4.5, 6.5, 3.5, GR); c.rect(11, 0, 2, 4, R)
    c.outline(K); return c

# battle sprites 14x20, facing left
def b_knight():
    c = C(14, 20)
    c.poly([(8, 7), (13, 8), (13, 17), (9, 16)], R)                 # cape
    c.rect(4, 7, 7, 8, BL); c.rect(4, 15, 3, 4, BL); c.rect(8, 15, 3, 4, BL)
    c.ell(7, 4, 3.5, 3.5, CY); c.rect(4, 4, 3, 2, SK); c.px(4, 4, K)
    c.rect(4, 3, 7, 1, GR); c.px(8, 1, R); c.px(9, 0, R)
    c.rect(2, 9, 3, 3, GR)                                          # gauntlet
    c.line(3, 9, 0, 2, W); c.line(2, 9, 0, 3, GR); c.rect(1, 9, 4, 1, Y)   # sword
    c.rect(4, 12, 7, 1, BR)
    c.shade(BL, DP, None, 1, 1, 1)
    c.rect(4, 19, 3, 1, K); c.rect(8, 19, 3, 1, K)
    c.outline(K); return c

def b_mage():
    c = C(14, 20)
    c.poly([(4, 8), (11, 8), (12, 19), (3, 19)], PU)
    c.rect(4, 4, 6, 4, O)
    c.ell(7, 5, 3, 3, SK); c.px(5, 5, G); c.px(5, 6, SK)
    c.poly([(1, 4), (13, 4), (10, 2), (8, -2), (5, 2)], PU); c.rect(2, 3, 10, 1, DP)
    c.rect(9, 5, 2, 5, O)
    c.line(2, 6, 2, 19, BR); c.ell(2, 4.5, 1.6, 1.6, Y); c.px(2, 4, W)   # staff
    c.rect(3, 10, 2, 2, SK)
    c.rect(4, 13, 8, 1, Y)
    c.shade(PU, DP, None, 1, 1, 1)
    c.outline(K); return c

def b_cleric():
    c = C(14, 20)
    c.poly([(4, 8), (11, 8), (12, 19), (3, 19)], W)
    c.ell(7, 5, 3.5, 3.5, W); c.rect(4, 4, 4, 3, BR); c.px(5, 5, K); c.rect(4, 7, 3, 1, K)
    c.rect(7, 9, 2, 7, Y); c.rect(5, 11, 6, 2, Y)
    c.line(1, 7, 1, 18, Y); c.rect(0, 5, 3, 3, Y); c.px(1, 6, W)    # mace-staff
    c.rect(2, 11, 2, 2, BR)
    c.shade(W, GR, None, 1, 1, 1)
    c.outline(K); return c

PORTS = [arin(), lyra(), bram(), elder(), captain(), voidking(), morg()]
BATTLE = [b_knight(), b_mage(), b_cleric()]
if __name__ == '__main__':
    pal = hexpal('000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad87f2ff8e2ec4a4839f5c406ce5cdc491463d000000')
    sheet(PORTS + BATTLE, pal, 4, '/tmp/people.png', 10)

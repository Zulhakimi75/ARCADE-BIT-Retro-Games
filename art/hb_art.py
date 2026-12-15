"""Hallowed Bound: the art added on top of art/gloom_art.py (all original).
python3 art/hb_art.py   writes art/hb_art.ts and preview sheets in /tmp (hb_*.png)

New tiles (appended after gloom_art's 19), new beasts and bosses, new people
and portraits, and one palette per area (same colour slots, darker moods)."""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gloom_art import *          # noqa: F401,F403  (C, palette names, TILES, person, face, ...)

Q = random.Random(41)


def nz(c, col, n, x0=0, y0=0, w=16, h=16, only=None):
    for _ in range(n):
        x, y = x0 + Q.randrange(w), y0 + Q.randrange(h)
        if only is None or c.get(x, y) in only:
            c.px(x, y, col)


# ------------------------------------------------------------ tiles 16x16 (ids 19..)
def t_dead():
    c = t_ash(); c.rect(7, 7, 2, 9, K); c.line(8, 9, 2, 2, K); c.line(8, 8, 14, 1, K); c.line(4, 4, 1, 5, K)
    c.line(12, 3, 15, 4, K); c.line(8, 11, 12, 7, K); c.line(3, 3, 4, 0, K); c.px(7, 15, SL); return c
def t_deadgrass():
    c = C(16, 16); c.rect(0, 0, 16, 16, SL); nz(c, BR, 18); nz(c, K, 8)
    for x in range(0, 16, 3):
        h = 3 + (x * 5) % 4
        c.line(x, 15, x + 1, 15 - h, GR); c.px(x + 1, 15 - h, BN)
        c.line(x + 1, 9, x + 2, 9 - (h - 2), BR)
    return c
def t_snow():
    c = C(16, 16); c.rect(0, 0, 16, 16, GR); nz(c, BN, 9); nz(c, SL, 5); nz(c, SP, 2); return c
def t_drift():
    c = t_snow()
    for (x, y) in ((2, 6), (9, 3), (6, 12), (13, 10)):
        c.ell(x, y, 3, 1.6, GR); c.ell(x, y - 0.6, 3, 1.4, BN); c.px(x - 2, y + 1, SL)
    for x in range(1, 16, 5): c.line(x, 15, x + 1, 12, SL); c.px(x + 1, 11, BN)
    return c
def t_icerock():
    c = t_snow(); c.poly([(1, 15), (3, 5), (8, 1), (13, 4), (15, 15)], SP); c.poly([(4, 15), (6, 7), (9, 4), (12, 7), (12, 15)], DT)
    c.line(5, 6, 8, 2, BN); c.line(9, 5, 11, 12, BN); c.rect(0, 15, 16, 1, SL); return c
def t_lava():
    c = C(16, 16); c.rect(0, 0, 16, 16, BL)
    for (x, y) in ((3, 3), (10, 5), (5, 11), (13, 12)): c.ell(x, y, 3, 2, EM); c.px(x, y, GD)
    for (x0, y0, x1, y1) in ((0, 7, 6, 9), (8, 1, 15, 3), (9, 9, 15, 14)): c.line(x0, y0, x1, y1, DR)
    nz(c, GD, 3, only=(EM,)); return c
def t_forge():
    c = C(16, 16); c.rect(0, 0, 16, 16, K)
    for y in (0, 8):
        for x in range(-((y // 8) * 4), 16, 8): c.rect(x + 1, y + 1, 6, 6, SL); c.rect(x + 1, y + 6, 6, 1, DR)
    nz(c, EM, 3, only=(DR,)); nz(c, BR, 4, only=(SL,)); return c
def t_brick():
    c = C(16, 16); c.rect(0, 0, 16, 16, K)
    for y in range(0, 16, 4):
        off = 4 if (y // 4) % 2 else 0
        for x in range(-off, 16, 8): c.rect(x + 1, y + 1, 7, 3, SL); c.px(x + 2, y + 1, GR)
    nz(c, DV, 5, only=(SL,)); c.rect(0, 13, 16, 3, K); c.line(0, 12, 15, 12, DV); return c
def t_chest(opened=False):
    c = t_floor()
    c.ell(8, 14, 7, 2, K)
    if opened:
        c.rect(2, 4, 12, 4, BR); c.rect(3, 5, 10, 2, K); c.rect(2, 8, 12, 6, BR); c.rect(3, 9, 10, 4, K)
        c.rect(2, 8, 12, 1, GD); c.px(7, 10, SL)
    else:
        c.rect(2, 6, 12, 8, BR); c.rect(2, 5, 12, 2, DR); c.rect(2, 9, 12, 1, GD); c.rect(7, 8, 2, 3, GD)
        c.px(7, 9, K); c.rect(2, 6, 1, 8, GD); c.rect(13, 6, 1, 8, GD)
        for x in (4, 11): c.px(x, 7, EM)
    c.outline(K); return c
def t_candles():
    c = t_floor()
    for (x, h) in ((3, 6), (6, 9), (9, 5), (12, 8)):
        c.rect(x, 15 - h, 2, h, BN); c.px(x, 15 - h, GR); c.px(x, 14 - h, GD); c.px(x, 13 - h, EM)
        c.rect(x - 1, 14, 4, 2, BN)
    c.ell(7, 15, 7, 1, GR); return c
def t_statue():
    c = t_floor(); c.rect(3, 12, 10, 4, GR); c.rect(4, 12, 8, 1, BN)
    c.poly([(5, 12), (6, 4), (10, 4), (11, 12)], GR); c.ell(8, 3, 2.4, 2.6, GR); c.rect(7, 2, 3, 1, SL)
    c.line(11, 1, 11, 11, SL); c.line(4, 6, 5, 10, SL); c.shade(GR, SL, BN, 1, 1, 1); c.px(7, 3, K); c.px(9, 3, K)
    return c
def t_flood():
    c = C(16, 16); c.rect(0, 0, 16, 16, K)
    for y in (0, 8):
        for x in range(-((y // 8) * 4), 16, 8): c.rect(x + 1, y + 1, 6, 6, DT)
    for y in (3, 11):
        c.line(1 + y % 5, y, 4 + y % 5, y, SP); c.line(9 + y % 3, y + 2, 12 + y % 3, y + 2, SP)
    nz(c, SL, 4, only=(DT,)); return c
def t_gate():
    c = t_floor(); c.rect(0, 0, 16, 16, K)
    for x in range(1, 16, 3): c.rect(x, 0, 1, 16, GR); c.px(x, 0, BN); c.px(x, 15, SL)
    c.rect(0, 3, 16, 1, SL); c.rect(0, 11, 16, 1, SL); c.rect(6, 6, 4, 4, BR); c.px(7, 7, K); return c
def t_fence2():
    c = t_deadgrass(); c.rect(0, 6, 16, 1, SL); c.rect(0, 11, 16, 1, SL)
    for x in (1, 7, 13): c.rect(x, 3, 2, 12, GR); c.poly([(x, 3), (x + 1, 1), (x + 2, 3)], GR); c.px(x, 14, K)
    return c
def t_lamp2():
    c = t_path(); c.rect(7, 5, 2, 11, K); c.rect(5, 1, 6, 5, K); c.rect(6, 2, 4, 3, SP); c.px(7, 3, BN)
    c.ell(8, 15, 3, 1, K); c.px(4, 0, K); c.px(11, 0, K); return c
def t_bridge2():
    c = t_void(); c.rect(0, 2, 16, 12, BR)
    for x in range(0, 16, 4): c.rect(x, 2, 1, 12, K); c.px(x + 2, 6, SL)
    c.rect(0, 2, 16, 1, GR); c.rect(0, 13, 16, 1, K); return c
def t_gloam():
    c = C(16, 16); c.rect(0, 0, 16, 16, K); nz(c, DG, 22); nz(c, DV, 8)
    for (x, y, s) in ((3, 5, 2), (11, 3, 1.5), (8, 11, 2.5), (14, 13, 1.5)):
        c.rect(int(x), int(y), 1, 3, GR); c.ell(x + 0.5, y, s, 1.4, DV); c.px(x, y - 1, VI); c.px(x + 1, y, SP)
    return c
def t_rubble():
    c = t_floor()
    for (x, y, r) in ((4, 4, 2), (11, 6, 1.6), (6, 12, 2.2), (13, 13, 1.4), (2, 9, 1)):
        c.ell(x, y, r, r * 0.8, GR); c.px(x - 1, y - 1, BN); c.px(x + 1, y + 1, SL)
    return c
def t_web():
    c = t_floor(); cx, cy = 3, 3
    for a in range(0, 90, 15):
        r = math.radians(a); c.line(cx, cy, cx + math.cos(r) * 15, cy + math.sin(r) * 15, GR)
    for rr in (5, 9, 13):
        pts = [(cx + math.cos(math.radians(a)) * rr, cy + math.sin(math.radians(a)) * rr) for a in range(0, 91, 15)]
        for i in range(len(pts) - 1): c.line(*pts[i], *pts[i + 1], SL)
    c.px(12, 12, BN); return c
def t_coffin():
    c = t_floor(); c.poly([(5, 1), (11, 1), (13, 5), (11, 15), (5, 15), (3, 5)], BR)
    c.poly([(6, 2), (10, 2), (12, 5), (10, 14), (6, 14), (4, 5)], DR); c.line(6, 5, 10, 5, BR); c.line(6, 10, 10, 10, BR); c.px(8, 7, GD)
    c.outline(K); return c
def t_stairs():
    c = C(16, 16); c.rect(0, 0, 16, 16, K)
    for i in range(5): c.rect(1 + i, 2 + i * 3, 14 - 2 * i, 2, GR if i < 2 else SL); c.rect(1 + i, 4 + i * 3, 14 - 2 * i, 1, K)
    return c
def t_throne():
    c = t_floor(); c.rect(2, 13, 12, 3, DV); c.rect(3, 2, 10, 12, K); c.rect(4, 3, 8, 6, DV); c.rect(2, 9, 12, 3, DV)
    for x in (3, 6, 9, 12): c.line(x, 2, x, 0, GD)
    c.rect(3, 2, 10, 1, GD); c.px(8, 5, BL); c.outline(K); return c
def t_pew():
    c = t_flood(); c.rect(1, 4, 14, 3, BR); c.rect(1, 7, 14, 5, DR); c.rect(1, 12, 1, 3, K); c.rect(14, 12, 1, 3, K)
    c.line(1, 4, 14, 4, GR); return c
def t_torch():
    c = t_brick(); c.rect(7, 7, 2, 6, BR); c.rect(6, 7, 4, 1, GR)
    c.ell(8, 5, 2.2, 3, EM); c.ell(8, 5.5, 1.2, 1.8, GD); c.px(8, 1, BL); return c

NEW_TILES = [t_dead(), t_deadgrass(), t_snow(), t_drift(), t_icerock(), t_lava(), t_forge(), t_brick(), t_chest(),
             t_candles(), t_statue(), t_flood(), t_gate(), t_fence2(), t_lamp2(), t_bridge2(), t_gloam(), t_rubble(),
             t_web(), t_coffin(), t_stairs(), t_throne(), t_pew(), t_torch()]
NEW_KEY = "dDnNILFBhkswXel=xujqyzOA"
assert len(NEW_KEY) == len(NEW_TILES)
CHEST_OPEN = t_chest(True)


# ------------------------------------------------------------ people
def armored(face_dir, plume=BL, body=GR, dark=SL):
    c = C(16, 16)
    c.rect(5, 13, 2, 3, K); c.rect(9, 13, 2, 3, K)
    c.poly([(3, 14), (4, 6), (12, 6), (13, 14)], body); c.shade(body, dark, BN, 1, 1, 1)
    c.ell(8, 4.5, 3.6, 3.8, body)
    if face_dir == 'down': c.rect(5, 4, 6, 1, K); c.px(8, 5, K)
    c.line(8, 1, 10, -1, plume); c.px(9, 0, plume); c.px(10, 1, plume)
    c.rect(11, 6, 2, 9, SL); c.px(11, 5, BN)
    c.outline(K); return c
def crowman():
    c = person(K, K, 'down', 0)
    c.poly([(6, 5), (10, 5), (8, 9)], BN); c.px(7, 4, BL); c.px(9, 4, BL)          # bone beak mask
    for x in (2, 13): c.line(x, 7, x, 13, DV)
    c.outline(K); return c
def mourner():
    c = person(BN, BN, 'down', 0, skin=GR)
    c.rect(5, 2, 6, 5, BN); c.rect(5, 6, 6, 1, GR); c.px(7, 4, SL); c.px(9, 4, SL)
    c.rect(4, 10, 8, 1, DT)
    c.outline(K); return c
def coineater():
    c = person(DV, K, 'down', 0)
    c.rect(5, 3, 6, 4, GD); c.px(6, 4, K); c.px(9, 4, K); c.line(6, 6, 9, 6, DR)      # a smiling gold mask
    c.rect(11, 9, 3, 3, GD); c.px(12, 10, EM)                                          # a coin purse
    c.outline(K); return c
NEW_NPC = [armored('down'), crowman(), mourner(), person(SL, BR, 'down', 0, hat=GR), coineater()]   # Calder, crow, mourner, Tallow, coin-eater

def p_calder():
    c = C(24, 24); body(c, GR, SL)
    c.ell(12, 11, 7, 8.5, GR); c.shade(GR, SL, BN, 1, 1, 1)
    c.rect(6, 10, 12, 2, K); c.rect(7, 10, 2, 1, EM); c.rect(15, 10, 2, 1, EM)       # visor, tired embers
    c.line(12, 13, 12, 18, SL); for_ = [c.px(x, 14, SL) for x in (9, 15)]
    c.poly([(12, 2), (18, -2), (17, 3)], BL); c.rect(11, 2, 2, 3, BN)
    c.outline(K); return c
def p_crow():
    c = C(24, 24); body(c, K, DV)
    c.ell(12, 11, 7, 8, K); c.poly([(9, 11), (15, 11), (12, 20)], BN); c.line(12, 12, 12, 19, GR)
    c.rect(8, 8, 3, 2, BL); c.rect(13, 8, 3, 2, BL)
    for (x, y) in ((4, 4), (19, 3), (3, 9), (21, 8)): c.line(12, 4, x, y, K)
    c.outline(DV); return c
def p_mourner():
    c = C(24, 24); body(c, BN, GR); face(c, GR, SL, eye=DT, mouth=SL)
    c.poly([(4, 22), (5, 6), (12, 1), (19, 6), (20, 22)], BN); c.rect(7, 8, 10, 11, GR); c.shade(BN, GR, None, 1, 1, 1)
    c.rect(8, 11, 3, 1, DT); c.rect(13, 11, 3, 1, DT); c.line(9, 12, 9, 15, SL); c.line(15, 12, 15, 16, SL)   # tears
    c.outline(K); return c
def p_tallow():
    c = C(24, 24); body(c, SL, K); face(c, BN, GR, brow=GR, mouth=K)
    c.ell(12, 5, 8, 4, GR); c.rect(4, 6, 16, 2, GR); c.ell(12, 18, 3, 1.5, GR)
    c.rect(17, 17, 3, 6, BN); c.px(18, 16, GD); c.px(18, 15, EM)       # a candle
    c.outline(K); return c
def p_saint():
    c = C(24, 24); body(c, DT, K)
    c.ell(12, 9, 9, 9, GD); c.ell(12, 9, 7.5, 7.5, 0)
    c.ell(12, 12, 6, 8, SP); c.rect(7, 8, 10, 12, DT); c.rect(9, 11, 6, 2, K); c.px(10, 11, BN); c.px(13, 11, BN)
    c.outline(K); return c
def p_coin():
    c = C(24, 24); body(c, DV, K)
    c.ell(12, 11, 7, 8, GD); c.shade(GD, EM, BN, 1, 1, 1)
    c.rect(8, 10, 3, 2, K); c.rect(13, 10, 3, 2, K); c.px(9, 10, BL); c.px(14, 10, BL)
    c.line(8, 15, 12, 17, K); c.line(12, 17, 16, 15, K)                                  # a too-wide smile
    c.ell(12, 4, 8, 3, DV); c.rect(4, 4, 3, 12, DV); c.rect(17, 4, 3, 12, DV)
    c.outline(K); return c
NEW_PORT = [mid(f()) for f in (p_calder, p_crow, p_mourner, p_tallow, p_saint, p_coin)]


# ------------------------------------------------------------ beasts 32x32 (tamed colours; eyes GD)
def m_crow():
    c = C(32, 32)
    c.poly([(14, 12), (1, 6), (4, 13), (0, 19), (8, 17), (11, 23)], K)
    c.poly([(18, 12), (31, 5), (28, 13), (31, 20), (23, 18), (21, 23)], K)
    for i in range(4): c.line(14 - i, 12 + i, 2 + i * 2, 17 + i * 2, DV); c.line(18 + i, 12 + i, 30 - i * 2, 17 + i * 2, DV)
    c.ell(16, 18, 6, 8, K); c.ell(16, 20, 3.5, 5, DV)
    c.ell(16, 9, 4, 4, K); c.poly([(16, 9), (24, 12), (16, 13)], BN); c.line(17, 11, 23, 12, GR)
    eye(c, 15, 8); c.px(16, 8, BL)
    for x in (13, 18): c.line(x, 25, x - 1, 30, GR); c.line(x - 1, 30, x - 3, 31, GR); c.line(x - 1, 30, x + 1, 31, GR)
    c.outline(SL); return c
def m_sentinel():
    c = C(32, 32)
    c.rect(9, 27, 14, 4, GR); c.rect(10, 26, 12, 1, BN)
    c.poly([(10, 27), (11, 12), (21, 12), (22, 27)], GR); c.ell(16, 9, 5, 5.5, GR)
    c.shade(GR, SL, BN, 1, 1, 2)
    c.rect(12, 8, 8, 2, K); c.rect(13, 8, 6, 1, SP)
    c.line(25, 2, 25, 30, SL); c.poly([(25, 0), (27, 4), (23, 4)], BN)
    c.rect(4, 13, 7, 11, SL); c.rect(5, 14, 5, 9, GR); c.line(7, 15, 7, 21, SP)
    for (x, y) in ((13, 18), (19, 22), (15, 24)): c.px(x, y, SL); c.px(x + 1, y + 1, SL)
    c.outline(K); return c
def m_stalker():
    c = C(32, 32)
    c.ell(16, 19, 11, 10, BN); c.ell(16, 9, 7, 6, BN)
    c.rect(3, 15, 5, 13, BN); c.rect(24, 15, 5, 13, BN)
    c.shade(BN, GR, None, 1, 1, 2)
    c.ell(16, 10, 4.5, 3.5, DT); c.rect(13, 9, 2, 1, SP); c.rect(18, 9, 2, 1, SP)
    c.line(14, 12, 18, 12, K); c.px(15, 13, BN); c.px(17, 13, BN)
    c.rect(9, 28, 5, 3, GR); c.rect(18, 28, 5, 3, GR)
    for (x, y) in ((4, 28), (6, 29), (25, 28), (27, 29)): c.px(x, y, SL)
    for y in range(15, 27, 4): c.line(10, y, 12, y + 1, GR); c.line(20, y + 1, 22, y, GR)
    c.outline(K); return c
def m_acolyte():
    c = C(32, 32)
    c.poly([(8, 31), (11, 10), (16, 4), (21, 10), (24, 31)], DT); c.poly([(11, 31), (13, 14), (19, 14), (21, 31)], SL)
    c.shade(DT, K, SP, 1, 1, 1)
    c.ell(16, 11, 4, 4.5, K); eye(c, 14, 11); eye(c, 17, 11)
    for x in (10, 14, 18, 22): c.line(x, 28, x, 31, SP)
    c.line(23, 16, 27, 22, GR); c.ell(27, 24, 2.5, 2.5, GR); c.px(27, 24, SP); c.px(28, 27, SP); c.px(26, 29, SP)
    c.rect(13, 18, 6, 1, GD); c.px(16, 19, GD)
    c.outline(K); return c
def m_imp():
    c = C(32, 32)
    c.poly([(16, 14), (3, 6), (7, 15), (4, 20), (12, 18)], DR); c.poly([(16, 14), (29, 6), (25, 15), (28, 20), (20, 18)], DR)
    c.ell(16, 19, 6, 7, EM); c.ell(16, 10, 5, 5, EM); c.shade(EM, DR, GD, 1, 1, 1)
    c.poly([(12, 7), (9, 1), (14, 6)], K); c.poly([(20, 7), (23, 1), (18, 6)], K)
    eye(c, 13, 9, True); eye(c, 18, 9, True); c.px(13, 9, K); c.px(19, 9, K)
    c.line(14, 13, 18, 13, K); c.px(15, 14, BN); c.px(17, 14, BN)
    c.line(21, 23, 27, 27, DR); c.poly([(27, 27), (31, 26), (29, 30)], EM)
    c.rect(12, 25, 3, 5, DR); c.rect(17, 25, 3, 5, DR)
    c.outline(K); return c
def m_salamander():
    c = C(32, 32)
    for i in range(10):
        x = 4 + i * 2.6; y = 22 + math.sin(i * 0.8) * 2
        c.ell(x, y, 3.6 - abs(i - 6) * 0.25, 3, EM)
    c.ell(28, 18, 4, 3.5, EM); c.poly([(29, 18), (32, 20), (29, 21)], EM)
    c.shade(EM, DR, None, 1, 1, 2)
    for i in range(2, 10, 2): x = 4 + i * 2.6; c.poly([(x - 2, 19), (x, 12 - (i % 4)), (x + 2, 19)], GD); c.px(x, 14, BL)
    for x in (8, 14, 20, 25): c.line(x, 25, x - 2, 29, DR); c.px(x - 3, 29, K)
    eye(c, 28, 16, True); c.px(29, 16, K)
    c.outline(K); return c
def m_lurker():
    c = C(32, 32)
    c.rect(11, 17, 10, 12, BN); c.shade(BN, GR, None, 1, 1, 2)
    c.ell(16, 13, 14, 8, DV); c.ell(16, 16, 12, 3, K)
    for (x, y, r) in ((8, 11, 2), (15, 8, 2.5), (23, 11, 2), (12, 15, 1.2), (21, 15, 1.2)): c.ell(x, y, r, r, VI); c.px(x, y, SP)
    eye(c, 13, 21); eye(c, 18, 21)
    c.line(13, 25, 19, 25, K); c.px(14, 26, BN); c.px(18, 26, BN)
    for x in (9, 23): c.line(x, 28, x + (2 if x < 16 else -2), 23, BN)
    c.outline(K); return c
def m_mimic():
    c = C(32, 32)
    c.poly([(4, 12), (28, 12), (30, 4), (2, 4)], BR); c.rect(2, 3, 28, 2, DR); c.rect(2, 4, 1, 8, GD); c.rect(29, 4, 1, 8, GD)
    c.rect(3, 12, 26, 5, K); c.rect(3, 17, 26, 12, BR); c.rect(3, 21, 26, 1, GD); c.rect(14, 20, 4, 4, GD); c.px(15, 21, K)
    for x in range(4, 28, 3): c.poly([(x, 12), (x + 1, 16), (x + 2, 12)], BN); c.poly([(x, 17), (x + 1, 14), (x + 2, 17)], BN)
    c.poly([(14, 15), (20, 14), (24, 20), (21, 22), (18, 17)], BL)
    eye(c, 8, 7); eye(c, 22, 7); c.px(8, 7, BL); c.px(22, 7, BL)
    for x in (5, 26): c.line(x, 29, x - 2 if x < 16 else x + 2, 31, GR)
    c.outline(K); return c
def m_spider():
    c = C(32, 32)
    for i, (x, y) in enumerate(((2, 14), (1, 22), (4, 30), (9, 31))):
        c.line(12, 18, x, y - 4, BN); c.line(x, y - 4, x - 1, y, BN)
        c.line(20, 18, 31 - x, y - 4, BN); c.line(31 - x, y - 4, 32 - x, y, BN)
    c.ell(16, 21, 6, 5, GR); for_ = [c.line(12, 19 + k * 2, 20, 19 + k * 2, SL) for k in range(3)]
    c.ell(16, 12, 6, 6, BN); c.shade(BN, GR, None, 1, 1, 1)
    c.rect(12, 11, 3, 3, K); c.rect(17, 11, 3, 3, K); c.px(13, 12, BL); c.px(18, 12, BL)
    c.poly([(15, 14), (17, 14), (16, 16)], K); c.line(13, 17, 19, 17, K)
    for x in (14, 16, 18): c.px(x, 18, BN)
    c.outline(K); return c
def m_rat():
    c = C(32, 32)
    c.ell(14, 21, 10, 7, SL); c.ell(24, 17, 6, 5, SL); c.poly([(28, 16), (32, 19), (28, 20)], SL)
    c.shade(SL, K, GR, 1, 1, 1)
    c.ell(22, 12, 2.5, 3, GR); c.ell(22, 12, 1.2, 1.8, BL)
    eye(c, 25, 15); c.px(25, 15, BL); c.px(31, 19, BL)
    c.line(4, 22, 0, 14, BL); c.line(0, 14, 2, 10, BL)
    for (x, y) in ((10, 17), (15, 19), (12, 24), (18, 23)): c.ell(x, y, 1.3, 1.3, MS); c.px(x, y, GD)
    for x in (8, 13, 19, 23): c.rect(x, 27, 2, 3, GR)
    c.outline(K); return c

# ------------------------------------------------------------ bosses 48x48
def b_ashknight():
    c = C(48, 48)
    c.poly([(8, 47), (12, 20), (36, 20), (40, 47)], DR)                       # tattered cape
    for x in range(10, 40, 5): c.poly([(x, 47), (x + 2, 42), (x + 4, 47)], 0)
    c.poly([(13, 47), (15, 22), (33, 22), (35, 47)], SL)                       # armour
    c.rect(11, 18, 26, 7, GR); c.ell(11, 20, 5, 4, GR); c.ell(37, 20, 5, 4, GR)   # pauldrons
    c.shade(SL, K, GR, 1, 1, 2); c.shade(GR, SL, BN, 1, 1, 1)
    c.ell(24, 12, 7, 8, GR); c.shade(GR, SL, BN, 1, 1, 1)
    c.rect(18, 11, 12, 2, K); c.rect(20, 11, 3, 1, EM); c.rect(25, 11, 3, 1, EM)
    c.poly([(24, 4), (27, 0), (30, 2)], BL); c.line(24, 4, 24, 7, BN)
    for y in range(26, 44, 5): c.line(17, y, 31, y, K)
    c.line(42, 2, 42, 44, BN, 2); c.rect(38, 30, 9, 2, BR); c.rect(41, 32, 3, 6, BR)   # greatsword
    c.line(43, 3, 43, 29, GR)
    for (x, y) in ((16, 30), (30, 34), (21, 40), (28, 27)): c.px(x, y, EM); c.px(x, y - 1, GD)
    c.outline(K); return c
def b_wyrm():
    c = C(48, 48)
    pts = [(6 + i * 3.2, 38 - math.sin(i * 0.55) * 9 - i * 1.4) for i in range(12)]
    for i, (x, y) in enumerate(pts): c.ell(x, y, 6.5 - i * 0.3, 5.5 - i * 0.25, SP)
    c.ell(40, 12, 7, 5.5, SP); c.poly([(42, 12), (48, 15), (42, 17)], SP)
    c.shade(SP, DT, BN, 1, 1, 2)
    for i in range(0, 12, 2):
        x, y = pts[i]; c.poly([(x - 2, y - 4), (x, y - 11), (x + 2, y - 4)], BN)
    c.poly([(36, 8), (31, 0), (39, 6)], BN); c.poly([(41, 7), (44, 0), (44, 7)], BN)
    for (x, y) in pts[1:9:2]: c.px(x, y + 3, DT); c.px(x + 1, y + 4, DT)
    c.poly([(14, 30), (6, 18), (2, 22), (6, 10), (12, 24)], DT); c.line(14, 30, 4, 14, BN)
    eye(c, 41, 10, True); c.px(42, 10, K); c.line(44, 15, 47, 15, K)
    for (x, y) in ((2, 40), (8, 44), (20, 46), (30, 41)): c.px(x, y, BN); c.px(x + 1, y + 1, SP)
    c.outline(K); return c
def b_saint():
    c = C(48, 48)
    c.ell(24, 13, 12, 12, GD); c.ell(24, 13, 10.5, 10.5, 0)                   # halo
    c.poly([(10, 47), (16, 14), (24, 8), (32, 14), (38, 47)], BN)             # veils
    c.poly([(14, 47), (19, 20), (29, 20), (34, 47)], DT); c.shade(BN, GR, None, 1, 1, 2)
    c.ell(24, 15, 5, 6, SP); c.rect(19, 14, 10, 8, BN); c.rect(21, 16, 6, 1, K); c.px(22, 16, SP); c.px(25, 16, SP)
    c.line(9, 28, 3, 40, BN); c.ell(3, 42, 3, 3.5, GD); c.rect(2, 44, 3, 1, K)   # bell
    for x in range(15, 35, 4): c.line(x, 40, x, 47, SP)
    for (x, y) in ((40, 30), (43, 36), (6, 22), (36, 42)): c.px(x, y, SP); c.px(x, y + 2, DT)
    c.rect(21, 26, 6, 8, GD); c.rect(22, 27, 4, 6, K); c.ell(24, 30, 1.4, 2, EM); c.rect(22, 24, 4, 2, GD)   # a lantern sigil
    c.outline(K); return c
def b_titan():
    c = C(48, 48)
    c.rect(12, 40, 9, 8, SL); c.rect(27, 40, 9, 8, SL)
    c.poly([(8, 41), (10, 16), (38, 16), (40, 41)], SL); c.shade(SL, K, GR, 1, 1, 2)
    c.ell(24, 28, 7, 7, EM); c.ell(24, 28, 4, 4, GD); c.px(24, 28, BN)        # molten core
    for a in range(0, 360, 45): c.line(24, 28, 24 + math.cos(math.radians(a)) * 10, 28 + math.sin(math.radians(a)) * 10, DR)
    c.rect(16, 6, 16, 11, GR); c.rect(18, 9, 12, 3, K); c.rect(19, 10, 10, 1, EM); c.shade(GR, SL, BN, 1, 1, 1)
    c.rect(2, 17, 8, 22, SL); c.rect(38, 17, 8, 14, SL)
    c.rect(36, 2, 12, 9, GR); c.rect(41, 10, 3, 22, BR); c.shade(GR, SL, BN, 1, 1, 1)   # hammer
    for (x, y) in ((12, 22), (34, 35), (15, 36)): c.line(x, y, x + 3, y + 2, EM)
    c.outline(K); return c
def b_moon():
    c = C(48, 48)
    for x in (12, 17, 31, 36): c.rect(x, 33, 3, 14, GR); c.px(x, 46, K)
    c.ell(24, 30, 15, 7, GR); c.rect(10, 26, 28, 5, BN); c.shade(GR, SL, BN, 1, 1, 2)
    for x in range(12, 36, 3): c.line(x, 24, x + 1, 30, BN)
    c.ell(38, 20, 7, 6, BN); c.poly([(41, 20), (47, 23), (41, 25)], BN); c.shade(BN, GR, None, 1, 1, 1)
    for s in (-1, 1):
        c.line(37 + s * 2, 15, 34 + s * 8, 2, SP); c.line(36 + s * 5, 9, 32 + s * 10, 8, SP); c.line(35 + s * 7, 5, 37 + s * 12, 1, SP)
    eye(c, 39, 18, True); c.px(40, 18, K)
    c.ell(10, 10, 6, 6, GD); c.ell(12, 9, 5, 5, 0)                             # a crescent moon above
    c.line(9, 30, 2, 22, GR); c.line(2, 22, 1, 16, BN)
    for (x, y) in ((20, 22), (28, 36), (16, 38)): c.px(x, y, SP)
    c.outline(K); return c
def m_calder():
    c = C(32, 32)
    c.poly([(8, 31), (10, 13), (22, 13), (24, 31)], GR); c.shade(GR, SL, BN, 1, 1, 1)
    c.ell(16, 9, 6, 7, GR); c.shade(GR, SL, BN, 1, 1, 1)
    c.rect(11, 8, 10, 2, K); c.rect(12, 8, 2, 1, VI); c.rect(18, 8, 2, 1, VI)
    c.poly([(16, 2), (21, -1), (20, 3)], BL)
    c.ell(7, 20, 5, 6, BR); c.ell(7, 20, 2.5, 3, GD); c.px(7, 20, EM)       # sun shield
    c.line(25, 4, 25, 28, BN); c.rect(23, 20, 5, 2, BR)
    c.outline(K); return c

NEW_MON = [m_crow(), m_sentinel(), m_stalker(), m_acolyte(), m_imp(), m_salamander(), m_lurker(), m_mimic(),
           m_spider(), m_rat(), m_calder(), b_ashknight(), b_wyrm(), b_saint(), b_titan(), b_moon()]
NEW_MON = [crop(m) for m in NEW_MON]
# sprite base ids continue after gloom's BASE (MON 0-8, KING 9, BUNDLE 10-19, REFS 20-25, UNDEAD 26-34)
NEW_BASE0 = 35
NEW_NAMES = ["crow", "sentinel", "stalker", "acolyte", "imp", "salamander", "lurker", "mimic", "spider", "rat",
             "calder", "ashknight", "wyrm", "saint", "titan", "moon"]

# ------------------------------------------------------------ one palette per area (same slots, darker moods)
BASE_PAL = [PAL[i * 6:i * 6 + 6] for i in range(16)]
def area_pal(**ch):
    p = BASE_PAL[:]
    for k, v in ch.items(): p[int(k[1:])] = v
    return "".join(p)
AREA_PAL = [
    area_pal(c8="56783a", c9="22361e", c12="7c7c8a", c14="6a4a2e"),                 # 0 Ashfall: cold ash and moss
    area_pal(c8="3e6a3a", c9="16281a", c7="24486a", c14="56402a"),                   # 1 woods: near-black pines
    area_pal(c8="6e7a34", c9="2a3418", c7="2a5050", c6="78c8a0", c14="4e4428"),      # 2 marsh: sickly
    area_pal(c8="7a6a4a", c9="3a3024", c12="8a8478", c13="3e3a3a", c14="6a4a34"),    # 3 crag: bone and dust
    area_pal(c8="4e6448", c9="1e2a22", c12="7a7a90", c13="363650"),                  # 4 chapel: cold stone
    area_pal(c8="5a4a7a", c9="241a34", c12="6a6a86", c13="2a2640", c14="4a3050"),    # 5 the Hollow: violet dark
    area_pal(c12="74748a", c13="2e2e40", c14="5a4434", c8="4a5a3e"),                 # 6 crypt
    area_pal(c8="3a7a8a", c9="1a3440", c12="7a8aa0", c13="2a3650", c14="4a4a5a"),    # 7 deeps: cold crystal
    area_pal(c8="5e6050", c9="262a22", c12="808088", c13="383844", c14="5a3a2a"),    # 8 bastion: war-grey
    area_pal(c8="8aa0b8", c9="3e5070", c12="a0aabb", c13="4a5068", c14="5a5a6a", c7="3a6aa8"),  # 9 frostfell
    area_pal(c8="3a7068", c9="183430", c7="1e4a5a", c12="70808a", c13="2a3440"),     # 10 drowned cathedral
    area_pal(c8="8a4a2a", c9="3a1c14", c12="8a7a70", c13="3e2a26", c14="6a3a22"),    # 11 forge
    area_pal(c8="34503a", c9="101c16", c12="5e6a70", c13="22282e", c14="3a3024"),    # 12 gloamwood
    area_pal(c12="6e6e7a", c13="2a2a34", c14="4e4030", c8="4a4a3a", c9="1e1e18"),    # 13 catacombs
    area_pal(c8="6a4a3a", c9="2a1a1a", c12="8a7a86", c13="3a2a3a", c14="6a3a2a"),    # 14 night market: lantern-red dusk
    area_pal(c8="5a3a6a", c9="200e2a", c12="6a5a7a", c13="281e34", c14="3a2030"),    # 15 throne
]

if __name__ == '__main__':
    sheet(NEW_TILES + [CHEST_OPEN], pal, 6, '/tmp/hb_tiles.png', 9)
    sheet(NEW_NPC + NEW_PORT, pal, 6, '/tmp/hb_people.png', 9)
    sheet(NEW_MON, pal, 4, '/tmp/hb_mon.png', 6)
    out = "    // ---- art generated by art/hb_art.py ----\n"
    out += lit_list("TILE2", NEW_TILES) + "    const CHEST_OPEN = " + CHEST_OPEN.lit() + "\n"
    out += lit_list("NPCS2", NEW_NPC) + lit_list("PORT2", NEW_PORT)        # (monsters come only from the supplied packs)
    out += "    // one palette per area\n    const APAL: Buffer[] = [\n" + "".join("        hex`%s`,\n" % p for p in AREA_PAL) + "    ]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hb_art.ts'), 'w').write(out)
    print("tiles", len(NEW_TILES), "people", len(NEW_NPC), "beasts", len(NEW_MON))

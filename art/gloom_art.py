import sys, os, math, random
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from art import C, hexpal, sheet
PAL = "000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18"
BN, BL, DR, EM, GD, SP, DT, MS, DG, VI, DV, GR, SL, BR, K = range(1, 16)
pal = hexpal(PAL)
R = random.Random(7)

def noise(c, col, n, x0=0, y0=0, w=16, h=16):
    for _ in range(n): c.px(x0 + R.randrange(w), y0 + R.randrange(h), col)

# ------------------------------------------------------------ tiles 16x16
def t_grass():
    c = C(16, 16); c.rect(0, 0, 16, 16, DG); noise(c, MS, 22); noise(c, K, 6)
    for x, y in ((3, 4), (11, 9), (6, 13)): c.px(x, y, MS); c.px(x, y - 1, MS)
    return c
def t_tall():
    c = C(16, 16); c.rect(0, 0, 16, 16, K);
    for x in range(0, 16, 2):
        h = 6 + (x * 7) % 5
        c.line(x, 15, x + (1 if x % 4 else -1), 15 - h, DG)
        c.line(x + 1, 15, x + 1, 13 - h + 4, MS)
        c.px(x, 8 + (x * 3) % 7, DV)
    for x in range(1, 16, 4): c.line(x, 7, x + 1, 1, DG); c.px(x + 1, 1, MS)
    return c
def t_path():
    c = C(16, 16); c.rect(0, 0, 16, 16, BR); noise(c, SL, 14); noise(c, DR, 8); noise(c, GR, 3)
    return c
def t_tree():
    c = C(16, 16); c.rect(0, 0, 16, 16, DG)
    c.ell(8, 7, 7.5, 6.5, K); c.ell(7, 6, 6, 5, DG); c.ell(6, 5, 3.5, 3, MS)
    noise(c, K, 6, 2, 2, 12, 9); c.rect(7, 12, 2, 4, BR); c.px(8, 13, K)
    return c
def t_water():
    c = C(16, 16); c.rect(0, 0, 16, 16, DT)
    for y in (3, 9, 14):
        for x in range(0, 16, 6): c.line(x + y % 4, y, x + y % 4 + 2, y, SP)
    noise(c, K, 6); return c
def t_wall():
    c = C(16, 16); c.rect(0, 0, 16, 16, BR)
    for y in range(0, 16, 4): c.rect(0, y, 16, 1, K)
    for y in range(0, 16, 4):
        for x in range((y // 4 % 2) * 4, 16, 8): c.rect(x, y, 1, 4, K)
    c.rect(5, 5, 6, 6, K); c.rect(6, 6, 4, 4, GD); c.line(8, 6, 8, 9, EM); c.line(6, 8, 9, 8, EM)
    return c
def t_roof():
    c = C(16, 16); c.rect(0, 0, 16, 16, DR)
    for y in range(0, 16, 3):
        c.rect(0, y, 16, 1, K)
        for x in range(y % 6, 16, 6): c.px(x, y + 1, BL)
    return c
def t_door():
    c = t_wall(); c.rect(4, 3, 8, 13, K); c.rect(5, 4, 6, 12, BR); c.px(10, 10, GD); c.line(5, 4, 10, 4, DR)
    return c
def t_rock():
    c = t_grass(); c.ell(8, 9, 7, 6, K); c.ell(8, 8, 6, 5, SL); c.ell(6, 6, 3, 2, GR); noise(c, K, 3, 4, 6, 8, 6)
    return c
def t_mud():
    c = C(16, 16); c.rect(0, 0, 16, 16, DT); noise(c, DG, 30); noise(c, K, 10)
    c.ell(10, 10, 3, 1.5, K); c.ell(10, 10, 2, 0.8, DT); return c
def t_reeds():
    c = t_mud()
    for x in range(1, 16, 3):
        c.line(x, 15, x + 1, 5 + x % 4, MS); c.rect(x + 1, 4 + x % 4, 1, 3, BR)
    return c
def t_ash():
    c = C(16, 16); c.rect(0, 0, 16, 16, SL); noise(c, GR, 16); noise(c, K, 8); noise(c, DR, 3)
    return c
def t_bones():
    c = t_ash()
    c.line(2, 12, 9, 9, BN); c.px(1, 12, BN); c.px(2, 13, BN); c.px(9, 8, BN); c.px(10, 9, BN)
    c.ell(12, 5, 2.5, 2, BN); c.px(11, 5, K); c.px(13, 5, K); c.px(12, 7, BN)
    for x in range(0, 16, 3): c.line(x, 15, x + 1, 11, GR)
    return c
def t_floor():
    c = C(16, 16); c.rect(0, 0, 16, 16, SL)
    c.rect(0, 0, 16, 1, K); c.rect(0, 8, 16, 1, K); c.rect(0, 0, 1, 8, K); c.rect(8, 8, 1, 8, K)
    noise(c, GR, 8); noise(c, DV, 4); return c
def t_grave():
    c = t_grass(); c.rect(4, 2, 8, 12, K); c.ell(8, 4, 4, 3, K); c.rect(5, 4, 6, 10, GR); c.ell(8, 4, 3, 2, GR)
    c.line(8, 5, 8, 10, SL); c.line(6, 7, 10, 7, SL); c.rect(3, 13, 10, 2, BR); return c
def t_pillar():
    c = t_floor(); c.rect(4, 0, 8, 16, K); c.rect(5, 0, 6, 16, GR); c.rect(5, 0, 2, 16, BN); c.rect(4, 13, 8, 3, SL)
    c.line(8, 3, 10, 8, SL); return c
def t_void():
    c = C(16, 16); c.rect(0, 0, 16, 16, K); noise(c, DV, 18); noise(c, SL, 5)
    c.line(2, 4, 6, 6, DV); c.line(10, 11, 14, 9, DV); return c
def t_crystal():
    c = t_void()
    c.poly([(3, 15), (5, 4), (8, 15)], VI); c.poly([(8, 15), (11, 2), (14, 15)], DV); c.line(11, 3, 11, 14, VI)
    c.px(5, 6, BN); c.px(11, 4, BN); return c
def t_shrine():
    # the save shrine: a glowing blue crystal on a stone plinth, the brightest thing on any map
    c = t_floor()
    for x, y in ((1, 3), (14, 2), (2, 10), (13, 9), (11, 0), (4, 0)): c.px(x, y, SP)
    c.rect(3, 12, 10, 4, K); c.rect(4, 12, 8, 3, GR); c.rect(4, 15, 8, 1, SL)
    c.poly([(8, 0), (12, 6), (8, 12), (4, 6)], DT); c.poly([(8, 1), (11, 6), (8, 11), (5, 6)], SP)
    c.line(7, 3, 7, 8, BN); c.px(8, 2, BN); c.px(9, 6, BN); return c
def t_lamp():
    c = t_grass(); c.rect(7, 4, 2, 12, K); c.rect(5, 1, 6, 5, K); c.rect(6, 2, 4, 3, GD); c.px(7, 3, BN); c.ell(8, 15, 3, 1, K)
    return c
def t_fence():
    c = t_grass(); c.rect(0, 5, 16, 2, BR); c.rect(0, 10, 16, 2, BR)
    for x in (1, 7, 13): c.rect(x, 3, 2, 12, BR); c.px(x, 3, K)
    return c
def t_bridge():
    c = t_water(); c.rect(0, 2, 16, 12, BR)
    for x in range(0, 16, 4): c.rect(x, 2, 1, 12, K)
    c.rect(0, 2, 16, 1, GD); c.rect(0, 13, 16, 1, K); return c
def t_deadtree():
    c = t_ash(); c.rect(7, 6, 2, 10, K); c.line(8, 7, 3, 2, K); c.line(8, 8, 13, 3, K); c.line(4, 3, 2, 4, K); c.line(12, 4, 14, 2, K)
    c.line(8, 10, 11, 7, K); return c
def t_cliff():
    c = C(16, 16); c.rect(0, 0, 16, 16, SL)
    for y in range(0, 16, 5): c.line(0, y, 15, y + 2, K)
    noise(c, GR, 10); c.rect(0, 14, 16, 2, K); return c

TILES = [t_grass(), t_tall(), t_path(), t_tree(), t_water(), t_wall(), t_roof(), t_rock(), t_mud(), t_reeds(), t_ash(),
         t_bones(), t_floor(), t_grave(), t_pillar(), t_void(), t_crystal(), t_shrine(), t_cliff()]

# ------------------------------------------------------------ people 16x16
def person(cloak, hair, face_dir, step, lantern=False, hat=None, skin=BN):
    c = C(16, 16)
    a = 1 if step else 0
    c.rect(5, 13, 2, 3 - a, K); c.rect(9, 13, 2, 2 + a, K)           # legs
    c.poly([(3, 14), (5, 6), (11, 6), (13, 14)], cloak)               # cloak
    c.shade(cloak, K if cloak != K else SL, None, 1, 1, 1)
    c.ell(8, 4.5, 3.3, 3.5, skin)                                       # head
    if face_dir == 'up':
        c.ell(8, 4, 3.5, 3.6, hair)
    elif face_dir == 'down':
        c.ell(8, 3, 3.5, 2.2, hair); c.px(6, 5, K); c.px(10, 5, K); c.px(8, 7, DR)
    else:   # side (facing right)
        c.ell(7, 3.4, 3.4, 2.6, hair); c.rect(5, 4, 2, 3, hair); c.px(10, 5, K)
    if hat is not None: c.rect(4, 1, 8, 2, hat); c.rect(5, 0, 6, 1, hat)
    if lantern:
        lx = 12 if face_dir != 'up' else 3
        c.rect(lx, 9 + a, 3, 4, K); c.rect(lx + 1, 10 + a, 1, 2, GD); c.px(lx + 1, 8 + a, K)
    c.outline(K)
    return c

HERO = [person(DT, BR, 'down', 0, True), person(DT, BR, 'up', 0, True),
        person(DT, BR, 'side', 0, True), person(DT, BR, 'side', 1, True)]
NPC = [person(BR, GR, 'down', 0, hat=None),            # elder Odo
       person(DV, K, 'down', 0, lantern=True),          # Vesper
       person(DG, VI, 'down', 0, hat=K),                # Morwen
       person(SL, BN, 'down', 0, hat=BR),               # hermit Grisk
       person(BN, GD, 'down', 0)]                       # sister Ila (chapel)

# ------------------------------------------------------------ portraits 24x24
def face(c, skin, skd, eye=K, brow=None, mouth=DR):
    c.ell(12, 11, 6, 7, skin); c.ell(6, 12, 1.3, 2, skin); c.ell(18, 12, 1.3, 2, skin)
    c.shade(skin, skd, None, 1, 1, 1)
    for ex in (9, 14):
        c.rect(ex, 11, 2, 2, BN); c.px(ex + (1 if ex < 12 else 0), 11, eye); c.px(ex + (1 if ex < 12 else 0), 12, eye)
        if brow is not None: c.rect(ex - (1 if ex < 12 else 0), 9, 3, 1, brow)
    c.px(12, 14, skd); c.line(11, 16, 13, 16, mouth)
def body(c, col, dk):
    c.ell(12, 25, 11, 6, col); c.shade(col, dk, None, 1, 1, 1)
def p_wren():
    c = C(24, 24); body(c, DT, K); c.poly([(8, 19), (12, 23), (16, 19)], SL)
    face(c, BN, GR, brow=BR); c.ell(12, 5, 7, 3.5, BR); c.rect(5, 5, 2, 6, BR); c.rect(17, 5, 2, 5, BR); c.px(10, 3, EM)
    c.rect(18, 19, 4, 5, K); c.rect(19, 20, 2, 3, GD)                 # lantern
    c.outline(K); return c
def p_odo():
    c = C(24, 24); body(c, BR, K); face(c, BN, GR, brow=BN)
    c.ell(12, 18, 5, 3, BN); c.line(11, 16, 13, 16, GR)                 # white beard
    c.ell(12, 5, 6, 2.5, GR); c.px(6, 9, BN); c.px(17, 9, BN)
    c.outline(K); return c
def p_vesper():
    c = C(24, 24); body(c, DV, K); c.poly([(9, 19), (12, 22), (15, 19)], VI)
    face(c, BN, GR, eye=VI, brow=K, mouth=DR)
    c.ell(12, 6, 8, 4.5, K); c.rect(4, 6, 3, 12, K); c.rect(17, 6, 3, 12, K); c.line(15, 2, 18, 9, VI)   # black hair, violet streak
    c.outline(K); return c
def p_morwen():
    c = C(24, 24); body(c, DG, K); face(c, MS, DG, eye=GD, brow=K, mouth=K)
    c.poly([(4, 8), (12, -4), (20, 8)], K); c.rect(2, 7, 20, 2, K); c.px(12, 2, VI)       # witch hat
    c.rect(5, 9, 2, 9, VI); c.rect(17, 9, 2, 9, VI)
    c.outline(K); return c
def p_grisk():
    c = C(24, 24); body(c, SL, K); face(c, BR, DR, brow=GR, mouth=K)
    c.ell(12, 17, 6, 4, GR); c.line(10, 16, 14, 16, K)                  # grey beard
    c.rect(5, 4, 14, 4, BR); c.rect(3, 7, 18, 1, K); c.line(8, 12, 9, 13, DR)  # hood + scar
    c.outline(K); return c
def p_king():
    c = C(24, 24); c.ell(12, 14, 10, 10, DV); c.ell(12, 12, 7, 8, K)
    c.rect(8, 10, 3, 2, BL); c.rect(13, 10, 3, 2, BL); c.px(9, 10, GD); c.px(14, 10, GD)
    c.line(9, 17, 15, 17, VI); c.px(10, 18, BN); c.px(12, 18, BN); c.px(14, 18, BN)
    for x in (5, 9, 12, 15, 19): c.line(x, 6, x + (x - 12) // 4, 0, GD)
    c.rect(5, 5, 15, 2, GD); c.px(12, 5, BL)
    c.line(2, 6, 4, 0, GR); c.line(22, 6, 20, 0, GR)                    # antlers
    c.outline(K); return c
def mid(c):
    n = C(20, 20); n.p = [row[2:22] for row in c.p[3:23]]
    return n
PORT = [mid(f()) for f in (p_wren, p_odo, p_vesper, p_morwen, p_grisk, p_king)]

# ------------------------------------------------------------ monsters 32x32 (tamed colours; eyes GD)
def eye(c, x, y, big=False):
    c.rect(x, y, 2 if big else 1, 2 if big else 1, GD)
def m_cindrake():
    c = C(32, 32)
    c.poly([(4, 26), (10, 18), (16, 20), (14, 28)], EM)                 # tail
    c.ell(5, 22, 3, 4, GD); c.ell(4, 20, 2, 3, BN)                      # tail flame
    c.ell(17, 22, 8, 6, EM); c.ell(17, 24, 5, 3, GD)                    # body + belly
    c.ell(22, 13, 6, 5, EM); c.poly([(25, 13), (31, 15), (25, 17)], EM)  # head + snout
    c.poly([(19, 9), (17, 3), (22, 8)], DR); c.poly([(23, 9), (25, 3), (26, 9)], DR)   # horns
    c.rect(12, 26, 3, 5, EM); c.rect(20, 26, 3, 5, EM); c.rect(11, 30, 5, 1, K); c.rect(19, 30, 5, 1, K)
    c.shade(EM, DR, GD, 1, 1, 2)
    eye(c, 23, 12, True); c.px(24, 12, K); c.line(27, 16, 30, 16, K)
    for x in (13, 16, 19): c.px(x, 17, DR)
    c.outline(K); return c
def m_mirefang():
    c = C(32, 32)
    c.poly([(2, 20), (12, 14), (24, 14), (30, 20), (24, 27), (10, 27)], SP)   # sleek body
    c.poly([(2, 20), (0, 14), (6, 18)], SP); c.poly([(2, 20), (0, 27), (6, 23)], SP)   # tail fin
    c.poly([(12, 14), (16, 6), (19, 14)], DT); c.poly([(20, 14), (23, 8), (25, 15)], DT)   # back fins
    c.shade(SP, DT, BN, 1, 1, 2)
    c.poly([(22, 21), (30, 20), (24, 25)], K); c.px(24, 21, BN); c.px(26, 21, BN); c.px(25, 24, BN); c.px(27, 23, BN)   # jaws
    eye(c, 24, 17, True); c.px(25, 17, K)
    for x in range(8, 22, 4): c.line(x, 22, x + 2, 24, DT)
    c.outline(K); return c
def m_bramble():
    c = C(32, 32)
    for x in (11, 14, 20, 23): c.rect(x, 22, 2, 9, BR); c.px(x, 30, K)
    c.ell(17, 20, 9, 5, BR); c.ell(17, 22, 5, 2, BN)
    c.ell(25, 13, 4, 4, BR); c.poly([(27, 13), (31, 15), (27, 16)], BR)
    c.shade(BR, K, GD, 1, 1, 1)
    for (x0, y0, x1, y1) in ((23, 9, 19, 1), (21, 5, 17, 4), (26, 9, 29, 1), (28, 5, 31, 4)):
        c.line(x0, y0, x1, y1, MS)
    for (x, y) in ((20, 2), (18, 4), (28, 2), (30, 4), (22, 6)): c.px(x, y, BL)
    for x in range(10, 24, 3): c.px(x, 16, MS); c.px(x + 1, 15, DG)
    eye(c, 25, 12, True); c.px(26, 12, K); c.px(30, 15, K)
    c.outline(K); return c
def m_wisp():
    c = C(32, 32)
    c.poly([(8, 26), (10, 10), (16, 2), (22, 10), (24, 26), (16, 30)], VI)
    c.poly([(11, 24), (13, 12), (16, 7), (19, 12), (21, 24)], DV)
    c.ell(16, 18, 5, 5, BN); c.rect(13, 21, 6, 3, BN)
    c.rect(13, 16, 2, 3, K); c.rect(17, 16, 2, 3, K); c.px(13, 16, GD); c.px(17, 16, GD)
    for x in (14, 16, 18): c.px(x, 23, K)
    for (x, y) in ((6, 8), (26, 12), (4, 20), (27, 24)): c.px(x, y, VI)
    c.outline(K); return c
def m_rotbat():
    c = C(32, 32)
    c.poly([(16, 12), (2, 4), (4, 12), (0, 18), (8, 16), (10, 22)], DV)
    c.poly([(16, 12), (30, 4), (28, 12), (31, 18), (24, 16), (22, 22)], DV)
    for (a, b) in (((16, 12), (3, 5)), ((16, 12), (29, 5)), ((14, 14), (1, 17)), ((18, 14), (30, 17))): c.line(*a, *b, SL)
    c.ell(16, 16, 5, 6, SL); c.poly([(12, 11), (11, 5), (14, 10)], SL); c.poly([(20, 11), (21, 5), (18, 10)], SL)
    c.shade(SL, K, GR, 1, 1, 1)
    eye(c, 13, 14); eye(c, 18, 14); c.px(14, 19, BN); c.px(18, 19, BN); c.line(14, 18, 18, 18, K)
    noise(c, 0, 0)
    c.outline(K); return c
def m_thornight():
    c = C(32, 32)
    for i, (x0, x1) in enumerate(((12, 2), (12, 4), (20, 30), (20, 28))):
        y = 18 + (i % 2) * 4
        c.line(x0, y, (x0 + x1) // 2, y - 6, DG); c.line((x0 + x1) // 2, y - 6, x1, y + 10, DG)
    c.ell(16, 20, 7, 6, MS); c.ell(16, 12, 4, 4, MS); c.shade(MS, DG, None, 1, 1, 2)
    for (x, y) in ((11, 17), (16, 15), (21, 18), (13, 23), (19, 23)): c.px(x, y, BL); c.px(x, y - 1, DR)
    eye(c, 14, 11); eye(c, 17, 11); eye(c, 15, 13); eye(c, 18, 13)
    c.outline(K); return c
def m_boglurk():
    c = C(32, 32)
    c.ell(16, 21, 13, 9, MS); c.ell(16, 24, 9, 5, GD)
    c.ell(9, 11, 4, 4, MS); c.ell(23, 11, 4, 4, MS); c.shade(MS, DG, None, 1, 1, 2)
    c.rect(8, 10, 3, 3, BN); c.rect(22, 10, 3, 3, BN); c.px(9, 11, K); c.px(23, 11, K)
    c.line(5, 18, 27, 18, K); c.line(6, 19, 26, 19, DR)
    for (x, y) in ((6, 23), (12, 15), (20, 15), (26, 23), (9, 27)): c.px(x, y, DG)
    c.rect(4, 28, 6, 3, MS); c.rect(22, 28, 6, 3, MS)
    c.outline(K); return c
def m_wraitheel():
    c = C(32, 32)
    pts = [(4 + i * 2, 16 + int(8 * math.sin(i * 0.7))) for i in range(13)]
    for i, (x, y) in enumerate(pts): c.ell(x, y, 3.5 - i * 0.15, 3.5 - i * 0.15, SP if i % 3 else DT)
    c.ell(28, 14, 4, 4, SP); c.poly([(28, 10), (31, 6), (30, 12)], DT)
    c.rect(28, 13, 2, 2, BN); c.px(29, 13, K); c.line(30, 17, 31, 17, K)
    for i in range(0, 13, 2): c.px(pts[i][0], pts[i][1] - 3, BN)
    c.outline(K); return c
def m_ashhound():
    c = C(32, 32)
    for x in (8, 11, 21, 24): c.rect(x, 21, 2, 10, GR); c.px(x, 30, K)
    c.ell(16, 18, 10, 4, K); c.rect(7, 16, 18, 2, GR)
    for x in range(9, 24, 3): c.line(x, 15, x, 21, GR)
    c.ell(26, 12, 5, 4, GR); c.poly([(28, 12), (31, 14), (28, 16)], GR); c.rect(24, 11, 2, 2, K); c.px(25, 11, EM)
    for (x, y) in ((22, 6), (20, 9), (18, 12), (15, 12), (12, 13)): c.ell(x, y, 2, 2.5, EM); c.px(x, y - 1, GD)
    c.line(6, 16, 1, 10, GR); c.ell(1, 9, 1.5, 2, EM)
    c.outline(K); return c
def m_cragmaw():
    c = C(32, 32)
    c.poly([(3, 30), (5, 10), (14, 3), (24, 5), (30, 14), (29, 30)], SL)
    c.shade(SL, K, GR, 1, 1, 2)
    c.poly([(6, 18), (27, 16), (26, 26), (8, 27)], K)
    for x in range(8, 26, 4): c.poly([(x, 17), (x + 2, 21), (x + 3, 17)], BN); c.poly([(x, 27), (x + 2, 23), (x + 3, 27)], BN)
    c.line(10, 6, 14, 12, EM); c.line(20, 7, 18, 12, EM); c.line(26, 12, 29, 15, EM); c.px(14, 12, GD)
    eye(c, 11, 12, True); eye(c, 20, 11, True)
    c.outline(K); return c
def m_knight():
    c = C(32, 32)
    c.poly([(7, 30), (9, 13), (23, 13), (25, 30)], DR); c.poly([(9, 30), (11, 15), (21, 15), (23, 30)], SL)   # cape + body
    c.ell(16, 10, 6, 7, SL); c.shade(SL, K, GR, 1, 1, 1)
    c.rect(12, 9, 8, 2, K); c.rect(13, 9, 6, 1, VI)                     # visor glow
    c.line(16, 3, 16, 1, GR); c.poly([(16, 1), (20, -1), (18, 3)], BL)
    c.rect(24, 6, 2, 22, GR); c.rect(22, 18, 6, 2, BR); c.px(24, 5, BN)   # sword
    c.rect(4, 16, 6, 9, SL); c.rect(5, 17, 4, 7, DV); c.px(7, 20, VI)     # shield
    c.outline(K); return c
def m_moth():
    c = C(32, 32)
    c.ell(8, 12, 8, 8, GR); c.ell(24, 12, 8, 8, GR); c.ell(9, 24, 6, 5, SL); c.ell(23, 24, 6, 5, SL)
    c.shade(GR, SL, BN, 1, 1, 1)
    for cx in (8, 24): c.ell(cx, 12, 3.5, 3.5, DV); c.ell(cx, 12, 2, 2, VI); c.px(cx, 12, K)
    c.ell(16, 17, 3, 9, BN); c.ell(16, 8, 3, 3, BN)
    c.line(15, 6, 11, 0, GD); c.line(17, 6, 21, 0, GD)
    eye(c, 14, 7); eye(c, 17, 7)
    for y in range(12, 25, 3): c.line(14, y, 18, y, GR)
    c.outline(K); return c
def m_king():
    c = C(40, 40)
    c.poly([(3, 39), (8, 18), (20, 10), (32, 18), (37, 39)], DV)
    c.poly([(8, 39), (12, 22), (20, 17), (28, 22), (32, 39)], K)
    c.ell(20, 15, 8, 8, K); c.rect(15, 13, 3, 2, BL); c.rect(22, 13, 3, 2, BL)
    c.line(16, 20, 24, 20, VI);
    for x in (17, 19, 21, 23): c.px(x, 21, BN)
    c.rect(12, 5, 16, 3, GD)
    for x in (12, 16, 20, 24, 27): c.line(x, 5, x, 1, GD)
    c.px(20, 6, BL)
    for s in (-1, 1):
        x0 = 20 + s * 8
        c.line(x0, 8, x0 + s * 8, 0, GR); c.line(x0 + s * 4, 4, x0 + s * 9, 5, GR); c.line(x0 + s * 6, 2, x0 + s * 11, 1, GR)
    for (x, y) in ((6, 28), (34, 30), (14, 34), (27, 33), (20, 28)): c.px(x, y, VI)
    c.outline(K); return c

def icon():
    c = C(24, 24); c.rect(0, 0, 24, 24, K)
    for i in range(6): c.px((i * 7) % 24, (i * 5 + 3) % 12, VI)
    c.ell(12, 13, 9, 9, DV); c.ell(12, 13, 6, 6, VI)
    c.rect(9, 6, 6, 2, GR); c.rect(8, 8, 8, 10, K); c.rect(9, 9, 6, 8, GD); c.ell(12, 13, 2, 3, BN); c.rect(8, 18, 8, 2, GR)
    c.line(12, 2, 12, 5, GR)
    c.rect(2, 20, 20, 4, SL); c.px(4, 21, VI); c.px(19, 21, VI)
    return c

MON = [m_cindrake(), m_mirefang(), m_bramble(), m_wisp(), m_rotbat(), m_wraitheel(), m_ashhound(), m_knight(), m_moth()]

def crop(c):
    xs = [x for y in range(c.h) for x in range(c.w) if c.p[y][x]]
    ys = [y for y in range(c.h) for x in range(c.w) if c.p[y][x]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    n = C(x1 - x0 + 1, y1 - y0 + 1)
    n.p = [row[x0:x1 + 1] for row in c.p[y0:y1 + 1]]
    return n
MON = [crop(m) for m in MON]

def lit_list(name, cs):
    return "    const %s: Image[] = [\n" % name + ",\n".join("    " + c.lit() for c in cs) + "\n    ]\n"

if __name__ == '__main__':
    sheet(TILES, pal, 6, '/tmp/g_tiles.png', 8)
    sheet(HERO + NPC + PORT, pal, 6, '/tmp/g_people.png', 6)
    sheet(MON + [m_king()], pal, 5, '/tmp/g_mon.png', 7)
    out = "    // ---- art generated by art/gloom_art.py ----\n"
    out += lit_list("TILE", TILES) + lit_list("HERO", HERO) + lit_list("NPCS", NPC) + lit_list("PORT", PORT) + lit_list("MON", MON)
    out += "    const KING = " + crop(m_king()).lit() + "\n"
    out += "    const ICON = " + icon().lit() + "\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gloom_art.ts'), 'w').write(out)

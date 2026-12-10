import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from art import C, hexpal, sheet
PAL = "000000ffffffe83030ffd020ff802050c8f82878e058d0482c9030c878388a4a20a0f0709060d8e8e0a0707888101018"
pal = hexpal(PAL)
W, R, GD, O, SL, SD, GT, GK, TA, TB, LI, PU, CR, ME, K = range(1, 16)
def boss(angry=False):
    c = C(30, 22)
    c.ell(15, 7, 7, 6, SL); c.ell(13, 5, 2.5, 2, W)                 # glass dome
    c.ell(16, 9, 3.2, 3, CR); c.rect(14, 8, 2, 1, K); c.rect(17, 8, 2, 1, K)   # pilot
    c.rect(14, 6, 5, 2, R if angry else K)                          # pilot's helmet / visor
    c.ell(15, 14, 13, 5, ME)                                         # hull
    c.shade(ME, PU, W, 1, 1, 1)
    c.rect(4, 13, 22, 2, PU); c.rect(6, 13, 2, 2, GD); c.rect(22, 13, 2, 2, GD)   # stripe + lights
    c.rect(13, 16, 4, 2, R if angry else O)                          # weak-point core
    for x in (5, 23):                                                # thrusters
        c.rect(x, 18, 3, 2, K); c.px(x + 1, 20, O); c.px(x + 1, 21, GD)
    c.line(2, 14, 0, 19, ME); c.line(28, 14, 29, 19, ME)            # claws
    c.px(0, 20, K); c.px(1, 20, K); c.px(29, 20, K); c.px(28, 20, K)
    c.outline(K)
    return c
if __name__ == '__main__':
    sheet([boss(), boss(True)], pal, 8, '/tmp/dboss.png', 2)
    out = "    const BOSSI = " + boss().lit() + "\n    const BOSSA = " + boss(True).lit() + "\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dash_art.ts'), 'w').write(out)

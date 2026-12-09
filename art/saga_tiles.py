import sys; import os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import C, hexpal, sheet
from saga_people import face, shoulders
T = {
'sea':   ["88888888","88888888","89988888","88899888","88888888","88888998","88888889","88888888"],
'grass': ["77777777","77767777","77666777","77777777","77777767","76777777","66777777","77777777"],
'forest':["77666677","76611667","66666666","66666666","76666667","77666677","777ee777","777ee777"],
'mount': ["777bb777","77b11b77","7bb1bbd7","7bbbbbd7","bbbbbbdd","bbbbbdde","bbbbddee","eeeeeeee"],
'road':  ["dddddddd","ddddeddd","dedddddd","dddddddd","ddddddde","dddedddd","dddddddd","eddddddd"],
'bridge':["88888888","eeeeeeee","edeedeed","eeeeeeee","edeedeed","eeeeeeee","edeedeed","eeeeeeee"],
'town':  ["77722777","77222277","72222227","2222222f","7dd5ddd7","7d55edd7","7ddeedd7","77777777"],
'dung':  ["777bb777","77bbbb77","7bbffbb7","7bfffcb7","bbfffbcb","bbfffcbc","bcfffccc","cccccccc"],
'tower': ["777cc777","77cccc77","77c5cc77","77cccc77","77ccac77","7cccccc7","7cc55cc7","cccccccc"],
'dock':  ["88888888","eeeeeeee","edeeeede","eeeeeeee","8e8888e8","8e8888e8","88888888","88888888"],
'sand':  ["dddddddd","ddd4dddd","dddddddd","d4dddddd","ddddddd4","dddddddd","dddd4ddd","dddddddd"],
'snow':  ["11111111","11191111","11111111","11111911","19111111","11111111","11111191","11111111"],
'palm':  ["d77d77dd","7777777d","d7e77e7d","ddd7dddd","dddeeddd","dddeeddd","ddeeeedd","dddddddd"],
'pine':  ["11166111","11666611","16666661","11666611","16666661","66666666","111ee111","111ee111"],
'ash':   ["bbbbbbbb","bbbcbbbb","bbbbbbbb","bcbbbbcb","bbbbbbbb","bbbbbbbb","bbbbcbbb","bcbbbbbb"],
'lava':  ["22222222","24422222","22224422","22222222","25222242","22222222","22442222","22222252"],
}
def tile(rows):
    c = C(8, 8)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r): c.p[y][x] = 0 if ch == "." else int(ch, 16)
    return c
ORDER = ['sea','grass','forest','mount','road','bridge','town','dung','tower','dock','sand','snow','palm','pine','ash','lava']
TILES = [tile(T[k]) for k in ORDER]
# map hero 8x8 (Arin): blue armour, red cape, brown hair
HERO = tile(["..eeee..",".eeddee.",".edfdfe.","..dddd..",".2899892",".2899882","..8..8..",".ff..ff."])
K, W, R, PK, O, Y, Tl, G, BL, CY, PU, GR, DP, SK, BR = 15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14
def nefra():
    c = C(24, 24)
    shoulders(c, Y, O); c.rect(8, 18, 8, 2, Tl)
    c.rect(4, 7, 16, 13, K)                         # black hair
    face(c, O, BR, eye=Tl, mouth=R)
    c.rect(5, 3, 14, 4, Y); c.poly([(9, 3), (12, -1), (15, 3)], Y); c.px(12, 1, Tl)   # crown
    c.rect(4, 6, 2, 12, K); c.rect(18, 6, 2, 12, K)
    c.px(6, 14, Y); c.px(17, 14, Y)                 # earrings
    c.outline(K); return c
def skald():
    c = C(24, 24)
    shoulders(c, W, GR); c.rect(3, 18, 18, 3, BR)    # fur collar
    face(c, SK, GR, eye=BL, brow=Y)
    c.ell(12, 5, 7, 4, Y); c.rect(5, 5, 2, 9, Y); c.rect(17, 5, 2, 9, Y)   # blond hair
    c.poly([(7, 13), (17, 13), (16, 19), (12, 20), (8, 19)], Y)            # beard
    c.line(10, 16, 14, 16, R)
    c.rect(4, 3, 16, 2, GR); c.poly([(4, 3), (1, -1), (6, 3)], W); c.poly([(20, 3), (23, -1), (18, 3)], W)   # horned cap
    c.outline(K); return c
EXTRA = [nefra(), skald()]
if __name__ == '__main__':
    pal = hexpal('000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad87f2ff8e2ec4a4839f5c406ce5cdc491463d000000')
    sheet(TILES + [HERO] + EXTRA, pal, 6, '/tmp/tiles.png', 19)

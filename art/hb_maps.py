"""Hallowed Bound: the fifteen areas, their links, people, chests and lore.
python3 art/hb_maps.py   checks every map (sizes, links, reachability) and writes art/hb_maps.ts

Map text: one character per 16x16 tile (KEY below). Markers, replaced by the area's floor:
  1-9 ! @ # $ % &   exits: the same marker in two areas links them (tiles pair up in order)
  *                 a chest (its contents: CHESTS, in reading order)
  + - ? ^ : ;       people and bosses (PEOPLE, per area)
"""
import os
KEY = "gT.t~WRomrabfGPvcSC" + "dDnNILFBhkswXel=xujqyzOA" + "YUHJ"
SOLID = set("t~WRoGPSCv" + "dIL" + "BhkXselqzOA" + "HJ")
WILDT = set("TrbcDNwxj")
LINKS = "123456789!@#$%&"
PEOPLE_MARK = "+-?^:;"

# name, base floor, rows
AREAS = [
("ASHFALL", ".", [
"tttttdtttttB##Btttttdttt",
"tDDDDDDGdGdB..BgggDDDDDt",
"tDGDGDDggg.....ggRRRRgDt",
"tDDsDDDg*g.ggggggWWWWgDt",
"tgggggggg..gggggg..-gggt",
"tgRRRRgg.......+......gt",
"tgWWWWg..gggSgg.ggg...gt",
"tgggg...ggggggg.ggg....1",
"tgggg.ggggRRRRg.ggg....1",
"8gg.....ggWWWWg.gggggggt",
"8gg.gggggggggg..gTTTTggt",
"tgG.GgRRRRggg..gTTTTTTgt",
"tgggggWWWWgg..ggTTTTTggt",
"tdgggggggggg.ggggg~~~ggt",
"tDDdDgglgggg.gggg~~~~~gt",
"tDDDDDDgggggggggggg~~~gt",
"tttdtttttdttttttdttttttt"]),
("WHISPERING WOODS", "g", [
"tttttttttttt22tttttttttttttt",
"tTTTTttTTTTTggTTTtttTTTTTTTt",
"tTTTTTTTt...ggg..TTTTTTttTT3",
"ttTTTt...TTTTtTT..TTTTTT...3",
"tTTTTt.TTTTTTTTTt..ttt.....t",
"tttt...TTttTTTTT...TTT.TTTTt",
"tTTS.TTTTttT...dTT.TTTTT.TTt",
"1.....TTTTTT..TTTT..ttTTT.tt",
"1.....TTTttTT.......TT+TT.Tt",
"tTTTttTTTTTTTTTt...TTTTTT.Tt",
"tTTTTTTTttTTTTTTT.TTTTTTT.Tt",
"tttTTTTTTTTTT*TTT.TTttTTT...",
"tTTTTttTTTTTttTTT..........4",
"tTTTTTTTTTdTTTTTTTTTTTTTT..4",
"tttttttttttttttttttttttttttt"]),
("SUNKEN MARSH", "m", [
"~~~~~~~~~~~~~~~~~~~~~~~~~~",
"~mmmrrrmm~~~mmrrrm~~~mmrr~",
"~mRRRmmrrm~~mrrrrmm~mmrrr~",
"~mWWWmmmrrmmmmrrmm~~mrrmm~",
"~m?mmm~~mmm~~mmmmrr~mm*m~~",
"~rrmm~~~~mm~~rrmmmmmmmm~~~",
"~rrrm~~~rrmmmmrrrm~~mm~~~~",
"~~mmmmmrrrr~~~mmmmmmmmmmm5",
"~~mrrrmmm~~~~~mr+mmmmmmmm5",
"~~mrrr~~mmmmmmmmmm~~mmm~~~",
"~~mSm~~~mrrrmm~~mm~~mmm~~~",
"4mmmm~~mmrrrr~~mmm~~mmm~~~",
"4mrrrmmmm~~~~~~~~~~~mmm~~~",
"~~~~~~~~~~~~~~~~~~~~m%%~~~",
"~~~~~~~~~~~~~~~~~~~~~~~~~~"]),
("BONE CRAG", "a", [
"CCCCCCCCCCCCCCCCCCCCCCCCCC",
"CaSaaCCbbbbaaaCCaaaCCbbbaC",
"3aaaaabbbbbaaaaaoaaaaabbaC",
"3aaooaabbaaaRRRaaaaaaaaa+C",
"CaaaaaaaaaaaWWWaabbCCaaaaC",
"CCbbaaCCaaaa-aaabbbbaaaaaC",
"CaabbaaaaaCaaaaaaaaaaaobbC",
"Caaaaa?aaaCaaobbaaaaaaaaaC",
"CbbbaaaaaaaaaaabbaaaaaaaaC",
"CbbaaCaaaabbbbaaaaCCaaaaa7",
"CaaaaCaaaoaaaaaCaaaaaaaaa7",
"Caay*aaaaaaaaaaaaaaaaaaaaC",
"CaaaaCCaaaaaaaaaabbbaa*aaC",
"CCCCCCCCCaa66aaCCCCCCCCCCC"]),
("RUINED CHAPEL", "f", [
"BBBBBBBBBBBB66BBBBBBBBBB",
"BkffffkBffffffffBkffffkB",
"BfGfGffBffkffkffBffGfGfB",
"BfffffffffffffffffffffkB",
"BfGfGfffPffffffPffGfGffB",
"BfffffffffffffffffffffsB",
"BfffffffPff+fffPffffffBB",
"5ffffffffffffffffffffff@",
"5fffPffffffffffffPfffff@",
"BffffffffSfffffffffffffB",
"BfffPffkffffffffkfPffffB",
"Bff-ffffff*fffffffffffkB",
"BffffffBBBBBBBBffffffffB",
"BfyfffkBuuuuuuBkfffffffB",
"BBBBBBBBBBBBBBBBBBBBBBBB"]),
("THE HOLLOW", "f", [
"BBBBBBBBBBB&&BBBBBBBBBBB",
"BvvvvvBfffffffffBvvvvvvB",
"BvPfffffffkffkffffffPvvB",
"Bvffffff?fffffffffffffvB",
"BvfffPfffffffffffPffffvB",
"BffffffffffffffffffffffB",
"BfffPfffffffffffff-ffPfB",
"@fffffffffffffffffffffSB",
"@ffffffffffffffffffffffB",
"BfffPfffffffff^fffPffffB",
"BvffffffffffPfffffffffvB",
"Bvff*fffffffffffff+fffvB",
"BvvffffPfffffffffPffvvvB",
"BvvvvvffffffffffffvvvvvB",
"BBBBBBBBBBBBBBBBBBBBBBBB"]),
("SUNKEN CRYPT", "f", [
"BBByBBBBBBBBBBBBBBBBBB",
"BkfffffBjjjjjjjBffffkB",
"BffqfqfBjbbbbbjBfqfqfB",
"BfffffffjjjjjbjffffffB",
"BBBfBBBBBBBjBBBBBBfBBB",
"BjjjjjjBfffffffBjjjjjB",
"BjqjqjjfffffffffjqjqjB",
"BjjjjjjBfffSfffBjjjj*B",
"BBBfBBBBBBBfBBBBBBBfBB",
"BffffffffjjjjjjjffjffB",
"BfbbbbbbfjqqqqqjfjjjfB",
"BffffffffjjjjjjjffjjfB",
"BBBBBBfBBBBffBBBBBfBBB",
"Bk*ffffffkBf+fBkffffkB",
"BBBBBBBBBBBBBBBBBBBBBB"]),
("CRYSTAL DEEPS", "a", [
"CCCCCCCCCCCCCCCCCCCCCCCC",
"CaaaccaaaCCaaacccaaaaaaC",
"CaccccaaaCCaaccccoaacccC",
"CaacccaoaaaaaacccaaaaccC",
"CCaaaaaaaCCaaaaaaaCCaaaC",
"C~~~aaaacccaaaaa~~~Caa*C",
"C~~~aacccccccaaa~~~CaaaC",
"CaaaaaaccPccaaaaaaaaaaaC",
"7aSaaaaaaaaaaaaocccaaaa9",
"7aaaaccaaaaaaaaaccaa+aa9",
"CaacccaaoaaPaaaaaaaaaaaC",
"CaaccaaaaaaaaaccaaaaaaaC",
"CCaaaaccccaaaaaaaa*aaaCC",
"CCCaaaacccaaaaaaaCCCCCCC",
"CCCCCCCCCCCCCCCCCCCCCCCC"]),
("BLIGHTED BASTION", "u", [
"BBBBBBBBBBBBB$$BBBBBBBBBBBBB",
"BAuuuuuBvvvvv==vvvvvBuuuuuAB",
"BuuDDuuBvvvvv==vvvvvBuu*uuuB",
"BuDDDuuBvvvvv=vvvvvvBuuDDuuB",
"Buuuuuuuuuuuu+uuuuuuuuuDDuuB",
"BBBuuBBBBBBuuuuuuBBBBBBuuBBB",
"BuuuuuuuuuBuuuuuuBuuuuuuuuuB",
"BuDDsDDuuuBuuuSuuBuu?uuDDuuB",
"BuDDDDDDuuuuuuuuuuuuuuuDDDuB",
"BuuuuuuuuuBuuuuuuBuuuuuuuuuB",
"BBBuuBBBBBBuuuuuuBBBBBBuuBBB",
"Bk*uuuuuuuuuuuuuuuuuuuuuuukB",
"BuuDDDuueuuuuuuuuuuueuuDDuuB",
"BuuDDDuueuuAuuuuAuuueuuDDuuB",
"BBBBBBBBBBBBB##BBBBBBBBBBBBB"]),
("FROSTFELL", "n", [
"IIIIIIIIIIIIIIIIIIIIIIIIII",
"InnnNNNnnIIIInnnnnnnNNNnnI",
"InNNNNNNnnnIIn+nnnnNNNNNnI",
"InnnNNNIInnnnnnnIInnnNNnnI",
"IInnnnnIIInnnnnnIIInnnnnII",
"InnNNnnnnnnnnNNnnnnnnnnn*I",
"InNNNNnnIInnNNNNnnnIInnnnI",
"InnNNnnnIInnnNNnnnnIInNNnI",
"IInnnnnnnnnnnnnnnSnnnnNNnI",
"InnnnIIInnNNNnnnnnnnnnnnnI",
"InNNnIIInNNNNNnnIInnn^nnnI",
"InNNNnnnnnNNNnnnIInnnnnnnI",
"InnnnnnnnnnnnnnnnnnnnNNNnI",
"IIInnNNNNnnnIInnnnnNNNNNII",
"InnnnNNNNnnIIIInnnnnNNNnnI",
"In*nnnnnnnnnnnnnnnnnnnnnnI",
"IIIIIIIIIIII$$IIIIIIIIIIII"]),
("DROWNED CATHEDRAL", "w", [
"BBBBBBBBBB%%BBBBBBBBBB",
"BAwwwwwwwwwwwwwwwwwwAB",
"BwOOwOOwwwffwwwOOwOOwB",
"BwwwwwwwwwffwwwwwwwwwB",
"BwOOwOOwwwffwwwOOwOOwB",
"BwwwwwwwkwffwkwwwwwwwB",
"BPwwwwwwwwffwwwwwwwwPB",
"BwOOwOOwwwffwwwOOwOOwB",
"BwwwwwwwwwffwwwwwwwwwB",
"BwOOwOOwwSff?wwOOwOOwB",
"BwwwwwwwwwffwwwwwwwwwB",
"BPwwwwwwwwffwwwwwww*PB",
"BwwwwwwwwwffwwwwwwwwwB",
"Bkwwwwwwkwf+wkwwwwwwkB",
"BBBBBBBBwwffwwBBBBBBBB",
"BkffffkBwwffwwBkf*fkfB",
"BffffffBwwffwwBffffffB",
"BfffffffwwffwwfffffffB",
"Bf*fkffBkkffkkBffkff*B",
"BBBBBBBBBBffBBBBBBBBBB",
"BvvvvvvvvBffsBvvvvvvvB",
"BvvvvvvvvBff*BvvvvvvvB",
"BBBBBBBBBBBBBBBBBBBBBB"]),
("ASHEN FORGE", "F", [
"BBBBBBBBBBBBBBBBBBBBBBBB",
"BALLLLFFFFAFFFFFFLLLLLAB",
"BLLLFFFFFFFFFFFFFFFLLLLB",
"BLLFFFLLFFFkFFFLLFFFLLLB",
"BLFFFLLLLFFFFFLLLLFFFLLB",
"9FFFFFLLFFF+FFFFLLFFF*LB",
"9FFSFFFFFFFFFFFFFFFFFFLB",
"BLFFFFFFFLLLFFFLLFFFFFLB",
"BLLFFLLFFFLLFFFLLLFFLLLB",
"BLLFFLLLFFFFFFFFFFFFLLLB",
"BLFFFFLLLLLFFFLLLLLFFLLB",
"BL*FFFFFFFFFFFFFFFFFFLLB",
"BLLLLFFFFkFFFFFkFFFFLLLB",
"BBBBBBBBBBBBBBBBBBBBBBBB"]),
("GLOAMWOOD", "x", [
"tttttttttttttttttttttttttt",
"txxxxttxxxxxxtttxxxxxx*xtt",
"txxxxxxxxtxxxxxxxxxxtxxxxt",
"ttxxtttxxxxxtxx+xxxxttxxxt",
"txxxxxtxxttxxxxxxxxxxxxxxt",
"txxdxxxxxxxxxtttxxxdxxtxxt",
"tttxxxxSxxxtxxxxxxxxxxxxtt",
"txxxxdxxxxxxxxdxxtttxxxxxt",
"txxtttxxxxxtttxxxxxxxxtxxt",
"txxxxxxxtxxxxxxxxxdxxxxxxt",
"txx*xxxxtxxxxxxtxxxxxxxxtt",
"ttxxxxdxxxxxxxxxxxxxtxxxxt",
"txxxxxxxxxtxx22xxxxxxxxxxt",
"tttttttttttttttttttttttttt"]),
("CATACOMBS", "f", [
"BBBBBBBBBBBBBBBBBBBBBBBB",
"BqfqfqBjjjjjjjjjBkfffkqB",
"BfffffBjbbbbbbbjBfffff*B",
"BqfqfqffjjjjjjjjfffqfqfB",
"BBfBBBBBBBjBBBBBBBBBfBBB",
"BjjjjjjjBfffBjjjjjjjjjjB",
"BjbbbbbjfffffjqqqqqqqqjB",
"BjjjjjjjBfSfBjjjjjjjjjjB",
"BBBBjBBBBBfBBBBBBBjBBBBB",
"BfffffffffffffffffffffkB",
"BfqfqfqfjjjjjjjjjfqfqffB",
"Bfff+ffffjbbbbbjfffffffB",
"BBXBBBBBBjjjjjjjBBBBBBfB",
"B*ffkBjjjjjjjjjjjjjBkf*B",
"Bff?fBjjjjjqqqjjjjjjffyB",
"BBBBBBBBBBBBBBBBBBBBBBBB"]),
("NIGHT MARKET", "Y", [
"BBBBBBBBBBBBBBBBBBBBBB",
"BJJ*BHHHHYYlYYHHHHYJJB",
"BYYYXYYYYYYYYYYYYYYYYB",
"BJ*JBYY+YYYUUYYYYYYYJB",
"BBBBBYYYYYUUUUYYYYYYYB",
"BJYYYYYHHYUUUUYHHYYYYB",
"BYYYlYYYYYUUSUYYYYYYY8",
"BYYYYYYJJYUUUUYJJYlYY8",
"BJYHHYYYYYYUUYYYYYYYYB",
"BYY?YYYYYYYYYYYYHHHYJB",
"BYYYYYlYYJJYYYYY^YYYYB",
"BJJYYYYYYYYYYYYYYYYJJB",
"BBBBBBBBBBBBBBBBBBBBBB"]),
("THRONE OF ASH", "f", [
"BBBBBBBBBBBBBBBB",
"BvvvvBkzzkBvvvvB",
"BvvvvBff+fBvvvvB",
"BvvvAfffffAvvvvB",
"BvvvffffffffvvvB",
"BvvPffffffffPvvB",
"BvvfffffffffvvvB",
"BvvPffffffffPvvB",
"BvvfffffffffvvvB",
"BvvPffffffffPvvB",
"BvvfffffSfffvvvB",
"BvvkffffffffkvvB",
"BBBBBBB&&BBBBBBB"]),
]
NAMES = [a[0] for a in AREAS]
A = {a[0]: i for i, a in enumerate(AREAS)}

# links that only open later (checked in the game): area -> rule id
#   1: after Vesper at the chapel   2: with all four Lord Embers
LOCK = {"SUNKEN CRYPT": 1, "BLIGHTED BASTION": 1, "DROWNED CATHEDRAL": 1, "THE HOLLOW": 2}
# stairs that lead down: y tiles in these areas link to the area named (both ways)
STAIRS = {("BONE CRAG", "CATACOMBS"), ("RUINED CHAPEL", "SUNKEN CRYPT")}

# people per area, by marker: (sprite, script). sprite: 0 Odo, 1 Vesper, 2 Morwen, 3 Grisk, 4 peddler,
# 5 Calder, 6 crow, 7 mourner, 8 Tallow; 100 + species for a beast or boss standing on the map
def SPC(name):
    from hb_data import SI, RENAME
    return 100 + SI[RENAME.get(name, name)]
PEOPLE = {
    "ASHFALL": {"+": (0, 0), "-": (8, 8)},
    "WHISPERING WOODS": {"+": ("GOBLIN KING", 9)},
    "SUNKEN MARSH": {"?": (2, 1), "+": ("BOG MOTHER", 6)},
    "BONE CRAG": {"-": (3, 2), "?": ("BONE TYRANT", 7), "+": ("MIMIC", 26)},
    "RUINED CHAPEL": {"+": (1, 4), "-": (4, 3)},
    "THE HOLLOW": {"?": ("DUNGEON LORD", 10), "-": (5, 20), "^": (1, 23), "+": (1, 24)},
    "SUNKEN CRYPT": {"+": ("PALE LICH", 11)},
    "CRYSTAL DEEPS": {"+": ("COLOSSUS", 12)},
    "BLIGHTED BASTION": {"+": ("ASHEN KNIGHT", 13), "?": (6, 21)},
    "FROSTFELL": {"+": ("RIME WYRM", 14), "^": (5, 19)},
    "DROWNED CATHEDRAL": {"?": (7, 22), "+": ("DROWNED SAINT", 15)},
    "ASHEN FORGE": {"+": ("FORGE TITAN", 16)},
    "GLOAMWOOD": {"+": ("MOONLIT BEAST", 17)},
    "CATACOMBS": {"+": (5, 18), "?": ("BONE DRAKE", 30)},
    "THRONE OF ASH": {"+": ("HOLLOW KING", 5)},
    "NIGHT MARKET": {"+": (9, 27), "?": (4, 28), "^": ("MIMIC", 29)},
}
# chest contents in reading order: (kind, id, count). kinds: 0 item, 1 weapon, 2 charm, 3 spell, 4 embers, 5 mimic, 6 key
# items: 0 tonic 1 ether 2 revive 3 smoke 4 firebomb 5 binding ash 6 homeward bone 7 emberstone 8 elixir
CHESTS = {
    "ASHFALL": [(0, 0, 3)],
    "WHISPERING WOODS": [(1, 2, 1)],                       # bone axe
    "SUNKEN MARSH": [(1, 3, 1)],                           # bog spear
    "BONE CRAG": [(6, 0, 1), (0, 4, 3)],                  # the vault key
    "RUINED CHAPEL": [(1, 1, 1)],                          # warden sword
    "THE HOLLOW": [(0, 8, 2)],
    "SUNKEN CRYPT": [(2, 6, 1), (0, 2, 2)],                # grave candle, revives
    "CRYSTAL DEEPS": [(0, 7, 2), (4, 0, 300)],
    "BLIGHTED BASTION": [(0, 6, 2), (0, 7, 1)],
    "FROSTFELL": [(1, 5, 1), (3, 4, 1)],                   # frostbrand, FROST
    "DROWNED CATHEDRAL": [(0, 1, 4), (0, 7, 2), (0, 5, 3), (5, 0, 0), (0, 8, 1)],
    "ASHEN FORGE": [(3, 3, 1), (0, 7, 3)],                 # FLAME spell
    "GLOAMWOOD": [(1, 6, 1), (2, 7, 1)],                   # moon glaive, warden seal
    "CATACOMBS": [(1, 7, 1), (2, 1, 1), (0, 7, 2)],        # grave scythe, vigor stone
    "THRONE OF ASH": [],
    "NIGHT MARKET": [(2, 9, 1), (0, 7, 3)],                # paper lantern, emberstones (behind the market key)
}
# the lore a statue, a grave or a stone tells in each area
LORE = {
    "ASHFALL": "HERE THE WARDENS SWORE TO TEND THE FLAME, TO THE LAST.",
    "WHISPERING WOODS": "THE TREES REMEMBER EVERY BEAST THAT WENT HOLLOW.",
    "SUNKEN MARSH": "THE BOG TOOK THE VILLAGE OF MERE IN ONE NIGHT.",
    "BONE CRAG": "A BOUND BEAST'S BONES. ITS WARDEN'S LANTERN WENT OUT FIRST.",
    "RUINED CHAPEL": "THE BELL RINGS ONCE FOR EACH FALLEN WARDEN. IT RANG THRICE.",
    "THE HOLLOW": "THE WALLS ARE WARM. SOMETHING BENEATH THEM STILL BURNS.",
    "SUNKEN CRYPT": "HERE LIES ELSA, WARDEN. SHE SEALED THE KING ONCE.",
    "CRYSTAL DEEPS": "EACH CRYSTAL HUMS WITH A STOLEN FLAME.",
    "BLIGHTED BASTION": "THE EMBER ORDER HELD THIS WALL NINE WINTERS.",
    "FROSTFELL": "IN THE ICE, A LANTERN STILL BURNS FOR NO ONE.",
    "DROWNED CATHEDRAL": "SHE PRAYED FOR RAIN TO PUT OUT THE DARK. IT NEVER STOPPED.",
    "ASHEN FORGE": "THE FIRST LANTERN WAS MADE HERE. THE FIRE ATE ITS SMITHS.",
    "GLOAMWOOD": "MOONLIGHT POOLS HERE, THOUGH THERE IS NO MOON.",
    "CATACOMBS": "TEN THOUSAND BONES, ALL LISTENING.",
    "THRONE OF ASH": "THE THRONE IS STILL WARM.",
    "NIGHT MARKET": "A SIGN: NO REFUNDS. NO QUESTIONS. NO DAYLIGHT.",
}
# wild beasts per area: six species, lowest level (levels run min..min+3)
WILDS = {
    "ASHFALL": ([], 1),
    "WHISPERING WOODS": (["GLOOMWISP", "ROTBAT", "GRAVE GOBLIN", "BLIGHT RAT", "MIREFANG", "BRAMBLEHART"], 3),
    "SUNKEN MARSH": (["FROSTDRAKE", "WRAITHEEL", "BOG SLIME", "BLIGHT RAT", "MIREFANG", "BRIARBAT"], 6),
    "BONE CRAG": (["ASHHOUND", "CINDERKNIGHT", "BONEWALKER", "PYREWISP", "CINDRAKE", "CROWLING"], 6),
    "RUINED CHAPEL": (["SORROWMOTH", "BONEWALKER", "GOBLIN RAIDER", "MOSSHOUND", "CROWLING", "WRAITHWISP"], 9),
    "THE HOLLOW": (["HOLLOW KNIGHT", "VOIDMOTH", "BONE KNIGHT", "HELLHOUND", "CROW DEMON", "SENTINEL"], 21),
    "SUNKEN CRYPT": (["GRAVEWALKER", "BANSHEE", "BONE GUARD", "CRAWLER", "TWIN GHOUL", "GRAVECALLER"], 11),
    "CRYSTAL DEEPS": (["GARGOYLE", "EMBER GOLEM", "FROSTDRAKE", "PYREWISP", "WRAITHEEL", "BONE SPIDER"], 12),
    "BLIGHTED BASTION": (["HOLLOW KNIGHT", "CROWLING", "SENTINEL", "BLIGHT RAT", "BONE KNIGHT", "GOBLIN RAIDER"], 13),
    "FROSTFELL": (["SNOW STALKER", "RIMEWISP", "ICE MOTH", "FROST HOUND", "FROSTDRAKE", "STONEWING"], 16),
    "DROWNED CATHEDRAL": (["DROWNED ACOLYTE", "WRAITHEEL", "CHOIR WISP", "BANSHEE", "BOG OOZE", "SENTINEL"], 15),
    "ASHEN FORGE": (["EMBER IMP", "SALAMANDER", "EMBER GOLEM", "CINDERKNIGHT", "HELLHOUND", "MAGMA SLUG"], 20),
    "GLOAMWOOD": (["GLOAM LURKER", "VOIDMOTH", "SHADE HOUND", "THORNSTAG", "WRAITHWISP", "MOSSHOUND"], 16),
    "CATACOMBS": (["BONE SPIDER", "BONE WARDEN", "PLAGUE GHOUL", "CRAWLER", "GRAVECALLER", "TWIN GHOUL"], 14),
    "THRONE OF ASH": ([], 1),
    "NIGHT MARKET": ([], 1),
}
# gates (X) that a key opens, per area
GATE_KEY = {"CATACOMBS": 0, "NIGHT MARKET": 1}


def check_and_build():
    from collections import deque
    info = {}
    for name, base, rows in AREAS:
        w, h = len(rows[0]), len(rows)
        assert w <= 32 and h <= 24, name
        for i, r in enumerate(rows):
            assert len(r) == w, (name, i, len(r), r)
            for ch in r: assert ch in KEY or ch in LINKS or ch in "*" + PEOPLE_MARK, (name, ch)
        info[name] = (w, h)
    # exits: link marker -> tiles per area
    ex = {}
    for name, base, rows in AREAS:
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch in LINKS: ex.setdefault(ch, []).append((name, x, y))
    warps = []
    for ch, tiles in ex.items():
        areas = sorted(set(t[0] for t in tiles), key=lambda n: A[n])
        assert len(areas) == 2, (ch, areas)
        a, b = areas
        ta = [(x, y) for n, x, y in tiles if n == a]
        tb = [(x, y) for n, x, y in tiles if n == b]
        assert len(ta) == len(tb), (ch, ta, tb)
        for (p, q) in ((ta, tb), (tb, ta)):
            src, dst = (a, b) if p is ta else (b, a)
            for (sx, sy), (dx, dy) in zip(p, q):
                ix, iy = inward(dst, dx, dy)
                warps.append((A[src], sx, sy, A[dst], ix, iy))
    # stairs (y) both ways
    for a, b in STAIRS:
        ya = find(a, "y"); yb = find(b, "y")
        assert ya and yb, (a, b)
        warps.append((A[a], ya[0], ya[1], A[b]) + inward(b, *yb, stairs=True))
        warps.append((A[b], yb[0], yb[1], A[a]) + inward(a, *ya, stairs=True))
    # shrines, people, chests
    shr, npc, chests = [], [], []
    for name, base, rows in AREAS:
        s = find(name, "S"); assert s, name
        shr += [s[0], s[1]]
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch in PEOPLE_MARK:
                    spr, sc = PEOPLE[name][ch]
                    if isinstance(spr, str): spr = SPC(spr)
                    npc.append((A[name], x, y, spr, sc))
        k = 0
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch == "*":
                    kind, i, n = CHESTS[name][k]; k += 1
                    chests.append((A[name], x, y, kind, i, n))
        assert k == len(CHESTS[name]), (name, k, len(CHESTS[name]))
    # reachability: from every arrival tile, every exit, the shrine, every person and every chest
    for name, base, rows in AREAS:
        g = grid(name)
        w, h = info[name]
        arr = [(wp[4], wp[5]) for wp in warps if wp[3] == A[name]]
        start = arr[0] if arr else below(name, find(name, "S"))
        seen = flood(g, start)
        for wp in warps:
            if wp[0] == A[name]: assert (wp[1], wp[2]) in seen, ("exit", name, wp)
        for a in arr: assert a in seen, ("arrival", name, a)
        targets = [find(name, "S")] + [(n[1], n[2]) for n in npc if n[0] == A[name]] + [(c[1], c[2]) for c in chests if c[0] == A[name]]
        for (x, y) in targets:
            assert any((x + dx, y + dy) in seen for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))), ("unreachable", name, x, y)
        assert below(name, find(name, "S")) in seen, ("shrine wake tile", name)
    return info, warps, shr, npc, chests


def grid(name):
    base, rows = [(b, r) for n, b, r in AREAS if n == name][0]
    out = []
    for r in rows:
        out.append([base if ch in LINKS or ch == "*" or ch in PEOPLE_MARK else ch for ch in r])
    # people and chests block the way
    # (a boss can be beaten, so the checks let you past it)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch == "*" or (ch in PEOPLE_MARK and not isinstance(PEOPLE[name][ch][0], str)): out[y][x] = "o"
    return out


def flood(g, start):
    from collections import deque
    h, w = len(g), len(g[0])
    seen = {start}; q = deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = x + dx, y + dy
            if 0 <= a < w and 0 <= b < h and (a, b) not in seen and (g[b][a] not in SOLID or g[b][a] == "X"):   # keys open gates
                seen.add((a, b)); q.append((a, b))
    return seen


def find(name, ch):
    rows = [r for n, b, r in AREAS if n == name][0]
    for y, r in enumerate(rows):
        x = r.find(ch)
        if x >= 0: return (x, y)
    return None


def below(name, p):
    g = grid(name); x, y = p
    for dx, dy in ((0, 1), (1, 0), (-1, 0), (0, -1)):
        if g[y + dy][x + dx] not in SOLID: return (x + dx, y + dy)
    raise AssertionError(("no tile by the shrine", name))


def inward(name, x, y, stairs=False):
    """the tile you arrive on: next to the exit, away from the map's edge (or off the stairs)"""
    g = grid(name)
    h, w = len(g), len(g[0])
    rows = [r for n, b, r in AREAS if n == name][0]
    cand = []
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        a, b = x + dx, y + dy
        if 0 <= a < w and 0 <= b < h and g[b][a] not in SOLID and rows[b][a] not in LINKS and rows[b][a] != "y":
            edge = min(a, b, w - 1 - a, h - 1 - b)
            cand.append((-edge, (a, b)))
    assert cand, ("no way in", name, x, y)
    cand.sort()
    return cand[0][1]


if __name__ == "__main__":
    info, warps, shr, npc, chests = check_and_build()
    out = "    // ---- maps generated by art/hb_maps.py (run-length coded, one byte per tile) ----\n"
    out += "    const MAPS: Buffer[] = [\n"
    for name, base, rows in AREAS:
        raw = [KEY.index(t) for r in grid(name) for t in r]
        # chests were blocked as rocks for the checks: put the chest tile back
        g2 = []
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch == "*": g2.append(KEY.index("h"))
                elif ch in LINKS or ch in PEOPLE_MARK: g2.append(KEY.index(base))
                else: g2.append(KEY.index(ch))
        raw = g2
        b, i = [], 0
        while i < len(raw):
            j = i
            while j < len(raw) and raw[j] == raw[i] and j - i < 255: j += 1
            b += [j - i, raw[i]]; i = j
        out += "        hex`" + bytes(b).hex() + "`,\n"
    out += "    ]\n"
    out += "    // per area: width, height\n    const MSIZE = hex`" + bytes(sum((list(info[n]) for n in NAMES), [])).hex() + "`\n"
    out += "    // warps: area, x, y, to area, to x, to y\n    const WARP = hex`" + bytes(sum((list(w) for w in warps), [])).hex() + "`\n"
    out += "    // the shrine in each area (x, y)\n    const SHR = hex`" + bytes(shr).hex() + "`\n"
    out += "    // what locks each area: 0 none, 1 Vesper first, 2 the four Lord Embers\n"
    out += "    const ALOCK = hex`" + bytes([LOCK.get(n, 0) for n in NAMES]).hex() + "`\n"
    out += "    // people: area, x, y, sprite (100 + species: a beast), script\n    const NPC = hex`" + bytes(sum((list(n) for n in npc), [])).hex() + "`\n"
    out += "    const N_NPC = %d\n" % len(npc)
    out += "    // chests: area, x, y, kind, id, count (embers / 10)\n    const CHEST = hex`" + bytes(sum(([c[0], c[1], c[2], c[3], c[4], c[5] // 10 if c[3] == 4 else c[5]] for c in chests), [])).hex() + "`\n"
    out += "    const N_CHEST = %d\n" % len(chests)
    out += "    // per area: the key that opens its gates (255: none)\n    const GKEY = hex`" + bytes([GATE_KEY.get(n, 255) for n in NAMES]).hex() + "`\n"
    out += "    // per tile: solid, wild grass\n    const TSOLID = hex`" + bytes([1 if k in SOLID else 0 for k in KEY]).hex() + "`\n"
    out += "    const TWILD = hex`" + bytes([1 if k in WILDT else 0 for k in KEY]).hex() + "`\n"
    out += "    const MNAME = [" + ", ".join('"%s"' % n for n in NAMES) + "]\n"
    out += "    const LORE = [\n" + ",\n".join('        "%s"' % LORE[n] for n in NAMES) + "]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hb_maps.ts'), 'w').write(out)
    # the wild tables go to the data script
    print("ok", len(AREAS), "areas,", len(warps), "warps,", len(npc), "people,", len(chests), "chests")

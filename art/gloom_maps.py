import os
# tile chars -> ids (order matches TILE in gloom_art.py)
KEY = "gT.t~WRomrabfGPvcSC"
SOLID = set("t~WRoGPSC")
W, H = 20, 15
MAPS = {
"ASHFALL": [
"tttttttttttttttttttt",
"tggggggggggggggggggt",
"tgRRRRggggggRRRRgggt",
"tgWWWWgggoggWWWWgggt",
"tgggg.ggggggg.ggggot",
"tgggg.........gggggt",
"tgo.g.ggSggg.gg.oggt",
"tg..............g...",
"tgggg.ggggggg.......",
"tgRRRRggggggggg.gggt",
"tgWWWWgggoggggg.gggt",
"tggg.gggggggggg.gggt",
"tgoo.ooggg~~~gg.gggt",
"tggggggggg~~~ggggggt",
"tttttttttttttttttttt"],
"WHISPERING WOODS": [
"tttttttttttttttttttt",
"tTTTTttTTTTtttTTTtTt",
"tTTTTTTT..TTTTT.....",
"ttTTTt...TTTTtT.....",
"tTTTTt.TTTTTTTTt.ttt",
"tttt...TTttTTTT..TTt",
"tTTS.TTTTttT...o.TTt",
"......TTTTTT..TT.TTt",
"......TTTttTT.....Tt",
"tTTTttTTTTTTTTTt..Tt",
"tTTTTTTttTTTTTTT.TTt",
"tttTTTTTTTTTTTTT....",
"tTTTTttTTTTTttTT....",
"tTTTTTTTTTTTTTTTTTTt",
"tttttttttttttttttttt"],
"SUNKEN MARSH": [
"~~~~~~~~~~~~~~~~~~~~",
"~mmmrrrmm~~~mmrrrm~~",
"~mRRRmmrrm~~mrrrrmm~",
"~mWWWmmmrrmmmmrrmm~~",
"~mmmmm~~mmm~~mmmmrr~",
"~rrmm~~~~mm~~rrmmmm~",
"~rrrm~~~rrmmmmrrrm~~",
"~~mmmmmrrrr~~~mmmmmm",
"~~mrrrmmm~~~~~mrrmmm",
"~~mrrr~~mmmmmmmmmm~~",
"~~mSm~~~mrrrmm~~mm~~",
"mmmmm~~mmrrrr~~mmm~~",
"mmrrrmmmm~~~~~~~~~~~",
"~~~~~~~~~~~~~~~~~~~~",
"~~~~~~~~~~~~~~~~~~~~"],
"BONE CRAG": [
"CCCCCCCCCCCCCCCCCCCC",
"CaSaaCCbbbbaaaCCaaaC",
"aaaaaabbbbbaaaaaoaaC",
"aaaooaabbaaaRRRaaaaC",
"CaaaaaaaaaaaWWWaabbC",
"CCabbbaaooaaaaaabbbC",
"CaabbbaaaaCCaaaaabbC",
"CaaabaaaCCCCaabbbaaC",
"CoaaaaaaaCCaabbbaaaC",
"Caabbbbaaaaaaaaaooaa",
"CaabbbbaaaaabbaaaaaC",
"CCaaaaaaooaabbbaaaCC",
"CCCaaaaaaaaaaaaaaCCC",
"CCCCCCCaaaaaaCCCCCCC",
"CCCCCCCCCaaCCCCCCCCC"],
"RUINED CHAPEL": [
"CCCCCCCCCffCCCCCCCCC",
"CgGgGgGgffffgGgGgggC",
"CggTTgggffffgggggTTC",
"CgGTTGggffffgggTTTTC",
"CgggggPfffffffPgTTTC",
"CTTgggfffSffffffgggC",
"CTTTggfofffffoffgggC",
"ffffffffffffffffff.f",
"fffffffffffffffffffC",
"CTTgggPfffffffPgGgGC",
"CTTTgggffffffffgggTC",
"CgGgGggGgGgGggggTTTC",
"CgggggTTTggggTTTTggC",
"CgGfGgTTTgGgGgTTTTgC",
"CCCfCCCCCCCCCCCCCCCC"],
"THE HOLLOW": [
"CCCCCCCCCCCCCCCCCCCC",
"CvvvccvvvPvvvccvvvvC",
"CvcccvvvvvvvvcccvvvC",
"CvvvPvvvcccvvvPvvvvC",
"CCvvvvvvcccvvvvvvvCC",
"CCCvvPvvvvvvPvvvvvCC",
"CvSvvvvvvvvvvvvvvvvC",
"vvvvccvvPvvvvvvvvvvC",
"vvvcccvvvvvvPvvvvvvC",
"CvvvvvvvvvvvvvvvvvvC",
"CCvvvPvvvcccvvPvvvCC",
"CvvvvvvvcccccvvvvvvC",
"CvcccvvvvvvvvvvcccvC",
"CvvvvvPvvvvvvPvvvvvC",
"CCCCCCCCCCCCCCCCCCCC"],
"SUNKEN CRYPT": [
"CCCfCCCCCCCCCCCCCCCC",
"CffffPffffffPffffffC",
"CfSffbbbffGffbbbfffC",
"CfffbbbbffGffbbbbffC",
"CPffffffPCCCPffffffC",
"CCCffCCCffffCCCbbfCC",
"CbbbffffbbfffffbbbfC",
"CbbbffPffbbfPfffffbC",
"CffffffCCCCCCffbbffC",
"CfGGfffCvvvvCffbbbfC",
"CfffbbfCvvvvCffffffC",
"CbbbbffffffffffPffPC",
"CPffffbbbbffffffbbfC",
"CffffffffffffGfffffC",
"CCCCCCCCCCCCCCCCCCCC"],
"CRYSTAL DEEPS": [
"CCCCCCCCCCCCCCCCCCCC",
"CaaaccaaaCCaaacccaaC",
"CaccccaaaCCaaccccoaC",
"CaacccaoaaaaaacccaaC",
"CCaaaaaaaCCaaaaaaaCC",
"C~~~aaaacccaaaaa~~~C",
"C~~~aacccccccaaa~~~C",
"CaaaaaaccPccaaaaaaaC",
"CaSaaaaaaaaaaaocccaC",
"aaaaaccaaaaaaaaccaaC",
"CaacccaaoaaPaaaaaaaC",
"CaaccaaaaaaaaaccaaaC",
"CCaaaaccccaaaaaaaaCC",
"CCCaaaacccaaaaaaaCCC",
"CCCCCCCCCCCCCCCCCCCC"],
}
ORDER = list(MAPS.keys())
# warps: (map, x, y) -> (map, x, y); every edge exit and the two new passages
WARPS = [(0, 19, 7, 1, 1, 7), (0, 19, 8, 1, 1, 8), (1, 0, 7, 0, 18, 7), (1, 0, 8, 0, 18, 8),
         (1, 19, 2, 3, 1, 2), (1, 19, 3, 3, 1, 3), (1, 19, 11, 2, 1, 11), (1, 19, 12, 2, 1, 12),
         (2, 0, 11, 1, 18, 11), (2, 0, 12, 1, 18, 12), (2, 19, 7, 4, 1, 7), (2, 19, 8, 4, 1, 8),
         (3, 0, 2, 1, 18, 2), (3, 0, 3, 1, 18, 3), (3, 9, 14, 4, 9, 1), (3, 10, 14, 4, 10, 1),
         (4, 0, 7, 2, 18, 7), (4, 0, 8, 2, 18, 8), (4, 9, 0, 3, 9, 13), (4, 10, 0, 3, 10, 13),
         (4, 19, 7, 5, 1, 7), (5, 0, 7, 4, 17, 7), (5, 0, 8, 4, 17, 7),
         (4, 3, 14, 6, 3, 1), (6, 3, 0, 4, 3, 13), (3, 19, 9, 7, 1, 9), (7, 0, 9, 3, 18, 9)]
# objectives: (map, x, y) of the person or boss to reach
GOALS = [(0, 9, 5), (4, 18, 7), (6, 13, 12), (7, 16, 10), (5, 16, 7)]
SHRINES = [(8, 6), (3, 6), (3, 10), (2, 1), (9, 5), (2, 6), (2, 2), (2, 8)]


def check():
    for n, rows in MAPS.items():
        assert len(rows) == H, (n, len(rows))
        for i, r in enumerate(rows):
            assert len(r) == W, (n, i, len(r), r)
            for ch in r: assert ch in KEY, (n, ch)


def reach(name, start):
    rows = MAPS[name]
    seen = {start}; st = [start]
    while st:
        x, y = st.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = x + dx, y + dy
            if 0 <= a < W and 0 <= b < H and (a, b) not in seen and rows[b][a] not in SOLID:
                seen.add((a, b)); st.append((a, b))
    return seen


if __name__ == '__main__':
    check()
    # every exit, shrine-side tile and boss-side tile must be reachable from where you arrive
    tests = {"ASHFALL": [(5, 5), (19, 7), (19, 8), (8, 5)],
             "WHISPERING WOODS": [(1, 7), (3, 7), (16, 7), (19, 2), (19, 3), (19, 11), (19, 12)],
             "SUNKEN MARSH": [(1, 11), (3, 11), (19, 7), (19, 8), (4, 4)],
             "BONE CRAG": [(1, 2), (2, 2), (9, 14), (10, 14), (14, 5), (19, 9)],
             "RUINED CHAPEL": [(1, 7), (9, 1), (10, 1), (18, 7), (19, 7), (10, 6), (3, 13), (3, 14)],
             "THE HOLLOW": [(1, 7), (2, 7), (4, 11), (16, 7)],
             "SUNKEN CRYPT": [(3, 1), (3, 0), (2, 3), (13, 11), (12, 12)],
             "CRYSTAL DEEPS": [(1, 9), (0, 9), (2, 9), (16, 9), (15, 10)]}
    for n, pts in tests.items():
        r = reach(n, pts[0])
        for p in pts: assert p in r, (n, p)
    out = "    // ---- maps generated by art/gloom_maps.py (20 x 15 tiles each, run-length coded) ----\n"
    out += "    const MAPS: Buffer[] = [\n"
    for n in ORDER:
        raw = [KEY.index(ch) for r in MAPS[n] for ch in r]
        b = []
        i = 0
        while i < len(raw):
            j = i
            while j < len(raw) and raw[j] == raw[i] and j - i < 255: j += 1
            b += [j - i, raw[i]]; i = j
        out += "        hex`" + bytes(b).hex() + "`,\n"
    out += "    ]\n"
    # warps, shrines, and for each objective the tile to head for from every area (the compass)
    out += "    // warps: map, x, y, to map, to x, to y\n    const WARP = hex`" + bytes(sum((list(w) for w in WARPS), [])).hex() + "`\n"
    out += "    // the shrine in each area (x, y): you wake on the tile below it\n    const SHR = hex`" + bytes(sum((list(p) for p in SHRINES), [])).hex() + "`\n"
    route = []
    for (gm, gx, gy) in GOALS:
        for m in range(len(ORDER)):
            if m == gm: route += [gx, gy]; continue
            first = {m: None}; q = [m]                  # breadth-first over areas, keeping the first warp taken
            while q:
                c = q.pop(0)
                for w in WARPS:
                    if w[0] == c and w[3] not in first:
                        first[w[3]] = first[c] or w; q.append(w[3])
            w = first.get(gm)
            route += [w[1], w[2]] if w else [255, 255]
    out += "    // objectives (map, x, y), and per objective the tile to head for from each area\n"
    out += "    const GOAL = hex`" + bytes(sum((list(g) for g in GOALS), [])).hex() + "`\n"
    out += "    const ROUTE = hex`" + bytes(route).hex() + "`\n"
    out += "    const MNAME = [" + ", ".join('"%s"' % n for n in ORDER) + "]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gloom_maps.ts'), 'w').write(out)
    print("ok", len(ORDER), "maps")

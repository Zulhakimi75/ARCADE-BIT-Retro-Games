"""Gloombound's game data: species, evolutions, moves and wild tables.
python3 art/gloom_data.py   writes art/gloom_data.ts (pasted into src/07_gloom.ts)

Elements: EMBER > WILD > MIRE > EMBER, DUSK hurts DUSK, '-' is neutral.
Sprite bases: MON 0-8, KING 9, BUNDLE 10-19, REFS 20-25 (phoenix, phoenix 2, wolf, wolf 2, dragon, dragon 2),
UNDEAD 26-34 (lich, banshee, twin ghoul, gargoyle, gravewalker, gravecaller, bone guard, colossus, crawler).
Scale codes: 0 x1, 1 x1.25 (evolved), 2 x2 (small bundle creature), 3 x1.5 (big boss), 4 x2.5 (evolved bundle)."""
import os

EL = ["EMBER", "MIRE", "WILD", "DUSK", "-"]
E, M, W, D, N = range(5)

# effects: 0 hit, 1 drain half, 2 lower foe attack, 3 raise own defence, 4 may burn, 5 may bind,
#          6 heal self, 7 strikes first, 8 lower foe defence, 9 raise own attack
MOVES = [  # name, element, power, effect, accuracy
    ("SCRATCH", N, 35, 0, 100), ("BITE", N, 45, 0, 95), ("EMBER BITE", E, 50, 4, 95), ("FLAME COIL", E, 70, 4, 85),
    ("TIDE FANG", M, 50, 0, 95), ("DROWN", M, 70, 5, 85), ("THORN WHIP", W, 50, 5, 95), ("ROOT DRAIN", W, 45, 1, 100),
    ("SHADE", D, 55, 0, 95), ("HEX", D, 20, 2, 100), ("SOUL SIP", D, 45, 1, 100), ("MUD SLAM", M, 60, 8, 90),
    ("HARDEN", N, 0, 3, 100), ("CLEAVE", N, 70, 0, 90), ("SCREECH", N, 0, 2, 100), ("CRUSH", N, 65, 0, 90),
    ("PECK", N, 40, 7, 100), ("FLAME WING", E, 65, 4, 95), ("SOLAR FLARE", E, 95, 4, 80), ("BUBBLE", M, 40, 8, 100),
    ("TIDAL CRASH", M, 95, 5, 80), ("SILVER BITE", W, 45, 7, 100), ("MOON FANG", W, 65, 5, 95), ("LUNAR HOWL", D, 90, 2, 85),
    ("WAR CRY", N, 0, 9, 100), ("BONE RATTLE", D, 60, 5, 90), ("SLIME SURGE", M, 55, 6, 95), ("DARK BOLT", D, 80, 0, 90),
    ("REND", N, 80, 8, 85), ("LICK WOUNDS", N, 0, 6, 100),
]
MI = {m[0]: i for i, m in enumerate(MOVES)}

# name, element, hp, atk, def, spd, moves(3), base sprite, recolours [(a,b),(c,d)], scale, boss, evolves to, at level
SPECIES = [
    ("CINDRAKE", E, 40, 13, 9, 11, ("EMBER BITE", "SCRATCH", "FLAME COIL"), 0, [], 0, 0, "CINDRAGON", 14),
    ("MIREFANG", M, 44, 11, 11, 10, ("TIDE FANG", "SCRATCH", "DROWN"), 1, [], 0, 0, "MIREJAW", 14),
    ("BRAMBLEHART", W, 46, 10, 12, 9, ("THORN WHIP", "SCRATCH", "ROOT DRAIN"), 2, [], 0, 0, "THORNSTAG", 14),
    ("GLOOMWISP", D, 32, 12, 8, 13, ("SHADE", "HEX", "SOUL SIP"), 3, [], 0, 0, "WRAITHWISP", 13),
    ("ROTBAT", D, 34, 11, 8, 14, ("BITE", "SCREECH", "SOUL SIP"), 4, [], 0, 0, "BRIARBAT", 12),
    ("BRIARBAT", W, 42, 13, 10, 12, ("THORN WHIP", "BITE", "ROOT DRAIN"), 4, [(11, 9), (13, 8)], 1, 0, None, 0),
    ("FROSTDRAKE", M, 50, 10, 12, 6, ("TIDE FANG", "MUD SLAM", "HARDEN"), 0, [(4, 6), (3, 7)], 0, 0, None, 0),
    ("WRAITHEEL", M, 36, 13, 9, 13, ("DROWN", "SHADE", "BITE"), 5, [], 0, 0, None, 0),
    ("ASHHOUND", E, 38, 14, 8, 12, ("EMBER BITE", "BITE", "FLAME COIL"), 6, [], 0, 0, "HELLHOUND", 14),
    ("CINDERKNIGHT", E, 52, 13, 14, 5, ("CRUSH", "EMBER BITE", "HARDEN"), 7, [(13, 3), (10, 4)], 0, 0, None, 0),
    ("HOLLOW KNIGHT", D, 48, 15, 14, 8, ("CLEAVE", "SHADE", "HARDEN"), 7, [], 0, 0, None, 0),
    ("SORROWMOTH", D, 36, 12, 9, 14, ("HEX", "SHADE", "SOUL SIP"), 8, [], 0, 0, "VOIDMOTH", 15),
    ("HOLLOW KING", D, 60, 17, 15, 10, ("SHADE", "CLEAVE", "DARK BOLT"), 9, [], 0, 1, None, 0),
    ("GRAVE GOBLIN", W, 34, 12, 8, 13, ("BITE", "THORN WHIP", "SCREECH"), 10, [], 2, 0, "GOBLIN RAIDER", 12),
    ("BONEWALKER", D, 40, 13, 11, 9, ("SCRATCH", "SHADE", "BONE RATTLE"), 11, [], 2, 0, "BONE KNIGHT", 14),
    ("BOG SLIME", M, 46, 10, 10, 6, ("TIDE FANG", "MUD SLAM", "SLIME SURGE"), 12, [], 2, 0, "BOG OOZE", 12),
    ("BOG MOTHER", M, 62, 14, 13, 7, ("DROWN", "MUD SLAM", "SLIME SURGE"), 13, [], 2, 1, None, 0),
    ("BONE TYRANT", D, 62, 16, 12, 11, ("SHADE", "CRUSH", "BONE RATTLE"), 14, [], 2, 1, None, 0),
    ("PYREWISP", E, 34, 13, 8, 14, ("EMBER BITE", "HEX", "FLAME COIL"), 3, [(10, 4), (11, 3)], 0, 0, None, 0),
    ("MOSSHOUND", W, 40, 13, 9, 12, ("THORN WHIP", "BITE", "ROOT DRAIN"), 6, [(12, 8), (4, 6)], 0, 0, None, 0),
    ("VOIDMOTH", D, 44, 15, 10, 15, ("SHADE", "HEX", "LUNAR HOWL"), 8, [(12, 11), (13, 15)], 1, 0, None, 0),
    ("CINDRAGON", E, 52, 16, 11, 12, ("FLAME COIL", "REND", "EMBER BITE"), 0, [(4, 2), (5, 4)], 1, 0, None, 0),
    ("MIREJAW", M, 56, 14, 13, 11, ("DROWN", "REND", "TIDE FANG"), 1, [(6, 7), (7, 11)], 1, 0, None, 0),
    ("THORNSTAG", W, 58, 13, 15, 10, ("THORN WHIP", "REND", "ROOT DRAIN"), 2, [(14, 3), (8, 9)], 1, 0, None, 0),
    ("WRAITHWISP", D, 42, 15, 9, 14, ("SHADE", "LUNAR HOWL", "SOUL SIP"), 3, [(10, 11), (5, 2)], 1, 0, None, 0),
    ("HELLHOUND", E, 50, 17, 10, 13, ("FLAME COIL", "REND", "EMBER BITE"), 6, [(14, 3), (4, 2)], 1, 0, None, 0),
    ("GOBLIN RAIDER", W, 44, 15, 10, 14, ("THORN WHIP", "REND", "WAR CRY"), 15, [], 2, 0, None, 0),
    ("BONE KNIGHT", D, 52, 16, 14, 9, ("BONE RATTLE", "CLEAVE", "HARDEN"), 16, [], 2, 0, None, 0),
    ("BOG OOZE", M, 60, 12, 13, 7, ("DROWN", "MUD SLAM", "SLIME SURGE"), 17, [], 2, 0, None, 0),
    ("GOBLIN KING", W, 64, 16, 13, 12, ("REND", "WAR CRY", "THORN WHIP"), 18, [], 3, 1, None, 0),
    ("DUNGEON LORD", D, 70, 18, 14, 11, ("DARK BOLT", "HEX", "CLEAVE"), 19, [], 3, 1, None, 0),
    ("EMBERLING", E, 42, 13, 10, 12, ("PECK", "EMBER BITE", "FLAME WING"), 20, [], 0, 0, "FLAREWING", 10),
    ("FLAREWING", E, 52, 16, 11, 14, ("PECK", "FLAME WING", "WAR CRY"), 21, [], 0, 0, "SOLPHOENIX", 18),
    ("SOLPHOENIX", E, 62, 19, 13, 15, ("FLAME WING", "SOLAR FLARE", "WAR CRY"), 21, [(2, 5), (4, 1)], 1, 0, None, 0),
    ("TIDELING", M, 46, 12, 12, 10, ("BITE", "BUBBLE", "TIDE FANG"), 24, [], 0, 0, "TIDEDRAKE", 10),
    ("TIDEDRAKE", M, 58, 14, 14, 11, ("TIDE FANG", "BUBBLE", "DROWN"), 25, [], 0, 0, "LEVIATHAN", 18),
    ("LEVIATHAN", M, 70, 17, 16, 12, ("TIDE FANG", "DROWN", "TIDAL CRASH"), 25, [(4, 6), (5, 1)], 1, 0, None, 0),
    ("SILVERPUP", W, 40, 13, 9, 14, ("SCRATCH", "SILVER BITE", "LICK WOUNDS"), 22, [], 0, 0, "SILVERFANG", 10),
    ("SILVERFANG", W, 50, 15, 11, 16, ("SILVER BITE", "MOON FANG", "LICK WOUNDS"), 23, [], 0, 0, "MOONFANG", 18),
    ("MOONFANG", W, 60, 18, 12, 18, ("MOON FANG", "LUNAR HOWL", "SILVER BITE"), 23, [(12, 1), (11, 10)], 1, 0, None, 0),
    # the crypt and the deeps (UNDEAD sprites 26-34: lich, banshee, twin ghoul, gargoyle, gravewalker,
    # gravecaller, bone guard, colossus, crawler)
    ("GRAVEWALKER", D, 44, 13, 10, 8, ("SCRATCH", "SOUL SIP", "BITE"), 30, [], 2, 0, "PLAGUE GHOUL", 14),
    ("PLAGUE GHOUL", D, 56, 16, 12, 9, ("REND", "SOUL SIP", "HEX"), 30, [(12, 8), (4, 3)], 4, 0, None, 0),
    ("BANSHEE", D, 36, 14, 8, 15, ("HEX", "SHADE", "SCREECH"), 27, [], 2, 0, "WAILING QUEEN", 15),
    ("WAILING QUEEN", D, 46, 17, 10, 16, ("LUNAR HOWL", "HEX", "SOUL SIP"), 27, [(6, 10), (9, 11)], 4, 0, None, 0),
    ("GARGOYLE", W, 46, 13, 14, 10, ("CRUSH", "BITE", "HARDEN"), 29, [], 2, 0, "STONEWING", 14),
    ("STONEWING", W, 58, 15, 17, 11, ("CRUSH", "REND", "HARDEN"), 29, [(1, 12), (12, 13)], 4, 0, None, 0),
    ("TWIN GHOUL", D, 54, 15, 11, 8, ("REND", "BITE", "SOUL SIP"), 28, [], 2, 0, None, 0),
    ("BONE GUARD", D, 44, 12, 15, 8, ("CLEAVE", "HARDEN", "BONE RATTLE"), 32, [], 2, 0, "BONE WARDEN", 14),
    ("BONE WARDEN", D, 56, 15, 18, 9, ("CLEAVE", "BONE RATTLE", "HARDEN"), 32, [(4, 2), (12, 1)], 4, 0, None, 0),
    ("CRAWLER", D, 30, 12, 8, 15, ("BITE", "BONE RATTLE", "SCREECH"), 34, [], 2, 0, None, 0),
    ("GRAVECALLER", D, 50, 17, 11, 12, ("DARK BOLT", "HEX", "SOUL SIP"), 31, [], 2, 0, None, 0),
    ("EMBER GOLEM", E, 60, 14, 17, 6, ("CRUSH", "FLAME COIL", "HARDEN"), 33, [(6, 5), (7, 4)], 2, 0, None, 0),
    ("PALE LICH", D, 72, 18, 15, 11, ("DARK BOLT", "HEX", "SOUL SIP"), 26, [], 2, 1, None, 0),
    ("COLOSSUS", M, 80, 16, 19, 7, ("CRUSH", "DROWN", "HARDEN"), 33, [], 4, 1, None, 0),
]
SI = {s[0]: i for i, s in enumerate(SPECIES)}
STARTERS = ["EMBERLING", "TIDELING", "SILVERPUP"]
# each area: six wild species and the lowest level met there (levels run min..min+3)
WILD = [([], 1),
        (["GLOOMWISP", "ROTBAT", "GRAVE GOBLIN", "CINDRAKE", "MIREFANG", "BRAMBLEHART"], 3),
        (["FROSTDRAKE", "WRAITHEEL", "BOG SLIME", "GLOOMWISP", "MIREFANG", "BRIARBAT"], 6),
        (["ASHHOUND", "CINDERKNIGHT", "BONEWALKER", "PYREWISP", "CINDRAKE", "GRAVE GOBLIN"], 6),
        (["SORROWMOTH", "BONEWALKER", "GOBLIN RAIDER", "MOSSHOUND", "BOG OOZE", "WRAITHWISP"], 9),
        (["HOLLOW KNIGHT", "VOIDMOTH", "BONE KNIGHT", "HELLHOUND", "MIREJAW", "THORNSTAG"], 13),
        (["GRAVEWALKER", "BANSHEE", "BONE GUARD", "CRAWLER", "TWIN GHOUL", "GRAVECALLER"], 10),
        (["GARGOYLE", "EMBER GOLEM", "FROSTDRAKE", "PYREWISP", "WRAITHEEL", "ASHHOUND"], 10)]


def tsarr(xs):
    out, line = [], "        "
    for x in xs:
        w = '"%s", ' % x
        if len(line) + len(w) > 118: out.append(line.rstrip()); line = "        "
        line += w
    out.append(line.rstrip().rstrip(','))
    return "[\n" + "\n".join(out) + "]"


if __name__ == "__main__":
    for s in SPECIES:
        assert len(s[0]) <= 13, s[0]
        for m in s[6]: assert m in MI, (s[0], m)
        assert s[11] is None or s[11] in SI, s
    sp, src, evo = bytearray(), bytearray(), bytearray()
    for s in SPECIES:
        sp += bytes([s[1], s[2], s[3], s[4], s[5]] + [MI[m] for m in s[6]])
        rc = s[8] + [(0, 0)] * (2 - len(s[8]))
        src += bytes([s[7], rc[0][0], rc[0][1], rc[1][0], rc[1][1], s[9], s[10]])
        evo += bytes([SI[s[11]] if s[11] else 255, s[12]])
    mv = bytearray()
    for m in MOVES: mv += bytes([m[1], m[2], m[3], m[4]])
    wl = bytearray()
    for (names, lo) in WILD:
        ids = [SI[n] for n in names] or [0] * 6
        wl += bytes(ids + [lo])
    n_tame = sum(1 for s in SPECIES if not s[10])
    out = "    // ---- game data generated by art/gloom_data.py ----\n"
    out += "    const SP_NAME = " + tsarr([s[0] for s in SPECIES]) + "\n"
    out += "    const N_SP = %d\n    const N_TAME = %d\n" % (len(SPECIES), n_tame)
    out += "    const EL_NAME = " + tsarr(EL) + "\n"
    out += "    // per species: element, hp, atk, def, spd, moves x3\n    const SP = hex`%s`\n" % sp.hex()
    out += "    // per species: base sprite, two colour swaps, scale code, boss\n    const SRC = hex`%s`\n" % src.hex()
    out += "    // per species: evolves into (255 = none), at level\n    const EVO = hex`%s`\n" % evo.hex()
    out += "    const MV_NAME = " + tsarr([m[0] for m in MOVES]) + "\n"
    out += "    // per move: element, power, effect, accuracy\n    const MV = hex`%s`\n" % mv.hex()
    out += "    // per area: six wild species, lowest level\n    const WILDS = hex`%s`\n" % wl.hex()
    out += "    const STARTERS = [%s]\n" % ", ".join(str(SI[n]) for n in STARTERS)
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gloom_data.ts'), 'w').write(out)
    print(len(SPECIES), "species,", n_tame, "tameable,", len(MOVES), "moves")

"""Hallowed Bound: game data (species, moves, Wren's gear, shops, wild tables).
python3 art/hb_data.py   writes art/hb_data.ts

Builds on art/gloom_data.py's 54 species and 30 moves and adds the new ones.
Sprite bases: gloom's 0-34, then hb_art's 35-50: crow, sentinel, stalker, acolyte, imp, salamander,
lurker, mimic, spider, rat, calder, ashen knight, wyrm, saint, titan, moonlit beast; then hb_assets' 51-55:
bone drake, hellhound, lich sorcerer, mimic chest, horned demon (licensed packs, see the README)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gloom_data import EL, E, M, W, D, N, MOVES, SPECIES, tsarr

MOVES = MOVES + [
    ("FROST BREATH", M, 60, 2, 95), ("ICE SPEAR", M, 85, 0, 85), ("GALE WING", W, 50, 7, 100), ("PETRIFY", N, 40, 5, 90),
    ("MAGMA", E, 85, 4, 85), ("HELLFIRE", E, 110, 4, 75), ("SPORE CLOUD", W, 30, 5, 95), ("GNASH", N, 75, 1, 90),
    ("WEB SHOT", W, 30, 5, 100), ("PLAGUE BITE", D, 55, 2, 95), ("TOLL OF BELLS", D, 70, 2, 90), ("DROWNING HYMN", M, 100, 5, 85),
    ("GREATSWORD", N, 100, 8, 85), ("ASH RIPOSTE", E, 70, 7, 100), ("TITAN SLAM", N, 120, 8, 75), ("MOONBEAM", W, 95, 0, 90),
    ("SHIELD WALL", N, 0, 3, 100), ("SUN STRIKE", E, 80, 0, 90), ("KING'S WRATH", D, 120, 2, 85), ("UNMAKING", D, 140, 1, 80),
    ("STRIKE", N, 40, 0, 100),          # every beast's plain physical blow (move 50)
]
MI = {m[0]: i for i, m in enumerate(MOVES)}

SPECIES = SPECIES + [
    ("CROWLING", D, 38, 13, 9, 14, ("PECK", "SCREECH", "GALE WING"), 35, [], 0, 0, "CROW DEMON", 15),
    ("CROW DEMON", D, 52, 16, 11, 16, ("GALE WING", "SHADE", "REND"), 35, [(11, 3), (10, 2)], 1, 0, None, 0),
    ("SENTINEL", N, 54, 12, 18, 6, ("CRUSH", "PETRIFY", "SHIELD WALL"), 36, [], 0, 0, None, 0),
    ("SNOW STALKER", M, 60, 16, 13, 8, ("CRUSH", "FROST BREATH", "WAR CRY"), 37, [], 0, 0, None, 0),
    ("RIMEWISP", M, 40, 15, 9, 15, ("FROST BREATH", "HEX", "ICE SPEAR"), 3, [(10, 6), (11, 7)], 0, 0, None, 0),
    ("ICE MOTH", M, 44, 14, 10, 16, ("FROST BREATH", "SCREECH", "ICE SPEAR"), 8, [(12, 6), (13, 7)], 0, 0, None, 0),
    ("FROST HOUND", M, 50, 16, 11, 15, ("FROST BREATH", "BITE", "ICE SPEAR"), 6, [(4, 6), (5, 1)], 0, 0, None, 0),
    ("DROWNED ACOLYTE", M, 48, 15, 11, 12, ("DROWN", "HEX", "SOUL SIP"), 38, [], 0, 0, None, 0),
    ("CHOIR WISP", D, 40, 15, 9, 15, ("HEX", "SHADE", "SOUL SIP"), 3, [(10, 5), (11, 4)], 0, 0, None, 0),
    ("EMBER IMP", E, 40, 15, 9, 16, ("EMBER BITE", "HEX", "MAGMA"), 39, [], 0, 0, "PIT FIEND", 24),
    ("PIT FIEND", E, 58, 19, 12, 15, ("MAGMA", "HELLFIRE", "WAR CRY"), 39, [(4, 3), (5, 2)], 1, 0, None, 0),
    ("SALAMANDER", E, 54, 17, 12, 13, ("MAGMA", "BITE", "FLAME COIL"), 40, [], 0, 0, None, 0),
    ("MAGMA SLUG", E, 62, 14, 15, 6, ("MAGMA", "SLIME SURGE", "HARDEN"), 12, [(8, 4), (9, 3)], 2, 0, None, 0),
    ("GLOAM LURKER", W, 56, 14, 13, 8, ("SPORE CLOUD", "ROOT DRAIN", "BITE"), 41, [], 0, 0, None, 0),
    ("SHADE HOUND", D, 52, 17, 10, 16, ("SHADE", "BITE", "REND"), 6, [(4, 10), (12, 13)], 0, 0, None, 0),
    ("MIMIC", N, 60, 17, 14, 9, ("GNASH", "BITE", "HARDEN"), 42, [], 0, 0, None, 0),
    ("BONE SPIDER", D, 42, 15, 10, 15, ("WEB SHOT", "BITE", "PLAGUE BITE"), 43, [], 0, 0, None, 0),
    ("BLIGHT RAT", D, 32, 12, 8, 14, ("PLAGUE BITE", "BITE", "SCREECH"), 44, [], 0, 0, None, 0),
    ("CALDER", N, 70, 18, 16, 11, ("SUN STRIKE", "SHIELD WALL", "CLEAVE"), 45, [], 0, 1, None, 0),
    ("ASHEN KNIGHT", E, 80, 19, 17, 9, ("GREATSWORD", "ASH RIPOSTE", "WAR CRY"), 46, [], 0, 1, None, 0),
    ("RIME WYRM", M, 86, 19, 15, 13, ("FROST BREATH", "ICE SPEAR", "DROWN"), 47, [], 0, 1, None, 0),
    ("DROWNED SAINT", M, 84, 18, 16, 11, ("TOLL OF BELLS", "DROWNING HYMN", "SOUL SIP"), 48, [], 0, 1, None, 0),
    ("FORGE TITAN", E, 96, 21, 19, 7, ("TITAN SLAM", "MAGMA", "HARDEN"), 49, [], 0, 1, None, 0),
    ("MOONLIT BEAST", W, 88, 20, 15, 15, ("MOONBEAM", "MOON FANG", "LUNAR HOWL"), 50, [], 0, 1, None, 0),
    ("KING UNBOUND", D, 90, 21, 17, 13, ("KING'S WRATH", "UNMAKING", "DARK BOLT"), 9, [(11, 3), (10, 2)], 3, 1, None, 0),
]
SPECIES.append(("BONE DRAKE", D, 92, 20, 16, 14, ("BONE RATTLE", "GALE WING", "DARK BOLT"), 0, [], 0, 1, None, 0))

# Every beast is drawn from the art packs the project owner supplied (none of the earlier hand-drawn
# monsters remain; the Hollow King keeps his own art). Cartridge sprite bases:
#   0 the Hollow King | 1-10 Roguelike bundle | 11-16 starter references | 17-25 undead / golem / skeleton packs
#   26-30 SceneForge: bone drake, hellhound, lich sorcerer, mimic, horned demon
#   31-39 Fungal Horde: blightbloat, bloodstalker, deathcap, ghostcap, ironcap, lanterncap, mawcap, sporeshaman, thorncap
#   40-49 FR19 (Pixel Material Studio): wisp, demon book, bomb, dark elf, death rabbit, wendigo, puppet, cockatrice,
#         catoblepas, eldritch demon
SF = {"drake": 26, "hound": 27, "sorc": 28, "mimic": 29, "demon": 30}
FR = {"wisp": 40, "book": 41, "bomb": 42, "elf": 43, "rabbit": 44, "wendigo": 45, "puppet": 46, "cocka": 47, "cato": 48, "eldritch": 49}
FG = {"bloat": 31, "stalker": 32, "death": 33, "ghost": 34, "iron": 35, "lantern": 36, "maw": 37, "shaman": 38, "thorn": 39}
# old index -> (new name or None, base, colour swaps, scale code)
ART = {
    0: ("EMBERCAP", FG["lantern"], [(6, 4), (7, 3)], 1),
    1: ("BLIGHTBLOAT", FG["bloat"], [], 1),
    2: ("THORNCAP", FG["thorn"], [], 1),
    3: ("GHOSTCAP", FG["ghost"], [(6, 10), (7, 11)], 1),
    4: ("MAWCAP", FG["maw"], [], 1),
    5: ("BRIARMAW", FG["maw"], [(14, 9), (11, 8)], 3),
    6: ("COCKATRICE", FR["cocka"], [], 3, W),
    7: ("DRIFTCAP", FG["ghost"], [], 1),
    8: ("ASHHOUND", SF["hound"], [(4, 14), (2, 3)], 0),
    9: ("CINDERKNIGHT", 7, [(12, 4), (13, 3)], 2),
    10: ("HOLLOW KNIGHT", FG["iron"], [(6, 10), (3, 11)], 1),
    11: ("SPORESHAMAN", FG["shaman"], [], 1),
    18: ("LANTERNCAP", FG["lantern"], [(6, 5), (7, 4)], 1),
    19: ("DEATH HARE", FR["rabbit"], [], 3),
    51: ("CATOBLEPAS", FR["cato"], [], 3),
    78: ("THE UNBOUND", FR["eldritch"], [], 3),
    20: ("VOIDSHAMAN", FG["shaman"], [(10, 11), (1, 10)], 3),
    21: ("BLAZECAP", FG["lantern"], [(6, 5), (7, 2)], 3),
    22: ("BLOATKING", FG["bloat"], [(8, 10), (5, 6)], 3),
    23: ("THORNBRUTE", FG["thorn"], [(3, 11), (2, 10)], 3),
    24: ("WRAITHCAP", FG["ghost"], [(6, 11), (1, 10)], 3),
    25: ("HELLHOUND", SF["hound"], [], 1),
    52: ("PALE LICH", 17, [], 2),
    "BLOODSTALKER": ("BLOODSTALKER", FG["stalker"], [], 1),
    "NIGHTSTALKER": ("NIGHTSTALKER", FG["stalker"], [(2, 11), (3, 15)], 3),
    "IRONCAP": ("IRONCAP", FG["iron"], [], 1),
    "FROSTCAP": ("WENDIGO", FR["wendigo"], [], 3),
    "RIMECAP": ("FROST WISP", FR["wisp"], [], 3),
    "ICE WRAITH": ("ICE WRAITH", 18, [(10, 6), (11, 7)], 2),
    "FROST HOUND": ("FROST HOUND", SF["hound"], [(3, 7), (4, 6)], 0),
    "DROWNED ACOLYTE": ("DROWNED ACOLYTE", FG["shaman"], [(10, 7), (9, 6)], 1),
    "CHOIR WISP": ("GRIMOIRE", FR["book"], [], 3),
    "EMBER IMP": ("EMBER IMP", FG["death"], [(13, 3), (12, 4)], 1),
    "PIT FIEND": ("PIT FIEND", SF["demon"], [], 0),
    "EMBERSTALKER": ("EMBERSTALKER", FG["stalker"], [(2, 4), (13, 3)], 1),
    "MAGMA SLUG": ("BOMBLING", FR["bomb"], [], 3),
    "GLOAM MAW": ("GLOAM MAW", FG["maw"], [(14, 11), (13, 15)], 1),
    "SHADE HOUND": ("HOLLOW PUPPET", FR["puppet"], [], 3),
    "MIMIC": ("MIMIC", SF["mimic"], [], 0),
    "BONE CRAWLER": ("BONE CRAWLER", 25, [], 2),
    "DEATHCAP": ("DEATHCAP", FG["death"], [], 1),
    "CALDER": ("CALDER", 23, [(12, 13), (2, 4)], 4),
    "ASHEN KNIGHT": ("ASHEN KNIGHT", 7, [(12, 3), (13, 14)], 4),
    "RIME WYRM": ("RIME WYRM", SF["drake"], [(3, 7), (14, 13)], 1),
    "DROWNED SAINT": ("DROWNED SAINT", SF["sorc"], [(13, 7), (10, 6)], 1),
    "PIT LORD": ("PIT LORD", SF["demon"], [(2, 4), (3, 2)], 1),
    "MOONLIT BEAST": ("MOON WITCH", FR["elf"], [], 3),
    "BONE DRAKE": ("BONE DRAKE", SF["drake"], [], 1),
}
# the new species were named before their art was chosen: rename them to match it
NEWNAME = {"CROWLING": "BLOODSTALKER", "CROW DEMON": "NIGHTSTALKER", "SENTINEL": "IRONCAP", "SNOW STALKER": "FROSTCAP",
           "RIMEWISP": "RIMECAP", "ICE MOTH": "ICE WRAITH", "SALAMANDER": "EMBERSTALKER", "GLOAM LURKER": "GLOAM MAW",
           "BONE SPIDER": "BONE CRAWLER", "BLIGHT RAT": "DEATHCAP", "FORGE TITAN": "PIT LORD"}
# the starters' lines: from an unformed fledgling, to a volatile, corrupted form, to a sovereign
for old, new in (("EMBERLING", "CINDERLING"), ("FLAREWING", "CINDERLORD"), ("SOLPHOENIX", "VAELOR"),
                 ("TIDELING", "FROST"), ("TIDEDRAKE", "ABYSSAL"), ("LEVIATHAN", "LEVIATHAN"),
                 ("SILVERPUP", "BARROW"), ("SILVERFANG", "PALE HOUND"), ("MOONFANG", "MOON CURSE")):
    ART[old] = None
    NEWNAME[old] = new
RENAME = {}
for i in range(len(SPECIES)):
    x = list(SPECIES[i])
    old = x[0]
    key = i if i in ART else NEWNAME.get(old, old)
    if ART.get(old, 1) is None:
        x[0] = NEWNAME[old]
        x[7] = 0 if x[7] == 9 else x[7] - 9
    elif key in ART:
        a = ART[key]
        x[0] = a[0]; x[7] = a[1]; x[8] = a[2]; x[9] = a[3]
        if len(a) > 4: x[1] = a[4]                                # a new element to match the new art
    else:
        # untouched art from the supplied packs: shift its base into the cartridge's numbering
        assert x[7] == 9 or 10 <= x[7] <= 34, (old, x[7])
        x[7] = 0 if x[7] == 9 else x[7] - 9
    if x[0] != old: RENAME[old] = x[0]
    SPECIES[i] = tuple(x)
for i in range(len(SPECIES)):                                   # evolutions follow the renames
    x = list(SPECIES[i])
    if x[11]: x[11] = RENAME.get(x[11], x[11])
    SPECIES[i] = tuple(x)
SI = {s[0]: i for i, s in enumerate(SPECIES)}
STARTERS = ["CINDERLING", "FROST", "BARROW"]

# ---------------------------------------------------------------- Wren's gear
# weapons: name, power, effect (0 none, 1 burn, 2 bind, 3 weaken, 4 pierce shadow, 5 drain, 6 crits, 7 shatter), info
WEAPONS = [
    ("BROKEN BLADE", 5, 0, "A WARDEN'S SNAPPED SWORD"),
    ("WARDEN SWORD", 8, 0, "STEADY AND TRUE"),
    ("BONE AXE", 10, 6, "CRITS MORE OFTEN"),
    ("BOG SPEAR", 9, 2, "MAY BIND THE FOE"),
    ("EMBER BLADE", 9, 1, "MAY SET FOES ALIGHT"),
    ("FROSTBRAND", 12, 3, "SAPS THE FOE'S STRENGTH"),
    ("MOON GLAIVE", 13, 4, "CUTS THROUGH SHADOW"),
    ("GRAVE SCYTHE", 12, 5, "DRINKS A LITTLE LIFE"),
    ("GREATSWORD", 16, 0, "THE ASHEN KNIGHT'S STEEL"),
    ("SAINT MACE", 14, 7, "MAY SHATTER A SHADOW"),
    ("TITAN HAMMER", 18, 6, "FORGED FOR A GIANT"),
    ("KINGSLAYER", 20, 4, "MADE TO END A KING"),
]
# charms: name, info, icon
CHARMS = [
    ("BINDER CROWN", "+15% TO BIND BEASTS", 15),
    ("KNIGHT HELM", "WREN +25% MAX HP", 16),
    ("MOTH SCROLL", "+2 MP EVERY ROUND", 23),
    ("EMBER COIN", "+30% EMBERS WON", 19),
    ("IRON PACT", "WREN TAKES 25% LESS", 10),
    ("BEAST TAG", "BEASTS HIT 20% HARDER", 22),
    ("GRAVE CANDLE", "START FIGHTS WITH FOCUS", 12),
    ("WARDEN SEAL", "SPELLS 25% STRONGER", 11),
    ("CURSED COUPON", "SHOPS -25%, FOES +10%", 18),
    ("PAPER LANTERN", "MORE LIGHT IN THE DARK", 17),
]
# spells: name, MP, info
SPELLS = [
    ("LIGHT", 4, "BREAKS ONE SHADOW"),
    ("MEND", 5, "HEALS WREN + BEAST"),
    ("SEAL", 6, "STOPS A DARK BURST"),
    ("FLAME", 6, "FIRE, MAY BURN"),
    ("FROST", 7, "ICE, SAPS STRENGTH"),
    ("DRAIN", 7, "STEALS LIFE FOR WREN"),
    ("WARD", 8, "PARTY TAKES LESS: 3 RDS"),
    ("SUNBURST", 14, "BURNS ALL SHADOW AWAY"),
]
# skills: name, focus, SKILL needed, info
SKILLS = [
    ("GUARD", 1, 1, "HALVES DAMAGE TAKEN"),
    ("CLEAVE", 2, 3, "CUTS THROUGH SHADOW"),
    ("RALLY", 1, 5, "BEAST HITS X1.5"),
    ("WHIRL", 3, 8, "A STORM OF BLOWS"),
]
ITEMS = [
    ("TONIC", 15, "WREN + BEAST +30 HP"),
    ("ETHER", 20, "WREN +12 MP"),
    ("REVIVE", 40, "WAKES A FALLEN BEAST"),
    ("SMOKE", 15, "ESCAPE A WILD FIGHT"),
    ("FIREBOMB", 30, "25 FIRE DAMAGE, BURNS"),
    ("SOUL GEM", 35, "+40% TO BIND THIS FOE"),
    ("HOMEWARD BONE", 25, "BACK TO YOUR SHRINE"),
    ("EMBERSTONE", 80, "UPGRADES A WEAPON"),
    ("HEARTH BREAD", 150, "HEALS EVERYONE FULLY"),
]
# shops: (kind, id, price); kinds 0 item, 1 weapon, 2 charm, 3 spell
SHOPS = [
    [(0, 0, 15), (0, 1, 20), (0, 3, 15), (0, 4, 30), (0, 6, 25), (0, 2, 40), (0, 5, 35)],      # 0 Tallow, Ashfall
    [(0, 0, 15), (0, 1, 20), (0, 2, 40), (0, 5, 35), (0, 7, 80), (0, 8, 150)],                 # 1 peddler, chapel
    [(1, 4, 200), (0, 7, 80), (0, 4, 30)],                                                     # 2 Grisk, the crag
    [(2, 0, 400), (2, 2, 500), (2, 3, 450), (2, 5, 600), (0, 8, 150)],                         # 3 the crow, bastion
    [(3, 2, 150), (3, 6, 400), (0, 1, 20)],                                                    # 4 Morwen, the marsh
    [(2, 8, 300), (6, 1, 500), (0, 5, 30), (0, 8, 120), (0, 7, 70), (0, 2, 35)],               # 5 the coin-eater, night market
]
# key items (kind 6): name, icon
KEYS = [("VAULT KEY", 13), ("MARKET KEY", 14)]


def build():
    for s in SPECIES:
        assert len(s[0]) <= 15, s[0]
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
    from hb_maps import WILDS, NAMES
    wl = bytearray()
    for n in NAMES:
        names, lo = WILDS[n]
        ids = [SI[RENAME.get(x, x)] for x in names] or [0] * 6
        wl += bytes(ids + [lo])
    n_tame = sum(1 for s in SPECIES if not s[10])
    out = "    // ---- game data generated by art/hb_data.py ----\n"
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
    out += "    // Wren's gear\n"
    out += "    const WP_NAME = " + tsarr([w[0] for w in WEAPONS]) + "\n"
    out += "    const WP_INFO = " + tsarr([w[3] for w in WEAPONS]) + "\n"
    out += "    // per weapon: power, effect\n    const WP = hex`%s`\n" % bytes(sum(([w[1], w[2]] for w in WEAPONS), [])).hex()
    out += "    const CH_NAME = " + tsarr([c[0] for c in CHARMS]) + "\n"
    out += "    const CH_INFO = " + tsarr([c[1] for c in CHARMS]) + "\n"
    out += "    const CH_ICON = hex`%s`\n" % bytes([c[2] for c in CHARMS]).hex()
    out += "    const KEY_NAME = " + tsarr([k[0] for k in KEYS]) + "\n"
    out += "    const KEY_ICON = hex`%s`\n" % bytes([k[1] for k in KEYS]).hex()
    out += "    const SPL_NAME = " + tsarr([s[0] for s in SPELLS]) + "\n"
    out += "    const SPL_INFO = " + tsarr([s[2] for s in SPELLS]) + "\n"
    out += "    const SPL_MP = hex`%s`\n" % bytes([s[1] for s in SPELLS]).hex()
    out += "    const SK_NAME = " + tsarr([s[0] for s in SKILLS]) + "\n"
    out += "    const SK_INFO = " + tsarr([s[3] for s in SKILLS]) + "\n"
    out += "    // per skill: focus, SKILL needed\n    const SK = hex`%s`\n" % bytes(sum(([s[1], s[2]] for s in SKILLS), [])).hex()
    out += "    const IT_NAME = " + tsarr([i[0] for i in ITEMS]) + "\n"
    out += "    const IT_INFO = " + tsarr([i[2] for i in ITEMS]) + "\n"
    out += "    // shops: (kind, id, price / 5) per entry\n    const SHOPS: Buffer[] = [\n"
    for s in SHOPS:
        out += "        hex`%s`,\n" % bytes(sum(([k, i, p // 5] for (k, i, p) in s), [])).hex()
    out += "    ]\n"
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hb_data.ts'), 'w').write(out)
    print(len(SPECIES), "species,", n_tame, "tameable,", len(MOVES), "moves")


if __name__ == "__main__":
    build()

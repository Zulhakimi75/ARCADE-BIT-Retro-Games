"""Hallowed Bound: converts the licensed third-party packs into 16-colour game art.
python3 art/hb_assets.py MONSTERS_DIR NIGHTCAT_ICONS_DIR NIGHTCAT_TILES_DIR REFORGED_ICONS_DIR NIGHTCAT_FX_DIR FUNGAL_DIR FR19_DIR
writes art/hb_assets.ts and /tmp/hba_*.png previews. The packs themselves are not in this
repository (their licences forbid redistributing the raw files); credits are in the README.

  SceneForge "SF008 Dark Fantasy Monsters" free sample   bone drake, hellhound, lich sorcerer, mimic, horned demon
  NightCat Works "Free Dark Fantasy Loot Icons"         16 loot icons           (credit required: Art: NightCat Works)
  NightCat Works "Night Market Street" tiles            cobbles, dirt, stalls, crates, the far city
  Reforged Studios "Free 10 Fantasy Item Icons"         10 item icons
  NightCat Works "Free Dark Fantasy FX"                  slash, hit spark, coin burst, dust (battle effects)
  "Fungal Horde" free version                           nine mushroom monsters (their east-facing stand pose)
  Pixel Material Studio "FR19" free sample               ten monsters (wisp, demon book, bomb, dark elf, death rabbit,
                                                         wendigo, puppet, cockatrice, catoblepas, eldritch demon)
"""
import os, sys, glob
from PIL import Image, ImageFilter, ImageEnhance
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gloom_art import C, PAL, hexpal, sheet, crop

P = hexpal(PAL)            # index 0 is transparent in sprites; 15 is black


def near(rgb, allowed):
    r, g, b = rgb
    best, bd = 15, 1e18
    for i in allowed:
        pr, pg, pb = P[i]
        d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2
        if d < bd: best, bd = i, d
    return best


def to_sprite(path, size, allowed=range(1, 16), boost=1.25, outline=True, bright=1.0):
    im = Image.open(path).convert("RGBA")
    bb = im.getbbox(); im = im.crop(bb)
    w, h = im.size
    s = size / max(w, h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    # shrink in steps for clean detail, then push contrast and saturation so the dark art reads at 16 colours
    while im.width > nw * 2: im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    im = im.resize((nw, nh), Image.LANCZOS)
    rgb = im.convert("RGB")
    rgb = ImageEnhance.Contrast(rgb).enhance(boost)
    rgb = ImageEnhance.Color(rgb).enhance(1.3)
    if bright != 1.0: rgb = ImageEnhance.Brightness(rgb).enhance(bright)
    a = im.split()[3]
    c = C(nw, nh)
    for y in range(nh):
        for x in range(nw):
            if a.getpixel((x, y)) >= 110:
                c.p[y][x] = near(rgb.getpixel((x, y)), allowed)
    if outline: c.outline(15)
    return crop(c)


def to_tile(path, box=None, size=16, allowed=range(1, 16), boost=1.2, bright=1.0):
    im = Image.open(path).convert("RGBA")
    if box: im = im.crop(box)
    else: im = im.crop(im.getbbox())
    im = im.resize((size, size), Image.LANCZOS)
    rgb = ImageEnhance.Contrast(im.convert("RGB")).enhance(boost)
    if bright != 1.0: rgb = ImageEnhance.Brightness(rgb).enhance(bright)
    a = im.split()[3]
    c = C(size, size)
    for y in range(size):
        for x in range(size):
            c.p[y][x] = near(rgb.getpixel((x, y)), allowed) if a.getpixel((x, y)) >= 60 else 15
    return c


def frames(folder, width, allowed, pick=None):
    """an animation's frames (pick: which ones), all scaled by the same factor so they keep their anchor"""
    fs = sorted(glob.glob(os.path.join(folder, "frames", "*.png")))
    if pick: fs = [fs[i] for i in pick]
    ims = [Image.open(f).convert("RGBA") for f in fs]
    k = width / ims[0].width
    out = []
    for im in ims:
        w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
        sm = im.resize((w, h), Image.LANCZOS)
        rgb = ImageEnhance.Brightness(ImageEnhance.Color(sm.convert("RGB")).enhance(1.4)).enhance(1.2)
        a = sm.split()[3]
        c = C(w, h)
        for y in range(h):
            for x in range(w):
                if a.getpixel((x, y)) >= 90: c.p[y][x] = near(rgb.getpixel((x, y)), allowed)
        out.append(c)
    return out


def lit_list(name, cs):
    return "    const %s: Image[] = [\n" % name + ",\n".join("    " + c.lit() for c in cs) + "\n    ]\n"


if __name__ == "__main__":
    mon_dir, nc_icons, nc_tiles, rf_icons, nc_fx, fung, fr19 = sys.argv[1:8]
    m = lambda n: glob.glob(os.path.join(mon_dir, "*%s*.png" % n))[0]
    # beasts and bosses (drawn at x1 in battle)
    warm = (1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15)             # no greens: the art is bone, blood, ember and shadow
    MON3 = [to_sprite(m("BoneDrake"), 44, warm, bright=1.2), to_sprite(m("Hellhound"), 36, (2, 3, 4, 5, 11, 12, 13, 14, 15), bright=1.3),
            to_sprite(m("LichSorcerer"), 42, (1, 5, 10, 11, 12, 13, 15), bright=1.5), to_sprite(m("MimicChest"), 34, warm, bright=1.15),
            to_sprite(m("HornedDemon"), 42, (2, 3, 4, 5, 14, 15), bright=1.1)]
    # the fungal horde, facing right like every base sprite
    FUNG = ["Blightbloat", "Bloodstalker", "Deathcap", "Ghostcap", "Ironcap", "Lanterncap", "Mawcap", "Sporeshaman", "Thorncap"]
    fg = lambda n: glob.glob(os.path.join(fung, "**", n, "Stand", "east.png"), recursive=True)[0]
    MON4 = [to_sprite(fg(n), 32, boost=1.1, bright=1.05) for n in FUNG]
    # FR19: stored small and drawn larger in battle (the pixel art takes the scaling well); they face left, so flip
    fr = lambda n: glob.glob(os.path.join(fr19, "**", "01_Original_Size", "*%s.png" % n), recursive=True)[0]
    pale = (1, 2, 3, 12, 13, 14, 15)                            # bone-white art keeps its bone, not gold
    FR = [("Wisp", 26, range(1, 16)), ("DemonBook", 26, range(1, 16)), ("Bomb", 24, range(1, 16)), ("DarkElf", 36, range(1, 16)),
          ("DeathRabbit", 26, pale), ("Wendigo", 32, pale), ("Puppet", 26, pale + (4,)), ("Cockatrice", 26, range(1, 16)),
          ("Catoblepas", 32, range(1, 16)), ("EldritchDemon", 40, (1, 2, 3, 4, 5, 10, 11, 12, 13, 15))]
    MON5 = [to_sprite(fr(n), sz, al, boost=1.05).flip() for n, sz, al in FR]
    # item icons, 12 x 12
    ni = lambda n: os.path.join(nc_icons, "icons_64", "loot", n + ".png")
    ri = lambda n: glob.glob(os.path.join(rf_icons, "**", "PNG_64x64", "*%s*.png" % n), recursive=True)[0]
    ICON_SRC = [
        ri("Red_Health_Potion"), ri("Blue_Mana_Potion"), ni("red_gem"), ni("shopping_bag"), ni("bomb"),
        ni("violet_gem"), ni("mimic_tooth"), ri("Gold_Nugget"), ri("Loaf_Of_Bread"),                 # the nine items
        ri("Rusted_Iron_Sword"), ri("Steel_Kite_Shield"), ri("Ancient_Tome"), ri("Lit_Torch"),          # weapon, charm, spell, skill
        ri("Golden_Key"), ni("golden_key"), ni("crown"), ri("Iron_Knight_Helmet"), ni("lantern"),       # keys, crown, helm, lantern
        ni("cursed_coupon"), ni("gold_coin"), ni("coin_sack"), ni("treasure_chest"), ni("price_tag"),
        ni("receipt"), ni("coin_stack"), ni("coin_pile"),
    ]
    ICONS = []
    for pth in ICON_SRC:
        c = to_sprite(pth, 12, boost=1.15, bright=1.1)
        n = C(12, 12)
        ox, oy = (12 - c.w) // 2, (12 - c.h) // 2
        for y in range(c.h):
            for x in range(c.w): n.p[oy + y][ox + x] = c.p[y][x]
        ICONS.append(n)
    # night market tiles: cobbles (top of the street), dirt, a stall with lanterns, a crate stack
    t = lambda n: os.path.join(nc_tiles, "tiles", n + ".png")
    gm = Image.open(t("ground_mid")); w, h = gm.size
    COBBLE = to_tile(t("ground_mid"), (0, 0, w, int(h * 0.42)), bright=0.8)
    DIRT = to_tile(t("ground_dirt"), None, bright=0.8)
    pm = Image.open(t("plank_mid")); w, h = pm.size
    STALL = to_tile(t("plank_mid"), (0, 0, min(w, h), min(w, h)))
    CRATE = to_tile(t("crate_platform"))
    TILE3 = [COBBLE, DIRT, STALL, CRATE]
    # the far city: a skyline silhouette (transparent sky) for battles in the market and Ashfall,
    # stored at 80 x 22 and drawn twice the size
    bg = Image.open(os.path.join(nc_tiles, "backgrounds", "bg_far.png")).convert("RGBA")
    bg = bg.crop((0, int(bg.height * 0.55), bg.width, bg.height))
    bg = bg.resize((80, 22), Image.LANCZOS)
    sky = C(80, 22)
    for y in range(22):
        for x in range(80):
            r, g, b_, al = bg.getpixel((x, y))
            if al > 100: sky.p[y][x] = 5 if r > 150 and g > 90 else (4 if r > 120 else (11 if y < 15 else 13))
    # battle effects: a sword slash, a hit spark, embers bursting out of a fallen foe, a puff of dust
    fx = lambda n: os.path.join(nc_fx, "effects", n)
    SLASH = frames(fx("slash"), 22, (1, 5, 6, 12, 13), (1, 2, 3, 4))
    SPARK = frames(fx("hit_spark"), 18, (1, 4, 5, 6, 2), (0, 2, 3))
    COINS = frames(fx("coin_burst"), 18, (4, 5, 14, 3, 1), (0, 1, 3, 4))
    DUST = frames(fx("dust"), 22, (1, 12, 13, 14), (0, 1, 3, 4))
    pal = hexpal(PAL)
    sheet(SLASH + SPARK + COINS + DUST, pal, 4, "/tmp/hba_fx.png", 6)
    sheet(MON3, pal, 4, "/tmp/hba_mon.png", 5)
    sheet(MON4, pal, 4, "/tmp/hba_fung.png", 9)
    sheet(MON5, pal, 4, "/tmp/hba_fr.png", 10)
    sheet(ICONS, pal, 4, "/tmp/hba_icons.png", 13)
    sheet(TILE3 + [sky], pal, 4, "/tmp/hba_tiles.png", 5)
    out = "    // ---- art converted by art/hb_assets.py from licensed packs (see the README's credits) ----\n"
    out += lit_list("MON3", MON3) + lit_list("MON4", MON4) + lit_list("MON5", MON5) + lit_list("ICONS", ICONS) + lit_list("TILE3", TILE3)
    out += "    const CITY = " + sky.lit() + "\n"
    out += lit_list("FX_SLASH", SLASH) + lit_list("FX_SPARK", SPARK) + lit_list("FX_COINS", COINS)
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "hb_assets.ts"), "w").write(out)
    print("beasts", len(MON3), "icons", len(ICONS), "tiles", len(TILE3))

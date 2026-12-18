#!/usr/bin/env python3
"""Build the ready-to-paste BIT-OS volume files from the modules in src/.

    python3 tools/build_volumes.py            # all four volumes
    python3 tools/build_volumes.py 2          # just volume 2

Each volume = src/00_os.ts + its game modules + src/99_boot.ts.
Output: bit_os_volume1.ts ... bit_os_volume4.ts in the repository root.
Volume 4 is Hallowed Bound alone (a standalone cartridge). The two-console fighter
Hallowed Bladework (volumes 5/6) lives in Zulhakimi75/ARCADE-BIT-Multiplayer.
"""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")

VOLUMES = [
    ("bit_os_volume1.ts", "VOLUME 1: ACTION", [
        ("01_hellbit.ts", "HELLBIT      Doom-style FPS"),
        ("03_zombie.ts",  "DEAD NIGHT   zombie survival horror"),
        ("02_racer.ts",   "NITRO RUN    pseudo-3D racer"),
        ("05_blocks.ts",  "BLOCK DROP   falling blocks"),
    ]),
    ("bit_os_volume2.ts", "VOLUME 2: ARCADE", [
        ("09_iron.ts",    "IRON STORM   run-and-gun"),
        ("12_dash.ts",    "DASH RUSH    high-speed runner"),
        ("08_fist.ts",    "FIST CLASH   1-on-1 fighter"),
    ]),
    ("bit_os_volume3.ts", "VOLUME 3: RPG", [
        ("06_pip.ts",     "PIP'S QUEST  platformer"),
        ("10_night.ts",   "NIGHT HUNTER gothic action"),
        ("11_saga.ts",    "CRYSTAL SAGA turn-based RPG"),
        ("04_maze.ts",    "MAZE MUNCH   maze chase"),
    ]),
    ("bit_os_volume4.ts", "VOLUME 4: HALLOWED BOUND", [
        ("07_gloom.ts",   "HALLOWED BOUND  dark-fantasy beast-binding RPG (the whole cartridge)"),
    ]),
]

def read(name):
    with open(os.path.join(SRC, name)) as f:
        return f.read()

def build(title, games, subs=None):
    s = read("00_os.ts") + "".join(read(f) for f, _ in games)
    for a, b in (subs or {}).items():
        assert s.count(a) == 1, a
        s = s.replace(a, b)
    block = "//  " + title + "\n" + "".join("//   " + g + "\n" for _, g in games)
    s = s.replace("//  VOLUME\n", block, 1)
    short = title.split(":")[0]
    return s + "\n// ============================================================\nOS.volume(\"" + title + "\")\nOS.boot()\n"

if __name__ == "__main__":
    pick = [int(a) for a in sys.argv[1:]]
    for i, (out, title, games, *subs) in enumerate(VOLUMES):
        if pick and (i + 1) not in pick: continue
        with open(os.path.join(ROOT, out), "w") as f:
            f.write(build(title, games, subs[0] if subs else None))
        print("wrote", out)

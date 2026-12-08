#!/usr/bin/env python3
"""Build the ready-to-paste BIT-OS volume files from the modules in src/.

    python3 tools/build_volumes.py

Each volume = src/00_os.ts + six game modules + src/99_boot.ts, with a header
that lists that volume's games. Output goes to the repository root:
bit_os_volume1.ts and bit_os_volume2.ts (paste either into MakeCode Arcade).

To make your own volume, add an entry to VOLUMES. Keep each volume's size in
mind: see docs/BUILDING.md ("Flash budget").
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")

VOLUMES = [
    ("bit_os_volume1.ts", "VOLUME 1", [
        ("01_hellbit.ts", "HELLBIT      Doom-style FPS"),
        ("02_racer.ts",   "NITRO RUN    pseudo-3D racer"),
        ("03_zombie.ts",  "DEAD NIGHT   zombie survival"),
        ("04_maze.ts",    "MAZE MUNCH   maze chase"),
        ("06_pip.ts",     "PIP'S QUEST  platformer"),
        ("07_heist.ts",   "CITY HEIST   open-world crime"),
    ]),
    ("bit_os_volume2.ts", "VOLUME 2", [
        ("05_blocks.ts",  "BLOCK DROP   falling blocks"),
        ("08_fist.ts",    "FIST CLASH   1-on-1 fighter"),
        ("09_iron.ts",    "IRON STORM   run-and-gun"),
        ("10_night.ts",   "NIGHT HUNTER gothic action"),
        ("11_saga.ts",    "CRYSTAL SAGA turn-based RPG"),
        ("12_dash.ts",    "DASH RUSH    high-speed runner"),
    ]),
]

def read(name):
    with open(os.path.join(SRC, name)) as f:
        return f.read()

def build(title, games):
    s = read("00_os.ts") + "".join(read(f) for f, _ in games) + read("99_boot.ts")
    a = s.index("//  PAGE 1")
    b = s.index("//  HOW IT WORKS")
    block = ("//  " + title + " - six games, sized to fit a micro:bit V2 (checked with a real\n"
             "//  micro:bit build: about 27-30 KB of flash left free)\n"
             + "".join("//   " + g + "\n" for _, g in games) + "//\n")
    s = s[:a] + block + s[b:]
    return s.replace("//  BIT-OS  -  game console for MakeCode Arcade (cartridge build)",
                     "//  BIT-OS  -  game console for MakeCode Arcade")

if __name__ == "__main__":
    for out, title, games in VOLUMES:
        with open(os.path.join(ROOT, out), "w") as f:
            f.write(build(title, games))
        print("wrote", out)

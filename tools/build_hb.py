#!/usr/bin/env python3
"""Assemble src/07_gloom.ts (Hallowed Bound) from its parts:
parts/hb_head.ts + parts/hb_legacy_art.ts + art/hb_art.ts + art/hb_assets.ts + art/hb_maps.ts + art/hb_data.ts + parts/hb_logic.ts
Run the art scripts first (art/hb_art.py, art/hb_assets.py with the packs, art/hb_maps.py, art/hb_data.py)."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
parts = ["parts/hb_head.ts", "parts/hb_legacy_art.ts", "art/hb_art.ts", "art/hb_assets.ts", "art/hb_maps.ts", "art/hb_data.ts", "parts/hb_logic.ts"]
out = "".join(open(os.path.join(R, p)).read() for p in parts[:-1])

# Beasts standing in the world are drawn at most 46 px and block every tile their
# picture covers, so Wren never walks over a boss. Worked out here from the real
# sprite sizes: per person, the left, right and top tile covered, and the scale x 64.
import re, math
def dims(lit):
    rows = [r.split() for r in lit.strip().split("\n") if r.strip()]
    return len(rows[0]), len(rows)
def arr(name):
    i = out.index("const " + name + ": Image[] = [")
    return [dims(m) for m in re.findall(r"img`(.*?)`", out[i:out.index("\n    ]", i)], re.S)]
base = [dims(re.search(r"const KING = img`(.*?)`", out, re.S).group(1))]
for n in ["BUNDLE", "REFS", "UNDEAD", "MON3", "MON4", "MON5"]: base += arr(n)
SRC = bytes.fromhex(re.search(r"const SRC = hex`(.*?)`", out).group(1))
SCL = [float(x) for x in re.search(r"const SCL = \[(.*?)\]", out + open(os.path.join(R, parts[-1])).read()).group(1).split(",")]
NPC = bytes.fromhex(re.search(r"const NPC = hex`(.*?)`", out).group(1))
fp = []
for i in range(0, len(NPC), 5):
    m, x, y, q, sc = NPC[i:i + 5]
    if q < 100: fp += [x, x, y, 64]; continue
    w, h = base[SRC[(q - 100) * 7]]
    k = min(1.5, SCL[SRC[(q - 100) * 7 + 5]], 46 / max(w, h))
    k = math.floor(k * 64) / 64
    cx, hw = x * 16 + 8, w * k / 2 - 4
    fp += [int((cx - hw) // 16), int((cx + hw) // 16), int((y * 16 + 16 - max(16, h * k)) // 16), int(k * 64)]
out += "    // per person: left, right, top tile covered; scale x 64\n    const NFP = hex`" + bytes(fp).hex() + "`\n"
out += open(os.path.join(R, parts[-1])).read()
open(os.path.join(R, "src", "07_gloom.ts"), "w").write(out)
print("wrote src/07_gloom.ts", len(out.splitlines()), "lines")

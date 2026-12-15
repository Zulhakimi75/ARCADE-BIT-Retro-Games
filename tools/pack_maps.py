#!/usr/bin/env python3
"""Maps kept readable in tools/maps/*.txt (one map per block, blank line between),
packed run-length into the games' MAPS arrays (bytes: count, character), to save flash.
python3 tools/pack_maps.py   rewrites the MAPS block in src/01_hellbit.ts and src/11_saga.ts"""
import os, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAMES = [("hellbit.txt", "src/01_hellbit.ts", "const MAPS = ["), ("saga.txt", "src/11_saga.ts", "    const MAPS = [")]
def pack(m):
    out = bytearray()
    for run in re.finditer(r"(.)\1*", m, re.S):
        n = len(run.group(0))
        while n > 0: k = min(n, 255); out += bytes([k, ord(run.group(1))]); n -= k
    return out.hex()
for txt, src, head in GAMES:
    maps = ["".join(b.split()) for b in open(os.path.join(R, "tools/maps", txt)).read().strip().split("\n\n")]
    p = os.path.join(R, src); s = open(p).read()
    i = s.index(head); j = s.index("]", i) + 1
    ind = head[:len(head) - len(head.lstrip())]
    s = s[:i] + head + "\n" + ",\n".join(ind + "    hex`" + pack(m) + "`" for m in maps) + "\n" + ind + "]" + s[j:]
    open(p, "w").write(s)
    print(src, len(maps), "maps")

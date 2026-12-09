"""Tiny pixel-art kit: build sprites from shapes, outline + shade them, export
MakeCode img`` literals (4 bits per pixel) and preview PNGs."""
import math
from PIL import Image


def hexpal(h):
    return [tuple(int(h[i * 6 + k * 2:i * 6 + k * 2 + 2], 16) for k in range(3)) for i in range(16)]


class C:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.p = [[0] * w for _ in range(h)]

    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.p[y][x] = c

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.p[y][x]
        return 0

    def rect(self, x, y, w, h, c):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.px(xx, yy, c)

    def ell(self, cx, cy, rx, ry, c, only=None):
        for y in range(self.h):
            for x in range(self.w):
                dx = (x + 0.5 - cx) / max(rx, 0.01)
                dy = (y + 0.5 - cy) / max(ry, 0.01)
                if dx * dx + dy * dy <= 1.0:
                    if only is None or self.p[y][x] in only:
                        self.p[y][x] = c

    def poly(self, pts, c):
        # even-odd scanline fill
        for y in range(self.h):
            yc = y + 0.5
            xs = []
            n = len(pts)
            for i in range(n):
                x1, y1 = pts[i]
                x2, y2 = pts[(i + 1) % n]
                if (y1 <= yc < y2) or (y2 <= yc < y1):
                    xs.append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(int(math.ceil(xs[i] - 0.5)), int(math.floor(xs[i + 1] - 0.5)) + 1):
                    self.px(x, y, c)

    def line(self, x0, y0, x1, y1, c, w=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            t = i / n
            x = x0 + (x1 - x0) * t
            y = y0 + (y1 - y0) * t
            if w == 1:
                self.px(x, y, c)
            else:
                self.rect(int(round(x - w / 2 + 0.01)), int(round(y - w / 2 + 0.01)), w, w, c)

    def replace(self, a, b):
        for y in range(self.h):
            for x in range(self.w):
                if self.p[y][x] == a:
                    self.p[y][x] = b

    def shade(self, body, dark, light=None, dx=1, dy=1, depth=2):
        """pixels of `body` within `depth` of the bottom-right edge get `dark`,
        those touching the top-left edge get `light`."""
        out = [row[:] for row in self.p]
        for y in range(self.h):
            for x in range(self.w):
                if self.p[y][x] != body:
                    continue
                for d in range(1, depth + 1):
                    if self.get(x + dx * d, y + dy * d) != body and self.get(x + dx * d, y) != body or self.get(x, y + dy * d) == 0:
                        out[y][x] = dark
                        break
                if light is not None and out[y][x] == body:
                    if self.get(x - dx, y) != body and self.get(x - dx, y) not in (dark,) and self.get(x, y - dy) != body:
                        out[y][x] = light
        self.p = out

    def outline(self, c, inner_skip=()):
        """1 px outline on transparent pixels next to anything opaque."""
        out = [row[:] for row in self.p]
        for y in range(self.h):
            for x in range(self.w):
                if self.p[y][x] != 0:
                    continue
                for ax, ay in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    v = self.get(x + ax, y + ay)
                    if v != 0 and v != c and v not in inner_skip:
                        out[y][x] = c
                        break
        self.p = out

    def flip(self):
        self.p = [row[::-1] for row in self.p]
        return self

    def lit(self):
        rows = ["".join("." if v == 0 else "%x" % v for v in row) for row in self.p]
        return "img`\n" + "\n".join("        " + " ".join(r) for r in rows) + "\n    `"

    def png(self, pal, scale=4):
        im = Image.new("RGB", (self.w, self.h), (40, 40, 40))
        for y in range(self.h):
            for x in range(self.w):
                v = self.p[y][x]
                if v:
                    im.putpixel((x, y), pal[v])
        return im.resize((self.w * scale, self.h * scale), Image.NEAREST)


def sheet(cs, pal, scale=4, path="/tmp/sheet.png", cols=8):
    ims = [c.png(pal, scale) for c in cs]
    cw = max(i.width for i in ims) + 4
    ch = max(i.height for i in ims) + 4
    rows = (len(ims) + cols - 1) // cols
    o = Image.new("RGB", (cw * min(cols, len(ims)), ch * rows), (20, 20, 20))
    for i, im in enumerate(ims):
        o.paste(im, ((i % cols) * cw + 2, (i // cols) * ch + 2))
    o.save(path)

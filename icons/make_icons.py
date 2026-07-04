#!/usr/bin/env python3
"""Generate Moonlog PNG icons with no third-party deps (hand-rolled PNG writer)."""
import struct, zlib, math, random

def smooth(edge, x):
    # 1px-ish soft edge coverage
    return max(0.0, min(1.0, 0.5 - (x - edge)))

def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

def build(size, moon_r_frac, bleed):
    W = H = size
    cx = cy = size / 2.0
    R = size * moon_r_frac
    top = (40, 22, 92)
    bot = (12, 7, 32)
    glow = (150, 110, 255)
    highlight = (246, 243, 255)
    limb = (176, 164, 214)

    rnd = random.Random(7)
    stars = [(rnd.uniform(0.06, 0.94) * size, rnd.uniform(0.06, 0.94) * size,
              rnd.uniform(0.5, 1.6) / 512 * size) for _ in range(26)]
    craters = [(-0.28, -0.10, 0.16), (0.22, 0.12, 0.20), (0.05, 0.34, 0.12), (0.34, -0.26, 0.10)]

    buf = bytearray()
    hlx, hly = cx - 0.34 * R, cy - 0.34 * R
    for y in range(H):
        buf.append(0)  # PNG filter type 0 per scanline
        for x in range(W):
            # background vertical gradient + soft diagonal
            t = (y / H) * 0.85 + (x / W) * 0.15
            col = list(lerp(top, bot, min(1.0, t)))

            d = math.hypot(x - cx, y - cy)
            # purple glow halo behind the moon
            g = max(0.0, 1.0 - d / (R * 2.0)) ** 2 * 0.55
            for i in range(3):
                col[i] = col[i] + (glow[i] - col[i]) * g * 0.6

            # stars (skip near moon)
            for sx, sy, sr in stars:
                sd = math.hypot(x - sx, y - sy)
                if sd < sr * 3:
                    a = max(0.0, 1.0 - sd / (sr * 3)) ** 2
                    if math.hypot(sx - cx, sy - cy) > R * 1.15:
                        for i in range(3):
                            col[i] = col[i] + (235 - col[i]) * a

            # moon disc
            cov = smooth(R, d)
            if cov > 0:
                dh = math.hypot(x - hlx, y - hly)
                shade = min(1.0, dh / (R * 1.5))
                mcol = list(lerp(highlight, limb, shade))
                # craters
                for ox, oy, orr in craters:
                    ccx, ccy = cx + ox * R, cy + oy * R
                    cd = math.hypot(x - ccx, y - ccy)
                    if cd < orr * R:
                        k = (1.0 - cd / (orr * R)) * 0.16
                        for i in range(3):
                            mcol[i] *= (1.0 - k)
                for i in range(3):
                    col[i] = col[i] + (mcol[i] - col[i]) * cov

            buf.append(max(0, min(255, int(col[0]))))
            buf.append(max(0, min(255, int(col[1]))))
            buf.append(max(0, min(255, int(col[2]))))
    return W, H, bytes(buf)

def write_png(path, W, H, raw_rgb):
    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data +
                struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff))
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0)  # 8-bit RGB
    idat = zlib.compress(raw_rgb, 9)
    with open(path, "wb") as f:
        f.write(sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))

specs = [
    ("icon-512.png", 512, 0.32, False),
    ("icon-192.png", 192, 0.32, False),
    ("apple-touch-icon.png", 180, 0.32, False),
    ("icon-maskable-512.png", 512, 0.24, True),
]
import os
here = os.path.dirname(os.path.abspath(__file__))
for name, size, rf, bleed in specs:
    W, H, raw = build(size, rf, bleed)
    write_png(os.path.join(here, name), W, H, raw)
    print("wrote", name)

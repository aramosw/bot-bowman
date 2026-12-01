"""Draws the landing page's caustics: light rippling across the pool floor, as white lines on a clear
background. The image tiles seamlessly (the noise wraps), so a small file covers any screen, and
being a plain image it is on screen from the first frame with nothing for the browser to compute.

Run from the repo root: python scripts/make-caustics.py
"""
import math
import random
import struct
import zlib

SIZE = 384          # pixels; the tile repeats
PERIODS = (4, 8)    # noise cells across the tile, per octave
WEIGHTS = (0.7, 0.3)
SHARPNESS = 6.5     # how thin the bright lines are
LEVELS = 24         # alpha steps, which keeps the file small


def gradients(period, rng):
    return [[(math.cos(a), math.sin(a)) for a in (rng.uniform(0, 2 * math.pi) for _ in range(period))] for _ in range(period)]


def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def perlin(x, y, grads, period):
    """Gradient noise on a lattice that wraps every `period` cells, in roughly -0.7 to 0.7."""
    x0, y0 = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - x0, y - y0

    def dot(ix, iy, dx, dy):
        gx, gy = grads[iy % period][ix % period]
        return gx * dx + gy * dy

    n00 = dot(x0, y0, fx, fy)
    n10 = dot(x0 + 1, y0, fx - 1, fy)
    n01 = dot(x0, y0 + 1, fx, fy - 1)
    n11 = dot(x0 + 1, y0 + 1, fx - 1, fy - 1)
    u, v = fade(fx), fade(fy)
    return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v


def main():
    rng = random.Random(4)
    octaves = [(p, w, gradients(p, rng)) for p, w in zip(PERIODS, WEIGHTS)]
    rows = []
    for j in range(SIZE):
        row = bytearray()
        for i in range(SIZE):
            n = sum(w * perlin(i * p / SIZE, j * p / SIZE, g, p) for p, w, g in octaves)
            # Bright where the noise crosses zero: the web of lines caustics make.
            a = max(0.0, 1 - abs(n) * SHARPNESS) ** 1.6
            a = round(a * (LEVELS - 1)) / (LEVELS - 1)
            row += bytes((255, round(a * 255)))
        rows.append(bytes(row))

    raw = b''.join(b'\x00' + r for r in rows)

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    # Grey + alpha, 8 bits each: white everywhere, the lines in the alpha.
    png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 4, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    with open('public/caustics.png', 'wb') as f:
        f.write(png)
    print('caustics.png', len(png), 'bytes')


if __name__ == '__main__':
    main()

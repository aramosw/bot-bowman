"""Draws the app icons: the logo's lower-case s (Hanken Grotesk, bold; outline in scripts/icon-s.json)
over five beads of lane rope (red, blue, yellow, blue, red), on a transparent background.

Writes public/favicon.svg (the s turns white when the browser is in dark mode), favicon.ico, the
PWA PNGs (transparent), and the two that platforms show on a tile of their own: the maskable icon
and the Apple touch icon, on white, since phones fill transparency in black.

Pure Python, no image library: the s is filled by scanlines (non-zero winding, 4 sub-rows a pixel),
the floats by signed distance to their rounded rectangles.

Run from the repo root: python scripts/make-icons.py
"""
import json
import math
import struct
import zlib

INK = (11, 18, 32)
WHITE = (255, 255, 255)
FLOAT_COLOURS = [(239, 83, 80), (95, 134, 232), (255, 197, 61), (95, 134, 232), (239, 83, 80)]
# The rope, in the 120-unit box: five beads under the s (a bead is a float as wide as it is tall).
FLOAT_W, FLOAT_H, FLOAT_GAP, ROPE_Y = 9.0, 9.0, 2.5, 78.0
ROPE_X0 = 60 - (5 * FLOAT_W + 4 * FLOAT_GAP) / 2

with open('scripts/icon-s.json') as f:
    S_CONTOURS = json.load(f)


def floats():
    return [(ROPE_X0 + i * (FLOAT_W + FLOAT_GAP), ROPE_Y, FLOAT_W, FLOAT_H) for i in range(5)]


def sdf_round_rect(px, py, x, y, w, h, r):
    cx, cy = x + w / 2, y + h / 2
    qx = abs(px - cx) - (w / 2 - r)
    qy = abs(py - cy) - (h / 2 - r)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def s_coverage(size, k, offset):
    """Coverage of the s for each pixel, from scanlines at 4 sub-rows a pixel."""
    edges = []
    for contour in S_CONTOURS:
        pts = [(x * k + offset, y * k + offset) for x, y in contour]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
            if y0 != y1:
                edges.append((x0, y0, x1, y1))
    cov = [[0.0] * size for _ in range(size)]
    sub = 4
    for j in range(size):
        row = cov[j]
        for s in range(sub):
            y = j + (s + 0.5) / sub
            crossings = []
            for x0, y0, x1, y1 in edges:
                if (y0 <= y < y1) or (y1 <= y < y0):
                    x = x0 + (y - y0) * (x1 - x0) / (y1 - y0)
                    crossings.append((x, 1 if y1 > y0 else -1))
            crossings.sort()
            wind = 0
            for (xa, d), nxt in zip(crossings, crossings[1:] + [None]):
                wind += d
                if wind == 0 or nxt is None:
                    continue
                xb = nxt[0]
                # Add the span [xa, xb) with exact horizontal coverage.
                a, b = max(xa, 0.0), min(xb, float(size))
                if b <= a:
                    continue
                ia, ib = int(a), int(b)
                if ia == ib:
                    row[ia] += (b - a) / sub
                    continue
                row[ia] += (ia + 1 - a) / sub
                for i in range(ia + 1, min(ib, size)):
                    row[i] += 1 / sub
                if ib < size:
                    row[ib] += (b - ib) / sub
    return cov


def render(size, *, scale=1.0, background=None):
    """RGBA rows. `scale` shrinks the mark about the centre; `background` fills the square."""
    k = size / 120 * scale
    offset = size / 2 - 60 * k
    cov = s_coverage(size, k, offset)
    rects = [(x * k + offset, y * k + offset, w * k, h * k, h * k / 2) for x, y, w, h in floats()]
    rows = []
    for j in range(size):
        row = bytearray()
        py = j + 0.5
        for i in range(size):
            px = i + 0.5
            # Premultiplied-free compositing over transparent or the background.
            r, g, b, a = (*background, 1.0) if background else (0, 0, 0, 0.0)

            def over(colour, c):
                nonlocal r, g, b, a
                if c <= 0:
                    return
                c = min(c, 1.0)
                na = c + a * (1 - c)
                r = (colour[0] * c + r * a * (1 - c)) / na
                g = (colour[1] * c + g * a * (1 - c)) / na
                b = (colour[2] * c + b * a * (1 - c)) / na
                a = na

            over(INK, cov[j][i])
            for (x, y, w, h, rr), col in zip(rects, FLOAT_COLOURS):
                if x - 1 <= px <= x + w + 1 and y - 1 <= py <= y + h + 1:
                    over(col, 0.5 - sdf_round_rect(px, py, x, y, w, h, rr))
            row += bytes((round(r), round(g), round(b), round(a * 255)))
        rows.append(bytes(row))
    return rows


def png(rows):
    size = len(rows)
    raw = b''.join(b'\x00' + r for r in rows)

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def ico(pngs):
    """An ICO holding PNG images (supported by every current browser)."""
    head = struct.pack('<HHH', 0, 1, len(pngs))
    entries, offset, body = b'', 6 + 16 * len(pngs), b''
    for size, data in pngs:
        entries += struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
        body += data
    return head + entries + body


def svg():
    path = ''.join('M' + ' L'.join(f'{x:g} {y:g}' for x, y in contour) + 'Z' for contour in S_CONTOURS)
    rope = ''.join(
        f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{h / 2:g}" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>'
        for (x, y, w, h), c in zip(floats(), FLOAT_COLOURS)
    )
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">'
            '<style>.s{fill:#0b1220}@media (prefers-color-scheme: dark){.s{fill:#ffffff}}</style>'
            f'<path class="s" d="{path}"/>{rope}</svg>\n')


def write(path, data):
    with open(path, 'wb') as f:
        f.write(data)


if __name__ == '__main__':
    write('public/favicon.svg', svg().encode())
    for size in (64, 192, 512):
        write(f'public/pwa-{size}x{size}.png', png(render(size, scale=1.1)))
    write('public/maskable-icon-512x512.png', png(render(512, scale=0.85, background=WHITE)))
    write('public/apple-touch-icon-180x180.png', png(render(180, scale=0.95, background=WHITE)))
    write('public/favicon.ico', ico([(s, png(render(s, scale=1.25))) for s in (16, 32, 48)]))
    print('icons written')

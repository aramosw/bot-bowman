"""Draws the app icons: the logo's rope ampersand (five floats: red, blue, yellow, blue, red) on an
ink square. Writes public/favicon.svg, the PWA PNGs and favicon.ico. Pure Python, no image library:
each pixel's coverage comes from a signed distance to the rounded rectangles.

Run from the repo root: python scripts/make-icons.py
"""
import math
import struct
import zlib

INK = (11, 18, 32)
FLOATS = [(239, 83, 80), (95, 134, 232), (255, 197, 61), (95, 134, 232), (239, 83, 80)]


def layout(size, inset):
    """Float rectangles (x, y, w, h, r) for a square icon, the row spanning `inset` of the width."""
    span = size * inset
    gap = span * 0.05
    w = (span - gap * 4) / 5
    h = w * 0.66
    x0 = (size - span) / 2
    y = (size - h) / 2
    return [(x0 + i * (w + gap), y, w, h, h / 2) for i in range(5)]


def sdf_round_rect(px, py, x, y, w, h, r):
    cx, cy = x + w / 2, y + h / 2
    qx = abs(px - cx) - (w / 2 - r)
    qy = abs(py - cy) - (h / 2 - r)
    outside = math.hypot(max(qx, 0), max(qy, 0))
    return outside + min(max(qx, qy), 0) - r


def render(size, *, radius_frac, inset):
    """RGBA rows. radius_frac 0 gives a full square (maskable, Apple touch)."""
    floats = layout(size, inset)
    bg_r = size * radius_frac
    rows = []
    for j in range(size):
        row = bytearray()
        py = j + 0.5
        for i in range(size):
            px = i + 0.5
            # background
            a_bg = 1.0 if radius_frac == 0 else min(max(0.5 - sdf_round_rect(px, py, 0, 0, size, size, bg_r), 0), 1)
            r, g, b = INK
            for (x, y, w, h, rr), col in zip(floats, FLOATS):
                if px < x - 1 or px > x + w + 1 or py < y - 1 or py > y + h + 1:
                    continue
                c = min(max(0.5 - sdf_round_rect(px, py, x, y, w, h, rr), 0), 1)
                if c > 0:
                    r = round(r * (1 - c) + col[0] * c)
                    g = round(g * (1 - c) + col[1] * c)
                    b = round(b * (1 - c) + col[2] * c)
            row += bytes((r, g, b, round(255 * a_bg)))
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
    size = 512
    rects = ''.join(
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r:.1f}" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>'
        for (x, y, w, h, r), c in zip(layout(size, 0.78), FLOATS)
    )
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0b1220"/>{rects}</svg>\n'


def write(path, data):
    with open(path, 'wb') as f:
        f.write(data)


if __name__ == '__main__':
    write('public/favicon.svg', svg().encode())
    for size in (64, 192, 512):
        write(f'public/pwa-{size}x{size}.png', png(render(size, radius_frac=0.22, inset=0.78)))
    # Maskable: full bleed, the floats inside the 80% safe circle.
    write('public/maskable-icon-512x512.png', png(render(512, radius_frac=0, inset=0.6)))
    # iOS rounds the corners itself and shows no transparency.
    write('public/apple-touch-icon-180x180.png', png(render(180, radius_frac=0, inset=0.68)))
    write('public/favicon.ico', ico([(s, png(render(s, radius_frac=0.22, inset=0.86))) for s in (16, 32, 48)]))
    print('icons written')

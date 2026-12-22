"""Draws the PNG app icons from the same geometry as public/icon.svg (standard library only)."""
import struct, zlib

LINES = [
    ([(24, 9), (12, 16), (12, 44), (26, 54)], 3, (58, 74, 107)),
    ([(40, 9), (52, 16), (52, 44), (38, 54)], 3, (58, 74, 107)),
    ([(19, 34), (32, 19), (45, 34)], 5, (232, 239, 255)),
    ([(21, 45), (32, 33), (43, 45)], 5, (53, 214, 255)),
]
BG = (6, 8, 15)

def dist(px, py, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)))
    return ((px - a[0] - t * dx) ** 2 + (py - a[1] - t * dy) ** 2) ** 0.5

def png(size, path, zoom=1.0):
    scale = 64 / size
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            px, py = 32 + ((x + 0.5) * scale - 32) / zoom, 32 + ((y + 0.5) * scale - 32) / zoom
            color = BG
            for points, width, ink in LINES:
                d = min(dist(px, py, a, b) for a, b in zip(points, points[1:]))
                k = max(0.0, min(1.0, (width / 2 - d) / scale + 0.5))
                color = tuple(round(c + (i - c) * k) for c, i in zip(color, ink))
            rows.extend(color)
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b''))

for s in (192, 512):
    png(s, f'public/icon-{s}.png')
# Maskable: the mark stays inside the safe circle whatever shape the launcher cuts.
png(512, 'public/icon-maskable-512.png', 0.8)

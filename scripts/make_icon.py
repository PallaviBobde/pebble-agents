"""Regenerate the Pebble Agents app icon master.

The original icons drew the mark at ~110px inside a 512px transparent canvas,
so macOS scaled the *canvas* to fit and the visible mark ended up a speck in the
corner of a white tile. This draws the mark full-bleed at 1024px instead.

Run:  python3 scripts/make_icon.py && pnpm tauri icon src-tauri/icons/icon.png
"""

import re

from PIL import Image, ImageDraw

CANVAS = 1024
# Apple's macOS app-icon grid: the shape occupies 824 of the 1024 canvas, the
# rest is the shadow gutter every native icon leaves. Filling the whole canvas
# makes an app look oversized next to Safari and Mail in the Dock.
SHAPE = 824
SS = 2  # supersample factor for edge antialiasing

# A warm charcoal plate. The mark on it comes from public/pebble-icon.svg, which
# the app shows too. docs/index.html (#mark) holds a copy.
PLATE_TOP = (38, 35, 31)
PLATE_BOTTOM = (20, 19, 17)
MARK = "public/pebble-icon.svg"


def squircle_mask(size: int, n: float = 5.0) -> Image.Image:
    """Superellipse |x|^n + |y|^n = 1 — the continuous curve Apple uses, which
    reads noticeably rounder in the corners than a plain rounded rectangle."""
    m = Image.new("L", (size, size), 0)
    px = m.load()
    r = size / 2
    for y in range(size):
        v = abs((y + 0.5 - r) / r) ** n
        if v > 1:
            continue
        # Solve for the x half-width at this row instead of testing every pixel.
        half = (1 - v) ** (1 / n) * r
        x0, x1 = int(r - half), int(r + half)
        for x in range(x0, x1):
            px[x, y] = 255
    return m


def gradient(size: int) -> Image.Image:
    g = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(g)
    for i in range(size):
        t = i / (size - 1)
        d.line(
            [(0, i), (size, i)],
            fill=tuple(round(a + (b - a) * t) for a, b in zip(PLATE_TOP, PLATE_BOTTOM)),
        )
    return g


def outline(d: str) -> list[tuple[float, float]]:
    """Points along an SVG path made of one M and cubic C segments."""
    n = [float(v) for v in re.findall(r"-?[\d.]+", d)]
    p = list(zip(n[::2], n[1::2]))
    points = []
    for i in range(0, len(p) - 1, 3):
        a, b, c, e = p[i : i + 4]
        for step in range(24):
            t = step / 24
            w = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3)
            points.append(tuple(sum(k * q[axis] for k, q in zip(w, (a, b, c, e))) for axis in (0, 1)))
    return points


def draw_mark(img: Image.Image, size: int) -> None:
    """The pebble, its eyes and its small friend, read from the SVG."""
    d = ImageDraw.Draw(img)
    u = size / 100  # one percent of the tile, so all numbers read as percentages
    with open(MARK) as f:
        svg = f.read()
    stones = re.findall(r'<path id="[^"]+" d="([^"]+)" fill="([^"]+)"', svg)
    eyes = re.findall(r'<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)"', svg)
    assert len(stones) == 2 and len(eyes) == 2, f"unexpected shapes in {MARK}"
    for path, fill in stones:
        d.polygon([(x * u, y * u) for x, y in outline(path)], fill=fill)
    for x, y, rx, ry in ([float(v) * u for v in eye] for eye in eyes):
        d.ellipse([x - rx, y - ry, x + rx, y + ry], fill=PLATE_BOTTOM)


def build() -> Image.Image:
    big = SHAPE * SS
    tile = gradient(big)
    draw_mark(tile, big)
    tile.putalpha(squircle_mask(big))
    tile = tile.resize((SHAPE, SHAPE), Image.LANCZOS)

    out = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    off = (CANVAS - SHAPE) // 2
    out.paste(tile, (off, off), tile)
    return out


if __name__ == "__main__":
    icon = build()
    # A visibly-empty icon is exactly the bug this script exists to fix, so
    # assert the mark actually covers the tile before overwriting anything.
    bbox = icon.getbbox()
    assert bbox, "icon is fully transparent"
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    assert w > CANVAS * 0.7 and h > CANVAS * 0.7, f"mark only fills {w}x{h} of {CANVAS}"

    icon.save("src-tauri/icons/icon.png")
    print(f"wrote src-tauri/icons/icon.png — art fills {w}x{h} of {CANVAS}")

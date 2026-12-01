"""
Generator logo LockIn — palet warna diselaraskan dengan style.css.

Jalankan:  python tools/generate_logo.py
Output:
  public/assets/logo.png     256x256  (header, transparan)
  public/assets/favicon.png   64x64   (tab browser)
  public/assets/logo.svg              (skalar, hi-dpi / cetak)

Palet (identik dengan :root di public/style.css):
  --primary      #0284c7
  --accent       #01a3e4

Desain: badge rounded-square bergradien primary->accent, dengan siluet gembok
(padlock) putih. Lubang kunci di badan gembok di-cutout sehingga gradien tembus —
tidak ada detail tipis yang hilang saat dirender 40px di header.
"""

import math
import os
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

# ---------- Palet ----------
# Varian dipilih lewat env LOGO_VARIANT: "brass" (default) atau "blue"
_VARIANT = os.environ.get("LOGO_VARIANT", "brass").lower()

PALETTES = {
    # kuningan: selaras --accent #965a05 di style.css
    "brass": {"primary": (0x96, 0x5A, 0x05), "accent": (0xC0, 0x84, 0x1B),
              "hex1": "#965a05", "hex2": "#c0841b"},
    # biru lama, disimpan sebagai pembanding
    "blue": {"primary": (0x02, 0x84, 0xC7), "accent": (0x01, 0xA3, 0xE4),
             "hex1": "#0284c7", "hex2": "#01a3e4"},
}
_P = PALETTES.get(_VARIANT, PALETTES["brass"])
PRIMARY = _P["primary"]
ACCENT = _P["accent"]
WHITE = (0xFF, 0xFF, 0xFF)

BASE = 256
SS = 8          # supersample factor untuk anti-aliasing
S = BASE * SS

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "public" / "assets"


def lerp(a: int, b: int, t: float) -> int:
    return round(a + (b - a) * t)


def gradient_square(size: int) -> Image.Image:
    """Gradien diagonal PRIMARY (kiri-atas) -> ACCENT (kanan-bawah)."""
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        ty = y / size
        for x in range(size):
            t = min(1.0, (x / size) * 0.45 + ty * 0.55)
            px[x, y] = (
                lerp(PRIMARY[0], ACCENT[0], t),
                lerp(PRIMARY[1], ACCENT[1], t),
                lerp(PRIMARY[2], ACCENT[2], t),
            )
    return img


def rounded_mask(size: int, radius: float) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, size - 1, size - 1], radius=radius, fill=255
    )
    return mask


def padlock_mask(size: int) -> Image.Image:
    """Siluet gembok putih: shackle (busur) + badan rounded rect."""
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)

    body_w = 0.470 * size
    body_h = 0.335 * size
    body_top = 0.455 * size
    body_r = 0.075 * size
    bx0 = (size - body_w) / 2
    bx1 = bx0 + body_w

    # shackle: busur setengah lingkaran, ujung masuk ke badan
    r_out = 0.152 * size
    stroke = 0.074 * size
    cx = size / 2
    cy = body_top + 0.018 * size
    d.arc(
        [cx - r_out, cy - r_out, cx + r_out, cy + r_out],
        start=180,
        end=360,
        fill=255,
        width=round(stroke),
    )

    # badan gembok
    d.rounded_rectangle(
        [bx0, body_top, bx1, body_top + body_h], radius=body_r, fill=255
    )
    return m


def keyhole_mask(size: int) -> Image.Image:
    """Lubang kunci: bulatan atas + batang meruncing ke bawah (trapesium)."""
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)

    cx = size / 2
    body_top = 0.455 * size
    body_h = 0.335 * size
    cy = body_top + body_h * 0.40          # pusat bulatan lubang kunci
    r = 0.047 * size

    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)

    stem_bot = body_top + body_h * 0.775
    top_half = r * 0.52
    bot_half = r * 0.92
    d.polygon(
        [
            (cx - top_half, cy + r * 0.35),
            (cx + top_half, cy + r * 0.35),
            (cx + bot_half, stem_bot),
            (cx - bot_half, stem_bot),
        ],
        fill=255,
    )
    return m


def build_logo() -> Image.Image:
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # 1) Badge rounded-square bergradien
    radius = 0.235 * S
    badge = gradient_square(S).convert("RGBA")
    badge.putalpha(rounded_mask(S, radius))
    canvas.alpha_composite(badge)

    # 2) Mask gembok dikurangi lubang kunci -> gradien tembus di lubang
    lock = padlock_mask(S)
    hole = keyhole_mask(S)
    glyph = ImageChops.subtract(lock, hole)

    # 3) Tempel siluet putih memakai mask hasil pengurangan
    white = Image.new("RGBA", (S, S), WHITE + (255,))
    white.putalpha(glyph)
    canvas.alpha_composite(white)

    return canvas


SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="LockIn">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{h1}"/>
      <stop offset="1" stop-color="{h2}"/>
    </linearGradient>
    <mask id="m">
      <rect width="256" height="256" fill="#000"/>
      <path fill="#fff" d="M109.1 91.6a19 19 0 0 1 37.8 0v25.1h-37.8z"/>
      <path fill="#fff" d="M96.4 118.3h63.2a19.2 19.2 0 0 1 19.2 19.2v47.3a19.2 19.2 0 0 1-19.2 19.2H96.4a19.2 19.2 0 0 1-19.2-19.2v-47.3a19.2 19.2 0 0 1 19.2-19.2z"/>
      <path fill="#000" d="M128 137.2a12 12 0 0 1 6.2 22.3l2.6 13.9h-17.6l2.6-13.9a12 12 0 0 1 6.2-22.3z"/>
    </mask>
  </defs>
  <rect width="256" height="256" rx="60" fill="url(#g)" mask="url(#m)" />
  <rect width="256" height="256" rx="60" fill="url(#g)" />
  <g mask="url(#m)">
    <rect width="256" height="256" fill="#ffffff"/>
  </g>
</svg>
"""


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    master = build_logo()

    logo = master.resize((256, 256), Image.LANCZOS)
    logo.save(ASSETS / f"logo_{_VARIANT}.png", optimize=True)

    favicon = master.resize((64, 64), Image.LANCZOS)
    favicon.save(ASSETS / f"favicon_{_VARIANT}.png", optimize=True)

    (ASSETS / f"logo_{_VARIANT}.svg").write_text(
        SVG.format(h1=_P["hex1"], h2=_P["hex2"]), encoding="utf-8")

    print(f"logo_{_VARIANT}.png    {logo.size}  {(ASSETS / f'logo_{_VARIANT}.png').stat().st_size} bytes")
    print(f"favicon_{_VARIANT}.png {favicon.size}  {(ASSETS / f'favicon_{_VARIANT}.png').stat().st_size} bytes")
    print(f"logo_{_VARIANT}.svg    {(ASSETS / f'logo_{_VARIANT}.svg').stat().st_size} bytes")


if __name__ == "__main__":
    main()

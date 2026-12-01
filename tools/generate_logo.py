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

# Glyph dipilih lewat env LOGO_GLYPH: "key" (default) atau "padlock"
_GLYPH = os.environ.get("LOGO_GLYPH", "key").lower()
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


def key_mask(size: int) -> Image.Image:
    """Siluet kunci horizontal: kepala bulat + batang + gigi bertingkat di kanan."""
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)

    cx = 0.255 * size          # pusat kepala (dikecilkan & digeser kiri)
    cy = 0.500 * size
    r_head = 0.132 * size
    thick = 0.104 * size       # tebal batang
    x_end = 0.885 * size

    # kepala
    d.ellipse([cx - r_head, cy - r_head, cx + r_head, cy + r_head], fill=255)

    # batang
    d.rounded_rectangle(
        [cx, cy - thick / 2, x_end, cy + thick / 2],
        radius=thick * 0.30, fill=255,
    )

    # gigi bertingkat: dua takik turun, yang kanan lebih panjang
    tooth_w = 0.072 * size
    for x0, h in ((0.630 * size, 0.150 * size), (0.735 * size, 0.205 * size)):
        d.rounded_rectangle(
            [x0, cy + thick * 0.30, x0 + tooth_w, cy + thick * 0.30 + h],
            radius=tooth_w * 0.20, fill=255,
        )

    # step kecil naik di ujung batang (membedakan dari sendok)
    d.rounded_rectangle(
        [x_end - 0.058 * size, cy - thick * 0.30 - 0.072 * size, x_end, cy],
        radius=tooth_w * 0.20, fill=255,
    )
    return m


def key_bow_mask(size: int) -> Image.Image:
    """Lubang di kepala kunci (cutout) — cincin tetap tebal di ukuran kecil."""
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    cx = 0.255 * size
    cy = 0.500 * size
    r = 0.045 * size
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return m


def build_logo() -> Image.Image:
    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # 1) Badge rounded-square bergradien
    radius = 0.235 * S
    badge = gradient_square(S).convert("RGBA")
    badge.putalpha(rounded_mask(S, radius))
    canvas.alpha_composite(badge)

    # 2) Siluet glyph dikurangi cutout -> gradien tembus di lubang
    if _GLYPH == "key":
        body, hole = key_mask(S), key_bow_mask(S)
    else:
        body, hole = padlock_mask(S), keyhole_mask(S)
    glyph = ImageChops.subtract(body, hole)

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
      <circle cx="65.3" cy="128" r="33.8"/>
      <rect x="65.3" y="114.7" width="161.3" height="26.6" rx="8"/>
      <rect x="161.3" y="136" width="18.4" height="38.4" rx="3.7"/>
      <rect x="188.2" y="136" width="18.4" height="52.5" rx="3.7"/>
      <rect x="211.7" y="120" width="14.9" height="8" rx="2.5"/>
      <circle cx="65.3" cy="128" r="11.5" fill="#000"/>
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
    logo.save(ASSETS / f"logo_{_VARIANT}_{_GLYPH}.png", optimize=True)

    favicon = master.resize((64, 64), Image.LANCZOS)
    favicon.save(ASSETS / f"favicon_{_VARIANT}_{_GLYPH}.png", optimize=True)

    (ASSETS / f"logo_{_VARIANT}_{_GLYPH}.svg").write_text(
        SVG.format(h1=_P["hex1"], h2=_P["hex2"]), encoding="utf-8")

    stem = f"{_VARIANT}_{_GLYPH}"
    print(f"logo_{stem}.png    {logo.size}  {(ASSETS / f'logo_{stem}.png').stat().st_size} bytes")
    print(f"favicon_{stem}.png {favicon.size}  {(ASSETS / f'favicon_{stem}.png').stat().st_size} bytes")
    print(f"logo_{stem}.svg    {(ASSETS / f'logo_{stem}.svg').stat().st_size} bytes")


if __name__ == "__main__":
    main()

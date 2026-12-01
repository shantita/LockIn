"""Verifikasi rasio kontras token warna style.css terhadap WCAG AA.

Membaca blok :root dari style.css, lalu menguji pasangan warna yang benar-benar
dipakai di halaman. Gagal (exit 1) bila ada pasangan di bawah 4.5:1.
"""
import re
import sys
from pathlib import Path

CSS = Path(__file__).resolve().parent.parent / "public" / "style.css"

# Pasangan yang dipakai nyata di UI: (nama, foreground, background)
PAIRS = [
    ("body text",            "--text",           "--bg"),
    ("secondary text",       "--text-secondary", "--bg"),
    ("muted text on page",   "--text-muted",     "--bg"),
    ("muted text on surface", "--text-muted",    "--surface"),
    ("muted text on alt",    "--text-muted",     "--surface-alt"),
    ("accent on page",       "--accent",         "--bg"),
    ("accent on surface",    "--accent",         "--surface"),
    ("accent text on soft",  "--accent",         "--accent-soft"),
    ("success on surface",   "--success",        "--surface"),
    ("danger on surface",    "--danger",         "--surface"),
    ("warning on surface",   "--warning",        "--surface"),
    ("white on accent",      "#ffffff",          "--accent"),
    ("white on danger",      "#ffffff",          "--danger"),
    ("white on text",        "#ffffff",          "--text"),
]

MIN_NORMAL = 4.5


def parse_vars(css: str) -> dict:
    root = re.search(r":root\s*\{(.*?)\}", css, re.S)
    if not root:
        raise SystemExit("blok :root tidak ditemukan")
    out = {}
    for name, value in re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", root.group(1)):
        out[name] = value.strip()
    return out


def flatten(value: str, variables: dict, base: str = "#f7f4ee") -> str:
    """Ubah nilai (hex, atau rgba di atas base) menjadi hex solid."""
    value = value.strip()
    if value.startswith("#"):
        return value
    m = re.match(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)", value)
    if not m:
        return base
    r, g, b = (float(m.group(i)) for i in (1, 2, 3))
    a = float(m.group(4)) if m.group(4) else 1.0
    br, bg_, bb = (int(base.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    r = round(r * a + br * (1 - a))
    g = round(g * a + bg_ * (1 - a))
    b = round(b * a + bb * (1 - a))
    return f"#{r:02x}{g:02x}{b:02x}"


def resolve(token: str, variables: dict) -> str:
    if token.startswith("#"):
        return token
    raw = variables.get(token)
    if raw is None:
        raise SystemExit(f"variabel {token} tidak dideklarasikan")
    return raw


def luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

    def f(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrast(a: str, b: str) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def main() -> int:
    variables = parse_vars(CSS.read_text(encoding="utf-8"))
    base = variables.get("--bg", "#ffffff")
    print(f"{'pair':24} {'fg':>9} {'bg':>9} {'ratio':>6}  need  status")
    fails = 0
    for name, fg_token, bg_token in PAIRS:
        fg = flatten(resolve(fg_token, variables), variables, base)
        bg = flatten(resolve(bg_token, variables), variables, base)
        ratio = contrast(fg, bg)
        ok = ratio >= MIN_NORMAL
        fails += 0 if ok else 1
        print(f"{name:24} {fg:>9} {bg:>9} {ratio:6.2f}  "
              f"{MIN_NORMAL:>4}  {'PASS' if ok else 'FAIL'}")

    if fails:
        print(f"\nGAGAL: {fails} pasangan di bawah {MIN_NORMAL}:1")
        return 1
    print(f"\nOK semua {len(PAIRS)} pasangan >= {MIN_NORMAL}:1")
    return 0


sys.exit(main())

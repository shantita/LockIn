"""Verifikasi setiap kelas yang dipakai HTML/JS punya aturan di style.css.

Menangkap kelas yang hilang setelah CSS ditulis ulang.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"

css = (PUB / "style.css").read_text(encoding="utf-8")

# Kelas yang didefinisikan di CSS
css_classes = set(re.findall(r"\.([a-zA-Z][\w-]*)", css))
# Buang yang muncul di dalam url() / angka desimal palsu
css_classes = {c for c in css_classes if not c.isdigit()}

used = {}

# Kelas dari HTML
for html_name in ("index.html", "admin.html"):
    html = (PUB / html_name).read_text(encoding="utf-8")
    for attr in re.findall(r'class="([^"]*)"', html):
        for c in attr.split():
            if "$" in c or "{" in c:
                continue
            used.setdefault(c, set()).add(html_name)

# Kelas dari JS (template literal & classList)
for js_name in ("app.js", "admin.js"):
    js = (PUB / js_name).read_text(encoding="utf-8")
    for attr in re.findall(r'class="([^"]*)"', js):
        for c in attr.split():
            if "$" in c or "{" in c or c in ("?", ":", "||", "===", "0"):
                continue
            used.setdefault(c, set()).add(js_name)
    for c in re.findall(r'classList\.(?:add|remove|toggle)\("([^"]+)"\)', js):
        used.setdefault(c, set()).add(js_name)

# Kelas yang memang disediakan untuk dipakai JS tapi tidak wajib ada di CSS
IGNORE = {
    "hidden",       # didefinisikan
    "invalid",      # hanya penanda state, gaya lewat .form-field input.invalid
    "open",         # .main-nav.open
    "active",       # .zone-card.active / .tab-btn.active
    "modal-open",   # body.modal-open
    # Penanda tombol untuk event delegation di app.js — tidak pernah bergaya
    "btn-delete-rental",
    "btn-extend-rental",
    "btn-rent-locker",
    "btn-return-rental",
    "form-card",    # pembungkus form, gayanya sudah dari .card
}

missing = []
for c, where in sorted(used.items()):
    if c in IGNORE:
        continue
    if c not in css_classes:
        missing.append((c, sorted(where)))

print(f"Kelas dipakai HTML/JS : {len(used)}")
print(f"Kelas didefinisikan CSS: {len(css_classes)}")

if missing:
    print(f"\nHILANG {len(missing)} kelas tidak punya aturan CSS:")
    for c, where in missing:
        print(f"  .{c:<24} dipakai di {', '.join(where)}")
    sys.exit(1)

print("\nOK semua kelas yang dipakai punya aturan CSS.")

# Cek variabel CSS yang dirujuk tapi tidak dideklarasikan
declared = set(re.findall(r"^\s*(--[\w-]+)\s*:", css, re.M))
referenced = set(re.findall(r"var\((--[\w-]+)", css))
undeclared = sorted(referenced - declared)
if undeclared:
    print(f"\nPERINGATAN var() tanpa deklarasi: {undeclared}")
    sys.exit(1)
print(f"OK {len(referenced)} variabel CSS terdeklarasi semua.")

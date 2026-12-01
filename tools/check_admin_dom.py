"""Verifikasi setiap id/kelas yang dirujuk admin.js ada di admin.html."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS = (ROOT / "public" / "admin.js").read_text(encoding="utf-8")
HTML = (ROOT / "public" / "admin.html").read_text(encoding="utf-8")
CSS = (ROOT / "public" / "style.css").read_text(encoding="utf-8")

html_ids = set(re.findall(r'id="([^"]+)"', HTML))
html_classes = set()
for attr in re.findall(r'class="([^"]+)"', HTML):
    html_classes.update(attr.split())

errors = []

# getElementById("x") dan querySelector("#x")
js_ids = set(re.findall(r'getElementById\("([^"]+)"\)', JS))
js_ids |= set(re.findall(r'querySelector(?:All)?\("#([^"\s]+)"\)', JS))

# id dinamis dengan template literal -> abaikan
dynamic = set(re.findall(r'getElementById\(`([^`]+)`\)', JS))

missing = sorted(i for i in js_ids if i not in html_ids)
if missing:
    errors.append(f"id dirujuk JS tapi tidak ada di HTML: {missing}")

# id yang dibuat via template (err-${id}) -> cek prefix
for d in dynamic:
    if "${" not in d:
        if d not in html_ids:
            errors.append(f"id template statis tidak ada: {d}")

# Kelas CSS yang dipakai JS via classList
js_classes = set(re.findall(r'classList\.(?:add|remove|toggle)\("([^"]+)"\)', JS))
js_classes |= set(re.findall(r'className = "([^"]+)"', JS))
missing_cls = sorted(c for c in js_classes if c and c not in html_classes and f".{c}" not in CSS)
if missing_cls:
    errors.append(f"kelas dipakai JS tapi tidak ada di CSS/HTML: {missing_cls}")

# id di HTML yang dipakai tapi tidak pernah dideklarasikan di JS (info saja)
unused = sorted(i for i in html_ids if i.startswith("err-") and i[4:] not in JS)

print(f"HTML id       : {len(html_ids)}")
print(f"JS getElementById: {len(js_ids)}")
print(f"JS classList  : {len(js_classes)}")

if errors:
    print("\nGAGAL:")
    for e in errors:
        print("  -", e)
    sys.exit(1)

print("\nOK semua id & kelas yang dirujuk admin.js tersedia.")
if unused:
    print(f"(info) {len(unused)} slot err-* belum dipakai JS: {unused}")

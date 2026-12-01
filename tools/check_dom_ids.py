"""Cek semua id yang dirujuk admin.js ada di admin.html; begitu juga app.js vs index.html."""
import re
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent


def ids_in_html(path):
    html = path.read_text(encoding="utf-8")
    return set(re.findall(r'\bid="([^"]+)"', html))


def ids_in_js(path):
    js = path.read_text(encoding="utf-8")
    return set(re.findall(r'getElementById\("([^"]+)"\)', js))


pairs = [
    ("public/admin.html", "public/admin.js"),
    ("public/index.html", "public/app.js"),
]

failed = 0
for html_rel, js_rel in pairs:
    have = ids_in_html(ROOT / html_rel)
    want = ids_in_js(ROOT / js_rel)
    missing = sorted(want - have)
    print(f"\n{js_rel} -> {html_rel}")
    print(f"  dirujuk: {len(want)}  ada: {len(have)}  hilang: {len(missing)}")
    if missing:
        failed += 1
        for m in missing:
            print(f"    MISSING id=\"{m}\"")

# id yang di-generate dinamis oleh JS (tidak perlu ada di HTML statis)
DYNAMIC = {"err-reject-alasan"}
for html_rel, js_rel in pairs:
    pass

print("\n" + "=" * 44)
print("OK semua id terpenuhi" if failed == 0 else f"{failed} file punya id hilang")
raise SystemExit(1 if failed else 0)

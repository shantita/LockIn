"""Ukur overflow pada lebar CSS asli (390px dsb) memakai iframe harness.

Edge headless menolak window di bawah ~500px CSS, jadi halaman uji dibungkus
iframe selebar target. Skrip mengukur scrollWidth di dalam iframe, tempat
media query benar-benar aktif pada lebar itu.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
TMP = Path.home() / "AppData/Local/Temp/lockin_frame"

HARNESS = """<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  html,body{{margin:0;padding:0;background:#fff}}
  iframe{{border:0;display:block;width:{w}px;height:1400px}}
  pre{{font:12px monospace;white-space:pre-wrap;margin:8px;padding:8px;
      background:#111;color:#0f0}}
</style></head><body>
<iframe id="f" src="{src}"></iframe>
<pre id="out">PENDING</pre>
<script>
const f = document.getElementById('f');
f.addEventListener('load', () => setTimeout(measure, 600));
function measure() {{
  const out = document.getElementById('out');
  let doc, win;
  try {{ doc = f.contentDocument; win = f.contentWindow; }}
  catch (e) {{ out.textContent = 'CROSS_ORIGIN ' + e.message; return; }}
  if (!doc || !doc.documentElement) {{ out.textContent = 'NO_DOC'; return; }}
  const vw = win.innerWidth;
  const rows = [];
  const all = doc.querySelectorAll('*');
  for (const el of all) {{
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const over = Math.round(r.right - vw);
    if (over > 1) {{
      rows.push(el.tagName.toLowerCase() + '.' +
                (el.getAttribute('class') || '').slice(0, 46) +
                ' | w=' + Math.round(r.width) + ' over=' + over);
    }}
  }}
  out.textContent = 'IFRAME_VW=' + vw +
    ' DOCSCROLL=' + doc.documentElement.scrollWidth +
    ' BODYSCROLL=' + doc.body.scrollWidth +
    ' COUNT=' + rows.length + '\\n' + rows.slice(0, 18).join('\\n');
}}
</script></body></html>
"""


def measure(page: str, width: int) -> str:
    TMP.mkdir(parents=True, exist_ok=True)
    harness = TMP / f"h_{page}_{width}.html"
    harness.write_text(
        HARNESS.format(w=width, src=(PUBLIC / page).as_uri()), encoding="utf-8"
    )
    proc = subprocess.run(
        [
            EDGE, "--headless=new", "--disable-gpu", "--no-sandbox",
            "--allow-file-access-from-files",
            "--user-data-dir=" + str(TMP / "prof"),
            "--window-size=1400,1600",
            "--virtual-time-budget=8000",
            "--dump-dom", harness.as_uri(),
        ],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    dom = proc.stdout or ""
    start = dom.find('<pre id="out">')
    if start == -1:
        return f"{page}@{width}: probe hilang (dom {len(dom)})"
    end = dom.find("</pre>", start)
    body = dom[start + len('<pre id="out">'):end]
    body = (body.replace("&lt;", "<").replace("&gt;", ">")
                .replace("&amp;", "&").replace("&quot;", '"'))
    return f"--- {page} @ {width}px ---\n{body.strip()}"


def main():
    widths = [int(w) for w in sys.argv[1:]] or [390, 414, 768, 1440]
    bad = 0
    for page in ("index.html", "admin.html"):
        for w in widths:
            res = measure(page, w)
            print(res)
            m = res.rsplit("COUNT=", 1)
            if len(m) == 2 and m[1][:1].isdigit() and int(m[1].split()[0]) > 0:
                bad += 1
    print("\nOK tidak ada overflow horizontal"
          if bad == 0 else f"\nGAGAL: {bad} kombinasi overflow")
    return 0 if bad == 0 else 1


sys.exit(main())

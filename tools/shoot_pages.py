"""Screenshot halaman pada lebar CSS asli memakai iframe harness.

Edge headless menolak window di bawah ~500px, jadi halaman dirender di dalam
iframe selebar target lalu di-screenshot seluruhnya.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
OUT = Path.home() / "AppData/Local/Temp/shots"
TMP = Path.home() / "AppData/Local/Temp/lockin_frame"

HARNESS = """<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  html,body{{margin:0;padding:0;background:#fff}}
  iframe{{border:0;display:block;width:{w}px;height:{h}px}}
</style></head><body>
<iframe src="{src}" scrolling="no"></iframe>
</body></html>
"""


def shot(page: str, width: int, height: int, name: str) -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    harness = TMP / f"shot_{page}_{width}.html"
    harness.write_text(
        HARNESS.format(w=width, h=height, src=(PUBLIC / page).as_uri()),
        encoding="utf-8",
    )
    target = OUT / name
    proc = subprocess.run(
        [
            EDGE, "--headless=new", "--disable-gpu", "--no-sandbox",
            "--allow-file-access-from-files",
            "--hide-scrollbars",
            "--user-data-dir=" + str(TMP / "shotprof"),
            f"--window-size={max(width + 20, 520)},{height + 20}",
            "--virtual-time-budget=8000",
            f"--screenshot={target}",
            harness.as_uri(),
        ],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    ok = "written" in (proc.stderr or "") or target.exists()
    print(f"{name}: {'OK' if ok else 'GAGAL'} {target}")


if __name__ == "__main__":
    shot("index.html", 390, 2900, "m390.png")
    shot("index.html", 768, 2400, "t768.png")

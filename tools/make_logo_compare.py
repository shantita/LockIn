"""Halaman perbandingan varian logo LockIn (warna x glyph)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "logo_compare.html"

HTML = """<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Perbandingan Logo LockIn</title>
<style>
  :root {
    --bg: #f7f4ee;
    --surface: #fdfbf7;
    --text: #1f1b16;
    --text-secondary: #554c41;
    --text-muted: #6b6154;
    --border: rgba(31, 27, 22, 0.1);
    --accent: #965a05;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 40px 24px;
    background: var(--bg); color: var(--text);
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    line-height: 1.6;
  }
  .wrap { max-width: 1040px; margin: 0 auto; }
  h1 { font-size: 24px; font-weight: 500; margin: 0 0 8px; }
  .lead { color: var(--text-secondary); margin: 0 0 32px; font-size: 14px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  @media (max-width: 760px) { .cols { grid-template-columns: 1fr; } }
  .card {
    background: var(--surface); border: 1px solid var(--border);
    border-radius: 12px; padding: 24px;
  }
  .card h2 { font-size: 13px; font-weight: 600; margin: 0 0 4px; }
  .card .sub { font-size: 12px; color: var(--text-muted); margin: 0 0 20px; }
  .brand { display: inline-flex; align-items: center; gap: 12px; }
  .brand img { width: 32px; height: 32px; object-fit: contain; display: block; }
  .brand-text { display: flex; flex-direction: column; line-height: 1.15; }
  .brand-text strong { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; }
  .brand-text small { font-size: 12px; color: var(--text-muted); }
  .header-demo {
    border: 1px solid var(--border); border-radius: 8px;
    padding: 14px 16px; background: var(--surface); margin-bottom: 20px;
  }
  .big { text-align: center; padding: 12px 0; }
  .big img { width: 112px; height: 112px; object-fit: contain; }
  .sizes { display: flex; align-items: center; justify-content: center;
           gap: 16px; padding: 12px 0 4px; }
  .sizes figure { margin: 0; text-align: center; }
  .sizes figcaption { font-size: 10px; color: var(--text-muted); margin-top: 6px; }
  .note {
    margin-top: 28px; padding: 16px; border-left: 2px solid var(--accent);
    background: rgba(150, 90, 5, 0.06); border-radius: 0 8px 8px 0;
    font-size: 13px; color: var(--text-secondary);
  }
  code { font-family: ui-monospace, "Cascadia Code", monospace; font-size: 12px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Logo LockIn — varian warna</h1>
  <p class="lead">Glyph kunci (bukan gembok). Dua pilihan warna, konteks header 32&nbsp;px,
     besar 112&nbsp;px, dan skala kecil.</p>

  <div class="cols">
    <div class="card">
      <h2>VARIAN A — KUNINGAN</h2>
      <p class="sub">Selaras <code>--accent #965a05</code></p>

      <div class="header-demo">
        <span class="brand">
          <img src="logo_brass_key.png" alt="Logo LockIn kuningan, kunci">
          <span class="brand-text">
            <strong>LockIn</strong>
            <small>Sewa loker kampus</small>
          </span>
        </span>
      </div>

      <div class="big"><img src="logo_brass_key.png" alt="Logo kuningan besar"></div>

      <div class="sizes">
        <figure><img src="logo_brass_key.png" width="32" height="32" alt=""><figcaption>32px</figcaption></figure>
        <figure><img src="logo_brass_key.png" width="24" height="24" alt=""><figcaption>24px</figcaption></figure>
        <figure><img src="logo_brass_key.png" width="16" height="16" alt=""><figcaption>16px</figcaption></figure>
      </div>
    </div>

    <div class="card">
      <h2>VARIAN B — BIRU</h2>
      <p class="sub">Warna lama <code>#0284c7 &rarr; #01a3e4</code></p>

      <div class="header-demo">
        <span class="brand">
          <img src="logo_blue_key.png" alt="Logo LockIn biru, kunci">
          <span class="brand-text">
            <strong>LockIn</strong>
            <small>Sewa loker kampus</small>
          </span>
        </span>
      </div>

      <div class="big"><img src="logo_blue_key.png" alt="Logo biru besar"></div>

      <div class="sizes">
        <figure><img src="logo_blue_key.png" width="32" height="32" alt=""><figcaption>32px</figcaption></figure>
        <figure><img src="logo_blue_key.png" width="24" height="24" alt=""><figcaption>24px</figcaption></figure>
        <figure><img src="logo_blue_key.png" width="16" height="16" alt=""><figcaption>16px</figcaption></figure>
      </div>
    </div>
  </div>

  <div class="note">
    <strong>Catatan:</strong> gigi kunci mulai melebur di 16&nbsp;px (fitur di bawah 1&nbsp;px).
    Favicon sebaiknya versi disederhanakan, bukan hasil perkecil.
    Setelah warna dipilih:
    <code>cp public/assets/logo_&lt;warna&gt;_key.png public/assets/logo_key.png</code>
  </div>
</div>
</body>
</html>
"""

OUT.write_text(HTML, encoding="utf-8")
print(f"{OUT}  {OUT.stat().st_size} bytes")

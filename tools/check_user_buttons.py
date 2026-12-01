"""Cek status rental user + tombol apa yang akan dirender app.js."""
import json, urllib.request, urllib.error, http.cookiejar

BASE = "http://LockIn.com/api"


def session():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(op, path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{BASE}/{path}", data=data, method=method)
    req.add_header("Content-Type", "application/json")
    try:
        with op.open(req) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


for email, pw in [("andi@lockin.ac.id", "password123"), ("siti@lockin.ac.id", "password123")]:
    op = session()
    st, _ = call(op, "auth.php?action=login", "POST", {"email": email, "password": pw})
    st, res = call(op, "read.php")
    print(f"\n=== {email} (login {st}) ===")
    for r in res.get("data", []):
        s = r["status"]
        if s == "aktif":
            btn = "Perpanjang + Kembalikan Loker"
        elif s == "menunggu":
            btn = "Batalkan Pengajuan"
        else:
            btn = "Arsip (tanpa tombol)"
        print(f"  #{r['id']:<3} {r['nomor_loker']:<7} {s:<9} -> {btn}")

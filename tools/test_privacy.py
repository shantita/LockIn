"""Tes privasi riwayat: user hanya melihat sewa miliknya sendiri.

Menguji:
  - read.php hanya mengembalikan baris milik user login
  - update.php / delete.php menolak sewa milik user lain (404)
  - lockers.php tidak bisa dibobol ?include_all=1 / ?status=terisi oleh non-admin
  - admin tetap melihat semua
"""
import json
import urllib.request
import urllib.error
import http.cookiejar

BASE = "http://LockIn.com/api"
passed = failed = 0


def check(label, cond, detail=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"  [OK]   {label}")
    else:
        failed += 1
        print(f"  [FAIL] {label} {detail}")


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
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except json.JSONDecodeError:
            return e.code, {"raw": raw}


def login(email, pw):
    op = session()
    st, res = call(op, "auth.php?action=login", "POST", {"email": email, "password": pw})
    assert st == 200, (email, st, res)
    return op, res["data"]


print("=== A. Login 3 akun ===")
adm, adm_user = login("admin@lockin.ac.id", "admin123")
andi, andi_user = login("andi@lockin.ac.id", "password123")
siti, siti_user = login("siti@lockin.ac.id", "password123")
check("admin id", adm_user["role"] == "admin", adm_user)
check("andi & siti beda id", andi_user["id"] != siti_user["id"], (andi_user["id"], siti_user["id"]))

print("\n=== B. read.php hanya milik sendiri ===")
st, andi_hist = call(andi, "read.php")
st2, siti_hist = call(siti, "read.php")
check("andi read 200", st == 200, andi_hist)
check("siti read 200", st2 == 200, siti_hist)

andi_ids = {r["id"] for r in andi_hist["data"]}
siti_ids = {r["id"] for r in siti_hist["data"]}

check("andi punya riwayat", len(andi_ids) > 0, andi_ids)
check("siti punya riwayat", len(siti_ids) > 0, siti_ids)
check("tidak ada irisan id andi & siti", andi_ids.isdisjoint(siti_ids), andi_ids & siti_ids)
check(
    "semua baris andi user_id=andi",
    all(r["user_id"] == andi_user["id"] for r in andi_hist["data"]),
    [r["user_id"] for r in andi_hist["data"]],
)
check(
    "semua baris siti user_id=siti",
    all(r["user_id"] == siti_user["id"] for r in siti_hist["data"]),
    [r["user_id"] for r in siti_hist["data"]],
)

print("\n=== C. Cross-user: akses sewa orang lain ditolak ===")
# ambil satu rental milik siti
siti_rental = siti_hist["data"][0]
sid = siti_rental["id"]
print(f"  target: rental #{sid} milik siti ({siti_rental['nomor_loker']}, status {siti_rental['status']})")

st, res = call(andi, "delete.php", "POST", {"id": sid, "mode": "return"})
check("andi tidak bisa kembalikan sewa siti (404)", st == 404, res)

st, res = call(andi, "delete.php", "POST", {"id": sid, "mode": "delete"})
check("andi tidak bisa hapus sewa siti (404)", st == 404, res)

st, res = call(andi, "update.php", "POST", {"id": sid, "tambah_durasi": 5})
check("andi tidak bisa perpanjang sewa siti (404)", st == 404, res)

# pastikan data siti tidak berubah
st, res = call(siti, "read.php")
after = next((r for r in res["data"] if r["id"] == sid), None)
check("data siti utuh setelah percobaan", after is not None and after["status"] == siti_rental["status"], after)

print("\n=== D. lockers.php tidak bisa dibobol non-admin ===")
for qs in ["", "?include_all=1", "?status=terisi", "?status=dipesan", "?status=kosong", "?location_id=1"]:
    st, res = call(andi, f"lockers.php{qs}")
    rows = res.get("data", [])
    ok = st == 200 and all(r["status"] == "kosong" for r in rows)
    check(f"andi lockers.php{qs or ' (default)'} -> hanya kosong", ok,
          f"{st} statuses={[r['status'] for r in rows]}")

st, res = call(adm, "lockers.php?status=terisi")
check("admin boleh lihat terisi", st == 200 and all(r["status"] == "terisi" for r in res["data"]), res)

print("\n=== E. Anonim ===")
anon = session()
st, res = call(anon, "lockers.php?include_all=1")
check("anon hanya lihat kosong", st == 200 and all(r["status"] == "kosong" for r in res["data"]), res)
st, res = call(anon, "read.php")
check("anon read.php 401", st == 401, res)

print("\n=== F. Admin tetap lihat semua ===")
st, res = call(adm, "admin.php?action=all")
check("admin.php all 200", st == 200, res)
all_ids = {r["id"] for r in res["data"]}
check("admin lihat riwayat andi", andi_ids.issubset(all_ids), andi_ids - all_ids)
check("admin lihat riwayat siti", siti_ids.issubset(all_ids), siti_ids - all_ids)

st, res = call(adm, "admin_lockers.php?action=list")
check("admin lihat semua loker + penyewa", st == 200 and any(l["nama_penyewa"] for l in res["data"]), res)

print(f"\n{'='*44}\nLULUS {passed}  GAGAL {failed}\n{'='*44}")
raise SystemExit(1 if failed else 0)

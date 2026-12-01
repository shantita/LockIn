"""Tes end-to-end alur approval + kelola stok loker LockIn."""
import json
import urllib.request
import urllib.error
import http.cookiejar

BASE = "http://LockIn.com/api"
ADMIN_EMAIL = "admin@lockin.ac.id"
ADMIN_PASS = "admin123"
USER_EMAIL = "andi@lockin.ac.id"
USER_PASS = "password123"

passed = 0
failed = 0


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


def call(opener, path, method="GET", body=None):
    url = f"{BASE}/{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    req.add_header("X-Requested-With", "XMLHttpRequest")
    try:
        with opener.open(req) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except json.JSONDecodeError:
            return e.code, {"raw": raw}


print("=== A. Autentikasi ===")
adm = session()
st, res = call(adm, "auth.php?action=login", "POST", {"email": ADMIN_EMAIL, "password": ADMIN_PASS})
check("login admin", st == 200 and res.get("data", {}).get("role") == "admin", res)

usr = session()
st, res = call(usr, "auth.php?action=login", "POST", {"email": USER_EMAIL, "password": USER_PASS})
check("login user", st == 200 and res.get("data", {}).get("role") == "user", res)

print("\n=== B. Admin tambah loker baru ===")
st, res = call(adm, "admin_lockers.php?action=locations")
zones = res.get("data", [])
check("ambil daftar zona", st == 200 and len(zones) > 0, f"{st} {len(zones)} zona")
zone_id = zones[0]["id"]

st, res = call(adm, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id,
    "nomor_loker": "TEST-01",
    "ukuran": "Medium",
    "tarif_harian": 5000,
    "tarif_mingguan": 28000,
})
check("create loker TEST-01", st == 201, res)
new_locker_id = res.get("data", {}).get("id")

st, res = call(adm, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id,
    "nomor_loker": "TEST-01",
    "ukuran": "Kecil",
    "tarif_harian": 3000,
    "tarif_mingguan": 15000,
})
check("create duplikat ditolak 409", st == 409, res)

st, res = call(adm, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id,
    "nomor_loker": "TEST-02",
    "ukuran": "Raksasa",
    "tarif_harian": 5000,
    "tarif_mingguan": 28000,
})
check("ukuran invalid ditolak 422", st == 422, res)

print("\n=== C. Loker kosong TAMPIL di user ===")
st, res = call(usr, "lockers.php")
names = [l["nomor_loker"] for l in res.get("data", [])]
check("TEST-01 muncul di daftar user", "TEST-01" in names, names)
check("semua loker berstatus kosong", all(l["status"] == "kosong" for l in res.get("data", [])), res)

print("\n=== D. User ajukan sewa -> loker HILANG dari tampilan user ===")
st, res = call(usr, "create.php", "POST", {
    "locker_id": new_locker_id,
    "paket": "harian",
    "jumlah_durasi": 3,
    "tanggal_mulai": "2026-12-02",
})
check("pengajuan sewa 201", st == 201, res)
rental_id = res.get("data", {}).get("id")
check("status pengajuan = menunggu", res.get("data", {}).get("status") == "menunggu", res)

st, res = call(usr, "lockers.php")
names = [l["nomor_loker"] for l in res.get("data", [])]
check("TEST-01 HILANG dari tampilan user", "TEST-01" not in names, names)

st, res = call(adm, "admin_lockers.php?action=list")
row = next((l for l in res.get("data", []) if l["id"] == new_locker_id), None)
check("loker jadi dipesan", row and row["status"] == "dipesan", row)
check("nama penyewa terisi", row and row["nama_penyewa"] is not None, row)

print("\n=== E. Admin setujui -> loker terisi, tetap hilang ===")
st, res = call(adm, "admin.php?action=approve", "POST", {"id": rental_id})
check("approve 200", st == 200, res)

st, res = call(usr, "lockers.php")
names = [l["nomor_loker"] for l in res.get("data", [])]
check("TEST-01 masih HILANG setelah approve", "TEST-01" not in names, names)

print("\n=== F. Admin kosongkan paksa -> loker MUNCUL lagi ===")
st, res = call(adm, "admin_lockers.php?action=release", "POST", {"id": new_locker_id})
check("release 200", st == 200, res)
check("1 sewa ditandai selesai", res.get("data", {}).get("sewa_selesai") == 1, res)

st, res = call(usr, "lockers.php")
names = [l["nomor_loker"] for l in res.get("data", [])]
check("TEST-01 MUNCUL lagi di tampilan user", "TEST-01" in names, names)

st, res = call(usr, "read.php")
rr = next((r for r in res.get("data", []) if r["id"] == rental_id), None)
check("riwayat jadi selesai + tanggal", rr and rr["status"] == "selesai" and rr.get("tanggal_dikembalikan"), rr)

print("\n=== G. Edit loker ===")
st, res = call(adm, "admin_lockers.php?action=update", "POST", {
    "id": new_locker_id, "tarif_harian": 7500, "ukuran": "Besar"
})
check("update tarif + ukuran", st == 200, res)

st, res = call(adm, "admin_lockers.php?action=list")
row = next((l for l in res.get("data", []) if l["id"] == new_locker_id), None)
check("tarif harian jadi 7500", row and row["tarif_harian"] == 7500, row)
check("ukuran jadi Besar", row and row["ukuran"] == "Besar", row)

print("\n=== H. Hapus loker ===")
st, res = call(adm, "admin_lockers.php?action=delete", "POST", {"id": new_locker_id})
check("hapus loker 200", st == 200, res)

st, res = call(adm, "admin_lockers.php?action=list")
ids = [l["id"] for l in res.get("data", [])]
check("TEST-01 hilang dari daftar admin", new_locker_id not in ids, ids)

print("\n=== I. Guard akses ===")
st, res = call(usr, "admin_lockers.php?action=list")
check("user biasa ditolak 403", st == 403, res)

anon = session()
st, res = call(anon, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id, "nomor_loker": "X-1", "ukuran": "Kecil",
    "tarif_harian": 1, "tarif_mingguan": 1,
})
check("anon ditolak 401", st == 401, res)

print(f"\n{'='*44}\nLULUS {passed}  GAGAL {failed}\n{'='*44}")
raise SystemExit(1 if failed else 0)

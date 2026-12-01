"""Tes aksi massal admin + tombol Kembalikan Loker sisi user."""
import json
import urllib.request
import urllib.error
import http.cookiejar

BASE = "http://LockIn.com/api"
ADMIN = ("admin@lockin.ac.id", "admin123")
USER = ("andi@lockin.ac.id", "password123")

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
    assert st == 200, f"login {email} gagal: {st} {res}"
    return op


adm = login(*ADMIN)
usr = login(*USER)

print("=== A. Siapkan 3 loker uji ===")
st, res = call(adm, "admin_lockers.php?action=locations")
zone_id = res["data"][0]["id"]

ids = []
for n in ["BULK-1", "BULK-2", "BULK-3"]:
    st, res = call(adm, "admin_lockers.php?action=create", "POST", {
        "location_id": zone_id, "nomor_loker": n, "ukuran": "Medium",
        "tarif_harian": 5000, "tarif_mingguan": 28000,
    })
    check(f"create {n}", st == 201, res)
    ids.append(res["data"]["id"])

print("\n=== B. Isi loker: 1 aktif, 1 menunggu, 1 kosong ===")
st, res = call(usr, "create.php", "POST", {
    "locker_id": ids[0], "paket": "harian", "jumlah_durasi": 2, "tanggal_mulai": "2026-12-02",
})
rental_aktif = res["data"]["id"]
st, res = call(adm, "admin.php?action=approve", "POST", {"id": rental_aktif})
check("approve BULK-1 -> aktif", st == 200 and res["data"]["status"] == "aktif", res)

st, res = call(usr, "create.php", "POST", {
    "locker_id": ids[1], "paket": "harian", "jumlah_durasi": 2, "tanggal_mulai": "2026-12-02",
})
rental_menunggu = res["data"]["id"]
check("BULK-2 jadi menunggu", st == 201, res)

st, res = call(adm, "admin_lockers.php?action=list")
rows = {l["id"]: l for l in res["data"]}
check("BULK-1 terisi", rows[ids[0]]["status"] == "terisi", rows[ids[0]])
check("BULK-2 dipesan", rows[ids[1]]["status"] == "dipesan", rows[ids[1]])
check("BULK-3 kosong", rows[ids[2]]["status"] == "kosong", rows[ids[2]])

print("\n=== C. User: tombol Kembalikan Loker harus ada untuk sewa aktif ===")
st, res = call(usr, "read.php")
r = next((x for x in res["data"] if x["id"] == rental_aktif), None)
check("sewa aktif ada di riwayat user", r is not None and r["status"] == "aktif", r)
st, res = call(usr, "delete.php", "POST", {"id": rental_aktif, "mode": "return"})
check("user kembalikan -> 200 selesai", st == 200 and res["data"]["status"] == "selesai", res)
check("tanggal_dikembalikan terisi", bool(res["data"]["tanggal_dikembalikan"]), res)

print("\n=== D. Kosongkan massal (3 loker sekaligus) ===")
# buat lagi 1 aktif di BULK-3 supaya massal benar-benar mengosongkan 2 loker berisi
st, res = call(usr, "create.php", "POST", {
    "locker_id": ids[2], "paket": "harian", "jumlah_durasi": 2, "tanggal_mulai": "2026-12-02",
})
r3 = res["data"]["id"]
call(adm, "admin.php?action=approve", "POST", {"id": r3})

st, res = call(adm, "admin_lockers.php?action=release_bulk", "POST", {"ids": ids})
check("release_bulk 200", st == 200, res)
check("3 loker dikosongkan", res["data"]["lokers"] == 3, res)
check("1 sewa aktif -> selesai", res["data"]["sewa_selesai"] == 1, res)
check("1 pengajuan -> ditolak", res["data"]["pengajuan_ditolak"] == 1, res)

st, res = call(adm, "admin_lockers.php?action=list")
rows = {l["id"]: l for l in res["data"]}
check("semua BULK kosong", all(rows[i]["status"] == "kosong" for i in ids), [rows[i]["status"] for i in ids])

st, res = call(usr, "lockers.php")
names = [l["nomor_loker"] for l in res["data"]]
check("BULK-1..3 MUNCUL di tampilan user", all(n in names for n in ["BULK-1", "BULK-2", "BULK-3"]), names)

st, res = call(usr, "read.php")
rr = {x["id"]: x for x in res["data"]}
check("riwayat menunggu -> ditolak + alasan", rr[rental_menunggu]["status"] == "ditolak" and rr[rental_menunggu]["alasan_penolakan"], rr[rental_menunggu])
check("riwayat aktif -> selesai", rr[r3]["status"] == "selesai" and rr[r3]["tanggal_dikembalikan"], rr[r3])

print("\n=== E. Validasi input massal ===")
st, res = call(adm, "admin_lockers.php?action=release_bulk", "POST", {"ids": []})
check("ids kosong -> 422", st == 422, res)
st, res = call(adm, "admin_lockers.php?action=release_bulk", "POST", {"ids": "bukan-array"})
check("ids bukan array -> 422", st == 422, res)
st, res = call(adm, "admin_lockers.php?action=release_bulk", "POST", {"ids": [999999]})
check("id tidak ada -> 404", st == 404, res)
st, res = call(adm, "admin_lockers.php?action=release_bulk", "POST", {"ids": [ids[0], ids[0]]})
check("id duplikat aman (dedupe)", st == 200, res)

print("\n=== F. Hapus massal ===")
st, res = call(adm, "admin_lockers.php?action=delete_bulk", "POST", {"ids": ids})
check("delete_bulk 200", st == 200, res)
check("3 loker dihapus", res["data"]["lokers"] == 3, res)

st, res = call(adm, "admin_lockers.php?action=list")
remaining = [l["id"] for l in res["data"]]
check("BULK-1..3 hilang", not any(i in remaining for i in ids), remaining)

print("\n=== G. Guard hapus massal saat masih dipakai ===")
st, res = call(adm, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id, "nomor_loker": "BULK-BUSY", "ukuran": "Kecil",
    "tarif_harian": 3000, "tarif_mingguan": 15000,
})
busy_id = res["data"]["id"]
st, res = call(usr, "create.php", "POST", {
    "locker_id": busy_id, "paket": "harian", "jumlah_durasi": 1, "tanggal_mulai": "2026-12-02",
})
st, res = call(adm, "admin_lockers.php?action=delete_bulk", "POST", {"ids": [busy_id]})
check("hapus massal ditolak 409 saat ada pengajuan", st == 409, res)

st, res = call(adm, "admin_lockers.php?action=release", "POST", {"id": busy_id})
check("kosongkan tunggal 200", st == 200, res)
st, res = call(adm, "admin_lockers.php?action=delete", "POST", {"id": busy_id})
check("hapus tunggal setelah kosong 200", st == 200, res)

print("\n=== H. Guard role ===")
st, res = call(usr, "admin_lockers.php?action=release_bulk", "POST", {"ids": [1]})
check("user biasa 403", st == 403, res)

print(f"\n{'='*44}\nLULUS {passed}  GAGAL {failed}\n{'='*44}")
raise SystemExit(1 if failed else 0)

"""Tes tombol user: kembalikan (aktif) + batalkan pengajuan (menunggu)."""
import json, urllib.request, urllib.error, http.cookiejar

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
    assert st == 200, (st, res)
    return op


adm = login("admin@lockin.ac.id", "admin123")
usr = login("andi@lockin.ac.id", "password123")

st, res = call(adm, "admin_lockers.php?action=locations")
zone_id = res["data"][0]["id"]

st, res = call(adm, "admin_lockers.php?action=create", "POST", {
    "location_id": zone_id, "nomor_loker": "BTN-1", "ukuran": "Kecil",
    "tarif_harian": 4000, "tarif_mingguan": 20000,
})
lid = res["data"]["id"]

print("=== 1. Batalkan pengajuan (status menunggu) ===")
st, res = call(usr, "create.php", "POST", {
    "locker_id": lid, "paket": "harian", "jumlah_durasi": 1, "tanggal_mulai": "2026-12-02",
})
rid = res["data"]["id"]
check("pengajuan dibuat", st == 201, res)

st, res = call(usr, "delete.php", "POST", {"id": rid, "mode": "delete"})
check("batal pengajuan 200", st == 200, res)

st, res = call(adm, "admin_lockers.php?action=list")
row = next((l for l in res["data"] if l["id"] == lid), None)
check("loker lepas jadi kosong", row and row["status"] == "kosong", row)

st, res = call(usr, "lockers.php")
check("loker muncul lagi di user", "BTN-1" in [l["nomor_loker"] for l in res["data"]], res)

print("\n=== 2. Kembalikan loker (status aktif) ===")
st, res = call(usr, "create.php", "POST", {
    "locker_id": lid, "paket": "harian", "jumlah_durasi": 1, "tanggal_mulai": "2026-12-02",
})
rid = res["data"]["id"]
st, res = call(adm, "admin.php?action=approve", "POST", {"id": rid})
check("approve -> aktif", st == 200 and res["data"]["status"] == "aktif", res)

st, res = call(usr, "delete.php", "POST", {"id": rid, "mode": "return"})
check("kembalikan 200", st == 200, res)
check("status selesai", res["data"]["status"] == "selesai", res)
check("tanggal tercatat", bool(res["data"]["tanggal_dikembalikan"]), res)

st, res = call(usr, "delete.php", "POST", {"id": rid, "mode": "return"})
check("kembalikan 2x ditolak 409", st == 409, res)

st, res = call(adm, "admin_lockers.php?action=list")
row = next((l for l in res["data"] if l["id"] == lid), None)
check("loker kosong lagi", row and row["status"] == "kosong", row)

st, res = call(usr, "read.php")
rr = next((x for x in res["data"] if x["id"] == rid), None)
check("riwayat tetap ada (selesai)", rr and rr["status"] == "selesai", rr)

print("\n=== 3. Bersihkan ===")
st, res = call(adm, "admin_lockers.php?action=delete", "POST", {"id": lid})
check("hapus loker uji", st == 200, res)

print(f"\n{'='*44}\nLULUS {passed}  GAGAL {failed}\n{'='*44}")
raise SystemExit(1 if failed else 0)

"""Tes end-to-end panel admin baru: antrian, sewa aktif, extend, return, sewa manual, bulk create.

Self-contained: membuat loker & user uji sendiri lalu membersihkannya.
"""
import json
import sys
import time
import urllib.error
import urllib.request
import http.cookiejar

BASE = "http://LockIn.com/api"
ADMIN = ("admin@lockin.ac.id", "admin123")
USER = ("andi@lockin.ac.id", "password123")

RUN = str(int(time.time()))[-5:]
PREFIX = f"QA{RUN}-"

PASS = 0
FAIL = 0
FAILED = []


def call(session, path, method="GET", body=None):
    url = f"{BASE}/{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    req.add_header("X-Requested-With", "XMLHttpRequest")
    try:
        with session.open(req) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw or "{}")
        except json.JSONDecodeError:
            return e.code, {"raw": raw}


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  OK   {name}")
    else:
        FAIL += 1
        FAILED.append(name)
        print(f"  FAIL {name} {detail}")


def login(email, password):
    s = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    st, res = call(s, "auth.php?action=login", "POST", {"email": email, "password": password})
    return s, st, res


print("=" * 68)
print("A. Autentikasi & guard")
print("=" * 68)

anon = urllib.request.build_opener()
for act in ["pending", "active", "all", "users", "stats"]:
    st, _ = call(anon, f"admin.php?action={act}")
    check(f"anon GET {act} -> 401", st == 401, f"dapat {st}")

user_sess, st, _ = login(*USER)
check("login user biasa", st == 200, f"dapat {st}")
for act in ["pending", "active", "users"]:
    st, _ = call(user_sess, f"admin.php?action={act}")
    check(f"user GET {act} -> 403", st == 403, f"dapat {st}")

st, res = call(user_sess, "admin.php?action=create_rental", "POST", {"user_id": 1, "locker_id": 1})
check("user POST create_rental -> 403", st == 403, f"dapat {st}")

adm, st, res = login(*ADMIN)
check("login admin", st == 200 and res.get("data", {}).get("role") == "admin", str(res)[:100])

print()
print("=" * 68)
print("B. Tambah banyak loker (bulk_create)")
print("=" * 68)

st, locs = call(adm, "locations.php")
check("locations.php 200", st == 200 and len(locs.get("data", [])) > 0)
zone_id = locs["data"][0]["id"]

st, res = call(adm, "admin_lockers.php?action=bulk_create", "POST", {
    "items": [
        {"location_id": zone_id, "nomor_loker": PREFIX + "01", "ukuran": "Kecil",
         "tarif_harian": 5000, "tarif_mingguan": 28000},
        {"location_id": zone_id, "nomor_loker": PREFIX + "02", "ukuran": "Medium",
         "tarif_harian": 7000, "tarif_mingguan": 40000},
    ]
})
check("bulk_create 2 loker -> 201", st == 201, f"dapat {st} {res.get('message')}")
check("created == 2", (res.get("data") or {}).get("created") == 2, str(res.get("data")))

st, res = call(adm, "admin_lockers.php?action=bulk_create", "POST", {
    "items": [{"location_id": zone_id, "nomor_loker": PREFIX + "01", "ukuran": "Kecil",
               "tarif_harian": 5000, "tarif_mingguan": 28000}]
})
check("bulk_create duplikat -> 409", st == 409, f"dapat {st}")

st, res = call(adm, "admin_lockers.php?action=bulk_create", "POST", {"items": []})
check("bulk_create items kosong -> 422", st == 422, f"dapat {st}")

st, res = call(adm, "admin_lockers.php?action=bulk_create", "POST", {
    "items": [{"location_id": zone_id, "nomor_loker": PREFIX + "03", "ukuran": "Raksasa",
               "tarif_harian": 5000, "tarif_mingguan": 28000}]
})
check("bulk_create ukuran salah -> 422", st == 422, f"dapat {st}")

st, res = call(adm, "admin_lockers.php?action=bulk_create", "POST", {
    "items": [
        {"location_id": zone_id, "nomor_loker": PREFIX + "04", "ukuran": "Kecil",
         "tarif_harian": 5000, "tarif_mingguan": 28000},
        {"location_id": zone_id, "nomor_loker": PREFIX + "04", "ukuran": "Kecil",
         "tarif_harian": 5000, "tarif_mingguan": 28000},
    ]
})
check("bulk_create duplikat dalam batch -> 422", st == 422, f"dapat {st}")

# Ambil id loker QA
st, res = call(adm, "admin_lockers.php?action=list")
qa = {l["nomor_loker"]: l["id"] for l in res.get("data", []) if l["nomor_loker"].startswith(PREFIX)}
check("loker QA-01 & QA-02 terdaftar", PREFIX + "01" in qa and PREFIX + "02" in qa, str(qa))
qa1 = qa.get(PREFIX + "01")
qa2 = qa.get(PREFIX + "02")

print()
print("=" * 68)
print("C. Sewa manual oleh admin (create_rental)")
print("=" * 68)

st, users = call(adm, "admin.php?action=users")
check("users list 200", st == 200 and len(users.get("data", [])) >= 2)
target = next(u for u in users["data"] if u["email"] == USER[0])

st, res = call(adm, "admin.php?action=create_rental", "POST", {
    "user_id": target["id"], "locker_id": qa1, "paket": "harian",
    "jumlah_durasi": 3, "tanggal_mulai": "2026-12-01",
})
check("create_rental -> 201", st == 201, f"dapat {st} {res.get('message')}")
manual_id = (res.get("data") or {}).get("id")
check("status langsung aktif", (res.get("data") or {}).get("status") == "aktif")
check("total = 3 x 5000", (res.get("data") or {}).get("total_biaya") == 15000, str(res.get("data")))

st, res = call(adm, "admin_lockers.php?action=list")
qa1_row = next(l for l in res["data"] if l["id"] == qa1)
check("loker QA-01 jadi terisi", qa1_row["status"] == "terisi", qa1_row["status"])
check("penyewa tercatat", qa1_row.get("nama_penyewa") == target["nama"], str(qa1_row.get("nama_penyewa")))

st, res = call(adm, "admin.php?action=create_rental", "POST", {
    "user_id": target["id"], "locker_id": qa1, "paket": "harian",
    "jumlah_durasi": 1, "tanggal_mulai": "2026-12-01",
})
check("create_rental loker terisi -> 409", st == 409, f"dapat {st}")

st, res = call(adm, "admin.php?action=create_rental", "POST", {
    "user_id": target["id"], "locker_id": qa2, "paket": "tahunan",
    "jumlah_durasi": 1, "tanggal_mulai": "2026-12-01",
})
check("create_rental paket salah -> 422", st == 422, f"dapat {st}")

st, res = call(adm, "admin.php?action=create_rental", "POST", {
    "user_id": 999999, "locker_id": qa2, "paket": "harian",
    "jumlah_durasi": 1, "tanggal_mulai": "2026-12-01",
})
check("create_rental user tidak ada -> 404", st == 404, f"dapat {st}")

print()
print("=" * 68)
print("D. Sewa aktif + flag jatuh tempo")
print("=" * 68)

st, res = call(adm, "admin.php?action=active")
check("active 200", st == 200)
rows = res.get("data", [])
mine = next((r for r in rows if r["id"] == manual_id), None)
check("sewa manual tampil di active", mine is not None)
if mine:
    check("ada field sisa_hari", "sisa_hari" in mine, str(mine.keys()))
    check("ada field is_overdue", "is_overdue" in mine)
    check("ada kontak email", mine.get("email_user") == USER[0], str(mine.get("email_user")))

st, res = call(adm, "admin.php?action=stats")
check("stats punya key overdue", "overdue" in res.get("data", {}), str(res.get("data", {}).keys()))

print()
print("=" * 68)
print("E. Perpanjang sewa (extend)")
print("=" * 68)

st, res = call(adm, "admin.php?action=extend", "POST", {"id": manual_id, "tambah_durasi": 2})
check("extend 2 hari -> 200", st == 200, f"dapat {st} {res.get('message')}")
d = res.get("data", {})
check("jumlah_durasi jadi 5", d.get("jumlah_durasi") == 5, str(d))
check("tanggal_selesai 2026-12-06", d.get("tanggal_selesai") == "2026-12-06", str(d.get("tanggal_selesai")))
check("total jadi 25000", d.get("total_biaya") == 25000, str(d.get("total_biaya")))

st, res = call(adm, "admin.php?action=extend", "POST", {"id": manual_id, "tambah_durasi": 0})
check("extend 0 hari -> 422", st == 422, f"dapat {st}")

st, res = call(adm, "admin.php?action=extend", "POST", {"id": 999999, "tambah_durasi": 1})
check("extend id tidak ada -> 404", st == 404, f"dapat {st}")

# User tetap bisa perpanjang sendiri
st, res = call(user_sess, "update.php", "POST", {"id": manual_id, "tambah_durasi": 1})
check("user perpanjang sewa sendiri -> 200", st == 200, f"dapat {st} {res.get('message')}")

print()
print("=" * 68)
print("F. Kosongkan manual (return) — admin berhak mengosongkan")
print("=" * 68)

st, res = call(adm, "admin.php?action=return", "POST", {
    "id": manual_id, "alasan": "Melewati batas sewa, penyewa tidak dapat dihubungi.",
})
check("return -> 200", st == 200, f"dapat {st} {res.get('message')}")
check("status jadi selesai", (res.get("data") or {}).get("status") == "selesai", str(res.get("data")))

st, res = call(adm, "admin_lockers.php?action=list")
qa1_row = next(l for l in res["data"] if l["id"] == qa1)
check("loker QA-01 kembali kosong", qa1_row["status"] == "kosong", qa1_row["status"])
check("penyewa terhapus dari loker", qa1_row.get("nama_penyewa") is None, str(qa1_row.get("nama_penyewa")))

st, res = call(adm, "admin.php?action=return", "POST", {"id": manual_id})
check("return ulang -> 409", st == 409, f"dapat {st}")

# Loker kembali muncul di tampilan user
st, res = call(user_sess, "lockers.php")
ids_visible = [l["id"] for l in res.get("data", [])]
check("loker QA-01 muncul lagi di tampilan user", qa1 in ids_visible, str(ids_visible)[:120])

print()
print("=" * 68)
print("G. Alur antrian: user ajukan -> admin approve -> return")
print("=" * 68)

st, res = call(user_sess, "create.php", "POST", {
    "locker_id": qa2, "paket": "harian", "jumlah_durasi": 2, "tanggal_mulai": "2026-12-01",
})
check("user ajukan sewa -> 201", st == 201, f"dapat {st} {res.get('message')}")
pend_id = (res.get("data") or {}).get("id")
check("status menunggu", (res.get("data") or {}).get("status") == "menunggu", str(res.get("data")))

st, res = call(adm, "admin.php?action=pending")
pend_ids = [r["id"] for r in res.get("data", [])]
check("pengajuan tampil di antrian", pend_id in pend_ids, str(pend_ids)[:120])

pend_row = next((r for r in res["data"] if r["id"] == pend_id), {})
check("antrian kirim nama_user", bool(pend_row.get("nama_user")), str(pend_row.get("nama_user")))
check("antrian kirim nim_user", "nim_user" in pend_row)
check("antrian kirim nama_zona", bool(pend_row.get("nama_zona")))

st, res = call(adm, "admin.php?action=approve", "POST", {"id": pend_id})
check("approve -> 200", st == 200, f"dapat {st} {res.get('message')}")

st, res = call(adm, "admin.php?action=return", "POST", {"id": pend_id, "alasan": "Selesai."})
check("return sewa hasil approve -> 200", st == 200, f"dapat {st}")

print()
print("=" * 68)
print("H. Privasi tetap terjaga setelah redesign")
print("=" * 68)

st, res = call(user_sess, "read.php")
uids = {r["user_id"] for r in res.get("data", [])}
check("read.php hanya baris milik sendiri", uids <= {target["id"]}, str(uids))

st, res = call(adm, "admin.php?action=all")
all_uids = {r["user_id"] for r in res.get("data", [])}
check("admin.php?action=all lihat semua user", len(all_uids) >= 2, str(all_uids))

print()
print("=" * 68)
print("I. Bersihkan data uji")
print("=" * 68)

for name, lid in ((PREFIX + "01", qa1), (PREFIX + "02", qa2)):
    st, _ = call(adm, f"admin_lockers.php?action=delete&id={lid}", "POST")
    check(f"hapus loker uji {name}", st in (200, 409), f"dapat {st}")

st, res = call(adm, "admin_lockers.php?action=list")
leftover = [l["nomor_loker"] for l in res.get("data", []) if l["nomor_loker"].startswith(PREFIX)]
check("tidak ada sisa loker QA-*", leftover == [], str(leftover))

print()
print("=" * 68)
print(f"HASIL: LULUS {PASS}  GAGAL {FAIL}")
print("=" * 68)
if FAILED:
    print("Gagal:")
    for f in FAILED:
        print("  -", f)
sys.exit(1 if FAIL else 0)

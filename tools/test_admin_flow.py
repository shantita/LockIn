"""Tes end-to-end alur approval admin LockIn via API."""
import json
import urllib.request
import urllib.error
import http.cookiejar

BASE = "http://LockIn.com/api"


def make_session():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(opener, path, method="GET", payload=None):
    data = None
    headers = {"X-Requested-With": "XMLHttpRequest"}
    if payload is not None:
        data = json.dumps(payload).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{BASE}/{path}", data=data, headers=headers, method=method)
    try:
        with opener.open(req) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            return e.code, json.loads(body)
        except Exception:
            return e.code, {"raw": body}


def main():
    print("=" * 62)
    print("1. AKSES TANPA LOGIN (harus 401)")
    anon = make_session()
    code, body = call(anon, "admin.php?action=pending")
    print(f"   HTTP {code} -> {body.get('message')}")
    assert code == 401, "anon harus 401"

    print("\n2. LOGIN SEBAGAI USER BIASA (harus 403)")
    user = make_session()
    code, body = call(user, "auth.php?action=login", "POST",
                      {"email": "andi@lockin.ac.id", "password": "password123"})
    print(f"   login HTTP {code}, role={body.get('data', {}).get('role')}")
    code, body = call(user, "admin.php?action=pending")
    print(f"   admin.php HTTP {code} -> {body.get('message')}")
    assert code == 403, "user biasa harus 403"

    print("\n3. LOGIN ADMIN")
    adm = make_session()
    code, body = call(adm, "auth.php?action=login", "POST",
                      {"email": "admin@lockin.ac.id", "password": "admin123"})
    print(f"   HTTP {code}, nama={body.get('data', {}).get('nama')}, role={body.get('data', {}).get('role')}")
    assert code == 200 and body["data"]["role"] == "admin"

    print("\n4. STATS AWAL")
    code, body = call(adm, "admin.php?action=stats")
    stats = body["data"]
    print(f"   {stats}")

    print("\n5. USER AJUKAN SEWA LOKER KOSONG")
    code, body = call(user, "lockers.php?status=kosong")
    kosong = [l for l in body["data"] if l["status"] == "kosong"]
    target = kosong[0]
    print(f"   loker target: {target['nomor_loker']} (id {target['id']})")
    code, body = call(user, "create.php", "POST", {
        "locker_id": target["id"], "paket": "harian",
        "jumlah_durasi": 2, "tanggal_mulai": "2026-12-01",
    })
    print(f"   create HTTP {code} -> status={body.get('data', {}).get('status')}, "
          f"id={body.get('data', {}).get('id')}")
    assert code == 201 and body["data"]["status"] == "menunggu"
    rental_id = body["data"]["id"]

    print("\n6. LOKER HARUS 'dipesan' SEKARANG")
    code, body = call(user, f"lockers.php?location_id={target['location_id']}")
    lk = [l for l in body["data"] if l["id"] == target["id"]][0]
    print(f"   status loker: {lk['status']}")
    assert lk["status"] == "dipesan"

    print("\n7. ADMIN LIHAT PENDING")
    code, body = call(adm, "admin.php?action=pending")
    pend = body["data"]
    print(f"   {len(pend)} pengajuan menunggu")
    for p in pend:
        print(f"   - #{p['id']} {p['nama_user']} / {p['nomor_loker']} / {p['status']}")
    assert any(p["id"] == rental_id for p in pend)

    print("\n8. ADMIN SETUJUI")
    code, body = call(adm, "admin.php?action=approve", "POST", {"id": rental_id})
    print(f"   HTTP {code} -> {body.get('message')}")
    print(f"   data: {body.get('data')}")
    assert code == 200 and body["data"]["status"] == "aktif"

    print("\n9. APPROVE ULANG (harus 409)")
    code, body = call(adm, "admin.php?action=approve", "POST", {"id": rental_id})
    print(f"   HTTP {code} -> {body.get('message')}")
    assert code == 409

    print("\n10. LOKER HARUS 'terisi'")
    code, body = call(user, f"lockers.php?location_id={target['location_id']}")
    lk = [l for l in body["data"] if l["id"] == target["id"]][0]
    print(f"    status loker: {lk['status']}")
    assert lk["status"] == "terisi"

    print("\n11. USER AJUKAN LAGI -> ADMIN TOLAK")
    code, body = call(user, "lockers.php?status=kosong")
    kosong2 = [l for l in body["data"] if l["status"] == "kosong"]
    t2 = kosong2[0]
    code, body = call(user, "create.php", "POST", {
        "locker_id": t2["id"], "paket": "mingguan",
        "jumlah_durasi": 1, "tanggal_mulai": "2026-12-05",
    })
    rid2 = body["data"]["id"]
    print(f"    pengajuan baru #{rid2} untuk {t2['nomor_loker']}")
    code, body = call(adm, "admin.php?action=reject", "POST",
                      {"id": rid2, "alasan": "Loker dialokasikan untuk ujian."})
    print(f"    reject HTTP {code} -> status={body.get('data', {}).get('status')}, "
          f"alasan={body.get('data', {}).get('alasan_penolakan')}")
    assert code == 200 and body["data"]["status"] == "ditolak"

    print("\n12. LOKER KEMBALI 'kosong' SETELAH DITOLAK")
    code, body = call(user, f"lockers.php?location_id={t2['location_id']}")
    lk2 = [l for l in body["data"] if l["id"] == t2["id"]][0]
    print(f"    status loker: {lk2['status']}")
    assert lk2["status"] == "kosong"

    print("\n13. USER LIHAT RIWAYAT (alasan penolakan tampil)")
    code, body = call(user, "read.php")
    mine = [r for r in body["data"] if r["id"] == rid2][0]
    print(f"    #{rid2} status={mine['status']} alasan={mine['alasan_penolakan']}")
    assert mine["status"] == "ditolak"

    print("\n14. STATS AKHIR")
    code, body = call(adm, "admin.php?action=stats")
    print(f"    {body['data']}")

    print("\n" + "=" * 62)
    print("SEMUA TES LULUS")


if __name__ == "__main__":
    main()

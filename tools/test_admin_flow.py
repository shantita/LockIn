"""Tes end-to-end alur approval admin LockIn via API (self-contained)."""
import json
import urllib.request
import urllib.error
import http.cookiejar

BASE = "http://LockIn.com/api"
ADMIN = ("admin@lockin.ac.id", "admin123")
USER = ("andi@lockin.ac.id", "password123")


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


def locker_status(adm, locker_id):
    code, body = call(adm, "admin_lockers.php?action=list")
    row = next((l for l in body.get("data", []) if l["id"] == locker_id), None)
    return row["status"] if row else None


def user_sees(op, nomor_loker):
    code, body = call(op, "lockers.php")
    return nomor_loker in [l["nomor_loker"] for l in body.get("data", [])]


def main():
    created = []
    print("=" * 62)

    print("1. AKSES TANPA LOGIN (harus 401)")
    anon = make_session()
    code, body = call(anon, "admin.php?action=pending")
    print(f"   HTTP {code} -> {body.get('message')}")
    assert code == 401, "anon harus 401"

    print("\n2. LOGIN SEBAGAI USER BIASA (harus 403)")
    user = make_session()
    code, body = call(user, "auth.php?action=login", "POST",
                      {"email": USER[0], "password": USER[1]})
    print(f"   login HTTP {code}, role={body.get('data', {}).get('role')}")
    assert code == 200 and body["data"]["role"] == "user"
    code, body = call(user, "admin.php?action=pending")
    print(f"   admin.php HTTP {code} -> {body.get('message')}")
    assert code == 403, "user biasa harus 403"

    print("\n3. LOGIN ADMIN")
    adm = make_session()
    code, body = call(adm, "auth.php?action=login", "POST",
                      {"email": ADMIN[0], "password": ADMIN[1]})
    print(f"   HTTP {code}, nama={body.get('data', {}).get('nama')}, role={body.get('data', {}).get('role')}")
    assert code == 200 and body["data"]["role"] == "admin"

    print("\n4. STATS AWAL")
    code, body = call(adm, "admin.php?action=stats")
    print(f"   {body['data']}")

    try:
        print("\n5. SIAPKAN DUA LOKER UJI")
        code, body = call(adm, "admin_lockers.php?action=locations")
        zone_id = body["data"][0]["id"]
        for nomor in ("FLOW-A", "FLOW-B"):
            code, body = call(adm, "admin_lockers.php?action=create", "POST", {
                "location_id": zone_id, "nomor_loker": nomor, "ukuran": "Medium",
                "tarif_harian": 5000, "tarif_mingguan": 28000,
            })
            assert code == 201, body
            created.append(body["data"]["id"])
        locker_a, locker_b = created
        print(f"   loker uji dibuat: id {locker_a}, {locker_b}")

        print("\n6. USER AJUKAN SEWA LOKER KOSONG")
        code, body = call(user, "create.php", "POST", {
            "locker_id": locker_a, "paket": "harian",
            "jumlah_durasi": 2, "tanggal_mulai": "2026-12-01",
        })
        print(f"   create HTTP {code} -> status={body.get('data', {}).get('status')}, "
              f"id={body.get('data', {}).get('id')}")
        assert code == 201 and body["data"]["status"] == "menunggu"
        rental_id = body["data"]["id"]

        print("\n7. LOKER HARUS 'dipesan' DAN HILANG DARI TAMPILAN USER")
        st = locker_status(adm, locker_a)
        print(f"   status loker: {st}")
        assert st == "dipesan"
        assert not user_sees(user, "FLOW-A"), "loker dipesan harus hilang dari user"
        print("   FLOW-A tidak muncul di lockers.php user: OK")

        print("\n8. ADMIN LIHAT PENDING")
        code, body = call(adm, "admin.php?action=pending")
        pend = body["data"]
        print(f"   {len(pend)} pengajuan menunggu")
        for p in pend:
            print(f"   - #{p['id']} {p['nama_user']} / {p['nomor_loker']} / {p['status']}")
        assert any(p["id"] == rental_id for p in pend)

        print("\n9. ADMIN SETUJUI")
        code, body = call(adm, "admin.php?action=approve", "POST", {"id": rental_id})
        print(f"   HTTP {code} -> {body.get('message')}")
        assert code == 200 and body["data"]["status"] == "aktif"

        print("\n10. APPROVE ULANG (harus 409)")
        code, body = call(adm, "admin.php?action=approve", "POST", {"id": rental_id})
        print(f"   HTTP {code} -> {body.get('message')}")
        assert code == 409

        print("\n11. LOKER HARUS 'terisi' DAN TETAP HILANG DARI USER")
        st = locker_status(adm, locker_a)
        print(f"   status loker: {st}")
        assert st == "terisi"
        assert not user_sees(user, "FLOW-A")
        print("   FLOW-A masih tidak muncul di user: OK")

        print("\n12. USER AJUKAN LAGI -> ADMIN TOLAK")
        code, body = call(user, "create.php", "POST", {
            "locker_id": locker_b, "paket": "mingguan",
            "jumlah_durasi": 1, "tanggal_mulai": "2026-12-05",
        })
        rid2 = body["data"]["id"]
        print(f"   pengajuan baru #{rid2} untuk FLOW-B")
        code, body = call(adm, "admin.php?action=reject", "POST",
                          {"id": rid2, "alasan": "Loker dialokasikan untuk ujian."})
        print(f"   reject HTTP {code} -> status={body.get('data', {}).get('status')}, "
              f"alasan={body.get('data', {}).get('alasan_penolakan')}")
        assert code == 200 and body["data"]["status"] == "ditolak"

        print("\n13. LOKER KEMBALI 'kosong' DAN MUNCUL LAGI DI USER")
        st = locker_status(adm, locker_b)
        print(f"   status loker: {st}")
        assert st == "kosong"
        assert user_sees(user, "FLOW-B"), "loker kosong harus muncul lagi"
        print("   FLOW-B muncul lagi di lockers.php user: OK")

        print("\n14. USER LIHAT RIWAYAT (alasan penolakan tampil)")
        code, body = call(user, "read.php")
        mine = [r for r in body["data"] if r["id"] == rid2][0]
        print(f"   #{rid2} status={mine['status']} alasan={mine['alasan_penolakan']}")
        assert mine["status"] == "ditolak"

        print("\n15. STATS AKHIR")
        code, body = call(adm, "admin.php?action=stats")
        print(f"   {body['data']}")
    finally:
        print("\n16. BERSIHKAN DATA UJI")
        for lid in created:
            call(adm, "admin_lockers.php?action=release", "POST", {"id": lid})
            code, _ = call(adm, "admin_lockers.php?action=delete", "POST", {"id": lid})
            print(f"   loker {lid} dihapus (HTTP {code})")

    print("\n" + "=" * 62)
    print("SEMUA TES LULUS")


if __name__ == "__main__":
    main()

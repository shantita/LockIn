# LockIn — Sistem Informasi Penyewaan Loker Kampus

Aplikasi web full-stack native (**HTML5, CSS3, Vanilla JavaScript, PHP PDO, dan MySQL**) untuk pemesanan dan manajemen sewa loker kampus secara mandiri, dibangun tanpa PHP framework maupun CSS framework sesuai ketentuan Tugas Akhir / Sumatif **IF220603 Pemrograman Web**.

## Tim Pengembang (Kelompok)
- **Inas Tsabitah Dien (2510101005)** — Back-End Developer & Database Designer
- **Shantita Prometta (2510101020)** — Front-End Developer & Quality Assurance / Dokumentasi

## Struktur Direktori
```text
lockin/
├── api/
│   ├── config.php       # Koneksi PDO MySQL, session, helper JSON & auth
│   ├── auth.php         # Registrasi, login, logout, cek sesi (?action=me)
│   ├── locations.php    # Daftar zona lokasi & jumlah loker tersedia/terisi
│   ├── lockers.php      # Daftar loker (user hanya melihat yang berstatus kosong)
│   ├── read.php         # CRUD Read: riwayat sewa milik user login + flag overdue
│   ├── create.php       # CRUD Create: ajukan sewa loker (status menunggu approval)
│   ├── update.php       # CRUD Update: perpanjang durasi sewa aktif
│   ├── delete.php       # CRUD Delete: tandai sewa selesai (riwayat) / hapus permanen
│   ├── admin.php        # Endpoint admin: pending, all, stats, approve, reject
│   └── admin_lockers.php # CRUD loker admin: list, create, update, delete, release
├── database/
│   ├── schema.sql       # DDL 4 tabel berelasi (users, locations, lockers, rentals)
│   ├── seed.sql         # Data awal zona, loker, user dummy, dan contoh transaksi
│   ├── migration_history.sql        # Migrasi kolom tanggal_dikembalikan
│   └── migration_admin_approval.sql # Migrasi role admin + alur approval
├── public/
│   ├── index.html       # Antarmuka HTML5 semantik (sisi pengguna)
│   ├── style.css        # Styling CSS3 Grid/Flexbox responsif (desktop & mobile)
│   ├── app.js           # Fetch API, validasi form, kalkulasi biaya real-time, DOM
│   ├── admin.html       # Panel administrator: login + dashboard approval
│   └── admin.js         # Logika panel admin (Fetch API, setujui/tolak)
├── tools/
│   ├── generate_logo.py      # Generator logo (palet dari style.css)
│   ├── make_admin.php        # Buat / promosikan akun admin (hash via PHP)
│   ├── test_admin_flow.py    # Tes end-to-end alur approval admin
│   ├── test_locker_admin.py  # Tes end-to-end CRUD loker + ketersediaan real-time
│   ├── test_bulk_actions.py  # Tes end-to-end aksi massal + tombol kembalikan user
│   ├── test_user_buttons.py  # Tes tombol user (kembalikan aktif / batalkan menunggu)
│   ├── test_privacy.py       # Tes privasi riwayat + isolasi data antar user
│   ├── check_render_buttons.js # Render nyata renderRentals() per status
│   └── check_dom_ids.py      # Pastikan semua getElementById ada di HTML
└── README.md
```

## Fitur Utama
1. **Eksplorasi Zona & Loker (Publik)**: Menampilkan 4 zona kampus (`Gedung A - Lantai 1`, `Perpustakaan Pusat`, `Lab Komputer Terpadu`, `Student Center`) lengkap dengan ringkasan slot kosong/terisi serta filter zona dan status secara dinamis.
2. **Autentikasi Pengguna**: Registrasi (`password_hash`) dan login (`password_verify`) berbasis PHP Session (`HttpOnly`, `SameSite=Lax`) serta logout.
3. **Kalkulasi Biaya Instan (JavaScript DOM)**: Menghitung estimasi tanggal selesai dan total biaya secara real-time saat memilih loker, paket (`harian` / `mingguan`), jumlah durasi, dan tanggal mulai.
4. **CRUD Penuh Data Sewa (`rentals`)**:
   - **Create**: Mengajukan sewa loker kosong dengan transaksi database (`SELECT ... FOR UPDATE`). Status awal `menunggu` dan loker ditahan sebagai `dipesan` sampai admin memutuskan.
   - **Read**: Melihat daftar sewa pada bagian **Loker Saya** lengkap dengan penanda status **OVERDUE** jika melewati `tanggal_selesai`. Sewa yang sudah dikembalikan tetap tampil dengan badge **Selesai** + tanggal pengembalian.
   - **Update**: Memperpanjang durasi sewa aktif dan menghitung ulang tanggal selesai serta total biaya di server.
   - **Delete**: Dua mode — `return` menandai sewa `selesai` + menyimpan `tanggal_dikembalikan` (data tetap tersimpan sebagai riwayat, loker jadi `kosong`), dan `delete` untuk menghapus permanen baris riwayat.
5. **Panel Admin & Approval Peminjaman**: Halaman terpisah `public/admin.html` dengan login khusus akun ber-role `admin`.
   - **Dashboard**: 8 kartu ringkasan (menunggu, aktif, selesai, ditolak, loker kosong/dipesan/terisi, total pendapatan).
   - **Setujui**: `rentals.status` jadi `aktif`, `lockers.status` jadi `terisi`, `approved_by` + `approved_at` tercatat.
   - **Tolak**: `rentals.status` jadi `ditolak` + `alasan_penolakan`, loker kembali `kosong`.
   - **Riwayat global**: 200 transaksi terbaru seluruh pengguna beserta admin yang memproses.
   - Otorisasi server-side: `require_admin()` mengembalikan 401 bila belum login dan 403 bila role bukan admin.
6. **Kelola Stok Loker (Admin)**: Bagian **Kelola Loker** di panel admin.
   - **Tambah**: `POST admin_lockers.php?action=create` — zona, nomor, ukuran, tarif harian & mingguan.
   - **Ubah**: `POST ...?action=update` — field parsial, langsung terlihat di tampilan user.
   - **Hapus**: `POST ...?action=delete` — ditolak `409` bila loker masih punya sewa aktif/pengajuan.
   - **Kosongkan paksa**: `POST ...?action=release` — sewa aktif jadi `selesai` + `tanggal_dikembalikan`, pengajuan `menunggu` jadi `ditolak`, loker kembali `kosong` dan **muncul lagi** di tampilan user.
   - **Aksi massal**: checkbox per baris + *pilih semua*. `POST ...?action=release_bulk` (body `{"ids":[1,2,3]}`) mengosongkan banyak loker sekaligus; `POST ...?action=delete_bulk` menghapus massal dan menolak `409` bila ada satu saja loker yang masih punya sewa aktif/pengajuan. Keduanya berjalan dalam satu transaksi dengan `SELECT ... FOR UPDATE ORDER BY id` (hindari deadlock).
   - Tabel kelola menampilkan status (`kosong`/`dipesan`/`terisi`), penyewa, dan filter per zona.
7. **Ketersediaan Real-time**: `GET lockers.php` hanya mengembalikan loker berstatus `kosong`. Begitu user mengajukan sewa, kartu loker **hilang** dari tampilan user; setelah dikembalikan (oleh user atau admin), kartu **muncul kembali**. Penyaringan ini dipaksa di server: parameter `?status=` dan `?include_all=1` hanya dihormati bila sesi ber-role `admin`.
8. **Riwayat Sewa Bersifat Privat**: `GET read.php` memakai `WHERE r.user_id = ?` dari sesi, sehingga user hanya melihat sewa miliknya sendiri. `update.php` dan `delete.php` juga menyertakan `AND user_id = ?` pada `SELECT ... FOR UPDATE`, jadi percobaan mengubah/menghapus sewa milik user lain dijawab `404`. Riwayat global hanya tersedia di panel admin (`admin.php?action=all`).
9. **Keamanan Dasar**: Hashing password, PDO *prepared statements* (anti SQL Injection), validasi input sisi klien & server, sanitasi output DOM (`escapeHtml`) untuk mencegah XSS, serta pembatasan endpoint admin berbasis role sesi.

## Cara Instalasi & Menjalankan Secara Lokal (XAMPP)
1. Jalankan **Apache** dan **MySQL** dari XAMPP Control Panel (atau `start-lockin.bat`).
2. Impor skema dan data awal ke MySQL:
   ```bash
   mysql -u root < database/schema.sql
   mysql -u root < database/seed.sql
   ```
   *(Atau melalui phpMyAdmin dengan mengimpor `database/schema.sql` lalu `database/seed.sql`.)*
3. **Database yang sudah berjalan** — jalankan migrasi (sekali saja, berurutan):
   ```bash
   mysql -u root lockin_db < database/migration_history.sql
   mysql -u root lockin_db < database/migration_admin_approval.sql
   ```
4. Buat akun administrator (hash password harus dibuat PHP, tidak bisa lewat `.sql`):
   ```bash
   php tools/make_admin.php
   ```
   Default: `admin@lockin.ac.id` / `admin123`. Kredensial lain:
   ```bash
   php tools/make_admin.php "Nama Admin" admin@kampus.ac.id ADMIN002 passwordbaru
   ```
5. Buka browser:
   - Situs pengguna: `http://LockIn.com`
   - Panel admin: `http://LockIn.com/admin.html`
6. Akun demo:
   - **User** — `andi@lockin.ac.id` / `password123` (juga `siti@lockin.ac.id`)
   - **Admin** — `admin@lockin.ac.id` / `admin123`

## Alur Approval Peminjaman

```
User pilih loker  ->  create.php       ->  rentals.status = 'menunggu'
                                          lockers.status = 'dipesan'
Admin buka panel  ->  admin.php?action=pending
Admin "Setujui"   ->  admin.php?action=approve  ->  rentals.status = 'aktif'
                                                    lockers.status = 'terisi'
Admin "Tolak"     ->  admin.php?action=reject   ->  rentals.status = 'ditolak'
                                                    lockers.status = 'kosong'
User "Kembalikan" ->  delete.php (mode=return)  ->  rentals.status = 'selesai'
                                                    lockers.status = 'kosong'
```

Tes otomatis seluruh alur:
```bash
python tools/test_admin_flow.py
```

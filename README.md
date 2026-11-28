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
│   ├── lockers.php      # Daftar loker beserta filter zona & status
│   ├── read.php         # CRUD Read: riwayat sewa milik user login + flag overdue
│   ├── create.php       # CRUD Create: sewa loker + cegah double booking (FOR UPDATE)
│   ├── update.php       # CRUD Update: perpanjang durasi sewa aktif
│   └── delete.php       # CRUD Delete: tandai sewa selesai (riwayat) / hapus permanen
├── database/
│   ├── schema.sql       # DDL 4 tabel berelasi (users, locations, lockers, rentals)
│   ├── seed.sql         # Data awal zona, loker, user dummy, dan contoh transaksi
│   └── migration_history.sql  # Migrasi kolom tanggal_dikembalikan (riwayat sewa)
├── public/
│   ├── index.html       # Antarmuka HTML5 semantik
│   ├── style.css        # Styling CSS3 Grid/Flexbox responsif (desktop & mobile)
│   └── app.js           # Fetch API, validasi form, kalkulasi biaya real-time, DOM
└── README.md
```

## Fitur Utama
1. **Eksplorasi Zona & Loker (Publik)**: Menampilkan 4 zona kampus (`Gedung A - Lantai 1`, `Perpustakaan Pusat`, `Lab Komputer Terpadu`, `Student Center`) lengkap dengan ringkasan slot kosong/terisi serta filter zona dan status secara dinamis.
2. **Autentikasi Pengguna**: Registrasi (`password_hash`) dan login (`password_verify`) berbasis PHP Session (`HttpOnly`, `SameSite=Lax`) serta logout.
3. **Kalkulasi Biaya Instan (JavaScript DOM)**: Menghitung estimasi tanggal selesai dan total biaya secara real-time saat memilih loker, paket (`harian` / `mingguan`), jumlah durasi, dan tanggal mulai.
4. **CRUD Penuh Data Sewa (`rentals`)**:
   - **Create**: Menyewa loker kosong dengan transaksi database (`SELECT ... FOR UPDATE`) untuk mencegah pemesanan ganda (*double booking*).
   - **Read**: Melihat daftar sewa pada bagian **Loker Saya** lengkap dengan penanda status **OVERDUE** jika melewati `tanggal_selesai`. Sewa yang sudah dikembalikan tetap tampil dengan badge **Selesai** + tanggal pengembalian.
   - **Update**: Memperpanjang durasi sewa aktif dan menghitung ulang tanggal selesai serta total biaya di server.
   - **Delete**: Dua mode — `return` menandai sewa `selesai` + menyimpan `tanggal_dikembalikan` (data tetap tersimpan sebagai riwayat, loker jadi `kosong`), dan `delete` untuk menghapus permanen baris riwayat.
5. **Keamanan Dasar**: Hashing password, PDO *prepared statements* (anti SQL Injection), validasi input sisi klien & server, serta sanitasi output DOM (`escapeHtml`) untuk mencegah XSS.

## Cara Instalasi & Menjalankan Secara Lokal (XAMPP)
1. Pastikan folder `lockin` berada di `C:\xampp\htdocs\lockin`.
2. Jalankan **Apache** dan **MySQL** dari XAMPP Control Panel.
3. Impor skema dan data awal ke MySQL:
   ```bash
   mysql -u root < database/schema.sql
   mysql -u root < database/seed.sql
   ```
   *(Atau melalui phpMyAdmin dengan mengimpor `database/schema.sql` lalu `database/seed.sql`.)*
4. Buka browser dan akses:
   ```
   http://localhost/lockin/public/
   ```
5. Akun demo bawaan (`seed.sql`):
   - **Email**: `andi@lockin.ac.id` atau `siti@lockin.ac.id`
   - **Password**: `password123`

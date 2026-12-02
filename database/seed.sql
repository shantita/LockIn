-- LockIn Seed Data (data awal / demo)
-- Target: MySQL / MariaDB (lockin_db)
--
-- Impor setelah database/schema.sql:
--   mysql -u root < database/seed.sql
--
-- Akun demo:
--   Admin : admin@lockin.ac.id / admin123
--   User  : andi@lockin.ac.id  / password123
--   User  : siti@lockin.ac.id  / password123

USE lockin_db;

-- Kosongkan tabel agar seed bisa dijalankan ulang tanpa duplikat
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE rentals;
TRUNCATE TABLE lockers;
TRUNCATE TABLE locations;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users: 2 user ('password123') + 1 admin ('admin123')
INSERT INTO users (id, nama, email, nim_nis, password, role) VALUES
(1, 'Andi Pratama',        'andi@lockin.ac.id',  '202301001', '$2y$10$6lGgrUoCY5ZNBaBjV6gud.TX3M5StNSRKlYMU7NIGuodMrkvLmKIK', 'user'),
(2, 'Siti Rahma',          'siti@lockin.ac.id',  '202301002', '$2y$10$5b2wlI2nTsm1nCnxr7Ndc.e59ui9WNn9MHVQpZr.Df6z.GBXYo2QK', 'user'),
(3, 'Administrator LockIn','admin@lockin.ac.id', 'ADMIN001',  '$2y$12$6uorkh9VpSMXqx/UinMcl.U6q4eUmZsAv7lJTI19gUnA4aDIyWE4m', 'admin');

-- 2. Locations: 4 zona kampus
INSERT INTO locations (id, nama_zona, deskripsi) VALUES
(1, 'Gedung A - Lantai 1',  'Area lobi utama dekat pintu masuk dan resepsionis Gedung A.'),
(2, 'Perpustakaan Pusat',   'Area penitipan tas dan barang di lantai dasar Perpustakaan Pusat.'),
(3, 'Lab Komputer Terpadu', 'Koridor depan ruang praktikum laboratorium komputer.'),
(4, 'Student Center',       'Area kegiatan mahasiswa dan kantin lantai 1 Student Center.');

-- 3. Lockers: 16 loker tersebar di 4 zona; status sinkron dengan rentals
-- Tarif: Kecil (3000/15000), Medium (5000/25000), Besar (8000/40000)
INSERT INTO lockers (id, location_id, nomor_loker, ukuran, tarif_harian, tarif_mingguan, status) VALUES
(1,  1, 'A-01', 'Kecil',  3000, 15000, 'terisi'),
(2,  1, 'A-02', 'Kecil',  3000, 15000, 'kosong'),
(3,  1, 'A-03', 'Medium', 5000, 25000, 'kosong'),
(4,  1, 'A-04', 'Besar',  8000, 40000, 'kosong'),
(5,  2, 'P-01', 'Kecil',  3000, 15000, 'kosong'),
(6,  2, 'P-02', 'Medium', 5000, 25000, 'terisi'),
(7,  2, 'P-03', 'Medium', 5000, 25000, 'kosong'),
(8,  2, 'P-04', 'Besar',  8000, 40000, 'kosong'),
(9,  3, 'L-01', 'Kecil',  3000, 15000, 'dipesan'),
(10, 3, 'L-02', 'Medium', 5000, 25000, 'kosong'),
(11, 3, 'L-03', 'Besar',  8000, 40000, 'terisi'),
(12, 3, 'L-04', 'Besar',  8000, 40000, 'kosong'),
(13, 4, 'S-01', 'Kecil',  3000, 15000, 'kosong'),
(14, 4, 'S-02', 'Medium', 5000, 25000, 'kosong'),
(15, 4, 'S-03', 'Medium', 5000, 25000, 'kosong'),
(16, 4, 'S-04', 'Besar',  8000, 40000, 'kosong');

-- 4. Rentals:
-- Loker 1, 6, 11 berstatus 'aktif' (sinkron dengan status 'terisi')
-- Loker 9 berstatus 'dipesan' karena ada pengajuan 'menunggu' (id 6)
-- Loker 11 sengaja overdue untuk demo penanda jatuh tempo
INSERT INTO rentals (id, user_id, locker_id, paket, jumlah_durasi, tanggal_mulai, tanggal_selesai, total_biaya, status, tanggal_dikembalikan, approved_by, approved_at) VALUES
(1, 1, 1,  'harian',   3, DATE_SUB(CURDATE(), INTERVAL 1 DAY),  DATE_ADD(CURDATE(), INTERVAL 2 DAY), 9000,  'aktif',    NULL, 3, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(2, 2, 6,  'mingguan', 1, CURDATE(),                            DATE_ADD(CURDATE(), INTERVAL 7 DAY), 25000, 'aktif',    NULL, 3, NOW()),
(3, 1, 11, 'harian',   3, DATE_SUB(CURDATE(), INTERVAL 5 DAY),  DATE_SUB(CURDATE(), INTERVAL 2 DAY), 24000, 'aktif',    NULL, 3, DATE_SUB(NOW(), INTERVAL 5 DAY)),
(4, 2, 2,  'harian',   2, DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 8 DAY), 6000,  'selesai',  DATE_SUB(NOW(), INTERVAL 8 DAY), 3, DATE_SUB(NOW(), INTERVAL 10 DAY)),
(5, 1, 14, 'mingguan', 1, DATE_SUB(CURDATE(), INTERVAL 14 DAY), DATE_SUB(CURDATE(), INTERVAL 7 DAY), 25000, 'selesai',  DATE_SUB(NOW(), INTERVAL 7 DAY), 3, DATE_SUB(NOW(), INTERVAL 14 DAY)),
(6, 2, 9,  'harian',   2, CURDATE(),                            DATE_ADD(CURDATE(), INTERVAL 2 DAY), 6000,  'menunggu', NULL, NULL, NULL);

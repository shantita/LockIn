-- LockIn Database Schema & Seed Data
-- Target: MySQL / MariaDB (utf8mb4_unicode_ci)
-- Impor tunggal: mysql -u root < database/schema.sql
--
-- Akun demo:
--   Admin : admin@lockin.ac.id / admin123
--   User  : andi@lockin.ac.id  / password123
--   User  : siti@lockin.ac.id  / password123

CREATE DATABASE IF NOT EXISTS lockin_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE lockin_db;

-- Drop tabel dalam urutan terbalik dependensi agar bersih saat impor ulang
DROP TABLE IF EXISTS rentals;
DROP TABLE IF EXISTS lockers;
DROP TABLE IF EXISTS locations;
DROP TABLE IF EXISTS users;

-- 1. Tabel users
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  nim_nis VARCHAR(30) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel locations
CREATE TABLE locations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama_zona VARCHAR(100) NOT NULL,
  deskripsi TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel lockers
CREATE TABLE lockers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  location_id INT NOT NULL,
  nomor_loker VARCHAR(10) NOT NULL,
  ukuran ENUM('Kecil','Medium','Besar') NOT NULL DEFAULT 'Medium',
  tarif_harian INT NOT NULL,
  tarif_mingguan INT NOT NULL,
  status ENUM('kosong','dipesan','terisi') NOT NULL DEFAULT 'kosong',
  UNIQUE KEY uq_location_nomor (location_id, nomor_loker),
  CONSTRAINT fk_lockers_location
    FOREIGN KEY (location_id) REFERENCES locations(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel rentals
CREATE TABLE rentals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  locker_id INT NOT NULL,
  paket ENUM('harian','mingguan') NOT NULL,
  jumlah_durasi INT NOT NULL,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  total_biaya INT NOT NULL,
  status ENUM('menunggu','aktif','ditolak','selesai') NOT NULL DEFAULT 'menunggu',
  tanggal_dikembalikan DATETIME NULL DEFAULT NULL,
  approved_by INT NULL DEFAULT NULL,
  approved_at DATETIME NULL DEFAULT NULL,
  alasan_penolakan VARCHAR(255) NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rentals_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_rentals_locker
    FOREIGN KEY (locker_id) REFERENCES lockers(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT fk_rentals_admin
    FOREIGN KEY (approved_by) REFERENCES users(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- DATA AWAL (SEED)
-- ============================================================

-- Users: 2 user ('password123') + 1 admin ('admin123')
INSERT INTO users (id, nama, email, nim_nis, password, role) VALUES
(1, 'Andi Pratama',        'andi@lockin.ac.id',  '202301001', '$2y$10$6lGgrUoCY5ZNBaBjV6gud.TX3M5StNSRKlYMU7NIGuodMrkvLmKIK', 'user'),
(2, 'Siti Rahma',          'siti@lockin.ac.id',  '202301002', '$2y$10$5b2wlI2nTsm1nCnxr7Ndc.e59ui9WNn9MHVQpZr.Df6z.GBXYo2QK', 'user'),
(3, 'Administrator LockIn','admin@lockin.ac.id', 'ADMIN001',  '$2y$12$6uorkh9VpSMXqx/UinMcl.U6q4eUmZsAv7lJTI19gUnA4aDIyWE4m', 'admin');

-- Locations: 4 zona kampus
INSERT INTO locations (id, nama_zona, deskripsi) VALUES
(1, 'Gedung A - Lantai 1',  'Area lobi utama dekat pintu masuk dan resepsionis Gedung A.'),
(2, 'Perpustakaan Pusat',   'Area penitipan tas dan barang di lantai dasar Perpustakaan Pusat.'),
(3, 'Lab Komputer Terpadu', 'Koridor depan ruang praktikum laboratorium komputer.'),
(4, 'Student Center',       'Area kegiatan mahasiswa dan kantin lantai 1 Student Center.');

-- Lockers: 16 loker tersebar di 4 zona; status sinkron dengan rentals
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

-- Rentals:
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

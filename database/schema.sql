-- LockIn Database Schema (struktur tabel)
-- Target: MySQL / MariaDB (utf8mb4_unicode_ci)
--
-- Impor berurutan:
--   mysql -u root < database/schema.sql
--   mysql -u root < database/seed.sql
--
-- Untuk shared hosting (phpMyAdmin): hapus blok CREATE DATABASE + USE di bawah,
-- lalu import ke database yang sudah dibuat dari panel hosting.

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

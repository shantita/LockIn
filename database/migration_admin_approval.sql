-- Migrasi: role admin + alur approval peminjaman loker
--
-- Menambah:
--   users.role                    -> 'user' | 'admin'
--   lockers.status                -> tambah nilai 'dipesan' (menunggu approval)
--   rentals.status                -> tambah 'menunggu' & 'ditolak'
--   rentals.approved_by / approved_at / alasan_penolakan
--
-- Jalankan sekali pada database yang sudah berjalan:
--   mysql -u root lockin_db < database/migration_admin_approval.sql

USE lockin_db;

-- ---------- 1. users.role ----------
ALTER TABLE users
  ADD COLUMN role ENUM('user','admin') NOT NULL DEFAULT 'user' AFTER password;

-- ---------- 2. lockers.status + 'dipesan' ----------
ALTER TABLE lockers
  MODIFY COLUMN status ENUM('kosong','dipesan','terisi') NOT NULL DEFAULT 'kosong';

-- ---------- 3. rentals: status baru + kolom approval ----------
ALTER TABLE rentals
  MODIFY COLUMN status ENUM('menunggu','aktif','ditolak','selesai') NOT NULL DEFAULT 'menunggu';

ALTER TABLE rentals
  ADD COLUMN approved_by INT NULL DEFAULT NULL AFTER tanggal_dikembalikan,
  ADD COLUMN approved_at DATETIME NULL DEFAULT NULL AFTER approved_by,
  ADD COLUMN alasan_penolakan VARCHAR(255) NULL DEFAULT NULL AFTER approved_at,
  ADD CONSTRAINT fk_rentals_admin
    FOREIGN KEY (approved_by) REFERENCES users(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;

-- ---------- 4. Data lama: sewa yang sudah ada dianggap sudah disetujui ----------
UPDATE rentals
   SET approved_at = created_at
 WHERE status IN ('aktif','selesai')
   AND approved_at IS NULL;

-- ---------- 5. Akun admin ----------
-- Akun admin TIDAK di-insert di sini karena hash password harus dibuat oleh
-- PHP (password_hash). Buat lewat langkah berikut:
--
--   a) Daftarkan akun lewat API (server yang menghitung hash):
--      curl -X POST http://LockIn.com/api/auth.php?action=register \
--        -H "Content-Type: application/json" \
--        -d '{"nama":"Administrator LockIn","email":"admin@lockin.ac.id",
--             "nim_nis":"ADMIN001","password":"admin123"}'
--
--   b) Naikkan role-nya menjadi admin:
--      UPDATE users SET role = 'admin' WHERE email = 'admin@lockin.ac.id';
--
-- Setelah itu login di http://LockIn.com/admin.html memakai akun tersebut.

UPDATE users SET role = 'admin' WHERE email = 'admin@lockin.ac.id';

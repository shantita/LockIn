-- Migrasi: riwayat pengembalian loker
-- Menambah kolom tanggal_dikembalikan agar sewa yang dikembalikan tetap tersimpan
-- sebagai riwayat (status = 'selesai') alih-alih dihapus permanen.
--
-- Jalankan sekali pada database yang sudah ada:
--   mysql -u root lockin_db < database/migration_history.sql

USE lockin_db;

ALTER TABLE rentals
  ADD COLUMN tanggal_dikembalikan DATETIME NULL DEFAULT NULL AFTER status;

-- Tandai sisa data lama: sewa 'selesai' tanpa tanggal pengembalian
UPDATE rentals
   SET tanggal_dikembalikan = CONCAT(tanggal_selesai, ' 23:59:59')
 WHERE status = 'selesai'
   AND tanggal_dikembalikan IS NULL;

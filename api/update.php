<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['POST', 'PUT']);
$userId = require_auth();

$input = get_json_input();

$rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
$tambahDurasi = filter_var($input['tambah_durasi'] ?? null, FILTER_VALIDATE_INT);

if ($rentalId === false || $rentalId <= 0) {
    json_response(false, 'id sewa tidak valid.', null, 422);
}
if ($tambahDurasi === false || $tambahDurasi < 1) {
    json_response(false, 'tambah_durasi minimal 1.', null, 422);
}

try {
    $conn->begin_transaction();

    $stmt = db_query(
        "SELECT
            r.id,
            r.user_id,
            r.locker_id,
            r.paket,
            r.jumlah_durasi,
            r.tanggal_mulai,
            r.tanggal_selesai,
            r.total_biaya,
            r.status,
            l.tarif_harian,
            l.tarif_mingguan
         FROM rentals r
         INNER JOIN lockers l ON l.id = r.locker_id
         WHERE r.id = ? AND r.user_id = ?
         FOR UPDATE"
    , [$rentalId, $userId]);
    $rental = db_fetch_one($stmt);

    if (!$rental) {
        $conn->rollback();
        json_response(false, 'Data sewa tidak ditemukan.', null, 404);
    }

    if ($rental['status'] !== 'aktif') {
        $conn->rollback();
        json_response(false, 'Hanya sewa aktif yang dapat diperpanjang.', null, 409);
    }

    $newJumlahDurasi = (int) $rental['jumlah_durasi'] + $tambahDurasi;
    $daysAdded = $rental['paket'] === 'mingguan' ? ($tambahDurasi * 7) : $tambahDurasi;

    $selesaiDate = new DateTimeImmutable($rental['tanggal_selesai']);
    $newTanggalSelesai = $selesaiDate->modify("+{$daysAdded} days")->format('Y-m-d');

    $tarif = $rental['paket'] === 'mingguan'
        ? (int) $rental['tarif_mingguan']
        : (int) $rental['tarif_harian'];
    $newTotalBiaya = $tarif * $newJumlahDurasi;

    $updateStmt = db_query(
        'UPDATE rentals SET jumlah_durasi = ?, tanggal_selesai = ?, total_biaya = ? WHERE id = ? AND user_id = ?'
    , [
        $newJumlahDurasi,
        $newTanggalSelesai,
        $newTotalBiaya,
        $rentalId,
        $userId,
    ]);

    $conn->commit();

    json_response(true, 'Sewa loker berhasil diperpanjang.', [
        'id' => $rentalId,
        'locker_id' => (int) $rental['locker_id'],
        'paket' => $rental['paket'],
        'jumlah_durasi' => $newJumlahDurasi,
        'tanggal_mulai' => $rental['tanggal_mulai'],
        'tanggal_selesai' => $newTanggalSelesai,
        'total_biaya' => $newTotalBiaya,
        'status' => $rental['status'],
    ]);
} catch (Throwable $e) {
    $conn->rollback();
    json_response(false, 'Gagal memperpanjang sewa loker.', null, 500);
}

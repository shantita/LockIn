<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['POST', 'DELETE']);
$userId = require_auth();

$input = get_json_input();
$rawId = $input['id'] ?? query_param('id');
$rentalId = filter_var($rawId, FILTER_VALIDATE_INT);

// mode:
//   'return' (default) -> tandai sewa selesai + catat tanggal pengembalian (riwayat tetap ada)
//   'delete'           -> hapus permanen baris riwayat (CRUD Delete)
$mode = strtolower(trim((string) ($input['mode'] ?? query_param('mode', 'return'))));
if (!in_array($mode, ['return', 'delete'], true)) {
    json_response(false, 'mode harus return atau delete.', null, 422);
}

if ($rentalId === false || $rentalId <= 0) {
    json_response(false, 'id sewa tidak valid.', null, 422);
}

try {
    $conn->begin_transaction();

    $stmt = db_query(
        'SELECT id, user_id, locker_id, status, tanggal_dikembalikan
           FROM rentals
          WHERE id = ? AND user_id = ?
          FOR UPDATE'
    , [$rentalId, $userId]);
    $rental = db_fetch_one($stmt);

    if (!$rental) {
        $conn->rollback();
        json_response(false, 'Data sewa tidak ditemukan.', null, 404);
    }

    $lockerId = (int) $rental['locker_id'];

    if ($mode === 'return') {
        if ($rental['status'] === 'selesai') {
            $conn->rollback();
            json_response(false, 'Sewa ini sudah dikembalikan sebelumnya.', null, 409);
        }
        if ($rental['status'] !== 'aktif') {
            $conn->rollback();
            json_response(false, 'Hanya sewa berstatus aktif yang bisa dikembalikan.', null, 409);
        }

        $returnStmt = db_query(
            "UPDATE rentals
                SET status = 'selesai',
                    tanggal_dikembalikan = NOW()
              WHERE id = ? AND user_id = ?"
        , [$rentalId, $userId]);

        $updateLocker = db_query("UPDATE lockers SET status = 'kosong' WHERE id = ?", [$lockerId]);

        $conn->commit();

        $fetch = db_query('SELECT tanggal_dikembalikan FROM rentals WHERE id = ? LIMIT 1', [$rentalId]);
        $returnedAt = db_fetch_value($fetch);

        json_response(true, 'Loker berhasil dikembalikan. Sewa ditandai selesai.', [
            'id' => $rentalId,
            'locker_id' => $lockerId,
            'status' => 'selesai',
            'tanggal_dikembalikan' => $returnedAt,
        ]);
    }

    // mode === 'delete' -> hapus permanen riwayat
    if ($rental['status'] === 'aktif') {
        $updateLocker = db_query("UPDATE lockers SET status = 'kosong' WHERE id = ?", [$lockerId]);
    }
    if ($rental['status'] === 'menunggu') {
        // Pengajuan yang belum diproses admin: batalkan dan lepaskan loker.
        $updateLocker = db_query("UPDATE lockers SET status = 'kosong' WHERE id = ? AND status = 'dipesan'", [$lockerId]);
    }

    $deleteStmt = db_query('DELETE FROM rentals WHERE id = ? AND user_id = ?', [$rentalId, $userId]);

    $conn->commit();

    json_response(true, 'Riwayat sewa berhasil dihapus permanen.', [
        'id' => $rentalId,
        'locker_id' => $lockerId,
    ]);
} catch (Throwable $e) {
    $conn->rollback();
    json_response(false, 'Gagal memproses data sewa.', null, 500);
}

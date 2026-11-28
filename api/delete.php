<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['POST', 'DELETE']);
$userId = require_auth();

$input = get_json_input();
$rawId = $input['id'] ?? query_param('id');
$rentalId = filter_var($rawId, FILTER_VALIDATE_INT);

if ($rentalId === false || $rentalId <= 0) {
    json_response(false, 'id sewa tidak valid.', null, 422);
}

try {
    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'SELECT id, user_id, locker_id, status FROM rentals WHERE id = ? AND user_id = ? FOR UPDATE'
    );
    $stmt->execute([$rentalId, $userId]);
    $rental = $stmt->fetch();

    if (!$rental) {
        $pdo->rollBack();
        json_response(false, 'Data sewa tidak ditemukan.', null, 404);
    }

    if ($rental['status'] === 'aktif') {
        $updateLocker = $pdo->prepare("UPDATE lockers SET status = 'kosong' WHERE id = ?");
        $updateLocker->execute([(int) $rental['locker_id']]);
    }

    $deleteStmt = $pdo->prepare('DELETE FROM rentals WHERE id = ? AND user_id = ?');
    $deleteStmt->execute([$rentalId, $userId]);

    $pdo->commit();

    json_response(true, 'Data sewa berhasil dihapus.', [
        'id' => $rentalId,
        'locker_id' => (int) $rental['locker_id'],
    ]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(false, 'Gagal menghapus data sewa.', null, 500);
}

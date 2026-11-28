<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['POST']);
$userId = require_auth();

$input = get_json_input();

$lockerId = filter_var($input['locker_id'] ?? null, FILTER_VALIDATE_INT);
$paket = strtolower(trim((string) ($input['paket'] ?? '')));
$jumlahDurasi = filter_var($input['jumlah_durasi'] ?? null, FILTER_VALIDATE_INT);
$tanggalMulai = trim((string) ($input['tanggal_mulai'] ?? ''));

if ($lockerId === false || $lockerId <= 0) {
    json_response(false, 'locker_id tidak valid.', null, 422);
}
if (!in_array($paket, ['harian', 'mingguan'], true)) {
    json_response(false, 'paket harus harian atau mingguan.', null, 422);
}
if ($jumlahDurasi === false || $jumlahDurasi < 1) {
    json_response(false, 'jumlah_durasi minimal 1.', null, 422);
}
if (!is_valid_date($tanggalMulai)) {
    json_response(false, 'Format tanggal_mulai harus YYYY-MM-DD.', null, 422);
}

try {
    $pdo->beginTransaction();

    $lockStmt = $pdo->prepare('SELECT id, nomor_loker, tarif_harian, tarif_mingguan, status FROM lockers WHERE id = ? FOR UPDATE');
    $lockStmt->execute([$lockerId]);
    $locker = $lockStmt->fetch();

    if (!$locker) {
        $pdo->rollBack();
        json_response(false, 'Loker tidak ditemukan.', null, 404);
    }

    if ($locker['status'] !== 'kosong') {
        $pdo->rollBack();
        json_response(false, 'Loker sedang terisi. Pilih loker lain.', null, 409);
    }

    $days = $paket === 'mingguan' ? ($jumlahDurasi * 7) : $jumlahDurasi;
    $mulaiDate = new DateTimeImmutable($tanggalMulai);
    $selesaiDate = $mulaiDate->modify("+{$days} days");
    $tanggalSelesai = $selesaiDate->format('Y-m-d');

    $tarif = $paket === 'mingguan'
        ? (int) $locker['tarif_mingguan']
        : (int) $locker['tarif_harian'];
    $totalBiaya = $tarif * $jumlahDurasi;

    $insertStmt = $pdo->prepare(
        "INSERT INTO rentals (user_id, locker_id, paket, jumlah_durasi, tanggal_mulai, tanggal_selesai, total_biaya, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'aktif')"
    );
    $insertStmt->execute([
        $userId,
        $lockerId,
        $paket,
        $jumlahDurasi,
        $tanggalMulai,
        $tanggalSelesai,
        $totalBiaya,
    ]);
    $rentalId = (int) $pdo->lastInsertId();

    $updateLockerStmt = $pdo->prepare("UPDATE lockers SET status = 'terisi' WHERE id = ?");
    $updateLockerStmt->execute([$lockerId]);

    $pdo->commit();

    json_response(true, 'Sewa loker berhasil dibuat.', [
        'id' => $rentalId,
        'user_id' => $userId,
        'locker_id' => $lockerId,
        'nomor_loker' => $locker['nomor_loker'],
        'paket' => $paket,
        'jumlah_durasi' => $jumlahDurasi,
        'tanggal_mulai' => $tanggalMulai,
        'tanggal_selesai' => $tanggalSelesai,
        'total_biaya' => $totalBiaya,
        'status' => 'aktif',
    ], 201);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(false, 'Gagal membuat sewa loker.', null, 500);
}

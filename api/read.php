<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['GET']);
$userId = require_auth();

$sql = "
    SELECT
        r.id,
        r.user_id,
        r.locker_id,
        r.paket,
        r.jumlah_durasi,
        r.tanggal_mulai,
        r.tanggal_selesai,
        r.total_biaya,
        r.status,
        r.tanggal_dikembalikan,
        r.approved_at,
        r.alasan_penolakan,
        r.created_at,
        l.nomor_loker,
        l.ukuran,
        l.tarif_harian,
        l.tarif_mingguan,
        l.location_id,
        loc.nama_zona
    FROM rentals r
    INNER JOIN lockers l ON l.id = r.locker_id
    INNER JOIN locations loc ON loc.id = l.location_id
    WHERE r.user_id = ?
    ORDER BY r.created_at DESC, r.id DESC
";

$stmt = $pdo->prepare($sql);
$stmt->execute([$userId]);
$rows = $stmt->fetchAll();

$today = date('Y-m-d');

foreach ($rows as &$row) {
    $row['id'] = (int) $row['id'];
    $row['user_id'] = (int) $row['user_id'];
    $row['locker_id'] = (int) $row['locker_id'];
    $row['location_id'] = (int) $row['location_id'];
    $row['jumlah_durasi'] = (int) $row['jumlah_durasi'];
    $row['total_biaya'] = (int) $row['total_biaya'];
    $row['tarif_harian'] = (int) $row['tarif_harian'];
    $row['tarif_mingguan'] = (int) $row['tarif_mingguan'];
    $row['is_overdue'] = ($row['status'] === 'aktif' && $row['tanggal_selesai'] < $today);
}
unset($row);

json_response(true, 'Daftar sewa berhasil dimuat.', $rows);

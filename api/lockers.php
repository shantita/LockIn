<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['GET']);

$locationIdParam = query_param('location_id');
$statusParam = query_param('status');

$viewer = current_user();
$isAdmin = $viewer !== null && ($viewer['role'] ?? 'user') === 'admin';

$conditions = [];
$params = [];

if ($locationIdParam !== null) {
    if (!ctype_digit($locationIdParam) || (int) $locationIdParam <= 0) {
        json_response(false, 'Parameter location_id tidak valid.', null, 422);
    }
    $conditions[] = 'l.location_id = ?';
    $params[] = (int) $locationIdParam;
}

if (!$isAdmin) {
    // Pengunjung & user biasa hanya boleh melihat loker kosong.
    // Loker dipesan/terisi disembunyikan; parameter status diabaikan.
    $conditions[] = "l.status = 'kosong'";
} elseif ($statusParam !== null) {
    $allowedStatuses = ['kosong', 'dipesan', 'terisi'];
    if (!in_array($statusParam, $allowedStatuses, true)) {
        json_response(false, 'Parameter status harus kosong, dipesan, atau terisi.', null, 422);
    }
    $conditions[] = 'l.status = ?';
    $params[] = $statusParam;
} elseif (query_param('available') === '1') {
    // Khusus admin: hanya loker kosong (dipakai dropdown sewa manual).
    $conditions[] = "l.status = 'kosong'";
}

$sql = "
    SELECT
        l.id,
        l.location_id,
        loc.nama_zona,
        l.nomor_loker,
        l.ukuran,
        l.tarif_harian,
        l.tarif_mingguan,
        l.status
    FROM lockers l
    INNER JOIN locations loc ON loc.id = l.location_id
";

if (!empty($conditions)) {
    $sql .= ' WHERE ' . implode(' AND ', $conditions);
}

$sql .= ' ORDER BY l.location_id ASC, l.nomor_loker ASC';

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll();

foreach ($rows as &$row) {
    $row['id'] = (int) $row['id'];
    $row['location_id'] = (int) $row['location_id'];
    $row['tarif_harian'] = (int) $row['tarif_harian'];
    $row['tarif_mingguan'] = (int) $row['tarif_mingguan'];
}
unset($row);

json_response(true, 'Daftar loker berhasil dimuat.', $rows);

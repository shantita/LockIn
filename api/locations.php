<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

require_method(['GET']);

$sql = "
    SELECT
        loc.id,
        loc.nama_zona,
        loc.deskripsi,
        COUNT(l.id) AS total_loker,
        COALESCE(SUM(CASE WHEN l.status = 'kosong' THEN 1 ELSE 0 END), 0) AS tersedia,
        COALESCE(SUM(CASE WHEN l.status = 'dipesan' THEN 1 ELSE 0 END), 0) AS dipesan,
        COALESCE(SUM(CASE WHEN l.status = 'terisi' THEN 1 ELSE 0 END), 0) AS terisi
    FROM locations loc
    LEFT JOIN lockers l ON l.location_id = loc.id
    GROUP BY loc.id, loc.nama_zona, loc.deskripsi
    ORDER BY loc.id ASC
";

$stmt = $pdo->query($sql);
$rows = $stmt->fetchAll();

foreach ($rows as &$row) {
    $row['id'] = (int) $row['id'];
    $row['total_loker'] = (int) $row['total_loker'];
    $row['tersedia'] = (int) $row['tersedia'];
    $row['dipesan'] = (int) $row['dipesan'];
    $row['terisi'] = (int) $row['terisi'];
}
unset($row);

json_response(true, 'Daftar lokasi berhasil dimuat.', $rows);

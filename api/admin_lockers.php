<?php
/**
 * admin_lockers.php — CRUD loker khusus admin.
 *
 * GET  admin_lockers.php?action=list                 -> semua loker + info sewa aktif
 * POST admin_lockers.php?action=create               -> tambah loker
 * POST admin_lockers.php?action=update               -> ubah loker (body: id + field)
 * POST admin_lockers.php?action=delete               -> hapus loker (body: id)
 * POST admin_lockers.php?action=release              -> kosongkan loker paksa (body: id)
 * GET  admin_lockers.php?action=locations            -> daftar zona untuk dropdown
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

$admin = require_admin();
$adminId = (int) $admin['id'];

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$action = strtolower(query_param('action', '') ?? '');

const UKURAN_VALID = ['Kecil', 'Medium', 'Besar'];

/**
 * Validasi & normalisasi payload loker.
 * $requireAll = true untuk create (semua field wajib), false untuk update parsial.
 */
function parse_locker_input(array $input, bool $requireAll): array
{
    $errors = [];
    $data = [];

    $has = static fn(string $k): bool => array_key_exists($k, $input) && $input[$k] !== null && $input[$k] !== '';

    // location_id
    if ($has('location_id') || $requireAll) {
        $loc = filter_var($input['location_id'] ?? null, FILTER_VALIDATE_INT);
        if ($loc === false || $loc <= 0) {
            $errors[] = 'location_id tidak valid.';
        } else {
            $data['location_id'] = $loc;
        }
    }

    // nomor_loker
    if ($has('nomor_loker') || $requireAll) {
        $nomor = trim((string) ($input['nomor_loker'] ?? ''));
        if ($nomor === '') {
            $errors[] = 'Nomor loker wajib diisi.';
        } elseif (mb_strlen($nomor) > 10) {
            $errors[] = 'Nomor loker maksimal 10 karakter.';
        } else {
            $data['nomor_loker'] = $nomor;
        }
    }

    // ukuran
    if ($has('ukuran') || $requireAll) {
        $ukuran = (string) ($input['ukuran'] ?? '');
        if (!in_array($ukuran, UKURAN_VALID, true)) {
            $errors[] = 'Ukuran harus Kecil, Medium, atau Besar.';
        } else {
            $data['ukuran'] = $ukuran;
        }
    }

    // tarif_harian
    if ($has('tarif_harian') || $requireAll) {
        $harian = filter_var($input['tarif_harian'] ?? null, FILTER_VALIDATE_INT);
        if ($harian === false || $harian < 0) {
            $errors[] = 'Tarif harian harus angka >= 0.';
        } else {
            $data['tarif_harian'] = $harian;
        }
    }

    // tarif_mingguan
    if ($has('tarif_mingguan') || $requireAll) {
        $mingguan = filter_var($input['tarif_mingguan'] ?? null, FILTER_VALIDATE_INT);
        if ($mingguan === false || $mingguan < 0) {
            $errors[] = 'Tarif mingguan harus angka >= 0.';
        } else {
            $data['tarif_mingguan'] = $mingguan;
        }
    }

    return [$data, $errors];
}

// ---------------- GET ----------------

if ($method === 'GET') {
    if ($action === 'locations') {
        $stmt = $pdo->query('SELECT id, nama_zona FROM locations ORDER BY id ASC');
        $rows = $stmt->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
        }
        unset($r);
        json_response(true, 'Daftar zona.', $rows);
    }

    if ($action === 'list' || $action === '') {
        $sql = "
            SELECT
                l.id,
                l.location_id,
                l.nomor_loker,
                l.ukuran,
                l.tarif_harian,
                l.tarif_mingguan,
                l.status,
                loc.nama_zona,
                r.id          AS rental_id,
                r.status      AS rental_status,
                r.tanggal_mulai,
                r.tanggal_selesai,
                u.nama        AS nama_penyewa,
                u.nim_nis     AS nim_penyewa
            FROM lockers l
            INNER JOIN locations loc ON loc.id = l.location_id
            LEFT JOIN rentals r
                   ON r.locker_id = l.id
                  AND r.status IN ('menunggu','aktif')
            LEFT JOIN users u ON u.id = r.user_id
            ORDER BY l.location_id ASC, l.nomor_loker ASC
        ";
        $stmt = $pdo->query($sql);
        $rows = $stmt->fetchAll();

        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['location_id'] = (int) $row['location_id'];
            $row['tarif_harian'] = (int) $row['tarif_harian'];
            $row['tarif_mingguan'] = (int) $row['tarif_mingguan'];
            $row['rental_id'] = $row['rental_id'] !== null ? (int) $row['rental_id'] : null;
        }
        unset($row);

        json_response(true, 'Daftar seluruh loker.', $rows);
    }

    json_response(false, 'Action GET tidak valid. Gunakan list atau locations.', null, 404);
}

// ---------------- POST ----------------

if ($method !== 'POST') {
    json_response(false, 'Method tidak diizinkan.', null, 405);
}

$input = get_json_input();

if ($action === 'create') {
    [$data, $errors] = parse_locker_input($input, true);

    if (!empty($errors)) {
        json_response(false, implode(' ', $errors), null, 422);
    }

    $locCheck = $pdo->prepare('SELECT id FROM locations WHERE id = ? LIMIT 1');
    $locCheck->execute([$data['location_id']]);
    if (!$locCheck->fetch()) {
        json_response(false, 'Zona lokasi tidak ditemukan.', null, 404);
    }

    try {
        $stmt = $pdo->prepare(
            "INSERT INTO lockers (location_id, nomor_loker, ukuran, tarif_harian, tarif_mingguan, status)
             VALUES (?, ?, ?, ?, ?, 'kosong')"
        );
        $stmt->execute([
            $data['location_id'],
            $data['nomor_loker'],
            $data['ukuran'],
            $data['tarif_harian'],
            $data['tarif_mingguan'],
        ]);
        $newId = (int) $pdo->lastInsertId();

        json_response(true, 'Loker baru ditambahkan.', [
            'id' => $newId,
            'nomor_loker' => $data['nomor_loker'],
            'status' => 'kosong',
        ], 201);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            json_response(false, 'Nomor loker sudah dipakai di zona tersebut.', null, 409);
        }
        json_response(false, 'Gagal menambahkan loker.', null, 500);
    }
}

if ($action === 'update') {
    $lockerId = filter_var($input['id'] ?? query_param('id'), FILTER_VALIDATE_INT);
    if ($lockerId === false || $lockerId <= 0) {
        json_response(false, 'id loker tidak valid.', null, 422);
    }

    [$data, $errors] = parse_locker_input($input, false);

    if (!empty($errors)) {
        json_response(false, implode(' ', $errors), null, 422);
    }
    if (empty($data)) {
        json_response(false, 'Tidak ada field yang diubah.', null, 422);
    }

    $exists = $pdo->prepare('SELECT id FROM lockers WHERE id = ? LIMIT 1');
    $exists->execute([$lockerId]);
    if (!$exists->fetch()) {
        json_response(false, 'Loker tidak ditemukan.', null, 404);
    }

    if (isset($data['location_id'])) {
        $locCheck = $pdo->prepare('SELECT id FROM locations WHERE id = ? LIMIT 1');
        $locCheck->execute([$data['location_id']]);
        if (!$locCheck->fetch()) {
            json_response(false, 'Zona lokasi tidak ditemukan.', null, 404);
        }
    }

    $set = implode(', ', array_map(static fn($k) => "{$k} = ?", array_keys($data)));
    $params = array_values($data);
    $params[] = $lockerId;

    try {
        $stmt = $pdo->prepare("UPDATE lockers SET {$set} WHERE id = ?");
        $stmt->execute($params);
        json_response(true, 'Data loker diperbarui.', ['id' => $lockerId]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            json_response(false, 'Nomor loker sudah dipakai di zona tersebut.', null, 409);
        }
        json_response(false, 'Gagal memperbarui loker.', null, 500);
    }
}

if ($action === 'delete') {
    $lockerId = filter_var($input['id'] ?? query_param('id'), FILTER_VALIDATE_INT);
    if ($lockerId === false || $lockerId <= 0) {
        json_response(false, 'id loker tidak valid.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT id, nomor_loker FROM lockers WHERE id = ? FOR UPDATE');
        $stmt->execute([$lockerId]);
        $locker = $stmt->fetch();

        if (!$locker) {
            $pdo->rollBack();
            json_response(false, 'Loker tidak ditemukan.', null, 404);
        }

        // Cegah hapus bila masih ada sewa aktif / pengajuan menunggu.
        $busy = $pdo->prepare("SELECT COUNT(*) FROM rentals WHERE locker_id = ? AND status IN ('menunggu','aktif')");
        $busy->execute([$lockerId]);
        if ((int) $busy->fetchColumn() > 0) {
            $pdo->rollBack();
            json_response(false, 'Loker masih dipakai sewa aktif atau pengajuan. Kosongkan dulu sebelum dihapus.', null, 409);
        }

        // Riwayat selesai/ditolak ikut terhapus karena FK rentals -> lockers RESTRICT.
        $pdo->prepare("DELETE FROM rentals WHERE locker_id = ? AND status IN ('selesai','ditolak')")
            ->execute([$lockerId]);

        $pdo->prepare('DELETE FROM lockers WHERE id = ?')->execute([$lockerId]);

        $pdo->commit();

        json_response(true, 'Loker dihapus.', ['id' => $lockerId, 'nomor_loker' => $locker['nomor_loker']]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal menghapus loker.', null, 500);
    }
}

if ($action === 'release') {
    $lockerId = filter_var($input['id'] ?? query_param('id'), FILTER_VALIDATE_INT);
    if ($lockerId === false || $lockerId <= 0) {
        json_response(false, 'id loker tidak valid.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT id, nomor_loker, status FROM lockers WHERE id = ? FOR UPDATE');
        $stmt->execute([$lockerId]);
        $locker = $stmt->fetch();

        if (!$locker) {
            $pdo->rollBack();
            json_response(false, 'Loker tidak ditemukan.', null, 404);
        }

        // Sewa aktif -> selesai (riwayat tetap tersimpan).
        $aktif = $pdo->prepare(
            "UPDATE rentals
                SET status = 'selesai',
                    tanggal_dikembalikan = NOW(),
                    approved_by = ?,
                    approved_at = COALESCE(approved_at, NOW())
              WHERE locker_id = ? AND status = 'aktif'"
        );
        $aktif->execute([$adminId, $lockerId]);
        $jmlAktif = $aktif->rowCount();

        // Pengajuan menunggu -> ditolak otomatis.
        $menunggu = $pdo->prepare(
            "UPDATE rentals
                SET status = 'ditolak',
                    alasan_penolakan = 'Loker dikosongkan oleh admin.',
                    approved_by = ?,
                    approved_at = NOW()
              WHERE locker_id = ? AND status = 'menunggu'"
        );
        $menunggu->execute([$adminId, $lockerId]);
        $jmlMenunggu = $menunggu->rowCount();

        $pdo->prepare("UPDATE lockers SET status = 'kosong' WHERE id = ?")->execute([$lockerId]);

        $pdo->commit();

        $msg = 'Loker dikosongkan.';
        if ($jmlAktif > 0) {
            $msg .= " {$jmlAktif} sewa aktif ditandai selesai.";
        }
        if ($jmlMenunggu > 0) {
            $msg .= " {$jmlMenunggu} pengajuan menunggu ditolak.";
        }

        json_response(true, $msg, [
            'id' => $lockerId,
            'nomor_loker' => $locker['nomor_loker'],
            'status' => 'kosong',
            'sewa_selesai' => $jmlAktif,
            'pengajuan_ditolak' => $jmlMenunggu,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal mengosongkan loker.', null, 500);
    }
}

if ($action === 'bulk_create') {
    $items = $input['items'] ?? null;

    if (!is_array($items) || empty($items)) {
        json_response(false, 'items harus berupa array berisi minimal satu loker.', null, 422);
    }
    if (count($items) > 100) {
        json_response(false, 'Maksimal 100 loker per sekali tambah.', null, 422);
    }

    // Validasi seluruh item dulu — tolak semua bila ada satu yang salah.
    $validated = [];
    $seen = [];
    foreach ($items as $idx => $item) {
        if (!is_array($item)) {
            json_response(false, "Item #{$idx} bukan objek loker.", null, 422);
        }
        [$data, $errors] = parse_locker_input($item, true);
        if (!empty($errors)) {
            json_response(false, "Item #{$idx}: " . implode(' ', $errors), null, 422);
        }
        $key = $data['location_id'] . '|' . $data['nomor_loker'];
        if (isset($seen[$key])) {
            json_response(false, "Nomor loker {$data['nomor_loker']} muncul lebih dari sekali.", null, 422);
        }
        $seen[$key] = true;
        $validated[] = $data;
    }

    try {
        $pdo->beginTransaction();

        $locIds = array_values(array_unique(array_column($validated, 'location_id')));
        $ph = implode(',', array_fill(0, count($locIds), '?'));
        $locStmt = $pdo->prepare("SELECT id FROM locations WHERE id IN ({$ph})");
        $locStmt->execute($locIds);
        $foundLocs = array_map('intval', array_column($locStmt->fetchAll(), 'id'));

        $missing = array_diff($locIds, $foundLocs);
        if (!empty($missing)) {
            $pdo->rollBack();
            json_response(false, 'Zona lokasi tidak ditemukan: ' . implode(', ', $missing), null, 404);
        }

        $insert = $pdo->prepare(
            "INSERT INTO lockers (location_id, nomor_loker, ukuran, tarif_harian, tarif_mingguan, status)
             VALUES (?, ?, ?, ?, ?, 'kosong')"
        );

        $createdIds = [];
        foreach ($validated as $d) {
            $insert->execute([
                $d['location_id'],
                $d['nomor_loker'],
                $d['ukuran'],
                $d['tarif_harian'],
                $d['tarif_mingguan'],
            ]);
            $createdIds[] = (int) $pdo->lastInsertId();
        }

        $pdo->commit();

        json_response(true, count($createdIds) . ' loker berhasil ditambahkan.', [
            'created' => count($createdIds),
            'ids' => $createdIds,
        ], 201);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($e->getCode() === '23000') {
            json_response(false, 'Ada nomor loker yang sudah dipakai di zona tersebut. Tidak ada yang ditambahkan.', null, 409);
        }
        json_response(false, 'Gagal menambahkan loker massal.', null, 500);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal menambahkan loker massal.', null, 500);
    }
}

if ($action === 'release_bulk') {
    $ids = $input['ids'] ?? null;

    if (!is_array($ids) || empty($ids)) {
        json_response(false, 'ids harus berupa array berisi minimal satu id loker.', null, 422);
    }

    $cleanIds = [];
    foreach ($ids as $raw) {
        $v = filter_var($raw, FILTER_VALIDATE_INT);
        if ($v === false || $v <= 0) {
            json_response(false, 'Setiap id loker harus bilangan bulat positif.', null, 422);
        }
        $cleanIds[] = $v;
    }
    $cleanIds = array_values(array_unique($cleanIds));

    $placeholders = implode(',', array_fill(0, count($cleanIds), '?'));

    try {
        $pdo->beginTransaction();

        // Kunci semua loker terpilih sekaligus (urutan tetap agar tidak deadlock).
        $lockStmt = $pdo->prepare("SELECT id, nomor_loker FROM lockers WHERE id IN ({$placeholders}) ORDER BY id FOR UPDATE");
        $lockStmt->execute($cleanIds);
        $found = $lockStmt->fetchAll();

        if (count($found) !== count($cleanIds)) {
            $pdo->rollBack();
            json_response(false, 'Sebagian loker tidak ditemukan. Muat ulang data lalu coba lagi.', null, 404);
        }

        $aktif = $pdo->prepare(
            "UPDATE rentals
                SET status = 'selesai',
                    tanggal_dikembalikan = NOW(),
                    approved_by = ?,
                    approved_at = COALESCE(approved_at, NOW())
              WHERE locker_id IN ({$placeholders}) AND status = 'aktif'"
        );
        $aktif->execute(array_merge([$adminId], $cleanIds));
        $jmlAktif = $aktif->rowCount();

        $menunggu = $pdo->prepare(
            "UPDATE rentals
                SET status = 'ditolak',
                    alasan_penolakan = 'Loker dikosongkan oleh admin.',
                    approved_by = ?,
                    approved_at = NOW()
              WHERE locker_id IN ({$placeholders}) AND status = 'menunggu'"
        );
        $menunggu->execute(array_merge([$adminId], $cleanIds));
        $jmlMenunggu = $menunggu->rowCount();

        $pdo->prepare("UPDATE lockers SET status = 'kosong' WHERE id IN ({$placeholders})")
            ->execute($cleanIds);

        $pdo->commit();

        $msg = count($cleanIds) . ' loker dikosongkan.';
        if ($jmlAktif > 0) {
            $msg .= " {$jmlAktif} sewa aktif ditandai selesai.";
        }
        if ($jmlMenunggu > 0) {
            $msg .= " {$jmlMenunggu} pengajuan menunggu ditolak.";
        }

        json_response(true, $msg, [
            'lokers' => count($cleanIds),
            'sewa_selesai' => $jmlAktif,
            'pengajuan_ditolak' => $jmlMenunggu,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal mengosongkan loker massal.', null, 500);
    }
}

if ($action === 'delete_bulk') {
    $ids = $input['ids'] ?? null;

    if (!is_array($ids) || empty($ids)) {
        json_response(false, 'ids harus berupa array berisi minimal satu id loker.', null, 422);
    }

    $cleanIds = [];
    foreach ($ids as $raw) {
        $v = filter_var($raw, FILTER_VALIDATE_INT);
        if ($v === false || $v <= 0) {
            json_response(false, 'Setiap id loker harus bilangan bulat positif.', null, 422);
        }
        $cleanIds[] = $v;
    }
    $cleanIds = array_values(array_unique($cleanIds));

    $placeholders = implode(',', array_fill(0, count($cleanIds), '?'));

    try {
        $pdo->beginTransaction();

        $lockStmt = $pdo->prepare("SELECT id FROM lockers WHERE id IN ({$placeholders}) ORDER BY id FOR UPDATE");
        $lockStmt->execute($cleanIds);
        $found = $lockStmt->fetchAll();

        if (count($found) !== count($cleanIds)) {
            $pdo->rollBack();
            json_response(false, 'Sebagian loker tidak ditemukan. Muat ulang data lalu coba lagi.', null, 404);
        }

        // Tolak seluruh operasi bila salah satu loker masih dipakai.
        $busy = $pdo->prepare(
            "SELECT COUNT(*) FROM rentals WHERE locker_id IN ({$placeholders}) AND status IN ('menunggu','aktif')"
        );
        $busy->execute($cleanIds);
        if ((int) $busy->fetchColumn() > 0) {
            $pdo->rollBack();
            json_response(false, 'Ada loker terpilih yang masih punya sewa aktif atau pengajuan. Kosongkan dulu.', null, 409);
        }

        $pdo->prepare("DELETE FROM rentals WHERE locker_id IN ({$placeholders}) AND status IN ('selesai','ditolak')")
            ->execute($cleanIds);

        $pdo->prepare("DELETE FROM lockers WHERE id IN ({$placeholders})")->execute($cleanIds);

        $pdo->commit();

        json_response(true, count($cleanIds) . ' loker dihapus.', ['lokers' => count($cleanIds)]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal menghapus loker massal.', null, 500);
    }
}

json_response(false, 'Action POST tidak valid. Gunakan create, update, delete, release, release_bulk, atau delete_bulk.', null, 404);

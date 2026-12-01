<?php
/**
 * admin.php — endpoint khusus admin untuk approval peminjaman loker.
 *
 * GET  admin.php?action=pending      -> daftar pengajuan menunggu approval
 * GET  admin.php?action=all          -> seluruh riwayat sewa semua user
 * GET  admin.php?action=stats        -> ringkasan angka dashboard admin
 * POST admin.php?action=approve      -> setujui pengajuan (body: id)
 * POST admin.php?action=reject       -> tolak pengajuan (body: id, alasan)
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';

$admin = require_admin();
$adminId = (int) $admin['id'];

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$action = strtolower(query_param('action', '') ?? '');

/** Query dasar join rentals + user + loker + zona. */
function base_rental_sql(): string
{
    return "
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
            r.approved_by,
            r.approved_at,
            r.alasan_penolakan,
            r.created_at,
            u.nama  AS nama_user,
            u.email AS email_user,
            u.nim_nis AS nim_user,
            l.nomor_loker,
            l.ukuran,
            l.location_id,
            loc.nama_zona,
            a.nama  AS nama_admin
        FROM rentals r
        INNER JOIN users u      ON u.id = r.user_id
        INNER JOIN lockers l    ON l.id = r.locker_id
        INNER JOIN locations loc ON loc.id = l.location_id
        LEFT  JOIN users a      ON a.id = r.approved_by
    ";
}

function normalise_rows(array $rows): array
{
    $today = date('Y-m-d');
    $intFields = ['id', 'user_id', 'locker_id', 'jumlah_durasi', 'total_biaya', 'location_id', 'approved_by'];

    foreach ($rows as &$row) {
        foreach ($intFields as $f) {
            if (array_key_exists($f, $row) && $row[$f] !== null) {
                $row[$f] = (int) $row[$f];
            }
        }
        $row['is_overdue'] = ($row['status'] === 'aktif' && $row['tanggal_selesai'] < $today);
    }
    unset($row);

    return $rows;
}

// ---------------- GET ----------------

if ($method === 'GET') {
    if ($action === 'pending') {
        $stmt = $pdo->query(base_rental_sql() . " WHERE r.status = 'menunggu' ORDER BY r.created_at ASC, r.id ASC");
        json_response(true, 'Daftar pengajuan menunggu approval.', normalise_rows($stmt->fetchAll()));
    }

    if ($action === 'all') {
        $stmt = $pdo->query(base_rental_sql() . ' ORDER BY r.created_at DESC, r.id DESC LIMIT 200');
        json_response(true, 'Seluruh riwayat peminjaman.', normalise_rows($stmt->fetchAll()));
    }

    if ($action === 'stats') {
        $pending = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'menunggu'")->fetchColumn();
        $aktif = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'aktif'")->fetchColumn();
        $selesai = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'selesai'")->fetchColumn();
        $ditolak = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'ditolak'")->fetchColumn();
        $lokerkosong = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'kosong'")->fetchColumn();
        $lokerterisi = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'terisi'")->fetchColumn();
        $lokerdipesan = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'dipesan'")->fetchColumn();
        $pendapatan = (int) $pdo->query(
            "SELECT COALESCE(SUM(total_biaya), 0) FROM rentals WHERE status IN ('aktif','selesai')"
        )->fetchColumn();

        json_response(true, 'Ringkasan dashboard admin.', [
            'pending' => $pending,
            'aktif' => $aktif,
            'selesai' => $selesai,
            'ditolak' => $ditolak,
            'locker_kosong' => $lokerkosong,
            'locker_terisi' => $lokerterisi,
            'locker_dipesan' => $lokerdipesan,
            'pendapatan' => $pendapatan,
        ]);
    }

    json_response(false, 'Action GET tidak valid. Gunakan pending, all, atau stats.', null, 404);
}

// ---------------- POST ----------------

if ($method !== 'POST') {
    json_response(false, 'Method tidak diizinkan.', null, 405);
}

$input = get_json_input();
$rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);

if ($rentalId === false || $rentalId <= 0) {
    json_response(false, 'id pengajuan tidak valid.', null, 422);
}

if ($action === 'approve') {
    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare("SELECT id, locker_id, status FROM rentals WHERE id = ? FOR UPDATE");
        $stmt->execute([$rentalId]);
        $rental = $stmt->fetch();

        if (!$rental) {
            $pdo->rollBack();
            json_response(false, 'Pengajuan tidak ditemukan.', null, 404);
        }
        if ($rental['status'] !== 'menunggu') {
            $pdo->rollBack();
            json_response(false, 'Pengajuan ini sudah diproses (status: ' . $rental['status'] . ').', null, 409);
        }

        $lockerId = (int) $rental['locker_id'];

        $lockStmt = $pdo->prepare('SELECT id, status FROM lockers WHERE id = ? FOR UPDATE');
        $lockStmt->execute([$lockerId]);
        $locker = $lockStmt->fetch();

        if (!$locker) {
            $pdo->rollBack();
            json_response(false, 'Loker terkait tidak ditemukan.', null, 404);
        }
        if ($locker['status'] === 'terisi') {
            $pdo->rollBack();
            json_response(false, 'Loker sudah terisi sewa lain. Tolak pengajuan ini.', null, 409);
        }

        $pdo->prepare(
            "UPDATE rentals
                SET status = 'aktif',
                    approved_by = ?,
                    approved_at = NOW(),
                    alasan_penolakan = NULL
              WHERE id = ?"
        )->execute([$adminId, $rentalId]);

        $pdo->prepare("UPDATE lockers SET status = 'terisi' WHERE id = ?")->execute([$lockerId]);

        $pdo->commit();

        json_response(true, 'Pengajuan disetujui. Loker kini aktif disewa.', [
            'id' => $rentalId,
            'status' => 'aktif',
            'locker_id' => $lockerId,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal menyetujui pengajuan.', null, 500);
    }
}

if ($action === 'reject') {
    $alasan = trim((string) ($input['alasan'] ?? ''));

    if ($alasan === '') {
        $alasan = 'Pengajuan tidak disetujui oleh admin.';
    }
    if (mb_strlen($alasan) > 255) {
        json_response(false, 'Alasan penolakan maksimal 255 karakter.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT id, locker_id, status FROM rentals WHERE id = ? FOR UPDATE');
        $stmt->execute([$rentalId]);
        $rental = $stmt->fetch();

        if (!$rental) {
            $pdo->rollBack();
            json_response(false, 'Pengajuan tidak ditemukan.', null, 404);
        }
        if ($rental['status'] !== 'menunggu') {
            $pdo->rollBack();
            json_response(false, 'Pengajuan ini sudah diproses (status: ' . $rental['status'] . ').', null, 409);
        }

        $lockerId = (int) $rental['locker_id'];

        $pdo->prepare(
            "UPDATE rentals
                SET status = 'ditolak',
                    approved_by = ?,
                    approved_at = NOW(),
                    alasan_penolakan = ?
              WHERE id = ?"
        )->execute([$adminId, $alasan, $rentalId]);

        // Loker kembali kosong karena pengajuan ditolak.
        $pdo->prepare("UPDATE lockers SET status = 'kosong' WHERE id = ? AND status = 'dipesan'")
            ->execute([$lockerId]);

        $pdo->commit();

        json_response(true, 'Pengajuan ditolak. Loker dikembalikan ke status kosong.', [
            'id' => $rentalId,
            'status' => 'ditolak',
            'locker_id' => $lockerId,
            'alasan_penolakan' => $alasan,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal menolak pengajuan.', null, 500);
    }
}

json_response(false, 'Action POST tidak valid. Gunakan approve atau reject.', null, 404);

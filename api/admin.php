<?php
/**
 * admin.php — endpoint khusus admin.
 *
 * GET  ?action=pending        -> pengajuan menunggu approval (list user yang sewa)
 * GET  ?action=active         -> sewa aktif + flag jatuh tempo + kontak penyewa
 * GET  ?action=all            -> seluruh riwayat sewa semua user
 * GET  ?action=stats          -> ringkasan angka dashboard
 * GET  ?action=users          -> daftar user untuk dropdown sewa manual
 * POST ?action=approve        -> setujui pengajuan            (body: id)
 * POST ?action=reject         -> tolak pengajuan              (body: id, alasan)
 * POST ?action=extend         -> perpanjang sewa atas nama user (body: id, tambah_durasi)
 * POST ?action=return         -> kembalikan / kosongkan manual (body: id, alasan?)
 * POST ?action=create_rental  -> sewa loker manual            (body: user_id, locker_id, paket, jumlah_durasi, tanggal_mulai)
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
        $row['hari_terlambat'] = $row['is_overdue']
            ? (int) (new DateTimeImmutable($row['tanggal_selesai']))->diff(new DateTimeImmutable($today))->days
            : 0;
        $row['sisa_hari'] = ($row['status'] === 'aktif' && !$row['is_overdue'])
            ? (int) (new DateTimeImmutable($today))->diff(new DateTimeImmutable($row['tanggal_selesai']))->days
            : 0;
    }
    unset($row);

    return $rows;
}

// ---------------- GET ----------------

if ($method === 'GET') {
    if ($action === 'pending') {
        $stmt = $pdo->query(
            base_rental_sql() . " WHERE r.status = 'menunggu' ORDER BY r.created_at ASC, r.id ASC"
        );
        json_response(true, 'Daftar pengajuan menunggu approval.', normalise_rows($stmt->fetchAll()));
    }

    if ($action === 'active') {
        $stmt = $pdo->query(
            base_rental_sql() . " WHERE r.status = 'aktif' ORDER BY r.tanggal_selesai ASC, r.id ASC"
        );
        $rows = normalise_rows($stmt->fetchAll());
        // Yang jatuh tempo tampil paling atas.
        usort($rows, static function (array $a, array $b): int {
            return [$b['is_overdue'], $a['tanggal_selesai']] <=> [$a['is_overdue'], $b['tanggal_selesai']];
        });
        json_response(true, 'Daftar sewa aktif.', $rows);
    }

    if ($action === 'all') {
        $stmt = $pdo->query(base_rental_sql() . ' ORDER BY r.created_at DESC, r.id DESC LIMIT 200');
        json_response(true, 'Seluruh riwayat peminjaman.', normalise_rows($stmt->fetchAll()));
    }

    if ($action === 'users') {
        $stmt = $pdo->query(
            "SELECT id, nama, email, nim_nis
               FROM users
              WHERE role = 'user'
              ORDER BY nama ASC"
        );
        $rows = $stmt->fetchAll();
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
        }
        unset($r);
        json_response(true, 'Daftar user terdaftar.', $rows);
    }

    if ($action === 'stats') {
        $pending = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'menunggu'")->fetchColumn();
        $aktif = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'aktif'")->fetchColumn();
        $selesai = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'selesai'")->fetchColumn();
        $ditolak = (int) $pdo->query("SELECT COUNT(*) FROM rentals WHERE status = 'ditolak'")->fetchColumn();
        $lokerkosong = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'kosong'")->fetchColumn();
        $lokerterisi = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'terisi'")->fetchColumn();
        $lokerdipesan = (int) $pdo->query("SELECT COUNT(*) FROM lockers WHERE status = 'dipesan'")->fetchColumn();
        $overdue = (int) $pdo->query(
            "SELECT COUNT(*) FROM rentals WHERE status = 'aktif' AND tanggal_selesai < CURDATE()"
        )->fetchColumn();
        $pendapatan = (int) $pdo->query(
            "SELECT COALESCE(SUM(total_biaya), 0) FROM rentals WHERE status IN ('aktif','selesai')"
        )->fetchColumn();

        json_response(true, 'Ringkasan dashboard admin.', [
            'pending' => $pending,
            'aktif' => $aktif,
            'selesai' => $selesai,
            'ditolak' => $ditolak,
            'overdue' => $overdue,
            'locker_kosong' => $lokerkosong,
            'locker_terisi' => $lokerterisi,
            'locker_dipesan' => $lokerdipesan,
            'pendapatan' => $pendapatan,
        ]);
    }

    json_response(false, 'Action GET tidak valid. Gunakan pending, active, all, users, atau stats.', null, 404);
}

// ---------------- POST ----------------

if ($method !== 'POST') {
    json_response(false, 'Method tidak diizinkan.', null, 405);
}

$input = get_json_input();

// ---- approve ----
if ($action === 'approve') {
    $rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
    if ($rentalId === false || $rentalId <= 0) {
        json_response(false, 'id pengajuan tidak valid.', null, 422);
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

// ---- reject ----
if ($action === 'reject') {
    $rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
    if ($rentalId === false || $rentalId <= 0) {
        json_response(false, 'id pengajuan tidak valid.', null, 422);
    }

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

// ---- extend (perpanjang atas nama user) ----
if ($action === 'extend') {
    $rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
    $tambahDurasi = filter_var($input['tambah_durasi'] ?? null, FILTER_VALIDATE_INT);

    if ($rentalId === false || $rentalId <= 0) {
        json_response(false, 'id sewa tidak valid.', null, 422);
    }
    if ($tambahDurasi === false || $tambahDurasi < 1 || $tambahDurasi > 365) {
        json_response(false, 'tambah_durasi harus 1 sampai 365.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            "SELECT r.id, r.locker_id, r.paket, r.jumlah_durasi, r.tanggal_mulai,
                    r.tanggal_selesai, r.status,
                    l.tarif_harian, l.tarif_mingguan
               FROM rentals r
               INNER JOIN lockers l ON l.id = r.locker_id
              WHERE r.id = ?
              FOR UPDATE"
        );
        $stmt->execute([$rentalId]);
        $rental = $stmt->fetch();

        if (!$rental) {
            $pdo->rollBack();
            json_response(false, 'Data sewa tidak ditemukan.', null, 404);
        }
        if ($rental['status'] !== 'aktif') {
            $pdo->rollBack();
            json_response(false, 'Hanya sewa aktif yang dapat diperpanjang.', null, 409);
        }

        $newJumlah = (int) $rental['jumlah_durasi'] + $tambahDurasi;
        $daysAdded = $rental['paket'] === 'mingguan' ? ($tambahDurasi * 7) : $tambahDurasi;
        $newSelesai = (new DateTimeImmutable($rental['tanggal_selesai']))
            ->modify("+{$daysAdded} days")
            ->format('Y-m-d');

        $tarif = $rental['paket'] === 'mingguan'
            ? (int) $rental['tarif_mingguan']
            : (int) $rental['tarif_harian'];
        $newTotal = $tarif * $newJumlah;

        $pdo->prepare(
            'UPDATE rentals SET jumlah_durasi = ?, tanggal_selesai = ?, total_biaya = ? WHERE id = ?'
        )->execute([$newJumlah, $newSelesai, $newTotal, $rentalId]);

        $pdo->commit();

        json_response(true, 'Sewa diperpanjang atas nama user.', [
            'id' => $rentalId,
            'locker_id' => (int) $rental['locker_id'],
            'jumlah_durasi' => $newJumlah,
            'tanggal_selesai' => $newSelesai,
            'total_biaya' => $newTotal,
            'status' => 'aktif',
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal memperpanjang sewa.', null, 500);
    }
}

// ---- return (kembalikan / kosongkan manual) ----
if ($action === 'return') {
    $rentalId = filter_var($input['id'] ?? null, FILTER_VALIDATE_INT);
    if ($rentalId === false || $rentalId <= 0) {
        json_response(false, 'id sewa tidak valid.', null, 422);
    }

    $alasan = trim((string) ($input['alasan'] ?? ''));
    if (mb_strlen($alasan) > 255) {
        json_response(false, 'Catatan maksimal 255 karakter.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT id, locker_id, status FROM rentals WHERE id = ? FOR UPDATE');
        $stmt->execute([$rentalId]);
        $rental = $stmt->fetch();

        if (!$rental) {
            $pdo->rollBack();
            json_response(false, 'Data sewa tidak ditemukan.', null, 404);
        }
        if ($rental['status'] === 'selesai') {
            $pdo->rollBack();
            json_response(false, 'Sewa ini sudah dikembalikan.', null, 409);
        }
        if (!in_array($rental['status'], ['aktif', 'menunggu'], true)) {
            $pdo->rollBack();
            json_response(false, 'Hanya sewa aktif atau pengajuan menunggu yang bisa dikosongkan.', null, 409);
        }

        $lockerId = (int) $rental['locker_id'];
        $wasMenunggu = $rental['status'] === 'menunggu';

        if ($wasMenunggu) {
            $pdo->prepare(
                "UPDATE rentals
                    SET status = 'ditolak',
                        alasan_penolakan = ?,
                        approved_by = ?,
                        approved_at = NOW()
                  WHERE id = ?"
            )->execute([
                $alasan !== '' ? $alasan : 'Pengajuan dibatalkan oleh admin.',
                $adminId,
                $rentalId,
            ]);
        } else {
            $pdo->prepare(
                "UPDATE rentals
                    SET status = 'selesai',
                        tanggal_dikembalikan = NOW(),
                        approved_by = COALESCE(approved_by, ?),
                        approved_at = COALESCE(approved_at, NOW())
                  WHERE id = ?"
            )->execute([$adminId, $rentalId]);
        }

        $pdo->prepare("UPDATE lockers SET status = 'kosong' WHERE id = ?")->execute([$lockerId]);

        $pdo->commit();

        json_response(
            true,
            $wasMenunggu
                ? 'Pengajuan dibatalkan admin. Loker kembali kosong.'
                : 'Loker dikembalikan manual oleh admin. Loker kembali kosong.',
            [
                'id' => $rentalId,
                'locker_id' => $lockerId,
                'status' => $wasMenunggu ? 'ditolak' : 'selesai',
            ]
        );
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(false, 'Gagal mengembalikan loker.', null, 500);
    }
}

// ---- create_rental (sewa manual oleh admin) ----
if ($action === 'create_rental') {
    $targetUserId = filter_var($input['user_id'] ?? null, FILTER_VALIDATE_INT);
    $lockerId = filter_var($input['locker_id'] ?? null, FILTER_VALIDATE_INT);
    $paket = strtolower(trim((string) ($input['paket'] ?? '')));
    $jumlahDurasi = filter_var($input['jumlah_durasi'] ?? null, FILTER_VALIDATE_INT);
    $tanggalMulai = trim((string) ($input['tanggal_mulai'] ?? ''));

    if ($targetUserId === false || $targetUserId <= 0) {
        json_response(false, 'Pilih user penyewa.', null, 422);
    }
    if ($lockerId === false || $lockerId <= 0) {
        json_response(false, 'Pilih loker yang akan disewakan.', null, 422);
    }
    if (!in_array($paket, ['harian', 'mingguan'], true)) {
        json_response(false, 'paket harus harian atau mingguan.', null, 422);
    }
    if ($jumlahDurasi === false || $jumlahDurasi < 1 || $jumlahDurasi > 365) {
        json_response(false, 'jumlah_durasi harus 1 sampai 365.', null, 422);
    }
    if (!is_valid_date($tanggalMulai)) {
        json_response(false, 'Format tanggal_mulai harus YYYY-MM-DD.', null, 422);
    }

    try {
        $pdo->beginTransaction();

        $userStmt = $pdo->prepare("SELECT id, nama FROM users WHERE id = ? AND role = 'user' LIMIT 1");
        $userStmt->execute([$targetUserId]);
        $targetUser = $userStmt->fetch();
        if (!$targetUser) {
            $pdo->rollBack();
            json_response(false, 'User penyewa tidak ditemukan.', null, 404);
        }

        $lockStmt = $pdo->prepare(
            'SELECT id, nomor_loker, tarif_harian, tarif_mingguan, status FROM lockers WHERE id = ? FOR UPDATE'
        );
        $lockStmt->execute([$lockerId]);
        $locker = $lockStmt->fetch();

        if (!$locker) {
            $pdo->rollBack();
            json_response(false, 'Loker tidak ditemukan.', null, 404);
        }
        if ($locker['status'] !== 'kosong') {
            $pdo->rollBack();
            json_response(false, 'Loker tidak kosong. Pilih loker lain.', null, 409);
        }

        $days = $paket === 'mingguan' ? ($jumlahDurasi * 7) : $jumlahDurasi;
        $tanggalSelesai = (new DateTimeImmutable($tanggalMulai))->modify("+{$days} days")->format('Y-m-d');

        $tarif = $paket === 'mingguan'
            ? (int) $locker['tarif_mingguan']
            : (int) $locker['tarif_harian'];
        $totalBiaya = $tarif * $jumlahDurasi;

        // Sewa manual langsung aktif (tidak lewat antrian approval).
        $pdo->prepare(
            "INSERT INTO rentals
                (user_id, locker_id, paket, jumlah_durasi, tanggal_mulai, tanggal_selesai,
                 total_biaya, status, approved_by, approved_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'aktif', ?, NOW())"
        )->execute([
            $targetUserId,
            $lockerId,
            $paket,
            $jumlahDurasi,
            $tanggalMulai,
            $tanggalSelesai,
            $totalBiaya,
            $adminId,
        ]);

        $rentalId = (int) $pdo->lastInsertId();

        $pdo->prepare("UPDATE lockers SET status = 'terisi' WHERE id = ?")->execute([$lockerId]);

        $pdo->commit();

        json_response(true, 'Sewa manual dibuat. Loker langsung aktif untuk user tersebut.', [
            'id' => $rentalId,
            'user_id' => $targetUserId,
            'nama_user' => $targetUser['nama'],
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
        json_response(false, 'Gagal membuat sewa manual.', null, 500);
    }
}

json_response(
    false,
    'Action POST tidak valid. Gunakan approve, reject, extend, return, atau create_rental.',
    null,
    404
);

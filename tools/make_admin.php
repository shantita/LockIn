<?php
/**
 * make_admin.php — membuat / mempromosikan akun admin.
 *
 * Hash password HARUS dibuat oleh PHP (password_hash), jadi akun admin tidak
 * bisa di-seed lewat file .sql biasa.
 *
 * Jalankan dari terminal di root proyek:
 *
 *   php tools/make_admin.php
 *
 * Atau tentukan kredensial sendiri:
 *
 *   php tools/make_admin.php "Administrator LockIn" admin@lockin.ac.id ADMIN001 admin123
 *
 * Urutan argumen: nama, email, nim_nis, password
 */

declare(strict_types=1);

require_once __DIR__ . '/../api/config.php';

$nama     = $argv[1] ?? 'Administrator LockIn';
$email    = strtolower($argv[2] ?? 'admin@lockin.ac.id');
$nimNis   = $argv[3] ?? 'ADMIN001';
$password = $argv[4] ?? 'admin123';

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Email tidak valid: {$email}\n");
    exit(1);
}
if (strlen($password) < 6) {
    fwrite(STDERR, "Password minimal 6 karakter.\n");
    exit(1);
}

$check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$check->execute([$email]);
$existing = $check->fetch();

$hash = password_hash($password, PASSWORD_DEFAULT);
if ($hash === false) {
    fwrite(STDERR, "Gagal membuat hash password.\n");
    exit(1);
}

if ($existing) {
    $stmt = $pdo->prepare('UPDATE users SET nama = ?, nim_nis = ?, password = ?, role = ? WHERE id = ?');
    $stmt->execute([$nama, $nimNis, $hash, 'admin', (int) $existing['id']]);
    echo "Akun admin diperbarui: {$email} (id {$existing['id']})\n";
} else {
    $stmt = $pdo->prepare('INSERT INTO users (nama, email, nim_nis, password, role) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([$nama, $email, $nimNis, $hash, 'admin']);
    echo "Akun admin dibuat: {$email} (id " . $pdo->lastInsertId() . ")\n";
}

echo "Login di: http://LockIn.com/admin.html\n";
echo "Password  : {$password}\n";

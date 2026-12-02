<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$action = strtolower(query_param('action', '') ?? '');

if ($method === 'GET' && $action === 'me') {
    if (empty($_SESSION['user_id'])) {
        json_response(true, 'Belum login.', null);
    }

    $stmt = $pdo->prepare('SELECT id, nama, email, nim_nis, role, created_at FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([(int) $_SESSION['user_id']]);
    $user = $stmt->fetch();

    if (!$user) {
        $_SESSION = [];
        session_destroy();
        json_response(true, 'Sesi tidak valid.', null);
    }

    json_response(true, 'Data user login.', $user);
}

if ($method !== 'POST') {
    json_response(false, 'Endpoint tidak ditemukan.', null, 404);
}

$input = get_json_input();

if ($action === 'register') {
    $nama = trim((string) ($input['nama'] ?? ''));
    $email = strtolower(trim((string) ($input['email'] ?? '')));
    $nimNis = trim((string) ($input['nim_nis'] ?? ''));
    $password = (string) ($input['password'] ?? '');

    if ($nama === '' || $email === '' || $nimNis === '' || $password === '') {
        json_response(false, 'Nama, email, NIM/NIS, dan password wajib diisi.', null, 422);
    }
    if (mb_strlen($nama) > 100 || mb_strlen($nimNis) > 100) {
        json_response(false, 'Nama atau NIM/NIS terlalu panjang.', null, 422);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 255) {
        json_response(false, 'Format email tidak valid.', null, 422);
    }
    if (strlen($password) < 6) {
        json_response(false, 'Password minimal 6 karakter.', null, 422);
    }

    try {
        $check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $check->execute([$email]);
        if ($check->fetch()) {
            json_response(false, 'Email sudah terdaftar.', null, 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        if ($hash === false) {
            throw new RuntimeException('Gagal mengenkripsi password.');
        }

        $stmt = $pdo->prepare('INSERT INTO users (nama, email, nim_nis, password) VALUES (?, ?, ?, ?)');
        $stmt->execute([$nama, $email, $nimNis, $hash]);
        $id = (int) $pdo->lastInsertId();

        session_regenerate_id(true);
        $_SESSION['user_id'] = $id;

        json_response(true, 'Registrasi berhasil.', [
            'id' => $id,
            'nama' => $nama,
            'email' => $email,
            'nim_nis' => $nimNis,
        ], 201);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            json_response(false, 'Email sudah terdaftar.', null, 409);
        }
        json_response(false, 'Registrasi gagal.', null, 500);
    }
}

if ($action === 'login') {
    $email = strtolower(trim((string) ($input['email'] ?? '')));
    $password = (string) ($input['password'] ?? '');

    if ($email === '' || $password === '') {
        json_response(false, 'Email dan password wajib diisi.', null, 422);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(false, 'Format email tidak valid.', null, 422);
    }

    $stmt = $pdo->prepare('SELECT id, nama, email, nim_nis, role, password, created_at FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password'])) {
        json_response(false, 'Email atau password salah.', null, 401);
    }

    if (password_needs_rehash($user['password'], PASSWORD_DEFAULT)) {
        $rehash = $pdo->prepare('UPDATE users SET password = ? WHERE id = ?');
        $rehash->execute([password_hash($password, PASSWORD_DEFAULT), (int) $user['id']]);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    unset($user['password']);

    json_response(true, 'Login berhasil.', $user);
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?: '/',
            'domain' => $params['domain'] ?: '',
            'secure' => (bool) $params['secure'],
            'httponly' => (bool) $params['httponly'],
            'samesite' => $params['samesite'] ?? 'Lax',
        ]);
    }
    session_destroy();
    json_response(true, 'Logout berhasil.', null);
}

json_response(false, 'Action tidak valid.', null, 404);

<?php
/**
 * config.php — konfigurasi global, koneksi PDO, dan helper JSON.
 * Native PHP, tanpa framework.
 */

declare(strict_types=1);

// ---------- Session ----------
if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => false, // set true bila sudah HTTPS
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

// ---------- Error handling: jangan bocorkan detail ke client ----------
ini_set('display_errors', '0');
error_reporting(E_ALL);

// ---------- CORS (dev lokal) ----------
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ---------- Database ----------
const DB_HOST    = '127.0.0.1';
const DB_NAME    = 'lockin_db';
const DB_USER    = 'root';
const DB_PASS    = '';
const DB_CHARSET = 'utf8mb4';

$pdo = null;

try {
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_STRINGIFY_FETCHES  => false,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Koneksi database gagal. Pastikan MySQL berjalan.',
        'data'    => null,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// ---------- Helpers ----------

/**
 * Kirim respons JSON standar lalu hentikan eksekusi.
 */
function json_response(bool $success, string $message, mixed $data = null, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data'    => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Baca body request sebagai array asosiatif.
 * Mendukung application/json maupun form-urlencoded.
 */
function get_json_input(): array
{
    $raw = file_get_contents('php://input');

    if ($raw === false || trim($raw) === '') {
        return is_array($_POST) ? $_POST : [];
    }

    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        return $decoded;
    }

    // Fallback: form-urlencoded / multipart
    if (!empty($_POST)) {
        return $_POST;
    }

    return [];
}

/**
 * Pastikan user sudah login. Jika belum -> 401 JSON.
 */
function require_auth(): int
{
    if (empty($_SESSION['user_id'])) {
        json_response(false, 'Unauthorized. Silakan login terlebih dahulu.', null, 401);
    }

    return (int) $_SESSION['user_id'];
}

/**
 * Batasi method HTTP yang diizinkan.
 */
function require_method(array $allowed): string
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

    if (!in_array($method, $allowed, true)) {
        header('Allow: ' . implode(', ', $allowed));
        json_response(false, 'Method tidak diizinkan. Gunakan: ' . implode(', ', $allowed), null, 405);
    }

    return $method;
}

/**
 * Ambil parameter GET (opsional) yang sudah di-trim.
 */
function query_param(string $key, ?string $default = null): ?string
{
    if (!isset($_GET[$key])) {
        return $default;
    }

    $value = trim((string) $_GET[$key]);
    return $value === '' ? $default : $value;
}

/**
 * Validasi format tanggal YYYY-MM-DD.
 */
function is_valid_date(string $date): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        return false;
    }

    [$y, $m, $d] = array_map('intval', explode('-', $date));

    return checkdate($m, $d, $y);
}

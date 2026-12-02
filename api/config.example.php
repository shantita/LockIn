<?php
/**
 * config.example.php — TEMPLATE override konfigurasi untuk hosting.
 *
 * Cara pakai:
 *   1. Salin file ini menjadi api/config.local.php
 *        cp api/config.example.php api/config.local.php
 *   2. Isi nilai DB_* sesuai server hosting Anda.
 *   3. api/config.local.php sudah masuk .gitignore, jadi aman dari commit.
 *
 * Bila file ini tidak ada, api/config.php memakai default lokal XAMPP
 * (127.0.0.1 / lockin_db / root / password kosong).
 */

declare(strict_types=1);

define('DB_HOST', 'sqlXXX.infinityfree.com');   // MySQL Hostname dari panel hosting
define('DB_NAME', 'if0_XXXXXXXX_db_lockin');    // Database Name
define('DB_USER', 'if0_XXXXXXXX');              // MySQL Username
define('DB_PASS', 'PASSWORD_DATABASE_DI_SINI'); // MySQL Password
define('DB_CHARSET', 'utf8mb4');

// Set true bila situs sudah memakai HTTPS (wajib di hosting).
define('SESSION_SECURE', true);

@echo off
REM ============================================================
REM  LockIn - nyalakan MySQL (MariaDB) + Apache
REM  Setelah jalan, buka browser: http://LockIn.com
REM ============================================================

echo [1/2] Menyalakan MySQL (MariaDB)...
start "MariaDB LockIn" /MIN "C:\xampp\mysql\bin\mysqld.exe" --defaults-file="C:\xampp\mysql\bin\my.ini" --console

echo [2/2] Menyalakan Apache...
start "Apache LockIn" /MIN "C:\xampp\apache\bin\httpd.exe" -D FOREGROUND

echo.
echo Menunggu service siap (5 detik)...
timeout /t 5 /nobreak >nul

echo.
echo === Status port ===
netstat -an | findstr /R /C:":3306 .*LISTENING" /C:":80 .*LISTENING"

echo.
echo Selesai. Buka browser ke: http://LockIn.com
echo Tutup jendela "MariaDB LockIn" dan "Apache LockIn" untuk mematikan server.
pause

<?php
// Local defaults keep XAMPP working. On InfinityFree, upload a private
// config.local.php containing the database values from the hosting panel.
$db_config = [];
$local_config_file = __DIR__ . '/config.local.php';
if (is_file($local_config_file) && is_readable($local_config_file)) {
    $loaded_config = require $local_config_file;
    if (is_array($loaded_config)) $db_config = $loaded_config;
}

date_default_timezone_set('Asia/Manila');

$servername = (string) ($db_config['db_host'] ?? (getenv('DB_HOST') ?: 'localhost'));
$username   = (string) ($db_config['db_user'] ?? (getenv('DB_USER') ?: 'root'));
$password   = (string) ($db_config['db_pass'] ?? (getenv('DB_PASS') ?: ''));
$dbname     = (string) ($db_config['db_name'] ?? (getenv('DB_NAME') ?: 'school_attendance'));
$port       = (int) ($db_config['db_port'] ?? (getenv('DB_PORT') ?: 3306));
$debug      = (bool) ($db_config['debug'] ?? in_array($servername, ['localhost', '127.0.0.1', '::1'], true));

error_reporting(E_ALL);
ini_set('display_errors', $debug ? '1' : '0');
ini_set('display_startup_errors', $debug ? '1' : '0');

mysqli_report(MYSQLI_REPORT_OFF);
$conn = @new mysqli($servername, $username, $password, $dbname, $port);
if ($conn->connect_errno) {
    error_log('Database connection failed (' . $conn->connect_errno . '): ' . $conn->connect_error);
    http_response_code(500);
    exit($debug
        ? 'Database connection failed: ' . htmlspecialchars($conn->connect_error, ENT_QUOTES, 'UTF-8')
        : 'Database connection unavailable. Please check the server database configuration.');
}

$conn->set_charset('utf8mb4');

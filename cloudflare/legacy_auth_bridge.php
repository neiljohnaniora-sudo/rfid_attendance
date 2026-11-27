<?php
// Upload this small helper to the existing PHP host as /cloudflare_auth_bridge.php.
// It lets a Cloudflare Worker verify the current PHP password hashes without
// running bcrypt inside Workers Free's tight CPU limit. It never reads or
// returns student data, account hashes, or plaintext passwords.

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'method_not_allowed']);
    exit;
}

$config_path = __DIR__ . '/config.local.php';
if (!is_readable($config_path)) {
    http_response_code(503);
    echo json_encode(['error' => 'auth_bridge_unconfigured']);
    exit;
}
$config = require $config_path;
$secret = is_array($config) ? (string) ($config['legacy_auth_secret'] ?? '') : '';
if (strlen($secret) < 32) {
    http_response_code(503);
    echo json_encode(['error' => 'auth_bridge_unconfigured']);
    exit;
}

$timestamp = (string) ($_SERVER['HTTP_X_AUTH_TIMESTAMP'] ?? '');
$signature = strtolower((string) ($_SERVER['HTTP_X_AUTH_SIGNATURE'] ?? ''));
$raw_body = file_get_contents('php://input');
if (!ctype_digit($timestamp) || abs(time() - (int) $timestamp) > 120 || strlen($raw_body) > 8192) {
    http_response_code(401);
    echo json_encode(['error' => 'invalid_request']);
    exit;
}
$expected = hash_hmac('sha256', $timestamp . "\n" . $raw_body, $secret);
if ($signature === '' || !hash_equals($expected, $signature)) {
    http_response_code(401);
    echo json_encode(['error' => 'invalid_signature']);
    exit;
}

$input = json_decode($raw_body, true);
if (!is_array($input)) {
    http_response_code(400);
    echo json_encode(['error' => 'invalid_body']);
    exit;
}
$action = (string) ($input['action'] ?? '');
$password = (string) ($input['password'] ?? '');
if ($password === '' || strlen($password) > 1024) {
    http_response_code(400);
    echo json_encode(['error' => 'invalid_password']);
    exit;
}

if ($action === 'hash') {
    $hash = password_hash($password, PASSWORD_DEFAULT);
    if (!is_string($hash) || $hash === '') {
        http_response_code(500);
        echo json_encode(['error' => 'hash_failed']);
        exit;
    }
    echo json_encode(['ok' => true, 'hash' => $hash]);
    exit;
}

if ($action === 'verify') {
    $hash = (string) ($input['hash'] ?? '');
    if ($hash === '' || !password_verify($password, $hash)) {
        http_response_code(401);
        echo json_encode(['ok' => false]);
        exit;
    }
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'unsupported_action']);

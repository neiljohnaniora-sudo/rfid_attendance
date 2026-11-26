<?php
/**
 * Server-pull configuration endpoint for the ESP32 reader.
 *
 * The firmware calls this URL every config_poll_sec seconds:
 *   GET /esp32_config.php?key=<device_key>
 *
 * Security:
 *   - device_key compared with hash_equals (timing-safe)
 *   - device_key is never echoed back in the response
 *   - esp32_config.json itself is blocked by .htaccess
 *   - No session required (the ESP32 has no browser session)
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');

$key = isset($_GET['key']) ? (string) $_GET['key'] : '';
if ($key === '') {
    http_response_code(400);
    echo json_encode(['error' => 'missing_key']);
    exit;
}

$config_file = __DIR__ . '/esp32_config.json';
if (!is_readable($config_file)) {
    http_response_code(503);
    echo json_encode(['error' => 'config_unavailable']);
    exit;
}

$cfg = json_decode((string) file_get_contents($config_file), true);
if (!is_array($cfg)) {
    http_response_code(500);
    echo json_encode(['error' => 'config_corrupt']);
    exit;
}

$stored_key = isset($cfg['device_key']) ? (string) $cfg['device_key'] : '';
if ($stored_key === '' || $stored_key === 'REPLACE_WITH_32_CHAR_RANDOM_HEX' || !hash_equals($stored_key, $key)) {
    http_response_code(403);
    echo json_encode(['error' => 'invalid_key']);
    exit;
}

// Never expose the device key to the device itself
unset($cfg['device_key']);

// Provide the RFID endpoint as a convenience so the firmware
// only needs the base server_url for everything else.
$cfg['rfid_endpoint'] = rtrim((string) ($cfg['server_url'] ?? ''), '/') . '/rfid_endpoint.php';
$cfg['config_endpoint'] = 'esp32_config.php';
$cfg['server_time'] = time();

echo json_encode($cfg);

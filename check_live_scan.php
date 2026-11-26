<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

if (!isset($_SESSION['admin_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'authentication_required']);
    exit();
}

$ping_age = null;
$ping_file = __DIR__ . '/esp32_ping.txt';
if (is_readable($ping_file)) {
    $last_ping = (int) file_get_contents($ping_file);
    if ($last_ping > 0) $ping_age = max(0, time() - $last_ping);
}

$ping_interval = 10;
$config_file = __DIR__ . '/esp32_config.json';
if (is_readable($config_file)) {
    $config = json_decode((string) file_get_contents($config_file), true);
    if (is_array($config) && isset($config['ping_interval_sec'])) {
        $ping_interval = max(5, min(300, (int) $config['ping_interval_sec']));
    }
}
$online_threshold = max(15, ($ping_interval * 2) + 5);
$response = [
    'timestamp' => 0,
    'is_online' => $ping_age !== null && $ping_age <= $online_threshold,
];

$scan_file = __DIR__ . '/latest_scan.json';
if (is_readable($scan_file)) {
    $scan = json_decode((string) file_get_contents($scan_file), true);
    if (is_array($scan) && !empty($scan['timestamp'])) {
        $can_view_scan = true;
        $role = $_SESSION['admin_role'] ?? '';

        // Teachers only receive live scan details for students in their assigned grade.
        if ($role === 'Teacher') {
            $assigned_grade = (string) ($_SESSION['assigned_grade'] ?? '');
            $rfid = (string) ($scan['rfid'] ?? '');
            $can_view_scan = false;

            // Unregistered cards carry no student identity yet; retain the
            // existing teacher "Tap to Register" workflow for their classes.
            if (($scan['action'] ?? '') === 'REGISTER' && $rfid !== '') {
                $can_view_scan = true;
            } elseif ($assigned_grade !== '' && $rfid !== '') {
                require_once __DIR__ . '/connection.php';
                $stmt = $conn->prepare('SELECT grade FROM students WHERE rfid = ? AND status = ? LIMIT 1');
                if ($stmt) {
                    $active_status = 'Active';
                    $stmt->bind_param('ss', $rfid, $active_status);
                    if ($stmt->execute()) {
                        $student_result = $stmt->get_result();
                        $student = $student_result ? $student_result->fetch_assoc() : null;
                        $can_view_scan = $student && hash_equals($assigned_grade, (string) $student['grade']);
                    }
                    $stmt->close();
                }
            }
        }

        if ($can_view_scan) {
            $response = array_merge($response, $scan);
        }
    }
}

echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

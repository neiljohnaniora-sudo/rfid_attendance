<?php
session_start();
if (!isset($_SESSION['admin_id'])) {
    header('Location: index.php');
    exit();
}

require 'connection.php';
require_once 'csrf.php';

$admin_role = $_SESSION['admin_role'] ?? '';
if ($admin_role !== 'Admin') {
    header('Location: dashboard.php');
    exit();
}

$config_file = __DIR__ . '/esp32_config.json';
$example_file = __DIR__ . '/esp32_config.example.json';
$time_settings_file = __DIR__ . '/time_settings.json';
$time_settings = ['timein_start' => '07:00', 'late_time' => '08:00', 'timeout_start' => '15:00'];
if (is_readable($time_settings_file)) {
    $saved_times = json_decode((string) file_get_contents($time_settings_file), true);
    if (is_array($saved_times)) $time_settings = array_replace($time_settings, $saved_times);
}

function device_config_defaults(): array
{
    return [
        'device_key' => 'REPLACE_WITH_32_CHAR_RANDOM_HEX',
        'wifi_ssid' => '',
        'wifi_password' => '',
        'server_url' => 'http://192.168.1.10/capstoneniel',
        'device_name' => 'Main Gate Reader',
        'location' => 'Main Entrance',
        'ping_interval_sec' => 10,
        'config_poll_sec' => 300,
        'scan_debounce_ms' => 1500,
        'enabled' => true,
        'display' => [
            'enabled' => true,
            'type' => 'lcd_i2c_16x2',
            'i2c_address' => '0x27',
            'brightness' => 255,
            'rotation' => 0,
            'result_timeout_sec' => 4,
            'idle_line_1' => 'Smart Attendance',
            'idle_line_2' => 'Tap your ID card',
            'success_line_1' => '{name}',
            'success_line_2' => 'Attendance saved',
            'unknown_line_1' => 'Card not found',
            'unknown_line_2' => 'Ask office staff',
            'error_line_1' => 'Please try again',
            'error_line_2' => 'Check the reader',
        ],
    ];
}

function load_device_config(string $config_file, string $example_file): array
{
    $cfg = null;
    foreach ([$config_file, $example_file] as $candidate) {
        if (!is_readable($candidate)) {
            continue;
        }
        $decoded = json_decode((string) file_get_contents($candidate), true);
        if (is_array($decoded)) {
            $cfg = $decoded;
            break;
        }
    }

    $cfg = array_replace_recursive(device_config_defaults(), is_array($cfg) ? $cfg : []);
    if (!isset($cfg['display']) || !is_array($cfg['display'])) {
        $cfg['display'] = device_config_defaults()['display'];
    }
    return $cfg;
}

function save_device_config(string $config_file, array $cfg): bool
{
    $json = json_encode($cfg, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    return $json !== false && file_put_contents($config_file, $json, LOCK_EX) !== false;
}

function device_text_length(string $value): int
{
    $length = preg_match_all('/./us', $value, $matches);
    return $length === false ? strlen($value) : $length;
}

function h($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

// Save every setting sent to the reader as one authenticated config document.
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['save_config'])) {
    csrf_verify();
    $cfg = load_device_config($config_file, $example_file);

    $wifi_ssid = trim((string) ($_POST['wifi_ssid'] ?? ''));
    $wifi_password = (string) ($_POST['wifi_password'] ?? '');
    $server_url = rtrim(trim((string) ($_POST['server_url'] ?? '')), '/');
    $device_name = trim((string) ($_POST['device_name'] ?? ''));
    $location = trim((string) ($_POST['location'] ?? ''));
    $ping_interval = filter_var($_POST['ping_interval_sec'] ?? null, FILTER_VALIDATE_INT);
    $config_poll = filter_var($_POST['config_poll_sec'] ?? null, FILTER_VALIDATE_INT);
    $scan_debounce = filter_var($_POST['scan_debounce_ms'] ?? null, FILTER_VALIDATE_INT);
    $display_type = (string) ($_POST['display_type'] ?? '');
    $i2c_address = strtoupper(trim((string) ($_POST['display_i2c_address'] ?? '')));
    $brightness = filter_var($_POST['display_brightness'] ?? null, FILTER_VALIDATE_INT);
    $rotation = filter_var($_POST['display_rotation'] ?? null, FILTER_VALIDATE_INT);
    $result_timeout = filter_var($_POST['display_result_timeout_sec'] ?? null, FILTER_VALIDATE_INT);
    $timein_start = trim((string) ($_POST['timein_start'] ?? ''));
    $late_time = trim((string) ($_POST['late_time'] ?? ''));
    $timeout_start = trim((string) ($_POST['timeout_start'] ?? ''));
    $display_messages = [];
    $errors = [];

    foreach ([
        'display_idle_line_1' => 'idle_line_1',
        'display_idle_line_2' => 'idle_line_2',
        'display_success_line_1' => 'success_line_1',
        'display_success_line_2' => 'success_line_2',
        'display_unknown_line_1' => 'unknown_line_1',
        'display_unknown_line_2' => 'unknown_line_2',
        'display_error_line_1' => 'error_line_1',
        'display_error_line_2' => 'error_line_2',
    ] as $field => $key) {
        $value = trim((string) ($_POST[$field] ?? ''));
        if (device_text_length($value) > 32) {
            $errors[] = 'Each display line must be 32 characters or fewer.';
        }
        $display_messages[$key] = $value;
    }

    if (strlen($wifi_ssid) > 32) $errors[] = 'Wi-Fi SSID must be 32 characters or fewer.';
    if (strlen($wifi_password) > 64) $errors[] = 'Wi-Fi password must be 64 characters or fewer.';
    if ($server_url === '' || filter_var($server_url, FILTER_VALIDATE_URL) === false || !preg_match('#^https?://#i', $server_url)) {
        $errors[] = 'Server URL must be a valid http(s) address.';
    }
    if ($device_name === '' || device_text_length($device_name) > 64) $errors[] = 'Enter a device name of 1 to 64 characters.';
    if (device_text_length($location) > 128) $errors[] = 'Location must be 128 characters or fewer.';
    if ($ping_interval === false || $ping_interval < 5 || $ping_interval > 300) $errors[] = 'Ping interval must be between 5 and 300 seconds.';
    if ($config_poll === false || $config_poll < 60 || $config_poll > 86400) $errors[] = 'Config poll interval must be between 60 and 86400 seconds.';
    if ($scan_debounce === false || $scan_debounce < 250 || $scan_debounce > 10000) $errors[] = 'Scan debounce must be between 250 and 10000 milliseconds.';
    if (!in_array($display_type, ['lcd_i2c_16x2', 'lcd_i2c_20x4', 'oled_ssd1306_128x64'], true)) $errors[] = 'Choose a supported display profile.';
    if (!preg_match('/^0x[0-9A-F]{2}$/', $i2c_address) || hexdec(substr($i2c_address, 2)) < 8 || hexdec(substr($i2c_address, 2)) > 119) {
        $errors[] = 'Enter a valid I2C address from 0x08 to 0x77.';
    }
    if ($brightness === false || $brightness < 0 || $brightness > 255) $errors[] = 'Display brightness must be from 0 to 255.';
    if ($rotation === false || !in_array($rotation, [0, 90, 180, 270], true)) $errors[] = 'Choose a display rotation of 0, 90, 180, or 270 degrees.';
    if ($result_timeout === false || $result_timeout < 1 || $result_timeout > 30) $errors[] = 'Result display time must be between 1 and 30 seconds.';
    foreach (['Time In start' => $timein_start, 'Late cutoff' => $late_time, 'Time Out start' => $timeout_start] as $label => $value) {
        if (!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/', $value)) $errors[] = $label . ' must be a valid 24-hour time.';
    }

    if ($errors) {
        $_SESSION['status_alert'] = implode(' ', array_unique($errors));
        $_SESSION['status_alert_type'] = 'error';
    } else {
        if (empty($cfg['device_key']) || $cfg['device_key'] === 'REPLACE_WITH_32_CHAR_RANDOM_HEX') {
            $cfg['device_key'] = bin2hex(random_bytes(16));
        }
        $cfg['wifi_ssid'] = $wifi_ssid;
        if ($wifi_password !== '') $cfg['wifi_password'] = $wifi_password;
        elseif (!isset($cfg['wifi_password'])) $cfg['wifi_password'] = '';
        $cfg['server_url'] = $server_url;
        $cfg['device_name'] = $device_name;
        $cfg['location'] = $location;
        $cfg['ping_interval_sec'] = $ping_interval;
        $cfg['config_poll_sec'] = $config_poll;
        $cfg['scan_debounce_ms'] = $scan_debounce;
        $cfg['enabled'] = isset($_POST['enabled']);
        $cfg['display'] = array_replace($cfg['display'], [
            'enabled' => isset($_POST['display_enabled']),
            'type' => $display_type,
            'i2c_address' => $i2c_address,
            'brightness' => $brightness,
            'rotation' => $rotation,
            'result_timeout_sec' => $result_timeout,
        ], $display_messages);

        if (save_device_config($config_file, $cfg)) {
            $time_json = json_encode([
                'timein_start' => $timein_start,
                'late_time' => $late_time,
                'timeout_start' => $timeout_start,
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
            $time_saved = $time_json !== false && file_put_contents($time_settings_file, $time_json, LOCK_EX) !== false;
            $_SESSION['status_alert'] = $time_saved
                ? 'Device settings and attendance scan times saved. The ESP32 will receive its settings on the next config poll.'
                : 'Device settings saved, but attendance scan times could not be written. Check folder permissions.';
            $_SESSION['status_alert_type'] = $time_saved ? 'success' : 'error';
        } else {
            $_SESSION['status_alert'] = 'Could not write esp32_config.json. Check the folder permissions.';
            $_SESSION['status_alert_type'] = 'error';
        }
    }
    header('Location: device.php');
    exit();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['rotate_key'])) {
    csrf_verify();
    $cfg = load_device_config($config_file, $example_file);
    $cfg['device_key'] = bin2hex(random_bytes(16));
    if (save_device_config($config_file, $cfg)) {
        $_SESSION['status_alert'] = 'Device key rotated. Reflash the ESP32 with the new key to restore config access.';
        $_SESSION['status_alert_type'] = 'success';
    } else {
        $_SESSION['status_alert'] = 'Could not write esp32_config.json. Check the folder permissions.';
        $_SESSION['status_alert_type'] = 'error';
    }
    header('Location: device.php');
    exit();
}

$cfg = load_device_config($config_file, $example_file);
$config_exists = is_readable($config_file);
$key_is_default = empty($cfg['device_key']) || $cfg['device_key'] === 'REPLACE_WITH_32_CHAR_RANDOM_HEX';

$ping_age = null;
$ping_file = __DIR__ . '/esp32_ping.txt';
if (is_readable($ping_file)) {
    $ping_timestamp = (int) file_get_contents($ping_file);
    if ($ping_timestamp > 0) $ping_age = max(0, time() - $ping_timestamp);
}
$online_threshold = max(15, ((int) $cfg['ping_interval_sec'] * 2) + 5);
$is_online = $ping_age !== null && $ping_age <= $online_threshold;

$base_url = ((isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http')
    . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost')
    . str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/device.php')));
$endpoint_url = rtrim($base_url, '/') . '/esp32_config.php';

$alert_script = '';
if (isset($_SESSION['status_alert'])) {
    $message = $_SESSION['status_alert'];
    $type = $_SESSION['status_alert_type'] ?? 'success';
    unset($_SESSION['status_alert'], $_SESSION['status_alert_type']);
    $alert_script = 'document.addEventListener("DOMContentLoaded",function(){appToast('
        . json_encode($message) . ',{type:' . json_encode($type) . '});});';
}

$display = $cfg['display'];
$display_states = [
    'ready' => ['label' => 'Ready screen', 'line1' => 'idle_line_1', 'line2' => 'idle_line_2'],
    'success' => ['label' => 'Successful scan', 'line1' => 'success_line_1', 'line2' => 'success_line_2'],
    'unknown' => ['label' => 'Unregistered card', 'line1' => 'unknown_line_1', 'line2' => 'unknown_line_2'],
    'error' => ['label' => 'Scan attention', 'line1' => 'error_line_1', 'line2' => 'error_line_2'],
];
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <script>try{document.querySelector('meta[name="color-scheme"]').content=localStorage.getItem('color-scheme')??'light dark'}catch(e){}</script>
    <title>ESP32 Device Settings - Smart Attendance</title>
    <link rel="manifest" href="manifest.json">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <link rel="apple-touch-icon" href="icon-192.png">
    <style>
        .device-page { max-width: 1320px; margin: 0 auto; }
        .device-hero { display:flex; align-items:flex-end; justify-content:space-between; gap:24px; margin-bottom:26px; }
        .device-eyebrow { display:inline-flex; align-items:center; gap:8px; color:var(--accent); font-size:12px; font-weight:800; letter-spacing:.11em; text-transform:uppercase; margin-bottom:10px; }
        .device-hero h1 { color:var(--text-strong); font-size:clamp(28px,3vw,38px); line-height:1.1; letter-spacing:-.035em; margin:0 0 10px; }
        .device-hero p { color:var(--text-muted); line-height:1.6; max-width:720px; margin:0; }
        .hero-status { display:inline-flex; align-items:center; gap:10px; padding:12px 16px; border:1px solid var(--border); border-radius:999px; background:var(--surface); box-shadow:var(--shadow-sm); color:var(--text); font-size:13px; font-weight:700; white-space:nowrap; }
        .status-dot { width:9px; height:9px; border-radius:50%; background:#94a3b8; box-shadow:0 0 0 4px rgba(148,163,184,.14); }
        .hero-status.is-online .status-dot { background:#10b981; box-shadow:0 0 0 4px rgba(16,185,129,.15); }
        .hero-status.is-offline .status-dot { background:#f59e0b; box-shadow:0 0 0 4px rgba(245,158,11,.16); }
        .device-layout { display:grid; grid-template-columns:minmax(0,1.7fr) minmax(290px,.8fr); gap:22px; align-items:start; }
        .device-main, .device-aside { display:grid; gap:20px; min-width:0; }
        .device-aside { position:sticky; top:22px; }
        .device-card { background:var(--surface); border:1px solid var(--border); border-radius:20px; box-shadow:var(--shadow-sm); overflow:hidden; }
        .device-card__head { display:flex; align-items:flex-start; gap:13px; padding:22px 24px 17px; border-bottom:1px solid var(--border); }
        .device-card__icon { flex:0 0 42px; width:42px; height:42px; display:grid; place-items:center; border-radius:13px; background:var(--brand-soft); color:var(--accent); font-size:17px; }
        .device-card__head h2 { color:var(--text-strong); font-size:17px; margin:1px 0 5px; }
        .device-card__head p { color:var(--text-muted); font-size:13px; line-height:1.45; margin:0; }
        .device-card__body { padding:22px 24px 24px; }
        .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0 16px; }
        .form-group { margin-bottom:17px; min-width:0; }
        .form-group--full { grid-column:1/-1; }
        .form-group label, .display-line label { display:flex; justify-content:space-between; gap:8px; color:var(--text); font-size:13px; font-weight:700; margin:0 0 7px; }
        .form-group input, .form-group select, .display-line input { width:100%; min-height:46px; border:1px solid var(--border-strong); border-radius:11px; padding:11px 13px; outline:none; background:var(--bg); color:var(--text-strong); font:inherit; transition:border-color .16s ease,box-shadow .16s ease,background .16s ease; }
        .form-group input:focus, .form-group select:focus, .display-line input:focus { border-color:var(--focus); box-shadow:0 0 0 3px color-mix(in srgb,var(--focus) 17%,transparent); }
        .form-group small { display:block; margin-top:6px; color:var(--text-muted); font-size:12px; line-height:1.45; }
        .form-group code, .device-note code { color:var(--brand-text); }
        .form-group--password .password-input { display:flex; gap:8px; }
        .password-input input { min-width:0; flex:1; }
        .quiet-button, .copy-button { min-height:44px; padding:0 13px; border-radius:10px; border:1px solid var(--border); background:var(--surface-2); color:var(--text); font-weight:700; cursor:pointer; }
        .toggle-row { display:flex; align-items:center; gap:12px; padding:13px 15px; min-height:54px; background:var(--bg); border:1px solid var(--border); border-radius:12px; margin:0 0 17px; }
        .toggle-row input { width:19px; height:19px; margin:0; accent-color:var(--accent); }
        .toggle-row label { color:var(--text); font-size:13px; font-weight:700; cursor:pointer; }
        .toggle-row small { display:block; color:var(--text-muted); font-size:11px; font-weight:400; margin-top:3px; }
        .display-intro { display:grid; grid-template-columns:minmax(0,1fr) 220px; gap:18px; align-items:center; margin-bottom:18px; }
        .display-intro p { color:var(--text-muted); font-size:13px; line-height:1.55; margin:0; }
        .screen-preview { position:relative; padding:12px; border-radius:16px; border:1px solid #273449; background:linear-gradient(145deg,#101827,#172338); box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 8px 20px rgba(15,23,42,.18); }
        .screen-preview__label { color:#7f93af; text-transform:uppercase; letter-spacing:.1em; font:700 9px/1.2 'Segoe UI',sans-serif; margin:0 0 9px 3px; }
        .screen-preview__glass { min-height:79px; display:flex; flex-direction:column; justify-content:center; gap:7px; padding:12px 13px; border-radius:9px; background:#092017; border:1px solid rgba(110,231,183,.22); color:#a7f3d0; overflow:hidden; font:600 12px/1.2 'Courier New',monospace; text-shadow:0 0 8px rgba(52,211,153,.25); }
        .screen-preview__glass span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .screen-preview.is-disabled .screen-preview__glass { background:#182130; color:#8491a4; border-color:#334155; text-shadow:none; }
        .screen-profile-note { color:var(--text-muted); font-size:11px; line-height:1.4; margin-top:8px; }
        .screen-state-tabs { display:flex; flex-wrap:wrap; gap:8px; margin:18px 0 15px; }
        .screen-state-tabs button { border:1px solid var(--border); border-radius:999px; padding:8px 12px; background:var(--bg); color:var(--text-muted); font-size:12px; font-weight:700; cursor:pointer; }
        .screen-state-tabs button[aria-pressed="true"] { border-color:var(--accent); background:var(--brand-soft); color:var(--brand-text); }
        .display-message-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
        .display-message { border:1px solid var(--border); border-radius:14px; padding:15px; background:var(--bg); }
        .display-message h3 { color:var(--text-strong); font-size:13px; margin:0 0 4px; }
        .display-message p { color:var(--text-muted); font-size:11px; line-height:1.45; min-height:31px; margin:0 0 11px; }
        .display-line + .display-line { margin-top:10px; }
        .display-line label { color:var(--text-muted); font-size:11px; margin-bottom:5px; }
        .display-line input { min-height:40px; padding:9px 10px; font-size:13px; }
        .device-actions { display:flex; justify-content:flex-end; align-items:center; gap:12px; padding-top:18px; border-top:1px solid var(--border); margin-top:4px; }
        .device-actions__hint { margin-right:auto; color:var(--text-muted); font-size:12px; line-height:1.45; }
        .save-button { display:inline-flex; align-items:center; justify-content:center; gap:9px; min-height:48px; border:0; border-radius:12px; padding:0 20px; background:linear-gradient(135deg,#2563eb,#1d4ed8); color:#fff; font-size:14px; font-weight:800; box-shadow:0 7px 15px rgba(37,99,235,.22); cursor:pointer; }
        .save-button:hover { filter:brightness(1.08); transform:translateY(-1px); }
        .device-note { padding:13px 15px; border:1px solid color-mix(in srgb,var(--accent) 25%,var(--border)); border-radius:13px; background:var(--brand-soft); color:var(--brand-text); font-size:12px; line-height:1.55; }
        .device-note strong { color:var(--text-strong); }
        .status-details { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:0 0 18px; }
        .status-detail { border:1px solid var(--border); border-radius:12px; padding:12px; background:var(--bg); }
        .status-detail span { display:block; color:var(--text-muted); font-size:10px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; margin-bottom:5px; }
        .status-detail strong { display:block; color:var(--text-strong); font-size:13px; overflow-wrap:anywhere; }
        .endpoint-box { padding:12px 13px; border:1px dashed var(--border-strong); border-radius:11px; background:var(--bg); color:var(--text); font:12px/1.5 'Courier New',monospace; overflow-wrap:anywhere; margin-bottom:14px; }
        .key-row { display:flex; gap:8px; }
        .key-row input { min-width:0; flex:1; height:44px; border:1px solid var(--border-strong); border-radius:10px; padding:0 12px; background:var(--bg); color:var(--text); font:12px 'Courier New',monospace; }
        .key-actions { display:flex; gap:8px; margin-top:8px; }
        .key-actions button { flex:1; min-height:40px; }
        .rotate-button { width:100%; min-height:44px; margin-top:13px; border:1px solid color-mix(in srgb,var(--danger) 30%,var(--border)); border-radius:11px; background:var(--danger-soft); color:var(--danger); font-weight:800; cursor:pointer; }
        .firmware-link { display:flex; align-items:center; gap:9px; color:var(--accent); text-decoration:none; font-size:13px; font-weight:700; margin-top:14px; }
        .first-setup { margin-bottom:18px; }
        @media (max-width:1080px) { .device-layout { grid-template-columns:minmax(0,1.35fr) minmax(260px,.8fr); } .display-intro { grid-template-columns:minmax(0,1fr); } .screen-preview { max-width:320px; } }
        @media (max-width:850px) { .device-layout { grid-template-columns:1fr; } .device-aside { position:static; grid-template-columns:repeat(2,minmax(0,1fr)); } }
        @media (max-width:620px) { .device-hero { align-items:flex-start; flex-direction:column; } .form-grid,.display-message-grid,.device-aside { grid-template-columns:1fr; } .device-card__head { padding:18px 18px 15px; } .device-card__body { padding:18px; } .device-actions { align-items:stretch; flex-direction:column; } .device-actions__hint { margin:0; } .save-button { width:100%; } }
    </style>
</head>
<body>
    <?php include 'sidebar.php'; ?>

    <main class="main-content">
        <div class="device-page">
            <header class="device-hero">
                <div>
                    <div class="device-eyebrow"><i class="fa-solid fa-sliders" aria-hidden="true"></i> Hardware control</div>
                    <h1>ESP32 Device Settings</h1>
                    <p>Manage the reader connection, scan behavior, and the messages and screen options sent to your ESP32 RFID device.</p>
                </div>
                <div class="hero-status <?php echo $is_online ? 'is-online' : 'is-offline'; ?>" role="status">
                    <span class="status-dot" aria-hidden="true"></span>
                    <span><?php echo $is_online ? 'Reader online' : ($ping_age === null ? 'Waiting for first ping' : 'Reader offline'); ?></span>
                    <?php if ($ping_age !== null): ?><span style="color:var(--text-muted);font-weight:500">· <?php echo (int) $ping_age; ?>s ago</span><?php endif; ?>
                </div>
            </header>

            <?php if (!$config_exists): ?>
                <div class="device-note first-setup"><strong>First setup:</strong> Save the configuration to create the protected device config and generate its key.</div>
            <?php endif; ?>

            <div class="device-layout">
                <form method="POST" class="device-main" id="device-form">
                    <?php echo csrf_field(); ?>
                    <section class="device-card" aria-labelledby="connection-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-solid fa-wifi" aria-hidden="true"></i></span>
                            <div><h2 id="connection-title">Network connection</h2><p>Wi-Fi credentials, server address, and how often the device checks in.</p></div>
                        </div>
                        <div class="device-card__body">
                            <div class="form-grid">
                                <div class="form-group">
                                    <label for="dev-ssid">Wi-Fi network name</label>
                                    <input type="text" id="dev-ssid" name="wifi_ssid" value="<?php echo h($cfg['wifi_ssid']); ?>" maxlength="32" autocomplete="off">
                                </div>
                                <div class="form-group form-group--password">
                                    <label for="dev-wifi-pass">Wi-Fi password</label>
                                    <div class="password-input"><input type="password" id="dev-wifi-pass" name="wifi_password" placeholder="<?php echo !empty($cfg['wifi_password']) ? 'Leave blank to keep saved password' : 'Enter Wi-Fi password'; ?>" maxlength="64" autocomplete="new-password"><button type="button" class="quiet-button" id="toggle-wifi-password" aria-label="Show Wi-Fi password">Show</button></div>
                                    <small><?php echo !empty($cfg['wifi_password']) ? 'A password is saved. Leave blank to keep using it.' : 'Saved in the protected device configuration.'; ?></small>
                                </div>
                                <div class="form-group form-group--full">
                                    <label for="dev-server">Website server address</label>
                                    <input type="url" id="dev-server" name="server_url" value="<?php echo h($cfg['server_url']); ?>" placeholder="http://192.168.1.10/capstoneniel" required>
                                    <small>Base address used for RFID scans and configuration updates. Do not add a trailing slash.</small>
                                </div>
                                <div class="form-group">
                                    <label for="dev-ping">Heartbeat interval <span>seconds</span></label>
                                    <input type="number" id="dev-ping" name="ping_interval_sec" value="<?php echo (int) $cfg['ping_interval_sec']; ?>" min="5" max="300" required>
                                    <small>How often the reader reports that it is connected.</small>
                                </div>
                                <div class="form-group">
                                    <label for="dev-poll">Settings refresh interval <span>seconds</span></label>
                                    <input type="number" id="dev-poll" name="config_poll_sec" value="<?php echo (int) $cfg['config_poll_sec']; ?>" min="60" max="86400" required>
                                    <small>How quickly website changes reach the reader.</small>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section class="device-card" aria-labelledby="reader-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-solid fa-microchip" aria-hidden="true"></i></span>
                            <div><h2 id="reader-title">Reader identity &amp; behavior</h2><p>Set the device label and tune how quickly it accepts another card scan.</p></div>
                        </div>
                        <div class="device-card__body">
                            <div class="form-grid">
                                <div class="form-group">
                                    <label for="dev-name">Reader name</label>
                                    <input type="text" id="dev-name" name="device_name" value="<?php echo h($cfg['device_name']); ?>" maxlength="64" required>
                                </div>
                                <div class="form-group">
                                    <label for="dev-loc">Reader location</label>
                                    <input type="text" id="dev-loc" name="location" value="<?php echo h($cfg['location']); ?>" maxlength="128">
                                </div>
                                <div class="form-group">
                                    <label for="dev-debounce">Repeat-scan pause <span>milliseconds</span></label>
                                    <input type="number" id="dev-debounce" name="scan_debounce_ms" value="<?php echo (int) $cfg['scan_debounce_ms']; ?>" min="250" max="10000" required>
                                    <small>Minimum delay before the same reader accepts the next tap.</small>
                                </div>
                            </div>
                            <div class="toggle-row">
                                <input type="checkbox" id="dev-enabled" name="enabled" value="1" <?php echo !empty($cfg['enabled']) ? 'checked' : ''; ?>>
                                <label for="dev-enabled">Reader active<small>When supported by the firmware, disabled readers stop submitting card scans.</small></label>
                            </div>
                        </div>
                    </section>

                    <section class="device-card" aria-labelledby="schedule-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-regular fa-clock" aria-hidden="true"></i></span>
                            <div><h2 id="schedule-title">Attendance scan times</h2><p>These server rules decide when Time In, late status, and Time Out are accepted for ESP32 scans.</p></div>
                        </div>
                        <div class="device-card__body">
                            <div class="form-grid">
                                <div class="form-group">
                                    <label for="timein-start">Time In opens</label>
                                    <input type="time" id="timein-start" name="timein_start" value="<?php echo h($time_settings['timein_start']); ?>" required>
                                    <small>Scans before this time are marked too early.</small>
                                </div>
                                <div class="form-group">
                                    <label for="late-time">Late cutoff</label>
                                    <input type="time" id="late-time" name="late_time" value="<?php echo h($time_settings['late_time']); ?>" required>
                                    <small>Time In after this time is marked late.</small>
                                </div>
                                <div class="form-group">
                                    <label for="timeout-start">Time Out opens</label>
                                    <input type="time" id="timeout-start" name="timeout_start" value="<?php echo h($time_settings['timeout_start']); ?>" required>
                                    <small>Time Out scans before this time are rejected.</small>
                                </div>
                            </div>
                            <div class="device-note">These values are stored in <code>time_settings.json</code> and used by the website when it processes a card scan.</div>
                        </div>
                    </section>

                    <section class="device-card" aria-labelledby="display-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-solid fa-display" aria-hidden="true"></i></span>
                            <div><h2 id="display-title">Front display</h2><p>Choose the screen profile and edit what students see while waiting, scanning, or getting a result.</p></div>
                        </div>
                        <div class="device-card__body">
                            <div class="display-intro">
                                <div>
                                    <div class="toggle-row">
                                        <input type="checkbox" id="display-enabled" name="display_enabled" value="1" <?php echo !empty($display['enabled']) ? 'checked' : ''; ?>>
                                        <label for="display-enabled">Display enabled<small>The firmware must read this setting and have a matching screen driver.</small></label>
                                    </div>
                                    <p>Text supports <code>{name}</code>, <code>{action}</code>, <code>{time}</code>, <code>{status}</code>, <code>{device_name}</code>, and <code>{location}</code> placeholders. Your firmware replaces them when it draws the screen.</p>
                                </div>
                                <div>
                                    <div class="screen-preview" id="screen-preview" data-profile="<?php echo h($display['type']); ?>">
                                        <div class="screen-preview__label" id="screen-preview-label">Reader display · ready</div>
                                        <div class="screen-preview__glass" aria-live="polite"><span id="preview-line-1"></span><span id="preview-line-2"></span></div>
                                    </div>
                                    <div class="screen-profile-note">Preview updates as you edit the screen messages.</div>
                                </div>
                            </div>

                            <div class="form-grid">
                                <div class="form-group">
                                    <label for="display-type">Screen profile</label>
                                    <select id="display-type" name="display_type" required>
                                        <?php foreach (['lcd_i2c_16x2' => 'I2C LCD · 16 × 2', 'lcd_i2c_20x4' => 'I2C LCD · 20 × 4', 'oled_ssd1306_128x64' => 'SSD1306 OLED · 128 × 64'] as $value => $label): ?>
                                            <option value="<?php echo h($value); ?>" <?php echo $display['type'] === $value ? 'selected' : ''; ?>><?php echo h($label); ?></option>
                                        <?php endforeach; ?>
                                    </select>
                                    <small>Choose the profile that matches the display attached to your board.</small>
                                </div>
                                <div class="form-group">
                                    <label for="display-address">I2C address</label>
                                    <input type="text" id="display-address" name="display_i2c_address" value="<?php echo h($display['i2c_address']); ?>" maxlength="4" pattern="0[xX][0-9a-fA-F]{2}" required>
                                    <small>Common values are <code>0x27</code>, <code>0x3F</code>, or OLED <code>0x3C</code>.</small>
                                </div>
                                <div class="form-group">
                                    <label for="display-brightness">Brightness <span>0–255</span></label>
                                    <input type="number" id="display-brightness" name="display_brightness" value="<?php echo (int) $display['brightness']; ?>" min="0" max="255" required>
                                    <small>Used by display drivers that support adjustable brightness.</small>
                                </div>
                                <div class="form-group">
                                    <label for="display-rotation">Screen rotation</label>
                                    <select id="display-rotation" name="display_rotation">
                                        <?php foreach ([0, 90, 180, 270] as $degrees): ?>
                                            <option value="<?php echo $degrees; ?>" <?php echo (int) $display['rotation'] === $degrees ? 'selected' : ''; ?>><?php echo $degrees; ?>&deg;</option>
                                        <?php endforeach; ?>
                                    </select>
                                    <small>Applied by display drivers that expose rotation control.</small>
                                </div>
                                <div class="form-group">
                                    <label for="display-timeout">Result screen duration <span>seconds</span></label>
                                    <input type="number" id="display-timeout" name="display_result_timeout_sec" value="<?php echo (int) $display['result_timeout_sec']; ?>" min="1" max="30" required>
                                    <small>How long a scan result stays visible before the ready screen returns.</small>
                                </div>
                            </div>

                            <div class="screen-state-tabs" role="group" aria-label="Choose display preview state">
                                <?php foreach ($display_states as $state => $details): ?>
                                    <button type="button" class="preview-state" data-state="<?php echo h($state); ?>" aria-pressed="<?php echo $state === 'ready' ? 'true' : 'false'; ?>"><?php echo h($details['label']); ?></button>
                                <?php endforeach; ?>
                            </div>

                            <div class="display-message-grid">
                                <?php foreach ($display_states as $state => $details): ?>
                                    <article class="display-message">
                                        <h3><?php echo h($details['label']); ?></h3>
                                        <p><?php echo $state === 'ready' ? 'Shown before anyone taps a card.' : ($state === 'success' ? 'Shown after a recognized card is recorded.' : ($state === 'unknown' ? 'Shown when a card is not registered.' : 'Shown when a scan cannot be accepted.')); ?></p>
                                        <div class="display-line"><label for="display-<?php echo h($details['line1']); ?>">Line 1</label><input type="text" id="display-<?php echo h($details['line1']); ?>" name="display_<?php echo h($details['line1']); ?>" value="<?php echo h($display[$details['line1']]); ?>" maxlength="32" data-display-state="<?php echo h($state); ?>" data-line="1"></div>
                                        <div class="display-line"><label for="display-<?php echo h($details['line2']); ?>">Line 2</label><input type="text" id="display-<?php echo h($details['line2']); ?>" name="display_<?php echo h($details['line2']); ?>" value="<?php echo h($display[$details['line2']]); ?>" maxlength="32" data-display-state="<?php echo h($state); ?>" data-line="2"></div>
                                    </article>
                                <?php endforeach; ?>
                            </div>
                            <p class="screen-profile-note">Line text is saved as entered. The screen driver may wrap or trim text to fit its physical display.</p>
                        </div>
                    </section>

                    <div class="device-actions">
                        <div class="device-actions__hint">Changes are available to the reader at its next settings refresh (<?php echo (int) $cfg['config_poll_sec']; ?> seconds).</div>
                        <button type="submit" name="save_config" value="1" class="save-button"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save all device settings</button>
                    </div>
                </form>

                <aside class="device-aside">
                    <section class="device-card" aria-labelledby="device-status-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-solid fa-signal" aria-hidden="true"></i></span>
                            <div><h2 id="device-status-title">Reader connection</h2><p>Last heartbeat received by this website.</p></div>
                        </div>
                        <div class="device-card__body">
                            <div class="status-details">
                                <div class="status-detail"><span>Status</span><strong><?php echo $is_online ? 'Online' : ($ping_age === null ? 'Not connected' : 'Offline'); ?></strong></div>
                                <div class="status-detail"><span>Last ping</span><strong><?php echo $ping_age === null ? 'No ping yet' : (int) $ping_age . ' sec ago'; ?></strong></div>
                                <div class="status-detail"><span>Reader</span><strong><?php echo h($cfg['device_name']); ?></strong></div>
                                <div class="status-detail"><span>Location</span><strong><?php echo h($cfg['location'] ?: 'Not set'); ?></strong></div>
                            </div>
                            <div style="color:var(--text-muted);font-size:12px;font-weight:700;margin-bottom:7px">Authenticated config endpoint</div>
                            <div class="endpoint-box"><?php echo h($endpoint_url . '?key=<device_key>'); ?></div>
                            <div class="device-note">Website changes are published here as JSON. The reader checks this endpoint using its private device key.</div>
                        </div>
                    </section>

                    <section class="device-card" aria-labelledby="key-title">
                        <div class="device-card__head">
                            <span class="device-card__icon"><i class="fa-solid fa-key" aria-hidden="true"></i></span>
                            <div><h2 id="key-title">Device key</h2><p>Used once in the ESP32 config URL.</p></div>
                        </div>
                        <div class="device-card__body">
                            <?php if ($key_is_default): ?><div class="device-note" style="margin-bottom:14px">Save your settings first to generate a private key.</div><?php endif; ?>
                            <div class="key-row">
                                <input type="password" id="dev-key" value="<?php echo h($cfg['device_key']); ?>" readonly aria-label="Device key">
                                <button type="button" class="quiet-button" id="reveal-key" <?php echo $key_is_default ? 'disabled' : ''; ?>>Show</button>
                            </div>
                            <div class="key-actions">
                                <button type="button" class="copy-button" id="copy-key" <?php echo $key_is_default ? 'disabled' : ''; ?>><i class="fa-regular fa-copy" aria-hidden="true"></i> Copy key</button>
                            </div>
                            <form method="POST" id="rotate-key-form">
                                <?php echo csrf_field(); ?>
                                <button type="submit" name="rotate_key" value="1" class="rotate-button" id="rotate-key-btn" <?php echo $key_is_default ? 'disabled' : ''; ?>><i class="fa-solid fa-rotate" aria-hidden="true"></i> Rotate device key</button>
                            </form>
                            <a class="firmware-link" href="firmware/ESP32_CONFIG_GUIDE.md"><i class="fa-solid fa-book-open" aria-hidden="true"></i> Open ESP32 setup guide</a>
                        </div>
                    </section>
                </aside>
            </div>
        </div>
    </main>

    <script>
        (function () {
            var preview = document.getElementById('screen-preview');
            var stateButtons = Array.from(document.querySelectorAll('.preview-state'));
            var currentState = 'ready';
            var line1 = document.getElementById('preview-line-1');
            var line2 = document.getElementById('preview-line-2');
            var stateLabels = {ready:'ready', success:'successful scan', unknown:'unregistered card', error:'scan attention'};

            function fieldFor(state, line) {
                return document.querySelector('[data-display-state="' + state + '"][data-line="' + line + '"]');
            }
            function renderPreview() {
                var a = fieldFor(currentState, '1');
                var b = fieldFor(currentState, '2');
                var replacements = {name:'Maria Santos', action:'TIME IN', time:'7:42 AM', status:'On Time', device_name:document.getElementById('dev-name').value || 'Reader', location:document.getElementById('dev-loc').value || 'School'};
                function format(value) {
                    return (value || '').replace(/\{(name|action|time|status|device_name|location)\}/g, function (match, token) { return replacements[token] || match; });
                }
                line1.textContent = format(a && a.value);
                line2.textContent = format(b && b.value);
                document.getElementById('screen-preview-label').textContent = 'Reader display · ' + stateLabels[currentState];
                preview.classList.toggle('is-disabled', !document.getElementById('display-enabled').checked);
                preview.dataset.profile = document.getElementById('display-type').value;
            }
            document.querySelectorAll('[data-display-state], #dev-name, #dev-loc, #display-enabled, #display-type').forEach(function (element) {
                element.addEventListener('input', renderPreview);
                element.addEventListener('change', renderPreview);
            });
            stateButtons.forEach(function (button) {
                button.addEventListener('click', function () {
                    currentState = button.dataset.state;
                    stateButtons.forEach(function (item) { item.setAttribute('aria-pressed', item === button ? 'true' : 'false'); });
                    renderPreview();
                });
            });
            renderPreview();

            var wifiButton = document.getElementById('toggle-wifi-password');
            wifiButton.addEventListener('click', function () {
                var field = document.getElementById('dev-wifi-pass');
                var show = field.type === 'password';
                field.type = show ? 'text' : 'password';
                wifiButton.textContent = show ? 'Hide' : 'Show';
                wifiButton.setAttribute('aria-label', show ? 'Hide Wi-Fi password' : 'Show Wi-Fi password');
            });

            var reveal = document.getElementById('reveal-key');
            reveal.addEventListener('click', function () {
                var field = document.getElementById('dev-key');
                var show = field.type === 'password';
                field.type = show ? 'text' : 'password';
                reveal.textContent = show ? 'Hide' : 'Show';
            });
            document.getElementById('copy-key').addEventListener('click', function () {
                var value = document.getElementById('dev-key').value;
                if (!value || value === 'REPLACE_WITH_32_CHAR_RANDOM_HEX') return;
                if (navigator.clipboard && window.isSecureContext) {
                    navigator.clipboard.writeText(value).then(function () { appToast('Device key copied.', {type:'success'}); }).catch(function () { appToast('Could not copy the key. Select and copy it manually.', {type:'error'}); });
                } else {
                    var field = document.getElementById('dev-key');
                    field.type = 'text'; field.select();
                    var copied = document.execCommand('copy');
                    field.setSelectionRange(0, 0); field.type = 'password';
                    appToast(copied ? 'Device key copied.' : 'Select and copy the key manually.', {type:copied ? 'success' : 'error'});
                }
            });
            document.getElementById('rotate-key-btn').addEventListener('click', function (event) {
                event.preventDefault();
                var form = document.getElementById('rotate-key-form');
                appConfirm({title:'Rotate device key?', message:'The reader will stop receiving settings until the new key is added to its firmware.', confirmText:'Rotate key', danger:true})
                    .then(function (confirmed) { if (confirmed) form.submit(); });
            });
        })();
    </script>
    <?php if ($alert_script !== '') echo '<script>' . $alert_script . '</script>'; ?>
    <?php include 'chat_widget.php'; ?>
</body>
</html>

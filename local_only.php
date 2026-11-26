<?php
// Keep one-time setup and recovery tools off the public website.
$remote_address = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
if (!in_array($remote_address, ['127.0.0.1', '::1'], true)) {
    http_response_code(404);
    exit('Not Found');
}

<?php
/**
 * CSRF helpers — per modern-web-guidance: cryptographically secure
 * anti-CSRF tokens for mutating (POST) actions.
 *
 * Usage in a handler:      csrf_verify();
 * Usage in a form:         echo csrf_field();
 * Token in a variable:     csrf_token();
 */

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function csrf_token(): string {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field(): string {
    return '<input type="hidden" name="csrf_token" value="' . htmlspecialchars(csrf_token(), ENT_QUOTES, 'UTF-8') . '">';
}

function csrf_verify(): void {
    $sent = isset($_POST['csrf_token']) ? (string) $_POST['csrf_token'] : '';
    $have = isset($_SESSION['csrf_token']) ? (string) $_SESSION['csrf_token'] : '';
    if ($sent === '' || $have === '' || !hash_equals($have, $sent)) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
        exit('Invalid or missing CSRF token. Please go back and try again.');
    }
}

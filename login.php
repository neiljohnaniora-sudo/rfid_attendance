<?php
session_start();
require 'connection.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php');
    exit();
}

$email = trim((string) ($_POST['email'] ?? ''));
$password = (string) ($_POST['password'] ?? '');
$login_message = null;

if ($email === '' || $password === '') {
    $login_message = ['icon' => 'error', 'title' => 'Login failed', 'text' => 'Enter your email and password.'];
} else {
    $stmt = $conn->prepare('SELECT * FROM admins WHERE email = ? LIMIT 1');
    if (!$stmt) {
        error_log('Login query could not be prepared: ' . $conn->error);
        $login_message = ['icon' => 'error', 'title' => 'Login unavailable', 'text' => 'Please try again in a moment.'];
    } else {
        $stmt->bind_param('s', $email);
        if (!$stmt->execute()) {
            error_log('Login query failed: ' . $stmt->error);
            $login_message = ['icon' => 'error', 'title' => 'Login unavailable', 'text' => 'Please try again in a moment.'];
        } else {
            $result = $stmt->get_result();
            $user = $result ? $result->fetch_assoc() : null;

            if (!$user || !password_verify($password, (string) ($user['password'] ?? ''))) {
                $login_message = ['icon' => 'error', 'title' => 'Login failed', 'text' => 'Check your email and password, then try again.'];
            } elseif (($user['status'] ?? '') === 'Pending') {
                $login_message = ['icon' => 'warning', 'title' => 'Account pending', 'text' => 'An Admin must approve your account before you can sign in.'];
            } else {
                session_regenerate_id(true);
                $_SESSION['admin_id'] = $user['id'];
                $_SESSION['admin_name'] = $user['full_name'];
                $_SESSION['admin_role'] = $user['role'];
                $_SESSION['assigned_grade'] = $user['assigned_grade'] ?? '';
                $stmt->close();
                header('Location: dashboard.php');
                exit();
            }
        }
        $stmt->close();
    }
}

$_SESSION['login_flash'] = $login_message;
header('Location: index.php');
exit();

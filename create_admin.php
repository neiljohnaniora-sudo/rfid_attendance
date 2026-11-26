<?php
require_once __DIR__ . '/local_only.php';
ini_set('display_errors', 1);
error_reporting(E_ALL);

require __DIR__ . '/connection.php';

$success = false;
$error_msg = "";
$db_error = "";

if ($conn->connect_error) {
    $db_error = $conn->connect_error;
}

if (!$db_error && $_SERVER["REQUEST_METHOD"] === "POST") {
    $full_name  = trim($_POST['full_name']);
    $email      = trim($_POST['email']);
    $plain_pass = $_POST['password'];
    $hashed     = password_hash($plain_pass, PASSWORD_DEFAULT);

    // Get table columns dynamically
    $cols_res = $conn->query("SHOW COLUMNS FROM admins");
    $cols = [];
    while ($c = $cols_res->fetch_assoc()) $cols[] = $c['Field'];

    // Remove old entry with same email
    $stmt = $conn->prepare("DELETE FROM admins WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();

    // Build INSERT
    $fields = ['full_name', 'email', 'password', 'role', 'status'];
    $values = [$full_name, $email, $hashed, 'Admin', 'Active'];
    $types  = "sssss";

    if (in_array('username', $cols))             { $fields[] = 'username';             $values[] = 'admin';              $types .= 's'; }
    if (in_array('phone', $cols))                { $fields[] = 'phone';                $values[] = '09000000000';        $types .= 's'; }
    if (in_array('address', $cols))              { $fields[] = 'address';              $values[] = 'Admin Office';       $types .= 's'; }
    if (in_array('institutional_email', $cols))  { $fields[] = 'institutional_email';  $values[] = $email;               $types .= 's'; }
    if (in_array('assigned_grade', $cols))       { $fields[] = 'assigned_grade';       $values[] = null;                 $types .= 's'; }

    $placeholders = implode(', ', array_fill(0, count($fields), '?'));
    $field_str    = implode(', ', $fields);

    $stmt2 = $conn->prepare("INSERT INTO admins ($field_str) VALUES ($placeholders)");
    $stmt2->bind_param($types, ...$values);

    if ($stmt2->execute()) {
        $success = true;
        // Store for display
        $_SESSION_email = $email;
        $_SESSION_pass  = $plain_pass;
    } else {
        $error_msg = $stmt2->error;
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Create Admin Account</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', sans-serif; }
        body { background: linear-gradient(135deg, #1e3a8a, #0f172a); min-height: 100vh; display: flex; justify-content: center; align-items: center; padding: 20px; }
        .card { background: white; border-radius: 16px; padding: 35px; width: 100%; max-width: 440px; box-shadow: 0 20px 40px rgba(0,0,0,0.3); }
        .logo { text-align: center; margin-bottom: 24px; }
        .logo h1 { font-size: 20px; font-weight: 800; color: #1e3a8a; letter-spacing: 1px; }
        .logo p { font-size: 11px; color: #94a3b8; letter-spacing: 2px; margin-top: 2px; }
        h2 { font-size: 22px; color: #1e293b; margin-bottom: 6px; }
        .subtitle { font-size: 13px; color: #64748b; margin-bottom: 24px; }
        label { display: block; font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 5px; }
        input { width: 100%; padding: 11px 14px; border: 1.5px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #1e293b; outline: none; transition: 0.2s; margin-bottom: 16px; }
        input:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.15); }
        button { width: 100%; background: #2563eb; color: white; padding: 13px; border: none; border-radius: 8px; font-size: 15px; font-weight: 700; cursor: pointer; transition: 0.2s; }
        button:hover { background: #1d4ed8; transform: translateY(-1px); }
        .success-box { background: #dcfce7; border: 1px solid #86efac; border-radius: 10px; padding: 20px; margin-bottom: 20px; }
        .success-box h3 { color: #15803d; font-size: 16px; margin-bottom: 12px; }
        .cred { background: #f0fdf4; border: 1px dashed #86efac; border-radius: 8px; padding: 14px; margin: 10px 0; }
        .cred p { font-size: 14px; color: #1e293b; margin-bottom: 6px; }
        .cred p:last-child { margin-bottom: 0; }
        .cred strong { color: #15803d; font-family: monospace; font-size: 15px; }
        .error-box { background: #fee2e2; border: 1px solid #fca5a5; border-radius: 10px; padding: 14px; margin-bottom: 16px; color: #b91c1c; font-size: 13px; }
        .db-error { background: #fff7ed; border: 1px solid #fdba74; border-radius: 10px; padding: 14px; margin-bottom: 16px; color: #c2410c; font-size: 13px; }
        .login-btn { display: block; text-align: center; background: #16a34a; color: white; padding: 13px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; margin-top: 12px; transition: 0.2s; }
        .login-btn:hover { background: #15803d; }
        .divider { text-align: center; color: #94a3b8; font-size: 12px; margin: 16px 0; }
    </style>
</head>
<body>
<div class="card">
    <div class="logo">
        <h1>ATTENDANCE</h1>
        <p>RFID MANAGEMENT SYSTEM</p>
    </div>

    <?php if ($db_error): ?>
        <div class="db-error">
            ⚠️ <strong>MySQL not running!</strong><br><br>
            Please open <strong>XAMPP Control Panel</strong> and click <strong>Start</strong> next to <strong>MySQL</strong>, then refresh this page.
            <br><br><small>Error: <?= htmlspecialchars($db_error) ?></small>
        </div>
    <?php elseif ($success): ?>
        <div class="success-box">
            <h3>✅ Admin Account Created!</h3>
            <div class="cred">
                <p>Email: <strong><?= htmlspecialchars($_POST['email']) ?></strong></p>
                <p>Password: <strong><?= htmlspecialchars($_POST['password']) ?></strong></p>
                <p>Role: <strong>Admin (Full Access)</strong></p>
            </div>
        </div>
        <a href="index.php" class="login-btn">🚀 Go to Login Page</a>
    <?php else: ?>
        <h2>Create Admin Account</h2>
        <p class="subtitle">Fill in your details to create an exclusive admin account.</p>

        <?php if ($error_msg): ?>
            <div class="error-box">❌ Error: <?= htmlspecialchars($error_msg) ?></div>
        <?php endif; ?>

        <form method="POST">
            <label>Full Name</label>
            <input type="text" name="full_name" placeholder="e.g. John Smith" required value="<?= htmlspecialchars($_POST['full_name'] ?? '') ?>">

            <label>Email Address</label>
            <input type="email" name="email" placeholder="e.g. admin@school.com" required value="<?= htmlspecialchars($_POST['email'] ?? '') ?>">

            <label>Password</label>
            <input type="text" name="password" placeholder="Choose a strong password" required>

            <button type="submit">✅ Create Admin Account</button>
        </form>

        <div class="divider">— or —</div>
        <a href="index.php" style="display:block; text-align:center; color:#2563eb; font-size:13px; text-decoration:none;">Back to Login</a>
    <?php endif; ?>
</div>
</body>
</html>

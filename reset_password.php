<?php
require_once __DIR__ . '/local_only.php';
require 'connection.php';

$message = "";
$error = "";

// Check if form submitted or auto-reset requested
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['new_password'])) {
    $email = trim($_POST['email']);
    $new_password = $_POST['new_password'];
    $hashed = password_hash($new_password, PASSWORD_DEFAULT);

    $stmt = $conn->prepare("UPDATE admins SET password = ?, status = 'Active' WHERE email = ?");
    $stmt->bind_param("ss", $hashed, $email);

    if ($stmt->execute() && $stmt->affected_rows > 0) {
        $message = "Password successfully updated for <b>" . htmlspecialchars($email) . "</b>! You can now log in.";
    } else {
        // If 0 rows affected, check if user exists
        $check = $conn->prepare("SELECT id FROM admins WHERE email = ?");
        $check->bind_param("s", $email);
        $check->execute();
        $res = $check->get_result();
        if ($res->num_rows > 0) {
            $message = "Password was reset to the exact same hash (or already updated) for <b>" . htmlspecialchars($email) . "</b>.";
        } else {
            $error = "Account with email '" . htmlspecialchars($email) . "' was not found.";
        }
    }
}

// Fetch existing accounts to make it effortless
$accounts = [];
$res = $conn->query("SELECT id, full_name, email, role, status FROM admins");
if ($res && $res->num_rows > 0) {
    while ($row = $res->fetch_assoc()) {
        $accounts[] = $row;
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Admin Password</title>
    <style>
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: #f1f5f9;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            margin: 0;
            padding: 20px;
        }
        .card {
            background: white;
            border-radius: 12px;
            box-shadow: 0 10px 25px rgba(0,0,0,0.08);
            max-width: 480px;
            width: 100%;
            padding: 30px;
        }
        h2 { margin-top: 0; color: #1e293b; font-size: 22px; }
        p { color: #64748b; font-size: 14px; margin-bottom: 20px; }
        .alert {
            padding: 12px 16px;
            border-radius: 8px;
            margin-bottom: 20px;
            font-size: 14px;
        }
        .alert-success { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
        .alert-error { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }
        label { display: block; font-weight: 600; color: #334155; margin-bottom: 6px; font-size: 13px; }
        select, input {
            width: 100%;
            padding: 10px 12px;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            margin-bottom: 15px;
            font-size: 14px;
            box-sizing: border-box;
        }
        button {
            width: 100%;
            background: #2563eb;
            color: white;
            border: none;
            padding: 12px;
            border-radius: 6px;
            font-weight: 600;
            cursor: pointer;
            font-size: 15px;
        }
        button:hover { background: #1d4ed8; }
        .login-btn {
            display: block;
            text-align: center;
            margin-top: 15px;
            color: #2563eb;
            text-decoration: none;
            font-size: 14px;
            font-weight: 600;
        }
        .account-badge {
            font-size: 12px;
            background: #e2e8f0;
            padding: 2px 8px;
            border-radius: 4px;
            margin-left: 5px;
        }
    </style>
</head>
<body>
<div class="card">
    <h2>🔑 Reset Admin Password</h2>
    <p>Select your account and choose a new password.</p>

    <?php if ($message): ?>
        <div class="alert alert-success">
            <?= $message ?>
            <a href="index.php" class="login-btn" style="margin-top: 8px; text-align: left;">👉 Click here to Go to Login Page</a>
        </div>
    <?php endif; ?>

    <?php if ($error): ?>
        <div class="alert alert-error"><?= $error ?></div>
    <?php endif; ?>

    <form method="POST">
        <label for="email">Select Account / Email:</label>
        <?php if (!empty($accounts)): ?>
            <select name="email" id="email" required>
                <?php foreach ($accounts as $acc): ?>
                    <option value="<?= htmlspecialchars($acc['email']) ?>">
                        <?= htmlspecialchars($acc['full_name']) ?> (<?= htmlspecialchars($acc['email']) ?>) - <?= htmlspecialchars($acc['role']) ?>
                    </option>
                <?php endforeach; ?>
            </select>
        <?php else: ?>
            <input type="email" name="email" id="email" placeholder="Enter your email address" required>
        <?php endif; ?>

        <label for="new_password">New Password:</label>
        <input type="text" name="new_password" id="new_password" value="admin123" required>

        <button type="submit">Update Password</button>
    </form>

    <a href="index.php" class="login-btn">Back to Login</a>
</div>
</body>
</html>


<?php
require_once __DIR__ . '/local_only.php';
require 'connection.php';

$results = [];

// Columns that might be missing from admins table
$admin_columns = [
    "institutional_email VARCHAR(150) NULL",
    "phone              VARCHAR(20)  NULL",
    "address             TEXT         NULL",
    "profile_pic         VARCHAR(255) NULL",
    "assigned_grade      VARCHAR(50)  NULL",
    "username            VARCHAR(50)  NULL",
];

echo "<h2>🗄️ Database Migration — Admins & Students</h2>";
echo "<style>body{font-family:Segoe UI,sans-serif;padding:20px;background:#f1f5f9;} .box{background:white;padding:20px;border-radius:10px;max-width:600px;margin:0 auto;box-shadow:0 4px 12px rgba(0,0,0,0.1);} li{padding:6px 0;font-size:14px;}</style>";
echo "<div class='box'>";

// Fix admins table
echo "<h3>Admins Table</h3><ul>";
foreach ($admin_columns as $col_def) {
    $col_name = explode(' ', trim($col_def))[0];
    $check = $conn->query("SHOW COLUMNS FROM admins LIKE '$col_name'");
    if ($check->num_rows == 0) {
        if ($conn->query("ALTER TABLE admins ADD COLUMN $col_def")) {
            echo "<li>✅ Added: <b>$col_name</b></li>";
        } else {
            echo "<li>❌ Failed: <b>$col_name</b> — " . $conn->error . "</li>";
        }
    } else {
        echo "<li>⚠️ <b>$col_name</b> already exists</li>";
    }
}
echo "</ul>";

// Fix students table
$student_columns = [
    "lrn            VARCHAR(20)  NULL",
    "gender         ENUM('Male','Female') NULL",
    "birthdate      DATE         NULL",
    "address        TEXT         NULL",
    "guardian_name  VARCHAR(100) NULL",
    "guardian_phone VARCHAR(20)  NULL",
    "section        VARCHAR(50)  NULL",
    "photo          VARCHAR(255) NULL COMMENT 'Student profile photo path'",
];

echo "<h3>Students Table</h3><ul>";
foreach ($student_columns as $col_def) {
    $col_name = explode(' ', trim($col_def))[0];
    $check = $conn->query("SHOW COLUMNS FROM students LIKE '$col_name'");
    if ($check->num_rows == 0) {
        if ($conn->query("ALTER TABLE students ADD COLUMN $col_def")) {
            echo "<li>✅ Added: <b>$col_name</b></li>";
        } else {
            echo "<li>❌ Failed: <b>$col_name</b> — " . $conn->error . "</li>";
        }
    } else {
        echo "<li>⚠️ <b>$col_name</b> already exists</li>";
    }
}
echo "</ul>";

echo "<a href='settings.php' style='display:block;text-align:center;background:#2563eb;color:white;padding:12px;border-radius:8px;text-decoration:none;font-weight:700;margin-top:20px;'>✅ Done — Go to Settings</a>";
echo "</div>";
?>

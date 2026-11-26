<?php
require 'connection.php';

if ($_SERVER["REQUEST_METHOD"] == "POST") {
    $full_name = $_POST['full_name'];
    $email = $_POST['email'];
    $password = password_hash($_POST['password'], PASSWORD_DEFAULT);
    $role = 'Teacher';
    $status = 'Pending';

    // Check which optional columns exist in admins table
    $col_check = $conn->query("SHOW COLUMNS FROM admins");
    $existing_cols = [];
    while ($c = $col_check->fetch_assoc()) $existing_cols[] = $c['Field'];

    // Build INSERT dynamically based on available columns
    $columns = ['full_name', 'email', 'password', 'role', 'status'];
    $values  = [$full_name, $email, $password, $role, $status];
    $types   = 'sssss';

    if (in_array('phone', $existing_cols) && isset($_POST['phone'])) {
        $columns[] = 'phone'; $values[] = $_POST['phone']; $types .= 's';
    }
    if (in_array('address', $existing_cols) && isset($_POST['address'])) {
        $columns[] = 'address'; $values[] = $_POST['address']; $types .= 's';
    }
    if (in_array('institutional_email', $existing_cols) && isset($_POST['institutional_email'])) {
        $columns[] = 'institutional_email'; $values[] = $_POST['institutional_email']; $types .= 's';
    }
    if (in_array('assigned_grade', $existing_cols) && isset($_POST['assigned_grade'])) {
        $columns[] = 'assigned_grade'; $values[] = $_POST['assigned_grade']; $types .= 's';
    }

    $placeholders = implode(',', array_fill(0, count($columns), '?'));
    $col_list = implode(', ', $columns);
    $sql = "INSERT INTO admins ($col_list) VALUES ($placeholders)";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param($types, ...$values);

    echo "<!DOCTYPE html><html><head>
    <script src='https://cdn.jsdelivr.net/npm/sweetalert2@11'></script>
    <style>* { font-family: 'Segoe UI', sans-serif; } body { background-color: #f0f2f5; }</style>
    </head><body>";
    
    if ($stmt->execute()) {
        echo "<script>
            Swal.fire({ 
                icon: 'success', 
                title: 'Registration Sent!', 
                text: 'Your account is created. Please wait for the Admin to approve your account before you can log in.', 
                confirmButtonColor: '#3b82f6'
            }).then(() => { window.location.href='index.php'; });
        </script>";
    } else {
        echo "<script>Swal.fire({ icon: 'error', title: 'Error', text: 'Email already exists.' }).then(() => { window.location.href='index.php'; });</script>";
    }
    echo "</body></html>";
}
?>
<?php
require 'connection.php';
session_start();

if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_SESSION['admin_id'])) {
    $id = $_SESSION['admin_id'];
    $name = $conn->real_escape_string($_POST['full_name']);
    $email = $conn->real_escape_string($_POST['email']);
    $phone = $conn->real_escape_string($_POST['phone'] ?? '');
    $address = $conn->real_escape_string($_POST['address'] ?? '');

    // Build query dynamically based on existing columns
    $sql = "UPDATE admins SET full_name='$name', email='$email'";

    $col_check = $conn->query("SHOW COLUMNS FROM admins");
    $cols = [];
    while ($c = $col_check->fetch_assoc()) $cols[] = $c['Field'];

    if (in_array('phone', $cols)) $sql .= ", phone='$phone'";
    if (in_array('address', $cols)) $sql .= ", address='$address'";
    if (in_array('institutional_email', $cols) && isset($_POST['institutional_email'])) {
        $inst_email = $conn->real_escape_string($_POST['institutional_email']);
        $sql .= ", institutional_email='$inst_email'";
    }

    $sql .= " WHERE id=$id";
    
    if ($conn->query($sql) === TRUE) {
        $_SESSION['admin_name'] = $_POST['full_name'];
        $_SESSION['admin_email'] = $_POST['email'];
        
        echo "<script>alert('Profile Updated Successfully!'); window.location.href='settings.php';</script>";
    } else {
        echo "<script>alert('Error: " . $conn->error . "'); window.location.href='settings.php';</script>";
    }
}
?>

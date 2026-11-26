<?php
session_start();
if (!isset($_SESSION['admin_id'])) {
    header("Location: index.php");
    exit();
}
require 'connection.php';
require_once 'csrf.php';

// Gamiton ang session data imbes nga default value
$admin_id = $_SESSION['admin_id']; 
$admin_role = $_SESSION['admin_role'];
// 1. PROFILE UPDATE LOGIC
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['update_profile'])) {
    csrf_verify();
    $full_name = $_POST['full_name']; $email = $_POST['email']; $phone = $_POST['phone'] ?? ''; 
    $address = $_POST['address'] ?? '';
    $profile_pic_path = null;

    if (isset($_FILES['profile_pic']) && $_FILES['profile_pic']['error'] == 0) {
        $target_dir = "uploads/"; if (!is_dir($target_dir)) mkdir($target_dir, 0777, true);
        $target_file = $target_dir . "profile_" . $admin_id . "_" . time() . "." . strtolower(pathinfo($_FILES["profile_pic"]["name"], PATHINFO_EXTENSION));
        if (move_uploaded_file($_FILES["profile_pic"]["tmp_name"], $target_file)) $profile_pic_path = $target_file; 
    }
    
    // Build query dynamically based on which columns exist
    $query = "UPDATE admins SET full_name=?, email=?";
    $params = [$full_name, $email]; $types = "ss";

    // Check if optional columns exist before including them
    $col_check = $conn->query("SHOW COLUMNS FROM admins");
    $existing_cols = [];
    while ($c = $col_check->fetch_assoc()) $existing_cols[] = $c['Field'];

    if (in_array('phone', $existing_cols)) { $query .= ", phone=?"; $params[] = $phone; $types .= "s"; }
    if (in_array('address', $existing_cols)) { $query .= ", address=?"; $params[] = $address; $types .= "s"; }
    if (in_array('institutional_email', $existing_cols) && isset($_POST['institutional_email'])) { 
        $query .= ", institutional_email=?"; $params[] = $_POST['institutional_email']; $types .= "s"; 
    }
    if(!empty($_POST['password'])) { $query .= ", password=?"; $params[] = password_hash($_POST['password'], PASSWORD_DEFAULT); $types .= "s"; }
    if($profile_pic_path) { $query .= ", profile_pic=?"; $params[] = $profile_pic_path; $types .= "s"; }
    $query .= " WHERE id=?"; $params[] = $admin_id; $types .= "i";
    
    $stmt = $conn->prepare($query); $stmt->bind_param($types, ...$params);
    if ($stmt->execute()) {
        $_SESSION['status_alert'] = 'profile_updated';
        header("Location: settings.php");
        exit();
    }
}

// 2. TIME LIMITS SETTINGS LOGIC
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['update_time_settings'])) {
    csrf_verify();
    $time_settings = [
        'timein_start' => $_POST['timein_start'],
        'late_time' => $_POST['late_time'],
        'timeout_start' => $_POST['timeout_start']
    ];
    file_put_contents('time_settings.json', json_encode($time_settings));
    $_SESSION['status_alert'] = 'time_updated';
    header("Location: settings.php");
    exit();
}

// 3. APPROVAL/DECLINE LOGIC
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['action_user'])) {
    csrf_verify();
    $target_id = $_POST['target_user_id'];
    $action = $_POST['action_type'];

    if ($action === 'approve') {
        $stmt = $conn->prepare("UPDATE admins SET status = 'Active' WHERE id = ?");
    } else {
        $stmt = $conn->prepare("DELETE FROM admins WHERE id = ?");
    }
    
    $stmt->bind_param("i", $target_id);
    if ($stmt->execute()) {
        $_SESSION['status_alert'] = 'action_success'; // I-save sa session
        header("Location: settings.php"); // Redirect sa limpyo nga URL
        exit();
    }
}

// --- LOGIC PARA SA SESSION ALERT (modern toasts) ---
$alert_script = '';
if (isset($_SESSION['status_alert'])) {
    $toasts = [
        'profile_updated' => ['title' => 'Updated', 'msg' => 'Profile updated successfully!'],
        'action_success'  => ['title' => 'Success', 'msg' => 'User status updated.'],
        'time_updated'    => ['title' => 'Saved',   'msg' => 'Attendance time limits updated successfully.'],
    ];
    $k = $_SESSION['status_alert'];
    unset($_SESSION['status_alert']); // I-DELETE DAYON PARA DILI MO-REPEAT SA REFRESH
    if (isset($toasts[$k])) {
        $t = $toasts[$k];
        $alert_script = "document.addEventListener('DOMContentLoaded',function(){appToast("
            . json_encode($t['msg']) . ",{title:" . json_encode($t['title']) . ",type:'success'});});";
    }
}

// Fetch Data
$admin = $conn->query("SELECT * FROM admins WHERE id = $admin_id")->fetch_assoc();
$pending_result = ($admin_role === 'Admin') ? $conn->query("SELECT * FROM admins WHERE status = 'Pending'") : null;
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <script>try{document.querySelector('meta[name="color-scheme"]').content=localStorage.getItem("color-scheme")??"light dark"}catch(e){}</script>
    <title>Settings - Smart Attendance</title>
    <link rel="manifest" href="manifest.json">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <link rel="apple-touch-icon" href="icon-192.png">
    <script>
      // I-register ang Service Worker
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
          navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('Service worker registered', reg))
            .catch(err => console.log('Service worker not registered', err));
        });
      }
    </script>
    
    <style>
        .settings-container { width: 100%; max-width: 1000px; margin: 0 auto; }
        .settings-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 25px; }
        .card { background: var(--surface); border-radius: 15px; padding: 30px; box-shadow: var(--shadow-sm); border: 1px solid var(--border); }
        .section-title { font-size: 20px; font-weight: 800; color: var(--text-strong); margin-bottom: 20px; display: flex; align-items: center; gap: 10px; }
        .form-group { margin-bottom: 20px; }
        .form-group label { display: block; font-weight: 700; color: var(--text-muted); font-size: 12px; text-transform: uppercase; margin-bottom: 8px; }
        .form-group input { width: 100%; padding: 12px 16px; border: 1.5px solid var(--border); border-radius: 10px; outline: none; background: var(--surface); color: var(--text); transition: border-color 0.2s, box-shadow 0.2s; }
        .form-group input:focus { border-color: var(--focus); box-shadow: 0 0 0 3px light-dark(rgba(37,99,235,.15), rgba(96,165,250,.2)); }
        .form-group input[readonly] { background: var(--surface-2); }
        .form-group small { color: var(--text-muted); font-size: 11px; }
        .img-preview { width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 4px solid #3b82f6; margin-bottom: 10px; }
        .update-btn { background: var(--brand-solid); color: white; border: none; padding: 15px; border-radius: 12px; cursor: pointer; width: 100%; font-weight: 700; transition: 0.3s; min-height: 48px; }
        .update-btn:hover { background: #2563eb; filter: brightness(1.08); }
        .btn-approve { background:#10b981; color:white; border:none; padding:8px 12px; border-radius:5px; cursor:pointer; min-height: 40px; }
        .btn-decline { background:#ef4444; color:white; border:none; padding:8px 12px; border-radius:5px; cursor:pointer; margin-left:5px; min-height: 40px; }
        
        @media (max-width: 768px) {
            .settings-grid { grid-template-columns: 1fr; }
            .btn-approve, .btn-decline { width: 100%; margin-top: 5px; margin-left: 0; box-sizing: border-box; }
        }
    </style>
</head>
<body>

    <?php include 'sidebar.php'; ?>

    <div class="main-content">
        <div class="settings-container">
            <h2 style="margin-bottom: 30px; font-weight: 800; color: var(--text-strong); font-size: 28px;">Settings</h2>
            
            <div class="settings-grid">
                <div class="card">
                    <h3 class="section-title"><i class="fa-solid fa-user-gear" aria-hidden="true"></i> Update Profile</h3>
                    <form method="POST" enctype="multipart/form-data">
                        <?php echo csrf_field(); ?>
                        <div style="text-align: center; margin-bottom: 20px;">
                            <img src="<?php echo (!empty($admin['profile_pic'])) ? $admin['profile_pic'] : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'; ?>" id="picDisplay" class="img-preview" alt="Current profile picture">
                            <br><input type="file" name="profile_pic" accept="image/*" aria-label="Choose profile picture" onchange="document.getElementById('picDisplay').src = window.URL.createObjectURL(this.files[0])">
                        </div>
                        <div class="form-group"><label for="pf-fullname">Full Name</label><input type="text" id="pf-fullname" name="full_name" value="<?php echo htmlspecialchars($admin['full_name']); ?>" autocomplete="name" required></div>
                        <div class="form-group"><label for="pf-email">Email</label><input type="email" id="pf-email" name="email" value="<?php echo htmlspecialchars($admin['email']); ?>" autocomplete="email" required></div>
                        <?php if (isset($admin['institutional_email'])): ?>
                        <div class="form-group"><label for="pf-instemail">Institutional Email</label><input type="email" id="pf-instemail" name="institutional_email" value="<?php echo htmlspecialchars($admin['institutional_email'] ?? ''); ?>" autocomplete="email"></div>
                        <?php endif; ?>
                        <div class="form-group"><label for="pf-phone">Phone</label><input type="tel" id="pf-phone" name="phone" value="<?php echo htmlspecialchars($admin['phone'] ?? ''); ?>" autocomplete="tel"></div>
                        <div class="form-group"><label for="pf-password">New Password</label><input type="password" id="pf-password" name="password" placeholder="Leave blank to keep current" autocomplete="new-password"></div>
                        <button type="submit" name="update_profile" class="update-btn">Save Changes</button>
                    </form>
                </div>

                <div class="card">
                    <h3 class="section-title"><i class="fa-solid fa-clock" aria-hidden="true"></i> Attendance Time Limits</h3>
                    <form method="POST">
                        <?php echo csrf_field(); ?>
                        <?php
                        $time_settings = ['timein_start' => '07:00', 'late_time' => '08:00', 'timeout_start' => '15:00'];
                        if (file_exists('time_settings.json')) {
                            $time_settings = array_merge($time_settings, json_decode(file_get_contents('time_settings.json'), true));
                        }
                        ?>
                        <div class="form-group">
                            <label for="ts-timein">Minimum Time-In Allowed</label>
                            <input type="time" id="ts-timein" name="timein_start" value="<?php echo htmlspecialchars($time_settings['timein_start']); ?>" required>
                            <small>Students cannot time in before this time.</small>
                        </div>
                        <div class="form-group">
                            <label for="ts-late">Mark as "Late" After (Time In)</label>
                            <input type="time" id="ts-late" name="late_time" value="<?php echo htmlspecialchars($time_settings['late_time']); ?>" required>
                            <small>Students arriving after this time are marked as Late.</small>
                        </div>
                        <div class="form-group">
                            <label for="ts-timeout">Minimum Time-Out Allowed</label>
                            <input type="time" id="ts-timeout" name="timeout_start" value="<?php echo htmlspecialchars($time_settings['timeout_start']); ?>" required>
                            <small>Prevents accidental double-taps by rejecting Time Out before this time.</small>
                        </div>
                        <button type="submit" name="update_time_settings" class="update-btn" style="background: #10b981;">Save Time Settings</button>
                    </form>
                </div>
            </div>

            <?php if ($admin_role === 'Admin' && $pending_result): ?>
            <div class="card" style="margin-top: 25px;">
                <h3 class="section-title" style="color: var(--warning);"><i class="fa-solid fa-user-clock" aria-hidden="true"></i> Pending Approvals</h3>
                <div class="table-wrapper" tabindex="0" role="region" aria-label="Pending approval requests">
                    <table style="width:100%; border-collapse: collapse;">
                        <thead>
                            <tr style="text-align:left; color:var(--text-muted); font-size:12px; border-bottom:2px solid var(--border);">
                                <th scope="col" style="padding:10px;">Name</th>
                                <th scope="col" style="padding:10px;">Email</th>
                                <th scope="col" style="padding:10px;">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php if ($pending_result->num_rows > 0): while($row = $pending_result->fetch_assoc()): ?>
                                <tr style="border-bottom: 1px solid var(--border);">
                                    <td style="padding:15px;"><strong><?php echo htmlspecialchars($row['full_name']); ?></strong></td>
                                    <td style="padding:15px;"><?php echo htmlspecialchars($row['email']); ?></td>
                                    <td style="padding:15px;">
                                        <form method="POST" style="display:inline;" class="pending-action-form">
                                            <?php echo csrf_field(); ?>
                                            <input type="hidden" name="target_user_id" value="<?php echo $row['id']; ?>">
                                            <input type="hidden" name="action_user" value="1">
                                            <button type="submit" name="action_type" value="approve" class="btn-approve">Approve</button>
                                            <button type="submit" name="action_type" value="decline" class="btn-decline" data-confirm="Are you sure you want to decline this request?">Decline</button>
                                        </form>
                                    </td>
                                </tr>
                            <?php endwhile; else: ?>
                                <tr><td colspan="3" style="text-align:center; padding:30px; color:var(--text-muted);">No pending requests.</td></tr>
                            <?php endif; ?>
                        </tbody>
                    </table>
                </div>
            </div>
            <?php endif; ?>
        </div>
    </div>

    <script>
        // Modern confirm dialog for destructive actions (replaces window.confirm)
        document.querySelectorAll('button[data-confirm]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                var form = btn.form;
                appConfirm({
                    title: 'Decline request?',
                    message: btn.getAttribute('data-confirm'),
                    confirmText: 'Decline',
                    danger: true
                }).then(function (ok) { if (ok && form) form.submit(); });
            });
        });
        // Kini nga script mo-run lang kausa base sa session
        <?php if(!empty($alert_script)) echo $alert_script; ?>
    </script>

    <?php include 'chat_widget.php'; ?>
</body>
</html>

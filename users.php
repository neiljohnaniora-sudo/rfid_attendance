<?php 
session_start();

// 1. I-check kung naka-login ba (Kini gyud dapat ang mag-una)
if (!isset($_SESSION['admin_id'])) {
    header("Location: index.php");
    exit();
}

require 'connection.php';
require_once 'csrf.php';

$display_role = $_SESSION['admin_role'] ?? 'Staff';
$valid_grades = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];

// --- 1. DELETE LOGIC (POST + CSRF; state-changing GET removed) ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['delete_id'])) {
    csrf_verify();
    if ($display_role !== 'Admin') { http_response_code(403); exit('Forbidden'); }
    $id = (int) $_POST['delete_id'];
    $stmt = $conn->prepare("DELETE FROM admins WHERE id = ?");
    $stmt->bind_param("i", $id);
    if ($stmt->execute()) {
        $_SESSION['status_alert'] = 'user_deleted';
    } else {
        $_SESSION['status_alert'] = 'action_failed';
    }
    header("Location: users.php");
    exit();
}

// --- 2. UPDATE LOGIC (EDIT) ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['update_user'])) {
    csrf_verify();
    if ($display_role !== 'Admin') { http_response_code(403); exit('Forbidden'); }
    $id = filter_var($_POST['user_id'] ?? null, FILTER_VALIDATE_INT);
    $full_name = trim((string) ($_POST['full_name'] ?? ''));
    $role = (string) ($_POST['role'] ?? '');
    $assigned_grade = trim((string) ($_POST['assigned_grade'] ?? ''));
    $status = (string) ($_POST['status'] ?? '');

    // Check which columns exist
    $col_check = $conn->query("SHOW COLUMNS FROM admins");
    $existing_cols = [];
    if ($col_check) while ($c = $col_check->fetch_assoc()) $existing_cols[] = $c['Field'];

    if (!$id || $full_name === '' || !in_array($role, ['Admin', 'Teacher'], true) || !in_array($status, ['Active', 'Approved', 'Pending'], true)) {
        $_SESSION['status_alert'] = 'invalid_account';
        header("Location: users.php");
        exit();
    }
    if ($role === 'Teacher' && !in_array($assigned_grade, $valid_grades, true)) {
        $_SESSION['status_alert'] = 'assignment_required';
        header("Location: users.php");
        exit();
    }
    if ($role === 'Teacher' && !in_array('assigned_grade', $existing_cols, true)) {
        $_SESSION['status_alert'] = 'assignment_schema_missing';
        header("Location: users.php");
        exit();
    }

    $previous_role = '';
    $previous_grade = '';
    $previous_sql = in_array('assigned_grade', $existing_cols, true)
        ? 'SELECT role, assigned_grade FROM admins WHERE id = ?'
        : 'SELECT role FROM admins WHERE id = ?';
    $previous_stmt = $conn->prepare($previous_sql);
    if ($previous_stmt) {
        $previous_stmt->bind_param('i', $id);
        if ($previous_stmt->execute()) {
            $previous_result = $previous_stmt->get_result();
            $previous_user = $previous_result ? $previous_result->fetch_assoc() : null;
            if ($previous_user) {
                $previous_role = (string) ($previous_user['role'] ?? '');
                $previous_grade = (string) ($previous_user['assigned_grade'] ?? '');
            }
        }
        $previous_stmt->close();
    }

    // Build UPDATE dynamically
    $sets = ['full_name=?', 'role=?', 'status=?'];
    $params = [$full_name, $role, $status];
    $types = 'sss';
    if (in_array('assigned_grade', $existing_cols, true)) {
        $sets[] = 'assigned_grade=?';
        $params[] = $role === 'Teacher' ? $assigned_grade : null;
        $types .= 's';
    }

    if (in_array('institutional_email', $existing_cols) && isset($_POST['institutional_email'])) {
        $sets[] = 'institutional_email=?'; $params[] = $_POST['institutional_email']; $types .= 's';
    }
    if (!empty($_POST['password'])) {
        $sets[] = 'password=?'; $params[] = password_hash($_POST['password'], PASSWORD_DEFAULT); $types .= 's';
    }

    $sets_str = implode(', ', $sets);
    $params[] = $id; $types .= 'i';
    $stmt = $conn->prepare("UPDATE admins SET $sets_str WHERE id=?");
    if ($stmt) {
        $stmt->bind_param($types, ...$params);
    }
    $updated = $stmt && $stmt->execute();
    $new_grade = $role === 'Teacher' ? $assigned_grade : '';
    $assignment_changed = $previous_role !== '' && ($previous_role !== $role || $previous_grade !== $new_grade);
    $_SESSION['status_alert'] = $updated ? ($assignment_changed ? 'assignment_updated' : 'user_updated') : 'action_failed';
    header("Location: users.php");
    exit();
}

// --- 3. ADD LOGIC ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['save_user'])) {
    csrf_verify();
    if ($display_role !== 'Admin') { http_response_code(403); exit('Forbidden'); }
    $full_name = trim((string) ($_POST['full_name'] ?? ''));
    $plain_password = (string) ($_POST['password'] ?? '');
    $role = (string) ($_POST['role'] ?? '');
    $assigned_grade = trim((string) ($_POST['assigned_grade'] ?? ''));
    $status = 'Active';

    // Check which columns exist
    $col_check = $conn->query("SHOW COLUMNS FROM admins");
    $existing_cols = [];
    if ($col_check) while ($c = $col_check->fetch_assoc()) $existing_cols[] = $c['Field'];

    if ($full_name === '' || $plain_password === '' || !in_array($role, ['Admin', 'Teacher'], true)) {
        $_SESSION['status_alert'] = 'invalid_account';
        header("Location: users.php");
        exit();
    }
    if ($role === 'Teacher' && !in_array($assigned_grade, $valid_grades, true)) {
        $_SESSION['status_alert'] = 'assignment_required';
        header("Location: users.php");
        exit();
    }
    if ($role === 'Teacher' && !in_array('assigned_grade', $existing_cols, true)) {
        $_SESSION['status_alert'] = 'assignment_schema_missing';
        header("Location: users.php");
        exit();
    }
    $password = password_hash($plain_password, PASSWORD_DEFAULT);

    $columns = ['full_name', 'password', 'role', 'status'];
    $values  = [$full_name, $password, $role, $status];
    $types   = 'ssss';

    if (in_array('username', $existing_cols) && isset($_POST['username'])) {
        $columns[] = 'username'; $values[] = $_POST['username']; $types .= 's';
    }
    if (in_array('assigned_grade', $existing_cols, true)) {
        $columns[] = 'assigned_grade'; $values[] = $role === 'Teacher' ? $assigned_grade : null; $types .= 's';
    }
    if (in_array('institutional_email', $existing_cols) && isset($_POST['institutional_email'])) {
        $columns[] = 'institutional_email'; $values[] = $_POST['institutional_email']; $types .= 's';
    }

    $placeholders = implode(',', array_fill(0, count($columns), '?'));
    $col_list = implode(', ', $columns);
    $stmt = $conn->prepare("INSERT INTO admins ($col_list) VALUES ($placeholders)");
    if ($stmt) {
        $stmt->bind_param($types, ...$values);
    }
    $_SESSION['status_alert'] = ($stmt && $stmt->execute()) ? 'user_created' : 'action_failed';
    header("Location: users.php");
    exit();
}

// --- SESSION ALERT (modern toasts) ---
$alert_script = '';
if (isset($_SESSION['status_alert'])) {
    $toasts = [
        'user_deleted'  => ['title' => 'Deleted', 'msg' => 'User has been removed.', 'type' => 'success'],
        'user_updated'  => ['title' => 'Updated', 'msg' => 'User details updated.', 'type' => 'success'],
        'assignment_updated' => ['title' => 'Teacher assignment updated', 'msg' => 'The grade assignment is saved. Ask the teacher to sign in again so their access updates.', 'type' => 'success'],
        'user_created'  => ['title' => 'Created', 'msg' => 'New user added successfully.', 'type' => 'success'],
        'action_failed' => ['title' => 'Failed',   'msg' => 'The action could not be completed.', 'type' => 'error'],
        'assignment_required' => ['title' => 'Choose a grade', 'msg' => 'Select a grade for every Teacher account.', 'type' => 'error'],
        'assignment_schema_missing' => ['title' => 'Database update needed', 'msg' => 'Run migrate_students.php to add the teacher grade assignment field.', 'type' => 'error'],
        'invalid_account' => ['title' => 'Check account details', 'msg' => 'Enter a name and choose a valid role and status.', 'type' => 'error'],
    ];
    $k = $_SESSION['status_alert'];
    unset($_SESSION['status_alert']);
    if (isset($toasts[$k])) {
        $t = $toasts[$k];
        $alert_script = "document.addEventListener('DOMContentLoaded',function(){appToast("
            . json_encode($t['msg']) . ",{title:" . json_encode($t['title']) . ",type:" . json_encode($t['type']) . "});});";
    }
}
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <script>try{document.querySelector('meta[name="color-scheme"]').content=localStorage.getItem("color-scheme")??"light dark"}catch(e){}</script>
    <title>User Accounts - Smart Attendance</title>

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
    @media (max-width: 768px) {
        .users-header {
            flex-direction: column;
            align-items: flex-start !important;
            gap: 15px;
        }
        .users-header button {
            width: 100%;
            justify-content: center;
        }
        /* --- Responsive Table to Cards for Mobile --- */
        .table-container {
            border: none !important;
            box-shadow: none !important;
            background: transparent !important;
            overflow: visible !important;
        }
        table { border: none; }
        thead { display: none; }
        tr {
            display: block;
            background: var(--surface);
            margin-bottom: 15px;
            border-radius: 15px;
            box-shadow: var(--shadow-sm);
            border: 1px solid var(--border);
            padding: 10px;
        }
        td {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px 10px !important;
            border-bottom: 1px solid var(--border) !important;
        }
        td:last-child {
            border-bottom: none !important;
            justify-content: center;
            gap: 20px;
        }
        td::before {
            content: attr(data-label);
            font-weight: 700;
            color: var(--text-muted);
            font-size: 11px;
            text-transform: uppercase;
        }
        td:first-child::before { display: none; }
        td:last-child::before { display: none; }

        .modal-box {
            width: 90% !important;
            margin: 20% auto !important;
        }
    }
</style>
</head>
<body style="background-color: var(--bg); margin: 0; font-family: 'Inter', sans-serif;">

<?php include 'sidebar.php'; ?>

<div class="main-content" style="padding: 30px; font-family: 'Inter', sans-serif; background-color: var(--bg); min-height: 100vh;">
    <div class="users-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px;">
        <div>
            <h2 style="color: var(--brand-text); font-weight: 800; font-size: 26px; margin: 0;">User Accounts</h2>
            <p style="color: var(--text-muted); font-size: 14px;">Assign each Teacher account to a grade. Active assignments appear on the matching Student Records page; teachers should sign in again after a grade change.</p>
        </div>
        <button onclick="openAddModal()" style="background: #2563eb; color: white; border: none; padding: 12px 24px; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px; min-height: 44px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.2);">
            <i class="fa-solid fa-user-plus" aria-hidden="true"></i> Add New Account
        </button>
    </div>

    <div class="table-container" id="user-accounts" style="background: var(--surface); border-radius: 20px; box-shadow: var(--shadow-sm); border: 1px solid var(--border);">
        <table style="width: 100%; border-collapse: collapse; text-align: left;">
            <thead style="background: var(--table-head-bg); color: var(--text-muted); text-transform: uppercase; font-size: 11px; letter-spacing: 1px; border-bottom: 2px solid var(--border); white-space: nowrap;">
                <tr>
                    <th scope="col" style="padding: 20px;">Name & ID</th>
                    <th scope="col" style="padding: 20px;">Username</th>
                    <th scope="col" style="padding: 20px;">Account Role</th>
                    <th scope="col" style="padding: 20px;">Assigned Grade</th>
                    <th scope="col" style="padding: 20px;">Status</th>
                    <th scope="col" style="padding: 20px; text-align: center;">Actions</th>
                </tr>
            </thead>
            <tbody style="color: var(--text); font-size: 14px;">
                <?php
                $result = $conn->query("SELECT * FROM admins ORDER BY id DESC");
                while($row = $result->fetch_assoc()):
                    $p_pic = (!empty($row['profile_pic'])) ? $row['profile_pic'] : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png';
                ?>
                <tr style="border-bottom: 1px solid var(--border); transition: 0.2s;">
                    <td data-label="Name & ID" style="padding: 15px 20px; display: flex; align-items: center; gap: 15px; border-bottom: none !important;">
                        <img src="<?php echo $p_pic; ?>" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;" alt="">
                        <div>
                            <div style="font-weight: 700; color: var(--brand-text);"><?php echo htmlspecialchars($row['full_name']); ?></div>
                            <div style="font-size: 11px; color: var(--text-muted);">ID: #<?php echo str_pad($row['id'], 3, '0', STR_PAD_LEFT); ?></div>
                        </div>
                    </td>
                    <td data-label="Username" style="padding: 15px 20px; color: var(--text-muted); font-family: 'Courier New', monospace;"><?php echo htmlspecialchars($row['username'] ?? '---'); ?></td>
                    <td data-label="Account Role" style="padding: 15px 20px;">
                        <span class="pill pill--neutral" style="background: var(--brand-soft); color: var(--brand-text);"><?php echo htmlspecialchars($row['role']); ?></span>
                    </td>
                    <td data-label="Assigned Grade" style="padding: 15px 20px; color: var(--text-muted); font-weight: 600;">
                        <?php echo !empty($row['assigned_grade']) ? htmlspecialchars($row['assigned_grade']) : 'N/A'; ?>
                    </td>
                    <td data-label="Status" style="padding: 15px 20px;">
                        <?php if ($row['status'] === 'Active' || $row['status'] === 'Approved'): ?>
                            <span class="pill pill--success">Active</span>
                        <?php else: ?>
                            <span class="pill pill--warning">Pending</span>
                        <?php endif; ?>
                    </td>
                    <td data-label="Actions" style="padding: 15px 20px; text-align: center;">
                        <button onclick='openEditModal(<?php echo json_encode($row); ?>)' style="color: #3b82f6; background: none; border: none; cursor: pointer; margin-right: 15px; font-size: 16px; min-width: 40px; min-height: 40px;" aria-label="Edit <?php echo htmlspecialchars($row['full_name']); ?>"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
                        <button onclick="confirmDelete(<?php echo $row['id']; ?>)" style="color: #ef4444; background: none; border: none; cursor: pointer; font-size: 16px; min-width: 40px; min-height: 40px;" aria-label="Delete <?php echo htmlspecialchars($row['full_name']); ?>"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
                    </td>
                </tr>
                <?php endwhile; ?>
            </tbody>
        </table>
    </div>
</div>

<div id="addModal" style="display:none; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); backdrop-filter: blur(5px);">
    <div class="modal-box" style="background: var(--surface); color: var(--text); width: 400px; margin: 5% auto; padding: 30px; border-radius: 20px; border: 1px solid var(--border); box-shadow: var(--shadow-lg);">
        <h3 style="color: var(--brand-text); margin-top: 0;">Add New Account</h3>
        <form method="POST">
            <?php echo csrf_field(); ?>
            <label for="add-fullname" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Full Name</label>
            <input type="text" id="add-fullname" name="full_name" autocomplete="name" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);" required>
            <label for="add-instemail" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Institutional Email</label>
            <input type="email" id="add-instemail" name="institutional_email" autocomplete="email" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
            <label for="add-username" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Username</label>
            <input type="text" id="add-username" name="username" autocomplete="username" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);" required>
            <label for="add-password" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Password</label>
            <input type="password" id="add-password" name="password" autocomplete="new-password" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);" required>
            
            <label for="add_role" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Account Role</label>
            <select name="role" id="add_role" onchange="toggleAddGrade()" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
                <option value="Admin">Admin</option>
                <option value="Teacher">Teacher</option>
            </select>
            
            <div id="add_grade_div" style="display: none;">
                <label for="add_grade" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Assigned Grade</label>
                <select name="assigned_grade" id="add_grade" style="width: 100%; padding: 12px; margin-bottom: 20px; border-radius: 10px; border: 1px solid var(--border);">
                    <option value="">Select Grade...</option>
                    <option value="Grade 1">Grade 1</option>
                    <option value="Grade 2">Grade 2</option>
                    <option value="Grade 3">Grade 3</option>
                    <option value="Grade 4">Grade 4</option>
                    <option value="Grade 5">Grade 5</option>
                    <option value="Grade 6">Grade 6</option>
                </select>
                <small style="display:block;color:var(--text-muted);font-size:11px;margin:-12px 0 14px;">This teacher will manage student records for the selected grade.</small>
            </div>

            <button type="submit" name="save_user" style="width: 100%; background: #2563eb; color: white; border: none; padding: 12px; border-radius: 10px; font-weight: 600; cursor: pointer; margin-top: 10px; min-height: 44px;">Save Account</button>
            <button type="button" onclick="closeAddModal()" style="width: 100%; margin-top: 10px; background: none; border: none; color: var(--text-muted); cursor: pointer; min-height: 44px;">Cancel</button>
        </form>
    </div>
</div>

<div id="editModal" style="display:none; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); backdrop-filter: blur(5px);">
    <div class="modal-box" style="background: var(--surface); color: var(--text); width: 400px; margin: 10% auto; padding: 30px; border-radius: 20px; border: 1px solid var(--border); box-shadow: var(--shadow-lg);">
        <h3 style="color: var(--brand-text); margin-top: 0;">Edit User Details</h3>
        <form method="POST">
            <?php echo csrf_field(); ?>
            <input type="hidden" name="user_id" id="edit_id">
            
            <label for="edit_name" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Full Name</label>
            <input type="text" name="full_name" id="edit_name" autocomplete="name" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);" required>
            
            <label for="edit_inst_email" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Institutional Email</label>
            <input type="email" name="institutional_email" id="edit_inst_email" autocomplete="email" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
            
            <label for="edit_role" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Account Role</label>
            <select name="role" id="edit_role" onchange="toggleEditGrade()" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
                <option value="Admin">Admin</option>
                <option value="Teacher">Teacher</option>
            </select>
            
            <div id="edit_grade_div" style="display: none;">
                <label for="edit_grade" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Assigned Grade</label>
                <select name="assigned_grade" id="edit_grade" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
                    <option value="">Select Grade...</option>
                    <option value="Grade 1">Grade 1</option>
                    <option value="Grade 2">Grade 2</option>
                    <option value="Grade 3">Grade 3</option>
                    <option value="Grade 4">Grade 4</option>
                    <option value="Grade 5">Grade 5</option>
                    <option value="Grade 6">Grade 6</option>
                </select>
                <small style="display:block;color:var(--text-muted);font-size:11px;margin:-5px 0 14px;">Changing this updates the grade shown in Student Records and the teacher's access scope.</small>
            </div>
            
            <label for="edit_password" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">New Password</label>
            <input type="password" name="password" id="edit_password" placeholder="Leave blank to keep current password" autocomplete="new-password" style="width: 100%; padding: 12px; margin-bottom: 12px; border-radius: 10px; border: 1px solid var(--border);">
            
            <label for="edit_status" style="font-size: 12px; color: var(--text-muted); margin-bottom: 5px; display: block;">Status</label>
            <select name="status" id="edit_status" style="width: 100%; padding: 12px; margin-bottom: 20px; border-radius: 10px; border: 1px solid var(--border);">
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
            </select>
            
            <button type="submit" name="update_user" style="width: 100%; background: #2563eb; color: white; border: none; padding: 12px; border-radius: 10px; font-weight: 600; cursor: pointer; min-height: 44px;">Update Account</button>
            <button type="button" onclick="closeEditModal()" style="width: 100%; margin-top: 10px; background: none; border: none; color: var(--text-muted); cursor: pointer; min-height: 44px;">Cancel</button>
        </form>
    </div>
</div>

<script>
// CSRF token for JS-initiated delete (POST)
var CSRF_TOKEN = <?php echo json_encode(csrf_token()); ?>;

// Logic para mo-tago/pakita sa Assigned Grade dropdown kung Teacher i-select
function toggleAddGrade() {
    var role = document.getElementById('add_role').value;
    document.getElementById('add_grade_div').style.display = (role === 'Teacher') ? 'block' : 'none';
    document.getElementById('add_grade').required = (role === 'Teacher');
    document.getElementById('add_grade').disabled = (role !== 'Teacher');
}

function toggleEditGrade() {
    var role = document.getElementById('edit_role').value;
    document.getElementById('edit_grade_div').style.display = (role === 'Teacher') ? 'block' : 'none';
    document.getElementById('edit_grade').required = (role === 'Teacher');
    document.getElementById('edit_grade').disabled = (role !== 'Teacher');
}

function openAddModal() { 
    document.getElementById('addModal').style.display = 'block'; 
    document.getElementById('add-fullname').focus();
    toggleAddGrade(); // Initialize state
}

function closeAddModal() { 
    document.getElementById('addModal').style.display = 'none'; 
}

function openEditModal(user) {
    document.getElementById('edit_id').value = user.id;
    document.getElementById('edit_name').value = user.full_name;
    document.getElementById('edit_inst_email').value = user.institutional_email ? user.institutional_email : '';
    document.getElementById('edit_role').value = user.role;
    
    // I-set ang grade kung naa
    if (user.assigned_grade) {
        document.getElementById('edit_grade').value = user.assigned_grade;
    } else {
        document.getElementById('edit_grade').value = "";
    }
    
    document.getElementById('edit_password').value = ""; // Clear ang password field kada open
    document.getElementById('edit_status').value = user.status;
    document.getElementById('editModal').style.display = 'block';
    document.getElementById('edit_name').focus();
    
    toggleEditGrade(); // Ipakita ang dropdown kung teacher siya
}

function closeEditModal() { 
    document.getElementById('editModal').style.display = 'none'; 
}

function confirmDelete(id) {
    appConfirm({
        title: 'Are you sure?',
        message: "You won't be able to revert this!",
        confirmText: 'Yes, delete it!',
        danger: true
    }).then(function (ok) {
        if (!ok) return;
        var form = document.createElement('form');
        form.method = 'POST';
        form.innerHTML = '<input type="hidden" name="delete_id" value="' + id + '">' +
                         '<input type="hidden" name="csrf_token" value="' + CSRF_TOKEN + '">';
        document.body.appendChild(form);
        form.submit();
    });
}
</script>
<?php if(!empty($alert_script)) echo '<script>' . $alert_script . '</script>'; ?>

<?php include 'chat_widget.php'; ?>
</body>
</html>

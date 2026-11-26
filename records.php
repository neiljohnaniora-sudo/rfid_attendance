<?php
session_start(); // Kinahanglan gyud mag-una ni

// 1. I-check kung wala ba maka-login ang user
if (!isset($_SESSION['admin_id'])) {
    header("Location: index.php");
    exit();
}

require 'connection.php'; // I-require ang connection human sa session check
require_once 'csrf.php';
$admin_role = $_SESSION['admin_role'] ?? '';
$assigned_grade = $_SESSION['assigned_grade'] ?? '';
$grade_names = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
$can_manage_students = $admin_role === 'Admin'
    || ($admin_role === 'Teacher' && in_array($assigned_grade, $grade_names, true));

function records_teacher_scope_allows(mysqli $conn, int $student_id, string $admin_role, string $assigned_grade, array $grade_names): bool
{
    if ($admin_role !== 'Teacher')
        return $admin_role === 'Admin';
    if (!in_array($assigned_grade, $grade_names, true))
        return false;

    $stmt = $conn->prepare('SELECT grade FROM students WHERE id = ? LIMIT 1');
    if (!$stmt)
        return false;
    $stmt->bind_param('i', $student_id);
    if (!$stmt->execute()) {
        $stmt->close();
        return false;
    }
    $result = $stmt->get_result();
    $student = $result ? $result->fetch_assoc() : null;
    $stmt->close();
    return $student && hash_equals($assigned_grade, (string) $student['grade']);
}

// --- PHP LOGIC: EDIT STUDENT ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['edit_student'])) {
    csrf_verify();
    $id = filter_var($_POST['student_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || !records_teacher_scope_allows($conn, (int) $id, $admin_role, $assigned_grade, $grade_names)) {
        http_response_code(403);
        exit('You are not allowed to edit this student.');
    }
    $name = $_POST['name'];
    $grade = $admin_role === 'Teacher' ? $assigned_grade : ($_POST['grade'] ?? '');
    $status = $_POST['status'];
    $guardian_email = $_POST['guardian_email'] ?? '';
    $lrn = $_POST['lrn'] ?? '';
    $gender = $_POST['gender'] ?? '';
    $birthdate = $_POST['birthdate'] ?? null;
    $address = $_POST['address'] ?? '';
    $guardian_name = $_POST['guardian_name'] ?? '';
    $guardian_phone = $_POST['guardian_phone'] ?? '';
    $section = $_POST['section'] ?? '';

    // Handle student photo upload
    $photo_path = null;
    if (isset($_FILES['student_photo']) && $_FILES['student_photo']['error'] == 0) {
        $upload_dir = "uploads/students/";
        if (!is_dir($upload_dir))
            mkdir($upload_dir, 0777, true);
        $ext = strtolower(pathinfo($_FILES['student_photo']['name'], PATHINFO_EXTENSION));
        $photo_name = "student_" . $id . "_" . time() . "." . $ext;
        if (move_uploaded_file($_FILES['student_photo']['tmp_name'], $upload_dir . $photo_name)) {
            $photo_path = $upload_dir . $photo_name;
        }
    }

    if ($photo_path) {
        $sql = "UPDATE students SET name=?, grade=?, status=?, guardian_email=?, lrn=?, gender=?, birthdate=?, address=?, guardian_name=?, guardian_phone=?, section=?, photo=? WHERE id=?";
        $stmt = $conn->prepare($sql);
        $stmt->bind_param("ssssssssssssi", $name, $grade, $status, $guardian_email, $lrn, $gender, $birthdate, $address, $guardian_name, $guardian_phone, $section, $photo_path, $id);
    } else {
        $sql = "UPDATE students SET name=?, grade=?, status=?, guardian_email=?, lrn=?, gender=?, birthdate=?, address=?, guardian_name=?, guardian_phone=?, section=? WHERE id=?";
        $stmt = $conn->prepare($sql);
        $stmt->bind_param("sssssssssssi", $name, $grade, $status, $guardian_email, $lrn, $gender, $birthdate, $address, $guardian_name, $guardian_phone, $section, $id);
    }

    if ($stmt->execute()) {
        $_SESSION['status_alert'] = 'Student details updated.';
        $_SESSION['status_alert_type'] = 'success';
    } else {
        $_SESSION['status_alert'] = 'Could not update student: ' . $conn->error;
        $_SESSION['status_alert_type'] = 'error';
    }
    header("Location: records.php");
    exit();
}

// --- PHP LOGIC: ADD STUDENT ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['add_student'])) {
    csrf_verify();
    if (!$can_manage_students) {
        http_response_code(403);
        exit('Your account must be assigned to a grade before adding students.');
    }
    $rfid = $_POST['rfid'];
    $name = $_POST['name'];
    $grade = $admin_role === 'Teacher' ? $assigned_grade : ($_POST['grade'] ?? '');
    $status = 'Active';
    $guardian_email = $_POST['guardian_email'] ?? '';
    $lrn = $_POST['lrn'] ?? '';
    $gender = $_POST['gender'] ?? '';
    $birthdate = $_POST['birthdate'] ?? null;
    $address = $_POST['address'] ?? '';
    $guardian_name = $_POST['guardian_name'] ?? '';
    $guardian_phone = $_POST['guardian_phone'] ?? '';
    $section = $_POST['section'] ?? '';

    // Handle student photo upload
    $photo_path = '';
    if (isset($_FILES['student_photo']) && $_FILES['student_photo']['error'] == 0) {
        $upload_dir = "uploads/students/";
        if (!is_dir($upload_dir))
            mkdir($upload_dir, 0777, true);
        $ext = strtolower(pathinfo($_FILES['student_photo']['name'], PATHINFO_EXTENSION));
        $photo_name = "student_" . time() . "_" . mt_rand(1000, 9999) . "." . $ext;
        if (move_uploaded_file($_FILES['student_photo']['tmp_name'], $upload_dir . $photo_name)) {
            $photo_path = $upload_dir . $photo_name;
        }
    }

    $sql = "INSERT INTO students (rfid, name, grade, status, guardian_email, lrn, gender, birthdate, address, guardian_name, guardian_phone, section, photo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("sssssssssssss", $rfid, $name, $grade, $status, $guardian_email, $lrn, $gender, $birthdate, $address, $guardian_name, $guardian_phone, $section, $photo_path);
    if ($stmt->execute()) {
        $_SESSION['status_alert'] = 'Student added.';
        $_SESSION['status_alert_type'] = 'success';
    } else {
        $_SESSION['status_alert'] = 'RFID already exists or invalid data.';
        $_SESSION['status_alert_type'] = 'error';
    }
    header("Location: records.php");
    exit();
}

// --- PHP LOGIC: DELETE STUDENT (PABILIN) ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['delete_id'])) {
    csrf_verify();
    $delete_id = filter_var($_POST['delete_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$delete_id || !records_teacher_scope_allows($conn, (int) $delete_id, $admin_role, $assigned_grade, $grade_names)) {
        http_response_code(403);
        exit('You are not allowed to delete this student.');
    }
    $stmt = $conn->prepare("DELETE FROM students WHERE id = ?");
    $stmt->bind_param("i", $delete_id);
    $stmt->execute();
    header("Location: records.php");
    exit();
}

// --- PHP LOGIC: FETCH DATA (GIBUTANGAN UG FILTER) ---
$teacher_assignments = array_fill_keys($grade_names, []);

// Read active teacher assignments from the existing admins.assigned_grade field.
$admin_columns_result = $conn->query('SHOW COLUMNS FROM admins');
$admin_columns = [];
if ($admin_columns_result) {
    while ($column = $admin_columns_result->fetch_assoc())
        $admin_columns[] = $column['Field'];
}
$assignment_columns = ['full_name', 'role', 'assigned_grade'];
if (count(array_intersect($assignment_columns, $admin_columns)) === count($assignment_columns)) {
    $status_select = in_array('status', $admin_columns, true) ? ', status' : '';
    $teacher_result = $conn->query("SELECT full_name, assigned_grade{$status_select} FROM admins
                                    WHERE role = 'Teacher'
                                      AND assigned_grade IS NOT NULL AND assigned_grade <> ''
                                    ORDER BY full_name ASC");
    if ($teacher_result) {
        while ($teacher = $teacher_result->fetch_assoc()) {
            $teacher_grade = (string) $teacher['assigned_grade'];
            if (isset($teacher_assignments[$teacher_grade])) {
                $teacher_assignments[$teacher_grade][] = [
                    'name' => (string) $teacher['full_name'],
                    'status' => (string) ($teacher['status'] ?? 'Assigned'),
                ];
            }
        }
    }
}

// I-set ang pagination limit: 10 para sa Teacher, 3 para sa Admin
$limit_per_page = ($admin_role === 'Teacher') ? 10 : 3;
$student_result = false;
$student_stmt = null;

if ($admin_role === 'Teacher') {
    // Teachers see only the grade assigned by the Admin; missing assignments fail closed.
    $students_by_grade = in_array($assigned_grade, $grade_names, true) ? [$assigned_grade => []] : [];
    if ($students_by_grade) {
        $student_stmt = $conn->prepare('SELECT * FROM students WHERE grade = ? ORDER BY name ASC');
        if ($student_stmt) {
            $student_stmt->bind_param('s', $assigned_grade);
            if ($student_stmt->execute())
                $student_result = $student_stmt->get_result();
        }
    }
} else {
    // Tanan grades i-ready para sa Admin
    $students_by_grade = array_fill_keys($grade_names, []);
    $result = $conn->query("SELECT * FROM students ORDER BY name ASC");
    $student_result = $result;
}

if ($student_result && $student_result->num_rows > 0) {
    while ($row = $student_result->fetch_assoc()) {
        if (array_key_exists($row['grade'], $students_by_grade))
            $students_by_grade[$row['grade']][] = $row;
    }
}
if ($student_stmt)
    $student_stmt->close();

$alert_script = '';
if (isset($_SESSION['status_alert'])) {
    $msg = $_SESSION['status_alert'];
    $type = $_SESSION['status_alert_type'] ?? 'success';
    unset($_SESSION['status_alert'], $_SESSION['status_alert_type']);
    $alert_script = "document.addEventListener('DOMContentLoaded',function(){appToast(" . json_encode($msg) . ",{type:" . json_encode($type) . "});});";
}
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <script>try { document.querySelector('meta[name="color-scheme"]').content = localStorage.getItem("color-scheme") ?? "light dark" } catch (e) { }</script>
    <title>Student Records - Smart RFID Attendance</title>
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
        /* Dugang nga styles para sa Records ra */
        .header-buttons {
            display: flex;
            gap: 10px;
        }

        .btn-primary {
            background-color: #3b82f6;
            color: white;
            border: none;
            padding: 10px 18px;
            border-radius: 8px;
            cursor: pointer;
            font-weight: bold;
            min-height: 44px;
        }

        .btn-success {
            background-color: #10b981;
            color: white;
            border: none;
            padding: 10px 18px;
            border-radius: 8px;
            cursor: pointer;
            font-weight: bold;
            min-height: 44px;
        }

        .grades-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(450px, 1fr));
            gap: 25px;
            align-items: stretch;
        }

        .table-container {
            display: flex;
            flex-direction: column;
            background: var(--surface);
            border-radius: 15px;
            padding: 25px;
            box-shadow: var(--shadow-sm);
            border-top: 5px solid #3b82f6;
            border: 1px solid var(--border);
        }

        .table-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 20px;
        }

        .table-header h2 {
            font-size: 18px;
            color: var(--text-strong);
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .control-input {
            padding: 10px 15px;
            border: 1px solid var(--border);
            border-radius: 10px;
            outline: none;
            width: 200px;
            font-size: 14px;
            background: var(--surface-2);
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        th,
        td {
            padding: 12px 8px;
            text-align: left;
            border-bottom: 1px solid var(--border);
            font-size: 13px;
        }

        th {
            color: var(--text-muted);
            font-size: 12px;
            text-transform: uppercase;
            background: var(--table-head-bg);
            font-weight: 700;
            letter-spacing: 0.5px;
        }

        .badge-active {
            background: var(--success-soft);
            color: var(--success);
            padding: 5px 12px;
            border-radius: 20px;
            font-size: 11px;
            font-weight: bold;
            display: inline-block;
        }

        .badge-inactive {
            background: var(--danger-soft);
            color: var(--danger);
            padding: 5px 12px;
            border-radius: 20px;
            font-size: 11px;
            font-weight: bold;
            display: inline-block;
        }

        .row-actions {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            white-space: nowrap;
        }

        .row-actions button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            min-height: 34px;
            padding: 6px 9px;
            border: 1px solid var(--border);
            border-radius: 8px;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            transition: background .15s ease, border-color .15s ease, transform .15s ease;
        }

        .row-actions button:hover {
            transform: translateY(-1px);
        }

        .btn-edit {
            color: var(--brand-text);
            background: var(--brand-soft);
        }

        .btn-edit:hover {
            border-color: var(--accent);
        }

        .btn-delete {
            color: var(--danger);
            background: var(--danger-soft);
        }

        .btn-delete:hover {
            border-color: var(--danger);
        }

        /* New Pagination Styles */
        .pagination-controls {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-top: 15px;
            margin-top: auto;
            border-top: 1px solid var(--border);
        }

        .page-info {
            font-size: 13px;
            font-weight: 600;
            color: var(--text-muted);
        }

        .page-nav button {
            background: var(--surface-2);
            border: 1px solid var(--border);
            color: var(--text);
            padding: 8px 14px;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 600;
            margin-left: 8px;
            transition: 0.2s;
        }

        .page-nav button:hover:not(:disabled) {
            background: var(--brand-soft);
            border-color: var(--accent);
        }

        .page-nav button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        /* Modal Settings */
        .modal-overlay {
            display: none;
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(15, 23, 42, 0.6);
            z-index: 1050;
            justify-content: center;
            align-items: center;
            backdrop-filter: blur(4px);
            padding: 20px;
            box-sizing: border-box;
        }

        .modal-box {
            background: var(--surface);
            padding: 35px;
            border-radius: 15px;
            width: 100%;
            max-width: 600px;
            box-shadow: var(--shadow);
            max-height: 90vh;
            overflow-y: auto;
        }

        .form-group {
            margin-bottom: 20px;
        }

        .form-group label {
            display: block;
            font-weight: 600;
            margin-bottom: 8px;
            font-size: 14px;
            color: var(--text);
        }

        .form-group input,
        .form-group select {
            width: 100%;
            padding: 12px;
            border: 1px solid var(--border);
            border-radius: 10px;
            background: var(--surface-2);
            outline: none;
        }

        .form-group input:focus {
            border-color: var(--focus);
            background: var(--surface);
        }

        .grade-teacher-assignment {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 9px 12px;
            padding: 12px 14px;
            margin: 0 0 16px;
            border: 1px solid var(--border);
            border-radius: 12px;
            background: var(--bg);
        }

        .grade-teacher-label {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            color: var(--text-muted);
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: .04em;
        }

        .grade-teacher-label i {
            color: var(--accent);
        }

        .grade-teacher-list {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            flex: 1;
        }

        .grade-teacher-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            border-radius: 999px;
            padding: 6px 10px;
            background: var(--brand-soft);
            color: var(--brand-text);
            font-size: 12px;
            font-weight: 700;
        }

        .grade-teacher-status {
            color: var(--text-muted);
            font-size: 10px;
            font-weight: 700;
            text-transform: capitalize;
        }

        .grade-teacher-empty {
            color: var(--text-muted);
            font-size: 12px;
            font-weight: 600;
        }

        .grade-teacher-manage {
            color: var(--accent);
            font-size: 12px;
            font-weight: 800;
            text-decoration: none;
            white-space: nowrap;
        }

        .grade-teacher-manage:hover {
            text-decoration: underline;
        }

        @media (max-width: 768px) {
            .grades-grid {
                grid-template-columns: 1fr;
            }

            .header-buttons {
                margin-top: 15px;
                flex-direction: column;
                width: 100%;
            }

            .header-buttons button {
                width: 100%;
            }

            .top-header {
                flex-direction: column;
                align-items: flex-start !important;
                gap: 15px;
            }

            .table-header {
                flex-direction: column;
                align-items: flex-start;
                gap: 10px;
            }

            .control-input {
                width: 100%;
            }

            .table-container {
                padding: 15px;
                background: transparent;
                border: none;
                box-shadow: none;
                border-top: none;
                overflow: visible;
            }

            .table-header h2 {
                color: var(--brand-text);
                font-size: 20px;
                border-bottom: 2px solid #3b82f6;
                padding-bottom: 5px;
                width: 100%;
            }

            table {
                border: none;
            }

            thead {
                display: none;
            }

            tr {
                display: block;
                background: var(--surface);
                margin-bottom: 15px;
                border-radius: 12px;
                box-shadow: var(--shadow-sm);
                border: 1px solid var(--border);
                padding: 10px;
            }

            td {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px !important;
                border-bottom: 1px solid var(--border);
                text-align: right;
            }

            td:last-child {
                border-bottom: none;
                justify-content: flex-end;
                gap: 15px;
            }

            td::before {
                content: attr(data-label);
                font-weight: 700;
                color: var(--text-muted);
                font-size: 11px;
                text-transform: uppercase;
                margin-right: 15px;
                text-align: left;
            }
        }
    </style>
</head>

<body>

    <?php include 'sidebar.php'; ?>

    <div class="main-content">
        <div class="top-header"
            style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 35px;">
            <div>
                <h1 style="color: var(--text-strong); font-size: 26px; font-weight: 800;">Student Records</h1>
                <p style="color: var(--text-muted); font-size: 14px;">Manage registered students by grade and see each
                    grade's assigned teacher.</p>
            </div>
            <?php if ($can_manage_students): ?>
                <div class="header-buttons">
                    <button class="btn-success" onclick="exportAllToCSV()"><i class="fa-solid fa-file-csv"></i> Download
                        CSV</button>
                    <button class="btn-primary" onclick="openTapModal()" style="background-color: #8b5cf6;"><i
                            class="fa-solid fa-wifi"></i> Tap to Register</button>
                    <button class="btn-primary" onclick="openModal()"><i class="fa-solid fa-plus"></i> Add Student</button>
                </div><?php endif; ?>
        </div>

        <?php if ($admin_role === 'Teacher' && !$students_by_grade): ?>
            <div role="alert"
                style="padding:15px 18px;margin-bottom:20px;border:1px solid var(--warning);border-radius:12px;background:var(--warning-soft);color:var(--text);">
                Your account has no valid grade assignment yet. Please ask an Admin to assign your grade in User Accounts.
            </div>
        <?php endif; ?>

        <div class="grades-grid">
            <?php foreach ($students_by_grade as $grade => $students):
                $grade_id = str_replace(' ', '-', $grade);
                $total = count($students); ?>
                <div class="table-container">
                    <div class="table-header">
                        <h2><i class="fa-solid fa-graduation-cap" style="color:var(--brand-text);"></i>
                            <?php echo $grade; ?></h2>
                        <input type="text" class="control-input" placeholder="Search name..."
                            aria-label="Search students by name"
                            onkeyup="filterTable(this, 'tbody-<?php echo $grade_id; ?>')">
                    </div>

                    <div class="grade-teacher-assignment"
                        aria-label="Teachers assigned to <?php echo htmlspecialchars($grade, ENT_QUOTES, 'UTF-8'); ?>">
                        <span class="grade-teacher-label"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
                            Assigned teacher<?php echo count($teacher_assignments[$grade] ?? []) === 1 ? '' : 's'; ?></span>
                        <div class="grade-teacher-list">
                            <?php if (!empty($teacher_assignments[$grade])):
                                foreach ($teacher_assignments[$grade] as $teacher): ?>
                                    <span class="grade-teacher-chip"><i class="fa-solid fa-user"
                                            aria-hidden="true"></i><?php echo htmlspecialchars($teacher['name'], ENT_QUOTES, 'UTF-8'); ?><span
                                            class="grade-teacher-status"><?php echo htmlspecialchars($teacher['status'], ENT_QUOTES, 'UTF-8'); ?></span></span>
                                <?php endforeach; else: ?>
                                <span class="grade-teacher-empty">No teacher assigned</span>
                            <?php endif; ?>
                        </div>
                        <?php if ($admin_role === 'Admin'): ?><a class="grade-teacher-manage"
                                href="users.php#user-accounts">Manage assignments <i class="fa-solid fa-arrow-right"
                                    aria-hidden="true"></i></a><?php endif; ?>
                    </div>

                    <div class="table-wrapper" tabindex="0" role="region"
                        aria-label="<?php echo htmlspecialchars($grade); ?> student records"
                        style="flex-grow: 1; min-height: 180px;">
                        <table class="data-table" data-grade="<?php echo $grade; ?>" id="table-<?php echo $grade_id; ?>">
                            <thead>
                                <tr>
                                    <th scope="col" style="width: 45px; text-align: center;">Photo</th>
                                    <th scope="col" style="width: 100px;">RFID No.</th>
                                    <th scope="col">Student Name</th>
                                    <th scope="col" style="width: 70px; text-align: center;">Gender</th>
                                    <th scope="col" style="width: 90px; text-align: center;">Section</th>
                                    <th scope="col" style="width: 70px; text-align: center;">Status</th>
                                    <th scope="col" style="width: 140px; text-align: center;">Actions</th>
                                </tr>
                            </thead>
                            <tbody id="tbody-<?php echo $grade_id; ?>">
                                <?php if ($total > 0):
                                    foreach ($students as $index => $row):
                                        $badge_class = ($row['status'] == 'Active') ? 'badge-active' : 'badge-inactive';
                                        ?>
                                        <tr>
                                            <td data-label="Photo" style="text-align: center;">
                                                <img src="<?php echo (!empty($row['photo'])) ? htmlspecialchars($row['photo']) : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'; ?>"
                                                    style="width:34px; height:34px; border-radius:50%; object-fit:cover; border:2px solid var(--border);">
                                            </td>
                                            <td data-label="RFID No." style="font-family: monospace; color: var(--text-muted);">
                                                <?php echo htmlspecialchars($row['rfid']); ?></td>
                                            <td data-label="Student Name">
                                                <strong
                                                    style="color: var(--text-strong);"><?php echo htmlspecialchars($row['name']); ?></strong>
                                                <?php if (!empty($row['lrn'])): ?>
                                                    <br><small style="color:var(--text-muted); font-size:11px;">LRN:
                                                        <?php echo htmlspecialchars($row['lrn']); ?></small>
                                                <?php endif; ?>
                                            </td>
                                            <td data-label="Gender"
                                                style="text-align: center; color: var(--text-muted); font-size: 13px;">
                                                <?php echo htmlspecialchars($row['gender'] ?? '—'); ?></td>
                                            <td data-label="Section"
                                                style="text-align: center; color: var(--text-muted); font-size: 13px;">
                                                <?php echo htmlspecialchars($row['section'] ?? '—'); ?></td>
                                            <td data-label="Status" style="text-align: center;"><span
                                                    class="<?php echo $badge_class; ?>"><?php echo htmlspecialchars($row['status']); ?></span>
                                            </td>
                                            <td data-label="Actions" style="text-align: center; white-space: nowrap;">
                                                <div class="row-actions">
                                                    <?php if ($admin_role === 'Admin' || ($admin_role === 'Teacher' && hash_equals($assigned_grade, (string) $row['grade']))): ?>
                                                        <button type="button" class="btn-edit"
                                                            onclick="openEditStudentModal(<?php echo htmlspecialchars(json_encode($row), ENT_QUOTES, 'UTF-8'); ?>)"
                                                            aria-label="Edit <?php echo htmlspecialchars($row['name'], ENT_QUOTES, 'UTF-8'); ?>">
                                                            <i class="fa-solid fa-pen" aria-hidden="true"></i><span>Edit</span>
                                                        </button>
                                                        <button type="button" class="btn-delete"
                                                            aria-label="Delete <?php echo htmlspecialchars($row['name'], ENT_QUOTES, 'UTF-8'); ?>"
                                                            onclick="confirmDelete(<?php echo (int) $row['id']; ?>)">
                                                            <i class="fa-solid fa-trash-can" aria-hidden="true"></i><span>Delete</span>
                                                        </button>
                                                    <?php else: ?><span class="grade-teacher-empty">View only</span><?php endif; ?>
                                                </div>
                                            </td>
                                        </tr>
                                    <?php endforeach; else: ?>
                                    <tr>
                                        <td colspan="7" style="text-align:center; padding: 30px; color: var(--text-muted);">No
                                            students registered in this grade.</td>
                                    </tr>
                                <?php endif; ?>
                            </tbody>
                        </table>
                    </div>

                    <?php if ($total > $limit_per_page): // Show pagination controls ?>
                        <div class="pagination-controls" id="pagination-<?php echo $grade_id; ?>">
                            <div class="page-info">Page 1 of <?php echo ceil($total / $limit_per_page); ?></div>
                            <div class="page-nav">
                                <button class="prev-btn" disabled>Previous</button>
                                <button class="next-btn">Next</button>
                            </div>
                        </div>
                    <?php endif; ?>
                </div>
            <?php endforeach; ?>
        </div>
    </div>

    <div class="modal-overlay" id="addStudentModal">
        <div class="modal-box" style="max-width: 600px;">
            <h2 style="margin-bottom: 20px; color: var(--text-strong);">Add New Student</h2>
            <form action="records.php" method="POST" enctype="multipart/form-data">
                <input type="hidden" name="add_student" value="1">
                <?php echo csrf_field(); ?>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0 16px;">
                    <!-- Student Photo Upload -->
                    <div class="form-group" style="grid-column:span 2; text-align:center;">
                        <img src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png" id="addPhotoPreview"
                            style="width:90px; height:90px; border-radius:50%; object-fit:cover; border:3px solid #3b82f6; margin-bottom:8px;">
                        <br>
                        <label for="addPhotoInput"
                            style="display:inline-block; background:var(--brand-soft); color:var(--brand-text); padding:8px 16px; border-radius:8px; cursor:pointer; font-size:13px; font-weight:600;">
                            <i class="fa-solid fa-camera"></i> Upload Photo
                        </label>
                        <input type="file" name="student_photo" id="addPhotoInput" accept="image/*"
                            style="display:none;" aria-label="Student photo"
                            onchange="document.getElementById('addPhotoPreview').src = window.URL.createObjectURL(this.files[0])">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>RFID Number</label>
                        <input type="text" name="rfid" placeholder="Tap ID or type RFID no." aria-label="RFID Number"
                            required autofocus>
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Full Name</label>
                        <input type="text" name="name" required placeholder="e.g. Juan Dela Cruz"
                            aria-label="Full Name">
                    </div>
                    <div class="form-group">
                        <label>LRN <small style="color:var(--text-muted);">(Learner Reference No.)</small></label>
                        <input type="text" name="lrn" placeholder="12-digit LRN" aria-label="LRN" maxlength="12">
                    </div>
                    <div class="form-group">
                        <label>Section</label>
                        <input type="text" name="section" placeholder="e.g. Sampaguita" aria-label="Section">
                    </div>
                    <div class="form-group">
                        <label>Gender</label>
                        <select name="gender" aria-label="Gender">
                            <option value="">— Select —</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Birthdate</label>
                        <input type="date" name="birthdate" aria-label="Birthdate">
                    </div>
                    <div class="form-group">
                        <label>Grade Level</label>
                        <select name="grade" required aria-label="Grade Level">
                            <?php if ($admin_role === 'Teacher' && !empty($assigned_grade)): ?>
                                <option value="<?php echo htmlspecialchars($assigned_grade); ?>">
                                    <?php echo htmlspecialchars($assigned_grade); ?></option>
                            <?php else: ?>
                                <option value="Grade 1">Grade 1</option>
                                <option value="Grade 2">Grade 2</option>
                                <option value="Grade 3">Grade 3</option>
                                <option value="Grade 4">Grade 4</option>
                                <option value="Grade 5">Grade 5</option>
                                <option value="Grade 6">Grade 6</option>
                            <?php endif; ?>
                        </select>
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Home Address</label>
                        <input type="text" name="address" placeholder="e.g. Purok 1, Barangay..."
                            aria-label="Home Address">
                    </div>
                    <div class="form-group">
                        <label>Guardian / Parent Name</label>
                        <input type="text" name="guardian_name" placeholder="e.g. Maria Dela Cruz"
                            aria-label="Guardian / Parent Name">
                    </div>
                    <div class="form-group">
                        <label>Guardian Phone</label>
                        <input type="text" name="guardian_phone" placeholder="e.g. 09XXXXXXXXX"
                            aria-label="Guardian Phone">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Guardian Email</label>
                        <input type="email" name="guardian_email" placeholder="For attendance notifications"
                            aria-label="Guardian Email">
                    </div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:20px;">
                    <button type="button" onclick="closeModal()"
                        style="padding:12px 20px; border:none; background:var(--surface-2); cursor:pointer; border-radius:10px; font-weight:600; color:var(--text);">Cancel</button>
                    <button type="submit" class="btn-primary" style="padding:12px 25px;">Save Student</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Bag-ong Modal para sa Tap to Register -->
    <div class="modal-overlay" id="tapRegisterModal">
        <div class="modal-box" style="max-width: 600px;">
            <h2 style="margin-bottom: 25px; color: var(--text-strong);">Tap to Register</h2>

            <div id="tapStatus" style="text-align: center; margin-bottom: 20px;">
                <i class="fa-solid fa-wifi fa-fade" style="font-size: 40px; color: #8b5cf6; margin-bottom: 15px;"></i>
                <p style="color: var(--text-muted); font-weight: bold; font-size: 16px;">Waiting for RFID Tap...</p>
                <p style="color: var(--text-muted); font-size: 13px;">Please tap the ID card on the scanner.</p>
            </div>

            <form action="records.php" method="POST" id="tapForm" style="display: none;" enctype="multipart/form-data">
                <input type="hidden" name="add_student" value="1">
                <?php echo csrf_field(); ?>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0 16px;">
                    <!-- Student Photo Upload -->
                    <div class="form-group" style="grid-column:span 2; text-align:center;">
                        <img src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png" id="tapPhotoPreview"
                            style="width:90px; height:90px; border-radius:50%; object-fit:cover; border:3px solid #8b5cf6; margin-bottom:8px;">
                        <br>
                        <label for="tapPhotoInput"
                            style="display:inline-block; background:#f5f3ff; color:#8b5cf6; padding:8px 16px; border-radius:8px; cursor:pointer; font-size:13px; font-weight:600;">
                            <i class="fa-solid fa-camera"></i> Upload Photo
                        </label>
                        <input type="file" name="student_photo" id="tapPhotoInput" accept="image/*"
                            style="display:none;" aria-label="Student photo"
                            onchange="document.getElementById('tapPhotoPreview').src = window.URL.createObjectURL(this.files[0])">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>RFID Number (Auto-detected)</label>
                        <input type="text" name="rfid" id="tapRfidInput" readonly
                            aria-label="RFID Number (Auto-detected)"
                            style="background: var(--surface-3); font-family: monospace; font-weight: bold; color: var(--brand-text);">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Full Name</label>
                        <input type="text" name="name" required autofocus placeholder="e.g. Juan Dela Cruz"
                            aria-label="Full Name">
                    </div>
                    <div class="form-group">
                        <label>LRN <small style="color:var(--text-muted);">(Learner Reference No.)</small></label>
                        <input type="text" name="lrn" placeholder="12-digit LRN" aria-label="LRN" maxlength="12">
                    </div>
                    <div class="form-group">
                        <label>Section</label>
                        <input type="text" name="section" placeholder="e.g. Sampaguita" aria-label="Section">
                    </div>
                    <div class="form-group">
                        <label>Gender</label>
                        <select name="gender" aria-label="Gender">
                            <option value="">— Select —</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Birthdate</label>
                        <input type="date" name="birthdate" aria-label="Birthdate">
                    </div>
                    <div class="form-group">
                        <label>Grade Level</label>
                        <select name="grade" required aria-label="Grade Level">
                            <?php if ($admin_role === 'Teacher' && !empty($assigned_grade)): ?>
                                <option value="<?php echo htmlspecialchars($assigned_grade); ?>">
                                    <?php echo htmlspecialchars($assigned_grade); ?></option>
                            <?php else: ?>
                                <option value="Grade 1">Grade 1</option>
                                <option value="Grade 2">Grade 2</option>
                                <option value="Grade 3">Grade 3</option>
                                <option value="Grade 4">Grade 4</option>
                                <option value="Grade 5">Grade 5</option>
                                <option value="Grade 6">Grade 6</option>
                            <?php endif; ?>
                        </select>
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Home Address</label>
                        <input type="text" name="address" placeholder="e.g. Purok 1, Barangay..."
                            aria-label="Home Address">
                    </div>
                    <div class="form-group">
                        <label>Guardian / Parent Name</label>
                        <input type="text" name="guardian_name" placeholder="e.g. Maria Dela Cruz"
                            aria-label="Guardian / Parent Name">
                    </div>
                    <div class="form-group">
                        <label>Guardian Phone</label>
                        <input type="text" name="guardian_phone" placeholder="e.g. 09XXXXXXXXX"
                            aria-label="Guardian Phone">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label>Guardian Email</label>
                        <input type="email" name="guardian_email" id="tapStudentGuardianEmail"
                            placeholder="For attendance notifications" aria-label="Guardian Email">
                    </div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:12px; margin-top: 20px;">
                    <button type="button" onclick="closeTapModal()"
                        style="padding:12px 20px; border:none; background:var(--surface-2); cursor:pointer; border-radius:10px; font-weight: 600; color: var(--text);">Cancel</button>
                    <button type="submit" class="btn-primary" style="padding:12px 25px; background-color: #8b5cf6;">Save
                        Student</button>
                </div>
            </form>
        </div>
    </div>

    <!-- Edit Student Modal -->
    <div class="modal-overlay" id="editStudentModal">
        <div class="modal-box" style="max-width: 600px;">
            <h2 style="margin-bottom: 20px; color: var(--text-strong);">Edit Student Info</h2>
            <form action="records.php" method="POST" enctype="multipart/form-data">
                <input type="hidden" name="edit_student" value="1">
                <?php echo csrf_field(); ?>
                <input type="hidden" name="student_id" id="editStudentId">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0 16px;">
                    <!-- Student Photo Upload -->
                    <div class="form-group" style="grid-column:span 2; text-align:center;">
                        <img src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png" id="editPhotoPreview"
                            style="width:90px; height:90px; border-radius:50%; object-fit:cover; border:3px solid #3b82f6; margin-bottom:8px;">
                        <br>
                        <label for="editPhotoInput"
                            style="display:inline-block; background:var(--brand-soft); color:var(--brand-text); padding:8px 16px; border-radius:8px; cursor:pointer; font-size:13px; font-weight:600;">
                            <i class="fa-solid fa-camera"></i> Change Photo
                        </label>
                        <input type="file" name="student_photo" id="editPhotoInput" accept="image/*"
                            style="display:none;" aria-label="Student photo"
                            onchange="document.getElementById('editPhotoPreview').src = window.URL.createObjectURL(this.files[0])">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label for="editStudentRfid">RFID Number (Fixed)</label>
                        <input type="text" id="editStudentRfid" readonly
                            style="background:var(--surface-3); font-family:monospace; font-weight:bold; color:var(--text-muted);">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label for="editStudentName">Full Name</label>
                        <input type="text" name="name" id="editStudentName" required>
                    </div>
                    <div class="form-group">
                        <label for="editStudentLrn">LRN <small style="color:var(--text-muted);">(Learner Reference
                                No.)</small></label>
                        <input type="text" name="lrn" id="editStudentLrn" maxlength="12">
                    </div>
                    <div class="form-group">
                        <label for="editStudentSection">Section</label>
                        <input type="text" name="section" id="editStudentSection">
                    </div>
                    <div class="form-group">
                        <label for="editStudentGender">Gender</label>
                        <select name="gender" id="editStudentGender">
                            <option value="">— Select —</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="editStudentBirthdate">Birthdate</label>
                        <input type="date" name="birthdate" id="editStudentBirthdate">
                    </div>
                    <div class="form-group">
                        <label for="editStudentGrade">Grade Level</label>
                        <select name="grade" id="editStudentGrade" required>
                            <?php if ($admin_role === 'Teacher' && !empty($assigned_grade)): ?>
                                <option value="<?php echo htmlspecialchars($assigned_grade); ?>">
                                    <?php echo htmlspecialchars($assigned_grade); ?></option>
                            <?php else: ?>
                                <option value="Grade 1">Grade 1</option>
                                <option value="Grade 2">Grade 2</option>
                                <option value="Grade 3">Grade 3</option>
                                <option value="Grade 4">Grade 4</option>
                                <option value="Grade 5">Grade 5</option>
                                <option value="Grade 6">Grade 6</option>
                            <?php endif; ?>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="editStudentStatus">Status</label>
                        <select name="status" id="editStudentStatus" required>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label for="editStudentAddress">Home Address</label>
                        <input type="text" name="address" id="editStudentAddress">
                    </div>
                    <div class="form-group">
                        <label for="editStudentGuardianName">Guardian / Parent Name</label>
                        <input type="text" name="guardian_name" id="editStudentGuardianName">
                    </div>
                    <div class="form-group">
                        <label for="editStudentGuardianPhone">Guardian Phone</label>
                        <input type="text" name="guardian_phone" id="editStudentGuardianPhone">
                    </div>
                    <div class="form-group" style="grid-column:span 2;">
                        <label for="editStudentGuardianEmail">Guardian Email</label>
                        <input type="email" name="guardian_email" id="editStudentGuardianEmail">
                    </div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:20px;">
                    <button type="button" onclick="closeEditStudentModal()"
                        style="padding:12px 20px; border:none; background:var(--surface-2); cursor:pointer; border-radius:10px; font-weight:600; color:var(--text);">Cancel</button>
                    <button type="submit" class="btn-primary" style="padding:12px 25px;">Update Info</button>
                </div>
            </form>
        </div>
    </div>

    <script>
        var CSRF_TOKEN = <?php echo json_encode(csrf_token()); ?>;

        function confirmDelete(id) {
            appConfirm({
                title: 'Are you sure?',
                message: 'Delete this student?',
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

        function openModal() { document.getElementById('addStudentModal').style.display = 'flex'; }
        function closeModal() { document.getElementById('addStudentModal').style.display = 'none'; }

        function openEditStudentModal(student) {
            document.getElementById('editStudentModal').style.display = 'flex';
            document.getElementById('editStudentId').value = student.id;
            document.getElementById('editStudentRfid').value = student.rfid;
            document.getElementById('editStudentName').value = student.name;
            document.getElementById('editStudentLrn').value = student.lrn || '';
            document.getElementById('editStudentSection').value = student.section || '';
            document.getElementById('editStudentGender').value = student.gender || '';
            document.getElementById('editStudentBirthdate').value = student.birthdate || '';
            document.getElementById('editStudentGrade').value = student.grade;
            document.getElementById('editStudentStatus').value = student.status || 'Active';
            document.getElementById('editStudentAddress').value = student.address || '';
            document.getElementById('editStudentGuardianName').value = student.guardian_name || '';
            document.getElementById('editStudentGuardianPhone').value = student.guardian_phone || '';
            document.getElementById('editStudentGuardianEmail').value = student.guardian_email || '';
            // Show current photo or default
            document.getElementById('editPhotoPreview').src = student.photo ? student.photo : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png';
        }
        function closeEditStudentModal() {
            document.getElementById('editStudentModal').style.display = 'none';
        }

        // Close modals when clicking outside the modal box
        window.onclick = function (event) {
            let addModal = document.getElementById('addStudentModal');
            let tapModal = document.getElementById('tapRegisterModal');
            let editModal = document.getElementById('editStudentModal');
            if (event.target == addModal) {
                closeModal();
            } else if (event.target == tapModal) {
                closeTapModal();
            } else if (event.target == editModal) {
                closeEditStudentModal();
            }
        }

        // Tap to Register Logic
        let tapPolling;
        let lastTapTimestamp = null;
        let isFirstTapLoad = true;

        function openTapModal() {
            document.getElementById('tapRegisterModal').style.display = 'flex';
            document.getElementById('tapStatus').style.display = 'block';
            document.getElementById('tapForm').style.display = 'none';
            document.getElementById('tapRfidInput').value = '';

            isFirstTapLoad = true;

            // I-fetch daan ang pinaka-latest nga timestamp pag-abli sa modal aron dili ma-ignore ang first tap
            fetch('check_live_scan.php?t=' + Date.now())
                .then(r => r.json())
                .then(data => {
                    lastTapTimestamp = data.timestamp;
                    isFirstTapLoad = false;
                });

            // Gipaspasan nato ang polling gikan sa 1500ms ngadto sa 800ms
            tapPolling = setInterval(checkLiveScanForRegistration, 800);
        }

        function closeTapModal() {
            document.getElementById('tapRegisterModal').style.display = 'none';
            clearInterval(tapPolling);
        }

        function checkLiveScanForRegistration() {
            if (isFirstTapLoad) return; // Maghulat sa initial fetch

            fetch('check_live_scan.php?t=' + Date.now())
                .then(r => r.json())
                .then(data => {
                    if (data.timestamp && data.timestamp !== lastTapTimestamp) {

                        lastTapTimestamp = data.timestamp;

                        // I-check kung rehistrado na ba daan ang card
                        if (data.action !== 'REGISTER') {
                            appConfirm({
                                title: 'Card Already Assigned',
                                message: `This RFID card is currently registered to ${data.name}. Please tap a new, unregistered card.`,
                                confirmText: 'Got it',
                                danger: true
                            }).then(function (ok) { if (ok) { return; } });
                            return; // Maghulat og bag-ong tap
                        }

                        // Kung REGISTER ang action sa json (pasabot Unregistered Card)
                        document.getElementById('tapStatus').style.display = 'none';
                        document.getElementById('tapForm').style.display = 'block';
                        document.getElementById('tapRfidInput').value = data.rfid;

                        // Hunongon ang polling kay naa na tay RFID
                        clearInterval(tapPolling);
                    }
                })
                .catch(err => console.log(err));
        }

        // --- PAGINATION & SEARCH LOGIC ---
        const paginators = {}; // Holds all pagination controller objects

        document.addEventListener('DOMContentLoaded', function () {
            document.querySelectorAll('.data-table').forEach(table => {
                const gradeId = table.id.replace('table-', '');
                const paginationControls = document.getElementById('pagination-' + gradeId);
                if (!paginationControls) return; // Skip if no pagination needed

                const tbody = table.querySelector('tbody');
                const rows = Array.from(tbody.querySelectorAll('tr'));
                const rowsPerPage = <?php echo $limit_per_page; ?>;
                const numPages = Math.ceil(rows.length / rowsPerPage);

                const paginator = {
                    rows: rows,
                    currentPage: 1,
                    rowsPerPage: rowsPerPage,
                    numPages: numPages,
                    prevBtn: paginationControls.querySelector('.prev-btn'),
                    nextBtn: paginationControls.querySelector('.next-btn'),
                    pageInfo: paginationControls.querySelector('.page-info'),

                    displayPage: function (page) {
                        this.currentPage = page;
                        const start = (page - 1) * this.rowsPerPage;
                        const end = start + this.rowsPerPage;

                        this.rows.forEach((row, index) => {
                            row.style.display = (index >= start && index < end) ? 'table-row' : 'none';
                        });

                        this.prevBtn.disabled = (page === 1);
                        this.nextBtn.disabled = (page === this.numPages);
                        this.pageInfo.textContent = `Page ${this.currentPage} of ${this.numPages}`;
                    },
                    reset: function () { this.displayPage(1); }
                };

                paginator.prevBtn.addEventListener('click', () => paginator.displayPage(paginator.currentPage - 1));
                paginator.nextBtn.addEventListener('click', () => paginator.displayPage(paginator.currentPage + 1));

                paginators[gradeId] = paginator;
                paginator.displayPage(1); // Initial display
            });
        });

        function filterTable(input, tbodyId) {
            let filter = input.value.toLowerCase();
            let gradeId = tbodyId.replace('tbody-', '');
            let paginationControls = document.getElementById('pagination-' + gradeId);
            const paginator = paginators[gradeId];

            if (filter !== "") {
                if (paginationControls) paginationControls.style.display = 'none';
                const allRows = paginator ? paginator.rows : document.getElementById(tbodyId).querySelectorAll('tr');

                allRows.forEach(row => {
                    let text = row.innerText.toLowerCase();
                    row.style.display = text.includes(filter) ? 'table-row' : 'none';
                });
            } else {
                if (paginationControls) {
                    paginationControls.style.display = 'flex';
                    if (paginator) paginator.reset();
                } else { // For tables without pagination
                    document.getElementById(tbodyId).querySelectorAll('tr').forEach(row => {
                        row.style.display = 'table-row';
                    });
                }
            }
        }

        // --- CSV Export Logic ---
        function exportAllToCSV() {
            let csv = "Grade Level,RFID Number,Student Name,LRN,Section,Gender,Status\n";
            document.querySelectorAll('.data-table').forEach(table => {
                let grade = table.getAttribute('data-grade');
                table.querySelectorAll('tbody tr').forEach(row => {
                    if (row.cells.length >= 7) {
                        // cells: 0=Photo, 1=RFID, 2=Name(+LRN), 3=Gender, 4=Section, 5=Status, 6=Action
                        let rfid = row.cells[1].innerText.trim();
                        let nameCell = row.cells[2].innerText.trim().replace(/\n.*/, ''); // first line only
                        let lrnCell = row.cells[2].querySelector('small') ? row.cells[2].querySelector('small').innerText.replace('LRN: ', '').trim() : '';
                        let gender = row.cells[3].innerText.trim();
                        let section = row.cells[4].innerText.trim();
                        let status = row.cells[5].innerText.trim();
                        csv += `"${grade}","${rfid}","${nameCell}","${lrnCell}","${section}","${gender}","${status}"\n`;
                    }
                });
            });
            let link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            link.download = "Students_Records.csv"; link.click();
        }
    </script>

    <?php if (!empty($alert_script))
        echo '<script>' . $alert_script . '</script>'; ?>

    <?php include 'chat_widget.php'; ?>
</body>

</html>
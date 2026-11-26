<?php
session_start();

if (!isset($_SESSION['admin_id'])) {
    header("Location: index.php");
    exit();
}

require 'connection.php';
date_default_timezone_set('Asia/Manila');

$admin_role = $_SESSION['admin_role'] ?? '';
$assigned_grade = $_SESSION['assigned_grade'] ?? '';

// --- TIME FILTER ---
$period = $_GET['period'] ?? 'today';
$today_str = date('Y-m-d');

switch ($period) {
    case 'yesterday':
        $start_date = date('Y-m-d', strtotime('-1 day'));
        $end_date = $start_date;
        $period_label = "Yesterday (" . date('M d, Y', strtotime($start_date)) . ")";
        break;
    case 'weekly':
        $start_date = date('Y-m-d', strtotime('-6 days'));
        $end_date = $today_str;
        $period_label = "Past 7 Days (" . date('M d', strtotime($start_date)) . " - " . date('M d, Y', strtotime($end_date)) . ")";
        break;
    case 'monthly':
        $start_date = date('Y-m-01');
        $end_date = $today_str;
        $period_label = "This Month (" . date('F Y') . ")";
        break;
    case 'yearly':
        $start_date = date('Y-01-01');
        $end_date = $today_str;
        $period_label = "This Year (" . date('Y') . ")";
        break;
    case 'custom':
        $start_date = !empty($_GET['start_date']) ? $_GET['start_date'] : $today_str;
        $end_date = !empty($_GET['end_date']) ? $_GET['end_date'] : $today_str;
        if ($start_date > $end_date) {
            $tmp = $start_date;
            $start_date = $end_date;
            $end_date = $tmp;
        }
        $period_label = "Custom Range (" . date('M d, Y', strtotime($start_date)) . " to " . date('M d, Y', strtotime($end_date)) . ")";
        break;
    case 'today':
    default:
        $period = 'today';
        $start_date = $today_str;
        $end_date = $today_str;
        $period_label = "Today (" . date('M d, Y') . ")";
        break;
}

$is_single_day = ($start_date === $end_date);

// --- GRADE LEVEL FILTER ---
$selected_grade = $_GET['grade'] ?? 'all';
if ($admin_role === 'Teacher' && !empty($assigned_grade)) {
    $selected_grade = $assigned_grade; // Force teacher's grade
}

$student_grade_sql = "";
$logs_grade_sql = "";
if ($selected_grade !== 'all') {
    $safe_grade = $conn->real_escape_string($selected_grade);
    $student_grade_sql = " AND grade = '$safe_grade'";
    $logs_grade_sql = " AND s.grade = '$safe_grade'";
}

// 1. TOTAL ENROLLED ACTIVE STUDENTS
$enrolled_query = "SELECT COUNT(*) as total FROM students WHERE status = 'Active'" . $student_grade_sql;
$enrolled_res = $conn->query($enrolled_query);
$total_enrolled = ($enrolled_res && $row = $enrolled_res->fetch_assoc()) ? (int) $row['total'] : 0;

// 2. RETRIEVE ACTIVE SCHOOL OPERATING DATES IN THE RANGE
$safe_start = $conn->real_escape_string($start_date);
$safe_end = $conn->real_escape_string($end_date);

$dates_query = "SELECT DISTINCT date FROM attendance_logs WHERE date BETWEEN '$safe_start' AND '$safe_end' ORDER BY date ASC";
$dates_res = $conn->query($dates_query);
$operating_dates = [];
if ($dates_res) {
    while ($d = $dates_res->fetch_assoc()) {
        $operating_dates[] = $d['date'];
    }
}
$operating_days_count = count($operating_dates);
if ($is_single_day) {
    // If viewing today or a single day, assume 1 active day so statistics make sense even before first scan
    $operating_days_count = 1;
    if (empty($operating_dates)) {
        $operating_dates[] = $start_date;
    }
} else if ($operating_days_count === 0) {
    $operating_days_count = 1; // Prevent division by zero
}

// 3. ATTENDANCE METRICS
if ($is_single_day) {
    // SINGLE DAY MODE: Precise Present, On-Time, Late, Absent
    $single_date = $safe_start;
    $pres_sql = "SELECT a.status, COUNT(DISTINCT a.student_id) as total_present,
                        SUM(CASE WHEN a.status IN ('On Time', 'On-Time') THEN 1 ELSE 0 END) as on_time_count,
                        SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late_count
                 FROM attendance_logs a
                 JOIN students s ON a.student_id = s.rfid
                 WHERE a.date = '$single_date' AND s.status = 'Active'" . $logs_grade_sql;
    $pres_res = $conn->query($pres_sql);
    $pres_data = $pres_res ? $pres_res->fetch_assoc() : null;

    $total_present = (int) ($pres_data['total_present'] ?? 0);
    $total_on_time = (int) ($pres_data['on_time_count'] ?? 0);
    $total_late = (int) ($pres_data['late_count'] ?? 0);
    $total_absent = max(0, $total_enrolled - $total_present);

    $attendance_rate = ($total_enrolled > 0) ? round(($total_present / $total_enrolled) * 100, 1) : 0;
    $absent_rate = ($total_enrolled > 0) ? round(($total_absent / $total_enrolled) * 100, 1) : 0;

    // List of students who are ABSENT on this day
    $absent_students_sql = "SELECT s.id, s.rfid, s.name, s.grade, s.section, s.photo, s.guardian_name, s.guardian_phone, s.guardian_email
                            FROM students s
                            WHERE s.status = 'Active'" . $student_grade_sql . "
                              AND s.rfid NOT IN (
                                  SELECT student_id FROM attendance_logs WHERE date = '$single_date'
                              )
                            ORDER BY s.grade ASC, s.name ASC";
    $absent_students_res = $conn->query($absent_students_sql);

} else {
    // MULTI-DAY MODE: Student-Days aggregated
    $expected_student_days = $total_enrolled * $operating_days_count;

    $agg_sql = "SELECT COUNT(DISTINCT a.student_id, a.date) as total_present_instances,
                       SUM(CASE WHEN a.status IN ('On Time', 'On-Time') THEN 1 ELSE 0 END) as on_time_count,
                       SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late_count
                FROM attendance_logs a
                JOIN students s ON a.student_id = s.rfid
                WHERE a.date BETWEEN '$safe_start' AND '$safe_end' AND s.status = 'Active'" . $logs_grade_sql;
    $agg_res = $conn->query($agg_sql);
    $agg_data = $agg_res ? $agg_res->fetch_assoc() : null;

    $total_present = (int) ($agg_data['total_present_instances'] ?? 0);
    $total_on_time = (int) ($agg_data['on_time_count'] ?? 0);
    $total_late = (int) ($agg_data['late_count'] ?? 0);
    $total_absent = max(0, $expected_student_days - $total_present);

    $attendance_rate = ($expected_student_days > 0) ? round(($total_present / $expected_student_days) * 100, 1) : 0;
    $absent_rate = ($expected_student_days > 0) ? round(($total_absent / $expected_student_days) * 100, 1) : 0;

    // List of At-Risk Students (Highest Absences during this date range)
    $absent_students_sql = "SELECT s.id, s.rfid, s.name, s.grade, s.section, s.photo, s.guardian_name, s.guardian_phone, s.guardian_email,
                                   COUNT(DISTINCT a.date) as days_present
                            FROM students s
                            LEFT JOIN attendance_logs a ON s.rfid = a.student_id AND a.date BETWEEN '$safe_start' AND '$safe_end'
                            WHERE s.status = 'Active'" . $student_grade_sql . "
                            GROUP BY s.id
                            HAVING days_present < $operating_days_count
                            ORDER BY days_present ASC, s.name ASC
                            LIMIT 100";
    $absent_students_res = $conn->query($absent_students_sql);
}

// 4. TIME-SERIES TREND DATA (For Line/Bar Chart)
$chart_labels = [];
$chart_present = [];
$chart_absent = [];

if ($is_single_day) {
    // Show hourly breakdown for single day
    $chart_labels = ['7:00 AM', '8:00 AM', '9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM+'];
    $hourly_counts = array_fill(0, 9, 0);

    $hourly_sql = "SELECT HOUR(a.time_in) as hr, COUNT(*) as cnt
                   FROM attendance_logs a
                   JOIN students s ON a.student_id = s.rfid
                   WHERE a.date = '$safe_start' AND s.status = 'Active'" . $logs_grade_sql . "
                   GROUP BY HOUR(a.time_in)";
    $hourly_res = $conn->query($hourly_sql);
    if ($hourly_res) {
        while ($h = $hourly_res->fetch_assoc()) {
            $hr = (int) $h['hr'];
            $idx = $hr - 7;
            if ($idx >= 0 && $idx < 8) {
                $hourly_counts[$idx] = (int) $h['cnt'];
            } elseif ($idx >= 8) {
                $hourly_counts[8] += (int) $h['cnt'];
            }
        }
    }
    $chart_present = $hourly_counts;
} else {
    // Daily trend
    foreach ($operating_dates as $d) {
        $chart_labels[] = date('M d', strtotime($d));
        $d_safe = $conn->real_escape_string($d);
        $d_pres_sql = "SELECT COUNT(DISTINCT a.student_id) as pres
                       FROM attendance_logs a
                       JOIN students s ON a.student_id = s.rfid
                       WHERE a.date = '$d_safe' AND s.status = 'Active'" . $logs_grade_sql;
        $d_pres = (int) $conn->query($d_pres_sql)->fetch_assoc()['pres'];
        $d_abs = max(0, $total_enrolled - $d_pres);
        $chart_present[] = $d_pres;
        $chart_absent[] = $d_abs;
    }
}

// 5. GRADE COMPARISON DATA (Comparison across Grade 1 to Grade 6)
$grade_labels = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
$grade_present_rates = [];
$grade_absent_rates = [];

foreach ($grade_labels as $g) {
    $g_safe = $conn->real_escape_string($g);
    $g_enrolled = (int) $conn->query("SELECT COUNT(*) as c FROM students WHERE status='Active' AND grade='$g_safe'")->fetch_assoc()['c'];

    if ($g_enrolled > 0) {
        $g_expected = $g_enrolled * $operating_days_count;
        $g_pres = (int) $conn->query("SELECT COUNT(DISTINCT a.student_id, a.date) as c 
                                     FROM attendance_logs a 
                                     JOIN students s ON a.student_id = s.rfid 
                                     WHERE a.date BETWEEN '$safe_start' AND '$safe_end' AND s.status='Active' AND s.grade='$g_safe'")->fetch_assoc()['c'];
        $g_rate = round(($g_pres / $g_expected) * 100, 1);
        $grade_present_rates[] = $g_rate;
        $grade_absent_rates[] = round(100 - $g_rate, 1);
    } else {
        $grade_present_rates[] = 0;
        $grade_absent_rates[] = 0;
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
    <title>Attendance Analytics - Smart Attendance</title>
    <link rel="manifest" href="manifest.json">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <link rel="apple-touch-icon" href="icon-192.png">

    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>

    <style>
        .analytics-container {
            width: 100%;
            max-width: 1200px;
            margin: 0 auto;
        }

        .page-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 25px;
            flex-wrap: wrap;
            gap: 15px;
        }

        .page-header h1 {
            font-size: 26px;
            font-weight: 800;
            color: var(--text-strong);
            margin: 0;
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .page-header p {
            color: var(--text-muted);
            font-size: 14px;
            margin: 5px 0 0;
        }

        /* Time Filters */
        .filter-panel {
            background: var(--surface);
            border-radius: 15px;
            padding: 20px;
            box-shadow: var(--shadow-sm);
            border: 1px solid var(--border);
            margin-bottom: 25px;
        }

        .filter-tabs {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            align-items: center;
        }

        .filter-pill {
            text-decoration: none;
            padding: 10px 18px;
            border-radius: 10px;
            font-weight: 700;
            font-size: 13px;
            color: var(--text);
            background: var(--surface-2);
            transition: all 0.2s;
            border: 1px solid var(--border);
        }

        .filter-pill:hover {
            background: var(--border);
            color: var(--text);
        }

        .filter-pill.active {
            background: #1e3a8a;
            color: white;
            border-color: #1e3a8a;
            box-shadow: 0 4px 12px rgba(30, 58, 138, 0.25);
        }

        .filter-row-secondary {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 15px;
            padding-top: 15px;
            border-top: 1px solid var(--border);
            flex-wrap: wrap;
            gap: 15px;
        }

        .custom-date-form {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }

        .custom-date-form input[type="date"],
        .custom-date-form select {
            padding: 9px 12px;
            border: 1px solid var(--border);
            border-radius: 8px;
            font-size: 13px;
            outline: none;
            background: var(--surface);
        }

        .btn-apply {
            background: #2563eb;
            color: white;
            border: none;
            padding: 9px 18px;
            min-height: 44px;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            transition: 0.2s;
            font-size: 13px;
        }

        .btn-apply:hover {
            background: #1d4ed8;
        }

        .btn-export {
            background: #10b981;
            color: white;
            border: none;
            padding: 9px 18px;
            min-height: 44px;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            transition: 0.2s;
            font-size: 13px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }

        .btn-export:hover {
            background: #059669;
        }

        /* KPI Metric Cards */
        .kpi-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
            gap: 20px;
            margin-bottom: 25px;
        }

        .kpi-card {
            background: var(--surface);
            border-radius: 15px;
            padding: 22px;
            box-shadow: var(--shadow-sm);
            border: 1px solid var(--border);
            position: relative;
            overflow: hidden;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .kpi-card::before {
            content: "";
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 5px;
        }

        .kpi-card.blue::before {
            background: var(--brand-text);
        }

        .kpi-card.green::before {
            background: var(--success);
        }

        .kpi-card.amber::before {
            background: var(--warning);
        }

        .kpi-card.red::before {
            background: var(--danger);
        }

        .kpi-info h4 {
            font-size: 12px;
            font-weight: 700;
            color: var(--text-muted);
            text-transform: uppercase;
            margin: 0 0 6px;
            letter-spacing: 0.5px;
        }

        .kpi-info .val {
            font-size: 28px;
            font-weight: 800;
            color: var(--text-strong);
            margin: 0;
            line-height: 1.1;
        }

        .kpi-info .sub {
            font-size: 12px;
            font-weight: 600;
            color: var(--text-muted);
            margin-top: 5px;
        }

        .kpi-icon {
            width: 52px;
            height: 52px;
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
        }

        .kpi-card.blue .kpi-icon {
            background: var(--brand-soft);
            color: var(--brand-text);
        }

        .kpi-card.green .kpi-icon {
            background: var(--success-soft);
            color: var(--success);
        }

        .kpi-card.amber .kpi-icon {
            background: var(--warning-soft);
            color: var(--warning);
        }

        .kpi-card.red .kpi-icon {
            background: var(--danger-soft);
            color: var(--danger);
        }

        /* Analytics Chart Section */
        .chart-grid {
            display: grid;
            grid-template-columns: 2fr 1fr;
            gap: 20px;
            margin-bottom: 25px;
        }

        .chart-card {
            background: var(--surface);
            border-radius: 15px;
            padding: 22px;
            box-shadow: var(--shadow-sm);
            border: 1px solid var(--border);
        }

        .chart-card h3 {
            font-size: 16px;
            font-weight: 800;
            color: var(--text-strong);
            margin: 0 0 15px;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        /* Drill-down Absenteeism Table */
        .table-card {
            background: var(--surface);
            border-radius: 15px;
            padding: 25px;
            box-shadow: var(--shadow-sm);
            border: 1px solid var(--border);
            margin-bottom: 30px;
        }

        .table-card-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 18px;
            flex-wrap: wrap;
            gap: 10px;
        }

        .table-card-header h3 {
            font-size: 18px;
            font-weight: 800;
            color: var(--text-strong);
            margin: 0;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .table-card-header span {
            font-size: 12px;
            font-weight: 700;
            color: var(--danger);
            background: var(--danger-soft);
            padding: 4px 12px;
            border-radius: 20px;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        th {
            background: var(--table-head-bg);
            color: var(--text-muted);
            font-size: 12px;
            text-transform: uppercase;
            padding: 14px 12px;
            text-align: left;
            border-bottom: 2px solid var(--border-strong);
            font-weight: 700;
        }

        td {
            padding: 12px;
            border-bottom: 1px solid var(--border);
            font-size: 13px;
            color: var(--text);
        }

        .badge-absent {
            background: var(--danger-soft);
            color: var(--danger);
            padding: 4px 10px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 700;
        }

        .btn-call {
            background: var(--brand-soft);
            color: var(--brand-text);
            padding: 5px 10px;
            border-radius: 6px;
            text-decoration: none;
            font-size: 12px;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }

        .btn-call:hover {
            background: var(--surface-3);
        }

        @media (max-width: 900px) {
            .chart-grid {
                grid-template-columns: 1fr;
            }

            .filter-row-secondary {
                flex-direction: column;
                align-items: stretch;
            }

            .custom-date-form {
                width: 100%;
            }
        }
    </style>
</head>

<body>

    <?php include 'sidebar.php'; ?>

    <div class="main-content">
        <div class="analytics-container">

            <div class="page-header">
                <div>
                    <h1><i class="fa-solid fa-chart-line" style="color: var(--brand-text);"></i> Attendance Analytics</h1>
                    <p>Real-time multidimensional absenteeism monitoring & attendance trends.</p>
                </div>
                <div style="text-align: right;">
                    <button class="btn-export" onclick="exportAnalyticsReport()"><i class="fa-solid fa-file-csv"></i>
                        Export CSV Report</button>
                </div>
            </div>

            <!-- Filter Toolbar -->
            <div class="filter-panel">
                <div class="filter-tabs">
                    <span
                        style="font-size: 12px; font-weight: 800; color: var(--text-muted); text-transform: uppercase; margin-right: 5px;">Time
                        Period:</span>
                    <a href="analytics.php?period=today&grade=<?php echo urlencode($selected_grade); ?>"
                        class="filter-pill <?php echo ($period === 'today') ? 'active' : ''; ?>"><i
                            class="fa-solid fa-calendar-day"></i> Today</a>
                    <a href="analytics.php?period=yesterday&grade=<?php echo urlencode($selected_grade); ?>"
                        class="filter-pill <?php echo ($period === 'yesterday') ? 'active' : ''; ?>"><i
                            class="fa-solid fa-clock-rotate-left"></i> Yesterday</a>
                    <a href="analytics.php?period=weekly&grade=<?php echo urlencode($selected_grade); ?>"
                        class="filter-pill <?php echo ($period === 'weekly') ? 'active' : ''; ?>"><i
                            class="fa-solid fa-calendar-week"></i> This Week (7d)</a>
                    <a href="analytics.php?period=monthly&grade=<?php echo urlencode($selected_grade); ?>"
                        class="filter-pill <?php echo ($period === 'monthly') ? 'active' : ''; ?>"><i
                            class="fa-solid fa-calendar"></i> This Month</a>
                    <a href="analytics.php?period=yearly&grade=<?php echo urlencode($selected_grade); ?>"
                        class="filter-pill <?php echo ($period === 'yearly') ? 'active' : ''; ?>"><i
                            class="fa-solid fa-calendar-days"></i> This Year</a>
                </div>

                <div class="filter-row-secondary">
                    <form method="GET" class="custom-date-form">
                        <input type="hidden" name="period" value="custom">
                        <span style="font-size: 12px; font-weight: 700; color: var(--text-muted);">Custom Date:</span>
                        <input type="date" name="start_date" aria-label="Start date"
                            value="<?php echo htmlspecialchars($start_date); ?>"
                            required>
                        <span style="color: var(--text-muted);">to</span>
                        <input type="date" name="end_date" aria-label="End date"
                            value="<?php echo htmlspecialchars($end_date); ?>" required>

                        <!-- Grade Level Slice Dropdown -->
                        <span
                            style="font-size: 12px; font-weight: 700; color: var(--text-muted); margin-left: 10px;">Grade:</span>
                        <select name="grade" aria-label="Grade level" <?php echo ($admin_role === 'Teacher') ? 'disabled' : ''; ?>>
                            <?php if ($admin_role === 'Admin'): ?>
                                <option value="all" <?php echo ($selected_grade === 'all') ? 'selected' : ''; ?>>All Grades
                                </option>
                                <option value="Grade 1" <?php echo ($selected_grade === 'Grade 1') ? 'selected' : ''; ?>>Grade
                                    1</option>
                                <option value="Grade 2" <?php echo ($selected_grade === 'Grade 2') ? 'selected' : ''; ?>>Grade
                                    2</option>
                                <option value="Grade 3" <?php echo ($selected_grade === 'Grade 3') ? 'selected' : ''; ?>>Grade
                                    3</option>
                                <option value="Grade 4" <?php echo ($selected_grade === 'Grade 4') ? 'selected' : ''; ?>>Grade
                                    4</option>
                                <option value="Grade 5" <?php echo ($selected_grade === 'Grade 5') ? 'selected' : ''; ?>>Grade
                                    5</option>
                                <option value="Grade 6" <?php echo ($selected_grade === 'Grade 6') ? 'selected' : ''; ?>>Grade
                                    6</option>
                            <?php else: ?>
                                <option value="<?php echo htmlspecialchars($assigned_grade); ?>" selected>
                                    <?php echo htmlspecialchars($assigned_grade); ?></option>
                            <?php endif; ?>
                        </select>
                        <button type="submit" class="btn-apply"><i class="fa-solid fa-filter"></i> Apply Filter</button>
                    </form>

                    <div style="font-size: 12px; font-weight: 700; color: var(--text-muted);">
                        Active Filter: <span
                            style="color: var(--brand-text);"><?php echo htmlspecialchars($period_label); ?></span> |
                        Scope: <span
                            style="color: var(--brand-text);"><?php echo htmlspecialchars($selected_grade === 'all' ? 'All Grades' : $selected_grade); ?></span>
                    </div>
                </div>
            </div>

            <!-- KPI Metric Cards -->
            <div class="kpi-grid">
                <div class="kpi-card blue">
                    <div class="kpi-info">
                        <h4>Total Enrolled</h4>
                        <div class="val"><?php echo number_format($total_enrolled); ?></div>
                        <div class="sub">Active students</div>
                    </div>
                    <div class="kpi-icon"><i class="fa-solid fa-user-graduate"></i></div>
                </div>

                <div class="kpi-card green">
                    <div class="kpi-info">
                        <h4>Total Present</h4>
                        <div class="val"><?php echo number_format($total_present); ?></div>
                        <div class="sub"><?php echo $attendance_rate; ?>% attendance rate</div>
                    </div>
                    <div class="kpi-icon"><i class="fa-solid fa-user-check"></i></div>
                </div>

                <div class="kpi-card amber">
                    <div class="kpi-info">
                        <h4>Late Students</h4>
                        <div class="val"><?php echo number_format($total_late); ?></div>
                        <div class="sub"><?php echo number_format($total_on_time); ?> on-time scans</div>
                    </div>
                    <div class="kpi-icon"><i class="fa-solid fa-clock"></i></div>
                </div>

                <div class="kpi-card red">
                    <div class="kpi-info">
                        <h4><?php echo $is_single_day ? 'Absent Today' : 'Absent Instances'; ?></h4>
                        <div class="val"><?php echo number_format($total_absent); ?></div>
                        <div class="sub"><?php echo $absent_rate; ?>% absenteeism rate</div>
                    </div>
                    <div class="kpi-icon"><i class="fa-solid fa-user-xmark"></i></div>
                </div>
            </div>

            <!-- Charts Section -->
            <div class="chart-grid">
                <div class="chart-card">
                    <h3><i class="fa-solid fa-chart-column" style="color: var(--brand-text);"></i>
                        <?php echo $is_single_day ? "Hourly Attendance Velocity" : "Daily Attendance vs. Absences"; ?>
                    </h3>
                    <div style="height: 280px; position: relative;">
                        <canvas id="trendChart"></canvas>
                    </div>
                </div>

                <div class="chart-card">
                    <h3><i class="fa-solid fa-chart-pie" style="color: var(--success);"></i> Status Distribution</h3>
                    <div style="height: 280px; position: relative;">
                        <canvas id="distChart"></canvas>
                    </div>
                </div>
            </div>

            <?php if ($admin_role === 'Admin'): ?>
                <!-- Grade-by-Grade Comparison Bar Chart -->
                <div class="chart-card" style="margin-bottom: 25px;">
                    <h3><i class="fa-solid fa-layer-group" style="color: #8b5cf6;"></i> Grade-Level Attendance & Absenteeism
                        Comparison</h3>
                    <div style="height: 250px; position: relative;">
                        <canvas id="gradeChart"></canvas>
                    </div>
                </div>
            <?php endif; ?>

            <!-- Absent Students Table -->
            <div class="table-card">
                <div class="table-card-header">
                    <div>
                        <h3>
                            <i class="fa-solid fa-triangle-exclamation" style="color: var(--danger);"></i>
                            <?php echo $is_single_day ? "Students Absent on this Date" : "At-Risk / Frequently Absent Students (Chronically Absent)"; ?>
                        </h3>
                        <p style="margin: 4px 0 0; color: var(--text-muted); font-size: 13px;">
                            <?php echo $is_single_day ? "List of students who did not scan their RFID card." : "Students who missed one or more school days during this selected period."; ?>
                        </p>
                    </div>
                    <span><?php echo ($absent_students_res) ? $absent_students_res->num_rows : 0; ?> Students
                        Listed</span>
                </div>

                <div class="table-wrapper" tabindex="0" role="region" aria-label="Absent students table"
                    style="overflow-x: auto;">
                    <table id="absentTable">
                        <thead>
                            <tr>
                                <th scope="col" style="width: 50px; text-align: center;">Photo</th>
                                <th scope="col" style="width: 120px;">RFID No.</th>
                                <th scope="col">Student Name</th>
                                <th scope="col" style="width: 110px;">Grade & Section</th>
                                <?php if (!$is_single_day): ?>
                                    <th scope="col" style="width: 120px; text-align: center;">Days Absent</th>
                                    <th scope="col" style="width: 110px; text-align: center;">Absence %</th>
                                <?php else: ?>
                                    <th scope="col" style="width: 100px; text-align: center;">Status</th>
                                <?php endif; ?>
                                <th scope="col">Guardian Contact</th>
                                <th scope="col" style="width: 110px; text-align: center;">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php if ($absent_students_res && $absent_students_res->num_rows > 0):
                                while ($st = $absent_students_res->fetch_assoc()):
                                    $p_img = !empty($st['photo']) ? $st['photo'] : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png';
                                    $days_missed = !$is_single_day ? max(1, $operating_days_count - (int) $st['days_present']) : 1;
                                    $miss_pct = !$is_single_day ? round(($days_missed / $operating_days_count) * 100, 1) : 100;
                                    ?>
                                    <tr>
                                        <td style="text-align: center;">
                                            <img src="<?php echo htmlspecialchars($p_img); ?>"
                                                style="width: 34px; height: 34px; border-radius: 50%; object-fit: cover; border: 2px solid var(--danger-soft);">
                                        </td>
                                        <td style="font-family: monospace; color: var(--text-muted); font-weight: 600;">
                                            <?php echo htmlspecialchars($st['rfid']); ?></td>
                                        <td>
                                            <strong
                                                style="color: var(--text-strong);"><?php echo htmlspecialchars($st['name']); ?></strong>
                                        </td>
                                        <td>
                                            <span
                                                style="font-weight: 600; color: var(--text);"><?php echo htmlspecialchars($st['grade']); ?></span>
                                            <?php if (!empty($st['section'])): ?>
                                                <br><small
                                                    style="color: var(--text-muted);"><?php echo htmlspecialchars($st['section']); ?></small>
                                            <?php endif; ?>
                                        </td>

                                        <?php if (!$is_single_day): ?>
                                            <td style="text-align: center;">
                                                <span style="color: var(--danger); font-weight: 800;"><?php echo $days_missed; ?> /
                                                    <?php echo $operating_days_count; ?> days</span>
                                            </td>
                                            <td style="text-align: center;">
                                                <span class="badge-absent"><?php echo $miss_pct; ?>% Missed</span>
                                            </td>
                                        <?php else: ?>
                                            <td style="text-align: center;"><span class="badge-absent">ABSENT</span></td>
                                        <?php endif; ?>

                                        <td>
                                            <div>
                                                <strong><?php echo htmlspecialchars($st['guardian_name'] ?: 'Not specified'); ?></strong>
                                            </div>
                                            <div style="font-size: 12px; color: var(--text-muted);">
                                                <?php if (!empty($st['guardian_phone'])): ?>
                                                    <i class="fa-solid fa-phone" style="font-size: 10px; color: var(--brand-text);"></i>
                                                    <?php echo htmlspecialchars($st['guardian_phone']); ?>
                                                <?php endif; ?>
                                                <?php if (!empty($st['guardian_email'])): ?>
                                                    &bull; <i class="fa-solid fa-envelope"
                                                        style="font-size: 10px; color: var(--success);"></i>
                                                    <?php echo htmlspecialchars($st['guardian_email']); ?>
                                                <?php endif; ?>
                                            </div>
                                        </td>

                                        <td style="text-align: center; white-space: nowrap;">
                                            <?php if (!empty($st['guardian_phone'])): ?>
                                                <a href="tel:<?php echo htmlspecialchars($st['guardian_phone']); ?>"
                                                    class="btn-call" title="Call Guardian">
                                                    <i class="fa-solid fa-phone"></i> Call
                                                </a>
                                            <?php elseif (!empty($st['guardian_email'])): ?>
                                                <a href="mailto:<?php echo htmlspecialchars($st['guardian_email']); ?>?subject=Attendance Alert for <?php echo urlencode($st['name']); ?>"
                                                    class="btn-call" title="Send Email">
                                                    <i class="fa-solid fa-envelope"></i> Email
                                                </a>
                                            <?php else: ?>
                                                <span style="color: var(--text-muted); font-size: 11px;">No contact</span>
                                            <?php endif; ?>
                                        </td>
                                    </tr>
                                <?php endwhile; else: ?>
                                <tr>
                                    <td colspan="7"
                                        style="text-align: center; padding: 35px; color: var(--success); font-weight: 700;">
                                        <i class="fa-solid fa-circle-check"
                                            style="font-size: 28px; margin-bottom: 8px; display: block;"></i>
                                        100% Perfect Attendance! No absences recorded for this period.
                                    </td>
                                </tr>
                            <?php endif; ?>
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    </div>

    <!-- Chart.js Configuration -->
    <script>
        // 1. Trend Chart (Hourly or Daily)
        const trendCtx = document.getElementById('trendChart').getContext('2d');
        const isSingleDay = <?php echo $is_single_day ? 'true' : 'false'; ?>;

        new Chart(trendCtx, {
            type: isSingleDay ? 'bar' : 'line',
            data: {
                labels: <?php echo json_encode($chart_labels); ?>,
                datasets: isSingleDay ? [{
                    label: 'Students Scanned',
                    data: <?php echo json_encode($chart_present); ?>,
                    backgroundColor: 'rgba(37, 99, 235, 0.8)',
                    borderRadius: 6
                }] : [
                    {
                        label: 'Present Students',
                        data: <?php echo json_encode($chart_present); ?>,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        fill: true,
                        tension: 0.3
                    },
                    {
                        label: 'Absent Students',
                        data: <?php echo json_encode($chart_absent); ?>,
                        borderColor: '#ef4444',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        fill: true,
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'top', labels: { font: { weight: 'bold' } } }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: '#f1f5f9' } },
                    x: { grid: { display: false } }
                }
            }
        });

        // 2. Status Distribution Doughnut Chart
        const distCtx = document.getElementById('distChart').getContext('2d');
        new Chart(distCtx, {
            type: 'doughnut',
            data: {
                labels: ['On Time', 'Late', 'Absent'],
                datasets: [{
                    data: [<?php echo $total_on_time; ?>, <?php echo $total_late; ?>, <?php echo $total_absent; ?>],
                    backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
                    borderWidth: 2,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { font: { weight: 'bold' } } }
                }
            }
        });

        <?php if ($admin_role === 'Admin'): ?>
            // 3. Grade Comparison Bar Chart
            const gradeCtx = document.getElementById('gradeChart').getContext('2d');
            new Chart(gradeCtx, {
                type: 'bar',
                data: {
                    labels: <?php echo json_encode($grade_labels); ?>,
                    datasets: [
                        {
                            label: 'Attendance Rate (%)',
                            data: <?php echo json_encode($grade_present_rates); ?>,
                            backgroundColor: '#3b82f6',
                            borderRadius: 6
                        },
                        {
                            label: 'Absent Rate (%)',
                            data: <?php echo json_encode($grade_absent_rates); ?>,
                            backgroundColor: '#f87171',
                            borderRadius: 6
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'top', labels: { font: { weight: 'bold' } } }
                    },
                    scales: {
                        y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } },
                        x: { grid: { display: false } }
                    }
                }
            });
        <?php endif; ?>

        // 4. CSV Export Function for Absenteeism Report
        function exportAnalyticsReport() {
            let period = "<?php echo addslashes($period_label); ?>";
            let csv = "Attendance Analytics & Absenteeism Report\n";
            csv += "Period: " + period + "\n";
            csv += "Scope: <?php echo addslashes($selected_grade); ?>\n";
            csv += "Total Enrolled: <?php echo $total_enrolled; ?>, Present: <?php echo $total_present; ?>, Absent: <?php echo $total_absent; ?>, Attendance Rate: <?php echo $attendance_rate; ?>%\n\n";

            csv += "RFID,Student Name,Grade,Section,Guardian Name,Guardian Phone,Guardian Email\n";

            const table = document.getElementById('absentTable');
            table.querySelectorAll('tbody tr').forEach(row => {
                if (row.cells.length >= 6 && !row.cells[0].colSpan) {
                    let rfid = row.cells[1].innerText.trim();
                    let name = row.cells[2].innerText.trim();
                    let gradeSec = row.cells[3].innerText.trim().replace(/\n/g, ' ');
                    let guardian = row.cells[row.cells.length - 2].querySelector('strong') ? row.cells[row.cells.length - 2].querySelector('strong').innerText.trim() : '';
                    let contact = row.cells[row.cells.length - 2].querySelector('div:last-child') ? row.cells[row.cells.length - 2].querySelector('div:last-child').innerText.trim().replace(/\n/g, ' ') : '';
                    csv += `"${rfid}","${name}","${gradeSec}","","${guardian}","${contact}"\n`;
                }
            });

            let link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            link.download = "Attendance_Report_" + "<?php echo date('Ymd_His'); ?>.csv";
            link.click();
        }
    </script>

    <?php include 'chat_widget.php'; ?>
</body>

</html>
<?php
session_start();

if (!isset($_SESSION['admin_id'])) {
    header("Location: index.php");
    exit();
}

require 'connection.php';

$grade_counts = [
    'Grade 1' => 0,
    'Grade 2' => 0,
    'Grade 3' => 0,
    'Grade 4' => 0,
    'Grade 5' => 0,
    'Grade 6' => 0
];

$sql = "SELECT grade, COUNT(*) as total FROM students GROUP BY grade";
$result = $conn->query($sql);

if ($result && $result->num_rows > 0) {
    while ($row = $result->fetch_assoc()) {
        $grade_name = $row['grade'];
        if (array_key_exists($grade_name, $grade_counts)) {
            $grade_counts[$grade_name] = $row['total'];
        }
    }
}

// --- TODAY'S ATTENDANCE SNAPSHOT (FOR DASHBOARD OVERVIEW) ---
$today_date = date('Y-m-d');
$admin_role = $_SESSION['admin_role'] ?? '';
$assigned_grade = $_SESSION['assigned_grade'] ?? '';

$dash_grade_sql = ($admin_role === 'Teacher')
    ? (!empty($assigned_grade) ? " AND grade = '" . $conn->real_escape_string($assigned_grade) . "'" : " AND 1=0")
    : "";
$dash_logs_grade_sql = ($admin_role === 'Teacher')
    ? (!empty($assigned_grade) ? " AND s.grade = '" . $conn->real_escape_string($assigned_grade) . "'" : " AND 1=0")
    : "";

$dash_total_enrolled = (int) $conn->query("SELECT COUNT(*) as c FROM students WHERE status='Active'" . $dash_grade_sql)->fetch_assoc()['c'];
$dash_pres_query = "SELECT COUNT(DISTINCT a.student_id) as pres,
                           COUNT(DISTINCT CASE WHEN a.status = 'Late' THEN a.student_id END) as lates
                    FROM attendance_logs a
                    JOIN students s ON a.student_id = s.rfid
                    WHERE a.date = '$today_date' AND s.status='Active'" . $dash_logs_grade_sql;
$dash_pres_res = $conn->query($dash_pres_query);
$dash_pres_data = $dash_pres_res ? $dash_pres_res->fetch_assoc() : null;

$dash_present_today = (int) ($dash_pres_data['pres'] ?? 0);
$dash_late_today = (int) ($dash_pres_data['lates'] ?? 0);
$dash_absent_today = max(0, $dash_total_enrolled - $dash_present_today);
$dash_rate_today = ($dash_total_enrolled > 0) ? round(($dash_present_today / $dash_total_enrolled) * 100, 1) : 0;

// Build a compact recent activity stream from today's attendance rows.
$recent_activity = [];
$recent_sql = "SELECT a.student_name, a.time_in, a.time_out, a.status, s.grade, s.section
               FROM attendance_logs a
               LEFT JOIN students s ON s.rfid = a.student_id
               WHERE a.date = ?";
if ($admin_role === 'Teacher') {
    $recent_sql .= $assigned_grade !== '' ? " AND s.grade = ?" : " AND 1=0";
}
$recent_sql .= " ORDER BY a.id DESC LIMIT 30";
$recent_stmt = $conn->prepare($recent_sql);
if ($recent_stmt) {
    if ($admin_role === 'Teacher' && $assigned_grade !== '') {
        $recent_stmt->bind_param('ss', $today_date, $assigned_grade);
    } else {
        $recent_stmt->bind_param('s', $today_date);
    }
    if ($recent_stmt->execute()) {
        $recent_result = $recent_stmt->get_result();
        while ($recent_row = $recent_result->fetch_assoc()) {
            $student_label = $recent_row['student_name'] ?: 'Student';
            if (!empty($recent_row['time_in']) && $recent_row['time_in'] !== '00:00:00') {
                $recent_activity[] = [
                    'timestamp' => strtotime($today_date . ' ' . $recent_row['time_in']) ?: 0,
                    'time' => $recent_row['time_in'],
                    'name' => $student_label,
                    'grade' => $recent_row['grade'] ?? '',
                    'section' => $recent_row['section'] ?? '',
                    'action' => 'TIME IN',
                    'status' => $recent_row['status'] ?? 'Recorded',
                ];
            }
            if (!empty($recent_row['time_out']) && $recent_row['time_out'] !== '00:00:00') {
                $recent_activity[] = [
                    'timestamp' => strtotime($today_date . ' ' . $recent_row['time_out']) ?: 0,
                    'time' => $recent_row['time_out'],
                    'name' => $student_label,
                    'grade' => $recent_row['grade'] ?? '',
                    'section' => $recent_row['section'] ?? '',
                    'action' => 'TIME OUT',
                    'status' => 'Completed',
                ];
            }
        }
    }
    $recent_stmt->close();
}
usort($recent_activity, static function ($a, $b) {
    return $b['timestamp'] <=> $a['timestamp'];
});
$recent_activity = array_slice($recent_activity, 0, 8);
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <script>
        try {
            var lightDashboardDefaultKey = 'dashboard-light-default-v1';
            if (!localStorage.getItem(lightDashboardDefaultKey)) {
                if (localStorage.getItem('color-scheme') === 'dark') localStorage.removeItem('color-scheme');
                localStorage.setItem(lightDashboardDefaultKey, 'done');
            }
            document.querySelector('meta[name="color-scheme"]').content = localStorage.getItem('color-scheme') || 'light';
        } catch (e) { }
    </script>
    <title>Dashboard - Smart RFID Attendance</title>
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
        .esp-badge {
            background-color: var(--surface-2);
            color: var(--text-muted);
            padding: 8px 15px;
            border-radius: 20px;
            font-size: 13px;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            margin-top: 10px;
            transition: 0.3s;
        }

        .esp-badge--online {
            background-color: var(--success-soft);
            color: var(--success);
        }

        .esp-badge--offline {
            background-color: var(--danger-soft);
            color: var(--danger);
        }

        .stat-card {
            background: var(--surface-2);
            border-radius: 12px;
            padding: 18px;
            border-left: 4px solid var(--border-strong);
        }

        .stat-card--enrolled {
            border-left-color: var(--accent);
        }

        .stat-card--present {
            background: var(--success-soft);
            border-left-color: var(--success);
        }

        .stat-card--late {
            background: var(--warning-soft);
            border-left-color: var(--warning);
        }

        .stat-card--absent {
            background: var(--danger-soft);
            border-left-color: var(--danger);
        }

        .dashboard-shell {
            width: 100%;
            max-width: 1480px;
            margin: 0 auto;
        }

        .dashboard-header {
            align-items: center !important;
            gap: 20px;
        }

        .dashboard-header .header-title h1 {
            letter-spacing: -.035em;
        }

        .dashboard-quick-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            margin: -12px 0 24px;
        }

        .dashboard-quick-actions a {
            display: inline-flex;
            align-items: center;
            gap: 9px;
            min-height: 42px;
            padding: 0 15px;
            border: 1px solid var(--border);
            border-radius: 12px;
            background: var(--surface);
            color: var(--text);
            text-decoration: none;
            font-size: 13px;
            font-weight: 700;
            box-shadow: var(--shadow-sm);
            transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease;
        }

        .dashboard-quick-actions a:hover {
            transform: translateY(-2px);
            border-color: var(--accent);
            box-shadow: var(--shadow);
        }

        .dashboard-quick-actions a i {
            color: var(--accent);
        }

        .live-scanner-container,
        .snapshot-panel,
        .activity-panel {
            border: 1px solid var(--border);
            border-radius: 18px !important;
            box-shadow: var(--shadow-sm) !important;
        }

        .live-scanner-container {
            border-left: 4px solid var(--accent) !important;
        }

        .snapshot-panel {
            padding: 24px !important;
        }

        .dashboard-section-heading {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            margin-bottom: 16px;
        }

        .dashboard-section-heading h2 {
            color: var(--text-strong);
            font-size: 18px;
            margin: 0;
        }

        .dashboard-section-heading p {
            color: var(--text-muted);
            font-size: 12px;
            margin: 5px 0 0;
        }

        .dashboard-section-heading a {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            color: var(--accent);
            font-size: 12px;
            font-weight: 800;
            text-decoration: none;
            white-space: nowrap;
        }

        .activity-panel {
            background: var(--surface);
            padding: 22px 24px;
            margin: 0 0 24px;
        }

        .activity-list {
            display: grid;
            gap: 8px;
        }

        .activity-row {
            display: grid;
            grid-template-columns: 42px minmax(0, 1fr) auto auto;
            align-items: center;
            gap: 12px;
            padding: 11px 12px;
            border: 1px solid var(--border);
            border-radius: 13px;
            background: var(--bg);
            animation: activity-in .22s ease-out;
        }

        @keyframes activity-in {
            from {
                opacity: 0;
                transform: translateY(-5px);
            }

            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        .activity-icon {
            width: 40px;
            height: 40px;
            display: grid;
            place-items: center;
            border-radius: 12px;
            background: var(--brand-soft);
            color: var(--accent);
        }

        .activity-icon.is-in {
            background: var(--success-soft);
            color: var(--success);
        }

        .activity-icon.is-out {
            background: var(--warning-soft);
            color: var(--warning);
        }

        .activity-icon.is-alert {
            background: var(--danger-soft);
            color: var(--danger);
        }

        .activity-student {
            color: var(--text-strong);
            font-size: 13px;
            font-weight: 800;
        }

        .activity-meta {
            color: var(--text-muted);
            font-size: 11px;
            margin-top: 3px;
        }

        .activity-action {
            border-radius: 999px;
            padding: 6px 9px;
            background: var(--surface-2);
            color: var(--text-muted);
            font-size: 10px;
            font-weight: 800;
            white-space: nowrap;
        }

        .activity-action.is-in {
            background: var(--success-soft);
            color: var(--success);
        }

        .activity-action.is-out {
            background: var(--warning-soft);
            color: var(--warning);
        }

        .activity-action.is-alert {
            background: var(--danger-soft);
            color: var(--danger);
        }

        .activity-time {
            color: var(--text-muted);
            font-size: 11px;
            font-weight: 700;
            white-space: nowrap;
        }

        .activity-empty {
            padding: 24px;
            border: 1px dashed var(--border-strong);
            border-radius: 13px;
            color: var(--text-muted);
            text-align: center;
            font-size: 13px;
        }

        .stat-card {
            border: 1px solid var(--border);
            border-left-width: 4px;
        }

        @keyframes pulse {
            0% {
                transform: scale(1);
                opacity: 1;
            }

            50% {
                transform: scale(1.05);
                opacity: 0.9;
            }

            100% {
                transform: scale(1);
                opacity: 1;
            }
        }

        @media (max-width: 768px) {
            .top-header {
                flex-direction: column;
                align-items: flex-start !important;
                gap: 15px;
            }

            .live-scanner-container {
                flex-direction: column;
                text-align: center;
                gap: 20px;
            }

            .activity-row {
                grid-template-columns: 40px minmax(0, 1fr) auto;
            }

            .activity-action {
                grid-column: 2;
                justify-self: start;
            }

            .activity-time {
                grid-column: 3;
                grid-row: 1 / span 2;
            }
        }

        @media (max-width: 520px) {

            .activity-panel,
            .snapshot-panel {
                padding: 16px !important;
            }

            .dashboard-section-heading {
                align-items: flex-start;
                flex-direction: column;
            }

            .dashboard-quick-actions a {
                flex: 1 1 calc(50% - 10px);
                justify-content: center;
                padding: 0 8px;
            }
        }
    </style>
</head>

<body style="background-color: var(--bg); margin: 0; font-family: 'Inter', sans-serif;">

    <?php include 'sidebar.php'; ?>

    <div class="main-content" style="padding: 20px; position: relative; z-index: 1;">
        <div class="dashboard-shell">
            <div class="top-header dashboard-header"
                style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px;">
                <div class="header-title">
                    <h1 style="color: var(--text-strong); font-size: 26px; font-weight: 800; margin: 0;">Attendance
                        Overview</h1>
                    <div id="esp-status-badge" class="esp-badge">
                        <i id="esp-status-icon" class="fa-solid fa-circle" style="font-size: 8px;"
                            aria-hidden="true"></i> <span id="esp-status-text">Checking ESP32...</span>
                    </div>
                </div>
                <div style="text-align: right;">
                    <div id="live-date" style="color: var(--text-muted); font-size: 14px; font-weight: 500;">Loading...
                    </div>
                    <div id="live-time" style="color: var(--brand-text); font-size: 24px; font-weight: 800;">00:00:00 AM
                    </div>
                </div>
            </div>

            <nav class="dashboard-quick-actions" aria-label="Quick actions">
                <a href="records.php"><i class="fa-solid fa-users" aria-hidden="true"></i> Manage students</a>
                <a href="logs.php?date=<?php echo urlencode($today_date); ?>"><i class="fa-solid fa-clock-rotate-left"
                        aria-hidden="true"></i> Today's logs</a>
                <a href="analytics.php?period=today"><i class="fa-solid fa-chart-line" aria-hidden="true"></i> Today's
                    report</a>
                <?php if ($admin_role === 'Admin'): ?><a href="device.php"><i class="fa-solid fa-microchip"
                            aria-hidden="true"></i> Device settings</a><?php endif; ?>
            </nav>

            <div class="live-scanner-container"
                style="background: var(--surface); border-radius: 15px; padding: 35px; box-shadow: var(--shadow-sm); margin-bottom: 35px; display: flex; align-items: center; justify-content: space-between; border-left: 6px solid #3b82f6;">
                <div style="flex: 1;">
                    <h2 style="color: var(--text-strong); margin-bottom: 10px; font-size: 22px;"><i
                            class="fa-solid fa-wifi" style="color: #3b82f6; margin-right: 10px;" aria-hidden="true"></i>
                        Live Scanner</h2>
                    <p style="color: var(--text-muted); font-size: 15px;"></p>
                </div>
                <div style="flex: 1; text-align: center;">

                    <div id="live-status-box" style="width: 100%; max-width: 350px; margin: 0 auto;">
                        <div
                            style="padding: 25px; border: 2px dashed var(--border-strong); border-radius: 15px; background: var(--surface-2);">
                            <i class="fa-solid fa-wifi fa-fade"
                                style="font-size: 30px; color: #3b82f6; margin-bottom: 15px;" aria-hidden="true"></i>
                            <h3 style="color: var(--text-muted); margin: 0; font-size: 16px;">Waiting for ESP32 Scan...
                            </h3>
                        </div>
                    </div>

                </div>
            </div>

            <!-- Today's Attendance Snapshot Widget -->
            <div style="background: var(--surface); border-radius: 15px; padding: 25px; box-shadow: var(--shadow-sm); border: 1px solid var(--border); margin-bottom: 30px;"
                class="snapshot-panel">
                <div
                    style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <h2
                            style="font-size: 18px; font-weight: 800; color: var(--text-strong); margin: 0; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-chart-pie" style="color: #2563eb;" aria-hidden="true"></i> Today's
                            Attendance Snapshot
                        </h2>
                        <p style="color: var(--text-muted); font-size: 13px; margin: 3px 0 0;">Date:
                            <?php echo date('F d, Y'); ?>
                            (<?php echo $admin_role === 'Teacher' ? htmlspecialchars($assigned_grade) : 'All Grades'; ?>)
                        </p>
                    </div>
                    <a href="analytics.php?period=today"
                        style="background: var(--brand-soft); color: var(--brand-text); text-decoration: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); transition: 0.2s;">
                        <i class="fa-solid fa-arrow-trend-up" aria-hidden="true"></i> Full Analytics & Report &rarr;
                    </a>
                </div>

                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
                    <div class="stat-card stat-card--enrolled">
                        <div
                            style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">
                            Enrolled
                            Active</div>
                        <div style="font-size: 26px; font-weight: 800; color: var(--text-strong); margin-top: 4px;">
                            <?php echo number_format($dash_total_enrolled); ?>
                        </div>
                        <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Eligible students</div>
                    </div>

                    <div class="stat-card stat-card--present">
                        <div
                            style="font-size: 11px; font-weight: 700; color: var(--success); text-transform: uppercase;">
                            Present
                            Today</div>
                        <div style="font-size: 26px; font-weight: 800; color: var(--success); margin-top: 4px;">
                            <?php echo number_format($dash_present_today); ?>
                        </div>
                        <div style="font-size: 11px; color: var(--success); margin-top: 2px;">
                            <?php echo $dash_rate_today; ?>%
                            attended today</div>
                    </div>

                    <div class="stat-card stat-card--late">
                        <div
                            style="font-size: 11px; font-weight: 700; color: var(--warning); text-transform: uppercase;">
                            Late
                            Arrivals</div>
                        <div style="font-size: 26px; font-weight: 800; color: var(--warning); margin-top: 4px;">
                            <?php echo number_format($dash_late_today); ?>
                        </div>
                        <div style="font-size: 11px; color: var(--warning); margin-top: 2px;">Arrived after cutoff</div>
                    </div>

                    <div class="stat-card stat-card--absent">
                        <div
                            style="font-size: 11px; font-weight: 700; color: var(--danger); text-transform: uppercase;">
                            Absent
                            Today</div>
                        <div style="font-size: 26px; font-weight: 800; color: var(--danger); margin-top: 4px;">
                            <?php echo number_format($dash_absent_today); ?>
                        </div>
                        <div style="font-size: 11px; color: var(--danger); margin-top: 2px;">
                            <a href="analytics.php?period=today"
                                style="color: var(--danger); font-weight: 700; text-decoration: underline;">View Absent
                                Students
                                &rarr;</a>
                        </div>
                    </div>
                </div>
            </div>

            <section class="activity-panel" aria-labelledby="activity-title">
                <div class="dashboard-section-heading">
                    <div>
                        <h2 id="activity-title"><i class="fa-solid fa-bolt" style="color:var(--accent);margin-right:7px"
                                aria-hidden="true"></i> Recent attendance activity</h2>
                        <p>Today's latest check-ins and check-outs. New RFID scans appear here live.</p>
                    </div>
                    <a href="logs.php?date=<?php echo urlencode($today_date); ?>">View full history <i
                            class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                </div>
                <div class="activity-list" id="activity-list" role="list" aria-live="polite">
                    <?php if ($recent_activity):
                        foreach ($recent_activity as $event):
                            $activity_kind = $event['action'] === 'TIME IN' ? 'is-in' : 'is-out';
                            $activity_icon = $event['action'] === 'TIME IN' ? 'fa-arrow-right-to-bracket' : 'fa-arrow-right-from-bracket';
                            $activity_scope = trim(($event['grade'] ? $event['grade'] : '') . ($event['section'] ? ' · ' . $event['section'] : ''));
                            ?>
                            <div class="activity-row" role="listitem"
                                data-activity-timestamp="<?php echo (int) $event['timestamp']; ?>">
                                <span class="activity-icon <?php echo $activity_kind; ?>"><i
                                        class="fa-solid <?php echo $activity_icon; ?>" aria-hidden="true"></i></span>
                                <div>
                                    <div class="activity-student">
                                        <?php echo htmlspecialchars($event['name'], ENT_QUOTES, 'UTF-8'); ?></div>
                                    <div class="activity-meta">
                                        <?php echo htmlspecialchars($activity_scope ?: $event['status'], ENT_QUOTES, 'UTF-8'); ?>
                                    </div>
                                </div>
                                <span
                                    class="activity-action <?php echo $activity_kind; ?>"><?php echo $event['action'] === 'TIME IN' ? 'TIME IN' : 'TIME OUT'; ?></span>
                                <time class="activity-time"
                                    datetime="<?php echo htmlspecialchars($today_date . 'T' . $event['time'], ENT_QUOTES, 'UTF-8'); ?>"><?php echo date('h:i A', strtotime($event['time'])); ?></time>
                            </div>
                        <?php endforeach; else: ?>
                        <div class="activity-empty" id="activity-empty"><i class="fa-regular fa-calendar-check"
                                aria-hidden="true"></i><br>No attendance activity yet today. The first successful RFID scan
                            will appear here.</div>
                    <?php endif; ?>
                </div>
            </section>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px;">
                <?php
                // FETCH ROLE AND GRADE OF LOGGED-IN USER
                $admin_role = isset($_SESSION['admin_role']) ? $_SESSION['admin_role'] : '';
                $assigned_grade = isset($_SESSION['assigned_grade']) ? $_SESSION['assigned_grade'] : '';

                $cards = [
                    'Grade 1' => ['icon' => 'fa-child', 'bg' => '#eff6ff', 'text' => '#3b82f6'],
                    'Grade 2' => ['icon' => 'fa-child', 'bg' => '#f0fdf4', 'text' => '#22c55e'],
                    'Grade 3' => ['icon' => 'fa-child-reaching', 'bg' => '#faf5ff', 'text' => '#a855f7'],
                    'Grade 4' => ['icon' => 'fa-child-reaching', 'bg' => '#fff7ed', 'text' => '#f97316'],
                    'Grade 5' => ['icon' => 'fa-user-graduate', 'bg' => '#fef2f2', 'text' => '#ef4444'],
                    'Grade 6' => ['icon' => 'fa-user-graduate', 'bg' => '#f0fdfa', 'text' => '#14b8a6']
                ];
                foreach ($grade_counts as $grade => $count):
                    $ui = $cards[$grade];

                    // FILTER: Show only if Admin OR if it matches assigned grade
                    if ($admin_role === 'Admin' || $assigned_grade === $grade):
                        ?>
                        <div
                            style="background: var(--surface); padding: 20px; border-radius: 15px; box-shadow: var(--shadow-sm); display: flex; align-items: center; justify-content: space-between; border: 1px solid var(--border);">
                            <div>
                                <h3 style="color: var(--text-muted); font-size: 13px; margin: 0;"><?php echo $grade; ?></h3>
                                <h1 style="font-size: 28px; margin: 5px 0; color: var(--text-strong);"><?php echo $count; ?>
                                </h1>
                            </div>
                            <div
                                style="width: 50px; height: 50px; border-radius: 12px; display: flex; justify-content: center; align-items: center; background: color-mix(in srgb, <?php echo $ui['text']; ?> 18%, transparent); color: <?php echo $ui['text']; ?>;">
                                <i class="fa-solid <?php echo $ui['icon']; ?>" aria-hidden="true"></i>
                            </div>
                        </div>
                        <?php
                    endif;
                endforeach;
                ?>
            </div>
        </div>
    </div>

    <script>
        // Clock Logic (Synchronized with Server Time)
        const serverTimeMs = <?php echo time() * 1000; ?>;
        const localTimeMs = Date.now();
        const timeDiff = serverTimeMs - localTimeMs;

        function updateClock() {
            const now = new Date(Date.now() + timeDiff);
            document.getElementById('live-date').textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            document.getElementById('live-time').textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
        setInterval(updateClock, 1000);
        updateClock();

        // ==========================================
        // 🟢 ESP32 LIVE SCAN LISTENER (AJAX POLLING)
        // ==========================================
        let lastTimestamp = null;
        let isFirstLoad = true;
        let wasOnline = null;
        let scannerResetTimer = null;
        const statusBox = document.getElementById('live-status-box');
        const activityList = document.getElementById('activity-list');

        function appendLiveActivity(data) {
            if (!activityList) return;
            const emptyState = document.getElementById('activity-empty');
            if (emptyState) emptyState.remove();

            const action = String(data.action || 'SCAN');
            const isIn = action === 'TIME IN';
            const isOut = action === 'TIME OUT';
            const isAlert = action === 'ERROR' || action === 'REGISTER';
            const kind = isIn ? 'is-in' : (isOut ? 'is-out' : (isAlert ? 'is-alert' : ''));
            const iconName = isIn ? 'fa-arrow-right-to-bracket' : (isOut ? 'fa-arrow-right-from-bracket' : (isAlert ? 'fa-triangle-exclamation' : 'fa-circle-check'));
            const actionLabel = ({ 'TIME IN': 'TIME IN', 'TIME OUT': 'TIME OUT', 'REGISTER': 'NEW CARD', 'ERROR': 'REJECTED SCAN', 'DONE': 'DUPLICATE' }[action]) || 'SCAN';
            const row = document.createElement('div');
            row.className = 'activity-row';
            row.setAttribute('role', 'listitem');

            const iconWrap = document.createElement('span');
            iconWrap.className = 'activity-icon ' + kind;
            const iconElement = document.createElement('i');
            iconElement.className = 'fa-solid ' + iconName;
            iconElement.setAttribute('aria-hidden', 'true');
            iconWrap.appendChild(iconElement);

            const studentWrap = document.createElement('div');
            const student = document.createElement('div');
            student.className = 'activity-student';
            student.textContent = data.name || 'Unknown card';
            const meta = document.createElement('div');
            meta.className = 'activity-meta';
            meta.textContent = data.status || actionLabel;
            studentWrap.append(student, meta);

            const actionBadge = document.createElement('span');
            actionBadge.className = 'activity-action ' + kind;
            actionBadge.textContent = actionLabel;
            const eventTime = document.createElement('time');
            eventTime.className = 'activity-time';
            const timestamp = Number(data.timestamp) || Math.floor(Date.now() / 1000);
            eventTime.dateTime = new Date(timestamp * 1000).toISOString();
            eventTime.textContent = new Date(timestamp * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

            row.append(iconWrap, studentWrap, actionBadge, eventTime);
            activityList.prepend(row);
            while (activityList.children.length > 8) activityList.lastElementChild.remove();
        }

        function checkLiveScan() {
            // Request JSON file (Add ?t= to prevent caching)
            fetch('check_live_scan.php?t=' + Date.now())
                .then(r => r.json())
                .then(data => {
                    if (isFirstLoad) {
                        lastTimestamp = data.timestamp || null;
                        isFirstLoad = false;
                    }

                    // --- ONLINE / OFFLINE UI LOGIC ---
                    const badge = document.getElementById('esp-status-badge');
                    const icon = document.getElementById('esp-status-icon');
                    const text = document.getElementById('esp-status-text');

                    if (data.is_online) {
                        if (wasOnline !== true) {
                            badge.className = 'esp-badge esp-badge--online';
                            icon.style.animation = 'pulse 2s infinite';
                            text.textContent = 'ESP32 Wi-Fi Ready';
                            wasOnline = true;

                            // Restore default box when back online
                            statusBox.innerHTML = `
                            <div style="padding: 25px; border: 2px dashed var(--border-strong); border-radius: 15px; background: var(--surface-2);">
                                <i class="fa-solid fa-wifi fa-fade" style="font-size: 30px; color: #3b82f6; margin-bottom: 15px;" aria-hidden="true"></i>
                                <h3 style="color: var(--text-muted); margin: 0; font-size: 16px;">Waiting for ESP32 Scan...</h3>
                            </div>
                        `;
                        }
                    } else {
                        if (wasOnline !== false) {
                            badge.className = 'esp-badge esp-badge--offline';
                            icon.style.animation = 'none';
                            text.textContent = 'ESP32 Offline';
                            wasOnline = false;

                            statusBox.innerHTML = `
                            <div style="padding: 25px; border: 2px dashed var(--danger); border-radius: 15px; background: var(--danger-soft);">
                                <i class="fa-solid fa-triangle-exclamation fa-fade" style="font-size: 30px; color: var(--danger); margin-bottom: 15px;" aria-hidden="true"></i>
                                <h3 style="color: var(--danger); margin: 0; font-size: 16px;">ESP32 is Disconnected</h3>
                                <p style="color: var(--danger); font-size: 12px; margin-top: 5px;">Please check if it is plugged in.</p>
                            </div>
                        `;
                        }
                    }

                    // --- TAP EVENT LOGIC ---
                    if (data.timestamp && data.timestamp !== lastTimestamp) {
                        lastTimestamp = data.timestamp;
                        appendLiveActivity(data);

                        let actionText = "";
                        let colorTheme = "";
                        let bgTheme = "";
                        let icon = "";
                        let details = "";

                        // CHECK WHICH ACTION OCCURRED
                        if (data.action === "TIME IN") {
                            actionText = "SUCCESSFULLY LOGGED IN!";
                            colorTheme = "var(--success)";
                            bgTheme = "var(--success-soft)";
                            icon = "fa-circle-check";
                            details = `Status: <span style="color: ${colorTheme}; font-weight: bold;">${escapeHtml(data.status)}</span>`;
                        }
                        else if (data.action === "TIME OUT") {
                            actionText = "SUCCESSFULLY LOGGED OUT!";
                            colorTheme = "var(--warning)";
                            bgTheme = "var(--warning-soft)";
                            icon = "fa-circle-check";
                            details = `Have a safe trip!`;
                        }
                        else if (data.action === "DONE") {
                            // 👉 ALREADY LOGGED OUT TODAY
                            actionText = "SEE YOU NEXT TIME!";
                            colorTheme = "var(--accent)";
                            bgTheme = "var(--brand-soft)";
                            icon = "fa-handshake";
                            details = `You have already logged out today.`;
                        }
                        else if (data.action === "REGISTER") {
                            actionText = "UNREGISTERED ID!";
                            colorTheme = "var(--danger)";
                            bgTheme = "var(--danger-soft)";
                            icon = "fa-address-card";
                            details = `Please register ID: <span style="color: var(--danger); font-family: monospace;">${escapeHtml(data.rfid)}</span>`;
                        }
                        else if (data.action === "ERROR") {
                            if (data.status === "Too Early") {
                                actionText = "TOO EARLY!";
                                colorTheme = "var(--warning)";
                                bgTheme = "var(--warning-soft)";
                                icon = "fa-clock";
                                details = `Cannot time out yet. Please wait.`;
                            } else {
                                // 👉 IF AN UNREGISTERED CARD TAPS
                                actionText = "UNREGISTERED ID!";
                                colorTheme = "var(--danger)";
                                bgTheme = "var(--danger-soft)";
                                icon = "fa-circle-xmark";
                                details = `Please register ID: <span style="color: var(--danger); font-family: monospace;">${escapeHtml(data.rfid)}</span>`;
                            }
                        }

                        // DISPLAY THE BOX
                        statusBox.innerHTML = `
                        <div style="background-color: ${bgTheme}; border: 3px solid ${colorTheme}; padding: 20px; border-radius: 15px; text-align: center; box-shadow: var(--shadow); animation: pulse 0.5s ease-in-out;">
                            <div style="color: ${colorTheme}; font-size: 24px; font-weight: 900; margin-bottom: 10px;">
                                <i class="fa-solid ${icon}" aria-hidden="true"></i> ${actionText}
                            </div>
                            <div style="color: var(--text-strong); font-size: 20px; font-weight: 800; text-transform: uppercase;">
                                ${escapeHtml(data.name)}
                            </div>
                            <div style="background: var(--surface); display: inline-block; padding: 5px 15px; border-radius: 20px; margin-top: 10px; font-size: 13px; font-weight: 700; color: var(--text-muted); border: 1px solid var(--border);">
                                ${details}
                            </div>
                        </div>
                    `;

                        // After 5 seconds, revert to "Waiting..."
                        if (scannerResetTimer) clearTimeout(scannerResetTimer);
                        scannerResetTimer = setTimeout(() => {
                            if (wasOnline) {
                                statusBox.innerHTML = `
                                <div style="padding: 25px; border: 2px dashed var(--border-strong); border-radius: 15px; background: var(--surface-2);">
                                    <i class="fa-solid fa-wifi fa-fade" style="font-size: 30px; color: #3b82f6; margin-bottom: 15px;" aria-hidden="true"></i>
                                    <h3 style="color: var(--text-muted); margin: 0; font-size: 16px;">Waiting for ESP32 Scan...</h3>
                                </div>
                            `;
                            }
                        }, 5000);
                    }
                })
                .catch(err => {
                    console.log("Error:", err);
                });
        }

        function escapeHtml(value) {
            const element = document.createElement('span');
            element.textContent = String(value ?? '');
            return element.innerHTML;
        }

        setInterval(checkLiveScan, 1500);
    </script>

    <?php include 'chat_widget.php'; ?>
</body>

</html>
-- D1 schema for the Smart RFID Attendance app.
-- SQLite/D1 types are used; existing user data is imported separately.

CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    username TEXT,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    password TEXT NOT NULL,
    profile_pic TEXT,
    role TEXT NOT NULL DEFAULT 'Teacher',
    status TEXT NOT NULL DEFAULT 'Pending',
    assigned_grade TEXT,
    institutional_email TEXT
);

CREATE INDEX IF NOT EXISTS idx_admins_role_grade ON admins(role, assigned_grade, status);

CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rfid TEXT NOT NULL COLLATE NOCASE UNIQUE,
    name TEXT NOT NULL,
    grade TEXT NOT NULL,
    status TEXT DEFAULT 'Active',
    guardian_email TEXT,
    lrn TEXT,
    gender TEXT,
    birthdate TEXT,
    address TEXT,
    guardian_name TEXT,
    guardian_phone TEXT,
    section TEXT,
    photo TEXT
);

CREATE INDEX IF NOT EXISTS idx_students_grade_status ON students(grade, status);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(name);

CREATE TABLE IF NOT EXISTS attendance_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    time_in TEXT NOT NULL,
    time_out TEXT,
    status TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attendance_date_student ON attendance_logs(date, student_id, id);
CREATE INDEX IF NOT EXISTS idx_attendance_date_status ON attendance_logs(date, status);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance_logs(student_id, date);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    queries TEXT NOT NULL,
    replies TEXT NOT NULL
);

-- Website settings previously stored in time_settings.json.
CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One device's settings and hashed device key; raw key is never returned by the API.
CREATE TABLE IF NOT EXISTS device_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    config_json TEXT NOT NULL,
    time_settings_json TEXT NOT NULL,
    device_key_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Replaces esp32_ping.txt, latest_scan.json, and temp_rfid.txt.
CREATE TABLE IF NOT EXISTS device_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_ping_at INTEGER,
    latest_scan_json TEXT,
    pending_rfid TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- D1 BLOBs keep profile-photo uploads within the free D1 storage cap.
CREATE TABLE IF NOT EXISTS media_blobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_kind TEXT NOT NULL CHECK (owner_kind IN ('student', 'admin')),
    owner_id INTEGER NOT NULL,
    content_type TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(owner_kind, owner_id)
);

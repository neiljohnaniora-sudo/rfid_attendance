---
description: Software Quality Assurance (SQA), Architecture Standards, and Engineering Protocols for Smart RFID Attendance System
globs: "**/*.php, **/*.js, **/*.json"
---

# Smart RFID Attendance Management System — SQA & Standardization Rules

Welcome to the Software Quality Assurance (SQA) and Standardization Rules for the **Smart RFID Attendance Management System**. These rules enforce strict architectural discipline, database integrity, real-time IoT hardware stability (ESP32 + RC522), and zero-breakdown reliability for school attendance operations.

---

## 1. Code Quality & Architectural Standards

### Architecture Layering (PHP / MySQL + IoT)
The system is built on a clean, decoupled architecture:
- **Presentation Layer (`*.php`, `sidebar.php`, CSS, SweetAlert2):** UI screens (`dashboard.php`, `records.php`, `logs.php`, `users.php`, `settings.php`), mobile-responsive grid/flexbox layouts, scrollable modals, and interactive JavaScript modals.
- **Hardware & Ingestion Layer (`rfid_endpoint.php`, `check_live_scan.php`):** ESP32 HTTP GET listeners (`?rfid=...`, `?ping=1`), timestamp sync, double-tap prevention, and live scan JSON writer (`latest_scan.json`).
- **Data & Persistence Layer (`connection.php`, `migrate_students.php`, MySQL):** Database schemas (`admins`, `students`, `attendance_logs`, `messages`), prepared statements, dynamic column checking, and uploads directory (`uploads/students/`).

### Strict Linting & Zero-Warning Policy
- Run `php -l <file.php>` on every modified file before testing in the browser.
- **Zero-Error Enforcement:** Code must be free of syntax errors, unclosed tags, or malformed queries.
- **Type Specifier Parity:** Count `bind_param()` type characters (`s`, `i`, `d`, `b`) to guarantee they strictly match the number of variables bound.
- Avoid unhandled column errors: dynamically check existing columns with `SHOW COLUMNS FROM <table>` when writing queries that span across migration versions.

---

## 2. Core Feature Standards

1. **RFID Hardware Ingestion & Time-Window Rules (`rfid_endpoint.php`):**
   - Must handle rapid scanning, Wi-Fi reconnection, and offline heartbeat pings (`esp32_ping.txt`).
   - Read time rules from `time_settings.json`:
     - `timein_start`: Minimum time-in allowed.
     - `late_time`: Cutoff time; scans after this are flagged as `Late`, scans before are `On Time`.
     - `timeout_start`: Minimum time-out allowed (rejects accidental premature double-taps).
   - If an unknown RFID card taps, save the UID to `temp_rfid.txt` with action `REGISTER` to trigger instant auto-fill in the **Tap to Register** modal.

2. **Student Information & Photo Uploads (`records.php`):**
   - Capture all standard DepEd / school fields: LRN (12 digits), Full Name, Gender, Birthdate, Section, Grade (1–6), Address, Guardian Name, Phone, and Email.
   - All forms handling photos must have `enctype="multipart/form-data"`.
   - Store student photos in `uploads/students/` with unique sanitized filenames (`student_<id>_<timestamp>.<ext>`).
   - Always display a circular preview and table thumbnail with an automatic fallback image for students without photos.

3. **Parent Email Alerts (Google Apps Script Webhook):**
   - Automatically trigger parent email notifications on Time In and Time Out when `guardian_email` is provided.
   - Execute cURL calls with strict timeouts (max 10s) to prevent the ESP32 connection from hanging.
   - Record delivery errors into `email_error.txt` for troubleshooting.

4. **Role-Based Access Control (RBAC):**
   - **Admin:** Unrestricted access to all student records, history logs, system time settings, and user approvals.
   - **Teacher:** Restricted strictly to their assigned grade level. Queries must always filter by `WHERE grade = '$assigned_grade'`.

---

## 3. UI/UX Design System & Accessibility Standards

- **School Office & Mobile Usability:**
  - Modern typography using Segoe UI / Inter.
  - Consistent branding palette: Navy Blue (`#1e3a8a`), Royal Blue (`#2563eb`), Emerald (`#10b981`), Amber (`#f59e0b`), Crimson (`#ef4444`).
- **Modals Usability:**
  - Every modal box must have `max-height: 90vh; overflow-y: auto;` so forms with multiple fields remain 100% scrollable on laptops, tablets, and phones.
- **Action Buttons Rule:**
  - All action cells in data tables must have `white-space: nowrap;` so the Edit and Delete buttons always stay side-by-side on a single line.
- **SweetAlert2 Notifications:**
  - Replace ugly browser alert popups with rich SweetAlert2 notifications (`Swal.fire`).

---

## 4. Hardware, Network & OSI Model Troubleshooting

When diagnosing ESP32 scanner disconnects, Wi-Fi drops, or timeout errors:
- **Layer 7 (Application):** Verify query string parameters (`?rfid=...`, `?ping=1`). Check `db_error.txt`, `email_error.txt`, and HTTP response codes.
- **Layer 6 (Presentation):** Verify valid JSON formatting in `latest_scan.json` and `time_settings.json`.
- **Layer 5 (Session):** Ensure PHP `session_start()` is called before any HTML rendering or output buffering.
- **Layer 4 (Transport / LAN):** Verify the ESP32 is pointed to the correct XAMPP host IP address (e.g. `http://192.168.x.x/capstoneniel/rfid_endpoint.php`).
- **Layer 3–1 (Hardware / Physical):** Inspect RC522 SPI wiring (SDA, SCK, MOSI, MISO, RST, 3.3V power rails) and ensure steady 3.3V power to prevent brownout resets.

---

## 5. Security & Database Protection

- **100% Prepared Statements:** Never write raw string interpolation into SQL queries. Always use `$conn->prepare()` and `$stmt->bind_param()`.
- **Password Hashing:** Passwords must always be hashed with `password_hash($password, PASSWORD_DEFAULT)` and verified using `password_verify()`.
- **Credential Hygiene:** Never commit local database passwords, Railway secrets, or private tokens to Git. Keep credentials isolated and documented in `.env.example`.

---

## 6. Testing & SQA Verification Protocols

Before submitting or deploying changes:
1. **PHP Syntax Analysis:**
   ```bash
   php -l <file.php>
   ```
   *Must exit with: `No syntax errors detected`.*
2. **Column & Binding Parity Check:**
   - Verify all SQL parameter bindings match database field types.
3. **Migration Verification:**
   - When new columns are added, update `migrate_students.php` and test in the browser.
4. **CSV Export Parity:**
   - Confirm exported CSV headers match column values without index offsets.


---
name: rfid-sqa-dev
description: >-
  Standardized Software Quality Assurance (SQA), Architecture Standards, Hardware Integration,
  and Bug-Fixing Protocol for the Smart RFID School Attendance Management System (PHP/MySQL + ESP32).
  Use this skill whenever implementing features, refactoring, fixing bugs, designing UI screens/modals,
  handling student records & photos, managing RFID endpoint logic, or securing database operations.
---

# Smart RFID Attendance Management System — Engineering & SQA Protocol (SKILL)

This skill provides the mandatory protocol for designing, maintaining, securing, and testing all components of the **Smart RFID Attendance Management System** — a school-grade IoT hardware & web solution powered by PHP 8, MySQL/MariaDB (XAMPP), ESP32 (Wi-Fi + RC522 RFID), and Google Apps Script email notification dispatch.

---

## 1. Pre-Flight Inspection (Run Before Touching Code)

Before writing or modifying any code in the project, perform this 4-point impact check:

1. **Architecture & Scope Check:**
   - **Hardware/Ingestion Layer:** `rfid_endpoint.php`, `check_live_scan.php`, `latest_scan.json`, `temp_rfid.txt`, `time_settings.json`
   - **Presentation & Dashboard:** `dashboard.php`, `records.php`, `logs.php`, `users.php`, `settings.php`, `sidebar.php`
   - **Auth & Session Layer:** `index.php`, `register.php`, `logout.php`, `create_admin.php`, `reset_password.php`
   - **Database Connection & Migration:** `connection.php`, `migrate_students.php`
2. **Database Schema & Dynamic Fallback:**
   - Does your code touch `admins` or `students` table columns?
   - Always verify if the target column exists or use **dynamic column detection** (`SHOW COLUMNS FROM <table>`) before constructing `INSERT` or `UPDATE` queries to prevent fatal mysqli unhandled column exceptions.
3. **Role-Based Access Control (RBAC) Verification:**
   - If the user is an **Admin**: Full access across all grades (Grade 1–6), user account approvals, and system-wide settings.
   - If the user is a **Teacher**: Scoped strictly to their `assigned_grade`. Filter queries automatically with `WHERE grade = '$assigned_grade'`.
4. **Current Lint Status:**
   - Run `php -l <filename>` on the target file before making edits to ensure a clean baseline.

---

## 2. Core Pillars & Implementation Standards

### A. RFID Hardware & Real-time Ingestion (`rfid_endpoint.php`)
- **ESP32 Heartbeat:** Keep the `?ping=1` listener active and timestamp saved to `esp32_ping.txt` to monitor Wi-Fi readiness on the dashboard.
- **Time Limits Gating:**
  - Retrieve rules from `time_settings.json` (`timein_start`, `late_time`, `timeout_start`).
  - Reject scans that occur before `timein_start` (too early).
  - Mark scans after `late_time` as `Late`; otherwise `On Time`.
  - Block duplicate Time Out attempts before `timeout_start` to prevent accidental double-taps.
- **Unregistered Card Handling:**
  - If an RFID tag is not found in `students`, save it to `temp_rfid.txt`, mark action as `REGISTER`, and return status `Pending` for the **Tap to Register** UI modal.
- **Live Event Broadcast:**
  - Write all tap events atomically into `latest_scan.json` (`timestamp`, `rfid`, `name`, `action`, `status`) for real-time AJAX polling on `dashboard.php` and `records.php`.

### B. Student Information & Photo Management (`records.php`)
- **Required Fields:** RFID Number (unique), Full Name, LRN (12-digit Learner Reference No.), Section, Gender (`Male`/`Female`), Grade Level (Grade 1 to 6), Birthdate, Home Address, Guardian Name, Guardian Phone, Guardian Email.
- **Student Profile Photo Pipeline:**
  - Always add `enctype="multipart/form-data"` to student forms (Add, Tap to Register, Edit).
  - Validate image upload via `$_FILES['student_photo']`.
  - Save images in `uploads/students/` with unique names: `student_<id>_<timestamp>.<ext>`.
  - Ensure the target directory exists (`mkdir($upload_dir, 0777, true)`).
  - Always render a circular image preview in the UI and a table thumbnail with a reliable fallback avatar (`https://cdn-icons-png.flaticon.com/512/3135/3135715.png`).
- **CSV Export Integrity:**
  - Header order: `Grade Level, RFID Number, Student Name, LRN, Section, Gender, Status`.
  - Align cell indexes strictly with table column order (Photo is cell 0, RFID is cell 1, Name is cell 2, etc.).

### C. Parent Email Notification Engine
- **Asynchronous Webhook:** Call Google Apps Script web app endpoint via cURL with `CURLOPT_TIMEOUT` (max 10s) and `CURLOPT_SSL_VERIFYPEER = false` for local server compatibility.
- **Error Logging:** Log failed deliveries or cURL timeouts into `email_error.txt` without breaking or freezing the hardware response.

### D. User Management & Authentication (`users.php`, `settings.php`, `register.php`)
- **Password Security:** Always hash passwords using `password_hash($password, PASSWORD_DEFAULT)`. Never store plain-text passwords.
- **Account Approval Workflow:** Newly registered teacher accounts default to `role = 'Teacher'` and `status = 'Pending'`. Only an `Admin` can approve them via `settings.php` or `users.php`.

---

## 3. UI/UX Design System & Layout Standards

The system is used in busy school offices, classrooms, and gate kiosks:

- **Color Palette:**
  - Primary Brand / Header: Deep Navy Blue (`#1e3a8a` / `#1e293b`)
  - Accent / Actions: Vibrant Royal Blue (`#2563eb` / `#3b82f6`)
  - Success / On-Time: Emerald Green (`#10b981` / `#dcfce7`)
  - Warning / Late: Amber / Orange (`#f59e0b` / `#fef3c7`)
  - Danger / Delete: Crimson Red (`#ef4444` / `#fee2e2`)
  - Surface & Background: Slate Light (`#f8fafc` / `#f1f5f9`)
- **Modals Usability:**
  - Every modal box **MUST** be scrollable on all viewports:
    ```css
    .modal-box { max-height: 90vh; overflow-y: auto; }
    ```
  - Form grids must cleanly collapse from 2 columns to 1 column on mobile.
- **Action Buttons Rule:**
  - Table action cells (Edit & Delete buttons) **MUST** have `white-space: nowrap;` so icons always stay side-by-side and never break onto separate vertical rows.
- **Feedback & Alerts:**
  - Use SweetAlert2 (`Swal.fire`) for all confirmations, success prompts, and error dialogs. Never use native browser `alert()` or `confirm()`.

---

## 4. Hardware, Network & Troubleshooting Protocol

When debugging scanner drops, card read issues, or network timeouts:

- **Layer 7 (Application):** Verify HTTP GET query parameters (`?rfid=...`, `?ping=1`). Check PHP error logs and response headers.
- **Layer 6 (Presentation):** Verify JSON structure in `latest_scan.json`, `time_settings.json`, and AJAX response objects.
- **Layer 5 (Session):** Ensure `session_start()` is called at the absolute first line of protected pages, before any output.
- **Layer 4 (Transport / LAN):** Verify local IP configuration (e.g. `192.168.x.x` or `localhost`). Ensure port 80/3306 is not blocked by local Windows Defender firewall.
- **Layer 3–1 (Hardware & Physical):** Check ESP32 wiring (RC522 SPI pins: SDA, SCK, MOSI, MISO, RST, 3.3V). Check power supply stability to avoid brownout resets during Wi-Fi transmission.

---

## 5. Security & Database Protection Rules

- **Zero Raw SQL Injection:** Never concatenate `$_GET` or `$_POST` variables into SQL queries. Every query containing user input **MUST** use prepared statements:
  ```php
  $stmt = $conn->prepare("SELECT * FROM students WHERE rfid = ?");
  $stmt->bind_param("s", $rfid);
  $stmt->execute();
  ```
- **Dynamic Column Fallback:**
  When querying or inserting into columns that may have been added via migrations (e.g., `lrn`, `photo`, `institutional_email`, `phone`), always query `SHOW COLUMNS FROM <table>` first to dynamically build the query if running on an unmigrated database.
- **Secret & Credential Sanitization:**
  Never commit database root passwords, private cloud URLs, or environment secrets to public GitHub repositories. Use `.env.example` and keep sensitive configs ignored via `.gitignore`.

---

## 6. Post-Flight Quality Gate (Mandatory Verification)

After every feature addition, bug fix, or refactor, complete this verification checklist:

1. **Zero-Error PHP Lint:**
   ```bash
   php -l <modified_file.php>
   ```
   *Must output: `No syntax errors detected in ...`*
2. **Prepared Statement Parameter Parity:**
   - Count the type specifiers in `bind_param("ssss...", ...)` and verify they match the exact count of passed variables.
3. **Modal & Layout Integrity:**
   - Ensure `.modal-box` maintains `max-height: 90vh; overflow-y: auto;`.
   - Ensure table action buttons retain `white-space: nowrap;`.
4. **Photo & Uploads Directory Check:**
   - Confirm `uploads/` and `uploads/students/` exist and have write permissions.
   - Confirm default avatar fallback is in place for students without uploaded photos.

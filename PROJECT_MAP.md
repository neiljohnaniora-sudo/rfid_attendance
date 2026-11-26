# 🗺️ Project File Directory & Navigation Map
### Smart RFID School Attendance Management System (PHP/MySQL + ESP32)

This document provides a quick reference to locate, understand, and modify every file in the project.

---

## 📂 Visual Directory Tree

```
capstoneniel/
│
├── 🖥️ MAIN USER INTERFACE (Web Pages)
│   ├── index.php                # Login Page & System Entrypoint
│   ├── dashboard.php            # Main Dashboard, Live Scanner & Today's Snapshot
│   ├── analytics.php            # Attendance Analytics, Absenteeism Charts & Drill-Down
│   ├── records.php              # Student Records, Photo Uploads & Tap to Register
│   ├── logs.php                 # Attendance History Logs & Date Filter
│   ├── users.php                # User Accounts (Admin & Teacher Grade Scoping)
│   ├── settings.php             # System Settings, Profile & Time Thresholds
│   └── device.php               # Device Settings (Admin): ESP32 connection, scan, schedule, and display config
│
├── 🧩 SHARED COMPONENTS
│   ├── sidebar.php              # Navigation Sidebar (included on all pages)
│   ├── chat_widget.php          # Floating Chat Assistant Widget
│   ├── bot.php                  # Chat Assistant Backend Processor
│   ├── assets/css/theme.css     # Design system: tokens + dark mode + toasts/dialogs
│   ├── assets/js/ui.js          # Dark-mode toggle, appToast(), appConfirm()
│   └── csrf.php                 # CSRF token helpers (csrf_field / csrf_verify)
│
├── 📡 HARDWARE & REAL-TIME IOT (ESP32 Integration)
│   ├── rfid_endpoint.php        # Hardware HTTP Receiver for ESP32 (?rfid= & ?ping=1)
│   ├── esp32_config.php         # Server-pull config endpoint (?key=<device_key>)
│   ├── esp32_config.json        # Live device config (gitignored, .htaccess-denied)
│   ├── esp32_config.example.json# Config template (safe to commit)
│   ├── check_live_scan.php      # Polling script for Real-Time AJAX updates
│   ├── latest_scan.json         # Real-time state of the latest tapped RFID card
│   ├── esp32_ping.txt           # Hardware heartbeat tracker (online detection)
│   ├── temp_rfid.txt            # Buffer for new/unregistered RFID cards
│   ├── time_settings.json       # Time-in, Late cutoff, and Time-out thresholds
│   ├── .htaccess                # Blocks direct download of esp32_config.json
│   └── firmware/ESP32_CONFIG_GUIDE.md # Drop-in Arduino code for server-pull config
│
├── 🔒 AUTHENTICATION & PROCESSING
│   ├── login.php                # Form validation & session starter for login
│   ├── register.php             # Teacher registration processor (Pending status)
│   ├── logout.php               # Session termination & safe redirect
│   └── update_profile.php       # Profile information update processor
│
├── 🛠️ DATABASE & SYSTEM UTILITIES
│   ├── connection.php           # Central MySQL connection (localhost / XAMPP)
│   ├── migrate_students.php     # Auto-migration script for missing DB columns
│   ├── create_admin.php         # Standalone Emergency Admin Account Creator
│   ├── reset_password.php       # Standalone Password Reset Utility
│   ├── .env.example             # Configuration template
│   └── .gitignore               # Ignored files for Git repository
│
├── 📱 PWA & MEDIA ASSETS
│   ├── manifest.json            # Progressive Web App manifest
│   ├── sw.js                    # Service Worker for PWA
│   ├── icon-192.png             # 192x192 PWA Icon
│   ├── icon-512.png             # 512x512 PWA Icon
│   ├── attendance.png           # School / Project Logo
│   └── uploads/                 # Uploaded media storage
│       └── students/            # Student profile pictures (student_<id>_<time>.ext)
│
├── 📜 STANDARDS & SKILLS
│   ├── SKILL.md                 # Antigravity SQA Protocol (rfid-sqa-dev)
│   ├── rfid_sqa_standardization.md # System Quality Assurance & Engineering Rules
│   └── .agent/skills/           # Antigravity internal discovery folder
│
└── 🗄️ ARCHIVE (Legacy Files)
    └── archive/
        ├── absent.php           # Superseded by analytics.php
        ├── api.php              # Superseded by rfid_endpoint.php
        ├── export_excel.php     # Superseded by CSV export in records.php
        └── process_scan.php     # Superseded by rfid_endpoint.php
```

---

## 🎯 Quick Navigation: "Which file should I edit if I want to..."

| Goal | Target File |
| :--- | :--- |
| **Change the database name, user, or password** | [`connection.php`](file:///c:/xampp/htdocs/capstoneniel/connection.php) |
| **Add a new link to the left sidebar menu** | [`sidebar.php`](file:///c:/xampp/htdocs/capstoneniel/sidebar.php) |
| **Modify the live scanner screen or widgets** | [`dashboard.php`](file:///c:/xampp/htdocs/capstoneniel/dashboard.php) |
| **Modify attendance analytics, charts, or absent list** | [`analytics.php`](file:///c:/xampp/htdocs/capstoneniel/analytics.php) |
| **Add or edit student fields, modals, or CSV export** | [`records.php`](file:///c:/xampp/htdocs/capstoneniel/records.php) |
| **Modify how the ESP32 card reader logs attendance** | [`rfid_endpoint.php`](file:///c:/xampp/htdocs/capstoneniel/rfid_endpoint.php) |
| **Change Time In, Late, or Time Out rules** | [`settings.php`](file:///c:/xampp/htdocs/capstoneniel/settings.php) (saves to `time_settings.json`) |
| **Change ESP32 network, scan, display messages, or attendance scan times** | [`device.php`](file:///c:/xampp/htdocs/capstoneniel/device.php) (Admin → Device Settings) |
| **Change how the ESP32 fetches its config** | [`esp32_config.php`](file:///c:/xampp/htdocs/capstoneniel/esp32_config.php) + [`firmware/ESP32_CONFIG_GUIDE.md`](file:///c:/xampp/htdocs/capstoneniel/firmware/ESP32_CONFIG_GUIDE.md) |
| **Change colors, dark mode, or card/table styling** | [`assets/css/theme.css`](file:///c:/xampp/htdocs/capstoneniel/assets/css/theme.css) |
| **Change toast messages or the confirm dialog** | [`assets/js/ui.js`](file:///c:/xampp/htdocs/capstoneniel/assets/js/ui.js) |
| **Add CSRF protection to a new form** | [`csrf.php`](file:///c:/xampp/htdocs/capstoneniel/csrf.php) — `csrf_field()` in form, `csrf_verify()` in handler |
| **Add missing database columns automatically** | Run [`migrate_students.php`](file:///c:/xampp/htdocs/capstoneniel/migrate_students.php) in browser |
| **Create a new admin account if locked out** | Run [`create_admin.php`](file:///c:/xampp/htdocs/capstoneniel/create_admin.php) in browser |
| **Reset an account password if forgotten** | Run [`reset_password.php`](file:///c:/xampp/htdocs/capstoneniel/reset_password.php) in browser |


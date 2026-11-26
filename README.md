# Smart RFID School Attendance Management System

A web-based school attendance monitoring system integrated with ESP32 IoT RFID hardware (RC522 reader), real-time attendance logging, multi-dimensional attendance analytics, student photo management, and automated parent email notifications.

---

## 🚀 Quick Start Guide

1. **Start Apache & MySQL in XAMPP Control Panel.**
2. **Access the System in your browser:**
   - [http://localhost/capstoneniel/](http://localhost/capstoneniel/)
3. **Database Setup / Migration:**
   - If setting up on a new computer or after updating fields, run:
     👉 [http://localhost/capstoneniel/migrate_students.php](http://localhost/capstoneniel/migrate_students.php)
4. **Emergency Admin Account:**
   - If you need to create an initial Admin account:
     👉 [http://localhost/capstoneniel/create_admin.php](http://localhost/capstoneniel/create_admin.php)
5. **ESP32 Wi-Fi / Server Setup (no Arduino IDE needed):**
   - Log in as **Admin → Device Settings** and save the Wi-Fi SSID/password and server URL.
   - The ESP32 pulls these from `esp32_config.php?key=...` — see
     [firmware/ESP32_CONFIG_GUIDE.md](firmware/ESP32_CONFIG_GUIDE.md) for the one-time firmware flash.

---

## 🎨 UI Notes

- **Dark mode:** toggle in the sidebar (follows system preference by default; choice is remembered).
- **Design tokens** live in `assets/css/theme.css` — edit tokens there instead of hardcoding colors.
- **Toasts/confirmations:** `appToast(message, {type, title})` and `appConfirm({...})` from `assets/js/ui.js`
  (replaces SweetAlert2 on the admin pages).
- **CSRF:** mutating forms use `csrf_field()` / `csrf_verify()` from `csrf.php`.

---

## 📂 Project Organization & File Locator

For a complete map of all project files, categories, and quick guides on which files to edit:
👉 See **[PROJECT_MAP.md](PROJECT_MAP.md)**.


# Smart RFID Attendance · Cloudflare Free staging

This folder contains a separate Cloudflare Workers + D1 version of the PHP site. Use a free `workers.dev` address and Cloudflare's free D1 database. Keep the existing InfinityFree site, database, and ESP32 connection active until the new copy is verified with the physical reader.

## Migrated features

- Admin and Teacher sign-in, new teacher account requests, account approval, and teacher-to-grade assignments.
- Student records, search, add/edit/delete, RFID tap-to-register, photos, guardian details, and CSV export.
- Student attendance history, log filtering/deletion, analytics, grade summaries, absentee list, and CSV export.
- Profile settings, attendance time rules, light/dark theme, chat, and PWA files.
- ESP32 ping, RFID scan response text, device configuration, display messages, live scan display, and device-key rotation.
- Optional Guardian email notifications through an HTTPS Google Apps Script URL.

Attendance belongs to students. Teachers are account users assigned to a grade; those assignments show above the student list for each grade.

## Important migration notes

- Cloudflare Workers do not run PHP. This is a JavaScript rewrite with PHP-compatible UI paths and the same ESP32 endpoint paths.
- MySQL and D1 use different SQL engines. The local converter changes the provided MySQL export to SQLite/D1 SQL. D1 cannot load the `.sql` export directly.
- Existing bcrypt password hashes are verified through a small signed PHP helper on the current InfinityFree host. The helper never reads student tables or returns stored hashes. This keeps existing logins working without running password hashing on Workers Free.
- The ESP32 configuration file was not part of the public project files. Re-enter the saved reader/display settings in the Cloudflare Device Settings page; do not rotate the device key until the board can be updated too.
- Keep the current InfinityFree PHP and MySQL site available. The new D1 database is a separate copy, and the old site is the rollback option.
- Student/profile images are stored in separate `uploads/` files, not in the SQL dump. Set `LEGACY_ORIGIN` to the old HTTPS site if existing photos need to display; new uploads go to D1.
- Cloudflare Free has daily request/query limits. Keep the 8-second live reader polling and 10-second ESP32 ping unless you have checked expected use against current free-plan quotas.

## Data conversion and local check

The exported SQL file and converted import include student information and password hashes. Keep them private and do not add either file to GitHub.

From PowerShell in this folder:

```powershell
node scripts/mysql_dump_to_d1.mjs "C:\path\to\school_attendance.sql" "private-import.sql"
node --experimental-sqlite scripts/verify_private_import.mjs
```

The converter prints table counts only. `private-import.sql` is ignored by Git. The verifier loads the migration and import into an in-memory SQLite database and prints counts only. It does not contact Cloudflare.

Before connecting a Cloudflare account, run the local Worker integration check with sample records:

```powershell
node --experimental-sqlite scripts/smoke_worker_local.mjs
```

This uses an in-memory database and mocked external services. It does not upload records, contact Apps Script, or change the ESP32.

## Cloudflare setup (free plan)

1. Install Node.js, then run `npm install` in this folder.
2. Create one free D1 database with `npx wrangler d1 create smart-rfid-attendance`. Copy its ID into `wrangler.jsonc` at `d1_databases[0].database_id`.
3. Create the empty tables: `npx wrangler d1 migrations apply smart-rfid-attendance --remote`.
4. Import the private converted records: `npx wrangler d1 execute smart-rfid-attendance --remote --file=private-import.sql`. This targets the D1 database named in `wrangler.jsonc`; check that database name/ID first.
5. Set the Worker secrets in the same Cloudflare account:

   ```powershell
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put LEGACY_AUTH_SECRET
   ```

   Use a different random value for each. Make `LEGACY_AUTH_SECRET` at least 32 characters and enter the same value in the InfinityFree PHP configuration. Do not send either value in chat or commit them.

6. In the existing InfinityFree website root, upload `legacy_auth_bridge.php` as `cloudflare_auth_bridge.php`. In its private `config.local.php`, add:

   ```php
   'legacy_auth_secret' => 'THE_SAME_PRIVATE_VALUE_AS_LEGACY_AUTH_SECRET',
   ```

   Set `LEGACY_AUTH_URL` in the Worker's `wrangler.jsonc` vars to `https://YOUR_OLD_SITE/cloudflare_auth_bridge.php`. Set `LEGACY_ORIGIN` to the old site's HTTPS origin if old uploaded photos should continue to show. Those are public URLs; they are not passwords.

7. Run `npm run dev` and check the pages and ESP32 endpoint contract locally. The sign-in bridge needs the public InfinityFree HTTPS helper URL.
8. Deploy the Worker to the free `workers.dev` address with `npx wrangler deploy`. Do not add a paid custom domain or paid storage.
9. Sign in to the Cloudflare copy, verify users/records/assigned teachers, save the display and time settings, and only then decide whether to move the ESP32. Keep the original site online while you try the new reader endpoint.

## Firmware cutover

The worker keeps these public paths and response formats:

- `GET /rfid_endpoint.php?ping=1` returns plain text `PING_OK`.
- `GET /rfid_endpoint.php?rfid=<uid>` returns the `SUCCESS:`, `WARNING:`, or `REGISTERED:` text used by the ESP32.
- `GET /esp32_config.php?key=<device_key>` returns device and display settings without sending the key back.

Before changing the reader, confirm that its firmware supports server-pulled settings (see `firmware/ESP32_CONFIG_GUIDE.md`). On the Cloudflare Device Settings page, enter the same device key shown by the current site and copy the existing Wi-Fi, display, and timing values. Set the Cloudflare `server_url` to the new `workers.dev` origin.

Keep the InfinityFree site active while you test the web app and database. When ready to switch the reader, open Device Settings on the current site and change only its `server_url` to the new `workers.dev` origin, leaving its existing device key unchanged. Firmware with server-pull support should fetch that change from the old endpoint, then start pinging and sending scans to Cloudflare. Confirm that the Cloudflare dashboard sees the reader online and that one test student scan appears before turning off the old site. If the installed sketch does not support remote server settings, update the config URL/key in Arduino IDE and flash it while keeping the old site available for rollback.

## Sensitive files

Do not commit the MySQL dump, `private-import.sql`, `config.local.php`, `.dev.vars`, device config JSON, Wi-Fi credentials, device keys, or student uploads. The repository ignore rules cover these project paths.

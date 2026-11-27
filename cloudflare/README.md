# Smart RFID Attendance on Cloudflare

This version runs entirely as a Cloudflare Worker with a D1 database and static assets. It does not depend on an external PHP or MySQL host. The Worker keeps the existing page and ESP32 endpoint paths so the converted app and reader can use the same routes.

## Included features

- Admin and Teacher sign-in, teacher account requests, approvals, and grade assignments.
- Student records, guardian details, RFID tap-to-register, student attendance, exports, analytics, and history.
- Device settings for the ESP32 reader and its display, attendance times, profile settings, theme, and chat.
- D1-backed photo storage for new student and profile uploads.
- The ESP32 endpoints `/rfid_endpoint.php` and `/esp32_config.php`.

Attendance is for students. Teacher accounts are assigned to grades and those assignments appear in records and reports.

## Cloudflare-only authentication

The imported admin and teacher passwords use PHP bcrypt hashes. The browser uses the bundled `bcryptjs` library to derive the bcrypt value; the Worker checks it without calling a PHP host. Passwords are sent only to the Worker over HTTPS as bcrypt-derived values, not as plaintext. The D1 copy of each hash is protected with a Cloudflare Worker secret (`PASSWORD_PEPPER`). On an account's first successful sign-in, its imported hash is upgraded to that protected format.

The Worker also needs `SESSION_SECRET` for signed sessions. Keep both secrets in the ignored local `.dev.vars` file for local development, and set them as Worker secrets for deployment. Never commit `.dev.vars` or share its values.

## Current Cloudflare database

The `wrangler.jsonc` file is already configured for the Cloudflare account and D1 database. The initial schema and private MySQL export have been applied to that D1 database. The private converted import is kept in `private-import.sql`, which is ignored by Git.

For a fresh setup, convert and verify the private export locally, then apply migrations and import it:

```powershell
npm install
node scripts/mysql_dump_to_d1.mjs "C:\path\to\school_attendance.sql" "private-import.sql"
node --experimental-sqlite scripts/verify_private_import.mjs
npx wrangler d1 migrations apply smart-rfid-attendance --remote
npx wrangler d1 execute smart-rfid-attendance --remote --file=private-import.sql
```

`private-import.sql`, the source MySQL dump, Wi-Fi settings, device keys, and student photo files are private data; do not commit them.

## Deploy

From this folder, set the two Worker secrets (use strong, random values and keep them private):

```powershell
npx wrangler secret put SESSION_SECRET
npx wrangler secret put PASSWORD_PEPPER
```

Then deploy the Worker and its `public/` assets:

```powershell
npx wrangler deploy
```

The result is available at the `workers.dev` URL Wrangler prints. Cloudflare Free has daily request and D1 limits; keep the reader polling intervals conservative.

## ESP32 setup

This app preserves the reader endpoints:

- `GET /rfid_endpoint.php?ping=1` returns `PING_OK`.
- `GET /rfid_endpoint.php?rfid=<uid>` returns the reader's attendance or registration response.
- `GET /esp32_config.php?key=<device_key>` returns device and display settings without returning the key.

After deployment, the board must use the Cloudflare `workers.dev` origin over HTTPS. If the installed firmware has a remote server-URL setting already configured, update it through Device Settings before the old server is shut down. Otherwise, update the URL in the ESP32 sketch and flash it from Arduino IDE. Keep the current reader key unchanged unless you are also updating the key in the firmware. Configure the Cloudflare Device Settings with the board's current key and display/timing values before testing scans.

## Photos

New uploads are stored in D1 and are served only to signed-in users with permission. Existing photo references are not part of the SQL export; copy their referenced image files into D1 before expecting those photos to appear in the Cloudflare site.

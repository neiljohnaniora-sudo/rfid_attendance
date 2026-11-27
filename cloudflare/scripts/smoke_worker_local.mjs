// In-memory Worker smoke check. Uses only fake school records and never calls Cloudflare.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import worker from '../src/index.js';
import fs from 'node:fs';

const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../migrations/0001_initial.sql', import.meta.url), 'utf8'));
db.exec(fs.readFileSync(new URL('../migrations/0002_auth_rate_limits.sql', import.meta.url), 'utf8'));
const adminPasswordHash = await bcrypt.hash('local-test-password', 10);
const teacherPasswordHash = await bcrypt.hash('local-test-password', 10);
const pendingPasswordHash = await bcrypt.hash('local-test-password', 10);
db.prepare('INSERT INTO admins(id,full_name,username,email,password,role,status,assigned_grade) VALUES(?,?,?,?,?,?,?,?)')
  .run(1, 'Test Admin', 'testadmin', 'admin@example.test', adminPasswordHash, 'Admin', 'Active', null);
db.prepare('INSERT INTO admins(id,full_name,username,email,password,role,status,assigned_grade) VALUES(?,?,?,?,?,?,?,?)')
  .run(2, 'Test Teacher', 'teacher', 'teacher@example.test', teacherPasswordHash, 'Teacher', 'Active', 'Grade 1');
db.prepare('INSERT INTO admins(id,full_name,username,email,password,role,status,assigned_grade) VALUES(?,?,?,?,?,?,?,?)')
  .run(3, 'Pending Teacher', 'pending', 'pending@example.test', pendingPasswordHash, 'Teacher', 'Pending', 'Grade 2');
db.exec([
  "INSERT INTO students(rfid,name,grade,status,section,guardian_name,guardian_email) VALUES",
  "('TEST-100','Sample Student One','Grade 1','Active','A','Sample Guardian','guardian@example.test'),",
  "('TEST-200','Sample Student Two','Grade 2','Active','B','','');",
  "INSERT INTO messages(queries,replies) VALUES ('attendance','Check the attendance logs page.');",
].join('\n'));

class LocalD1 {
  constructor(database) { this.database = database; }
  prepare(sql) {
    const adapter = this;
    let values = [];
    return {
      bind(...next) { values = next; return this; },
      async first() { return adapter.database.prepare(sql).get(...values) ?? null; },
      async all() { return { results: adapter.database.prepare(sql).all(...values) }; },
      async run() {
        const result = adapter.database.prepare(sql).run(...values);
        return { meta: { last_row_id: Number(result.lastInsertRowid ?? 0), changes: Number(result.changes ?? 0) } };
      },
    };
  }
}

const sessionSecret = 'local-smoke-session-secret-32-characters-minimum';
const passwordPepper = 'local-smoke-password-pepper-secret-32-characters';
const originalFetch = globalThis.fetch;
const sentEmail = [];
globalThis.fetch = async (input, init = {}) => {
  const destination = new URL(String(input));
  if (destination.hostname === 'script.google.com') {
    sentEmail.push({ to: destination.searchParams.get('to'), subject: destination.searchParams.get('subject') });
    return new Response('OK');
  }
  return originalFetch(input, init);
};

const env = {
  DB: new LocalD1(db),
  SESSION_SECRET: sessionSecret,
  PASSWORD_PEPPER: passwordPepper,
  ASSETS: { fetch: async () => new Response('<!doctype html><title>test shell</title>', { headers: { 'Content-Type': 'text/html' } }) },
};
const pending = [];
const ctx = { waitUntil(promise) { pending.push(promise); } };
const base = 'https://smoke.workers.dev';
async function call(path, options = {}, client = null) {
  const method = options.method || 'GET';
  const headers = new Headers(options.headers || {});
  if (client?.cookie) headers.set('Cookie', client.cookie);
  if (client?.csrf && !['GET', 'HEAD'].includes(method)) headers.set('X-CSRF-Token', client.csrf);
  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }
  const response = await worker.fetch(new Request(base + path, { method, headers, body }), env, ctx);
  const contentType = response.headers.get('Content-Type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  return { response, data };
}
async function signIn(email) {
  const saltResult = await call('/api/auth/salt', { method: 'POST', body: { email } });
  assert.equal(saltResult.response.status, 200, 'login salt should be available');
  const passwordHash = await bcrypt.hash('local-test-password', saltResult.data.salt);
  const { response, data } = await call('/api/auth/login', { method: 'POST', body: { email, password_hash: passwordHash } });
  assert.equal(response.status, 200, 'Cloudflare-only login should work: ' + JSON.stringify(data));
  const cookie = (response.headers.get('Set-Cookie') || '').split(';')[0];
  assert.ok(cookie.startsWith('smart_attendance_session='), 'login should set a session cookie');
  return { cookie, csrf: data.csrfToken, user: data.user };
}

try {
  let result = await call('/api/health');
  assert.equal(result.response.status, 200);
  assert.equal(result.data.ok, true);
  result = await call('/api/auth/me');
  assert.equal(result.response.status, 401);

  const admin = await signIn('admin@example.test');
  assert.equal(admin.user.role, 'Admin');
  result = await call('/api/dashboard', {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.summary.enrolled, 2);
  assert.equal(result.data.by_grade.length, 2);

  result = await call('/api/students?per_page=100', {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.total, 2);
  assert.deepEqual(result.data.assignments['Grade 1'], ['Test Teacher']);

  const teacher = await signIn('teacher@example.test');
  result = await call('/api/students?per_page=100', {}, teacher);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.total, 1, 'teachers should only see their assigned grade');
  assert.equal(result.data.students[0].grade, 'Grade 1');

  result = await call('/api/students', { method: 'POST', body: {
    name: 'Temporary Student', rfid: 'TEMP-300', grade: 'Grade 6', status: 'Active', section: 'T',
  } }, teacher);
  assert.equal(result.response.status, 201);
  const studentId = result.data.id;
  result = await call('/api/students/' + studentId, { method: 'GET' }, teacher);
  assert.equal(result.data.student.grade, 'Grade 1', 'teacher-created students stay in the teacher grade');
  result = await call('/api/students/' + studentId, { method: 'PUT', body: {
    name: 'Temporary Student Updated', rfid: 'TEMP-300', grade: 'Grade 6', status: 'Active', section: 'T',
  } }, teacher);
  assert.equal(result.response.status, 200);
  result = await call('/api/students/' + studentId, { method: 'DELETE', body: {} }, teacher);
  assert.equal(result.response.status, 200);

  result = await call('/api/logs?per_page=10', {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.logs.length, 0);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila' }).format(new Date());
  result = await call('/api/analytics?start_date=' + today + '&end_date=' + today, {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.is_single_day, true);
  assert.equal(result.data.summary.absent, 2);
  assert.equal(result.data.hourly.length, 0);

  result = await call('/api/users', { method: 'GET' }, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.users.length, 3);
  result = await call('/api/settings', { method: 'GET' }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/settings/profile', { method: 'PUT', body: {
    full_name: 'Updated Test Admin', email: 'updated-admin@example.test', phone: '555-0100',
    address: 'Local test address', institutional_email: 'it@example.test',
  } }, admin);
  assert.equal(result.response.status, 200, 'profile details should save');
  assert.equal(result.data.user.full_name, 'Updated Test Admin');
  admin.cookie = (result.response.headers.get('Set-Cookie') || '').split(';')[0];
  assert.ok(admin.cookie.startsWith('smart_attendance_session='), 'profile save should refresh the session cookie');
  result = await call('/api/auth/me', {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.user.full_name, 'Updated Test Admin', 'the sidebar session name should refresh after a profile save');
  assert.equal(result.data.user.email, 'updated-admin@example.test');
  result = await call('/api/settings', { method: 'GET' }, admin);
  assert.equal(result.data.profile.full_name, 'Updated Test Admin', 'the profile details should persist in the database');
  assert.equal(result.data.profile.email, 'updated-admin@example.test');
  result = await call('/api/settings/time', { method: 'PUT', body: {
    timein_start: '00:00', late_time: '23:59', timeout_start: '00:00',
  } }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/settings', {}, admin);
  assert.deepEqual(result.data.time_settings, { timein_start: '00:00', late_time: '23:59', timeout_start: '00:00' }, 'attendance times should persist after save');
  result = await call('/api/settings/email', { method: 'PUT', body: { google_script_url: 'https://example.test/not-a-script' } }, admin);
  assert.equal(result.response.status, 400);

  result = await call('/api/users', { method: 'POST', body: {
    full_name: 'Temporary Teacher', email: 'temporary@example.test', username: 'temporary',
    password_hash: await bcrypt.hash('temporary-password', 12), role: 'Teacher', status: 'Pending', assigned_grade: 'Grade 3',
  } }, admin);
  assert.equal(result.response.status, 201);
  const usersAfterCreate = await call('/api/users', { method: 'GET' }, admin);
  const temporaryUser = usersAfterCreate.data.users.find(user => user.email === 'temporary@example.test');
  assert.ok(temporaryUser, 'Admin should be able to create a teacher account');
  result = await call('/api/settings/users/' + temporaryUser.id + '/approve', { method: 'POST', body: {} }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/users/' + temporaryUser.id, { method: 'PUT', body: {
    full_name: 'Temporary Teacher', email: 'temporary@example.test', role: 'Teacher',
    status: 'Active', assigned_grade: 'Grade 4', username: 'temporary',
  } }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/users/' + temporaryUser.id, { method: 'DELETE', body: {} }, admin);
  assert.equal(result.response.status, 200);

  result = await call('/api/device', { method: 'PUT', body: {
    device_key: 'local-smoke-device-key', server_url: base, wifi_ssid: 'test-network',
    device_name: 'Test reader', location: 'Test entrance', ping_interval_sec: 10,
    config_poll_sec: 300, scan_debounce_ms: 1500, enabled: true,
    timein_start: '00:00', late_time: '23:59', timeout_start: '00:00',
    display: { enabled: true, type: 'lcd_i2c_16x2', i2c_address: '0x27', brightness: 255, rotation: 0, result_timeout_sec: 4, idle_line_1: 'Ready', idle_line_2: 'Tap a card' },
  } }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/device', {}, admin);
  assert.equal(result.data.config.device_name, 'Test reader', 'device settings should persist after save');
  assert.equal(result.data.config.display.idle_line_1, 'Ready');
  result = await call('/esp32_config.php?key=local-smoke-device-key');
  assert.equal(result.response.status, 200);
  assert.equal(result.data.device_key, undefined, 'ESP32 config must never return its key');
  assert.equal(result.data.device_name, 'Test reader');
  result = await call('/api/device/rotate-key', { method: 'POST', body: {} }, admin);
  assert.equal(result.response.status, 200);
  assert.ok(result.data.device_key);
  result = await call('/rfid_endpoint.php?ping=1');
  assert.equal(result.response.status, 200);
  assert.equal(result.data, 'PING_OK');
  result = await call('/rfid_endpoint.php');
  assert.match(result.data, /Waiting for RFID data/);
  result = await call('/rfid_endpoint.php?rfid=NEW-CARD');
  assert.match(result.data, /^REGISTERED:/);
  result = await call('/api/live-scan', {}, admin);
  assert.equal(result.data.action, 'REGISTER');
  result = await call('/api/students', { method: 'POST', body: {
    name: 'Smoke Student', rfid: 'SMOKE-ATTENDANCE', grade: 'Grade 1', status: 'Active',
    section: 'S', guardian_name: 'Smoke Guardian', guardian_email: 'smoke.guardian@example.test',
  } }, admin);
  assert.equal(result.response.status, 201);
  const smokeStudentId = result.data.id;
  const upload = new FormData();
  upload.append('photo', new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }), 'sample.png');
  result = await call('/api/photos/student/' + smokeStudentId, { method: 'POST', body: upload }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/photos/student/' + smokeStudentId, {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('Content-Type'), 'image/png');
  result = await call('/api/settings/email', { method: 'PUT', body: {
    google_script_url: 'https://script.google.com/macros/s/local-smoke/exec',
  } }, admin);
  assert.equal(result.response.status, 200);
  result = await call('/api/settings', {}, admin);
  assert.equal(result.data.google_script_url, 'https://script.google.com/macros/s/local-smoke/exec', 'guardian email setting should persist after save');
  result = await call('/rfid_endpoint.php?rfid=SMOKE-ATTENDANCE');
  assert.match(result.data, /^SUCCESS: Time In/);
  result = await call('/api/live-scan', {}, admin);
  assert.equal(result.data.action, 'TIME IN');
  result = await call('/rfid_endpoint.php?rfid=SMOKE-ATTENDANCE');
  assert.match(result.data, /^SUCCESS: Time Out/);
  await Promise.allSettled(pending);
  assert.equal(sentEmail.length, 2, 'successful time-in and time-out should send guardian email hooks');
  result = await call('/api/logs?date=' + today + '&per_page=10', {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.logs.length, 1);
  result = await call('/api/analytics?start_date=' + today + '&end_date=' + today, {}, admin);
  assert.equal(result.response.status, 200);
  assert.equal(result.data.summary.present, 1);
  assert.equal(result.data.summary.absent, 2);
  assert.equal(result.data.hourly.length, 1);
  result = await call('/api/export/students.csv?grade=Grade%201', {}, admin);
  assert.equal(result.response.status, 200);
  assert.match(result.data, /Student Name/);
  result = await call('/api/export/logs.csv?date=' + today, {}, admin);
  assert.equal(result.response.status, 200);
  assert.match(result.data, /Smoke Student/);
  result = await call('/api/chat', { method: 'POST', body: { text: 'attendance' } }, admin);
  assert.equal(result.data.reply, 'Check the attendance logs page.');

  const denied = await call('/api/settings/time', { method: 'PUT', body: {
    timein_start: '07:00', late_time: '08:00', timeout_start: '15:00',
  } }, teacher);
  assert.equal(denied.response.status, 403, 'teachers must not change global time rules');
  const noCsrf = await call('/api/settings/time', { method: 'PUT', body: {
    timein_start: '07:00', late_time: '08:00', timeout_start: '15:00',
  } }, { cookie: admin.cookie, csrf: '' });
  assert.equal(noCsrf.response.status, 403, 'writes require a CSRF token');
  result = await call('/logout.php');
  assert.equal(result.response.status, 302);
  result = await call('/dashboard.php');
  assert.equal(result.response.status, 200, 'legacy PHP page paths should serve the SPA shell');

  console.log('PASS: Cloudflare-only auth, admin/teacher scope, CRUD, photos, reports, notifications, device config, RFID, chat, CSRF, and legacy page routes.');
} finally {
  await Promise.allSettled(pending);
  globalThis.fetch = originalFetch;
  db.close();
}

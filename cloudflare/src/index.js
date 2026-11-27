const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SESSION_COOKIE = 'smart_attendance_session';
const SESSION_SECONDS = 60 * 60 * 8;
const VALID_GRADES = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
const APP_PAGE_PATHS = new Set(['/index.php', '/login.php', '/register.php', '/dashboard.php', '/analytics.php', '/records.php', '/users.php', '/logs.php', '/settings.php', '/device.php', '/profile.php']);
const TIME_DEFAULTS = { timein_start: '07:00', late_time: '08:00', timeout_start: '15:00' };
const DEVICE_DEFAULTS = {
  device_key: '', wifi_ssid: '', wifi_password: '', server_url: '',
  device_name: 'Main Gate Reader', location: 'Main Entrance',
  ping_interval_sec: 10, config_poll_sec: 300, scan_debounce_ms: 1500, enabled: true,
  display: {
    enabled: true, type: 'lcd_i2c_16x2', i2c_address: '0x27', brightness: 255,
    rotation: 0, result_timeout_sec: 4,
    idle_line_1: 'Smart Attendance', idle_line_2: 'Tap your ID card',
    success_line_1: '{name}', success_line_2: 'Attendance saved',
    unknown_line_1: 'Card not found', unknown_line_2: 'Ask office staff',
    error_line_1: 'Please try again', error_line_2: 'Check the reader',
  },
};

const json = (value, status = 200, extraHeaders = {}) => new Response(JSON.stringify(value), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders },
});
const text = (value, status = 200, headers = {}) => new Response(value, {
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});
const error = (message, status = 400, code = 'bad_request') => json({ error: code, message }, status);

function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}
function fromB64url(value) {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), ch => ch.charCodeAt(0));
}
function randomToken(bytes = 24) {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return [...value].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
  return [...signature].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function createSession(user, csrfToken, secret) {
  const payload = b64url(encoder.encode(JSON.stringify({
    id: user.id, name: user.full_name, email: user.email, role: user.role,
    grade: user.assigned_grade ?? '', csrf: csrfToken, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
  })));
  return `${payload}.${await hmacHex(secret, payload)}`;
}
async function readSession(request, secret) {
  if (!secret || secret.length < 32) return null;
  const cookie = request.headers.get('Cookie') ?? '';
  const raw = cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  if (!raw) return null;
  const [payload, signature, extra] = raw.split('.');
  if (!payload || !signature || extra) return null;
  let payloadBytes;
  try { payloadBytes = fromB64url(payload); } catch { return null; }
  if (!stringEqual(await hmacHex(secret, payload), signature)) return null;
  let session;
  try { session = JSON.parse(decoder.decode(payloadBytes)); } catch { return null; }
  if (!session?.id || !session?.exp || session.exp < Math.floor(Date.now() / 1000)) return null;
  return session;
}
function sessionCookie(value, maxAge = SESSION_SECONDS, secure = true) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
async function requestJson(request, maxBytes = 1_000_000) {
  const length = Number(request.headers.get('Content-Length') ?? 0);
  if (length > maxBytes) throw new Error('Request is too large.');
  const raw = await request.text();
  if (encoder.encode(raw).length > maxBytes) throw new Error('Request is too large.');
  return raw ? JSON.parse(raw) : {};
}
function cleanString(value, max = 255) { return String(value ?? '').trim().slice(0, max); }
function isEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function userFromSession(session) {
  return { id: session.id, full_name: session.name, email: session.email, role: session.role, assigned_grade: session.grade ?? '' };
}
function canManageGrade(session, grade) {
  return session.role === 'Admin' || (session.role === 'Teacher' && session.grade && session.grade === grade);
}
function requireAdmin(session) { return session?.role === 'Admin'; }
function requireCsrf(request, session) {
  const token = request.headers.get('X-CSRF-Token') ?? '';
  return Boolean(session?.csrf && token && token === session.csrf);
}
function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function formatDateTimeManila(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value ?? '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
    displayTime: `${new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true }).format(date)}`,
  };
}
function minutesOf(value, fallback) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? ''));
  if (!match) return fallback;
  const hour = Number(match[1]), minute = Number(match[2]);
  return hour < 24 && minute < 60 ? hour * 60 + minute : fallback;
}
function timeMinutes(value) {
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
}
async function getTimeSettings(db) {
  const row = await db.prepare("SELECT setting_value FROM app_settings WHERE setting_key='time_settings'").first();
  if (!row?.setting_value) return { ...TIME_DEFAULTS };
  try { return { ...TIME_DEFAULTS, ...JSON.parse(row.setting_value) }; } catch { return { ...TIME_DEFAULTS }; }
}
async function saveTimeSettings(db, value) {
  const settings = {
    timein_start: cleanString(value.timein_start, 5),
    late_time: cleanString(value.late_time, 5),
    timeout_start: cleanString(value.timeout_start, 5),
  };
  if (Object.values(settings).some(time => !/^\d{2}:\d{2}$/.test(time))) throw new Error('Enter valid 24-hour times.');
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO app_settings(setting_key, setting_value, updated_at) VALUES('time_settings', ?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=excluded.updated_at`)
    .bind(JSON.stringify(settings), now).run();
  return settings;
}
async function getDeviceRow(db) {
  const row = await db.prepare('SELECT config_json, time_settings_json, device_key_hash FROM device_config WHERE id=1').first();
  if (!row) return null;
  try {
    return { config: { ...DEVICE_DEFAULTS, ...JSON.parse(row.config_json), display: { ...DEVICE_DEFAULTS.display, ...(JSON.parse(row.config_json).display ?? {}) } }, device_key_hash: row.device_key_hash };
  } catch { return null; }
}
async function ensureDeviceState(db) {
  await db.prepare('INSERT OR IGNORE INTO device_state(id) VALUES(1)').run();
}
async function storeLatestScan(db, scan) {
  await ensureDeviceState(db);
  await db.prepare('UPDATE device_state SET latest_scan_json=?, pending_rfid=?, updated_at=? WHERE id=1')
    .bind(JSON.stringify(scan), scan.action === 'REGISTER' ? scan.rfid : null, new Date().toISOString()).run();
}

function parseBcryptHash(value) {
  const match = /^\$(2[aby])\$(\d{2})\$([./A-Za-z0-9]{53})$/.exec(String(value ?? ''));
  if (!match) return null;
  const cost = Number(match[2]);
  if (!Number.isInteger(cost) || cost < 4 || cost > 14) return null;
  return {
    canonical: `$2b$${match[2]}$${match[3]}`,
    salt: `$2b$${match[2]}$${match[3].slice(0, 22)}`,
    cost,
  };
}

function parseStoredPassword(value) {
  const stored = String(value ?? '');
  const protectedMatch = /^cfbcrypt\$(2b)\$(\d{2})\$([./A-Za-z0-9]{22})\$([0-9a-f]{64})$/.exec(stored);
  if (protectedMatch) {
    const cost = Number(protectedMatch[2]);
    if (cost >= 4 && cost <= 14) {
      return { kind: 'protected', salt: `$2b$${protectedMatch[2]}$${protectedMatch[3]}`, cost, verifier: protectedMatch[4] };
    }
  }
  const legacy = parseBcryptHash(stored);
  return legacy ? { kind: 'legacy', ...legacy } : null;
}

async function storeClientBcryptHash(value, pepper) {
  if (!pepper || pepper.length < 32) throw new Error('Cloudflare password protection is not configured.');
  const parsed = parseBcryptHash(value);
  if (!parsed) throw new Error('The password could not be saved. Refresh the page and try again.');
  const checksum = parsed.canonical.split('$')[3];
  const verifier = await hmacHex(pepper, parsed.canonical);
  return `cfbcrypt$2b$${String(parsed.cost).padStart(2, '0')}$${checksum.slice(0, 22)}$${verifier}`;
}

async function loginRateLimit(db, request, email, pepper) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const ipBucket = await hmacHex(pepper, `login-ip:${ip}`);
  const emailBucket = await hmacHex(pepper, `login-email:${email}`);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / 600) * 600;
  const buckets = [{ key: ipBucket, limit: 50 }, { key: emailBucket, limit: 20 }];
  for (const bucket of buckets) {
    await db.prepare(`INSERT INTO auth_rate_limits(bucket_hash, window_start, attempts) VALUES(?,?,1)
      ON CONFLICT(bucket_hash) DO UPDATE SET
        attempts=CASE WHEN auth_rate_limits.window_start=excluded.window_start THEN auth_rate_limits.attempts+1 ELSE 1 END,
        window_start=excluded.window_start`).bind(bucket.key, windowStart).run();
    const row = await db.prepare('SELECT attempts FROM auth_rate_limits WHERE bucket_hash=?').bind(bucket.key).first();
    if (Number(row?.attempts ?? 0) > bucket.limit) return false;
  }
  if (Math.random() < 0.02) await db.prepare('DELETE FROM auth_rate_limits WHERE window_start<?').bind(windowStart - 3600).run();
  return true;
}

async function handleLoginSalt(request, env) {
  let input;
  try { input = await requestJson(request, 2048); } catch { return error('Invalid sign-in request.', 400); }
  const email = cleanString(input.email, 150).toLowerCase();
  if (!isEmail(email)) return error('Enter a valid email address.', 400);
  const user = await env.DB.prepare('SELECT password FROM admins WHERE email=? LIMIT 1').bind(email).first();
  const stored = parseStoredPassword(user?.password);
  return json({ salt: stored?.salt ?? '$2b$10$......................' });
}

async function handleLogin(request, env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.PASSWORD_PEPPER || env.PASSWORD_PEPPER.length < 32) return error('The sign-in service is not configured yet.', 503, 'auth_unavailable');
  let input;
  try { input = await requestJson(request, 4096); } catch { return error('Invalid login request.', 400); }
  const email = cleanString(input.email, 150).toLowerCase();
  const submitted = parseBcryptHash(input.password_hash);
  if (!isEmail(email) || !submitted) return error('Enter your email and password.', 400);
  if (!await loginRateLimit(env.DB, request, email, env.PASSWORD_PEPPER)) return error('Too many sign-in attempts. Wait a few minutes and try again.', 429, 'rate_limited');
  const user = await env.DB.prepare(`SELECT id, full_name, email, password, role, status, assigned_grade
    FROM admins WHERE email=? LIMIT 1`).bind(email).first();
  if (!user) return error('Check your email and password, then try again.', 401, 'login_failed');
  if (user.status === 'Pending') return error('An Admin must approve your account before you can sign in.', 403, 'account_pending');
  const stored = parseStoredPassword(user.password);
  if (!stored || stored.cost !== submitted.cost || stored.salt !== submitted.salt) return error('Check your email and password, then try again.', 401, 'login_failed');
  const valid = stored.kind === 'legacy'
    ? stringEqual(stored.canonical, submitted.canonical)
    : stringEqual(stored.verifier, await hmacHex(env.PASSWORD_PEPPER, submitted.canonical));
  if (!valid) return error('Check your email and password, then try again.', 401, 'login_failed');
  if (stored.kind === 'legacy') {
    const upgraded = await storeClientBcryptHash(submitted.canonical, env.PASSWORD_PEPPER);
    await env.DB.prepare('UPDATE admins SET password=? WHERE id=? AND password=?').bind(upgraded, user.id, user.password).run();
  }
  const csrfToken = randomToken(24);
  const token = await createSession(user, csrfToken, env.SESSION_SECRET ?? '');
  return json({ user: userFromSession({ id: user.id, name: user.full_name, email: user.email, role: user.role, grade: user.assigned_grade }), csrfToken }, 200,
    { 'Set-Cookie': sessionCookie(token, SESSION_SECONDS, new URL(request.url).protocol === 'https:') });
}

async function handleRegister(request, env) {
  let input;
  try { input = await requestJson(request, 8192); } catch { return error('Invalid registration request.', 400); }
  const fullName = cleanString(input.full_name, 100);
  const email = cleanString(input.email, 150).toLowerCase();
  const grade = cleanString(input.assigned_grade, 50);
  if (!fullName || !isEmail(email) || !parseBcryptHash(input.password_hash) || !VALID_GRADES.includes(grade)) {
    return error('Enter a valid name, email, password (8+ characters), and grade.', 400);
  }
  let passwordHash;
  try { passwordHash = await storeClientBcryptHash(input.password_hash, env.PASSWORD_PEPPER ?? ''); }
  catch (e) { return error(e.message, 503, 'auth_unavailable'); }
  try {
    await env.DB.prepare(`INSERT INTO admins(full_name, username, email, phone, address, password, role, status, assigned_grade, institutional_email)
      VALUES(?, ?, ?, ?, ?, ?, 'Teacher', 'Pending', ?, ?)`)
      .bind(fullName, cleanString(input.username, 100) || null, email, cleanString(input.phone, 20), cleanString(input.address, 1000), passwordHash, grade, cleanString(input.institutional_email, 150) || null).run();
  } catch (e) {
    return error(/UNIQUE|constraint/i.test(String(e)) ? 'Email already exists.' : 'Registration could not be saved.', 409, 'registration_failed');
  }
  return json({ ok: true, message: 'Your account is created. Please wait for Admin approval.' }, 201);
}

async function handleAuthRoute(request, env, session, url) {
  const path = url.pathname;
  if (path === '/api/auth/salt' && request.method === 'POST') return handleLoginSalt(request, env);
  if (path === '/api/auth/login' && request.method === 'POST') return handleLogin(request, env);
  if (path === '/api/auth/register' && request.method === 'POST') return handleRegister(request, env);
  if (path === '/api/auth/me' && request.method === 'GET') {
    if (!session) return error('Sign in to continue.', 401, 'authentication_required');
    const profile = await env.DB.prepare('SELECT profile_pic FROM admins WHERE id=?').bind(session.id).first();
    return json({ user: { ...userFromSession(session), has_profile_pic: Boolean(profile?.profile_pic) }, csrfToken: session.csrf });
  }
  if (path === '/api/auth/logout' && request.method === 'POST') {
    if (session && !requireCsrf(request, session)) return error('Refresh the page and try again.', 403, 'csrf_failed');
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0, new URL(request.url).protocol === 'https:') });
  }
  return null;
}

function stringEqual(a, b) {
  const left = encoder.encode(String(a)), right = encoder.encode(String(b));
  let diff = left.length ^ right.length;
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}
async function sha256Hex(value) {
  const result = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  return [...result].map(x => x.toString(16).padStart(2, '0')).join('');
}

async function handleEsp32Config(request, env, url) {
  const key = url.searchParams.get('key') ?? '';
  if (!key) return json({ error: 'missing_key' }, 400);
  const device = await getDeviceRow(env.DB);
  if (!device) return json({ error: 'config_unavailable' }, 503);
  const requestedHash = await sha256Hex(key);
  if (!stringEqual(requestedHash, device.device_key_hash)) return json({ error: 'invalid_key' }, 403);
  const config = { ...device.config };
  delete config.device_key;
  config.rfid_endpoint = `${String(config.server_url || new URL(request.url).origin).replace(/\/$/, '')}/rfid_endpoint.php`;
  config.config_endpoint = 'esp32_config.php';
  config.server_time = Math.floor(Date.now() / 1000);
  config.time_settings = await getTimeSettings(env.DB);
  return json(config, 200, { 'Cache-Control': 'no-store' });
}

async function sendGuardianEmail(env, to, subject, body) {
  try {
    const row = await env.DB.prepare("SELECT setting_value FROM app_settings WHERE setting_key='google_script_url'").first();
    const scriptUrl = String(row?.setting_value ?? '').trim();
    if (!scriptUrl || !to) return;
    const target = new URL(scriptUrl);
    if (target.protocol !== 'https:' || target.hostname !== 'script.google.com' || !target.pathname.startsWith('/macros/s/')) return;
    target.searchParams.set('to', to);
    target.searchParams.set('subject', subject);
    target.searchParams.set('body', body);
    target.searchParams.set('name', 'Smart Attendance');
    await fetch(target, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000) });
  } catch (e) {
    console.error('Guardian email webhook failed:', e instanceof Error ? e.message : 'unknown');
  }
}

async function handleRfid(request, env, url, ctx) {
  if (url.searchParams.has('ping')) {
    await ensureDeviceState(env.DB);
    await env.DB.prepare('UPDATE device_state SET last_ping_at=?, updated_at=? WHERE id=1')
      .bind(Math.floor(Date.now() / 1000), new Date().toISOString()).run();
    return text('PING_OK');
  }
  if (!url.searchParams.has('rfid')) return text('Smart Attendance Endpoint: Waiting for RFID data...');
  const rfid = cleanString(url.searchParams.get('rfid'), 50);
  if (!rfid) return text('ERROR: RFID is required', 400);
  const student = await env.DB.prepare(`SELECT id, rfid, name, grade, status, guardian_email
    FROM students WHERE rfid=? COLLATE NOCASE LIMIT 1`).bind(rfid).first();
  const dateTime = formatDateTimeManila();
  let event;
  if (!student || student.status !== 'Active') {
    event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid, name: 'Unknown', grade: '', action: 'REGISTER', status: 'Pending' };
    await storeLatestScan(env.DB, event);
    return text('REGISTERED: New Card Scanned');
  }

  const times = await getTimeSettings(env.DB);
  const current = timeMinutes(dateTime.time.slice(0, 5));
  const start = minutesOf(times.timein_start, 7 * 60);
  const late = minutesOf(times.late_time, 8 * 60);
  const timeout = minutesOf(times.timeout_start, 15 * 60);
  const lastLog = await env.DB.prepare(`SELECT id, time_out FROM attendance_logs
    WHERE date=? AND student_id=? ORDER BY id DESC LIMIT 1`).bind(dateTime.date, student.rfid).first();
  if (!lastLog) {
    if (current < start) {
      event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid: student.rfid, name: student.name, grade: student.grade, action: 'ERROR', status: 'Too Early' };
      await storeLatestScan(env.DB, event);
      return text('WARNING: Too early to time in!');
    }
    const status = current > late ? 'Late' : 'On Time';
    await env.DB.prepare(`INSERT INTO attendance_logs(date, student_id, student_name, time_in, status)
      VALUES(?, ?, ?, ?, ?)`)
      .bind(dateTime.date, student.rfid, student.name, dateTime.time, status).run();
    event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid: student.rfid, name: student.name, grade: student.grade, action: 'TIME IN', status };
    await storeLatestScan(env.DB, event);
    if (student.guardian_email) ctx?.waitUntil?.(sendGuardianEmail(env, student.guardian_email, `Attendance Alert: TIME IN - ${student.name}`, `Good day,\n\nNotice: Your child, ${student.name}, has safely logged IN to the school premises today at ${dateTime.displayTime}.\nStatus: ${status}\n\nThank you,\nSmart Attendance System`));
    return text(`SUCCESS: Time In - ${student.name}`);
  }
  if (!lastLog.time_out || lastLog.time_out === '00:00:00') {
    if (current < timeout) {
      event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid: student.rfid, name: student.name, grade: student.grade, action: 'ERROR', status: 'Too Early' };
      await storeLatestScan(env.DB, event);
      return text('WARNING: Too early to time out!');
    }
    await env.DB.prepare('UPDATE attendance_logs SET time_out=? WHERE id=?').bind(dateTime.time, lastLog.id).run();
    event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid: student.rfid, name: student.name, grade: student.grade, action: 'TIME OUT', status: 'Completed' };
    await storeLatestScan(env.DB, event);
    if (student.guardian_email) ctx?.waitUntil?.(sendGuardianEmail(env, student.guardian_email, `Attendance Alert: TIME OUT - ${student.name}`, `Good day,\n\nNotice: Your child, ${student.name}, has safely logged OUT of the school premises today at ${dateTime.displayTime}.\n\nThank you,\nSmart Attendance System`));
    return text(`SUCCESS: Time Out - ${student.name}`);
  }
  event = { timestamp: Math.floor(Date.now() / 1000), date: dateTime.date, time: dateTime.displayTime, rfid: student.rfid, name: student.name, grade: student.grade, action: 'DONE', status: 'Already Timed Out' };
  await storeLatestScan(env.DB, event);
  return text('WARNING: Already Timed Out for today!');
}

async function handleDevicePublicRoute(request, env, url, ctx) {
  if (url.pathname === '/rfid_endpoint.php' && request.method === 'GET') return handleRfid(request, env, url, ctx);
  if (url.pathname === '/esp32_config.php' && request.method === 'GET') return handleEsp32Config(request, env, url);
  return null;
}

async function handleDashboard(env, session) {
  const today = formatDateTimeManila().date;
  const gradeClause = session.role === 'Teacher' ? ' AND grade=?' : '';
  const bindGrade = session.role === 'Teacher' ? [session.grade || ''] : [];
  const enrolled = await env.DB.prepare(`SELECT COUNT(*) AS c FROM students WHERE status='Active'${gradeClause}`).bind(...bindGrade).first();
  const present = await env.DB.prepare(`SELECT COUNT(DISTINCT a.student_id) AS c FROM attendance_logs a
    JOIN students s ON s.rfid=a.student_id WHERE a.date=? AND s.status='Active'${session.role === 'Teacher' ? ' AND s.grade=?' : ''}`)
    .bind(today, ...(session.role === 'Teacher' ? [session.grade || ''] : [])).first();
  const late = await env.DB.prepare(`SELECT COUNT(DISTINCT a.student_id) AS c FROM attendance_logs a
    JOIN students s ON s.rfid=a.student_id WHERE a.date=? AND s.status='Active' AND a.status='Late'${session.role === 'Teacher' ? ' AND s.grade=?' : ''}`)
    .bind(today, ...(session.role === 'Teacher' ? [session.grade || ''] : [])).first();
  const recent = await env.DB.prepare(`SELECT a.id, a.date, a.student_id AS rfid, a.student_name AS name,
    a.time_in, a.time_out, a.status, s.grade FROM attendance_logs a LEFT JOIN students s ON s.rfid=a.student_id
    WHERE a.date=?${session.role === 'Teacher' ? ' AND s.grade=?' : ''} ORDER BY a.id DESC LIMIT 8`)
    .bind(today, ...(session.role === 'Teacher' ? [session.grade || ''] : [])).all();
  const gradeTotals = await env.DB.prepare(`SELECT grade,COUNT(*) AS enrolled FROM students
    WHERE status='Active'${gradeClause} GROUP BY grade ORDER BY grade`).bind(...bindGrade).all();
  const total = Number(enrolled?.c ?? 0), onCampus = Number(present?.c ?? 0);
  const state = await env.DB.prepare('SELECT last_ping_at FROM device_state WHERE id=1').first();
  const device = await getDeviceRow(env.DB);
  const pingInterval = Math.max(5, Math.min(300, Number(device?.config?.ping_interval_sec ?? 10)));
  const age = state?.last_ping_at ? Math.max(0, Math.floor(Date.now() / 1000) - Number(state.last_ping_at)) : null;
  return json({
    date: today,
    summary: { enrolled: total, present: onCampus, late: Number(late?.c ?? 0), absent: Math.max(0, total - onCampus), attendance_rate: total ? Math.round(onCampus * 100 / total) : 0 },
    device_online: age !== null && age <= Math.max(15, pingInterval * 2 + 5),
    by_grade: gradeTotals.results ?? [],
    recent: recent.results ?? [],
  });
}

async function studentList(request, env, session, url) {
  const requestedGrade = cleanString(url.searchParams.get('grade'), 50);
  const normalizedGrade = requestedGrade === 'all' ? '' : requestedGrade;
  const grade = session.role === 'Teacher' ? session.grade : normalizedGrade;
  if (session.role === 'Teacher' && !VALID_GRADES.includes(session.grade)) return json({ students: [], total: 0, page: 1, page_count: 0, assignments: {} });
  if (grade && !VALID_GRADES.includes(grade)) return error('Choose a valid grade.', 400);
  const search = cleanString(url.searchParams.get('search') ?? url.searchParams.get('q'), 100);
  const status = cleanString(url.searchParams.get('status'), 20);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const perPage = Math.min(100, Math.max(10, Number.parseInt(url.searchParams.get('per_page') ?? '50', 10) || 50));
  let where = ' WHERE 1=1';
  const binds = [];
  if (grade) { where += ' AND s.grade=?'; binds.push(grade); }
  if (search) { where += ' AND (s.name LIKE ? OR s.rfid LIKE ? OR s.lrn LIKE ?)'; binds.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  if (status) { where += ' AND s.status=?'; binds.push(status); }
  const count = await env.DB.prepare(`SELECT COUNT(*) AS c FROM students s${where}`).bind(...binds).first();
  const rows = await env.DB.prepare(`SELECT s.* FROM students s${where} ORDER BY s.grade, s.name COLLATE NOCASE LIMIT ? OFFSET ?`)
    .bind(...binds, perPage, (page - 1) * perPage).all();
  const assignments = {};
  if (session.role === 'Admin') {
    const teachers = await env.DB.prepare(`SELECT full_name, assigned_grade FROM admins
      WHERE role='Teacher' AND status IN ('Active','Approved') AND assigned_grade IS NOT NULL ORDER BY full_name COLLATE NOCASE`).all();
    for (const teacher of teachers.results ?? []) {
      if (!assignments[teacher.assigned_grade]) assignments[teacher.assigned_grade] = [];
      assignments[teacher.assigned_grade].push(teacher.full_name);
    }
  } else if (session.grade) {
    assignments[session.grade] = [session.name];
  }
  return json({ students: rows.results ?? [], assignments, total: Number(count?.c ?? 0), page, per_page: perPage, page_count: Math.ceil(Number(count?.c ?? 0) / perPage) });
}

function normalizeStudentInput(input, session, existing = null) {
  const grade = session.role === 'Teacher' ? session.grade : cleanString(input.grade ?? existing?.grade, 50);
  const student = {
    name: cleanString(input.name ?? existing?.name, 100),
    rfid: cleanString(input.rfid ?? existing?.rfid, 50),
    grade,
    status: cleanString(input.status ?? existing?.status ?? 'Active', 20),
    guardian_email: cleanString(input.guardian_email ?? existing?.guardian_email, 255),
    lrn: cleanString(input.lrn ?? existing?.lrn, 20),
    gender: cleanString(input.gender ?? existing?.gender, 20),
    birthdate: cleanString(input.birthdate ?? existing?.birthdate, 10),
    address: cleanString(input.address ?? existing?.address, 1000),
    guardian_name: cleanString(input.guardian_name ?? existing?.guardian_name, 100),
    guardian_phone: cleanString(input.guardian_phone ?? existing?.guardian_phone, 20),
    section: cleanString(input.section ?? existing?.section, 50),
    photo: existing?.photo ?? null,
  };
  if (!student.name || !student.rfid || !VALID_GRADES.includes(student.grade)) throw new Error('Name, RFID, and a valid grade are required.');
  if (!['Active', 'Inactive'].includes(student.status)) throw new Error('Choose a valid student status.');
  if (student.birthdate && !/^\d{4}-\d{2}-\d{2}$/.test(student.birthdate)) throw new Error('Enter a valid birth date.');
  if (student.guardian_email && !isEmail(student.guardian_email)) throw new Error('Enter a valid guardian email.');
  return student;
}

async function getStudentForRole(env, session, id) {
  const student = await env.DB.prepare('SELECT * FROM students WHERE id=?').bind(id).first();
  if (!student || !canManageGrade(session, student.grade)) return null;
  return student;
}

async function handleStudentRoute(request, env, session, url) {
  const match = /^\/api\/students(?:\/(\d+))?$/.exec(url.pathname);
  if (!match) return null;
  const id = match[1] ? parseId(match[1]) : null;
  if (match[1] && !id) return error('Invalid student id.', 400);
  if (request.method === 'GET' && !id) return studentList(request, env, session, url);
  if (request.method === 'POST' && !id) {
    let input; try { input = await requestJson(request); } catch { return error('Invalid student details.', 400); }
    let student; try { student = normalizeStudentInput(input, session); } catch (e) { return error(e.message, 400); }
    if (!canManageGrade(session, student.grade)) return error('You cannot manage this grade.', 403, 'forbidden');
    try {
      const result = await env.DB.prepare(`INSERT INTO students(rfid,name,grade,status,guardian_email,lrn,gender,birthdate,address,guardian_name,guardian_phone,section,photo)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(student.rfid, student.name, student.grade, student.status, student.guardian_email || null, student.lrn || null, student.gender || null, student.birthdate || null, student.address || null, student.guardian_name || null, student.guardian_phone || null, student.section || null, null).run();
      return json({ ok: true, id: result.meta?.last_row_id ?? null }, 201);
    } catch (e) { return error(/UNIQUE|constraint/i.test(String(e)) ? 'That RFID is already registered.' : 'Student could not be saved.', 409, 'student_save_failed'); }
  }
  if (!id) return null;
  if (request.method === 'GET') {
    const student = await getStudentForRole(env, session, id);
    return student ? json({ student }) : error('Student not found or access denied.', 404, 'not_found');
  }
  if (request.method === 'PUT') {
    const existing = await getStudentForRole(env, session, id);
    if (!existing) return error('Student not found or access denied.', 404, 'not_found');
    let input; try { input = await requestJson(request); } catch { return error('Invalid student details.', 400); }
    let student; try { student = normalizeStudentInput(input, session, existing); } catch (e) { return error(e.message, 400); }
    try {
      await env.DB.prepare(`UPDATE students SET rfid=?,name=?,grade=?,status=?,guardian_email=?,lrn=?,gender=?,birthdate=?,address=?,guardian_name=?,guardian_phone=?,section=? WHERE id=?`)
        .bind(student.rfid, student.name, student.grade, student.status, student.guardian_email || null, student.lrn || null, student.gender || null, student.birthdate || null, student.address || null, student.guardian_name || null, student.guardian_phone || null, student.section || null, id).run();
      return json({ ok: true });
    } catch (e) { return error(/UNIQUE|constraint/i.test(String(e)) ? 'That RFID is already registered.' : 'Student could not be updated.', 409, 'student_update_failed'); }
  }
  if (request.method === 'DELETE') {
    const existing = await getStudentForRole(env, session, id);
    if (!existing) return error('Student not found or access denied.', 404, 'not_found');
    await env.DB.prepare('DELETE FROM media_blobs WHERE owner_kind=? AND owner_id=?').bind('student', id).run();
    await env.DB.prepare('DELETE FROM students WHERE id=?').bind(id).run();
    return json({ ok: true });
  }
  return error('Method not allowed.', 405, 'method_not_allowed');
}

async function handleUsersRoute(request, env, session, url) {
  if (!url.pathname.startsWith('/api/users')) return null;
  if (!requireAdmin(session)) return error('Admin access is required.', 403, 'forbidden');
  const match = /^\/api\/users(?:\/(\d+))?$/.exec(url.pathname);
  if (!match) return error('Unknown user route.', 404, 'not_found');
  const id = match[1] ? parseId(match[1]) : null;
  if (match[1] && !id) return error('Invalid user id.', 400);
  if (request.method === 'GET' && !id) {
    const result = await env.DB.prepare(`SELECT id, full_name, username, email, phone, address, role, status, assigned_grade, institutional_email
      FROM admins ORDER BY id DESC`).all();
    return json({ users: result.results ?? [] });
  }
  if (request.method === 'POST' && !id) {
    let input; try { input = await requestJson(request); } catch { return error('Invalid account details.', 400); }
    const fullName = cleanString(input.full_name, 100), email = cleanString(input.email, 150).toLowerCase();
    const role = cleanString(input.role, 20), grade = cleanString(input.assigned_grade, 50);
    if (!fullName || !isEmail(email) || !parseBcryptHash(input.password_hash) || !['Admin', 'Teacher'].includes(role) || (role === 'Teacher' && !VALID_GRADES.includes(grade))) return error('Enter valid account details and a password with at least 8 characters.', 400);
    let passwordHash; try { passwordHash = await storeClientBcryptHash(input.password_hash, env.PASSWORD_PEPPER ?? ''); } catch (e) { return error(e.message, 503, 'auth_unavailable'); }
    try {
      await env.DB.prepare(`INSERT INTO admins(full_name,username,email,phone,address,password,role,status,assigned_grade,institutional_email)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(fullName, cleanString(input.username, 100) || null, email, cleanString(input.phone, 20), cleanString(input.address, 1000), passwordHash, role, cleanString(input.status, 20) || 'Active', role === 'Teacher' ? grade : null, cleanString(input.institutional_email, 150) || null).run();
      return json({ ok: true }, 201);
    } catch (e) { return error(/UNIQUE|constraint/i.test(String(e)) ? 'Email already exists.' : 'Account could not be created.', 409, 'user_save_failed'); }
  }
  if (!id) return null;
  if (request.method === 'PUT') {
    let input; try { input = await requestJson(request); } catch { return error('Invalid account details.', 400); }
    const old = await env.DB.prepare('SELECT id, role, assigned_grade FROM admins WHERE id=?').bind(id).first();
    if (!old) return error('Account not found.', 404, 'not_found');
    const fullName = cleanString(input.full_name, 100), email = cleanString(input.email, 150).toLowerCase();
    const role = cleanString(input.role, 20), grade = cleanString(input.assigned_grade, 50);
    const status = cleanString(input.status, 20);
    if (!fullName || !isEmail(email) || !['Admin', 'Teacher'].includes(role) || !['Active', 'Approved', 'Pending'].includes(status) || (role === 'Teacher' && !VALID_GRADES.includes(grade))) return error('Enter valid account details.', 400);
    let passwordHash = null;
    if (input.password_hash) {
      if (!parseBcryptHash(input.password_hash)) return error('Password must be at least 8 characters.', 400);
      try { passwordHash = await storeClientBcryptHash(input.password_hash, env.PASSWORD_PEPPER ?? ''); }
      catch (e) { return error(e.message, 503, 'auth_unavailable'); }
    }
    try {
      const update = passwordHash
        ? env.DB.prepare(`UPDATE admins SET full_name=?,email=?,role=?,status=?,assigned_grade=?,username=?,institutional_email=?,password=? WHERE id=?`)
          .bind(fullName, email, role, status, role === 'Teacher' ? grade : null, cleanString(input.username, 100) || null, cleanString(input.institutional_email, 150) || null, passwordHash, id)
        : env.DB.prepare(`UPDATE admins SET full_name=?,email=?,role=?,status=?,assigned_grade=?,username=?,institutional_email=? WHERE id=?`)
          .bind(fullName, email, role, status, role === 'Teacher' ? grade : null, cleanString(input.username, 100) || null, cleanString(input.institutional_email, 150) || null, id);
      await update.run();
      return json({ ok: true, assignment_changed: old.role !== role || old.assigned_grade !== (role === 'Teacher' ? grade : null) });
    } catch (e) { return error(/UNIQUE|constraint/i.test(String(e)) ? 'Email already exists.' : 'Account could not be updated.', 409, 'user_update_failed'); }
  }
  if (request.method === 'DELETE') {
    if (id === Number(session.id)) return error('You cannot delete your own signed-in account.', 409, 'self_delete');
    await env.DB.prepare('DELETE FROM admins WHERE id=?').bind(id).run();
    return json({ ok: true });
  }
  return error('Method not allowed.', 405, 'method_not_allowed');
}

async function handleLogsRoute(request, env, session, url) {
  const match = /^\/api\/logs(?:\/(\d+))?$/.exec(url.pathname);
  if (!match) return null;
  if (request.method === 'DELETE' && match[1]) {
    const id = parseId(match[1]);
    if (!id) return error('Invalid log id.', 400);
    const row = await env.DB.prepare(`SELECT a.id, s.grade FROM attendance_logs a
      LEFT JOIN students s ON s.rfid=a.student_id WHERE a.id=?`).bind(id).first();
    if (!row || (session.role === 'Teacher' && row.grade !== session.grade)) return error('Log not found or access denied.', 404, 'not_found');
    await env.DB.prepare('DELETE FROM attendance_logs WHERE id=?').bind(id).run();
    return json({ ok: true });
  }
  if (request.method !== 'GET' || match[1]) return error('Method not allowed.', 405, 'method_not_allowed');
  const date = cleanString(url.searchParams.get('date'), 10);
  const search = cleanString(url.searchParams.get('search'), 100);
  const requestedGrade = cleanString(url.searchParams.get('grade'), 50);
  const grade = session.role === 'Teacher' ? session.grade : (requestedGrade === 'all' ? '' : requestedGrade);
  let where = ' WHERE 1=1', binds = [];
  if (date) { if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error('Enter a valid date.', 400); where += ' AND a.date=?'; binds.push(date); }
  if (grade) { where += ' AND s.grade=?'; binds.push(grade); }
  if (session.role === 'Teacher' && !VALID_GRADES.includes(session.grade)) return json({ logs: [], total: 0, page: 1, page_count: 0 });
  if (search) { where += ' AND (a.student_name LIKE ? OR a.student_id LIKE ?)'; binds.push(`%${search}%`, `%${search}%`); }
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const perPage = Math.min(100, Math.max(10, Number.parseInt(url.searchParams.get('per_page') ?? '50', 10) || 50));
  const total = await env.DB.prepare(`SELECT COUNT(*) AS c FROM attendance_logs a LEFT JOIN students s ON s.rfid=a.student_id${where}`)
    .bind(...binds).first();
  const rows = await env.DB.prepare(`SELECT a.id,a.date,a.student_id AS rfid,a.student_name AS name,s.grade,a.time_in,a.time_out,a.status
    FROM attendance_logs a LEFT JOIN students s ON s.rfid=a.student_id${where} ORDER BY a.date DESC,a.time_in DESC LIMIT ? OFFSET ?`)
    .bind(...binds, perPage, (page - 1) * perPage).all();
  const count = Number(total?.c ?? 0);
  return json({ logs: rows.results ?? [], total: count, page, per_page: perPage, page_count: Math.ceil(count / perPage) });
}

function csvCell(value) {
  const textValue = String(value ?? '');
  return `"${textValue.replaceAll('"', '""')}"`;
}
async function handleExport(request, env, session, url) {
  if (url.pathname === '/api/export/students.csv' && request.method === 'GET') {
    let where = ' WHERE 1=1';
    const binds = [];
    const requestedGrade = cleanString(url.searchParams.get('grade'), 50);
    const grade = session.role === 'Teacher' ? session.grade : (requestedGrade === 'all' ? '' : requestedGrade);
    if (session.role === 'Teacher' && !VALID_GRADES.includes(session.grade)) return error('Grade assignment is required.', 403, 'forbidden');
    const search = cleanString(url.searchParams.get('search'), 100);
    const status = cleanString(url.searchParams.get('status'), 20);
    if (grade) { where += ' AND grade=?'; binds.push(grade); }
    if (search) { where += ' AND (name LIKE ? OR rfid LIKE ? OR lrn LIKE ?)'; binds.push(`%${search}%`, `%${search}%`, `%${search}%`); }
    if (status) { where += ' AND status=?'; binds.push(status); }
    const rows = await env.DB.prepare(`SELECT rfid,name,grade,section,gender,lrn,status,guardian_name,guardian_email,guardian_phone
      FROM students${where} ORDER BY grade,name COLLATE NOCASE`).bind(...binds).all();
    const columns = ['RFID', 'Student Name', 'Grade', 'Section', 'Gender', 'LRN', 'Status', 'Guardian Name', 'Guardian Email', 'Guardian Phone'];
    const data = (rows.results ?? []).map(row => [row.rfid,row.name,row.grade,row.section,row.gender,row.lrn,row.status,row.guardian_name,row.guardian_email,row.guardian_phone]);
    const body = `\uFEFF${[columns, ...data].map(row => row.map(csvCell).join(',')).join('\r\n')}`;
    return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="students.csv"', 'Cache-Control': 'no-store' } });
  }
  if (url.pathname === '/api/export/logs.csv' && request.method === 'GET') {
    const date = cleanString(url.searchParams.get('date'), 10);
    const requestedGrade = cleanString(url.searchParams.get('grade'), 50);
    const search = cleanString(url.searchParams.get('search'), 100);
    const grade = session.role === 'Teacher' ? session.grade : (requestedGrade === 'all' ? '' : requestedGrade);
    let where = ' WHERE 1=1', binds = [];
    if (date) { where += ' AND a.date=?'; binds.push(date); }
    if (grade) { where += ' AND s.grade=?'; binds.push(grade); }
    if (search) { where += ' AND (a.student_name LIKE ? OR a.student_id LIKE ?)'; binds.push(`%${search}%`, `%${search}%`); }
    const rows = await env.DB.prepare(`SELECT a.date,a.student_name,s.grade,a.student_id,a.time_in,a.time_out,a.status
      FROM attendance_logs a LEFT JOIN students s ON s.rfid=a.student_id${where} ORDER BY a.date DESC,a.time_in DESC LIMIT 10000`).bind(...binds).all();
    const columns = ['Date', 'Student Name', 'Grade', 'RFID', 'Time In', 'Time Out', 'Status'];
    const body = `\uFEFF${[columns, ...(rows.results ?? []).map(row => [row.date,row.student_name,row.grade,row.student_id,row.time_in,row.time_out,row.status])].map(row => row.map(csvCell).join(',')).join('\r\n')}`;
    return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="attendance-logs.csv"', 'Cache-Control': 'no-store' } });
  }
  return null;
}

async function handleAnalytics(request, env, session, url) {
  if (url.pathname !== '/api/analytics' || request.method !== 'GET') return null;
  const today = formatDateTimeManila().date;
  const endDate = cleanString(url.searchParams.get('end_date'), 10) || today;
  const defaultStart = new Date(Date.now() - 6 * 86400000);
  const startDate = cleanString(url.searchParams.get('start_date'), 10) || formatDateTimeManila(defaultStart).date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) return error('Choose a valid date range.', 400);
  const gradeInput = cleanString(url.searchParams.get('grade'), 50);
  const grade = session.role === 'Teacher' ? session.grade : (gradeInput === 'all' ? '' : gradeInput);
  if (grade && !VALID_GRADES.includes(grade)) return error('Choose a valid grade.', 400);
  if (session.role === 'Teacher' && !VALID_GRADES.includes(session.grade)) return json({ summary: {}, daily: [], by_grade: [], absentees: [], hourly: [] });
  const studentFilter = grade ? ' AND grade=?' : '';
  const total = await env.DB.prepare(`SELECT COUNT(*) AS c FROM students WHERE status='Active'${studentFilter}`)
    .bind(...(grade ? [grade] : [])).first();
  const enrolled = Number(total?.c ?? 0);
  const gradeLogFilter = grade ? ' AND s.grade=?' : '';
  const dailyResult = await env.DB.prepare(`SELECT a.date,
      COUNT(DISTINCT a.student_id) AS present,
      COUNT(DISTINCT CASE WHEN a.status IN ('On Time','On-Time') THEN a.student_id END) AS on_time,
      COUNT(DISTINCT CASE WHEN a.status='Late' THEN a.student_id END) AS late
    FROM attendance_logs a JOIN students s ON s.rfid=a.student_id
    WHERE a.date BETWEEN ? AND ? AND s.status='Active'${gradeLogFilter}
    GROUP BY a.date ORDER BY a.date`)
    .bind(startDate, endDate, ...(grade ? [grade] : [])).all();
  const isSingleDay = startDate === endDate;
  const daily = (dailyResult.results ?? []).map(row => ({
    date: row.date, present: Number(row.present ?? 0), on_time: Number(row.on_time ?? 0),
    late: Number(row.late ?? 0), absent: Math.max(0, enrolled - Number(row.present ?? 0)),
  }));
  if (isSingleDay && !daily.length) daily.push({ date: startDate, present: 0, on_time: 0, late: 0, absent: enrolled });
  const operatingDays = isSingleDay ? 1 : Math.max(1, daily.length);
  const present = daily.reduce((sum, row) => sum + row.present, 0);
  const late = daily.reduce((sum, row) => sum + row.late, 0);
  const onTime = daily.reduce((sum, row) => sum + row.on_time, 0);
  const expected = enrolled * operatingDays;
  const absent = Math.max(0, expected - present);
  const byGradeRows = await env.DB.prepare(`SELECT s.grade, COUNT(DISTINCT s.id) AS enrolled,
      COUNT(DISTINCT CASE WHEN a.student_id IS NOT NULL THEN a.student_id || '|' || a.date END) AS present,
      COUNT(DISTINCT CASE WHEN a.status IN ('On Time','On-Time') THEN a.student_id || '|' || a.date END) AS on_time,
      COUNT(DISTINCT CASE WHEN a.status='Late' THEN a.student_id || '|' || a.date END) AS late
    FROM students s LEFT JOIN attendance_logs a ON a.student_id=s.rfid AND a.date BETWEEN ? AND ?
    WHERE s.status='Active'${grade ? ' AND s.grade=?' : ''} GROUP BY s.grade ORDER BY s.grade`)
    .bind(startDate, endDate, ...(grade ? [grade] : [])).all();
  const byGrade = (byGradeRows.results ?? []).map(row => {
    const gradeEnrolled = Number(row.enrolled ?? 0), gradePresent = Number(row.present ?? 0);
    const gradeExpected = gradeEnrolled * operatingDays;
    return { grade: row.grade, enrolled: gradeEnrolled, present: gradePresent,
      on_time: Number(row.on_time ?? 0), late: Number(row.late ?? 0),
      absent: Math.max(0, gradeExpected - gradePresent),
      attendance_rate: gradeExpected ? Math.round(gradePresent * 1000 / gradeExpected) / 10 : 0 };
  });
  const absentRows = await env.DB.prepare(`SELECT s.id,s.rfid,s.photo,s.name,s.grade,s.section,s.guardian_name,s.guardian_phone,s.guardian_email,
      COUNT(DISTINCT a.date) AS days_present
    FROM students s LEFT JOIN attendance_logs a ON a.student_id=s.rfid AND a.date BETWEEN ? AND ?
    WHERE s.status='Active'${grade ? ' AND s.grade=?' : ''}
    GROUP BY s.id HAVING days_present < ? ORDER BY days_present,s.grade,s.name COLLATE NOCASE LIMIT 100`)
    .bind(startDate, endDate, ...(grade ? [grade] : []), operatingDays).all();
  const absentees = (absentRows.results ?? []).map(row => ({ ...row,
    days_present: Number(row.days_present ?? 0), days_absent: Math.max(0, operatingDays - Number(row.days_present ?? 0)),
    absence_rate: operatingDays ? Math.round((operatingDays - Number(row.days_present ?? 0)) * 1000 / operatingDays) / 10 : 0 }));
  let hourly = [];
  if (isSingleDay) {
    const hourlyRows = await env.DB.prepare(`SELECT CAST(substr(a.time_in,1,2) AS INTEGER) AS hour, COUNT(DISTINCT a.student_id) AS present
      FROM attendance_logs a JOIN students s ON s.rfid=a.student_id
      WHERE a.date=? AND s.status='Active'${gradeLogFilter} GROUP BY hour ORDER BY hour`)
      .bind(startDate, ...(grade ? [grade] : [])).all();
    hourly = (hourlyRows.results ?? []).map(row => ({ hour: Number(row.hour), present: Number(row.present ?? 0) }));
  }
  return json({ start_date: startDate, end_date: endDate, is_single_day: isSingleDay, operating_days: operatingDays,
    summary: { enrolled, present, on_time: onTime, late, absent, attendance_rate: expected ? Math.round(present * 1000 / expected) / 10 : 0,
      absence_rate: expected ? Math.round(absent * 1000 / expected) / 10 : 0 },
    daily, by_grade: byGrade, absentees, hourly });
}

async function handleSettingsRoute(request, env, session, url) {
  if (!url.pathname.startsWith('/api/settings')) return null;
  if (url.pathname === '/api/settings' && request.method === 'GET') {
    const profile = await env.DB.prepare(`SELECT id,full_name,username,email,phone,address,profile_pic,role,status,assigned_grade,institutional_email
      FROM admins WHERE id=?`).bind(session.id).first();
    const pending = requireAdmin(session) ? await env.DB.prepare(`SELECT id,full_name,email,role,assigned_grade FROM admins WHERE status='Pending' ORDER BY id DESC`).all() : { results: [] };
    const emailSetting = requireAdmin(session) ? await env.DB.prepare("SELECT setting_value FROM app_settings WHERE setting_key='google_script_url'").first() : null;
    return json({ profile, time_settings: await getTimeSettings(env.DB), pending: pending.results ?? [], google_script_url: emailSetting?.setting_value ?? '' });
  }
  if (url.pathname === '/api/settings/profile' && request.method === 'PUT') {
    let input; try { input = await requestJson(request); } catch { return error('Invalid profile details.', 400); }
    const fullName = cleanString(input.full_name, 100), email = cleanString(input.email, 150).toLowerCase();
    if (!fullName || !isEmail(email)) return error('Enter a valid name and email.', 400);
    let passwordHash = null;
    if (input.password_hash) {
      if (!parseBcryptHash(input.password_hash)) return error('Password must be at least 8 characters.', 400);
      try { passwordHash = await storeClientBcryptHash(input.password_hash, env.PASSWORD_PEPPER ?? ''); }
      catch (e) { return error(e.message, 503, 'auth_unavailable'); }
    }
    try {
      const stmt = passwordHash
        ? env.DB.prepare('UPDATE admins SET full_name=?,email=?,phone=?,address=?,institutional_email=?,password=? WHERE id=?')
          .bind(fullName,email,cleanString(input.phone,20),cleanString(input.address,1000),cleanString(input.institutional_email,150),passwordHash,session.id)
        : env.DB.prepare('UPDATE admins SET full_name=?,email=?,phone=?,address=?,institutional_email=? WHERE id=?')
          .bind(fullName,email,cleanString(input.phone,20),cleanString(input.address,1000),cleanString(input.institutional_email,150),session.id);
      await stmt.run();
      const refreshedUser = { id: session.id, full_name: fullName, email, role: session.role, assigned_grade: session.grade ?? '' };
      const refreshedSession = await createSession(refreshedUser, session.csrf, env.SESSION_SECRET ?? '');
      const secure = new URL(request.url).protocol === 'https:';
      return json({ ok: true, user: userFromSession({ ...session, name: fullName, email }), message: 'Profile saved.' }, 200, {
        'Set-Cookie': sessionCookie(refreshedSession, SESSION_SECONDS, secure),
      });
    } catch (e) { return error(/UNIQUE|constraint/i.test(String(e)) ? 'That email is already in use.' : 'Profile could not be updated.', 409); }
  }
  if (url.pathname === '/api/settings/time' && request.method === 'PUT') {
    if (!requireAdmin(session)) return error('Admin access is required.', 403, 'forbidden');
    let input; try { input = await requestJson(request); } catch { return error('Invalid time settings.', 400); }
    try {
      const times = await saveTimeSettings(env.DB, input);
      const device = await getDeviceRow(env.DB);
      if (device) await env.DB.prepare('UPDATE device_config SET time_settings_json=?,updated_at=? WHERE id=1').bind(JSON.stringify(times), new Date().toISOString()).run();
      return json({ ok: true, time_settings: times });
    } catch (e) { return error(e.message, 400); }
  }
  if (url.pathname === '/api/settings/email' && request.method === 'PUT') {
    if (!requireAdmin(session)) return error('Admin access is required.', 403, 'forbidden');
    let input; try { input = await requestJson(request, 4096); } catch { return error('Invalid email settings.', 400); }
    const value = cleanString(input.google_script_url, 500);
    if (value) {
      let target;
      try { target = new URL(value); } catch { return error('Enter a valid HTTPS Apps Script URL.', 400); }
      if (target.protocol !== 'https:' || target.hostname !== 'script.google.com' || !target.pathname.startsWith('/macros/s/')) return error('Use the HTTPS web app URL from Google Apps Script.', 400);
    }
    await env.DB.prepare(`INSERT INTO app_settings(setting_key,setting_value,updated_at) VALUES('google_script_url',?,?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_at=excluded.updated_at`)
      .bind(value, new Date().toISOString()).run();
    return json({ ok: true });
  }
  const approval = /^\/api\/settings\/users\/(\d+)\/(approve|decline)$/.exec(url.pathname);
  if (approval && request.method === 'POST') {
    if (!requireAdmin(session)) return error('Admin access is required.', 403, 'forbidden');
    const id = parseId(approval[1]);
    if (!id) return error('Invalid user id.', 400);
    if (approval[2] === 'approve') await env.DB.prepare("UPDATE admins SET status='Active' WHERE id=?").bind(id).run();
    else await env.DB.prepare('DELETE FROM admins WHERE id=? AND status=\'Pending\'').bind(id).run();
    return json({ ok: true });
  }
  return error('Unknown settings route.', 404, 'not_found');
}

async function handleDeviceRoute(request, env, session, url) {
  if (!url.pathname.startsWith('/api/device')) return null;
  if (!requireAdmin(session)) return error('Admin access is required.', 403, 'forbidden');
  const device = await getDeviceRow(env.DB);
  if (url.pathname === '/api/device' && request.method === 'GET') {
    return json({ configured: Boolean(device), config: device?.config ?? { ...DEVICE_DEFAULTS, server_url: new URL(request.url).origin }, time_settings: await getTimeSettings(env.DB) });
  }
  if (url.pathname === '/api/device' && request.method === 'PUT') {
    let input; try { input = await requestJson(request, 16384); } catch { return error('Invalid device settings.', 400); }
    const cfg = { ...DEVICE_DEFAULTS, ...(device?.config ?? {}), ...input, display: { ...DEVICE_DEFAULTS.display, ...(device?.config?.display ?? {}), ...(input.display ?? {}) } };
    cfg.device_key = cleanString(input.device_key || device?.config?.device_key || randomToken(16), 128);
    cfg.server_url = cleanString(input.server_url || device?.config?.server_url || new URL(request.url).origin, 255).replace(/\/$/, '');
    try { const u = new URL(cfg.server_url); if (!['https:', 'http:'].includes(u.protocol)) throw new Error(); } catch { return error('Enter a valid server URL.', 400); }
    cfg.wifi_ssid = cleanString(input.wifi_ssid ?? device?.config?.wifi_ssid, 100);
    cfg.wifi_password = cleanString(input.wifi_password || device?.config?.wifi_password, 200);
    cfg.device_name = cleanString(cfg.device_name, 100) || 'Main Gate Reader';
    cfg.location = cleanString(cfg.location, 100);
    cfg.ping_interval_sec = Math.max(5, Math.min(300, Number.parseInt(cfg.ping_interval_sec, 10) || 10));
    cfg.config_poll_sec = Math.max(60, Math.min(86400, Number.parseInt(cfg.config_poll_sec, 10) || 300));
    cfg.scan_debounce_ms = Math.max(250, Math.min(10000, Number.parseInt(cfg.scan_debounce_ms, 10) || 1500));
    cfg.display.brightness = Math.max(0, Math.min(255, Number.parseInt(cfg.display.brightness, 10) || 0));
    cfg.display.rotation = Math.max(0, Math.min(3, Number.parseInt(cfg.display.rotation, 10) || 0));
    cfg.display.result_timeout_sec = Math.max(1, Math.min(30, Number.parseInt(cfg.display.result_timeout_sec, 10) || 4));
    for (const key of ['idle_line_1','idle_line_2','success_line_1','success_line_2','unknown_line_1','unknown_line_2','error_line_1','error_line_2']) cfg.display[key] = cleanString(cfg.display[key], 32);
    const times = {
      timein_start: cleanString(input.timein_start ?? (await getTimeSettings(env.DB)).timein_start, 5),
      late_time: cleanString(input.late_time ?? (await getTimeSettings(env.DB)).late_time, 5),
      timeout_start: cleanString(input.timeout_start ?? (await getTimeSettings(env.DB)).timeout_start, 5),
    };
    if (Object.values(times).some(time => !/^\d{2}:\d{2}$/.test(time))) return error('Enter valid attendance times.', 400);
    const now = new Date().toISOString(), keyHash = await sha256Hex(cfg.device_key);
    await env.DB.prepare(`INSERT INTO device_config(id,config_json,time_settings_json,device_key_hash,updated_at) VALUES(1,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET config_json=excluded.config_json,time_settings_json=excluded.time_settings_json,device_key_hash=excluded.device_key_hash,updated_at=excluded.updated_at`)
      .bind(JSON.stringify(cfg), JSON.stringify(times), keyHash, now).run();
    await saveTimeSettings(env.DB, times);
    return json({ ok: true, config: cfg, time_settings: times });
  }
  if (url.pathname === '/api/device/rotate-key' && request.method === 'POST') {
    if (!device) return error('Save device settings before rotating its key.', 409);
    const cfg = { ...device.config, device_key: randomToken(16) };
    const now = new Date().toISOString();
    await env.DB.prepare('UPDATE device_config SET config_json=?,device_key_hash=?,updated_at=? WHERE id=1')
      .bind(JSON.stringify(cfg), await sha256Hex(cfg.device_key), now).run();
    return json({ ok: true, device_key: cfg.device_key, warning: 'Update the ESP32 key before the next config poll.' });
  }
  return error('Unknown device route.', 404, 'not_found');
}

async function handleLiveScan(env, session) {
  const state = await env.DB.prepare('SELECT last_ping_at,latest_scan_json FROM device_state WHERE id=1').first();
  const device = await getDeviceRow(env.DB);
  const pingInterval = Math.max(5, Math.min(300, Number(device?.config?.ping_interval_sec ?? 10)));
  const age = state?.last_ping_at ? Math.max(0, Math.floor(Date.now() / 1000) - Number(state.last_ping_at)) : null;
  const response = { timestamp: 0, is_online: age !== null && age <= Math.max(15, pingInterval * 2 + 5) };
  if (state?.latest_scan_json) {
    let scan; try { scan = JSON.parse(state.latest_scan_json); } catch { scan = null; }
    if (scan) {
      let canView = session.role !== 'Teacher';
      if (session.role === 'Teacher') {
        if (scan.action === 'REGISTER' && scan.rfid) canView = true;
        else canView = Boolean(session.grade && scan.grade === session.grade);
      }
      if (canView) Object.assign(response, scan);
    }
  }
  return json(response);
}

function photoBytes(value) {
  // D1 reads BLOB values back as a plain JavaScript array. Convert that array
  // to a byte view before using it as a Fetch Response body.
  if (Array.isArray(value)) return Uint8Array.from(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return new Uint8Array();
}

function photoResponse(blob) {
  const bytes = photoBytes(blob?.data);
  if (bytes.byteLength === 0) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  }
  const contentType = ['image/jpeg', 'image/png', 'image/webp'].includes(blob.content_type)
    ? blob.content_type
    : 'application/octet-stream';
  return new Response(bytes, { headers: {
    'Content-Type': contentType,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}

async function handleChat(request, env) {
  let input; try { input = await requestJson(request, 2048); } catch { return error('Invalid message.', 400); }
  const message = cleanString(input.text, 500);
  if (!message) return error('Type a message first.', 400);
  const row = await env.DB.prepare(`SELECT replies FROM messages WHERE
    instr(lower(?), lower(trim(queries)))>0 OR instr(lower(trim(queries)),lower(?))>0
    ORDER BY length(queries) DESC LIMIT 1`).bind(message, message).first();
  return json({ reply: row?.replies ?? "Sorry, I didn't quite understand that. Please rephrase or contact the administrator." });
}

async function handlePhotoRoute(request, env, session, url) {
  const match = /^\/api\/photos\/(student|admin)\/(\d+)$/.exec(url.pathname);
  if (!match) return null;
  const kind = match[1], id = parseId(match[2]);
  if (!id) return error('Invalid photo id.', 400);
  if (kind === 'student') {
    const student = await getStudentForRole(env, session, id);
    if (!student) return error('Photo not found or access denied.', 404, 'not_found');
    if (request.method === 'GET') {
      const blob = await env.DB.prepare('SELECT content_type,data FROM media_blobs WHERE owner_kind=? AND owner_id=?').bind(kind, id).first();
      return photoResponse(blob);
    }
    if (request.method === 'POST') return savePhoto(request, env, kind, id);
    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM media_blobs WHERE owner_kind=? AND owner_id=?').bind(kind, id).run();
      await env.DB.prepare('UPDATE students SET photo=NULL WHERE id=?').bind(id).run();
      return json({ ok: true });
    }
  } else {
    if (id !== Number(session.id) && !requireAdmin(session)) return error('Photo access denied.', 403, 'forbidden');
    const profile = await env.DB.prepare('SELECT profile_pic FROM admins WHERE id=?').bind(id).first();
    if (!profile) return error('Photo not found.', 404, 'not_found');
    if (request.method === 'GET') {
      const blob = await env.DB.prepare('SELECT content_type,data FROM media_blobs WHERE owner_kind=? AND owner_id=?').bind(kind, id).first();
      return photoResponse(blob);
    }
    if (request.method === 'POST') return savePhoto(request, env, kind, id);
    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM media_blobs WHERE owner_kind=? AND owner_id=?').bind(kind, id).run();
      await env.DB.prepare('UPDATE admins SET profile_pic=NULL WHERE id=?').bind(id).run();
      return json({ ok: true });
    }
  }
  return error('Method not allowed.', 405, 'method_not_allowed');
}

async function savePhoto(request, env, kind, id) {
  let form;
  try { form = await request.formData(); } catch { return error('Choose an image file.', 400); }
  const file = form.get('photo') ?? form.get('file');
  if (!(file instanceof File) || file.size < 1 || file.size > 1_000_000) return error('Photo must be smaller than 1 MB.', 400);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return error('Use a JPG, PNG, or WebP image.', 400);
  const data = new Uint8Array(await file.arrayBuffer());
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO media_blobs(owner_kind,owner_id,content_type,data,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(owner_kind,owner_id) DO UPDATE SET content_type=excluded.content_type,data=excluded.data,updated_at=excluded.updated_at`)
    .bind(kind, id, file.type, data, now).run();
  if (kind === 'student') await env.DB.prepare('UPDATE students SET photo=? WHERE id=?').bind(`/api/photos/student/${id}`, id).run();
  else await env.DB.prepare('UPDATE admins SET profile_pic=? WHERE id=?').bind(`/api/photos/admin/${id}`, id).run();
  return json({ ok: true, photo_url: `/api/photos/${kind}/${id}` });
}

async function handlePrivateApi(request, env, session, url) {
  if (url.pathname === '/api/dashboard' && request.method === 'GET') return handleDashboard(env, session);
  if (url.pathname === '/api/live-scan' && request.method === 'GET') return handleLiveScan(env, session);
  const photos = await handlePhotoRoute(request, env, session, url); if (photos) return photos;
  const students = await handleStudentRoute(request, env, session, url); if (students) return students;
  const users = await handleUsersRoute(request, env, session, url); if (users) return users;
  const logs = await handleLogsRoute(request, env, session, url); if (logs) return logs;
  const exports = await handleExport(request, env, session, url); if (exports) return exports;
  const analytics = await handleAnalytics(request, env, session, url); if (analytics) return analytics;
  const settings = await handleSettingsRoute(request, env, session, url); if (settings) return settings;
  const device = await handleDeviceRoute(request, env, session, url); if (device) return device;
  if (url.pathname === '/api/chat' && request.method === 'POST') return handleChat(request, env);
  return error('This page or action has not been migrated yet.', 501, 'not_migrated');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/health') {
        const row = await env.DB.prepare('SELECT 1 AS ok').first();
        return json({ ok: row?.ok === 1, app: 'Smart Attendance', mode: 'cloudflare-free' });
      }
      const devicePublic = await handleDevicePublicRoute(request, env, url, ctx);
      if (devicePublic) return devicePublic;
      const session = await readSession(request, env.SESSION_SECRET ?? '');
      const auth = await handleAuthRoute(request, env, session, url);
      if (auth) return auth;
      if (url.pathname.startsWith('/api/')) {
        if (!session) return error('Sign in to continue.', 401, 'authentication_required');
        if (!['GET', 'HEAD'].includes(request.method) && !requireCsrf(request, session)) return error('Refresh the page and try again.', 403, 'csrf_failed');
        return await handlePrivateApi(request, env, session, url);
      }
      if (APP_PAGE_PATHS.has(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
        return env.ASSETS.fetch(new Request(new URL('/', request.url), request));
      }
      if (url.pathname === '/logout.php' && request.method === 'GET') {
        return new Response(null, { status: 302, headers: { Location: '/index.php', 'Set-Cookie': sessionCookie('', 0, url.protocol === 'https:') } });
      }
      return env.ASSETS.fetch(request);
    } catch (e) {
      console.error('Worker request failed:', e instanceof Error ? e.message : 'unknown');
      if (url.pathname.startsWith('/api/')) return error('The request could not be completed. Try again.', 500, 'server_error');
      if (url.pathname === '/rfid_endpoint.php') return text('ERROR: Request failed', 500);
      if (url.pathname === '/esp32_config.php') return json({ error: 'config_unavailable' }, 500);
      return new Response('Service temporarily unavailable.', { status: 500 });
    }
  },
};

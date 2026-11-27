(() => {
  'use strict';

  const app = document.getElementById('app');
  const grades = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
  const routeTitles = {
    '/dashboard.php': ['Dashboard', 'Today at a glance'],
    '/records.php': ['Student Records', 'Manage students and grade assignments'],
    '/logs.php': ['Attendance Logs', 'Review student arrivals and attendance history'],
    '/analytics.php': ['Attendance Analytics', 'Track attendance patterns and absentees'],
    '/users.php': ['User Accounts', 'Manage admins, teachers, and grade assignments'],
    '/settings.php': ['Settings', 'Update your profile and attendance rules'],
    '/device.php': ['ESP32 Device Settings', 'Configure the RFID reader and front display'],
  };
  const state = {
    user: null, csrf: '', path: location.pathname, liveTimer: 0, refreshTimer: 0, tapTimer: 0,
    tapBaseline: 0, tapFound: false, chatOpen: false, students: [],
    theme: localStorage.getItem('smart-attendance-theme') || 'light',
    deviceConfig: null,
  };
  document.documentElement.dataset.theme = state.theme;

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const initial = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  const avatar = (name, src) => '<span class="avatar">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc(initial(name))) + '</span>';
  const dateToday = () => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const value = key => parts.find(part => part.type === key)?.value || '';
    return value('year') + '-' + value('month') + '-' + value('day');
  };
  const prettyDate = date => {
    if (!date) return '—';
    const d = new Date(String(date).slice(0, 10) + 'T12:00:00');
    return Number.isNaN(d.getTime()) ? esc(date) : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
  };
  const prettyTime = value => {
    if (!value) return '—';
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value));
    if (!match) return esc(value);
    const hours = Number(match[1]);
    return (hours % 12 || 12) + ':' + match[2] + (hours >= 12 ? ' PM' : ' AM');
  };
  const api = async (path, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    let body = options.body;
    if (body && !(body instanceof FormData) && typeof body !== 'string') {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(body);
    }
    if (!['GET', 'HEAD'].includes(method) && state.csrf) headers.set('X-CSRF-Token', state.csrf);
    let response;
    try {
      response = await fetch(path, { method, headers, body, credentials: 'same-origin', cache: 'no-store' });
    } catch {
      throw new Error('Cannot reach the server. Check the connection and try again.');
    }
    const data = (response.headers.get('Content-Type') || '').includes('application/json')
      ? await response.json().catch(() => ({}))
      : await response.text().catch(() => '');
    if (!response.ok) {
      const message = data && typeof data === 'object' ? data.message : '';
      throw new Error(response.status === 401 ? 'Please sign in again.' : (message || 'The request could not be completed.'));
    }
    return data;
  };
  const bcryptHash = async (password, saltOrRounds = 12, allowLegacyTruncation = false) => {
    const bcrypt = window.bcrypt;
    if (!bcrypt || typeof bcrypt.hash !== 'function') throw new Error('Secure password support did not load. Refresh the page and try again.');
    if (!allowLegacyTruncation && bcrypt.truncates(password)) throw new Error('Password is too long for this sign-in method. Use 72 bytes or fewer.');
    return bcrypt.hash(password, saltOrRounds);
  };
  const toast = (message, type = 'success') => {
    let stack = document.querySelector('.toast-stack');
    if (!stack) { stack = document.createElement('div'); stack.className = 'toast-stack'; document.body.appendChild(stack); }
    const item = document.createElement('div');
    item.className = 'toast ' + type;
    item.textContent = message;
    stack.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  };
  const stopTimers = () => {
    if (state.liveTimer) clearInterval(state.liveTimer);
    if (state.refreshTimer) clearInterval(state.refreshTimer);
    if (state.tapTimer) clearInterval(state.tapTimer);
    state.liveTimer = 0;
    state.refreshTimer = 0;
    state.tapTimer = 0;
    state.tapFound = false;
  };
  const safeRoute = path => {
    const target = new URL(path, location.origin);
    if (!routeTitles[target.pathname]) return '/dashboard.php';
    return target.pathname + target.search + target.hash;
  };
  const goto = async (path, replace = false) => {
    stopTimers();
    const target = safeRoute(path);
    if (replace) history.replaceState({}, '', target);
    else if (location.pathname !== target) history.pushState({}, '', target);
    state.path = target;
    await renderRoute();
  };
  const download = async path => {
    try {
      const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('The file could not be downloaded.');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = (response.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'attendance.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) { toast(error.message, 'error'); }
  };
  const gradeOptions = selected => grades.map(grade => '<option value="' + grade + '"' + (selected === grade ? ' selected' : '') + '>' + grade + '</option>').join('');
  const statusBadge = status => {
    const value = String(status || 'Active');
    const type = value.toLowerCase() === 'inactive' ? 'inactive' : value.toLowerCase() === 'pending' ? 'pending' : '';
    return '<span class="badge ' + type + '">' + esc(value) + '</span>';
  };

  function authMarkup(mode = 'login', message = '') {
    const register = mode === 'register';
    app.innerHTML = '<main class="auth-page">' +
      '<section class="auth-aside">' +
        '<div class="auth-brand"><span class="brand-mark">SA</span><span>Smart Attendance<small>RFID · Student Safety</small></span></div>' +
        '<div class="auth-copy">' +
          '<span class="eyebrow"><span>●</span> Student attendance, made clearer</span>' +
          '<h1>Every school day, in one simple view.</h1>' +
          '<p>Manage student records, see attendance updates from the RFID reader, and keep each teacher connected to the right grade.</p>' +
          '<div class="auth-points">' +
            '<div class="auth-point"><strong>Live RFID scans</strong><span>See reader status and recent activity</span></div>' +
            '<div class="auth-point"><strong>Grade assignments</strong><span>Keep teacher access organized</span></div>' +
            '<div class="auth-point"><strong>Student-first records</strong><span>Attendance and guardian details together</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="auth-footer">Smart RFID Attendance · School administration portal</div>' +
      '</section>' +
      '<section class="auth-card-wrap"><div class="auth-card">' +
        '<div class="auth-tabs"><button type="button" data-auth-mode="login" class="' + (!register ? 'active' : '') + '">Sign in</button><button type="button" data-auth-mode="register" class="' + (register ? 'active' : '') + '">Teacher request</button></div>' +
        '<h2>' + (register ? 'Request a teacher account' : 'Welcome back') + '</h2>' +
        '<p class="subtle">' + (register ? 'An Admin will review your request before you can sign in.' : 'Sign in to open your attendance workspace.') + '</p>' +
        (message ? '<div class="notice">' + esc(message) + '</div><div style="height:12px"></div>' : '') +
        (register ? registerForm() : loginForm()) +
      '</div></section>' +
    '</main>';
  }
  function loginForm() {
    return '<form class="auth-form" data-form="login">' +
      '<div class="field"><label for="login-email">Email address</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>' +
      '<div class="field"><label for="login-password">Password</label><div class="password-wrap"><input id="login-password" name="password" type="password" autocomplete="current-password" required><button class="show-password" type="button" data-show-password="login-password">Show</button></div></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Sign in <span aria-hidden="true">→</span></button>' +
      '<p class="muted" style="margin:0;font-size:11px">If your account is pending, ask the Admin to approve it.</p>' +
    '</form>';
  }
  function registerForm() {
    return '<form class="auth-form" data-form="register">' +
      '<div class="form-grid">' +
        '<div class="field full"><label>Full name</label><input name="full_name" autocomplete="name" maxlength="100" required></div>' +
        '<div class="field"><label>Email</label><input name="email" type="email" autocomplete="email" required></div>' +
        '<div class="field"><label>Username</label><input name="username" autocomplete="username"></div>' +
        '<div class="field"><label>Institutional email <small>(optional)</small></label><input name="institutional_email" type="email"></div>' +
        '<div class="field"><label>Phone</label><input name="phone" type="tel"></div>' +
        '<div class="field"><label>Assigned grade</label><select name="assigned_grade" required><option value="">Select a grade</option>' + gradeOptions('') + '</select></div>' +
        '<div class="field full"><label>Address</label><input name="address" autocomplete="street-address"></div>' +
        '<div class="field full"><label>Password <small>(at least 8 characters)</small></label><input name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '</div>' +
      '<button class="btn btn-primary btn-block" type="submit">Send account request <span aria-hidden="true">→</span></button>' +
    '</form>';
  }
  async function renderRoute() {
    stopTimers();
    const path = location.pathname;
    state.path = path;
    let auth;
    try { auth = await api('/api/auth/me'); }
    catch {
      state.user = null;
      state.csrf = '';
      authMarkup(path === '/register.php' ? 'register' : 'login');
      return;
    }
    state.user = auth.user;
    state.csrf = auth.csrfToken;
    if (path === '/' || path === '/index.php' || path === '/login.php' || path === '/register.php') {
      await goto('/dashboard.php', true);
      return;
    }
    const page = routeTitles[path] ? path : '/dashboard.php';
    if (page === '/users.php' && state.user.role !== 'Admin') {
      toast('User Accounts is available to Admins only.', 'error');
      await goto('/dashboard.php', true);
      return;
    }
    if (page === '/device.php' && state.user.role !== 'Admin') {
      toast('Device Settings is available to Admins only.', 'error');
      await goto('/dashboard.php', true);
      return;
    }
    const title = routeTitles[page];
    app.innerHTML = shellMarkup(page, title[0], title[1]);
    await loadPage(page);
  }
  function shellMarkup(page, title, description) {
    const admin = state.user.role === 'Admin';
    const nav = [
      ['Overview', [['/dashboard.php', '⌂', 'Dashboard'], ['/analytics.php', '▥', 'Attendance Analytics']]],
      ['Manage', [['/records.php', '▣', 'Student Records'], ['/logs.php', '◷', 'History Logs']]],
      ['Administration', admin ? [['/users.php', '♙', 'User Accounts'], ['/settings.php', '⚙', 'Settings'], ['/device.php', '⌁', 'ESP32 Device']] : [['/settings.php', '⚙', 'Settings']]],
    ];
    const navHtml = nav.map(group => '<div class="nav-label">' + group[0] + '</div>' + group[1].map(item =>
      '<a class="nav-link ' + (page === item[0] ? 'active' : '') + '" href="' + item[0] + '" data-nav><span class="nav-ico">' + item[1] + '</span><span>' + item[2] + '</span></a>'
    ).join('')).join('');
    return '<div class="app-shell">' +
      '<div class="sidebar-scrim" data-action="close-menu"></div>' +
      '<aside class="sidebar" id="sidebar">' +
        '<a class="side-brand" href="/dashboard.php" data-nav><span class="brand-mark">SA</span><span>Smart Attendance<small>RFID school portal</small></span></a>' +
        '<div class="side-profile">' + avatar(state.user.full_name) + '<div><strong>' + esc(state.user.full_name) + '</strong><small>' + esc(state.user.role) + (state.user.assigned_grade ? ' · ' + esc(state.user.assigned_grade) : '') + '</small></div></div>' +
        '<nav class="side-nav" aria-label="Main navigation">' + navHtml + '</nav>' +
        '<div class="side-bottom">' +
          '<button class="btn btn-secondary" type="button" data-action="theme"><span>◐</span> ' + (state.theme === 'dark' ? 'Switch to light' : 'Switch to dark') + '</button>' +
          '<button class="btn logout" type="button" data-action="logout"><span>↪</span> Sign out</button>' +
        '</div>' +
      '</aside>' +
      '<main class="main-panel">' +
        '<div class="mobile-topbar"><button class="btn btn-icon" type="button" data-action="open-menu" aria-label="Open menu">☰</button><a href="/dashboard.php" data-nav class="mobile-brand"><span class="brand-mark">SA</span> Smart Attendance</a><button class="btn btn-icon" type="button" data-action="theme" aria-label="Toggle color theme">◐</button></div>' +
        '<header class="page-top"><div class="page-title"><div class="eyebrow">' + esc(state.user.role) + (state.user.assigned_grade ? ' · ' + esc(state.user.assigned_grade) : '') + '</div><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div>' +
        '<div class="page-actions"><span class="status-pill online"><span class="dot"></span>' + new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(new Date()) + '</span></div></header>' +
        '<section id="page-content"><div class="card empty"><span class="spinner"></span> Loading…</div></section>' +
      '</main>' +
      chatMarkup() +
    '</div>';
  }
  function chatMarkup() {
    return '<button class="chat-fab" data-action="chat-toggle" aria-label="Open help chat">✦</button>' +
      '<section class="chat-panel" id="chat-panel" hidden>' +
        '<header class="chat-head"><span>Attendance assistant</span><button class="btn btn-icon" data-action="chat-toggle" aria-label="Close chat">×</button></header>' +
        '<div class="chat-messages" id="chat-messages"><div class="chat-message">Hi! Ask about attendance, student records, or system settings.</div></div>' +
        '<form class="chat-form" data-form="chat"><input name="text" maxlength="500" placeholder="Type your question…" required><button class="btn btn-primary" type="submit">Send</button></form>' +
      '</section>';
  }

  async function loadPage(path) {
    if (path === '/dashboard.php') return loadDashboard();
    if (path === '/records.php') return loadRecords();
    if (path === '/logs.php') return loadLogs();
    if (path === '/analytics.php') return loadAnalytics();
    if (path === '/users.php') return loadUsers();
    if (path === '/settings.php') return loadSettings();
    if (path === '/device.php') return loadDevice();
  }
  const content = () => document.getElementById('page-content');
  function pageError(error) {
    if (error.message === 'Please sign in again.') { state.user = null; state.csrf = ''; authMarkup('login'); return; }
    if (content()) content().innerHTML = '<div class="card"><div class="notice error">' + esc(error.message) + '</div><div style="height:12px"></div><button class="btn btn-secondary" data-action="reload-page">Try again</button></div>';
  }
  function statCard(icon, label, number, tone = '') {
    return '<article class="stat-card ' + tone + '"><span class="stat-icon">' + icon + '</span><strong>' + esc(number) + '</strong><span>' + label + '</span></article>';
  }
  function renderLive(scan) {
    const node = document.getElementById('live-scanner');
    if (!node) return;
    const online = Boolean(scan?.is_online);
    const seen = scan?.timestamp ? ' · ' + prettyTime(scan.time) : '';
    const status = online ? '<span class="status-pill online"><span class="dot"></span> Reader online</span>' : '<span class="status-pill"><span class="dot"></span> Reader offline</span>';
    const detail = scan?.timestamp
      ? '<strong>' + esc(scan.name || (scan.action === 'REGISTER' ? 'Unregistered card' : 'Latest scan')) + '</strong><small>' + esc(scan.action || 'Scan') + ' · ' + esc(scan.grade || 'RFID reader') + seen + (scan.status ? ' · ' + esc(scan.status) : '') + '</small>'
      : '<strong>Waiting for a card scan</strong><small>The latest RFID result will appear here.</small>';
    node.innerHTML = '<div class="device-left"><span class="device-icon">⌁</span><div>' + detail + '</div></div>' + status;
  }
  function activityRows(rows) {
    if (!rows || !rows.length) return '<div class="empty">No attendance activity yet today. The first RFID scan will appear here.</div>';
    return rows.map(row => '<div class="activity-row"><span class="activity-badge ' + (row.status === 'Late' ? 'late' : '') + '">' + (row.status === 'Late' ? '!' : '✓') + '</span><div><strong>' + esc(row.name || row.student_name) + '</strong><small>' + esc(row.grade || 'Grade not assigned') + (row.time_out ? ' · Time out ' + prettyTime(row.time_out) : '') + '</small></div><span class="activity-time">' + prettyTime(row.time_in) + (row.status === 'Late' ? ' · Late' : '') + '</span></div>').join('');
  }
  async function loadDashboard() {
    try {
      const results = await Promise.all([api('/api/dashboard'), api('/api/live-scan')]);
      const dash = results[0], live = results[1];
      const summary = dash.summary || {};
      const counts = Object.fromEntries(grades.map(grade => [grade, 0]));
      (dash.by_grade || []).forEach(row => { counts[row.grade] = Number(row.enrolled || 0); });
      content().innerHTML =
        '<div class="device-banner" id="live-scanner"></div>' +
        '<div style="height:16px"></div>' +
        '<div class="stats-grid">' +
          statCard('♙', 'Active students', summary.enrolled || 0) +
          statCard('✓', 'Present today', summary.present || 0, 'success') +
          statCard('◷', 'Late arrivals', summary.late || 0, 'warning') +
          statCard('—', 'Absent today', summary.absent || 0, 'danger') +
        '</div>' +
        '<div class="grid grid-2" style="margin-top:16px">' +
          '<section class="card"><div class="section-title"><div><h2>Today’s attendance</h2><p>' + prettyDate(dash.date) + (state.user.assigned_grade ? ' · ' + esc(state.user.assigned_grade) : ' · All grades') + '</p></div><a class="btn btn-soft" href="/analytics.php?period=today" data-nav>View analytics →</a></div>' +
            '<div class="summary-inline"><span>Attendance rate <strong>' + esc(summary.attendance_rate || 0) + '%</strong></span><span>On campus <strong>' + esc(summary.present || 0) + '</strong> of <strong>' + esc(summary.enrolled || 0) + '</strong></span></div>' +
          '</section>' +
          '<section class="card"><div class="section-title"><div><h2>Students by grade</h2><p>Active student enrollment</p></div><a class="btn btn-secondary" href="/records.php" data-nav>Manage records</a></div><div class="grade-grid">' +
            grades.filter(grade => state.user.role === 'Admin' || state.user.assigned_grade === grade).map(grade => '<div class="grade-card"><strong>' + grade + '</strong><div class="grade-count">' + (counts[grade] || 0) + '</div><small>active students</small></div>').join('') +
          '</div></section>' +
        '</div>' +
        '<section class="card" style="margin-top:16px"><div class="section-title"><div><h2>Recent attendance activity</h2><p>Latest student check-ins from the RFID reader</p></div><a class="btn btn-secondary" href="/logs.php?date=' + esc(dash.date || dateToday()) + '" data-nav>View full history →</a></div><div class="activity-list" id="recent-activity">' + activityRows(dash.recent) + '</div></section>' +
        (state.user.role === 'Teacher' && !grades.includes(state.user.assigned_grade) ? '<div class="notice" style="margin-top:16px">Your account does not have a grade assignment yet. Ask an Admin to assign your class before managing student attendance.</div>' : '') +
        '<div class="callout" style="margin-top:16px"><strong>Student attendance only.</strong> Teachers are assigned to grades and can see attendance for their students. RFID scans record student time-in and time-out.</div>';
      renderLive(live);
      state.liveTimer = setInterval(async () => {
        if (location.pathname !== '/dashboard.php') return;
        try { renderLive(await api('/api/live-scan')); } catch {}
      }, 8000);
      state.refreshTimer = setInterval(async () => {
        if (location.pathname !== '/dashboard.php') return;
        try {
          const fresh = await api('/api/dashboard');
          const recent = document.getElementById('recent-activity');
          if (recent) recent.innerHTML = activityRows(fresh.recent);
        } catch {}
      }, 30000);
    } catch (error) { pageError(error); }
  }

  const studentRow = student => '<tr>' +
    '<td><div class="student-cell">' + avatar(student.name, student.photo ? '/api/photos/student/' + encodeURIComponent(student.id) : '') + '<div><strong>' + esc(student.name) + '</strong><small>' + esc(student.section || 'No section') + '</small></div></div></td>' +
    '<td class="mono">' + esc(student.rfid) + '</td><td>' + esc(student.grade) + '</td><td>' + esc(student.lrn || '—') + '</td><td>' + statusBadge(student.status) + '</td>' +
    '<td><div class="table-actions"><button class="btn btn-soft" data-action="student-view" data-id="' + student.id + '">View</button><button class="btn btn-secondary" data-action="student-edit" data-id="' + student.id + '">Edit</button><button class="btn btn-danger" data-action="student-delete" data-id="' + student.id + '">Delete</button></div></td></tr>';
  async function loadRecords(filters = {}) {
    const params = new URLSearchParams();
    const page = Math.max(1, Number(filters.page || 1));
    params.set('per_page', '100');
    params.set('page', String(page));
    if (filters.search) params.set('search', filters.search);
    if (filters.status) params.set('status', filters.status);
    if (filters.grade) params.set('grade', filters.grade);
    try {
      const result = await api('/api/students?' + params.toString());
      state.students = result.students || [];
      state.recordFilters = filters;
      const admin = state.user.role === 'Admin';
      const gradeList = admin ? grades : [state.user.assigned_grade].filter(Boolean);
      const sections = gradeList.map(grade => {
        const rows = state.students.filter(student => student.grade === grade);
        const teachers = result.assignments?.[grade] || [];
        const assignment = teachers.length
          ? teachers.map(name => '<span class="teacher-chip">' + esc(name) + '</span>').join('')
          : '<span class="muted">No teacher assigned</span>';
        return '<section class="grade-section"><header class="grade-head"><div><h2>' + esc(grade) + '</h2><p>' + rows.length + ' student' + (rows.length === 1 ? '' : 's') + '</p></div><div class="grade-teachers"><strong>Assigned teacher' + (teachers.length === 1 ? '' : 's') + ':</strong> ' + assignment + (admin ? ' <a href="/users.php" data-nav class="btn btn-soft">Manage</a>' : '') + '</div></header>' +
          (rows.length ? '<div class="table-wrap"><table><thead><tr><th>Student</th><th>RFID</th><th>Grade</th><th>LRN</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + rows.map(studentRow).join('') + '</tbody></table></div>' : '<div class="empty">No students match this grade and filter.</div>') +
        '</section>';
      }).join('');
      content().innerHTML =
        '<section class="card"><form class="toolbar" data-form="students-filter">' +
          '<div class="field search"><label for="student-search">Search students</label><input class="filter-input" id="student-search" name="search" value="' + esc(filters.search || '') + '" placeholder="Name, RFID, or LRN"></div>' +
          (admin ? '<div class="field"><label for="student-grade">Grade</label><select class="filter-input" id="student-grade" name="grade"><option value="">All grades</option>' + gradeOptions(filters.grade || '') + '</select></div>' : '') +
          '<div class="field"><label for="student-status">Status</label><select class="filter-input" id="student-status" name="status"><option value="">All statuses</option><option value="Active"' + (filters.status === 'Active' ? ' selected' : '') + '>Active</option><option value="Inactive"' + (filters.status === 'Inactive' ? ' selected' : '') + '>Inactive</option></select></div>' +
          '<button class="btn btn-primary" type="submit">Search</button><button class="btn btn-secondary" type="button" data-action="student-add">＋ Add student</button><button class="btn btn-secondary" type="button" data-action="tap-open">⌁ Tap to register</button><button class="btn btn-secondary" type="button" data-action="students-csv">↓ Download CSV</button>' +
        '</form><div class="summary-inline"><span>Total matching students <strong>' + esc(result.total || 0) + '</strong></span><span>Each grade shows its assigned teacher.</span></div></section>' +
        (sections || '<div class="card empty">' + (!admin && !grades.includes(state.user.assigned_grade) ? 'Your teacher account has no valid grade assignment yet. Ask an Admin to assign your grade.' : 'No grade records to show.') + '</div>') +
        (result.page_count > 1 ? '<div class="pagination"><span>Page ' + result.page + ' of ' + result.page_count + ' · ' + result.total + ' students</span><div class="table-actions"><button class="btn btn-secondary" data-action="students-page" data-page="' + (result.page - 1) + '"' + (result.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="btn btn-secondary" data-action="students-page" data-page="' + (result.page + 1) + '"' + (result.page >= result.page_count ? ' disabled' : '') + '>Next</button></div></div>' : '') +
        '<div class="callout" style="margin-top:16px"><strong>Access follows grade assignments.</strong> Teachers can add, update, and view students only in their assigned grade. Admins manage the teacher-to-grade assignments from User Accounts.</div>';
    } catch (error) { pageError(error); }
  }
  const studentFormMarkup = (student = {}, readOnly = false, tap = false) => {
    const disabled = readOnly ? ' disabled' : '';
    const legacyGender = student.gender && !['Male', 'Female', 'Other'].includes(student.gender)
      ? '<option value="' + esc(student.gender) + '" selected>' + esc(student.gender) + ' · existing</option>' : '';
    const gradeField = state.user.role === 'Teacher'
      ? '<input type="hidden" name="grade" value="' + esc(state.user.assigned_grade || '') + '"><div class="field"><label>Assigned grade</label><input value="' + esc(state.user.assigned_grade || 'Not assigned') + '" disabled></div>'
      : '<div class="field"><label>Grade</label><select name="grade" required' + disabled + '>' + gradeOptions(student.grade || '') + '</select></div>';
    return '<div class="form-grid">' +
      '<div class="field"><label>Student name</label><input name="name" value="' + esc(student.name) + '" maxlength="100" required' + disabled + '></div>' +
      '<div class="field"><label>RFID card number</label><input name="rfid" value="' + esc(student.rfid) + '" maxlength="50" required' + (tap || readOnly ? ' readonly' : '') + disabled + '></div>' +
      gradeField +
      '<div class="field"><label>Section</label><input name="section" value="' + esc(student.section) + '"' + disabled + '></div>' +
      '<div class="field"><label>Student status</label><select name="status"' + disabled + '><option value="Active"' + ((student.status || 'Active') === 'Active' ? ' selected' : '') + '>Active</option><option value="Inactive"' + (student.status === 'Inactive' ? ' selected' : '') + '>Inactive</option></select></div>' +
      '<div class="field"><label>LRN</label><input name="lrn" value="' + esc(student.lrn) + '" maxlength="20"' + disabled + '></div>' +
      '<div class="field"><label>Gender</label><select name="gender"' + disabled + '><option value="">Not set</option>' + legacyGender + '<option value="Male"' + (student.gender === 'Male' ? ' selected' : '') + '>Male</option><option value="Female"' + (student.gender === 'Female' ? ' selected' : '') + '>Female</option><option value="Other"' + (student.gender === 'Other' ? ' selected' : '') + '>Other</option></select></div>' +
      '<div class="field"><label>Birth date</label><input name="birthdate" type="date" value="' + esc(student.birthdate) + '"' + disabled + '></div>' +
      '<div class="field"><label>Guardian name</label><input name="guardian_name" value="' + esc(student.guardian_name) + '"' + disabled + '></div>' +
      '<div class="field"><label>Guardian phone</label><input name="guardian_phone" type="tel" value="' + esc(student.guardian_phone) + '"' + disabled + '></div>' +
      '<div class="field full"><label>Guardian email for notifications</label><input name="guardian_email" type="email" value="' + esc(student.guardian_email) + '"' + disabled + '></div>' +
      '<div class="field full"><label>Address</label><textarea name="address"' + disabled + '>' + esc(student.address) + '</textarea></div>' +
      (!readOnly ? '<div class="field full"><label>Student photo <small>Optional · JPG, PNG, WebP · up to 1 MB</small></label><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></div>' : '') +
      '</div>';
  };
  function showModal(title, body, options = {}) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.dataset.modal = 'active';
    backdrop.innerHTML = '<section class="modal ' + (options.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<header class="modal-head"><h2>' + esc(title) + '</h2><button class="btn btn-icon" data-action="modal-close" aria-label="Close">×</button></header>' +
      '<div class="modal-body">' + body + '</div>' +
      (options.footer ? '<footer class="modal-foot">' + options.footer + '</footer>' : '') +
    '</section>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) closeModal(); });
    return backdrop;
  }
  function closeModal() {
    document.querySelectorAll('[data-modal="active"]').forEach(modal => modal.remove());
    if (state.tapTimer) clearInterval(state.tapTimer);
    state.tapTimer = 0;
    state.tapFound = false;
  }
  async function openStudentModal(id = null, readOnly = false, tap = false, scannedRfid = '') {
    let student = {};
    if (id) {
      try { student = (await api('/api/students/' + encodeURIComponent(id))).student || {}; }
      catch (error) { toast(error.message, 'error'); return; }
    }
    const title = readOnly ? 'Student details' : id ? 'Edit student record' : tap ? 'Register scanned RFID card' : 'Add a student';
    const body = (tap ? '<div class="notice success" id="tap-found-note">Unregistered RFID card detected. Finish the student details to add it.</div><div style="height:12px"></div>' : '') +
      '<form class="auth-form" data-form="student-save" data-student-id="' + esc(id || '') + '">' +
        studentFormMarkup({ ...student, rfid: scannedRfid || student.rfid }, readOnly, tap) +
        (!readOnly ? '<div class="notice">Attendance is recorded for students. A teacher account is assigned to a grade and does not receive student attendance scans.</div><button class="btn btn-primary" type="submit">' + (id ? 'Save student changes' : 'Add student record') + '</button>' : '') +
      '</form>';
    showModal(title, body, { wide: true });
  }
  async function openTapRegistration() {
    try {
      const first = await api('/api/live-scan');
      state.tapBaseline = Number(first.timestamp || 0);
      state.tapFound = false;
    } catch { state.tapBaseline = 0; }
    const modal = showModal('Tap an unregistered card', '<div class="reader-preview"><div><div class="device-icon" style="margin:0 auto 12px">⌁</div><strong id="tap-scan-status">Waiting for a new RFID card</strong><p class="muted" style="margin:6px 0 0">Tap the student card on the ESP32 reader. This window listens for unregistered cards.</p></div></div><div class="summary-inline"><span>Reader checks while this dialog is open.</span><span>Tap Cancel to stop listening.</span></div>', { footer: '<button class="btn btn-secondary" data-action="modal-close">Cancel</button>' });
    state.tapTimer = setInterval(async () => {
      if (!document.body.contains(modal) || state.tapFound) return;
      try {
        const scan = await api('/api/live-scan');
        if (!scan.timestamp || Number(scan.timestamp) <= state.tapBaseline) return;
        state.tapBaseline = Number(scan.timestamp);
        if (scan.action === 'REGISTER' && scan.rfid) {
          state.tapFound = true;
          clearInterval(state.tapTimer);
          state.tapTimer = 0;
          closeModal();
          await openStudentModal(null, false, true, scan.rfid);
        } else if (scan.rfid) {
          const status = document.getElementById('tap-scan-status');
          if (status) status.textContent = 'That card is already registered. Tap a new card.';
          toast('That RFID card already belongs to ' + (scan.name || 'a student') + '.', 'error');
        }
      } catch {}
    }, 2000);
  }

  async function loadLogs(filters = {}) {
    if (!Object.keys(filters).length && location.search) {
      const query = new URLSearchParams(location.search);
      filters = { date: query.get('date') || '', search: query.get('search') || '', grade: query.get('grade') || '', page: query.get('page') || 1 };
    }
    const params = new URLSearchParams();
    const page = Math.max(1, Number(filters.page || 1));
    params.set('page', String(page));
    params.set('per_page', '50');
    if (filters.date) params.set('date', filters.date);
    if (filters.search) params.set('search', filters.search);
    if (filters.grade) params.set('grade', filters.grade);
    try {
      const result = await api('/api/logs?' + params.toString());
      const logs = result.logs || [];
      const admin = state.user.role === 'Admin';
      const logRows = logs.length
        ? logs.map(row => '<tr><td>' + prettyDate(row.date) + '</td><td><strong>' + esc(row.name) + '</strong></td><td>' + esc(row.grade || '—') + '</td><td class="mono">' + esc(row.rfid) + '</td><td>' + prettyTime(row.time_in) + '</td><td>' + prettyTime(row.time_out) + '</td><td><span class="badge ' + (row.status === 'Late' ? 'late' : '') + '">' + esc(row.status || 'On Time') + '</span></td><td><button class="btn btn-danger" data-action="log-delete" data-id="' + row.id + '">Delete</button></td></tr>').join('')
        : '<tr><td colspan="8"><div class="empty">No attendance logs match these filters.</div></td></tr>';
      const logPages = result.page_count > 1
        ? '<div class="pagination"><span>Page ' + result.page + ' of ' + result.page_count + ' · ' + result.total + ' log entries</span><div class="table-actions"><button class="btn btn-secondary" data-action="logs-page" data-page="' + (result.page - 1) + '"' + (result.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="btn btn-secondary" data-action="logs-page" data-page="' + (result.page + 1) + '"' + (result.page >= result.page_count ? ' disabled' : '') + '>Next</button></div></div>'
        : '';
      content().innerHTML =
        '<section class="card"><div class="section-title"><div><h2>Student attendance history</h2><p>Time-in and time-out records from RFID scans</p></div><button class="btn btn-secondary" data-action="logs-csv">↓ Export CSV</button></div>' +
        '<form class="toolbar" data-form="logs-filter">' +
          '<div class="field search"><label>Student search</label><input class="filter-input" name="search" value="' + esc(filters.search || '') + '" placeholder="Search student name or RFID"></div>' +
          '<div class="field"><label>Attendance date</label><input class="filter-input" name="date" type="date" value="' + esc(filters.date || '') + '"></div>' +
          (admin ? '<div class="field"><label>Grade</label><select class="filter-input" name="grade"><option value="">All grades</option>' + gradeOptions(filters.grade || '') + '</select></div>' : '') +
          '<button class="btn btn-primary" type="submit">Apply filters</button><button class="btn btn-secondary" type="button" data-action="logs-clear">Clear</button>' +
        '</form><div class="summary-inline"><span>Showing <strong>' + logs.length + '</strong> log entries</span><span>' + (result.total || 0) + ' matching records</span></div></section>' +
        '<section class="card"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Student</th><th>Grade</th><th>RFID</th><th>Time in</th><th>Time out</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
          logRows +
        '</tbody></table></div>' + logPages + '</section>';
      state.logFilters = filters;
    } catch (error) { pageError(error); }
  }

  function rangeForPeriod(period, start, end) {
    const today = dateToday();
    if (period === 'custom') return { start: start || today, end: end || today };
    const now = new Date(today + 'T12:00:00');
    let begin = new Date(now);
    let finish = new Date(now);
    if (period === 'yesterday') begin.setDate(begin.getDate() - 1), finish.setDate(finish.getDate() - 1);
    else if (period === 'weekly') begin.setDate(begin.getDate() - 6);
    else if (period === 'monthly') begin = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (period === 'yearly') begin = new Date(now.getFullYear(), 0, 1);
    const fmt = date => {
      const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, '0'), d = String(date.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + d;
    };
    return { start: fmt(begin), end: fmt(finish) };
  }
  function barChart(daily) {
    const max = Math.max(1, ...(daily || []).flatMap(row => [Number(row.present || 0), Number(row.absent || 0)]));
    if (!daily || !daily.length) return '<div class="empty">No attendance scans were recorded in this date range.</div>';
    return '<div class="chart-bars" role="img" aria-label="Daily present and absent student counts">' + daily.map(row => {
      const present = Number(row.present || 0), absent = Number(row.absent || 0);
      const presentHeight = Math.max(2, Math.round(present / max * 160));
      const absentHeight = Math.max(2, Math.round(absent / max * 160));
      return '<div class="chart-col" title="' + esc(row.date) + ': ' + present + ' present, ' + absent + ' absent"><div class="chart-pair"><div class="chart-bar" style="height:' + presentHeight + 'px">' + (present || '') + '</div><div class="chart-bar absent-bar" style="height:' + absentHeight + 'px">' + (absent || '') + '</div></div><small>' + esc(String(row.date).slice(5)) + '</small></div>';
    }).join('') + '</div><div class="summary-inline"><span><i class="legend-dot present-dot"></i> Present</span><span><i class="legend-dot absent-dot"></i> Absent</span></div>';
  }
  function hourlyChart(rows) {
    const bins = [{ label: 'Before 7', start: -1 }, ...Array.from({ length: 8 }, (_, index) => ({ label: (index + 7) + ':00', start: index + 7 })), { label: '3 PM+', start: 15 }];
    const counts = bins.map(() => 0);
    (rows || []).forEach(row => {
      const hour = Number(row.hour);
      const index = hour < 7 ? 0 : hour >= 15 ? bins.length - 1 : hour - 6;
      counts[index] += Number(row.present || 0);
    });
    const max = Math.max(1, ...counts);
    return '<div class="chart-bars" role="img" aria-label="Hourly student attendance">' + bins.map((bin, index) => {
      const value = counts[index], height = Math.max(2, Math.round(value / max * 160));
      return '<div class="chart-col" title="' + bin.label + ': ' + value + ' scans"><div class="chart-bar" style="height:' + height + 'px">' + (value || '') + '</div><small>' + bin.label + '</small></div>';
    }).join('') + '</div>';
  }
  async function loadAnalytics(filters = {}) {
    const query = new URLSearchParams(location.search);
    const period = filters.period || query.get('period') || 'weekly';
    const range = rangeForPeriod(period, filters.start_date || query.get('start_date'), filters.end_date || query.get('end_date'));
    const grade = filters.grade || query.get('grade') || '';
    const params = new URLSearchParams({ start_date: range.start, end_date: range.end });
    if (grade) params.set('grade', grade);
    try {
      const data = await api('/api/analytics?' + params.toString());
      const summary = data.summary || {};
      const admin = state.user.role === 'Admin';
      const distTotal = Number(summary.on_time || 0) + Number(summary.late || 0) + Number(summary.absent || 0);
      const onTimeWidth = distTotal ? Number(summary.on_time || 0) * 100 / distTotal : 0;
      const lateWidth = distTotal ? Number(summary.late || 0) * 100 / distTotal : 0;
      const absentWidth = distTotal ? Number(summary.absent || 0) * 100 / distTotal : 0;
      const periods = [['today','Today'],['yesterday','Yesterday'],['weekly','7 days'],['monthly','This month'],['yearly','This year'],['custom','Custom']];
      content().innerHTML =
        '<section class="card"><div class="section-title"><div><h2>Attendance report</h2><p>' + prettyDate(range.start) + ' — ' + prettyDate(range.end) + (grade ? ' · ' + esc(grade) : '') + '</p></div><button class="btn btn-secondary" data-action="absent-csv">↓ Absentees CSV</button></div>' +
        '<form data-form="analytics-filter" class="toolbar"><div class="field search"><label>Report period</label><div class="filter-pills">' + periods.map(item => '<button class="filter-pill ' + (period === item[0] ? 'active' : '') + '" name="period" value="' + item[0] + '" type="submit">' + item[1] + '</button>').join('') + '</div></div>' +
        '<input type="hidden" name="period" value="' + esc(period) + '">' +
        (admin ? '<div class="field"><label>Grade</label><select class="filter-input" name="grade"><option value="">All grades</option>' + gradeOptions(grade) + '</select></div>' : '') +
        (period === 'custom' ? '<div class="field"><label>Start date</label><input class="filter-input" type="date" name="start_date" value="' + esc(range.start) + '"></div><div class="field"><label>End date</label><input class="filter-input" type="date" name="end_date" value="' + esc(range.end) + '"></div><button class="btn btn-primary" type="submit">Update report</button>' : '') +
        '</form></section>' +
        '<div class="stats-grid" style="margin-top:15px">' +
          statCard('♙', 'Active students', summary.enrolled || 0) +
          statCard('✓', data.is_single_day ? 'Present students' : 'Present student-days', summary.present || 0, 'success') +
          statCard('◷', data.is_single_day ? 'Late students' : 'Late student-days', summary.late || 0, 'warning') +
          statCard('—', data.is_single_day ? 'Absent students' : 'Absent student-days', summary.absent || 0, 'danger') +
        '</div>' +
        (state.user.role === 'Teacher' && !grades.includes(state.user.assigned_grade) ? '<div class="notice" style="margin-top:15px">Your account has no valid grade assignment. Ask an Admin to assign your grade before viewing reports.</div>' : '') +
        '<section class="card" style="margin-top:15px"><div class="section-title"><div><h2>' + (data.is_single_day ? 'Hourly attendance velocity' : 'Daily attendance vs absences') + '</h2><p>' + esc(data.operating_days || 1) + ' observed attendance day' + (Number(data.operating_days) === 1 ? '' : 's') + ' · ' + (data.is_single_day ? 'Students by time-in hour' : 'Present and absent student-days') + '</p></div></div>' + (data.is_single_day ? hourlyChart(data.hourly) : barChart(data.daily)) + '</section>' +
        '<section class="card" style="margin-top:15px"><div class="section-title"><div><h2>Status distribution</h2><p>Attendance totals for the selected period</p></div></div><div class="dist-track"><span class="dist-on-time" style="width:' + onTimeWidth + '%"></span><span class="dist-late" style="width:' + lateWidth + '%"></span><span class="dist-absent" style="width:' + absentWidth + '%"></span></div><div class="summary-inline"><span><i class="legend-dot present-dot"></i> On time <strong>' + (summary.on_time || 0) + '</strong></span><span><i class="legend-dot late-dot"></i> Late <strong>' + (summary.late || 0) + '</strong></span><span><i class="legend-dot absent-dot"></i> Absent <strong>' + (summary.absent || 0) + '</strong></span><span>Attendance rate <strong>' + (summary.attendance_rate || 0) + '%</strong></span></div></section>' +
        '<section class="card" style="margin-top:15px"><div class="section-title"><div><h2>Grade-level attendance comparison</h2><p>Attendance rates across the selected period</p></div></div><div class="table-wrap"><table><thead><tr><th>Grade</th><th>Active students</th><th>Present student-days</th><th>Late</th><th>Absent student-days</th><th>Attendance rate</th></tr></thead><tbody>' +
          ((data.by_grade || []).length ? data.by_grade.map(row => '<tr><td><strong>' + esc(row.grade) + '</strong></td><td>' + row.enrolled + '</td><td>' + row.present + '</td><td>' + row.late + '</td><td>' + row.absent + '</td><td><span class="badge">' + row.attendance_rate + '%</span></td></tr>').join('') : '<tr><td colspan="6"><div class="empty">No grade data available.</div></td></tr>') +
        '</tbody></table></div></section>' +
        '<section class="card" style="margin-top:15px"><div class="section-title"><div><h2>' + (data.is_single_day ? 'Students absent on this date' : 'At-risk students') + '</h2><p>' + (data.is_single_day ? 'Students without a time-in scan for this date.' : 'Students who missed one or more observed school days in this range.') + '</p></div><span class="badge">' + (data.absentees || []).length + ' listed</span></div><div class="table-wrap"><table><thead><tr><th>Student</th><th>RFID</th><th>Grade / Section</th>' + (data.is_single_day ? '<th>Status</th>' : '<th>Days absent</th><th>Absence rate</th>') + '<th>Guardian</th><th>Contact</th><th>Action</th></tr></thead><tbody>' +
          ((data.absentees || []).length ? data.absentees.map(student => '<tr><td><div class="student-cell">' + avatar(student.name, student.photo ? '/api/photos/student/' + encodeURIComponent(student.id) : '') + '<strong>' + esc(student.name) + '</strong></div></td><td class="mono">' + esc(student.rfid) + '</td><td>' + esc(student.grade) + ' · ' + esc(student.section || '—') + '</td>' + (data.is_single_day ? '<td><span class="badge inactive">Absent</span></td>' : '<td>' + student.days_absent + ' / ' + data.operating_days + ' days</td><td><span class="badge late">' + student.absence_rate + '% missed</span></td>') + '<td>' + esc(student.guardian_name || '—') + '</td><td>' + (student.guardian_phone ? '<a href="tel:' + esc(student.guardian_phone) + '">' + esc(student.guardian_phone) + '</a>' : student.guardian_email ? '<a href="mailto:' + esc(student.guardian_email) + '">' + esc(student.guardian_email) + '</a>' : '—') + '</td><td><button class="btn btn-soft" data-action="student-view" data-id="' + student.id + '">View</button></td></tr>').join('') : '<tr><td colspan="8"><div class="empty">No absent or at-risk students for this period.</div></td></tr>') +
        '</tbody></table></div></section>';
      state.analyticsData = data;
      state.analyticsRange = range;
      state.analyticsFilters = { period, grade, start_date: range.start, end_date: range.end };
    } catch (error) { pageError(error); }
  }

  async function loadUsers() {
    try {
      const result = await api('/api/users');
      const users = result.users || [];
      content().innerHTML =
        '<section class="card"><div class="section-title"><div><h2>Accounts and teacher assignments</h2><p>Assign each teacher to a grade so student access stays organized.</p></div><button class="btn btn-primary" data-action="user-add">＋ Add account</button></div>' +
        '<div class="callout"><strong>Grade assignment:</strong> each Teacher account can be assigned to one grade. The assigned teacher names are shown on Student Records.</div>' +
        '<div class="summary-inline"><span><strong>' + users.filter(user => user.role === 'Teacher').length + '</strong> teachers</span><span><strong>' + users.filter(user => user.status === 'Pending').length + '</strong> pending requests</span><span><strong>' + users.filter(user => user.role === 'Admin').length + '</strong> admins</span></div></section>' +
        '<section class="card"><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Assigned grade</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        (users.length ? users.map(user => '<tr><td><div class="student-cell">' + avatar(user.full_name) + '<div><strong>' + esc(user.full_name) + (Number(user.id) === Number(state.user.id) ? ' <small>(you)</small>' : '') + '</strong><small>' + esc(user.username || '') + '</small></div></div></td><td>' + esc(user.email) + '</td><td>' + esc(user.role) + '</td><td>' + (user.role === 'Teacher' ? esc(user.assigned_grade || 'Unassigned') : '—') + '</td><td>' + statusBadge(user.status) + '</td><td><div class="table-actions">' +
          (user.status === 'Pending' ? '<button class="btn btn-success" data-action="user-approve" data-id="' + user.id + '">Approve</button>' : '') +
          '<button class="btn btn-secondary" data-action="user-edit" data-id="' + user.id + '">Edit</button>' +
          (Number(user.id) !== Number(state.user.id) ? '<button class="btn btn-danger" data-action="user-delete" data-id="' + user.id + '">Delete</button>' : '') +
        '</div></td></tr>').join('') : '<tr><td colspan="6"><div class="empty">No accounts found.</div></td></tr>') +
        '</tbody></table></div></section>';
      state.users = users;
    } catch (error) { pageError(error); }
  }
  function userForm(user = {}) {
    const edit = Boolean(user.id);
    return '<form class="auth-form" data-form="user-save" data-user-id="' + esc(user.id || '') + '">' +
      '<div class="form-grid">' +
      '<div class="field full"><label>Full name</label><input name="full_name" value="' + esc(user.full_name) + '" required></div>' +
      '<div class="field"><label>Email</label><input type="email" name="email" value="' + esc(user.email) + '" required></div>' +
      '<div class="field"><label>Username</label><input name="username" value="' + esc(user.username) + '"></div>' +
      '<div class="field"><label>Role</label><select name="role"><option value="Teacher"' + ((user.role || 'Teacher') === 'Teacher' ? ' selected' : '') + '>Teacher</option><option value="Admin"' + (user.role === 'Admin' ? ' selected' : '') + '>Admin</option></select></div>' +
      '<div class="field" data-grade-field><label>Assigned grade</label><select name="assigned_grade"><option value="">Select a grade</option>' + gradeOptions(user.assigned_grade || '') + '</select></div>' +
      (edit ? '<div class="field"><label>Status</label><select name="status"><option value="Active"' + (user.status === 'Active' ? ' selected' : '') + '>Active</option><option value="Approved"' + (user.status === 'Approved' ? ' selected' : '') + '>Approved</option><option value="Pending"' + (user.status === 'Pending' ? ' selected' : '') + '>Pending</option></select></div>' : '<div class="field"><label>Initial status</label><select name="status"><option value="Active">Active</option><option value="Pending">Pending</option></select></div>') +
      '<div class="field"><label>Institutional email</label><input type="email" name="institutional_email" value="' + esc(user.institutional_email) + '"></div>' +
      '<div class="field"><label>Phone</label><input name="phone" value="' + esc(user.phone) + '"></div>' +
      '<div class="field full"><label>' + (edit ? 'New password' : 'Temporary password') + '</label><input type="password" name="password" autocomplete="new-password" ' + (edit ? 'placeholder="Leave blank to keep current"' : 'minlength="8" required') + '></div>' +
      '</div><button class="btn btn-primary" type="submit">' + (edit ? 'Save account' : 'Create account') + '</button></form>';
  }
  async function openUserModal(id = null) {
    const user = id ? (state.users || []).find(item => Number(item.id) === Number(id)) : {};
    if (id && !user) { toast('Account not found. Refresh the page and try again.', 'error'); return; }
    const modal = showModal(id ? 'Edit account' : 'Add account', userForm(user || {}));
    const role = modal.querySelector('[name="role"]');
    const grade = modal.querySelector('[data-grade-field]');
    const sync = () => { if (grade) grade.style.display = role.value === 'Teacher' ? '' : 'none'; };
    role.addEventListener('change', sync);
    sync();
  }

  async function loadSettings() {
    try {
      const data = await api('/api/settings');
      const profile = data.profile || {};
      const admin = state.user.role === 'Admin';
    const pic = profile.profile_pic ? '/api/photos/admin/' + encodeURIComponent(profile.id) : '';
      const pending = (data.pending || []).length;
      content().innerHTML =
        '<div class="settings-layout"><div>' +
          '<section class="card"><div class="section-title"><div><h2>My profile</h2><p>Update your account details.</p></div>' + avatar(profile.full_name, pic) + '</div>' +
            '<form class="auth-form" data-form="profile-save"><div class="form-grid">' +
              '<div class="field full"><label>Profile picture <small>Optional · JPG, PNG, WebP · up to 1 MB</small></label><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></div>' +
              '<div class="field"><label>Full name</label><input name="full_name" value="' + esc(profile.full_name) + '" required></div>' +
              '<div class="field"><label>Email</label><input name="email" type="email" value="' + esc(profile.email) + '" required></div>' +
              '<div class="field"><label>Username</label><input value="' + esc(profile.username) + '" disabled></div>' +
              '<div class="field"><label>Phone</label><input name="phone" value="' + esc(profile.phone) + '"></div>' +
              '<div class="field"><label>Institutional email</label><input name="institutional_email" type="email" value="' + esc(profile.institutional_email) + '"></div>' +
              '<div class="field"><label>New password</label><input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Leave blank to keep current"></div>' +
              '<div class="field full"><label>Address</label><textarea name="address">' + esc(profile.address) + '</textarea></div>' +
            '</div><button class="btn btn-primary" type="submit">Save profile</button></form>' +
            '<div class="notice" style="margin-top:12px">After changing your email or password, sign out and sign in again to refresh your session.</div>' +
          '</section>' +
          '<section class="card"><div class="section-title"><div><h2>Appearance</h2><p>Choose a comfortable display for this browser.</p></div></div><div class="setting-row"><div><strong>Color theme</strong><small>The dashboard opens in light mode by default.</small></div><button class="btn btn-secondary" data-action="theme">' + (state.theme === 'dark' ? 'Use light mode' : 'Use dark mode') + '</button></div></section>' +
        '</div><div>' +
          (admin ? '<section class="card"><div class="section-title"><div><h2>Attendance time rules</h2><p>Used by the RFID reader to set on-time, late, and time-out results.</p></div></div><form class="auth-form" data-form="time-save">' +
            '<div class="field"><label>Time-in opens</label><input name="timein_start" type="time" value="' + esc(data.time_settings?.timein_start || '07:00') + '" required></div>' +
            '<div class="field"><label>Late after</label><input name="late_time" type="time" value="' + esc(data.time_settings?.late_time || '08:00') + '" required></div>' +
            '<div class="field"><label>Time-out opens</label><input name="timeout_start" type="time" value="' + esc(data.time_settings?.timeout_start || '15:00') + '" required></div>' +
            '<button class="btn btn-primary" type="submit">Save attendance times</button></form></section>' : '') +
          (admin ? '<section class="card"><div class="section-title"><div><h2>Teacher requests</h2><p>' + pending + ' request' + (pending === 1 ? '' : 's') + ' waiting for review.</p></div><a class="btn btn-secondary" href="/users.php" data-nav>All accounts</a></div>' +
            (pending ? data.pending.map(user => '<div class="setting-row"><div><strong>' + esc(user.full_name) + '</strong><small>' + esc(user.email) + ' · ' + esc(user.assigned_grade || 'No grade') + '</small></div><div class="table-actions"><button class="btn btn-success" data-action="approve-pending" data-id="' + user.id + '">Approve</button><button class="btn btn-danger" data-action="decline-pending" data-id="' + user.id + '">Decline</button></div></div>').join('') : '<div class="empty">No pending requests.</div>') + '</section>' : '') +
          (admin ? '<section class="card"><div class="section-title"><div><h2>Guardian email alerts</h2><p>Optional Google Apps Script web app link.</p></div></div><form class="auth-form" data-form="email-save"><div class="field"><label>Apps Script web app URL</label><input type="url" name="google_script_url" value="' + esc(data.google_script_url || '') + '" placeholder="https://script.google.com/macros/s/.../exec"><small>Keep blank to leave automatic emails off. This does not affect RFID attendance scans.</small></div><button class="btn btn-secondary" type="submit">Save email setting</button></form></section>' : '') +
          '<section class="card"><div class="section-title"><div><h2>Your access</h2><p>Role and attendance scope</p></div></div><div class="setting-row"><div><strong>' + esc(profile.role) + '</strong><small>Account role</small></div><span class="badge">' + esc(profile.status) + '</span></div><div class="setting-row"><div><strong>' + esc(profile.assigned_grade || 'All grades') + '</strong><small>Grade assignment</small></div></div></section>' +
        '</div></div>';
    } catch (error) { pageError(error); }
  }

  const displayNames = [
    ['idle_line_1','Idle screen · line 1'],['idle_line_2','Idle screen · line 2'],
    ['success_line_1','Successful scan · line 1'],['success_line_2','Successful scan · line 2'],
    ['unknown_line_1','Unregistered card · line 1'],['unknown_line_2','Unregistered card · line 2'],
    ['error_line_1','Scan warning · line 1'],['error_line_2','Scan warning · line 2'],
  ];
  async function loadDevice() {
    try {
      const result = await api('/api/device');
      const cfg = result.config || {};
      const display = cfg.display || {};
      state.deviceConfig = cfg;
      const field = (name, label, value, type = 'text', extra = '') => '<div class="field"><label>' + label + '</label><input name="' + name + '" type="' + type + '" value="' + esc(value == null ? '' : value) + '" ' + extra + '></div>';
  const displayFields = displayNames.map(item => field('display.' + item[0], item[1], display[item[0]] || '', 'text', 'maxlength="32"')).join('');
      content().innerHTML =
        '<section class="card"><div class="section-title"><div><h2>Reader connection</h2><p>' + (result.configured ? 'Manage the settings saved for your ESP32 reader.' : 'First-time setup is needed before the ESP32 can fetch settings.') + '</p></div><span class="status-pill"><span class="dot"></span> Check reader from Dashboard</span></div>' +
        '<div class="callout"><strong>Cloudflare reader endpoint.</strong> These settings control what the ESP32 receives from <code>esp32_config.php</code>. Set the board’s config URL to this Cloudflare workers.dev site in Arduino IDE, then save the matching device key here before testing scans.</div></section>' +
        (!result.configured ? '<div class="notice" style="margin:12px 0">No device settings are saved in Cloudflare yet. Enter the key already stored in your ESP32 sketch and its Wi-Fi details. If you leave the key blank, a new key will be generated and the sketch must be updated to match.</div>' : '') +
        '<form class="auth-form" data-form="device-save">' +
          '<section class="card"><div class="section-title"><div><h2>Device and network</h2><p>Website-side settings returned to the board.</p></div><label class="setting-row" style="border:0;padding:0"><span style="font-weight:700">Reader enabled</span><input class="switch" type="checkbox" name="enabled"' + (cfg.enabled === false ? '' : ' checked') + '></label></div>' +
            '<div class="form-grid">' +
              field('device_name','Reader name',cfg.device_name || 'Main Gate Reader') + field('location','Location',cfg.location || 'Main Entrance') +
              field('server_url','Server base URL',cfg.server_url || location.origin,'url','required') +
              field('wifi_ssid','Wi-Fi network name',cfg.wifi_ssid || '') +
              field('wifi_password','Wi-Fi password','', 'password','autocomplete="new-password" placeholder="Leave blank to keep saved password"') +
              field('device_key','Device key',cfg.device_key || '', 'password','id="device-key" autocomplete="new-password" placeholder="Use your current reader key to keep it unchanged"') +
              field('ping_interval_sec','Ping interval (seconds)',cfg.ping_interval_sec || 10,'number','min="5" max="300"') +
              field('config_poll_sec','Settings refresh (seconds)',cfg.config_poll_sec || 300,'number','min="60" max="86400"') +
              field('scan_debounce_ms','Scan debounce (milliseconds)',cfg.scan_debounce_ms || 1500,'number','min="250" max="10000"') +
            '</div><div class="notice" style="margin-top:13px">Wi-Fi credentials are not shown after they are saved. Leave the password blank to keep the stored value.</div>' +
          '</section>' +
          '<section class="card"><div class="section-title"><div><h2>Display screen</h2><p>Text and hardware profile for the ESP32 display.</p></div><label class="setting-row" style="border:0;padding:0"><span style="font-weight:700">Display on</span><input class="switch" type="checkbox" name="display.enabled"' + (display.enabled === false ? '' : ' checked') + '></label></div>' +
            '<div class="form-grid">' +
              '<div class="field"><label>Display type</label><select name="display.type"><option value="lcd_i2c_16x2"' + ((display.type || 'lcd_i2c_16x2') === 'lcd_i2c_16x2' ? ' selected' : '') + '>LCD I2C · 16 × 2</option><option value="lcd_i2c_20x4"' + (display.type === 'lcd_i2c_20x4' ? ' selected' : '') + '>LCD I2C · 20 × 4</option><option value="oled_ssd1306_128x64"' + (display.type === 'oled_ssd1306_128x64' ? ' selected' : '') + '>OLED SSD1306 · 128 × 64</option></select></div>' +
              '<div class="field"><label>I2C address</label><input name="display.i2c_address" value="' + esc(display.i2c_address || '0x27') + '" maxlength="8"></div>' +
              field('display.brightness','Brightness (0–255)',display.brightness == null ? 255 : display.brightness,'number','min="0" max="255"') +
              '<div class="field"><label>Rotation</label><select name="display.rotation">' + [0,1,2,3].map(value => '<option value="' + value + '"' + (Number(display.rotation || 0) === value ? ' selected' : '') + '>' + value + (value === 0 ? ' · normal' : '') + '</option>').join('') + '</select></div>' +
              field('display.result_timeout_sec','Result display time (seconds)',display.result_timeout_sec || 4,'number','min="1" max="30"') +
              displayFields +
            '</div>' +
            '<div class="reader-preview"><div class="screen"><div id="preview-line1">' + esc(display.idle_line_1 || 'Smart Attendance') + '</div><div id="preview-line2">' + esc(display.idle_line_2 || 'Tap your ID card') + '</div></div></div>' +
            '<div class="notice" style="margin-top:12px">Display type, brightness, and rotation work when the flashed firmware includes a matching display driver. Text supports {name}, {action}, {time}, {status}, {device_name}, and {location}.</div>' +
          '</section>' +
          '<section class="card"><div class="section-title"><div><h2>Attendance time rules</h2><p>The ESP32 uses these windows when it saves check-ins.</p></div></div><div class="form-grid">' +
            field('timein_start','Time-in opens',result.time_settings?.timein_start || '07:00','time','required') +
            field('late_time','Late after',result.time_settings?.late_time || '08:00','time','required') +
            field('timeout_start','Time-out opens',result.time_settings?.timeout_start || '15:00','time','required') +
          '</div></section>' +
          '<section class="card"><div class="section-title"><div><h2>Device key</h2><p>Keep this private. The reader uses it to fetch settings.</p></div></div>' +
            '<div class="form-grid"><div class="field full"><label>Current or existing key</label><div class="password-wrap"><input id="device-key-confirm" type="password" readonly value="' + esc(cfg.device_key || '') + '"><button class="show-password" type="button" data-show-password="device-key-confirm">Show</button></div></div></div>' +
            '<div class="summary-inline"><span>Config endpoint <strong>' + esc(location.origin + '/esp32_config.php?key=••••••') + '</strong></span></div>' +
            '<div class="notice" style="margin-top:12px">Do not rotate this key unless you can also update the ESP32 firmware configuration. Rotating makes the old key stop working.</div>' +
          '</section>' +
          '<div class="page-actions"><button class="btn btn-primary" type="submit">Save all device settings</button><button class="btn btn-danger" type="button" data-action="device-rotate">Rotate device key</button></div>' +
        '</form>';
    } catch (error) { pageError(error); }
  }

  function appendChatMessage(text, who) {
    const messages = document.getElementById('chat-messages');
    if (!messages) return;
    const bubble = document.createElement('div');
    bubble.className = 'chat-message ' + (who === 'user' ? 'user' : '');
    bubble.textContent = text;
    messages.appendChild(bubble);
    messages.scrollTop = messages.scrollHeight;
  }
  function setTheme() {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('smart-attendance-theme', state.theme);
    document.documentElement.dataset.theme = state.theme;
    const btns = document.querySelectorAll('[data-action="theme"]');
    btns.forEach(btn => {
      if (btn.closest('.side-bottom')) btn.innerHTML = '<span>◐</span> ' + (state.theme === 'dark' ? 'Switch to light' : 'Switch to dark');
      else if (btn.getAttribute('aria-label')) btn.textContent = '◐';
      else btn.textContent = state.theme === 'dark' ? 'Use light mode' : 'Use dark mode';
    });
  }
  async function logout() {
    try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch {}
    stopTimers();
    state.user = null;
    state.csrf = '';
    history.replaceState({}, '', '/index.php');
    authMarkup('login');
  }

  document.addEventListener('click', async event => {
    const link = event.target.closest('a[data-nav]');
    if (link) {
      event.preventDefault();
      await goto(link.getAttribute('href'));
      return;
    }
    const tab = event.target.closest('[data-auth-mode]');
    if (tab) { authMarkup(tab.dataset.authMode); return; }
    const show = event.target.closest('[data-show-password]');
    if (show) {
      const input = document.getElementById(show.dataset.showPassword);
      if (input) { input.type = input.type === 'password' ? 'text' : 'password'; show.textContent = input.type === 'password' ? 'Show' : 'Hide'; }
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'theme') return setTheme();
    if (action === 'logout') return logout();
    if (action === 'open-menu') { document.getElementById('sidebar')?.classList.add('open'); document.querySelector('.sidebar-scrim')?.classList.add('open'); return; }
    if (action === 'close-menu') { document.getElementById('sidebar')?.classList.remove('open'); document.querySelector('.sidebar-scrim')?.classList.remove('open'); return; }
    if (action === 'chat-toggle') {
      const panel = document.getElementById('chat-panel');
      if (panel) panel.hidden = !panel.hidden;
      return;
    }
    if (action === 'modal-close') { closeModal(); stopTimers(); return; }
    if (action === 'reload-page') return loadPage(state.path);
    if (action === 'student-add') return openStudentModal();
    if (action === 'students-page') return loadRecords({ ...(state.recordFilters || {}), page: button.dataset.page });
    if (action === 'student-edit') return openStudentModal(button.dataset.id);
    if (action === 'student-view') return openStudentModal(button.dataset.id, true);
    if (action === 'tap-open') return openTapRegistration();
    if (action === 'students-csv') {
      const params = new URLSearchParams();
      if (state.recordFilters?.grade) params.set('grade', state.recordFilters.grade);
      if (state.recordFilters?.status) params.set('status', state.recordFilters.status);
      if (state.recordFilters?.search) params.set('search', state.recordFilters.search);
      return download('/api/export/students.csv?' + params.toString());
    }
    if (action === 'logs-csv') {
      const params = new URLSearchParams();
      if (state.logFilters?.date) params.set('date', state.logFilters.date);
      if (state.logFilters?.grade) params.set('grade', state.logFilters.grade);
      if (state.logFilters?.search) params.set('search', state.logFilters.search);
      return download('/api/export/logs.csv?' + params.toString());
    }
    if (action === 'logs-clear') return loadLogs();
    if (action === 'logs-page') return loadLogs({ ...(state.logFilters || {}), page: button.dataset.page });
    if (action === 'log-delete') {
      if (!confirm('Delete this attendance log entry?')) return;
      try { await api('/api/logs/' + button.dataset.id, { method: 'DELETE', body: {} }); toast('Attendance log deleted.'); await loadLogs(state.logFilters || {}); }
      catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (action === 'user-add') return openUserModal();
    if (action === 'user-edit') return openUserModal(button.dataset.id);
    if (action === 'user-delete') {
      if (!confirm('Delete this account? This cannot be undone.')) return;
      try { await api('/api/users/' + button.dataset.id, { method: 'DELETE', body: {} }); toast('Account deleted.'); await loadUsers(); }
      catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (action === 'user-approve' || action === 'approve-pending') {
      try { await api('/api/settings/users/' + button.dataset.id + '/approve', { method: 'POST', body: {} }); toast('Teacher account approved.'); await loadUsers(); }
      catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (action === 'decline-pending') {
      if (!confirm('Decline and remove this teacher account request?')) return;
      try { await api('/api/settings/users/' + button.dataset.id + '/decline', { method: 'POST', body: {} }); toast('Teacher request declined.'); await loadSettings(); }
      catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (action === 'device-rotate') {
      if (!confirm('Rotate the device key now? The ESP32 will stop fetching settings until it is updated with the new key.')) return;
      try {
        const result = await api('/api/device/rotate-key', { method: 'POST', body: {} });
        const input = document.getElementById('device-key');
        if (input) { input.value = result.device_key; input.type = 'text'; }
        const confirmation = document.getElementById('device-key-confirm');
        if (confirmation) confirmation.value = result.device_key;
        toast('New device key created. Update the ESP32 before its next config fetch.');
      } catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (action === 'absent-csv') {
      const rows = state.analyticsData?.absentees || [];
      const columns = ['Student Name', 'Grade', 'Section', 'Guardian Name', 'Guardian Email', 'Guardian Phone'];
      const quote = value => '"' + String(value == null ? '' : value).replaceAll('"', '""') + '"';
      const csv = '\uFEFF' + [columns, ...rows.map(row => [row.name,row.grade,row.section,row.guardian_name,row.guardian_email,row.guardian_phone])].map(row => row.map(quote).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'absent-students.csv'; anchor.click(); URL.revokeObjectURL(url);
      return;
    }
  });

  document.addEventListener('change', event => {
    if (event.target.matches('#student-grade, #student-status')) {
      const filters = state.recordFilters || {};
      const grade = document.getElementById('student-grade')?.value || '';
      const status = document.getElementById('student-status')?.value || '';
      loadRecords({ ...filters, grade, status });
    }
    if (event.target.matches('[data-form="device-save"] input[name^="display.idle_line"]')) {
      const line1 = document.querySelector('[name="display.idle_line_1"]')?.value || '';
      const line2 = document.querySelector('[name="display.idle_line_2"]')?.value || '';
      const preview1 = document.getElementById('preview-line1'), preview2 = document.getElementById('preview-line2');
      if (preview1) preview1.textContent = line1;
      if (preview2) preview2.textContent = line2;
    }
  });

  document.addEventListener('submit', async event => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.form;
    const button = form.querySelector('button[type="submit"]');
    if (button) { button.disabled = true; button.dataset.originalText = button.textContent; button.innerHTML = '<span class="spinner"></span> Saving…'; }
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      if (kind === 'login') {
        const { salt } = await api('/api/auth/salt', { method: 'POST', body: { email: values.email } });
        const passwordHash = await bcryptHash(values.password, salt, true);
        const data = await api('/api/auth/login', { method: 'POST', body: { email: values.email, password_hash: passwordHash } });
        state.user = data.user; state.csrf = data.csrfToken;
        await goto('/dashboard.php', true);
      } else if (kind === 'register') {
        const payload = { ...values, password_hash: await bcryptHash(values.password) };
        delete payload.password;
        const data = await api('/api/auth/register', { method: 'POST', body: payload });
        authMarkup('login', data.message || 'Account request submitted. Wait for Admin approval.');
        toast('Account request submitted.');
      } else if (kind === 'student-save') {
        const id = form.dataset.studentId;
        const payload = { ...values };
        delete payload.photo;
        if (state.user.role === 'Teacher') payload.grade = state.user.assigned_grade;
        const result = await api(id ? '/api/students/' + id : '/api/students', { method: id ? 'PUT' : 'POST', body: payload });
        const photo = form.querySelector('[name="photo"]')?.files?.[0];
        const studentId = id || result.id;
        if (photo && studentId) {
          const formData = new FormData(); formData.append('photo', photo);
          await api('/api/photos/student/' + studentId, { method: 'POST', body: formData });
        }
        closeModal(); toast(id ? 'Student record updated.' : 'Student added.');
        await loadRecords(state.recordFilters || {});
      } else if (kind === 'students-filter') {
        await loadRecords(values);
      } else if (kind === 'logs-filter') {
        await loadLogs(values);
      } else if (kind === 'analytics-filter') {
        const clicked = event.submitter?.value;
        const filters = { ...values };
        if (clicked) filters.period = clicked;
        if (filters.period !== 'custom') {
          const range = rangeForPeriod(filters.period || 'weekly');
          filters.start_date = range.start; filters.end_date = range.end;
        }
        const query = new URLSearchParams();
        query.set('period', filters.period || 'weekly');
        if (filters.grade) query.set('grade', filters.grade);
        if (filters.start_date) query.set('start_date', filters.start_date);
        if (filters.end_date) query.set('end_date', filters.end_date);
        history.replaceState({}, '', '/analytics.php?' + query.toString());
        await loadAnalytics(filters);
      } else if (kind === 'user-save') {
        const id = form.dataset.userId;
        const payload = { ...values };
        if (payload.password) payload.password_hash = await bcryptHash(payload.password);
        delete payload.password;
        await api(id ? '/api/users/' + id : '/api/users', { method: id ? 'PUT' : 'POST', body: payload });
        closeModal(); toast(id ? 'Account updated.' : 'Account created.');
        await loadUsers();
      } else if (kind === 'profile-save') {
        const payload = { ...values }; delete payload.photo;
        if (payload.password) payload.password_hash = await bcryptHash(payload.password);
        delete payload.password;
        await api('/api/settings/profile', { method: 'PUT', body: payload });
        const photo = form.querySelector('[name="photo"]')?.files?.[0];
        if (photo) {
          const formData = new FormData(); formData.append('photo', photo);
          await api('/api/photos/admin/' + state.user.id, { method: 'POST', body: formData });
        }
        toast('Profile saved. Sign in again to refresh account details.');
        await loadSettings();
      } else if (kind === 'time-save') {
        await api('/api/settings/time', { method: 'PUT', body: values });
        toast('Attendance time rules saved.');
      } else if (kind === 'email-save') {
        await api('/api/settings/email', { method: 'PUT', body: values });
        toast(values.google_script_url ? 'Guardian email setting saved.' : 'Guardian email alerts are turned off.');
      } else if (kind === 'device-save') {
        const read = name => form.querySelector('[name="' + name + '"]');
        const number = name => Number(read(name)?.value || 0);
        const config = {
          device_name: values.device_name, location: values.location, server_url: values.server_url,
          wifi_ssid: values.wifi_ssid, wifi_password: values.wifi_password, device_key: values.device_key,
          enabled: Boolean(read('enabled')?.checked),
          ping_interval_sec: number('ping_interval_sec'), config_poll_sec: number('config_poll_sec'),
          scan_debounce_ms: number('scan_debounce_ms'),
          timein_start: values.timein_start, late_time: values.late_time, timeout_start: values.timeout_start,
          display: {
            enabled: Boolean(read('display.enabled')?.checked), type: values['display.type'],
            i2c_address: values['display.i2c_address'], brightness: number('display.brightness'),
            rotation: number('display.rotation'), result_timeout_sec: number('display.result_timeout_sec'),
          },
        };
        displayNames.forEach(item => { config.display[item[0]] = values['display.' + item[0]]; });
        const result = await api('/api/device', { method: 'PUT', body: config });
        state.deviceConfig = result.config;
        const key = document.getElementById('device-key-confirm');
        if (key && result.config?.device_key) key.value = result.config.device_key;
        const editableKey = document.getElementById('device-key');
        if (editableKey && result.config?.device_key) editableKey.value = result.config.device_key;
        toast('ESP32 settings saved.');
      } else if (kind === 'chat') {
        const userText = String(values.text || '').trim();
        if (!userText) return;
        appendChatMessage(userText, 'user');
        form.reset();
        const result = await api('/api/chat', { method: 'POST', body: { text: userText } });
        appendChatMessage(result.reply || 'I could not find an answer for that.', 'assistant');
      }
    } catch (error) {
      toast(error.message || 'Could not save changes.', 'error');
    } finally {
      if (button && button.isConnected) { button.disabled = false; button.textContent = button.dataset.originalText || 'Save'; }
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeModal(); stopTimers(); document.getElementById('sidebar')?.classList.remove('open'); document.querySelector('.sidebar-scrim')?.classList.remove('open'); }
  });
  window.addEventListener('popstate', () => { stopTimers(); renderRoute(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  renderRoute();
})();

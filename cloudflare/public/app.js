(() => {
  'use strict';

  const app = document.getElementById('app');
  const grades = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
  const routeTitles = {
    '/dashboard.php': ['Attendance Overview', 'Today at a glance'],
    '/records.php': ['Student Records', 'Manage students and grade assignments'],
    '/logs.php': ['Attendance Logs', 'Monitoring daily student attendance'],
    '/analytics.php': ['Attendance Analytics', 'Track attendance patterns and absentees'],
    '/users.php': ['User Accounts', 'Manage admins, teachers, and grade assignments'],
    '/settings.php': ['Settings', 'Update your profile and attendance rules'],
    '/device.php': ['Device Settings', 'Configure the RFID reader and front display'],
  };
  const pageIcons = {
    '/dashboard.php': 'dashboard', '/analytics.php': 'analytics', '/users.php': 'users',
    '/records.php': 'records', '/logs.php': 'logs', '/settings.php': 'settings', '/device.php': 'device',
  };
  const iconPaths = {
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/>',
    analytics: '<path d="M4 19V5M4 19h17"/><path d="M8 16v-4m5 4V8m5 8v-7" stroke-linecap="round"/>',
    users: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.2"/><path d="M17 11a3 3 0 1 0-1.1-5.8M17 15h1a3 3 0 0 1 3 3v2"/>',
    records: '<path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h6" stroke-linecap="round"/>',
    logs: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2" stroke-linecap="round"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.1.8-1.3 2.2-1.3-.6a7.5 7.5 0 0 1-1.8 1l-.2 1.5h-2.6l-.2-1.5a7.5 7.5 0 0 1-1.8-1l-1.3.6-1.3-2.2 1.1-.8a7.2 7.2 0 0 1 0-2l-1.1-.8 1.3-2.2 1.3.6a7.5 7.5 0 0 1 1.8-1l.2-1.5h2.6l.2 1.5a7.5 7.5 0 0 1 1.8 1l1.3-.6 1.3 2.2-1.1.8a7.2 7.2 0 0 1 0 2Z" transform="translate(-1 -1)"/>',
    device: '<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M9 6h6M9 18h6M8 10h8v4H8z" stroke-linecap="round"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/>',
    student: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1.5A4.5 4.5 0 0 1 9.5 14h5a4.5 4.5 0 0 1 4.5 4.5V20"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8M10 9v6m4-6v6" stroke-linecap="round"/>',
    check: '<path d="m5 12 4 4L19 6" stroke-linecap="round" stroke-linejoin="round"/>',
    warning: '<path d="m10.3 4.3-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-2.7l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01" stroke-linecap="round"/>',
    arrowIn: '<path d="M12 3v12m0 0 4-4m-4 4-4-4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19h14" stroke-linecap="round"/>',
    arrowOut: '<path d="M12 21V9m0 0 4 4m-4-4-4 4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 5h14" stroke-linecap="round"/>',
    arrowIn: '<path d="M3 12h13m0 0-4-4m4 4-4 4" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 5v14" stroke-linecap="round"/>',
    plus: '<path d="M12 5v14M5 12h14" stroke-linecap="round"/>',
    download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19h14" stroke-linecap="round"/>',
    edit: '<path d="m14 5 5 5M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" stroke-linecap="round" stroke-linejoin="round"/>',
    trash: '<path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" stroke-linecap="round" stroke-linejoin="round"/>',
    eye: '<path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
    filter: '<path d="M4 6h16M7 12h10m-7 6h4" stroke-linecap="round"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18" stroke-linecap="round"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke-linecap="round"/>',
    moon: '<path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z" stroke-linecap="round" stroke-linejoin="round"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round"/>',
    close: '<path d="m6 6 12 12M18 6 6 18" stroke-linecap="round"/>',
    spark: '<path d="m12 2 1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" stroke-linejoin="round"/>',
  };
  const icon = (name, size = 18) => '<svg class="ui-icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (iconPaths[name] || iconPaths.records) + '</svg>';
  const state = {
    user: null, csrf: '', path: location.pathname, liveTimer: 0, refreshTimer: 0, clockTimer: 0, tapTimer: 0,
    tapBaseline: 0, tapFound: false, chatOpen: false, students: [],
    theme: localStorage.getItem('smart-attendance-theme') || 'light',
    deviceConfig: null,
  };
  document.documentElement.dataset.theme = state.theme;

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const initial = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  const avatar = (name, src, alt = '') => '<span class="avatar"><span class="avatar-initials">' + esc(initial(name)) + '</span>' + (src ? '<img data-photo-src="' + esc(src) + '" alt="' + esc(alt) + '">' : '') + '</span>';
  async function prepareProfilePhoto(file) {
    if (file.size <= 1_000_000) return file;
    if (typeof createImageBitmap !== 'function') throw new Error('This image is over 1 MB. Choose a smaller photo in JPG, PNG, or WebP format.');
    let bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error('This image could not be optimized. Choose a JPG, PNG, or WebP photo.'); }
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image optimization is unavailable in this browser.');
      let scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      for (let attempt = 0; attempt < 8; attempt += 1) {
        canvas.width = Math.max(96, Math.round(bitmap.width * scale));
        canvas.height = Math.max(96, Math.round(bitmap.height * scale));
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const quality = Math.max(.48, .84 - (attempt % 4) * .12);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size > 0 && blob.size <= 950_000 && ['image/webp', 'image/png', 'image/jpeg'].includes(blob.type)) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile-photo';
          const extension = blob.type === 'image/png' ? '.png' : blob.type === 'image/jpeg' ? '.jpg' : '.webp';
          return new File([blob], baseName + extension, { type: blob.type, lastModified: Date.now() });
        }
        scale *= .82;
      }
      throw new Error('This image is still too large after optimization. Choose a smaller photo.');
    } finally { bitmap.close?.(); }
  }
  function updateStudentPhotoLabel(image, loaded) {
    const label = image.closest('.student-detail-photo')?.querySelector('.student-photo-label');
    if (!label) return;
    label.className = 'student-photo-label ' + (loaded ? 'has-photo' : 'no-photo');
    label.innerHTML = icon(loaded ? 'check' : 'warning', 12) + (loaded ? 'Photo available' : 'Photo unavailable');
  }
  async function hydratePhotoImages(root) {
    const images = Array.from(root.querySelectorAll?.('img[data-photo-src]:not([data-photo-loading])') || []);
    await Promise.all(images.map(async image => {
      image.dataset.photoLoading = 'true';
      try {
        const response = await fetch(image.dataset.photoSrc, { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) throw new Error('Photo unavailable.');
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) throw new Error('Invalid photo response.');
        const objectUrl = URL.createObjectURL(blob);
        image.addEventListener('load', () => updateStudentPhotoLabel(image, true), { once: true });
        image.addEventListener('error', () => {
          URL.revokeObjectURL(objectUrl);
          delete image.dataset.photoObjectUrl;
          updateStudentPhotoLabel(image, false);
          image.remove();
        }, { once: true });
        if (!image.isConnected) { URL.revokeObjectURL(objectUrl); return; }
        image.dataset.photoObjectUrl = objectUrl;
        image.src = objectUrl;
      } catch {
        if (image.isConnected) {
          updateStudentPhotoLabel(image, false);
          image.remove();
        }
      }
    }));
  }
  function releasePhotoImages(root) {
    const images = [];
    if (root.matches?.('img[data-photo-object-url]')) images.push(root);
    images.push(...(root.querySelectorAll?.('img[data-photo-object-url]') || []));
    images.forEach(image => {
      URL.revokeObjectURL(image.dataset.photoObjectUrl);
      delete image.dataset.photoObjectUrl;
    });
  }
  if (app && window.MutationObserver) {
    new MutationObserver(records => records.forEach(record => {
      record.removedNodes.forEach(node => { if (node.nodeType === 1) releasePhotoImages(node); });
      record.addedNodes.forEach(node => {
        if (node.nodeType === 1 && (node.matches?.('img[data-photo-src]') || node.querySelector?.('img[data-photo-src]'))) void hydratePhotoImages(node);
      });
    })).observe(app, { childList: true, subtree: true });
  }
  const graduationCapIcon = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 8.1 16 2l14 6.1L16 14.2 2 8.1Z"/><path d="M7 11.2v6.1c5.6 4.5 12.4 4.5 18 0v-6.1M29.5 9v8"/></svg>';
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
    if (state.clockTimer) clearInterval(state.clockTimer);
    if (state.tapTimer) clearInterval(state.tapTimer);
    state.liveTimer = 0;
    state.refreshTimer = 0;
    state.clockTimer = 0;
    state.tapTimer = 0;
    state.tapFound = false;
  };
  function startLiveClock() {
    const tick = () => {
      const now = new Date();
      const date = document.getElementById('live-date');
      const time = document.getElementById('live-time');
      if (date) date.textContent = new Intl.DateTimeFormat('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Manila',
      }).format(now);
      if (time) time.textContent = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Manila',
      }).format(now);
    };
    tick();
    state.clockTimer = setInterval(tick, 1000);
  }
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
    const notice = message ? '<div class="notice auth-notice">' + esc(message) + '</div>' : '';
    app.innerHTML = '<main class="auth-page"><div class="auth-container' + (register ? ' right-panel-active' : '') + '" id="container">' +
      '<div class="form-container sign-up-container">' + registerForm(register ? notice : '') + '</div>' +
      '<div class="form-container sign-in-container">' + loginForm(register ? '' : notice) + '</div>' +
      '<div class="overlay-container"><div class="overlay">' +
        '<div class="overlay-panel overlay-left"><h1>Welcome Back!</h1><p>To stay connected, please login with your account.</p><button class="ghost" type="button" data-auth-mode="login">Sign In Here</button></div>' +
        '<div class="overlay-panel overlay-right"><h1>Hello, Teacher!</h1><p>Start your journey with our RFID Attendance System today.</p><button class="ghost" type="button" data-auth-mode="register">Create Account</button></div>' +
      '</div></div>' +
    '</div></main>';
  }
  function loginForm(notice = '') {
    return '<form class="auth-form" data-form="login">' +
      '<div class="logo-text">ATTENDANCE<span>RFID MANAGEMENT SYSTEM</span></div>' +
      '<div class="form-header"><h2>LOGIN</h2></div>' + notice +
      '<div class="field"><label for="login-email">Email address</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>' +
      '<div class="field"><label for="login-password">Password</label><div class="password-wrap"><input id="login-password" name="password" type="password" autocomplete="current-password" required><button class="show-password" type="button" data-show-password="login-password">Show</button></div></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Sign In</button>' +
      '<p class="muted auth-help">If your account is pending, ask the Admin to approve it.</p>' +
      '<button class="mobile-switch" type="button" data-auth-mode="register">Don’t have an account? Register Here</button>' +
    '</form>';
  }
  function registerForm(notice = '') {
    return '<form class="auth-form" data-form="register">' +
      '<div class="form-header"><h2>Create Account</h2></div>' + notice +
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
      '<button class="btn btn-primary btn-block" type="submit">Register Now</button>' +
      '<button class="mobile-switch" type="button" data-auth-mode="login">Already have an account? Sign In</button>' +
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
    if (page === '/dashboard.php' || page === '/logs.php') startLiveClock();
    await loadPage(page);
  }
  function shellMarkup(page, title, description) {
    const admin = state.user.role === 'Admin';
    const isDashboard = page === '/dashboard.php';
    const hasClock = isDashboard || page === '/logs.php';
    const navLink = item => '<a class="nav-link ' + (page === item[0] ? 'active' : '') + '" href="' + item[0] + '" data-nav><span class="nav-ico">' + icon(item[1], 18) + '</span><span>' + item[2] + '</span>' + (page === item[0] ? '<span class="nav-current-dot"></span>' : '') + '</a>';
    const navHtml =
      '<div class="nav-group"><span class="nav-label">Overview</span>' + navLink(['/dashboard.php', 'dashboard', 'Dashboard']) + '</div>' +
      '<div class="nav-group"><span class="nav-label">Attendance</span>' + navLink(['/analytics.php', 'analytics', 'Analytics']) + navLink(['/records.php', 'records', 'Student records']) + navLink(['/logs.php', 'logs', 'History logs']) + '</div>' +
      '<div class="nav-group"><span class="nav-label">Manage</span>' + (admin ? navLink(['/users.php', 'users', 'User accounts']) : '') + navLink(['/settings.php', 'settings', 'Settings']) + (admin ? navLink(['/device.php', 'device', 'Device settings']) : '') + '</div>';
    return '<div class="app-shell">' +
      '<div class="sidebar-scrim" data-action="close-menu"></div>' +
      '<aside class="sidebar" id="sidebar">' +
        '<a class="side-brand" href="/dashboard.php" data-nav><span class="side-cap" aria-hidden="true">' + graduationCapIcon + '</span><span>SMART<br>ATTENDANCE</span></a>' +
        '<div class="side-profile">' + avatar(state.user.full_name, state.user.has_profile_pic ? '/api/photos/admin/' + encodeURIComponent(state.user.id) : '') + '<div><strong>' + esc(state.user.full_name) + '</strong><small>' + esc(state.user.role) + (state.user.assigned_grade ? ' · ' + esc(state.user.assigned_grade) : '') + '</small></div></div>' +
        '<nav class="side-nav" aria-label="Main navigation">' + navHtml + '</nav>' +
        '<div class="side-bottom">' +
          '<button class="btn theme-toggle" type="button" data-action="theme">' + icon(state.theme === 'dark' ? 'sun' : 'moon', 17) + '<span>' + (state.theme === 'dark' ? 'LIGHT MODE' : 'DARK MODE') + '</span></button>' +
          '<button class="btn logout" type="button" data-action="logout">' + icon('arrowOut', 17) + '<span>LOG OUT</span></button>' +
        '</div>' +
      '</aside>' +
      '<main class="main-panel">' +
        '<div class="mobile-topbar"><button class="btn btn-icon" type="button" data-action="open-menu" aria-label="Open menu">' + icon('menu', 19) + '</button><a href="/dashboard.php" data-nav class="mobile-brand"><span class="side-cap" aria-hidden="true">' + graduationCapIcon + '</span><span>SMART ATTENDANCE</span></a><button class="btn btn-icon" type="button" data-action="theme" aria-label="Toggle color theme">' + icon(state.theme === 'dark' ? 'sun' : 'moon', 17) + '</button></div>' +
        '<header class="page-top ' + (isDashboard ? 'dashboard-page-top' : '') + '"><div class="page-title"><h1><span class="page-title-icon">' + icon(pageIcons[page] || 'dashboard', 21) + '</span>' + esc(title) + '</h1><p>' + esc(description) + '</p>' + (isDashboard ? '<span class="status-pill pending" id="esp-status-badge"><span class="dot"></span>Checking ESP32…</span>' : '') + '</div>' +
        '<div class="page-actions">' + (hasClock ? '<div class="live-clock"><div class="live-date" id="live-date">Loading…</div><div class="live-time" id="live-time">00:00:00 AM</div></div>' : '<span class="status-pill online"><span class="dot"></span>' + new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(new Date()) + '</span>') + '</div></header>' +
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
    const badge = document.getElementById('esp-status-badge');
    if (badge) {
      badge.className = 'status-pill ' + (online ? 'online' : '');
      badge.innerHTML = '<span class="dot"></span>ESP32 ' + (online ? 'Wi-Fi Ready' : 'Offline');
    }
    const status = online ? '<span class="status-pill online"><span class="dot"></span>ESP32 online</span>' : '<span class="status-pill"><span class="dot"></span>ESP32 offline</span>';
    let stateMarkup = '<div class="scanner-state waiting"><span class="scanner-state-icon">' + icon('scan', 21) + '</span><div><strong>Waiting for ESP32 scan…</strong><small>The latest RFID result will appear here.</small></div></div>';
    if (!online) {
      stateMarkup = '<div class="scanner-state offline"><span class="scanner-state-icon">!</span><div><strong>ESP32 is disconnected</strong><small>Please check the reader power and Wi-Fi connection.</small></div></div>';
    } else if (scan?.timestamp) {
      const action = String(scan.action || 'SCAN').toUpperCase();
      const isError = action === 'ERROR' || action === 'REGISTER';
      const title = action === 'TIME IN' ? 'Successfully logged in' : action === 'TIME OUT' ? 'Successfully logged out' : action === 'DONE' ? 'Already checked out today' : action === 'REGISTER' ? 'Unregistered RFID card' : action === 'ERROR' ? (scan.status === 'Too Early' ? 'Too early to time out' : 'RFID scan needs attention') : 'Latest RFID scan';
      const detail = [scan.action || 'Scan', scan.grade, scan.time ? prettyTime(scan.time) : '', scan.status].filter(Boolean).join(' · ');
      stateMarkup = '<div class="scanner-state ' + (isError ? 'error' : 'success') + '"><span class="scanner-state-icon">' + icon(isError ? 'warning' : 'check', 20) + '</span><div><strong>' + esc(title) + '</strong><small>' + esc(scan.name || scan.rfid || 'Student') + (detail ? ' · ' + esc(detail) : '') + '</small></div></div>';
    }
    node.innerHTML = '<div class="device-left"><span class="device-icon">' + icon('scan', 21) + '</span><div><strong>Live Scanner</strong><small>Student RFID attendance · live reader status</small></div></div><div class="scanner-right">' + stateMarkup + status + '</div>';
  }
  function activityRows(rows) {
    if (!rows || !rows.length) return '<div class="empty">No attendance activity yet today. The first RFID scan will appear here.</div>';
    const events = [];
    rows.forEach(row => {
      const add = (action, time, status = row.status) => {
        if (!time || time === '00:00:00') return;
        const value = String(time);
        const sortTime = new Date((row.date || dateToday()) + 'T' + value.slice(0, 8)).getTime() || 0;
        events.push({ row, action, time: value, status, sortTime });
      };
      if (row.action) add(row.action, row.time || row.time_in || row.time_out, row.status);
      else {
        add('TIME OUT', row.time_out, 'Completed');
        add('TIME IN', row.time_in, row.status);
      }
    });
    events.sort((a, b) => b.sortTime - a.sortTime);
    if (!events.length) return '<div class="empty">No attendance activity yet today. The first RFID scan will appear here.</div>';
    return events.slice(0, 8).map(({ row, action, time, status }) => {
      const isOut = action === 'TIME OUT';
      const tone = isOut ? 'is-out' : status === 'Late' ? 'is-alert' : 'is-in';
      const meta = [row.grade, row.section, status === 'Late' ? 'Late arrival' : ''].filter(Boolean).join(' · ');
      return '<div class="activity-row"><span class="activity-icon ' + tone + '">' + icon(isOut ? 'arrowOut' : status === 'Late' ? 'warning' : 'check', 18) + '</span><div><strong>' + esc(row.name || row.student_name || 'Student') + '</strong><small>' + esc(meta || (isOut ? 'Time-out recorded' : 'Student attendance')) + '</small></div><span class="activity-action ' + tone + '">' + esc(action) + '</span><time class="activity-time">' + prettyTime(time) + '</time></div>';
    }).join('');
  }
  function snapshotStat(iconMarkup, label, value, detail, tone, href = '') {
    return '<article class="snapshot-stat ' + tone + '"><span class="snapshot-icon">' + iconMarkup + '</span><div class="snapshot-copy"><span>' + label + '</span><strong>' + esc(value) + '</strong><small>' + (href ? '<a href="' + href + '" data-nav>' + detail + ' ' + icon('arrowIn', 12) + '</a>' : detail) + '</small></div></article>';
  }
  async function loadDashboard() {
    try {
      const results = await Promise.all([api('/api/dashboard'), api('/api/live-scan')]);
      const dash = results[0], live = results[1];
      const summary = dash.summary || {};
      const counts = Object.fromEntries(grades.map(grade => [grade, 0]));
      (dash.by_grade || []).forEach(row => { counts[row.grade] = Number(row.enrolled || 0); });
      content().innerHTML =
        '<nav class="dashboard-quick-actions" aria-label="Quick actions">' +
          '<a href="/records.php" data-nav><span class="quick-action-icon">' + icon('records', 16) + '</span>Manage students</a>' +
          '<a href="/logs.php?date=' + esc(dash.date || dateToday()) + '" data-nav><span class="quick-action-icon">' + icon('logs', 16) + '</span>Today’s logs</a>' +
          '<a href="/analytics.php?period=today" data-nav><span class="quick-action-icon">' + icon('analytics', 16) + '</span>Today’s report</a>' +
          (state.user.role === 'Admin' ? '<a href="/device.php" data-nav><span class="quick-action-icon">' + icon('device', 16) + '</span>Device settings</a>' : '') +
        '</nav>' +
        '<div class="device-banner" id="live-scanner"></div>' +
        '<section class="card snapshot-panel"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('analytics', 18) + '</span><div><h2>Today’s Attendance Snapshot</h2><p>Date: ' + prettyDate(dash.date) + ' · ' + esc(state.user.assigned_grade || 'All grades') + '</p></div></div><a class="btn btn-soft" href="/analytics.php?period=today" data-nav>' + icon('analytics', 16) + ' Full Analytics &amp; Report</a></div>' +
          '<div class="snapshot-grid">' +
            snapshotStat(icon('student', 19), 'ENROLLED ACTIVE', summary.enrolled || 0, 'Eligible students', 'enrolled') +
            snapshotStat(icon('check', 19), 'PRESENT TODAY', summary.present || 0, (summary.attendance_rate || 0) + '% attended today', 'present') +
            snapshotStat(icon('logs', 19), 'LATE ARRIVALS', summary.late || 0, 'Arrived after cutoff', 'late') +
            snapshotStat(icon('warning', 19), 'ABSENT TODAY', summary.absent || 0, 'View absent students', 'absent', '/analytics.php?period=today') +
          '</div></section>' +
        '<section class="card activity-panel"><div class="dashboard-section-heading"><div class="section-heading-copy"><span class="section-icon">' + icon('logs', 18) + '</span><div><h2>Recent attendance activity</h2><p>Today’s latest check-ins and check-outs. New RFID scans appear here live.</p></div></div><a href="/logs.php?date=' + esc(dash.date || dateToday()) + '" data-nav>View full history ' + icon('arrowIn', 14) + '</a></div><div class="activity-list" id="recent-activity">' + activityRows(dash.recent) + '</div></section>' +
        '<div class="grid grid-2 dashboard-detail-grid">' +
          '<section class="card attendance-rate-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('analytics', 18) + '</span><div><h2>Attendance rate</h2><p>Students present today</p></div></div><span class="rate-number">' + esc(summary.attendance_rate || 0) + '%</span></div><div class="rate-track"><span style="width:' + Math.max(0, Math.min(100, Number(summary.attendance_rate || 0))) + '%"></span></div><div class="summary-inline"><span>On campus <strong>' + esc(summary.present || 0) + '</strong> of <strong>' + esc(summary.enrolled || 0) + '</strong></span><a href="/analytics.php?period=today" data-nav>View report ' + icon('arrowIn', 14) + '</a></div></section>' +
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('student', 18) + '</span><div><h2>Students by grade</h2><p>Active student enrollment</p></div></div><a class="btn btn-secondary" href="/records.php" data-nav>' + icon('records', 16) + ' Manage records</a></div><div class="grade-grid">' +
            grades.filter(grade => state.user.role === 'Admin' || state.user.assigned_grade === grade).map((grade, index) => '<div class="grade-card grade-tone-' + (index % 6) + '"><span class="grade-card-icon">' + icon('student', 17) + '</span><div><strong>' + grade + '</strong><div class="grade-count">' + (counts[grade] || 0) + '</div><small>active students</small></div></div>').join('') +
          '</div></section>' +
        '</div>' +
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

  const studentRow = student => '<tr data-record-search="' + esc([student.name || '', student.rfid || '', student.grade || '', student.lrn || '', student.section || ''].join(' ').toLowerCase()) + '">' +
    '<td><div class="student-cell">' + avatar(student.name, student.photo ? '/api/photos/student/' + encodeURIComponent(student.id) : '') + '<div><strong>' + esc(student.name) + '</strong><small>' + esc(student.section || 'No section') + '</small></div></div></td>' +
    '<td class="mono">' + esc(student.rfid) + '</td><td>' + esc(student.grade) + '</td><td class="mono">' + esc(student.lrn || '—') + '</td><td>' + statusBadge(student.status) + '</td>' +
    '<td><div class="table-actions record-actions"><button class="btn btn-soft icon-action" title="View student" aria-label="View student" data-action="student-view" data-id="' + student.id + '">' + icon('eye', 15) + '</button><button class="btn btn-secondary icon-action" title="Edit student" aria-label="Edit student" data-action="student-edit" data-id="' + student.id + '">' + icon('edit', 15) + '</button><button class="btn btn-danger icon-action" title="Delete student" aria-label="Delete student" data-action="student-delete" data-id="' + student.id + '">' + icon('trash', 15) + '</button></div></td></tr>';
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
        return '<section class="grade-section"><header class="grade-head"><div class="grade-head-title"><div class="grade-title-copy"><span class="grade-title-icon">' + icon('student', 18) + '</span><div><h2>' + esc(grade) + '</h2><p>' + rows.length + ' student' + (rows.length === 1 ? '' : 's') + '</p></div></div><label class="grade-search-wrap" aria-label="Search students in ' + esc(grade) + '">' + icon('search', 16) + '<input class="grade-search" data-grade-search aria-label="Search ' + esc(grade) + ' students" placeholder="Search name…"></label></div><div class="grade-teachers"><span class="teacher-label">' + icon('users', 14) + ' Assigned teacher' + (teachers.length === 1 ? '' : 's') + ':</span> ' + assignment + (admin ? ' <a href="/users.php" data-nav class="btn btn-soft grade-manage">' + icon('users', 14) + ' Manage</a>' : '') + '</div></header>' +
          (rows.length ? '<div class="table-wrap student-record-table"><table><thead><tr><th>Student</th><th>RFID</th><th>Grade</th><th>LRN</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + rows.map(studentRow).join('') + '</tbody></table></div><div class="empty grade-search-empty" hidden>No students match this grade search.</div>' : '<div class="empty grade-empty"><span>' + icon('student', 22) + '</span><strong>No student records</strong><small>No students match this grade and filter.</small></div>') +
        '</section>';
      }).join('');
      content().innerHTML =
        '<section class="card records-filter-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('filter', 18) + '</span><div><h2>Find student records</h2><p>Search by name, RFID, grade, or LRN.</p></div></div><span class="record-total-chip">' + icon('student', 15) + ' ' + esc(result.total || 0) + ' students</span></div><form class="toolbar records-toolbar" data-form="students-filter">' +
          '<div class="field search"><label for="student-search">Search students</label><input class="filter-input" id="student-search" name="search" value="' + esc(filters.search || '') + '" placeholder="Name, RFID, or LRN"></div>' +
          (admin ? '<div class="field"><label for="student-grade">Grade</label><select class="filter-input" id="student-grade" name="grade"><option value="">All grades</option>' + gradeOptions(filters.grade || '') + '</select></div>' : '') +
          '<div class="field"><label for="student-status">Status</label><select class="filter-input" id="student-status" name="status"><option value="">All statuses</option><option value="Active"' + (filters.status === 'Active' ? ' selected' : '') + '>Active</option><option value="Inactive"' + (filters.status === 'Inactive' ? ' selected' : '') + '>Inactive</option></select></div>' +
          '<button class="btn btn-primary" type="submit">' + icon('search', 16) + ' Search</button><button class="btn btn-secondary" type="button" data-action="student-add">' + icon('plus', 16) + ' Add student</button><button class="btn btn-secondary" type="button" data-action="tap-open">' + icon('scan', 16) + ' Tap to register</button><button class="btn btn-secondary" type="button" data-action="students-csv">' + icon('download', 16) + ' Download CSV</button>' +
        '</form><div class="summary-inline"><span>Each grade shows its assigned teacher.</span></div></section>' +
        (sections ? '<div class="records-grid">' + sections + '</div>' : '<div class="card empty">' + (!admin && !grades.includes(state.user.assigned_grade) ? 'Your teacher account has no valid grade assignment yet. Ask an Admin to assign your grade.' : 'No grade records to show.') + '</div>') +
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
  function studentDetailsMarkup(student) {
    const photoUrl = student.photo ? '/api/photos/student/' + encodeURIComponent(student.id) : '';
    const value = item => item == null || String(item).trim() === ''
      ? '<span class="detail-not-provided">Not provided</span>'
      : esc(item);
    const field = (label, item, wide = false) => '<div class="student-detail-field' + (wide ? ' wide' : '') + '"><span>' + esc(label) + '</span><strong>' + value(item) + '</strong></div>';
    const section = (title, glyph, fields) => '<section class="student-info-card"><header><span class="section-icon">' + icon(glyph, 17) + '</span><div><h3>' + title + '</h3><p>Student record information</p></div></header><div class="student-detail-data">' + fields + '</div></section>';
    const status = String(student.status || 'Active');
    return '<div class="student-detail-view">' +
      '<section class="student-detail-hero"><div class="student-detail-identity">' +
        '<div class="student-detail-photo">' + avatar(student.name, photoUrl, 'Student photo') + '<span class="student-photo-label ' + (photoUrl ? 'loading' : 'no-photo') + '">' + icon('student', 12) + (photoUrl ? 'Loading photo…' : 'No photo uploaded') + '</span></div>' +
        '<div class="student-detail-name"><span class="student-profile-eyebrow">STUDENT PROFILE</span><h3>' + esc(student.name || 'Student') + '</h3><p>' + esc(student.grade || 'Grade not set') + (student.section ? ' · ' + esc(student.section) : '') + '</p><div class="student-detail-badges">' + statusBadge(status) + (student.lrn ? '<span class="student-lrn-chip">LRN · ' + esc(student.lrn) + '</span>' : '') + '</div></div>' +
      '</div><div class="student-detail-rfid"><span>' + icon('scan', 15) + ' RFID CARD</span><strong>' + value(student.rfid) + '</strong></div></section>' +
      '<div class="student-info-grid">' +
        section('School information', 'records', field('Grade', student.grade) + field('Section', student.section) + field('LRN', student.lrn) + field('Status', status)) +
        section('Personal information', 'student', field('Gender', student.gender) + field('Birth date', student.birthdate) + field('Address', student.address, true)) +
        section('Guardian and contact', 'users', field('Guardian name', student.guardian_name) + field('Phone number', student.guardian_phone) + field('Email address', student.guardian_email, true)) +
      '</div></div>';
  }
  function showModal(title, body, options = {}) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.dataset.modal = 'active';
    backdrop.innerHTML = '<section class="modal ' + (options.wide ? 'wide' : '') + (options.studentDetails ? ' student-details-modal' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<header class="modal-head"><h2>' + (options.studentDetails ? '<span class="modal-title-icon">' + icon('student', 17) + '</span>' : '') + esc(title) + '</h2><button class="btn btn-icon" data-action="modal-close" aria-label="Close">' + icon('close', 17) + '</button></header>' +
      '<div class="modal-body">' + body + '</div>' +
      (options.footer ? '<footer class="modal-foot">' + options.footer + '</footer>' : '') +
    '</section>';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) closeModal(); });
    return backdrop;
  }
  function closeModal() {
    document.querySelectorAll('[data-modal="active"]').forEach(modal => { releasePhotoImages(modal); modal.remove(); });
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
      (readOnly ? studentDetailsMarkup(student) : '<form class="auth-form" data-form="student-save" data-student-id="' + esc(id || '') + '">' +
        studentFormMarkup({ ...student, rfid: scannedRfid || student.rfid }, false, tap) +
        '<div class="notice">Attendance is recorded for students. A teacher account is assigned to a grade and does not receive student attendance scans.</div><button class="btn btn-primary" type="submit">' + (id ? 'Save student changes' : 'Add student record') + '</button>' +
      '</form>');
    const footer = readOnly ? '<button class="btn btn-secondary" data-action="modal-close">Close</button><button class="btn btn-primary" data-action="student-edit-details" data-id="' + esc(id || student.id || '') + '">' + icon('edit', 15) + ' Edit student</button>' : '';
    const modal = showModal(title, body, { wide: true, studentDetails: readOnly, footer });
    if (readOnly && student.photo) await hydratePhotoImages(modal);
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
        ? logs.map(row => '<tr><td data-label="Date">' + prettyDate(row.date) + '</td><td data-label="Student"><strong>' + esc(row.name) + '</strong></td><td data-label="Grade">' + esc(row.grade || '—') + '</td><td data-label="RFID" class="mono">' + esc(row.rfid) + '</td><td data-label="Time in">' + prettyTime(row.time_in) + '</td><td data-label="Time out">' + prettyTime(row.time_out) + '</td><td data-label="Status"><span class="badge ' + (row.status === 'Late' ? 'late' : '') + '">' + esc(row.status || 'On Time') + '</span></td><td data-label="Action"><button class="btn btn-danger icon-action" title="Delete log" aria-label="Delete log" data-action="log-delete" data-id="' + row.id + '">' + icon('trash', 15) + '</button></td></tr>').join('')
        : '<tr><td colspan="8"><div class="empty">No attendance logs match these filters.</div></td></tr>';
      const logPages = result.page_count > 1
        ? '<div class="pagination"><span>Page ' + result.page + ' of ' + result.page_count + ' · ' + result.total + ' log entries</span><div class="table-actions"><button class="btn btn-secondary" data-action="logs-page" data-page="' + (result.page - 1) + '"' + (result.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="btn btn-secondary" data-action="logs-page" data-page="' + (result.page + 1) + '"' + (result.page >= result.page_count ? ' disabled' : '') + '>Next</button></div></div>'
        : '';
      content().innerHTML =
        '<section class="card page-section-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('logs', 18) + '</span><div><h2>Student attendance history</h2><p>Time-in and time-out records from RFID scans</p></div></div><button class="btn btn-secondary" data-action="logs-csv">' + icon('download', 16) + ' Export CSV</button></div>' +
        '<form class="toolbar" data-form="logs-filter">' +
          '<div class="field search"><label>Student search</label><input class="filter-input" name="search" value="' + esc(filters.search || '') + '" placeholder="Search student name or RFID"></div>' +
          '<div class="field"><label>Attendance date</label><input class="filter-input" name="date" type="date" value="' + esc(filters.date || '') + '"></div>' +
          (admin ? '<div class="field"><label>Grade</label><select class="filter-input" name="grade"><option value="">All grades</option>' + gradeOptions(filters.grade || '') + '</select></div>' : '') +
          '<button class="btn btn-primary" type="submit">Apply filters</button><button class="btn btn-secondary" type="button" data-action="logs-clear">Clear</button>' +
        '</form><div class="summary-inline"><span>Showing <strong>' + logs.length + '</strong> log entries</span><span>' + (result.total || 0) + ' matching records</span></div></section>' +
        '<section class="card"><div class="table-wrap logs-table-wrap"><table class="logs-table"><thead><tr><th>Date</th><th>Student</th><th>Grade</th><th>RFID</th><th>Time in</th><th>Time out</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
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
        '<section class="card analytics-filter-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('analytics', 18) + '</span><div><h2>Attendance report</h2><p>' + prettyDate(range.start) + ' — ' + prettyDate(range.end) + (grade ? ' · ' + esc(grade) : '') + '</p></div></div><button class="btn btn-secondary" data-action="absent-csv">' + icon('download', 16) + ' Absentees CSV</button></div>' +
        '<form data-form="analytics-filter" class="toolbar analytics-toolbar"><div class="field search"><label class="filter-caption">' + icon('calendar', 14) + ' Report period</label><div class="filter-pills">' + periods.map(item => '<button class="filter-pill ' + (period === item[0] ? 'active' : '') + '" name="period" value="' + item[0] + '" type="submit">' + item[1] + '</button>').join('') + '</div></div>' +
        '<input type="hidden" name="period" value="' + esc(period) + '">' +
        (admin ? '<div class="field"><label>Grade</label><select class="filter-input" name="grade"><option value="">All grades</option>' + gradeOptions(grade) + '</select></div>' : '') +
        (period === 'custom' ? '<div class="field"><label>Start date</label><input class="filter-input" type="date" name="start_date" value="' + esc(range.start) + '"></div><div class="field"><label>End date</label><input class="filter-input" type="date" name="end_date" value="' + esc(range.end) + '"></div><button class="btn btn-primary" type="submit">Update report</button>' : '') +
        '</form></section>' +
        '<div class="stats-grid analytics-stats">' +
          statCard(icon('student', 17), 'Active students', summary.enrolled || 0) +
          statCard(icon('check', 17), data.is_single_day ? 'Present students' : 'Present student-days', summary.present || 0, 'success') +
          statCard(icon('logs', 17), data.is_single_day ? 'Late students' : 'Late student-days', summary.late || 0, 'warning') +
          statCard(icon('warning', 17), data.is_single_day ? 'Absent students' : 'Absent student-days', summary.absent || 0, 'danger') +
        '</div>' +
        (state.user.role === 'Teacher' && !grades.includes(state.user.assigned_grade) ? '<div class="notice" style="margin-top:15px">Your account has no valid grade assignment. Ask an Admin to assign your grade before viewing reports.</div>' : '') +
        '<section class="card analytics-chart-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('analytics', 18) + '</span><div><h2>' + (data.is_single_day ? 'Hourly attendance velocity' : 'Daily attendance vs absences') + '</h2><p>' + esc(data.operating_days || 1) + ' observed attendance day' + (Number(data.operating_days) === 1 ? '' : 's') + ' · ' + (data.is_single_day ? 'Students by time-in hour' : 'Present and absent student-days') + '</p></div></div></div>' + (data.is_single_day ? hourlyChart(data.hourly) : barChart(data.daily)) + '</section>' +
        '<section class="card analytics-distribution-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon"><span class="legend-dot present-dot"></span></span><div><h2>Status distribution</h2><p>Attendance totals for the selected period</p></div></div></div><div class="dist-track"><span class="dist-on-time" style="width:' + onTimeWidth + '%"></span><span class="dist-late" style="width:' + lateWidth + '%"></span><span class="dist-absent" style="width:' + absentWidth + '%"></span></div><div class="summary-inline"><span><i class="legend-dot present-dot"></i> On time <strong>' + (summary.on_time || 0) + '</strong></span><span><i class="legend-dot late-dot"></i> Late <strong>' + (summary.late || 0) + '</strong></span><span><i class="legend-dot absent-dot"></i> Absent <strong>' + (summary.absent || 0) + '</strong></span><span>Attendance rate <strong>' + (summary.attendance_rate || 0) + '%</strong></span></div></section>' +
        '<section class="card analytics-grade-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('records', 18) + '</span><div><h2>Grade-level attendance comparison</h2><p>Attendance rates across the selected period</p></div></div></div><div class="table-wrap"><table><thead><tr><th>Grade</th><th>Active students</th><th>Present student-days</th><th>Late</th><th>Absent student-days</th><th>Attendance rate</th></tr></thead><tbody>' +
          ((data.by_grade || []).length ? data.by_grade.map(row => '<tr><td><strong>' + esc(row.grade) + '</strong></td><td>' + row.enrolled + '</td><td>' + row.present + '</td><td>' + row.late + '</td><td>' + row.absent + '</td><td><span class="badge">' + row.attendance_rate + '%</span></td></tr>').join('') : '<tr><td colspan="6"><div class="empty">No grade data available.</div></td></tr>') +
        '</tbody></table></div></section>' +
        '<section class="card analytics-absent-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('warning', 18) + '</span><div><h2>' + (data.is_single_day ? 'Students absent on this date' : 'At-risk students') + '</h2><p>' + (data.is_single_day ? 'Students without a time-in scan for this date.' : 'Students who missed one or more observed school days in this range.') + '</p></div></div><span class="badge">' + (data.absentees || []).length + ' listed</span></div><div class="table-wrap"><table><thead><tr><th>Student</th><th>RFID</th><th>Grade / Section</th>' + (data.is_single_day ? '<th>Status</th>' : '<th>Days absent</th><th>Absence rate</th>') + '<th>Guardian</th><th>Contact</th><th>Action</th></tr></thead><tbody>' +
          ((data.absentees || []).length ? data.absentees.map(student => '<tr><td><div class="student-cell">' + avatar(student.name, student.photo ? '/api/photos/student/' + encodeURIComponent(student.id) : '') + '<strong>' + esc(student.name) + '</strong></div></td><td class="mono">' + esc(student.rfid) + '</td><td>' + esc(student.grade) + ' · ' + esc(student.section || '—') + '</td>' + (data.is_single_day ? '<td><span class="badge inactive">Absent</span></td>' : '<td>' + student.days_absent + ' / ' + data.operating_days + ' days</td><td><span class="badge late">' + student.absence_rate + '% missed</span></td>') + '<td>' + esc(student.guardian_name || '—') + '</td><td>' + (student.guardian_phone ? '<a href="tel:' + esc(student.guardian_phone) + '">' + esc(student.guardian_phone) + '</a>' : student.guardian_email ? '<a href="mailto:' + esc(student.guardian_email) + '">' + esc(student.guardian_email) + '</a>' : '—') + '</td><td><button class="btn btn-soft" data-action="student-view" data-id="' + student.id + '">' + icon('eye', 15) + ' View</button></td></tr>').join('') : '<tr><td colspan="8"><div class="empty">No absent or at-risk students for this period.</div></td></tr>') +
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
        '<section class="card users-overview-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('users', 18) + '</span><div><h2>Accounts and teacher assignments</h2><p>Assign each teacher to a grade so student access stays organized.</p></div></div><button class="btn btn-primary" data-action="user-add">' + icon('plus', 16) + ' Add account</button></div>' +
        '<div class="callout">' + icon('records', 16) + '<span><strong>Grade assignment:</strong> each Teacher account can be assigned to a grade. Assigned teacher names are shown on Student Records.</span></div>' +
        '<div class="account-stats"><div class="account-stat"><span class="account-stat-icon">' + icon('student', 16) + '</span><div><strong>' + users.filter(user => user.role === 'Teacher').length + '</strong><small>Teachers</small></div></div><div class="account-stat"><span class="account-stat-icon pending">' + icon('logs', 16) + '</span><div><strong>' + users.filter(user => user.status === 'Pending').length + '</strong><small>Pending requests</small></div></div><div class="account-stat"><span class="account-stat-icon admin">' + icon('settings', 16) + '</span><div><strong>' + users.filter(user => user.role === 'Admin').length + '</strong><small>Admins</small></div></div></div></section>' +
        '<section class="card page-section-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('records', 18) + '</span><div><h2>Team directory</h2><p>Review access, grade assignments, and account status.</p></div></div><span class="record-total-chip">' + icon('users', 15) + ' ' + users.length + ' accounts</span></div><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Assigned grade</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        (users.length ? users.map(user => '<tr><td><div class="student-cell">' + avatar(user.full_name) + '<div><strong>' + esc(user.full_name) + (Number(user.id) === Number(state.user.id) ? ' <small>(you)</small>' : '') + '</strong><small>' + esc(user.username || '') + '</small></div></div></td><td>' + esc(user.email) + '</td><td>' + esc(user.role) + '</td><td>' + (user.role === 'Teacher' ? esc(user.assigned_grade || 'Unassigned') : '—') + '</td><td>' + statusBadge(user.status) + '</td><td><div class="table-actions">' +
          (user.status === 'Pending' ? '<button class="btn btn-success" data-action="user-approve" data-id="' + user.id + '">' + icon('check', 15) + ' Approve</button>' : '') +
          '<button class="btn btn-secondary" data-action="user-edit" data-id="' + user.id + '">' + icon('edit', 15) + ' Edit</button>' +
          (Number(user.id) !== Number(state.user.id) ? '<button class="btn btn-danger" data-action="user-delete" data-id="' + user.id + '">' + icon('trash', 15) + ' Delete</button>' : '') +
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
          '<section class="card settings-profile-card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('users', 18) + '</span><div><h2>My profile</h2><p>Update your account details.</p></div></div>' + avatar(profile.full_name, pic) + '</div>' +
            '<form class="auth-form" data-form="profile-save"><div class="form-grid">' +
              '<div class="field full"><label>Profile picture <small>Optional · JPG, PNG, WebP</small></label><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><small class="profile-photo-hint" aria-live="polite">Large photos are optimized before upload.</small></div>' +
              '<div class="field"><label>Full name</label><input name="full_name" value="' + esc(profile.full_name) + '" required></div>' +
              '<div class="field"><label>Email</label><input name="email" type="email" value="' + esc(profile.email) + '" required></div>' +
              '<div class="field"><label>Position</label><input value="' + esc(profile.role || '—') + '" readonly></div>' +
              '<div class="field"><label>Phone</label><input name="phone" value="' + esc(profile.phone) + '"></div>' +
              '<div class="field"><label>Institutional email</label><input name="institutional_email" type="email" value="' + esc(profile.institutional_email) + '"></div>' +
              '<div class="field"><label>New password</label><input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Leave blank to keep current"></div>' +
              '<div class="field full"><label>Address</label><textarea name="address">' + esc(profile.address) + '</textarea></div>' +
            '</div><button class="btn btn-primary" type="submit">' + icon('check', 16) + ' Save profile</button></form>' +
            '<div class="notice" style="margin-top:12px">Your name and email update immediately. If you change your password, use the new password the next time you sign in.</div>' +
          '</section>' +
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('sun', 18) + '</span><div><h2>Appearance</h2><p>Choose a comfortable display for this browser.</p></div></div></div><div class="setting-row"><div><strong>Color theme</strong><small>The dashboard opens in light mode by default.</small></div><button class="btn btn-secondary" data-action="theme">' + icon(state.theme === 'dark' ? 'sun' : 'moon', 16) + ' ' + (state.theme === 'dark' ? 'Use light mode' : 'Use dark mode') + '</button></div></section>' +
        '</div><div>' +
          (admin ? '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('logs', 18) + '</span><div><h2>Attendance time rules</h2><p>Used by the RFID reader to set on-time, late, and time-out results.</p></div></div></div><form class="auth-form" data-form="time-save">' +
            '<div class="field"><label>Time-in opens</label><input name="timein_start" type="time" value="' + esc(data.time_settings?.timein_start || '07:00') + '" required></div>' +
            '<div class="field"><label>Late after</label><input name="late_time" type="time" value="' + esc(data.time_settings?.late_time || '08:00') + '" required></div>' +
            '<div class="field"><label>Time-out opens</label><input name="timeout_start" type="time" value="' + esc(data.time_settings?.timeout_start || '15:00') + '" required></div>' +
            '<button class="btn btn-primary" type="submit">' + icon('check', 16) + ' Save attendance times</button></form></section>' : '') +
          (admin ? '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('users', 18) + '</span><div><h2>Teacher requests</h2><p>' + pending + ' request' + (pending === 1 ? '' : 's') + ' waiting for review.</p></div></div><a class="btn btn-secondary" href="/users.php" data-nav>' + icon('users', 15) + ' All accounts</a></div>' +
            (pending ? data.pending.map(user => '<div class="setting-row"><div><strong>' + esc(user.full_name) + '</strong><small>' + esc(user.email) + ' · ' + esc(user.assigned_grade || 'No grade') + '</small></div><div class="table-actions"><button class="btn btn-success" data-action="approve-pending" data-id="' + user.id + '">' + icon('check', 15) + ' Approve</button><button class="btn btn-danger" data-action="decline-pending" data-id="' + user.id + '">' + icon('close', 15) + ' Decline</button></div></div>').join('') : '<div class="empty">No pending requests.</div>') + '</section>' : '') +
          (admin ? '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('device', 18) + '</span><div><h2>Guardian email alerts</h2><p>Optional Google Apps Script web app link.</p></div></div></div><form class="auth-form" data-form="email-save"><div class="field"><label>Apps Script web app URL</label><input type="url" name="google_script_url" value="' + esc(data.google_script_url || '') + '" placeholder="https://script.google.com/macros/s/.../exec"><small>Keep blank to leave automatic emails off. This does not affect RFID attendance scans.</small></div><button class="btn btn-secondary" type="submit">' + icon('check', 16) + ' Save email setting</button></form></section>' : '') +
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('settings', 18) + '</span><div><h2>Your access</h2><p>Role and attendance scope</p></div></div></div><div class="setting-row"><div><strong>' + esc(profile.role) + '</strong><small>Account role</small></div><span class="badge">' + esc(profile.status) + '</span></div><div class="setting-row"><div><strong>' + esc(profile.assigned_grade || 'All grades') + '</strong><small>Grade assignment</small></div></div></section>' +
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
        '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('device', 18) + '</span><div><h2>Reader connection</h2><p>' + (result.configured ? 'Manage the settings saved for your ESP32 reader.' : 'First-time setup is needed before the ESP32 can fetch settings.') + '</p></div></div><span class="status-pill"><span class="dot"></span> Check reader from Dashboard</span></div>' +
        '<div class="callout"><strong>Cloudflare reader endpoint.</strong> These settings control what the ESP32 receives from <code>esp32_config.php</code>. Set the board’s config URL to this Cloudflare workers.dev site in Arduino IDE, then save the matching device key here before testing scans.</div></section>' +
        (!result.configured ? '<div class="notice" style="margin:12px 0">No device settings are saved in Cloudflare yet. Enter the key already stored in your ESP32 sketch and its Wi-Fi details. If you leave the key blank, a new key will be generated and the sketch must be updated to match.</div>' : '') +
        '<form class="auth-form" data-form="device-save">' +
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('device', 18) + '</span><div><h2>Device and network</h2><p>Website-side settings returned to the board.</p></div></div><label class="setting-row" style="border:0;padding:0"><span style="font-weight:700">Reader enabled</span><input class="switch" type="checkbox" name="enabled"' + (cfg.enabled === false ? '' : ' checked') + '></label></div>' +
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
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('analytics', 18) + '</span><div><h2>Display screen</h2><p>Text and hardware profile for the ESP32 display.</p></div></div><label class="setting-row" style="border:0;padding:0"><span style="font-weight:700">Display on</span><input class="switch" type="checkbox" name="display.enabled"' + (display.enabled === false ? '' : ' checked') + '></label></div>' +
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
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('logs', 18) + '</span><div><h2>Attendance time rules</h2><p>The ESP32 uses these windows when it saves check-ins.</p></div></div></div><div class="form-grid">' +
            field('timein_start','Time-in opens',result.time_settings?.timein_start || '07:00','time','required') +
            field('late_time','Late after',result.time_settings?.late_time || '08:00','time','required') +
            field('timeout_start','Time-out opens',result.time_settings?.timeout_start || '15:00','time','required') +
          '</div></section>' +
          '<section class="card"><div class="section-title"><div class="section-heading-copy"><span class="section-icon">' + icon('settings', 18) + '</span><div><h2>Device key</h2><p>Keep this private. The reader uses it to fetch settings.</p></div></div></div>' +
            '<div class="form-grid"><div class="field full"><label>Current or existing key</label><div class="password-wrap"><input id="device-key-confirm" type="password" readonly value="' + esc(cfg.device_key || '') + '"><button class="show-password" type="button" data-show-password="device-key-confirm">Show</button></div></div></div>' +
            '<div class="summary-inline"><span>Config endpoint <strong>' + esc(location.origin + '/esp32_config.php?key=••••••') + '</strong></span></div>' +
            '<div class="notice" style="margin-top:12px">Do not rotate this key unless you can also update the ESP32 firmware configuration. Rotating makes the old key stop working.</div>' +
          '</section>' +
          '<div class="page-actions device-actions"><button class="btn btn-primary" type="submit">' + icon('check', 16) + ' Save all device settings</button><button class="btn btn-danger" type="button" data-action="device-rotate">' + icon('settings', 16) + ' Rotate device key</button></div>' +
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
      const nextIcon = state.theme === 'dark' ? 'sun' : 'moon';
      if (btn.closest('.side-bottom')) btn.innerHTML = icon(nextIcon, 17) + '<span>' + (state.theme === 'dark' ? 'LIGHT MODE' : 'DARK MODE') + '</span>';
      else if (btn.getAttribute('aria-label')) btn.innerHTML = icon(nextIcon, 17);
      else btn.innerHTML = icon(nextIcon, 16) + ' ' + (state.theme === 'dark' ? 'Use light mode' : 'Use dark mode');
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
    if (tab) {
      const container = document.getElementById('container');
      if (container) container.classList.toggle('right-panel-active', tab.dataset.authMode === 'register');
      else authMarkup(tab.dataset.authMode);
      return;
    }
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
    if (action === 'student-edit-details') { const id = button.dataset.id; closeModal(); return openStudentModal(id); }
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

  document.addEventListener('input', event => {
    const search = event.target.closest('[data-grade-search]');
    if (!search) return;
    const section = search.closest('.grade-section');
    if (!section) return;
    const query = search.value.trim().toLowerCase();
    const rows = Array.from(section.querySelectorAll('[data-record-search]'));
    let visible = 0;
    rows.forEach(row => {
      const matches = !query || row.dataset.recordSearch.includes(query);
      row.hidden = !matches;
      if (matches) visible += 1;
    });
    const empty = section.querySelector('.grade-search-empty');
    if (empty) empty.hidden = visible > 0;
  });

  document.addEventListener('change', event => {
    if (event.target.matches('[data-form="profile-save"] [name="photo"]')) {
      const input = event.target;
      const file = input.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        input.value = '';
        toast('Choose a JPG, PNG, or WebP profile photo.', 'error');
        return;
      }
      const avatarElement = input.closest('.settings-profile-card')?.querySelector('.section-title > .avatar');
      const previous = avatarElement?.querySelector('img');
      if (previous?.dataset.photoObjectUrl) URL.revokeObjectURL(previous.dataset.photoObjectUrl);
      previous?.remove();
      if (avatarElement) {
        const image = document.createElement('img');
        const previewUrl = URL.createObjectURL(file);
        image.alt = 'Selected profile picture preview';
        image.dataset.photoObjectUrl = previewUrl;
        image.src = previewUrl;
        avatarElement.appendChild(image);
      }
      const hint = input.parentElement.querySelector('.profile-photo-hint');
      if (hint) hint.textContent = file.name + ' selected. Save profile to upload it.';
      return;
    }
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
    const originalButtonMarkup = button?.innerHTML;
    if (button) { button.disabled = true; button.innerHTML = '<span class="spinner"></span> Saving…'; }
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
        let photo = form.querySelector('[name="photo"]')?.files?.[0];
        if (photo && !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) throw new Error('Use a JPG, PNG, or WebP profile photo.');
        if (photo) photo = await prepareProfilePhoto(photo);
        const savedProfile = await api('/api/settings/profile', { method: 'PUT', body: payload });
        let photoError = '';
        if (photo) {
          const formData = new FormData(); formData.append('photo', photo);
          try {
            await api('/api/photos/admin/' + state.user.id, { method: 'POST', body: formData });
            state.user.has_profile_pic = true;
          }
          catch (error) { photoError = error.message; }
        }
        if (savedProfile.user) state.user = { ...state.user, ...savedProfile.user };
        toast(photoError ? 'Profile saved, but the picture was not uploaded: ' + photoError : (savedProfile.message || 'Profile saved.'), photoError ? 'error' : 'success');
        await goto('/settings.php', true);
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
      if (button && button.isConnected) { button.disabled = false; button.innerHTML = originalButtonMarkup || 'Save'; }
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeModal(); stopTimers(); document.getElementById('sidebar')?.classList.remove('open'); document.querySelector('.sidebar-scrim')?.classList.remove('open'); }
  });
  window.addEventListener('popstate', () => { stopTimers(); renderRoute(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  renderRoute();
})();

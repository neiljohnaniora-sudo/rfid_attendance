/* ============================================================
   ui.js — theme toggle, toasts, confirm dialogs (deferred)
   Follows modern-web-guidance: 3-state color-scheme model,
   popover="manual" toasts, native <dialog> confirmations.
   ============================================================ */
(function () {
    'use strict';

    var META = 'meta[name="color-scheme"]';

    /* ---------- Theme (dashboard defaults to light; other pages can follow system) ---------- */

    var pageThemeDefault = 'light dark';

    function storedScheme() {
        try { return localStorage.getItem('color-scheme'); } catch (e) { return null; }
    }

    function systemPrefersDark() {
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    function resolvedScheme() {
        var s = storedScheme();
        if (s === 'light' || s === 'dark') return s;
        var meta = document.querySelector(META);
        if (meta && (meta.content === 'light' || meta.content === 'dark')) return meta.content;
        return systemPrefersDark() ? 'dark' : 'light';
    }

    function syncThemeToggle() {
        var btn = document.getElementById('theme-toggle');
        if (!btn) return;
        var current = resolvedScheme();
        var label = btn.querySelector('.theme-label');
        if (label) label.textContent = current === 'dark' ? 'Dark' : 'Light';
        var sr = btn.querySelector('#theme-toggle-text, .sr-only');
        if (sr) sr.textContent = 'Switch to ' + (current === 'dark' ? 'light' : 'dark') + ' theme';
        btn.setAttribute('aria-pressed', current === 'dark' ? 'true' : 'false');
    }

    function applyScheme(value) {
        var meta = document.querySelector(META);
        if (meta) meta.content = value || pageThemeDefault;
        syncThemeToggle();
    }

    function initTheme() {
        var meta = document.querySelector(META);
        if (meta && (meta.content === 'light' || meta.content === 'dark' || meta.content === 'light dark')) {
            pageThemeDefault = meta.content;
        }
        applyScheme(storedScheme() || pageThemeDefault);
        // Keep pages using the system default in sync with OS preference changes.
        if (window.matchMedia) {
            var mq = window.matchMedia('(prefers-color-scheme: dark)');
            var onChange = function () { if (!storedScheme() && pageThemeDefault === 'light dark') applyScheme('light dark'); };
            if (mq.addEventListener) mq.addEventListener('change', onChange);
            else if (mq.addListener) mq.addListener(onChange);
        }
        // Cross-tab sync (storage event only fires in *other* tabs)
        window.addEventListener('storage', function (e) {
            if (e.key === 'color-scheme') applyScheme(e.newValue || pageThemeDefault);
        });
    }

    function toggleTheme() {
        var target = resolvedScheme() === 'dark' ? 'light' : 'dark';
        var sys = systemPrefersDark() ? 'dark' : 'light';
        try {
            if (target === sys && pageThemeDefault === 'light dark') localStorage.removeItem('color-scheme');
            else localStorage.setItem('color-scheme', target);
        } catch (e) { /* private mode: apply for this view only */ }
        applyScheme(target === sys && pageThemeDefault === 'light dark' ? 'light dark' : target);
    }

    /* ---------- Toasts (persistent, manual popovers) ---------- */

    var toastRegion = null;
    var toastSeq = 0;

    function ensureToastRegion() {
        if (toastRegion && document.body.contains(toastRegion)) return toastRegion;
        toastRegion = document.createElement('div');
        toastRegion.id = 'toast-region';
        toastRegion.setAttribute('role', 'region');
        toastRegion.setAttribute('aria-label', 'Notifications');
        // Fallback announcement path when Element.arialNotify() is unavailable
        if (!('ariaNotify' in HTMLElement.prototype)) {
            toastRegion.setAttribute('aria-live', 'polite');
        }
        document.body.appendChild(toastRegion);
        return toastRegion;
    }

    var ICONS = {
        success: 'fa-circle-check',
        error: 'fa-circle-xmark',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };

    function toast(message, opts) {
        opts = opts || {};
        var type = opts.type || 'info';
        var region = ensureToastRegion();

        var el = document.createElement('div');
        el.className = 'toast toast--' + type;
        el.setAttribute('popover', 'manual');
        el.id = 'toast-' + (++toastSeq);
        el.style.setProperty('--toast-i', String(toastSeq - 1));

        var body = document.createElement('div');
        body.className = 'toast__body';
        if (opts.title) {
            var t = document.createElement('div');
            t.className = 'toast__title';
            t.textContent = opts.title;
            body.appendChild(t);
        }
        var msg = document.createElement('div');
        msg.className = 'toast__msg';
        msg.textContent = message;
        body.appendChild(msg);

        var icon = document.createElement('i');
        icon.className = 'fa-solid ' + (ICONS[type] || ICONS.info) + ' toast__icon';
        icon.setAttribute('aria-hidden', 'true');

        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'toast__close';
        close.setAttribute('popovertarget', el.id);
        close.setAttribute('popovertargetaction', 'hide');
        close.setAttribute('aria-label', 'Close notification');
        close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';

        el.appendChild(icon);
        el.appendChild(body);
        el.appendChild(close);
        region.appendChild(el);

        if (typeof el.showPopover === 'function') el.showPopover();

        // Announce (ariaNotify preferred; live region covers older engines)
        var text = (opts.title ? opts.title + ': ' : '') + message;
        if (typeof el.ariaNotify === 'function') {
            try { el.ariaNotify(text, { interrupt: 'polite' }); } catch (e) { /* noop */ }
        }

        // Auto-dismiss for low-importance events; pause while focused inside
        if (opts.timeout !== 0) {
            var ms = opts.timeout || 5000;
            var timer = setTimeout(function tick() {
                if (el.contains(document.activeElement)) {
                    timer = setTimeout(tick, 1500);
                    return;
                }
                dismiss(el);
            }, ms);
        }
        return el;
    }

    function dismiss(el) {
        if (!el || !el.isConnected) return;
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
            el.hidePopover();
        }
        el.addEventListener('transitionend', function () { el.remove(); }, { once: true });
        setTimeout(function () { if (el.isConnected) el.remove(); }, 400);
    }

    /* ---------- Confirm dialog (native modal <dialog>) ---------- */

    function confirmDialog(opts) {
        opts = opts || {};
        return new Promise(function (resolve) {
            var dlg = document.createElement('dialog');
            dlg.className = 'app-confirm';
            dlg.setAttribute('aria-labelledby', 'app-confirm-title-' + (++toastSeq));

            var title = document.createElement('h2');
            title.className = 'app-confirm__title';
            title.id = 'app-confirm-title-' + toastSeq;
            title.textContent = opts.title || 'Are you sure?';

            var msg = document.createElement('p');
            msg.className = 'app-confirm__msg';
            msg.textContent = opts.message || '';

            var actions = document.createElement('div');
            actions.className = 'app-confirm__actions';

            var cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.className = 'btn btn--ghost';
            cancel.textContent = opts.cancelText || 'Cancel';
            cancel.autofocus = true; // safe action focused for destructive prompts

            var ok = document.createElement('button');
            ok.type = 'button';
            ok.className = 'btn ' + (opts.danger ? 'btn--danger' : 'btn--primary');
            ok.textContent = opts.confirmText || 'Confirm';

            actions.appendChild(cancel);
            actions.appendChild(ok);
            dlg.appendChild(title);
            dlg.appendChild(msg);
            dlg.appendChild(actions);
            document.body.appendChild(dlg);

            function done(result) {
                dlg.close();
                dlg.remove();
                resolve(result);
            }
            cancel.addEventListener('click', function () { done(false); });
            ok.addEventListener('click', function () { done(true); });
            // Esc / backdrop → cancellable (closerequest default)
            dlg.addEventListener('close', function () {
                var r = dlg.returnValue;
                dlg.remove();
                resolve(r === 'confirm');
            });

            if (typeof dlg.showModal === 'function') dlg.showModal();
            else { // extremely old engines
                done(window.confirm((opts.title || '') + '\n' + (opts.message || '')));
            }
        });
    }

    /* ---------- Wire up ---------- */

    function ready(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
        else fn();
    }

    initTheme();

    ready(function () {
        var btn = document.getElementById('theme-toggle');
        if (btn) {
            btn.addEventListener('click', toggleTheme);
        }
    });

    window.appToast = toast;
    window.appConfirm = confirmDialog;
    window.appThemeToggle = toggleTheme;
})();

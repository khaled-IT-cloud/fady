// ═══════════════════════════════════════════════════════════
// app-ui.js — محرك واجهة التطبيق (الثيم، PWA، التوست، النوافذ، الاحتفال، التصدير)
// Powered by SIRB · سِرب
// ═══════════════════════════════════════════════════════════

(function () {
  const THEME_KEY = 'sirb_school_theme';
  let deferredPrompt = null;
  let countdownInterval = null;

  const ICONS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
  };

  function getStoredTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#07100f' : '#0f5e54');
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
      btn.setAttribute('aria-label', theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي');
      btn.title = theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
    });
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  function ensureToastStack() {
    let stack = document.getElementById('sirb-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'sirb-toast-stack';
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function toast(message, type = 'success', duration = 3200) {
    const stack = ensureToastStack();
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${typeof esc === 'function' ? esc(message) : message}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
      setTimeout(() => el.remove(), 240);
    }, duration);
  }

  function openSheet({ id = 'sirb-sheet', title = '', bodyHtml = '', footHtml = '', onOpen = null }) {
    closeSheet(id);
    const backdrop = document.createElement('div');
    backdrop.id = id;
    backdrop.className = 'sheet-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="sheet-panel">
        <div class="sheet-handle"></div>
        <div class="sheet-head">
          <h3 class="sheet-title">${typeof esc === 'function' ? esc(title) : title}</h3>
          <button type="button" class="icon-btn" data-sheet-close aria-label="إغلاق">${ICONS.close}</button>
        </div>
        <div class="sheet-body">${bodyHtml}</div>
        ${footHtml ? `<div class="sheet-foot">${footHtml}</div>` : ''}
      </div>
    `;
    document.body.appendChild(backdrop);

    const dismiss = () => closeSheet(id);
    backdrop.addEventListener('click', e => { if (e.target === backdrop) dismiss(); });
    backdrop.querySelector('[data-sheet-close]')?.addEventListener('click', dismiss);

    const onKey = e => {
      if (e.key === 'Escape') {
        dismiss();
        document.removeEventListener('keydown', onKey);
      }
    };
    document.addEventListener('keydown', onKey);
    backdrop._cleanupKey = () => document.removeEventListener('keydown', onKey);

    requestAnimationFrame(() => backdrop.classList.add('open'));
    if (typeof onOpen === 'function') onOpen(backdrop);
    return backdrop;
  }

  function closeSheet(id = 'sirb-sheet') {
    const el = document.getElementById(id);
    if (!el) return;
    if (el._cleanupKey) el._cleanupKey();
    el.classList.remove('open');
    setTimeout(() => el.remove(), 220);
  }

  function confirmDialog({ title = 'تأكيد الإجراء', text = '', confirmText = 'تأكيد', cancelText = 'إلغاء', danger = false }) {
    return new Promise(resolve => {
      const sheet = openSheet({
        id: 'sirb-confirm-sheet',
        title,
        bodyHtml: `<p style="margin:0;color:var(--ink-2);line-height:1.65;">${typeof esc === 'function' ? esc(text) : text}</p>`,
        footHtml: `
          <button type="button" class="btn btn-surface" data-confirm-cancel>${typeof esc === 'function' ? esc(cancelText) : cancelText}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm-ok>${typeof esc === 'function' ? esc(confirmText) : confirmText}</button>
        `
      });
      let settled = false;
      const done = val => {
        if (settled) return;
        settled = true;
        closeSheet('sirb-confirm-sheet');
        resolve(val);
      };
      sheet.querySelector('[data-confirm-ok]')?.addEventListener('click', () => done(true));
      sheet.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => done(false));
      sheet.querySelector('[data-sheet-close]')?.addEventListener('click', () => done(false));
      sheet.addEventListener('click', e => { if (e.target === sheet) done(false); });
    });
  }

  function openLightbox(url, name = 'صورة مرفقة') {
    const existing = document.getElementById('sirb-lightbox');
    if (existing) existing.remove();
    const box = document.createElement('div');
    box.id = 'sirb-lightbox';
    box.className = 'lightbox-backdrop';
    box.innerHTML = `
      <img class="lightbox-img" src="${url}" alt="${typeof esc === 'function' ? esc(name) : name}">
      <div class="lightbox-bar">
        <span>${typeof esc === 'function' ? esc(name) : name}</span>
        <a class="btn btn-primary btn-sm" href="${url}" target="_blank" rel="noopener noreferrer" download="${typeof esc === 'function' ? esc(name) : name}">${ICONS.download} تحميل</a>
        <button type="button" class="btn btn-surface btn-sm" data-lb-close>إغلاق</button>
      </div>
    `;
    document.body.appendChild(box);
    const close = () => box.remove();
    box.querySelector('[data-lb-close]')?.addEventListener('click', close);
    box.addEventListener('click', e => { if (e.target === box) close(); });
  }

  function celebrate() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:120;';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.scale(dpr, dpr);

    const colors = ['#14b8a6', '#e5be67', '#0f5e54', '#f472b6', '#ffffff', '#34d399'];
    const particles = Array.from({ length: 78 }, () => ({
      x: window.innerWidth * (0.25 + Math.random() * 0.5),
      y: window.innerHeight * 0.58,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 5,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));

    const start = performance.now();
    function tick(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.36;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life = Math.max(0, 1 - elapsed / 2400);
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (elapsed < 2450) requestAnimationFrame(tick);
      else canvas.remove();
    }
    requestAnimationFrame(tick);
  }

  function animateNumber(el, target) {
    if (!el) return;
    const to = Number(target) || 0;
    const from = Number(el.dataset.val) || 0;
    el.dataset.val = String(to);
    if (from === to) { el.textContent = String(to); return; }
    const start = performance.now();
    const dur = 520;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = String(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  async function copyText(text, label = 'تم النسخ') {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      toast(label, 'gold');
      return true;
    } catch {
      toast('تعذر النسخ تلقائياً', 'error');
      return false;
    }
  }

  function exportCSV(filename, headers, rows) {
    const escapeCell = v => {
      const s = String(v ?? '').replace(/\r?\n/g, ' ');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [headers.map(escapeCell).join(','), ...rows.map(r => r.map(escapeCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('تم تصدير كشف Excel/CSV بنجاح', 'success');
  }

  function openInstallGuide() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(choice => {
        if (choice.outcome === 'accepted') toast('تم تثبيت تطبيق سِرب على هاتفك!', 'gold');
        deferredPrompt = null;
      }).catch(() => {});
      return;
    }
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    openSheet({
      id: 'sirb-install-sheet',
      title: 'تثبيت منصة سِرب كتطبيق على الهاتف',
      bodyHtml: `
        <div class="stack">
          <div class="card" style="background:var(--surface-2);">
            <strong style="display:block;margin-bottom:6px;color:var(--brand);">على الآيفون (Safari)</strong>
            <ol style="margin:0;padding-right:18px;color:var(--ink-2);font-size:14px;line-height:1.8;">
              <li>اضغط على زر <strong>المشاركة (Share)</strong> أسفل الشاشة.</li>
              <li>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
              <li>اضغط <strong>إضافة</strong> وسيظهر التطبيق كأيقونة مباشرة مثل أي تطبيق أصلي.</li>
            </ol>
          </div>
          <div class="card" style="background:var(--surface-2);">
            <strong style="display:block;margin-bottom:6px;color:var(--brand);">على الأندرويد (Chrome)</strong>
            <ol style="margin:0;padding-right:18px;color:var(--ink-2);font-size:14px;line-height:1.8;">
              <li>اضغط قائمة النقاط الثلاث <strong>(⋮)</strong> أعلى المتصفح.</li>
              <li>اختر <strong>تثبيت التطبيق (Install app)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</li>
            </ol>
          </div>
          ${isIOS ? '<p class="field-hint" style="margin:0;">أنت تستخدم جهاز iOS — اتبع خطوات Safari أعلاه لتجربة ملء الشاشة.</p>' : ''}
        </div>
      `,
      footHtml: `<button type="button" class="btn btn-primary btn-block" data-install-done>فهمت، تمام</button>`,
      onOpen: sheet => {
        sheet.querySelector('[data-install-done]')?.addEventListener('click', () => closeSheet('sirb-install-sheet'));
      }
    });
  }

  function startCountdowns() {
    if (countdownInterval) clearInterval(countdownInterval);
    const update = () => {
      if (typeof left !== 'function') return;
      document.querySelectorAll('[data-deadline]').forEach(el => {
        const dl = el.getAttribute('data-deadline');
        if (dl) el.textContent = left(dl);
      });
    };
    update();
    countdownInterval = setInterval(update, 30000);
  }

  function registerSW() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function initCommon() {
    applyTheme(getStoredTheme());
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.addEventListener('click', toggleTheme);
    });
    document.querySelectorAll('[data-install-btn]').forEach(btn => {
      btn.addEventListener('click', openInstallGuide);
    });
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredPrompt = e;
    });
    registerSW();
  }

  window.AppUI = {
    ICONS,
    initCommon,
    applyTheme,
    toggleTheme,
    toast,
    openSheet,
    closeSheet,
    confirmDialog,
    openLightbox,
    celebrate,
    animateNumber,
    copyText,
    exportCSV,
    openInstallGuide,
    startCountdowns
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCommon);
  } else {
    initCommon();
  }
})();

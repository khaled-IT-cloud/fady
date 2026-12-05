// admin-center.js — لوحة مدير المركز / ضابط الجودة
(function () {
  const state = {
    profile: null,
    classes: [],
    tasks: [],
    submissions: [],
    students: [],
    teachers: [],
    period: '30',
    activeTab: 'dashboard',
    charts: {},
    studentQuery: '',
    qualityClassId: 'all',
    qualityTaskId: '',
    qpFilter: 'all',
    qpQuery: ''
  };

  const classById = id => state.classes.find(c => c.id === id);
  const taskById = id => state.tasks.find(t => t.id === id);
  const studentById = id => state.students.find(s => s.id === id);

  const inPeriod = dateStr => {
    if (state.period === 'all' || !dateStr) return true;
    const d = new Date(dateStr);
    const from = Date.now() - Number(state.period) * 86400000;
    return d.getTime() >= from;
  };

  // ─── تحميل البيانات ───
  async function loadAll(spin = false) {
    const btn = document.getElementById('refreshBtn');
    if (spin && btn) btn.classList.add('spinning');
    try {
      const [classes, tasks, submissions, students, teachers] = await Promise.all([
        api.getClasses(),
        api.getTasks(),
        api.getSubmissionsForTeacher(),
        api.getStudentsInMyClasses(),
        api.getAllTeachers ? api.getAllTeachers() : Promise.resolve([])
      ]);
      state.classes = classes || [];
      state.tasks = tasks || [];
      state.submissions = submissions || [];
      state.students = students || [];
      state.teachers = teachers || [];
      renderAll();
    } catch (err) {
      AppUI.toast(api.translateAuthError ? api.translateAuthError(err) : err.message, 'error');
    } finally {
      if (btn) setTimeout(() => btn.classList.remove('spinning'), 350);
    }
  }

  // ─── حساب المؤشرات ───
  function computeKPIs() {
    const subs = state.submissions.filter(s => inPeriod(s.submitted_at));
    const totalStudents = state.students.length;
    const submitters = new Set(subs.map(s => s.student_id));
    const delivered = submitters.size;
    const notDelivered = Math.max(0, totalStudents - delivered);

    const graded = subs.filter(s => ['d', 'm', 'p', 'u'].includes(String(s.status || '').toLowerCase()));
    const counts = { d: 0, m: 0, p: 0, u: 0 };
    graded.forEach(s => { counts[String(s.status).toLowerCase()]++; });
    const pass = counts.d + counts.m + counts.p;
    const passRate = graded.length ? Math.round((pass / graded.length) * 100) : 0;
    const pending = subs.filter(s => (s.status || 'pending') === 'pending').length;

    let avgReviewHours = 0;
    const reviewed = subs.filter(s => s.reviewed_at && s.submitted_at);
    if (reviewed.length) {
      const total = reviewed.reduce((acc, s) => acc + (new Date(s.reviewed_at) - new Date(s.submitted_at)) / 3600000, 0);
      avgReviewHours = Math.round(total / reviewed.length);
    }

    const totalExpected = state.tasks.reduce((acc, t) => {
      const cls = classById(t.class_id);
      const n = cls ? state.students.filter(s => s.class_id === cls.id).length : state.students.length;
      return acc + n;
    }, 0);
    const deliveryRate = totalExpected ? Math.round((subs.length / totalExpected) * 100) : 0;

    return { totalStudents, delivered, notDelivered, deliveryRate, pass, fail: counts.u, passRate, pending, avgReviewHours, counts, totalSubs: subs.length };
  }

  // ─── بطاقات KPI ───
  function renderKPIs() {
    const k = computeKPIs();
    const grid = document.getElementById('kpiGrid');
    if (!grid) return;

    const cards = [
      { icon: '👥', label: 'إجمالي الطلاب', value: k.totalStudents, color: 'brand', sub: `${k.delivered} سلّموا` },
      { icon: '✅', label: 'نسبة التسليم', value: k.deliveryRate + '%', color: 'gold', sub: `${k.totalSubs} تسليم` },
      { icon: '❌', label: 'لم يسلّموا', value: k.notDelivered, color: 'warn', sub: 'طالب متأخر' },
      { icon: '🏆', label: 'نسبة النجاح', value: k.passRate + '%', color: 'info', sub: `D+M+P = ${k.pass}` },
      { icon: '⏳', label: 'بانتظار المراجعة', value: k.pending, color: 'warn', sub: 'تسليم' },
      { icon: '⚡', label: 'متوسط المراجعة', value: k.avgReviewHours + 'س', color: 'brand', sub: 'لكل تسليم' }
    ];

    grid.innerHTML = cards.map(c => `
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-icon ${c.color}">${c.icon}</span>
          <span class="pill pill-${c.color === 'brand' ? 'brand' : c.color === 'gold' ? 'gold' : 'reviewed'}">${c.label}</span>
        </div>
        <div class="kpi-num">${c.value}</div>
        <div class="kpi-label">${c.sub}</div>
      </div>
    `).join('');
  }

  // ─── المخططات ───
  function renderCharts() {
    if (typeof Chart === 'undefined') return;
    const k = computeKPIs();

    // Delivery Chart
    const ctxD = document.getElementById('chartDelivery');
    if (ctxD) {
      state.charts.delivery?.destroy();
      state.charts.delivery = new Chart(ctxD, {
        type: 'doughnut',
        data: {
          labels: ['سلّموا', 'لم يسلّموا'],
          datasets: [{ data: [k.delivered, k.notDelivered], backgroundColor: ['#14b8a6', '#f59e0b'], borderWidth: 0 }]
        },
        options: { cutout: '68%', plugins: { legend: { position: 'bottom' } } }
      });
    }

    // Grades Chart
    const ctxG = document.getElementById('chartGrades');
    if (ctxG) {
      state.charts.grades?.destroy();
      state.charts.grades = new Chart(ctxG, {
        type: 'bar',
        data: {
          labels: ['D', 'M', 'P', 'U'],
          datasets: [{ data: [k.counts.d, k.counts.m, k.counts.p, k.counts.u], backgroundColor: ['#14b8a6', '#0ea5e9', '#e5be67', '#ef4444'], borderRadius: 8 }]
        },
        options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
      });
    }

    // Classes Chart
    const ctxC = document.getElementById('chartClasses');
    if (ctxC) {
      const labels = [], values = [];
      state.classes.forEach(c => {
        const students = state.students.filter(s => s.class_id === c.id);
        const clsSubs = state.submissions.filter(s => s.class_id === c.id && inPeriod(s.submitted_at));
        const submitters = new Set(clsSubs.map(s => s.student_id)).size;
        values.push(students.length ? Math.round((submitters / students.length) * 100) : 0);
        labels.push(c.name);
      });
      state.charts.classes?.destroy();
      state.charts.classes = new Chart(ctxC, {
        type: 'bar',
        data: { labels, datasets: [{ label: 'نسبة التسليم %', data: values, backgroundColor: '#14b8a6', borderRadius: 8 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, max: 100 } } }
      });
    }
  }

  // ─── جدول المعلمين ───
  function renderTeachersTable() {
    const el = document.getElementById('teachersTable');
    if (!el) return;
    if (!state.teachers.length) {
      el.innerHTML = `<div class="empty-state"><h3 class="empty-title">لا يوجد معلمون مسجلون</h3></div>`;
      return;
    }
    el.innerHTML = state.teachers.map(t => {
      const tClasses = state.classes.filter(c => c.teacher_id === t.id);
      const tTasks = state.tasks.filter(tk => tClasses.some(c => c.id === tk.class_id));
      const tSubs = state.submissions.filter(s => tTasks.some(tk => tk.id === s.task_id));
      const reviewed = tSubs.filter(s => s.status && s.status !== 'pending').length;
      const rate = tSubs.length ? Math.round((reviewed / tSubs.length) * 100) : 0;
      return `
        <article class="card task-card">
          <div class="task-head">
            <div style="display:flex;gap:10px;align-items:center;">
              <div class="avatar avatar-sm" style="background:var(--brand);">${(t.full_name || 'م').charAt(0)}</div>
              <div>
                <div style="font-weight:800;">${t.full_name || 'معلم'}</div>
                <div style="font-size:12px;color:var(--ink-muted);">${tClasses.length} شعبة · ${tTasks.length} مهمة</div>
              </div>
            </div>
            <span class="pill pill-${rate >= 80 ? 'accepted' : 'pending'}">${rate}% مراجعة</span>
          </div>
        </article>
      `;
    }).join('');
  }

  // ─── جدول الطلاب ───
  function renderStudentsTable() {
    const el = document.getElementById('studentsTable');
    if (!el) return;
    const q = state.studentQuery.trim().toLowerCase();
    const list = state.students.filter(s => !q || (s.full_name || '').toLowerCase().includes(q));

    el.innerHTML = list.map(stu => {
      const cls = classById(stu.class_id);
      const stuSubs = state.submissions.filter(s => s.student_id === stu.id);
      const graded = stuSubs.filter(s => ['d', 'm', 'p', 'u'].includes(String(s.status || '').toLowerCase()));
      const pass = graded.filter(s => s.status !== 'u').length;
      const rate = graded.length ? Math.round((pass / graded.length) * 100) : 0;
      return `
        <article class="card task-card">
          <div class="task-head">
            <div style="display:flex;gap:10px;align-items:center;">
              <div class="avatar avatar-sm" style="background:var(--brand);">${(stu.full_name || 'ط').charAt(0)}</div>
              <div>
                <div style="font-weight:800;">${stu.full_name}</div>
                <div style="font-size:12px;color:var(--ink-muted);">${cls?.name || 'بدون شعبة'} · ${stuSubs.length} تسليم</div>
              </div>
            </div>
            <span class="pill pill-${rate >= 70 ? 'accepted' : 'pending'}">${rate}% نجاح</span>
          </div>
        </article>
      `;
    }).join('');
  }

  // ─── تقرير الجودة ───
  function renderQualityReport() {
    const el = document.getElementById('qualityReport');
    if (!el) return;
    const k = computeKPIs();

    const lateSubs = state.submissions.filter(s => {
      const t = taskById(s.task_id);
      return t && t.deadline && new Date(s.submitted_at) > new Date(t.deadline);
    });
    const unreviewed = state.submissions.filter(s => (s.status || 'pending') === 'pending');

    const rows = [
      { title: 'تسليمات متأخرة (بعد الموعد)', value: lateSubs.length, severity: lateSubs.length > 5 ? 'danger' : 'warn' },
      { title: 'تسليمات غير مراجعة', value: unreviewed.length, severity: unreviewed.length > 10 ? 'danger' : 'warn' },
      { title: 'الطلاب الذين لم يسلّموا', value: k.notDelivered, severity: k.notDelivered > 0 ? 'warn' : 'ok' }
    ];

    el.innerHTML = rows.map(r => `
      <article class="card quality-report-row severity-${r.severity}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:800;">${r.title}</span>
          <span style="font-size:22px;font-weight:900;">${r.value}</span>
        </div>
      </article>
    `).join('');
  }

  // ─── التبويبات ───
  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    const titles = { dashboard: 'لوحة المؤشرات', teachers: 'المعلمون', students: 'الطلاب', quality: 'ضبط الجودة' };
    const el = document.getElementById('desktopSectionTitle');
    if (el) el.textContent = titles[tab] || '';
    if (tab === 'dashboard') renderCharts();
  }

  function renderAll() {
    renderKPIs();
    renderCharts();
    renderTeachersTable();
    renderStudentsTable();
    renderQualityReport();
  }

  // ─── ربط الأحداث ───
  function bindEvents() {
    // التبويبات
    document.querySelectorAll('[data-tab]').forEach(btn =>
      btn.addEventListener('click', () => setTab(btn.dataset.tab))
    );

    // تحديث
    document.getElementById('refreshBtn')?.addEventListener('click', () => loadAll(true));

    // فلتر الفترة الزمنية
    document.getElementById('periodFilter')?.addEventListener('change', e => {
      state.period = e.target.value;
      renderAll();
    });

    // البحث عن طالب
    document.getElementById('studentSearch')?.addEventListener('input', e => {
      state.studentQuery = e.target.value;
      renderStudentsTable();
    });

    // تسجيل الخروج
    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
      const ok = await AppUI.confirmDialog({ title: 'تسجيل الخروج', text: 'هل أنت متأكد؟', confirmText: 'خروج', danger: true });
      if (!ok) return;
      await api.signOut();
      location.href = './auth.html';
    });
  }

  // ─── التشغيل الأولي ───
  async function init() {
    bindEvents();
    const profile = await api.requireAuth(); // يتحقق من أي مستخدم مسجل
    if (!profile) return;
    state.profile = profile;

    const adminName = document.getElementById('sideAdminName');
    if (adminName) adminName.textContent = profile.full_name || 'المدير';
    
    await loadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

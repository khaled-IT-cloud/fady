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
    studentQuery: ''
  };

  const classById = id => state.classes.find(c => c.id === id);
  const taskById = id => state.tasks.find(t => t.id === id);
  const studentById = id => state.students.find(s => s.id === id);

  const inPeriod = dateStr => {
    if (state.period === 'all') return true;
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
        api.getClasses(),                     // كل الشعب (بفضل RLS للمدير)
        api.getTasks(),                       // كل المهام
        api.getSubmissionsForTeacher(),       // كل التسليمات
        api.getStudentsInMyClasses(),         // كل الطلاب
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

    // الطلاب الذين سلّموا على الأقل تسليماً واحداً
    const submitters = new Set(subs.map(s => s.student_id));
    const delivered = submitters.size;
    const notDelivered = Math.max(0, totalStudents - delivered);

    // التقييمات
    const graded = subs.filter(s => ['d', 'm', 'p', 'u'].includes(String(s.status || '').toLowerCase()));
    const counts = { d: 0, m: 0, p: 0, u: 0 };
    graded.forEach(s => { counts[String(s.status).toLowerCase()]++; });
    const pass = counts.d + counts.m + counts.p;
    const passRate = graded.length ? Math.round((pass / graded.length) * 100) : 0;

    // المهام غير المراجعة
    const pending = subs.filter(s => (s.status || 'pending') === 'pending').length;

    // متوسط سرعة المراجعة (ساعة)
    let avgReviewHours = 0;
    const reviewed = subs.filter(s => s.reviewed_at && s.submitted_at);
    if (reviewed.length) {
      const total = reviewed.reduce((acc, s) =>
        acc + (new Date(s.reviewed_at) - new Date(s.submitted_at)) / 3600000, 0);
      avgReviewHours = Math.round(total / reviewed.length);
    }

    // نسبة التسليم الإجمالية
    const totalExpected = state.tasks.reduce((acc, t) => {
      const cls = classById(t.class_id);
      const n = cls ? state.students.filter(s => s.class_id === cls.id).length : state.students.length;
      return acc + n;
    }, 0);
    const deliveryRate = totalExpected ? Math.round((subs.length / totalExpected) * 100) : 0;

    return {
      totalStudents, delivered, notDelivered, deliveryRate,
      pass, fail: counts.u, passRate, pending, avgReviewHours,
      counts, totalSubs: subs.length
    };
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

  // ─── مخطط الدائرة: تسليم vs عدم تسليم ───
  function renderDeliveryChart() {
    const k = computeKPIs();
    const ctx = document.getElementById('chartDelivery');
    if (!ctx) return;
    state.charts.delivery?.destroy();
    state.charts.delivery = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['سلّموا', 'لم يسلّموا'],
        datasets: [{
          data: [k.delivered, k.notDelivered],
          backgroundColor: ['#14b8a6', '#f59e0b'],
          borderWidth: 0
        }]
      },
      options: {
        cutout: '68%',
        plugins: { legend: { position: 'bottom', labels: { font: { family: 'Cairo' } } } }
      }
    });
  }

  // ─── مخطط الأعمدة: التقييمات ───
  function renderGradesChart() {
    const k = computeKPIs();
    const ctx = document.getElementById('chartGrades');
    if (!ctx) return;
    state.charts.grades?.destroy();
    state.charts.grades = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['D امتياز', 'M تفوق', 'P نجاح', 'U رسوب'],
        datasets: [{
          data: [k.counts.d, k.counts.m, k.counts.p, k.counts.u],
          backgroundColor: ['#14b8a6', '#0ea5e9', '#e5be67', '#ef4444'],
          borderRadius: 8
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }

  // ─── مخطط أشرطة: نسبة التسليم لكل شعبة ───
  function renderClassesChart() {
    const ctx = document.getElementById('chartClasses');
    if (!ctx) return;
    const labels = [], values = [];
    state.classes.forEach(c => {
      const students = state.students.filter(s => s.class_id === c.id);
      const clsSubs = state.submissions.filter(s => s.class_id === c.id && inPeriod(s.submitted_at));
      const submitters = new Set(clsSubs.map(s => s.student_id)).size;
      const rate = students.length ? Math.round((submitters / students.length) * 100) : 0;
      labels.push(c.name);
      values.push(rate);
    });
    state.charts.classes?.destroy();
    state.charts.classes = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'نسبة التسليم %',
          data: values,
          backgroundColor: '#14b8a6',
          borderRadius: 8
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, max: 100 } }
      }
    });
  }

  // ─── بطاقات الجودة ───
  function renderQualityCards() {
    const el = document.getElementById('qualityCards');
    if (!el) return;
    const k = computeKPIs();

    const overdueTasks = state.tasks.filter(t =>
      !t.closed && t.deadline && new Date(t.deadline) < new Date()
    ).length;

    const noReviewSubs = state.submissions.filter(s =>
      (s.status || 'pending') === 'pending' &&
      (Date.now() - new Date(s.submitted_at).getTime()) > 48 * 3600000
    ).length;

    const items = [
      { title: 'مهام متأخرة بدون إغلاق', value: overdueTasks, severity: overdueTasks > 0 ? 'warn' : 'ok', desc: 'مهام انتهى موعدها ولم تُغلق' },
      { title: 'تسليمات بانتظار المراجعة +48س', value: noReviewSubs, severity: noReviewSubs > 0 ? 'danger' : 'ok', desc: 'تحتاج متابعة المعلم' },
      { title: 'نسبة النجاح العامة', value: k.passRate + '%', severity: k.passRate >= 70 ? 'ok' : k.passRate >= 50 ? 'warn' : 'danger', desc: 'D+M+P / الإجمالي' },
      { title: 'نسبة التسليم العامة', value: k.deliveryRate + '%', severity: k.deliveryRate >= 75 ? 'ok' : k.deliveryRate >= 50 ? 'warn' : 'danger', desc: 'سلّموا / المتوقع' }
    ];

    el.innerHTML = items.map(it => `
      <article class="card quality-card severity-${it.severity}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:800;color:var(--ink);">${it.title}</div>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${it.desc}</div>
          </div>
          <div style="font-size:26px;font-weight:900;color:${
            it.severity === 'ok' ? 'var(--brand)' :
            it.severity === 'warn' ? '#f59e0b' : '#ef4444'
          };">${it.value}</div>
        </div>
      </article>
    `).join('');
  }

  // ─── جدول المعلمين ───
  function renderTeachersTable() {
    const el = document.getElementById('teachersTable');
    if (!el) return;
    if (!state.teachers.length) {
      el.innerHTML = `<div class="empty-state"><h3 class="empty-title">لا يوجد معلمون مسجلون</h3><p class="empty-desc">أضف معلمين من إعدادات المركز.</p></div>`;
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
            <span class="pill pill-${rate >= 80 ? 'accepted' : rate >= 50 ? 'pending' : 'closed'}">${rate}% مراجعة</span>
          </div>
          <div class="prog-block">
            <div class="prog-meta"><span>نسبة المراجعة</span><span>${reviewed}/${tSubs.length}</span></div>
            <div class="prog-track"><div class="prog-fill" style="width:${rate}%"></div></div>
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
            <span class="pill pill-${rate >= 70 ? 'accepted' : rate >= 50 ? 'pending' : 'closed'}">${rate}% نجاح</span>
          </div>
          <div class="prog-track"><div class="prog-fill" style="width:${rate}%"></div></div>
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
      { title: 'الطلاب الذين لم يسلّموا', value: k.notDelivered, severity: k.notDelivered > 0 ? 'warn' : 'ok' },
      { title: 'مهام متأخرة لم تُغلق', value: state.tasks.filter(t => !t.closed && t.deadline && new Date(t.deadline) < new Date()).length, severity: 'warn' }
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

  function renderAll() {
    renderKPIs();
    renderDeliveryChart();
    renderGradesChart();
    renderClassesChart();
    renderQualityCards();
    renderTeachersTable();
    renderStudentsTable();
    renderQualityReport();
  }

  // ─── التنقل والفلترة ───
  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    const titles = { dashboard: 'لوحة المؤشرات', teachers: 'المعلمون', students: 'الطلاب', quality: 'ضبط الجودة' };
    const el = document.getElementById('desktopSectionTitle');
    if (el) el.textContent = titles[tab] || '';
  }

  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach(btn =>
      btn.addEventListener('click', () => setTab(btn.dataset.tab))
    );
    document.getElementById('refreshBtn')?.addEventListener('click', () => loadAll(true));
    document.getElementById('periodFilter')?.addEventListener('change', e => {
      state.period = e.target.value;
      renderAll();
    });
    document.getElementById('studentSearch')?.addEventListener('input', e => {
      state.studentQuery = e.target.value;
      renderStudentsTable();
    });
    document.getElementById('exportQualityBtn')?.addEventListener('click', () => {
      const k = computeKPIs();
      AppUI.exportCSV(
        `تقرير-جودة-${new Date().toISOString().slice(0, 10)}.csv`,
        ['المؤشر', 'القيمة'],
        [
          ['إجمالي الطلاب', k.totalStudents],
          ['نسبة التسليم', k.deliveryRate + '%'],
          ['نسبة النجاح', k.passRate + '%'],
          ['لم يسلّموا', k.notDelivered],
          ['بانتظار المراجعة', k.pending],
          ['متوسط وقت المراجعة (ساعة)', k.avgReviewHours]
        ]
      );
    });
    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
      if (!confirm('تسجيل الخروج؟')) return;
      await api.signOut();
      location.href = './auth.html';
    });
  }

  async function init() {
    bindEvents();
    const profile = await api.requireAuth('admin'); // سنحتاج تعديل requireAuth ليقبل admin/quality_officer
    if (!profile) return;
    state.profile = profile;

    document.getElementById('welcomeAdmin').textContent = `أهلاً ${profile.full_name || 'مدير المركز'}`;
    document.getElementById('sideAdminName').textContent = profile.full_name || 'المدير';
    document.getElementById('sideAdminRole').textContent =
      profile.role === 'quality_officer' ? 'ضابط الجودة' : 'مدير المركز';
    document.getElementById('sideAvatar').textContent = (profile.full_name || 'م').charAt(0);

    await loadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

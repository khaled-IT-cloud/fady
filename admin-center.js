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

  // ─── تحميل البيانات (الحل الجذري) ───
  async function loadAll(spin = false) {
    const btn = document.getElementById('refreshBtn');
    if (spin && btn) btn.classList.add('spinning');
    try {
      // محاولة الوصول لعميل Supabase مباشرة لتجاوز قيود دوال المعلم
      const sb = window.supabase || (window.api && window.api.supabase) || (typeof supabase !== 'undefined' ? supabase : null);
      
      if (sb) {
        // جلب كل البيانات مباشرة من الجداول
        const [resClasses, resTasks, resSubs, resStudents, resTeachers] = await Promise.all([
          sb.from('classes').select('*'),
          sb.from('tasks').select('*'),
          sb.from('submissions').select('*'),
          sb.from('profiles').select('*').eq('role', 'student'),
          sb.from('profiles').select('*').eq('role', 'teacher')
        ]);

        state.classes = resClasses.data || [];
        state.tasks = resTasks.data || [];
        state.submissions = resSubs.data || [];
        state.students = resStudents.data || [];
        state.teachers = resTeachers.data || [];

      } else {
        // خطة بديلة في حال لم يتم العثور على العميل
        const [classes, tasks, submissions, students, teachers] = await Promise.all([
          api.getClasses(),
          api.getTasks(),
          api.getAllSubmissions ? api.getAllSubmissions() : api.getSubmissionsForTeacher(),
          api.getStudentsInMyClasses(),
          api.getAllTeachers ? api.getAllTeachers() : Promise.resolve([])
        ]);
        state.classes = classes || [];
        state.tasks = tasks || [];
        state.submissions = submissions || [];
        state.students = students || [];
        state.teachers = teachers || [];
      }
      
      renderAll();
    } catch (err) {
      console.error('Data load error:', err);
      if (window.AppUI && AppUI.toast) {
        AppUI.toast('حدث خطأ أثناء جلب البيانات', 'error');
      }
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
    
    setTimeout(() => {
      const k = computeKPIs();

      const ctxD = document.getElementById('chartDelivery');
      if (ctxD) {
        if (state.charts.delivery) state.charts.delivery.destroy();
        state.charts.delivery = new Chart(ctxD, {
          type: 'doughnut',
          data: {
            labels: ['سلّموا', 'لم يسلّموا'],
            datasets: [{ data: [k.delivered || 0, k.notDelivered || 0], backgroundColor: ['#14b8a6', '#f59e0b'], borderWidth: 0 }]
          },
          options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom' } } }
        });
      }

      const ctxG = document.getElementById('chartGrades');
      if (ctxG) {
        if (state.charts.grades) state.charts.grades.destroy();
        state.charts.grades = new Chart(ctxG, {
          type: 'bar',
          data: {
            labels: ['D', 'M', 'P', 'U'],
            datasets: [{ data: [k.counts.d || 0, k.counts.m || 0, k.counts.p || 0, k.counts.u || 0], backgroundColor: ['#14b8a6', '#0ea5e9', '#e5be67', '#ef4444'], borderRadius: 8 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
        });
      }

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
        if (state.charts.classes) state.charts.classes.destroy();
        state.charts.classes = new Chart(ctxC, {
          type: 'bar',
          data: { labels: labels.length ? labels : ['لا توجد شعب'], datasets: [{ label: 'نسبة التسليم %', data: values.length ? values : [0], backgroundColor: '#14b8a6', borderRadius: 8 }] },
          options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, max: 100 } } }
        });
      }
    }, 100);
  }

  // ─── بطاقات الجودة ───
  function renderQualityCards() {
    const el = document.getElementById('qualityCards');
    if (!el) return;
    const k = computeKPIs();

    const overdueTasks = state.tasks.filter(t => !t.closed && t.deadline && new Date(t.deadline) < new Date()).length;
    const noReviewSubs = state.submissions.filter(s => (s.status || 'pending') === 'pending' && (Date.now() - new Date(s.submitted_at).getTime()) > 48 * 3600000).length;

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
          <div style="font-size:26px;font-weight:900;color:${it.severity === 'ok' ? 'var(--brand)' : it.severity === 'warn' ? '#f59e0b' : '#ef4444'};">${it.value}</div>
        </div>
      </article>
    `).join('');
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
    const lateSubs = state.submissions.filter(s => { const t = taskById(s.task_id); return t && t.deadline && new Date(s.submitted_at) > new Date(t.deadline); });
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

  // ─── تفاصيل الواجب (ضبط الجودة) ───
  function populateQualityPicker() {
    const clsSel = document.getElementById('qualityClassFilter');
    const taskSel = document.getElementById('qualityTaskSelect');
    if (!clsSel || !taskSel) return;

    // تعبئة الشعب
    clsSel.innerHTML = '<option value="all">كل الشعب</option>' +
      state.classes.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    
    // إعادة تعيين القيمة المحددة
    clsSel.value = state.qualityClassId;

    // تعبئة المهام بناءً على الشعبة المختارة
    const tasks = state.tasks
      .filter(t => state.qualityClassId === 'all' || t.class_id === state.qualityClassId)
      .sort((a, b) => new Date(b.deadline || b.created_at || 0) - new Date(a.deadline || a.created_at || 0));

    taskSel.innerHTML = '<option value="">— اختر الواجب —</option>' + tasks.map(t => {
      const cls = classById(t.class_id);
      const when = t.deadline ? new Date(t.deadline).toLocaleDateString('ar-JO') : 'بدون موعد';
      return `<option value="${t.id}">${t.title} — ${cls ? cls.name : 'كل الشعب'} — ${when}</option>`;
    }).join('');

    if (tasks.some(t => t.id === state.qualityTaskId)) {
      taskSel.value = state.qualityTaskId;
    } else {
      state.qualityTaskId = '';
      taskSel.value = '';
    }
  }

  function renderTaskQuality() {
    const detail = document.getElementById('taskQualityDetail');
    if (!detail) return;
    
    // تحديث القوائم المنسدلة
    populateQualityPicker();

    const task = state.qualityTaskId ? taskById(state.qualityTaskId) : null;

    if (!task) {
      detail.innerHTML = `<div class="qp-empty">اختر واجباً من القائمة أعلاه لعرض تفاصيله الدقيقة.</div>`;
      return;
    }

    // حساب إحصائيات الواجب المحدد
    const students = state.students.filter(s => !task.class_id || s.class_id === task.class_id);
    const subs = state.submissions.filter(s => s.task_id === task.id);
    
    // أحدث تسليم لكل طالب
    const latest = new Map();
    subs.forEach(s => {
      const prev = latest.get(s.student_id);
      if (!prev || new Date(s.submitted_at) > new Date(prev.submitted_at)) latest.set(s.student_id, s);
    });

    const submitted = latest.size;
    const total = students.length;
    const missing = Math.max(0, total - submitted);
    
    let gradedCount = 0;
    latest.forEach(s => { if (s.status && s.status !== 'pending') gradedCount++; });

    detail.innerHTML = `
      <article class="card qp-task-head">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;">
          <div>
            <h3 class="qp-task-title">${task.title}</h3>
            <div class="qp-task-sub">
              <span class="pill pill-brand">${classById(task.class_id)?.name || 'كل الشعب'}</span>
              <span class="pill pill-gold">${task.deadline ? new Date(task.deadline).toLocaleDateString('ar-JO') : 'بدون موعد'}</span>
            </div>
          </div>
          <div style="text-align:left;">
            <div style="font-size:28px;font-weight:900;color:var(--brand);">${total ? Math.round((submitted/total)*100) : 0}%</div>
            <div style="font-size:11.5px;color:var(--ink-muted);">نسبة التسليم</div>
          </div>
        </div>

        <div class="qp-stats">
          <div class="qp-stat is-ok"><b>${submitted}</b><span>سلّموا</span></div>
          <div class="qp-stat ${missing ? 'is-warn' : ''}"><b>${missing}</b><span>لم يسلّموا</span></div>
          <div class="qp-stat is-warn"><b>${submitted - gradedCount}</b><span>بانتظار التقييم</span></div>
        </div>
      </article>
      
      <div class="qp-empty" style="text-align:right; padding:16px;">
        <strong style="display:block; margin-bottom:8px;">تفاصيل الطلاب:</strong>
        ${students.map(stu => {
          const sub = latest.get(stu.id);
          return `
            <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border);">
              <span>${stu.full_name}</span>
              <span style="font-weight:bold; color:${sub ? (sub.status === 'pending' ? 'var(--warn)' : 'var(--brand)') : 'var(--danger)'}">
                ${sub ? (sub.status === 'pending' ? 'بانتظار التقييم' : 'تم التقييم (' + sub.status + ')') : 'لم يسلّم'}
              </span>
            </div>
          `;
        }).join('')}
      </div>
    `;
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
    if (tab === 'quality') renderTaskQuality();
  }

  function renderAll() {
    renderKPIs();
    renderCharts();
    renderQualityCards();
    renderTeachersTable();
    renderStudentsTable();
    renderQualityReport();
    renderTaskQuality();
  }

  // ─── ربط الأحداث ───
  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    document.getElementById('refreshBtn')?.addEventListener('click', () => loadAll(true));

    document.getElementById('periodFilter')?.addEventListener('change', e => {
      state.period = e.target.value;
      renderAll();
    });

    document.getElementById('studentSearch')?.addEventListener('input', e => {
      state.studentQuery = e.target.value;
      renderStudentsTable();
    });

    document.getElementById('qualityClassFilter')?.addEventListener('change', e => {
      state.qualityClassId = e.target.value;
      state.qualityTaskId = '';
      renderTaskQuality();
    });

    document.getElementById('qualityTaskSelect')?.addEventListener('change', e => {
      state.qualityTaskId = e.target.value;
      renderTaskQuality();
    });

    document.getElementById('qualityResetBtn')?.addEventListener('click', () => {
      state.qualityTaskId = '';
      state.qualityClassId = 'all';
      renderTaskQuality();
    });

    // تسجيل الخروج
    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
      try {
        if (window.api && typeof api.signOut === 'function') {
          await api.signOut();
        }
      } catch (err) {}
      
      try {
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('sb-') && key.endsWith('-auth-token')) localStorage.removeItem(key);
        });
      } catch (e) {}
      
      window.location.href = './auth.html';
    });
  }

  // ─── التشغيل الأولي ───
  async function init() {
    bindEvents();
    
    // التحقق من الصلاحيات
    const profile = await api.requireAuth(); 
    if (!profile) return;
    state.profile = profile;

    const adminName = document.getElementById('sideAdminName');
    if (adminName) adminName.textContent = profile.full_name || 'المدير';
    
    const todayDateSub = document.getElementById('todayDateSub');
    if (todayDateSub) {
        try {
            todayDateSub.textContent = new Date().toLocaleDateString('ar-JO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        } catch(e){}
    }
    
    await loadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

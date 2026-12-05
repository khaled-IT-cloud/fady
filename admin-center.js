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
<<<<<<< HEAD
    studentQuery: '',
    qualityClassId: 'all',
    qualityTaskId: '',
    qpFilter: 'all',
    qpQuery: ''
=======
    studentQuery: ''
>>>>>>> 68c4c636d445f3a56c5debc9869359e902f090df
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

<<<<<<< HEAD
  // ═══════════════════════════════════════════════════════════
  // ضبط الجودة — اختيار واجب محدد وعرض تفاصيله
  // ═══════════════════════════════════════════════════════════
  const teacherName = id => (state.teachers.find(t => t.id === id) || {}).full_name || 'معلم الشعبة';

  const studentsOfClass = classId =>
    classId ? state.students.filter(s => s.class_id === classId) : state.students;

  const isLateSub = (sub, task) =>
    !!(sub && task.deadline && new Date(sub.submitted_at) > new Date(task.deadline));

  const qpFileChip = f => {
    const ic = fileIcon(f.file_type, f.file_name);
    return `
      <button type="button" class="file-chip" data-qp-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
        <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
        <span class="file-name">${esc(f.file_name)}</span>
        <span class="file-size">${esc(humanSize(f.file_size))}</span>
      </button>`;
  };

  // تعبئة قائمتي الشعبة والواجب
  function populateQualityPicker() {
    const clsSel = document.getElementById('qualityClassFilter');
    const taskSel = document.getElementById('qualityTaskSelect');
    if (!clsSel || !taskSel) return;

    const validClass = state.qualityClassId === 'all' ||
      state.classes.some(c => c.id === state.qualityClassId);
    if (!validClass) state.qualityClassId = 'all';

    clsSel.innerHTML = '<option value="all">كل الشعب</option>' +
      state.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    clsSel.value = state.qualityClassId;

    const tasks = state.tasks
      .filter(t => state.qualityClassId === 'all' || t.class_id === state.qualityClassId)
      .sort((a, b) => new Date(b.deadline || b.created_at || 0) - new Date(a.deadline || a.created_at || 0));

    taskSel.innerHTML = '<option value="">— اختر الواجب —</option>' + tasks.map(t => {
      const cls = classById(t.class_id);
      const when = t.deadline ? fmt(t.deadline) : 'بدون موعد';
      return `<option value="${esc(t.id)}">${esc(t.title)} — ${esc(cls ? cls.name : 'كل الشعب')} — ${esc(when)}</option>`;
    }).join('');

    if (tasks.some(t => t.id === state.qualityTaskId)) {
      taskSel.value = state.qualityTaskId;
    } else {
      state.qualityTaskId = '';
      taskSel.value = '';
    }
  }

  // إحصاءات واجب واحد (أحدث تسليم لكل طالب)
  function taskStats(task) {
    const students = studentsOfClass(task.class_id);
    const subs = state.submissions.filter(s => s.task_id === task.id);

    const latest = new Map();
    subs.forEach(s => {
      const prev = latest.get(s.student_id);
      if (!prev || new Date(s.submitted_at) > new Date(prev.submitted_at)) latest.set(s.student_id, s);
    });

    const listed = Array.from(latest.values());
    const late = listed.filter(s => isLateSub(s, task)).length;
    const pending = listed.filter(s => String(s.status || 'pending').toLowerCase() === 'pending').length;
    const graded = listed.filter(s => ['d', 'm', 'p', 'u'].includes(String(s.status || '').toLowerCase()));

    const counts = { d: 0, m: 0, p: 0, u: 0 };
    graded.forEach(s => { counts[String(s.status).toLowerCase()]++; });

    const submitted = latest.size;
    const total = students.length;
    const missing = Math.max(0, total - submitted);
    const rate = total ? Math.round((submitted / total) * 100) : 0;

    return { students, latest, listed, submitted, total, missing, late, pending, counts, rate, subs };
  }

  const qpStatusPill = (sub, task) => {
    const st = String((sub && sub.status) || 'pending').toLowerCase();
    if (isLateSub(sub, task) && st === 'pending') return '<span class="pill pill-pending">متأخر · بانتظار التقييم</span>';
    return `<span class="pill pill-${stClass(st)}">${esc(stLabel(st))}</span>`;
  };

  // عرض تفاصيل الواجب المختار
  function renderTaskQuality() {
    const detail = document.getElementById('taskQualityDetail');
    const general = document.getElementById('qualityGeneral');
    if (!detail) return;

    const task = state.qualityTaskId ? taskById(state.qualityTaskId) : null;
    if (general) general.hidden = !!task;

    if (!task) {
      detail.innerHTML = `
        <div class="qp-empty">
          <strong style="display:block;color:var(--ink);font-size:13.5px;margin-bottom:4px;">اختر واجباً لعرض تفاصيله</strong>
          بعد الاختيار بتشوف: نسبة التسليم لهذا الواجب، مين سلّم ومين تأخّر ومين ما سلّم،
          ملفات كل طالب، تقييم المعلم وملاحظته — كله خاص بهذا الواجب فقط.
        </div>`;
      return;
    }

    const s = taskStats(task);
    const cls = classById(task.class_id);
    const files = task.task_files || [];
    const closed = !!task.closed;
    const expired = !closed && task.deadline && new Date(task.deadline) < new Date();
    const stateLabel = closed ? 'مغلق' : expired ? 'انتهى الموعد' : 'مفتوح';
    const statePill = closed ? 'closed' : expired ? 'pending' : 'accepted';
    const rateColor = s.rate >= 75 ? 'var(--brand)' : s.rate >= 50 ? 'var(--warn)' : 'var(--danger)';

    // ترتيب الطلاب: لم يسلّم ← بانتظار التقييم ← متأخر ← مقيَّم
    const priority = stu => {
      const sub = s.latest.get(stu.id);
      if (!sub) return 0;
      const st = String(sub.status || 'pending').toLowerCase();
      if (st === 'pending') return 1;
      if (isLateSub(sub, task)) return 2;
      return 3;
    };
    const studentsSorted = [...s.students].sort((a, b) => {
      const d = priority(a) - priority(b);
      return d !== 0 ? d : String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar');
    });

    const gradedCount = s.counts.d + s.counts.m + s.counts.p + s.counts.u;
    const q = state.qpQuery.trim().toLowerCase();
    const passesFilter = stu => {
      const sub = s.latest.get(stu.id) || null;
      const st = sub ? String(sub.status || 'pending').toLowerCase() : 'missing';
      let ok = true;
      switch (state.qpFilter) {
        case 'missing': ok = !sub; break;
        case 'late': ok = isLateSub(sub, task); break;
        case 'pending': ok = !!sub && st === 'pending'; break;
        case 'graded': ok = !!sub && ['d', 'm', 'p', 'u'].includes(st); break;
        default: ok = true;
      }
      if (ok && q) ok = String(stu.full_name || '').toLowerCase().includes(q);
      return ok;
    };
    const studentsShown = studentsSorted.filter(passesFilter);

    const chip = (key, label, count) => `
      <button type="button" class="qp-chip ${state.qpFilter === key ? 'is-active' : ''}" data-qp-filter="${key}">
        ${label} <b>${count}</b>
      </button>`;

    const rowsHtml = studentsShown.map(stu => {
      const sub = s.latest.get(stu.id) || null;
      const late = isLateSub(sub, task);
      const st = sub ? String(sub.status || 'pending').toLowerCase() : 'missing';
      const rowCls = !sub ? 'is-missing' : late ? 'is-late' : st !== 'pending' ? 'is-done' : '';
      const fileCount = sub ? (sub.submission_files || []).length : 0;
      const meta = sub
        ? `سلّم ${fmt(sub.submitted_at)} · ${fileCount ? fileCount + ' ملف مرفق' : 'بدون مرفقات'}${late ? ' · متأخر' : ''}`
        : 'لم يسلّم هذا الواجب';

      return `
        <div class="qp-row ${rowCls}">
          <div class="qp-row-main">
            <div class="avatar avatar-sm" style="background:${col(stu.full_name)};">${esc((stu.full_name || 'ط').charAt(0))}</div>
            <div>
              <div class="qp-name">${esc(stu.full_name || 'طالب')}</div>
              <div class="qp-meta">${esc(meta)}</div>
            </div>
          </div>
          ${sub ? qpStatusPill(sub, task) : '<span class="pill pill-closed">لم يسلّم</span>'}
          ${sub ? `<div class="qp-row-actions"><button type="button" class="btn btn-surface btn-sm" data-qp-open="${esc(sub.id)}">تفاصيل</button></div>` : ''}
        </div>`;
    }).join('');

    detail.innerHTML = `
      <article class="card qp-task-head">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;">
          <div style="min-width:0;">
            <h3 class="qp-task-title">${esc(task.title)}</h3>
            <div class="qp-task-sub">
              <span class="pill pill-brand">${esc(cls ? cls.name : 'كل الشعب')}</span>
              <span class="pill pill-gold">${esc(teacherName(task.teacher_id))}</span>
              <span class="pill pill-${statePill}">${esc(stateLabel)}</span>
              <span>${task.deadline
                ? `آخر موعد: ${esc(fmt(task.deadline))}${!closed && !expired ? ' · ' + esc(left(task.deadline)) : ''}`
                : 'بدون موعد نهائي'}</span>
            </div>
          </div>
          <div style="text-align:left;flex-shrink:0;">
            <div style="font-size:28px;font-weight:900;line-height:1.1;color:${rateColor};">${s.rate}%</div>
            <div style="font-size:11.5px;color:var(--ink-muted);font-weight:700;">نسبة التسليم</div>
          </div>
        </div>

        ${task.description ? `<p class="qp-desc">${esc(task.description)}</p>` : ''}
        ${files.length ? `
          <div class="task-files-box" style="margin-top:12px;">
            <div class="task-files-label">مرفقات المعلم (${files.length})</div>
            <div class="files-list">${files.map(qpFileChip).join('')}</div>
          </div>` : ''}

        <div class="qp-stats">
          <div class="qp-stat is-ok"><b>${s.submitted}</b><span>سلّموا</span></div>
          <div class="qp-stat ${s.missing ? 'is-warn' : ''}"><b>${s.missing}</b><span>لم يسلّموا</span></div>
          <div class="qp-stat ${s.late ? 'is-danger' : ''}"><b>${s.late}</b><span>سلّموا متأخر</span></div>
          <div class="qp-stat ${s.pending ? 'is-warn' : ''}"><b>${s.pending}</b><span>بانتظار التقييم</span></div>
        </div>

        <div class="prog-block" style="margin-top:14px;">
          <div class="prog-meta"><span>تقدّم التسليم</span><span>${s.submitted} / ${s.total} طالب</span></div>
          <div class="prog-track"><div class="prog-fill" style="width:${s.rate}%"></div></div>
        </div>

        ${(s.counts.d + s.counts.m + s.counts.p + s.counts.u) ? `
          <div class="qp-task-sub" style="margin-top:12px;">
            <span style="font-weight:800;color:var(--ink);">التقييمات:</span>
            <span class="pill pill-d">D ${s.counts.d}</span>
            <span class="pill pill-m">M ${s.counts.m}</span>
            <span class="pill pill-p">P ${s.counts.p}</span>
            <span class="pill pill-u">U ${s.counts.u}</span>
          </div>` : ''}
      </article>

      <div class="qp-rows-head">
        <div class="qp-rows-title">طلاب الشعبة (${s.total})</div>
        <div class="qp-legend">
          <span>لم يسلّم: ${s.missing}</span>
          <span>متأخر: ${s.late}</span>
          <span>قيد المراجعة: ${s.pending}</span>
        </div>
      </div>

      <div class="qp-filters">
        <div class="qp-chips">
          ${chip('all', 'الكل', s.total)}
          ${chip('missing', 'لم يسلّم', s.missing)}
          ${chip('late', 'متأخر', s.late)}
          ${chip('pending', 'قيد المراجعة', s.pending)}
          ${chip('graded', 'مقيَّم', gradedCount)}
        </div>
        <input type="search" id="qpSearch" class="input qp-search" placeholder="ابحث باسم طالب..." value="${esc(state.qpQuery)}">
      </div>

      ${s.total
        ? (studentsShown.length
            ? `<div class="qp-rows">${rowsHtml}</div>`
            : `<div class="qp-empty">لا يوجد طالب مطابق لهذا الفلتر في هذا الواجب.</div>`)
        : `<div class="qp-empty">لا يوجد طلاب مسجّلون في هذه الشعبة بعد.</div>`}
    `;
  }

  // نافذة تفاصيل تسليم طالب
  function openQualitySubmissionSheet(subId) {
    const sub = state.submissions.find(x => x.id === subId);
    if (!sub) return;
    const task = taskById(sub.task_id) || {};
    const cls = classById(sub.class_id || task.class_id);
    const stu = studentById(sub.student_id);
    const files = sub.submission_files || [];
    const feedback = sub.submission_feedback_files || [];
    const late = isLateSub(sub, task);

    const line = (label, value) =>
      `<div class="qp-sheet-row"><span>${label}</span><span>${value}</span></div>`;

    AppUI.openSheet({
      id: 'qp-sub-sheet',
      title: 'تفاصيل التسليم',
      bodyHtml: `
        <div class="stack">
          <div class="card" style="background:var(--surface-2);">
            ${line('الطالب', esc(stu?.full_name || 'طالب'))}
            ${line('الواجب', esc(task.title || '—'))}
            ${line('الشعبة', esc(cls?.name || '—'))}
            ${line('الحالة', qpStatusPill(sub, task))}
            ${line('وقت التسليم', esc(fmt(sub.submitted_at) || '—'))}
            ${late ? line('التوقيت', '<span style="color:var(--danger);font-weight:800;">متأخر عن الموعد</span>') : ''}
            ${sub.reviewed_at ? line('وقت المراجعة', esc(fmt(sub.reviewed_at))) : ''}
          </div>

          ${sub.note ? `
            <div class="card">
              <div class="feedback-label">ملاحظة الطالب</div>
              <div style="font-size:13px;line-height:1.8;">${esc(sub.note)}</div>
            </div>` : ''}

          <div class="card">
            <div class="feedback-label">ملفات التسليم (${files.length})</div>
            ${files.length
              ? `<div class="files-list">${files.map(qpFileChip).join('')}</div>`
              : '<span class="field-hint">لا توجد ملفات مرفقة</span>'}
          </div>

          ${sub.teacher_note ? `
            <div class="card">
              <div class="feedback-label">ملاحظة المعلم</div>
              <div style="font-size:13px;line-height:1.8;">${esc(sub.teacher_note)}</div>
            </div>` : ''}

          ${feedback.length ? `
            <div class="card">
              <div class="feedback-label">ملفات أُرسلت للطالب مع التقييم (${feedback.length})</div>
              <div class="files-list">${feedback.map(qpFileChip).join('')}</div>
            </div>` : ''}
        </div>
      `,
      footHtml: '<button type="button" class="btn btn-surface btn-block" data-close-sheet>إغلاق</button>',
      onOpen: sheet => {
        sheet.querySelector('[data-close-sheet]')?.addEventListener('click', () => AppUI.closeSheet('qp-sub-sheet'));
      }
    });
  }

  // تصدير CSV: كشف الواجب المختار أو المؤشرات العامة
  function exportQualityCSV() {
    const task = state.qualityTaskId ? taskById(state.qualityTaskId) : null;

    if (!task) {
      const k = computeKPIs();
      AppUI.exportCSV(
        `تقرير-جودة-عام-${new Date().toISOString().slice(0, 10)}.csv`,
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
      return;
    }

    const s = taskStats(task);
    const cls = classById(task.class_id);
    const rows = s.students
      .slice()
      .sort((a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'ar'))
      .map(stu => {
        const sub = s.latest.get(stu.id) || null;
        return [
          stu.full_name || '',
          cls ? cls.name : '',
          sub ? stLabel(sub.status) : 'لم يسلّم',
          sub ? fmt(sub.submitted_at) : '—',
          sub ? (isLateSub(sub, task) ? 'نعم' : 'لا') : '—',
          sub ? (sub.submission_files || []).length : 0,
          sub?.teacher_note || ''
        ];
      });

    const safeTitle = String(task.title || 'واجب').replace(/[\\/:*?"<>|]/g, '-').slice(0, 40);
    AppUI.exportCSV(
      `تقرير-واجب-${safeTitle}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['الطالب', 'الشعبة', 'الحالة', 'وقت التسليم', 'متأخر', 'عدد الملفات', 'ملاحظة المعلم'],
      rows
    );
  }

=======
>>>>>>> 68c4c636d445f3a56c5debc9869359e902f090df
  function renderAll() {
    renderKPIs();
    renderDeliveryChart();
    renderGradesChart();
    renderClassesChart();
    renderQualityCards();
    renderTeachersTable();
    renderStudentsTable();
<<<<<<< HEAD
    populateQualityPicker();
    renderQualityReport();
    renderTaskQuality();
=======
    renderQualityReport();
>>>>>>> 68c4c636d445f3a56c5debc9869359e902f090df
  }

  // ─── التنقل والفلترة ───
  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    const titles = { dashboard: 'لوحة المؤشرات', teachers: 'المعلمون', students: 'الطلاب', quality: 'ضبط الجودة' };
    const el = document.getElementById('desktopSectionTitle');
    if (el) el.textContent = titles[tab] || '';
<<<<<<< HEAD
    if (tab === 'quality') {
      populateQualityPicker();
      renderQualityReport();
      renderTaskQuality();
    }
=======
>>>>>>> 68c4c636d445f3a56c5debc9869359e902f090df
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
<<<<<<< HEAD
    document.getElementById('exportQualityBtn')?.addEventListener('click', exportQualityCSV);
    document.getElementById('qualityClassFilter')?.addEventListener('change', e => {
      state.qualityClassId = e.target.value;
      state.qualityTaskId = '';
      populateQualityPicker();
      renderTaskQuality();
    });
    document.getElementById('qualityTaskSelect')?.addEventListener('change', e => {
      state.qualityTaskId = e.target.value;
      state.qpFilter = 'all';
      state.qpQuery = '';
      renderTaskQuality();
    });
    document.getElementById('qualityResetBtn')?.addEventListener('click', () => {
      state.qualityTaskId = '';
      state.qpFilter = 'all';
      state.qpQuery = '';
      const sel = document.getElementById('qualityTaskSelect');
      if (sel) sel.value = '';
      renderTaskQuality();
    });
    document.addEventListener('click', e => {
      const fBtn = e.target.closest('[data-qp-filter]');
      if (!fBtn) return;
      state.qpFilter = fBtn.getAttribute('data-qp-filter');
      renderTaskQuality();
    });
    document.addEventListener('input', e => {
      if (e.target.id !== 'qpSearch') return;
      state.qpQuery = e.target.value;
      renderTaskQuality();
      const input = document.getElementById('qpSearch');
      if (input) {
        input.focus();
        const len = input.value.length;
        try { input.setSelectionRange(len, len); } catch {}
      }
    });
    document.addEventListener('click', async e => {
      const openBtn = e.target.closest('[data-qp-open]');
      if (openBtn) {
        openQualitySubmissionSheet(openBtn.getAttribute('data-qp-open'));
        return;
      }
      const fileBtn = e.target.closest('[data-qp-file]');
      if (!fileBtn) return;
      e.preventDefault();
      try {
        const url = await api.getFileUrl(fileBtn.getAttribute('data-qp-file'));
        const name = fileBtn.getAttribute('data-file-name') || 'ملف';
        if (isImageFile(fileBtn.getAttribute('data-file-type'), name)) AppUI.openLightbox(url, name);
        else window.open(url, '_blank', 'noopener');
      } catch {
        AppUI.toast('تعذر فتح الملف — جرّب لاحقاً', 'error');
      }
=======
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
>>>>>>> 68c4c636d445f3a56c5debc9869359e902f090df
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

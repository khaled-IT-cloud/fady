// ═══════════════════════════════════════════════════════════
// admin.js — لوحة تحكم المعلم (تطبيق متكامل)
// ═══════════════════════════════════════════════════════════
(function () {
  const TAB_TITLES = {
    overview: 'الرئيسية',
    tasks: 'إدارة المهام',
    submissions: 'تسليمات الطلاب',
    classes: 'الشعب والطلاب',
    chat: 'المحادثات الخاصة'
  };

  const state = {
    profile: null,
    classes: [],
    tasks: [],
    submissions: [],
    students: [],
    activeTab: 'overview',
    taskFilter: 'all',
    taskSearch: '',
    taskClassId: 'all',
    subStatus: 'all',
    subSearch: '',
    subClassId: 'all',
    subTaskId: 'all',
    chatPeerId: null,
    chatMessages: [],
    chatFiles: [],
    chatUnsub: null,
    rosterQuery: ''
  };

  const classById = id => state.classes.find(c => c.id === id);
  const taskById = id => state.tasks.find(t => t.id === id);
  const studentById = id => state.students.find(s => s.id === id);

  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    document.querySelectorAll('[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    const title = TAB_TITLES[tab] || 'لوحة المعلم';
    const dTitle = document.getElementById('desktopSectionTitle');
    if (dTitle) dTitle.textContent = title;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadAll(spin = false) {
    const refreshBtn = document.getElementById('refreshBtn');
    if (spin && refreshBtn) refreshBtn.classList.add('spinning');
    try {
      const [classes, tasks, submissions, students] = await Promise.all([
        api.getClasses(),
        api.getTasks(),
        api.getSubmissionsForTeacher(),
        api.getStudentsInMyClasses()
      ]);
      state.classes = classes || [];
      state.tasks = tasks || [];
      state.submissions = submissions || [];
      state.students = students || [];
      populateSelects();
      renderAll();
      AppUI.startCountdowns();
    } catch (err) {
      AppUI.toast(api.translateAuthError(err), 'error');
    } finally {
      if (refreshBtn) setTimeout(() => refreshBtn.classList.remove('spinning'), 350);
    }
  }

  function populateSelects() {
    const classOpts = '<option value="all">كل الشعب</option>' +
      state.classes.map(c => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.code)})</option>`).join('');
    ['taskClassFilter', 'subClassFilter'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = classOpts;
      if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
    });

    const subTaskSel = document.getElementById('subTaskFilter');
    if (subTaskSel) {
      const cur = subTaskSel.value;
      subTaskSel.innerHTML = '<option value="all">كل المهام</option>' +
        state.tasks.map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('');
      if ([...subTaskSel.options].some(o => o.value === cur)) subTaskSel.value = cur;
    }
  }

  function renderAll() {
    renderOverview();
    renderTasks();
    renderSubmissions();
    renderClasses();
    renderChatRoster();
  }

  function renderOverview() {
    const activeTasks = state.tasks.filter(t => isOpen(t)).length;
    const pendingSubs = state.submissions.filter(s => (s.status || 'pending') === 'pending');

    AppUI.animateNumber(document.getElementById('kpiClasses'), state.classes.length);
    AppUI.animateNumber(document.getElementById('kpiActiveTasks'), activeTasks);
    AppUI.animateNumber(document.getElementById('kpiPending'), pendingSubs.length);
    AppUI.animateNumber(document.getElementById('kpiStudents'), state.students.length);

    ['sidePendingBadge', 'dockPendingBadge'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.dataset.count = String(pendingSubs.length);
      el.textContent = pendingSubs.length > 0 ? String(pendingSubs.length) : '';
    });

    const listEl = document.getElementById('overviewPendingList');
    if (!listEl) return;
    if (!pendingSubs.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
          <h3 class="empty-title">كل التسليمات تمت مراجعتها!</h3>
          <p class="empty-desc">لا توجد تسليمات معلّقة حالياً — يعطيك العافية.</p>
        </div>
      `;
      return;
    }
    listEl.innerHTML = pendingSubs.slice(0, 5).map(renderSubmissionCardHtml).join('');
  }

  function renderTasks() {
    const listEl = document.getElementById('tasksList');
    if (!listEl) return;
    const q = state.taskSearch.trim().toLowerCase();
    const filtered = state.tasks.filter(t => {
      if (state.taskClassId !== 'all' && t.class_id !== state.taskClassId) return false;
      if (q && !String(t.title || '').toLowerCase().includes(q) && !String(t.description || '').toLowerCase().includes(q)) return false;
      if (state.taskFilter === 'open') return isOpen(t);
      if (state.taskFilter === 'soon') return isSoon(t);
      if (state.taskFilter === 'closed') return !isOpen(t);
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></div>
          <h3 class="empty-title">لا توجد مهام مطابقة</h3>
          <p class="empty-desc">اضغط على «+ مهمة جديدة» لنشر واجب لطلابك الآن.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="new-task">+ مهمة جديدة</button>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const cls = classById(t.class_id);
      const classStudents = t.class_id ? state.students.filter(s => s.class_id === t.class_id) : state.students;
      const taskSubs = state.submissions.filter(s => s.task_id === t.id);
      const uniqueSubmitters = new Set(taskSubs.map(s => s.student_id)).size;
      const total = Math.max(classStudents.length, uniqueSubmitters);
      const pct = total > 0 ? Math.min(100, Math.round((uniqueSubmitters / total) * 100)) : 0;
      const open = isOpen(t);
      const soon = isSoon(t);

      return `
        <article class="card card-interactive task-card">
          <div class="task-head">
            <h3 class="task-title">${esc(t.title)}</h3>
            <span class="pill ${soon ? 'pill-urgent' : open ? 'pill-accepted' : 'pill-closed'}">
              ${open ? `<span data-deadline="${esc(t.deadline)}">${esc(left(t.deadline))}</span>` : (t.closed ? 'مغلقة' : 'انتهى الموعد')}
            </span>
          </div>
          ${t.description ? `<p class="task-desc">${esc(t.description)}</p>` : ''}
          ${(t.task_files && t.task_files.length) ? `
            <div class="task-files-box">
              <div class="task-files-label">ملفات المهمة المرفقة (${t.task_files.length})</div>
              <div class="files-list">
                ${t.task_files.map(f => {
                  const ic = fileIcon(f.file_type, f.file_name);
                  return `
                    <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                      <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                      <span class="file-name">${esc(f.file_name)}</span>
                      <span class="file-size">${esc(humanSize(f.file_size))}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <div class="task-meta">
            <span class="pill pill-brand">${esc(cls ? cls.name : 'كل الشعب')}</span>
            <span class="pill pill-gold">آخر موعد: ${esc(fmt(t.deadline))}</span>
          </div>
          <div class="prog-block">
            <div class="prog-meta">
              <span>تقدّم التسليمات</span>
              <span>${uniqueSubmitters} / ${total} طالب (${pct}%)</span>
            </div>
            <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="task-foot">
            <button type="button" class="btn btn-soft btn-sm" data-view-task-subs="${esc(t.id)}">التسليمات (${taskSubs.length})</button>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-surface btn-sm" data-edit-task="${esc(t.id)}">تعديل</button>
              <button type="button" class="btn btn-surface btn-sm" data-toggle-task="${esc(t.id)}">${t.closed ? 'إعادة فتح' : 'إغلاق'}</button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-delete-task="${esc(t.id)}">حذف</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function getFilteredSubmissions() {
    const q = state.subSearch.trim().toLowerCase();
    return state.submissions.filter(s => {
      const st = s.status || 'pending';
      if (state.subStatus !== 'all' && st !== state.subStatus) return false;
      if (state.subClassId !== 'all' && s.class_id !== state.subClassId) return false;
      if (state.subTaskId !== 'all' && s.task_id !== state.subTaskId) return false;
      if (q) {
        const stu = studentById(s.student_id)?.full_name || '';
        const tsk = taskById(s.task_id)?.title || '';
        if (!stu.toLowerCase().includes(q) && !tsk.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }

  function renderSubmissionCardHtml(s) {
    const stu = studentById(s.student_id);
    const stuName = stu?.full_name || 'طالب';
    const tsk = taskById(s.task_id);
    const cls = classById(s.class_id || stu?.class_id);
    const files = s.submission_files || [];
    const st = s.status || 'pending';

    return `
      <article class="card card-interactive task-card">
        <div class="task-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div class="avatar avatar-sm" style="background:${col(stuName)};">${esc(stuName.charAt(0))}</div>
            <div style="min-width:0;">
              <div style="font-size:15px;font-weight:800;color:var(--ink);">${esc(stuName)}</div>
              <div style="font-size:12px;color:var(--ink-muted);">${esc(tsk?.title || 'مهمة محذوفة')} · ${esc(cls?.name || '')}</div>
            </div>
          </div>
          <span class="pill pill-${stClass(st)}">${esc(stLabel(st))}</span>
        </div>

        ${s.note ? `<p class="task-desc">«${esc(s.note)}»</p>` : ''}

        ${files.length ? `
          <div class="files-list">
            ${files.map(f => {
              const ic = fileIcon(f.file_type, f.file_name);
              return `
                <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                  <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                  <span class="file-name">${esc(f.file_name)}</span>
                  <span class="file-size">${esc(humanSize(f.file_size))}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : '<span class="field-hint">لا توجد ملفات مرفقة</span>'}

        ${s.teacher_note ? `
          <div class="feedback-box ${stClass(st)}">
            <div class="feedback-label">ملاحظة المعلم</div>
            <div>${esc(s.teacher_note)}</div>
          </div>
        ` : ''}
        ${(s.submission_feedback_files && s.submission_feedback_files.length) ? `
          <div class="task-files-box">
            <div class="task-files-label">ملفات مرسلة للطالب مع التقييم (${s.submission_feedback_files.length})</div>
            <div class="files-list">
              ${s.submission_feedback_files.map(f => {
                const ic = fileIcon(f.file_type, f.file_name);
                return `
                  <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                    <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                    <span class="file-name">${esc(f.file_name)}</span>
                    <span class="file-size">${esc(humanSize(f.file_size))}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="task-foot">
          <span style="font-size:12px;color:var(--ink-muted);">${esc(fmt(s.submitted_at))}</span>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-review-sub="${esc(s.id)}">مراجعة / تقييم</button>
            <button type="button" class="btn btn-surface btn-sm" data-chat-student="${esc(s.student_id)}">محادثة</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-sub="${esc(s.id)}">حذف</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderSubmissions() {
    const listEl = document.getElementById('submissionsList');
    if (!listEl) return;
    const rows = getFilteredSubmissions();
    if (!rows.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
          <h3 class="empty-title">لا توجد تسليمات بهذه الفلاتر</h3>
          <p class="empty-desc">غيّر التصفية أو انتظر تسليمات الطلاب الجديدة.</p>
        </div>
      `;
      return;
    }
    listEl.innerHTML = rows.map(renderSubmissionCardHtml).join('');
  }

  function renderClasses() {
    const listEl = document.getElementById('classesList');
    if (!listEl) return;
    if (!state.classes.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div>
          <h3 class="empty-title">لم تنشئ أي شعبة بعد</h3>
          <p class="empty-desc">أنشئ شعبتك الأولى وشارك كود الدخول مع طلابك عبر واتساب.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="new-class">+ إنشاء شعبة</button>
        </div>
      `;
      return;
    }

    listEl.innerHTML = state.classes.map(c => {
      const students = state.students.filter(s => s.class_id === c.id);
      const classTasks = state.tasks.filter(t => t.class_id === c.id);
      return `
        <article class="card task-card">
          <div class="task-head" style="align-items:center;">
            <div>
              <h3 class="task-title">${esc(c.name)}</h3>
              <div class="task-meta" style="margin-top:6px;">
                <span class="pill pill-brand">${students.length} طالب</span>
                <span class="pill pill-gold">${classTasks.length} مهمة</span>
              </div>
            </div>
            <div class="code-pill" title="كود انضمام الشعبة">${esc(c.code)}</div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" data-copy-code="${esc(c.code)}">نسخ الكود</button>
            <button type="button" class="btn btn-surface btn-sm" data-share-wa="${esc(c.id)}">مشاركة عبر واتساب</button>
            <button type="button" class="btn btn-surface btn-sm" data-edit-class="${esc(c.id)}">تعديل</button>
            <button type="button" class="btn btn-danger-soft btn-sm" data-delete-class="${esc(c.id)}">حذف</button>
          </div>

          ${students.length ? `
            <div style="padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
              <div style="font-size:12.5px;font-weight:800;color:var(--ink-muted);">الطلاب المسجّلون (${students.length})</div>
              <div class="cards-grid" style="gap:8px;">
                ${students.map(stu => {
                  const sSubs = state.submissions.filter(s => s.student_id === stu.id);
                  const accepted = sSubs.filter(s => ['p', 'm', 'd', 'accepted'].includes(String(s.status || '').toLowerCase())).length;
                  return `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;background:var(--surface-2);border:1px solid var(--border);">
                      <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                        <div class="avatar avatar-sm" style="background:${col(stu.full_name)};">${esc((stu.full_name || 'ط').charAt(0))}</div>
                        <div style="min-width:0;">
                          <div style="font-size:13.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(stu.full_name)}</div>
                          <div style="font-size:11.5px;color:var(--ink-muted);">${sSubs.length} تسليم · ${accepted} ناجح+</div>
                        </div>
                      </div>
                      <button type="button" class="btn btn-soft btn-sm" data-chat-student="${esc(stu.id)}">محادثة</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : '<p class="field-hint" style="margin:4px 0 0;">لا يوجد طلاب منضمون بعد — شارك كود الشعبة معهم.</p>'}
        </article>
      `;
    }).join('');
  }

  // ─── Spring Sheets: Create/Edit Task, Class, Review Submission ───
  function openTaskSheet(taskId = null) {
    const t = taskId ? taskById(taskId) : null;
    const defaultDeadline = new Date(Date.now() + 48 * 3600 * 1000);
    const toLocalInput = dt => {
      const d = new Date(dt);
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const classOpts = state.classes.map(c =>
      `<option value="${esc(c.id)}" ${t?.class_id === c.id ? 'selected' : ''}>${esc(c.name)} (${esc(c.code)})</option>`
    ).join('');

    const sheet = AppUI.openSheet({
      id: 'task-sheet',
      title: t ? 'تعديل المهمة' : 'نشر مهمة جديدة',
      bodyHtml: `
        <form id="taskSheetForm">
          <div class="field">
            <label for="fTaskTitle">عنوان المهمة</label>
            <input id="fTaskTitle" class="input" required placeholder="مثال: حل ورقة عمل الدرس الثالث" value="${esc(t?.title || '')}">
          </div>
          <div class="field">
            <label for="fTaskClass">الشعبة المستهدفة</label>
            <select id="fTaskClass" class="select">
              <option value="">كل الشعب</option>
              ${classOpts}
            </select>
          </div>
          <div class="field">
            <label for="fTaskDeadline">آخر موعد للتسليم</label>
            <input id="fTaskDeadline" class="input" type="datetime-local" dir="ltr" required value="${esc(toLocalInput(t?.deadline || defaultDeadline))}">
          </div>
          <div class="field">
            <label for="fTaskDesc">التعليمات والوصف</label>
            <textarea id="fTaskDesc" class="textarea" placeholder="اكتب تفاصيل الواجب والملفات المطلوبة...">${esc(t?.description || '')}</textarea>
          </div>
          ${(t?.task_files && t.task_files.length) ? `
            <div class="field" id="existingTaskFilesWrap">
              <label>الملفات المرفقة حالياً</label>
              <div class="files-list" id="existingTaskFilesList">
                ${t.task_files.map(f => {
                  const ic = fileIcon(f.file_type, f.file_name);
                  return `
                    <div class="file-chip" style="display:inline-flex;align-items:center;gap:6px;" data-existing-tf="${esc(f.id)}">
                      <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                      <span class="file-name">${esc(f.file_name)}</span>
                      <button type="button" class="icon-btn" style="width:24px;height:24px;" data-remove-tf="${esc(f.id)}" data-remove-tf-path="${esc(f.file_path)}" aria-label="حذف الملف">✕</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <div class="field" style="margin-bottom:0;">
            <label for="fTaskFiles">إرفاق ملفات مع المهمة (اختياري — PDF، صور، Word، PowerPoint، ZIP)</label>
            <input id="fTaskFiles" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.ppt,.pptx,.zip,.txt" style="display:none;">
            <button type="button" class="btn btn-surface btn-sm" id="pickTaskFilesBtn" style="width:100%;justify-content:center;border-style:dashed;">
              + اختر ملفات لإرفاقها للطلاب (حتى 30MB لكل ملف)
            </button>
            <div class="files-list" id="pickedTaskFilesList" style="margin-top:8px;"></div>
          </div>
        </form>
      `,
      footHtml: `
        <button type="button" class="btn btn-surface" data-cancel-task>إلغاء</button>
        <button type="button" class="btn btn-primary" id="saveTaskBtn">${t ? 'حفظ التعديلات' : 'نشر المهمة'}</button>
      `
    });

    let taskPickedFiles = [];
    const fileInput = sheet.querySelector('#fTaskFiles');
    const pickedList = sheet.querySelector('#pickedTaskFilesList');

    function renderPickedTaskFiles() {
      if (!pickedList) return;
      pickedList.innerHTML = taskPickedFiles.map((f, idx) => {
        const ic = fileIcon(f.type, f.name);
        return `
          <div class="file-chip" style="display:inline-flex;align-items:center;gap:6px;">
            <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
            <span class="file-name">${esc(f.name)}</span>
            <span class="file-size">${esc(humanSize(f.size))}</span>
            <button type="button" class="icon-btn" style="width:24px;height:24px;" data-rm-picked-tf="${idx}" aria-label="إزالة">✕</button>
          </div>
        `;
      }).join('');
    }

    sheet.querySelector('#pickTaskFilesBtn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', () => {
      for (const f of Array.from(fileInput.files || [])) {
        const vErr = validateFile(f);
        if (vErr) { AppUI.toast(vErr, 'error'); continue; }
        taskPickedFiles.push(f);
      }
      fileInput.value = '';
      renderPickedTaskFiles();
    });

    sheet.addEventListener('click', async ev => {
      const rmNew = ev.target.closest('[data-rm-picked-tf]');
      if (rmNew) {
        taskPickedFiles.splice(Number(rmNew.dataset.rmPickedTf), 1);
        renderPickedTaskFiles();
        return;
      }
      const rmOld = ev.target.closest('[data-remove-tf]');
      if (rmOld) {
        const fid = rmOld.dataset.removeTf;
        const fpath = rmOld.dataset.removeTfPath;
        rmOld.disabled = true;
        try {
          await api.deleteTaskFile(fid, fpath);
          rmOld.closest('[data-existing-tf]')?.remove();
          AppUI.toast('تم حذف الملف من المهمة', 'gold');
          await loadAll();
        } catch (err) {
          AppUI.toast(api.translateAuthError(err), 'error');
          rmOld.disabled = false;
        }
      }
    });

    sheet.querySelector('[data-cancel-task]')?.addEventListener('click', () => AppUI.closeSheet('task-sheet'));
    sheet.querySelector('#saveTaskBtn')?.addEventListener('click', async () => {
      const title = sheet.querySelector('#fTaskTitle').value.trim();
      const classId = sheet.querySelector('#fTaskClass').value || null;
      const dlVal = sheet.querySelector('#fTaskDeadline').value;
      const desc = sheet.querySelector('#fTaskDesc').value.trim();
      if (!title || !dlVal) {
        AppUI.toast('يرجى كتابة العنوان وتحديد موعد التسليم', 'error');
        return;
      }
      const btn = sheet.querySelector('#saveTaskBtn');
      btn.disabled = true;
      btn.textContent = taskPickedFiles.length ? 'جارٍ الحفظ ورفع الملفات...' : 'جارٍ الحفظ...';
      try {
        await api.saveTask({
          id: t?.id,
          title,
          desc,
          classId,
          deadline: new Date(dlVal).toISOString(),
          closed: t ? !!t.closed : false,
          files: taskPickedFiles
        });
        AppUI.closeSheet('task-sheet');
        AppUI.toast(t ? 'تم تحديث المهمة بنجاح' : 'تم نشر المهمة للطلاب!', 'success');
        await loadAll();
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
        btn.disabled = false;
        btn.textContent = t ? 'حفظ التعديلات' : 'نشر المهمة';
      }
    });
  }

  function openClassSheet(classId = null) {
    const c = classId ? classById(classId) : null;
    const initialCode = c?.code || api.generateClassCode();

    const sheet = AppUI.openSheet({
      id: 'class-sheet',
      title: c ? 'تعديل الشعبة' : 'إنشاء شعبة جديدة',
      bodyHtml: `
        <div class="field">
          <label for="fClassName">اسم الشعبة</label>
          <input id="fClassName" class="input" required placeholder="مثال: شعبة العاشر إدارة أعمال" value="${esc(c?.name || '')}">
        </div>
        <div class="field">
          <label for="fClassCode">كود الدخول للشعبة</label>
          <div style="display:flex;gap:8px;">
            <input id="fClassCode" class="input" dir="ltr" maxlength="10" style="text-transform:uppercase;letter-spacing:2px;font-weight:800;" value="${esc(initialCode)}">
            <button type="button" class="btn btn-soft" id="genCodeBtn">توليد كود</button>
          </div>
          <span class="field-hint">يستخدمه الطلاب للانضمام للشعبة عند إنشاء حساباتهم.</span>
        </div>
      `,
      footHtml: `
        <button type="button" class="btn btn-surface" data-cancel-class>إلغاء</button>
        <button type="button" class="btn btn-primary" id="saveClassBtn">${c ? 'حفظ الشعبة' : 'إنشاء الشعبة'}</button>
      `
    });

    const codeInput = sheet.querySelector('#fClassCode');
    codeInput?.addEventListener('input', () => {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });
    sheet.querySelector('#genCodeBtn')?.addEventListener('click', () => {
      codeInput.value = api.generateClassCode();
    });
    sheet.querySelector('[data-cancel-class]')?.addEventListener('click', () => AppUI.closeSheet('class-sheet'));
    sheet.querySelector('#saveClassBtn')?.addEventListener('click', async () => {
      const name = sheet.querySelector('#fClassName').value.trim();
      const code = codeInput.value.trim().toUpperCase();
      if (!name || code.length < 4) {
        AppUI.toast('أدخل اسم الشعبة وكود من 4 أحرف على الأقل', 'error');
        return;
      }
      const btn = sheet.querySelector('#saveClassBtn');
      btn.disabled = true;
      btn.textContent = 'جارٍ الحفظ...';
      try {
        const exists = await api.classCodeExists(code, c?.id);
        if (exists) {
          AppUI.toast('هذا الكود مستخدم في شعبة أخرى — جرّب توليد كود جديد', 'error');
          btn.disabled = false;
          btn.textContent = c ? 'حفظ الشعبة' : 'إنشاء الشعبة';
          return;
        }
        await api.saveClass({ id: c?.id, name, code });
        AppUI.closeSheet('class-sheet');
        AppUI.toast(c ? 'تم تحديث بيانات الشعبة' : `تم إنشاء الشعبة بكود ${code}`, 'gold');
        await loadAll();
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
        btn.disabled = false;
        btn.textContent = c ? 'حفظ الشعبة' : 'إنشاء الشعبة';
      }
    });
  }

  function openReviewSheet(subId) {
    const s = state.submissions.find(x => x.id === subId);
    if (!s) return;
    const stuName = studentById(s.student_id)?.full_name || 'طالب';
    const tskTitle = taskById(s.task_id)?.title || 'مهمة';
    const files = s.submission_files || [];

    const sheet = AppUI.openSheet({
      id: 'review-sheet',
      title: `مراجعة تسليم: ${stuName}`,
      bodyHtml: `
        <div class="stack">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong>${esc(tskTitle)}</strong>
            <span class="pill pill-${stClass(s.status)}">${esc(stLabel(s.status))}</span>
          </div>
          ${s.note ? `<div class="feedback-box"><div class="feedback-label">ملاحظة الطالب</div><div>${esc(s.note)}</div></div>` : ''}
          ${files.length ? `
            <div>
              <div style="font-size:12.5px;font-weight:800;color:var(--ink-muted);margin-bottom:8px;">الملفات المرفقة (${files.length})</div>
              <div class="files-list">
                ${files.map(f => {
                  const ic = fileIcon(f.file_type, f.file_name);
                  return `
                    <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                      <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                      <span class="file-name">${esc(f.file_name)}</span>
                      <span class="file-size">${esc(humanSize(f.file_size))}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <div class="field">
            <label for="fTeacherNote">ملاحظة المعلم للطالب (اختياري)</label>
            <textarea id="fTeacherNote" class="textarea" placeholder="مثال: عمل رائع ومرتّب! أو يرجى تعديل السؤال الثاني وإعادة الرفع...">${esc(s.teacher_note || '')}</textarea>
          </div>
          ${(s.submission_feedback_files && s.submission_feedback_files.length) ? `
            <div class="field">
              <label>ملفات التقييم المرسلة سابقاً للطالب</label>
              <div class="files-list" id="existingFbFilesList">
                ${s.submission_feedback_files.map(f => {
                  const ic = fileIcon(f.file_type, f.file_name);
                  return `
                    <div class="file-chip" style="display:inline-flex;align-items:center;gap:6px;" data-existing-fb="${esc(f.id)}">
                      <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                      <span class="file-name">${esc(f.file_name)}</span>
                      <button type="button" class="icon-btn" style="width:24px;height:24px;" data-remove-fb="${esc(f.id)}" data-remove-fb-path="${esc(f.file_path)}" aria-label="حذف الملف">✕</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
          <div class="field" style="margin-bottom:0;">
            <label for="fReviewFiles">إرفاق ملفات للطالب مع التقييم (اختياري — PDF، صور، Word، PowerPoint، ZIP)</label>
            <input id="fReviewFiles" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.ppt,.pptx,.zip,.txt" style="display:none;">
            <button type="button" class="btn btn-surface btn-sm" id="pickReviewFilesBtn" style="width:100%;justify-content:center;border-style:dashed;">
              + اختر ملفات لإرسالها للطالب مع التقييم (حتى 30MB لكل ملف)
            </button>
            <div class="files-list" id="pickedReviewFilesList" style="margin-top:8px;"></div>
          </div>
        </div>
      `,
      footHtml: `
        <div class="grade-grid" role="group" aria-label="اختر التقييم">
          <button type="button" class="grade-btn g-u ${stClass(s.status) === 'u' ? 'is-current' : ''}" data-grade="u"><strong>U</strong><span>رسوب</span></button>
          <button type="button" class="grade-btn g-p ${stClass(s.status) === 'p' ? 'is-current' : ''}" data-grade="p"><strong>P</strong><span>نجاح</span></button>
          <button type="button" class="grade-btn g-m ${stClass(s.status) === 'm' ? 'is-current' : ''}" data-grade="m"><strong>M</strong><span>تفوق</span></button>
          <button type="button" class="grade-btn g-d ${stClass(s.status) === 'd' ? 'is-current' : ''}" data-grade="d"><strong>D</strong><span>امتياز</span></button>
        </div>
      `
    });

    let pickedFbFiles = [];
    const fbInput = sheet.querySelector('#fReviewFiles');
    const fbPickedList = sheet.querySelector('#pickedReviewFilesList');

    function renderPickedFbFiles() {
      if (!fbPickedList) return;
      fbPickedList.innerHTML = pickedFbFiles.map((f, idx) => {
        const ic = fileIcon(f.type, f.name);
        return `
          <div class="file-chip" style="display:inline-flex;align-items:center;gap:6px;">
            <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
            <span class="file-name">${esc(f.name)}</span>
            <span class="file-size">${esc(humanSize(f.size))}</span>
            <button type="button" class="icon-btn" style="width:24px;height:24px;" data-rm-picked-fb="${idx}" aria-label="إزالة">✕</button>
          </div>
        `;
      }).join('');
    }

    sheet.querySelector('#pickReviewFilesBtn')?.addEventListener('click', () => fbInput?.click());
    fbInput?.addEventListener('change', () => {
      for (const f of Array.from(fbInput.files || [])) {
        const vErr = validateFile(f);
        if (vErr) { AppUI.toast(vErr, 'error'); continue; }
        pickedFbFiles.push(f);
      }
      fbInput.value = '';
      renderPickedFbFiles();
    });

    sheet.addEventListener('click', async ev => {
      const rmNew = ev.target.closest('[data-rm-picked-fb]');
      if (rmNew) {
        pickedFbFiles.splice(Number(rmNew.dataset.rmPickedFb), 1);
        renderPickedFbFiles();
        return;
      }
      const rmOld = ev.target.closest('[data-remove-fb]');
      if (rmOld) {
        rmOld.disabled = true;
        try {
          await api.deleteFeedbackFile(rmOld.dataset.removeFb, rmOld.dataset.removeFbPath);
          rmOld.closest('[data-existing-fb]')?.remove();
          AppUI.toast('تم حذف ملف التقييم', 'gold');
          await loadAll();
        } catch (err) {
          AppUI.toast(api.translateAuthError(err), 'error');
          rmOld.disabled = false;
        }
      }
    });

    const gradeBtns = Array.from(sheet.querySelectorAll('[data-grade]'));
    const handleDecision = async status => {
      const note = sheet.querySelector('#fTeacherNote').value.trim();
      gradeBtns.forEach(b => (b.disabled = true));
      try {
        await api.updateSubmissionStatus(s.id, status, note, pickedFbFiles);
        AppUI.closeSheet('review-sheet');
        if (status === 'd' || status === 'm') {
          AppUI.celebrate();
          AppUI.toast(`تم تقييم ${stuName}: ${stLabel(status)} 🎉`, 'success');
        } else if (status === 'p') {
          AppUI.toast(`تم تقييم ${stuName}: ${stLabel(status)} ✓`, 'success');
        } else {
          AppUI.toast(`تم تقييم ${stuName}: ${stLabel(status)}`, 'gold');
        }
        await loadAll();
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
        gradeBtns.forEach(b => (b.disabled = false));
      }
    };

    gradeBtns.forEach(btn => {
      btn.addEventListener('click', () => handleDecision(btn.dataset.grade));
    });
  }

  // ─── File Opening (Inline Lightbox for Images, Signed Download for Docs) ───
  async function openSignedFile(path, name, type) {
    try {
      AppUI.toast('جارٍ فتح الملف...', 'info', 1400);
      const url = await api.getFileUrl(path);
      if (typeof isImageFile === 'function' && isImageFile(type, name)) {
        AppUI.openLightbox(url, name);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      AppUI.toast(api.translateAuthError(err), 'error');
    }
  }

  // ─── CSV Export ───
  function exportSubmissionsCSV() {
    const rows = getFilteredSubmissions();
    if (!rows.length) {
      AppUI.toast('لا توجد تسليمات لتصديرها حالياً', 'error');
      return;
    }
    const headers = ['اسم الطالب', 'الشعبة', 'المهمة', 'الحالة', 'تاريخ التسليم', 'عدد الملفات', 'ملاحظة الطالب', 'ملاحظة المعلم'];
    const data = rows.map(s => [
      studentById(s.student_id)?.full_name || 'طالب',
      classById(s.class_id)?.name || '',
      taskById(s.task_id)?.title || '',
      stLabel(s.status),
      fmt(s.submitted_at),
      (s.submission_files || []).length,
      s.note || '',
      s.teacher_note || ''
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    AppUI.exportCSV(`كشف-تسليمات-سرب-${dateStamp}.csv`, headers, data);
  }

  // ─── Chat Engine ───
  function renderChatRoster() {
    const el = document.getElementById('chatRosterList');
    if (!el) return;
    const q = state.rosterQuery.trim().toLowerCase();
    const list = state.students.filter(s => !q || String(s.full_name || '').toLowerCase().includes(q));
    if (!list.length) {
      el.innerHTML = '<p class="field-hint" style="text-align:center;padding:16px 0;">لا يوجد طلاب مطابقون</p>';
      return;
    }
    el.innerHTML = list.map(stu => {
      const cls = classById(stu.class_id);
      const active = state.chatPeerId === stu.id;
      return `
        <button type="button" class="roster-item ${active ? 'active' : ''}" data-select-peer="${esc(stu.id)}">
          <div class="avatar avatar-sm" style="background:${col(stu.full_name)};">${esc((stu.full_name || 'ط').charAt(0))}</div>
          <div class="roster-meta">
            <div class="roster-name">${esc(stu.full_name)}</div>
            <div class="roster-sub">${esc(cls?.name || 'بدون شعبة')}</div>
          </div>
        </button>
      `;
    }).join('');
  }

  async function openChatWith(studentId) {
    const stu = studentById(studentId);
    if (!stu) return;
    state.chatPeerId = studentId;
    document.getElementById('adminChatLayout')?.classList.add('has-peer');
    document.getElementById('chatPeerAvatar').style.background = col(stu.full_name);
    document.getElementById('chatPeerAvatar').textContent = (stu.full_name || 'ط').charAt(0);
    document.getElementById('chatPeerName').textContent = stu.full_name;
    document.getElementById('chatPeerClass').textContent = classById(stu.class_id)?.name || 'طالب';
    document.getElementById('chatLivePill').hidden = false;
    document.getElementById('adminChatForm').hidden = false;
    renderChatRoster();

    if (state.chatUnsub) { state.chatUnsub(); state.chatUnsub = null; }
    await fetchChatMessages(true);
    state.chatUnsub = api.subscribeChat(studentId, () => fetchChatMessages(false));
  }

  async function fetchChatMessages(scrollBottom = false) {
    if (!state.chatPeerId) return;
    try {
      const msgs = await api.getMessages(state.chatPeerId);
      const changed = msgs.length !== state.chatMessages.length ||
        (msgs.length && msgs[msgs.length - 1].id !== state.chatMessages[state.chatMessages.length - 1]?.id);
      state.chatMessages = msgs;
      renderChatMessages(scrollBottom || changed);
    } catch (err) {
      AppUI.toast(api.translateAuthError(err), 'error');
    }
  }

  function renderChatMessages(scrollBottom) {
    const box = document.getElementById('adminChatMessages');
    if (!box) return;
    if (!state.chatMessages.length) {
      box.innerHTML = '<div class="empty-state" style="margin:auto;max-width:300px;"><h3 class="empty-title">ابدأ المحادثة</h3><p class="empty-desc">أرسل رسالة نصية أو ملفاً للطالب الآن.</p></div>';
      return;
    }
    const myId = state.profile?.id;
    box.innerHTML = state.chatMessages.map(m => {
      const mine = m.sender_id === myId;
      const files = m.message_files || [];
      return `
        <div class="msg-row ${mine ? 'mine' : 'theirs'}">
          <div class="msg-bubble">
            ${m.content ? `<div>${esc(m.content)}</div>` : ''}
            ${files.length ? `
              <div class="msg-files">
                ${files.map(f => {
                  const ic = fileIcon(f.file_type, f.file_name);
                  return `
                    <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                      <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                      <span class="file-name">${esc(f.file_name)}</span>
                      <span class="file-size">${esc(humanSize(f.file_size))}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </div>
          <div class="msg-time">${esc(fmt(m.created_at))}</div>
        </div>
      `;
    }).join('');
    if (scrollBottom) box.scrollTop = box.scrollHeight;
  }

  function renderChatDraftFiles() {
    const el = document.getElementById('adminChatFilesPreview');
    if (!el) return;
    el.innerHTML = state.chatFiles.map((f, idx) => {
      const ic = fileIcon(f.type, f.name);
      return `
        <span class="file-chip">
          <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
          <span class="file-name">${esc(f.name)}</span>
          <button type="button" class="file-remove" data-rm-chat-file="${idx}" aria-label="حذف">×</button>
        </span>
      `;
    }).join('');
  }

  // ─── Event Delegation & Bindings ───
  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    document.getElementById('refreshBtn')?.addEventListener('click', () => loadAll(true));

    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
      const ok = await AppUI.confirmDialog({
        title: 'تسجيل الخروج',
        text: 'هل أنت متأكد من رغبتك بتسجيل الخروج من لوحة المعلم؟',
        confirmText: 'تسجيل الخروج',
        danger: true
      });
      if (!ok) return;
      if (state.chatUnsub) state.chatUnsub();
      await api.signOut();
      location.href = './auth.html';
    });

    // Filters
    document.getElementById('taskFilterChips')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-task-filter]');
      if (!chip) return;
      state.taskFilter = chip.dataset.taskFilter;
      document.querySelectorAll('#taskFilterChips .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderTasks();
    });
    document.getElementById('taskSearch')?.addEventListener('input', e => { state.taskSearch = e.target.value; renderTasks(); });
    document.getElementById('taskClassFilter')?.addEventListener('change', e => { state.taskClassId = e.target.value; renderTasks(); });

    document.getElementById('subStatusChips')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-sub-status]');
      if (!chip) return;
      state.subStatus = chip.dataset.subStatus;
      document.querySelectorAll('#subStatusChips .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderSubmissions();
    });
    document.getElementById('subSearch')?.addEventListener('input', e => { state.subSearch = e.target.value; renderSubmissions(); });
    document.getElementById('subClassFilter')?.addEventListener('change', e => { state.subClassId = e.target.value; renderSubmissions(); });
    document.getElementById('subTaskFilter')?.addEventListener('change', e => { state.subTaskId = e.target.value; renderSubmissions(); });

    document.getElementById('chatRosterSearch')?.addEventListener('input', e => { state.rosterQuery = e.target.value; renderChatRoster(); });
    document.getElementById('chatBackBtn')?.addEventListener('click', () => {
      document.getElementById('adminChatLayout')?.classList.remove('has-peer');
    });

    document.getElementById('adminChatFileInput')?.addEventListener('change', e => {
      for (const f of e.target.files || []) {
        const err = validateFile(f);
        if (err) { AppUI.toast(err, 'error'); continue; }
        state.chatFiles.push(f);
      }
      e.target.value = '';
      renderChatDraftFiles();
    });

    document.getElementById('adminChatForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!state.chatPeerId) return;
      const input = document.getElementById('adminChatInput');
      const content = input.value.trim();
      if (!content && !state.chatFiles.length) return;
      const sendBtn = document.getElementById('adminChatSend');
      sendBtn.disabled = true;
      sendBtn.textContent = '...';
      try {
        await api.sendMessage({ receiverId: state.chatPeerId, content, files: state.chatFiles });
        input.value = '';
        state.chatFiles = [];
        renderChatDraftFiles();
        await fetchChatMessages(true);
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
      } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = 'إرسال';
      }
    });

    // Global delegated clicks (works cleanly inside dynamic cards & sheets)
    document.body.addEventListener('click', async e => {
      const el = e.target.closest('button');
      if (!el) return;

      if (el.dataset.action === 'new-task') { openTaskSheet(); return; }
      if (el.dataset.action === 'new-class') { openClassSheet(); return; }
      if (el.dataset.action === 'export-csv') { exportSubmissionsCSV(); return; }
      if (el.dataset.jumpTab) { setTab(el.dataset.jumpTab); return; }

      if (el.dataset.openFile) {
        openSignedFile(el.dataset.openFile, el.dataset.fileName || 'ملف', el.dataset.fileType || '');
        return;
      }
      if (el.dataset.reviewSub) { openReviewSheet(el.dataset.reviewSub); return; }
      if (el.dataset.deleteSub) {
        const sub = state.submissions.find(x => x.id === el.dataset.deleteSub);
        const stuName = sub ? (studentById(sub.student_id)?.full_name || 'الطالب') : 'الطالب';
        const ok = await AppUI.confirmDialog({
          title: 'حذف التسليم',
          text: `هل أنت متأكد من حذف تسليم ${stuName} وملفاته نهائياً؟`,
          confirmText: 'حذف التسليم',
          danger: true
        });
        if (!ok) return;
        try {
          const paths = [...(sub?.submission_files || []), ...(sub?.submission_feedback_files || [])].map(f => f.file_path).filter(Boolean);
          await api.deleteSubmission(el.dataset.deleteSub, paths);
          AppUI.toast('تم حذف التسليم بنجاح', 'success');
          await loadAll();
        } catch (err) { AppUI.toast(api.translateAuthError(err), 'error'); }
        return;
      }
      if (el.dataset.editTask) { openTaskSheet(el.dataset.editTask); return; }
      if (el.dataset.viewTaskSubs) {
        state.subTaskId = el.dataset.viewTaskSubs;
        const sel = document.getElementById('subTaskFilter');
        if (sel) sel.value = state.subTaskId;
        setTab('submissions');
        renderSubmissions();
        return;
      }
      if (el.dataset.toggleTask) {
        const t = taskById(el.dataset.toggleTask);
        if (!t) return;
        try {
          await api.saveTask({ id: t.id, title: t.title, desc: t.description, deadline: t.deadline, classId: t.class_id, closed: !t.closed });
          AppUI.toast(t.closed ? 'تم إعادة فتح المهمة' : 'تم إغلاق المهمة', 'gold');
          await loadAll();
        } catch (err) { AppUI.toast(api.translateAuthError(err), 'error'); }
        return;
      }
      if (el.dataset.deleteTask) {
        const ok = await AppUI.confirmDialog({
          title: 'حذف المهمة',
          text: 'هل تريد حذف هذه المهمة؟ لن تظهر للطلاب بعد الحذف.',
          confirmText: 'حذف المهمة',
          danger: true
        });
        if (!ok) return;
        try {
          await api.deleteTask(el.dataset.deleteTask);
          AppUI.toast('تم حذف المهمة', 'gold');
          await loadAll();
        } catch (err) { AppUI.toast(api.translateAuthError(err), 'error'); }
        return;
      }
      if (el.dataset.copyCode) {
        AppUI.copyText(el.dataset.copyCode, `تم نسخ كود الشعبة: ${el.dataset.copyCode}`);
        return;
      }
      if (el.dataset.shareWa) {
        const c = classById(el.dataset.shareWa);
        if (!c) return;
        const siteUrl = location.origin + location.pathname.replace(/admin\.html$/i, '');
        const msg = `السلام عليكم،\nانضموا إلى شعبة "${c.name}" على منصة سِرب المدرسية:\n🔗 ${siteUrl}\n🔑 كود الشعبة: ${c.code}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
        return;
      }
      if (el.dataset.editClass) { openClassSheet(el.dataset.editClass); return; }
      if (el.dataset.deleteClass) {
        const ok = await AppUI.confirmDialog({
          title: 'حذف الشعبة',
          text: 'هل أنت متأكد من حذف هذه الشعبة نهائياً؟',
          confirmText: 'حذف',
          danger: true
        });
        if (!ok) return;
        try {
          await api.deleteClass(el.dataset.deleteClass);
          AppUI.toast('تم حذف الشعبة', 'gold');
          await loadAll();
        } catch (err) { AppUI.toast(api.translateAuthError(err), 'error'); }
        return;
      }
      if (el.dataset.chatStudent) {
        setTab('chat');
        openChatWith(el.dataset.chatStudent);
        return;
      }
      if (el.dataset.selectPeer) {
        openChatWith(el.dataset.selectPeer);
        return;
      }
      if (el.dataset.rmChatFile !== undefined) {
        state.chatFiles.splice(Number(el.dataset.rmChatFile), 1);
        renderChatDraftFiles();
      }
    });
  }

  async function init() {
    bindEvents();
    const profile = await api.requireAuth('teacher');
    if (!profile) return;
    state.profile = profile;

    const first = (profile.full_name || 'أستاذ').split(' ')[0];
    document.getElementById('welcomeTeacher').textContent = `أهلاً أستاذ ${first}`;
    document.getElementById('sideTeacherName').textContent = profile.full_name || 'المعلم';
    const av = document.getElementById('sideAvatar');
    if (av) { av.textContent = first.charAt(0); av.style.background = col(profile.full_name); }
    const dateSub = document.getElementById('todayDateSub');
    if (dateSub) {
      try {
        dateSub.textContent = new Date().toLocaleDateString('ar-JO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      } catch {}
    }

    await loadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

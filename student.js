// ═══════════════════════════════════════════════════════════
// student.js — واجهة الطالب (تطبيق موبايل متكامل)
// ═══════════════════════════════════════════════════════════
(function () {
  const TAB_TITLES = {
    tasks: 'مهامي',
    submissions: 'سجل تسليماتي',
    chat: 'المحادثة مع المعلم'
  };

  const state = {
    profile: null,
    myClass: null,
    teacher: null,
    tasks: [],
    submissions: [],
    activeTab: 'tasks',
    taskFilter: 'all',
    subFilter: 'all',
    chatMessages: [],
    chatFiles: [],
    chatUnsub: null
  };

  const taskById = id => state.tasks.find(t => t.id === id);
  const subsForTask = taskId => state.submissions.filter(s => s.task_id === taskId);

  function setTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    document.querySelectorAll('[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    const dTitle = document.getElementById('desktopSectionTitle');
    if (dTitle) dTitle.textContent = TAB_TITLES[tab] || 'بوابة الطالب';
    if (tab === 'chat') ensureChatStarted();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadAll(spin = false) {
    const refreshBtn = document.getElementById('refreshBtn');
    if (spin && refreshBtn) refreshBtn.classList.add('spinning');
    try {
      const [tasks, submissions, myClass, teacher] = await Promise.all([
        api.getTasks(),
        api.getMySubmissions(),
        api.getMyClass(state.profile.class_id),
        api.getTeacherForMyClass()
      ]);
      state.tasks = tasks || [];
      state.submissions = submissions || [];
      state.myClass = myClass || null;
      state.teacher = teacher || null;
      renderHeaderAndHero();
      renderTasks();
      renderSubmissions();
      updateTeacherHeader();
      AppUI.startCountdowns();
      if (state.activeTab === 'chat') await fetchChatMessages(false);
    } catch (err) {
      AppUI.toast(api.translateAuthError(err), 'error');
    } finally {
      if (refreshBtn) setTimeout(() => refreshBtn.classList.remove('spinning'), 350);
    }
  }

  function renderHeaderAndHero() {
    const clsName = state.myClass?.name || state.teacher?.class_name || 'شعبتك الدراسية';
    const clsBadge = document.getElementById('studentClassBadge');
    const mobSub = document.getElementById('mobileClassSub');
    const sideCls = document.getElementById('sideStuClass');
    if (clsBadge) clsBadge.textContent = state.myClass?.code ? `${clsName} · ${state.myClass.code}` : clsName;
    if (mobSub) mobSub.textContent = clsName;
    if (sideCls) sideCls.textContent = clsName;

    const total = state.tasks.length;
    const submittedTaskIds = new Set(state.submissions.map(s => s.task_id));
    const doneCount = state.tasks.filter(t => submittedTaskIds.has(t.id)).length;
    const pendingOpen = state.tasks.filter(t => isOpen(t) && !submittedTaskIds.has(t.id)).length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    const ring = document.getElementById('progressRingFg');
    const pctEl = document.getElementById('progressPct');
    const progText = document.getElementById('studentProgressText');
    if (ring) {
      const circ = 2 * Math.PI * 37;
      ring.style.strokeDasharray = String(circ);
      ring.style.strokeDashoffset = String(circ * (1 - pct / 100));
    }
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (progText) {
      progText.textContent = total
        ? `أنجزت ${doneCount} من أصل ${total} مهام · ${pendingOpen ? `باقي ${pendingOpen} مهام مفتوحة` : 'كل مهامك المفتوحة مسلّمة!'}`
        : 'لا توجد مهام منشورة حالياً في شعبتك.';
    }

    ['sideOpenBadge', 'dockOpenBadge'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.dataset.count = String(pendingOpen);
      el.textContent = pendingOpen > 0 ? String(pendingOpen) : '';
    });
  }

  function renderTasks() {
    const listEl = document.getElementById('studentTasksList');
    if (!listEl) return;

    const filtered = state.tasks.filter(t => {
      const taskSubs = subsForTask(t.id);
      const hasSub = taskSubs.length > 0;
      if (state.taskFilter === 'open') return isOpen(t) && !hasSub;
      if (state.taskFilter === 'soon') return isSoon(t);
      if (state.taskFilter === 'done') return hasSub;
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
          <h3 class="empty-title">لا توجد مهام في هذا القسم</h3>
          <p class="empty-desc">جرّب التصفية بـ «الكل» أو اسحب للتحديث عند نشر مهام جديدة.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const taskSubs = subsForTask(t.id);
      const latest = taskSubs[0] || null;
      const open = isOpen(t);
      const soon = isSoon(t);

      return `
        <article class="card card-interactive task-card">
          <div class="task-head">
            <h3 class="task-title">${esc(t.title)}</h3>
            <span class="pill ${soon ? 'pill-urgent' : open ? 'pill-brand' : 'pill-closed'}">
              ${open ? `<span data-deadline="${esc(t.deadline)}">${esc(left(t.deadline))}</span>` : (t.closed ? 'مغلقة' : 'انتهى الموعد')}
            </span>
          </div>

          ${t.description ? `<p class="task-desc">${esc(t.description)}</p>` : ''}

          ${(t.task_files && t.task_files.length) ? `
            <div class="task-files-box">
              <div class="task-files-label">مرفقات المهمة من المعلم (${t.task_files.length})</div>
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
            <span class="pill pill-gold">آخر موعد: ${esc(fmt(t.deadline))}</span>
            ${latest ? `<span class="pill pill-${stClass(latest.status)}">${esc(stLabel(latest.status))}</span>` : '<span class="pill pill-closed">لم يُسلّم بعد</span>'}
            ${taskSubs.length > 1 ? `<span class="pill pill-reviewed">${taskSubs.length} نسخ محفوظة</span>` : ''}
          </div>

          ${latest?.teacher_note ? `
            <div class="feedback-box ${stClass(latest.status)}">
              <div class="feedback-label">ملاحظة المعلم</div>
              <div>${esc(latest.teacher_note)}</div>
            </div>
          ` : ''}

          ${(latest?.submission_feedback_files && latest.submission_feedback_files.length) ? `
            <div class="task-files-box">
              <div class="task-files-label">ملفات التقييم من المعلم (${latest.submission_feedback_files.length})</div>
              <div class="files-list">
                ${latest.submission_feedback_files.map(f => {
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
            <span style="font-size:12px;color:var(--ink-muted);">
              ${latest ? `آخر تسليم: ${esc(fmt(latest.submitted_at))}` : 'بانتظار تسليمك'}
            </span>
            <button type="button" class="btn ${open ? (latest ? 'btn-soft' : 'btn-primary') : 'btn-surface'} btn-sm" data-open-submit="${esc(t.id)}">
              ${open ? (latest ? 'تعديل / إعادة التسليم' : 'تسليم الواجب') : 'عرض التفاصيل والنسخ'}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSubmissions() {
    const listEl = document.getElementById('studentSubsList');
    if (!listEl) return;
    const rows = state.submissions.filter(s => {
      if (state.subFilter === 'all') return true;
      return stClass(s.status) === state.subFilter;
    });

    if (!rows.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
          <h3 class="empty-title">لا توجد تسليمات بعد</h3>
          <p class="empty-desc">عندما تسلّم أي واجب من تبويب «مهامي» ستجده محفوظاً هنا مع حالته.</p>
        </div>
      `;
      return;
    }

    // حساب رقم النسخة لكل مهمة (الأقدم #1 والأحدث أعلى رقم)
    const byTask = {};
    for (const s of state.submissions) {
      if (!byTask[s.task_id]) byTask[s.task_id] = [];
      byTask[s.task_id].push(s);
    }

    listEl.innerHTML = rows.map(s => {
      const tsk = taskById(s.task_id);
      const list = byTask[s.task_id] || [];
      const versionNum = list.length - list.indexOf(s);
      const files = s.submission_files || [];
      const st = s.status || 'pending';

      return `
        <article class="card task-card">
          <div class="task-head">
            <div>
              <h3 class="task-title">${esc(tsk?.title || 'مهمة')}</h3>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
                ${esc(fmt(s.submitted_at))} ${list.length > 1 ? `· نسخة #${versionNum}` : ''}
              </div>
            </div>
            <span class="pill pill-${stClass(st)}">${esc(stLabel(st))}</span>
          </div>

          ${s.note ? `<p class="task-desc">ملاحظتك: «${esc(s.note)}»</p>` : ''}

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
          ` : ''}

          ${s.teacher_note ? `
            <div class="feedback-box ${stClass(st)}">
              <div class="feedback-label">ملاحظة المعلم</div>
              <div>${esc(s.teacher_note)}</div>
            </div>
          ` : ''}

          ${(s.submission_feedback_files && s.submission_feedback_files.length) ? `
            <div class="task-files-box">
              <div class="task-files-label">ملفات التقييم من المعلم (${s.submission_feedback_files.length})</div>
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
        </article>
      `;
    }).join('');
  }

  // ─── Spring Bottom Sheet: Submit / Resubmit Homework + Version History ───
  function openSubmitSheet(taskId) {
    const t = taskById(taskId);
    if (!t) return;
    const open = isOpen(t);
    const history = subsForTask(taskId);
    let selectedFiles = [];

    const historyHtml = history.length ? `
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);">
        <div style="font-size:13px;font-weight:800;color:var(--ink-muted);margin-bottom:10px;">
          النسخ السابقة المحفوظة (${history.length}) — النظام يحتفظ بكل النسخ
        </div>
        <div class="stack" style="gap:9px;">
          ${history.map((s, idx) => {
            const ver = history.length - idx;
            const files = s.submission_files || [];
            return `
              <div class="version-item">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:13px;">نسخة #${ver} · ${esc(fmt(s.submitted_at))}</strong>
                  <span class="pill pill-${stClass(s.status)}">${esc(stLabel(s.status))}</span>
                </div>
                ${s.note ? `<div style="font-size:13px;color:var(--ink-2);">«${esc(s.note)}»</div>` : ''}
                ${files.length ? `
                  <div class="files-list">
                    ${files.map(f => {
                      const ic = fileIcon(f.file_type, f.file_name);
                      return `
                        <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                          <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                          <span class="file-name">${esc(f.file_name)}</span>
                        </button>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
                ${s.teacher_note ? `<div class="feedback-box ${stClass(s.status)}"><div class="feedback-label">ملاحظة المعلم</div><div>${esc(s.teacher_note)}</div></div>` : ''}
                ${(s.submission_feedback_files && s.submission_feedback_files.length) ? `
                  <div class="task-files-box">
                    <div class="task-files-label">ملفات التقييم من المعلم (${s.submission_feedback_files.length})</div>
                    <div class="files-list">
                      ${s.submission_feedback_files.map(f => {
                        const ic = fileIcon(f.file_type, f.file_name);
                        return `
                          <button type="button" class="file-chip" data-open-file="${esc(f.file_path)}" data-file-name="${esc(f.file_name)}" data-file-type="${esc(f.file_type || '')}">
                            <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
                            <span class="file-name">${esc(f.file_name)}</span>
                          </button>
                        `;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const uploadHtml = open ? `
      <div class="field">
        <label>رفع ملفات الواجب (PDF، صور، وورد، باوربوينت، ZIP — حتى 30MB للملف)</label>
        <div class="dropzone" id="stuDropzone" role="button" tabindex="0">
          <input type="file" id="stuFilePicker" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.ppt,.pptx,.zip,.txt">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          <div class="dropzone-title">اضغط لاختيار ملفات أو اسحبها هنا</div>
          <div class="dropzone-sub">يمكنك اختيار أكثر من ملف في نفس التسليم</div>
        </div>
      </div>
      <div id="stuSelectedFiles" class="files-list" style="margin-bottom:14px;"></div>
      <div class="field" style="margin-bottom:0;">
        <label for="stuSubmitNote">ملاحظة للمعلم (اختياري)</label>
        <textarea id="stuSubmitNote" class="textarea" placeholder="مثال: تم حل جميع الأسئلة وإرفاق صور الدفتر..."></textarea>
      </div>
    ` : `<div class="alert show alert-error" style="margin-bottom:0;">هذه المهمة مغلقة أو انتهى موعد تسليمها.</div>`;

    const sheet = AppUI.openSheet({
      id: 'submit-sheet',
      title: history.length && open ? `إعادة تسليم: ${t.title}` : t.title,
      bodyHtml: `
        <div style="margin-bottom:14px;">
          ${t.description ? `<p class="task-desc" style="margin-bottom:8px;">${esc(t.description)}</p>` : ''}
          <span class="pill pill-gold">آخر موعد: ${esc(fmt(t.deadline))}</span>
        </div>
        ${uploadHtml}
        ${historyHtml}
      `,
      footHtml: open ? `
        <button type="button" class="btn btn-surface" data-cancel-sub>إلغاء</button>
        <button type="button" class="btn btn-primary" id="confirmSubmitBtn">${history.length ? 'رفع نسخة جديدة' : 'تسليم الواجب الآن'}</button>
      ` : `<button type="button" class="btn btn-surface btn-block" data-cancel-sub>إغلاق</button>`
    });

    sheet.querySelector('[data-cancel-sub]')?.addEventListener('click', () => AppUI.closeSheet('submit-sheet'));
    if (!open) return;

    const dropzone = sheet.querySelector('#stuDropzone');
    const picker = sheet.querySelector('#stuFilePicker');
    const listBox = sheet.querySelector('#stuSelectedFiles');

    const renderSelected = () => {
      listBox.innerHTML = selectedFiles.map((f, idx) => {
        const ic = fileIcon(f.type, f.name);
        return `
          <span class="file-chip">
            <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
            <span class="file-name">${esc(f.name)}</span>
            <span class="file-size">${esc(humanSize(f.size))}</span>
            <button type="button" class="file-remove" data-rm-up="${idx}" aria-label="حذف">×</button>
          </span>
        `;
      }).join('');
    };

    const addFiles = fileList => {
      for (const f of fileList || []) {
        const err = validateFile(f);
        if (err) { AppUI.toast(err, 'error'); continue; }
        selectedFiles.push(f);
      }
      renderSelected();
    };

    dropzone?.addEventListener('click', () => picker?.click());
    dropzone?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker?.click(); } });
    picker?.addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
    dropzone?.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone?.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      addFiles(e.dataTransfer?.files);
    });

    listBox?.addEventListener('click', e => {
      const rm = e.target.closest('[data-rm-up]');
      if (!rm) return;
      selectedFiles.splice(Number(rm.dataset.rmUp), 1);
      renderSelected();
    });

    sheet.querySelector('#confirmSubmitBtn')?.addEventListener('click', async () => {
      const note = sheet.querySelector('#stuSubmitNote').value.trim();
      if (!selectedFiles.length && !note) {
        AppUI.toast('أرفق ملفاً واحداً على الأقل أو اكتب ملاحظة للمعلم', 'error');
        return;
      }
      const btn = sheet.querySelector('#confirmSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'جارٍ الرفع...';
      try {
        await api.submitWork({
          taskId: t.id,
          classId: t.class_id || state.profile.class_id,
          files: selectedFiles,
          note
        });
        AppUI.closeSheet('submit-sheet');
        AppUI.celebrate();
        AppUI.toast('كفو! تم تسليم واجبك بنجاح 🎉', 'gold', 3800);
        await loadAll();
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
        btn.disabled = false;
        btn.textContent = history.length ? 'رفع نسخة جديدة' : 'تسليم الواجب الآن';
      }
    });
  }

  // ─── File Opening ───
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

  // ─── Chat with Teacher ───
  function updateTeacherHeader() {
    const nameEl = document.getElementById('teacherChatName');
    const subEl = document.getElementById('teacherChatSub');
    const av = document.getElementById('teacherAvatar');
    if (state.teacher) {
      const tName = state.teacher.full_name || 'معلم الشعبة';
      if (nameEl) nameEl.textContent = tName;
      if (subEl) subEl.textContent = state.myClass?.name || 'محادثة خاصة وآمنة';
      if (av) { av.textContent = tName.charAt(0); av.style.background = col(tName); }
    }
  }

  async function ensureChatStarted() {
    if (!state.teacher) {
      state.teacher = await api.getTeacherForMyClass();
      updateTeacherHeader();
    }
    if (!state.teacher?.id) {
      const box = document.getElementById('studentChatMessages');
      if (box) {
        box.innerHTML = '<div class="empty-state" style="margin:auto;max-width:320px;"><h3 class="empty-title">لم يتم ربط معلم الشعبة بعد</h3><p class="empty-desc">بمجرد تعيين معلم للشعبة ستفتح المحادثة المباشرة هنا.</p></div>';
      }
      return;
    }
    await fetchChatMessages(true);
    if (!state.chatUnsub) {
      state.chatUnsub = api.subscribeChat(state.teacher.id, () => fetchChatMessages(false));
    }
  }

  async function fetchChatMessages(scrollBottom = false) {
    if (!state.teacher?.id) return;
    try {
      const msgs = await api.getMessages(state.teacher.id);
      const changed = msgs.length !== state.chatMessages.length ||
        (msgs.length && msgs[msgs.length - 1].id !== state.chatMessages[state.chatMessages.length - 1]?.id);
      state.chatMessages = msgs;
      renderChatMessages(scrollBottom || changed);
    } catch (err) {
      AppUI.toast(api.translateAuthError(err), 'error');
    }
  }

  function renderChatMessages(scrollBottom) {
    const box = document.getElementById('studentChatMessages');
    if (!box) return;
    if (!state.chatMessages.length) {
      box.innerHTML = '<div class="empty-state" style="margin:auto;max-width:300px;"><h3 class="empty-title">مرحباً بك في المحادثة</h3><p class="empty-desc">اسأل معلمك أي سؤال أو أرسل له ملفاً هنا.</p></div>';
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
    const el = document.getElementById('stuChatFilesPreview');
    if (!el) return;
    el.innerHTML = state.chatFiles.map((f, idx) => {
      const ic = fileIcon(f.type, f.name);
      return `
        <span class="file-chip">
          <span class="file-tag" style="background:${ic.color};">${ic.label}</span>
          <span class="file-name">${esc(f.name)}</span>
          <button type="button" class="file-remove" data-rm-stu-file="${idx}" aria-label="حذف">×</button>
        </span>
      `;
    }).join('');
  }

  // ─── Event Bindings ───
  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    document.getElementById('refreshBtn')?.addEventListener('click', () => loadAll(true));

    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
      const ok = await AppUI.confirmDialog({
        title: 'تسجيل الخروج',
        text: 'هل تريد تسجيل الخروج من حسابك؟',
        confirmText: 'تسجيل الخروج',
        danger: true
      });
      if (!ok) return;
      if (state.chatUnsub) state.chatUnsub();
      await api.signOut();
      location.href = './auth.html';
    });

    document.getElementById('studentTaskFilters')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-stu-filter]');
      if (!chip) return;
      state.taskFilter = chip.dataset.stuFilter;
      document.querySelectorAll('#studentTaskFilters .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderTasks();
    });

    document.getElementById('stuSubFilters')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-stu-sub]');
      if (!chip) return;
      state.subFilter = chip.dataset.stuSub;
      document.querySelectorAll('#stuSubFilters .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderSubmissions();
    });

    document.getElementById('stuChatFileInput')?.addEventListener('change', e => {
      for (const f of e.target.files || []) {
        const err = validateFile(f);
        if (err) { AppUI.toast(err, 'error'); continue; }
        state.chatFiles.push(f);
      }
      e.target.value = '';
      renderChatDraftFiles();
    });

    document.getElementById('studentChatForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!state.teacher?.id) {
        AppUI.toast('لا يوجد معلم مرتبط بشعبتك حالياً', 'error');
        return;
      }
      const input = document.getElementById('stuChatInput');
      const content = input.value.trim();
      if (!content && !state.chatFiles.length) return;
      const btn = document.getElementById('stuChatSend');
      btn.disabled = true;
      btn.textContent = '...';
      try {
        await api.sendMessage({ receiverId: state.teacher.id, content, files: state.chatFiles });
        input.value = '';
        state.chatFiles = [];
        renderChatDraftFiles();
        await fetchChatMessages(true);
      } catch (err) {
        AppUI.toast(api.translateAuthError(err), 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'إرسال';
      }
    });

    document.body.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.openSubmit) { openSubmitSheet(btn.dataset.openSubmit); return; }
      if (btn.dataset.openFile) { openSignedFile(btn.dataset.openFile, btn.dataset.fileName || 'ملف', btn.dataset.fileType || ''); return; }
      if (btn.dataset.rmStuFile !== undefined) {
        state.chatFiles.splice(Number(btn.dataset.rmStuFile), 1);
        renderChatDraftFiles();
      }
    });
  }

  async function init() {
    bindEvents();
    const profile = await api.requireAuth('student');
    if (!profile) return;
    state.profile = profile;

    const first = (profile.full_name || 'طالب').split(' ')[0];
    document.getElementById('welcomeStudent').textContent = `أهلاً ${first} 👋`;
    document.getElementById('sideStuName').textContent = profile.full_name || 'الطالب';
    const av = document.getElementById('sideStuAvatar');
    if (av) { av.textContent = first.charAt(0); av.style.background = col(profile.full_name); }

    await loadAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

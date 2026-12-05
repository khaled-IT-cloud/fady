// auth.js — تسجيل الدخول وإنشاء الحساب مع التوجيه التلقائي حسب الصلاحية
(function () {
  let mode = 'login';
  let selectedRole = 'student';

  const tabsEl = document.getElementById('authTabs');
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const alertEl = document.getElementById('authAlert');
  const headingEl = document.getElementById('authHeading');
  const subEl = document.getElementById('authSub');
  const classCodeWrap = document.getElementById('classCodeWrap');
  const classCodeInput = document.getElementById('signupCode');

  function showAlert(msg, type = 'error') {
    alertEl.className = `alert show alert-${type}`;
    alertEl.textContent = msg;
  }

  function clearAlert() {
    alertEl.className = 'alert';
    alertEl.textContent = '';
  }

  function setMode(nextMode) {
    mode = nextMode;
    clearAlert();
    const isSignup = mode === 'signup';
    tabsEl.setAttribute('data-index', isSignup ? '1' : '0');
    tabsEl.querySelectorAll('.seg-btn').forEach(btn => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    loginForm.hidden = isSignup;
    signupForm.hidden = !isSignup;
    headingEl.textContent = isSignup ? 'إنشاء حساب جديد' : 'أهلاً بك في سِرب';
    subEl.textContent = isSignup
      ? 'أنشئ حسابك كطالب وأدخل كود الشعبة للبدء فوراً'
      : 'سجّل دخولك بإيميلك وكلمة المرور للوصول إلى شعبتك';
  }

  function setRole(role) {
    selectedRole = role;
    document.querySelectorAll('.role-card').forEach(card => {
      const active = card.dataset.role === role;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', String(active));
    });
    classCodeWrap.hidden = role !== 'student';
  }

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-pass]').forEach(btn => {
      const input = document.getElementById(btn.dataset.togglePass);
      if (!input) return;
      btn.innerHTML = AppUI.ICONS.eye;
      btn.addEventListener('click', () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.innerHTML = show ? AppUI.ICONS.eyeOff : AppUI.ICONS.eye;
        btn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      });
    });
  }

  // ─── التوجيه المركزي حسب الدور ───
  // يدعم: student → student.html | teacher → admin.html
  //        admin/quality_officer → admin-center.html
  async function redirectByProfile() {
    const profile = await api.getProfile();
    if (!profile) return false;
    const target = (typeof window.homeForRole === 'function')
      ? window.homeForRole(profile.role)
      : (profile.role === 'teacher' ? './admin.html' : './student.html');
    location.href = target;
    return true;
  }

  function setBtnLoading(btn, loading, idleText, loadingText) {
    btn.disabled = loading;
    btn.innerHTML = loading
      ? `<span style="width:16px;height:16px;border:2.5px solid rgba(255,255,255,0.35);border-top-color:#fff;border-radius:50%;display:inline-block;animation:spin 0.7s linear infinite;"></span><span>${loadingText}</span>`
      : `<span>${idleText}</span>`;
  }

  tabsEl?.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  document.querySelectorAll('.role-card').forEach(card => {
    card.addEventListener('click', () => setRole(card.dataset.role));
  });

  classCodeInput?.addEventListener('input', () => {
    classCodeInput.value = classCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });

  loginForm?.addEventListener('submit', async e => {
    e.preventDefault();
    clearAlert();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!email || !password) {
      showAlert('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }
    const submitBtn = document.getElementById('loginSubmit');
    setBtnLoading(submitBtn, true, 'دخول إلى المنصة', 'جارٍ التحقق...');
    try {
      await api.signIn({ email, password });
      const redirected = await redirectByProfile();
      if (!redirected) {
        showAlert('تم الدخول لكن لم يتم العثور على ملفك الشخصي — تواصل مع المعلم.');
        setBtnLoading(submitBtn, false, 'دخول إلى المنصة', '');
      }
    } catch (err) {
      showAlert(api.translateAuthError(err));
      setBtnLoading(submitBtn, false, 'دخول إلى المنصة', '');
    }
  });

  signupForm?.addEventListener('submit', async e => {
    e.preventDefault();
    clearAlert();
    const fullName = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;
    const classCode = classCodeInput.value.trim().toUpperCase();

    if (fullName.length < 2) {
      showAlert('يرجى كتابة الاسم الكامل.');
      return;
    }
    if (!classCode) {
      showAlert('يرجى إدخال كود الشعبة للانضمام.');
      return;
    }
    if (!email || !email.includes('@')) {
      showAlert('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 6) {
      showAlert('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }

    const submitBtn = document.getElementById('signupSubmit');
    setBtnLoading(submitBtn, true, 'إنشاء الحساب والمتابعة', 'جارٍ إنشاء الحساب...');
    try {
      const res = await api.signUp({ email, password, fullName, role: 'student', classCode });
      let hasSession = !!res?.session;
      if (!hasSession) {
        try {
          await api.signIn({ email, password });
          hasSession = true;
        } catch {}
      }
      if (hasSession) {
        AppUI.toast('تم إنشاء حسابك بنجاح! أهلاً بك', 'success');
        const redirected = await redirectByProfile();
        if (!redirected) {
          // احتياط أخير: التوجيه الافتراضي للطالب
          location.href = (typeof window.homeForRole === 'function')
            ? window.homeForRole('student')
            : './student.html';
        }
      } else {
        showAlert('تم إنشاء الحساب بنجاح — إذا ظهر طلب تأكيد إيميل عطّل Confirm Email من إعدادات Supabase.', 'success');
        setBtnLoading(submitBtn, false, 'إنشاء الحساب والمتابعة', '');
      }
    } catch (err) {
      showAlert(api.translateAuthError(err));
      setBtnLoading(submitBtn, false, 'إنشاء الحساب والمتابعة', '');
    }
  });

  initPasswordToggles();

  // إن كان المستخدم مسجلاً دخوله مسبقاً، نوجّهه فوراً للوحته
  (async () => {
    try {
      await redirectByProfile();
    } catch {}
  })();
})();

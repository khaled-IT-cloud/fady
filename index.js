// index.js — فحص جلسة مسجّلة مسبقاً بلطف بدون إجبار الزائر على المغادرة
(function () {
  async function checkExistingSession() {
    try {
      if (typeof api === 'undefined') return;
      const profile = await api.getProfile();
      if (!profile) return;
      const banner = document.getElementById('sessionBanner');
      const nameEl = document.getElementById('sessionName');
      const roleEl = document.getElementById('sessionRole');
      const linkEl = document.getElementById('sessionLink');
      if (!banner || !linkEl) return;

      const isTeacher = profile.role === 'teacher';
      nameEl.textContent = `مرحباً ${profile.full_name || ''}`;
      roleEl.textContent = isTeacher ? 'مسجّل دخول بحساب المعلم' : 'مسجّل دخول بحساب الطالب';
      linkEl.href = isTeacher ? './admin.html' : './student.html';
      linkEl.textContent = isTeacher ? 'فتح لوحة المعلم' : 'فتح واجهة الطالب';
      banner.classList.add('visible');
    } catch {
      // الزائر غير مسجل أو أوفلاين — نعرض الصفحة الترحيبية بشكل طبيعي
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkExistingSession);
  } else {
    checkExistingSession();
  }
})();

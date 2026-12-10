// ═══════════════════════════════════════════════════════════
// supabase.js — تهيئة العميل + دوال مساعدة + محادثات فورية
// متوافق 100% مع قاعدة بيانات Supabase الحالية (Powered by SIRB · سِرب)
// ═══════════════════════════════════════════════════════════

// ⚠️ استبدل القيمتين بمعلومات مشروعك من Settings → API (مربوط جاهز بمشروعك الحالي)
const SUPABASE_URL = 'https://roikpeuqdilrpexagigw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nLmHwNG9k0W3Ga1hXItBng_Y3i6n0_y';

// تحميل مكتبة Supabase من CDN
window.sbReady = new Promise((res, rej) => {
  window.__sbReady = res;
  window.__sbReject = rej;
});

(function loadSupabase() {
  if (window.supabase) {
    window.__sbReady && window.__sbReady();
    return;
  }
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  s.async = true;
  s.onload = () => { window.__sbReady && window.__sbReady(); };
  s.onerror = () => { window.__sbReject && window.__sbReject(new Error('تعذر تحميل مكتبة الاتصال بالخادم — تحقق من اتصال الإنترنت')); };
  document.head.appendChild(s);
})();

async function getSB() {
  await window.sbReady;
  if (!window.__sbClient) {
    window.__sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  return window.__sbClient;
}

// ─── أدوات مساعدة (محفوظة بالكامل للتوافق التام) ───
const MAX_SIZE = 30 * 1024 * 1024;
const ALLOWED = [
  'application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip', 'text/plain'
];

function getFileContentType(file) {
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.doc')) return 'application/msword';
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
  if (name.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (name.endsWith('.zip')) return 'application/zip';
  if (name.endsWith('.txt')) return 'text/plain';
  if (file?.type) return file.type;
  return 'application/octet-stream';
}

async function uploadStorageObject(sb, path, file) {
  const contentType = getFileContentType(file);
  let result = await sb.storage.from('submissions').upload(path, file, {
    contentType,
    upsert: false
  });
  if (result.error && contentType !== 'application/octet-stream') {
    const code = String(result.error.statusCode || '').toLower();
    if (code === '400' || code === '415') {
      result = await sb.storage.from('submissions').upload(path, file, {
        contentType: 'application/octet-stream',
        upsert: false
      });
    }
  }
  return result;
}

function fileIcon(type, name) {
  const t = (type || '').toLowerCase(), n = (name || '').toLowerCase();
  if (t.includes('pdf') || n.endsWith('.pdf')) return { label: 'PDF', color: '#b3402e' };
  if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(n)) return { label: 'IMG', color: '#0f5e54' };
  if (t.includes('word') || /\.(docx?|rtf)$/.test(n)) return { label: 'DOC', color: '#1e5fa8' };
  if (t.includes('presentation') || t.includes('powerpoint') || /\.pptx?$/.test(n)) return { label: 'PPT', color: '#c65324' };
  if (t.includes('zip') || /\.(zip|rar|7z)$/.test(n)) return { label: 'ZIP', color: '#8a5a1e' };
  return { label: 'FILE', color: '#5c6f69' };
}

function isImageFile(type, name) {
  const t = (type || '').toLowerCase(), n = (name || '').toLowerCase();
  return t.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(n);
}

function humanSize(b) {
  if (!b) return '0';
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1024 / 1024).toFixed(2) + ' MB';
}

function validateFile(f) {
  if (f.size > MAX_SIZE) return `الملف "${f.name}" أكبر من ${MAX_SIZE / 1024 / 1024}MB`;
  if (f.type && !ALLOWED.includes(f.type) && !f.name.match(/\.(pdf|png|jpe?g|webp|docx?|pptx?|zip|txt)$/i)) {
    return `نوع الملف "${f.name}" غير مدعوم`;
  }
  return null;
}

const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = t => {
  if (!t) return '';
  try {
    return new Date(t).toLocaleString('ar-JO', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(t);
  }
};
const isOpen = t => !t.closed && new Date(t.deadline) > new Date();
const isSoon = t => isOpen(t) && (new Date(t.deadline) - Date.now()) < 24 * 3600 * 1000;
const left = t => {
  const diff = new Date(t) - Date.now();
  if (diff <= 0) return 'انتهى الموعد';
  const m = Math.max(1, Math.floor(diff / 6e4));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (d > 0) return 'باقي ' + d + ' يوم' + (h ? ' و' + h + ' ساعة' : '');
  if (h > 0) return 'باقي ' + h + ' ساعة' + (mins ? ' و' + mins + ' د' : '');
  return 'باقي ' + mins + ' دقيقة';
};
const stLabel = st => ({
  pending: 'بانتظار التقييم',
  u: 'U · رسوب',
  p: 'P · نجاح',
  m: 'M · تفوق',
  d: 'D · امتياز',
  accepted: 'P · نجاح',
  rejected: 'U · رسوب',
  reviewed: 'تمت المراجعة'
}[String(st || 'pending').toLowerCase()] || 'بانتظار التقييم');
const stClass = st => ({
  pending: 'pending',
  u: 'u',
  p: 'p',
  m: 'm',
  d: 'd',
  accepted: 'p',
  rejected: 'u',
  reviewed: 'reviewed'
}[String(st || 'pending').toLowerCase()] || 'pending');
const col = n => 'hsl(' + ([...String(n || 'م')].reduce((a, c) => a + c.charCodeAt(0), 0) * 37 % 360) + ' 42% 36%)';

function generateClassCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function translateAuthError(err) {
  const raw = String(err?.message || err || '').trim();
  const low = raw.toLowerCase();
  if (!raw) return 'حدث خطأ غير متوقع، حاول مرة ثانية.';
  if (low.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (low.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولاً قبل تسجيل الدخول.';
  if (low.includes('user already registered') || low.includes('already been registered')) return 'هذا البريد الإلكتروني مسجل مسبقاً — جرّب تسجيل الدخول.';
  if (low.includes('password should be at least') || low.includes('weak_password')) return 'كلمة المرور قصيرة جداً — استخدم 6 أحرف على الأقل.';
  if (low.includes('unable to validate email') || low.includes('invalid email')) return 'صيغة البريد الإلكتروني غير صحيحة.';
  if (low.includes('rate limit') || low.includes('too many requests')) return 'حاولت كثيراً خلال وقت قصير — انتظر دقيقة وجرّب مرة ثانية.';
  if (low.includes('network') || low.includes('failed to fetch')) return 'مشكلة في الاتصال بالإنترنت — تأكد من الشبكة وحاول مجدداً.';
  if (low.includes('class') && (low.includes('code') || low.includes('not found') || low.includes('invalid'))) return 'كود الشعبة غير صحيح — تأكد منه من المعلم.';
  if (low.includes('row-level security') || low.includes('permission denied')) return 'ليس لديك صلاحية تنفيذ هذا الإجراء.';
  if (low.includes('duplicate key') || low.includes('unique')) return 'هذه القيمة مستخدمة مسبقاً — جرّب قيمة مختلفة.';
  if (low.includes('bucket not found')) return 'حزمة التخزين غير موجودة في Supabase. راجع إعدادات Storage.';
  if (low.includes('object not found')) return 'الملف غير موجود في التخزين. أعد رفعه من جديد.';
  if (low.includes('mime') || low.includes('unsupported') || low.includes('content type')) return 'صيغة الملف غير مسموح بها في إعدادات التخزين.';
  return raw;
}

// ═══════════════════════════════════════════════════════════
// دوال التوجيه حسب الدور (مضافة لدعم مدير المركز وضابط الجودة)
// ═══════════════════════════════════════════════════════════
function homeForRole(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'teacher') return './admin.html';
  if (r === 'student') return './student.html';
  if (r === 'admin' || r === 'quality_officer') return './admin-center.html';
  return './auth.html';
}

function isAdminRole(role) {
  const r = String(role || '').toLowerCase();
  return r === 'admin' || r === 'quality_officer';
}

// ═══════════════════════════════════════════════════════════
// API — يغلف كل استعلامات Supabase
// ═══════════════════════════════════════════════════════════
const api = {
  translateAuthError,
  generateClassCode,
  homeForRole,
  isAdminRole,

  // ─── Auth ───
  async signUp({ email, password, fullName, role, classCode }) {
    const sb = await getSB();
    const meta = { full_name: fullName, role };
    if (classCode) meta.class_code = classCode.trim().toUpperCase();
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: meta } });
    if (error) throw error;
    return data;
  },
  async signIn({ email, password }) {
    const sb = await getSB();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signOut() {
    const sb = await getSB();
    await sb.auth.signOut();
  },
  async getUser() {
    const sb = await getSB();
    const { data: { user } } = await sb.auth.getUser();
    return user;
  },
  async getProfile() {
    const sb = await getSB();
    const user = await this.getUser();
    if (!user) return null;
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).single();
    if (error) return null;
    return data;
  },

  // ─── requireAuth (معدّل: يدعم admin و quality_officer) ───
  async requireAuth(expectedRole) {
    const profile = await this.getProfile();
    if (!profile) { location.href = './auth.html'; return null; }

    const allowed = {
      teacher: ['teacher'],
      student: ['student'],
      admin: ['admin', 'quality_officer'],
      quality_officer: ['quality_officer', 'admin']
    };

    if (expectedRole) {
      const roles = allowed[expectedRole] || [expectedRole];
      if (!roles.includes(profile.role)) {
        location.href = homeForRole(profile.role);
        return null;
      }
    }
    return profile;
  },

  // ─── Classes (المعلم + مساعدة الطالب + المدير) ───
  async getClasses() {
    const sb = await getSB();
    const { data, error } = await sb.from('classes').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async getMyClass(classId) {
    if (!classId) return null;
    const sb = await getSB();
    const { data, error } = await sb.from('classes').select('*').eq('id', classId).maybeSingle();
    if (error) return null;
    return data || null;
  },
  async getTeacherForMyClass() {
    const sb = await getSB();
    const profile = await this.getProfile();
    if (!profile) return null;
    let teacherId = null;
    let classInfo = null;

    if (profile.class_id) {
      const { data: cls } = await sb.from('classes').select('id, name, code, teacher_id').eq('id', profile.class_id).maybeSingle();
      if (cls) {
        classInfo = cls;
        teacherId = cls.teacher_id || null;
      }
    }

    if (!teacherId) {
      const { data: tasks } = await sb.from('tasks').select('teacher_id').is('deleted_at', null).limit(1);
      if (tasks && tasks.length && tasks[0].teacher_id) {
        teacherId = tasks[0].teacher_id;
      }
    }

    if (teacherId) {
      const { data: teacher } = await sb.from('profiles').select('id, full_name, role').eq('id', teacherId).maybeSingle();
      if (teacher) return { ...teacher, class_name: classInfo?.name || '' };
      return { id: teacherId, full_name: 'معلم الشعبة', role: 'teacher', class_name: classInfo?.name || '' };
    }

    const { data: anyTeacher } = await sb.from('profiles').select('id, full_name, role').eq('role', 'teacher').limit(1);
    if (anyTeacher && anyTeacher.length) {
      return { ...anyTeacher[0], class_name: classInfo?.name || '' };
    }
    return null;
  },
  async saveClass(c) {
    const sb = await getSB();
    const user = await this.getUser();
    const row = { name: c.name, code: c.code, teacher_id: user.id };
    if (c.id) {
      const { data, error } = await sb.from('classes').update({ name: c.name, code: c.code }).eq('id', c.id).select().single();
      if (error) throw error;
      return data;
    } else {
      const { data, error } = await sb.from('classes').insert(row).select().single();
      if (error) throw error;
      return data;
    }
  },
  async deleteClass(id) {
    const sb = await getSB();
    const { error } = await sb.from('classes').delete().eq('id', id);
    if (error) throw error;
  },
  async classCodeExists(code, exceptId) {
    const sb = await getSB();
    let q = sb.from('classes').select('id').eq('code', code);
    if (exceptId) q = q.neq('id', exceptId);
    const { data, error } = await q;
    if (error) throw error;
    return data && data.length > 0;
  },

  // ─── Tasks ───
  async getTasks() {
    const sb = await getSB();
    let res = await sb.from('tasks').select('*, task_files(*)').is('deleted_at', null).order('created_at', { ascending: false });
    if (res.error) {
      res = await sb.from('tasks').select('*').is('deleted_at', null).order('created_at', { ascending: false });
      if (res.error) throw res.error;
      return (res.data || []).map(x => ({ ...x, task_files: [] }));
    }
    return res.data || [];
  },
  async saveTask(t) {
    const sb = await getSB();
    const user = await this.getUser();
    const row = {
      title: t.title, description: t.desc || '', deadline: t.deadline,
      class_id: t.classId || null, closed: !!t.closed
    };
    let saved;
    if (t.id) {
      const { data, error } = await sb.from('tasks').update(row).eq('id', t.id).select().single();
      if (error) throw error;
      saved = data;
    } else {
      const { data, error } = await sb.from('tasks').insert({ ...row, teacher_id: user.id }).select().single();
      if (error) throw error;
      saved = data;
    }
    if (Array.isArray(t.files) && t.files.length) {
      for (const f of t.files) {
        const safeName = f.name.replace(/[^\w.\-]/g, '_');
        const path = `tasks/${saved.id}/${Date.now()}_${safeName}`;
        const { error: upErr } = await uploadStorageObject(sb, path, f);
        if (upErr) throw upErr;
        const { error: tfErr } = await sb.from('task_files').insert({
          task_id: saved.id,
          file_path: path,
          file_name: f.name,
          file_size: f.size,
          file_type: f.type || 'application/octet-stream'
        });
        if (tfErr) throw tfErr;
      }
    }
    return saved;
  },
  async deleteTaskFile(fileId, filePath) {
    const sb = await getSB();
    if (filePath) {
      try { await sb.storage.from('submissions').remove([filePath]); } catch {}
    }
    const { error } = await sb.from('task_files').delete().eq('id', fileId);
    if (error) throw error;
  },
  async deleteTask(id) {
    const sb = await getSB();
    const { error } = await sb.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },

  // ─── Submissions ───
  async getSubmissionsForTeacher() {
    const sb = await getSB();
    let res = await sb.from('submissions').select('*, submission_files(*), submission_feedback_files(*)').order('submitted_at', { ascending: false });
    if (res.error) {
      res = await sb.from('submissions').select('*, submission_files(*)').order('submitted_at', { ascending: false });
      if (res.error) throw res.error;
      return (res.data || []).map(x => ({ ...x, submission_feedback_files: [] }));
    }
    return res.data || [];
  },
  async getMySubmissions() {
    const sb = await getSB();
    const user = await this.getUser();
    let res = await sb.from('submissions').select('*, submission_files(*), submission_feedback_files(*)').eq('student_id', user.id).order('submitted_at', { ascending: false });
    if (res.error) {
      res = await sb.from('submissions').select('*, submission_files(*)').eq('student_id', user.id).order('submitted_at', { ascending: false });
      if (res.error) throw res.error;
      return (res.data || []).map(x => ({ ...x, submission_feedback_files: [] }));
    }
    return res.data || [];
  },
  async submitWork({ taskId, classId, files, note }) {
    const sb = await getSB();
    const user = await this.getUser();
    const { data: sub, error: subErr } = await sb.from('submissions').insert({
      task_id: taskId, student_id: user.id, class_id: classId, note: note || '', status: 'pending'
    }).select().single();
    if (subErr) throw subErr;

    const uploaded = [];
    try {
      for (const f of files) {
        const path = `${user.id}/${taskId}/${Date.now()}_${f.name.replace(/[^\w.\-]/g, '_')}`;
        const { error: upErr } = await uploadStorageObject(sb, path, f);
        if (upErr) throw upErr;
        uploaded.push(path);
        const { error: fileErr } = await sb.from('submission_files').insert({
          submission_id: sub.id, file_path: path, file_name: f.name, file_size: f.size, file_type: f.type || 'application/octet-stream'
        });
        if (fileErr) throw fileErr;
      }
    } catch (e) {
      for (const p of uploaded) { try { await sb.storage.from('submissions').remove([p]); } catch {} }
      try { await sb.from('submissions').delete().eq('id', sub.id); } catch {}
      throw e;
    }
    return sub;
  },
  async updateSubmissionStatus(id, status, teacherNote, feedbackFiles = []) {
    const sb = await getSB();
    const { data, error } = await sb.from('submissions').update({ status, teacher_note: teacherNote || null }).eq('id', id).select().single();
    if (error) throw error;
    if (Array.isArray(feedbackFiles) && feedbackFiles.length) {
      for (const f of feedbackFiles) {
        const safeName = f.name.replace(/[^\w.\-]/g, '_');
        const path = `feedback/${id}/${Date.now()}_${safeName}`;
        const { error: upErr } = await uploadStorageObject(sb, path, f);
        if (upErr) throw upErr;
        const { error: ffErr } = await sb.from('submission_feedback_files').insert({
          submission_id: id,
          file_path: path,
          file_name: f.name,
          file_size: f.size,
          file_type: f.type || 'application/octet-stream'
        });
        if (ffErr) throw ffErr;
      }
    }
    return data;
  },
  async deleteFeedbackFile(fileId, filePath) {
    const sb = await getSB();
    if (filePath) {
      try { await sb.storage.from('submissions').remove([filePath]); } catch {}
    }
    const { error } = await sb.from('submission_feedback_files').delete().eq('id', fileId);
    if (error) throw error;
  },
  async deleteSubmission(id, filePaths = []) {
    const sb = await getSB();
    if (Array.isArray(filePaths) && filePaths.length) {
      try { await sb.storage.from('submissions').remove(filePaths); } catch {}
    }
    try { await sb.from('submission_feedback_files').delete().eq('submission_id', id); } catch {}
    try { await sb.from('submission_files').delete().eq('submission_id', id); } catch {}
    const { error } = await sb.from('submissions').delete().eq('id', id);
    if (error) throw error;
  },
  async getFileUrl(path) {
    const sb = await getSB();
    const { data, error } = await sb.storage.from('submissions').createSignedUrl(path, 3600);
    if (!error && data?.signedUrl) return data.signedUrl;

    const publicUrl = sb.storage.from('submissions').getPublicUrl(path)?.data?.publicUrl;
    if (publicUrl) {
      try {
        const probe = await fetch(publicUrl, { method: 'HEAD' });
        if (probe.ok) return publicUrl;
      } catch {}
    }
    throw error || new Error('Object not found');
  },
  async getStudentsInMyClasses() {
    const sb = await getSB();
    const { data, error } = await sb.from('profiles').select('id, full_name, class_id, role').eq('role', 'student');
    if (error) throw error;
    return data || [];
  },

  // ═══════════════════════════════════════════════════════════
  // دوال مدير المركز / ضابط الجودة (مضافة جديدة)
  // ═══════════════════════════════════════════════════════════

  // جلب جميع المعلمين (للمدير)
  async getAllTeachers() {
    const sb = await getSB();
    const { data, error } = await sb.from('profiles')
      .select('id, full_name, role, created_at')
      .eq('role', 'teacher')
      .order('full_name', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  // جلب جميع الطلاب (للمدير)
  async getAllStudents() {
    const sb = await getSB();
    const { data, error } = await sb.from('profiles')
      .select('id, full_name, role, class_id, created_at')
      .eq('role', 'student')
      .order('full_name', { ascending: true });
    if (error) throw error;
    return data || [];
  },

  // جلب جميع الملفات الشخصية للأدوار الإدارية (مفيد لعدّ المعلمين والطلاب)
  async getAllProfiles() {
    const sb = await getSB();
    const { data, error } = await sb.from('profiles')
      .select('id, full_name, role, class_id, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  // إحصائيات سريعة للمدير (تقليل الاستعلامات المتعددة)
  async getCenterStats() {
    const sb = await getSB();
    const [classes, tasks, subs, profiles] = await Promise.all([
      sb.from('classes').select('id, name, teacher_id'),
      sb.from('tasks').select('id, class_id, deadline, closed'),
      sb.from('submissions').select('id, student_id, task_id, class_id, status, submitted_at'),
      sb.from('profiles').select('id, full_name, role, class_id')
    ]);
    if (classes.error) throw classes.error;
    if (tasks.error) throw tasks.error;
    if (subs.error) throw subs.error;
    if (profiles.error) throw profiles.error;

    return {
      classes: classes.data || [],
      tasks: tasks.data || [],
      submissions: subs.data || [],
      profiles: profiles.data || []
    };
  },

  // ═══════════════════════════════════════════════════════════
  // دوال المحادثة (Chat) والمرفقات + التحديث الحي
  // ═══════════════════════════════════════════════════════════
  async getMessages(otherUserId) {
    const sb = await getSB();
    const user = await this.getUser();
    const { data, error } = await sb.from('messages')
      .select('*, message_files(*)')
      .or(`and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  },
  async sendMessage({ receiverId, content, files }) {
    const sb = await getSB();
    const user = await this.getUser();

    const { data: msg, error: msgErr } = await sb.from('messages').insert({
      sender_id: user.id,
      receiver_id: receiverId,
      content: content || ''
    }).select().single();
    if (msgErr) throw msgErr;

    if (files && files.length) {
      for (const f of files) {
        const path = `chat/${user.id}/${msg.id}/${Date.now()}_${f.name.replace(/[^\w.\-]/g, '_')}`;
        const { error: upErr } = await uploadStorageObject(sb, path, f);
        if (upErr) throw upErr;

        await sb.from('message_files').insert({
          message_id: msg.id,
          file_path: path,
          file_name: f.name,
          file_size: f.size,
          file_type: f.type || 'application/octet-stream'
        });
      }
    }
    return msg;
  },
  subscribeChat(otherUserId, onUpdate) {
    let active = true;
    let channel = null;
    let pollTimer = null;

    const trigger = () => {
      if (!active || document.hidden) return;
      try { onUpdate(); } catch {}
    };

    (async () => {
      try {
        const sb = await getSB();
        const user = await this.getUser();
        if (!active || !user || !sb.channel) return;
        channel = sb
          .channel(`chat-${user.id}-${otherUserId}-${Date.now()}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
            const m = payload?.new;
            if (!m) return;
            const relevant =
              (m.sender_id === user.id && m.receiver_id === otherUserId) ||
              (m.sender_id === otherUserId && m.receiver_id === user.id);
            if (relevant) trigger();
          })
          .subscribe();
      } catch {
        // Fallback polling below handles environments without Realtime enabled
      }
    })();

    pollTimer = setInterval(trigger, 6000);

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      if (channel && window.__sbClient?.removeChannel) {
        try { window.__sbClient.removeChannel(channel); } catch {}
      }
    };
  }
};

// ─── تصدير الدوال المساعدة عالمياً للاستخدام داخل السكربتات ───
window.api = api;
window.homeForRole = homeForRole;
window.isAdminRole = isAdminRole;

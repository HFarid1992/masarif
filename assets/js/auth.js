/* الحساب والصلاحيات — Supabase Auth بدون أي مكتبات
   ------------------------------------------------------------
   • لو التطبيق مش متظبط على Supabase: مفيش تسجيل دخول، وانت المالك على جهازك.
   • لو متظبط: لازم تسجيل دخول بإيميل وباسورد.
   • صلاحيات كل عضو في صف app_members.perms، والسيرفر هو اللي بينفّذها:
       - العضو بياخد نسخة منقّحة من البيانات (app_state_for_me).
       - أي كتابة بتبعت عمليات، والسيرفر بيراجعها (apply_ops).
     الواجهة بتخفي الأزرار كمان، بس المنع الحقيقي على القاعدة.
*/
(function () {
  'use strict';

  var SKEY = 'masarif.auth.v1';       // جلسة الدخول (مفتاح منفصل عن مفتاح البيانات)
  var mem = {};

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  function parse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  function cfg() { return (window.Store && Store.config) ? Store.config() : {}; }
  function base() {
    var c = cfg();
    return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: c.supabaseAnonKey || '', row: c.rowId || '' };
  }
  function configured() { var b = base(); return !!(b.url && b.key); }

  var session = null;   // { access_token, refresh_token, expires_at, user:{email,id} }
  var member = null;    // { email, role, perms }

  /* ---------- الصلاحيات ---------- */
  var ALL = {
    tx_expense: true, tx_income: true, tx_transfer: true, tx_loan: true,
    accounts: true, cards: true, reports: true,
    add_txn: true, edit_txn: true, delete_txn: true,
    edit_accounts: true, edit_cards: true, add_categories: true,
    log: true, budgets: true
  };
  var NONE = {
    tx_expense: false, tx_income: false, tx_transfer: false, tx_loan: false,
    accounts: false, cards: false, reports: false,
    add_txn: false, edit_txn: false, delete_txn: false,
    edit_accounts: false, edit_cards: false, add_categories: false,
    log: false, budgets: false
  };

  function effective(role, raw) {
    if (role === 'owner') return ALL;
    if (role !== 'member') return NONE;
    var p = raw || {};
    var out = {
      tx_expense: !!p.tx_expense,
      tx_income: !!p.tx_income,
      tx_transfer: !!p.tx_transfer,
      tx_loan: !!p.tx_loan,
      cards: !!p.cards,
      reports: !!p.reports,
      add_txn: !!p.add_txn,
      edit_txn: !!p.edit_txn,
      delete_txn: !!p.delete_txn,
      edit_accounts: !!p.edit_accounts,
      edit_cards: !!p.edit_cards,
      add_categories: !!p.add_categories,
      log: false,
      budgets: false
    };
    /* الأرصدة بتفضح الدخل: مفيش حسابات من غير صلاحية الدخل */
    out.accounts = !!p.accounts && out.tx_income;
    return out;
  }

  /* ---------- ترجمة أخطاء Supabase للعربي ---------- */
  function arError(j, status) {
    var raw = (j && (j.error_description || j.msg || j.message || j.error)) || '';
    var s = String(raw).toLowerCase();
    if (s.indexOf('invalid login') > -1 || s.indexOf('invalid_grant') > -1) return 'الإيميل أو الباسورد غلط.';
    if (s.indexOf('email not confirmed') > -1) return 'لازم تأكد إيميلك الأول — افتح الرسالة اللي وصلتك واضغط الرابط.';
    if (s.indexOf('already registered') > -1 || s.indexOf('already been registered') > -1) return 'الإيميل ده متسجل قبل كده — سجّل دخول.';
    if (s.indexOf('password') > -1 && s.indexOf('6') > -1) return 'الباسورد لازم 6 حروف أو أرقام على الأقل.';
    if (s.indexOf('unable to validate email') > -1 || s.indexOf('invalid email') > -1) return 'الإيميل مش صحيح.';
    if (status === 429) return 'محاولات كتير في وقت قصير — استنى دقيقة وجرّب تاني.';
    if (status === 0) return 'مش قادر أوصل للسيرفر — اتأكد من النت.';
    return raw || ('حصل خطأ (' + status + ')');
  }

  function jfetch(url, opts) {
    return fetch(url, opts).then(function (r) {
      return r.text().then(function (t) {
        var j = parse(t);
        if (!r.ok) { var e = new Error(arError(j, r.status)); e.status = r.status; e.body = j; throw e; }
        return j == null ? {} : j;
      });
    }).catch(function (e) {
      if (e && e.status) throw e;
      throw new Error('مش قادر أوصل للسيرفر — اتأكد من النت.');
    });
  }

  function setSession(j) {
    if (!j || !j.access_token) { session = null; lsDel(SKEY); return null; }
    session = {
      access_token: j.access_token,
      refresh_token: j.refresh_token || (session && session.refresh_token) || '',
      expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000,
      user: j.user || (session && session.user) || null
    };
    lsSet(SKEY, JSON.stringify(session));
    return session;
  }
  function clearSession() { session = null; member = null; lsDel(SKEY); }

  function headers(extra) {
    var b = base();
    var h = { 'apikey': b.key, 'Content-Type': 'application/json' };
    if (session && session.access_token) h['Authorization'] = 'Bearer ' + session.access_token;
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }

  /* ---------- Auth ---------- */
  function tokenCall(path, body) {
    var b = base();
    return jfetch(b.url + '/auth/v1/' + path, {
      method: 'POST',
      headers: { 'apikey': b.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
  }

  function refresh() {
    if (!session || !session.refresh_token) return Promise.reject(new Error('no session'));
    return tokenCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token })
      .then(function (j) { setSession(j); return session; });
  }

  function getUser() {
    var b = base();
    return jfetch(b.url + '/auth/v1/user', { headers: headers() });
  }

  function signIn(email, password) {
    return tokenCall('token?grant_type=password', { email: String(email || '').trim(), password: password })
      .then(function (j) { setSession(j); return session; });
  }

  function signUp(email, password) {
    return tokenCall('signup', { email: String(email || '').trim(), password: password })
      .then(function (j) {
        if (j && j.access_token) { setSession(j); return { signedIn: true }; }
        return { signedIn: false };
      });
  }

  /* ---------- استعادة كلمة السر ----------
     • recover: سوبابيز بيبعت لينك على الإيميل (نفس الرد سواء الإيميل موجود أو لأ).
     • الرابط بيرجع بـ access_token في الهاش ونوعه recovery — بنفتح بيه جلسة ونخليه يحدد باسورد جديد.
  */
  function recover(email) {
    /* redirect_to هو صفحة الرجوع بس — الرسالة نفسها بتروح على إيميل الحساب المسجل عند سوبابيز.
       لو العنوان ده مش في Redirect URLs في إعدادات المشروع، سوبابيز بيتجاهله ويستخدم Site URL. */
    var back = '';
    try { back = location.origin + location.pathname; } catch (e) {}
    var body = { email: String(email || '').trim() };
    if (back) body.redirect_to = back;
    return tokenCall('recover', body);
  }

  /* إرسال رابط إعادة تعيين الباسورد لإيميل (المستخدم هو اللي بيحط الباسورد الجديد) */
  function sendReset(email) {
    return recover(email);
  }

  /* التحقق من باسورد المستخدم الحالي قبل تغييره (بدون أي إيميل) */
  function verifyPassword(currentPass) {
    var em = myEmail();
    if (!em) return Promise.reject(new Error('مفيش جلسة دخول.'));
    return signIn(em, currentPass);
  }

  function updatePassword(newPass) {
    var b = base();
    return jfetch(b.url + '/auth/v1/user', {
      method: 'PUT',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ password: newPass })
    });
  }

  /* بيقرا هاش رابط الاستعادة:
     • رجع {ok:true} لو اللينك سليم وفتحنا بيه جلسة
     • رجع {stale:true} لو اللينك منتهي/اتستخدم قبل كده (سوبابيز بيرجع error في الهاش)
     • رجع null لو مفيش أي حاجة تخص الاستعادة في العنوان
     اللينك في سوبابيز بيتستخدم مرة واحدة وبينتهي (ساعة افتراضيًا). */
  function recoveryFromUrl() {
    var h = String(location.hash || '');
    if (!h || h.length < 2) return null;
    var q = {};
    h.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    var isRecovery = (q.type === 'recovery') || (q.error_code === 'otp_expired') || (q.error && String(q.type || '') === 'recovery') || (q.error && /recovery|otp/i.test(String(q.error_code || '') + ' ' + String(q.error)));
    if (!isRecovery) return null;
    var strip = function () { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} };
    if (q.error || q.error_code) { strip(); return { stale: true, code: q.error_code || q.error || '' }; }
    if (!q.access_token) { strip(); return { stale: true, code: 'missing_token' }; }
    setSession({ access_token: q.access_token, refresh_token: q.refresh_token || '', expires_in: q.expires_in, user: { email: q.email || '' } });
    strip();
    return { ok: true };
  }

  /* مين صاحب الجلسة الحالية — بيستخدم في شاشة الباسورد الجديد عشان نعرض الحساب */
  function whoami() {
    var b = base();
    if (!configured() || !session) return Promise.resolve('');
    return jfetch(b.url + '/auth/v1/user', { headers: headers() }).then(function (u) {
      var em = (u && u.email) ? String(u.email).toLowerCase() : '';
      if (em && session) { session.user = session.user || {}; session.user.email = em; setSession(session); }
      return em;
    }).catch(function () { return ''; });
  }

  function signOut() {
    var b = base();
    var done = function () { clearSession(); };
    if (!configured() || !session) { done(); return Promise.resolve(); }
    return fetch(b.url + '/auth/v1/logout', { method: 'POST', headers: headers() })
      .catch(function () {})
      .then(done);
  }

  /* ---------- العضوية ---------- */
  function myEmail() { return (session && session.user && session.user.email) ? String(session.user.email).toLowerCase() : ''; }

  function fetchMember() {
    var b = base(), em = myEmail();
    if (!em) return Promise.resolve(null);
    return jfetch(b.url + '/rest/v1/app_members?select=role,perms&email=eq.' + encodeURIComponent(em), { headers: headers() })
      .then(function (rows) { return (rows && rows.length) ? rows[0] : null; });
  }

  function isOwnerNow() { return !configured() || !!(member && member.role === 'owner'); }

  /* ---------- قراءة وكتابة البيانات ---------- */
  function loadState(rowId) {
    var b = base();
    if (isOwnerNow()) {
      return jfetch(b.url + '/rest/v1/app_state?id=eq.' + encodeURIComponent(rowId) + '&select=data,updated_at', { headers: headers() })
        .then(function (rows) {
          if (!rows || !rows.length) return null;
          var d = rows[0].data;
          if (d && typeof d === 'object' && d.__json) return parse(d.__json);
          return d || null;
        });
    }
    return jfetch(b.url + '/rest/v1/rpc/app_state_for_me', {
      method: 'POST', headers: headers(), body: JSON.stringify({ p_row: rowId })
    }).then(function (d) { return d || null; });
  }

  function saveState(rowId, db) {
    var b = base();
    if (isOwnerNow()) {
      var row = { id: rowId, data: db, updated_at: new Date().toISOString(), owner_email: myEmail() };
      return fetch(b.url + '/rest/v1/app_state', {
        method: 'POST',
        headers: headers({ 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify([row])
      }).then(function (r) {
        if (r.ok) return true;
        return r.text().then(function (t) {
          if (r.status === 401 || r.status === 403) throw new Error('مش مسموح بالحفظ — حسابك للاطلاع فقط.');
          throw new Error('Supabase: ' + r.status + ' ' + t.slice(0, 160));
        });
      });
    }
    return Promise.reject(new Error('العضو مش بيكتب المستند كله — الكتابة بعمليات.'));
  }

  /* كل عملية بترجع النسخة المفلترة الجديدة، أو خطأ مترجم */
  var OP_ERROR = {
    read_only: 'حسابك للاطلاع فقط — مفيش تعديل.',
    add_txn: 'مش مسموح لك تضيف حركة.',
    edit_txn: 'مش مسموح لك تعدّل حركة.',
    delete_txn: 'مش مسموح لك تحذف حركة.',
    edit_accounts: 'مش مسموح لك تعدّل الحسابات.',
    edit_cards: 'مش مسموح لك تعدّل الكروت.',
    add_categories: 'مش مسموح لك تضيف أصناف.',
    type: 'نوع الحركة ده مش مسموح لك.',
    collect: 'التحصيل محتاج صلاحية إضافة وتعديل حركة.',
    party: 'مش مسموح لك تعدّل الأطراف.',
    not_found: 'الحركة مش موجودة (ممكن حد حذفها).',
    no_row: 'البيانات مش موجودة على السيرفر.',
    not_member: 'حسابك مش متضاف على التطبيق.',
    unknown_op: 'عملية غير معروفة.'
  };

  function applyOps(rowId, ops) {
    var b = base();
    return jfetch(b.url + '/rest/v1/rpc/apply_ops', {
      method: 'POST', headers: headers(), body: JSON.stringify({ p_row: rowId, p_ops: ops })
    }).then(function (res) {
      if (!res || !res.ok) {
        var code = (res && res.error) || 'unknown_op';
        var err = new Error(OP_ERROR[code] || 'مش مسموح بالعملية دي.');
        err.code = code;
        throw err;
      }
      return res.data;
    });
  }

  /* ---------- الأعضاء (للمالك) ---------- */
  var Members = {
    list: function () {
      var b = base();
      return jfetch(b.url + '/rest/v1/app_members?select=email,role,perms,active,created_at&order=created_at.asc', { headers: headers() })
        .then(function (rows) { return rows || []; });
    },
    add: function (email, perms) {
      var b = base();
      var em = String(email || '').trim().toLowerCase();
      if (!em || em.indexOf('@') < 1) return Promise.reject(new Error('اكتب إيميل صحيح.'));
      return jfetch(b.url + '/rest/v1/app_members', {
        method: 'POST',
        headers: headers({ 'Prefer': 'return=representation' }),
        body: JSON.stringify([{ email: em, role: 'member', perms: perms || {}, added_by: myEmail() }])
      }).catch(function (e) {
        if (e.status === 409) throw new Error('الإيميل ده متضاف بالفعل.');
        throw e;
      });
    },
    setPerms: function (email, perms) {
      var b = base();
      return jfetch(b.url + '/rest/v1/app_members?email=eq.' + encodeURIComponent(String(email).toLowerCase()), {
        method: 'PATCH',
        headers: headers({ 'Prefer': 'return=minimal' }),
        body: JSON.stringify({ perms: perms })
      });
    },
    /* إيقاف/تشغيل وصول مستخدم — السيرفر بيسمح بيها للمالك بس (RLS) */
    setActive: function (email, active) {
      var b = base();
      return jfetch(b.url + '/rest/v1/app_members?email=eq.' + encodeURIComponent(String(email).toLowerCase()), {
        method: 'PATCH',
        headers: headers({ 'Prefer': 'return=minimal' }),
        body: JSON.stringify({ active: !!active })
      });
    },
    remove: function (email) {
      var b = base();
      return jfetch(b.url + '/rest/v1/app_members?email=eq.' + encodeURIComponent(String(email).toLowerCase()), {
        method: 'DELETE',
        headers: headers({ 'Prefer': 'return=minimal' })
      });
    },
    claimOwner: function () {
      var b = base();
      return jfetch(b.url + '/rest/v1/rpc/claim_owner', { method: 'POST', headers: headers(), body: '{}' })
        .then(function (r) { return typeof r === 'string' ? r : (r && r.claim_owner) || ''; });
    }
  };

  /* ---------- استعادة كلمة السر من غير إيميل ----------
     كل حاجة بتم عن طريق دوال السيرفر (supabase/schema-password-reset.sql):
       reset_request  → الموظف بيعمل طلب (من غير تسجيل دخول)
       reset_pending  → قائمة الطلبات (المالك بس — والقاعدة هي اللي بتمنع)
       reset_approve  → الموافقة وتوليد كود 6 أرقام (بيرجع مرة واحدة)
       reset_cancel   → إلغاء طلب
       reset_verify   → التحقق من الكود (للسيرفر بس)
       (والباسورد بيتغيّر في GoTrue عن طريق Edge Function reset-password)
     مفيش أي مفتاح سري في الواجهة، والكود نفسه مش بيتخزن — الهاش بس.
  */
  function rpc(fn, body) {
    var b = base();
    if (!b.url) return Promise.reject(new Error('التطبيق مش متظبط على Supabase.'));
    return jfetch(b.url + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: headers(), body: JSON.stringify(body || {})
    });
  }

  var RESET_ERROR = {
    bad_email: 'اكتب إيميل صحيح.',
    bad_code: 'الكود غلط — راجع الأرقام اللي بعتها لك المالك.',
    expired: 'الكود انتهت صلاحيته — اطلب من المالك كود جديد.',
    locked: 'محاولات كتير غلط على الكود ده — اطلب من المالك كود جديد.',
    no_request: 'مفيش طلب موافق عليه للإيميل ده. اضغط «نسيت كلمة السر» تاني.',
    weak_password: 'الباسورد لازم 6 حروف أو أرقام على الأقل.',
    owner_only: 'الطلبات دي للمالك بس.',
    used: 'الطلب ده اتستخدم قبل كده — اعمل طلب جديد.',
    canceled: 'الطلب ده ملغي — اعمل طلب جديد.',
    not_found: 'الطلب مش موجود.',
    no_auth_user: 'مفيش حساب تسجيل دخول بالإيميل ده.',
    password_update_failed: 'مش قادر أحفظ الباسورد الجديد — جرّب تاني أو اطلب كود جديد.',
    server: 'حصل خطأ في السيرفر — جرّب تاني.'
  };

  function resetErr(j) {
    var code = (j && j.error) || '';
    var e = new Error(RESET_ERROR[code] || 'حصل خطأ — جرّب تاني.');
    e.code = code;
    return e;
  }

  function resetCall(fn, body) {
    return rpc(fn, body).then(function (j) {
      if (j && j.ok === false) throw resetErr(j);
      return j || {};
    }).catch(function (e) {
      if (e && e.code) throw e;
      /* الدالة مش موجودة = ملف SQL لسه ما اتشغّلش */
      if (e && (e.status === 404 || /404|not find|does not exist/i.test(String(e.message || '')))) {
        var m = new Error('خدمة استعادة كلمة السر لسه مش متظبطة على السيرفر.');
        m.code = 'not_installed';
        throw m;
      }
      throw e;
    });
  }

  var Reset = {
    /* الموظف: طلب استعادة */
    request: function (email) { return resetCall('reset_request', { p_email: String(email || '').trim() }); },
    /* الموظف: الكود + الباسورد الجديد
       التحقق من الكود في SQL، وتغيير الباسورد في GoTrue عن طريق
       Edge Function (supabase/functions/reset-password) — مفيش أي مفتاح هنا. */
    redeem: function (email, code, pass) {
      var b = base();
      if (!b.url) return Promise.reject(new Error('التطبيق مش متظبط على Supabase.'));
      var body = {
        email: String(email || '').trim(),
        code: String(code || '').replace(/\D/g, ''),
        new_password: String(pass || '')
      };
      return jfetch(b.url + '/functions/v1/reset-password', {
        method: 'POST', headers: headers(), body: JSON.stringify(body)
      }).then(function (j) {
        if (j && j.ok === true) return j;
        throw resetErr(j || { error: 'unknown' });
      }).catch(function (e) {
        if (e && e.code) throw e;
        if (e && (e.status === 404 || /404|not find|does not exist/i.test(String(e.message || '')))) {
          var m = new Error('خدمة تغيير الباسورد لسه مش متظبطة على السيرفر (الدالة reset-password).');
          m.code = 'not_installed';
          throw m;
        }
        throw e;
      });
    },

    /* المالك: الطلبات والعدد */
    pending: function () { return resetCall('reset_pending', {}); },
    /* المالك: موافقة → كود */
    approve: function (id) { return resetCall('reset_approve', { p_id: id }); },
    /* المالك: إلغاء */
    cancel: function (id) { return resetCall('reset_cancel', { p_id: id }); },
    ERRORS: RESET_ERROR
  };

  /* ---------- التشغيل ---------- */
  function init() {
    if (!configured()) { member = { email: '', role: 'owner', perms: {} }; return Promise.resolve({ status: 'ok', role: 'owner', email: '' }); }
    session = parse(lsGet(SKEY));
    if (!session || !session.access_token) return Promise.resolve({ status: 'login' });

    var p = Promise.resolve();
    if (session.expires_at && session.expires_at < Date.now()) p = refresh();
    return p
      .then(function () { return getUser(); })
      .then(function (u) {
        if (u && u.email) session.user = u;
        return fetchMember();
      })
      .then(function (m) {
        if (!m) { member = null; return { status: 'nomember', email: myEmail() }; }
        member = { email: myEmail(), role: m.role, perms: m.perms || {} };
        return { status: 'ok', role: m.role, email: myEmail() };
      })
      .catch(function () {
        clearSession();
        return { status: 'login' };
      });
  }

  window.Auth = {
    KEY: SKEY,
    init: init,
    configured: configured,
    signIn: signIn,
    signUp: signUp,
    recover: recover,
    updatePassword: updatePassword,
    verifyPassword: verifyPassword,
    sendReset: sendReset,
    recoveryFromUrl: recoveryFromUrl,
    whoami: whoami,
    signOut: signOut,
    refresh: refresh,
    email: myEmail,
    role: function () { return member ? member.role : null; },
    member: function () { return member; },
    perms: function () { return effective(member && member.role, member && member.perms); },
    can: function (what) { return !!effective(member && member.role, member && member.perms)[what]; },
    isOwner: isOwnerNow,
    /* أي صلاحية تعديل */
    canEdit: function () {
      if (!configured()) return true;
      var p = effective(member && member.role, member && member.perms);
      return !!(p.add_txn || p.edit_txn || p.delete_txn || p.edit_accounts || p.edit_cards || p.add_categories);
    },
    token: function () { return session ? session.access_token : ''; },
    loadState: loadState,
    saveState: saveState,
    applyOps: applyOps,
    OP_ERROR: OP_ERROR,
    effective: effective,
    ALL_PERMS: ALL,
    hasLocalData: function () {
      try { var raw = localStorage.getItem('masarif.db.v1'); if (!raw) return 0; var d = JSON.parse(raw); return (d && d.transactions) ? d.transactions.length : 0; }
      catch (e) { return 0; }
    },
    Members: Members,
    Reset: Reset
  };
})();

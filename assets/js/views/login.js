/* شاشة الدخول + شاشة «الحساب مش متضاف» */
(function () {
  'use strict';
  var U = window.U;

  var root = null;

  function el() { return document.getElementById('auth-root'); }

  function shell(inner) {
    root = el();
    var boot = document.getElementById('boot');
    if (boot) { boot.classList.add('hide'); setTimeout(function () { if (boot.parentNode) boot.remove(); }, 320); }
    var app = document.getElementById('app');
    if (app) app.hidden = true;
    root.hidden = false;
    root.innerHTML = '<div class="auth-wrap"><div class="auth-card">' + inner + '</div>' +
      '<div class="auth-foot">بياناتك محفوظة على قاعدة بياناتك الخاصة — محدش يشوفها غير الحسابات اللي تضيفها.</div></div>';
    return root;
  }

  function brand(sub) {
    return '<div class="auth-brand">' +
      '<div class="brand-mark">' +
        '<img class="ico-dark" src="assets/icons/icon-192.png?v=1.17.2" alt="مصاريفي" width="24" height="24">' +
        '<img class="ico-light" src="assets/icons/icon-light-192.png?v=1.17.2" alt="" aria-hidden="true" width="24" height="24">' +
      '</div>' +
      '<div class="brand-txt"><div class="brand-name">مصاريفي</div><div class="brand-sub">' + U.esc(sub || 'مصاريف ودخل بالجنيه') + '</div></div>' +
      ((window.Theme && window.Theme.buttonHtml) ? window.Theme.buttonHtml() : '') +
      '</div>';
  }

  function errBox(msg) {
    var b = root.querySelector('#auth-err');
    if (!b) return;
    if (!msg) { b.hidden = true; b.textContent = ''; return; }
    b.hidden = false;
    b.textContent = msg;
  }

  function busy(on, label) {
    var btn = root.querySelector('#auth-go');
    if (!btn) return;
    btn.disabled = !!on;
    btn.innerHTML = on ? '<span class="spin"></span> ' + U.esc(label || 'بنحاول…') : U.esc(btn.getAttribute('data-label'));
  }

  /* ============================ الدخول ============================ */
  function showLogin(opts) {
    opts = opts || {};
    var localN = Auth.hasLocalData ? Auth.hasLocalData() : 0;
    shell(
      brand('تسجيل الدخول') +
      '<h2 class="auth-h">ادخل على حسابك</h2>' +
      '<p class="auth-p">الإيميل والباسورد بتوع حسابك على Supabase</p>' +
      '<div class="auth-err" id="auth-err" hidden></div>' +
      '<form id="auth-form" autocomplete="on">' +
      '<div class="field"><label for="a-email">الإيميل</label>' +
      '<input class="input" id="a-email" name="email" type="email" dir="ltr" inputmode="email" autocomplete="username" placeholder="you@example.com" value="' + U.esc(opts.email || '') + '"></div>' +
      '<div class="field" style="margin-top:12px"><label for="a-pass">الباسورد</label>' +
      '<input class="input" id="a-pass" name="password" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></div>' +
      '<div class="field" style="margin-top:12px" id="a-pass2-wrap" hidden><label for="a-pass2">تأكيد الباسورد</label>' +
      '<input class="input" id="a-pass2" type="password" dir="ltr" autocomplete="new-password" placeholder="••••••••"></div>' +
      '<button class="btn btn-primary auth-btn" type="submit" id="auth-go" data-label="دخول">دخول</button>' +
      '</form>' +
      '<div class="auth-switch"><span id="auth-switch-q">معندكش حساب؟</span> ' +
      '<button type="button" class="link-btn" id="auth-switch">اعمل حساب جديد</button></div>' +
      '<div class="auth-switch"><button type="button" class="link-btn" id="auth-forgot">نسيت كلمة السر؟</button></div>' +
      (localN ? '<button type="button" class="link-btn auth-local" id="auth-local">افتح النسخة المحفوظة على الجهاز — ' + localN + ' حركة</button>' : '') +
      '<button type="button" class="link-btn auth-settings" id="auth-settings">تغيير إعدادات الاتصال</button>'
    );

    var mode = 'in';
    var form = root.querySelector('#auth-form');
    var switchBtn = root.querySelector('#auth-switch');
    var switchQ = root.querySelector('#auth-switch-q');
    var pass2 = root.querySelector('#a-pass2-wrap');

    switchBtn.onclick = function () {
      mode = mode === 'in' ? 'up' : 'in';
      var isUp = mode === 'up';
      root.querySelector('.auth-h').textContent = isUp ? 'حساب جديد' : 'ادخل على حسابك';
      root.querySelector('.auth-p').textContent = isUp ? 'اعمل حسابك بالإيميل والباسورد، وبعدها المالك يضيفك على بياناته' : 'الإيميل والباسورد بتوع حسابك على Supabase';
      switchQ.textContent = isUp ? 'عندك حساب؟' : 'معندكش حساب؟';
      switchBtn.textContent = isUp ? 'سجّل دخول' : 'اعمل حساب جديد';
      pass2.hidden = !isUp;
      var go = root.querySelector('#auth-go');
      go.setAttribute('data-label', isUp ? 'إنشاء الحساب' : 'دخول');
      go.textContent = isUp ? 'إنشاء الحساب' : 'دخول';
      root.querySelector('#a-pass').setAttribute('autocomplete', isUp ? 'new-password' : 'current-password');
      errBox('');
    };

    var forgot = root.querySelector('#auth-forgot');
    if (forgot) forgot.onclick = function () {
      var em = (root.querySelector('#a-email').value || '').trim();
      showForgot(em);
    };

    var setBtn = root.querySelector('#auth-settings');
    if (setBtn) setBtn.onclick = function () {
      try { localStorage.removeItem('masarif.sync.v1'); } catch (e) {}
      try { localStorage.removeItem('masarif.auth.v1'); } catch (e) {}
      location.hash = '';
      location.reload();
    };

    var localBtn = root.querySelector('#auth-local');
    if (localBtn) localBtn.onclick = function () {
      Store.saveConfig({ mode: 'local' });
      location.reload();
    };

    form.onsubmit = function (e) {
      e.preventDefault();
      errBox('');
      var email = (root.querySelector('#a-email').value || '').trim();
      var pass = root.querySelector('#a-pass').value || '';
      if (!email || email.indexOf('@') < 1) { errBox('اكتب إيميل صحيح.'); return; }
      if (!pass) { errBox('اكتب الباسورد.'); return; }

      if (mode === 'up') {
        var p2 = root.querySelector('#a-pass2').value || '';
        if (p2 !== pass) { errBox('الباسورد مش زي التأكيد.'); return; }
        busy(true, 'بنعمل الحساب…');
        Auth.signUp(email, pass).then(function (r) {
          busy(false);
          if (r.signedIn) { done(); return; }
          shell(brand('تم إنشاء الحساب') +
            '<h2 class="auth-h">راجع إيميلك</h2>' +
            '<p class="auth-p">بعتنالك رسالة تأكيد على <b dir="ltr">' + U.esc(email) + '</b>. اضغط الرابط اللي فيها، وبعدها ارجع هنا وسجّل دخول.</p>' +
            '<button class="btn btn-primary auth-btn" id="auth-back">تمام، هرجع أسجّل دخول</button>');
          root.querySelector('#auth-back').onclick = function () { showLogin({ email: email }); };
        }).catch(function (er) { busy(false); errBox(er.message); });
        return;
      }

      busy(true, 'بندخل…');
      Auth.signIn(email, pass).then(function () { busy(false); done(); })
        .catch(function (er) { busy(false); errBox(er.message); });
    };

    function done() { if (opts.onDone) opts.onDone(); }
    var first = root.querySelector('#a-email');
    if (first && !first.value) setTimeout(function () { first.focus(); }, 60);
  }

  /* ============================ نسيت كلمة السر ============================ */
  /* نفس الرد سواء الإيميل موجود أو لأ — ومفيش أي تفصيل بيقول إنه موجود */
  function showForgot(email) {
    var cool = Number(localStorage.getItem('masarif.recover.at') || 0);
    var left = Math.max(0, Math.ceil((cool + 60000 - Date.now()) / 1000));
    shell(
      brand('استعادة كلمة السر') +
      '<h2 class="auth-h">نسيت كلمة السر؟</h2>' +
      '<p class="auth-p">اكتب إيميل حسابك، وهنبعتلك لينك تحدّد منه باسورد جديد.</p>' +
      '<div class="auth-err" id="auth-err" hidden></div>' +
      '<form id="forgot-form">' +
      '<div class="field"><label for="f-email">الإيميل</label>' +
      '<input class="input" id="f-email" type="email" dir="ltr" inputmode="email" autocomplete="username" placeholder="you@example.com" value="' + U.esc(email || '') + '"></div>' +
      '<button class="btn btn-primary auth-btn" type="submit" id="forgot-go"' + (left > 0 ? ' disabled' : '') + '>' + (left > 0 ? 'استنى ' + left + ' ثانية' : 'ابعت لينك الاستعادة') + '</button>' +
      '</form>' +
      '<div class="auth-switch"><button type="button" class="link-btn" id="forgot-back">رجوع لتسجيل الدخول</button></div>'
    );
    var form = root.querySelector('#forgot-form');
    root.querySelector('#forgot-back').onclick = function () { showLogin({ email: email }); };
    form.onsubmit = function (e) {
      e.preventDefault();
      var em = (root.querySelector('#f-email').value || '').trim();
      if (!em || em.indexOf('@') < 1) { errBox('اكتب إيميل صحيح.'); return; }
      var btn = root.querySelector('#forgot-go');
      btn.disabled = true;
      btn.innerHTML = '<span class="spin"></span> بنبعت…';
      Auth.recover(em).then(function () {
        localStorage.setItem('masarif.recover.at', String(Date.now()));
        try { localStorage.setItem('masarif.recover.email', em); } catch (e) {}
        shell(
          brand('استعادة كلمة السر') +
          '<h2 class="auth-h">شوف إيميلك</h2>' +
          '<p class="auth-p">لو الإيميل ده متسجل عندنا، هتلاقي رسالة فيها لينك تحدّد منه باسورد جديد. اللينك صالح لمدة محدودة.</p>' +
          '<div class="help" style="margin:10px 0 14px">مفيش رسالة؟ شوف الـ Spam، أو جرّب تاني بعد دقيقة.</div>' +
          '<button class="btn btn-primary auth-btn" id="forgot-done">تمام</button>'
        );
        root.querySelector('#forgot-done').onclick = function () { showLogin({ email: em }); };
      }).catch(function (er) {
        /* حتى لو حصل خطأ في الإرسال، الرد واحد — من غير ما نقول الإيميل موجود ولا لأ */
        busy(false);
        errBox(er && er.message ? 'مش قادر أبعت دلوقتي — جرّب تاني بعد شوية.' : 'مش قادر أبعت دلوقتي — جرّب تاني بعد شوية.');
        btn.disabled = false;
        btn.textContent = 'ابعت لينك الاستعادة';
      });
    };
    var f = root.querySelector('#f-email');
    if (f && !f.value) setTimeout(function () { f.focus(); }, 60);
  }

  /* شاشة تحديد باسورد جديد — بتيجي من لينك الاستعادة */
  function showReset(opts) {
    opts = opts || {};
    var who = opts.email || (window.Auth && Auth.email ? Auth.email() : '');
    shell(
      brand('باسورد جديد') +
      '<h2 class="auth-h">حدّد باسورد جديد</h2>' +
      (who ? '<p class="auth-p" id="r-who">لحساب <b dir="ltr">' + U.esc(who) + '</b></p>' : '<p class="auth-p" id="r-who">اكتب الباسورد الجديد مرتين، وهتدخل على طول.</p>') +
      '<div class="auth-err" id="auth-err" hidden></div>' +
      '<form id="reset-form" novalidate>' +
      '<div class="field"><label for="r-pass">الباسورد الجديد</label>' +
      '<input class="input" id="r-pass" type="password" dir="ltr" autocomplete="new-password" placeholder="••••••••"></div>' +
      '<div class="help" id="r-hint" style="margin:6px 0 0">6 حروف أو أكتر.</div>' +
      '<div class="field" style="margin-top:12px"><label for="r-pass2">تأكيد الباسورد</label>' +
      '<input class="input" id="r-pass2" type="password" dir="ltr" autocomplete="new-password" placeholder="••••••••"></div>' +
      '<button class="btn btn-primary auth-btn" type="submit" id="reset-go" disabled>حفظ الباسورد</button>' +
      '</form>' +
      '<div class="auth-switch"><button type="button" class="link-btn" id="reset-new-link">محتاج رابط جديد؟</button></div>'
    );
    var form = root.querySelector('#reset-form');
    var p1 = root.querySelector('#r-pass');
    var p2 = root.querySelector('#r-pass2');
    var btn = root.querySelector('#reset-go');
    var hint = root.querySelector('#r-hint');
    var check = function () {
      var a = p1.value || '', b = p2.value || '';
      var ok = a.length >= 6 && a === b;
      btn.disabled = !ok;
      if (!a) { hint.textContent = '6 حروف أو أكتر.'; hint.style.color = ''; }
      else if (a.length < 6) { hint.textContent = 'الباسورد قصير — 6 حروف على الأقل.'; hint.style.color = 'var(--danger,#c0392b)'; }
      else if (b && a !== b) { hint.textContent = 'التأكيد مش زي الباسورد.'; hint.style.color = 'var(--danger,#c0392b)'; }
      else if (a === b) { hint.textContent = 'تمام — اضغط حفظ.'; hint.style.color = ''; }
      else { hint.textContent = 'اكتب نفس الباسورد في التأكيد.'; hint.style.color = ''; }
    };
    p1.oninput = check; p2.oninput = check; check();
    /* لو اللينك مش جاي معاه إيميل، بنجيب صاحب الجلسة من السيرفر ونعرضه */
    if (!who && window.Auth && Auth.whoami) {
      Auth.whoami().then(function (em) {
        if (!em) return;
        try { localStorage.setItem('masarif.recover.email', em); } catch (e) {}
        var el = document.querySelector('#r-who');
        if (el) el.innerHTML = 'لحساب <b dir="ltr">' + U.esc(em) + '</b>';
      }).catch(function () {});
    } else if (who) { try { localStorage.setItem('masarif.recover.email', who); } catch (e) {} }
    root.querySelector('#reset-new-link').onclick = function () { showForgot(who); };
    form.onsubmit = function (e) {
      e.preventDefault();
      var a = p1.value || '', b = p2.value || '';
      if (a.length < 6) { errBox('الباسورد لازم 6 حروف على الأقل.'); return; }
      if (a !== b) { errBox('الباسورد مش زي التأكيد.'); return; }
      btn.disabled = true;
      btn.innerHTML = '<span class="spin"></span> بنحفظ…';
      Auth.updatePassword(a).then(function () {
        U.toast('اتغيّر الباسورد — ادخل بيه من دلوقتي', 'ok');
        if (window.App && App.boot) App.boot();
      }).catch(function (er) {
        btn.disabled = false;
        btn.textContent = 'حفظ الباسورد';
        errBox(er && er.message ? er.message : 'مش قادر أحفظ الباسورد — افتح اللينك تاني.');
      });
    };
    if (p1) setTimeout(function () { p1.focus(); }, 60);
  }

  /* لينك منتهي أو اتستخدم قبل كده — رسالة واضحة وطريق لرابط جديد */
  function showResetStale(info) {
    var em = '';
    try { em = localStorage.getItem('masarif.recover.email') || ''; } catch (e) {}
    var used = info && info.code && /used|already/i.test(String(info.code));
    shell(
      brand('باسورد جديد') +
      '<div class="auth-ico">' + U.icon('user', 22) + '</div>' +
      '<h2 class="auth-h">' + (used ? 'الرابط ده اتستخدم قبل كده' : 'الرابط ده انتهت صلاحيته') + '</h2>' +
      '<p class="auth-p">روابط استعادة كلمة السر بتشتغل مرة واحدة وبينتهي مفعولها بعد شوية. ابعت رابط جديد وافتحه على طول.</p>' +
      '<button class="btn btn-primary auth-btn" id="stale-new">ابعت رابط جديد</button>' +
      '<div class="auth-switch"><button type="button" class="link-btn" id="stale-back">رجوع لتسجيل الدخول</button></div>'
    );
    root.querySelector('#stale-new').onclick = function () { showForgot(em); };
    root.querySelector('#stale-back').onclick = function () { showLogin({ email: em }); };
  }

  /* ============================ الحساب مش متضاف ============================ */
  function showNoMember(opts) {
    opts = opts || {};
    var email = opts.email || '';
    var sql = "insert into public.app_members (email, role) values ('" + email + "', 'owner');";
    shell(
      brand('الحساب مش متضاف') +
      '<div class="auth-ico">' + U.icon('user', 22) + '</div>' +
      '<h2 class="auth-h">إنت مسجّل، بس حسابك مش متضاف على التطبيق</h2>' +
      '<p class="auth-p">داخل بإيميل <b dir="ltr">' + U.esc(email) + '</b>.</p>' +
      '<div class="auth-err" id="auth-err" hidden></div>' +
      '<p class="auth-p">لو إنت صاحب البيانات: اضغط الزرار ده مرة واحدة عشان تبقى المالك (بيشتغل بس لو مفيش مالك متسجل).</p>' +
      '<button class="btn btn-primary auth-btn" id="auth-claim">خلّي حسابي مالك التطبيق</button>' +
      '<details class="auth-details"><summary>أو من Supabase SQL Editor</summary>' +
      '<pre class="code" dir="ltr">' + U.esc(sql) + '</pre>' +
      '<div class="help">لو المالك موجود بالفعل، خليه يضيف إيميلك من الإعدادات ← المستخدمون.</div></details>' +
      '<button type="button" class="link-btn auth-local" id="auth-out">تسجيل خروج</button>'
    );

    root.querySelector('#auth-out').onclick = function () {
      Auth.signOut().then(function () { if (opts.onDone) opts.onDone(); });
    };
    root.querySelector('#auth-claim').onclick = function () {
      var b = root.querySelector('#auth-claim');
      b.disabled = true;
      Auth.Members.claimOwner().then(function (r) {
        if (r === 'ok') { if (opts.onDone) opts.onDone(); return; }
        b.disabled = false;
        errBox(r === 'taken' ? 'فيه مالك متسجل بالفعل — اطلب منه يضيف إيميلك من الإعدادات.' : 'مش قادر أنفّذ الطلب. جرّب سطر SQL اللي تحت.');
      }).catch(function (e) {
        b.disabled = false;
        errBox(e.message || 'حصل خطأ.');
      });
    };
  }

  /* ============================ شاشة خطأ عامة ============================ */
  function showError(title, text, retry) {
    shell(brand('مشكلة') +
      '<div class="auth-ico err">' + U.icon('info', 22) + '</div>' +
      '<h2 class="auth-h">' + U.esc(title) + '</h2>' +
      '<p class="auth-p">' + U.esc(text) + '</p>' +
      '<button class="btn btn-primary auth-btn" id="auth-retry">حاول تاني</button>');
    root.querySelector('#auth-retry').onclick = function () { if (retry) retry(); else location.reload(); };
  }

  function hide() {
    var r = el();
    if (r) { r.hidden = true; r.innerHTML = ''; }
    var app = document.getElementById('app');
    if (app) app.hidden = false;
  }

  window.AuthUI = { login: showLogin, noMember: showNoMember, forgot: showForgot, reset: showReset, resetStale: showResetStale, error: showError, hide: hide };
})();

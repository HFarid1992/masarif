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
      '<div class="brand-mark">' + U.icon('chart', 24) + '</div>' +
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

  window.AuthUI = { login: showLogin, noMember: showNoMember, error: showError, hide: hide };
})();

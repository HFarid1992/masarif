/* القفل التلقائي عند الخمول
   • الإعداد محفوظ على الجهاز: masarif.idle.v1 = {enabled, minutes}
   • الافتراضي: مفعّل، 30 دقيقة
   • القفل بيغطي الشاشة من غير ما يمسح أي حاجة مكتوبة، وبعد القفل الدخول بالباسورد بس
   • في الوضع المحلي (مفيش حساب) مفيش باسورد نتحقق منه، فالخاصية مش بتشتغل */
(function () {
  'use strict';

  var KEY = 'masarif.idle.v1';
  var LOCKED = 'masarif.locked.v1';
  var CHOICES = [5, 15, 30, 60];
  var DEFAULTS = { enabled: true, minutes: 30 };
  var timer = null, overlay = null, bound = false;

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var o = raw ? JSON.parse(raw) : null;
      if (!o || typeof o !== 'object') return { enabled: DEFAULTS.enabled, minutes: DEFAULTS.minutes };
      var m = Number(o.minutes);
      return { enabled: o.enabled !== false, minutes: (CHOICES.indexOf(m) > -1 ? m : DEFAULTS.minutes) };
    } catch (e) { return { enabled: DEFAULTS.enabled, minutes: DEFAULTS.minutes }; }
  }

  function save(cfg) {
    try { localStorage.setItem(KEY, JSON.stringify({ enabled: !!cfg.enabled, minutes: Number(cfg.minutes) })); } catch (e) {}
  }

  function usable() {
    /* محتاج حساب وباسورد نتحقق منه */
    return !!(window.Auth && Auth.configured && Auth.configured() && Auth.email && Auth.email());
  }

  function ms() { return read().minutes * 60000; }

  function isLocked() { try { return localStorage.getItem(LOCKED) === '1'; } catch (e) { return false; } }
  function setLocked(v) { try { if (v) localStorage.setItem(LOCKED, '1'); else localStorage.removeItem(LOCKED); } catch (e) {} }

  function resetTimer() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!usable() || !read().enabled || isLocked()) return;
    timer = setTimeout(lock, ms());
  }

  function lock() {
    if (!usable() || !read().enabled || isLocked()) return;
    setLocked(true);
    show();
  }

  function show() {
    if (overlay) return;
    var em = (window.Auth && Auth.email) ? Auth.email() : '';
    overlay = document.createElement('div');
    overlay.className = 'lock-screen';
    overlay.id = 'lock-screen';
    overlay.innerHTML =
      '<div class="lock-card" role="dialog" aria-modal="true" aria-label="التطبيق مقفول">' +
        '<div class="lock-ico">' + (window.U ? U.icon('lock', 22) : '') + '</div>' +
        '<h2 class="auth-h">التطبيق مقفول</h2>' +
        '<p class="auth-p">قفلناه بعد ' + read().minutes + ' دقيقة من غير استخدام. اكتب باسورد حسابك عشان تكمّل.</p>' +
        (em ? '<div class="small muted" dir="ltr" style="text-align:center;margin-bottom:8px">' + (window.U ? U.esc(em) : em) + '</div>' : '') +
        '<div class="auth-err" id="lock-err" hidden></div>' +
        '<form id="lock-form" novalidate>' +
          '<div class="field"><label for="lock-pass">الباسورد</label>' +
          '<input class="input" id="lock-pass" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></div>' +
          '<button class="btn btn-primary auth-btn" type="submit" id="lock-go">افتح</button>' +
        '</form>' +
      '</div>';
    document.body.appendChild(overlay);
    var form = overlay.querySelector('#lock-form');
    var inp = overlay.querySelector('#lock-pass');
    var err = overlay.querySelector('#lock-err');
    var btn = overlay.querySelector('#lock-go');
    setTimeout(function () { if (inp) inp.focus(); }, 60);
    form.onsubmit = function (e) {
      e.preventDefault();
      var p = (inp.value || '');
      if (!p) { err.textContent = 'اكتب الباسورد.'; err.hidden = false; return; }
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بنفتح…';
      Auth.signIn(Auth.email(), p).then(function () {
        setLocked(false);
        overlay.remove(); overlay = null;
        resetTimer();
        if (window.App && App.ready) App.render();
        if (window.U) U.toast('اتفتح', 'ok');
      }).catch(function () {
        btn.disabled = false; btn.textContent = 'افتح';
        err.textContent = 'الباسورد مش صح — جرّب تاني.';
        err.hidden = false;
        inp.value = '';
        inp.focus();
      });
    };
  }

  function hide() {
    if (overlay) { overlay.remove(); overlay = null; }
    setLocked(false);
  }

  function bind() {
    if (bound) return;
    bound = true;
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, function () { if (!isLocked()) resetTimer(); }, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { if (!isLocked()) resetTimer(); }
    });
  }

  function start() {
    bind();
    if (isLocked() && usable()) { show(); return; }
    resetTimer();
  }

  function apply(cfg) {
    save(cfg);
    resetTimer();
  }

  window.Idle = {
    KEY: KEY, CHOICES: CHOICES, DEFAULTS: DEFAULTS,
    get: read, apply: apply, start: start, lock: lock, unlock: hide,
    isLocked: isLocked, usable: usable, reset: resetTimer
  };
})();

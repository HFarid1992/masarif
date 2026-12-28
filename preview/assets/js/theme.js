/* المظهر: فاتح / غامق — بيتبع إعداد الجهاز لحد ما المستخدم يختار بنفسه */
(function () {
  'use strict';

  var KEY = 'masarif.theme.v1';          /* مفتاح المظهر — منفصل تمامًا عن مفتاح البيانات masarif.db.v1 */
  var META = { light: '#0e7c6b', dark: '#0b1a16' };
  var listeners = [];

  function readStored() {
    try {
      var v = localStorage.getItem(KEY);
      return (v === 'dark' || v === 'light') ? v : null;
    } catch (e) { return null; }
  }

  function systemPref() {
    try {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }

  function current() { return readStored() || systemPref(); }

  function apply(mode) {
    var m = (mode === 'dark' || mode === 'light') ? mode : current();
    var html = document.documentElement;
    html.setAttribute('data-theme', m);
    html.style.colorScheme = m;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', META[m]);
    return m;
  }

  function buttonHtml(extraClass) {
    var dark = current() === 'dark';
    var label = dark ? 'الوضع النهاري' : 'الوضع الليلي';
    var ic = (window.U && window.U.icon) ? window.U.icon(dark ? 'sun' : 'moon', 17) : '';
    return '<button type="button" class="icon-btn theme-btn' + (extraClass ? ' ' + extraClass : '') + '"' +
      ' data-theme-toggle title="' + label + '" aria-label="' + label + '" aria-pressed="' + (dark ? 'true' : 'false') + '">' +
      ic + '</button>';
  }

  /* بيحدّث أيقونة كل أزرار المظهر الموجودة على الشاشة من غير ما يعيد رسم الصفحة */
  function syncButtons() {
    var dark = current() === 'dark';
    var label = dark ? 'الوضع النهاري' : 'الوضع الليلي';
    var nodes = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < nodes.length; i++) {
      var b = nodes[i];
      b.setAttribute('title', label);
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      if (window.U && window.U.icon) b.innerHTML = window.U.icon(dark ? 'sun' : 'moon', 17);
    }
  }

  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](current()); } catch (e) { if (window.console) console.error(e); }
    }
  }

  function set(mode) {
    var m = (mode === 'dark' || mode === 'light') ? mode : current();
    try { localStorage.setItem(KEY, m); } catch (e) {}
    apply(m);
    syncButtons();
    emit();
    return m;
  }

  function toggle() { return set(current() === 'dark' ? 'light' : 'dark'); }

  /* يرجع لوضع الجهاز: بيمسح اختيار المستخدم */
  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    apply();
    syncButtons();
    emit();
    return current();
  }

  function on(fn) { if (typeof fn === 'function') listeners.push(fn); }

  /* لو المستخدم لسه ما اختارش، المظهر يتبع تغيير إعداد الجهاز لحظيًا */
  try {
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onSys = function () { if (!readStored()) { apply(); syncButtons(); emit(); } };
      if (mq.addEventListener) mq.addEventListener('change', onSys);
      else if (mq.addListener) mq.addListener(onSys);
    }
  } catch (e) {}

  window.Theme = {
    key: KEY,
    current: current,
    apply: apply,
    set: set,
    toggle: toggle,
    clear: clear,
    on: on,
    hasChoice: function () { return !!readStored(); },
    systemPref: systemPref,
    buttonHtml: buttonHtml,
    syncButtons: syncButtons
  };

  apply();
})();

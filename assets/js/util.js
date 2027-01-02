/* أدوات مساعدة: تنسيق، أيقونات، نوافذ، تنبيهات */
(function () {
  'use strict';

  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var MONTHS_SHORT = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  var CURRENCY = (window.APP_CONFIG && window.APP_CONFIG.currency) || 'ج.م';

  function nf(opts) {
    try { return new Intl.NumberFormat('en-US', opts); } catch (e) { return null; }
  }
  var f0 = nf({ maximumFractionDigits: 0, minimumFractionDigits: 0 });
  var f2 = nf({ maximumFractionDigits: 2, minimumFractionDigits: 2 });

  function num(v) {
    var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  /* قراءة مبلغ مكتوب بإيده: النقطة اللي وراها ٣ أرقام بالظبط = فاصل آلاف
     (25.345 يعني ٢٥٣٤٥)، والنقطة اللي وراها رقم أو رقمين = كسر (96244.65).
     الفاصلة العادية والمسافات بتتشال، والأرقام العربي بتتحوّل. */
  function amount(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v);
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    s = s.replace(/[,\s\u066C\u00A0]/g, '').replace(/[^\d.\-]/g, '');
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function money(v, opts) {
    var n = num(v);
    var neg = n < 0;
    var a = Math.abs(n);
    var useDec = (opts && opts.decimals) || (Math.abs(a - Math.round(a)) > 0.004);
    var s = (useDec ? f2 : f0).format(a);
    /* المبلغ كله (السالب + الرقم + العملة) جوّه عزل LTR واحد:
       عشان يظهر «−380 ج.م» — السالب الأول، وبعده الرقم، وبعده العملة — في الشاشات وفي التصدير */
    var sign = (opts && opts.sign !== undefined) ? opts.sign : (neg ? '−' : '');
    var body = sign + s;
    return '\u2066' + body + (opts && opts.bare ? '' : '\u00A0' + CURRENCY) + '\u2069';
  }
  function moneyShort(v) {
    var n = num(v), a = Math.abs(n), s;
    if (a >= 1000000) s = (a / 1000000).toFixed(a % 1000000 === 0 ? 0 : 1) + 'م';
    else if (a >= 1000) s = (a / 1000).toFixed(a % 1000 === 0 ? 0 : 1) + 'ألف';
    else s = String(Math.round(a));
    return (n < 0 ? '−' : '') + s;
  }
  function pct(part, total) { return total > 0 ? Math.max(0, Math.min(100, (part / total) * 100)) : 0; }
  /* تقريب لفئتين عشريتين — المقارنة بين مبلغين بتتم بالقرش.
     مجموع الحركات في الجافاسكريبت بيكتسب كسر عائم (0.02 + 185.37 = 185.39000000000001)،
     فالمقارنة الخام كانت بتقول «تعديت الميزانية» والرقمين المطبوعين زي بعض بالظبط. */
  function round2(v) { var n = num(v); return Math.round(n * 100) / 100; }
  /* مقارنة مبالغ بالقرش: +1 لو الأول أكبر، −1 لو أصغر، 0 لو متساويين */
  function cmpMoney(a, b) {
    var x = Math.round(num(a) * 100), y = Math.round(num(b) * 100);
    return x > y ? 1 : x < y ? -1 : 0;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(iso) {
    var p = String(iso || '').split('-');
    return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
  }
  function monthOf(iso) { return String(iso || '').slice(0, 7); }
  function thisMonth() { return monthOf(todayISO()); }
  function shiftMonth(key, d) {
    var p = key.split('-'), dt = new Date(+p[0], +p[1] - 1 + d, 1);
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1);
  }
  function monthLabel(key, short) {
    var p = String(key).split('-');
    var m = (+p[1] || 1) - 1;
    return (short ? MONTHS_SHORT[m] : MONTHS[m]) + ' ' + p[0];
  }
  function fmtDate(iso) {
    var d = parseISO(iso);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + (String(iso).slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + d.getFullYear() : '');
  }
  function fmtDateFull(iso) {
    var d = parseISO(iso);
    return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function dayOfMonth(iso) { return parseISO(iso).getDate(); }
  function addDays(iso, n) { var d = parseISO(iso); d.setDate(d.getDate() + n); return isoOf(d); }
  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }

  /* أقرب تاريخ لكشف/سداد يوم معيّن من الشهر */
  function nextDayOfMonth(day, fromISO) {
    var today = fromISO ? parseISO(fromISO) : new Date();
    today.setHours(0, 0, 0, 0);
    var y = today.getFullYear(), m = today.getMonth();
    var dd = Math.min(Math.max(1, day || 1), 28);
    var cand = new Date(y, m, dd);
    if (cand < today) cand = new Date(y, m + 1, dd);
    return isoOf(cand);
  }
  function daysToDayOfMonth(day, fromISO) {
    var t = fromISO || todayISO();
    return daysBetween(t, nextDayOfMonth(day, t));
  }

  var uidCounter = 0;
  function uid(prefix) {
    uidCounter = (uidCounter + 1) % 100000;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + uidCounter.toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function sum(arr, fn) { return arr.reduce(function (a, b) { return a + (fn ? num(fn(b)) : num(b)); }, 0); }
  function by(arr, fn) {
    var out = {};
    arr.forEach(function (x) { var k = fn(x); (out[k] = out[k] || []).push(x); });
    return out;
  }
  function debounce(fn, ms) {
    var t;
    return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms || 300); };
  }

  /* ---------- أيقونات ---------- */
  var P = {
    home: '<path d="M3 10.6 12 3l9 7.6V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>',
    wallet: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 17.5z"/><path d="M3 8.5V7a2 2 0 0 1 2-2h11"/><circle cx="17" cy="13" r="1.2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    transfer: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
    more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    chevronRight: '<path d="m14 6-6 6 6 6"/>',
    chevronLeft: '<path d="m10 6 6 6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v.01M18 14v.01"/>',
    bank: '<path d="M3 10 12 4l9 6M5 10v9h14v-9M9 19v-5h6v5"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
    upload: '<path d="M12 20V8M7 12l5-5 5 5M4 4h16"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 14h8v7H8z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    logout: '<path d="M15 4h4v16h-4"/><path d="M11 8 7 12l4 4"/><path d="M7 12h9"/>',
    users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 5.2a3.2 3.2 0 0 1 0 6.1M18 20a6.4 6.4 0 0 0-2-4.6"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M19.1 4.9l-1.5 1.5M6.4 17.6l-1.5 1.5"/>',
    moon: '<path d="M20.5 13.3A8.5 8.5 0 1 1 10.7 3.5a6.8 6.8 0 0 0 9.8 9.8z"/>'
  };
  function icon(name, size, cls) {
    var p = P[name] || '';
    return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true">' + p + '</svg>';
  }

  /* ---------- toast ---------- */
  function toast(msg, kind) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    /* رسالة واحدة بس على الشاشة: الجديدة بتحل محل القديمة بدل ما تتراكم */
    Array.prototype.slice.call(root.children).forEach(function (x) { x.remove(); });
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = (kind === 'ok' ? icon('check', 16) : kind === 'err' ? icon('info', 16) : '') + '<span>' + esc(msg) + '</span>';
    root.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .2s, transform .2s';
      el.style.opacity = '0'; el.style.transform = 'translateY(8px)';
      setTimeout(function () { el.remove(); }, 220);
    }, kind === 'err' ? 3000 : 1800);
  }

  /* ---------- modal ---------- */
  var openModals = [];

  /* عناصر بتاخد فوكس جوه النافذة (لعزل التاب جوه النافذة) */
  function focusables(box) {
    var sel = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    return Array.prototype.slice.call(box.querySelectorAll(sel)).filter(function (el) {
      return el.offsetWidth || el.offsetHeight || el.getClientRects().length;
    });
  }

  function modal(opts) {
    var root = document.getElementById('modal-root');
    var prevFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML =
      '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + esc(opts.title || '') + '</h3>' +
      '<button class="icon-btn" data-close aria-label="إغلاق">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      (opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '') +
      '</div>';
    root.appendChild(back);
    openModals.push(back);

    var box = back.querySelector('.modal');
    var form = back.querySelector('form');
    /* الزرار الأساسي: التأكيد الصريح، وبعده الحفظ/الأساسي، والخطير آخر اختيار */
    /* الزرار الأساسي: التأكيد الصريح، وبعده الحفظ/الأساسي.
       زر خطير (.btn-danger) عمره ما يبقى أساسي — Enter والمسافة مبيعملوهوش أبدًا. */
    function pickPrimary() {
      var foot = back.querySelector('.modal-foot');
      if (!foot) return null;
      var p = foot.querySelector('[data-yes]') || foot.querySelector('[data-primary]') ||
        foot.querySelector('.btn-primary') || foot.querySelector('[type="submit"]');
      if (p && p.classList.contains('btn-danger')) return null;
      return p;
    }
    var primary = pickPrimary();
    function dangerBtn() { return back.querySelector('.modal-foot .btn-danger'); }

    function isTop() { return openModals[openModals.length - 1] === back; }

    function firePrimary() {
      if (primary && !primary.disabled) primary.click();
    }

    function submitForm() {
      if (!form) { firePrimary(); return; }
      try {
        if (form.requestSubmit) form.requestSubmit();
        else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } catch (err) { firePrimary(); }
    }

    function onKey(e) {
      if (!isTop()) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.isComposing || e.keyCode === 229) return;
      var t = e.target || document.activeElement;
      var tag = t && t.tagName;
      var onButton = !!(t && t.closest && t.closest('button'));
      if (e.key === 'Enter') {
        if (tag === 'TEXTAREA') return;                       /* Enter في الملاحظات = سطر جديد */
        if (onButton) return;                                 /* الزرار بيعمل كليك لوحده */
        e.preventDefault();
        if (form) submitForm(); else firePrimary();
        return;
      }
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || onButton) return; /* مسافة عادية جوه الخانة */
        if (e.repeat) return;
        e.preventDefault();
        firePrimary();
        return;
      }
      if (e.key === 'Tab') {
        var list = focusables(box);
        if (!list.length) return;
        var i = list.indexOf(document.activeElement);
        var next = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i === -1 || i === list.length - 1 ? 0 : i + 1);
        e.preventDefault();
        list[next].focus();
      }
      /* Backspace مش مربوط بأي حاجة — مش بنمسح حاجة بزر واحد */
    }

    function close() {
      if (openModals.indexOf(back) === -1) return;
      back.remove();
      document.removeEventListener('keydown', onKey);
      openModals = openModals.filter(function (x) { return x !== back; });
      /* الفوكس يرجع لمكانه اللي فتحت النافذة منه */
      if (prevFocus && prevFocus !== document.body && document.contains(prevFocus) && prevFocus.focus) {
        try { prevFocus.focus(); } catch (err) {}
      }
      if (opts.onClose) opts.onClose();
    }

    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.closest('[data-close]')) { e.preventDefault(); close(); }
    });
    document.addEventListener('keydown', onKey);
    if (opts.onMount) opts.onMount(box, close);

    /* الفوكس: أول خانة لو فيه خانة (الكتابة على طول)، وإلا زرار التأكيد عشان Enter والمسافة ينفذوا */
    var typing = box.querySelector('.modal-body input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]):not([readonly]), .modal-body textarea:not([disabled]):not([readonly])');
    setTimeout(function () {
      if (!isTop()) return;
      if (document.activeElement && box.contains(document.activeElement)) return; /* onMount اختار حاجة بنفسه */
      if (typing) { try { typing.focus(); if (typing.select && typing.tagName === 'INPUT') typing.select(); } catch (err) {} }
      else if (primary) { try { primary.focus(); } catch (err) {} }
      else if (dangerBtn()) {
        /* تأكيد خطير: الفوكس على «إلغاء» مش على «احذف» */
        var cancel = box.querySelector('.modal-foot [data-no]') || focusables(box).filter(function (el) { return el !== dangerBtn(); })[0];
        if (cancel) { try { cancel.focus(); } catch (err) {} }
      }
      else {
        /* نافذة من غير زرار أساسي (زي قائمة «المزيد») — الفوكس على أول حاجة فيها */
        var first = focusables(box).filter(function (el) { return !el.hasAttribute('data-close'); })[0];
        if (first) { try { first.focus(); } catch (err) {} }
      }
    }, 60);

    return close;
  }

  function confirmBox(opts) {
    return new Promise(function (resolve) {
      var close = modal({
        title: opts.title || 'تأكيد',
        body: '<p style="font-size:14px;color:var(--ink-2);line-height:1.8">' + esc(opts.message || '') + '</p>',
        footer: '<button class="btn btn-ghost" data-no>' + esc(opts.cancelText || 'إلغاء') + '</button>' +
          '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + esc(opts.okText || 'تأكيد') + '</button>',
        onMount: function (m, close) {
          var no = m.querySelector('[data-no]');
          var yes = m.querySelector('[data-yes]');
          no.onclick = function () { close(); resolve(false); };
          yes.onclick = function () { close(); resolve(true); };
          /* الحذف بالكليك المتعمد بس — Enter/مسافة عمرهم ما يضغطوا زر خطير */
          if (opts.danger) {
            [yes, no].forEach(function (b) {
              b.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); e.stopPropagation(); }
              });
            });
            setTimeout(function () { try { no.focus(); } catch (e) {} }, 20);
          }
        }
      });
    });
  }

  function on(root, evt, sel, fn) {
    root.addEventListener(evt, function (e) {
      var t = e.target.closest(sel);
      if (t && root.contains(t)) fn(e, t);
    });
  }

  window.U = {
    MONTHS: MONTHS, MONTHS_SHORT: MONTHS_SHORT, DAYS: DAYS, CURRENCY: CURRENCY,
    num: num, amount: amount, money: money, moneyShort: moneyShort, pct: pct, round2: round2, cmpMoney: cmpMoney, sum: sum, by: by,
    todayISO: todayISO, isoOf: isoOf, parseISO: parseISO, monthOf: monthOf, thisMonth: thisMonth,
    shiftMonth: shiftMonth, monthLabel: monthLabel, fmtDate: fmtDate, fmtDateFull: fmtDateFull,
    dayOfMonth: dayOfMonth, addDays: addDays, daysBetween: daysBetween,
    nextDayOfMonth: nextDayOfMonth, daysToDayOfMonth: daysToDayOfMonth,
    uid: uid, esc: esc, debounce: debounce, icon: icon, toast: toast, modal: modal,
    confirm: confirmBox, on: on
  };
})();

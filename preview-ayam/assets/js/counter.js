/* عدّاد الفئات — تحسب الفلوس بالورق والمعدن بدل ما تجمعها في دماغك
   ------------------------------------------------------------
   بيتحط جنب أي خانة مبلغ: زرار صغير يفتح العدّاد، تكتب معاك كام ورقة
   وكام معدن، الإجمالي بيتحسب لحظيًا، وزرار واحد بيحطّه في الخانة.
*/
(function () {
  'use strict';
  var U = window.U;

  /* فئات الجنيه المصري: الورق الأول وبعده المعدن */
  var DENOMS = [
    { v: 200, face: '200' },
    { v: 100, face: '100' },
    { v: 50, face: '50' },
    { v: 20, face: '20' },
    { v: 10, face: '10' },
    { v: 5, face: '5' },
    { v: 1, face: '1' }
  ];

  var seq = 0;

  /* زرار فتح العدّاد — بيتحط تحت خانة المبلغ */
  function toggleHtml() {
    return '<button type="button" class="denom-toggle" data-denom-toggle aria-expanded="false">' +
      U.icon('cash', 15) +
      '<span class="denom-toggle-t">عدّاد الفئات</span>' +
      '<span class="denom-toggle-s">كام ورقة وكام معدن معاك؟</span>' +
      '<span class="denom-chev">' + U.icon('down', 13) + '</span>' +
      '</button>';
  }

  /* كتلة العدّاد نفسها — initial = الأرقام المحفوظة مع الحساب
     opts.hideApply: تشيل زرار «حطّ الإجمالي في الخانة»
     opts.note: جملة توضيحية بدل الافتراضية */
  function html(initial, opts) {
    opts = opts || {};
    seq += 1;
    var rows = DENOMS.map(function (d) {
      var v = initial && initial[String(d.v)] ? initial[String(d.v)] : '';
      return '<div class="denom-row">' +
        '<span class="denom-face">' + d.face + '<i>ج.م</i></span>' +
        '<input class="input denom-qty" type="number" inputmode="numeric" min="0" step="1" value="' + (v || '') + '" ' +
          'data-denom="' + d.v + '" aria-label="عدد فئة ' + d.face + '">' +
        '<span class="denom-line" data-denom-line>—</span>' +
        '</div>';
    }).join('');
    return '<div class="denom" id="denom-' + seq + '" hidden>' +
      '<div class="denom-grid">' + rows + '</div>' +
      '<div class="total-box denom-total"><span class="lbl">الإجمالي</span>' +
      '<span class="val" data-denom-total>0</span></div>' +
      '<div class="denom-note">' + (opts.note || 'العدّاد مستقل — بيبدأ من صفر كل مرة، ومش بياخد الرصيد اللي فوق. الإجمالي هو اللي بيتحط في الخانة بس.') + '</div>' +
      '<div class="denom-foot">' +
      '<button type="button" class="btn btn-sm btn-ghost" data-denom-reset>امسح</button>' +
      (opts.hideApply ? '' : '<button type="button" class="btn btn-sm btn-primary" data-denom-apply>حطّ الإجمالي في الخانة</button>') +
      '</div></div>';
  }

  /* عدد الورق: رقم صحيح موجب بس — نفس قراءة المبالغ (1.000 = ألف) */
  function amountOf(el) {
    var n = Math.floor(U.amount(el.value));
    return n > 0 ? n : 0;
  }

  /* توصيل العدّاد بخانة مبلغ: scope = النموذج اللي فيه الخانة والعدّاد */
  function wire(scope, opts) {
    opts = opts || {};
    var input = scope.querySelector(opts.input || '[name=opening]');
    var panel = scope.querySelector('.denom');
    var toggle = scope.querySelector('[data-denom-toggle]');
    if (!input || !panel || !toggle) return;

    var qtys = Array.prototype.slice.call(panel.querySelectorAll('.denom-qty'));

    function recalc() {
      var total = 0;
      qtys.forEach(function (el) {
        var amount = amountOf(el) * parseFloat(el.getAttribute('data-denom'));
        total += amount;
        var line = el.parentNode.querySelector('[data-denom-line]');
        if (line) {
          line.textContent = amount ? U.money(amount, { bare: true }) : '—';
          line.classList.toggle('on', !!amount);
        }
      });
      total = Math.round(total * 100) / 100;
      var out = panel.querySelector('[data-denom-total]');
      if (out) out.innerHTML = U.money(total);
      if (typeof opts.onTotals === 'function') opts.onTotals(total);
      return total;
    }

    /* الأرقام اللي في الخانات دلوقتي — بتتحفظ مع الحساب */
    function counts() {
      var out = {};
      qtys.forEach(function (el) {
        var n = amountOf(el);
        if (n > 0) out[el.getAttribute('data-denom')] = n;
      });
      return out;
    }
    var push = U.debounce(function () {
      if (typeof opts.onChange === 'function') opts.onChange(counts());
    }, 400);

    function open(on) {
      panel.hidden = !on;
      toggle.classList.toggle('on', !!on);
      toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (!on) return;
      recalc();
      setTimeout(function () {
        try { qtys[0].focus(); } catch (e) {}
        try { panel.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }, 60);
    }

    toggle.onclick = function () { open(panel.hidden); };

    /* أول ما الشاشة تفتح: الإجمالي يتحسب من الأرقام المحفوظة على طول */
    recalc();

    qtys.forEach(function (el) {
      el.addEventListener('input', function () {
        /* أرقام ونقطة بس — مفيش سالب يدخل العدّاد */
        var clean = String(el.value || '').replace(/[^\d.]/g, '');
        if (clean !== el.value) el.value = clean;
        recalc();
        push();
      });
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        /* Enter جوه العدّاد بيحط الإجمالي — مش بيحفظ النموذج اللي وراه */
        e.preventDefault();
        e.stopPropagation();
        var _ap = panel.querySelector('[data-denom-apply]'); if (_ap) _ap.click();
      });
    });

    panel.querySelector('[data-denom-reset]').onclick = function () {
      qtys.forEach(function (el) { el.value = ''; });
      recalc();
      /* «امسح» بيمسح المحفوظ كمان */
      if (typeof opts.onChange === 'function') opts.onChange({});
      try { qtys[0].focus(); } catch (e) {}
    };

    var applyBtn = panel.querySelector('[data-denom-apply]');
    if (applyBtn) applyBtn.onclick = function () {
      var total = recalc();
      /* العدّاد فاضي = مش بنلمس الخانة خالص */
      if (!(total > 0)) { U.toast('العدّاد فاضي — اكتب كام ورقة الأول', 'err'); return; }
      input.value = String(total);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      open(false);
      U.toast('الإجمالي ' + U.money(total) + ' اتحط في الخانة', 'ok');
    };
  }

  window.Denom = { toggleHtml: toggleHtml, html: html, wire: wire, DENOMS: DENOMS };
})();

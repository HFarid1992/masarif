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

  /* كتلة العدّاد نفسها */
  function html() {
    seq += 1;
    var rows = DENOMS.map(function (d) {
      return '<div class="denom-row">' +
        '<span class="denom-face">' + d.face + '<i>ج.م</i></span>' +
        '<input class="input denom-qty" type="number" inputmode="numeric" min="0" step="1" ' +
          'data-denom="' + d.v + '" aria-label="عدد فئة ' + d.face + '">' +
        '<span class="denom-line" data-denom-line>—</span>' +
        '</div>';
    }).join('');
    return '<div class="denom" id="denom-' + seq + '" hidden>' +
      '<div class="denom-grid">' + rows + '</div>' +
      '<div class="total-box denom-total"><span class="lbl">الإجمالي</span>' +
      '<span class="val" data-denom-total>0</span></div>' +
      '<div class="denom-foot">' +
      '<button type="button" class="btn btn-sm btn-ghost" data-denom-reset>امسح</button>' +
      '<button type="button" class="btn btn-sm btn-primary" data-denom-apply>حطّ الإجمالي في الخانة</button>' +
      '</div></div>';
  }

  function amountOf(el) {
    var n = parseFloat(el.value);
    return isFinite(n) && n > 0 ? n : 0;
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
      return total;
    }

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

    qtys.forEach(function (el) {
      el.addEventListener('input', recalc);
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        /* Enter جوه العدّاد بيحط الإجمالي — مش بيحفظ النموذج اللي وراه */
        e.preventDefault();
        e.stopPropagation();
        panel.querySelector('[data-denom-apply]').click();
      });
    });

    panel.querySelector('[data-denom-reset]').onclick = function () {
      qtys.forEach(function (el) { el.value = ''; });
      recalc();
      try { qtys[0].focus(); } catch (e) {}
    };

    panel.querySelector('[data-denom-apply]').onclick = function () {
      var total = recalc();
      input.value = total ? String(total) : '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      open(false);
      U.toast(total ? 'الإجمالي ' + U.money(total) + ' اتحط في الخانة' : 'العدّاد فاضي', total ? 'ok' : 'err');
    };
  }

  window.Denom = { toggleHtml: toggleHtml, html: html, wire: wire, DENOMS: DENOMS };
})();

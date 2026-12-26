/* سحب واحد لكل القوايم والكروت — مفيش HTML5 drag خالص (مفيش overlay ولا ghost ولا tooltip).
   حساسية ٦px: أول ما تحرّك ٦px في أي اتجاه، العنصر بيتنقل مكان أقرب عنصر في اتجاه الحركة
   (شغال للقوايم العمودية والأفقية وشبكات الكروت). */
(function () {
  'use strict';
  var SENS = 6;

  function attach(root, opts) {
    opts = opts || {};
    var key = '__drag_' + (opts.key || 'default');
    if (root[key]) return;            /* مفيش تسجيل مرتين على نفس الشاشة */
    root[key] = 1;
    var st = null, moved = false, x0 = 0, y0 = 0, hintEl = null;

    function items(group) {
      return Array.prototype.slice.call(root.querySelectorAll('[data-drag-list="' + group + '"]'));
    }
    function idOf(el) { return el ? (el.getAttribute('data-drag-item') || '') : ''; }
    function clearMarks() {
      hintEl = null;
      Array.prototype.forEach.call(root.querySelectorAll('.dragging'), function (x) { x.classList.remove('dragging'); });
      Array.prototype.forEach.call(root.querySelectorAll('.drop-hint'), function (x) { x.classList.remove('drop-hint'); });
    }
    function cancel() { st = null; moved = false; clearMarks(); }

    root.addEventListener('dragstart', function (e) { e.preventDefault(); });

    root.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest && e.target.closest('button,input,select,textarea,a')) return;
      var el = e.target.closest ? e.target.closest('[data-drag-item]') : null;
      if (!el || !root.contains(el)) return;
      if (opts.can && !opts.can()) return;
      st = { el: el, id: idOf(el), group: el.getAttribute('data-drag-list'), pid: e.pointerId };
      x0 = e.clientX; y0 = e.clientY; moved = false;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });

    /* أقرب عنصر في اتجاه الحركة (بيشتغل مع أي شكل قايمة) */
    function nearestAhead(e) {
      var dx = e.clientX - x0, dy = e.clientY - y0;
      var list = items(st.group);
      var best = null, bestD = Infinity;
      list.forEach(function (el) {
        if (el === st.el) return;
        var r = el.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var vx = cx - x0, vy = cy - y0;
        var dot = vx * dx + vy * dy;
        if (dot <= 0) return;                 /* مش في اتجاه الحركة */
        var d = vx * vx + vy * vy;
        if (d < bestD) { bestD = d; best = el; }
      });
      return best;
    }

    root.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.pid) return;
      if (!moved) {
        var ddx = e.clientX - x0, ddy = e.clientY - y0;
        if ((ddx * ddx + ddy * ddy) < SENS * SENS) return;
        moved = true;
        st.el.classList.add('dragging');
      }
      try { e.preventDefault(); } catch (err) {}
      var list = items(st.group);
      var i = list.indexOf(st.el);
      if (i < 0) return;
      var target = nearestAhead(e);
      if (target) {
        var j = list.indexOf(target);
        if (j >= 0 && j !== i) {
          if (j > i) st.el.parentNode.insertBefore(st.el, target.nextElementSibling);
          else st.el.parentNode.insertBefore(st.el, target);
          x0 = e.clientX; y0 = e.clientY;      /* نكمل الحركة من المكان الجديد */
          list = items(st.group);
          i = list.indexOf(st.el);
        }
      }
      var under = document.elementFromPoint(e.clientX, e.clientY);
      var over = under && under.closest ? under.closest('[data-drag-list="' + st.group + '"]') : null;
      if (over === st.el) over = null;
      if (over !== hintEl) {
        if (hintEl) hintEl.classList.remove('drop-hint');
        if (over) over.classList.add('drop-hint');
        hintEl = over;
      }
    });

    function end() {
      if (!st) return;
      var d = st;
      st = null;
      var wasMoved = moved;
      moved = false;
      /* ١) نشيل علامات السحب الأول (opacity كانت بتخلي المتصفح يعمل طبقة منفصلة للعنصر)
         ٢) نلغي الـ pointer capture
         ٣) نستنى فريمين قبل إعادة الرسم — عشان المتصفح يقفل طبقة السحب قبل ما العنصر يتمسح.
         من غير كده إيدج/كروم أحيانًا بيسيب صورة قديمة من الطبقة على الشاشة جنب الجديدة. */
      clearMarks();
      try { if (d.el && d.el.releasePointerCapture) d.el.releasePointerCapture(d.pid); } catch (err) {}
      if (!wasMoved) return;
      function commit() {
        var ids = items(d.group).map(idOf).filter(Boolean);
        var ok = false;
        try { ok = !!(opts.commit && opts.commit(ids, d.group)); } catch (err) { ok = false; }
        /* إعادة رسم واحدة كاملة من الترتيب المحفوظ */
        if (opts.render) opts.render();
        if (ok && window.U && opts.toastText !== false) U.toast(opts.toastText || 'اتغيّر الترتيب', 'ok');
      }
      if (window.requestAnimationFrame) {
        requestAnimationFrame(function () { requestAnimationFrame(commit); });
      } else {
        commit();
      }
    }

    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', cancel);
    window.addEventListener('pointerup', end);
    window.addEventListener('blur', cancel);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cancel(); });
  }

  window.Drag = { attach: attach, SENS: SENS };
})();

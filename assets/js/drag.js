/* سحب بالطريقة الأصلية للمتصفح (HTML5 drag & drop) — نفس فكرة أي قايمة ترتيب:
   العنصر المسحوب بياخد شبح كامل المحتوى، وفي مكانه بيتحط Placeholder فاضي،
   وباقي العناصر بتتحرك حواليه. مفيش أي عنصر بيتفضّى ومفيش رسم أثناء السحب. */
(function () {
  'use strict';
  var SENS = 6;

  function attach(root, opts) {
    opts = opts || {};
    var key = '__drag2_' + (opts.key || 'default');
    if (root[key]) return;
    root[key] = 1;

    var src = null, ph = null, group = '', listParent = null;

    function items(g) {
      /* القايمة = أولاد نفس الأب (عشان لو نفس النوع متكرر في أكتر من مكان في الشاشة) */
      if (listParent) {
        return Array.prototype.filter.call(listParent.children, function (el) {
          return el.getAttribute && el.getAttribute('data-drag-item') && el.getAttribute('data-drag-list') === g;
        });
      }
      var direct = Array.prototype.slice.call(root.querySelectorAll('[data-drag-list="' + g + '"]'));
      if (direct.length === 1) {
        var inner = Array.prototype.slice.call(direct[0].querySelectorAll('[data-drag-item]'));
        if (inner.length > 1) return inner;
      }
      return direct;
    }
    function idOf(el) { return el ? (el.getAttribute('data-drag-item') || '') : ''; }
    function findListParent(el, g) {
      var p = el.parentNode;
      while (p && p !== root && p.nodeType === 1) {
        var n = Array.prototype.filter.call(p.children, function (c) {
          return c.getAttribute && c.getAttribute('data-drag-list') === g;
        }).length;
        if (n > 1) return p;
        p = p.parentNode;
      }
      return el.parentNode;
    }
    function groupOf(el) {
      if (!el) return '';
      var g = el.getAttribute('data-drag-list');
      if (g) return g;
      var c = el.closest ? el.closest('[data-drag-list]') : null;
      return c ? (c.getAttribute('data-drag-list') || '') : '';
    }

    function clearAll() {
      if (ph && ph.parentNode) ph.parentNode.removeChild(ph);
      ph = null;
      if (src) {
        src.style.visibility = '';
        src.classList.remove('dragging');
      }
      src = null;
      listParent = null;
    }

    /* بداية السحب: شبح كامل المحتوى + Placeholder فاضي في مكان العنصر */
    root.addEventListener('dragstart', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-drag-item]') : null;
      if (!el || !root.contains(el)) return;
      if (opts.can && !opts.can()) { e.preventDefault(); return; }
      src = el;
      group = groupOf(el);
      listParent = findListParent(el, group);
      var r = el.getBoundingClientRect();
      var ghost = el.cloneNode(true);
      ghost.style.cssText += ';position:fixed;left:-9999px;top:0;width:' + r.width + 'px;height:' + r.height + 'px;opacity:1;pointer-events:none;z-index:9999;';
      document.body.appendChild(ghost);
      try { e.dataTransfer.setDragImage(ghost, r.width / 2, r.height / 2); } catch (err) {}
      setTimeout(function () { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 0);
      try { e.dataTransfer.setData('text/plain', idOf(el)); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}

      ph = document.createElement('div');
      ph.className = 'drag-placeholder';
      ph.style.width = r.width + 'px';
      ph.style.height = r.height + 'px';
      el.parentNode.insertBefore(ph, el.nextElementSibling);
      el.style.visibility = 'hidden';
      el.classList.add('dragging');
    });

    /* أثناء السحب: الـ Placeholder بيتحرك مع المؤشر — مفيش أي إعادة رسم */
    /* تحديد المكان اللي الـ Placeholder هيروحه حسب إحداثيات المؤشر */
    function place(x, y) {
      if (!src || !ph) return false;
      var under = document.elementFromPoint(x, y);
      var grp = items(group);
      var over = null, node = under;
      while (node && node !== root) {
        if (grp.indexOf(node) >= 0) { over = node; break; }
        node = node.parentNode;
      }
      if (!over || over === src) return false;
      var r = over.getBoundingClientRect();
      var i = grp.indexOf(over);
      var other = grp[i > 0 ? i - 1 : i + 1];
      var or = other ? other.getBoundingClientRect() : null;
      var horizontal = or ? Math.abs(or.top - r.top) < Math.min(or.height, r.height) * 0.6 : false;
      var before = horizontal ? (x > r.left + r.width / 2) : (y < r.top + r.height / 2);
      var box2 = listParent || over.parentNode;
      if (before) box2.insertBefore(ph, over);
      else box2.insertBefore(ph, over.nextElementSibling);
      return true;
    }
    function onOver(e) {
      if (!src || !ph) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
      place(e.clientX, e.clientY);
    }
    root.addEventListener('dragenter', onOver);
    root.addEventListener('dragover', onOver);

    /* أزرار ترتيب احتياطية: بتظهر على العنصر عند المرور (أو التحديد) — بتتحرك خطوة وتتحفظ فورًا */
    function ensureArrows() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-drag-item]'), function (el) {
        if (el.querySelector('.ord-btns')) return;
        var box = document.createElement('span');
        box.className = 'ord-btns';
        box.innerHTML = '<button type="button" class="ord-btn" data-ord="up" title="طلّع فوق" aria-label="طلّع فوق">▲</button>' +
                        '<button type="button" class="ord-btn" data-ord="down" title="نزّل تحت" aria-label="نزّل تحت">▼</button>';
        el.appendChild(box);
      });
    }
    /* الأزرار الاحتياطية مش بتشتغل غير لما المفتاح ده يتفتح (window.DRAG_ARROWS = true) */
    if (window.DRAG_ARROWS === true) {
      root.addEventListener('mouseover', ensureArrows);
      root.addEventListener('focusin', ensureArrows);
      setTimeout(ensureArrows, 300);
    }

    /* أزرار ▲▼: بتستخدم دوال الترتيب الموجودة في الموديل (خطوة واحدة + حفظ فوري) */
    function moveOne(group, id, up, neighbourId) {
      if (group.indexOf('pitem|') === 0) return M.movePartyItemTo(group.slice(6), id, neighbourId, !up);
      if (group === 'party') return M.movePartyTo(id, neighbourId, !up);
      if (group === 'acc') return M.moveAccountTo(id, neighbourId, !up);
      if (group === 'card') return M.moveCardTo(id, neighbourId, !up);
      return M.moveCategoryTo(id, neighbourId, !up);
    }
    root.addEventListener('pointerdown', function (e) {
      if (window.DRAG_ARROWS !== true) return;
      var b = e.target && e.target.closest ? e.target.closest('[data-ord]') : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      var el = b.closest('[data-drag-item]');
      if (!el) return;
      var g = el.getAttribute('data-drag-list');
      var list = items(g);
      var i = list.indexOf(el);
      var up = b.getAttribute('data-ord') === 'up';
      var j = up ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return;
      var ok = false;
      try { ok = moveOne(g, idOf(el), up, idOf(list[j])) !== false; } catch (err) { ok = false; }
      if (opts.render) opts.render();
      if (ok && window.U && opts.toastText !== false) U.toast(opts.toastText || 'اتغيّر الترتيب', 'ok');
    }, true);

    function finish(commit) {
      if (!src) return;
      var s = src, g = group;
      if (commit && ph && ph.parentNode) ph.parentNode.insertBefore(s, ph);
      var ids = items(g).map(idOf).filter(Boolean);
      clearAll();
      if (!commit) return;
      var ok = false;
      try { ok = !!(opts.commit && opts.commit(ids, g)); } catch (err) { ok = false; }
      if (opts.render) opts.render();
      if (ok && window.U && opts.toastText !== false) U.toast(opts.toastText || 'اتغيّر الترتيب', 'ok');
    }

    root.addEventListener('drop', function (e) {
      if (!src) return;
      e.preventDefault();
      finish(true);
    });
    root.addEventListener('dragend', function (e) {
      /* لو الـ drop ماوصلش (أو حصل خارج القايمة) بنحط العنصر في آخر مكان تحت المؤشر
         ونحفظ الترتيب اللي باين قدامه */
      if (src && ph && ph.parentNode) {
        try { place(e.clientX, e.clientY); } catch (err) {}
        finish(true);
      } else finish(false);
      setTimeout(ensureArrows, 50);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') clearAll(); });
  }

  window.Drag = { attach: attach, SENS: SENS };
})();

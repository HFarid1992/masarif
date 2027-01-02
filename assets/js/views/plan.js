/* صفحات: الميزانية، التقارير، الإعدادات */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  /* ============================ إدارة الأصناف ============================ */
  /* صنف رئيسي وجواه بنود — بيستخدمها كارت الإعدادات للمالك والعضو */
  function catsManager(kind) {
    kind = kind || 'expense';
    var canEdit = VH.can('add_categories');

    function moveBtns(c, sib, small) {
      var i = sib.indexOf(c);
      var sz = small ? 10 : 14;
      var box = small ? 'width:18px;height:18px' : '';
      return '<button type="button" class="icon-btn" style="' + box + '" data-cat-move="up" data-cat-id="' + c.id + '"' +
          (i <= 0 ? ' disabled' : '') + ' title="طلّعه فوق" aria-label="طلّعه فوق">' + U.icon('arrowUp', sz) + '</button>' +
        '<button type="button" class="icon-btn" style="' + box + '" data-cat-move="down" data-cat-id="' + c.id + '"' +
          (i < 0 || i >= sib.length - 1 ? ' disabled' : '') + ' title="نزّله تحت" aria-label="نزّله تحت">' + U.icon('arrowDown', sz) + '</button>';
    }

    function mainRow(m, sib) {
      var kids = M.childrenOf(m.id);
      return '<div class="cat-main" data-cat-row="' + m.id + '" data-drag-item="' + m.id + '" data-drag-list="main|' + m.kind + '" draggable="true">' +
        '<div class="row-between" style="gap:8px">' +
        '<div class="row" style="gap:8px;min-width:0">' +
        (canEdit ? '<span class="drag-handle" aria-label="اسحب لتغيير الترتيب">' + U.icon('more', 14) + '</span>' : '') +
        '<span class="cat-dot" style="background:' + M.catColor(m) + '"></span>' +
        '<b style="font-size:13.5px">' + U.esc(m.name) + '</b>' +
        (kids.length ? '<span class="badge soft">' + kids.length + ' بند</span>' : '') + '</div>' +
        (canEdit ? '<div class="row" style="gap:2px">' +
          '<button type="button" class="btn btn-sm btn-ghost" data-add-item="' + m.id + '">＋ بند</button>' +
          '<button type="button" class="icon-btn" data-edit-cat="' + m.id + '" title="تعديل الاسم واللون">' + U.icon('edit', 15) + '</button>' +
          '<button type="button" class="icon-btn" data-del-cat="' + m.id + '" title="حذف">' + U.icon('trash', 15) + '</button></div>' : '') +
        '</div>' +
        (kids.length
          ? '<div class="row wrap" style="gap:6px;margin:8px 14px 0 0">' + kids.map(function (k) {
              return '<span class="badge' + (canEdit ? ' badge-edit' : '') + '" style="padding:5px 10px"' + (canEdit ? ' data-edit-cat="' + k.id + '" data-cat-row="' + k.id + '" data-drag-item="' + k.id + '" data-drag-list="item|' + k.parentId + '" draggable="true"' : '') + '><span class="cat-dot" style="background:' + M.catColor(k) + '"></span>' + U.esc(k.name) +
                (canEdit ? ' ' +
                  '<button type="button" class="icon-btn" style="width:18px;height:18px" data-edit-cat="' + k.id + '" title="تعديل">' + U.icon('edit', 11) + '</button>' +
                  '<button type="button" class="icon-btn" style="width:18px;height:18px" data-del-cat="' + k.id + '" title="حذف">' + U.icon('x', 11) + '</button>' : '') +
                '</span>';
            }).join('') + '</div>'
          : '') +
        '</div>';
    }

    function kindBlock(kind, label) {
      var mains = M.mainCats(kind);
      /* خانة الإضافة فوق في كل التابات — زي تاب السلف بالظبط */
      var addForm = canEdit
        ? '<form data-add-cat="' + kind + '" class="row wrap" style="gap:8px;margin:0 0 14px">' +
          '<input class="input grow" name="name" placeholder="اسم جديد…" style="height:40px">' +
          '<button class="btn btn-sm btn-primary" type="submit">＋ ضيف</button></form>'
        : '';
      return '<div style="margin-bottom:16px"><div class="lbl-sm" style="margin-bottom:8px">' + label + '</div>' +
        addForm +
        (mains.length ? mains.map(function (m) { return mainRow(m, mains); }).join('') : '<div class="small muted" style="margin-bottom:8px">مفيش أصناف لسه</div>') +
        '</div>';
    }

    var isInc = kind === 'income';
    return '<div class="card">' + VH.cardHead(isInc ? 'مصادر الدخل' : 'الأصناف', 'صنف رئيسي وجواه بنود — البنود بتتجمع تحت رئيسيها') +
      '<div class="card-pad">' + kindBlock(kind, isInc ? 'مصادر الدخل' : 'أصناف المصاريف') + '</div></div>';
  }

  /* ============================ الميزانية ============================ */
  Views.budget = {
    title: 'الميزانية',
    icon: 'target',
    sub: function () { return 'حدّد سقف شهري لكل فئة وتابع استهلاكه'; },

    render: function () {
      var m = M.state.month;
      var bt = M.budgetTotals(m);
      var totalBudget = bt.budget, totalSpent = bt.spent;
      var remain = U.round2(totalBudget - totalSpent);

      var html = '<div class="grid kpis" style="margin-bottom:16px">' +
        VH.kpi({ label: 'ميزانية الشهر', value: totalBudget, icon: 'target', hint: '<span>' + U.monthLabel(m) + '</span>' }) +
        VH.kpi({ label: 'المصروف', value: totalSpent, icon: 'arrowUp', cls: 'neg', hint: '<span>' + Math.round(U.pct(totalSpent, totalBudget || 1)) + '% من الميزانية</span>' }) +
        VH.kpi({ label: 'الباقي', value: remain, icon: 'wallet', hint: remain > 0 ? '<span style="color:var(--income)">لسه معاك</span>' : remain === 0 ? '<span>خلصت الميزانية بالظبط</span>' : '<span style="color:var(--expense)">تعديت الميزانية</span>' }) +
        VH.kpi({ label: 'متوسط اليوم', value: Math.round(totalSpent / Math.max(1, new Date().getDate())), icon: 'clock', hint: '<span>بناءً على أيام الشهر</span>' }) +
        '</div>';

      html += '<div class="card">' + VH.cardHead('ميزانية كل فئة', (VH.can('budgets') ? 'اكتب السقف الشهري — بيتحفظ لوحده' : 'سقف شهري لكل فئة')) +
        '<div class="table-wrap"><table class="tb"><thead><tr>' +
        '<th>الفئة</th><th>الميزانية</th><th>المصروف</th><th style="width:30%">الاستهلاك</th><th></th>' +
        '</tr></thead><tbody>';

      /* صف في جدول الميزانية.
         opts: { sub, toggle:{open}, hint, readonly, inputId, name } */
      function budgetRow(c, b, spent, opts) {
        opts = opts || {};
        var isSub = !!opts.sub;
        /* المقارنة بالقرش مش بالكسر العائم: 185.39 مصروف على 185.39 ميزانية مش «زيادة» */
        var over = b > 0 && U.cmpMoney(spent, b) > 0;
        var p = b > 0 ? U.pct(U.round2(spent), U.round2(b)) : 0;
        var inputId = opts.inputId || c.id;
        var nm = opts.name || c.name;
        return '<tr data-cat="' + c.id + '"' + (isSub ? ' class="sub"' : '') + '>' +
          '<td><div class="row" style="gap:8px' + (isSub ? ';padding-right:18px' : '') + '">' +
          (opts.toggle ? VH.chev(c.id, opts.toggle.open) : '<span style="width:22px;display:inline-block"></span>') +
          '<span class="cat-dot" style="background:' + M.catColor(c) + ';opacity:' + (isSub ? '.7' : '1') + '"></span>' +
          (isSub ? '<span class="muted">— ' + U.esc(nm) + '</span>' : '<b>' + U.esc(nm) + '</b>') + '</div></td>' +
          '<td>' + (!opts.readonly && VH.can('budgets')
            ? '<input class="input" style="height:36px;width:110px;font-size:13px" type="number" step="any" min="0" value="' + b + '" data-budget="' + inputId + '">'
            : '<span class="num">' + U.money(b) + '</span>') +
            (opts.hint ? '<div class="small muted" style="margin-top:3px">' + opts.hint + '</div>' : '') + '</td>' +
          '<td class="num exp">' + U.money(spent) + '</td>' +
          '<td>' + (b
            ? '<div class="progress ' + (over ? 'over' : p > 80 ? 'warn' : '') + '"><i style="width:' + Math.min(100, p) + '%"></i></div>' +
              '<div class="small muted" style="margin-top:3px">' + Math.round(p) + '%' + (over ? ' — تعديت الميزانية' : '') + '</div>'
            : '<span class="small muted">بدون سقف</span>') + '</td>' +
          '<td>' + (over ? '<span class="badge out">زيادة</span>' : '') + '</td>' +
          '</tr>';
      }
      M.mainCats('expense').forEach(function (mn) {
        var kids = M.childrenOf(mn.id);
        var open = VH.catOpen(mn.id);
        /* الصف الرئيسي = إجمالي ميزانية كل بنوده، ومعاهم «بند رئيسي» (سقف الصنف نفسه) */
        var eff = M.effectiveBudget(mn.id);
        html += budgetRow(mn, eff.amount, M.spentInCategory(mn.id, m),
          { toggle: { open: open }, hint: 'إجمالي البنود', readonly: true });
        if (!open) return;
        /* «بند رئيسي»: سقف الصنف الرئيسي نفسه، بيتعامل زي أي بند */
        html += budgetRow(mn, M.budgetFor(mn.id), M.directSpent(mn.id, m),
          { sub: true, name: 'بند رئيسي', inputId: mn.id });
        kids.forEach(function (k) {
          html += budgetRow(k, M.budgetFor(k.id), M.directSpent(k.id, m), { sub: true });
        });
      });

      html += '</tbody></table></div></div>';

      return html;
    },

    mount: function (root) {
      U.on(root, 'change', '[data-budget]', function (e, el) {
        M.setBudget(el.getAttribute('data-budget'), U.num(el.value));
        U.toast('تم حفظ الميزانية', 'ok');
        App.render();
      });
    }
  };

  /* ============================ التقارير ============================ */
  Views.reports = {
    title: 'التقارير',
    icon: 'chart',
    sub: function () { return 'مقارنة الشهور وتفصيل المصاريف'; },

    render: function () {
      var m = M.state.month;
      var s = M.monthStats(m);
      var prev = M.monthStats(U.shiftMonth(m, -1));
      var series = M.monthlySeries(6);

      var hasBars = series.some(function (x) { return x.income || x.expense; });
      var bars = hasBars
        ? Charts.bars(series.map(function (x) { return { label: U.monthLabel(x.key), income: x.income, expense: x.expense }; }),
            { incomeColor: 'var(--brand-ink)', expenseColor: 'var(--legend-expense)', incomeLabel: 'دخل الشهر', expenseLabel: 'مصاريف الشهر' })
        : VH.empty({ icon: 'chart', title: 'لسه مفيش أرقام', text: 'سجّل حركات وهتلاقي هنا مقارنة الشهور.' });

      var monthRows = series.slice().reverse().map(function (x) {
        return '<tr><td>' + U.monthLabel(x.key) + '</td>' +
          '<td class="num inc">' + U.money(x.income) + '</td>' +
          '<td class="num exp">' + U.money(x.expense) + '</td>' +
          '<td class="num">' + U.money(x.net) + '</td></tr>';
      }).join('');

      var prevMonth = U.shiftMonth(m, -1);
      function catRow(c, amount, isSub, bold, toggle) {
        var prevAmt = isSub ? M.directSpent(c.id, prevMonth) : M.spentInCategory(c.id, prevMonth);
        var diff = prevAmt ? Math.round(((amount - prevAmt) / prevAmt) * 100) : null;
        return '<tr' + (isSub ? ' class="sub"' : '') + '><td><div class="row" style="gap:8px' + (isSub ? ';padding-right:18px' : '') + '">' +
          (toggle ? VH.chev(c.id, toggle.open) : '<span style="width:22px;display:inline-block"></span>') +
          '<span class="cat-dot" style="background:' + M.catColor(c) + ';opacity:' + (isSub ? '.7' : '1') + '"></span>' +
          (bold ? '<b>' + U.esc(c.name) + '</b>' : U.esc(c.name)) + '</div></td>' +
          '<td class="num' + (bold ? '' : ' muted') + '">' + U.money(amount) + '</td>' +
          '<td class="num muted">' + Math.round(U.pct(amount, s.expense)) + '%</td>' +
          '<td class="num muted">' + (prevAmt ? U.money(prevAmt) : '—') + '</td>' +
          '<td>' + (diff === null ? '<span class="muted">—</span>' : Math.abs(diff) < 1 ? '<span class="muted">زي الشهر اللي فات</span>' : '<span class="delta ' + (diff > 0 ? 'down' : 'up') + '">' + (diff > 0 ? '▲' : '▼') + ' ' + Math.abs(diff) + '%</span>') + '</td></tr>';
      }
      var catRows = M.rollupMain('expense', m).filter(function (r) { return r.total > 0; }).map(function (r) {
        var kids = r.items.filter(function (i) { return i.amount > 0; });
        var open = VH.catOpen(r.id);
        var out = catRow(r.cat, r.total, false, true, kids.length ? { open: open } : null);
        if (!open) return out;
        kids.forEach(function (i) {
          out += catRow(i.cat, i.amount, true, false);
        });
        if (r.own > 0 && kids.length) {
          out += '<tr class="sub"><td><div class="row" style="padding-right:18px"><span class="muted">— على الصنف الرئيسي نفسه</span></div></td>' +
            '<td class="num muted">' + U.money(r.own) + '</td><td class="num muted">' + Math.round(U.pct(r.own, s.expense)) + '%</td>' +
            '<td class="num muted">' + (M.directSpent(r.id, prevMonth) ? U.money(M.directSpent(r.id, prevMonth)) : '—') + '</td><td><span class="muted">—</span></td></tr>';
        }
        return out;
      }).join('');

      var exportBar = '<div class="card" style="margin-bottom:14px"><div class="card-pad row-between" style="gap:12px;flex-wrap:wrap">' +
        '<div><b style="font-size:14px">تصدير التقرير</b>' +
        '<div style="font-size:12px;color:var(--ink-3);margin-top:2px">Excel أو PDF — اختار الفترة والأقسام</div></div>' +
        '<button class="btn btn-primary" data-export-open>' + U.icon('download', 17) + ' تصدير</button>' +
        '</div></div>';

      var html = exportBar + '<div class="grid g-2" style="margin-bottom:16px">' +
        '<div class="card">' + VH.cardHead('دخل الشهر ومصاريف الشهر', 'أخضر: دخل الشهر · أحمر: مصاريف الشهر') + '<div class="card-pad">' + bars +
        '<div class="bars-legend" style="justify-content:center;margin-top:6px"><span style="color:var(--brand-ink)"><i style="background:var(--brand-ink)"></i>دخل الشهر</span><span style="color:var(--legend-expense)"><i style="background:var(--legend-expense)"></i>مصاريف الشهر</span></div></div></div>' +
        '<div class="card">' + VH.cardHead('ملخص الشهور', 'الشهر الحالي ' + U.monthLabel(m)) +
        '<div class="table-wrap"><table class="tb"><thead><tr><th>الشهر</th><th style="color:var(--money-in)">دخل الشهر</th><th style="color:var(--red)">مصاريف الشهر</th><th>الصافي</th></tr></thead><tbody>' +
        monthRows + '</tbody></table></div></div>' +
        '</div>';

      html += '<div class="card">' + VH.cardHead('مصاريف ' + U.monthLabel(m) + ' حسب الفئة', 'المقارنة بالشهر اللي فات') +
        '<div class="table-wrap"><table class="tb"><thead><tr><th>الفئة</th><th>المبلغ</th><th>النسبة</th><th>الشهر السابق</th><th>التغيير</th></tr></thead><tbody>' +
        (catRows || '<tr><td colspan="5"><div class="empty" style="padding:26px">مفيش مصاريف الشهر ده</div></td></tr>') +
        '</tbody></table></div></div>';

      return html;
    },

    mount: function (root) {
      U.on(root, 'click', '[data-export-open]', function () {
        if (window.EXPORT && window.EXPORT.open) window.EXPORT.open();
        else U.toast('التصدير مش متاح دلوقتي', 'err');
      });
    }
  };

  /* ============================ الإعدادات ============================ */
  var PERM_LABELS = {
    tx_expense: 'مصروف', tx_income: 'دخل', tx_transfer: 'تحويلات', tx_loan: 'سلف',
    accounts: 'الأرصدة', cards: 'الكروت', reports: 'التقارير',
    add_txn: 'يضيف حركة', edit_txn: 'يعدل حركة', delete_txn: 'يحذف حركة',
    edit_accounts: 'يعدل حسابات', edit_cards: 'يعدل كروت', add_categories: 'يضيف أصناف'
  };
  var VIEW_KEYS = ['tx_expense', 'tx_income', 'tx_transfer', 'tx_loan', 'accounts', 'cards', 'reports'];
  var EDIT_KEYS = ['add_txn', 'edit_txn', 'delete_txn', 'edit_accounts', 'edit_cards', 'add_categories'];

  function permsSummary(perms) {
    var p = Auth.effective('member', perms || {});
    var bits = [];
    VIEW_KEYS.forEach(function (k) { if (p[k]) bits.push(PERM_LABELS[k]); });
    var ed = EDIT_KEYS.filter(function (k) { return p[k]; }).map(function (k) { return PERM_LABELS[k]; });
    return {
      view: bits.length ? bits.join(' · ') : 'مفيش حاجة',
      edit: ed.length ? ed.join(' · ') : 'اطلاع فقط'
    };
  }

  /* كارت المظهر — فاتح/غامق، بيتحفظ على الجهاز */
  function appearanceCard() {
    var T = window.Theme;
    var dark = T ? T.current() === 'dark' : false;
    var chosen = T ? T.hasChoice() : false;
    return '<div class="card">' + VH.cardHead('المظهر', dark ? 'غامق' : 'فاتح') +
      '<div class="card-pad">' +
      '<div class="setting-row"><div><div class="s-t">الوضع الغامق</div>' +
      '<div class="s-s">' + (chosen
        ? 'الاختيار محفوظ على الجهاز ده — وبيمشي على كل صفحات التطبيق.'
        : 'دلوقتي بيمشي على إعداد الجهاز (الموبايل أو الكمبيوتر). أول ما تختار بنفسك، الاختيار بيتحفظ على الجهاز ده.') + '</div></div>' +
      '<label class="switch"><input type="checkbox" id="th-dark"' + (dark ? ' checked' : '') + '><span class="track"></span></label></div>' +
      (chosen ? '<div class="row" style="margin-top:10px"><button class="btn btn-sm btn-ghost" data-theme-auto>ارجع لوضع الجهاز</button></div>' : '') +
      '<div class="help" style="margin-top:10px">الزرار ده موجود كمان في القائمة وعلى شاشة الدخول، فتقدر تبدّل من أي مكان. الإعداد بيتحفظ على الجهاز ده بس ومش بيتزامن.</div>' +
      '</div></div>';
  }

  /* ---------- ربط أحداث الأصناف والأطراف (صفحة «الأصناف والأطراف») ---------- */
  function bindCatsParties(root) {
    /* إضافة صنف رئيسي أو بند */
    U.on(root, 'submit', '[data-add-cat]', function (e, el) {
      e.preventDefault();
    var kind = el.getAttribute('data-add-cat');
    var name = (el.querySelector('[name=name]').value || '').trim();
    var parentEl = el.querySelector('[name=parent]');
    var parent = parentEl ? (parentEl.value || null) : null;
      var inName = el.querySelector('[name=name]');
      if (!name) { U.toast('اكتب الاسم', 'err'); return; }
      var scope0 = M.db.categories.filter(function (x) {
        return parent ? x.parentId === parent : (!x.parentId && x.kind === kind);
      });
      if (M.dupIn(scope0, name)) { VH.nameErr(inName, true); if (inName) inName.focus(); return; }
      VH.nameErr(inName, false);
      M.addCategory(name, kind, parent);
      U.toast(parent ? 'تم إضافة البند' : 'تم إضافة الصنف', 'ok');
      App.render();
    });

    /* بند جديد جوه صنف */
    U.on(root, 'click', '[data-add-item]', function (e, el) {
    var mainId = el.getAttribute('data-add-item');
    var main = M.category(mainId);
      U.modal({
        title: 'بند جديد جوه «' + (main ? main.name : '') + '»',
        body: '<form id="item-form" class="form-grid"><div class="field span2"><label for="it-name">اسم البند</label>' +
          '<input id="it-name" class="input" placeholder="مثال: أكل"><div class="hint">البند بيتجمع تحت الصنف الرئيسي في التقارير والميزانية.</div></div></form>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="item-form">ضيف البند</button>',
        onMount: function (m, close) {
        var inp = m.querySelector('#it-name');
          setTimeout(function () { if (inp) inp.focus(); }, 70);
          m.querySelector('#item-form').onsubmit = function (ev) {
            ev.preventDefault();
          var nm = (inp.value || '').trim();
            if (!nm) { U.toast('اكتب اسم البند', 'err'); return; }
            var sibs = M.db.categories.filter(function (x) { return x.parentId === mainId; });
            if (M.dupIn(sibs, nm)) { VH.nameErr(inp, true); inp.focus(); return; }
            M.addCategory(nm, main ? main.kind : 'expense', mainId);
            close(); U.toast('تم إضافة البند', 'ok'); App.render();
          };
        }
      });
    });

    /* تعديل صنف أو بند: الاسم واللون والصنف الرئيسي */
    U.on(root, 'click', '[data-edit-cat]', function (e, el) {
      /* ضغطة على سهم الترتيب أو زرار الحذف جوه الصف مش معناها «عدّل» */
      if (e.target && e.target.closest && e.target.closest('[data-cat-move],[data-del-cat]')) return;
      /* لو كان سحب فعلي، مش بنفتح التعديل */
      if (Date.now() < suppressClickUntil) return;
    var c = M.category(el.getAttribute('data-edit-cat'));
      if (!c) return;
    var isItem = !!c.parentId;
    var parentOpts = '';
      if (isItem) {
        var pk = c.kind || ((M.category(c.parentId) || {}).kind) || 'expense';
        var mainsForItem = M.mainCats(pk).filter(function (x) { return x.id !== c.id; });
        parentOpts = '<div class="field span2" style="margin-top:4px"><label for="ed-parent">الصنف الرئيسي</label><select id="ed-parent" class="select">' +
          mainsForItem.map(function (x) {
            return '<option value="' + x.id + '"' + (x.id === c.parentId ? ' selected' : '') + '>' + U.esc(x.name) + '</option>';
          }).join('') + '</select></div>';
      }
      U.modal({
        title: 'تعديل ' + (isItem ? 'البند' : 'الصنف'),
        body: '<form id="ed-form" class="form-grid">' +
          '<div class="field span2"><label for="ed-name">الاسم</label><input id="ed-name" class="input" value="' + U.esc(c.name) + '"></div>' +
          (isItem ? '' : VH.colorField('cat-color', M.catColor(c), 'اللون', 'لون الصنف الرئيسي بيسري على كل بنوده.')) +
          parentOpts +
          '</form>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="ed-form">حفظ</button>',
        onMount: function (m, close) {
        var inp = m.querySelector('#ed-name');
        var getCatColor = isItem ? null : VH.colorWire(m, 'cat-color', M.catColor(c));
          setTimeout(function () { if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (err) {} } }, 70);
          m.querySelector('#ed-form').onsubmit = function (ev) {
            ev.preventDefault();
          var nm = (inp.value || '').trim();
            if (!nm) { U.toast('اكتب الاسم', 'err'); return; }
          var patch = isItem ? { name: nm } : { name: nm, color: (getCatColor && getCatColor()) || M.catColor(c) };
          var psel = m.querySelector('#ed-parent');
            if (psel) patch.parentId = psel.value;
            var tgt = patch.parentId != null ? patch.parentId : c.parentId;
            var sameScope = M.db.categories.filter(function (x) {
              return x.id !== c.id && (tgt ? x.parentId === tgt : (!x.parentId && x.kind === c.kind));
            });
            if (M.dupIn(sameScope, nm)) { VH.nameErr(inp, true); inp.focus(); return; }
            M.updateCategory(c.id, patch);
            close();
            U.toast('تم حفظ التعديل', 'ok');
            App.render();
          };
        }
      });
    });

    var partyForm = root.querySelector('#party-form');
    if (partyForm) partyForm.onsubmit = function (e) {
      e.preventDefault();
    var nm = (new FormData(partyForm).get('name') || '').trim();
      var pInput = partyForm.querySelector('[name=name]');
      if (!nm) { U.toast('اكتب الاسم', 'err'); return; }
      if (M.dupIn(M.db.parties, nm)) { VH.nameErr(pInput, true); if (pInput) pInput.focus(); return; }
      VH.nameErr(pInput, false);
      M.addParty(nm);
      U.toast('تم إضافة الطرف', 'ok');
      App.render();
    };

    /* ---------- بنود الأطراف: إضافة/تعديل/حذف/ترتيب ---------- */
    U.on(root, 'click', '[data-add-party-item]', function (e, el2) {
      var name = el2.getAttribute('data-add-party-item');
      U.modal({
        title: 'بند جديد لـ «' + name + '»',
        body: '<form id="pi-form" class="form-grid"><div class="field span2"><label for="pi-name">اسم البند</label>' +
          '<input id="pi-name" class="input" placeholder="مثال: سلفة يناير"><div class="hint">بتختاره بعد كده وانت بتسجل سلفة للشخص ده.</div></div></form>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="pi-form">ضيف البند</button>',
        onMount: function (m, close) {
          var inp = m.querySelector('#pi-name');
          setTimeout(function () { if (inp) inp.focus(); }, 60);
          m.querySelector('#pi-form').onsubmit = function (ev) {
            ev.preventDefault();
            var nm = (inp.value || '').trim();
            if (!nm) { U.toast('اكتب اسم البند', 'err'); return; }
            var pi = (M.partyByName(name) || {}).items || [];
            if (M.dupIn(pi, nm)) { VH.nameErr(inp, true); inp.focus(); return; }
            M.addPartyItem(name, nm);
            close(); U.toast('تم إضافة البند', 'ok'); App.render();
          };
        }
      });
    });

    U.on(root, 'click', '[data-party-item-edit]', function (e, el2) {
      var name = el2.getAttribute('data-party');
      var itemId = el2.getAttribute('data-party-item-edit');
      var it = M.partyItems(name).filter(function (x) { return x.id === itemId; })[0];
      if (!it) return;
      U.modal({
        title: 'تعديل البند',
        body: '<form id="pie-form" class="form-grid"><div class="field span2"><label for="pie-name">الاسم</label>' +
          '<input id="pie-name" class="input" value="' + U.esc(it.name) + '"><div class="hint">لو غيّرت الاسم، السلف القديمة بتتحول للاسم الجديد.</div></div></form>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="pie-form">حفظ</button>',
        onMount: function (m, close) {
          var inp = m.querySelector('#pie-name');
          setTimeout(function () { if (inp) { inp.focus(); inp.select(); } }, 60);
          m.querySelector('#pie-form').onsubmit = function (ev) {
            ev.preventDefault();
            var nm = (inp.value || '').trim();
            if (!nm) { U.toast('اكتب الاسم', 'err'); return; }
            M.renamePartyItem(name, itemId, nm);
            close(); U.toast('اتحفظ الاسم', 'ok'); App.render();
          };
        }
      });
    });

    U.on(root, 'click', '[data-party-item-del]', function (e, el2) {
      var name = el2.getAttribute('data-party');
      var itemId = el2.getAttribute('data-party-item-del');
      var it = M.partyItems(name).filter(function (x) { return x.id === itemId; })[0];
      if (!it) return;
      U.confirm({
        title: 'حذف البند', danger: true, okText: 'احذف',
        message: 'هتشيل بند «' + it.name + '» من «' + name + '». السلف القديمة بتفضل زي ما هي وبترجع «بدون بند».'
      }).then(function (okd) {
        if (!okd) return;
        var r = M.removePartyItem(name, itemId);
        U.toast(r && r.txns ? 'اتحذف البند و' + r.txns + ' سلفة بقت بدون بند' : 'اتحذف البند', 'ok');
        App.render();
      });
    });


    U.on(root, 'click', '[data-del-party]', function (e, el2) {
    var id = el2.getAttribute('data-del-party');
    var p = (M.db.parties || []).filter(function (x) { return x.id === id; })[0];
      U.confirm({ title: 'حذف الطرف', danger: true, okText: 'احذف', message: 'هتشيل «' + (p ? p.name : '') + '» من قائمة الأطراف. الحركات القديمة مش هتتأثر.' })
        .then(function (ok) { if (!ok) return; M.removeParty(id); App.render(); });
    });

    /* ترتيب الأطراف وبنودهم بقى بنفس هاندلر الأصناف تحت */

    /* بعد سحب فعلي مبنفتحش التعديل */
    var suppressClickUntil = 0;

    /* ترتيب الأصناف/البنود/الأطراف/بنودهم — الموديول الموحّد للسحب */
    function commitDrag(ids, group) {
      if (!ids || !ids.length) return false;
      if (group.indexOf('pitem|') === 0) return M.setPartyItemOrder(group.slice(6), ids);
      if (group === 'party') return M.setPartyOrder(ids);
      return M.setCategoryOrder(ids);
    }
    if (window.Drag) {
      Drag.attach(root, {
        can: function () { return VH.can('add_categories') || VH.can('add_txn') || VH.can('edit_txn'); },
        commit: commitDrag,
        render: function () { App.render(); }
      });
    }


    /* حذف صنف أو بند — لو رئيسي وفيه بنود بنسأل: ننقلهم ولا نمسحهم معاه */
    U.on(root, 'click', '[data-del-cat]', function (e, el2) {
    e.preventDefault(); e.stopPropagation();
    var id = el2.getAttribute('data-del-cat');
    var c = M.category(id);
      if (!c) return;
    var kids = M.childrenOf(id);
      if (!kids.length) {
        U.confirm({
          title: 'حذف ' + (c.parentId ? 'البند' : 'الصنف'), danger: true, okText: 'احذف',
          message: 'هتشيل «' + c.name + '» من القائمة. الحركات القديمة مش هتتأثر.'
        }).then(function (ok) { if (!ok) return; M.removeCategory(id); U.toast('تم الحذف', 'ok'); App.render(); });
        return;
      }
    var others = M.mainCats(c.kind).filter(function (m) { return m.id !== id; });
      U.modal({
        title: 'حذف «' + c.name + '» — جواه ' + kids.length + ' بند',
        body: '<p style="font-size:13.5px;color:var(--ink-2);line-height:1.8">البنود اللي جواه لازم تروح مكان. اختار:</p>' +
          (others.length
            ? '<div class="field" style="margin-top:12px"><label for="mv-to">انقل البنود لصنف رئيسي</label>' +
              '<select class="select" id="mv-to">' + others.map(function (m) {
                return '<option value="' + m.id + '">' + U.esc(m.name) + '</option>';
              }).join('') + '</select></div>'
            : '<div class="help" style="margin-top:10px">مفيش صنف رئيسي تاني تنقلهم عليه — لو مسحتهم مش هترجع.</div>') +
          '<div class="help" style="margin-top:12px">في الحالتين حركاتك القديمة مش هتتأثر.</div>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button>' +
          '<button class="btn btn-danger" data-del-all>امسحهم معاه</button>' +
          (others.length ? '<button class="btn btn-primary" data-move>انقلهم واحذف</button>' : ''),
        onMount: function (m, close) {
        var mv = m.querySelector('[data-move]');
          if (mv) mv.onclick = function () {
          var to = m.querySelector('#mv-to').value;
            close();
          var r = M.removeCategory(id, { items: 'move', moveTo: to });
            U.toast(r && r.moved ? 'اتنقل ' + r.moved + ' بند واتحذف الصنف' : 'تم الحذف', 'ok');
            App.render();
          };
          m.querySelector('[data-del-all]').onclick = function () {
            close();
          var r = M.removeCategory(id, { items: 'delete' });
            U.toast(r && r.dropped ? 'اتحذف الصنف و' + r.dropped + ' بند' : 'تم الحذف', 'ok');
            App.render();
          };
        }
      });
    });
  }

  /* ---------- كارت الأطراف: كل طرف وبنوده ---------- */
  function partyRow(p) {
    var canEdit = VH.can('add_txn') || VH.can('edit_txn');
    var items = M.partyItems(p.name);
    var rec = (M.receivables() || []).filter(function (r) { return r.name === p.name; })[0];
    var remaining = rec ? rec.remaining : 0;
    return '<div class="cat-main" data-party-row="' + U.esc(p.name) + '" data-drag-item="' + p.id + '" data-drag-list="party" draggable="true">' +
      '<div class="row-between" style="gap:8px">' +
      '<div class="row" style="gap:8px;min-width:0">' +
      (canEdit ? '<span class="drag-handle" aria-label="اسحب لتغيير الترتيب">' + U.icon('more', 14) + '</span>' : '') +
      U.icon('user', 14) +
      '<b style="font-size:13.5px">' + U.esc(p.name) + '</b>' +
      (remaining > 0 ? '<span class="badge soft">مستحق ' + U.money(remaining) + '</span>' : '') +
      (rec && rec.credit > 0 ? '<span class="badge exp">ليه عندك ' + U.money(rec.credit) + '</span>' : '') +
      (items.length ? '<span class="badge soft">' + items.length + ' بند</span>' : '') + '</div>' +
      (canEdit ? '<div class="row" style="gap:2px">' +
        '<button type="button" class="btn btn-sm btn-ghost" data-add-party-item="' + U.esc(p.name) + '">＋ بند</button>' +
        '<button type="button" class="icon-btn" data-del-party="' + p.id + '" title="حذف الطرف">' + U.icon('trash', 15) + '</button></div>' : '') +
      '</div>' +
      (items.length
        ? '<div class="row wrap" style="gap:6px;margin:8px 14px 0 0">' + items.map(function (it) {
            var row = rec ? (rec.byItem || []).filter(function (x) { return x.name === it.name; })[0] : null;
            return '<span class="badge' + (canEdit ? ' badge-edit' : '') + '" style="padding:5px 10px" data-party-item="' + it.id + '" data-party="' + U.esc(p.name) + '"' +
              (canEdit ? ' data-drag-item="' + it.id + '" data-drag-list="pitem|' + U.esc(p.name) + '" draggable="true"' : '') + '>' +
              U.esc(it.name) + (row && row.remaining > 0 ? ' <b class="small">' + U.money(row.remaining) + '</b>' : '') +
              (canEdit ? ' ' +
                '<button type="button" class="icon-btn" style="width:18px;height:18px" data-party-item-edit="' + it.id + '" data-party="' + U.esc(p.name) + '" title="تعديل">' + U.icon('edit', 11) + '</button>' +
                '<button type="button" class="icon-btn" style="width:18px;height:18px" data-party-item-del="' + it.id + '" data-party="' + U.esc(p.name) + '" title="حذف">' + U.icon('x', 11) + '</button>' : '') +
              '</span>';
          }).join('') + '</div>'
        : '<div class="small muted" style="margin:6px 14px 0 0">مفيش بنود للشخص ده — ضيف بند عشان تعرف كل سلفة كانت في إيه</div>') +
      '</div>';
  }

  /* ---------- كارت الأطراف ---------- */
  function partiesCard() {
    var parties = M.partiesOrdered();
    var canEdit = VH.can('add_txn') || VH.can('edit_txn');
    return '<div class="card">' + VH.cardHead('الأطراف (مستحق عندهم)', 'أسماء محفوظة تختارها بسرعة عند تسجيل مستحق') +
      '<div class="card-pad">' +
      (canEdit ? '<form id="party-form" class="row" style="gap:8px;margin-bottom:14px">' +
        '<input class="input grow" name="name" placeholder="اسم جديد… مثال: محمود" style="height:40px">' +
        '<button class="btn btn-sm btn-primary" type="submit">＋ ضيف</button></form>' : '') +
      (parties.length
        ? parties.map(partyRow).join('')
        : '<div class="help">مفيش أطراف محفوظة لحد دلوقتي. ضيف الاسم من هنا، أو من صفحة «إضافة حركة» وانت بتسجل مستحق — والاتنين بيتحفظوا في نفس القائمة.</div>') +
      '<div class="help" style="margin-top:10px">لو حذفت اسم من القائمة، الحركات القديمة بتفضل زي ما هي — بس مش هيظهر في القائمة عند التسجيل.</div>' +
      '</div></div>';
  }

  /* ============================ صفحة الأصناف والأطراف ============================ */
  Views.cats = {
    title: 'تصنيفات الحركات',
    icon: 'grid',
    sub: function () { return 'المصاريف ببنودها، المحلات والأشخاص، ومصادر الدخل'; },

    render: function () {
      var tab = window.__catsTab;
      if (tab !== 'parties' && tab !== 'income') tab = 'cats';
      return '<div class="card" style="margin-bottom:16px"><div class="card-pad" style="padding-bottom:12px">' +
        '<div class="pill-tabs" style="gap:6px">' +
        '<button class="chip ' + (tab === 'cats' ? 'active' : '') + '" data-catstabs="cats">' + U.icon('grid', 14) + ' مصاريف</button>' +
        '<button class="chip ' + (tab === 'parties' ? 'active' : '') + '" data-catstabs="parties">' + U.icon('users', 14) + ' سلف</button>' +
        '<button class="chip ' + (tab === 'income' ? 'active' : '') + '" data-catstabs="income">' + U.icon('arrowDown', 14) + ' مصادر الدخل</button>' +
        '</div></div></div>' +
        '<div id="tab-cats"' + (tab === 'cats' ? '' : ' hidden') + '>' + catsManager('expense') + '</div>' +
        '<div id="tab-parties"' + (tab === 'parties' ? '' : ' hidden') + '>' + partiesCard() + '</div>' +
        '<div id="tab-income"' + (tab === 'income' ? '' : ' hidden') + '>' + catsManager('income') + '</div>';
    },

    mount: function (root) {
      bindCatsParties(root);
      U.on(root, 'click', '[data-catstabs]', function (e, el) {
        var t = el.getAttribute('data-catstabs');
        window.__catsTab = t;
        root.querySelectorAll('[data-catstabs]').forEach(function (b) { b.classList.toggle('active', b === el); });
        var a = root.querySelector('#tab-cats'), b2 = root.querySelector('#tab-parties'), c2 = root.querySelector('#tab-income');
        if (a) a.hidden = t !== 'cats';
        if (b2) b2.hidden = t !== 'parties';
        if (c2) c2.hidden = t !== 'income';
      });
    }
  };

  /* ============================ صفحة المديونية ============================ */
  Views.debt = {
    title: 'المديونية',
    icon: 'user',
    sub: function () { return 'اللي ليك عند الناس واللي عليك'; },

    render: function () {
      var f = window.__debtFilter = window.__debtFilter || { type: 'all', q: '', allMonths: true };
      var recvAll = M.receivables();
      var totalOwedAll = recvAll.reduce(function (s, r) { return s + U.num(r.remaining); }, 0);
      var totalCreditAll = recvAll.reduce(function (s, r) { return s + U.num(r.credit); }, 0);

      /* فلتر الشهور (اختياري) + البحث بالاسم */
      var recv = recvAll.filter(function (r) {
        if (!f.allMonths) {
          var inMonth = (r.items || []).some(function (t) { return String(t.date || '').slice(0, 7) === M.state.month; });
          if (!inMonth) return false;
        }
        if (f.q && String(r.name).indexOf(f.q.trim()) === -1) return false;
        return true;
      });
      var totalOwed = recv.reduce(function (s, r) { return s + U.num(r.remaining); }, 0);
      var totalCredit = recv.reduce(function (s, r) { return s + U.num(r.credit); }, 0);
      var showRecv = f.type === 'all' || f.type === 'recv';
      var showOwe = f.type === 'all' || f.type === 'owe';

      var chips = [['all', 'الكل'], ['recv', 'مستحق عند آخرين'], ['owe', 'مستحق عليك']];
      var bar = '<div class="card" style="margin-bottom:16px"><div class="card-pad">' +
        '<div class="filters">' +
        '<div class="pill-tabs">' + chips.map(function (c) {
          return '<button type="button" class="chip ' + (f.type === c[0] ? 'active' : '') + '" data-dtype="' + c[0] + '">' + c[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="search"><span>' + U.icon('search', 16) + '</span><input class="input" id="d-q" placeholder="دوّر على اسم طرف…" value="' + U.esc(f.q) + '"></div>' +
        '<button type="button" class="chip ' + (f.allMonths ? 'active' : '') + '" data-d-allmonths>كل الشهور</button>' +
        '</div>' +
        '<div class="row wrap" style="margin-top:12px;gap:16px;font-size:12.5px;color:var(--ink-2)">' +
        '<span>' + U.icon('users', 14) + ' <b>' + recv.length + '</b> طرف</span>' +
        '<span>مستحق عند آخرين: <b class="t-info">' + U.money(totalOwed) + '</b></span>' +
        '<span>مستحق عليّا: <b class="exp">' + U.money(totalCredit) + '</b></span>' +
        '</div>' +
        '</div></div>';

      var rows = recv.filter(function (r) { return U.num(r.remaining) > 0 || U.num(r.credit) > 0; }).map(function (r) {
        var open = !!(window.__recvOpen && window.__recvOpen[r.name]);
        var items = (r.byItem || []).filter(function (i) { return i.remaining > 0; });
        return '<div class="list-row" style="padding:11px 20px"><div class="list-ico info">' + VH.initial(r.name) + '</div>' +
          '<div class="list-main"><div class="list-t">' +
          (items.length ? '<button type="button" class="chev' + (open ? ' open' : '') + '" data-recv-toggle="' + U.esc(r.name) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="بنود ' + U.esc(r.name) + '">' + U.icon('down', 14) + '</button>' : '') +
          U.esc(r.name) + '</div>' +
          '<div class="list-s">إجمالي <b class="amt-exp">' + U.money(r.owed) + '</b> · اتحصّل ' + U.money(r.collected) +
            (r.credit > 0 ? ' · زيادة محصّلة ' + U.money(r.credit) : '') + '</div></div>' +
          '<div style="text-align:left"><div class="list-amt" style="color:var(--red)">' + U.money(r.remaining > 0 ? r.remaining : r.credit) + '</div>' +
          (r.remaining > 0
            ? '<span class="badge info">باقي</span>'
            : (r.credit > 0 ? '<span class="badge exp">ليه عندك</span>' : '<span class="badge inc">خلص</span>')) +
          (r.remaining > 0 && r.credit > 0 ? '<span class="badge exp">زيادة ' + U.money(r.credit) + '</span>' : '') +
          '</div></div>' +
          (open && items.length ? '<div style="padding:0 20px 10px 20px">' + items.map(function (it) {
            return '<div class="row-between" style="gap:10px;padding:3px 0;font-size:12.5px">' +
              '<span class="debt-item-name">' + U.esc(it.name || 'بدون بند') + '</span>' +
              '<b>' + U.money(it.remaining) + '</b></div>';
          }).join('') +
            (r.credit > 0
              ? '<div class="row-between debt-item-credit" style="gap:10px;padding:3px 0;font-size:12.5px">' +
                '<span class="debt-item-name">زيادة محصّلة — بقت ليه عندك</span>' +
                '<b class="exp">' + U.money(r.credit) + '</b></div>'
              : '') + '</div>' : '');
      }).join('');

      var recvCard = !showRecv ? '' : '<div class="card">' +
        VH.cardHead('مستحق عند آخرين', 'فلوس حد مدينك بيها — مستحقات وسلف') +
        '<div class="list">' + (rows || VH.empty({ icon: 'user', title: 'مفيش مستحقات', text: 'لما تسجل حركة لطرف تالت هتظهر هنا.' })) + '</div></div>';

      /* مستحق عليك: الحاجة الوحيدة اللي البرنامج بيعرفها في الاتجاه ده هي
         رصيد الطرف الدائن (لو اتحصّل منه أكتر من اللي عليه) */
      var owe = recv.filter(function (r) { return U.num(r.credit) > 0; });
      var oweCard = !showOwe ? '' : '<div class="card">' + VH.cardHead('مستحق عليك', 'فلوس عليك لحد') +
        '<div class="list">' + (owe.length ? owe.map(function (r) {
          return '<div class="list-row" style="padding:11px 20px"><div class="list-ico exp">' + VH.initial(r.name) + '</div>' +
            '<div class="list-main"><div class="list-t">' + U.esc(r.name) + '</div>' +
            '<div class="list-s">زيادة محصّلة — بقت ليه عندك</div></div>' +
            '<div style="text-align:left"><div class="list-amt" style="color:var(--red)">' + U.money(r.credit) + '</div>' +
            '<span class="badge exp">عليك</span></div></div>';
        }).join('') : VH.empty({ icon: 'user', title: 'مفيش عليك حاجة مسجلة', text: 'البرنامج بيسجل اللي ليك عند الناس (سلف ومستحقات). ولو حصّلت من حد أكتر من اللي عليه، الزيادة بتظهر هنا كفلوس عليك ليه.' })) + '</div></div>';

      /* الكارتين تحت بعض بعرض الصفحة: «مستحق عند آخرين» فوق و«مستحق عليك» تحته */
      var html = bar + '<div class="debt-stack">' + recvCard + oweCard + '</div>';

      return html;
    },

    /* منتقي الشهر بتاع المديونية هو نفسه اللي في التوب بار في باقي الصفحات:
       أول ما الشهر يتغير من هناك، الصفحة تفلتر على الشهر ده بدل «كل الشهور» */
    onMonthChange: function () {
      window.__debtFilter = window.__debtFilter || { type: 'all', q: '', allMonths: true };
      window.__debtFilter.allMonths = false;
    },

    mount: function (root) {
      U.on(root, 'click', '[data-recv-toggle]', function (e, el) {
        var name = el.getAttribute('data-recv-toggle');
        window.__recvOpen = window.__recvOpen || {};
        window.__recvOpen[name] = !window.__recvOpen[name];
        App.render();
      });
      U.on(root, 'click', '[data-dtype]', function (e, el) {
        window.__debtFilter = window.__debtFilter || { type: 'all', q: '', allMonths: true };
        window.__debtFilter.type = el.getAttribute('data-dtype');
        App.render();
      });
      var q = root.querySelector('#d-q');
      if (q) q.oninput = function () {
        window.__debtFilter = window.__debtFilter || { type: 'all', q: '', allMonths: true };
        window.__debtFilter.q = q.value;
        App.render();
        var again = document.querySelector('#d-q');
        if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (e2) {} }
      };
      U.on(root, 'click', '[data-d-allmonths]', function () {
        window.__debtFilter = window.__debtFilter || { type: 'all', q: '', allMonths: true };
        window.__debtFilter.allMonths = !window.__debtFilter.allMonths;
        App.render();
      });
    }
  };

  /* ============================ عن التطبيق ============================ */
  Views.about = {
    title: 'عن التطبيق',
    icon: 'info',
    sub: function () { return 'الإصدار وطريقة الحفظ والعملة'; },

    render: function () {
      var isSync = App.isRemote();
      var owner = !(window.Auth && Auth.role) || Auth.role() === 'owner';
      return '<div class="card" style="max-width:620px">' + VH.cardHead('عن التطبيق', '') +
        '<div class="card-pad">' +
        '<div class="kv"><span class="k">الإصدار</span><span class="v">' + U.esc(App.version()) + '</span></div>' +
        '<div class="kv"><span class="k">تاريخ الإصدار</span><span class="v">' + U.esc((window.APP_VERSION || {}).released || '—') + '</span></div>' +
        '<div class="kv"><span class="k">العملة</span><span class="v">الجنيه المصري (ج.م)</span></div>' +
        '<div class="kv"><span class="k">طريقة الحفظ</span><span class="v">' + (isSync ? 'Supabase (سحابي)' : 'المتصفح (محلي)') + '</span></div>' +
        '<div class="help" style="margin-top:12px">' + (isSync
          ? 'بياناتك محفوظة على حسابك في السحابة وبتتزامن على كل الأجهزة اللي تدخل بنفس الحساب.'
          : 'التطبيق بيشتغل من الموبايل والكمبيوتر. لو عايز تنزّله على الاستضافة، الملفات كلها جاهزة في مجلد المشروع ومعاها خطوات النشر.') + '</div>' +
        (owner ? '' : '<div class="help" style="margin-top:8px">الصلاحيات بتتغير من صاحب الحساب، والبيانات بتوصلك مفلترة من السيرفر.</div>') +
        '</div></div>';
    }
  };

  /* أقسام صفحة الإعدادات — الترتيب اللي المستخدم وافق عليه */
  var SETTINGS_SECS = [
    { key: 'data', name: 'البيانات والنسخ الاحتياطي', desc: 'تصدير واستيراد ومسح', icon: 'download' },
    { key: 'sync', name: 'المزامنة', desc: 'Supabase والتنقل بين الأجهزة', icon: 'transfer' },
    { key: 'security', name: 'الأمان والقفل التلقائي', desc: 'قفل تلقائي وباسورد', icon: 'lock' },
    { key: 'users', name: 'المستخدمون والصلاحيات', desc: 'مين يفتح التطبيق', icon: 'users' },
    { key: 'about', name: 'عن التطبيق', desc: 'الإصدار والتفاصيل', icon: 'info' }
  ];
  function settingsGrid(order, secMap) {
    var tiles = SETTINGS_SECS.filter(function (x) { return secMap[x.key] != null; }).map(function (x) {
      var wide = x.key === 'about' ? ' wide' : '';
      return '<button type="button" class="stile' + wide + '" data-sec="' + x.key + '">' +
        '<span class="st-ico">' + U.icon(x.icon, 18) + '</span>' +
        '<span class="st-nm">' + U.esc(x.name) + '</span>' +
        '<span class="st-ds">' + U.esc(x.desc) + '</span></button>';
    }).join('');
    return '<div class="setgrid">' + tiles + '</div>';
  }

  Views.settings = {
    title: 'الإعدادات',
    icon: 'settings',
    sub: function () { return Auth.isOwner() ? 'البيانات والمزامنة والمستخدمون' : 'حسابك وصلاحياتك'; },

    render: function () {
      var remote = !!(window.Auth && Auth.configured());
      var owner = !remote || Auth.isOwner();
      var cfg = Store.config();
      var ad = M.adapter || {};
      var isSync = ad.kind === 'supabase';
      var backup = (!isSync && ad.getBackup) ? ad.getBackup() : null;
      var email = (window.Auth && Auth.email) ? Auth.email() : '';
      var html = '';

      /* ---------- عضو: صفحة مختصرة ---------- */
      if (remote && !owner) {
        var parties0 = M.db.parties || [];
        var body = '';
        body += '<div class="card"><div class="card-pad"><div class="row-between"><div><div class="s-t">الأصناف والأطراف</div>' +
          '<div class="s-s">اتنقلوا لصفحة لوحدها في القائمة</div></div>' +
          '<button class="btn btn-sm" data-goto="cats">افتح</button></div></div></div>';
        if (parties0.length) {
          body += '<div class="card">' + VH.cardHead('الأطراف (مستحق عندهم)', 'أسماء محفوظة') +
            '<div class="card-pad"><div class="row wrap" style="gap:6px">' + parties0.map(function (p) {
              return '<span class="badge" style="padding:5px 10px">' + U.icon('user', 12) + ' ' + U.esc(p.name) + '</span>';
            }).join('') + '</div></div></div>';
        }
        return '<div class="grid g-2"><div class="stack">' + html + '</div><div class="stack">' + body + '</div></div>';
      }

      html += '';
      /* ---------- البيانات والنسخ ---------- */
      html += '\u0001data\u0001' + '<div class="card">' + VH.cardHead('البيانات والنسخ الاحتياطي', 'صدّر نسخة قبل أي تغيير كبير') +
        '<div class="card-pad">' +
        (remote ? '' : '<div class="field" style="margin-bottom:14px"><label for="dev-name">اسم الجهاز (بيظهر في السجل)</label><input class="input" id="dev-name" value="' + U.esc(M.deviceName()) + '"><div class="hint">مثلاً: لابتوب البيت، أو الموبايل.</div></div>') +
        /* تلاتة بس — مفيش زراير استيراد تانية على الشاشة */
        '<div class="setting-row"><div><div class="s-t">تصدير نسخة</div><div class="s-s">بتنزّل ملف فيه كل حاجة: حساباتك وكروتك وأطرافك وتصنيفاتك وحركاتك وميزانياتك — تقدر تحميه بباسورد.</div></div>' +
        '<button class="btn btn-sm" data-export>' + U.icon('download', 15) + ' تصدير</button></div>' +
        '<div class="setting-row"><div><div class="s-t">استعادة إعداد كامل</div><div class="s-s">بترجّع الأقسام اللي تختارها من ملف — والباقي بيفضل زي ما هو.</div></div>' +
        '<label class="btn btn-sm btn-primary" style="cursor:pointer">' + U.icon('upload', 15) + ' اختار ملف<input type="file" id="setup-file" accept=".json,application/json,text/plain,*/*" hidden></label></div>' +
        '<div class="setting-row"><div><div class="s-t">مسح البيانات</div><div class="s-s">بتمسح اللي تختاره (حركات، أرصدة، كروت، أطراف، أصناف، سجل). مفيش رجوع — صدّر نسخة الأول.</div></div>' +
        (M.canWipe() ? '<button class="btn btn-sm btn-danger" data-empty>امسح…</button>' : '<span class="small muted">للمالك بس</span>') + '</div>' +
        (backup
          ? '<div class="setting-row"><div><div class="s-t">نسخة أمان تلقائية</div><div class="s-s">آخر حالة قبل ما تفتح التطبيق (' + backup.transactions.length + ' حركة) — تقدر ترجّعها.</div></div>' +
            '<button class="btn btn-sm" data-restore>استرجاع</button></div>'
          : '') +
        '<div class="setting-row"><div><div class="s-t">عدد الحركات المسجلة</div><div class="s-s">' + M.db.transactions.length + ' حركة · ' + M.db.accounts.length + ' حساب · ' + M.db.cards.length + ' كارت</div></div>' +
        '<span class="badge soft">' + (M.db.demo ? 'بيانات تجريبية' : 'بياناتك') + '</span></div>' +
        '</div></div>';


      /* ---------- القفل التلقائي عند الخمول ---------- */
      var idleCfg = (window.Idle ? Idle.get() : { enabled: true, minutes: 30 });
      var idleOk = !!(window.Idle && Idle.usable());
      html += '\u0001security\u0001' + '<div class="card">' + VH.cardHead('القفل التلقائي', idleOk ? (idleCfg.enabled ? 'مفعّل' : 'متوقف') : 'محتاج حساب مسجّل') +
        '<div class="card-pad">' +
        (idleOk
          ? '<div class="setting-row"><div><div class="s-t">اقفل التطبيق لوحدي بعد فترة خمول</div>' +
            '<div class="s-s">بعد القفل تدخل بالباسورد بس، ومفيش أي حاجة مكتوبة بتضيع.</div></div>' +
            '<label class="switch"><input type="checkbox" id="idle-on"' + (idleCfg.enabled ? ' checked' : '') + '><span class="track"></span></label></div>' +
            '<div class="setting-row"' + (idleCfg.enabled ? '' : ' hidden') + ' id="idle-min-row"><div><div class="s-t">بعد قد إيه؟</div>' +
            '<div class="s-s">الافتراضي 30 دقيقة.</div></div>' +
            '<select class="select" id="idle-min" style="max-width:150px">' +
            [5, 15, 30, 60].map(function (m) {
              return '<option value="' + m + '"' + (idleCfg.minutes === m ? ' selected' : '') + '>' + m + ' دقيقة</option>';
            }).join('') + '</select></div>'
          : '<div class="help">القفل التلقائي بيشتغل لما تكون داخل بحساب على السحابة (عشان نتأكد من الباسورد وقت الفتح). في الوضع المحلي مفيش باسورد، فمش بيتفعّل.</div>') +
        '</div></div>';

      /* ---------- عن التطبيق (صفحة لوحدها) ---------- */
      html += '\u0001about\u0001' + '<div class="card"><div class="card-pad"><div class="setting-row" style="border-bottom:0"><div><div class="s-t">عن التطبيق</div>' +
        '<div class="s-s">الإصدار ' + U.esc(App.version()) + ' · تاريخ الإصدار ' + U.esc((window.APP_VERSION || {}).released || '—') + '</div></div>' +
        '</div></div></div>';

      /* ---------- المزامنة: كارت لوحده، مش جوه كارت «عن التطبيق» ---------- */
      html += '\u0001sync\u0001' + '<div class="card">' + VH.cardHead('المزامنة مع Supabase', remote ? 'دلوقتي: شغالة' : 'دلوقتي: مقفولة') +
        '<div class="card-pad">' +
        '<div class="setting-row"><div><div class="s-t">المزامنة مع Supabase</div>' +
        '<div class="s-s">' + (remote
          ? 'بياناتك على السحابة وبتتنقل بين كل الأجهزة اللي تدخل بنفس الحساب.'
          : 'بياناتك على الجهاز ده بس. شغّلها عشان تتنقل بين أجهزتك ومتضيعش لو مسحت بيانات المتصفح.') + '</div></div>' +
        '<label class="switch"><input type="checkbox" id="sync-on"' + (remote ? ' checked' : '') + '><span class="track"></span></label></div>' +
        '<div class="help" style="margin-top:10px">' + (remote
          ? 'لو قفلتها، التطبيق هيرجع يخزّن على الجهاز ده بس — ونسخة كاملة من بياناتك بتتحفظ على الجهاز قبل القفل، فمفيش حاجة بتضيع. بياناتك على السحابة مش بتتمسح.'
          : 'لو شغّلتها، البيانات الحالية بتتنقل لحسابك على Supabase وتفضل كمان على الجهاز. أول مرة هتسجّل دخول بإيميل وباسورد.') + '</div>' +
        (remote
          ? '<div class="setting-row" style="margin-top:6px"><div><div class="s-t">معرّف البيانات (سري)</div><div class="s-s" dir="ltr" style="text-align:right;word-break:break-all">' + U.esc(cfg.rowId) + '</div></div><span class="badge">محمي</span></div>'
          : '') +
        (function () {
          var pc = Store.prevCloud ? Store.prevCloud() : null;
          if (!pc) return '';
          return '<div class="setting-row" style="margin-top:6px"><div><div class="s-t">نسخة الحساب قبل آخر تبديل</div>' +
            '<div class="s-s">' + pc.db.transactions.length + ' حركة — محفوظة على الجهاز. لو التبديل الأخير مش هو اللي عايزه، ارجّعها.</div></div>' +
            '<button class="btn btn-sm btn-ghost" data-restore-prevcloud>ارجّعها</button></div>';
        })() +
        '<details style="margin-top:12px"><summary class="small muted" style="cursor:pointer">إعدادات متقدمة (مش محتاجها في العادي)</summary>' +
        '<div class="field" style="margin-top:10px"><label>Supabase URL</label><input class="input" id="sb-url" dir="ltr" placeholder="https://xxxxx.supabase.co" value="' + U.esc(cfg.supabaseUrl) + '"></div>' +
        '<div class="field" style="margin-top:10px"><label>Supabase anon key</label><input class="input" id="sb-key" dir="ltr" placeholder="eyJhbGciOi..." value="' + U.esc(cfg.supabaseAnonKey) + '"></div>' +
        '<div class="row" style="margin-top:12px"><button class="btn btn-sm" data-connect>حفظ واتصال</button></div></details>' +
        '</div></div>';

      /* ---------- المستخدمون ---------- */
      if (!remote) {
        html += '\u0001users\u0001' + '<div class="card">' + VH.cardHead('المستخدمون والصلاحيات', 'بيتظبطوا لما توصل Supabase') +
          '<div class="card-pad"><div class="setting-row"><div><div class="s-t">تغيير الباسورد</div>' +
            '<div class="s-s">الباسورد بيتاح بعد ربط Supabase — في الوضع المحلي مفيش حساب ولا باسورد أصلاً.</div></div>' +
            '<span class="badge">مش متاح</span></div>' +
            '<div class="help">عشان تضيف مستخدمين وتحدد كل واحد يشوف إيه، لازم تكون متزامن مع Supabase. دلوقتي بياناتك على الجهاز ده بس، ومفيش مستخدمين تانيين.</div>' +
          '<div class="row" style="margin-top:12px"><button class="btn btn-sm" data-goto-sec="sync">افتح المزامنة</button></div></div></div>';
      }
      if (remote) {
        html += '\u0001users\u0001' + '<div class="card">' + VH.cardHead('المستخدمون والصلاحيات', 'اللي يقدروا يفتحوا التطبيق — وكل واحد بيشوف إيه') +
          '<div class="card-pad">' +
          '<div class="setting-row"><div><div class="s-t">تغيير الباسورد</div>' +
          '<div class="s-s">باسورد حسابك انت على السحابة. محدش يقدر يغيّر باسورد حد تاني من هنا — المالك بيبعت رابط للمستخدم وهو اللي بيحط باسورده.</div></div>' +
          '<button class="btn btn-sm" data-chpw>تغيير</button></div>' +
          '<div id="members-list"><div class="help">بنجيب القائمة…</div></div>' +
          '<form id="member-form" class="row" style="gap:8px;margin-top:14px">' +
          '<input class="input grow" name="email" type="email" dir="ltr" placeholder="name@example.com" style="height:40px">' +
          '<button class="btn btn-sm btn-primary" type="submit">＋ إضافة</button></form>' +
          '<div class="help" style="margin-top:10px">الشخص لازم يعمل حساب بنفس الإيميل من شاشة الدخول. بعد الإضافة اضغط «الصلاحيات» عشان تحدد يشوف إيه ويعدّل إيه.</div>' +
          '</div></div>';
      }

      /* ---------- تقسيم الأقسام: شبكة مربعات، وكل مربع يفتح قسمه ---------- */
      var bits = html.split('\u0001');
      var secMap = {}, secOrder = [];
      for (var bi = 1; bi < bits.length; bi += 2) {
        /* نفس القسم ممكن يتكتب أكتر من مرة (زي «عن التطبيق» اللي فيه التخزين والمزامنة) */
        secMap[bits[bi]] = (secMap[bits[bi]] || '') + (bits[bi + 1] || '');
        secOrder.push(bits[bi]);
      }
      var cur = M.state.settingsSec || '';
      if (cur && secMap[cur]) {
        var label = SETTINGS_SECS.filter(function (x) { return x.key === cur; })[0];
        return '<div class="stack" style="max-width:820px">' +
          '<button class="btn btn-sm btn-ghost" data-sec-back style="align-self:flex-start">‹ الإعدادات</button>' +
          '<div class="card settings-single">' + (secMap[cur] || '') + '</div>' +
          '</div>';
      }
      return settingsGrid(secOrder, secMap);
    },

    mount: function (root) {
      var remote = !!(window.Auth && Auth.configured());
      var owner = !remote || Auth.isOwner();

      U.on(root, 'click', '[data-goto]', function (e, el) { App.go(el.getAttribute('data-goto')); });
      U.on(root, 'click', '[data-sec]', function (e, el) {
        M.state.settingsSec = el.getAttribute('data-sec');
        App.render();
      });
      U.on(root, 'click', '[data-goto-sec]', function (e, el) {
        M.state.settingsSec = el.getAttribute('data-goto-sec');
        App.render();
      });
      U.on(root, 'click', '[data-sec-back]', function (e, el) {
        M.state.settingsSec = '';
        App.render();
      });

      /* المظهر */
      /* القفل التلقائي */
      var idleOn = root.querySelector('#idle-on');
      var idleMin = root.querySelector('#idle-min');
      var idleRow = root.querySelector('#idle-min-row');
      if (idleOn) idleOn.onchange = function () {
        var cfg = (window.Idle ? Idle.get() : { enabled: true, minutes: 30 });
        cfg.enabled = idleOn.checked;
        if (window.Idle) Idle.apply(cfg);
        if (idleRow) idleRow.hidden = !cfg.enabled;
        U.toast(cfg.enabled ? 'القفل التلقائي اتفعّل' : 'القفل التلقائي اتوقف', 'ok');
      };
      if (idleMin) idleMin.onchange = function () {
        var cfg = (window.Idle ? Idle.get() : { enabled: true, minutes: 30 });
        cfg.minutes = Number(idleMin.value);
        if (window.Idle) Idle.apply(cfg);
        U.toast('هيقفل بعد ' + cfg.minutes + ' دقيقة خمول', 'ok');
      };

      var thDark = root.querySelector('#th-dark');
      if (thDark) thDark.onchange = function () {
        if (!window.Theme) return;
        window.Theme.set(thDark.checked ? 'dark' : 'light');
      };
      var thAuto = root.querySelector('[data-theme-auto]');
      if (thAuto) thAuto.onclick = function () {
        if (!window.Theme) return;
        window.Theme.clear();
        U.toast('رجعنا لوضع الجهاز', 'ok');
      };

      var rp = root.querySelector('[data-restore-prevcloud]');
      if (rp) rp.onclick = function () {
        var pc = Store.prevCloud();
        if (!pc) { U.toast('مفيش نسخة محفوظة', 'err'); return; }
        U.confirm({
          title: 'ترجّع نسخة الحساب؟', danger: true, okText: 'ارجّعها',
          message: 'هترجع البيانات اللي كانت على الحساب قبل آخر تبديل (' + pc.db.transactions.length + ' حركة) وتستبدل اللي معروض دلوقتي.'
        }).then(function (ok) {
          if (!ok) return;
          M.importDb(pc.db);
          U.toast('اترجعت نسخة الحساب', 'ok');
          App.render();
        });
      };

      /* مفتاح «المزامنة مع Supabase» — تشغيل/إيقاف من غير ما تضيع أي بيانات */
      var syncOn = root.querySelector('#sync-on');
      if (syncOn) syncOn.onchange = function () {
        var c0 = Store.config();
        var urlEl = root.querySelector('#sb-url'), keyEl = root.querySelector('#sb-key');
        var url = String((urlEl && urlEl.value) || c0.supabaseUrl || '').trim().replace(/\/+$/, '');
        var key = String((keyEl && keyEl.value) || c0.supabaseAnonKey || '').trim();
        if (syncOn.checked) {
          if (!url || !key) { syncOn.checked = false; U.toast('محتاج رابط المشروع والمفتاح في «إعدادات متقدمة»', 'err'); return; }
          Store.saveConfig({ mode: 'supabase', supabaseUrl: url, supabaseAnonKey: key });
          U.toast('تمام — هيفتح شاشة تسجيل الدخول');
          setTimeout(function () { location.reload(); }, 600);
          return;
        }
        U.confirm({
          title: 'تقفل المزامنة؟', okText: 'اقفل المزامنة', cancelText: 'سيبها شغالة',
          message: 'التطبيق هيرجع يخزّن على الجهاز ده بس. نسخة كاملة من بياناتك بتتحفظ على الجهاز قبل القفل — مفيش حاجة بتضيع، وبياناتك على السحابة مش بتتمسح.'
        }).then(function (ok) {
          if (!ok) { syncOn.checked = true; return; }
          new Store.LocalAdapter().save(M.db).then(function () {
            return (window.Auth && Auth.signOut) ? Auth.signOut() : null;
          }).then(function () {
            Store.saveConfig({ mode: 'local' });
            U.toast('اتقفلت — بياناتك على الجهاز', 'ok');
            setTimeout(function () { location.reload(); }, 500);
          }).catch(function (e) {
            syncOn.checked = true;
            U.toast('مش قادر أقفل: ' + ((e && e.message) || e), 'err');
          });
        });
      };

      var connect = root.querySelector('[data-connect]');
      if (connect) connect.onclick = function () {
        var url = root.querySelector('#sb-url').value.trim();
        var key = root.querySelector('#sb-key').value.trim();
        if (!url || !key) { U.toast('اكتب رابط Supabase والمفتاح', 'err'); return; }
        Store.saveConfig({ mode: 'supabase', supabaseUrl: url.replace(/\/+$/, ''), supabaseAnonKey: key });
        U.toast('تمام — هيفتح شاشة تسجيل الدخول');
        setTimeout(function () { location.reload(); }, 500);
      };

      var dis = root.querySelector('[data-disconnect]');
      if (dis) dis.onclick = function () {
        U.confirm({
          title: 'فصل الحساب', danger: true, okText: 'افصل',
          message: 'هتخرج من الحساب والتطبيق هيرجع يخزّن على الجهاز ده بس. بياناتك على Supabase مش هتتمسح.'
        }).then(function (ok) {
          if (!ok) return;
          Auth.signOut().then(function () {
            Store.saveConfig({ mode: 'local' });
            location.reload();
          });
        });
      };

      var devName = root.querySelector('#dev-name');
      if (devName) devName.onchange = function () {
        M.setDeviceName(devName.value.trim());
        U.toast('تم حفظ اسم الجهاز', 'ok');
      };
      var goLog = root.querySelector('[data-golog]');
      if (goLog) goLog.onclick = function () { App.go('log'); };

      /* ---------- المستخدمون والصلاحيات ---------- */
      var listEl = root.querySelector('#members-list');
      if (listEl && remote && owner) {
        var rows = [];

        var rowHtml = function (m) {
          var isOwner = m.role === 'owner';
          var pm = permsSummary(m.perms);
          return '<div class="list-row" style="padding:12px 4px;align-items:flex-start">' +
            '<div class="list-ico" style="background:var(--brand-soft);color:var(--brand)">' + U.icon('user', 16) + '</div>' +
            '<div class="list-main"><div class="list-t" dir="ltr" style="text-align:right">' + U.esc(m.email) + '</div>' +
            '<div class="list-s">' + (isOwner ? 'صاحب الحساب — كل الصلاحيات' : 'بيشوف: ' + U.esc(pm.view) + '<br>' + U.esc(pm.edit)) + '</div></div>' +
            (isOwner
              ? '<span class="badge inc">مالك</span>'
              : '<div class="row" style="gap:4px;flex-wrap:wrap;justify-content:flex-end">' +
                (m.active === false ? '<span class="badge" style="opacity:.7">موقوف</span>' : '') +
                '<button class="btn btn-sm btn-ghost" data-perms="' + U.esc(m.email) + '">الصلاحيات</button>' +
                '<button class="btn btn-sm btn-ghost" data-chpw-member="' + U.esc(m.email) + '">تغيير الباسورد</button>' +
                '<button class="btn btn-sm btn-ghost" data-toggle-member="' + U.esc(m.email) + '" data-active="' + (m.active === false ? '0' : '1') + '">' + (m.active === false ? 'إعادة التفعيل' : 'إيقاف المستخدم') + '</button>' +
                '<button class="btn btn-sm btn-ghost" style="color:var(--expense)" data-del-member="' + U.esc(m.email) + '">حذف المستخدم</button></div>') +
            '</div>';
        };

        var renderList = function () {
          listEl.innerHTML = '<div class="list">' + rows.map(rowHtml).join('') + '</div>';
        };
        var loadList = function () {
          Auth.Members.list().then(function (r) { rows = r; renderList(); }).catch(function (e) {
            listEl.innerHTML = '<div class="help">مش قادر أجيب القائمة: ' + U.esc(e.message) + '</div>';
          });
        };
        loadList();

        var mform = root.querySelector('#member-form');
        if (mform) mform.onsubmit = function (e) {
          e.preventDefault();
          var em = (new FormData(mform).get('email') || '').trim().toLowerCase();
          if (!em || em.indexOf('@') < 1) { U.toast('اكتب إيميل صحيح', 'err'); return; }
          var start = { tx_expense: true, tx_income: false, tx_transfer: false, tx_loan: false,
            accounts: false, cards: false, reports: false,
            add_txn: false, edit_txn: false, delete_txn: false,
            edit_accounts: false, edit_cards: false, add_categories: false };
          Auth.Members.add(em, start).then(function () {
            M.log('setup', 'أضاف مستخدم', em + ' (مصروف بس — اطلاع)');
            U.toast('تمت الإضافة — اضغط «الصلاحيات» وحدد له', 'ok');
            mform.reset();
            loadList();
          }).catch(function (er) { U.toast(er.message || 'مش قادر أضيف', 'err'); });
        };

        U.on(root, 'click', '[data-perms]', function (e, el2) {
          var em = el2.getAttribute('data-perms');
          var m = rows.filter(function (x) { return x.email === em; })[0] || { email: em, perms: {} };
          permsModal(em, m.perms || {}, function (next) {
            Auth.Members.setPerms(em, next).then(function () {
              var pm = permsSummary(next);
              M.log('setup', 'غيّر صلاحيات', em + ' — بيشوف: ' + pm.view + ' | ' + pm.edit);
              U.toast('تم حفظ الصلاحيات', 'ok');
              loadList();
            }).catch(function (er) { U.toast(er.message || 'مش قادر أحفظ', 'err'); });
          });
        });

        /* تغيير باسورد المستخدم لنفسه — مباشر بدون إيميل، بعد التحقق من الباسورد الحالي */
        var chpw = root.querySelector('[data-chpw]');
        if (chpw) chpw.onclick = function () {
          U.modal({
            title: 'تغيير باسوردك',
            body: '<form id="chpw-form" class="form-grid">' +
              '<div class="field span2"><label for="chpw-cur">الباسورد الحالي</label>' +
              '<input class="input" id="chpw-cur" type="password" dir="ltr" autocomplete="current-password"></div>' +
              '<div class="field span2"><label for="chpw-a">الباسورد الجديد</label>' +
              '<input class="input" id="chpw-a" type="password" dir="ltr" autocomplete="new-password" placeholder="٦ حروف أو أرقام على الأقل"></div>' +
              '<div class="field span2"><label for="chpw-b">تأكيد الباسورد الجديد</label>' +
              '<input class="input" id="chpw-b" type="password" dir="ltr" autocomplete="new-password"></div>' +
              '<div class="field span2"><div class="hint">هيتغيّر على طول من غير إيميل. هتفضل داخل بعد التغيير.</div></div></form>',
            footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="chpw-form">احفظ</button>',
            onMount: function (m, close) {
              var cur = m.querySelector('#chpw-cur');
              setTimeout(function () { if (cur) cur.focus(); }, 60);
              m.querySelector('#chpw-form').onsubmit = function (ev) {
                ev.preventDefault();
                var nowPass = cur.value || '';
                var a = m.querySelector('#chpw-a').value || '';
                var b2 = m.querySelector('#chpw-b').value || '';
                if (!nowPass) { U.toast('اكتب الباسورد الحالي', 'err'); return; }
                if (a.length < 6) { U.toast('الباسورد الجديد لازم ٦ حروف أو أرقام على الأقل', 'err'); return; }
                if (a !== b2) { U.toast('الباسورد الجديد وتأكيده مش زي بعض', 'err'); return; }
                var btn = m.querySelector('[form="chpw-form"]');
                if (btn) btn.disabled = true;
                Auth.verifyPassword(nowPass).then(function () {
                  return Auth.updatePassword(a);
                }).then(function () {
                  close(); U.toast('اتغير الباسورد', 'ok');
                }).catch(function (er) {
                  if (btn) btn.disabled = false;
                  var msg = er && er.status === 400 ? 'الباسورد الحالي غلط' : (er.message || 'مش قادر أغيّر الباسورد');
                  U.toast(msg, 'err');
                });
              };
            }
          });
        };

        U.on(root, 'click', '[data-chpw-member]', function (e, el2) {
          var em2 = el2.getAttribute('data-chpw-member');
          U.confirm({ title: 'تغيير الباسورد', okText: 'ابعت الرابط', message: 'هنبعت لـ «' + em2 + '» رابط يغيّر بيه باسورده بنفسه. محدش بيقدر يحدد باسورد حد تاني — ولا المالك.' })
            .then(function (ok) {
              if (!ok) return;
              Auth.sendReset(em2).then(function () { U.toast('اتبعت رابط إعادة التعيين', 'ok'); })
                .catch(function (er) { U.toast(er.message || 'مش قادر أبعت الرابط', 'err'); });
            });
        });

        U.on(root, 'click', '[data-toggle-member]', function (e, el2) {
          var em3 = el2.getAttribute('data-toggle-member');
          var makeActive = el2.getAttribute('data-active') === '0';
          U.confirm({
            title: makeActive ? 'إعادة تفعيل مستخدم' : 'إيقاف مستخدم',
            danger: !makeActive, okText: makeActive ? 'فعّل' : 'أوقف',
            message: makeActive ? ('هيرجع «' + em3 + '» يفتح التطبيق بصلاحياته.' ) : ('«' + em3 + '» مش هيقدر يفتح التطبيق لحد ما ترجّعه. بياناته مش بتتمسح.')
          }).then(function (ok) {
            if (!ok) return;
          Auth.Members.setActive(em3, makeActive).then(function () {
            U.toast(makeActive ? 'اتشغّل الوصول' : 'اتوقف الوصول', 'ok');
            loadList();
          }).catch(function (er) {
            U.toast((er && er.status === 400) ? 'شغّل تحديث قاعدة البيانات من supabase/schema.sql الأول' : (er.message || 'مش قادر أغيّر الحالة'), 'err');
          });
          });
        });

        U.on(root, 'click', '[data-del-member]', function (e, el2) {
          var em = el2.getAttribute('data-del-member');
          U.confirm({ title: 'حذف المستخدم', danger: true, okText: 'احذف نهائي', message: 'هتشيل وصول «' + em + '» نهائيًا ومش هيقدر يفتح التطبيق تاني. الحذف مش بيتلغى، وتقدر تضيفه من جديد لو حبيت.' })
            .then(function (ok) {
              if (!ok) return;
              Auth.Members.remove(em).then(function () {
                M.log('setup', 'شال مستخدم', em);
                U.toast('تم شيل الصلاحية', 'ok');
                loadList();
              }).catch(function (er) { U.toast(er.message || 'مش قادر أشيل', 'err'); });
            });
        });
      }

      var restore = root.querySelector('[data-restore]');
      if (restore) restore.onclick = function () {
        var b = M.adapter.getBackup ? M.adapter.getBackup() : null;
        if (!b) { U.toast('مفيش نسخة أمان', 'err'); return; }
        U.confirm({
          title: 'استرجاع نسخة الأمان', danger: true, okText: 'استرجع',
          message: 'هيتم استبدال البيانات الحالية بالنسخة اللي فيها ' + b.transactions.length + ' حركة. متأكد؟'
        }).then(function (ok) {
          if (!ok) return;
          M.importDb(b);
          U.toast('تم الاسترجاع', 'ok');
          App.render();
        });
      };

      var exp = root.querySelector('[data-export]');
      if (exp) exp.onclick = function () {
        U.modal({
          title: 'تصدير نسخة',
          body: '<form id="exp-form" class="form-grid">' +
            '<div class="field span2"><label for="exp-pass">باسورد للتشفير (اختياري)</label>' +
            '<input class="input" id="exp-pass" type="password" dir="ltr" autocomplete="new-password" placeholder="سيبه فاضي لو مش عايز تشفير">' +
            '<div class="hint">لو حطيت باسورد، الملف ميفتحش غير بيه. الباسورد مش بيتحفظ في أي مكان — لو نسيته الملف بيروح.</div></div>' +
            '</form>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="exp-form">تصدير</button>',
          onMount: function (m, close) {
            var inp = m.querySelector('#exp-pass');
            setTimeout(function () { if (inp) inp.focus(); }, 60);
            m.querySelector('#exp-form').onsubmit = function (ev) {
              ev.preventDefault();
              var pass = (inp.value || '').trim();
              close();
              Backup.pack(M.db, pass).then(function (text) {
                M.log('data', 'صدّر', pass ? 'نسخة مشفّرة' : 'نسخة احتياطية');
                var blob = new Blob([text], { type: 'application/json' });
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'masarif-backup-' + U.todayISO() + (pass ? '-enc' : '') + '.json';
                document.body.appendChild(a); a.click(); a.remove();
                U.toast(pass ? 'اتصدّرت نسخة مشفّرة' : 'تم تصدير النسخة', 'ok');
              }).catch(function (e) { U.toast('مش قادر أصدّر: ' + e.message, 'err'); });
            };
          }
        });
      };

      var hist = root.querySelector('#hist-file');
      if (hist) hist.onchange = function () {
        var f = hist.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          var obj;
          try { obj = JSON.parse(fr.result); } catch (e) { U.toast('الملف مش صالح: مش JSON', 'err'); return; }
          var run = function (data) {
            var r = M.importHistory(data);
            hist.value = '';
            if (r.error) { U.toast(r.error, 'err'); return; }
            U.toast('اتضاف ' + r.added + ' حركة للسجل القديم' + (r.skipped ? ' · اتخطى ' + r.skipped : ''), 'ok');
            App.render();
          };
          if (!Backup.isEncrypted(obj)) { run(obj); return; }
          U.toast('ملف السجل لازم يكون من غير باسورد.', 'err');
        };
        fr.readAsText(f);
      };

      /* الاستعادة: مسارين — ملف أو لصق الكود. كل نتيجة بتظهر في نافذة، ومفيش سكوت */
      function setupFail(msg) {
        U.modal({
          title: 'الاستعادة ما تمتش',
          body: '<div class="form-grid"><div class="field span2"><div class="help" style="line-height:1.9">' + U.esc(msg) + '</div></div></div>',
          footer: '<button class="btn btn-ghost" data-close>تمام</button>'
        });
      }
      /* الاستعادة الانتقائية: كل قسم معلّم بيتمسح ويترجع من الملف، والباقي ما يتلمسش */
      function restoreDone(r) {
        if (!r || typeof r !== 'object') { setupFail('الاستعادة رجعت من غير نتيجة — جرّب تاني.'); return; }
        if (r.error) { setupFail(r.error); return; }
        var bits = [];
        if (r.accounts) bits.push(r.accounts + ' حساب');
        if (r.cards) bits.push(r.cards + ' كارت');
        if (r.categories) bits.push(r.categories + ' صنف');
        if (r.parties) bits.push(r.parties + ' طرف');
        if (r.items) bits.push(r.items + ' بند');
        if (r.txns) bits.push(r.txns + ' حركة');
        if (r.budgets) bits.push(r.budgets + ' ميزانية');
        if (r.settings) bits.push('الإعدادات');
        if (r.log) bits.push(r.log + ' سطر سجل');
        var notes = '';
        if (r.skipped) notes += '<div class="help" style="margin-top:8px">اتخطى ' + r.skipped + ' بند لأن حسابه أو صنفه مش موجود في الملف اللي رجعته.</div>';
        if (r.orphans) notes += '<div class="help" style="margin-top:8px">' + r.orphans + ' حركة أو ميزانية بقيت مربوطة بحساب أو صنف مش موجود — راجعها.</div>';
        U.modal({
          title: 'تمت الاستعادة',
          body: '<div class="form-grid"><div class="field span2"><div class="help" style="line-height:1.9">' +
            'اللي رجع من الملف: <b>' + bits.join(' · ') + '</b><br>الباقي زي ما هو.' +
            '</div>' + notes + '</div></div>',
          footer: '<button class="btn btn-primary" data-close>تمام</button>'
        });
        App.render();
      }

      /* الملف ممكن يكون مشفّر: بنطلب الباسورد الأول */
      function setupAskPass(obj, fileName) {
        U.modal({
          title: 'الملف مشفّر',
          body: '<form id="setup-pass-form" class="form-grid">' +
            '<div class="field span2"><label for="setup-pass">باسورد الملف</label>' +
            '<input class="input" id="setup-pass" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••">' +
            '<div class="hint">الملف ده مشفّر — لازم الباسورد اللي حطيته وقت التصدير.</div></div>' +
            '<div class="auth-err" id="setup-pass-err" hidden></div></form>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="setup-pass-form">افتح الملف</button>',
          onMount: function (m, close) {
            var inp = m.querySelector('#setup-pass'), err = m.querySelector('#setup-pass-err'), btn = m.querySelector('[type="submit"]');
            setTimeout(function () { if (inp) inp.focus(); }, 60);
            m.querySelector('#setup-pass-form').onsubmit = function (ev) {
              ev.preventDefault();
              var pass = (inp.value || '');
              if (!pass) { err.textContent = 'اكتب الباسورد.'; err.hidden = false; return; }
              btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بنفتح…';
              Backup.unpack(obj, pass).then(function (db) {
                close(); setupChoose(db, fileName || '');
              }).catch(function (e2) {
                btn.disabled = false; btn.textContent = 'افتح الملف';
                err.textContent = e2 && e2.wrongPassword ? 'الباسورد غلط — جرّب تاني.' : ('مش قادر أفتح الملف: ' + ((e2 && e2.message) || e2));
                err.hidden = false; inp.value = ''; inp.focus();
              });
            };
          }
        });
      }

      /* ملف إعداد (مش نسخة كاملة): بيضيف الناقص بس — مفيش مسح */
      function setupMerge(db) {
        var pv;
        try { pv = M.setupPreview(db); } catch (e) { setupFail('مش قادر أقرا محتوى الملف: ' + ((e && e.message) || e)); return; }
        if (!pv) { setupFail('الملف مش صالح.'); return; }
        var bits = [];
        if (pv.accounts.total) bits.push(pv.accounts.total + ' حساب');
        if (pv.cards.total) bits.push(pv.cards.total + ' كارت');
        if (pv.categories.total) bits.push(pv.categories.total + ' صنف');
        if (pv.parties.total) bits.push(pv.parties.total + ' طرف');
        if (pv.transactions.total) bits.push(pv.transactions.total + ' حركة');
        if (pv.budgets.total) bits.push(pv.budgets.total + ' ميزانية');
        U.modal({
          title: 'الملف ده ملف إعداد',
          body: '<div class="form-grid"><div class="field span2"><div class="help" style="line-height:1.9">' +
            'الملف ده مفيهوش نسخة كاملة من بياناتك (مفيش إعدادات ولا سجل) — فهو بيتعامل كملف إعداد: <b>بيضيف اللي ناقص بس</b>، ومفيش أي حاجة عندك هتتمسح أو تتغيّر.' +
            '</div><div class="help" style="margin-top:8px">اللي جواه: <b>' + U.esc(bits.join(' · ')) + '</b></div></div></div>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="button" data-merge-go>ضيف اللي ناقص</button>',
          onMount: function (m, close) {
            m.querySelector('[data-merge-go]').onclick = function () {
              close();
              var r;
              try { r = M.importSetup(db, { sections: { accounts: true, cards: true, categories: true, parties: true, transactions: true, budgets: true } }); }
              catch (e) { setupFail('حصل خطأ: ' + ((e && e.message) || e)); return; }
              if (r && r.error) { setupFail(r.error); return; }
              var add = [];
              if (r.accounts) add.push(r.accounts + ' حساب');
              if (r.cards) add.push(r.cards + ' كارت');
              if (r.categories) add.push(r.categories + ' صنف');
              if (r.parties) add.push(r.parties + ' طرف');
              if (r.items) add.push(r.items + ' بند');
              if (r.txns) add.push(r.txns + ' حركة');
              if (r.budgets) add.push(r.budgets + ' ميزانية');
              U.modal({
                title: 'تمت الإضافة',
                body: '<div class="form-grid"><div class="field span2"><div class="help" style="line-height:1.9">' +
                  (add.length ? 'اتضاف: <b>' + add.join(' · ') + '</b>' : 'مفيش حاجة اتضافت — كله موجود عندك.') +
                  '</div></div></div>',
                footer: '<button class="btn btn-primary" data-close>تمام</button>'
              });
              App.render();
            };
          }
        });
      }

      function setupChoose(db, fileName) {
        /* الاستبدال مسموح لملفات النسخ الكاملة بس (فيها createdAt و settings) */
        if (!(db && db.createdAt && db.settings)) { setupMerge(db); return; }
        var pv;
        try { pv = M.restorePreview(db); } catch (e) { setupFail('مش قادر أقرا محتوى الملف: ' + ((e && e.message) || e)); return; }
        var total = pv.accounts.file + pv.cards.file + pv.categories.file + pv.parties.file + pv.transactions.file + pv.budgets.file;
        if (!total && !pv.settings.file && !pv.log.file) { setupFail('الملف مفيهوش أقسام تستعيدها.'); return; }
        var made = '';
        try {
          var d = db && db.createdAt ? new Date(db.createdAt) : null;
          if (d && !isNaN(d.getTime())) made = ' · اتصدّر ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
        } catch (e) {}
        function gap(file, mine) {
          return (file === 0 && mine > 0) ? ' — الملف مفيهوش حاجة، لو علّمتها هتتمسح من عندك' : '';
        }
        var rows = [
          ['accounts', 'الأرصدة', 'الحسابات والرصيد الافتتاحي وعدّاد الفئات — في الملف: ' + pv.accounts.file + ' · عندك: ' + pv.accounts.mine + gap(pv.accounts.file, pv.accounts.mine), false],
          ['cards', 'الكروت', 'في الملف: ' + pv.cards.file + ' · عندك: ' + pv.cards.mine + ' — الحدود وأيام الكشف والاستحقاق' + gap(pv.cards.file, pv.cards.mine), false],
          ['categories', 'التصنيفات ومصادر الدخل', 'في الملف: ' + pv.categories.file + ' · عندك: ' + pv.categories.mine + gap(pv.categories.file, pv.categories.mine), false],
          ['parties', 'الأطراف والسُلف', 'في الملف: ' + pv.parties.file + ' طرف و' + pv.parties.items + ' بند · عندك: ' + pv.parties.mine + ' طرف و' + pv.parties.myItems + ' بند' + gap(pv.parties.file, pv.parties.mine), false],
          ['transactions', 'الحركات', 'في الملف: ' + pv.transactions.file + ' · عندك: ' + pv.transactions.mine + gap(pv.transactions.file, pv.transactions.mine) + (pv.transactions.noLink ? (' · ' + pv.transactions.noLink + ' حركة هتتربط بالخزنة') : ''), false],
          ['budgets', 'الميزانيات', 'في الملف: ' + pv.budgets.file + ' · عندك: ' + pv.budgets.mine + gap(pv.budgets.file, pv.budgets.mine), false],
          ['settings', 'الإعدادات', pv.settings.file ? ('العملة ' + (pv.settings.currency || '—') + ' · اللغة ' + (pv.settings.locale || '—')) : 'مفيش إعدادات في الملف', false],
          ['log', 'السجل', 'في الملف: ' + pv.log.file + ' · عندك: ' + pv.log.mine, false]
        ];
        var list = rows.map(function (r) {
          return '<label class="row" style="gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--line)">' +
            '<input type="checkbox" data-sec="' + r[0] + '"' + (r[3] ? ' checked' : '') + ' style="margin-top:3px">' +
            '<span style="flex:1"><b style="font-size:13px">' + U.esc(r[1]) + '</b>' +
            '<span class="small muted" style="display:block">' + U.esc(r[2]) + '</span></span></label>';
        }).join('');
        var fileBox = (fileName || made)
          ? '<div class="field span2" style="padding:9px 11px;border:1px solid var(--line);border-radius:10px;margin-bottom:2px">' +
            '<div style="font-size:12.5px;font-weight:700">' + U.esc(fileName || 'الملف اللي اخترته') + '</div>' +
            '<div class="small" style="color:var(--ink-2)">' + U.esc(made.replace(/^ · /, '')) + '</div></div>'
          : '';
        U.modal({
          title: 'استعادة إعداد كامل',
          wide: true,
          body: '<div class="form-grid">' + fileBox +
            '<div class="field span2" style="padding:9px 11px;border:1px solid #e6b8b8;background:#fdf4f4;border-radius:10px;margin:2px 0 4px">' +
              '<div style="font-size:12.5px;font-weight:700;color:#a32a2a">الأقسام المعلّمة هتتمسح من البرنامج وتترجع من الملف.</div>' +
              '<div class="small" style="color:#8a4a4a;margin-top:3px">الأقسام اللي مش هتعلّم عليها مش هتتغيّر خالص.</div></div>' +
            '<div class="field span2">' + list + '</div></div>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button>' +
            '<button class="btn btn-primary" type="button" data-setup-go>رجّع المعلّم</button>',
          onMount: function (m, close) {
            m.querySelector('[data-setup-go]').onclick = function () {
              var sections = {}, any = false;
              m.querySelectorAll('[data-sec]').forEach(function (cb) {
                sections[cb.getAttribute('data-sec')] = !!cb.checked;
                if (cb.checked) any = true;
              });
              if (!any) { U.toast('علّم على قسم واحد على الأقل', 'err'); return; }
              close();
              try { restoreDone(M.restoreSections(db, { sections: sections })); } catch (e) {
                setupFail('حصل خطأ وأنا بحفظ: ' + ((e && e.message) || e));
              }
            };
          }
        });
      }

      function setupRun(text, fileName) {
        var obj;
        try { obj = JSON.parse(text); } catch (e) {
          setupFail('الكود مش JSON صالح. اتأكد إنك اخترت ملف النسخة نفسه (مش صورة ولا ملف تاني).');
          return;
        }
        if (window.Backup && Backup.isEncrypted(obj)) { setupAskPass(obj, fileName || ''); return; }
        setupChoose(obj, fileName || '');
      }
      var setupF = root.querySelector('#setup-file');
      if (setupF) setupF.onchange = function () {
        var f = setupF.files[0];
        if (!f) { setupFail('ما اخترتش ملف. اضغط «اختار ملف» تاني واختار ملف النسخة.'); return; }
        var fr = new FileReader();
        fr.onerror = function () { setupFail('مش قادر أقرا الملف اللي اخترته. جرّب تختاره تاني.'); };
        fr.onload = function () {
          var txt = String(fr.result || '');
          var nm = f.name || '';
          setupF.value = '';
          if (!txt.trim()) { setupFail('الملف فاضي.'); return; }
          setupRun(txt, nm);
        };
        fr.readAsText(f);
      };
      var pasteBtn = root.querySelector('[data-setup-paste]');
      if (pasteBtn) pasteBtn.onclick = function () {
        U.modal({
          title: 'الصق كود الاستعادة',
          body: '<form id="setup-paste-form" class="form-grid"><div class="field span2">' +
            '<label for="setup-paste">الكود</label>' +
            '<textarea id="setup-paste" class="input" rows="7" style="height:auto;padding:10px;font-size:12px" placeholder="الصق هنا محتوى ملف restore-haitham.json"></textarea>' +
            '<div class="hint">لو اختيار الملف مش شغال على جهازك، افتح الملف وانسخ كل الكود والصقه هنا.</div></div></form>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="setup-paste-form">استعيد</button>',
          onMount: function (m, close) {
            m.querySelector('#setup-paste-form').onsubmit = function (ev) {
              ev.preventDefault();
              var txt = (m.querySelector('#setup-paste').value || '').trim();
              if (!txt) { U.toast('الصق الكود الأول', 'err'); return; }
              close();
              setupRun(txt);
            };
          }
        });
      };

      var pitems = root.querySelector('#pitems-file');
      if (pitems) pitems.onchange = function () {
        var f = pitems.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          var obj;
          try { obj = JSON.parse(fr.result); } catch (e) { U.toast('الملف مش صالح: مش JSON', 'err'); return; }
          var r = M.importPartyItems(obj);
          pitems.value = '';
          if (r.error) { U.toast(r.error, 'err'); return; }
          var msg = 'اتضاف ' + r.added + ' بند' + (r.skipped ? ' · اتخطى ' + r.skipped : '');
          if (r.missing && r.missing.length) msg += ' · مفيش طرف اسمه: ' + r.missing.join('، ');
          U.toast(msg, r.missing && r.missing.length ? 'err' : 'ok');
          App.render();
        };
        fr.readAsText(f);
      };

      var imp = root.querySelector('#imp-file');
      if (imp) imp.onchange = function () {
        var f = imp.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          var obj;
          try { obj = JSON.parse(fr.result); } catch (e) { U.toast('الملف مش صالح: مش JSON', 'err'); return; }
          var applyDb = function (db) {
            if (!db || !db.transactions) { U.toast('الملف مش صالح: مفيش حركات جواه', 'err'); return; }
            M.importDb(db);
            U.toast('تم استيراد البيانات', 'ok');
            App.render();
          };
          if (!Backup.isEncrypted(obj)) { applyDb(obj); return; }
          /* الملف مشفّر: بنطلب الباسورد */
          U.modal({
            title: 'الملف مشفّر',
            body: '<form id="imp-form" class="form-grid">' +
              '<div class="field span2"><label for="imp-pass">باسورد الملف</label>' +
              '<input class="input" id="imp-pass" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••"></div>' +
              '<div class="auth-err" id="imp-err" hidden></div></form>',
            footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="imp-form">افتح واستورد</button>',
            onMount: function (m, close) {
              var inp = m.querySelector('#imp-pass');
              var err = m.querySelector('#imp-err');
              var btn = m.querySelector('[type="submit"]');
              setTimeout(function () { if (inp) inp.focus(); }, 60);
              m.querySelector('#imp-form').onsubmit = function (ev) {
                ev.preventDefault();
                var pass = (inp.value || '');
                if (!pass) { err.textContent = 'اكتب الباسورد.'; err.hidden = false; return; }
                btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بنفتح…';
                Backup.unpack(obj, pass).then(function (db) {
                  close();
                  applyDb(db);
                }).catch(function (e2) {
                  btn.disabled = false; btn.textContent = 'افتح واستورد';
                  err.textContent = e2.wrongPassword ? 'الباسورد غلط — جرّب تاني.' : ('مش قادر أفتح الملف: ' + e2.message);
                  err.hidden = false;
                  inp.value = ''; inp.focus();
                });
              };
            }
          });
        };
        fr.readAsText(f);
        imp.value = '';
      };

      var em2 = root.querySelector('[data-empty]');
      if (em2) em2.onclick = function () {
        if (!M.canWrite()) { U.toast('حسابك للاطلاع فقط — مفيش مسح.', 'err'); return; }
        var parts = [
          ['transactions', 'الحركات', (M.db.transactions || []).length],
          ['accounts', 'الأرصدة', (M.db.accounts || []).length],
          ['cards', 'الكروت', (M.db.cards || []).length],
          ['parties', 'الأطراف', (M.db.parties || []).length],
          ['budgets', 'الميزانيات', (M.db.budgets || []).length],
          ['categories', 'الأصناف', (M.db.categories || []).length],
          ['log', 'السجل', (M.db.log || []).length]
        ];
        U.modal({
          title: 'مسح البيانات',
          body: '<div class="form-grid">' +
            '<div class="field span2"><label>هتمسح إيه؟</label>' +
            parts.map(function (p) {
              return '<label class="row" style="gap:8px;align-items:center;padding:5px 0"><input type="checkbox" data-wipe-part="' + p[0] + '">' +
                '<span>' + p[1] + '</span><span class="small muted">(' + p[2] + ')</span></label>';
            }).join('') + '</div>' +
            '<div class="field"><label for="wipe-from">من يوم (للحركات)</label><input class="input" id="wipe-from" type="date"></div>' +
            '<div class="field"><label for="wipe-to">إلى يوم</label><input class="input" id="wipe-to" type="date"></div>' +
            '<div class="field span2"><div class="help">لو سيبت التاريخين فاضيين، كل الحركات هتتشال. ولو مسحت الحسابات أو الكروت أو الأصناف، الحركات اللي عليها بتتشال معاها عشان مفيش صفوف معلّقة.</div></div>' +
            '<div class="auth-err" id="wipe-err" hidden></div></div>',
          footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-danger" type="button" data-wipe-all>مسح الكل</button><button class="btn btn-danger" type="button" data-wipe-go>امسح المحدد</button>',
          onMount: function (m, close) {
            m.querySelector('[data-wipe-all]').onclick = function () {
              U.modal({
                title: 'متأكد؟ مسح كل حاجة',
                body: '<div class="form-grid"><div class="field span2">' +
                  '<div class="help" style="line-height:1.9">هيمسح <b>كل حاجة</b>: الحركات، الأرصدة، الكروت، الأطراف، الميزانيات، الأصناف، وكمان <b>السجل</b> كله.<br>' +
                  'التطبيق هيبقى <b>فاضي تمام</b>: مفيش أصناف، ولا خزنة، ولا حسابات، ولا كروت — هتبدأ من الصفر بإيدك.<br>' +
                  '<b>مفيش رجوع بعد الخطوة دي.</b> خد نسخة احتياطية الأول لو مش متأكد.</div></div></div>',
                footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-danger" type="button" data-wipe-all-go>أيوه، امسح كل حاجة</button>',
                onMount: function (m2, close2) {
                  m2.querySelector('[data-wipe-all-go]').onclick = function () {
                    close2();
                    var res = M.wipeAll();
                    if (res === null) return;
                    var finish = function (saved) {
                      if (saved === false) U.toast('اتمسح على الجهاز — الحفظ على السيرفر فشل', 'err');
                      else U.toast('التطبيق رجع زي أول مرة — كل حاجة اتمسحت', 'ok');
                      App.go('dashboard');
                      App.render();
                    };
                    var p = M.saveNow ? M.saveNow() : null;
                    if (p && typeof p.then === 'function') p.then(finish, function () { finish(false); });
                    else finish();
                  };
                }
              });
              close();
            };
            m.querySelector('[data-wipe-go]').onclick = function () {
              var sel = {};
              var any = false;
              m.querySelectorAll('[data-wipe-part]').forEach(function (cb) {
                if (cb.checked) { sel[cb.getAttribute('data-wipe-part')] = true; any = true; }
              });
              var err = m.querySelector('#wipe-err');
              if (!any) { err.textContent = 'اختار حاجة واحدة على الأقل.'; err.hidden = false; return; }
              var from = (m.querySelector('#wipe-from').value || '');
              var to = (m.querySelector('#wipe-to').value || '');
              if (from && to && from > to) { err.textContent = '«من» بعد «إلى» — ظبط التاريخ.'; err.hidden = false; return; }
              close();
              var res = M.wipeParts({ transactions: !!sel.transactions, accounts: !!sel.accounts, cards: !!sel.cards,
                parties: !!sel.parties, budgets: !!sel.budgets, categories: !!sel.categories, log: !!sel.log, from: from, to: to });
              if (res === null) return;
              var finish = function (saved) {
                if (saved === false) U.toast('اتمسح على الجهاز — الحفظ على السيرفر فشل', 'err');
                else U.toast(res.summary ? 'اتمسح: ' + res.summary : 'مفيش حاجة اتحددت', 'ok');
                App.go('dashboard');
              };
              var p = M.saveNow ? M.saveNow() : null;
              if (p && typeof p.then === 'function') p.then(finish, function () { finish(false); });
              else finish();
            };
          }
        });
      };

    }
  };

  /* ---------- نافذة صلاحيات العضو ---------- */
  function permsModal(email, cur, onSave) {
    var p = Auth.effective('member', cur);
    function box(key, label, hint, disabled) {
      return '<label class="switch" style="display:flex;align-items:center;gap:10px;padding:7px 0' + (disabled ? ';opacity:.45' : '') + '">' +
        '<input type="checkbox" data-perm="' + key + '"' + (p[key] ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
        '<span class="track"></span><span class="sw-lbl">' + U.esc(label) +
        (hint ? '<span class="hint" style="display:block;font-weight:400">' + U.esc(hint) + '</span>' : '') + '</span></label>';
    }

    U.modal({
      title: 'صلاحيات ' + email,
      wide: true,
      body: '<div class="help" style="margin-bottom:10px">اختار اللي يشوفه واللي يقدر يعمله. أي حاجة مش مسموحة مش بتتبعت لجهازه أصلاً، والسيرفر بيرفضها لو حاول.</div>' +
        '<div class="grid g-2" style="gap:18px">' +
        '<div><div class="lbl-sm" style="margin-bottom:4px">يشوف إيه</div>' +
        box('tx_expense', 'المصروفات') +
        box('tx_income', 'الدخل') +
        box('tx_transfer', 'التحويلات وسداد الكروت') +
        box('tx_loan', 'السلف والمستحق عند الآخرين') +
        box('accounts', 'الأرصدة', p.tx_income ? 'بيتطلب صلاحية الدخل — الرصيد بيفضح الدخل' : 'محتاج صلاحية «الدخل» الأول', !p.tx_income) +
        box('cards', 'الكروت') +
        box('reports', 'التقارير') +
        '</div>' +
        '<div><div class="lbl-sm" style="margin-bottom:4px">يقدر يعمل إيه</div>' +
        box('add_txn', 'يضيف حركة') +
        box('edit_txn', 'يعدل حركة') +
        box('delete_txn', 'يحذف حركة') +
        box('edit_accounts', 'يعدل حسابات') +
        box('edit_cards', 'يعدل كروت') +
        box('add_categories', 'يضيف أصناف') +
        '</div></div>' +
        '<div class="help" style="margin-top:10px">التحصيل محتاج «يضيف حركة» و«يعدل حركة» مع بعض. الميزانية والسجل للمالك بس.</div>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" data-save-perms>حفظ</button>',
      onMount: function (m, close) {
        var boxes = m.querySelectorAll('[data-perm]');
        function sync() {
          var income = m.querySelector('[data-perm="tx_income"]').checked;
          var acc = m.querySelector('[data-perm="accounts"]');
          acc.disabled = !income;
          if (!income) acc.checked = false;
        }
        boxes.forEach(function (b) { b.onchange = sync; });
        sync();
        m.querySelector('[data-save-perms]').onclick = function () {
          var out = {};
          boxes.forEach(function (b) { out[b.getAttribute('data-perm')] = !!b.checked; });
          if (out.accounts && !out.tx_income) out.accounts = false;
          close();
          onSave(out);
        };
      }
    });
  }
})();

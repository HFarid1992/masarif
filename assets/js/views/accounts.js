/* صفحات: الحسابات والكروت — التحويلات بتتعمل من «إضافة حركة» وبتتعرض في «الحركات» */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  var KIND_LABEL = { bank: 'حسابات بنكية', cash: 'الخزنة', wallet: 'محافظ إلكترونية' };
  var KIND_ICON = { bank: 'bank', cash: 'cash', wallet: 'phone' };

  /* ============================ الحسابات ============================ */
  Views.accounts = {
    title: 'الأرصدة',
    icon: 'wallet',
    sub: function () { return 'خزنة الكاش والحسابات البنكية والمحافظ'; },

    render: function () {
      var t = M.totals();
      var cash = M.cashAccount();
      var ro = !VH.can('edit_accounts');
      var html = '<div class="grid kpis" style="margin-bottom:16px">' +
        VH.kpi({ label: 'الخزنة (كاش)', value: cash ? M.accountBalance(cash.id) : 0, icon: 'cash', cls: 'dark', hint: '<span>بيتخصم منها كل مصروف كاش</span>' }) +
        VH.kpi({ label: 'حسابات بنكية', value: t.banks, icon: 'bank', hint: '<span>' + M.db.accounts.filter(function (a) { return a.kind === 'bank'; }).length + ' حساب</span>' }) +
        VH.kpi({ label: 'محافظ إلكترونية', value: t.wallets, icon: 'phone', hint: '<span>' + M.db.accounts.filter(function (a) { return a.kind === 'wallet'; }).length + ' محفظة</span>' }) +
        VH.kpi({ label: 'إجمالي الفلوس', value: t.accountsTotal, icon: 'wallet', hint: '<span>قبل خصم مستحقات الكروت</span>' }) +
        '</div>';

      html += '<div class="card"><div class="card-head"><div><h3>أرصدتك</h3><div class="hint">الرصيد = رصيد افتتاحي + دخل + تحصيل + تحويل داخل − مصروف − تحويل خارج</div></div>' +
        (ro ? '' : '<button class="btn btn-sm btn-primary" data-add-acc>＋ حساب جديد</button>') + '</div>' +
        '<div class="card-pad"><div class="grid g-3">';

      if (!M.db.accounts.length) {
        html += VH.empty({ icon: 'wallet', title: 'مفيش حسابات', text: ro ? 'مفيش حسابات مسجلة.' : 'ضيف حسابك البنكي أو الخزنة عشان تبدأ.', action: ro ? '' : '<button class="btn btn-primary btn-sm" data-add-acc>＋ حساب جديد</button>' });
      }
      M.accountsOrdered().forEach(function (a) {
        var bal = M.accountBalance(a.id);
        var txns = M.db.transactions.filter(function (x) { return x.accountId === a.id || x.toAccountId === a.id; }).length;
        html += '<div class="tile ' + (a.kind === 'cash' ? 'cash' : '') + '" data-acc-row="' + a.id + '"' + (ro ? '' : ' title="اسحب لتغيير الترتيب"') + '>' +
          '<div class="tile-top"><div class="row" style="gap:11px;align-items:center">' +
          (function () {
            var bc = M.brandColor(a.bank || a.name) || a.color || '';
            return '<span class="kind-ico ' + a.kind + '" style="' + (bc ? 'background:' + bc + '1a;color:' + bc : '') + '">' + U.icon(KIND_ICON[a.kind] || 'bank', 18) + '</span>';
          })() +
          '<div><div class="tile-name">' + U.esc(a.name) + '</div><div class="tile-sub">' + KIND_LABEL[a.kind] + (a.last4 ? ' · ••' + U.esc(a.last4) : '') + '</div></div></div>' +
          (ro ? '<div></div>' : '<div class="row" style="gap:2px"><button class="icon-btn" data-edit-acc="' + a.id + '" title="تعديل">' + U.icon('edit', 16) + '</button>' +
          '<button class="icon-btn" data-del-acc="' + a.id + '" title="حذف">' + U.icon('trash', 16) + '</button></div>') + '</div>' +
          '<div><div class="tile-bal" style="' + (bal < 0 ? 'color:var(--expense)' : '') + '">' + U.money(bal) + '</div>' +
          '<div class="tile-sub">رصيد افتتاحي ' + U.money(a.opening) + ' · ' + txns + ' حركة</div></div>' +
          (a.kind === 'cash' && !U.num(a.opening) && !txns && !ro
            ? '<button class="btn btn-sm btn-ghost" data-opening="' + a.id + '" style="align-self:flex-start">' + U.icon('edit', 14) + ' حدد الرصيد الافتتاحي</button>'
            : '') +
          (a.note ? '<div class="tile-sub" style="border-top:1px dashed var(--line-2);padding-top:8px">' + U.esc(a.note) + '</div>' : '') +
          '</div>';
      });
      html += '</div></div></div>';

      return html;
    },

    mount: function (root) {
      /* ترتيب الحسابات بالسحب — نسخة حرفية من سحب «مصادر الدخل» اللي شغال:
         مفيش انتظار ولا ضغط مطوّل، السحب بيبدأ بعد 12px حركة، والكليك العادي بيفضل كليك */
      var drag = null;
      function clearHints() { root.querySelectorAll('.drop-hint').forEach(function (x) { x.classList.remove('drop-hint'); }); }
      function clearDragging() { root.querySelectorAll('.dragging').forEach(function (x) { x.classList.remove('dragging'); }); }
      root.addEventListener('pointerdown', function (e) {
        if (!VH.can('edit_accounts')) return;
        var t = e.target.closest ? e.target.closest('[data-acc-row]') : null;
        if (!t) return;
        if (e.target.closest('[data-edit-acc],[data-del-acc],[data-opening]')) return;
        drag = { id: t.getAttribute('data-acc-row'), el: t, x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId };
      });
      root.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.pid) return;
        if (!drag.moved) {
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          if ((dx * dx + dy * dy) < 36) return;         /* أقل من 6px = كليك، مش سحب */
          drag.moved = true;
        }
        try { e.preventDefault(); } catch (err) {}
        drag.el.classList.add('dragging');
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var over = under && under.closest ? under.closest('[data-acc-row]') : null;
        clearHints();
        if (over && over.getAttribute('data-acc-row') !== drag.id) over.classList.add('drop-hint');
      });
      function endDrag(e) {
        if (!drag) return;
        var d = drag; drag = null;
        clearHints(); clearDragging();
        if (!d.moved) return;                            /* كليك عادي — مش سحب */
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var over = under && under.closest ? under.closest('[data-acc-row]') : null;
        if (!over) return;
        var targetId = over.getAttribute('data-acc-row');
        if (targetId === d.id) return;
        var tr = over.getBoundingClientRect();
        var sr = d.el.getBoundingClientRect();
        var sameRow = Math.abs((tr.top + tr.height / 2) - (sr.top + sr.height / 2)) < Math.min(tr.height, sr.height);
        var after = sameRow ? (e.clientX < (tr.left + tr.width / 2)) : (e.clientY > (tr.top + tr.height / 2));
        if (M.moveAccountTo(d.id, targetId, after)) {
          U.toast('اتغيّر ترتيب الحسابات', 'ok');
          App.render();
        }
      }
      root.addEventListener('pointerup', endDrag);
      window.addEventListener('pointerup', endDrag);
      root.addEventListener('pointercancel', function () { drag = null; clearHints(); clearDragging(); });

      U.on(root, 'click', '[data-add-acc]', function () { accountModal(null); });
      U.on(root, 'click', '[data-edit-acc]', function (e, el) { accountModal(M.account(el.getAttribute('data-edit-acc'))); });
      U.on(root, 'click', '[data-del-acc]', function (e, el) {
        var a = M.account(el.getAttribute('data-del-acc'));
        if (!a) return;
        U.confirm({
          title: 'حذف الحساب', danger: true, okText: 'احذف',
          message: 'هتحذف «' + a.name + '» وكل الحركات المرتبطة بيه. مش هتقدر ترجعها بعد الحفظ.'
        }).then(function (ok) {
          if (!ok) return;
          M.removeAccount(a.id);
          U.toast('تم حذف الحساب', 'ok');
          App.render();
        });
      });
    }
  };

  function accountModal(acc) {
    var isNew = !acc;
    var a = acc || { name: '', bank: '', kind: 'bank', opening: 0, note: '' };
    U.modal({
      title: isNew ? 'حساب جديد' : 'تعديل الحساب',
      body: '<form id="acc-form" class="form-grid" novalidate>' +
        '<div class="field span2"><label>البنك / الجهة</label><input class="input" name="bank" value="' + U.esc(a.bank === '—' ? '' : (a.bank || a.name || '')) + '" placeholder="مثال: البنك الأهلي المصري · فودافون كاش"></div>' +
        '<div class="field"><label>النوع</label><select class="select" name="kind">' +
        ['bank', 'cash', 'wallet'].map(function (k) { return '<option value="' + k + '"' + (a.kind === k ? ' selected' : '') + '>' + KIND_LABEL[k] + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>آخر ٤ أرقام <span class="muted" style="font-weight:400">(اختياري)</span></label><input class="input" name="last4" inputmode="numeric" maxlength="4" value="' + U.esc(a.last4 || '') + '" placeholder="1234" dir="ltr"><div class="hint">لو عندك أكتر من حساب في نفس الجهة.</div></div>' +
        '<div class="field"><label>الرصيد الافتتاحي</label><input class="input" name="opening" type="number" step="any" value="' + U.num(a.opening) + '"><div class="hint">الفلوس اللي في الحساب قبل ما تبدأ تسجل هنا.</div></div>' +
        '<div class="field"><label>ملاحظة</label><input class="input" name="note" value="' + U.esc(a.note || '') + '" placeholder="اختياري"></div>' +
        VH.colorField('acc-colors', a.color || '', 'لون الحساب', 'اللون ده بيظهر في الحساب وفي الرئيسية.') +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="acc-form">حفظ</button>',
      onMount: function (m, close) {
        var getAccColor = VH.colorWire(m, 'acc-colors', a.color || M.PALETTE[M.db.accounts.length % M.PALETTE.length]);
        m.querySelector('#acc-form').onsubmit = function (e) {
          e.preventDefault();
          var fd = new FormData(e.target);
          var ent = (fd.get('bank') || '').trim();
          var kind = fd.get('kind');
          if (!ent && kind === 'cash') ent = 'الخزنة';
          var data = {
            name: ent,
            bank: ent || '—',
            kind: kind,
            opening: U.num(fd.get('opening')),
            note: (fd.get('note') || '').trim(),
            color: getAccColor() || a.color || M.PALETTE[M.db.accounts.length % M.PALETTE.length]
          };
          var last4 = String(fd.get('last4') || '').replace(/\D/g, '').slice(-4);
          if (last4) data.last4 = last4;
          var nf = e.target.querySelector('[name=bank]');
          if (!data.name) { U.toast('اكتب اسم البنك أو الجهة', 'err'); if (nf) nf.focus(); return; }
          if (M.dupIn(M.db.accounts, data.name, isNew ? null : a.id)) { VH.nameErr(nf, true); if (nf) nf.focus(); return; }
          VH.nameErr(nf, false);
          if (isNew) {
            M.addAccount(data);
          } else {
            M.updateAccount(a.id, data);
          }
          close();
          U.toast(isNew ? 'تم إضافة الحساب' : 'تم حفظ التعديل', 'ok');
          App.render();
        };
      }
    });
  }

  /* ============================ الكروت ============================ */
  Views.cards = {
    title: 'كريدت كارد',
    icon: 'card',
    sub: function () { return 'كل كارت بحدّه وكشفه وسداده وأقساطه'; },

    render: function () {
      var ro = !VH.can('edit_cards');
      var totalLimit = U.sum(M.db.cards, function (c) { return c.limit; });
      var used = U.sum(M.db.cards, function (c) { return M.cardUsed(c.id); });
      var minSum = U.sum(M.db.cards, function (c) { return M.cardMinPayment(c.id); });
      var instSum = U.sum(M.db.cards, function (c) { return M.cardInstallmentsMonthly(c.id); });

      var html = '<div class="grid kpis" style="margin-bottom:16px">' +
        VH.kpi({ label: 'إجمالي الحدود', value: totalLimit, icon: 'card', hint: '<span>' + M.db.cards.length + ' كارت</span>' }) +
        VH.kpi({ label: 'المستخدم', value: used, icon: 'arrowUp', cls: 'neg', hint: '<span>' + Math.round(U.pct(used, totalLimit || 1)) + '% من الحدود</span>' }) +
        VH.kpi({ label: 'المتاح', value: Math.max(0, totalLimit - used), icon: 'arrowDown', hint: '<span>تقدر تصرف لحد كده</span>' }) +
        VH.kpi({ label: 'أقل سداد مستحق', value: minSum, icon: 'clock', cls: 'gold', hint: '<span>+ أقساط ' + U.money(instSum) + ' شهرياً</span>' }) +
        '</div>';

      html += '<div class="card"><div class="card-head"><div><h3>كريدت كارد بتاعتك</h3><div class="hint">الأرصدة بتتحدث من حركات الكارت والسداد</div></div>' +
        (ro ? '' : '<button class="btn btn-sm btn-primary" data-add-card>＋ كريدت كارد جديد</button>') + '</div><div class="card-pad"><div class="grid g-cards">';

      if (!M.db.cards.length) {
        html += VH.empty({ icon: 'card', title: 'مفيش كروت', text: ro ? 'مفيش كروت مسجلة.' : 'ضيف كريدت كارد عشان تتابع الحد والمتاح ومواعيد السداد.', action: ro ? '' : '<button class="btn btn-primary btn-sm" data-add-card>＋ كريدت كارد جديد</button>' });
      }

      M.cardsOrdered().forEach(function (c) {
        var u = M.cardUsed(c.id), avail = M.cardAvailable(c.id);
        var p = U.pct(u, c.limit || 1);
        var stDay = U.nextDayOfMonth(c.statementDay), dueDay = U.nextDayOfMonth(c.dueDay);
        var dDue = U.daysBetween(U.todayISO(), dueDay);
        var dueCls = dDue <= 3 ? 'now' : dDue <= 7 ? 'soon' : '';
        var minPay = M.cardMinPayment(c.id);
        var insts = c.installments || [];
        var instMonthly = M.cardInstallmentsMonthly(c.id);

        html += '<div class="tile" data-card-row="' + c.id + '">' +
          '<div class="tile-top"><div class="row" style="gap:11px;align-items:center">' +
          (function () {
            var bc = M.brandColor(c.bank || c.name) || c.color || '#5b45a8';
            return '<span class="kind-ico card" style="background:' + bc + '1a;color:' + bc + '">' + U.icon('card', 18) + '</span>';
          })() +
          '<div><div class="tile-name">' + U.esc(c.name) + '</div><div class="tile-sub">' + U.esc(c.bank || '') + '</div></div></div>' +
          (ro ? '<div></div>' : '<div class="row" style="gap:2px"><button class="icon-btn" data-edit-card="' + c.id + '" title="تعديل">' + U.icon('edit', 16) + '</button>' +
          '<button class="icon-btn" data-del-card="' + c.id + '" title="حذف">' + U.icon('trash', 16) + '</button></div>') + '</div>' +

          '<div><div class="row-between" style="align-items:flex-end"><div><div class="tile-sub">المستخدم</div>' +
          '<div class="tile-bal">' + U.money(u) + '</div></div>' +
          '<div style="text-align:left"><div class="tile-sub">المتاح</div><div style="font-weight:700;font-size:15px;color:var(--brand)">' + U.money(avail) + '</div></div></div>' +
          '<div class="progress ' + (p > 85 ? 'over' : p > 65 ? 'warn' : '') + '" style="margin-top:8px"><i style="width:' + p + '%"></i></div>' +
          '<div class="row-between small muted" style="margin-top:4px"><span>من حد ' + U.money(c.limit) + '</span><span>' + Math.round(p) + '%</span></div></div>' +

          '<div class="divider"></div>' +
          '<div class="kv"><span class="k">' + U.icon('calendar', 13) + ' كشف الحساب</span><span class="v">' + U.fmtDate(stDay) + '</span></div>' +
          '<div class="kv"><span class="k">' + U.icon('clock', 13) + ' موعد السداد</span><span class="v">' + U.fmtDate(dueDay) + ' <span class="due-chip ' + dueCls + '">' + (dDue === 0 ? 'النهاردة' : 'باقي ' + dDue + ' يوم') + '</span></span></div>' +
          '<div class="kv"><span class="k">أقل مبلغ سداد (' + (c.minPercent || 5) + '%)</span><span class="v num">' + (minPay ? U.money(minPay) : '<span class="muted">—</span>') + '</span></div>' +
          '<div class="kv"><span class="k">الأقساط الشهرية</span><span class="v num">' + U.money(instMonthly) + (insts.length ? ' <span class="small muted">(' + insts.length + ')</span>' : '') + '</span></div>' +
          (insts.length ? '<div class="mini-table">' + insts.map(function (i) {
            return '<div class="kv"><span class="k">• ' + U.esc(i.label) + '</span><span class="v">' + U.money(i.monthly) + ' × ' + i.monthsLeft + ' شهر ' + (ro ? '' : '<button class="icon-btn" style="width:22px;height:22px" data-del-inst="' + c.id + '|' + i.id + '">' + U.icon('x', 12) + '</button>') + '</span></div>';
          }).join('') + '</div>' : '') +

          (ro ? '' : '<div class="row" style="gap:8px;margin-top:2px">' +
          '<button class="btn btn-sm btn-primary grow" data-pay-card="' + c.id + '">' + U.icon('check', 15) + ' سداد</button>' +
          '<button class="btn btn-sm grow" data-add-inst="' + c.id + '">＋ قسط</button>' +
          '</div>') + '</div>';
      });

      html += '</div></div></div>';
      return html;
    },

    mount: function (root) {
      /* ترتيب الكروت بالسحب — نسخة حرفية من سحب «مصادر الدخل» اللي شغال:
         مفيش انتظار ولا ضغط مطوّل، السحب بيبدأ بعد 12px حركة، والكليك العادي بيفضل كليك */
      var cdrag = null;
      function cClearHints() { root.querySelectorAll('.drop-hint').forEach(function (x) { x.classList.remove('drop-hint'); }); }
      function cClearDragging() { root.querySelectorAll('.dragging').forEach(function (x) { x.classList.remove('dragging'); }); }
      root.addEventListener('pointerdown', function (e) {
        if (!VH.can('edit_cards')) return;
        var t = e.target.closest ? e.target.closest('[data-card-row]') : null;
        if (!t) return;
        if (e.target.closest('button,input,select,textarea,[data-del-inst]')) return;
        cdrag = { id: t.getAttribute('data-card-row'), el: t, x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId };
      });
      root.addEventListener('pointermove', function (e) {
        if (!cdrag || e.pointerId !== cdrag.pid) return;
        if (!cdrag.moved) {
          var dx = e.clientX - cdrag.x, dy = e.clientY - cdrag.y;
          if ((dx * dx + dy * dy) < 36) return;        /* أقل من 6px = كليك، مش سحب */
          cdrag.moved = true;
        }
        try { e.preventDefault(); } catch (err) {}
        cdrag.el.classList.add('dragging');
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var over = under && under.closest ? under.closest('[data-card-row]') : null;
        cClearHints();
        if (over && over.getAttribute('data-card-row') !== cdrag.id) over.classList.add('drop-hint');
      });
      function cEndDrag(e) {
        if (!cdrag) return;
        var d = cdrag; cdrag = null;
        cClearHints(); cClearDragging();
        if (!d.moved) return;                           /* كليك عادي */
        var under = document.elementFromPoint(e.clientX, e.clientY);
        var over = under && under.closest ? under.closest('[data-card-row]') : null;
        if (!over) return;
        var targetId = over.getAttribute('data-card-row');
        if (targetId === d.id) return;
        var tr = over.getBoundingClientRect();
        var sr = d.el.getBoundingClientRect();
        var sameRow = Math.abs((tr.top + tr.height / 2) - (sr.top + sr.height / 2)) < Math.min(tr.height, sr.height);
        var after = sameRow ? (e.clientX < (tr.left + tr.width / 2)) : (e.clientY > (tr.top + tr.height / 2));
        if (M.moveCardTo(d.id, targetId, after)) {
          U.toast('اتغيّر ترتيب الكروت', 'ok');
          App.render();
        }
      }
      root.addEventListener('pointerup', cEndDrag);
      window.addEventListener('pointerup', cEndDrag);
      root.addEventListener('pointercancel', function () { cdrag = null; cClearHints(); cClearDragging(); });

      U.on(root, 'click', '[data-add-card]', function () { cardModal(null); });
      U.on(root, 'click', '[data-edit-card]', function (e, el) { cardModal(M.card(el.getAttribute('data-edit-card'))); });
      U.on(root, 'click', '[data-del-card]', function (e, el) {
        var c = M.card(el.getAttribute('data-del-card'));
        if (!c) return;
        U.confirm({ title: 'حذف الكارت', danger: true, okText: 'احذف', message: 'هتحذف «' + c.name + '» وكل حركاته وسداداته.' })
          .then(function (ok) {
            if (!ok) return;
            M.removeCard(c.id);
            U.toast('تم حذف الكارت', 'ok');
            App.render();
          });
      });
      U.on(root, 'click', '[data-pay-card]', function (e, el) { payCardModal(M.card(el.getAttribute('data-pay-card'))); });
      U.on(root, 'click', '[data-add-inst]', function (e, el) { installmentModal(M.card(el.getAttribute('data-add-inst'))); });
      U.on(root, 'click', '[data-del-inst]', function (e, el) {
        var parts = el.getAttribute('data-del-inst').split('|');
        var c = M.card(parts[0]);
        if (!c) return;
        c.installments = (c.installments || []).filter(function (i) { return i.id !== parts[1]; });
        M.persist();
        App.render();
      });
    }
  };

  function cardModal(card) {
    var isNew = !card;
    var c = card || { name: '', bank: '', limit: '', statementDay: 1, dueDay: 25, minPercent: 5 };
    U.modal({
      title: isNew ? 'كريدت كارد جديد' : 'تعديل الكارت',
      body: '<form id="card-form" class="form-grid" novalidate>' +
        '<div class="field span2"><label>البنك / الجهة</label><input class="input" name="bank" value="' + U.esc(c.bank || c.name || '') + '" placeholder="مثال: فيزا الأهلي"></div>' +
        '<div class="field"><label>آخر ٤ أرقام <span class="muted" style="font-weight:400">(اختياري)</span></label><input class="input" name="last4" inputmode="numeric" maxlength="4" value="' + U.esc(c.last4 || '') + '" placeholder="1234" dir="ltr"></div>' +
        '<div class="field"><label>الحد الائتماني</label><input class="input" name="limit" type="number" step="any" value="' + U.num(c.limit) + '" placeholder="60000"></div>' +
        '<div class="field"><label>يوم كشف الحساب</label><input class="input" name="statementDay" type="number" min="1" max="28" value="' + U.num(c.statementDay) + '"><div class="hint">يوم الشهر (1–28)</div></div>' +
        '<div class="field"><label>يوم السداد</label><input class="input" name="dueDay" type="number" min="1" max="28" value="' + U.num(c.dueDay) + '"><div class="hint">يوم الشهر (1–28)</div></div>' +
        '<div class="field"><label>أقل نسبة سداد %</label><input class="input" name="minPercent" type="number" step="any" min="0" max="100" value="' + (c.minPercent || 5) + '"><div class="hint">البنوك غالباً 5%</div></div>' +
        VH.colorField('card-colors', c.color || '', 'لون الكارت', 'اللون ده بيظهر في الكارت وفي الرئيسية.') +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="card-form">حفظ</button>',
      onMount: function (m, close) {
        var getCardColor = VH.colorWire(m, 'card-colors', c.color || M.PALETTE[(M.db.cards.length + 3) % M.PALETTE.length]);
        m.querySelector('#card-form').onsubmit = function (e) {
          e.preventDefault();
          var fd = new FormData(e.target);
          var cent = (fd.get('bank') || '').trim();
          var data = {
            name: cent,
            bank: cent,
            limit: U.num(fd.get('limit')),
            statementDay: Math.min(28, Math.max(1, U.num(fd.get('statementDay')) || 1)),
            dueDay: Math.min(28, Math.max(1, U.num(fd.get('dueDay')) || 25)),
            minPercent: U.num(fd.get('minPercent')) || 5,
            color: getCardColor() || c.color || M.PALETTE[(M.db.cards.length + 3) % M.PALETTE.length]
          };
          var clast4 = String(fd.get('last4') || '').replace(/\D/g, '').slice(-4);
          if (clast4) data.last4 = clast4;
          var nf2 = e.target.querySelector('[name=bank]');
          if (!data.name) { U.toast('اكتب اسم البنك أو الجهة', 'err'); if (nf2) nf2.focus(); return; }
          if (M.dupIn(M.db.cards, data.name, isNew ? null : c.id)) { VH.nameErr(nf2, true); if (nf2) nf2.focus(); return; }
          VH.nameErr(nf2, false);
          if (isNew) M.addCard(data);
          else M.updateCard(c.id, data);
          close();
          U.toast(isNew ? 'تم إضافة الكارت' : 'تم حفظ التعديل', 'ok');
          App.render();
        };
      }
    });
  }

  function payCardModal(card) {
    if (!card) return;
    if (!VH.hasAccounts()) { U.toast('مفيش حسابات لسه — ضيف خزنة الكاش من صفحة الأرصدة الأول.', 'err'); return; }
    var used = M.cardUsed(card.id);
    var min = M.cardMinPayment(card.id);
    var defaultAcc = M.db.accounts.filter(function (a) { return a.kind === 'bank'; })[0] || M.db.accounts[0];
    U.modal({
      title: 'سداد ' + card.name,
      body: '<form id="pay-form" class="form-grid">' +
        '<div class="field span2"><div class="row-between" style="background:var(--surface-2);padding:10px 14px;border-radius:12px"><span class="small muted">المستخدم على الكارت</span><b>' + U.money(used) + '</b></div></div>' +
        '<div class="field span2"><label>من حساب</label><select class="select" name="acc">' + VH.accountOptions(defaultAcc ? defaultAcc.id : '') + '</select></div>' +
        '<div class="field"><label>المبلغ</label><input class="input" name="amount" type="number" step="any" min="0" value="' + min + '"><div class="hint">أقل سداد ' + U.money(min) + '</div></div>' +
        '<div class="field"><label>التاريخ</label><input class="input" name="date" type="date" value="' + U.todayISO() + '"></div>' +
        '<div class="field span2"><label>ملاحظة</label><input class="input" name="note" placeholder="سداد كارت"></div>' +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="pay-form">سجّل السداد</button>',
      onMount: function (m, close) {
        m.querySelector('#pay-form').onsubmit = function (e) {
          e.preventDefault();
          var fd = new FormData(e.target);
          var amt = U.num(fd.get('amount'));
          if (amt <= 0) { U.toast('اكتب المبلغ', 'err'); return; }
          M.addTxn({
            type: 'cardpay', date: fd.get('date') || U.todayISO(), amount: amt,
            accountId: fd.get('acc'), toCardId: card.id,
            note: (fd.get('note') || '').trim() || 'سداد ' + card.name
          });
          close();
          U.toast('تم تسجيل السداد — مش بيتحسب مصروف', 'ok');
          App.render();
        };
      }
    });
  }

  function installmentModal(card) {
    if (!card) return;
    U.modal({
      title: 'قسط جديد — ' + card.name,
      body: '<form id="inst-form" class="form-grid">' +
        '<div class="field span2"><label>اسم القسط</label><input class="input" name="label" placeholder="مثال: لابتوب"></div>' +
        '<div class="field"><label>القسط الشهري</label><input class="input" name="monthly" type="number" step="any" min="0" placeholder="1250"></div>' +
        '<div class="field"><label>عدد الشهور المتبقية</label><input class="input" name="monthsLeft" type="number" min="0" value="12"></div>' +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="inst-form">إضافة</button>',
      onMount: function (m, close) {
        m.querySelector('#inst-form').onsubmit = function (e) {
          e.preventDefault();
          var fd = new FormData(e.target);
          var label = (fd.get('label') || '').trim();
          if (!label) { U.toast('اكتب اسم القسط', 'err'); return; }
          card.installments = card.installments || [];
          card.installments.push({ id: U.uid('inst'), label: label, monthly: U.num(fd.get('monthly')), monthsLeft: U.num(fd.get('monthsLeft')) });
          M.persist();
          close();
          U.toast('تم إضافة القسط', 'ok');
          App.render();
        };
      }
    });
  }

})();

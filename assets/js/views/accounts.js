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
        html += '<div class="tile ' + (a.kind === 'cash' ? 'cash' : '') + '" data-acc-row="' + a.id + '"' + (ro ? '' : ' data-drag-item="' + a.id + '" data-drag-list="acc" draggable="true"') + '>' +
          '<div class="tile-top"><div class="row" style="gap:11px;align-items:center">' +
          (function () {
            /* لوجو البنك/المحفظة لو الاسم مطابق — والخزنة الكاش بتفضل بلونها */
            var lf = (a.kind !== 'cash' && window.Logos) ? Logos.file(a.bank && a.bank !== '—' ? a.bank : '', a.name) : null;
            if (lf) return Logos.html(lf);
            var bc = a.color || M.brandColor(a.bank || a.name) || '';
            var solid = !a.color && M.brandSolid(a.bank || a.name);
            var icoStyle = !bc ? '' : (solid ? 'background:' + bc + ';color:#fff' : 'background:' + bc + '1a;color:' + bc);
            return '<span class="kind-ico ' + a.kind + '" style="' + icoStyle + '">' + U.icon(KIND_ICON[a.kind] || 'bank', 18) + '</span>';
          })() +
          '<div><div class="tile-name">' + U.esc(a.name) + '</div><div class="tile-sub">' + KIND_LABEL[a.kind] + (a.last4 ? ' · ••' + U.esc(a.last4) : '') + '</div></div></div>' +
          (ro ? '<div></div>' : '<div class="row" style="gap:2px"><button class="icon-btn" data-edit-acc="' + a.id + '" title="تعديل">' + U.icon('edit', 16) + '</button>' +
          '<button class="icon-btn" data-del-acc="' + a.id + '" title="حذف">' + U.icon('trash', 16) + '</button></div>') + '</div>' +
          '<div><div class="tile-bal" style="' + (bal < 0 ? 'color:var(--expense)' : '') + '">' + U.money(bal) + '</div>' +
          '<div class="tile-sub">رصيد افتتاحي ' + U.money(a.opening) + ' · ' + txns + ' حركة</div></div>' +
          (a.kind === 'cash' && !U.num(a.opening) && !txns && !ro
            ? '<button class="btn btn-sm btn-ghost" data-opening="' + a.id + '" style="align-self:flex-start">' + U.icon('edit', 14) + ' حدد الرصيد الافتتاحي</button>'
            : '') +
          (a.kind === 'cash' && !ro
            ? '<button class="btn btn-sm btn-ghost" data-cash-count="' + a.id + '" style="align-self:flex-start">' + U.icon('cash', 14) + ' جرد الكاش</button>'
            : '') +
          (a.note ? '<div class="tile-sub" style="border-top:1px dashed var(--line-2);padding-top:8px">' + U.esc(a.note) + '</div>' : '') +
          '</div>';
      });
      html += '</div></div></div>';

      return html;
    },

    mount: function (root) {
      /* ترتيب الحسابات بالسحب — الموديول الموحّد */
      if (window.Drag) {
        Drag.attach(root, {
          can: function () { return VH.can('edit_accounts'); },
          commit: function (ids) { return M.setAccountOrder(ids); },
          render: function () { App.render(); },
          toastText: 'اتغيّر ترتيب الحسابات'
        });
      }

      U.on(root, 'click', '[data-add-acc]', function () { accountModal(null); });
      U.on(root, 'click', '[data-cash-count]', function (e, el) {
        var ca = M.account(el.getAttribute('data-cash-count'));
        if (ca) cashCountModal(ca);
      });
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
        '<div class="field" data-last4-field' + (a.kind === 'cash' ? ' hidden' : '') + '><label>آخر ٤ أرقام <span class="muted" style="font-weight:400">(اختياري)</span></label><input class="input" name="last4" inputmode="numeric" maxlength="4" value="' + U.esc(a.last4 || '') + '" placeholder="1234" dir="ltr"><div class="hint">لو عندك أكتر من حساب في نفس الجهة.</div></div>' +
        '<div class="field"><label>الرصيد الافتتاحي</label><input class="input" name="opening" type="number" step="any" value="' + U.num(a.opening) + '"><div class="hint">الفلوس اللي كانت في الحساب قبل أي حركة — مش الكاش اللي معاك دلوقتي. لو بتعدّ الكاش استخدم «جرد الكاش».</div></div>' +
        '<div class="field"><label>ملاحظة</label><input class="input" name="note" value="' + U.esc(a.note || '') + '" placeholder="اختياري"></div>' +
        /* عدّاد الفئات للخزنة الكاش بس — البنوك والكروت ملهاش عدّاد ورق */
        '<div class="span2" data-denom-wrap' + (a.kind === 'cash' ? '' : ' hidden') + '>' + Denom.toggleHtml() + Denom.html(a.denoms) + '</div>' +
        VH.colorField('acc-colors', a.color || '', 'لون الحساب', 'اللون ده بيظهر في الحساب وفي الرئيسية.') +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="acc-form">حفظ</button>',
      onMount: function (m, close) {
        var getAccColor = VH.colorWire(m, 'acc-colors', a.color || M.PALETTE[M.db.accounts.length % M.PALETTE.length]);
        /* عدّاد الفئات جنب الرصيد الافتتاحي */
        if (window.Denom) Denom.wire(m, {
          input: '[name=opening]',
          onChange: function (c) { if (acc) M.setAccountDenoms(acc.id, c); },
          beforeFill: function (total) {
            var field = m.querySelector('[name=opening]');
            var cur = U.amount(field.value);
            if (!cur) return true;
            var moved = acc ? Math.round((M.accountBalance(acc.id) - U.num(acc.opening)) * 100) / 100 : 0;
            U.confirm({
              title: 'تحط الإجمالي في الرصيد الافتتاحي؟',
              okText: 'احطّه في الافتتاحي',
              cancelText: 'سيبه',
              message: 'الرصيد الافتتاحي دلوقتي ' + U.money(cur) + ' وهيتغيّر لـ ' + U.money(total) + '. ' +
                'ده الرصيد اللي قبل أي حركة — مش الكاش اللي معاك دلوقتي.' +
                (moved ? ' وعلى الحساب ده حركات بقيمة ' + U.money(moved) + ' هتتحسب فوق الرقم الجديد. لو بتعدّ الكاش اللي في إيدك، اقفل هنا واستخدم «جرد الكاش».' : '')
            }).then(function (ok) {
              if (!ok) return;
              field.value = String(total);
              field.dispatchEvent(new Event('input', { bubbles: true }));
              field.dispatchEvent(new Event('change', { bubbles: true }));
              var panel = m.querySelector('.denom'), tog = m.querySelector('[data-denom-toggle]');
              if (panel) panel.hidden = true;
              if (tog) { tog.classList.remove('on'); tog.setAttribute('aria-expanded', 'false'); }
              U.toast('الإجمالي ' + U.money(total) + ' اتحط في الرصيد الافتتاحي', 'ok');
            });
            return false;
          }
        });
        /* آخر ٤ أرقام للكروت والحسابات بس — الخزنة الكاش ملهاش آخر ٤ أرقام */
        var kindSel = m.querySelector('[name=kind]');
        var last4Field = m.querySelector('[data-last4-field]');
        var denomWrap = m.querySelector('[data-denom-wrap]');
        function syncKind() {
          if (!kindSel) return;
          var cash = kindSel.value === 'cash';
          if (last4Field) {
            last4Field.hidden = cash;
            if (cash) {
              var l4 = last4Field.querySelector('[name=last4]');
              if (l4) l4.value = '';
            }
          }
          /* العدّاد بيظهر في الخزنة الكاش بس */
          if (denomWrap) {
            denomWrap.hidden = !cash;
            if (!cash) {
              var p = denomWrap.querySelector('.denom');
              var t = denomWrap.querySelector('[data-denom-toggle]');
              if (p) p.hidden = true;
              if (t) { t.classList.remove('on'); t.setAttribute('aria-expanded', 'false'); }
            }
          }
        }
        if (kindSel) kindSel.addEventListener('change', syncKind);
        syncKind();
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
            opening: U.amount(fd.get('opening')),
            note: (fd.get('note') || '').trim(),
            color: getAccColor() || a.color || M.PALETTE[M.db.accounts.length % M.PALETTE.length]
          };
          var last4 = String(fd.get('last4') || '').replace(/\D/g, '').slice(-4);
          if (last4 && kind !== 'cash') data.last4 = last4;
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

  /* ---------- جرد الكاش: بنعدّ الفلوس، والبرنامج بيسجّل تسوية بالفرق ---------- */
  function cashCountModal(a) {
    var opening = U.num(a.opening);
    var bal = Math.round(M.accountBalance(a.id) * 100) / 100;
    var moved = Math.round((bal - opening) * 100) / 100;
    U.modal({
      title: 'جرد الكاش — ' + a.name,
      body: '<form id="count-form" class="form-grid" novalidate>' +
        '<div class="span2 count-sum">' +
        '<div class="kv"><span class="k">الرصيد الافتتاحي</span><span class="v num">' + U.money(opening) + '</span></div>' +
        '<div class="kv"><span class="k">الحركات</span><span class="v num">' + U.money(moved, { sign: moved > 0 ? '+' : moved < 0 ? '−' : '' }) + '</span></div>' +
        '<div class="kv"><span class="k">الرصيد في البرنامج دلوقتي</span><span class="v num"><b>' + U.money(bal) + '</b></span></div>' +
        '</div>' +
        '<div class="field span2"><label for="cnt-amount">الكاش اللي معاك دلوقتي</label>' +
        '<input id="cnt-amount" class="input input-lg" type="number" inputmode="decimal" step="any" placeholder="0">' +
        '<div class="hint">عدّ الفلوس اللي في إيدك وحطها هنا — البرنامج بيسجّل «تسوية جرد» بالفرق لوحده، والرصيد الافتتاحي والحركات القديمة مش بيتغيّروا.</div></div>' +
        (window.Denom ? '<div class="span2">' + Denom.toggleHtml() + Denom.html(a.denoms) + '</div>' : '') +
        '<div class="span2 denom-vs" id="cnt-vs"></div>' +
        '<div class="span2" id="cnt-diff"></div>' +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="count-form">احفظ الجرد</button>',
      onMount: function (m, close) {
        var input = m.querySelector('#cnt-amount');
        var vs = m.querySelector('#cnt-vs');
        function paintVs(total) {
          if (!vs) return;
          vs.innerHTML = 'الإجمالي <b>' + U.money(total) + '</b> · الرصيد الحالي <b>' + U.money(bal) + '</b>';
        }
        paintVs(0);
        if (window.Denom) Denom.wire(m, {
          input: '#cnt-amount',
          onChange: function (c) { M.setAccountDenoms(a.id, c); },
          onTotals: paintVs
        });
        function paint() {
          var box = m.querySelector('#cnt-diff');
          if (!input.value) { box.innerHTML = ''; return; }
          var v = U.amount(input.value);
          var diff = Math.round((v - bal) * 100) / 100;
          box.innerHTML = '<div class="total-box"><span class="lbl">' +
            (diff === 0 ? 'مطابق للرصيد' : diff > 0 ? 'زيادة في الكاش' : 'عجز في الكاش') + '</span>' +
            '<span class="val">' + (diff === 0 ? '—' : U.money(Math.abs(diff))) + '</span></div>';
        }
        input.addEventListener('input', paint);
        setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 80);
        m.querySelector('#count-form').onsubmit = function (e) {
          e.preventDefault();
          if (!input.value) { U.toast('اكتب الكاش اللي معاك الأول', 'err'); input.focus(); return; }
          var res = M.setCashCount(a.id, U.amount(input.value));
          close();
          if (res && res.diff) U.toast('اتسجلت تسوية جرد ' + U.money(Math.abs(res.diff)) + ' — الرصيد بقى ' + U.money(res.balance), 'ok');
          else U.toast('الرصيد مطابق للكاش — مفيش تسوية', 'ok');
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

        html += '<div class="tile" data-card-row="' + c.id + '"' + (ro ? '' : ' data-drag-item="' + c.id + '" data-drag-list="card" draggable="true"') + '>' +
          '<div class="tile-top"><div class="row" style="gap:11px;align-items:center">' +
          (function () {
            var lf = window.Logos ? Logos.file(c.bank || '', c.name) : null;
            if (lf) return Logos.html(lf);
            var bc = c.color || M.brandColor(c.bank || c.name) || '#5b45a8';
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
      /* ترتيب الكروت بالسحب — الموديول الموحّد */
      if (window.Drag) {
        Drag.attach(root, {
          can: function () { return VH.can('edit_cards'); },
          commit: function (ids) { return M.setCardOrder(ids); },
          render: function () { App.render(); },
          toastText: 'اتغيّر ترتيب الكروت'
        });
      }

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

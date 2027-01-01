/* صفحات: الحسابات والكروت — التحويلات بتتعمل من «إضافة حركة» وبتتعرض في «الحركات» */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  var KIND_LABEL = { bank: 'حسابات بنكية', cash: 'الخزنة', wallet: 'محافظ إلكترونية' };
  var KIND_ICON = { bank: 'bank', cash: 'cash', wallet: 'phone' };

  /* بلوك الفرق على كارت خزنة الكاش — عرض بس: مش بيغيّر رصيد ولا بيعمل حركة.
     بيظهر لما يكون في عدّاد محفوظ على الخزنة. */
  function cashDiffHtml(a, bal) {
    var counted = 0, d = a.denoms || {};
    Object.keys(d).forEach(function (k) { counted += U.num(k) * U.num(d[k]); });
    if (!(counted > 0)) return '';
    var diff = Math.round((counted - bal) * 100) / 100;
    var cls = diff < 0 ? ' neg' : (diff > 0 ? ' pos' : ' ok');
    var lbl = diff < 0 ? 'الفرق ناقص' : (diff > 0 ? 'الفرق زايد' : 'الفرق');
    var strip = diff < 0
      ? '<div class="cash-diff-strip neg"><span>مش مسجّل</span><span>' + U.money(Math.abs(diff)) + '</span></div>'
      : diff > 0
        ? '<div class="cash-diff-strip pos"><span>زيادة مش مسجّلة</span><span>' + U.money(diff) + '</span></div>'
        : '<div class="cash-diff-strip ok"><span>مطابق — مفيش فرق</span><span>' + U.money(0) + '</span></div>';
    return '<div class="cash-diff" data-cash-diff>' +
        '<div class="cd-cell"><div class="cd-l">عدّيت</div><div class="cd-v">' + U.money(counted, { bare: true }) + '</div></div>' +
        '<div class="cd-cell"><div class="cd-l">الخزنة</div><div class="cd-v">' + U.money(bal, { bare: true }) + '</div></div>' +
        '<div class="cd-cell cd-diff' + cls + '"><div class="cd-l">' + lbl + '</div><div class="cd-v">' + U.money(Math.abs(diff), { bare: true }) + '</div></div>' +
      '</div>' + strip;
  }

  /* ==================== مطابقة الرصيد — الحسابات والكروت ====================
     نفس فكرة عدّاد الفئات في الخزنة بالظبط: بتكتب الرقم الفعلي، البرنامج بيحفظه
     على الحساب/الكارت وبيعرضه جنب المسجّل ويحسب الفرق. مفيش حركة، ومفيش أي
     تغيير في الرصيد — الفرق هو اللي بتتصرف فيه براحتك. */

  /* بلوك الفرق على الكارت — عرض بس، زي بلوك الخزنة اللي بعدّاد الفئات */
  function reconDiffHtml(ent, bal, isCard) {
    var act = ent && ent.recon ? U.num(ent.recon.actual) : 0;
    if (!(act > 0)) return '';
    var diff = Math.round((act - bal) * 100) / 100;
    var cls = diff < 0 ? ' neg' : (diff > 0 ? ' pos' : ' ok');
    var lbl = diff < 0 ? 'الفرق ناقص' : (diff > 0 ? 'الفرق زايد' : 'الفرق');
    var strip = diff < 0
      ? '<div class="cash-diff-strip neg"><span>' + (isCard ? 'المتاح في البنك أقل من اللي البرنامج حاسبه' : 'مش مسجّل في البرنامج') + '</span><span>' + U.money(Math.abs(diff)) + '</span></div>'
      : diff > 0
        ? '<div class="cash-diff-strip pos"><span>' + (isCard ? 'المتاح في البنك أكتر من اللي البرنامج حاسبه' : 'زيادة مش مسجّلة') + '</span><span>' + U.money(diff) + '</span></div>'
        : '<div class="cash-diff-strip ok"><span>مطابق — مفيش فرق</span><span>' + U.money(0) + '</span></div>';
    return '<div class="cash-diff" data-recon-diff>' +
      '<div class="cd-cell"><div class="cd-l">الفعلي</div><div class="cd-v">' + U.money(act, { bare: true }) + '</div></div>' +
      '<div class="cd-cell"><div class="cd-l">' + (isCard ? 'المتاح' : 'المسجّل') + '</div><div class="cd-v">' + U.money(bal, { bare: true }) + '</div></div>' +
      '<div class="cd-cell cd-diff' + cls + '"><div class="cd-l">' + lbl + '</div><div class="cd-v">' + U.money(Math.abs(diff), { bare: true }) + '</div></div>' +
      '</div>' + strip;
  }

  /* الخلايا التلاتة جوه الشيت: المسجّل / الفعلي / الفرق */
  function reconCells(o) {
    var diff = o.diff;
    var cls = diff < 0 ? ' neg' : (diff > 0 ? ' pos' : '');
    var dTxt = !diff ? '0'
      : (o.card ? (diff > 0 ? 'زيادة ' : 'نقص ') : (diff < 0 ? 'عجز ' : 'زيادة ')) + U.money(Math.abs(diff), { bare: true });
    var strip;
    if (!diff) strip = '<div class="dd-strip ok"><span>مطابق — مفيش فرق</span><span>0 ج.م</span></div>';
    else {
      var pos = diff > 0, txt;
      if (o.card) txt = pos ? 'المتاح في البنك أكتر من اللي البرنامج حاسبه' : 'المتاح في البنك أقل من اللي البرنامج حاسبه';
      else txt = pos ? 'زيادة في البنك مش مسجّلة' : 'ناقص عن اللي في البنك';
      strip = '<div class="dd-strip' + (pos ? ' pos' : '') + '"><span>' + txt + '</span><span>' + U.money(Math.abs(diff), { bare: true }) + ' ج.م</span></div>';
    }
    return '<div class="denom-diff">' +
      '<div class="dd-cell"><div class="dd-l">' + (o.card ? 'المتاح' : 'المسجّل') + '</div><div class="dd-v">' + U.money(o.before, { bare: true }) + '</div></div>' +
      '<div class="dd-cell"><div class="dd-l">الفعلي</div><div class="dd-v">' + U.money(o.actual, { bare: true }) + '</div></div>' +
      '<div class="dd-cell dd-diff' + cls + '"><div class="dd-l">الفرق</div><div class="dd-v">' + dTxt + '</div></div>' +
      '</div>' + strip;
  }

  /* الشيت: sel = { account: acc } للحسابات، أو { card: c } للكروت.
     بيحفظ الرقم الفعلي وبس — مفيش زرار تسوية ومفيش حركة. */
  function reconModal(sel) {
    sel = sel || {};
    var acc = sel.account || null, card = sel.card || null;
    if (!acc && !card) return;
    var isCard = !!card;
    var ent = isCard ? card : acc;
    var id = ent.id;
    /* على الكارت الرقم اللي بيتكتب هو «الرصيد الحالي» = المتاح، فالمقارنة بتبقى مع المتاح */
    var before = Math.round((isCard ? M.cardAvailable(id) : M.accountBalance(id)) * 100) / 100;
    var saved = ent.recon ? U.num(ent.recon.actual) : null;
    U.modal({
      title: 'مطابقة الرصيد — ' + ent.name,
      body: '<form id="recon-form" class="form-grid" novalidate>' +
        '<div class="field span2"><label for="recon-actual">' + (isCard ? 'الرصيد الحالي على الكارت (زي ما البنك بيقوله)' : 'الرصيد الفعلي في البنك') + '</label>' +
        '<input id="recon-actual" class="input input-lg" type="number" inputmode="decimal" step="any" min="0" placeholder="0"' +
        (saved != null ? ' value="' + saved + '"' : '') + '>' +
        '<div class="hint">' + (isCard
          ? 'الرقم بيتحفظ مع الكارت على طول وبيتقارن بالمتاح اللي البرنامج حاسبه، ومش بيغيّر المستخدم ولا الحد — الفرق هو اللي بتسجّله حركة عادية.'
          : 'الرقم بيتحفظ مع الحساب على طول، ومش بيغيّر الرصيد — الفرق هو اللي بتسجّله حركة عادية.') + '</div></div>' +
        '<div class="span2" data-recon-out></div>' +
        (saved != null ? '<div class="span2"><button type="button" class="btn btn-sm btn-ghost" data-recon-clear>مسح المطابقة</button></div>' : '') +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button>' +
        '<button class="btn btn-primary" type="submit" form="recon-form" data-recon-save>حفظ المطابقة</button>',
      onMount: function (m, close) {
        var input = m.querySelector('#recon-actual');
        var out = m.querySelector('[data-recon-out]');
        var state = { diff: 0, actual: 0 };

        function paint() {
          var raw = String(input.value == null ? '' : input.value);
          if (raw === '') { out.innerHTML = ''; state.diff = 0; state.actual = 0; return; }
          var v = U.amount(raw);
          if (v < 0) v = 0;
          var diff = Math.round((v - before) * 100) / 100;
          state.diff = diff;
          state.actual = v;
          out.innerHTML = reconCells({ before: before, actual: v, diff: diff, card: isCard });
        }
        input.addEventListener('input', paint);
        if (saved != null) paint();
        setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 80);

        var clearBtn = m.querySelector('[data-recon-clear]');
        if (clearBtn) clearBtn.onclick = function () {
          M.clearBalanceMatch(isCard ? 'card' : 'acc', id);
          close();
          U.toast('اتمسحت المطابقة', 'ok');
          App.render();
        };

        m.querySelector('#recon-form').onsubmit = function (e) {
          e.preventDefault();
          if (String(input.value == null ? '' : input.value) === '') {
            U.toast('اكتب ' + (isCard ? 'الرصيد الحالي' : 'الرصيد الفعلي') + ' الأول', 'err');
            input.focus();
            return;
          }
          var ok = M.setBalanceMatch(isCard ? 'card' : 'acc', id, state.actual);
          if (!ok) { U.toast('مش مسموح لك تحفظ هنا.', 'err'); return; }
          close();
          U.toast(!state.diff ? 'الرصيد مطابق — مفيش فرق'
            : 'اتحفظت المطابقة — الفرق ' + U.money(Math.abs(state.diff)) + ' ' + (state.diff < 0 ? 'ناقص' : 'زايد'), 'ok');
          App.render();
        };
      },
      onClose: function () { App.render(); }
    });
  }

  /* ============================ ظبط كشف البنك ============================
     البنك ساعات بيحط حركة يوم 28 في كشف الشهر وساعات لأ. فاللي بيعمل الحساب هو الرقم:
     بيكتب إجمالي الكشف اللي البنك بعته، والبرنامج يلاقي حركات الكارت اللي مجموعها
     بيساوي الفرق ويعرضها عليه قبل ما يحوّلها للكشف الجاي. */
  function stmtReconModal(card, closeCard) {
    if (!card) return;
    function word(n) { return n === 1 ? 'حركة واحدة' : n === 2 ? 'حركتين' : n <= 10 ? n + ' حركات' : n + ' حركة'; }
    var base = M.stmtReconPlan(card.id, 0);
    if (!base || !base.ok) { U.toast('مفيش كشف على الكارت ده لسه', 'err'); return; }
    var canEdit = M.can('edit_txn');
    U.modal({
      title: 'ظبط كشف البنك — ' + card.name,
      body: '<form id="sr-form" class="form-grid" novalidate>' +
        '<div class="field span2"><label for="sr-total">إجمالي كشف البنك — كشف ' + U.fmtDate(base.close) + ' (مستحق ' + U.fmtDate(base.due) + ')</label>' +
        '<input id="sr-total" class="input input-lg" type="number" inputmode="decimal" step="any" min="0" placeholder="0">' +
        '<div class="hint">البرنامج حاسب <b>' + U.money(base.appTotal) + '</b> على الكشف ده. اكتب الرقم اللي البنك بعته، والبرنامج يلاقي الحركات اللي ناقصة ويعرضها عليك قبل ما تحوّلها.</div></div>' +
        '<div class="span2" data-sr-out></div>' +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button>' +
        '<button class="btn btn-primary" type="button" data-sr-apply disabled>حوّل المختار للكشف الجاي</button>',
      onMount: function (m, close) {
        var input = m.querySelector('#sr-total');
        var out = m.querySelector('[data-sr-out]');
        var apply = m.querySelector('[data-sr-apply]');
        var sel = {};
        var plan = null;

        function picked() {
          return Object.keys(sel).filter(function (k) { return sel[k]; });
        }
        function selSum() {
          var s = 0;
          picked().forEach(function (id) { var t = M.txn(id); if (t) s += U.num(t.amount); });
          return Math.round(s * 100) / 100;
        }
        function row(t) {
          return '<label class="sr-row">' +
            '<input type="checkbox" data-sr-id="' + U.esc(t.id) + '"' + (sel[t.id] ? ' checked' : '') + '>' +
            '<span class="sr-d">' + U.fmtDate(t.date) + '</span>' +
            '<span class="sr-n">' + U.esc(t.note || 'حركة') + '</span>' +
            '<b class="sr-a">' + U.money(t.amount) + '</b></label>';
        }
        function paint() {
          var raw = String(input.value == null ? '' : input.value);
          if (raw === '') { out.innerHTML = ''; apply.disabled = true; sel = {}; plan = null; return; }
          plan = M.stmtReconPlan(card.id, U.amount(raw));
          if (!plan || !plan.ok) { out.innerHTML = '<div class="inline-note">مفيش كشف على الكارت ده لسه.</div>'; apply.disabled = true; return; }
          if (plan.direction === 'none') {
            out.innerHTML = '<div class="inline-note">الرقم مطابق للبرنامج — مفيش حاجة تتحوّل.</div>';
            apply.disabled = true; sel = {}; return;
          }
          /* التحديد الافتراضي: المطابقة اللي البرنامج لاقاها */
          sel = {};
          (plan.exact ? plan.ids : (plan.closest ? plan.closest.ids : [])).forEach(function (id) { sel[id] = 1; });
          var back = plan.direction === 'in';
          var head = '<div class="sr-head">' +
            '<div class="row-between"><span class="small muted">البرنامج</span><b>' + U.money(plan.appTotal) + '</b></div>' +
            '<div class="row-between"><span class="small muted">البنك</span><b>' + U.money(plan.bankTotal) + '</b></div>' +
            '<div class="row-between"><span class="small muted">' + (back ? 'البنك بيقول أكتر بـ' : 'الفرق') + '</span><b>' + U.money(plan.need) + '</b></div>' +
            '</div>';
          var note;
          if (plan.exact) {
            note = '<div class="small" style="color:var(--brand-dark);font-weight:700;margin:8px 0 4px">' +
              'لقيت ' + word(picked().length) + ' مجموعها ' + U.money(plan.matched) +
              ' — ' + (back ? 'ترجع لكشف ' + U.fmtDate(plan.close) : 'تنزل كشف ' + U.fmtDate(plan.nextClose) + ' (سداد ' + U.fmtDate(plan.nextDue) + ')') + '</div>';
          } else {
            note = '<div class="small" style="color:var(--danger);font-weight:700;margin:8px 0 4px">' +
              'مفيش مجموعة حركات مجموعها بالمليم = ' + U.money(plan.need) +
              (plan.closest ? ' — دي أقرب مطابقة (' + U.money(plan.closest.total) + ')' : '') +
              '. علّم اللي البنك مش نزّله بنفسك.</div>';
          }
          var all = plan.candidates || [];
          out.innerHTML = head + note +
            (all.length ? '<div class="sr-list">' + all.map(row).join('') + '</div>' : '<div class="inline-note">مفيش حركات على الكشف ده.</div>') +
            '<div class="sr-live" data-sr-live></div>';
          live();
          wire();
        }
        function live() {
          var box = out.querySelector('[data-sr-live]');
          if (!box || !plan) return;
          var s = selSum();
          var left = Math.round((plan.appTotal - s) * 100) / 100;
          var okNow = Math.abs(left - plan.bankTotal) < 0.005;
          box.innerHTML = '<div class="row-between"><span class="small muted">المختار</span><b>' + U.money(s) + '</b></div>' +
            '<div class="row-between"><span class="small muted">' + (plan.direction === 'in' ? 'كشف ' + U.fmtDate(plan.close) : 'الباقي على كشف ' + U.fmtDate(plan.close)) + '</span>' +
            '<b style="color:' + (okNow ? 'var(--brand-dark)' : 'var(--danger)') + '">' + U.money(plan.direction === 'in' ? plan.appTotal + s : left) + '</b></div>' +
            (okNow ? '<div class="small" style="color:var(--brand-dark);font-weight:700">مطابق لرقم البنك ✓</div>' : '');
          var n = picked().length;
          apply.disabled = !n;
          apply.textContent = plan.direction === 'in'
            ? (n ? 'رجّع ' + word(n) + ' لكشف ' + U.fmtDate(plan.close) : 'رجّع المختار لكشف الشهر')
            : (n ? 'حوّل ' + word(n) + ' للكشف الجاي' : 'حوّل المختار للكشف الجاي');
        }
        function wire() {
          out.querySelectorAll('[data-sr-id]').forEach(function (cb) {
            cb.onchange = function () {
              sel[cb.getAttribute('data-sr-id')] = cb.checked ? 1 : 0;
              live();
            };
          });
        }
        input.addEventListener('input', U.debounce(paint, 220));
        setTimeout(function () { try { input.focus(); } catch (e) {} }, 80);

        apply.onclick = function () {
          if (!plan) return;
          var ids = picked();
          if (!ids.length) return;
          if (!canEdit) { U.toast('مش مسموح لك تعدّل حركة.', 'err'); return; }
          var n = M.applyStmtRecon(ids, plan.direction !== 'in');
          if (!n) { U.toast('مفيش حاجة اتغيّرت', 'err'); return; }
          close();
          if (closeCard) closeCard();
          U.toast(plan.direction === 'in'
            ? 'رجّعت ' + word(n) + ' لكشف ' + U.fmtDate(plan.close)
            : 'حوّلت ' + word(n) + ' لكشف ' + U.fmtDate(plan.nextClose) + ' — مستحق ' + U.fmtDate(plan.nextDue), 'ok');
          App.render();
        };
      }
    });
  }

  /* ============================ الحسابات ============================ */
  Views.accounts = {
    title: 'الأرصدة',
    icon: 'wallet',
    sub: function () { return 'خزنة الكاش والحسابات البنكية والمحافظ'; },

    render: function () {
      var t = M.totals();
      var cash = M.cashAccount();
      var ro = !VH.can('edit_accounts');
      var cashBal = cash ? M.accountBalance(cash.id) : 0;
      /* إجمالي الكاش = الخزنة + الحسابات البنكية + المحافظ (التلاتة اللي تحت بيشرحوه) */
      var cashAll = Math.round((cashBal + U.num(t.banks) + U.num(t.wallets)) * 100) / 100;
      var html = '<div class="grid kpis" style="margin-bottom:16px">' +
        VH.kpi({ label: 'الخزنة (كاش)', value: cash ? M.accountBalance(cash.id) : 0, icon: 'cash', cls: 'dark', hint: '<span>بيتخصم منها كل مصروف كاش</span>' }) +
        VH.kpi({ label: 'حسابات بنكية', value: t.banks, icon: 'bank', hint: '<span>' + M.db.accounts.filter(function (a) { return a.kind === 'bank'; }).length + ' حساب</span>' }) +
        VH.kpi({ label: 'محافظ إلكترونية', value: t.wallets, icon: 'phone', hint: '<span>' + M.db.accounts.filter(function (a) { return a.kind === 'wallet'; }).length + ' محفظة</span>' }) +
        VH.kpi({ label: 'إجمالي الكاش', value: cashAll, icon: 'wallet', cls: 'dark', hint: '<span>الخزنة + البنك + المحافظ</span>' }) +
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
          /* زرار عدّاد الفئات — نفس شكل ومكان زرار «جرد الكاش» القديم (1.26.35) */
          (a.kind === 'cash' && !ro
            ? '<button class="btn btn-sm btn-ghost" data-counter-open="' + a.id + '" style="align-self:flex-start">' + U.icon('cash', 14) + ' عدّاد الفئات</button>'
            : '') +
          /* مطابقة الرصيد — على كل حساب بنكي أو محفظة (الخزنة ليها عدّاد الفئات) */
          (a.kind !== 'cash' && !ro
            ? '<button class="btn btn-sm btn-ghost" data-recon-acc="' + a.id + '" style="align-self:flex-start">' + U.icon(KIND_ICON[a.kind] || 'bank', 14) + ' مطابقة الرصيد</button>'
            : '') +
          (a.kind !== 'cash' ? reconDiffHtml(a, bal, false) : '') +
          /* بلوك الفرق تحت الزرار — عرض بس */
          (a.kind === 'cash' ? cashDiffHtml(a, bal) : '') +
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
      /* البلوك على كارت الخزنة بيفتح عدّاد الفئات مباشرة */
      U.on(root, 'click', '[data-counter-open]', function (e, el) {
        e.preventDefault();
        e.stopPropagation();
        counterModal(M.account(el.getAttribute('data-counter-open')));
      });
      U.on(root, 'keydown', '[data-counter-open]', function (e, el) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); el.click(); }
      });
      U.on(root, 'click', '[data-edit-acc]', function (e, el) { accountModal(M.account(el.getAttribute('data-edit-acc'))); });
      /* مطابقة الرصيد على كارت الحساب */
      U.on(root, 'click', '[data-recon-acc]', function (e, el) {
        e.preventDefault();
        e.stopPropagation();
        reconModal({ account: M.account(el.getAttribute('data-recon-acc')) });
      });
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

  /* بلوك الفرق جوه عدّاد الفئات — بيترسم بس والعدّاد مفتوح، ومش بيغيّر أي رصيد */
  function diffPainter(m, bal) {
    var sumBox = m.querySelector('[data-denom-sum]');
    var panel = m.querySelector('.denom');
    var last = 0;
    function paint(total) {
      if (!sumBox) return;
      last = total;
      if (panel && panel.hidden) { sumBox.innerHTML = ''; sumBox.hidden = true; return; }
      sumBox.hidden = false;
      sumBox.classList.add('denom-sum-v2');
      var b = (typeof bal === 'function') ? bal() : bal;
      var diff = Math.round((total - b) * 100) / 100;
      var dTxt = !diff ? '0' : (diff < 0 ? 'ناقص ' + U.money(Math.abs(diff), { bare: true }) : 'زايد ' + U.money(Math.abs(diff), { bare: true }));
      var cls = diff < 0 ? ' neg' : (diff > 0 ? ' pos' : '');
      var strip = !diff
        ? '<div class="dd-strip ok"><span>مطابق — مفيش فرق</span><span>0 ج.م</span></div>'
        : '<div class="dd-strip' + (diff > 0 ? ' pos' : '') + '"><span>' +
          (diff < 0 ? 'مش مسجّل في المصاريف' : 'زيادة في العدّ — مش مسجّلة في المصاريف') +
          '</span><span>' + U.money(Math.abs(diff), { bare: true }) + ' ج.م</span></div>';
      sumBox.innerHTML =
        '<div class="denom-diff">' +
          '<div class="dd-cell"><div class="dd-l">اللي عدّيته</div><div class="dd-v">' + U.money(total, { bare: true }) + '</div></div>' +
          '<div class="dd-cell"><div class="dd-l">رصيد الخزنة</div><div class="dd-v">' + U.money(b, { bare: true }) + '</div></div>' +
          '<div class="dd-cell dd-diff' + cls + '"><div class="dd-l">الفرق</div><div class="dd-v">' + dTxt + '</div></div>' +
        '</div>' + strip;
    }
    var t = m.querySelector('[data-denom-toggle]');
    if (t) t.addEventListener('click', function () { setTimeout(function () { paint(last); }, 40); });
    return paint;
  }

  /* شيت عدّاد الفئات من كارت الخزنة مباشرة — نفس العدّاد بالظبط، مدخل تاني */
  function counterModal(acc) {
    if (!acc || !window.Denom) return;
    U.modal({
      title: 'عداد الفئات',
      body: '<form class="form-grid" novalidate>' +
        '<input type="hidden" name="opening" value="' + U.num(acc.opening) + '">' +
        '<div class="span2" data-denom-wrap>' + Denom.toggleHtml() +
          Denom.html(acc.denoms, { hideApply: true, note: 'العدّاد بيتحفظ مع الخزنة على طول. مجموع الفئات هو اللي بيتقارن برصيد الخزنة — والفرق انت اللي بتسجله مصروف عادي.' }) +
          '<div class="denom-sum" data-denom-sum></div></div>' +
        '</form>',
      footer: '<button class="btn btn-primary" data-close>تم</button>',
      onMount: function (m) {
        var paint = diffPainter(m, function () { return M.accountBalance(acc.id); });
        Denom.wire(m, {
          input: '[name=opening]',
          onChange: function (c) { M.setAccountDenoms(acc.id, c); },
          onTotals: paint
        });
        /* اللوحة مفتوحة على طول — هو فاتح الشيت عشان يعدّ */
        var t = m.querySelector('[data-denom-toggle]');
        if (t && t.getAttribute('aria-expanded') !== 'true') t.click();
      },
      onClose: function () { App.render(); }
    });
  }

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
        '<div class="field"><label>الرصيد الافتتاحي</label><input class="input" name="opening" type="number" step="any" value="' + U.num(a.opening) + '"><div class="hint">الفلوس اللي في الحساب قبل ما تبدأ تسجل هنا.</div></div>' +
        '<div class="field"><label>ملاحظة</label><input class="input" name="note" value="' + U.esc(a.note || '') + '" placeholder="اختياري"></div>' +
        VH.colorField('acc-colors', a.color || '', 'لون الحساب', 'اللون ده بيظهر في الحساب وفي الرئيسية.') +
        '</form>',
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="acc-form">حفظ</button>',
      onMount: function (m, close) {
        var getAccColor = VH.colorWire(m, 'acc-colors', a.color || M.PALETTE[M.db.accounts.length % M.PALETTE.length]);
        /* آخر ٤ أرقام للكروت والحسابات بس — الخزنة الكاش ملهاش آخر ٤ أرقام */
        var kindSel = m.querySelector('[name=kind]');
        var last4Field = m.querySelector('[data-last4-field]');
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
      /* المستحق = اللي بيتسدد فعلًا في الميعاد: الكشوف المقفولة + أي كشف بيتقفل وميعاد سداده
         في نفس الميعاد ده. كده الرقم بيطابق «المطلوب دفعه قبل …» و«المستخدم» من غير تناقض. */
      var closedSum = 0;   /* الجزء المقفول داخل في «المطلوب دفعه» — بيتحسب من نفس تفصيل كل كارت */
      /* آخر تاريخ إقفال كشف داخل في المستحق (للعرض: «كشف اتقفل 25 ديسمبر») */
      var lastClose = M.db.cards.map(function (c) { var st = M.cardStatement(c.id); return st ? st.billedCloseDate : ''; })
        .filter(Boolean).sort().pop() || '';
      /* الرصيد القديم المتجمّع (اللي قبل «بداية المتابعة») بيتعرض باسمه، مش كأنه كشف اتقفل */
      var legacySum = U.sum(M.db.cards, function (c) { var st = M.cardStatement(c.id); return st ? (st.legacy || 0) : 0; });
      /* تاريخ بداية المتابعة اللي عمل الرصيد القديم — عشان السبب يبان على الشاشة */
      var legacyTrack = M.db.cards.map(function (c) { var st = M.cardStatement(c.id); return (st && st.legacy > 0.004) ? String(c.trackFrom || '') : ''; })
        .filter(Boolean).sort().pop() || '';
      var nearest = M.db.cards.map(function (c) { return M.cardStatement(c.id); })
        .filter(function (st) { return st && st.hasBilled; })
        .sort(function (a, b) { return a.days - b.days; })[0] || null;

      var paySum = M.cardsPaySummary();
      closedSum = U.sum(paySum.rows, function (r) { return r.billed || 0; });
      var html = VH.payHero(paySum, { compact: true }) + '<div class="grid kpis" style="margin-bottom:16px">' +
        VH.kpi({ label: 'إجمالي الحدود', value: totalLimit, icon: 'card', hint: '<span>' + M.db.cards.length + ' كارت</span>' }) +
        VH.kpi({ label: 'المستخدم', value: used, icon: 'arrowUp', cls: 'neg', hint: '<span>' + Math.round(U.pct(used, totalLimit || 1)) + '% من الحدود</span>' }) +
        VH.kpi({ label: 'المتاح', value: Math.max(0, totalLimit - used), icon: 'arrowDown', hint: '<span>تقدر تصرف لحد كده</span>' }) +
        VH.kpi({ label: 'المستحق للسداد', value: paySum.total, icon: 'clock', cls: 'gold', hint: '<span>' + (paySum.total > 0.004
          ? (nearest && nearest.overdue > 0 ? 'متأخر ' + Math.abs(nearest.days) + ' يوم · ' : '') +
            (closedSum > 0.004
              ? (legacySum >= closedSum - 0.004
                  ? 'منه ' + U.money(closedSum) + ' رصيد قديم متجمّع' + (legacyTrack ? ' (قبل بداية المتابعة ' + U.fmtDate(legacyTrack) + ')' : '')
                  : 'منه ' + U.money(closedSum) + ' كشف اتقفل' + (lastClose ? ' ' + U.fmtDate(lastClose) : '') + (legacySum > 0.004 ? ' (منه ' + U.money(legacySum) + ' رصيد قديم)' : ''))
              : '') +
            (paySum.total - closedSum > 0.004
              ? (closedSum > 0.004 ? ' + ' : 'كله ') + U.money(Math.round((paySum.total - closedSum) * 100) / 100) + ' لسه في الكشف الجاي'
              : '') +
            (nearest ? ' · أقل سداد ' + U.money(minSum) + (nearest.overdue > 0 ? '' : ' · أقرب ميعاد ' + U.fmtDate(nearest.due)) : '') +
            (instSum ? ' · أقساط ' + U.money(instSum) : '')
          : 'مفيش مستحق دلوقتي' + (instSum ? ' · أقساط ' + U.money(instSum) : '')) + '</span>' }) +
        '</div>';

      html += '<div class="card"><div class="card-head"><div><h3>كريدت كارد بتاعتك</h3><div class="hint">الأرصدة بتتحدث من حركات الكارت والسداد</div></div>' +
        (ro ? '' : '<button class="btn btn-sm btn-primary" data-add-card>＋ كريدت كارد جديد</button>') + '</div><div class="card-pad"><div class="grid g-cards">';

      if (!M.db.cards.length) {
        html += VH.empty({ icon: 'card', title: 'مفيش كروت', text: ro ? 'مفيش كروت مسجلة.' : 'ضيف كريدت كارد عشان تتابع الحد والمتاح ومواعيد السداد.', action: ro ? '' : '<button class="btn btn-primary btn-sm" data-add-card>＋ كريدت كارد جديد</button>' });
      }

      M.cardsOrdered().forEach(function (c) {
        var u = M.cardUsed(c.id), avail = M.cardAvailable(c.id);
        var p = U.pct(u, c.limit || 1);
        /* كل رقم هنا من دورة الكشف: المقفول المستحق وميعاده، واللي لسه في الكشف الجاي */
        var st = M.cardStatement(c.id);
        var minPay = st.min;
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
          '<div class="row-between small muted" style="margin-top:4px"><span>من حد ' + U.money(c.limit) + '</span></div></div>' +

          /* البلوك الكبير: المطلوب دفعه على الكارت ده قبل تاريخ الاستحقاق */
          (function () {
            var due = M.cardDueBy(c.id, paySum.deadline);
            if (due.amount <= 0.004) return '<div class="pay-total is-none"><span class="pt-l">' + U.icon('wallet', 15) + ' مفيش مطلوب دفعه قبل ' + U.fmtDate(paySum.deadline || due.date) + '</span></div>';
            return '<div class="pay-total"><span class="pt-l">' + U.icon('wallet', 15) + ' المطلوب دفعه قبل ' + U.fmtDate(paySum.deadline || due.date) + '</span>' +
              '<b class="pt-v">' + U.money(due.amount) + '</b></div>';
          })() +

          '<div class="divider"></div>' +
          '<div class="kv"><span class="k">أقل مبلغ سداد (' + (c.minPercent || 5) + '%)</span><span class="v num">' + (minPay ? U.money(minPay) : '<span class="muted">—</span>') + '</span></div>' +
          (instMonthly > 0 ? '<div class="kv"><span class="k">الأقساط الشهرية</span><span class="v num">' + U.money(instMonthly) + (insts.length ? ' <span class="small muted">(' + insts.length + ')</span>' : '') + '</span></div>' : '') +
          (insts.length ? '<div class="mini-table">' + insts.map(function (i) {
            return '<div class="kv"><span class="k">• ' + U.esc(i.label) + '</span><span class="v">' + U.money(i.monthly) + ' × ' + i.monthsLeft + ' شهر ' + (ro ? '' : '<button class="icon-btn" style="width:22px;height:22px" data-del-inst="' + c.id + '|' + i.id + '">' + U.icon('x', 12) + '</button>') + '</span></div>';
          }).join('') + '</div>' : '') +

          (ro ? '' : '<div class="row" style="gap:8px;margin-top:2px">' +
          '<button class="btn btn-sm btn-primary grow" data-pay-card="' + c.id + '">' + U.icon('check', 15) + ' سداد</button>' +
          '<button class="btn btn-sm grow" data-add-inst="' + c.id + '">＋ قسط</button>' +
          '</div>') +
          /* مطابقة الرصيد على الكريدت كارد — الرقم اللي بيتكتب هو الرصيد الحالي (المتاح) وبيتقارن بالمتاح */
          (ro ? '' : '<button class="btn btn-sm btn-ghost" data-recon-card="' + c.id + '" style="align-self:flex-start">' + U.icon('card', 14) + ' مطابقة الرصيد</button>') +
          reconDiffHtml(c, avail, true) + '</div>';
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
      /* مطابقة الرصيد على كارت الكريدت */
      U.on(root, 'click', '[data-recon-card]', function (e, el) {
        e.preventDefault();
        e.stopPropagation();
        reconModal({ card: M.card(el.getAttribute('data-recon-card')) });
      });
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
      body: (isNew ? '' : (function () {
        /* تفصيل الكارت: من إيه المطلوب دفعه — مكانه هنا مش في واجهة الكارت */
        var due = M.cardDueBy(c.id);
        if (!due || due.amount <= 0.004) return '';
        var parts = [];
        var st0 = due.st;
        if (due.billed > 0.004) parts.push(U.money(due.billed) + ' كشف اتقفل' + (st0.due !== due.date ? ' مستحق ' + U.fmtDate(st0.due) : ''));
        if (due.open > 0.004) parts.push(U.money(due.open) + ' كشف ' + U.fmtDate(due.st.openClose));
        var st = due.st;
        /* كل كشف لوحده: الشهر، المبلغ، ميعاد السداد، واتدفع منه قد إيه والباقي كام */
        var seen = {};
        var list = (st.statements || []).filter(function (r) {
          if (!r.close || seen[r.close]) return false;   /* صف واحد لكل تاريخ إقفال */
          seen[r.close] = 1; return true;
        }).sort(function (a, b) { return a.close < b.close ? 1 : a.close > b.close ? -1 : 0; });
        var stmtHtml = list.length ? '<div class="stmt-list">' + list.map(function (r) {
          /* الحالة بتتحسب من تاريخ النهاردة وبس */
          var isOpen = String(r.close) > st.today;
          var late = !isOpen && String(r.due) < st.today && r.remaining > 0.004;
          var chip = isOpen ? 'لسه مفتوح' : late ? 'متأخر' : r.remaining > 0.004 ? 'مستحق' : 'متدفع';
          var cls = isOpen ? '' : late ? 'now' : r.remaining > 0.004 ? 'soon' : '';
          return '<div class="stmt-row">' +
            '<div class="stmt-h"><b>كشف ' + U.fmtDate(r.close) + '</b><span class="due-chip ' + cls + '">' + chip + '</span></div>' +
            '<div class="stmt-l">اتصرف ' + U.money(r.charged) + ' · اتدفع ' + U.money(r.paid) + ' · <b>الباقي ' + U.money(r.remaining) + '</b></div>' +
            '<div class="stmt-d">ميعاد السداد ' + U.fmtDate(r.due) + '</div>' +
            '</div>';
        }).join('') + '</div>' : '<div class="small muted">مفيش كشوف على الكارت ده لسه.</div>';
        return '<div class="card-due-info">' +
          '<div class="row-between"><span class="small muted">المطلوب دفعه قبل ' + U.fmtDate(due.date) + '</span><b>' + U.money(due.amount) + '</b></div>' +
          (parts.length ? '<div class="small muted" style="margin-top:6px">منه ' + parts.join(' + ') + (st.overdue > 0.004 ? ' · متأخر ' + U.money(st.overdue) + ' من ' + U.fmtDate(st.due) : '') + '</div>' : '') +
          '<div class="stmt-title">الكشوف الشهرية</div>' + stmtHtml +
          '<button type="button" class="btn btn-sm btn-ghost stmt-recon-btn" data-stmt-recon="' + U.esc(c.id) + '">' +
          U.icon('check', 15) + ' ظبط كشف البنك</button>' +
          '<div class="hint" style="margin-top:6px">لو البنك بعت رقم غير اللي فوق، اكتبه هنا والبرنامج يلاقي الحركات اللي مش في الكشف.</div>' +
          '</div>';
      })()) +
        '<form id="card-form" class="form-grid" novalidate>' +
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
        var reconBtn = m.querySelector('[data-stmt-recon]');
        if (reconBtn) reconBtn.onclick = function () {
          stmtReconModal(M.card(reconBtn.getAttribute('data-stmt-recon')), close);
        };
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
    var st = M.cardStatement(card.id);
    var billed = st ? st.billed : 0;
    var min = st ? st.min : 0;
    var prefill = billed > 0 ? billed : used;
    var dueTxt = st && st.hasBilled
      ? 'مستحق يوم ' + U.fmtDate(st.due) + ' — ' + (st.overdue > 0 ? 'متأخر ' + Math.abs(st.days) + ' يوم' : st.days === 0 ? 'النهاردة' : 'باقي ' + st.days + ' يوم')
      : 'مفيش كشف مقفول مستحق لسه';
    var defaultAcc = M.db.accounts.filter(function (a) { return a.kind === 'bank'; })[0] || M.db.accounts[0];
    U.modal({
      title: 'سداد ' + card.name,
      body: '<form id="pay-form" class="form-grid">' +
        '<div class="field span2"><div style="background:var(--surface-2);padding:10px 14px;border-radius:12px">' +
          '<div class="row-between"><span class="small muted">المستحق على الكشف</span><b>' + U.money(billed) + '</b></div>' +
          '<div class="row-between" style="margin-top:4px"><span class="small muted">المستخدم على الكارت</span><b style="opacity:.75">' + U.money(used) + '</b></div>' +
          '<div class="small muted" style="margin-top:6px">' + dueTxt + '</div>' +
          (st && st.legacy > 0.004 ? '<div class="small muted" style="margin-top:4px">منهم ' + U.money(st.legacy) + ' رصيد قبل بداية المتابعة</div>' : '') + '</div></div>' +
        '<div class="field span2"><label>من حساب</label><select class="select" name="acc">' + VH.accountOptions(defaultAcc ? defaultAcc.id : '') + '</select></div>' +
        '<div class="field"><label>المبلغ</label><input class="input" name="amount" type="number" step="any" min="0" value="' + prefill + '"><div class="hint">' + (billed > 0 ? 'أقل سداد ' + U.money(min) : 'مفيش كشف مقفول — السداد هيتخصم من الكشف الجاي') + '</div></div>' +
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

/* صفحة الرئيسية */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  function deltaHtml(cur, prev, goodWhenDown) {
    if (!prev) return '<span class="muted">مفيش مقارنة</span>';
    var pct = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    if (!isFinite(pct)) return '';
    if (Math.abs(pct) < 1) return '<span class="muted">زي الشهر اللي فات</span>';
    var up = pct >= 0;
    var good = goodWhenDown ? !up : up;
    return '<span class="delta ' + (good ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(pct) + '%</span> عن الشهر اللي فات';
  }

  Views.dashboard = {
    title: 'الرئيسية',
    icon: 'home',
    sub: function () { return 'نظرة سريعة على فلوسك'; },

    render: function () {
      var m = M.state.month;
      var day = M.state.day || null;
      var s = M.monthStats(m, day);
      var prev = M.monthStats(U.shiftMonth(m, -1), day ? (U.shiftMonth(day.slice(0, 7), -1) + day.slice(7)) : null);
      var t = M.totals();
      var pExp = VH.can('tx_expense'), pInc = VH.can('tx_income');
      var pAcc = VH.can('accounts'), pCards = VH.can('cards'), pLoan = VH.can('tx_loan');

      var accs = pAcc ? M.accountsOrdered() : [];
      var totalCash = 0, handCash = 0;
      accs.forEach(function (a) { var b = M.accountBalance(a.id); totalCash += b; if (a.kind === 'cash') handCash += b; });

      function delta(cur, pv, goodDown) {
        if (!pv) return '';
        var pct = Math.round(((cur - pv) / Math.abs(pv)) * 100);
        if (!isFinite(pct) || Math.abs(pct) < 1) return '';
        var up = cur >= pv;
        return '<span class="hint">' + (up ? '▲' : '▼') + ' ' + Math.abs(pct) + '% عن الشهر اللي فات</span>';
      }

      var html = '';

      /* ---------- أول تشغيل: سطر واحد هادي بدل الكارت الكبير ---------- */
      if (!M.db.transactions.length && VH.can('add_txn')) {
        var noAcc = !VH.hasAccounts();
        html += '<div class="led-sec" style="padding-top:4px">' +
          '<div class="led-sec-head"><span class="led-sec-title">' + (noAcc ? 'ابدأ بحساب' : 'ابدأ بأول حركة') + '</span>' +
          '<span class="row" style="gap:8px">' +
          (noAcc
            ? '<button class="btn btn-sm btn-primary" data-add-cash>ضيف خزنة الكاش</button>'
            : '<button class="btn btn-sm" data-goto="accounts">الأرصدة</button><button class="btn btn-sm btn-primary" data-goto="add">＋ إضافة حركة</button>') +
          '</span></div>' +
          '<div class="small muted">' + (noAcc
            ? 'مفيش حسابات ولا أصناف لسه. ضيف خزنة الكاش وحدد رصيدها الافتتاحي، وبعدها سجّل أول حركة.'
            : 'ضيف كروتك وحساباتك في أي وقت — كل الأرصدة بتتحسب لوحدها من الحركات.') + '</div></div>';
      }

      /* ================= العمود الرئيسي ================= */
      var main = '';

      /* --- كشف الشهر --- */
      var rows = '';
      if (pInc) rows += '<div class="led-row"><span class="k">دخل الشهر ' + delta(s.income, prev.income) + '</span>' +
        '<span class="v" style="color:var(--money-in)">' + U.money(s.income) + '</span></div>';
      if (pExp) rows += '<div class="led-row"><span class="k">مصاريف الشهر ' + delta(s.expense, prev.expense, true) + '</span>' +
        '<span class="v" style="color:var(--money-out)">' + U.money(s.expense) + '</span></div>';
      if (pInc && pExp) rows += '<div class="led-row big"><span class="k">الصافي' +
        (s.net > 0 ? ' <span class="hint">وفرت الشهر ده</span>' : s.net < 0 ? ' <span class="hint" style="color:var(--money-out)">مصروفك أكتر من دخلك</span>' : '') +
        '</span><span class="v">' + U.money(s.net) + '</span></div>';
      if (rows) {
        main += '<section class="led-sec">' +
          '<div class="led-sec-head"><span class="led-sec-title">كشف الشهر</span>' +
          '<span class="led-sec-sub">' + U.monthLabel(m) + (day ? ' · ' + U.fmtDate(day) : '') + '</span></div>' +
          '<div class="led-rows">' + rows + '</div></section>';
      }

      /* --- المصروف على إيه؟ سطور + دونات --- */
      if (pExp) {
        var allCats = M.rollupMain('expense', m).filter(function (r) { return r.total > 0; });
        var cats = allCats.slice(0, 6).map(function (r) {
          return { id: r.id, name: r.name, color: r.color, amount: r.total, items: [] };
        });
        var covered = cats.reduce(function (s2, c) { return s2 + c.amount; }, 0);
        var restAmt = Math.round((s.expense - covered) * 100) / 100;
        if (restAmt > 0.004) cats = cats.concat([{ id: '__rest', name: 'باقي الفئات', color: '#7d8b86', amount: restAmt, items: [], isRest: true }]);
        var maxCat = cats.reduce(function (mx, c) { return Math.max(mx, c.amount); }, 1);

        var bars = cats.map(function (c) {
          var pct = Math.round(U.pct(c.amount, s.expense));
          return '<div class="led-cat">' +
            '<span class="dot" style="background:' + c.color + '"></span>' +
            '<span class="nm">' + U.esc(c.name) + '</span>' +
            '<b class="amt">' + U.money(c.amount, { bare: true }) + '</b>' +
            '<span class="pc">' + pct + '%</span>' +
            '<span class="track"><i style="width:' + Math.max(2, Math.round(U.pct(c.amount, maxCat))) + '%;background:' + c.color + '"></i></span></div>';
        }).join('');

        main += '<section class="led-sec">' +
          '<div class="led-sec-head"><span class="led-sec-title">المصروف على إيه؟</span>' +
          '<span class="led-sec-sub">' + (VH.can('reports') ? '<button class="btn btn-sm btn-ghost" data-goto="reports">التقارير</button>' : '') + '</span></div>' +
          (cats.length
            ? '<div class="led-cat-wrap"><div class="led-cats">' + bars + '</div>' +
              '<div class="led-donut">' + Charts.donut(cats, { centerLabel: 'مصروف الشهر', total: s.expense }) + '</div></div>'
            : '<div class="small muted">مفيش مصاريف الشهر ده لسه.</div>') +
          '</section>';
      }

      /* --- آخر الحركات: جدول دفتر --- */
      var recent = M.db.transactions.slice(0, 7);
      var trs = recent.map(function (tx) {
        var cat = M.category(tx.categoryId);
        var title = tx.note || (cat ? cat.name : (tx.partyItem || 'حركة'));
        var amt = VH.signedAmount(tx);
        return '<tr data-txn="' + U.esc(tx.id) + '">' +
          '<td class="num" style="color:var(--ink-3)">' + U.fmtDate(tx.date) + '</td>' +
          '<td>' + U.esc(title) + '</td>' +
          '<td style="color:var(--ink-3)">' + U.esc(M.txnSourceName(tx)) + '</td>' +
          '<td class="num" style="text-align:left">' + amt + '</td></tr>';
      }).join('');
      main += '<section class="led-sec">' +
        '<div class="led-sec-head"><span class="led-sec-title">آخر الحركات</span>' +
        '<span class="led-sec-sub"><button class="btn btn-sm btn-ghost" data-goto="transactions">كل الحركات</button></span></div>' +
        (recent.length
          ? '<div class="table-wrap"><table class="tb"><thead><tr><th style="width:92px">التاريخ</th><th>البيان</th><th style="width:150px">الحساب</th><th style="width:110px;text-align:left">المبلغ</th></tr></thead><tbody>' + trs + '</tbody></table></div>'
          : '<div class="small muted">لسه مفيش حركات.</div>') +
        '</section>';

      /* ================= عمود الأرقام ================= */
      var side = '';

      if (pAcc && accs.length) {
        side += '<div class="led-block">' +
          '<div class="led-block-head"><span class="led-block-title">إجمالي الكاش</span>' +
          '<button type="button" class="pv-btn" data-cash-pop aria-haspopup="dialog" aria-expanded="false">تفاصيل الأرصدة</button></div>' +
          '<div class="led-big' + (totalCash < 0 ? ' out' : '') + '" style="' + (totalCash < 0 ? 'color:var(--money-out)' : '') + '">' + U.money(totalCash) + '</div>' +
          '<div class="small muted" style="margin-top:2px">' + (handCash >= 0
            ? 'منهم ' + U.money(handCash, { bare: true }) + ' كاش في إيدك'
            : 'الخزنة بالسالب ' + U.money(Math.abs(handCash), { bare: true })) + '</div>' +
          '</div>';

        side += '<div class="led-block">' +
          '<div class="led-block-head"><span class="led-block-title">الأرصدة</span><span class="small muted">' + accs.length + '</span></div>' +
          accs.map(function (a) {
            var b = M.accountBalance(a.id);
            return '<div class="led-acc"><span class="nm"><span class="dot" style="background:' + (a.color || '#8b9a95') + '"></span><span>' + U.esc(a.name) + '</span></span>' +
              '<span class="amt" style="' + (b < 0 ? 'color:var(--money-out)' : '') + '">' + U.money(b, { bare: true }) + '</span></div>';
          }).join('') +
          '</div>';
      }

      if (pCards) {
        /* المستحق على كل كارت = الكشوف اللي اتقفلت ولسه متدفعتش، وميعاد سدادها */
        var sts = M.cardsOrdered().map(function (c) { return M.cardStatement(c.id); }).filter(Boolean);
        var billedTotal = U.sum(sts, function (st) { return st.billed; });
        var dues = sts.slice().sort(function (a, b) {
          if (a.hasBilled !== b.hasBilled) return a.hasBilled ? -1 : 1;
          return a.days - b.days;
        }).slice(0, 3);
        side += '<div class="led-block">' +
          '<div class="led-block-head"><span class="led-block-title">استحقاقات الكروت</span>' +
          '<span class="small muted">' + U.money(billedTotal, { bare: true }) + '</span></div>' +
          (dues.length ? dues.map(function (d) {
            var lbl = !d.hasBilled
              ? (d.open > 0 ? 'الكشف الجاي ' + U.fmtDate(d.openClose) : 'مفيش مستحق')
              : d.overdue > 0 ? 'متأخر ' + Math.abs(d.days) + ' يوم'
              : d.days === 0 ? 'النهاردة' : 'باقي ' + d.days + ' يوم';
            return '<div class="led-acc"><span class="nm"><span class="dot" style="background:' + (d.card.color || '#5b45a8') + '"></span><span>' + U.esc(d.card.name) + '</span></span>' +
              '<span class="amt">' + U.money(d.billed, { bare: true }) + ' <span class="small muted">· ' + lbl + '</span></span></div>';
          }).join('') : '<div class="small muted">مفيش كروت مسجلة.</div>') +
          '</div>';
      }

      if (pLoan) {
        side += '<div class="led-block">' +
          '<div class="led-block-head"><span class="led-block-title">المديونية</span>' +
          '<button type="button" class="pv-btn" data-goto="debt">التفاصيل</button></div>' +
          '<div class="led-line"><span class="n"><span class="dot" style="background:var(--info)"></span><span>مستحق عند آخرين</span></span><span class="a" style="color:var(--info)">' + U.money(t.receivable, { bare: true }) + '</span></div>' +
          '<div class="led-line"><span class="n"><span class="dot" style="background:var(--money-out)"></span><span>مستحق عليك</span></span><span class="a" style="color:var(--money-out)">' + U.money(t.receivableCredit, { bare: true }) + '</span></div>' +
          '</div>';
      }

      html += '<div class="led-grid"><div class="led-main">' + main + '</div><aside class="led-side">' + side + '</aside></div>';
      return html;
    },

    mount: function (root) {
      U.on(root, 'click', '[data-toggle-party]', function (e, el) {
        var name = el.getAttribute('data-toggle-party');
        window.__openParty = window.__openParty || {};
        window.__openParty[name] = !window.__openParty[name];
        App.render();
      });
      U.on(root, 'click', '[data-collect-party]', function (e, el) {
        if (window.VH && VH.collectParty) VH.collectParty(el.getAttribute('data-collect-party'));
      });

      /* ---- بوب-أوفر تفاصيل الكاش: ملزوق في الكارت، مش بيكبّر ولا بيزحزح حاجة ---- */
      var cashBtn = root.querySelector('[data-cash-pop]');
      var pop = null, popBg = null, lastFocus = null;

      function closePop() {
        if (!pop) return;
        pop.remove(); if (popBg) popBg.remove();
        pop = null; popBg = null;
        if (cashBtn) { cashBtn.setAttribute('aria-expanded', 'false'); cashBtn.classList.remove('open'); }
        document.removeEventListener('keydown', onKey);
        if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
        lastFocus = null;
      }
      function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); closePop(); } }

      function openPop() {
        if (!cashBtn || pop) return;
        lastFocus = cashBtn;
        var accs = M.accountsOrdered();
        var tt = M.totals();
        var total = accs.reduce(function (t, a) { return t + M.accountBalance(a.id); }, 0);
        var rows = accs.map(function (a) {
          var b = M.accountBalance(a.id);
          return '<div class="cash-row"><span class="cash-dot" style="background:' + (a.color || '#8b9a95') + '"></span>' +
            '<span class="cash-name">' + U.esc(a.name) + '</span>' +
            '<b class="cash-amt' + (b < 0 ? ' neg' : '') + '">' + U.money(b) + '</b></div>';
        }).join('');
        popBg = document.createElement('div');
        popBg.className = 'cash-pop-bg';
        popBg.setAttribute('data-cash-close', '');
        pop = document.createElement('div');
        pop.className = 'cash-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', 'تفاصيل الأرصدة');
        pop.tabIndex = -1;
        pop.innerHTML =
          '<div class="cash-pop-rows">' + rows + '</div>' +
          '<div class="cash-pop-sec">' +
            '<div class="cash-pop-sec-t">عليك</div>' +
            (VH.can('cards') ? '<div class="cash-row"><span class="cash-name">مستخدم من الكروت</span><b class="cash-amt neg">' + U.money(tt.cardsDue) + '</b></div>' : '') +
            (VH.can('tx_loan') ? '<div class="cash-row"><span class="cash-name">مستحق عند آخرين</span><b class="cash-amt neg">' + U.money(tt.receivable) + '</b></div>' : '') +
          '</div>' +
          '<div class="cash-pop-net"><span>صافي المركز</span><b class="' + (tt.netWorth < 0 ? 'neg' : '') + '">' + U.money(tt.netWorth) + '</b></div>';
        document.body.appendChild(popBg);
        document.body.appendChild(pop);
        cashBtn.setAttribute('aria-expanded', 'true');
        cashBtn.classList.add('open');
        /* المكان: تحت الكارت على الديسكتوب، شيت من تحت على الموبايل (CSS بيتكفل بالشكل) */
        var r = (cashBtn.closest('.kpi') || cashBtn.closest('.led-block')).getBoundingClientRect();
        if (window.innerWidth > 860) {
          var w = Math.max(270, Math.min(360, r.width + 30));
          var right = Math.max(12, Math.min(window.innerWidth - w - 12, window.innerWidth - r.right));
          pop.style.width = w + 'px';
          pop.style.right = right + 'px';
          var top = r.bottom - 6;                       /* بيدخل تحت الكارت شوية زي الموك-أب */
          pop.style.top = top + 'px';
          var ph = pop.offsetHeight;
          if (top + ph > window.innerHeight - 12) {     /* لو مفيش مكان تحت، يقلب فوق الكارت */
            pop.style.top = Math.max(12, r.top - ph + 6) + 'px';
          }
        }
        popBg.onclick = closePop;
        document.addEventListener('keydown', onKey);
        pop.focus();
      }

      if (cashBtn) {
        cashBtn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); if (pop) closePop(); else openPop(); };
      }
      U.on(root, 'click', '[data-cash-close]', function () { closePop(); });
      U.on(root, 'click', '[data-goto]', function (e, el) { closePop(); App.go(el.getAttribute('data-goto')); });
    }
  };
})();

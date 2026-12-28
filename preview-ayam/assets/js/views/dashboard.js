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
      var t = M.totals();
      var pExp = VH.can('tx_expense'), pInc = VH.can('tx_income');
      var pAcc = VH.can('accounts'), pCards = VH.can('cards'), pLoan = VH.can('tx_loan');

      var accs = pAcc ? M.accountsOrdered() : [];
      var totalCash = 0;
      accs.forEach(function (a) { totalCash += M.accountBalance(a.id); });

      /* ---------- صرف كل يوم في الشهر ---------- */
      var byDay = {};
      M.db.transactions.forEach(function (tx) {
        var d = String(tx.date || '').slice(0, 10);
        if (d.slice(0, 7) !== m) return;
        if (tx.type === 'expense') byDay[d] = (byDay[d] || 0) + M.personalAmount(tx);
      });
      var yv = +m.slice(0, 4), mv = +m.slice(5, 7);
      var daysInMonth = new Date(yv, mv, 0).getDate();
      var lead = (new Date(yv, mv - 1, 1).getDay() + 1) % 7;   /* السبت أول الأسبوع */
      var maxDay = 1;
      Object.keys(byDay).forEach(function (k) { if (byDay[k] > maxDay) maxDay = byDay[k]; });
      var today = U.todayISO();
      var spentDays = Object.keys(byDay).length;

      var dows = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
      var cal = '<div class="ay-cal">' +
        '<div class="ay-cal-head"><span class="t">' + U.monthLabel(m) + '</span>' +
        '<span class="s">' + (day ? 'يوم ' + U.fmtDate(day) : daysInMonth + ' يوم · ' + spentDays + ' فيهم صرف') + '</span></div>' +
        '<div class="ay-dow">' + dows.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div><div class="ay-grid">';
      for (var i = 0; i < lead; i++) cal += '<div class="ay-day blank"></div>';
      for (var d = 1; d <= daysInMonth; d++) {
        var iso = m + '-' + (d < 10 ? '0' + d : d);
        var amt = byDay[iso] || 0;
        var cls = 'ay-day';
        if (amt > 0) cls += ' lv' + (amt > maxDay * 0.66 ? 3 : amt > maxDay * 0.33 ? 2 : 1);
        if (iso > today) cls += ' future';
        if (iso === today) cls += ' today';
        if (day && iso === day) cls += ' sel';
        cal += '<button type="button" class="' + cls + '" data-day="' + iso + '" aria-label="' + d + '">' +
          '<span class="d">' + d + '</span>' +
          (amt > 0 ? '<span class="a">' + U.money(amt, { bare: true }) + '</span>' : '') +
          '</button>';
      }
      cal += '</div></div>';

      /* ---------- ملخص الشهر ---------- */
      var sum = '<div class="ay-sum">';
      if (pInc) sum += '<div><div class="k">' + (day ? 'دخل اليوم' : 'دخل الشهر') + '</div><div class="v in">' + U.money(s.income) + '</div></div>';
      if (pExp) sum += '<div><div class="k">' + (day ? 'مصروف اليوم' : 'مصروف الشهر') + '</div><div class="v out">' + U.money(s.expense) + '</div></div>';
      if (pInc && pExp) sum += '<div><div class="k">الصافي</div><div class="v">' + U.money(s.net) + '</div></div>';
      sum += '</div>';

      var budget = '';
      var bud = (M.db.budgets || []).reduce(function (a, b) { return a + U.num(b.amount); }, 0);
      if (bud > 0 && pExp) {
        budget = '<div class="ay-budget"><span class="lbl">الميزانية</span>' +
          '<span class="track"><i style="width:' + Math.min(100, Math.round(U.pct(s.expense, bud))) + '%"></i></span>' +
          '<span class="val">' + U.money(s.expense, { bare: true }) + ' من ' + U.money(bud, { bare: true }) + '</span></div>';
      }

      var hero = '';

      /* ---------- المصروف على إيه ---------- */
      var catSec = '';
      if (pExp) {
        var allCats = M.rollupMain('expense', m).filter(function (r) { return r.total > 0; }).slice(0, 6);
        var maxCat = allCats.reduce(function (mx, c) { return Math.max(mx, c.total); }, 1);
        catSec = '<section class="ay-sec"><div class="ay-sec-head"><span class="ay-sec-title">المصروف على إيه</span>' +
          (VH.can('reports') ? '<button class="btn btn-sm btn-ghost" data-goto="reports">التقارير</button>' : '') + '</div>' +
          (allCats.length ? allCats.map(function (c) {
            return '<div class="ay-cat"><span class="nm">' + U.esc(c.name) + '</span><b class="amt">' + U.money(c.total, { bare: true }) + '</b>' +
              '<span class="bar"><i style="width:' + Math.max(3, Math.round(U.pct(c.total, maxCat))) + '%"></i></span></div>';
          }).join('') : '<div class="small muted">مفيش مصاريف الشهر ده لسه.</div>') + '</section>';
      }

      /* ---------- الجاي ---------- */
      var nextSec = '';
      if (pCards) {
        var dues = M.cardsOrdered().map(function (c) {
          var due = U.nextDayOfMonth(c.dueDay);
          return { card: c, days: U.daysBetween(U.todayISO(), due), used: M.cardUsed(c.id) };
        }).sort(function (a, b) { return a.days - b.days; }).filter(function (d) { return d.used > 0; }).slice(0, 3);
        if (dues.length) {
          nextSec = '<section class="ay-sec"><div class="ay-sec-head"><span class="ay-sec-title">الجاي</span></div>' +
            '<div class="ay-next">' + dues.map(function (d) {
              var lbl = d.days === 0 ? 'النهاردة' : 'بعد ' + d.days + ' يوم';
              return '<div class="row"><div><div class="t">سداد ' + U.esc(d.card.name) + '</div><div class="s">' + lbl + '</div></div>' +
                '<div class="amt">' + U.money(d.used, { bare: true }) + '</div></div>';
            }).join('') + '</div></section>';
        }
      }

      /* ---------- مستحق عند آخرين ---------- */
      var owedSec = '';
      if (pLoan && t.receivable > 0) {
        owedSec = '<section class="ay-sec"><div class="ay-sec-head"><span class="ay-sec-title">مستحق عند آخرين</span>' +
          '<button class="btn btn-sm btn-ghost" data-goto="debt">المديونية</button></div>' +
          '<div class="ay-owed"><span class="t">عند اللي ليك عندهم</span><span class="amt">' + U.money(t.receivable, { bare: true }) + '</span></div>' +
          (t.receivableCredit > 0 ? '<div class="ay-owed"><span class="t">مستحق عليك</span><span class="amt" style="color:var(--money-out)">' + U.money(t.receivableCredit, { bare: true }) + '</span></div>' : '') +
          '</section>';
      }

      /* ---------- إجمالي الكاش ---------- */
      var cashSec = '';
      if (pAcc && accs.length) {
        cashSec = '<section class="ay-sec"><div class="ay-sec-head"><span class="ay-sec-title">إجمالي الكاش</span>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-cash-pop aria-haspopup="dialog" aria-expanded="false">التفاصيل</button></div>' +
          '<div class="ay-owed"><span class="t">في ' + accs.length + ' حساب</span><span class="amt"' + (totalCash < 0 ? ' style="color:var(--money-out)"' : '') + '>' + U.money(totalCash, { bare: true }) + '</span></div>' +
          '</section>';
      }

      var first = '';
      if (!M.db.transactions.length && VH.can('add_txn')) {
        first = '<div class="ay-sec"><div class="ay-sec-head"><span class="ay-sec-title">ابدأ بأول حركة</span></div>' +
          '<div class="small muted">سجّل أول حركة وهتلاقي اليوم بتاعها في التقويم على طول.</div></div>';
      }

      return hero +
        '<div class="ay-cols"><div class="ay-main">' + first + cal + sum + budget + '</div>' +
        '<aside class="ay-side">' + catSec + nextSec + owedSec + cashSec + '</aside></div>';
    },

    mount: function (root) {
      U.on(root, 'click', '[data-day]', function (e, el) {
        var d = el.getAttribute('data-day');
        M.state.day = (M.state.day === d) ? null : d;
        App.render();
      });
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
        var r = (cashBtn.closest('.ay-sec') || cashBtn.closest('.card') || cashBtn).getBoundingClientRect();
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

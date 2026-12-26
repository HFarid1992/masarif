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
      var cash = M.cashAccount();
      var cashBal = cash ? M.accountBalance(cash.id) : 0;

      var pExp = VH.can('tx_expense'), pInc = VH.can('tx_income');
      var pAcc = VH.can('accounts'), pCards = VH.can('cards'), pLoan = VH.can('tx_loan');

      var html = '';

      if (!M.db.transactions.length && VH.can('add_txn')) {
        var noAcc = !VH.hasAccounts();
        html += '<div class="card card-pad" style="margin-bottom:16px;border-color:var(--brand-soft-2);background:linear-gradient(150deg,var(--welcome-a),var(--welcome-b))">' +
          '<div class="row-between wrap" style="gap:12px">' +
          '<div class="row" style="gap:12px"><span class="kpi-ico" style="background:var(--brand-soft);color:var(--brand-ink)">' + U.icon('info', 16) + '</span>' +
          '<div><div style="font-weight:700;font-size:13.5px">' + (noAcc ? 'التطبيق فاضي — أول خطوة: ضيف حساب' : 'أهلاً بيك — التطبيق فاضي وجاهز لبياناتك') + '</div>' +
          '<div class="small muted">' + (noAcc
            ? 'مفيش حسابات ولا أصناف لسه. اضغط «ضيف خزنة الكاش» وحدد رصيدها الافتتاحي، وضيف أصنافك من «تصنيفات الحركات»، وبعدها سجّل أول حركة.'
            : 'ابدأ بأول حركة، وضيف كروتك وحساباتك في أي وقت. كل الأرصدة بتتحسب لوحدها من الحركات.') + '</div></div></div>' +
          '<div class="row wrap" style="gap:8px">' +
          (noAcc
            ? '<button class="btn btn-sm btn-primary" data-add-cash>' + U.icon('plus', 15) + ' ضيف خزنة الكاش</button>'
            : '<button class="btn btn-sm" data-goto="accounts">الأرصدة</button>' +
              '<button class="btn btn-sm btn-primary" data-goto="add">＋ إضافة حركة</button>') +
          '</div>' +
          '</div></div>';
      }

      /* إجمالي الكاش: رقم واحد في كارت صغير جنب كروت الشهر — التفصيل في البوب-أوفر بتاع السهم */
      var accs = pAcc ? M.accountsOrdered() : [];
      var totalCash = 0, handCash = 0;
      accs.forEach(function (a) {
        var b = M.accountBalance(a.id);
        totalCash += b;
        if (a.kind === 'cash') handCash += b;
      });

      var kpis = '';
      if (pInc) kpis += VH.kpi({ label: day ? 'دخل اليوم' : 'دخل الشهر', value: s.income, icon: 'arrowDown', hint: deltaHtml(s.income, prev.income, false) });
      if (pExp) kpis += VH.kpi({ label: day ? 'مصاريف اليوم' : 'مصاريف الشهر', value: s.expense, icon: 'arrowUp', cls: 'neg', hint: deltaHtml(s.expense, prev.expense, true) });
      if (pInc && pExp) kpis += VH.kpi({ label: 'الصافي', value: s.net, hint: s.net > 0 ? '<span style="color:var(--money-in)">وفرت الشهر ده</span>' : s.net < 0 ? '<span style="color:var(--money-out)">مصروفك أكتر من دخلك</span>' : '<span class="muted">لسه مفيش حركات الشهر ده</span>' });
      /* سطرين منفصلين: «عليك» للكروت، و«ليك» للي عند الناس — مش مجموعين في رقم واحد */
      var oweCards = pCards ? t.cardsDue : 0;
      var oweToMe = pLoan ? t.receivable : 0;
      var oweBits = [];
      if (oweCards > 0) oweBits.push('عليك ' + U.money(oweCards));
      if (oweToMe > 0) oweBits.push('ليك ' + U.money(oweToMe));
      var oweLine = oweBits.length ? '<div class="cash-owe">' + oweBits.join(' · ') + '</div>' : '';

      /* بلوك فرق العدّاد على كارت الخزنة — عرض بس: مش بيغيّر رصيد ولا بيعمل حركة.
         بيظهر لما يكون في عدّاد محفوظ على خزنة كاش، وبالنسخة المضغوطة من بلوك الشيت. */
      var diffBlock = '';
      if (pAcc) {
        var vaults = accs.filter(function (a) { return a.kind === 'cash'; });
        var countedOf = function (a) {
          var n = 0, d = a.denoms || {};
          Object.keys(d).forEach(function (k) { n += U.num(k) * U.num(d[k]); });
          return n;
        };
        var vAcc = null;
        vaults.forEach(function (a) { if (!vAcc && countedOf(a) > 0) vAcc = a; });
        var dCounted = vAcc ? countedOf(vAcc) : 0;
        if (vAcc && dCounted > 0) {
          var dBal = M.accountBalance(vAcc.id);
          var dDiff = Math.round((dCounted - dBal) * 100) / 100;
          var dCls = dDiff < 0 ? ' neg' : (dDiff > 0 ? ' pos' : ' ok');
          var dLbl = dDiff < 0 ? 'الفرق ناقص' : (dDiff > 0 ? 'الفرق زايد' : 'الفرق');
          var dStrip = dDiff < 0
            ? '<div class="cash-diff-strip neg"><span>مش مسجّل</span><span>' + U.money(Math.abs(dDiff)) + '</span></div>'
            : dDiff > 0
              ? '<div class="cash-diff-strip pos"><span>زيادة مش مسجّلة</span><span>' + U.money(dDiff) + '</span></div>'
              : '<div class="cash-diff-strip ok"><span>مطابق — مفيش فرق</span><span>' + U.money(0) + '</span></div>';
          diffBlock =
            '<div class="cash-diff" data-cash-diff>' +
              '<div class="cd-cell"><div class="cd-l">عدّيت</div><div class="cd-v">' + U.money(dCounted, { bare: true }) + '</div></div>' +
              '<div class="cd-cell"><div class="cd-l">الخزنة</div><div class="cd-v">' + U.money(dBal, { bare: true }) + '</div></div>' +
              '<div class="cd-cell cd-diff' + dCls + '"><div class="cd-l">' + dLbl + '</div><div class="cd-v">' + U.money(Math.abs(dDiff), { bare: true }) + '</div></div>' +
            '</div>' + dStrip;
        }
      }

      /* كارت الكاش: صغير زي الباقي، والسهم بيفتح التفصيل في بوب-أوفر (مش جوه الكارت) */
      if (pAcc && accs.length) kpis +=
        '<div class="kpi cash kpi-cash">' +
          '<div class="cash-top">' +
            '<span class="kpi-lbl">إجمالي الكاش</span>' +
            '<span class="cash-tools">' +
              '<button type="button" class="cash-chev" data-cash-pop aria-haspopup="dialog" aria-expanded="false" aria-label="تفاصيل الأرصدة" title="تفاصيل الأرصدة">' + U.icon('down', 14) + '</button>' +
            '</span>' +
          '</div>' +
          '<div class="kpi-val' + (totalCash < 0 ? ' neg' : '') + '">' + U.money(totalCash) + '</div>' +
          '<div class="cash-sub2">منهم ' + U.money(handCash, { bare: true }) + ' كاش في إيدك</div>' +
          diffBlock +
          oweLine +
        '</div>';
      if (kpis) html += '<div class="grid kpis" style="margin-bottom:16px">' + kpis + '</div>';

      /* مفيش حسابات: كارت صغير فيه الخطوة الجاية (بدل الكارت الأخضر الكبير) */
      if (pAcc && !accs.length) {
        html += '<div class="card card-pad" style="margin-bottom:16px">' +
          VH.empty({
            icon: 'wallet', title: 'مفيش حسابات لسه',
            text: 'ضيف خزنة الكاش أو حساب بنك وحدد رصيده الافتتاحي — وهتشوف إجمالي الكاش فوق مع كروت الشهر.',
            action: VH.can('add_txn') ? '<button class="btn btn-sm btn-primary" data-add-cash>ضيف خزنة الكاش</button>' : ''
          }) + '</div>';
      }

      /* الرسوم */
      var donutCard = '', barsCard = '';

      if (pExp) {
        var cats = M.rollupMain('expense', m).filter(function (r) { return r.total > 0; }).slice(0, 6).map(function (r) {
          return { id: r.id, name: r.name, color: r.color, amount: r.total, items: r.items.filter(function (i) { return i.amount > 0; }) };
        });
        donutCard = '<div class="card">' +
          VH.cardHead('المصروف على إيه؟', U.monthLabel(m) + (day ? ' · الشهر كله' : ''), VH.can('reports') ? '<button class="btn btn-sm btn-ghost" data-goto="reports">التقارير</button>' : '') +
          '<div class="card-pad">' +
          (cats.length
            ? '<div class="donut-wrap">' + Charts.donut(cats, { centerLabel: 'مصروف الشهر' }) +
            '<div class="legend grow">' + cats.map(function (c) {
              var open = VH.catOpen(c.id);
              return '<div class="legend-item">' +
                (c.items.length ? VH.chev(c.id, open) : '<span style="width:22px;display:inline-block"></span>') +
                '<span class="cat-dot" style="background:' + c.color + '"></span>' +
                '<span class="lg-name">' + U.esc(c.name) + '</span>' +
                '<span class="lg-val">' + U.money(c.amount) + '</span>' +
                '<span class="small muted" style="width:38px;text-align:left">' + Math.round(U.pct(c.amount, s.expense)) + '%</span></div>' +
                (c.items.length && open
                  ? '<div class="legend-sub">' + c.items.map(function (i) {
                      return '<span>' + U.esc(i.name) + ' <b>' + U.money(i.amount) + '</b></span>';
                    }).join('') + '</div>'
                  : '');
            }).join('') + '</div></div>'
            : VH.empty({ icon: 'chart', title: 'مفيش مصاريف الشهر ده', text: 'سجّل أول حركة وهتلاقي هنا توزيع مصروفك على الفئات.' })) +
          '</div></div>';
      }

      if (pExp || pInc) {
        var series = M.monthlySeries(6).map(function (x) {
          return { label: U.monthLabel(x.key, true), income: pInc ? x.income : 0, expense: pExp ? x.expense : 0 };
        });
        var hasBars = series.some(function (x) { return x.income || x.expense; });
        barsCard = '<div class="card">' +
          VH.cardHead(pInc ? 'دخل الشهر ومصاريف الشهر' : 'مصاريف الشهر',
            (pInc ? 'أخضر: دخل الشهر · ' : '') + 'أحمر: مصاريف الشهر') +
          '<div class="card-pad">' + (hasBars
            ? Charts.bars(series, { incomeColor: 'var(--brand-ink)', expenseColor: 'var(--legend-expense)', incomeLabel: 'دخل الشهر', expenseLabel: 'مصاريف الشهر' }) + '<div class="bars-legend" style="justify-content:center;margin-top:6px">' +
            (pInc ? '<span style="color:var(--brand-ink)"><i style="background:var(--brand-ink)"></i>دخل الشهر</span>' : '') +
            (pExp ? '<span style="color:var(--legend-expense)"><i style="background:var(--legend-expense)"></i>مصاريف الشهر</span>' : '') + '</div>'
            : VH.empty({ icon: 'chart', title: 'لسه مفيش أرقام', text: 'أول ما تسجل حركات، هنا هتشوف مقارنة الدخل والمصروف على 6 شهور.' })) +
          '</div></div>';
      }

      if (donutCard || barsCard) {
        html += '<div class="grid g-2" style="margin-bottom:16px">' + donutCard + barsCard + '</div>';
      }

      /* الحركات + الوضع المالي */
      var recent = M.db.transactions.slice(0, 7);
      var recentCard = '<div class="card">' +
        VH.cardHead('آخر الحركات', 'أحدث 7 حركات مسجلة', '<button class="btn btn-sm btn-ghost" data-goto="transactions">كل الحركات</button>') +
        '<div class="list">' +
        (recent.length ? recent.map(function (tx) { return VH.txnRow(tx); }).join('')
          : VH.empty({ icon: 'receipt', title: 'لسه مفيش حركات', text: VH.can('add_txn') ? 'ابدأ بإضافة أول مصروف أو دخل.' : 'مفيش حركات مسجلة لحد دلوقتي.', action: VH.can('add_txn') ? '<button class="btn btn-primary btn-sm" data-goto="add">＋ إضافة حركة</button>' : '' })) +
        '</div></div>';

      var side = '';

      if (pCards) {
        var dues = M.cardsOrdered().map(function (c) {
          var due = U.nextDayOfMonth(c.dueDay);
          return { card: c, due: due, days: U.daysBetween(U.todayISO(), due), used: M.cardUsed(c.id), min: M.cardMinPayment(c.id) };
        }).sort(function (a, b) { return a.days - b.days; }).slice(0, 3);

        side += '<div class="card">' +
          VH.cardHead('استحقاقات الكروت', 'أقرب مواعيد سداد') +
          '<div class="list">' +
          (dues.length ? dues.map(function (d) {
            var cls = d.days <= 3 ? 'now' : d.days <= 7 ? 'soon' : '';
            var lbl = d.days === 0 ? 'النهاردة' : 'باقي ' + d.days + ' يوم';
            return '<div class="list-row" style="padding:11px 20px">' +
              '<div class="list-ico" style="background:' + (d.card.color || '#5b45a8') + '1a;color:' + (d.card.color || '#5b45a8') + '">' + U.icon('card', 16) + '</div>' +
              '<div class="list-main"><div class="list-t">' + U.esc(d.card.name) + '</div>' +
              '<div class="list-s">سداد ' + U.fmtDate(d.due) + (d.min ? ' · أقل مبلغ ' + U.money(d.min) : '') + '</div></div>' +
              '<span class="due-chip ' + cls + '">' + lbl + '</span></div>';
          }).join('')
            : VH.empty({ icon: 'card', title: 'مفيش كروت مسجلة', text: VH.can('edit_cards') ? 'ضيف كروتك عشان تتابع مواعيد السداد.' : 'مفيش كروت مسجلة.', action: VH.can('edit_cards') ? '<button class="btn btn-sm" data-goto="cards">الكروت</button>' : '' })) +
          '</div></div>';
      }

      if (pLoan && !pAcc) {
        var recv = M.receivables();
        side += '<div class="card">' + VH.cardHead('مستحق عند آخرين', 'فلوس حد مدينك بيها') +
          (recv.length ? '<div class="duo-total">' +
            '<div class="dt"><span class="dt-lbl">مستحق عند آخرين</span><b>' + U.money(recv.reduce(function (s2, r2) { return s2 + U.num(r2.remaining); }, 0)) + '</b></div>' +
            '<div class="dt pay"><span class="dt-lbl">مستحق عليّا</span><b>' + U.money(recv.reduce(function (s2, r2) { return s2 + U.num(r2.credit); }, 0)) + '</b></div>' +
            '</div>' : '') +
          '<div class="list">' + (recv.length ? recv.map(function (r) {
            var open = !!(window.__openParty && window.__openParty[r.name]);
            var rows = (r.byItem || []);
            return '<div class="list-row" style="padding:11px 20px"><div class="list-ico info">' + VH.initial(r.name) + '</div>' +
              '<div class="list-main"><div class="list-t">' + U.esc(r.name) + '</div>' +
              '<div class="list-s">إجمالي ' + U.money(r.owed) + ' · اتحصّل ' + U.money(r.collected) + '</div></div>' +
              '<div class="row" style="gap:6px;align-items:center">' +
              '<div class="list-amt t-info"' + (r.credit > 0 ? ' style="color:var(--expense)"' : '') + '>' + U.money(r.credit > 0 ? r.credit : r.remaining) + (r.credit > 0 ? ' <span class="small muted">ليه عندك</span>' : '') + '</div>' +
              (rows.length ? '<button type="button" class="chev' + (open ? ' open' : '') + '" data-toggle-party="' + U.esc(r.name) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="بنود ' + U.esc(r.name) + '">' + U.icon('down', 14) + '</button>' : '') +
              '</div></div>' +
              (open ? '<div style="padding:0 20px 10px 20px">' + rows.map(function (it) {
                return '<div class="row-between" style="gap:10px;padding:3px 0;font-size:12.5px">' +
                  '<span class="muted">' + U.esc(it.name || 'بدون بند') + '</span>' +
                  '<b class="' + (it.remaining > 0 ? '' : 'muted') + '">' + U.money(it.remaining) + '</b></div>';
              }).join('') +
              (VH.can('add_txn') && VH.can('edit_txn') ? '<div class="row" style="gap:6px;margin-top:6px"><button class="btn btn-sm btn-ghost" data-collect-party="' + U.esc(r.name) + '">تحصيل من ' + U.esc(r.name) + '</button></div>' : '') +
              '</div>' : '');
          }).join('') : VH.empty({ icon: 'user', title: 'مفيش مستحقات', text: 'لما تسجل حركة لطرف تالت هتظهر هنا.' })) + '</div></div>';
      }

      html += side
        ? '<div class="grid g-2-1">' + recentCard + '<div class="stack">' + side + '</div></div>'
        : recentCard;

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
        var r = cashBtn.closest('.kpi').getBoundingClientRect();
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

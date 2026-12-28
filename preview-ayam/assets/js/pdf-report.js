/* بناء صفحات تقرير PDF نصية (RTL) — تستخدم PDFTEXT */
(function () {
  'use strict';
  var U = window.U;
  var T = window.PDFTEXT;

  var W = 595.28, H = 841.89, M = 36, CW = W - M * 2;
  var C_INK = [0.12, 0.16, 0.15], C_MUTED = [0.42, 0.48, 0.46], C_BRAND = [0.055, 0.486, 0.42];
  var C_INCOME = [0.055, 0.486, 0.42], C_EXPENSE = [0.812, 0.29, 0.29];
  var C_LINE = [0.85, 0.89, 0.87], C_ZEBRA = [0.957, 0.973, 0.968], C_WHITE = [1, 1, 1];

  function money(v) {
    var n = U.num(v), neg = n < 0, a = Math.abs(n);
    var s = (Math.abs(a - Math.round(a)) > 0.004)
      ? a.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      : String(Math.round(a)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '\u2212' : '') + s + '\u00A0' + (U.CURRENCY || 'ج.م');
  }
  function dmy(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso || ''); }
  function stamp() {
    var d = new Date();
    var hh = d.getHours(), mm = d.getMinutes();
    return dmy(U.isoOf(d)) + ' — ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function fetchFont(url) {
    return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
  }

  function build(r) {
    return Promise.all([
      fetchFont('assets/fonts/Cairo-400.ttf'),
      fetchFont('assets/fonts/Cairo-700.ttf')
    ]).then(function (fonts) {
      var b = new T.Builder({ '400': fonts[0], '700': fonts[1] });
      var y = 0;

      function newPage(withHeader) {
        b.newPage();
        if (withHeader) {
          b.textRight('مصاريفي — تقرير', '700', 15, W - M, M + 4, C_BRAND);
          b.textRight(r.rangeLabel + ' · ' + stamp(), '400', 8, W - M, M + 18, C_MUTED);
          b.line(M, M + 26, W - M, M + 26, 0.8, C_LINE);
          y = M + 44;
        } else {
          b.textRight('مصاريفي — تقرير', '700', 10, W - M, M + 2, C_BRAND);
          y = M + 18;
        }
      }
      function ensure(h) { if (y + h > H - M - 18) newPage(false); }

      function sectionTitle(text) {
        ensure(34);
        b.textRight(text, '700', 12, W - M, y + 10, C_INK);
        b.line(W - M - 34, y + 16, W - M, y + 16, 1.6, C_BRAND);
        y += 26;
      }

      function kv(label, value, opts) {
        opts = opts || {};
        ensure(16);
        b.textRight(label, opts.bold ? '700' : '400', 9, W - M, y + 9, C_INK);
        b.text(value, '400', 9, M, y + 9, C_INK, 'ltr');
        if (opts.rule !== false) b.line(M, y + 13, W - M, y + 13, 0.4, C_LINE);
        y += 16;
      }

      /* جدول: cols = [{t, w, dir}] — الأعمدة من اليمين للشمال */
      function table(cols, rows, opts) {
        opts = opts || {};
        var totalFrac = U.sum(cols, function (c) { return c.w; });
        var widths = cols.map(function (c) { return (c.w / totalFrac) * CW; });
        var xs = [], acc = W - M;
        widths.forEach(function (w) { xs.push(acc - w); acc -= w; });

        function drawHeader() {
          ensure(20);
          b.rect(M, y, CW, 16, C_BRAND);
          cols.forEach(function (c, i) {
            b.textRight(c.t, '700', 8, xs[i] + widths[i] - 4, y + 11, C_WHITE);
          });
          y += 16;
        }
        drawHeader();
        if (!rows.length) {
          ensure(16);
          b.textRight(opts.empty || 'مفيش بيانات', '400', 8.5, W - M - 4, y + 11, C_MUTED);
          y += 16;
        }
        rows.forEach(function (row, ri) {
          var lines = [], maxLines = 1;
          cols.forEach(function (c, i) {
            var val = row[i] === undefined || row[i] === null ? '' : String(row[i]);
            var dir = c.dir || (c.money ? 'ltr' : 'rtl');
            var ls = T.wrap(val, row.bold ? '700' : '400', 8.5, widths[i] - 8, dir);
            lines.push({ ls: ls, dir: dir });
            if (ls.length > maxLines) maxLines = ls.length;
          });
          var rowH = maxLines * 10.5 + 4;
          if (y + rowH > H - M - 18) { newPage(false); drawHeader(); }
          if (ri % 2 === 1) b.rect(M, y, CW, rowH, C_ZEBRA);
          cols.forEach(function (c, i) {
            lines[i].ls.forEach(function (ln, li) {
              var by = y + 10 + li * 10.5;
              b.textRight(ln, row.bold ? '700' : '400', 8.5, xs[i] + widths[i] - 4, by, C_INK, lines[i].dir);
            });
          });
          y += rowH;
        });
        y += 8;
      }

      function chart(data) {
        var h = 150, padB = 18, padT = 16;
        ensure(h + 30);
        var top = y + padT, ih = h - padT - padB;
        var max = 1;
        data.forEach(function (d) { max = Math.max(max, d.income, d.expense); });
        max = max * 1.12;
        for (var g = 0; g <= 3; g++) {
          var gy = top + ih - (ih * g / 3);
          b.line(M, gy, W - M, gy, 0.4, C_LINE);
        }
        var n = Math.max(1, data.length), slot = CW / n, bw = Math.min(16, slot * 0.26);
        data.forEach(function (d, i) {
          var cx = W - M - slot * i - slot / 2;
          var hi = (d.income / max) * ih, he = (d.expense / max) * ih;
          b.rect(cx + 1, top + ih - hi, bw, Math.max(1, hi), C_INCOME);
          b.rect(cx - bw - 1, top + ih - he, bw, Math.max(1, he), C_EXPENSE);
          b.textCenter(d.label, '400', 7, cx, top + ih + 11, C_MUTED);
        });
        b.line(M, top + ih, W - M, top + ih, 0.8, C_LINE);
        var lx = W - M - 60;
        b.rect(lx, y + 2, 6, 6, C_INCOME);
        b.textRight('دخل الشهر', '400', 7.5, lx - 4, y + 8, C_MUTED);
        b.rect(lx - 62, y + 2, 6, 6, C_EXPENSE);
        b.textRight('مصاريف الشهر', '400', 7.5, lx - 66, y + 8, C_MUTED);
        y += h + 6;
      }

      /* ---------- الصفحات ---------- */
      newPage(true);
      var SEC = r.sel.sections;

      if (SEC.months) {
        sectionTitle('ملخص الشهور');
        var rows = r.summary.map(function (x) {
          return [x.label, money(x.income), money(x.expense), money(x.net), String(x.count)];
        });
        rows.push(['الإجمالي', money(r.totalIncome), money(r.totalExpense), money(r.totalNet), String(r.totalCount)]);
        var marked = rows.map(function (row, i) {
          var o = row.slice();
          if (i === rows.length - 1) o.bold = 1;
          return o;
        });
        table([{ t: 'الشهر', w: 1 }, { t: 'دخل الشهر', w: 1.1, money: 1 }, { t: 'مصاريف الشهر', w: 1.1, money: 1 }, { t: 'الصافي', w: 1.1, money: 1 }, { t: 'عدد الحركات', w: 0.9 }], marked);
      }

      if (SEC.chart) {
        sectionTitle('الرسم البياني');
        chart(r.chart);
      }

      if (SEC.balances) {
        sectionTitle('الأرصدة — آخر الفترة');
        r.balances.forEach(function (x) { kv(x[0], money(x[1]), { bold: x[0] === 'صافي القيمة' }); });
        y += 4;
        kv('دخل الفترة', money(r.totalIncome));
        kv('مصاريف الفترة', money(r.totalExpense));
        kv('صافي الفترة', money(r.totalNet), { bold: true });
        y += 8;
      }

      if (SEC.accounts) {
        sectionTitle('الحسابات والكروت والمحافظ');
        table([{ t: 'الحساب', w: 1.5 }, { t: 'النوع', w: 0.9 }, { t: 'الرصيد الافتتاحي', w: 1.1, money: 1 }, { t: 'الرصيد آخر الفترة', w: 1.1, money: 1 }],
          r.accounts.map(function (a) { return [a.name, a.kind, money(a.opening), money(a.balance)]; }), { empty: 'مفيش حسابات' });
        if (r.cards.length) {
          table([{ t: 'الكارت', w: 1.5 }, { t: 'الحد', w: 1, money: 1 }, { t: 'المستخدم', w: 1, money: 1 }, { t: 'المتاح', w: 1, money: 1 }],
            r.cards.map(function (c) { return [c.name, money(c.limit), money(c.used), money(c.avail)]; }));
        }
      }

      if (SEC.cats) {
        sectionTitle('التصنيفات — مصاريف');
        var catRows = [];
        r.cats.forEach(function (c) {
          catRows.push([c.name, money(c.total), Math.round(U.pct(c.total, r.expenseTotal)) + '%']);
          c.items.forEach(function (k) { catRows.push(['   ' + k.name, money(k.amount), Math.round(U.pct(k.amount, r.expenseTotal)) + '%']); });
        });
        if (r.catsUnassigned > 0) catRows.push(['بدون تصنيف', money(r.catsUnassigned), Math.round(U.pct(r.catsUnassigned, r.expenseTotal)) + '%']);
        catRows.push(['إجمالي المصاريف', money(r.expenseTotal), '100%']);
        catRows[catRows.length - 1].bold = 1;
        table([{ t: 'التصنيف', w: 2 }, { t: 'المصروف', w: 1.2, money: 1 }, { t: 'النسبة', w: 0.7 }], catRows, { empty: 'مفيش مصاريف في الفترة دي' });

        sectionTitle('التصنيفات — دخل');
        var incRows = [];
        r.incomeCats.forEach(function (c) {
          incRows.push([c.name, money(c.total), Math.round(U.pct(c.total, r.incomeTotal)) + '%']);
          c.items.forEach(function (k) { incRows.push(['   ' + k.name, money(k.amount), Math.round(U.pct(k.amount, r.incomeTotal)) + '%']); });
        });
        if (r.incomeUnassigned > 0) incRows.push(['بدون تصنيف', money(r.incomeUnassigned), Math.round(U.pct(r.incomeUnassigned, r.incomeTotal)) + '%']);
        incRows.push(['إجمالي الدخل', money(r.incomeTotal), '100%']);
        incRows[incRows.length - 1].bold = 1;
        table([{ t: 'التصنيف', w: 2 }, { t: 'الدخل', w: 1.2, money: 1 }, { t: 'النسبة', w: 0.7 }], incRows, { empty: 'مفيش دخل في الفترة دي' });
      }

      if (SEC.budget) {
        sectionTitle('الميزانية');
        var bRows = r.budget.map(function (x) { return [x.name, money(x.monthly), money(x.period), money(x.spent), money(x.left)]; });
        if (bRows.length) {
          bRows.push(['الإجمالي',
            money(U.sum(r.budget, function (x) { return x.monthly; })),
            money(U.sum(r.budget, function (x) { return x.period; })),
            money(U.sum(r.budget, function (x) { return x.spent; })),
            money(U.sum(r.budget, function (x) { return x.left; }))]);
          bRows[bRows.length - 1].bold = 1;
        }
        table([{ t: 'التصنيف', w: 1.5 }, { t: 'الشهرية', w: 1, money: 1 }, { t: 'ميزانية الفترة', w: 1.1, money: 1 }, { t: 'المصروف', w: 1, money: 1 }, { t: 'الباقي', w: 1, money: 1 }], bRows, { empty: 'مفيش ميزانية متحددة' });
      }

      if (SEC.parties) {
        sectionTitle('الأطراف');
        table([{ t: 'الطرف', w: 1.4 }, { t: 'الإجمالي', w: 1, money: 1 }, { t: 'اتحصّل', w: 1, money: 1 }, { t: 'الباقي', w: 1, money: 1 }],
          r.parties.map(function (x) { return [x.name, money(x.owed), money(x.collected), money(x.remaining)]; }), { empty: 'مفيش مستحقات' });
      }

      if (SEC.txn) {
        sectionTitle('الحركات');
        table([
          { t: 'التاريخ', w: 0.75, dir: 'ltr' }, { t: 'النوع', w: 0.7 }, { t: 'التصنيف', w: 0.95 },
          { t: 'الجهة/الحساب', w: 1.15 }, { t: 'الملاحظة', w: 1.8 }, { t: 'المبلغ', w: 0.95, dir: 'ltr' }
        ], r.txns.map(function (t) {
          return [dmy(t.date), t.type, t.cat, t.source, t.note + (t.party ? ' · ' + t.party : ''), money(t.amount)];
        }), { empty: 'مفيش حركات في الفترة دي' });
        y += 2;
        kv('إجمالي دخل الفترة', money(r.totalIncome));
        kv('إجمالي مصاريف الفترة', money(r.totalExpense));
        kv('الصافي', money(r.totalNet), { bold: true });
      }

      /* فوتر بترقيم الصفحات */
      var total = b.pages.length;
      b.pages.forEach(function (ops, i) {
        var t = 'صفحة ' + (i + 1) + ' من ' + total;
        var g = T.shape(t, '400', 'rtl');
        var w = 0;
        g.forEach(function (x) { w += x.w; });
        w = w * 7.5 / 1000;
        var xx = (W - w) / 2;
        var hex = '';
        g.forEach(function (gl) {
          hex += ('000' + gl.gid.toString(16).toUpperCase()).slice(-4);
          if (b.tounicode['400'][gl.gid] === undefined) b.tounicode['400'][gl.gid] = gl.uni;
        });
        ops.push('BT 0.42 0.48 0.46 rg /F1 7.5 Tf 1 0 0 1 ' + (Math.round(xx * 100) / 100) + ' 24 Tm <' + hex + '> Tj ET');
      });

      return b.output();
    });
  }

  window.PDFREPORT = { build: build, money: money };
})();

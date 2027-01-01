/* التصدير: Excel (.xlsx) و PDF — كله في المتصفح، من غير أي مكتبة خارجية ولا سيرفر */
(function () {
  'use strict';
  var U = window.U, M = window.M;

  /* ============================ أدوات ============================ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dim(key) { var p = String(key).split('-'); return new Date(+p[0], +p[1], 0).getDate(); }
  function monthStart(key) { return key + '-01'; }
  function monthEnd(key) { return key + '-' + pad2(dim(key)); }
  function monthKeys(a, b) {
    var out = [], k = a, g = 0;
    while (k <= b && g++ < 600) { out.push(k); k = U.shiftMonth(k, 1); }
    return out;
  }
  function monthsInDates(a, b) {
    var out = [], k = U.monthOf(a), last = U.monthOf(b), g = 0;
    while (k <= last && g++ < 600) { out.push(k); k = U.shiftMonth(k, 1); }
    return out;
  }
  function fnum(v) {
    var n = U.num(v), neg = n < 0, a = Math.abs(n);
    var s = (Math.abs(a - Math.round(a)) > 0.004)
      ? a.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      : String(Math.round(a)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function money(v) { return fnum(v) + ' ' + (U.CURRENCY || 'ج.م'); }
  function dmy(iso) { var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso || ''); }
  function nowStamp() {
    var d = new Date();
    return dmy(U.isoOf(d)) + ' — ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  var TYPE_LABEL = { expense: 'مصروف', income: 'دخل', loan: 'سلفة', transfer: 'تحويل', cardpay: 'سداد كارت', collect: 'تحصيل' };
  var KIND_LABEL = { cash: 'كاش', bank: 'حساب بنكي', wallet: 'محفظة' };

  var SECTIONS = [
    ['months', 'ملخص الشهور'],
    ['txn', 'الحركات'],
    ['balances', 'الأرصدة'],
    ['accounts', 'الحسابات والكروت والمحافظ'],
    ['cats', 'التصنيفات'],
    ['budget', 'الميزانية'],
    ['parties', 'الأطراف'],
    ['chart', 'الرسم البياني']
  ];

  /* ============================ أرصدة آخر الفترة ============================ */
  /* كل الحسابات دي بتحسب الرصيد لحد تاريخ معيّن (آخر الفترة المختارة)، مش رصيد النهارده */
  function accBalAt(a, to) {
    var b = U.num(a.opening);
    M.db.transactions.forEach(function (t) {
      if (String(t.date) > to) return;
      var amt = U.num(t.amount);
      if (t.type === 'income' && t.accountId === a.id) b += amt;
      else if (t.type === 'collect' && t.accountId === a.id) b += amt;
      else if (t.type === 'expense' && t.payKind === 'account' && t.accountId === a.id) b -= amt;
      else if (t.type === 'loan' && t.payKind !== 'card' && t.accountId === a.id) b -= amt;
      else if (t.type === 'transfer') {
        if (t.accountId === a.id) b -= amt;
        if (t.toAccountId === a.id) b += amt;
      } else if (t.type === 'cardpay' && t.accountId === a.id) b -= amt;
    });
    return b;
  }
  function cardUsedAt(id, to) {
    var used = 0;
    M.db.transactions.forEach(function (t) {
      if (String(t.date) > to) return;
      if (t.type === 'expense' && t.payKind === 'card' && t.cardId === id) used += U.num(t.amount);
      else if (t.type === 'loan' && t.payKind === 'card' && t.cardId === id) used += U.num(t.amount);
      else if (t.type === 'cardpay' && t.toCardId === id) used -= U.num(t.amount);
    });
    return Math.max(0, used);
  }
  function receivablesAt(to) {
    var map = {}, collected = {};
    M.db.transactions.forEach(function (t) {
      if (t.type === 'collect' && t.refTxnId && String(t.date) <= to) {
        collected[t.refTxnId] = (collected[t.refTxnId] || 0) + U.num(t.amount);
      }
    });
    M.db.transactions.forEach(function (t) {
      if (String(t.date) > to) return;
      var owed = 0;
      if (t.type === 'loan') owed = U.num(t.amount);
      else if (t.type === 'expense' && t.thirdParty) owed = U.num(t.thirdParty.owed);
      else return;
      if (!owed) return;
      var n = (t.thirdParty && t.thirdParty.name) || 'طرف تالت';
      var e = map[n] || (map[n] = { name: n, owed: 0, collected: 0, remaining: 0 });
      e.owed += owed;
      e.collected += collected[t.id] || 0;
    });
    return Object.keys(map).map(function (k) {
      map[k].remaining = Math.max(0, map[k].owed - map[k].collected);
      return map[k];
    }).sort(function (a, b) { return b.remaining - a.remaining; });
  }
  function totalsAt(to) {
    var cash = 0, banks = 0, wallets = 0;
    (M.db.accounts || []).forEach(function (a) {
      var b = accBalAt(a, to);
      if (a.kind === 'cash') cash += b;
      else if (a.kind === 'wallet') wallets += b;
      else banks += b;
    });
    var cardsDue = U.sum(M.db.cards || [], function (c) { return cardUsedAt(c.id, to); });
    var recv = U.sum(receivablesAt(to), function (x) { return x.remaining; });
    return {
      cash: cash, banks: banks, wallets: wallets,
      accountsTotal: cash + banks + wallets,
      cardsDue: cardsDue, receivable: recv,
      netWorth: cash + banks + wallets - cardsDue + recv
    };
  }

  /* ============================ بيانات التقرير ============================ */
  function build(sel) {
    var from, to, months, rangeLabel;
    if (sel.mode === 'custom') {
      from = sel.fromDate; to = sel.toDate;
      months = monthsInDates(from, to);
      rangeLabel = 'من ' + dmy(from) + ' إلى ' + dmy(to);
    } else {
      from = monthStart(sel.fromMonth); to = monthEnd(sel.toMonth);
      months = monthKeys(sel.fromMonth, sel.toMonth);
      rangeLabel = (sel.fromMonth === sel.toMonth)
        ? U.monthLabel(sel.fromMonth)
        : 'من ' + U.monthLabel(sel.fromMonth) + ' إلى ' + U.monthLabel(sel.toMonth);
    }

    var r = { sel: sel, from: from, to: to, months: months, rangeLabel: rangeLabel };

    r.summary = months.map(function (k) {
      var s = M.monthStats(k);
      return { key: k, label: U.monthLabel(k), income: s.income, expense: s.expense, net: s.net, count: s.count };
    });
    r.totalIncome = U.sum(r.summary, function (x) { return x.income; });
    r.totalExpense = U.sum(r.summary, function (x) { return x.expense; });
    r.totalNet = r.totalIncome - r.totalExpense;
    r.totalCount = U.sum(r.summary, function (x) { return x.count; });

    var raw = (M.db.transactions || []).filter(function (t) { return t.date >= from && t.date <= to; });
    raw = raw.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });

    r.txns = raw.map(function (t) {
      var cat = M.category(t.categoryId);
      var rem = M.remainingOf(t);
      return {
        date: t.date,
        type: TYPE_LABEL[t.type] || t.type,
        cat: cat ? cat.name : '',
        source: M.txnSourceName(t),
        note: t.note || '',
        amount: U.num(t.amount),
        stmt: (t.payKind === 'card') ? (t.stmtNext ? 'الكشف الجاي' : 'تلقائي') : '',
        party: (t.thirdParty && t.thirdParty.name) ? (t.thirdParty.name + (rem > 0 ? ' (باقي ' + money(rem) + ')' : '')) : ''
      };
    });

    var tot = totalsAt(to);
    r.totals = tot;
    r.balances = [
      ['كاش', tot.cash],
      ['حسابات بنكية', tot.banks],
      ['محافظ', tot.wallets],
      ['إجمالي الحسابات', tot.accountsTotal],
      ['مستحق على الكروت', tot.cardsDue],
      ['مستحق عند آخرين', tot.receivable],
      ['صافي القيمة', tot.netWorth]
    ];

    r.accounts = (M.db.accounts || []).map(function (a) {
      return { name: a.name, kind: KIND_LABEL[a.kind] || a.kind || '', opening: U.num(a.opening), balance: accBalAt(a, to) };
    });
    r.cards = (M.db.cards || []).map(function (c) {
      var used = cardUsedAt(c.id, to);
      return { name: c.name, limit: U.num(c.limit), used: used, avail: Math.max(0, U.num(c.limit) - used) };
    });

    /* التصنيفات: مصاريف الفترة (المبلغ الشخصي — اللي على طرف تالت مش محسوب) */
    var byCat = {}, catTotal = 0;
    raw.forEach(function (t) {
      if (t.type !== 'expense') return;
      var p = M.personalAmount(t);
      if (!p) return;
      byCat[t.categoryId] = (byCat[t.categoryId] || 0) + p;
      catTotal += p;
    });
    r.expenseTotal = catTotal;

    /* الدخل حسب التصنيف كمان (مش المصاريف بس) */
    var byIncome = {}, incomeTotal = 0;
    raw.forEach(function (t) {
      if (t.type !== 'income') return;
      var amt = U.num(t.amount);
      if (!amt) return;
      byIncome[t.categoryId] = (byIncome[t.categoryId] || 0) + amt;
      incomeTotal += amt;
    });
    r.incomeTotal = incomeTotal;
    var incomeUsed = 0;
    r.incomeCats = M.mainCats('income').map(function (m) {
      var items = M.childrenOf(m.id).map(function (k) {
        return { name: k.name, amount: byIncome[k.id] || 0 };
      }).filter(function (k) { return k.amount > 0; });
      var own = byIncome[m.id] || 0;
      var total = own + U.sum(items, function (k) { return k.amount; });
      incomeUsed += total;
      return { name: m.name, own: own, items: items, total: total };
    }).filter(function (c) { return c.total > 0; }).sort(function (a, b) { return b.total - a.total; });
    r.incomeUnassigned = Math.max(0, incomeTotal - incomeUsed);

    var used = 0;
    r.cats = M.mainCats('expense').map(function (m) {
      var items = M.childrenOf(m.id).map(function (k) {
        return { name: k.name, amount: byCat[k.id] || 0 };
      }).filter(function (k) { return k.amount > 0; });
      var own = byCat[m.id] || 0;
      var total = own + U.sum(items, function (k) { return k.amount; });
      used += total;
      return { name: m.name, own: own, items: items, total: total };
    }).filter(function (c) { return c.total > 0; }).sort(function (a, b) { return b.total - a.total; });
    r.catsUnassigned = Math.max(0, catTotal - used);

    var nMonths = months.length || 1;
    r.budget = M.mainCats('expense').map(function (m) {
      var kids = M.childrenOf(m.id);
      /* «بند رئيسي» (سقف الصنف نفسه) + سقوف بنوده */
      var monthly = U.num(M.budgetFor(m.id)) + U.sum(kids, function (k) { return M.budgetFor(k.id); });
      if (!monthly) return null;
      var spent = (byCat[m.id] || 0) + U.sum(kids, function (k) { return byCat[k.id] || 0; });
      return { name: m.name, monthly: monthly, period: monthly * nMonths, spent: spent, left: monthly * nMonths - spent };
    }).filter(Boolean);
    r.budgetMonths = nMonths;

    r.parties = receivablesAt(to).map(function (x) {
      return { name: x.name, owed: x.owed, collected: x.collected, remaining: x.remaining };
    });

    r.chart = r.summary.map(function (x) { return { label: U.monthLabel(x.key), income: x.income, expense: x.expense }; });
    return r;
  }

  /* ============================ ZIP (تخزين بدون ضغط) ============================ */
  var CRC_TABLE = (function () {
    var t = [], c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  function zipStore(files) {
    var chunks = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    var d = new Date();
    var dtime = ((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF;
    var ddate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(function (f) {
      var name = utf8(f.name), crc = crc32(f.data);
      var local = [].concat([0x50, 0x4b, 0x03, 0x04], u16(20), u16(0x0800), u16(0), u16(dtime), u16(ddate),
        u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0));
      chunks.push(new Uint8Array(local), name, f.data);
      central.push({ name: name, crc: crc, size: f.data.length, off: offset });
      offset += local.length + name.length + f.data.length;
    });
    var cdStart = offset, cd = [];
    central.forEach(function (c) {
      var h = [].concat([0x50, 0x4b, 0x01, 0x02], u16(20), u16(20), u16(0x0800), u16(0), u16(dtime), u16(ddate),
        u32(c.crc), u32(c.size), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.off));
      cd.push(new Uint8Array(h), c.name);
      offset += h.length + c.name.length;
    });
    var end = [].concat([0x50, 0x4b, 0x05, 0x06], u16(0), u16(0), u16(central.length), u16(central.length),
      u32(offset - cdStart), u32(cdStart), u16(0));
    var all = chunks.concat(cd, [new Uint8Array(end)]);
    var total = all.reduce(function (s, a) { return s + a.length; }, 0);
    var out = new Uint8Array(total), p = 0;
    all.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  /* ============================ XLSX ============================ */
  /* أنماط الخلايا: 0 عادي، 1 هيدر، 2 رقم، 3 عريض، 4 رقم عريض، 5 عنوان، 6 رمادي، 7 هيدر فرعي، 8 رقم رمادي */
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;−#,##0.00"/></numFmts>' +
    '<fonts count="5">' +
    '<font><sz val="11"/><color rgb="FF1F2A27"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="14"/><color rgb="FF0E7C6B"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1F2A27"/><name val="Calibri"/></font>' +
    '<font><sz val="11"/><color rgb="FF6B7A75"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0E7C6B"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2"><border/><border><bottom style="thin"><color rgb="FFCFE0DB"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="10">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="164" fontId="3" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="164" fontId="4" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>' +
    '<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  function colRef(i) {
    var s = '', n = i + 1;
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  /* خلية: نص {v:'..',s:0} أو رقم {v:12.5,n:1,s:2} */
  function C(v, s) { return { v: v, s: s || 0 }; }
  function N(v, s) { return { v: U.num(v), n: 1, s: s === undefined ? 2 : s }; }
  function H(v) { return { v: v, s: 1 }; }

  function sheetXml(sheet) {
    var rows = sheet.rows || [], cols = sheet.cols || [];
    var maxCols = 1;
    rows.forEach(function (row) { if (row && row.length > maxCols) maxCols = row.length; });
    var colsXml = cols.length ? '<cols>' + cols.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('') + '</cols>' : '';
    var body = rows.map(function (row, ri) {
      var rn = ri + 1;
      if (!row || !row.length) return '<row r="' + rn + '"/>';
      var cells = row.map(function (c, ci) {
        if (c === null || c === undefined) return '';
        var ref = colRef(ci) + rn;
        var st = c.s ? ' s="' + c.s + '"' : '';
        if (c.n) return '<c r="' + ref + '"' + st + '><v>' + (isFinite(c.v) ? c.v : 0) + '</v></c>';
        if (c.v === '' || c.v === null || c.v === undefined) return '';
        return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(c.v) + '</t></is></c>';
      }).join('');
      return '<row r="' + rn + '">' + cells + '</row>';
    }).join('');
    var pane = sheet.freeze
      ? '<pane ySplit="' + sheet.freeze + '" topLeftCell="A' + (sheet.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>'
      : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="A1:' + colRef(Math.max(0, maxCols - 1)) + Math.max(1, rows.length) + '"/>' +
      '<sheetViews><sheetView rightToLeft="1" workbookViewId="0" showGridLines="0">' + pane + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="16"/>' + colsXml +
      '<sheetData>' + body + '</sheetData>' +
      (sheet.chart ? '<drawing r:id="rId1"/>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '</worksheet>';
  }

  function buildXlsx(r) {
    var sheets = [];
    var SEC = r.sel.sections;

    if (SEC.months) sheets.push(sheetMonths(r));
    if (SEC.txn) sheets.push(sheetTxn(r));
    if (SEC.balances) sheets.push(sheetBalances(r));
    if (SEC.accounts) sheets.push(sheetAccounts(r));
    if (SEC.cats) sheets.push(sheetCats(r));
    if (SEC.budget) sheets.push(sheetBudget(r));
    if (SEC.parties) sheets.push(sheetParties(r));
    if (SEC.chart) sheets.push(sheetChart(r));
    if (!sheets.length) sheets.push(sheetMonths(r));

    var files = [];
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) {
        return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      }).join('') +
      (SEC.chart ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' +
        '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>' : '') +
      '</Types>';

    files.push({ name: '[Content_Types].xml', data: utf8(ct) });
    files.push({
      name: '_rels/.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>')
    });

    var wbSheets = sheets.map(function (s, i) {
      return '<sheet name="' + xmlEsc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
    }).join('');
    files.push({
      name: 'xl/workbook.xml', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<workbookPr/><bookViews><workbookView rightToLeft="1"/></bookViews>' +
        '<sheets>' + wbSheets + '</sheets><calcPr calcId="171027"/></workbook>')
    });

    var wbRels = sheets.map(function (s, i) {
      return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
    }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    files.push({
      name: 'xl/_rels/workbook.xml.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + wbRels + '</Relationships>')
    });

    files.push({ name: 'xl/styles.xml', data: utf8(STYLES) });

    sheets.forEach(function (s, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: utf8(sheetXml(s)) });
      if (s.chart) {
        files.push({
          name: 'xl/worksheets/_rels/sheet' + (i + 1) + '.xml.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
            '</Relationships>')
        });
      }
    });

    if (SEC.chart) {
      var chartSheet = 0, chartRow = 8;
      sheets.forEach(function (sh, i) { if (sh.chart) { chartSheet = i + 1; chartRow = sh.drawingRow || 8; } });
      var sheetName = sheets[chartSheet - 1].name;
      files.push({ name: 'xl/charts/chart1.xml', data: utf8(chartXml(r, sheetName)) });
      files.push({
        name: 'xl/drawings/drawing1.xml', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
          'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
          'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
          'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<xdr:twoCellAnchor>' +
          '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + chartRow + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
          '<xdr:to><xdr:col>7</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + (chartRow + 20) + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>' +
          '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="الرسم البياني"/>' +
          '<xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>' +
          '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
          '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
          '<c:chart r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>')
      });
      files.push({
        name: 'xl/drawings/_rels/drawing1.xml.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>' +
          '</Relationships>')
      });
    }

    return new Blob([zipStore(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ============================ أوراق Excel ============================ */
  function head(title, sub) {
    return [[C(title, 5)], [C(sub || '', 6)], []];
  }
  function sheetMonths(r) {
    var rows = head('ملخص الشهور', r.rangeLabel);
    rows.push([H('الشهر'), H('دخل الشهر'), H('مصاريف الشهر'), H('الصافي'), H('عدد الحركات')]);
    r.summary.forEach(function (x) {
      rows.push([C(x.label), N(x.income), N(x.expense), N(x.net), N(x.count, 9)]);
    });
    rows.push([C('الإجمالي', 3), N(r.totalIncome, 4), N(r.totalExpense, 4), N(r.totalNet, 4), N(r.totalCount, 9)]);
    return { name: 'ملخص الشهور', rows: rows, cols: [16, 16, 16, 16, 13], freeze: 4 };
  }
  function sheetTxn(r) {
    var rows = head('الحركات', r.rangeLabel + ' — ' + r.txns.length + ' حركة');
    rows.push([H('التاريخ'), H('النوع'), H('التصنيف'), H('الجهة/الحساب'), H('الملاحظة'), H('المبلغ'), H('الكشف'), H('طرف تالت')]);
    if (!r.txns.length) rows.push([C('مفيش حركات في الفترة دي', 7)]);
    r.txns.forEach(function (t) {
      rows.push([C(dmy(t.date)), C(t.type), C(t.cat), C(t.source), C(t.note), N(t.amount), C(t.stmt || ''), C(t.party)]);
    });
    rows.push([]);
    rows.push([C('إجمالي دخل الفترة', 3), N(r.totalIncome, 4)]);
    rows.push([C('إجمالي مصاريف الفترة', 3), N(r.totalExpense, 4)]);
    rows.push([C('الصافي', 3), N(r.totalNet, 4)]);
    return { name: 'الحركات', rows: rows, cols: [12, 11, 18, 24, 34, 14, 13, 26], freeze: 4 };
  }
  function sheetBalances(r) {
    var rows = head('الأرصدة', 'الرصيد الحالي لحد دلوقتي — ' + nowStamp());
    rows.push([H('البند'), H('المبلغ')]);
    r.balances.forEach(function (b) {
      var bold = (b[0] === 'صافي القيمة' || b[0] === 'إجمالي الحسابات');
      rows.push([C(b[0], bold ? 3 : 0), N(b[1], bold ? 4 : 2)]);
    });
    rows.push([]);
    rows.push([C('دخل الفترة', 3), N(r.totalIncome, 4)]);
    rows.push([C('مصاريف الفترة', 3), N(r.totalExpense, 4)]);
    rows.push([C('صافي الفترة', 3), N(r.totalNet, 4)]);
    return { name: 'الأرصدة', rows: rows, cols: [26, 18], freeze: 4 };
  }
  function sheetAccounts(r) {
    var rows = head('الحسابات والكروت والمحافظ', 'الأرصدة الحالية');
    rows.push([H('الحساب'), H('النوع'), H('الرصيد الافتتاحي'), H('الرصيد الحالي')]);
    if (!r.accounts.length) rows.push([C('مفيش حسابات', 6)]);
    r.accounts.forEach(function (a) { rows.push([C(a.name), C(a.kind), N(a.opening), N(a.balance)]); });
    rows.push([C('إجمالي الحسابات', 3), C(''), N(U.sum(r.accounts, function (a) { return a.opening; }), 4), N(U.sum(r.accounts, function (a) { return a.balance; }), 4)]);
    rows.push([]);
    rows.push([C('الكروت', 3)]);
    rows.push([H('الكارت'), H('الحد'), H('المستخدم'), H('المتاح')]);
    if (!r.cards.length) rows.push([C('مفيش كروت', 6)]);
    r.cards.forEach(function (c) { rows.push([C(c.name), N(c.limit), N(c.used), N(c.avail)]); });
    return { name: 'الحسابات والكروت', rows: rows, cols: [24, 14, 18, 18], freeze: 4 };
  }
  function sheetCats(r) {
    var rows = head('التصنيفات', 'مصاريف ' + r.rangeLabel);
    rows.push([H('التصنيف'), H('المصروف'), H('النسبة')]);
    if (!r.cats.length) rows.push([C('مفيش مصاريف في الفترة دي', 6)]);
    r.cats.forEach(function (c) {
      rows.push([C(c.name, 3), N(c.total), N(Math.round(U.pct(c.total, r.expenseTotal)), 2)]);
      c.items.forEach(function (k) { rows.push([C('— ' + k.name), N(k.amount), N(Math.round(U.pct(k.amount, r.expenseTotal)), 2)]); });
    });
    if (r.catsUnassigned > 0) rows.push([C('بدون تصنيف'), N(r.catsUnassigned), N(Math.round(U.pct(r.catsUnassigned, r.expenseTotal)), 2)]);
    rows.push([C('إجمالي المصاريف', 3), N(r.expenseTotal, 4), N(100, 4)]);

    rows.push([]);
    rows.push([C('الدخل حسب التصنيف', 7)]);
    rows.push([H('التصنيف'), H('الدخل'), H('النسبة')]);
    if (!r.incomeCats.length) rows.push([C('مفيش دخل في الفترة دي', 6)]);
    r.incomeCats.forEach(function (c) {
      rows.push([C(c.name, 3), N(c.total), N(Math.round(U.pct(c.total, r.incomeTotal)), 2)]);
      c.items.forEach(function (k) { rows.push([C('— ' + k.name), N(k.amount), N(Math.round(U.pct(k.amount, r.incomeTotal)), 2)]); });
    });
    if (r.incomeUnassigned > 0) rows.push([C('بدون تصنيف'), N(r.incomeUnassigned), N(Math.round(U.pct(r.incomeUnassigned, r.incomeTotal)), 2)]);
    rows.push([C('إجمالي الدخل', 3), N(r.incomeTotal, 4), N(100, 4)]);
    return { name: 'التصنيفات', rows: rows, cols: [26, 16, 12], freeze: 4 };
  }
  function sheetBudget(r) {
    var rows = head('الميزانية', 'الميزانية الشهرية × ' + r.budgetMonths + ' شهر — ' + r.rangeLabel);
    rows.push([H('التصنيف'), H('الميزانية الشهرية'), H('ميزانية الفترة'), H('المصروف'), H('الباقي')]);
    if (!r.budget.length) rows.push([C('مفيش ميزانية متحددة', 6)]);
    r.budget.forEach(function (b) { rows.push([C(b.name), N(b.monthly), N(b.period), N(b.spent), N(b.left)]); });
    if (r.budget.length) {
      rows.push([C('الإجمالي', 3), N(U.sum(r.budget, function (b) { return b.monthly; }), 4),
        N(U.sum(r.budget, function (b) { return b.period; }), 4),
        N(U.sum(r.budget, function (b) { return b.spent; }), 4),
        N(U.sum(r.budget, function (b) { return b.left; }), 4)]);
    }
    return { name: 'الميزانية', rows: rows, cols: [24, 18, 18, 16, 16], freeze: 4 };
  }
  function sheetParties(r) {
    var rows = head('الأطراف', 'مستحق عند آخرين — ' + nowStamp());
    rows.push([H('الطرف'), H('الإجمالي'), H('اتحصّل'), H('الباقي')]);
    if (!r.parties.length) rows.push([C('مفيش مستحقات', 6)]);
    r.parties.forEach(function (p) { rows.push([C(p.name), N(p.owed), N(p.collected), N(p.remaining)]); });
    return { name: 'الأطراف', rows: rows, cols: [24, 16, 16, 16], freeze: 4 };
  }
  function sheetChart(r) {
    var rows = head('الرسم البياني', 'دخل الشهر ومصاريف الشهر — ' + r.rangeLabel);
    rows.push([H('الشهر'), H('دخل الشهر'), H('مصاريف الشهر'), H('الصافي')]);
    r.chart.forEach(function (c, i) {
      rows.push([C(c.label), N(c.income), N(c.expense), N(r.summary[i].net)]);
    });
    return { name: 'الرسم البياني', rows: rows, cols: [16, 16, 16, 16], freeze: 4, chart: true, drawingRow: rows.length + 2 };
  }

  /* رسم Excel أصلي (Chart part) — بيتغيّر لوحده لو الأرقام في الشيت اتغيّرت */
  function chartXml(r, sheetName) {
    var first = 5, last = 4 + r.chart.length;
    function cats() {
      return r.chart.map(function (c, i) {
        return '<c:pt idx="' + i + '"><c:v>' + xmlEsc(c.label) + '</c:v></c:pt>';
      }).join('');
    }
    function vals(key) {
      return r.chart.map(function (c, i) {
        return '<c:pt idx="' + i + '"><c:v>' + (c[key] || 0) + '</c:v></c:pt>';
      }).join('');
    }
    var ref = "'" + sheetName + "'!";
    function ser(idx, name, col, color, key) {
      return '<c:ser><c:idx val="' + idx + '"/><c:order val="' + idx + '"/>' +
        '<c:tx><c:strRef><c:f>' + ref + '$' + col + '$4</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' + xmlEsc(name) + '</c:v></c:pt></c:strCache></c:strRef></c:tx>' +
        '<c:spPr><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>' +
        '<c:cat><c:strRef><c:f>' + ref + '$A$' + first + ':$A$' + last + '</c:f><c:strCache><c:ptCount val="' + r.chart.length + '"/>' + cats() + '</c:strCache></c:strRef></c:cat>' +
        '<c:val><c:numRef><c:f>' + ref + '$' + col + '$' + first + ':$' + col + '$' + last + '</c:f>' +
        '<c:numCache><c:formatCode>#,##0</c:formatCode><c:ptCount val="' + r.chart.length + '"/>' + vals(key) + '</c:numCache></c:numRef></c:val>' +
        '</c:ser>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr>' +
      '<a:r><a:rPr lang="ar-EG"/><a:t>دخل الشهر ومصاريف الشهر</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>' +
      '<c:autoTitleDeleted val="0"/>' +
      '<c:plotArea><c:layout/>' +
      '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
      ser(0, 'دخل الشهر', 'B', '0E7C6B', 'income') +
      ser(1, 'مصاريف الشهر', 'C', 'CF4A4A', 'expense') +
      '<c:gapWidth val="90"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>' +
      '<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>' +
      '<c:axPos val="b"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>' +
      '<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>' +
      '<c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="#,##0" sourceLinked="1"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/></c:valAx>' +
      '</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' +
      '<c:plotVisOnly val="1"/></c:chart>' +
      '<c:lang val="ar-EG"/></c:chartSpace>';
  }

  /* ============================ رسم الرسم البياني ============================ */
  var C_INCOME = '#0e7c6b', C_EXPENSE = '#cf4a4a', C_INK = '#1f2a27', C_MUTED = '#6b7a75', C_LINE = '#d9e2df';

  function drawBars(ctx, x, y, w, h, data, opts) {
    opts = opts || {};
    var pad = { top: 30, right: 10, bottom: 46, left: 10 };
    var iw = w - pad.left - pad.right, ih = h - pad.top - pad.bottom;
    var max = 1;
    data.forEach(function (d) { max = Math.max(max, d.income, d.expense); });
    max = max * 1.15;
    /* خطوط أفقية */
    ctx.save();
    ctx.strokeStyle = C_LINE;
    ctx.lineWidth = 1;
    for (var g = 0; g <= 3; g++) {
      var gy = y + pad.top + ih - (ih * g / 3);
      ctx.beginPath(); ctx.moveTo(x + pad.left, gy); ctx.lineTo(x + pad.left + iw, gy); ctx.stroke();
    }
    var n = Math.max(1, data.length);
    var slot = iw / n, bw = Math.min(34, slot * 0.26), gap = 6;
    data.forEach(function (d, i) {
      var cx = x + pad.left + slot * i + slot / 2;
      var hIn = (d.income / max) * ih, hEx = (d.expense / max) * ih;
      ctx.fillStyle = C_INCOME;
      roundRect(ctx, cx - bw - gap / 2, y + pad.top + ih - hIn, bw, Math.max(1, hIn), 4);
      ctx.fillStyle = C_EXPENSE;
      roundRect(ctx, cx + gap / 2, y + pad.top + ih - hEx, bw, Math.max(1, hEx), 4);
      ctx.fillStyle = C_MUTED;
      ctx.font = '500 ' + (opts.labelSize || 14) + 'px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.direction = 'rtl';
      ctx.fillText(d.label, cx, y + pad.top + ih + 24);
    });
    ctx.strokeStyle = C_LINE;
    ctx.beginPath(); ctx.moveTo(x + pad.left, y + pad.top + ih); ctx.lineTo(x + pad.left + iw, y + pad.top + ih); ctx.stroke();
    /* ليجند */
    ctx.textAlign = 'right';
    ctx.font = '600 ' + (opts.labelSize || 14) + 'px Cairo, sans-serif';
    var lx = x + w - 10, ly = y + 12;
    ctx.fillStyle = C_EXPENSE;
    ctx.fillText('مصاريف الشهر', lx, ly);
    var w1 = ctx.measureText('مصاريف الشهر').width;
    ctx.fillStyle = C_EXPENSE;
    roundRect(ctx, lx - w1 - 16, ly - 9, 10, 10, 2);
    lx = lx - w1 - 34;
    ctx.fillStyle = C_INCOME;
    ctx.fillText('دخل الشهر', lx, ly);
    var w2 = ctx.measureText('دخل الشهر').width;
    ctx.fillStyle = C_INCOME;
    roundRect(ctx, lx - w2 - 16, ly - 9, 10, 10, 2);
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); }
    else {
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    }
    ctx.fill();
  }

  /* صورة الرسم البياني لملف Excel */
  function chartJpegBytes(r) {
    var cv = document.createElement('canvas');
    cv.width = 1100; cv.height = 520;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.font = '700 22px Cairo, sans-serif';
    ctx.fillStyle = C_INK;
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.fillText('دخل الشهر ومصاريف الشهر', cv.width - 20, 34);
    drawBars(ctx, 20, 46, cv.width - 40, cv.height - 60, r.chart, { labelSize: 15 });
    var b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
    return b64ToBytes(b64);
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* ============================ PDF ============================ */
  var PW = 1240, PH = 1754, PM = 64, CW = PW - PM * 2;

  function pdfDoc(r) {
    var pages = [], ctx = null, y = 0, pageNo = 0;

    function newPage(withHeader) {
      var cv = document.createElement('canvas');
      cv.width = PW; cv.height = PH;
      var c = cv.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, PW, PH);
      c.direction = 'rtl';
      c.textAlign = 'right';
      c.textBaseline = 'alphabetic';
      pages.push(cv);
      ctx = c;
      pageNo++;
      y = PM;
      if (withHeader) {
        c.font = '700 22px Cairo, sans-serif';
        c.fillStyle = C_INCOME;
        c.fillText('مصاريفي — تقرير', PW - PM, y + 22);
        c.font = '500 15px Cairo, sans-serif';
        c.fillStyle = C_MUTED;
        c.fillText(r.rangeLabel + ' · ' + nowStamp(), PW - PM, y + 46);
        c.strokeStyle = C_LINE;
        c.beginPath(); c.moveTo(PM, y + 58); c.lineTo(PW - PM, y + 58); c.stroke();
        y += 78;
      } else {
        c.font = '700 18px Cairo, sans-serif';
        c.fillStyle = C_INCOME;
        c.fillText('مصاريفي — تقرير', PW - PM, y + 18);
        y += 40;
      }
      return c;
    }

    function footer() {
      pages.forEach(function (cv, i) {
        var c = cv.getContext('2d');
        c.direction = 'rtl';
        c.textAlign = 'center';
        c.font = '500 14px Cairo, sans-serif';
        c.fillStyle = C_MUTED;
        c.fillText('صفحة ' + (i + 1) + ' من ' + pages.length, PW / 2, PH - 34);
      });
    }

    function ensure(h) {
      if (y + h > PH - PM - 40) { newPage(false); }
    }

    function sectionTitle(text) {
      ensure(90);
      ctx.textAlign = 'right';
      ctx.font = '700 26px Cairo, sans-serif';
      ctx.fillStyle = C_INK;
      ctx.fillText(text, PW - PM, y + 26);
      ctx.strokeStyle = C_INCOME;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(PW - PM, y + 38); ctx.lineTo(PW - PM - 46, y + 38); ctx.stroke();
      y += 58;
    }

    function kv(label, value, opts) {
      opts = opts || {};
      ensure(34);
      ctx.textAlign = 'right';
      ctx.font = (opts.bold ? '700 ' : '500 ') + '18px Cairo, sans-serif';
      ctx.fillStyle = C_INK;
      ctx.fillText(label, PW - PM, y + 22);
      ctx.textAlign = 'left';
      ctx.font = '600 18px Cairo, sans-serif';
      ctx.fillStyle = opts.color || C_INK;
      ctx.fillText(value, PM, y + 22);
      if (opts.rule) {
        ctx.strokeStyle = C_LINE; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(PM, y + 32); ctx.lineTo(PW - PM, y + 32); ctx.stroke();
      }
      y += 34;
    }

    function table(cols, rows, opts) {
      opts = opts || {};
      var totalFrac = U.sum(cols, function (c) { return c.w; });
      var widths = cols.map(function (c) { return (c.w / totalFrac) * CW; });
      var xs = [], acc = PW - PM;
      widths.forEach(function (w) { xs.push(acc - w); acc -= w; });

      function headerRow() {
        ensure(46);
        ctx.fillStyle = C_INCOME;
        ctx.fillRect(PM, y, CW, 40);
        ctx.textAlign = 'right';
        ctx.font = '700 17px Cairo, sans-serif';
        ctx.fillStyle = '#ffffff';
        cols.forEach(function (c, i) {
          ctx.fillText(c.t, xs[i] + widths[i] - 12, y + 27);
        });
        y += 40;
      }
      headerRow();
      rows.forEach(function (row, ri) {
        if (y + 34 > PH - PM - 40) { newPage(false); headerRow(); }
        if (ri % 2 === 1) { ctx.fillStyle = '#f4f8f7'; ctx.fillRect(PM, y, CW, 34); }
        ctx.textAlign = 'right';
        cols.forEach(function (c, i) {
          var val = row[i] === undefined || row[i] === null ? '' : String(row[i]);
          ctx.font = (row.bold ? '700 ' : '500 ') + '17px Cairo, sans-serif';
          ctx.fillStyle = c.color || C_INK;
          var maxW = widths[i] - 20;
          var txt = val;
          if (ctx.measureText(txt).width > maxW) {
            while (txt.length > 1 && ctx.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1);
            txt = txt + '…';
          }
          ctx.fillText(txt, xs[i] + widths[i] - 10, y + 23);
        });
        y += 34;
      });
      if (!rows.length) {
        ctx.textAlign = 'right';
        ctx.font = '500 17px Cairo, sans-serif';
        ctx.fillStyle = C_MUTED;
        ctx.fillText(opts.empty || 'مفيش بيانات', PW - PM - 10, y + 23);
        y += 34;
      }
      y += 18;
    }

    /* ---------- بناء الصفحات ---------- */
    newPage(true);
    var SEC = r.sel.sections;

    if (SEC.months) {
      sectionTitle('ملخص الشهور');
      table([
        { t: 'الشهر', w: 1.1 }, { t: 'دخل الشهر', w: 1.1 }, { t: 'مصاريف الشهر', w: 1.1 },
        { t: 'الصافي', w: 1.1 }, { t: 'عدد الحركات', w: 0.9 }
      ], r.summary.map(function (x) {
        return [x.label, money(x.income), money(x.expense), money(x.net), String(x.count)];
      }).concat([{ bold: 1, 0: 'الإجمالي', 1: money(r.totalIncome), 2: money(r.totalExpense), 3: money(r.totalNet), 4: String(r.totalCount) }]));
    }

    if (SEC.chart) {
      sectionTitle('الرسم البياني');
      ensure(320);
      drawBars(ctx, PM, y, CW, 300, r.chart, { labelSize: 16 });
      y += 320;
    }

    if (SEC.balances) {
      sectionTitle('الأرصدة');
      r.balances.forEach(function (b) {
        kv(b[0], money(b[1]), { bold: b[0] === 'صافي القيمة', rule: true });
      });
      y += 6;
      kv('دخل الفترة', money(r.totalIncome), { rule: true });
      kv('مصاريف الفترة', money(r.totalExpense), { rule: true });
      kv('صافي الفترة', money(r.totalNet), { bold: true, rule: true });
      y += 10;
    }

    if (SEC.accounts) {
      sectionTitle('الحسابات والكروت والمحافظ');
      table([{ t: 'الحساب', w: 1.4 }, { t: 'النوع', w: 0.9 }, { t: 'الرصيد الافتتاحي', w: 1.1 }, { t: 'الرصيد الحالي', w: 1.1 }],
        r.accounts.map(function (a) { return [a.name, a.kind, money(a.opening), money(a.balance)]; }),
        { empty: 'مفيش حسابات' });
      if (r.cards.length) {
        table([{ t: 'الكارت', w: 1.4 }, { t: 'الحد', w: 1 }, { t: 'المستخدم', w: 1 }, { t: 'المتاح', w: 1 }],
          r.cards.map(function (c) { return [c.name, money(c.limit), money(c.used), money(c.avail)]; }));
      }
    }

    if (SEC.cats) {
      sectionTitle('التصنيفات');
      var catRows = [];
      r.cats.forEach(function (c) {
        catRows.push([c.name, money(c.total), Math.round(U.pct(c.total, r.expenseTotal) * 100) + '%']);
        c.items.forEach(function (k) { catRows.push(['   — ' + k.name, money(k.amount), Math.round(U.pct(k.amount, r.expenseTotal) * 100) + '%']); });
      });
      if (r.catsUnassigned > 0) catRows.push(['بدون تصنيف', money(r.catsUnassigned), Math.round(U.pct(r.catsUnassigned, r.expenseTotal) * 100) + '%']);
      catRows.push(['الإجمالي', money(r.expenseTotal), '100%']);
      table([{ t: 'التصنيف', w: 2 }, { t: 'المصروف', w: 1.2 }, { t: 'النسبة', w: 0.8 }], catRows, { empty: 'مفيش مصاريف في الفترة دي' });
    }

    if (SEC.budget) {
      sectionTitle('الميزانية');
      table([{ t: 'التصنيف', w: 1.5 }, { t: 'الميزانية الشهرية', w: 1.1 }, { t: 'ميزانية الفترة', w: 1.1 }, { t: 'المصروف', w: 1 }, { t: 'الباقي', w: 1 }],
        r.budget.map(function (b) { return [b.name, money(b.monthly), money(b.period), money(b.spent), money(b.left)]; }),
        { empty: 'مفيش ميزانية متحددة' });
    }

    if (SEC.parties) {
      sectionTitle('الأطراف');
      table([{ t: 'الطرف', w: 1.4 }, { t: 'الإجمالي', w: 1 }, { t: 'اتحصّل', w: 1 }, { t: 'الباقي', w: 1 }],
        r.parties.map(function (p) { return [p.name, money(p.owed), money(p.collected), money(p.remaining)]; }),
        { empty: 'مفيش مستحقات' });
    }

    if (SEC.txn) {
      sectionTitle('الحركات');
      table([
        { t: 'التاريخ', w: 0.8 }, { t: 'النوع', w: 0.7 }, { t: 'التصنيف', w: 1 }, { t: 'الجهة/الحساب', w: 1.2 },
        { t: 'الملاحظة', w: 1.6 }, { t: 'المبلغ', w: 0.9 }, { t: 'الكشف', w: 0.8 }
      ], r.txns.map(function (t) {
        return [dmy(t.date), t.type, t.cat, t.source, t.note + (t.party ? ' · ' + t.party : ''), money(t.amount), t.stmt || ''];
      }), { empty: 'مفيش حركات في الفترة دي' });
      y += 4;
      kv('إجمالي دخل الفترة', money(r.totalIncome), { rule: true });
      kv('إجمالي مصاريف الفترة', money(r.totalExpense), { rule: true });
      kv('الصافي', money(r.totalNet), { bold: true, rule: true });
    }

    footer();

    /* ---------- تحويل الصفحات لملف PDF ---------- */
    return pages.map(function (cv) {
      return { bytes: b64ToBytes(cv.toDataURL('image/jpeg', 0.95).split(',')[1]), w: PW, h: PH };
    });
  }

  function pdfBytes(jpegs) {
    var chunks = [], offset = 0, objOff = {};
    function push(b) { chunks.push(b); offset += b.length; }
    function pushStr(s) { push(utf8(s)); }
    function obj(n, body) { objOff[n] = offset; pushStr(n + ' 0 obj\n' + body + '\nendobj\n'); }

    var nPages = jpegs.length;
    var kids = [];
    for (var i = 0; i < nPages; i++) kids.push((3 + i * 3) + ' 0 R');

    pushStr('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + nPages + ' >>');

    jpegs.forEach(function (pg, i) {
      var pageObj = 3 + i * 3, contentObj = pageObj + 1, imgObj = pageObj + 2;
      var wPt = 595.28, hPt = 841.89;
      obj(pageObj, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wPt + ' ' + hPt + '] ' +
        '/Resources << /XObject << /Im0 ' + imgObj + ' 0 R >> >> /Contents ' + contentObj + ' 0 R >>');
      var content = 'q\n' + wPt + ' 0 0 ' + hPt + ' 0 0 cm\n/Im0 Do\nQ\n';
      obj(contentObj, '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream');
      objOff[imgObj] = offset;
      pushStr(imgObj + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.bytes.length + ' >>\nstream\n');
      push(pg.bytes);
      pushStr('\nendstream\nendobj\n');
    });

    var maxObj = 2 + nPages * 3;
    var xrefAt = offset;
    var xref = 'xref\n0 ' + (maxObj + 1) + '\n0000000000 65535 f \n';
    for (var n = 1; n <= maxObj; n++) {
      var off = objOff[n] || 0;
      xref += ('0000000000' + off).slice(-10) + ' 00000 n \n';
    }
    pushStr(xref);
    pushStr('trailer\n<< /Size ' + (maxObj + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n');

    var total = chunks.reduce(function (s, a) { return s + a.length; }, 0);
    var out = new Uint8Array(total), p = 0;
    chunks.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  /* ============================ التنزيل ============================ */
  function save(blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 5000);
  }
  function fileName(r, ext) {
    return 'masarif-' + r.from + '_' + r.to + '.' + ext;
  }

  /* ============================ واجهة التصدير ============================ */
  function monthOptions(sel, which) {
    var cur = U.thisMonth();
    var out = [], k = U.shiftMonth(cur, -23);
    for (var i = 0; i < 24; i++) {
      out.push('<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + U.monthLabel(k) + '</option>');
      k = U.shiftMonth(k, 1);
    }
    return out.join('');
  }

  function openDialog() {
    var cur = U.thisMonth();
    var dflt = {
      format: 'xlsx', mode: 'months',
      fromMonth: U.shiftMonth(cur, -5), toMonth: cur,
      fromDate: monthStart(U.shiftMonth(cur, -5)), toDate: U.todayISO(),
      sections: { months: 1, txn: 1, balances: 1, accounts: 1, cats: 1, budget: 1, parties: 1, chart: 1 }
    };

    var secRows = SECTIONS.map(function (s) {
      return '<label class="switch exp-sec"><input type="checkbox" data-sec="' + s[0] + '"' + (dflt.sections[s[0]] ? ' checked' : '') + '>' +
        '<span class="track"></span><span class="sw-lbl">' + s[1] + '</span></label>';
    }).join('');

    var body = '<form id="exp-form" class="form-grid">' +
      '<div class="field span2"><label>الصيغة</label>' +
      '<div class="segmented" id="exp-format">' +
      '<button type="button" class="seg active" data-fmt="xlsx">Excel</button>' +
      '<button type="button" class="seg" data-fmt="pdf">PDF</button>' +
      '</div></div>' +
      '<div class="field span2"><label>الفترة</label>' +
      '<div class="segmented" id="exp-mode">' +
      '<button type="button" class="seg active" data-mode="months">مدى شهور</button>' +
      '<button type="button" class="seg" data-mode="custom">مدى مخصص</button>' +
      '</div></div>' +
      '<div class="field span2 row" id="exp-months" style="gap:10px">' +
      '<div style="flex:1"><label>من شهر</label><select class="select" name="fromMonth">' + monthOptions(dflt.fromMonth) + '</select></div>' +
      '<div style="flex:1"><label>إلى شهر</label><select class="select" name="toMonth">' + monthOptions(dflt.toMonth) + '</select></div>' +
      '</div>' +
      '<div class="field span2 row" id="exp-custom" style="gap:10px;display:none">' +
      '<div style="flex:1"><label>من تاريخ</label><input class="input" type="date" name="fromDate" value="' + dflt.fromDate + '"></div>' +
      '<div style="flex:1"><label>إلى تاريخ</label><input class="input" type="date" name="toDate" value="' + dflt.toDate + '"></div>' +
      '</div>' +
      '<div class="field span2"><div class="row-between"><label>الأقسام</label>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="exp-all">الكل</button></div>' +
      '<div class="exp-secs">' + secRows + '</div></div>' +
      '</form>';

    U.modal({
      title: 'تصدير التقرير',
      body: body,
      footer: '<button class="btn btn-ghost" data-close>إلغاء</button>' +
        '<button class="btn btn-primary" type="submit" form="exp-form">تصدير</button>',
      onMount: function (m, close) {
        var fmt = 'xlsx', mode = 'months';

        m.querySelector('#exp-format').addEventListener('click', function (e) {
          var b = e.target.closest('[data-fmt]'); if (!b) return;
          fmt = b.getAttribute('data-fmt');
          Array.prototype.forEach.call(this.querySelectorAll('.seg'), function (s) { s.classList.toggle('active', s === b); });
        });
        m.querySelector('#exp-mode').addEventListener('click', function (e) {
          var b = e.target.closest('[data-mode]'); if (!b) return;
          mode = b.getAttribute('data-mode');
          Array.prototype.forEach.call(this.querySelectorAll('.seg'), function (s) { s.classList.toggle('active', s === b); });
          m.querySelector('#exp-months').style.display = mode === 'months' ? '' : 'none';
          m.querySelector('#exp-custom').style.display = mode === 'custom' ? '' : 'none';
        });
        var allBtn = m.querySelector('#exp-all');
        allBtn.addEventListener('click', function () {
          var boxes = m.querySelectorAll('[data-sec]');
          var allOn = Array.prototype.every.call(boxes, function (b) { return b.checked; });
          Array.prototype.forEach.call(boxes, function (b) { b.checked = !allOn; });
          allBtn.textContent = allOn ? 'الكل' : 'ولا حاجة';
        });

        m.querySelector('#exp-form').onsubmit = function (e) {
          e.preventDefault();
          var fd = new FormData(e.target);
          var sections = {};
          var any = false;
          Array.prototype.forEach.call(m.querySelectorAll('[data-sec]'), function (b) {
            sections[b.getAttribute('data-sec')] = b.checked ? 1 : 0;
            if (b.checked) any = true;
          });
          if (!any) { U.toast('اختار قسم واحد على الأقل', 'err'); return; }

          var sel = { format: fmt, mode: mode, sections: sections };
          if (mode === 'months') {
            sel.fromMonth = fd.get('fromMonth');
            sel.toMonth = fd.get('toMonth');
            if (!sel.fromMonth || !sel.toMonth) { U.toast('اختار الشهور', 'err'); return; }
            if (sel.fromMonth > sel.toMonth) { U.toast('«من شهر» لازم يكون قبل «إلى شهر»', 'err'); return; }
          } else {
            sel.fromDate = fd.get('fromDate');
            sel.toDate = fd.get('toDate');
            if (!sel.fromDate || !sel.toDate) { U.toast('اختار التواريخ', 'err'); return; }
            if (sel.fromDate > sel.toDate) { U.toast('«من تاريخ» لازم يكون قبل «إلى تاريخ»', 'err'); return; }
          }

          close();
          run(sel);
        };
      }
    });
  }

  function run(sel) {
    U.toast('بجهّز الملف…', 'ok');
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    fontsReady.then(function () { return new Promise(function (res) { setTimeout(res, 20); }); }).then(function () {
      try {
        var r = build(sel);
        if (sel.format === 'xlsx') {
          save(buildXlsx(r), fileName(r, 'xlsx'));
          U.toast('تم تنزيل ملف Excel', 'ok');
        } else if (window.PDFREPORT) {
          window.PDFREPORT.build(r).then(function (bytes) {
            save(new Blob([bytes], { type: 'application/pdf' }), fileName(r, 'pdf'));
            U.toast('تم تنزيل ملف PDF', 'ok');
          }).catch(function (err) {
            if (window.console && console.error) console.error(err);
            U.toast('حصلت مشكلة في التصدير', 'err');
          });
        } else {
          var pages = pdfDoc(r);
          save(new Blob([pdfBytes(pages)], { type: 'application/pdf' }), fileName(r, 'pdf'));
          U.toast('تم تنزيل ملف PDF', 'ok');
        }
      } catch (err) {
        if (window.console && console.error) console.error(err);
        U.toast('حصلت مشكلة في التصدير', 'err');
      }
    });
  }

  window.EXPORT = {
    open: openDialog,
    build: build,
    buildXlsx: buildXlsx,
    pdfBytesFor: function (r) { return pdfBytes(pdfDoc(r)); },
    sections: SECTIONS,
    ready: function () { return document.fonts ? document.fonts.ready : Promise.resolve(); }
  };
})();

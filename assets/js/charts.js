/* رسوم بيانية بسيطة بالـ SVG — من غير أي مكتبات خارجية */
(function () {
  'use strict';
  var U = window.U;

  /* ألوان الرسوم بتتقرا من متغيرات الثيم وقت الرسم — عشان تتغير مع الفاتح/الغامق */
  function cssv(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name);
      v = (v || '').trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  function donut(items, opts) {
    opts = opts || {};
    var total = U.sum(items, function (i) { return i.amount; });
    /* الرقم اللي في النص = إجمالي الشهر الحقيقي (لو اتبعت)، مش مجموع الشرائح */
    var center = U.num(opts.total) > 0 ? U.num(opts.total) : total;
    var size = 168, r = 62, sw = 22, c = 2 * Math.PI * r;
    if (!total) {
      return '<div class="chart"><svg viewBox="0 0 ' + size + ' ' + size + '"><circle cx="84" cy="84" r="' + r + '" fill="none" stroke="' + cssv('--chart-track', '#f2f6f4') + '" stroke-width="' + sw + '"/></svg></div>';
    }
    var offset = 0, parts = '';
    items.forEach(function (it) {
      var frac = it.amount / total;
      var len = Math.max(0, frac * c - 2);
      parts += '<circle cx="84" cy="84" r="' + r + '" fill="none" stroke="' + (it.color || cssv('--chart-income', '#0e7c6b')) + '" stroke-width="' + sw + '"' +
        ' stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '"' +
        ' stroke-dashoffset="' + (-offset).toFixed(2) + '" stroke-linecap="butt"' +
        ' transform="rotate(-90 84 84)"><title>' + U.esc(it.name) + ': ' + U.money(it.amount) + '</title></circle>';
      offset += frac * c;
    });
    return '<div class="chart"><svg viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="توزيع المصاريف">' +
      '<circle cx="84" cy="84" r="' + r + '" fill="none" stroke="' + cssv('--chart-track', '#f2f6f4') + '" stroke-width="' + sw + '"/>' + parts +
      '<text x="84" y="80" text-anchor="middle" class="dn-k">' + U.esc(opts.centerLabel || 'إجمالي') + '</text>' +
      '<text x="84" y="100" text-anchor="middle" class="dn-v">' + U.money(center, { bare: true }) + '</text>' +
      '</svg></div>';
  }

  function bars(series, opts) {
    opts = opts || {};
    var W = 560, H = 224, padR = 8, padL = 8, padT = 22, padB = 34;
    var innerW = W - padL - padR, innerH = H - padT - padB;
    /* المقياس = أكبر شهر في الفترة، مش مجموع الشهور (كان بيخلي كل عمود سُدس طوله) */
    var max = Math.max(1, Math.max.apply(null, series.map(function (s) { return Math.max(U.num(s.income), U.num(s.expense)); }).concat([0])));
    var n = series.length || 1;
    var slot = innerW / n;
    var bw = Math.min(26, slot / 3.2);
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var y = padT + (innerH / 3) * g;
      grid += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '" stroke="' + cssv('--chart-grid', '#eef2f0') + '" stroke-width="1"/>';
    }
    var expColor = opts.expenseColor || cssv('--chart-expense', '#cf4a4a');
    var incColor = opts.incomeColor || cssv('--chart-income', '#0e7c6b');
    var incLabel = opts.incomeLabel || 'دخل';
    var expLabel = opts.expenseLabel || 'مصروف';
    var barsHtml = '';
    series.forEach(function (s, i) {
      var cx = padL + slot * i + slot / 2;
      var hi = Math.max(2, (s.income / max) * innerH);
      var he = Math.max(2, (s.expense / max) * innerH);
      var x1 = cx - bw - 2, x2 = cx + 2;
      barsHtml += '<rect x="' + x1.toFixed(1) + '" y="' + (padT + innerH - hi).toFixed(1) + '" width="' + bw + '" height="' + hi.toFixed(1) + '" rx="4" fill="' + incColor + '"><title>' + U.esc(s.label) + ' — ' + U.esc(incLabel) + ' ' + U.money(s.income) + '</title></rect>';
      barsHtml += '<rect x="' + x2.toFixed(1) + '" y="' + (padT + innerH - he).toFixed(1) + '" width="' + bw + '" height="' + he.toFixed(1) + '" rx="4" fill="' + expColor + '"><title>' + U.esc(s.label) + ' — ' + U.esc(expLabel) + ' ' + U.money(s.expense) + '</title></rect>';
      /* الرقم فوق كل عمود — بنكتبه بس لو العمود طالع فوق الصفر */
      if (U.num(s.income) > 0) barsHtml += '<text x="' + x1.toFixed(1) + '" y="' + (padT + innerH - hi - 4).toFixed(1) + '" text-anchor="middle" class="bar-v">' + U.esc(U.money(s.income, { bare: true })) + '</text>';
      if (U.num(s.expense) > 0) barsHtml += '<text x="' + x2.toFixed(1) + '" y="' + (padT + innerH - he - 4).toFixed(1) + '" text-anchor="middle" class="bar-v">' + U.esc(U.money(s.expense, { bare: true })) + '</text>';
      barsHtml += '<text x="' + cx.toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" class="bar-x">' + U.esc(s.label) + '</text>';
    });
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="مقارنة الدخل والمصروف">' + grid + barsHtml + '</svg></div>';
  }

  function line(values, opts) {
    opts = opts || {};
    var W = 520, H = 120, pad = 6;
    if (!values.length) return '';
    var max = Math.max.apply(null, values.concat([1]));
    var min = Math.min.apply(null, values.concat([0]));
    var span = max - min || 1;
    var pts = values.map(function (v, i) {
      var x = pad + (W - pad * 2) * (values.length === 1 ? 0.5 : i / (values.length - 1));
      var y = pad + (H - pad * 2) * (1 - (v - min) / span);
      return [x, y];
    });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + H + ' L' + pts[0][0].toFixed(1) + ' ' + H + ' Z';
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="height:120px">' +
      '<defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + cssv('--chart-income', '#0e7c6b') + '" stop-opacity=".22"/><stop offset="1" stop-color="' + cssv('--chart-income', '#0e7c6b') + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#lg1)"/>' +
      '<path d="' + d + '" fill="none" stroke="' + cssv('--chart-income', '#0e7c6b') + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
      pts.map(function (p, i) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2" fill="' + cssv('--surface', '#fff') + '" stroke="' + cssv('--chart-income', '#0e7c6b') + '" stroke-width="2"><title>' + U.esc((opts.labels || [])[i] || '') + ': ' + U.money(values[i]) + '</title></circle>'; }).join('') +
      '</svg></div>';
  }

  window.Charts = { donut: donut, bars: bars, line: line };
})();

/* كاتب PDF نصي — نص عربي حقيقي (مش صور): تشكيل عربي + اتجاه + خط Cairo مدمج */
(function () {
  'use strict';
  var U = window.U;
  var FONTS = window.PDFFONT;

  /* ============================ تشكيل عربي ============================ */
  function jt(cp) {
    if (cp === 0x0621) return 'U';
    if (cp >= 0x0622 && cp <= 0x0625) return 'R';
    if (cp === 0x0627 || cp === 0x0629 || cp === 0x0648 || cp === 0x0671) return 'R';
    if (cp >= 0x062F && cp <= 0x0632) return 'R';
    if (cp === 0x0640) return 'C';
    if (cp >= 0x064B && cp <= 0x065F) return 'T';
    if ((cp >= 0x0626 && cp <= 0x0628) || (cp >= 0x062A && cp <= 0x062E) ||
        (cp >= 0x0633 && cp <= 0x063F) || (cp >= 0x0641 && cp <= 0x0647) ||
        cp === 0x0649 || cp === 0x064A) return 'D';
    return null;
  }
  function isArabic(cp) { return jt(cp) !== null; }
  function isNeutral(cp) {
    return (cp === 0x20 || cp === 0x00A0 || cp === 0x2D || cp === 0x2212 || cp === 0x2E ||
      cp === 0x060C || cp === 0x061B || cp === 0x061F || cp === 0x3A || cp === 0x3B ||
      cp === 0x00B7 || cp === 0x2014 || cp === 0x2026 || cp === 0x2022 || cp === 0x2F ||
      cp === 0x28 || cp === 0x29 || cp === 0x5B || cp === 0x5D || cp === 0x00AB || cp === 0x00BB ||
      cp === 0x21 || cp === 0x061F || cp === 0x066A || cp === 0x00D7 || cp === 0x2190 || cp === 0x2192);
  }

  /* شرائح الاتجاه: عربي / لاتيني-أرقام / محايد */
  function runs(text) {
    var out = [], cur = null;
    for (var i = 0; i < text.length; i++) {
      var cp = text.charCodeAt(i);
      var kind = isArabic(cp) ? 'rtl' : (isNeutral(cp) ? 'neutral' : 'ltr');
      if (!cur || (cur.kind !== kind && kind !== 'neutral' && cur.kind !== 'neutral')) {
        cur = { kind: kind, text: '' };
        out.push(cur);
      } else if (cur.kind === 'neutral' && kind !== 'neutral') {
        cur.kind = kind;
      }
      cur.text += text.charAt(i);
    }
    return out;
  }

  /* يحوّل نص لمصفوفة جليفات بترتيب بصري (شمال → يمين) */
  function shape(text, weight, baseDir) {
    var font = FONTS[weight] || FONTS['400'];
    var parts = runs(String(text == null ? '' : text));
    var seq = [];
    parts.forEach(function (p) {
      if (p.kind === 'rtl') seq.push({ dir: 'rtl', glyphs: shapeArabic(p.text, font) });
      else seq.push({ dir: 'ltr', glyphs: shapeLatin(p.text, font) });
    });
    var visual = [];
    if (baseDir === 'ltr') {
      seq.forEach(function (r) {
        var gs = r.dir === 'rtl' ? r.glyphs.slice().reverse() : r.glyphs;
        visual = visual.concat(gs);
      });
    } else {
      for (var i = seq.length - 1; i >= 0; i--) {
        var r = seq[i];
        var gs = r.dir === 'rtl' ? r.glyphs.slice().reverse() : r.glyphs;
        visual = visual.concat(gs);
      }
    }
    return visual;
  }

  function shapeLatin(text, font) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var cp = text.charCodeAt(i);
      var g = font.simple[cp];
      if (g === undefined && (cp === 0xA0 || cp === 0x2009 || cp === 0x202F)) g = font.simple[0x20];
      if (g === undefined && cp === 0x2212) g = font.simple[0x2D];   /* علامة السالب U+2212 → شرطة */
      if (g === undefined && (cp === 0x2066 || cp === 0x2069)) continue;
      if (g === undefined) g = font.simple[0x3F] || font.simple[0x20] || 0;
      out.push({ gid: g, uni: cp, w: font.widths[g] || 0 });
    }
    return out;
  }

  function shapeArabic(text, font) {
    var out = [];
    var chars = [];
    for (var i = 0; i < text.length; i++) chars.push(text.charCodeAt(i));
    var i = 0;
    while (i < chars.length) {
      var cp = chars[i];
      var info = font.letters[cp];
      if (!info) { out = out.concat(shapeLatin(String.fromCharCode(cp), font)); i++; continue; }
      /* لام + ألف = ليجاتشر */
      if (cp === 0x0644 && i + 1 < chars.length) {
        var nx = chars[i + 1];
        var nxInfo = font.letters[nx];
        if (nxInfo && (nx === 0x0627 || nx === 0x0623 || nx === 0x0625 || nx === 0x0622)) {
          var ligKey = info[0] + ',' + nxInfo[0];
          var ligGid = font.ligs[ligKey];
          if (ligGid !== undefined) {
            out.push({ gid: ligGid, uni: String.fromCharCode(nx, cp), w: font.widths[ligGid] || 0 });
            i += 2;
            continue;
          }
        }
      }
      var prev = i > 0 ? jt(chars[i - 1]) : null;
      var next = i + 1 < chars.length ? jt(chars[i + 1]) : null;
      var prevJoin = (prev === 'D' || prev === 'C');
      var nextJoin = (next === 'D' || next === 'R' || next === 'C');
      var selfR = (jt(cp) === 'D' || jt(cp) === 'R' || jt(cp) === 'C');
      var selfL = (jt(cp) === 'D' || jt(cp) === 'C');
      var form = 0;
      if (prevJoin && selfR && nextJoin && selfL) form = 2;
      else if (prevJoin && selfR) form = 3;
      else if (nextJoin && selfL) form = 1;
      var gid = info[form];
      out.push({ gid: gid, uni: cp, w: font.widths[gid] || 0 });
      i++;
    }
    return out;
  }

  function widthOf(glyphs, size) {
    var w = 0;
    for (var i = 0; i < glyphs.length; i++) w += glyphs[i].w;
    return w * size / 1000;
  }
  function measure(text, weight, size, dir) { return widthOf(shape(text, weight, dir), size); }

  /* لف النص على كام سطر */
  function wrap(text, weight, size, maxW, dir) {
    var words = String(text == null ? '' : text).split(/\s+/).filter(function (w) { return w; });
    if (!words.length) return [''];
    var lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (measure(test, weight, size, dir) <= maxW || !line) line = test;
      else { lines.push(line); line = w; }
    });
    if (line) lines.push(line);
    return lines;
  }

  /* ============================ كاتب PDF ============================ */
  function hex4(n) { var s = n.toString(16).toUpperCase(); while (s.length < 4) s = '0' + s; return s; }
  function esc(s) { return String(s).replace(/[()\\]/g, function (c) { return '\\' + c; }); }

  function Builder(fontBytes) {
    this.pages = [];
    this.page = null;
    this.fonts = fontBytes;         // { '400': Uint8Array, '700': Uint8Array }
    this.tounicode = { '400': {}, '700': {} };
    this.W = 595.28; this.H = 841.89;
  }
  Builder.prototype.newPage = function () { this.page = []; this.pages.push(this.page); };
  Builder.prototype.rect = function (x, y, w, h, color) {
    this.page.push(color[0] + ' ' + color[1] + ' ' + color[2] + ' rg ' +
      r2(x) + ' ' + r2(this.H - y - h) + ' ' + r2(w) + ' ' + r2(h) + ' re f');
  };
  Builder.prototype.line = function (x1, y1, x2, y2, w, color) {
    this.page.push(r2(w) + ' w ' + color[0] + ' ' + color[1] + ' ' + color[2] + ' RG ' +
      r2(x1) + ' ' + r2(this.H - y1) + ' m ' + r2(x2) + ' ' + r2(this.H - y2) + ' l S');
  };
  /* نص: x هو بداية السطر من الشمال، y خط الأساس */
  Builder.prototype.text = function (str, weight, size, x, y, color, baseDir) {
    var glyphs = shape(str, weight, baseDir);
    if (!glyphs.length) return 0;
    var hex = '';
    for (var i = 0; i < glyphs.length; i++) {
      hex += hex4(glyphs[i].gid);
      var u = this.tounicode[weight];
      if (u[glyphs[i].gid] === undefined) u[glyphs[i].gid] = glyphs[i].uni;
    }
    var col = color || [0.12, 0.16, 0.15];
    this.page.push('BT ' + col[0] + ' ' + col[1] + ' ' + col[2] + ' rg /F' + (weight === '700' ? '2' : '1') + ' ' +
      r2(size) + ' Tf 1 0 0 1 ' + r2(x) + ' ' + r2(this.H - y) + ' Tm <' + hex + '> Tj ET');
    return widthOf(glyphs, size);
  };
  /* نص محاذي لليمين */
  Builder.prototype.textRight = function (str, weight, size, right, y, color, baseDir) {
    var w = measure(str, weight, size, baseDir);
    return this.text(str, weight, size, right - w, y, color, baseDir);
  };
  Builder.prototype.textCenter = function (str, weight, size, cx, y, color, baseDir) {
    var w = measure(str, weight, size, baseDir);
    return this.text(str, weight, size, cx - w / 2, y, color, baseDir);
  };
  function r2(n) { return (Math.round(n * 100) / 100).toString(); }

  /* ============================ المخرج النهائي ============================ */
  Builder.prototype.output = function () {
    var chunks = [], offset = 0, offs = {};
    function push(b) { chunks.push(b); offset += b.length; }
    function str(s) { push(utf8(s)); }
    function obj(n, body) { offs[n] = offset; str(n + ' 0 obj\n' + body + '\nendobj\n'); }

    var self = this;
    var nPages = this.pages.length;
    /* ترتيب الكائنات: 1 catalog, 2 pages, ثم لكل خط: Type0/CIDFont/Descriptor/FontFile/ToUnicode = 5 كائنات، ثم صفحات */
    var F = { '400': 3, '700': 8 };
    var pageStart = 13;

    str('%PDF-1.5\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    var kids = [];
    for (var i = 0; i < nPages; i++) kids.push((pageStart + i * 2) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + nPages + ' >>');

    ['400', '700'].forEach(function (w) {
      var base = F[w];
      var bytes = self.fonts[w];
      var name = w === '700' ? 'Cairo-Bold' : 'Cairo-Regular';
      /* FontFile2 */
      offs[base + 3] = offset;
      str((base + 3) + ' 0 obj\n<< /Length ' + bytes.length + ' /Length1 ' + bytes.length + ' >>\nstream\n');
      push(bytes);
      str('\nendstream\nendobj\n');
      obj(base, '<< /Type /Font /Subtype /Type0 /BaseFont /' + name + ' /Encoding /Identity-H ' +
        '/DescendantFonts [' + (base + 1) + ' 0 R] /ToUnicode ' + (base + 4) + ' 0 R >>');
      obj(base + 1, '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /' + name + ' ' +
        '/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ' +
        '/FontDescriptor ' + (base + 2) + ' 0 R /DW 1000 /W [' + self.wArray(w) + '] /CIDToGIDMap /Identity >>');
      obj(base + 2, '<< /Type /FontDescriptor /FontName /' + name + ' /Flags 4 ' +
        '/FontBBox [-200 -400 1400 1100] /ItalicAngle 0 /Ascent 1000 /Descent -300 /CapHeight 700 /StemV 80 ' +
        '/FontFile2 ' + (base + 3) + ' 0 R >>');
      var cmap = self.toUnicodeCMap(w);
      obj(base + 4, '<< /Length ' + cmap.length + ' >>\nstream\n' + cmap + 'endstream');
    });

    this.pages.forEach(function (ops, i) {
      var pageObj = pageStart + i * 2, contObj = pageObj + 1;
      var content = ops.join('\n');
      obj(pageObj, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ' +
        '/Resources << /Font << /F1 3 0 R /F2 8 0 R >> >> /Contents ' + contObj + ' 0 R >>');
      obj(contObj, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
    });

    var maxObj = pageStart + nPages * 2 - 1;
    var xrefAt = offset;
    var xref = 'xref\n0 ' + (maxObj + 1) + '\n0000000000 65535 f \n';
    for (var n = 1; n <= maxObj; n++) xref += ('0000000000' + (offs[n] || 0)).slice(-10) + ' 00000 n \n';
    str(xref);
    str('trailer\n<< /Size ' + (maxObj + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n');

    var total = chunks.reduce(function (s, a) { return s + a.length; }, 0);
    var out = new Uint8Array(total), p = 0;
    chunks.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  };

  Builder.prototype.wArray = function (w) {
    /* كل الجليفات اللي استخدمناها + الأساسية */
    var font = FONTS[w];
    var parts = [];
    for (var i = 0; i < font.widths.length; i++) parts.push(i + ' [' + font.widths[i] + ']');
    return parts.join(' ');
  };

  Builder.prototype.toUnicodeCMap = function (w) {
    var map = this.tounicode[w];
    var keys = Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
    var head = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
      '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    var body = '';
    for (var i = 0; i < keys.length; i += 100) {
      var chunk = keys.slice(i, i + 100);
      body += chunk.length + ' beginbfchar\n';
      chunk.forEach(function (g) {
        var uni = map[g];
        var hex = '';
        if (typeof uni === 'number') hex = hex4(uni);
        else for (var k = 0; k < uni.length; k++) hex += hex4(uni.charCodeAt(k));
        body += '<' + hex4(g) + '> <' + hex + '>\n';
      });
      body += 'endbfchar\n';
    }
    return head + body + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
  };

  function utf8(s) { return new TextEncoder().encode(s); }

  window.PDFTEXT = {
    Builder: Builder,
    shape: shape,
    measure: measure,
    wrap: wrap,
    utf8: utf8
  };
})();

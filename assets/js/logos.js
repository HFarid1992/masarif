/* لوجوهات البنوك والمحافظ — ملفات جوّه التطبيق، والاسم اللي كتبه هو اللي بيحددها
   ------------------------------------------------------------
   مفيش رفع صور ولا إعدادات: بنقرا اسم الحساب أو الكارت (عربي أو إنجليزي)
   ونجيب اللوجو المطابق. لو مفيش مطابقة، بيفضل الشكل الملوّن القديم زي ما هو.
   الخزنة الكاش ملهاش لوجو — بتفضل بلونها ورمز الكاش.
*/
(function () {
  'use strict';

  /* كل براند: ملفه في assets/logos + الأسماء اللي بتدل عليه */
  var BRANDS = [
    { f: 'qnb.svg', a: ['qnb', 'qnb alahli', 'qnb al ahli', 'بنك قطر الوطني', 'قطر الوطني', 'قطر الوطني الاهلي'] },
    { f: 'cib.svg', a: ['cib', 'البنك التجاري الدولي', 'التجاري الدولي', 'commercial international bank'] },
    { f: 'nbe.svg', a: ['nbe', 'البنك الاهلي', 'البنك الاهلي المصري', 'الاهلي المصري', 'national bank of egypt'] },
    { f: 'banquemisr.png', a: ['بنك مصر', 'banque misr', 'banquemisr'] },
    { f: 'banqueducaire.svg', a: ['بنك القاهرة', 'banque du caire', 'banqueducaire'] },
    { f: 'alexbank.svg', a: ['بنك الاسكندرية', 'الاسكندرية', 'alexbank', 'alex bank'] },
    { f: 'suezcanal.svg', a: ['بنك قناة السويس', 'قناة السويس', 'suez canal bank', 'scbank'] },
    { f: 'hsbc.svg', a: ['hsbc'] },
    { f: 'adib.svg', a: ['adib', 'ابو ظبي الاسلامي', 'ابوظبي الاسلامي', 'abu dhabi islamic'] },
    { f: 'fab.svg', a: ['fab', 'بنك ابو ظبي الاول', 'ابو ظبي الاول', 'first abu dhabi'] },
    { f: 'saib.png', a: ['saib', 'البنك العربي الدولي', 'societe arabe internationale'] },
    { f: 'fawry.png', a: ['فوري', 'fawry'] },
    { f: 'instapay.png', a: ['انستاباي', 'انستا باي', 'instapay', 'insta pay'] },
    { f: 'meeza.svg', a: ['ميزة', 'meeza'] },
    { f: 'vodafone.svg', a: ['فودافون', 'فودافون كاش', 'vodafone', 'vodafone cash'] },
    { f: 'orange.svg', a: ['اورنج', 'اورنج كاش', 'orange', 'orange cash'] },
    { f: 'we.svg', a: ['وي', 'وي باي', 'we', 'we pay', 'المصرية للاتصالات', 'telecom egypt'] },
    { f: 'etisalat.svg', a: ['اتصالات', 'اتصالات كاش', 'etisalat', 'etisalat cash', 'e&', 'e& money'] }
  ];

  /* توحيد الاسم: تشكيل وتطويل، همزات، ة/ه، ى/ي، حروف صغيرة، ومسافات واحدة */
  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[^\w\u0600-\u06FF&]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* الاسم لازم يحتوي الجملة ككلمة كاملة — عشان «we» ميجيبش «power» */
  function hasPhrase(hay, needle) {
    if (!hay || !needle) return false;
    return (' ' + hay + ' ').indexOf(' ' + needle + ' ') >= 0;
  }

  var SORTED = null;
  function sorted() {
    if (SORTED) return SORTED;
    var rows = [];
    BRANDS.forEach(function (b) {
      b.a.forEach(function (alias) {
        var n = norm(alias);
        if (n) rows.push({ f: b.f, n: n });
      });
    });
    /* الأطول الأول: «بنك قطر الوطني» قبل «قطر الوطني»، و«qnb alahli» قبل «qnb» */
    rows.sort(function (x, y) { return y.n.length - x.n.length; });
    SORTED = rows;
    return rows;
  }

  /* أول ملف مطابق لاسم واحد أو أكتر (بنمرّر البنك والاسم مع بعض) */
  function file() {
    var names = Array.prototype.slice.call(arguments).filter(Boolean);
    for (var i = 0; i < names.length; i++) {
      var h = norm(names[i]);
      if (!h) continue;
      var rows = sorted();
      for (var j = 0; j < rows.length; j++) if (hasPhrase(h, rows[j].n)) return rows[j].f;
    }
    return null;
  }

  function url(f) { return 'assets/logos/' + f; }

  /* الخانة: كارت أبيض صغير 62×34 واللوجو جوّاه */
  function html(f) {
    if (!f) return '';
    return '<span class="kind-ico logo-tile"><img src="' + url(f) + '" alt="" loading="lazy" draggable="false"></span>';
  }

  window.Logos = { file: file, html: html, url: url, brands: BRANDS, norm: norm };
})();

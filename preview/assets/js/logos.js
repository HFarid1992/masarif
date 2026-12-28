/* لوجوهات البنوك والمحافظ — ملفات جوّه التطبيق، والاسم اللي كتبه هو اللي بيحددها
   ------------------------------------------------------------
   مفيش رفع صور ولا إعدادات: بنقرا اسم الحساب أو الكارت (عربي أو إنجليزي)
   ونجيب اللوجو المطابق. المطابقة متسامحة: بنشيل الكلمات العامة (بنك / bank /
   حساب / كاش…) وبنطابق الكلمة المميزة، مع مسامحة حرف أو حرفين في الغلط
   («Bank Masr» و«Suez Cana»). لو الاسم يحتمل أكتر من بنك، منخمّنش —
   بنرجّع الشكل الملوّن القديم. والخزنة الكاش ملهاش لوجو.
*/
(function () {
  'use strict';

  /* f: الملف · a: أسماء كاملة بتتطابق حرفيًا · k: كلمات مميزة */
  var BRANDS = [
    { f: 'qnb.svg', a: ['qnb', 'qnb alahli', 'qnb al ahli', 'qnb الاهلي', 'بنك قطر الوطني', 'قطر الوطني', 'قطر الوطني الاهلي'],
      k: ['qnb', 'qatar', 'قطر'] },
    { f: 'cib.svg', a: ['cib', 'سيبتي', 'البنك التجاري الدولي', 'التجاري الدولي', 'commercial international bank'],
      k: ['cib', 'سيبتي', 'commercial', 'التجاري', 'الدولي'] },
    { f: 'nbe.svg', a: ['nbe', 'البنك الاهلي', 'البنك الاهلي المصري', 'الاهلي المصري', 'national bank of egypt'],
      k: ['nbe', 'ahly', 'ahli', 'الاهلي', 'national'] },
    { f: 'banquemisr.png', a: ['بنك مصر', 'banque misr', 'banquemisr', 'bank misr', 'bank masr'],
      k: ['misr', 'masr', 'مصر'] },
    { f: 'banqueducaire.svg', a: ['بنك القاهرة', 'banque du caire', 'banqueducaire'],
      k: ['caire', 'cairo', 'القاهره', 'القاهرة'] },
    { f: 'alexbank.svg', a: ['بنك الاسكندرية', 'الاسكندرية', 'alexbank', 'alex bank'],
      k: ['alex', 'alexandria', 'اسكندريه', 'الاسكندريه', 'الاسكندرية'] },
    { f: 'suezcanal.svg', a: ['بنك قناة السويس', 'قناة السويس', 'suez canal bank', 'scbank'],
      k: ['suez', 'canal', 'السويس', 'قناه', 'قناة'] },
    { f: 'hsbc.svg', a: ['hsbc'], k: ['hsbc'] },
    { f: 'adib.svg', a: ['adib', 'ابو ظبي الاسلامي', 'ابوظبي الاسلامي', 'abu dhabi islamic'],
      k: ['adib'] },
    { f: 'fab.svg', a: ['fab', 'بنك ابو ظبي الاول', 'ابو ظبي الاول', 'first abu dhabi'],
      k: ['fab'] },
    { f: 'saib.png', a: ['saib', 'البنك العربي الدولي', 'societe arabe internationale'], k: ['saib'] },
    { f: 'fawry.png', a: ['فوري', 'fawry'], k: ['fawry', 'فوري'] },
    { f: 'instapay.png', a: ['انستاباي', 'انستا باي', 'instapay', 'insta pay'], k: ['instapay', 'انستاباي', 'انستا'] },
    { f: 'meeza.svg', a: ['ميزة', 'meeza'], k: ['meeza', 'ميزه', 'ميزة'] },
    { f: 'vodafone.svg', a: ['فودافون', 'فودافون كاش', 'vodafone', 'vodafone cash'], k: ['vodafone', 'فودافون'] },
    { f: 'orange.svg', a: ['اورنج', 'اورنج كاش', 'orange', 'orange cash'], k: ['orange', 'اورنج'] },
    { f: 'we.svg', a: ['وي', 'وي باي', 'we', 'we pay', 'المصرية للاتصالات', 'telecom egypt'], k: ['we', 'وي'] },
    { f: 'etisalat.svg', a: ['اتصالات', 'اتصالات كاش', 'etisalat', 'etisalat cash', 'e& money', 'e&'],
      k: ['etisalat', 'اتصالات'] }
  ];

  /* كلمات مالهاش قيمة في التمييز: بنشيلها قبل المطابقة */
  var GENERIC = ['bank', 'banks', 'banking', 'بنك', 'البنك', 'بنكي', 'account', 'acc', 'accounts', 'حساب',
    'حسابي', 'حسابات', 'card', 'cards', 'كارت', 'كروت', 'كريدت', 'credit', 'debit', 'cash', 'كاش',
    'wallet', 'wallets', 'محفظه', 'محفظة', 'محافظ', 'company', 'co', 'ltd', 'the', 'of', 'and', 'eg',
    'egypt', 'main', 'فرع', 'الرئيسي', 'pay', 'payment'];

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

  function tokens(s) {
    var n = norm(s);
    if (!n) return [];
    return n.split(' ').filter(function (w) { return w && GENERIC.indexOf(w) === -1; });
  }

  /* مسافة الحروف — عشان «masr» تلاقي «misr» و«cana» تلاقي «canal» */
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }

  /* الكلمة قريبة كفاية؟ القصير لازم يتطابق تام (we مش هتلاقي Power) */
  function near(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.min(la, lb) <= 3) return false;
    var d = lev(a, b);
    return d <= (Math.max(la, lb) >= 8 ? 2 : 1);
  }

  /* أول ملف مطابق لاسم واحد أو أكتر (بنمرّر البنك والاسم مع بعض) */
  function file() {
    var names = Array.prototype.slice.call(arguments).filter(Boolean);
    if (!names.length) return null;

    var normed = names.map(norm).filter(Boolean);
    var allTokens = [];
    normed.forEach(function (n) { allTokens = allTokens.concat(n.split(' ')); });
    var toks = tokens(names.join(' '));

    /* 1) الاسم كامل = اسم براند معروف */
    for (var i = 0; i < normed.length; i++) {
      for (var b = 0; b < BRANDS.length; b++) {
        for (var a = 0; a < BRANDS[b].a.length; a++) {
          if (normed[i] === norm(BRANDS[b].a[a])) return BRANDS[b].f;
        }
      }
    }

    /* 2) الكلمات المميزة: كل براند بياخد نقطة عن كل كلمة بتدل عليه */
    var scores = {};
    toks.forEach(function (t) {
      BRANDS.forEach(function (brand) {
        var hit = brand.k.some(function (kw) {
          var k = norm(kw);
          if (!k || k.indexOf(' ') !== -1) return false;
          return t === k || near(t, k);
        });
        if (hit) scores[brand.f] = (scores[brand.f] || 0) + 1;
      });
    });

    var best = null, bestScore = 0, tie = false;
    Object.keys(scores).forEach(function (f) {
      if (scores[f] > bestScore) { best = f; bestScore = scores[f]; tie = false; }
      else if (scores[f] === bestScore) tie = true;
    });
    /* اسم يحتمل بنكين = منخمّنش */
    if (!best || tie) return null;
    return best;
  }

  function url(f) { return 'assets/logos/' + f; }

  /* الخانة: كارت أبيض صغير 62×34 واللوجو جوّاه */
  function html(f) {
    if (!f) return '';
    return '<span class="kind-ico logo-tile"><img src="' + url(f) + '" alt="" loading="lazy" draggable="false"></span>';
  }

  window.Logos = { file: file, html: html, url: url, brands: BRANDS, norm: norm, tokens: tokens, near: near };
})();

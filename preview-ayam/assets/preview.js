/* ============================================================
   معاينة اتجاه «دفتر الحساب» — صندوق رمل (sandbox)
   ------------------------------------------------------------
   القواعد اللي الكود ده مسؤول عنها:
   1) كل قراءة وكتابة للتطبيق بتمر من مكان واحد (اللّفافة اللي تحت)،
      وأي مفتاح بيبدأ بـ masarif. بيتحوّل لمفتاح جوه مساحة المعاينة
      masarif.ay. — يعني مفيش أي كتابة على بياناته الحقيقية.
   2) أول فتحة: بناخد نسخة من بياناته الحقيقية ونحطها في الصندوق.
      بعد كده التطبيق شغال على النسخة بس.
   3) «نسخة جديدة من بياناتي» = ياخد نسخة جديدة من الحقيقي (لو اتغيّر).
      «فضّي المعاينة» = يمسح نسخة الصندوق ويبدأ فاضي.
   4) مفيش أي اتصال بقاعدة بيانات: الإعدادات في المعاينة local.
   ============================================================ */
(function () {
  'use strict';

  var NS = 'masarif.ay.';        /* مساحة المعاينة */
  var REAL = 'masarif.';         /* مساحة التطبيق الحقيقي */
  var BASE_KEY = NS + 'base.v1'; /* بصمة النسخة اللي اتعملت منها */
  var DEMO_FLAG = NS + 'demo.v1';

  var store = window.localStorage;
  var nativeGet = store.getItem.bind(store);
  var nativeSet = store.setItem.bind(store);
  var nativeDel = store.removeItem.bind(store);
  var nativeKey = store.key.bind(store);

  var stats = { realReads: 0, realWrites: 0, sandboxWrites: 0, sandboxDeletes: 0 };

  /* مفاتيح الصندوق بتعدّي زي ما هي (عشان اللّفافة تبقى آمنة لو اتنادت مرتين) */
  function isSandboxKey(k) { return String(k).indexOf(NS) === 0; }
  function isAppKey(k) { return !isSandboxKey(k) && String(k).indexOf(REAL) === 0; }
  function toSandbox(k) { return NS + String(k).slice(REAL.length); }

  /* ---------- اللّفافة: المكان الوحيد اللي بيلمس التخزين ---------- */
  var PV = {
    NS: NS,
    stats: stats,
    /* قراءة من الحقيقي — بتتسجّل، ومش بتتكتب */
    realRead: function (key) { stats.realReads++; return nativeGet(key); },
    /* مفاتيح الصندوق */
    keys: function () {
      var out = [];
      for (var i = 0; i < store.length; i++) {
        var k = nativeKey(i);
        if (k && k.indexOf(NS) === 0) out.push(k);
      }
      return out;
    },
    clearSandbox: function () {
      PV.keys().forEach(function (k) { nativeDel(k); stats.sandboxDeletes++; });
    }
  };
  window.PV = PV;

  store.getItem = function (k) {
    /* المعاينة دايمًا غامقة: مفيش تبديل مظهر جوه المعاينة */
    if (String(k) === REAL + 'theme.v1') return 'dark';
    return isAppKey(k) ? nativeGet(toSandbox(k)) : nativeGet(k);
  };
  store.setItem = function (k, v) {
    if (isAppKey(k)) { stats.sandboxWrites++; return nativeSet(toSandbox(k), v); }
    return nativeSet(k, v);
  };
  store.removeItem = function (k) {
    if (isAppKey(k)) { stats.sandboxDeletes++; return nativeDel(toSandbox(k)); }
    return nativeDel(k);
  };
  /* مسح الكل = الصندوق بس. الحقيقي ما بيتلمسش. */
  store.clear = function () { PV.clearSandbox(); };

  /* ---------- نسخة أول فتحة ---------- */
  function copyFromReal(force) {
    var real = PV.realRead('masarif.db.v1');
    if (!real) return false;
    if (!force && nativeGet(NS + 'db.v1')) return false;
    nativeSet(NS + 'db.v1', real);
    nativeSet(BASE_KEY, JSON.stringify({ at: new Date().toISOString(), bytes: real.length }));
    nativeDel(DEMO_FLAG);
    return true;
  }

  var firstCopy = copyFromReal(false);

  /* ---------- بيانات تجريبية لو مفيش حاجة أصلاً (مش بتتحفظ في الحقيقي) ---------- */
  function seedDemo() {
    try {
      if (!window.M || !M.db || (M.db.transactions && M.db.transactions.length)) return false;
      if (nativeGet(DEMO_FLAG)) return false;
      var cash = M.cashAccount();
      if (!cash) return false;
      var bank = M.addAccount({ name: 'حساب CIB', kind: 'bank', opening: 28400, color: '#3c5aa8' });
      var wallet = M.addAccount({ name: 'محفظة فودافون', kind: 'wallet', opening: 6650, color: '#a63a6b' });
      var names = ['إيجار', 'أكل وشرب', 'مواصلات', 'كهربا', 'نت', 'موبايل', 'هدوم', 'دوا'];
      var ids = names.map(function (n) { var c = M.addCategory(n, 'expense'); return c && c.id; }).filter(Boolean);
      var incCat = (M.categories('income')[0] || {}).id;
      function exp(a, c, d, n) { M.addTxn({ type: 'expense', date: d, categoryId: c || null, amount: a, accountId: cash.id, payKind: 'account', note: n || '' }); }
      function inc(a, d, n) { M.addTxn({ type: 'income', date: d, categoryId: incCat, amount: a, accountId: cash.id, note: n || '' }); }
      exp(5000, ids[0], '2026-12-11', 'إيجار الشقة'); exp(3000, ids[1], '2026-12-12', 'سوبر ماركت');
      exp(2000, ids[2], '2026-12-13', 'بنزين'); exp(1500, ids[3], '2026-12-14', 'فاتورة كهربا');
      exp(1000, ids[4], '2026-12-15', 'نت البيت'); exp(800, ids[5], '2026-12-16', 'موبايل فودافون');
      exp(600, ids[6], '2026-12-17', 'هدوم'); exp(400, ids[7], '2026-12-18', 'دوا من الصيدلية');
      exp(250, null, '2026-12-20', 'من غير فئة');
      inc(20000, '2026-12-05', 'مرتب ديسمبر');
      exp(9000, ids[1], '2026-11-10'); inc(9000, '2026-11-05');
      exp(6000, ids[0], '2026-10-10'); inc(6000, '2026-10-05');
      exp(12000, ids[0], '2026-09-10'); inc(15000, '2026-09-05');
      exp(4000, ids[3], '2026-08-10'); inc(4000, '2026-08-05');
      exp(2000, ids[1], '2026-07-10'); inc(2000, '2026-07-05');
      var saib = M.addCard({ name: 'Bank Saib', bank: 'Bank Saib', limit: 50000, statementDay: 20, dueDay: 25, minPercent: 5, color: '#5b45a8' });
      M.addCard({ name: 'Bank CIB', bank: 'CIB', limit: 80000, statementDay: 20, dueDay: 25, minPercent: 5, color: '#6b7a8f', installments: [{ id: 'inst1', label: 'موبايل', monthly: 900, monthsLeft: 4 }] });
      M.addTxn({ type: 'expense', date: '2026-12-10', categoryId: ids[1], amount: 3366, payKind: 'card', cardId: saib.id, note: 'مشتريات كارت سايب' });
      M.addParty('Archibloom');
      M.addTxn({ type: 'expense', date: '2026-12-10', categoryId: ids[1], amount: 30000, accountId: cash.id, payKind: 'account', note: 'باقي مديونيه ارك بلوم', partyItem: 'باقي مديونيه ارك بلوم', thirdParty: { name: 'Archibloom', owed: 30000, collected: 14762.79 } });
      M.addParty('شركة النور');
      M.addTxn({ type: 'expense', date: '2026-12-11', categoryId: ids[1], amount: 5000, accountId: cash.id, payKind: 'account', note: 'توريد أ', partyItem: 'توريد أ', thirdParty: { name: 'شركة النور', owed: 5000, collected: 0 } });
      M.db.budgets = [{ categoryId: ids[0], amount: 4000 }, { categoryId: ids[1], amount: 4000 }];
      nativeSet(DEMO_FLAG, '1');
      return true;
    } catch (e) {
      if (window.console) console.warn('preview demo seed failed', e);
      return false;
    }
  }

  /* ---------- شريط المعاينة: نص الحالة والأزرار ---------- */
  function note(txt) {
    var n = document.getElementById('ay-note');
    if (n) n.textContent = txt || '';
  }

  function wire() {
    var reset = document.querySelector('[data-pv-reset]');
    var clear = document.querySelector('[data-pv-clear]');
    if (reset) reset.addEventListener('click', function () {
      if (!window.confirm('نجيب نسخة جديدة من بياناتك الحقيقية؟ أي حاجة سجلتها في المعاينة هتتشال.')) return;
      var ok = copyFromReal(true);
      window.location.reload();
      if (!ok) note(' · مفيش بيانات محفوظة على الجهاز');
    });
    if (clear) clear.addEventListener('click', function () {
      if (!window.confirm('تفضّي المعاينة كلها وتبدأ من الصفر؟ بياناتك الحقيقية مش هتتأثر.')) return;
      PV.clearSandbox();
      nativeSet(DEMO_FLAG, '1');   /* مفيش بيانات تجريبية بعد التفريغ */
      window.location.reload();
    });
  }

  /* ---------- تشغيل: بعد ما التطبيق يقوم ---------- */
  /* المعاينة فاتحة (ورق) دايمًا — بنثبّتها قبل الرسم وبعد ما التطبيق يقوم */
  function forceLight() {
    try {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.style.colorScheme = 'light';
      nativeSet(NS + 'theme.v1', 'light');
    } catch (e) {}
  }
  forceLight();

  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (window.App && window.App.ready && window.M && M.db) {
      clearInterval(timer);
      forceLight();
      wire();
      var hadData = M.db.transactions && M.db.transactions.length > 0;
      if (!hadData && seedDemo()) {
        note(' · مفيش بيانات على الجهاز، اللي شايفه بيانات تجريبية');
        try { App.route(); } catch (e) {}
      } else if (firstCopy) {
        note(' · المعاينة شغالة على نسخة من بياناتك');
      }
      return;
    }
    if (tries > 200) clearInterval(timer);
  }, 150);
})();

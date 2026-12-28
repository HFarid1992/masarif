/* معاينة اتجاه «دفتر الحساب» — قراءة فقط
   ------------------------------------------------------------
   القواعد:
   1) مفيش أي كتابة على التخزين: أي setItem/removeItem على مفاتيح masarif.* بيترمي.
   2) مفيش أي اتصال بأي قاعدة بيانات: التخزين البديل بيقرا نسخة الجهاز بس.
   3) لو مفيش بيانات محفوظة على الجهاز، بنعرض بيانات تجريبية في الذاكرة (مش بتتحفظ).
*/
(function () {
  'use strict';

  var PREFIX = 'masarif.';
  var blocked = 0;

  /* ---------- 1) قفل الكتابة على التخزين ---------- */
  try {
    var ls = window.localStorage;
    var _set = ls.setItem.bind(ls);
    var _rm = ls.removeItem.bind(ls);
    ls.setItem = function (k, v) { if (String(k).indexOf(PREFIX) === 0) { blocked++; return; } return _set(k, v); };
    ls.removeItem = function (k) { if (String(k).indexOf(PREFIX) === 0) { blocked++; return; } return _rm(k); };
    ls.clear = function () { blocked++; };
  } catch (e) { /* متصفح منع التخزين أصلاً */ }
  window.__pvBlocked = function () { return blocked; };
  window.PREVIEW = { readOnly: true };

  /* ---------- 2) تخزين بديل: قراءة من الجهاز، وحفظ بيترمي ---------- */
  function readDb() {
    try {
      var raw = localStorage.getItem('masarif.db.v1');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  var readOnlyAdapter = {
    kind: 'local',
    readOnly: true,
    load: function () { return Promise.resolve(readDb()); },
    save: function () { return Promise.resolve(true); },
    clear: function () { return Promise.resolve(true); }
  };

  if (window.Store && Store.create) {
    Store.create = function () { return Promise.resolve(readOnlyAdapter); };
  }
  if (window.Store && Store.saveConfig) {
    Store.saveConfig = function () { return {}; };
  }

  /* ---------- 3) بيانات تجريبية لو الجهاز فاضي ---------- */
  function seedDemo() {
    try {
      if (!window.M || !M.db || (M.db.transactions && M.db.transactions.length)) return false;
      var cash = M.cashAccount();
      if (!cash) return false;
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
      return true;
    } catch (e) {
      if (window.console) console.warn('preview demo seed failed', e);
      return false;
    }
  }

  function note(txt) {
    var n = document.getElementById('pv-note');
    if (n && txt) n.textContent = txt;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (window.App && window.App.ready && window.M && M.db) {
      clearInterval(timer);
      var hadData = M.db.transactions && M.db.transactions.length > 0;
      if (!hadData && seedDemo()) {
        note(' · مفيش بيانات محفوظة على الجهاز، اللي شايفه بيانات تجريبية');
        try { App.route(); } catch (e) {}
      }
      return;
    }
    if (tries > 200) clearInterval(timer);
  }, 150);
})();

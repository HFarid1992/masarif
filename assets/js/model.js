/* الموديل: البيانات، الحسابات، والتعديلات */
(function () {
  'use strict';

  var U = window.U;

  var PALETTE = ['#0e7c6b', '#3c7dd9', '#d98b3a', '#a15fb0', '#d95f6a', '#4aa3a3', '#8a8f3c', '#6b7a8f', '#c26b9a', '#5b8c5a', '#9c7a4a', '#4f6bd8'];

  /* الحركة محتاجة حساب؟ — السلفة على كارت بتتحسب على الكارت مش على حساب */
  function needsAccOf(t) {
    return (t.type === 'income' || t.type === 'collect' || t.type === 'cardpay' || t.type === 'transfer' ||
      (t.type === 'expense' && t.payKind !== 'card') || (t.type === 'loan' && t.payKind !== 'card'));
  }

  /* توحيد الاسم للمقارنة: تشكيل/تطويل/همزات/ة/ى + مسافات + حالة الحروف */
  function normName(x) {
    return String(x == null ? '' : x)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A')
      .replace(/\u0629/g, '\u0647').replace(/\u0624/g, '\u0648')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  /* لون صالح بس (#abc أو #aabbcc) — وإلا فاضي */
  function cleanColor(x) {
    var v = String(x == null ? '' : x).trim();
    if (!v) return '';
    if (v.charAt(0) !== '#') v = '#' + v;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    return '';
  }
  /* الاسم النضيف اللي بيتخزن */
  function cleanName(x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); }

  /* ============================ البيانات التجريبية ============================ */
  function seed() {
    var today = new Date();
    var Y = today.getFullYear(), Mo = today.getMonth(), TD = today.getDate();

    function day(off, d) {
      var last = new Date(Y, Mo - off + 1, 0).getDate();
      var dt = new Date(Y, Mo - off, Math.min(d, last));
      return U.isoOf(dt);
    }
    function keep(off, d) { return !(off === 0 && d > TD); }

    var accounts = [
      { id: 'acc-cash', name: 'خزنة الكاش', bank: '—', kind: 'cash', opening: 5000, color: '#0e7c6b', note: 'فلوس الكاش اللي معاك' },
      { id: 'acc-nbe', name: 'حساب البنك الأهلي', bank: 'البنك الأهلي المصري', kind: 'bank', opening: 42000, color: '#3c7dd9', note: 'حساب جاري — الراتب بينزل هنا' },
      { id: 'acc-bmisr', name: 'حساب بنك مصر', bank: 'بنك مصر', kind: 'bank', opening: 68500, color: '#4aa3a3', note: 'حساب توفير' },
      { id: 'acc-cib', name: 'حساب CIB', bank: 'CIB', kind: 'bank', opening: 31200, color: '#6b7a8f', note: 'حساب جاري' },
      { id: 'acc-wallet', name: 'فودافون كاش', bank: 'Vodafone', kind: 'wallet', opening: 2350, color: '#d95f6a', note: 'محفظة موبايل' }
    ];

    var cards = [
      {
        id: 'card-nbe', name: 'فيزا الأهلي', bank: 'البنك الأهلي المصري', limit: 60000,
        statementDay: 25, dueDay: 10, minPercent: 5, color: '#3c7dd9',
        installments: [{ id: 'inst-1', label: 'لابتوب', monthly: 1250, monthsLeft: 8 }]
      },
      {
        id: 'card-cib', name: 'ماستر CIB', bank: 'CIB', limit: 45000,
        statementDay: 28, dueDay: 15, minPercent: 5, color: '#6b7a8f',
        installments: [{ id: 'inst-2', label: 'موبايل', monthly: 900, monthsLeft: 4 }]
      },
      {
        id: 'card-bmisr', name: 'كارت بنك مصر', bank: 'بنك مصر', limit: 25000,
        statementDay: 5, dueDay: 20, minPercent: 5, color: '#4aa3a3',
        installments: []
      }
    ];

    var cats = [
      ['cat-food', 'أكل وشرب', 'expense', 4500],
      ['cat-trans', 'مواصلات وبنزين', 'expense', 1500],
      ['cat-bills', 'فواتير (كهربا ونت)', 'expense', 1800],
      ['cat-rent', 'إيجار', 'expense', 6500],
      ['cat-health', 'صحة', 'expense', 800],
      ['cat-clothes', 'ملابس', 'expense', 1200],
      ['cat-fun', 'ترفيه وخروجات', 'expense', 900],
      ['cat-home', 'مستلزمات منزل', 'expense', 700],
      ['cat-gift', 'هدايا', 'expense', 500],
      ['cat-edu', 'تعليم وكورسات', 'expense', 600],
      ['cat-other', 'أخرى', 'expense', 500],
      ['inc-salary', 'راتب', 'income', 0],
      ['inc-free', 'شغل حر', 'income', 0],
      ['inc-other', 'دخل آخر', 'income', 0]
    ].map(function (c, i) {
      return { id: c[0], name: c[1], kind: c[2], color: PALETTE[i % PALETTE.length] };
    });

    var budgets = cats.filter(function (c) { return c.kind === 'expense'; }).map(function (c, i) {
      var map = { 'cat-food': 4500, 'cat-trans': 1500, 'cat-bills': 1800, 'cat-rent': 6500, 'cat-health': 800, 'cat-clothes': 1200, 'cat-fun': 900, 'cat-home': 700, 'cat-gift': 500, 'cat-edu': 600, 'cat-other': 500 };
      return { categoryId: c.id, amount: map[c.id] || 0 };
    });

    var txns = [];
    function add(off, d, t) {
      if (!keep(off, d)) return;
      t.id = 'txn-' + off + '-' + d + '-' + txns.length + '-' + Math.random().toString(36).slice(2, 6);
      t.date = day(off, d);
      t.qty = t.qty || 1;
      t.unitPrice = t.unitPrice || t.amount;
      t.createdAt = t.date;
      txns.push(t);
    }

    var FACTOR = { 5: 1.08, 4: 0.92, 3: 1.15, 2: 0.86, 1: 1.07, 0: 1 };
    function amt(v, off) { return Math.max(1, Math.round(v * (FACTOR[off] || 1) / 5) * 5); }

    [5, 4, 3, 2, 1, 0].forEach(function (off) {
      var A = function (v) { return amt(v, off); };
      add(off, 1, { type: 'income', categoryId: 'inc-salary', note: 'راتب الشهر', amount: 28000, accountId: 'acc-nbe', payKind: 'account' });
      add(off, 2, { type: 'expense', categoryId: 'cat-rent', note: 'إيجار الشقة', amount: 6500, accountId: 'acc-nbe', payKind: 'account' });
      add(off, 3, { type: 'expense', categoryId: 'cat-food', note: 'سوبر ماركت', amount: A(640), accountId: 'acc-cash', payKind: 'account' });
      add(off, 4, { type: 'expense', categoryId: 'cat-trans', note: 'بنزين', amount: A(600), cardId: 'card-nbe', payKind: 'card' });
      add(off, 5, { type: 'expense', categoryId: 'cat-bills', note: 'اشتراك النت', amount: 400, cardId: 'card-cib', payKind: 'card' });
      add(off, 6, { type: 'expense', categoryId: 'cat-bills', note: 'فاتورة الموبايل', amount: 250, accountId: 'acc-wallet', payKind: 'account' });
      add(off, 7, { type: 'expense', categoryId: 'cat-fun', note: 'عشا بره', amount: A(320), cardId: 'card-nbe', payKind: 'card' });
      add(off, 8, { type: 'expense', categoryId: 'cat-bills', note: 'فاتورة الكهربا', amount: A(380), accountId: 'acc-nbe', payKind: 'account' });
      add(off, 9, { type: 'expense', categoryId: 'cat-food', note: 'خضار وفاكهة', amount: A(415), accountId: 'acc-cash', payKind: 'account' });
      add(off, 10, { type: 'transfer', note: 'سحب كاش من البنك', amount: 5000, accountId: 'acc-nbe', toAccountId: 'acc-cash' });
      add(off, 11, { type: 'expense', categoryId: 'cat-health', note: 'دوا من الصيدلية', amount: A(260), accountId: 'acc-cash', payKind: 'account' });
      add(off, 11, { type: 'cardpay', note: 'سداد جزء من فيزا الأهلي', amount: 1500, accountId: 'acc-nbe', toCardId: 'card-nbe' });
      add(off, 12, { type: 'expense', categoryId: 'cat-clothes', note: 'هدوم', amount: A(950), cardId: 'card-cib', payKind: 'card' });
      add(off, 16, { type: 'expense', categoryId: 'cat-food', note: 'سوبر ماركت الشهر', amount: A(720), cardId: 'card-nbe', payKind: 'card' });
      add(off, 18, { type: 'expense', categoryId: 'cat-trans', note: 'بنزين وتاكسي', amount: A(550), accountId: 'acc-cash', payKind: 'account' });
      add(off, 19, { type: 'expense', categoryId: 'cat-fun', note: 'سينما', amount: A(300), cardId: 'card-nbe', payKind: 'card' });
      add(off, 20, { type: 'expense', categoryId: 'cat-home', note: 'مستلزمات تنظيف', amount: A(430), accountId: 'acc-cash', payKind: 'account' });
      add(off, 21, { type: 'expense', categoryId: 'cat-food', note: 'مطعم', amount: A(480), accountId: 'acc-cash', payKind: 'account' });
      add(off, 22, { type: 'expense', categoryId: 'cat-edu', note: 'كورس أونلاين', amount: A(350), cardId: 'card-bmisr', payKind: 'card' });
      add(off, 23, { type: 'expense', categoryId: 'cat-food', note: 'بقالة', amount: A(380), accountId: 'acc-cash', payKind: 'account' });
      if (off % 2 === 0) add(off, 12, { type: 'income', categoryId: 'inc-free', note: 'شغل تصميم', amount: off === 0 ? 4500 : 5500, accountId: 'acc-cib', payKind: 'account' });
      if (off >= 1) add(off, 14, { type: 'expense', categoryId: 'cat-other', note: 'تليفون لصاحبي أحمد', amount: 3000, cardId: 'card-cib', payKind: 'card', thirdParty: { name: 'أحمد', owed: 3000, collected: off === 1 ? 1000 : 0 } });
      if (off >= 2) add(off, 24, { type: 'expense', categoryId: 'cat-gift', note: 'هدية عيد ميلاد', amount: A(400), accountId: 'acc-cash', payKind: 'account' });
      if (off === 3) add(off, 15, { type: 'income', categoryId: 'inc-other', note: 'إيجار شقة قديمة', amount: 3000, accountId: 'acc-bmisr', payKind: 'account' });
    });

    txns.sort(function (a, b) { return a.date < b.date ? 1 : -1; });

    return {
      version: 1,
      createdAt: new Date().toISOString(),
      demo: true,
      settings: { currency: 'EGP', locale: 'ar-EG' },
      accounts: accounts,
      cards: cards,
      parties: [{ id: 'party-1', name: 'أحمد' }],
      categories: cats,
      budgets: budgets,
      transactions: txns
    };
  }

  /* أصناف البداية — بنستخدمها في أول تشغيل وفي زرار «رجّع الافتراضيات» */
  var DEFAULT_CATS = [
    ['أكل وشرب', 'expense', PALETTE[0]],
    ['مواصلات', 'expense', PALETTE[1]],
    ['فواتير', 'expense', PALETTE[2]],
    ['أخرى', 'expense', PALETTE[3]],
    ['راتب', 'income', PALETTE[5]],
    ['دخل آخر', 'income', PALETTE[6]]
  ];

  function defaultCashAccount() {
    return { id: U.uid('acc'), name: 'خزنة الكاش', bank: '—', kind: 'cash', opening: 0, color: '#0e7c6b', note: '' };
  }

  /* فاضي تمامًا: مفيش حركات ولا حسابات ولا كروت ولا أطراف ولا ميزانيات ولا أصناف */
  function bareDb() {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      demo: false,
      settings: { currency: 'EGP', locale: 'ar-EG' },
      accounts: [],
      cards: [],
      parties: [],
      categories: [],
      budgets: [],
      transactions: []
    };
  }

  /* أول تشغيل: فاضي + الأصناف الافتراضية + خزنة كاش */
  function emptyDb() {
    var db = bareDb();
    DEFAULT_CATS.forEach(function (c) {
      db.categories.push({ id: U.uid('cat'), name: c[0], kind: c[1], color: c[2] });
    });
    db.accounts.push(defaultCashAccount());
    return db;
  }

  /* اسم بند الحركة اللي من غير بند: البيان والتاريخ */
  function looseLabel(t) {
    var s = String(t.note || '').trim();
    if (!s) s = t.categoryId ? (M.catLabel(t.categoryId) || 'حركة') : 'حركة';
    var d = t.date ? U.fmtDate(t.date) : '';
    return d ? s + ' · ' + d : s;
  }

  /* ============================ الموديل ============================ */
  var M = {
    db: null,
    adapter: null,
    state: { month: U.thisMonth(), txFilter: { type: 'all', src: 'all', srcType: 'all', q: '' }, editingId: null },
    PALETTE: PALETTE,
    normName: normName,
    cleanName: cleanName,
    cleanColor: cleanColor,
    /* أول عنصر في القايمة بنفس الاسم (بعد التوحيد) — إلا العنصر المستثنى */
    dupIn: function (list, name, excludeId) {
      var n = normName(name);
      if (!n) return null;
      var hit = null;
      (list || []).forEach(function (x) {
        if (hit || !x || x.id === excludeId) return;
        if (normName(x.name) === n) hit = x;
      });
      return hit;
    },

    init: function (adapter, db) {
      M.adapter = adapter;
      needsSave = false;
      M.db = normalize(db);
      M.state.month = U.thisMonth();
      /* حقل اتكمّل في normalize (زي بداية المتابعة) لازم يتثبت على السيرفر،
         وإلا هيتحسب من جديد كل مرة بيفتح فيها التطبيق */
      if (needsSave) { needsSave = false; M.persist(); }
    },

    seed: seed,
    empty: emptyDb,

    /* ---------- الصلاحية ---------- */
    /* المالك بيعدّل كل حاجة. العضو صلاحياته مفصّلة، والمنع الحقيقي على
       قاعدة البيانات: كل عملية بتروح للسيرفر وبيتراجع عليها هناك. */
    canWrite: function () {
      return !(window.Auth && Auth.canEdit) || Auth.canEdit();
    },
    can: function (what) {
      return !(window.Auth && Auth.can) || Auth.can(what);
    },
    isMember: function () {
      return !!(window.Auth && Auth.configured && Auth.configured() && !Auth.isOwner());
    },
    ops: [],
    op: function (o) { if (M.isMember()) M.ops.push(o); },
    flushOps: function () {
      if (!M.isMember()) return Promise.resolve(false);
      if (M._flushing) { M._again = true; return M._flushing; }
      if (!M.ops.length) return Promise.resolve(true);
      var batch = M.ops.slice();
      M.ops = [];
      var rowId = Store.config().rowId;
      M._flushing = Auth.applyOps(rowId, batch).then(function (data) {
        if (data) M.db = normalize(data);
        M._flushing = null;
        document.dispatchEvent(new CustomEvent('db:saved', { detail: { at: new Date() } }));
        if (M._again) { M._again = false; return M.flushOps(); }
        if (M.ops.length) return M.flushOps();
        return true;
      }).catch(function (e) {
        M._flushing = null;
        M.ops = [];
        U.toast(e.message || 'مش مسموح بالعملية دي.', 'err');
        return M.reload();
      });
      return M._flushing;
    },
    reload: function () {
      if (!M.adapter) return Promise.resolve(false);
      return M.adapter.load().then(function (db) {
        M.db = normalize(db);
        if (window.App && App.render) App.render();
        return true;
      });
    },
    denied: function (msg) {
      U.toast(msg || 'حسابك للاطلاع فقط — مفيش تعديل.', 'err');
      return null;
    },
    actorName: function () {
      var em = (window.Auth && Auth.email) ? Auth.email() : '';
      return em || M.deviceName();
    },

    /* ---------- حفظ ---------- */
    persist: U.debounce(function () {
      if (!M.canWrite()) return;
      M.saveNow();
    }, 220),
    saveNow: function () {
      if (!M.adapter) return Promise.resolve(false);
      if (M.isMember()) return M.flushOps();
      if (!M.canWrite()) return Promise.resolve(false);
      var payload = JSON.parse(JSON.stringify(M.db));
      return M.adapter.save(payload).then(function () {
        M.pendingSave(null);
        document.dispatchEvent(new CustomEvent('db:saved', { detail: { at: new Date() } }));
        return true;
      }).catch(function (e) {
        /* الحفظ على السيرفر فشل: التغيير بيفضل على الجهاز بعلامة «مش متزامن»،
           ومش بنقول للمستخدم إنه نجح وهو مش متزامن */
        M.pendingSave(payload);
        if (window.App && App.markUnsynced) App.markUnsynced();
        U.toast('التغيير اتحفظ على جهازك بس — مش متزامن مع السيرفر. ' + (e.message || ''), 'err');
        return false;
      });
    },

    /* نسخة محلية للتغييرات اللي السيرفر رفضها أو الشبكة قطعت قبلها */
    pendingSave: function (db) {
      try {
        if (db) localStorage.setItem('masarif.pending.v1', JSON.stringify({ at: new Date().toISOString(), db: db }));
        else localStorage.removeItem('masarif.pending.v1');
      } catch (e) {}
    },
    readPending: function () {
      try {
        var raw = localStorage.getItem('masarif.pending.v1');
        if (!raw) return null;
        var p = JSON.parse(raw);
        return (p && p.db && p.db.transactions) ? p : null;
      } catch (e) { return null; }
    },
    retrySave: function () {
      if (!M.adapter) return Promise.resolve(false);
      var p = M.readPending();
      var payload = JSON.parse(JSON.stringify(p ? p.db : M.db));
      return M.adapter.save(payload).then(function () {
        M.pendingSave(null);
        if (p) { M.db = normalize(payload); if (window.App && App.render) App.render(); }
        document.dispatchEvent(new CustomEvent('db:saved', { detail: { at: new Date() } }));
        U.toast('اتزامن مع السيرفر', 'ok');
        return true;
      }).catch(function (e) {
        U.toast('لسه مش متزامن: ' + (e.message || e), 'err');
        return false;
      });
    },

    /* ---------- السجل ---------- */
    deviceName: function () {
      try { return localStorage.getItem('masarif.device') || 'أنا'; } catch (e) { return 'أنا'; }
    },
    setDeviceName: function (n) {
      try { localStorage.setItem('masarif.device', n || 'أنا'); } catch (e) {}
    },
    log: function (kind, action, summary, details) {
      if (!M.canWrite()) return;
      if (M.isMember()) return;   // السجل بيتكتب على السيرفر مع كل عملية
      M.db.log = M.db.log || [];
      var e = {
        id: U.uid('log'), at: new Date().toISOString(),
        kind: kind || 'txn', action: action || '', summary: summary || '', by: M.actorName()
      };
      if (details && details.length) e.details = details;
      M.db.log.unshift(e);
      if (M.db.log.length > 3000) M.db.log.length = 3000;
      M.persist();
    },
    /* تفاصيل حركة تتخزن في السجل — عشان السطر الجماعي يبقى قابل للفتح */
    txnDetail: function (t) {
      var label = { expense: 'مصروف', income: 'دخل', loan: 'سلفة', transfer: 'تحويل', cardpay: 'سداد كارت', collect: 'تحصيل' }[t.type] || t.type;
      return {
        type: label,
        amount: U.num(t.amount),
        date: t.date || '',
        party: (t.thirdParty && t.thirdParty.name) || '',
        item: t.partyItem || '',
        note: t.note || ''
      };
    },
    txnSummary: function (t) {
      var label = { expense: 'مصروف', income: 'دخل', loan: 'سلفة', transfer: 'تحويل', cardpay: 'سداد كارت', collect: 'تحصيل' }[t.type] || t.type;
      var s = label + ' ' + U.money(t.amount);
      if (t.note) s += ' — ' + t.note;
      if (t.thirdParty && t.thirdParty.name) s += ' (' + t.thirdParty.name + ')';
      return s;
    },

    /* ---------- بحث ---------- */
    account: function (id) { return M.db.accounts.filter(function (a) { return a.id === id; })[0] || null; },
    card: function (id) { return M.db.cards.filter(function (c) { return c.id === id; })[0] || null; },
    category: function (id) { return M.db.categories.filter(function (c) { return c.id === id; })[0] || null; },
    categories: function (kind) {
      return M.db.categories.filter(function (c) { return !kind || c.kind === kind; }).sort(byOrder);
    },
    /* ---------- أصناف على مستويين: صنف رئيسي وجواه بنود ---------- */
    isMain: function (c) { return !!c && !c.parentId; },
    mainCats: function (kind) {
      return M.db.categories.filter(function (c) { return !c.parentId && (!kind || c.kind === kind); }).sort(byOrder);
    },
    childrenOf: function (mainId) { return M.db.categories.filter(function (c) { return c.parentId === mainId; }).sort(byOrder); },
    /* ---------- بنود الأطراف: كل شخص ليه بنود (سلفة يناير، سلفة مواصلات...) ---------- */
    partyByName: function (name) {
      var n = String(name || '').trim();
      return (M.db.parties || []).filter(function (p) { return p.name === n; })[0] || null;
    },
    partyItems: function (name) {
      var p = M.partyByName(name);
      if (!p || !p.items) return [];
      return p.items.slice().sort(function (a, b) {
        var ao = Number(a.order), bo = Number(b.order);
        if (!isFinite(ao)) ao = 1e9;
        if (!isFinite(bo)) bo = 1e9;
        return ao - bo;
      });
    },
    /* لون الصنف: البند بياخد لون صنفه الرئيسي إجباري — مالوش لون لوحده */
    catColor: function (c) {
      if (!c) return '#8b9a95';
      if (c.parentId) {
        var p = M.category(c.parentId);
        if (p && p.color) return p.color;
      }
      return c.color || '#8b9a95';
    },
    /* أخوات الصنف: نفس المستوى ونفس النوع، بترتيبهم */
    siblingsOf: function (c) {
      if (!c) return [];
      return M.db.categories.filter(function (x) {
        return (x.parentId || null) === (c.parentId || null) && x.kind === c.kind;
      }).sort(byOrder);
    },
    /* ترتيب يدوي: حرّك صنف فوق/تحت جوّه أخواته */
    moveCategory: function (id, dir) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تعدل أصناف.');
      var c = M.category(id);
      if (!c) return false;
      var sib = M.siblingsOf(c);
      var i = sib.indexOf(c);
      var j = i + (dir < 0 ? -1 : 1);
      if (i < 0 || j < 0 || j >= sib.length) return false;
      sib.splice(i, 1);
      sib.splice(j, 0, c);
      applyOrder(sib, 'رتّب الأصناف', (c.parentId ? 'رتّب بنود «' + (M.category(c.parentId) || {}).name + '»' : 'رتّب الأصناف الرئيسية'));
      return true;
    },
    /* السحب والإفلات: حط الصنف قبل أو بعد صنف تاني في نفس المستوى */
    /* ترتيب الحسابات بالسحب: حط الحساب قبل أو بعد حساب تاني — الترتيب بيتحفظ مع البيانات */
    accountsOrdered: function () {
      return (M.db.accounts || []).slice().sort(function (a, b) {
        var ao = Number(a.order), bo = Number(b.order);
        if (!isFinite(ao)) ao = 1e9;
        if (!isFinite(bo)) bo = 1e9;
        if (ao !== bo) return ao - bo;
        return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
      });
    },
    /* ---------- ألوان البراند الرسمية (المصادر في تقرير التسليم) ---------- */
    BRANDS: [
      { re: /fawry|فوري/i, hex: '#FFD300', name: 'Fawry' },
      { re: /etisalat|اتصالات/i, hex: '#E5090B', name: 'Etisalat Money', solid: true },
      { re: /suez|سويس|قناة السويس/i, hex: '#1F4CB4', name: 'Suez Canal Bank' },
      { re: /\bcib\b/i, hex: '#F58420', name: 'CIB' },
      { re: /\bfab\b|first abu dhabi/i, hex: '#0B233F', name: 'FAB' },
      { re: /saib/i, hex: '#CFAD88', name: 'SAIB' },
      { re: /masr/i, hex: '#00B0A8', name: 'Banque Misr' }
    ],
    /* نفس لون البراند، ولو غامق أوي على الوضع الغامق بنفتّحه بنفس درجة اللون */
    /* العلامات اللي أيقونتها بتترسم بلون صريح كامل (مش تدرّج شفاف) */
    /* لون افتراضي ثابت واحد لكل التطبيق — للحسابات والكروت اللي ملهاش لون براند معروف */
    DEFAULT_TINT: '#6b7a8f',
    /* لون عرض الحساب/الكارت: لون البراند لو معروف، وإلا اللون الافتراضي الثابت */
    tintOf: function (name) { return M.brandColor(name) || M.DEFAULT_TINT; },
    brandSolid: function (name) {
      var n = String(name || '');
      for (var i = 0; i < M.BRANDS.length; i++) {
        if (M.BRANDS[i].re.test(n)) return M.BRANDS[i].solid === true;
      }
      return false;
    },
    brandColor: function (name) {
      var n = String(name || '');
      var hex = '';
      for (var i = 0; i < M.BRANDS.length; i++) {
        if (M.BRANDS[i].re.test(n)) { hex = M.BRANDS[i].hex; break; }
      }
      if (!hex) return '';
      /* العلامات اللي لونها صريح بتفضل بنفس الدرجة في الفاتح والدارك */
      for (var j = 0; j < M.BRANDS.length; j++) {
        if (M.BRANDS[j].hex === hex && M.BRANDS[j].solid === true) return hex;
      }
      if (document.documentElement.getAttribute('data-theme') !== 'dark') return hex;
      var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      var lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (lum >= 0.28) return hex;
      var k = 0.62;
      function mix(v) { return Math.round(v + (255 - v) * k); }
      function h2(v) { var t = v.toString(16); return t.length < 2 ? '0' + t : t; }
      return '#' + h2(mix(r)) + h2(mix(g)) + h2(mix(b));
    },
    /* ترتيب الحسابات من قايمة ids (بعد السحب) */
    setAccountOrder: function (ids) {
      if (!M.can('edit_accounts')) return M.denied('مش مسموح لك تعدّل الحسابات.');
      if (!ids || !ids.length) return false;
      var map = {};
      (M.db.accounts || []).forEach(function (a) { map[a.id] = a; });
      var list = ids.map(function (id) { return map[id]; }).filter(Boolean);
      var changed = false;
      list.forEach(function (a, i) { if (Number(a.order) !== i) { a.order = i; changed = true; } });
      if (!changed) return false;
      M.log('setup', 'رتّب', 'ترتيب الحسابات');
      M.persist();
      return true;
    },
    /* ترتيب الكروت من قايمة ids */
    setCardOrder: function (ids) {
      if (!M.can('edit_cards')) return M.denied('مش مسموح لك تعدّل الكروت.');
      if (!ids || !ids.length) return false;
      var map = {};
      (M.db.cards || []).forEach(function (c) { map[c.id] = c; });
      var list = ids.map(function (id) { return map[id]; }).filter(Boolean);
      var changed = false;
      list.forEach(function (c, i) { if (Number(c.order) !== i) { c.order = i; changed = true; } });
      if (!changed) return false;
      M.log('setup', 'رتّب', 'ترتيب الكروت');
      M.persist();
      return true;
    },
    /* ترتيب الكروت بالسحب */
    cardsOrdered: function () {
      return (M.db.cards || []).slice().sort(function (a, b) {
        var ao = Number(a.order), bo = Number(b.order);
        if (!isFinite(ao)) ao = 1e9;
        if (!isFinite(bo)) bo = 1e9;
        if (ao !== bo) return ao - bo;
        return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
      });
    },
    moveCardTo: function (id, targetId, after) {
      if (!M.can('edit_cards')) return M.denied('مش مسموح لك تعدّل الكروت.');
      if (!id || id === targetId) return false;
      var list = M.cardsOrdered();
      var from = -1;
      list.forEach(function (c, i) { if (c.id === id) from = i; });
      if (from < 0) return false;
      var moved = list.splice(from, 1)[0];
      var at = -1;
      list.forEach(function (c, i) { if (c.id === targetId) at = i; });
      if (at < 0) return false;
      list.splice(after ? at + 1 : at, 0, moved);
      list.forEach(function (c, i) { c.order = i; });
      M.log('setup', 'رتّب', 'ترتيب الكروت');
      M.persist();
      return true;
    },
    /* ترتيب الأطراف بالسحب */
    partiesOrdered: function () {
      return (M.db.parties || []).slice().sort(function (a, b) {
        var ao = Number(a.order), bo = Number(b.order);
        if (!isFinite(ao)) ao = 1e9;
        if (!isFinite(bo)) bo = 1e9;
        if (ao !== bo) return ao - bo;
        return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
      });
    },
    movePartyTo: function (id, targetId, after) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      if (!id || id === targetId) return false;
      var list = M.partiesOrdered();
      var from = -1;
      list.forEach(function (p, i) { if (p.id === id || p.name === id) from = i; });
      if (from < 0) return false;
      var moved = list.splice(from, 1)[0];
      var at = -1;
      list.forEach(function (p, i) { if (p.id === targetId || p.name === targetId) at = i; });
      if (at < 0) return false;
      list.splice(after ? at + 1 : at, 0, moved);
      list.forEach(function (p, i) { p.order = i; });
      M.log('setup', 'رتّب', 'ترتيب الأطراف');
      M.persist();
      return true;
    },
    /* ترتيب الأطراف من قايمة ids (بعد سحب حي في الشاشة) */
    setPartyOrder: function (ids) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      if (!ids || !ids.length) return false;
      var map = {};
      (M.db.parties || []).forEach(function (p) { map[p.id] = p; map[p.name] = p; });
      var list = ids.map(function (id) { return map[id]; }).filter(Boolean);
      var changed = false;
      list.forEach(function (p, i) { if (Number(p.order) !== i) { p.order = i; changed = true; } });
      if (!changed) return false;
      M.log('setup', 'رتّب', 'ترتيب الأطراف');
      M.persist();
      return true;
    },
    /* ترتيب بنود طرف من قايمة ids */
    setPartyItemOrder: function (partyName, ids) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var p = M.partyByName(partyName);
      if (!p || !p.items || !ids || !ids.length) return false;
      var map = {};
      p.items.forEach(function (it) { map[it.id] = it; });
      var list = ids.map(function (id) { return map[id]; }).filter(Boolean);
      p.items.forEach(function (it) { if (list.indexOf(it) < 0) list.push(it); });
      var changed = false;
      list.forEach(function (it, i) { if (Number(it.order) !== i) { it.order = i; changed = true; } });
      if (!changed) return false;
      p.items = list;
      M.savePartyItems(p, 'رتّب بنود طرف', p.name);
      return true;
    },
    /* ترتيب بنود طرف واحد بالسحب */
    movePartyItemTo: function (partyName, itemId, targetId, after) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var p = M.partyByName(partyName);
      if (!p || !p.items) return false;
      if (!itemId || itemId === targetId) return false;
      var list = M.partyItems(partyName);
      var from = -1;
      list.forEach(function (it, i) { if (it.id === itemId) from = i; });
      if (from < 0) return false;
      var moved = list.splice(from, 1)[0];
      var at = -1;
      list.forEach(function (it, i) { if (it.id === targetId) at = i; });
      if (at < 0) return false;
      list.splice(after ? at + 1 : at, 0, moved);
      list.forEach(function (it, i) { it.order = i; });
      p.items = list;
      M.savePartyItems(p, 'رتّب بنود طرف', p.name);
      return true;
    },

    moveAccountTo: function (id, targetId, after) {
      if (!M.can('edit_accounts')) return M.denied('مش مسموح لك تعدّل الحسابات.');
      if (!id || id === targetId) return false;
      var list = M.accountsOrdered();
      var from = -1, to = -1;
      list.forEach(function (a, i) { if (a.id === id) from = i; if (a.id === targetId) to = i; });
      if (from < 0 || to < 0) return false;
      var moved = list.splice(from, 1)[0];
      var at = list.indexOf(M.account(targetId));
      if (at < 0) return false;
      list.splice(after ? at + 1 : at, 0, moved);
      list.forEach(function (a, i) { a.order = i; });
      M.log('setup', 'رتّب', 'ترتيب الحسابات');
      M.persist();
      return true;
    },

    moveCategoryTo: function (id, targetId, after) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تعدل أصناف.');
      if (id === targetId) return false;
      var c = M.category(id), t = M.category(targetId);
      if (!c || !t) return false;
      if ((c.parentId || null) !== (t.parentId || null) || c.kind !== t.kind) return false;
      var sib = M.siblingsOf(c);
      var from = sib.indexOf(c), to = sib.indexOf(t);
      if (from < 0 || to < 0) return false;
      /* لو المكان هو نفسه اللي هو فيه، مفيش تغيير */
      var want = to + (after ? 1 : 0);
      if (want > from) want -= 1;
      if (want === from) return false;
      sib.splice(from, 1);
      to = sib.indexOf(t);
      sib.splice(to + (after ? 1 : 0), 0, c);
      applyOrder(sib, 'رتّب الأصناف', c.name);
      return true;
    },
    moveCategoryBefore: function (id, targetId) { return M.moveCategoryTo(id, targetId, false); },
    /* ترتيب نهائي حسب قايمة ids (بعد سحب حي في الواجهة) */
    setCategoryOrder: function (ids) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تعدل أصناف.');
      if (!ids || !ids.length) return false;
      var first = M.category(ids[0]);
      if (!first) return false;
      var sib = M.siblingsOf(first);
      var map = {};
      sib.forEach(function (c) { map[c.id] = c; });
      var list = ids.map(function (id) { return map[id]; }).filter(Boolean);
      sib.forEach(function (c) { if (list.indexOf(c) < 0) list.push(c); });
      if (!applyOrder(list, 'رتّب الأصناف', first.name)) return false;
      return true;
    },
    /* اسم كامل: «هيثم · أكل» للبند، و«هيثم» للرئيسي */
    catLabel: function (id) {
      var c = M.category(id);
      if (!c) return '';
      if (!c.parentId) return c.name;
      var p = M.category(c.parentId);
      return (p ? p.name + ' · ' : '') + c.name;
    },
    /* إجمالي صنف رئيسي = اللي اتصرف عليه هو نفسه + كل بنوده */
    spentInCategory: function (catId, monthKey) {
      var total = M.directSpent(catId, monthKey);
      M.childrenOf(catId).forEach(function (k) { total += M.directSpent(k.id, monthKey); });
      return total;
    },
    directSpent: function (catId, monthKey) {
      var total = 0;
      M.inMonth(monthKey).forEach(function (t) {
        if (t.type === 'expense' && t.categoryId === catId) total += M.personalAmount(t);
      });
      return total;
    },
    /* تجميع الشهر: كل صنف رئيسي بإجماليه وبنوده لوحدها */
    rollupMain: function (kind, monthKey) {
      /* الترتيب اليدوي بتاع المستخدم هو اللي بيحكم — مش المبلغ */
      return M.mainCats(kind).map(function (m) {
        var items = M.childrenOf(m.id).map(function (c) {
          return { id: c.id, name: c.name, color: m.color || '#8b9a95', cat: c, amount: M.directSpent(c.id, monthKey) };
        });
        var own = M.directSpent(m.id, monthKey);
        var total = own + U.sum(items, function (i) { return i.amount; });
        return { id: m.id, name: m.name, color: m.color, cat: m, own: own, total: total, items: items };
      });
    },
    /* إجمالي الميزانية: سقف الرئيسي، ولو مالوش سقف بنجمع سقوف بنوده */
    /* السقف الفعلي للصنف الرئيسي = «بند رئيسي» (سقف الصنف نفسه) + سقوف بنوده.
       كل بند بيدخل في المجموع مرة واحدة — مفيش أي عدّ مزدوج. */
    effectiveBudget: function (catId) {
      var own = M.budgetFor(catId);
      var kids = M.childrenOf(catId);
      var items = U.sum(kids, function (k) { return M.budgetFor(k.id); });
      var total = own + items;
      return {
        amount: total,
        own: own,
        items: items,
        lines: (own > 0 ? 1 : 0) + kids.filter(function (k) { return M.budgetFor(k.id) > 0; }).length,
        source: total > 0 ? 'items' : 'none'
      };
    },
    budgetTotals: function (monthKey) {
      var budget = 0, spent = 0;
      M.mainCats('expense').forEach(function (m) {
        budget += M.effectiveBudget(m.id).amount;
        spent += M.spentInCategory(m.id, monthKey);
      });
      /* الإجماليات بتتقرب للقرش هنا كمان، عشان «الباقي» ما يطلعش −0.0000001 */
      return { budget: U.round2(budget), spent: U.round2(spent) };
    },
    cashAccount: function () {
      return M.db.accounts.filter(function (a) { return a.kind === 'cash'; })[0] || M.db.accounts[0] || null;
    },
    txn: function (id) { return M.db.transactions.filter(function (t) { return t.id === id; })[0] || null; },

    /* ---------- الأرصدة ---------- */
    accountBalance: function (id) {
      var a = M.account(id);
      if (!a) return 0;
      var b = U.num(a.opening);
      M.db.transactions.forEach(function (t) {
        if (t.historical) return;   /* سجل قديم: بيظهر في التقارير بس مش بيحرّك الرصيد */
        var amt = U.num(t.amount);
        if (t.type === 'income' && t.accountId === id) b += amt;
        else if (t.type === 'collect' && t.accountId === id) b += amt;
        else if (t.type === 'expense' && t.payKind === 'account' && t.accountId === id) b -= amt;
        else if (t.type === 'loan' && t.payKind !== 'card' && t.accountId === id) b -= amt;
        else if (t.type === 'transfer') {
          if (t.accountId === id) b -= amt;
          if (t.toAccountId === id) b += amt;
        } else if (t.type === 'cardpay' && t.accountId === id) b -= amt;
      });
      return b;
    },
    cardUsed: function (id) {
      var used = 0;
      M.db.transactions.forEach(function (t) {
        if (t.historical) return;
        if (t.type === 'expense' && t.payKind === 'card' && t.cardId === id) used += U.num(t.amount);
        else if (t.type === 'loan' && t.payKind === 'card' && t.cardId === id) used += U.num(t.amount);
        else if (t.type === 'cardpay' && t.toCardId === id) used -= U.num(t.amount);
      });
      return Math.max(0, used);
    },
    cardAvailable: function (id) {
      var c = M.card(id);
      return c ? Math.max(0, U.num(c.limit) - M.cardUsed(id)) : 0;
    },
    cardMinPayment: function (id) {
      var c = M.card(id);
      if (!c) return 0;
      /* أقل سداد = نسبة من الكشف المقفول المستحق، مش من إجمالي المستخدم */
      var st = M.cardStatement(id);
      return Math.round((st ? st.billed : 0) * (U.num(c.minPercent) || 5) / 100);
    },
    cardInstallmentsMonthly: function (id) {
      var c = M.card(id);
      if (!c || !c.installments) return 0;
      return U.sum(c.installments, function (i) { return i.monthly; });
    },

    /* تاريخ أول حركة على الكارت (أو null) */
    earliestCardTxn: function (id) {
      var d = '';
      (M.db.transactions || []).forEach(function (t) {
        if (!t || t.historical) return;
        var onCard = (t.payKind === 'card' && t.cardId === id) || (t.type === 'cardpay' && t.toCardId === id);
        if (!onCard || !t.date) return;
        var iso = String(t.date).slice(0, 10);
        if (!d || iso < d) d = iso;
      });
      return d || null;
    },
    /* ---------- دورة الكشف والسداد ---------- */
    /* إعداد الكارت: يوم الكشف ويوم السداد (1–28) — لكل كارت على حدة */
    cardCycleDays: function (c) {
      var s = Math.round(U.num(c && c.statementDay)) || 1;
      var dd = Math.round(U.num(c && c.dueDay)) || 25;
      return { s: Math.min(28, Math.max(1, s)), d: Math.min(28, Math.max(1, dd)) };
    },
    /* دورة العملية: الكشف اللي بتتقفل فيه (أول كشف بعد تاريخها) وميعاد سدادها */
    /* إعدادات يوم الكشف/السداد الفعلية لتاريخ معيّن.
       التغيير بيسري من الشهر اللي بيتغيّر فيه وكل اللي بعده، والشهور اللي قبله بتفضل بإعداداتها. */
    /* فترات الإعدادات: فترة واحدة لكل شهر (الأخيرة بتكسب) ومرتبة — عشان مفيش دورتين من نفس الشهر */
    cleanDayHistory: function (card) {
      var hist = (card && card.dayHistory) || [];
      if (!hist.length) return [];
      var byMonth = {};
      hist.forEach(function (h) {
        var from = String(h.from || '').slice(0, 7);
        if (!from) return;
        byMonth[from] = { from: from, statementDay: U.num(h.statementDay), dueDay: U.num(h.dueDay) };
      });
      var out = Object.keys(byMonth).sort().map(function (k) { return byMonth[k]; });
      /* أهم ضمان: الشهر الحالي بيمشي على الإعداد اللي المستخدم شايفه في شاشة الكارت.
         لكن لو آخر فترة مسجّلة مطابقة للإعداد الحالي، مفيش داعي نلمس حاجة. */
      var last = out[out.length - 1];
      var diverge = !last || U.num(last.statementDay) !== U.num(card.statementDay) || U.num(last.dueDay) !== U.num(card.dueDay);
      if (diverge) {
        /* الإعداد اللي في شاشة الكارت هو الحقيقة: أي فترات قديمة متبقية بتتشال
           والفترة الوحيدة بتبقى بالإعداد الحالي من أول شهر مسجّل */
        var from = (out[0] && out[0].from) || U.todayISO().slice(0, 7);
        out = [{ from: from, statementDay: U.num(card.statementDay), dueDay: U.num(card.dueDay) }];
      }
      card.dayHistory = out;
      return out;
    },
    cardDaysAt: function (card, dateISO) {
      var cur = M.cardCycleDays(card);
      var hist = M.cleanDayHistory(card);
      if (!hist.length) return cur;
      var iso = String(dateISO || U.todayISO()).slice(0, 7);
      var pick = null, first = null;
      hist.forEach(function (h) {
        var from = String(h.from || '').slice(0, 7);
        if (!from) return;
        if (!first || from < first.from) first = { from: from, s: h.statementDay, d: h.dueDay };
        if (from <= iso && (!pick || from >= pick.from)) pick = { from: from, s: h.statementDay, d: h.dueDay };
      });
      var use = pick || first;
      if (!use) return cur;
      return {
        s: Math.min(28, Math.max(1, Math.round(U.num(use.s)) || 1)),
        d: Math.min(28, Math.max(1, Math.round(U.num(use.d)) || 25))
      };
    },
    cardCycleOf: function (card, dateISO) {
      var days = M.cardDaysAt(card, dateISO);
      var base = U.parseISO(String(dateISO || U.todayISO()).slice(0, 10));
      base.setHours(0, 0, 0, 0);
      var close = new Date(base.getFullYear(), base.getMonth(), days.s);
      if (close <= base) close = new Date(base.getFullYear(), base.getMonth() + 1, days.s);
      var due = new Date(close.getFullYear(), close.getMonth(), days.d);
      if (due <= close) due = new Date(close.getFullYear(), close.getMonth() + 1, days.d);
      return { close: U.isoOf(close), due: U.isoOf(due) };
    },
    /* دورة الحركة على الكارت: تلقائي (حسب تاريخها) أو «الكشف الجاي» لو المستخدم نقلها */
    cardTxnCycle: function (c, t) {
      var cy = M.cardCycleOf(c, t.date);
      if (t && t.stmtNext) cy = M.cardCycleOf(c, cy.close);
      return cy;
    },
    /* ميعاد سداد حركة على كارت — للعرض في السجل وتفاصيل الحركة */
    txnCardDue: function (t) {
      if (!t || t.historical || t.payKind !== 'card' || !t.cardId) return null;
      if (t.type !== 'expense' && t.type !== 'loan') return null;
      var c = M.card(t.cardId);
      if (!c) return null;
      var cy = M.cardTxnCycle(c, t);
      cy.card = c;
      return cy;
    },
    /* المطلوب دفعه على كارت واحد قبل تاريخ معيّن:
       المستحق المتجمّع + أي كشف بيتقفل وميعاد سداده في أو قبل التاريخ ده */
    cardDueBy: function (id, deadlineISO, asOfISO) {
      var st = M.cardStatement(id, asOfISO);
      if (!st) return { amount: 0, billed: 0, open: 0, date: '' };
      var dl = String(deadlineISO || st.payDate || st.due || '').slice(0, 10);
      var openIn = 0;
      (st.statements || []).forEach(function (r) {
        if (r.legacy || r.remaining <= 0.004) return;
        if (r.close > st.today && (!dl || r.due <= dl)) openIn += r.remaining;
      });
      openIn = Math.round(openIn * 100) / 100;
      return {
        amount: Math.round((st.billed + openIn) * 100) / 100,
        billed: st.billed,
        open: openIn,
        date: dl || st.due,
        st: st
      };
    },
    /* ملخص «المطلوب دفعه» على كل الكروت: رقم واحد + تاريخ آخر استحقاق داخل فيه */
    cardsPaySummary: function (asOfISO) {
      var list = (M.db.cards || []).map(function (c) { return { card: c, st: M.cardStatement(c.id, asOfISO) }; });
      /* أقرب ميعاد سداد فعلي على الكروت — الرقم والتاريخ بيتكلموا عن نفس اليوم */
      var deadline = '';
      list.forEach(function (x) {
        if (!x.st || x.st.payAmount <= 0.004 || !x.st.payDate) return;
        if (!deadline || x.st.payDate < deadline) deadline = x.st.payDate;
      });
      var rows = [];
      list.forEach(function (x) {
        if (!x.st) return;
        var due = M.cardDueBy(x.card.id, deadline, asOfISO);
        if (due.amount <= 0.004) return;
        rows.push({
          card: x.card, amount: due.amount, date: due.date || deadline,
          billed: due.billed, open: due.open, st: x.st
        });
      });
      return {
        total: Math.round(U.sum(rows, function (r) { return r.amount; }) * 100) / 100,
        deadline: deadline || (rows.length ? rows[0].date : ''),
        rows: rows
      };
    },
    /* كشف الكارت: المستحق من الكشوف المقفولة وميعاده، واللي لسه في الكشف الجاي.
       السداد بيتخصم من أقدم كشف لسه متدفعش. */
    cardStatement: function (id, asOfISO) {
      var c = M.card(id);
      if (!c) return null;
      var today = String(asOfISO || U.todayISO()).slice(0, 10);
      var rows = {}, order = [];
      function rowOf(cy) {
        if (!rows[cy.close]) { rows[cy.close] = { close: cy.close, due: cy.due, charged: 0, paid: 0 }; order.push(cy.close); }
        return rows[cy.close];
      }
      /* الرصيد الافتتاحي مش حركة مشتريات بتاريخ: بيتحسب على الدورة الجارية (الجاي إقفالها)،
         عشان ميعملش كشف قديم متأخر من سنة */
      var openCycle = (function () {
        /* الرصيد الافتتاحي ملوش تاريخ: بيتحط في الكشف اللي ميعاد سداده هو الأقرب جاي */
        var days = M.cardDaysAt(c, today);
        var base = U.parseISO(today); base.setHours(0, 0, 0, 0);
        var a = M.cardCycleOf(c, today);                       /* الكشف اللي لسه مفتوح */
        var bClose = new Date(base.getFullYear(), base.getMonth(), days.s);
        if (bClose > base) bClose = new Date(base.getFullYear(), base.getMonth() - 1, days.s);
        var bDue = new Date(bClose.getFullYear(), bClose.getMonth(), days.d);
        if (bDue <= bClose) bDue = new Date(bClose.getFullYear(), bClose.getMonth() + 1, days.d);
        var b = { close: U.isoOf(bClose), due: U.isoOf(bDue) };
        return (b.due >= today && b.due < a.due) ? b : a;
      })();
      M.db.transactions.forEach(function (t) {
        if (t.historical || t.cardId !== id || t.payKind !== 'card') return;
        if (t.type !== 'expense' && t.type !== 'loan') return;
        var isOpening = t.opening || /رصيد\s*افتتاحي/.test(String(t.note || ''));
        rowOf(isOpening ? openCycle : M.cardTxnCycle(c, t)).charged += U.num(t.amount);
      });
      order.sort();
      var list = order.map(function (k) { return rows[k]; });
      /* ضمان: صف واحد بس لكل تاريخ إقفال، وميعاد سداد مش فاضي */
      list = list.filter(function (r) {
        r.due = String(r.due || '').slice(0, 10) || M.cardCycleOf(c, r.close).due;
        return !!r.close;
      });
      var credit = 0;
      M.db.transactions.forEach(function (t) {
        if (t.historical || t.type !== 'cardpay' || t.toCardId !== id) return;
        var left = U.num(t.amount);
        for (var i = 0; i < list.length && left > 0.004; i++) {
          var rem = list[i].charged - list[i].paid;
          if (rem <= 0.004) continue;
          var take = Math.min(rem, left);
          list[i].paid += take; left -= take;
        }
        if (left > 0.004) credit += left;   /* سداد زيادة عن كل الكشوف */
      });
      var billed = 0, open = 0, overdue = 0, legacy = 0, due = '', billedClose = '', openClose = '', openDue = '';
      var track = String(c.trackFrom || '').slice(0, 10);
      var cycleDays = M.cardCycleDays(c);
      /* ميعاد سداد الرصيد القديم = أول يوم سداد بعد «بداية المتابعة» — ثابت مش بيتحرك كل يوم */
      var legacyDue = track ? U.nextDayOfMonth(cycleDays.d, track) : '';
      var billedDues = [];
      list.forEach(function (r) {
        r.remaining = Math.max(0, Math.round((r.charged - r.paid) * 100) / 100);
        /* مفيش أي تجميع لرصيد قديم: كل كشف بيتحسب من حركاته زي ما هي */
        if (r.close <= today) {
          billed += r.remaining;
          if (r.remaining > 0.004) {
            billedDues.push(r.due);
            if (r.due < today) overdue += r.remaining;
          }
        } else {
          open += r.remaining;
          if (!openClose) { openClose = r.close; openDue = r.due; }
        }
      });
      billed += legacy;
      billedDues.sort();
      if (billedDues.length) { due = billedDues[0]; billedClose = track || ''; }
      billed = Math.round(billed * 100) / 100;
      open = Math.round(open * 100) / 100;
      var next = M.cardCycleOf(c, today);
      var hasBilled = billed > 0.004 && !!due;
      var outDue = hasBilled ? due : (openDue || next.due);
      legacy = Math.round(legacy * 100) / 100;
      /* «المطلوب دفعه»: رقم واحد يدفعه في يوم السداد.
         بنجمع المستحق + الكشف الجاي بس لما الاتنين ليهم نفس ميعاد السداد،
         وإلا بنعرض المستحق لوحده وميعاده. */
      var openDueDate = openDue || next.due;
      var payDate = hasBilled ? outDue : openDueDate;
      /* بس الكشوف المفتوحة اللي بتتسدد في نفس اليوم ده — مش كل المفتوح */
      var payOpen = 0;
      list.forEach(function (r) {
        if (!r.legacy && r.close > today && r.due === payDate) payOpen += r.remaining;
      });
      var payIncludesOpen = payOpen > 0.004;
      var payAmount = Math.round((billed + payOpen) * 100) / 100;
      /* آخر تاريخ إقفال لكشف داخل في المستحق — للعرض في الشرح */
      var closedCloses = list.filter(function (r) {
        return !r.legacy && r.close <= today && r.remaining > 0.004;
      }).map(function (r) { return r.close; }).sort();
      var billedCloseDate = closedCloses.length ? closedCloses[closedCloses.length - 1] : '';
      return {
        card: c,
        billed: billed,
        hasBilled: hasBilled,
        due: outDue,
        trackFrom: track,
        today: today,
        legacy: legacy,
        dueIsLegacy: legacy > 0.004 && due === legacyDue,
        payAmount: payAmount,
        payDate: payDate,
        payIncludesOpen: payIncludesOpen,
        billedClose: hasBilled ? billedClose : '',
        billedCloseDate: billedCloseDate,
        days: U.daysBetween(today, outDue),
        overdue: Math.round(overdue * 100) / 100,
        open: open,
        openClose: openClose || next.close,
        openDue: openDue || next.due,
        credit: Math.round(credit * 100) / 100,
        min: Math.round(billed * (U.num(c.minPercent) || 5) / 100),
        statements: list
      };
    },

    /* ---------- مطابقة كشف البنك ---------- */
    /* بندوّر على حركات الكارت اللي البنك مش حاططها في الكشف المستحق، بالرقم مش بالتاريخ */
    stmtReconPlan: function (id, bankTotal) {
      var c = M.card(id);
      if (!c) return null;
      var st = M.cardStatement(id);
      var today = st.today;
      var target = null;
      if (st.hasBilled && st.billedCloseDate) {
        target = (st.statements || []).filter(function (r) { return r.close === st.billedCloseDate; })[0] || null;
      }
      if (!target) target = (st.statements || []).filter(function (r) { return r.close > today && r.remaining > 0.004; })[0] || null;
      if (!target) return { ok: false, reason: 'no-statement', card: c };
      var appTotal = Math.round(U.num(target.remaining) * 100) / 100;
      var bank = Math.round(U.num(bankTotal) * 100) / 100;
      var diff = Math.round((appTotal - bank) * 100) / 100;
      var direction = diff > 0.004 ? 'out' : diff < -0.004 ? 'in' : 'none';
      var items = [];
      M.db.transactions.forEach(function (t) {
        if (t.historical || t.cardId !== id || t.payKind !== 'card') return;
        if (t.type !== 'expense' && t.type !== 'loan') return;
        /* الرصيد الافتتاحي مش حركة مشتريات بتاريخ — مش بندخّله في المطابقة */
        if (t.opening || /رصيد\s*افتتاحي/.test(String(t.note || ''))) return;
        if (M.cardCycleOf(c, t.date).close !== target.close) return;
        if (direction === 'in' ? !t.stmtNext : !!t.stmtNext) return;
        items.push({ id: t.id, date: t.date, cents: Math.round(U.num(t.amount) * 100), amount: U.num(t.amount), note: t.note || '' });
      });
      var need = Math.abs(diff);
      var m = direction === 'none' ? { ids: [], cents: 0, exact: true, kind: '', closest: null } : reconMatch(items, Math.round(need * 100));
      var nextCy = M.cardCycleOf(c, target.close);
      return {
        ok: true,
        card: c,
        close: target.close,
        due: target.due,
        appTotal: appTotal,
        bankTotal: bank,
        diff: diff,
        direction: direction,
        need: Math.round(need * 100) / 100,
        candidates: items,
        ids: m.ids,
        matched: Math.round(m.cents) / 100,
        exact: !!m.exact,
        kind: m.kind || '',
        closest: m.closest ? { ids: m.closest.ids, total: Math.round(m.closest.cents) / 100 } : null,
        nextClose: nextCy.close,
        nextDue: nextCy.due
      };
    },

    /* تحويل مجموعة حركات لكشف الشهر الجاي (أو رجّعها) بحفظ واحد وسجل واحد */
    applyStmtRecon: function (ids, next) {
      if (!M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل حركة.');
      var n = 0, sum = 0;
      (ids || []).forEach(function (id) {
        var t = M.txn(id);
        if (!t) return;
        var val = next ? true : null;
        if ((t.stmtNext || null) === val) return;
        t.stmtNext = val;
        sum += U.num(t.amount);
        n++;
        M.op({ op: 'txn_update', id: id, patch: { stmtNext: val }, kind: 'txn', action: next ? 'حوّل للكشف الجاي' : 'رجّع للكشف', summary: M.txnSummary(t) });
      });
      if (!n) return 0;
      sortTxns();
      M.persist();
      M.log('txn', next ? 'حوّل للكشف الجاي' : 'رجّع للكشف', n + ' حركة — ' + U.money(sum));
      return n;
    },

    /* ---------- الحركات ---------- */
    personalAmount: function (t) {
      if (t.type !== 'expense') return 0;
      var owed = t.thirdParty ? U.num(t.thirdParty.owed) : 0;
      return Math.max(0, U.num(t.amount) - owed);
    },
    txnSourceName: function (t) {
      if (t.type === 'transfer') {
        var f = M.account(t.accountId), to = M.account(t.toAccountId);
        return 'من ' + (f ? f.name : '؟') + ' ← ' + (to ? to.name : '؟');
      }
      if (t.type === 'cardpay') {
        var a = M.account(t.accountId), c = M.card(t.toCardId);
        return 'من ' + (a ? a.name : '؟') + ' لـ ' + (c ? c.name : '؟');
      }
      if (t.type === 'collect') {
        return 'تحصيل من ' + ((t.thirdParty && t.thirdParty.name) || 'طرف تالت') + ' → ' + ((M.account(t.accountId) || {}).name || '');
      }
      if (t.payKind === 'card') {
        var cc = M.card(t.cardId);
        return cc ? cc.name : 'كارت';
      }
      var ac = M.account(t.accountId);
      return ac ? ac.name : '';
    },
    inMonth: function (monthKey, list, day) {
      return (list || M.db.transactions).filter(function (t) {
        if (U.monthOf(t.date) !== monthKey) return false;
        if (day && String(t.date || '').slice(0, 10) !== day) return false;
        return true;
      });
    },
    monthStats: function (monthKey, day) {
      var list = M.inMonth(monthKey, null, day);
      var income = 0, expense = 0, byCat = {}, count = 0;
      list.forEach(function (t) {
        if (t.type === 'income') { income += U.num(t.amount); count++; }
        else if (t.type === 'expense') {
          var p = M.personalAmount(t);
          expense += p; count++;
          byCat[t.categoryId] = (byCat[t.categoryId] || 0) + p;
        }
      });
      var cats = Object.keys(byCat).map(function (id) {
        var c = M.category(id);
        return { id: id, name: c ? c.name : 'بدون صنف', color: c ? M.catColor(c) : '#9aa8a3', amount: byCat[id] };
      }).filter(function (c) { return c.amount > 0; }).sort(function (a, b) { return b.amount - a.amount; });
      return { income: income, expense: expense, net: income - expense, byCat: cats, count: count, list: list };
    },
    monthlySeries: function (n, endMonth) {
      var out = [], key = endMonth || M.state.month;
      for (var i = n - 1; i >= 0; i--) {
        var k = U.shiftMonth(key, -i);
        var s = M.monthStats(k);
        out.push({ key: k, income: s.income, expense: s.expense, net: s.net });
      }
      return out;
    },
    totals: function () {
      var cash = 0, banks = 0, wallets = 0;
      M.db.accounts.forEach(function (a) {
        var b = M.accountBalance(a.id);
        if (a.kind === 'cash') cash += b;
        else if (a.kind === 'wallet') wallets += b;
        else banks += b;
      });
      var cardsDue = U.sum(M.db.cards, function (c) { return M.cardUsed(c.id); });
      var recvAll = M.receivables();
      /* المستحق عند الآخرين: البنود المفتوحة مطروح منها الزيادة المحصّلة على نفس الطرف */
      var recv = U.sum(recvAll, function (r) { return Math.max(0, U.num(r.net)); });
      var recvCredit = U.sum(recvAll, function (r) { return Math.max(0, -U.num(r.net)); });
      return {
        cash: cash, banks: banks, wallets: wallets,
        accountsTotal: cash + banks + wallets,
        cardsDue: cardsDue, receivable: recv, receivableCredit: recvCredit,
        netWorth: cash + banks + wallets - cardsDue + recv
      };
    },
    /* المتبقي على طرف في حركة واحدة (مصروف مستحق أو سلفة) */
    remainingOf: function (t) {
      if (!t || !t.thirdParty || t.historical) return 0;
      var owed = t.type === 'loan' ? U.num(t.amount) : U.num(t.thirdParty.owed);
      return Math.max(0, owed - U.num(t.thirdParty.collected));
    },
    receivables: function () {
      var map = {};
      M.db.transactions.forEach(function (t) {
        if (t.historical) return;   /* التحصيلات القديمة المستوردة مش بتغيّر المستحق الحالي */
        var owed = 0;
        if (t.type === 'loan') owed = U.num(t.amount);
        else if (t.type === 'expense' && t.thirdParty) owed = U.num(t.thirdParty.owed);
        else return;
        if (!owed) return;
        var n = (t.thirdParty && t.thirdParty.name) || 'طرف تالت';
        map[n] = map[n] || { name: n, owed: 0, collected: 0, remaining: 0, items: [] };
        map[n].owed += owed;
        map[n].collected += U.num(t.thirdParty && t.thirdParty.collected);
        map[n].items.push(t);
      });
      return Object.keys(map).map(function (k) {
        /* المستحق = مجموع اللي فاضل على كل حركة لوحدها (وبتتقفل عند الصفر)،
           مش صافي الطرف كله. عشان لو اتحصّل على حركة أكتر من قيمتها،
           الزيادة ما تتخصمش من بند تاني لسه مفتوح — بتتسجل زيادة لوحدها
           (credit) وبتتعرض بشكل منفصل. كده مجموع البنود = مستحق الطرف بالظبط. */
        var rem = 0, over = 0;
        map[k].items.forEach(function (t) {
          var owedI = t.type === 'loan' ? U.num(t.amount) : U.num(t.thirdParty && t.thirdParty.owed);
          var colI = U.num(t.thirdParty && t.thirdParty.collected);
          var d = Math.round((owedI - colI) * 100) / 100;
          if (d > 0) rem += d; else over -= d;
        });
        map[k].remaining = Math.round(rem * 100) / 100;
        /* الرصيد الدائن: الزيادة في التحصيل — بقت ليه عندك */
        map[k].credit = Math.round(over * 100) / 100;
        /* الصافي = المستحق − الزيادة (نفس رقم الطرف القديم: owed − collected) */
        map[k].net = Math.round((map[k].remaining - map[k].credit) * 100) / 100;
        /* تفصيل بالبند: كل بند بالباقي عليه.
           والحركة القديمة اللي من غير بند بتتحسب بند لوحدها باسم البيان —
           عشان تتحصّل لوحدها زي أي بند متسمّى. */
        var byItem = {}, loose = [];
        map[k].items.forEach(function (t) {
          if (t.partyItem) {
            var key = t.partyItem;
            byItem[key] = byItem[key] || { key: 'item:' + key, name: key, remaining: 0, count: 0 };
            byItem[key].remaining += M.remainingOf(t);
            byItem[key].count++;
            return;
          }
          var rem = M.remainingOf(t);
          if (!rem) return;
          loose.push({ key: 'txn:' + t.id, name: looseLabel(t), remaining: rem, count: 1, date: t.date });
        });
        var named = Object.keys(byItem).map(function (kk) {
          var row = byItem[kk];
          var order = (M.partyItems(k).filter(function (it) { return it.name === row.name; })[0] || {}).order;
          row.order = isFinite(Number(order)) ? Number(order) : 999;
          return row;
        }).sort(function (a, b) { return a.order - b.order; });
        loose.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
        map[k].byItem = named.concat(loose);
        return map[k];
      }).filter(function (r) { return r.owed > 0; });
    },
    budgetFor: function (catId) {
      var b = (M.db.budgets || []).filter(function (x) { return x.categoryId === catId; })[0];
      return b ? U.num(b.amount) : 0;
    },
    setBudget: function (catId, amount) {
      if (M.isMember()) return M.denied('الميزانية للمالك بس.');
      if (!M.canWrite()) return M.denied();
      M.db.budgets = M.db.budgets || [];
      var b = M.db.budgets.filter(function (x) { return x.categoryId === catId; })[0];
      if (b) b.amount = U.num(amount);
      else M.db.budgets.push({ categoryId: catId, amount: U.num(amount) });
      M.persist();
    },
    spentInCategoryDirect_removed: function (catId, monthKey) {
      var total = 0;
      M.inMonth(monthKey).forEach(function (t) {
        if (t.type === 'expense' && t.categoryId === catId) total += M.personalAmount(t);
      });
      return total;
    },

    /* ---------- تعديل الحركات ---------- */
    addTxn: function (t, opts) {
      if (!M.can('add_txn')) return M.denied('مش مسموح لك تضيف حركة.');
      t.id = t.id || U.uid('txn');
      t.createdAt = new Date().toISOString();
      M.db.transactions.unshift(t);
      /* لو الكارت بداية متابعته تلقائية ودي حركة أقدم، بنرجّع بداية المتابعة لتاريخ الحركة
         عشان كشف حقيقي ميتحولش لرصيد قديم */
      var cid = (t.payKind === 'card' && t.cardId) ? t.cardId : (t.type === 'cardpay' ? t.toCardId : null);
      var cd = cid ? M.card(cid) : null;
      if (cd && cd.trackFromAuto && t.date && String(t.date).slice(0, 10) < String(cd.trackFrom || '').slice(0, 10)) {
        cd.trackFrom = String(t.date).slice(0, 10);
      }
      sortTxns();
      M.persist();
      if (!opts || !opts.silent) {
        M.log('txn', 'سجّل', M.txnSummary(t));
        M.op({ op: 'txn_add', txn: t, kind: 'txn', action: 'سجّل', summary: M.txnSummary(t) });
      }
      return t;
    },
    updateTxn: function (id, patch) {
      if (!M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل حركة.');
      var t = M.txn(id);
      if (!t) return null;
      for (var k in patch) t[k] = patch[k];
      sortTxns();
      M.persist();
      M.log('txn', 'عدّل', M.txnSummary(t));
      M.op({ op: 'txn_update', id: id, patch: patch, kind: 'txn', action: 'عدّل', summary: M.txnSummary(t) });
      return t;
    },
    removeTxn: function (id, opts) {
      if (!M.can('delete_txn')) return M.denied('مش مسموح لك تحذف حركة.');
      opts = opts || {};
      var t = M.txn(id);
      if (!t) return null;
      if (t.type === 'collect' && t.refTxnId) {
        var ref = M.txn(t.refTxnId);
        if (ref && ref.thirdParty) {
          ref.thirdParty.collected = Math.max(0, U.num(ref.thirdParty.collected) - U.num(t.amount));
        }
      }
      var gone = M.txnSummary(t);
      M.db.transactions = M.db.transactions.filter(function (x) { return x.id !== id; });
      /* في الحذف الجماعي بنحفظ ونسجّل مرة واحدة بعد ما نخلص كل الحركات */
      if (opts.batch) return gone;
      M.persist();
      M.log('txn', 'حذف', gone);
      M.op({ op: 'txn_delete', id: id, kind: 'txn', action: 'حذف', summary: gone });
      return gone;
    },

    /* حذف جماعي بالاختيار — للمالك بس، وبيعدّي على نفس مسار حذف الحركة الواحدة
       عشان الأرصدة والتحصيلات تتظبط زي الحذف الفردي بالظبط */
    canBulkDelete: function () { return M.canWipe(); },

    removeTxns: function (ids) {
      if (!M.canBulkDelete()) { M.denied(M.isMember() ? 'الحذف للمالك بس.' : 'ده للمالك بس.'); return null; }
      var uniq = [];
      (ids || []).forEach(function (id) { if (id && uniq.indexOf(id) === -1) uniq.push(id); });
      var gone = [], details = [];
      uniq.forEach(function (id) {
        var t = M.txn(id);
        if (t) details.push(M.txnDetail(t));
        var g = M.removeTxn(id, { batch: true });
        if (g) gone.push(g);
      });
      if (!gone.length) return { count: 0, summary: '' };
      M.persist();
      M.log('txn', 'حذف', gone.length + ' حركة (بالاختيار)', details);
      M.op({ op: 'txn_bulk_delete', ids: uniq, kind: 'txn', action: 'حذف', summary: gone.length + ' حركة (بالاختيار)' });
      return { count: gone.length, summary: gone.length + ' حركة' };
    },
    /* العمولة بتتسجل دايماً على صنف Haitham (وبيتعمل أول مرة لو مش موجود) */
    FEE_CAT: 'Haitham',
    feeCategoryId: function () {
      var nm = M.FEE_CAT;
      var list = (M.db.categories || []).filter(function (x) { return x.kind === 'expense' && normName(x.name) === normName(nm); });
      var main = list.filter(function (x) { return !x.parentId; })[0];
      if (main) return main.id;
      if (list[0]) return list[0].id;
      var made = M.addCategory(nm, 'expense', null);
      return made ? made.id : null;
    },
    /* بند العمولة الثابت جوه صنف Haitham */
    FEE_ITEM: 'مصاريف تحويل انستا',
    feeItemFor: function (parentId) {
      var nm = M.FEE_ITEM, pid = parentId || null;
      var hit = (M.db.categories || []).filter(function (x) {
        return x.kind === 'expense' && x.name === nm && (pid ? x.parentId === pid : !x.parentId);
      })[0];
      if (hit) return hit.id;
      var made = M.addCategory(nm, 'expense', pid);
      if (made) return made.id;
      var any = (M.db.categories || []).filter(function (x) { return x.kind === 'expense' && x.name === nm; })[0];
      return any ? any.id : null;
    },
    /* عمولة على حركة: صف مصروف لوحده على نفس الحساب، على صنف Haitham بند «مصاريف تحويل انستا» */
    syncFee: function (t) {
      if (!t || !t.id) return null;
      var fee = Math.round(U.num(t.fee) * 100) / 100;
      var existing = (M.db.transactions || []).filter(function (x) { return x.feeOfTxnId === t.id; })[0];
      if (fee <= 0 || !t.accountId || t.payKind === 'card') {
        if (existing) M.removeTxn(existing.id);
        return null;
      }
      var catId = M.feeItemFor(M.feeCategoryId()) || M.feeCategoryId() || null;
      var srcNote = (t.note || '').trim();
      var feeNote = 'عمولة تحويل' + (srcNote ? ' — ' + srcNote : '');
      if (existing) {
        M.updateTxn(existing.id, { amount: fee, unitPrice: fee, date: t.date, accountId: t.accountId, categoryId: catId, note: feeNote });
        return existing;
      }
      return M.addTxn({
        type: 'expense', date: t.date, categoryId: catId, amount: fee, qty: 1, unitPrice: fee,
        payKind: 'account', accountId: t.accountId, feeOfTxnId: t.id,
        note: feeNote
      }, { silent: true });
    },
    collect: function (refTxnId, amount, accountId, date, opts) {
      if (!M.can('add_txn') || !M.can('edit_txn')) return M.denied('التحصيل محتاج صلاحية إضافة وتعديل حركة.');
      opts = opts || {};
      var ref = M.txn(refTxnId);
      if (!ref || !ref.thirdParty) return null;
      var remaining = M.remainingOf(ref);
      var amt = Math.round(U.num(amount) * 100) / 100;
      if (amt <= 0) return null;
      /* لو المبلغ أكبر من الباقي: بناخده كله، والزيادة بتقلب رصيد الطرف لصالحه (بقى ليه عندك) */
      if (remaining <= 0 && !opts.allowOver) return null;
      var extra = Math.round((amt - Math.max(0, remaining)) * 100) / 100;
      ref.thirdParty.collected = Math.round((U.num(ref.thirdParty.collected) + amt) * 100) / 100;
      var t = M.addTxn({
        type: 'collect', date: date || U.todayISO(), amount: amt,
        accountId: accountId,
        note: opts.note || ('تحصيل من ' + ref.thirdParty.name + (extra > 0 ? ' — ' + U.money(extra) + ' زيادة بقت ليه عندك' : '')),
        thirdParty: { name: ref.thirdParty.name, owed: 0, collected: 0 },
        refTxnId: ref.id
      }, { silent: true });
      M.log('txn', 'حصّل', U.money(amt) + ' من ' + ref.thirdParty.name);
      M.op({
        op: 'collect', refTxnId: ref.id, txn: t,
        newCollected: U.num(ref.thirdParty.collected),
        kind: 'txn', action: 'حصّل', summary: U.money(amt) + ' من ' + ref.thirdParty.name
      });
      return t;
    },

    /* ---------- حسابات ---------- */
    /* تحصيل من طرف: على بند معيّن، أو على الطرف كله من الأقدم للأحدث.
       opts.overMode بيحدد الزيادة عن المديونية تتعامل إزاي — المستخدم هو اللي بيختار:
         'credit' (الافتراضي) = تبقى رصيد ليه عندك
         'cash'            = كاش بس، من غير أي رصيد للطرف
         'item'            = تتخصم من بند تاني مفتوح لنفس الطرف (opts.overTo)
       الكاش بيزيد بالمبلغ المحصّل كله في الحالات التلاتة. */
    collectFrom: function (partyName, amount, accountId, date, itemName, opts) {
      var amt = Math.round(U.num(amount) * 100) / 100;
      if (amt <= 0) return { collected: 0, count: 0, over: 0, applied: 0 };
      /* itemName ممكن يكون: 'item:<اسم البند>' أو 'txn:<id الحركة>' (حركة قديمة من غير بند)
         أو اسم بند قديم زي ما هو، أو فاضي = الطرف كله من الأقدم للأحدث */
      var sel = String(itemName || '');
      var list = M.db.transactions.filter(function (t) {
        if (!t.thirdParty || t.thirdParty.name !== partyName) return false;
        if (sel) {
          if (sel.indexOf('txn:') === 0) { if (t.id !== sel.slice(4)) return false; }
          else if (sel.indexOf('item:') === 0) { if (t.partyItem !== sel.slice(5)) return false; }
          else if (t.partyItem !== sel) return false;
        }
        return M.remainingOf(t) > 0;
      }).sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
      var left = amt, count = 0, applied = 0, last = null;
      function takeFrom(list2, amount2) {
        var l = amount2;
        list2.forEach(function (t) {
          if (l <= 0) return;
          var take = Math.min(M.remainingOf(t), l);
          if (take <= 0) return;
          M.collect(t.id, take, accountId, date);
          l = Math.round((l - take) * 100) / 100;
          applied = Math.round((applied + take) * 100) / 100;
          count++;
          last = t;
        });
        return l;
      }
      left = takeFrom(list, left);

      /* الزيادة عن المديونية — بتتعامل حسب اختيار المستخدم */
      var over = 0, overCash = 0;
      var mode = (opts && opts.overMode) || 'credit';
      if (left > 0 && last) {
        if (mode === 'item' && opts && opts.overTo) {
          var sel2 = String(opts.overTo || '');
          var target = M.db.transactions.filter(function (t) {
            if (!t.thirdParty || t.thirdParty.name !== partyName) return false;
            if (sel2.indexOf('txn:') === 0) { if (t.id !== sel2.slice(4)) return false; }
            else if (sel2.indexOf('item:') === 0) { if (t.partyItem !== sel2.slice(5)) return false; }
            else if (t.partyItem !== sel2) return false;
            return M.remainingOf(t) > 0;
          }).sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : 1; });
          left = takeFrom(target, left);
        }
        if (left > 0 && mode === 'cash') {
          /* كاش بس: حركة تحصيل من غير ربط ببند — الكاش بيزيد والطرف ما لوش رصيد جديد */
          var tCash = M.addTxn({
            type: 'collect', date: date || U.todayISO(), amount: left,
            accountId: accountId,
            note: 'زيادة تحصيل من ' + partyName + ' — كاش فقط'
          });
          if (tCash) { overCash = left; count++; }
          left = 0;
        } else if (left > 0) {
          /* الافتراضي (أو الفاضل بعد البند المختار): تبقى رصيد ليه عندك */
          var t2 = M.collect(last.id, left, accountId, date, { allowOver: true, note: 'زيادة تحصيل من ' + partyName + ' — بقت ليه عندك' });
          if (t2) { over = left; count++; }
        }
      }
      return { collected: Math.round((applied + over + overCash) * 100) / 100, count: count, over: over, overCash: overCash, applied: applied };
    },
    addAccount: function (a) {
      if (!M.can('edit_accounts')) return M.denied('مش مسموح لك تعدّل الحسابات.');
      a.name = cleanName(a.name);
      if (!a.name) return null;
      if (M.dupIn(M.db.accounts, a.name, a.id)) return null;
      a.id = a.id || U.uid('acc');
      a.opening = U.num(a.opening);
      if (a.color != null) { a.color = cleanColor(a.color); if (!a.color) delete a.color; }
      M.db.accounts.push(a);
      M.persist();
      var sum = a.name + ' (رصيد افتتاحي ' + U.money(a.opening) + ')';
      M.log('setup', 'أضاف حساب', sum);
      M.op({ op: 'account_add', account: a, kind: 'setup', action: 'أضاف حساب', summary: sum });
      return a;
    },
    /* فئات العدّاد بتتحفظ مع الحساب نفسه (كام 200 وكام 100…) */
    /* قاعدة ثابتة: عدّاد الفئات بيسجّل الأعداد بس — مفيش حركة، ومفيش أي تغيير في رصيد الخزنة أو أي حساب.
       الجارد اللي تحت بيمنع أي كود (حالي أو مستقبلي) إنه يلمس الحركات أو الأرصدة من المسار ده. */
    setAccountDenoms: function (accId, denoms) {
      var a = M.account(accId);
      if (!a) return false;
      if (!M.canWrite()) return false;
      var txnsBefore = (M.db.transactions || []).length;
      var balBefore = M.accountBalance(accId);
      var prev = a.denoms;
      a.denoms = denoms || {};
      if ((M.db.transactions || []).length !== txnsBefore || M.accountBalance(accId) !== balBefore) {
        a.denoms = prev;
        try { M.log('data', 'منع', 'عدّاد الفئات حاول يحرّك رصيد — اترفض'); } catch (e) {}
        return false;
      }
      M.persist();
      M.op({ op: 'account_update', id: accId, patch: { denoms: a.denoms }, kind: 'setup', action: 'عدّل حساب', summary: a.name });
      return true;
    },

    /* ---------- مطابقة الرصيد ----------
       نفس قاعدة عدّاد الفئات في الخزنة بالظبط: الرقم اللي بتكتبه بيتحفظ على
       الحساب/الكارت، والفرق بيتحسب وقت العرض. مفيش حركة، ومفيش أي تغيير في
       الرصيد أو المستخدم — والجارد تحت بيرفض أي كود (حالي أو جاي) يلمسهم. */
    setBalanceMatch: function (kind, id, actual) {
      var isCard = kind === 'card';
      var ent = isCard ? M.card(id) : M.account(id);
      if (!ent) return false;
      if (!M.canWrite()) return false;
      var txnsBefore = (M.db.transactions || []).length;
      var balBefore = isCard ? M.cardUsed(id) : M.accountBalance(id);
      var prev = ent.recon;
      var v = Math.round(U.amount(actual) * 100) / 100;
      ent.recon = { actual: v > 0 ? v : 0, at: U.todayISO() };
      if ((M.db.transactions || []).length !== txnsBefore ||
          (isCard ? M.cardUsed(id) : M.accountBalance(id)) !== balBefore) {
        ent.recon = prev;
        try { M.log('data', 'منع', 'مطابقة الرصيد حاولت تحرّك رصيد — اترفض'); } catch (e) {}
        return false;
      }
      M.persist();
      M.op(isCard
        ? { op: 'card_update', id: id, patch: { recon: ent.recon }, kind: 'setup', action: 'عدّل كارت', summary: ent.name }
        : { op: 'account_update', id: id, patch: { recon: ent.recon }, kind: 'setup', action: 'عدّل حساب', summary: ent.name });
      return true;
    },
    clearBalanceMatch: function (kind, id) {
      var isCard = kind === 'card';
      var ent = isCard ? M.card(id) : M.account(id);
      if (!ent || !ent.recon) return false;
      if (!M.canWrite()) return false;
      delete ent.recon;
      M.persist();
      M.op(isCard
        ? { op: 'card_update', id: id, patch: { recon: null }, kind: 'setup', action: 'عدّل كارت', summary: ent.name }
        : { op: 'account_update', id: id, patch: { recon: null }, kind: 'setup', action: 'عدّل حساب', summary: ent.name });
      return true;
    },
    updateAccount: function (id, patch) {
      if (!M.can('edit_accounts')) return M.denied('مش مسموح لك تعدّل الحسابات.');
      var a = M.account(id); if (!a) return;
      if (patch && patch.name != null) {
        patch.name = cleanName(patch.name);
        if (!patch.name) return null;
        if (M.dupIn(M.db.accounts, patch.name, id)) return null;
      }
      for (var k in patch) a[k] = patch[k];
      a.opening = U.num(a.opening);
      if (a.color != null) { a.color = cleanColor(a.color); if (!a.color) delete a.color; }
      M.persist();
      M.log('setup', 'عدّل حساب', a.name);
      M.op({ op: 'account_update', id: id, patch: patch, kind: 'setup', action: 'عدّل حساب', summary: a.name });
    },
    removeAccount: function (id) {
      if (!M.can('edit_accounts')) return M.denied('مش مسموح لك تعدّل الحسابات.');
      var accN = (M.account(id) || {}).name || '';
      M.db.accounts = M.db.accounts.filter(function (a) { return a.id !== id; });
      M.db.transactions = M.db.transactions.filter(function (t) {
        return t.accountId !== id && t.toAccountId !== id;
      });
      M.persist();
      M.log('setup', 'حذف حساب', accN + ' وكل حركاته');
      M.op({ op: 'account_delete', id: id, kind: 'setup', action: 'حذف حساب', summary: accN + ' وكل حركاته' });
    },

    /* ---------- كروت ---------- */
    addCard: function (c) {
      if (!M.can('edit_cards')) return M.denied('مش مسموح لك تعدّل الكروت.');
      c.name = cleanName(c.name);
      if (!c.name) return null;
      if (M.dupIn(M.db.cards, c.name, c.id)) return null;
      c.id = c.id || U.uid('card');
      c.limit = U.num(c.limit);
      if (c.color != null) { c.color = cleanColor(c.color); if (!c.color) delete c.color; }
      c.installments = c.installments || [];
      /* بداية المتابعة الافتراضية = تاريخ أول حركة على الكارت (مش النهاردة) عشان مفيش كشف حقيقي يتحوّل لرصيد قديم */
      if (!c.trackFrom) { c.trackFrom = M.earliestCardTxn(c.id) || U.todayISO(); c.trackFromAuto = true; }
      if (!c.dayHistory || !c.dayHistory.length) {
        c.dayHistory = [{ from: U.todayISO().slice(0, 7), statementDay: Math.min(28, Math.max(1, Math.round(U.num(c.statementDay)) || 1)), dueDay: Math.min(28, Math.max(1, Math.round(U.num(c.dueDay)) || 25)) }];
      }
      M.db.cards.push(c);
      M.persist();
      M.log('setup', 'أضاف كارت', c.name);
      M.op({ op: 'card_add', card: c, kind: 'setup', action: 'أضاف كارت', summary: c.name });
      return c;
    },
    updateCard: function (id, patch) {
      if (!M.can('edit_cards')) return M.denied('مش مسموح لك تعدّل الكروت.');
      var c = M.card(id); if (!c) return;
      if (patch && patch.name != null) {
        patch.name = cleanName(patch.name);
        if (!patch.name) return null;
        if (M.dupIn(M.db.cards, patch.name, id)) return null;
      }
      var prevS = U.num(c.statementDay), prevD = U.num(c.dueDay);
      var prevTrack = String(c.trackFrom || '');
      for (var k in patch) c[k] = patch[k];
      c.limit = U.num(c.limit);
      /* تغيير يوم الكشف أو السداد بيسري من الشهر الحالي — والشهور اللي فاتت بتفضل زي ما كانت */
      if (patch && patch.trackFrom != null && String(patch.trackFrom).slice(0, 10) !== prevTrack.slice(0, 10)) {
        c.trackFromAuto = false;
      }
      if (U.num(c.statementDay) !== prevS || U.num(c.dueDay) !== prevD) {
        var mk = U.todayISO().slice(0, 7);
        c.dayHistory = (c.dayHistory || []).filter(function (h) { return String(h.from || '').slice(0, 7) !== mk; });
        c.dayHistory.push({ from: mk, statementDay: Math.min(28, Math.max(1, Math.round(U.num(c.statementDay)) || 1)), dueDay: Math.min(28, Math.max(1, Math.round(U.num(c.dueDay)) || 25)) });
        c.dayHistory.sort(function (a, b) { return String(a.from) < String(b.from) ? -1 : 1; });
      }
      if (c.color != null) { c.color = cleanColor(c.color); if (!c.color) delete c.color; }
      M.persist();
      M.log('setup', 'عدّل كارت', c.name);
      M.op({ op: 'card_update', id: id, patch: patch, kind: 'setup', action: 'عدّل كارت', summary: c.name });
    },
    removeCard: function (id) {
      if (!M.can('edit_cards')) return M.denied('مش مسموح لك تعدّل الكروت.');
      var cardN = (M.card(id) || {}).name || '';
      M.db.cards = M.db.cards.filter(function (c) { return c.id !== id; });
      M.db.transactions = M.db.transactions.filter(function (t) {
        return !(t.payKind === 'card' && t.cardId === id) && t.toCardId !== id;
      });
      M.persist();
      M.log('setup', 'حذف كارت', cardN);
      M.op({ op: 'card_delete', id: id, kind: 'setup', action: 'حذف كارت', summary: cardN });
    },

    /* ---------- فئات ---------- */
    addCategory: function (name, kind, parentId) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تضيف أصناف.');
      name = cleanName(name);
      if (!name) return null;
      var parent = parentId ? M.category(parentId) : null;
      if (parent && parent.parentId) parent = M.category(parent.parentId);  /* مستوى واحد بس */
      var scope = M.db.categories.filter(function (x) {
        return parent ? x.parentId === parent.id : (!x.parentId && x.kind === (kind || 'expense'));
      });
      if (M.dupIn(scope, name)) return null;
      var c = {
        id: U.uid('cat'), name: name,
        kind: parent ? parent.kind : (kind || 'expense'),
        color: PALETTE[M.db.categories.length % PALETTE.length],
        parentId: parent ? parent.id : null,
        order: nextOrder(parent ? parent.id : null, parent ? parent.kind : (kind || 'expense'))
      };
      if (parent) delete c.color;   /* لون البند هو لون رئيسيه */
      M.db.categories.push(c);
      M.persist();
      var sum = (parent ? parent.name + ' · ' : '') + c.name + ' (' + (c.kind === 'income' ? 'دخل' : 'مصروف') + ')';
      M.log('setup', parent ? 'أضاف بند' : 'أضاف صنف', sum);
      M.op({ op: 'category_add', category: c, kind: 'setup', action: 'أضاف صنف', summary: sum });
      return c;
    },
    /* تعديل صنف: الاسم واللون والصنف الرئيسي — بيتحول لعملية حذف+إضافة بنفس الـid عشان يشتغل على السيرفر للعضو */
    updateCategory: function (id, patch) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تضيف أصناف.');
      var c = M.category(id);
      if (!c) return null;
      if (patch && patch.name != null) {
        patch.name = cleanName(patch.name);
        if (!patch.name) return null;
        var tgt = patch.parentId != null ? patch.parentId : c.parentId;
        var tkind = patch.kind || c.kind;
        var sameScope = M.db.categories.filter(function (x) {
          return x.id !== id && (tgt ? x.parentId === tgt : (!x.parentId && x.kind === tkind));
        });
        if (M.dupIn(sameScope, patch.name)) return null;
      }
      patch = patch || {};
      if (patch.name !== undefined) {
        var nm = String(patch.name || '').trim();
        if (!nm) return null;
        c.name = nm;
      }
      if (patch.color && !c.parentId) {
        c.color = patch.color;
        /* كل بنود الصنف بتاخد نفس اللون — مفيش لون مخزّن للبند */
        M.childrenOf(c.id).forEach(function (k) { delete k.color; });
      }
      if (patch.parentId !== undefined) {
        var p = patch.parentId ? M.category(patch.parentId) : null;
        if (p && (p.parentId || p.id === id)) p = null;
        c.parentId = p ? p.id : null;
        if (p) c.kind = p.kind;
      }
      M.persist();
      M.log('setup', 'عدّل صنف', M.catLabel(id));
      M.op({ op: 'category_delete', id: id, kind: 'setup', action: 'عدّل صنف', summary: c.name });
      M.op({ op: 'category_add', category: c, kind: 'setup', action: 'عدّل صنف', summary: c.name });
      return c;
    },
    renameCategory: function (id, name) { return M.updateCategory(id, { name: name }); },
    /* نقل بند لصنف رئيسي تاني */
    setCategoryParent: function (id, parentId) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تضيف أصناف.');
      var c = M.category(id);
      var p = parentId ? M.category(parentId) : null;
      if (!c || !p || p.parentId || p.id === id) return null;
      c.parentId = p.id;
      c.kind = p.kind;
      M.persist();
      M.log('setup', 'نقل بند', c.name + ' ← ' + p.name);
      M.op({ op: 'category_delete', id: id, kind: 'setup', action: 'نقل بند', summary: c.name });
      M.op({ op: 'category_add', category: c, kind: 'setup', action: 'نقل بند', summary: c.name });
      return c;
    },
    /* حذف صنف. لو رئيسي وفيه بنود: opts.items = 'move' مع opts.moveTo، أو 'delete' */
    removeCategory: function (id, opts) {
      if (!M.can('add_categories')) return M.denied('مش مسموح لك تضيف أصناف.');
      opts = opts || {};
      var c = M.category(id);
      if (!c) return null;
      var catN = c.name;
      var kids = M.childrenOf(id);
      var dropped = [];
      kids.forEach(function (k) {
        if (opts.items === 'move' && opts.moveTo && opts.moveTo !== id && M.category(opts.moveTo) && !M.category(opts.moveTo).parentId) {
          k.parentId = opts.moveTo;
          k.kind = M.category(opts.moveTo).kind;
          M.op({ op: 'category_delete', id: k.id, kind: 'setup', action: 'نقل بند', summary: k.name });
          M.op({ op: 'category_add', category: k, kind: 'setup', action: 'نقل بند', summary: k.name });
        } else {
          dropped.push(k.id);
          M.db.categories = M.db.categories.filter(function (x) { return x.id !== k.id; });
          M.db.budgets = (M.db.budgets || []).filter(function (b) { return b.categoryId !== k.id; });
          M.op({ op: 'category_delete', id: k.id, kind: 'setup', action: 'حذف صنف', summary: k.name });
        }
      });
      /* لو بننقل البنود، حركات الصنف نفسه تروح معاهم عشان ماتضيعش من التقارير */
      var movedTxns = 0;
      if (opts.items === 'move' && opts.moveTo && M.category(opts.moveTo)) {
        M.db.transactions.forEach(function (t) {
          if (t.categoryId === id) {
            t.categoryId = opts.moveTo;
            movedTxns++;
            M.op({ op: 'txn_update', id: t.id, patch: { categoryId: opts.moveTo }, kind: 'txn', action: 'نقل حركة', summary: t.note || '' });
          }
        });
      }
      M.db.categories = M.db.categories.filter(function (x) { return x.id !== id; });
      M.db.budgets = (M.db.budgets || []).filter(function (b) { return b.categoryId !== id; });
      M.persist();
      M.log('setup', 'حذف صنف', catN + (dropped.length ? ' (ومعاه ' + dropped.length + ' بند)' : '') + (movedTxns ? ' ونقل ' + movedTxns + ' حركة' : ''));
      M.op({ op: 'category_delete', id: id, kind: 'setup', action: 'حذف صنف', summary: catN });
      return { id: id, name: catN, dropped: dropped.length, moved: kids.length - dropped.length, movedTxns: movedTxns };
    },

    /* ---------- الأطراف (المستحق عندهم) ---------- */
    partyNames: function () {
      var set = {};
      (M.db.parties || []).forEach(function (p) { if (p && p.name) set[p.name] = 1; });
      M.db.transactions.forEach(function (t) {
        if (t.thirdParty && t.thirdParty.name) set[t.thirdParty.name] = 1;
      });
      return Object.keys(set);
    },
    addParty: function (name) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      name = cleanName(name);
      if (!name) return null;
      M.db.parties = M.db.parties || [];
      var found = M.dupIn(M.db.parties, name);
      if (found) return found;
      var p = { id: U.uid('party'), name: name, createdAt: new Date().toISOString() };
      M.db.parties.push(p);
      M.persist();
      M.log('setup', 'أضاف طرف', name);
      M.op({ op: 'party_add', party: p, kind: 'setup', action: 'أضاف طرف', summary: name });
      return p;
    },
    /* ---------- بنود الطرف: إضافة/تعديل/حذف/ترتيب ---------- */
    savePartyItems: function (party, action, summary) {
      M.persist();
      M.log('setup', action || 'عدّل بنود طرف', summary || party.name);
      M.op({ op: 'party_delete', id: party.id, kind: 'setup', action: action, summary: summary });
      M.op({ op: 'party_add', party: party, kind: 'setup', action: action, summary: summary });
    },
    addPartyItem: function (partyName, itemName) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var nm = cleanName(itemName);
      if (!nm) return null;
      var p = M.partyByName(partyName) || M.addParty(partyName);
      if (!p) return null;
      p.items = p.items || [];
      var dupItem = M.dupIn(p.items, nm);
      if (dupItem) return dupItem;
      var max = -1;
      p.items.forEach(function (it) { var o = Number(it.order); if (isFinite(o) && o > max) max = o; });
      var item = { id: U.uid('pitem'), name: nm, order: max + 1 };
      p.items.push(item);
      M.savePartyItems(p, 'أضاف بند لطرف', p.name + ' · ' + nm);
      return item;
    },
    renamePartyItem: function (partyName, itemId, newName) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var p = M.partyByName(partyName);
      if (!p || !p.items) return null;
      var it = p.items.filter(function (x) { return x.id === itemId; })[0];
      if (!it) return null;
      var nm = String(newName || '').trim();
      if (!nm) return null;
      var oldName = it.name;
      it.name = nm;
      /* الحركات اللي على البند القديم تتحول للاسم الجديد */
      M.db.transactions.forEach(function (t) {
        if (t.thirdParty && t.thirdParty.name === p.name && t.partyItem === oldName) {
          t.partyItem = nm;
          M.op({ op: 'txn_update', id: t.id, patch: { partyItem: nm }, kind: 'txn', action: 'عدّل بند', summary: nm });
        }
      });
      M.savePartyItems(p, 'عدّل بند طرف', p.name + ' · ' + nm);
      return it;
    },
    removePartyItem: function (partyName, itemId) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var p = M.partyByName(partyName);
      if (!p || !p.items) return null;
      var it = p.items.filter(function (x) { return x.id === itemId; })[0];
      if (!it) return null;
      p.items = p.items.filter(function (x) { return x.id !== itemId; });
      var n = 0;
      /* الحركات بتفضل زي ما هي — بترجع «بدون بند» */
      M.db.transactions.forEach(function (t) {
        if (t.thirdParty && t.thirdParty.name === p.name && t.partyItem === it.name) {
          delete t.partyItem;
          n++;
          M.op({ op: 'txn_update', id: t.id, patch: { partyItem: null }, kind: 'txn', action: 'شال بند', summary: it.name });
        }
      });
      M.savePartyItems(p, 'حذف بند طرف', p.name + ' · ' + it.name);
      return { name: it.name, txns: n };
    },
    movePartyItem: function (partyName, itemId, dir) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var p = M.partyByName(partyName);
      if (!p || !p.items) return false;
      var list = M.partyItems(partyName);
      var i = -1;
      list.forEach(function (x, idx) { if (x.id === itemId) i = idx; });
      var j = i + (dir < 0 ? -1 : 1);
      if (i < 0 || j < 0 || j >= list.length) return false;
      var moving = list[i];
      list.splice(i, 1);
      list.splice(j, 0, moving);
      list.forEach(function (it, idx) { it.order = idx; });
      M.savePartyItems(p, 'رتّب بنود طرف', p.name);
      return true;
    },
    removeParty: function (id) {
      if (!M.can('add_txn') && !M.can('edit_txn')) return M.denied('مش مسموح لك تعدّل الأطراف.');
      var pn = ((M.db.parties || []).filter(function (p) { return p.id === id; })[0] || {}).name || '';
      M.db.parties = (M.db.parties || []).filter(function (p) { return p.id !== id; });
      M.persist();
      M.log('setup', 'حذف طرف', pn);
      M.op({ op: 'party_delete', id: id, kind: 'setup', action: 'حذف طرف', summary: pn });
    },

    /* ---------- بيانات ---------- */
    resetToDemo: function () { if (M.isMember() || !M.canWrite()) return M.denied('ده للمالك بس.'); var l = (M.db && M.db.log) || []; M.db = normalize(seed()); M.db.log = l; M.log('data', 'حمّل', 'بيانات تجريبية'); M.persist(); },
    /* مسح كامل: بيسيب التطبيق فاضي بجد (مفيش أصناف ولا حسابات) — بيسيب سجل الأحداث بس */
    resetToEmpty: function () {
      if (M.isMember() || !M.canWrite()) { M.denied('ده للمالك بس.'); return null; }
      var l = (M.db && M.db.log) || [];
      M.db = normalize(bareDb());
      M.db.log = l;
      M.log('data', 'مسح', 'مسح كل البيانات');
      M.persist();
      return true;
    },
    /* مسح اختياري: بيحدد المستخدم هيمسح إيه، وممكن فترة للحركات (من/إلى) */
    /* المسح للمالك بس — مش لأي عضو، ولو حاول من الكونسول السيرفر بيرفض */
    canWipe: function () {
      if (window.Auth && Auth.configured && Auth.configured() && Auth.isOwner && !Auth.isOwner()) return false;
      return M.canWrite();
    },

    /* مسح كل حاجة والبداية من الصفر: حركات وحسابات وكروت وأصناف وأطراف وميزانيات وسجل */
    wipeAll: function () {
      if (!M.canWipe()) { M.denied(M.isMember() ? 'المسح للمالك بس.' : 'ده للمالك بس.'); return null; }
      var before = {
        transactions: (M.db.transactions || []).length,
        accounts: (M.db.accounts || []).length,
        cards: (M.db.cards || []).length,
        parties: (M.db.parties || []).length,
        budgets: (M.db.budgets || []).length,
        categories: (M.db.categories || []).length,
        log: (M.db.log || []).length
      };
      var fresh = bareDb();   /* فاضي بجد: مفيش أصناف افتراضية ولا خزنة */
      fresh.log = [];
      M.db = normalize(fresh);
      M.state.month = U.thisMonth();
      M.state.day = null;
      M.state.txFilter = { type: 'all', src: 'all', srcType: 'all', q: '' };
      M.state.editingId = null;
      M.persist();
      return { before: before };
    },

    wipeParts: function (opts) {
      if (!M.canWipe()) { M.denied(M.isMember() ? 'المسح للمالك بس.' : 'ده للمالك بس.'); return null; }
      opts = opts || {};
      var from = opts.from || '', to = opts.to || '';
      var inRange = function (t) {
        var d = String(t.date || '');
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      };
      var before = {
        transactions: (M.db.transactions || []).length,
        accounts: (M.db.accounts || []).length,
        cards: (M.db.cards || []).length,
        parties: (M.db.parties || []).length,
        budgets: (M.db.budgets || []).length,
        categories: (M.db.categories || []).length,
        log: (M.db.log || []).length
      };
      var removed = { transactions: 0, accounts: 0, cards: 0, parties: 0, budgets: 0, categories: 0, log: 0 };

      /* الحسابات والكروت: بنشيل معاهم الحركات اللي بتشاور عليهم عشان مفيش صفوف معلّقة */
      var deadAcc = {}, deadCard = {}, deadCat = {}, deadParty = {};
      if (opts.accounts) (M.db.accounts || []).forEach(function (a) { deadAcc[a.id] = 1; });
      if (opts.cards) (M.db.cards || []).forEach(function (c) { deadCard[c.id] = 1; });
      if (opts.categories) (M.db.categories || []).forEach(function (c) { deadCat[c.id] = 1; });
      if (opts.parties) (M.db.parties || []).forEach(function (p) { deadParty[p.name] = 1; });

      var keep = [];
      (M.db.transactions || []).forEach(function (t) {
        var drop = false;
        if (opts.transactions && inRange(t)) drop = true;
        if (deadAcc[t.accountId] || deadAcc[t.toAccountId]) drop = true;
        if (deadCard[t.cardId] || deadCard[t.toCardId]) drop = true;
        if (deadCat[t.categoryId]) drop = true;
        if (t.thirdParty && deadParty[t.thirdParty.name]) drop = true;
        if (drop) removed.transactions++; else keep.push(t);
      });
      M.db.transactions = keep;

      if (opts.accounts) { removed.accounts = (M.db.accounts || []).length; M.db.accounts = []; }
      if (opts.cards) { removed.cards = (M.db.cards || []).length; M.db.cards = []; }
      if (opts.parties) { removed.parties = (M.db.parties || []).length; M.db.parties = []; }
      if (opts.budgets) { removed.budgets = (M.db.budgets || []).length; M.db.budgets = []; }
      if (opts.categories) { removed.categories = (M.db.categories || []).length; M.db.categories = []; }
      /* السجل لوحده — من غير ما نلمس أي حاجة تانية */
      if (opts.log) { removed.log = (M.db.log || []).length; M.db.log = []; }

      var bits = [];
      if (removed.transactions) bits.push(removed.transactions + ' حركة');
      if (removed.accounts) bits.push(removed.accounts + ' حساب');
      if (removed.cards) bits.push(removed.cards + ' كارت');
      if (removed.parties) bits.push(removed.parties + ' طرف');
      if (removed.budgets) bits.push(removed.budgets + ' ميزانية');
      if (removed.categories) bits.push(removed.categories + ' صنف');
      if (removed.log) bits.push(removed.log + ' مدخل سجل');
      /* لو السجل نفسه هو اللي بيتمسح، مش بنكتب فيه سطر بعدها — كان هيرجع فاضي مش فاضي */
      if (!opts.log) M.log('data', 'مسح', bits.length ? bits.join(' · ') : 'مفيش حاجة اتحددت');
      M.persist();
      return { before: before, removed: removed, summary: bits.join(' · ') };
    },

    /* رجوع الأصناف الافتراضية + خزنة الكاش لو مفيش أي حساب */
    restoreDefaults: function () {
      if (M.isMember() || !M.canWrite()) { M.denied('ده للمالك بس.'); return null; }
      var out = { cats: 0, acc: false };
      var have = {};
      (M.db.categories || []).forEach(function (c) { have[c.name + '|' + c.kind] = 1; });
      DEFAULT_CATS.forEach(function (c) {
        if (have[c[0] + '|' + c[1]]) return;
        M.db.categories.push({ id: U.uid('cat'), name: c[0], kind: c[1], color: c[2] });
        out.cats++;
      });
      if (!(M.db.accounts || []).length) { M.db.accounts.push(defaultCashAccount()); out.acc = true; }
      if (out.cats || out.acc) {
        M.log('data', 'استرجاع', 'الأصناف الافتراضية' + (out.acc ? ' + خزنة الكاش' : ''));
        M.persist();
      }
      return out;
    },
    DEFAULT_CATS: DEFAULT_CATS,
    /* إضافة خزنة الكاش (بيستخدمها زرار «ضيف خزنة الكاش» اللي بيظهر لما مفيش حسابات) */
    addCashAccount: function (opening) {
      if (M.isMember() || !M.canWrite()) { M.denied('ده للمالك بس.'); return null; }
      var a = defaultCashAccount();
      if (opening !== undefined && opening !== null && opening !== '') a.opening = U.num(opening);
      M.db.accounts.push(a);
      M.log('setup', 'ضاف', 'خزنة الكاش');
      M.persist();
      return a;
    },
    setAccountOpening: function (id, amount) {
      if (M.isMember() || !M.canWrite()) { M.denied('ده للمالك بس.'); return null; }
      var a = M.account(id);
      if (!a) return null;
      a.opening = U.num(amount);
      M.log('setup', 'عدّل', 'الرصيد الافتتاحي — ' + a.name + ' ' + U.money(a.opening));
      M.persist();
      return a;
    },
    /* استيراد سجل تاريخي: بيضيف حركات قديمة كـ«سجل» — بتظهر في التقارير والفلترة
       بالشهر، بس مش بتلمس الأرصدة الحالية ولا المستحق على الأطراف */
    /* استعادة الإعداد: حسابات + كروت + تصنيفات + أطراف ببنودهم + حركات الأرصدة (افتتاحي وسلف).
       كله بالاسم: الموجود ما يتكررش، والناقص بس اللي بيتعمل — ينفع على نسخة فاضية أو ناقصة. */
    /* معاينة قبل أي كتابة: الملف فيه إيه، وكام حاجة منه جديدة عندك */
    setupPreview: function (obj) {
      if (!obj || typeof obj !== 'object') return null;
      var nn = normName;
      var P = { accounts: { total: 0, fresh: 0 }, cards: { total: 0, fresh: 0 },
        categories: { total: 0, fresh: 0 }, parties: { total: 0, fresh: 0, items: 0 },
        transactions: { total: 0, fresh: 0 }, budgets: { total: 0, fresh: 0 } };
      (obj.accounts || []).forEach(function (a) {
        if (!a || !a.name) return;
        P.accounts.total++;
        if (!M.db.accounts.some(function (x) { return nn(x.name) === nn(a.name); })) P.accounts.fresh++;
      });
      (obj.cards || []).forEach(function (c) {
        if (!c || !c.name) return;
        P.cards.total++;
        if (!M.db.cards.some(function (x) { return nn(x.name) === nn(c.name); })) P.cards.fresh++;
      });
      (obj.categories || []).forEach(function (c) {
        if (!c || !c.name) return;
        var kind = c.kind === 'income' ? 'income' : 'expense';
        var main = M.mainCats(kind).filter(function (x) { return nn(x.name) === nn(c.name); })[0];
        P.categories.total++;
        if (!main) P.categories.fresh++;
        (c.children || []).forEach(function (cn) {
          if (!cn) return;
          P.categories.total++;
          if (!main || !M.childrenOf(main.id).some(function (x) { return nn(x.name) === nn(cn); })) P.categories.fresh++;
        });
      });
      (obj.parties || []).forEach(function (p) {
        if (!p || !p.name) return;
        P.parties.total++;
        if (!M.partyByName(p.name)) P.parties.fresh++;
        P.parties.items += (p.items || []).length;
      });
      var noLink = 0;
      (obj.transactions || []).forEach(function (t) {
        if (!t || !t.type) return;
        P.transactions.total++;
        if (!t.id || !M.db.transactions.some(function (x) { return x.id === t.id; })) P.transactions.fresh++;
        if (!t.accountId && !t.cardId) noLink++;
      });
      P.transactions.noLink = noLink;
      (obj.budgets || []).forEach(function (b) { if (b) { P.budgets.total++; P.budgets.fresh++; } });
      return P;
    },

    importSetup: function (obj, opts) {
      if (M.isMember() || !M.canWrite()) return { error: 'ده للمالك بس.' };
      if (!obj || typeof obj !== 'object') return { error: 'الملف مش صالح' };
      var sec = (opts && opts.sections) || {};
      var want = function (k) { return sec[k] !== false; };
      var out = { accounts: 0, cards: 0, categories: 0, parties: 0, items: 0, txns: 0, budgets: 0, kept: [], skipped: 0 };

      (want('accounts') ? (obj.accounts || []) : []).forEach(function (a) {
        if (!a || !a.name) return;
        var have = M.db.accounts.filter(function (x) { return normName(x.name) === normName(a.name); })[0];
        if (have) {
          out.kept.push('حساب: ' + have.name);
          if (!U.num(have.opening) && U.num(a.opening)) {
            have.opening = U.num(a.opening);
            M.log('setup', 'عدّل', 'رصيد افتتاحي — ' + have.name + ' ' + U.money(have.opening));
          }
          return;
        }
        if (M.addAccount({ name: a.name, bank: a.bank || a.name, kind: a.kind || 'bank', opening: U.num(a.opening), color: a.color })) out.accounts++;
      });

      (want('cards') ? (obj.cards || []) : []).forEach(function (c) {
        if (!c || !c.name) return;
        var have = M.db.cards.filter(function (x) { return normName(x.name) === normName(c.name); })[0];
        if (have) { out.kept.push('كارت: ' + have.name); return; }
        if (M.addCard({ name: c.name, bank: c.bank || c.name, limit: U.num(c.limit),
          statementDay: U.num(c.statementDay) || 1, dueDay: U.num(c.dueDay) || 25,
          minPercent: U.num(c.minPercent) || 5, color: c.color })) out.cards++;
      });

      (want('categories') ? (obj.categories || []) : []).forEach(function (c) {
        if (!c || !c.name) return;
        var kind = c.kind === 'income' ? 'income' : 'expense';
        var main = M.mainCats(kind).filter(function (x) { return normName(x.name) === normName(c.name); })[0];
        if (!main) { main = M.addCategory(c.name, kind, null); if (main) out.categories++; }
        if (!main) return;
        (c.children || []).forEach(function (cn) {
          if (!cn) return;
          if (M.childrenOf(main.id).some(function (x) { return normName(x.name) === normName(cn); })) return;
          if (M.addCategory(cn, kind, main.id)) out.categories++;
        });
      });

      (want('parties') ? (obj.parties || []) : []).forEach(function (p) {
        if (!p || !p.name) return;
        var have = M.partyByName(p.name);
        if (!have) { have = M.addParty(p.name); if (have) out.parties++; }
        if (!have) return;
        if (out.kept.indexOf('طرف: ' + have.name) === -1 && !(p.items || []).length) out.kept.push('طرف: ' + have.name);
        (p.items || []).forEach(function (it) {
          var nm = cleanName(typeof it === 'string' ? it : (it && it.name) || '');
          if (!nm) return;
          if (M.dupIn(have.items || [], nm)) return;
          if (M.addPartyItem(have.name, nm)) out.items++;
        });
      });

      var accByName = {}, cardByName = {};
      M.db.accounts.forEach(function (a) { accByName[normName(a.name)] = a.id; });
      M.db.cards.forEach(function (c) { cardByName[normName(c.name)] = c.id; });
      (want('transactions') ? (obj.transactions || []) : []).forEach(function (raw) {
        if (!raw || !raw.type) return;
        var id = raw.id || U.uid('txn');
        if (M.db.transactions.some(function (x) { return x.id === id; })) return;
        var t = JSON.parse(JSON.stringify(raw));
        t.id = id;
        if (t.accountName) t.accountId = accByName[normName(t.accountName)] || t.accountId || null;
        if (t.cardName) t.cardId = cardByName[normName(t.cardName)] || t.cardId || null;
        /* لو الحركة على حساب/كارت مش موجود ومش مختار نستورده — بنتخطاها ونقول */
        var needsAcc = needsAccOf(t);
        var needsCard = (t.payKind === 'card' || t.type === 'cardpay' || t.type === 'transfer');
        if (needsAcc && !t.accountId) { out.skipped++; return; }
        if (t.type === 'cardpay' && !t.cardId) { out.skipped++; return; }
        if (t.type === 'expense' && t.payKind === 'card' && !t.cardId) { out.skipped++; return; }
        delete t.accountName; delete t.cardName; delete t.categoryName;
        t.createdAt = t.createdAt || new Date().toISOString();
        t.amount = U.num(t.amount); t.qty = U.num(t.qty) || 1; t.unitPrice = U.num(t.unitPrice) || t.amount;
        if (!t.payKind) t.payKind = t.cardId ? 'card' : 'account';
        M.db.transactions.push(t);
        out.txns++;
      });
      if (want('budgets') && Array.isArray(obj.budgets)) {
        M.db.budgets = M.db.budgets || [];
        obj.budgets.forEach(function (b) {
          if (!b || !b.categoryId) return;
          if (M.db.budgets.some(function (x) { return x.categoryId === b.categoryId; })) return;
          var cat = M.category(b.categoryId);
          if (!cat) { out.skipped++; return; }
          M.db.budgets.push({ id: U.uid('bud'), categoryId: b.categoryId, amount: U.num(b.amount), month: b.month || null });
          out.budgets++;
        });
      }
      if (out.txns) sortTxns();
      /* الترتيب: order الصريح في الملف الأول، والباقي ياخد ترتيبه في الملف */
      M.db.accounts.forEach(function (a, i) { if (!isFinite(Number(a.order))) a.order = i; });
      (M.db.cards || []).forEach(function (c, i) { if (!isFinite(Number(c.order))) c.order = i; });
      var fileParties = obj.parties || [];
      (M.db.parties || []).forEach(function (pp) {
        var src = null;
        fileParties.forEach(function (fp) { if (!src && fp && fp.name && normName(fp.name) === normName(pp.name)) src = fp; });
        if (src && isFinite(Number(src.order))) pp.order = Number(src.order);
        (pp.items || []).forEach(function (it) {
          var fo = null;
          if (src) (src.items || []).forEach(function (fi) {
            if (fo === null && fi && typeof fi === 'object' && fi.name && normName(fi.name) === normName(it.name) && isFinite(Number(fi.order))) fo = Number(fi.order);
          });
          if (fo !== null) it.order = fo;
        });
      });
      (M.db.parties || []).forEach(function (pp, i) { if (!isFinite(Number(pp.order))) pp.order = i; });
      M.partiesOrdered().forEach(function (pp, i) { pp.order = i; });
      (M.db.parties || []).forEach(function (pp) {
        (pp.items || []).forEach(function (it, j) { if (!isFinite(Number(it.order))) it.order = j; });
        (pp.items || []).slice().sort(function (a, b) { return Number(a.order) - Number(b.order); })
          .forEach(function (it, j) { it.order = j; });
      });
      M.log('data', 'استورد', 'استعادة إعداد — ' + out.accounts + ' حساب · ' + out.cards + ' كارت · ' +
        out.categories + ' صنف · ' + out.parties + ' طرف · ' + out.items + ' بند · ' + out.txns + ' حركة');
      M.persist();
      return out;
    },

    /* ===== معاينة أقسام ملف نسخة (للاستعادة الانتقائية) =====
       بيرجّع لكل قسم: كام في الملف وكام عندك دلوقتي. مفيش أي تغيير هنا. */
    restorePreview: function (obj) {
      obj = obj || {};
      var n = function (a) { return Array.isArray(a) ? a.length : 0; };
      var items = 0, myItems = 0;
      (obj.parties || []).forEach(function (p) { items += ((p && p.items) || []).length; });
      (M.db.parties || []).forEach(function (p) { myItems += ((p && p.items) || []).length; });
      var fs = obj.settings || {}, cs = M.db.settings || {};
      var noLink = 0;
      (obj.transactions || []).forEach(function (t) { if (t && t.type && !t.accountId && !t.cardId) noLink++; });
      return {
        accounts: { file: n(obj.accounts), mine: n(M.db.accounts) },
        cards: { file: n(obj.cards), mine: n(M.db.cards) },
        categories: { file: n(obj.categories), mine: n(M.db.categories) },
        parties: { file: n(obj.parties), mine: n(M.db.parties), items: items, myItems: myItems },
        transactions: { file: n(obj.transactions), mine: n(M.db.transactions), noLink: noLink },
        budgets: { file: n(obj.budgets), mine: n(M.db.budgets) },
        settings: { file: (fs.currency || fs.locale) ? 1 : 0, mine: (cs.currency || cs.locale) ? 1 : 0, currency: fs.currency || '', locale: fs.locale || '' },
        log: { file: n(obj.log), mine: n(M.db.log) }
      };
    },

    /* ===== الاستعادة الانتقائية: كل قسم معلّم بيتمسح ويترجع من الملف، والباقي ما يتلمسش ===== */
    restoreSections: function (obj, opts) {
      if (M.isMember() || !M.canWrite()) return { error: 'ده للمالك بس.' };
      if (!obj || typeof obj !== 'object') return { error: 'الملف مش صالح' };
      var sec = (opts && opts.sections) || {};
      var want = function (k) { return sec[k] !== false; };
      var copy = function (x) { return JSON.parse(JSON.stringify(x == null ? null : x)); };
      var out = { accounts: 0, cards: 0, categories: 0, parties: 0, items: 0, txns: 0, budgets: 0,
        settings: 0, log: 0, skipped: 0, orphans: 0, sections: [] };

      /* بنجهّز كل حاجة في نسخة شغل الأول — الداتا الحقيقية ما بتتلمسش غير في الآخر مرة واحدة.
         ولو الملف مفيهوش القسم أصلاً، القسم اللي عندك ما بيتمسحش. */
      var work = {
        accounts: M.db.accounts || [], cards: M.db.cards || [], categories: M.db.categories || [],
        parties: M.db.parties || [], budgets: M.db.budgets || [], transactions: M.db.transactions || [],
        settings: M.db.settings || {}, log: M.db.log || []
      };
      var replaced = {};
      function take(k, label) {
        if (!want(k) || !Array.isArray(obj[k])) return;
        work[k] = copy(obj[k]);
        replaced[k] = true;
        out[k] = work[k].length;
        out.sections.push(label);
      }
      take('accounts', 'الأرصدة');
      take('cards', 'الكروت');
      take('categories', 'التصنيفات');
      take('parties', 'الأطراف');
      take('budgets', 'الميزانيات');
      take('transactions', 'الحركات');
      if (replaced.parties) work.parties.forEach(function (p) { out.items += ((p && p.items) || []).length; });
      if (want('settings') && obj.settings && typeof obj.settings === 'object') {
        var keepFlag = (M.db.settings && M.db.settings.cardDaysMigrated) || obj.settings.cardDaysMigrated;
        work.settings = copy(obj.settings);
        if (keepFlag) work.settings.cardDaysMigrated = true;
        replaced.settings = true; out.settings = 1; out.sections.push('الإعدادات');
      }
      if (want('log') && Array.isArray(obj.log)) {
        work.log = copy(obj.log); replaced.log = true; out.log = work.log.length; out.sections.push('السجل');
      }
      if (!out.sections.length) return { error: 'ما اخترتش أي قسم ترجعه.' };

      /* أسماء العناصر قبل التغيير — بنستخدمها لو رقم الحساب في الملف مختلف عن اللي عندك */
      var oldName = { accounts: {}, cards: {}, categories: {} };
      (M.db.accounts || []).forEach(function (a) { oldName.accounts[a.id] = normName(a.name); });
      (M.db.cards || []).forEach(function (c) { oldName.cards[c.id] = normName(c.name); });
      (M.db.categories || []).forEach(function (c) { oldName.categories[c.id] = normName(c.name); });
      var fileName = { accounts: {}, cards: {}, categories: {} };
      (obj.accounts || []).forEach(function (a) { if (a && a.id) fileName.accounts[a.id] = normName(a.name); });
      (obj.cards || []).forEach(function (c) { if (c && c.id) fileName.cards[c.id] = normName(c.name); });
      (obj.categories || []).forEach(function (c) { if (c && c.id) fileName.categories[c.id] = normName(c.name); });

      /* ربط الحركات والميزانيات بالحسابات/الكروت/التصنيفات اللي هتكون موجودة بعد الاستعادة */
      var byName = { accounts: {}, cards: {}, categories: {} };
      work.accounts.forEach(function (a) { byName.accounts[normName(a.name)] = a.id; });
      work.cards.forEach(function (c) { byName.cards[normName(c.name)] = c.id; });
      work.categories.forEach(function (c) { byName.categories[normName(c.name)] = c.id; });
      var lists = { accounts: work.accounts, cards: work.cards, categories: work.categories };
      function fix(id, kind) {
        if (!id) return id;
        if (lists[kind].some(function (x) { return x.id === id; })) return id;
        var nm = oldName[kind][id] || fileName[kind][id];
        if (nm && byName[kind][nm]) return byName[kind][nm];
        return null;
      }
      /* الحساب/الكارت/الصنف الافتراضي: بنربط بيه أي حركة ناقصة الربط بدل ما تتساب معلّقة */
      var defAcc = work.accounts.filter(function (a) { return a.kind === 'cash'; })[0] || work.accounts[0] || null;
      var defCard = work.cards[0] || null;
      function defCat(kind) {
        var kk = kind === 'income' ? 'income' : 'expense';
        var c = work.categories.filter(function (x) { return (x.kind || 'expense') === kk && !x.parentId; })[0] ||
                work.categories.filter(function (x) { return (x.kind || 'expense') === kk; })[0] || work.categories[0] || null;
        return c ? c.id : null;
      }
      var linked = { acc: 0, card: 0, cat: 0, noAcc: 0 };
      work.transactions.forEach(function (t) {
        var needsAcc = needsAccOf(t);
        var needsCard = (t.payKind === 'card' || t.type === 'cardpay' || t.type === 'transfer');
        if (needsAcc) {
          var a2 = fix(t.accountId, 'accounts');
          if (a2) t.accountId = a2;
          else if (defAcc) { t.accountId = defAcc.id; linked.acc++; }
          else linked.noAcc++;
        } else if (t.accountId) {
          var a2b = fix(t.accountId, 'accounts'); if (a2b) t.accountId = a2b;
        }
        if (t.toAccountId) { var a3 = fix(t.toAccountId, 'accounts'); if (a3) t.toAccountId = a3; else if (defAcc) { t.toAccountId = defAcc.id; linked.acc++; } }
        if (needsCard) {
          var c2 = fix(t.cardId, 'cards');
          if (c2) t.cardId = c2;
          else if (defCard) { t.cardId = defCard.id; t.payKind = 'card'; linked.card++; }
        } else if (t.cardId) {
          var c2b = fix(t.cardId, 'cards'); if (c2b) t.cardId = c2b;
        }
        if (t.toCardId) { var c3 = fix(t.toCardId, 'cards'); if (c3) t.toCardId = c3; else if (defCard) { t.toCardId = defCard.id; linked.card++; } }
        var g2 = t.categoryId ? fix(t.categoryId, 'categories') : null;
        if (g2) t.categoryId = g2;
        else { var dc = defCat(t.type === 'income' ? 'income' : 'expense'); if (dc) { t.categoryId = dc; linked.cat++; } }
      });
      out.linked = linked;
      if (linked.noAcc) {
        return { error: 'الاستعادة اتلغت وبياناتك زي ما هي: فيه ' + linked.noAcc + ' حركة محتاجة حساب ومفيش أي حساب في الملف ولا عندك تربطها بيه.' };
      }
      out.txns = work.transactions.length;
      var budgetsRestored = !!replaced.budgets;
      var bdrop = 0, borphan = 0;
      work.budgets = work.budgets.filter(function (b) {
        if (!b || !b.categoryId) { if (budgetsRestored) { bdrop++; return false; } borphan++; return true; }
        var g = fix(b.categoryId, 'categories');
        if (!g) { if (budgetsRestored) { bdrop++; return false; } borphan++; return true; }
        b.categoryId = g; return true;
      });
      if (bdrop) out.skipped += bdrop;
      if (borphan) out.orphans += borphan;
      out.budgets = work.budgets.length;
      if (replaced.accounts) work.accounts.forEach(function (a, i) { if (!isFinite(Number(a.order))) a.order = i; });
      if (replaced.cards) work.cards.forEach(function (c, i) { if (!isFinite(Number(c.order))) c.order = i; });

      /* نسخة أمان قبل أي استعادة: بنحفظ الحالة الحالية الأول عشان الرجوع يبقى ضغطة واحدة */
      try {
        localStorage.setItem('masarif.prerestore.v1', JSON.stringify({ at: new Date().toISOString(), sections: out.sections, db: M.db }));
      } catch (e) {}

      /* الحفظ الفعلي — مرة واحدة، بعد ما كل حاجة اتظبطت */
      M.db.accounts = work.accounts;
      M.db.cards = work.cards;
      M.db.categories = work.categories;
      M.db.parties = work.parties;
      M.db.budgets = work.budgets;
      M.db.transactions = work.transactions;
      M.db.settings = work.settings;
      M.db.log = work.log;
      sortTxns();
      M.log('data', 'استرجع', 'من ملف — ' + out.sections.join(' · '));
      M.persist();
      return out;
    },

    /* الحركات المعلّقة: مربوطة بحساب/كارت/صنف مش موجود */
    orphanTxns: function () {
      var accs = {}, cards = {}, cats = {};
      (M.db.accounts || []).forEach(function (a) { accs[a.id] = 1; });
      (M.db.cards || []).forEach(function (c) { cards[c.id] = 1; });
      (M.db.categories || []).forEach(function (c) { cats[c.id] = 1; });
      return (M.db.transactions || []).filter(function (t) {
        var needsAcc = needsAccOf(t);
        var needsCard = (t.payKind === 'card' || t.type === 'cardpay' || t.type === 'transfer');
        if (needsAcc && (!t.accountId || !accs[t.accountId])) return true;
        if (t.toAccountId && !accs[t.toAccountId]) return true;
        if (needsCard && (!t.cardId || !cards[t.cardId])) return true;
        if (t.toCardId && !cards[t.toCardId]) return true;
        if (!t.categoryId || !cats[t.categoryId]) return true;
        return false;
      });
    },
    /* إصلاح: بنربط الحركات المعلّقة بالخزنة/أول كارت/الصنف الافتراضي — من غير أي مسح ولا استبدال */
    repairOrphans: function () {
      if (M.isMember() || !M.canWrite()) return { error: 'ده للمالك بس.' };
      var list = M.orphanTxns();
      if (!list.length) return { fixed: 0, txns: (M.db.transactions || []).length };
      var accs = {}, cards = {}, cats = {};
      (M.db.accounts || []).forEach(function (a) { accs[a.id] = 1; });
      (M.db.cards || []).forEach(function (c) { cards[c.id] = 1; });
      (M.db.categories || []).forEach(function (c) { cats[c.id] = 1; });
      var defAcc = (M.db.accounts || []).filter(function (a) { return a.kind === 'cash'; })[0] || (M.db.accounts || [])[0] || null;
      var defCard = (M.db.cards || [])[0] || null;
      function defCat(kind) {
        var kk = kind === 'income' ? 'income' : 'expense';
        var c = (M.db.categories || []).filter(function (x) { return (x.kind || 'expense') === kk && !x.parentId; })[0] ||
                (M.db.categories || []).filter(function (x) { return (x.kind || 'expense') === kk; })[0] || (M.db.categories || [])[0] || null;
        return c ? c.id : null;
      }
      try { localStorage.setItem('masarif.prerestore.v1', JSON.stringify({ at: new Date().toISOString(), sections: ['قبل ربط الحركات'], db: M.db })); } catch (e) {}
      var n = 0, accN = 0, cardN = 0, catN = 0;
      list.forEach(function (t) {
        var needsAcc = needsAccOf(t);
        var needsCard = (t.payKind === 'card' || t.type === 'cardpay' || t.type === 'transfer');
        if (needsAcc && (!t.accountId || !accs[t.accountId]) && defAcc) { t.accountId = defAcc.id; accN++; }
        if (t.toAccountId && !accs[t.toAccountId] && defAcc) { t.toAccountId = defAcc.id; accN++; }
        if (needsCard && (!t.cardId || !cards[t.cardId]) && defCard) { t.cardId = defCard.id; t.payKind = 'card'; cardN++; }
        if (t.toCardId && !cards[t.toCardId] && defCard) { t.toCardId = defCard.id; cardN++; }
        if (!t.categoryId || !cats[t.categoryId]) { var dc = defCat(t.type === 'income' ? 'income' : 'expense'); if (dc) { t.categoryId = dc; catN++; } }
        n++;
      });
      sortTxns();
      M.log('data', 'أصلح', 'ربط ' + n + ' حركة بحساباتها');
      M.persist();
      return { fixed: n, acc: accN, card: cardN, cat: catN, txns: (M.db.transactions || []).length };
    },

    /* الحالة اللي كانت قبل آخر استعادة — للرجوع بضغطة واحدة */
    preRestore: function () {
      try {
        var raw = localStorage.getItem('masarif.prerestore.v1');
        if (!raw) return null;
        var o = JSON.parse(raw);
        if (!o || !o.db || !Array.isArray(o.db.transactions)) return null;
        return o;
      } catch (e) { return null; }
    },
    undoPreRestore: function () {
      if (M.isMember() || !M.canWrite()) return { error: 'ده للمالك بس.' };
      var o = M.preRestore();
      if (!o) return { error: 'مفيش حالة محفوظة قبل الاستعادة.' };
      var cur = JSON.parse(JSON.stringify(M.db));
      M.db = normalize(o.db);
      M.db.log = cur.log || M.db.log || [];
      M.log('data', 'رجّع', 'الحالة اللي قبل آخر استعادة');
      M.persist();
      try { localStorage.setItem('masarif.prerestore.v1', JSON.stringify({ at: new Date().toISOString(), sections: ['رجوع'], db: cur })); } catch (e) {}
      return { ok: true, txns: (M.db.transactions || []).length, accounts: (M.db.accounts || []).length };
    },

    /* استيراد بنود الأطراف: بيضيف بنود لأطراف موجودة بالاسم بس — مش بيعمل أطراف جديدة،
       ومش بيلمس أي حركة أو رصيد أو تصنيف. البند وصف بس (مالوش مبلغ). */
    importPartyItems: function (obj) {
      if (M.isMember() || !M.canWrite()) return { added: 0, skipped: 0, missing: [], error: 'ده للمالك بس.' };
      var list = obj && obj.parties;
      if (!Array.isArray(list)) return { added: 0, skipped: 0, missing: [], error: 'مفيش أطراف في الملف' };
      var added = 0, skipped = 0, missing = [];
      list.forEach(function (row) {
        if (!row || !row.name) return;
        var p = M.partyByName(row.name);
        if (!p) { missing.push(row.name); return; }
        (row.items || []).forEach(function (it) {
          var nm = cleanName(typeof it === 'string' ? it : (it && it.name) || '');
          if (!nm) return;
          if (M.dupIn(p.items || [], nm)) { skipped++; return; }
          var made = M.addPartyItem(p.name, nm);
          if (made) added++; else skipped++;
        });
      });
      M.log('data', 'استورد', 'بنود أطراف — ' + added + ' بند');
      return { added: added, skipped: skipped, missing: missing };
    },

    importHistory: function (obj) {
      if (M.isMember() || !M.canWrite()) return { added: 0, skipped: 0, error: 'ده للمالك بس.' };
      if (!obj || !Array.isArray(obj.transactions)) return { added: 0, skipped: 0, error: 'مفيش حركات في الملف' };
      var byName = {};
      (M.db.accounts || []).forEach(function (a) { byName['acc:' + normName(a.name)] = a.id; });
      (M.db.cards || []).forEach(function (c) { byName['card:' + normName(c.name)] = c.id; });
      var catKey = function (c) { return normName(c.name) + '|' + (c.kind || 'expense'); };
      var catMap = {};
      (M.db.categories || []).forEach(function (c) { catMap[catKey(c)] = c.id; });
      var partyMap = {};
      (M.db.parties || []).forEach(function (p) { partyMap[normName(p.name)] = p.name; });

      var added = 0, skipped = 0;
      (obj.categories || []).forEach(function (c) {
        if (!c || !c.name) return;
        var k = catKey(c);
        if (catMap[k]) return;
        var made = M.addCategory(c.name, c.kind || 'expense', null);
        if (made) catMap[k] = made.id;
      });

      obj.transactions.forEach(function (raw) {
        if (!raw || !raw.type) { skipped++; return; }
        var id = raw.id || U.uid('txn');
        if (M.db.transactions.some(function (x) { return x.id === id; })) { skipped++; return; }
        var t = JSON.parse(JSON.stringify(raw));
        t.id = id;
        t.historical = true;
        t.createdAt = t.createdAt || new Date().toISOString();
        /* الحساب/الكارت ممكن ييجوا بالاسم — لو مش موجودين بنعملهم برصيد صفر (السجل مش بيحرّكه) */
        if (t.accountName) {
          var ak = 'acc:' + normName(t.accountName);
          if (!byName[ak]) { var madeA = M.addAccount({ name: t.accountName, kind: 'bank', opening: 0 }); if (madeA) byName[ak] = madeA.id; }
          t.accountId = byName[ak] || t.accountId || null;
        }
        if (t.cardName) {
          var ck = 'card:' + normName(t.cardName);
          if (!byName[ck]) { var madeC = M.addCard({ name: t.cardName, limit: 0 }); if (madeC) byName[ck] = madeC.id; }
          t.cardId = byName[ck] || t.cardId || null;
        }
        if (t.categoryName) {
          var kind = (t.type === 'income' ? 'income' : 'expense');
          var kk = normName(t.categoryName) + '|' + kind;
          if (!catMap[kk]) { var madeCat = M.addCategory(t.categoryName, kind, null); if (madeCat) catMap[kk] = madeCat.id; }
          t.categoryId = catMap[kk] || t.categoryId || null;
        }
        if (t.thirdParty && t.thirdParty.name && !partyMap[normName(t.thirdParty.name)]) M.addParty(t.thirdParty.name);
        delete t.accountName; delete t.cardName; delete t.categoryName;
        M.db.transactions.push(t);
        added++;
      });
      sortTxns();
      M.persist();
      M.log('data', 'استورد', 'سجل قديم — ' + added + ' حركة');
      return { added: added, skipped: skipped };
    },

    importDb: function (obj) { if (M.isMember() || !M.canWrite()) return M.denied('ده للمالك بس.'); var l = (M.db && M.db.log) || []; M.db = normalize(obj); M.db.log = l; M.log('data', 'استورد', 'نسخة احتياطية'); M.persist(); }
  };

  /* ---------- مطابقة كشف البنك: نلاقي الحركات اللي البنك مش حاططها في الكشف ----------
     البنك ساعات بياخد حركة يوم 28 في الكشف وساعات لأ، فالمطابقة بالرقم مش بالتاريخ:
     بندوّر على مجموعة حركات مجموعها بيساوي الفرق بالمليم. أول حاجة بنجرّب «آخر الحركات»
     لأن ده اللي بيحصل غالباً، وبعدها أي مجموعة مطابقة بأقل عدد حركات. */
  function popcount(x) { var n = 0; while (x) { n += x & 1; x >>>= 1; } return n; }
  function reconMatch(items, targetCents) {
    var res = { ids: [], cents: 0, exact: false, kind: '', closest: null };
    if (!items.length || targetCents <= 0) return res;
    /* الأحدث الأول — عشان «آخر الحركات» تبقى هي أول تجربة */
    var sorted = items.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return 0;
    });
    /* 1) ذيل متصل: آخر k حركة */
    var run = 0, tail = [];
    for (var i = 0; i < sorted.length; i++) {
      run += sorted[i].cents; tail.push(sorted[i].id);
      if (run === targetCents) return { ids: tail.slice(), cents: run, exact: true, kind: 'tail', closest: null };
      if (run > targetCents) break;
    }
    /* 2) أي مجموعة مطابقة — نتقابل في النص (أقل عدد حركات) */
    var list = sorted.slice(0, 26);
    var n = list.length, h = Math.floor(n / 2);
    function sums(arr) {
      var out = [{ s: 0, mask: 0 }];
      for (var i = 0; i < arr.length; i++) {
        var c = arr[i].cents, len = out.length;
        for (var j = 0; j < len; j++) out.push({ s: out[j].s + c, mask: out[j].mask | (1 << i) });
      }
      return out;
    }
    var L = sums(list.slice(0, h)), R = sums(list.slice(h));
    var rmap = {}, rsorted = [];
    R.forEach(function (x) {
      var cur = rmap[x.s];
      var cnt = popcount(x.mask);
      if (!cur) { rsorted.push(x.s); rmap[x.s] = { mask: x.mask, cnt: cnt }; }
      else if (cnt < cur.cnt) rmap[x.s] = { mask: x.mask, cnt: cnt };
    });
    var best = null, bestCnt = 0;
    L.forEach(function (x) {
      var hit = rmap[targetCents - x.s];
      if (!hit) return;
      var total = popcount(x.mask) + hit.cnt;
      if (!best || total < bestCnt) { best = { lm: x.mask, rm: hit.mask }; bestCnt = total; }
    });
    function idsOf(lm, rm) {
      var out = [];
      for (var i = 0; i < h; i++) if (lm & (1 << i)) out.push(list[i].id);
      for (var j = 0; j < n - h; j++) if (rm & (1 << j)) out.push(list[h + j].id);
      return out;
    }
    if (best) return { ids: idsOf(best.lm, best.rm), cents: targetCents, exact: true, kind: 'subset', closest: null };

    /* 3) مفيش مطابقة بالمليم — أقرب مجموع (للعرض بس، لازم يختار بنفسه) */
    rsorted.sort(function (a, b) { return a - b; });
    var near = null;
    L.forEach(function (x) {
      var need = targetCents - x.s, lo = 0, hi = rsorted.length - 1, bestI = -1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (rsorted[mid] <= need) { bestI = mid; lo = mid + 1; } else hi = mid - 1;
      }
      [bestI, bestI + 1].forEach(function (idx) {
        if (idx < 0 || idx >= rsorted.length) return;
        var s = x.s + rsorted[idx], d = Math.abs(s - targetCents);
        if (s <= 0) return;
        if (!near || d < near.d) near = { lm: x.mask, rm: rmap[rsorted[idx]].mask, s: s, d: d };
      });
    });
    if (near) res.closest = { ids: idsOf(near.lm, near.rm), cents: near.s };
    return res;
  }

  function sortTxns() {
    M.db.transactions.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || '') < (a.createdAt || '') ? -1 : 1;
    });
  }

  /* ---------- ترتيب الأصناف اليدوي ---------- */
  function byOrder(a, b) {
    var ao = Number(a && a.order), bo = Number(b && b.order);
    if (!isFinite(ao)) ao = 1e9;
    if (!isFinite(bo)) bo = 1e9;
    if (ao !== bo) return ao - bo;
    return String(a && a.name || '').localeCompare(String(b && b.name || ''), 'ar');
  }
  function nextOrder(parentId, kind) {
    var max = -1;
    (M.db.categories || []).forEach(function (c) {
      if ((c.parentId || null) !== (parentId || null) || c.kind !== kind) return;
      var o = Number(c.order);
      if (isFinite(o) && o > max) max = o;
    });
    return max + 1;
  }
  /* بيعيد ترقيم مجموعة الإخوة 0..n-1 ويحفظ — وبيرسل عملية لكل صنف اتغير ترتيبه عشان العضو يشوف نفس الترتيب */
  function applyOrder(list, action, summary) {
    var changed = [];
    list.forEach(function (c, i) {
      if (Number(c.order) !== i) { c.order = i; changed.push(c); }
    });
    if (!changed.length) return false;
    M.persist();
    if (action) M.log('setup', action, summary || '');
    changed.forEach(function (c) {
      M.op({ op: 'category_delete', id: c.id, kind: 'setup', action: action, summary: summary });
      M.op({ op: 'category_add', category: c, kind: 'setup', action: action, summary: summary });
    });
    return true;
  }

  var needsSave = false;   /* normalize كمّلت حقل ناقص → لازم يتحفظ مرة واحدة */

  /* تاريخ أول حركة على كارت معيّن */
  function earliestTxnOnCard(db, cardId) {
    var d = '';
    (db.transactions || []).forEach(function (t) {
      if (!t || t.historical || !t.date) return;
      var onCard = (t.payKind === 'card' && t.cardId === cardId) || (t.type === 'cardpay' && t.toCardId === cardId);
      if (!onCard) return;
      var iso = String(t.date).slice(0, 10);
      if (!d || iso < d) d = iso;
    });
    return d || null;
  }
  function normalize(db) {
    if (!db || typeof db !== 'object') return emptyDb();
    db.accounts = db.accounts || [];
    db.cards = db.cards || [];
    /* تنظيف الأسماء: شيل اللاحقة القديمة «· حساب / · كارت / · محفظة» وتوحيد الاسم مع الجهة */
    var SUFFIX = /\s*[·\-]\s*(حساب|كارت|محفظة)\s*$/;
    function cleanEntityName(x) {
      var n = String(x == null ? '' : x).replace(SUFFIX, '').replace(/\s+/g, ' ').trim();
      return n;
    }
    db.accounts.forEach(function (a) {
      a.name = cleanEntityName(a.name);
      a.bank = cleanEntityName(a.bank === '—' ? '' : a.bank);
      if (!a.name && a.bank) a.name = a.bank;
      if (!a.bank && a.name) a.bank = a.name;
      if (a.last4 != null) { a.last4 = String(a.last4).replace(/\D/g, '').slice(-4); if (!a.last4) delete a.last4; }
    });
    /* ترتيب الحسابات اليدوي: كل حساب ليه order — الأقدم بياخد ترتيبه بالترتيب الحالي */
    db.accounts.forEach(function (a, i) { if (!isFinite(Number(a.order))) a.order = i; });
    db.cards.forEach(function (c) {
      c.name = cleanEntityName(c.name);
      c.bank = cleanEntityName(c.bank);
      if (!c.name && c.bank) c.name = c.bank;
      if (!c.bank && c.name) c.bank = c.name;
      if (c.last4 != null) { c.last4 = String(c.last4).replace(/\D/g, '').slice(-4); if (!c.last4) delete c.last4; }
    });
    db.parties = db.parties || [];
    db.categories = db.categories || [];
    /* الأصناف القديمة كلها بقت أصناف رئيسية (parentId = null) — والبنود مستوى واحد بس */
    var catById = {};
    db.categories.forEach(function (c) { if (!c.parentId) c.parentId = null; catById[c.id] = c; });
    db.categories.forEach(function (c) {
      if (!c.parentId) return;
      var p = catById[c.parentId];
      if (!p || p.id === c.id || p.parentId) { c.parentId = null; return; }
      c.kind = p.kind;
    });
    /* ترتيب الأصناف: كل صنف ليه order — الأصناف القديمة بتاخد ترتيبها الحالي زي ما هو */
    var orderGroups = {};
    db.categories.forEach(function (c) {
      var g = (c.parentId || 'main') + '|' + c.kind;
      (orderGroups[g] = orderGroups[g] || []).push(c);
    });
    Object.keys(orderGroups).forEach(function (g) {
      var arr = orderGroups[g], used = {};
      arr.forEach(function (c) {
        var o = Number(c.order);
        if (!isFinite(o) || used[o]) c.order = null;
        else used[o] = 1;
      });
      var next = 0;
      arr.forEach(function (c) {
        if (c.order !== null) return;
        while (used[next]) next++;
        c.order = next;
        used[next] = 1;
      });
    });
    /* الترحيل: أي لون متخزن على بند بيتشال — البند بيلبس لون رئيسيه */
    db.categories.forEach(function (c) { if (c.parentId) delete c.color; });
    /* الكروت: ترتيب محفوظ زي الحسابات */
    (db.cards || []).forEach(function (c, i) { if (!isFinite(Number(c.order))) c.order = i; });
    /* الأطراف: كل طرف ليه بنود، والحركات القديمة بتبقى «بدون بند» */
    db.parties.forEach(function (p, pi) {
      if (!isFinite(Number(p.order))) p.order = pi;
      p.items = Array.isArray(p.items) ? p.items : [];
      p.items.forEach(function (it, i) {
        if (!it.id) it.id = U.uid('pitem');
        if (!isFinite(Number(it.order))) it.order = i;
      });
    });
    db.budgets = db.budgets || [];
    db.transactions = db.transactions || [];
    /* مرة واحدة: الكروت اللي على افتراضي التطبيق القديم (كشف 25 / سداد 10) تبقى 1 / 25 */
    db.settings = db.settings || {};
    if (!db.settings.cardDaysMigrated) {
      (db.cards || []).forEach(function (c) {
        if (U.num(c.statementDay) === 25 && U.num(c.dueDay) === 10) { c.statementDay = 1; c.dueDay = 25; }
      });
      db.settings.cardDaysMigrated = true;
    }
    db.settings = db.settings || { currency: 'EGP' };
    db.log = db.log || [];
    db.cards.forEach(function (c) {
      c.installments = c.installments || [];
      /* فترة إعدادات واحدة لكل شهر — الأخيرة بتكسب */
      if (c.dayHistory && c.dayHistory.length) { M.cleanDayHistory(c); needsSave = true; }
      /* بداية المتابعة: الافتراضي تاريخ أول حركة على الكارت (مش النهاردة) */
      if (!c.trackFrom) { c.trackFrom = earliestTxnOnCard(db, c.id) || U.todayISO(); needsSave = true; }
    });
    /* مرة واحدة: كروت كان «بداية المتابعة» فيها متثبت على النهاردة (الافتراضي القديم) بتحوّل
       كشوف حقيقية لرصيد قديم. بنرجّعها لأول حركة على الكارت. */
    if (!db.settings.trackFromFixed) {
      db.cards.forEach(function (c) {
        var first = earliestTxnOnCard(db, c.id);
        if (first && c.trackFrom && String(c.trackFrom).slice(0, 10) > first) {
          c.trackFrom = first;
          c.trackFromAuto = true;
          needsSave = true;
        }
      });
      db.settings.trackFromFixed = true;
      needsSave = true;
    }
    db.transactions.forEach(function (t) {
      /* ترحيل: أي حركة كارت ملاحظتها «رصيد افتتاحي» بتتعامل كرصيد افتتاحي */
      if (!t.opening && t.payKind === 'card' && t.cardId && /رصيد\s*افتتاحي/.test(String(t.note || ''))) {
        t.opening = true;
        needsSave = true;
      }
      t.amount = U.num(t.amount);
      t.qty = U.num(t.qty) || 1;
      t.unitPrice = U.num(t.unitPrice) || t.amount;
      if (!t.payKind) t.payKind = t.cardId ? 'card' : 'account';
    });
    return db;
  }

  window.M = M;
})();

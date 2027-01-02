/* تشغيل التطبيق: التنقل، الشريط العلوي، التوجيه، والدخول */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views;

  /* زرار المظهر — بيرجع فاضي لو موديول الثيم مش محمّل */
  function themeBtn(cls) { return (window.Theme && window.Theme.buttonHtml) ? window.Theme.buttonHtml(cls) : ''; }

  var NAV = [
    { id: 'dashboard', label: 'الرئيسية', icon: 'home' },
    { id: 'add', label: 'حركة جديدة', icon: 'plus' },
    { id: 'accounts', label: 'الأرصدة', icon: 'wallet' },
    { id: 'cards', label: 'كريدت كارد', icon: 'card' },
    { id: 'debt', label: 'المديونية', icon: 'user' },
    { id: 'cats', label: 'تصنيفات الحركات', icon: 'grid' },
    { id: 'budget', label: 'الميزانية', icon: 'target' },
    { id: 'reports', label: 'التقارير', icon: 'chart' },
    { id: 'logs', label: 'السجلات', icon: 'list' },
    { id: 'settings', label: 'الإعدادات', icon: 'settings' }
  ];
  var MONTH_VIEWS = { dashboard: 1, logs: 1, budget: 1, reports: 1, debt: 1 };
  /* الروابط القديمة بتفضل شغالة: سجل الحركات وسجل البرنامج بقوا تابين جوه صفحة السجلات */
  var LOG_ALIAS = { transactions: 'txn', log: 'app' };

  var App = {
    current: 'dashboard',
    saving: false,
    bound: false,
    /* زرار «حركة جديدة»: 'none' = القائمة بس، 'logs' = كمان زرار صغير في هيدر صفحة الحركات */
    quickAddScope: 'logs',

    canEdit: function () { return !(window.Auth && Auth.canEdit) || Auth.canEdit(); },
    can: function (what) { return !(window.Auth && Auth.can) || Auth.can(what); },
    isRemote: function () { return !!(window.Auth && Auth.configured && Auth.configured()); },

    /* الصفحات اللي العضو يقدر يفتحها حسب صلاحياته */
    allowed: function (id) {
      var p = (window.Auth && Auth.perms) ? Auth.perms() : null;
      if (!p) return true;
      var anyTxn = p.tx_expense || p.tx_income || p.tx_transfer || p.tx_loan;
      switch (id) {
        case 'add': return p.add_txn;
        case 'transactions': return anyTxn;
        case 'logs': return anyTxn || !!p.log;
        case 'accounts': return p.accounts;
        case 'cards': return p.cards;
        case 'budget': return p.budgets;
        case 'reports': return p.reports;
        case 'log': return p.log;
        case 'cats': return true;   /* الأصناف والأطراف: العرض للكل والتعديل حسب الصلاحية */
        default: return true;
      }
    },

    /* فحص النسخة: لو الملف اللي على السيرفر أحدث من اللي شغال، بنقول للمستخدم يحدّث
       بدل ما يفضل شغال على كود قديم من الكاش */
    checkForUpdate: function () {
      if (!window.fetch) return;
      var cur = App.versionInfo().version;
      if (!cur) return;
      var tick = function () {
        fetch('assets/js/version.js?t=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { return r.text(); })
          .then(function (t) {
            var m = t.match(/version\s*:\s*'([^']+)'/);
            if (m && m[1] && m[1] !== cur) App.showUpdateBar(m[1]);
          })
          .catch(function () {});
      };
      setTimeout(tick, 1500);
      setInterval(tick, 120000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    },
    showUpdateBar: function (remote) {
      if (document.getElementById('update-bar')) return;
      var bar = document.createElement('div');
      bar.id = 'update-bar';
      bar.className = 'update-bar';
      bar.innerHTML = '<span>فيه نسخة جديدة (' + U.esc(String(remote)) + ') — حدّث عشان تشوف آخر تعديل</span>' +
        '<button type="button" class="btn btn-sm btn-primary" id="update-now">تحديث</button>';
      document.body.appendChild(bar);
      bar.querySelector('#update-now').onclick = function () {
        var u = location.pathname + '?u=' + Date.now() + (location.hash || '');
        location.replace(u);
      };
    },
    /* رقم النسخة من مصدر واحد (assets/js/version.js) — البناء هو اللي بيكتبه */
    version: function () {
      var v = window.APP_VERSION || {};
      return v.version ? 'v' + v.version : '';
    },
    versionInfo: function () {
      var v = window.APP_VERSION || {};
      return { version: v.version || '', released: v.released || '' };
    },

    nav: function () {
      return NAV.filter(function (n) { return App.allowed(n.id); });
    },

    go: function (view) {
      if (LOG_ALIAS[view]) { App.setLogsTab(LOG_ALIAS[view]); view = 'logs'; }
      if (!Views[view] || !App.allowed(view)) view = 'dashboard';
      location.hash = '#/' + view;
    },

    /* تاب صفحة السجلات: txn (سجل الحركات) أو app (سجل البرنامج) */
    logsTab: function () { return M.state.logsTab === 'app' ? 'app' : 'txn'; },
    setLogsTab: function (t) { M.state.logsTab = (t === 'app' ? 'app' : 'txn'); },

    /* ---------------- التشغيل ---------------- */
    boot: function () {
      /* رابط استعادة كلمة السر أول حاجة: بنفتح بيه جلسة ونطلب باسورد جديد
         (قبل App.bind عشان مفيش رسم ولا تنقّل على شاشات الاستعادة) */
      var rec = (window.Auth && Auth.recoveryFromUrl) ? Auth.recoveryFromUrl() : null;
      if (rec && rec.ok && window.AuthUI && AuthUI.reset) { AuthUI.reset(); return; }
      if (rec && rec.stale && window.AuthUI && AuthUI.resetStale) { AuthUI.resetStale(rec); return; }
      App.bind();
      App.checkForUpdate();
      Auth.init().then(function (st) {
        if (st.status === 'login') { AuthUI.login({ onDone: App.boot }); return; }
        if (st.status === 'nomember') { AuthUI.noMember({ email: st.email, onDone: App.boot }); return; }
        return App.start();
      }).catch(function (e) {
        console.error(e);
        AuthUI.error('مشكلة في التحميل', e.message || String(e), App.boot);
      });
    },

    start: function () {
      return Store.create().then(function (ad) {
        return ad.load().then(function (db) { return { ad: ad, db: db }; });
      }).then(function (r) {
        var fresh = !r.db;   /* أول تشغيل بجد بس — لو فيه صف محفوظ (حتى لو فاضي) منزرعش افتراضي */
        var db = fresh ? M.empty() : r.db;
        M.init(r.ad, db);
        /* تغييرات من آخر مرة ما اتزامنتش مع السيرفر: بنعرضها ونحاول نبعتها،
           ولو فشلت بتفضل على الجهاز وبشريط «مش متزامن» */
        var pend = (r.ad.kind === 'supabase' && M.readPending) ? M.readPending() : null;
        if (pend) {
          M.db = pend.db;
          setTimeout(function () {
            M.retrySave().then(function (ok) { if (!ok) App.markUnsynced(); });
          }, 600);
        }
        if (fresh && r.ad.kind === 'local') M.saveNow();
        App.ready = true;
        if (window.Idle && Idle.start) Idle.start();
        AuthUI.hide();
        App.buildChrome();
        App.route();
        var boot = document.getElementById('boot');
        if (boot) { boot.classList.add('hide'); setTimeout(function () { if (boot.parentNode) boot.remove(); }, 320); }
        if (r.ad.kind === 'supabase') App.offerSyncDirection(r.db, fresh);
      }).catch(function (e) {
        console.error(e);
        AuthUI.error('مش قادر أحمّل بياناتك', e.message || String(e), function () { location.reload(); });
      });
    },

    /* أول تشغيل للمزامنة: نحدّد الاتجاه صريح — مفيش أي حاجة بتحصل لوحدها.
       • السحابة فاضية  → نعرض رفع بيانات المتصفح.
       • السحابة فيها بيانات + الجهاز فيه بيانات → نسأله: يرفع بتاع المتصفح (ويستبدل اللي في الحساب)
         ولا يستخدم بتاع الحساب. وقبل أي استبدال بنحفظ نسخة من بيانات الحساب على الجهاز. */
    offerSyncDirection: function (cloudDb, fresh) {
      if (!App.canEdit() || !Store.localSnapshot) return;
      var local = Store.localSnapshot();
      var cloudN = (cloudDb && cloudDb.transactions) ? cloudDb.transactions.length : 0;
      var localN = (local && local.transactions) ? local.transactions.length : 0;
      if (!localN) return;                       /* مفيش حاجة على الجهاز */
      var mark = localN + ':' + cloudN;
      if (Store.syncAsked() === mark) return;    /* سألناه خلاص على نفس الحالة */

      if (fresh || !cloudN) {
        U.confirm({
          title: 'بياناتك القديمة على الجهاز',
          okText: 'ارفعها لحسابي', cancelText: 'ابدأ فاضي',
          message: 'لقيت ' + localN + ' حركة محفوظة على الجهاز من قبل ما تسجّل دخول. تحب ترفعها لحسابك دلوقتي؟ (النسخة على الجهاز هتفضل زي ما هي)'
        }).then(function (ok) {
          Store.markSyncAsked(mark);
          if (!ok) return;
          M.importDb(local);
          U.toast('تم رفع البيانات لحسابك', 'ok');
          App.render();
        });
        return;
      }

      Store.markSyncAsked(mark);
      U.confirm({
        title: 'فيه بيانات في الحساب وبيانات على الجهاز',
        okText: 'ارفع بيانات المتصفح',
        cancelText: 'استخدم بيانات الحساب',
        message: 'الحساب فيه ' + cloudN + ' حركة، والجهاز فيه ' + localN + ' حركة.\n' +
          'لو رفعت بتاع المتصفح: بيانات الحساب بتستبدل، وبنسخة منها بتتحفظ على الجهاز الأول (تقدر ترجّعها من الإعدادات).\n' +
          'لو استخدمت بتاع الحساب: البيانات اللي على الجهاز مش بتتمسح من المتصفح، بس الشاشة هتعرض بيانات الحساب.'
      }).then(function (up) {
        if (!up) { U.toast('شغّال على بيانات الحساب', 'ok'); return; }
        Store.savePrevCloud(cloudDb);
        M.importDb(local);
        U.toast('اترفعت بيانات المتصفح — ونسخة الحساب القديمة محفوظة', 'ok');
        App.render();
      });
    },

    bind: function () {
      if (App.bound) return;
      App.bound = true;
      window.addEventListener('hashchange', App.route);
      /* زرار «حركة جديدة» في الهيدر أو الدايرة العايمة — نفس المعالج */
      U.on(document.body, 'click', '[data-quick-add]', function (e, el) {
        e.preventDefault();
        M.state.editingId = null;
        M.state.draft = null;
        App.go('add');
      });
      document.addEventListener('db:saved', App.markSaved);
      document.addEventListener('click', function (e) {
        var so = e.target.closest ? e.target.closest('[data-signout]') : null;
        if (so) { e.preventDefault(); App.signOut(); }
      });
      U.on(document.body, 'click', '.list-row[data-txn] [data-edit]', function (e, el) {
        var row = el.closest('[data-txn]');
        if (row) { e.preventDefault(); App.editTxn(row.getAttribute('data-txn')); }
      });
      U.on(document.body, 'click', '.list-row[data-txn] [data-del]', function (e, el) {
        var row = el.closest('[data-txn]');
        if (row) { e.preventDefault(); App.deleteTxn(row.getAttribute('data-txn')); }
      });
      /* زرار المظهر شغال في كل الشاشات، حتى شاشة الدخول */
      U.on(document.body, 'click', '[data-theme-toggle]', function (e) {
        e.preventDefault();
        if (window.Theme) window.Theme.toggle();
      });
      /* زرار «ضيف خزنة الكاش» — بيظهر بدل أي قائمة فاضية */
      U.on(document.body, 'click', '[data-add-cash]', function (e) {
        e.preventDefault();
        if (!M.canWrite()) { U.toast('حسابك للاطلاع فقط — مفيش تعديل.', 'err'); return; }
        var acc = M.addCashAccount ? M.addCashAccount() : null;
        if (!acc) return;
        U.toast('اتضافت خزنة الكاش — حدد رصيدها الافتتاحي', 'ok');
        App.render();
        if (VH.askOpening) VH.askOpening(acc.id);
      });
      U.on(document.body, 'click', '[data-toggle-cat]', function (e, el) {
        e.preventDefault();
        if (VH.toggleCat) VH.toggleCat(el.getAttribute('data-toggle-cat'));
        App.render();
      });
      U.on(document.body, 'click', '[data-opening]', function (e, el) {
        e.preventDefault();
        if (VH.askOpening) VH.askOpening(el.getAttribute('data-opening'));
      });
      /* تغيير المظهر بيعيد رسم الصفحة الحالية (الرسوم بتقرا ألوان الثيم وقت الرسم) */
      if (window.Theme) window.Theme.on(function () {
        var app = document.getElementById('app');
        if (app && !app.hidden) App.render();
      });
    },

    signOut: function () {
      U.confirm({
        title: 'تسجيل الخروج', okText: 'اخرج',
        message: 'هتخرج من الحساب وهتحتاج تسجّل دخول تاني عشان تشوف البيانات.'
      }).then(function (ok) {
        if (!ok) return;
        Auth.signOut().then(function () {
          if (Auth.configured()) location.reload();
          else App.boot();
        });
      });
    },

    route: function () {
      if (!App.ready) return;
      var h = (location.hash || '').replace(/^#\/?/, '');
      /* #/transactions و #/log لسه بيفتحوا — بس جوه صفحة السجلات على التاب بتاعهم */
      if (LOG_ALIAS[h]) { App.setLogsTab(LOG_ALIAS[h]); h = 'logs'; }
      var view = Views[h] ? h : 'dashboard';
      if (!App.allowed(view)) view = 'dashboard';
      /* كل صفحة بتفتح على حالتها الأساسية: نخرج من أي قسم/تاب/تعديل جوه الصفحة اللي كنا فيها */
      if (App.current && App.current !== view) App.resetViewState();
      /* «تعديل حركة» بيفتح صفحة الإضافة — بنرجّع التعديل بعد تصفير الحالة عشان الحفظ يعدّل مش يضيف */
      if (view === 'add' && App._pendingEdit) M.state.editingId = App._pendingEdit;
      if (view === 'logs' && !M.state.logsTab) App.setLogsTab('txn');
      App._pendingEdit = null;
      App.current = view;
      App.render();
    },

    /* تصفير حالة الواجهة المؤقتة (قسم الإعدادات، تاب الأصناف، فلاتر، مسودة، تعديل) */
    resetViewState: function () {
      var st = (window.M && M.state) || {};
      st.settingsSec = '';
      st.editingId = null;
      if (st.txFilter) st.txFilter = { type: 'all', src: 'all', srcType: 'all', q: '' };
      st.selTxns = {};
      st.catsKind = 'expense';
      st.catsMain = null;
      st.reportsTab = '';
      st.logFilter = '';
    },

    render: function () {
      if (!App.ready) return;
      var v = Views[App.current];
      if (!v) return;
      App.buildSidebar();
      App.buildTopbar();
      App.buildFab();
      /* بنستبدل عنصر الصفحة بعنصر جديد كل مرة عشان مستمعي الأحداث القديمة تتمسح
         (لو استخدمنا نفس العنصر، كل رسمة بتضيف مستمع جديد ويفتح نفس النافذة أكتر من مرة) */
      var old = document.getElementById('view');
      var el = document.createElement('div');
      el.id = 'view';
      el.className = 'view';
      old.parentNode.replaceChild(el, old);
      el.innerHTML = v.render();
      /* أمان: أي عنصر ترتيب متكرر بنفس الـ id في نفس القايمة بيتشال (مستحيل يظهر مرتين) */
      (function dedupe(box) {
        var seen = {};
        Array.prototype.slice.call(box.querySelectorAll('[data-drag-item]')).forEach(function (x) {
          var k = (x.getAttribute('data-drag-list') || '') + '|' + x.getAttribute('data-drag-item');
          if (seen[k]) { x.parentNode.removeChild(x); return; }
          seen[k] = 1;
          x.classList.remove('dragging');
          x.classList.remove('drop-hint');
        });
      })(el);
      if (v.mount) v.mount(el);
      window.scrollTo(0, 0);
    },

    buildChrome: function () {
      App.buildSidebar();
      App.buildTabbar();
    },

    userChip: function () {
      if (!App.isRemote()) return '';
      var em = Auth.email() || '';
      /* سطر صغير بس: الإيميل اللي داخل بيه + زرار الخروج */
      return '<div class="user-chip">' +
        '<span class="u-mail" dir="ltr" title="' + U.esc(em) + '">' + U.esc(em) + '</span>' +
        '<button class="icon-btn" data-signout title="تسجيل الخروج" aria-label="تسجيل الخروج">' + U.icon('logout', 16) + '</button>' +
        '</div>';
    },

    /* تصغير القائمة الجانبية لصور بس (زي الأوت لوك) — الحالة محفوظة في المتصفح */
    sbCollapsed: function () {
      return !!(document.documentElement && document.documentElement.classList.contains('sb-collapsed'));
    },
    toggleSidebar: function () {
      var on = !App.sbCollapsed();
      document.documentElement.classList.toggle('sb-collapsed', on);
      try { localStorage.setItem('masarif.sidebar.v1', on ? '1' : '0'); } catch (e) {}
      App.buildSidebar();
    },

    buildSidebar: function () {
      if (!App.ready) return;
      var sb = document.getElementById('sidebar');
      if (!sb) return;
      var cash = M.cashAccount();
      var t = M.totals();
      sb.innerHTML =
        '<div class="brand">' +
        '<div class="brand-mark">' +
          '<img class="ico-dark" src="assets/icons/icon-192.png?v=1.17.6" alt="مصاريفي" width="22" height="22">' +
          '<img class="ico-light" src="assets/icons/icon-light-192.png?v=1.17.6" alt="" aria-hidden="true" width="22" height="22">' +
          '</div>' +
        '<div class="brand-txt"><div class="brand-name">مصاريفي</div><div class="brand-sub">مصاريف ودخل بالجنيه</div></div>' +
        themeBtn() +
        '</div>' +
        '<button type="button" class="sb-toggle" data-sb-toggle title="' + (App.sbCollapsed() ? 'كبّر القائمة' : 'صغّر القائمة') + '" aria-label="' + (App.sbCollapsed() ? 'كبّر القائمة' : 'صغّر القائمة') + '">' +
          '<span class="sb-ico sb-ico-in">' + U.icon('chevronLeft', 17) + '</span>' +
          '<span class="sb-ico sb-ico-out">' + U.icon('chevronRight', 17) + '</span>' +
          '<span class="sb-lbl">' + (App.sbCollapsed() ? 'كبّر القائمة' : 'صغّر القائمة') + '</span></button>' +
        '<div class="nav">' + App.nav().map(function (n) {
          return '<button class="nav-item ' + (App.current === n.id ? 'active' : '') + '" data-nav="' + n.id + '" title="' + n.label + '">' + U.icon(n.icon, 19) + '<span>' + n.label + '</span></button>';
        }).join('') + '</div>' +
        App.userChip() +
        '<div class="sync-badge"><span class="dot ' + (M.adapter && M.adapter.kind === 'supabase' ? 'ok' : 'warn') + '"></span>' +
        '<span id="sync-text">' + (M.adapter && M.adapter.kind === 'supabase' ? 'متزامن بين أجهزتك' : 'محفوظ على الجهاز') + '</span></div>' +
        '<div class="sb-version">' + U.esc(App.version()) + '</div>';

      if (!sb._bound) {
        sb._bound = true;
        U.on(sb, 'click', '[data-nav]', function (e, el) {
          var id = el.getAttribute('data-nav');
          if (id === 'add') { M.state.editingId = null; M.state.draft = null; }
          App.go(id);
        });
        U.on(sb, 'click', '[data-sb-toggle]', function () { App.toggleSidebar(); });
      }
    },

    /* منتقي التاريخ: يوم + شهر + سنة — بيظهر من شيب الشهر في كل الصفحات */
    monthPicker: function () {
      var old = document.getElementById('mpick');
      if (old) { old.remove(); return; }
      var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      var cur = String(M.state.month || U.thisMonth()).slice(0, 7);
      var y = +cur.slice(0, 4), m = +cur.slice(5, 7);
      var today = U.todayISO();
      var dd0 = (M.state.day && String(M.state.day).slice(0, 7) === cur) ? +String(M.state.day).slice(8, 10) : (today.slice(0, 7) === cur ? +today.slice(8, 10) : 1);
      var i, out;
      var years = '';
      var y0 = Math.min(y - 8, +today.slice(0, 4) - 6), y1 = Math.max(y + 3, +today.slice(0, 4) + 1);
      for (i = y0; i <= y1; i++) years += '<option value="' + i + '"' + (i === y ? ' selected' : '') + '>' + i + '</option>';
      var months = MONTHS.map(function (n, k) {
        return '<option value="' + (k + 1) + '"' + (k + 1 === m ? ' selected' : '') + '>' + n + '</option>';
      }).join('');
      out = '';
      for (i = 1; i <= 31; i++) out += '<option value="' + i + '"' + (i === dd0 ? ' selected' : '') + '>' + i + '</option>';
      var el = document.createElement('div');
      el.id = 'mpick';
      el.className = 'mpick';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'اختار التاريخ');
      el.innerHTML = '<div class="mpick-h">اختار يوم وشهر وسنة</div>' +
        '<div class="mpick-row">' +
        '<label><span>يوم</span><select class="select" id="mp-day">' + out + '</select></label>' +
        '<label><span>شهر</span><select class="select" id="mp-month">' + months + '</select></label>' +
        '<label><span>سنة</span><select class="select" id="mp-year">' + years + '</select></label>' +
        '</div>' +
        '<div class="mpick-a"><button class="btn btn-primary btn-sm" data-mgo>روح للتاريخ</button>' +
        '<button class="btn btn-sm" data-mtoday>النهاردة</button>' +
        '<button class="btn btn-sm" data-mmonth>الشهر كله</button></div>';
      document.body.appendChild(el);
      var anchor = document.querySelector('[data-mpick]');
      if (anchor) {
        var r = anchor.getBoundingClientRect();
        var w = el.offsetWidth || 280;
        var left = Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - w - 10);
        el.style.top = (r.bottom + window.scrollY + 8) + 'px';
        el.style.left = Math.max(8, left) + 'px';
        anchor.setAttribute('aria-expanded', 'true');
      }
      function syncDays() {
        var yy = +document.getElementById('mp-year').value;
        var mm = +document.getElementById('mp-month').value;
        var last = new Date(yy, mm, 0).getDate();
        var sel = document.getElementById('mp-day');
        var keep = Math.min(+sel.value || 1, last);
        var html = '';
        for (var k = 1; k <= last; k++) html += '<option value="' + k + '"' + (k === keep ? ' selected' : '') + '>' + k + '</option>';
        sel.innerHTML = html;
      }
      U.on(el, 'change', '#mp-month', syncDays);
      U.on(el, 'change', '#mp-year', syncDays);
      U.on(el, 'click', '[data-mgo]', function () { App.applyMonthPick(); });
      U.on(el, 'click', '[data-mtoday]', function () { App.applyMonthPick(U.todayISO()); });
      U.on(el, 'click', '[data-mmonth]', function () { App.applyMonthPick(null, true); });
      syncDays();
      setTimeout(function () {
        function close(ev) {
          var p = document.getElementById('mpick');
          if (!p) { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); return; }
          if (ev && ev.target && (p.contains(ev.target) || (ev.target.closest && ev.target.closest('[data-mpick]')))) return;
          p.remove();
          document.removeEventListener('click', close);
          document.removeEventListener('keydown', esc);
          var a = document.querySelector('[data-mpick]'); if (a) a.setAttribute('aria-expanded', 'false');
        }
        function esc(ev) { if (ev.key === 'Escape') close(); }
        document.addEventListener('click', close);
        document.addEventListener('keydown', esc);
      }, 0);
    },

    /* الصفحة اللي ليها فلتر شهر جوه الصفحة (المديونية) بتاخد نفس إشارة تغيير الشهر */
    monthChanged: function () {
      var v = Views[App.current];
      if (v && typeof v.onMonthChange === 'function') v.onMonthChange();
    },

    /* اليوم المختار بيفلتر الداشبورد والحركات — الشهر لوحده باقي زي ما هو */
    dayActive: function () {
      return !!(M.state.day && (App.current === 'dashboard' || (App.current === 'logs' && App.logsTab() === 'txn')));
    },
    periodLabel: function () {
      if (!App.dayActive()) return U.monthLabel(M.state.month);
      var d = String(M.state.day);
      return (+d.slice(8, 10)) + ' ' + U.monthLabel(d.slice(0, 7));
    },
    clearDay: function () {
      M.state.day = null;
      App.render();
    },

    applyMonthPick: function (iso, monthOnly) {
      var d = iso;
      if (!d) {
        var yv = document.getElementById('mp-year').value;
        var mv = document.getElementById('mp-month').value;
        var dv = document.getElementById('mp-day').value;
        d = yv + '-' + (mv.length < 2 ? '0' + mv : mv) + '-' + (dv.length < 2 ? '0' + dv : dv);
      }
      var el = document.getElementById('mpick'); if (el) el.remove();
      var a = document.querySelector('[data-mpick]'); if (a) a.setAttribute('aria-expanded', 'false');
      M.state.month = d.slice(0, 7);
      M.state.day = monthOnly ? null : d;
      App.monthChanged();
      App.render();
      if (!monthOnly && App.current === 'logs' && App.logsTab() === 'txn') {
        var row = document.querySelector('[data-date="' + d + '"]');
        if (row) {
          try { row.scrollIntoView({ block: 'center' }); } catch (e) {}
          row.classList.add('focus-flash');
          setTimeout(function () { row.classList.remove('focus-flash'); }, 2200);
        }
      }
    },

    buildTopbar: function () {
      var tb = document.getElementById('topbar');
      if (!tb) return;
      var v = Views[App.current];
      var showMonth = MONTH_VIEWS[App.current];
      /* سجل البرنامج مش مربوط بشهر — الشهر بيظهر في تاب الحركات بس */
      if (App.current === 'logs' && App.logsTab() !== 'txn') showMonth = false;
      tb.innerHTML =
        '<div><div class="page-title">' + U.esc(v.title) + '</div>' +
        '<div class="page-sub">' + U.esc(typeof v.sub === 'function' ? v.sub() : (v.sub || '')) + '</div></div>' +
        '<div class="topbar-actions">' +
        (showMonth ? '<div class="monthnav">' +
          '<button class="mn-btn" data-m="-1" aria-label="الشهر السابق">' + U.icon('chevronRight', 16) + '</button>' +
          '<button class="mn-val mn-open" data-mpick aria-haspopup="dialog" aria-expanded="false" title="اختار يوم وشهر وسنة">' + App.periodLabel() + U.icon('calendar', 15) + '</button>' +
          (App.dayActive() ? '<button class="mn-btn mn-x" data-mclear aria-label="اعرض الشهر كله" title="اعرض الشهر كله">' + U.icon('x', 14) + '</button>' : '') +
          '<button class="mn-btn" data-m="1" aria-label="الشهر التالي">' + U.icon('chevronLeft', 16) + '</button>' +
          '</div>' : '') +
        (App.quickAddScope === 'logs' && App.current === 'logs' && App.logsTab() === 'txn' && App.can('add_txn')
          ? '<button class="btn btn-primary btn-sm" data-quick-add aria-label="حركة جديدة" title="حركة جديدة">' + U.icon('plus', 15) + '<span class="qa-lbl">حركة جديدة</span></button>' : '') +
        themeBtn('theme-btn-top') +
        '</div>';

      if (!tb._bound) {
        tb._bound = true;
        U.on(tb, 'click', '[data-m]', function (e, el) {
          M.state.month = U.shiftMonth(M.state.month, U.num(el.getAttribute('data-m')));
          M.state.day = null;
          App.monthChanged();
          App.render();
        });
        U.on(tb, 'click', '[data-mclear]', function () { App.clearDay(); });
        U.on(tb, 'click', '[data-mpick]', function () { App.monthPicker(); });

      }
    },

    /* الزرار الدائري العايم اتشال: «حركة جديدة» بقت بند في القائمة بس */
    buildFab: function () {
      var old = document.getElementById('fab');
      if (old) old.remove();
    },

    buildTabbar: function () {
      var tab = document.getElementById('tabbar');
      if (!tab) return;
      var items = [
        { id: 'dashboard', label: 'الرئيسية', icon: 'home' },
        { id: 'logs', label: 'السجلات', icon: 'list' },
        { id: 'cards', label: 'كريدت كارد', icon: 'card' },
        { id: '__more', label: 'المزيد', icon: 'more' }
      ];

      if (!App.can('cards')) items = items.filter(function (n) { return n.id !== 'cards'; });
      if (!App.allowed('logs')) items = items.filter(function (n) { return n.id !== 'logs'; });
      tab.innerHTML = items.map(function (n) {
        return '<button class="tab ' + (App.current === n.id ? 'active' : '') + '" data-tab="' + n.id + '">' + U.icon(n.icon, 21) + '<span>' + n.label + '</span></button>';
      }).join('');
      App.buildFab();

      if (!tab._bound) {
        tab._bound = true;
        U.on(tab, 'click', '[data-tab]', function (e, el) {
          var id = el.getAttribute('data-tab');
          if (id === '__more') return App.moreSheet();
          if (id === 'add') { M.state.editingId = null; M.state.draft = null; }
          App.go(id);
        });
      }
    },

    moreSheet: function () {
      var rest = App.nav().filter(function (n) { return ['dashboard', 'logs', 'cards'].indexOf(n.id) === -1; });
      U.modal({
        title: 'المزيد',
        body: '<div class="list" style="margin:0 -20px">' + rest.map(function (n) {
          return '<button class="list-row" data-more="' + n.id + '" style="width:100%;border:0;background:none;text-align:right;cursor:pointer">' +
            '<span class="list-ico" style="background:var(--brand-soft);color:var(--brand)">' + U.icon(n.icon, 17) + '</span>' +
            '<span class="list-main"><span class="list-t">' + n.label + '</span></span>' +
            '<span class="muted">' + U.icon('chevronLeft', 16) + '</span></button>';
        }).join('') + '</div>' +
          '<div class="more-version">' + U.esc(App.version()) + '</div>',
        onMount: function (m, close) {
          m.querySelectorAll('[data-more]').forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-more');
              if (id === 'add') { M.state.editingId = null; M.state.draft = null; }
              close(); App.go(id);
            };
          });
        }
      });
    },

    editTxn: function (id) {
      if (!App.can('edit_txn')) { U.toast('مش مسموح لك تعدّل حركة.', 'err'); return; }
      var t = M.txn(id);
      if (!t) return;
      M.state.editingId = id;
      App._pendingEdit = id;
      M.state.draft = {
        type: t.type, date: t.date,
        qty: t.qty || 1, price: t.unitPrice != null ? t.unitPrice : '', amount: t.amount,
        note: t.note || '',
        catId: t.categoryId || '', newCat: '', historical: !!t.historical,
        pay: t.payKind === 'card' ? 'card:' + t.cardId : (t.accountId ? 'acc:' + t.accountId : ''),
        third: !!(t.thirdParty && U.num(t.thirdParty.owed) > 0),
        thirdName: t.thirdParty ? t.thirdParty.name : '',
        thirdOwed: t.thirdParty ? t.thirdParty.owed : '',
        from: t.payKind === 'card' ? '' : (t.accountId || ''),
        to: t.toAccountId || t.toCardId || '',
        collectRef: t.refTxnId || '',
        stmtNext: !!t.stmtNext,
        fee: t.fee || '',
        partyItem: t.partyItem || '', newLoanItem: ''
      };
      App.go('add');
    },

    deleteTxn: function (id) {
      if (!App.can('delete_txn')) { U.toast('مش مسموح لك تحذف حركة.', 'err'); return; }
      var t = M.txn(id);
      if (!t) return;
      U.confirm({
        title: 'حذف الحركة', danger: true, okText: 'احذف',
        message: 'هتحذف «' + (t.note || VH.catOf(t)) + '» بمبلغ ' + U.money(t.amount) + '. الأرصدة هتتحدث لوحدها.'
      }).then(function (ok) {
        if (!ok) return;
        M.removeTxn(id);
        U.toast('تم حذف الحركة', 'ok');
        App.render();
      });
    },

    markSaved: function () {
      var el = document.getElementById('sync-text');
      if (!el) return;
      var isSync = M.adapter && M.adapter.kind === 'supabase';
      var d = new Date();
      el.textContent = (isSync ? 'متزامن · ' : 'محفوظ · ') + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      el.style.color = '';
      var badge = el.closest('.sync-badge');
      if (badge) { badge.classList.remove('bad'); badge.onclick = null; badge.removeAttribute('title'); badge.removeAttribute('role'); }
    },

    /* الحفظ على السيرفر فشل: بنقولها صريحة في الشريط، والتغيير محفوظ على الجهاز */
    markUnsynced: function () {
      var el = document.getElementById('sync-text');
      if (!el) return;
      el.textContent = 'مش متزامن — دوس تحاول تاني';
      el.style.color = 'var(--danger)';
      var badge = el.closest('.sync-badge');
      if (badge) {
        badge.classList.add('bad');
        badge.setAttribute('role', 'button');
        badge.setAttribute('title', 'التغييرات محفوظة على جهازك — دوس تبعتهم للسيرفر');
        badge.onclick = function () { M.retrySave(); };
      }
    }
  };

  window.App = App;

  document.addEventListener('DOMContentLoaded', function () {
    App.boot();
  });
})();

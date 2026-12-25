/* تشغيل التطبيق: التنقل، الشريط العلوي، التوجيه، والدخول */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views;

  /* زرار المظهر — بيرجع فاضي لو موديول الثيم مش محمّل */
  function themeBtn(cls) { return (window.Theme && window.Theme.buttonHtml) ? window.Theme.buttonHtml(cls) : ''; }

  var NAV = [
    { id: 'dashboard', label: 'الرئيسية', icon: 'home' },
    { id: 'transactions', label: 'الحركات', icon: 'list' },
    { id: 'accounts', label: 'الأرصدة', icon: 'wallet' },
    { id: 'cards', label: 'كريدت كارد', icon: 'card' },
    { id: 'cats', label: 'تصنيفات الحركات', icon: 'grid' },
    { id: 'budget', label: 'الميزانية', icon: 'target' },
    { id: 'reports', label: 'التقارير', icon: 'chart' },
    { id: 'log', label: 'السجل', icon: 'clock' },
    { id: 'settings', label: 'الإعدادات', icon: 'settings' }
  ];
  var MONTH_VIEWS = { dashboard: 1, transactions: 1, budget: 1, reports: 1 };

  var App = {
    current: 'dashboard',
    saving: false,
    bound: false,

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
        case 'accounts': return p.accounts;
        case 'cards': return p.cards;
        case 'budget': return p.budgets;
        case 'reports': return p.reports;
        case 'log': return p.log;
        case 'cats': return true;   /* الأصناف والأطراف: العرض للكل والتعديل حسب الصلاحية */
        default: return true;
      }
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
      if (!Views[view] || !App.allowed(view)) view = 'dashboard';
      location.hash = '#/' + view;
    },

    /* ---------------- التشغيل ---------------- */
    boot: function () {
      /* رابط استعادة كلمة السر أول حاجة: بنفتح بيه جلسة ونطلب باسورد جديد
         (قبل App.bind عشان مفيش رسم ولا تنقّل على شاشات الاستعادة) */
      var rec = (window.Auth && Auth.recoveryFromUrl) ? Auth.recoveryFromUrl() : null;
      if (rec && rec.ok && window.AuthUI && AuthUI.reset) { AuthUI.reset(); return; }
      if (rec && rec.stale && window.AuthUI && AuthUI.resetStale) { AuthUI.resetStale(rec); return; }
      App.bind();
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
        var fresh = !(r.db && r.db.transactions);
        var db = fresh ? M.empty() : r.db;
        M.init(r.ad, db);
        if (fresh && r.ad.kind === 'local') M.saveNow();
        App.ready = true;
        if (window.Idle && Idle.start) Idle.start();
        AuthUI.hide();
        App.buildChrome();
        App.route();
        App.footnote();
        var boot = document.getElementById('boot');
        if (boot) { boot.classList.add('hide'); setTimeout(function () { if (boot.parentNode) boot.remove(); }, 320); }
        if (fresh && r.ad.kind === 'supabase') App.offerLocalImport();
        App.watchResets();
      }).catch(function (e) {
        console.error(e);
        AuthUI.error('مش قادر أحمّل بياناتك', e.message || String(e), function () { location.reload(); });
      });
    },

    footnote: function () {
      var f = document.getElementById('footnote');
      if (!f) return;
      if (!App.isRemote()) { f.textContent = 'بياناتك محفوظة على جهازك — اعمل نسخة احتياطية من الإعدادات.'; return; }
      f.textContent = App.canEdit()
        ? 'بياناتك على Supabase ومربوطة بحسابك — بتتزامن على كل أجهزتك.'
        : 'حسابك للاطلاع فقط — بتشوف بيانات صاحب الحساب من غير تعديل.';
    },

    /* أول دخول على حساب فاضي: لو فيه بيانات قديمة على الجهاز، اعرض نقلها */
    offerLocalImport: function () {
      if (!App.canEdit() || !Store.localSnapshot) return;
      var local = Store.localSnapshot();
      if (!local || !local.transactions || !local.transactions.length) return;
      U.confirm({
        title: 'بياناتك القديمة على الجهاز',
        okText: 'انقلها لحسابي',
        cancelText: 'ابدأ فاضي',
        message: 'لقيت ' + local.transactions.length + ' حركة محفوظة على الجهاز من قبل ما تسجّل دخول. تحب تنقلها لحسابك دلوقتي؟ (النسخة على الجهاز هتفضل زي ما هي).'
      }).then(function (ok) {
        if (!ok) return;
        M.importDb(local);
        U.toast('تم نقل البيانات لحسابك', 'ok');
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

    /* ---------------- طلبات استعادة كلمة السر (للمالك) ----------------
       الموظف بيعمل طلب من شاشة الدخول → المالك بيشوفه في الجرس → يوافق
       → السيرفر بيطلع كود 6 أرقام → المالك يبعته للموظف.
       المنع الحقيقي على القاعدة (RLS + دوال السيرفر)، مش على إخفاء الجرس.
    */
    resetOwner: function () {
      return App.isRemote() && !!(window.Auth && Auth.isOwner && Auth.isOwner());
    },

    watchResets: function () {
      if (!App.resetOwner() || App._bellTimer) return;
      App.refreshResets();
      App._bellTimer = setInterval(function () {
        if (document.hidden) return;
        App.refreshResets();
      }, 60000);
    },

    refreshResets: function () {
      if (!App.resetOwner() || !(window.Auth && Auth.Reset)) return Promise.resolve(null);
      return Auth.Reset.pending().then(function (r) {
        App._resets = r || { count: 0, items: [] };
        App._resetReady = true;
        App.paintBell();
        return App._resets;
      }).catch(function () {
        /* الدالة لسه مش متظبطة على السيرفر: الجرس بيفضل من غير رقم، ومفيش كسر للتطبيق */
        App._resetReady = false;
        App._resets = { count: 0, items: [] };
        App.paintBell();
        return null;
      });
    },

    paintBell: function () {
      var dot = document.getElementById('bell-dot');
      if (!dot) return;
      var n = (App._resets && App._resets.count) || 0;
      dot.textContent = n > 9 ? '9+' : String(n);
      dot.hidden = n < 1;
    },

    waitLabel: function (mins) {
      var m = Number(mins);
      if (!isFinite(m) || m < 1) return 'مستني من دلوقتي';
      /* جمع عربي بسيط: 1 مفرد، 2 مثنى، 3-10 جمع، 11+ مفرد */
      function plural(n, one, two, few, many) {
        if (n === 1) return one;
        if (n === 2) return two;
        if (n >= 3 && n <= 10) return n + ' ' + few;
        return n + ' ' + many;
      }
      if (m < 60) return 'مستني من ' + plural(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
      var h = Math.floor(m / 60);
      if (h < 24) return 'مستني من ' + plural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
      var d = Math.floor(h / 24);
      return 'مستني من ' + plural(d, 'يوم', 'يومين', 'أيام', 'يوم');
    },

    resetSheet: function () {
      if (!App.resetOwner()) return;
      Auth.Reset.pending().then(function (r) {
        App._resets = r || { count: 0, items: [] };
        App._resetReady = true;
        App.paintBell();
        App.renderResets(App._resets);
      }).catch(function (e) {
        U.modal({
          title: 'طلبات استعادة كلمة السر',
          body: '<div class="help">' + U.esc((e && e.message) || 'مش قادر أجيب الطلبات دلوقتي.') + '</div>' +
            '<div class="help" style="margin-top:8px">لو ده أول مرة، شغّل ملف <b>supabase/schema-password-reset.sql</b> من SQL Editor.</div>'
        });
      });
    },

    renderResets: function (data) {
      var items = (data && data.items) || [];
      var open = items.filter(function (x) { return x.status === 'pending' || x.status === 'approved'; });
      var done = items.filter(function (x) { return x.status === 'used'; });

      var row = function (x) {
        var pending = x.status === 'pending';
        return '<div class="rst-row">' +
          '<div class="rst-main">' +
          '<div class="rst-mail" dir="ltr">' + U.esc(x.email) + '</div>' +
          '<div class="rst-sub">' + (pending ? App.waitLabel(x.waiting_minutes) : 'موافق عليه — الكود معاك') +
          (x.attempts ? ' · ' + x.attempts + ' محاولة غلط' : '') + '</div>' +
          '</div>' +
          '<div class="rst-actions">' +
          '<button class="btn btn-sm btn-primary" data-approve="' + U.esc(x.id) + '">' + (pending ? 'موافق' : 'كود جديد') + '</button>' +
          '<button class="btn btn-sm btn-ghost" data-cancel="' + U.esc(x.id) + '">إلغاء</button>' +
          '</div></div>';
      };

      var body = '';
      if (!open.length) {
        body += '<div class="rst-empty">مفيش طلبات مستنية دلوقتي.</div>';
      } else {
        body += '<div class="rst-list">' + open.map(row).join('') + '</div>';
      }
      if (done.length) {
        body += '<div class="rst-done-head">اتغيّرت الأيام اللي فاتت</div>' +
          done.map(function (x) {
            return '<div class="rst-row done"><div class="rst-main"><div class="rst-mail" dir="ltr">' + U.esc(x.email) + '</div>' +
              '<div class="rst-sub">اتغيّر الباسورد</div></div><span class="badge inc">تم</span></div>';
          }).join('');
      }
      body += '<div class="help" style="margin-top:14px">الموظف بيدخل الكود مع الباسورد الجديد. الكود 6 أرقام، صالح 60 دقيقة، وبيشتغل مرة واحدة — ولو ضاع اعمل «كود جديد».</div>';

      var close = U.modal({
        title: 'طلبات استعادة كلمة السر',
        body: body,
        onMount: function (m) {
          m.addEventListener('click', function (e) {
            var ap = e.target.closest ? e.target.closest('[data-approve]') : null;
            if (ap) {
              e.preventDefault();
              ap.disabled = true;
              Auth.Reset.approve(ap.getAttribute('data-approve')).then(function (res) {
                close();
                App.showCode(res);
                App.refreshResets();
              }).catch(function (er) {
                ap.disabled = false;
                U.toast((er && er.message) || 'مش قادر أوافق', 'err');
              });
              return;
            }
            var cn = e.target.closest ? e.target.closest('[data-cancel]') : null;
            if (cn) {
              e.preventDefault();
              cn.disabled = true;
              Auth.Reset.cancel(cn.getAttribute('data-cancel')).then(function () {
                close();
                U.toast('الطلب اتلغى', 'ok');
                App.refreshResets();
              }).catch(function (er) {
                cn.disabled = false;
                U.toast((er && er.message) || 'مش قادر ألغي', 'err');
              });
            }
          });
        }
      });
    },

    showCode: function (res) {
      var code = String((res && res.code) || '');
      U.modal({
        title: 'الكود جاهز',
        body: '<div class="rst-code" dir="ltr">' + U.esc(code) + '</div>' +
          '<div class="help" style="text-align:center;margin-top:4px">ابعته لـ <b dir="ltr">' + U.esc((res && res.email) || '') + '</b> — صالح 60 دقيقة وبيشتغل مرة واحدة.</div>' +
          '<div class="help" style="text-align:center;margin-top:10px;color:var(--warn-ink)">الكود بيظهر هنا مرة واحدة بس. لو قفلت النافذة، اعمل «كود جديد» من نفس الطلب.</div>',
        footer: '<button class="btn btn-ghost" data-close>قفل</button><button class="btn btn-primary" data-copy>انسخ الكود</button>',
        onMount: function (m, close) {
          var cp = m.querySelector('[data-copy]');
          if (cp) cp.onclick = function () {
            App.copyText(code);
            U.toast('اتنسخ — ابعته للموظف', 'ok');
          };
        }
      });
    },

    copyText: function (t) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return true; }
      } catch (e) {}
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) {}
      return false;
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
      var view = Views[h] ? h : 'dashboard';
      if (!App.allowed(view)) view = 'dashboard';
      /* كل صفحة بتفتح على حالتها الأساسية: نخرج من أي قسم/تاب/تعديل جوه الصفحة اللي كنا فيها */
      if (App.current && App.current !== view) App.resetViewState();
      App.current = view;
      App.render();
    },

    /* تصفير حالة الواجهة المؤقتة (قسم الإعدادات، تاب الأصناف، فلاتر، مسودة، تعديل) */
    resetViewState: function () {
      var st = (window.M && M.state) || {};
      st.settingsSec = '';
      st.editingId = null;
      if (st.txFilter) st.txFilter = { type: 'all', src: 'all', srcType: 'all', q: '' };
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

    buildSidebar: function () {
      if (!App.ready) return;
      var sb = document.getElementById('sidebar');
      if (!sb) return;
      var cash = M.cashAccount();
      var t = M.totals();
      sb.innerHTML =
        '<div class="brand">' +
        '<div class="brand-mark"><img src="assets/icons/icon-192.png?v=1.18.0" alt="مصاريفي" width="22" height="22"></div>' +
        '<div class="brand-txt"><div class="brand-name">مصاريفي</div><div class="brand-sub">مصاريف ودخل بالجنيه</div></div>' +
        themeBtn() +
        '</div>' +
        '<div class="nav">' + App.nav().map(function (n) {
          return '<button class="nav-item ' + (App.current === n.id ? 'active' : '') + '" data-nav="' + n.id + '">' + U.icon(n.icon, 19) + '<span>' + n.label + '</span></button>';
        }).join('') + '</div>' +
        App.userChip() +
        '<div class="sync-badge"><span class="dot ' + (M.adapter && M.adapter.kind === 'supabase' ? 'ok' : 'warn') + '"></span>' +
        '<span id="sync-text">' + (M.adapter && M.adapter.kind === 'supabase' ? 'متزامن بين أجهزتك' : 'محفوظ على الجهاز') + '</span></div>' +
        '<div class="sb-version">' + U.esc(App.version()) + '</div>';

      if (!sb._bound) {
        sb._bound = true;
        U.on(sb, 'click', '[data-nav]', function (e, el) { App.go(el.getAttribute('data-nav')); });
      }
    },

    buildTopbar: function () {
      var tb = document.getElementById('topbar');
      if (!tb) return;
      var v = Views[App.current];
      var showMonth = MONTH_VIEWS[App.current];
      tb.innerHTML =
        '<div><div class="page-title">' + U.esc(v.title) + '</div>' +
        '<div class="page-sub">' + U.esc(typeof v.sub === 'function' ? v.sub() : (v.sub || '')) + '</div></div>' +
        '<div class="topbar-actions">' +
        (showMonth ? '<div class="monthnav">' +
          '<button class="mn-btn" data-m="-1" aria-label="الشهر السابق">' + U.icon('chevronRight', 16) + '</button>' +
          '<span class="mn-val">' + U.monthLabel(M.state.month) + '</span>' +
          '<button class="mn-btn" data-m="1" aria-label="الشهر التالي">' + U.icon('chevronLeft', 16) + '</button>' +
          '</div>' : '') +
        (App.current !== 'add' && App.can('add_txn') ? '<button class="btn btn-primary" data-quick-add>' + U.icon('plus', 17) + ' حركة جديدة</button>' : '') +
        (App.resetOwner() ? '<button class="icon-btn bell-btn" data-resets title="طلبات استعادة كلمة السر" aria-label="طلبات استعادة كلمة السر">' +
          U.icon('bell', 18) + '<span class="bell-dot" id="bell-dot" hidden>0</span></button>' : '') +
        themeBtn('theme-btn-top') +
        '</div>';

      if (App.resetOwner()) App.paintBell();

      if (!tb._bound) {
        tb._bound = true;
        U.on(tb, 'click', '[data-m]', function (e, el) {
          M.state.month = U.shiftMonth(M.state.month, U.num(el.getAttribute('data-m')));
          App.render();
        });
        U.on(tb, 'click', '[data-resets]', function (e, el) {
          e.preventDefault();
          App.resetSheet();
        });

      }
    },

    /* الزرار الدائري العايم على الموبايل — فوق شريط التنقل وبعيد عن أي حاجة تتلمس */
    buildFab: function () {
      var old = document.getElementById('fab');
      if (old) old.remove();
      if (!App.can('add_txn') || App.current === 'add' || App.current === 'settings') return;
      var b = document.createElement('button');
      b.id = 'fab';
      b.className = 'fab-add';
      b.setAttribute('aria-label', 'حركة جديدة');
      b.setAttribute('data-quick-add', '');
      b.innerHTML = U.icon('plus', 26);
      document.body.appendChild(b);
    },

    buildTabbar: function () {
      var tab = document.getElementById('tabbar');
      if (!tab) return;
      var items = [
        { id: 'dashboard', label: 'الرئيسية', icon: 'home' },
        { id: 'transactions', label: 'الحركات', icon: 'list' },
        { id: 'cards', label: 'كريدت كارد', icon: 'card' },
        { id: '__more', label: 'المزيد', icon: 'more' }
      ];

      if (!App.can('cards')) items = items.filter(function (n) { return n.id !== 'cards'; });
      if (!App.allowed('transactions')) items = items.filter(function (n) { return n.id !== 'transactions'; });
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
      var rest = App.nav().filter(function (n) { return ['dashboard', 'transactions', 'cards', 'add'].indexOf(n.id) === -1; });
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
            b.onclick = function () { close(); App.go(b.getAttribute('data-more')); };
          });
        }
      });
    },

    editTxn: function (id) {
      if (!App.can('edit_txn')) { U.toast('مش مسموح لك تعدّل حركة.', 'err'); return; }
      var t = M.txn(id);
      if (!t) return;
      M.state.editingId = id;
      M.state.draft = {
        type: t.type, date: t.date,
        qty: t.qty || 1, price: t.unitPrice != null ? t.unitPrice : '', amount: t.amount,
        note: t.note || '',
        catId: t.categoryId || '', newCat: '',
        pay: t.payKind === 'card' ? 'card:' + t.cardId : (t.accountId ? 'acc:' + t.accountId : ''),
        third: !!(t.thirdParty && U.num(t.thirdParty.owed) > 0),
        thirdName: t.thirdParty ? t.thirdParty.name : '',
        thirdOwed: t.thirdParty ? t.thirdParty.owed : '',
        from: t.accountId || '',
        to: t.toAccountId || t.toCardId || '',
        collectRef: t.refTxnId || '',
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
    }
  };

  window.App = App;

  document.addEventListener('DOMContentLoaded', function () {
    App.boot();
  });
})();

/* صفحة السجل: كل حركة اتعملت في التطبيق */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  var KIND_LABEL = { txn: 'حركة', setup: 'إعداد', data: 'بيانات' };
  var KIND_ICON = { txn: 'receipt', setup: 'settings', data: 'save' };

  var state = { kind: 'all', q: '' };

  function dayKey(iso) { return String(iso || '').slice(0, 10); }
  function dayLabel(k) {
    var today = U.todayISO();
    var y = new Date(); y.setDate(y.getDate() - 1);
    var yk = y.toISOString().slice(0, 10);
    if (k === today) return 'النهاردة';
    if (k === yk) return 'امبارح';
    return U.fmtDate(k);
  }
  function timeOf(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours(), m = d.getMinutes();
    var ap = h >= 12 ? 'م' : 'ص';
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
  }

  Views.log = {
    title: 'سجل البرنامج',
    icon: 'clock',
    sub: function () { return 'كل حركة اتعملت في التطبيق — امتى ومن مين'; },

    render: function () {
      var all = (M.db.log || []).slice();
      var list = all.filter(function (e) {
        if (state.kind !== 'all' && e.kind !== state.kind) return false;
        if (state.q) {
          var hay = ((e.summary || '') + ' ' + (e.action || '') + ' ' + (e.by || '')).toLowerCase();
          if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
        }
        return true;
      }).slice(0, 400);

      var groups = {}, order = [];
      list.forEach(function (e) {
        var k = dayKey(e.at);
        if (!groups[k]) { groups[k] = []; order.push(k); }
        groups[k].push(e);
      });

      var chips = [['all', 'الكل'], ['txn', 'حركات'], ['setup', 'إعدادات'], ['data', 'بيانات']];

      var body = order.map(function (k) {
        return '<div class="lbl-sm" style="margin:14px 0 6px">' + U.esc(dayLabel(k)) + '</div>' +
          '<div class="list">' + groups[k].map(function (e) {
            var has = !!(e.details && e.details.length);
            var open = !!(state.open && state.open[e.id]);
            return '<div class="list-row">' +
              '<div class="list-ico" style="background:var(--brand-soft);color:var(--brand)">' + U.icon(KIND_ICON[e.kind] || 'clock', 16) + '</div>' +
              '<div class="list-main"><div class="list-t">' + U.esc(e.action || '') + ' ' + U.esc(e.summary || '') + '</div>' +
              '<div class="list-s">' + U.esc(timeOf(e.at)) + ' · ' + U.esc(e.by || 'أنا') + ' · ' + U.esc(KIND_LABEL[e.kind] || '') + '</div></div>' +
              (has ? '<button type="button" class="chev' + (open ? ' open' : '') + '" data-log-open="' + U.esc(e.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="تفاصيل">' + U.icon('down', 14) + '</button>' : '') +
              '</div>' +
              (has && open ? '<div style="padding:2px 20px 12px 20px">' + e.details.map(function (d) {
                return '<div style="padding:6px 0;border-top:1px solid var(--line)">' +
                  '<div class="row-between" style="gap:10px;font-size:12.5px">' +
                  '<span><b>' + U.esc(d.type || 'حركة') + '</b>' + (d.party ? ' · ' + U.esc(d.party) : '') + (d.item ? ' · ' + U.esc(d.item) : '') + '</span>' +
                  '<b>' + U.money(d.amount) + '</b></div>' +
                  '<div class="small muted">' + U.esc(d.date ? U.fmtDate(d.date) : '') + (d.note ? ' · ' + U.esc(d.note) : '') + '</div>' +
                  '</div>';
              }).join('') + '</div>' : '');
          }).join('') + '</div>';
      }).join('');

      return '<div class="card"><div class="card-pad">' +
        '<div class="filters"><div class="pill-tabs">' + chips.map(function (c) {
          return '<button class="chip ' + (state.kind === c[0] ? 'active' : '') + '" data-lkind="' + c[0] + '">' + c[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="search"><span>' + U.icon('search', 16) + '</span><input class="input" id="l-q" placeholder="دوّر في السجل…" value="' + U.esc(state.q) + '"></div>' +
        '</div>' +
        (list.length ? body : VH.empty({ icon: 'clock', title: 'السجل فاضي', text: 'أي حركة أو تغيير تعمله هيتسجل هنا بوقته.' })) +
        '<div class="help" style="margin-top:14px">السجل بيسجل الحركات والإعدادات وأي تغيير على البيانات. بيفضل محفوظ مع نسختك الاحتياطية.</div>' +
        '</div></div>';
    },

    mount: function (root) {
      U.on(root, 'click', '[data-log-open]', function (e, el) {
        var id = el.getAttribute('data-log-open');
        state.open = state.open || {};
        state.open[id] = !state.open[id];
        App.render();
      });
      U.on(root, 'click', '[data-lkind]', function (e, el) {
        state.kind = el.getAttribute('data-lkind');
        App.render();
      });
      var q = root.querySelector('#l-q');
      if (q) q.addEventListener('input', U.debounce(function () {
        state.q = q.value.trim();
        App.render();
        var nq = document.querySelector('#l-q');
        if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
      }, 260));
    }
  };

  /* ====================== صفحة السجلات: تابين في صفحة واحدة ====================== */
  /* «سجل الحركات» (الحركات نفسها) + «سجل البرنامج» (كل تغيير حصل في التطبيق) */
  var TABS = [
    { id: 'txn', label: 'سجل الحركات', icon: 'list' },
    { id: 'app', label: 'سجل البرنامج', icon: 'clock' }
  ];

  Views.logs = {
    title: 'السجلات',
    icon: 'list',
    sub: function () { return 'كل حركاتك وتغييرات البرنامج في مكان واحد'; },

    render: function () {
      var tab = App.logsTab();
      var seg = '<div class="segmented logs-tabs" role="tablist">' + TABS.map(function (t) {
        var on = t.id === tab;
        return '<button type="button" class="seg ' + (on ? 'active' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-ltab="' + t.id + '">' +
          U.icon(t.icon, 15) + '<span>' + t.label + '</span></button>';
      }).join('') + '</div>';
      var body = tab === 'app' ? Views.log.render() : Views.transactions.render();
      return seg + '<div id="logs-body">' + body + '</div>';
    },

    mount: function (root) {
      var tab = App.logsTab();
      U.on(root, 'click', '[data-ltab]', function (e, el) {
        var t = el.getAttribute('data-ltab');
        if (t === App.logsTab()) return;
        App.setLogsTab(t);
        /* الرابط بيفضل مظبوط مع التاب المفتوح (من غير رسم تاني) عشان الريفريش يفضل على نفس التاب */
        try { history.replaceState(null, '', '#/' + (t === 'app' ? 'log' : 'transactions')); } catch (err) {}
        App.render();
      });
      var body = root.querySelector('#logs-body');
      if (!body) return;
      if (tab === 'app') Views.log.mount(body);
      else Views.transactions.mount(body);
    }
  };
})();

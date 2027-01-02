/* عناصر مشتركة بين الصفحات */
(function () {
  'use strict';
  var U = window.U, M = window.M;

  var TYPE_LABEL = { expense: 'مصروف', income: 'دخل', loan: 'سلف', transfer: 'تحويل', cardpay: 'سداد كارت', collect: 'تحصيل' };
  var TYPE_CLASS = { expense: 'exp', income: 'inc', loan: 'exp', transfer: 'tra', cardpay: 'pay', collect: 'col' };

  var VH = {
    TYPE_LABEL: TYPE_LABEL,
    TYPE_CLASS: TYPE_CLASS,

    typeBadge: function (t, plain) {
      var label = TYPE_LABEL[t.type] || '', cls = TYPE_CLASS[t.type] || '';
      /* plain = النوع الحقيقي بس (مصروف/دخل/سلفة...) من غير ما يتحوّل لـ«مستحق» */
      if (!plain && t.type === 'expense' && M.personalAmount(t) <= 0) { label = 'مستحق'; cls = 'col'; }
      return '<span class="badge ' + cls + (plain ? ' badge-' + t.type : '') + '">' + label + '</span>';
    },

    signedAmount: function (t) {
      var cls = 'num', sign = '', amt = U.num(t.amount), style = '';
      if (t.type === 'expense') {
        var p = M.personalAmount(t);
        if (p > 0) { cls += ' exp'; sign = '−'; amt = p; }
        else { cls += ' t-info'; }
      }
      else if (t.type === 'income' || t.type === 'collect') { cls += ' inc'; sign = '+'; }
      else if (t.type === 'loan') { cls += ' exp'; }   /* السلفة فلوس طلعت من إيدك — أحمر زي المصروف */
      else if (t.type === 'transfer') { sign = ''; }
      else if (t.type === 'cardpay') { sign = ''; }
      return '<span class="' + cls + '"' + style + '>' + U.money(amt, { sign: sign }) + '</span>';
    },

    catOf: function (t) {
      var c = M.category(t.categoryId);
      return c ? M.catLabel(c.id) : (t.type === 'transfer' ? 'تحويل' : t.type === 'cardpay' ? 'سداد كارت' : t.type === 'collect' ? 'تحصيل' : t.type === 'loan' ? 'سلفة' : '—');
    },

    initial: function (name) {
      return U.esc(String(name || '؟').trim().charAt(0));
    },

    /* صلاحية محددة للعضو الحالي */
    can: function (what) {
      return !(window.Auth && Auth.can) || Auth.can(what);
    },
    /* هل مفيش أي صلاحية تعديل خالص؟ */
    ro: function () {
      return !!(window.Auth && Auth.canEdit && !Auth.canEdit());
    },

    txnRow: function (t, opts) {
      opts = opts || {};
      var canEdit = VH.can('edit_txn');
      var canDel = VH.can('delete_txn');
      if (opts.noActions) { canEdit = false; canDel = false; }
      var cat = M.category(t.categoryId);
      var color = cat ? M.catColor(cat) : '#8b9a95';
      var title = t.note || (cat ? cat.name : TYPE_LABEL[t.type]);
      var sub = [];
      if (cat) sub.push(cat.name);
      sub.push(M.txnSourceName(t));
      sub.push(U.fmtDate(t.date));
      /* ميعاد سداد الحركة لو على كارت — من دورة الكشف بتاعة الكارت */
      var cd = M.txnCardDue(t);
      if (cd) sub.push('سداد الكارت ' + U.fmtDate(cd.due));
      if (t.thirdParty && !t.historical && (t.type === 'loan' || U.num(t.thirdParty.owed) > 0)) {
        sub.push('مستحق عند ' + t.thirdParty.name + ' (' + U.money(M.remainingOf(t)) + ')');
      }
      var icoBg = 'background:' + color + '1a;color:' + color;
      var box = opts.selectable
        ? '<label class="sel-box" title="اختار الحركة"><input type="checkbox" data-sel="' + U.esc(t.id) + '"' + (opts.selected ? ' checked' : '') + '><span class="sel-tick"></span></label>'
        : '';
      return '' +
        '<div class="list-row' + (opts.selected ? ' is-sel' : '') + '" data-txn="' + U.esc(t.id) + '" data-date="' + U.esc(String(t.date || '').slice(0, 10)) + '">' +
        box +
        '<div class="list-ico" style="' + icoBg + '">' + VH.initial(cat ? cat.name : title) + '</div>' +
        '<div class="list-main">' +
        '<div class="list-t">' + U.esc(title) + ' ' + VH.typeBadge(t) +
          (t.stmtNext ? ' <span class="badge soft" title="متحوّلة لكشف الشهر الجاي — تاريخها زي ما هو">الكشف الجاي</span>' : '') +
          (t.historical ? ' <span class="badge hist" title="سجل قديم — مش بيأثر على الأرصدة">سجل قديم</span>' : '') + '</div>' +
        '<div class="list-s">' + U.esc(sub.join(' · ')) + '</div>' +
        '</div>' +
        '<div style="text-align:left;display:flex;align-items:center;gap:6px">' +
        '<span class="list-amt">' + VH.signedAmount(t) + '</span>' +
        (canEdit ? '<button class="icon-btn" data-edit title="تعديل">' + U.icon('edit', 16) + '</button>' : '') +
        (canDel ? '<button class="icon-btn" data-del title="حذف">' + U.icon('trash', 16) + '</button>' : '') +
        '</div></div>';
    },

    /* رقم واحد: إجمالي المطلوب دفعه قبل تاريخ معيّن + تفصيل كل كارت بجزءه */
    payHero: function (pay, opts) {
      opts = opts || {};
      if (!pay || !pay.rows || !pay.rows.length) {
        return '<div class="pay-hero is-empty">' +
          '<div class="ph-head"><span class="ph-lbl">' + U.esc(opts.emptyText || 'مفيش مطلوب دفعه دلوقتي') + '</span>' +
          '<b class="ph-val">' + U.money(0) + '</b></div></div>';
      }
      if (opts.compact) {
        return '<div class="pay-hero is-compact">' +
          '<div class="ph-head"><span class="ph-lbl">إجمالي المطلوب دفعه قبل <b>' + U.fmtDate(pay.deadline) + '</b> <span class="small muted">· ' + pay.rows.length + ' من ' + ((window.M && M.db && M.db.cards) ? M.db.cards.length : pay.rows.length) + ' كروت</span></span>' +
          '<b class="ph-val">' + U.money(pay.total) + '</b></div></div>';
      }
      return '<div class="pay-hero">' +
        '<div class="ph-head"><span class="ph-lbl">إجمالي المطلوب دفعه قبل <b>' + U.fmtDate(pay.deadline) + '</b></span>' +
        '<b class="ph-val">' + U.money(pay.total) + '</b></div>' +
        '<div class="ph-rows">' + pay.rows.map(function (r) {
          return '<div class="ph-row"><span class="nm"><span class="dot" style="background:' + M.tintOf(r.card.bank || r.card.name) + '"></span><span>' + U.esc(r.card.name) + '</span></span>' +
            '<span class="amt">' + U.money(r.amount, { bare: true }) + ' <span class="small muted">· ' + U.fmtDate(r.date) + '</span></span></div>';
        }).join('') + '</div>' +
        '<div class="ph-foot small muted">' + U.esc(opts.foot || 'المستحق المتجمّع + أي كشف بيتقفل وميعاد سداده قبل التاريخ ده') + '</div>' +
        '</div>';
    },

    kpi: function (o) {
      return '<div class="kpi ' + (o.cls || '') + '">' +
        '<div class="kpi-top"><span class="kpi-lbl">' + U.esc(o.label) + '</span>' +
        (o.icon ? '<span class="kpi-ico">' + U.icon(o.icon, 15) + '</span>' : '') + '</div>' +
        '<div class="kpi-val">' + (o.raw ? o.value : U.money(o.value)) + '</div>' +
        (o.hint ? '<div class="kpi-hint">' + o.hint + '</div>' : '') +
        '</div>';
    },

    empty: function (o) {
      return '<div class="empty"><div class="e-ico">' + U.icon(o.icon || 'receipt', 24) + '</div>' +
        '<h4>' + U.esc(o.title || 'مفيش حاجة هنا') + '</h4>' +
        '<p>' + U.esc(o.text || '') + '</p>' + (o.action || '') + '</div>';
    },

    cardHead: function (title, hint, action) {
      return '<div class="card-head"><div><h3>' + U.esc(title) + '</h3>' +
        (hint ? '<div class="hint">' + U.esc(hint) + '</div>' : '') + '</div>' +
        (action || '') + '</div>';
    },

    /* قائمة طرق الدفع: خزنة / حسابات / كروت */
    /* هل فيه أي حساب أو كارت نقدر نسجل عليه؟ */
    /* فتح/قفل الصنف الرئيسي في التقارير والميزانية والدونات — بيفضل مفتوح طول ما الصفحة مفتوحة */
    catOpen: function (id) { return !!((window.__openCats || {})[id]); },
    toggleCat: function (id) {
      window.__openCats = window.__openCats || {};
      window.__openCats[id] = !window.__openCats[id];
    },
    chev: function (id, open) {
      return '<button type="button" class="chev' + (open ? ' open' : '') + '" data-toggle-cat="' + id + '" aria-expanded="' + (open ? 'true' : 'false') + '" title="' + (open ? 'اقفل البنود' : 'اعرض البنود') + '">' + U.icon('down', 14) + '</button>';
    },

    hasAccounts: function () { return !!((M.db.accounts && M.db.accounts.length)); },
    hasCards: function () { return !!((M.db.cards && M.db.cards.length)); },
    hasPayTargets: function () { return VH.hasAccounts() || VH.hasCards(); },

    /* بلوك بديل لأي قائمة فاضية: بيقول المشكلة وبيحلها بزرار واحد */
    noTargetsBox: function (opts) {
      opts = opts || {};
      return '<div class="nudge">' +
        '<span class="nudge-ico">' + U.icon(opts.icon || 'wallet', 18) + '</span>' +
        '<div class="nudge-main">' +
        '<div class="nudge-t">' + U.esc(opts.title || 'مفيش حسابات لسه — ضيف حساب الأول') + '</div>' +
        '<div class="nudge-s">' + U.esc(opts.sub || 'زرار واحد يضيف «خزنة الكاش» وتقدر تسجل على طول.') + '</div>' +
        '</div>' +
        '<div class="nudge-actions">' +
        '<button type="button" class="btn btn-sm btn-primary" data-add-cash>' + U.icon('plus', 15) + ' ضيف خزنة الكاش</button>' +
        '</div></div>';
    },

    /* تحصيل من طرف: على بند معيّن أو على الطرف كله (الأقدم أولاً) */
    collectParty: function (partyName) {
      var rec = (M.receivables() || []).filter(function (r) { return r.name === partyName; })[0];
      if (!rec || rec.remaining <= 0) { U.toast('مفيش مستحق على ' + partyName, 'err'); return; }
      if (!VH.hasAccounts()) { U.toast('مفيش حسابات لسه — ضيف خزنة الكاش الأول.', 'err'); return; }
      var items = (rec.byItem || []).filter(function (x) { return x.remaining > 0; });
      var cash = M.cashAccount();
      U.modal({
        title: 'تحصيل من ' + partyName,
        body: '<form id="pc-form" class="form-grid">' +
          '<div class="field span2"><div class="row-between" style="background:var(--surface-2);padding:10px 14px;border-radius:12px"><span class="small muted">الباقي عليه</span><b class="t-info">' + U.money(rec.remaining) + '</b></div></div>' +
          (items.length > 1 ? '<div class="field span2"><label for="pc-item">تحصيل على إيه</label><select id="pc-item" class="select">' +
            '<option value="">الطرف كله — الأقدم الأول</option>' +
            items.map(function (it) { return '<option value="' + U.esc(it.key || it.name) + '">' + U.esc(it.name || 'بدون بند') + ' — باقي ' + U.money(it.remaining) + '</option>'; }).join('') +
            '</select></div>' : '') +
          '<div class="field"><label for="pc-amount">المبلغ المحصّل</label><input id="pc-amount" class="input" type="number" step="any" min="0" value="' + rec.remaining + '"></div>' +
          '<div class="field"><label for="pc-date">التاريخ</label><input id="pc-date" class="input" type="date" value="' + U.todayISO() + '"></div>' +
          '<div class="field span2"><label for="pc-acc">الفلوس راحت فين</label><select id="pc-acc" class="select">' + VH.accountOptions(cash ? cash.id : '') + '</select></div>' +
          '</form>',
        footer: '<button class="btn btn-ghost" data-close>إلغاء</button><button class="btn btn-primary" type="submit" form="pc-form">تحصيل</button>',
        onMount: function (m, close) {
          var itemSel = m.querySelector('#pc-item');
          var amt = m.querySelector('#pc-amount');
          if (itemSel) itemSel.onchange = function () {
            var row = (rec.byItem || []).filter(function (x) { return (x.key || x.name) === itemSel.value; })[0];
            amt.value = row ? row.remaining : rec.remaining;
          };
          m.querySelector('#pc-form').onsubmit = function (e) {
            e.preventDefault();
            var v = U.num(amt.value);
            if (v <= 0) { U.toast('اكتب المبلغ', 'err'); return; }
            var selItem = itemSel ? itemSel.value : '';
            var base = selItem ? (((rec.byItem || []).filter(function (x) { return (x.key || x.name) === selItem; })[0] || rec).remaining) : rec.remaining;
            var extra = Math.round((v - base) * 100) / 100;
            function go(overOpts) {
              var r = M.collectFrom(partyName, v, m.querySelector('#pc-acc').value, m.querySelector('#pc-date').value, selItem, overOpts);
              close();
              U.toast(VH.collectMsg(r), r && r.collected ? 'ok' : 'err');
              App.render();
            }
            if (extra > 0) {
              /* مفيش خصم تلقائي من أي بند — المستخدم بيختار الزيادة تتعامل إزاي */
              VH.overChoice({ party: partyName, extra: extra, selectedKey: selItem, items: rec.byItem || [] }).then(function (choice) {
                if (!choice) { try { amt.focus(); amt.select(); } catch (e2) {} return; }
                go(choice);
              });
              return;
            }
            go();
          };
        }
      });
    },

    /* الزيادة في التحصيل: المستخدم بيختار بنفسه تتعامل إزاي — مفيش خصم تلقائي من أي بند.
       o = { party, extra, selectedKey, items:[{key,name,remaining}] }
       بترجع Promise بـ null (إلغاء، مفيش حاجة بتتسجل) أو {mode:'item',overTo} / {mode:'cash'} / {mode:'credit'} */
    overChoice: function (o) {
      return new Promise(function (resolve) {
        var others = (o.items || []).filter(function (it) {
          return U.num(it.remaining) > 0 && (it.key || it.name) !== o.selectedKey;
        });
        var settled = false;
        function done(v) { if (settled) return; settled = true; resolve(v); }

        var rows = '';
        if (others.length) {
          rows += '<label class="ovc-row" for="ovc-item-r">' +
            '<input type="radio" id="ovc-item-r" name="ovc" value="item">' +
            '<span class="ovc-txt"><b>أخصمها من بند تاني</b>' +
            '<span class="ovc-sub">تتقفل على بند مفتوح تاني لنفس الطرف — انت اللي تختاره</span></span></label>' +
            '<div class="ovc-pick"><label class="ovc-pick-lbl" for="ovc-item">البند اللي تتخصم منه</label>' +
            '<select id="ovc-item" class="select" disabled>' +
            others.map(function (it) {
              return '<option value="' + U.esc(it.key || it.name) + '">' + U.esc(it.name || 'بدون بند') + ' — باقي ' + U.money(it.remaining) + '</option>';
            }).join('') + '</select></div>';
        }
        rows += '<label class="ovc-row">' +
          '<input type="radio" name="ovc" value="cash">' +
          '<span class="ovc-txt"><b>كاش فقط</b>' +
          '<span class="ovc-sub">الكاش يزيد بالمبلغ كله، ومن غير أي رصيد للطرف</span></span></label>' +
          '<label class="ovc-row">' +
          '<input type="radio" name="ovc" value="credit" checked>' +
          '<span class="ovc-txt"><b>رصيد للطرف</b>' +
          '<span class="ovc-sub">الزيادة تبقى ليه عندك وتظهر في «مستحق عليّا» (السلوك الحالي)</span></span></label>';

        U.modal({
          title: 'الزيادة في التحصيل',
          body: '<div class="ovc">' +
            '<div class="ovc-head">المبلغ أكبر من الباقي على البند بـ <b class="t-info">' + U.money(o.extra) + '</b>. الكاش هيزيد بالمبلغ كله — الزيادة تتعامل إزاي؟</div>' +
            rows + '</div>',
          footer: '<button class="btn btn-ghost" data-no>إلغاء</button><button class="btn btn-primary" data-yes>كمّل التحصيل</button>',
          onMount: function (m, close) {
            var sel = m.querySelector('#ovc-item');
            function mode() { var r = m.querySelector('input[name="ovc"]:checked'); return r ? r.value : ''; }
            m.querySelectorAll('input[name="ovc"]').forEach(function (r) {
              r.onchange = function () { if (sel) sel.disabled = mode() !== 'item'; };
            });
            m.querySelector('[data-no]').onclick = function () { close(); };
            m.querySelector('[data-yes]').onclick = function () {
              var md = mode();
              if (!md) { U.toast('اختار الزيادة تتعامل إزاي', 'err'); return; }
              if (md === 'item' && (!sel || !sel.value)) { U.toast('اختار البند اللي تتخصم منه', 'err'); return; }
              done(md === 'item' ? { overMode: 'item', overTo: sel.value } : { overMode: md });
              close();
            };
          },
          onClose: function () { done(null); }
        });
      });
    },

    /* نافذة الرصيد الافتتاحي — بتتفتح لوحدها بعد رجوع الافتراضيات، أو من كارت الخزنة */
    /* رسالة التحصيل: بتقول الأرقام بوضوح — قد إيه قفل المديونية وقد إيه بقى رصيد وقد إيه زيادة كاش */
    collectMsg: function (r) {
      if (!r || !r.collected) return 'مفيش حاجة اتحصّلت';
      var out = 'اتحصّل ' + U.money(r.collected);
      var bits = [];
      if (U.num(r.over) > 0 || U.num(r.overCash) > 0) {
        if (U.num(r.applied) > 0) bits.push(U.money(r.applied) + ' قفلوا المديونية');
        if (U.num(r.over) > 0) bits.push(U.money(r.over) + ' بقوا رصيد ليه عندك');
        if (U.num(r.overCash) > 0) bits.push(U.money(r.overCash) + ' زيادة كاش بس');
      }
      return bits.length ? out + ' — ' + bits.join(' و') : out;
    },

    askOpening: function (accId) {
      var a = M.account(accId);
      if (!a) return;
      if (!M.canWrite()) { U.toast('حسابك للاطلاع فقط — مفيش تعديل.', 'err'); return; }
      U.modal({
        title: 'الرصيد الافتتاحي — ' + a.name,
        body: '<form id="op-form" class="form-grid">' +
          '<div class="field span2"><label for="op-amount">الفلوس اللي فيها دلوقتي</label>' +
          '<input id="op-amount" class="input input-lg" type="number" inputmode="decimal" step="any" placeholder="0" value="' + (U.num(a.opening) || '') + '">' +
          '<div class="hint">ده الرصيد قبل أي حركة. لو الخزنة فيها 3000 جنيه دلوقتي، اكتب 3000 — وكل حركة بعد كده بتتخصم منه. سيبها فاضية لو مش عايز تحددها دلوقتي.</div></div>' +
          (window.Denom && a.kind === 'cash' ? '<div class="span2">' + Denom.toggleHtml() + Denom.html() + '</div>' : '') +
          '</form>',
        footer: '<button class="btn btn-ghost" data-close>بعدين</button><button class="btn btn-primary" type="submit" form="op-form">حفظ الرصيد</button>',
        onMount: function (m, close) {
          var input = m.querySelector('#op-amount');
          if (window.Denom) Denom.wire(m, { input: '#op-amount' });
          setTimeout(function () { if (input) { input.focus(); input.select(); } }, 80);
          m.querySelector('#op-form').onsubmit = function (e) {
            e.preventDefault();
            var v = U.amount(input.value);
            M.setAccountOpening(accId, v);
            close();
            U.toast('تم حفظ الرصيد الافتتاحي — ' + U.money(v), 'ok');
            App.render();
          };
        }
      });
    },

    /* اختيار لون حر: سواتشز سريعة + منتقي ألوان + كود اللون */
    colorField: function (id, current, label, hint) {
      var cur = current || '';
      return '<div class="field span2"><label>' + (label || 'اللون') + '</label>' +
        '<div class="swatches" id="' + id + '-sw">' +
          (M.PALETTE || []).map(function (col) {
            return '<button type="button" class="swatch' + (col.toLowerCase() === cur.toLowerCase() ? ' on' : '') + '" data-col="' + col + '" style="background:' + col + '" aria-label="' + col + '"></button>';
          }).join('') +
        '</div>' +
        '<div class="row" style="gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">' +
          '<input type="color" class="color-free" id="' + id + '-free" value="' + (cur || '#0e7c6b') + '" aria-label="منتقي الألوان">' +
          '<input class="input color-hex" id="' + id + '-hex" value="' + (cur || '') + '" placeholder="#0e7c6b" maxlength="7" inputmode="text" aria-label="كود اللون">' +
          '<span class="hint" style="margin:0">أي لون تحبه: من المنتقي أو اكتب الكود</span>' +
        '</div>' +
        '<div class="hint">' + (hint || 'اللون ده بيظهر في الكارت وفي الرئيسية.') + '</div></div>';
    },
    /* توصيل اختيار اللون — بيرجّع دالة بتقول اللون المختار */
    colorWire: function (modal, id, initial) {
      var cur = initial || '';
      var sw = modal.querySelectorAll('#' + id + '-sw .swatch');
      var free = modal.querySelector('#' + id + '-free');
      var hex = modal.querySelector('#' + id + '-hex');
      function paint(col, from) {
        cur = col || '';
        sw.forEach(function (x) {
          x.classList.toggle('on', !!cur && x.getAttribute('data-col').toLowerCase() === cur.toLowerCase());
        });
        if (free && from !== 'free' && cur) free.value = cur;
        if (hex && from !== 'hex') hex.value = cur;
      }
      sw.forEach(function (b) {
        b.onclick = function () { paint(b.getAttribute('data-col'), 'swatch'); };
      });
      if (free) free.oninput = function () { paint(free.value, 'free'); };
      if (hex) hex.oninput = function () {
        var v = String(hex.value || '').trim();
        if (v && v.charAt(0) !== '#') v = '#' + v;
        var good = M.cleanColor(v);
        if (good) paint(good, 'hex');
      };
      return function () { return M.cleanColor(cur) || ''; };
    },
    /* تنبيه «الاسم موجود بالفعل» جنب الخانة نفسها */
    nameErr: function (input, on) {
      if (!input) return;
      var host = (input.closest && input.closest('.field')) || input.parentNode;
      var el = host ? host.querySelector('.dup-note') : null;
      if (!on) { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
      if (!el) {
        el = document.createElement('div');
        el.className = 'inline-note dup-note';
        el.style.color = 'var(--expense)';
        if (host) host.appendChild(el);
      }
      el.textContent = 'الاسم موجود بالفعل';
    },
    /* أنواع الحسابات اللي فيها حاجة فعلاً — للاختيار على خطوتين */
    payTypes: function () {
      var out = [];
      var accs = M.accountsOrdered();
      if (accs.some(function (a) { return a.kind === 'cash'; })) out.push({ key: 'cash', label: 'الخزنة' });
      if (accs.some(function (a) { return a.kind === 'bank'; })) out.push({ key: 'bank', label: 'حسابات بنكية' });
      if (accs.some(function (a) { return a.kind === 'wallet'; })) out.push({ key: 'wallet', label: 'محافظ إلكترونية' });
      if ((M.db.cards || []).length) out.push({ key: 'card', label: 'كريدت كارد' });
      return out;
    },
    /* نوع أي قيمة مختارة: acc:<id> / card:<id> / <id> */
    payTypeOf: function (value) {
      if (!value) return '';
      var isCard = String(value).indexOf('card:') === 0;
      var id = String(value).replace(/^(acc|card):/, '');
      if (isCard || M.card(id)) return 'card';
      var a = M.account(id);
      if (!a) return 'bank';
      return a.kind === 'cash' ? 'cash' : (a.kind === 'wallet' ? 'wallet' : 'bank');
    },
    /* خيارات نوع واحد بس — والقيمة زي ما هي (acc:/card: أو id خام) */
    payOptionsOf: function (type, selected, raw) {
      var out = '';
      var val = function (prefix, id) { return raw ? id : prefix + id; };
      var hint = { cash: 'خزنة', bank: 'حساب', wallet: 'محفظة', card: 'كارت' };
      if (type === 'cash' || type === 'bank' || type === 'wallet') {
        M.accountsOrdered().forEach(function (a) {
          var kind = a.kind === 'cash' ? 'cash' : (a.kind === 'wallet' ? 'wallet' : 'bank');
          if (kind !== type) return;
          var v = val('acc:', a.id);
          var sel = (selected === v || selected === a.id) ? ' selected' : '';
          out += '<option value="' + v + '"' + sel + '>' + U.esc(a.name) + (a.last4 ? ' ••' + U.esc(a.last4) : '') + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
        });
      } else if (type === 'card') {
        (M.db.cards || []).forEach(function (c) {
          var v = val('card:', c.id);
          var sel = (selected === v || selected === c.id) ? ' selected' : '';
          out += '<option value="' + v + '"' + sel + '>' + U.esc(c.name) + (c.last4 ? ' ••' + U.esc(c.last4) : '') + ' — مستخدم ' + U.money(M.cardUsed(c.id)) + '</option>';
        });
      }
      return out;
    },

    payOptions: function (selected, accountsOnly) {
      var out = '', cash = M.accountsOrdered().filter(function (a) { return a.kind === 'cash'; });
      if (cash.length) {
        out += '<optgroup label="الخزنة">';
        cash.forEach(function (a) {
          out += '<option value="acc:' + a.id + '"' + (selected === 'acc:' + a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
        });
        out += '</optgroup>';
      }
      [['bank', 'حسابات بنكية'], ['wallet', 'محافظ إلكترونية']].forEach(function (g) {
        var list = M.accountsOrdered().filter(function (a) { return a.kind === g[0]; });
        if (!list.length) return;
        out += '<optgroup label="' + g[1] + '">';
        list.forEach(function (a) {
          out += '<option value="acc:' + a.id + '"' + (selected === 'acc:' + a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
        });
        out += '</optgroup>';
      });
      if (!accountsOnly && M.db.cards.length) {
        out += '<optgroup label="كريدت كارد">';
        M.cardsOrdered().forEach(function (c) {
          out += '<option value="card:' + c.id + '"' + (selected === 'card:' + c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' — متاح ' + U.money(M.cardAvailable(c.id)) + '</option>';
        });
        out += '</optgroup>';
      }
      return out;
    },

    accountOptions: function (selected, includeCards) {
      var out = '';
      M.accountsOrdered().forEach(function (a) {
        out += '<option value="' + a.id + '"' + (selected === a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
      });
      if (includeCards) {
        M.cardsOrdered().forEach(function (c) {
          out += '<option value="' + c.id + '"' + (selected === c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' — مستخدم ' + U.money(M.cardUsed(c.id)) + '</option>';
        });
      }
      return out;
    },

    sourceOf: function (t) {
      if (t.type === 'transfer' || t.type === 'cardpay') return 'multi';
      return t.payKind === 'card' ? t.cardId : t.accountId;
    }
  };

  window.VH = VH;
})();

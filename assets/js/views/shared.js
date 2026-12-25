/* عناصر مشتركة بين الصفحات */
(function () {
  'use strict';
  var U = window.U, M = window.M;

  var TYPE_LABEL = { expense: 'مصروف', income: 'دخل', loan: 'سلفة', transfer: 'تحويل', cardpay: 'سداد كارت', collect: 'تحصيل' };
  var TYPE_CLASS = { expense: 'exp', income: 'inc', loan: 'col', transfer: 'tra', cardpay: 'pay', collect: 'col' };

  var VH = {
    TYPE_LABEL: TYPE_LABEL,
    TYPE_CLASS: TYPE_CLASS,

    typeBadge: function (t) {
      var label = TYPE_LABEL[t.type] || '', cls = TYPE_CLASS[t.type] || '';
      if (t.type === 'expense' && M.personalAmount(t) <= 0) { label = 'مستحق'; cls = 'col'; }
      return '<span class="badge ' + cls + '">' + label + '</span>';
    },

    signedAmount: function (t) {
      var cls = 'num', sign = '', amt = U.num(t.amount), style = '';
      if (t.type === 'expense') {
        var p = M.personalAmount(t);
        if (p > 0) { cls += ' exp'; sign = '−'; amt = p; }
        else { style = ' style="color:#2b6cb0"'; }
      }
      else if (t.type === 'income' || t.type === 'collect') { cls += ' inc'; sign = '+'; }
      else if (t.type === 'loan') { style = ' style="color:#2b6cb0"'; }
      else if (t.type === 'transfer') { sign = ''; }
      else if (t.type === 'cardpay') { sign = ''; }
      return '<span class="' + cls + '"' + style + '>' + sign + U.money(amt) + '</span>';
    },

    catOf: function (t) {
      var c = M.category(t.categoryId);
      return c ? c.name : (t.type === 'transfer' ? 'تحويل' : t.type === 'cardpay' ? 'سداد كارت' : t.type === 'collect' ? 'تحصيل' : t.type === 'loan' ? 'سلفة' : '—');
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
      var color = cat ? cat.color : '#8b9a95';
      var title = t.note || (cat ? cat.name : TYPE_LABEL[t.type]);
      var sub = [];
      if (cat) sub.push(cat.name);
      sub.push(M.txnSourceName(t));
      sub.push(U.fmtDate(t.date));
      if (t.thirdParty && (t.type === 'loan' || U.num(t.thirdParty.owed) > 0)) {
        sub.push('مستحق عند ' + t.thirdParty.name + ' (' + U.money(M.remainingOf(t)) + ')');
      }
      var icoBg = 'background:' + color + '1a;color:' + color;
      return '' +
        '<div class="list-row" data-txn="' + U.esc(t.id) + '">' +
        '<div class="list-ico" style="' + icoBg + '">' + VH.initial(cat ? cat.name : title) + '</div>' +
        '<div class="list-main">' +
        '<div class="list-t">' + U.esc(title) + ' ' + VH.typeBadge(t) + '</div>' +
        '<div class="list-s">' + U.esc(sub.join(' · ')) + '</div>' +
        '</div>' +
        '<div style="text-align:left;display:flex;align-items:center;gap:6px">' +
        '<span class="list-amt">' + VH.signedAmount(t) + '</span>' +
        (canEdit ? '<button class="icon-btn" data-edit title="تعديل">' + U.icon('edit', 16) + '</button>' : '') +
        (canDel ? '<button class="icon-btn" data-del title="حذف">' + U.icon('trash', 16) + '</button>' : '') +
        '</div></div>';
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
    payOptions: function (selected) {
      var out = '', cash = M.db.accounts.filter(function (a) { return a.kind === 'cash'; });
      var banks = M.db.accounts.filter(function (a) { return a.kind !== 'cash'; });
      if (cash.length) {
        out += '<optgroup label="الخزنة">';
        cash.forEach(function (a) {
          out += '<option value="acc:' + a.id + '"' + (selected === 'acc:' + a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
        });
        out += '</optgroup>';
      }
      if (banks.length) {
        out += '<optgroup label="الحسابات والمحافظ">';
        banks.forEach(function (a) {
          out += '<option value="acc:' + a.id + '"' + (selected === 'acc:' + a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
        });
        out += '</optgroup>';
      }
      if (M.db.cards.length) {
        out += '<optgroup label="الكروت">';
        M.db.cards.forEach(function (c) {
          out += '<option value="card:' + c.id + '"' + (selected === 'card:' + c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' — متاح ' + U.money(M.cardAvailable(c.id)) + '</option>';
        });
        out += '</optgroup>';
      }
      return out;
    },

    accountOptions: function (selected, includeCards) {
      var out = '';
      M.db.accounts.forEach(function (a) {
        out += '<option value="' + a.id + '"' + (selected === a.id ? ' selected' : '') + '>' + U.esc(a.name) + ' — ' + U.money(M.accountBalance(a.id)) + '</option>';
      });
      if (includeCards) {
        M.db.cards.forEach(function (c) {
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

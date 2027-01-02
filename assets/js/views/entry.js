/* صفحة إضافة حركة + صفحة الحركات */
(function () {
  'use strict';
  var U = window.U, M = window.M, VH = window.VH, Views = window.Views = window.Views || {};

  function blankDraft() {
    return {
      type: 'expense', date: U.todayISO(), qty: 1, price: '', amount: '', note: '',
      catId: '', newCat: '', newCatItem: '', pay: '', third: false, thirdName: '', thirdNew: '', thirdOwed: '',
      from: '', to: '', collectRef: '', collectItem: '', fee: ''
    };
  }
  function draft() {
    if (!M.state.draft) M.state.draft = blankDraft();
    return M.state.draft;
  }

  /* اختيار الصنف على خطوتين: الأول الصنف الرئيسي، وبعده بنوده بس */
  function mainOptions(kind, selected) {
    var out = '';
    M.mainCats(kind).forEach(function (m) {
      out += '<option value="' + m.id + '"' + (selected === m.id ? ' selected' : '') + '>' + U.esc(m.name) + '</option>';
    });
    out += '<option value="__new"' + (selected === '__new' ? ' selected' : '') + '>＋ صنف جديد…</option>';
    /* الصنف اختياري — «بدون صنف» آخر اختيار عشان اللي عنده أصناف يفضل زي ما هو */
    return out + '<option value=""' + (selected === '' ? ' selected' : '') + '>بدون صنف</option>';
  }
  /* بنود الصنف المختار — فاضية لو مفيش بنود (ساعتها الخانة بتختفي والحركة بتتسجل على الرئيسي) */
  function itemOptions(mainId, selected) {
    if (!mainId || mainId === '__new') return '';
    var kids = M.childrenOf(mainId);
    if (!kids.length) return '';
    var out = '<option value=""' + (!selected ? ' selected' : '') + '>بدون بند — على الصنف الرئيسي</option>';
    kids.forEach(function (k) {
      out += '<option value="' + k.id + '"' + (selected === k.id ? ' selected' : '') + '>' + U.esc(k.name) + '</option>';
    });
    return out;
  }
  function loanItemOptions(partyName, selected) {
    var items = M.partyItems(partyName);
    if (!items.length) return '';
    var out = '<option value=""' + (!selected ? ' selected' : '') + '>بدون بند</option>';
    items.forEach(function (it) {
      out += '<option value="' + U.esc(it.name) + '"' + (selected === it.name ? ' selected' : '') + '>' + U.esc(it.name) + '</option>';
    });
    return out;
  }
  function loanItemField(partyName, selected, span) {
    var opts = loanItemOptions(partyName, selected);
    return '<div class="field' + (span ? ' span2' : '') + '" id="loan-item-wrap"><label for="f-loan-item">البند</label>' +
      '<div class="row" style="gap:6px"><select id="f-loan-item" class="select grow">' + (opts || '<option value="">بدون بند</option>') + '</select>' +
      '<button type="button" class="btn btn-sm btn-ghost" data-new-loan-item>＋ بند جديد</button></div>' +
      '<div class="field" id="new-loan-item-wrap" style="margin-top:8px" hidden><input id="f-new-loan-item" class="input" placeholder="مثال: سلفة يناير">' +
      '<div class="hint">هيتضاف لبنود الشخص ده ويتحفظ مع السلفة.</div></div></div>';
  }
  /* بنود الطرف في تبويب التحصيل — بتظهر بعد ما يتختار الطرف */
  function collectItemOptions(partyName, selected) {
    if (!partyName) return '<option value="">اختار الطرف الأول</option>';
    var rec = (M.receivables() || []).filter(function (r) { return r.name === partyName; })[0];
    var rows = rec ? (rec.byItem || []).filter(function (i) { return i.remaining > 0; }) : [];
    if (!rows.length) return '<option value="">مفيش بنود على الطرف ده</option>';
    return '<option value=""' + (selected ? '' : ' selected') + '>اختار البند</option>' + rows.map(function (it) {
      var key = it.key || it.name;
      return '<option value="' + U.esc(key) + '"' + (selected === key ? ' selected' : '') + '>' + U.esc(it.name || 'بدون بند') + ' — باقي ' + U.money(it.remaining) + '</option>';
    }).join('');
  }
  function catItemField(mainId, selected) {
    var opts = itemOptions(mainId, selected);
    return '<div class="field" id="f-cat-item-wrap"><label for="f-cat-item">البند</label>' +
      '<div class="row" style="gap:6px"><select id="f-cat-item" class="select grow">' + (opts || '<option value="">بدون بند</option>') + '</select>' +
      '<button type="button" class="btn btn-sm btn-ghost" data-new-cat-item>＋ بند جديد</button></div>' +
      '<div class="field" id="new-cat-item-wrap" style="margin-top:8px" hidden><input id="f-new-cat-item" class="input" placeholder="مثال: بند جديد">' +
      '<div class="hint">هيتضاف كبند تحت الصنف المختار ويتحفظ مع الحركة.</div></div></div>';
  }
  /* نستنتج الاختيارين من catId المحفوظ (حركة قديمة على رئيسي، أو على بند، أو صنف جديد) */
  function syncCatDraft(d) {
    var c = d.catId ? M.category(d.catId) : null;
    if (d.catId === '__new') { d.catMain = '__new'; d.catItem = ''; return d; }
    if (c && c.parentId) { d.catMain = c.parentId; d.catItem = c.id; }
    else if (c) { d.catMain = c.id; d.catItem = ''; }
    else {
      if (!d.catMain || !M.category(d.catMain)) {
        var first = M.mainCats(d.type)[0];
        d.catMain = first ? first.id : '';
        d.catItem = '';
      }
      if (d.catItem && !M.category(d.catItem)) d.catItem = '';
    }
    d.catId = d.catItem || d.catMain || '';
    return d;
  }

  function partyOptions(selected) {
    var names = M.partyNames();
    var out = '<option value=""' + (!selected ? ' selected' : '') + '>اختار الطرف…</option>';
    out += names.map(function (n) {
      return '<option value="' + U.esc(n) + '"' + (selected === n ? ' selected' : '') + '>' + U.esc(n) + '</option>';
    }).join('');
    out += '<option value="__new"' + (selected === '__new' ? ' selected' : '') + '>＋ طرف جديد…</option>';
    return out;
  }

  function amountField(d) {
    var manual = !!d.manualAmount;
    return '<div class="field span2"><div class="total-box"><span class="lbl">الإجمالي</span>' +
      '<input id="f-amount" class="input-lg" type="number" inputmode="decimal" step="any" min="0" placeholder="0" value="' + (d.amount === '' ? '' : d.amount) + '"' + (manual ? '' : ' readonly') + ' style="border:0;background:transparent;text-align:left;padding:0;height:auto;color:var(--brand-dark);font-weight:700;width:50%">' +
      '<button type="button" class="btn btn-sm btn-ghost" data-unlock-amount title="عدّل الإجمالي يدويًا"' + (manual ? ' hidden' : '') + '>' + U.icon('edit', 14) + ' تعديل</button>' +
      '</div>' +
      '<div class="row-between wrap" style="gap:6px;margin-top:6px">' +
      '<div class="inline-note" id="amount-note">' + (manual
        ? '<b>مُعدّل يدويًا</b> — مش حاصل ضرب الكمية × السعر'
        : 'الكمية × السعر بيتحسبوا لوحدهم. لو المدفوع مختلف (خصم أو تقريب)، اضغط «تعديل».') + '</div>' +
      (manual ? '<button type="button" class="link-btn" data-reset-amount>رجّع المحسوب</button>' : '') +
      '</div></div>';
  }

  /* سطر المبلغ في التبويبات اللي مالهاش كمية × سعر — نفس موضع سطر الكمية/السعر في المصروف */
  function plainAmountField(d, label) {
    return '<div class="field span2"><label for="f-amount">' + (label || 'المبلغ') + '</label>' +
      '<input id="f-amount" class="input" type="number" inputmode="decimal" step="any" min="0" placeholder="0" value="' + (d.amount === '' ? '' : d.amount) + '"></div>';
  }

  function renderForm(d) {
    var h = '';
    var noAcc = !VH.hasAccounts(), noPay = !VH.hasPayTargets();
    var segs = [['expense', 'مصروف', 'exp'], ['income', 'دخل', 'inc'], ['loan', 'سلفة', ''], ['transfer', 'تحويل', ''], ['cardpay', 'سداد كارت', ''], ['collect', 'تحصيل', '']];
    var canType = function (t) {
      if (t === 'expense') return VH.can('tx_expense');
      if (t === 'income') return VH.can('tx_income');
      if (t === 'loan') return VH.can('tx_loan');
      if (t === 'transfer' || t === 'cardpay') return VH.can('tx_transfer');
      if (t === 'collect') return VH.can('tx_loan') && VH.can('edit_txn');
      return true;
    };
    segs = segs.filter(function (x) { return canType(x[0]); });
    h += '<div class="segmented" style="margin-bottom:16px">' + segs.map(function (s) {
      return '<button type="button" class="seg ' + (d.type === s[0] ? 'active ' + s[2] : '') + '" data-type="' + s[0] + '">' + s[1] + '</button>';
    }).join('') + '</div>';

    h += '<div class="form-grid">';
    h += '<div class="field"><label for="f-date">التاريخ</label><input id="f-date" class="input" type="date" value="' + U.esc(d.date || U.todayISO()) + '"><div class="hint">متسجل لوحده بتاريخ النهاردة</div></div>';

    if (d.type === 'expense' || d.type === 'income') {
      var noCats = !M.categories(d.type).length;
      h += '<div class="field"><label for="f-cat">' + (d.type === 'income' ? 'مصدر الدخل' : 'الصنف') + ' <span class="small muted">(اختياري)</span></label><select id="f-cat" class="select">' + mainOptions(d.type, noCats ? '' : d.catMain) + '</select></div>';
      h += catItemField(noCats ? '__new' : d.catMain, d.catItem);
      h += '<div class="field"><label for="f-note">البيان</label><input id="f-note" class="input" placeholder="مثال: سوبر ماركت" value="' + U.esc(d.note) + '"></div>';
      h += '<div class="field span2" id="newcat-wrap"' + (d.catId === '__new' || d.catMain === '__new' ? '' : ' hidden') + '><label for="f-newcat">اسم الصنف الجديد</label><input id="f-newcat" class="input" placeholder="مثال: صيانة عربية" value="' + U.esc(d.newCat) + '">' +
        '<div class="field" style="margin-top:8px"><label for="f-newcat-parent">يتضاف تحت</label><select id="f-newcat-parent" class="select">' +
        '<option value="">صنف رئيسي جديد</option>' +
        M.mainCats(d.type).map(function (m) {
          return '<option value="' + m.id + '"' + (d.newCatParent === m.id ? ' selected' : '') + '>' + U.esc(m.name) + ' — بند جواه</option>';
        }).join('') + '</select></div>' +
        (noCats
          ? '<div class="hint">مفيش أصناف ' + (d.type === 'income' ? 'دخل' : 'مصروف') + ' لسه — تقدر تسجّل الحركة من غير صنف، أو تكتب اسم صنف هنا (اختياري) وهيتحفظ في «تصنيفات الحركات».</div>'
          : '<div class="hint">هيتضاف للقائمة على طول ويبقى تختاره بعد كده.</div>') +
        '</div>';
      h += '<div class="field"><label for="f-qty">الكمية</label><input id="f-qty" class="input" type="number" inputmode="decimal" step="any" min="0" value="' + U.esc(d.qty) + '"></div>';
      h += '<div class="field"><label for="f-price">سعر الوحدة</label><input id="f-price" class="input" type="number" inputmode="decimal" step="any" min="0" placeholder="0" value="' + U.esc(d.price) + '"></div>';
      h += noPay
        ? '<div class="field span2">' + VH.noTargetsBox({
            title: d.type === 'income' ? 'مفيش حساب تستلم فيه الفلوس' : 'مفيش حساب تدفع منه',
            sub: 'ضيف خزنة الكاش بزرار واحد، وبعدها تسجل الحركة على طول من غير ما تسيب الصفحة.'
          }) + '</div>'
        : '<div class="field span2"><div class="pay-row' + (d.type === 'income' ? ' no-fee' : '') + '">' +
          '<div class="pr-type"><label for="f-pay-type" class="lbl-sm">' + (d.type === 'income' ? 'استلمت الفلوس في' : 'طريقة الدفع') + '</label><select id="f-pay-type" class="select">' + VH.payTypes().map(function (t) {
            return '<option value="' + t.key + '"' + (VH.payTypeOf(d.pay) === t.key ? ' selected' : '') + '>' + t.label + '</option>';
          }).join('') + '</select></div>' +
          '<div class="pr-acc"><label for="f-pay" class="lbl-sm">الحساب</label>' +
          '<select id="f-pay" class="select">' + VH.payOptionsOf(VH.payTypeOf(d.pay), d.pay) + '</select></div>' +
          /* على الكارت بس: تنقل الحركة لكشف الشهر الجاي من غير ما تغيّر تاريخها */
          '<div class="pr-stmt" id="stmt-wrap"' + (VH.payTypeOf(d.pay) === 'card' ? '' : ' hidden') + '>' +
          '<label for="f-stmt" class="lbl-sm">الكشف</label>' +
          '<select id="f-stmt" class="select">' +
          '<option value="auto"' + (!d.stmtNext ? ' selected' : '') + '>تلقائي</option>' +
          '<option value="next"' + (d.stmtNext ? ' selected' : '') + '>الكشف الجاي</option>' +
          '</select></div>' +
          /* الدخل فلوس داخلة — مفيش خانة عمولة فيه */
          (d.type === 'income' ? '' :
          '<div class="pr-fee" id="fee-wrap" hidden>' +
          '<label for="f-fee" class="lbl-sm">عمولة</label>' +
          '<input id="f-fee" class="input" type="number" inputmode="decimal" step="any" min="0" placeholder="عمولة" aria-label="عمولة" value="' + U.esc(d.fee) + '">' +
          '</div>') +
          '</div>' +
          '<div class="inline-note" id="pay-note"></div>' +
          '<div class="hint" id="fee-hint" hidden>عمولة البنك اختيارية — سيبها فاضية أو 0 لو مفيش. بتتخصم من الحساب البنكي لوحدها وبتتسجل مصروف على صنف Haitham بند «مصاريف تحويل انستا».</div></div>';
      h += amountField(d);
      if (d.type === 'expense') {
        h += '<div class="field span2" style="padding:12px 14px;background:var(--surface-2);border-radius:12px;border:1px solid var(--line)">' +
          '<label class="switch"><input type="checkbox" id="f-3p"' + (d.third ? ' checked' : '') + '><span class="track"></span><span class="sw-lbl">الحركة دي مستحق عند طرف تالت (مش مصروفك الشخصي)</span></label>' +
          '<div class="hint">مثال: اشتريت حاجة لصاحبك على الكارت، وهو هيرجّعلك فلوسها.</div></div>';
        h += '<div class="form-grid span2" id="third-wrap" style="padding:0 2px"' + (d.third ? '' : ' hidden') + '>' +
          '<div class="field"><label for="f-3p-name">الطرف التالت</label><select id="f-3p-name" class="select">' + partyOptions(d.thirdName) + '</select></div>' +
          '<div class="field"><label for="f-3p-owed">المبلغ المستحق عليه</label><input id="f-3p-owed" class="input" type="number" step="any" min="0" placeholder="كل المبلغ" value="' + U.esc(d.thirdOwed) + '"><div class="hint">الباقي (الإجمالي − المستحق) بيتحسب مصروفك الشخصي.</div></div>' +
          '<div class="field span2" id="newparty-wrap"' + (d.thirdName === '__new' ? '' : ' hidden') + '><label for="f-3p-new">اسم الطرف الجديد</label><input id="f-3p-new" class="input" placeholder="مثال: محمود" value="' + U.esc(d.thirdNew) + '"><div class="hint">هيتحفظ في قائمة الأطراف وتقدر تختاره بعد كده من غير ما تكتبه تاني.</div></div>' +
          /* بند الطرف على المصروف المستحق كمان — عشان كل حركة تتحصّل لوحدها */
          loanItemField(d.thirdName, d.partyItem, true) +
          '</div>';
      }
    }

    if (d.type === 'loan') {
      h += '<div class="field"><label for="f-3p-name">سلفت لمين</label><select id="f-3p-name" class="select">' + partyOptions(d.thirdName) + '</select></div>';
      h += loanItemField(d.thirdName, d.partyItem);
      h += '<div class="field"><label for="f-note">البيان</label><input id="f-note" class="input" placeholder="اختياري" value="' + U.esc(d.note) + '"></div>';
      h += '<div class="field span2" id="newparty-wrap"' + (d.thirdName === '__new' ? '' : ' hidden') + '><label for="f-3p-new">اسم الشخص الجديد</label><input id="f-3p-new" class="input" placeholder="مثال: محمود" value="' + U.esc(d.thirdNew) + '"><div class="hint">هيتحفظ في قائمة الأطراف وتختاره بعد كده على طول.</div></div>';
      h += plainAmountField(d);
      /* نفس اختيار المصروف على خطوتين: طريقة الدفع (خزنة/حسابات/كروت) وبعدها الحساب */
      var payKeys = VH.payTypes().map(function (x) { return x.key; });
      var loanPayType = VH.payTypeOf(d.pay);
      if (payKeys.indexOf(loanPayType) === -1) loanPayType = payKeys[0] || '';
      h += noPay
        ? '<div class="field span2">' + VH.noTargetsBox({ title: 'مفيش حاجة تطلع منها السلفة', sub: 'ضيف خزنة الكاش أو كارت، وبعدها تقدر تسجل السلفة.' }) + '</div>'
        : '<div class="field span2"><div class="pay-row">' +
          '<div class="pr-type"><label for="f-pay-type" class="lbl-sm">طريقة الدفع</label><select id="f-pay-type" class="select">' + VH.payTypes().map(function (tp) {
            return '<option value="' + tp.key + '"' + (loanPayType === tp.key ? ' selected' : '') + '>' + tp.label + '</option>';
          }).join('') + '</select></div>' +
          '<div class="pr-acc"><label for="f-pay" class="lbl-sm">الحساب</label>' +
          '<select id="f-pay" class="select">' + VH.payOptionsOf(loanPayType, d.pay) + '</select></div>' +
          '<div class="pr-fee" id="fee-wrap" hidden>' +
          '<label for="f-fee" class="lbl-sm">عمولة</label>' +
          '<input id="f-fee" class="input" type="number" inputmode="decimal" step="any" min="0" placeholder="عمولة" aria-label="عمولة" value="' + U.esc(d.fee) + '">' +
          '</div>' +
          '</div>' +
          '<div class="inline-note" id="pay-note"></div>' +
          '<div class="hint" id="fee-hint" hidden>عمولة البنك اختيارية — سيبها فاضية أو 0 لو مفيش. بتتخصم من الحساب البنكي لوحدها وبتتسجل مصروف على صنف Haitham بند «مصاريف تحويل انستا».</div></div>' +
          '<div class="field span2"><div class="inline-note">الفلوس بتتخصم من الحساب أو الكارت بس مش بتتحسب مصروف — بتتحسب مستحقة عند الشخص لحد ما ترجع.</div></div>';
    }

    if (d.type === 'transfer' || d.type === 'cardpay') {
      if (noAcc) {
        h += '<div class="field span2">' + VH.noTargetsBox({
          title: d.type === 'cardpay' ? 'مفيش حساب تسدد منه الكارت' : 'مفيش حسابات تعمل منها تحويل',
          sub: d.type === 'cardpay' ? 'ضيف خزنة الكاش أو حساب بنكي الأول.' : 'التحويل محتاج حسابين — ضيفهم من صفحة الأرصدة.'
        }) + '</div>';
      } else {
        if (d.type === 'transfer') {
          h += '<div class="field"><label for="f-to">إلى حساب</label><select id="f-to" class="select">' + VH.accountOptions(d.to) + '</select></div>';
        } else if (!M.db.cards.length) {
          h += '<div class="field"><label>الكارت</label><div class="inline-note">مفيش كروت مسجلة — ضيف كارت من صفحة الكروت الأول.</div></div>';
        } else {
          h += '<div class="field"><label for="f-to">الكارت</label><select id="f-to" class="select">' + M.cardsOrdered().map(function (c) {
            var cst = M.cardStatement(c.id);
            var cLbl = cst && cst.hasBilled
              ? 'مستحق ' + U.money(cst.billed) + ' · ميعاد ' + U.fmtDate(cst.due)
              : 'مفيش مستحق مقفول';
            return '<option value="' + c.id + '"' + (d.to === c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' — ' + cLbl + '</option>';
          }).join('') + '</select></div>';
          h += '<div class="field span2"><div class="inline-note" id="paycard-note">' + cardPayNoteHtml(d.to) + '</div></div>';
        }
        h += '<div class="field span2"><label for="f-note">البيان</label><input id="f-note" class="input" placeholder="اختياري" value="' + U.esc(d.note) + '"></div>';
        h += plainAmountField(d);
        h += '<div class="field span2"><div class="pay-row pay-row-2">' +
          '<div class="pr-acc"><label for="f-from" class="lbl-sm">من حساب</label>' +
          '<select id="f-from" class="select">' + VH.accountOptions(d.from) + '</select></div>' +
          '<div class="pr-fee" id="fee-wrap" hidden>' +
          '<label for="f-fee" class="lbl-sm">عمولة</label>' +
          '<input id="f-fee" class="input" type="number" inputmode="decimal" step="any" min="0" placeholder="عمولة" aria-label="عمولة" value="' + U.esc(d.fee) + '">' +
          '</div>' +
          '</div>' +
          '<div class="hint" id="fee-hint" hidden>' + (d.type === 'cardpay'
            ? 'العمولة اختيارية — بتتخصم من الحساب البنكي لوحدها وبتتسجل مصروف على صنف Haitham بند «مصاريف تحويل انستا».'
            : 'العمولة اختيارية — بتتخصم من الحساب المصدر البنكي، والمستقبل بيستلم المبلغ بس. بتتسجل على صنف Haitham بند «مصاريف تحويل انستا».') + '</div>' +
          '<div class="inline-note" id="pay-note"></div></div>';
      }
    }

    if (d.type === 'collect') {
      /* خطوتين: الطرف الأول، وبعد كده بند من بنوده */
      var recv = M.receivables().filter(function (r) {
        return (r.byItem || []).some(function (i) { return i.remaining > 0; });
      });
      var partyHtml = recv.length
        ? '<option value=""' + (d.collectRef ? '' : ' selected') + '>اختار الطرف</option>' + recv.map(function (r) {
            return '<option value="' + U.esc(r.name) + '"' + (d.collectRef === r.name ? ' selected' : '') + '>' + U.esc(r.name) + ' — باقي ' + U.money(r.remaining) + '</option>';
          }).join('')
        : '<option value="">مفيش مستحقات مسجلة</option>';
      h += '<div class="field"><label for="f-collect">المستحق من مين</label><select id="f-collect" class="select">' + partyHtml + '</select></div>';
      h += '<div class="field"><label for="f-collect-item">البند</label><select id="f-collect-item" class="select">' +
        collectItemOptions(d.collectRef, d.collectItem) + '</select></div>';
      h += '<div class="field"><label for="f-note">البيان</label><input id="f-note" class="input" placeholder="اختياري" value="' + U.esc(d.note) + '"></div>';
      h += '<div class="field span2"><div class="hint">بتختار البند نفسه — والتحصيل بيتطبق على البند ده بس، وبيتعمل صف تحصيل واحد.</div></div>';
      h += plainAmountField(d, 'المبلغ المحصّل');
      h += noPay
        ? '<div class="field span2">' + VH.noTargetsBox({ title: 'مفيش حساب تحط فيه التحصيل', sub: 'ضيف خزنة الكاش الأول وبعدها تسجل التحصيل.' }) + '</div>'
        : '<div class="field span2"><div class="pay-row pay-row-2 no-fee"><div class="pr-acc">' +
          '<label for="f-pay" class="lbl-sm">يتحط في</label>' +
          '<select id="f-pay" class="select">' + VH.payOptions(d.pay, true) + '</select></div></div></div>';
    }

    h += '</div>';

    h += '<div class="row" style="margin-top:18px;gap:10px">' +
      '<button class="btn btn-primary" type="submit" style="flex:1">' + U.icon('check', 18) + (M.state.editingId ? ' حفظ التعديل' : ' تسجيل الحركة') + '</button>' +
      (M.state.editingId ? '<button class="btn btn-ghost" type="button" id="cancel-edit">إلغاء</button>' : '<button class="btn btn-ghost" type="button" id="reset-form">مسح</button>') +
      '</div>';

    return h;
  }

  /* سداد الكارت: بيقول الكارت عليه كام مقفول ومستحق امتى — بيتحدث مع اختيار الكارت */
  function cardPayNoteHtml(cardId) {
    var st = M.cardStatement(cardId);
    if (!st) return '';
    if (st.hasBilled) {
      return 'هيخصم من أقدم كشف مستحق: <b>' + U.money(st.billed) + '</b> — ميعاد السداد <b>' + U.fmtDate(st.due) + '</b>' +
        (st.overdue > 0 ? ' (متأخر ' + Math.abs(st.days) + ' يوم)' : st.days === 0 ? ' (النهاردة)' : ' (باقي ' + st.days + ' يوم)');
    }
    if (st.open > 0) return 'مفيش كشف مقفول مستحق — السداد هيتخصم من الكشف الجاي اللي بيتقفل ' + U.fmtDate(st.openClose) + '.';
    return 'مفيش مستحق على الكارت ده.';
  }

  function summaryCard() {
    var t = M.totals(), cash = M.cashAccount();
    return '<div class="card">' + VH.cardHead('ملخص سريع', 'الأرصدة الحالية') +
      '<div class="card-pad" style="padding-top:10px">' +
      '<div class="kv"><span class="k">' + U.icon('cash', 14) + ' الخزنة</span><span class="v num">' + U.money(cash ? M.accountBalance(cash.id) : 0) + '</span></div>' +
      '<div class="kv"><span class="k">' + U.icon('bank', 14) + ' البنوك والمحافظ</span><span class="v num">' + U.money(t.banks + t.wallets) + '</span></div>' +
      '<div class="kv"><span class="k">' + U.icon('card', 14) + ' مستخدم من الكروت</span><span class="v num exp">' + U.money(t.cardsDue) + '</span></div>' +
      '<div class="kv"><span class="k">' + U.icon('user', 14) + ' عند آخرين</span><span class="v num t-info">' + U.money(t.receivable) + '</span></div>' +
      '</div></div>';
  }

  function tipCard() {
    return '<div class="card"><div class="card-pad">' +
      '<div class="row" style="gap:9px;margin-bottom:8px"><span class="kpi-ico">' + U.icon('info', 15) + '</span><b style="font-size:13.5px">إزاي تسجّل بسرعة</b></div>' +
      '<div class="help">' +
      '1. التاريخ بيتسجل لوحده — غيّره بس لو الحركة قديمة.<br>' +
      '2. اختار الصنف، أو اختار «＋ صنف جديد» واكتبه.\n<br>' +
      '3. الكمية × السعر = الإجمالي.\n<br>' +
      '4. اختار طريقة الدفع، والمبلغ بيتخصم من رصيدها على طول.\n' +
      '</div></div></div>';
  }

  /* ============================ صفحة إضافة حركة ============================ */
  Views.add = {
    title: 'إضافة حركة',
    icon: 'plus',
    sub: function () { return M.state.editingId ? 'بتعدّل حركة مسجلة' : 'سجّل مصروف أو دخل في ثواني'; },

    render: function () {
      var d = draft();
      if (!d.pay) d.pay = (M.cashAccount() ? 'acc:' + M.cashAccount().id : '');
      if (!d.from && M.db.accounts.length) d.from = M.db.accounts[0].id;
      /* «إلى» لازم تطابق النوع: سداد كارت → كارت فعلي، تحويل → حساب فعلي.
         من غير كده لو النوع اتغيّر والقيمة قديمة بتفضل من نوع تاني. */
      if (d.type === 'cardpay') {
        if (!M.card(d.to)) d.to = M.db.cards.length ? M.db.cards[0].id : '';
      } else if (d.type === 'transfer') {
        if (!M.account(d.to)) d.to = M.db.accounts.length > 1 ? M.db.accounts[1].id : (M.db.accounts[0] ? M.db.accounts[0].id : '');
      } else if (!d.to) {
        if (M.db.accounts.length > 1) d.to = M.db.accounts[1].id;
      }
      if (d.type === 'income' && d.catId && !M.category(d.catId)) { d.catId = ''; d.catMain = ''; d.catItem = ''; }
      syncCatDraft(d);

      var editing = M.state.editingId ? M.txn(M.state.editingId) : null;
      return '<div class="card">' +
        VH.cardHead(editing ? 'تعديل حركة' : 'حركة جديدة', editing ? 'عدّل البيانات واحفظ' : 'املأ الخانات والسعر والإجمالي بيتحسبوا لوحدهم') +
        '<div class="card-pad"><form id="entry-form" autocomplete="off">' + renderForm(d) + '</form></div>' +
        '</div>';
    },

    mount: function (root) {
      var form = root.querySelector('#entry-form');
      if (!form) return;
      var d = draft();

      function capture() {
        var g = function (id) { var el = form.querySelector(id); return el ? el.value : undefined; };
        if (g('#f-date') !== undefined) d.date = g('#f-date');
        if (g('#f-note') !== undefined) d.note = g('#f-note');
        if (g('#f-qty') !== undefined) d.qty = g('#f-qty');
        if (g('#f-price') !== undefined) d.price = g('#f-price');
        if (g('#f-amount') !== undefined) d.amount = g('#f-amount');
        if (g('#f-cat') !== undefined) d.catMain = g('#f-cat');
        if (g('#f-cat-item') !== undefined) d.catItem = g('#f-cat-item');
        if (g('#f-cat') !== undefined || g('#f-cat-item') !== undefined) {
          if (d.catMain === '__new') { d.catItem = ''; d.catId = '__new'; }
          else d.catId = d.catItem || d.catMain || '';
        }
        if (g('#f-newcat') !== undefined) d.newCat = g('#f-newcat');
        if (g('#f-stmt') !== undefined) d.stmtNext = g('#f-stmt') === 'next';
        if (g('#f-new-cat-item') !== undefined) d.newCatItem = g('#f-new-cat-item');
        if (g('#f-newcat-parent') !== undefined) d.newCatParent = g('#f-newcat-parent');
        if (g('#f-pay') !== undefined) d.pay = g('#f-pay');
        if (g('#f-from') !== undefined) d.from = g('#f-from');
        if (g('#f-to') !== undefined) d.to = g('#f-to');
        if (g('#f-fee') !== undefined) d.fee = g('#f-fee');
        if (g('#f-3p')) d.third = form.querySelector('#f-3p').checked;
        if (g('#f-3p-name') !== undefined) d.thirdName = g('#f-3p-name');
        if (g('#f-3p-new') !== undefined) d.thirdNew = g('#f-3p-new');
        if (g('#f-3p-owed') !== undefined) d.thirdOwed = g('#f-3p-owed');
        if (g('#f-collect') !== undefined) d.collectRef = g('#f-collect') || '';
        if (g('#f-collect-item') !== undefined) d.collectItem = g('#f-collect-item') || '';
        if (g('#f-loan-item') !== undefined) d.partyItem = g('#f-loan-item');
        if (g('#f-new-loan-item') !== undefined) d.newLoanItem = g('#f-new-loan-item');
        if (form.querySelector('#f-hist')) d.historical = !!form.querySelector('#f-hist').checked;
      }

      function payNote() {
        var note = form.querySelector('#pay-note');
        if (!note) return;
        var amt = U.num((form.querySelector('#f-amount') || {}).value);
        var payEl = form.querySelector('#f-pay') || form.querySelector('#f-from');
        var pay = (payEl || {}).value || '';
        if (!pay) { note.textContent = ''; return; }
        var parts = String(pay).split(':');
        /* #f-pay بيبقى acc:<id> أو card:<id> — و#f-from بيبقى id الحساب على طول */
        var kind = parts.length > 1 ? parts[0] : (M.account(pay) ? 'acc' : 'card');
        var payId = parts.length > 1 ? parts[1] : pay;
        if (kind === 'acc') {
          var bal = M.accountBalance(payId);
          var feeV = U.num((form.querySelector('#f-fee') || {}).value);
          /* الرصيد الحالي مكتوب في القايمة نفسها — هنا بنقول بس هيبقى كام بعد الحركة */
          note.innerHTML = (amt || feeV) ? 'هيبقى <b>' + U.money(bal - amt - feeV) + '</b> بعد الحركة' + (feeV ? ' (منها عمولة ' + U.money(feeV) + ')' : '') : '';
        } else {
          var avail = M.cardAvailable(payId);
          var card = M.card(payId);
          var cyc = '';
          var stmtEl = form.querySelector('#f-stmt');
          var push = !!(stmtEl && stmtEl.value === 'next');
          if (card) {
            var dEl = form.querySelector('#f-date');
            var cy = M.cardCycleOf(card, (dEl && dEl.value) || d.date || U.todayISO());
            /* لو الحركة اتحوّلت للكشف الجاي، الكشف اللي بيهمّه هو اللي بعده */
            if (push) cy = M.cardCycleOf(card, cy.close);
            cyc = ' · ' + (push ? 'هيروح كشف' : 'هيتقفل كشف') + ' <b>' + U.fmtDate(cy.close) + '</b> ويتسدد <b>' + U.fmtDate(cy.due) + '</b>';
          }
          note.innerHTML = (amt ? 'هيبقى متاح <b>' + U.money(avail - amt) + '</b> بعد الحركة' : '') + cyc;
        }
      }

      /* العمولة على الحسابات البنكية بس — الخزنة والمحفظة مالهمش عمولة */
      function feeAllowed() {
        /* العمولة على الفلوس الخارجة من حساب بنكي بس — الدخل والتحصيل فلوس داخلة */
        if (d.type === 'income' || d.type === 'collect') return false;
        var fromAcc = d.type === 'transfer' || d.type === 'cardpay';
        var el = form.querySelector(fromAcc ? '#f-from' : '#f-pay');
        if (!el || !el.value) return false;
        var parts = String(el.value).split(':');
        var id = parts.length > 1 ? parts[1] : parts[0];
        var a = M.account(id);
        return !!(a && a.kind === 'bank');
      }
      /* الخانة بتظهر بس مع حساب بنكي، ولو الحساب اتغيّر لكاش الرقم بيتشال */
      function syncFee() {
        var wrap = form.querySelector('#fee-wrap');
        if (!wrap) return;
        var ok = feeAllowed();
        wrap.hidden = !ok;
        var rowEl = wrap.parentNode;
        if (rowEl && rowEl.classList) rowEl.classList.toggle('no-fee', !ok);
        var hint = form.querySelector('#fee-hint');
        if (hint) hint.hidden = !ok;
        if (!ok) {
          var f = form.querySelector('#f-fee');
          if (f) f.value = '';
          d.fee = '';
        }
        payNote();
      }

      /* بنود الشخص في السلفة — بتتحدّث في مكانها */
      function refreshLoanItem() {
        var wrap = form.querySelector('#loan-item-wrap');
        if (!wrap) return;
        var opts = loanItemOptions(d.thirdName, '');
        var sel = wrap.querySelector('#f-loan-item');
        if (sel) sel.innerHTML = opts || '<option value="">بدون بند</option>';
        wrap.hidden = false;   /* الخانة بتفضل ظاهرة عشان «＋ بند جديد» متختفيش */
        var addWrap = form.querySelector('#new-loan-item-wrap');
        if (addWrap) addWrap.hidden = true;
        d.partyItem = '';
      }

      /* خانة البند بتتحدّث في نفس مكانها — من غير إعادة رسم الصفحة ولا قفزة لفوق */
      function refreshItemField() {
        var wrap = form.querySelector('#f-cat-item-wrap');
        if (!wrap) return;
        var opts = itemOptions(d.catMain, d.catItem);
        var sel = wrap.querySelector('#f-cat-item');
        if (sel) sel.innerHTML = opts || '<option value="">بدون بند</option>';
        wrap.hidden = false;
        var addBtn = wrap.querySelector('[data-new-cat-item]');
        if (addBtn) addBtn.hidden = (!d.catMain || d.catMain === '__new');
      }

      /* الإجمالي: محسوب ومقفول، و«تعديل» بيفتحه، وأي تغيير في الكمية/السعر بيرجّعه محسوب */
      function setAmountMode(manual) {
        d.manualAmount = !!manual;
        var amtEl = form.querySelector('#f-amount');
        var unlock = form.querySelector('[data-unlock-amount]');
        var note = form.querySelector('#amount-note');
        var reset = form.querySelector('[data-reset-amount]');
        if (amtEl) { amtEl.readOnly = !manual; }
        if (unlock) unlock.hidden = !!manual;
        if (note) {
          note.innerHTML = manual
            ? '<b>مُعدّل يدويًا</b> — مش حاصل ضرب الكمية × السعر'
            : 'الكمية × السعر بيتحسبوا لوحدهم. لو المدفوع مختلف (خصم أو تقريب)، اضغط «تعديل».';
        }
        if (manual && !reset) {
          var wrap = note && note.parentNode;
          if (wrap) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'link-btn';
            b.setAttribute('data-reset-amount', '');
            b.textContent = 'رجّع المحسوب';
            wrap.appendChild(b);
          }
        } else if (!manual && reset) {
          reset.remove();
        }
      }

      function recalc() {
        var q = U.num((form.querySelector('#f-qty') || {}).value);
        var p = (form.querySelector('#f-price') || {}).value;
        var amtEl = form.querySelector('#f-amount');
        if (!amtEl) return;
        /* أي تغيير في الكمية أو السعر بيلغي التعديل اليدوي */
        if (d.manualAmount) setAmountMode(false);
        if (p !== '' && p != null) amtEl.value = Math.round(q * U.num(p) * 100) / 100;
        if (d.manualAmount === false) d.amount = amtEl.value;
        payNote();
      }

      U.on(form, 'click', '[data-unlock-amount]', function (e, el) {
        e.preventDefault();
        setAmountMode(true);
        var amtEl = form.querySelector('#f-amount');
        if (amtEl) { amtEl.focus(); if (amtEl.select) amtEl.select(); }
      });
      U.on(form, 'click', '[data-reset-amount]', function (e, el) {
        e.preventDefault();
        setAmountMode(false);
        recalc();
        var amtEl = form.querySelector('#f-amount');
        if (amtEl) amtEl.value = Math.round(U.num((form.querySelector('#f-qty') || {}).value) * U.num((form.querySelector('#f-price') || {}).value) * 100) / 100;
        d.amount = (form.querySelector('#f-amount') || {}).value || '';
        payNote();
      });

      U.on(form, 'click', '[data-new-cat-item]', function (e, el) {
        e.preventDefault();
        var w = form.querySelector('#new-cat-item-wrap');
        if (!w) return;
        w.hidden = !w.hidden;
        if (!w.hidden) { var inp = form.querySelector('#f-new-cat-item'); if (inp) inp.focus(); }
      });

      U.on(form, 'click', '[data-new-loan-item]', function (e, el) {
        e.preventDefault();
        var w = form.querySelector('#new-loan-item-wrap');
        if (!w) return;
        w.hidden = !w.hidden;
        if (!w.hidden) { var inp = form.querySelector('#f-new-loan-item'); if (inp) inp.focus(); }
      });

      U.on(form, 'click', '.seg', function (e, el) {
        capture();
        var t = el.getAttribute('data-type');
        if (t !== d.type) {
          d.type = t; d.amount = ''; d.price = '';
          d.catMain = ''; d.catItem = '';
          if (t === 'income') d.catId = (M.categories('income')[0] || {}).id || '';
          if (t === 'expense') d.catId = (M.categories('expense')[0] || {}).id || '';
        }
        App.render();
      });

      form.addEventListener('input', function (e) {
        if (e.target.id === 'f-qty' || e.target.id === 'f-price') recalc();
        if (e.target.id === 'f-amount' || e.target.id === 'f-fee') payNote();
      });

      form.addEventListener('change', function (e) {
        capture();
        if (e.target.id === 'f-cat') {
          d.catMain = e.target.value;
          d.catItem = '';
          d.catId = d.catMain === '__new' ? '__new' : d.catMain;
          var wrap = form.querySelector('#newcat-wrap');
          if (wrap) wrap.hidden = e.target.value !== '__new';
          if (e.target.value !== '__new') {
            var nc = form.querySelector('#f-newcat'); if (nc) nc.value = '';
          }
          refreshItemField();
        }
        if (e.target.id === 'f-cat-item') {
          d.catItem = e.target.value;
          d.catId = d.catItem || d.catMain || '';
        }
        if (e.target.id === 'f-pay-type') {
          var tp = e.target.value;
          var psel = form.querySelector('#f-pay');
          if (psel) {
            psel.innerHTML = VH.payOptionsOf(tp, '');
            d.pay = psel.value || '';
          }
          syncFee();
        }
        if (e.target.id === 'f-pay') syncFee();
        if (e.target.id === 'f-date') payNote();
        if (e.target.id === 'f-stmt') payNote();
        if (e.target.id === 'f-to') {
          var pcn = form.querySelector('#paycard-note');
          if (pcn) pcn.innerHTML = cardPayNoteHtml(e.target.value);
        }
        if (e.target.id === 'f-collect') {
          d.collectRef = e.target.value;
          d.collectItem = '';
          var isel = form.querySelector('#f-collect-item');
          if (isel) isel.innerHTML = collectItemOptions(d.collectRef, '');
          var amtEl2 = form.querySelector('#f-amount');
          if (amtEl2) { amtEl2.value = ''; d.amount = ''; }
        }
        if (e.target.id === 'f-collect-item') {
          d.collectItem = e.target.value;
          var rec2 = (M.receivables() || []).filter(function (r) { return r.name === d.collectRef; })[0];
          var row2 = rec2 ? (rec2.byItem || []).filter(function (i) { return (i.key || i.name) === d.collectItem; })[0] : null;
          var amtEl3 = form.querySelector('#f-amount');
          if (row2 && amtEl3) { amtEl3.value = row2.remaining; d.amount = row2.remaining; }
        }
        if (e.target.id === 'f-loan-item') { d.partyItem = e.target.value; }
        if (e.target.id === 'f-3p-name') {
          var npw = form.querySelector('#newparty-wrap');
          if (npw) npw.hidden = e.target.value !== '__new';
          refreshLoanItem();
          if (e.target.value === '__new') {
            var ni = form.querySelector('#f-3p-new');
            if (ni) setTimeout(function () { ni.focus(); }, 30);
          }
        }
        if (e.target.id === 'f-3p') {
          var tw = form.querySelector('#third-wrap');
          if (tw) {
            tw.hidden = !e.target.checked;
            if (e.target.checked) {
              var owed = form.querySelector('#f-3p-owed');
              if (owed && !owed.value) owed.value = (form.querySelector('#f-amount') || {}).value || '';
            }
          }
        }
        if (e.target.id === 'f-from') syncFee();
        if (e.target.id === 'f-to' || e.target.id === 'f-amount') payNote();
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        capture();
        save(form, d);
      });

      var cancel = form.querySelector('#cancel-edit');
      if (cancel) cancel.onclick = function () {
        M.state.editingId = null;
        M.state.draft = blankDraft();
        U.toast('تم إلغاء التعديل');
        App.render();
      };
      var reset = form.querySelector('#reset-form');
      if (reset) reset.onclick = function () {
        M.state.draft = blankDraft();
        App.render();
      };

      /* القيمة المعروضة في «الحساب» هي الحقيقة — لو النوع اتغيّر والاختيار مش موجود */
      var paySel = form.querySelector('#f-pay');
      if (paySel && paySel.value && paySel.value !== d.pay) d.pay = paySel.value;
      syncFee();
    }
  };

  function save(form, d) {
    var date = d.date || U.todayISO();
    var amount = U.num(d.amount);
    var t = null;
    var nAcc = (M.db.accounts || []).length, nCards = (M.db.cards || []).length;

    /* لو مفيش حساب/كارت: نقول السبب بوضوح بدل ما الحفظ يفشل من غير سبب مفهوم */
    if (d.type === 'expense' || d.type === 'income' || d.type === 'collect') {
      if (!nAcc && !nCards) { U.toast('مفيش حسابات لسه — اضغط «ضيف خزنة الكاش» فوق وتقدر تسجل على طول.', 'err'); return; }
    } else if (d.type === 'loan') {
      if (!nAcc && !nCards) { U.toast('مفيش حسابات ولا كروت لسه — ضيف خزنة الكاش أو كارت الأول.', 'err'); return; }
    } else if (d.type === 'transfer') {
      if (nAcc < 2) { U.toast('التحويل محتاج حسابين على الأقل — ضيف حساب تاني من صفحة الأرصدة.', 'err'); return; }
    } else if (d.type === 'cardpay') {
      if (!nAcc) { U.toast('مفيش حسابات لسه — اضغط «ضيف خزنة الكاش» فوق.', 'err'); return; }
      if (!nCards) { U.toast('مفيش كروت مسجلة — ضيف كارت من صفحة الكروت الأول.', 'err'); return; }
    }

    if (d.type === 'expense' || d.type === 'income') {
      if (amount <= 0) { U.toast('اكتب مبلغ أكبر من صفر', 'err'); return; }
      /* الصنف اختياري: لو مفيش صنف ومفيش اسم جديد، الحركة بتتحفظ بدون صنف */
      var catId = d.catId || null;
      if (catId === '__new') {
        var nm = (d.newCat || '').trim();
        if (!nm) { catId = null; }
        else {
          var parentId = d.newCatParent || null;
          var existing = M.dupIn(M.categories(d.type).filter(function (c) {
            return parentId ? c.parentId === parentId : !c.parentId;
          }), nm);
          catId = existing ? existing.id : (M.addCategory(nm, d.type, parentId) || {}).id;
        }
      }
      /* بند جديد تحت الصنف المختار */
      var newItemNm = (d.newCatItem || '').trim();
      if (newItemNm) {
        var parentMain = d.catMain && d.catMain !== '__new' ? d.catMain : (catId && M.category(catId) ? (M.category(catId).parentId || catId) : null);
        if (parentMain) {
          var dup = M.dupIn(M.childrenOf(parentMain), newItemNm);
          var madeCat = dup || M.addCategory(newItemNm, d.type, parentMain);
          if (madeCat) catId = madeCat.id;
        }
      }
      var pay = (d.pay || '').split(':');
      if (!pay[1]) { U.toast('اختار طريقة الدفع', 'err'); return; }
      t = {
        type: d.type, date: date, categoryId: catId, note: (d.note || '').trim(),
        qty: U.num(d.qty) || 1, unitPrice: U.num(d.price) || amount, amount: amount,
        payKind: pay[0] === 'card' ? 'card' : 'account',
        accountId: pay[0] === 'acc' ? pay[1] : null,
        cardId: pay[0] === 'card' ? pay[1] : null
      };
      /* «الكشف الجاي»: الحركة تفضل بتاريخها الحقيقي وتتحسب في الكشف اللي بعده.
         لو رجع «تلقائي» بنكتب null صريح — updateTxn بيدمج، فمن غير كده العلامة تفضل. */
      if (t.payKind === 'card') t.stmtNext = d.stmtNext ? true : null;
      if (d.type === 'expense' || d.type === 'income' || d.type === 'transfer') {
        var feeVal = Math.round(U.num(d.fee) * 100) / 100;
        t.fee = feeVal > 0 ? feeVal : 0;
      }
      if (d.type === 'expense' && d.third) {
        var name = (d.thirdName || '').trim();
        if (name === '__new') {
          name = (d.thirdNew || '').trim();
          if (!name) { U.toast('اكتب اسم الطرف الجديد', 'err'); return; }
          M.addParty(name);
        }
        if (!name) { U.toast('اختار الطرف التالت أو ضيف طرف جديد', 'err'); return; }
        var owed = d.thirdOwed === '' ? amount : U.num(d.thirdOwed);
        t.thirdParty = { name: name, owed: Math.min(owed, amount), collected: 0 };
        var exItem = (d.partyItem || '').trim();
        var exNew = (d.newLoanItem || '').trim();
        if (exNew) { var madeEx = M.addPartyItem(name, exNew); exItem = madeEx ? madeEx.name : exNew; }
        if (exItem) t.partyItem = exItem;
      }
    } else if (d.type === 'loan') {
      if (amount <= 0) { U.toast('اكتب المبلغ', 'err'); return; }
      var ln = (d.thirdName || '').trim();
      if (ln === '__new') {
        ln = (d.thirdNew || '').trim();
        if (!ln) { U.toast('اكتب اسم الشخص', 'err'); return; }
        M.addParty(ln);
      }
      if (!ln) { U.toast('اختار الشخص أو ضيف واحد جديد', 'err'); return; }
      var lpay = (d.pay || '').split(':');
      if (!lpay[1]) { U.toast('اختار طلعت منين', 'err'); return; }
      var loanItem = (d.partyItem || '').trim();
      var newItem = (d.newLoanItem || '').trim();
      if (newItem) {
        var made = M.addPartyItem(ln, newItem);
        loanItem = made ? made.name : newItem;
      }
      t = {
        type: 'loan', date: date, amount: amount,
        payKind: lpay[0] === 'card' ? 'card' : 'account',
        accountId: lpay[0] === 'acc' ? lpay[1] : null,
        cardId: lpay[0] === 'card' ? lpay[1] : null,
        note: (d.note || '').trim() || 'سلفة لـ ' + ln,
        thirdParty: { name: ln, owed: 0, collected: 0 }
      };
      if (loanItem) t.partyItem = loanItem;
      var lFee = Math.round(U.num(d.fee) * 100) / 100;
      t.fee = lFee > 0 ? lFee : 0;
    } else if (d.type === 'transfer') {
      if (amount <= 0) { U.toast('اكتب المبلغ', 'err'); return; }
      if (!d.from || !d.to) { U.toast('اختار الحسابين', 'err'); return; }
      if (d.from === d.to) { U.toast('الحسابين لازم يختلفوا', 'err'); return; }
      t = { type: 'transfer', date: date, amount: amount, accountId: d.from, toAccountId: d.to, note: (d.note || '').trim() || 'تحويل بين الحسابات' };
      var tFee = Math.round(U.num(d.fee) * 100) / 100;
      t.fee = tFee > 0 ? tFee : 0;
    } else if (d.type === 'cardpay') {
      if (amount <= 0) { U.toast('اكتب المبلغ', 'err'); return; }
      if (!d.from || !d.to) { U.toast('اختار الحساب والكارت', 'err'); return; }
      t = { type: 'cardpay', date: date, amount: amount, accountId: d.from, toCardId: d.to, note: (d.note || '').trim() || 'سداد كارت' };
      var cFee = Math.round(U.num(d.fee) * 100) / 100;
      t.fee = cFee > 0 ? cFee : 0;
    } else if (d.type === 'collect') {
      if (!d.collectRef) { U.toast('لازم تختار طرف', 'err'); return; }
      if (!d.collectItem) { U.toast('لازم تختار بند', 'err'); return; }
      if (amount <= 0) { U.toast('اكتب المبلغ المحصّل', 'err'); return; }
      var accParts = (d.pay || '').split(':');
      if (accParts[0] !== 'acc' || !accParts[1]) { U.toast('اختار الحساب اللي الفلوس تتحط فيه', 'err'); return; }
      var acc = accParts[1];
      var rec0 = (M.receivables() || []).filter(function (x) { return x.name === d.collectRef; })[0];
      var row0 = rec0 ? (rec0.byItem || []).filter(function (i) { return (i.key || i.name) === d.collectItem; })[0] : null;
      var base0 = row0 ? row0.remaining : (rec0 ? rec0.remaining : 0);
      var extra0 = Math.round((amount - base0) * 100) / 100;
      var doCollect = function (overOpts) {
        var res = M.collectFrom(d.collectRef, amount, acc, date, d.collectItem || '', overOpts);
        if (!res || !res.collected) { U.toast('مفيش حاجة اتحصّلت — مفيش باقي على ' + d.collectRef + '.', 'err'); return; }
        afterSave(VH.collectMsg(res), { type: 'collect', date: date }, d);
      };
      if (extra0 > 0) {
        /* مفيش خصم تلقائي من أي بند — المستخدم بيختار الزيادة تتعامل إزاي */
        VH.overChoice({ party: d.collectRef, extra: extra0, selectedKey: d.collectItem, items: (rec0 && rec0.byItem) || [] }).then(function (choice) {
          if (!choice) { U.toast('اتلغى التحصيل — مفيش حاجة اتسجلت', ''); return; }
          doCollect(choice);
        });
        return;
      }
      doCollect();
      return;
    }

    if (!t) return;

    /* تحذير قبل الحفظ: الصرف أكبر من المتاح — بننبّه مش بنمنع */
    function commit() {
      t.historical = !!d.historical;
      if (M.state.editingId) {
        var old = M.txn(M.state.editingId);
        /* updateTxn بيدمج الباتش: الحقل اللي مش موجود في الباتش بيفضل بقيمته القديمة.
           عشان كده بنكتب null صريح لما الطرف التالت أو البند يتشالوا في الفورم،
           وإلا الحركة تفضل محسوبة على الطرف وبنده بعد الحفظ. */
        if (!t.thirdParty) t.thirdParty = null;
        if (!t.partyItem) t.partyItem = null;
        /* نحافظ على المبالغ اللي اتحصّلت قبل كده */
        if (old && old.thirdParty && t.thirdParty) t.thirdParty.collected = U.num(old.thirdParty.collected);
        M.updateTxn(M.state.editingId, t);
        M.syncFee(M.txn(M.state.editingId));
        M.state.editingId = null;
        afterSave('تم حفظ التعديل', t, d);
      } else {
        M.addTxn(t);
        M.syncFee(t);
        afterSave('تم تسجيل ' + VH.TYPE_LABEL[t.type] + ' — ' + U.money(t.amount), t, d);
      }
      M.state.month = U.monthOf(date);
    }

    if (t.type === 'expense' || t.type === 'loan') {
      var onCard = t.payKind === 'card';
      var srcId = onCard ? t.cardId : t.accountId;
      var src = onCard ? M.card(srcId) : M.account(srcId);
      if (src) {
        var avail = onCard ? M.cardAvailable(srcId) : M.accountBalance(srcId);
        /* لو بنعدّل حركة قديمة، بنرجّع مبلغها للمتاح عشان ما ننبّهش غلط */
        var prev = M.state.editingId ? M.txn(M.state.editingId) : null;
        if (prev && prev.type === t.type && (onCard ? prev.cardId === srcId : prev.accountId === srcId)) avail = Math.round((avail + U.num(prev.amount)) * 100) / 100;
        var overAvail = Math.round((amount - avail) * 100) / 100;
        if (overAvail > 0) {
          U.confirm({
            title: 'المبلغ أكبر من المتاح',
            message: onCard
              ? 'المتاح في ' + src.name + ' ' + U.money(avail) + ' والمبلغ ' + U.money(amount) + ' — هتعدّي المتاح بـ' + U.money(overAvail) + '. متأكد؟'
              : 'رصيد ' + src.name + ' ' + U.money(avail) + ' والمبلغ ' + U.money(amount) + ' — ' + src.name + ' هتبقى سالب ' + U.money(overAvail) + '. متأكد؟',
            okText: 'تمام، كمّل',
            cancelText: 'أعدّل الرقم'
          }).then(function (ok) { if (ok) commit(); });
          return;
        }
      }
    }
    commit();
  }

  /* بعد الحفظ: المبالغ والكمية والوصف بس هما اللي بيتفضّوا.
     كل اختيار ليه معنى بيفضل زي ما هو — النوع والتاريخ والصنف والحساب/الكارت.
     الطرف التالت و«مستحق» وبند الطرف مش بيتورّثوا: الحركة اللي بعدها مش شرط
     تكون على نفس الطرف، ووراثتهم كانت بتخلي مصروف عادي يتحسب مديونية على الطرف. */
  function nextDraftAfterSave(d, t) {
    var next = blankDraft();
    if (d) {
      if (d.type) next.type = d.type;
      if (d.date) next.date = d.date;
      if (d.pay) next.pay = d.pay;
      if (d.from) next.from = d.from;
      if (d.to) next.to = d.to;
      next.collectRef = ''; next.collectItem = '';   /* التحصيل بيبدأ فاضي كل مرة */
      next.fee = '';                                  /* العمولة بتتكتب كل مرة */
      if (d.catId && d.catId !== '__new') next.catId = d.catId;
    }
    if (t) {
      if (t.type) next.type = t.type;
      if (t.date) next.date = t.date;
      if (t.categoryId) next.catId = t.categoryId;          /* لو كان صنف جديد، بناخد الـ id اللي اتعمل */
    }
    /* الطرف التالت و«المستحق» وبند الطرف بيبدأوا فاضيين في كل حركة جديدة */
    next.third = false;
    next.thirdName = '';
    next.partyItem = '';
    /* أي اختيار بقى مش موجود بنشيله بدل ما نفضل معلّقين عليه */
    if (next.catId && !M.category(next.catId)) next.catId = '';
    if (next.from && !M.account(next.from)) next.from = '';
    if (next.to && !(M.account(next.to) || M.card(next.to))) next.to = '';
    if (next.pay) {
      var pp = String(next.pay).split(':');
      if (!pp[1] || (pp[0] === 'acc' ? !M.account(pp[1]) : !M.card(pp[1]))) next.pay = '';
    }
    if (next.collectRef) {
      var stillOwed = M.receivables().some(function (r) {
        return r.name === next.collectRef && (r.byItem || []).some(function (i) {
          return (i.key || i.name) === next.collectItem && i.remaining > 0;
        });
      });
      if (!stillOwed) { next.collectRef = ''; next.collectItem = ''; }
    }
    return next;
  }

  function afterSave(msg, t, d) {
    M.state.draft = nextDraftAfterSave(d, t);
    M.state.editingId = null;
    U.toast(msg, 'ok');
    App.render();
  }

  /* ============================ صفحة الحركات ============================ */
  /* شريط التحديد: تحديد الكل + عدد المختار + زرار المسح (بيظهر لما فيه اختيار) */
  function selBar(n, total) {
    return '<div class="selbar">' +
      '<label class="sel-all"><input type="checkbox" id="f-selall"' + (n && n === total ? ' checked' : '') + '><span class="sel-tick"></span><span>تحديد الكل</span></label>' +
      '<span class="muted small" data-selcount>' + (n ? n + ' مختارة' : 'مفيش اختيار') + '</span>' +
      '<span style="flex:1"></span>' +
      '<button class="btn btn-sm btn-danger" data-bulk-del' + (n ? '' : ' style="display:none"') + '>' + U.icon('trash', 14) + ' امسح المختار</button>' +
      '</div>';
  }

  /* جمع الحركات في الجملة: ١ حركة واحدة، ٢ حركتين، ٣-١٠ حركات، وأكثر من كده حركة */
  function txnWord(n) {
    if (n === 1) return 'حركة واحدة';
    if (n === 2) return 'حركتين';
    if (n <= 10) return n + ' حركات';
    return n + ' حركة';
  }

  Views.transactions = {
    title: 'الحركات',
    icon: 'list',
    sub: function () { return 'كل المصاريف والدخل والتحويلات'; },

    render: function () {
      var f = M.state.txFilter;
      if (!f.kind) f.kind = 'all';
      /* النوع المختار (خزنة/بنك/محفظة/كارت) — والخانة التانية بتعرض حساباته.
         نفس الأسماء بالظبط اللي في «طريقة الدفع» في فورم الإضافة (VH.payTypes). */
      var kindTypes = VH.payTypes();
      var kindOk = f.kind === 'all' || kindTypes.some(function (t) { return t.key === f.kind; });
      if (!kindOk) f.kind = 'all';
      var curKind = f.kind;
      var all = M.inMonth(M.state.month, null, M.state.day || null);
      /* النوع المختار بيفلتر لوحده لحد ما يختار حساب معيّن */
      var list = all.filter(function (t) {
        if (f.type !== 'all' && t.type !== f.type) return false;
        if (curKind === 'card') {
          if (!t.cardId && !t.toCardId) return false;
        } else if (curKind !== 'all') {
          var ka = t.accountId ? M.account(t.accountId) : null;
          var kb = t.toAccountId ? M.account(t.toAccountId) : null;
          if (!((ka && ka.kind === curKind) || (kb && kb.kind === curKind))) return false;
        }
        if (f.src !== 'all') {
          if (f.src.indexOf('acc:') === 0 && t.accountId !== f.src.slice(4) && t.toAccountId !== f.src.slice(4)) return false;
          else if (f.src.indexOf('card:') === 0 && t.cardId !== f.src.slice(5) && t.toCardId !== f.src.slice(5)) return false;
        }
        if (f.q) {
          var q = f.q.trim();
          var hay = [t.note, VH.catOf(t), M.txnSourceName(t), t.thirdParty ? t.thirdParty.name : ''].join(' ');
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      var exp = 0, inc = 0;
      list.forEach(function (t) {
        if (t.type === 'expense') exp += M.personalAmount(t);
        if (t.type === 'income') inc += U.num(t.amount);
      });

      /* التحديد للمالك بس — العضو مش بيشوف المربعات ولا الزراير خالص */
      var canSel = M.canBulkDelete();
      if (!M.state.selTxns) M.state.selTxns = {};
      var sel = M.state.selTxns;
      var visible = {};
      list.forEach(function (t) { visible[t.id] = 1; });
      Object.keys(sel).forEach(function (id) { if (!visible[id]) delete sel[id]; });
      if (!canSel) Object.keys(sel).forEach(function (id) { delete sel[id]; });
      var selCount = Object.keys(sel).length;

      /* أسماء الأنواع من مصدر واحد: VH.TYPE_LABEL — نفس اللي بيتكتب في بادج الصف */
      var chips = [['all', 'الكل']].concat(['expense', 'income', 'loan', 'transfer', 'cardpay', 'collect'].map(function (k) { return [k, VH.TYPE_LABEL[k]]; }))
        .filter(function (c) {
          if (c[0] === 'all') return true;
          if (c[0] === 'expense') return VH.can('tx_expense');
          if (c[0] === 'income') return VH.can('tx_income');
          if (c[0] === 'loan' || c[0] === 'collect') return VH.can('tx_loan');
          return VH.can('tx_transfer');
        });

      /* ---------- شريط الفلتر: سطر واحد زي الدفتر ---------- */
      var bar = '<div class="led-logbar">' +
        '<div class="pill-tabs">' + chips.map(function (c) {
          return '<button class="chip ' + (f.type === c[0] ? 'active' : '') + '" data-ftype="' + c[0] + '">' + c[1] + '</button>';
        }).join('') + '</div>' +
        /* خانتين جنب بعض: النوع، وبعده الحساب */
        '<div class="led-2sel">' +
        '<select class="select" id="f-kind" aria-label="الحسابات والكروت">' +
          '<option value="all"' + (curKind === 'all' ? ' selected' : '') + '>الحسابات والكروت</option>' +
          kindTypes.map(function (t) {
            return '<option value="' + t.key + '"' + (curKind === t.key ? ' selected' : '') + '>' + t.label + '</option>';
          }).join('') +
        '</select>' +
        /* خانة ٢: الحساب جوه النوع ده — أو كل الحسابات */
        '<select class="select" id="f-src" aria-label="الحساب"' + (curKind === 'all' ? ' disabled' : '') + '>' +
          '<option value="all">' + (curKind === 'card' ? 'كل الكروت' : 'كل الحسابات') + '</option>' +
          (curKind === 'card'
            ? M.cardsOrdered().map(function (c) {
                return '<option value="card:' + c.id + '"' + (f.src === 'card:' + c.id ? ' selected' : '') + '>' +
                  U.esc(c.name) + (c.last4 ? ' ••' + U.esc(c.last4) : '') + ' — ' + U.money(M.cardUsed(c.id), { bare: true }) + '</option>';
              }).join('')
            : (curKind === 'all' ? '' : M.accountsOrdered().filter(function (a) { return a.kind === curKind; }).map(function (a) {
                return '<option value="acc:' + a.id + '"' + (f.src === 'acc:' + a.id ? ' selected' : '') + '>' +
                  U.esc(a.name) + (a.last4 ? ' ••' + U.esc(a.last4) : '') + ' — ' + U.money(M.accountBalance(a.id), { bare: true }) + '</option>';
              }).join(''))) +
        '</select>' +
        '</div>' +
        '<div class="search grow"><span>' + U.icon('search', 16) + '</span><input class="input" id="f-q" placeholder="دوّر على بيان أو صنف…" value="' + U.esc(f.q) + '"></div>' +
        '<span class="led-count">' + list.length + ' حركة</span>' +
        '</div>';

      /* ---------- جدول الدفتر ----------
         الترتيب بالعرض: التاريخ · الصنف · البند · طريقة الدفع · الحساب · الإجمالى
         الصنف = التصنيف الرئيسي، البند = التصنيف الفرعي (أو بند الطرف في السلف)،
         طريقة الدفع = الخزنة/بنك/محفظة/كارت (مستخرجة من الحساب أو الكارت). */
      var payTypes = VH.payTypes();
      var rows = list.map(function (t) {
        var cat = M.category(t.categoryId);
        /* التحصيل بيتسجل من غير صنف/بند — بناخدهم من الحركة اللي اتحصّلت (refTxnId) */
        var refTx = (t.type === 'collect' && t.refTxnId) ? M.txn(t.refTxnId) : null;
        if (!cat && refTx && refTx.categoryId) cat = M.category(refTx.categoryId);
        var catMain = cat ? (cat.parentId ? M.category(cat.parentId) : cat) : null;  /* الصنف */
        var catSub = (cat && cat.parentId) ? cat : null;                             /* البند */
        var srcName = M.txnSourceName(t);
        var mainName = catMain ? catMain.name : '';
        var subName = catSub ? catSub.name : (t.partyItem || (refTx && refTx.partyItem) || '');
        var payKey = VH.payTypeOf(t.payKind === 'card' ? ('card:' + t.cardId) : t.accountId);
        var payLabel = '';
        for (var pi = 0; pi < payTypes.length; pi++) { if (payTypes[pi].key === payKey) payLabel = payTypes[pi].label; }
        /* عمود الحساب: التحصيل بيتعرض باسم الحساب اللي استلم بس، مش الجملة كلها */
        var accName = (t.type === 'collect') ? ((M.account(t.accountId) || {}).name || srcName) : srcName;
        var due = M.txnCardDue(t);
        /* النوع بقى باين في أول الصف لكل حركة (مصروف/دخل/سلفة/تحصيل/تحويل/سداد) */
        var typeBadge = VH.typeBadge(t, true);
        /* وفي عمود البند بيفضل بس اللي مش نوع: المصروف المستحق بالكامل */
        var showBadge = (t.type === 'expense' && M.personalAmount(t) <= 0);
        /* عمود طريقة الدفع: اسم الحساب/الكارت، وللكارت الاسم · النوع في نفس السطر (Bank CIB · كريدت كارد) */
        var accBits = [];
        var accMain = U.esc(accName);
        if (payKey === 'card') {
          var cc = M.card(t.cardId);
          accMain += '<span class="acc-dot">·</span>' + U.esc(payLabel || 'كريدت كارد') +
            (cc && cc.last4 ? ' <span class="acc-last4">••' + U.esc(cc.last4) + '</span>' : '');
        }
        if (t.thirdParty) accBits.push(U.esc(t.thirdParty.name));
        if (t.stmtNext) accBits.push('<span class="stmt-next" title="متحوّلة لكشف الشهر الجاي — تاريخها زي ما هو">الكشف الجاي</span>');
        if (due) accBits.push('<span class="acc-due">سداد الكارت ' + U.fmtDate(due.due) + '</span>');
        var accMeta = accBits.join('<span class="acc-dot">·</span>');
        /* البيان: بيتعرض سطر صغير تحت البند لما يكون موجود — الافتراضي اللي البرنامج بيكتبه لوحده مش بيتعرض */
        var noteTxt = (t.note || '').trim();
        if (noteTxt) {
          var pn = (t.thirdParty && t.thirdParty.name) || '';
          if ((t.type === 'loan' && noteTxt === 'سلفة لـ ' + pn) ||
              (t.type === 'collect' && pn && noteTxt.indexOf('تحصيل من ' + pn) === 0) ||
              noteTxt.indexOf('زيادة تحصيل') === 0 ||
              noteTxt === 'تحويل بين الحسابات' || noteTxt === 'سداد كارت') noteTxt = '';
        }
        var day = String(t.date || '').slice(0, 10);
        var dd = day.slice(8, 10);
        var mm = U.monthLabel(day.slice(0, 7)).replace(/\s*\d{4}$/, '');
        return '<tr class="led-tx-row" data-txn="' + U.esc(t.id) + '" data-date="' + U.esc(day) + '">' +
          (canSel ? '<td class="sel-cell"><label class="sel-box" title="اختار الحركة"><input type="checkbox" data-sel="' + U.esc(t.id) + '"' + (sel[t.id] ? ' checked' : '') + '><span class="sel-tick"></span></label></td>' : '') +
          '<td class="col-date num" style="color:var(--ink-3);white-space:nowrap">' + mm + ' ' + dd + typeBadge + '</td>' +
          '<td class="col-cat" style="color:var(--ink-3)">' + U.esc(mainName || '—') + '</td>' +
          '<td class="col-sub" style="color:var(--ink-3)">' +
            (showBadge ? VH.typeBadge(t) + (subName ? ' ' : '') : '') +
            (subName ? U.esc(subName) : (noteTxt ? '' : (showBadge ? '' : '—'))) +
            (noteTxt ? (subName ? '<span class="sub-sep">|</span>' : '') + '<span class="sub-note-inline">' + U.esc(noteTxt) + '</span>' : '') + '</td>' +
          '<td class="col-acc" style="color:var(--ink-3)">' + accMain + (accMeta ? '<div class="acc-meta">' + accMeta + '</div>' : '') + '</td>' +
          '<td class="col-amt num" style="text-align:left">' + VH.signedAmount(t) + '</td>' +
          '</tr>';
      }).join('');

      var head = '<tr>' +
        (canSel ? '<th style="width:34px"></th>' : '') +
        '<th class="col-date" style="width:128px">التاريخ</th><th class="col-cat" style="width:110px">الصنف</th><th class="col-sub" style="width:240px">البند | بيان</th><th class="col-acc" style="width:230px">طريقة الدفع</th><th class="col-amt" style="width:120px;text-align:left">الإجمالى</th></tr>';

      var foot = '<div class="led-foot">' +
        '<span>مصاريف الشهر <b style="color:var(--money-out)">' + U.money(exp) + '</b></span>' +
        '<span>دخل الشهر <b style="color:var(--money-in)">' + U.money(inc) + '</b></span>' +
        '<span>الصافي <b>' + U.money(inc - exp) + '</b></span>' +
        '</div>';

      return bar +
        '<div class="led-table-wrap">' +
        (canSel && list.length ? selBar(selCount, list.length) : '') +
        (list.length
          ? '<table class="tb led-tx"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>' + foot
          : '<div class="led-empty">' + VH.empty({ icon: 'receipt', title: 'مفيش حركات مطابقة', text: VH.can('add_txn') ? 'جرّب تغيّر الفلتر أو أضف حركة جديدة.' : 'جرّب تغيّر الفلتر.', action: VH.can('add_txn') ? '<button class="btn btn-primary btn-sm" data-goto="add">＋ إضافة حركة</button>' : '' }) + '</div>') +
        '</div>';
    },

    mount: function (root) {
      var f = M.state.txFilter;
      if (!M.state.selTxns) M.state.selTxns = {};
      var sel = M.state.selTxns;

      function syncSel() {
        var n = Object.keys(sel).length;
        var cnt = root.querySelector('[data-selcount]');
        if (cnt) cnt.textContent = n ? n + ' مختارة' : 'مفيش اختيار';
        var del = root.querySelector('[data-bulk-del]');
        if (del) del.style.display = n ? '' : 'none';
        var all = root.querySelector('#f-selall');
        if (all) {
          var boxes = root.querySelectorAll('[data-sel]');
          var on = 0;
          boxes.forEach(function (b) { if (b.checked) on++; });
          all.checked = boxes.length > 0 && on === boxes.length;
          all.indeterminate = on > 0 && on < boxes.length;
        }
      }

      /* ضغطة على الصف تفتح تعديل الحركة — عشان «الكشف» يتغيّر من مكانه */
      U.on(root, 'click', 'tr.led-tx-row', function (e, el) {
        if (e.target && e.target.closest && e.target.closest('.sel-cell, input, label, button, a')) return;
        var id = el.getAttribute('data-txn');
        if (id) App.editTxn(id);
      });

      U.on(root, 'change', '[data-sel]', function (e, el) {
        var id = el.getAttribute('data-sel');
        if (el.checked) sel[id] = 1; else delete sel[id];
        var row = el.closest('.led-tx-row, .list-row');
        if (row) row.classList.toggle('is-sel', el.checked);
        syncSel();
      });

      U.on(root, 'change', '#f-selall', function (e, el) {
        var on = !!el.checked;
        root.querySelectorAll('[data-sel]').forEach(function (b) {
          b.checked = on;
          var id = b.getAttribute('data-sel');
          if (on) sel[id] = 1; else delete sel[id];
          var row = b.closest('.led-tx-row, .list-row');
          if (row) row.classList.toggle('is-sel', on);
        });
        syncSel();
      });

      U.on(root, 'click', '[data-bulk-del]', function () {
        var ids = Object.keys(sel);
        if (!ids.length) return;
        var n = ids.length;
        U.confirm({
          title: 'مسح المختار', danger: true, okText: 'امسح', cancelText: 'إلغاء',
          message: 'هتمسح ' + txnWord(n) + ' من اللي اخترته. الأرصدة هتتعدل لوحدها، ومش هينفع ترجع في الخطوة دي.'
        }).then(function (ok) {
          if (!ok) return;
          var r = M.removeTxns(ids);
          if (!r) return;
          M.state.selTxns = {};
          U.toast('اتمسح ' + txnWord(r.count), 'ok');
          App.render();
        });
      });

      U.on(root, 'click', '[data-ftype]', function (e, el) {
        f.type = el.getAttribute('data-ftype');
        M.state.selTxns = {};
        App.render();
      });
      var kindSel = root.querySelector('#f-kind');
      if (kindSel) kindSel.onchange = function () {
        f.kind = kindSel.value;
        f.src = 'all';
        M.state.selTxns = {};
        App.render();
      };
      var src = root.querySelector('#f-src');
      if (src) src.onchange = function () { f.src = src.value; M.state.selTxns = {}; App.render(); };
      var q = root.querySelector('#f-q');
      if (q) {
        var t;
        q.oninput = function () {
          clearTimeout(t);
          t = setTimeout(function () {
            f.q = q.value;
            M.state.selTxns = {};
            App.render();
            var nq = document.querySelector('#f-q');
            if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
          }, 260);
        };
      }
      U.on(root, 'click', '[data-goto]', function (e, el) { App.go(el.getAttribute('data-goto')); });
    }
  };
})();

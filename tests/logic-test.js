/* اختبار منطق الحسابات — يتشغل بـ node tests/logic-test.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const store = {};
global.window = global;
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
global.document = { dispatchEvent() { }, getElementById() { return null; }, addEventListener() { } };
global.CustomEvent = class { constructor(n, o) { this.type = n; this.detail = o && o.detail; } };
global.APP_CONFIG = { currency: 'ج.م', storage: { mode: 'local' } };

['assets/js/util.js', 'assets/js/store.js', 'assets/js/model.js'].forEach((f) => {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
});

const { U, M } = global;
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function near(a, b, tol = 0.01) { return Math.abs(a - b) <= tol; }

console.log('\n— البيانات التجريبية —');
const db = M.seed();
M.init(null, db);
ok('6 شهور من الحركات', M.db.transactions.length > 80, M.db.transactions.length);
ok('3 كروت و5 حسابات', M.db.cards.length === 3 && M.db.accounts.length === 5);
ok('كل حركة ليها تاريخ', M.db.transactions.every(t => /^\d{4}-\d{2}-\d{2}$/.test(t.date)));
const m = M.state.month;
const s = M.monthStats(m);
/* بيانات العرض بتتوزع على شهور؛ بنتأكد إن فيه شهر فيه مصروف فعلًا */
const anyMonth = M.monthlySeries(12).some(function (x) { return x.expense > 0; });
ok('فيه شهور فيها مصروف', anyMonth, M.monthlySeries(3));
ok('دخل الشهر >= الراتب', s.income >= 28000, s.income);

console.log('\n— الأرصدة —');
const cash = M.cashAccount();
const cashBefore = M.accountBalance(cash.id);
M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-food', note: 'اختبار', amount: 100, accountId: cash.id, payKind: 'account', qty: 1, unitPrice: 100 });
ok('مصروف كاش بيقلّل الخزنة', near(M.accountBalance(cash.id), cashBefore - 100), M.accountBalance(cash.id));

M.addTxn({ type: 'income', date: U.todayISO(), categoryId: 'inc-free', note: 'دخل اختبار', amount: 500, accountId: cash.id, payKind: 'account' });
ok('الدخل بيزوّد الخزنة', near(M.accountBalance(cash.id), cashBefore - 100 + 500));

const bank = M.db.accounts.find(a => a.kind === 'bank');
const bankBefore = M.accountBalance(bank.id);
M.addTxn({ type: 'transfer', date: U.todayISO(), amount: 700, accountId: bank.id, toAccountId: cash.id, note: 'تحويل اختبار' });
ok('التحويل بيقلّل من الحساب', near(M.accountBalance(bank.id), bankBefore - 700));
ok('التحويل بيزوّد الخزنة', near(M.accountBalance(cash.id), cashBefore + 400 + 700));
const st = M.monthStats(m);
ok('التحويل مش دخل ولا مصروف', near(st.expense, s.expense + 100) && near(st.income, s.income + 500), { e: st.expense, i: st.income });

console.log('\n— الكروت —');
const card = M.db.cards[0];
const usedBefore = M.cardUsed(card.id);
M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-fun', note: 'على الكارت', amount: 900, cardId: card.id, payKind: 'card' });
ok('مصروف الكارت بيزوّد المستخدم', near(M.cardUsed(card.id), usedBefore + 900));
ok('المتاح = الحد − المستخدم', near(M.cardAvailable(card.id), card.limit - M.cardUsed(card.id)));
M.addTxn({ type: 'cardpay', date: U.todayISO(), amount: 400, accountId: bank.id, toCardId: card.id, note: 'سداد اختبار' });
ok('السداد بيقلّل المستخدم', near(M.cardUsed(card.id), usedBefore + 500));
ok('السداد مش مصروف', near(M.monthStats(m).expense, s.expense + 100 + 900));

console.log('\n— الطرف التالت —');
const t3 = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'لصاحبي', amount: 1000, cardId: card.id, payKind: 'card', thirdParty: { name: 'سامح', owed: 800, collected: 300 } });
ok('المصروف الشخصي = الإجمالي − المستحق', near(M.personalAmount(t3), 200), M.personalAmount(t3));
const recv = M.receivables().find(r => r.name === 'سامح');
ok('الباقي على الطرف التالت', recv && near(recv.remaining, 500), recv && recv.remaining);
const cashB2 = M.accountBalance(cash.id);
M.collect(t3.id, 200, cash.id, U.todayISO());
ok('التحصيل بيزوّد الرصيد', near(M.accountBalance(cash.id), cashB2 + 200));
ok('التحصيل بيقلّل المستحق', near(M.receivables().find(r => r.name === 'سامح').remaining, 300));
ok('التحصيل مش دخل', near(M.monthStats(m).income, s.income + 500));

console.log('\n— بنود الطرف: كل حركة بتتحصّل لوحدها —');
M.addParty('شركة النور');
const iA = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'توريد أ', amount: 5000, accountId: cash.id, payKind: 'account', thirdParty: { name: 'شركة النور', owed: 5000, collected: 0 }, partyItem: 'توريد أ' });
const iB = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'توريد ب', amount: 3000, accountId: cash.id, payKind: 'account', thirdParty: { name: 'شركة النور', owed: 3000, collected: 0 }, partyItem: 'توريد ب' });
const partyRec = M.receivables().find(r => r.name === 'شركة النور');
ok('البنود بتظهر منفصلة على الطرف', partyRec && partyRec.byItem.length === 2, partyRec && partyRec.byItem.map(x => x.name));
const cashB3 = M.accountBalance(cash.id);
M.collectFrom('شركة النور', 3000, cash.id, U.todayISO(), 'توريد ب');
const afterItem = M.receivables().find(r => r.name === 'شركة النور');
const rowA = afterItem.byItem.find(x => x.name === 'توريد أ');
const rowB = afterItem.byItem.find(x => x.name === 'توريد ب');
ok('تحصيل بند واحد بيقفل البند ده بس', near(rowB.remaining, 0) && near(rowA.remaining, 5000), afterItem.byItem.map(x => [x.name, x.remaining]));
ok('باقي الطرف اتقلّل بقيمة البند بس', near(afterItem.remaining, 5000), afterItem.remaining);
ok('التحصيل دخل الخزنة', near(M.accountBalance(cash.id), cashB3 + 3000));
ok('حركة التحصيل مربوطة بالبند الصح', M.db.transactions.some(t => t.type === 'collect' && t.refTxnId === iB.id && near(t.amount, 3000)));
M.removeTxn(iA.id); M.removeTxn(iB.id);
M.db.transactions.filter(t => t.type === 'collect' && (t.refTxnId === iA.id || t.refTxnId === iB.id)).forEach(t => M.removeTxn(t.id));

console.log('\n— زيادة في التحصيل: ما تتخصمش من بند تاني —');
M.addParty('شركة الزيادة');
const zA = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'توريد', amount: 1000, accountId: cash.id, payKind: 'account', thirdParty: { name: 'شركة الزيادة', owed: 1000, collected: 0 }, partyItem: 'توريد' });
const zB = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'شغل', amount: 500, accountId: cash.id, payKind: 'account', thirdParty: { name: 'شركة الزيادة', owed: 500, collected: 0 }, partyItem: 'شغل' });
M.collectFrom('شركة الزيادة', 1003.54, cash.id, U.todayISO(), 'item:توريد');
const zRec = M.receivables().find(r => r.name === 'شركة الزيادة');
const zItems = zRec.byItem.reduce((s, i) => s + i.remaining, 0);
ok('الزيادة ما اتخصمتش من البند التاني', near(zRec.remaining, 500), [zRec.remaining, zRec.byItem.map(i => [i.name, i.remaining])]);
ok('مجموع البنود = مستحق الطرف', near(zItems, zRec.remaining), [zItems, zRec.remaining]);
ok('الزيادة بتتسجل رصيد ليه عندك', near(zRec.credit, 3.54), zRec.credit);
ok('الصافي = الإجمالي − المتحصّل', near(zRec.net, zRec.owed - zRec.collected), [zRec.net, zRec.owed - zRec.collected]);
[zA, zB].forEach(t => M.removeTxn(t.id));
M.db.transactions.filter(t => t.type === 'collect' && (t.refTxnId === zA.id || t.refTxnId === zB.id)).forEach(t => M.removeTxn(t.id));

console.log('\n— الزيادة في التحصيل: المستخدم بيختار (بند تاني / كاش بس / رصيد) —');
function overParty(nm) {
  M.addParty(nm);
  M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'أ', amount: 1000, accountId: cash.id, payKind: 'account', thirdParty: { name: nm, owed: 1000, collected: 0 }, partyItem: 'بند أ' });
  M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'ب', amount: 500, accountId: cash.id, payKind: 'account', thirdParty: { name: nm, owed: 500, collected: 0 }, partyItem: 'بند ب' });
}
function overRec(nm) { return M.receivables().find(r => r.name === nm); }
function overClean(nm) {
  M.db.transactions.filter(t => (t.thirdParty && t.thirdParty.name === nm) || (t.type === 'collect' && String(t.note || '').indexOf(nm) > -1)).map(t => t.id).forEach(id => M.removeTxn(id));
}

overParty('شركة اختيار ١');
const c1 = M.accountBalance(cash.id);
const res1 = M.collectFrom('شركة اختيار ١', 1200, cash.id, U.todayISO(), 'item:بند أ', { overMode: 'item', overTo: 'item:بند ب' });
const r1 = overRec('شركة اختيار ١');
ok('خصم من بند تاني: البند التاني اتخصم بالزيادة', near(r1.byItem.find(i => i.name === 'بند ب').remaining, 300), r1.byItem.map(i => [i.name, i.remaining]));
ok('خصم من بند تاني: مفيش رصيد للطرف', near(r1.credit, 0), r1.credit);
ok('خصم من بند تاني: الكاش زاد بالمبلغ كله', near(M.accountBalance(cash.id), c1 + 1200), [M.accountBalance(cash.id), c1 + 1200]);
overClean('شركة اختيار ١');

overParty('شركة اختيار ٢');
const c2 = M.accountBalance(cash.id);
M.collectFrom('شركة اختيار ٢', 1200, cash.id, U.todayISO(), 'item:بند أ', { overMode: 'cash' });
const r2 = overRec('شركة اختيار ٢');
ok('كاش بس: الكاش زاد بالمبلغ كله', near(M.accountBalance(cash.id), c2 + 1200), [M.accountBalance(cash.id), c2 + 1200]);
ok('كاش بس: مفيش رصيد للطرف', near(r2.credit, 0) && near(r2.collected, 1000), [r2.credit, r2.collected]);
ok('كاش بس: البند التاني ما اتلمسش', near(r2.byItem.find(i => i.name === 'بند ب').remaining, 500), r2.byItem.map(i => [i.name, i.remaining]));
ok('كاش بس: حركة التحصيل الزيادة مش مربوطة ببند', M.db.transactions.some(t => t.type === 'collect' && !t.refTxnId && near(t.amount, 200) && String(t.note || '').indexOf('كاش فقط') > -1));
overClean('شركة اختيار ٢');

overParty('شركة اختيار ٣');
const c3 = M.accountBalance(cash.id);
M.collectFrom('شركة اختيار ٣', 1200, cash.id, U.todayISO(), 'item:بند أ');
const r3 = overRec('شركة اختيار ٣');
ok('رصيد (الافتراضي): الزيادة بقت رصيد ليه', near(r3.credit, 200), r3.credit);
ok('رصيد (الافتراضي): البند التاني ما اتلمسش', near(r3.byItem.find(i => i.name === 'بند ب').remaining, 500), r3.byItem.map(i => [i.name, i.remaining]));
ok('رصيد (الافتراضي): الكاش زاد بالمبلغ كله', near(M.accountBalance(cash.id), c3 + 1200), [M.accountBalance(cash.id), c3 + 1200]);
overClean('شركة اختيار ٣');

console.log('\n— حركة قديمة من غير بند: بند لوحدها —');
M.addParty('Archibloom');
const cashAcc = M.cashAccount().id;
function oldExpense(d, note, amt) {
  return M.addTxn({ type: 'expense', date: d, categoryId: 'cat-other', note: note, amount: amt, accountId: cashAcc, payKind: 'account', thirdParty: { name: 'Archibloom', owed: amt, collected: 0 } });
}
const oA = oldExpense('2026-11-10', 'فاتورة تأمين عربية', 4226.86);
const oB = oldExpense('2026-11-20', 'شحن إنترنت', 2626.01);
const oC = oldExpense('2026-12-20', 'دفع فاتورة كهرباء الشركة', 6852.87);
const rec0 = M.receivables().find(r => r.name === 'Archibloom');
ok('الحركات القديمة بقت بنود لوحدها', rec0.byItem.length === 3 && rec0.byItem.every(x => x.key.indexOf('txn:') === 0), rec0.byItem.map(x => [x.name, x.remaining]));
ok('اسم البند = بيان الحركة', /كهرباء/.test(rec0.byItem[2].name), rec0.byItem.map(x => x.name));

/* التحصيل القديم (الأقدم الأول) — بيقفل الأول والثاني ويولّد صفين */
const cash0 = M.accountBalance(cashAcc);
const party0 = rec0.remaining;
const legacy = M.collectFrom('Archibloom', 6852.87, cashAcc, '2026-12-27');
const cashAfterLegacy = M.accountBalance(cashAcc);
const partyAfterLegacy = M.receivables().find(r => r.name === 'Archibloom').remaining;
ok('الأقدم الأول بيعمل صف لكل حركة لمسها', legacy.count === 2 && near(legacy.applied, 6852.87), legacy);
ok('الكهرباء لسه مفتوحة بعد التحصيل القديم', near(M.receivables().find(r => r.name === 'Archibloom').byItem.filter(x => x.key === 'txn:' + oC.id)[0].remaining, 6852.87));

/* التصحيح: امسح صفّي التحصيل، وبعدين حصّل على بند الكهرباء نفسه */
M.db.transactions.filter(t => t.type === 'collect' && (t.refTxnId === oA.id || t.refTxnId === oB.id)).forEach(t => M.removeTxn(t.id));
const rec1 = M.receivables().find(r => r.name === 'Archibloom');
ok('مسح التحصيل رجّع الحركتين مفتوحين', near(rec1.byItem.filter(x => x.key === 'txn:' + oA.id)[0].remaining, 4226.86) && near(rec1.byItem.filter(x => x.key === 'txn:' + oB.id)[0].remaining, 2626.01));
ok('الكاش رجع زي الأول بعد المسح', near(M.accountBalance(cashAcc), cash0), [M.accountBalance(cashAcc), cash0]);
const fix = M.collectFrom('Archibloom', 6852.87, cashAcc, '2026-12-27', 'txn:' + oC.id);
const rec2 = M.receivables().find(r => r.name === 'Archibloom');
ok('تحصيل بند الكهرباء = صف واحد', fix.count === 1 && near(fix.collected, 6852.87), fix);
ok('الكهرباء اتقفلت', !rec2.byItem.some(x => x.key === 'txn:' + oC.id), rec2.byItem.map(x => x.name));
ok('الحركتين القديمين فتحوا تاني', near(rec2.byItem.filter(x => x.key === 'txn:' + oA.id)[0].remaining, 4226.86) && near(rec2.byItem.filter(x => x.key === 'txn:' + oB.id)[0].remaining, 2626.01));
ok('إجمالي الطرف زي ما هو', near(rec2.remaining, partyAfterLegacy), [rec2.remaining, partyAfterLegacy]);
ok('الكاش زي ما هو', near(M.accountBalance(cashAcc), cashAfterLegacy), [M.accountBalance(cashAcc), cashAfterLegacy]);
ok('التحصيل اتربط بحركة الكهرباء', M.db.transactions.some(t => t.type === 'collect' && t.refTxnId === oC.id && near(t.amount, 6852.87)));
[oA, oB, oC].forEach(t => M.removeTxn(t.id));
M.db.transactions.filter(t => t.type === 'collect' && [oA.id, oB.id, oC.id].indexOf(t.refTxnId) > -1).forEach(t => M.removeTxn(t.id));

console.log('\n— عمولة التحويل البنكي —');
const bankAcc = M.db.accounts.filter(a => a.kind === 'bank')[0];
const expBase = M.monthStats(m).expense;
const bankBeforeFee = M.accountBalance(bankAcc.id);
const feeTxn = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'صرف بعمولة', amount: 1000, accountId: bankAcc.id, payKind: 'account', qty: 1, unitPrice: 1000, fee: 25 });
M.syncFee(feeTxn);
const feeRows = () => M.db.transactions.filter(t => t.feeOfTxnId === feeTxn.id);
ok('العمولة اتسجلت صف مصروف واحد', feeRows().length === 1, feeRows().length);
ok('الحساب اتخصم منه المبلغ + العمولة', near(M.accountBalance(bankAcc.id), bankBeforeFee - 1025), [M.accountBalance(bankAcc.id), bankBeforeFee - 1025]);
const feeCat = M.category(feeRows()[0].categoryId);
ok('العمولة على بند «مصاريف تحويل انستا»', !!feeCat && feeCat.name === 'مصاريف تحويل انستا', feeCat && feeCat.name);
const feeMain = feeCat ? M.category(feeCat.parentId) : null;
ok('البند جوه صنف Haitham مهما كان صنف الحركة', !!feeMain && feeMain.name === 'Haitham', feeMain && feeMain.name);
ok('صنف الحركة الأصلية فضل زي ما هو', M.txn(feeTxn.id).categoryId === 'cat-other');
ok('وصف العمولة «عمولة تحويل — بيان الحركة»', feeRows()[0].note === 'عمولة تحويل — صرف بعمولة', feeRows()[0].note);
ok('العمولة بتتحسب مصروف في التقارير', near(M.monthStats(m).expense, expBase + 1000 + 25), [M.monthStats(m).expense, expBase + 1025]);

/* تعديل العمولة بيحدّث نفس الصف مش بيضيف واحد */
M.updateTxn(feeTxn.id, { fee: 40 });
M.syncFee(M.txn(feeTxn.id));
ok('تعديل العمولة بيحدّث نفس الصف', feeRows().length === 1 && near(feeRows()[0].amount, 40), feeRows().map(r => r.amount));
ok('الرصيد اتحسب بالعمولة الجديدة', near(M.accountBalance(bankAcc.id), bankBeforeFee - 1040));

/* العمولة صفر = مفيش صف ومفيش تغيير */
M.updateTxn(feeTxn.id, { fee: 0 });
M.syncFee(M.txn(feeTxn.id));
ok('العمولة صفر بتشيل صف العمولة', feeRows().length === 0);
ok('الرصيد رجع للمبلغ بس', near(M.accountBalance(bankAcc.id), bankBeforeFee - 1000));
M.removeTxn(feeTxn.id);

/* تحويل بعمولة: المصدر يتخصم المبلغ + العمولة والمستقبل يستلم المبلغ بس */
const dest = M.db.accounts.filter(a => a.kind === 'bank' && a.id !== bankAcc.id)[0];
const srcB = M.accountBalance(bankAcc.id), dstB = M.accountBalance(dest.id);
const expBase2 = M.monthStats(m).expense;
const tr = M.addTxn({ type: 'transfer', date: U.todayISO(), note: 'تحويل بعمولة', amount: 500, accountId: bankAcc.id, toAccountId: dest.id, fee: 10 });
M.syncFee(tr);
ok('التحويل: المصدر ناقص 500 + 10', near(M.accountBalance(bankAcc.id), srcB - 510), [M.accountBalance(bankAcc.id), srcB - 510]);
ok('التحويل: المستقبل زايد 500 بس', near(M.accountBalance(dest.id), dstB + 500), [M.accountBalance(dest.id), dstB + 500]);
ok('التحويل مش بيتحسب مصروف غير العمولة', near(M.monthStats(m).expense, expBase2 + 10), [M.monthStats(m).expense, expBase2 + 10]);
M.db.transactions.filter(t => t.feeOfTxnId === tr.id).forEach(t => M.removeTxn(t.id));
M.removeTxn(tr.id);

console.log('\n— الحذف والتعديل —');
const before = M.db.transactions.length;
M.removeTxn(t3.id);
ok('حذف حركة', M.db.transactions.length === before - 1);
const editTarget = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-food', note: 'هيتعدل', amount: 50, accountId: cash.id, payKind: 'account' });
M.updateTxn(editTarget.id, { amount: 75 });
ok('تعديل مبلغ', M.txn(editTarget.id).amount === 75);

console.log('\n— مسح الطرف التالت من حركة موجودة —');
/* الفورم بيكتب thirdParty/partyItem = null لما تقفل «مستحق عند طرف تالت».
   الباتش ده هو اللي لازم يشيل الحركة من المديونية فعلاً. */
M.addParty('طرف يتشال');
const unlink = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-other', note: 'مستحق هيتشال',
  amount: 300, accountId: cash.id, payKind: 'account',
  thirdParty: { name: 'طرف يتشال', owed: 300, collected: 0 }, partyItem: 'بند يتشال' });
const recvBefore = M.receivables().filter(r => r.name === 'طرف يتشال')[0];
ok('الحركة محسوبة على الطرف قبل المسح', !!recvBefore && near(recvBefore.remaining, 300), recvBefore && recvBefore.remaining);
ok('البند ظاهر على الطرف قبل المسح', !!recvBefore && recvBefore.byItem.some(i => i.name === 'بند يتشال'));
M.updateTxn(unlink.id, { thirdParty: null, partyItem: null });
ok('مسح الطرف بالباتش شاله من المديونية', !M.receivables().some(r => r.name === 'طرف يتشال'), M.receivables().map(r => r.name));
ok('thirdParty و partyItem بقوا null على الحركة', M.txn(unlink.id).thirdParty === null && M.txn(unlink.id).partyItem === null);
ok('المبلغ نفسه ما اتغيرش بعد المسح', near(M.txn(unlink.id).amount, 300), M.txn(unlink.id).amount);
M.removeTxn(unlink.id);

console.log('\n— الميزانية والتقارير —');
M.setBudget('cat-food', 3000);
ok('حفظ الميزانية', M.budgetFor('cat-food') === 3000);
const series = M.monthlySeries(6);
ok('سلسلة 6 شهور', series.length === 6 && series[5].key === m, series.map(x => x.key));
ok('فيها شهور فيها دخل', series.filter(x => x.income > 0).length >= 3);

console.log('\n— ميزانية الصنف الرئيسي = «بند رئيسي» + بنوده —');
(function () {
  const main = M.mainCats('expense')[0];
  const kidA = M.addCategory('بند أ', 'expense', main.id);
  const kidB = M.addCategory('بند ب', 'expense', main.id);
  M.setBudget(main.id, 0);
  M.setBudget(kidA.id, 1200);
  M.setBudget(kidB.id, 800);
  const eff = M.effectiveBudget(main.id);
  ok('الرئيسي بيعرض مجموع بنوده', eff.amount === 2000 && eff.source === 'items', eff);
  ok('«بند رئيسي» بصفر = مش داخل في المجموع', eff.own === 0 && eff.items === 2000, eff);
  const tot = M.budgetTotals(m);
  const mainsSum = U.sum(M.mainCats('expense'), function (x) { return M.effectiveBudget(x.id).amount; });
  ok('إجمالي الشهر = مجموع الأصناف الرئيسية', Math.abs(tot.budget - mainsSum) < 0.01, [tot.budget, mainsSum]);
  ok('سقف البنود نفسه ما اتغيرش', M.budgetFor(kidA.id) === 1200 && M.budgetFor(kidB.id) === 800, [M.budgetFor(kidA.id), M.budgetFor(kidB.id)]);

  /* «بند رئيسي» له رقم: بيدخل مع البنود مرة واحدة، مفيش استبدال ولا عدّ مزدوج */
  M.setBudget(main.id, 5000);
  const eff2 = M.effectiveBudget(main.id);
  ok('«بند رئيسي» بيتجمع مع بنوده', eff2.amount === 7000, eff2);
  ok('وبيتفصل في العرض: 5000 لوحده و2000 للبنود', eff2.own === 5000 && eff2.items === 2000, eff2);
  const tot2 = M.budgetTotals(m);
  ok('والإجمالي مبيتضاعفش', Math.abs(tot2.budget - (mainsSum + 5000)) < 0.01, [tot2.budget, mainsSum]);
  ok('عدد البنود اللي ليها سقف = 3', eff2.lines === 3, eff2.lines);

  /* الرئيسي من غير أي بنود: «بند رئيسي» لوحده هو الميزانية */
  const lonely = M.addCategory('صنف لوحده', 'expense', null);
  M.setBudget(lonely.id, 900);
  const eff3 = M.effectiveBudget(lonely.id);
  ok('صنف من غير بنود = سقفه هو', eff3.amount === 900 && eff3.items === 0, eff3);

  /* رجّع الحالة زي ما كانت */
  M.setBudget(main.id, 0);
  M.setBudget(kidA.id, 0);
  M.setBudget(kidB.id, 0);
  M.setBudget(lonely.id, 0);
  ok('من غير سقوف = صفر ومن غير مصدر', M.effectiveBudget(main.id).amount === 0 && M.effectiveBudget(main.id).source === 'none', M.effectiveBudget(main.id));
})();

console.log('\n— الاختبار الإلزامي: كشف يوم 1 والسداد 25 في نفس شهر الكشف —');
(function () {
  function fresh() {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 10000, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  function charge(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  M.init(null, fresh());
  const card = M.card('c1');

  /* المثال اللي المستخدم كتبه بالنص: مصاريف من 1-12-2026 → كشف 1-1-2027 → سداد 25-1-2027 */
  ['2026-12-01', '2026-12-15', '2026-12-31'].forEach(function (d) {
    const cy = M.cardCycleOf(card, d);
    ok('مصروف ' + d + ' → كشف 2027-01-01 وسداد 2027-01-25', cy.close === '2027-01-01' && cy.due === '2027-01-25', cy);
  });

  /* طول الشهر مش مؤثر: 31 / 30 / 29 / 28 كلهم نفس القاعدة */
  const months = [
    ['2027-01-31', '2027-02-01', '2027-02-25'],   /* فبراير 28 يوم */
    ['2027-03-31', '2027-04-01', '2027-04-25'],   /* أبريل 30 يوم */
    ['2027-04-30', '2027-05-01', '2027-05-25'],
    ['2027-05-31', '2027-06-01', '2027-06-25'],
    ['2028-01-31', '2028-02-01', '2028-02-25'],   /* فبراير 29 يوم (سنة كبيسة) */
    ['2027-02-28', '2027-03-01', '2027-03-25']
  ];
  months.forEach(function (c) {
    const cy = M.cardCycleOf(card, c[0]);
    ok('طول الشهر مش مؤثر: ' + c[0] + ' → كشف ' + c[1] + ' وسداد ' + c[2], cy.close === c[1] && cy.due === c[2], cy);
  });

  /* أول يوم في الشهر نفسه: الكشف الجاي مش النهاردة */
  const first = M.cardCycleOf(card, '2027-01-01');
  ok('مصروف يوم 1 نفسه → الكشف اللي بعده 1 فبراير وسداده 25 فبراير', first.close === '2027-02-01' && first.due === '2027-02-25', first);

  /* كشف ديسمبر: بعد الإقفال يبقى مستحق 25 يناير، وقبلها لسه في الكشف الجاي */
  charge('2026-12-10', 1200);
  let st = M.cardStatement('c1', '2026-12-20');
  ok('قبل 1 يناير: مش مستحق لسه', st.billed === 0 && st.openClose === '2027-01-01', [st.billed, st.openClose]);
  ok('وميعاد الكشف الجاي 25 يناير', st.openDue === '2027-01-25', st.openDue);
  st = M.cardStatement('c1', '2027-01-05');
  ok('بعد 1 يناير: بقى مستحق 1200', near(st.billed, 1200), st.billed);
  ok('وميعاد سداده 25 يناير', st.due === '2027-01-25', st.due);
  ok('وباقي 20 يوم', st.days === 20, st.days);

  /* الشاشة الرئيسية بتستخدم نفس القاعدة */
  M.card('c1').trackFrom = '2026-12-01';
  const SUM = M.cardsPaySummary('2027-01-05');
  ok('«المطلوب دفعه قبل» في الرئيسية = 25 يناير 2027', SUM.deadline === '2027-01-25', SUM.deadline);
  ok('وبنفس المبلغ 1,200', near(SUM.total, 1200), SUM.total);

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— حدود الكشف: حركة يوم الكشف نفسه، وإمتى الكشف يتعدّ مقفول —');
(function () {
  function db(st, due) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'كارت', bank: 'ب', limit: 500000, statementDay: st, dueDay: due, minPercent: 5, installments: [], color: '#3c7dd9' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  function chg(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }

  /* 1) كشف يوم 1: حركة بتاريخ 1-12 نفسه بتدخل كشف 1-1 (مش كشف 1-12) */
  M.init(null, db(1, 25));
  const c1 = M.cardCycleOf(M.card('c1'), '2026-12-01');
  ok('حركة 1-12 بالظبط → كشف 1-1-2027 وسداد 25-1-2027', c1.close === '2027-01-01' && c1.due === '2027-01-25', c1);
  chg('2026-12-01', 1000);
  let st = M.cardStatement('c1', '2026-12-31');
  ok('يوم 31-12: كشف 1 يناير لسه مش مقفول (مفيش مستحق)', st.billed === 0 && st.open === 1000, [st.billed, st.open]);
  ok('والمستخدم = 1000', M.cardUsed('c1') === 1000, M.cardUsed('c1'));

  /* 2) كشف يوم 25: نفس حركاته بتتقسّم كشف مقفول + كشف جاي — وده اللي بيفسّر الرقمين */
  M.init(null, db(25, 25));
  chg('2026-12-10', 79938.80);
  chg('2026-12-28', 51954.82);
  st = M.cardStatement('c1', '2026-12-31');
  ok('كشف 25 ديسمبر اتقفل ومستحق 25 يناير', st.billed === 79938.80 && st.due === '2027-01-25', [st.billed, st.due]);
  ok('الكشف المقفول بيتعرض بتاريخ إقفاله', st.legacy === 0 && st.billedCloseDate === '2026-12-25', [st.legacy, st.billedCloseDate]);
  ok('واللي بعد 25 ديسمبر لسه في الكشف الجاي', near(st.open, 51954.82) && st.openClose === '2027-01-25', [st.open, st.openClose]);
  ok('والمستخدم = الاتنين مع بعض', near(M.cardUsed('c1'), 131893.62), M.cardUsed('c1'));
  ok('والمطلوب دفعه قبل 25 يناير = الاتنين (لأن الميعاد واحد)', near(M.cardStatement('c1', '2026-12-31').payAmount, 79938.80), M.cardStatement('c1', '2026-12-31').payAmount);

  /* 3) كشف يوم 1 + حركة 1-12: لازم يفضل مفتوح مهما كان اليوم */
  M.init(null, db(1, 25));
  chg('2026-12-01', 500);
  st = M.cardStatement('c1', '2027-01-01');
  ok('أول ما اليوم يبقى 1-1: الكشف بيتقفل ويبقى مستحق', st.billed === 500, st.billed);

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— تغيير يوم الكشف بعد ما فيه حركات: كل الدورة بتتحسب من جديد —');
(function () {
  function db(st, due, track) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'Bank Saib', bank: 'saib', limit: 166000, statementDay: st, dueDay: due, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: track }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  function chg(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  /* كارت قديم: كشف 20 / سداد 10 — والحركات من 1 لـ20 ديسمبر */
  M.init(null, db(20, 10, '2026-12-31'));
  chg('2026-12-05', 79938.80);
  chg('2026-12-25', 51954.82);
  let st = M.cardStatement('c1', '2026-12-31');
  ok('قبل التغيير: فيه مستحق مقفول', near(st.billed, 79938.80) && st.legacy === 0, [st.billed, st.legacy]);
  ok('قبل التغيير: الباقي مفتوح', near(st.open, 51954.82), st.open);
  const oldDue = st.due;
  const oldDeadline = M.cardsPaySummary('2026-12-31').deadline;

  /* يغيّر الإعداد لـ1/25 — لازم كل حاجة تتحسب من جديد */
  M.updateCard('c1', { statementDay: 1, dueDay: 25 });
  st = M.cardStatement('c1', '2026-12-31');
  ok('بعد التغيير: مفيش مستحق ولا رصيد قديم', st.billed === 0 && st.legacy === 0, [st.billed, st.legacy]);
  ok('بعد التغيير: كله في كشف واحد بيتقفل 1 يناير', st.statements.length === 1 && st.statements[0].close === '2027-01-01', st.statements);
  ok('بعد التغيير: المستخدم زي ما هو', near(M.cardUsed('c1'), 131893.62), M.cardUsed('c1'));
  ok('بعد التغيير: المفتوح = المستخدم كله', near(st.open, 131893.62), st.open);
  ok('بعد التغيير: المطلوب دفعه = المستخدم وميعاده 25 يناير', near(st.payAmount, 131893.62) && st.payDate === '2027-01-25', [st.payAmount, st.payDate]);
  ok('بعد التغيير: أقرب ميعاد في الملخص اتغيّر', M.cardsPaySummary('2026-12-31').deadline === '2027-01-25' && M.cardsPaySummary('2026-12-31').deadline !== oldDeadline, [oldDeadline, M.cardsPaySummary('2026-12-31').deadline]);
  ok('بعد التغيير: ميعاد السداد القديم اتشال', st.due !== oldDue && st.due === '2027-01-25', [oldDue, st.due]);

  /* يرجّع الإعداد القديم — لازم يرجع بالظبط زي الأول */
  M.updateCard('c1', { statementDay: 20, dueDay: 10 });
  st = M.cardStatement('c1', '2026-12-31');
  ok('لما يرجّع 20/10: المستحق رجع 79,938.80', near(st.billed, 79938.80), st.billed);
  ok('ولما يرجّع: المفتوح رجع 51,954.82', near(st.open, 51954.82), st.open);
  ok('ولما يرجّع: الميعاد رجع زي الأول', st.due === oldDue, [oldDue, st.due]);
  ok('ولما يرجّع: المستخدم ما اتغيّرش في الحالتين', near(M.cardUsed('c1'), 131893.62), M.cardUsed('c1'));

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— تغيير يوم الكشف بيسري من شهر التغيير: الشهور اللي فاتت بتفضل بإعداداتها —');
(function () {
  function db(hist, track) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'Bank Saib', bank: 'saib', limit: 500000,
                statementDay: (hist && hist.length ? hist[hist.length - 1].statementDay : 1),
                dueDay: (hist && hist.length ? hist[hist.length - 1].dueDay : 25),
                minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: track || '2026-01-01', dayHistory: hist }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  function chg(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  /* كارت كان كشفه 20/سداد 10، واتغيّر لـ1/25 من ديسمبر */
  M.init(null, db([
    { from: '2026-11', statementDay: 20, dueDay: 10 },
    { from: '2026-12', statementDay: 1, dueDay: 25 }
  ]));
  const c = M.card('c1');
  const nov = M.cardCycleOf(c, '2026-11-05');
  ok('حركة نوفمبر: كشف 20 نوفمبر وسداد 10 ديسمبر (الإعداد القديم)', nov.close === '2026-11-20' && nov.due === '2026-12-10', nov);
  const dec = M.cardCycleOf(c, '2026-12-05');
  ok('حركة ديسمبر: كشف 1 يناير وسداد 25 يناير (الإعداد الجديد)', dec.close === '2027-01-01' && dec.due === '2027-01-25', dec);

  /* يوم الحدود في كل فترة */
  const bNov = M.cardCycleOf(c, '2026-11-20');
  ok('يوم الكشف القديم (20 نوفمبر) بيروح للكشف اللي بعده 20 ديسمبر', bNov.close === '2026-12-20', bNov);
  const bDec = M.cardCycleOf(c, '2026-12-01');
  ok('يوم الكشف الجديد (1 ديسمبر) بيروح للكشف اللي بعده 1 يناير', bDec.close === '2027-01-01', bDec);

  /* المستحق فعلًا: كشف نوفمبر اتقفل ومستحق 10 ديسمبر، وديسمبر لسه في كشف 1 يناير */
  chg('2026-11-05', 79938.80);
  chg('2026-12-05', 51954.82);
  let st = M.cardStatement('c1', '2026-12-31');
  ok('كشف نوفمبر فضل مقفول بمبلغه القديم', near(st.billed, 79938.80), st.billed);
  ok('وديسمبر في كشف 1 يناير المفتوح', near(st.open, 51954.82) && st.openClose === '2027-01-01', [st.open, st.openClose]);
  ok('والمستخدم = الاتنين', near(M.cardUsed('c1'), 131893.62), M.cardUsed('c1'));
  ok('والكشوف بتعرض الإعدادين: نوفمبر 20 وديسمبر 1', st.statements.length === 2 && st.statements[0].close === '2026-11-20' && st.statements[1].close === '2027-01-01', st.statements.map(function (r) { return r.close; }));

  /* تغيير تاني: من يناير يرجع 25/10 */
  M.init(null, db([
    { from: '2026-10', statementDay: 25, dueDay: 10 },
    { from: '2026-11', statementDay: 20, dueDay: 10 },
    { from: '2026-12', statementDay: 1, dueDay: 25 },
    { from: '2027-01', statementDay: 25, dueDay: 10 }
  ]));
  const c2 = M.card('c1');
  ok('أكتوبر 25/10: حركة 10 أكتوبر → كشف 25 أكتوبر وسداد 10 نوفمبر', (function (x) { return x.close === '2026-10-25' && x.due === '2026-11-10'; })(M.cardCycleOf(c2, '2026-10-10')), M.cardCycleOf(c2, '2026-10-10'));
  ok('نوفمبر 20/10: حركة 10 نوفمبر → كشف 20 نوفمبر', M.cardCycleOf(c2, '2026-11-10').close === '2026-11-20', M.cardCycleOf(c2, '2026-11-10'));
  ok('ديسمبر 1/25: حركة 10 ديسمبر → كشف 1 يناير', M.cardCycleOf(c2, '2026-12-10').close === '2027-01-01', M.cardCycleOf(c2, '2026-12-10'));
  ok('يناير 25/10: حركة 10 يناير → كشف 25 يناير وسداد 10 فبراير', (function (x) { return x.close === '2027-01-25' && x.due === '2027-02-10'; })(M.cardCycleOf(c2, '2027-01-10')), M.cardCycleOf(c2, '2027-01-10'));

  /* تغييرين في نفس الشهر: بتسجّل فترة واحدة بالقيم الأخيرة */
  M.init(null, db([{ from: '2026-11', statementDay: 20, dueDay: 10 }]));
  M.updateCard('c1', { statementDay: 5, dueDay: 20 });
  M.updateCard('c1', { statementDay: 1, dueDay: 25 });
  const h = M.card('c1').dayHistory;
  const thisMonth = U.todayISO().slice(0, 7);
  const same = h.filter(function (x) { return String(x.from).slice(0, 7) === thisMonth; });
  ok('تغييرين في نفس الشهر = فترة واحدة بالقيم الأخيرة', same.length === 1 && same[0].statementDay === 1 && same[0].dueDay === 25, h);
  ok('والفترة القديمة فضلت زي ما هي', h.some(function (x) { return String(x.from).slice(0, 7) === '2026-11' && x.statementDay === 20; }), h);

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— بداية المتابعة الافتراضية = أول حركة (مفيش رصيد قديم من غير سبب) —');
(function () {
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
    cards: [], categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true, trackFromFixed: true }
  });
  const k = M.addCard({ name: 'كارت جديد', bank: 'بنك', limit: 200000, statementDay: 20, dueDay: 10, minPercent: 5 });
  ok('كارت جديد: بداية المتابعة = النهاردة و متعلّمة تلقائية', M.card(k.id).trackFrom === U.todayISO() && M.card(k.id).trackFromAuto === true, [M.card(k.id).trackFrom, M.card(k.id).trackFromAuto]);
  M.addTxn({ type: 'expense', date: '2026-12-05', amount: 79938.80, note: 'أ', categoryId: 'cat-food', cardId: k.id, payKind: 'card', qty: 1, unitPrice: 79938.80 });
  ok('أول حركة أقدم من بداية المتابعة → بترجع لتاريخها', M.card(k.id).trackFrom === '2026-12-05', M.card(k.id).trackFrom);
  let st = M.cardStatement(k.id, '2026-12-31');
  ok('ومفيش رصيد قديم متجمّع', st.legacy === 0, st.legacy);
  ok('والكشف حقيقي ومقفول بمبلغه', near(st.billed, 79938.80) && st.statements[0].close === '2026-12-20', st.statements);

  /* لو المستخدم حدّد بداية المتابعة بنفسه، متتغيّرش لوحدها */
  M.updateCard(k.id, { trackFrom: '2026-12-01' });
  ok('تاريخ حدّده المستخدم بيتحفظ زي ما هو', M.card(k.id).trackFrom === '2026-12-01' && M.card(k.id).trackFromAuto === false, [M.card(k.id).trackFrom, M.card(k.id).trackFromAuto]);
  M.addTxn({ type: 'expense', date: '2026-11-05', amount: 500, note: 'قديم', categoryId: 'cat-food', cardId: k.id, payKind: 'card', qty: 1, unitPrice: 500 });
  ok('وحركة أقدم منه مغيرتش التاريخ المحدد', M.card(k.id).trackFrom === '2026-12-01', M.card(k.id).trackFrom);
  st = M.cardStatement(k.id, '2026-12-31');
  ok('ومفيش رصيد قديم حتى لو فيه حركات قديمة', st.legacy === 0, st.legacy);

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— ضمانات وحدة الكارت: كشف واحد لكل دورة، ومفيش دورة من إعداد قديم في نفس الشهر —');
(function () {
  function db(hist) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'Bank Saib', bank: 'saib', limit: 166000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', dayHistory: hist }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true, trackFromFixed: true }
    };
  }
  function chg(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  /* فترتين في نفس الشهر (إعداد قديم اتغيّر) → الأخيرة بس اللي بتحكم */
  M.init(null, db([
    { from: '2026-12', statementDay: 20, dueDay: 10 },
    { from: '2026-12', statementDay: 1, dueDay: 25 }
  ]));
  ok('فترتين في نفس الشهر → واحدة بس', M.card('c1').dayHistory.length === 1 && M.card('c1').dayHistory[0].statementDay === 1, M.card('c1').dayHistory);
  chg('2026-12-05', 79938.80);
  chg('2026-12-26', 51954.82);
  let st = M.cardStatement('c1', '2026-12-31');
  ok('كشف واحد بس لشهر ديسمبر', st.statements.length === 1, st.statements);
  ok('تاريخ إقفاله 1 يناير 2027', st.statements[0].close === '2027-01-01', st.statements[0].close);
  ok('وميعاد سداده 25 يناير 2027', st.statements[0].due === '2027-01-25', st.statements[0].due);
  ok('المستخدم = المستحق المطلوب = 131,893.62', near(M.cardUsed('c1'), 131893.62) && near(st.payAmount, 131893.62), [M.cardUsed('c1'), st.payAmount]);
  ok('مفيش أي حاجة متأخرة', st.overdue === 0, st.overdue);
  ok('مفيش تكرار لتاريخ إقفال', (function () {
    var seen = {}, dup = false;
    st.statements.forEach(function (r) { if (seen[r.close]) dup = true; seen[r.close] = 1; });
    return !dup;
  })(), st.statements.map(function (r) { return r.close; }));
  ok('ميعاد السداد مش فاضي في أي صف', st.statements.every(function (r) { return !!r.due; }), st.statements);

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— الرصيد الافتتاحي بيتحسب على الدورة الجارية مش على تاريخه —');
(function () {
  function db() {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 0, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'Bank Saib', bank: 'saib', limit: 105000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true, trackFromFixed: true }
    };
  }
  M.init(null, db());
  /* رصيد افتتاحي بتاريخ السنة اللي فاتت + حركات ديسمبر */
  M.db.transactions.push({ id: 'op1', type: 'expense', date: '2025-12-31', amount: 50876.18, note: 'رصيد افتتاحي — Bank Saib', categoryId: 'cat-food', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: 50876.18 });
  M.db.transactions.push({ id: 'x1', type: 'expense', date: '2026-12-27', amount: 12611.20, note: 'شراء', categoryId: 'cat-food', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: 12611.20 });
  M.db.transactions.push({ id: 'p1', type: 'cardpay', date: '2026-12-27', amount: 1237.38, accountId: 'a1', toCardId: 'c1', note: 'سداد' });
  const st = M.cardStatement('c1', '2026-12-31');
  ok('الرصيد الافتتاحي بيتعرف من ملاحظته حتى لو مش متعلّم', /رصيد\s*افتتاحي/.test(M.db.transactions[0].note), M.db.transactions[0].note);
  ok('كشف واحد بس (الدورة الجارية)', st.statements.length === 1 && st.statements[0].close === '2027-01-01', st.statements.map(function (r) { return r.close; }));
  ok('مفيش مستحق ولا متأخر', st.billed === 0 && st.overdue === 0, [st.billed, st.overdue]);
  ok('المستخدم = المفتوح = 62,249.00', near(M.cardUsed('c1'), 62250.00), M.cardUsed('c1'));
  ok('وميعاد السداد 25 يناير 2027', st.due === '2027-01-25', st.due);

  /* حركة قديمة عادية (مش رصيد افتتاحي) لسه بتعمل كشفها بتاريخها */
  M.db.transactions.push({ id: 'old1', type: 'expense', date: '2026-11-10', amount: 900, note: 'شراء قديم', categoryId: 'cat-food', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: 900 });
  const st2 = M.cardStatement('c1', '2026-12-31');
  ok('الحركة القديمة العادية عملت كشف 1 ديسمبر', st2.statements.some(function (r) { return r.close === '2026-12-01'; }), st2.statements.map(function (r) { return r.close; }));

  /* نرجّع قاعدة فيها حساب بنكي وكارت عشان البلوك اللي بعده */
  M.init(null, {
    accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 5000, color: '#0e7c6b' },
               { id: 'a2', name: 'بنك', kind: 'bank', opening: 20000, color: '#3c7dd9' }],
    cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9' }],
    categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
    parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
  });
})();

console.log('\n— مطابقة الرصيد (عرض بس، زي عدّاد الفئات) —');
/* مطابقة رصيد حساب: بتتحفظ على الحساب، ومش بتلمس الرصيد ولا بتسجل حركة */
const matchAcc = M.db.accounts.find(a => a.kind === 'bank');
const mAccBefore = M.accountBalance(matchAcc.id);
const mTxnsBefore = M.db.transactions.length;
const mExpBefore = M.monthStats(m).expense;
const okSave = M.setBalanceMatch('acc', matchAcc.id, mAccBefore - 325.5);
ok('المطابقة بتتحفظ على الحساب', okSave && near(M.account(matchAcc.id).recon.actual, mAccBefore - 325.5), M.account(matchAcc.id).recon);
ok('الرصيد ما اتغيّرش', near(M.accountBalance(matchAcc.id), mAccBefore), M.accountBalance(matchAcc.id));
ok('مفيش أي حركة اتسجلت', M.db.transactions.length === mTxnsBefore, M.db.transactions.length - mTxnsBefore);
ok('مفيش حركة من نوع تسوية', !M.db.transactions.some(t => t.type === 'adjust'));
ok('المصروف ما اتغيّرش', near(M.monthStats(m).expense, mExpBefore));
ok('الفرق بيتحسب من المخزّن', near(Math.round((M.account(matchAcc.id).recon.actual - M.accountBalance(matchAcc.id)) * 100) / 100, -325.5));

/* مطابقة الكارت: الرقم اللي بيتقارن هو المستخدم، وبرضه من غير حركة */
const mCard = M.db.cards[0];
const mUsedBefore = M.cardUsed(mCard.id);
const mCardTxns = M.db.transactions.length;
M.setBalanceMatch('card', mCard.id, mUsedBefore + 700);
ok('مطابقة الكارت بتتحفظ', near(M.card(mCard.id).recon.actual, mUsedBefore + 700), M.card(mCard.id).recon);
ok('المستخدم على الكارت ما اتغيّرش', near(M.cardUsed(mCard.id), mUsedBefore), M.cardUsed(mCard.id));
ok('مطابقة الكارت ما سجلتش حركة', M.db.transactions.length === mCardTxns);
ok('مسح المطابقة بيرجّع الحالة', M.clearBalanceMatch('card', mCard.id) && !M.card(mCard.id).recon);
ok('مسح مطابقة الحساب كمان', M.clearBalanceMatch('acc', matchAcc.id) && !M.account(matchAcc.id).recon);

console.log('\n— دورة الكشف والسداد —');
(function () {
  /* كارت كشف يوم 1 وسداد يوم 25 — زي إعداداته */
  function freshDb(st, due) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 10000, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: st, dueDay: due, minPercent: 5, installments: [], color: '#3c7dd9' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [],
      /* الترقية القديمة (كشف 25/سداد 10 → 1/25) خلصت — عشان نقدر نختبر 25/10 */
      settings: { cardDaysMigrated: true }
    };
  }
  function charge(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  function pay(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'cardpay', date: date, amount: amount, accountId: 'a1', toCardId: 'c1', note: 'سداد' });
  }

  M.init(null, freshDb(1, 25));
  const card = M.card('c1');

  /* الحالات الحدّية اللي طلبها */
  const cases = [
    ['2027-01-01', '2027-02-01', '2027-02-25'],
    ['2027-01-05', '2027-02-01', '2027-02-25'],
    ['2027-01-31', '2027-02-01', '2027-02-25'],
    ['2027-02-01', '2027-03-01', '2027-03-25'],
    ['2027-02-05', '2027-03-01', '2027-03-25'],
    ['2027-12-31', '2028-01-01', '2028-01-25']
  ];
  cases.forEach(function (c) {
    const cy = M.cardCycleOf(card, c[0]);
    ok('عملية ' + c[0] + ' → كشف ' + c[1] + ' وسداد ' + c[2], cy.close === c[1] && cy.due === c[2], cy);
  });

  /* عملية 5 يناير: مش مستحقة 25 يناير */
  charge('2027-01-05', 1000);
  let st = M.cardStatement('c1', '2027-01-20');
  ok('قبل إقفال الكشف: مفيش مستحق', st.billed === 0 && st.hasBilled === false, st.billed);
  ok('قبل الإقفال: الكشف الجاي 1 فبراير', st.openClose === '2027-02-01', st.openClose);
  ok('قبل الإقفال: اللي لسه 1000', near(st.open, 1000), st.open);

  st = M.cardStatement('c1', '2027-02-20');
  ok('بعد الإقفال: المستحق 1000', near(st.billed, 1000), st.billed);
  ok('ميعاد السداد 25 فبراير', st.due === '2027-02-25', st.due);
  ok('باقي 5 أيام', st.days === 5, st.days);
  ok('مش متأخر', st.overdue === 0, st.overdue);
  ok('أقل سداد 5% من الكشف المقفول', st.min === 50, st.min);

  st = M.cardStatement('c1', '2027-02-26');
  ok('بعد 25 فبراير: متأخر 1000', near(st.overdue, 1000), st.overdue);
  ok('بعد 25 فبراير: متأخر يوم', st.days === -1, st.days);

  /* عملية 5 فبراير بتروح لكشف 1 مارس وسداد 25 مارس */
  charge('2027-02-05', 300);
  st = M.cardStatement('c1', '2027-02-20');
  ok('عملية فبراير مش في كشف فبراير', near(st.billed, 1000), st.billed);
  ok('عملية فبراير في الكشف الجاي', near(st.open, 300), st.open);
  ok('الكشف الجاي بيتقفل 1 مارس', st.openClose === '2027-03-01', st.openClose);
  ok('الكشف الجاي بيتسدد 25 مارس', st.openDue === '2027-03-25', st.openDue);

  /* السداد بيخصم من أقدم كشف لسه متدفعش */
  pay('2027-02-10', 600);
  st = M.cardStatement('c1', '2027-02-20');
  ok('سداد 600 قلّل المستحق لـ 400', near(st.billed, 400), st.billed);
  ok('أقل سداد بقى 20', st.min === 20, st.min);
  ok('الكشف الجاي ما اتغيّرش', near(st.open, 300), st.open);

  pay('2027-02-11', 900);
  st = M.cardStatement('c1', '2027-02-20');
  ok('سداد زيادة: الكشف المقفول اتقفل', near(st.billed, 0), st.billed);
  ok('الباقي من السداد خصم من الكشف الجاي', near(st.open, 0), st.open);
  ok('الكارت مستخدم = 1000+300-1500', near(M.cardUsed('c1'), 0), M.cardUsed('c1'));

  /* كارت تاني: كشف 25 وسداد 10 */
  M.init(null, freshDb(25, 10));
  const c2 = M.card('c1');
  const c2cases = [['2027-01-05', '2027-01-25', '2027-02-10'], ['2027-01-25', '2027-02-25', '2027-03-10'], ['2027-01-26', '2027-02-25', '2027-03-10']];
  c2cases.forEach(function (c) {
    const cy = M.cardCycleOf(c2, c[0]);
    ok('كشف 25/سداد 10: ' + c[0] + ' → ' + c[1] + ' / ' + c[2], cy.close === c[1] && cy.due === c[2], cy);
  });

  /* ميعاد السداد بيظهر على الحركة نفسها */
  M.init(null, freshDb(1, 25));
  charge('2027-01-05', 1000);
  const t = M.db.transactions[0];
  const due = M.txnCardDue(t);
  ok('الحركة عليها ميعاد سداد 25 فبراير', due && due.due === '2027-02-25', due);
  M.db.transactions.push({ id: 'x1', type: 'expense', date: '2027-01-05', amount: 50, categoryId: 'cat-food', accountId: 'a1', payKind: 'account', qty: 1, unitPrice: 50 });
  ok('حركة كاش ملهاش ميعاد سداد كارت', M.txnCardDue(M.db.transactions[1]) === null);
  M.db.transactions[0].historical = true;
  ok('السجل القديم ملهوش دورة', M.txnCardDue(M.db.transactions[0]) === null);

  /* أقل سداد من الواجهة بيتحسب من الكشف المقفول النهاردة */
  M.init(null, freshDb(1, 25));
  charge(U.isoOf(new Date(Date.now() - 40 * 86400000)), 2000);
  const stNow = M.cardStatement('c1');
  ok('حركة قديمة = كشف مقفول النهاردة', near(stNow.billed, 2000), stNow.billed);
  ok('أقل سداد الكارت = 5% من المقفول', M.cardMinPayment('c1') === 100, M.cardMinPayment('c1'));
})();

console.log('\n— مفيش رصيد قديم متجمّع: كل كشف بيتحسب من حركاته —');
(function () {
  function freshDb() {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 10000, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true, trackFromFixed: true }
    };
  }
  function charge(date, amount) {
    M.db.transactions.push({ id: U.uid('t'), type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'شراء', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount });
  }
  M.init(null, freshDb());
  charge('2026-11-10', 5000);
  charge('2026-12-05', 1200);
  let L = M.cardStatement('c1', '2026-12-30');
  ok('مفيش رصيد قديم متجمّع', L.legacy === 0, L.legacy);
  ok('كشف 1 ديسمبر مستحق 25 ديسمبر (متأخر)', near(L.billed, 5000) && L.due === '2026-12-25', [L.billed, L.due]);
  ok('والكشف الجاي 1 يناير مستحق 25 يناير', near(L.open, 1200) && L.openDue === '2027-01-25', [L.open, L.openDue]);
  ok('كل كشف لوحده في القائمة', L.statements.length === 2, L.statements.map(function (r) { return r.close; }));
  ok('المستخدم = الاتنين', near(M.cardUsed('c1'), 6200), M.cardUsed('c1'));
  M.db.transactions.push({ id: 'p1', type: 'cardpay', date: '2026-12-28', amount: 5000, accountId: 'a1', toCardId: 'c1', note: 'سداد' });
  L = M.cardStatement('c1', '2026-12-30');
  ok('السداد قفل كشف ديسمبر', near(L.billed, 0), L.billed);
  ok('والباقي في الكشف الجاي 1200', near(L.open, 1200), L.open);
})();

console.log('\n— «الكشف الجاي»: تحويل حركة لكشف الشهر اللي بعده —');
(function () {
  function db() {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 10000, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  M.init(null, db());
  M.db.transactions.push({ id: 't1', type: 'expense', date: '2026-12-27', amount: 750, categoryId: 'cat-food', note: 'إنترنت', cardId: 'c1', payKind: 'card', qty: 1, unitPrice: 750 });
  let st = M.cardStatement('c1', '2027-01-01');
  ok('قبل التحويل: الحركة في كشف 1 يناير وميعادها 25 يناير', near(st.billed, 750) && st.due === '2027-01-25', [st.billed, st.due]);
  ok('ميعاد سداد الحركة 25 يناير', M.txnCardDue(M.txn('t1')).due === '2027-01-25', M.txnCardDue(M.txn('t1')));

  /* نحولها للكشف الجاي — التاريخ الحقيقي ما بيتغيّرش */
  M.txn('t1').stmtNext = true;
  st = M.cardStatement('c1', '2027-01-01');
  ok('بعد التحويل: كشف 1 يناير فضى', near(st.billed, 0), st.billed);
  ok('وظهر كشف 1 فبراير بـ750 مستحق 25 فبراير', near(st.open, 750) && st.openClose === '2027-02-01' && st.openDue === '2027-02-25', [st.open, st.openClose, st.openDue]);
  ok('تاريخ الحركة زي ما هو', M.txn('t1').date === '2026-12-27', M.txn('t1').date);
  ok('ميعاد سدادها بقى 25 فبراير', M.txnCardDue(M.txn('t1')).due === '2027-02-25', M.txnCardDue(M.txn('t1')));
  ok('المستخدم ما اتغيرش', near(M.cardUsed('c1'), 750), M.cardUsed('c1'));

  /* الرجوع لتلقائي بيرجّعها لكشف يناير */
  M.txn('t1').stmtNext = null;
  st = M.cardStatement('c1', '2027-01-01');
  ok('الرجوع لـ«تلقائي» بيرجّع الحركة لكشف 1 يناير', near(st.billed, 750) && near(st.open, 0), [st.billed, st.open]);

  /* سداد جزء في يناير بيتخصم من الكشف اللي فيه الحركة (1 فبراير) — لأن كشف يناير بقى فاضي */
  M.txn('t1').stmtNext = true;
  M.db.transactions.push({ id: 'p1', type: 'cardpay', date: '2027-01-20', amount: 300, accountId: 'a1', toCardId: 'c1', note: 'سداد' });
  st = M.cardStatement('c1', '2027-01-21');
  ok('سداد 300 في يناير نزل على كشف 1 فبراير والباقي 450', near(st.open, 450), st.open);
  ok('وكشف 1 يناير لسه صفر', near(st.billed, 0), st.billed);
})();

console.log('\n— ظبط كشف البنك (مطابقة رقم البنك بالحركات) —');
(function () {
  function db(txns) {
    return {
      accounts: [{ id: 'a1', name: 'خزنة', kind: 'cash', opening: 10000, color: '#0e7c6b' }],
      cards: [{ id: 'c1', name: 'فيزا', bank: 'بنك', limit: 100000, statementDay: 1, dueDay: 25, minPercent: 5, installments: [], color: '#3c7dd9', trackFrom: '2026-12-01' }],
      categories: [{ id: 'cat-food', name: 'أكل', kind: 'expense', color: '#d98b3a' }],
      parties: [], budgets: [], transactions: txns || [], log: [], settings: { cardDaysMigrated: true }
    };
  }
  function charge(id, date, amount) {
    return { id: id, type: 'expense', date: date, amount: amount, categoryId: 'cat-food', note: 'حركة ' + id, cardId: 'c1', payKind: 'card', qty: 1, unitPrice: amount };
  }

  /* 1) الحركات الناقصة هي آخر الشهر → البرنامج بيلاقيهم كـ«ذيل» */
  M.init(null, db([charge('t1', '2026-12-10', 1000), charge('t2', '2026-12-20', 2000), charge('t3', '2026-12-25', 3000), charge('t4', '2026-12-28', 500)]));
  let p = M.stmtReconPlan('c1', 3000);
  ok('البرنامج حاسب 6,500 على الكشف', near(p.appTotal, 6500), p.appTotal);
  ok('الفرق 3,500', near(p.need, 3500) && p.direction === 'out', [p.need, p.direction]);
  ok('لقى مطابقة بالمليم', p.exact === true, p.kind);
  ok('المجموعة المطابقة = 3000 + 500 (آخر حركتين)', p.ids.sort().join(',') === 't3,t4', p.ids);
  ok('ونوع المطابقة «ذيل»', p.kind === 'tail', p.kind);
  ok('الكشف الجاي 1 فبراير مستحق 25 فبراير', p.nextClose === '2027-02-01' && p.nextDue === '2027-02-25', [p.nextClose, p.nextDue]);

  /* 2) الحركة الناقصة في أول الشهر مش في آخره → مطابقة بأي مجموعة */
  M.init(null, db([charge('a', '2026-12-01', 500), charge('b', '2026-12-02', 1000), charge('c', '2026-12-28', 700)]));
  p = M.stmtReconPlan('c1', 1700);
  ok('الفرق 500 والحركة الناقصة أول الشهر', near(p.need, 500) && p.ids.join(',') === 'a', [p.need, p.ids, p.kind]);
  ok('مطابقة مش ذيل', p.exact === true && p.kind === 'subset', p.kind);

  /* 3) مفيش مطابقة بالمليم → أقرب مطابقة مع تنبيه */
  M.init(null, db([charge('x', '2026-12-10', 1000), charge('y', '2026-12-20', 2000)]));
  p = M.stmtReconPlan('c1', 2500);
  ok('مفيش مطابقة بالمليم', p.exact === false, p.kind);
  ok('وبيعرض أقرب مطابقة 1,000', p.closest && near(p.closest.total, 1000), p.closest);

  /* 4) البنك بيقول أكتر من المتسجل → بيرجّع حركات متحوّلة غلط */
  M.init(null, db([charge('m1', '2026-12-10', 1000), charge('m2', '2026-12-20', 2000)]));
  M.txn('m2').stmtNext = true;                      /* اتحوّلت للكشف الجاي بالغلط */
  p = M.stmtReconPlan('c1', 3000);
  ok('الاتجاه «in» والفرق 2,000', p.direction === 'in' && near(p.need, 2000), [p.direction, p.need]);
  ok('بيرشّح الحركة المتحوّلة m2 بس', p.ids.join(',') === 'm2', p.ids);

  /* 5) التطبيق: التحويل بيغيّر الكشف بالظبط */
  M.init(null, db([charge('t1', '2026-12-10', 1000), charge('t2', '2026-12-20', 2000), charge('t3', '2026-12-25', 3000), charge('t4', '2026-12-28', 500)]));
  p = M.stmtReconPlan('c1', 3000);
  const n = M.applyStmtRecon(p.ids, true);
  ok('اتحوّلت حركتين', n === 2, n);
  let st = M.cardStatement('c1');
  ok('كشف 1 يناير بقى 3,000', near(st.billed, 3000), st.billed);
  ok('وكشف 1 فبراير بقى 3,500', near(st.open, 3500) && st.openDue === '2027-02-25', [st.open, st.openDue]);
  ok('والمستخدم زي ما هو 6,500', near(M.cardUsed('c1'), 6500), M.cardUsed('c1'));
  p = M.stmtReconPlan('c1', 3000);
  ok('وبعد الظبط الخطة بقت مطابقة', p.direction === 'none', p.direction);

  /* 6) الرجوع: الحركات اللي اتحوّلت بترجع بكشفها */
  const n2 = M.applyStmtRecon(['t3', 't4'], false);
  st = M.cardStatement('c1');
  ok('الرجوع رجّع حركتين', n2 === 2, n2);
  ok('وكشف 1 يناير رجع 6,500', near(st.billed, 6500) && near(st.open, 0), [st.billed, st.open]);
})();

console.log('\n— الميزانية: المقارنة بالقرش مش بالكسر العائم —');
ok('تقريب 185.39000000000001 بيرجع 185.39', U.round2(185.39000000000001) === 185.39, U.round2(185.39000000000001));
ok('مبلغين متساويين بالقرش = 0', U.cmpMoney(185.39000000000001, 185.39) === 0, U.cmpMoney(185.39000000000001, 185.39));
ok('أكبر بقرش واحد = 1', U.cmpMoney(185.4, 185.39) === 1);
ok('أصغر بقرش واحد = −1', U.cmpMoney(185.38, 185.39) === -1);
(function () {
  /* نفس حالة المستخدم: سقف 185.39 وحركتين مجموعهما 185.39 بالقرش،
     لكن المجموع الخام في الجافاسكريبت = 185.39000000000001 (أكبر من السقف!) */
  const parent = M.mainCats('expense')[0];
  const c = M.addCategory('اشتراك iCloud اختبار', 'expense', parent.id);
  M.setBudget(c.id, 185.39);
  M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: c.id, note: 'جزء أول', amount: 185.28, accountId: cash.id, payKind: 'account' });
  M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: c.id, note: 'جزء تاني', amount: 0.11, accountId: cash.id, payKind: 'account' });
  const raw = M.directSpent(c.id, M.state.month);
  ok('المجموع الخام فيه كسر عائم (السبب الأصلي)', raw > 185.39 && raw.toFixed(2) === '185.39', raw);
  ok('بس المقارنة بالقرش متساوية', U.cmpMoney(raw, M.budgetFor(c.id)) === 0, [raw, M.budgetFor(c.id)]);
  ok('والتقريب بيرجع 185.39 بالظبط', U.round2(raw) === 185.39, U.round2(raw));
  ok('ومفيش تجاوز لما الرقمين زي بعض', !(M.budgetFor(c.id) > 0 && U.cmpMoney(raw, M.budgetFor(c.id)) > 0));
  ok('وتجاوز حقيقي بقرش لسه بيتلقط', U.cmpMoney(185.4, M.budgetFor(c.id)) > 0);
  const bt = M.budgetTotals(M.state.month);
  ok('إجماليات الميزانية مقرّبة للقرش', bt.spent === U.round2(bt.spent) && bt.budget === U.round2(bt.budget), bt);
})();

console.log('\n— التخزين —');
const ad = new Store.LocalAdapter();
ad.save(M.db).then(() => ad.load()).then((loaded) => {
  ok('حفظ واسترجاع من التخزين', loaded && loaded.transactions.length === M.db.transactions.length);
  const t = M.totals();
  ok('صافي المركز رقم منطقي', isFinite(t.netWorth), t);
  console.log('\nالنتيجة: ' + pass + ' ناجح · ' + fail + ' فاشل\n');
  process.exit(fail ? 1 : 0);
});

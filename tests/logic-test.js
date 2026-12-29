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
ok('مصروف الشهر > 0', s.expense > 0, s.expense);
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

console.log('\n— التخزين —');
const ad = new Store.LocalAdapter();
ad.save(M.db).then(() => ad.load()).then((loaded) => {
  ok('حفظ واسترجاع من التخزين', loaded && loaded.transactions.length === M.db.transactions.length);
  const t = M.totals();
  ok('صافي المركز رقم منطقي', isFinite(t.netWorth), t);
  console.log('\nالنتيجة: ' + pass + ' ناجح · ' + fail + ' فاشل\n');
  process.exit(fail ? 1 : 0);
});

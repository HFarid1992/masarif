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

console.log('\n— الحذف والتعديل —');
const before = M.db.transactions.length;
M.removeTxn(t3.id);
ok('حذف حركة', M.db.transactions.length === before - 1);
const editTarget = M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: 'cat-food', note: 'هيتعدل', amount: 50, accountId: cash.id, payKind: 'account' });
M.updateTxn(editTarget.id, { amount: 75 });
ok('تعديل مبلغ', M.txn(editTarget.id).amount === 75);

console.log('\n— الميزانية والتقارير —');
M.setBudget('cat-food', 3000);
ok('حفظ الميزانية', M.budgetFor('cat-food') === 3000);
const series = M.monthlySeries(6);
ok('سلسلة 6 شهور', series.length === 6 && series[5].key === m, series.map(x => x.key));
ok('فيها شهور فيها دخل', series.filter(x => x.income > 0).length >= 3);

console.log('\n— التخزين —');
const ad = new Store.LocalAdapter();
ad.save(M.db).then(() => ad.load()).then((loaded) => {
  ok('حفظ واسترجاع من التخزين', loaded && loaded.transactions.length === M.db.transactions.length);
  const t = M.totals();
  ok('صافي المركز رقم منطقي', isFinite(t.netWorth), t);
  console.log('\nالنتيجة: ' + pass + ' ناجح · ' + fail + ' فاشل\n');
  process.exit(fail ? 1 : 0);
});

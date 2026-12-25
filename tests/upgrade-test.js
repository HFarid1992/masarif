/* اختبار الترقية: يفتح نسخة قديمة من التطبيق، يدخل بيانات، وبعدين يفتح النسخة الجديدة
   على نفس الـ origin ويتأكد إن كل البيانات (الحركات، الأرصدة، الأصناف، الأطراف) سليمة.

   الاستخدام:
   node tests/upgrade-test.js http://127.0.0.1:9252 http://localhost:8124
   (لازم يكون فيه /old = النسخة القديمة و /new = النسخة الجديدة على نفس السيرفر)
*/
const CDP = process.argv[2] || 'http://127.0.0.1:9252';
const BASE = process.argv[3] || 'http://localhost:8124';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const list = await (await fetch(CDP + '/json/list')).json();
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
  };
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  await send('Runtime.enable');
  const ev = async (expr, awaitPromise) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: !!awaitPromise, returnByValue: true });
    return r.result.result ? r.result.result.value : null;
  };

  const results = [];
  const check = (name, ok, extra) => results.push({ name, ok: !!ok, extra });

  /* ---------- 1) النسخة القديمة: بيانات حقيقية ---------- */
  await send('Page.navigate', { url: BASE + '/old/index.html' });
  await sleep(1800);
  await ev("try{localStorage.clear();}catch(e){}");
  await send('Page.reload');
  await sleep(1600);

  const oldData = await ev(`(function(){
    var cash = M.cashAccount();
    M.updateAccount(cash.id, { name: 'خزنة البيت', opening: 2000 });
    var bank = M.addAccount({ name: 'حساب الأهلي', bank: 'البنك الأهلي المصري', kind: 'bank', opening: 15000 });
    var card = M.addCard({ name: 'فيزا الأهلي', bank: 'البنك الأهلي المصري', limit: 30000, statementDay: 25, dueDay: 10, minPercent: 5 });
    var cat = M.categories('expense')[0];
    M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: cat.id, note: 'سوبر ماركت', amount: 450, qty: 1, unitPrice: 450, accountId: cash.id, payKind: 'account' });
    M.addTxn({ type: 'income', date: U.todayISO(), categoryId: M.categories('income')[0].id, note: 'راتب', amount: 12000, accountId: bank.id, payKind: 'account' });
    M.addTxn({ type: 'expense', date: U.todayISO(), categoryId: cat.id, note: 'تليفون لصاحبي سامح', amount: 3000, qty: 1, unitPrice: 3000, cardId: card.id, payKind: 'card', thirdParty: { name: 'سامح', owed: 3000, collected: 500 } });
    M.addTxn({ type: 'transfer', date: U.todayISO(), amount: 1000, accountId: bank.id, toAccountId: cash.id, note: 'سحب كاش' });
    M.addTxn({ type: 'cardpay', date: U.todayISO(), amount: 700, accountId: bank.id, toCardId: card.id, note: 'سداد' });
    M.setBudget(cat.id, 3000);
    return new Promise(function(res){
      M.saveNow().then(function(){
        setTimeout(function(){
          res(JSON.stringify({
            raw: localStorage.getItem('masarif.db.v1') ? localStorage.getItem('masarif.db.v1').length : 0,
            txns: M.db.transactions.length,
            cats: M.db.categories.length,
            accounts: M.db.accounts.map(function(a){return [a.name, M.accountBalance(a.id)];}),
            cash: M.accountBalance(cash.id), bank: M.accountBalance(bank.id),
            cardUsed: M.cardUsed(card.id),
            receivable: M.receivables().length ? M.receivables()[0].remaining : null,
            monthExpense: M.monthStats(M.state.month).expense,
            monthIncome: M.monthStats(M.state.month).income,
            hasParties: Array.isArray(M.db.parties)
          }));
        }, 400);
      });
    });
  })()`, true);
  let o = {};
  try { o = JSON.parse(oldData); } catch (e) { o = {}; }
  check('النسخة القديمة سجلت بيانات', o.txns === 5, o.txns);
  check('النسخة القديمة محفوظة في masarif.db.v1', o.raw > 100, o.raw);

  /* ---------- 2) النسخة الجديدة على نفس البيانات ---------- */
  await send('Page.navigate', { url: BASE + '/new/index.html' });
  await sleep(1900);

  const newData = await ev(`(function(){
    var cash = M.db.accounts.filter(function(a){return a.kind==='cash';})[0];
    var bank = M.db.accounts.filter(function(a){return a.kind==='bank';})[0];
    var card = M.db.cards[0];
    return JSON.stringify({
      txns: M.db.transactions.length,
      cats: M.db.categories.length,
      accounts: M.db.accounts.map(function(a){return [a.name, M.accountBalance(a.id)];}),
      cash: cash ? M.accountBalance(cash.id) : null,
      bank: bank ? M.accountBalance(bank.id) : null,
      cardUsed: card ? M.cardUsed(card.id) : null,
      receivable: M.receivables().length ? M.receivables()[0].remaining : null,
      monthExpense: M.monthStats(M.state.month).expense,
      monthIncome: M.monthStats(M.state.month).income,
      parties: (M.db.parties||[]).map(function(p){return p.name;}),
      partyNames: M.partyNames(),
      budget: M.budgetFor(M.categories('expense')[0].id),
      renderOk: document.querySelectorAll('.kpi').length > 0,
      version: M.db.version
    });
  })()`, false);
  let n = {};
  try { n = JSON.parse(newData); } catch (e) { n = {}; }

  check('عدد الحركات زي ما هو', n.txns === o.txns, [o.txns, n.txns]);
  check('الأصناف زي ما هي', n.cats === o.cats, [o.cats, n.cats]);
  check('أسماء الحسابات زي ما هي', JSON.stringify(n.accounts) === JSON.stringify(o.accounts), [o.accounts, n.accounts]);
  check('رصيد الخزنة زي ما هو', Math.abs(n.cash - o.cash) < 0.01, [o.cash, n.cash]);
  check('رصيد البنك زي ما هو', Math.abs(n.bank - o.bank) < 0.01, [o.bank, n.bank]);
  check('المستخدم على الكارت زي ما هو', Math.abs(n.cardUsed - o.cardUsed) < 0.01, [o.cardUsed, n.cardUsed]);
  check('المستحق عند الطرف التالت زي ما هو', Math.abs(n.receivable - o.receivable) < 0.01, [o.receivable, n.receivable]);
  check('مصروف الشهر زي ما هو', Math.abs(n.monthExpense - o.monthExpense) < 0.01, [o.monthExpense, n.monthExpense]);
  check('دخل الشهر زي ما هو', Math.abs(n.monthIncome - o.monthIncome) < 0.01, [o.monthIncome, n.monthIncome]);
  check('الميزانية محفوظة', n.budget === 3000, n.budget);
  check('اسم الطرف القديم بقى في قائمة الأطراف', (n.partyNames || []).indexOf('سامح') > -1, n.partyNames);
  check('الصفحة اترسمت من غير أخطاء', n.renderOk === true, n.renderOk);
  check('مفيش أخطاء جافاسكريبت', errors.length === 0, errors);

  /* ---------- 3) إضافة طرف جديد وحفظه على البيانات القديمة ---------- */
  const addParty = await ev(`(function(){
    M.addParty('محمود');
    return new Promise(function(res){
      M.saveNow().then(function(){
        setTimeout(function(){
          var raw = JSON.parse(localStorage.getItem('masarif.db.v1'));
          res(JSON.stringify({ parties: raw.parties.map(function(p){return p.name;}), txns: raw.transactions.length }));
        }, 300);
      });
    });
  })()`, true);
  let ap = {};
  try { ap = JSON.parse(addParty); } catch (e) { ap = {}; }
  check('الطرف الجديد اتحفظ مع البيانات القديمة', (ap.parties || []).indexOf('محمود') > -1 && ap.txns === o.txns, ap);

  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 1));
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });

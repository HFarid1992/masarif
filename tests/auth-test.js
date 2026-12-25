/* اختبار الدخول والصلاحيات (مالك + عضو بصلاحيات مفصّلة) + سكرين شوت
   الاستخدام:
     python3 tests/mock-supabase.py 8124 &
     python3 -m http.server 8123 &
     google-chrome --headless=new --remote-debugging-port=9222 about:blank &
     node tests/auth-test.js http://127.0.0.1:9222 http://127.0.0.1:8123 http://127.0.0.1:8124 /tmp/shots-auth
*/
const fs = require('fs');
const path = require('path');

const CDP = process.argv[2] || 'http://127.0.0.1:9222';
const BASE = process.argv[3] || 'http://127.0.0.1:8123';
const MOCK = process.argv[4] || 'http://127.0.0.1:8124';
const OUT = process.argv[5] || '/tmp/shots-auth';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const list = await (await fetch(CDP + '/json/list')).json();
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('مفيش صفحة مفتوحة');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push('EXCEPTION: ' + ((d.exception && d.exception.description) || d.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('CONSOLE: ' + m.params.args.map((a) => a.value || a.description).join(' '));
    }
  };
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  await send('Runtime.enable');

  async function ev(expr, awaitPromise) {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: !!awaitPromise, returnByValue: true });
    const res = r.result || {};
    if (res.exceptionDetails) throw new Error('JS: ' + JSON.stringify(res.exceptionDetails).slice(0, 500));
    if (res.result && res.result.value !== undefined) return res.result.value;
    return res.result ? res.result.description : null;
  }
  async function shot(name, w, h, mobile, dsf) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf || 1, mobile: !!mobile });
    await sleep(420);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
  }
  async function reload(wait) {
    await send('Page.reload', { ignoreCache: true });
    await sleep(wait || 1600);
  }
  async function login(email, pass) {
    await ev(`(function(){
      document.getElementById('a-email').value='${email}';
      document.getElementById('a-pass').value='${pass}';
      document.getElementById('auth-form').dispatchEvent(new Event('submit',{cancelable:true}));
      return true;
    })()`);
    await sleep(2200);
  }
  async function signOut() {
    await ev("document.querySelector('.user-chip [data-signout]').click(); true");
    await sleep(450);
    await ev("(document.querySelector('.modal [data-yes]')||{click:function(){}}).click(); true");
    await sleep(1800);
  }
  async function server() { return await (await fetch(MOCK + '/__state')).json(); }

  const results = [];
  const check = (name, ok, extra) => { results.push({ name, ok: !!ok, extra }); };

  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1200);
  await ev('localStorage.clear(); true');
  await reload(1400);

  /* ---------- 1) الوضع المحلي زي الأول ---------- */
  check('local: مفيش شاشة دخول', await ev("document.getElementById('auth-root').hidden"));
  check('local: التطبيق ظاهر', await ev("!document.getElementById('app').hidden"));
  check('local: زر إضافة حركة موجود', await ev("!!document.querySelector('.nav-item[data-nav=\"add\"]')"));
  check('local: M.canWrite = true', await ev('M.canWrite()'));
  await ev("(function(){ M.addTxn({type:'expense',date:U.todayISO(),amount:120,note:'محلي',categoryId:M.categories('expense')[0].id,accountId:M.cashAccount().id,payKind:'account'}); return true; })()");
  await sleep(400);
  check('local: الحركة اتسجلت', await ev('M.db.transactions.length >= 1'));
  check('local: مفتاح البيانات زي ما هو', await ev("localStorage.getItem('masarif.db.v1') !== null"));

  /* ---------- 2) تفعيل Supabase → شاشة دخول ---------- */
  await ev(`localStorage.setItem('masarif.sync.v1', JSON.stringify({
      mode:'supabase', supabaseUrl:'${MOCK}', supabaseAnonKey:'anon-test-key', table:'app_state', rowId:'row-test'
    })); true`);
  await reload(1700);
  check('supabase: شاشة الدخول ظهرت', await ev("!document.getElementById('auth-root').hidden && !!document.getElementById('a-email')"));
  await shot('01-login-desktop', 1440, 1000, false);
  await shot('02-login-mobile', 414, 880, true, 2);

  /* ---------- 3) باسورد غلط ---------- */
  await login('owner@test.com', 'wrongpass');
  const errTxt = await ev("(document.getElementById('auth-err')||{}).textContent || ''");
  check('خطأ الباسورد بيظهر بالعربي', /غلط|مش قادر|خطأ/.test(errTxt || ''), errTxt);
  await shot('03-login-error', 1440, 1000, false);

  /* ---------- 4) دخول المالك ---------- */
  await login('owner@test.com', 'owner1234');
  check('مالك: التطبيق اشتغل', await ev("!document.getElementById('app').hidden"));
  check('مالك: الدور owner', await ev("Auth.role() === 'owner'"));
  check('مالك: الإيميل في الشريحة', (await ev("(document.querySelector('.user-chip .u-mail')||{}).textContent||''")) === 'owner@test.com');
  check('مالك: بيانات كاملة (5 حركات)', await ev('M.db.transactions.length === 5'), await ev('M.db.transactions.length'));
  check('مالك: شايف الحسابات والكروت', await ev('!!M.db.accounts && !!M.db.cards'));
  check('مالك: عنده كل الصفحات', await ev("['add','accounts','cards','transfers','budget','reports','log'].every(function(id){return !!document.querySelector('.nav-item[data-nav=\"'+id+'\"]');})"));

  /* ---------- 5) المالك يضيف حركة + السجل بالإيميل ---------- */
  await ev("(function(){ M.addTxn({type:'expense',date:U.todayISO(),amount:250,note:'قهوة',categoryId:M.categories('expense')[0].id,accountId:M.cashAccount().id,payKind:'account'}); return M.saveNow(); })()", true);
  await sleep(800);
  let st = await server();
  const ownerDb = st.app_state['row-test'].data;
  check('الحفظ وصل للسيرفر (6 حركات)', ownerDb.transactions.length === 6, ownerDb.transactions.length);
  check('السجل مسجّل بالإيميل', ownerDb.log[0] && ownerDb.log[0].by === 'owner@test.com', ownerDb.log[0] && ownerDb.log[0].by);

  /* ---------- 6) الإعدادات: الأعضاء + نافذة الصلاحيات ---------- */
  await ev("location.hash='#/settings'; true");
  await sleep(1100);
  check('الإعدادات: كارت المستخدمين موجود', await ev("!!document.getElementById('member-form')"));
  check('الإعدادات: الأعضاء ظاهرين', /editor@test\.com/.test(await ev("(document.getElementById('members-list')||{}).textContent||''")));

  await ev("document.querySelector('[data-perms=\"editor@test.com\"]').click(); true");
  await sleep(600);
  await shot('04-perms-modal', 1440, 1050, false);
  await ev(`(function(){
    var set=function(k,v){ var b=document.querySelector('.modal [data-perm="'+k+'"]'); if(b){ if(b.checked!==v) b.click(); } };
    set('cards', true); set('reports', true); set('edit_txn', true);
    document.querySelector('.modal [data-save-perms]').click();
    return true;
  })()`);
  await sleep(1300);
  st = await server();
  const edPerms = st.members['editor@test.com'].perms;
  check('الصلاحيات اتحفظت على السيرفر (كروت)', edPerms.cards === true, edPerms);
  check('الصلاحيات اتحفظت على السيرفر (مفيش دخل)', edPerms.tx_income === false, edPerms);
  check('الصلاحيات اتحفظت على السيرفر (تعديل حركة)', edPerms.edit_txn === true, edPerms);
  check('الصلاحيات اتحفظت على السيرفر (حذف حركة لأ)', edPerms.delete_txn === false, edPerms);
  await ev("(function(){ return M.saveNow(); })()", true);
  await sleep(700);
  st = await server();
  check('تغيير الصلاحيات اتسجل في السجل', /صلاحيات/.test((st.app_state['row-test'].data.log[0] || {}).action || ''), st.app_state['row-test'].data.log[0]);

  /* ---------- 7) المالك يضيف عضو جديد ---------- */
  await ev(`(function(){
    var f=document.getElementById('member-form');
    f.querySelector('input[name=email]').value='newmember@test.com';
    f.dispatchEvent(new Event('submit',{cancelable:true}));
    return true;
  })()`);
  await sleep(1300);
  st = await server();
  check('العضو الجديد اتضاف', !!st.members['newmember@test.com'], Object.keys(st.members));
  check('العضو الجديد بيشوف المصروف بس', st.members['newmember@test.com'].perms.tx_expense === true && st.members['newmember@test.com'].perms.tx_income === false);
  await shot('05-settings-members', 1440, 1200, false);

  /* ---------- 8) الجلسة بتفضل ---------- */
  await reload(2200);
  check('بعد التحديث: لسه داخل', await ev("!document.getElementById('app').hidden && document.getElementById('auth-root').hidden"));
  check('بعد التحديث: البيانات موجودة', await ev('M.db.transactions.length >= 6'));

  /* ---------- 9) خروج ودخول عضو «مصروف بس» ---------- */
  await signOut();
  check('الخروج رجّع شاشة الدخول', await ev("!document.getElementById('auth-root').hidden && !!document.getElementById('a-email')"));

  await login('viewer@test.com', 'viewer1234');
  check('عضو: التطبيق اشتغل', await ev("!document.getElementById('app').hidden"));
  check('عضو: الدور member', await ev("Auth.role() === 'member'"));
  check('عضو: استلم المصروف بس', (await ev('JSON.stringify(M.db.transactions.map(function(t){return t.type;}))')) === '["expense","expense","expense"]',
    await ev('JSON.stringify(M.db.transactions.map(function(t){return t.type;}))'));
  check('عضو: مفيش دخل في البيانات', await ev("!M.db.transactions.some(function(t){return t.type==='income';})"));
  check('عضو: مفيش حسابات في البيانات', await ev("M.db.accounts.length === 0"));
  check('عضو: مفيش كروت في البيانات', await ev("M.db.cards.length === 0"));
  check('عضو: مفيش سجل في البيانات', await ev("M.db.log.length === 0"));
  check('عضو: مفيش ميزانية في البيانات', await ev("M.db.budgets.length === 0"));
  check('عضو: مفيش زر إضافة حركة', await ev("!document.querySelector('.nav-item[data-nav=\"add\"]')"));
  check('عضو: مفيش صفحة حسابات', await ev("!document.querySelector('.nav-item[data-nav=\"accounts\"]')"));
  check('عضو: مفيش صفحة كروت', await ev("!document.querySelector('.nav-item[data-nav=\"cards\"]')"));
  check('عضو: مفيش صفحة تقارير', await ev("!document.querySelector('.nav-item[data-nav=\"reports\"]')"));
  check('عضو: مفيش صفحة سجل', await ev("!document.querySelector('.nav-item[data-nav=\"log\"]')"));
  check('عضو: مفيش زرار حركة جديدة', await ev("!document.querySelector('[data-quick-add]')"));
  check('عضو: M.addTxn مرفوض محلياً', await ev("M.addTxn({type:'expense',date:U.todayISO(),amount:10,note:'x',categoryId:'cat-food',accountId:'acc-cash',payKind:'account'}) === null"));
  check('عضو: صفحة الحسابات بتتحول للرئيسية', (await ev("location.hash='#/accounts'; location.hash")) === '#/accounts' &&
    (await (async () => { await sleep(600); return ev('App.current'); })()) === 'dashboard');
  await shot('06-member-dashboard', 1440, 1000, false);
  await shot('07-member-dashboard-mobile', 414, 900, true, 2);
  await ev("location.hash='#/settings'; true");
  await sleep(900);
  await shot('08-member-settings', 1440, 1000, false);

  /* ---------- 10) القاعدة بترفض القراءة والكتابة المباشرة ---------- */
  const login1 = await (await fetch(MOCK + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key' },
    body: JSON.stringify({ email: 'viewer@test.com', password: 'viewer1234' })
  })).json();
  const tok = login1.access_token;
  const direct = await fetch(MOCK + '/rest/v1/app_state?id=eq.row-test&select=data', {
    headers: { apikey: 'anon-test-key', Authorization: 'Bearer ' + tok }
  });
  check('RLS: قراءة الجدول مباشرة مرفوضة للعضو', direct.status === 403, direct.status);

  const directWrite = await fetch(MOCK + '/rest/v1/app_state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + tok },
    body: JSON.stringify([{ id: 'row-test', data: { transactions: [] }, owner_email: 'viewer@test.com' }])
  });
  check('RLS: كتابة الجدول مباشرة مرفوضة للعضو', directWrite.status === 403, directWrite.status);

  const opRes = await (await fetch(MOCK + '/rest/v1/rpc/apply_ops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + tok },
    body: JSON.stringify({ p_row: 'row-test', p_ops: [{ op: 'txn_add', txn: { id: 'x', type: 'expense', amount: 5 } }] })
  })).json();
  check('السيرفر بيرفض عملية إضافة من عضو بلا صلاحية تعديل', opRes.ok === false && opRes.error === 'read_only', opRes);

  const opRes2 = await (await fetch(MOCK + '/rest/v1/rpc/apply_ops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + tok },
    body: JSON.stringify({ p_row: 'row-test', p_ops: [{ op: 'txn_add', txn: { id: 'x', type: 'income', amount: 5 } }] })
  })).json();
  check('السيرفر بيرفض عملية إضافة دخل (نوع مش مسموح)', opRes2.ok === false && opRes2.error === 'read_only', opRes2);

  /* ---------- 11) عضو عنده صلاحية إضافة ---------- */
  await signOut();
  await login('editor@test.com', 'editor1234');
  check('محرر: عنده زر إضافة حركة', await ev("!!document.querySelector('.nav-item[data-nav=\"add\"]')"));
  check('محرر: مفيش حسابات (مفيش صلاحية دخل)', await ev("M.db.accounts.length === 0"));
  check('محرر: شايف الكروت', await ev("M.db.cards.length === 1"));
  check('محرر: عنده صفحة كروت وتقارير', await ev("!!document.querySelector('.nav-item[data-nav=\"cards\"]') && !!document.querySelector('.nav-item[data-nav=\"reports\"]')"));
  check('محرر: مفيش صفحة حسابات', await ev("!document.querySelector('.nav-item[data-nav=\"accounts\"]')"));
  check('محرر: مفيش زر تعديل على الحركات', await ev("document.querySelectorAll('.list-row[data-txn] [data-edit]').length === 0"));
  check('محرر: مفيش زر حذف على الحركات', await ev("document.querySelectorAll('.list-row[data-txn] [data-del]').length === 0"));
  await ev("location.hash='#/add'; true");
  await sleep(900);
  const beforeCount = (await server()).app_state['row-test'].data.transactions.length;
  await ev(`(function(){
    var note=document.querySelector('#f-note'); if(note) note.value='من المحرر';
    var amt=document.querySelector('#f-amount'); if(amt) amt.value='77';
    var q=document.querySelector('#f-qty'); if(q) q.value='1';
    var p=document.querySelector('#f-price'); if(p) p.value='77';
    document.getElementById('entry-form').dispatchEvent(new Event('submit',{cancelable:true}));
    return true;
  })()`);
  await sleep(1600);
  const afterDb = (await server()).app_state['row-test'].data;
  check('المحرر: الحركة وصلت للسيرفر', afterDb.transactions.length === beforeCount + 1, [beforeCount, afterDb.transactions.length]);
  check('المحرر: الحركة مسجلة باسمه في السجل', (afterDb.log[0] || {}).by === 'editor@test.com', afterDb.log[0]);
  check('المحرر: لسه مش شايف الدخل', await ev("!M.db.transactions.some(function(t){return t.type==='income';})"));
  await ev("location.hash='#/transactions'; true");
  await sleep(800);
  check('المحرر: عنده زر تعديل على الحركات', await ev("document.querySelectorAll('.list-row[data-txn] [data-edit]').length > 0"));

  const editId = await ev("M.db.transactions.filter(function(t){return t.type==='expense';})[0].id");
  await ev("(function(){ M.updateTxn('" + editId + "', {note:'معدلة من المحرر'}); return M.saveNow(); })()", true);
  await sleep(1500);
  const afterEdit = (await server()).app_state['row-test'].data;
  const editedTxn = afterEdit.transactions.filter(function (t) { return t.id === editId; })[0];
  check('المحرر: التعديل وصل للسيرفر', editedTxn && editedTxn.note === 'معدلة من المحرر', editedTxn && editedTxn.note);
  check('المحرر: التعديل مسجل في السجل', (afterEdit.log[0] || {}).action === 'عدّل', afterEdit.log[0]);

  const login2 = await (await fetch(MOCK + '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key' },
    body: JSON.stringify({ email: 'editor@test.com', password: 'editor1234' })
  })).json();
  const delRes = await (await fetch(MOCK + '/rest/v1/rpc/apply_ops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + login2.access_token },
    body: JSON.stringify({ p_row: 'row-test', p_ops: [{ op: 'txn_delete', id: 't-exp-1' }] })
  })).json();
  check('السيرفر بيرفض حذف من عضو بلا صلاحية حذف', delRes.ok === false && delRes.error === 'delete_txn', delRes);

  const incRes = await (await fetch(MOCK + '/rest/v1/rpc/apply_ops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + login2.access_token },
    body: JSON.stringify({ p_row: 'row-test', p_ops: [{ op: 'txn_add', txn: { id: 'y', type: 'income', amount: 900 } }] })
  })).json();
  check('السيرفر بيرفض نوع حركة مش مسموح (دخل)', incRes.ok === false && incRes.error === 'type', incRes);

  const accRes = await (await fetch(MOCK + '/rest/v1/rpc/apply_ops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: 'anon-test-key', Authorization: 'Bearer ' + login2.access_token },
    body: JSON.stringify({ p_row: 'row-test', p_ops: [{ op: 'account_add', account: { id: 'a9', name: 'x', opening: 0 } }] })
  })).json();
  check('السيرفر بيرفض تعديل حسابات من غير صلاحية', accRes.ok === false && accRes.error === 'edit_accounts', accRes);

  await ev("location.hash='#/dashboard'; true");
  await sleep(800);
  await shot('09-editor-dashboard', 1440, 1000, false);

  /* ---------- النتيجة ---------- */
  const bad = results.filter((r) => !r.ok);
  const out = { total: results.length, passed: results.length - bad.length, failed: bad, jsErrors: errors };
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ out, results }, null, 2));
  console.log(JSON.stringify(out, null, 2));
  results.forEach((r) => console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.extra !== undefined ? ' — ' + JSON.stringify(r.extra) : '')));
  ws.close();
  if (bad.length) process.exit(1);
}

main().catch((e) => { console.error('FAILED', e); process.exit(1); });

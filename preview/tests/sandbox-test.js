/* ============================================================
   اختبار صندوق رمل المعاينة
   ------------------------------------------------------------
   بيتأكد إن المعاينة عمرها ما بتكتب في مساحة التطبيق الحقيقي:
   1) كل كتابة بتتسجل، ولازم تكون جوه masarif.pv.
   2) بياناته الحقيقية (masarif.*) بتبقى زي ما هي حرف بحرف بعد كل العمليات.
   3) أول فتحة بتاخد نسخة من الحقيقي، والقراءة من الحقيقي بتحصل مرة واحدة بس.
   4) «فضّي المعاينة» بيمسح الصندوق بس.
   5) مفتاح بره masarif (زي متصفح تاني) بيعدّي زي ما هو.

   التشغيل: node preview/tests/sandbox-test.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  → ' + extra : '')); }
}

/* ---------- localStorage مزيّف بيسجّل كل نداء ---------- */
function makeStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  const log = { set: [], remove: [], clear: 0 };
  return {
    data, log,
    get length() { return data.size; },
    key(i) { return Array.from(data.keys())[i] ?? null; },
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    raw(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { log.set.push([k, String(v)]); data.set(String(k), String(v)); },
    removeItem(k) { log.remove.push(k); data.delete(String(k)); },
    clear() { log.clear++; data.clear(); }
  };
}

/* ---------- تحميل preview.js في بيئة مزيّفة ---------- */
function loadPreview(realSeed) {
  const storage = makeStorage(realSeed);
  const timers = [];
  const doc = {
    getElementById: () => null,
    querySelector: () => null
  };
  const win = {
    localStorage: storage,
    document: doc,
    console: { warn() {}, log() {} },
    confirm: () => true,
    setInterval: (fn) => { timers.push(fn); return timers.length; },
    clearInterval: () => {},
    Date: Date,
    JSON: JSON,
    location: { reload() {} }
  };
  win.window = win;
  const sandbox = vm.createContext(win);
  const code = fs.readFileSync(path.join(__dirname, '..', 'assets', 'preview.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'preview.js' });
  return { win, storage, timers };
}

const REAL_DB = JSON.stringify({ transactions: [{ id: 't1', amount: 100 }], accounts: [{ id: 'a1' }], v: 3 });
const REAL_THEME = 'dark';

console.log('صندوق رمل المعاينة');

/* ---------- 1) أول فتحة: نسخة من الحقيقي، ومفيش كتابة عليه ---------- */
{
  const { storage } = loadPreview({ 'masarif.db.v1': REAL_DB, 'masarif.theme.v1': REAL_THEME });

  ok('اتعملت نسخة في الصندوق', storage.raw('masarif.pv.db.v1') === REAL_DB);
  ok('الحقيقي زي ما هو بعد النسخ', storage.raw('masarif.db.v1') === REAL_DB);
  ok('اتسجلت بصمة النسخة', !!storage.raw('masarif.pv.base.v1'));

  const writtenOutside = storage.log.set.filter(([k]) => !k.startsWith('masarif.pv.'));
  ok('مفيش أي كتابة بره مساحة المعاينة', writtenOutside.length === 0, JSON.stringify(writtenOutside.slice(0, 3)));
}

/* ---------- 2) كتابة التطبيق بتروح للصندوق ---------- */
{
  const { storage } = loadPreview({ 'masarif.db.v1': REAL_DB, 'masarif.theme.v1': REAL_THEME });
  const before = storage.raw('masarif.db.v1');

  storage.setItem('masarif.db.v1', JSON.stringify({ transactions: [], v: 9 }));
  storage.setItem('masarif.pending.v1', 'x');
  storage.setItem('masarif.sidebar.v1', '1');

  ok('الحقيقي ما اتغيّرش بعد الكتابة', storage.raw('masarif.db.v1') === before);
  ok('الكتابة وصلت نسخة الصندوق', JSON.parse(storage.raw('masarif.pv.db.v1')).v === 9);
  ok('مفاتيح تانية اتحوّلت للصندوق', storage.raw('masarif.pv.pending.v1') === 'x' && storage.raw('masarif.pv.sidebar.v1') === '1');
  ok('مفيش كتابة بره المساحة', storage.log.set.filter(([k]) => !k.startsWith('masarif.pv.')).length === 0);
}

/* ---------- 3) الحذف والمسح ---------- */
{
  const { storage } = loadPreview({ 'masarif.db.v1': REAL_DB, 'masarif.theme.v1': REAL_THEME });

  storage.removeItem('masarif.db.v1');
  ok('الحقيقي ما اتمسحش', storage.raw('masarif.db.v1') === REAL_DB);
  ok('نسخة الصندوق اتمسحت', storage.raw('masarif.pv.db.v1') === null);

  storage.clear();
  ok('«مسح الكل» بيمسح الصندوق بس', storage.raw('masarif.pv.base.v1') === null);
  ok('الحقيقي فضل موجود بعد «مسح الكل»', storage.raw('masarif.db.v1') === REAL_DB && storage.raw('masarif.theme.v1') === REAL_THEME);
}

/* ---------- 4) القراءة من الحقيقي بتحصل مرة واحدة بس ---------- */
{
  const { win } = loadPreview({ 'masarif.db.v1': REAL_DB });
  ok('قراءة واحدة من بياناته الحقيقية', win.PV.stats.realReads === 1, 'realReads=' + win.PV.stats.realReads);
  ok('مفيش أي كتابة حقيقية', win.PV.stats.realWrites === 0, 'realWrites=' + win.PV.stats.realWrites);
}

/* ---------- 5) مفاتيح مش بتاعة التطبيق بتعدّي زي ما هي ---------- */
{
  const { storage } = loadPreview({ 'masarif.db.v1': REAL_DB });
  storage.setItem('other.key', 'v');
  ok('مفتاح بره masarif بيتكتب عادي', storage.raw('other.key') === 'v' && storage.raw('masarif.pv.other.key') === null);
}

/* ---------- 6) لو مفيش بيانات حقيقية: الصندوق فاضي ومفيش كتابة حقيقية ---------- */
{
  const { storage } = loadPreview({});
  ok('مفيش نسخة لما مفيش بيانات', storage.raw('masarif.pv.db.v1') === null);
  ok('مفيش أي كتابة بره المساحة', storage.log.set.filter(([k]) => !k.startsWith('masarif.pv.')).length === 0);
}

console.log('\nالنتيجة: ' + pass + ' ناجح · ' + fail + ' فاشل');
process.exit(fail ? 1 : 0);

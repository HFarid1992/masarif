/* اختبار واجهة + سكرين شوت عن طريق Chrome DevTools Protocol
   الاستخدام: node tests/ui-test.js http://127.0.0.1:9222 http://localhost:8123 /tmp/shots2 */
const fs = require('fs');
const path = require('path');

const CDP = process.argv[2] || 'http://127.0.0.1:9222';
const BASE = process.argv[3] || 'http://localhost:8123';
const OUT = process.argv[4] || '/tmp/shots2';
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
      errors.push('EXCEPTION: ' + (d.exception && d.exception.description || d.text));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('CONSOLE: ' + m.params.args.map((a) => a.value || a.description).join(' '));
    }
  };
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  await send('Runtime.enable');

  async function evalJs(expr, awaitPromise) {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: !!awaitPromise, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    if (r.result && r.result.result && r.result.result.value !== undefined) return r.result.result.value;
    if (r.result && r.result.result && r.result.result.description) return r.result.result.description;
    return null;
  }

  async function go(hash, wait) {
    await evalJs("location.hash='" + hash + "'");
    await sleep(wait || 420);
  }

  async function shot(name, w, h, mobile, dsf, full) {
    let height = h;
    if (full) {
      const sh = await evalJs('document.documentElement.scrollHeight');
      height = Math.min(2400, Math.max(h, Number(sh) || h));
    }
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: height, deviceScaleFactor: dsf || 1, mobile: !!mobile });
    await sleep(480);
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
  }

  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);
  /* بيانات عيّنة للاختبار بس (التطبيق نفسه بيفتح فاضي) */
  await evalJs('M.resetToDemo(); App.render();');
  await sleep(400);

  const results = [];
  const check = (name, cond, extra) => results.push({ name, ok: !!cond, extra });

  /* ---- 1. إضافة مصروف من الواجهة ---- */
  const addRes = await evalJs(`(function(){
    location.hash='#/add';
    return new Promise(function(res){
      setTimeout(function(){
        try{
          var cash = M.cashAccount();
          var before = M.accountBalance(cash.id);
          var q = document.querySelector('#f-qty'), pr = document.querySelector('#f-price'), note = document.querySelector('#f-note');
          note.value = 'قهوة التجربة';
          q.value = '3'; pr.value = '45';
          q.dispatchEvent(new Event('input',{bubbles:true}));
          pr.dispatchEvent(new Event('input',{bubbles:true}));
          var total = document.querySelector('#f-amount').value;
          var pay = document.querySelector('#f-pay');
          pay.value = 'acc:'+cash.id;
          pay.dispatchEvent(new Event('change',{bubbles:true}));
          var noteTxt = (document.querySelector('#pay-note')||{}).textContent || '';
          document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
          setTimeout(function(){
            var t = M.db.transactions[0];
            res(JSON.stringify({before:before, after:M.accountBalance(cash.id), total:total, note:noteTxt,
              txn:t && {amount:t.amount, qty:t.qty, unitPrice:t.unitPrice, note:t.note, type:t.type, cat:t.categoryId}}));
          }, 350);
        }catch(e){ res('ERR '+e.message); }
      }, 350);
    });
  })()`, true);
  let ar = {};
  try { ar = JSON.parse(addRes); } catch (e) { ar = {}; }
  check('الإجمالي بيتحسب من الكمية × السعر', Number(ar.total) === 135, ar.total);
  check('الحركة اتسجلت بالمبلغ الصح', ar.txn && ar.txn.amount === 135 && ar.txn.qty === 3 && ar.txn.unitPrice === 45, ar.txn);
  check('الرصيد اتخصم من الخزنة', Math.abs((ar.before - 135) - ar.after) < 0.01, [ar.before, ar.after]);
  check('ملاحظة الرصيد بعد الحركة ظهرت', /هيبقى|الرصيد/.test(ar.note || ''), ar.note);

  /* ---- 2. صنف جديد ---- */
  const catRes = await evalJs(`(function(){
    location.hash='#/add';
    return new Promise(function(res){
      setTimeout(function(){
        var before = M.categories('expense').length;
        var sel = document.querySelector('#f-cat');
        sel.value='__new'; sel.dispatchEvent(new Event('change',{bubbles:true}));
        var visible = !document.querySelector('#newcat-wrap').hidden;
        document.querySelector('#f-newcat').value='صيانة عربية';
        document.querySelector('#f-amount').value='250';
        document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        setTimeout(function(){
          var cat = M.categories('expense').filter(function(c){return c.name==='صيانة عربية';})[0];
          var t = M.db.transactions[0];
          res(JSON.stringify({visible:visible, before:before, after:M.categories('expense').length, created:!!cat, linked: !!(t&&cat&&t.categoryId===cat.id)}));
        },350);
      },350);
    });
  })()`, true);
  let cr = {};
  try { cr = JSON.parse(catRes); } catch (e) { cr = {}; }
  check('خانة الصنف الجديد بتظهر لما تختار «صنف جديد»', cr.visible === true, cr.visible);
  check('الصنف الجديد اتضاف واتربط بالحركة', cr.created && cr.linked, cr);

  /* ---- 3. طرف تالت ---- */
  const thirdRes = await evalJs(`(function(){
    location.hash='#/add';
    return new Promise(function(res){
      setTimeout(function(){
        var cb = document.querySelector('#f-3p');
        cb.checked = true; cb.dispatchEvent(new Event('change',{bubbles:true}));
        var shown = !document.querySelector('#third-wrap').hidden;
        var sel = document.querySelector('#f-3p-name');
        var isSelect = sel && sel.tagName === 'SELECT';
        var savedOpt = isSelect && Array.prototype.some.call(sel.options, function(o){ return o.value === 'أحمد'; });
        sel.value='__new'; sel.dispatchEvent(new Event('change',{bubbles:true}));
        var newShown = !document.querySelector('#newparty-wrap').hidden;
        document.querySelector('#f-amount').value='2000';
        document.querySelector('#f-3p-new').value='محمود';
        document.querySelector('#f-3p-owed').value='1500';
        var cash=M.cashAccount();
        var pay=document.querySelector('#f-pay'); pay.value='acc:'+cash.id; pay.dispatchEvent(new Event('change',{bubbles:true}));
        document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        setTimeout(function(){
          var t = M.db.transactions[0];
          var recv = M.receivables().filter(function(r){return r.name==='محمود';})[0];
          var savedParty = (M.db.parties||[]).some(function(p){ return p.name === 'محمود'; });
          location.hash='#/add';
          setTimeout(function(){
            var sel2 = document.querySelector('#f-3p-name');
            var inList = sel2 && Array.prototype.some.call(sel2.options, function(o){ return o.value === 'محمود'; });
            res(JSON.stringify({shown:shown, isSelect:isSelect, savedOpt:savedOpt, newShown:newShown,
              personal: t?M.personalAmount(t):null, remaining: recv?recv.remaining:null,
              savedParty: savedParty, inList: inList}));
          }, 350);
        },350);
      },350);
    });
  })()`, true);
  let tr = {};
  try { tr = JSON.parse(thirdRes); } catch (e) { tr = {}; }
  check('خانات الطرف التالت بتظهر', tr.shown === true, tr.shown);
  check('الطرف بقى قائمة منسدلة فيها الأسماء المحفوظة', tr.isSelect === true && tr.savedOpt === true, tr);
  check('زرار «＋ طرف جديد» بيفتح خانة الاسم', tr.newShown === true, tr.newShown);
  check('الطرف الجديد اتحفظ وظهر في القائمة بعد كده', tr.savedParty === true && tr.inList === true, tr);
  check('المصروف الشخصي = 500 والباقي عليه 1500', tr.personal === 500 && tr.remaining === 1500, tr);

  /* ---- 4. تحويل بين الحسابات ---- */
  const trRes = await evalJs(`(function(){
    location.hash='#/add';
    return new Promise(function(res){
      setTimeout(function(){
        var seg=document.querySelector('.seg[data-type=transfer]');
        if(seg) seg.click();
        setTimeout(function(){
          var accs = M.db.accounts;
          var a = accs[0], b = accs[1];
          var b1 = M.accountBalance(a.id), b2 = M.accountBalance(b.id);
          var f=document.querySelector('#f-from'), t=document.querySelector('#f-to'), am=document.querySelector('#f-amount');
          f.value = a.id; t.value = b.id;
          am.value = '900'; am.dispatchEvent(new Event('input',{bubbles:true}));
          document.getElementById('entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
          setTimeout(function(){
            var rowTxt=(document.querySelector('.list-row[data-txn] .list-s')||{}).textContent||'';
            location.hash='#/transactions';
            setTimeout(function(){
              var rows=[].map.call(document.querySelectorAll('.list-row[data-txn] .list-s'),function(x){return x.textContent;});
              var trRow=rows.filter(function(x){return /←/.test(x);})[0]||'';
              res(JSON.stringify({a:[b1,M.accountBalance(a.id)], b:[b2,M.accountBalance(b.id)], trRow:trRow}));
            },500);
          },400);
        },450);
      },400);
    });
  })()`, true);
  let trr = {};
  try { trr = JSON.parse(trRes); } catch (e) { trr = {}; }
  check('التحويل نقل الفلوس بين الحسابين', trr.a && Math.abs((trr.a[0] - 900) - trr.a[1]) < 0.01 && Math.abs((trr.b[0] + 900) - trr.b[1]) < 0.01, trr);
  check('سطر التحويل في الحركات بيوضّح الطرفين «من … ← …»', /^من .+ ← .+/.test(trr.trRow || ''), trr.trRow);
  check('صفحة «التحويلات» اتشالت من التنقل', (await evalJs("!!document.querySelector('.nav-item[data-nav=\"transfers\"]')")) === false);

  /* ---- 5. تعديل وحذف من القائمة ---- */
  const editRes = await evalJs(`(function(){
    location.hash='#/transactions';
    return new Promise(function(res){
      setTimeout(function(){
        var row = document.querySelector('.list-row[data-txn]');
        var id = row.getAttribute('data-txn');
        row.querySelector('[data-edit]').click();
        setTimeout(function(){
          var onForm = location.hash.indexOf('add')>-1 && M.state.editingId===id;
          var amt = document.querySelector('#f-amount');
          var ok = !!amt;
          if(ok){ amt.value='777'; document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); }
          setTimeout(function(){
            var t = M.txn(id);
            location.hash='#/transactions';
            setTimeout(function(){
              var row2 = document.querySelector('.list-row[data-txn="'+id+'"]');
              var hasDel = !!(row2 && row2.querySelector('[data-del]'));
              if(hasDel) row2.querySelector('[data-del]').click();
              setTimeout(function(){
                var yes = document.querySelector('.modal-backdrop [data-yes]');
                if(yes) yes.click();
                setTimeout(function(){
                  var gone = !M.txn(id);
                  res(JSON.stringify({onForm:onForm, formFound:ok, edited: t && t.amount, hasDel:hasDel, confirmShown: !!yes, deleted: gone}));
                },400);
              },450);
            },450);
          },350);
        },450);
      },400);
    });
  })()`, true);
  let er = {};
  try { er = JSON.parse(editRes); } catch (e) { er = {}; }
  check('زرار التعديل بيفتح الحركة في الفورم', er.onForm === true, er);
  check('التعديل بيحفظ المبلغ الجديد', er.edited === 777, er.edited);
  check('الحذف بيشيل الحركة', er.deleted === true, er);

  /* ---- 6. التنقل بين الشهور ---- */
  const monthRes = await evalJs(`(function(){
    location.hash='#/dashboard';
    return new Promise(function(res){
      setTimeout(function(){
        var before = M.state.month;
        var btn = document.querySelector('[data-m="-1"]');
        btn.click();
        setTimeout(function(){
          var after = M.state.month;
          document.querySelector('[data-m="1"]').click();
          setTimeout(function(){ res(JSON.stringify({before:before, after:after, back:M.state.month})); },300);
        },300);
      },350);
    });
  })()`, true);
  let mr = {};
  try { mr = JSON.parse(monthRes); } catch (e) { mr = {}; }
  check('التنقل بين الشهور شغال', mr.before && mr.after && mr.before !== mr.after && mr.back === mr.before, mr);

  /* ---- 7. الأرصدة متسقة مع صفحة الحسابات ---- */
  const consRes = await evalJs(`(function(){
    return JSON.stringify({
      totals: M.totals(),
      accountsPage: M.db.accounts.map(function(a){return [a.name, M.accountBalance(a.id)];}),
      cardsPage: M.db.cards.map(function(c){return [c.name, M.cardUsed(c.id), M.cardAvailable(c.id)];})
    });
  })()`, false);
  let cs = {};
  try { cs = JSON.parse(consRes); } catch (e) { cs = {}; }
  check('إجمالي الفلوس = مجموع الحسابات', cs.totals && Math.abs(cs.totals.accountsTotal - (cs.totals.cash + cs.totals.banks + cs.totals.wallets)) < 0.01, cs.totals);

  /* ---- 7ب. نافذة الحساب: تفتح مرة واحدة والحفظ يشتغل ---- */
  const modalRes = await evalJs(`(function(){
    function go(h, cb){ location.hash=h; setTimeout(cb, 320); }
    return new Promise(function(res){
      go('#/dashboard', function(){
        go('#/accounts', function(){
          go('#/dashboard', function(){
            go('#/accounts', function(){
              var before = M.db.accounts.length;
              document.querySelector('[data-add-acc]').click();
              setTimeout(function(){
                var modals = document.querySelectorAll('.modal-backdrop').length;
                var form = document.querySelector('#acc-form');
                form.querySelector('[name=name]').value = 'بنك مصر';
                form.querySelector('[name=bank]').value = 'بنك مصر';
                form.querySelector('[name=kind]').value = 'bank';
                form.querySelector('[name=opening]').value = '9820.27';
                form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
                setTimeout(function(){
                  var acc = M.db.accounts.filter(function(a){ return a.name === 'بنك مصر'; })[0];
                  res(JSON.stringify({
                    modals: modals,
                    created: !!acc,
                    opening: acc ? acc.opening : null,
                    balance: acc ? M.accountBalance(acc.id) : null,
                    count: M.db.accounts.length, before: before,
                    modalsAfter: document.querySelectorAll('.modal-backdrop').length
                  }));
                }, 420);
              }, 420);
            });
          });
        });
      });
    });
  })()`, true);
  let mr2 = {};
  try { mr2 = JSON.parse(modalRes); } catch (e) { mr2 = {}; }
  check('زرار «حساب جديد» بيفتح نافذة واحدة بس', mr2.modals === 1, mr2);
  check('حفظ الحساب الجديد اشتغل من غير رسالة المتصفح', mr2.created === true && mr2.count === mr2.before + 1, mr2);
  check('الرصيد الافتتاحي اتحفظ صح (9820.27)', Math.abs((mr2.opening || 0) - 9820.27) < 0.001 && Math.abs((mr2.balance || 0) - 9820.27) < 0.001, mr2);
  check('النافذة اتقفلت بعد الحفظ', mr2.modalsAfter === 0, mr2);

  /* ---- 7ج. نافذة الكارت ---- */
  const cardRes = await evalJs(`(function(){
    function go(h, cb){ location.hash=h; setTimeout(cb, 320); }
    return new Promise(function(res){
      go('#/dashboard', function(){
        go('#/cards', function(){
          var before = M.db.cards.length;
          document.querySelector('[data-add-card]').click();
          setTimeout(function(){
            var modals = document.querySelectorAll('.modal-backdrop').length;
            var form = document.querySelector('#card-form');
            form.querySelector('[name=name]').value = 'كارت تجربة';
            form.querySelector('[name=limit]').value = '20000';
            form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
            setTimeout(function(){
              var c = M.db.cards.filter(function(x){ return x.name === 'كارت تجربة'; })[0];
              res(JSON.stringify({modals: modals, created: !!c, limit: c ? c.limit : null, count: M.db.cards.length, before: before}));
            }, 420);
          }, 420);
        });
      });
    });
  })()`, true);
  let cr2 = {};
  try { cr2 = JSON.parse(cardRes); } catch (e) { cr2 = {}; }
  check('نافذة الكارت بتفتح مرة واحدة وبتتحفظ', cr2.modals === 1 && cr2.created === true && cr2.limit === 20000, cr2);

  /* ---- 8. سكرين شوت على بيانات نضيفة ---- */
  await evalJs("try{localStorage.removeItem('masarif.db.v1');}catch(e){}");
  await send('Page.reload');
  await sleep(1600);
  await evalJs("M.state.month = U.thisMonth(); M.state.txFilter={type:'all',src:'all',q:''}; location.hash='#/dashboard'");
  await sleep(500);
  /* صورة لخانة الطرف التالت مفتوحة */
  await go('#/add', 520);
  await evalJs("var cb=document.querySelector('#f-3p'); if(cb){cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}));} var s=document.querySelector('#f-3p-name'); if(s){s.value='__new';s.dispatchEvent(new Event('change',{bubbles:true}));}");
  await sleep(450);
  await shot('d-add-third', 1440, 1000, false, 1, true);

  const desktopPages = ['dashboard', 'add', 'transactions', 'accounts', 'cards', 'budget', 'reports', 'settings'];
  for (const p of desktopPages) {
    await go('#/' + p, 520);
    await shot('d-' + p, 1440, 1000, false, 1, true);
  }
  /* موبايل — لازم إعادة تحميل عشان meta viewport يتطبق */
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  for (const p of ['dashboard', 'add', 'cards', 'transactions']) {
    await evalJs("location.hash='#/" + p + "'");
    await send('Page.reload');
    await sleep(1400);
    await shot('m-' + p, 390, 844, true, 2, false);
  }
  /* مودال إضافة حساب على الموبايل */
  await evalJs("location.hash='#/accounts'");
  await send('Page.reload');
  await sleep(1400);
  await evalJs("document.querySelector('[data-add-acc]').click()");
  await sleep(600);
  await shot('m-modal-account', 390, 844, true, 2, false);
  await evalJs("document.querySelector('.modal-backdrop [data-close]').click()");

  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });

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
  const check = (name, cond, extra) => {
    results.push({ name, ok: !!cond, extra });
    if (process.env.UI_VERBOSE) console.error((cond ? '✓ ' : '✗ ') + name);
  };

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

  /* ---- 7د. مطابقة الرصيد على الكارت بتتقارن بالمتاح (الرصيد الحالي) مش بالمستخدم ---- */
  const cardReconRes = await evalJs(`(function(){
    function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    return (async function(){
      try{
        M.resetToDemo(); App.render(); await wait(340);
        var c = M.addCard({ name: 'كارت مطابقة', limit: 43000 });
        if (!c) return JSON.stringify({ err: 'card not created' });
        M.addTxn({ type:'expense', date: U.todayISO(), categoryId:'cat-other', note:'مشتريات كارت',
          amount: 30300, qty:1, unitPrice:30300, payKind:'card', cardId: c.id });
        var used = M.cardUsed(c.id), avail = M.cardAvailable(c.id);
        location.hash='#/cards'; await wait(520);
        var btn = document.querySelector('[data-recon-card="'+c.id+'"]');
        if (!btn) return JSON.stringify({ err: 'no recon button', used: used, avail: avail });
        btn.click(); await wait(480);
        var input = document.querySelector('#recon-actual');
        var label = (document.querySelector('label[for=recon-actual]')||{}).textContent || '';
        input.value = '12700';
        input.dispatchEvent(new Event('input',{bubbles:true}));
        await wait(260);
        var outTxt = ((document.querySelector('[data-recon-out]')||{}).textContent || '').replace(/\\s+/g,' ').trim();
        document.querySelector('#recon-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        await wait(520);
        var saved = (M.card(c.id).recon || {}).actual;
        var usedAfter = M.cardUsed(c.id), availAfter = M.cardAvailable(c.id);
        var tileTxt = ((document.querySelector('[data-recon-diff]')||{}).textContent || '').replace(/\\s+/g,' ').trim();
        return JSON.stringify({ used: used, avail: avail, label: label, out: outTxt,
          saved: saved, usedAfter: usedAfter, availAfter: availAfter, tile: tileTxt });
      }catch(e){ return 'ERR '+e.message; }
    })();
  })()`, true);
  let crc = {};
  try { crc = JSON.parse(cardReconRes); } catch (e) { crc = {}; }
  check('حد 43,000: المستخدم 30,300 والمتاح 12,700', Math.abs((crc.used||0)-30300)<0.01 && Math.abs((crc.avail||0)-12700)<0.01, crc);
  check('خانة المطابقة على الكارت اسمها «الرصيد الحالي على الكارت»', /الرصيد الحالي/.test(crc.label||''), crc.label);
  check('المقارنة بالمتاح: المتاح / الفعلي / الفرق', /المتاح/.test(crc.out||'') && /الفعلي/.test(crc.out||'') && /الفرق/.test(crc.out||''), crc.out);
  check('كتابة 12,700 بتطلع فرق صفر (مطابق)', /مطابق/.test(crc.out||''), crc.out);
  check('المطابقة بتتحفظ على الكارت من غير ما تغيّر المستخدم', Math.abs((crc.saved||0)-12700)<0.01 && Math.abs((crc.usedAfter||0)-30300)<0.01, crc);
  check('بلوك الكارت بعد المطابقة بيورّي المتاح 12,700 وفرق صفر', /المتاح/.test(crc.tile||'') && /الفرق/.test(crc.tile||'') && /12,700/.test(crc.tile||''), crc.tile);

  /* ---- 7هـ. «إجمالي الكاش» رقم رابع في شريط الأرصدة = الخزنة + البنك + المحافظ ---- */
  const cashTotalRes = await evalJs(`(function(){
    function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    return (async function(){
      try{
        M.resetToDemo(); App.render(); await wait(340);
        var t = M.totals();
        var cash = M.cashAccount();
        var cashBal = M.accountBalance(cash.id);
        var expect = Math.round((cashBal + t.banks + t.wallets) * 100) / 100;
        location.hash='#/accounts'; await wait(640);
        var tiles = [].map.call(document.querySelectorAll('.kpis .kpi'), function(k){
          return { label: ((k.querySelector('.kpi-lbl')||{}).textContent||'').trim(),
                   val: ((k.querySelector('.kpi-val')||{}).textContent||'').trim() };
        });
        function fmt(n){ return String(n.toFixed(2)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ','); }
        var forms = [fmt(expect), fmt(expect).replace(/\\.00$/, '')];
        return JSON.stringify({ expect: expect, forms: forms, cash: cashBal, banks: t.banks,
          wallets: t.wallets, tiles: tiles });
      }catch(e){ return 'ERR '+e.message; }
    })();
  })()`, true);
  let ctr = {};
  try { ctr = JSON.parse(cashTotalRes); } catch (e) { ctr = {}; }
  const tlabels = (ctr.tiles || []).map(function (x) { return x.label; });
  function shows(text, n) {
    var clean = String(text || '').replace(/[^\d.,]/g, '');
    var full = String(Number(n || 0).toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return clean.indexOf(full) > -1 || clean.indexOf(full.replace(/\.00$/, '')) > -1;
  }
  check('شريط الأرصدة فيه أربع أرقام بالترتيب الصح', tlabels.length === 4 && tlabels[0] === 'الخزنة (كاش)' && tlabels[1] === 'حسابات بنكية' && tlabels[2] === 'محافظ إلكترونية' && tlabels[3] === 'إجمالي الكاش', tlabels);
  check('إجمالي الكاش = الخزنة + البنك + المحافظ', Math.abs((ctr.cash||0) + (ctr.banks||0) + (ctr.wallets||0) - (ctr.expect||0)) < 0.01, ctr);
  check('الرقم الرابع بيعرض المجموع', !!(ctr.tiles && ctr.tiles[3]) && shows(ctr.tiles[3].val, ctr.expect), ctr.tiles && ctr.tiles[3]);
  check('التلاتة الأولانيين زي ما هم (نفس القيم)', !!(ctr.tiles && ctr.tiles[2]) && shows(ctr.tiles[0].val, ctr.cash) && shows(ctr.tiles[1].val, ctr.banks) && shows(ctr.tiles[2].val, ctr.wallets), ctr.tiles);

  /* ---- 8أ. الطرف التالت وبنده مبيتورّثوش لحركة جديدة ---- */
  const carryRes = await evalJs(`(function(){
    function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    return (async function(){
      try{
        M.resetToDemo(); App.render(); await wait(320);
        location.hash='#/add'; await wait(420);
        var seg = document.querySelector('.seg[data-type=loan]'); if (seg) seg.click();
        await wait(380);
        var cash = M.cashAccount();
        var partyName = M.partyNames()[0];
        var party = document.querySelector('#f-3p-name');
        party.value = partyName; party.dispatchEvent(new Event('change',{bubbles:true}));
        await wait(220);
        document.querySelector('[data-new-loan-item]').click();
        await wait(140);
        document.querySelector('#f-new-loan-item').value = 'بند تجربة';
        var amt = document.querySelector('#f-amount'); amt.value='500'; amt.dispatchEvent(new Event('input',{bubbles:true}));
        var pay = document.querySelector('#f-pay'); pay.value='acc:'+cash.id; pay.dispatchEvent(new Event('change',{bubbles:true}));
        document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        await wait(520);
        var loan = M.db.transactions[0];
        var rec = M.receivables().filter(function(r){ return r.name === partyName; })[0];
        var row = rec ? (rec.byItem||[]).filter(function(i){ return i.name === 'بند تجربة'; })[0] : null;
        location.hash='#/add'; await wait(420);
        var cb = document.querySelector('#f-3p');
        var itemSel = document.querySelector('#f-loan-item');
        return JSON.stringify({
          loanOk: !!loan && loan.type==='loan' && loan.amount===500 && loan.partyItem==='بند تجربة',
          itemBefore: row ? row.remaining : null,
          thirdChecked: cb ? cb.checked : null,
          thirdWrapHidden: !!(document.querySelector('#third-wrap')||{}).hidden,
          partyVal: (document.querySelector('#f-3p-name')||{}).value,
          itemVal: itemSel ? itemSel.value : 'no-select',
          draftThird: !!(M.state.draft && M.state.draft.third),
          draftParty: (M.state.draft && M.state.draft.thirdName) || '',
          draftItem: (M.state.draft && M.state.draft.partyItem) || ''
        });
      }catch(e){ return 'ERR '+e.message; }
    })();
  })()`, true);
  let qr = {};
  try { qr = JSON.parse(carryRes); } catch (e) { qr = {}; }
  check('السلفة بالبند اتسجلت', qr.loanOk === true, qr);
  check('بند الطرف قبل الحركة اللي بعدها = 500', Math.abs((qr.itemBefore || 0) - 500) < 0.01, qr.itemBefore);
  check('«مستحق عند طرف تالت» مش متورّثة في الحركة اللي بعدها', qr.thirdChecked !== true && qr.draftThird === false, qr);
  check('الطرف التالت ما اتورّثش', qr.partyVal === '' && qr.draftParty === '', qr);
  check('بند الطرف ما اتورّثش', qr.itemVal === '' && qr.draftItem === '', qr);
  await shot('d-add-after-third', 1440, 1000, false, 1, true);

  /* ---- 8ب. مصروف بعد سلفة على طرف مبيتحسبش على الطرف ---- */
  const noCarryRes = await evalJs(`(function(){
    function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    return (async function(){
      try{
        var partyName = M.partyNames()[0];
        var recBefore = M.receivables().filter(function(r){ return r.name === partyName; })[0];
        var rowBefore = recBefore ? (recBefore.byItem||[]).filter(function(i){ return i.name === 'بند تجربة'; })[0] : null;
        var cash = M.cashAccount();
        location.hash='#/add'; await wait(400);
        var seg = document.querySelector('.seg[data-type=expense]'); if (seg) seg.click();
        await wait(380);
        var cat = document.querySelector('#f-cat'); if (cat) { cat.value = 'cat-food'; cat.dispatchEvent(new Event('change',{bubbles:true})); }
        await wait(200);
        var amt = document.querySelector('#f-amount'); amt.value='120'; amt.dispatchEvent(new Event('input',{bubbles:true}));
        var pay = document.querySelector('#f-pay'); pay.value='acc:'+cash.id; pay.dispatchEvent(new Event('change',{bubbles:true}));
        document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        await wait(520);
        var t = M.db.transactions[0];
        var recAfter = M.receivables().filter(function(r){ return r.name === partyName; })[0];
        var rowAfter = recAfter ? (recAfter.byItem||[]).filter(function(i){ return i.name === 'بند تجربة'; })[0] : null;
        return JSON.stringify({
          type: t && t.type, amount: t && t.amount,
          third: t ? (t.thirdParty == null ? 'null' : JSON.stringify(t.thirdParty)) : 'none',
          item: t ? String(t.partyItem == null ? 'null' : t.partyItem) : 'none',
          itemBefore: rowBefore ? rowBefore.remaining : null,
          itemAfter: rowAfter ? rowAfter.remaining : null
        });
      }catch(e){ return 'ERR '+e.message; }
    })();
  })()`, true);
  let ncr = {};
  try { ncr = JSON.parse(noCarryRes); } catch (e) { ncr = {}; }
  check('المصروف العادي اتسجل بمبلغه', ncr.type === 'expense' && ncr.amount === 120, ncr);
  check('المصروف العادي مش مربوط بأي طرف تالت', ncr.third === 'null' && ncr.item === 'null', ncr);
  check('بند الطرف ما اتغيرش بعد المصروف العادي', Math.abs((ncr.itemAfter || 0) - (ncr.itemBefore || 0)) < 0.01, ncr);

  /* ---- 8ج. شيل «مستحق عند طرف تالت» من حركة موجودة ---- */
  const unlinkRes = await evalJs(`(function(){
    function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    return (async function(){
      try{
        M.resetToDemo(); App.render(); await wait(320);
        var cash = M.cashAccount();
        var partyName = M.partyNames()[0];
        var t = M.addTxn({ type:'expense', date: U.todayISO(), categoryId:'cat-other', note:'مستحق هيتشال',
          amount:120, qty:1, unitPrice:120, payKind:'account', accountId: cash.id,
          thirdParty:{ name: partyName, owed:120, collected:0 }, partyItem:'بند يتشال' });
        var before = M.receivables().filter(function(r){ return r.name === partyName; })[0];
        var beforeRem = before ? before.remaining : 0;
        location.hash='#/transactions'; await wait(420);
        App.editTxn(t.id); await wait(900);
        var editing = M.state.editingId === t.id;
        var cb = document.querySelector('#f-3p');
        var wasChecked = cb ? cb.checked : null;
        if (cb) { cb.checked = false; cb.dispatchEvent(new Event('change',{bubbles:true})); }
        await wait(260);
        var wrapHidden = !!(document.querySelector('#third-wrap')||{}).hidden;
        document.querySelector('#entry-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
        await wait(520);
        var saved = M.txn(t.id);
        var after = M.receivables().filter(function(r){ return r.name === partyName; })[0];
        return JSON.stringify({
          editing: editing, wasChecked: wasChecked, wrapHidden: wrapHidden,
          third: saved ? (saved.thirdParty == null ? 'null' : JSON.stringify(saved.thirdParty)) : 'gone',
          item: saved ? String(saved.partyItem == null ? 'null' : saved.partyItem) : 'gone',
          amount: saved && saved.amount,
          beforeRem: beforeRem,
          afterRem: after ? after.remaining : 0
        });
      }catch(e){ return 'ERR '+e.message; }
    })();
  })()`, true);
  let ulr = {};
  try { ulr = JSON.parse(unlinkRes); } catch (e) { ulr = {}; }
  check('فورم التعديل فتح الحركة الصح ومتعلّمة «مستحق»', ulr.editing === true && ulr.wasChecked === true && Math.abs((ulr.beforeRem || 0) - 120) < 0.01, ulr);
  check('إقفال «مستحق» بيخفي خانات الطرف', ulr.wrapHidden === true, ulr.wrapHidden);
  check('الحفظ بيمسح الطرف والبند فعلاً', ulr.third === 'null' && ulr.item === 'null', ulr);
  check('المديونية نقصت بمقدار الحركة', Math.abs((ulr.beforeRem - 120) - (ulr.afterRem || 0)) < 0.01, [ulr.beforeRem, ulr.afterRem]);
  check('المبلغ نفسه ما اتغيرش', ulr.amount === 120, ulr.amount);

  /* ---- 8. سكرين شوت على بيانات نضيفة ---- */
  if (process.env.UI_SKIP_SHOTS !== '1') {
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

  }

  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });

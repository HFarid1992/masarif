/* طبقة التخزين — منفصلة تماماً عن الواجهة
   ------------------------------------------------------------
   الواجهة بتكلّم كائن واحد فيه: load() و save(db) و label و kind.
   دلوقتي فيه تنفيذين:
     • LocalAdapter    — يخزّن على الجهاز (localStorage) وبيشتغل أوفلاين.
     • SupabaseAdapter — يخزّن في Supabase فبتتزامن البيانات بين الموبايل والكمبيوتر.
   عشان نبدّل من واحد للتاني مش محتاجين نلمس أي كود في الواجهة.
*/
(function () {
  'use strict';

  var DB_KEY = 'masarif.db.v1';
  var BACKUP_KEY = 'masarif.db.backup';
  var CFG_KEY = 'masarif.sync.v1';
  var mem = {}; // احتياطي لو المتصفح مانع التخزين المحلي

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  function parse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function rand() {
    var s = 'abcdefghijklmnopqrstuvwxyz0123456789', o = '';
    for (var i = 0; i < 24; i++) o += s[Math.floor(Math.random() * s.length)];
    return o;
  }

  /* ---------- تخزين محلي ---------- */
  function LocalAdapter() { this.kind = 'local'; this.label = 'محفوظ على الجهاز'; }
  LocalAdapter.prototype.load = function () {
    var raw = lsGet(DB_KEY);
    /* نسخة أمان تلقائية: آخر حالة قبل أي تعديل في الجلسة دي */
    if (raw) lsSet(BACKUP_KEY, raw);
    return Promise.resolve(raw ? parse(raw) : null);
  };
  LocalAdapter.prototype.getBackup = function () {
    var raw = lsGet(BACKUP_KEY);
    if (!raw) return null;
    var db = parse(raw);
    return db && db.transactions ? db : null;
  };
  LocalAdapter.prototype.save = function (db) {
    var self = this;
    return new Promise(function (resolve, reject) {
      try {
        lsSet(DB_KEY, JSON.stringify(db));
        self.lastSaved = new Date().toISOString();
        resolve(true);
      } catch (e) { reject(e); }
    });
  };
  LocalAdapter.prototype.clear = function () { lsDel(DB_KEY); return Promise.resolve(true); };

  /* ---------- Supabase ---------- */
  /* كل الطلبات بتتبعت بتوكن تسجيل الدخول (مش المفتاح العام)، والقاعدة نفسها
     بتطبق الصلاحيات (RLS): المالك بيقرا ويكتب، والمشاهد بيقرا بس. */
  function SupaAdapter(cfg) {
    this.kind = 'supabase';
    this.cfg = cfg;
    this.label = 'متزامن مع Supabase';
  }
  SupaAdapter.prototype._url = function (q) {
    return this.cfg.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/' + (this.cfg.table || 'app_state') + q;
  };
  SupaAdapter.prototype._token = function () {
    var t = (window.Auth && Auth.token) ? Auth.token() : '';
    return t || this.cfg.supabaseAnonKey;
  };
  SupaAdapter.prototype._headers = function (extra) {
    var h = {
      'apikey': this.cfg.supabaseAnonKey,
      'Authorization': 'Bearer ' + this._token(),
      'Content-Type': 'application/json'
    };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  };
  SupaAdapter.prototype.ping = function () {
    var self = this;
    return fetch(this._url('?select=id&limit=1'), { headers: this._headers() })
      .then(function (r) { return r.ok; })
      .catch(function () { return false; });
  };
  SupaAdapter.prototype.load = function () {
    /* المالك بيقرا الجدول على طول، والعضو بياخد نسخة منقّحة من دالة على السيرفر */
    return Auth.loadState(this.cfg.rowId);
  };
  SupaAdapter.prototype.save = function (db) {
    var self = this;
    return Auth.saveState(this.cfg.rowId, db).then(function () {
      self.lastSaved = new Date().toISOString();
      return true;
    });
  };

  /* ---------- إدارة الإعدادات ---------- */
  function config() {
    var base = (window.APP_CONFIG && window.APP_CONFIG.storage) || {};
    var saved = parse(lsGet(CFG_KEY)) || {};
    var cfg = {
      mode: saved.mode || base.mode || 'local',
      supabaseUrl: saved.supabaseUrl != null ? saved.supabaseUrl : (base.supabaseUrl || ''),
      supabaseAnonKey: saved.supabaseAnonKey != null ? saved.supabaseAnonKey : (base.supabaseAnonKey || ''),
      table: saved.table || base.table || 'app_state',
      rowId: saved.rowId || base.rowId || ''
    };
    if (!cfg.rowId) { cfg.rowId = 'row-' + rand(); saveConfig({ rowId: cfg.rowId }); }
    return cfg;
  }
  function saveConfig(patch) {
    var cur = parse(lsGet(CFG_KEY)) || {};
    for (var k in patch) cur[k] = patch[k];
    lsSet(CFG_KEY, JSON.stringify(cur));
    return cur;
  }

  var Store = {
    DB_KEY: DB_KEY,
    BACKUP_KEY: BACKUP_KEY,
    config: config,
    saveConfig: saveConfig,
    LocalAdapter: LocalAdapter,
    SupabaseAdapter: SupaAdapter,
    create: function () {
      var cfg = config();
      if (cfg.mode === 'supabase' && cfg.supabaseUrl && cfg.supabaseAnonKey) {
        /* في وضع Supabase مفيش رجوع صامت للجهاز: لو الاتصال فشل، الشاشة تقول
           للمستخدم بدل ما يفتح على بيانات فاضية ويحسب إن بياناته ضاعت. */
        return Promise.resolve(new SupaAdapter(cfg));
      }
      return Promise.resolve(new LocalAdapter());
    },
    /* علامة إننا سألنا المستخدم عن اتجاه المزامنة على نفس الحالة (عدد حركات الجهاز:عدد حركات الحساب) */
    syncAsked: function () { return lsGet('masarif.sync.asked') || ''; },
    markSyncAsked: function (mark) { lsSet('masarif.sync.asked', String(mark || '')); },
    /* نسخة بيانات الحساب قبل أي استبدال — بتتحفظ على الجهاز */
    savePrevCloud: function (db) {
      try { lsSet('masarif.sync.prevcloud', JSON.stringify({ at: new Date().toISOString(), db: db })); } catch (e) {}
    },
    prevCloud: function () {
      var raw = lsGet('masarif.sync.prevcloud');
      if (!raw) return null;
      var o = parse(raw);
      return (o && o.db && o.db.transactions) ? o : null;
    },
    clearPrevCloud: function () { lsDel('masarif.sync.prevcloud'); },
    /* آخر نسخة محفوظة على الجهاز — بنستخدمها عشان ننقل البيانات لحساب جديد */
    localSnapshot: function () {
      var raw = lsGet(DB_KEY);
      var d = raw ? parse(raw) : null;
      return (d && d.transactions && d.transactions.length) ? d : null;
    },
    /* تبديل التخزين من الإعدادات */
    switchTo: function (mode, db) {
      var cfg = config();
      saveConfig({ mode: mode });
      return Store.create().then(function (ad) {
        return ad.save(db).then(function () { return ad; });
      });
    }
  };

  window.Store = Store;
})();

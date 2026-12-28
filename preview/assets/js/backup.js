/* نسخة احتياطية مشفّرة اختياريًا (AES-GCM + PBKDF2) — كلها في المتصفح، مفيش أي حاجة بتتبعت للسيرفر */
(function () {
  'use strict';

  var ITER = 200000;
  var MARK = 'masarif-backup';

  function hasCrypto() {
    return !!(window.crypto && window.crypto.subtle && window.TextEncoder);
  }

  function b64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function unb64(str) {
    var s = atob(str), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function keyFrom(password, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  /* بيرجّع نص JSON — لو فيه باسورد يبقى مشفّر، ولو لأ يبقى عادي */
  function pack(db, password) {
    var plain = JSON.stringify(db, null, 2);
    if (!password) return Promise.resolve(plain);
    if (!hasCrypto()) return Promise.reject(new Error('التشفير مش مدعوم على المتصفح ده'));
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return keyFrom(password, salt).then(function (k) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(plain));
    }).then(function (ct) {
      return JSON.stringify({
        format: MARK, version: 1, encrypted: true, kdf: 'PBKDF2-SHA256', iterations: ITER,
        salt: b64(salt), iv: b64(iv), data: b64(ct)
      }, null, 2);
    });
  }

  function isEncrypted(obj) {
    return !!(obj && obj.encrypted === true && obj.format === MARK && obj.data && obj.salt && obj.iv);
  }

  function unpack(obj, password) {
    if (!isEncrypted(obj)) return Promise.resolve(obj);
    if (!hasCrypto()) return Promise.reject(new Error('التشفير مش مدعوم على المتصفح ده'));
    if (!password) { var e = new Error('الملف مشفّر — محتاج الباسورد'); e.needsPassword = true; return Promise.reject(e); }
    return keyFrom(password, unb64(obj.salt)).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(obj.iv) }, k, unb64(obj.data));
    }).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(buf));
    }).catch(function () {
      var err = new Error('الباسورد غلط أو الملف تالف');
      err.wrongPassword = true;
      throw err;
    });
  }

  window.Backup = { pack: pack, unpack: unpack, isEncrypted: isEncrypted, hasCrypto: hasCrypto };
})();

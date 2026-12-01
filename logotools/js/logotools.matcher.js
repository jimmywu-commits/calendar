/*!
 * LogoTools · matcher  v1.0.0
 * 檔名正規化 + 圖片池：讓工單上的「Logo圖檔路徑 / 品牌名稱」對到實際上傳的圖檔。
 *
 * 全域：window.LogoTools.matcher
 *
 *   var pool = LogoTools.matcher.createPool();
 *   pool.add('NOVA SPORTS.png', prepared);                // 以檔名建索引
 *   pool.find('11月/BOD/nova sports.png');                 // → prepared
 *   pool.match('BLUE WAVE (官方).png');                    // → { value, key, how:'exact'|'ext'|'fuzzy' } | null
 *
 * 比對順序（與原日曆專案一致）
 *   候選字串：原字串、路徑最後一段、去副檔名
 *   1. exact  正規化後完全相同
 *   2. ext    補上 .png / .jpg / .jpeg / .webp 後相同
 *   3. fuzzy  長度 ≥ 4 且不是通用字（logo、img…）時，互相包含即視為同一張
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};

  var IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|psd)[^.]*$/i; // 允許 「.png_」這類多一個字的副檔名
  var TRY_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
  var GENERIC_RE = /^(logo|logos|png|jpg|jpeg|webp|img|image|images|official|banner|素材|圖檔|圖片)$/;

  /** 去前後空白、移除所有空白與全/半形括號、轉小寫 */
  function normalize(s) {
    return String(s == null ? '' : s)
      .trim()
      .replace(/\s+/g, '')
      .replace(/[()（）]/g, '')
      .toLowerCase();
  }

  /** 去掉圖片副檔名（含 .png_ 這種變體） */
  function stripExt(name) {
    return String(name || '').replace(IMAGE_EXT_RE, '');
  }

  /** 取路徑最後一段（支援 / 與 \） */
  function baseName(path) {
    return String(path || '').split(/[\\/]/).pop() || '';
  }

  function isGenericToken(s) {
    var t = String(s || '').trim().toLowerCase();
    return !t || GENERIC_RE.test(t);
  }

  function candidatesOf(query) {
    var list = [];
    var push = function (v) { var k = normalize(v); if (k && list.indexOf(k) === -1) list.push(k); };
    var raw = String(query || '');
    push(raw);
    var last = baseName(raw);
    push(last);
    push(last.replace(/\.[^.]+$/, ''));
    push(stripExt(last));
    return list;
  }

  /**
   * 圖片池。key 一律是正規化後字串；同 key 先放先贏（與原專案行為一致）。
   */
  function Pool(options) {
    this.map = new Map();
    this.items = [];            // [{ name, value, path }]
    this.options = options || {};
  }

  Pool.prototype.put = function (key, value) {
    if (!key) return;
    if (!this.map.has(key) || this.options.overwrite) this.map.set(key, value);
  };

  /**
   * @param {string} fileName  檔名（可含路徑）
   * @param {*} value          要存的東西（通常是 core.process 的結果）
   * @param {Object} [meta]    { path: webkitRelativePath } → 也會把上層資料夾名稱加進去（只做備援）
   */
  Pool.prototype.add = function (fileName, value, meta) {
    var name = baseName(fileName);
    this.put(normalize(name), value);
    this.put(normalize(stripExt(name)), value);
    var path = meta && meta.path;
    if (path && this.options.folderKeys) {
      var parts = String(path).split('/').filter(Boolean);
      if (parts.length >= 2) this.put(normalize(parts[parts.length - 2]), value);
    }
    this.items.push({ name: name, value: value, path: path || '' });
    return this;
  };

  /** 依同一個 value 移除所有 key */
  Pool.prototype.remove = function (value) {
    var self = this;
    Array.from(this.map.entries()).forEach(function (e) { if (e[1] === value) self.map.delete(e[0]); });
    this.items = this.items.filter(function (it) { return it.value !== value; });
  };

  Pool.prototype.clear = function () { this.map.clear(); this.items = []; };

  Object.defineProperty(Pool.prototype, 'size', { get: function () { return this.items.length; } });

  /** @returns {{value:*, key:string, how:'exact'|'ext'|'fuzzy', query:string}|null} */
  Pool.prototype.match = function (query, options) {
    var o = options || {};
    var fuzzy = o.fuzzy !== false;
    var cands = candidatesOf(query);
    var i, j, t, hit;
    for (i = 0; i < cands.length; i++) {
      t = cands[i];
      if (this.map.has(t)) return { value: this.map.get(t), key: t, how: 'exact', query: query };
      for (j = 0; j < TRY_EXTS.length; j++) {
        hit = t + TRY_EXTS[j];
        if (this.map.has(hit)) return { value: this.map.get(hit), key: hit, how: 'ext', query: query };
      }
    }
    if (!fuzzy) return null;
    for (i = 0; i < cands.length; i++) {
      t = cands[i];
      if (t.length < 4 || isGenericToken(t)) continue;
      var entries = Array.from(this.map.entries());
      for (j = 0; j < entries.length; j++) {
        var k = entries[j][0];
        if (!k || k.length < 4 || isGenericToken(k)) continue;
        if (k.indexOf(t) !== -1 || t.indexOf(k) !== -1) return { value: entries[j][1], key: k, how: 'fuzzy', query: query };
      }
    }
    return null;
  };

  Pool.prototype.find = function (query, options) {
    var m = this.match(query, options);
    return m ? m.value : null;
  };

  /** 依序嘗試多個查詢字串（例如先 Logo圖檔路徑、再品牌名稱） */
  Pool.prototype.matchAny = function (queries, options) {
    var list = Array.isArray(queries) ? queries : [queries];
    for (var i = 0; i < list.length; i++) {
      if (!list[i]) continue;
      var m = this.match(list[i], options);
      if (m) return m;
    }
    return null;
  };

  /** 序列化（value 需可 JSON 化，例如只存 { url, backgroundColor }） */
  Pool.prototype.toJSON = function () { return { entries: Array.from(this.map.entries()), items: this.items }; };
  Pool.prototype.load = function (json) {
    this.map = new Map((json && json.entries) || []);
    this.items = (json && json.items) || [];
    return this;
  };

  function createPool(options) { return new Pool(options); }

  LT.matcher = {
    normalize: normalize,
    stripExt: stripExt,
    baseName: baseName,
    isGenericToken: isGenericToken,
    candidatesOf: candidatesOf,
    createPool: createPool,
    Pool: Pool,
    HOW_LABEL: { exact: '檔名完全比對', ext: '補副檔名比對', fuzzy: '模糊比對' }
  };
})(typeof window !== 'undefined' ? window : this);

/*!
 * LogoTools · ticket  v1.0.0
 * 工單（Excel / CSV）解析：找出表頭列，抽出每一列的 活動日 / 活動類型 / 品牌名稱 / Logo圖檔路徑。
 *
 * 全域：window.LogoTools.ticket
 *
 *   var t = await LogoTools.ticket.parseFile(file);        // .xlsx / .xls / .csv / .tsv / .txt
 *   t.rows  → [{ index, day, type, name, logo, raw }]
 *   t.sheet → 實際使用的頁簽；t.sheetNames → 所有可用頁簽（新→舊）
 *
 * Excel 依賴 SheetJS（window.XLSX）。頁面沒載入時會自動從 CDN 載入（需連網）；CSV 不需要任何外部套件。
 * 欄位名稱可用 options.columns 自訂別名，見 COLUMN_ALIASES。
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};

  var XLSX_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

  /** 欄位別名：先找「完全相同」，找不到再找「包含」 */
  var COLUMN_ALIASES = {
    logo: ['Logo圖檔路徑', 'Logo圖檔', 'Logo檔名', 'Logo檔案', 'Logo路徑', '圖檔路徑', '圖檔名稱', '圖檔', '檔名', 'Logo', 'file', 'filename', 'image'],
    name: ['品牌名稱', '品牌', '店家名稱', '賣場名稱', '活動名稱', '名稱', 'brand', 'name'],
    day:  ['活動日', '活動日期', '日期', '日', 'day', 'date'],
    type: ['活動類型', '類型', '版位', 'type', 'category']
  };

  var _xlsxPromise = null;
  function ensureXLSX(url) {
    if (global.XLSX) return Promise.resolve(global.XLSX);
    if (_xlsxPromise) return _xlsxPromise;
    _xlsxPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url || XLSX_CDN;
      s.async = true;
      s.onload = function () { global.XLSX ? resolve(global.XLSX) : reject(new Error('SheetJS 載入後找不到 XLSX')); };
      s.onerror = function () { _xlsxPromise = null; reject(new Error('Excel 解析套件載入失敗，請確認網路，或改用 CSV 工單')); };
      document.head.appendChild(s);
    });
    return _xlsxPromise;
  }

  /* ---------------- CSV ---------------- */

  /** RFC4180 CSV 解析（支援引號、引號內換行、"" 跳脫）；delimiter 預設自動判斷 , 或 \t */
  function parseCSV(text, delimiter) {
    var s = String(text || '').replace(/^﻿/, '');
    var d = delimiter || (s.split(/\r?\n/, 1)[0].indexOf('\t') !== -1 && s.split(/\r?\n/, 1)[0].indexOf(',') === -1 ? '\t' : ',');
    var rows = [], row = [], field = '', i = 0, inQ = false, ch;
    while (i < s.length) {
      ch = s[i];
      if (inQ) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQ = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQ = true; i++; continue; }
      if (ch === d) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  /** 以 UTF-8 解碼，失敗時退回 Big5（Excel 另存 CSV 常見） */
  function decodeText(buffer) {
    var bytes = new Uint8Array(buffer);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) {
      try { return new TextDecoder('big5').decode(bytes); }
      catch (e2) { return new TextDecoder('utf-8').decode(bytes); }
    }
  }

  /* ---------------- 共用 ---------------- */

  function normHeader(v) {
    return String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
  }

  function findColumns(row, aliases) {
    var cells = row.map(normHeader);
    var cols = {};
    Object.keys(aliases).forEach(function (field) {
      var list = aliases[field].map(normHeader);
      var idx = -1;
      for (var i = 0; i < list.length && idx === -1; i++) idx = cells.indexOf(list[i]);
      if (idx === -1) {
        for (var j = 0; j < list.length && idx === -1; j++) {
          if (list[j].length < 2) continue;
          for (var c = 0; c < cells.length; c++) {
            if (cells[c] && cells[c].indexOf(list[j]) !== -1) { idx = c; break; }
          }
        }
      }
      if (idx !== -1) cols[field] = idx;
    });
    // 同一欄不能同時當兩個欄位：優先序 logo > name > day > type
    var used = {};
    ['logo', 'name', 'day', 'type'].forEach(function (f) {
      if (cols[f] == null) return;
      if (used[cols[f]]) delete cols[f]; else used[cols[f]] = true;
    });
    return cols;
  }

  /** 各種日期表示 → 1~31 */
  function dayFromValue(v) {
    if (v == null || v === '') return null;
    if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getDate()) ? null : v.getDate();
    if (typeof v === 'number') {
      if (v >= 30000) {
        // Excel 序號日期（1900 系統）
        var dt = new Date(Math.round((v - 25569) * 86400000));
        return isNaN(dt.getUTCDate()) ? null : dt.getUTCDate();
      }
      var n = Math.floor(v);
      return n >= 1 && n <= 31 ? n : null;
    }
    var s = String(v).trim();
    if (!s) return null;
    var m1 = s.match(/(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/);
    if (m1) return parseInt(m1[3], 10);
    var m2 = s.match(/(\d{1,2})[\/\-.月](\d{1,2})/);
    if (m2) return parseInt(m2[2], 10);
    var m3 = s.match(/(\d{1,2})\D*$/);
    if (m3) { var d = parseInt(m3[1], 10); return d >= 1 && d <= 31 ? d : null; }
    return null;
  }

  function cellText(v) {
    if (v == null) return '';
    if (Object.prototype.toString.call(v) === '[object Date]') return v.toISOString().slice(0, 10);
    return String(v).trim();
  }

  /**
   * 從 2D 陣列找表頭並抽出資料列。
   * 至少要有 Logo 欄或名稱欄才算有效表頭。
   * 表頭之後遇到第一個「整列空白」就停止（工單下方常接著別的表格）。
   */
  function rowsFromMatrix(matrix, options) {
    var o = options || {};
    var aliases = mergeAliases(o.columns);
    var headerRow = -1, cols = null;
    for (var r = 0; r < matrix.length; r++) {
      var row = (matrix[r] || []).map(cellText);
      if (!row.some(Boolean)) continue;
      var found = findColumns(row, aliases);
      if (found.logo != null || (found.name != null && (found.day != null || found.type != null))) {
        headerRow = r; cols = found; break;
      }
    }
    if (headerRow === -1) return { headerRow: -1, columns: {}, headers: [], rows: [] };

    var headers = (matrix[headerRow] || []).map(cellText);
    var rows = [], seenData = false;
    for (var i = headerRow + 1; i < matrix.length; i++) {
      var raw = matrix[i] || [];
      var vals = raw.map(cellText);
      if (!vals.some(Boolean)) { if (seenData) break; else continue; }
      seenData = true;
      var item = {
        index: rows.length,
        sourceRow: i + 1,
        day: cols.day != null ? dayFromValue(raw[cols.day]) : null,
        type: cols.type != null ? vals[cols.type] || '' : '',
        name: cols.name != null ? vals[cols.name] || '' : '',
        logo: cols.logo != null ? vals[cols.logo] || '' : '',
        raw: {}
      };
      headers.forEach(function (h, k) { if (h) item.raw[h] = vals[k] || ''; });
      if (!item.name && item.logo && LT.matcher) item.name = LT.matcher.stripExt(LT.matcher.baseName(item.logo));
      if (!item.logo && !item.name) continue;
      rows.push(item);
    }
    return { headerRow: headerRow, columns: cols, headers: headers, rows: rows };
  }

  function mergeAliases(custom) {
    var out = {};
    Object.keys(COLUMN_ALIASES).forEach(function (k) {
      out[k] = (custom && custom[k] ? [].concat(custom[k]) : []).concat(COLUMN_ALIASES[k]);
    });
    return out;
  }

  /** 直接解析 CSV 文字 */
  function parseCSVText(text, options) {
    var matrix = parseCSV(text, options && options.delimiter);
    var res = rowsFromMatrix(matrix, options);
    res.sheet = 'CSV';
    res.sheetNames = ['CSV'];
    res.candidates = res.rows.length ? ['CSV'] : [];
    return res;
  }

  /**
   * 解析工單檔案
   * @param {File|Blob} file
   * @param {Object} [options] { sheet: 指定頁簽, columns: 自訂欄位別名, xlsxUrl: SheetJS 位置 }
   */
  async function parseFile(file, options) {
    var o = options || {};
    var name = (file && file.name) || '';
    var buf = await file.arrayBuffer();
    var head = new Uint8Array(buf.slice(0, 4));
    var isZip = head[0] === 0x50 && head[1] === 0x4B;              // xlsx
    var isOle = head[0] === 0xD0 && head[1] === 0xCF;              // xls
    var res;

    if (isZip || isOle || /\.(xlsx|xlsm|xls)$/i.test(name)) {
      var XLSX = await ensureXLSX(o.xlsxUrl);
      var wb = XLSX.read(buf, { type: 'array', cellDates: true });
      // 工單頁簽通常一直往後加 → 反轉，最新的排前面
      var names = (wb.SheetNames || []).slice().reverse();
      var parsed = names.map(function (sn) {
        var matrix = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
        var r = rowsFromMatrix(matrix, o);
        r.sheet = sn;
        return r;
      });
      var candidates = parsed.filter(function (p) { return p.rows.length; });
      var chosen = (o.sheet && parsed.filter(function (p) { return p.sheet === o.sheet; })[0]) || candidates[0] || parsed[0];
      res = chosen || { headerRow: -1, columns: {}, headers: [], rows: [], sheet: '' };
      res.sheetNames = names;
      res.candidates = candidates.map(function (p) { return p.sheet; });
      res._all = parsed;
    } else {
      res = parseCSVText(decodeText(buf), o);
    }
    res.fileName = name;
    if (res.headerRow === -1) {
      var err = new Error('工單找不到表頭：至少需要「Logo圖檔路徑」或「品牌名稱」欄位');
      err.result = res;
      throw err;
    }
    return res;
  }

  /** 把 rows 轉回 CSV（含 BOM，Excel 直接開不會亂碼） */
  function toCSV(rows, headers) {
    var h = headers || ['活動日', '活動類型', '品牌名稱', 'Logo圖檔路徑'];
    var esc = function (v) { var s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var lines = [h.map(esc).join(',')];
    rows.forEach(function (r) { lines.push([r.day, r.type, r.name, r.logo].map(esc).join(',')); });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  LT.ticket = {
    XLSX_CDN: XLSX_CDN,
    COLUMN_ALIASES: COLUMN_ALIASES,
    ensureXLSX: ensureXLSX,
    parseFile: parseFile,
    parseCSV: parseCSV,
    parseCSVText: parseCSVText,
    rowsFromMatrix: rowsFromMatrix,
    dayFromValue: dayFromValue,
    toCSV: toCSV
  };
})(typeof window !== 'undefined' ? window : this);

/*!
 * LogoTools demo · 示範素材產生器（只給 demo 頁用，正式專案不需要）
 *
 * 用 Canvas 即時畫出 9 張「虛構品牌」Logo，刻意涵蓋各種情境：
 *   實色底 JPG、透明底 PNG、白底大留白、PSD、副檔名錯誤（.png_）、直式、超寬、漸層底（不該裁）
 * 再搭配一份工單（含一列找不到圖檔 → 待補），讓「一鍵 Demo」與手動上傳走完全相同的流程。
 *
 * 全域：window.LogoToolsDemo
 */
(function (global) {
  'use strict';

  var FONT = '"Segoe UI", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", system-ui, sans-serif';

  /** 工單內容（與 demo/sample-ticket.csv 相同） */
  var TICKET_ROWS = [
    { day: 1,  type: '超級品牌日', name: '晨光咖啡',       logo: '11月/BOD/晨光咖啡.jpg',   note: '實色深底 JPG：路徑只取最後一段比對' },
    { day: 2,  type: '今日旗艦店', name: 'NOVA SPORTS',   logo: 'nova sports.png',         note: '透明底 PNG：大小寫、空白不影響比對' },
    { day: 3,  type: '超級品牌日', name: '綠野生活',       logo: '綠野生活_LOGO.jpg',        note: '白底大留白 JPG' },
    { day: 4,  type: '今日旗艦店', name: 'BLUE WAVE',     logo: 'BLUE WAVE (官方).png',    note: '工單多寫了字 → 模糊比對' },
    { day: 5,  type: '超級品牌日', name: 'PIXEL 3C',      logo: 'PIXEL 3C.psd',            note: 'PSD 檔直接讀合併影像' },
    { day: 6,  type: '今日旗艦店', name: 'MOMO KIDS',     logo: 'MOMO KIDS.png',           note: '實際檔名是 .png_ → 看檔頭辨識' },
    { day: 7,  type: '超級品牌日', name: 'STELLA BEAUTY', logo: 'Stella Beauty.png',       note: '直式 Logo → 高度貼齊' },
    { day: 8,  type: '今日旗艦店', name: 'URBAN.ONE',     logo: 'URBAN.ONE.png',           note: '超寬 Logo → 自動改寬度貼齊' },
    { day: 9,  type: '超級品牌日', name: 'AURORA 極光',    logo: 'AURORA極光.jpg',           note: '漸層底：背景不明確 → 不裁切' },
    { day: 10, type: '今日旗艦店', name: '鮮果園',         logo: '鮮果園.png',               note: '沒有圖檔 → 待補' }
  ];

  function ticketCSV() {
    return global.LogoTools.ticket.toCSV(TICKET_ROWS);
  }

  /* ---------------- 畫布小工具 ---------------- */

  function sheet(w, h, bg) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    ctx.textBaseline = 'alphabetic';
    return { c: c, ctx: ctx };
  }

  function text(ctx, str, x, y, size, color, opts) {
    var o = opts || {};
    ctx.save();
    ctx.font = (o.style || '') + ' ' + (o.weight || 800) + ' ' + size + 'px ' + FONT;
    ctx.fillStyle = color;
    ctx.textAlign = o.align || 'left';
    if (o.spacing && 'letterSpacing' in ctx) ctx.letterSpacing = o.spacing + 'px';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function star(ctx, cx, cy, r, color, rot) {
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(rot || 0);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 ? r * 0.45 : r, a = Math.PI / 5 * i - Math.PI / 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }

  /* ---------------- 9 張示範 Logo ---------------- */

  var DRAW = [
    {
      name: '晨光咖啡.jpg', type: 'image/jpeg',
      draw: function () {
        var s = sheet(1200, 800, '#3b2418'), x = s.ctx;
        x.fillStyle = '#f3e3c3'; x.beginPath(); x.arc(420, 400, 92, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#3b2418'; x.beginPath(); x.ellipse(420, 400, 38, 58, Math.PI / 5, 0, Math.PI * 2); x.fill();
        x.strokeStyle = '#f3e3c3'; x.lineWidth = 8; x.beginPath(); x.moveTo(396, 360); x.bezierCurveTo(440, 390, 400, 420, 444, 444); x.stroke();
        text(x, '晨光咖啡', 540, 410, 96, '#f3e3c3', { weight: 900 });
        text(x, 'MORNING ROAST', 544, 466, 32, '#d9a65f', { weight: 700, spacing: 6 });
        return s.c;
      }
    },
    {
      name: 'NOVA SPORTS.png', type: 'image/png',
      draw: function () {
        var s = sheet(1600, 1000, null), x = s.ctx;
        text(x, 'NOVA', 300, 430, 210, '#111', { weight: 900, style: 'italic' });
        x.strokeStyle = '#e5322d'; x.lineWidth = 26; x.lineCap = 'round';
        x.beginPath(); x.moveTo(300, 480); x.bezierCurveTo(560, 560, 860, 470, 1010, 300); x.stroke();
        text(x, 'SPORTS', 312, 590, 64, '#111', { weight: 800, spacing: 22 });
        return s.c;
      }
    },
    {
      name: '綠野生活_LOGO.jpg', type: 'image/jpeg',
      draw: function () {
        var s = sheet(1000, 1000, '#ffffff'), x = s.ctx;
        x.fillStyle = '#2e9e5b';
        x.beginPath(); x.moveTo(255, 540); x.quadraticCurveTo(250, 420, 360, 410); x.quadraticCurveTo(370, 520, 255, 540); x.fill();
        x.fillStyle = '#7cc36b';
        x.beginPath(); x.moveTo(255, 540); x.quadraticCurveTo(200, 460, 230, 400); x.quadraticCurveTo(290, 460, 255, 540); x.fill();
        text(x, '綠野生活', 390, 505, 88, '#1f6b3f', { weight: 900 });
        text(x, 'GREEN LIFE', 394, 556, 30, '#5a9f72', { weight: 700, spacing: 8 });
        return s.c;
      }
    },
    {
      name: 'BLUE WAVE.png', type: 'image/png',
      draw: function () {
        var s = sheet(1400, 700, '#1677ff'), x = s.ctx;
        x.strokeStyle = '#ffffff'; x.lineCap = 'round';
        for (var k = 0; k < 3; k++) {
          x.lineWidth = 14 - k * 3; x.globalAlpha = 1 - k * 0.25;
          x.beginPath();
          for (var i = 0; i <= 120; i++) {
            var px = 330 + i * 2.2, py = 300 + k * 34 + Math.sin(i / 120 * Math.PI * 2) * 26;
            x[i ? 'lineTo' : 'moveTo'](px, py);
          }
          x.stroke();
        }
        x.globalAlpha = 1;
        text(x, 'BLUE WAVE', 640, 395, 120, '#ffffff', { weight: 900 });
        return s.c;
      }
    },
    {
      name: 'PIXEL 3C.psd', type: 'psd',
      draw: function () {
        var s = sheet(800, 500, '#e53935'), x = s.ctx;
        var on = [1, 1, 0, 1, 0, 1, 1, 1, 1];
        x.fillStyle = '#ffffff';
        on.forEach(function (v, i) { if (v) x.fillRect(180 + (i % 3) * 34, 196 + Math.floor(i / 3) * 34, 28, 28); });
        text(x, 'PIXEL 3C', 310, 288, 86, '#ffffff', { weight: 900 });
        return s.c;
      }
    },
    {
      name: 'MOMO KIDS.png_', type: 'image/png',
      draw: function () {
        var s = sheet(1000, 700, '#ffd43b'), x = s.ctx;
        star(x, 300, 300, 46, '#ff7a00', 0.2);
        star(x, 712, 452, 30, '#ff7a00', -0.3);
        text(x, 'MOMO', 500, 380, 150, '#1b1b1b', { weight: 900, align: 'center' });
        text(x, 'KIDS', 500, 462, 70, '#1b1b1b', { weight: 800, align: 'center', spacing: 18 });
        return s.c;
      }
    },
    {
      name: 'Stella Beauty.png', type: 'image/png',
      draw: function () {
        var s = sheet(900, 1200, '#fde2e4'), x = s.ctx;
        x.strokeStyle = '#b83b5e'; x.lineWidth = 10;
        x.beginPath(); x.arc(450, 420, 110, 0, Math.PI * 2); x.stroke();
        text(x, 'S', 450, 470, 140, '#b83b5e', { weight: 700, align: 'center', style: 'italic' });
        text(x, 'STELLA', 450, 660, 96, '#7a2140', { weight: 800, align: 'center', spacing: 8 });
        text(x, 'BEAUTY', 450, 730, 44, '#b83b5e', { weight: 700, align: 'center', spacing: 24 });
        return s.c;
      }
    },
    {
      name: 'URBAN.ONE.png', type: 'image/png',
      draw: function () {
        var s = sheet(2000, 600, null), x = s.ctx;
        text(x, 'URBAN.ONE', 1000, 330, 200, '#1f2a44', { weight: 900, align: 'center', spacing: 10 });
        x.fillStyle = '#00b4d8'; x.fillRect(280, 368, 1440, 16);
        return s.c;
      }
    },
    {
      name: 'AURORA極光.jpg', type: 'image/jpeg',
      draw: function () {
        var s = sheet(1200, 700, null), x = s.ctx;
        var g = x.createLinearGradient(0, 0, 1200, 700);
        g.addColorStop(0, '#5b2a86'); g.addColorStop(0.35, '#2f6fde'); g.addColorStop(0.7, '#19c3a6'); g.addColorStop(1, '#f06595');
        x.fillStyle = g; x.fillRect(0, 0, 1200, 700);
        var r = x.createRadialGradient(300, 120, 10, 300, 120, 520);
        r.addColorStop(0, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = r; x.fillRect(0, 0, 1200, 700);
        text(x, 'AURORA 極光', 600, 395, 110, '#ffffff', { weight: 900, align: 'center' });
        return s.c;
      }
    }
  ];

  /* ---------------- 輸出成 File ---------------- */

  function toBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('toBlob 失敗')); }, type, quality);
    });
  }

  /** 產生最簡 PSD（RGB 8-bit、Raw 不壓縮）— 只為了示範 PSD 解碼 */
  function canvasToPsd(canvas) {
    var w = canvas.width, h = canvas.height, n = w * h;
    var data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    var size = 26 + 4 + 4 + 4 + 2 + n * 3;
    var buf = new Uint8Array(size), v = new DataView(buf.buffer);
    buf.set([56, 66, 80, 83]);       // '8BPS'
    v.setUint16(4, 1);               // version
    v.setUint16(12, 3);              // channels
    v.setUint32(14, h); v.setUint32(18, w);
    v.setUint16(22, 8);              // depth
    v.setUint16(24, 3);              // RGB
    var p = 26;
    v.setUint32(p, 0); p += 4;       // color mode data
    v.setUint32(p, 0); p += 4;       // image resources
    v.setUint32(p, 0); p += 4;       // layer & mask
    v.setUint16(p, 0); p += 2;       // compression: raw
    for (var c = 0; c < 3; c++) for (var i = 0; i < n; i++) buf[p++] = data[i * 4 + c];
    return buf;
  }

  var _cache = null;
  /** @returns {Promise<File[]>} */
  async function createFiles() {
    if (_cache) return _cache.slice();
    var files = [];
    for (var i = 0; i < DRAW.length; i++) {
      var d = DRAW[i], canvas = d.draw(), blob;
      if (d.type === 'psd') blob = new Blob([canvasToPsd(canvas)], { type: 'image/vnd.adobe.photoshop' });
      else blob = await toBlob(canvas, d.type, 0.92);
      files.push(new File([blob], d.name, { type: /\.png_$/.test(d.name) ? '' : blob.type, lastModified: Date.now() }));
    }
    _cache = files;
    return files.slice();
  }

  /* ---------------- 示範素材包 ZIP（store，不壓縮） ---------------- */

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /** @param {Array<{name:string, bytes:Uint8Array}>} entries */
  function makeZip(entries) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    entries.forEach(function (e) {
      var name = enc.encode(e.name), crc = crc32(e.bytes), len = e.bytes.length;
      var lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); lv.setUint16(10, dosTime, true); lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, len, true); lv.setUint32(22, len, true);
      lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true); lh.set(name, 30);
      parts.push(lh, e.bytes);
      var ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, len, true); cv.setUint32(24, len, true);
      cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); ch.set(name, 46);
      central.push(ch);
      offset += lh.length + len;
    });
    var cdSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  }

  async function buildZip() {
    var files = await createFiles();
    var entries = [{ name: 'logotools-demo/工單範例.csv', bytes: new TextEncoder().encode(ticketCSV()) }];
    for (var i = 0; i < files.length; i++) {
      entries.push({ name: 'logotools-demo/logos/' + files[i].name, bytes: new Uint8Array(await files[i].arrayBuffer()) });
    }
    return makeZip(entries);
  }

  global.LogoToolsDemo = {
    TICKET_ROWS: TICKET_ROWS,
    ticketCSV: ticketCSV,
    createFiles: createFiles,
    buildZip: buildZip,
    canvasToPsd: canvasToPsd
  };
})(typeof window !== 'undefined' ? window : this);

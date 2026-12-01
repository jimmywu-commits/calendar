/*!
 * LogoTools · core  v1.0.0
 * 影像處理核心：檔案格式辨識 → PSD 解碼 → 判斷背景色 → 抓實際範圍 → 裁切
 *
 * 不依賴任何框架，只需要瀏覽器 Canvas。
 * 全域：window.LogoTools.core
 *
 * 主要 API
 *   await LogoTools.core.process(fileOrBlobOrUrl, options)   → PreparedLogo
 *   await LogoTools.core.processFiles(files, options)         → { items, loaded, cropped, failed, errors }
 *   LogoTools.core.analyze(imageData, width, height, options) → 範圍與背景色分析結果（同步、純計算）
 *   LogoTools.core.sampleEdgeColor(imgOrCanvas)               → 舊圖補救用的邊緣取色
 *
 * 設計原則
 *   - 裁切只改變畫布矩形，不去背、不改色、不改透明度。
 *   - 四邊背景不夠一致時「不猜」：維持原圖，不裁切。
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};
  LT.version = LT.version || '1.0.0';

  var DEFAULTS = {
    analysisMaxSize: 900,        // 分析用縮圖最長邊（px），越大越精準但越慢
    tolerance: 48,               // 與背景色的 RGB 歐氏距離容許差；JPEG 雜訊多可調高，吃到 Logo 就調低
    minEdgeRatio: 0.18,          // 四邊「主色」至少要佔四邊取樣的比例，否則視為背景不明確
    alphaThreshold: 12,          // alpha 大於此值才算可見像素
    transparentEdgeRatio: 0.06,  // 四邊透明像素比例超過此值 → 視為透明底圖
    paddingRatio: 0,             // 裁切後外擴留白（以裁切後長邊為基準的比例，0.05 = 5%）
    keepThreshold: 0.985,        // 裁切後寬高仍 ≥ 原圖 98.5% → 視為不需裁切
    fallbackBackground: 'rgb(255, 255, 255)', // 透明底 / 背景不明確時要回填的顏色
    maxPixels: 14000000,         // PSD 最大像素數保護
    outputType: 'image/png',     // 裁切結果輸出格式（建議 PNG 保留透明）
    outputQuality: 0.95,
    keepSource: false            // true → 結果附帶 source（原始 canvas），方便做預覽；用完請自行釋放
  };

  /* ------------------------------------------------------------------ *
   * 1. 檔案格式辨識（看檔頭，不看副檔名 → 「logo.png_」「無副檔名」都能讀）
   * ------------------------------------------------------------------ */
  function sniffFormat(bytes) {
    if (!bytes || !bytes.length) return '';
    var b = bytes;
    if (b.length >= 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10) return 'png';
    if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpg';
    if (b.length >= 6 && ascii(b, 0, 3) === 'GIF') return 'gif';
    if (b.length >= 2 && b[0] === 66 && b[1] === 77) return 'bmp';
    if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp';
    if (b.length >= 4 && ascii(b, 0, 4) === '8BPS') return 'psd';
    return '';
  }

  function ascii(bytes, start, end) {
    var s = '';
    for (var i = start; i < end && i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function mimeOf(format) {
    return ({ png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', psd: 'image/vnd.adobe.photoshop' })[format] || '';
  }

  /* ------------------------------------------------------------------ *
   * 2. PSD 合併影像解碼（8-bit；RGB / 灰階 / CMYK / 索引色；Raw / RLE / ZIP）
   * ------------------------------------------------------------------ */
  function decodePackBitsRow(bytes, start, length, expected) {
    var out = new Uint8Array(expected), p = start, end = start + length, q = 0;
    while (p < end && q < expected) {
      var n = (bytes[p++] << 24) >> 24;
      if (n >= 0) {
        var count = n + 1;
        if (p + count > end) throw new Error('PSD RLE 資料不完整');
        out.set(bytes.subarray(p, p + count), q);
        p += count; q += count;
      } else if (n !== -128) {
        if (p >= end) throw new Error('PSD RLE 資料不完整');
        var run = 1 - n, value = bytes[p++];
        out.fill(value, q, Math.min(expected, q + run));
        q += run;
      }
    }
    if (q < expected) throw new Error('PSD RLE 解碼長度不足');
    return out;
  }

  async function decodePsd(bytes, options) {
    var opts = options || {};
    var maxPixels = opts.maxPixels || DEFAULTS.maxPixels;
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var has = function (p, n) { return p >= 0 && p + n <= bytes.length; };
    var u16 = function (p) { if (!has(p, 2)) throw new Error('PSD 檔案資料不完整'); return view.getUint16(p, false); };
    var u32 = function (p) { if (!has(p, 4)) throw new Error('PSD 檔案資料不完整'); return view.getUint32(p, false); };

    if (ascii(bytes, 0, 4) !== '8BPS' || u16(4) !== 1) throw new Error('目前只支援 PSD v1（PSB 請另存 PSD 或 PNG）');
    var channels = u16(12), height = u32(14), width = u32(18), depth = u16(22), mode = u16(24);
    if (!width || !height || width * height > maxPixels) throw new Error('PSD 尺寸過大，請先另存較小 PNG');
    if (depth !== 8) throw new Error('目前支援 PSD 8-bit 合併影像（這張是 ' + depth + '-bit）');
    if (!channels || channels > 5) throw new Error('PSD 色版數量不支援');
    if ([1, 2, 3, 4].indexOf(mode) === -1) throw new Error('PSD 色彩模式 ' + mode + ' 不支援');

    var p = 26;
    var colorLen = u32(p); p += 4;
    if (!has(p, colorLen)) throw new Error('PSD 色彩資訊不完整');
    var colorStart = p; p += colorLen;
    var resourcesLen = u32(p); p += 4;
    if (!has(p, resourcesLen)) throw new Error('PSD 資源資料不完整');
    p += resourcesLen;
    var layerLen = u32(p); p += 4;
    if (!has(p, layerLen)) throw new Error('PSD 圖層資料不完整');
    p += layerLen;
    var compression = u16(p); p += 2;

    var pixelCount = width * height, total = pixelCount * channels;
    var planes = [];
    for (var c0 = 0; c0 < channels; c0++) planes.push(new Uint8Array(pixelCount));

    if (compression === 0) {
      if (!has(p, total)) throw new Error('PSD Raw 影像資料不完整');
      for (var c1 = 0; c1 < channels; c1++) { planes[c1].set(bytes.subarray(p, p + pixelCount)); p += pixelCount; }
    } else if (compression === 1) {
      var rowCount = channels * height;
      if (!has(p, rowCount * 2)) throw new Error('PSD RLE 表格不完整');
      var lengths = new Uint16Array(rowCount);
      for (var i = 0; i < rowCount; i++, p += 2) lengths[i] = u16(p);
      for (var c2 = 0; c2 < channels; c2++) {
        for (var y = 0; y < height; y++) {
          var len = lengths[c2 * height + y];
          if (!has(p, len)) throw new Error('PSD RLE 影像資料不完整');
          planes[c2].set(decodePackBitsRow(bytes, p, len, width), y * width);
          p += len;
        }
      }
    } else if (compression === 2 || compression === 3) {
      if (typeof DecompressionStream !== 'function') throw new Error('此瀏覽器不支援 PSD ZIP，請使用最新版 Chrome／Edge');
      var stream = new Blob([bytes.subarray(p)]).stream().pipeThrough(new DecompressionStream('deflate'));
      var raw = new Uint8Array(await new Response(stream).arrayBuffer());
      if (raw.length < total) throw new Error('PSD ZIP 影像資料不完整');
      if (compression === 3) {
        for (var c3 = 0; c3 < channels; c3++) {
          for (var y3 = 0; y3 < height; y3++) {
            var rowStart = c3 * pixelCount + y3 * width;
            for (var x3 = 1; x3 < width; x3++) raw[rowStart + x3] = (raw[rowStart + x3] + raw[rowStart + x3 - 1]) & 255;
          }
        }
      }
      for (var c4 = 0; c4 < channels; c4++) planes[c4].set(raw.subarray(c4 * pixelCount, (c4 + 1) * pixelCount));
    } else {
      throw new Error('PSD 壓縮格式 ' + compression + ' 不支援');
    }

    var canvas = makeCanvas(width, height);
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var image = ctx.createImageData(width, height), out = image.data;
    var palette = (mode === 2 && colorLen >= 768) ? bytes.subarray(colorStart, colorStart + 768) : null;
    if (mode === 2 && !palette) throw new Error('PSD 索引色調色盤不完整');

    for (var k = 0, q = 0; k < pixelCount; k++, q += 4) {
      var r = 0, g = 0, b = 0, a = 255;
      if (mode === 3) { r = planes[0][k]; g = planes[1][k]; b = planes[2][k]; if (channels >= 4) a = planes[3][k]; }
      else if (mode === 1) { r = g = b = planes[0][k]; if (channels >= 2) a = planes[1][k]; }
      else if (mode === 2) { var ix = planes[0][k]; r = palette[ix]; g = palette[256 + ix]; b = palette[512 + ix]; if (channels >= 2) a = planes[1][k]; }
      else if (mode === 4 && channels >= 4) {
        var cc = planes[0][k] / 255, mm = planes[1][k] / 255, yy = planes[2][k] / 255, kk = planes[3][k] / 255;
        r = 255 * (1 - cc) * (1 - kk); g = 255 * (1 - mm) * (1 - kk); b = 255 * (1 - yy) * (1 - kk);
        if (channels >= 5) a = planes[4][k];
      } else throw new Error('PSD 合併影像色版不完整');
      out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = a;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  /* ------------------------------------------------------------------ *
   * 3. 任意輸入 → canvas
   * ------------------------------------------------------------------ */
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function loadImageElement(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (!/^(data:|blob:)/i.test(url)) img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('圖片載入失敗')); };
      img.src = url;
    });
  }

  async function rasterToCanvas(bytes, format) {
    var blob = new Blob([bytes], { type: mimeOf(format) });
    var drawable, w, h, cleanup = null;
    try {
      if (typeof createImageBitmap !== 'function') throw new Error('no createImageBitmap');
      drawable = await createImageBitmap(blob);
      w = drawable.width; h = drawable.height;
      cleanup = function () { if (drawable.close) drawable.close(); };
    } catch (e) {
      var url = URL.createObjectURL(blob);
      try {
        drawable = await loadImageElement(url);
        w = drawable.naturalWidth; h = drawable.naturalHeight;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    var canvas = makeCanvas(w, h);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(drawable, 0, 0);
    if (cleanup) cleanup();
    return canvas;
  }

  /**
   * 把各種輸入轉成 { canvas, format, name }
   * 支援：File / Blob / ArrayBuffer / Uint8Array / 圖片 URL(含 dataURL) / HTMLImageElement / HTMLCanvasElement / ImageBitmap
   */
  async function toCanvas(input, options) {
    var name = (input && input.name) || '';
    if (input == null) throw new Error('沒有輸入圖片');

    if (typeof HTMLCanvasElement !== 'undefined' && input instanceof HTMLCanvasElement) {
      return { canvas: input, format: 'canvas', name: name };
    }
    if ((typeof HTMLImageElement !== 'undefined' && input instanceof HTMLImageElement) ||
        (typeof ImageBitmap !== 'undefined' && input instanceof ImageBitmap)) {
      if (input.decode && input instanceof HTMLImageElement && !input.complete) await input.decode();
      var w = input.naturalWidth || input.width, h = input.naturalHeight || input.height;
      var c = makeCanvas(w, h);
      c.getContext('2d', { willReadFrequently: true }).drawImage(input, 0, 0);
      return { canvas: c, format: 'image', name: name || input.alt || '' };
    }

    var bytes;
    if (typeof input === 'string') {
      var res = await fetch(input);
      if (!res.ok) throw new Error('圖片下載失敗（HTTP ' + res.status + '）');
      bytes = new Uint8Array(await res.arrayBuffer());
      name = name || decodeURIComponent(String(input).split(/[?#]/)[0].split('/').pop() || '');
      if (/^data:/i.test(input)) name = '';
    } else if (input instanceof ArrayBuffer) {
      bytes = new Uint8Array(input);
    } else if (ArrayBuffer.isView(input)) {
      bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    } else if (typeof Blob !== 'undefined' && input instanceof Blob) {
      bytes = new Uint8Array(await input.arrayBuffer());
    } else {
      throw new Error('不支援的輸入型別');
    }

    var format = sniffFormat(bytes);
    if (!format) throw new Error('檔案內容不是支援的圖片（PNG / JPG / WebP / GIF / BMP / PSD）');
    var canvas = format === 'psd' ? await decodePsd(bytes, options) : await rasterToCanvas(bytes, format);
    return { canvas: canvas, format: format, name: name };
  }

  /* ------------------------------------------------------------------ *
   * 4. 分析：判斷背景色 + 抓實際 Logo 範圍
   * ------------------------------------------------------------------ */
  /**
   * @param {ImageData} imageData
   * @returns {{x,y,w,h,cropped:boolean,mode:'transparent'|'solid'|'uncertain'|'empty',
   *            backgroundColor:string|null, edgeRatio:number}}
   *   mode = transparent → 透明底，依 alpha 找範圍
   *   mode = solid       → 四邊有一致底色，從四邊 flood-fill 掉背景後找範圍
   *   mode = uncertain   → 四邊顏色太雜，不裁切（不猜）
   *   mode = empty       → 整張都是背景
   */
  function analyze(imageData, w, h, options) {
    var o = assign({}, DEFAULTS, options);
    var d = imageData.data, n = w * h;
    var step = Math.max(1, Math.floor(Math.max(w, h) / 900));
    var bins = new Map();

    // 4-1 取四邊像素，RGB 各量化成 16 階後統計「主色」
    var add = function (i) {
      var p = i * 4;
      if (d[p + 3] < 16) return;
      var key = (d[p] >> 4) + ',' + (d[p + 1] >> 4) + ',' + (d[p + 2] >> 4);
      var b = bins.get(key);
      if (!b) { b = { n: 0, r: 0, g: 0, b: 0 }; bins.set(key, b); }
      b.n++; b.r += d[p]; b.g += d[p + 1]; b.b += d[p + 2];
    };
    var x, y;
    for (x = 0; x < w; x += step) { add(x); add((h - 1) * w + x); }
    for (y = step; y < h; y += step) { add(y * w); add(y * w + w - 1); }

    var dominant = null, edgeCount = 0;
    bins.forEach(function (b) { edgeCount += b.n; if (!dominant || b.n > dominant.n) dominant = b; });
    var edgeRatio = dominant ? dominant.n / Math.max(1, edgeCount) : 0;

    // 4-2 四邊是否大量透明
    var transparent = 0, total = 0;
    for (x = 0; x < w; x += step) {
      if (d[x * 4 + 3] < 16) transparent++;
      if (d[((h - 1) * w + x) * 4 + 3] < 16) transparent++;
      total += 2;
    }
    for (y = step; y < h; y += step) {
      if (d[(y * w) * 4 + 3] < 16) transparent++;
      if (d[(y * w + w - 1) * 4 + 3] < 16) transparent++;
      total += 2;
    }
    var hasTransparency = total > 0 && transparent / total > o.transparentEdgeRatio;
    var isSolid = !hasTransparency && dominant && edgeRatio >= o.minEdgeRatio;

    var backgroundColor = isSolid
      ? 'rgb(' + Math.round(dominant.r / dominant.n) + ', ' + Math.round(dominant.g / dominant.n) + ', ' + Math.round(dominant.b / dominant.n) + ')'
      : null;

    var minX = w, minY = h, maxX = -1, maxY = -1, i, px;
    var alphaT = o.alphaThreshold;

    if (hasTransparency) {
      // 4-3a 透明底：alpha 範圍就是 Logo 範圍
      for (y = 0; y < h; y++) {
        for (x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > alphaT) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
    } else if (isSolid) {
      // 4-3b 實色底：從四邊 flood-fill「接近背景色」的像素，剩下沒被填到的就是 Logo
      var bg0 = dominant.r / dominant.n, bg1 = dominant.g / dominant.n, bg2 = dominant.b / dominant.n;
      var tol2 = o.tolerance * o.tolerance;
      var queue = new Uint32Array(n), visited = new Uint8Array(n), head = 0, tail = 0;
      var qualifies = function (k) {
        var q = k * 4;
        if (d[q + 3] < 16) return true;
        var dr = d[q] - bg0, dg = d[q + 1] - bg1, db = d[q + 2] - bg2;
        return dr * dr + dg * dg + db * db <= tol2;
      };
      var seed = function (k) {
        if (k >= 0 && k < n && !visited[k] && qualifies(k)) { visited[k] = 1; queue[tail++] = k; }
      };
      for (x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
      for (y = 1; y < h - 1; y++) { seed(y * w); seed(y * w + w - 1); }
      while (head < tail) {
        i = queue[head++]; x = i % w;
        if (x > 0) seed(i - 1);
        if (x < w - 1) seed(i + 1);
        if (i >= w) seed(i - w);
        if (i < n - w) seed(i + w);
      }
      for (i = 0; i < n; i++) {
        px = i * 4;
        if (!visited[i] && d[px + 3] > alphaT) {
          x = i % w; y = (i / w) | 0;
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    } else {
      // 4-3c 四邊背景不一致 → 不猜，保留原圖
      return { x: 0, y: 0, w: w, h: h, cropped: false, mode: 'uncertain', backgroundColor: null, edgeRatio: edgeRatio };
    }

    var mode = hasTransparency ? 'transparent' : 'solid';
    if (maxX < minX || maxY < minY) {
      return { x: 0, y: 0, w: w, h: h, cropped: false, mode: 'empty', backgroundColor: backgroundColor, edgeRatio: edgeRatio };
    }
    var cropW = maxX - minX + 1, cropH = maxY - minY + 1;
    if (cropW >= w * o.keepThreshold && cropH >= h * o.keepThreshold) {
      return { x: 0, y: 0, w: w, h: h, cropped: false, mode: mode, backgroundColor: backgroundColor, edgeRatio: edgeRatio };
    }
    return { x: minX, y: minY, w: cropW, h: cropH, cropped: true, mode: mode, backgroundColor: backgroundColor, edgeRatio: edgeRatio };
  }

  /* ------------------------------------------------------------------ *
   * 5. 主流程：process()
   * ------------------------------------------------------------------ */
  /**
   * @typedef {Object} PreparedLogo
   * @property {string}  name               原始檔名
   * @property {string}  format             實際格式（png/jpg/webp/gif/bmp/psd…）
   * @property {string}  url                裁切後圖片 dataURL（可直接放進 <img> 或 JSON 暫存）
   * @property {HTMLCanvasElement} canvas   裁切後 canvas
   * @property {number}  width, height      裁切後尺寸
   * @property {number}  originalWidth, originalHeight
   * @property {{x,y,w,h}} crop             在原圖上的裁切範圍
   * @property {boolean} cropped            是否真的有裁切
   * @property {string}  mode               transparent | solid | uncertain | empty
   * @property {string}  backgroundColor    要回填到 Logo 容器的背景色（已套用 fallback）
   * @property {string|null} detectedBackground  偵測到的原始背景色（透明/不明確時為 null）
   * @property {string}  backgroundSource   edge（四邊主色）| transparent（透明底→fallback）| fallback（不明確→fallback）
   * @property {HTMLCanvasElement} [source] keepSource=true 時附帶原圖 canvas
   */
  async function process(input, options) {
    var o = assign({}, DEFAULTS, options);
    var loaded = await toCanvas(input, o);
    var source = loaded.canvas;
    var sw = source.width, sh = source.height;

    // 先縮成分析用小圖（最長邊 analysisMaxSize），加快速度
    var scale = Math.min(1, o.analysisMaxSize / Math.max(sw, sh));
    var analysis = source;
    if (scale < 1) {
      analysis = makeCanvas(sw * scale, sh * scale);
      analysis.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, analysis.width, analysis.height);
    }
    var actx = analysis.getContext('2d', { willReadFrequently: true });
    var data = actx.getImageData(0, 0, analysis.width, analysis.height);
    var found = analyze(data, analysis.width, analysis.height, o);

    // 換算回原圖座標
    var sx = analysis.width / sw, sy = analysis.height / sh;
    var x = Math.max(0, Math.floor(found.x / sx));
    var y = Math.max(0, Math.floor(found.y / sy));
    var right = Math.min(sw, Math.ceil((found.x + found.w) / sx));
    var bottom = Math.min(sh, Math.ceil((found.y + found.h) / sy));

    if (found.cropped && o.paddingRatio > 0) {
      var pad = Math.round(Math.max(right - x, bottom - y) * o.paddingRatio);
      x = Math.max(0, x - pad); y = Math.max(0, y - pad);
      right = Math.min(sw, right + pad); bottom = Math.min(sh, bottom + pad);
    }
    if (!found.cropped) { x = 0; y = 0; right = sw; bottom = sh; }

    var crop = makeCanvas(right - x, bottom - y);
    crop.getContext('2d').drawImage(source, x, y, crop.width, crop.height, 0, 0, crop.width, crop.height);

    var backgroundSource = found.backgroundColor ? 'edge' : (found.mode === 'transparent' ? 'transparent' : 'fallback');
    var result = {
      name: loaded.name || (input && input.name) || '',
      format: loaded.format,
      url: crop.toDataURL(o.outputType, o.outputQuality),
      canvas: crop,
      width: crop.width,
      height: crop.height,
      cropWidth: crop.width,
      cropHeight: crop.height,
      originalWidth: sw,
      originalHeight: sh,
      crop: { x: x, y: y, w: crop.width, h: crop.height },
      cropped: !!found.cropped,
      mode: found.mode,
      edgeRatio: found.edgeRatio,
      detectedBackground: found.backgroundColor,
      backgroundColor: found.backgroundColor || o.fallbackBackground,
      backgroundSource: backgroundSource
    };
    if (o.keepSource) result.source = source;
    return result;
  }

  /**
   * 批次處理。逐張處理並讓出主執行緒，方便 UI 顯示進度。
   * @param {Array<File>} files
   * @param {Object} options  同 process()，另加 onProgress(done, total, file, result|null, error|null)
   */
  async function processFiles(files, options) {
    var list = Array.prototype.slice.call(files || []);
    var o = options || {};
    var out = { items: [], loaded: 0, cropped: 0, failed: 0, errors: [] };
    for (var i = 0; i < list.length; i++) {
      var f = list[i], res = null, err = null;
      try {
        res = await process(f, o);
        out.items.push({ file: f, result: res });
        out.loaded++;
        if (res.cropped) out.cropped++;
      } catch (e) {
        err = e;
        out.failed++;
        out.errors.push({ file: f, error: e });
      }
      if (typeof o.onProgress === 'function') {
        try { o.onProgress(i + 1, list.length, f, res, err); } catch (e2) { /* ignore */ }
      }
      await nextFrame();
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 6. 舊圖補救：沒有預先處理過的 <img>，用渲染後的邊緣主色當背景
   *    （忽略接近純白的像素，避免把白底 + 黑字誤判）
   * ------------------------------------------------------------------ */
  function sampleEdgeColor(imgOrCanvas, options) {
    var o = assign({ fallback: null, transparentColor: 'rgb(255, 255, 255)' }, options);
    try {
      var w = imgOrCanvas.naturalWidth || imgOrCanvas.width || 0;
      var h = imgOrCanvas.naturalHeight || imgOrCanvas.height || 0;
      if (!w || !h) return o.fallback;
      var s = Math.min(1, 96 / Math.max(w, h));
      var c = makeCanvas(w * s, h * s);
      var ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(imgOrCanvas, 0, 0, c.width, c.height);
      var data = ctx.getImageData(0, 0, c.width, c.height).data;
      var bins = new Map(), edge = 0, clear = 0;
      var add = function (x, y) {
        var p = (y * c.width + x) * 4, a = data[p + 3];
        edge++;
        if (a < 16) { clear++; return; }
        var r = data[p], g = data[p + 1], b = data[p + 2];
        if (r >= 245 && g >= 245 && b >= 245) return;
        var key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
        var it = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
        it.n++; it.r += r; it.g += g; it.b += b;
        bins.set(key, it);
      };
      var x, y;
      for (x = 0; x < c.width; x++) { add(x, 0); add(x, c.height - 1); }
      for (y = 1; y < c.height - 1; y++) { add(0, y); add(c.width - 1, y); }
      if (edge > 0 && clear / edge > 0.06) return o.transparentColor;
      var dom = null;
      bins.forEach(function (it) { if (!dom || it.n > dom.n) dom = it; });
      if (!dom || dom.n < 2) return o.fallback;
      return 'rgb(' + Math.round(dom.r / dom.n) + ', ' + Math.round(dom.g / dom.n) + ', ' + Math.round(dom.b / dom.n) + ')';
    } catch (e) {
      return o.fallback; // 跨網域圖片會 taint canvas，直接放棄
    }
  }

  /* ------------------------------------------------------------------ *
   * 小工具
   * ------------------------------------------------------------------ */
  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) target[k] = src[k];
    }
    return target;
  }

  // 讓出主執行緒（讓 UI 更新進度）。不用 requestAnimationFrame：分頁在背景時 rAF 會暫停，批次會卡住。
  var _yieldChannel = null, _yieldQueue = [];
  function nextFrame() {
    return new Promise(function (resolve) {
      if (typeof MessageChannel !== 'function') { setTimeout(resolve, 0); return; }
      if (!_yieldChannel) {
        _yieldChannel = new MessageChannel();
        _yieldChannel.port1.onmessage = function () { var fn = _yieldQueue.shift(); if (fn) fn(); };
      }
      _yieldQueue.push(resolve);
      _yieldChannel.port2.postMessage(0);
    });
  }

  /** 'rgb(1, 2, 3)' / '#abc' / '#aabbcc' → [r,g,b] ；失敗回傳 null */
  function parseColor(str) {
    var s = String(str || '').trim(), m;
    if ((m = s.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i))) return [+m[1], +m[2], +m[3]];
    if ((m = s.match(/^#([0-9a-f]{3})$/i))) return m[1].split('').map(function (h) { return parseInt(h + h, 16); });
    if ((m = s.match(/^#([0-9a-f]{6})$/i))) return [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); });
    return null;
  }

  function toHex(color) {
    var c = parseColor(color);
    if (!c) return '';
    return '#' + c.map(function (v) { return ('0' + Math.max(0, Math.min(255, v)).toString(16)).slice(-2); }).join('').toUpperCase();
  }

  /** 依背景亮度建議文字色（深底白字、淺底黑字） */
  function readableText(color) {
    var c = parseColor(color);
    if (!c) return '#111';
    var lum = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
    return lum > 0.6 ? '#111' : '#fff';
  }

  LT.core = {
    DEFAULTS: DEFAULTS,
    sniffFormat: sniffFormat,
    mimeOf: mimeOf,
    decodePsd: decodePsd,
    toCanvas: toCanvas,
    analyze: analyze,
    process: process,
    processFiles: processFiles,
    sampleEdgeColor: sampleEdgeColor,
    parseColor: parseColor,
    toHex: toHex,
    readableText: readableText
  };
})(typeof window !== 'undefined' ? window : this);

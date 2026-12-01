/*!
 * LogoTools demo · 頁面串接
 * 示範如何把 core / matcher / ticket / slot / editor / hint 組成完整流程。
 * 正式專案可參考 README「整合範例」，不需要複製這支檔案。
 */
(function () {
  'use strict';

  var LT = window.LogoTools;
  var DEMO = window.LogoToolsDemo;
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    demoBtn: $('demoBtn'), ticketBtn: $('ticketBtn'), imagesBtn: $('imagesBtn'), folderBtn: $('folderBtn'), clearBtn: $('clearBtn'),
    ticketInput: $('ticketInput'), imagesInput: $('imagesInput'), folderInput: $('folderInput'),
    sheetPick: $('sheetPick'), sheetSelect: $('sheetSelect'),
    ticketName: $('ticketName'), imgCount: $('imgCount'),
    dlCsv: $('dlCsv'), dlZip: $('dlZip'),
    insetRange: $('insetRange'), insetOut: $('insetOut'),
    tolRange: $('tolRange'), tolOut: $('tolOut'), wheelMode: $('wheelMode'),
    status: $('status'), statusText: $('statusText'), progressBar: $('progressBar'),
    chips: $('chips'), canvas: $('ltCanvas'), cells: $('cells'), canvasEmpty: $('canvasEmpty'), canvasTop: $('canvasTop'),
    pipeList: $('pipeList')
  };

  var state = {
    files: [],          // 原始圖片 File（調整參數時重新處理用）
    items: [],          // [{ id, file, prepared, preview, origin }]
    pool: LT.matcher.createPool(),
    ticket: null,
    ticketFile: null,
    runId: 0,
    seq: 0
  };

  var TYPE_COLORS = [
    { test: /超級品牌日/, color: 'var(--orange)' },
    { test: /今日旗艦店/, color: 'var(--teal)' }
  ];

  /* ------------------------------------------------------------------ *
   * 初始化：內縮、編輯器、畫布旁提醒
   * ------------------------------------------------------------------ */
  LT.slot.setInset(0.8);

  var editor = LT.editor.attach({
    root: els.canvas,
    removable: true,
    removeTarget: function (slot) { return slot.closest('.bar') || slot; },
    processOptions: { tolerance: +els.tolRange.value, keepSource: true },
    onReplace: function (slot, prepared, file) {
      var item = makeItem(file, prepared, 'replace');
      state.items.unshift(item);
      slot.dataset.itemId = item.id;
      var cell = slot.closest('.cell');
      if (cell) {
        var m = cell.querySelector('.match');
        if (m) { m.className = 'match match--exact'; m.textContent = '手動更換'; }
      }
      renderPipeline();
      updateChips();
      setStatus('已更換「' + file.name + '」：' + describe(prepared), 'ok');
    },
    onError: function (err) { setStatus('Logo 讀取失敗：' + (err.message || err), 'error'); }
  });

  var hint = LT.hint.attach(els.canvas, { placement: 'auto' });

  els.canvas.addEventListener('lt:change', function (e) {
    var t = e.detail && e.detail.type;
    if (t === 'pending' || t === 'remove' || t === 'restore' || t === 'image') updateChips();
  });

  /* ------------------------------------------------------------------ *
   * 狀態列
   * ------------------------------------------------------------------ */
  function setStatus(text, kind) {
    els.statusText.textContent = text;
    els.status.classList.toggle('is-error', kind === 'error');
    els.status.classList.toggle('is-ok', kind === 'ok');
  }
  function setProgress(ratio) {
    els.progressBar.style.width = Math.round(Math.max(0, Math.min(1, ratio)) * 100) + '%';
  }
  function setBusy(busy) {
    [els.demoBtn, els.ticketBtn, els.imagesBtn, els.folderBtn, els.clearBtn].forEach(function (b) { b.disabled = busy; });
  }

  /* ------------------------------------------------------------------ *
   * 圖片處理
   * ------------------------------------------------------------------ */
  function previewOf(canvas, max) {
    var m = max || 520, s = Math.min(1, m / Math.max(canvas.width, canvas.height));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(canvas.width * s));
    c.height = Math.max(1, Math.round(canvas.height * s));
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  function makeItem(file, prepared, origin) {
    var preview = prepared.source ? previewOf(prepared.source) : prepared.url;
    delete prepared.source; // 預覽做完就釋放原圖
    return { id: 'it' + (++state.seq), file: file, prepared: prepared, preview: preview, origin: origin || 'import' };
  }

  function processOptions() {
    return { tolerance: +els.tolRange.value, keepSource: true };
  }

  function isSystemFile(f) {
    return /^\./.test(f.name) || /^(thumbs\.db|desktop\.ini)$/i.test(f.name);
  }

  async function reprocessAll() {
    var run = ++state.runId;
    var files = state.files.slice();
    if (!files.length) { state.items = []; rebuildPool(); render(); return; }
    setBusy(true);
    setProgress(0);
    var items = [], failed = [];
    var res = await LT.core.processFiles(files, Object.assign(processOptions(), {
      onProgress: function (done, total, file, result, err) {
        if (run !== state.runId) return;
        setProgress(done / total);
        setStatus('偵測背景 / 裁切中 ' + done + ' / ' + total + '：' + file.name);
        if (result) items.push(makeItem(file, result, 'import'));
        if (err) failed.push(file.name + '（' + (err.message || err) + '）');
      }
    }));
    if (run !== state.runId) return; // 已被新的處理取代
    // 保留右鍵更換的紀錄，其餘以這次結果為準
    state.items = state.items.filter(function (it) { return it.origin === 'replace'; }).concat(items);
    rebuildPool();
    var applied = render();
    setBusy(false);
    var msg = 'Logo 已裁切 ' + res.cropped + ' / ' + res.loaded + ' 張';
    if (state.ticket) msg += '，套用 ' + applied.applied + ' 格、待補 ' + applied.pending + ' 格';
    if (failed.length) msg += '；略過 ' + failed.length + ' 個不支援檔案：' + failed.join('、');
    setStatus(msg, failed.length ? 'error' : 'ok');
    return applied;
  }

  function rebuildPool() {
    state.pool.clear();
    state.items.forEach(function (it) {
      if (it.origin === 'import') state.pool.add(it.file.name, it, { path: it.file.webkitRelativePath });
    });
    els.imgCount.textContent = String(state.files.length);
  }

  /* ------------------------------------------------------------------ *
   * 畫布
   * ------------------------------------------------------------------ */
  function rowsToRender() {
    if (state.ticket && state.ticket.rows.length) {
      return state.ticket.rows.slice().sort(function (a, b) {
        if (a.day == null && b.day == null) return a.index - b.index;
        if (a.day == null) return 1;
        if (b.day == null) return -1;
        return a.day - b.day || a.index - b.index;
      });
    }
    // 沒有工單：每張圖一格
    return state.items.filter(function (it) { return it.origin === 'import'; }).map(function (it, i) {
      return { index: i, day: null, type: '', name: LT.matcher.stripExt(it.file.name), logo: it.file.name };
    });
  }

  function colorOf(type) {
    for (var i = 0; i < TYPE_COLORS.length; i++) if (TYPE_COLORS[i].test.test(type || '')) return TYPE_COLORS[i].color;
    return type ? 'var(--violet)' : 'var(--orange)';
  }

  function render() {
    var rows = rowsToRender();
    var stats = { applied: 0, pending: 0 };
    els.cells.textContent = '';
    state.items.forEach(function (it) { it.uses = []; });

    rows.forEach(function (row) {
      var color = colorOf(row.type);
      var cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.setProperty('--c', color);

      var head = document.createElement('div');
      head.className = 'cell-head';
      var day = document.createElement('span');
      day.className = 'cell-day';
      if (row.day != null) { day.textContent = row.day; var sm = document.createElement('small'); sm.textContent = '日'; day.appendChild(sm); }
      else day.textContent = '—';
      var type = document.createElement('span');
      type.className = 'cell-type';
      type.innerHTML = '<i></i>';
      type.appendChild(document.createTextNode(row.type || '未分類'));
      head.append(day, type);

      var bar = document.createElement('div');
      bar.className = 'bar';
      var slot = LT.slot.create({ className: 'lt-slot--pill', key: row.name });
      bar.appendChild(slot);

      var foot = document.createElement('div');
      foot.className = 'cell-foot';
      var name = document.createElement('span');
      name.className = 'cell-name';
      name.textContent = row.name || row.logo;
      name.title = row.logo ? 'Logo圖檔路徑：' + row.logo : '';
      var match = document.createElement('span');

      var m = state.pool.matchAny([row.logo, row.name]);
      if (m) {
        var item = m.value;
        LT.slot.setImage(slot, item.prepared, { silent: true });
        slot.dataset.itemId = item.id;
        item.uses.push({ row: row, how: m.how, cell: cell });
        match.className = 'match match--' + m.how;
        match.textContent = LT.matcher.HOW_LABEL[m.how];
        stats.applied++;
      } else {
        match.className = 'match match--none';
        match.textContent = state.items.length ? '找不到圖檔 → 待補' : '等待匯入 Logo';
        stats.pending++;
      }
      foot.append(name, match);
      cell.append(head, bar, foot);
      els.cells.appendChild(cell);
    });

    var empty = rows.length === 0;
    els.canvasEmpty.hidden = !empty;
    els.canvasTop.hidden = empty;
    renderPipeline();
    updateChips();
    hint.update();
    return stats;
  }

  function updateChips() {
    var slots = Array.prototype.slice.call(els.cells.querySelectorAll('.lt-slot'));
    var visible = slots.filter(function (s) { return !LT.slot.isRemoved(s, s.closest('.bar')); });
    var applied = visible.filter(LT.slot.hasImage).length;
    var pending = visible.length - applied;
    var rows = state.ticket ? state.ticket.rows.length : 0;
    els.chips.innerHTML =
      '<span class="chip">工單 <b>' + rows + '</b> 列</span>' +
      '<span class="chip">圖片 <b>' + state.files.length + '</b> 張</span>' +
      '<span class="chip chip--ok">已套用 <b>' + applied + '</b></span>' +
      '<span class="chip chip--warn">待補 <b>' + pending + '</b></span>' +
      (slots.length - visible.length ? '<span class="chip">已移除 <b>' + (slots.length - visible.length) + '</b></span>' : '');
  }

  /* ------------------------------------------------------------------ *
   * 處理流程明細
   * ------------------------------------------------------------------ */
  function describe(p) {
    if (p.mode === 'uncertain') return '背景不明確，保留原圖';
    if (!p.cropped) return '已貼齊邊界，無需裁切';
    return p.originalWidth + '×' + p.originalHeight + ' → ' + p.width + '×' + p.height;
  }

  function stateBadge(p) {
    if (p.mode === 'uncertain') return ['state--warn', '背景不明確・保留原圖'];
    if (p.mode === 'empty') return ['state--muted', '整張都是背景'];
    if (!p.cropped) return ['state--muted', '已貼齊邊界・無需裁切'];
    if (p.mode === 'transparent') return ['state--info', '透明底・已裁切'];
    return ['state--ok', '實色底・已裁切'];
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function stepBox(n, label) {
    var box = el('div', 'pstep');
    var l = el('div', 'pstep-label');
    var i = el('i', null, String(n));
    l.append(i, document.createTextNode(label));
    box.appendChild(l);
    return box;
  }

  function shotWithFrame(item, showFrame) {
    var p = item.prepared;
    var shot = el('span', 'shot');
    var img = new Image();
    img.src = item.preview;
    img.alt = '';
    shot.appendChild(img);
    if (showFrame) {
      var f = el('span', 'frame');
      f.style.left = (p.crop.x / p.originalWidth * 100) + '%';
      f.style.top = (p.crop.y / p.originalHeight * 100) + '%';
      f.style.width = (p.crop.w / p.originalWidth * 100) + '%';
      f.style.height = (p.crop.h / p.originalHeight * 100) + '%';
      shot.appendChild(f);
    }
    return shot;
  }

  function miniSlot(prepared, bg, color) {
    var bar = el('div', 'bar');
    bar.style.setProperty('--c', color);
    var slot = document.createElement('div');
    slot.className = 'lt-slot lt-slot--pill';
    slot.setAttribute('data-lt-static', '');
    bar.appendChild(slot);
    LT.slot.mount(slot);
    LT.slot.setImage(slot, prepared, { backgroundColor: bg, silent: true });
    return bar;
  }

  function renderPipeline() {
    var list = els.pipeList;
    list.textContent = '';
    if (!state.items.length) {
      list.appendChild(el('div', 'pipe-empty', '匯入圖片或按「一鍵 Demo」後，這裡會逐張列出：判斷背景色 → 抓範圍裁切 → 內縮放入 → 背景回填。'));
      return;
    }
    var insetPct = Math.round(LT.slot.getInset() * 100);
    state.items.forEach(function (item) {
      var p = item.prepared;
      var card = el('article', 'pcard');
      card.dataset.itemId = item.id;

      // header
      var head = el('div', 'pcard-head');
      head.appendChild(el('span', 'pcard-name', item.file.name));
      head.appendChild(el('span', 'tag', String(p.format).toUpperCase()));
      if (item.origin === 'replace') head.appendChild(el('span', 'tag tag--replace', '手動更換'));
      var b = stateBadge(p);
      head.appendChild(el('span', 'state ' + b[0], b[1]));
      var uses = item.uses || [];
      var useText = item.origin === 'replace' ? '手動放入畫布'
        : uses.length ? '對應工單：' + uses.map(function (u) { return (u.row.day != null ? u.row.day + ' 日 ' : '') + (u.row.name || u.row.logo) + '（' + LT.matcher.HOW_LABEL[u.how] + '）'; }).join('、')
        : (state.ticket ? '工單沒有用到這張圖' : '');
      if (useText) head.appendChild(el('span', 'pcard-use', useText));
      card.appendChild(head);

      var steps = el('div', 'psteps');
      var barColor = uses[0] ? colorOf(uses[0].row.type) : 'var(--orange)';

      // ① 判斷背景色
      var s1 = stepBox(1, '判斷背景色並保存');
      var v1 = el('div', 'pview');
      v1.appendChild(shotWithFrame(item, false));
      var sw = el('span', 'swatch');
      var dot = el('i');
      if (p.detectedBackground) dot.style.background = p.detectedBackground; else dot.className = 'is-clear';
      sw.append(dot, document.createTextNode(p.detectedBackground ? LT.core.toHex(p.detectedBackground) : (p.mode === 'transparent' ? '透明' : '不明確')));
      v1.appendChild(sw);
      var c1 = el('div', 'pcap');
      if (p.backgroundSource === 'edge') c1.innerHTML = '四邊主色佔 <b>' + Math.round(p.edgeRatio * 100) + '%</b> → 保存 <code>' + p.backgroundColor + '</code>';
      else if (p.backgroundSource === 'transparent') c1.innerHTML = '四邊為<b>透明</b> → 保存預設白 <code>' + p.backgroundColor + '</code>';
      else c1.innerHTML = '四邊主色只佔 <b>' + Math.round(p.edgeRatio * 100) + '%</b>，不猜 → 保存預設白';
      s1.append(v1, c1);

      // ② 抓實際範圍並裁切
      var s2 = stepBox(2, '抓實際範圍並裁切');
      var v2 = el('div', 'pview');
      v2.appendChild(shotWithFrame(item, true));
      var c2 = el('div', 'pcap');
      if (p.cropped) {
        var cut = 1 - (p.width * p.height) / (p.originalWidth * p.originalHeight);
        c2.innerHTML = '<b>' + p.originalWidth + '×' + p.originalHeight + '</b> → <b>' + p.width + '×' + p.height + '</b>，裁掉 ' + Math.round(cut * 100) + '% 空白';
      } else {
        c2.innerHTML = p.mode === 'uncertain' ? '背景不一致，<b>不裁切</b>以免切到 Logo' : '內容已貼齊邊界，<b>不需裁切</b>';
      }
      s2.append(v2, c2);

      // ③ 放入範圍・內縮
      var s3 = stepBox(3, '放入範圍・內縮 ' + insetPct + '%');
      var v3 = el('div', 'pview pview--plain');
      v3.appendChild(miniSlot(p, '#fff', barColor));
      var c3 = el('div', 'pcap');
      var fitW = (p.width / p.height) * 41 > 117;
      c3.innerHTML = (fitW ? '太寬 → <b>寬度貼齊</b>' : '<b>高度貼齊</b>') + '，再縮到 ' + insetPct + '%（尚未回填）';
      s3.append(v3, c3);

      // ④ 背景色回填
      var s4 = stepBox(4, '背景色回填');
      var v4 = el('div', 'pview pview--plain');
      v4.appendChild(miniSlot(p, p.backgroundColor, barColor));
      var c4 = el('div', 'pcap');
      c4.innerHTML = '容器底色 = <code>' + LT.core.toHex(p.backgroundColor) + '</code>，內縮留白與原圖底色無縫';
      s4.append(v4, c4);

      steps.append(s1, s2, s3, s4);
      card.appendChild(steps);

      // footer
      var foot = el('div', 'pcard-foot');
      foot.appendChild(el('span', 'note', describe(p)));
      if (uses.length || item.origin === 'replace') {
        var locate = el('button', 'mini-btn', '在畫布中定位');
        locate.type = 'button';
        locate.addEventListener('click', function () { locateItem(item); });
        foot.appendChild(locate);
      }
      var dl = el('button', 'mini-btn', '下載裁切 PNG');
      dl.type = 'button';
      dl.addEventListener('click', function () { download(p.url, LT.matcher.stripExt(item.file.name) + '_crop.png'); });
      foot.appendChild(dl);
      card.appendChild(foot);

      list.appendChild(card);
    });
  }

  function locateItem(item) {
    var slots = els.cells.querySelectorAll('.lt-slot[data-item-id="' + item.id + '"]');
    if (!slots.length) return;
    var cell = slots[0].closest('.cell');
    cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
    Array.prototype.forEach.call(slots, function (s) {
      var c = s.closest('.cell');
      c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash');
      setTimeout(function () { c.classList.remove('is-flash'); }, 1600);
    });
  }

  /* ------------------------------------------------------------------ *
   * 匯入
   * ------------------------------------------------------------------ */
  async function importImages(fileList, replaceAll) {
    var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return !isSystemFile(f); });
    if (!files.length) return;
    if (replaceAll) state.files = files;
    else {
      // 同名覆蓋，其餘追加
      var byName = new Map(state.files.map(function (f) { return [f.name, f]; }));
      files.forEach(function (f) { byName.set(f.name, f); });
      state.files = Array.from(byName.values());
    }
    var r = await reprocessAll();
    if (r) hint.notify('已套用 ' + r.applied + ' 個 Logo', r.pending ? r.pending + ' 格待補，右鍵可手動更換' : '全部對應完成');
  }

  async function importTicket(file, sheet) {
    setBusy(true);
    setStatus('讀取工單：' + file.name + '…');
    try {
      var t = await LT.ticket.parseFile(file, { sheet: sheet });
      state.ticket = t;
      state.ticketFile = file;
      els.ticketName.textContent = file.name + (t.sheet && t.sheet !== 'CSV' ? '（' + t.sheet + '）' : '');
      renderSheetPicker(t);
      var r = render();
      setStatus('工單 ' + t.rows.length + ' 列' + (state.files.length ? '，套用 ' + r.applied + ' 格、待補 ' + r.pending + ' 格' : '；接著匯入 Logo 圖片即可自動對應'), 'ok');
    } catch (err) {
      setStatus('工單讀取失敗：' + (err.message || err), 'error');
    } finally {
      setBusy(false);
    }
  }

  function renderSheetPicker(t) {
    var names = t.candidates || [];
    els.sheetPick.hidden = names.length < 2;
    els.sheetSelect.textContent = '';
    names.forEach(function (n) {
      var o = document.createElement('option');
      o.value = n; o.textContent = n;
      if (n === t.sheet) o.selected = true;
      els.sheetSelect.appendChild(o);
    });
  }

  async function runDemo() {
    clearAll(true);
    setBusy(true);
    setProgress(0);
    setStatus('① 讀取示範工單…');
    var t = LT.ticket.parseCSVText(DEMO.ticketCSV());
    t.fileName = '示範工單.csv';
    state.ticket = t;
    state.ticketFile = null;
    els.ticketName.textContent = '示範工單.csv（' + t.rows.length + ' 列）';
    setStatus('② 產生 9 張示範 Logo（PNG / JPG / PSD / .png_）…');
    state.files = await DEMO.createFiles();
    var r = await reprocessAll();
    if (r) hint.notify('Demo 完成：套用 ' + r.applied + ' 個 Logo', r.pending + ' 格待補（示範找不到圖檔的情況）');
    if (window.matchMedia('(max-width: 900px)').matches) els.canvas.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearAll(silent) {
    state.runId++;
    state.files = [];
    state.items = [];
    state.ticket = null;
    state.ticketFile = null;
    state.pool.clear();
    els.ticketName.textContent = '尚未匯入';
    els.imgCount.textContent = '0';
    els.sheetPick.hidden = true;
    setProgress(0);
    render();
    setBusy(false);
    if (!silent) setStatus('已清除');
  }

  function download(url, name) {
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ------------------------------------------------------------------ *
   * 事件
   * ------------------------------------------------------------------ */
  function openPicker(input) { input.value = ''; input.click(); }

  els.demoBtn.addEventListener('click', runDemo);
  els.ticketBtn.addEventListener('click', function () { openPicker(els.ticketInput); });
  els.imagesBtn.addEventListener('click', function () { openPicker(els.imagesInput); });
  els.folderBtn.addEventListener('click', function () { openPicker(els.folderInput); });
  els.clearBtn.addEventListener('click', function () { clearAll(false); });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-action="demo"]');
    if (t) runDemo();
  });

  els.ticketInput.addEventListener('change', function () { var f = this.files[0]; if (f) importTicket(f); });
  els.imagesInput.addEventListener('change', function () { importImages(this.files, false); });
  els.folderInput.addEventListener('change', function () { importImages(this.files, true); });
  els.sheetSelect.addEventListener('change', function () { if (state.ticketFile) importTicket(state.ticketFile, this.value); });

  els.dlCsv.addEventListener('click', function (e) {
    e.preventDefault();
    var url = URL.createObjectURL(new Blob([DEMO.ticketCSV()], { type: 'text/csv;charset=utf-8' }));
    download(url, '工單範例.csv');
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });
  els.dlZip.addEventListener('click', async function (e) {
    e.preventDefault();
    setStatus('打包示範素材中…');
    var blob = await DEMO.buildZip();
    var url = URL.createObjectURL(blob);
    download(url, 'logotools-demo.zip');
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    setStatus('已下載示範素材包：解壓後可用「匯入工單」＋「匯入 Logo 資料夾」測試手動流程', 'ok');
  });

  els.insetRange.addEventListener('input', function () {
    var v = +this.value;
    LT.slot.setInset(v / 100);
    els.insetOut.textContent = v + '%';
    Array.prototype.forEach.call(document.querySelectorAll('.js-inset'), function (n) { n.textContent = v + '%'; });
    Array.prototype.forEach.call(document.querySelectorAll('.pstep:nth-child(3) .pstep-label'), function (n) {
      n.lastChild.textContent = '放入範圍・內縮 ' + v + '%';
    });
  });

  var tolTimer = 0;
  els.tolRange.addEventListener('input', function () {
    els.tolOut.textContent = this.value;
    editor.set('processOptions', processOptions());
    clearTimeout(tolTimer);
    if (state.files.length) tolTimer = setTimeout(reprocessAll, 380);
  });

  els.wheelMode.addEventListener('change', function () {
    var v = this.value || null;
    editor.set('wheelModifier', v);
    hint.set('wheelModifierLabel', v === 'alt' ? 'Alt' : v === 'ctrl' ? 'Ctrl' : '');
  });

  render();
  setStatus('就緒：按「一鍵 Demo」或匯入工單 / Logo 圖片');
})();

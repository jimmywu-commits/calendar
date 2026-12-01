/*!
 * LogoTools · hint  v1.0.0
 * 畫布旁的「動態提醒 ICON」：
 *   - 自動貼在畫布右側（空間不夠改左側；再不夠就縮成圓鈕停在畫布右上角）
 *   - 平常輪播 3 個操作提示動畫（滾輪縮放 / 拖曳縮放 / 右鍵編輯）
 *   - 游標移到 Logo 上 → 切到對應提示並即時顯示縮放 %；移到「待補」→ 提示右鍵更換
 *   - 換圖成功會閃一下「已自動裁切並套用」
 *   - 本身不在畫布內，並帶 data-html2canvas-ignore，不會被截圖輸出
 *
 * 全域：window.LogoTools.hint
 *
 *   var hint = LogoTools.hint.attach(document.getElementById('canvas'), { placement: 'auto' });
 *   hint.notify('已更新 12 個 Logo');
 *   hint.destroy();
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};

  var ICONS = {
    wheel:
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect class="lt-i-body" x="20" y="10" width="24" height="40" rx="12"/>' +
        '<line class="lt-i-line" x1="32" y1="10" x2="32" y2="24"/>' +
        '<rect class="lt-i-wheel" x="29.5" y="15" width="5" height="9" rx="2.5"/>' +
        '<path class="lt-i-arrow lt-i-up" d="M52 22l5-6 5 6"/>' +
        '<path class="lt-i-arrow lt-i-down" d="M52 40l5 6 5-6"/>' +
        '<text class="lt-i-sign" x="5" y="25">+</text>' +
        '<text class="lt-i-sign" x="6" y="47">−</text>' +
      '</svg>',
    drag:
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<line class="lt-i-track" x1="12" y1="44" x2="52" y2="44"/>' +
        '<circle class="lt-i-knob" cx="20" cy="44" r="5"/>' +
        '<path class="lt-i-arrow lt-i-left" d="M9 39l-5 5 5 5"/>' +
        '<path class="lt-i-arrow lt-i-right" d="M55 39l5 5-5 5"/>' +
        '<g class="lt-i-mouse"><rect class="lt-i-body" x="24" y="6" width="16" height="26" rx="8"/>' +
        '<path class="lt-i-btn" d="M24 14a8 8 0 0 1 8-8v9h-8z"/></g>' +
      '</svg>',
    menu:
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect class="lt-i-body" x="8" y="14" width="22" height="34" rx="11"/>' +
        '<line class="lt-i-line" x1="19" y1="14" x2="19" y2="27"/>' +
        '<path class="lt-i-btn lt-i-btn-right" d="M19 14a11 11 0 0 1 11 11v2H19z"/>' +
        '<g class="lt-i-pop"><rect class="lt-i-card" x="34" y="20" width="26" height="30" rx="4"/>' +
        '<line class="lt-i-row" x1="39" y1="28" x2="55" y2="28"/>' +
        '<line class="lt-i-row" x1="39" y1="35" x2="52" y2="35"/>' +
        '<line class="lt-i-row" x1="39" y1="42" x2="54" y2="42"/></g>' +
      '</svg>',
    fab:
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect class="lt-i-body" x="19" y="8" width="26" height="44" rx="13"/>' +
        '<line class="lt-i-line" x1="32" y1="8" x2="32" y2="24"/>' +
        '<rect class="lt-i-wheel" x="29" y="14" width="6" height="10" rx="3"/>' +
      '</svg>',
    done:
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<circle class="lt-i-ring" cx="32" cy="32" r="20"/>' +
        '<path class="lt-i-check" d="M22 33l7 7 13-15"/>' +
      '</svg>'
  };

  var TIPS = [
    { id: 'wheel', title: '滾輪縮放', text: '游標移到 Logo 上滾動滾輪放大／縮小' },
    { id: 'drag', title: '拖曳縮放', text: '按住滑鼠左鍵左右拖曳 Logo' },
    { id: 'menu', title: '右鍵編輯', text: '右鍵 Logo：更換圖片、重設、貼齊、回待補' }
  ];

  function attach(canvas, options) {
    if (!canvas) throw new Error('LogoTools.hint.attach 需要畫布元素');
    var o = Object.assign({
      slotSelector: '.lt-slot',
      ignoreSelector: '[data-lt-static]',
      placement: 'auto',   // auto（右側放得下就放右側，否則縮成圓鈕停在畫布右上角）| right | left | inside
      offset: 14,
      interval: 3600,      // 輪播間隔 ms
      tips: TIPS,
      wheelModifierLabel: '', // 例如 'Alt + ' → 文案顯示「Alt + 滾輪」
      storageKey: 'lt-hint-collapsed',
      zIndex: 9000
    }, options || {});

    var S = LT.slot;
    var tips = o.tips.slice();
    var el = document.createElement('aside');
    el.className = 'lt-hint';
    el.style.zIndex = String(o.zIndex);
    el.setAttribute('data-html2canvas-ignore', 'true');
    el.setAttribute('aria-label', 'Logo 操作提示');
    el.innerHTML =
      '<button type="button" class="lt-hint-fab" aria-label="展開 Logo 操作提示" title="Logo 操作提示">' + ICONS.fab + '<span class="lt-hint-badge"></span></button>' +
      '<div class="lt-hint-card">' +
        '<div class="lt-hint-head"><span class="lt-hint-kicker">Logo 操作提示</span>' +
        '<button type="button" class="lt-hint-close" aria-label="收合提示" title="收合">−</button></div>' +
        '<div class="lt-hint-stage" aria-hidden="true"></div>' +
        '<div class="lt-hint-copy" aria-live="polite"><strong class="lt-hint-title"></strong><span class="lt-hint-text"></span></div>' +
        '<div class="lt-hint-meter" hidden><span class="lt-hint-meter-bar"><i></i></span><b class="lt-hint-meter-val">100%</b></div>' +
        '<div class="lt-hint-dots" role="tablist"></div>' +
      '</div>';
    document.body.appendChild(el);

    var stage = el.querySelector('.lt-hint-stage');
    var titleEl = el.querySelector('.lt-hint-title');
    var textEl = el.querySelector('.lt-hint-text');
    var meter = el.querySelector('.lt-hint-meter');
    var meterBar = el.querySelector('.lt-hint-meter-bar i');
    var meterVal = el.querySelector('.lt-hint-meter-val');
    var dots = el.querySelector('.lt-hint-dots');
    var fab = el.querySelector('.lt-hint-fab');
    var closeBtn = el.querySelector('.lt-hint-close');

    var current = -1, timer = null, hoverSlot = null, resumeTimer = null, flashTimer = null;
    var userCollapsed = readCollapsed();
    var autoCollapsed = false;

    tips.forEach(function (t, i) {
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'lt-hint-dot';
      d.setAttribute('aria-label', t.title);
      d.addEventListener('click', function () { show(i, true); restartCycle(); });
      dots.appendChild(d);
    });

    function readCollapsed() {
      try { return localStorage.getItem(o.storageKey) === '1'; } catch (e) { return false; }
    }
    function writeCollapsed(v) {
      try { localStorage.setItem(o.storageKey, v ? '1' : '0'); } catch (e) { /* ignore */ }
    }

    function tipText(t) {
      if (t.id === 'wheel' && o.wheelModifierLabel) return '按住 ' + o.wheelModifierLabel + ' + 滾輪，在 Logo 上放大／縮小';
      return t.text;
    }

    function render(icon, title, text) {
      stage.innerHTML = '<div class="lt-hint-anim lt-hint-anim--' + icon + '">' + (ICONS[icon] || '') + '</div>';
      titleEl.textContent = title;
      textEl.textContent = text;
      el.dataset.tip = icon;
    }

    function show(i, force) {
      if (i === current && !force) return;
      current = (i + tips.length) % tips.length;
      var t = tips[current];
      render(t.id, t.title, tipText(t));
      Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('is-on', k === current); });
    }

    function restartCycle() {
      clearInterval(timer);
      timer = setInterval(function () { if (!hoverSlot && !el.classList.contains('lt-hint--flash')) show(current + 1); }, o.interval);
    }

    function setMeter(scale) {
      var s = isFinite(scale) ? scale : 1;
      var min = (S && S.defaults.minScale) || 0.4, max = (S && S.defaults.maxScale) || 2.2;
      meterVal.textContent = Math.round(s * 100) + '%';
      meterBar.style.width = Math.max(0, Math.min(100, (s - min) / (max - min) * 100)) + '%';
      meter.hidden = false;
    }

    /* ---------- 互動狀態 ---------- */
    function slotFrom(t) {
      if (!t || !t.closest) return null;
      var s = t.closest(o.slotSelector);
      if (!s || (o.ignoreSelector && s.matches(o.ignoreSelector))) return null;
      return canvas.contains(s) ? s : null;
    }

    function enterSlot(slot) {
      clearTimeout(resumeTimer);
      hoverSlot = slot;
      el.classList.add('lt-hint--active');
      if (S && S.hasImage(slot)) {
        var t = tips.filter(function (x) { return x.id === 'wheel'; })[0] || tips[0];
        render('wheel', '在這個 Logo 上縮放', tipText(t));
        setMeter(S.getScale(slot));
        highlightDot('wheel');
      } else {
        render('menu', '這格還沒有 Logo', '右鍵 → 更換圖片，或直接把圖檔拖進來');
        meter.hidden = true;
        highlightDot('menu');
      }
    }

    function highlightDot(id) {
      var idx = -1;
      tips.forEach(function (t, k) { if (t.id === id) idx = k; });
      if (idx >= 0) { current = idx; Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('is-on', k === idx); }); }
    }

    function leaveSlot() {
      hoverSlot = null;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(function () {
        if (hoverSlot) return;
        el.classList.remove('lt-hint--active');
        meter.hidden = true;
        show(current, true);
      }, 1200);
    }

    function onOver(e) {
      var s = slotFrom(e.target);
      if (s && s !== hoverSlot) enterSlot(s);
    }
    function onOut(e) {
      if (!hoverSlot) return;
      var to = slotFrom(e.relatedTarget);
      if (to === hoverSlot) return;
      if (to) enterSlot(to); else leaveSlot();
    }
    function onFocusIn(e) { var s = slotFrom(e.target); if (s) enterSlot(s); }
    function onFocusOut(e) { if (hoverSlot && !slotFrom(e.relatedTarget)) leaveSlot(); }

    function onChange(e) {
      var d = e.detail || {};
      if (!canvas.contains(d.slot)) return;
      if (d.type === 'scale') {
        if (d.slot === hoverSlot) setMeter(d.scale);
        else { enterSlot(d.slot); leaveSlot(); } // 鍵盤 / 程式縮放：也即時顯示，1.2 秒後回到輪播
        el.classList.remove('lt-hint--pulse'); void el.offsetWidth; el.classList.add('lt-hint--pulse');
      } else if (d.type === 'image' && d.prepared) {
        var p = d.prepared;
        notify(p.cropped ? '已自動裁切並套用' : '已套用（未裁切）', (p.name ? p.name + '・' : '') + p.width + '×' + p.height);
      }
    }

    /** 閃一下提示（例如「已套用 12 個 Logo」） */
    function notify(title, text) {
      clearTimeout(flashTimer);
      render('done', title, text || '');
      meter.hidden = true;
      el.classList.add('lt-hint--flash');
      if (el.classList.contains('lt-hint--compact')) el.classList.add('lt-hint--badge');
      flashTimer = setTimeout(function () {
        el.classList.remove('lt-hint--flash', 'lt-hint--badge');
        if (hoverSlot) enterSlot(hoverSlot); else show(current, true);
      }, 1800);
    }

    /* ---------- 定位 ---------- */
    var raf = 0;
    function schedule() { if (!raf) raf = requestAnimationFrame(place); }

    function place() {
      raf = 0;
      if (!canvas.isConnected) return;
      var r = canvas.getBoundingClientRect();
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      var visible = r.width > 0 && r.bottom > 60 && r.top < vh - 60 && r.right > 0 && r.left < vw;
      el.classList.toggle('lt-hint--offscreen', !visible);

      var off = o.offset;
      var cardW = 232;
      var side = o.placement;
      // auto 只會選「右側」或「畫布內右上角」：畫布左邊通常是側邊欄，不自動放左側
      if (side === 'auto') side = (vw - r.right >= cardW + off * 2) ? 'right' : 'inside';
      autoCollapsed = side === 'inside';
      var compact = userCollapsed || autoCollapsed && !el.classList.contains('lt-hint--opened');
      el.classList.toggle('lt-hint--compact', compact);
      el.dataset.side = side;

      var w = el.offsetWidth, h = el.offsetHeight;
      var left;
      if (side === 'right') left = r.right + off;
      else if (side === 'left') left = r.left - off - w;
      else left = r.right - w - off;
      left = Math.max(8, Math.min(left, vw - w - 8));

      // 跟著畫布捲動，但停留在視窗內（sticky 效果）
      var top = Math.max(r.top + (side === 'inside' ? off : 0), off);
      top = Math.min(top, r.bottom - h - (side === 'inside' ? off : 0));
      top = Math.max(8, Math.min(top, vh - h - 8));
      el.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px)';
    }

    fab.addEventListener('click', function () {
      userCollapsed = false; writeCollapsed(false);
      el.classList.add('lt-hint--opened');
      place();
    });
    closeBtn.addEventListener('click', function () {
      el.classList.remove('lt-hint--opened');
      if (!autoCollapsed) { userCollapsed = true; writeCollapsed(true); }
      place();
    });

    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    if (ro) { ro.observe(canvas); ro.observe(el); }

    var bindings = [
      [canvas, 'pointerover', onOver],
      [canvas, 'pointerout', onOut],
      [canvas, 'focusin', onFocusIn],
      [canvas, 'focusout', onFocusOut],
      [document, 'lt:change', onChange],
      [window, 'resize', schedule],
      [window, 'scroll', schedule, true]
    ];
    bindings.forEach(function (b) { b[0].addEventListener(b[1], b[2], b[3] || false); });

    show(0, true);
    restartCycle();
    place();
    setTimeout(place, 60);

    return {
      el: el,
      update: place,
      notify: notify,
      show: function (id) { tips.forEach(function (t, k) { if (t.id === id) show(k, true); }); },
      set: function (key, value) { o[key] = value; show(current, true); place(); },
      collapse: function () { userCollapsed = true; el.classList.remove('lt-hint--opened'); place(); },
      expand: function () { userCollapsed = false; el.classList.add('lt-hint--opened'); place(); },
      destroy: function () {
        clearInterval(timer); clearTimeout(resumeTimer); clearTimeout(flashTimer);
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        bindings.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3] || false); });
        el.remove();
      }
    };
  }

  LT.hint = { attach: attach, TIPS: TIPS, ICONS: ICONS };
})(typeof window !== 'undefined' ? window : this);

/*!
 * LogoTools · slot  v1.0.0
 * Logo 容器（slot）：放圖 → 自動貼齊（先貼高、太寬改貼寬）→ 預設內縮 80% → 背景色回填。
 *
 * 全域：window.LogoTools.slot
 *
 *   var el = document.querySelector('.logo-box');
 *   LogoTools.slot.setImage(el, prepared);          // prepared = await LogoTools.core.process(file)
 *   LogoTools.slot.setPending(el);                  // 回到「待補」
 *   LogoTools.slot.setScale(el, 1.2);               // 使用者縮放（與內縮相乘）
 *   LogoTools.slot.setInset(0.8);                   // 全域內縮比例（CSS 變數 --lt-inset-scale）
 *   var state = LogoTools.slot.getState(el);        // 可 JSON 化，用於暫存 / 還原
 *
 * 所有變更都會在 slot 上觸發冒泡事件 'lt:change'，detail = { type, slot, ... }
 *   type: image | pending | scale | fit | remove | restore | clear
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};

  var defaults = {
    slotClass: 'lt-slot',
    imgClass: 'lt-img',
    pendingText: '待補',
    editablePending: true,     // 待補狀態可直接打字（與原專案一致）
    minScale: 0.4,
    maxScale: 2.2,
    inset: 0.8,                // 預設內縮 80%（Logo 佔可用範圍的 80%）
    sampleWhenNoColor: true    // setImage 沒給背景色時，用邊緣取色補救
  };

  /* ---------------- 基本 ---------------- */

  function isSlot(el) { return !!(el && el.classList && el.classList.contains(defaults.slotClass)); }

  function closestSlot(el) {
    if (!el || !el.closest) return null;
    return el.closest('.' + defaults.slotClass);
  }

  function imgOf(slot) {
    return slot ? slot.querySelector(':scope > img.' + defaults.imgClass) : null;
  }

  function hasImage(slot) { var img = imgOf(slot); return !!(img && img.getAttribute('src')); }

  function emit(slot, type, extra) {
    if (!slot) return;
    var detail = { type: type, slot: slot };
    if (extra) for (var k in extra) detail[k] = extra[k];
    try { slot.dispatchEvent(new CustomEvent('lt:change', { bubbles: true, detail: detail })); } catch (e) { /* old browsers */ }
  }

  /** 把既有元素變成 slot（舊專案 .logo-box 直接套用） */
  function mount(el, options) {
    if (!el) return el;
    var o = options || {};
    el.classList.add(defaults.slotClass);
    if (!el.hasAttribute('tabindex') && !el.hasAttribute('data-lt-static')) el.setAttribute('tabindex', '0');
    if (o.inset != null) setInset(o.inset, el);
    observe(el);
    return el;
  }

  /** 建立一個新的 slot 元素 */
  function create(options) {
    var o = options || {};
    var el = document.createElement(o.tag || 'div');
    if (o.className) el.className = o.className;
    if (o.key != null) el.dataset.ltKey = o.key;
    mount(el, o);
    if (o.pending !== false) setPending(el, o.pendingText);
    return el;
  }

  /* ---------------- 內縮 ---------------- */

  /** 設定內縮比例（0.3 ~ 1）。target 預設是 :root，也可以只設某個 slot / 容器 */
  function setInset(scale, target) {
    var v = Math.max(0.3, Math.min(1, parseFloat(scale)));
    if (!isFinite(v)) return;
    (target || document.documentElement).style.setProperty('--lt-inset-scale', String(+v.toFixed(4)));
    if (!target || target === document.documentElement) defaults.inset = v;
  }

  function getInset(target) {
    var v = parseFloat(getComputedStyle(target || document.documentElement).getPropertyValue('--lt-inset-scale'));
    return isFinite(v) ? v : defaults.inset;
  }

  /* ---------------- 背景回填 ---------------- */

  function setBackground(slot, color) {
    if (!slot) return;
    if (color) {
      // 用 !important：舊專案常有 .logo-box{background:#fff !important}
      slot.style.setProperty('background-color', color, 'important');
      slot.dataset.ltBg = color;
    } else {
      slot.style.removeProperty('background-color');
      delete slot.dataset.ltBg;
    }
  }

  /* ---------------- 貼齊 ---------------- */

  /**
   * mode:
   *   'auto'   先貼高；若等比例寬度會超出容器 → 改貼寬（預設）
   *   'width'  強制貼寬
   *   'height' 強制貼高
   */
  function fit(slot, mode) {
    var img = imgOf(slot);
    if (!img) return;
    var m = mode || slot.dataset.ltFit || 'auto';
    slot.dataset.ltFit = m;
    var byWidth;
    if (m === 'width') byWidth = true;
    else if (m === 'height') byWidth = false;
    else {
      if (!img.naturalWidth || !img.naturalHeight) return; // 等 load 後再算
      var cs = getComputedStyle(slot);
      var px = function (v) { return parseFloat(v) || 0; };
      var aw = slot.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight);
      var ah = slot.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom);
      if (aw <= 0 || ah <= 0) return; // 不可見時 ResizeObserver 會再補算
      byWidth = (img.naturalWidth / img.naturalHeight) * ah > aw;
    }
    img.classList.toggle('lt-fit-width', byWidth);
    img.classList.toggle('lt-fit-height', !byWidth);
  }

  /** 在「貼寬 / 貼高」間切換（之後不再自動判斷） */
  function toggleFit(slot) {
    var img = imgOf(slot);
    if (!img) return;
    var next = img.classList.contains('lt-fit-width') ? 'height' : 'width';
    fit(slot, next);
    emit(slot, 'fit', { fit: next });
    return next;
  }

  var ro = null;
  function observe(slot) {
    if (typeof ResizeObserver !== 'function' || !slot || slot.__ltObserved) return;
    if (!ro) {
      ro = new ResizeObserver(function (entries) {
        entries.forEach(function (e) {
          var s = e.target;
          if ((s.dataset.ltFit || 'auto') === 'auto') fit(s, 'auto');
        });
      });
    }
    ro.observe(slot);
    slot.__ltObserved = true;
  }

  /* ---------------- 使用者縮放 ---------------- */

  function getScale(slot) {
    var s = parseFloat(slot && slot.dataset.ltScale);
    return isFinite(s) ? s : 1;
  }

  function setScale(slot, value, options) {
    if (!slot) return 1;
    var o = options || {};
    var s = Math.max(defaults.minScale, Math.min(defaults.maxScale, +value || 1));
    s = Math.round(s * 1000) / 1000;
    slot.dataset.ltScale = String(s);
    slot.style.setProperty('--lt-user-scale', String(s));
    if (!o.silent) emit(slot, 'scale', { scale: s, source: o.source || 'api' });
    return s;
  }

  function zoomBy(slot, factor, options) {
    return setScale(slot, getScale(slot) * factor, options);
  }

  /* ---------------- 放圖 / 待補 ---------------- */

  function resetContent(slot) {
    slot.classList.remove('lt-is-pending', 'lt-is-busy');
    slot.removeAttribute('contenteditable');
    if (slot.getAttribute('role') === 'textbox') slot.removeAttribute('role');
    while (slot.firstChild) slot.removeChild(slot.firstChild);
  }

  /**
   * 放入圖片
   * @param {HTMLElement} slot
   * @param {string|Object} src  圖片 URL，或 core.process() 的結果（會自動帶 url / backgroundColor / name）
   * @param {Object} [options]   { backgroundColor, alt, scale=1, fit='auto', silent }
   * @returns {HTMLImageElement}
   */
  function setImage(slot, src, options) {
    if (!slot) return null;
    var o = options || {};
    var prepared = (src && typeof src === 'object') ? src : null;
    var url = prepared ? prepared.url : src;
    var bg = o.backgroundColor != null ? o.backgroundColor : (prepared && prepared.backgroundColor) || '';
    var name = o.alt != null ? o.alt : (prepared && prepared.name) || '';
    if (!url) { setPending(slot); return null; }

    mount(slot);
    resetContent(slot);

    var img = document.createElement('img');
    img.className = defaults.imgClass + ' lt-fit-height';
    img.alt = name;
    img.draggable = false;
    img.decoding = 'async';
    if (!/^(data:|blob:)/i.test(url)) img.crossOrigin = 'anonymous';
    slot.appendChild(img);

    setBackground(slot, bg || '');
    setScale(slot, o.scale != null ? o.scale : 1, { silent: true });
    slot.dataset.ltFit = o.fit || 'auto';
    slot.dataset.ltName = name;

    img.addEventListener('load', function () {
      fit(slot);
      if (!bg && defaults.sampleWhenNoColor && LT.core) {
        var sampled = LT.core.sampleEdgeColor(img);
        if (sampled) setBackground(slot, sampled);
      }
      emit(slot, 'load', { img: img });
    }, { once: true });
    img.src = url;

    observe(slot);
    if (!o.silent) emit(slot, 'image', { img: img, prepared: prepared, url: url, backgroundColor: bg });
    return img;
  }

  /** 回到「待補」 */
  function setPending(slot, text, options) {
    if (!slot) return;
    var o = options || {};
    mount(slot);
    resetContent(slot);
    setBackground(slot, '');
    setScale(slot, 1, { silent: true });
    delete slot.dataset.ltName;
    slot.dataset.ltFit = 'auto';
    slot.classList.add('lt-is-pending');
    slot.textContent = text != null ? text : defaults.pendingText;
    var editable = o.editable != null ? o.editable : defaults.editablePending;
    if (editable && !slot.hasAttribute('data-lt-static')) {
      slot.setAttribute('contenteditable', 'true');
      slot.setAttribute('role', 'textbox');
      slot.setAttribute('spellcheck', 'false');
    }
    if (!o.silent) emit(slot, 'pending', { text: slot.textContent });
  }

  /** 完全清空（不顯示待補） */
  function clear(slot, options) {
    if (!slot) return;
    resetContent(slot);
    setBackground(slot, '');
    setScale(slot, 1, { silent: true });
    if (!(options && options.silent)) emit(slot, 'clear');
  }

  function setBusy(slot, busy) {
    if (slot) slot.classList.toggle('lt-is-busy', !!busy);
  }

  /**
   * 移除 / 復原「欄位」。target 可以是 slot 本身或外層（例如整條 bar）。
   * 被移除的元素保留佔位（不讓其他欄位位移），游標移上去會顯示虛線，可右鍵復原。
   */
  function setRemoved(slot, removed, target) {
    var t = target || slot;
    if (!t) return;
    t.classList.toggle('lt-is-removed', !!removed);
    if (slot) slot.dataset.ltRemoved = removed ? '1' : '';
    emit(slot || t, removed ? 'remove' : 'restore', { target: t });
  }

  function isRemoved(slot, target) {
    var t = target || slot;
    return !!(t && t.classList.contains('lt-is-removed'));
  }

  /* ---------------- 狀態存取 ---------------- */

  /** 取出可 JSON 化的狀態（存 localStorage / IndexedDB / 暫存檔用） */
  function getState(slot) {
    if (!slot) return null;
    var img = imgOf(slot);
    return {
      src: img ? img.getAttribute('src') : '',
      name: slot.dataset.ltName || '',
      backgroundColor: slot.dataset.ltBg || '',
      scale: getScale(slot),
      fit: slot.dataset.ltFit || 'auto',
      pending: slot.classList.contains('lt-is-pending'),
      pendingText: slot.classList.contains('lt-is-pending') ? slot.textContent : ''
    };
  }

  function setState(slot, state, options) {
    if (!slot || !state) return;
    if (state.src) {
      setImage(slot, state.src, { backgroundColor: state.backgroundColor, alt: state.name, scale: state.scale, fit: state.fit, silent: options && options.silent });
    } else if (state.pending) {
      setPending(slot, state.pendingText, options);
    } else {
      clear(slot, options);
    }
  }

  LT.slot = {
    defaults: defaults,
    isSlot: isSlot,
    closestSlot: closestSlot,
    imgOf: imgOf,
    hasImage: hasImage,
    mount: mount,
    create: create,
    setInset: setInset,
    getInset: getInset,
    setBackground: setBackground,
    fit: fit,
    toggleFit: toggleFit,
    getScale: getScale,
    setScale: setScale,
    zoomBy: zoomBy,
    setImage: setImage,
    setPending: setPending,
    clear: clear,
    setBusy: setBusy,
    setRemoved: setRemoved,
    isRemoved: isRemoved,
    getState: getState,
    setState: setState,
    emit: emit
  };
})(typeof window !== 'undefined' ? window : this);

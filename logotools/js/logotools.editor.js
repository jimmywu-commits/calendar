/*!
 * LogoTools · editor  v1.0.0
 * Logo 編輯互動：右鍵選單（更換 / 重設縮放 / 切換貼齊 / 刪除回待補 / 移除欄位）、
 *               滑鼠滾輪縮放、左鍵左右拖曳縮放、雙擊切換貼齊、鍵盤 + − 0。
 *
 * 全域：window.LogoTools.editor
 *
 *   var editor = LogoTools.editor.attach({
 *     root: document,              // 監聽範圍
 *     wheel: true,                 // 滾輪縮放
 *     wheelModifier: null,         // null=直接滾 | 'alt' | 'ctrl' | 'shift'（避免搶走頁面捲動）
 *     drag: true,                  // 左鍵按住左右拖曳縮放（原專案行為）
 *     removable: false,            // 右鍵選單是否出現「移除欄位」
 *     removeTarget: function (slot) { return slot.closest('.bar') || slot; },
 *     onReplace: function (slot, prepared, file) {},
 *     onError: function (err, slot) {}
 *   });
 *   editor.detach();
 */
(function (global) {
  'use strict';

  var LT = global.LogoTools = global.LogoTools || {};

  var LABELS = {
    replace: '更換圖片…',
    resetScale: '重設縮放',
    fitWidth: '改為寬度貼齊',
    fitHeight: '改為高度貼齊',
    toPending: '刪除圖片（回到待補）',
    remove: '移除欄位',
    restore: '復原欄位',
    processing: 'Logo 處理中…',
    failed: 'Logo 讀取失敗：'
  };

  function attach(options) {
    var S = LT.slot, C = LT.core;
    if (!S || !C) throw new Error('LogoTools.editor 需要先載入 logotools.core.js 與 logotools.slot.js');

    var o = Object.assign({
      root: document,
      slotSelector: '.lt-slot',
      ignoreSelector: '[data-lt-static]',
      wheel: true,
      wheelModifier: null,
      wheelSensitivity: 0.0012,
      drag: true,
      dragPixelsPerUnit: 120,       // 拖曳 120px = 縮放 ±1.0（與原專案相同）
      dblclickToggleFit: true,
      contextMenu: true,
      keyboard: true,
      removable: false,
      removeTarget: function (slot) { return slot; },
      accept: 'image/*,.psd,.png_',
      processOptions: {},
      labels: {},
      onReplace: null,
      onError: null
    }, options || {});
    var L = Object.assign({}, LABELS, o.labels);
    var root = o.root || document;

    function slotFrom(target) {
      if (!target || !target.closest) return null;
      var slot = target.closest(o.slotSelector);
      if (!slot) return null;
      if (o.ignoreSelector && slot.matches(o.ignoreSelector)) return null;
      if (root !== document && !root.contains(slot)) return null;
      return slot;
    }

    function modifierOk(e) {
      switch (o.wheelModifier) {
        case 'alt': return e.altKey;
        case 'ctrl': return e.ctrlKey || e.metaKey;
        case 'shift': return e.shiftKey;
        default: return true;
      }
    }

    /* ---------- 滾輪縮放 ---------- */
    function onWheel(e) {
      if (!o.wheel) return;
      var slot = slotFrom(e.target);
      if (!slot || !S.hasImage(slot) || S.isRemoved(slot, o.removeTarget(slot))) return;
      // 觸控板捏合縮放（ctrlKey=true）一律接受
      if (!e.ctrlKey && !modifierOk(e)) return;
      e.preventDefault();
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;        // 以行為單位（Firefox）
      else if (e.deltaMode === 2) dy *= 400;  // 以頁為單位
      dy = Math.max(-240, Math.min(240, dy));
      S.zoomBy(slot, Math.exp(-dy * o.wheelSensitivity), { source: 'wheel' });
    }

    /* ---------- 拖曳縮放 ---------- */
    var drag = null;
    function onPointerDown(e) {
      if (!o.drag || e.button !== 0) return;
      var slot = slotFrom(e.target);
      if (!slot || !S.hasImage(slot)) return;
      if (e.target.tagName !== 'IMG') return;
      e.preventDefault();
      drag = { slot: slot, id: e.pointerId, x: e.clientX, scale: S.getScale(slot), moved: false };
      try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      slot.classList.add('lt-is-dragging');
    }
    function onPointerMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 2) return;
      drag.moved = true;
      S.setScale(drag.slot, drag.scale + dx / o.dragPixelsPerUnit, { source: 'drag' });
    }
    function onPointerUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.slot.classList.remove('lt-is-dragging');
      drag = null;
    }

    /* ---------- 雙擊切換貼齊 ---------- */
    function onDblClick(e) {
      if (!o.dblclickToggleFit) return;
      var slot = slotFrom(e.target);
      if (!slot || !S.hasImage(slot)) return;
      e.preventDefault();
      S.toggleFit(slot);
    }

    /* ---------- 鍵盤 ---------- */
    function onKeyDown(e) {
      if (menu && handleMenuKey(e)) return;
      if (!o.keyboard) return;
      var slot = slotFrom(e.target);
      if (!slot || e.target !== slot) return;
      if (slot.isContentEditable && slot.classList.contains('lt-is-pending')) {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); openMenuAtSlot(slot); }
        return;
      }
      var k = e.key;
      if (k === 'ContextMenu' || (e.shiftKey && k === 'F10') || k === 'Enter') { e.preventDefault(); openMenuAtSlot(slot); return; }
      if (!S.hasImage(slot)) return;
      if (k === '+' || k === '=') { e.preventDefault(); S.zoomBy(slot, 1.1, { source: 'key' }); }
      else if (k === '-' || k === '_') { e.preventDefault(); S.zoomBy(slot, 1 / 1.1, { source: 'key' }); }
      else if (k === '0') { e.preventDefault(); S.setScale(slot, 1, { source: 'key' }); }
      else if (k === 'f' || k === 'F') { e.preventDefault(); S.toggleFit(slot); }
    }

    /* ---------- 右鍵選單 ---------- */
    var menu = null, menuSlot = null;

    function closeMenu() {
      if (!menu) return;
      menu.remove();
      menu = null;
      var back = menuSlot; menuSlot = null;
      if (back && back.isConnected && document.activeElement === document.body) {
        try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
    }

    function buildItems(slot) {
      var items = [];
      var target = o.removeTarget(slot) || slot;
      var removed = S.isRemoved(slot, target);
      if (removed) {
        items.push({ label: L.restore, run: function () { S.setRemoved(slot, false, target); } });
        return items;
      }
      var has = S.hasImage(slot);
      items.push({ label: L.replace, run: function () { pickFile(slot); } });
      if (has) {
        var sc = S.getScale(slot);
        items.push({ label: L.resetScale + '（目前 ' + Math.round(sc * 100) + '%）', disabled: Math.abs(sc - 1) < 0.005, run: function () { S.setScale(slot, 1, { source: 'menu' }); } });
        var img = S.imgOf(slot);
        var byWidth = img && img.classList.contains('lt-fit-width');
        items.push({ label: byWidth ? L.fitHeight : L.fitWidth, run: function () { S.toggleFit(slot); } });
        items.push({ sep: true });
        items.push({ label: L.toPending, danger: true, run: function () { S.setPending(slot); } });
      }
      if (o.removable) {
        items.push({ label: L.remove, danger: true, run: function () { S.setRemoved(slot, true, target); } });
      }
      return items;
    }

    function openMenu(slot, x, y) {
      closeMenu();
      menuSlot = slot;
      menu = document.createElement('div');
      menu.className = 'lt-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-html2canvas-ignore', 'true');
      buildItems(slot).forEach(function (it) {
        if (it.sep) { var hr = document.createElement('div'); hr.className = 'lt-menu-sep'; hr.setAttribute('role', 'separator'); menu.appendChild(hr); return; }
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lt-menu-item' + (it.danger ? ' lt-menu-item--danger' : '');
        b.setAttribute('role', 'menuitem');
        b.textContent = it.label;
        if (it.disabled) b.disabled = true;
        b.addEventListener('click', function (ev) { ev.stopPropagation(); closeMenu(); it.run(); });
        menu.appendChild(b);
      });
      document.body.appendChild(menu);
      // 貼齊視窗邊界
      var r = menu.getBoundingClientRect();
      var left = Math.min(x, window.innerWidth - r.width - 8);
      var top = Math.min(y, window.innerHeight - r.height - 8);
      menu.style.left = Math.max(8, left) + 'px';
      menu.style.top = Math.max(8, top) + 'px';
      var first = menu.querySelector('.lt-menu-item:not(:disabled)');
      if (first) first.focus({ preventScroll: true });
    }

    function openMenuAtSlot(slot) {
      var r = slot.getBoundingClientRect();
      openMenu(slot, r.left + r.width / 2, r.bottom + 4);
    }

    function handleMenuKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var items = Array.prototype.slice.call(menu.querySelectorAll('.lt-menu-item:not(:disabled)'));
        var i = items.indexOf(document.activeElement);
        var next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        if (items[next]) items[next].focus();
        return true;
      }
      if (e.key === 'Tab') { closeMenu(); return false; }
      return false;
    }

    function onContextMenu(e) {
      if (!o.contextMenu) return;
      var slot = slotFrom(e.target);
      if (!slot) return;
      e.preventDefault();
      openMenu(slot, e.clientX, e.clientY);
    }

    function onDocPointerDown(e) {
      if (menu && !menu.contains(e.target)) closeMenu();
    }

    /* ---------- 更換圖片 ---------- */
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = o.accept;
    input.hidden = true;
    input.setAttribute('aria-hidden', 'true');
    document.body.appendChild(input);
    var pickTarget = null;

    function pickFile(slot) {
      pickTarget = slot;
      input.value = '';
      input.click();
    }

    async function replaceWith(slot, file) {
      if (!slot || !file) return null;
      S.setBusy(slot, true);
      try {
        var prepared = await C.process(file, o.processOptions);
        S.setImage(slot, prepared);
        if (typeof o.onReplace === 'function') o.onReplace(slot, prepared, file);
        return prepared;
      } catch (err) {
        S.setBusy(slot, false);
        if (typeof o.onError === 'function') o.onError(err, slot);
        else console.error(L.failed, err);
        return null;
      }
    }

    function onInputChange() {
      var f = input.files && input.files[0];
      var slot = pickTarget;
      pickTarget = null;
      input.value = '';
      if (f && slot) replaceWith(slot, f);
    }

    /* ---------- 拖放檔案到 slot 也可更換 ---------- */
    function onDragOver(e) {
      var slot = slotFrom(e.target);
      if (!slot || !e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') === -1) return;
      e.preventDefault();
      slot.classList.add('lt-is-dropping');
    }
    function onDragLeave(e) {
      var slot = slotFrom(e.target);
      if (slot && !slot.contains(e.relatedTarget)) slot.classList.remove('lt-is-dropping');
    }
    function onDrop(e) {
      var slot = slotFrom(e.target);
      if (!slot) return;
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      slot.classList.remove('lt-is-dropping');
      if (!f) return;
      e.preventDefault();
      replaceWith(slot, f);
    }

    function onScrollOrResize() { closeMenu(); }

    /* ---------- 綁定 ---------- */
    var bindings = [
      [root, 'wheel', onWheel, { passive: false }],
      [root, 'pointerdown', onPointerDown, false],
      [root, 'pointermove', onPointerMove, false],
      [root, 'pointerup', onPointerUp, false],
      [root, 'pointercancel', onPointerUp, false],
      [root, 'dblclick', onDblClick, false],
      [root, 'contextmenu', onContextMenu, false],
      [root, 'dragover', onDragOver, false],
      [root, 'dragleave', onDragLeave, false],
      [root, 'drop', onDrop, false],
      [document, 'keydown', onKeyDown, false],
      [document, 'pointerdown', onDocPointerDown, true],
      [window, 'resize', onScrollOrResize, false],
      [window, 'scroll', onScrollOrResize, true],
      [input, 'change', onInputChange, false]
    ];
    bindings.forEach(function (b) { b[0].addEventListener(b[1], b[2], b[3]); });

    return {
      options: o,
      openMenu: openMenu,
      openMenuAtSlot: openMenuAtSlot,
      closeMenu: closeMenu,
      pickFile: pickFile,
      replaceWith: replaceWith,
      set: function (key, value) { o[key] = value; },
      detach: function () {
        closeMenu();
        bindings.forEach(function (b) { b[0].removeEventListener(b[1], b[2], b[3]); });
        input.remove();
      }
    };
  }

  LT.editor = { attach: attach, LABELS: LABELS };
})(typeof window !== 'undefined' ? window : this);

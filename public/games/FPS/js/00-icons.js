// js/00-icons.js — Controlador de iconos 1:1 (IDENTITY + LOOK → UI).
// LOAD: after 00-look.js (usa lookGet / palette). Before 15-ui / inventory.
// Contrato: mismo id en piso (mesh LOOK/createModel) y en menú/HUD (iconFor).
// Held 3D sigue por createModel / meshFromLook — este módulo es superficie 2D UI.
(function (global) {
  'use strict';

  var _dataUrlCache = Object.create(null);

  /**
   * Rasteriza LOOK.grid → data URL (nearest / pixel).
   * @param {string} id
   * @param {number} [px=32] lado del canvas de salida
   * @returns {string|null}
   */
  function iconDataUrlFromLook(id, px) {
    px = px || 32;
    if (typeof lookGet !== 'function' || typeof lookResolveSwatch !== 'function') return null;
    var def = lookGet(id);
    if (!def || !def.grid || !def.grid.length) return null;
    var key = String(def.id) + '|ico|' + px;
    if (_dataUrlCache[key]) return _dataUrlCache[key];
    if (typeof document === 'undefined') return null;

    var grid = def.grid;
    var rows = grid.length;
    var cols = grid[0].length;
    var src = document.createElement('canvas');
    src.width = cols;
    src.height = rows;
    var sctx = src.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    for (var r = 0; r < rows; r++) {
      var row = grid[r];
      for (var c = 0; c < cols; c++) {
        var ch = row[c];
        if (!ch || ch === '.' || def.palette[ch] == null) continue;
        var hex = lookResolveSwatch(def.palette[ch]);
        var css = hex.toString(16);
        while (css.length < 6) css = '0' + css;
        sctx.fillStyle = '#' + css;
        sctx.fillRect(c, r, 1, 1);
      }
    }
    var out = document.createElement('canvas');
    out.width = px;
    out.height = px;
    var octx = out.getContext('2d');
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, px, px);
    octx.drawImage(src, 0, 0, px, px);
    var url = out.toDataURL('image/png');
    _dataUrlCache[key] = url;
    return url;
  }

  /**
   * Icono canónico para un id IDENTITY / LOOK.
   * @returns {{ kind: 'img'|'emoji', value: string, id: string }}
   */
  function iconFor(id, opts) {
    opts = opts || {};
    var fid = id;
    if (typeof identityGet === 'function' && id) {
      var ent = identityGet(id);
      if (ent && ent.id) fid = ent.id;
    }
    var px = opts.size || 32;
    if (fid && typeof lookGet === 'function' && lookGet(fid)) {
      var url = iconDataUrlFromLook(fid, px);
      if (url) return { kind: 'img', value: url, id: String(fid) };
    }
    var emoji = '❔';
    if (typeof identityGlyph === 'function') {
      emoji = identityGlyph(fid || id, opts.fallback != null ? opts.fallback : '❔');
    } else if (opts.fallback) {
      emoji = opts.fallback;
    }
    return { kind: 'emoji', value: emoji, id: String(fid || id || '') };
  }

  /**
   * Rellena un elemento DOM: <img class="lg-icon-px"> o texto emoji.
   * Limpia hijos previos del target.
   */
  function fillIconElement(el, id, opts) {
    if (!el) return null;
    opts = opts || {};
    while (el.firstChild) el.removeChild(el.firstChild);
    el.removeAttribute('data-icon-kind');
    var info = iconFor(id, opts);
    el.dataset.iconKind = info.kind;
    el.dataset.iconId = info.id;
    if (info.kind === 'img') {
      var img = document.createElement('img');
      img.className = 'lg-icon-px';
      img.src = info.value;
      img.alt = info.id;
      img.draggable = false;
      var s = opts.size || 32;
      img.width = s;
      img.height = s;
      img.style.width = s + 'px';
      img.style.height = s + 'px';
      img.style.imageRendering = 'pixelated';
      img.style.imageRendering = 'crisp-edges';
      el.appendChild(img);
    } else {
      el.textContent = info.value;
    }
    return info;
  }

  /** true si este id ya tiene raster LOOK (icono custom listo). */
  function iconHasCustom(id) {
    if (!id || typeof lookGet !== 'function') return false;
    var def = lookGet(id);
    return !!(def && def.grid && def.grid.length);
  }

  global.iconFor = iconFor;
  global.iconDataUrlFromLook = iconDataUrlFromLook;
  global.fillIconElement = fillIconElement;
  global.iconHasCustom = iconHasCustom;
})(typeof window !== 'undefined' ? window : this);

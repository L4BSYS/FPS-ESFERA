// js/00-icons.js — Controlador de iconos 1:1 (IDENTITY + LOOK → UI).
// LOAD: after 00-look.js (usa lookGet / palette). Before 15-ui / inventory.
// Contrato: mismo id en piso (mesh LOOK/createModel) y en menú/HUD (iconFor).
// Held 3D sigue por createModel / meshFromLook — este módulo es superficie 2D UI.
(function (global) {
  'use strict';

  var _dataUrlCache = Object.create(null);

  /** Ids de recipe/HUD → id LOOK con raster (paridad mundo↔UI). */
  var ICON_LOOK_ALIAS = {
    bench: 'workbench',
    workbench: 'workbench',
    ammo: 'pistolAmmo',
    pistol_ammo: 'pistolAmmo',
    dressing: 'bandage',
    bandage: 'bandage',
    golden_key: 'key_golden',
    wood: 'branch',
    stone: 'pebble',
    metal: 'scrap',
    bench_chest: 'chest',
    bench_dispenser: 'dispenser',
    chest: 'chest',
    dispenser: 'dispenser',
    crate: 'tutorial_crate',
    tutorial_crate: 'tutorial_crate',
    gun: 'pistol',
    stairs: 'stairs',
    door: 'door',
    'struct:stairs': 'stairs',
    'struct:door': 'door',
    gov_building: 'gov_building',
    municipio: 'gov_building',
    tramites: 'gov_building_luxury',
    cerrado: 'gov_building_ruined',
    'struct:gov_building': 'gov_building',
    'struct:municipio': 'gov_building',
    backpack_lona: 'tutorial_bag',
    backpack1: 'tutorial_bag',
    backpack2: 'tutorial_bag',
    backpack3: 'tutorial_bag',
    backpack_reforzada: 'tutorial_bag',
    backpack_explorador: 'tutorial_bag'
  };

  /** Resuelve id de UI/recipe al mejor id LOOK disponible. */
  function iconResolveLookId(id) {
    if (!id) return null;
    var fid = String(id);
    if (typeof identityGet === 'function') {
      var ent = identityGet(fid);
      if (ent && ent.id) fid = ent.id;
    }
    if (typeof lookGet === 'function' && lookGet(fid)) return fid;
    var mapped = ICON_LOOK_ALIAS[fid] || ICON_LOOK_ALIAS[String(id)];
    if (mapped && typeof lookGet === 'function' && lookGet(mapped)) return mapped;
    // Último recurso: bare name after colon
    var colon = fid.indexOf(':');
    if (colon >= 0) {
      var bare = fid.slice(colon + 1);
      if (typeof lookGet === 'function' && lookGet(bare)) return bare;
      if (ICON_LOOK_ALIAS[bare] && lookGet(ICON_LOOK_ALIAS[bare])) return ICON_LOOK_ALIAS[bare];
    }
    return fid;
  }

  /**
   * Rasteriza LOOK.grid → data URL (nearest / pixel).
   * @param {string} id
   * @param {number} [px=32] lado del canvas de salida
   * @returns {string|null}
   */
  function iconDataUrlFromLook(id, px) {
    px = px || 32;
    if (typeof lookGet !== 'function' || typeof lookResolveSwatch !== 'function') return null;
    var resolved = iconResolveLookId(id);
    var def = lookGet(resolved) || lookGet(id);
    if (!def) return null;
    id = def.id || resolved || id;
    // Prefer iconFromLook if available (layers / view2d aware).
    if (typeof iconFromLook === 'function') {
      var pack = iconFromLook(id, Math.max(1, Math.floor(px / 8)));
      if (pack && pack.dataUrl) {
        var ck = String(def.id) + '|ico2|' + px;
        if (_dataUrlCache[ck]) return _dataUrlCache[ck];
        if (pack.width === px && pack.height === px) {
          _dataUrlCache[ck] = pack.dataUrl;
          return pack.dataUrl;
        }
        // Scale to requested px
        if (typeof document === 'undefined') return pack.dataUrl;
        var out2 = document.createElement('canvas');
        out2.width = px;
        out2.height = px;
        var o2 = out2.getContext('2d');
        o2.imageSmoothingEnabled = false;
        o2.drawImage(pack.canvas, 0, 0, px, px);
        var u2 = out2.toDataURL('image/png');
        _dataUrlCache[ck] = u2;
        return u2;
      }
    }
    var grid = def.grid ||
      (def.layers && def.layers[0] && def.layers[0].grid) ||
      (def.view2d && def.view2d.grid);
    var pal = def.palette || (def.view2d && def.view2d.palette);
    if (!grid || !grid.length || !pal) return null;
    var key = String(def.id) + '|ico|' + px;
    if (_dataUrlCache[key]) return _dataUrlCache[key];
    if (typeof document === 'undefined') return null;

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
        if (!ch || ch === '.' || pal[ch] == null) continue;
        var hex = lookResolveSwatch(pal[ch]);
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
    var lookId = iconResolveLookId(fid || id);
    var px = opts.size || 32;
    if (lookId && typeof lookGet === 'function' && lookGet(lookId)) {
      var url = iconDataUrlFromLook(lookId, px);
      if (url) return { kind: 'img', value: url, id: String(lookId) };
    }
    var emoji = '❔';
    if (typeof identityGlyph === 'function') {
      emoji = identityGlyph(fid || id, opts.fallback != null ? opts.fallback : '❔');
    } else if (opts.fallback) {
      emoji = opts.fallback;
    }
    return { kind: 'emoji', value: emoji, id: String(fid || id || '') };
  }

  /** HTML inline para costos / tech-sub (img pixel o emoji). */
  function iconInlineHtml(id, opts) {
    opts = opts || {};
    var size = opts.size || 16;
    var info = iconFor(id, { size: size, fallback: opts.fallback });
    if (info.kind === 'img') {
      return '<img class="lg-icon-px lg-icon-inline" src="' + info.value +
        '" width="' + size + '" height="' + size +
        '" alt="" draggable="false" style="width:' + size + 'px;height:' + size +
        'px;image-rendering:pixelated;vertical-align:middle;">';
    }
    return info.value;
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
    var lookId = iconResolveLookId(id);
    var def = lookGet(lookId) || lookGet(id);
    if (!def) return false;
    return !!(def.grid || (def.layers && def.layers[0] && def.layers[0].grid) ||
      (def.view2d && def.view2d.grid));
  }

  global.ICON_LOOK_ALIAS = ICON_LOOK_ALIAS;
  global.iconResolveLookId = iconResolveLookId;
  global.iconFor = iconFor;
  global.iconDataUrlFromLook = iconDataUrlFromLook;
  global.iconInlineHtml = iconInlineHtml;
  global.fillIconElement = fillIconElement;
  global.iconHasCustom = iconHasCustom;
})(typeof window !== 'undefined' ? window : this);

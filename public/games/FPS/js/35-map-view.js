// 35-map-view.js — Mapa grande (iframe sitio embed+fps) + mini-mapa canvas 3×3
// Contrato A · Spike paridad sitio (vía 1 iframe) + mini esquemático.
(function (global) {
  'use strict';

  var WM = null;
  var session = {
    quadrantId: null,
    tile: null,
    placeId: null,
    mode: null
  };
  var bigOpen = false;
  var miniVisible = false;
  var pausedByMap = false;
  var bigEl = null;
  var bigCanvas = null; // legacy schematic (unused for big; mini still uses canvas)
  var bigFrame = null;
  var bigFrameLoaded = false;
  var miniEl = null;
  var miniCanvas = null;
  var placeIndex = null; // qId -> { place, factionKey }
  var MINI_LS = 'lagrieta-minimap-on';
  var sessionPinned = false; // true tras setSession explícito (puerta / host)
  var mapCloseHooked = false;
  var mapAdmin = null; // null = unresolved, true/false once known
  var terrain = null;

  function ensureWM() {
    if (WM) return WM;
    WM = global.LaGrietaWorldMap || null;
    return WM;
  }

  function ensureTerrain() {
    if (terrain) return terrain;
    var wm = ensureWM();
    if (wm && typeof wm.getTerrain === 'function') terrain = wm.getTerrain();
    return terrain;
  }

  function isMapAdmin() {
    if (mapAdmin === true) return true;
    if (mapAdmin === false) return false;
    try {
      if (new URLSearchParams(global.location.search).get('admin') === '1') {
        mapAdmin = true;
        return true;
      }
    } catch (e) {}
    try {
      if (global.__lagrietaMapAdmin === true) {
        mapAdmin = true;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function resolveMapAdmin() {
    if (isMapAdmin()) return;
    try {
      var user = null;
      try { user = firebase.auth().currentUser; } catch (e) { user = null; }
      if (!user || !user.uid) { mapAdmin = false; return; }
      if (String(user.uid).indexOf('dev-local-') === 0) { mapAdmin = false; return; }
      firebase.firestore().collection('users').doc(user.uid).get()
        .then(function (doc) {
          mapAdmin = !!(doc.exists && doc.data().isAdmin === true);
          try { global.__lagrietaMapAdmin = mapAdmin; } catch (e) {}
          // Si el mapa ya está abierto, recargar iframe con admin=1.
          if (mapAdmin && bigOpen && bigFrame) {
            bigFrameLoaded = false;
            bigFrame.src = mapIframeSrc();
            updateBigFoot();
          }
        })
        .catch(function () { mapAdmin = false; });
    } catch (e) {
      mapAdmin = false;
    }
  }

  function navigateToMapEnter(params) {
    if (!params || !params.quadrant) return;
    try {
      var url = new URL(global.location.href);
      var keys = ['quadrant', 'tile', 'place', 'owner', 'tileOwner', 'region', 'mode', 'qplaces', 'arrive'];
      keys.forEach(function (k) {
        if (params[k] != null && params[k] !== '') url.searchParams.set(k, String(params[k]));
        else url.searchParams.delete(k);
      });
      if (isMapAdmin()) url.searchParams.set('admin', '1');
      url.searchParams.set('resume', '1');
      url.searchParams.set('from', 'fps-map');
      // Mantener devAuth si venía.
      try {
        var cur = new URLSearchParams(global.location.search);
        if (cur.get('devAuth')) url.searchParams.set('devAuth', cur.get('devAuth'));
        if (cur.get('devFaction')) url.searchParams.set('devFaction', cur.get('devFaction'));
      } catch (e2) {}
      try { global.__fpsLeaving = true; } catch (e3) {}
      global.location.href = url.toString();
    } catch (e) {
      console.warn('map-enter navigate failed', e);
    }
  }

  function updateBigFoot() {
    if (!bigEl) return;
    var foot = bigEl.querySelector('.lg-map-big-foot');
    if (!foot) return;
    foot.innerHTML = isMapAdmin()
      ? 'Admin · podés entrar a cuadrantes · pin = sesión · <b>M</b> / <b>ESC</b> cierra'
      : 'Mapa del país · pin = tu sesión · <b>M</b> / <b>ESC</b> cierra · solo lectura';
  }

  function factionColor(key) {
    try {
      var F = global.LaGrietaFactions;
      if (F && F.color) return F.color(key) || '#7dd34a';
      if (F && F.FACTIONS && F.FACTIONS[key]) {
        return F.FACTIONS[key].colorDark || F.FACTIONS[key].color;
      }
    } catch (e) {}
    var fallback = {
      peronia: '#e0604a',
      chetoslovakia: '#5b8ff5',
      franjaDegrassa: '#e0b93f'
    };
    return fallback[key] || '#7dd34a';
  }

  function regionFaction(reg) {
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.forRegion) {
        return global.LaGrietaFactions.forRegion(reg);
      }
    } catch (e) {}
    return { 1: 'peronia', 2: 'franjaDegrassa', 3: 'chetoslovakia' }[Number(reg)] || null;
  }

  function readSessionFromEnv(force) {
    // Si el host ya pineó sesión (setSession), no pisar salvo force.
    if (sessionPinned && !force && session.quadrantId) return session;
    var info = null;
    try { info = global.__lagrietaQuadrantInfo; } catch (e) {}
    var q = (info && info.quadrantId) || null;
    var tile = info && info.tile != null ? info.tile : null;
    var place = (info && info.placeId) || null;
    var mode = (info && info.mode) || null;
    try {
      var p = new URLSearchParams(global.location.search);
      if (!q) q = p.get('quadrant');
      if (tile == null && p.get('tile') != null) tile = Number(p.get('tile'));
      if (!place) place = p.get('place');
      if (!mode) mode = p.get('mode');
    } catch (e) {}
    // Fallback capital por bando (si no hay sesión de territorio).
    if (!q) {
      try {
        var band = (document.body.getAttribute('data-bando') || 'neutro');
        var caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
        var key = band === 'franja' ? 'franjaDegrassa' :
          (band === 'chetoslovaquia' ? 'chetoslovakia' :
            (band === 'peronia' ? 'peronia' : null));
        if (key && caps && caps[key]) {
          q = caps[key].quadrant;
          place = caps[key].place;
          tile = caps[key].tile;
        }
      } catch (e) {}
    }
    session.quadrantId = q || null;
    session.tile = tile;
    session.placeId = place;
    session.mode = mode;
    return session;
  }

  function buildPlaceIndex() {
    var wm = ensureWM();
    placeIndex = Object.create(null);
    if (!wm || typeof wm.clonePlaces !== 'function') return placeIndex;
    var places = wm.clonePlaces();
    var cols = wm.COLS;
    var third = cols / 3;
    for (var i = 0; i < places.length; i++) {
      var p = places[i];
      p.row = wm.rowOf(p.lat);
      var lo = (Math.max(1, Math.min(3, p.reg)) - 1) * third;
      p.col = Math.floor(lo + third * (typeof p.t === 'number' ? p.t : 0.5));
      var q = wm.quadrantForPlace(p);
      if (!q) continue;
      var fk = regionFaction(p.reg);
      if (!placeIndex[q.id] || (p.capital)) {
        placeIndex[q.id] = { place: p, factionKey: fk, q: q };
      }
    }
    return placeIndex;
  }

  function parseQ(id) {
    var wm = ensureWM();
    if (!wm || !id) return null;
    return wm.parseQuadrantId(id);
  }

  function drawMap(canvas, mode) {
    if (!canvas) return;
    var wm = ensureWM();
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var cssW = canvas.clientWidth || canvas.width || 320;
    var cssH = canvas.clientHeight || canvas.height || 240;
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#0b0e08';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!wm) {
      ctx.fillStyle = '#8a8d84';
      ctx.font = '14px sans-serif';
      ctx.fillText('Mapa no disponible (worldMap)', 16, 28);
      return;
    }
    if (!placeIndex) buildPlaceIndex();
    readSessionFromEnv();

    var qcols = wm.QCOLS;
    var qrows = wm.QROWS;
    var originQc = 0;
    var originQr = 0;
    var viewCols = qcols;
    var viewRows = qrows;

    if (mode === 'neighborhood') {
      drawNeighborhood(ctx, wm, cssW, cssH);
      return;
    }

    var pad = 10;
    var cellW = (cssW - pad * 2) / viewCols;
    var cellH = (cssH - pad * 2) / viewRows;
    var cell = Math.min(cellW, cellH);
    var gridW = cell * viewCols;
    var gridH = cell * viewRows;
    var ox = pad + (cssW - pad * 2 - gridW) / 2;
    var oy = pad + (cssH - pad * 2 - gridH) / 2;

    for (var r = 0; r < viewRows; r++) {
      for (var c = 0; c < viewCols; c++) {
        var qc = originQc + c;
        var qr = originQr + r;
        if (qc < 0 || qr < 0 || qc >= qcols || qr >= qrows) continue;
        var id = wm.quadrantId(qc, qr);
        var entry = placeIndex[id];
        var x = ox + c * cell;
        var y = oy + r * cell;
        ctx.fillStyle = entry
          ? factionColor(entry.factionKey)
          : '#151910';
        var isHere = session.quadrantId && id === session.quadrantId;
        if (entry) {
          ctx.globalAlpha = isHere ? 0.85 : 0.55;
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = isHere ? '#24301a' : '#151910';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        }
        ctx.strokeStyle = isHere ? '#f0a31c' : '#2c3722';
        ctx.lineWidth = isHere ? 2 : 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      }
    }

    // Pin sesión
    if (session.quadrantId) {
      var pin = parseQ(session.quadrantId);
      if (pin) {
        var pc = pin.qc - originQc;
        var pr = pin.qr - originQr;
        if (pc >= 0 && pr >= 0 && pc < viewCols && pr < viewRows) {
          var px = ox + pc * cell + cell / 2;
          var py = oy + pr * cell + cell / 2;
          drawPin(ctx, px, py, Math.max(6, cell * 0.22));
        }
      }
    }

    ctx.fillStyle = '#dcdfd3';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText(
      'Argenlandia · ' + (session.quadrantId ? ('estás en ' + session.quadrantId) : 'sin pin de sesión') + ' · M',
      10, cssH - 10
    );
  }

  function drawNeighborhood(ctx, wm, cssW, cssH) {
    var pq = parseQ(session.quadrantId);
    if (!pq) {
      ctx.fillStyle = '#8a8d84';
      ctx.font = '12px monospace';
      ctx.fillText('Sin sector de sesión', 12, 22);
      return;
    }
    var qs = wm.QUADRANT_SIZE || 4;
    var qcols = wm.QCOLS;
    var qrows = wm.QROWS;
    var originQc = Math.max(0, pq.qc - 1);
    var originQr = Math.max(0, pq.qr - 1);
    var viewQCols = 3;
    var viewQRows = 3;
    if (originQc + viewQCols > qcols) originQc = Math.max(0, qcols - viewQCols);
    if (originQr + viewQRows > qrows) originQr = Math.max(0, qrows - viewQRows);

    var t = ensureTerrain();
    var pad = 4;
    var fineCols = viewQCols * qs;
    var fineRows = viewQRows * qs;
    var cellW = (cssW - pad * 2) / fineCols;
    var cellH = (cssH - pad * 2) / fineRows;
    var cell = Math.min(cellW, cellH);
    var gridW = cell * fineCols;
    var gridH = cell * fineRows;
    var ox = pad + (cssW - pad * 2 - gridW) / 2;
    var oy = pad + (cssH - pad * 2 - gridH) / 2;
    var c0 = originQc * qs;
    var r0 = originQr * qs;
    var sea = '#0d1822';
    var fills = [sea, '#e0604a', '#e0b93f', '#5b8ff5'];
    try {
      if (wm.factionColor) {
        fills[1] = wm.factionColor(1, 'dark') || fills[1];
        fills[2] = wm.factionColor(2, 'dark') || fills[2];
        fills[3] = wm.factionColor(3, 'dark') || fills[3];
      }
    } catch (e) {}

    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, cssW, cssH);

    if (t && t.LAND && t.REG) {
      for (var fr = 0; fr < fineRows; fr++) {
        for (var fc = 0; fc < fineCols; fc++) {
          var col = c0 + fc;
          var row = r0 + fr;
          if (col < 0 || row < 0 || col >= t.COLS || row >= t.ROWS) continue;
          var idx = row * t.COLS + col;
          var reg = t.LAND[idx] ? t.REG[idx] : 0;
          ctx.fillStyle = fills[reg] || sea;
          ctx.globalAlpha = reg ? 0.85 : 1;
          ctx.fillRect(ox + fc * cell, oy + fr * cell, cell + 0.5, cell + 0.5);
          ctx.globalAlpha = 1;
        }
      }
    } else {
      // Fallback esquemático si no hay terreno.
      for (var qr = 0; qr < viewQRows; qr++) {
        for (var qc = 0; qc < viewQCols; qc++) {
          var id = wm.quadrantId(originQc + qc, originQr + qr);
          var entry = placeIndex && placeIndex[id];
          ctx.fillStyle = entry ? factionColor(entry.factionKey) : '#151910';
          ctx.fillRect(ox + qc * qs * cell, oy + qr * qs * cell, qs * cell, qs * cell);
        }
      }
    }

    // Tiles de control (4×4) pintados sobre el terreno: la unidad real de
    // dueño del cuadrante, igual que en el mapa del sitio.
    for (var tqr = 0; tqr < viewQRows; tqr++) {
      for (var tqc = 0; tqc < viewQCols; tqc++) {
        var tid = wm.quadrantId(originQc + tqc, originQr + tqr);
        var tctrl = wm.controlFor ? wm.controlFor(tid) : null;
        if (!tctrl || !tctrl.tiles) continue;
        for (var ti = 0; ti < 16; ti++) {
          var tile = tctrl.tiles[ti];
          if (!tile || !tile.f) continue;
          var ttc = ti % qs;
          var ttr = Math.floor(ti / qs);
          var tx = ox + (tqc * qs + ttc) * cell;
          var ty = oy + (tqr * qs + ttr) * cell;
          ctx.fillStyle = factionColor(tile.f);
          ctx.globalAlpha = 0.62;
          ctx.fillRect(tx, ty, cell + 0.5, cell + 0.5);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = 'rgba(11,14,8,0.4)';
        ctx.lineWidth = 1;
        for (var gi = 1; gi < qs; gi++) {
          var vx = Math.round(ox + (tqc * qs + gi) * cell) + 0.5;
          var vz = Math.round(oy + (tqr * qs + gi) * cell) + 0.5;
          ctx.beginPath();
          ctx.moveTo(vx, oy + tqr * qs * cell);
          ctx.lineTo(vx, oy + (tqr + 1) * qs * cell);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(ox + tqc * qs * cell, vz);
          ctx.lineTo(ox + (tqc + 1) * qs * cell, vz);
          ctx.stroke();
        }
      }
    }

    // Grilla de sectores 3×3
    ctx.strokeStyle = 'rgba(232,238,243,0.18)';
    ctx.lineWidth = 1;
    for (var g = 0; g <= viewQCols; g++) {
      var gx = ox + g * qs * cell;
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, oy);
      ctx.lineTo(gx + 0.5, oy + gridH);
      ctx.stroke();
    }
    for (var g2 = 0; g2 <= viewQRows; g2++) {
      var gy = oy + g2 * qs * cell;
      ctx.beginPath();
      ctx.moveTo(ox, gy + 0.5);
      ctx.lineTo(ox + gridW, gy + 0.5);
      ctx.stroke();
    }

    // Resaltar sector actual + tile actual + pin
    var hereQc = pq.qc - originQc;
    var hereQr = pq.qr - originQr;
    if (hereQc >= 0 && hereQr >= 0 && hereQc < viewQCols && hereQr < viewQRows) {
      var hx = ox + hereQc * qs * cell;
      var hy = oy + hereQr * qs * cell;
      var hw = qs * cell;
      var hh = qs * cell;
      var liveTile = session.tile;
      if (liveTile != null && liveTile !== '' && isFinite(Number(liveTile))) {
        var lt = Math.max(0, Math.min(15, Number(liveTile)));
        var ltc = lt % qs;
        var ltr = Math.floor(lt / qs);
        var lx = ox + (hereQc * qs + ltc) * cell;
        var ly = oy + (hereQr * qs + ltr) * cell;
        ctx.strokeStyle = '#f0a31c';
        ctx.lineWidth = 2;
        ctx.strokeRect(lx + 1, ly + 1, cell - 2, cell - 2);
      }
      ctx.strokeStyle = '#f0a31c';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, hw - 2, hh - 2);
      drawPin(ctx, hx + hw / 2, hy + hh / 2, Math.max(6, cell * 1.1));
    }

    ctx.fillStyle = '#dcdfd3';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('Mini 3×3 · ' + (session.quadrantId || '—') + ' · N', 6, cssH - 6);
  }

  // Marcador GPS “estás acá” (gota). (x,y) = punta del pin.
  // No es flecha de rumbo: la orientación de cámara queda para otro paso.
  function drawPin(ctx, x, y, r) {
    var s = Math.max(5, r);
    var headY = -s * 1.2;
    var headR = s * 0.72;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(s * 0.55, -s * 0.35, headR, headY + headR * 0.55, headR, headY);
    ctx.arc(0, headY, headR, 0, Math.PI, true);
    ctx.bezierCurveTo(-headR, headY + headR * 0.55, -s * 0.55, -s * 0.35, 0, 0);
    ctx.closePath();
    ctx.fillStyle = '#f0a31c';
    ctx.strokeStyle = '#0b0e08';
    ctx.lineWidth = Math.max(1.5, s * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, headY, headR * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#0b0e08';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function mapIframeSrc() {
    readSessionFromEnv(false);
    var q = session.quadrantId || '';
    var url = '../../mapa/index.html?embed=1&fps=1';
    if (isMapAdmin()) url += '&admin=1';
    if (q) url += '&quadrant=' + encodeURIComponent(q);
    if (session.tile != null && session.tile !== '') {
      url += '&tile=' + encodeURIComponent(String(session.tile));
    }
    return url;
  }

  function postSessionToFrame(recenter) {
    if (!bigFrame || !bigFrame.contentWindow) return;
    try {
      bigFrame.contentWindow.postMessage({
        type: 'lagrieta:map-session',
        quadrantId: session.quadrantId || null,
        tile: session.tile,
        recenter: recenter !== false
      }, '*');
    } catch (e) {}
  }

  function ensureBigDom() {
    if (bigEl) return bigEl;
    bigEl = document.createElement('div');
    bigEl.id = 'lagrietaMapBig';
    bigEl.className = 'lg-map-big';
    bigEl.style.display = 'none';
    bigEl.innerHTML =
      '<div class="lg-map-big-panel">' +
        '<header class="lg-map-big-head">' +
          '<h2 class="lg-map-big-title">MAPA · ARGENLANDIA</h2>' +
          '<button type="button" class="lg-map-big-close rg-btn rg-btn-small" data-map-close>Cerrar (M / ESC)</button>' +
        '</header>' +
        '<iframe class="lg-map-big-frame" title="Mapa de Argenlandia" allow="fullscreen"></iframe>' +
        '<footer class="lg-map-big-foot"></footer>' +
      '</div>';
    document.body.appendChild(bigEl);
    bigFrame = bigEl.querySelector('iframe');
    updateBigFoot();
    bigFrame.addEventListener('load', function () {
      bigFrameLoaded = true;
      postSessionToFrame(true);
    });
    bigEl.querySelector('[data-map-close]').addEventListener('click', function () {
      closeBig();
    });
    bigEl.addEventListener('click', function (e) {
      if (e.target === bigEl) closeBig();
    });
    if (!mapCloseHooked) {
      mapCloseHooked = true;
      global.addEventListener('message', function (e) {
        var data = e.data || {};
        if (data.type === 'lagrieta:map-close') closeBig();
        if (data.type === 'lagrieta:map-enter') {
          closeBig();
          navigateToMapEnter(data.params || data);
        }
      });
    }
    return bigEl;
  }

  function ensureMiniDom() {
    if (miniEl) return miniEl;
    miniEl = document.createElement('div');
    miniEl.id = 'lagrietaMapMini';
    miniEl.className = 'lg-map-mini';
    miniEl.style.display = 'none';
    miniEl.innerHTML = '<canvas class="lg-map-mini-canvas"></canvas>';
    document.body.appendChild(miniEl);
    miniCanvas = miniEl.querySelector('canvas');
    return miniEl;
  }

  function refresh() {
    readSessionFromEnv(false);
    if (!placeIndex) buildPlaceIndex();
    if (bigOpen && bigFrameLoaded) postSessionToFrame(false);
    if (miniVisible && miniCanvas) drawMap(miniCanvas, 'neighborhood');
  }

  function refreshControls() {
    if (bigFrame && bigFrame.contentWindow) {
      try {
        bigFrame.contentWindow.postMessage(
          { type: 'lagrieta:refresh-controls' }, '*');
      } catch (e) {}
    }
    if (!placeIndex) buildPlaceIndex();
    if (miniVisible && miniCanvas) drawMap(miniCanvas, 'neighborhood');
  }

  function persistMini(on) {
    try { localStorage.setItem(MINI_LS, on ? '1' : '0'); } catch (e) {}
  }

  function restoreMiniPreference() {
    try {
      if (localStorage.getItem(MINI_LS) === '1') showMini();
    } catch (e) {}
  }

  function openBig() {
    ensureWM();
    resolveMapAdmin();
    ensureBigDom();
    updateBigFoot();
    buildPlaceIndex();
    readSessionFromEnv();
    try {
      if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isBigOpen && LaGrietaLore.isBigOpen()) {
        LaGrietaLore.closeBig();
      }
    } catch (e) {}
    bigOpen = true;
    bigEl.style.display = 'flex';
    try {
      if (!isGamePaused) {
        pausedByMap = true;
        isGamePaused = true;
        try { document.exitPointerLock(); } catch (e) {}
      } else {
        pausedByMap = false;
      }
    } catch (e) {
      pausedByMap = false;
    }
    var src = mapIframeSrc();
    var cur = bigFrame.getAttribute('src') || '';
    var needAdmin = isMapAdmin();
    var hasAdmin = cur.indexOf('admin=1') !== -1;
    if (!cur || needAdmin !== hasAdmin) {
      bigFrameLoaded = false;
      bigFrame.src = src;
    } else if (bigFrameLoaded) {
      postSessionToFrame(true);
    } else {
      // Cargando: el load handler mandará la sesión.
      bigFrame.src = src;
    }
  }

  function closeBig() {
    if (!bigOpen) return;
    bigOpen = false;
    if (bigEl) bigEl.style.display = 'none';
    try {
      if (pausedByMap) {
        pausedByMap = false;
        var menuOpen = (typeof LEVEL !== 'undefined' && LEVEL.menuOpen);
        var pauseShown = pauseMenu && pauseMenu.style.display !== 'none';
        if (!menuOpen && !pauseShown) {
          isGamePaused = false;
          try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
        }
      }
    } catch (e) {}
  }

  function toggleBig() {
    if (bigOpen) closeBig();
    else openBig();
  }

  function isBigOpen() { return !!bigOpen; }

  function uiBlocksMini() {
    try {
      if (typeof isGamePaused !== 'undefined' && isGamePaused) return true;
    } catch (e) {}
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.menuOpen) return true;
    } catch (e) {}
    try {
      if (bigOpen) return true;
    } catch (e) {}
    try {
      if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isBigOpen && LaGrietaLore.isBigOpen()) return true;
    } catch (e) {}
    try {
      if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.isOpen && LaGrietaWallet.isOpen()) return true;
    } catch (e) {}
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen()) return true;
    } catch (e) {}
    try {
      if (typeof invOpen !== 'undefined' && invOpen) return true;
    } catch (e) {}
    try {
      if (typeof cartelOpen !== 'undefined' && cartelOpen) return true;
    } catch (e) {}
    try {
      if (typeof totemOpen !== 'undefined' && totemOpen) return true;
    } catch (e) {}
    try {
      if (typeof benchOpen !== 'undefined' && benchOpen) return true;
    } catch (e) {}
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen) return true;
    } catch (e) {}
    return false;
  }

  function applyMiniVisibility() {
    if (!miniEl) return;
    var show = !!miniVisible && !uiBlocksMini();
    var next = show ? 'block' : 'none';
    if (miniEl.style.display !== next) miniEl.style.display = next;
    if (show && miniCanvas) {
      // Redibujar al volver del menú (una vez por transición).
      if (miniEl.dataset.wasHidden === '1') {
        miniEl.dataset.wasHidden = '0';
        requestAnimationFrame(function () {
          drawMap(miniCanvas, 'neighborhood');
        });
      }
    } else if (!show) {
      miniEl.dataset.wasHidden = '1';
    }
  }

  function syncMiniChrome() {
    applyMiniVisibility();
  }

  function showMini() {
    ensureWM();
    ensureMiniDom();
    buildPlaceIndex();
    readSessionFromEnv(false);
    miniVisible = true;
    persistMini(true);
    applyMiniVisibility();
    if (!uiBlocksMini()) {
      requestAnimationFrame(function () {
        drawMap(miniCanvas, 'neighborhood');
      });
    }
  }

  function hideMini() {
    miniVisible = false;
    persistMini(false);
    if (miniEl) miniEl.style.display = 'none';
  }

  function toggleMini() {
    if (miniVisible) hideMini();
    else showMini();
  }

  function isMiniVisible() { return !!miniVisible; }

  function setSession( partial ) {
    if (!partial) return;
    var prevQ = session.quadrantId;
    var prevTile = session.tile;
    if (partial.quadrantId != null) session.quadrantId = partial.quadrantId;
    if (partial.tile != null) session.tile = partial.tile;
    if (partial.placeId != null) session.placeId = partial.placeId;
    if (partial.mode != null) session.mode = partial.mode;
    sessionPinned = !!session.quadrantId;
    if (!placeIndex) buildPlaceIndex();
    // 34-host pisa setSession cada 500ms: NO recentrar ni spamear el iframe
    // si el pin no cambió (si no, el zoom del jugador se resetea a goToQuadrant).
    var pinChanged = session.quadrantId !== prevQ || session.tile !== prevTile;
    if (bigOpen && bigFrameLoaded && pinChanged) postSessionToFrame(true);
    if (miniVisible && miniCanvas && pinChanged) drawMap(miniCanvas, 'neighborhood');
  }

  function mountInto(containerEl) {
    if (!containerEl) return null;
    containerEl.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'lg-map-panel-preview';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rg-btn rg-btn-primary';
    btn.textContent = 'Ver mapa (M)';
    btn.addEventListener('click', function () { toggleBig(); });
    var hint = document.createElement('div');
    hint.className = 'rg-hint';
    hint.style.marginTop = '8px';
    hint.textContent = 'Mapa del país (paridad sitio) · pin = tu sesión / capital · M';
    wrap.appendChild(btn);
    wrap.appendChild(hint);
    containerEl.appendChild(wrap);
    return wrap;
  }

  global.LaGrietaMapView = {
    openBig: openBig,
    closeBig: closeBig,
    toggleBig: toggleBig,
    isBigOpen: isBigOpen,
    showMini: showMini,
    hideMini: hideMini,
    toggleMini: toggleMini,
    isMiniVisible: isMiniVisible,
    syncMiniChrome: syncMiniChrome,
    setSession: setSession,
    refresh: refresh,
    refreshControls: refreshControls,
    mountInto: mountInto,
    restoreMiniPreference: restoreMiniPreference,
    getSession: function () { return Object.assign({}, session); }
  };

  // Restaurar mini si el jugador lo dejó prendido + resolver admin mapa.
  if (global.document && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      try { resolveMapAdmin(); } catch (e) {}
      try { restoreMiniPreference(); } catch (e) {}
    });
  } else {
    setTimeout(function () {
      try { resolveMapAdmin(); } catch (e) {}
      try { restoreMiniPreference(); } catch (e) {}
    }, 0);
  }
})(window);

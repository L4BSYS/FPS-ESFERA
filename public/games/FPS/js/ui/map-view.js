// 35-map-view.js — Mapa grande (iframe sitio embed+fps) + mini-mapa canvas 3×3
// Contrato A · Spike paridad sitio (vía 1 iframe) + mini esquemático.
(function (global) {
  'use strict';

  var WM = null;
  var session = {
    quadrantId: null,
    tile: null,
    placeId: null,
    mode: null,
    heading: null
  };
  var headingRaf = 0;
  var lastFrameHeadingSent = null;
  var lastHeadingAt = 0;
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
      // El teleport admin recarga la página: guardar la mochila sí o sí
      // antes de navegar (el flush cloud sale por keepalive al ocultarse).
      try {
        if (typeof getPlayerInv === 'function') {
          var invNav = getPlayerInv();
          if (invNav && typeof invNav.saveProfile === 'function') invNav.saveProfile();
        }
      } catch (eSave) {}
      try {
        if (global.LaGrietaCloudSave && global.LaGrietaCloudSave.flushNow) {
          global.LaGrietaCloudSave.flushNow();
        }
      } catch (eFlush) {}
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
      : 'Mapa del país · flecha = tu sesión · <b>M</b> / <b>ESC</b> cierra · solo lectura';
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
    session.tile = validTileFor(q, tile);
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

  function refreshPlaces() {
    placeIndex = null;
    buildPlaceIndex();
    if (miniVisible && miniCanvas) drawMap(miniCanvas, 'neighborhood');
  }

  function parseQ(id) {
    var wm = ensureWM();
    if (!wm || !id) return null;
    return wm.parseQuadrantId(id);
  }

  function headingCanvasAngle(yaw) {
    var a = Number(yaw);
    if (!isFinite(a)) a = 0;
    // El jugador/cámara mira hacia -Z local: forward = (-sin yaw, 0, -cos yaw).
    // En canvas +X=derecha (este), +Y=abajo (sur); +X mundo=este, +Z mundo=sur.
    // Un arrow dibujado apuntando arriba (-Y) se rota con ángulo -yaw.
    return Math.atan2(-Math.sin(a), Math.cos(a));
  }

  function validTileFor(qid, tile) {
    if (qid == null || qid === '' || tile == null || tile === '') return null;
    var n = Number(tile);
    if (!isFinite(n)) return null;
    var wm = ensureWM();
    if (wm && typeof wm.tileInPerimeter === 'function') {
      if (!wm.tileInPerimeter(qid, n)) return null;
    }
    return Math.max(0, Math.min(15, Math.floor(n)));
  }

  function capitalQuadrantIds() {
    var out = [];
    try {
      var caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
      if (caps) {
        Object.keys(caps).forEach(function (k) {
          var c = caps[k];
          if (c && c.quadrant) out.push(String(c.quadrant));
        });
      }
    } catch (e) {}
    return out;
  }

  function tilesForQuadrant(wm, qid) {
    var ctrl = wm && wm.controlFor ? wm.controlFor(qid) : null;
    if (ctrl && ctrl.tiles && ctrl.tiles.length) {
      return { tiles: ctrl.tiles, owner: ctrl.faction || null, control: ctrl };
    }
    var cap = wm && wm.capitalForQuadrant ? wm.capitalForQuadrant(qid) : null;
    if (cap && cap.faction) {
      var out = [];
      for (var i = 0; i < 16; i++) out.push({ f: cap.faction, p: 0 });
      return { tiles: out, owner: cap.faction, control: null, capital: true };
    }
    return { tiles: null, owner: null, control: ctrl };
  }

  function strokeLandOutline(ctx, t, c0, r0, viewCols, viewRows, ox, oy, cell) {
    ctx.save();
    ctx.strokeStyle = 'rgba(226,232,220,0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    function landAt(c, r) {
      if (c < 0 || r < 0 || c >= t.COLS || r >= t.ROWS) return false;
      return !!t.LAND[r * t.COLS + c];
    }
    for (var fr = 0; fr < viewRows; fr++) {
      for (var fc = 0; fc < viewCols; fc++) {
        var col = c0 + fc;
        var row = r0 + fr;
        if (!landAt(col, row)) continue;
        var x = ox + fc * cell;
        var y = oy + fr * cell;
        if (!landAt(col, row - 1)) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
        if (!landAt(col, row + 1)) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
        if (!landAt(col - 1, row)) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
        if (!landAt(col + 1, row)) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayerArrow(ctx, x, y, size, heading) {
    var s = Math.max(5, size);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(headingCanvasAngle(heading));
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.72, s * 0.72);
    ctx.lineTo(0, s * 0.34);
    ctx.lineTo(-s * 0.72, s * 0.72);
    ctx.closePath();
    ctx.fillStyle = '#f0a31c';
    ctx.strokeStyle = '#0b0e08';
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
    ctx.fillStyle = '#0d1822';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!wm) {
      ctx.fillStyle = '#8a8d84';
      ctx.font = '14px sans-serif';
      ctx.fillText('Mapa no disponible (worldMap)', 16, 28);
      return;
    }
    if (!placeIndex) buildPlaceIndex();
    readSessionFromEnv();

    if (mode === 'neighborhood') {
      drawNeighborhood(ctx, wm, cssW, cssH);
      return;
    }

    // Mapa completo: silueta gris neutra + tiles reclamados/capitales por facción.
    var t = ensureTerrain();
    var pad = 10;
    if (t && t.LAND) {
      var cols = t.COLS;
      var rows = t.ROWS;
      var fcW = (cssW - pad * 2) / cols;
      var fcH = (cssH - pad * 2) / rows;
      var fcell = Math.min(fcW, fcH);
      var gw = fcell * cols;
      var gh = fcell * rows;
      var ox = pad + (cssW - pad * 2 - gw) / 2;
      var oy = pad + (cssH - pad * 2 - gh) / 2;
      ctx.fillStyle = '#555b52';
      for (var r0 = 0; r0 < rows; r0++) {
        for (var c0 = 0; c0 < cols; c0++) {
          if (!t.LAND[r0 * cols + c0]) continue;
          ctx.fillRect(ox + c0 * fcell, oy + r0 * fcell, fcell + 0.4, fcell + 0.4);
        }
      }
      var ids = Object.create(null);
      try {
        var list = wm.listControls ? wm.listControls() : [];
        for (var li = 0; li < list.length; li++) {
          if (list[li] && list[li].quadrantId) ids[list[li].quadrantId] = true;
        }
      } catch (e) {}
      capitalQuadrantIds().forEach(function (id) { ids[id] = true; });
      if (session.quadrantId) ids[session.quadrantId] = true;
      Object.keys(ids).forEach(function (qid) {
        var parsed = parseQ(qid);
        if (!parsed) return;
        var info = tilesForQuadrant(wm, parsed.id);
        if (!info.tiles) return;
        for (var ti = 0; ti < 16; ti++) {
          var tile = info.tiles[ti];
          if (!tile || !tile.f) continue;
          var tc = ti % 4;
          var tr = Math.floor(ti / 4);
          var col = parsed.qc * 4 + tc;
          var row = parsed.qr * 4 + tr;
          if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
          if (!t.LAND[row * cols + col]) continue;
          ctx.fillStyle = factionColor(tile.f);
          ctx.globalAlpha = 0.82;
          ctx.fillRect(ox + col * fcell, oy + row * fcell, fcell + 0.4, fcell + 0.4);
          ctx.globalAlpha = 1;
        }
      });
      strokeLandOutline(ctx, t, 0, 0, cols, rows, ox, oy, fcell);
      var sq = parseQ(session.quadrantId);
      if (sq) {
        var stile = session.tile != null && session.tile !== '' && isFinite(Number(session.tile))
          ? Math.max(0, Math.min(15, Number(session.tile)))
          : null;
        var scol = sq.qc * 4 + (stile != null ? stile % 4 : 2);
        var srow = sq.qr * 4 + (stile != null ? Math.floor(stile / 4) : 2);
        var sx = ox + (Math.max(0, Math.min(cols - 1, scol)) + 0.5) * fcell;
        var sy = oy + (Math.max(0, Math.min(rows - 1, srow)) + 0.5) * fcell;
        drawPlayerArrow(ctx, sx, sy, Math.max(6, fcell * 2.4), session.heading);
      }
    } else {
      // Fallback esquemático sin terreno: gris neutro y control real.
      var qcols = wm.QCOLS;
      var qrows = wm.QROWS;
      var cell = Math.min((cssW - pad * 2) / qcols, (cssH - pad * 2) / qrows);
      var ox2 = pad + (cssW - pad * 2 - cell * qcols) / 2;
      var oy2 = pad + (cssH - pad * 2 - cell * qrows) / 2;
      for (var qr = 0; qr < qrows; qr++) {
        for (var qc = 0; qc < qcols; qc++) {
          var id = wm.quadrantId(qc, qr);
          var info = tilesForQuadrant(wm, id);
          var isHere = session.quadrantId === id;
          ctx.fillStyle = info.owner ? factionColor(info.owner) : '#2b3029';
          ctx.globalAlpha = info.owner ? 0.78 : 1;
          ctx.fillRect(ox2 + qc * cell + 1, oy2 + qr * cell + 1, cell - 2, cell - 2);
          ctx.globalAlpha = 1;
          if (isHere) {
            ctx.strokeStyle = '#f0a31c';
            ctx.lineWidth = 2;
            ctx.strokeRect(ox2 + qc * cell + 1, oy2 + qr * cell + 1, cell - 2, cell - 2);
          }
        }
      }
      var sq2 = parseQ(session.quadrantId);
      if (sq2) {
        drawPlayerArrow(ctx, ox2 + (sq2.qc + 0.5) * cell, oy2 + (sq2.qr + 0.5) * cell,
          Math.max(6, cell * 0.5), session.heading);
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
    var landNeutral = '#555b52';

    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, cssW, cssH);

    if (t && t.LAND) {
      // 1) Tierra neutral gris (Argenlandia real, sin color de región).
      ctx.fillStyle = landNeutral;
      for (var fr = 0; fr < fineRows; fr++) {
        for (var fc = 0; fc < fineCols; fc++) {
          var col = c0 + fc;
          var row = r0 + fr;
          if (col < 0 || row < 0 || col >= t.COLS || row >= t.ROWS) continue;
          if (!t.LAND[row * t.COLS + col]) continue;
          ctx.fillRect(ox + fc * cell, oy + fr * cell, cell + 0.5, cell + 0.5);
        }
      }
      // 2) Tiles reclamados y capitales con color de facción.
      for (var tqr = 0; tqr < viewQRows; tqr++) {
        for (var tqc = 0; tqc < viewQCols; tqc++) {
          var tid = wm.quadrantId(originQc + tqc, originQr + tqr);
          var info = tilesForQuadrant(wm, tid);
          if (!info.tiles) continue;
          for (var ti = 0; ti < 16; ti++) {
            var tile = info.tiles[ti];
            if (!tile || !tile.f) continue;
            var ttc = ti % qs;
            var ttr = Math.floor(ti / qs);
            var tcol = (originQc + tqc) * qs + ttc;
            var trow = (originQr + tqr) * qs + ttr;
            if (tcol < 0 || trow < 0 || tcol >= t.COLS || trow >= t.ROWS) continue;
            if (!t.LAND[trow * t.COLS + tcol]) continue;
            ctx.fillStyle = factionColor(tile.f);
            ctx.globalAlpha = 0.82;
            ctx.fillRect(ox + (tqc * qs + ttc) * cell, oy + (tqr * qs + ttr) * cell,
              cell + 0.5, cell + 0.5);
            ctx.globalAlpha = 1;
          }
        }
      }
      // 3) Contorno real de Argenlandia.
      strokeLandOutline(ctx, t, c0, r0, fineCols, fineRows, ox, oy, cell);
    } else {
      // Fallback esquemático sin terreno.
      for (var qr = 0; qr < viewQRows; qr++) {
        for (var qc = 0; qc < viewQCols; qc++) {
          var id = wm.quadrantId(originQc + qc, originQr + qr);
          var infoF = tilesForQuadrant(wm, id);
          ctx.fillStyle = infoF.owner ? factionColor(infoF.owner) : '#2b3029';
          ctx.fillRect(ox + qc * qs * cell, oy + qr * qs * cell, qs * cell, qs * cell);
        }
      }
    }

    // Grilla de tiles 4×4 y sectores 3×3, sutiles.
    ctx.strokeStyle = 'rgba(11,14,8,0.28)';
    ctx.lineWidth = 1;
    for (var gl = 0; gl <= fineCols; gl++) {
      var vx = Math.round(ox + gl * cell) + 0.5;
      ctx.beginPath();
      ctx.moveTo(vx, oy);
      ctx.lineTo(vx, oy + gridH);
      ctx.stroke();
    }
    for (var gl2 = 0; gl2 <= fineRows; gl2++) {
      var vz = Math.round(oy + gl2 * cell) + 0.5;
      ctx.beginPath();
      ctx.moveTo(ox, vz);
      ctx.lineTo(ox + gridW, vz);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(232,238,243,0.22)';
    for (var g = 0; g <= viewQCols; g++) {
      var gx = Math.round(ox + g * qs * cell) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, oy);
      ctx.lineTo(gx, oy + gridH);
      ctx.stroke();
    }
    for (var g2 = 0; g2 <= viewQRows; g2++) {
      var gy = Math.round(oy + g2 * qs * cell) + 0.5;
      ctx.beginPath();
      ctx.moveTo(ox, gy);
      ctx.lineTo(ox + gridW, gy);
      ctx.stroke();
    }

    // Resaltar sector actual + tile actual + flecha de orientación.
    var hereQc = pq.qc - originQc;
    var hereQr = pq.qr - originQr;
    if (hereQc >= 0 && hereQr >= 0 && hereQc < viewQCols && hereQr < viewQRows) {
      var hx = ox + hereQc * qs * cell;
      var hy = oy + hereQr * qs * cell;
      var hw = qs * cell;
      var hh = qs * cell;
      var liveTile = session.tile;
      var ax = hx + hw / 2;
      var ay = hy + hh / 2;
      if (liveTile != null && liveTile !== '' && isFinite(Number(liveTile))) {
        var lt = Math.max(0, Math.min(15, Number(liveTile)));
        var ltc = lt % qs;
        var ltr = Math.floor(lt / qs);
        var lx = ox + (hereQc * qs + ltc) * cell;
        var ly = oy + (hereQr * qs + ltr) * cell;
        ctx.strokeStyle = '#f0a31c';
        ctx.lineWidth = 2;
        ctx.strokeRect(lx + 1, ly + 1, Math.max(1, cell - 2), Math.max(1, cell - 2));
        ax = lx + cell / 2;
        ay = ly + cell / 2;
      }
      ctx.strokeStyle = '#f0a31c';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, hw - 2, hh - 2);
      drawPlayerArrow(ctx, ax, ay, Math.max(5, cell * 1.35), session.heading);
    }

    ctx.fillStyle = '#dcdfd3';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('Mini 3×3 · ' + (session.quadrantId || '—') + ' · N', 6, cssH - 6);
  }

  // Compatibilidad: algunos módulos viejos podían llamar drawPin; ahora el
  // marcador de sesión es una flecha orientada por el rumbo del jugador.
  function drawPin(ctx, x, y, r) {
    drawPlayerArrow(ctx, x, y, Math.max(5, r * 0.9), session.heading);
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
        heading: session.heading,
        recenter: recenter !== false
      }, '*');
      lastFrameHeadingSent = session.heading;
      lastHeadingAt = Date.now();
    } catch (e) {}
  }

  function postHeadingToFrame() {
    if (!bigFrame || !bigFrame.contentWindow) return;
    try {
      bigFrame.contentWindow.postMessage({
        type: 'lagrieta:map-session',
        quadrantId: session.quadrantId || null,
        tile: session.tile,
        heading: session.heading,
        recenter: false,
        headingOnly: true
      }, '*');
      lastFrameHeadingSent = session.heading;
      lastHeadingAt = Date.now();
    } catch (e) {}
  }

  function scheduleMiniDraw() {
    if (!miniVisible || !miniCanvas) return;
    if (headingRaf) return;
    headingRaf = requestAnimationFrame(function () {
      headingRaf = 0;
      if (miniVisible && miniCanvas && !uiBlocksMini()) {
        drawMap(miniCanvas, 'neighborhood');
      }
    });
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
          '<button type="button" class="lg-map-big-close rg-btn rg-btn-small" data-map-close title="Cerrar" aria-label="Cerrar">' + ((typeof isMobile !== 'undefined' && isMobile) ? '✕' : 'Cerrar (M / ESC)') + '</button>' +
        '</header>' +
        '<iframe class="lg-map-big-frame" title="Mapa de Argenlandia" allow="fullscreen"></iframe>' +
        '<footer class="lg-map-big-foot"></footer>' +
      '</div>';
    document.body.appendChild(bigEl);
    bigFrame = bigEl.querySelector('iframe');
    updateBigFoot();
    bigFrame.addEventListener('load', function () {
      bigFrameLoaded = true;
      lastFrameHeadingSent = null;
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

  function setHeading(yaw) {
    var v = Number(yaw);
    if (!isFinite(v)) return;
    v = Math.atan2(Math.sin(v), Math.cos(v));
    var prev = session.heading;
    session.heading = v;
    if (miniVisible && (prev == null || Math.abs(v - prev) > 0.015)) {
      scheduleMiniDraw();
    }
    if (bigOpen && bigFrameLoaded) {
      var now = Date.now();
      if (lastFrameHeadingSent == null ||
          Math.abs(v - lastFrameHeadingSent) > 0.02 ||
          now - lastHeadingAt > 120) {
        postHeadingToFrame();
      }
    }
  }

  function setSession( partial ) {
    if (!partial) return;
    var prevQ = session.quadrantId;
    var prevTile = session.tile;
    if (partial.quadrantId != null) session.quadrantId = partial.quadrantId;
    if ('tile' in partial) session.tile = validTileFor(session.quadrantId, partial.tile);
    if ('placeId' in partial) session.placeId = partial.placeId || null;
    if ('mode' in partial) session.mode = partial.mode || null;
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
    hint.textContent = 'Mapa del país (paridad sitio) · flecha = tu sesión / capital · M';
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
    setHeading: setHeading,
    refresh: refresh,
    refreshControls: refreshControls,
    refreshPlaces: refreshPlaces,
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

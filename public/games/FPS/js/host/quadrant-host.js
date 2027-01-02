// js/34-host.js — Puente de cuadrantes para el FPS (Corte 1).
//
// El mapa abre el FPS con ?quadrant=qcXrY&owner=faccion&region=N.
// Este módulo:
//   1. lee el estado real del cuadrante (Firestore o fallback del mapa),
//   2. reemplaza las tres territorios de práctica por el ancla del dueño,
//   3. muestra la información del cuadrante dentro de los menús del FPS,
//   4. valida el estado del cuadrante con Cloud Functions,
//   5. cuando destruyen el ancla en modo ataque, reporta la captura.
//
// Sin `quadrant` no hace nada: el FPS sigue funcionando standalone.
// Se carga después de fpsBoot() (fase quadrant del loader) para que init/auto-start ya corrió.

(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var quadrantId = params.get('quadrant');
  if (!quadrantId) return;

  // 19-levels.js consulta esta bandera para no sembrar las tres facciones
  // de campaña dentro de un cuadrante que tiene un solo dueño.
  window.__lagrietaQuadrantMode = true;
  window.__lagrietaQuadrantId = quadrantId;
  try { if (typeof LEVEL !== 'undefined' && LEVEL) LEVEL.quadrantId = quadrantId; } catch (e0) {}

  var ownerFallback = params.get('owner') || null;
  // El mapa manda el dueño del tile clickeado: en un sector mixto el dueño
  // macro no alcanza para saber a quién pertenece ese tile.
  var tileOwnerFallback = params.get('tileOwner') || ownerFallback || null;
  var region = params.get('region') || null;
  var requestedMode = params.get('mode') || '';
  var territory = window.LaGrietaTerritory || null;
  // Habitación = sector entero; el ancla vive en el centro del TILE de entrada
  // (grilla 4×4). Sectores mixtos: cada tile puede tener dueño distinto y el
  // ancla refleja ese tile (no el centro del cuarto).
  var requestedTile = territory && territory.normalizeTile
    ? territory.normalizeTile(params.get('tile')) : null;
  var tile = requestedTile != null ? requestedTile : 0;

  var FACTION_COLORS = {
    peronia: identityColorCss('faction-red-ui', '#c53a27'),
    chetoslovakia: identityColorCss('faction-blue-ui', '#3b6fe0'),
    franjaDegrassa: identityColorCss('faction-yellow-ui', '#d3a928')
  };
  var FACTION_LABELS = {
    peronia: 'Peronia',
    chetoslovakia: 'Chetoslovaquia',
    franjaDegrassa: 'Franja Degrassa'
  };
  var BAND_BY_FACTION = {
    peronia: 'red',
    chetoslovakia: 'blue',
    franjaDegrassa: 'yellow'
  };
  // Si llega 'red'/'blue'/'yellow' (banda) en vez de la clave larga, lo
  // traducimos. Sin esto bandOf('red') caía al default yellow.
  var FACTION_BY_BAND = {
    red: 'peronia',
    blue: 'chetoslovakia',
    yellow: 'franjaDegrassa'
  };

  function normalizeFactionKey(value) {
    if (value == null || value === '') return null;
    var raw = String(value).trim();
    if (!raw) return null;
    if (BAND_BY_FACTION[raw]) return raw;
    var lower = raw.toLowerCase();
    if (BAND_BY_FACTION[lower]) return lower;
    if (FACTION_BY_BAND[lower]) return FACTION_BY_BAND[lower];
    try {
      if (territory && typeof territory.normalizeFaction === 'function') {
        var n = territory.normalizeFaction(raw);
        if (n) return n;
      }
    } catch (e) {}
    try {
      if (territory && typeof territory.factionFromBand === 'function') {
        var f = territory.factionFromBand(raw);
        if (f) return f;
      }
    } catch (e) {}
    return null;
  }

  function getWorldMap() {
    return window.LaGrietaWorldMap || null;
  }

  function quadrantAllowed(qid) {
    if (!qid) return false;
    try {
      var wm = getWorldMap();
      if (wm && typeof wm.quadrantInPerimeter === 'function') {
        return !!wm.quadrantInPerimeter(qid);
      }
    } catch (e) {}
    return true;
  }

  function tileAllowed(qid, idx) {
    if (!qid) return false;
    try {
      var wm = getWorldMap();
      if (wm && typeof wm.tileInPerimeter === 'function') {
        return !!wm.tileInPerimeter(qid, idx);
      }
    } catch (e) {}
    return true;
  }

  function firstLandTile(qid) {
    try {
      var wm = getWorldMap();
      if (wm && typeof wm.firstTileInPerimeter === 'function') {
        return wm.firstTileInPerimeter(qid);
      }
    } catch (e) {}
    return null;
  }

  function capitalOwnerOf(qid) {
    if (!qid) return null;
    try {
      var wm = getWorldMap();
      if (wm && typeof wm.capitalOwnerForQuadrant === 'function') {
        return normalizeFactionKey(wm.capitalOwnerForQuadrant(qid));
      }
    } catch (e) {}
    return null;
  }

  function emptyTileList() {
    var tiles = [];
    for (var i = 0; i < 16; i++) tiles.push(null);
    return tiles;
  }

  if (!tileAllowed(quadrantId, tile)) {
    var landTile = firstLandTile(quadrantId);
    if (landTile != null) tile = landTile;
  }
  var initialCapOwner = capitalOwnerOf(quadrantId);

  var state = {
    quadrantId: quadrantId,
    tile: tile,
    playerTile: tile,
    claimInFlight: false,
    tileOwner: initialCapOwner,
    tilePoints: 0,
    owner: initialCapOwner,
    playerFaction: null,
    mode: requestedMode === 'defend' ? 'defend' : 'attack',
    control: null,
    anchor: null,
    anchors: [],
    presenceSig: '',
    captured: false,
    sectorCaptured: false,
    reported: false,
    defendScheduled: false,
    defendReported: false
  };

  // Título temprano para el intro JUGAR del menú madre (Fase C).
  function currentTileIndex() {
    var idx = state.playerTile != null ? state.playerTile : state.tile;
    return isFinite(Number(idx)) ? Number(idx) : 0;
  }

  function currentTileOwner() {
    var idx = currentTileIndex();
    if (state.control && state.control.tiles) {
      return tileOwnerFromControl(state.control, idx);
    }
    return state.tileOwner;
  }

  // Última posición jugable para persistencia cloud (cloud-save la lee en
  // cada flush; el espejo local lagrieta_lastpos_v1 reanuda al entrar).
  try {
    window.__lagrietaLastPosition = function () {
      try {
        if (!state.quadrantId || typeof player === 'undefined' || !player ||
            !player.container) return null;
        // Nunca capturar adentro de la oficina pocket (coords z~420, fuera de
        // la arena: reanudar ahí es caer al vacío), ni en coop, ni en el aire.
        try {
          if (typeof isGovOfficePocketActive === 'function' &&
              isGovOfficePocketActive()) return null;
        } catch (e) {}
        try {
          if (typeof window !== 'undefined' && window.ONLINE &&
              window.ONLINE.roomId) return null;
        } catch (e2) {}
        if (player.isOnGround === false) return null;
        var pp = player.container.position;
        if (!isFinite(pp.x) || !isFinite(pp.z) ||
            Math.abs(pp.x) > 78 || Math.abs(pp.z) > 78) return null;
        if (!isFinite(pp.y) || pp.y < 0.2 || pp.y > 8) return null;
        return {
          mode: 'quadrant',
          quadrantId: state.quadrantId,
          tile: (typeof currentTileIndex === 'function') ?
            currentTileIndex() : (state.tile || 0),
          owner: state.owner || null,
          place: (function () {
            try {
              var inf = window.__lagrietaQuadrantInfo;
              return (inf && inf.quadrantId === state.quadrantId) ?
                (inf.placeId || null) : null;
            } catch (e) { return null; }
          })(),
          x: Math.round(pp.x * 100) / 100,
          y: Math.round(pp.y * 100) / 100,
          z: Math.round(pp.z * 100) / 100,
          yaw: Math.round((player.container.rotation.y || 0) * 1000) / 1000,
          ts: Date.now()
        };
      } catch (e) { return null; }
    };
  } catch (ePos) {}

  function publishQuadrantInfo() {
    var placeId = params.get('place') || null;
    var placeName = null;
    try { placeName = placeNameOf(placeId); } catch (e) { placeName = null; }
    if (!placeName && placeId) placeName = placeId;
    var modeLabel = state.mode === 'defend' ? 'Defensa' :
      (state.mode === 'attack' ? 'Ataque' : '');
    var titleCore = placeName || state.quadrantId || 'Territorio';
    var liveTile = currentTileIndex();
    var liveOwner = currentTileOwner();
    window.__lagrietaQuadrantInfo = {
      title: titleCore + (modeLabel ? (' · ' + modeLabel) : ''),
      placeId: placeId,
      placeName: placeName,
      quadrantId: state.quadrantId,
      tile: liveTile,
      mode: state.mode,
      owner: state.owner,
      tileOwner: liveOwner
    };
    try {
      var bandFaction = state.playerFaction || liveOwner || state.owner ||
        params.get('owner') || params.get('tileOwner');
      if (typeof window.applyMenuBando === 'function') window.applyMenuBando(bandFaction);
    } catch (e) {}
    try {
      if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.setSession) {
        LaGrietaMapView.setSession({
          quadrantId: state.quadrantId,
          tile: liveTile,
          placeId: placeId,
          mode: state.mode
        });
      }
    } catch (e) {}
  }
  publishQuadrantInfo();

  function factionLabel(key) {
    return FACTION_LABELS[key] || 'Sin control';
  }

  function factionColor(key) {
    return FACTION_COLORS[key] || '#8a98a5';
  }

  // Banda para skin/NPCs. null = sin dueño conocido (NO default yellow).
  function bandOf(faction) {
    var key = normalizeFactionKey(faction);
    return key ? (BAND_BY_FACTION[key] || null) : null;
  }

  function toast(text) {
    try {
      if (typeof lvToast === 'function') { lvToast(text); return; }
      if (typeof showPlacementMessage === 'function') { showPlacementMessage(text); return; }
    } catch (e) {}
    console.log('[cuadrante]', text);
  }

  function playerFactionKey() {
    var band = null;
    try {
      if (typeof getPlayerFaction === 'function') band = getPlayerFaction();
    } catch (e) {}
    if (band) {
      return normalizeFactionKey(
        territory && territory.factionFromBand
          ? territory.factionFromBand(band) : band
      );
    }
    // Tester local (?devAuth=1): el usuario falso no tiene users/{uid}.alignment
    // en Firestore, así que tomamos el bando declarado por devAuth.
    try {
      var dev = window.LaGrietaDevAuth;
      if (dev && typeof dev.isActive === 'function' && dev.isActive() &&
          typeof dev.getAlignment === 'function') {
        var devFaction = normalizeFactionKey(dev.getAlignment());
        if (devFaction) return devFaction;
      }
    } catch (eDev) {}
    return null;
  }

  function regionFaction() {
    var reg = currentRegion();
    if (!worldMap || typeof worldMap.regionFaction !== 'function' || reg == null) return null;
    var numeric = Number(reg);
    return isFinite(numeric)
      ? normalizeFactionKey(worldMap.regionFaction(numeric))
      : null;
  }

  // Atlas de cuadrantes (región dominante por sector). Cache lazy.
  var atlasById = null;
  function getAtlasById() {
    if (atlasById) return atlasById;
    if (!worldMap || typeof worldMap.buildQuadrants !== 'function' ||
        typeof worldMap.getTerrain !== 'function') return null;
    try {
      var t = worldMap.getTerrain();
      var built = worldMap.buildQuadrants({
        COLS: worldMap.COLS,
        ROWS: worldMap.ROWS,
        LAND: t.LAND,
        REG: t.REG,
        places: worldMap.CANONICAL_PLACES || []
      });
      atlasById = (built && built.byId) || null;
    } catch (e) {
      atlasById = null;
    }
    return atlasById;
  }

  function currentRegion() {
    try {
      if (params && params.get('region') != null && params.get('region') !== '') {
        return params.get('region');
      }
    } catch (e) {}
    return region;
  }

  function setActiveRegion(value) {
    if (value == null || value === '') return;
    region = String(value);
    try {
      if (params && typeof params.set === 'function') params.set('region', region);
    } catch (e) {}
  }

  function regionForQuadrantId(qid) {
    var byId = getAtlasById();
    if (byId && byId[qid] && byId[qid].region) return byId[qid].region;
    return null;
  }

  // El atlas de regiones no otorga control provisorio: sólo las capitales
  // tienen dueño permanente y el resto arranca neutral.
  function factionFromAtlas(qid) {
    return capitalOwnerOf(qid);
  }

  // Dueño inicial real: capital permanente o null (neutral).
  function ownershipHint(opts) {
    opts = opts || {};
    var cap = capitalOwnerOf(state.quadrantId);
    if (cap) return cap;
    return normalizeFactionKey(opts.owner) ||
      normalizeFactionKey(opts.tileOwner) ||
      null;
  }

  // Igual que boot: si no hay cache con tiles, fallback real (capital o neutral).
  function ensureTravelControl(opts) {
    opts = opts || {};
    var cached = null;
    try {
      cached = worldMap && worldMap.controlFor
        ? worldMap.controlFor(state.quadrantId) : null;
    } catch (e) { cached = null; }
    if (cached && cached.tiles && cached.tiles.length) {
      applyControlToState(cached, false);
      return true;
    }
    var hint = capitalOwnerOf(state.quadrantId);
    if (!territory || typeof territory.fallbackControl !== 'function') {
      applyControlToState({
        quadrantId: state.quadrantId,
        faction: hint,
        dominant: hint,
        points: 0,
        contested: false,
        tiles: null,
        source: 'fallback',
        defense: { anchorHp: 240, npcTier: 1 }
      }, false);
      return !!(state.control && state.control.tiles);
    }
    var fb = territory.fallbackControl(state.quadrantId, hint);
    applyControlToState(fb, false);
    return !!(state.control && state.control.tiles);
  }

  // Quién defiende el ancla local: el dueño del tile o el dueño macro real.
  // Nunca facción de la región ni banda cruda.
  function defenderFaction() {
    return normalizeFactionKey(currentTileOwner()) ||
      normalizeFactionKey(state.owner) ||
      capitalOwnerOf(state.quadrantId) ||
      null;
  }

  function tileEntryFromControl(control, index) {
    if (!control || !control.tiles || !control.tiles[index]) return null;
    return control.tiles[index];
  }

  function tileOwnerFromControl(control, index) {
    var entry = tileEntryFromControl(control, index);
    if (!entry || !entry.f) return null;
    return normalizeFactionKey(entry.f);
  }

  // Empuja el control al atlas in-memory del FPS (mismo store que el mapa).
  function publishControlToMap(control) {
    if (!control) return;
    var id = control.quadrantId || state.quadrantId;
    if (!id || !worldMap || typeof worldMap.setControl !== 'function') return;
    try {
      worldMap.setControl(id, {
        faction: control.faction,
        dominant: control.dominant,
        points: control.points,
        contested: control.contested,
        tiles: control.tiles,
        seasonId: control.seasonId,
        updatedAt: control.updatedAt
      });
    } catch (e) {}
  }

  function syncTileLayer() {
    var layer = window.LaGrietaQuadrantTiles;
    if (!layer || typeof layer.sync !== 'function') return false;
    var ok = false;
    try {
      ok = layer.sync({
        quadrantId: state.quadrantId,
        tile: currentTileIndex(),
        control: state.control,
        playerFaction: playerFactionKey() || state.playerFaction,
        onClaim: claimTile
      });
    } catch (e) {}
    syncWorldAuthoring();
    return ok;
  }

  function syncWorldAuthoring() {
    try {
      var wa = window.LaGrietaWorldAuthoring;
      if (wa && typeof wa.sync === 'function') wa.sync(state.quadrantId);
    } catch (e) {}
  }

  function refreshMapViews() {
    try {
      if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.refreshControls) {
        LaGrietaMapView.refreshControls();
      }
    } catch (e) {}
  }

  function normalizeTilesForControl(raw, qid) {
    var tiles = [];
    var targetQid = qid || state.quadrantId;
    for (var i = 0; i < 16; i++) {
      var entry = raw && raw[i] ? raw[i] : null;
      if (!entry || !tileAllowed(targetQid, i)) { tiles.push(null); continue; }
      var f = normalizeFactionKey(entry.f || entry.faction);
      if (!f) { tiles.push(null); continue; }
      var pts = entry.p != null ? entry.p : entry.points;
      tiles.push({ f: f, p: Math.max(0, Math.round(Number(pts) || 0)) });
    }
    return tiles;
  }

  function buildControlFromTiles(tiles, opts) {
    opts = opts || {};
    var macro = null;
    try {
      if (worldMap && typeof worldMap.macroFromTiles === 'function') {
        macro = worldMap.macroFromTiles(tiles);
      }
    } catch (e) { macro = null; }
    if (!macro) {
      var counts = {};
      var pointsBy = {};
      var dominant = null;
      for (var i = 0; i < 16; i++) {
        var entry = tiles && tiles[i];
        if (!entry || !entry.f) continue;
        counts[entry.f] = (counts[entry.f] || 0) + 1;
        pointsBy[entry.f] = (pointsBy[entry.f] || 0) + (Number(entry.p) || 0);
        if (!dominant || counts[entry.f] > (counts[dominant] || 0) ||
            (counts[entry.f] === counts[dominant] &&
             pointsBy[entry.f] > (pointsBy[dominant] || 0))) {
          dominant = entry.f;
        }
      }
      macro = {
        faction: dominant && counts[dominant] > 8 ? dominant : null,
        dominant: dominant || null,
        points: dominant ? (pointsBy[dominant] || 0) : 0,
        contested: !!dominant && (Object.keys(counts).length > 1 || counts[dominant] <= 8),
        tileCounts: dominant ? counts : null
      };
    }
    var hasOwner = Object.prototype.hasOwnProperty.call(opts, 'owner');
    var hasDominant = Object.prototype.hasOwnProperty.call(opts, 'dominant');
    var owner = hasOwner ? normalizeFactionKey(opts.owner) : normalizeFactionKey(macro.faction);
    var dom = hasDominant ? normalizeFactionKey(opts.dominant) : normalizeFactionKey(macro.dominant);
    var points = opts.points != null && isFinite(Number(opts.points))
      ? Math.max(0, Math.round(Number(opts.points)))
      : (Number(macro.points) || 0);
    var prev = state.control || {};
    return {
      quadrantId: state.quadrantId,
      faction: owner,
      dominant: dom || owner,
      points: points,
      contested: opts.contested != null ? opts.contested === true : macro.contested === true,
      tiles: tiles,
      tileCounts: opts.tileCounts || macro.tileCounts || null,
      seasonId: prev.seasonId || null,
      defense: prev.defense || null,
      updatedAt: opts.updatedAt || prev.updatedAt || null,
      source: opts.source || prev.source || 'fallback'
    };
  }

  function canLocalClaim() {
    try {
      var dev = window.LaGrietaDevAuth;
      if (dev && typeof dev.isActive === 'function' && dev.isActive()) return true;
    } catch (e) {}
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    } catch (e2) {}
    try {
      if (!window.firebase || typeof firebase.functions !== 'function') return true;
    } catch (e3) {
      return true;
    }
    return false;
  }

  function applyClaimControl(tileIndex, control, opts) {
    opts = opts || {};
    state.captured = false;
    state.reported = false;
    state.playerFaction = playerFactionKey() || state.playerFaction;
    applyControlToState(control, true);
    var entry = tileEntryFromControl(control, tileIndex);
    state.sectorCaptured = !!opts.sectorCaptured;
    try { syncTerritoryToOwner(); } catch (e) {}
    try { renderInfo(); } catch (e) {}
    try { refreshMapViews(); } catch (e) {}
    notifyParent({
      captured: true,
      sectorCaptured: !!opts.sectorCaptured,
      tile: tileIndex,
      tileOwner: entry && entry.f ? entry.f : null,
      owner: control.faction || null,
      points: control.points
    }, tileIndex);
  }

  function applyLocalClaim(qid, tileIndex, faction) {
    if (!tileAllowed(qid, tileIndex)) {
      toast('Ese tile está fuera de Argenlandia.');
      return;
    }
    if (capitalOwnerOf(qid)) {
      toast('Las capitales son permanentes y no se pueden reclamar.');
      return;
    }
    var tiles = normalizeTilesForControl(state.control && state.control.tiles, qid);
    tiles[tileIndex] = { f: faction, p: 400 };
    var control = buildControlFromTiles(tiles, { source: 'local' });
    if (territory && typeof territory.saveLocalControl === 'function') {
      try { territory.saveLocalControl(qid, control); } catch (e) {}
    }
    applyClaimControl(tileIndex, control, { sectorCaptured: false });
    toast('Reclamo local: tile ' + tileIndex + ' para ' + factionLabel(faction) + '.');
  }

  function applyServerClaim(tileIndex, result) {
    var tiles = null;
    if (result.tiles && result.tiles.length === 16) {
      tiles = normalizeTilesForControl(result.tiles, state.quadrantId);
    } else {
      tiles = normalizeTilesForControl(state.control && state.control.tiles, state.quadrantId);
      var ownerKey = normalizeFactionKey(result.tileOwner) ||
        playerFactionKey() || state.playerFaction;
      if (ownerKey) {
        tiles[tileIndex] = {
          f: ownerKey,
          p: Number(result.tilePoints) || (Number(result.gained) || 400)
        };
      }
    }
    var control = buildControlFromTiles(tiles, {
      owner: result.owner,
      dominant: result.dominant,
      points: result.points,
      contested: result.contested,
      tileCounts: result.tileCounts,
      source: 'firestore'
    });
    applyClaimControl(tileIndex, control, {
      sectorCaptured: !!result.sectorCaptured
    });
    if (result.sectorCaptured) {
      toast('¡Sector conquistado para ' + factionLabel(control.faction) + '!' + cuponesRestantesTxt());
    } else {
      toast('¡Tile ' + tileIndex + ' reclamado para ' + factionLabel(state.playerFaction) + '!' + cuponesRestantesTxt());
    }
  }

  // —— Trámites pagos de ventanilla + teletransportador (2026-12-25) ——
  // La ventanilla cobra en la moneda de la facción del trámite; el
  // teletransportador cobra en la moneda de la capital donde está la máquina.
  // Ambos aceptan línea de crédito. El servidor valida cooldowns/candado
  // territorial y la habilitación de la máquina (renewTeleporter); los
  // documentos y el expediente viven en el perfil local de la mochila.
  var CLAIM_CHANNEL_MS = 3000;

  function tramiteInv() {
    try {
      if (typeof getPlayerInv === 'function') return getPlayerInv();
    } catch (e) {}
    return null;
  }

  // Flush inmediato a la nube (players/{uid}) tras eventos de progresión.
  function cloudFlush() {
    try {
      if (window.LaGrietaCloudSave && window.LaGrietaCloudSave.flushNow) {
        window.LaGrietaCloudSave.flushNow();
      }
    } catch (e) {}
  }

  function tramiteLastError() {
    try {
      if (territory && territory.lastReportError) return territory.lastReportError;
    } catch (e) {}
    try {
      if (typeof window !== 'undefined' && window.__lagrietaTerritoryError) {
        return window.__lagrietaTerritoryError;
      }
    } catch (e2) {}
    return null;
  }

  function capitalQuadrantFor(factionKey) {
    try {
      var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      var cap = caps && caps[factionKey];
      return cap ? cap.quadrant : null;
    } catch (e) { return null; }
  }

  function fmtStamp(ts) {
    try {
      return new Date(ts).toLocaleString('es-AR');
    } catch (e) { return String(ts); }
  }

  // Caché de habilitación del teletransportador por cuadrante. La máquina
  // (diálogo hablar) lee el estado sincrónico y refresca en segundo plano;
  // la ventanilla 3 actualiza la caché al renovar.
  var teleporterMachineCache = Object.create(null);

  function teleporterMachineState(qid, cb, force) {
    var cbFn = typeof cb === 'function' ? cb : function () {};
    if (!qid) { cbFn({ validUntil: 0, error: true, fetchedAt: Date.now() }); return; }
    var entry = teleporterMachineCache[qid];
    if (!entry) entry = teleporterMachineCache[qid] = { state: null, loadedAt: 0, pending: null };
    if (!force && entry.state && entry.loadedAt && (Date.now() - entry.loadedAt) < 15000) {
      cbFn(entry.state);
      return;
    }
    if (entry.pending) { entry.pending.push(cbFn); return; }
    entry.pending = [cbFn];
    var done = false;
    function finish(v) {
      if (done) return;
      done = true;
      var st = {
        validUntil: Number(v && v.validUntil) || 0,
        error: !!(v && v.error),
        fetchedAt: Date.now()
      };
      entry.state = st;
      entry.loadedAt = st.fetchedAt;
      var list = entry.pending || [];
      entry.pending = null;
      for (var i = 0; i < list.length; i++) {
        try { list[i](st); } catch (eCb) {}
      }
    }
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) {
        firebase.firestore().collection('quadrants').doc(qid).get()
          .then(function (snap) {
            var d = snap.exists ? (snap.data() || {}) : {};
            var t = d.teleporter || {};
            finish({ validUntil: Number(t.validUntil) || 0 });
          })
          .catch(function () { finish({ validUntil: 0, error: true }); });
        return;
      }
    } catch (e) {}
    finish({ validUntil: 0, error: true });
  }

  function teleporterMachineStateSync(qid) {
    var entry = teleporterMachineCache[qid];
    return (entry && entry.state) ? entry.state : null;
  }

  function refreshTeleporterMachineState(qid, cb) {
    return teleporterMachineState(qid, cb, true);
  }

  // Bóveda municipal (server): el depósito/retiro en la cuenta de crédito
  // suma/resta al total de la moneda de la facción en factionVault/{faccion}.
  // Best-effort: si no hay sesión, el movimiento queda solo en tu perfil local.
  function reportVaultMovement(factionKey, delta) {
    try {
      if (typeof firebase === 'undefined' || !firebase.functions ||
          typeof firebase.functions().httpsCallable !== 'function') return;
      firebase.functions().httpsCallable('reportVaultMovement')({ currency: factionKey, delta: delta })
        .then(function (res) {
          // Espejo local: la cartelera lee __lagrietaVaultTotals, que se
          // carga una vez por cuadrante — sin esto queda viejo tras depositar.
          // El total devuelto manda (la reconciliacion puede atribuir sin sumar).
          try {
            var vt = window.__lagrietaVaultTotals || (window.__lagrietaVaultTotals = {});
            var vaultNow2 = res && res.data &&
              Math.floor(Number(res.data.vault));
            vt[factionKey] = (vaultNow2 != null && isFinite(vaultNow2) && vaultNow2 >= 0)
              ? vaultNow2
              : Math.max(0, Math.floor(Number(vt[factionKey]) || 0) + delta);
          } catch (eVt) {}
        })
        .catch(function (err) {
          try { console.warn('[vault] reporte a servidor fallo:', err && err.message); } catch (eV) {}
        });
    } catch (e) {}
  }

  function renewTeleporterCF(qid) {
    return new Promise(function (resolve) {
      try {
        if (typeof firebase === 'undefined' || !firebase.functions ||
            typeof firebase.functions().httpsCallable !== 'function') {
          resolve(null);
          return;
        }
        firebase.functions().httpsCallable('renewTeleporter')({ quadrantId: qid })
          .then(function (result) {
            resolve(result && result.data ? result.data : null);
          })
          .catch(function (err) {
            try {
              window.__lagrietaTerritoryError = {
                code: err && err.code,
                message: err && err.message
              };
            } catch (e) {}
            resolve(null);
          });
      } catch (e2) { resolve(null); }
    });
  }

  // Devuelve resultado legible para la pantalla de diálogo (éxito/fracaso
  // persistente, sin depender del toast): { ok, title, lines[2] }. El de
  // teletransporte es asíncrono (Promise<resultado>).
  function runTramite(kind, factionKey) {
    function fail(title, line1, line2) {
      return { ok: false, title: title, lines: [line1 || '', line2 || ''] };
    }
    function payErrLine(pay) {
      return pay.error + '. Vendé recursos en el puesto de mercado de tu capital o emití crédito en la ventanilla 3.';
    }
    function payOkLine(pay, fee) {
      if (pay.fromCredit > 0) {
        return 'Pagaste ' + fee +
          ' con saldo y crédito (deuda +' + pay.fromCredit + ').';
      }
      var glyphL = '';
      try {
        if (window.LaGrietaMarket && window.LaGrietaMarket.currencyGlyph) {
          glyphL = window.LaGrietaMarket.currencyGlyph(factionKey);
        }
      } catch (eGlyphL) {}
      var foreignTxt = (playerF && factionKey && factionKey !== playerF)
        ? ' (moneda local de esta municipalidad)'
        : ' de moneda de tu facción';
      return 'Pagaste ' + fee + ' ' + glyphL + foreignTxt + '.';
    }
    var inv = tramiteInv();
    if (!inv) {
      return fail('Sin mochila activa', 'No tenés mochila activa para pagar trámites.', 'No se hizo ningún cargo.');
    }
    var playerF = normalizeFactionKey(playerFactionKey() || state.playerFaction);
    var isForeignTramite = !!(factionKey && playerF && factionKey !== playerF);
    if (isForeignTramite) {
      // Permiso gremial: pasaporte vigente + predominio en el Monte
      // Libertador (misma regla que la compuerta de dialogo).
      var fstPay = null;
      try { fstPay = foreignTramitesSync(); } catch (eFstPay) {}
      try { refreshForeignTramites(); } catch (eFstKick) {}
      if (!fstPay || !fstPay.ok) {
        return fail('Municipalidad ajena',
          'Necesitás pasaporte vigente y predominio de tu facción en ' +
            'el Monte Libertador (Los Gremios) para tramitar acá.',
          'No se hizo ningún cargo.');
      }
    }
    // Lo emitido queda a nombre de TU faccion; la tasa se paga en la
    // moneda de esta municipalidad (la que corre en la ventanilla).
    var docFaction = isForeignTramite ? playerF : factionKey;
    if (kind.indexOf('creditoDepositar') === 0 || kind.indexOf('creditoRetirar') === 0) {
      var isDep = kind.indexOf('creditoDepositar') === 0;
      var amtArg = kind.indexOf('Todo') > 0 ? 'all' : 100;
      var glyph0 = '';
      try { if (window.LaGrietaMarket && window.LaGrietaMarket.currencyGlyph) glyph0 = window.LaGrietaMarket.currencyGlyph(docFaction); } catch (e) {}
      var mv = isDep ? inv.depositCredit(docFaction, amtArg) : inv.withdrawCredit(docFaction, amtArg);
      if (!mv.ok) {
        return fail(isDep ? 'Depósito rechazado' : 'Retiro rechazado',
          mv.error + '.',
          'No se movió dinero de tu cuenta. Emití la línea en la ventanilla 3 si todavía no la tenés.');
      }
      cloudFlush();
      reportVaultMovement(docFaction, isDep ? mv.amount : -mv.amount);
      if (isDep) {
        return {
          ok: true,
          title: 'Depósito en tu cuenta',
          lines: [
            'Depositaste ' + mv.amount + ' ' + glyph0 + ' en tu cuenta de crédito.',
            (mv.repaid > 0 ? 'Saldaste ' + mv.repaid + ' de deuda (restan ' + mv.debt + '). ' : '') +
              'Saldo a favor: ' + mv.balance + '. Suma a la bóveda de tu facción.'
          ]
        };
      }
      return {
        ok: true,
        title: 'Retiro de tu cuenta',
        lines: [
          'Retiraste ' + mv.amount + ' ' + glyph0 + ' a tu billetera.',
          'Saldo a favor restante: ' + mv.balance + '.'
        ]
      };
    }
    var defs = (typeof INV_TRAMITE_DEFS !== 'undefined' && INV_TRAMITE_DEFS) || {};
    var def = defs[kind];
    if (!def) return fail('Trámite desconocido', 'Este trámite no existe en la municipalidad.', '');
    var pay = null;
    if (kind === 'territorio') {
      pay = inv.payTramite(factionKey, def.fee);
      if (!pay.ok) return fail('Trámite rechazado', payErrLine(pay), 'No se hizo ningún cargo.');
      var granted = inv.grantTerritorioTramite(factionKey);
      if (!granted.ok || !(granted.added > 0)) {
        inv.refundTramite(factionKey, pay);
        return fail('No entraron los cupones',
          'Tu mochila está llena: no hay lugar para los cupones nuevos.',
          'No se hizo ningún cargo. Liberá un espacio (Q) y volvé a la ventanilla.');
      }
      cloudFlush();
      return {
        ok: true,
        title: 'Expediente territorial emitido',
        lines: [
          payOkLine(pay, def.fee),
          '+' + granted.added + ' cupones de reclamo en tu mochila (Q). Total: ' +
            granted.charges + '. Se gastan solos al reclamar un tile.'
        ]
      };
    }
    if (kind === 'pasaporte') {
      if (inv.hasPasaporte(docFaction)) {
        return fail('Pasaporte', 'Tu pasaporte ya está emitido.', 'No se hizo ningún cargo.');
      }
      pay = inv.payTramite(factionKey, def.fee);
      if (!pay.ok) return fail('Trámite rechazado', payErrLine(pay), 'No se hizo ningún cargo.');
      inv.issueDoc('pasaporte', docFaction);
      cloudFlush();
      return {
        ok: true,
        title: 'Pasaporte emitido',
        lines: [
          payOkLine(pay, def.fee),
          'Documento permanente guardado en tu billetera (B). Ya podés usar el teletransportador.'
        ]
      };
    }
    if (kind === 'credito') {
      var cr = inv.getCredito();
      if (cr) {
        return fail('Crédito',
          'Tu línea ya está activa: límite ' + cr.limit + ', deuda ' + cr.debt + ', saldo a favor ' + cr.balance + '. Depositá moneda local acá para saldar deuda y dejar saldo.',
          'No se hizo ningún cargo.');
      }
      pay = inv.payTramite(factionKey, def.fee);
      if (!pay.ok) return fail('Trámite rechazado', payErrLine(pay), 'No se hizo ningún cargo.');
      inv.issueDoc('credito', docFaction);
      cloudFlush();
      return {
        ok: true,
        title: 'Crédito emitido',
        lines: [
          payOkLine(pay, def.fee),
          'Línea activa con límite de ' + def.limit + ': cubre faltantes al pagar trámites y teletransportes. Depositá en esta ventanilla para saldar deuda y dejar saldo a favor.'
        ]
      };
    }
    if (kind === 'mapaPapel') {
      if (inv.hasMapaPapel()) {
        return fail('Mapa papel', 'El mapa papel ya está en tu billetera (B).', 'No se hizo ningún cargo.');
      }
      pay = inv.payTramite(factionKey, def.fee);
      if (!pay.ok) return fail('Trámite rechazado', payErrLine(pay), 'No se hizo ningún cargo.');
      inv.issueDoc('mapaPapel', factionKey);
      cloudFlush();
      return {
        ok: true,
        title: 'Mapa papel emitido',
        lines: [
          payOkLine(pay, def.fee),
          'Plano oficial en tu billetera (B). Requisito del teletransportador.'
        ]
      };
    }
    if (kind === 'teleporterRenew') {
      var capQid = capitalQuadrantFor(factionKey);
      if (!capQid) {
        return fail('Sin capital', 'No se encontró la capital de esta facción.', 'No se hizo ningún cargo.');
      }
      pay = inv.payTramite(factionKey, def.fee);
      if (!pay.ok) return fail('Trámite rechazado', payErrLine(pay), 'No se hizo ningún cargo.');
      var payDone = pay;
      return renewTeleporterCF(capQid).then(function (result) {
        if (result && result.ok) {
          try {
            var nowRenew = Date.now();
            teleporterMachineCache[capQid] = {
              state: { validUntil: Number(result.validUntil) || 0, error: false, fetchedAt: nowRenew },
              loadedAt: nowRenew,
              pending: null
            };
          } catch (eCacheRenew) {}
          cloudFlush();
          return {
            ok: true,
            title: 'Teletransportador habilitado',
            lines: [
              payOkLine(payDone, def.fee),
              'Habilitación renovada hasta ' + fmtStamp(result.validUntil) + '. La máquina ya puede operar.'
            ]
          };
        }
        inv.refundTramite(factionKey, payDone);
        var err = tramiteLastError();
        return fail('Renovación rechazada',
          'No se renovó la habilitación' +
            (err && err.message ? ': ' + err.message : ' (la máquina ya está al día).'),
          'Te devolvieron el pago completo.');
      });
    }
    return fail('Trámite desconocido', 'Este trámite no existe en la municipalidad.', '');
  }

  // —— Teletransportadores de misión (lugares canónicos del admin) ——
  var MISSION_LOADOUTS = {
    basico: [
      { id: 'wood', qty: 20 }, { id: 'stone', qty: 10 },
      { id: 'torch', qty: 1 }, { id: 'bandage', qty: 2 }
    ],
    armado: [
      { id: 'wood', qty: 20 }, { id: 'stone', qty: 15 }, { id: 'metal', qty: 8 },
      { id: 'hammer', qty: 1 }, { id: 'axe', qty: 1 },
      { id: 'pistol_ammo', qty: 24 }, { id: 'bandage', qty: 3 }, { id: 'torch', qty: 1 }
    ]
  };

  function missionPlaceById(placeId) {
    try {
      var wm = window.LaGrietaWorldMap;
      if (!wm || typeof wm.clonePlaces !== 'function') return null;
      var places = wm.clonePlaces() || [];
      for (var i = 0; i < places.length; i++) {
        if (places[i].id === placeId) return places[i];
      }
    } catch (e) {}
    return null;
  }

  // —— Casa de cambio de la Guarida del Gato ——
  // Cotización según influencia del cuadrante: la moneda de la facción que
  // domina el sector rinde hasta +25% contra las demás (ventaja decreciente
  // con la diferencia de tiles). Sin dominador claro, cambio a la par.
  var FX_FACTION_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
  function fxGlyph(f) {
    try { if (window.LaGrietaMarket && window.LaGrietaMarket.currencyGlyph) return window.LaGrietaMarket.currencyGlyph(f); } catch (e) {}
    return ({ peronia: '₱', chetoslovakia: 'C$', franjaDegrassa: 'G$' })[f] || f;
  }
  function fxSnapshot() {
    var counts = placeTileCounts();
    var sorted = FX_FACTION_KEYS.slice().sort(function (a, b) {
      return (counts[b] || 0) - (counts[a] || 0);
    });
    var leader = sorted[0];
    var leadTiles = counts[leader] || 0;
    var secondTiles = counts[sorted[1]] || 0;
    var bonus = leadTiles > secondTiles ? Math.min(0.25, ((leadTiles - secondTiles) / 16) * 0.5) : 0;
    var values = {};
    FX_FACTION_KEYS.forEach(function (f) { values[f] = f === leader && leadTiles > 0 ? 1 + bonus : 1; });
    return { counts: counts, leader: leadTiles > 0 ? leader : null, bonus: bonus, values: values };
  }
  function fxRate(fromKey, toKey, snap) {
    snap = snap || fxSnapshot();
    return (snap.values[fromKey] || 1) / (snap.values[toKey] || 1);
  }
  function fxConvert(fromKey, toKey, amountKey) {
    function fail(title, line1, line2) {
      toast(title + (line1 ? ': ' + line1 : ''));
      return { ok: false, title: title, lines: [line1 || '', line2 || ''] };
    }
    var inv = tramiteInv();
    if (!inv) return fail('Sin mochila activa', 'No tenés mochila activa para cambiar moneda.', 'No se hizo ningún cargo.');
    if (FX_FACTION_KEYS.indexOf(fromKey) < 0 || FX_FACTION_KEYS.indexOf(toKey) < 0 || fromKey === toKey) {
      return fail('Cambio inválido', 'Par de monedas inválido.', '');
    }
    var amt = amountKey === 'todo' ? inv.getCurrency(fromKey) : Math.floor(Number(amountKey) || 0);
    if (!(amt > 0)) return fail('Sin saldo', 'No tenés ' + fxGlyph(fromKey) + ' para cambiar en tu billetera.', 'No se hizo ningún cargo.');
    var snap = fxSnapshot();
    var rate = fxRate(fromKey, toKey, snap);
    var toAmt = Math.max(1, Math.floor(amt * rate));
    var ex = inv.exchangeCurrency(fromKey, toKey, amt, toAmt);
    if (!ex.ok) return fail('Cambio rechazado', ex.error + '.', 'No se movió dinero.');
    cloudFlush();
    return {
      ok: true,
      title: 'Cambio aplicado',
      lines: [
        'Cambiaste ' + amt + ' ' + fxGlyph(fromKey) + ' → ' + toAmt + ' ' + fxGlyph(toKey) + ' (cotización ' + rate.toFixed(2) + ').',
        snap.leader && snap.bonus > 0
          ? 'La Guarida rinde para ' + snap.leader + ': su moneda vale +' + Math.round(snap.bonus * 100) + '% acá.'
          : 'Ninguna facción domina este sector: cambio a la par.'
      ]
    };
  }

  function teleportMission(placeId) {
    function fail(title, line1, line2) {
      toast(title + (line1 ? ': ' + line1 : ''));
      return { ok: false, title: title, lines: [line1 || '', line2 || ''] };
    }
    var place = missionPlaceById(placeId);
    var cfg = place && place.teleporterMission;
    if (!cfg) return fail('Teletransportador inactivo', 'Este teletransportador no está configurado.', '');
    var inv = tramiteInv();
    var playerF = normalizeFactionKey(playerFactionKey() || state.playerFaction);
    var fare = Math.max(0, Math.floor(Number(cfg.fare) || 0));
    var pay = null;
    if (fare > 0) {
      if (!inv) return fail('Sin mochila activa', 'No tenés mochila activa para pagar la tarifa.', 'No se hizo ningún cargo.');
      pay = inv.payTramite(playerF, fare);
      if (!pay.ok) {
        return fail('Tarifa impaga', 'Tarifa de ' + fare + ': ' + pay.error + '.',
          'Vendé recursos en el mercado o emití crédito en la ventanilla 3.');
      }
    }
    var caps = null;
    try { caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS; } catch (e) {}
    var destOwner = null;
    if (caps) {
      Object.keys(caps).forEach(function (k) {
        if (caps[k].quadrant === cfg.destQuadrantId) destOwner = k;
      });
    }
    var okTravel = false;
    try {
      okTravel = !!(window.__lagrietaTravelQuadrant && window.__lagrietaTravelQuadrant({
        quadrantId: cfg.destQuadrantId,
        tile: cfg.destTile || 0,
        owner: destOwner,
        tileOwner: destOwner,
        inventoryMode: 'mission',
        loadout: MISSION_LOADOUTS[cfg.loadoutPreset] || MISSION_LOADOUTS.basico
      }));
    } catch (e) { okTravel = false; }
    if (!okTravel) {
      if (fare > 0 && inv && pay) inv.refundTramite(playerF, pay);
      return fail('Teletransporte falló', 'El teletransporte de misión falló; te devolvieron la tarifa.',
        'Probá de nuevo en unos segundos.');
    }
    cloudFlush();
    toast('Teletransporte de misión: tu equipaje quedó en custodia acá y recibiste el equipo de misión.');
    return {
      ok: true,
      title: 'Teletransporte de misión',
      lines: [
        'Viajás a ' + cfg.destQuadrantId + '. Tu equipaje quedó en custodia acá.',
        'Recibís el equipo de misión (' + cfg.loadoutPreset + ').'
      ]
    };
  }

  // —— Lugares canónicos: servicios (cabina NPC, mercado local, teletransportador) ——
  // Cada lugar no-capital con services activo monta, frente a su monumento:
  // cabina de informes con su personaje (grupo de poder), el mercado de la
  // facción del jugador y una cabina Argentek de la red de lugares. El acceso
  // a cada destino lo manda su teleporterAccess (admin): sobrecargo de tarifa
  // y requisitos de pasaporte / mapa papel / línea de crédito.
  function placeQuadrantIdOf(pl) {
    if (!pl) return null;
    try {
      var wm = window.LaGrietaWorldMap;
      if (!wm) return null;
      var q = wm.quadrantForPlace && wm.quadrantForPlace(pl);
      if (q) return q.id;
      var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      if (caps) {
        for (var k in caps) {
          if (caps[k] && caps[k].place === pl.id) return caps[k].quadrant;
        }
      }
      var row = wm.rowOf(pl.lat);
      var col = null;
      if (pl.tAbsolute) {
        col = Math.floor((pl.t != null ? pl.t : 0.5) * wm.COLS);
      } else {
        var terrain = wm.getTerrain && wm.getTerrain();
        var band = terrain && terrain.band ? terrain.band(pl.reg, row) : [0, wm.COLS];
        col = Math.floor(band[0] + (band[1] - band[0]) * (pl.t != null ? pl.t : 0.5));
      }
      var qq = wm.quadrantForCell(col, row);
      return qq ? qq.id : null;
    } catch (e) { return null; }
  }

  function placeTeleportFare(fromQid, destPlace) {
    var dq = placeQuadrantIdOf(destPlace);
    var base = (typeof invTeleportFare === 'function' && dq) ? invTeleportFare(fromQid, dq) : 60;
    var extra = destPlace && destPlace.teleporterAccess ? (Number(destPlace.teleporterAccess.fare) || 0) : 0;
    return base + extra;
  }

  // Viaje entre lugares canónicos (red de teletransportadores): Promise resultado.
  function teleportToPlace(destPlaceId) {
    return new Promise(function (resolve) {
      function fail(title, line1, line2) {
        toast(title + (line1 ? ': ' + line1 : ''));
        resolve({ ok: false, title: title, lines: [line1 || '', line2 || ''] });
      }
      var inv = tramiteInv();
      if (!inv) { fail('Sin mochila activa', 'No tenés mochila activa para viajar.', 'No se hizo ningún cargo.'); return; }
      var dest = missionPlaceById(destPlaceId);
      var dq = dest && placeQuadrantIdOf(dest);
      if (!dest || !dq) { fail('Destino inválido', 'Destino de teletransporte inválido.', 'Elegí otro destino en la cabina.'); return; }
      if (dq === state.quadrantId) { fail('Ya estás acá', 'Ya estás en ' + dest.name + '.', 'Elegí otro destino en la cabina.'); return; }
      var pf = normalizeFactionKey(playerFactionKey() || state.playerFaction);
      var acc = dest.teleporterAccess || {};
      if (acc.requiresPassport !== false && !inv.hasPasaporte(pf)) {
        fail('Falta pasaporte', 'Necesitás pasaporte: emitilo en la ventanilla 2 de tu municipalidad.', 'No se hizo ningún cargo.'); return;
      }
      if (acc.requiresMap !== false && !inv.hasMapaPapel()) {
        fail('Falta mapa papel', 'Necesitás el mapa papel: emitilo en la ventanilla 2 de tu municipalidad.', 'No se hizo ningún cargo.'); return;
      }
      if (acc.requiresCredit === true && !inv.getCredito()) {
        fail('Falta línea de crédito', dest.name + ' exige crédito activo: emitilo en la ventanilla 3 de tu municipalidad.', 'No se hizo ningún cargo.'); return;
      }
      var fare = placeTeleportFare(state.quadrantId, dest);
      var pay = inv.payTramite(pf, fare);
      if (!pay.ok) {
        fail('Tarifa impaga', 'Tarifa de ' + fare + ': ' + pay.error + '.', 'Vendé recursos en el mercado local o emití crédito en la ventanilla 3.'); return;
      }
      var caps = null;
      try { caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS; } catch (e) {}
      var destOwner = null;
      if (caps) {
        Object.keys(caps).forEach(function (k) { if (caps[k].quadrant === dq) destOwner = k; });
      }
      var okTravel = false;
      try {
        okTravel = !!(window.__lagrietaTravelQuadrant && window.__lagrietaTravelQuadrant({
          quadrantId: dq,
          tile: 0,
          owner: destOwner,
          tileOwner: destOwner,
          place: dest.id,
          inventoryMode: 'keep'
        }));
      } catch (e) { okTravel = false; }
      if (!okTravel) {
        inv.refundTramite(pf, pay);
        fail('Teletransporte falló', 'El teletransporte falló; te devolvieron la tarifa.', 'Probá de nuevo en unos segundos.');
        return;
      }
      try { if (inv.recordTeleport) inv.recordTeleport(); } catch (e) {}
      cloudFlush();
      toast('Teletransportando a ' + dest.name + '… tu mochila viaja con vos.');
      resolve({
        ok: true,
        title: 'Teletransporte iniciado',
        lines: [
          'Destino: ' + dest.name + '. ' + (pay.fromCredit > 0 ? 'Pagaste ' + fare + ' con saldo y crédito.' : 'Pagaste ' + fare + ' de moneda local.'),
          'Tu mochila viaja con vos.'
        ]
      });
    });
  }

  function placeTileCounts() {
    var counts = {};
    try {
      var tiles = state.control && state.control.tiles;
      if (tiles) {
        for (var i = 0; i < tiles.length; i++) {
          var f = tiles[i] && tiles[i].f;
          if (f) counts[f] = (counts[f] || 0) + 1;
        }
      }
    } catch (e) {}
    return counts;
  }

  // Conteo de tiles por facción en Lujania y Pandora: alimenta el aura del
  // santuario de capital y la cotización de los mercados regionales.
  // Boveda municipal por faccion (influence/current): lectura publica
  // y best-effort. Va separado del guard de territorio: si ese guard
  // corta, la cartelera quedaba en 0 toda la sesion.
  function readVaultTotalsNow() {
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return;
      firebase.firestore().collection('influence').doc('current').get()
        .then(function (snap) {
          if (!snap || !snap.exists) return;
          var d = snap.data() || {};
          var vt = window.__lagrietaVaultTotals || (window.__lagrietaVaultTotals = {});
          ['peronia', 'chetoslovakia', 'franjaDegrassa'].forEach(function (k) {
            var v = Math.max(0, Math.floor(Number(d['vault_' + k]) || 0));
            if (v > 0 || vt[k] == null || vt[k] === 0) vt[k] = v;
          });
        }).catch(function () {});
    } catch (eVaultReadNow) {}
  }

  // Precios de mercado editables desde el admin (economyConfig/markets):
  // se aplican al entrar al cuadrante; sin doc o sin sesion, defaults.
  // Tramites en municipios ajenos: pasaporte vigente + predominio de tu
  // faccion en el Monte Libertador (Los Gremios). Cache 60s por sesion.
  var foreignTramitesCache = { at: 0, data: null, loading: null };
  function monteQuadrantId() {
    try {
      var wmF = window.LaGrietaWorldMap;
      if (!wmF || !wmF.clonePlaces) return null;
      var listF = wmF.clonePlaces();
      for (var iF = 0; iF < listF.length; iF++) {
        if (listF[iF].id === 'monte') return placeQuadrantIdOf(listF[iF]);
      }
    } catch (eMonteQ) {}
    return null;
  }
  function refreshForeignTramites() {
    var nowF = Date.now();
    if (foreignTramitesCache.data &&
        nowF - foreignTramitesCache.at < 60000) {
      return Promise.resolve(foreignTramitesCache.data);
    }
    if (foreignTramitesCache.loading) return foreignTramitesCache.loading;
    var pf = null;
    var hasPassport = false;
    try {
      pf = playerFactionKey();
      var invF = tramiteInv();
      if (invF && invF.docs && invF.docs.pasaporte) {
        hasPassport = true;
        if (!pf) pf = invF.docs.pasaporte.faction || null;
      }
    } catch (eForeignBase) {}
    var baseF = {
      ok: false, playerFaction: pf || null,
      monteQid: monteQuadrantId(), monteTiles: 0,
      monteOwner: null, hasPassport: hasPassport
    };
    if (!baseF.monteQid || !pf ||
        typeof territory === 'undefined' || !territory.load) {
      foreignTramitesCache = { at: nowF, data: baseF, loading: null };
      return Promise.resolve(baseF);
    }
    foreignTramitesCache.loading =
      Promise.resolve(territory.load(baseF.monteQid)).then(function (ctrl) {
        var countsF = {};
        var tilesF = ctrl && ctrl.tiles ? ctrl.tiles : [];
        tilesF.forEach(function (t) {
          if (t && t.f) countsF[t.f] = (countsF[t.f] || 0) + 1;
        });
        var ownerF = null;
        var bestF = 8;
        Object.keys(countsF).forEach(function (k) {
          if (countsF[k] > bestF) { bestF = countsF[k]; ownerF = k; }
        });
        baseF.monteTiles = countsF[pf] || 0;
        baseF.monteOwner = ownerF;
        baseF.ok = !!(baseF.hasPassport && ownerF === pf);
        foreignTramitesCache = {
          at: Date.now(), data: baseF, loading: null
        };
        return baseF;
      }).catch(function () {
        foreignTramitesCache = {
          at: Date.now(), data: baseF, loading: null
        };
        return baseF;
      });
    return foreignTramitesCache.loading;
  }
  function foreignTramitesSync() {
    return foreignTramitesCache.data;
  }

  function loadEconomyPriceOverrides() {
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return;
      if (typeof LaGrietaMarket === 'undefined' ||
          !LaGrietaMarket.applyPriceOverrides) return;
      firebase.firestore().collection('economyConfig').doc('markets').get()
        .then(function (snap) {
          if (!snap || !snap.exists) return;
          try {
            LaGrietaMarket.applyPriceOverrides(snap.data());
          } catch (eApplyCfg) {}
        }).catch(function () {});
    } catch (eCfgLoad) {}
  }

  function refreshPlaceInfluenceCounts() {
    readVaultTotalsNow();
    try {
      if (!window.__lagrietaPlaceTiles) window.__lagrietaPlaceTiles = {};
      var wm = window.LaGrietaWorldMap;
      if (!wm || !territory || !territory.load) return;
      ['lujania', 'pandora', 'figuritas'].forEach(function (pid) {
        var pl = null;
        (wm.clonePlaces() || []).forEach(function (p) { if (p.id === pid) pl = p; });
        var qid = pl && placeQuadrantIdOf(pl);
        if (!qid) return;
        function applyCounts(ctrl) {
          var counts = {};
          var tiles = ctrl && ctrl.tiles;
          if (tiles) {
            for (var i = 0; i < tiles.length; i++) {
              var f = tiles[i] && tiles[i].f;
              if (f) counts[f] = (counts[f] || 0) + 1;
            }
          }
          window.__lagrietaPlaceTiles[pid] = counts;
        }
        if (qid === state.quadrantId && state.control) {
          applyCounts(state.control);
          return;
        }
        Promise.resolve(territory.load(qid)).then(applyCounts).catch(function () {});
      });
    } catch (e) {}
  }

  function placeCanonicalServices(pl, mx, mz) {
    var D = (typeof LaGrietaDialog !== 'undefined') ? LaGrietaDialog : null;
    var wm = window.LaGrietaWorldMap;
    if (!D || !pl || pl.capital || !D.register || !D.attachPropMesh) return;
    var svc = pl.services || {};
    var pf = normalizeFactionKey(playerFactionKey() || state.playerFaction) || 'peronia';
    var npc = pl.npc || null;
    var rotY = Math.atan2(-mx, -mz);
    var fx = Math.sin(rotY), fz = Math.cos(rotY);
    var rx = Math.cos(rotY), rz = -Math.sin(rotY);
    function pt(dist, lat) {
      return { x: mx + fx * dist + rx * lat, z: mz + fz * dist + rz * lat };
    }
    var groupLabel = pl.powerGroup ? pl.powerGroup.label : null;

    // —— Cabina de informes con el personaje del lugar ——
    if (svc.npc && npc && npc.name && typeof placeInfoBooth === 'function') {
      var npcId = 'place.npc.' + pl.id;
      var isGato = pl.id === 'gato';
      function fxFromStep(fromKey) {
        return function () {
          var inv2 = null;
          try { inv2 = tramiteInv(); } catch (e) {}
          var snap = fxSnapshot();
          var bal = inv2 ? inv2.getCurrency(fromKey) : 0;
          var opts = [];
          FX_FACTION_KEYS.forEach(function (toKey) {
            if (toKey === fromKey) return;
            var rate = fxRate(fromKey, toKey, snap);
            opts.push({
              label: '100 ' + fxGlyph(fromKey) + ' → ' + Math.max(1, Math.floor(100 * rate)) + ' ' + fxGlyph(toKey),
              next: null, action: 'fx:' + fromKey + ':' + toKey + ':100', stayOpen: true
            });
            opts.push({
              label: 'Todo (' + bal + ' ' + fxGlyph(fromKey) + ') → ' + toKey,
              next: null, action: 'fx:' + fromKey + ':' + toKey + ':todo', stayOpen: true
            });
          });
          opts.push({ label: 'Volver', next: 'cambio' });
          return { mood: 'neutral', message: ['Cambio desde ' + fromKey + '. Cotización según la influencia de este sector.'], options: opts };
        };
      }
      D.register(npcId, {
        mask: 'hablar',
        title: npc.name,
        face: [pl.name, groupLabel || '', 'E · hablar'],
        start: 'hola',
        pendingStep: 'procesando',
        resultStep: 'resultado',
        steps: {
          hola: function () {
            var counts = placeTileCounts();
            var mine = counts[pf] || 0;
            var lines = [];
            if (npc.greeting) lines.push(npc.greeting);
            lines.push('Acá manda ' + (groupLabel || 'nadie en particular') + '. Tiles de tu facción en este sector: ' + mine + '/16.');
            var opts = [
              { label: '¿Qué es este lugar?', next: 'lugar' },
              { label: '¿Cómo gano influencia acá?', next: 'influencia' }
            ];
            if (pl.id === 'gato') opts.push({ label: 'Cotización y cambio de moneda', next: 'cambio' });
            if (svc.market) opts.push({ label: 'Comprar o vender', next: null, action: 'openMarket:' + pf });
            opts.push({ label: 'Chau.', next: null });
            return { mood: 'amable', message: lines, options: opts };
          },
          lugar: function () {
            var lines = [];
            if (pl.desc) lines.push(pl.desc);
            if (npc.topic) lines.push(npc.topic);
            if (npc.role) lines.push('Soy ' + npc.name + ' · ' + npc.role + '.');
            return { mood: 'neutral', message: lines, options: [{ label: 'Volver', next: 'hola' }, { label: 'Chau.', next: null }] };
          },
          influencia: function () {
            var counts = placeTileCounts();
            var parts = Object.keys(counts).map(function (f) { return f + ' ' + counts[f]; });
            return {
              mood: 'neutral',
              message: [
                'Reclamá tiles de este sector para tu facción con el expediente territorial (ventanilla 1 de tu municipalidad).',
                'Cada tile reclamado suma influencia sobre ' + (groupLabel || 'este lugar') + ' y para tu facción en todo Argenlandia.',
                parts.length ? ('Conteo de este sector: ' + parts.join(' · ') + '.') : 'Este sector todavía no tiene dueños.'
              ],
              options: [{ label: 'Volver', next: 'hola' }, { label: 'Chau.', next: null }]
            };
          },
          cambio: function () {
            var snap = fxSnapshot();
            var inv2 = null;
            try { inv2 = tramiteInv(); } catch (e) {}
            var lines = [snap.leader && snap.bonus > 0
              ? 'Hoy domina ' + snap.leader + ' en este sector (' + (snap.counts[snap.leader] || 0) + ' tiles): su moneda rinde +' + Math.round(snap.bonus * 100) + '% contra las demás.'
              : 'Ninguna facción domina este sector: todo se cambia a la par.'];
            FX_FACTION_KEYS.forEach(function (f) {
              lines.push(f + ': tenés ' + (inv2 ? inv2.getCurrency(f) : 0) + ' ' + fxGlyph(f) + ' · valor ' + snap.values[f].toFixed(2) + '.');
            });
            var opts = FX_FACTION_KEYS.map(function (f) {
              return { label: 'Cambiar desde ' + f, next: 'fx_' + f };
            });
            opts.push({ label: 'Volver', next: 'hola' });
            return { mood: 'amable', message: lines, options: opts };
          },
          fx_peronia: fxFromStep('peronia'),
          fx_chetoslovakia: fxFromStep('chetoslovakia'),
          fx_franjaDegrassa: fxFromStep('franjaDegrassa'),
          procesando: {
            mood: 'neutral',
            message: ['Contando billetes…'],
            options: [{ header: true, label: 'Esperá un momento…' }]
          },
          resultado: {
            mood: 'hartado',
            message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
            options: [
              { label: 'Volver al cambio', next: isGato ? 'cambio' : 'hola' },
              { label: 'Chau.', next: null }
            ]
          }
        }
      });
      var bp = pt(12, -8.5);
      var booth = placeInfoBooth({ faction: pf, x: bp.x, z: bp.z, rotY: rotY });
      if (booth) {
        var meshB = booth.userData && booth.userData._hotspotMeshB;
        var refB = null;
        if (meshB) {
          meshB.userData.infoBoothHotspot = 'B';
          meshB.userData.solid = false;
          refB = D.attachPropMesh(meshB, {
            dialogId: npcId,
            prompt: '[E] Hablar con ' + npc.name.split(',')[0],
            factionKey: pf
          });
          if (refB) meshB.userData.solid = false;
        }
        if (!refB) {
          D.attachPropMesh(booth, { dialogId: npcId, prompt: '[E] Hablar con ' + npc.name.split(',')[0], factionKey: pf });
        }
      }
    }

    // —— Mercado local (puesto de la facción del jugador) ——
    if (svc.market && typeof placeMarketBuilding === 'function') {
      try { if (D.registerHubScriptsFor) D.registerHubScriptsFor(pf); } catch (e) {}
      var mp = pt(12, 8.5);
      var mkt = placeMarketBuilding({ faction: pf, x: mp.x, z: mp.z, rotY: rotY, scale: 0.88 });
      if (mkt) {
        D.attachPropMesh(mkt, { dialogId: 'hub.puesto.' + pf, prompt: '[E] Mercado local', factionKey: pf });
      }
    }

    // —— Teletransportador de la red de lugares ——
    if (svc.teleporter) {
      var glyph = '';
      try { if (window.LaGrietaMarket && window.LaGrietaMarket.currencyGlyph) glyph = window.LaGrietaMarket.currencyGlyph(pf); } catch (e) {}
      var destOpts = [];
      var restrictedLines = [];
      try {
        (wm.clonePlaces() || []).forEach(function (d) {
          if (!d || d.id === pl.id) return;
          if (!(d.capital || (d.services && d.services.teleporter))) return;
          var dq = placeQuadrantIdOf(d);
          if (!dq) return;
          var fare = placeTeleportFare(state.quadrantId, d);
          destOpts.push({
            label: 'A ' + d.name + (fare ? ' · ' + fare + ' ' + glyph : ''),
            next: null,
            action: 'placeTeleport:' + d.id,
            stayOpen: true
          });
          var acc = d.teleporterAccess || {};
          if (acc.requiresCredit || acc.fare > 0) {
            var reqs = [];
            if (acc.requiresPassport !== false) reqs.push('pasaporte');
            if (acc.requiresMap !== false) reqs.push('mapa papel');
            if (acc.requiresCredit) reqs.push('línea de crédito activa');
            restrictedLines.push(d.name + ': tarifa ' + fare + ' ' + glyph + (reqs.length ? ' · requiere ' + reqs.join(', ') : '') + '.');
          }
        });
      } catch (e) {}
      destOpts.push({ label: '¿Qué necesito?', next: 'requisitos' });
      destOpts.push({ label: 'Cancelar', next: null });
      var teleId = 'place.teleporter.' + pl.id;
      D.register(teleId, {
        mask: 'terminal',
        title: 'Teletransportador · ' + pl.name,
        face: ['TELEPORTE', pl.name, 'E · viajar'],
        start: 'boot',
        pendingStep: 'procesando',
        resultStep: 'resultado',
        steps: {
          boot: {
            message: ['Cabina de la red de lugares, en ' + pl.name + '.'],
            options: destOpts
          },
          requisitos: {
            message: ['En general: pasaporte y mapa papel de tu facción (ventanilla 2). La tarifa sigue la distancia, en tu moneda local o con crédito.']
              .concat(restrictedLines.length ? restrictedLines : ['Ningún destino pide requisitos extra hoy.']),
            options: [{ label: 'Volver', next: 'boot' }, { label: 'Cancelar', next: null }]
          },
          procesando: {
            message: ['Calibrando destino…'],
            options: [{ header: true, label: 'Esperá un momento…' }]
          },
          resultado: {
            message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
            options: [{ label: 'Volver a la cabina', next: 'boot' }, { label: 'Salir', next: null }]
          }
        }
      });
      var tp = pt(15.5, 0);
      var machine = null;
      if (typeof placeTeleporterMachine === 'function') {
        machine = placeTeleporterMachine({ faction: pf, x: tp.x, z: tp.z, rotY: rotY, dialogId: teleId });
      }
      if (machine) {
        D.attachPropMesh(machine, { dialogId: teleId, prompt: '[E] Teletransportador', factionKey: pf });
      } else if (D.placeProp) {
        D.placeProp({
          dialogId: teleId, x: tp.x, z: tp.z, rotY: rotY,
          face: ['TELEPORTE', pl.name, 'E · viajar'],
          prompt: '[E] Teletransportador', mask: 'terminal'
        });
      }
    }
    // Última pasada: ningún auto-nodo bajo el monumento ni los servicios.
    try {
      if (typeof LaGrietaPlaceMonuments !== 'undefined' &&
          LaGrietaPlaceMonuments.sweepAutoResources) {
        LaGrietaPlaceMonuments.sweepAutoResources();
      }
    } catch (eSweepSvc) {}
  }

  // Coloca la prop del teletransportador de misión en los cuadrantes cuyo
  // lugar canónico lo declara (configurable desde el admin del sitio).
  function placeMissionTeleporters() {
    var wm = window.LaGrietaWorldMap;
    if (!wm || typeof wm.clonePlaces !== 'function') return;
    if (typeof LaGrietaDialog === 'undefined' || !LaGrietaDialog.register ||
        !LaGrietaDialog.placeProp) return;
    var places = wm.clonePlaces() || [];
    places.forEach(function (pl) {
      if (!pl || !pl.teleporterMission) return;
      var qOf = null;
      try {
        qOf = (typeof wm.quadrantForPlace === 'function') ? wm.quadrantForPlace(pl) : null;
      } catch (e) {}
      if (qOf !== state.quadrantId) return;
      var cfg = pl.teleporterMission;
      var scriptId = 'hub.teleporterMission.' + pl.id;
      LaGrietaDialog.register(scriptId, {
        mask: 'terminal',
        title: 'Teletransportador de misión · ' + pl.name,
        face: ['TELEPORTE', pl.name, 'E · misión'],
        start: 'boot',
        pendingStep: 'procesando',
        resultStep: 'resultado',
        steps: {
          boot: {
            message: [
              'Teletransportador hacia ' + cfg.destQuadrantId + '.',
              'Tu equipaje queda en custodia acá; recibís el equipo de la misión (' +
                cfg.loadoutPreset + ').',
              cfg.fare > 0 ?
                'Tarifa: ' + cfg.fare + ' de tu moneda.' : 'Sin tarifa.'
            ],
            options: [
              { label: 'Iniciar misión', next: null, action: 'teleportMission:' + pl.id, stayOpen: true },
              { label: 'Cancelar', next: null }
            ]
          },
          procesando: {
            message: ['Calibrando el teletransportador de misión…'],
            options: [{ header: true, label: 'Esperá un momento…' }]
          },
          resultado: {
            message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
            options: [
              { label: 'Volver a la cabina', next: 'boot' },
              { label: 'Salir', next: null }
            ]
          }
        }
      });
      LaGrietaDialog.placeProp({
        dialogId: scriptId,
        x: 4.5,
        z: -2,
        rotY: 0,
        face: ['TELEPORTE', pl.name, 'E · misión'],
        prompt: '[E] Teletransportador de misión',
        mask: 'terminal'
      });
    });
  }

  // Viaje entre capitales: Promise<{ ok, title, lines[2] }> para el resultado
  // persistente del diálogo de la máquina (además de toast + telemetría).
  function teleportToCapital(targetFaction) {
    return new Promise(function (resolve) {
      function fail(title, line1, line2) {
        toast(title + (line1 ? ': ' + line1 : ''));
        resolve({ ok: false, title: title, lines: [line1 || '', line2 || ''] });
      }
      var inv = tramiteInv();
      if (!inv) {
        fail('Sin mochila activa', 'No tenés mochila activa para viajar.', 'No se hizo ningún cargo.');
        return;
      }
      var caps = null;
      try { caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS; } catch (e) {}
      var dest = caps && caps[targetFaction];
      if (!dest) {
        fail('Destino inválido', 'Destino de teletransporte inválido.', 'Elegí otra cabina de destino.');
        return;
      }
      var curQid = state.quadrantId;
      var curFaction = capitalOwnerOf(curQid);
      if (!curFaction) {
        fail('Fuera de capital', 'El teletransportador solo opera desde una capital.',
          'Viajá a una capital para usar la máquina.');
        return;
      }
      var destF = normalizeFactionKey(targetFaction);
      if (destF === curFaction) {
        fail('Ya estás acá', 'Ya estás en esta capital.',
          'Elegí otro destino en la cabina.');
        return;
      }
      var playerF = normalizeFactionKey(playerFactionKey() || state.playerFaction);
      if (!inv.hasPasaporte(playerF)) {
        fail('Falta pasaporte',
          'Necesitás pasaporte: emitilo en la ventanilla 2 de tu municipalidad.',
          'No se hizo ningún cargo.');
        return;
      }
      if (!inv.hasMapaPapel()) {
        fail('Falta mapa papel',
          'Necesitás el mapa papel: emitilo en la ventanilla 2 de tu municipalidad.',
          'No se hizo ningún cargo.');
        return;
      }
      teleporterMachineState(curQid, function (machine) {
        var now = Date.now();
        if (!machine || !machine.validUntil || machine.validUntil <= now) {
          if (machine && machine.error) {
            fail('Habilitación desconocida',
              'No pude leer la habilitación de la máquina (registro sin conexión).',
              'Reintentá o renová la habilitación en la ventanilla 3.');
          } else {
            fail('Máquina sin habilitación',
              'Teletransportador sin habilitación vigente.',
              'Renovación en la ventanilla 3 de esta capital.');
          }
          return;
        }
        var fare = (typeof invTeleportFare === 'function') ?
          invTeleportFare(curQid, dest.quadrant) : 0;
        var pay = inv.payTramite(curFaction, fare);
        if (!pay.ok) {
          fail('Tarifa impaga',
            'Tarifa de ' + fare + ': ' + pay.error + '.',
            'Vendé recursos en el puesto de mercado de tu capital o emití crédito en la ventanilla 3.');
          return;
        }
        var okTravel = false;
        try {
          okTravel = !!(window.__lagrietaTravelQuadrant && window.__lagrietaTravelQuadrant({
            quadrantId: dest.quadrant,
            tile: dest.tile,
            owner: targetFaction,
            tileOwner: targetFaction,
            place: dest.place,
            region: dest.region,
            inventoryMode: 'keep'
          }));
        } catch (e) { okTravel = false; }
        if (!okTravel) {
          inv.refundTramite(curFaction, pay);
          fail('Teletransporte falló',
            'El teletransporte falló; te devolvieron la tarifa.',
            'Probá de nuevo en unos segundos.');
          return;
        }
        try { if (inv.recordTeleport) inv.recordTeleport(); } catch (e) {}
        cloudFlush();
        var destName = dest.name || dest.quadrant;
        toast('Teletransportando a ' + destName + '… tu mochila viaja con vos.');
        var payLine = pay.fromCredit > 0
          ? 'Pagaste ' + fare + ' con saldo y crédito (deuda +' + pay.fromCredit + ').'
          : 'Pagaste ' + fare + ' de moneda local.';
        resolve({
          ok: true,
          title: 'Teletransporte iniciado',
          lines: [
            'Destino: ' + destName + '. ' + payLine,
            'Tu mochila viaja con vos.'
          ]
        });
      }, true);
    });
  }

  try {
    window.LaGrietaTramites = {
      runAction: function (action) {
        var parts = String(action || '').split(':');
        if (parts[0] === 'tramite' && parts[1] && parts[2]) {
          return runTramite(parts[1], parts[2]);
        }
        if (parts[0] === 'teleportMission' && parts[1]) {
          return teleportMission(parts[1]);
        }
        if (parts[0] === 'teleport' && parts[1]) {
          return teleportToCapital(parts[1]);
        }
        if (parts[0] === 'placeTeleport' && parts[1]) {
          return teleportToPlace(parts[1]);
        }
        if (parts[0] === 'fx' && parts[1] && parts[2]) {
          return fxConvert(parts[1], parts[2], parts[3]);
        }
      },
      runTramite: runTramite,
      teleportToCapital: teleportToCapital,
      machineState: teleporterMachineStateSync,
      refreshMachineState: refreshTeleporterMachineState,
      readVaultTotals: readVaultTotalsNow,
      foreignTramites: foreignTramitesSync,
      refreshForeignTramites: refreshForeignTramites,
      bulletin: function () {
        var fx = null;
        try { fx = fxSnapshot(); } catch (eFxB) {}
        var machine = null;
        try { machine = teleporterMachineStateSync(state.quadrantId); } catch (eMB) {}
        return {
          counts: placeTileCounts(),
          fx: fx,
          placeTiles: window.__lagrietaPlaceTiles || {},
          vault: window.__lagrietaVaultTotals || {},
          machine: machine
        };
      }
    };
  } catch (eTramites) {}

  function territorioTramiteStatusForClaim() {
    var inv = tramiteInv();
    // Sin mochila cargada (dev/headless) no bloqueamos el veredicto local.
    if (!inv || typeof inv.territorioTramiteStatus !== 'function') return { ok: true };
    return inv.territorioTramiteStatus(
      normalizeFactionKey(playerFactionKey() || state.playerFaction));
  }

  function capitalNameForFaction(factionKey) {
    try {
      var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      var cap = caps && caps[factionKey];
      return cap ? (cap.name || cap.quadrant) : null;
    } catch (e) { return null; }
  }

  function tramiteClaimToast(st) {
    var capName = capitalNameForFaction(
      normalizeFactionKey(playerFactionKey() || state.playerFaction));
    return 'Sin cupón de reclamo no hay reclamo. Tramitalo en la ' +
      'ventanilla 1 de tu capital' +
      (capName ? ' (' + capName + ')' : '') +
      ' y revisá tu mochila (Q): ahí quedan los cupones en papel.';
  }

  function cuponesRestantesTxt() {
    var invC = tramiteInv();
    var nC = (invC && typeof invC.countCupones === 'function') ?
      invC.countCupones() : 0;
    return nC > 0 ?
      ' Te quedan ' + nC + ' cupón(es) de reclamo en la mochila.' :
      ' Sin cupones: nuevo expediente en la ventanilla 1 de tu capital.';
  }

  function consumeCupoTerritorial() {
    var inv = tramiteInv();
    if (!inv || typeof inv.consumeTerritorioTramite !== 'function') return true;
    return inv.consumeTerritorioTramite(
      normalizeFactionKey(playerFactionKey() || state.playerFaction));
  }

  function claimStillOnTile(index) {
    try {
      if (typeof player === 'undefined' || !player || !player.container) return true;
      var def = (typeof LEVEL !== 'undefined' && LEVEL.defs && LEVEL.defs['mundo-1']) || null;
      var c = tileSpot(def, index);
      var p = player.container.position;
      var size = (def && def.size) || 160;
      var radius = (size / 4) * 0.75;
      var dx = p.x - c.x;
      var dz = p.z - c.z;
      return (dx * dx + dz * dz) <= radius * radius;
    } catch (e) { return true; }
  }

  function claimTile(tileIndex) {
    var idx = Number(tileIndex);
    if (!isFinite(idx) || idx < 0 || idx > 15 || Math.floor(idx) !== idx) return;
    if (!tileAllowed(state.quadrantId, idx)) {
      toast('Ese tile está fuera de Argenlandia.');
      return;
    }
    // Combat Lab pocket: no reclamo / tiles mientras la jaula está activa.
    try {
      if ((typeof isCombatLabActive === 'function' && isCombatLabActive()) ||
          (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'combat_lab')) {
        toast('Estás en la jaula · el territorio queda afuera.');
        return;
      }
    } catch (eLabClaim) {}
    if (capitalOwnerOf(state.quadrantId)) {
      toast('Las capitales son permanentes y no se pueden reclamar.');
      return;
    }
    if (state.claimInFlight) {
      toast('Ya hay un reclamo en curso…');
      return;
    }
    var faction = playerFactionKey() || state.playerFaction;
    faction = normalizeFactionKey(faction);
    if (!faction) {
      toast('Elegí un bando para reclamar tiles.');
      return;
    }
    var currentOwner = tileOwnerFromControl(state.control, idx);
    if (currentOwner === faction) {
      toast('Ese tile ya es de tu facción.');
      return;
    }
    // Expediente territorial vigente o no hay reclamo (2026-12-25): el cupón
    // se consume recién cuando el servidor (o el fallback local) confirma.
    var cupoCheck = territorioTramiteStatusForClaim();
    if (!cupoCheck.ok) {
      toast(tramiteClaimToast(cupoCheck));
      return;
    }

    var qid = state.quadrantId;
    var gen = travelGen;
    state.claimInFlight = true;
    toast('Reclamando tile ' + idx + '… no te alejes.');

    function finishLocal() {
      if (gen !== travelGen || state.quadrantId !== qid) return;
      if (canLocalClaim()) {
        if (consumeCupoTerritorial()) {
          applyLocalClaim(qid, idx, faction);
        } else {
          toast('Tu expediente territorial ya no tiene cupones vigentes.');
        }
      } else {
        toast('No se pudo reclamar el tile. Iniciá sesión o revisá la conexión.');
      }
    }

    function beginClaimRequest() {
      if (!territory || typeof territory.startSession !== 'function' ||
          typeof territory.report !== 'function') {
        finishLocal();
        state.claimInFlight = false;
        return;
      }

      territory.startSession({
        quadrantId: qid,
        tile: idx,
        gameId: 'fps',
        mode: 'attack',
        owner: state.owner
      }).then(function (session) {
        if (gen !== travelGen || state.quadrantId !== qid) {
          state.claimInFlight = false;
          return null;
        }
        if (!session) {
          finishLocal();
          state.claimInFlight = false;
          return null;
        }
        return territory.report({
          quadrantId: qid,
          tile: idx,
          type: 'capture_anchor',
          via: 'channel'
        }).then(function (result) {
          if (gen !== travelGen || state.quadrantId !== qid) {
            state.claimInFlight = false;
            return;
          }
          if (!result) {
            state.claimInFlight = false;
            var srvErr = tramiteLastError();
            toast((srvErr && srvErr.message) ||
              ('El servidor rechazó el reclamo del tile ' + idx + '.'));
            return;
          }
          consumeCupoTerritorial();
          cloudFlush();
          applyServerClaim(idx, result);
          state.claimInFlight = false;
        });
      }).catch(function () {
        state.claimInFlight = false;
        if (gen === travelGen && state.quadrantId === qid) {
          finishLocal();
        }
      });
    }

    // Canal de reclamo: 3 s sobre el tile. Si viajás o te alejás, se cancela
    // sin consumir cupón.
    setTimeout(function () {
      if (gen !== travelGen || state.quadrantId !== qid) {
        state.claimInFlight = false;
        return;
      }
      if (!claimStillOnTile(idx)) {
        state.claimInFlight = false;
        toast('Reclamo cancelado: te alejaste del tile.');
        return;
      }
      beginClaimRequest();
    }, CLAIM_CHANNEL_MS);
  }

  function ensureControlTiles(control) {
    if (!control) return control;
    var qid = control.quadrantId || state.quadrantId;
    if (!control.quadrantId) control.quadrantId = qid;
    var cap = capitalOwnerOf(qid);
    var raw = control.tiles;
    var hasGrid = raw && raw.length === 16;
    if (cap) {
      var capTiles = [];
      var capPoints = 0;
      for (var ci = 0; ci < 16; ci++) {
        var prev = hasGrid && raw[ci] ? raw[ci] : null;
        var prevF = prev ? normalizeFactionKey(prev.f || prev.faction) : null;
        var p = prevF === cap
          ? Math.max(0, Math.round(Number(prev.p != null ? prev.p : prev.points) || 0))
          : 0;
        capTiles.push({ f: cap, p: p });
        capPoints += p;
      }
      control.tiles = capTiles;
      control.faction = cap;
      control.dominant = cap;
      control.points = capPoints;
      control.contested = false;
      control.tileCounts = {};
      control.tileCounts[cap] = 16;
      return control;
    }
    if (hasGrid) {
      var sanitized = normalizeTilesForControl(raw, qid);
      control.tiles = sanitized;
      var counts = {};
      var pointsBy = {};
      var dominant = null;
      for (var i = 0; i < 16; i++) {
        var entry = sanitized[i];
        if (!entry || !entry.f) continue;
        counts[entry.f] = (counts[entry.f] || 0) + 1;
        pointsBy[entry.f] = (pointsBy[entry.f] || 0) + (Number(entry.p) || 0);
        if (!dominant || counts[entry.f] > counts[dominant] ||
            (counts[entry.f] === counts[dominant] &&
             pointsBy[entry.f] > (pointsBy[dominant] || 0))) {
          dominant = entry.f;
        }
      }
      var faction = dominant && counts[dominant] > 8 ? dominant : null;
      control.faction = faction;
      control.dominant = dominant || null;
      control.points = dominant ? (pointsBy[dominant] || 0) : 0;
      control.contested = !!dominant &&
        (Object.keys(counts).length > 1 || !faction);
      control.tileCounts = dominant ? counts : null;
      return control;
    }
    // Sin grilla 4x4 no se inventan 16 tiles por macro: todo neutral.
    control.tiles = emptyTileList();
    control.faction = null;
    control.dominant = null;
    control.points = 0;
    control.contested = false;
    control.tileCounts = null;
    return control;
  }

  // Aplica un control (cache mapa / Firestore / fallback) al state de dueños.
  function applyControlToState(control, fromFirestore) {
    if (!control) return;
    if (!control.quadrantId) control.quadrantId = state.quadrantId;
    ensureControlTiles(control);
    state.control = control;
    state.owner = normalizeFactionKey(control.faction) || null;
    var tileF = tileOwnerFromControl(control, state.tile);
    state.tileOwner = tileF || null;
    var entry = tileEntryFromControl(control, state.tile);
    state.tilePoints = entry && entry.p ? Number(entry.p) || 0 : 0;
    publishControlToMap(control);
    syncTileLayer();
  }

  // La vida del ancla = base del sector + puntos de defensa acumulados en el
  // tile. Defender un tile lo vuelve más caro de conquistar.
  var TILE_DEFENSE_CAP = 960;
  function tileDefensePoints() {
    var points = Number(state.tilePoints) || 0;
    return Math.max(0, Math.min(TILE_DEFENSE_CAP, Math.round(points)));
  }

  function anchorMaxHp() {
    var base = state.control && state.control.defense &&
      Number(state.control.defense.anchorHp);
    if (!isFinite(base) || base <= 0) base = 240;
    return base + tileDefensePoints();
  }

  function sectorLabelText() {
    if (state.owner) return factionLabel(state.owner);
    var counts = state.control && state.control.tileCounts;
    var owned = 0;
    if (counts) {
      Object.keys(counts).forEach(function (key) { owned += counts[key] || 0; });
    }
    return owned ? 'Sector mixto' : 'Sector neutral';
  }

  function refreshPlayerFaction() {
    var faction = playerFactionKey();
    if (!faction) return false;
    state.playerFaction = faction;
    try {
      if (typeof getPlayerFaction === 'function' && !getPlayerFaction() &&
          typeof applyPlayerFaction === 'function') {
        applyPlayerFaction(faction, { silent: true });
      }
    } catch (e) {}
    if (!requestedMode) {
      state.mode = faction === defenderFaction() ? 'defend' : 'attack';
    }
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Información dentro de los menús                                     */
  /* ------------------------------------------------------------------ */

  function anchorRatio() {
    var anchor = state.anchor;
    if (!anchor || !(anchor.maxHp > 0)) return 0;
    return Math.max(0, Math.min(1, anchor.hp / anchor.maxHp));
  }

  function modeLabel() {
    if (state.captured) return state.sectorCaptured ? 'Sector conquistado' : 'Tile conquistado';
    return state.mode === 'defend' ? 'Defensa' : 'Ataque';
  }

  function modeHint() {
    if (state.captured) {
      var who = state.playerFaction ? factionLabel(state.playerFaction) : 'tu facción';
      if (state.sectorCaptured) {
        return '¡Sector conquistado para ' + who + '!';
      }
      return 'Tile conquistado para ' + who + '. El sector sigue en disputa.';
    }
    if (state.mode === 'defend') return 'Defendé el ancla de tu facción.';
    return 'Destruí el ancla para conquistar este tile.';
  }

  function infoHtml() {
    var defender = defenderFaction();
    var color = factionColor(defender);
    var hp = state.anchor ? Math.max(0, Math.round(state.anchor.hp)) : 0;
    var maxHp = state.anchor && state.anchor.maxHp ? Math.round(state.anchor.maxHp) : 0;
    var points = state.control && isFinite(state.control.points) ? state.control.points : 0;
    var footPoints = state.control && state.control.source === 'fallback' ? 'Control provisorio' : (points + ' pts');
    var pct = Math.round(anchorRatio() * 100);
    var placeName = placeNameOf(params.get('place') || placeForQuadrant(state.quadrantId));
    var where = state.quadrantId + (placeName ? ' · ' + placeName : '');
    var sectorLabel = sectorLabelText();
    var liveTile = currentTileIndex();
    var liveOwner = currentTileOwner();
    var tileLabel = liveOwner ? factionLabel(liveOwner) : 'neutral';
    var garrison = !liveOwner && defender ? ' · guarnición ' + factionLabel(defender) : '';
    // Card gorda para Argenlandia (con salir). No va al menú madre.
    return '' +
      '<div class="rg-section rg-quadrant-section">' +
        '<h4 class="rg-h">Sector / cuadrante</h4>' +
        '<div class="rg-quadrant" style="--qc:' + color + '">' +
        '<div class="rg-quadrant-top">' +
          '<span class="rg-quadrant-dot"></span>' +
          '<span class="rg-quadrant-owner">' + sectorLabel + '</span>' +
          '<span class="rg-quadrant-mode">' + modeLabel() + '</span>' +
        '</div>' +
        '<div class="rg-quadrant-hint">' + where + ' · tile ' + liveTile + ' — ' + modeHint() + '</div>' +
        '<div class="rg-quadrant-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="rg-quadrant-foot">' +
          '<span>Tile ' + liveTile + ': ' + tileLabel + garrison + '</span>' +
          '<span>Anclas ' + ((state.anchors && state.anchors.length) || (state.anchor ? 1 : 0)) +
            ' · foco ' + hp + ' / ' + maxHp + '</span>' +
        '</div>' +
        '<div class="rg-quadrant-foot">' +
          '<span>' + footPoints + '</span>' +
          '<span>' + (state.owner ? '' : (sectorLabel === 'Sector mixto' ? 'Sin mayoría' : 'Neutral')) + '</span>' +
        '</div>' +
        '<button type="button" class="rg-quadrant-exit" data-quadrant-exit>' +
          '<span class="rg-rail-ico">🚪</span><span>Volver a La Grieta</span>' +
        '</button>' +
        '</div>' +
      '</div>';
  }

  function badgeHtml() {
    var defender = defenderFaction();
    var color = factionColor(defender);
    var placeName = placeNameOf(params.get('place') || placeForQuadrant(state.quadrantId));
    var label = (placeName || state.quadrantId || 'Territorio') + ' · ' + modeLabel();
    // Badge compacto para Jugador: sin botones.
    return '' +
      '<div class="rg-quadrant-badge" style="--qc:' + color + '">' +
        '<span class="rg-quadrant-dot"></span>' +
        '<span class="rg-quadrant-badge-text">' + label + '</span>' +
        '<span class="rg-quadrant-badge-meta">tile ' + currentTileIndex() + '</span>' +
      '</div>';
  }

  function renderInfo() {
    try { publishQuadrantInfo(); } catch (e) {}
    // Nunca inyectar cuadrante en el display del menú madre.
    var legacyMenu = document.getElementById('menuQuadrantInfo');
    if (legacyMenu && legacyMenu.parentNode) {
      try { legacyMenu.parentNode.removeChild(legacyMenu); } catch (e) {}
    }
    var legacyPause = document.getElementById('pauseQuadrantInfo');
    if (legacyPause) legacyPause.innerHTML = '';

    var badge = document.getElementById('pausePlayerBadge');
    if (badge) badge.innerHTML = badgeHtml();

    var argen = document.getElementById('pauseArgenCard');
    if (argen) argen.innerHTML = infoHtml();
  }
  window.__lagrietaRenderQuadrantInfo = renderInfo;

  // Un solo listener delegado para el botón de salida de la tarjeta.
  function hookExitButton() {
    if (window.__lagrietaQuadrantExitHook) return;
    window.__lagrietaQuadrantExitHook = true;
    document.addEventListener('click', function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('[data-quadrant-exit]') : null;
      if (!btn) return;
      event.preventDefault();
      try { if (typeof hideMainMenu === 'function') hideMainMenu(); } catch (e) {}
      try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
      if (typeof fpsExitToSite === 'function') fpsExitToSite();
    });
  }

  function hookMainMenu() {
    if (window.__lagrietaQuadrantMenuHook) return;
    if (typeof window.renderMainMenu !== 'function') return;
    window.__lagrietaQuadrantMenuHook = true;
    var original = window.renderMainMenu;
    window.renderMainMenu = function () {
      var result = original.apply(this, arguments);
      try { renderInfo(); } catch (e) {}
      return result;
    };
  }

  /* ------------------------------------------------------------------ */
  /* Territorio                                                          */
  /* ------------------------------------------------------------------ */

  function forceBaseLevel() {
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current !== 'mundo-1' &&
          typeof playLevel === 'function') {
        // Boot con resume (puerta/mapa): sin holdAtMenu jamás — si quedara
        // inyectado por awaitingDeploy, loadLevel deja isGamePaused=true sin
        // menú visible y el jugador no responde hasta pausar/continuar.
        var resumeBoot = params.get('resume') === '1' ||
          ['door', 'fps-map', 'fps', 'gremio', 'modos'].indexOf((params.get('from') || '').toLowerCase()) >= 0 ||
          ['north', 'south', 'east', 'west'].indexOf((params.get('arrive') || '').toLowerCase()) >= 0;
        return playLevel('mundo-1', resumeBoot ? {
          skipNeural: true, holdAtMenu: false,
          preserveInventory: true, skipRestore: true, transientWorld: true
        } : { skipNeural: true });
      }
    } catch (e) {
      console.warn('No se pudo cargar el nivel base del cuadrante:', e);
    }
    return Promise.resolve();
  }

  // Saca un NPC sin disparar loot, efectos de muerte ni contadores.
  function removeNpcSilently(npc) {
    if (!npc) return;
    try { if (typeof scene !== 'undefined' && scene && npc.container) scene.remove(npc.container); } catch (e) {}
    try { if (typeof scene !== 'undefined' && scene && npc.collider && npc.collider.parent) scene.remove(npc.collider); } catch (e) {}
    try { if (npc.body && typeof npc.body.dispose === 'function') npc.body.dispose(); } catch (e) {}
    try { if (typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(npc); } catch (e) {}
    npc.health = 0;
    npc.state = 'dead';
  }

  // Un cuadrante no comparte mundo con la campaña: antes de colocar el ancla
  // del dueño real hay que borrar anclas, zonas y guardias del build anterior.
  function purgeTerritoryActors() {
    if (typeof npcs !== 'undefined' && npcs && npcs.length) {
      for (var i = npcs.length - 1; i >= 0; i--) {
        var npc = npcs[i];
        if (!npc) continue;
        if (npc.factionAnchorId == null && npc.zoneSpawnId == null) continue;
        removeNpcSilently(npc);
        npcs.splice(i, 1);
      }
    }
    try { if (typeof clearFactionAnchors === 'function') clearFactionAnchors(); } catch (e) {}
    // Sólo barremos las zonas del territorio (faction/spawn). Las que el
    // jugador haya colocado a mano (heal/damage) se respetan.
    try {
      if (typeof worldZones !== 'undefined' && worldZones && worldZones.length) {
        for (var z = worldZones.length - 1; z >= 0; z--) {
          var zone = worldZones[z];
          if (!zone || (zone.mode !== 'faction' && zone.mode !== 'spawn')) continue;
          try { if (typeof scene !== 'undefined' && scene && zone.mesh) scene.remove(zone.mesh); } catch (e) {}
          worldZones.splice(z, 1);
        }
      }
    } catch (e) {}
  }

  // El arena representa TODO el sector. La grilla 4×4 ubica anclas:
  // una por facción presente, en el centroide de SUS tiles (contrato mapa↔FPS).
  function tileSpot(def, index) {
    var size = (def && def.size) || 160;
    var half = size / 2;
    var cell = size / 4;
    var safeIndex = (typeof index === 'number' && isFinite(index)) ? index : 0;
    var tc = safeIndex % 4;
    var tr = Math.floor(safeIndex / 4);
    var x = -half + (tc + 0.5) * cell;
    var z = -half + (tr + 0.5) * cell;
    var limit = Math.max(10, half - 14);
    return {
      x: Math.max(-limit, Math.min(limit, x)),
      z: Math.max(-limit, Math.min(limit, z))
    };
  }

  function centroidForTiles(def, indices) {
    if (!indices || !indices.length) return { x: 0, z: 0 };
    var sx = 0;
    var sz = 0;
    for (var i = 0; i < indices.length; i++) {
      var p = tileSpot(def, indices[i]);
      sx += p.x;
      sz += p.z;
    }
    return { x: sx / indices.length, z: sz / indices.length };
  }

  // Facción → índices de tile que posee. Neutrales no entran.
  // Sin grilla tiles: fallback a owner/dominant como si pintara todo el 4×4.
  function tilesByFaction(control) {
    var map = Object.create(null);
    var tiles = control && control.tiles;
    if (tiles && tiles.length) {
      for (var t = 0; t < 16; t++) {
        var entry = tiles[t];
        if (!entry || !entry.f) continue;
        var key = normalizeFactionKey(entry.f);
        if (!key) continue;
        if (!map[key]) map[key] = [];
        map[key].push(t);
      }
      return map;
    }
    var cap = capitalOwnerOf(state.quadrantId);
    if (cap) {
      map[cap] = [];
      for (var i = 0; i < 16; i++) map[cap].push(i);
    }
    return map;
  }

  function presenceList(control) {
    var by = tilesByFaction(control);
    var keys = Object.keys(by);
    keys.sort();
    var list = [];
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var band = bandOf(key);
      if (!band) continue;
      list.push({
        factionKey: key,
        band: band,
        tiles: by[key].slice()
      });
    }
    return list;
  }

  function presenceSignature(control) {
    var list = presenceList(control);
    return list.map(function (p) {
      return p.factionKey + ':' + p.tiles.slice().sort(function (a, b) { return a - b; }).join(',');
    }).join('|');
  }

  function factionTilePoints(factionKey) {
    var tiles = state.control && state.control.tiles;
    if (!tiles) return Number(state.tilePoints) || 0;
    var sum = 0;
    for (var i = 0; i < 16; i++) {
      var e = tiles[i];
      if (!e || !e.f) continue;
      if (normalizeFactionKey(e.f) === factionKey) sum += Number(e.p) || 0;
    }
    return sum;
  }

  function factionAnchorHp(factionKey) {
    var base = 400;
    try {
      if (state.control && state.control.defense && Number(state.control.defense.anchorHp)) {
        base = Number(state.control.defense.anchorHp);
      }
    } catch (e) {}
    var points = Math.max(0, Math.min(TILE_DEFENSE_CAP, Math.round(factionTilePoints(factionKey))));
    return Math.max(80, base + points);
  }

  function pickPrimaryAnchor(anchors) {
    if (!anchors || !anchors.length) return null;
    var playerBand = null;
    try {
      if (typeof getPlayerFaction === 'function') playerBand = getPlayerFaction();
    } catch (e) {}
    if (state.mode === 'defend' && playerBand) {
      for (var i = 0; i < anchors.length; i++) {
        if (anchors[i] && anchors[i].faction === playerBand) return anchors[i];
      }
    }
    if (playerBand) {
      for (var j = 0; j < anchors.length; j++) {
        if (anchors[j] && anchors[j].faction !== playerBand) return anchors[j];
      }
    }
    return anchors[0];
  }

  function territorialize() {
    try {
      if ((typeof isCombatLabActive === 'function' && isCombatLabActive()) ||
          (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'combat_lab')) {
        return;
      }
    } catch (eLabTer) {}
    if (typeof placeFactionTerritoryBundle !== 'function') return;
    purgeTerritoryActors();
    // Reanudar en la última posición (px/pz/py/pyaw de la entrada fresca):
    // una sola vez por carga, antes de anclar actores.
    try {
      if (!state._resumeApplied && typeof player !== 'undefined' && player &&
          player.container) {
        var rpx = Number(params.get('px'));
        var rpz = Number(params.get('pz'));
        var rpyaw = Number(params.get('pyaw'));
        var rpy = Number(params.get('py'));
        // Validación dura: coordenadas fuera de la arena (ej. guardadas desde
        // la oficina pocket, z~420) o altura imposible se ignoran y se spawna
        // normal en la puerta, en vez de caer al vacío.
        if (isFinite(rpx) && isFinite(rpz) &&
            Math.abs(rpx) <= 78 && Math.abs(rpz) <= 78 &&
            (!isFinite(rpy) || (rpy >= 0.2 && rpy <= 8))) {
          state._resumeApplied = true;
          player.container.position.set(
            rpx,
            isFinite(rpy) ? rpy : (player.halfHeight || 0.9) + 0.1,
            rpz
          );
          if (isFinite(rpyaw)) player.container.rotation.y = rpyaw;
          try { if (player.velocity) player.velocity.y = 0; } catch (eVel) {}
          try { if (player.updateColliderBox) player.updateColliderBox(); } catch (e2) {}
        }
      }
    } catch (eResume) {}
    try { placeDeathBagProp(); } catch (eDeathBagPlace) {}

    var def = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs[LEVEL.current]) || { size: 160 };
    var presence = presenceList(state.control);
    // Sin facciones con tiles: no anclas (nunca yellow inventado).
    if (!presence.length) {
      state.anchors = [];
      state.anchor = null;
      state.presenceSig = '';
      renderInfo();
      return;
    }

    // Guía de expediente: una sola vez por cuadrante y sesión, al entrar a
    // territorio reclamable sin el trámite hecho.
    try {
      if (!capitalOwnerOf(state.quadrantId) &&
          state._expedienteHintedFor !== state.quadrantId) {
        state._expedienteHintedFor = state.quadrantId;
        var hintSt = territorioTramiteStatusForClaim();
        if (!hintSt.ok) toast(tramiteClaimToast(hintSt));
      }
    } catch (eHint) {}

    var mixed = presence.length > 1;
    var melee = mixed ? 2 : (state.mode === 'defend' ? 2 : 3);
    var placed = [];

    // Capital: ancla delante de la puerta del municipio (no en el centroide),
    // separada unos metros para no confundirla con el edificio.
    var capitalAnchorSpot = null;
    try {
      var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      var isCap = false;
      if (caps) {
        Object.keys(caps).forEach(function (k) {
          if (isCap) return;
          var c = caps[k];
          if (c && c.quadrant === state.quadrantId) isCap = true;
        });
      }
      if (isCap && typeof getGovCapitalLayout === 'function') {
        var gLay = getGovCapitalLayout();
        if (gLay && gLay.anchor) capitalAnchorSpot = { x: gLay.anchor.x, z: gLay.anchor.z };
      }
    } catch (eCap) { capitalAnchorSpot = null; }

    for (var i = 0; i < presence.length; i++) {
      var p = presence[i];
      var spot = centroidForTiles(def, p.tiles);
      // Mono-facción en capital: forzar ancla en plaza frente al municipio.
      if (!mixed && capitalAnchorSpot) spot = capitalAnchorSpot;
      var hp = factionAnchorHp(p.factionKey);
      var tileHint = p.tiles.indexOf(state.tile) !== -1 ? state.tile : p.tiles[0];
      var bundle = null;
      try {
        bundle = placeFactionTerritoryBundle({
          faction: p.band,
          x: spot.x,
          z: spot.z,
          radius: mixed ? 7 : (capitalAnchorSpot ? 6 : 9),
          spawnRadius: mixed ? 5 : (capitalAnchorSpot ? 4 : 7),
          activateRange: 40,
          meleeCount: melee,
          rangedCount: 1,
          hp: hp,
          kind: capitalAnchorSpot ? 'mast' : 'house',
          lines: [
            'Ancla ' + factionLabel(p.factionKey),
            p.tiles.length + ' tile' + (p.tiles.length === 1 ? '' : 's'),
            'Sector ' + state.quadrantId
          ],
          detail: [
            'Sector ' + state.quadrantId + '.',
            factionLabel(p.factionKey) + ' controla ' + p.tiles.length + ' tile(s) aquí.',
            'Posición = centroide de esas celdas en el mapa.',
            mixed
              ? 'Sector mixto: hay una ancla por facción presente.'
              : 'Sector mono-facción: una sola ancla.'
          ]
        });
      } catch (e) {
        console.warn('No se pudo colocar ancla de ' + p.factionKey + ':', e);
      }
      if (bundle && bundle.anchor) {
        try {
          bundle.anchor.quadrantFactionKey = p.factionKey;
          bundle.anchor.quadrantTiles = p.tiles.slice();
          bundle.anchor.quadrantTileHint = tileHint;
        } catch (e2) {}
        placed.push(bundle.anchor);
      }
    }

    state.anchors = placed;
    state.anchor = pickPrimaryAnchor(placed);
    state.presenceSig = presenceSignature(state.control);
    renderInfo();
  }

  // Si el control del mapa cambia (tiles / facciones), reconstruye N anclas.
  function syncTerritoryToOwner() {
    if (state.captured) return false;
    var sig = presenceSignature(state.control);
    if (!sig) {
      if ((state.anchors && state.anchors.length) || state.anchor) {
        try { purgeTerritoryActors(); } catch (e) {}
        state.anchors = [];
        state.anchor = null;
        state.presenceSig = '';
        renderInfo();
        return true;
      }
      return false;
    }
    if (state.presenceSig === sig && state.anchors && state.anchors.length) return false;
    territorialize();
    return true;
  }

  function hookAnchorDestruction() {
    if (window.__lagrietaQuadrantHook) return;
    if (typeof window.destroyFactionAnchor !== 'function') return;
    window.__lagrietaQuadrantHook = true;
    var original = window.destroyFactionAnchor;
    window.destroyFactionAnchor = function (anchor, quiet) {
      var tracked = !!(anchor && state.anchors && state.anchors.indexOf(anchor) !== -1 && anchor.alive);
      if (!tracked && anchor && state.anchor === anchor && anchor.alive) tracked = true;
      var result = original.apply(this, arguments);
      if (tracked && !quiet) onAnchorDown(anchor);
      return result;
    };
  }

  function onAnchorDown(anchor) {
    if (state.captured) return;
    if (capitalOwnerOf(state.quadrantId) && state.mode !== 'defend') {
      toast('Las capitales de Argenlandia son permanentes.');
      return;
    }
    state.captured = true;
    renderInfo();
    if (state.mode === 'defend') {
      toast('El ancla cayó. El cuadrante quedó en disputa.');
      return;
    }
    // Reportar un tile de la facción de esa ancla (espejo mapa). No mutar
    // state.tile: si el ancla es de otro tile, reportCapture reporta ese
    // tile directamente al servidor.
    try {
      if (anchor && anchor.quadrantTileHint != null) state.pendingCaptureTile = anchor.quadrantTileHint;
      else if (anchor && anchor.quadrantTiles && anchor.quadrantTiles.length) {
        state.pendingCaptureTile = anchor.quadrantTiles[0];
      }
    } catch (e) {}
    toast('¡Ancla destruida! Reclamando tiles…');
    reportCapture();
  }

  function reportCapture() {
    if (state.reported) return;
    if (!territory) {
      state.reported = true;
      toast('Captura local: el territorio no está conectado.');
      notifyParent(null);
      return;
    }
    var targetTile = state.pendingCaptureTile != null
      ? Number(state.pendingCaptureTile) : Number(state.tile);
    if (!isFinite(targetTile) || targetTile < 0 || targetTile > 15) targetTile = state.tile;
    if (!tileAllowed(state.quadrantId, targetTile)) {
      state.reported = false;
      toast('Ese tile está fuera de Argenlandia.');
      return;
    }
    if (capitalOwnerOf(state.quadrantId)) {
      state.reported = false;
      toast('Las capitales son permanentes y no se conquistan.');
      return;
    }
    // Sin expediente territorial vigente la captura de ancla no se registra
    // en el país (el ancla igual cayó en esta sesión; al viajar reaparece).
    var cupoAnchor = territorioTramiteStatusForClaim();
    if (!cupoAnchor.ok) {
      state.reported = false;
      toast('¡Ancla destruida! ' + tramiteClaimToast(cupoAnchor));
      notifyParent(null);
      return;
    }
    state.reported = true;
    var reportPromise = territory.report({
      quadrantId: state.quadrantId,
      tile: targetTile,
      type: 'capture_anchor',
      via: 'anchor'
    });
    reportPromise.then(function (result) {
      if (result) {
        var tiles = result.tiles && result.tiles.length === 16
          ? normalizeTilesForControl(result.tiles, state.quadrantId)
          : normalizeTilesForControl(state.control && state.control.tiles, state.quadrantId);
        if (tiles && result.tile != null && result.tileOwner) {
          tiles[result.tile] = {
            f: normalizeFactionKey(result.tileOwner) || state.playerFaction,
            p: Number(result.tilePoints) || (Number(result.gained) || 400)
          };
        }
        var control = tiles
          ? buildControlFromTiles(tiles, {
              owner: result.owner,
              dominant: result.dominant,
              points: result.points,
              contested: result.contested,
              tileCounts: result.tileCounts,
              source: 'firestore'
            })
          : {
              quadrantId: state.quadrantId,
              faction: result.owner || null,
              dominant: result.dominant || result.owner || null,
              points: result.points,
              contested: result.contested === true,
              tiles: null,
              tileCounts: result.tileCounts || null,
              source: 'firestore'
            };
        consumeCupoTerritorial();
        cloudFlush();
        applyControlToState(control, true);
        if (result.tileOwner) {
          state.tileOwner = normalizeFactionKey(result.tileOwner) || state.tileOwner;
        }
        if (result.tilePoints != null) state.tilePoints = result.tilePoints;
        state.sectorCaptured = !!result.sectorCaptured;
        if (result.sectorCaptured) {
          toast('¡Sector conquistado para ' + factionLabel(state.owner) + '!' + cuponesRestantesTxt());
        } else if (result.captured) {
          toast('¡Tile ' + result.tile + ' conquistado! El sector sigue en disputa.' + cuponesRestantesTxt());
        } else {
          toast('Presión registrada. El tile sigue en disputa.');
        }
        // Mixto: permitir pelear la siguiente ancla de otra facción.
        state.captured = false;
        state.reported = false;
        state.pendingCaptureTile = null;
        try { territorialize(); } catch (e) {}
        try { renderInfo(); } catch (e2) {}
        try { refreshMapViews(); } catch (e3) {}
      }
      notifyParent(result);
    }).catch(function () {
      state.reported = false;
      notifyParent(null);
    });
  }

  // Defensa: sostener el tile propio también cuenta. Pasado un tiempo de
  // guardia, el servidor suma puntos de defensa al tile y el ancla se
  // refuerza. Sólo aplica cuando la sesión arrancó en modo defensa.
  var DEFEND_HOLD_MS = 60000;

  function scheduleDefendReport() {
    if (state.mode !== 'defend' || state.defendScheduled) return;
    if (state.captured || state.reported) return;
    state.defendScheduled = true;
    // Si el servidor ya nos frenó por cooldown (5 min), no disparar el POST
    // hasta que venza: evita el 429 y reprograma solo.
    var waitMs = DEFEND_HOLD_MS;
    try {
      var until = Number(localStorage.getItem('lagrieta_defendCooldownUntil')) || 0;
      if (until > Date.now()) waitMs = Math.max(waitMs, until - Date.now());
    } catch (e) {}
    setTimeout(function () {
      if (state.mode !== 'defend' || state.captured || state.reported) return;
      reportDefend();
    }, waitMs);
  }

  function reportDefend() {
    if (state.defendReported || state.captured) return;
    if (!territory) return;
    state.defendReported = true;
    territory.report({
      quadrantId: state.quadrantId,
      tile: state.tile,
      type: 'defend_anchor'
    }).then(function (result) {
      if (!result) return;
      if (result.tilePoints != null) state.tilePoints = result.tilePoints;
      if (state.control && result.points != null) state.control.points = result.points;
      if (state.control && state.control.tiles && state.control.tiles[state.tile] &&
          result.tilePoints != null) {
        state.control.tiles[state.tile].p = Number(result.tilePoints) || 0;
        publishControlToMap(state.control);
        syncTileLayer();
        refreshMapViews();
      }
      if (state.anchor) {
        var before = state.anchor.maxHp;
        state.anchor.maxHp = anchorMaxHp();
        var heal = Math.max(0, state.anchor.maxHp - before);
        state.anchor.hp = Math.min(state.anchor.maxHp, state.anchor.hp + heal);
        try { if (typeof updateFactionAnchorBar === 'function') updateFactionAnchorBar(state.anchor); } catch (e) {}
      }
      try {
        localStorage.setItem('lagrieta_defendCooldownUntil', String(Date.now() + 300000));
      } catch (e) {}
      toast('Defensa registrada: el tile gana ' + (result.gained || 120) + ' pts.');
      renderInfo();
    }).catch(function () {
      state.defendReported = false;
    });
  }

  function notifyParent(result, tileOverride) {
    try {
      if (window.parent === window) return;
      window.parent.postMessage({
        type: 'lagrieta:quadrant-captured',
        quadrantId: state.quadrantId,
        tile: tileOverride != null ? tileOverride : state.tile,
        faction: state.playerFaction,
        owner: state.owner,
        captured: !!(result && result.captured),
        sectorCaptured: !!(result && result.sectorCaptured),
        points: result ? result.points : null
      }, window.location.origin);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ */
  /* Sesión                                                              */
  /* ------------------------------------------------------------------ */

  function waitForAuth(cb) {
    var fb = window.firebase;
    if (!fb || typeof fb.auth !== 'function') { cb(null); return; }
    var auth = null;
    try { auth = fb.auth(); } catch (e) { cb(null); return; }
    if (auth.currentUser) { cb(auth.currentUser); return; }
    var done = false;
    var unsubscribe = null;
    function finish(user) {
      if (done) return;
      done = true;
      try { if (unsubscribe) unsubscribe(); } catch (e) {}
      cb(user || null);
    }
    try {
      unsubscribe = auth.onAuthStateChanged(function (user) {
        if (user) finish(user);
      });
    } catch (e) {
      finish(null);
      return;
    }
    setTimeout(function () { finish(auth.currentUser); }, 8000);
  }

  function openSession() {
    if (!territory || !territory.startSession) return;
    var qid = state.quadrantId;
    var gen = travelGen;
    waitForAuth(function (user) {
      if (!user) return;
      if (gen !== travelGen || state.quadrantId !== qid) return;
      territory.startSession({
        quadrantId: state.quadrantId,
        tile: state.tile,
        gameId: 'fps',
        mode: state.mode,
        owner: state.owner
      }).then(function (session) {
        if (!session) return;
        // Soft travel más nuevo: descartar estado viejo.
        if (gen !== travelGen || state.quadrantId !== qid) return;
        if (session.tile != null) state.tile = session.tile;
        if (session.control) {
          applyControlToState(session.control, true);
        }
        if (session.tileOwner) {
          state.tileOwner = normalizeFactionKey(session.tileOwner) || state.tileOwner;
        }
        if (session.mode) state.mode = session.mode;
        refreshPlayerFaction();
        syncTerritoryToOwner();
        scheduleDefendReport();
        renderInfo();
        if (state.pendingCapture) {
          state.pendingCapture = false;
          reportCapture();
        }
      }).catch(function () {});
    });
  }

  /* ------------------------------------------------------------------ */
  /* Puertas y tótems de cuadrante                                       */
  /* ------------------------------------------------------------------ */

  var worldMap = window.LaGrietaWorldMap || null;
  var doorsApplied = false;
  var totemsPlaced = false;
  // Generación de soft travel: descarta callbacks Firestore/sesión de un viaje anterior.
  var travelGen = 0;
  var DIR_LABEL = { north: 'Norte', south: 'Sur', west: 'Oeste', east: 'Este' };

  function neighborIds() {
    if (!worldMap || typeof worldMap.neighborQuadrants !== 'function') return null;
    return worldMap.neighborQuadrants(state.quadrantId);
  }

  // El mapa manda qplaces=qc1r2:capitolio,qc2r2:esperanza para que el FPS
  // muestre el nombre canónico del lugar sin duplicar la geometría del atlas.
  function placeForQuadrant(id) {
    var raw = params.get('qplaces');
    if (!raw || !id) return null;
    var pairs = raw.split(',');
    for (var i = 0; i < pairs.length; i++) {
      var sep = pairs[i].indexOf(':');
      if (sep <= 0) continue;
      if (pairs[i].slice(0, sep) === id) return pairs[i].slice(sep + 1) || null;
    }
    return null;
  }

  function placeNameOf(placeId) {
    if (!placeId) return null;
    try {
      if (worldMap && worldMap.CANONICAL_PLACES) {
        for (var i = 0; i < worldMap.CANONICAL_PLACES.length; i++) {
          if (worldMap.CANONICAL_PLACES[i].id === placeId) return worldMap.CANONICAL_PLACES[i].name;
        }
      }
    } catch (e) {}
    return placeId;
  }

  var SIDE_ORDER = ['north', 'south', 'east', 'west'];

  // Al cruzar una puerta, aparecés del lado opuesto del cuadrante destino:
  // salís por el este de A y entrás por el oeste de B.
  function spawnAtSide(def, side) {
    var half = (def.size || 160) / 2;
    var inset = 3;
    if (side === 'north') return { x: 0, z: -(half - inset), rot: Math.PI };
    if (side === 'south') return { x: 0, z: (half - inset), rot: 0 };
    if (side === 'west') return { x: -(half - inset), z: 0, rot: -Math.PI / 2 };
    return { x: (half - inset), z: 0, rot: Math.PI / 2 };
  }

  // Mutar nombre/spawn/doors del mundo-1 al cuadrante actual. No rebuild.
  // arriveOverride: lado de entrada (south/north/…); si falta, lee URL o elige default.
  function mutateQuadrantLayout(arriveOverride) {
    var nb = worldMap && typeof worldMap.neighborQuadrantsInPerimeter === 'function'
      ? worldMap.neighborQuadrantsInPerimeter(state.quadrantId)
      : neighborIds();
    if (!nb) return false;
    if (typeof LEVEL === 'undefined' || !LEVEL.defs || !LEVEL.defs['mundo-1']) return false;
    var base = LEVEL.defs['mundo-1'];
    var herePlace = placeNameOf(placeForQuadrant(state.quadrantId));
    base.name = 'Cuadrante ' + state.quadrantId + ' · tile ' + currentTileIndex() + (herePlace ? ' · ' + herePlace : '');
    // Capital = urbano: sin recursos procedurales (recolección afuera).
    try {
      if (!base._resourceLevelDefault) base._resourceLevelDefault = base.resourceLevel || 'normal';
      base.resourceLevel = capitalOwnerOf(state.quadrantId) ? 'none' : base._resourceLevelDefault;
    } catch (eRes) {}
    var arrive = (arriveOverride || params.get('arrive') || '').toLowerCase();
    if (SIDE_ORDER.indexOf(arrive) === -1) {
      // Entrada desde el mapa (sin puerta de origen): usamos la puerta sur,
      // que es la lectura natural del atlas, y si no existe cualquier otra.
      arrive = nb.south ? 'south' : (nb.north ? 'north' : (nb.west ? 'west' : (nb.east ? 'east' : '')));
    }
    if (SIDE_ORDER.indexOf(arrive) !== -1) base.spawn = spawnAtSide(base, arrive);
    base.doors = {};
    ['north', 'south', 'east', 'west'].forEach(function (side) {
      if (nb[side]) {
        var nqid = nb[side];
        if (!quadrantAllowed(nqid)) return;
        var nControl = null;
        try {
          nControl = worldMap && worldMap.controlFor
            ? worldMap.controlFor(nqid) : null;
        } catch (e) { nControl = null; }
        var nOwner = nControl
          ? normalizeFactionKey(nControl.faction)
          : capitalOwnerOf(nqid);
        var nTile = worldMap && worldMap.tileIndexForSide
          ? worldMap.tileIndexForSide(state.tile, side) : null;
        if (nTile == null || !tileAllowed(nqid, nTile)) {
          var nCap = nqid ? capitalOwnerOf(nqid) && worldMap && worldMap.capitalForQuadrant
            ? worldMap.capitalForQuadrant(nqid) : null : null;
          if (nCap && nCap.tile != null && tileAllowed(nqid, nCap.tile)) nTile = nCap.tile;
          else nTile = firstLandTile(nqid);
        }
        if (nTile == null) return;
        var nTileOwner = null;
        if (nControl && nControl.tiles && nControl.tiles[nTile]) {
          nTileOwner = normalizeFactionKey(nControl.tiles[nTile].f);
        }
        if (!nTileOwner) nTileOwner = capitalOwnerOf(nqid);
        var nRegion = regionForQuadrantId(nqid);
        base.doors[side] = {
          to: 'mundo-1',
          quadrant: nqid,
          tile: nTile,
          place: placeForQuadrant(nqid) || undefined,
          name: placeNameOf(placeForQuadrant(nqid)) || ('Cuadrante ' + nqid),
          owner: nOwner || undefined,
          tileOwner: nTileOwner || undefined,
          region: nRegion != null ? nRegion : undefined
        };
      }
    });
    doorsApplied = true;
    return true;
  }

  // Boot inicial: mutar layout + un solo rebuild (boot ya cargó el mundo).
  // Devuelve Promise: playLevel puede ser async si faltan fases; post-hooks
  // (tótems / gov) sólo después de loadLevel.
  function applyQuadrantDoors() {
    if (doorsApplied) return Promise.resolve(false);
    if (!mutateQuadrantLayout(params.get('arrive'))) return Promise.resolve(false);
    var resumeWorld = false;
    try {
      resumeWorld = typeof fpsShouldResumeInWorld === 'function' && fpsShouldResumeInWorld();
    } catch (e) { resumeWorld = false; }

    var rebuild = Promise.resolve();
    try {
      // skipNeural: rebuild de puertas no debe esperar fauna; sync si campaign/map/quadrant ya están.
      rebuild = Promise.resolve(playLevel('mundo-1', {
        preserveInventory: true,
        skipRestore: true,
        transientWorld: true,
        skipNeural: true,
        holdAtMenu: resumeWorld ? false : undefined
      }));
    } catch (e) {
      console.warn('No se pudo reconstruir el cuadrante con puertas:', e);
      return Promise.resolve(false);
    }

    return rebuild.then(function () {
      // Si el intro madre sigue abierto, refrescar título/sesión tras el rebuild.
      try {
        if (typeof LEVEL !== 'undefined' && LEVEL.awaitingDeploy &&
            typeof showMainMenu === 'function' &&
            !(typeof fpsShouldResumeInWorld === 'function' && fpsShouldResumeInWorld())) {
          showMainMenu('jugar');
        }
      } catch (e) {}
      try { placeQuadrantTotems(); } catch (e) {}
      try {
        if (typeof tryPlaceGovBuildingForCurrentCapital === 'function' &&
            typeof scene !== 'undefined' && scene) {
          var already = false;
          scene.traverse(function (o) {
            if (already) return;
            if (o && o.userData && o.userData.kind === 'govBuilding') already = true;
          });
          if (!already) tryPlaceGovBuildingForCurrentCapital();
          else {
            try {
              if (typeof clearGovCapitalNaturalResources === 'function') clearGovCapitalNaturalResources();
              else if (typeof clearGovCapitalPlazaClutter === 'function') clearGovCapitalPlazaClutter({ wholeMap: true });
            } catch (eC) {}
            try { if (typeof placeGovCapitalPlazaExtras === 'function') placeGovCapitalPlazaExtras(); } catch (eX) {}
          }
        }
      } catch (eGov) { console.warn('[gov] host post-rebuild', eGov); }
      try { updatePlayerTile(true); } catch (e2) {}
      try { syncTileLayer(); } catch (e3) {}
      try { refreshMapViews(); } catch (e4) {}
      return true;
    }).catch(function (err) {
      console.warn('applyQuadrantDoors rebuild', err);
      return false;
    });
  }

  function closeTravelOverlays() {
    try {
      if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.closeBig) LaGrietaMapView.closeBig();
    } catch (e) {}
    try {
      if (typeof LaGrietaLore !== 'undefined') {
        if (LaGrietaLore.closeText) LaGrietaLore.closeText();
        if (LaGrietaLore.closeBig) LaGrietaLore.closeBig();
      }
    } catch (e) {}
    try {
      if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.close) LaGrietaWallet.close();
    } catch (e) {}
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.close) LaGrietaDialog.close();
    } catch (e) {}
  }

  function persistTravelBag() {
    // Guardar lo construido en el cuadrante saliente antes de desmantelarlo.
    try {
      if (typeof saveLevelSnapshot === 'function' && typeof LEVEL !== 'undefined' &&
          LEVEL && LEVEL.current) {
        saveLevelSnapshot(LEVEL.current);
      }
    } catch (eSnap) {}
    try {
      if (typeof player !== 'undefined' && player && player.inventory &&
          typeof player.inventory.saveProfile === 'function') {
        player.inventory.saveProfile();
      }
    } catch (e) {}
    try {
      if (typeof player !== 'undefined' && player && typeof player.health === 'number') {
        sessionStorage.setItem('lagrieta_travel_runtime_v1', JSON.stringify({
          health: player.health,
          ts: Date.now()
        }));
      }
    } catch (e) {}
  }

  function applyTravelRuntime() {
    try {
      var raw = sessionStorage.getItem('lagrieta_travel_runtime_v1');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data.health !== 'number') return;
      if (typeof player === 'undefined' || !player) return;
      // Soft travel mantiene la instancia: sólo reaplicar si algo resetó HP.
      if (typeof player.health === 'number' && Math.abs(player.health - data.health) > 0.5) {
        player.health = Math.max(0, Math.min(100, data.health));
        try { if (typeof player.updateHealthUI === 'function') player.updateHealthUI(); } catch (e2) {}
      }
    } catch (e) {}
  }

  function replaceTravelUrl(opts) {
    try {
      var url = new URL(window.location.href);
      ['owner', 'region', 'place', 'mode', 'session', 'arrive', 'tile', 'resume', 'from', 'px', 'pz', 'py', 'pyaw'].forEach(function (key) {
        url.searchParams.delete(key);
      });
      url.searchParams.set('quadrant', opts.quadrantId);
      if (opts.arrive) url.searchParams.set('arrive', opts.arrive);
      if (opts.tile != null) url.searchParams.set('tile', String(opts.tile));
      if (opts.place) url.searchParams.set('place', opts.place);
      if (opts.owner) url.searchParams.set('owner', opts.owner);
      if (opts.region) url.searchParams.set('region', opts.region);
      url.searchParams.set('resume', '1');
      url.searchParams.set('from', 'door');
      history.replaceState(null, '', url.toString());
      params = new URLSearchParams(window.location.search);
    } catch (e) {
      console.warn('No se pudo actualizar la URL del cuadrante:', e);
    }
  }

  function resetSessionForTravel() {
    state.captured = false;
    state.sectorCaptured = false;
    state.reported = false;
    state.pendingCapture = false;
    state.defendScheduled = false;
    state.defendReported = false;
    state.claimInFlight = false;
    state.pendingCaptureTile = null;
    state.anchor = null;
    state.anchors = [];
    state.presenceSig = '';
    state.control = null;
  }

  function loadTerritoryForCurrent(gen) {
    if (!territory || !territory.load) return;
    var qid = state.quadrantId;
    var ownerHint = ownershipHint({});
    var myGen = (gen != null) ? gen : travelGen;
    territory.load(qid, ownerHint).then(function (control) {
      if (!control) return;
      if (myGen !== travelGen) return;
      if (state.quadrantId !== qid) return; // viaje más nuevo ganó
      applyControlToState(control, control.source === 'firestore');
      refreshPlayerFaction();
      var rebuilt = syncTerritoryToOwner();
      if (!rebuilt && state.anchors && state.anchors.length) {
        for (var ai = 0; ai < state.anchors.length; ai++) {
          var an = state.anchors[ai];
          if (!an || !an.quadrantFactionKey) continue;
          var hpA = factionAnchorHp(an.quadrantFactionKey);
          if (hpA > 0) {
            an.maxHp = hpA;
            an.hp = Math.min(an.hp, hpA);
          }
          try { if (typeof tintFactionAnchor === 'function') tintFactionAnchor(an); } catch (e) {}
          try { if (typeof updateFactionAnchorBar === 'function') updateFactionAnchorBar(an); } catch (e) {}
        }
        state.anchor = pickPrimaryAnchor(state.anchors);
      }
      publishQuadrantInfo();
      renderInfo();
    }).catch(function () {});
  }

  // Barrido host antes del loadLevel: anclas/zonas/guards + carteles del sector anterior.
  // loadLevel también hace teardown; esto evita que un frame de overlap deje actors viejos.
  function purgeSceneForTravel() {
    try {
      if (typeof clearCapitalDressing === 'function') clearCapitalDressing();
    } catch (eDress) {}
    try {
      if (typeof LaGrietaPlaceMonuments !== 'undefined' &&
          LaGrietaPlaceMonuments.clear) LaGrietaPlaceMonuments.clear();
    } catch (eMonClear) {}
    try { purgeTerritoryActors(); } catch (e) {}
    try {
      if (window.LaGrietaQuadrantTiles && LaGrietaQuadrantTiles.clear) {
        LaGrietaQuadrantTiles.clear();
      }
    } catch (eTiles) {}
    try {
      if (typeof clearStructures === 'function') clearStructures();
    } catch (e) {
      try { if (typeof clearCarteles === 'function') clearCarteles(); } catch (e2) {}
    }
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.clearProps) LaGrietaDialog.clearProps();
    } catch (e) {}
    state.anchor = null;
    state.anchors = [];
    state.presenceSig = '';
    totemsPlaced = false;
  }

  // Soft travel: misma sesión JS, fade + un loadLevel, sin location.href.
  function travelToQuadrant(opts) {
    if (!opts || !opts.quadrantId) return false;
    if (!quadrantAllowed(opts.quadrantId)) {
      toast('Ese sector está fuera de Argenlandia.');
      return false;
    }
    if (typeof LEVEL === 'undefined' || !LEVEL) return false;
    if (LEVEL.transitioning || LEVEL.loading) return false;
    // Si el jugador está en la oficina pocket, salir antes de viajar.
    try {
      if (typeof isGovOfficePocketActive === 'function' && isGovOfficePocketActive() &&
          typeof exitGovOfficePocket === 'function') {
        exitGovOfficePocket();
      }
    } catch (eOfficeTravel) {}
    if (opts.quadrantId === state.quadrantId &&
        (opts.tile == null || opts.tile === state.tile) && !opts.force) {
      return false;
    }

    var myGen = ++travelGen;
    LEVEL.transitioning = true;
    closeTravelOverlays();
    // Modos de inventario del teletransporte (2026-12-25):
    // keep (default): la mochila viaja con vos — puertas y teletransporte
    //   admin desde el mapa.
    // empty: el equipaje queda en custodia en el origen; al llegar recuperás
    //   el guardado de ese destino (ya no lo usa el teletransportador entre
    //   capitales: ese ahora es keep, por pedido del jugador).
    // mission: custodia + equipo precargado de la misión al llegar.
    var travelInvMode = opts.inventoryMode || 'keep';
    if (travelInvMode === 'empty' || travelInvMode === 'mission') {
      try {
        var invModeInv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
        if (invModeInv && invModeInv.stashCurrentBag) {
          invModeInv.stashCurrentBag(state.quadrantId);
        }
        if (invModeInv && travelInvMode === 'mission' && invModeInv.applyItemLoadout) {
          invModeInv.applyItemLoadout(opts.loadout || []);
        } else if (invModeInv && invModeInv.resetBagOnly) {
          invModeInv.resetBagOnly();
        }
      } catch (eInvMode) {}
    }
    persistTravelBag();

    try {
      if (typeof suppressUnlockPause !== 'undefined') suppressUnlockPause = true;
    } catch (e) {}

    state.quadrantId = opts.quadrantId;
    window.__lagrietaQuadrantId = state.quadrantId;
    try { if (typeof LEVEL !== 'undefined' && LEVEL) LEVEL.quadrantId = state.quadrantId; } catch (eQid) {}
    var nextTile = opts.tile;
    if (nextTile == null && territory && territory.normalizeTile) {
      nextTile = territory.normalizeTile(0);
    }
    if (nextTile == null) nextTile = 0;
    if (territory && territory.normalizeTile) {
      var normalized = territory.normalizeTile(nextTile);
      if (normalized != null) nextTile = normalized;
    }
    if (!tileAllowed(state.quadrantId, nextTile)) {
      var capTravel = capitalOwnerOf(state.quadrantId) && worldMap && worldMap.capitalForQuadrant
        ? worldMap.capitalForQuadrant(state.quadrantId) : null;
      if (capTravel && capTravel.tile != null && tileAllowed(state.quadrantId, capTravel.tile)) {
        nextTile = capTravel.tile;
      } else {
        var landTravel = firstLandTile(state.quadrantId);
        nextTile = landTravel != null ? landTravel : 0;
      }
    }
    state.tile = nextTile;
    state.playerTile = nextTile;
    state.owner = normalizeFactionKey(opts.owner);
    state.tileOwner = normalizeFactionKey(opts.tileOwner) || state.owner;
    state.tilePoints = 0;
    resetSessionForTravel();

    // Región del destino (no dejar pegada la de la capital).
    var destRegion = opts.region != null ? opts.region : regionForQuadrantId(state.quadrantId);
    if (destRegion != null) setActiveRegion(destRegion);

    // Cache o fallback sembrado (mismo contrato que boot). Sin esto el
    // soft-travel llega con control null → 0 anclas.
    try {
      ensureTravelControl(opts);
      if (normalizeFactionKey(opts.tileOwner)) {
        state.tileOwner = normalizeFactionKey(opts.tileOwner);
      }
      if (normalizeFactionKey(opts.owner)) {
        state.owner = normalizeFactionKey(opts.owner);
        if (!state.tileOwner) state.tileOwner = state.owner;
      }
    } catch (e) {
      console.warn('No se pudo sembrar control del destino:', e);
    }

    doorsApplied = false;
    totemsPlaced = false;
    replaceTravelUrl({
      quadrantId: state.quadrantId,
      arrive: opts.arrive || null,
      tile: state.tile,
      place: opts.place || null,
      owner: state.owner || opts.owner || null,
      region: currentRegion() || opts.region || null
    });
    // Invalidar place capital stale ANTES del loadLevel (si no, tryPlaceGov
    // lee __lagrietaQuadrantInfo.placeId viejo y reincarna el municipio).
    try { publishQuadrantInfo(); } catch (ePub) {}
    // Mantener fallbacks alineados al sector actual (post-capital).
    try {
      if (state.owner) ownerFallback = state.owner;
      if (state.tileOwner) tileOwnerFallback = state.tileOwner;
    } catch (e) {}
    refreshPlayerFaction();

    if (!mutateQuadrantLayout(opts.arrive || null)) {
      LEVEL.transitioning = false;
      return false;
    }

    var spawn = null;
    try {
      spawn = LEVEL.defs['mundo-1'] && LEVEL.defs['mundo-1'].spawn;
    } catch (e) { spawn = null; }

    function afterLoad() {
      if (myGen !== travelGen) return;
      try { applyTravelRuntime(); } catch (e) {}
      // Modo empty: al llegar, tu equipaje guardado en ESTE destino vuelve a
      // la mochila (movimiento: el stash de destino se consume).
      try {
        if (opts.inventoryMode === 'empty' && typeof getPlayerInv === 'function') {
          var invArr = getPlayerInv();
          if (invArr && invArr.restoreBagStash &&
              invArr.restoreBagStash(state.quadrantId)) {
            toast('Tu equipaje de esta capital volvió a tu mochila.');
          }
        }
      } catch (eInvArr) {}
      try { cloudFlush(); } catch (eFlushArr) {}
      // Reasegurar control+tiles antes del sync (por si el teardown limpió refs).
      try {
        if (!state.control || !state.control.tiles) ensureTravelControl(opts);
      } catch (e) {}
      try { syncTerritoryToOwner(); } catch (e) {}
      try { placeQuadrantTotems(); } catch (e) {}
      try {
        var rb = state._respawnBenchArrival;
        if (rb && rb.qid === state.quadrantId) {
          state._respawnBenchArrival = null;
          var wbAlive = false;
          (workbenches || []).forEach(function (w) {
            if (w && w.hp > 0 && w.pos &&
                Math.hypot(w.pos.x - rb.x, w.pos.z - rb.z) < 2) wbAlive = true;
          });
          if (wbAlive && typeof player !== 'undefined' && player && player.container) {
            player.container.position.set(rb.x, (rb.y || 0) + 1.2, rb.z);
            if (player.velocity) player.velocity.set(0, 0, 0);
            if (player.updateColliderPosition) player.updateColliderPosition();
            if (player.updateColliderBox) player.updateColliderBox();
            try { placeDeathBagProp(); } catch (e) {}
            toast('Reapareciste en tu mesa de trabajo.');
          } else {
            respawnInOwnCapital();
          }
        }
      } catch (eRespawnBench) {}
      try {
        if (typeof tryPlaceGovBuildingForCurrentCapital === 'function' &&
            typeof scene !== 'undefined' && scene) {
          var hasGov = false;
          scene.traverse(function (o) {
            if (hasGov) return;
            if (o && o.userData && o.userData.kind === 'govBuilding') hasGov = true;
          });
          if (!hasGov) tryPlaceGovBuildingForCurrentCapital();
        }
      } catch (eGov2) { console.warn('[gov] soft-travel', eGov2); }
      try {
        if (capitalOwnerOf(state.quadrantId) &&
            typeof clearGovCapitalNaturalResources === 'function') {
          clearGovCapitalNaturalResources();
        }
      } catch (eNat) {}
      try {
        if (capitalOwnerOf(state.quadrantId) &&
            typeof tryPlaceFactionHouseForCurrentCapital === 'function') {
          tryPlaceFactionHouseForCurrentCapital();
        }
      } catch (eHouse2) {}
      try {
        if (capitalOwnerOf(state.quadrantId) &&
            typeof tryPlaceInfoBoothForCurrentCapital === 'function') {
          tryPlaceInfoBoothForCurrentCapital();
        }
      } catch (eBooth2) {}
      try { updatePlayerTile(true); } catch (eTile) {}
      try { syncTileLayer(); } catch (eLayer) {}
      try { refreshMapViews(); } catch (eMap) {}
      try { publishQuadrantInfo(); } catch (e) {}
      try { renderInfo(); } catch (e) {}
      try { openSession(); } catch (e) {}
      try { loadTerritoryForCurrent(myGen); } catch (e) {}
      // loadLevel apaga transitioning al entrar: lo re-armamos hasta que
      // termine el fade-out para no re-entrar a otra puerta a mitad de viaje.
      LEVEL.transitioning = true;
      setTimeout(function () {
        if (myGen !== travelGen) return;
        try { LEVEL.transitioning = false; } catch (e) {}
        try { if (typeof suppressUnlockPause !== 'undefined') suppressUnlockPause = false; } catch (eSup) {}
      }, 520);
    }

    function doLoad() {
      if (myGen !== travelGen) return;
      // 1) Barrer escena vieja (sin loot de muerte) antes de construir la nueva.
      try { purgeSceneForTravel(); } catch (e) {}
      try {
        if (typeof teardownLevel === 'function') teardownLevel({ silentNpcs: true });
      } catch (e) {}
      // Exclusión de recursos del lugar canónico: se publica antes del
      // loadLevel porque el scatter siembra apenas entra el nivel.
      // No-capital: afterLoad usa cx=0, cz=-5 → monumento en (9,-8).
      try {
        var prePlaceId = params.get('place') || placeForQuadrant(state.quadrantId) || null;
        var prePlace = prePlaceId ? missionPlaceById(prePlaceId) : null;
        if (prePlace && prePlace.script && !prePlace.capital &&
            typeof LaGrietaPlaceMonuments !== 'undefined' &&
            LaGrietaPlaceMonuments.exclusionsFor &&
            LaGrietaPlaceMonuments.publishExclusions) {
          LaGrietaPlaceMonuments.publishExclusions(
            LaGrietaPlaceMonuments.exclusionsFor(prePlace, 9, -8));
        }
      } catch (ePreExcl) {}
      try {
        if (typeof loadLevel === 'function') {
          loadLevel('mundo-1', {
            spawn: spawn,
            from: 'door',
            preserveInventory: true,
            skipRestore: true,
            transientWorld: true,
            holdAtMenu: false,
            silentTeardown: true
          });
        } else if (typeof playLevel === 'function') {
          playLevel('mundo-1', {
            spawn: spawn,
            from: 'door',
            preserveInventory: true,
            skipRestore: true,
            transientWorld: true,
            holdAtMenu: false,
            silentTeardown: true
          });
        }
      } catch (e) {
        console.warn('Soft travel falló al cargar el cuadrante:', e);
        LEVEL.transitioning = false;
        return;
      }
      afterLoad();
    }

    try {
      if (typeof fadeLevelTransition === 'function') {
        fadeLevelTransition(doLoad);
      } else {
        doLoad();
      }
    } catch (e) {
      console.warn('Soft travel falló:', e);
      LEVEL.transitioning = false;
      return false;
    }
    return true;
  }

  window.__lagrietaTravelQuadrant = travelToQuadrant;

  function doorCartelPos(side, half) {
    if (side === 'north') return { x: 3, z: -half + 3, rotY: 0 };
    if (side === 'south') return { x: -3, z: half - 3, rotY: Math.PI };
    if (side === 'west') return { x: -half + 3, z: 3, rotY: Math.PI / 2 };
    return { x: half - 3, z: -3, rotY: -Math.PI / 2 };
  }

  function placeQuadrantTotems() {
    if (totemsPlaced) return;
    if (typeof placeCartel !== 'function') return;
    var def = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs['mundo-1']) || { size: 160 };
    var half = (def.size || 160) / 2;
    var nb = (worldMap && typeof worldMap.neighborQuadrantsInPerimeter === 'function'
      ? worldMap.neighborQuadrantsInPerimeter(state.quadrantId)
      : neighborIds()) || {};

    // Tótem central: sector, tile actual y lugar canónico (si vino del mapa).
    var placeId = params.get('place') || placeForQuadrant(state.quadrantId) || null;
    var placeName = placeNameOf(placeId);
    var faction = defenderFaction();
    var centerLines = [
      'Sector ' + state.quadrantId + ' · tile ' + currentTileIndex(),
      factionLabel(faction),
      placeName ? placeName : 'Territorio de La Grieta'
    ];
    var centerDetail = [
      'Estás en el sector ' + state.quadrantId + ', tile ' + currentTileIndex() + '.',
      'El tile lo controla ' + factionLabel(faction) + '.',
      state.owner ? 'El sector lo controla ' + factionLabel(state.owner) + '.' :
        (sectorLabelText() === 'Sector mixto' ? 'El sector no tiene mayoría: está mixto.' : 'El sector es neutral.'),
      placeName ? 'Lugar canónico: ' + placeName + '.' : 'Sin lugar canónico asociado.',
      'Las puertas de los costados llevan a los sectores vecinos.'
    ];
    // Capital: municipio casi-centro (fachada sur) + plaza delante.
    // No-capital: tótem/cartel de sector en (0,-5). Puertas = doorCartelPos.
    var govLayout = null;
    try {
      if (typeof getGovCapitalLayout === 'function') govLayout = getGovCapitalLayout();
    } catch (eLay) { govLayout = null; }
    var cx = 0;
    var cz = -5;
    var plazaRotY = 0;
    var isCapitalSector = false;
    try {
      var capTable = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      if (capTable) {
        Object.keys(capTable).forEach(function (k) {
          if (isCapitalSector) return;
          var c = capTable[k];
          if (c && (c.quadrant === state.quadrantId ||
              (!state.quadrantId && placeId && c.place === placeId))) {
            isCapitalSector = true;
          }
        });
      }
    } catch (eIsCap) { isCapitalSector = false; }

    if (isCapitalSector && govLayout) {
      var wel = govLayout.welcome || govLayout.plaza;
      if (wel) {
        cx = wel.x;
        cz = wel.z;
        plazaRotY = wel.rotY || 0;
      }
    }

    // Municipio antes que cartel/hub (mismo gate capital).
    var capitalWelcome = null;
    if (isCapitalSector) {
      try {
        var hasGovEarly = false;
        if (typeof scene !== 'undefined' && scene) {
          scene.traverse(function (o) {
            if (hasGovEarly) return;
            if (o && o.userData && o.userData.kind === 'govBuilding') hasGovEarly = true;
          });
        }
        if (!hasGovEarly && typeof placeGovBuildingForCapital === 'function') {
          placeGovBuildingForCapital(faction || placeId);
        }
      } catch (eGovEarly) {
        console.warn('[gov] early capital place', eGovEarly);
      }
      // Cabina de informes absorbe welcome + leader + hub.npc + hub.ventanilla.
      // Skip carteles sueltos si el builder está cargado; place real post-scrub.
      var willPlaceInfoBooth = typeof tryPlaceInfoBoothForCurrentCapital === 'function';
      try {
        if (!willPlaceInfoBooth && typeof LaGrietaLore !== 'undefined' && LaGrietaLore.placeCapitalWelcomeCartel) {
          capitalWelcome = LaGrietaLore.placeCapitalWelcomeCartel({
            quadrantId: state.quadrantId,
            placeId: placeId,
            x: cx,
            z: cz,
            rotY: plazaRotY,
            extraDetail: centerDetail
          });
        } else if (willPlaceInfoBooth) {
          // Evita totem fallback en el eje welcome: la cabina cubre lore A.
          capitalWelcome = { absorbedByInfoBooth: true };
        }
        try {
          if (!willPlaceInfoBooth && typeof LaGrietaLore !== 'undefined' && LaGrietaLore.placeCapitalLeaderPoster) {
            var leadSlot = (govLayout && govLayout.leaderPoster) || null;
            var lx = leadSlot ? leadSlot.x : (cx + 3.4);
            var lz = leadSlot ? leadSlot.z : cz;
            var lr = leadSlot ? (leadSlot.rotY || 0) : plazaRotY;
            LaGrietaLore.placeCapitalLeaderPoster({
              quadrantId: state.quadrantId,
              placeId: placeId,
              x: lx,
              z: lz,
              rotY: lr
            });
          }
        } catch (eLead) {
          try { console.warn('[lore] leader poster', eLead); } catch (eL2) {}
        }
      } catch (eWel) { capitalWelcome = null; }
    }

    if (!capitalWelcome) {
      if (typeof placeTotem === 'function') {
        placeTotem(centerLines, cx, cz, {
          role: 'lore',
          label: placeName || state.quadrantId,
          detail: centerDetail
        });
      } else {
        placeCartel(centerLines, {
          x: cx,
          z: cz,
          rotY: 0,
          style: 'poste',
          detail: centerDetail
        });
      }
    }

    // Un tótem por puerta, con el cuadrante y el bando del vecino.
    ['north', 'south', 'east', 'west'].forEach(function (side) {
      var nid = nb[side];
      if (!nid) return;
      var pos = doorCartelPos(side, half);
      var nPlace = placeNameOf(placeForQuadrant(nid));
      var ref = placeCartel(
        [DIR_LABEL[side] + ' → ' + nid, nPlace || 'Cuadrante vecino', 'Cruzando la puerta'],
        {
          x: pos.x,
          z: pos.z,
          rotY: pos.rotY,
          style: 'poste',
          detail: [
            'La puerta ' + DIR_LABEL[side].toLowerCase() + ' conecta con ' + nid + '.',
            nPlace ? 'Lugar canónico: ' + nPlace + '.' : 'Sin lugar canónico asociado.',
            'Al cruzar, el FPS carga ese cuadrante del atlas.'
          ]
        }
      );
      if (ref) {
        // Completamos el bando del vecino cuando Firestore responde.
        try {
          if (window.firebase && firebase.firestore) {
            firebase.firestore().collection('quadrants').doc(nid).get()
              .then(function (snap) {
                var data = snap.exists ? (snap.data() || {}) : {};
                var control = data.control || {};
                var ownerKey = control.faction || control.dominant || null;
                var owner = ownerKey ? factionLabel(ownerKey) : 'Sin control';
                if (control.dominant && !control.faction) owner += ' (mixto)';
                if (typeof updateCartelLines === 'function') {
                  updateCartelLines(ref,
                    [DIR_LABEL[side] + ' → ' + nid, nPlace || owner, 'Control: ' + owner],
                    [
                      'La puerta ' + DIR_LABEL[side].toLowerCase() + ' conecta con ' + nid + '.',
                      nPlace ? 'Lugar canónico: ' + nPlace + '.' : 'Sin lugar canónico asociado.',
                      'Control actual: ' + owner + '.',
                      'Al cruzar, el FPS carga ese cuadrante del atlas.'
                    ]);
                }
              }).catch(function () {});
          }
        } catch (e) {}
      }
    });

    // §5.4 Capital hub: plaza delante del municipio (solo capital).
    try {
      if (isCapitalSector && typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.placeCapitalHub) {
        var hubFaction = null;
        try {
          if (LaGrietaDialog.capitalFactionFor) {
            hubFaction = LaGrietaDialog.capitalFactionFor(state.quadrantId, placeId);
          }
        } catch (e0) { hubFaction = null; }
        // Hub flanquea la puerta (origin = door), no el cartel.
        var hubX = cx;
        var hubZ = cz;
        if (govLayout && govLayout.hubOrigin) {
          hubX = govLayout.hubOrigin.x;
          hubZ = govLayout.hubOrigin.z;
        }
        var hubOpts = {
          faction: hubFaction,
          quadrantId: state.quadrantId,
          placeId: placeId,
          x: hubX,
          z: hubZ
        };
        try {
          if (govLayout && govLayout.hub) hubOpts.slots = govLayout.hub;
        } catch (eSlots) {}
        // Cabina absorbe npc plaza + cartel ventanilla plaza (hotspots B/D).
        if (typeof tryPlaceInfoBoothForCurrentCapital === 'function') {
          hubOpts.skipPlazaNpc = true;
          hubOpts.skipPlazaVentanilla = true;
        }
        var hubPlaced = LaGrietaDialog.placeCapitalHub(hubOpts);
        try {
          if (hubPlaced && typeof FPSAI !== 'undefined' && FPSAI.capital &&
              typeof FPSAI.capital.onHubPlaced === 'function') {
            FPSAI.capital.onHubPlaced(hubPlaced, { faction: hubFaction || hubPlaced.faction });
          }
        } catch (eTown) {}
      }
    } catch (e) {}
    // Teletransportadores de misión definidos por admin en lugares canónicos.
    try { placeMissionTeleporters(); } catch (eMissionPlace) {}
    try { refreshPlaceInfluenceCounts(); } catch (ePlaceTiles) {}
    try { loadEconomyPriceOverrides(); } catch (eEcoCfg) {}
    try { refreshForeignTramites(); } catch (eForeignBoot) {}
    try { restoreProfileBenchesForQuadrant(); } catch (eBenches) {}
    // Monumento del lugar canónico (archivo JS asociado en world/places/).
    try {
      if (typeof LaGrietaPlaceMonuments !== 'undefined' &&
          LaGrietaPlaceMonuments.mountForPlace && placeId) {
        var placeObj2 = null;
        try {
          var wmPlaces2 = window.LaGrietaWorldMap;
          if (wmPlaces2 && typeof wmPlaces2.clonePlaces === 'function') {
            var allPlaces2 = wmPlaces2.clonePlaces() || [];
            for (var pi2 = 0; pi2 < allPlaces2.length; pi2++) {
              if (allPlaces2[pi2].id === placeId) { placeObj2 = allPlaces2[pi2]; break; }
            }
          }
        } catch (ePl2) {}
        if (placeObj2 && placeObj2.script) {
          var monX = (typeof hubX === 'number' && isFinite(hubX) ? hubX : cx) + 9;
          var monZ = (typeof hubZ === 'number' && isFinite(hubZ) ? hubZ : cz) - 3;
          LaGrietaPlaceMonuments.mountForPlace(placeObj2, {
            x: monX,
            z: monZ,
            quadrantId: state.quadrantId
          });
          try { placeCanonicalServices(placeObj2, monX, monZ); } catch (eSvc) { try { console.warn('[places] services', eSvc); } catch (e2) {} }
          // Lugar canonico = punto estrategico: garantiza los 3 recursos cerca
          // (en capitales no: sin recursos, solo naturaleza/decoracion).
          // El radio sale de la huella del monumento: nada adentro ni pegado.
          try {
            if (typeof ensureStrategicResourceRing === 'function' && !isCapitalSector) {
              var ringClear = 0;
              try {
                var monInfo = (typeof LaGrietaPlaceMonuments !== 'undefined' &&
                  LaGrietaPlaceMonuments.mountedInfo) ?
                  LaGrietaPlaceMonuments.mountedInfo() : null;
                if (monInfo && monInfo.clearanceR) ringClear = monInfo.clearanceR;
              } catch (eMonInfo) {}
              ensureStrategicResourceRing(
                (typeof hubX === 'number' && isFinite(hubX) ? hubX : cx) + 9,
                (typeof hubZ === 'number' && isFinite(hubZ) ? hubZ : cz) - 3,
                ringClear);
            }
          } catch (eRing) {}
        }
      }
    } catch (eMonument) {}
    // Vestuario urbano de capital (luz nocturna, perímetro, basura/fogatas).
    try {
      if (isCapitalSector && typeof placeCapitalDressing === 'function') {
        placeCapitalDressing({
          factionKey: capitalOwnerOf(state.quadrantId),
          quadrantId: state.quadrantId
        });
      } else if (typeof clearCapitalDressing === 'function') {
        clearCapitalDressing();
      }
    } catch (eDressing) {}

    // Capital urbana: scrub naturales en todo el footprint (no solo plaza).
    if (isCapitalSector) {
      try {
        if (typeof clearGovCapitalNaturalResources === 'function') {
          clearGovCapitalNaturalResources({ layout: govLayout || undefined });
        } else if (typeof clearGovCapitalPlazaClutter === 'function') {
          clearGovCapitalPlazaClutter({ layout: govLayout || undefined, wholeMap: true });
        }
      } catch (eClr) {}
      // Casa DESPUÉS del scrub (no la vacíe el traverse de hijos).
      try {
        if (typeof tryPlaceFactionHouseForCurrentCapital === 'function') {
          tryPlaceFactionHouseForCurrentCapital();
        }
      } catch (eHouse) { console.warn('[host] house after scrub', eHouse); }
      // Cabina de informes (oeste, fachada este): absorbe welcome/leader/npc/ventanilla.
      try {
        if (typeof tryPlaceInfoBoothForCurrentCapital === 'function') {
          tryPlaceInfoBoothForCurrentCapital();
        }
      } catch (eBooth) { console.warn('[host] info booth after scrub', eBooth); }
    }

    totemsPlaced = true;
    renderInfo();
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  // Red de seguridad anti-caída: si el jugador queda bajo el piso (spawn
  // inválido, hueco de geometría, posición reanudada corrupta), vuelve al
  // spawn de la puerta. El aviso sale una sola vez por episodio.
  // Si quedó pausado sin menú visible ni modal abierto (race de boot),
  // destrabar solo: es el estado que dejaba las teclas muertas.
  function checkStuckPause() {
    try {
      if (typeof isGamePaused === 'undefined' || !isGamePaused) return;
      // El menú de muerte es un pause legítimo: nunca destrabar sobre él.
      try {
        var goEl = document.getElementById('gameOver');
        if (goEl && goEl.style.display === 'flex') return;
      } catch (e) {}
      if (typeof LEVEL !== 'undefined' && LEVEL &&
          (LEVEL.awaitingDeploy || LEVEL.menuOpen)) return;
      if (typeof pauseMenu !== 'undefined' && pauseMenu &&
          pauseMenu.style.display !== 'none' && pauseMenu.style.display !== '') return;
      var modalOpen = false;
      try { modalOpen = modalOpen || (typeof invOpen !== 'undefined' && invOpen); } catch (e) {}
      try { modalOpen = modalOpen || (typeof benchOpen !== 'undefined' && benchOpen); } catch (e) {}
      try { modalOpen = modalOpen || (typeof marketOpen !== 'undefined' && marketOpen); } catch (e) {}
      try { modalOpen = modalOpen || (typeof cartelOpen !== 'undefined' && cartelOpen); } catch (e) {}
      try { modalOpen = modalOpen || (typeof totemOpen !== 'undefined' && totemOpen); } catch (e) {}
      try { modalOpen = modalOpen || (typeof paletteOpen !== 'undefined' && paletteOpen); } catch (e) {}
      try {
        modalOpen = modalOpen || (typeof LaGrietaDialog !== 'undefined' &&
          LaGrietaDialog.isOpen && LaGrietaDialog.isOpen());
      } catch (e) {}
      try {
        modalOpen = modalOpen || (typeof LaGrietaLore !== 'undefined' &&
          ((LaGrietaLore.isBigOpen && LaGrietaLore.isBigOpen()) ||
           (LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen())));
      } catch (e) {}
      try {
        modalOpen = modalOpen || (typeof LaGrietaMapView !== 'undefined' &&
          LaGrietaMapView.isBigOpen && LaGrietaMapView.isBigOpen());
      } catch (e) {}
      try {
        modalOpen = modalOpen || (typeof LaGrietaWallet !== 'undefined' &&
          LaGrietaWallet.isOpen && LaGrietaWallet.isOpen());
      } catch (e) {}
      if (modalOpen) return;
      isGamePaused = false;
    } catch (e2) {}
  }

  var deathBagProp = null;

  function placeDeathBagProp() {
    try {
      if (deathBagProp && deathBagProp.parent) return;
      deathBagProp = null;
      if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return;
      var inv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
      var dbag = inv && inv.deathBag;
      if (!dbag || dbag.quadrantId !== state.quadrantId) return;
      if (Math.abs(Number(dbag.x) || 0) > 78 || Math.abs(Number(dbag.z) || 0) > 78) return;
      var model = null;
      try {
        var def = (typeof ITEM_DEFINITIONS !== 'undefined' &&
          ITEM_DEFINITIONS.backpack_lona) || null;
        if (def && def.createModel) model = def.createModel();
      } catch (e) {}
      if (!model) {
        model = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.7, 0.35),
          new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 }));
      }
      var hh = (typeof player !== 'undefined' && player && player.halfHeight) ?
        player.halfHeight : 0.9;
      var gy = Math.max(0.35, (Number(dbag.y) || hh + 0.1) - hh + 0.35);
      model.position.set(Number(dbag.x) || 0, gy, Number(dbag.z) || 0);
      model.name = 'Mochila perdida';
      model.userData = model.userData || {};
      model.isInteractable = true;
      model.userData.interactPrompt = '[E] Recuperar tu mochila';
      model.userData.interact = function () { recoverDeathBagProp(model); };
      scene.add(model);
      try {
        if (typeof collidableObjects !== 'undefined' &&
            collidableObjects.indexOf(model) === -1) collidableObjects.push(model);
      } catch (e2) {}
      try {
        if (typeof worldItems !== 'undefined' && worldItems.indexOf(model) === -1) {
          worldItems.push(model);
        }
      } catch (e3) {}
      deathBagProp = model;
    } catch (e4) {}
  }

  function recoverDeathBagProp(model) {
    try {
      var inv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
      if (!inv || !inv.recoverDeathBag) return;
      var res = inv.recoverDeathBag();
      cloudFlush();
      if (res && res.ok) {
        try { if (model && model.parent) model.parent.remove(model); } catch (e) {}
        try {
          if (typeof collidableObjects !== 'undefined') {
            var ci = collidableObjects.indexOf(model);
            if (ci > -1) collidableObjects.splice(ci, 1);
          }
          if (typeof worldItems !== 'undefined') {
            var wi = worldItems.indexOf(model);
            if (wi > -1) worldItems.splice(wi, 1);
          }
        } catch (e2) {}
        if (deathBagProp === model) deathBagProp = null;
        toast('Recuperaste tu mochila.');
      } else {
        toast('Mochila llena: no entra todo. Liberá espacio (Q) y probá de nuevo.');
      }
    } catch (e3) {}
  }

  // Mesas del perfil (persistentes en servidor vía perfil): al entrar al
  // cuadrante, las de este sector que el snapshot no trajo se crean acá; si
  // ya vino una en el mismo lugar, se adopta y manda el perfil (HP/cofre).
  function restoreProfileBenchesForQuadrant() {
    try {
      var inv = tramiteInv();
      if (!inv || !Array.isArray(inv.benchRegistry)) return;
      var qid = state.quadrantId;
      if (!qid || typeof placeWorkbench !== 'function') return;
      inv.benchRegistry.forEach(function (en) {
        if (!en || en.qid !== qid || !(en.hp > 0) ||
            typeof en.x !== 'number' || typeof en.z !== 'number') return;
        var existing = null;
        (workbenches || []).forEach(function (w) {
          if (w && w.pos && Math.hypot(w.pos.x - en.x, w.pos.z - en.z) < 1.2) existing = w;
        });
        if (existing) {
          existing.benchId = en.benchId;
          existing.qid = qid;
          if (typeof applyBenchUpgradeData === 'function' && en.bench) {
            try { applyBenchUpgradeData(existing, en.bench); } catch (e) {}
          }
          if (typeof en.hp === 'number') {
            existing.hp = Math.max(1, Math.min(existing.maxHp || 300, en.hp));
            try { if (typeof updateBenchBar === 'function') updateBenchBar(existing); } catch (e) {}
          }
          return;
        }
        var wb = placeWorkbench(
          new THREE.Vector3(en.x, typeof en.y === 'number' ? en.y : 0, en.z),
          { remote: true, fromProfile: true, benchId: en.benchId, qid: qid, ownerUid: en.ownerUid || null }
        );
        if (wb && en.bench && typeof applyBenchUpgradeData === 'function') {
          try { applyBenchUpgradeData(wb, en.bench); } catch (e) {}
        }
        if (wb && typeof en.hp === 'number') {
          wb.hp = Math.max(1, Math.min(wb.maxHp || 300, en.hp));
          try { if (typeof updateBenchBar === 'function') updateBenchBar(wb); } catch (e) {}
        }
      });
    } catch (e) {}
  }

  // Reaparecer en una mesa elegida desde el menú de muerte. La mochila
  // sigue donde moriste (death bag), igual que en la capital.
  function respawnAtBench(choice) {
    try { placeDeathBagProp(); } catch (e) {}
    try {
      if (choice.qid === state.quadrantId) {
        if (typeof player !== 'undefined' && player && player.container) {
          player.container.position.set(choice.x, (choice.y || 0) + 1.2, choice.z);
          if (player.velocity) player.velocity.set(0, 0, 0);
          if (player.updateColliderPosition) player.updateColliderPosition();
          if (player.updateColliderBox) player.updateColliderBox();
        }
        toast('Reapareciste en tu mesa de trabajo. Tu mochila quedó donde moriste.');
        return;
      }
      state._respawnBenchArrival = choice;
      travelToQuadrant({
        quadrantId: choice.qid,
        tile: 0,
        inventoryMode: 'keep'
      });
      toast('Reapareciendo en tu mesa… tu mochila quedó donde moriste.');
    } catch (e) {
      respawnInOwnCapital();
    }
  }

  function respawnInOwnCapital() {
    try {
      var playerF = normalizeFactionKey(playerFactionKey() || state.playerFaction);
      var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
      var cap = (caps && playerF && caps[playerF]) || null;
      if (!cap || !cap.quadrant) {
        placeDeathBagProp();
        return;
      }
      if (cap.quadrant === state.quadrantId) {
        placeDeathBagProp();
        toast('Reapareciste en tu capital. Tu mochila quedó donde moriste.');
        return;
      }
      travelToQuadrant({
        quadrantId: cap.quadrant,
        tile: cap.tile,
        owner: playerF,
        tileOwner: playerF,
        place: cap.place,
        region: cap.region,
        inventoryMode: 'keep'
      });
      toast('Reapareciste en tu capital, sin equipaje. Tu mochila espera donde moriste.');
    } catch (e) {}
  }

  // Muerte en cuadrante: soltar mochila+cinturón en el lugar (persistente) y,
  // al reaparecer, volver a la capital propia con la mochila vacía.
  function checkDeathDrop() {
    try {
      if (typeof player === 'undefined' || !player || !player.inventory) return;
      if (!state.quadrantId) return;
      try {
        if (typeof window !== 'undefined' && window.ONLINE && window.ONLINE.roomId) return;
      } catch (e) {}
      var inv = player.inventory;
      var dead = (typeof player.health === 'number' && player.health <= 0);
      if (dead && !state._deathDropDone) {
        state._deathDropDone = true;
        state._deathPendingCapital = true;
        try {
          if (typeof inv.setDeathBag === 'function') {
            var dpos = player.container.position;
            var inPocket = false;
            try {
              inPocket = typeof isGovOfficePocketActive === 'function' &&
                isGovOfficePocketActive();
            } catch (e2) {}
            if (inPocket) {
              try {
                var lay = (typeof getGovCapitalLayout === 'function') ?
                  getGovCapitalLayout() : null;
                if (lay && lay.door) {
                  dpos = { x: lay.door.x, y: 1, z: lay.door.z + 3.2 };
                }
              } catch (e3) {}
            }
            inv.setDeathBag(state.quadrantId, dpos);
          }
        } catch (e4) {}
        try { cloudFlush(); } catch (e5) {}
        return;
      }
      if (!dead && state._deathDropDone && state._deathPendingCapital &&
          typeof player.health === 'number' && player.health > 50) {
        state._deathPendingCapital = false;
        state._deathDropDone = false;
        var benchChoice = null;
        try {
          benchChoice = window.__lagrietaRespawnBenchChoice || null;
          window.__lagrietaRespawnBenchChoice = null;
        } catch (eB) {}
        if (benchChoice) respawnAtBench(benchChoice);
        else respawnInOwnCapital();
      }
    } catch (e6) {}
  }

  function checkFallSafety() {
    try {
      if (typeof player === 'undefined' || !player || !player.container) return;
      var pyNow = player.container.position.y;
      if (pyNow > -15) {
        if (pyNow > -2 && player.isOnGround) state._fallRescued = false;
        return;
      }
      var defNow = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs &&
        LEVEL.defs[LEVEL.current]) || null;
      var spNow = defNow && defNow.spawn;
      if (!spNow || typeof placePlayerAt !== 'function') return;
      placePlayerAt(spNow);
      try { if (player.velocity) player.velocity.set(0, 0, 0); } catch (e) {}
      try { if (player.updateColliderBox) player.updateColliderBox(); } catch (e2) {}
      if (!state._fallRescued) {
        state._fallRescued = true;
        try { toast('Te rescataron de la grieta.'); } catch (e3) {}
      }
    } catch (e4) {}
  }

  function updatePlayerTile(force) {
    try {
      if (typeof LEVEL === 'undefined' || !LEVEL || LEVEL.current !== 'mundo-1') return;
      if (typeof tileIndexAtPlayer !== 'function') return;
      var def = LEVEL.defs && LEVEL.defs['mundo-1'];
      if (!def) return;
      var idx = tileIndexAtPlayer(def);
      if (idx == null || !isFinite(Number(idx))) return;
      idx = Number(idx);
      // En sectores costeros el cuarto 4x4 incluye celdas de mar: la posición
      // física puede caer ahí, pero el tile vivo (HUD/mapa/claims) sólo puede
      // ser tierra dentro de Argenlandia. Conservamos el último tile válido.
      if (!tileAllowed(state.quadrantId, idx)) return;
      var changed = state.playerTile !== idx;
      if (!changed && !force) return;
      state.playerTile = idx;
      var layer = window.LaGrietaQuadrantTiles;
      if (layer && typeof layer.setTile === 'function') layer.setTile(idx);
      if (changed) {
        refreshPlayerFaction();
        try {
          var herePlace = placeNameOf(placeForQuadrant(state.quadrantId));
          def.name = 'Cuadrante ' + state.quadrantId + ' · tile ' + idx +
            (herePlace ? ' · ' + herePlace : '');
          var hud = document.getElementById('levelHud');
          if (hud) hud.textContent = '🗺 ' + def.name;
        } catch (eHud) {}
        publishQuadrantInfo();
        renderInfo();
        try { syncTerritoryToOwner(); } catch (eSync) {}
      } else if (force) {
        refreshPlayerFaction();
      }
    } catch (e) {}
  }

  function start() {
    // Boot reanudado (puerta/mapa): asegurar estado desplegado sin depender
    // de que el pointer-lock prospere (si no, isGamePaused queda pegado en
    // true sin menú y las teclas de movimiento no responden).
    try {
      var resumeStart = params.get('resume') === '1' ||
        ['door', 'fps-map', 'fps', 'gremio', 'modos'].indexOf((params.get('from') || '').toLowerCase()) >= 0 ||
        ['north', 'south', 'east', 'west'].indexOf((params.get('arrive') || '').toLowerCase()) >= 0;
      if (resumeStart && typeof LEVEL !== 'undefined' && LEVEL) {
        LEVEL.awaitingDeploy = false;
        try { hideMainMenu(); } catch (e) {}
        try {
          if (typeof pauseMenu !== 'undefined' && pauseMenu) {
            pauseMenu.style.display = 'none';
          }
        } catch (e2) {}
        try { isGamePaused = false; } catch (e3) {}
      }
    } catch (eResumeStart) {}
    refreshPlayerFaction();
    document.body.classList.add('rg-quadrant-active');
    hookExitButton();
    renderInfo();
    // Anclas = espejo de facciones con tiles (cache/URL). Si aún no hay
    // control con tiles, espera Firestore → syncTerritoryToOwner.
    if (presenceList(state.control).length) territorialize();
    else {
      try { purgeTerritoryActors(); } catch (e) {}
      state.anchors = [];
      state.anchor = null;
      state.presenceSig = '';
    }
    hookAnchorDestruction();
    hookMainMenu();
    updatePlayerTile(true);
    syncTileLayer();
    renderInfo();
    openSession();
    setInterval(function () {
      // Pocket lab: no tick de tile / badge de sector.
      try {
        if ((typeof isCombatLabActive === 'function' && isCombatLabActive()) ||
            (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'combat_lab')) {
          return;
        }
      } catch (eLabTick) {}
      checkFallSafety();
      checkDeathDrop();
      checkStuckPause();
      updatePlayerTile(false);
      // renderInfo reconstruye el panel de pausa: solo si esta visible
      // (updatePlayerTile ya renderiza al cambiar de tile).
      try {
        var pmTick = (typeof pauseMenu !== 'undefined') ? pauseMenu : null;
        if (pmTick && pmTick.style.display === 'flex') renderInfo();
      } catch (eTickRender) {}
    }, 500);
    setInterval(function () {
      try {
        if ((typeof isCombatLabActive === 'function' && isCombatLabActive()) ||
            (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'combat_lab')) {
          return;
        }
      } catch (eLabTick2) {}
      if (refreshPlayerFaction()) renderInfo();
    }, 2500);
  }

  function hydrateAtlasControls() {
    if (!territory || typeof territory.loadAll !== 'function') return;
    if (!worldMap || typeof worldMap.setControls !== 'function') return;
    territory.loadAll().then(function (map) {
      // loadAll vacío no debe borrar el control provisional del sector actual
      // (setControls reinicia el store entero).
      var keys = map ? Object.keys(map) : [];
      if (!keys.length) {
        try { if (state.control) publishControlToMap(state.control); } catch (e0) {}
        return;
      }
      try { worldMap.setControls(map); } catch (e) {}
      // Si el sector actual vino en el atlas, realinear anclas al espejo real.
      try {
        var fresh = worldMap.controlFor && worldMap.controlFor(state.quadrantId);
        if (fresh) {
          applyControlToState(fresh, true);
          syncTerritoryToOwner();
          publishQuadrantInfo();
          renderInfo();
          refreshMapViews();
        } else if (state.control) {
          // Atlas no trae este sector: re-publicar provisional con tiles.
          publishControlToMap(state.control);
        }
      } catch (e2) {}
    }).catch(function () {});
  }

  function boot() {
    // 1) Cache in-memory del atlas (si el mapa iframe ya hidrató).
    var cachedControl = window.LaGrietaWorldMap &&
      typeof window.LaGrietaWorldMap.controlFor === 'function'
      ? window.LaGrietaWorldMap.controlFor(state.quadrantId) : null;
    if (cachedControl) {
      applyControlToState(cachedControl, false);
    }
    // 2) Sólo la capital tiene dueño inicial; el resto arranca neutral.
    if (!state.control || !state.control.tiles) {
      ensureTravelControl({});
    }
    refreshPlayerFaction();
    // Puertas → rebuild → tótems; start/territorialize sólo después del loadLevel.
    var doorsP = applyQuadrantDoors();
    Promise.resolve(doorsP).then(function () {
      var baseP = (!doorsApplied) ? forceBaseLevel() : Promise.resolve();
      return Promise.resolve(baseP);
    }).then(function () {
      start();
      if (!territory || !territory.load) return;
      territory.load(state.quadrantId, ownershipHint({})).then(function (control) {
        if (!control) return;
        applyControlToState(control, control.source === 'firestore');
        refreshPlayerFaction();
        var rebuilt = syncTerritoryToOwner();
        if (!rebuilt && state.anchors && state.anchors.length) {
          for (var bi = 0; bi < state.anchors.length; bi++) {
            var ban = state.anchors[bi];
            if (!ban || !ban.quadrantFactionKey) continue;
            var hpB = factionAnchorHp(ban.quadrantFactionKey);
            if (hpB > 0) {
              ban.maxHp = hpB;
              ban.hp = Math.min(ban.hp, hpB);
            }
            try { if (typeof tintFactionAnchor === 'function') tintFactionAnchor(ban); } catch (e) {}
            try { if (typeof updateFactionAnchorBar === 'function') updateFactionAnchorBar(ban); } catch (e) {}
          }
          state.anchor = pickPrimaryAnchor(state.anchors);
        }
        publishQuadrantInfo();
        renderInfo();
      }).catch(function () {});
    }).catch(function (err) {
      console.warn('quadrant boot after doors', err);
      try { start(); } catch (e) {}
    });
    // Atlas completo → mini-mapa / vecinos / sectores mixtos reales.
    hydrateAtlasControls();
  }

  function bootWithPlaces() {
    var wm = window.LaGrietaWorldMap;
    if (wm && typeof wm.loadPlaceOverrides === 'function') {
      wm.loadPlaceOverrides().then(function () {
        try {
          if (window.LaGrietaMapView &&
              typeof window.LaGrietaMapView.refreshPlaces === 'function') {
            window.LaGrietaMapView.refreshPlaces();
          }
        } catch (e) {}
        boot();
      }, boot);
      return;
    }
    boot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootWithPlaces, { once: true });
  } else {
    bootWithPlaces();
  }
})();

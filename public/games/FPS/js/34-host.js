// js/34-host.js — Puente de cuadrantes para el FPS (Corte 1).
//
// El mapa abre el FPS con ?quadrant=qcXrY&owner=faccion&region=N.
// Este módulo:
//   1. lee el estado real del cuadrante (Firestore o fallback del mapa),
//   2. reemplaza las tres territorios de práctica por el ancla del dueño,
//   3. muestra la información del cuadrante dentro de los menús del FPS,
//   4. abre una sesión validada por Cloud Functions,
//   5. cuando destruyen el ancla en modo ataque, reporta la captura.
//
// Sin `quadrant` no hace nada: el FPS sigue funcionando standalone.
// Se carga después de 16-boot.js para que el nivel ya esté construido.

(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var quadrantId = params.get('quadrant');
  if (!quadrantId) return;

  // 19-levels.js consulta esta bandera para no sembrar las tres facciones
  // de campaña dentro de un cuadrante que tiene un solo dueño.
  window.__lagrietaQuadrantMode = true;

  var ownerFallback = params.get('owner') || null;
  // El mapa manda el dueño del tile clickeado: en un sector mixto el dueño
  // macro no alcanza para saber a quién pertenece ese tile.
  var tileOwnerFallback = params.get('tileOwner') || ownerFallback || null;
  var region = params.get('region') || null;
  var requestedMode = params.get('mode') || '';
  var territory = window.LaGrietaTerritory || null;
  var requestedTile = territory && territory.normalizeTile
    ? territory.normalizeTile(params.get('tile')) : null;
  var tile = requestedTile != null ? requestedTile : 0;

  var FACTION_COLORS = {
    peronia: '#c23b22',
    chetoslovakia: '#2f6fed',
    franjaDegrassa: '#c9a227'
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

  var state = {
    quadrantId: quadrantId,
    tile: tile,
    tileOwner: territory ? territory.normalizeFaction(tileOwnerFallback) : null,
    tilePoints: 0,
    owner: territory ? territory.normalizeFaction(ownerFallback) : null,
    playerFaction: null,
    mode: requestedMode === 'defend' ? 'defend' : 'attack',
    sessionId: null,
    control: null,
    anchor: null,
    captured: false,
    sectorCaptured: false,
    reported: false,
    defendScheduled: false,
    defendReported: false
  };

  // Título temprano para el intro JUGAR del menú madre (Fase C).
  function publishQuadrantInfo() {
    var placeId = params.get('place') || null;
    var placeName = null;
    try { placeName = placeNameOf(placeId); } catch (e) { placeName = null; }
    if (!placeName && placeId) placeName = placeId;
    var modeLabel = state.mode === 'defend' ? 'Defensa' :
      (state.mode === 'attack' ? 'Ataque' : '');
    var titleCore = placeName || state.quadrantId || 'Territorio';
    window.__lagrietaQuadrantInfo = {
      title: titleCore + (modeLabel ? (' · ' + modeLabel) : ''),
      placeId: placeId,
      placeName: placeName,
      quadrantId: state.quadrantId,
      tile: state.tile,
      mode: state.mode,
      owner: state.owner,
      tileOwner: state.tileOwner
    };
    try {
      var bandFaction = state.playerFaction || state.tileOwner || state.owner ||
        params.get('owner') || params.get('tileOwner');
      if (typeof window.applyMenuBando === 'function') window.applyMenuBando(bandFaction);
    } catch (e) {}
  }
  publishQuadrantInfo();

  function factionLabel(key) {
    return FACTION_LABELS[key] || 'Sin control';
  }

  function factionColor(key) {
    return FACTION_COLORS[key] || '#8a98a5';
  }

  function bandOf(faction) {
    return BAND_BY_FACTION[faction] || 'yellow';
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
    if (!band) return null;
    return territory ? territory.factionFromBand(band) : null;
  }

  function regionFaction() {
    if (!worldMap || typeof worldMap.regionFaction !== 'function' || region == null) return null;
    var numeric = Number(region);
    return isFinite(numeric) ? worldMap.regionFaction(numeric) : null;
  }

  // Quién defiende el ancla local: el dueño del tile; si el tile es neutral,
  // el dueño macro del sector; si tampoco hay, la facción de la región.
  function defenderFaction() {
    return state.tileOwner || state.owner || regionFaction();
  }

  function tileEntryFromControl(control, index) {
    if (!control || !control.tiles || !control.tiles[index]) return null;
    return control.tiles[index];
  }

  function tileOwnerFromControl(control, index) {
    var entry = tileEntryFromControl(control, index);
    if (!entry || !entry.f) return null;
    return territory && territory.normalizeFaction
      ? territory.normalizeFaction(entry.f) : entry.f;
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
    var tileLabel = state.tileOwner ? factionLabel(state.tileOwner) : 'neutral';
    var garrison = !state.tileOwner && defender ? ' · guarnición ' + factionLabel(defender) : '';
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
        '<div class="rg-quadrant-hint">' + where + ' · tile ' + state.tile + ' — ' + modeHint() + '</div>' +
        '<div class="rg-quadrant-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="rg-quadrant-foot">' +
          '<span>Tile ' + state.tile + ': ' + tileLabel + garrison + '</span>' +
          '<span>Ancla ' + hp + ' / ' + maxHp + '</span>' +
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
        '<span class="rg-quadrant-badge-meta">tile ' + state.tile + '</span>' +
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
        playLevel('mundo-1', {
          preserveInventory: true,
          restoreInventory: true,
          quadrantId: state.quadrantId,
          skipRestore: true,
          transientWorld: true,
          holdAtMenu: !window.__lagrietaQuadrantArrive
        });
      }
    } catch (e) {
      console.warn('No se pudo cargar el nivel base del cuadrante:', e);
    }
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

  // El arena representa TODO el sector. La misma grilla 4x4 define en qué
  // tile cae el ancla: el tile es la unidad real de control.
  function tileSpot(def, index) {
    var size = (def && def.size) || 160;
    var half = size / 2;
    var cell = size / 4;
    var tc = index % 4;
    var tr = Math.floor(index / 4);
    var x = -half + (tc + 0.5) * cell;
    var z = -half + (tr + 0.5) * cell;
    var limit = Math.max(10, half - 14);
    return {
      x: Math.max(-limit, Math.min(limit, x)),
      z: Math.max(-limit, Math.min(limit, z))
    };
  }

  function territorialize() {
    if (typeof placeFactionTerritoryBundle !== 'function') return;
    purgeTerritoryActors();

    var def = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs[LEVEL.current]) || { size: 160 };
    var faction = defenderFaction();
    var spot = tileSpot(def, state.tile);
    var hp = anchorMaxHp();

    var bundle = null;
    try {
      bundle = placeFactionTerritoryBundle({
        faction: bandOf(faction),
        x: spot.x,
        z: spot.z,
        radius: 9,
        spawnRadius: 7,
        activateRange: 40,
        meleeCount: state.mode === 'defend' ? 2 : 3,
        rangedCount: 1,
        hp: hp,
        lines: ['Ancla ' + factionLabel(faction), 'Tile ' + state.tile, 'Sector ' + state.quadrantId],
        detail: [
          'Sector ' + state.quadrantId + ', tile ' + state.tile + '.',
          'El tile lo controla ' + factionLabel(faction) + '.',
          state.mode === 'defend' ? 'Tu facción lo defiende.' : 'Tu facción puede conquistarlo.',
          'La zona cura a los defensores y daña a los atacantes.'
        ]
      });
    } catch (e) {
      console.warn('No se pudo colocar el ancla del cuadrante:', e);
    }

    state.anchor = bundle && bundle.anchor ? bundle.anchor : null;
    renderInfo();
  }

  // El spawn keep-alive guarda su propia banda. Si el dueño real cambia
  // (Firestore o la sesión validada), no alcanza con teñir el ancla:
  // territorialize() barre zonas, guardias y anclas y reconstruye el bundle.
  function syncTerritoryToOwner() {
    if (state.captured) return false;
    var band = bandOf(defenderFaction());
    if (state.anchor && state.anchor.faction === band) return false;
    territorialize();
    return true;
  }

  function hookAnchorDestruction() {
    if (window.__lagrietaQuadrantHook) return;
    if (typeof window.destroyFactionAnchor !== 'function') return;
    window.__lagrietaQuadrantHook = true;
    var original = window.destroyFactionAnchor;
    window.destroyFactionAnchor = function (anchor, quiet) {
      var wasOwner = !!(anchor && state.anchor && anchor === state.anchor && anchor.alive);
      var result = original.apply(this, arguments);
      if (wasOwner && !quiet) onAnchorDown();
      return result;
    };
  }

  function onAnchorDown() {
    if (state.captured) return;
    state.captured = true;
    renderInfo();
    if (state.mode === 'defend') {
      toast('El ancla cayó. El cuadrante quedó en disputa.');
      return;
    }
    toast('¡Ancla destruida! Reclamando el cuadrante…');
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
    if (!state.sessionId) {
      // La sesión puede estar esperando auth. Reintentamos al abrirla.
      state.pendingCapture = true;
      return;
    }
    state.reported = true;
    territory.report({
      quadrantId: state.quadrantId,
      sessionId: state.sessionId,
      tile: state.tile,
      type: 'capture_anchor'
    }).then(function (result) {
      if (result) {
        state.owner = result.owner || null;
        state.control = {
          faction: result.owner,
          points: result.points,
          contested: result.contested,
          tileCounts: result.tileCounts || null
        };
        if (result.tileOwner) state.tileOwner = result.tileOwner;
        if (result.tilePoints != null) state.tilePoints = result.tilePoints;
        state.sectorCaptured = !!result.sectorCaptured;
        if (result.sectorCaptured) {
          toast('¡Sector conquistado para ' + factionLabel(state.owner) + '!');
        } else if (result.captured) {
          toast('¡Tile ' + result.tile + ' conquistado! El sector sigue en disputa.');
        } else {
          toast('Presión registrada. El tile sigue en disputa.');
        }
        territorialize();
        renderInfo();
      }
      notifyParent(result);
    }).catch(function () {
      notifyParent(null);
    });
  }

  // Defensa: sostener el tile propio también cuenta. Pasado un tiempo de
  // guardia, el servidor suma puntos de defensa al tile y el ancla se
  // refuerza. Sólo aplica cuando la sesión arrancó en modo defensa.
  var DEFEND_HOLD_MS = 60000;

  function scheduleDefendReport() {
    if (state.mode !== 'defend' || state.defendScheduled) return;
    if (!state.sessionId || state.captured || state.reported) return;
    state.defendScheduled = true;
    setTimeout(function () {
      if (state.mode !== 'defend' || state.captured || state.reported) return;
      reportDefend();
    }, DEFEND_HOLD_MS);
  }

  function reportDefend() {
    if (state.defendReported || state.captured) return;
    if (!territory || !state.sessionId) return;
    state.defendReported = true;
    territory.report({
      quadrantId: state.quadrantId,
      sessionId: state.sessionId,
      tile: state.tile,
      type: 'defend_anchor'
    }).then(function (result) {
      if (!result) return;
      if (result.tilePoints != null) state.tilePoints = result.tilePoints;
      if (state.control && result.points != null) state.control.points = result.points;
      if (state.anchor) {
        var before = state.anchor.maxHp;
        state.anchor.maxHp = anchorMaxHp();
        var heal = Math.max(0, state.anchor.maxHp - before);
        state.anchor.hp = Math.min(state.anchor.maxHp, state.anchor.hp + heal);
        try { if (typeof updateFactionAnchorBar === 'function') updateFactionAnchorBar(state.anchor); } catch (e) {}
      }
      toast('Defensa registrada: el tile gana ' + (result.gained || 120) + ' pts.');
      renderInfo();
    }).catch(function () {
      state.defendReported = false;
    });
  }

  function notifyParent(result) {
    try {
      if (window.parent === window) return;
      window.parent.postMessage({
        type: 'lagrieta:quadrant-captured',
        quadrantId: state.quadrantId,
        tile: state.tile,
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
    waitForAuth(function (user) {
      if (!user) return;
      territory.startSession({
        quadrantId: state.quadrantId,
        tile: state.tile,
        gameId: 'fps',
        mode: state.mode,
        owner: state.owner
      }).then(function (session) {
        if (!session) return;
        state.sessionId = session.sessionId;
        if (session.tile != null) state.tile = session.tile;
        if (session.tileOwner) state.tileOwner = session.tileOwner;
        if (session.control) {
          state.control = session.control;
          if (session.control.faction) state.owner = session.control.faction;
        }
        if (session.mode) state.mode = session.mode;
        var sessionEntry = tileEntryFromControl(session.control || state.control, state.tile);
        if (sessionEntry && sessionEntry.p) state.tilePoints = Number(sessionEntry.p) || 0;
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

  // Cada lado del nivel es una puerta al cuadrante vecino del atlas.
  // El id qcXrY es el mismo que muestra el mapa, así el jugador no se pierde.
  function applyQuadrantDoors() {
    if (doorsApplied) return;
    var nb = neighborIds();
    if (!nb) return;
    if (typeof LEVEL === 'undefined' || !LEVEL.defs || !LEVEL.defs['mundo-1']) return;
    var base = LEVEL.defs['mundo-1'];
    var herePlace = placeNameOf(placeForQuadrant(state.quadrantId));
    base.name = 'Cuadrante ' + state.quadrantId + ' · tile ' + state.tile + (herePlace ? ' · ' + herePlace : '');
    var arrive = (params.get('arrive') || '').toLowerCase();
    if (SIDE_ORDER.indexOf(arrive) === -1) {
      // Entrada desde el mapa (sin puerta de origen): usamos la puerta sur,
      // que es la lectura natural del atlas, y si no existe cualquier otra.
      arrive = nb.south ? 'south' : (nb.north ? 'north' : (nb.west ? 'west' : (nb.east ? 'east' : '')));
    }
    if (SIDE_ORDER.indexOf(arrive) !== -1) base.spawn = spawnAtSide(base, arrive);
    base.doors = {};
    ['north', 'south', 'east', 'west'].forEach(function (side) {
      if (nb[side]) {
        base.doors[side] = {
          to: 'mundo-1',
          quadrant: nb[side],
          tile: worldMap && worldMap.tileIndexForSide
            ? worldMap.tileIndexForSide(state.tile, side) : null,
          place: placeForQuadrant(nb[side]) || undefined,
          name: placeNameOf(placeForQuadrant(nb[side])) || ('Cuadrante ' + nb[side])
        };
      }
    });
    doorsApplied = true;
    try {
      // El estado del cuadrante vive en Firestore, no en el snapshot local:
      // sin esto, al cruzar una puerta se restaurarían tótems y zonas del
      // cuadrante anterior dentro del nuevo. La base del jugador sí se
      // restaura desde el snapshot propio de ESTE cuadrante.
      // Si venimos por una puerta, desplegamos directo: sin menú madre.
      var arrivingViaDoor = !!window.__lagrietaQuadrantArrive;
      playLevel('mundo-1', {
        preserveInventory: true,
        restoreInventory: true,
        quadrantId: state.quadrantId,
        skipRestore: true,
        transientWorld: true,
        holdAtMenu: !arrivingViaDoor
      });
    } catch (e) {
      console.warn('No se pudo reconstruir el cuadrante con puertas:', e);
    }
    // Si el intro madre sigue abierto, refrescar título/sesión tras el rebuild.
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL.awaitingDeploy &&
          typeof showMainMenu === 'function') {
        showMainMenu('jugar');
      }
    } catch (e) {}
    setTimeout(placeQuadrantTotems, 900);
  }

  function doorCartelPos(side, half) {
    if (side === 'north') return { x: 3, z: -half + 3, rotY: 0 };
    if (side === 'south') return { x: -3, z: half - 3, rotY: Math.PI };
    if (side === 'west') return { x: -half + 3, z: 3, rotY: Math.PI / 2 };
    return { x: half - 3, z: -3, rotY: -Math.PI / 2 };
  }

  function placeQuadrantTotems() {
    if (totemsPlaced) return;
    if (typeof placeCartel !== 'function') return;
    var def = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs['mundo-1']) || { size: 160, spawn: { x: 0, z: 0 } };
    var half = (def.size || 160) / 2;
    var spawn = def.spawn || { x: 0, z: 0 };
    var nb = neighborIds() || {};

    // Tótem central: sector, tile actual y lugar canónico (si vino del mapa).
    var placeId = params.get('place') || placeForQuadrant(state.quadrantId) || null;
    var placeName = placeNameOf(placeId);
    var faction = defenderFaction();
    var centerLines = [
      'Sector ' + state.quadrantId + ' · tile ' + state.tile,
      factionLabel(faction),
      placeName ? placeName : 'Territorio de La Grieta'
    ];
    var centerDetail = [
      'Estás en el sector ' + state.quadrantId + ', tile ' + state.tile + '.',
      'El tile lo controla ' + factionLabel(faction) + '.',
      state.owner ? 'El sector lo controla ' + factionLabel(state.owner) + '.' :
        (sectorLabelText() === 'Sector mixto' ? 'El sector no tiene mayoría: está mixto.' : 'El sector es neutral.'),
      placeName ? 'Lugar canónico: ' + placeName + '.' : 'Sin lugar canónico asociado.',
      'Las puertas de los costados llevan a los sectores vecinos.'
    ];
    // Cerca de donde llegás, pero siempre dentro de la celda y fuera del
    // hueco de la puerta (para no bloquear el paso).
    var cx = Math.max(-half + 8, Math.min(half - 8, (spawn.x || 0) + 4));
    var cz = Math.max(-half + 8, Math.min(half - 8, (spawn.z || 0) + 4));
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
    totemsPlaced = true;
    renderInfo();
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  function start() {
    refreshPlayerFaction();
    document.body.classList.add('rg-quadrant-active');
    hookExitButton();
    renderInfo();
    territorialize();
    hookAnchorDestruction();
    hookMainMenu();
    renderInfo();
    openSession();
    setInterval(renderInfo, 500);
    setInterval(function () {
      if (refreshPlayerFaction()) renderInfo();
    }, 2500);
    // Autoguardado del cuadrante: si la pestaña muere sin beforeunload,
    // la base construida no se pierde. El inventario ya se guarda en cada cambio.
    setInterval(function () {
      try {
        if (typeof saveQuadrantSnapshot === 'function' &&
            typeof LEVEL !== 'undefined' && LEVEL && LEVEL.quadrantId) {
          saveQuadrantSnapshot(LEVEL.quadrantId);
        }
      } catch (e) {}
    }, 15000);
  }

  function boot() {
    // El mapa ya hidrató los 16 tiles en memoria: usarlos evita mostrar el
    // dueño macro como si fuera el del tile mientras Firestore responde.
    var cachedControl = window.LaGrietaWorldMap &&
      typeof window.LaGrietaWorldMap.controlFor === 'function'
      ? window.LaGrietaWorldMap.controlFor(state.quadrantId) : null;
    if (cachedControl) {
      state.control = cachedControl;
      state.owner = cachedControl.faction || null;
      var cachedEntry = tileEntryFromControl(cachedControl, state.tile);
      if (cachedEntry) {
        state.tileOwner = cachedEntry.f || null;
        state.tilePoints = cachedEntry.p || 0;
      } else if (cachedControl.tiles) {
        state.tileOwner = null;
      }
    }
    refreshPlayerFaction();
    // Las puertas se aplican antes del primer playLevel para reconstruir
    // el nivel una sola vez (16-boot ya hizo el arranque automático).
    applyQuadrantDoors();
    if (!doorsApplied) forceBaseLevel();
    if (!state.control) {
      state.control = territory && territory.fallbackControl
        ? territory.fallbackControl(state.quadrantId, ownerFallback)
        : { faction: state.owner, points: 0, source: 'fallback' };
    }
    // Arrancamos ya con el estado que trajo el mapa. Firestore puede tardar
    // o estar offline; el menú y el ancla no deben esperar esa lectura.
    start();
    if (!territory || !territory.load) return;
    territory.load(state.quadrantId, ownerFallback).then(function (control) {
      if (!control) return;
      state.control = control;
      if (control.source === 'firestore') {
        // Firestore manda: si el sector no tiene mayoría, no arrastramos el
        // owner provisorio que mandó el mapa.
        state.owner = control.faction || null;
        state.tileOwner = tileOwnerFromControl(control, state.tile);
        if (!control.tiles) state.tileOwner = control.faction || null;
        var entry = tileEntryFromControl(control, state.tile);
        state.tilePoints = entry && entry.p ? Number(entry.p) || 0 : 0;
      } else if (control.faction) {
        state.owner = control.faction;
        state.tileOwner = control.faction;
      }
      refreshPlayerFaction();
      // Si el dueño real difiere del provisorio del mapa, reconstruimos.
      var rebuilt = syncTerritoryToOwner();
      if (!rebuilt) {
        var hp = anchorMaxHp();
        if (state.anchor && hp > 0) {
          state.anchor.maxHp = hp;
          state.anchor.hp = Math.min(state.anchor.hp, hp);
        }
        if (state.anchor) {
          try { if (typeof tintFactionAnchor === 'function') tintFactionAnchor(state.anchor); } catch (e) {}
        }
      }
      renderInfo();
    }).catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();

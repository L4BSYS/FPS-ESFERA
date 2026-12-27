// js/39-quadrant-tiles.js — Piso 4×4 pintado por facción + marcador de reclamo por tile.
// Solo actúa en modo cuadrante (?quadrant=…): 34-host.js alimenta el control real
// y provee onClaim(tileIndex) para pedir la captura al servidor.
(function (global) {
  'use strict';

  var FALLBACK_COLORS = {
    peronia: 0xe0604a,
    chetoslovakia: 0x5b8ff5,
    franjaDegrassa: 0xe0b93f
  };
  var FACTION_LABELS = {
    peronia: 'Peronia',
    chetoslovakia: 'Chetoslovaquia',
    franjaDegrassa: 'Franja Degrassa'
  };
  var NEUTRAL_FILL = 0x596456;
  var WATER_FILL = 0x1b4f82;
  var NEUTRAL_MARKER = 0x8a98a5;
  var OWNER_OPACITY = 0.46;
  var NEUTRAL_OPACITY = 0.18;
  var HIGHLIGHT_COLOR = 0xffb300;

  var group = null;
  var floorCells = [];
  var markers = [];
  var highlight = null;
  var builtKey = '';
  var floorY = 0.137;
  var layout = null;
  var tileTypes = [];
  var tileEmblems = [];
  var sharedEmblemGeos = {};
  var ctx = {
    quadrantId: null,
    tile: 0,
    control: null,
    playerFaction: null,
    onClaim: null
  };

  function normalizeFaction(value) {
    if (value == null || value === '') return null;
    var raw = String(value).trim();
    if (FACTION_LABELS[raw]) return raw;
    try {
      if (global.LaGrietaTerritory && global.LaGrietaTerritory.normalizeFaction) {
        var tf = global.LaGrietaTerritory.normalizeFaction(raw);
        if (tf) return tf;
      }
    } catch (e) {}
    try {
      if (global.LaGrietaWorldMap && global.LaGrietaWorldMap.normalizeFaction) {
        var wf = global.LaGrietaWorldMap.normalizeFaction(raw);
        if (wf) return wf;
      }
    } catch (e2) {}
    var lower = raw.toLowerCase();
    if (FACTION_LABELS[lower]) return lower;
    if (lower === 'red') return 'peronia';
    if (lower === 'blue') return 'chetoslovakia';
    if (lower === 'yellow') return 'franjaDegrassa';
    return null;
  }

  function factionLabel(key) {
    return FACTION_LABELS[key] || 'neutral';
  }

  function colorHex(key) {
    if (!key) return NEUTRAL_MARKER;
    try {
      var F = global.LaGrietaFactions;
      if (F && typeof F.color === 'function') {
        var css = F.color(key, 'dark');
        if (css) {
          var m = /^#?([0-9a-f]{6})$/i.exec(String(css).trim());
          if (m) return parseInt(m[1], 16);
        }
      }
    } catch (e) {}
    return FALLBACK_COLORS[key] || NEUTRAL_MARKER;
  }

  function tileCenter(index) {
    if (!layout) return { x: 0, z: 0 };
    var tc = index % 4;
    var tr = Math.floor(index / 4);
    return {
      x: -layout.half + (tc + 0.5) * layout.cell,
      z: -layout.half + (tr + 0.5) * layout.cell
    };
  }

  function disposeObject(obj) {
    if (!obj) return;
    try {
      obj.traverse(function (o) {
        if (o.geometry && !o.geometry.__sharedEmblem && typeof o.geometry.dispose === 'function') o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) {
            o.material.forEach(function (m) { try { m.dispose(); } catch (e) {} });
          } else if (typeof o.material.dispose === 'function') {
            o.material.dispose();
          }
        }
      });
    } catch (e) {}
  }

  // ------------------------------------------------------------
  //  Biome emblems (small data-driven silhouettes, one per tile)
  // ------------------------------------------------------------
  function emblemGeo(kind) {
    if (sharedEmblemGeos[kind]) return sharedEmblemGeos[kind];
    var THREE = global.THREE;
    if (!THREE) return null;
    var g = {};
    if (kind === 'tree') {
      g.trunk = new THREE.CylinderGeometry(0.16, 0.22, 1.1, 6);
      g.crown = new THREE.ConeGeometry(1.15, 2.5, 7);
    } else if (kind === 'rock') {
      g.body = new THREE.DodecahedronGeometry(1.25, 0);
    } else if (kind === 'cactus') {
      g.body = new THREE.CylinderGeometry(0.3, 0.36, 2.4, 7);
      g.arm = new THREE.CylinderGeometry(0.15, 0.15, 0.95, 6);
    } else if (kind === 'water') {
      g.body = new THREE.CircleGeometry(2.1, 20);
    } else if (kind === 'city') {
      g.body = new THREE.BoxGeometry(1.8, 2.6, 1.8);
      g.roof = new THREE.BoxGeometry(2.2, 0.35, 2.2);
    } else if (kind === 'snow') {
      g.body = new THREE.OctahedronGeometry(1.1, 0);
    } else {
      g.body = new THREE.ConeGeometry(0.9, 1.5, 5);
    }
    Object.keys(g).forEach(function (k) { try { g[k].__sharedEmblem = true; } catch (e) {} });
    sharedEmblemGeos[kind] = g;
    return g;
  }

  function disposeEmblem(em) {
    if (!em) return;
    try {
      em.traverse(function (o) {
        if (o.material && typeof o.material.dispose === 'function') o.material.dispose();
      });
    } catch (e) {}
  }

  function buildTileEmblem(kind, color, accent) {
    var THREE = global.THREE;
    var geo = emblemGeo(kind);
    if (!THREE || !geo) return null;
    var em = new THREE.Group();
    em.name = 'BiomeEmblem';
    var mats = [];
    function mat(c, extra) {
      var m = new THREE.MeshStandardMaterial(Object.assign({
        color: c, roughness: 0.92, metalness: 0.02
      }, extra || {}));
      mats.push(m);
      return m;
    }
    function add(geometry, material, x, y, z) {
      var mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x || 0, y || 0, z || 0);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.raycast = function () {};
      em.add(mesh);
      return mesh;
    }
    var base = (typeof color === 'number') ? color : 0x7d9a52;
    var acc = (typeof accent === 'number') ? accent : 0x5f8a3f;
    if (kind === 'tree') {
      add(geo.trunk, mat(0x5a3d24), 0, 0.55, 0);
      add(geo.crown, mat(acc), 0, 1.75, 0);
    } else if (kind === 'rock') {
      add(geo.body, mat(acc, { roughness: 0.8 }), 0, 0.95, 0);
    } else if (kind === 'cactus') {
      add(geo.body, mat(acc), 0, 1.2, 0);
      var arm = add(geo.arm, mat(acc), 0.42, 1.4, 0);
      arm.rotation.z = -0.35;
    } else if (kind === 'water') {
      var plane = add(geo.body, mat(acc, { transparent: true, opacity: 0.6, side: THREE.DoubleSide, roughness: 0.25 }), 0, 0.03, 0);
      plane.rotation.x = -Math.PI / 2;
    } else if (kind === 'city') {
      add(geo.body, mat(base, { roughness: 0.7 }), 0, 1.3, 0);
      add(geo.roof, mat(acc), 0, 2.78, 0);
    } else if (kind === 'snow') {
      add(geo.body, mat(acc, { roughness: 0.5, emissive: acc, emissiveIntensity: 0.12 }), 0, 1.05, 0);
    } else {
      add(geo.body, mat(acc), 0, 0.75, 0);
    }
    em.userData.mats = mats;
    return em;
  }

  function applyTileTypesToLayer() {
    if (!group || !layout) return;
    for (var i = 0; i < 16; i++) {
      if (tileEmblems[i]) {
        try { group.remove(tileEmblems[i]); } catch (e) {}
        disposeEmblem(tileEmblems[i]);
        tileEmblems[i] = null;
      }
      var t = tileTypes[i];
      if (!t || !t.emblem) continue;
      var em = buildTileEmblem(t.emblem, t.color, t.accent);
      if (!em) continue;
      var c = tileCenter(i);
      em.position.set(c.x + layout.cell * 0.28, floorY, c.z + layout.cell * 0.28);
      em.name = 'QuadrantTileBiome_' + i;
      group.add(em);
      tileEmblems[i] = em;
    }
  }

  function setTileTypes(list) {
    tileTypes = Array.isArray(list) ? list.slice(0, 16) : [];
    if (group) {
      applyTileTypesToLayer();
      applyControl();
    }
  }

  function clear() {
    if (group) {
      try {
        if (typeof scene !== 'undefined' && scene && group.parent === scene) scene.remove(group);
      } catch (e) {}
      try {
        if (typeof collidableObjects !== 'undefined' && group) {
          var deadMeshes = [];
          group.traverse(function (o) { if (o && o.isMesh) deadMeshes.push(o); });
          for (var ci = collidableObjects.length - 1; ci >= 0; ci--) {
            if (deadMeshes.indexOf(collidableObjects[ci]) > -1) {
              collidableObjects.splice(ci, 1);
            }
          }
        }
      } catch (e) {}
      disposeObject(group);
    }
    group = null;
    floorCells = [];
    markers = [];
    tileEmblems = [];
    highlight = null;
    builtKey = '';
    layout = null;
  }

  function groundTopY() {
    var y = 0.125;
    try {
      if (typeof roomGround !== 'undefined' && roomGround && roomGround.collider && global.THREE) {
        var box = new global.THREE.Box3().setFromObject(roomGround.collider);
        if (box && isFinite(box.max.y)) y = box.max.y;
      }
    } catch (e) {}
    return y + 0.014;
  }

  function build(def, quadrantId) {
    var THREE = global.THREE;
    if (!THREE || typeof scene === 'undefined' || !scene) return false;
    var size = (def && def.size) || 160;
    var half = size / 2;
    var cell = size / 4;
    var gap = Math.max(0.5, cell * 0.022);
    floorY = groundTopY();
    layout = { size: size, half: half, cell: cell, gap: gap };
    builtKey = quadrantId + ':' + size;

    group = new THREE.Group();
    group.name = 'QuadrantTileLayer';
    group.userData.isQuadrantTileLayer = true;

    var floorGeo = new THREE.PlaneGeometry(cell - gap, cell - gap);
    for (var i = 0; i < 16; i++) {
      var c = tileCenter(i);
      // Iluminado (no básico): de noche el piso ya no brilla solo; la luz
      // viene del ambiente y de las fuentes de la capital.
      var mat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_FILL,
        transparent: true,
        opacity: NEUTRAL_OPACITY,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 0.95,
        metalness: 0
      });
      var mesh = new THREE.Mesh(floorGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(c.x, floorY, c.z);
      mesh.name = 'QuadrantTileFloor_' + i;
      mesh.renderOrder = 1;
      mesh.raycast = function () {};
      group.add(mesh);
      floorCells.push(mesh);

      // Marcador chico por tile: base + poste + cristal con color del dueño.
      var marker = new THREE.Group();
      marker.position.set(c.x, floorY, c.z);
      marker.name = 'QuadrantTileMarker_' + i;
      marker.isInteractable = true;
      marker.userData.isTileMarker = true;
      marker.userData.tileIndex = i;
      marker.userData.interactPrompt = 'Reclamar tile';
      marker.userData.interact = (function (idx) {
        return function () {
          if (typeof ctx.onClaim === 'function') ctx.onClaim(idx);
        };
      })(i);

      var baseMat = new THREE.MeshStandardMaterial({ color: 0x20261d, roughness: 0.9, metalness: 0.05 });
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.14, 10), baseMat);
      base.position.y = 0.07;
      base.castShadow = false;

      var poleMat = new THREE.MeshStandardMaterial({ color: 0x8a8f86, roughness: 0.45, metalness: 0.55 });
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.05, 6), poleMat);
      pole.position.y = 0.62;
      pole.castShadow = false;

      var crystalMat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_MARKER,
        emissive: NEUTRAL_MARKER,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.15
      });
      var crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), crystalMat);
      crystal.position.y = 1.33;
      crystal.castShadow = false;

      marker.add(base);
      marker.add(pole);
      marker.add(crystal);
      marker.userData.markerBase = base;
      marker.userData.markerPole = pole;
      marker.userData.markerCrystal = crystal;
      group.add(marker);
      markers.push(marker);
    }

    // Resaltado del tile actual: marco ámbar + velo suave.
    highlight = new THREE.Group();
    highlight.name = 'QuadrantTileHighlight';
    var hlFillMat = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_COLOR,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var hlFill = new THREE.Mesh(new THREE.PlaneGeometry(cell - gap, cell - gap), hlFillMat);
    hlFill.rotation.x = -Math.PI / 2;
    hlFill.position.y = 0.012;
    hlFill.renderOrder = 2;
    hlFill.raycast = function () {};
    highlight.add(hlFill);

    var bar = Math.max(0.35, cell * 0.018);
    var span = cell - gap;
    var hlMat = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_COLOR,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var edges = [
      { w: span, d: bar, x: 0, z: -(span - bar) / 2 },
      { w: span, d: bar, x: 0, z: (span - bar) / 2 },
      { w: bar, d: span - bar, x: -(span - bar) / 2, z: 0 },
      { w: bar, d: span - bar, x: (span - bar) / 2, z: 0 }
    ];
    edges.forEach(function (e4) {
      var edge = new THREE.Mesh(new THREE.PlaneGeometry(e4.w, e4.d), hlMat.clone());
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(e4.x, 0.018, e4.z);
      edge.renderOrder = 3;
      edge.raycast = function () {};
      highlight.add(edge);
    });
    group.add(highlight);

    applyTileTypesToLayer();
    scene.add(group);
    return true;
  }

  function worldMapRef() {
    return global.LaGrietaWorldMap || null;
  }

  function capitalOwnerOf(quadrantId) {
    if (!quadrantId) return null;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.capitalOwnerForQuadrant === 'function') {
        return normalizeFaction(wm.capitalOwnerForQuadrant(quadrantId));
      }
    } catch (e) {}
    return null;
  }

  function tileInPerimeter(quadrantId, index) {
    if (!quadrantId) return true;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.tileInPerimeter === 'function') {
        return !!wm.tileInPerimeter(quadrantId, index);
      }
    } catch (e) {}
    return true;
  }

  function quadrantInPerimeter(quadrantId) {
    if (!quadrantId) return false;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.quadrantInPerimeter === 'function') {
        return !!wm.quadrantInPerimeter(quadrantId);
      }
    } catch (e) {}
    return true;
  }

  function tileOwnerAt(index) {
    var qid = ctx.quadrantId;
    if (qid && !tileInPerimeter(qid, index)) return null;
    var cap = capitalOwnerOf(qid);
    if (cap) return cap;
    var control = ctx.control;
    var tiles = control && control.tiles;
    if (tiles && tiles[index]) {
      return normalizeFaction(tiles[index].f);
    }
    // Sin tiles reales no hay dueño: el control macro no siembra el piso.
    return null;
  }

  var highlightEnabled = false;
  function setHighlightEnabled(v) {
    highlightEnabled = !!v;
    updateHighlight();
  }

  function updateHighlight() {
    if (!highlight) return;
    if (!highlightEnabled) { highlight.visible = false; return; }
    var index = Number(ctx.tile);
    if (!isFinite(index) || index < 0 || index > 15 ||
        (ctx.quadrantId && !tileInPerimeter(ctx.quadrantId, index))) {
      highlight.visible = false;
      return;
    }
    var c = tileCenter(index);
    highlight.position.set(c.x, floorY, c.z);
    highlight.visible = true;
  }

  // Capital: el mini-tótem inactivo de cada tile pasa a ser una casita de la
  // facción (sin spawn ni interacción). Se crea una sola vez por marcador.
  function buildCapitalTileHouse(marker, factionKey, idx) {
    try {
      if (typeof createFactionHouse !== 'function') return null;
      var variant = (typeof houseVariantForFaction === 'function') ?
        houseVariantForFaction(factionKey) : null;
      if (!variant) return null;
      var house = createFactionHouse(variant);
      if (!house) return null;
      var cIdx = tileCenter(idx);
      house.scale.setScalar(0.85);
      house.rotation.y = Math.atan2(-cIdx.x, -cIdx.z);
      marker.add(house);
      marker.userData.capitalHouse = house;
      var fp = house.userData.footprint || { w: 6.4, d: 5.6, h: 4.4 };
      var col = new THREE.Mesh(
        new THREE.BoxGeometry(fp.w * 0.92, fp.h, fp.d * 0.92),
        new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 }));
      col.position.set(0, fp.h * 0.5, 0);
      col.userData.lookCollider = true;
      col.userData.solid = true;
      house.add(col);
      try {
        if (typeof collidableObjects !== 'undefined') collidableObjects.push(col);
      } catch (e) {}
      return house;
    } catch (e2) { return null; }
  }

  function applyControl() {
    var playerF = normalizeFaction(ctx.playerFaction);
    var capOwner = capitalOwnerOf(ctx.quadrantId);
    for (var i = 0; i < 16; i++) {
      var land = tileInPerimeter(ctx.quadrantId, i);
      var owner = land ? tileOwnerAt(i) : null;
      var cellMesh = floorCells[i];
      var ttype = tileTypes[i] || null;
      var biomeColor = (ttype && typeof ttype.color === 'number') ? ttype.color : NEUTRAL_FILL;
      if (cellMesh && cellMesh.material) {
        if (!land) {
          // Agua: borde del mundo explorado. Se representa como agua y no
          // siembra ni reclama nada (emblema y marcador ya están ocultos).
          cellMesh.material.color.setHex(WATER_FILL);
          cellMesh.material.opacity = 0.82;
        } else {
          cellMesh.material.color.setHex(owner ? colorHex(owner) : biomeColor);
          cellMesh.material.opacity = owner ? OWNER_OPACITY : (ttype ? 0.24 : NEUTRAL_OPACITY);
        }
      }
      var emblem = tileEmblems[i];
      if (emblem) emblem.visible = !!land;
      var marker = markers[i];
      if (!marker) continue;
      marker.visible = land;
      marker.isInteractable = land && !capOwner;
      try {
        var capHouse = marker.userData.capitalHouse || null;
        if (capOwner && land) {
          if (!capHouse) capHouse = buildCapitalTileHouse(marker, capOwner, i);
          if (capHouse) capHouse.visible = true;
          if (marker.userData.markerCrystal) marker.userData.markerCrystal.visible = false;
          if (marker.userData.markerPole) marker.userData.markerPole.visible = false;
          if (marker.userData.markerBase) marker.userData.markerBase.visible = false;
        } else if (capHouse) {
          capHouse.visible = false;
          if (marker.userData.markerCrystal) marker.userData.markerCrystal.visible = true;
          if (marker.userData.markerPole) marker.userData.markerPole.visible = true;
          if (marker.userData.markerBase) marker.userData.markerBase.visible = true;
        }
      } catch (eCapHouse) {}
      var crystal = marker.userData.markerCrystal;
      if (crystal && crystal.material) {
        var col = owner ? colorHex(owner) : NEUTRAL_MARKER;
        crystal.material.color.setHex(col);
        crystal.material.emissive.setHex(col);
        crystal.material.emissiveIntensity = owner ? 0.45 : 0.18;
      }
      marker.userData.tileOwner = owner;
      marker.userData.tileInPerimeter = land;
      if (!land) {
        marker.userData.interactPrompt = 'Fuera de Argenlandia';
      } else if (capOwner) {
        marker.userData.interactPrompt = 'Capital permanente de ' + factionLabel(capOwner);
      } else if (!playerF) {
        marker.userData.interactPrompt = owner
          ? 'Tile de ' + factionLabel(owner) + ' · elegí bando para reclamar'
          : 'Tile neutral · elegí bando para reclamar';
      } else if (owner === playerF) {
        marker.userData.interactPrompt = 'Tile de tu facción (' + factionLabel(playerF) + ')';
      } else {
        marker.userData.interactPrompt = 'Reclamar tile para ' + factionLabel(playerF) +
          (owner ? ' (hoy ' + factionLabel(owner) + ')' : ' (neutral)');
      }
    }
    updateHighlight();
  }

  function sync(opts) {
    opts = opts || {};
    if (opts.quadrantId != null && opts.quadrantId !== ctx.quadrantId) {
      tileTypes = [];
    }
    if (opts.quadrantId != null) ctx.quadrantId = opts.quadrantId;
    if (opts.tile != null) {
      var t = Number(opts.tile);
      if (isFinite(t)) ctx.tile = t;
    }
    if (opts.control !== undefined) ctx.control = opts.control;
    if (opts.playerFaction !== undefined) ctx.playerFaction = normalizeFaction(opts.playerFaction);
    if (typeof opts.onClaim === 'function') ctx.onClaim = opts.onClaim;

    if (!ctx.quadrantId || !global.__lagrietaQuadrantMode ||
        !quadrantInPerimeter(ctx.quadrantId)) {
      if (group) clear();
      return false;
    }
    var def = null;
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs) def = LEVEL.defs['mundo-1'] || null;
    } catch (e) {}
    if (!def || typeof scene === 'undefined' || !scene || !global.THREE) return false;

    var key = ctx.quadrantId + ':' + ((def && def.size) || 160);
    if (!group || builtKey !== key) {
      clear();
      if (!build(def, ctx.quadrantId)) return false;
    } else if (group.parent !== scene) {
      try { scene.add(group); } catch (e2) {}
    }
    applyControl();
    return true;
  }

  function setTile(tile) {
    var t = Number(tile);
    if (!isFinite(t)) return;
    ctx.tile = t;
    updateHighlight();
  }

  function refresh() {
    if (!group) return false;
    applyControl();
    return true;
  }

  global.LaGrietaQuadrantTiles = {
    sync: sync,
    setTile: setTile,
    setTileTypes: setTileTypes,
    setHighlightEnabled: setHighlightEnabled,
    getTileTypes: function () { return tileTypes.slice(); },
    refresh: refresh,
    clear: clear,
    getInteractables: function () {
      return markers;
    },
    getState: function () {
      var cap = capitalOwnerOf(ctx.quadrantId);
      return {
        quadrantId: ctx.quadrantId,
        tile: ctx.tile,
        hasLayer: !!group,
        markers: markers.length,
        capitalOwner: cap,
        claimableTiles: (function () {
          var out = [];
          if (!ctx.quadrantId || cap) return out;
          for (var i = 0; i < 16; i++) {
            if (tileInPerimeter(ctx.quadrantId, i)) out.push(i);
          }
          return out;
        })()
      };
    }
  };
})(window);

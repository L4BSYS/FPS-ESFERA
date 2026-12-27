// js/40-world-authoring.js — Authoring layer for Argenlandia base maps (admin only).
//
// Composability model:
//   1. TILE_TYPES  = small data-driven catalog of biome tiles (color + emblem + allowed props).
//   2. BIOMES      = groups of tile types (diversity from the same base blocks).
//   3. worldMaps/{quadrantId} = one Firestore doc per quadrant (public read, admin write)
//      with 16 tile types + the base objects snapshot (blocks/items/nodes/structures).
//   4. sync(quadrantId) paints tiles + applies base objects idempotently for everyone.
//   5. mountEditor(container) renders the admin paint/publish panel inside ESC > admin tools.
(function (global) {
  'use strict';

  var VERSION = 1;
  var TILES = 16;
  var DEFAULT_TYPE = 'pampa';
  var MAX_OBJECTS = 1400;
  var MAX_PER_KIND = {
    blocks: 800,
    items: 250,
    nodes: 150,
    benches: 24,
    containers: 20,
    stairs: 24,
    doors: 24,
    spawns: 24,
    statics: 120
  };

  // ------------------------------------------------------------
  //  Catalog: tiles are tiny records; props reference creator pick ids.
  // ------------------------------------------------------------
  var TILE_TYPES = {
    pampa: {
      id: 'pampa', label: 'Pampa', biome: 'pastizal',
      color: 0x7d9a52, accent: 0x5f8a3f, emblem: 'grass',
      props: ['block:wood', 'block:stone', 'node:wood', 'node:stone', 'item:food', 'prop:workbench']
    },
    litoral: {
      id: 'litoral', label: 'Litoral', biome: 'humedal',
      color: 0x4f8f6a, accent: 0x2f7a55, emblem: 'tree',
      props: ['block:wood', 'node:wood', 'item:food', 'struct:platform', 'struct:stairs']
    },
    monte: {
      id: 'monte', label: 'Monte', biome: 'espinal',
      color: 0x9a8b52, accent: 0x7a6a32, emblem: 'cactus',
      props: ['block:wood', 'block:stone', 'node:stone', 'item:food']
    },
    sierras: {
      id: 'sierras', label: 'Sierras', biome: 'sierra',
      color: 0x7c7f86, accent: 0xb0b4ba, emblem: 'rock',
      props: ['block:stone', 'block:metal', 'node:stone', 'node:metal', 'struct:cube', 'struct:wall']
    },
    patagonia: {
      id: 'patagonia', label: 'Patagonia', biome: 'estepa',
      color: 0x8a8f7a, accent: 0xc9c1a0, emblem: 'snow',
      props: ['block:stone', 'block:metal', 'node:stone', 'node:metal', 'struct:wall']
    },
    puna: {
      id: 'puna', label: 'Puna', biome: 'altiplano',
      color: 0xa8794f, accent: 0xd1a36a, emblem: 'rock',
      props: ['block:stone', 'block:metal', 'node:metal', 'struct:cube']
    },
    delta: {
      id: 'delta', label: 'Delta', biome: 'humedal',
      color: 0x3f7f86, accent: 0x6fb7bd, emblem: 'water',
      props: ['block:wood', 'node:wood', 'item:food', 'struct:platform', 'struct:stairs']
    },
    conurbano: {
      id: 'conurbano', label: 'Conurbano', biome: 'urbano',
      color: 0x6f6f73, accent: 0x9a9aa0, emblem: 'city',
      props: ['block:stone', 'block:metal', 'item:pistol', 'item:pistolAmmo', 'struct:wall', 'struct:cube']
    },
    capital: {
      id: 'capital', label: 'Capital', biome: 'urbano',
      color: 0x8a7a5f, accent: 0xd9b45a, emblem: 'city',
      props: ['block:stone', 'block:metal', 'prop:workbench', 'item:key_golden', 'struct:wall']
    },
    selva: {
      id: 'selva', label: 'Selva', biome: 'selva',
      color: 0x2f6b35, accent: 0x4f9a55, emblem: 'tree',
      props: ['block:wood', 'node:wood', 'item:food', 'struct:platform', 'struct:stairs']
    },
    chaco: {
      id: 'chaco', label: 'Chaco', biome: 'chaqueno',
      color: 0x8a7a45, accent: 0x6b5f33, emblem: 'cactus',
      props: ['block:wood', 'block:stone', 'node:wood', 'item:food']
    },
    andes: {
      id: 'andes', label: 'Cordillera', biome: 'cordillera',
      color: 0x7c7f86, accent: 0xe8ecf2, emblem: 'snow',
      props: ['block:stone', 'block:metal', 'node:stone', 'node:metal', 'struct:wall']
    },
    malvinas: {
      id: 'malvinas', label: 'Malvinas', biome: 'oceanica',
      color: 0x6b7a5e, accent: 0x8a9a7a, emblem: 'water',
      props: ['block:stone', 'node:stone', 'item:food']
    }
  };

  var BIOMES = {
    pastizal: { label: 'Pastizal', types: ['pampa'] },
    humedal: { label: 'Humedal', types: ['litoral', 'delta'] },
    espinal: { label: 'Espinal', types: ['monte'] },
    sierra: { label: 'Sierra', types: ['sierras'] },
    estepa: { label: 'Estepa', types: ['patagonia'] },
    altiplano: { label: 'Altiplano', types: ['puna'] },
    urbano: { label: 'Urbano', types: ['conurbano', 'capital'] },
    selva: { label: 'Selva', types: ['selva'] },
    chaqueno: { label: 'Chaqueño', types: ['chaco'] },
    cordillera: { label: 'Cordillera', types: ['andes'] },
    oceanica: { label: 'Oceánica', types: ['malvinas'] }
  };

  function resolveType(id) {
    if (id && TILE_TYPES[id]) return TILE_TYPES[id];
    if (id && BIOMES[id] && BIOMES[id].types.length) return TILE_TYPES[BIOMES[id].types[0]];
    return TILE_TYPES[DEFAULT_TYPE];
  }

  // Sin dato publicado, el tile ausente se siembra desde el bioma real
  // aproximado por lat/lon (worldMap.biomeForQuadrantTile); lo publicado
  // por admin manda siempre.
  function normalizeTiles(raw, qid) {
    var src = Array.isArray(raw) ? raw : [];
    var out = [];
    var wm = null;
    try { wm = global.LaGrietaWorldMap || null; } catch (e) {}
    for (var i = 0; i < TILES; i++) {
      var v = src[i];
      var hasRaw = !!(v && (typeof v === 'string' || v.t || v.type || v.biome));
      if (v && typeof v === 'object') v = v.t || v.type || v.biome;
      if (!hasRaw && qid && wm && typeof wm.biomeForQuadrantTile === 'function') {
        try { v = wm.biomeForQuadrantTile(qid, i) || v; } catch (e2) {}
      }
      out.push(resolveType(v).id);
    }
    return out;
  }

  // ------------------------------------------------------------
  //  State + Firestore access (one doc read per quadrant, cached in memory)
  // ------------------------------------------------------------
  var cache = Object.create(null);       // qid -> normalized doc | null
  var loaded = Object.create(null);      // qid -> bool
  var loading = Object.create(null);     // qid -> Promise
  var lastFail = Object.create(null);    // qid -> timestamp (retry throttle)
  var applied = Object.create(null);     // qid -> { revision, refs: [] }
  var editor = {
    mounted: false,
    host: null,
    grid: null,
    select: null,
    status: null,
    qidLabel: null,
    buttons: [],
    selected: 0,
    tiles: normalizeTiles(null),
    dirty: false,
    qid: null
  };

  function currentQuadrant() {
    try {
      if (global.__lagrietaQuadrantMode === true && global.__lagrietaQuadrantId) {
        return String(global.__lagrietaQuadrantId);
      }
      var p = new URLSearchParams(global.location.search).get('quadrant');
      if (p) return p;
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.quadrantId) return String(LEVEL.quadrantId);
    } catch (e) {}
    return null;
  }

  function firestore() {
    try {
      if (global.firebase && typeof global.firebase.firestore === 'function') {
        return global.firebase.firestore();
      }
    } catch (e) {}
    return null;
  }

  function mapRef(qid) {
    var db = firestore();
    if (!db) return null;
    return db.collection('worldMaps').doc(qid);
  }

  function normalizeDoc(data, qid) {
    data = data || {};
    var objects = (data.objects && typeof data.objects === 'object') ? data.objects : {};
    var rev = Number(data.revision) || 0;
    if (!rev && data.updatedAt) {
      try { rev = data.updatedAt.toMillis ? data.updatedAt.toMillis() : Number(data.updatedAt) || 0; } catch (e) {}
    }
    return {
      v: Number(data.v) || VERSION,
      quadrantId: qid,
      defaultType: resolveType(data.defaultType).id,
      tiles: normalizeTiles(data.tiles, qid),
      objects: objects,
      revision: rev,
      updatedAt: data.updatedAt || null,
      updatedBy: data.updatedBy || null,
      updatedByName: data.updatedByName || null
    };
  }

  function fetchMap(qid, force) {
    if (!qid) return Promise.resolve(null);
    if (!force && loaded[qid]) return Promise.resolve(cache[qid]);
    if (!force && loading[qid]) return loading[qid];
    if (!force && lastFail[qid] && (Date.now() - lastFail[qid] < 15000)) return Promise.resolve(null);
    var ref = mapRef(qid);
    if (!ref) return Promise.resolve(null);
    loading[qid] = ref.get().then(function (snap) {
      delete loading[qid];
      delete lastFail[qid];
      loaded[qid] = true;
      if (!snap || !snap.exists) {
        cache[qid] = null;
        return null;
      }
      cache[qid] = normalizeDoc(snap.data(), qid);
      return cache[qid];
    }).catch(function () {
      delete loading[qid];
      loaded[qid] = false;
      lastFail[qid] = Date.now();
      cache[qid] = null;
      return null;
    });
    return loading[qid];
  }

  // ------------------------------------------------------------
  //  Tile painting (delegates visuals to 39-quadrant-tiles.js)
  // ------------------------------------------------------------
  function resolvedTiles(tiles) {
    var out = [];
    for (var i = 0; i < TILES; i++) {
      var t = resolveType(tiles && tiles[i]);
      out.push({ id: t.id, label: t.label, color: t.color, accent: t.accent, emblem: t.emblem });
    }
    return out;
  }

  function applyTiles(qid, doc) {
    var layer = global.LaGrietaQuadrantTiles;
    if (!layer || typeof layer.setTileTypes !== 'function') return false;
    var tiles;
    if (editor.dirty && editor.qid === qid) {
      tiles = normalizeTiles(editor.tiles);
    } else {
      tiles = doc ? normalizeTiles(doc.tiles, qid) : normalizeTiles(null, qid);
      if (!doc && editor.qid === qid && !editor.dirty) tiles = normalizeTiles(editor.tiles);
    }
    try {
      layer.setTileTypes(resolvedTiles(tiles));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ------------------------------------------------------------
  //  Base objects: compose on top of the quadrant without clearing it.
  // ------------------------------------------------------------
  function sceneRef() {
    try { if (typeof scene !== 'undefined' && scene) return scene; } catch (e) {}
    return null;
  }

  function refsAlive(refs) {
    if (!refs || !refs.length) return false;
    var sc = sceneRef();
    if (!sc) return false;
    function attached(o) {
      var p = o;
      for (var d = 0; p && d < 6; d++) {
        if (p === sc) return true;
        p = p.parent;
      }
      return false;
    }
    for (var i = 0; i < refs.length; i++) {
      var r = refs[i];
      if (r && r.obj && attached(r.obj)) return true;
    }
    return false;
  }

  function markRef(kind, obj, refs, extra) {
    if (!obj) return null;
    try {
      obj.userData = obj.userData || {};
      obj.userData.baseMap = true;
    } catch (e) {}
    if (refs) refs.push({ kind: kind, obj: obj, ref: extra || null });
    return obj;
  }

  function spliceRef(arr, item) {
    if (!arr || !item) return;
    var i = arr.indexOf(item);
    if (i > -1) arr.splice(i, 1);
  }

  function removeColliders(obj) {
    if (!obj || typeof collidableObjects === 'undefined' || !collidableObjects) return;
    for (var i = collidableObjects.length - 1; i >= 0; i--) {
      var c = collidableObjects[i];
      if (!c) continue;
      if (c === obj) { collidableObjects.splice(i, 1); continue; }
      var p = c.parent;
      for (var d = 0; p && d < 4; d++) {
        if (p === obj) { collidableObjects.splice(i, 1); break; }
        p = p.parent;
      }
    }
  }

  function removeSceneObj(o) {
    var sc = sceneRef();
    if (!sc || !o) return;
    try {
      if (o.parent === sc) sc.remove(o);
      else if (o.parent) o.parent.remove(o);
    } catch (e) {}
  }

  function clearApplied(qid) {
    var state = applied[qid];
    if (!state || !state.refs || !state.refs.length) return;
    state.refs.forEach(function (r) {
      if (!r || !r.obj) return;
      var o = r.obj;
      try {
        if (r.kind === 'block') {
          if (typeof placedBlocks !== 'undefined' && placedBlocks) spliceRef(placedBlocks, o);
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'item') {
          if (typeof worldItems !== 'undefined' && worldItems) spliceRef(worldItems, o);
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'node') {
          if (typeof resourceNodes !== 'undefined' && resourceNodes) spliceRef(resourceNodes, o);
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'bench') {
          if (typeof destroyBench === 'function') destroyBench(r.ref || o, true);
          else removeSceneObj(o);
        } else if (r.kind === 'static') {
          if (typeof placedStatics !== 'undefined' && placedStatics) {
            for (var si = placedStatics.length - 1; si >= 0; si--) {
              if (placedStatics[si] && placedStatics[si].mesh === o) placedStatics.splice(si, 1);
            }
          }
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'stairs') {
          if (typeof placedStairs !== 'undefined' && placedStairs) spliceRef(placedStairs, o);
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'door') {
          if (typeof placedDoors !== 'undefined' && placedDoors) spliceRef(placedDoors, o);
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'container') {
          if (typeof worldContainers !== 'undefined' && worldContainers) {
            for (var wi = worldContainers.length - 1; wi >= 0; wi--) {
              if (worldContainers[wi] && worldContainers[wi].mesh === o) worldContainers.splice(wi, 1);
            }
          }
          removeSceneObj(o);
          removeColliders(o);
        } else if (r.kind === 'spawn') {
          if (typeof enemySpawns !== 'undefined' && enemySpawns) {
            for (var ei = enemySpawns.length - 1; ei >= 0; ei--) {
              if (enemySpawns[ei] && enemySpawns[ei].marker === o) enemySpawns.splice(ei, 1);
            }
          }
          removeSceneObj(o);
        }
      } catch (e) {}
    });
    state.refs = [];
    state.revision = 0;
    try { if (typeof updateSpatialPartition === 'function') updateSpatialPartition(); } catch (e) {}
  }

  function normalizeObjects(raw) {
    raw = raw || {};
    var out = {};
    Object.keys(MAX_PER_KIND).forEach(function (k) {
      var arr = Array.isArray(raw[k]) ? raw[k] : [];
      out[k] = arr.slice(0, MAX_PER_KIND[k]);
    });
    return out;
  }

  function compactSnapshot(snap) {
    snap = snap || {};
    var out = {};
    var total = 0;
    Object.keys(MAX_PER_KIND).forEach(function (k) {
      var arr = Array.isArray(snap[k]) ? snap[k] : [];
      var cut = arr.slice(0, MAX_PER_KIND[k]);
      out[k] = cut;
      total += cut.length;
    });
    return { objects: out, total: total };
  }

  function applyObjects(qid, doc, force) {
    if (!doc || !doc.objects) return 0;
    var state = applied[qid] || (applied[qid] = { revision: 0, refs: [] });
    if (!force && state.revision === doc.revision && refsAlive(state.refs)) return state.refs.length;
    if (state.refs && state.refs.length) clearApplied(qid);

    var objects = normalizeObjects(doc.objects);
    var total = 0;
    Object.keys(objects).forEach(function (k) { total += objects[k].length; });
    if (!total) {
      state.revision = doc.revision;
      state.refs = [];
      return 0;
    }

    var THREE = global.THREE;
    if (!THREE || !sceneRef()) return 0;
    var refs = [];
    var onlineWasApplying = false;
    try {
      if (typeof ONLINE !== 'undefined' && ONLINE) {
        onlineWasApplying = !!ONLINE.applyingWorld;
        ONLINE.applyingWorld = true;
      }
    } catch (eOA) {}
    var V3 = function (d, fallbackY) {
      return new THREE.Vector3(Number(d.x) || 0, (typeof d.y === 'number' ? d.y : (fallbackY || 0)), Number(d.z) || 0);
    };
    var guard = function (fn) { try { fn(); } catch (e) {} };

    // Blocks
    (objects.blocks || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.y !== 'number' || typeof d.z !== 'number') return;
      if (typeof rebuildBlock !== 'function') return;
      var b = rebuildBlock(d.t || d.type || 'wood', d.x, d.y, d.z, d.r || 0);
      if (b) markRef('block', b, refs);
    });

    // Ground items
    (objects.items || []).forEach(function (d) {
      if (!d || !d.k || typeof d.x !== 'number' || typeof d.y !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeWorldItem !== 'function') return;
      var item = placeWorldItem(d.k, V3(d, 0.6));
      if (!item) return;
      if (d.a) { try { item.userData.autoResource = true; } catch (e) {} }
      if (d.iid) {
        item.iid = d.iid;
        try { item.userData.iid = d.iid; } catch (e) {}
      }
      markRef('item', item, refs);
    });

    // Resource nodes
    (objects.nodes || []).forEach(function (d) {
      if (!d || !d.k || typeof d.x !== 'number' || typeof d.y !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeResourceNode !== 'function') return;
      var node = placeResourceNode(d.k, V3(d, 0.5));
      if (!node) return;
      if (d.a) { try { node.userData.autoResource = true; } catch (e) {} }
      if (d.nid) {
        node.nid = d.nid;
        try { node.userData.nid = d.nid; } catch (e) {}
      }
      markRef('node', node, refs);
    });

    // Workbenches
    (objects.benches || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeWorkbench !== 'function') return;
      var pos = new THREE.Vector3(d.x, typeof d.y === 'number' ? d.y : 0, d.z);
      var wb = placeWorkbench(pos, { remote: true, ownerUid: d.owner || null });
      if (!wb || !wb.mesh) return;
      if (typeof d.hp === 'number') {
        guard(function () {
          wb.hp = Math.max(1, Math.min(wb.maxHp, d.hp));
          if (typeof updateBenchBar === 'function') updateBenchBar(wb);
        });
      }
      if (d.bench && typeof applyBenchUpgradeData === 'function') {
        guard(function () { applyBenchUpgradeData(wb, d.bench); });
      }
      markRef('bench', wb.mesh, refs, wb);
    });

    // Static props (platforms, cubes, walls)
    (objects.statics || []).forEach(function (d) {
      if (!d || !d.k || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeStaticBox !== 'function') return;
      var dims = (d.w && d.h && d.d) ? { w: d.w, h: d.h, d: d.d } : null;
      var mesh = placeStaticBox(d.k, V3(d, 1), d.rot || 0, dims, d.color);
      if (mesh) markRef('static', mesh, refs);
    });

    // Stairs + doors
    (objects.stairs || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeStairs !== 'function') return;
      var gr = placeStairs(V3(d, 0.5), d.rot || 0);
      if (gr) markRef('stairs', gr, refs);
    });
    (objects.doors || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeDoor !== 'function') return;
      var door = placeDoor(V3(d, 2), d.rot || 0);
      if (!door) return;
      if (d.did) {
        door.did = d.did;
        guard(function () { door.userData.did = d.did; });
      }
      if (typeof d.locked === 'boolean') guard(function () { door.userData.locked = d.locked; });
      markRef('door', door, refs);
    });

    // Containers
    (objects.containers || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof placeWorldContainer !== 'function') return;
      guard(function () {
        var ref = placeWorldContainer({
          mode: d.mode === 'dispenser' ? 'dispenser' : 'storage',
          x: d.x, z: d.z, y: (typeof d.y === 'number' ? d.y : 0), rotY: d.rot || 0,
          label: d.label || undefined,
          cooldown: d.cooldown,
          slots: Array.isArray(d.slots) ? d.slots.length : 12,
          seed: Array.isArray(d.slots) ? d.slots : null,
          stock: d.stock || null,
          cid: d.cid || null
        });
        if (ref && ref.mesh) markRef('container', ref.mesh, refs, ref);
        else if (ref && ref.isObject3D) markRef('container', ref, refs, ref);
      });
    });

    // Enemy spawns (markers hidden unless creator mode)
    (objects.spawns || []).forEach(function (d) {
      if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
      if (typeof addEnemySpawn !== 'function') return;
      var sp = addEnemySpawn(d.x, d.z, true, d.faction || null);
      if (sp && sp.marker) markRef('spawn', sp.marker, refs, sp);
    });

    try {
      if (typeof ONLINE !== 'undefined' && ONLINE) ONLINE.applyingWorld = onlineWasApplying;
    } catch (eOR) {}
    state.revision = doc.revision;
    state.refs = refs;
    try {
      if (typeof updateSpatialPartition === 'function') updateSpatialPartition();
    } catch (e) {}
    return refs.length;
  }

  // Marks every object currently in the scene as part of the published base map
  // (used after publish so a later reload can cleanly remove/reapply them).
  function tagSceneObjects() {
    var refs = [];
    try {
      if (typeof placedBlocks !== 'undefined' && placedBlocks) {
        placedBlocks.forEach(function (o) { markRef('block', o, refs); });
      }
      if (typeof worldItems !== 'undefined' && worldItems) {
        worldItems.forEach(function (o) { markRef('item', o, refs); });
      }
      if (typeof resourceNodes !== 'undefined' && resourceNodes) {
        resourceNodes.forEach(function (o) { markRef('node', o, refs); });
      }
      if (typeof workbenches !== 'undefined' && workbenches) {
        workbenches.forEach(function (w) { if (w && w.mesh) markRef('bench', w.mesh, refs, w); });
      }
      if (typeof placedStatics !== 'undefined' && placedStatics) {
        placedStatics.forEach(function (x) { if (x && x.mesh) markRef('static', x.mesh, refs); });
      }
      if (typeof placedStairs !== 'undefined' && placedStairs) {
        placedStairs.forEach(function (g) { markRef('stairs', g, refs); });
      }
      if (typeof placedDoors !== 'undefined' && placedDoors) {
        placedDoors.forEach(function (d) { markRef('door', d, refs); });
      }
      if (typeof worldContainers !== 'undefined' && worldContainers) {
        worldContainers.forEach(function (c) { if (c && c.mesh) markRef('container', c.mesh, refs, c); });
      }
      if (typeof enemySpawns !== 'undefined' && enemySpawns) {
        enemySpawns.forEach(function (sp) { if (sp && sp.marker) markRef('spawn', sp.marker, refs, sp); });
      }
    } catch (e) {}
    return refs;
  }

  // ------------------------------------------------------------
  //  Public sync: safe to call on boot, rebuild, travel and control refresh
  // ------------------------------------------------------------
  function sync(qid, opts) {
    opts = opts || {};
    qid = qid || currentQuadrant();
    if (!qid) return false;
    if (editor.qid !== qid) {
      editor.qid = qid;
      editor.dirty = false;
    }
    if (loaded[qid]) {
      var doc = cache[qid];
      applyTiles(qid, doc);
      if (doc) {
        try { applyObjects(qid, doc, !!opts.forceObjects); } catch (e) {}
      }
      if (!editor.dirty) {
        editor.tiles = doc ? normalizeTiles(doc.tiles, qid) : normalizeTiles(null, qid);
      }
      refreshEditor();
      return true;
    }
    // First sync before the network answers: paint the default biome now.
    if (!editor.dirty) {
      editor.tiles = normalizeTiles(null, qid);
      applyTiles(qid, null);
      refreshEditor();
    }
    fetchMap(qid).then(function (doc) {
      if (currentQuadrant() !== qid) return;
      applyTiles(qid, doc);
      if (doc) {
        try { applyObjects(qid, doc, false); } catch (e) {}
      }
      if (!editor.dirty) {
        editor.tiles = doc ? normalizeTiles(doc.tiles, qid) : normalizeTiles(null, qid);
      }
      refreshEditor();
    });
    return true;
  }

  function reload(qid) {
    qid = qid || currentQuadrant();
    if (!qid) return Promise.resolve(null);
    loaded[qid] = false;
    loading[qid] = null;
    editor.dirty = false;
    return fetchMap(qid, true).then(function (doc) {
      applyTiles(qid, doc);
      if (doc) { try { applyObjects(qid, doc, true); } catch (e) {} }
      else { try { clearApplied(qid); } catch (eC) {} }
      editor.tiles = doc ? normalizeTiles(doc.tiles, qid) : normalizeTiles(null, qid);
      refreshEditor();
      return doc;
    });
  }

  // ------------------------------------------------------------
  //  Publish (admin write): snapshot current scene into worldMaps/{qid}
  // ------------------------------------------------------------
  function publish(opts) {
    opts = opts || {};
    var qid = opts.quadrantId || currentQuadrant();
    if (!qid) return Promise.reject(new Error('Abrí un cuadrante (?quadrant=…) para publicar su mapa base.'));
    try {
      if (typeof global.fpsIsToolsAdmin === 'function' && !global.fpsIsToolsAdmin()) {
        return Promise.reject(new Error('Solo un administrador puede publicar el mapa base.'));
      }
    } catch (e) {}
    var db = firestore();
    var ref = mapRef(qid);
    if (!db || !ref) return Promise.reject(new Error('Firebase no está disponible.'));
    var user = null;
    try { user = global.firebase.auth().currentUser; } catch (e2) { user = null; }
    if (!user || !user.uid) return Promise.reject(new Error('Ingresá con una cuenta admin para publicar.'));
    var snap = opts.objects || (typeof snapshotScene === 'function' ? snapshotScene() : {});
    for (var k in MAX_PER_KIND) {
      if (Object.prototype.hasOwnProperty.call(MAX_PER_KIND, k)) {
        var len = Array.isArray(snap[k]) ? snap[k].length : 0;
        if (len > MAX_PER_KIND[k]) {
          return Promise.reject(new Error('Demasiados objetos de tipo ' + k + ' (' + len + '/' + MAX_PER_KIND[k] + ').'));
        }
      }
    }
    var packed = compactSnapshot(snap);
    if (packed.total > MAX_OBJECTS) {
      return Promise.reject(new Error('Mapa base demasiado grande (' + packed.total + '/' + MAX_OBJECTS + ').'));
    }
    var tiles = normalizeTiles(editor.qid === qid && editor.dirty ? editor.tiles : (cache[qid] ? cache[qid].tiles : editor.tiles));
    var revision = Date.now();
    var data = {
      v: VERSION,
      quadrantId: qid,
      defaultType: DEFAULT_TYPE,
      tiles: tiles,
      objects: packed.objects,
      counts: {
        blocks: packed.objects.blocks.length,
        items: packed.objects.items.length,
        nodes: packed.objects.nodes.length,
        benches: packed.objects.benches.length,
        statics: packed.objects.statics.length,
        stairs: packed.objects.stairs.length,
        doors: packed.objects.doors.length,
        spawns: packed.objects.spawns.length,
        containers: packed.objects.containers.length,
        total: packed.total
      },
      revision: revision,
      updatedAt: global.firebase.firestore.FieldValue.serverTimestamp(),
      updatedBy: user.uid,
      updatedByName: user.displayName || (user.email ? String(user.email).split('@')[0] : 'admin')
    };
    return ref.set(data).then(function () {
      var doc = normalizeDoc(data, qid);
      cache[qid] = doc;
      loaded[qid] = true;
      editor.dirty = false;
      editor.tiles = tiles;
      applied[qid] = { revision: revision, refs: tagSceneObjects() };
      applyTiles(qid, doc);
      refreshEditor();
      return { doc: doc, counts: data.counts };
    });
  }

  // ------------------------------------------------------------
  //  Admin editor UI (mounted inside ESC > Herramientas (admin))
  // ------------------------------------------------------------
  function labelFor(id) { return resolveType(id).label; }

  function hexCss(hex) {
    try { return '#' + ('000000' + Number(hex).toString(16)).slice(-6); } catch (e) { return '#555'; }
  }

  function setStatus(text, tone) {
    if (!editor.status) return;
    editor.status.textContent = text || '';
    editor.status.style.color = tone === 'err' ? '#ff8a7a' : (tone === 'ok' ? '#8fe3a1' : '');
  }

  function previewTiles() {
    var qid = currentQuadrant() || editor.qid;
    if (!qid) return;
    editor.qid = qid;
    applyTiles(qid, cache[qid] || null);
  }

  function refreshEditor() {
    if (!editor.mounted) return;
    var qid = currentQuadrant() || editor.qid;
    if (editor.qidLabel) editor.qidLabel.textContent = qid || 'sin cuadrante';
    if (editor.grid) {
      var sel = editor.select ? editor.select.value : editor.tiles[editor.selected];
      editor.buttons.forEach(function (b, i) {
        var t = resolveType(editor.tiles[i]);
        var active = i === editor.selected;
        b.textContent = (active ? '▣ ' : '') + t.label.slice(0, 4);
        b.title = 'Tile ' + i + ' · ' + t.label + ' (' + (BIOMES[t.biome] ? BIOMES[t.biome].label : t.biome) + ')';
        b.style.background = hexCss(t.color);
        b.style.color = '#0d110c';
        b.style.outline = active ? '2px solid #ffb300' : '1px solid rgba(0,0,0,.5)';
        b.style.fontWeight = active ? '700' : '600';
        b.dataset.type = t.id;
      });
      if (editor.select) editor.select.value = resolveType(editor.tiles[editor.selected]).id;
    }
    if (editor.saveBtn) editor.saveBtn.disabled = !qid;
  }

  function selectTile(index) {
    editor.selected = Math.max(0, Math.min(TILES - 1, Number(index) || 0));
    refreshEditor();
  }

  function setTileType(index, typeId) {
    var id = resolveType(typeId).id;
    editor.tiles[index] = id;
    editor.dirty = true;
    previewTiles();
    refreshEditor();
  }

  function mountEditor(container) {
    if (!container || editor.mounted) return;
    editor.mounted = true;
    editor.host = container;

    var box = document.createElement('div');
    box.className = 'rg-world-authoring';
    box.style.cssText = 'margin-top:12px;padding:10px;border:1px solid rgba(255,179,0,.35);border-radius:6px;background:rgba(15,22,14,.55)';

    var head = document.createElement('div');
    head.className = 'rg-h';
    head.style.marginTop = '0';
    head.textContent = 'Mapa base · cuadrante ';
    var qidSpan = document.createElement('span');
    qidSpan.id = 'waQid';
    qidSpan.style.color = '#ffb300';
    head.appendChild(qidSpan);
    editor.qidLabel = qidSpan;
    box.appendChild(head);

    var hint = document.createElement('div');
    hint.className = 'rg-hint';
    hint.style.marginBottom = '6px';
    hint.innerHTML = 'Elegí un tile de la grilla 4×4, asignale un <b>bioma/tile type</b> y publicá. ' +
      'Los objetos que pongas en modo creador (bloques, items, nodos, estáticos, puertas) se guardan como mapa base.';
    box.appendChild(hint);

    var grid = document.createElement('div');
    grid.id = 'waTileGrid';
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:5px;max-width:280px;margin:6px 0';
    editor.buttons = [];
    for (var i = 0; i < TILES; i++) {
      (function (idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'rg-btn rg-btn-small';
        b.style.cssText = 'height:34px;padding:2px;font-size:10px;border-radius:4px;overflow:hidden';
        b.addEventListener('click', function () { selectTile(idx); });
        grid.appendChild(b);
        editor.buttons.push(b);
      })(i);
    }
    editor.grid = grid;
    box.appendChild(grid);

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px';
    var sel = document.createElement('select');
    sel.className = 'rg-select';
    sel.id = 'waTileType';
    sel.style.cssText = 'min-width:130px';
    Object.keys(TILE_TYPES).forEach(function (id) {
      var t = TILE_TYPES[id];
      var opt = document.createElement('option');
      opt.value = id;
      opt.textContent = t.label + ' · ' + (BIOMES[t.biome] ? BIOMES[t.biome].label : t.biome);
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { setTileType(editor.selected, sel.value); });
    editor.select = sel;
    row.appendChild(sel);

    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'rg-btn rg-btn-small';
    allBtn.textContent = 'Aplicar a los 16';
    allBtn.addEventListener('click', function () {
      var id = resolveType(sel.value).id;
      for (var k = 0; k < TILES; k++) editor.tiles[k] = id;
      editor.dirty = true;
      previewTiles();
      refreshEditor();
      setStatus('Bioma aplicado a todo el sector (sin publicar).');
    });
    row.appendChild(allBtn);
    box.appendChild(row);

    var legend = document.createElement('div');
    legend.className = 'rg-hint';
    legend.style.cssText = 'margin-top:4px;font-size:10px;opacity:.85';
    legend.textContent = 'Props sugeridos: ' + Object.keys(TILE_TYPES).map(function (id) {
      return labelFor(id) + ' = ' + TILE_TYPES[id].props.slice(0, 3).join(', ');
    }).join(' · ');
    box.appendChild(legend);

    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px';
    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
    saveBtn.textContent = '💾 Guardar mapa base en servidor';
    saveBtn.addEventListener('click', function () {
      setStatus('Guardando mapa base…');
      saveBtn.disabled = true;
      publish().then(function (res) {
        saveBtn.disabled = false;
        setStatus('Publicado en servidor · ' + res.counts.total + ' objetos · ' + res.counts.blocks + ' bloques', 'ok');
      }).catch(function (e) {
        saveBtn.disabled = false;
        setStatus('No se pudo guardar: ' + ((e && e.message) || e), 'err');
      });
    });
    editor.saveBtn = saveBtn;
    actions.appendChild(saveBtn);

    var reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'rg-btn rg-btn-small';
    reloadBtn.textContent = '↻ Recargar del servidor';
    reloadBtn.addEventListener('click', function () {
      setStatus('Recargando…');
      reload().then(function (doc) {
        if (!doc) { setStatus('No hay mapa base publicado para este cuadrante.'); return; }
        setStatus('Mapa base cargado (' + (doc.objects.blocks || []).length + ' bloques).', 'ok');
      });
    });
    actions.appendChild(reloadBtn);
    box.appendChild(actions);

    var status = document.createElement('div');
    status.className = 'rg-hint';
    status.id = 'waStatus';
    status.style.marginTop = '4px';
    editor.status = status;
    box.appendChild(status);

    container.appendChild(box);
    refreshEditor();
  }

  // Load once on boot if we are inside a quadrant, even before 34-host sync.
  try {
    if (currentQuadrant()) {
      fetchMap(currentQuadrant()).then(function (doc) {
        if (!doc) return;
        if (!editor.dirty) editor.tiles = normalizeTiles(doc.tiles, currentQuadrant());
        refreshEditor();
      });
    }
  } catch (e) {}

  global.LaGrietaWorldAuthoring = {
    version: VERSION,
    catalog: function () { return { types: TILE_TYPES, biomes: BIOMES, defaultType: DEFAULT_TYPE }; },
    resolveType: resolveType,
    propsForType: function (id) { return resolveType(id).props.slice(); },
    currentQuadrant: currentQuadrant,
    sync: sync,
    reload: reload,
    publish: publish,
    mountEditor: mountEditor,
    getMap: function (qid) { return cache[qid || currentQuadrant()] || null; },
    getTiles: function (qid) {
      var id = qid || currentQuadrant();
      var doc = cache[id];
      return doc ? normalizeTiles(doc.tiles, id) : normalizeTiles(null, id);
    },
    setTileType: setTileType,
    selectTile: selectTile,
    clearCache: function (qid) {
      if (qid) { loaded[qid] = false; cache[qid] = null; applied[qid] = null; }
    }
  };
})(window);

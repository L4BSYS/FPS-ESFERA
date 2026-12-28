// engine/ai/pois.js — SoftBrain map symbols (market / sign / door) + heat flocks.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var _pois = [];
  var _nextId = 1;
  var HOT_THRESHOLD = 0.35;
  var DEFAULT_RANGE = 42;
  var HEAT_DECAY_PER_S = 0.04;
  var PLAZA_KINDS = ['market', 'sign', 'door'];
  var DEFAULT_BROWSE = { market: 2.2, sign: 1.8, door: 2.4 };

  function clamp01(v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v;
  }

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /**
   * World position of a prop: interactAnchor → doorAnchor → origin (+ optional frontOffset).
   */
  function worldPosFromRef(group, opts) {
    opts = opts || {};
    if (!group || !group.position) return null;
    var ax = 0;
    var ay = 0;
    var az = 0;
    try {
      var ud = group.userData || {};
      var a = ud.interactAnchor || ud.doorAnchor || null;
      if (a) {
        ax = a.x || 0;
        ay = a.y || 0;
        az = a.z || 0;
      } else if (opts.frontOffset) {
        az = opts.frontOffset;
      }
    } catch (e) {}
    try {
      if (group.updateMatrixWorld) group.updateMatrixWorld(true);
      if (typeof THREE !== 'undefined') {
        var local = new THREE.Vector3(ax, ay, az);
        group.localToWorld(local);
        return { x: local.x, y: local.y, z: local.z };
      }
    } catch (e2) {}
    return {
      x: group.position.x + ax,
      y: (group.position.y || 0) + ay,
      z: group.position.z + az
    };
  }

  /** @deprecated alias — markets use interactAnchor via worldPosFromRef */
  function worldPosFromMarket(group) {
    return worldPosFromRef(group);
  }

  function refreshPos(poi) {
    if (!poi) return;
    if (poi.ref) {
      var p = worldPosFromRef(poi.ref, {
        frontOffset: poi.kind === 'sign' ? 1.1 : 0
      });
      if (p) {
        poi.x = p.x;
        poi.y = p.y;
        poi.z = p.z;
      }
    }
  }

  function isHot(poi, t) {
    if (!poi) return false;
    t = t != null ? t : nowMs();
    if (poi.hotUntil && t < poi.hotUntil) return true;
    return (poi.heat || 0) >= HOT_THRESHOLD;
  }

  function kindAllowed(poiKind, opts) {
    if (opts.kinds && opts.kinds.length) {
      return opts.kinds.indexOf(poiKind) >= 0;
    }
    if (opts.kind) return poiKind === opts.kind;
    return PLAZA_KINDS.indexOf(poiKind) >= 0;
  }

  function register(opts) {
    opts = opts || {};
    var id = opts.id || ('poi_' + (_nextId++));
    var existing = getById(id);
    if (existing) {
      existing.ref = opts.ref != null ? opts.ref : existing.ref;
      existing.kind = opts.kind || existing.kind;
      existing.factionKey = opts.factionKey != null ? opts.factionKey : existing.factionKey;
      if (opts.x != null) existing.x = opts.x;
      if (opts.z != null) existing.z = opts.z;
      if (opts.y != null) existing.y = opts.y;
      if (opts.browseRange != null) existing.browseRange = opts.browseRange;
      refreshPos(existing);
      try {
        if (existing.ref && existing.ref.userData) existing.ref.userData.aiPoiId = existing.id;
      } catch (eEx) {}
      return existing;
    }
    var kind = opts.kind || 'market';
    var pos = null;
    if (opts.ref) {
      pos = worldPosFromRef(opts.ref, {
        frontOffset: kind === 'sign' ? 1.1 : 0
      });
    }
    var poi = {
      id: id,
      kind: kind,
      factionKey: opts.factionKey || null,
      ref: opts.ref || null,
      x: opts.x != null ? opts.x : (pos ? pos.x : 0),
      y: opts.y != null ? opts.y : (pos ? pos.y : 0),
      z: opts.z != null ? opts.z : (pos ? pos.z : 0),
      heat: opts.heat != null ? opts.heat : 0,
      hotUntil: opts.hotUntil || 0,
      browseRange: opts.browseRange != null
        ? opts.browseRange
        : (DEFAULT_BROWSE[kind] != null ? DEFAULT_BROWSE[kind] : 2.2)
    };
    _pois.push(poi);
    try {
      if (poi.ref && poi.ref.userData) poi.ref.userData.aiPoiId = poi.id;
    } catch (eMark) {}
    return poi;
  }

  function unregister(idOrRef) {
    for (var i = _pois.length - 1; i >= 0; i--) {
      var p = _pois[i];
      if (!p) continue;
      if (p === idOrRef || p.id === idOrRef || p.ref === idOrRef) {
        try {
          if (p.ref && p.ref.userData && p.ref.userData.aiPoiId === p.id) {
            delete p.ref.userData.aiPoiId;
          }
        } catch (eClr) {}
        _pois.splice(i, 1);
      }
    }
  }

  /** Detach by mesh (uses userData.aiPoiId or ref match). */
  function detachMesh(mesh) {
    if (!mesh) return;
    try {
      if (mesh.userData && mesh.userData.aiPoiId) {
        unregister(mesh.userData.aiPoiId);
        return;
      }
    } catch (e) {}
    unregister(mesh);
  }

  function clear() {
    _pois.length = 0;
  }

  function list(kind) {
    if (!kind) return _pois.slice();
    var out = [];
    for (var i = 0; i < _pois.length; i++) {
      if (_pois[i] && _pois[i].kind === kind) out.push(_pois[i]);
    }
    return out;
  }

  function getById(id) {
    for (var i = 0; i < _pois.length; i++) {
      if (_pois[i] && _pois[i].id === id) return _pois[i];
    }
    return null;
  }

  function planarDist(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  /**
   * Prefer hot POI in range; else nearest.
   * opts.kind (string) or opts.kinds (array). Default: plaza kinds.
   * Sticky: npc._plaza.poiId while still in range.
   */
  function pickForNpc(npc, opts) {
    opts = opts || {};
    if (!npc || !npc.container) return null;
    var range = opts.range != null ? opts.range : DEFAULT_RANGE;
    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var t = nowMs();

    var stickyId = (npc._plaza && npc._plaza.poiId) || null;
    if (stickyId) {
      var sticky = getById(stickyId);
      if (sticky && kindAllowed(sticky.kind, opts)) {
        refreshPos(sticky);
        var sd = planarDist(px, pz, sticky.x, sticky.z);
        if (sd <= range) {
          return { poi: sticky, dist: sd, hot: isHot(sticky, t) };
        }
      }
    }

    var bestHot = null;
    var bestHotD = 1e9;
    var bestAny = null;
    var bestAnyD = 1e9;
    for (var i = 0; i < _pois.length; i++) {
      var poi = _pois[i];
      if (!poi || !kindAllowed(poi.kind, opts)) continue;
      refreshPos(poi);
      var d = planarDist(px, pz, poi.x, poi.z);
      if (d > range) continue;
      if (d < bestAnyD) {
        bestAnyD = d;
        bestAny = poi;
      }
      if (isHot(poi, t) && d < bestHotD) {
        bestHotD = d;
        bestHot = poi;
      }
    }
    var chosen = bestHot || bestAny;
    if (!chosen) return null;
    return {
      poi: chosen,
      dist: bestHot && chosen === bestHot ? bestHotD : bestAnyD,
      hot: isHot(chosen, t)
    };
  }

  function addHeat(idOrPoi, amount, holdMs) {
    var poi = typeof idOrPoi === 'string' ? getById(idOrPoi) : idOrPoi;
    if (!poi) return null;
    amount = amount != null ? amount : 0.45;
    holdMs = holdMs != null ? holdMs : 28000;
    poi.heat = clamp01((poi.heat || 0) + amount);
    var t = nowMs();
    poi.hotUntil = Math.max(poi.hotUntil || 0, t + holdMs);
    return poi;
  }

  var _lastHeatTickMs = 0;

  /** Wall-clock decay — safe to call from every civilian step. */
  function tickHeat() {
    if (!_pois.length) return;
    var t = nowMs();
    if (!_lastHeatTickMs) {
      _lastHeatTickMs = t;
      return;
    }
    var dt = (t - _lastHeatTickMs) / 1000;
    if (dt < 0.05) return;
    _lastHeatTickMs = t;
    if (dt > 1) dt = 1;
    var decay = HEAT_DECAY_PER_S * dt;
    for (var i = 0; i < _pois.length; i++) {
      var poi = _pois[i];
      if (!poi) continue;
      if (poi.hotUntil && t < poi.hotUntil) continue;
      if ((poi.heat || 0) > 0) {
        poi.heat = clamp01((poi.heat || 0) - decay);
      }
    }
  }

  function registerMarket(group, opts) {
    opts = opts || {};
    if (!group) return null;
    var ud = group.userData || {};
    var id = opts.id || group.name || ('market_' + (_nextId++));
    return register({
      id: id,
      kind: 'market',
      factionKey: opts.factionKey || ud.factionKey || null,
      ref: group,
      browseRange: DEFAULT_BROWSE.market
    });
  }

  function registerSign(mesh, opts) {
    opts = opts || {};
    if (!mesh) return null;
    var ud = mesh.userData || {};
    var id = opts.id || ('sign_' + (opts.dialogId || ud.dialogId || mesh.name || _nextId++));
    return register({
      id: id,
      kind: 'sign',
      factionKey: opts.factionKey || ud.factionKey || null,
      ref: mesh,
      browseRange: opts.browseRange != null ? opts.browseRange : DEFAULT_BROWSE.sign
    });
  }

  function registerDoor(mesh, opts) {
    opts = opts || {};
    if (!mesh) return null;
    var ud = mesh.userData || {};
    var x = mesh.position ? Math.round(mesh.position.x) : 0;
    var z = mesh.position ? Math.round(mesh.position.z) : 0;
    var id = opts.id || ('door_' + (ud.factionKey || ud.variant || 'house') + '_' + x + '_' + z);
    return register({
      id: id,
      kind: 'door',
      factionKey: opts.factionKey || ud.factionKey || null,
      ref: mesh,
      browseRange: opts.browseRange != null ? opts.browseRange : DEFAULT_BROWSE.door
    });
  }

  /**
   * Single placement edge for world/UI: infer kind from userData / opts.
   * Skips hablar dialog capsules. Idempotent via register ids.
   */
  function attachWorldProp(mesh, opts) {
    opts = opts || {};
    if (!mesh) return null;
    var ud = mesh.userData || {};
    if (opts.mask === 'hablar') return null;
    var factionKey = opts.factionKey || opts.faction || ud.factionKey || null;

    if (ud.urbanMarket || ud.kind === 'urbanMarket' || opts.kind === 'market') {
      return registerMarket(mesh, { factionKey: factionKey, id: opts.id || mesh.name });
    }
    if (ud.urbanHouse || ud.kind === 'urbanHouse' || opts.kind === 'door') {
      return registerDoor(mesh, { factionKey: factionKey, id: opts.id });
    }
    // Cabina de informes: plaza browse como cartel (interactAnchor = vano).
    // Antes kind:'infoBooth' caía en null → townies no la veían.
    if (ud.urbanInfoBooth || ud.kind === 'urbanInfoBooth' || opts.kind === 'infoBooth') {
      return registerSign(mesh, {
        id: opts.id || mesh.name || ('sign_info_booth_' + (factionKey || 'x')),
        dialogId: opts.dialogId || ud.dialogId || 'info_booth',
        factionKey: factionKey,
        browseRange: opts.browseRange != null ? opts.browseRange : 2.0
      });
    }
    // Signs: explicit kind, cartel look, or non-hablar dialog masks
    var asSign = opts.kind === 'sign' || ud.lookId === 'cartel' ||
      opts.mask === 'lectura' || opts.mask === 'terminal' || opts.mask === 'tramite';
    if (asSign) {
      return registerSign(mesh, {
        id: opts.id || (opts.dialogId ? ('sign_' + opts.dialogId) : undefined),
        dialogId: opts.dialogId || ud.dialogId,
        factionKey: factionKey
      });
    }
    return null;
  }

  FPSAI.pois = {
    HOT_THRESHOLD: HOT_THRESHOLD,
    PLAZA_KINDS: PLAZA_KINDS,
    register: register,
    registerMarket: registerMarket,
    registerSign: registerSign,
    registerDoor: registerDoor,
    attachWorldProp: attachWorldProp,
    detachMesh: detachMesh,
    unregister: unregister,
    clear: clear,
    list: list,
    getById: getById,
    pickForNpc: pickForNpc,
    addHeat: addHeat,
    tickHeat: tickHeat,
    isHot: isHot,
    worldPosFromRef: worldPosFromRef,
    worldPosFromMarket: worldPosFromMarket,
    refreshPos: refreshPos
  };
})(typeof window !== 'undefined' ? window : this);

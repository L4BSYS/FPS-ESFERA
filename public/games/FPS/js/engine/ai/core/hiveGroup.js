// engine/ai/core/hiveGroup.js — FactionBrain → Group layer adapter (Phase 3).
// Turns the hive faction brain into a GroupBrain consumer: membership,
// roles, work-node reservations, shared alerts, defend formation slots.
// The legacy faction-territory helpers call these small hooks so both
// layers stay in sync with zero duplicated bookkeeping.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function groups() {
    return FPSAI.groups || null;
  }

  function groupIdFor(brainOrId) {
    var id = (brainOrId && typeof brainOrId === 'object') ? brainOrId.anchorId : brainOrId;
    return id != null ? ('hive:' + id) : null;
  }

  function ensure(brain) {
    var G = groups();
    if (!brain || !G) return null;
    if (brain.group && G.get(brain.group.id)) return brain.group;
    var gid = groupIdFor(brain);
    if (!gid) return null;
    var g = G.get(gid) || G.create(gid, {
      kind: 'hive',
      meta: { anchorId: brain.anchorId, faction: brain.faction }
    });
    g.meta.anchorId = brain.anchorId;
    g.meta.faction = brain.faction;
    brain.group = g;
    return g;
  }

  function drop(brainOrId) {
    var G = groups();
    if (!G) return;
    var gid = groupIdFor(brainOrId);
    if (gid) G.remove(gid);
  }

  function dropAll() {
    var G = groups();
    if (!G) return;
    var list = G.all();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].kind === 'hive') G.remove(list[i].id);
    }
  }

  function scanTentacles(brain) {
    var list = [];
    if (!brain || typeof npcs === 'undefined' || !npcs) return list;
    for (var i = 0; i < npcs.length; i++) {
      var npc = npcs[i];
      if (!npc || npc.health <= 0 || npc.state === 'dead') continue;
      if (npc.factionAnchorId !== brain.anchorId) continue;
      list.push(npc);
    }
    return list;
  }

  /** Authoritative tentacle member list for a brain (syncs group roles). */
  function members(brain) {
    if (!brain) return [];
    var G = groups();
    if (!G) return scanTentacles(brain);
    var g = ensure(brain);
    if (!g) return scanTentacles(brain);
    var list = G.syncMembers(g, scanTentacles(brain));
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n && n._hiveHardRole && G.getRole(g, n) !== n._hiveHardRole) {
        G.setRole(g, n, n._hiveHardRole);
      }
    }
    return list;
  }

  function setRole(brain, npc, role) {
    var G = groups();
    if (!G || !brain || !npc) return null;
    var g = ensure(brain);
    return g ? G.setRole(g, npc, role) : null;
  }

  function workNodeKey(node) {
    if (!node) return null;
    if (node._hiveResKey) return node._hiveResKey;
    var key = null;
    if (node.id != null) key = 'n:' + node.id;
    else if (node.position) {
      key = 'n:' + Math.round(node.position.x * 10) + ',' + Math.round(node.position.z * 10);
    } else {
      try {
        if (typeof resourceNodes !== 'undefined' && resourceNodes) {
          key = 'n@' + resourceNodes.indexOf(node);
        }
      } catch (e) {}
    }
    if (key) {
      try { node._hiveResKey = key; } catch (e2) {}
    }
    return key;
  }

  function reserveWork(brain, npc, node, ttlMs) {
    var G = groups();
    if (!G || !brain || !npc || !node) return false;
    var g = ensure(brain);
    if (!g) return false;
    var key = workNodeKey(node);
    if (!key) return false;
    return G.reserve(g, key, npc, {
      ttl: ttlMs != null ? ttlMs : 45000,
      meta: { kind: 'resource' }
    });
  }

  function isWorkReservedByOther(brain, npc, node) {
    var G = groups();
    if (!G || !brain || !node) return false;
    var g = ensure(brain);
    if (!g) return false;
    var key = workNodeKey(node);
    if (!key) return false;
    return G.isReservedByOther(g, key, npc);
  }

  function releaseNpc(brain, npc) {
    var G = groups();
    if (!G || !npc) return;
    if (!brain) return;
    var g = ensure(brain);
    if (g) G.releaseOwner(g, npc);
  }

  /** Hook from assignHiveOrder: keep reservations in sync with the order. */
  function onOrder(brain, npc, order) {
    var G = groups();
    if (!G || !npc) return;
    var g = brain ? ensure(brain) : null;
    if (!brain || !g) return;
    G.releaseOwner(g, npc);
    if (order && order.type === 'work' && order.target) {
      var key = workNodeKey(order.target);
      if (key) {
        G.reserve(g, key, npc, { ttl: 45000, meta: { kind: 'resource' } });
      }
    }
  }

  function raiseAlert(brain, pos, opts) {
    var G = groups();
    if (!G || !brain) return null;
    var g = ensure(brain);
    if (!g) return null;
    opts = opts || {};
    return G.raiseAlert(g, pos, {
      kind: opts.kind || 'threat',
      strength: opts.strength != null ? opts.strength : 1,
      ttl: opts.ttl != null ? opts.ttl : 10000,
      source: opts.source || 'hive'
    });
  }

  function latestThreat(brain) {
    var G = groups();
    if (!G || !brain) return null;
    var g = ensure(brain);
    if (!g) return null;
    var a = G.latestAlert(g);
    return a && a.pos ? a.pos : null;
  }

  /** Defend formation: ring slots around the delivery point for guard tents. */
  function applyDefendFormation(brain, center, guardList) {
    var G = groups();
    if (!G || !brain) return null;
    var g = ensure(brain);
    if (!g) return null;
    var c = center || { x: 0, y: 0, z: 0 };
    G.setFormation(g, {
      type: 'ring',
      center: { x: c.x || 0, y: 0, z: c.z || 0 },
      radius: 5.5
    });
    if (guardList && guardList.length) {
      for (var i = 0; i < guardList.length; i++) {
        var n = guardList[i];
        if (!n) continue;
        var slot = G.formationSlot(g, n, { index: i, count: guardList.length });
        if (!slot) continue;
        if (typeof territoryPushOutOfHouse === 'function' && brain.anchor) {
          try {
            var pushed = territoryPushOutOfHouse(brain.anchor, slot.x, slot.z, 1.2);
            if (pushed) { slot.x = pushed.x; slot.z = pushed.z; }
          } catch (ePush) {}
        }
        n._hiveFormationSlot = slot;
      }
    }
    return g.formation;
  }

  function clearDefendFormation(brain) {
    var G = groups();
    if (!G || !brain) return;
    var g = ensure(brain);
    if (g) G.clearFormation(g);
  }

  function tick(brain, delta) {
    var G = groups();
    if (!G || !brain) return null;
    var g = ensure(brain);
    if (!g) return null;
    return G.tick(g, delta);
  }

  function bbSet(brain, key, value) {
    var G = groups();
    if (!G || !brain) return false;
    var g = ensure(brain);
    return g ? G.bbSet(g, key, value) : false;
  }

  function bbGet(brain, key, fallback) {
    var G = groups();
    if (!G || !brain) return fallback;
    var g = ensure(brain);
    return g ? G.bbGet(g, key, fallback) : fallback;
  }

  FPSAI.hiveGroup = {
    ensure: ensure,
    drop: drop,
    dropAll: dropAll,
    members: members,
    setRole: setRole,
    workNodeKey: workNodeKey,
    reserveWork: reserveWork,
    isWorkReservedByOther: isWorkReservedByOther,
    releaseNpc: releaseNpc,
    onOrder: onOrder,
    raiseAlert: raiseAlert,
    latestThreat: latestThreat,
    applyDefendFormation: applyDefendFormation,
    clearDefendFormation: clearDefendFormation,
    tick: tick,
    bbSet: bbSet,
    bbGet: bbGet
  };
})(typeof window !== 'undefined' ? window : this);

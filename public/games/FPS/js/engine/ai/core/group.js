// engine/ai/core/group.js — Shared group blackboard layer (Phase 3).
// A GroupBrain lives above individual agents: members, roles with quotas,
// reservations (resources/targets), shared alerts, formation slots and a
// generic blackboard. The hive faction brain uses this layer through
// core/hiveGroup.js (adapter); future squads/patrols can reuse it directly.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});
  var groups = {};

  function nowMs(opts) {
    if (opts && opts.now != null) return opts.now;
    if (typeof performance !== 'undefined' && performance.now) return performance.now();
    return Date.now();
  }

  function create(id, opts) {
    if (!id) return null;
    if (groups[id]) return groups[id];
    opts = opts || {};
    var g = {
      id: id,
      kind: opts.kind || 'generic',
      meta: opts.meta || {},
      members: [],       // [{ npc, role, since, roleSince, meta }]
      reservations: {},  // key -> { owner, since, until, meta }
      alerts: [],        // [{ pos, kind, strength, t, until, source }]
      formation: null,
      bb: {},            // shared blackboard memory
      createdAt: nowMs(opts)
    };
    groups[id] = g;
    return g;
  }

  function get(id) {
    return id ? (groups[id] || null) : null;
  }

  function remove(id) {
    if (id) delete groups[id];
  }

  function clear() {
    groups = {};
  }

  function all() {
    var out = [];
    for (var id in groups) {
      if (Object.prototype.hasOwnProperty.call(groups, id)) out.push(groups[id]);
    }
    return out;
  }

  function findMember(g, npc) {
    if (!g || !npc) return null;
    for (var i = 0; i < g.members.length; i++) {
      if (g.members[i] && g.members[i].npc === npc) return g.members[i];
    }
    return null;
  }

  function isAliveMember(npc) {
    if (!npc) return false;
    if (npc.state === 'dead') return false;
    if (npc.health != null && npc.health <= 0) return false;
    return true;
  }

  function addMember(g, npc, meta) {
    if (!g || !npc) return null;
    var rec = findMember(g, npc);
    if (rec) {
      if (meta) rec.meta = meta;
      return rec;
    }
    rec = { npc: npc, role: null, since: nowMs(), roleSince: 0, meta: meta || {} };
    g.members.push(rec);
    return rec;
  }

  function removeMember(g, npc) {
    if (!g || !npc) return false;
    for (var i = g.members.length - 1; i >= 0; i--) {
      if (g.members[i] && g.members[i].npc === npc) {
        releaseOwner(g, npc);
        g.members.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  /** Alive (default) member NPC list. */
  function members(g, opts) {
    if (!g) return [];
    var aliveOnly = !opts || opts.aliveOnly !== false;
    var out = [];
    for (var i = 0; i < g.members.length; i++) {
      var rec = g.members[i];
      if (!rec || !rec.npc) continue;
      if (aliveOnly && !isAliveMember(rec.npc)) continue;
      out.push(rec.npc);
    }
    return out;
  }

  /**
   * Sync membership to an authoritative NPC list. Drops dead/missing,
   * adds new ones; keeps role/meta of survivors.
   */
  function syncMembers(g, list, metaFn) {
    if (!g) return [];
    var wanted = [];
    var i;
    if (list) {
      for (i = 0; i < list.length; i++) {
        var npc = list[i];
        if (!npc || !isAliveMember(npc)) continue;
        if (wanted.indexOf(npc) < 0) wanted.push(npc);
      }
    }
    for (i = g.members.length - 1; i >= 0; i--) {
      var rec = g.members[i];
      if (!rec || !rec.npc || wanted.indexOf(rec.npc) < 0) {
        if (rec && rec.npc) releaseOwner(g, rec.npc);
        g.members.splice(i, 1);
      }
    }
    for (i = 0; i < wanted.length; i++) {
      var existing = findMember(g, wanted[i]);
      var meta = typeof metaFn === 'function' ? metaFn(wanted[i]) : null;
      if (!existing) addMember(g, wanted[i], meta);
      else if (meta) existing.meta = meta;
    }
    return members(g);
  }

  // ---------- Roles ----------

  function setRole(g, npc, role, opts) {
    if (!g || !npc) return null;
    var rec = findMember(g, npc) || addMember(g, npc);
    if (!rec) return null;
    if (rec.role !== role) {
      rec.role = role || null;
      rec.roleSince = nowMs(opts);
    }
    return rec.role;
  }

  function getRole(g, npc) {
    var rec = findMember(g, npc);
    return rec ? rec.role : null;
  }

  function roleCounts(g, opts) {
    var counts = {};
    if (!g) return counts;
    var aliveOnly = !opts || opts.aliveOnly !== false;
    for (var i = 0; i < g.members.length; i++) {
      var rec = g.members[i];
      if (!rec || !rec.role) continue;
      if (aliveOnly && !isAliveMember(rec.npc)) continue;
      counts[rec.role] = (counts[rec.role] || 0) + 1;
    }
    return counts;
  }

  function countRole(g, role, opts) {
    if (!role) return 0;
    return roleCounts(g, opts)[role] || 0;
  }

  function membersWithRole(g, role, opts) {
    var out = [];
    if (!g) return out;
    var aliveOnly = !opts || opts.aliveOnly !== false;
    for (var i = 0; i < g.members.length; i++) {
      var rec = g.members[i];
      if (!rec || rec.role !== role) continue;
      if (aliveOnly && !isAliveMember(rec.npc)) continue;
      out.push(rec.npc);
    }
    return out;
  }

  /**
   * Pick a role from a declarative plan.
   * plan: [{ role:'guard', want:1 }, { role:'patrol', want:1 }, { role:'rest', want:Infinity }]
   * opts: { force:false, can: function(role, npc), now }
   */
  function pickRole(g, npc, plan, opts) {
    if (!g || !npc || !plan || !plan.length) return null;
    opts = opts || {};
    var rec = findMember(g, npc) || addMember(g, npc);
    var cur = rec ? rec.role : null;
    var i;
    if (cur && !opts.force) {
      for (i = 0; i < plan.length; i++) {
        if (plan[i] && plan[i].role === cur) return cur;
      }
    }
    for (i = 0; i < plan.length; i++) {
      var item = plan[i];
      if (!item || !item.role) continue;
      if (typeof opts.can === 'function') {
        var allowed = false;
        try { allowed = !!opts.can(item.role, npc); } catch (e) { allowed = false; }
        if (!allowed) continue;
      }
      var want = item.want != null ? item.want : 1;
      if (want === Infinity) {
        setRole(g, npc, item.role, opts);
        return item.role;
      }
      var have = 0;
      for (var m = 0; m < g.members.length; m++) {
        var other = g.members[m];
        if (!other || other.npc === npc || other.role !== item.role) continue;
        if (!isAliveMember(other.npc)) continue;
        have++;
      }
      if (have < want) {
        setRole(g, npc, item.role, opts);
        return item.role;
      }
    }
    var last = plan[plan.length - 1];
    var fallback = (last && last.role) || 'idle';
    setRole(g, npc, fallback, opts);
    return fallback;
  }

  // ---------- Reservations ----------

  function reserve(g, key, npc, opts) {
    if (!g || !key || !npc) return false;
    opts = opts || {};
    var now = nowMs(opts);
    var cur = g.reservations[key];
    if (cur && cur.owner !== npc && cur.until > now) return false;
    g.reservations[key] = {
      owner: npc,
      since: cur && cur.owner === npc ? cur.since : now,
      until: now + (opts.ttl != null ? opts.ttl : 30000),
      meta: opts.meta || (cur && cur.owner === npc ? cur.meta : null)
    };
    return true;
  }

  function ownerOf(g, key, opts) {
    if (!g || !key) return null;
    var r = g.reservations[key];
    if (!r) return null;
    var now = nowMs(opts);
    if (r.until <= now || !isAliveMember(r.owner)) {
      delete g.reservations[key];
      return null;
    }
    return r.owner;
  }

  function isReservedByOther(g, key, npc, opts) {
    var owner = ownerOf(g, key, opts);
    return !!(owner && owner !== npc);
  }

  function release(g, key, npc) {
    if (!g || !key) return false;
    var r = g.reservations[key];
    if (!r) return false;
    if (npc && r.owner !== npc) return false;
    delete g.reservations[key];
    return true;
  }

  function releaseOwner(g, npc) {
    if (!g || !npc) return 0;
    var n = 0;
    for (var key in g.reservations) {
      if (!Object.prototype.hasOwnProperty.call(g.reservations, key)) continue;
      var r = g.reservations[key];
      if (r && r.owner === npc) {
        delete g.reservations[key];
        n++;
      }
    }
    return n;
  }

  function reservations(g, opts) {
    var out = [];
    if (!g) return out;
    var now = nowMs(opts);
    for (var key in g.reservations) {
      if (!Object.prototype.hasOwnProperty.call(g.reservations, key)) continue;
      var r = g.reservations[key];
      if (!r) continue;
      if (r.until <= now || !isAliveMember(r.owner)) {
        delete g.reservations[key];
        continue;
      }
      out.push({ key: key, owner: r.owner, since: r.since, until: r.until, meta: r.meta });
    }
    return out;
  }

  // ---------- Shared alerts ----------

  function raiseAlert(g, pos, opts) {
    if (!g) return null;
    opts = opts || {};
    var now = nowMs(opts);
    var ttl = opts.ttl != null ? opts.ttl : 10000;
    var copy = null;
    if (pos && pos.x != null && pos.z != null) {
      copy = { x: pos.x, y: pos.y != null ? pos.y : 0, z: pos.z };
    }
    var alert = {
      pos: copy,
      kind: opts.kind || 'threat',
      strength: opts.strength != null ? opts.strength : 1,
      source: opts.source || null,
      t: now,
      until: now + ttl
    };
    g.alerts.push(alert);
    if (g.alerts.length > 16) g.alerts.splice(0, g.alerts.length - 16);
    return alert;
  }

  function activeAlerts(g, opts) {
    if (!g) return [];
    var now = nowMs(opts);
    var out = [];
    for (var i = 0; i < g.alerts.length; i++) {
      var a = g.alerts[i];
      if (a && a.until > now) out.push(a);
    }
    g.alerts = out;
    return out.slice();
  }

  function latestAlert(g, opts) {
    var list = activeAlerts(g, opts);
    return list.length ? list[list.length - 1] : null;
  }

  function clearAlerts(g) {
    if (g) g.alerts.length = 0;
  }

  // ---------- Formation ----------

  /**
   * spec: { type:'ring'|'line'|'wedge'|'grid', center:{x,z}, radius,
   *         spacing, heading, cols, slots:[{x,z}] }
   */
  function setFormation(g, spec) {
    if (!g) return null;
    spec = spec || {};
    var c = spec.center || {};
    g.formation = {
      type: spec.type || 'ring',
      center: { x: c.x || 0, y: c.y || 0, z: c.z || 0 },
      radius: spec.radius != null ? spec.radius : 4,
      spacing: spec.spacing != null ? spec.spacing : 2,
      heading: spec.heading || 0,
      cols: spec.cols || 3,
      slots: spec.slots || null
    };
    return g.formation;
  }

  function clearFormation(g) {
    if (g) g.formation = null;
  }

  function formationIndex(g, npc) {
    if (!g || !npc) return 0;
    var list = members(g);
    var idx = list.indexOf(npc);
    return idx >= 0 ? idx : 0;
  }

  function formationSlot(g, npc, opts) {
    if (!g || !g.formation) return null;
    opts = opts || {};
    var f = g.formation;
    var center = opts.center || f.center;
    var idx = opts.index != null ? opts.index : formationIndex(g, npc);
    var count = Math.max(1, opts.count != null ? opts.count : members(g).length);
    var i;
    if (f.slots && f.slots.length) {
      var s = f.slots[((idx % f.slots.length) + f.slots.length) % f.slots.length];
      return { x: center.x + (s.x || 0), y: 0, z: center.z + (s.z || 0) };
    }
    var ang = f.heading || 0;
    if (f.type === 'line') {
      var offset = (idx - (count - 1) / 2) * f.spacing;
      return {
        x: center.x + Math.cos(ang + Math.PI / 2) * offset,
        y: 0,
        z: center.z + Math.sin(ang + Math.PI / 2) * offset
      };
    }
    if (f.type === 'wedge') {
      var row = Math.ceil(idx / 2);
      var side = idx === 0 ? 0 : (idx % 2 === 1 ? -1 : 1);
      var back = row * f.spacing;
      var lateral = side * row * f.spacing;
      var fx = Math.sin(ang);
      var fz = Math.cos(ang);
      var rx = Math.cos(ang);
      var rz = -Math.sin(ang);
      return {
        x: center.x - fx * back + rx * lateral,
        y: 0,
        z: center.z - fz * back + rz * lateral
      };
    }
    if (f.type === 'grid') {
      var cols = Math.max(1, f.cols || 3);
      var col = idx % cols;
      var rowG = Math.floor(idx / cols);
      var gx = (col - (cols - 1) / 2) * f.spacing;
      var gz = rowG * f.spacing;
      var ca = Math.cos(ang);
      var sa = Math.sin(ang);
      return {
        x: center.x + gx * ca + gz * sa,
        y: 0,
        z: center.z - gx * sa + gz * ca
      };
    }
    // ring
    var a = ang + (idx / count) * Math.PI * 2;
    return {
      x: center.x + Math.sin(a) * f.radius,
      y: 0,
      z: center.z + Math.cos(a) * f.radius
    };
  }

  // ---------- Blackboard ----------

  function bbSet(g, key, value) {
    if (!g || !key) return false;
    g.bb[key] = value;
    return true;
  }

  function bbGet(g, key, fallback) {
    if (!g || !key) return fallback;
    return Object.prototype.hasOwnProperty.call(g.bb, key) ? g.bb[key] : fallback;
  }

  function bbDelete(g, key) {
    if (g && key) delete g.bb[key];
  }

  function bbClear(g) {
    if (g) g.bb = {};
  }

  // ---------- Tick / stats ----------

  /** Prune expired reservations/alerts. Cheap; call from group brain tick. */
  function tick(g, opts) {
    if (!g) return null;
    var now = nowMs(opts);
    reservations(g, { now: now });
    activeAlerts(g, { now: now });
    return stats(g, { now: now });
  }

  function stats(g, opts) {
    if (!g) return null;
    var out = {
      id: g.id,
      kind: g.kind,
      members: members(g).length,
      roles: roleCounts(g),
      reservations: reservations(g, opts).length,
      alerts: activeAlerts(g, opts).length,
      formation: g.formation ? g.formation.type : null
    };
    return out;
  }

  FPSAI.groups = {
    create: create,
    get: get,
    remove: remove,
    clear: clear,
    all: all,
    findMember: findMember,
    addMember: addMember,
    removeMember: removeMember,
    members: members,
    syncMembers: syncMembers,
    setRole: setRole,
    getRole: getRole,
    roleCounts: roleCounts,
    countRole: countRole,
    membersWithRole: membersWithRole,
    pickRole: pickRole,
    reserve: reserve,
    ownerOf: ownerOf,
    isReservedByOther: isReservedByOther,
    release: release,
    releaseOwner: releaseOwner,
    reservations: reservations,
    raiseAlert: raiseAlert,
    activeAlerts: activeAlerts,
    latestAlert: latestAlert,
    clearAlerts: clearAlerts,
    setFormation: setFormation,
    clearFormation: clearFormation,
    formationIndex: formationIndex,
    formationSlot: formationSlot,
    bbSet: bbSet,
    bbGet: bbGet,
    bbDelete: bbDelete,
    bbClear: bbClear,
    tick: tick,
    stats: stats
  };
})(typeof window !== 'undefined' ? window : this);

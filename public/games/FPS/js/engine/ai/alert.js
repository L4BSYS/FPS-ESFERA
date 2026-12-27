// engine/ai/alert.js — SoftBrain shared Alert macro (Paso B).
// Life: recoil toward _home. Combat calm: watch / recoil before Engage.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function getHome(npc) {
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.getHome === 'function') {
        return FPSAI.softBrain.getHome(npc);
      }
    } catch (e) {}
    return npc ? (npc._home || npc._plazaHome || null) : null;
  }

  function ensureAlert(npc) {
    if (!npc) return null;
    if (!npc._alert) {
      npc._alert = {
        active: false,
        mode: null, // 'recoil' | 'watch'
        t: 0,
        threatPos: null
      };
    }
    return npc._alert;
  }

  function clearAlert(npc) {
    var a = ensureAlert(npc);
    if (!a) return;
    a.active = false;
    a.mode = null;
    a.t = 0;
    a.threatPos = null;
  }

  function isAlerting(npc) {
    var a = npc && npc._alert;
    return !!(a && a.active && a.t > 0);
  }

  /**
   * Typed combat threat near NPC.
   * @returns {{ near:0|1, pos:{x,y,z}|null, dist:number, kind:string|null }}
   */
  function scanThreat(npc, world) {
    world = world || {};
    var out = { near: 0, pos: null, dist: 999, kind: null };
    if (!npc || !npc.container) return out;
    var playerDist = world.playerDist != null ? world.playerDist : 999;
    var cx = npc.container.position.x;
    var cy = npc.container.position.y;
    var cz = npc.container.position.z;
    try {
      if (typeof npcs !== 'undefined' && npcs) {
        var bestD = 14;
        for (var i = 0; i < npcs.length; i++) {
          var other = npcs[i];
          if (!other || other === npc || !(other.health > 0) || !other.container) continue;
          var fighter = other.isHostile === true || other.factionAnchorId != null;
          if (!fighter) continue;
          var st = other.state;
          if (st !== 'chasing' && st !== 'attacking' && st !== 'fleeing' && st !== 'searching') continue;
          var td = Math.hypot(other.container.position.x - cx, other.container.position.z - cz);
          if (td < bestD) {
            bestD = td;
            out.near = 1;
            out.dist = td;
            out.kind = 'npc';
            out.pos = {
              x: other.container.position.x,
              y: other.container.position.y,
              z: other.container.position.z
            };
          }
        }
      }
      if (world.player && typeof npcTreatsPlayerAsEnemy === 'function' &&
          npcTreatsPlayerAsEnemy(npc) && playerDist < 12) {
        if (!out.near || playerDist < out.dist) {
          out.near = 1;
          out.dist = playerDist;
          out.kind = 'player';
          try {
            var pp = world.player.container && world.player.container.position;
            if (pp) out.pos = { x: pp.x, y: pp.y, z: pp.z };
          } catch (eP) {}
        }
      }
    } catch (e) {}
    return out;
  }

  /** Pick recoil xz: away from threat, biased to SoftBrain home, clamped in home. */
  function pickRecoilDest(npc, threatPos) {
    if (!npc || !npc.container) return null;
    var home = getHome(npc);
    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var tx;
    var tz;
    if (home) {
      tx = home.x;
      tz = home.z;
      if (threatPos) {
        var ax = px - threatPos.x;
        var az = pz - threatPos.z;
        var al = Math.sqrt(ax * ax + az * az) || 1;
        tx = px + (ax / al) * 6 + (home.x - px) * 0.35;
        tz = pz + (az / al) * 6 + (home.z - pz) * 0.35;
        var ddx = tx - home.x;
        var ddz = tz - home.z;
        var dd = Math.sqrt(ddx * ddx + ddz * ddz);
        var hr = (home.radius || 36) * 0.85;
        if (dd > hr && dd > 0.001) {
          tx = home.x + ddx * (hr / dd);
          tz = home.z + ddz * (hr / dd);
        }
      }
    } else if (threatPos) {
      var bx = px - threatPos.x;
      var bz = pz - threatPos.z;
      var bl = Math.sqrt(bx * bx + bz * bz) || 1;
      tx = px + (bx / bl) * 7;
      tz = pz + (bz / bl) * 7;
    } else {
      return null;
    }
    return { x: tx, z: tz };
  }

  /**
   * Begin shared Alert.
   * @param {'recoil'|'watch'} mode
   */
  function beginAlert(npc, opts) {
    opts = opts || {};
    if (!npc) return false;
    var a = ensureAlert(npc);
    var mode = opts.mode || 'recoil';
    a.active = true;
    a.mode = mode;
    a.t = opts.duration != null ? opts.duration : (mode === 'watch' ? 0.55 : 2.8);
    a.threatPos = opts.threatPos || null;

    if (mode === 'recoil') {
      var dest = pickRecoilDest(npc, a.threatPos);
      if (!dest) {
        clearAlert(npc);
        return false;
      }
      // Reuse civilian short-wander bag as locomotion carrier
      try {
        if (FPSAI.context && typeof FPSAI.context.ensurePlazaWander === 'function') {
          var bag = FPSAI.context.ensurePlazaWander(npc);
          bag.tx = dest.x;
          bag.tz = dest.z;
          bag.holdT = 0;
          bag.cd = 0;
        }
      } catch (e) {}
    }
    npc._aiIntention = 'Alert';
    return true;
  }

  /**
   * Tick Alert locomotion. @returns {boolean} true if Alert owns the frame.
   */
  function stepAlert(npc, world, delta) {
    world = world || {};
    var a = ensureAlert(npc);
    if (!a || !a.active) return false;
    a.t -= delta || 0;
    if (a.t <= 0) {
      clearAlert(npc);
      return false;
    }

    var player = world.player;
    var collidables = world.collidables;

    if (a.mode === 'watch') {
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.input.left = 0;
      npc.input.right = 0;
      npc.state = 'idle';
      if (a.threatPos) {
        try {
          if (typeof npc.turnTowards === 'function') npc.turnTowards(a.threatPos, delta, 3.0);
        } catch (e) {}
      }
      npc._aiIntention = 'Alert';
      return true;
    }

    // recoil: walk seeded dest (plaza wander bag) or face home
    var bag = null;
    try {
      if (FPSAI.context && FPSAI.context.ensurePlazaWander) {
        bag = FPSAI.context.ensurePlazaWander(npc);
      }
    } catch (e2) {}
    if (bag && bag.tx != null) {
      var dx = bag.tx - npc.container.position.x;
      var dz = bag.tz - npc.container.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist <= 1.2) {
        bag.tx = null;
        bag.tz = null;
        bag.holdT = 0.8 + Math.random() * 0.8;
        npc.input.forward = 0;
        npc.state = 'idle';
        a.t = Math.min(a.t, 0.9);
        npc._aiIntention = 'Alert';
        return true;
      }
      try {
        if (typeof npc.moveTo === 'function') {
          npc.moveTo({ x: bag.tx, y: npc.container.position.y, z: bag.tz });
        } else {
          npc.turnTowards({ x: bag.tx, y: 0, z: bag.tz }, delta, 2.6);
          npc.input.forward = -1;
        }
      } catch (eM) {
        npc.input.forward = -1;
      }
      try {
        if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player);
      } catch (eA) {}
      npc.state = 'wandering';
      npc._aiIntention = 'Alert';
      return true;
    }

    // Fallback: face home and walk
    var home = getHome(npc);
    if (home) {
      try {
        if (typeof npc.moveTo === 'function') {
          npc.moveTo({ x: home.x, y: npc.container.position.y, z: home.z });
        }
      } catch (eH) {}
      npc.state = 'wandering';
      npc._aiIntention = 'Alert';
      return true;
    }
    clearAlert(npc);
    return false;
  }

  /**
   * Life NPCs (civilian): always Alert-recoil on typed threat.
   * Combat NPCs: Alert when cannot/should not Engage yet.
   */
  function shouldBeginAlert(npc, opts) {
    opts = opts || {};
    var threat = opts.threat || null;
    if (!threat || !threat.near) return false;
    if (isAlerting(npc)) return false;

    var role = opts.role || 'life'; // life | combat | hive
    if (role === 'life') return true;

    if (role === 'hive') {
      // Calm tentacle: no fight authority → shared recoil
      if (opts.mayFight) return false;
      return true;
    }

    if (role === 'combat') {
      // Low HP + has home → recoil before committing chase
      var hp = npc.health || 0;
      var maxH = npc.maxHealth || npc.health || 1;
      var frac = maxH > 0 ? hp / maxH : 1;
      if (frac < 0.38 && getHome(npc)) return true;
      // Newly aware, still far: brief watch
      if (opts.senseAware && opts.focusDist != null && opts.focusDist > 9 && opts.focusDist < 22) {
        return 'watch';
      }
      return false;
    }
    return false;
  }

  FPSAI.alert = {
    ensureAlert: ensureAlert,
    clearAlert: clearAlert,
    isAlerting: isAlerting,
    scanThreat: scanThreat,
    pickRecoilDest: pickRecoilDest,
    beginAlert: beginAlert,
    stepAlert: stepAlert,
    shouldBeginAlert: shouldBeginAlert
  };
})(typeof window !== 'undefined' ? window : this);

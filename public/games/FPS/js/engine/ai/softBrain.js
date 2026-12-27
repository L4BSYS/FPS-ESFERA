// engine/ai/softBrain.js — named motive weights + noise (SoftBrain A).
// Classic globals: attaches to window.FPSAI.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var PRESETS = {
    faunaAmbient: {
      wSafety: 1.15,
      wForage: 1.0,
      wRest: 0.95,
      wCuriosity: 1.0,
      wWander: 0.55,
      noiseAmp: 0.06
    },
    npcLab: {
      wSafety: 1.2,
      wAggression: 1.05,
      wWander: 0.45,
      noiseAmp: 0.04
    },
    npcHostile: {
      wSafety: 1.25,
      wAggression: 1.1,
      wCuriosity: 0.9,
      wWander: 0.5,
      wRaid: 1.05,       // SoftBrain baseHunt toward workbenches / enemy anchors
      raidRange: 26,
      raidPlayerSlack: 8, // set hunt if wbDist < playerDist + slack
      raidScoreMin: 0.45,
      noiseAmp: 0.05
    },
    npcHive: {
      wSafety: 1.3,
      wAggression: 1.05,
      wDuty: 1.15,
      wWander: 0.25,
      noiseAmp: 0.03
    },
    npcCivilian: {
      wSocial: 1.1,
      wRest: 1.0,
      wWork: 0.85,
      wCuriosity: 0.95,
      wWander: 0.55,
      noiseAmp: 0.04
    }
  };

  function clamp01(v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v;
  }

  function getPreset(id) {
    return PRESETS[id] || PRESETS.faunaAmbient;
  }

  /**
   * Apply named weights + small noise to raw motive map.
   * @param {Object} rawMotives  { safety, forage, rest, curiosity, wander, ... }
   * @param {string|Object} presetOrWeights
   * @param {Object} [opts]  { rng: function()=>0..1 }
   */
  function biasMotives(rawMotives, presetOrWeights, opts) {
    var w = (typeof presetOrWeights === 'string')
      ? getPreset(presetOrWeights)
      : (presetOrWeights || getPreset('faunaAmbient'));
    var rng = (opts && opts.rng) || Math.random;
    var amp = w.noiseAmp != null ? w.noiseAmp : 0.06;
    var out = {};
    var keys = Object.keys(rawMotives || {});
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var raw = rawMotives[k] || 0;
      var weightKey = 'w' + k.charAt(0).toUpperCase() + k.slice(1);
      var weight = w[weightKey] != null ? w[weightKey] : 1;
      var jitter = (rng() * 2 - 1) * amp;
      out[k] = clamp01(raw * weight + jitter);
    }
    return out;
  }

  /**
   * Wander personality (replaces fauna NeuralNetwork out[0..2]).
   * Smooth toward noisy targets so motion is continuous.
   * @returns {{ turn:number, drive:number, bob:number }}
   */
  function sampleFaunaSteer(creature, ctx, opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var prev = (creature && creature.steer) || { turn: 0.5, drive: 0.65, bob: 0.5 };
    // Edge: nudge turn when near world rim (ctx.edge 0..1 = room left)
    var edge = ctx && ctx.edge != null ? ctx.edge : 1;
    var turnTarget = 0.35 + rng() * 0.3;
    if (edge < 0.18) turnTarget = rng() < 0.5 ? 0.15 : 0.85; // hard yaw when boxed in
    var driveTarget = 0.5 + rng() * 0.35;
    var bobTarget = 0.35 + rng() * 0.45;
    var blend = opts.blend != null ? opts.blend : 0.35;
    var steer = {
      turn: prev.turn + (turnTarget - prev.turn) * blend,
      drive: prev.drive + (driveTarget - prev.drive) * blend,
      bob: prev.bob + (bobTarget - prev.bob) * blend
    };
    if (creature) creature.steer = steer;
    return steer;
  }

  function _distXZ(ax, az, bx, bz) {
    var dx = (ax || 0) - (bx || 0);
    var dz = (az || 0) - (bz || 0);
    return Math.sqrt(dx * dx + dz * dz);
  }

  /**
   * SoftBrain-only baseHunt (replaces NeuralNetwork updateEnemyBrains curiosity).
   * Sets npc.baseHunt to nearest living workbench / enemy faction anchor when
   * structure is near and not much farther than the player.
   * Skips lab enemies and hive tentacles.
   * @returns {object|null} chosen target or null
   */
  function tickBaseHunt(npc, opts) {
    opts = opts || {};
    if (!npc || !npc.container || !npc.container.position) return null;
    if (npc.labEnemy) return null;
    try {
      if (typeof npcIsHiveTentacle === 'function' && npcIsHiveTentacle(npc)) return null;
      if (npc.factionAnchorId != null) return null;
    } catch (e) {}

    if (npc.baseHunt && (npc.baseHunt.hp <= 0 || npc.baseHunt.alive === false)) {
      npc.baseHunt = null;
    }

    var preset = getPreset(opts.preset || 'npcHostile');
    var raidRange = opts.raidRange != null ? opts.raidRange : (preset.raidRange != null ? preset.raidRange : 26);
    var slack = opts.raidPlayerSlack != null ? opts.raidPlayerSlack : (preset.raidPlayerSlack != null ? preset.raidPlayerSlack : 8);
    var scoreMin = opts.raidScoreMin != null ? opts.raidScoreMin : (preset.raidScoreMin != null ? preset.raidScoreMin : 0.45);
    var wRaid = preset.wRaid != null ? preset.wRaid : 1;
    var rng = opts.rng || Math.random;

    var pos = npc.container.position;
    var playerDist = opts.playerDist != null ? opts.playerDist : 999;

    var best = null;
    var bestD = Infinity;
    var bestKind = 'base';
    try {
      if (typeof workbenches !== 'undefined' && workbenches) {
        for (var i = 0; i < workbenches.length; i++) {
          var wb = workbenches[i];
          if (!wb || !(wb.hp > 0) || !wb.pos) continue;
          var d = _distXZ(pos.x, pos.z, wb.pos.x, wb.pos.z);
          if (d < bestD) { bestD = d; best = wb; bestKind = 'base'; }
        }
      }
    } catch (e2) {}
    try {
      if (typeof factionAnchors !== 'undefined' && factionAnchors) {
        for (var ai = 0; ai < factionAnchors.length; ai++) {
          var anc = factionAnchors[ai];
          if (!anc || !anc.alive || !(anc.hp > 0) || !anc.pos) continue;
          if (npc.faction && anc.faction === npc.faction) continue;
          var da = _distXZ(pos.x, pos.z, anc.pos.x, anc.pos.z);
          if (da < bestD) { bestD = da; best = anc; bestKind = 'anchor'; }
        }
      }
    } catch (e3) {}

    // Drop hunt if player is clearly closer
    if (npc.baseHunt && playerDist + 4 < bestD) {
      npc.baseHunt = null;
    }

    if (!best || bestD > raidRange) {
      return npc.baseHunt || null;
    }
    if (!(bestD < playerDist + slack)) {
      return npc.baseHunt || null;
    }

    var proximity = clamp01(1 - bestD / raidRange);
    var jitter = (rng() * 2 - 1) * (preset.noiseAmp != null ? preset.noiseAmp : 0.05);
    var score = clamp01(proximity * wRaid + jitter);

    if (score >= scoreMin) {
      npc.baseHunt = best;
      npc._baseHuntKind = bestKind;
      npc._baseHuntScore = score;
      // Legacy FSM nudge if still on wander/idle
      if (npc.state === 'idle' || npc.state === 'wandering') {
        npc.state = 'chasing';
      }
    }
    return npc.baseHunt || null;
  }

  /**
   * Map SoftBrain steer → legacy brainOut [turn, drive, bob] for old wander cases.
   */
  function syncBrainOutFromSteer(npc) {
    if (!npc) return;
    var s = npc.steer || sampleFaunaSteer(npc, {}, {});
    npc.brainOut = [s.turn, s.drive, s.bob];
    npc.brain = null; // ensure no NN handle
  }

  /**
   * Paso A — unified SoftBrain home (plaza / house / anchor).
   * Shape: { x, z, radius, kind, refId }
   * kind: 'plaza' | 'house' | 'anchor'
   * Writes npc._home and keeps npc._plazaHome as alias for capital paths.
   */
  function attachHome(npc, opts) {
    opts = opts || {};
    if (!npc) return null;
    var home = {
      x: opts.x != null ? opts.x : 0,
      z: opts.z != null ? opts.z : 0,
      radius: opts.radius != null ? opts.radius : 36,
      kind: opts.kind || 'plaza',
      refId: opts.refId != null ? opts.refId : null
    };
    npc._home = home;
    npc._plazaHome = home;
    return home;
  }

  /** Prefer _home; migrate legacy _plazaHome if needed. */
  function getHome(npc) {
    if (!npc) return null;
    if (npc._home) return npc._home;
    if (npc._plazaHome) {
      npc._home = npc._plazaHome;
      return npc._home;
    }
    return null;
  }

  /** 0 = at/past rim, 1 = plenty of room inside home. */
  function homeEdge(npc) {
    var home = getHome(npc);
    if (!home || !npc.container) return 1;
    var dx = npc.container.position.x - home.x;
    var dz = npc.container.position.z - home.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var r = home.radius || 36;
    if (r <= 1) return 0;
    var room = (r - d) / r;
    if (room <= 0) return 0;
    if (room >= 1) return 1;
    return room;
  }

  /**
   * Claim center for SoftBrain home (Paso F).
   * World FactionAnchor = HP/claim/UI; IA destinations prefer door/casa, not “tótem tip”.
   */
  function claimCenterFromAnchor(anchor) {
    if (!anchor) return null;
    try {
      if (anchor.kind === 'house' && anchor.mesh &&
          FPSAI.pois && typeof FPSAI.pois.worldPosFromRef === 'function') {
        var door = FPSAI.pois.worldPosFromRef(anchor.mesh);
        if (door) return { x: door.x, y: door.y || 0, z: door.z };
      }
    } catch (e) {}
    if (anchor.pos) {
      return {
        x: anchor.pos.x != null ? anchor.pos.x : 0,
        y: anchor.pos.y != null ? anchor.pos.y : 0,
        z: anchor.pos.z != null ? anchor.pos.z : 0
      };
    }
    if (anchor.mesh && anchor.mesh.position) {
      return {
        x: anchor.mesh.position.x,
        y: anchor.mesh.position.y || 0,
        z: anchor.mesh.position.z
      };
    }
    return null;
  }

  /**
   * Attach home from a FactionAnchor / spawn zone (tile / hive).
   * kind house if anchor.kind==='house', else anchor (legacy claim skin).
   */
  function attachHomeFromAnchor(npc, anchor, opts) {
    opts = opts || {};
    if (!npc) return null;
    var x = 0;
    var z = 0;
    var kind = 'anchor';
    var refId = null;
    var radius = opts.radius;
    if (anchor) {
      refId = anchor.id != null ? anchor.id : null;
      var center = claimCenterFromAnchor(anchor);
      if (center) {
        x = center.x;
        z = center.z;
      }
      if (anchor.kind === 'house') kind = 'house';
      else if (anchor.kind === 'mast') kind = 'plaza';
    }
    if (opts.x != null) x = opts.x;
    if (opts.z != null) z = opts.z;
    if (opts.kind) kind = opts.kind;
    if (radius == null) {
      try {
        if (typeof HIVE_HOME_RADIUS === 'number') radius = Math.max(18, HIVE_HOME_RADIUS * 1.6);
        else radius = 20;
      } catch (e) { radius = 20; }
    }
    return attachHome(npc, { x: x, z: z, radius: radius, kind: kind, refId: refId });
  }

  /** SoftBrain destination bag → plain xz (Paso F IA contract). */
  function getHomePos(npc, fallback) {
    var home = getHome(npc);
    if (home) {
      return { x: home.x, y: 0, z: home.z, radius: home.radius, kind: home.kind };
    }
    if (fallback && fallback.x != null && fallback.z != null) {
      return {
        x: fallback.x,
        y: fallback.y != null ? fallback.y : 0,
        z: fallback.z,
        radius: null,
        kind: 'fallback'
      };
    }
    return null;
  }

  FPSAI.softBrain = {
    PRESETS: PRESETS,
    getPreset: getPreset,
    biasMotives: biasMotives,
    sampleFaunaSteer: sampleFaunaSteer,
    tickBaseHunt: tickBaseHunt,
    syncBrainOutFromSteer: syncBrainOutFromSteer,
    attachHome: attachHome,
    getHome: getHome,
    getHomePos: getHomePos,
    homeEdge: homeEdge,
    attachHomeFromAnchor: attachHomeFromAnchor,
    claimCenterFromAnchor: claimCenterFromAnchor,
    clamp01: clamp01
  };

  /**
   * Paso F — claim contract for SoftBrain.
   * FactionAnchor mesh/HP stays in world; AI locomotion uses getHome / getHomePos.
   */
  FPSAI.claim = {
    getHome: getHome,
    getHomePos: getHomePos,
    attachHomeFromAnchor: attachHomeFromAnchor,
    claimCenterFromAnchor: claimCenterFromAnchor
  };

  // Globals for territory/hive (classic scripts)
  global.attachNpcHome = attachHome;
  global.getNpcHome = getHome;
  global.attachNpcHomeFromAnchor = attachHomeFromAnchor;
})(typeof window !== 'undefined' ? window : this);

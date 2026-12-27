// engine/ai/perception.js — SoftBrain perception facade (Paso G).
// One sample(): sense + home + threat + POIs + peers. Context builders read this.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function nowMs(world) {
    if (world && world.nowMs != null) return world.nowMs;
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
  }

  function getHome(npc) {
    try {
      if (FPSAI.claim && typeof FPSAI.claim.getHome === 'function') {
        return FPSAI.claim.getHome(npc);
      }
      if (FPSAI.softBrain && typeof FPSAI.softBrain.getHome === 'function') {
        return FPSAI.softBrain.getHome(npc);
      }
    } catch (e) {}
    return npc ? (npc._home || npc._plazaHome || null) : null;
  }

  function homeEdge(npc) {
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.homeEdge === 'function') {
        return FPSAI.softBrain.homeEdge(npc);
      }
    } catch (e) {}
    return 1;
  }

  /**
   * Nearest Life/civilian peer (not hive tentacle) for gesture Emote.
   */
  function scanPeerNear(npc, opts) {
    opts = opts || {};
    var range = opts.range != null ? opts.range : 6.5;
    if (!npc || !npc.container) return null;
    if (typeof npcs === 'undefined' || !npcs) return null;
    var cx = npc.container.position.x;
    var cz = npc.container.position.z;
    var best = null;
    var bestD = range;
    try {
      for (var i = 0; i < npcs.length; i++) {
        var other = npcs[i];
        if (!other || other === npc || !(other.health > 0)) continue;
        if (other.state === 'dead') continue;
        if (!other.civilian && other.isHostile !== false) continue;
        if (other.factionAnchorId != null) continue;
        if (!other.container) continue;
        var d = Math.hypot(other.container.position.x - cx, other.container.position.z - cz);
        if (d < bestD) {
          bestD = d;
          best = other;
        }
      }
    } catch (e) {}
    if (!best) return null;
    return {
      peer: best,
      dist: bestD,
      pos: {
        x: best.container.position.x,
        y: best.container.position.y,
        z: best.container.position.z
      },
      id: best.eid != null ? best.eid : best.id
    };
  }

  function scanThreat(npc, world) {
    world = world || {};
    try {
      if (FPSAI.alert && typeof FPSAI.alert.scanThreat === 'function') {
        return FPSAI.alert.scanThreat(npc, world) || null;
      }
    } catch (e) {}
    return null;
  }

  function pickPoi(npc, opts) {
    opts = opts || {};
    try {
      if (!FPSAI.pois || typeof FPSAI.pois.pickForNpc !== 'function') return null;
      var plaza = npc && npc._plaza;
      if (plaza && plaza.cd > 0 && !opts.ignoreCd) return null;
      var picked = FPSAI.pois.pickForNpc(npc, {
        kinds: opts.kinds || (FPSAI.pois.PLAZA_KINDS || ['market', 'sign', 'door']),
        range: opts.range != null ? opts.range : 42
      });
      if (!picked || !picked.poi) return null;
      var poi = picked.poi;
      var dist = picked.dist != null ? picked.dist : 999;
      var browseR = poi.browseRange != null ? poi.browseRange : 2.2;
      return {
        id: poi.id,
        dist: dist,
        hot: picked.hot ? 1 : 0,
        near: dist < 22 ? 1 : 0,
        browse: dist <= browseR * 1.15 ? 1 : 0,
        pos: { x: poi.x, y: poi.y || 0, z: poi.z },
        kind: poi.kind || 'market',
        browseRange: browseR,
        poi: poi
      };
    } catch (e) {}
    return null;
  }

  function sampleSense(npc, world) {
    world = world || {};
    var sense = world.sense || {};
    try {
      if (!sense.aware && !sense.seen && npc && npc._sense) sense = npc._sense;
    } catch (e) {}
    return {
      aware: !!sense.aware,
      seen: !!sense.seen,
      hasLos: !!sense.hasLos,
      raw: sense
    };
  }

  /**
   * Unified perception snapshot for SoftBrain NPC profiles.
   * @param {object} npc
   * @param {object} [world] { player, playerDist, sense, nowMs, peerRange, poiRange, skipPeer, skipPoi }
   * @returns {object}
   */
  function sample(npc, world) {
    world = world || {};
    var playerDist = world.playerDist != null ? world.playerDist : 999;
    if (playerDist >= 999 && world.player && npc && npc.container) {
      try {
        var pp = world.player.container ? world.player.container.position : world.player.position;
        if (pp) {
          playerDist = Math.hypot(
            npc.container.position.x - pp.x,
            npc.container.position.z - pp.z
          );
        }
      } catch (e) {}
    }

    var home = getHome(npc);
    var sense = sampleSense(npc, world);
    var threat = scanThreat(npc, {
      player: world.player,
      playerDist: playerDist
    });
    var threatNear = !!(threat && threat.near);

    var poi = null;
    if (!world.skipPoi) {
      poi = pickPoi(npc, {
        range: world.poiRange,
        kinds: world.poiKinds,
        ignoreCd: world.ignorePoiCd
      });
    }

    var peer = null;
    if (!world.skipPeer && !threatNear) {
      peer = scanPeerNear(npc, { range: world.peerRange != null ? world.peerRange : 6.5 });
    }

    return {
      profile: 'perception',
      nowMs: nowMs(world),
      playerDist: playerDist,
      player: world.player || null,
      sense: sense,
      home: home,
      homeEdge: homeEdge(npc),
      threat: threat,
      threatNear: threatNear ? 1 : 0,
      threatPos: threat && threat.pos ? threat.pos : null,
      poi: poi,
      peer: peer,
      peerNear: peer && peer.dist < 6.5 ? 1 : 0,
      peerWaveClose: peer && peer.dist < 5.0 ? 1 : 0
    };
  }

  FPSAI.perception = {
    sample: sample,
    scanPeerNear: scanPeerNear,
    scanThreat: scanThreat,
    pickPoi: pickPoi,
    getHome: getHome,
    homeEdge: homeEdge
  };
})(typeof window !== 'undefined' ? window : this);

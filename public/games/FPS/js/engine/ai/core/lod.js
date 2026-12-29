// engine/ai/core/lod.js — Distance-based AI level of detail (Phase 4).
// Far NPCs/fauna keep moving from cached decisions: the agent stretches the
// decision cadence and (far) reuses the last perception frame instead of
// rebuilding senses every frame. Combat/active states stay full.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var cfg = {
    enabled: true,
    near: 28,
    mid: 68,
    midMul: 2.5,
    farMul: 6,
    faunaNear: 22,
    faunaMid: 55
  };

  function configure(opts) {
    if (!opts) return cfg;
    for (var k in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, k)) cfg[k] = opts[k];
    }
    return cfg;
  }

  function enabled() {
    return !!cfg.enabled;
  }

  function posOf(entity) {
    if (!entity) return null;
    if (entity.container && entity.container.position) return entity.container.position;
    if (entity.group && entity.group.position) return entity.group.position;
    if (entity.position) return entity.position;
    return null;
  }

  function playerPos(player) {
    if (!player) return null;
    if (player.container && player.container.position) return player.container.position;
    if (player.camera && player.camera.position) return player.camera.position;
    if (player.position) return player.position;
    if (player.x != null && player.z != null) return player;
    return null;
  }

  function distToPlayer(entity, player) {
    var a = posOf(entity);
    var b = playerPos(player);
    if (!a || !b) return 0;
    return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
  }

  function isFauna(entity) {
    return !!(entity && entity.group && !entity.container);
  }

  function isActive(entity) {
    if (!entity) return false;
    var st = entity.state;
    if (st === 'chasing' || st === 'attacking' || st === 'fleeing' || st === 'searching') return true;
    if (entity.order && entity.order.type === 'hunt') return true;
    if (entity._aiLodForceFull) return true;
    return false;
  }

  /** Level for an entity relative to the player/camera: 'near' | 'mid' | 'far'. */
  function level(entity, player) {
    if (!cfg.enabled) return 'near';
    var d = distToPlayer(entity, player);
    if (entity) entity._aiLodDist = d;
    var near = isFauna(entity) ? cfg.faunaNear : cfg.near;
    var mid = isFauna(entity) ? cfg.faunaMid : cfg.mid;
    // Active combat/hunt keeps full AI while close/mid; far away it still
    // throttles (tasks keep moving from cached decisions each frame).
    if (isActive(entity) && d <= mid) return 'near';
    if (d <= near) return 'near';
    if (d <= mid) return 'mid';
    return 'far';
  }

  /** Multiplier applied to a profile's decision cadence. */
  function cadenceMul(entity, player) {
    if (!cfg.enabled) return 1;
    var lv = entity && entity._aiLod ? entity._aiLod : level(entity, player);
    if (lv === 'mid') return cfg.midMul;
    if (lv === 'far') return cfg.farMul;
    return 1;
  }

  function shouldRebuildFrame(lv) {
    return lv !== 'far';
  }

  FPSAI.lod = {
    configure: configure,
    config: cfg,
    enabled: enabled,
    level: level,
    cadenceMul: cadenceMul,
    shouldRebuildFrame: shouldRebuildFrame,
    distToPlayer: distToPlayer,
    posOf: posOf
  };
})(typeof window !== 'undefined' ? window : this);

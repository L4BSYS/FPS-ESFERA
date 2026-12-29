// engine/ai/core/actuators.js — Single movement/action actuator layer.
// Every task/brain moves an NPC through this module instead of touching
// input/rotation/moveTo directly. Wraps the existing NPC.moveTo steering,
// detour waypoint and stall watchdog (engine/npcs.js).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function ensureInput(npc) {
    if (!npc) return null;
    if (!npc.input) npc.input = { forward: 0, backward: 0, left: 0, right: 0 };
    return npc.input;
  }

  /** Walk toward a world position (x,z) using the shared steering actuator. */
  function goTo(npc, target, opts) {
    if (!npc || !target) return false;
    var tx = target.x;
    var tz = target.z;
    if (tx == null || tz == null || !isFinite(tx) || !isFinite(tz)) return false;
    if (typeof npc.moveTo === 'function') {
      try {
        npc.moveTo(target, opts);
        return true;
      } catch (e) {
        if (FPSAI.agent) FPSAI.agent.recordError(npc, 'actuator.goTo', e);
      }
    }
    face(npc, target, 0.016, 2.4);
    var input = ensureInput(npc);
    if (input) input.forward = -1;
    return !!input;
  }

  /** Final-approach direct movement (no steering detour around target). */
  function goDirect(npc, target) {
    return goTo(npc, target, { direct: true });
  }

  /** Stop locomotion (presence/sit/rest/work holds). */
  function stop(npc) {
    var input = ensureInput(npc);
    if (!input) return false;
    input.forward = 0;
    input.backward = 0;
    input.left = 0;
    input.right = 0;
    return true;
  }

  /** Turn toward a world position. Uses npc.turnTowards when available. */
  function face(npc, target, dt, rate) {
    if (!npc || !target || !npc.container) return false;
    try {
      if (typeof npc.turnTowards === 'function') {
        npc.turnTowards(target, dt || 0.016, rate || 2.4);
        return true;
      }
      if (typeof THREE !== 'undefined' && THREE.MathUtils) {
        var dx = (target.x || 0) - npc.container.position.x;
        var dz = (target.z || 0) - npc.container.position.z;
        if (Math.abs(dx) + Math.abs(dz) < 1e-6) return true;
        var targetY = Math.atan2(dx, dz);
        var diff = ((targetY - npc.container.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        var step = Math.max(0.2, rate || 2.4) * (dt || 0.016);
        npc.container.rotation.y += Math.max(-step, Math.min(step, diff));
        return true;
      }
    } catch (e) {
      if (FPSAI.agent) FPSAI.agent.recordError(npc, 'actuator.face', e);
    }
    return false;
  }

  /** Mirror a locomotion state on the NPC (idle/wandering/chasing/attacking). */
  function setState(npc, state) {
    if (!npc || !state) return false;
    npc.state = state;
    return true;
  }

  /** Direct drive input helper (legacy steer fallback paths). */
  function drive(npc, forward, backward) {
    var input = ensureInput(npc);
    if (!input) return false;
    input.forward = forward || 0;
    if (backward != null) input.backward = backward || 0;
    return true;
  }

  FPSAI.actuators = {
    goTo: goTo,
    goDirect: goDirect,
    stop: stop,
    face: face,
    setState: setState,
    drive: drive,
    ensureInput: ensureInput
  };
})(typeof window !== 'undefined' ? window : this);

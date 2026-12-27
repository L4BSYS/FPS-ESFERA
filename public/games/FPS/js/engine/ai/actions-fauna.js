// engine/ai/actions-fauna.js — Phase 2 intention runners for fauna.ambient.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function wrapPi(a) {
    return ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  }

  function planarToward(fromX, fromZ, toX, toZ) {
    var dx = toX - fromX;
    var dz = toZ - fromZ;
    var d = Math.hypot(dx, dz) || 1;
    return { dx: dx, dz: dz, d: d, heading: Math.atan2(dx / d, dz / d) };
  }

  /**
   * Compute motion intent for one frame (does not mutate creature).
   * @returns {{ targetHeading, moveSpeed, turnRate, bobRate, bobAmp, ringMul, pollinate }}
   */
  function planFaunaMotion(creature, intention, world, delta) {
    world = world || {};
    delta = delta || 0.016;
    var px = creature.group.position.x;
    var pz = creature.group.position.z;
    var p = world.playerPos || null;
    var now = world.nowMs != null ? world.nowMs : 0;
    var steer = creature.steer || { turn: 0.5, drive: 0.65, bob: 0.5 };
    var out = {
      targetHeading: creature.heading,
      moveSpeed: 0,
      turnRate: 3.5,
      bobRate: 1.1 + (steer.bob || 0.5),
      bobAmp: 0.9,
      ringMul: 1,
      pollinate: false
    };

    if (intention === 'FleeThreat' && p) {
      var away = planarToward(p.x, p.z, px, pz); // from player to self
      out.targetHeading = away.heading;
      out.moveSpeed = 3.4;
      out.turnRate = 8;
      out.bobRate = 1.4;
      out.bobAmp = 0.85;
      return out;
    }

    if (intention === 'Pollinate' && creature.nearNode && creature.nearNode.position) {
      var n = creature.nearNode.position;
      var toN = planarToward(px, pz, n.x, n.z);
      if (toN.d > 3.2) {
        out.targetHeading = toN.heading;
        out.moveSpeed = 1.5;
      } else {
        out.targetHeading = toN.heading + (Math.PI / 2) * (creature.orbitDir || 1);
        out.moveSpeed = 1.0;
      }
      out.pollinate = true;
      out.bobRate = 1.25;
      return out;
    }

    if (intention === 'Investigate' && p) {
      var toP = planarToward(px, pz, p.x, p.z);
      if (toP.d > 5.5) {
        out.targetHeading = toP.heading;
        out.moveSpeed = 1.0;
      } else {
        out.targetHeading = toP.heading + Math.PI / 2;
        out.moveSpeed = 0.45;
      }
      return out;
    }

    if (intention === 'Rest') {
      out.targetHeading = creature.heading + Math.sin(now * 0.0002 + (creature.phase || 0)) * 0.15;
      out.moveSpeed = 0.06;
      out.bobRate = 0.35;
      out.bobAmp = 0.18;
      out.ringMul = 0.3;
      out.turnRate = 1.2;
      return out;
    }

    // Wander (default)
    out.targetHeading = creature.heading + (steer.turn - 0.5) * 3.2 * delta;
    out.moveSpeed = Math.max(0, steer.drive - 0.45) * 2.4 * (creature.speed || 1.2);
    out.bobRate = 1.1 + steer.bob;
    return out;
  }

  /**
   * Apply plan: heading, XZ move, world clamp.
   */
  function applyFaunaMotion(creature, plan, delta) {
    if (!creature || !creature.group || !plan) return;
    delta = delta || 0.016;
    var dh = wrapPi(plan.targetHeading - creature.heading);
    var turnRate = plan.turnRate != null ? plan.turnRate : 3.5;
    creature.heading += dh * Math.min(1, delta * turnRate);
    creature.group.position.x += Math.sin(creature.heading) * plan.moveSpeed * delta;
    creature.group.position.z += Math.cos(creature.heading) * plan.moveSpeed * delta;

    var lim = Math.max(6, (creature.size || 120) / 2 - 6);
    if (creature.group.position.x > lim) { creature.group.position.x = lim; creature.heading += Math.PI * 0.6; }
    if (creature.group.position.x < -lim) { creature.group.position.x = -lim; creature.heading += Math.PI * 0.6; }
    if (creature.group.position.z > lim) { creature.group.position.z = lim; creature.heading += Math.PI * 0.6; }
    if (creature.group.position.z < -lim) { creature.group.position.z = -lim; creature.heading += Math.PI * 0.6; }
  }

  /**
   * Full Phase 2 step: plan + apply + optional pollinate hook.
   * @returns {Object} plan (for visuals)
   */
  function runFaunaIntention(creature, intention, world, delta) {
    var plan = planFaunaMotion(creature, intention || 'Wander', world, delta);
    applyFaunaMotion(creature, plan, delta);
    if (plan.pollinate && creature.nearNode && typeof markFaunaPollinated === 'function') {
      try { markFaunaPollinated(creature.nearNode); } catch (e) {}
    }
    return plan;
  }

  FPSAI.actions = FPSAI.actions || {};
  FPSAI.actions.fauna = {
    planFaunaMotion: planFaunaMotion,
    applyFaunaMotion: applyFaunaMotion,
    runFaunaIntention: runFaunaIntention
  };
})(typeof window !== 'undefined' ? window : this);

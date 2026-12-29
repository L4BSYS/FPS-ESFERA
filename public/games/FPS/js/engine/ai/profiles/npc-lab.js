// engine/ai/profiles/npc-lab.js — Combat Lab NPC profile (motive matrix).
// Declarative spec on the shared AI agent with the flee latch kept as a
// chooser override.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function usesNpcLabProfile(npc) {
    if (!npc || !npc.labEnemy) return false;
    try {
      if (typeof isCombatLabActive === 'function' && !isCombatLabActive()) return false;
    } catch (e) {}
    return !!(FPSAI.intentions && FPSAI.intentions.decideNpcLab &&
      FPSAI.actions && FPSAI.actions.npc && FPSAI.actions.npc.runNpcLabIntention);
  }

  function buildFrame(npc, delta, world) {
    var player = world.player;
    var collidables = world.collidables || [];

    // 4v4v4 SoftBrain: hunt rival base when no fighter in close band
    try {
      if (typeof tickCombatLabBaseHunt === 'function') tickCombatLabBaseHunt(npc);
    } catch (eHunt) {}

    var focus = null;
    var focusDist = 999;
    try {
      focus = npc.selectFocus(player);
      if (!focus || !focus.pos) return null;
      // Engage a superficie exterior de base lab (no centro del volumen)
      try {
        if (typeof combatLabRemapFocusSurface === 'function') {
          focus = combatLabRemapFocusSurface(focus, npc.container.position) || focus;
        }
      } catch (eSurf) {}
      var p0 = npc.container.position;
      if (typeof p0.distanceTo === 'function') {
        focusDist = p0.distanceTo(focus.pos);
      } else {
        focusDist = Math.hypot((p0.x || 0) - (focus.pos.x || 0), (p0.z || 0) - (focus.pos.z || 0));
      }
      npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
      if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
    } catch (e) {
      return null;
    }

    // Lab cage: distance awareness is enough (MOTIVE-BIBLE — no LOS gate).
    // Still sample senseThreat for dist/hasLos debug, then force aware in-range.
    var sense = { aware: false, hasLos: true, dist: focusDist, seen: false, heard: false };
    try {
      if (typeof npc.senseThreat === 'function') {
        sense = npc.senseThreat(player, collidables, delta) || sense;
      }
    } catch (e2) {}
    if (focusDist < (npc.detectionRange || 22)) {
      sense.aware = true;
      sense.dist = focusDist;
      if (sense.hasLos == null) sense.hasLos = true;
    }

    return {
      player: player,
      collidables: collidables,
      focus: focus,
      focusDist: focusDist,
      sense: sense
    };
  }

  var spec = {
    id: 'npc.lab',
    uses: usesNpcLabProfile,
    brain: 'heuristic',
    brainProfile: 'npc.lab',
    cadence: 0.15,
    frame: buildFrame,
    afterDecide: function (npc, decision, frame, delta) {
      // SoftBrain wander steer
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          FPSAI.softBrain.sampleFaunaSteer(npc, decision.context || {}, { blend: 0.4 });
        }
      } catch (e3) {}
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
    },
    buildContext: function (npc, frame) {
      return FPSAI.context.buildNpcLabContext(npc, frame);
    },
    choose: function (npc, ctx, decision, frame) {
      var intention = decision.intention;
      // Flee hysteresis: once latched, keep fleeing until HP recovers past threshold+margin
      // or a short min flee time elapsed with distance opened. Stops flip-flop chase limbo.
      var fleeTh = ctx.fleeThreshold != null ? ctx.fleeThreshold : 0.25;
      if (ctx.hpFrac <= fleeTh && ctx.inDetect) {
        npc._labFleeLatch = true;
      }
      if (npc._labFleeLatch) {
        var fleeT = npc._labFleeT || 0;
        var recovered = ctx.hpFrac > fleeTh + 0.14;
        var escaped = fleeT > 1.2 && frame.focusDist > Math.max(8, (npc.detectionRange || 22) * 0.45);
        var timedOut = fleeT > 4.5 && ctx.hpFrac > fleeTh;
        if (recovered || escaped || timedOut) {
          npc._labFleeLatch = false;
          npc._labFleeT = 0;
        } else {
          intention = 'FleeThreat';
        }
      }
      return intention;
    },
    intentions: ['FleeThreat', 'EngageThreat', 'Wander'],
    runner: function (npc, intention, frame, delta, extra) {
      return FPSAI.actions.npc.runNpcLabIntention(npc, intention, {
        player: frame.player,
        collidables: frame.collidables,
        focus: frame.focus,
        context: extra.context,
        sense: frame.sense
      }, delta);
    },
    loco: function (intention, npc, frame, ctx, decision) {
      var loco = (decision && decision.feedback && decision.feedback.loco) || 'wander';
      if (intention === 'FleeThreat') loco = 'flee';
      else if (intention === 'EngageThreat') loco = npc.state === 'attacking' ? 'attack' : 'chase';
      return loco;
    }
  };

  FPSAI.agent.defineProfile('npcLab', spec);
})(typeof window !== 'undefined' ? window : this);

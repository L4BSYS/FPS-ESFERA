// engine/ai/profiles/npc-lab.js — Combat Lab NPC profile (motive matrix).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function syncLoco(npc, loco) {
    try {
      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(npc, 0, loco || 'wander');
    } catch (e) {}
  }

  /**
   * Full frame for labEnemy NPCs.
   * @returns {boolean} true if AI handled this frame
   */
  function stepNpcLab(npc, delta, world) {
    if (!npc || !world || !world.player) return false;
    if (!FPSAI.intentions || !FPSAI.intentions.decideNpcLab) return false;
    if (!FPSAI.actions || !FPSAI.actions.npc || !FPSAI.actions.npc.runNpcLabIntention) return false;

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
      if (!focus || !focus.pos) return false;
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
      return false;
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

    var decideWorld = {
      player: player,
      collidables: collidables,
      focus: focus,
      focusDist: focusDist,
      sense: sense
    };

    npc._aiTickAcc = (npc._aiTickAcc || 0) + (delta || 0);
    var due = npc._aiTickAcc >= 0.15 || !npc._aiDecision;
    var decision = npc._aiDecision;
    if (due) {
      npc._aiTickAcc = 0;
      decision = FPSAI.intentions.decideNpcLab(npc, decideWorld, {});
      npc._aiDecision = decision;
      // SoftBrain wander steer
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          FPSAI.softBrain.sampleFaunaSteer(npc, decision.context || {}, { blend: 0.4 });
        }
      } catch (e3) {}
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
    }
    if (!decision) return false;

    // Re-bind fresh context distances each frame for strike band
    var ctx = FPSAI.context.buildNpcLabContext(npc, decideWorld);
    decision.context = ctx;

    // If Engage but context says out of detect, fall through motives next tick;
    // still run current intention with fresh ctx.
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
      var escaped = fleeT > 1.2 && focusDist > Math.max(8, (npc.detectionRange || 22) * 0.45);
      var timedOut = fleeT > 4.5 && ctx.hpFrac > fleeTh;
      if (recovered || escaped || timedOut) {
        npc._labFleeLatch = false;
        npc._labFleeT = 0;
      } else {
        intention = 'FleeThreat';
      }
    }

    var ok = FPSAI.actions.npc.runNpcLabIntention(npc, intention, {
      player: player,
      collidables: collidables,
      focus: focus,
      context: ctx,
      sense: sense
    }, delta);

    var loco = (decision.feedback && decision.feedback.loco) || 'wander';
    if (intention === 'FleeThreat') loco = 'flee';
    else if (intention === 'EngageThreat') loco = npc.state === 'attacking' ? 'attack' : 'chase';
    syncLoco(npc, loco);

    npc._aiIntention = intention;
    return !!ok;
  }

  function usesNpcLabProfile(npc) {
    if (!npc || !npc.labEnemy) return false;
    try {
      if (typeof isCombatLabActive === 'function' && !isCombatLabActive()) return false;
    } catch (e) {}
    return !!(FPSAI.profiles && FPSAI.profiles.npcLab);
  }

  FPSAI.profiles = FPSAI.profiles || {};
  FPSAI.profiles.npcLab = {
    id: 'npc.lab',
    step: stepNpcLab,
    uses: usesNpcLabProfile
  };
})(typeof window !== 'undefined' ? window : this);

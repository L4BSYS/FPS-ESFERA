// engine/ai/profiles/fauna-ambient.js — fauna.ambient profile (Phase 2).
// Motives → intention → label + SoftBrain steer; movement via actions-fauna runners.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  /**
   * Decide at ~5 Hz: motives, intention, feedback, SoftBrain wander steer.
   */
  function tickFaunaAmbient(creature, delta, world) {
    if (!creature || !FPSAI.intentions || !FPSAI.intentions.decideFauna) return null;
    creature._aiTickAcc = (creature._aiTickAcc || 0) + (delta || 0);
    var due = creature._aiTickAcc >= 0.2 || !creature._aiDecision;
    if (!due) return creature._aiDecision || null;
    creature._aiTickAcc = 0;

    var decision = FPSAI.intentions.decideFauna(creature, world || {});
    creature._aiDecision = decision;

    // SoftBrain wander personality (replaces NeuralNetwork activate)
    try {
      if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
        FPSAI.softBrain.sampleFaunaSteer(creature, decision.context || {}, {});
      }
    } catch (e) {}

    if (FPSAI.feedback) {
      FPSAI.feedback.applyFaunaFeedback(creature, decision);
      if (FPSAI.feedback.attachAiDebug) {
        var legacy = legacyFaunaState(creature, world || {});
        FPSAI.feedback.attachAiDebug(creature, decision, legacy);
      }
    }
    return decision;
  }

  /**
   * Phase 2 frame: tick decision + run intention motion.
   * @returns {{ decision, plan, stateKey }}
   */
  function stepFaunaAmbient(creature, delta, world) {
    world = world || {};
    var decision = tickFaunaAmbient(creature, delta, world);
    var intention = (decision && decision.intention) || 'Wander';
    var plan = null;
    if (FPSAI.actions && FPSAI.actions.fauna && FPSAI.actions.fauna.runFaunaIntention) {
      plan = FPSAI.actions.fauna.runFaunaIntention(creature, intention, world, delta);
    }
    var stateKey = (decision && decision.feedback && decision.feedback.stateKey) || creature.state || 'explorando';
    return { decision: decision, plan: plan, stateKey: stateKey, intention: intention };
  }

  /** Parity helper vs old if/else (debug only). */
  function legacyFaunaState(creature, world) {
    world = world || {};
    var p = world.playerPos;
    var px = creature.group ? creature.group.position.x : 0;
    var pz = creature.group ? creature.group.position.z : 0;
    var dPlayer = 9997;
    if (p) dPlayer = Math.hypot(px - p.x, pz - p.z);
    var ambient = world.ambient != null ? world.ambient : 0.5;
    var now = world.nowMs != null ? world.nowMs : (typeof performance !== 'undefined' ? performance.now() : 0);
    var dark = ambient < 0.24;
    if (dPlayer < 4.2) return 'asustada';
    if (creature.nearNode) return 'polinizando';
    if (ambient > 0.42 && dPlayer > 14 && Math.sin(now * 0.00013 + (creature.phase || 0)) > 0.35) {
      return 'dormida';
    }
    if (dark && dPlayer > 5 && dPlayer < 18) return 'curiosa';
    return 'explorando';
  }

  FPSAI.profiles = FPSAI.profiles || {};
  FPSAI.profiles.faunaAmbient = {
    id: 'fauna.ambient',
    tick: tickFaunaAmbient,
    step: stepFaunaAmbient,
    legacyFaunaState: legacyFaunaState
  };
})(typeof window !== 'undefined' ? window : this);

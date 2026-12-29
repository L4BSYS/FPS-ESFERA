// engine/ai/profiles/fauna-ambient.js — fauna.ambient profile (Phase 2).
// Declarative spec on the shared AI agent: heuristic brain (motives) ->
// fauna action runner -> SoftBrain steer; movement via actions-fauna runners.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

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

  /**
   * Decide at ~5 Hz: motives, intention, feedback, SoftBrain wander steer.
   * Kept for tests/tools; the live path is the profile step below.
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
        FPSAI.feedback.attachAiDebug(creature, decision, legacyFaunaState(creature, world || {}));
      }
    }
    return decision;
  }

  var faunaSpec = {
    id: 'fauna.ambient',
    requirePlayer: false,
    noLoco: true,
    alive: function (creature) { return !!creature; },
    uses: function (creature) { return !!(creature && creature.group); },
    brain: 'heuristic',
    brainProfile: 'fauna.ambient',
    cadence: 0.2,
    frame: function (creature, delta, world) { return world || {}; },
    afterDecide: function (creature, decision, frame, delta) {
      // SoftBrain wander personality (replaces NeuralNetwork activate)
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          FPSAI.softBrain.sampleFaunaSteer(creature, decision.context || {}, {});
        }
      } catch (e) {}
      if (FPSAI.feedback) {
        FPSAI.feedback.applyFaunaFeedback(creature, decision);
        if (FPSAI.feedback.attachAiDebug) {
          FPSAI.feedback.attachAiDebug(creature, decision, legacyFaunaState(creature, frame));
        }
      }
    },
    intentions: ['FleeThreat', 'Pollinate', 'Rest', 'Investigate', 'Wander'],
    runner: function (creature, intention, frame, delta) {
      var plan = null;
      if (FPSAI.actions && FPSAI.actions.fauna && FPSAI.actions.fauna.runFaunaIntention) {
        plan = FPSAI.actions.fauna.runFaunaIntention(creature, intention, frame, delta);
      }
      creature._aiLastPlan = plan || null;
      return { ok: !!plan, plan: plan };
    }
  };

  if (FPSAI.agent && FPSAI.agent.defineProfile) {
    var faunaProfile = FPSAI.agent.defineProfile('faunaAmbient', faunaSpec);
    // Public contract used by modes/neural-fauna.js: returns decision/plan/stateKey.
    faunaProfile.step = function (creature, delta, world) {
      try {
        faunaProfile.spec && FPSAI.agent.runProfile(creature, delta, world || {}, faunaProfile);
      } catch (eStep) {}
      var decision = creature._aiDecision || null;
      var intention = (decision && decision.intention) || 'Wander';
      var plan = creature._aiLastPlan || null;
      var stateKey = (decision && decision.feedback && decision.feedback.stateKey) ||
        creature.state || 'explorando';
      return { decision: decision, plan: plan, stateKey: stateKey, intention: intention };
    };
    faunaProfile.tick = tickFaunaAmbient;
    faunaProfile.legacyFaunaState = legacyFaunaState;
  } else {
    // Fallback when core/agent is not loaded (older bundles).
    FPSAI.profiles = FPSAI.profiles || {};
    FPSAI.profiles.faunaAmbient = {
      id: 'fauna.ambient',
      tick: tickFaunaAmbient,
      step: function (creature, delta, world) {
        world = world || {};
        var decision = tickFaunaAmbient(creature, delta, world);
        var intention = (decision && decision.intention) || 'Wander';
        var plan = null;
        if (FPSAI.actions && FPSAI.actions.fauna && FPSAI.actions.fauna.runFaunaIntention) {
          plan = FPSAI.actions.fauna.runFaunaIntention(creature, intention, world, delta);
        }
        var stateKey = (decision && decision.feedback && decision.feedback.stateKey) ||
          creature.state || 'explorando';
        return { decision: decision, plan: plan, stateKey: stateKey, intention: intention };
      },
      legacyFaunaState: legacyFaunaState
    };
  }
})(typeof window !== 'undefined' ? window : this);

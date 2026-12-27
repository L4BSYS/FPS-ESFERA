// engine/ai/feedback.js — apply FeedbackSpec to agents (fauna labels first).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  /**
   * Apply fauna label from intention feedback.
   * Uses existing paintFaunaLabel / setState when available.
   */
  function applyFaunaFeedback(creature, decision) {
    if (!creature || !decision || !decision.feedback) return;
    var key = decision.feedback.stateKey || 'explorando';
    if (typeof creature.setState === 'function') {
      creature.setState(key);
    }
  }

  /**
   * Store debug snapshot on the agent (dev / parity checks).
   */
  function attachAiDebug(agent, decision, legacyState) {
    if (!agent || !decision) return;
    agent._aiIntention = decision.intention;
    agent._aiMotives = decision.motives;
    agent._aiRaw = decision.raw;
    agent._aiLegacyState = legacyState || null;
    agent._aiParity = !legacyState || !decision.feedback
      ? null
      : (legacyState === decision.feedback.stateKey);
    // SoftBrain combat probe (lab ranged): why shoot / hold / chase
    try {
      var ctx = decision.context || {};
      agent._aiCtxArmed = ctx.armed || 0;
      agent._aiCtxCanShoot = ctx.canShoot || 0;
      agent._aiCtxMag = ctx.magLeft != null ? ctx.magLeft : null;
      agent._aiCtxInGun = ctx.inGunRange || 0;
    } catch (e) {}
  }

  FPSAI.feedback = {
    applyFaunaFeedback: applyFaunaFeedback,
    attachAiDebug: attachAiDebug
  };
})(typeof window !== 'undefined' ? window : this);

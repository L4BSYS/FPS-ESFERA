// engine/ai/motives.js — raw motive scores + SoftBrain bias.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function scoreFaunaRaw(ctx) {
    ctx = ctx || {};
    return {
      safety: ctx.threatClose ? 1 : 0,
      forage: ctx.resourceNear ? 1 : 0,
      rest: (ctx.bright && ctx.alone && ctx.restPulse) ? 1 : 0,
      curiosity: (ctx.dark && ctx.threatMid) ? 1 : 0,
      wander: 0.35
    };
  }

  function scoreNpcLabRaw(ctx) {
    ctx = ctx || {};
    var wounded = (ctx.hpFrac != null && ctx.fleeThreshold != null)
      ? (ctx.hpFrac <= ctx.fleeThreshold) : false;
    var fk = ctx.focusKind;
    var hasThreat = !!(fk === 'player' || fk === 'npc' || fk === 'anchor' || fk === 'base');
    var threatNear = !!(hasThreat && (ctx.aware || ctx.inDetect || ctx.baseFocus));
    return {
      safety: (wounded && threatNear) ? 1 : 0,
      aggression: threatNear ? 1 : 0,
      wander: 0.3
    };
  }

  function scoreNpcHostileRaw(ctx) {
    ctx = ctx || {};
    var wounded = (ctx.hpFrac != null && ctx.fleeThreshold != null)
      ? (ctx.hpFrac <= ctx.fleeThreshold) : false;
    var threatNear = !!(ctx.aware || ctx.inDetect || ctx.baseFocus);
    var aggression = 0;
    if (ctx.baseFocus) aggression = 1;
    else if (ctx.aware && (ctx.enemyPlayer || ctx.focusKind === 'npc')) aggression = 1;
    return {
      safety: (wounded && threatNear) ? 1 : 0,
      aggression: aggression,
      curiosity: (ctx.hasLastKnown && !ctx.aware) ? 1 : 0,
      wander: 0.3
    };
  }

  function scoreNpcHiveRaw(ctx) {
    ctx = ctx || {};
    return {
      safety: ctx.woundedHome ? 1 : 0,
      aggression: (ctx.mayFight && ctx.threatInEngage && !ctx.woundedHome) ? 1 : 0,
      duty: ctx.hasDutyOrder ? 1 : 0,
      wander: 0.2
    };
  }

  function scoreNpcCivilianRaw(ctx) {
    ctx = ctx || {};
    return {
      social: ctx.socialRaw != null ? ctx.socialRaw : (ctx.nearPlayer ? 0.7 : 0),
      rest: ctx.restRaw != null ? ctx.restRaw : 0,
      work: ctx.workReady ? 0.85 : 0,
      curiosity: ctx.curiosityRaw != null ? ctx.curiosityRaw : 0,
      wander: 0.35
    };
  }

  function scoreMotives(profileId, ctx, opts) {
    opts = opts || {};
    var raw;
    var preset = 'faunaAmbient';
    if (profileId === 'fauna.ambient' || profileId === 'faunaAmbient') {
      raw = scoreFaunaRaw(ctx);
      preset = 'faunaAmbient';
    } else if (profileId === 'npc.lab' || profileId === 'npcLab') {
      raw = scoreNpcLabRaw(ctx);
      preset = 'npcLab';
    } else if (profileId === 'npc.hostile' || profileId === 'npcHostile') {
      raw = scoreNpcHostileRaw(ctx);
      preset = 'npcHostile';
    } else if (profileId === 'npc.hive' || profileId === 'npcHive') {
      raw = scoreNpcHiveRaw(ctx);
      preset = 'npcHive';
    } else if (profileId === 'npc.civilian' || profileId === 'npcCivilian') {
      raw = scoreNpcCivilianRaw(ctx);
      preset = 'npcCivilian';
    } else {
      raw = scoreFaunaRaw(ctx);
    }
    var biasFn = FPSAI.softBrain && FPSAI.softBrain.biasMotives;
    var motives = biasFn
      ? biasFn(raw, opts.weights || preset, { rng: opts.rng })
      : raw;
    return { raw: raw, motives: motives, preset: preset };
  }

  FPSAI.motives = {
    scoreFaunaRaw: scoreFaunaRaw,
    scoreNpcLabRaw: scoreNpcLabRaw,
    scoreNpcHostileRaw: scoreNpcHostileRaw,
    scoreNpcHiveRaw: scoreNpcHiveRaw,
    scoreNpcCivilianRaw: scoreNpcCivilianRaw,
    scoreMotives: scoreMotives
  };
})(typeof window !== 'undefined' ? window : this);

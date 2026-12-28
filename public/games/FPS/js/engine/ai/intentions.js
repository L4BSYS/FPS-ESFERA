// engine/ai/intentions.js — pick primary intention from motives.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var FAUNA_FEEDBACK = {
    FleeThreat: { stateKey: 'asustada', loco: 'flee', sfxMood: 'alert' },
    Pollinate: { stateKey: 'polinizando', loco: 'work', sfxMood: 'curious' },
    Rest: { stateKey: 'dormida', loco: 'idle', sfxMood: 'quiet' },
    Investigate: { stateKey: 'curiosa', loco: 'wander', sfxMood: 'curious' },
    Wander: { stateKey: 'explorando', loco: 'wander', sfxMood: 'explore' }
  };

  var NPC_LAB_FEEDBACK = {
    FleeThreat: { stateKey: 'fleeing', loco: 'flee' },
    EngageThreat: { stateKey: 'chasing', loco: 'chase' },
    Wander: { stateKey: 'wandering', loco: 'wander' }
  };

  var NPC_HOSTILE_FEEDBACK = {
    FleeThreat: { stateKey: 'fleeing', loco: 'flee' },
    EngageThreat: { stateKey: 'chasing', loco: 'chase' },
    Investigate: { stateKey: 'searching', loco: 'chase' },
    Wander: { stateKey: 'wandering', loco: 'wander' }
  };

  var NPC_HIVE_FEEDBACK = {
    ReturnHome: { stateKey: 'wandering', loco: 'wander' },
    EngageThreat: { stateKey: 'chasing', loco: 'chase' },
    HuntApproach: { stateKey: 'wandering', loco: 'chase' },
    GuardPost: { stateKey: 'idle', loco: 'idle' },
    Patrol: { stateKey: 'wandering', loco: 'wander' },
    Rest: { stateKey: 'idle', loco: 'idle' },
    Work: { stateKey: 'wandering', loco: 'work' },
    Wander: { stateKey: 'wandering', loco: 'wander' }
  };

  var ORDER_TO_INTENTION = {
    guard: 'GuardPost',
    patrol: 'Patrol',
    rest: 'Rest',
    work: 'Work',
    returnHome: 'ReturnHome',
    hunt: 'HuntApproach'
  };

  var NPC_CIVILIAN_FEEDBACK = {
    Alert: { stateKey: 'wandering', loco: 'flee' },
    Emote: { stateKey: 'idle', loco: 'idle' },
    Sit: { stateKey: 'idle', loco: 'idle' },
    Work: { stateKey: 'wandering', loco: 'work' },
    BrowsePoi: { stateKey: 'wandering', loco: 'wander' },
    Wander: { stateKey: 'wandering', loco: 'wander' }
  };

  function pickFaunaIntention(motives) {
    motives = motives || {};
    if ((motives.safety || 0) >= 0.5) return 'FleeThreat';
    if ((motives.forage || 0) >= 0.5) return 'Pollinate';
    if ((motives.rest || 0) >= 0.5) return 'Rest';
    if ((motives.curiosity || 0) >= 0.5) return 'Investigate';
    return 'Wander';
  }

  function pickNpcLabIntention(motives) {
    motives = motives || {};
    if ((motives.safety || 0) >= 0.5) return 'FleeThreat';
    if ((motives.aggression || 0) >= 0.5) return 'EngageThreat';
    return 'Wander';
  }

  function pickNpcHostileIntention(motives) {
    motives = motives || {};
    if ((motives.safety || 0) >= 0.5) return 'FleeThreat';
    if ((motives.aggression || 0) >= 0.5) return 'EngageThreat';
    if ((motives.curiosity || 0) >= 0.5) return 'Investigate';
    return 'Wander';
  }

  function pickNpcHiveIntention(motives, ctx) {
    motives = motives || {};
    ctx = ctx || {};
    if ((motives.safety || 0) >= 0.5) return 'ReturnHome';
    // Sin foco valido (p.ej. jugador aliado visto pero filtrado) el Engage
    // pelea contra la nada y nunca camina a la caza: va por duty/HuntApproach.
    if ((motives.aggression || 0) >= 0.5 &&
        (ctx.focusKind === 'player' || ctx.focusKind === 'npc' ||
         ctx.focusKind === 'base' || ctx.focusKind === 'anchor')) return 'EngageThreat';
    if ((motives.duty || 0) >= 0.5) {
      var mapped = ORDER_TO_INTENTION[ctx.orderType];
      if (mapped) return mapped;
    }
    return 'Wander';
  }

  function pickNpcCivilianIntention(motives, ctx) {
    motives = motives || {};
    ctx = ctx || {};
    // Threat → shared Alert macro (recoil), not combat
    if (ctx.threatNear) return 'Alert';
    // Gesture: player close, or peer townie close (no conversation)
    if ((motives.social || 0) >= 0.5 && (ctx.waveClose || ctx.peerWaveClose)) return 'Emote';
    if ((motives.social || 0) >= 0.65 && (ctx.talkClose || ctx.peerNear)) return 'Emote';
    // At market stall: Work mime beats idle Browse (plaza job beat)
    if ((motives.work || 0) >= 0.5 && ctx.stallNear) return 'Work';
    if ((motives.curiosity || 0) >= 0.5 && ctx.poiId) return 'BrowsePoi';
    if ((motives.work || 0) >= 0.5) return 'Work';
    if ((motives.rest || 0) >= 0.5) return 'Sit';
    return 'Wander';
  }

  function pickIntention(profileId, motives, ctx) {
    if (profileId === 'npc.civilian' || profileId === 'npcCivilian') {
      return pickNpcCivilianIntention(motives, ctx);
    }
    if (profileId === 'npc.hive' || profileId === 'npcHive') {
      return pickNpcHiveIntention(motives, ctx);
    }
    if (profileId === 'npc.hostile' || profileId === 'npcHostile') {
      return pickNpcHostileIntention(motives);
    }
    if (profileId === 'npc.lab' || profileId === 'npcLab') {
      return pickNpcLabIntention(motives);
    }
    return pickFaunaIntention(motives);
  }

  function feedbackForIntention(intention, profileId) {
    if (profileId === 'npc.civilian' || profileId === 'npcCivilian') {
      return NPC_CIVILIAN_FEEDBACK[intention] || NPC_CIVILIAN_FEEDBACK.Wander;
    }
    if (profileId === 'npc.hive' || profileId === 'npcHive') {
      return NPC_HIVE_FEEDBACK[intention] || NPC_HIVE_FEEDBACK.Wander;
    }
    if (profileId === 'npc.hostile' || profileId === 'npcHostile') {
      return NPC_HOSTILE_FEEDBACK[intention] || NPC_HOSTILE_FEEDBACK.Wander;
    }
    if (profileId === 'npc.lab' || profileId === 'npcLab') {
      return NPC_LAB_FEEDBACK[intention] || NPC_LAB_FEEDBACK.Wander;
    }
    return FAUNA_FEEDBACK[intention] || FAUNA_FEEDBACK.Wander;
  }

  function decideFauna(creature, world, opts) {
    var ctx = FPSAI.context.buildFaunaContext(creature, world);
    var scored = FPSAI.motives.scoreMotives('fauna.ambient', ctx, opts);
    var intention = pickFaunaIntention(scored.motives);
    return {
      context: ctx,
      raw: scored.raw,
      motives: scored.motives,
      intention: intention,
      feedback: feedbackForIntention(intention, 'fauna.ambient')
    };
  }

  function decideNpcLab(npc, world, opts) {
    var ctx = FPSAI.context.buildNpcLabContext(npc, world);
    var scored = FPSAI.motives.scoreMotives('npc.lab', ctx, opts);
    var intention = pickNpcLabIntention(scored.motives);
    var feedback = feedbackForIntention(intention, 'npc.lab');
    if (intention === 'EngageThreat') {
      feedback = ctx.inStrike
        ? { stateKey: 'attacking', loco: 'attack' }
        : { stateKey: 'chasing', loco: 'chase' };
    }
    return {
      context: ctx,
      raw: scored.raw,
      motives: scored.motives,
      intention: intention,
      feedback: feedback
    };
  }

  function decideNpcHostile(npc, world, opts) {
    var ctx = FPSAI.context.buildNpcHostileContext(npc, world);
    var scored = FPSAI.motives.scoreMotives('npc.hostile', ctx, opts);
    var intention = pickNpcHostileIntention(scored.motives);
    var feedback = feedbackForIntention(intention, 'npc.hostile');
    if (intention === 'EngageThreat') {
      feedback = ctx.inStrike
        ? { stateKey: 'attacking', loco: 'attack' }
        : { stateKey: 'chasing', loco: 'chase' };
    }
    return {
      context: ctx,
      raw: scored.raw,
      motives: scored.motives,
      intention: intention,
      feedback: feedback
    };
  }

  function decideNpcHive(npc, world, opts) {
    var ctx = FPSAI.context.buildNpcHiveContext(npc, world);
    var scored = FPSAI.motives.scoreMotives('npc.hive', ctx, opts);
    var intention = pickNpcHiveIntention(scored.motives, ctx);
    var feedback = feedbackForIntention(intention, 'npc.hive');
    if (intention === 'EngageThreat') {
      feedback = ctx.inStrike
        ? { stateKey: 'attacking', loco: 'attack' }
        : { stateKey: 'chasing', loco: 'chase' };
    }
    return {
      context: ctx,
      raw: scored.raw,
      motives: scored.motives,
      intention: intention,
      feedback: feedback
    };
  }

  function decideNpcCivilian(npc, world, opts) {
    var ctx = FPSAI.context.buildNpcCivilianContext(npc, world);
    var scored = FPSAI.motives.scoreMotives('npc.civilian', ctx, opts);
    var intention = pickNpcCivilianIntention(scored.motives, ctx);
    return {
      context: ctx,
      raw: scored.raw,
      motives: scored.motives,
      intention: intention,
      feedback: feedbackForIntention(intention, 'npc.civilian')
    };
  }

  FPSAI.intentions = {
    FAUNA_FEEDBACK: FAUNA_FEEDBACK,
    NPC_LAB_FEEDBACK: NPC_LAB_FEEDBACK,
    NPC_HOSTILE_FEEDBACK: NPC_HOSTILE_FEEDBACK,
    NPC_HIVE_FEEDBACK: NPC_HIVE_FEEDBACK,
    NPC_CIVILIAN_FEEDBACK: NPC_CIVILIAN_FEEDBACK,
    ORDER_TO_INTENTION: ORDER_TO_INTENTION,
    pickFaunaIntention: pickFaunaIntention,
    pickNpcLabIntention: pickNpcLabIntention,
    pickNpcHostileIntention: pickNpcHostileIntention,
    pickNpcHiveIntention: pickNpcHiveIntention,
    pickNpcCivilianIntention: pickNpcCivilianIntention,
    pickIntention: pickIntention,
    feedbackForIntention: feedbackForIntention,
    decideFauna: decideFauna,
    decideNpcLab: decideNpcLab,
    decideNpcHostile: decideNpcHostile,
    decideNpcHive: decideNpcHive,
    decideNpcCivilian: decideNpcCivilian
  };
})(typeof window !== 'undefined' ? window : this);

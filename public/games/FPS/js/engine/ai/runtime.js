// engine/ai/runtime.js — profile dispatch + slim legacy fallback (out of npc.js).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  /** Ordered SoftBrain profiles for NPC.updateAI */
  var NPC_PROFILE_ORDER = ['npcLab', 'npcHive', 'npcCivilian', 'npcHostile'];

  function dispatchNpcProfiles(npc, delta, world) {
    if (!npc || !FPSAI.profiles) return false;
    for (var i = 0; i < NPC_PROFILE_ORDER.length; i++) {
      var key = NPC_PROFILE_ORDER[i];
      var prof = FPSAI.profiles[key];
      if (!prof || typeof prof.uses !== 'function' || typeof prof.step !== 'function') continue;
      try {
        if (prof.uses(npc) && prof.step(npc, delta, world)) return true;
      } catch (e) {}
    }
    return false;
  }

  /**
   * When no profile claims the NPC: combat via hostile runners, else SoftBrain wander.
   */
  function stepNpcFallback(npc, delta, world) {
    if (!npc || !world || !world.player) return false;
    var player = world.player;
    var collidables = world.collidables || [];

    try {
      if (typeof hiveEnforceFightAuthority === 'function') hiveEnforceFightAuthority(npc);
    } catch (e) {}

    var focus = null;
    var focusDist = 999;
    try {
      focus = npc.selectFocus(player);
      if (focus && focus.pos) {
        focusDist = npc.container.position.distanceTo(focus.pos);
        npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
        if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
      }
    } catch (e2) {}

    var playerDist = 999;
    try {
      playerDist = npc.container.position.distanceTo(player.container.position);
    } catch (e3) {}

    var sense = { seen: false, heard: false, aware: false, dist: playerDist, lastKnownT: 0 };
    try {
      if (typeof npc.senseThreat === 'function') {
        sense = npc.senseThreat(player, collidables, delta);
      }
    } catch (e4) {}

    var worldFb = {
      player: player,
      collidables: collidables,
      focus: focus,
      focusDist: focusDist,
      sense: sense
    };
    var ctxFb = {
      focusDist: focusDist,
      fists: 0,
      strikeReach: npc.attackRange || 1.4,
      inStrike: 0,
      outOfStrike: 1,
      baseFocus: 0
    };
    try {
      if (FPSAI.context && FPSAI.context.buildNpcHostileContext) {
        ctxFb = FPSAI.context.buildNpcHostileContext(npc, worldFb);
      }
    } catch (e5) {}

    var combatState = npc.state === 'chasing' || npc.state === 'attacking' ||
      npc.state === 'fleeing' || npc.state === 'searching';
    var wantFight = combatState || (npc.isHostile && sense.aware &&
      (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(npc)));

    if (wantFight && FPSAI.actions && FPSAI.actions.npc &&
        typeof FPSAI.actions.npc.runNpcHostileIntention === 'function') {
      var intention = 'EngageThreat';
      if (npc.state === 'fleeing') intention = 'FleeThreat';
      else if (npc.state === 'searching') intention = 'Investigate';
      else if (!sense.aware && npc.lastKnownPlayerPos && (npc._lastKnownT || 0) > 0) {
        intention = 'Investigate';
      }
      FPSAI.actions.npc.runNpcHostileIntention(npc, intention, {
        player: player,
        collidables: collidables,
        focus: focus,
        context: ctxFb,
        sense: sense
      }, delta);
    } else {
      if (npc.state !== 'idle' && npc.state !== 'wandering') npc.state = 'wandering';
      try {
        if (FPSAI.softBrain) {
          FPSAI.softBrain.sampleFaunaSteer(npc, {}, { blend: 0.3 });
          if (FPSAI.softBrain.syncBrainOutFromSteer) FPSAI.softBrain.syncBrainOutFromSteer(npc);
        }
      } catch (e6) {}
      var steer = npc.steer || { turn: 0.5, drive: 0.65 };
      npc.container.rotation.y += (steer.turn - 0.5) * 2.0 * delta;
      try { npc.smartAvoidance(collidables, player); } catch (e7) {}
      try { if (typeof npc.tryBreakBlockAhead === 'function') npc.tryBreakBlockAhead(); } catch (e8) {}
      if ((steer.drive || 0) > 0.5) npc.input.forward = -1;
      var sitHold = false;
      try {
        if (typeof updateNpcPresence === 'function') {
          sitHold = !!updateNpcPresence(npc, player, delta);
        }
      } catch (e9) {}
      if (sitHold) {
        npc.input.forward = 0;
        npc.input.backward = 0;
        npc.input.left = 0;
        npc.input.right = 0;
        npc.state = 'idle';
      }
      try {
        if (typeof tickNpcLocoColor === 'function') {
          tickNpcLocoColor(npc, delta, sitHold ? 'idle' : 'wander');
        }
      } catch (e10) {}
      try {
        if (typeof syncNpcGunAlert === 'function') {
          syncNpcGunAlert(npc, sense.dist, false, !!sense.aware);
        }
      } catch (e11) {}
    }

    try {
      if (typeof hiveSyncCombatEdge === 'function') hiveSyncCombatEdge(npc);
    } catch (e12) {}
    return true;
  }

  /** Full AI frame: profiles then fallback. */
  function stepNpcAI(npc, delta, world) {
    if (dispatchNpcProfiles(npc, delta, world)) return true;
    return stepNpcFallback(npc, delta, world);
  }

  FPSAI.runtime = {
    NPC_PROFILE_ORDER: NPC_PROFILE_ORDER,
    dispatchNpcProfiles: dispatchNpcProfiles,
    stepNpcFallback: stepNpcFallback,
    stepNpcAI: stepNpcAI
  };
})(typeof window !== 'undefined' ? window : this);

// engine/ai/profiles/npc-hostile.js — playground / lone hostile NPC profile.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function isHiveTentacle(npc) {
    try {
      if (typeof npcIsHiveTentacle === 'function') return !!npcIsHiveTentacle(npc);
    } catch (e) {}
    return !!(npc && npc.factionAnchorId != null);
  }

  function syncLoco(npc, loco) {
    try {
      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(npc, 0, loco || 'wander');
    } catch (e) {}
  }

  function focusDistOf(npc, focus) {
    if (!npc || !npc.container || !focus || !focus.pos) return 999;
    var p0 = npc.container.position;
    if (typeof p0.distanceTo === 'function') return p0.distanceTo(focus.pos);
    return Math.hypot((p0.x || 0) - (focus.pos.x || 0), (p0.z || 0) - (focus.pos.z || 0));
  }

  function usesNpcHostileProfile(npc) {
    if (!npc || !npc.isHostile) return false;
    if (npc.labEnemy) return false;
    if (isHiveTentacle(npc)) return false;
    return !!(FPSAI.profiles && FPSAI.profiles.npcHostile &&
      FPSAI.intentions && FPSAI.intentions.decideNpcHostile &&
      FPSAI.actions && FPSAI.actions.npc && FPSAI.actions.npc.runNpcHostileIntention);
  }

  /**
   * @returns {boolean} true if handled
   */
  function stepNpcHostile(npc, delta, world) {
    if (!usesNpcHostileProfile(npc)) return false;
    if (!world || !world.player) return false;

    var player = world.player;
    var collidables = world.collidables || [];

    var focus = null;
    var focusDist = 999;
    try {
      focus = npc.selectFocus(player);
      if (!focus || !focus.pos) return false;
      focusDist = focusDistOf(npc, focus);
      npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
      if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
    } catch (e) {
      return false;
    }

    var sense = { aware: false, seen: false, hasLos: false, dist: focusDist };
    try {
      if (typeof npc.senseThreat === 'function') {
        sense = npc.senseThreat(player, collidables, delta);
      }
    } catch (e2) {}

    // Allied player as focus: clear combat focus (selectFocus may still pick a base next tick)
    try {
      if (focus.kind === 'player' && typeof npcTreatsPlayerAsEnemy === 'function' &&
          !npcTreatsPlayerAsEnemy(npc)) {
        focus = { kind: 'none', pos: npc.container.position, ref: null };
        focusDist = 999;
      }
    } catch (e3) {}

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
      // SoftBrain baseHunt before decide so selectFocus / aggression see the structure
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.tickBaseHunt) {
          FPSAI.softBrain.tickBaseHunt(npc, { playerDist: focusDist, preset: 'npcHostile' });
        }
      } catch (eHunt) {}
      if (npc.baseHunt) {
        try {
          focus = npc.selectFocus(player);
          if (focus && focus.pos) {
            focusDist = focusDistOf(npc, focus);
            decideWorld.focus = focus;
            decideWorld.focusDist = focusDist;
            npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
            if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
          }
        } catch (eRefocus) {}
      }
      decision = FPSAI.intentions.decideNpcHostile(npc, decideWorld, {});
      npc._aiDecision = decision;
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          FPSAI.softBrain.sampleFaunaSteer(npc, decision.context || {}, { blend: 0.35 });
          FPSAI.softBrain.syncBrainOutFromSteer(npc);
        }
      } catch (e4) {}
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
      // Entering Investigate: reset search budget
      if (decision.intention === 'Investigate' && npc.state !== 'searching') {
        npc._searchTimeout = 10 + Math.random() * 4;
        npc._searchLookT = 0;
      }
    }
    if (!decision) return false;

    var ctx = FPSAI.context.buildNpcHostileContext(npc, decideWorld);
    decision.context = ctx;

    // Paso B: shared Alert before Combat (watch far / recoil low-HP+home)
    try {
      if (FPSAI.alert) {
        if (FPSAI.alert.isAlerting(npc)) {
          if (FPSAI.alert.stepAlert(npc, {
            player: player,
            collidables: collidables
          }, delta)) {
            syncLoco(npc, 'flee');
            npc._aiIntention = 'Alert';
            return true;
          }
        }
        var threatHint = {
          near: 0,
          pos: null,
          dist: focusDist,
          kind: focus && focus.kind
        };
        if (sense.aware && focus && focus.pos && focus.kind !== 'none' && focus.kind !== 'base') {
          threatHint.near = 1;
          threatHint.pos = {
            x: focus.pos.x,
            y: focus.pos.y || 0,
            z: focus.pos.z
          };
        }
        var begin = FPSAI.alert.shouldBeginAlert(npc, {
          role: 'combat',
          threat: threatHint,
          senseAware: !!sense.aware,
          focusDist: focusDist
        });
        // Don't Alert-steal active Flee/Engage at close range
        var closeFight = focusDist < 6 && (ctx.aware || ctx.inDetect);
        if (!closeFight && begin) {
          var mode = begin === 'watch' ? 'watch' : 'recoil';
          FPSAI.alert.beginAlert(npc, {
            mode: mode,
            threatPos: threatHint.pos,
            duration: mode === 'watch' ? 0.5 : 2.2
          });
          if (FPSAI.alert.stepAlert(npc, { player: player, collidables: collidables }, delta)) {
            syncLoco(npc, mode === 'watch' ? 'idle' : 'flee');
            npc._aiIntention = 'Alert';
            return true;
          }
        }
      }
    } catch (eAlert) {}

    var intention = decision.intention;
    // Live safety override
    if (ctx.hpFrac <= ctx.fleeThreshold && (ctx.aware || ctx.inDetect || ctx.baseFocus)) {
      intention = 'FleeThreat';
    }
    // Lost awareness mid-engage with lastKnown → Investigate
    if (intention === 'EngageThreat' && focus.kind === 'player' && !ctx.aware && ctx.hasLastKnown) {
      intention = 'Investigate';
      if (npc.state !== 'searching') {
        npc._searchTimeout = 10 + Math.random() * 4;
        npc._searchLookT = 0;
      }
    }
    // Clear baseHunt if dead
    if (npc.baseHunt && (npc.baseHunt.hp <= 0 || npc.baseHunt.alive === false)) {
      npc.baseHunt = null;
    }

    var ok = FPSAI.actions.npc.runNpcHostileIntention(npc, intention, {
      player: player,
      collidables: collidables,
      focus: focus,
      context: ctx,
      sense: sense
    }, delta);

    var loco = 'wander';
    if (intention === 'FleeThreat') loco = 'flee';
    else if (intention === 'Investigate') loco = 'chase';
    else if (intention === 'EngageThreat') loco = npc.state === 'attacking' ? 'attack' : 'chase';
    syncLoco(npc, loco);

    npc._aiIntention = intention;
    return !!ok;
  }

  FPSAI.profiles = FPSAI.profiles || {};
  FPSAI.profiles.npcHostile = {
    id: 'npc.hostile',
    step: stepNpcHostile,
    uses: usesNpcHostileProfile
  };
  // Paso D: migration alias — same Combat engine
  FPSAI.profiles.npcCombat = FPSAI.profiles.npcHostile;
})(typeof window !== 'undefined' ? window : this);

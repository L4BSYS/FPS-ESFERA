// engine/ai/profiles/npc-hostile.js — playground / lone hostile NPC profile.
// Declarative spec on the shared AI agent: frame -> heuristic brain ->
// context -> alert preTask -> safety choose -> registered task -> loco.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function isHiveTentacle(npc) {
    try {
      if (typeof npcIsHiveTentacle === 'function') return !!npcIsHiveTentacle(npc);
    } catch (e) {}
    return !!(npc && npc.factionAnchorId != null);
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
    return !!(FPSAI.intentions && FPSAI.intentions.decideNpcHostile &&
      FPSAI.actions && FPSAI.actions.npc && FPSAI.actions.npc.runNpcHostileIntention);
  }

  function refocus(npc, player, frame) {
    try {
      var focus = npc.selectFocus(player);
      if (focus && focus.pos) {
        frame.focus = focus;
        frame.focusDist = focusDistOf(npc, focus);
        npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
        if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
      }
    } catch (e) {}
  }

  function buildFrame(npc, delta, world) {
    var player = world.player;
    var collidables = world.collidables || [];
    var focus = null;
    var focusDist = 999;
    try {
      focus = npc.selectFocus(player);
      if (!focus || !focus.pos) return null;
      focusDist = focusDistOf(npc, focus);
      npc._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
      if (focus.kind === 'npc' || focus.kind === 'player') npc.target = focus.ref;
    } catch (e) {
      return null;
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

    return {
      player: player,
      collidables: collidables,
      focus: focus,
      focusDist: focusDist,
      sense: sense
    };
  }

  function resetSearch(npc) {
    if (npc.state !== 'searching') {
      npc._searchTimeout = 10 + Math.random() * 4;
      npc._searchLookT = 0;
    }
  }

  var spec = {
    id: 'npc.hostile',
    uses: usesNpcHostileProfile,
    brain: 'heuristic',
    brainProfile: 'npc.hostile',
    cadence: 0.15,
    frame: buildFrame,
    beforeDecide: function (npc, frame, delta) {
      // SoftBrain baseHunt before decide so selectFocus / aggression see the structure
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.tickBaseHunt) {
          FPSAI.softBrain.tickBaseHunt(npc, { playerDist: frame.focusDist, preset: 'npcHostile' });
        }
      } catch (eHunt) {}
      if (npc.baseHunt) refocus(npc, frame.player, frame);
    },
    afterDecide: function (npc, decision, frame, delta, st) {
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          FPSAI.softBrain.sampleFaunaSteer(npc, decision.context || {}, { blend: 0.35 });
          FPSAI.softBrain.syncBrainOutFromSteer(npc);
        }
      } catch (e4) {}
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
      if (decision.intention === 'Investigate') resetSearch(npc);
    },
    buildContext: function (npc, frame) {
      return FPSAI.context.buildNpcHostileContext(npc, frame);
    },
    preTask: function (npc, ctx, decision, frame, delta) {
      if (!FPSAI.alert) return null;
      var player = frame.player;
      var collidables = frame.collidables;
      var focus = frame.focus;
      var focusDist = frame.focusDist;
      var sense = frame.sense;
      try {
        if (FPSAI.alert.isAlerting(npc)) {
          if (FPSAI.alert.stepAlert(npc, {
            player: player,
            collidables: collidables
          }, delta)) {
            return { handled: true, intention: 'Alert', loco: 'flee', ok: true };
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
            return {
              handled: true,
              intention: 'Alert',
              loco: mode === 'watch' ? 'idle' : 'flee',
              ok: true
            };
          }
        }
      } catch (eAlert) {}
      return null;
    },
    choose: function (npc, ctx, decision, frame) {
      var intention = decision.intention;
      // Live safety override
      if (ctx.hpFrac <= ctx.fleeThreshold && (ctx.aware || ctx.inDetect || ctx.baseFocus)) {
        intention = 'FleeThreat';
      }
      // Lost awareness mid-engage with lastKnown → Investigate
      if (intention === 'EngageThreat' && frame.focus && frame.focus.kind === 'player' &&
          !ctx.aware && ctx.hasLastKnown) {
        intention = 'Investigate';
        resetSearch(npc);
      }
      // Clear baseHunt if dead
      if (npc.baseHunt && (npc.baseHunt.hp <= 0 || npc.baseHunt.alive === false)) {
        npc.baseHunt = null;
      }
      return intention;
    },
    intentions: ['FleeThreat', 'EngageThreat', 'Investigate', 'Wander'],
    runner: function (npc, intention, frame, delta, extra) {
      return FPSAI.actions.npc.runNpcHostileIntention(npc, intention, {
        player: frame.player,
        collidables: frame.collidables,
        focus: frame.focus,
        context: extra.context,
        sense: frame.sense
      }, delta);
    },
    loco: function (intention, npc) {
      if (intention === 'FleeThreat') return 'flee';
      if (intention === 'Investigate') return 'chase';
      if (intention === 'EngageThreat') return npc.state === 'attacking' ? 'attack' : 'chase';
      return 'wander';
    }
  };

  var profile = FPSAI.agent.defineProfile('npcHostile', spec);
  FPSAI.profiles = FPSAI.profiles || {};
  // Paso D: migration alias — same Combat engine
  FPSAI.profiles.npcCombat = profile;
})(typeof window !== 'undefined' ? window : this);

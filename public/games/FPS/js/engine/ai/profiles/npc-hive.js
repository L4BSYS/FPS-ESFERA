// engine/ai/profiles/npc-hive.js — tentacle Duty profile (FactionBrain authority).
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
      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(npc, 0, loco || 'idle');
    } catch (e) {}
  }

  function focusDistOf(npc, focus) {
    if (!npc || !npc.container || !focus || !focus.pos) return 999;
    var p0 = npc.container.position;
    if (typeof p0.distanceTo === 'function') return p0.distanceTo(focus.pos);
    return Math.hypot((p0.x || 0) - (focus.pos.x || 0), (p0.z || 0) - (focus.pos.z || 0));
  }

  function usesNpcHiveProfile(npc) {
    if (!isHiveTentacle(npc)) return false;
    return !!(FPSAI.profiles && FPSAI.profiles.npcHive &&
      FPSAI.intentions && FPSAI.intentions.decideNpcHive &&
      FPSAI.actions && FPSAI.actions.npc && FPSAI.actions.npc.runNpcHiveIntention);
  }

  function reportThreats(npc, player, focus, focusDist, sense, ctx) {
    if (!ctx || ctx.inGrace || ctx.woundedHome) return;
    var reportR = ctx.reportR || 7;
    function notify(pos, targetRef) {
      try {
        if (typeof brainNotify === 'function') {
          brainNotify({
            type: 'enemySeen',
            anchorId: npc.factionAnchorId,
            faction: npc.faction,
            npc: npc,
            pos: pos || null,
            targetRef: targetRef || null,
            engage: true,
            force: false
          });
        }
      } catch (e) {}
    }
    if (focus && focus.kind === 'npc' && focusDist < reportR) {
      notify(focus.pos, focus.ref);
    } else if (npc.isHostile && sense && sense.seen && focusDist < reportR &&
        (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(npc))) {
      notify(player && player.container && player.container.position, player);
    }
  }

  /**
   * @returns {boolean}
   */
  function stepNpcHive(npc, delta, world) {
    if (!usesNpcHiveProfile(npc)) return false;
    if (!world || !world.player) return false;
    if (npc.state === 'dead' || npc._deadCounted) return false;

    var player = world.player;
    var collidables = world.collidables || [];

    var focus = null;
    var focusDist = 999;
    try {
      focus = npc.selectFocus(player);
      if (!focus || !focus.pos) {
        focus = { kind: 'none', pos: npc.container.position, ref: null };
      }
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

    // Ensure order before decide
    if (!npc.order || npc.order.type === 'idle' || npc.order.type === 'combat') {
      try {
        if (typeof brainWhatNow === 'function') brainWhatNow(npc);
        else if (typeof brainRequestOrder === 'function') brainRequestOrder(npc);
      } catch (e3) {}
    }

    // Wounded home hard (keep). Peace leash is brain-tick only (Paso C — no per-frame yank).
    try {
      if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc) &&
          typeof hiveForceReturnHomeWounded === 'function') {
        hiveForceReturnHomeWounded(npc);
      }
    } catch (e4) {}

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
      decision = FPSAI.intentions.decideNpcHive(npc, decideWorld, {});
      npc._aiDecision = decision;
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
    }
    if (!decision) return false;

    var ctx = FPSAI.context.buildNpcHiveContext(npc, decideWorld);
    decision.context = ctx;
    reportThreats(npc, player, focus, focusDist, sense, ctx);

    // Live overrides
    var intention = decision.intention;
    if (ctx.woundedHome) intention = 'ReturnHome';
    else if (ctx.mayFight && ctx.threatInEngage && !ctx.inGrace &&
        focus && (focus.kind === 'player' || focus.kind === 'npc' ||
          focus.kind === 'base' || focus.kind === 'anchor')) {
      intention = 'EngageThreat';
      // Paso D: authorized Combat commits — drop Alert watch/recoil
      try {
        if (FPSAI.combat && FPSAI.combat.clearAlertForEngage) FPSAI.combat.clearAlertForEngage(npc);
        else if (FPSAI.alert && FPSAI.alert.clearAlert) FPSAI.alert.clearAlert(npc);
      } catch (eClr) {}
    }

    // Unauthorized combat → duty
    try {
      if (intention === 'EngageThreat' && typeof hiveTentacleMayFight === 'function' &&
          !hiveTentacleMayFight(npc)) {
        intention = (ctx.orderType && FPSAI.intentions.ORDER_TO_INTENTION[ctx.orderType]) || 'Wander';
      }
    } catch (e6) {}

    // Paso B: calm tentacle (no fight authority) → shared Alert recoil to _home
    // Paso D: skip when mayFight (Combat owns the frame)
    try {
      if (FPSAI.alert && !ctx.mayFight && !ctx.inGrace && !ctx.woundedHome &&
          !(npc._carried && Object.keys(npc._carried).length)) {
        if (FPSAI.alert.isAlerting(npc)) {
          if (FPSAI.alert.stepAlert(npc, { player: player, collidables: collidables }, delta)) {
            syncLoco(npc, 'flee');
            npc._aiIntention = 'Alert';
            return true;
          }
        }
        var th = FPSAI.alert.scanThreat(npc, {
          player: player,
          playerDist: focusDist
        });
        if ((!th || !th.near) && sense.aware && focus && focus.pos &&
            (focus.kind === 'player' || focus.kind === 'npc') && focusDist < 12) {
          th = {
            near: 1,
            pos: { x: focus.pos.x, y: focus.pos.y || 0, z: focus.pos.z },
            dist: focusDist,
            kind: focus.kind
          };
        }
        if (FPSAI.alert.shouldBeginAlert(npc, { role: 'hive', threat: th, mayFight: false })) {
          FPSAI.alert.beginAlert(npc, {
            mode: 'recoil',
            threatPos: th && th.pos,
            duration: 2.4
          });
          if (FPSAI.alert.stepAlert(npc, { player: player, collidables: collidables }, delta)) {
            syncLoco(npc, 'flee');
            npc._aiIntention = 'Alert';
            return true;
          }
        }
      }
    } catch (eAlert) {}

    var ok = FPSAI.actions.npc.runNpcHiveIntention(npc, intention, {
      player: player,
      collidables: collidables,
      focus: focus,
      context: ctx,
      sense: sense
    }, delta);

    var loco = 'idle';
    if (intention === 'EngageThreat') loco = npc.state === 'attacking' ? 'attack' : 'chase';
    else if (intention === 'HuntApproach') loco = 'chase';
    else if (intention === 'Work') loco = 'work';
    else if (intention === 'Patrol' || intention === 'ReturnHome' || intention === 'Wander') loco = 'wander';
    else if (intention === 'Rest' || intention === 'GuardPost') loco = 'idle';
    syncLoco(npc, loco);

    try {
      if (typeof syncNpcGunAlert === 'function') {
        var hunting = !!(npc.order && npc.order.type === 'hunt') || intention === 'EngageThreat';
        syncNpcGunAlert(npc, sense.dist || focusDist, hunting, !!sense.aware);
      }
    } catch (e7) {}

    try {
      if (typeof hiveSyncCombatEdge === 'function') hiveSyncCombatEdge(npc);
    } catch (e8) {}

    npc._aiIntention = intention;
    return !!ok;
  }

  FPSAI.profiles = FPSAI.profiles || {};
  FPSAI.profiles.npcHive = {
    id: 'npc.hive',
    step: stepNpcHive,
    uses: usesNpcHiveProfile
  };
})(typeof window !== 'undefined' ? window : this);
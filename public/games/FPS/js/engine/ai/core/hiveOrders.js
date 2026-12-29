// engine/ai/core/hiveOrders.js — Hive tentacle orders brain + tasks.
// Single arbiter for a faction-house tentacle:
//   wounded-home > delegated combat (fight authority + valid focus) > hive order.
// Uses the core task registry; the legacy faction-territory helpers stay the
// runner layer (Phase 3 generalizes them into the group blackboard).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function callGlobal(name, args) {
    try {
      var fn = global[name];
      if (typeof fn === 'function') return fn.apply(null, args || []);
    } catch (e) {}
    return undefined;
  }

  function validFocusKind(focus) {
    return !!(focus && (focus.kind === 'player' || focus.kind === 'npc' ||
      focus.kind === 'base' || focus.kind === 'anchor'));
  }

  function decide(profileId, npc, frame, delta) {
    if (!npc) return null;
    var world = frame || {};
    var player = world.player || null;
    var collidables = world.collidables || [];

    // Wounded tentacles fall back home first (hard leash).
    try {
      if (typeof hiveShouldReturnHomeWounded === 'function' &&
          hiveShouldReturnHomeWounded(npc) &&
          typeof hiveForceReturnHomeWounded === 'function') {
        hiveForceReturnHomeWounded(npc);
      }
    } catch (eW) {}

    // Ask the faction brain when the current order is missing/consumed.
    if (!npc.order || npc.order.type === 'idle' || npc.order.type === 'combat') {
      try { brainRequestOrder(npc); } catch (eO) {}
    }
    try {
      if (typeof hiveEnforceFightAuthority === 'function') hiveEnforceFightAuthority(npc);
    } catch (eA) {}

    var mayFight = false;
    try {
      mayFight = !!(typeof hiveTentacleMayFight === 'function' && hiveTentacleMayFight(npc));
    } catch (eMF) {}

    var decision = {
      intention: 'HiveOrder',
      context: {},
      mayFight: mayFight,
      focus: null,
      sense: null,
      engageCtx: null
    };

    if (mayFight) {
      var focus = null;
      try { focus = npc.selectFocus(player); } catch (eF) {}
      if (validFocusKind(focus)) {
        var focusDist = 999;
        try { focusDist = npc.container.position.distanceTo(focus.pos); } catch (eD) {}
        var sense = {};
        try {
          if (typeof npc.senseThreat === 'function') {
            sense = npc.senseThreat(player, collidables, delta) || {};
          }
        } catch (eS) {}
        var ctxE = {
          focusDist: focusDist,
          baseFocus: (focus.kind === 'base' || focus.kind === 'anchor'),
          mayFight: true
        };
        decision.intention = 'EngageThreat';
        decision.focus = focus;
        decision.sense = sense;
        decision.engageCtx = ctxE;
        decision.context = ctxE;
        return decision;
      }
      // No valid focus: release any frozen combat state so the hunt order
      // walks again via the order task below.
      try {
        if (typeof hiveIsCombatState === 'function' && hiveIsCombatState(npc.state)) {
          npc.state = 'wandering';
        }
      } catch (eFree) {}
    }

    decision.context = {};
    return decision;
  }

  var brain = {
    kind: 'orders',
    decide: decide
  };
  FPSAI.hiveOrdersBrain = brain;
  if (FPSAI.agent && typeof FPSAI.agent.registerBrain === 'function') {
    FPSAI.agent.registerBrain('hiveOrders', brain);
  }

  if (FPSAI.tasks && typeof FPSAI.tasks.define === 'function') {
    FPSAI.tasks.define('hive.engage', {
      label: 'npc.hive:EngageThreat',
      run: function (npc, task, frame, dt, extra) {
        var d = (extra && extra.decision) || npc._aiDecision || {};
        var world = frame || {};
        var ok = false;
        try {
          if (FPSAI.actions && FPSAI.actions.npc &&
              typeof FPSAI.actions.npc.runNpcHiveIntention === 'function') {
            ok = FPSAI.actions.npc.runNpcHiveIntention(npc, 'EngageThreat', {
              player: world.player,
              collidables: world.collidables || [],
              focus: d.focus,
              context: d.engageCtx || {},
              sense: d.sense || {}
            }, dt);
          }
        } catch (eEng) {
          if (FPSAI.agent) FPSAI.agent.recordError(npc, 'hive.engage', eEng);
        }
        try { if (typeof hiveSyncCombatEdge === 'function') hiveSyncCombatEdge(npc); } catch (eSE) {}
        return { ok: !!ok };
      }
    });

    FPSAI.tasks.define('hive.order', {
      label: 'npc.hive:HiveOrder',
      run: function (npc, task, frame, dt, extra) {
        var world = frame || {};
        var d = (extra && extra.decision) || npc._aiDecision || {};
        var mayFight = !!d.mayFight;
        var out = null;
        try { out = tickNpcHiveOrder(npc, dt); } catch (eT) {
          if (FPSAI.agent) FPSAI.agent.recordError(npc, 'hive.order', eT);
        }
        if (!out) return null;

        var player = world.player || null;
        if (out.hold && npc.order && npc.order.type === 'rest') {
          var sitHold = false;
          try {
            if (typeof updateNpcPresence === 'function') {
              sitHold = !!updateNpcPresence(npc, player, dt);
            }
          } catch (eP) {}
          if (sitHold) { try { npc.input.forward = 0; } catch (eIn) {} }
        }
        if (out.moved && npc.state === 'idle') npc.state = 'wandering';
        if (out.hold && npc.order && npc.order.type === 'rest') npc.state = 'idle';
        if (out.work && npc.state === 'idle') npc.state = 'wandering';
        try {
          if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, 999, mayFight, mayFight);
        } catch (eG) {}
        try {
          if (typeof tickNpcLocoColor === 'function') {
            tickNpcLocoColor(npc, dt, mayFight ? 'chase' : (out.moved ? 'wander' : 'idle'));
          }
        } catch (eL) {}
        try { if (typeof hiveSyncCombatEdge === 'function') hiveSyncCombatEdge(npc); } catch (eSE2) {}
        return { ok: true };
      }
    });
  }

  FPSAI.hiveOrders = {
    brain: brain,
    decide: decide,
    callGlobal: callGlobal,
    validFocusKind: validFocusKind
  };
})(typeof window !== 'undefined' ? window : this);

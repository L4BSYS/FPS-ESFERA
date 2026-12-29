// engine/ai/profiles/npc-hive.js — tentacle Duty profile (FactionBrain authority).
// Phase 1 migration: house tentacles run through the shared AI agent with the
// hiveOrders brain (wounded-home > delegated combat > hive order). The legacy
// hiveDirectStep in faction-territory.js delegates here and keeps a fallback
// for bundles where this profile is not loaded.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function isHiveTentacle(npc) {
    try {
      if (typeof npcIsHiveTentacle === 'function') return !!npcIsHiveTentacle(npc);
    } catch (e) {}
    return !!(npc && npc.factionAnchorId != null);
  }

  function usesNpcHiveProfile(npc) {
    if (!npc || !isHiveTentacle(npc)) return false;
    return !!(FPSAI.actions && FPSAI.actions.npc &&
      FPSAI.actions.npc.runNpcHiveIntention);
  }

  var hiveSpec = {
    id: 'npc.hive',
    uses: usesNpcHiveProfile,
    requirePlayer: false,
    noLoco: true,
    brain: 'hiveOrders',
    brainProfile: 'npc.hive',
    cadence: 0,
    frame: function (npc, delta, world) {
      if (!npc.container) return null;
      return {
        player: world ? world.player : null,
        collidables: (world && world.collidables) || []
      };
    },
    buildContext: function (npc, frame, decision) {
      var d = npc._aiDecision;
      return (d && d.context) || {};
    },
    taskFor: function (intention) {
      if (intention === 'EngageThreat') return 'hive.engage';
      return 'hive.order';
    }
  };

  if (FPSAI.agent && FPSAI.agent.defineProfile) {
    FPSAI.agent.defineProfile('npcHive', hiveSpec);
  }
})(typeof window !== 'undefined' ? window : this);

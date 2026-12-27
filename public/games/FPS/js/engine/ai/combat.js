// engine/ai/combat.js — SoftBrain Combat macro helpers (Paso D).
// Tile defenders + lone hostiles share Engage/Flee; retreat biases to _home.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function getHome(npc) {
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.getHome === 'function') {
        return FPSAI.softBrain.getHome(npc);
      }
    } catch (e) {}
    return npc ? (npc._home || npc._plazaHome || null) : null;
  }

  /** Roster / claim fighter (tile house or anchor). */
  function isTileDefender(npc) {
    if (!npc) return false;
    if (npc.territoryDefender) return true;
    if (npc.factionAnchorId != null && npc.isHostile) return true;
    return false;
  }

  function markTileDefender(npc, opts) {
    opts = opts || {};
    if (!npc) return npc;
    npc.territoryDefender = true;
    npc.isHostile = true;
    if (opts.role) npc.territoryRole = opts.role;
    return npc;
  }

  /**
   * Authorized fight: hive hunt / mayFight, or non-hive hostile.
   */
  function mayEngage(npc, ctx) {
    ctx = ctx || {};
    if (!npc) return false;
    if (npc.labEnemy) return true;
    try {
      if (npc.factionAnchorId != null) {
        if (typeof hiveTentacleMayFight === 'function') return !!hiveTentacleMayFight(npc);
        if (ctx.mayFight) return true;
        return false;
      }
    } catch (e) {}
    return !!npc.isHostile;
  }

  /**
   * Clear SoftBrain Alert so Combat can commit (authorized engage).
   */
  function clearAlertForEngage(npc) {
    try {
      if (FPSAI.alert && typeof FPSAI.alert.clearAlert === 'function') {
        FPSAI.alert.clearAlert(npc);
      }
    } catch (e) {}
  }

  FPSAI.combat = {
    getHome: getHome,
    isTileDefender: isTileDefender,
    markTileDefender: markTileDefender,
    mayEngage: mayEngage,
    clearAlertForEngage: clearAlertForEngage
  };

  // Alias profile name for migration map (same object as hostile when registered)
  FPSAI.profiles = FPSAI.profiles || {};
})(typeof window !== 'undefined' ? window : this);

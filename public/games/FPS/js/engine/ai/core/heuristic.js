// engine/ai/core/heuristic.js — Heuristic strategy brain (utility weights + noise).
// Former SoftBrain decision path: motives.js weights + softBrain bias, then
// intentions.js picks the primary intention. Lives behind the agent brain
// registry so profiles no longer own decision code; a future neural/boss
// brain can be swapped in per profile without touching tasks.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function normId(id) {
    return String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function decide(profileId, npc, frame, delta) {
    var I = FPSAI.intentions;
    if (!I || !npc) return null;
    var world = frame || {};
    var id = normId(profileId);
    if (id === 'npccivilian' || id === 'npclife') return I.decideNpcCivilian(npc, world, {});
    if (id === 'npchostile' || id === 'npccombat') return I.decideNpcHostile(npc, world, {});
    if (id === 'npclab') return I.decideNpcLab(npc, world, {});
    if (id === 'npchive') return I.decideNpcHive(npc, world, {});
    if (id === 'faunaambient' || id === 'fauna') return I.decideFauna(npc, world, {});
    return null;
  }

  var brain = {
    kind: 'heuristic',
    decide: decide
  };

  FPSAI.heuristicBrain = brain;
  if (FPSAI.agent && typeof FPSAI.agent.registerBrain === 'function') {
    FPSAI.agent.registerBrain('heuristic', brain);
  }
})(typeof window !== 'undefined' ? window : this);

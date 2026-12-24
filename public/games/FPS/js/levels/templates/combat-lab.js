// levels/templates/combat-lab.js — engancha build del lab (fase lab).
(function () {
  'use strict';
  if (typeof registerLevel !== 'function') return;
  try {
    if (typeof buildCombatLabLevel === 'function' && LEVEL && LEVEL.defs && LEVEL.defs.combat_lab) {
      LEVEL.defs.combat_lab.build = buildCombatLabLevel;
    }
  } catch (e) { console.warn('lab templates', e); }
})();

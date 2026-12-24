// levels/templates/playground.js — registro playground/tutorial (fase playground).
(function () {
  'use strict';
  if (typeof registerLevel !== 'function') return;
  // Defs ya existen como stubs en manager; acá solo confirmamos builds.
  try {
    if (typeof buildPlaygroundLevel === 'function' && LEVEL && LEVEL.defs && LEVEL.defs.playground) {
      LEVEL.defs.playground.build = buildPlaygroundLevel;
    }
    if (typeof buildTutorialLevel === 'function' && LEVEL && LEVEL.defs && LEVEL.defs.tutorial) {
      LEVEL.defs.tutorial.build = buildTutorialLevel;
    }
  } catch (e) { console.warn('playground templates', e); }
})();

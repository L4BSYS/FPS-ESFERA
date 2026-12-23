// js/16-boot.js — arranque explícito del FPS (classic globals).
// El loader llama fpsBoot() / FPS.boot() después de la fase engine y
// ANTES de la fase quadrant (34-host asume que init/auto-start ya corrió).
// Invariante: 00-identity.js ya cargó (manifiesto). Sin typeof spam en consumers.
(function (global) {
  'use strict';

  if (typeof identityGlyph !== 'function' || typeof identityColor !== 'function' ||
      typeof materialFromToken !== 'function') {
    throw new Error('[FPS] 00-identity.js missing — check boot/manifest.js order');
  }

  var booted = false;

  function fpsBoot() {
    if (booted) return;
    booted = true;

    // --- Start ---
    init();
    console.log('Ground Mesh: ', groundMesh);
    console.log('Collidables: ', collidableObjects.length);

    if (debugMode) {
      addDebugControls();
    }

    // Damage overlay (player hit flash)
    var overlay = document.createElement('div');
    overlay.id = 'damageOverlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.backgroundColor = 'rgba(255, 0, 0, 0.7)';
    overlay.style.pointerEvents = 'none';
    overlay.style.zIndex = '999';
    overlay.style.opacity = '0';
    overlay.style.transition = 'opacity 0.15s ease-out';
    document.body.appendChild(overlay);

    initSounds();
    startAmbientMusic();
    try { if (typeof startAmbientBed === 'function') startAmbientBed(); } catch (e) {}

    try {
      document.documentElement.setAttribute('data-fps-boot', 'ok');
    } catch (e2) {}
  }

  global.fpsBoot = fpsBoot;
  var FPS = global.FPS || (global.FPS = {});
  FPS.boot = fpsBoot;
})(typeof window !== 'undefined' ? window : this);

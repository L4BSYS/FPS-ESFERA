// js/16-boot.js — arranque explícito del FPS (classic globals).
// El loader llama fpsBoot() / FPS.boot() después de la fase engine y
// ANTES de la fase quadrant (34-host asume que init/auto-start ya corrió).
// Invariante: 00-identity.js ya cargó (manifiesto). Sin typeof spam en consumers.
// js/10-init.js (part 10/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Initialization ---

  /* */
  function init() {

      clock = new THREE.Clock();
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x87CEEB);
      scene.fog = new THREE.Fog(0x87CEEB, 60, 220); // Adjust fog distances

      // El piso, los muros y el contenido del mundo los construye el
      // gestor de niveles (19-levels.js: loadLevel -> buildRoom).

      // --- Camera ---
      camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
      // Player is created AFTER camera, and camera is added to player container
      player = new Player(camera, scene);
      try { if (typeof LaGrietaHud !== 'undefined' && typeof LaGrietaHud.refresh === 'function') LaGrietaHud.refresh(); } catch (e) {}
      player.container.position.set(0, player.halfHeight + 2, 0);
      player.updateColliderPosition();
      player.updateColliderBox();
      player.container.rotation.y = Math.PI; // face the tutorial courtyard (+Z)
      // Primary band from the site profile (users/{uid}.alignment), if any.
      try { if (typeof syncPlayerFactionToPlayer === 'function') syncPlayerFactionToPlayer(); } catch (e) {}
      try { if (typeof loadPlayerFactionFromProfile === 'function') loadPlayerFactionFromProfile(); } catch (e) {}
      // Persistencia cloud de la progresión (players/{uid}, flush diferido).
      try { if (typeof LaGrietaCloudSave !== 'undefined' && LaGrietaCloudSave.boot) LaGrietaCloudSave.boot(); } catch (e) {}

      // --- Lights
        const ambientLight = new THREE.AmbientLight(0xAAAAAA, 0.8); // Slightly dimmer ambient
        scene.add(ambientLight);
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
        directionalLight.position.set(25, 35, 15);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 240;
        directionalLight.shadow.camera.left = -70;
        directionalLight.shadow.camera.right = 70;
        directionalLight.shadow.camera.top = 70;
        directionalLight.shadow.camera.bottom = -70;
        directionalLight.shadow.bias = -0.0008;
        scene.add(directionalLight);
        scene.add(directionalLight.target);
        // Referencias para el sistema de ambientes (21-ambience.js)
        try { scene.userData.ambientLight = ambientLight; scene.userData.sunLight = directionalLight; } catch (e) {}

      // --- Construction state
        placedBlocks = [];
        blockGrid.clear();

      // --- Renderer ---
      renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Softer shadows
      // --- New Color Management (post r152) ---
      THREE.ColorManagement.enabled = true;
      renderer.outputColorSpace = THREE.SRGBColorSpace; // For correct display colors
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;

      initScreenDevice();

      // --- Ambientes / cielo surreal ---
      try { if (typeof initAmbience === 'function') initAmbience(); } catch (e) { console.warn('initAmbience', e); }

      // --- Pause Menu ---
      pauseMenu = createPauseMenu();

      // --- Controls ---
      setupControls(); // Setup keyboard/mouse/pointerlock
      initConstructionMode(); // Initialize block preview etc.
      try { registerExistingProps(); } catch (e) {}

      // --- Player Initial Setup
        player.currentTool = TOOLS.HANDS;
        player.heldItem = null;
        setupQuickSlotControls();
        player.updateToolModelVisibility();
        player.updateToolHUD();

      // Registra built-ins. El auto-start lo dispara el loader (FPS.start)
      // después de precargar campaign / quadrant según la URL.
      try { if (typeof initLevels === 'function') initLevels(); } catch (e) { console.error('initLevels', e); }

      console.log("Initial block count:", placedBlocks.length);
      runStartTs = Date.now();
      try { renderInvFab(); } catch (e) {}

      // --- Start Animation Loop ---
      animate();
  }

(function (global) {
  'use strict';

  if (typeof identityGlyph !== 'function' || typeof identityColor !== 'function' ||
      typeof materialFromToken !== 'function') {
    throw new Error('[FPS] 00-identity.js missing — check boot/manifest.js order');
  }

  var booted = false;

  // Pantalla de carga: la física del jugador queda gateada hasta que el
  // primer loadLevel termina de construir el mundo (nada de caer al vacío
  // mientras las fases todavía cargan).
  global.__fpsHideLoading = function () {
    try {
      global.__fpsLoadingGate = false;
      var el = document.getElementById('fpsLoading');
      if (!el || el.dataset.done === '1') return;
      el.dataset.done = '1';
      el.style.transition = 'opacity .35s ease';
      el.style.opacity = '0';
      setTimeout(function () { try { el.remove(); } catch (e) {} }, 380);
    } catch (e) {}
  };

  function fpsBoot() {
    if (booted) return;
    booted = true;
    global.__fpsLoadingGate = true;
    setTimeout(function () {
      try { global.__fpsHideLoading(); } catch (e) {}
    }, 25000);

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

    // Stamina overlay (pedido de cuerpo sin recurso: puño soft / guardia
    // imposible / bloqueo cansado). Pulso por evento, nunca continuo.
    var staminaOverlay = document.createElement('div');
    staminaOverlay.id = 'staminaOverlay';
    staminaOverlay.style.position = 'fixed';
    staminaOverlay.style.top = '0';
    staminaOverlay.style.left = '0';
    staminaOverlay.style.width = '100%';
    staminaOverlay.style.height = '100%';
    staminaOverlay.style.backgroundColor = 'rgba(40, 120, 255, 0.85)';
    staminaOverlay.style.pointerEvents = 'none';
    staminaOverlay.style.zIndex = '998';
    staminaOverlay.style.opacity = '0';
    staminaOverlay.style.transition = 'opacity 0.15s ease-out';
    document.body.appendChild(staminaOverlay);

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

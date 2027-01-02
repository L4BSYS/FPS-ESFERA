// js/11-controls.js (part 11/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Controls Setup ---
  function setupControls() {
      const canvas = renderer.domElement;
      try { if (canvas && canvas.tabIndex < 0) canvas.tabIndex = 0; } catch (e) {}
      // Evita el giro brusco al recuperar pointer lock (Chrome entrega el
      // primer movementX/Y con el delta acumulado antes del lock).
      let pointerLockFreshUntil = 0;

      // Aviso de captura del mouse: sólo mientras se juega y sin pointer lock.
      function updatePointerHint() {
          try {
              const hint = document.getElementById('pointerHint');
              if (!hint) return;
              const locked = document.pointerLockElement === canvas;
              const paletteOpenNow = (typeof paletteOpen !== 'undefined' && paletteOpen);
              hint.hidden = isGamePaused || locked || isMobile || paletteOpenNow;
          } catch (e) {}
      }
      window.__updatePointerHint = updatePointerHint;

      // Pointer Lock
      canvas.addEventListener('click', () => {
          // El foco de teclado tiene que quedar en el iframe/canvas: sin esto,
          // tras un reload por teletransporte las teclas van al documento
          // padre y el juego parece sordo aunque el mouse sí responda.
          try { canvas.focus({ preventScroll: true }); } catch (e) {}
          if (!isGamePaused && document.pointerLockElement !== canvas) {
              lockPointer();
          } else if (isGamePaused) {
              // Clicking screen while paused could resume? Or handled by button.
          }
      });
      document.addEventListener('pointerlockchange', onPointerLockChange, false);
      document.addEventListener('pointerlockerror', onPointerLockError, false);

      function onPointerLockChange() {
          updatePointerHint();
          if (document.pointerLockElement === canvas) {
               console.log("Pointer Locked");
              try { canvas.focus({ preventScroll: true }); } catch (e) {}
              pointerLockFreshUntil = performance.now() + 90;
              document.addEventListener('mousemove', onMouseMove, false);
              // Optional: Hide cursor explicitly
              // canvas.style.cursor = 'none';
              if (isGamePaused &&
                  !(typeof shouldSuppressUnlockPause === 'function' && shouldSuppressUnlockPause())) { // If lock is gained while paused (e.g. clicking resume), unpause
                  togglePause();
              }
          } else {
               console.log("Pointer Unlocked");
               lastPointerUnlockTs = Date.now();
              document.removeEventListener('mousemove', onMouseMove, false);
              // Optional: Show cursor
              // canvas.style.cursor = 'default';
              if (player) {
                  keys = {}; // Reset global keys state
                  player.keys = {}; // Reset player's view of keys
                  player.input = { forward: 0, backward: 0, left: 0, right: 0 }; // Reset input intention
                  player.velocity.x = 0; player.velocity.z = 0; // Stop horizontal movement immediately
              }
              // Modal cartel/tótem/lore suelta el lock a propósito: no abrir ESC.
              if (typeof shouldSuppressUnlockPause === 'function' && shouldSuppressUnlockPause()) {
                  return;
              }
              // Navegación a otro cuadrante / salir al sitio.
              try { if (window.__fpsLeaving) return; } catch (err) {}
              if (typeof cartelOpen !== 'undefined' && cartelOpen) return;
              if (typeof totemOpen !== 'undefined' && totemOpen) return;
              try {
                  if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen()) return;
              } catch (err) {}
              if (!isGamePaused && !(typeof paletteOpen !== 'undefined' && paletteOpen)) { // If lock is lost unexpectedly, pause the game
                  togglePause();
              }
          }
      }
      function onPointerLockError() { console.warn('Pointer lock request was denied; click the game view to capture the mouse.'); }
      function onMouseMove(event) {
          if (!player || isGamePaused) return;
          if (document.pointerLockElement !== canvas) return;
          if (performance.now() < pointerLockFreshUntil) return;
          const mx = Number(event.movementX) || 0;
          const my = Number(event.movementY) || 0;
          if (!isFinite(mx) || !isFinite(my)) return;
          // Spike anómalo (relock / cambio de foco): ignorar este evento.
          if (Math.abs(mx) > 350 || Math.abs(my) > 350) return;
          player.handleMouseMove({ movementX: mx, movementY: my }, player.config.sensitivity);
      }

      // Keyboard
      window.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
              if (typeof paletteOpen !== 'undefined' && paletteOpen && !isGamePaused) { togglePalette(false); return; }
              if (typeof pendingPlacement !== 'undefined' && pendingPlacement && !isGamePaused) { cancelPlacement(true); return; }
              if (typeof netChatOpen !== 'undefined' && netChatOpen) { toggleNetChat(false); return; }
              if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen()) {
                  LaGrietaLore.closeText();
                  return;
              }
              if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isBigOpen && LaGrietaLore.isBigOpen()) {
                  LaGrietaLore.closeBig();
                  return;
              }
              if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.isBigOpen && LaGrietaMapView.isBigOpen()) {
                  LaGrietaMapView.closeBig();
                  return;
              }
              if (typeof closeTopModal === 'function' && closeTopModal()) return;
              togglePause(); return;
          }
          // Mapa grande (M) y mini-mapa (N) — también con pausa / menú
          if (!isTypingTarget(e)) {
              var mapKey = (e.key || '').toLowerCase();
              if (mapKey === 'm') {
                  e.preventDefault();
                  if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleBig) {
                      LaGrietaMapView.toggleBig();
                  } else if (typeof FPS !== 'undefined' && FPS && typeof FPS.ensureMap === 'function') {
                      FPS.ensureMap().then(function () {
                          if (LaGrietaMapView && LaGrietaMapView.toggleBig) LaGrietaMapView.toggleBig();
                      }).catch(function (err) { console.error('map phase', err); });
                  }
                  return;
              }
              if (mapKey === 'n') {
                  e.preventDefault();
                  if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleMini) {
                      LaGrietaMapView.toggleMini();
                  } else if (typeof FPS !== 'undefined' && FPS && typeof FPS.ensureMap === 'function') {
                      FPS.ensureMap().then(function () {
                          if (LaGrietaMapView && LaGrietaMapView.toggleMini) LaGrietaMapView.toggleMini();
                      }).catch(function (err) { console.error('map phase', err); });
                  }
                  return;
              }
          }
          // Cerrar paneles abiertos aunque el juego esté en pausa (Q/E)
          if (typeof invOpen !== 'undefined' && invOpen && (e.key || '').toLowerCase() === KeyMap.inventory && !isTypingTarget(e)) { toggleInventory(); return; }
          if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.isOpen && LaGrietaWallet.isOpen() &&
              (e.key || '').toLowerCase() === (KeyMap.wallet || 'b') && !isTypingTarget(e)) {
              if (LaGrietaWallet.isDniOpen && LaGrietaWallet.isDniOpen()) LaGrietaWallet.closeDni();
              else LaGrietaWallet.close();
              return;
          }
          if (typeof totemOpen !== 'undefined' && totemOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) { toggleTotem(false); return; }
          if (typeof joinFactionOpen !== 'undefined' && joinFactionOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) {
              if (typeof closeJoinFactionModal === 'function') closeJoinFactionModal();
              return;
          }
          if (typeof cartelOpen !== 'undefined' && cartelOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) { toggleCartel(false); return; }
          if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen() &&
              (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) {
              LaGrietaDialog.close();
              return;
          }
          if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen() &&
              (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) {
              LaGrietaLore.closeText();
              return;
          }
          if (typeof benchOpen !== 'undefined' && benchOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) { toggleBench(false); return; }
          if (typeof containerOpen !== 'undefined' && containerOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) { toggleContainer(false); return; }
          if (typeof marketOpen !== 'undefined' && marketOpen && (e.key || '').toLowerCase() === KeyMap.interact && !isTypingTarget(e)) { toggleMarket(false); return; }

          // Combat Lab F8 = reiniciar round (solo si ya estás peleando)
          if ((e.key === 'F8' || e.code === 'F8') && !isTypingTarget(e)) {
              if (typeof isCombatLabActive === 'function' && isCombatLabActive() &&
                  typeof LAB !== 'undefined' && LAB && LAB.matchState === 'fighting' &&
                  typeof restartCombatLab === 'function') {
                  e.preventDefault();
                  try { restartCombatLab(); } catch (err) {}
                  return;
              }
          }

          if (isGamePaused) return; // Ignore game keys if paused

          const key = e.key.toLowerCase();
          keys[key] = true; // Update global keys state

          // Interaction Keys (configurables en Ajustes)
          if (key === KeyMap.interact) { // Universal interact/pickup key
              if (isTypingTarget(e)) return;
              if (player) {
                  if (typeof tryOpenWorkbench === 'function' && tryOpenWorkbench()) return;
                  if (typeof tryOpenWorldContainer === 'function' && tryOpenWorldContainer()) return;
                  if (typeof tryOpenDialog === 'function' && tryOpenDialog()) return;
                  if (typeof tryOpenCartel === 'function' && tryOpenCartel()) return;
                  if (typeof tryOpenTotem === 'function' && tryOpenTotem()) return;
                  if (typeof onlineTryRevive === 'function' && onlineTryRevive()) return;
                  player.interactOrPickup();
              }
          }
          else if (key === KeyMap.inventory) { // Inventory modal
              if (isTypingTarget(e)) return;
              toggleInventory();
          }
          else if (key === (KeyMap.wallet || 'b')) { // Billetera (E · Perfil)
              if (isTypingTarget(e)) return;
              if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.toggle) LaGrietaWallet.toggle();
          }
          else if (key === (KeyMap.reload || 'r')) { // Recargar cargador desde reserva
              if (isTypingTarget(e)) return;
              try {
                  if (player && player.inventory && typeof player.inventory.reloadWeapon === 'function') {
                      player.inventory.reloadWeapon();
                  }
              } catch (err) {}
          }
          else if (key === 't' && !isTypingTarget(e)) { // Chat de sector
              if (typeof toggleNetChat === 'function') toggleNetChat();
          }
          else if (key === KeyMap.creator) { // Toggle modo creador (solo admin)
              if (isTypingTarget(e)) return;
              if (!(typeof fpsIsToolsAdmin === 'function' && fpsIsToolsAdmin())) {
                  try { showPlacementMessage('Modo creador: solo administradores'); } catch (eAdm) {}
                  return;
              }
              if (typeof setCreatorMode === 'function') setCreatorMode(!(typeof creatorMode !== 'undefined' && creatorMode));
          }
          // Barra creador: sin tecla (menú ESC o clic derecho en modo creador).

          // Construction: Block Type Switching
          if (player?.currentTool === TOOLS.HAMMER) {
            switch(e.key.toLowerCase()) {
                case 'z': 
                    if(player.inventory.resources.wood > 0) setBlockType('wood');
                    break;
                case 'x': 
                    if(player.inventory.resources.stone > 0) setBlockType('stone');
                    break;
                case 'c': 
                    if(player.inventory.resources.metal > 0) setBlockType('metal');
                    break;
            }
          }
      });

      window.addEventListener('keyup', (e) => {
          const key = e.key.toLowerCase();
          keys[key] = false; // Update global keys state
      });

      // Mouse Buttons
      window.addEventListener('mousedown', (e) => {
          if (document.pointerLockElement === canvas && !isGamePaused && player) {
              // Colocación pendiente (mesa/estructura): clic izquierdo confirma, derecho cancela
              if (typeof pendingPlacement !== 'undefined' && pendingPlacement) {
                  if (e.button === 0) { confirmPlacement(); return; }
                  if (e.button === 2) { e.preventDefault(); cancelPlacement(true); return; }
              }
              if (e.button === 0) { // Left click
                  // Fists lab: strike (no inventory tools)
                  if (typeof player.usesFistsCombat === 'function' && player.usesFistsCombat()) {
                      if (!player.isGuarding) player.startStrike({ fists: true });
                      return;
                  }
                  // First check if we're looking at a pickup item
                  const lookingAtPickup = checkForPickupItems();
                  if (lookingAtPickup) {
                      player.interactOrPickup();
                      return;
                  }
                  performToolPrimaryAction();
              } else if (e.button === 2) { // Right click
                  e.preventDefault();
                  // Fists / guard hold (future shield)
                  if (typeof player.usesFistsCombat === 'function' && player.usesFistsCombat()) {
                      player.setGuard(true);
                      return;
                  }
                  if (typeof creatorMode !== 'undefined' && creatorMode) {
                      paletteHold = true;
                      togglePalette(true);
                      return;
                  }

                  switch (player.currentTool) {
                      case TOOLS.HAMMER:
                          creatorDelete();
                          break;

                      case TOOLS.HANDS:
                          if (player.heldItem) player.dropItem();
                          break;
                  }
              }
          } else if (!isGamePaused && !document.pointerLockElement && e.button === 0) {
              // Cualquier clic dentro del juego captura el mouse, no sólo el canvas.
              lockPointer();
          }
      });

      window.addEventListener('mouseup', (e) => {
          if (e.button === 2 && player && typeof player.usesFistsCombat === 'function' &&
              player.usesFistsCombat() && typeof player.setGuard === 'function') {
              player.setGuard(false);
          }
      });

      // Prevent context menu on right-click in game window
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      updatePointerHint();
  }
  function setupMobileControls() {
      if (window.__mobileControlsReady) return;
      window.__mobileControlsReady = true;
      const joystick = document.getElementById('joystickLeft');
      const knob = document.getElementById('joystickKnob');
      const rightArea = document.getElementById('rightTouchArea');
      const jumpBtn = document.getElementById('jumpBtn');
      const actionBtn = document.getElementById('actionBtn');

      let joystickActive = false;
      let joystickTouchId = null;
      let lookTouchId = null;
      const joystickCenter = { x: 50, y: 50 };
      const maxDist = 40;
      const findTouch = (list, id) => {
        for (let k = 0; k < list.length; k++) { if (list[k].identifier === id) return list[k]; }
        return null;
      };
      const moveKnobTo = (touch) => {
        const rect = joystick.getBoundingClientRect();
        const x = touch.clientX - rect.left - joystickCenter.x;
        const y = touch.clientY - rect.top - joystickCenter.y;

        const dist = Math.min(maxDist, Math.sqrt(x*x + y*y));
        const angle = Math.atan2(y, x);

        const knobX = dist * Math.cos(angle);
        const knobY = dist * Math.sin(angle);

        knob.style.transform = `translate(${knobX}px, ${knobY}px)`;

        // Update player movement
        player.joystickValues.x = knobX / maxDist;
        player.joystickValues.y = knobY / maxDist; // Invert Y for forward/back
      };

      joystick.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (joystickTouchId !== null) return;
        const t = e.changedTouches[0];
        joystickTouchId = t.identifier;
        joystickActive = true;
        player.touchMoveActive = true;
        moveKnobTo(t);
      }, { passive: false });

      document.addEventListener('touchmove', (e) => {
        if (joystickTouchId === null) return;
        const touch = findTouch(e.changedTouches, joystickTouchId) || findTouch(e.touches, joystickTouchId);
        if (!touch) return;
        e.preventDefault();
        moveKnobTo(touch);
      }, { passive: false });

      const endJoystickTouch = (e) => {
        if (joystickTouchId === null) return;
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === joystickTouchId) {
            joystickTouchId = null;
            joystickActive = false;
            knob.style.transform = 'translate(0, 0)';
            player.touchMoveActive = false;
            player.joystickValues.x = 0;
            player.joystickValues.y = 0;
            break;
          }
        }
      };
      document.addEventListener('touchend', endJoystickTouch);
      document.addEventListener('touchcancel', endJoystickTouch);

      rightArea.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (lookTouchId !== null) return;
        const t = e.changedTouches[0];
        lookTouchId = t.identifier;
        player.touchLookActive = true;
        player.touchLookStartX = t.clientX;
        player.touchLookStartY = t.clientY;
      }, { passive: false });

      rightArea.addEventListener('touchmove', (e) => {
        if (lookTouchId === null) return;
        const touch = findTouch(e.changedTouches, lookTouchId);
        if (!touch) return;
        e.preventDefault();

        const movementX = touch.clientX - player.touchLookStartX;
        const movementY = touch.clientY - player.touchLookStartY;

        player.handleMouseMove({
          movementX,
          movementY
        }, PLAYER_CONFIG.mobileSensitivity);

        player.touchLookStartX = touch.clientX;
        player.touchLookStartY = touch.clientY;
      }, { passive: false });

      const endLookTouch = (e) => {
        if (lookTouchId === null) return;
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === lookTouchId) { lookTouchId = null; player.touchLookActive = false; break; }
        }
      };
      rightArea.addEventListener('touchend', endLookTouch);
      rightArea.addEventListener('touchcancel', endLookTouch);

      // Un solo "tap" para mouse y touch. Evita el doble disparo touch+click
      // y el clic fantasma del navegador.
      const bindTap = (el, fn) => {
          if (!el || typeof fn !== 'function') return;
          let lastRun = 0;
          el.addEventListener('pointerdown', (e) => {
              if (e.button != null && e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              const now = Date.now();
              if (now - lastRun < 180) return;
              lastRun = now;
              try { fn(); } catch (err) { console.warn('mobile tap', err); }
          }, { passive: false });
      };

      // Salto: mantener presionado = salto sostenido.
      if (jumpBtn) {
          jumpBtn.addEventListener('pointerdown', (e) => {
              if (e.button != null && e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              try { jumpBtn.setPointerCapture(e.pointerId); } catch (err) {}
              player.mobileJumpPressed = true;
          }, { passive: false });
          const releaseJump = (e) => {
              if (e) { try { e.preventDefault(); } catch (err) {} }
              player.mobileJumpPressed = false;
          };
          ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
              jumpBtn.addEventListener(ev, releaseJump);
          });
      }

      if (actionBtn) bindTap(actionBtn, primaryAction);

      // El prompt de interacción también es botón: tocarlo ejecuta la acción
      // (en móvil el texto ya viene traducido a 👆 por fpsPromptText).
      bindTap(document.getElementById('interactionPrompt'), primaryAction);

      bindTap(document.getElementById('secondaryBtn'), secondaryAction);

      bindTap(document.getElementById('menuBtn'), () => {
          try { togglePause(); } catch (err) {}
      });

      bindTap(document.getElementById('chatBtn'), () => {
          try { if (typeof toggleNetChat === 'function') toggleNetChat(); } catch (err) {}
      });

      bindTap(document.getElementById('mapBtn'), () => {
          try { if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleBig) LaGrietaMapView.toggleBig(); } catch (err) {}
      });

      bindTap(document.getElementById('walletBtn'), () => {
          try { if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.toggle) LaGrietaWallet.toggle(); } catch (err) {}
      });

      bindTap(document.getElementById('reloadBtn'), () => {
          try { if (player && player.inventory && player.inventory.reloadWeapon) player.inventory.reloadWeapon(); } catch (err) {}
      });

      // Materiales de construcción (legacy + barra nueva).
      document.querySelectorAll('.material-btn, .build-mat').forEach(btn => {
          bindTap(btn, () => {
              if (!btn.classList.contains('disabled') && !btn.classList.contains('empty')) {
                  setBlockType(btn.dataset.type);
              }
          });
      });

  }

  // Click izquierdo según herramienta (melee Fase A + harvest/shoot/build).
  function performToolPrimaryAction() {
      if (typeof player === 'undefined' || !player) return;

      const tool = player.currentTool;
      const stats = (typeof player.getMeleeStatsForTool === 'function')
          ? player.getMeleeStatsForTool(tool)
          : { damage: 4, reach: 2.2 };

      switch (tool) {
          case TOOLS.GUN:
              // Con balas en cargador dispara; vacío → culataza (dentro de shoot).
              shoot();
              break;

          case TOOLS.AXE:
          case TOOLS.PICKAXE: {
              // Priorizar cosecha si mirás un nodo; si no, melee a NPC / swing.
              const node = (typeof player.lookAtResourceNode === 'function')
                  ? player.lookAtResourceNode(3)
                  : null;
              if (node) {
                  player.handleAttack();
              } else {
                  player.meleeAttack(stats.damage, stats.reach);
              }
              break;
          }

          case TOOLS.HAMMER: {
              const labNoCraft = (typeof combatLabBlocksCraft === 'function' && combatLabBlocksCraft());
              const npc = (typeof player.lookAtHostileNpc === 'function')
                  ? (player.lookAtHostileNpc(stats.reach) ||
                     (typeof player.lookAtPresenceRemote === 'function'
                      ? player.lookAtPresenceRemote(stats.reach) : null))
                  : null;
              if (npc || labNoCraft) {
                  player.meleeAttack(stats.damage, stats.reach);
              } else if (typeof creatorMode !== 'undefined' && creatorMode) {
                  creatorPlace();
              } else {
                  placeBlock();
                  try { updateSpatialPartition(); } catch (e) {}
              }
              break;
          }

          case TOOLS.HANDS:
          case TOOLS.TORCH:
              player.meleeAttack(stats.damage, stats.reach);
              break;

          default:
              player.meleeAttack(stats.damage, stats.reach);
              break;
      }
  }

  // Acción principal (clic izquierdo / botón de acción táctil).
  // Incluye abrir mesa/tótem, recoger objetos y la acción de la herramienta.
  function primaryAction() {
      if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
      if (typeof player === 'undefined' || !player) return;
      if (typeof pendingPlacement !== 'undefined' && pendingPlacement) { confirmPlacement(); return; }
      // Fists lab: same as desktop LMB
      if (typeof player.usesFistsCombat === 'function' && player.usesFistsCombat()) {
          if (!player.isGuarding) player.startStrike({ fists: true });
          return;
      }
      try {
          if (typeof tryOpenWorkbench === 'function' && tryOpenWorkbench()) return;
          if (typeof tryOpenWorldContainer === 'function' && tryOpenWorldContainer()) return;
          if (typeof tryOpenDialog === 'function' && tryOpenDialog()) return;
          if (typeof tryOpenCartel === 'function' && tryOpenCartel()) return;
          if (typeof tryOpenTotem === 'function' && tryOpenTotem()) return;
          if (typeof onlineTryRevive === 'function' && onlineTryRevive()) return;
      } catch (e) {}
      // Puertas/pickups/interactuables por el mismo camino que la tecla E;
      // la herramienta solo actúa si no había nada que interactuar.
      try {
          if (player.interactOrPickup()) return;
      } catch (e2) {}
      performToolPrimaryAction();
  }

  // Acción secundaria (clic derecho / botón táctil).
  function secondaryAction() {
      if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
      if (typeof player === 'undefined' || !player) return;
      if (typeof pendingPlacement !== 'undefined' && pendingPlacement) { cancelPlacement(true); return; }
      // Fists lab: tap secondary = toggle guard (hold model is mouse-only)
      if (typeof player.usesFistsCombat === 'function' && player.usesFistsCombat()) {
          if (typeof player.setGuard === 'function') player.setGuard(!player.isGuarding);
          return;
      }
      if (typeof creatorMode !== 'undefined' && creatorMode) { paletteHold = true; togglePalette(true); return; }
      switch (player.currentTool) {
          case TOOLS.HAMMER: creatorDelete(); break;
          case TOOLS.HANDS:
          case TOOLS.TORCH:
              if (player.heldItem) player.dropItem();
              break;
          default:
              if (player.heldItem) player.dropItem();
      }
  }
  function updateActionButton() {
      if (!player) return;
      
      const actionBtn = document.getElementById('actionBtn');
      if (!actionBtn) return;

      // Sin onclick: el único handler es el pointerdown táctil de
      // setupMobileControls (bindTap). Asignar onclick acá lo duplicaba
      // (la puerta abría y cerraba en el mismo toque).

      // Update icon from IDENTITY (§1)
      const tool = player.currentTool;
      const toolId = {
          [TOOLS.GUN]: 'pistol',
          [TOOLS.HAMMER]: 'hammer',
          [TOOLS.AXE]: 'axe',
          [TOOLS.PICKAXE]: 'pickaxe',
          [TOOLS.TORCH]: 'torch',
          [TOOLS.HANDS]: 'hands'
      }[tool];
      actionBtn.textContent = identityGlyph(toolId, '❔');
  }

  function checkForPickupItems() {
      if (!player) return false;
      
      const rayOrigin = new THREE.Vector3();
      const rayDirection = new THREE.Vector3();
      player.camera.getWorldPosition(rayOrigin);
      player.camera.getWorldDirection(rayDirection);

      const raycaster = new THREE.Raycaster(rayOrigin, rayDirection, 0.1, player.config.interactionReach);
      const interactables = collidableObjects.filter(obj => 
          obj.visible && ((obj.isPickupable && !obj.userData.collected) || (obj.userData && obj.userData.isDoor))
      );

      const hits = raycaster.intersectObjects(interactables, true);
      return hits.length > 0;
  }

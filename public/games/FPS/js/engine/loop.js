// js/12-loop.js (part 12/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Shooting Logic ---
  function shoot() {
      if (shootCooldown > 0 || isGamePaused || !player || !player.inventory.equippedItem || player.heldItem) return;

      const weapon = player.inventory.equippedItem;
      if (weapon.ammoType) {
          try { player.inventory.ensureWeaponMagazine(weapon); } catch (e) {}
          const mag = weapon.magazine || 0;
          const reserve = player.inventory.ammo[weapon.ammoType] || 0;
          if (mag <= 0) {
              // Cargador vacío → culataza (gun-butt). Si hay reserva, también avisá R.
              const gunStats = (typeof MELEE_STATS !== 'undefined' && MELEE_STATS.gun) ? MELEE_STATS.gun : { damage: 6, reach: 2.4 };
              const hit = (typeof player.meleeAttack === 'function')
                  ? player.meleeAttack(gunStats.damage, gunStats.reach)
                  : false;
              if (reserve > 0) {
                  try { if (typeof lvToast === 'function') lvToast('R — recargar'); } catch (e) {}
              } else if (!hit) {
                  playSound('weapon_empty');
              }
              shootCooldown = 0.4;
              return;
          }
          weapon.magazine = mag - 1;
          try { player.inventory.updateAmmoUI(); } catch (e) {}
      }

      const model = weapon.model;
      const muzzle = model.getObjectByName('muzzlePoint');
      if (!muzzle) {
          console.warn("No muzzlePoint found on weapon model.");
          return;
      }

      // Body events + recoil pose
      try {
          if (player.body) {
              if (typeof player.body.setAction === 'function') player.body.setAction('use');
              if (typeof player.body.emit === 'function') player.body.emit('fired');
          }
      } catch (e) {}

      // Bullet creation
      const bulletOrigin = new THREE.Vector3();
      muzzle.getWorldPosition(bulletOrigin);
      const bulletDirection = new THREE.Vector3();
      player.camera.getWorldDirection(bulletDirection);
      
      // Add spread
      const spreadAngle = 0.005;
      bulletDirection.add(new THREE.Vector3(
          (Math.random() - 0.5) * spreadAngle,
          (Math.random() - 0.5) * spreadAngle,
          (Math.random() - 0.5) * spreadAngle
      )).normalize();

      // PR5b guest combat: FX local + shoot intent; host resolves hitscan.
      // Host/offline: real damaging bullet. Guest: cosmetic tracer only.
      const guestCombat = (typeof onlineIsGuestCombat === 'function' && onlineIsGuestCombat());
      const bullet = new Bullet(bulletOrigin, bulletDirection);
      try { bullet.shooter = player; } catch (e) {}
      if (guestCombat) {
          bullet.cosmetic = true;
          try {
              const pitch = (player.targetCameraRotationX != null) ? player.targetCameraRotationX : 0;
              if (typeof onlineSendShootIntent === 'function') {
                  onlineSendShootIntent(bulletOrigin, bulletDirection, pitch);
              }
          } catch (e) {}
      }

      // Effects
      playSound('gunshot');
      try { if (player && typeof player.emitNoise === 'function') player.emitNoise(0.75); } catch (e) {}
      player.applyRecoil();

      // Muzzle flash (catalog puff + soft borrowed light)
      try {
          let fwd = new THREE.Vector3(0, 0, -1);
          try {
              if (player && player.camera) player.camera.getWorldDirection(fwd);
          } catch (e) {}
          if (typeof playVfxMuzzlePuff === 'function') playVfxMuzzlePuff(bulletOrigin, fwd);
      } catch (e) {}
      if (!muzzleFlash) {
          muzzleFlash = new THREE.PointLight(0xD8A657, 1, 2.2);
          muzzleFlash.distance = 2.2;
          muzzleFlash.decay = 2;
          scene.add(muzzleFlash);
      }
      muzzleFlash.position.copy(bulletOrigin);
      muzzleFlash.intensity = 0.85;
      setTimeout(() => {
          muzzleFlash.intensity = 0;
      }, 45);

      // Weapon kickback: camera-viewmodel only.
      // Body-mounted gun must NOT accumulate position.z — sway is skipped on toolMount,
      // so the old +=0.05 drifted the prop to infinity.
      const gunOnBody = !!(player.body && player.body.toolMount && model.parent === player.body.toolMount);
      if (gunOnBody) {
          try {
              if (typeof player.body.setAction === 'function') player.body.setAction('use');
              // Aim is reapplied every frame in syncGunBodyMount — no positional kick here.
          } catch (e) {}
      } else {
          if (model.userData.originalPosition === undefined) {
              model.userData.originalPosition = model.position.clone();
          }
          model.position.z += 0.05;
          model.position.y -= 0.01;
      }

      // Set cooldown
      shootCooldown = 0.12;
  }
// --- Antorcha: parpadeo de llama/luz cuando está equipada ---
  var torchFlickerT = 0;
  function updateTorchFlame(delta) {
      try {
          const inv = (typeof player !== 'undefined' && player) ? player.inventory : null;
          const eq = inv && inv.equippedItem;
          if (!eq || !eq.model || eq.toolType !== TOOLS.TORCH) return;
          torchFlickerT += delta;
          const ud = eq.model.userData || {};
          if (ud.light) ud.light.intensity = 1.4 + Math.sin(torchFlickerT * 18) * 0.18 + Math.random() * 0.12;
          if (ud.flame) {
              const s = 1 + Math.sin(torchFlickerT * 22) * 0.12;
              ud.flame.scale.set(s, s, s);
          }
      } catch (e) {}
  }
// --- Animation Loop ---
  function animate() {      requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05); // Clamp delta time to prevent large jumps

      // Mini-mapa: ocultar con ESC / menú madre / overlays (preferencia N se conserva)
      // y orientar la flecha del jugador con el yaw real de la cámara/player.
      try {
        if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.syncMiniChrome) {
          LaGrietaMapView.syncMiniChrome();
        }
        if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.setHeading &&
            typeof player !== 'undefined' && player && player.container) {
          LaGrietaMapView.setHeading(player.container.rotation.y);
        }
      } catch (e) {}

      // --- Updates only when NOT paused ---
      if (!isGamePaused) {
          shootCooldown = Math.max(0, shootCooldown - delta);
          try { if (typeof meleeCooldown !== 'undefined') meleeCooldown = Math.max(0, meleeCooldown - delta); } catch (e) {}
          try {
              if (typeof isCombatLabActive === 'function' && isCombatLabActive() &&
                  typeof updateCombatLabHud === 'function' && (meleeCooldown > 0 || (LAB && LAB.stats))) {
                  // Refresh cd readout without spamming DOM every frame when idle ready
                  if (!updateCombatLabHud._acc) updateCombatLabHud._acc = 0;
                  updateCombatLabHud._acc += delta;
                  if (updateCombatLabHud._acc > 0.15) {
                      updateCombatLabHud._acc = 0;
                      updateCombatLabHud();
                  }
              }
          } catch (e) {}

          // Update Player (gateado durante la carga inicial: sin física
          // hasta que el primer nivel existe y el jugador está en el suelo)
          if (player && !window.__fpsLoadingGate) {
              player.update(delta, keys, collidableObjects);
              try { if (typeof updateHeartbeat === 'function') updateHeartbeat(delta); } catch (e) {}
          }

          // SoftBrain plaza heat (once per frame — not per civilian step)
          try {
              if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.tickHeat === 'function') {
                  FPSAI.pois.tickHeat();
              }
          } catch (ePoiHeat) {}

          // Update NPCs (skip puppets — PR5b guest mirrors pose from mobs)
          npcs.forEach(npc => {
              if (npc.isPuppet) return;
              if (!npc.container || !npc.container.parent) return;
              if (npc.health > 0) {
                  npc.update(delta, collidableObjects, player);
              } else if (npc.state === 'dead') {
                  // Corpse ballistic + crumple/death poses until despawn
                  try {
                      const g = (npc.gravity != null) ? npc.gravity : -20;
                      if (!npc.isOnGround) {
                          npc.velocity.y += g * delta;
                      } else {
                          npc.velocity.x *= Math.pow(0.82, delta * 60);
                          npc.velocity.z *= Math.pow(0.82, delta * 60);
                          if (npc.velocity.y < 0) npc.velocity.y = 0;
                      }
                      npc.container.position.x += npc.velocity.x * delta;
                      npc.container.position.y += npc.velocity.y * delta;
                      npc.container.position.z += npc.velocity.z * delta;
                      if (typeof npc.checkGround === 'function') {
                          npc.checkGround(collidableObjects);
                      }
                      if (npc.isOnGround && npc.velocity.y <= 0) {
                          npc.velocity.y = 0;
                      }
                      if (npc.updateColliderPosition) npc.updateColliderPosition();
                      if (npc.body && typeof npc.updateBodyRig === 'function') {
                          const deathT = (npc.body.driver && npc.body.driver.deathT) || 0;
                          npc.updateBodyRig(delta, {
                              hasGun: false,
                              fp: false,
                              onGround: !!npc.isOnGround,
                              moving: false,
                              down: deathT > 0.55 ? 'dead' : 'limp'
                          });
                      }
                  } catch (e) {}
              }
          });


          updateWaveManager();
          try { if (typeof updateWorldZones === 'function') updateWorldZones(delta); } catch (e) {}
          try { if (typeof updateFactionTerritorySpawns === 'function') updateFactionTerritorySpawns(delta); } catch (e) {}
          try { if (typeof updateSanctuaryAuras === 'function') updateSanctuaryAuras(delta); } catch (e) {}
          try { if (typeof updateFactionBrains === 'function') updateFactionBrains(delta); } catch (e) {}
          try { if (typeof trialUpdate === 'function') trialUpdate(); } catch (e) {}
          try { if (typeof updateAmbience === 'function') updateAmbience(delta); } catch (e) {}
          try { if (typeof updateNeuralFauna === 'function') updateNeuralFauna(delta); } catch (e) {}

          // Update Bullets (iterate backwards for safe removal)
          for (let i = bullets.length - 1; i >= 0; i--) {
              bullets[i].update(delta, collidableObjects);
          }

          // Update Collectible Animations (Bobbing/Spinning)
          collidableObjects.forEach(obj => {
              if (obj.isCollectible && obj.userData.update) {
                  obj.userData.update(delta);
              }
          });

          // Update Construction Mode stuff (if active tool is hammer)
          if (player?.currentTool === TOOLS.HAMMER) {
               updateBlockPreview();
          } else if (blockPreview?.visible) {
               blockPreview.visible = false; // Hide preview if hammer not active
          }

          updateCreatorGhost();

          updatePlacementGhost();

          updateTorchFlame(delta);

          try { if (typeof updateBlockDecay === 'function') updateBlockDecay(delta); } catch (e) {}
          try { if (typeof updateClaimRings === 'function') updateClaimRings(clock.elapsedTime); } catch (e) {}
          try { if (typeof updateBuildZoneHUD === 'function') updateBuildZoneHUD(); } catch (e) {}

          updateBlockPhysics(delta); // Update falling blocks regardless of tool
          updateActiveParticleSystems(delta);

          // Update Debug Helpers (if active)
          // if (player?.colliderBoxHelper) player.colliderBoxHelper.update();
          // npcs.forEach(npc => npc.colliderBoxHelper?.update());

      } else {
          // Handle paused state updates if any (e.g., menu animations)
      }

      // Red siempre (pausado o no): presencia viva y vecinos interpolados
      try { if (typeof netUpdate === 'function') netUpdate(delta); } catch (e) {}
      // Sala coop: latidos, host y UI (Fase 1)
      try { if (typeof onlineUpdate === 'function') onlineUpdate(delta); } catch (e) {}

      // HUD de base/objetivo/barra de construcción (se auto-ocultan en pausa)
      try { updateBaseHUD(); } catch (e) {}
      try { updateObjectiveHUD(); } catch (e) {}
      try { refreshBuildBarVisibility(); } catch (e) {}

      // LOOK billboards (decor:tree usa cross2d; lista lista para billboard2d)
      try {
        if (typeof updateLookLod === 'function' && camera) updateLookLod(camera);
        if (typeof updateLookBillboards === 'function' && camera) updateLookBillboards(camera);
      } catch (e) {}

      // --- Always Render ---
      // Ensure camera has a position even if player hasn't updated (e.g., first frame)
      if (camera && scene) {
          renderer.render(scene, camera);
      } else {
           console.error("Render Aborted: Missing Scene or Camera");
      }
  }
// --- Helper Methods --- 
  function setupQuickSlotControls() {
    const quickSlots = document.querySelectorAll('.quick-slot');
    
    // Un solo handler para mouse y touch: evita doble selección en móvil.
    quickSlots.forEach(slot => {
        slot.addEventListener('pointerdown', (e) => {
            if (e.button != null && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const slotIndex = parseInt(slot.getAttribute('data-slot'));
            try { player.inventory.quickSelect(slotIndex); } catch (err) {}
        });
    });
    
    // Keyboard number keys (1-5)
    document.addEventListener('keydown', (e) => {
        if (isGamePaused) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;

        const key = e.key;
        if (key >= '1' && key <= '5') {
            const slotIndex = parseInt(key) - 1;
            try { if (player && player.inventory) player.inventory.quickSelect(slotIndex); } catch (err) {}
        }
    });
    // Mouse wheel cycles quick slots (only filled ones)
    window.addEventListener('wheel', (e) => {
        if (isGamePaused) return;
        try { if (player && player.inventory) cycleQuickSlot(e.deltaY > 0 ? 1 : -1); } catch (err) {}
    }, { passive: true });
  }
  function cycleQuickSlot(dir) {
      // Rueda del mouse: rota por los atajos con algo equipado (como las teclas 1-5)
      try {
          if (typeof player === 'undefined' || !player || !player.inventory) return;
          const inv = player.inventory;
          const slots = inv.quickSlots;
          const n = slots.length;
          let cur = -1;
          for (let st = 0; st < n; st++) { if (slots[st] && slots[st] === inv.equippedItem) { cur = st; break; } }
          if (cur < 0) cur = dir > 0 ? n - 1 : 0;
          for (let k = 1; k <= n; k++) {
              const idx = (((cur + dir * k) % n) + n) % n;
              if (slots[idx]) {
                  inv.quickSelect(idx);
                  try { playSound('ui_click'); } catch (e2) {}
                  return;
              }
          }
      } catch (e) {}
  }
  function showMessage(text) {
      // Add to your UI system
      const msg = document.createElement('div');
      msg.className = 'hud-message';
      msg.textContent = text;
      document.getElementById('hud').appendChild(msg);
      setTimeout(() => msg.remove(), 2000);
  }
  function showParticles(position, type) {
      // Your particle system
      console.log(`Showing ${type} particles at`, position);
  }
// --- Resize Listener ---
  function detectMobileDevice () {
      // Teléfono/tablet táctil: UA clásico o puntero grueso en pantalla chica.
      var uaMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      var coarse = false;
      try {
        coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      } catch (e) {}
      var touch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      return uaMobile || (coarse && touch && window.innerWidth <= 1024);
  }
  function initScreenDevice () {
      if (!renderer || !camera) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      isMobile = detectMobileDevice();
      var mc = document.getElementById('mobileControls');
      if (mc) {
        // El overlay táctil siempre queda fijo sobre el canvas (nunca en el flujo).
        mc.style.display = isMobile ? 'block' : 'none';
        mc.style.position = '';
      }
      try {
        document.documentElement.classList.toggle('rg-mobile', !!isMobile);
        if (document.body) document.body.classList.toggle('rg-mobile', !!isMobile);
      } catch (e) {}
      try {
        // Etiquetas adaptativas: al alternar entre móvil y desktop se restauran
        // los textos de escritorio o se dejan sólo iconos en táctil.
        var responsiveLabels = [
          ['invCloseBtn', 'Cerrar (Q)', '✕'],
          ['containerCloseBtn', 'Cerrar (E)', '✕'],
          ['benchCloseBtn', 'Cerrar (E)', '✕'],
          ['walletCloseBtn', 'Cerrar (B / ESC)', '✕'],
          ['walletBackBtn', '← Atrás', '←'],
          ['dialogCloseBtn', 'Cerrar', '✕'],
          ['dniRefreshBtn', 'Actualizar desde sitio', '🔄'],
          ['pauseInvBtn', 'Mochila (Q)', '🎒'],
          ['pauseWalletBtn', 'Billetera (B)', '💼']
        ];
        responsiveLabels.forEach(function (row) {
          var el = document.getElementById(row[0]);
          if (el) el.textContent = isMobile ? row[2] : row[1];
        });
        var mapClose = document.querySelector('[data-map-close]');
        if (mapClose) mapClose.textContent = isMobile ? '✕' : 'Cerrar (M / ESC)';
      } catch (e) {}
      if (isMobile) {
        setupMobileControls();
      }
      try { renderInvFab(); } catch (e) {}
  }

  window.addEventListener('resize', () => {
      if (!renderer || !camera) return;
      initScreenDevice();
  });
  window.addEventListener('orientationchange', () => {
      try { setTimeout(() => { if (renderer && camera) initScreenDevice(); }, 60); } catch (e) {}
  });
  try {
    var coarseMq = window.matchMedia && window.matchMedia('(pointer: coarse)');
    if (coarseMq && coarseMq.addEventListener) {
      coarseMq.addEventListener('change', () => {
        try { if (renderer && camera) initScreenDevice(); } catch (e) {}
      });
    }
  } catch (e) {}
// --- Debug Controls ---
  function addDebugControls() { 
      if (typeof dat === 'undefined') { console.warn("dat.GUI not found."); return; }
      if (!player) return;

      const gui = new dat.GUI();
      const params = {
          // --- Player Debug ---
          showPlayerCollider: false,
          showPlayerAABB: false,
          // --- NPC Debug ---
          showNPCColliders: false,
          showNPCAABBs: false,
          // --- Player Config (Existing) ---
          isOnGround: player.isOnGround,
          isSprinting: player.isSprinting,
          canJump: player.canJump,
          sensitivity: PLAYER_CONFIG.sensitivity,
          mobileSensitivity: PLAYER_CONFIG.mobileSensitivity,
          speed: PLAYER_CONFIG.speed,
          sprintMultiplier: PLAYER_CONFIG.sprintMultiplier,
          friction: PLAYER_CONFIG.friction,
          acceleration: PLAYER_CONFIG.acceleration,
          airControl: PLAYER_CONFIG.airControl,
          gravity: PLAYER_CONFIG.gravity,
          jumpSpeed: PLAYER_CONFIG.jumpSpeed,
          groundCheckDistance: PLAYER_CONFIG.groundCheckDistance,
          maxSlopeAngle: PLAYER_CONFIG.maxSlopeAngle * (180/Math.PI), // Convert to degrees
          basePosX: player.weaponBasePosition.x,
          basePosY: player.weaponBasePosition.y,
          basePosZ: player.weaponBasePosition.z,
          headBobFrequency: PLAYER_CONFIG.headBobFrequency,
          headBobAmount: PLAYER_CONFIG.headBobAmount,
          recoilAmount: PLAYER_CONFIG.recoilAmount,
          bulletSpeed: PLAYER_CONFIG.bulletSpeed,
          bulletLifetime: PLAYER_CONFIG.bulletLifetime
      };

      const debugFolder = gui.addFolder('Debug Visuals');
      debugFolder.add(params, 'showPlayerCollider').onChange(v => {
          if (player.collider) player.collider.visible = v;
      });
      debugFolder.add(params, 'showPlayerAABB').onChange(v => {
          if (player.colliderBoxHelper) player.colliderBoxHelper.visible = v;
      });
       debugFolder.add(params, 'showNPCColliders').onChange(v => {
           npcs.forEach(npc => { if (npc.collider) npc.collider.visible = v; });
       });
       debugFolder.add(params, 'showNPCAABBs').onChange(v => {
           npcs.forEach(npc => { if (npc.colliderBoxHelper) npc.colliderBoxHelper.visible = v; });
       });
      //debugFolder.open();


      const weaponFolder = gui.addFolder('Weapon');
      weaponFolder.add(params, 'basePosX', -1, 1, 0.01).onChange(v => player.weaponBasePosition.x = v);
      weaponFolder.add(params, 'basePosY', -1, 1, 0.01).onChange(v => player.weaponBasePosition.y = v);
      weaponFolder.add(params, 'basePosZ', -1, 1, 0.01).onChange(v => player.weaponBasePosition.z = v);    
      weaponFolder.add(params, 'recoilAmount', 0, 0.1, 0.001).onChange(v => PLAYER_CONFIG.recoilAmount = v);
      
      const movementFolder = gui.addFolder('Movement');
      movementFolder.add(params, 'isOnGround', false).onChange(v => player.isOnGround = v);
      movementFolder.add(params, 'isSprinting', false).onChange(v => player.isSprinting = v);
      movementFolder.add(params, 'canJump', false).onChange(v => player.canJump = v);
      movementFolder.add(params, 'sensitivity', 0.0001, 0.01, 0.0001).onChange(v => PLAYER_CONFIG.sensitivity = v);
      movementFolder.add(params, 'mobileSensitivity', 0.0001, 0.01, 0.0001).onChange(v => PLAYER_CONFIG.mobileSensitivity = v);
      movementFolder.add(params, 'speed', 1, 20, 0.1).onChange(v => PLAYER_CONFIG.speed = v);
      movementFolder.add(params, 'sprintMultiplier', 1, 3, 0.1).onChange(v => PLAYER_CONFIG.sprintMultiplier = v);
      movementFolder.add(params, 'friction', 0.8, 0.99, 0.005).onChange(v => PLAYER_CONFIG.friction = v);
      movementFolder.add(params, 'acceleration', 10, 200, 1).onChange(v => PLAYER_CONFIG.acceleration = v);
      movementFolder.add(params, 'airControl', 0, 1, 0.01).onChange(v => PLAYER_CONFIG.airControl = v);
      
      const physicsFolder = gui.addFolder('Physics');
      physicsFolder.add(params, 'gravity', -50, -5, 0.5).onChange(v => PLAYER_CONFIG.gravity = v);
      physicsFolder.add(params, 'jumpSpeed', 1, 15, 0.1).onChange(v => PLAYER_CONFIG.jumpSpeed = v);
      physicsFolder.add(params, 'groundCheckDistance', 0.1, 1, 0.01).onChange(v => PLAYER_CONFIG.groundCheckDistance = v);
      physicsFolder.add(params, 'maxSlopeAngle', 0, 60, 1).onChange(v => PLAYER_CONFIG.maxSlopeAngle = v * (Math.PI/180));
      
      const effectsFolder = gui.addFolder('Effects');
      effectsFolder.add(params, 'headBobFrequency', 0, 5, 0.1).onChange(v => PLAYER_CONFIG.headBobFrequency = v);
      effectsFolder.add(params, 'headBobAmount', 0, 0.2, 0.001).onChange(v => PLAYER_CONFIG.headBobAmount = v);
      
      const combatFolder = gui.addFolder('Combat');
      combatFolder.add(params, 'bulletSpeed', 1, 100, 1).onChange(v => PLAYER_CONFIG.bulletSpeed = v);
      combatFolder.add(params, 'bulletLifetime', 0.5, 10, 0.1).onChange(v => PLAYER_CONFIG.bulletLifetime = v);
  }

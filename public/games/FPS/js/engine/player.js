// player.js — class Player extends Character.
// Depende de: character-base.js (+ inventory, bodyRig, melee).
  class Player extends Character {
      constructor(camera, scene) {
          super(scene); // Call Character constructor
          this.camera = camera;
          // T3: cumulative faction alliances (E on FactionAnchor)
          this.factionAllies = { red: false, blue: false, yellow: false };

          // Add camera to container for 1st person view
          this.container.add(this.camera);
          // Position camera at eye level within the container
          this.camera.position.set(0, this.config.height * 0.5, 0); // e.g., 10% below 

          // NPC melee rays hit this capsule (player has no .mesh)
          try {
              if (this.collider) {
                  this.collider.userData = this.collider.userData || {};
                  this.collider.userData.isPlayerHitProxy = true;
              }
          } catch (e) {}

          // Player-specific Input State
          this.keys = {}; // Tracks currently pressed keys
          this.touchMoveStartX = 0;
          this.touchMoveStartY = 0;
          this.touchLookStartX = 0;
          this.touchLookStartY = 0;
          this.touchMoveActive = false;
          this.touchLookActive = false;
          this.joystickValues = { x: 0, y: 0 };
          this.mobileJumpPressed = false;
          this.mobileSprintPressed = false;

          // Effects State
          this.headBobTimer = 0;
          this.footstepTimer = 0;
          this.weaponBasePosition = new THREE.Vector3(0.25, -0.2, -0.4); // Re-evaluate Y
          this.hammerBasePosition = new THREE.Vector3(0.3, -0.3, -0.5); // Re-evaluate Y
          this.axeBasePosition = new THREE.Vector3(0.3, -0.3, -0.5); // Re-evaluate Y
          this.pickaxeBasePosition = new THREE.Vector3(0.3, -0.3, -0.5); // Re-evaluate Y
          this.heldItemOffset = new THREE.Vector3(0.4, -0.3, -0.6); // Re-evaluate Y
          this.weaponTargetBob = new THREE.Vector3();
          this.targetCameraRotationX = 0; // Used for smoothing and recoil

          // Tool Models (References set during init)
          this.gunModel = null;
          this.hammerModel = null;
          this.axeModel = null;
          this.pickaxeModel = null;
    
          // Initialize inventory with empty hands
          this.inventory = new Inventory(this);

          // PR3: 1P body (box-doll). Camera stays sibling under container; head joint drives eye pos.
          if (this.config.useBodyRig !== false && typeof createBody === 'function') {
              // If the profile already loaded a band, start with its shirt color.
              var playerPalette = null;
              try {
                  if (typeof getPlayerFaction === 'function' && typeof FACTION_SHIRT !== 'undefined') {
                      var playerFaction = getPlayerFaction();
                      if (playerFaction && FACTION_SHIRT[playerFaction] != null) {
                          playerPalette = { shirt: FACTION_SHIRT[playerFaction] };
                      }
                  }
              } catch (ePalette) {}
              this.body = createBody({
                  mode: 'player',
                  bodyTypeId: 'normie',
                  // Neutral slate when the profile has no band yet.
                  palette: playerPalette || { shirt: 0x555b63 },
                  showGunStub: false,
                  mountOnCharacter: true
              });
              const feetY = (typeof BODY_MOUNT !== 'undefined' && BODY_MOUNT.feetYFromHalfHeight)
                  ? BODY_MOUNT.feetYFromHalfHeight(this.halfHeight)
                  : -this.halfHeight;
              this.body.root.position.y = feetY;
              this.container.add(this.body.root);
              try {
                  if (typeof bindBodyJuice === 'function') bindBodyJuice(this, { asPlayer: true });
              } catch (e) {}
          }

          this.updateToolModelVisibility(); // Set initial visibility
          this.updateToolHUD(); // Set initial HUD
          this.updateStatsHUD(); // Set initial stats HUD
      }

      // Override Character's update
      update(delta, keys, collidables) {
          if (typeof creatorMode !== 'undefined' && creatorMode && this.creatorFly) {
              this.flyUpdate(delta, keys);
              try {
                  this.updateInteractionRaycast();
                  this.updateCameraRotation(delta);
                  this.updateStatsHUD();
              } catch (e) {}
              return;
          }
          this.processInput(keys, delta); // Handle player input first to set this.input

          const wasGrounded = this.isOnGround;
          const fallSpeed = Math.max(0, -this.velocity.y);

          // Call Character's update for physics, movement, base stats
          super.update(delta, collidables);

          // Player-specific updates AFTER movement/physics
          const isMovingHorizontally = (Math.abs(this.input.forward - this.input.backward) > 0.1 || Math.abs(this.input.left - this.input.right) > 0.1) && this.isOnGround;

          if (!wasGrounded && this.isOnGround && fallSpeed > 3) {
              try { playSound('land', { gain: Math.min(1, fallSpeed / 14) }); } catch (e) {}
              try {
                  if (this.body) {
                      if (typeof this.body.playLand === 'function') this.body.playLand(fallSpeed);
                      if (typeof this.body.emit === 'function') {
                          this.body.emit('landed', +fallSpeed.toFixed(1));
                      }
                  }
              } catch (e) {}
          }
          this.updateFootsteps(delta, isMovingHorizontally);

          const pitch = this.camera ? this.camera.rotation.x : 0;
          const yaw = this.container ? this.container.rotation.y : 0;
          const dtLook = Math.max(delta, 1e-4);
          let lookYaw = 0;
          let lookPitch = 0;
          if (this._prevLookYaw == null) {
              this._prevLookYaw = yaw;
              this._prevLookPitch = pitch;
          } else {
              lookYaw = (yaw - this._prevLookYaw) / dtLook;
              lookPitch = (pitch - this._prevLookPitch) / dtLook;
              this._prevLookYaw = yaw;
              this._prevLookPitch = pitch;
          }
          this._lookYawRate = lookYaw;
          this._lookPitchRate = lookPitch;
          this.updateBodyRig(delta, {
              fp: true,
              hasGun: this.currentTool === TOOLS.GUN,
              pitch: pitch,
              lookYaw: lookYaw,
              lookPitch: lookPitch
          });
          this._bodyToolDt = delta;
          this.syncBodyToolMount();
          this.updateBodyHeadCamera(delta, isMovingHorizontally);
          
          this.updateInteractionRaycast();
          if (!(this.body && this.config.useBodyHeadCamera)) {
              this.updateHeadBob(delta, isMovingHorizontally);
          }
          this.updateToolSwayAndBob(delta); // Unified sway/bob for current tool/item
          this.updateCameraRotation(delta);
          this.updateStatsHUD(); // Update HUD display
          try {
              if (typeof document !== 'undefined' && document.documentElement) {
                  document.documentElement.dataset.fpsPose = this.getPoseId();
              }
          } catch (e) {}
      }

      /** Eye at head joint (+ optional −Z nudge). Keeps camera as container child (look yaw/pitch unchanged). */
      updateBodyHeadCamera(delta, isMoving) {
          if (!this.body || !this.body.headJoint || !this.config.useBodyHeadCamera) return;
          if (!this._headCamLocal) this._headCamLocal = new THREE.Vector3();
          this.body.headJoint.getWorldPosition(this._headCamLocal);
          this.container.worldToLocal(this._headCamLocal);
          // Nudge along camera look (−Z local of camera ≈ walk forward for player).
          const nudge = this.config.bodyHeadForwardNudge != null ? this.config.bodyHeadForwardNudge : 0.08;
          this._headCamLocal.z -= nudge;
          if (this.crouched) {
              // head joint already drops with crouch pose; tiny settle
          }
          this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this._headCamLocal.x, Math.min(1, delta * 18));
          this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this._headCamLocal.y, Math.min(1, delta * 18));
          this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, this._headCamLocal.z, Math.min(1, delta * 18));
      }

      /** Tools that should live on wrist_R (body integration). */
      wantsBodyToolMount(tool) {
          if (!this.body || !this.body.toolMount) return false;
          if (this.config.gunOnBodyMount === false && this.config.bodyToolsOnMount === false) return false;
          const t = tool || this.currentTool;
          if (typeof creatorMode !== 'undefined' && creatorMode && t === TOOLS.HAMMER) return false;
          if (t === TOOLS.GUN) return this.config.gunOnBodyMount !== false;
          if (this.config.bodyToolsOnMount === false) return false;
          const list = (typeof BODY_DEF !== 'undefined' && BODY_DEF.bodyMountToolTypes)
              ? BODY_DEF.bodyMountToolTypes
              : ['gun', 'hammer', 'axe', 'pickaxe', 'torch'];
          return list.indexOf(t) >= 0;
      }

      getBodyGripSpec(itemId) {
          const grips = (typeof BODY_DEF !== 'undefined' && BODY_DEF.grips) ? BODY_DEF.grips : {};
          return grips[itemId] || grips.pistol || {
              local: [0, -0.18, 0.14], palm: [0, 0.0, 0.0],
              mode: 'hold', holdEuler: [0.12, 0.02, 0.06], lookFollow: 0.14, smooth: 11
          };
      }

      findInventoryPistol() {
          if (!this.inventory || !this.inventory.items) return null;
          for (let i = 0; i < this.inventory.items.length; i++) {
              const it = this.inventory.items[i];
              if (!it) continue;
              if (it.id === 'pistol' || it.toolType === TOOLS.GUN) return it;
          }
          return null;
      }

      /**
       * Fase A/B/D: equipped tool on wrist; pistol holsters on hip_R when not in hand.
       */
      syncBodyToolMount() {
          if (!this.body || !this.body.toolMount) return;
          if (!this._bodyMountedModels) this._bodyMountedModels = new Set();

          const wrist = this.body.toolMount;
          const hip = (this.body.sockets && this.body.sockets.hip_R) || null;
          const equipped = this.inventory && this.inventory.equippedItem;
          const wantWrist = equipped && equipped.model && this.wantsBodyToolMount(this.currentTool);
          const pistolItem = this.findInventoryPistol();
          const holsterOn = this.config.holsterGun !== false && hip && pistolItem && pistolItem.model &&
              !(wantWrist && equipped === pistolItem);

          // Clear wrist mounts that shouldn't be there
          this._bodyMountedModels.forEach((m) => {
              if (!m) return;
              const isHolstered = m.userData && m.userData._bodyHolstered;
              if (isHolstered) return;
              if (!wantWrist || m !== equipped.model) {
                  // If it's the pistol and we want holster, move to hip instead of camera
                  if (holsterOn && pistolItem && m === pistolItem.model) {
                      this.mountPistolHolster(pistolItem.model, hip);
                      return;
                  }
                  this.unmountViewmodelToCamera(m);
                  this._bodyMountedModels.delete(m);
              }
          });

          if (wantWrist) {
              const model = equipped.model;
              // Leaving holster → wrist
              if (model.userData && model.userData._bodyHolstered) {
                  delete model.userData._bodyHolstered;
                  try {
                      if (this.body.setAction) this.body.setAction('use'); // short draw flash
                  } catch (e) {}
              }
              const itemId = equipped.id || 'pistol';
              const grip = this.getBodyGripSpec(itemId);
              this.mountViewmodelOnSocket(model, wrist, { itemId: itemId, grip: grip, holster: false });
              this._bodyMountedModels.add(model);
          }

          if (holsterOn) {
              // Ensure mesh exists (pistol may never have been equipped this session)
              if (!pistolItem.model) {
                  try {
                      const d = (typeof ITEM_DEFINITIONS !== 'undefined') &&
                          (ITEM_DEFINITIONS.pistol || ITEM_DEFINITIONS[pistolItem.id]);
                      if (d && d.createModel) pistolItem.model = d.createModel();
                  } catch (e) {}
              }
              if (pistolItem.model) {
                  this.mountPistolHolster(pistolItem.model, hip);
                  this._bodyMountedModels.add(pistolItem.model);
              }
          } else if (pistolItem && pistolItem.model && pistolItem.model.userData &&
                     pistolItem.model.userData._bodyHolstered && wantWrist && equipped === pistolItem) {
              // drawn — holster flag cleared above
          } else if (pistolItem && pistolItem.model && !holsterOn && !wantWrist) {
              // No holster mode / no hip: hide on camera rest
              if (pistolItem.model.userData._bodyHolstered) {
                  this.unmountViewmodelToCamera(pistolItem.model);
                  this._bodyMountedModels.delete(pistolItem.model);
              }
          }
      }

      mountPistolHolster(model, hipSocket) {
          if (!model || !hipSocket) return;
          const holster = (typeof BODY_DEF !== 'undefined' && BODY_DEF.holster) ? BODY_DEF.holster : null;
          const wasOnWrist = this.body.toolMount && model.parent === this.body.toolMount;
          if (model.parent !== hipSocket) {
              if (!model.userData._camParentRest) {
                  model.userData._camParentRest = {
                      parent: model.parent,
                      pos: model.position.clone(),
                      rot: model.rotation.clone(),
                      scale: model.scale.clone()
                  };
              }
              if (wasOnWrist) {
                  try { if (this.body.setAction) this.body.setAction('use'); } catch (e) {}
                  try { if (this.body.emit) this.body.emit('holstered'); } catch (e) {}
              }
              hipSocket.add(model);
          }
          const itemId = (holster && holster.itemId) || 'pistol';
          const sm = (typeof getViewmodelWorldScale === 'function')
              ? getViewmodelWorldScale(itemId)
              : 0.30;
          model.scale.setScalar(sm);
          model.visible = true;
          model.userData._bodyHolstered = true;
          model.userData._bodyMountedTool = true;
          delete model.userData.originalPosition;

          const gl = (holster && holster.local) || [0, -0.12, 0.13];
          const palm = (holster && holster.palm) || [0.02, -0.02, 0.04];
          const eu = (holster && holster.euler) || [1.15, Math.PI, 0.2];
          model.rotation.set(eu[0], eu[1], eu[2]);
          const grip = new THREE.Vector3(gl[0], gl[1], gl[2]).multiplyScalar(sm);
          grip.applyEuler(model.rotation);
          model.position.set(palm[0] - grip.x, palm[1] - grip.y, palm[2] - grip.z);
      }

      mountViewmodelOnSocket(model, socket, opts) {
          opts = opts || {};
          if (!model || !socket) return;
          const grip = opts.grip || this.getBodyGripSpec(opts.itemId || 'pistol');
          if (model.parent !== socket) {
              if (!model.userData._camParentRest) {
                  model.userData._camParentRest = {
                      parent: model.parent,
                      pos: model.position.clone(),
                      rot: model.rotation.clone(),
                      scale: model.scale.clone()
                  };
              }
              const wasHolstered = !!(model.userData && model.userData._bodyHolstered);
              socket.add(model);
              model.visible = true;
              delete model.userData.originalPosition;
              model.userData._bodyMountedTool = true;
              delete model.userData._bodyHolstered;
              if (wasHolstered) {
                  try { if (this.body && this.body.emit) this.body.emit('drawn'); } catch (e) {}
              }
              const gl = grip.local || [0, -0.12, 0.13];
              model.userData._gunGripLocal = new THREE.Vector3(gl[0], gl[1], gl[2]);
              const palm = grip.palm || [0.015, 0.028, 0.012];
              model.userData._bodyPalm = new THREE.Vector3(palm[0], palm[1], palm[2]);
              model.userData._bodyGripSpec = grip;
          }
          const itemId = opts.itemId || 'pistol';
          const sm = (typeof getViewmodelWorldScale === 'function')
              ? getViewmodelWorldScale(itemId)
              : ((this.config.viewmodelToWorld != null) ? this.config.viewmodelToWorld : 0.30);
          model.scale.setScalar(sm);
          if (opts.holster) {
              this.mountPistolHolster(model, socket);
              return;
          }
          this.applyBodyToolHold(model, socket, model.userData._bodyGripSpec || grip);
      }

      unmountViewmodelToCamera(model) {
          if (!model) return;
          const onWrist = this.body && this.body.toolMount && model.parent === this.body.toolMount;
          const hip = this.body && this.body.sockets && this.body.sockets.hip_R;
          const onHip = hip && model.parent === hip;
          if (onWrist || onHip) {
              const rest = model.userData._camParentRest;
              const parent = (rest && rest.parent) || this.camera;
              parent.add(model);
              if (rest) {
                  model.position.copy(rest.pos);
                  model.rotation.copy(rest.rot);
                  model.scale.copy(rest.scale);
              } else if (this.weaponBasePosition) {
                  model.position.copy(this.weaponBasePosition);
              }
              model.visible = false;
          }
          delete model.userData._bodyMountedTool;
          delete model.userData._bodyMountedGun;
          delete model.userData._bodyHolstered;
          delete model.userData._gunGripLocal;
          delete model.userData._bodyAlign;
          delete model.userData._bodyPalm;
          delete model.userData._bodyGripSpec;
          delete model.userData._bodyMountRest;
          delete model.userData.originalPosition;
      }

      /** @deprecated use syncBodyToolMount */
      syncGunBodyMount() { this.syncBodyToolMount(); }

      /**
       * Natural hand hold: grip in palm, shaft/barrel in holdEuler relative to camera.
       * Handle tools keep +Y as shaft (up/forward in hand) — NOT pointed at crosshair.
       * lookFollow only adds a light pitch bias; smooth slerps so it doesn't twitch.
       */
      applyBodyToolHold(model, mount, grip) {
          if (!model || !mount || !this.camera) return;
          grip = grip || {};
          if (!this._gunAimMountQ) {
              this._gunAimMountQ = new THREE.Quaternion();
              this._gunAimCamQ = new THREE.Quaternion();
              this._gunAimLocalQ = new THREE.Quaternion();
              this._gunAimHold = new THREE.Quaternion();
              this._gunAimCorr = new THREE.Quaternion();
              this._gunAimGrip = new THREE.Vector3();
              this._gunAimPalm = new THREE.Vector3();
          }

          mount.updateWorldMatrix(true, false);
          this.camera.updateMatrixWorld(true);
          this.camera.getWorldQuaternion(this._gunAimCamQ);
          mount.getWorldQuaternion(this._gunAimMountQ);

          const he = grip.holdEuler || [0, 0, 0];
          const follow = grip.lookFollow != null ? grip.lookFollow : 0.1;
          // Base pose in camera space + light pitch from look (subtle).
          const pitchBias = (this.camera.rotation.x || 0) * follow;
          // Extra 1P tool lag from look rates (pairs with driver arm sway; keep small).
          let swayY = 0;
          let swayP = 0;
          const isGunHold = this.currentTool === (typeof TOOLS !== 'undefined' ? TOOLS.GUN : 'gun');
          if (isGunHold) {
              const yr = this._lookYawRate || 0;
              const pr = this._lookPitchRate || 0;
              swayY = Math.max(-0.12, Math.min(0.12, -yr * 0.012));
              swayP = Math.max(-0.10, Math.min(0.10, pr * 0.012));
          }
          this._gunAimHold.setFromEuler(new THREE.Euler(
              he[0] + pitchBias + swayP,
              he[1] + swayY,
              he[2],
              'YXZ'
          ));
          // desiredWorld = cam * hold
          this._gunAimLocalQ.copy(this._gunAimCamQ).multiply(this._gunAimHold);
          // local = inv(mount) * desiredWorld
          this._gunAimMountQ.invert();
          this._gunAimLocalQ.premultiply(this._gunAimMountQ);

          const smooth = grip.smooth != null ? grip.smooth : 8;
          const dt = (this._bodyToolDt > 0 && this._bodyToolDt < 0.1) ? this._bodyToolDt : 0.016;
          const alpha = 1 - Math.exp(-smooth * dt);
          model.quaternion.slerp(this._gunAimLocalQ, alpha);

          const gripLocal = model.userData._gunGripLocal || this._gunAimGrip.set(0, -0.12, 0.13);
          const sm = model.scale.x || 1;
          this._gunAimGrip.copy(gripLocal).multiplyScalar(sm);
          if (model.userData._bodyPalm) this._gunAimPalm.copy(model.userData._bodyPalm);
          else this._gunAimPalm.set(0.015, 0.028, 0.012);
          this._gunAimGrip.applyQuaternion(model.quaternion);
          model.position.copy(this._gunAimPalm).sub(this._gunAimGrip);

          if (!model.userData._bodyMountRest) {
              model.userData._bodyMountRest = { pos: new THREE.Vector3(), rot: new THREE.Euler() };
          }
          model.userData._bodyMountRest.pos.copy(model.position);
          model.userData._bodyMountRest.rot.setFromQuaternion(model.quaternion);
      }

      /** @deprecated */
      aimBodyToolAtCrosshair(model, mount, align) {
          this.applyBodyToolHold(model, mount, this.getBodyGripSpec('pistol'));
      }
      aimBodyGunAtCrosshair(model, mount) {
          this.applyBodyToolHold(model, mount, this.getBodyGripSpec('pistol'));
      }

      updateFootsteps(delta, isMoving) {
          if (!isMoving || !this.isOnGround) {
              this.footstepTimer = Math.min(this.footstepTimer || 0, 0.1);
              return;
          }
          const speed = Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z);
          if (speed < 0.7) {
              this.footstepTimer = 0;
              return;
          }
          this.footstepTimer = (this.footstepTimer || 0) - delta;
          if (this.footstepTimer > 0) return;
          const sprint = this.isSprinting && speed > this.config.speed * 1.05;
          const interval = sprint ? 0.27 : 0.39;
          this.footstepTimer = interval * (0.9 + Math.random() * 0.2);
          try {
              playSound('footstep', {
                  gain: Math.min(1.1, 0.55 + speed / 14),
                  sprint: sprint,
                  surface: this.footstepSurface()
              });
          } catch (e) {}
      }

      footstepSurface() {
          try {
              if (typeof THREE === 'undefined' || typeof groundMesh === 'undefined' || !groundMesh) return 'dirt';
              const origin = this.container.position.clone();
              origin.y -= this.halfHeight - 0.1;
              const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0), 0, 0.6);
              const list = [groundMesh];
              try {
                  if (typeof floorPatches !== 'undefined' && floorPatches && floorPatches.length) {
                      for (let i = 0; i < floorPatches.length; i++) list.push(floorPatches[i]);
                  }
              } catch (eP) {}
              if (typeof placedBlocks !== 'undefined' && placedBlocks) {
                  for (let i = 0; i < placedBlocks.length; i++) list.push(placedBlocks[i]);
              }
              const hits = ray.intersectObjects(list, true);
              if (hits.length) {
                  let o = hits[0].object;
                  while (o) {
                      const ud = o.userData || {};
                      if (ud.footstepSurface) {
                          if (typeof resolveFloorFootstep === 'function') {
                              return resolveFloorFootstep(ud.footstepSurface);
                          }
                          return ud.footstepSurface;
                      }
                      if (ud.floorId && typeof resolveFloorFootstep === 'function') {
                          return resolveFloorFootstep(ud.floorId);
                      }
                      const t = ud.type;
                      if (t === 'wood' || t === 'stone' || t === 'metal') return t;
                      o = o.parent;
                  }
              }
          } catch (e) {}
          return 'dirt';
      }

      flyUpdate(delta, keys) {
          // Creator flight: WASD + Space up + Shift down, no gravity
          const speed = 8;
          const fwd = new THREE.Vector3();
          this.camera.getWorldDirection(fwd);
          const fwdFlat = fwd.clone(); fwdFlat.y = 0;
          if (fwdFlat.lengthSq() < 0.001) fwdFlat.set(0, 0, -1);
          fwdFlat.normalize();
          const right = new THREE.Vector3().crossVectors(fwdFlat, new THREE.Vector3(0, 1, 0));
          const move = new THREE.Vector3();
          if (keys['w']) move.add(fwdFlat);
          if (keys['s']) move.sub(fwdFlat);
          if (keys['d']) move.add(right);
          if (keys['a']) move.sub(right);
          if (keys[' ']) move.y += 1;
          if (keys['shift']) move.y -= 1;
          if (move.lengthSq() > 0) {
              move.normalize().multiplyScalar(speed * delta);
              this.container.position.add(move);
              if (this.container.position.y < 0.5) this.container.position.y = 0.5;
          }
          this.velocity.set(0, 0, 0);
          this.isOnGround = false;
          this.updateColliderPosition();
          this.updateColliderBox();
      }
      processInput(keys, delta) {
          this.keys = keys; // Store current key state

          // --- Keyboard Input ---
          // Set the input values for the Character's processMovement
          this.input.forward = keys['w'] ? 1 : 0;
          this.input.backward = keys['s'] ? 1 : 0;
          this.input.left = keys['a'] ? 1 : 0;
          this.input.right = keys['d'] ? 1 : 0;

          // Determine sprinting state (affects speed in Character.processMovement)
          // Determinar si puede esprintar: el drenaje real ocurre en Character.update.
          const wantsSprint = (keys['shift'] || this.mobileSprintPressed) && this.isOnGround &&
            (this.input.forward > 0 || (this.joystickValues && this.joystickValues.y < -0.5));
          if (wantsSprint && !this.staminaExhausted && this.stamina > 0) {
            this.isSprinting = true;
          } else {
            this.isSprinting = false;
          }

          // Crouch: C = toggle, Control = hold (PR5)
          if (this.config.crouchEnabled !== false) {
              const ctrl = !!(keys['control'] || keys['ControlLeft'] || keys['ControlRight']);
              if (ctrl) {
                  this._crouchHold = true;
                  this.setCrouched(true);
              } else if (this._crouchHold) {
                  this._crouchHold = false;
                  this.setCrouched(false);
              } else if (keys['c'] && !this._crouchTogglePrev) {
                  this.setCrouched(!this.crouched);
              }
              this._crouchTogglePrev = !!keys['c'];
          }

          // Jump handling (blocked while crouched — crouchPolicy.canJump)
          const canJumpCrouch = !(this.crouched && (typeof BODY_DEF === 'undefined' || !BODY_DEF.crouchPolicy || BODY_DEF.crouchPolicy.canJump === false));
          if (canJumpCrouch && (keys[' '] || this.mobileJumpPressed) && 
              (this.isOnGround || this.coyoteTime > 0)) {
              if(this.stamina >= this.staminaJumpCost) {
                  this.velocity.y = this.config.jumpSpeed;
                  this.isOnGround = false;
                  this.coyoteTime = 0;
                  this.jumpGraceTimer = 1;
                  this.jumpCooldown = 0.2;                  
                  // When initiating jump, preserve existing momentum
                  const currentSpeed = Math.sqrt(this.velocity.x**2 + this.velocity.z**2);
                  const speedMultiplier = THREE.MathUtils.clamp(currentSpeed/this.config.speed, 0.8, 1.2);
                  this.velocity.x *= speedMultiplier;
                  this.velocity.z *= speedMultiplier;

                  this.canJump = false;
                  this.stamina -= this.staminaJumpCost;
                  this._staminaRestTimer = 0;
                  // Visual feedback
                  this.applyRecoil(0.1); // Small camera kick
                  playSound('jump');
              }
          }
          
          // Reset jump ability when grounded
          if (this.isOnGround && this.jumpCooldown <= 0) {
              this.canJump = true;
          }
          
          // Update cooldown
          if (this.jumpCooldown > 0) {
              this.jumpCooldown -= delta;
          }

          // --- Mobile Input ---
          if (this.touchMoveActive) {
              const deadzone = 0.1;
              let joyX = this.joystickValues.x;
              let joyY = this.joystickValues.y;

              if (Math.abs(joyX) < deadzone) joyX = 0;
              if (Math.abs(joyY) < deadzone) joyY = 0;

              // Combine or override keyboard input if joystick is active
              this.input.forward = Math.max(this.input.forward, joyY < 0 ? Math.abs(joyY) : 0);
              this.input.backward = Math.max(this.input.backward, joyY > 0 ? joyY : 0);
              this.input.left = Math.max(this.input.left, joyX < 0 ? Math.abs(joyX) : 0);
              this.input.right = Math.max(this.input.right, joyX > 0 ? joyX : 0);
               // Sprinting via mobile? Could add a button or check joystick magnitude/direction.
               // For now, disable sprinting if joystick is primary input source.
               // this.isSprinting = false;
          }
      }

      updateHeadBob(delta, isMoving) {
        const bobSpeed   = this.isSprinting ? this.config.headBobFrequency * 1.5 : this.config.headBobFrequency;
        const bobAmount  = this.isSprinting ? this.config.headBobAmount    * 1.2 : this.config.headBobAmount;
        const baseCamY   = this.config.height * 0.5;

        if (isMoving && this.isOnGround) {
          // ——— existing moving‐bob logic ———
          this.headBobTimer += delta * bobSpeed;
          const verticalBob   = Math.sin(this.headBobTimer * Math.PI * 2) * bobAmount;
          const horizontalBob = Math.sin(this.headBobTimer * Math.PI)     * bobAmount * 0.5;
          this.camera.position.y = baseCamY + verticalBob;
          this.camera.position.x = horizontalBob;
          this.weaponTargetBob.set(horizontalBob * 0.8, verticalBob * 0.8, 0);

        } else {
          // reset timer & lerp *fast* back to neutral
          this.headBobTimer = 0;
          this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, baseCamY, delta * 20);
          this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, 0,       delta * 20);
          this.weaponTargetBob.set(0, 0, 0);

          // once we’re “close enough,” snap exactly
          if (Math.abs(this.camera.position.y - baseCamY) < 0.001) this.camera.position.y = baseCamY;
          if (Math.abs(this.camera.position.x)             < 0.001) this.camera.position.x = 0;
        }
      }

      updateToolSwayAndBob(delta) {
          let activeToolModel = null;
          let basePosition = new THREE.Vector3();

          // Determine which model and base position to use
          if (this.heldItem && this.heldItem.model) {
              activeToolModel = this.heldItem.model;
              basePosition.copy(this.heldItemOffset);
          } else if (this.inventory.equippedItem?.model) {
              activeToolModel = this.inventory.equippedItem.model;
              // Body-mounted tools: skip camera sway (mesh follows toolMount / aim).
              if (this.body && this.body.toolMount && activeToolModel.parent === this.body.toolMount) {
                  return;
              }
              if (this.currentTool === TOOLS.GUN) {
                  basePosition.copy(this.weaponBasePosition);
              } else if (this.currentTool === TOOLS.HAMMER) {
                  basePosition.copy(this.hammerBasePosition);
              } else if (this.currentTool === TOOLS.AXE) {
                  basePosition.copy(this.axeBasePosition);
              } else if (this.currentTool === TOOLS.PICKAXE) {
                  basePosition.copy(this.pickaxeBasePosition);
              } else {
                  basePosition.copy(this.heldItemOffset);
              }
          }

          if (!activeToolModel) return;

          // Handle kickback recovery
          if (activeToolModel.userData.originalPosition) {
              activeToolModel.position.lerp(activeToolModel.userData.originalPosition, delta * 10);
              if (activeToolModel.position.distanceTo(activeToolModel.userData.originalPosition) < 0.001) {
                  activeToolModel.position.copy(activeToolModel.userData.originalPosition);
              }
          }
          // --- Sway based on camera rotation delta ---
          // (We need to track previous rotation or use velocity for better sway)
          // Simple sway based on current camera pitch:
          const swayMultiplier = 0.08;
          const targetSwayX = -this.camera.rotation.x * swayMultiplier * 1.5; // Vertical sway based on look pitch
          // Horizontal sway could be based on container rotation velocity (more complex)

          // --- Combine Base Position, Bob, and Sway ---
          const targetPosition = basePosition.clone().add(this.weaponTargetBob); // Add head bob offset

          // Smoothly interpolate the tool's position
          activeToolModel.position.x = THREE.MathUtils.lerp(activeToolModel.position.x, targetPosition.x, delta * 10.0);
          activeToolModel.position.y = THREE.MathUtils.lerp(activeToolModel.position.y, targetPosition.y, delta * 10.0);
          activeToolModel.position.z = THREE.MathUtils.lerp(activeToolModel.position.z, targetPosition.z, delta * 10.0); // Z usually doesn't bob much

          // Smoothly interpolate the tool's rotation (sway)
          activeToolModel.rotation.x = THREE.MathUtils.lerp(activeToolModel.rotation.x, targetSwayX, delta * 8.0);
          activeToolModel.rotation.y = THREE.MathUtils.lerp(activeToolModel.rotation.y, 0, delta * 8.0); // Reset Y sway
          activeToolModel.rotation.z = THREE.MathUtils.lerp(activeToolModel.rotation.z, 0, delta * 8.0); // Reset Z sway (can add roll sway later)
      }

      updateCameraRotation(delta) {
           // Smoothly recover from recoil
          this.targetCameraRotationX = THREE.MathUtils.lerp(
              this.targetCameraRotationX,
              Math.max(-this.config.maxPitch, Math.min(this.config.maxPitch, this.targetCameraRotationX)), // Clamp target first
              this.config.recoilRecoverySpeed * delta * 10 // Faster recovery adjustment
          );

          // Apply smoothed rotation to the actual camera, lerping for smoothness
           const lerpFactor = this.isOnGround ? 0.6 : 0.3; // More smoothing in air
           this.camera.rotation.x = THREE.MathUtils.lerp(
              this.camera.rotation.x,
              this.targetCameraRotationX,
              lerpFactor
          );
      }

      applyRecoil() {
          const recoilAmount = this.config.recoilAmount * (1 + Math.random() * 0.3); // Slight randomness
          this.targetCameraRotationX -= recoilAmount; // Increase pitch *target*

          // Apply a smaller, instant kick directly to camera for immediate feedback
          this.camera.rotation.x -= recoilAmount * 0.4;

          // Clamp immediately to prevent exceeding limits drastically
          this.targetCameraRotationX = Math.max(-this.config.maxPitch, Math.min(this.config.maxPitch, this.targetCameraRotationX));
          this.camera.rotation.x = Math.max(-this.config.maxPitch, Math.min(this.config.maxPitch, this.camera.rotation.x));
      }

      getMeleeStatsForTool(tool) {
          const t = tool || this.currentTool || (typeof TOOLS !== 'undefined' ? TOOLS.HANDS : 'hands');
          const table = (typeof MELEE_STATS !== 'undefined') ? MELEE_STATS : null;
          const base = (table && table[t]) ? table[t] : { damage: 4, reach: 2.2 };
          return {
              damage: base.damage != null ? base.damage : 4,
              reach: base.reach != null ? base.reach : 2.2,
              cooldown: base.cooldown != null ? base.cooldown : 0.42,
              peak: base.peak != null ? base.peak : 0.18,
              duration: base.duration != null ? base.duration : 0.42,
              stagger: base.stagger != null ? base.stagger : 0.15
          };
      }

      // ¿Hay un NPC enemigo bajo la mira dentro de reach?
      lookAtHostileNpc(reach) {
          if (!this.camera) return null;
          const r = (typeof reach === 'number') ? reach : 2.6;
          const origin = this.camera.getWorldPosition(new THREE.Vector3());
          const dir = this.camera.getWorldDirection(new THREE.Vector3());
          const ray = new THREE.Raycaster(origin, dir, 0, r);
          const targets = [];
          try { npcs.forEach(n => { if (n && n.health > 0 && n.mesh) targets.push(n.mesh); }); } catch (e) {}
          if (!targets.length) return null;
          const hits = ray.intersectObjects(targets, true);
          for (let i = 0; i < hits.length; i++) {
              let p = hits[i].object, npc = null;
              while (p) {
                  if (p.userData && p.userData.parentCharacter instanceof NPC) {
                      npc = p.userData.parentCharacter;
                      break;
                  }
                  p = p.parent;
              }
              if (npc && npc.health > 0) return npc;
          }
          return null;
      }

      // ¿Hay un jugador de presencia libre bajo la mira?
      lookAtPresenceRemote(reach) {
          try {
              if (!this.camera ||
                  typeof LaGrietaQuadrantPresence === 'undefined' ||
                  !LaGrietaQuadrantPresence.collectHitMeshes) return null;
              var r = (typeof reach === 'number') ? reach : 2.6;
              var originP = this.camera.getWorldPosition(new THREE.Vector3());
              var dirP = this.camera.getWorldDirection(new THREE.Vector3());
              var rayP = new THREE.Raycaster(originP, dirP, 0, r);
              var targetsP = LaGrietaQuadrantPresence.collectHitMeshes();
              if (!targetsP.length) return null;
              var hitsP = rayP.intersectObjects(targetsP, true);
              for (var hiP = 0; hiP < hitsP.length; hiP++) {
                  var objP = hitsP[hiP].object;
                  while (objP) {
                      if (objP.userData && objP.userData.presenceFree &&
                          objP.userData.remoteUid) {
                          return { uid: objP.userData.remoteUid };
                      }
                      objP = objP.parent;
                  }
              }
          } catch (e) {}
          return null;
      }

      // ¿Hay un nodo de recurso bajo la mira?
      lookAtResourceNode(reach) {
          if (!this.camera) return null;
          const r = (typeof reach === 'number') ? reach : 3;
          const origin = this.camera.getWorldPosition(new THREE.Vector3());
          const dir = this.camera.getWorldDirection(new THREE.Vector3());
          const ray = new THREE.Raycaster(origin, dir, 0, r);
          const hits = ray.intersectObjects(collidableObjects, true);
          for (let i = 0; i < hits.length; i++) {
              let node = hits[i].object;
              while (node && !node.isResourceNode) node = node.parent;
              if (node && node.isResourceNode && typeof node.harvest === 'function') return node;
          }
          return null;
      }

      /** Tool melee or fists strike (peak-resolved on Character). */
      meleeAttack(damage, reach) {
          if (isGamePaused || !this.camera) return false;
          // Fists lab: always MELEE_FISTS — ignore tool-stat overrides (mobile/hands path)
          if (this.usesFistsCombat()) {
              return this.startStrike({ fists: true });
          }
          if (typeof meleeCooldown !== 'undefined' && meleeCooldown > 0) return false;
          return this.startStrike({
              fists: false,
              damage: damage,
              reach: reach,
              tool: this.currentTool
          });
      }

      handleMouseMove(event, sensitivity = this.config.sensitivity) {
          if (isGamePaused) return;

          const movementX = event.movementX || 0;
          const movementY = event.movementY || 0;

          // Rotate the character container (Y-axis, horizontal look)
          this.container.rotation.y -= movementX * sensitivity;

          // Adjust the target camera pitch (X-axis, vertical look)
          this.targetCameraRotationX -= movementY * sensitivity;

          // Clamp the target pitch immediately
          this.targetCameraRotationX = Math.max(-this.config.maxPitch, Math.min(this.config.maxPitch, this.targetCameraRotationX));
      }

      updateStatsHUD() {
          const statsDiv = document.getElementById('stats');
          if (!statsDiv) return;

          if (typeof LaGrietaHud !== 'undefined' && typeof LaGrietaHud.renderVitals === 'function') {
              LaGrietaHud.renderVitals(this, statsDiv);
              const resEl = document.getElementById('hudRes');
              if (typeof LaGrietaHud.renderResources === 'function' && (!resEl || !resEl.children.length)) {
                  LaGrietaHud.renderResources();
              }
              return;
          }

          const hp = Math.max(0, Math.min(100, Math.round(this.health)));
          const energy = Math.max(0, Math.min(100, Math.round(this.energy)));
          const stamina = Math.max(0, Math.min(this.maxStamina || 100, Math.round(this.stamina)));
          statsDiv.innerHTML = `♥ ${hp} · ⚡ ${energy} · 🛡 ${stamina}${this.staminaExhausted ? ' ⚠' : ''}`;
      }

      updateToolHUD() {
          const hud = document.getElementById('toolHud');
          if (hud) {
              const toolNames = {hands:'Manos', gun:'Pistola', hammer:'Martillo', axe:'Hacha', pickaxe:'Pico', torch:'Antorcha'};
              const toolIconId = {
                  hands: 'hands', gun: 'pistol', hammer: 'hammer',
                  axe: 'axe', pickaxe: 'pickaxe', torch: 'torch'
              };
              const lookId = toolIconId[this.currentTool] || this.currentTool;
              const label = toolNames[this.currentTool] || this.currentTool;
              hud.innerHTML = '';
              const row = document.createElement('div');
              row.className = 'tool-hud-row';
              const ico = document.createElement('span');
              ico.className = 'tool-hud-ico';
              if (typeof fillIconElement === 'function') {
                  fillIconElement(ico, lookId, {
                      size: 22,
                      fallback: (typeof identityGlyph === 'function') ? identityGlyph(lookId, '🔧') : '🔧'
                  });
              } else if (typeof identityGlyph === 'function') {
                  ico.textContent = identityGlyph(lookId, '🔧');
              }
              const txt = document.createElement('span');
              txt.className = 'tool-hud-txt';
              let line = 'Herramienta: ' + label;
              if (this.heldItem) line += '\nEn mano: ' + (this.heldItem.name || 'Item');
              txt.textContent = line;
              row.appendChild(ico);
              row.appendChild(txt);
              hud.appendChild(row);
          }
          try { if (typeof refreshBuildBarVisibility === 'function') refreshBuildBarVisibility(); } catch (e) {}
      }

      setTool(newTool) {
          // Don't change if already using this tool
          if (this.currentTool === newTool) return;

          // Find first item matching the tool type
          const toolItem = this.inventory.items.find(i => 
              i.toolType === newTool
          );

          if (toolItem) {
              this.currentTool = newTool;
              this.inventory.equipItem(toolItem);
          } else {
              this.currentTool = TOOLS.HANDS;
              this.inventory.unequipItem();
          }

          try { this.syncFistsGuardGate(); } catch (e) {}
          this.updateToolModelVisibility();
          this.updateToolHUD();
          updateActionButton(); // Ensure mobile button updates
      }

      updateToolModelVisibility() {
        // Hide all item models first (holstered pistol stays visible — syncBodyToolMount owns it)
        this.inventory.items.forEach(item => {
          if (!item.model) return;
          if (item.model.userData && item.model.userData._bodyHolstered) return;
          item.model.visible = false;
        });

        // Show equipped item if any
        const equipped = this.inventory.equippedItem;
        if (equipped && equipped.model) {
          // Modo creador: el martillo prestado no debe tapar la vista.
          const hideCreatorHammer = (typeof creatorMode !== 'undefined' && creatorMode) &&
              equipped.toolType === TOOLS.HAMMER;
          if (!hideCreatorHammer) equipped.model.visible = true;
        }

        updateActionButton(); // Add this line
      }

      autoAssignQuickSlots() {
          // Find tools/weapons in inventory and assign to quick slots
          this.inventory.items.forEach((item, index) => {
              if (index < this.inventory.quickSlots.length) { // Only assign to available slots
                  if (item.type === 'weapon' || item.type === 'tool') {
                      const emptySlot = this.inventory.quickSlots.findIndex(slot => !slot);
                      if (emptySlot >= 0) this.inventory.assignToQuickSlot(item, emptySlot);
                  }
              }
          });
          
          // Update UI
          this.inventory.updateQuickSlotUI();
      }

      updateInteractionRaycast() {
          const rayOrigin = new THREE.Vector3();
          const rayDirection = new THREE.Vector3();
          this.camera.getWorldPosition(rayOrigin);
          this.camera.getWorldDirection(rayDirection);

          const raycaster = new THREE.Raycaster(rayOrigin, rayDirection, 0.1, this.config.interactionReach);
          const tileMarkers = (window.LaGrietaQuadrantTiles &&
              typeof window.LaGrietaQuadrantTiles.getInteractables === 'function')
              ? window.LaGrietaQuadrantTiles.getInteractables() : [];
          const interactables = [...collidableObjects, ...placedBlocks, ...tileMarkers].filter(obj =>
              obj.visible && (obj.isPickupable || obj.isInteractable || obj.userData?.isDoor)
          );

          const hits = raycaster.intersectObjects(interactables, true);
          const promptElement = document.getElementById('interactionPrompt');
          
          // Reset all highlights
          interactables.forEach(obj => {
              if (obj.userData.originalMaterial) {
                  obj.material = obj.userData.originalMaterial;
                  delete obj.userData.originalMaterial;
              }
          });

          if (hits.length > 0) {
              const hit = hits[0];
              const target = hit.object.isPickupable || hit.object.isInteractable ? hit.object : 
                            (hit.object.parent?.isPickupable || hit.object.parent?.isInteractable ? hit.object.parent : null);

              if (target) {
                  // Highlight the object
                  if (target.material && !target.userData.originalMaterial) {
                      target.userData.originalMaterial = target.material;
                      target.material = target.material.clone();
                      // Only lit materials expose an `emissive` uniform. Adding the
                      // property to MeshBasicMaterial makes Three look up a missing
                      // uniform and throw every frame while the target is highlighted.
                      if (target.material.emissive && target.material.emissive.isColor) {
                          target.material.emissive.setHex(0x888800);
                          target.material.emissiveIntensity = 0.5;
                      }
                  }
                  let promptText = '';
                  if (target.userData?.isDoor) {
                      const doorRoot = target.userData.doorRoot || target;
                      const doorUd = doorRoot.userData || target.userData || {};
                      if (doorUd.target || target.userData.target) {
                          promptText = doorUd.locked ?
                              "[E] Necesitás la llave para cruzar" :
                              `[E] Cruzar → ${doorUd.targetName || (doorUd.target && doorUd.target.name) || 'vecino'}`;
                      } else {
                          promptText = doorUd.locked ?
                              "[E] Abrir puerta (llave)" :
                              `[E] ${doorUd.open ? "Cerrar" : "Abrir"} puerta`;
                      }
                  } else if (target.isPickupable) {
                      promptText = target.userData && (target.userData.tutorialBag || target.userData.playgroundBag)
                          ? '[E] Tomar mochila'
                          : `[E] Agarrar ${target.name || 'objeto'}`;
                  } else if (target.isInteractable) {
                      promptText = `[E] ${target.userData.interactPrompt || "Interact"}`;
                  }

                  if (promptElement && promptText) {
                      promptElement.textContent = fpsPromptText(promptText);
                      promptElement.style.opacity = '1';
                      return;
                  }
              }
          }

          if (promptElement && typeof containerLookPrompt === 'function') {
              const wp = containerLookPrompt();
              if (wp) {
                  promptElement.textContent = fpsPromptText(wp);
                  promptElement.style.opacity = '1';
                  return;
              }
          }

          if (promptElement && typeof dialogLookPrompt === 'function') {
              const dp = dialogLookPrompt();
              if (dp) {
                  promptElement.textContent = fpsPromptText(dp);
                  promptElement.style.opacity = '1';
                  return;
              }
          }

          if (promptElement && typeof cartelLookPrompt === 'function') {
              const cp = cartelLookPrompt();
              if (cp) {
                  promptElement.textContent = fpsPromptText(cp);
                  promptElement.style.opacity = '1';
                  return;
              }
          }

          if (promptElement) {
              promptElement.style.opacity = '0';
          }
      }

      interactOrPickup() {
          const rayOrigin = new THREE.Vector3();
          const rayDirection = new THREE.Vector3();
          this.camera.getWorldPosition(rayOrigin);
          this.camera.getWorldDirection(rayDirection);

          const raycaster = new THREE.Raycaster(rayOrigin, rayDirection, 0.1, this.config.interactionReach);
          const tileMarkers = (window.LaGrietaQuadrantTiles &&
              typeof window.LaGrietaQuadrantTiles.getInteractables === 'function')
              ? window.LaGrietaQuadrantTiles.getInteractables() : [];
          const interactables = [...collidableObjects, ...placedBlocks, ...tileMarkers].filter(obj =>
              obj.visible &&
              obj !== this.collider &&
              obj !== this.colliderBoxHelper &&
              obj !== groundMesh &&
              (obj.isPickupable || obj.isInteractable || obj.userData?.isDoor)
          );

          const hits = raycaster.intersectObjects(interactables, true);
          if (hits.length > 0) {
              const hitObject = hits[0].object;
              const interactTarget = hitObject.isPickupable || hitObject.isInteractable ? hitObject : 
                                  (hitObject.parent?.isPickupable || hitObject.parent?.isInteractable ? hitObject.parent : null);

              if (!interactTarget) return false;

              // Priority 1: Door interaction
              if (interactTarget.userData?.isDoor) {
                  this.tryOpenDoor(interactTarget);
                  return true;
              }

              // Priority 2: Pickup items (regardless of current tool)
              if (interactTarget.isPickupable && !interactTarget.userData.collected) {
                  if (interactTarget.userData && interactTarget.userData.tutorialBag) {
                      if (typeof directorPickupTutorialBag === 'function') {
                          try { directorPickupTutorialBag(interactTarget); } catch (e) {}
                      }
                      return true;
                  }
                  if (interactTarget.userData && interactTarget.userData.playgroundBag) {
                      if (typeof pickupPlaygroundBag === 'function') {
                          try { pickupPlaygroundBag(interactTarget); } catch (e) {}
                      }
                      return true;
                  }
                  if (!this.heldItem) {
                      this.pickupItem(interactTarget);
                      return true;
                  }
                  console.log("Hands are full!");
                  return false;
              }

              // Priority 3: Other interactions
              if (interactTarget.isInteractable && interactTarget.userData.interact) {
                  interactTarget.userData.interact(this);
                  return true;
              }
          }
          return false;
      }

      tryOpenDoor(door) {
          if (!door || !door.userData || !door.userData.isDoor) return;
          const root = door.userData.doorRoot || door;
          const leaf = root.userData.doorLeaf || door;
          const stateHost = root.userData.isDoor ? root : door;
          try { if (typeof ensureDoorStableId === 'function') ensureDoorStableId(root); } catch (e) {}

          function syncDoorState(locked, open) {
            stateHost.userData.locked = locked;
            stateHost.userData.open = open;
            if (leaf && leaf.userData) {
              leaf.userData.locked = locked;
              leaf.userData.open = open;
            }
            if (root !== stateHost && root.userData) {
              root.userData.locked = locked;
              root.userData.open = open;
            }
          }
          function doorCollidable() {
            return (root.userData && root.userData.collideMesh) || leaf || door;
          }
          function setDoorOpenVisual(open) {
            const matTarget = leaf && leaf.material ? leaf : (door.material ? door : null);
            if (!matTarget || !matTarget.material) return;
            if (open) {
              matTarget.castShadow = false;
              matTarget.material.transparent = true;
              matTarget.material.opacity = 0.3;
              try { matTarget.material.color.setHex(identityTint('ok-green', 0x00FF00)); } catch (e) {}
            } else {
              matTarget.castShadow = true;
              matTarget.material.transparent = false;
              matTarget.material.opacity = 1;
            }
          }

          if (stateHost.userData.locked) {
              if (this.inventory.hasKey(stateHost.userData.requiredKey)) {
                  syncDoorState(false, true);
                  console.log("Door unlocked and opened!");
                  playSound('door_open');

                  if (stateHost.userData.consumeKey) {
                      try { this.inventory.removeKey(stateHost.userData.requiredKey); } catch (e) {}
                  }

                  setDoorOpenVisual(true);
                  const col = doorCollidable();
                  const index = collidableObjects.indexOf(col);
                  if (index > -1) collidableObjects.splice(index, 1);

                  if (typeof stateHost.userData.onOpened === 'function') {
                      try { stateHost.userData.onOpened(root); } catch (e) {}
                  }
              } else {
                  console.log("This door is locked!");
                  playSound('door_locked');
                  showMessage("Necesitás la llave dorada para abrir esta puerta");
                  return;
              }
          } else {
              const nextOpen = !stateHost.userData.open;
              syncDoorState(false, nextOpen);
              playSound(nextOpen ? 'door_open' : 'door_close');
              setDoorOpenVisual(nextOpen);
              const col = doorCollidable();
              if (nextOpen) {
                  const index = collidableObjects.indexOf(col);
                  if (index > -1) collidableObjects.splice(index, 1);
              } else {
                  if (!collidableObjects.includes(col)) {
                      collidableObjects.push(col);
                  }
              }
          }

          // PR7: sync door open state (portals still blocked in goThroughDoor).
          try {
              if (typeof onlineChestsSync === 'function' && onlineChestsSync()) {
                  const did = door.did || (door.userData && door.userData.did);
                  if (did) {
                      if (typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                          typeof onlinePublishDoorEvent === 'function') {
                          const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                          onlinePublishDoorEvent(did, !!door.userData.open, me ? me.uid : null);
                      } else if (typeof onlineSendDoorIntent === 'function') {
                          onlineSendDoorIntent(did, !!door.userData.open);
                      }
                  }
              }
          } catch (e) {}

          // Puerta-portal: viajar con el ROOT (hoja/collider no siempre traen target).
          if (stateHost.userData.open && stateHost.userData.target && typeof goThroughDoor === 'function') {
              goThroughDoor(root);
          }
      }

      pickupItem(item) {
          const def = item.userData.itemData || ITEM_DEFINITIONS[item.name.toLowerCase().replace(/\s+/g, '_')];
          if (!def) {
              console.warn("No definition found for item:", item.name);
              return;
          }

          // PR6 guest: intent loot; bag grant + world rm llegan por event.
          try {
              if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                  typeof ONLINE !== 'undefined' && !ONLINE.isHost) {
                  try { if (typeof ensureItemStableId === 'function') ensureItemStableId(item); } catch (e) {}
                  const iid = item.iid || (item.userData && item.userData.iid);
                  if (!iid) return;
                  try { playSound('pickup'); } catch (e) {}
                  try {
                      if (item.position && typeof playVfxPickupSoft === 'function') playVfxPickupSoft(item.position);
                  } catch (e) {}
                  if (typeof onlineSendLootIntent === 'function') onlineSendLootIntent(iid);
                  return;
              }
          } catch (e) {}

          // Handle keys separately - add to keychain
          if (def.type === 'key') {
              if (this.inventory.addKey(def.keyId || def.id, def.name)) {
                  // Remove from world
                  this.scene.remove(item);
                  collidableObjects.splice(collidableObjects.indexOf(item), 1);
                  playSound('key-pickup');
                  try {
                      if (item.position && typeof playVfxPickupSoft === 'function') playVfxPickupSoft(item.position);
                  } catch (e) {}
                  try {
                      if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                          typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                          typeof onlineHostPublishLootRemove === 'function') {
                          const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                          onlineHostPublishLootRemove(item, me ? me.uid : null);
                      }
                  } catch (e) {}
                  // Solo la llave de salida del tótem NE (no la del vestíbulo).
                  if (item.userData && item.userData.tutorialExitKey &&
                      typeof directorOnTutorialKeyPicked === 'function') {
                      try { directorOnTutorialKeyPicked(); } catch (e) {}
                  }
                  return;
              }
              return;
          }

          // Handle ammo separately - add to ammo count
          if (def.type === 'ammo') {
              const amt = (item.userData && typeof item.userData.amount === 'number') ? item.userData.amount : def.amount;
              if (this.inventory.addAmmo(def.ammoType, amt)) {
                  // Remove from world
                  this.scene.remove(item);
                  collidableObjects.splice(collidableObjects.indexOf(item), 1);
                  playSound('ammo-pickup');
                  try {
                      if (item.position && typeof playVfxPickupSoft === 'function') playVfxPickupSoft(item.position);
                  } catch (e) {}
                  this.inventory.updateAmmoUI();
                  try {
                      if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                          typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                          typeof onlineHostPublishLootRemove === 'function') {
                          const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                          onlineHostPublishLootRemove(item, me ? me.uid : null);
                      }
                  } catch (e) {}
                  return;
              }
              return;
          }

          // Handle loose resources separately - ocupan un slot de la mochila
          if (def.type === 'resource') {
              const key = def.resourceKey || def.id;
              const amt = (item.userData && typeof item.userData.amount === 'number') ? item.userData.amount : (def.amount || 1);
              const added = this.inventory.addResource(key, amt);
              if (added <= 0) {
                  try { showMessage('Mochila llena — no entra ' + ((typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[key]) || key)); } catch (e) {}
                  return;
              }
              this.scene.remove(item);
              const ri = collidableObjects.indexOf(item);
              if (ri > -1) collidableObjects.splice(ri, 1);
              if (typeof worldItems !== 'undefined') {
                  const wi = worldItems.indexOf(item);
                  if (wi > -1) worldItems.splice(wi, 1);
              }
              playSound('pickup');
              try { updateResourceHUD(); } catch (e) {}
              try { showMessage('+' + added + ' ' + ((typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[key]) || key)); } catch (e) {}
              try {
                  if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                      typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                      typeof onlineHostPublishLootRemove === 'function') {
                      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                      onlineHostPublishLootRemove(item, me ? me.uid : null);
                  }
              } catch (e) {}
              return;
          }

          // Build inventory entry for regular items
          const inventoryItem = {
              ...def,
              quantity: 1,
              model: item
          };

          if (this.inventory.addItem(inventoryItem)) {
              if ((def.id === 'food' || def.type === 'consumable' && def.healAmount > 0) &&
                  typeof directorOnFoodLesson === 'function') {
                  try { directorOnFoodLesson(); } catch (e) {}
              }
              // Remove from world
              this.scene.remove(item);
              collidableObjects.splice(collidableObjects.indexOf(item), 1);
              playSound('pickup');
              try {
                  if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                      typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                      typeof onlineHostPublishLootRemove === 'function') {
                      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                      onlineHostPublishLootRemove(item, me ? me.uid : null);
                  }
              } catch (e) {}

              // Auto-assign to first empty quick slot if weapon/tool
              if (inventoryItem.type === 'weapon' || inventoryItem.type === 'tool') {
                  // Add to first empty quick slot
                  const emptySlot = this.inventory.quickSlots.findIndex(slot => !slot);
                  if (emptySlot >= 0 && emptySlot < this.inventory.quickSlots.length) {
                      this.inventory.assignToQuickSlot(inventoryItem, emptySlot);
                  }
                  // Re-run auto-assign to organize slots
                  this.autoAssignQuickSlots();
              }

              // Auto-equip weapons immediately
              if (inventoryItem.type === 'weapon' || inventoryItem.type === 'tool') {
                  const addedItem = this.inventory.items.find(i => i.id === inventoryItem.id && i.model === item);
                  if (addedItem) {
                      this.inventory.equipItem(addedItem);
                      this.currentTool = def.toolType;
                      this.camera.add(item);
                      item.position.copy(this.heldItemOffset);
                      item.rotation.set(0,0,0);
                  }
              }

              this.updateToolModelVisibility();
              this.updateToolHUD();
              this.inventory.updateAmmoUI();
              this.inventory.updateWeaponHUD();
              this.inventory.updateQuickSlotUI();
          } else {
              console.log("Inventory full - can't pick up", item.name);
          }
      }

      dropItem() {
          if (!this.heldItem || !this.heldItem.mesh) return;

          console.log("Dropping:", this.heldItem.name);
          const itemMesh = this.heldItem.mesh;
          const dropDirection = this.camera.getWorldDirection(new THREE.Vector3());
          const dropPosition = this.container.position.clone()
              .add(new THREE.Vector3(0, this.config.height * 0.2, 0)) // Drop from chest height
              .add(dropDirection.clone().multiplyScalar(1.0)); // Drop 1 unit in front

          // PR6 guest: clear hands locally; host spawns shared world item via drop intent.
          try {
              if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                  typeof ONLINE !== 'undefined' && !ONLINE.isHost) {
                  const id = (itemMesh.userData && itemMesh.userData.itemKey) ||
                      (this.heldItem.id) || itemMesh.name || 'food';
                  this.camera.remove(itemMesh);
                  this.heldItem = null;
                  this.updateToolModelVisibility();
                  this.updateToolHUD();
                  try {
                      if (typeof onlineSendDropIntent === 'function') {
                          onlineSendDropIntent({
                              id: id,
                              x: dropPosition.x,
                              y: dropPosition.y,
                              z: dropPosition.z,
                              amount: 1
                          });
                      }
                  } catch (e) {}
                  return;
              }
          } catch (e) {}

          // Remove from camera group and add back to scene
          this.camera.remove(itemMesh);
          this.scene.add(itemMesh);

          itemMesh.position.copy(dropPosition);
          itemMesh.userData.velocity = dropDirection.clone().multiplyScalar(2); // Small forward push
          itemMesh.userData.velocity.y += 1.0; // Small upward push

          // Add back to collidables and mark as not collected
          itemMesh.userData.collected = false;
          collidableObjects.push(itemMesh);
          try {
              if (typeof worldItems !== 'undefined' && worldItems.indexOf(itemMesh) === -1) {
                  worldItems.push(itemMesh);
              }
          } catch (e) {}
          try { if (typeof ensureItemStableId === 'function') ensureItemStableId(itemMesh); } catch (e) {}

          this.heldItem = null; // Clear held item reference

          this.updateToolModelVisibility(); // Show gun/hammer if appropriate
          this.updateToolHUD();

          // PR6 host: publish spawn so guests see the dropped item.
          try {
              if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                  typeof ONLINE !== 'undefined' && ONLINE.isHost) {
                  ONLINE.dropSeq = (ONLINE.dropSeq || 0) + 1;
                  const key = (itemMesh.userData && itemMesh.userData.itemKey) || itemMesh.name || 'item';
                  const base = itemMesh.iid || key;
                  itemMesh.iid = String(base) + '_d' + ONLINE.dropSeq;
                  try { itemMesh.userData.iid = itemMesh.iid; } catch (e) {}
                  if (typeof onlinePublishEvent === 'function') {
                      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                      onlinePublishEvent({
                          k: 'loot',
                          iid: itemMesh.iid,
                          id: key,
                          x: Math.round(itemMesh.position.x * 100) / 100,
                          y: Math.round(itemMesh.position.y * 100) / 100,
                          z: Math.round(itemMesh.position.z * 100) / 100,
                          amount: 1,
                          rm: false,
                          by: me ? me.uid : null
                      });
                  }
              }
          } catch (e) {}
      }

      // Use tool for resouces and personal protection
      handleAttack() {
          // Only proceed if we're using a harvesting tool
          if (![TOOLS.AXE, TOOLS.PICKAXE].includes(this.currentTool)) {
              // If not a harvesting tool, try interaction instead
              this.interactOrPickup();
              return;
          }

          const ray = new THREE.Raycaster(
              this.camera.getWorldPosition(new THREE.Vector3()),
              this.camera.getWorldDirection(new THREE.Vector3()),
              0,
              3
          );

          const hits = ray.intersectObjects(collidableObjects, true);

          for (const hit of hits) {
              let node = hit.object;
              while (node && !node.isResourceNode) node = node.parent;

              if (!node || !node.isResourceNode) continue;

              if (typeof node.harvest !== 'function') {
                  console.error("Resource node missing .harvest() method!", node);
                  continue;
              }

              // Check if we're using the correct tool for this resource
              let requiredTool;
              switch(node.type) {
                  case 'wood':
                      requiredTool = TOOLS.AXE;
                      break;
                  case 'stone':
                  case 'metal':
                      requiredTool = TOOLS.PICKAXE;
                      break;
                  default:
                      console.warn("Unknown resource type:", node.type);
                      continue;
              }

              if (this.currentTool !== requiredTool) {
                  showMessage("¡Herramienta equivocada!");
                  return;
              }

              // Fase C: harvest swing on body
              try {
                  if (this.body) {
                      if (typeof this.body.playSwing === 'function') this.body.playSwing();
                      else if (typeof this.body.setAction === 'function') this.body.setAction('swing');
                  }
              } catch (e) {}

              // PR6 guest: swing FX + harvest intent; grant vía event node.gained.
              const lootSyncGuest = (typeof onlineLootSync === 'function' && onlineLootSync() &&
                  typeof ONLINE !== 'undefined' && !ONLINE.isHost);
              if (lootSyncGuest) {
                  try { if (typeof ensureNodeStableId === 'function') ensureNodeStableId(node); } catch (e) {}
                  const nid = node.nid || (node.userData && node.userData.nid);
                  createHarvestEffect(hit.point, node.type);
                  playSoundAt('harvest', hit.point, { surface: node.type, gain: 0.9, maxDist: 30 });
                  try {
                      if (typeof onlineSendHarvestIntent === 'function') {
                          onlineSendHarvestIntent(nid, this.currentTool);
                      }
                  } catch (e) {}
                  break;
              }

              const efficiency = this.inventory.equippedItem?.efficiency || 1;
              const gained = node.harvest(efficiency);

              if (gained > 0) {
                  // Fauna neuronal: un nodo polinizado da +1 recurso
                  const pollinated = !!(node.userData && node.userData.pollinatedUntil &&
                      performance.now() < node.userData.pollinatedUntil);
                  const amount = gained + (pollinated ? 1 : 0);
                  const added = this.inventory.addResource(node.type, amount);
                  if (added <= 0) {
                      try { showMessage('Mochila llena — no entra más ' + ((typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[node.type]) || node.type)); } catch (e) {}
                      break;
                  }
                  updateResourceHUD();
                  createHarvestEffect(hit.point, node.type);
                  playSoundAt('harvest', hit.point, { surface: node.type, gain: 0.9, maxDist: 30 });
                  // PR6 host: mirror node HP/gained to guests.
                  try {
                      if (typeof onlineLootSync === 'function' && onlineLootSync() &&
                          typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                          typeof onlineHostPublishNodeHit === 'function') {
                          const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                          onlineHostPublishNodeHit(node, node.type, amount, me ? me.uid : null);
                      }
                  } catch (e) {}
                  if (pollinated) {
                      try { showMessage('¡Polinizado! +1 ' + ((typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[node.type]) || node.type)); } catch (e) {}
                  }
                  if (node.type === 'wood' && typeof directorOnWoodHarvested === 'function') {
                      try { directorOnWoodHarvested(); } catch (e) {}
                  }
                  if ((node.type === 'stone' || node.type === 'metal') &&
                      typeof directorOnPickaxeResourceHarvested === 'function') {
                      try { directorOnPickaxeResourceHarvested(); } catch (e) {}
                  }
              }

              break;
          }
      }
      //Rewrite Character method to include player interactions
      handleCollectible(collectible) {
          if (!collectible || !collectible.userData || collectible.userData.collected) return;

          // Ammo: only consume the world prop if inventory accepts at least 1
          if (collectible.type === 'ammo') {
              const inv = this.inventory;
              if (!inv) return;
              const want = Math.max(1, collectible.userData.amount || 12);
              const ammoType = collectible.userData.ammoType || 'pistol';
              let added = 0;
              try {
                  added = (typeof inv.addAmmoAmount === 'function')
                      ? (inv.addAmmoAmount(ammoType, want) || 0)
                      : (inv.addAmmo(ammoType, want) ? want : 0);
              } catch (e) { added = 0; }
              if (!(added > 0)) return; // bag full — leave on floor, walkable again next frame
              if (added < want) collectible.userData.amount = want - added;
              else {
                  collectible.userData.collected = true;
                  try { this.scene.remove(collectible); } catch (e) {}
                  const index = collidableObjects.indexOf(collectible);
                  if (index > -1) collidableObjects.splice(index, 1);
                  try {
                      if (typeof worldItems !== 'undefined') {
                          const wi = worldItems.indexOf(collectible);
                          if (wi > -1) worldItems.splice(wi, 1);
                      }
                  } catch (e) {}
              }
              try { playSound('ammo-pickup'); } catch (e) {}
              try { inv.updateAmmoUI(); } catch (e) {}
              return;
          }

          // Recursos sueltos por contacto: si la mochila está llena quedan
          // en el suelo en vez de perderse (mismo criterio que la munición).
          if (collectible.type === 'branch' || collectible.type === 'pebble' || collectible.type === 'scrap') {
              const invR = this.inventory;
              if (!invR) return;
              const defR = collectible.userData.itemData || {};
              const rKey = defR.resourceKey ||
                  (collectible.type === 'branch' ? 'wood' : collectible.type === 'pebble' ? 'stone' : 'metal');
              const amtR = Math.max(1, Math.floor(Number(defR.amount) || 2));
              let addedR = 0;
              try { addedR = invR.addResource(rKey, amtR) || 0; } catch (e) { addedR = 0; }
              if (!(addedR > 0)) return;
              collectible.userData.collected = true;
              try { this.scene.remove(collectible); } catch (e) {}
              const indexR = collidableObjects.indexOf(collectible);
              if (indexR > -1) collidableObjects.splice(indexR, 1);
              try {
                  if (typeof worldItems !== 'undefined') {
                      const wiR = worldItems.indexOf(collectible);
                      if (wiR > -1) worldItems.splice(wiR, 1);
                  }
              } catch (e) {}
              try { playSound('pickup'); } catch (e) {}
              return;
          }

          collectible.userData.collected = true;
          
          // Remove from scene
          this.scene.remove(collectible);
          const index = collidableObjects.indexOf(collectible);
          if (index > -1) collidableObjects.splice(index, 1);
          
          console.log("Player handleCollectible(collectible) ",collectible);
          // Handle different collectible types
          switch(collectible.type) {
              case 'food':
                  this.health = Math.min(100, this.health + (collectible.userData.healAmount || 20));
                  playSound('health-regen');
                  this.foodCollected++;
                  if (typeof directorOnFoodLesson === 'function') {
                      try { directorOnFoodLesson(); } catch (e) {}
                  }
                  break;
                  
              case 'toxin':
                  this.health -= collectible.userData.damageAmount || 30;
                  if (this.health < 0) this.health = 0;
                  this.applyDamageEffect({ heavy: true });
                  this.updateStatsHUD();

                  this.toxinsCollected++;
                  playSound('damage-taken');
                  break;
                  
              case 'key':
                  this.inventory?.addKey(
                      collectible.userData.keyId,
                      collectible.name
                  );
                  playSound('key-pickup');
                  break;
                  
              default:
                  if (collectible.isPickupable) {
                      this.pickupItem(collectible);
                  }
          }
          
          this.updateStatsHUD?.();
      }
      // Player-specific damage effect (screen flash + camera kick + 1P flinch)
      applyDamageEffect(opts) {
          opts = opts || {};
          const heavy = !!opts.heavy || (this.maxHealth > 0 && this.health <= this.maxHealth * 0.35);
          const damageOverlay = document.getElementById('damageOverlay');
          if (damageOverlay) {
              damageOverlay.style.opacity = heavy ? '0.88' : '0.62';
              damageOverlay.style.transition = 'opacity 0.04s linear';
              setTimeout(() => {
                  damageOverlay.style.transition = heavy ? 'opacity 0.45s ease-out' : 'opacity 0.3s ease-out';
                  damageOverlay.style.opacity = '0';
              }, heavy ? 80 : 50);
          }
          // Camera kick + body flinch (1P arms react)
          try {
              this.applyRecoil(heavy ? 0.24 : 0.14);
              if (this.body && typeof this.body.playHit === 'function') {
                  this.body.playHit({
                      side: Math.random() < 0.5 ? -1 : 1,
                      heavy: heavy
                  });
              }
          } catch (e) {}
      }

      /**
       * Symmetric with NPC.takeDamage: guard chips damage (future shield).
       * @param {number} amount
       * @param {object} [opts]
       */
      takeDamage(amount, opts) {
          if (this.health <= 0) return;
          opts = opts || {};
          let dmg = amount;
          let zone = opts.zone || null;
          if (!zone && opts.hitY != null && typeof classifyHitOnCharacter === 'function') {
              zone = classifyHitOnCharacter(this, opts.hitY);
          }
          if (zone && typeof hitZoneMultiplier === 'function' && opts.scaleByZone !== false && opts.preScaled !== true) {
              dmg = Math.max(1, Math.round(amount * hitZoneMultiplier(zone)));
          }
          let blocked = false;
          if (this.isGuarding && opts.ignoreGuard !== true) {
              const fs = (typeof this.getFistsStats === 'function') ? this.getFistsStats() : null;
              let mult = (fs && fs.guardDamageMult != null) ? fs.guardDamageMult : 0.18;
              // S1 Soft: tired guard absorbs worse
              const guardTired = !!(fs && (this.stamina || 0) < (fs.guardTiredBelow != null ? fs.guardTiredBelow : 15));
              if (guardTired) {
                  mult = fs.guardTiredMult != null ? fs.guardTiredMult : 0.45;
              }
              dmg = Math.max(1, Math.round(dmg * mult));
              blocked = true;
              try {
                  if (typeof this.spendFistsStamina === 'function') {
                      this.spendFistsStamina(fs && fs.blockHitCost != null ? fs.blockHitCost : 4);
                  }
              } catch (e) {}
              // Feedback: bloqueaste con la guardia cansada (filtra 45%).
              if (guardTired) this.flashStaminaOverlay(0.4);
              try {
                  if (this.body && typeof this.body.emit === 'function') this.body.emit('blocked', zone);
              } catch (e) {}
              try {
                  if (typeof noteCombatLabBlock === 'function') noteCombatLabBlock('player');
              } catch (e) {}
          }
          this.health -= dmg;
          if (this.health < 0) this.health = 0;
          if (blocked) {
              // Guard holds: chip only — no screen flinch / body hit react
              try { this.updateStatsHUD(); } catch (e) {}
          } else {
              const heavy = opts.heavy != null
                  ? !!opts.heavy
                  : (zone === 'head' || dmg >= 18 || (this.maxHealth > 0 && this.health <= this.maxHealth * 0.35));
              try { this.applyDamageEffect({ heavy: heavy }); } catch (e) {}
              try { this.updateStatsHUD(); } catch (e) {}
          }
          if (this.health <= 0) {
              try { showGameOver(); } catch (e) {}
          }
      }
  }

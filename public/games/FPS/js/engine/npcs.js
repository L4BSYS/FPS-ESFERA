// js/engine/npcs.js — NPCs y criaturas (fusionado 2026-12-27 desde npc.js + npcPresence.js + spawns.js).
// Orden interno obligatorio: clase NPC (extends Character) -> presencia/idle -> spawns/collectibles.
// Depende de: character-base.js, bodyRig.js, meleeCombat.js, ai/*.js (SoftBrain).

// npc.js — class NPC extends Character.
// Depende de: character-base.js (+ npcPresence, melee).
  class NPC extends Character {
      constructor(scene, config, visualMesh) {
          // Merge specific NPC config with base config if needed
          const npcConfig = {
              ...PLAYER_CONFIG,
              speed: 5.0, // Increased from 1.5
              acceleration: 15.0, // Increased from 8.0
              detectionRange: 10, // Increased detection range
              attackRange: 3,
              attackDamage: 8,
              gravity: PLAYER_CONFIG.gravity,
              ...config
          };
          super(scene, npcConfig); // Call Character constructor

          // AI-specific properties
          this.target = null; // Usually the player
          this.path = [];
          this.state = 'idle'; // e.g., 'idle', 'wandering', 'chasing', 'attacking'
          this.detectionRange = npcConfig.detectionRange || 15;
          this.attackRange = npcConfig.attackRange || 3;
          this.attackCooldown = 0;
          this.attackDamage = npcConfig.attackDamage || 10;
          this.wanderTimer = 0;
          this.wanderTarget = null;
          this.idleTimer = 0;
          this.brain = null;      // retired NN handle (SoftBrain only)
          this.brainOut = null;   // [turn,drive,bob] mirrored from SoftBrain.steer
          this.brainTimer = 0;
          this.baseHunt = null;   // SoftBrain tickBaseHunt → workbench / enemy anchor
          this.homePos = null;

          this.lastKnownPlayerPos = null;
          this._lastKnownT = 0;
          this.lostPlayerTimer = 0;
          // Senses v1: vision cone+LOS, hearing radius+noise (defaults)
          this.visionRange = npcConfig.visionRange != null ? npcConfig.visionRange : (this.detectionRange || 18);
          this.hearingRange = npcConfig.hearingRange != null ? npcConfig.hearingRange : 14;
          this.visionFov = npcConfig.visionFov != null ? npcConfig.visionFov : (70 * Math.PI / 180);
          this.lastKnownTtl = npcConfig.lastKnownTtl != null ? npcConfig.lastKnownTtl : 5;
          // Keep detectionRange aligned with vision for legacy checks
          if (npcConfig.visionRange != null) this.detectionRange = this.visionRange;
          this.fleeHealthThreshold = 0.25;
          this.energy = 100;
          this.maxEnergy = 100;
          this.energyRegenRate = 5;
          this.attackMode = 'melee';
          this.attackCooldownBase = 1.5;
          // Fists AI (Combat Lab): chance to raise guard instead of striking
          this.guardChance = 0;
          this.guardDuration = 0.65;
          this.rangedRange = 15;
          this.rangedDamage = 6;
          this.healthRegenRate = 6;       // HP/sec while fleeing to safety
          this.healthRegenIdleRate = 1.5; // HP/sec when out of combat a while
          this.lastDamageTs = 0;
          this.isHostile = true;
          // Capa 0/2: faction + strategy (pack|lone). Player has no friendly band.
          this.faction = npcConfig.faction || null;
          this.factionStrategy = npcConfig.factionStrategy || null;
          this.servoTimer = 2.5 + Math.random() * 5;

          // Visual representation (can be passed in or created).
          // Playground/spawns often pass a custom robotGroup — that skipped createVisual() and
          // never mounted bodyRig. Always attach bodyRig when available; hide legacy mesh.
          this.mesh = visualMesh || this.createVisual();
          this.mesh.userData.parentCharacter = this; // Link mesh back to character
          this.container.add(this.mesh); // Add visual mesh to the container
          collidableObjects.push(this.mesh); // Visual root is the single hit/collision proxy

          // Need health on the mesh for bullet hits? Or hit the character collider?
          // Let's put health reference on the mesh userData for bullets to find easily
          this.mesh.health = this.health;
          this.mesh.userData.health = this.health;

          if (typeof createBody === 'function' && !this.body) {
              this.attachBodyRig();
          }
          if (this.body && this.mesh) {
              // Hide legacy robot/capsule drawing but KEEP hit meshes raycastable
              // (Three Raycaster skips object.visible === false).
              function makeInvisibleHit(o) {
                  if (!o || !o.isMesh) return;
                  o.visible = true;
                  if (o.material) {
                      o.material = o.material.clone();
                      o.material.transparent = true;
                      o.material.opacity = 0;
                      o.material.depthWrite = false;
                      if ('colorWrite' in o.material) o.material.colorWrite = false;
                  }
              }
              const namedHit = this.mesh.getObjectByName && this.mesh.getObjectByName('NPC_Body');
              if (namedHit) {
                  this.mesh.traverse(function (o) {
                      if (o.isSprite) o.visible = false;
                      else if (o.isMesh && o !== namedHit) o.visible = false;
                  });
                  makeInvisibleHit(namedHit);
              } else if (this.mesh.isMesh) {
                  makeInvisibleHit(this.mesh);
              } else {
                  this.mesh.traverse(function (o) {
                      if (o.isSprite) o.visible = false;
                      else if (o.isMesh) makeInvisibleHit(o);
                  });
              }
          }

          // Health bar
          const hbGeo = new THREE.PlaneGeometry(1.2, 0.08);
          // clone: update muta color por HP
          const hbMat = basicMaterialFromToken('ok-green', { opacity: 0.9, transparent: true }).clone();
          this.healthBar = new THREE.Mesh(hbGeo, hbMat);
          this.healthBar.position.set(0, this.height + 0.4, 0);
          this.healthBar.visible = false;
          this.container.add(this.healthBar);
          this.healthBarRangeSq = 18 * 18;
          this._hbTarget = new THREE.Vector3();
          this.eyeGlow = null; // legacy robot eye sprite removed (boss may reintroduce later)
      }

      /** Mount shared box-doll under container. Safe to call once from constructor / createVisual. */
      attachBodyRig(bodyTypeId, palette) {
          if (this.body || typeof createBody !== 'function') return this.body;
          const cfg = this.config || {};
          const types = (typeof BODY_DEF !== 'undefined' && BODY_DEF.bodyTypes)
              ? Object.keys(BODY_DEF.bodyTypes) : ['normie'];
          let id = bodyTypeId || cfg.bodyTypeId;
          let pal = palette || cfg.palette;
          let bias = cfg.presenceBias;
          let social = cfg.socialBias;
          let sitB = cfg.sitBias;
          let curios = cfg.curiosityBias;
          // Prefer flavor table when spawn did not pass explicit type
          if (!id && typeof pickNpcFlavor === 'function') {
              try {
                  const fl = pickNpcFlavor(cfg.flavorId || null);
                  if (fl) {
                      id = fl.bodyTypeId;
                      pal = pal || fl.palette;
                      if (bias == null) bias = fl.presenceBias;
                      if (social == null) social = fl.socialBias;
                      if (sitB == null) sitB = fl.sitBias;
                      if (curios == null) curios = fl.curiosityBias;
                      this.flavorId = fl.id;
                  }
              } catch (e) {}
          }
          if (!id) id = types[Math.floor(Math.random() * types.length)] || 'normie';
          const shirts = [0xa53a3a, 0x3f9a4a, 0xd6b73a, 0x3a5a8a, 0x8a3a8a];
          if (bias != null) this.presenceBias = bias;
          if (social != null) this.socialBias = social;
          if (sitB != null) this.sitBias = sitB;
          if (curios != null) this.curiosityBias = curios;
          this.body = createBody({
              mode: 'npc',
              bodyTypeId: id,
              palette: pal || { shirt: shirts[Math.floor(Math.random() * shirts.length)] },
              showGunStub: false,
              mountOnCharacter: true
          });
          const feetY = (typeof BODY_MOUNT !== 'undefined' && BODY_MOUNT.feetYFromHalfHeight)
              ? BODY_MOUNT.feetYFromHalfHeight(this.halfHeight)
              : -this.halfHeight;
          this.body.root.position.y = feetY;
          this.container.add(this.body.root);
          try {
              if (typeof bindBodyJuice === 'function') bindBodyJuice(this, { asPlayer: false });
          } catch (e) {}
          return this.body;
      }

      createVisual() {
          // Hit proxy capsule (bullets / isEnemy). Visible only as fallback when bodyRig is missing.
          const geo = new THREE.CapsuleGeometry(this.radius, this.height - 2 * this.radius, 8, 16);
          const useBody = typeof createBody === 'function';
          // Oleada 5: hit proxy fallback → accent-red
          const mat = materialCloneFromToken('accent-red', { roughness: 0.6, metalness: 0 });
          mat.transparent = useBody;
          mat.opacity = useBody ? 0 : 1;
          mat.depthWrite = !useBody;
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = !useBody;
          mesh.receiveShadow = !useBody;
          mesh.position.y = this.radius; // Align bottom with container base
          mesh.name = useBody ? 'NPC_HitProxy' : 'NPC_Visual';
          // Keep proxy raycastable but not drawn when bodyRig is active.
          mesh.visible = true;
          if (useBody) mesh.material.colorWrite = false;

          // Body mount happens in constructor via attachBodyRig() so custom visualMesh paths also get it.
          return mesh;
      }
      // Override Character update
      update(delta, collidables, player) { // Player is needed for targeting
          // Update AI state and determine movement intention
          this.updateAI(delta, player, collidables);

          // Call Character's update method to handle physics and movement based on the `this.input` values set by `updateAI`.
          super.update(delta, collidables);

          // Belt: tentacles never leave the arena square (wall cull bugs / south gap).
          // Civilians get the same hard belt so SoftBrain wander can't walk them off the map.
          try {
              const needsArenaBelt = (this.factionAnchorId != null) || this.civilian === true || this.isHostile === false;
              if (needsArenaBelt && typeof hiveArenaHalf === 'function') {
                  const h = hiveArenaHalf();
                  const p = this.container.position;
                  let clamped = false;
                  if (p.x > h) { p.x = h; clamped = true; }
                  else if (p.x < -h) { p.x = -h; clamped = true; }
                  if (p.z > h) { p.z = h; clamped = true; }
                  else if (p.z < -h) { p.z = -h; clamped = true; }
                  if (clamped) {
                      this.velocity.x = 0;
                      this.velocity.z = 0;
                      this.input.forward = 0;
                      this.input.backward = 0;
                      this.input.left = 0;
                      this.input.right = 0;
                      // Soft leash home if they kissed the wall
                      try {
                          if (this.factionAnchorId != null &&
                              typeof hiveForceReturnHomeLeash === 'function' &&
                              typeof hiveIsLeashHome === 'function' &&
                              !hiveIsLeashHome(this) &&
                              typeof hiveIsHuntOrder === 'function' &&
                              !hiveIsHuntOrder(this.order)) {
                              hiveForceReturnHomeLeash(this);
                          }
                      } catch (eL) {}
                      // SoftBrain home: face home after kissing the arena rim
                      try {
                          const home = this._home || this._plazaHome;
                          if (home && (this.civilian || this.isHostile === false || this.factionAnchorId != null)) {
                              const hx = home.x;
                              const hz = home.z;
                              this.container.rotation.y = Math.atan2(hx - p.x, hz - p.z);
                          }
                      } catch (eCivBelt) {}
                  }
              }
          } catch (eClamp) {}

          if (this._lastPosition && !this._lastPosition.equals(this.container.position)) {
            updateSpatialPartition();
          }
          this._lastPosition.copy(this.container.position);

          this.updateBodyRig(delta, { hasGun: false, fp: false });

          // Mirror health changes (if bullets hit mesh directly)
           // This is a bit fragile, better to have bullets damage the Character directly
           if (this.mesh.userData.health !== this.health) {
               this.health = this.mesh.userData.health;
               // Check if died
               if (this.health <= 0) {
                   this.die();
               }
           }

           // Update health bar
           if (this.healthBar && camera) {
               const inBarRange = player && player.container
                   ? this.container.position.distanceToSquared(player.container.position) <= this.healthBarRangeSq
                   : false;
               this.healthBar.visible = inBarRange && this.health > 0;
               if (inBarRange) {
                   this.healthBar.lookAt(camera.getWorldPosition(this._hbTarget));
                   const hpRatio = Math.max(0, Math.min(1, this.health / this.maxHealth));
                   this.healthBar.scale.x = hpRatio;
                   if (hpRatio > 0.6) this.healthBar.material.color.set(0x00ff00);
                   else if (hpRatio > 0.3) this.healthBar.material.color.set(0xffaa00);
                   else this.healthBar.material.color.set(0xff0000);
               }
           }
           // Update attack cooldown
          if (this.attackCooldown > 0) {
              this.attackCooldown -= delta;
          }
          if (this.energy < this.maxEnergy) {
              this.energy += this.energyRegenRate * delta;
              if (this.energy > this.maxEnergy) this.energy = this.maxEnergy;
          }
          // Health regen: fast while fleeing, slow when out of combat for a while
          if (this.health > 0 && this.health < this.maxHealth) {
              const sinceDamage = (performance.now() - (this.lastDamageTs || 0)) / 1000;
              if (sinceDamage > 4) {
                  const rate = this.state === 'fleeing' ? this.healthRegenRate : this.healthRegenIdleRate;
                  this.health = Math.min(this.maxHealth, this.health + rate * delta);
                  this.mesh.userData.health = this.health;
              }
          }

          // Servo mecánico ocasional, espacializado
          if (this.health > 0 && this.container && !(typeof creatorMode !== 'undefined' && creatorMode)) {
              this.servoTimer = (this.servoTimer || 0) - delta;
              if (this.servoTimer <= 0) {
                  const moving = Math.abs(this.velocity.x) + Math.abs(this.velocity.z) > 1.2;
                  const alert = this.state === 'chasing' || this.state === 'attacking' || this.state === 'fleeing' || this.state === 'searching';
                  this.servoTimer = (moving ? 3.2 : 5.5) + Math.random() * 4;
                  if (typeof playSoundAt === 'function') {
                      try {
                          playSoundAt('robot_servo', this.container.position, {
                              gain: alert ? 0.6 : 0.4,
                              maxDist: 24,
                              alert: alert
                          });
                      } catch (e) {}
                  }
              }
          }

          /*
          if (!this._debugTimer) this._debugTimer = 0;
          this._debugTimer += delta;
          if (this._debugTimer > 1) {
            this._debugTimer = 0;
            console.log(`NPC State: ${this.state}, Pos: ${this.container.position.toArray().map(n => n.toFixed(2))}, Forward: ${this.input.forward}, OnGround: ${this.isOnGround}`);
          }
          */

      }

      updateAI(delta, player, collidables) {
          
          const intendedMove = this._intendedMove.set(0, 0, 0);

          if (this.input.forward) {
              const angle = this.container.rotation.y;
              intendedMove.x = Math.sin(angle) * this.config.speed;
              intendedMove.z = Math.cos(angle) * this.config.speed;
          }


          // Reset input each frame
          this.input = { forward: 0, backward: 0, left: 0, right: 0 };

          if (this.state === 'dead' || this._deadCounted) return;
          if (!player || this.health <= 0) {
              return;
          }
          // Melee stagger: hold still briefly (feel), keep facing threat
          if (this._staggerT > 0) {
              this._staggerT -= delta;
              this.input = this.input || { forward: 0, backward: 0, left: 0, right: 0 };
              this.input.forward = 0;
              this.input.backward = 0;
              this.input.left = 0;
              this.input.right = 0;
              try {
                  const face = (this.target && this.target.container)
                      ? this.target.container.position
                      : (player && player.container ? player.container.position : null);
                  if (face) this.turnTowards(face, delta, 2.5);
              } catch (e) {}
              return;
          }
          if (typeof creatorMode !== 'undefined' && creatorMode) {
              this.state = 'idle';
              this.target = null;
              return;
          }
          if (this.isOnGround) {
              // Apply stronger downward force to maintain ground contact
              this.velocity.y = Math.max(this.velocity.y, -0.1);
          }

          // Tentaculos de casa: controlador directo de la colmena (sin
          // SoftBrain). Una sola autoridad por tick; civiles siguen SoftBrain.
          try {
              if (this.factionAnchorId != null && typeof hiveDirectStep === 'function') {
                  if (hiveDirectStep(this, delta, { player: player, collidables: collidables })) return;
              }
          } catch (eDirect) {}

          // SoftBrain: profile dispatch → fallback (engine/ai/runtime.js)
          try {
              if (typeof FPSAI !== 'undefined' && FPSAI.runtime && typeof FPSAI.runtime.stepNpcAI === 'function') {
                  FPSAI.runtime.stepNpcAI(this, delta, { player: player, collidables: collidables });
                  return;
              }
          } catch (eProfileAi) {}
      }

      turnTowards(point, delta, rate) {
          if (!point) return;
          const dir = new THREE.Vector3().subVectors(point, this.container.position);
          dir.y = 0;
          if (dir.lengthSq() < 0.0001) return;
          const targetY = Math.atan2(dir.x, dir.z);
          let diff = ((targetY - this.container.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
          const step = Math.max(0.2, rate || 3) * delta;
          this.container.rotation.y += THREE.MathUtils.clamp(diff, -step, step);
      }

      moveTo(targetPosition, opts) {
           if (!targetPosition) return;
           const tx = targetPosition.x;
           const tz = targetPosition.z;
           if (tx == null || tz == null || !isFinite(tx) || !isFinite(tz)) return;
           // Directo (aproximacion final a un nodo): snap-yaw sin steering.
           // El steering desviaria alrededor del propio nodo objetivo.
           if (opts && opts.direct) {
               const ddx = tx - this.container.position.x;
               const ddz = tz - this.container.position.z;
               if (ddx * ddx + ddz * ddz > 1e-6) {
                   this.container.rotation.y = Math.atan2(ddx, ddz);
               }
               this.input.forward = -1;
               return;
           }

           const p = this.container.position;
           const dx = tx - p.x;
           const dz = tz - p.z;
           const distT = Math.hypot(dx, dz);
           if (distT < 1e-6) { this.input.forward = 0; return; }
           const desiredYaw = Math.atan2(dx, dz);
           const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();

           // Decision de steering cada ~150ms (stagger por eid): sondear el
           // paso libre. El snap-yaw viejo anulaba toda evasion y clavaba al
           // NPC contra paredes/nodos en loop.
           if (!this._steerUntil || nowMs >= this._steerUntil) {
               this._steerUntil = nowMs + 150 + (((this.eid || 0) % 5) * 12);
               // Waypoint de desvio: si el segmento al destino cruza un AABB
               // grande (casa), rutear por su esquina mas cercana al camino.
               try {
                   var wp = this._steerWaypoint;
                   if (wp) {
                       var dWp = Math.hypot(wp.x - p.x, wp.z - p.z);
                       var dFor = Math.hypot(wp.forX - tx, wp.forZ - tz);
                       if (dWp < 1.3 || dFor > 4) { this._steerWaypoint = null; wp = null; }
                   }
                   if (!wp && distT > 3) {
                       var det = this._computeDetourWaypoint(tx, tz,
                            // Default intrínseco del NPC (2027-01-01): el desvío
                            // por waypoint solo se activa cerca del obstáculo
                            // (≤4.5m a su caja inflada); lejos se avanza directo.
                            // Un caller puede override con opts.detourRange.
                            (opts && opts.detourRange != null) ? opts.detourRange : 4.5);
                       if (det) {
                           this._steerWaypoint = { x: det.x, z: det.z, forX: tx, forZ: tz, box: det.box };
                           wp = this._steerWaypoint;
                       }
                   }
                   if (wp) {
                       var wdx = wp.x - p.x, wdz = wp.z - p.z;
                       var wDist = Math.hypot(wdx, wdz) || 1;
                       this._steerYaw = this._steerYawFor(Math.atan2(wdx, wdz), wdx / wDist, wdz / wDist);
                   } else {
                       this._steerYaw = this._steerYawFor(desiredYaw, dx / distT, dz / distT);
                   }
               } catch (eWp) {
                   this._steerYaw = this._steerYawFor(desiredYaw, dx / distT, dz / distT);
               }
               // Watchdog anti-atasco: si quiere ir lejos y no avanzo, desvio.
               if (!this._steerSample) {
                   this._steerSample = { x: p.x, z: p.z, t: nowMs };
               } else if (nowMs - this._steerSample.t >= 1100) {
                   var moved = Math.hypot(p.x - this._steerSample.x, p.z - this._steerSample.z);
                   if (moved < 0.18 && distT > 2.2) {
                       this._detourUntil = nowMs + 1100;
                       if (this._steerWaypoint) {
                           this._steerAvoidBox = this._steerWaypoint.box;
                           this._steerAvoidUntil = nowMs + 6000;
                           this._steerWaypoint = null;
                       }
                       // Alternar solo cada tanto: flip-flop por stall oscila en la esquina.
                       if (!this._detourFlipAt || nowMs - this._detourFlipAt > 6000) {
                           this._detourSide = (this._detourSide || 1) * -1;
                           this._detourFlipAt = nowMs;
                       }
                       this._steerYaw = this._steerYawFor(desiredYaw, dx / distT, dz / distT);
                   }
                   this._steerSample = { x: p.x, z: p.z, t: nowMs };
               }
           }
           let goalYaw = (this._steerYaw != null) ? this._steerYaw : desiredYaw;
           if (this._detourUntil && nowMs < this._detourUntil) {
               goalYaw = desiredYaw + (this._detourSide || 1) * 1.05;
           }
           let diff = goalYaw - this.container.rotation.y;
           while (diff > Math.PI) diff -= Math.PI * 2;
           while (diff < -Math.PI) diff += Math.PI * 2;
           // Giro escalado por tiempo (como turnTowards): antes paso fijo
           // 0.16rad/llamada ≈ snap a 60fps sin importar el framerate.
           const moveDt = (opts && typeof opts.dt === 'number' && opts.dt > 0) ? Math.min(opts.dt, 0.05) : 1 / 60;
           const step = 3.2 * moveDt;
           this.container.rotation.y += Math.max(-step, Math.min(step, diff));
           this.input.forward = -1;
      }

      // Yaw con paso libre: directo si el paso esta libre; si no, el lado
      // (+-0.85 rad) cuya sonda de 1.25m no toque ningun AABB inflado.
      _steerYawFor(desiredYaw, dirX, dirZ) {
           const list = (typeof collidableObjects !== 'undefined' && collidableObjects) ? collidableObjects : null;
           if (!list || !list.length) return desiredYaw;
           const px = this.container.position.x;
           const pz = this.container.position.z;
           const self = this;
           function blockedAt(qx, qz) {
               for (let i = 0; i < list.length; i++) {
                   const obj = list[i];
                   if (!obj || !obj.visible || obj === self.mesh || obj === self.collider) continue;
                   if (obj.isBullet) continue;
                   const ud = obj.userData;
                   if (ud && (ud.noCollide || ud.parentCharacter)) continue;
                   if (obj.position) {
                       const odx = obj.position.x - qx, odz = obj.position.z - qz;
                       const statik = !!(obj.isStatic || (ud && ud.worldBoundingBox));
                       if (!statik && (odx * odx + odz * odz) > 16) continue;
                   }
                   let box = null;
                   try { box = self.getObjectBoundingBox(obj); } catch (e) {}
                   if (!box) continue;
                   // Cajas-piso fuera de la sonda: su XZ contiene siempre el
                   // punto sondeado (suelo de 184m) y forzaban yaw lateral
                   // permanente. Top bajo los pies (+tolerancia de escalón)
                   // no es obstáculo de paso.
                   const feetY = self.container.position.y - (self.halfHeight || 0.9);
                   if (box.max.y <= feetY + 0.36) continue;
                   if (qx > box.min.x - 0.35 && qx < box.max.x + 0.35 &&
                       qz > box.min.z - 0.35 && qz < box.max.z + 0.35) return true;
               }
               return false;
           }
           if (!blockedAt(px + dirX * 1.25, pz + dirZ * 1.25)) return desiredYaw;
           const sides = [0.85, -0.85];
           for (let s = 0; s < sides.length; s++) {
               const yaw = desiredYaw + sides[s] * (this._detourSide || 1);
               const sx = Math.sin(yaw), sz = Math.cos(yaw);
               if (!blockedAt(px + sx * 1.25, pz + sz * 1.25)) return yaw;
           }
           return desiredYaw + 0.85 * (this._detourSide || 1);
      }

      // Esquina de desvio mas barata si el segmento NPC->destino cruza un
      // AABB inflado. Devuelve {x,z,box} o null. Ignora cajas que contienen
      // al destino (p.ej. el propio nodo en aproximacion final).
      _computeDetourWaypoint(tx, tz, maxBoxDist) {
           const list = (typeof collidableObjects !== 'undefined' && collidableObjects) ? collidableObjects : null;
           if (!list || !list.length) return null;
           const px = this.container.position.x;
           const pz = this.container.position.z;
           const pad = 0.8;
           const minX = Math.min(px, tx) - 1.5, maxX = Math.max(px, tx) + 1.5;
           const minZ = Math.min(pz, tz) - 1.5, maxZ = Math.max(pz, tz) + 1.5;
           const self = this;
           function segHitsBox(b) {
               const loX = b.min.x - pad, hiX = b.max.x + pad;
               const loZ = b.min.z - pad, hiZ = b.max.z + pad;
               if (tx >= loX && tx <= hiX && tz >= loZ && tz <= hiZ) return false;
               let tmin = 0, tmax = 1;
               const dxs = tx - px, dzs = tz - pz;
               const axes = [
                   { o: px, d: dxs, lo: loX, hi: hiX },
                   { o: pz, d: dzs, lo: loZ, hi: hiZ }
               ];
               for (let i = 0; i < axes.length; i++) {
                   const ax = axes[i];
                   if (Math.abs(ax.d) < 1e-9) {
                       if (ax.o < ax.lo || ax.o > ax.hi) return false;
                   } else {
                       let t1 = (ax.lo - ax.o) / ax.d;
                       let t2 = (ax.hi - ax.o) / ax.d;
                       if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
                       if (t1 > tmin) tmin = t1;
                       if (t2 < tmax) tmax = t2;
                       if (tmin > tmax) return false;
                   }
               }
               return true;
           }
           let best = null;
           let bestCost = Infinity;
           for (let i = 0; i < list.length; i++) {
               const obj = list[i];
               if (!obj || !obj.visible || obj === self.mesh || obj === self.collider) continue;
               if (obj.isBullet) continue;
               const ud = obj.userData;
               if (ud && (ud.noCollide || ud.parentCharacter)) continue;
               if (this._steerAvoidBox === obj && this._steerAvoidUntil &&
                   performance.now() < this._steerAvoidUntil) continue;
               let box = null;
               try { box = self.getObjectBoundingBox(obj); } catch (e) {}
               if (!box || !box.min || !box.max) continue;
               if (box.max.x < minX || box.min.x > maxX || box.max.z < minZ || box.min.z > maxZ) continue;
               // Si el NPC ya esta dentro de la caja inflada, rutear alrededor
               // de ella lo orbita para siempre: el steering local sale solo.
               if (px > box.min.x - pad && px < box.max.x + pad &&
                   pz > box.min.z - pad && pz < box.max.z + pad) continue;
               if (!segHitsBox(box)) continue;
                // Gate de proximidad del propio moveTo (default 4.5m, override
                // por opts.detourRange): sin esto el desvío se activaba a
                // cualquier distancia (corrección omnisciente).
                if (maxBoxDist != null) {
                    const loX2 = box.min.x - pad, hiX2 = box.max.x + pad;
                    const loZ2 = box.min.z - pad, hiZ2 = box.max.z + pad;
                    const ddx = Math.max(loX2 - px, 0, px - hiX2);
                    const ddz = Math.max(loZ2 - pz, 0, pz - hiZ2);
                    if (Math.hypot(ddx, ddz) > maxBoxDist) continue;
                }
               const corners = [
                   { x: box.min.x - pad, z: box.min.z - pad },
                   { x: box.max.x + pad, z: box.min.z - pad },
                   { x: box.min.x - pad, z: box.max.z + pad },
                   { x: box.max.x + pad, z: box.max.z + pad }
               ];
               for (let c = 0; c < corners.length; c++) {
                   const cn = corners[c];
                   const cost = Math.hypot(cn.x - px, cn.z - pz) * 2 + Math.hypot(cn.x - tx, cn.z - tz);
                   if (cost < bestCost) { bestCost = cost; best = { x: cn.x, z: cn.z, box: obj }; }
               }
           }
           return best;
      }

      faceTarget(targetPosition, dt) {
          if (!targetPosition) return;
          const direction = new THREE.Vector3().subVectors(targetPosition, this.container.position);
          direction.y = 0;
          if (direction.lengthSq() < 1e-8) return;
          const targetRotationY = Math.atan2(direction.x, direction.z);

          const currentRotationY = this.container.rotation.y;
          let deltaRotation = targetRotationY - currentRotationY;

          // Normalize angle difference to [-PI, PI]
          while (deltaRotation > Math.PI) deltaRotation -= Math.PI * 2;
          while (deltaRotation < -Math.PI) deltaRotation += Math.PI * 2;

          // Never call clock.getDelta() here — it steals the frame delta and can
          // return 0 (no turn) or a huge hitch (snap), leaving forward=-1 running wild.
          const stepDt = (typeof dt === 'number' && dt > 0) ? Math.min(dt, 0.05) : (1 / 60);
          const rotationSpeed = Math.PI * 1.5; // Radians per second
          this.container.rotation.y += THREE.MathUtils.clamp(
              deltaRotation, -rotationSpeed * stepDt, rotationSpeed * stepDt);
      }

      attack(target) {
          if (!target || !target.container) return;
          const distanceToTarget = this.container.position.distanceTo(target.container.position);
          // Fists layer: peak-resolved strike (same pipeline as player)
          if (typeof this.usesFistsCombat === 'function' && this.usesFistsCombat()) {
              const fs = (typeof this.getFistsStats === 'function') ? this.getFistsStats() : null;
              const strikeReach = (fs && fs.reach) || this.attackRange || 1.35;
              if (distanceToTarget <= strikeReach * 1.05) {
                  this.startStrike({
                      fists: true,
                      damage: this.attackDamage,
                      reach: strikeReach,
                      aimAt: target,
                      aimPos: target.container ? target.container.position : null
                  });
              }
              return;
          }
          if (this.attackMode === 'melee' && distanceToTarget <= this.attackRange * 1.1) {
              // PR5b: host NPC melee vs remote player proxy → hurt event
              if (target.isRemoteProxy && target.remoteUid) {
                  try {
                      if (typeof onlineHostDamagePlayer === 'function') {
                          onlineHostDamagePlayer(target.remoteUid, this.attackDamage || 8, 'npc:' + (this.eid || 'x'));
                      }
                  } catch (e) {}
                  return;
              }
              if (target instanceof Player) {
                  if (typeof target.takeDamage === 'function') {
                      target.takeDamage(this.attackDamage, {
                          heavy: this.attackDamage >= 12,
                          from: this.container ? this.container.position : null
                      });
                  } else {
                      target.health -= this.attackDamage;
                      if (target.health < 0) target.health = 0;
                      const heavyHit = this.attackDamage >= 12 ||
                          (target.maxHealth > 0 && target.health <= target.maxHealth * 0.35);
                      target.applyDamageEffect({ heavy: heavyHit });
                      target.updateStatsHUD();
                      if (target.health <= 0) showGameOver();
                  }
              } else if (target && target !== this && target.health != null && target.health > 0) {
                  // NPC↔NPC melee (lab dry-mag / non-fists fallback)
                  const dmg = this.attackDamage || 8;
                  if (typeof target.takeDamage === 'function') {
                      target.takeDamage(dmg, {
                          heavy: dmg >= 12,
                          from: this.container ? this.container.position : null,
                          fromNpc: this
                      });
                  } else {
                      target.health = Math.max(0, target.health - dmg);
                      try {
                          if (typeof target.applyDamageEffect === 'function') {
                              target.applyDamageEffect({ heavy: dmg >= 12 });
                          }
                      } catch (eNpcHit) {}
                  }
              }
          } else if (this.canRanged !== false && this.attackMode === 'ranged' &&
                     this.rangedRange > 0 && distanceToTarget <= this.rangedRange) {
              this.shootAt(target);
          }
      }

      shootAt(target) {
          try {
              // Combat Lab Armas (y cualquier NPC con magazine numérico): 1 cargador, sin refill.
              if (typeof this.magazine === 'number') {
                  if (this.magazine <= 0) {
                      this.attackMode = 'melee';
                      if (this.labWeapons) {
                          this.canRanged = false;
                          try {
                              if (typeof FPSAI !== 'undefined' && FPSAI.actions && FPSAI.actions.npc &&
                                  typeof FPSAI.actions.npc.promoteLabDryToFists === 'function') {
                                  FPSAI.actions.npc.promoteLabDryToFists(this);
                              } else if (!this.fistsCombat && typeof enableFistsCombat === 'function') {
                                  enableFistsCombat(this, { meleeOnly: true, guardChance: 0.28 });
                              } else {
                                  this.fistsCombat = true;
                              }
                          } catch (eDry) { this.fistsCombat = true; }
                      }
                      return false;
                  }
              }
              const muzzlePos = this.container.position.clone();
              muzzlePos.y += this.height * 0.4;
              const targetPos = target.container.position.clone();
              targetPos.y += (target.height || 1.7) * 0.3;
              const dir = new THREE.Vector3().subVectors(targetPos, muzzlePos).normalize();
              // Slight inaccuracy so the player can dodge at range
              dir.x += (Math.random() - 0.5) * 0.06;
              dir.y += (Math.random() - 0.5) * 0.03;
              dir.z += (Math.random() - 0.5) * 0.06;
              dir.normalize();
              muzzlePos.add(dir.clone().multiplyScalar(0.6)); // start clear of own body
              const bullet = new Bullet(muzzlePos, dir);
              bullet.owner = 'enemy';
              bullet.shooter = this;
              bullet.damage = this.rangedDamage || 6;
              bullet.structureDamage = Math.max(25, (this.rangedDamage || 6) * 4);
              bullet.velocity.multiplyScalar(0.75);
              bullet.lifetime = Math.min(bullet.lifetime, 3);
              bullet.mesh.material.color.setHex(0xff3333);
              bullet.mesh.material.emissive.setHex(0xff0000);
              if (typeof this.magazine === 'number' && this.magazine > 0) {
                  this.magazine -= 1;
                  if (this.magazine <= 0) {
                      this.attackMode = 'melee';
                      if (this.labWeapons) this.canRanged = false;
                  }
              }
              try { playSoundAt('enemy_shot', muzzlePos, { gain: 0.9, maxDist: 55 }); } catch (e) {}
              try { this.emitNoise(0.7); } catch (e) {}
              return true;
          } catch (e) { console.error('NPC shoot failed:', e); return false; }
      }

      selectFocus(player) {
          // H-auth: tentacles in calm only track living threats (brain owns civil jobs)
          const hiveTentacle = (typeof npcIsHiveTentacle === 'function')
              ? npcIsHiveTentacle(this)
              : (this.factionAnchorId != null);
          const hiveInCombat = this.state === 'chasing' || this.state === 'attacking' ||
              this.state === 'fleeing' || this.state === 'searching' ||
              (this.order && this.order.type === 'hunt');

          // Prioridad: base detectada mientras vagaba (NO for calm tentacles)
          if (this.baseHunt && !(hiveTentacle && !hiveInCombat)) {
              if (this.baseHunt.hp <= 0 || this.baseHunt.alive === false) {
                  this.baseHunt = null;
              } else {
                  let huntIsAnchor = false;
                  try {
                      huntIsAnchor = (typeof factionAnchors !== 'undefined' && factionAnchors &&
                          factionAnchors.indexOf(this.baseHunt) >= 0);
                  } catch (e) {}
                  // Superficie, no centro (igual que la rama de estructura):
                  // el centro queda tras el collider y el NPC empujaría la
                  // pared sin entrar nunca en rango de golpeo.
                  var huntPos = this.baseHunt.pos;
                  if (huntIsAnchor) {
                      try {
                          const hc = this.baseHunt.collideMesh || this.baseHunt.mesh;
                          const hb = hc ? this.getObjectBoundingBox(hc) : null;
                          if (hb && !hb.isEmpty()) {
                              huntPos = new THREE.Vector3(
                                  Math.max(hb.min.x, Math.min(hb.max.x, this.container.position.x)),
                                  this.baseHunt.pos.y || 0,
                                  Math.max(hb.min.z, Math.min(hb.max.z, this.container.position.z)));
                          }
                      } catch (eSurfH) {}
                  }
                  return {
                      kind: huntIsAnchor ? 'anchor' : 'base',
                      ref: this.baseHunt,
                      pos: huntPos,
                      target: {
                          container: { position: huntPos },
                          height: 1.4,
                          collider: this.baseHunt.mesh,
                          mesh: this.baseHunt.mesh
                      }
                  };
              }
          }
          // Persigue al jugador (u otro remoto en host coop), pero si una estructura está mucho más cerca, va por ella
          let focusPlayer = player;
          let toPlayer = player && player.container
              ? this.container.position.distanceTo(player.container.position)
              : Infinity;
          // T3: allied factions do not treat player as a combat focus
          try {
              if (typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(this)) {
                  toPlayer = Infinity;
                  focusPlayer = null;
              }
          } catch (e) {}
          try {
              if (typeof onlineCombatSync === 'function' && onlineCombatSync() &&
                  typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                  typeof remotes !== 'undefined' && remotes) {
                  for (const uid in remotes) {
                      const r = remotes[uid];
                      if (!r || r.mesh == null) continue;
                      const d = Math.hypot(
                          r.tx - this.container.position.x,
                          r.tz - this.container.position.z
                      );
                      if (d < toPlayer) {
                          toPlayer = d;
                          focusPlayer = {
                              isRemoteProxy: true,
                              remoteUid: uid,
                              container: { position: new THREE.Vector3(r.tx, r.ty || 0, r.tz) },
                              height: 1.7,
                              mesh: r.mesh,
                              collider: r.mesh
                          };
                      }
                  }
              }
          } catch (e) {}
          // Structures: workbench / enemy anchor — skipped for calm hive tentacles (H-auth)
          if (!(hiveTentacle && !hiveInCombat)) {
              let best = null, bestD = Infinity, bestKind = 'base';
              try {
                  for (const wb of workbenches) {
                      if (!wb || wb.hp <= 0) continue;
                      const d = this.container.position.distanceTo(wb.pos);
                      if (d < bestD) { bestD = d; best = wb; bestKind = 'base'; }
                  }
              } catch (e) {}
              try {
                  if (typeof factionAnchors !== 'undefined' && factionAnchors) {
                      for (let ai = 0; ai < factionAnchors.length; ai++) {
                          const anc = factionAnchors[ai];
                          if (!anc || !anc.alive || !(anc.hp > 0) || !anc.pos) continue;
                          if (this.faction && anc.faction === this.faction) continue;
                          const d = this.container.position.distanceTo(anc.pos);
                          if (d < bestD) { bestD = d; best = anc; bestKind = 'anchor'; }
                      }
                  }
              } catch (e) {}
              if (best && (bestD < toPlayer - 4 || bestD < toPlayer * 0.7) && bestD < this.detectionRange * 1.5) {
                  // Casa defendida: mientras haya luchadores vivos de su facción
                  // en su frente (≤8m), la casa NO es foco — primero los
                  // defensores. Sin defensores, foco a la casa PERO remapeado
                  // a superficie (el centro es inalcanzable tras el collider:
                  // el NPC empujaba la pared sin entrar en rango de golpe).
                  var _anchorDefended = false;
                  var _surfPos = best.pos;
                  if (bestKind === 'anchor') {
                      try {
                          if (typeof npcs !== 'undefined' && npcs) {
                              for (let di = 0; di < npcs.length; di++) {
                                  const dn = npcs[di];
                                  if (!dn || dn === this || dn.health <= 0 || dn.state === 'dead' || !dn.container) continue;
                                  if (best.faction && dn.faction !== best.faction) continue;
                                  if (Math.hypot(dn.container.position.x - best.pos.x, dn.container.position.z - best.pos.z) <= 8) { _anchorDefended = true; break; }
                              }
                          }
                      } catch (eDef) {}
                      if (!_anchorDefended) {
                          try {
                              const colMesh = best.collideMesh || best.mesh;
                              let bx = colMesh ? this.getObjectBoundingBox(colMesh) : null;
                              if (bx && !bx.isEmpty()) {
                                  const cx = Math.max(bx.min.x, Math.min(bx.max.x, this.container.position.x));
                                  const cz = Math.max(bx.min.z, Math.min(bx.max.z, this.container.position.z));
                                  _surfPos = new THREE.Vector3(cx, best.pos.y || 0, cz);
                              }
                          } catch (eSurf) {}
                      }
                  }
                  if (!_anchorDefended) {
                      return {
                          kind: bestKind,
                          ref: best,
                          pos: _surfPos,
                          target: {
                              container: { position: _surfPos },
                              height: 1.4,
                              collider: best.mesh,
                              mesh: best.mesh
                          }
                      };
                  }
                  // Defendida: cae al foco de luchador de abajo.
              }
          }

          // Factions / lab: sticky last attacker briefly, else nearest fightable NPC
          if (typeof this.allowsNpcFights === 'function' && this.allowsNpcFights()) {
              const canFight = (typeof canNpcFightNpc === 'function')
                  ? canNpcFightNpc
                  : function (a, b) {
                      if (!a || !b || a === b) return false;
                      if (a.faction && b.faction) return a.faction !== b.faction;
                      return true;
                  };
              try {
                  if (this._lastAttacker && this._lastAttacker.health > 0 &&
                      this._lastAttacker.state !== 'dead' && this._lastAttacker.container &&
                      performance.now() < (this._lastAttackerUntil || 0) &&
                      canFight(this, this._lastAttacker)) {
                      const dAtt = this.container.position.distanceTo(this._lastAttacker.container.position);
                      if (dAtt < this.detectionRange) {
                          return {
                              kind: 'npc',
                              ref: this._lastAttacker,
                              pos: this._lastAttacker.container.position.clone(),
                              target: this._lastAttacker
                          };
                      }
                  }
              } catch (e) {}
              // Pack focus-fire: prefer the same fightable target a nearby ally is on
              if (this.factionStrategy === 'pack') {
                  try {
                      const ally = (typeof findNearestFactionAlly === 'function')
                          ? findNearestFactionAlly(this, 16) : null;
                      const shared = ally && ally.target ? ally.target : null;
                      if (shared && shared !== this && shared.health > 0 && shared.state !== 'dead' &&
                          shared.container && canFight(this, shared)) {
                          const dShare = this.container.position.distanceTo(shared.container.position);
                          if (dShare < this.detectionRange && dShare <= toPlayer) {
                              return {
                                  kind: 'npc',
                                  ref: shared,
                                  pos: shared.container.position.clone(),
                                  target: shared
                              };
                          }
                      }
                  } catch (e) {}
              }
              let bestNpc = null;
              let bestNpcD = Infinity;
              try {
                  if (typeof npcs !== 'undefined' && npcs) {
                      for (let i = 0; i < npcs.length; i++) {
                          const n = npcs[i];
                          if (!n || n === this || n.health <= 0 || n.state === 'dead') continue;
                          if (!n.container) continue;
                          if (!canFight(this, n)) continue;
                          const d = this.container.position.distanceTo(n.container.position);
                          if (d < bestNpcD && d < this.detectionRange) {
                              bestNpcD = d;
                              bestNpc = n;
                          }
                      }
                  }
              } catch (e) {}
              if (bestNpc && bestNpcD <= toPlayer) {
                  return {
                      kind: 'npc',
                      ref: bestNpc,
                      pos: bestNpc.container.position.clone(),
                      target: bestNpc
                  };
              }
          }

          if (!focusPlayer || !focusPlayer.container) {
              // Allied / no player threat — soft focus so FSM stays calm
              return {
                  kind: 'none',
                  ref: null,
                  pos: this.container.position.clone(),
                  target: null
              };
          }
          const pos = focusPlayer.container.position;
          return { kind: 'player', ref: focusPlayer, pos: pos, target: focusPlayer };
      }
      attackFocus(focus) {
          if (focus.kind === 'base') {
              const wb = focus.ref;
              if (!wb || wb.hp <= 0) return;
              if (this.attackMode === 'melee') {
                  damageWorkbench(wb, Math.max(20, (this.attackDamage || 8) * 3));
              } else {
                  this.shootAt(focus.target);
              }
          } else if (focus.kind === 'anchor') {
              const anc = focus.ref;
              if (!anc || !anc.alive || !(anc.hp > 0)) return;
              if (this.attackMode === 'melee') {
                  if (typeof damageFactionAnchor === 'function') {
                      damageFactionAnchor(anc, Math.max(20, (this.attackDamage || 8) * 3), { fromNpc: this });
                  }
                  try { playSound('hit'); } catch (e) {}
              } else {
                  this.shootAt(focus.target);
              }
          } else {
              this.attack(focus.ref);
          }
      }
      // Bloque construido justo delante, a la altura del cuerpo. Sirve para
      // atacarlo en lugar de quedar empujando el muro.
      findBlockingBlock(reach) {
          if (typeof placedBlocks === 'undefined' || !placedBlocks.length) {
              this._cachedBlockingBlock = null;
              return null;
          }
          // Shared 400ms throttle + cache — FSM chase and tryBreakBlockAhead both used to ray every frame
          const now = (typeof performance !== 'undefined') ? performance.now() : 0;
          if (now && this._nextBreakScan && now < this._nextBreakScan) {
              return this._cachedBlockingBlock || null;
          }
          if (now) this._nextBreakScan = now + 400;

          // Body / chase forward = local +Z (see getForwardDir / BODY_MOUNT)
          if (!this._blockFwd) this._blockFwd = new THREE.Vector3();
          if (!this._blockOrigin) this._blockOrigin = new THREE.Vector3();
          if (!this._blockRay) this._blockRay = new THREE.Raycaster();
          const fwd = this.getForwardDir(this._blockFwd);
          const maxReach = reach || (this.attackRange || 2.5) + 1.1;
          const feetY = this.container.position.y - this.halfHeight;
          const heights = [0.45, 1.15, 1.85];
          let found = null;
          for (let i = 0; i < heights.length; i++) {
              const origin = this._blockOrigin.copy(this.container.position);
              origin.y = feetY + heights[i];
              this._blockRay.set(origin, fwd);
              this._blockRay.near = 0;
              this._blockRay.far = maxReach;
              let hits = [];
              try { hits = this._blockRay.intersectObjects(placedBlocks, false); } catch (e) {
                  this._cachedBlockingBlock = null;
                  return null;
              }
              if (hits.length) {
                  const block = hits[0].object;
                  if (block && placedBlocks.includes(block)) {
                      found = block;
                      break;
                  }
              }
          }
          this._cachedBlockingBlock = found;
          return found;
      }
      // If a wall the player built blocks the path, tear it down instead of getting stuck
      tryBreakBlockAhead() {
          if (this.attackCooldown > 0) return false;
          if (typeof placedBlocks === 'undefined' || !placedBlocks || !placedBlocks.length) return false;
          const block = this.findBlockingBlock(); // throttled+cached inside
          if (!block) return false;
          this.attackPlacedBlock(block);
          this.attackCooldown = this.attackCooldownBase;
          return true;
      }
      attackPlacedBlock(block) {
          if (!block || !block.userData) return;
          if (block.userData.baseMap &&
              !(typeof fpsIsToolsAdmin === 'function' && fpsIsToolsAdmin())) return;
          const info = BLOCK_MATERIALS[block.userData.type] || { health: 3 };
          if (typeof block.userData.health !== 'number') block.userData.health = block.userData.maxHealth || info.health;
          if (typeof block.userData.maxHealth !== 'number') block.userData.maxHealth = info.health;
          block.userData.health -= Math.max(3, this.attackDamage || 8);
          try { updateBlockAppearance(block); } catch (e) {}
          try { playSound('hit'); } catch (e) {}
          if (block.userData.health <= 0) {
              try { destroyBlock(block); } catch (e) {}
          }
      }
      /** Ray vs AABB (slab). Used for fat resource-node LOS blockers. */
      _rayHitsAabb(origin, dir, maxDist, min, max) {
          let tmin = 0;
          let tmax = maxDist;
          const axes = ['x', 'y', 'z'];
          for (let i = 0; i < 3; i++) {
              const a = axes[i];
              const d = dir[a];
              const o = origin[a];
              const inv = (Math.abs(d) < 1e-8) ? 1e8 : (1 / d);
              let t1 = (min[a] - o) * inv;
              let t2 = (max[a] - o) * inv;
              if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
              tmin = Math.max(tmin, t1);
              tmax = Math.min(tmax, t2);
              if (tmax < tmin) return false;
          }
          return tmax >= 0 && tmin <= maxDist;
      }

      /**
       * Fat LOS vs resource nodes (trees/rocks). Mesh alone is too skinny for
       * "crouch behind node = hidden". Expand XZ ~0.65 m, keep solid height.
       */
      _losBlockedByResourceNodes(origin, targetPos) {
          if (typeof resourceNodes === 'undefined' || !resourceNodes || !resourceNodes.length) return false;
          const dir = this._losDir.subVectors(targetPos, origin);
          const distance = dir.length();
          if (distance < 0.25) return false;
          dir.multiplyScalar(1 / distance);
          const expand = 0.65;
          const min = this._losExpandMin;
          const max = this._losExpandMax;
          for (let i = 0; i < resourceNodes.length; i++) {
              const node = resourceNodes[i];
              if (!node || node.isHarvested || node.visible === false) continue;
              let box = null;
              try {
                  if (node.userData && node.userData.worldBoundingBox) {
                      box = node.userData.worldBoundingBox;
                  }
              } catch (e) {}
              if (!box || !box.min) {
                  try {
                      node.updateMatrixWorld(true);
                      box = this._tempBox.setFromObject(node, true);
                      // Cap height for fat LOS without mutating cached worldBoundingBox
                      min.x = box.min.x - expand;
                      min.y = box.min.y;
                      min.z = box.min.z - expand;
                      max.x = box.max.x + expand;
                      max.y = Math.max(Math.min(box.max.y, box.min.y + 2.0), box.min.y + 1.85);
                      max.z = box.max.z + expand;
                  } catch (e2) { continue; }
              } else {
                  min.x = box.min.x - expand;
                  min.y = box.min.y;
                  min.z = box.min.z - expand;
                  max.x = box.max.x + expand;
                  max.y = Math.max(box.max.y, box.min.y + 1.85);
                  max.z = box.max.z + expand;
              }
              // Don't count as block if both eyes are inside the fat volume (standing in the tree)
              const oInside = origin.x >= min.x && origin.x <= max.x && origin.y >= min.y && origin.y <= max.y && origin.z >= min.z && origin.z <= max.z;
              const tInside = targetPos.x >= min.x && targetPos.x <= max.x && targetPos.y >= min.y && targetPos.y <= max.y && targetPos.z >= min.z && targetPos.z <= max.z;
              if (oInside || tInside) continue;
              if (this._rayHitsAabb(origin, dir, distance, min, max)) return true;
          }
          return false;
      }

      hasLineOfSight(target, collidables) {
           if (!target || !target.container) return false;
           const origin = this._losOrigin.copy(this.container.position);
           origin.y += this.height * 0.4; // Check from eye level
           const targetPos = this._losTarget.copy(target.container.position);
           // Crouch lowers target.height → lower eye point (harder to see over cover)
           targetPos.y += (target.height || 1.7) * 0.4;

           // Resource nodes: fat blocker so crouch-behind-tree works in Solo
           try {
               if (this._losBlockedByResourceNodes(origin, targetPos)) return false;
           } catch (e) {}

           // _losDir may have been used by resource-node check — recompute
           const direction = this._losDir.subVectors(targetPos, origin);
           const distance = direction.length();
           if (distance < 0.05) return true;
           direction.multiplyScalar(1 / distance);

           const raycaster = this._losRay;
           raycaster.set(origin, direction);
           raycaster.near = 0.1;
           raycaster.far = distance;

           // Reuse obstacle buffer — no .filter / spread alloc per call
           const obstacles = this._losObstacles;
           obstacles.length = 0;
           const list = collidables || [];
           for (let oi = 0; oi < list.length; oi++) {
               const obj = list[oi];
               if (!obj || !obj.visible) continue;
               if (obj === this.collider || obj === target.collider) continue;
               if (obj === this.mesh || obj === target.mesh) continue;
               if (obj === this.colliderBoxHelper || obj === target.colliderBoxHelper) continue;
               if (obj.isBullet || obj.isCollectible) continue;
               obstacles.push(obj);
           }
           if (typeof placedBlocks !== 'undefined' && placedBlocks) {
               for (let bi = 0; bi < placedBlocks.length; bi++) {
                   if (placedBlocks[bi]) obstacles.push(placedBlocks[bi]);
               }
           }

           const hits = raycaster.intersectObjects(obstacles, true);

           if (hits.length > 0) {
               const firstHit = hits[0];
               if (firstHit.object === target.collider || firstHit.object === target.mesh || firstHit.object.parent === target.mesh) {
                  return true;
               }
               return false;
           }

           return true;
      }

      /**
       * Senses v1: is world position inside forward vision cone (half-angle visionFov).
       */
      inVisionCone(worldPos) {
          if (!worldPos || !this.container) return false;
          const ox = this.container.position.x;
          const oz = this.container.position.z;
          const dx = worldPos.x - ox;
          const dz = worldPos.z - oz;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.08) return true;
          const ang = Math.atan2(dx, dz);
          let d = ang - this.container.rotation.y;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const fov = this.visionFov != null ? this.visionFov : (70 * Math.PI / 180);
          return Math.abs(d) <= fov;
      }

      /**
       * Activity noise level 0..1 (not Web Audio — same triggers as SFX).
       * Taxonomy: gunshot/pulse = 1, sprint = 1, walk ≈ 0.55, crouch-walk = 0 (near-contact separate).
       */
      getTargetNoiseLevel(target) {
          if (!target) return 0;
          if ((target._noiseT || 0) > 0) return 1;
          if (target.crouched) return 0; // crouch still / crouch-walk: only ≤1.2 m near-contact
          if (target.isSprinting) return 1;
          let moving = false;
          let speedH = 0;
          try {
              if (typeof target.getBodyFlags === 'function') {
                  const f = target.getBodyFlags();
                  moving = !!f.moving;
                  speedH = f.speedH || 0;
              }
          } catch (e) {}
          if (moving || speedH > 0.55) return 0.55; // walk: shorter hear range than sprint
          return 0;
      }

      /** @deprecated prefer getTargetNoiseLevel; kept for call sites that want a bool. */
      isTargetNoisy(target) {
          return this.getTargetNoiseLevel(target) > 0;
      }

      /**
       * Senses v1 snapshot for mini-IA.
       * Vision: range + cone + LOS. Hearing: range + noisy activity.
       * Updates lastKnownPlayerPos when seen/heard.
       * @returns {{ seen, heard, aware, dist, inCone, hasLos, lastKnown, lastKnownT }}
       */
      senseThreat(player, collidables, dt) {
          const out = {
              seen: false,
              heard: false,
              aware: false,
              dist: 999,
              inCone: false,
              hasLos: false,
              lastKnown: this.lastKnownPlayerPos,
              lastKnownT: this._lastKnownT || 0
          };
          // Freeze TTL while actively searching toward lastKnown
          if (dt > 0 && this.state !== 'searching') {
              this._lastKnownT = Math.max(0, (this._lastKnownT || 0) - dt);
              if (this._lastKnownT <= 0) this.lastKnownPlayerPos = null;
          }
          if (!player || !player.container) {
              out.lastKnown = this.lastKnownPlayerPos;
              out.lastKnownT = this._lastKnownT || 0;
              return out;
          }
          const dist = this.container.position.distanceTo(player.container.position);
          out.dist = dist;
          const vRange = this.visionRange != null ? this.visionRange : (this.detectionRange || 18);
          const hRange = this.hearingRange != null ? this.hearingRange : 14;

          out.inCone = this.inVisionCone(player.container.position);
          out.hasLos = false;
          // Gate + throttle LOS rays: was every frame × every NPC × full collidable list (post-T5 melt).
          // Cheap dist/cone first; cache result ~8–10 Hz staggered by eid.
          if (dist <= vRange && out.inCone) {
              const now = (typeof performance !== 'undefined') ? performance.now() : 0;
              const due = !now || !this._nextLosCheck || now >= this._nextLosCheck;
              if (due) {
                  const stagger = ((this.eid || 0) % 7) * 14;
                  this._nextLosCheck = now ? (now + 100 + stagger) : 0;
                  try {
                      this._cachedLos = !!this.hasLineOfSight(player, collidables || []);
                  } catch (e) {
                      this._cachedLos = false;
                  }
              }
              out.hasLos = !!this._cachedLos;
          } else {
              this._cachedLos = false;
          }

          out.seen = dist <= vRange && out.inCone && out.hasLos;

          const noiseLv = (typeof this.getTargetNoiseLevel === 'function')
              ? this.getTargetNoiseLevel(player)
              : (this.isTargetNoisy(player) ? 1 : 0);
          out.noiseLevel = noiseLv;
          if (noiseLv > 0 && dist <= hRange * noiseLv) {
              out.heard = true;
          } else if (player.crouched && dist <= 1.2) {
              // Near-contact only. Old 0.35*hearingRange (~5 m) felt like radar from behind.
              out.heard = true;
          }

          out.aware = out.seen || out.heard;
          if (out.aware) {
              try {
                  this.lastKnownPlayerPos = player.container.position.clone();
              } catch (e) {
                  this.lastKnownPlayerPos = player.container.position;
              }
              this._lastKnownT = this.lastKnownTtl != null ? this.lastKnownTtl : 5;
          }
          out.lastKnown = this.lastKnownPlayerPos;
          out.lastKnownT = this._lastKnownT || 0;
          this._sense = out;
          return out;
      }

      // Enemigos también consumen pickups automáticos: comida los cura, toxina los daña
      handleCollectible(collectible) {
          if (!collectible || collectible.userData.collected) return;
          collectible.userData.collected = true;
          try { this.scene.remove(collectible); } catch (e) {}
          const ci = collidableObjects.indexOf(collectible);
          if (ci > -1) collidableObjects.splice(ci, 1);
          if (collectible.type === 'food') {
              this.health = Math.min(this.maxHealth || 100, this.health + (collectible.userData.healAmount || 20));
              try {
                  if (typeof playVfxPickupSoft === 'function') playVfxPickupSoft(collectible.position);
                  else createHarvestEffect(collectible.position);
              } catch (e) {}
          } else if (collectible.type === 'toxin') {
              try {
                  if (typeof playVfxPickupSoft === 'function') playVfxPickupSoft(collectible.position);
                  else createHarvestEffect(collectible.position);
              } catch (e) {}
              try { this.takeDamage(collectible.userData.damageAmount || 30); } catch (e) {}
          }
      }

      /**
       * @param {number} amount
       * @param {object} [opts] { zone, hitY, from, fromNpc, heavy, backstab }
       */
      takeDamage(amount, opts) {
          if (this.state === 'dead' || this._deadCounted) return;
          opts = opts || {};
          let dmg = amount;
          let zone = opts.zone || null;
          if (!zone && opts.hitY != null && typeof classifyHitOnCharacter === 'function') {
              zone = classifyHitOnCharacter(this, opts.hitY);
          }
          if (zone && typeof hitZoneMultiplier === 'function' && opts.scaleByZone !== false && opts.preScaled !== true) {
              dmg = Math.max(1, Math.round(amount * hitZoneMultiplier(zone)));
          }
          // Stealth backstab ×3: not visually seen and attacker outside vision cone.
          // Hearing from the same gunshot must not cancel first-shot stealth (alert runs at emitNoise).
          let backstab = false;
          if (opts.backstab !== false) {
              try {
                  const seen = !!(this._sense && this._sense.seen);
                  let inCone = false;
                  if (opts.from && typeof this.inVisionCone === 'function') {
                      inCone = !!this.inVisionCone(opts.from);
                  } else if (this._sense) {
                      inCone = !!this._sense.inCone;
                  }
                  if (!seen && !inCone) {
                      dmg = Math.max(1, Math.round(dmg * 3));
                      backstab = true;
                      if (opts.heavy == null) opts.heavy = true;
                  }
              } catch (e) {}
          }
          // Guard / block (future shield): low chip; NO stagger / knockback / flinch
          let blocked = false;
          if (this.isGuarding && opts.ignoreGuard !== true) {
              const fs = (typeof this.getFistsStats === 'function') ? this.getFistsStats() : null;
              let mult = (fs && fs.guardDamageMult != null) ? fs.guardDamageMult : 0.18;
              if (fs && (this.stamina || 0) < (fs.guardTiredBelow != null ? fs.guardTiredBelow : 15)) {
                  mult = fs.guardTiredMult != null ? fs.guardTiredMult : 0.45;
              }
              dmg = Math.max(1, Math.round(dmg * mult));
              blocked = true;
              try {
                  if (typeof this.spendFistsStamina === 'function') {
                      this.spendFistsStamina(fs && fs.blockHitCost != null ? fs.blockHitCost : 4);
                  }
              } catch (e) {}
              try {
                  if (this.body && typeof this.body.emit === 'function') this.body.emit('blocked', zone);
              } catch (e) {}
              try {
                  if (typeof noteCombatLabBlock === 'function') noteCombatLabBlock('npc');
              } catch (e) {}
          }
          this.health -= dmg;
          if (this.health < 0) this.health = 0;
          this.lastDamageTs = performance.now();
          this.lastHitZone = zone || this.lastHitZone || null;
          if (this.mesh) this.mesh.userData.health = this.health;

          // Si le pegan, deja de obsesionarse con la base y enfrenta la amenaza
          this.baseHunt = null;

          const isTentacleHit = (typeof npcIsHiveTentacle === 'function')
              ? npcIsHiveTentacle(this)
              : (this.factionAnchorId != null);

          // Sticky retaliation (~1.6s) then nearest-threat resumes in selectFocus
          if (opts.fromNpc && opts.fromNpc !== this && opts.fromNpc.health > 0) {
              this.isHostile = true;
              this.target = opts.fromNpc;
              this._lastAttacker = opts.fromNpc;
              this._lastAttackerUntil = performance.now() + 1600;
              if (isTentacleHit) {
                  try {
                      if (typeof brainNotify === 'function') {
                          const p = opts.fromNpc.container
                              ? opts.fromNpc.container.position
                              : null;
                          brainNotify({
                              type: 'enemySeen',
                              anchorId: this.factionAnchorId,
                              faction: this.faction,
                              npc: this,
                              pos: p,
                              targetRef: opts.fromNpc,
                              engage: true,
                              force: true
                          });
                      }
                  } catch (e) {}
              } else if (this.state === 'idle' || this.state === 'wandering' || this.state === 'fleeing' || this.state === 'searching') {
                  this.state = 'chasing';
              }
          } else if (isTentacleHit) {
              this.isHostile = true;
              try {
                  if (typeof brainNotify === 'function') {
                      brainNotify({
                          type: 'enemySeen',
                          anchorId: this.factionAnchorId,
                          faction: this.faction,
                          npc: this,
                          pos: (player && player.container) ? player.container.position : null,
                          targetRef: player || null,
                          engage: true,
                          force: true
                      });
                  }
              } catch (e) {}
          } else if (this.state === 'idle' || this.state === 'wandering' || this.state === 'searching') {
              this.isHostile = true;
              this.state = 'chasing';
              this.target = player;
          }

          const from = opts.from || ((typeof player !== 'undefined' && player && player.container)
              ? player.container.position : null);

          if (blocked) {
              // Held guard: absorb — stay planted, keep guarding pose
              try { playSound('hit'); } catch (e) {}
          } else {
              try { playSound('hit'); } catch (e) {}
              try { this.applyDamageEffect(); } catch (e) {}

              const heavy = opts.heavy != null
                  ? !!opts.heavy
                  : (dmg >= 25 || zone === 'head' || this.health <= this.maxHealth * 0.35);
              try { this.playBodyHit(from, heavy); } catch (e) {}
              try {
                  if (this.body && typeof this.body.emit === 'function' && zone) {
                      this.body.emit('hit', zone);
                  }
              } catch (e) {}

              // Soft stagger: brief AI lock + attackCooldown bump
              try {
                  let st = (opts.stagger != null) ? opts.stagger : (heavy ? 0.28 : 0.12);
                  if (st > 0 && this.health > 0) {
                      this._staggerT = Math.max(this._staggerT || 0, st);
                      this.attackCooldown = Math.max(this.attackCooldown || 0, st * 0.85);
                      this.input = this.input || { forward: 0, backward: 0, left: 0, right: 0 };
                      this.input.forward = 0;
                      this.input.backward = 0;
                      this.input.left = 0;
                      this.input.right = 0;
                      this.velocity.x *= 0.35;
                      this.velocity.z *= 0.35;
                  }
              } catch (e) {}

              // Soft knockback away from attacker
              try {
                  if (from && this.health > 0) {
                      const away = new THREE.Vector3().subVectors(this.container.position, from);
                      away.y = 0;
                      if (away.lengthSq() > 1e-4) {
                          const knock = heavy ? 4.5 : 2.8;
                          const headBoost = zone === 'head' ? 1.15 : 1;
                          away.normalize().multiplyScalar(knock * headBoost);
                          this.velocity.x += away.x;
                          this.velocity.z += away.z;
                          if (heavy) this.velocity.y = Math.max(this.velocity.y, zone === 'head' ? 2.2 : 1.6);
                      }
                  }
              } catch (e) {}
          }
          
          if (this.health <= 0) {
              this.die();
          }
      }

      /**
       * Cheap prop avoidance (no Three.js raycasts).
       * Probe nearby cached AABBs ahead; yaw away + soft lateral push when blocked.
       * Old path: 3× recursive intersectObjects over ALL collidables — froze with many NPCs.
       */
      smartAvoidance(collidables, player) {
          if (!collidables || !collidables.length) return;
          // Throttle: every other frame per NPC (stagger by eid hash)
          this._avoidTick = (this._avoidTick || 0) + 1;
          if ((this._avoidTick & 1) === 1) return;

          if (!this._avoidFwd) {
              this._avoidFwd = new THREE.Vector3();
              this._avoidProbe = new THREE.Vector3();
          }
          const fwd = this.getForwardDir(this._avoidFwd);
          const px = this.container.position.x;
          const py = this.container.position.y;
          const pz = this.container.position.z;
          const probeDist = 1.35;
          const nearR2 = 2.6 * 2.6;
          let blocked = false;
          let sideAccum = 0;
          let hits = 0;

          const n = collidables.length;
          // Cap work per call — props far away ignored via distance
          const maxCheck = Math.min(n, 48);
          const start = (this._avoidCursor || 0) % Math.max(1, n);
          this._avoidCursor = start + maxCheck;

          for (let k = 0; k < maxCheck; k++) {
              const obj = collidables[(start + k) % n];
              if (!obj || !obj.visible || obj === this.mesh || obj === this.collider) continue;
              if (obj.isBullet || (obj.userData && obj.userData.noCollide)) continue;
              // Skip other characters — resolveCollisions already separates them
              if (obj.userData && obj.userData.parentCharacter) continue;

              let ox = obj.position ? obj.position.x : null;
              let oz = obj.position ? obj.position.z : null;
              if (ox == null) continue;
              const dx = ox - px;
              const dz = oz - pz;
              if (dx * dx + dz * dz > nearR2) continue;

              const box = this.getObjectBoundingBox(obj);
              if (!box) continue;

              // Center of obstacle relative to NPC
              const bx = (box.min.x + box.max.x) * 0.5 - px;
              const bz = (box.min.z + box.max.z) * 0.5 - pz;
              const ahead = bx * fwd.x + bz * fwd.z;
              if (ahead < 0.15 || ahead > probeDist + 0.8) continue;

              // Inflated XZ footprint vs probe point ahead
              this._avoidProbe.set(px + fwd.x * probeDist, py, pz + fwd.z * probeDist);
              const pad = 0.35;
              if (this._avoidProbe.x < box.min.x - pad || this._avoidProbe.x > box.max.x + pad) continue;
              if (this._avoidProbe.z < box.min.z - pad || this._avoidProbe.z > box.max.z + pad) continue;

              blocked = true;
              hits++;
              // 2D cross: which side is the obstacle
              const cross = fwd.x * bz - fwd.z * bx;
              sideAccum += cross > 0 ? 1 : -1;
          }

          if (!blocked) return;

          // Steer away from obstacle cluster
          let turn = 0.09;
          if (sideAccum > 0) this.container.rotation.y += turn;
          else if (sideAccum < 0) this.container.rotation.y -= turn;
          else this.container.rotation.y += (Math.random() < 0.5 ? turn : -turn);

          // Soft lateral push so chase doesn't pin into totem forever
          const push = 0.04 * Math.min(3, hits);
          const side = sideAccum >= 0 ? 1 : -1;
          this.container.position.x += -fwd.z * push * side;
          this.container.position.z += fwd.x * push * side;
      }

      die() {
          if (this._deadCounted) return;
          this._deadCounted = true;
          // Mark dead BEFORE hydra count so combatLabCountAlive never overcounts
          this.state = 'dead';
          this.health = 0;
          if (this.mesh) this.mesh.userData.health = 0;
          try { enemiesKilled++; } catch (e) {}
          if (this.tutorialCombat && typeof directorOnTutorialRobotKilled === 'function') {
              try { directorOnTutorialRobotKilled(); } catch (e) {}
          }
          try {
              if (typeof noteCombatLabKill === 'function') noteCombatLabKill();
          } catch (e) {}
          this.velocity.set(0, 0, 0);
          this.isOnGround = false; // allow death knockup ballistic
          try { detachNpcCarryVisual(this); } catch (eCarry) {}
          try { detachNpcWorkTool(this); } catch (eToolDie) {}
          this._carried = null;

          // Muerte aliada por rival: el cerebro de la faccion entra en guerra
          try {
              if (this.factionAnchorId != null && typeof brainNotify === 'function' &&
                  this._lastAttacker && this._lastAttacker.health > 0) {
                  brainNotify({
                      type: 'allyDeath',
                      anchorId: this.factionAnchorId,
                      faction: this.faction,
                      npc: this,
                      pos: this.container ? this.container.position : null,
                      targetRef: this._lastAttacker
                  });
              }
          } catch (eAlly) {}

          // Stop blocking movement / targeting immediately (corpse is visual-only)
          try {
              if (this.healthBar) this.healthBar.visible = false;
              unregisterNpcCollidables(this);
          } catch (e) {}

          // PR6: host spawns shared death loot (guests see via event loot).
          try {
              if (!this.isPuppet && typeof onlineHostDeathLoot === 'function') {
                  onlineHostDeathLoot(this);
              }
          } catch (e) {}

          // Solo/local: pistol-kit NPCs drop ammo pickable on death
          try {
              if (!this.isPuppet && (this.weaponKit === 'pistol' || this.holsters)) {
                  if (typeof createLevelItem === 'function' &&
                      typeof ITEM_DEFINITIONS !== 'undefined' &&
                      ITEM_DEFINITIONS.pistolAmmo) {
                      const p = this.container.position;
                      const ox = (Math.random() - 0.5) * 0.9;
                      const oz = (Math.random() - 0.5) * 0.9;
                      let y = 1.15;
                      try {
                          if (typeof groundTopY === 'function') y = groundTopY(p.x + ox, p.z + oz) + 0.35;
                      } catch (eY) {}
                      createLevelItem(ITEM_DEFINITIONS.pistolAmmo, p.x + ox, p.z + oz, y);
                  }
              }
          } catch (e) {}
          
          // Theatrical death: crumple → flat, then VFX, then remove (procedural ragdoll feel)
          try {
              if (this.body) {
                  try { if (typeof this.body.cancelEmote === 'function') this.body.cancelEmote(); } catch (e0) {}
                  try {
                      if (this.holsters && typeof this.body.setGun === 'function') {
                          // Snap holster visually; cancel mid-draw
                          if (typeof this.body.hideGunProp === 'function') { /* keep visible until remove */ }
                      }
                  } catch (e1) {}
                  if (typeof this.body.playDeath === 'function') this.body.playDeath();
                  else if (typeof this.body.setDown === 'function') this.body.setDown('dead');
              }
          } catch (e) {}
          try {
              const from = (typeof player !== 'undefined' && player && player.container)
                  ? player.container.position : null;
              if (from) {
                  const away = new THREE.Vector3().subVectors(this.container.position, from);
                  away.y = 0;
                  if (away.lengthSq() > 1e-4) {
                      away.normalize().multiplyScalar(3.6);
                      this.velocity.x = away.x;
                      this.velocity.z = away.z;
                      this.velocity.y = 2.8;
                  }
              }
          } catch (e) {}

          // Death thud at crumple start (spatial)
          try {
              if (typeof playSoundAt === 'function' && this.container) {
                  playSoundAt('body_fall', this.container.position, { gain: 0.95, maxDist: 50 });
              } else if (typeof playSound === 'function') {
                  playSound('body_fall', { gain: 0.9 });
              }
          } catch (e) {}
          try {
              if (typeof playSoundAt === 'function' && this.container) {
                  playSoundAt('robot_servo', this.container.position, { gain: 0.55, maxDist: 40 });
              }
          } catch (e) {}

          // VFX as body goes flat (~0.5s crumple in driver)
          setTimeout(() => {
              try {
                  if (!this.container || !this.container.parent) return;
                  // Second thud when hitting flat
                  try {
                      if (typeof playSoundAt === 'function') {
                          playSoundAt('body_fall', this.container.position, { gain: 0.55, maxDist: 45 });
                      }
                  } catch (e2) {}
                  if (this.mesh) this.createDeathEffect(this.mesh);
                  else if (this.container) this.createDeathEffect(this.container);
              } catch (e) {}
          }, 520);
          
          // Remove after flat pose reads
          setTimeout(() => {
              try {
                  if (this.body && typeof this.body.dispose === 'function') this.body.dispose();
              } catch (e) {}
              this.body = null;
              unregisterNpcCollidables(this);
              try {
                  if (this.collider) {
                      if (this.collider.parent) this.scene.remove(this.collider);
                      this.collider.traverse(function (o) {
                          if (!o.isMesh) return;
                          if (o.geometry) o.geometry.dispose();
                          if (o.material) o.material.dispose();
                      });
                  }
              } catch (e) {}
              // Mesh is parented to container; removing the container removes both.
              if (this.container && this.container.parent) this.scene.remove(this.container);
              
              const npcIndex = npcs.indexOf(this);
              if (npcIndex > -1) npcs.splice(npcIndex, 1);
          }, 1450);
      }

      createDeathEffect(enemy) {
          const deathPos = new THREE.Vector3();
          try { enemy.getWorldPosition(deathPos); } catch (e) {
              try { deathPos.copy(enemy.position); } catch (e2) {}
          }
          try { playSoundAt('flesh_hit', deathPos, { gain: 0.85, maxDist: 50 }); } catch (e) {}
          try { playSoundAt('explosion', deathPos, { gain: 0.4, maxDist: 55 }); } catch (e) {}
          try {
              if (typeof playVfxDeath === 'function') {
                  playVfxDeath(deathPos);
                  return;
              }
          } catch (e) {}
      }
  }

// ===== npcPresence (idle/emotes/gaze/workmime) =====
// js/npcPresence.js — NPC idle presence (emotes + gaze) + alert holster/draw + WorkMime.
// Idle life v2: no-repeat emotes, calm look-at, sit/stand polish, flavor social/sit bias.
// WorkMime: seek node → use → swing. En nodos reales cosecha de verdad
// (ver tryHarvestNodeForNpc) y carga un bulto hasta entregar en base.
// From sketch-player createNpcAI subset. Classic script.
// LOAD: after bodyRig.js + 04-character.js.
// Contract: Character owns locomotion/combat AI.
// weaponKit is faction-ready: 'unarmed' | 'pistol' (future dagger/rifle/…).

(function (global) {
  'use strict';

  var WAVE_DIST = 4;
  var TALK_DIST = 14;
  var LOOK_DIST = 12; // calm look-at / soft body face (no combat alert)
  var WAVE_CD = 10;
  // Legacy distance hysteresis (only if aware not provided). Prefer sense.aware.
  var ALERT_ON = 9;
  var ALERT_OFF = 11;
  // WorkMime (activity parity — visual only)
  var WORK_SEEK_DIST = 10;
  var WORK_REACH = 1.9;
  var WORK_CD_MIN = 14;
  var WORK_CD_MAX = 28;

  /**
   * Visual + presence + kit flavors (spawn).
   * socialBias: wave/talk/point/cheer weight. sitBias: sit likelihood + longer sits.
   * Capa 0 factions: shirt color is overridden by applyNpcFaction (red/blue/yellow).
   */
  var NPC_FLAVORS = [
    {
      id: 'normie',
      bodyTypeId: 'normie',
      palette: { shirt: 0xa53a3a },
      presenceBias: 1,
      socialBias: 1,
      sitBias: 1,
      curiosityBias: 1,
      weaponKit: 'pistol'
    },
    {
      id: 'tank',
      bodyTypeId: 'tank',
      palette: { shirt: 0x3f9a4a },
      presenceBias: 1.35,
      socialBias: 0.65,
      sitBias: 1.45,
      curiosityBias: 0.65,
      weaponKit: 'pistol'
    },
    {
      id: 'slim',
      bodyTypeId: 'slim',
      palette: { shirt: 0xd6b73a },
      presenceBias: 0.85,
      socialBias: 1.4,
      sitBias: 0.55,
      curiosityBias: 1.35,
      weaponKit: 'pistol'
    },
    {
      id: 'normie_blue',
      bodyTypeId: 'normie',
      palette: { shirt: 0x3a5a8a },
      presenceBias: 1,
      socialBias: 1.1,
      sitBias: 0.9,
      curiosityBias: 1.05,
      weaponKit: 'pistol'
    }
  ];

  /** Capa 0: three color bands. Player may belong to one (profile/join) and ally with others. */
  var NPC_FACTIONS = ['red', 'blue', 'yellow'];
  // Colores world desde COLOR bible (00-identity); fallbacks si falta el módulo.
  var FACTION_SHIRT = {
    red: identityColor('faction-red-world', 0xa53a3a),
    blue: identityColor('faction-blue-world', 0x3a5a8a),
    yellow: identityColor('faction-yellow-world', 0xd6b73a)
  };

  /**
   * Canonical product alignment → NPC/player band (red|blue|yellow).
   * Single source for spawn shirts, capital townies, and territory player faction.
   */
  var ALIGNMENT_TO_BAND = {
    peronia: 'red',
    red: 'red',
    chetoslovakia: 'blue',
    chetos: 'blue',
    blue: 'blue',
    franjadegrassa: 'yellow',
    franja: 'yellow',
    yellow: 'yellow'
  };

  /** @returns {string|null} red|blue|yellow or null if unknown (no random) */
  function normalizeFactionBand(preferId) {
    if (!preferId || typeof preferId !== 'string') return null;
    var mapped = ALIGNMENT_TO_BAND[preferId.trim().toLowerCase()];
    if (mapped) return mapped;
    if (NPC_FACTIONS.indexOf(preferId) >= 0) return preferId;
    return null;
  }

  function normalizeNpcFactionId(preferId) {
    return normalizeFactionBand(preferId);
  }

  function pickNpcFaction(preferId) {
    var mapped = normalizeFactionBand(preferId);
    if (mapped) return mapped;
    return NPC_FACTIONS[(Math.random() * NPC_FACTIONS.length) | 0];
  }

  /**
   * Tag faction + force readable shirt color. Safe before/after body mount.
   * @param {object} npc
   * @param {string} [factionId] red|blue|yellow or product key (peronia|…) — random if omitted/unknown
   */
  function applyNpcFaction(npc, factionId) {
    if (!npc) return npc;
    var id = pickNpcFaction(factionId || npc.faction);
    npc.faction = id;
    var shirt = FACTION_SHIRT[id];
    try {
      if (npc.config) {
        npc.config.palette = npc.config.palette || {};
        npc.config.palette.shirt = shirt;
      }
      if (npc.body && typeof npc.body.setShirtColor === 'function') {
        npc.body.setShirtColor(shirt);
      } else if (npc.body && npc.body.palette) {
        npc.body.palette.shirt = shirt;
      }
    } catch (e) {}
    try { applyNpcFactionStrategy(npc); } catch (e) {}
    return npc;
  }

  /** Same faction = allies. Missing faction = not a faction enemy (lab FFA / legacy). */
  function isFactionEnemy(a, b) {
    if (!a || !b) return false;
    var fa = a.faction;
    var fb = b.faction;
    if (!fa || !fb) return false;
    return fa !== fb;
  }

  /**
   * May NPC A fight NPC B?
   * - Faction enemies: yes (Solo + lab).
   * - Lab FFA: yes when neither has faction (legacy lab).
   * - Same faction / missing tags outside lab: no.
   */
  function canNpcFightNpc(a, b) {
    if (!a || !b || a === b) return false;
    if (b.health != null && b.health <= 0) return false;
    if (b.state === 'dead') return false;
    // Modo amistoso de la casa: sus tentaculos no buscan pelea entre NPCs.
    try {
      if (a.factionAnchorId != null && typeof getFactionBrain === 'function') {
        var brF = getFactionBrain(a.factionAnchorId);
        var nowF = (typeof hiveNowMs === 'function') ? hiveNowMs() : performance.now();
        if (brF && brF.memory && brF.memory.friendlyUntil && brF.memory.friendlyUntil > nowF) return false;
      }
    } catch (eFriendly) {}
    if (isFactionEnemy(a, b)) return true;
    try {
      if (typeof isCombatLabActive === 'function' && isCombatLabActive()) {
        if (!a.faction && !b.faction) return true;
      }
    } catch (e) {}
    return false;
  }

  /**
   * Capa 2 — faction mini-strategy (modulates personality, does not replace it).
   * Fixed per color so bands read in mesa: red/yellow pack, blue lone.
   */
  var FACTION_STRATEGY = {
    red: 'pack',
    blue: 'lone',
    yellow: 'pack'
  };

  function getFactionStrategy(factionId) {
    if (factionId && FACTION_STRATEGY[factionId]) return FACTION_STRATEGY[factionId];
    return 'lone';
  }

  function applyNpcFactionStrategy(npc, strategyId) {
    if (!npc) return npc;
    var s = strategyId || getFactionStrategy(npc.faction);
    if (s !== 'pack' && s !== 'lone') s = 'lone';
    npc.factionStrategy = s;
    return npc;
  }

  /** Nearest living same-faction ally within maxDist (default 14). */
  function findNearestFactionAlly(npc, maxDist) {
    if (!npc || !npc.faction || !npc.container) return null;
    if (typeof npcs === 'undefined' || !npcs) return null;
    var maxD = maxDist != null ? maxDist : 14;
    var best = null;
    var bestD = maxD;
    try {
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (!n || n === npc || n.health <= 0 || n.state === 'dead') continue;
        if (n.faction !== npc.faction || !n.container) continue;
        var d = npc.container.position.distanceTo(n.container.position);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
    } catch (e) {}
    return best;
  }

  /**
   * Pack chase aim: blend focus toward nearest ally so the band converges.
   * Bruiser clings less; coward clings more.
   */
  function getPackChaseAim(npc, focusPos) {
    if (!npc || !focusPos || npc.factionStrategy !== 'pack') return focusPos;
    var ally = findNearestFactionAlly(npc, 14);
    if (!ally || !ally.container) return focusPos;
    var dAlly = 0;
    try {
      dAlly = npc.container.position.distanceTo(ally.container.position);
    } catch (e) { return focusPos; }
    if (dAlly < 3.5 || dAlly > 15) return focusPos;
    var blend = Math.min(0.48, (dAlly - 3.5) / 12);
    if (npc.personality === 'bruiser') blend *= 0.65;
    else if (npc.personality === 'coward') blend *= 1.25;
    blend = Math.min(0.55, Math.max(0, blend));
    try {
      var out = focusPos.clone ? focusPos.clone() : new THREE.Vector3(focusPos.x, focusPos.y, focusPos.z);
      out.lerp(ally.container.position, blend);
      return out;
    } catch (e) {
      return focusPos;
    }
  }

  /**
   * Effective flee HP ratio. Pack + ally nearby → braver; alone coward / lone → a bit jumpy.
   */
  function getEffectiveFleeHealthThreshold(npc) {
    var t = (npc && npc.fleeHealthThreshold != null) ? npc.fleeHealthThreshold : 0.25;
    if (!npc) return t;
    if (npc.factionStrategy === 'pack') {
      var ally = findNearestFactionAlly(npc, 10);
      if (ally) {
        t *= 0.72;
        if (npc.personality === 'bruiser') t *= 0.85;
      } else if (npc.personality === 'coward') {
        t *= 1.15;
      }
    } else if (npc.factionStrategy === 'lone') {
      if (npc.personality === 'coward') t *= 1.08;
      if (npc.personality === 'bruiser') t *= 0.95;
    }
    return t;
  }

  /**
   * Capa 1 personalities — bias existing hooks only (flee / guard / dmg / sense range / loco).
   * bravucón = bruiser, cagón = coward, equilibrado = balanced.
   */
  var NPC_PERSONALITIES = {
    bruiser: {
      label: 'bravucón',
      fleeHealthThreshold: 0.12,
      guardChance: 0.15,
      guardDuration: 0.45,
      attackDamageMult: 1.2,
      rangedDamageMult: 1.1,
      senseRangeMult: 1.12,
      speedMult: 1.06,
      socialBiasMult: 0.75,
      sitBiasMult: 0.7,
      chaseSprintChance: 0.88,
      attackCooldownMult: 0.88
    },
    coward: {
      label: 'cagón',
      fleeHealthThreshold: 0.42,
      guardChance: 0.55,
      guardDuration: 0.85,
      attackDamageMult: 0.85,
      rangedDamageMult: 0.9,
      senseRangeMult: 0.92,
      speedMult: 1.04,
      socialBiasMult: 0.85,
      sitBiasMult: 1.35,
      chaseSprintChance: 0.42,
      attackCooldownMult: 1.12
    },
    balanced: {
      label: 'equilibrado',
      fleeHealthThreshold: 0.25,
      guardChance: 0.35,
      guardDuration: 0.65,
      attackDamageMult: 1,
      rangedDamageMult: 1,
      senseRangeMult: 1,
      speedMult: 1,
      socialBiasMult: 1,
      sitBiasMult: 1,
      chaseSprintChance: 0.72,
      attackCooldownMult: 1
    }
  };

  function pickNpcPersonality(preferId) {
    if (preferId && NPC_PERSONALITIES[preferId]) return preferId;
    var r = Math.random();
    if (r < 0.3) return 'bruiser';
    if (r < 0.55) return 'coward';
    return 'balanced';
  }

  /**
   * Apply personality biases. Safe to call after fists / lab policy.
   * Remembers base stats on first apply so re-apply does not stack.
   */
  function applyNpcPersonality(npc, personalityId) {
    if (!npc) return npc;
    var id = pickNpcPersonality(personalityId || npc.personality);
    var def = NPC_PERSONALITIES[id] || NPC_PERSONALITIES.balanced;
    npc.personality = id;
    if (!npc._persBase) {
      npc._persBase = {
        attackDamage: npc.attackDamage != null ? npc.attackDamage : 8,
        rangedDamage: npc.rangedDamage != null ? npc.rangedDamage : 6,
        detectionRange: npc.detectionRange != null ? npc.detectionRange : 18,
        visionRange: npc.visionRange != null ? npc.visionRange : 18,
        hearingRange: npc.hearingRange != null ? npc.hearingRange : 14,
        speed: (npc.config && npc.config.speed != null) ? npc.config.speed : 2.5,
        socialBias: npc.socialBias != null ? npc.socialBias : 1,
        sitBias: npc.sitBias != null ? npc.sitBias : 1,
        attackCooldownBase: npc.attackCooldownBase != null ? npc.attackCooldownBase : 1.5
      };
    }
    var b = npc._persBase;
    var sm = def.senseRangeMult != null ? def.senseRangeMult : 1;
    npc.fleeHealthThreshold = def.fleeHealthThreshold;
    npc.guardChance = def.guardChance;
    if (def.guardDuration != null) npc.guardDuration = def.guardDuration;
    npc.attackDamage = Math.max(1, Math.round(b.attackDamage * (def.attackDamageMult || 1)));
    npc.rangedDamage = Math.max(1, Math.round(b.rangedDamage * (def.rangedDamageMult || 1)));
    npc.detectionRange = b.detectionRange * sm;
    npc.visionRange = b.visionRange * sm;
    npc.hearingRange = b.hearingRange * sm;
    var spd = b.speed * (def.speedMult || 1);
    try {
      if (npc.config) npc.config.speed = spd;
      npc.speed = spd;
    } catch (e) {}
    npc.socialBias = b.socialBias * (def.socialBiasMult || 1);
    npc.sitBias = b.sitBias * (def.sitBiasMult || 1);
    npc.chaseSprintChance = def.chaseSprintChance != null ? def.chaseSprintChance : 0.72;
    npc.attackCooldownBase = b.attackCooldownBase * (def.attackCooldownMult || 1);
    return npc;
  }

  function angDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pickNpcFlavor(preferId) {
    if (preferId) {
      for (var i = 0; i < NPC_FLAVORS.length; i++) {
        if (NPC_FLAVORS[i].id === preferId || NPC_FLAVORS[i].bodyTypeId === preferId) {
          return NPC_FLAVORS[i];
        }
      }
    }
    return NPC_FLAVORS[Math.floor(Math.random() * NPC_FLAVORS.length)];
  }

  /**
   * Apply weapon kit. Safe to call after body is mounted.
   * @param {object} npc
   * @param {string} kit 'unarmed' | 'pistol'
   */
  function applyNpcWeaponKit(npc, kit) {
    if (!npc) return npc;
    kit = kit || 'unarmed';
    npc.weaponKit = kit;
    if (kit === 'pistol') {
      npc.holsters = true;
      if (npc.canRanged === false && !npc.labEnemy) {
        /* keep explicit canRanged=false (lab) */
      } else if (npc.labEnemy && !npc.labWeapons) {
        // Combat Lab fists round: keep sparring partners unarmed.
        npc.holsters = false;
        npc.weaponKit = 'unarmed';
        try {
          if (npc.body && typeof npc.body.hideGunProp === 'function') npc.body.hideGunProp();
        } catch (e) {}
        return npc;
      } else {
        // Includes labWeapons rounds: labEnemy may carry a finite mag.
        if (npc.canRanged == null || npc.labWeapons) npc.canRanged = true;
        if (!(npc.rangedRange > 0)) npc.rangedRange = 15;
        // Keep holsters=true so syncNpcGunAlert can draw/holster.
        // Lab Armas: spawn already drawn (everyone enters ready to shoot).
        if (npc.labWeapons) npc.holsters = true;
      }
      try {
        if (npc.body && typeof npc.body.ensureGunProp === 'function') {
          npc.body.ensureGunProp(!!npc.labWeapons); // lab Armas: drawn; else hip
        }
      } catch (e) {}
    } else {
      // unarmed / future melee kits without sidearm
      npc.holsters = false;
      npc.weaponKit = kit === 'unarmed' ? 'unarmed' : kit;
      if (kit === 'unarmed') {
        npc.canRanged = false;
        npc.rangedRange = 0;
      }
      try {
        if (npc.body && typeof npc.body.hideGunProp === 'function') npc.body.hideGunProp();
      } catch (e) {}
    }
    return npc;
  }

  function ensurePresenceState(npc) {
    var bias = npc.presenceBias != null ? npc.presenceBias : 1;
    if (!npc._presence) {
      npc._presence = {
        emT: (2.5 + Math.random() * 3.5) * bias,
        waveCd: 1 + Math.random() * 5,
        sitCd: 2 + Math.random() * 6,
        workCd: 6 + Math.random() * 10,
        alert: false,
        lastEmote: null,
        wasSit: false
      };
    }
    var st = npc._presence;
    if (st.sitCd == null) st.sitCd = 2 + Math.random() * 4;
    if (st.workCd == null) st.workCd = 6 + Math.random() * 10;
    if (st.lastEmote === undefined) st.lastEmote = null;
    if (st.wasSit == null) st.wasSit = false;
    return st;
  }

  function socialOf(npc) {
    return npc.socialBias != null ? npc.socialBias : 1;
  }

  function sitBiasOf(npc) {
    return npc.sitBias != null ? npc.sitBias : 1;
  }

  function presenceCombatBusy(npc) {
    if (!npc) return true;
    if (npc.isGuarding) return true;
    if (npc._staggerT > 0) return true;
    if (npc._meleePending && !npc._meleePending.resolved) return true;
    if (npc._strikeCooldown > 0.05) return true;
    try {
      if (npc.body && typeof npc.body.isGunActing === 'function' && npc.body.isGunActing()) return true;
      if (npc.body && npc.body.driver && typeof npc.body.driver.combatBusy === 'function') {
        return npc.body.driver.combatBusy();
      }
    } catch (e) {}
    return false;
  }

  function gunReadyForEmote(npc) {
    if (!npc.holsters || !npc.body) return true;
    try {
      if (typeof npc.body.isGunActing === 'function' && npc.body.isGunActing()) return false;
      return !!npc.body.gunWanted === !!npc.body.gunDrawn;
    } catch (e) {}
    return true;
  }

  /**
   * Sync holster/draw.
   * Calm: draw only if sense.aware (seen/heard) — NOT raw distance (that caused
   * "draws at 9m behind you in crouch but doesn't look/attack").
   * forceAlert true: combat. aware true/false: from senseThreat / npc._sense.
   * Post-search: idle/wander call with forceAlert=false + aware=false → holster.
   */
  function syncNpcGunAlert(npc, dist, forceAlert, aware) {
    if (!npc || !npc.holsters || !npc.body || typeof npc.body.setGun !== 'function') return;
    var st = ensurePresenceState(npc);
    var want = false;
    var combat = npc.state === 'chasing' || npc.state === 'attacking' ||
      npc.state === 'fleeing' || npc.state === 'searching';

    // Transition frame: state already idle/wander + explicit calm request → holster
    // even if caller still passed a leftover forceAlert from the previous branch.
    if ((npc.state === 'idle' || npc.state === 'wandering') && aware === false && forceAlert !== true) {
      want = false;
      st.alert = false;
    } else if (forceAlert === true || combat) {
      want = true;
      st.alert = true;
    } else if (aware === true) {
      want = true;
      st.alert = true;
    } else if (aware === false) {
      want = false;
      st.alert = false;
    } else if (npc._sense && typeof npc._sense.aware === 'boolean') {
      want = !!npc._sense.aware;
      st.alert = want;
    } else if (dist != null) {
      // Legacy fallback only when no sense data
      if (dist == null) dist = 999;
      if (st.alert) want = dist < ALERT_OFF;
      else want = dist < ALERT_ON;
      st.alert = want;
    }
    // Histeresis: el aware parpadea en bordes de cono/LOS y disparaba el
    // loop enfundar/desenfundar cada 100ms. Dibujar exige sostenido (salvo
    // combate), enfundar siempre espera confirmacion.
    var rawWant = want;
    var nowG = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    if (st._gunRaw !== rawWant) { st._gunRaw = rawWant; st._gunRawSince = nowG; }
    var needMs = rawWant ? ((combat || forceAlert) ? 0 : 600) : 800;
    want = (nowG - (st._gunRawSince || 0) >= needMs) ? rawWant : (st._gunWant || false);
    st._gunWant = want;
    st.alert = want;
    try {
      if (npc.body.gunWanted !== want || npc.body.gunDrawn !== want) {
        npc.body.setGun(want);
      }
    } catch (e) {}
  }

  function cancelNpcPresence(npc) {
    if (!npc) return;
    try {
      if (npc.body && typeof npc.body.cancelEmote === 'function') npc.body.cancelEmote();
    } catch (e) {}
    cancelNpcWorkMime(npc);
    // Clear sit bookkeeping so shuffle/move never slides while "sitting"
    try {
      if (npc._presence) {
        npc._presence.wasSit = false;
        npc._presence.lastEmote = null;
        npc._presence.emT = 0.4 + Math.random() * 0.6;
      }
    } catch (e) {}
    // Loco color is owned by tickNpcLocoColor(context) — do not clear here
    // (chase/flee call cancelPresence every frame).
    npc._gazeYaw = 0;
    npc._gazePitch = 0;
  }

  // --- Loco color: walk / crouch_walk / sprint bursts (visual + speed) ---

  function clearNpcLocoColor(npc) {
    if (!npc) return;
    npc.isSprinting = false;
    try {
      if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
      else npc.crouched = false;
    } catch (e) { npc.crouched = false; }
    if (npc._loco) {
      npc._loco.mode = 'walk';
      npc._loco.t = 0;
    }
  }

  /**
   * Vary locomotion while calm / fleeing. Future mini-AI can set context explicitly.
   * @param {'idle'|'wander'|'flee'|'chase'|'work'|'attack'} context
   */
  function tickNpcLocoColor(npc, dt, context) {
    if (!npc || dt < 0) return;
    if (npc.state === 'dead' || npc.health <= 0) {
      clearNpcLocoColor(npc);
      return;
    }
    if (!npc._loco) npc._loco = { mode: 'walk', t: 0 };
    var L = npc._loco;
    var ctx = context || 'wander';

    if (ctx === 'idle' || ctx === 'work' || ctx === 'attack') {
      clearNpcLocoColor(npc);
      return;
    }

    if (ctx === 'flee') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      // Keep enough stamina to actually sprint away
      if (npc.stamina != null && npc.maxStamina != null && npc.stamina < 25) {
        npc.stamina = Math.min(npc.maxStamina, npc.stamina + 35);
        npc.staminaExhausted = false;
      }
      npc.isSprinting = true;
      L.mode = 'sprint';
      L.t = 1;
      return;
    }

    L.t -= dt;

    if (ctx === 'chase') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      if (L.t <= 0) {
        var sprintP = (npc.chaseSprintChance != null) ? npc.chaseSprintChance : 0.72;
        L.mode = Math.random() < sprintP ? 'sprint' : 'walk';
        L.t = 1.0 + Math.random() * 2.2;
      }
      npc.isSprinting = L.mode === 'sprint';
      if (npc.isSprinting && npc.stamina != null && npc.stamina < 8) {
        npc.stamina = Math.min(npc.maxStamina || 100, (npc.stamina || 0) + 20);
        npc.staminaExhausted = false;
      }
      return;
    }

    // wander: occasional crouch peek or sprint burst
    if (L.t <= 0) {
      var social = socialOf(npc);
      var sitB = sitBiasOf(npc);
      var pCrouch = Math.min(0.28, 0.12 * sitB);
      var pSprint = Math.min(0.3, 0.14 * (0.75 + social * 0.35));
      var r = Math.random();
      if (r < pCrouch) L.mode = 'crouch';
      else if (r < pCrouch + pSprint) L.mode = 'sprint';
      else L.mode = 'walk';
      L.t = (L.mode === 'crouch' ? 2.2 : 1.8) + Math.random() * 3.2;
    }

    if (L.mode === 'crouch') {
      npc.isSprinting = false;
      try {
        if (typeof npc.setCrouched === 'function') npc.setCrouched(true);
        else npc.crouched = true;
      } catch (e) { npc.crouched = true; }
    } else if (L.mode === 'sprint') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      if (npc.stamina != null && npc.stamina < 10) {
        npc.stamina = Math.min(npc.maxStamina || 100, (npc.stamina || 0) + 18);
        npc.staminaExhausted = false;
      }
      npc.isSprinting = true;
    } else {
      npc.isSprinting = false;
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
    }
  }

  // --- WorkMime: callable visual verbs for future mini-AI (no resource economy) ---

  function isNpcWorkMime(npc) {
    return !!(npc && npc._workMime && npc._workMime.phase && npc._workMime.phase !== 'done');
  }

  function cancelNpcWorkMime(npc) {
    if (!npc) return;
    npc._workMime = null;
    detachNpcCarryVisual(npc);
    detachNpcWorkTool(npc);
  }

  // Radio de busqueda de cosecha: el predominio de tu faccion en el
  // Kiosco de Figuritas amplia el area donde los obreros encuentran
  // recursos (x1 a x2 con 16 tiles), como el aura de Lujania.
  function workSeekDistFor(npc) {
    var base = WORK_SEEK_DIST;
    try {
      var counts = (typeof window !== 'undefined' &&
        window.__lagrietaPlaceTiles) ?
        window.__lagrietaPlaceTiles.figuritas : null;
      if (!counts || !npc || !npc.faction) return base;
      var bandMap = {
        red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa'
      };
      var key = bandMap[String(npc.faction).toLowerCase()] || npc.faction;
      var tiles = Math.max(0, Math.floor(Number(counts[key]) || 0));
      return base * (1 + tiles / 16);
    } catch (eSeekFig) {
      return base;
    }
  }

  /** Nearest harvestable resource node within maxDist (xz). */
  function findNpcWorkTarget(npc, maxDist) {
    if (!npc || !npc.container) return null;
    if (typeof resourceNodes === 'undefined' || !resourceNodes || !resourceNodes.length) return null;
    var maxD = maxDist != null ? maxDist : workSeekDistFor(npc);
    var nx = npc.container.position.x;
    var nz = npc.container.position.z;
    var best = null;
    var bestD = maxD;
    for (var i = 0; i < resourceNodes.length; i++) {
      var node = resourceNodes[i];
      if (!node || node.isHarvested || node.visible === false) continue;
      if (!node.position) continue;
      var d = Math.hypot(node.position.x - nx, node.position.z - nz);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  /**
   * Start work mime toward a node (or nearest). Returns true if started.
   * Future AI: call this when motive === WorkMime.
   */
  // Cosecha real del obrero: golpea el nodo con eficiencia de herramienta,
  // acumula carga por tipo y muestra un bulto (branch/pebble/scrap del catalogo).
  function attachNpcCarryVisual(npc, type) {
    if (!npc || npc._carryMesh || !npc.container || typeof THREE === 'undefined') return;
    var id = type === 'wood' ? 'branch' : (type === 'stone' ? 'pebble' : 'scrap');
    var g = null;
    try {
      if (typeof meshNearFromLook === 'function') g = meshNearFromLook(id);
    } catch (e) { g = null; }
    if (!g) return;
    try { g.scale.multiplyScalar(1.15); } catch (eS) {}
    g.position.set(0.38, -(npc.halfHeight || 0.8) + 0.55, 0.18);
    g.rotation.y = 0.6;
    npc.container.add(g);
    npc._carryMesh = g;
  }

  function detachNpcCarryVisual(npc) {
    if (!npc || !npc._carryMesh) return;
    try {
      if (npc._carryMesh.parent) npc._carryMesh.parent.remove(npc._carryMesh);
    } catch (e) {}
    npc._carryMesh = null;
  }

  function tryHarvestNodeForNpc(npc, node) {
    if (!npc || !node || node.isStall) return false;
    if (!node.isResourceNode || typeof node.harvest !== 'function') return false;
    if (!node.type || (node.type !== 'wood' && node.type !== 'stone' && node.type !== 'metal')) return false;
    // Tope de carga por viaje: 10 unidades (el nodo conserva su pool normal;
    // las unidades salen del dano infligido, igual que para el jugador).
    var carriedTotal = 0;
    if (npc._carried) {
      Object.keys(npc._carried).forEach(function (k) { carriedTotal += npc._carried[k] || 0; });
    }
    if (carriedTotal >= 10) return 'full';
    var hpBefore = (typeof node.health === 'number') ? node.health : 0;
    var gainedRaw = 0;
    try { gainedRaw = node.harvest(4) || 0; } catch (e) { return false; }
    if (!(gainedRaw > 0)) return false;
    var hpAfter = (typeof node.health === 'number') ? node.health : 0;
    var dmg = Math.max(1, hpBefore - Math.max(0, hpAfter));
    var units = Math.max(1, Math.round(dmg / 2));
    units = Math.min(units, 10 - carriedTotal);
    npc._carried = npc._carried || {};
    npc._carried[node.type] = (npc._carried[node.type] || 0) + units;
    try {
      if (typeof window !== 'undefined' && window.location &&
          /[?&]debugWork=1\b/.test(window.location.search)) {
        console.warn('[work] cosecha:', node.type, '+', units, 'carried:', JSON.stringify(npc._carried));
      }
    } catch (eDbgH) {}
    if (npc._workMime) npc._workMime.gained = (npc._workMime.gained || 0) + units;
    attachNpcCarryVisual(npc, node.type);
    try {
      if (typeof createHarvestEffect === 'function' && node.position) createHarvestEffect(node.position, node.type);
    } catch (eFx) {}
    try {
      if (typeof playSoundAt === 'function' && node.position) {
        playSoundAt('harvest', node.position, { surface: node.type, gain: 0.45, maxDist: 24 });
      }
    } catch (eSnd) {}
    return (carriedTotal + units >= 10) ? 'full' : true;
  }

  // Herramienta visible del obrero (hacha/pica del catalogo LOOK en el
  // toolMount): sin ella el swing lee como manos vacias contra el nodo.
  function attachNpcWorkTool(npc, nodeType) {
    detachNpcWorkTool(npc);
    if (!npc || npc.holsters || !npc.body || !npc.body.toolMount) return;
    if (typeof THREE === 'undefined') return;
    var id = nodeType === 'wood' ? 'axe' : 'pickaxe';
    var g = null;
    try {
      var def = (typeof ITEM_DEFINITIONS !== 'undefined') ? ITEM_DEFINITIONS[id] : null;
      if (def && def.createModel) g = def.createModel();
      if (!g && typeof meshNearFromLook === 'function') g = meshNearFromLook(id);
    } catch (e) { g = null; }
    if (!g) return;
    // Modelo normalizado (mango centrado): el grip del BODY_DEF va a la palma
    // y la escala es de mundo (≈0,7 m de herramienta), no de viewmodel.
    var grip = (typeof BODY_DEF !== 'undefined' && BODY_DEF.grips && BODY_DEF.grips[id]) || null;
    var gl = (grip && grip.local) || [0, -0.22, 0];
    var palm = (grip && grip.palm) || [0.022, 0.018, 0.016];
    var sc = 0.78;
    g.scale.setScalar(sc);
    g.rotation.set(0, 0, 0);
    g.position.set(
      palm[0] - gl[0] * sc,
      palm[1] - gl[1] * sc,
      palm[2] - gl[2] * sc
    );
    npc.body.toolMount.add(g);
    npc._workToolMesh = g;
  }

  function detachNpcWorkTool(npc) {
    if (!npc || !npc._workToolMesh) return;
    try {
      if (npc._workToolMesh.parent) npc._workToolMesh.parent.remove(npc._workToolMesh);
    } catch (e) {}
    npc._workToolMesh = null;
  }

  function startNpcWorkMime(npc, target) {
    if (!npc || !npc.body) return false;
    if (npc.state === 'dead' || npc.health <= 0) return false;
    if (presenceCombatBusy(npc)) return false;
    var seekDist = workSeekDistFor(npc);
    var node = target || findNpcWorkTarget(npc, seekDist);
    if (!node || !node.position) return false;
    if (typeof node.position.x !== 'number' || typeof node.position.z !== 'number') return false;
    try {
      if (typeof npc.body.cancelEmote === 'function') npc.body.cancelEmote();
    } catch (e) {}
    if (!node.isStall && node.type) {
      try { attachNpcWorkTool(npc, node.type); } catch (eTool) {}
    }
    npc._workMime = {
      target: node,
      phase: 'seek',
      swingsLeft: node.isStall ? (1 + Math.floor(Math.random() * 2)) : 5,
      didUse: false,
      swingCd: 0,
      timeout: node.isStall ? 8 :
        18 + Math.max(0, seekDist - WORK_SEEK_DIST) * 1.2
    };
    return true;
  }

  /** Visual work at a world point (market stall) — no harvest node required. */
  function startNpcStallMime(npc, x, y, z) {
    if (x == null || z == null) return false;
    return startNpcWorkMime(npc, {
      isStall: true,
      position: { x: x, y: y || 0, z: z }
    });
  }

  /** Soft chance to begin WorkMime (idle/wander). Honors workCd. */
  function maybeStartNpcWorkMime(npc) {
    if (!npc || isNpcWorkMime(npc)) return false;
    if (npc.state !== 'idle' && npc.state !== 'wandering') return false;
    var st = ensurePresenceState(npc);
    if (st.workCd > 0) return false;
    // tank less worky, slim a bit more curious
    var sitB = sitBiasOf(npc);
    var chance = 0.28 / Math.max(0.6, sitB * 0.85);
    if (Math.random() > chance) {
      st.workCd = 3 + Math.random() * 4;
      return false;
    }
    if (!startNpcWorkMime(npc, null)) {
      st.workCd = 5 + Math.random() * 5;
      return false;
    }
    return true;
  }

  function workMimeGazeAt(npc, pos) {
    if (!npc || !pos || !npc.container) return;
    try {
      var nx = npc.container.position.x;
      var ny = npc.container.position.y;
      var nz = npc.container.position.z;
      var face = npc.container.rotation.y;
      var toT = Math.atan2(pos.x - nx, pos.z - nz);
      npc._gazeYaw = angDiff(face, toT);
      var eye = ny + (npc.halfHeight || 0.8) * 0.9;
      npc._gazePitch = Math.atan2((pos.y + 0.6) - eye, Math.max(0.4, Math.hypot(pos.x - nx, pos.z - nz)));
    } catch (e) {}
  }

  function workMimePlay(npc, kind) {
    if (!npc || !npc.body) return;
    try {
      if (kind === 'use') {
        if (typeof npc.body.setAction === 'function') npc.body.setAction('use');
      } else if (typeof npc.body.playSwing === 'function') {
        npc.body.playSwing({});
      } else if (typeof npc.body.setAction === 'function') {
        npc.body.setAction('swing');
      }
    } catch (e) {}
  }

  /**
   * Tick WorkMime. @returns {boolean} true if busy (caller skips normal wander).
   */
  function tickNpcWorkMime(npc, dt) {
    if (!npc || !isNpcWorkMime(npc) || dt <= 0) return false;
    var w = npc._workMime;
    var st = ensurePresenceState(npc);
    w.timeout -= dt;
    if (w.timeout <= 0) {
      try {
        if (w.target && !w.target.isStall && w.phase === 'seek' && !(w.gained > 0)) {
          npc._workFailed = {
            node: w.target,
            until: (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 25000
          };
        }
      } catch (eFail) {}
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN + Math.random() * (WORK_CD_MAX - WORK_CD_MIN);
      return false;
    }
    var node = w.target;
    if (!node || !node.position) {
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN * 0.5;
      return false;
    }
    // Real harvest nodes can vanish; stall proxies never do
    if (!node.isStall && (node.isHarvested || node.visible === false)) {
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN * 0.5;
      return false;
    }
    // OJO: nuestro propio swing/use marca combatBusy() en el driver — sin
    // esta excepcion el mime se autocancelaba tras el primer 'use' y jamas
    // llegaba al golpe de cosecha. Solo bloquean amenazas ajenas al mime.
    var busySelf = false;
    try {
      var drv = npc.body && npc.body.driver;
      busySelf = !!(drv && ((drv.swingT || 0) > 0.05 || (drv.useT || 0) > 0.05));
    } catch (eBusySelf) {}
    if (!busySelf && presenceCombatBusy(npc)) {
      cancelNpcWorkMime(npc);
      return false;
    }

    var nx = npc.container.position.x;
    var nz = npc.container.position.z;
    var dist = Math.hypot(node.position.x - nx, node.position.z - nz);
    workMimeGazeAt(npc, node.position);

    if (w.phase === 'seek') {
      // Llegada por borde del AABB del nodo: el centro es inalcanzable (el
      // propio collider frena al obrero antes); el borde es donde se trabaja.
      var reachDist = dist;
      var approachPt = node.position;
      try {
        var bbN = node.userData && node.userData.worldBoundingBox;
        if (bbN && bbN.min && !node.isStall) {
          var edx = Math.max(bbN.min.x - nx, 0, nx - bbN.max.x);
          var edz = Math.max(bbN.min.z - nz, 0, nz - bbN.max.z);
          reachDist = Math.hypot(edx, edz);
          approachPt = {
            x: Math.max(bbN.min.x - 0.55, Math.min(bbN.max.x + 0.55, nx)),
            z: Math.max(bbN.min.z - 0.55, Math.min(bbN.max.z + 0.55, nz))
          };
        }
      } catch (eReach) {}
      // Seek estancado (no acorta distancia en ~3.5s): cortar, blacklistear
      // el nodo para este obrero y volver a casa en vez de empujar paredes.
      try {
        if (w._seekBest == null || reachDist < w._seekBest - 0.8) {
          w._seekBest = reachDist;
          w._seekStillT = 0;
        } else {
          w._seekStillT = (w._seekStillT || 0) + dt;
          if (w._seekStillT > 3.5 && !node.isStall) {
            npc._workFailed = {
              node: node,
              until: (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 25000
            };
            cancelNpcWorkMime(npc);
            st.workCd = WORK_CD_MIN * 0.5;
            return false;
          }
        }
      } catch (eSeekStall) {}
      if (reachDist > 1.15) {
        try {
          if (typeof npc.moveTo === 'function') {
            npc.moveTo(approachPt, reachDist <= 2.4 ? { direct: true } : null);
          }
          else if (typeof npc.faceTarget === 'function') {
            npc.faceTarget(node.position);
            npc.input.forward = -1;
          }
        } catch (e) {}
        return true;
      }
      w.phase = 'act';
      w.swingCd = 0.15;
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        if (typeof npc.faceTarget === 'function') npc.faceTarget(node.position);
      } catch (e) {}
      return true;
    }

    if (w.phase === 'act') {
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        if (typeof npc.faceTarget === 'function') npc.faceTarget(node.position);
      } catch (e) {}
      w.swingCd -= dt;
      if (w.swingCd > 0) return true;

      if (!w.didUse) {
        w.didUse = true;
        workMimePlay(npc, 'use');
        w.swingCd = 0.45;
        return true;
      }
      if (w.swingsLeft > 0) {
        w.swingsLeft -= 1;
        workMimePlay(npc, 'swing');
        var harvestRes = null;
        try { harvestRes = tryHarvestNodeForNpc(npc, node); } catch (eHarv) {}
        if (harvestRes === 'full') w.swingsLeft = 0;
        // Ritmo humano: ~5s para juntar las 10 unidades del viaje.
        w.swingCd = (!node.isStall && node.isResourceNode)
          ? (0.85 + Math.random() * 0.2)
          : (0.55 + Math.random() * 0.15);
        return true;
      }
      // done — el obrero vuelve a casa con la carga (tickNpcHiveOrder entrega)
      w.phase = 'done';
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN + Math.random() * (WORK_CD_MAX - WORK_CD_MIN);
      st.emT = Math.max(st.emT || 0, 2 + Math.random() * 2);
      return false;
    }

    cancelNpcWorkMime(npc);
    return false;
  }

  /** Weighted calm emote; skips lastEmote; null = idle pause (no gesture). */
  function pickCalmEmote(st, dist, social, sitB) {
    var pool = [];
    function add(id, w) {
      if (w < 0.02) return;
      if (id && id === st.lastEmote) w *= 0.06;
      if (w >= 0.02) pool.push({ id: id, w: w });
    }
    if (dist < TALK_DIST) add('talk', 0.38 * social);
    add('point', 0.2 * social);
    add('cheer', 0.07 * social);
    add('emote_shrug', 0.22);
    add('emote_no', 0.12);
    if (st.sitCd <= 0) add('sit', 0.22 * sitB);
    add(null, 0.18); // stand still / look around — feels alive

    var sum = 0;
    for (var i = 0; i < pool.length; i++) sum += pool[i].w;
    if (sum <= 0) return null;
    var r = Math.random() * sum;
    for (var j = 0; j < pool.length; j++) {
      r -= pool[j].w;
      if (r <= 0) return pool[j].id;
    }
    return pool[pool.length - 1].id;
  }

  /**
   * Tick presence while calm. Call from NPC.updateAI during idle/wandering.
   * @returns {boolean} true if sit emote is holding movement
   */
  function updateNpcPresence(npc, player, dt) {
    if (!npc || !npc.body || dt <= 0) return false;
    if (npc.state === 'dead' || npc.health <= 0) return false;
    if (npc.state !== 'idle' && npc.state !== 'wandering') {
      cancelNpcPresence(npc);
      return false;
    }
    if (typeof creatorMode !== 'undefined' && creatorMode) return false;

    var st = ensurePresenceState(npc);
    var bias = npc.presenceBias != null ? npc.presenceBias : 1;
    var social = socialOf(npc);
    var sitB = sitBiasOf(npc);

    st.waveCd -= dt;
    st.emT -= dt;
    st.sitCd -= dt;
    st.workCd -= dt;

    // WorkMime owns locomotion + gaze while active (tickNpcWorkMime sets look-at node)
    if (isNpcWorkMime(npc)) return false;

    var p = player;
    var dist = 999;
    var toP = 0;
    if (p && p.container) {
      var nx = npc.container.position.x;
      var ny = npc.container.position.y;
      var nz = npc.container.position.z;
      var px = p.container.position.x;
      var py = p.container.position.y;
      var pz = p.container.position.z;
      dist = Math.hypot(px - nx, pz - nz);
      toP = Math.atan2(px - nx, pz - nz);
      var face = npc.container.rotation.y;

      // Gaze at player while calm (clamped by bodyRig feel.gaze)
      if (dist < LOOK_DIST + 6) {
        npc._gazeYaw = angDiff(face, toP);
        var eyeNpc = ny + (npc.halfHeight || 0.8) * 0.9;
        var eyePl = py + (p.halfHeight || 0.8) * 0.9;
        npc._gazePitch = Math.atan2(eyePl - eyeNpc, Math.max(0.5, dist));
      } else {
        npc._gazeYaw *= Math.max(0, 1 - dt * 2);
        npc._gazePitch *= Math.max(0, 1 - dt * 2);
      }

      // Soft body face turns the VISION CONE. For hostiles, only if already aware —
      // otherwise sneaking from behind made them slowly face you and "discover" you.
      var awareFace = !!(npc._sense && npc._sense.aware);
      if (npc.state === 'idle' && dist < LOOK_DIST && (awareFace || npc.isHostile === false)) {
        try {
          var faceAmt = dist < TALK_DIST ? 0.42 : 0.22;
          var step = Math.min(1, dt * 2.0);
          npc.container.rotation.y += angDiff(face, toP) * step * faceAmt;
        } catch (e) {}
      }
    } else {
      npc._gazeYaw = 0;
      npc._gazePitch = 0;
    }

    // Draw only if senses say aware (not distance telepathy)
    var aware = !!(npc._sense && npc._sense.aware);
    syncNpcGunAlert(npc, dist, null, aware);

    if (presenceCombatBusy(npc)) {
      try { if (npc.body.cancelEmote) npc.body.cancelEmote(); } catch (e) {}
      st.wasSit = false;
      return false;
    }

    var emoting = typeof npc.body.isEmoting === 'function' && npc.body.isEmoting();
    var poseId = typeof npc.body.getPoseId === 'function' ? npc.body.getPoseId() : null;
    var sitting = emoting && poseId === 'sit';
    var orderType = (npc.order && npc.order.type) || null;
    var hiveCivil = (orderType === 'guard' || orderType === 'patrol' || orderType === 'rest' ||
      orderType === 'work' || orderType === 'returnHome');
    // Work / haul home: no calm emotes (mime owns the beat)
    if (orderType === 'work' || orderType === 'returnHome') {
      return false;
    }

    // Sit ended → cooldown so they stand a while before sitting again
    if (st.wasSit && !sitting) {
      st.sitCd = (7 + Math.random() * 8) / Math.max(0.45, sitB);
      st.emT = Math.max(st.emT, (2 + Math.random() * 2.5) * bias);
      // Rest order: shorter stand gap so they sit again at home
      if (orderType === 'rest') st.sitCd *= 0.45;
    }
    st.wasSit = sitting;

    if (sitting) return true;
    if (emoting) return false;
    if (!gunReadyForEmote(npc)) return false;

    // H1: patrol greets same-faction ally on the ring
    if (orderType === 'patrol' && st.waveCd <= 0) {
      var ally = (typeof findNearestFactionAlly === 'function')
        ? findNearestFactionAlly(npc, 6) : null;
      if (ally && npc.body.playEmote('wave')) {
        st.lastEmote = 'wave';
        st.waveCd = (WAVE_CD * bias) / Math.max(0.5, social);
        st.emT = (3 + Math.random() * 3) * bias;
        return false;
      }
    }

    // Near greeting (player) — skip guard post; skip hostile enemies (don't delay sit)
    if (orderType !== 'guard' && dist < WAVE_DIST && st.waveCd <= 0) {
      var treatEnemy = false;
      try {
        treatEnemy = (typeof npcTreatsPlayerAsEnemy === 'function') && npcTreatsPlayerAsEnemy(npc);
      } catch (eE) {}
      if (treatEnemy && orderType === 'rest') {
        st.waveCd = 4 + Math.random() * 3;
      } else {
        var waveChance = Math.min(0.95, 0.55 + 0.35 * social);
        if (Math.random() < waveChance && npc.body.playEmote('wave')) {
          st.lastEmote = 'wave';
          st.waveCd = (WAVE_CD * bias) / Math.max(0.5, social);
          st.emT = (3 + Math.random() * 3) * bias;
        } else {
          st.waveCd = 2 + Math.random() * 3;
        }
        return false;
      }
    }

    if (st.emT <= 0) {
      var id = null;
      if (orderType === 'rest') {
        // Totem sitter: long sit; when standing, wave then sit again
        if (st.sitCd <= 0) id = 'sit';
        else if (st.waveCd <= 0 && Math.random() < 0.55) id = 'wave';
        else id = null;
      } else if (orderType === 'guard') {
        // On post: rare shrug only
        id = (Math.random() < 0.12) ? 'emote_shrug' : null;
      } else if (orderType === 'patrol') {
        // Walking the ring: no sit; rare shrug
        id = (Math.random() < 0.1) ? 'emote_shrug' : null;
      } else {
        id = pickCalmEmote(st, dist, social, sitB);
      }
      if (id === 'sit') {
        var sitDur = (5.5 + Math.random() * 5) * Math.min(1.35, 0.75 + sitB * 0.4);
        // Hard rest: sit a long stretch (indio en el piso)
        if (orderType === 'rest') sitDur = (12 + Math.random() * 10) * Math.min(1.4, 0.85 + sitB * 0.35);
        if (npc.body.playEmote('sit', { duration: sitDur })) {
          st.lastEmote = 'sit';
          st.wasSit = true;
        }
      } else if (id) {
        if (npc.body.playEmote(id)) {
          st.lastEmote = id;
          if (id === 'wave' && orderType === 'rest') st.waveCd = 8 + Math.random() * 6;
        }
      } else {
        st.lastEmote = null; // idle pause
      }
      st.emT = (3 + Math.random() * 4.5) * bias;
      if (hiveCivil) st.emT *= (orderType === 'guard' ? 1.6 : 1.15);
      if (orderType === 'rest' && !id) st.emT = (1.2 + Math.random() * 1.5) * bias;
      else if (!id) st.emT *= 0.75; // shorter gap after a pause beat
    }
    return false;
  }

  global.NPC_FLAVORS = NPC_FLAVORS;
  global.NPC_FACTIONS = NPC_FACTIONS;
  global.FACTION_SHIRT = FACTION_SHIRT;
  global.ALIGNMENT_TO_BAND = ALIGNMENT_TO_BAND;
  global.normalizeFactionBand = normalizeFactionBand;
  global.ALERT_ON = ALERT_ON;
  global.ALERT_OFF = ALERT_OFF;
  global.LOOK_DIST = LOOK_DIST;
  global.WORK_SEEK_DIST = WORK_SEEK_DIST;
  global.pickNpcFlavor = pickNpcFlavor;
  global.pickNpcFaction = pickNpcFaction;
  global.applyNpcFaction = applyNpcFaction;
  global.isFactionEnemy = isFactionEnemy;
  global.canNpcFightNpc = canNpcFightNpc;
  global.FACTION_STRATEGY = FACTION_STRATEGY;
  global.getFactionStrategy = getFactionStrategy;
  global.applyNpcFactionStrategy = applyNpcFactionStrategy;
  global.findNearestFactionAlly = findNearestFactionAlly;
  global.getPackChaseAim = getPackChaseAim;
  global.getEffectiveFleeHealthThreshold = getEffectiveFleeHealthThreshold;
  global.NPC_PERSONALITIES = NPC_PERSONALITIES;
  global.pickNpcPersonality = pickNpcPersonality;
  global.applyNpcPersonality = applyNpcPersonality;
  global.applyNpcWeaponKit = applyNpcWeaponKit;
  global.syncNpcGunAlert = syncNpcGunAlert;
  global.updateNpcPresence = updateNpcPresence;
  global.cancelNpcPresence = cancelNpcPresence;
  global.findNpcWorkTarget = findNpcWorkTarget;
  global.startNpcWorkMime = startNpcWorkMime;
  global.startNpcStallMime = startNpcStallMime;
  global.maybeStartNpcWorkMime = maybeStartNpcWorkMime;
  global.tickNpcWorkMime = tickNpcWorkMime;
  global.cancelNpcWorkMime = cancelNpcWorkMime;
  global.isNpcWorkMime = isNpcWorkMime;
  global.detachNpcCarryVisual = detachNpcCarryVisual;
  global.attachNpcCarryVisual = attachNpcCarryVisual;
  global.tickNpcLocoColor = tickNpcLocoColor;
  global.clearNpcLocoColor = clearNpcLocoColor;
})(typeof window !== 'undefined' ? window : this);

// ===== spawns (criaturas + coleccionables) =====
// js/07-spawns.js (part 7/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Collectibles ---
  function createCollectible(pos, type, name = "Collectible", pickupable = false) {
      let geometry, material;
      
      switch(type) {
          case 'health':
             geometry = new THREE.BoxGeometry(0.4, 0.4, 0.4); // Green cross shape? Too complex for now. Box.
             // Oleada 5: zone-heal + ok-green emissive (clone)
             material = materialCloneFromToken('zone-heal', { roughness: 0.7 });
             material.emissive.setHex(identityTint('ok-green-world', 0x00cc00));
             material.emissiveIntensity = 0.4;
             name = name === "Collectible" ? "Health Pack" : name;
             break;
              
          case 'ammo':
              geometry = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 6);
              // Oleada 5: ammo-box (IDENTITY pistolAmmo)
              material = materialFromToken('ammo-box', { metalness: 0.7, roughness: 0.3 });
              name = name === "Collectible" ? "Ammo Crate" : name;
              break;
              
          case 'key':
              geometry = new THREE.TorusGeometry(0.15, 0.05, 8, 16);
              // Oleada 5: gold-key (was purple; bible has no purple token)
              material = materialFromToken('gold-key', { metalness: 0.8 });
              name = name === "Collectible" ? "Key" : name;
              break;
              
          default:
              // Oleada 5: struct-neutral generic
              geometry = new THREE.BoxGeometry(0.3, 0.5, 0.2);
              material = materialFromToken('struct-neutral');
      }
      
      const item = new THREE.Mesh(geometry, material);
      item.position.copy(pos);
      item.castShadow = true;
      item.name = name;
      item.type = type; // Store type for passive effects
      item.isCollectible = true;
      item.isPickupable = pickupable; // Can this be put in player's hands?
      item.userData = { collected: false }; // State

      // Add pulsing/spinning animation
      item.userData.update = (delta) => {
          item.rotation.y += delta * 0.5; // Spin slowly
          item.position.y = pos.y + Math.sin(clock.elapsedTime * 1.5) * 0.1; // Bob up/down
      };

          // Add specific properties
      if (type === 'ammo') {
          item.userData.ammoType = 'pistol'; // or determine based on name
          item.userData.amount = 10;
      } else if (type === 'key') {
          item.userData.keyId = name.toLowerCase().replace(/\s+/g, '_');
      }
      
      return item;
  }
// --- Robot NPC Spawner ---
  // Legacy capsule/group is hit-proxy only; bodyRig is the visible doll.
  // Eye emissive + additive sprite glow removed (old robot facing cue; afeaba NPCs).
  /**
   * @param {THREE.Vector3|null} pos
   * @param {number|object} [minX=-20] or opts { faction, personality, minX, maxX, minZ, maxZ, flavorId }
   */
  function spawnRobot(pos = null, minX = -20, maxX = 20, minZ = -20, maxZ = 20) {
      let opts = {};
      if (minX && typeof minX === 'object') {
          opts = minX;
          minX = opts.minX != null ? opts.minX : -20;
          maxX = opts.maxX != null ? opts.maxX : 20;
          minZ = opts.minZ != null ? opts.minZ : -20;
          maxZ = opts.maxZ != null ? opts.maxZ : 20;
      }
      const robotGroup = new THREE.Group();
      robotGroup.name = "RobotNPC_VisualGroup"; // More descriptive name

      // Config for this robot visual
      const robotRadius = 0.4;
      const robotBodyHeight = 0.8; // Cylinder part height
      const robotHeadRadius = 0.3;
      const robotTotalHeight = robotBodyHeight + 2 * robotRadius; // Capsule height

      // Body — Oleada 5: metal-prop (clone; per-NPC)
      const bodyMat = materialCloneFromToken('metal-prop', { roughness: 0.3, metalness: 0.6 });
      const bodyGeo = new THREE.CapsuleGeometry(robotRadius, robotBodyHeight, 4, 12);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.name = "NPC_Body";
      body.castShadow = true;
      body.receiveShadow = true;
      // *** CHANGE: Body is centered vertically at the group's origin ***
      body.position.y = 0;
      robotGroup.add(body);

      // Head (simple sphere) — Oleada 5: res-metal (clone)
      const headMat = materialCloneFromToken('res-metal', { roughness: 0.3, metalness: 0.8 });
      const headGeo = new THREE.SphereGeometry(robotHeadRadius, 12, 8);
      const head = new THREE.Mesh(headGeo, headMat);
      // *** CHANGE: Position head relative to the center (top of body capsule) ***
      head.position.y = (robotBodyHeight / 2) + robotHeadRadius * 0.8; // Place slightly overlapping capsule top
      head.castShadow = true;
      head.receiveShadow = true;
      robotGroup.add(head);

      // (No eye slit / glow — facing comes from bodyRig orientation.)

      // --- NPC Character Setup ---
      // Presence flavor (bodyType + emote bias + weaponKit) + Capa 0 faction shirt
      let flavor = null;
      try {
        if (typeof pickNpcFlavor === 'function') {
          flavor = pickNpcFlavor(opts.flavorId || null);
        }
      } catch (e) {}
      let faction = opts.faction || null;
      try {
        // Normalize product keys (peronia|…) → band (red|blue|yellow); random only if missing
        if (typeof pickNpcFaction === 'function') faction = pickNpcFaction(faction || null);
      } catch (e) {}
      if (!faction) faction = 'red';
      const factionShirt = (typeof FACTION_SHIRT !== 'undefined' && FACTION_SHIRT[faction])
          ? FACTION_SHIRT[faction]
          : ({ red: 0xa53a3a, blue: 0x3a5a8a, yellow: 0xd6b73a }[faction] || 0xa53a3a);
      const basePal = flavor && flavor.palette ? Object.assign({}, flavor.palette) : {};
      basePal.shirt = factionShirt;
      const npcConfig = {
          // *** CHANGE: Use visual dimensions for collider ***
          height: robotTotalHeight, // Match visual capsule height
          radius: robotRadius,      // Match visual radius
          speed: 2.5,
          detectionRange: 18,
          visionRange: 18,
          hearingRange: 14,
          attackRange: 2.5,
          attackDamage: 8,
          gravity: PLAYER_CONFIG.gravity, // Use player gravity or define specific
          bodyTypeId: flavor ? flavor.bodyTypeId : undefined,
          palette: basePal,
          presenceBias: flavor ? flavor.presenceBias : undefined,
          socialBias: flavor && flavor.socialBias != null ? flavor.socialBias : undefined,
          sitBias: flavor && flavor.sitBias != null ? flavor.sitBias : undefined,
          curiosityBias: flavor && flavor.curiosityBias != null ? flavor.curiosityBias : undefined,
          flavorId: flavor ? flavor.id : undefined,
          weaponKit: flavor && flavor.weaponKit ? flavor.weaponKit : 'pistol',
          faction: faction
      };
      // Tank reads a bit slower
      if (flavor && flavor.bodyTypeId === 'tank') npcConfig.speed = 2.15;
      if (flavor && flavor.bodyTypeId === 'slim') npcConfig.speed = 2.75;
      const npc = new NPC(scene, npcConfig, robotGroup); // Pass the created group as visual
      try {
        if (typeof applyNpcFaction === 'function') applyNpcFaction(npc, faction);
        else npc.faction = faction;
      } catch (e) { try { npc.faction = faction; } catch (e2) {} }
      try {
        if (typeof applyNpcWeaponKit === 'function') {
          applyNpcWeaponKit(npc, npcConfig.weaponKit || 'pistol');
        }
      } catch (e) {}

      // Hit proxies: the NPC constructor already registers `robotGroup` (recursive
      // raycasts + colliderBox). Do NOT push child meshes separately or they
      // outlive the corpse as an invisible collider over the loot.

      // --- Initial Position ---
      // halfHeight is now calculated based on npcConfig.height
      const spawnY = 0 + npc.halfHeight + 0.1; // Ground level + halfHeight + buffer
      if (pos) {
          npc.container.position.copy(pos);
          npc.container.position.y = spawnY; // Set Y based on center position logic
      } else {
          const x = THREE.MathUtils.randFloat(minX, maxX);
          const z = THREE.MathUtils.randFloat(minZ, maxZ);
          npc.container.position.set(x, spawnY, z); // Set Y based on center position logic
      }

      // No need for checkGround here, first update loop will handle it.
      // Update collider to initial position AFTER setting container position
      npc.updateColliderPosition();
      npc.updateColliderBox();

      npcs.push(npc);
      // Global fists / boxing AI (guard + punches in melee). Lab may override with meleeOnly.
      try {
        if (typeof enableFistsCombat === 'function') {
          enableFistsCombat(npc, { meleeOnly: false, guardChance: 0.35, guardDuration: 0.65 });
        } else {
          npc.fistsCombat = true;
          npc.guardChance = 0.35;
          npc.guardDuration = 0.65;
        }
      } catch (e) {}
      // Capa 1: personality biases flee/guard/dmg/senses/loco (after fists defaults)
      try {
        if (typeof applyNpcPersonality === 'function') {
          applyNpcPersonality(npc, opts.personality || null);
        }
      } catch (e) {}
      // Civilian townie: Social/Rest presence profile (allies / isHostile false)
      try {
        if (opts.civilian || opts.isHostile === false) {
          if (typeof makeNpcCivilian === 'function') makeNpcCivilian(npc, opts);
          else {
            npc.isHostile = false;
            npc.civilian = true;
          }
        }
      } catch (eCiv) {}
      // PR5a: stable eid for host mobs/{eid} publish/adopt (guest AI keeps its own eids).
      try {
        if (typeof onlineEnsureNpcEid === 'function') onlineEnsureNpcEid(npc);
        else if (!npc.eid) npc.eid = 'm' + (npcs.length);
      } catch (e) {}
      // The NPC constructor registers `robotGroup` as the single hit/collision proxy.
      // Never register child meshes separately: they outlive the corpse and leave
      // invisible colliders over dropped loot.
      return npc;
  }

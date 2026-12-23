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
          this.brain = null;      // Red neuronal (22-neural-fauna.js)
          this.brainOut = null;
          this.brainTimer = 0;
          this.baseHunt = null;   // Mesa de trabajo detectada mientras vaga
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
                      this.flavorId = fl.id;
                  }
              } catch (e) {}
          }
          if (!id) id = types[Math.floor(Math.random() * types.length)] || 'normie';
          const shirts = [0xa53a3a, 0x3f9a4a, 0xd6b73a, 0x3a5a8a, 0x8a3a8a];
          if (bias != null) this.presenceBias = bias;
          if (social != null) this.socialBias = social;
          if (sitB != null) this.sitBias = sitB;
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
          try {
              if (this.factionAnchorId != null && typeof hiveArenaHalf === 'function') {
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
                          if (typeof hiveForceReturnHomeLeash === 'function' &&
                              typeof hiveIsLeashHome === 'function' &&
                              !hiveIsLeashHome(this) &&
                              typeof hiveIsHuntOrder === 'function' &&
                              !hiveIsHuntOrder(this.order)) {
                              hiveForceReturnHomeLeash(this);
                          }
                      } catch (eL) {}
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

      /**
       * Hive tentacle calm: report senses → brain may assign hunt; else execute civil order.
       * Never self-chase without order.type === 'hunt'.
       * @returns {boolean} true if this frame was fully handled
       */
      executeHiveTentacleCalm(player, delta, collidables, sense, focus, focusDist) {
          const isTentacle = (typeof npcIsHiveTentacle === 'function')
              ? npcIsHiveTentacle(this)
              : (this.factionAnchorId != null);
          if (!isTentacle) return false;
          if (this.state === 'chasing' || this.state === 'attacking' ||
              this.state === 'fleeing' || this.state === 'searching' || this.state === 'dead') {
              return false;
          }

          const wounded = (typeof hiveIsWoundedHome === 'function') && hiveIsWoundedHome(this);
          const engageR = (typeof HIVE_ENGAGE_R === 'number')
              ? HIVE_ENGAGE_R
              : 7;
          const punchR = (this.attackRange || 1.5) * 1.25;
          const reportR = wounded ? punchR : engageR;

          const _hiveReportEnemy = (pos, targetRef, force) => {
              try {
                  if (typeof brainNotify === 'function') {
                      brainNotify({
                          type: 'enemySeen',
                          anchorId: this.factionAnchorId,
                          faction: this.faction,
                          npc: this,
                          pos: pos || null,
                          targetRef: targetRef || null,
                          engage: true,
                          force: !!force
                      });
                  }
              } catch (e) {}
          };

          // Wake grace: first ~1.8s after spawn — civil only, no engage (player is in activateRange)
          const inGrace = (typeof hiveInSpawnGrace === 'function') && hiveInSpawnGrace(this);

          // Authorize hunt only on real SEE (cone+LOS) inside short engage — not walk-hear
          const seenPlayer = !!(sense && sense.seen);
          if (!wounded && !inGrace) {
              if (focus.kind === 'npc' && focusDist < reportR) {
                  _hiveReportEnemy(
                      focus.pos || (focus.ref && focus.ref.container && focus.ref.container.position),
                      focus.ref,
                      false
                  );
              } else if (this.isHostile && seenPlayer && focusDist < reportR &&
                  (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(this))) {
                  _hiveReportEnemy(
                      player && player.container && player.container.position,
                      player,
                      false
                  );
              }
          }

          // Fight only if brain authorized hunt
          const canFightNow = !inGrace && ((typeof hiveTentacleMayFight === 'function')
              ? hiveTentacleMayFight(this)
              : !!(this.order && this.order.type === 'hunt'));
          if (canFightNow && !wounded) {
              if (focus.kind === 'npc' && focusDist < Math.max(reportR, engageR)) {
                  this.state = 'chasing';
                  this.target = focus.ref;
                  try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  return true;
              }
              if (this.isHostile && sense && (sense.seen || sense.aware) &&
                  focusDist < Math.max(reportR, engageR * 1.4) &&
                  (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(this))) {
                  this.state = 'chasing';
                  this.target = player;
                  try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  return true;
              }
          }

          // Low HP → brain sends home (not panic flee)
          if (typeof hiveShouldReturnHomeWounded === 'function' &&
              hiveShouldReturnHomeWounded(this) &&
              typeof hiveForceReturnHomeWounded === 'function') {
              if (!wounded) hiveForceReturnHomeWounded(this);
          }

          // Peace leash: outside home ring → return to ancla
          try {
              if (typeof hiveLeashIfPeaceOutside === 'function') hiveLeashIfPeaceOutside(this);
          } catch (e) {}

          // Ensure civil / hunt order (no stale idle sticker)
          if (!this.order || this.order.type === 'idle' || this.order.type === 'combat') {
              try {
                  if (typeof brainWhatNow === 'function') brainWhatNow(this);
                  else if (typeof brainRequestOrder === 'function') brainRequestOrder(this);
              } catch (e) {}
          }

          let hive = null;
          try {
              if (typeof tickNpcHiveOrder === 'function') hive = tickNpcHiveOrder(this, delta);
          } catch (e) {}
          const active = !!(hive && hive.active);
          let sitHold = false;
          if (active && hive.hold && this.order && this.order.type === 'rest') {
              try {
                  if (typeof updateNpcPresence === 'function') {
                      sitHold = !!updateNpcPresence(this, player, delta);
                  }
              } catch (e) {}
          }
          if (sitHold || (hive && hive.hold)) {
              this.input.forward = 0;
              this.input.backward = 0;
              this.input.left = 0;
              this.input.right = 0;
          }
          try {
              if (typeof tickNpcLocoColor === 'function') {
                  let loco = 'idle';
                  if (hive && hive.hunt) loco = 'chase';
                  else if (hive && hive.work) loco = 'work';
                  else if (hive && hive.moved && !sitHold) loco = 'wander';
                  tickNpcLocoColor(this, delta, loco);
              }
              if (typeof syncNpcGunAlert === 'function') {
                  const hunting = !!(this.order && this.order.type === 'hunt');
                  syncNpcGunAlert(this, sense ? sense.dist : focusDist, hunting, !!(sense && sense.aware));
              }
          } catch (e) {}
          if (hive && hive.moved && !sitHold && this.state === 'idle') this.state = 'wandering';
          this.baseHunt = null;
          return true;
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
          const focus = this.selectFocus(player);
          // Distancia real al objetivo elegido (jugador, npc o mesa).
          const focusDist = this.container.position.distanceTo(focus.pos);
          try {
              this._combatAimPos = focus.pos.clone ? focus.pos.clone() : focus.pos;
              if (focus.kind === 'npc' || focus.kind === 'player') this.target = focus.ref;
          } catch (e) {}
          const playerDist = this.container.position.distanceTo(player.container.position);
          // Senses v1: cone+LOS vision, radial hearing by player noise
          let sense = { seen: false, heard: false, aware: false, dist: playerDist, lastKnownT: 0 };
          try {
              if (typeof this.senseThreat === 'function') {
                  sense = this.senseThreat(player, collidables, delta);
              }
          } catch (e) {}
          const vRange = this.visionRange != null ? this.visionRange : (this.detectionRange || 18);

          // Tentacles: combat FSM only while brain authorized hunt
          try {
              if (typeof hiveEnforceFightAuthority === 'function') hiveEnforceFightAuthority(this);
          } catch (e) {}

          // Un bloque construido justo delante: primero se rompe, si no se
          // atraviesa la base y los enemigos quedan atascados en el muro.
          const blockingBlock = (this.state === 'chasing' || this.state === 'attacking')
              ? this.findBlockingBlock() : null;

          // --- State Machine ---
          switch (this.state) {
              case 'idle':
                  // H-auth: tentacles — ancla manda; NPC solo ejecuta
                  if (this.executeHiveTentacleCalm(player, delta, collidables, sense, focus, focusDist)) {
                      break;
                  }
                  // Lab NPC threat does not need player senses
                  if (focus.kind === 'npc' && focusDist < this.detectionRange) {
                      this.state = 'chasing';
                      this.target = focus.ref;
                      try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  } else if (this.isHostile && sense.aware &&
                      (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(this))) {
                      this.state = 'chasing';
                      this.target = player;
                      try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  } else {
                      this.idleTimer = (this.idleTimer || 0) + delta;
                      let sitHold = false;
                      let workBusy = false;
                      let hive = null;
                      try {
                          if (typeof tickNpcHiveOrder === 'function') {
                              hive = tickNpcHiveOrder(this, delta);
                          }
                      } catch (e) {}
                      const hiveCivil = !!(hive && hive.active);
                      const hiveRestHold = !!(hiveCivil && hive.hold && this.order && this.order.type === 'rest');
                      try {
                          // Una sola autoridad: con order hive NO hay mime/presence random
                          if (!hiveCivil && typeof tickNpcWorkMime === 'function') {
                              workBusy = !!tickNpcWorkMime(this, delta);
                          }
                          if (!hiveCivil && !workBusy && typeof maybeStartNpcWorkMime === 'function') {
                              if (maybeStartNpcWorkMime(this) && typeof tickNpcWorkMime === 'function') {
                                  workBusy = !!tickNpcWorkMime(this, delta);
                              }
                          }
                          // Presence solo si rest ya llego al posto (hold)
                          if (!hiveCivil && !workBusy && typeof updateNpcPresence === 'function') {
                              sitHold = !!updateNpcPresence(this, player, delta);
                          } else if (hiveRestHold && typeof updateNpcPresence === 'function') {
                              sitHold = !!updateNpcPresence(this, player, delta);
                          }
                          if (typeof tickNpcLocoColor === 'function') {
                              let loco = 'idle';
                              if (hiveCivil) {
                                  if (hive.work) loco = 'work';
                                  else if (hive.moved) loco = 'wander';
                              }
                              tickNpcLocoColor(this, delta, loco);
                          }
                          if (typeof syncNpcGunAlert === 'function') {
                              syncNpcGunAlert(this, sense.dist, false, !!sense.aware);
                          }
                      } catch (e) {}
                      if (hiveCivil) {
                          if (sitHold || hive.hold) {
                              this.input.forward = 0;
                              this.input.backward = 0;
                              this.input.left = 0;
                              this.input.right = 0;
                          }
                          if (hive.moved && !sitHold && this.state === 'idle') this.state = 'wandering';
                          break;
                      }
                      if (this.isHostile && this.idleTimer > 2.5 && !sitHold && !workBusy) {
                          this.state = 'wandering';
                          this.idleTimer = 0;
                      }
                  }
                  break;

              case 'wandering': {
                  // H-auth: tentacles — ancla manda; NPC solo ejecuta
                  if (this.executeHiveTentacleCalm(player, delta, collidables, sense, focus, focusDist)) {
                      break;
                  }
                  // Si ve/oye amenaza (o npc lab), la persigue; si encontró una base, va por ella.
                  if (focus.kind === 'npc' && focusDist < this.detectionRange) {
                      this.state = 'chasing';
                      this.target = focus.ref;
                      try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                      break;
                  }
                  if (this.isHostile && sense.aware &&
                      (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(this))) {
                      this.state = 'chasing';
                      this.target = player;
                      try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                      break;
                  }
                  if (this.baseHunt) {
                      this.state = 'chasing';
                      try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                      break;
                  }
                  let sitHold = false;
                  let workBusy = false;
                  let hive = null;
                  try {
                      if (typeof tickNpcHiveOrder === 'function') {
                          hive = tickNpcHiveOrder(this, delta);
                      }
                  } catch (e) {}
                  const hiveCivil = !!(hive && hive.active);
                  const hiveRestHold = !!(hiveCivil && hive.hold && this.order && this.order.type === 'rest');
                  try {
                      if (!hiveCivil && typeof tickNpcWorkMime === 'function') {
                          workBusy = !!tickNpcWorkMime(this, delta);
                      }
                      if (!hiveCivil && !workBusy && typeof maybeStartNpcWorkMime === 'function') {
                          if (maybeStartNpcWorkMime(this) && typeof tickNpcWorkMime === 'function') {
                              workBusy = !!tickNpcWorkMime(this, delta);
                          }
                      }
                      if (!hiveCivil && !workBusy && typeof updateNpcPresence === 'function') {
                          sitHold = !!updateNpcPresence(this, player, delta);
                      } else if (hiveRestHold && typeof updateNpcPresence === 'function') {
                          sitHold = !!updateNpcPresence(this, player, delta);
                      }
                      if (typeof tickNpcLocoColor === 'function') {
                          let locoW = 'wander';
                          if (workBusy || (hive && hive.work)) locoW = 'work';
                          else if (sitHold || (hive && hive.hold)) locoW = 'idle';
                          tickNpcLocoColor(this, delta, locoW);
                      }
                      if (typeof syncNpcGunAlert === 'function') {
                          syncNpcGunAlert(this, sense.dist, false, !!sense.aware);
                      }
                  } catch (e) {}
                  this.wanderTimer = (this.wanderTimer || 0) + delta;
                  if (workBusy) {
                      break;
                  }
                  if (hiveCivil) {
                      if (sitHold || hive.hold) {
                          this.input.forward = 0;
                          this.input.backward = 0;
                          this.input.left = 0;
                          this.input.right = 0;
                      } else if (hive.moved) {
                          try { this.smartAvoidance(collidables, player); } catch (e) {}
                      }
                      break;
                  }
                  const out = this.brainOut || [Math.random(), 0.65, 0.5];
                  const turn = (out[0] - 0.5) * 2.2;
                  this.container.rotation.y += turn * delta;
                  if (!sitHold) {
                      this.smartAvoidance(collidables, player);
                      this.tryBreakBlockAhead();
                      if (out[1] > 0.5) this.input.forward = -1;
                      else if (out[1] < 0.18) this.input.backward = -1;
                  }
                  break;
              }

              case 'chasing':
                  // Drop player chase if we just became allies (T3)
                  if (focus.kind === 'player' &&
                      typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(this)) {
                      this.state = 'idle';
                      this.target = null;
                      try {
                          if (typeof syncNpcGunAlert === 'function') {
                              syncNpcGunAlert(this, focusDist, false, false);
                          }
                      } catch (e) {}
                      break;
                  }
                  try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  try {
                      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(this, delta, 'chase');
                  } catch (e) {}
                  try {
                      if (typeof syncNpcGunAlert === 'function') {
                          syncNpcGunAlert(this, focusDist, true);
                      } else if (this.holsters && this.body && typeof this.body.setGun === 'function') {
                          this.body.setGun(true);
                      }
                  } catch (e) {}
                  if (this.isGuarding) this.setGuard(false);
                  {
                      // H4: territory tentacles limp to ancla instead of panic flee
                      if (this.factionAnchorId != null &&
                          typeof hiveShouldReturnHomeWounded === 'function' &&
                          hiveShouldReturnHomeWounded(this) &&
                          typeof hiveForceReturnHomeWounded === 'function') {
                          if (hiveForceReturnHomeWounded(this)) break;
                      }
                      const fleeT = (typeof getEffectiveFleeHealthThreshold === 'function')
                          ? getEffectiveFleeHealthThreshold(this)
                          : this.fleeHealthThreshold;
                      if (this.health <= this.maxHealth * fleeT && focusDist < this.detectionRange) {
                          // Tentacles: home only — never panic-flee (away-from-player = out of arena)
                          if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null)) {
                              try {
                                  if (typeof hiveForceReturnHomeWounded === 'function' && hiveForceReturnHomeWounded(this)) break;
                                  if (typeof hiveForceReturnHomeLeash === 'function' && hiveForceReturnHomeLeash(this)) break;
                              } catch (e) {}
                              break;
                          }
                          this.state = 'fleeing';
                          break;
                      }
                  }
                  // Tentacle chase past home ring → abort outward pursuit
                  if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null) &&
                      typeof hiveTentacleTooFarFromHome === 'function' && hiveTentacleTooFarFromHome(this, 1.25)) {
                      try {
                          if (typeof hiveForceReturnHomeLeash === 'function') hiveForceReturnHomeLeash(this);
                      } catch (e) {}
                      break;
                  }
                  if (focusDist < this.attackRange + ((focus.kind === 'base' || focus.kind === 'anchor') ? 0.5 : 0)) {
                      this.state = 'attacking';
                  } else if (focus.kind === 'player' && !sense.aware) {
                      // Lost contact → investigate lastKnown (Search), else idle if far
                      if (this.lastKnownPlayerPos) {
                          // Tentacles: lost contact → report → brain sends home
                          if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null)) {
                              this.state = 'idle';
                              this.target = null;
                              try {
                                  if (typeof brainNotify === 'function') {
                                      brainNotify({
                                          type: 'enemyLost',
                                          anchorId: this.factionAnchorId,
                                          faction: this.faction,
                                          npc: this
                                      });
                                  } else if (typeof hiveForceReturnHomeLeash === 'function') {
                                      hiveForceReturnHomeLeash(this);
                                  }
                              } catch (e) {}
                              break;
                          }
                          this.state = 'searching';
                          this._searchLookT = 0;
                          this._searchTimeout = 10 + Math.random() * 4;
                          break;
                      }
                      if (focusDist > vRange * 1.5) {
                          this.state = 'idle';
                          this.target = null;
                      }
                  } else if (focus.kind !== 'player' && focusDist > this.detectionRange * 2.0) {
                      this.state = 'idle';
                      this.target = null;
                  } else if (blockingBlock) {
                      // Hay un bloque construido entre el enemigo y su objetivo:
                      // se queda golpeándolo en vez de rodearlo para siempre.
                      this.turnTowards(focus.pos, delta, 3.0);
                      this.input.forward = -1;
                      if (this.attackCooldown <= 0) {
                          this.attackPlacedBlock(blockingBlock);
                          this.attackCooldown = this.attackCooldownBase;
                      }
                  } else {
                      this.smartAvoidance(collidables, player);
                      this.tryBreakBlockAhead();
                      this.input.forward = -1;
                      let chaseAim = focus.pos;
                      try {
                          if (this.factionStrategy === 'pack' && typeof getPackChaseAim === 'function') {
                              chaseAim = getPackChaseAim(this, focus.pos) || focus.pos;
                          }
                      } catch (e) {}
                      this.turnTowards(chaseAim, delta, this.config.speed * 2.0);
                      // Fire on the move: need gun drawn if holster kit
                      try {
                          if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(this, focusDist, true);
                      } catch (e) {}
                      const chaseGunOk = !this.holsters || (this.body && this.body.gunDrawn);
                      if (this.canRanged !== false && this.rangedRange > 0 && chaseGunOk &&
                          focusDist <= this.rangedRange && this.attackCooldown <= 0 &&
                          (focus.kind === 'base' || focus.kind === 'anchor' || this.energy > 30) &&
                          (focus.kind === 'base' || focus.kind === 'anchor' || sense.hasLos || sense.aware)) {
                          this.shootAt(focus.target);
                          this.attackCooldown = this.attackCooldownBase * 1.5;
                          if (focus.kind !== 'base' && focus.kind !== 'anchor') this.energy -= 20;
                      }
                  }
                  break;

              case 'searching': {
                  // Tentacles never search — lost → home
                  if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null)) {
                      this.state = 'idle';
                      this.target = null;
                      this.lastKnownPlayerPos = null;
                      try {
                          if (typeof brainNotify === 'function') {
                              brainNotify({
                                  type: 'enemyLost',
                                  anchorId: this.factionAnchorId,
                                  faction: this.faction,
                                  npc: this
                              });
                          } else if (typeof hiveForceReturnHomeLeash === 'function') {
                              hiveForceReturnHomeLeash(this);
                          }
                      } catch (e) {}
                      break;
                  }
                  // Motive Search: walk to lastKnown, short look-around, then give up
                  try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  try {
                      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(this, delta, 'chase');
                  } catch (e) {}
                  try {
                      if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(this, sense.dist, true);
                  } catch (e) {}
                  if (this.isGuarding) this.setGuard(false);

                  if (sense.aware &&
                      (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(this))) {
                      this.state = 'chasing';
                      this.target = player;
                      this._searchLookT = 0;
                      break;
                  }
                  if (sense.aware && typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(this)) {
                      // Allied: abort search toward player
                      this.lastKnownPlayerPos = null;
                      this._lastKnownT = 0;
                      this._searchLookT = 0;
                      this.state = 'idle';
                      this.target = null;
                      break;
                  }

                  this._searchTimeout = (this._searchTimeout != null ? this._searchTimeout : 12) - delta;
                  const lk = this.lastKnownPlayerPos;
                  if (!lk || this._searchTimeout <= 0) {
                      this.lastKnownPlayerPos = null;
                      this._lastKnownT = 0;
                      this._searchLookT = 0;
                      this.state = 'idle';
                      this.target = null;
                      try {
                          if (typeof syncNpcGunAlert === 'function') {
                              syncNpcGunAlert(this, sense.dist, false, false);
                          }
                      } catch (e) {}
                      break;
                  }

                  const dLk = Math.hypot(
                      lk.x - this.container.position.x,
                      lk.z - this.container.position.z
                  );

                  if (this._searchLookT > 0) {
                      this._searchLookT -= delta;
                      this.input.forward = 0;
                      this.input.backward = 0;
                      this.container.rotation.y += delta * 1.35;
                      if (this._searchLookT <= 0) {
                          this.lastKnownPlayerPos = null;
                          this._lastKnownT = 0;
                          this.state = 'idle';
                          this.target = null;
                          try {
                              if (typeof syncNpcGunAlert === 'function') {
                                  syncNpcGunAlert(this, sense.dist, false, false);
                              }
                          } catch (e) {}
                      }
                      break;
                  }

                  if (dLk < 1.7) {
                      this._searchLookT = 1.1 + Math.random() * 0.9;
                      this._searchStuckT = 0;
                      break;
                  }

                  // No pathfinding: if jammed against cover toward lastKnown, give up
                  const spd = Math.hypot(this.velocity.x || 0, this.velocity.z || 0);
                  if (spd < 0.3 && dLk > 2.2) {
                      this._searchStuckT = (this._searchStuckT || 0) + delta;
                      if (this._searchStuckT > 1.5) {
                          this.lastKnownPlayerPos = null;
                          this._lastKnownT = 0;
                          this._searchLookT = 0;
                          this._searchStuckT = 0;
                          this.state = 'idle';
                          this.target = null;
                          try {
                              if (typeof syncNpcGunAlert === 'function') {
                                  syncNpcGunAlert(this, sense.dist, false, false);
                              }
                          } catch (e) {}
                          break;
                      }
                  } else {
                      this._searchStuckT = 0;
                  }

                  try {
                      if (typeof this.moveTo === 'function') this.moveTo(lk);
                      else {
                          this.faceTarget(lk);
                          this.input.forward = -1;
                      }
                  } catch (e) {
                      this.input.forward = -1;
                  }
                  break;
              }

              case 'fleeing':
                  // Tentacles: NEVER run away-from-player (that sends them through arena walls).
                  // Always limp home / leash instead of panic vector.
                  if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null)) {
                      try {
                          if (typeof hiveForceReturnHomeWounded === 'function' &&
                              typeof hiveShouldReturnHomeWounded === 'function' &&
                              hiveShouldReturnHomeWounded(this) &&
                              hiveForceReturnHomeWounded(this)) {
                              break;
                          }
                          if (typeof hiveForceReturnHomeLeash === 'function' && hiveForceReturnHomeLeash(this)) {
                              break;
                          }
                      } catch (e) {}
                      this.state = 'wandering';
                      this.input.forward = 0;
                      break;
                  }
                  try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(this); } catch (e) {}
                  try {
                      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(this, delta, 'flee');
                  } catch (e) {}
                  if (focusDist > this.detectionRange * 1.5 || this.health > this.maxHealth * 0.5) {
                      this.state = 'chasing';
                  } else {
                      // Labs only: away from threat
                      const dirFlee = new THREE.Vector3().subVectors(this.container.position, focus.pos).normalize();
                      const targetYFlee = Math.atan2(dirFlee.x, dirFlee.z);
                      const rotDiffFlee = ((targetYFlee - this.container.rotation.y + Math.PI) % (Math.PI*2)) - Math.PI;
                      this.container.rotation.y += THREE.MathUtils.clamp(rotDiffFlee, -delta*3, delta*3);
                      this.input.forward = -1;
                  }
                  break;
              case 'attacking': {
                  if (focus.kind === 'player' &&
                      typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(this)) {
                      this.setGuard(false);
                      this.state = 'idle';
                      this.target = null;
                      break;
                  }
                  const attackLimit = this.attackRange + ((focus.kind === 'base' || focus.kind === 'anchor') ? 0.5 : 0);
                  try {
                      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(this, delta, 'attack');
                  } catch (e) {}
                  try {
                      if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(this, focusDist, true);
                  } catch (e) {}
                  {
                      if (this.factionAnchorId != null &&
                          typeof hiveShouldReturnHomeWounded === 'function' &&
                          hiveShouldReturnHomeWounded(this) &&
                          typeof hiveForceReturnHomeWounded === 'function') {
                          this.setGuard(false);
                          if (hiveForceReturnHomeWounded(this)) break;
                      }
                      const fleeT = (typeof getEffectiveFleeHealthThreshold === 'function')
                          ? getEffectiveFleeHealthThreshold(this)
                          : this.fleeHealthThreshold;
                      if (this.health <= this.maxHealth * fleeT && focusDist < this.detectionRange) {
                          this.setGuard(false);
                          if ((typeof npcIsHiveTentacle === 'function' ? npcIsHiveTentacle(this) : this.factionAnchorId != null)) {
                              try {
                                  if (typeof hiveForceReturnHomeWounded === 'function' && hiveForceReturnHomeWounded(this)) break;
                                  if (typeof hiveForceReturnHomeLeash === 'function' && hiveForceReturnHomeLeash(this)) break;
                              } catch (e) {}
                              break;
                          }
                          this.state = 'fleeing';
                          break;
                      }
                  }
                  if (blockingBlock) {
                      // No atacar la mesa a través de un muro: romperlo primero.
                      this.setGuard(false);
                      this.turnTowards(focus.pos, delta, 3.0);
                      if (this.attackCooldown <= 0) {
                          this.attackPlacedBlock(blockingBlock);
                          this.attackCooldown = this.attackCooldownBase;
                      }
                      break;
                  }
                  // Fists / boxing: strike+guard in punch reach; ranged fallthrough when far
                  if (typeof this.usesFistsCombat === 'function' && this.usesFistsCombat()) {
                      const fs = (typeof this.getFistsStats === 'function') ? this.getFistsStats() : null;
                      const strikeReach = (fs && fs.reach) || this.attackRange || 1.35;
                      const inPunch = focusDist <= strikeReach * 1.05;
                      const outOfReach = focusDist > strikeReach * 1.12;
                      const gunOk = !this.holsters || (this.body && this.body.gunDrawn);
                      const canShoot = this.canRanged !== false && this.rangedRange > 0 &&
                          focusDist <= this.rangedRange &&
                          (focus.kind === 'base' || focus.kind === 'anchor' || this.energy > 30) &&
                          gunOk;

                      if (!outOfReach) {
                          this.attackMode = 'melee';
                          this.turnTowards(focus.pos, delta, 3.0);
                          if (this.isGuarding && this._guardAiT <= 0) {
                              this.setGuard(false);
                          }
                          if (this.isGuarding) break;
                          if (this.attackCooldown <= 0) {
                              const gc = (this.guardChance != null) ? this.guardChance : 0.35;
                              if (inPunch && Math.random() < gc) {
                                  this.setGuard(true);
                                  this._guardAiT = (this.guardDuration != null) ? this.guardDuration : 0.65;
                                  this.attackCooldown = 0.35;
                              } else if (inPunch) {
                                  this.startStrike({
                                      fists: true,
                                      damage: this.attackDamage,
                                      reach: strikeReach,
                                      aimAt: focus.ref,
                                      aimPos: focus.pos
                                  });
                                  this.attackCooldown = (fs && fs.cooldown) ? (fs.cooldown + 0.1) : 0.42;
                              } else {
                                  this.state = 'chasing';
                              }
                          }
                          break;
                      }

                      // Beyond punch reach: shoot if allowed, else chase (lab = meleeOnly → chase)
                      this.setGuard(false);
                      if (!canShoot) {
                          this.state = 'chasing';
                          break;
                      }
                      this.attackMode = 'ranged';
                      this.turnTowards(focus.pos, delta, 3.0);
                      if (this.attackCooldown <= 0) {
                          this.attackFocus(focus);
                          this.attackCooldown = this.attackCooldownBase;
                          if (focus.kind !== 'base' && focus.kind !== 'anchor') this.energy -= 20;
                      }
                      break;
                  }
                  const atkGunOk = !this.holsters || (this.body && this.body.gunDrawn);
                  if (this.canRanged !== false && this.rangedRange > 0 && atkGunOk &&
                      focusDist > attackLimit && focusDist <= this.rangedRange &&
                      (focus.kind === 'base' || focus.kind === 'anchor' || this.energy > 30)) {
                      this.attackMode = 'ranged';
                  } else {
                      this.attackMode = 'melee';
                  }
                  if (focusDist > this.attackRange * 2.0) {
                      this.state = 'chasing';
                  } else if (this.attackCooldown <= 0) {
                      this.attackFocus(focus);
                      this.attackCooldown = this.attackCooldownBase;
                      if (this.attackMode === 'ranged' && focus.kind !== 'base' && focus.kind !== 'anchor') this.energy -= 20;
                  }
                  this.turnTowards(focus.pos, delta, 3.0);
                  break;
              }
          }

          // H3: combat cancels civil hive order; calm → brainRequestOrder
          try {
              if (typeof hiveSyncCombatEdge === 'function') hiveSyncCombatEdge(this);
          } catch (e) {}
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

      moveTo(targetPosition) {
           if (!targetPosition) return;
           const tx = targetPosition.x;
           const tz = targetPosition.z;
           if (tx == null || tz == null || !isFinite(tx) || !isFinite(tz)) return;

           // Snap yaw toward target (no clock.getDelta). forward=-1 walks that yaw.
           const dx = tx - this.container.position.x;
           const dz = tz - this.container.position.z;
           if (dx * dx + dz * dz > 1e-6) {
               this.container.rotation.y = Math.atan2(dx, dz);
           }

           // Set Character input based on direction relative to NPC's facing direction
           // (Since Character.processMovement uses container rotation, just set forward)
           this.input.forward = -1;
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
              }
          } else if (this.canRanged !== false && this.attackMode === 'ranged' &&
                     this.rangedRange > 0 && distanceToTarget <= this.rangedRange) {
              this.shootAt(target);
          }
      }

      shootAt(target) {
          try {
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
              try { playSoundAt('enemy_shot', muzzlePos, { gain: 0.9, maxDist: 55 }); } catch (e) {}
              try { this.emitNoise(0.7); } catch (e) {}
          } catch (e) { console.error('NPC shoot failed:', e); }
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
                  return {
                      kind: huntIsAnchor ? 'anchor' : 'base',
                      ref: this.baseHunt,
                      pos: this.baseHunt.pos,
                      target: {
                          container: { position: this.baseHunt.pos },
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
                  return {
                      kind: bestKind,
                      ref: best,
                      pos: best.pos,
                      target: {
                          container: { position: best.pos },
                          height: 1.4,
                          collider: best.mesh,
                          mesh: best.mesh
                      }
                  };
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
                      damageFactionAnchor(anc, Math.max(20, (this.attackDamage || 8) * 3));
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

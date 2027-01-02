// character-base.js — helpers + class Character.
// Cargar antes de player.js / npc.js (fase core).
// js/04-character.js (part 4/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Base Classes ---

  // En táctil no existe la tecla E: los prompts muestran el gesto de tocar.
  function fpsPromptText(text) {
      if (!text) return text;
      var mobile = false;
      try { mobile = (typeof isMobile !== 'undefined' && isMobile); } catch (e) {}
      if (!mobile) return text;
      return String(text)
          .replace(/\[E\]/gi, '👆')
          .replace(/\(E\)/g, '(👆)')
          .replace(/\bE para\b/gi, 'Tocá para')
          .replace(/\bE en\b/g, '👆 en')
          .replace(/\bcon E\b/g, 'con 👆')
          .replace(/\bR recarga\b/g, '↻ recarga')
          .replace(/\bQ →/g, '🎒 →');
  }

  /**
   * Unregister an NPC (root + every hit-proxy descendant) from collidableObjects.
   * Dead corpses must not keep an invisible AABB blocking loot/pickups.
   */
  function unregisterNpcCollidables(npc) {
      if (!npc || typeof collidableObjects === 'undefined' || !collidableObjects) return;
      const roots = [npc.mesh, npc.collider];
      for (let i = 0; i < roots.length; i++) {
          const root = roots[i];
          if (!root) continue;
          try {
              const ri = collidableObjects.indexOf(root);
              if (ri > -1) collidableObjects.splice(ri, 1);
              if (typeof root.traverse === 'function') {
                  root.traverse(function (o) {
                      if (!o || o === root) return;
                      const oi = collidableObjects.indexOf(o);
                      if (oi > -1) collidableObjects.splice(oi, 1);
                  });
              }
          } catch (e) {}
      }
  }

  /**
   * Loud gunshot / bang: labs self-chase; hive tentacles REPORT only → brain may assign hunt.
   */
  function alertNpcsToNoise(origin, opts) {
      opts = opts || {};
      if (!origin || typeof npcs === 'undefined' || !npcs) return;
      const source = opts.source || null;
      const defaultR = opts.radius != null ? opts.radius : 14;
      let playerPos = null;
      try {
          if (typeof player !== 'undefined' && player && player.container) {
              playerPos = player.container.position;
          }
      } catch (e) {}
      for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i];
          if (!n || n === source || n.state === 'dead' || n.health <= 0) continue;
          if (!n.container) continue;
          try {
              if (typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(n)) continue;
          } catch (e) {}
          const hRange = n.hearingRange != null ? n.hearingRange : defaultR;
          let dist = 0;
          try {
              dist = n.container.position.distanceTo(origin);
          } catch (e) { continue; }
          if (dist > hRange) continue;
          let lk = null;
          try {
              lk = playerPos
                  ? playerPos.clone()
                  : (origin.clone ? origin.clone() : new THREE.Vector3(origin.x, origin.y, origin.z));
              n.lastKnownPlayerPos = lk;
              n._lastKnownT = n.lastKnownTtl != null ? n.lastKnownTtl : 5;
              if (!n._sense) n._sense = {};
              n._sense.heard = true;
              n._sense.aware = true;
              n._sense.lastKnown = lk;
              n._sense.lastKnownT = n._lastKnownT;
          } catch (e) {}

          const isTentacle = (typeof npcIsHiveTentacle === 'function')
              ? npcIsHiveTentacle(n)
              : (n.factionAnchorId != null);
          if (isTentacle) {
              // Intel only — mass gunshot must not empty the camp into hunt
              try {
                  if (typeof brainNotify === 'function') {
                      brainNotify({
                          type: 'noise',
                          anchorId: n.factionAnchorId,
                          faction: n.faction,
                          npc: n,
                          pos: lk || playerPos || origin
                      });
                  }
              } catch (e) {}
              continue;
          }

          n.isHostile = true;
          if (playerPos) n.target = player;
          if (n.state === 'idle' || n.state === 'wandering' || n.state === 'fleeing' || n.state === 'searching') {
              n.state = 'chasing';
          }
      }
  }

  class Character {
      constructor(scene, config = PLAYER_CONFIG) {
          this.scene = scene;
          this.config = config;

          // Container for the character
          this.container = new THREE.Group();
          this.container.position.set(0, this.config.height / 2 + 0.3, 5);
          this.scene.add(this.container);

          // Character stats
          this.health = 100;
          this.maxHealth = 100;
          this.energy = 100;
          this.maxStamina = config.maxStamina || 100;
          this.stamina = this.maxStamina;
          this.staminaSprintDrain = (typeof config.staminaSprintDrain === 'number') ? config.staminaSprintDrain : 12;
          this.staminaRegen = (typeof config.staminaRegen === 'number') ? config.staminaRegen : 15;
          this.staminaRegenDelay = (typeof config.staminaRegenDelay === 'number') ? config.staminaRegenDelay : 0.6;
          this.staminaJumpCost = (typeof config.staminaJumpCost === 'number') ? config.staminaJumpCost : 12;
          this.staminaExhaustRecover = (typeof config.staminaExhaustRecover === 'number') ? config.staminaExhaustRecover : 35;
          this.staminaExhausted = false;
          this._staminaRestTimer = 0;

          this.foodCollected = 0;
          this.toxinsCollected = 0;          

          // Physics and State
          this.gravity = config.gravity || -15;
          this.isOnGround = false;
          this.isSprinting = false;
          this.isClimbing = false;
          this.velocity = new THREE.Vector3();
          this.direction = new THREE.Vector3();
          this.canJump = true;
          this.jumpCooldown = 0;
          this.jumpGraceTimer = 0;
          this.coyoteTime = 0;
          this.coyoteTimeMax = 0.2;


          // Collider dimensions
          this.height = this.config.height;
          this.radius = this.config.radius;
          this.halfHeight = this.height / 2;
          this.standHeight = this.height;
          this.crouched = false;
          this._flinchT = 0;
          this.body = null;

          // Fists / guard (symmetric combat). guard = future shield; strike = future weapon.
          this.fistsCombat = false;
          this.isGuarding = false;
          this.nextHand = 1; // +1 right, -1 left — alternates on strike
          this._strikeCooldown = 0;
          this._meleePending = null;
          this._guardAiT = 0;
          this._staggerT = 0;

          // Input State
          this.input = { forward: 0, backward: 0, left: 0, right: 0 };

          // Tool/Item State
          this.currentTool = TOOLS.HANDS;
          this.heldItem = null;

          // Create capsule collider
          this.createCollider();

          // Ground check raycaster
          this.downRaycaster = new THREE.Raycaster(
              new THREE.Vector3(),
              new THREE.Vector3(0, -1, 0),
              0,
              this.halfHeight + this.config.groundCheckDistance
          );

          this.lastCollisionTime = 0;
          this.collisionCooldown = 0.1;
          this.lastCollidedObject = null;
          
          // Physics state
          this._previousPosition = new THREE.Vector3();
          this._movementDelta = new THREE.Vector3();
          this._tempVector = new THREE.Vector3();
          this._tempBox = new THREE.Box3();
          // Hot-path temps (avoid per-frame new/clone — multiplies by NPC count)
          this._wishDir = new THREE.Vector3();
          this._moveEuler = new THREE.Euler(0, 0, 0, 'YXZ');
          this._moveDelta = new THREE.Vector3();
          this._origPos = new THREE.Vector3();
          this._targetPos = new THREE.Vector3();
          this._pen = new THREE.Vector3();
          this._colNormal = new THREE.Vector3();
          this._centerA = new THREE.Vector3();
          this._centerB = new THREE.Vector3();
          this._groundRayOrigin = new THREE.Vector3();
          this._groundDown = new THREE.Vector3(0, -1, 0);
          this._groundFwdDir = new THREE.Vector3();
          this._lastPosition = new THREE.Vector3();
          this._losOrigin = new THREE.Vector3();
          this._losTarget = new THREE.Vector3();
          this._losDir = new THREE.Vector3();
          this._losRay = new THREE.Raycaster();
          this._losObstacles = [];
          this._losExpandMin = { x: 0, y: 0, z: 0 };
          this._losExpandMax = { x: 0, y: 0, z: 0 };
          this._cachedLos = false;
          this._nextLosCheck = 0;
          this._cachedBlockingBlock = null;
          this._nextBreakScan = 0;
          this._intendedMove = new THREE.Vector3();
      }
      destroy() {
        this.scene.remove(this.container);
        
        if (this.collider) {
          this.scene.remove(this.collider);
          this.collider.traverse(child => {
            if (child.isMesh) {
              child.geometry.dispose();
              child.material.dispose();
            }
          });
        }
        
        // Cleanup raycasters
        this.downRaycaster = null;
        this._temp.raycasters = null;
      }

      createCollider() {
          if (this.collider) return;

          this.collider = new THREE.Group();
          this.collider.name = "CharacterCollider";

          // Oleada 5: debug collider → claim-amber
          const colliderMat = new THREE.MeshBasicMaterial({
              wireframe: true,
              color: identityTint('claim-amber', 0xffff00),
              depthTest: false,
              transparent: true,
              opacity: 0.7,
              visible: debugMode // 👈 this line is key
          });

          const cylinderHeight = this.height - 2 * this.radius;
          if (cylinderHeight > 0) {
              const cylinderGeo = new THREE.CylinderGeometry(this.radius, this.radius, cylinderHeight, 16);
              const cylinder = new THREE.Mesh(cylinderGeo, colliderMat.clone());
              cylinder.position.y = 0;
              this.collider.add(cylinder);

              const sphereGeo = new THREE.SphereGeometry(this.radius, 16, 8);
              const topSphere = new THREE.Mesh(sphereGeo, colliderMat.clone());
              topSphere.position.y = cylinderHeight / 2;
              this.collider.add(topSphere);

              const bottomSphere = new THREE.Mesh(sphereGeo, colliderMat.clone());
              bottomSphere.position.y = -cylinderHeight / 2;
              this.collider.add(bottomSphere);
          }
          

          this.scene.add(this.collider);
          this.colliderBox = new THREE.Box3();
          this.updateColliderBox();
      }
      updateColliderPosition() {
          if (this.collider) {
              this.collider.position.copy(this.container.position);
              this.collider.updateMatrixWorld(true);
          }
      }
      updateColliderBox() {
          this.updateColliderPosition();
          if (!this.collider) return;
          // Analytic upright-capsule AABB (container center ± radius/halfHeight).
          // Avoids setFromObject geometry walk × NPCs × collision iterations.
          const p = this.container.position;
          const r = this.radius || 0.4;
          const hh = this.halfHeight || 0.9;
          const eps = (this.config && this.config.collisionEpsilon) || 0.05;
          this.colliderBox.min.set(p.x - r - eps, p.y - hh - eps, p.z - r - eps);
          this.colliderBox.max.set(p.x + r + eps, p.y + hh + eps, p.z + r + eps);
      }

      /** Pose flags for bodyRig driver (shared Player/NPC). */
      getBodyFlags() {
          const hx = this.velocity.x;
          const hz = this.velocity.z;
          const speedH = Math.hypot(hx, hz);
          const moving = speedH > 0.45 || !!(this.input && (this.input.forward || this.input.backward || this.input.left || this.input.right));
          return {
              moving: moving,
              onGround: !!this.isOnGround,
              crouched: !!this.crouched,
              sprint: !!this.isSprinting && !this.crouched,
              velY: this.velocity.y,
              speedH: speedH,
              hasGun: this.currentTool === (typeof TOOLS !== 'undefined' ? TOOLS.GUN : 'gun'),
              fp: false,
              pitch: this._gazePitch || 0,
              gazeYaw: this._gazeYaw || 0,
              gazePitch: this._gazePitch || 0,
              guarding: !!this.isGuarding,
              down: (this.body && this.body.down) || (this.state === 'dead' ? 'dead' : null)
          };
      }

      getPoseId() {
          if (this.body && this.body.driver) return this.body.driver.poseId;
          if (!this.isOnGround) return this.velocity.y > 0.3 ? 'jump' : 'fall';
          if (this.crouched) return (this.getBodyFlags().moving ? 'crouch_walk' : 'crouch');
          if (this.getBodyFlags().moving) return this.isSprinting ? 'sprint' : 'walk';
          return 'idle';
      }

      setCrouched(on) {
          if (!(this.config && this.config.crouchEnabled !== false)) return;
          on = !!on;
          if (on === this.crouched) return;
          const factor = (this.config.crouchHeightFactor != null)
              ? this.config.crouchHeightFactor
              : ((typeof BODY_DEF !== 'undefined' && BODY_DEF.crouchPolicy) ? BODY_DEF.crouchPolicy.heightFactor : 0.65);
          const oldHalf = this.halfHeight;
          this.crouched = on;
          if (on) this.isSprinting = false;
          this.height = on ? this.standHeight * factor : this.standHeight;
          this.halfHeight = this.height / 2;
          // Keep feet planted: center moves with halfHeight delta.
          this.container.position.y += (this.halfHeight - oldHalf);
          this.rebuildColliderGeometry();
          this.updateColliderBox();
      }

      rebuildColliderGeometry() {
          if (!this.collider) return;
          const keepMat = this.collider.children[0] && this.collider.children[0].material
              ? this.collider.children[0].material
              : new THREE.MeshBasicMaterial({ wireframe: true, color: identityTint('claim-amber', 0xffff00), depth: false, transparent: true, opacity: 0.7, visible: !!debugMode });
          while (this.collider.children.length) {
              const ch = this.collider.children[0];
              this.collider.remove(ch);
              if (ch.geometry) ch.geometry.dispose();
          }
          const cylinderHeight = this.height - 2 * this.radius;
          if (cylinderHeight > 0) {
              const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(this.radius, this.radius, cylinderHeight, 16), keepMat.clone());
              cylinder.position.y = 0;
              this.collider.add(cylinder);
              const sphereGeo = new THREE.SphereGeometry(this.radius, 16, 8);
              const topSphere = new THREE.Mesh(sphereGeo, keepMat.clone());
              topSphere.position.y = cylinderHeight / 2;
              this.collider.add(topSphere);
              const bottomSphere = new THREE.Mesh(sphereGeo, keepMat.clone());
              bottomSphere.position.y = -cylinderHeight / 2;
              this.collider.add(bottomSphere);
          }
      }

      updateBodyRig(delta, extraFlags) {
          if (!this.body || typeof this.body.update !== 'function') return;
          const flags = Object.assign(this.getBodyFlags(), extraFlags || {});
          if (this._flinchT > 0) this._flinchT -= delta;
          this.body.update(delta, flags);
      }

      /** Hit feedback on shared body (flinch + flash). Optional world knockback dir. */
      playBodyHit(fromPos, heavy) {
          if (!this.body) return;
          let side = Math.random() < 0.5 ? -1 : 1;
          try {
              if (fromPos && this.container) {
                  const to = new THREE.Vector3().subVectors(this.container.position, fromPos);
                  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.container.rotation.y);
                  // Cross Y: sign says left/right of facing
                  side = Math.sign(forward.x * to.z - forward.z * to.x) || side;
              }
          } catch (e) {}
          if (typeof this.body.playHit === 'function') this.body.playHit({ side: side, heavy: !!heavy });
          else if (this.body.setAction) this.body.setAction('flinch');
          this._flinchT = heavy ? 0.55 : 0.38;
      }

      getFistsStats() {
          const f = (typeof MELEE_FISTS !== 'undefined') ? MELEE_FISTS : null;
          const band = (f && f.rangeBand) || 'short';
          let reach = (typeof meleeReachFor === 'function')
              ? meleeReachFor(band)
              : ((f && f.reach) || 1.35);
          if (f && f.reach != null && !(typeof meleeReachFor === 'function')) reach = f.reach;
          return {
              damage: (f && f.damage) || 7,
              rangeBand: band,
              reach: reach,
              peak: (f && f.peak) || 0.12,
              duration: (f && f.duration) || 0.28,
              cooldown: (f && f.cooldown) || 0.32,
              stagger: (f && f.stagger) || 0.14,
              guardDamageMult: (f && f.guardDamageMult) || 0.18,
              forgive: (f && f.forgive != null) ? f.forgive : 0.08,
              clashWindowMs: (f && f.clashWindowMs != null) ? f.clashWindowMs : 140,
              punchCost: (f && f.punchCost != null) ? f.punchCost : 9,
              guardDrainPerSec: (f && f.guardDrainPerSec != null) ? f.guardDrainPerSec : 12,
              blockHitCost: (f && f.blockHitCost != null) ? f.blockHitCost : 4,
              guardTiredBelow: (f && f.guardTiredBelow != null) ? f.guardTiredBelow : 15,
              guardTiredMult: (f && f.guardTiredMult != null) ? f.guardTiredMult : 0.45,
              softDamageMult: (f && f.softDamageMult != null) ? f.softDamageMult : 0.5,
              softCooldownMult: (f && f.softCooldownMult != null) ? f.softCooldownMult : 1.4
          };
      }

      /** Overlay azul (solo jugador): "pediste un recurso que no tenés".
       *  Pulso por evento de demanda sin recurso — nunca continuo.
       *  level = opacidad pico; minInterval throttle (def. 250ms). */
      flashStaminaOverlay(level, minInterval) {
          if (!this.camera) return;
          const now = performance.now();
          const gap = minInterval != null ? minInterval : 250;
          if (this._staminaOverlayT && now - this._staminaOverlayT < gap) return;
          this._staminaOverlayT = now;
          const el = (typeof document !== 'undefined') ? document.getElementById('staminaOverlay') : null;
          if (!el) return;
          el.style.transition = 'opacity 0.04s linear';
          el.style.opacity = String(level != null ? level : 0.4);
          setTimeout(() => {
              el.style.transition = 'opacity 0.3s ease-out';
              el.style.opacity = '0';
          }, 50);
      }

      /** Lab fists: spend Aguante; resets regen delay. */
      spendFistsStamina(amount) {
          if (!(amount > 0)) return;
          this.stamina = Math.max(0, (this.stamina || 0) - amount);
          this._staminaRestTimer = 0;
          if (this.stamina <= 0.5) {
              this.stamina = 0;
              this.staminaExhausted = true;
              this.isSprinting = false;
          }
      }

      fistsStaminaSoft() {
          if (!this.usesFistsCombat()) return false;
          const fs = this.getFistsStats();
          return !!(this.staminaExhausted || (this.stamina || 0) < fs.punchCost);
      }

      usesFistsCombat() {
          // Explicit flag (Combat Lab loadout / NPC policy)
          if (this.fistsCombat) return true;
          // Player: empty hands → full fists stack (guard, clash, Aguante)
          try {
              if (this.camera) {
                  const hands = (typeof TOOLS !== 'undefined') ? TOOLS.HANDS : 'hands';
                  if (this.currentTool === hands && !this.heldItem) return true;
              }
          } catch (e) {}
          // Lab layer fallback (before flag is applied / edge load order)
          try {
              if (typeof isCombatLabActive === 'function' && isCombatLabActive() &&
                  typeof LAB !== 'undefined' && LAB && LAB.layer === 'fists') return true;
          } catch (e) {}
          return false;
      }

      /** Drop guard when leaving fists (tool equip, held item, lab exit). */
      syncFistsGuardGate() {
          if (this.isGuarding && !this.usesFistsCombat()) {
              try { this.setGuard(false); } catch (e) {}
          }
      }

      /** Guard = future shield hook. Hold on; cancels pending strike + punch pose. */
      setGuard(on) {
          const want = !!on;
          // S1 Soft: exhausted → cannot raise guard
          if (want && this.usesFistsCombat() && this.staminaExhausted) {
              this.flashStaminaOverlay(0.55);
              return this.isGuarding;
          }
          if (want && this.usesFistsCombat() && (this.stamina || 0) <= 0) {
              this.flashStaminaOverlay(0.55);
              return this.isGuarding;
          }
          if (want === this.isGuarding) {
              if (want && this.body && typeof this.body.setGuard === 'function') {
                  try { this.body.setGuard(true); } catch (e) {}
              }
              return this.isGuarding;
          }
          this.isGuarding = want;
          if (want) {
              this._meleePending = null;
              try {
                  if (this.body && this.body.driver) {
                      this.body.driver.punchT = 0;
                      this.body.driver.punchW = 0;
                  }
              } catch (e) {}
          }
          try {
              if (this.body && typeof this.body.setGuard === 'function') this.body.setGuard(want);
          } catch (e) {}
          return this.isGuarding;
      }

      /**
       * Pulse audible to NPC hearing (Senses v1). duration in seconds.
       * Loud pulses (gunshot ≥0.6s) also wake nearby NPCs via alertNpcsToNoise.
       */
      emitNoise(duration, opts) {
          opts = opts || {};
          const d = duration != null ? duration : 0.45;
          this._noiseT = Math.max(this._noiseT || 0, d);
          if (opts.alert === false) return;
          if (d < 0.6) return;
          try {
              const origin = this.container ? this.container.position : null;
              if (origin && typeof alertNpcsToNoise === 'function') {
                  alertNpcsToNoise(origin, {
                      source: this,
                      radius: opts.radius
                  });
              }
          } catch (e) {}
      }

      /** Strike = future weapon hook. Fists alternate L/R. No strike while guarding. */
      startStrike(opts) {
          opts = opts || {};
          if (this.isGuarding) return false;
          if (this.state === 'dead' || this.health <= 0) return false;
          if (this._staggerT > 0) return false;
          if (this._strikeCooldown > 0) return false;
          if (this._meleePending && !this._meleePending.resolved) return false;
          try { this.emitNoise(0.5); } catch (e) {}

          const fists = this.usesFistsCombat() || !!opts.fists;
          let stats;
          if (fists) stats = this.getFistsStats();
          else if (typeof this.getMeleeStatsForTool === 'function') stats = this.getMeleeStatsForTool(opts.tool || this.currentTool);
          else stats = { damage: 5, reach: (typeof meleeShortReach === 'function' ? meleeShortReach() : 1.35), peak: 0.14, duration: 0.34, cooldown: 0.36, stagger: 0.1 };

          let dmg = opts.damage != null ? opts.damage : stats.damage;
          const rng = opts.reach != null ? opts.reach : stats.reach;
          const dur = stats.duration || 0.28;
          const peak = Math.min(stats.peak || 0.12, Math.max(0.05, dur * 0.85));
          let cd = stats.cooldown || 0.32;
          const hand = (opts.hand != null) ? opts.hand : this.nextHand;
          this.nextHand = -hand;

          // S1 Soft Aguante: always spend; soft punch if low/exhausted
          let soft = false;
          if (fists) {
              const cost = stats.punchCost != null ? stats.punchCost : 9;
              soft = this.fistsStaminaSoft();
              const wasExhausted = !!this.staminaExhausted;
              if (soft) {
                  dmg = Math.max(1, Math.round(dmg * (stats.softDamageMult != null ? stats.softDamageMult : 0.5)));
                  cd *= (stats.softCooldownMult != null ? stats.softCooldownMult : 1.4);
              }
              this.spendFistsStamina(cost);
              // Feedback: el puño salió soft porque el recurso no alcanza.
              if (soft) this.flashStaminaOverlay(wasExhausted ? 0.55 : 0.35);
          }

          try {
              if (this.body) {
                  if (fists && typeof this.body.playPunch === 'function') {
                      this.body.playPunch({ side: hand, duration: dur });
                  } else if (typeof this.body.playSwing === 'function') {
                      this.body.playSwing({ duration: dur, side: hand });
                  } else if (typeof this.body.setAction === 'function') {
                      this.body.setAction('swing');
                  }
              }
          } catch (e) {}

          const now = performance.now();
          let aimPos = null;
          try {
              if (opts.aimPos) aimPos = opts.aimPos.clone ? opts.aimPos.clone() : opts.aimPos;
              else if (opts.aimAt && opts.aimAt.container) aimPos = opts.aimAt.container.position.clone();
              else if (this._combatAimPos) aimPos = this._combatAimPos.clone();
              else if (this.target && this.target.container) aimPos = this.target.container.position.clone();
          } catch (e) {}
          this._meleePending = {
              damage: dmg,
              reach: rng,
              forgive: (stats.forgive != null) ? stats.forgive : 0.08,
              stagger: stats.stagger || 0.14,
              tool: fists ? 'fists' : (this.currentTool || 'hands'),
              hand: hand,
              fists: !!fists,
              soft: soft,
              startAt: now,
              clashWindowMs: stats.clashWindowMs != null ? stats.clashWindowMs : 140,
              fromPlayer: !!this.camera,
              aimPos: aimPos,
              aimNpc: (opts.aimAt instanceof NPC) ? opts.aimAt : null,
              peakAt: now + peak * 1000,
              expireAt: now + dur * 1000,
              resolved: false,
              cancelled: false
          };
          this._strikeCooldown = cd;

          try {
              if (this.camera && typeof meleeCooldown !== 'undefined') meleeCooldown = this._strikeCooldown;
          } catch (e) {}
          try {
              if (this.camera && typeof isCombatLabActive === 'function' && isCombatLabActive() &&
                  typeof LAB !== 'undefined' && LAB && LAB.stats) {
                  LAB.stats.swings++;
                  if (typeof updateCombatLabHud === 'function') updateCombatLabHud();
              }
          } catch (e) {}
          try { if (typeof this.applyRecoil === 'function') this.applyRecoil(soft ? 0.04 : 0.07); } catch (e) {}
          return true;
      }

      /**
       * Character facing in XZ. BodyRig + NPC chase use local +Z
       * (input.forward=-1 → wishDir +Z; BODY_MOUNT.yawNpc=0).
       * Player walk/look uses camera −Z; getStrikeRay uses the camera for that.
       */
      getForwardDir(out) {
          const d = out || new THREE.Vector3();
          const yaw = this.container ? this.container.rotation.y : 0;
          // local +Z after Y rotation
          d.set(Math.sin(yaw), 0, Math.cos(yaw));
          return d;
      }

      /**
       * NPC may consider other NPCs as focus targets.
       * Capa 0: any tagged faction can fight enemy bands (Solo + lab).
       * Lab FFA kept for untagged NPCs when lab.npcFights is on.
       */
      allowsNpcFights() {
          try {
              if (this.faction) return true;
              if (typeof isCombatLabActive === 'function' && isCombatLabActive()) {
                  const ep = (typeof COMBAT_LAB !== 'undefined' && COMBAT_LAB && COMBAT_LAB.enemyPolicy)
                      ? COMBAT_LAB.enemyPolicy : null;
                  if (ep && ep.npcFights === false) return false;
                  return true;
              }
          } catch (e) {}
          return false;
      }

      getStrikeRay() {
          const origin = new THREE.Vector3();
          const dir = new THREE.Vector3();
          if (this.camera) {
              this.camera.getWorldPosition(origin);
              this.camera.getWorldDirection(dir);
          } else {
              origin.copy(this.container.position);
              origin.y += (this.halfHeight || 0.8) * 0.55;
              let aimed = false;
              try {
                  let to = null;
                  if (typeof meleeLiveAimPos === 'function') {
                      to = meleeLiveAimPos(this._meleePending, this.target);
                  }
                  if (!to && this._combatAimPos) to = this._combatAimPos;
                  if (!to && this.target && this.target.container) to = this.target.container.position;
                  if (!to && typeof player !== 'undefined' && player && player.health > 0 && player.container) {
                      to = player.container.position;
                  }
                  if (to) {
                      dir.set(to.x - origin.x, 0, to.z - origin.z);
                      if (dir.lengthSq() > 1e-6) {
                          dir.normalize();
                          dir.y = 0.08;
                          dir.normalize();
                          aimed = true;
                      }
                  }
              } catch (e) {}
              if (!aimed) this.getForwardDir(dir);
          }
          return { origin: origin, dir: dir };
      }

      resolveMeleeSwing() {
          const p = this._meleePending;
          if (!p) return;
          if (p.cancelled) {
              this._meleePending = null;
              return;
          }
          const now = performance.now();
          if (!p.resolved && now >= p.peakAt) {
              p.resolved = true;
              this._resolveMeleeHit(p);
          }
          if (now >= p.expireAt || p.cancelled) this._meleePending = null;
      }

      _resolveMeleeHit(p) {
          const rayInfo = this.getStrikeRay();
          const origin = rayInfo.origin;
          const dir = rayInfo.dir;
          const ray = new THREE.Raycaster(origin, dir, 0, p.reach);
          const isPlayerAtk = !!this.camera;
          const targets = [];

          // Symmetric NPC proxies (mesh + collider) for player and lab NPC↔NPC
          if (isPlayerAtk || (typeof this.allowsNpcFights === 'function' && this.allowsNpcFights())) {
              if (typeof meleeCollectNpcTargets === 'function') meleeCollectNpcTargets(this, targets);
              else {
                  try {
                      npcs.forEach(n => {
                          if (n && n !== this && n.health > 0 && n.mesh) targets.push(n.mesh);
                      });
                  } catch (e) {}
              }
          }
          if (isPlayerAtk) {
              try {
                  if (typeof ONLINE_CONFIG !== 'undefined' && ONLINE_CONFIG.friendlyFire &&
                      typeof remotes !== 'undefined' && remotes) {
                      for (const uid in remotes) {
                          if (remotes[uid] && remotes[uid].mesh) targets.push(remotes[uid].mesh);
                      }
                  }
              } catch (e) {}
          } else if (typeof meleeCollectPlayerTargets === 'function') {
              meleeCollectPlayerTargets(targets);
          }
          if (isPlayerAtk) {
              try {
                  if (typeof LaGrietaQuadrantPresence !== 'undefined' &&
                      LaGrietaQuadrantPresence.collectHitMeshes) {
                      var pMeshesM = LaGrietaQuadrantPresence.collectHitMeshes();
                      for (var pm2 = 0; pm2 < pMeshesM.length; pm2++) {
                          targets.push(pMeshesM[pm2]);
                      }
                  }
              } catch (e) {}
          }
          // Faction anchors: player any alive; NPC only enemy-faction
          try {
              if (typeof meleeCollectFactionAnchorTargets === 'function') {
                  meleeCollectFactionAnchorTargets(this, targets);
              }
          } catch (e) {}

          const hits = targets.length ? ray.intersectObjects(targets, true) : [];
          let hitSomething = false;
          for (let i = 0; i < hits.length; i++) {
              const id = (typeof meleeIdentifyHit === 'function')
                  ? meleeIdentifyHit(hits[i].object, this, NPC)
                  : { npc: null, hitPlayer: false };
              let npc = id.npc;
              let hitPlayer = id.hitPlayer;
              let hitPresenceUid = null;
              if (!npc && !hitPlayer) {
                  // Fallback walk if helper missing / pre-NPC-class edge
                  let obj = hits[i].object;
                  while (obj) {
                      if (obj.userData && obj.userData.parentCharacter instanceof NPC) {
                          npc = obj.userData.parentCharacter;
                          break;
                      }
                      if (obj.userData && obj.userData.presenceFree &&
                          obj.userData.remoteUid) {
                          hitPresenceUid = obj.userData.remoteUid;
                          break;
                      }
                      if (typeof player !== 'undefined' && player &&
                          (obj === player.collider || obj === player.container || obj === player.mesh ||
                           (player.body && obj === player.body.root) ||
                           (obj.userData && obj.userData.isPlayerHitProxy))) {
                          hitPlayer = true;
                          break;
                      }
                      obj = obj.parent;
                  }
                  if (npc === this) npc = null;
              }

              if (isPlayerAtk && npc && npc.health > 0) {
                  this._applyStrikeToTarget(npc, hits[i].point, p);
                  hitSomething = true;
                  break;
              }
              if (isPlayerAtk && hitPresenceUid) {
                  try {
                      if (typeof LaGrietaQuadrantPresence !== 'undefined' &&
                          LaGrietaQuadrantPresence.reportHit) {
                          LaGrietaQuadrantPresence.reportHit(
                              hitPresenceUid,
                              p.fists ? 'melee' : 'tool',
                              p.tool || 'hands', p.damage, p.reach);
                      }
                  } catch (e) {}
                  hitSomething = true;
                  break;
              }
              if (!isPlayerAtk && hitPlayer && player && player.health > 0) {
                  this._applyStrikeToTarget(player, hits[i].point, p);
                  hitSomething = true;
                  break;
              }
              if (!isPlayerAtk && npc && npc.health > 0) {
                  this._applyStrikeToTarget(npc, hits[i].point, p);
                  hitSomething = true;
                  break;
              }

              // Melee vs FactionAnchor (player or NPC)
              if (!npc && !hitPlayer) {
                  let anchor = null;
                  try {
                      anchor = (typeof meleeIdentifyFactionAnchor === 'function')
                          ? meleeIdentifyFactionAnchor(hits[i].object)
                          : null;
                      if (!anchor) {
                          let o = hits[i].object;
                          while (o) {
                              if (o.userData && o.userData.factionAnchorRef &&
                                  o.userData.factionAnchorRef.hp > 0) {
                                  anchor = o.userData.factionAnchorRef;
                                  break;
                              }
                              o = o.parent;
                          }
                      }
                  } catch (e) {}
                  if (anchor && typeof damageFactionAnchor === 'function') {
                      if (!isPlayerAtk && this.faction && anchor.faction === this.faction) continue;
                      const dmg = Math.max(12, (this.attackDamage || (p && p.damage) || 8) * (isPlayerAtk ? 2.2 : 3));
                      damageFactionAnchor(anchor, dmg, {
                          fromNpc: isPlayerAtk ? null : this,
                          fromPlayer: !!isPlayerAtk,
                          attackerRef: isPlayerAtk ? this : null
                      });
                      try { playSound('hit'); } catch (e) {}
                      try {
                          if (typeof createHarvestEffect === 'function') createHarvestEffect(hits[i].point);
                      } catch (e) {}
                      hitSomething = true;
                      break;
                  }
              }
          }

          // Shared forgiveness (player + NPC) — short band needs this for feel
          if (!hitSomething && typeof meleeForgivenessHit === 'function') {
              let forgiveTarget = null;
              if (p.aimNpc && p.aimNpc.health > 0) forgiveTarget = p.aimNpc;
              else if (isPlayerAtk) {
                  try {
                      let best = null, bestD = Infinity;
                      if (typeof npcs !== 'undefined' && npcs) {
                          for (let i = 0; i < npcs.length; i++) {
                              const n = npcs[i];
                              if (!n || n.health <= 0 || !n.container) continue;
                              const d = origin.distanceTo(n.container.position);
                              if (d < bestD) { bestD = d; best = n; }
                          }
                      }
                      forgiveTarget = best;
                  } catch (e) {}
              } else if (this.target && this.target.health > 0 && this.target.container) {
                  forgiveTarget = this.target;
              } else if (typeof player !== 'undefined' && player && player.health > 0) {
                  forgiveTarget = player;
              }
              const slack = (p.forgive != null) ? p.forgive
                  : ((typeof this.getFistsStats === 'function') ? this.getFistsStats().forgive : 0.08);
              const forg = meleeForgivenessHit(origin, dir, p.reach, slack, forgiveTarget);
              if (forg) {
                  this._applyStrikeToTarget(forg.target, forg.point, p);
                  hitSomething = true;
              }
          }

          if (!hitSomething && isPlayerAtk) {
              try { playSound('weapon_empty'); } catch (e) {}
          }
          return hitSomething;
      }

      _applyStrikeToTarget(target, hitPoint, p) {
          if (!p || p.cancelled) return false;
          // S1 Strict: if both swinging in clash window, earlier startAt wins
          if (p.fists && target && typeof meleeClashVerdict === 'function') {
              const verdict = meleeClashVerdict(p, target);
              if (verdict === 'lose') {
                  try {
                      if (typeof noteCombatLabClash === 'function') noteCombatLabClash('lose');
                  } catch (e) {}
                  try { playSound('weapon_empty'); } catch (e) {}
                  return false;
              }
              if (verdict === 'win') {
                  try {
                      if (typeof meleeCancelPending === 'function') meleeCancelPending(target, 'clash_lose');
                  } catch (e) {}
                  try {
                      if (typeof noteCombatLabClash === 'function') noteCombatLabClash('win');
                  } catch (e) {}
              }
          }
          const hitY = hitPoint ? hitPoint.y : null;
          let finalDmg = p.damage;
          let zone = null;
          try {
              if (hitY != null && typeof scaleDamageByHit === 'function') {
                  const scaled = scaleDamageByHit(p.damage, target, hitY);
                  finalDmg = scaled.damage;
                  zone = scaled.zone;
              }
          } catch (e) {}
          try {
              if (typeof target.takeDamage === 'function') {
                  target.takeDamage(finalDmg, {
                      zone: zone,
                      hitY: hitY,
                      preScaled: true,
                      heavy: zone === 'head' || finalDmg >= 18,
                      stagger: p.stagger,
                      from: this.container ? this.container.position : null,
                      fromNpc: (this instanceof NPC) ? this : null
                  });
              }
          } catch (e) {}
          try {
              if (hitPoint) {
                  const isRobotTgt = !!(target && (target instanceof NPC || (target.isHostile != null && !target.camera)));
                  if (isRobotTgt && typeof playVfxHitRobot === 'function') playVfxHitRobot(hitPoint);
                  else if (typeof playVfxHitFlesh === 'function') playVfxHitFlesh(hitPoint);
                  else if (typeof createHarvestEffect === 'function') createHarvestEffect(hitPoint);
              }
          } catch (e) {}
          try {
              if (hitPoint) playSoundAt('flesh_hit', hitPoint, { gain: 0.95, maxDist: 30 });
              else playSound('hit');
          } catch (e) {}
          try {
              if (this.camera && typeof noteCombatLabMeleeHit === 'function') {
                  noteCombatLabMeleeHit({ zone: zone, damage: finalDmg, tool: p.tool, hand: p.hand });
              }
          } catch (e) {}
      }

      update(delta, collidables) {
          if (isGamePaused) return;

          try { this.syncFistsGuardGate(); } catch (e) {}
          if (this._strikeCooldown > 0) this._strikeCooldown = Math.max(0, this._strikeCooldown - delta);
          if (this._guardAiT > 0) this._guardAiT = Math.max(0, this._guardAiT - delta);
          if (this._noiseT > 0) this._noiseT = Math.max(0, this._noiseT - delta);
          try { this.resolveMeleeSwing(); } catch (e) {}
          
          this._previousPosition.copy(this.container.position);
          const wasOnGround = this.isOnGround;

          // Store movement delta for collision response
          this.checkGround(collidables);
          this.processMovement(delta, collidables);

          // Aguante: sprint + fists guard drain; regen after rest delay.
          let staminaBusy = false;
          if (this.isSprinting && this.isOnGround && !this.staminaExhausted && this.stamina > 0) {
              this.stamina = Math.max(0, this.stamina - this.staminaSprintDrain * delta);
              staminaBusy = true;
              if (this.stamina <= 0.5) {
                  this.stamina = 0;
                  this.staminaExhausted = true;
                  this.isSprinting = false;
                  this.flashStaminaOverlay(0.55);
                  try { if (typeof lvToast === 'function') lvToast('Sin aguante: caminá un poco para recuperarlo'); } catch (e) {}
              }
          }
          // Sprint sostenido sin recurso: pulso throttleado 1/s (demanda sin reserva).
          if (this.camera && this.isSprinting && (this.stamina || 0) <= 0.5) {
              this.flashStaminaOverlay(0.35, 900);
          }
          // S1 Soft: holding guard drains Aguante (lab fists)
          if (this.isGuarding && typeof this.usesFistsCombat === 'function' && this.usesFistsCombat()) {
              const fs = this.getFistsStats();
              const drain = fs.guardDrainPerSec != null ? fs.guardDrainPerSec : 12;
              this.stamina = Math.max(0, (this.stamina || 0) - drain * delta);
              staminaBusy = true;
              if (this.stamina <= 0.5) {
                  this.stamina = 0;
                  this.staminaExhausted = true;
                  this.setGuard(false);
              }
          }
          if (staminaBusy) {
              this._staminaRestTimer = 0;
          } else {
              this._staminaRestTimer = (this._staminaRestTimer || 0) + delta;
              if (this._staminaRestTimer >= this.staminaRegenDelay) {
                  this.stamina = Math.min(this.maxStamina, this.stamina + this.staminaRegen * delta);
              }
          }
          if (this.staminaExhausted && this.stamina >= this.staminaExhaustRecover) {
              this.staminaExhausted = false;
          }
          this.energy = Math.min(100, this.energy + delta * 2);

          // Update coyote time
          if (this.isOnGround) {
              this.coyoteTime = this.coyoteTimeMax;
          } else if (wasOnGround) {
              // Just left the ground, start coyote time
              this.coyoteTime = this.coyoteTimeMax;
          } else {
              this.coyoteTime = Math.max(0, this.coyoteTime - delta);
          }
          
          if (this.jumpGraceTimer > 0) {
            this.jumpGraceTimer -= delta;
          }

          // Calculate actual movement after physics
          this._movementDelta.copy(this.container.position).sub(this._previousPosition);
          
          this.updateColliderBox();
      }
      processMovement(delta, collidables) {
          // Calculate movement direction
          const moveForward = this.input.backward - this.input.forward;
          const moveLeft = this.input.right - this.input.left;
          const wishDirection = this._wishDir.set(moveLeft, 0, moveForward);
          if (wishDirection.lengthSq() > 1e-8) wishDirection.normalize();
          else wishDirection.set(0, 0, 0);

          // Apply player rotation to movement direction
          this._moveEuler.set(0, this.container.rotation.y, 0, 'YXZ');
          const moveDirection = wishDirection.applyEuler(this._moveEuler);

          // Apply movement speed with sprint / crouch modifiers
          let currentSpeed = this.config.speed;
          if (this.crouched) {
              currentSpeed *= (this.config.crouchSpeedFactor != null) ? this.config.crouchSpeedFactor : 0.5;
          } else if (this.isSprinting && this.isOnGround && this.stamina > 0) {
              currentSpeed *= this.config.sprintMultiplier;
          }

          // Calculate target velocity and apply acceleration
          const targetVelocityXZ = moveDirection.multiplyScalar(currentSpeed);
          const accelerationFactor = (this.isOnGround ? 
              this.config.acceleration : 
              this.config.acceleration * this.config.airControl) * delta;

          this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVelocityXZ.x, accelerationFactor);
          this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVelocityXZ.z, accelerationFactor);

          // Apply friction when grounded and not moving
          if (this.isOnGround && moveForward === 0 && moveLeft === 0) {
              this.velocity.x *= Math.pow(this.config.friction, delta * 10);
              this.velocity.z *= Math.pow(this.config.friction, delta * 10);
          }

          // Apply gravity only when airborne
          if (!this.isOnGround) {
            this.velocity.y += this.gravity * delta;
            // Air resistance
            this.velocity.x *= Math.pow(0.98, delta * 60);
            this.velocity.z *= Math.pow(0.98, delta * 60);
          } else if (this.isOnGround) {
              // Soft velocity reset with damping when grounded
              this.velocity.y = 0; // Increased damping from 0.7
          }

          // Calculate movement delta and handle collisions
          const moveDelta = this._moveDelta.copy(this.velocity).multiplyScalar(delta);
          
          // Attempt step climbing before main collision resolution (player only)
          if (this.camera && this.isOnGround) {
              if (this.handleStepClimbing(collidables, moveDelta, delta)) {
                  // If step climbing succeeded, skip the rest of movement processing
                  this.updateColliderBox();
                  return;
              }
          }

          // Resolve all collisions — substeps cortos anti-tunneling:
          // a 60fps el sprint ya avanza ~0.19m/frame y las paredes finas
          // miden 0.15–0.25m; sin substeps el resolver sólo ve el final
          // del paso y puede saltear el muro entero. Tope de 0.12m/substep.
          const _moveLen = Math.hypot(moveDelta.x, moveDelta.z);
          const _steps = Math.max(1, Math.min(6, Math.ceil(_moveLen / 0.12)));
          if (_steps === 1) {
              this.resolveCollisions(collidables, moveDelta);
          } else {
              if (!this._subDelta) this._subDelta = new THREE.Vector3();
              this._subDelta.copy(moveDelta).multiplyScalar(1 / _steps);
              for (let _si = 0; _si < _steps; _si++) {
                  this.resolveCollisions(collidables, this._subDelta);
                  if (isGamePaused) break;
              }
          }
      }

      resolveCollisions(collidables, moveDelta) {
        const originalPos = this._origPos.copy(this.container.position);
        const targetPos   = this._targetPos.copy(originalPos).add(moveDelta);
        // PR3: remote player capsules (pose-interpolated) — soft P–P collision, 0 extra bytes.
        const remotesList = (typeof remoteColliders !== 'undefined' && remoteColliders)
          ? remoteColliders
          : [];
        // Avoid allocating a giant concat when placedBlocks empty (common in playground)
        let objects = collidables;
        const hasBlocks = (typeof placedBlocks !== 'undefined' && placedBlocks && placedBlocks.length);
        const hasRemotes = remotesList && remotesList.length;
        if (hasBlocks || hasRemotes) {
          objects = collidables.slice();
          if (hasBlocks) for (let bi = 0; bi < placedBlocks.length; bi++) objects.push(placedBlocks[bi]);
          if (hasRemotes) for (let ri = 0; ri < remotesList.length; ri++) objects.push(remotesList[ri]);
        }

        // Temps for collision math (instance-owned)
        const penetration = this._pen;
        const normal      = this._colNormal;
        const centerA     = this._centerA;
        const centerB     = this._centerB;
        penetration.set(0, 0, 0);
        normal.set(0, 0, 0);

        let yCollisionResolved = false;
        let collided            = false;

        // Move to target and update our bounding box
        this.container.position.copy(targetPos);
        this.updateColliderBox();

        // NPCs: fewer iterations + distance cull (many NPCs × props was melting frames)
        const isNpc = !this.camera;
        const maxIterations = isNpc ? 3 : 5;
        const cullR = isNpc ? 3.8 : 8;
        const cullR2 = cullR * cullR;
        const cx = this.container.position.x;
        const cz = this.container.position.z;
        let i;
        for (i = 0; i < maxIterations; i++) {
          let anyCorrection = false;

          for (let oi = 0; oi < objects.length; oi++) {
            const obj = objects[oi];
            // — skip non‐collidables —
            // Ghost proxies (gov/LOOK collideMesh): child still has parent, but
            // the root was scene.remove'd — AABB stale en capital/plaza.
            if (obj && obj.userData && (obj.userData.govCollider || obj.userData.lookCollider)) {
              let asc = obj;
              let underScene = false;
              while (asc) {
                if (typeof scene !== 'undefined' && asc === scene) { underScene = true; break; }
                asc = asc.parent;
              }
              if (!underScene) continue;
            }
            if (
              !obj ||
              !obj.visible ||
              obj === this.collider ||
              obj === this.colliderBoxHelper ||
              obj === this.mesh ||
              obj.isBullet
            ) continue;
            if (obj.userData && obj.userData.noCollide) continue;

            // Cheap XZ cull before AABB fetch / setFromObject.
            // NEVER center-cull isStatic / worldBoundingBox (arena walls are 50–100 m long —
            // their mesh.position is the segment center, so NPCs near a corner skipped the
            // wall entirely and walked straight through).
            const skipCenterCull = !!(obj.isStatic ||
              (obj.userData && obj.userData.worldBoundingBox));
            if (!skipCenterCull && (isNpc || cullR < 8)) {
              let ox = null;
              let oz = null;
              // Hijos lookCollider/govCollider: position es local — usar mundo.
              if (obj.userData && (obj.userData.lookCollider || obj.userData.govCollider) &&
                  typeof obj.getWorldPosition === 'function') {
                if (!this._cullWorldPos) this._cullWorldPos = new THREE.Vector3();
                obj.getWorldPosition(this._cullWorldPos);
                ox = this._cullWorldPos.x;
                oz = this._cullWorldPos.z;
              } else if (obj.position) {
                ox = obj.position.x;
                oz = obj.position.z;
              }
              if (ox != null) {
                const dx = ox - cx;
                const dz = oz - cz;
                if (dx * dx + dz * dz > cullR2) continue;
              }
            }

            const objBox = this.getObjectBoundingBox(obj);
            if (!objBox || !this.colliderBox.intersectsBox(objBox)) continue;

            // — handle collectibles immediately —
            if (obj.isCollectible && obj.inContact && !obj.userData.collected) {
              // Recursos sueltos: solo el jugador (con cámara) los junta;
              // un NPC que pase por arriba no debe quitárselos del piso.
              if (obj.userData.looseResource && !this.camera) continue;
              this.handleCollectible(obj);
              continue;
            }

            // — oriented box (OBB): SAT contra la caja del jugador —
            // La AABB mundo de un prop rotado se infla (esquinas vacías que
            // frenan al jugador en el aire). Con ejes orientados guardados
            // en userData (obbCenter/obbAxes/obbHalf) se resuelve por el eje
            // de penetración mínima real prop↔jugador: el sólido sigue la
            // dirección/forma del prop. La AABB cacheada queda sólo como
            // broadphase (intersectsBox de arriba).
            if (obj.userData && obj.userData.obb && obj.userData.obbCenter &&
                obj.userData.obbAxes && obj.userData.obbHalf) {
              if (!this._obbX) {
                this._obbX = new THREE.Vector3(1, 0, 0);
                this._obbY = new THREE.Vector3(0, 1, 0);
                this._obbZ = new THREE.Vector3(0, 0, 1);
                this._obbP = new THREE.Vector3();
                this._obbD = new THREE.Vector3();
                this._obbHalfP = new THREE.Vector3();
              }
              const _ax = obj.userData.obbAxes;
              const _hf = obj.userData.obbHalf;
              this.colliderBox.getCenter(this._obbP);
              this.colliderBox.getSize(this._obbHalfP).multiplyScalar(0.5);
              this._obbD.copy(this._obbP).sub(obj.userData.obbCenter);
              let _minOv = Infinity, _minAxis = null, _minSign = 1, _separated = false;
              const _testAxis = (a) => {
                const d = this._obbD.dot(a);
                const rP = this._obbHalfP.x * Math.abs(a.x) +
                           this._obbHalfP.y * Math.abs(a.y) +
                           this._obbHalfP.z * Math.abs(a.z);
                const rO = _hf[0] * Math.abs(_ax[0].dot(a)) +
                           _hf[1] * Math.abs(_ax[1].dot(a)) +
                           _hf[2] * Math.abs(_ax[2].dot(a));
                const ov = rP + rO - Math.abs(d);
                if (ov <= 0) { _separated = true; return; }
                if (ov < _minOv) { _minOv = ov; _minAxis = a; _minSign = d >= 0 ? 1 : -1; }
              };
              _testAxis(this._obbX); _testAxis(this._obbY); _testAxis(this._obbZ);
              _testAxis(_ax[0]); _testAxis(_ax[1]); _testAxis(_ax[2]);
              if (_separated) continue;
              penetration.copy(_minAxis).multiplyScalar((_minOv + this.config.collisionEpsilon) * _minSign);
              this.container.position.add(penetration);
              normal.copy(penetration).normalize();
              const velAlongNormal = this.velocity.dot(normal);
              if (velAlongNormal < 0) {
                this.velocity.addScaledVector(normal, -velAlongNormal * 1.01);
              }
              this.updateColliderBox();
              collided = true;
              anyCorrection = true;
              penetration.set(0, 0, 0);
              continue;
            }

            // — compute axis overlaps —
            const overlapX =
              Math.min(this.colliderBox.max.x, objBox.max.x) -
              Math.max(this.colliderBox.min.x, objBox.min.x);
            const overlapY =
              Math.min(this.colliderBox.max.y, objBox.max.y) -
              Math.max(this.colliderBox.min.y, objBox.min.y);
            const overlapZ =
              Math.min(this.colliderBox.max.z, objBox.max.z) -
              Math.max(this.colliderBox.min.z, objBox.min.z);

            if (overlapX <= 0 || overlapY <= 0 || overlapZ <= 0) continue;

            // — pick the smallest overlap axis —
            let axis       = 'x';
            let minOverlap = overlapX;
            if (overlapY < minOverlap) { axis = 'y'; minOverlap = overlapY; }
            if (overlapZ < minOverlap) { axis = 'z'; minOverlap = overlapZ; }

            // Preferencia por eje de entrada (posición previa, pre-move):
            // si antes del paso ya estaba separado en un eje, la colisión
            // entró por ese eje. Sin esto, el MTV puro en esquinas/canjes
            // de overlap mínimo empuja por el eje equivocado (subir a un
            // muro/pared lateral, o bajar a través del piso de un bloque).
            {
              const _r = this.radius || 0.4;
              const _hh = this.halfHeight || 0.9;
              const _pe = this.config.collisionEpsilon || 0.01;
              const _poX = Math.min(originalPos.x + _r + _pe, objBox.max.x) - Math.max(originalPos.x - _r - _pe, objBox.min.x);
              const _poY = Math.min(originalPos.y + _hh + _pe, objBox.max.y) - Math.max(originalPos.y - _hh - _pe, objBox.min.y);
              const _poZ = Math.min(originalPos.z + _r + _pe, objBox.max.z) - Math.max(originalPos.z - _r - _pe, objBox.min.z);
              let _bestPrev = -Infinity; // sólo ejes separados antes (_po <= 0)
              let _entryAxis = null;
              if (_poX <= 0 && _poX > _bestPrev) { _bestPrev = _poX; _entryAxis = 'x'; }
              if (_poY <= 0 && (_entryAxis === null || _poY > _bestPrev)) { _bestPrev = _poY; _entryAxis = 'y'; }
              if (_poZ <= 0 && (_entryAxis === null || _poZ > _bestPrev)) { _bestPrev = _poZ; _entryAxis = 'z'; }
              if (_entryAxis) {
                axis = _entryAxis;
                minOverlap = _entryAxis === 'x' ? overlapX : (_entryAxis === 'y' ? overlapY : overlapZ);
              }
            }

            // — special‐case ground (& buildable‐top) collisions —
            // (antes: `_lastPenetrationDepth` — variable jamás asignada en
            // todo el código, la rama nunca corría). Ahora: sólo si los
            // pies venían por encima del tope (caída / apoyo), no de costado.
            const _prevFeetY = originalPos.y - (this.halfHeight || 0.9);
            const _wasAboveTop = _prevFeetY >= objBox.max.y - this.config.maxStepHeight - this.config.collisionEpsilon;
            if (
              axis === 'y' &&
              (obj === groundMesh || obj.userData?.allowBuildingOnTop) &&
              _wasAboveTop
            ) {
              const penetrationDepth = this.colliderBox.min.y - objBox.max.y;
              if (penetrationDepth < 0) {
                // lift up out of ground
                this.container.position.y -= penetrationDepth;
                this.velocity.y = 0;
                this.isOnGround = true;
                yCollisionResolved = true;
                anyCorrection = true;
              }
            }
            else {
              // — standard collision: compute penetration vector —
              this.colliderBox.getCenter(centerA);
              objBox.getCenter(centerB);
              const direction = centerA[axis] < centerB[axis] ? -1 : 1;
              penetration[axis] = (minOverlap + this.config.collisionEpsilon) * direction;
              anyCorrection = true;
            }

            // — if we’ve got any penetration, apply it and slide our velocity —
            if (penetration.lengthSq() > 0) {
              this.container.position.add(penetration);
              normal.copy(penetration).normalize();

              const velAlongNormal = this.velocity.dot(normal);
              if (velAlongNormal < 0) {
                // reflect away from surface, with slight overcorrection factor
                this.velocity.addScaledVector(normal, -velAlongNormal * 1.01);
                // ensure we don’t “sink” into ground again
                if (axis === 'y' && this.isOnGround) {
                  this.velocity.y = 0;
                }
              }

              this.updateColliderBox();
              collided = true;
              penetration.set(0, 0, 0);
            }
      
          } // end for obj

          if (!anyCorrection) break;
        }

        const hitMax = i >= maxIterations;

        // ensure ground‐state is correct if we never hit Y collision above
        if (!yCollisionResolved) {
          this.checkGround(collidables);
        }

        // fallback to original pos if we got stuck (no console spam — kills perf with many NPCs)
        if (collided && hitMax) {
          // soft slide already applied; leave position
        }

        // finally, snap to ground if we’re on it (player only — NPCs skip recursive snap rays)
        if (this.isOnGround && this.camera) {
          this.snapToGround(collidables);
        }
      }

      snapToGround(collidables) {
          if (this.isClimbing) return; // Add this line at the top
          if (!this.camera) return; // NPCs: no snap rays (AABB resolve + cheap checkGround)

          const snapRayOrigin = this._groundRayOrigin.copy(this.container.position);
          snapRayOrigin.y -= (this.halfHeight - 0.05);
          
          if (!this._snapRay) this._snapRay = new THREE.Raycaster();
          this._snapRay.set(snapRayOrigin, this._groundDown);
          this._snapRay.near = 0;
          this._snapRay.far = 0.5;

          // Reuse obstacle buffer — avoid spread+filter alloc every snap
          const snapTargets = this._losObstacles;
          snapTargets.length = 0;
          if (groundMesh && groundMesh.visible !== false) snapTargets.push(groundMesh);
          if (typeof placedBlocks !== 'undefined' && placedBlocks) {
            for (let si = 0; si < placedBlocks.length; si++) {
              const b = placedBlocks[si];
              if (b && b.visible) snapTargets.push(b);
            }
          }
          const hits = this._snapRay.intersectObjects(snapTargets, true);

          let closestHit = null;
          let minDistance = Infinity;

          for (const hit of hits) {
              if (hit.object === this.collider || !hit.face || 
                  hit.face.normal.y <= Math.cos(this.config.maxSlopeAngle)) {
                  continue;
              }
              
              const distance = hit.distance;
              if (distance < minDistance) {
                  minDistance = distance;
                  closestHit = hit;
              }
          }

          if (closestHit) {
              const newY = closestHit.point.y + this.halfHeight + 0.05;
              // Use lerp with tighter factor (0.4) for quicker snapping
              this.container.position.y = THREE.MathUtils.lerp(
                  this.container.position.y,
                  newY,
                  0.2
              );
              this.velocity.y = 0;
          }
      }

      getObjectBoundingBox(object) {
          // Early return for invalid objects
          if (!object) return null;
          if (object.userData && object.userData.noCollide) return null;

          // Character proxies: use live colliderBox (no npcs.find, no recompute)
          const parentCh = object.userData && object.userData.parentCharacter;
          if (parentCh && parentCh.colliderBox && !parentCh.colliderBox.isEmpty()) {
              return parentCh.colliderBox;
          }

          // Precomputed static AABB (totems, nodes, props) — never setFromObject per frame
          if (object.userData && object.userData.worldBoundingBox &&
              object.userData.worldBoundingBox.isEmpty &&
              object.userData.worldBoundingBox.isEmpty() === false) {
              return object.userData.worldBoundingBox;
          }
          if (object.isStatic && object.userData && object.userData.worldBoundingBox &&
              object.userData.worldBoundingBox.isEmpty() === false) {
              return object.userData.worldBoundingBox;
          }

          // Remote coop avatars: capsule ≈ r 0.4 (NET_REMOTE_COLLIDER_R)
          if (object.userData && object.userData.isRemotePlayer && object.geometry) {
              if (!this._tempBox) this._tempBox = new THREE.Box3();
              object.updateMatrixWorld(true);
              const box = this._tempBox.setFromObject(object, true);
              try { box.expandByScalar(-0.05); } catch (e) {}
              return box;
          }

          // Dynamic meshes without cache — last resort (expensive)
          if (object.geometry) {
              if (!this._tempBox) this._tempBox = new THREE.Box3();
              object.updateMatrixWorld(true);
              return this._tempBox.setFromObject(object, true);
          }

          // Solid groups: cache worldBoundingBox once, then reuse
          if (object.isGroup && (object.userData?.solid || (object.isCollectible && object.inContact))) {
              if (object.userData.worldBoundingBox && object.userData.worldBoundingBox.isEmpty() === false) {
                  return object.userData.worldBoundingBox;
              }
              try {
                  object.updateMatrixWorld(true);
                  object.userData.worldBoundingBox = new THREE.Box3().setFromObject(object, true);
                  return object.userData.worldBoundingBox;
              } catch (e) {
                  return null;
              }
          }

          return null;
      }

      checkGround(collidables) {
           if (this.jumpGraceTimer > 0) {
            this.isOnGround = false; // force airborne during jump grace
            return false;
          }

          const rayOrigin = this._groundRayOrigin.copy(this.container.position);
          rayOrigin.y -= (this.halfHeight - 0.05);
          const maxDist = this.halfHeight + this.config.groundCheckDistance;
          const isNpc = !this.camera;

          let anyGroundHit = false;
          let closestHitDistance = Infinity;
          let closestHitPoint = null;

          // NPCs: single center ray vs groundMesh only (full-scene recursive rays ×9 melted FPS post-T5).
          // Props are handled by resolveCollisions AABB; playground NPCs walk the planet ground.
          if (isNpc) {
              this.downRaycaster.near = 0;
              this.downRaycaster.far = maxDist;
              this.downRaycaster.set(rayOrigin, this._groundDown);
              const targets = (groundMesh) ? [groundMesh] : [];
              let hits = [];
              try { hits = this.downRaycaster.intersectObjects(targets, false); } catch (e) { hits = []; }
              for (let hi = 0; hi < hits.length; hi++) {
                  const hit = hits[hi];
                  if (!hit.face || hit.face.normal.y <= 0.1) continue;
                  anyGroundHit = true;
                  if (hit.distance < closestHitDistance) {
                      closestHitDistance = hit.distance;
                      closestHitPoint = hit.point;
                  }
                  break;
              }
          } else {
              // Player: center + forward-down vs ground + world props
              this._groundFwdDir.copy(this.direction).normalize().multiplyScalar(0.3).add(this._groundDown);
              const rayDirections = [this._groundDown, this._groundFwdDir];
              const groundTargets = this._losObstacles;
              groundTargets.length = 0;
              if (groundMesh) groundTargets.push(groundMesh);
              const colList = (typeof collidableObjects !== 'undefined' && collidableObjects) ? collidableObjects : (collidables || []);
              for (let ci = 0; ci < colList.length; ci++) {
                  if (colList[ci]) groundTargets.push(colList[ci]);
              }
              if (typeof placedBlocks !== 'undefined' && placedBlocks) {
                  for (let bi = 0; bi < placedBlocks.length; bi++) {
                      if (placedBlocks[bi]) groundTargets.push(placedBlocks[bi]);
                  }
              }
              this.downRaycaster.near = 0;
              this.downRaycaster.far = maxDist;
              for (let di = 0; di < rayDirections.length; di++) {
                  const dir = rayDirections[di];
                  this.downRaycaster.set(rayOrigin, dir);
                  let hits = [];
                  try { hits = this.downRaycaster.intersectObjects(groundTargets, true); } catch (e) { hits = []; }
                  for (let hi = 0; hi < hits.length; hi++) {
                      const hit = hits[hi];
                      if (!hit.face || hit.face.normal.y <= 0.1) continue;
                      anyGroundHit = true;
                      if (hit.distance < closestHitDistance) {
                          closestHitDistance = hit.distance;
                          closestHitPoint = hit.point;
                      }
                      break;
                  }
              }
          }
          
          // Only adjust position if significantly above ground
          if (anyGroundHit && closestHitPoint) {
              const feetY = this.container.position.y - this.halfHeight;
              const distanceToGround = feetY - closestHitPoint.y;
              
              if (distanceToGround > 0.02) { // Increased from 0.01
                  this.container.position.y -= distanceToGround - 0.05; // Small buffer
                  this.onLand(closestHitPoint.y); // Pass actual ground height
              }
          }

          if (debugMode && closestHitPoint && !isGamePaused) {
            if (!this._groundMarker) {
              const geo = new THREE.SphereGeometry(0.05, 8, 6);
              const mat = basicMaterialFromToken('accent-red');
              this._groundMarker = new THREE.Mesh(geo, mat);
              this.scene.add(this._groundMarker);
            }
            this._groundMarker.position.copy(closestHitPoint);
          }

          if (debugMode && !isGamePaused) {
            console.log("groundMesh=", groundMesh);
            console.log(
              `ground? ${anyGroundHit} | dist=${closestHitDistance.toFixed(3)}m | velY=${this.velocity.y.toFixed(3)}`
            );
          }
          
          this.isOnGround = anyGroundHit;
          return this.isOnGround;
      }
      onLand(groundHeight) {
          this.isOnGround = true;
          this.canJump = true;
          this.jumpCooldown = 0;
      }

      handleCollisions(collidables, axis) {
        const epsilon = this.config.collisionEpsilon;
        const characterBox = this.colliderBox;

        if (!this.collider || characterBox.isEmpty()) {
          console.warn("Character collider box invalid in handleCollisions");
          return false;
        }

        let collisionOccurred = false;
        const ground = typeof groundMesh !== 'undefined' ? groundMesh : null;
        const tempPenetration = new THREE.Vector3();
        const tempCenterChar = new THREE.Vector3();
        const tempCenterObj = new THREE.Vector3();

        for (const object of collidables) {
          if (
            !object || 
            !object.visible || 
            object === this.collider || 
            object === ground || 
            object === this.colliderBoxHelper || 
            object.isBullet
          ) continue;

          let objectBox = null;

          if (object.userData?.parentCharacter instanceof NPC) {
            const npc = npcs.find(n => n.mesh === object);
            if (npc?.colliderBox) {
              npc.updateColliderBox();
              objectBox = npc.colliderBox;
            } else {
              continue;
            }
          } 
          else if (object.isStatic && object.userData.worldBoundingBox && !object.userData.worldBoundingBox.isEmpty()) {
            objectBox = object.userData.worldBoundingBox;
          } 
          else if (placedBlocks.includes(object) && object.geometry) {
            object.updateMatrixWorld(true);
            objectBox = new THREE.Box3().setFromObject(object, true);
          } 
          else if (object.geometry) {
            object.updateMatrixWorld(true);
            objectBox = new THREE.Box3().setFromObject(object, true);
          }

          if (!objectBox || objectBox.isEmpty()) continue;
          if (!characterBox.intersectsBox(objectBox)) continue;

          // Collectibles handling
          if (object.isCollectible && !object.userData.collected) {
            this.handleCollectible(object);
            continue;
          }

          // --- Physical collision resolution ---
          collisionOccurred = true;
          characterBox.getCenter(tempCenterChar);
          objectBox.getCenter(tempCenterObj);
          tempPenetration.set(0, 0, 0);

          if (axis === 'x') {
            const overlap = Math.min(characterBox.max.x, objectBox.max.x) - Math.max(characterBox.min.x, objectBox.min.x);
            tempPenetration.x = (tempCenterChar.x < tempCenterObj.x ? -1 : 1) * (overlap + epsilon);
            this.container.position.x -= tempPenetration.x;
            this.velocity.x = 0;
            this.updateColliderBox();
          } 
          else if (axis === 'z') {
            const overlap = Math.min(characterBox.max.z, objectBox.max.z) - Math.max(characterBox.min.z, objectBox.min.z);
            tempPenetration.z = (tempCenterChar.z < tempCenterObj.z ? -1 : 1) * (overlap + epsilon);
            this.container.position.z -= tempPenetration.z;
            this.velocity.z = 0;
            this.updateColliderBox();
          } 
          else if (axis === 'y') {
            const overlap = Math.min(characterBox.max.y, objectBox.max.y) - Math.max(characterBox.min.y, objectBox.min.y);
            if (overlap < epsilon) continue; // Ignore tiny overlaps

            if (this.velocity.y < 0 && characterBox.min.y < objectBox.max.y && tempCenterChar.y > tempCenterObj.y) {
              // Falling down onto object
              tempPenetration.y = overlap + epsilon;
              this.container.position.y += tempPenetration.y;
              this.velocity.y = 0;
              this.isOnGround = true;
              this.onLand();
              this.updateColliderBox();
            } 
            else if (this.velocity.y > 0 && characterBox.max.y > objectBox.min.y && tempCenterChar.y < tempCenterObj.y) {
              // Jumping up into object
              tempPenetration.y = -(overlap + epsilon);
              this.container.position.y += tempPenetration.y;
              this.velocity.y = 0;
              this.updateColliderBox();
            }
          }
        }

        return collisionOccurred;
      }
      handleStepClimbing(collidables, moveDelta, delta) {
        if (!this.isOnGround) return false;
        // NPCs: skip step-climb raycasts (2× recursive intersectObjects per call × many NPCs = freeze).
        // They slide via resolveCollisions + smartAvoidance AABB steer instead.
        if (!this.camera) return false;
        if (!moveDelta || (moveDelta.x === 0 && moveDelta.z === 0)) return false;

        // 1) Use your configured max step & detection range
        const stepHeight    = this.config.maxStepHeight;    // e.g. 0.5
        const forwardDist   = this.config.stepForwardCheck; // e.g. 0.2

        // 2) Ray from your feet forward
        const origin = this.container.position.clone();
        origin.y   -= this.halfHeight - 0.1;

        const moveDir = new THREE.Vector3(moveDelta.x, 0, moveDelta.z);
        if (moveDir.lengthSq() < 1e-8) return false;
        moveDir.normalize();
        const footRay = new THREE.Raycaster(origin, moveDir, 0, forwardDist);
        const stepTargets = (typeof placedBlocks !== 'undefined' && placedBlocks && placedBlocks.length)
          ? collidables.concat(placedBlocks) : collidables;
        const hits = footRay.intersectObjects(stepTargets, true);

        const stepHit = hits.find(hit => {
          if (!hit.face || Math.abs(hit.face.normal.y) > 0.1) return false;
          const heightDiff = hit.point.y - origin.y;
          return heightDiff > 0 && heightDiff <= stepHeight;
        });
        if (!stepHit) {
          this.isClimbing = false;
          return false;
        }

        // 3) Cast down from top of that step to find a flat surface
        const topOrigin = stepHit.point.clone();
        topOrigin.y   += stepHeight + 0.01;
        const topRay   = new THREE.Raycaster(topOrigin, new THREE.Vector3(0, -1, 0), 0, stepHeight + 0.05);
        const topHits  = topRay.intersectObjects(stepTargets, true);
        const topFace  = topHits.find(h => h.face && h.face.normal.y > 0.8);
        if (!topFace) {
          this.isClimbing = false;
          return false;
        }

        // 4) Smoothly interpolate up to the new Y
        const targetY      = topFace.point.y + this.halfHeight;
        const climbFactor  = this.config.stepClimbSpeed * delta; // e.g. 5 units/sec
        const newY         = THREE.MathUtils.lerp(this.container.position.y, targetY, climbFactor);
        this.container.position.y = newY;
        
        // 5) Maintain horizontal momentum
        this.velocity.x *= this.config.horizontalStepBoost;
        this.velocity.z *= this.config.horizontalStepBoost;

        this.updateColliderBox();
        this.isClimbing = Math.abs(targetY - newY) > 0.01;
        return this.isClimbing;
      }
      handleCollectible(collectible) {
          if (collectible.userData.collected) return;
          collectible.userData.collected = true;
          
          // Remove from scene
          this.scene.remove(collectible);
          const index = collidableObjects.indexOf(collectible);
          if (index > -1) collidableObjects.splice(index, 1);
          
          console.log("Character handleCollectible(collectible) ",collectible);

          // Handle different collectible types
          switch(collectible.type) {
              case 'food':
                  this.health = Math.min(100, this.health + (collectible.userData.healAmount || 20));
                  playSound('health-regen');
                  this.foodCollected++;
                  break;
                  
              case 'toxin':
                  this.health -= collectible.userData.damageAmount || 30;
                  if (this.health < 0) this.health = 0;
                  playSound('damage-taken');
                  this.toxinsCollected++;
                  break;
                                    
              default:
                  if (collectible.isPickupable) {
                      // NPC try to pick up something
                      console.log("NPC try to pick up something"); 
                  }
          }
          
          this.updateStatsHUD?.();
      }

      applyDamageEffect() {
          // To be implemented fully in Player subclass if needed (e.g., screen flash)
          console.log("Character took damage!");
          // Simple visual feedback: Maybe flash the debug collider red?
          if (this.collider) {
              const originalColor = this.collider.children[0].material.color.clone();
              this.collider.children.forEach(child => child.material.color.setHex(0xff0000));
              setTimeout(() => {
                  if (this.collider) { // Check if collider still exists
                       this.collider.children.forEach(child => child.material.color.copy(originalColor));
                  }
              }, 150);
          }
      }

      // Method to check if placing a block at 'position' would collide with this character
      checkBlockPlacementCollision(position) {
          const testBlockRadius = 0.5; // Half-width of the block
          const testBox = new THREE.Box3(
              new THREE.Vector3(position.x - testBlockRadius, position.y - testBlockRadius, position.z - testBlockRadius),
              new THREE.Vector3(position.x + testBlockRadius, position.y + testBlockRadius, position.z + testBlockRadius)
          );

          // Ensure the character's collider box is up-to-date before checking
          this.updateColliderBox();
          return this.colliderBox.intersectsBox(testBox);
      }
  }

// js/06-entities.js (part 6/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
  // Hits are child meshes: walk up to test if obj belongs to character's body
  function isCharacterPart(obj, character) {
      if (!obj || !character) return false;
      let p = obj;
      while (p) {
          if (p === character.mesh || p === character.container ||
              p === character.collider || p === character.colliderBoxHelper) return true;
          p = p.parent;
      }
      return false;
  }
  const _nearMissCam = new THREE.Vector3();
  const _nearMissClosest = new THREE.Vector3();
  class Bullet {
      constructor(startPosition, direction) {
          // Oleada 5: gold-key + flame emissive (clone — mutates emissive)
          const bulletMat = materialCloneFromToken('gold-key', { metalness: 0.5, roughness: 0.4 });
          bulletMat.emissive.setHex(identityTint('flame', 0xFFA500));
          bulletMat.emissiveIntensity = 1.5;
          this.mesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.05, 8, 4), // Simplified geo
              bulletMat
          );
          this.mesh.position.copy(startPosition);
          this.mesh.isBullet = true; // Flag for collision filtering
          this.direction = direction.clone().normalize();
          this.speed = PLAYER_CONFIG.bulletSpeed;
          this.lifetime = PLAYER_CONFIG.bulletLifetime;
          this.colliderBox = new THREE.Box3().setFromObject(this.mesh);

          this.gravity = 2.0; // Reduced gravity for flatter trajectory
          this.velocity = new THREE.Vector3().copy(this.direction).multiplyScalar(this.speed);
          this.drag = 0.995; // Slightly less drag

          // Ownership: null = player bullet, 'enemy' = NPC bullet
          this.owner = null;
          this.damage = 15;
          this.structureDamage = 15;
          this.shooter = null;
          this.passPlayed = false;
          this.cosmetic = false; // PR5b guest tracer: FX only, no damage

          // Trail + scene + bullets[]: single registration point (shoot()/NPC must not re-add)
          this.trail = this.createTrail();
          scene.add(this.trail);
          scene.add(this.mesh);
          bullets.push(this);
      }

      createTrail() {
          const trailGeometry = new THREE.BufferGeometry();
          // Oleada 5: flame tint for trail line
          const trailMaterial = new THREE.LineBasicMaterial({
              color: identityTint('flame', 0xFFA500),
              transparent: true,
              opacity: 0.6, // Slightly less opaque
              linewidth: 2 // Thicker line if supported
          });

          const positions = new Float32Array(6); // 2 points, 3 coords each
          trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

          const trail = new THREE.Line(trailGeometry, trailMaterial);
          trail.frustumCulled = false; // Always draw trail
          return trail;
      }

      updateTrail() {
          const positions = this.trail.geometry.attributes.position.array;
          const trailLengthFactor = 0.1; // How far back the trail extends

          // End point (current position)
          positions[0] = this.mesh.position.x;
          positions[1] = this.mesh.position.y;
          positions[2] = this.mesh.position.z;

          // Start point (slightly behind based on velocity)
          positions[3] = this.mesh.position.x - this.velocity.x * trailLengthFactor;
          positions[4] = this.mesh.position.y - this.velocity.y * trailLengthFactor;
          positions[5] = this.mesh.position.z - this.velocity.z * trailLengthFactor;

          this.trail.geometry.attributes.position.needsUpdate = true;
          this.trail.geometry.computeBoundingSphere(); // Update bounding sphere for frustum culling (though disabled)
      }

      update(delta, collidables) {
          if (isGamePaused) return;

          const previousPosition = this.mesh.position.clone();

          // Apply gravity
          this.velocity.y -= this.gravity * delta;

          // Apply air resistance (drag)
          this.velocity.multiplyScalar(Math.pow(this.drag, delta * 60)); // Frame-rate independent drag

          // Update position
          this.mesh.position.add(this.velocity.clone().multiplyScalar(delta));
          this.updateTrail();

          this.lifetime -= delta;
          if (this.lifetime <= 0) {
              this.createFadeEffect();
              this.destroy();
              return;
          }

          // --- Collision Check using Raycasting (more accurate for fast bullets) ---
          const moveDistance = previousPosition.distanceTo(this.mesh.position);
          if (moveDistance < 0.01) return; // Skip check if not moved significantly

          const rayDirection = this.velocity.clone().normalize();
          const bulletRay = new THREE.Raycaster(previousPosition, rayDirection, 0, moveDistance);

          const isEnemyBullet = this.owner === 'enemy';
          const objectsToCheck = collidables.filter(obj => {
              if (!obj.visible || obj === groundMesh || obj.isBullet || obj.isSprite) return false;
              if (isEnemyBullet) {
                  // Enemy bullets: never hit the shooter itself
                  return obj !== this.shooter?.collider && obj !== this.shooter?.mesh &&
                         obj !== this.shooter?.colliderBoxHelper;
              }
              // Player bullets: never hit the player
              return obj !== player?.collider && obj !== player?.colliderBoxHelper && obj !== player?.mesh;
          });
          if (isEnemyBullet) {
              // Enemy bullets can hit the player (no friendly fire on NPCs)
              if (player?.collider && !objectsToCheck.includes(player.collider)) objectsToCheck.push(player.collider);
              if (player?.mesh && !objectsToCheck.includes(player.mesh)) objectsToCheck.push(player.mesh);
          } else {
              // Player bullets can hit NPCs' visual meshes
              objectsToCheck.push(...npcs.map(npc => npc.mesh).filter(mesh => mesh));
              // PR5b FF: host player bullets can hit remote capsules
              try {
                  if (!this.cosmetic && typeof ONLINE_CONFIG !== 'undefined' && ONLINE_CONFIG.friendlyFire &&
                      typeof onlineCombatSync === 'function' && onlineCombatSync() &&
                      typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                      typeof remotes !== 'undefined' && remotes) {
                      for (const uid in remotes) {
                          if (remotes[uid] && remotes[uid].mesh) objectsToCheck.push(remotes[uid].mesh);
                      }
                  }
              } catch (e) {}
          }
          // PR5b: enemy bullets on host can hit remotes (damage via hurt)
          try {
              if (isEnemyBullet && !this.cosmetic &&
                  typeof onlineCombatSync === 'function' && onlineCombatSync() &&
                  typeof ONLINE !== 'undefined' && ONLINE.isHost &&
                  typeof remotes !== 'undefined' && remotes) {
                  for (const uid in remotes) {
                      if (remotes[uid] && remotes[uid].mesh) objectsToCheck.push(remotes[uid].mesh);
                  }
              }
          } catch (e) {}
          // Presencia libre (sin coop): meshes de remotos como blanco
        if (!isEnemyBullet && !this.cosmetic) {
            try {
                if (typeof LaGrietaQuadrantPresence !== 'undefined' &&
                    LaGrietaQuadrantPresence.collectHitMeshes) {
                    var pMeshesB = LaGrietaQuadrantPresence.collectHitMeshes();
                    for (var pb2 = 0; pb2 < pMeshesB.length; pb2++) {
                        objectsToCheck.push(pMeshesB[pb2]);
                    }
                }
            } catch (e) {}
        }
        objectsToCheck.push(...placedBlocks);

          const hits = bulletRay.intersectObjects(objectsToCheck, true); // Recursive check

          if (hits.length > 0) {
              for (const hit of hits) {
                  // Hits are sorted by distance; stop past this frame's travel
                  if (hit.distance > moveDistance + 0.1) break; // Add small tolerance
                  // Skip the shooter's own body parts (enemy bullets)
                  if (this.owner === 'enemy' && this.shooter && isCharacterPart(hit.object, this.shooter)) continue;
                  this.handleHit(hit.object, hit.point);
                  this.destroy();
                  return;
              }
          }

          // Update collider box (less critical if using raycasting)
          // this.colliderBox.setFromObject(this.mesh);

          if (this.owner === 'enemy' && !this.passPlayed) this.checkNearMiss(previousPosition);
      }

      checkNearMiss(previousPosition) {
          if (this.passPlayed) return;
          if (typeof player === 'undefined' || !player || !player.camera) return;
          try {
              player.camera.getWorldPosition(_nearMissCam);
              const ax = previousPosition.x, ay = previousPosition.y, az = previousPosition.z;
              const bx = this.mesh.position.x, by = this.mesh.position.y, bz = this.mesh.position.z;
              const abx = bx - ax, aby = by - ay, abz = bz - az;
              const apx = _nearMissCam.x - ax, apy = _nearMissCam.y - ay, apz = _nearMissCam.z - az;
              const lenSq = abx * abx + aby * aby + abz * abz;
              const t = lenSq > 0.000001
                  ? Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq))
                  : 0;
              _nearMissClosest.set(ax + abx * t, ay + aby * t, az + abz * t);
              const dist = _nearMissCam.distanceTo(_nearMissClosest);
              if (dist > 2.5) return;
              const movingToward = this.velocity.x * (_nearMissCam.x - bx)
                  + this.velocity.y * (_nearMissCam.y - by)
                  + this.velocity.z * (_nearMissCam.z - bz);
              if (movingToward >= 0) return;
              this.passPlayed = true;
              const gain = Math.max(0.2, 1 - dist / 2.8);
              playSound('bullet_whiz', {
                  pan: typeof worldPan === 'function' ? worldPan(_nearMissClosest) : 0,
                  gain: gain
              });
          } catch (e) {}
      }

      handleHit(hitObject, hitPosition) {
           console.log("Bullet hit:", hitObject.name, hitObject);

           // Hits are usually child meshes of a group: walk up to find whose body this is
           let hitNPC = null;
           let hitPlayer = false;
           let hitRemoteUid = null;
           let anc = hitObject;
           while (anc) {
               if (anc.userData && anc.userData.parentCharacter instanceof NPC) { hitNPC = anc.userData.parentCharacter; break; }
               if (anc.userData && anc.userData.isRemotePlayer && anc.userData.remoteUid) {
                   hitRemoteUid = anc.userData.remoteUid;
                   break;
               }
               if (typeof player !== 'undefined' && player &&
                   (anc === player.collider || anc === player.container || anc === player.mesh)) { hitPlayer = true; break; }
               anc = anc.parent;
           }

           // PR5b guest cosmetic tracer: sparks only, host owns damage.
           if (this.cosmetic) {
               this.createImpactEffect(hitObject, hitPosition);
               return;
           }

           if (this.owner === 'enemy') {
               if (hitNPC && this.shooter && hitNPC === this.shooter) return; // own body: ignore
               if (hitPlayer) {
                   this.hitPlayer(hitPosition);
                   return;
               }
               if (hitRemoteUid) {
                   this.hitRemotePlayer(hitRemoteUid, hitPosition);
                   return;
               }
               if (hitNPC) {
                   // Capa 0: enemy-faction NPCs take damage; allies / untagged spark only
                   var fightOk = false;
                   try {
                       if (this.shooter && typeof canNpcFightNpc === 'function') {
                           fightOk = !!canNpcFightNpc(this.shooter, hitNPC);
                       } else if (this.shooter && this.shooter.faction && hitNPC.faction &&
                                  this.shooter.faction !== hitNPC.faction) {
                           fightOk = true;
                       }
                   } catch (e) {}
                   if (fightOk) {
                       this.hitNpc(hitNPC, hitPosition);
                   } else {
                       this.createImpactEffect(hitObject, hitPosition);
                   }
                   return;
               }
           } else {
               if (hitNPC) {
                   if (hitNPC.isPuppet) {
                       this.createImpactEffect(hitObject, hitPosition);
                       return;
                   }
                   this.hitNpc(hitNPC, hitPosition);
                   return;
               }
               if (hitRemoteUid) {
                   this.hitRemotePlayer(hitRemoteUid, hitPosition);
                   return;
               }
               if (hitPlayer) {
                   console.log("Bullet hit player (shouldn't happen)");
                   return;
               }
           }
           // Mesa de trabajo: la base también recibe daño
           {
               let bw = hitObject;
               while (bw) {
                   if (bw.userData && bw.userData.benchRef && bw.userData.benchRef.hp > 0) {
                       damageWorkbench(bw.userData.benchRef, this.structureDamage || this.damage || 15);
                       this.createImpactEffect(hitObject, hitPosition);
                       return;
                   }
                   // T1 FactionAnchor (tótem de banda)
                   if (bw.userData && bw.userData.factionAnchorRef && bw.userData.factionAnchorRef.hp > 0) {
                       if (typeof damageFactionAnchor === 'function') {
                           damageFactionAnchor(bw.userData.factionAnchorRef, this.structureDamage || this.damage || 15, {
                                fromNpc: (this.shooter && this.shooter !== player) ? this.shooter : null,
                                fromPlayer: this.owner !== 'enemy',
                                attackerRef: (this.owner !== 'enemy' && typeof player !== 'undefined') ? player : null
                            });
                       }
                       this.createImpactEffect(hitObject, hitPosition);
                       return;
                   }
                   bw = bw.parent;
               }
           }
           // Check if hit a placed block
           if (placedBlocks.includes(hitObject) && hitObject.userData) {
              this.hitBlock(hitObject, hitPosition);
              return;
           }
           // Default impact effect for walls, ground, other objects
           this.createImpactEffect(hitObject, hitPosition);
           return;
      }

      hitPlayer(hitPosition) {
          if (!player || player.health <= 0) return;
          const base = this.damage || 8;
          let dmgAmt = base;
          let zone = null;
          try {
              if (hitPosition && typeof scaleDamageByHit === 'function') {
                  const scaled = scaleDamageByHit(base, player, hitPosition.y);
                  dmgAmt = scaled.damage;
                  zone = scaled.zone;
              }
          } catch (e) {}
          player.health -= dmgAmt;
          if (player.health < 0) player.health = 0;
          try {
              const heavyHit = zone === 'head' || dmgAmt >= 12 ||
                  (player.maxHealth > 0 && player.health <= player.maxHealth * 0.35);
              player.applyDamageEffect({ heavy: heavyHit });
              player.updateStatsHUD();
              if (player.body && typeof player.body.emit === 'function') {
                  if (zone) player.body.emit('hit', zone);
                  player.body.playHit({ heavy: heavyHit });
              }
          } catch (e) {}
          try { playSound('damage-taken'); } catch (e) {}
          try { playSoundAt('flesh_hit', hitPosition, { gain: zone === 'head' ? 1.0 : 0.8, maxDist: 35 }); } catch (e) {}
          this.createBloodEffect(hitPosition);
          if (player.health <= 0) {
              showGameOver();
          }
      }

      hitRemotePlayer(uid, hitPosition) {
          if (!uid) return;
          try {
              const isCoopRemote = (typeof remotes !== 'undefined' &&
                  remotes && remotes[uid]);
              if (!isCoopRemote && this.owner !== 'enemy' &&
                  typeof LaGrietaQuadrantPresence !== 'undefined' &&
                  LaGrietaQuadrantPresence.reportHit) {
                  LaGrietaQuadrantPresence.reportHit(
                      uid, 'shot', 'pistol', this.damage || 15, 0);
              }
          } catch (e) {}
          try {
              if (typeof onlineHostDamagePlayer === 'function' &&
                  typeof ONLINE !== 'undefined' && ONLINE.isHost) {
                  const src = (this.owner === 'enemy' && this.shooter && this.shooter.eid)
                      ? ('npc:' + this.shooter.eid)
                      : (function () {
                          try {
                              const me = (typeof onlineUser === 'function') ? onlineUser() : null;
                              return me ? ('player:' + me.uid) : 'env';
                          } catch (e) { return 'env'; }
                      })();
                  onlineHostDamagePlayer(uid, this.damage || 15, src);
              }
          } catch (e) {}
          try { playSoundAt('flesh_hit', hitPosition, { gain: 0.8, maxDist: 35 }); } catch (e) {}
          this.createBloodEffect(hitPosition);
      }

      hitNpc(npc, hitPosition) {
          if (!npc || npc.health <= 0) return;

          const base = (this.damage != null) ? this.damage : 15;
          let damage = base;
          let zone = null;
          try {
              if (hitPosition && typeof scaleDamageByHit === 'function') {
                  const scaled = scaleDamageByHit(base, npc, hitPosition.y);
                  damage = scaled.damage;
                  zone = scaled.zone;
              } else if (hitPosition && typeof classifyHitOnCharacter === 'function') {
                  zone = classifyHitOnCharacter(npc, hitPosition.y);
              }
          } catch (e) {}
          let fromPos = null;
          try {
              if (this.shooter && this.shooter.container) fromPos = this.shooter.container.position;
              else if (this.owner !== 'enemy' && typeof player !== 'undefined' && player && player.container) {
                  fromPos = player.container.position;
              }
          } catch (e) {}
          npc.takeDamage(damage, {
              zone: zone,
              hitY: hitPosition ? hitPosition.y : null,
              preScaled: true,
              heavy: zone === 'head' || damage >= 25,
              from: fromPos,
              fromNpc: (this.shooter && this.shooter !== player) ? this.shooter : null
          });
          
          // NPCs are robots — chips/arcs, not blood fountain
          try {
              if (typeof this.createNpcHitEffect === 'function') this.createNpcHitEffect(hitPosition);
              else this.createBloodEffect(hitPosition);
          } catch (e) {}
          try {
              const gain = zone === 'head' ? 1.05 : 0.9;
              playSoundAt('flesh_hit', hitPosition, { gain: gain, maxDist: 35 });
          } catch (e) {}
          
          // Visual feedback on mesh
          if (npc.mesh && npc.mesh.material) {
              const originalColor = npc.mesh.material.color.clone();
              // Oleada 5: flame / accent-red hit flash
              npc.mesh.material.color.setHex(zone === 'head' ? identityTint('flame', 0xff4400) : identityTint('accent-red', 0xff0000));
              
              setTimeout(() => {
                  if (npc.mesh && npc.mesh.material) {
                      npc.mesh.material.color.copy(originalColor);
                  }
              }, 100);
          }
          
          // Check if NPC died
          if (npc.health <= 0) {
              npc.die();
          }
      }

      hitBlock(block, hitPosition) {
          if (!block || !block.userData || !block.parent) return;

          const blockType = block.userData.type;
          const blockInfo = BLOCK_MATERIALS[blockType];
          
          if (!blockInfo) return;

          // Calculate damage based on bullet power and block resistance
          const damage = (this.owner === 'enemy')
              ? Math.max(3, this.structureDamage || 25)
              : Math.max(1, 5 - blockInfo.resistance); // Base 5 damage minus resistance
          
          // Initialize health if not set
          if (block.userData.health === undefined) {
              block.userData.health = blockInfo.health;
              block.userData.maxHealth = blockInfo.health;
          }

          block.userData.health -= damage;

          // Visual effects
          this.createBlockHitEffect(block, hitPosition);
          updateBlockAppearance(block); // Now this function exists

          if (block.userData.health <= 0) {
              destroyBlock(block);
          }
      }

      createImpactEffect(hitObject, hitPosition) {
          let matHint = 'stone';
          try {
              let snd = 'impact_stone';
              let node = hitObject;
              while (node) {
                  const t = node.userData && node.userData.type;
                  if (t === 'wood') { snd = 'impact_wood'; matHint = 'wood'; break; }
                  if (t === 'metal') { snd = 'impact_metal'; matHint = 'metal'; break; }
                  if (t === 'stone') { snd = 'impact_stone'; matHint = 'stone'; break; }
                  node = node.parent;
              }
              playSoundAt(snd, hitPosition, { gain: 0.8, maxDist: 45 });
          } catch (e) {}
          try {
              if (typeof playVfxHitHard === 'function') playVfxHitHard(hitPosition, matHint);
              else if (typeof createHarvestEffect === 'function') createHarvestEffect(hitPosition, matHint);
          } catch (e) {}
          try { this.createImpactDecal(hitObject, hitPosition); } catch (e) {}
      }

      createImpactDecal(hitObject, position) {
          // Only create decals on certain objects
          if (!hitObject.material || hitObject.userData?.parentCharacter instanceof NPC) return;
          
          const decalSize = new THREE.Vector3(0.2, 0.2, 0.2);
          // Oleada 5: struct-neutral decal (clone for opacity fade)
          const decalMaterial = materialCloneFromToken('struct-neutral', { roughness: 0.7, metalness: 0.5 });
          decalMaterial.polygonOffset = true;
          decalMaterial.polygonOffsetFactor = -1;
          decalMaterial.transparent = true;
          
          // Calculate normal (simplified - would be better to use actual face normal)
          const normal = new THREE.Vector3().subVectors(position, hitObject.position).normalize();
          
          const decal = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8),
              decalMaterial
          );
          
          // Position and orient the decal
          decal.position.copy(position);
          decal.lookAt(position.clone().add(normal));
          decal.rotateX(Math.PI / 2); // Orient properly
          
          // Make decal face the surface
          decal.position.add(normal.clone().multiplyScalar(0.01));
          
          scene.add(decal);
          
          // Fade out after some time
          setTimeout(() => {
              let opacity = 1;
              const fadeInterval = setInterval(() => {
                  opacity -= 0.05;
                  decal.material.opacity = opacity;
                  if (opacity <= 0) {
                      clearInterval(fadeInterval);
                      scene.remove(decal);
                  }
              }, 100);
          }, 3000);
      }

      createFadeEffect() {
        // Create a small explosion when bullet times out
        // Oleada 5: flame basic (clone — opacity animated)
        const explosion = new THREE.Mesh(
            new THREE.SphereGeometry(0.1, 8, 8),
            basicMaterialFromToken('flame', { transparent: true, opacity: 0.8 }).clone()
        );
        explosion.position.copy(this.mesh.position);
        scene.add(explosion);
        
        // Animate explosion
        let scale = 1;
        const animateExplosion = () => {
            scale += 0.2;
            explosion.scale.setScalar(scale);
            explosion.material.opacity -= 0.05;
            
            if (explosion.material.opacity <= 0) {
                scene.remove(explosion);
                return;
            }
            requestAnimationFrame(animateExplosion);
        };
        animateExplosion();
      }
      createBloodEffect(hitPosition) {
            // Bullet hit player = flesh; callers for NPC should prefer createNpcHitEffect
            try {
                if (typeof playVfxHitFlesh === 'function') {
                    playVfxHitFlesh(hitPosition);
                    return;
                }
            } catch (e) {}
      }

      createNpcHitEffect(hitPosition) {
            try {
                if (typeof playVfxHitRobot === 'function') {
                    playVfxHitRobot(hitPosition);
                    return;
                }
            } catch (e) {}
            this.createBloodEffect(hitPosition);
      }

      createBlockHitEffect(block, hitPosition) {
          const t = (block && block.userData && block.userData.type) || 'stone';
          try {
              if (typeof playVfxHitHard === 'function') playVfxHitHard(hitPosition, t);
              else if (typeof createHarvestEffect === 'function') createHarvestEffect(hitPosition, t);
          } catch (e) {}
      }

      destroy() {
          if (this.trail && this.trail.parent) {
              scene.remove(this.trail);
          }
          if (this.mesh && this.mesh.parent) {
              scene.remove(this.mesh);
          }

          const index = bullets.indexOf(this);
          if (index > -1) {
              bullets.splice(index, 1);
          }
      }
  }
  class ResourceNode {
    constructor(type, position, capacity) {
      this.type = type;
      this.capacity = capacity;
      this.mesh = this.createMesh(type);
      this.mesh.position.copy(position);
      this.mesh.isResourceNode = true;
    }

    createMesh(type) {
      const geometries = {
        wood: new THREE.CylinderGeometry(1, 1, 2, 8),
        stone: new THREE.BoxGeometry(1.5, 1.5, 1.5),
        metal: new THREE.OctahedronGeometry(1)
      };
      
      // Oleada 5: res-* factory mats
      const materials = {
        wood: materialFromToken('res-wood'),
        stone: materialFromToken('res-stone'),
        metal: materialFromToken('res-metal')
      };

      const mesh = new THREE.Mesh(geometries[type], materials[type]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    harvest(amount) {
      this.capacity -= amount;
      if(this.capacity <= 0) {
        this.mesh.visible = false;
        setTimeout(() => {
          this.mesh.visible = true;
          this.capacity = 100; // Respawn after 30 seconds
        }, 30000);
      }
      return Math.min(amount, this.capacity + amount);
    }
  }
  class GroundTerrain {
    constructor(scene, collidableObjects, options = {}) {
      this.scene = scene;
      this.collidableObjects = collidableObjects;
      this.options = {
        size: 200,
        // Default open-world grass tile (00-floors); fallback COLOR ground.
        floorId: 'floor:grass',
        color: identityTint('ground', 0x558855),
        roughness: 0.95,
        metalness: 0.05,
        debug: false,
        ...options
      };

      this.mesh = this.createVisualMesh();
      this.collider = this.createCollider();
      this.mesh.userData.isGround = true; // Mark both as ground
      this.collider.userData.isGround = true;

      this.debugHelpers = [];

      this.init();
    }

    init() {
      // Create visual ground mesh
      this.mesh = this.createVisualMesh();
      
      // Create collision representation
      this.collider = this.createCollider();
      
      // Set up physics properties
      this.configurePhysics();
      
      // Add to scene and collision system
      this.addToScene();
    }

    createVisualMesh() {
      const size = this.options.size;
      const floorId = this.options.floorId || 'floor:grass';
      const geometry = new THREE.BoxGeometry(size, 0.25, size);
      let material = null;
      let foot = 'dirt';
      try {
        if (typeof materialFromFloor === 'function' && typeof lookHasFloor === 'function' && lookHasFloor(floorId)) {
          const def = typeof floorGet === 'function' ? floorGet(floorId) : null;
          const tileM = (def && def.tileM) || 2;
          const rep = Math.max(1, size / tileM);
          material = materialFromFloor(floorId, { repeatX: rep, repeatZ: rep });
          foot = (typeof resolveFloorFootstep === 'function') ? resolveFloorFootstep(floorId) : 'dirt';
        }
      } catch (eFloor) { material = null; }
      if (!material) {
        material = materialFromToken('ground', {
          roughness: this.options.roughness,
          metalness: this.options.metalness
        });
      }

      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.name = "GroundVisual";
      mesh.position.y = 0;
      mesh.userData.floorId = floorId;
      mesh.userData.footstepSurface = foot;
      mesh.userData.isGround = true;

      return mesh;
    }

    createCollider() {
      // Create separate collision geometry (slightly thicker)
      const colliderGeometry = new THREE.BoxGeometry(
        this.options.size * 1.02, // Slightly larger than visual
        0.25,
        this.options.size * 1.02
      );      
      const colliderMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false // Prevents interfering with depth buffer
      });
      const collider = new THREE.Mesh(colliderGeometry, colliderMat);
      collider.visible = true; // Essential for raycast detection

      //collider.rotation.x = -Math.PI / 2;
      collider.position.y = 0.02; // Elevate slightly above visual mesh
      collider.name = "GroundCollider";

      // Configure collision data (footstep reads collider = groundMesh in levels)
      const floorId = this.options.floorId || 'floor:grass';
      let foot = 'dirt';
      try {
        if (typeof resolveFloorFootstep === 'function') foot = resolveFloorFootstep(floorId);
      } catch (eF) {}
      collider.userData = {
        isGround: true,
        allowBuildingOnTop: true,
        isStatic: true,
        friction: 0.8,
        restitution: 0.1,
        floorId: floorId,
        footstepSurface: foot,
        worldBoundingBox: new THREE.Box3(
          new THREE.Vector3(-this.options.size/2, -0.02, -this.options.size/2),
          new THREE.Vector3(this.options.size/2, 0.02, this.options.size/2)
        )
      };

      // Calculate initial bounds
      collider.geometry.computeBoundingBox();
      collider.position.y = 0; // Align exactly with ground plane

      return collider;
    }

    configurePhysics() {
      // Force matrix updates for accurate collisions
      this.mesh.updateMatrixWorld(true);
      this.collider.updateMatrixWorld(true);
      
      // Calculate precise bounding box
      this.collider.geometry.computeBoundingBox();
      this.collider.userData.worldBoundingBox.setFromObject(this.collider);
    }

    addToScene() {
      this.scene.add(this.mesh);
      this.scene.add(this.collider);
      this.collidableObjects.push(this.collider);
    }

    update() {
      // For dynamic terrain modifications
      this.configurePhysics();
    }

    dispose() {
      this.scene.remove(this.mesh);
      this.scene.remove(this.collider);
      this.debugHelpers.forEach(helper => this.scene.remove(helper));
      
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.collider.geometry.dispose();
    }
  }

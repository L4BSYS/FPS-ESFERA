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

// js/24-world-zone.js — Zonas de mundo: damage | heal | spawn (sin conquista).
var worldZones = [];
var _zoneIdSeq = 1;

function worldZoneColor(mode, faction) {
  // Oleada 5: zone-* / faction-* tokens
  if (mode === 'faction' || mode === 'bipolar') {
    var token = faction === 'red' ? 'faction-red-world'
      : faction === 'blue' ? 'faction-blue-world'
        : faction === 'yellow' ? 'faction-yellow-world'
          : 'struct-neutral';
    var shirt = (typeof FACTION_SHIRT !== 'undefined' && faction && FACTION_SHIRT[faction])
      ? FACTION_SHIRT[faction]
      : identityTint(token, 0x9e9e9e);
    return { ring: shirt, emissive: shirt, fill: shirt, token: token };
  }
  if (mode === 'heal') {
    var heal = identityTint('zone-heal', 0x4caf50);
    return { ring: heal, emissive: identityTint('ok-green-world', 0x1b5e20), fill: heal, token: 'zone-heal' };
  }
  if (mode === 'spawn') {
    var spawn = identityTint('zone-spawn', 0xff9800);
    return { ring: spawn, emissive: identityTint('flame', 0xe65100), fill: spawn, token: 'zone-spawn' };
  }
  var dmg = identityTint('zone-damage', 0xf44336);
  return { ring: dmg, emissive: identityTint('accent-red', 0xb71c1c), fill: dmg, token: 'zone-damage' };
}

function buildWorldZoneMesh(mode, radius, faction) {
  const g = new THREE.Group();
  const col = worldZoneColor(mode, faction);
  const r = Math.max(1.5, radius || 6);
  const token = col.token || 'zone-damage';

  // clone: applyWorldZoneVisual mutates opacity per zone
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.92, 48),
    basicMaterialFromToken(token, {
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
      fallbackHex: col.fill
    }).clone()
  );
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.03;
  fill.raycast = function () {};
  g.add(fill);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.22, r, 64),
    basicMaterialFromToken(token, {
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
      fallbackHex: col.ring
    }).clone()
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.raycast = function () {};
  g.add(ring);

  // Sin poste/baliza 3D: el tótem en el mundo es el marcador representativo.
  g.name = 'WorldZone_' + mode;
  g.userData.noCollide = true;
  return g;
}

// opts: { id?, mode, x, z, radius, dps, hps, interval, maxAlive, activateRange, label, enabled, autoSpawn, faction }
// mode 'faction' | 'bipolar' = heal friends of faction / damage everyone else (T1 territorial)
function placeWorldZone(opts) {
  opts = opts || {};
  let mode = opts.mode || 'damage';
  if (mode === 'bipolar') mode = 'faction';
  if (mode !== 'damage' && mode !== 'heal' && mode !== 'spawn' && mode !== 'faction') mode = 'damage';

  const x = (typeof opts.x === 'number') ? opts.x : 0;
  const z = (typeof opts.z === 'number') ? opts.z : 0;
  const radius = (typeof opts.radius === 'number') ? opts.radius : 6;
  // Every spawn/territory group owns one band. Explicit faction wins; spawn
  // zones without one get a stable band so their waves are not mixed.
  let faction = opts.faction || null;
  if (!faction && (mode === 'spawn' || mode === 'faction')) {
    faction = (typeof pickNpcFaction === 'function') ? pickNpcFaction() : 'red';
  }
  const label = opts.label || (
    mode === 'heal' ? 'Zona de cura' :
    mode === 'spawn' ? 'Zona de spawn' :
    mode === 'faction' ? ('Territorio ' + (faction || '?')) :
    'Zona de daño'
  );

  const mesh = buildWorldZoneMesh(mode, radius, faction);
  mesh.position.set(x, 0, z);

  let id;
  if (typeof opts.id === 'number' && opts.id > 0) {
    id = opts.id;
    if (opts.id >= _zoneIdSeq) _zoneIdSeq = opts.id + 1;
  } else {
    id = _zoneIdSeq++;
  }

  const ref = {
    id: id,
    mode: mode,
    faction: faction,
    label: label,
    mesh: mesh,
    x: x,
    z: z,
    radius: radius,
    // Default OFF: la baliza-tótem prende/apaga con E.
    enabled: opts.enabled === true,
    // damage
    dps: (typeof opts.dps === 'number') ? opts.dps : 12,
    // heal
    hps: (typeof opts.hps === 'number') ? opts.hps : 10,
    // spawn — autoSpawn:false = solo anillo/tótem; las oleadas van por enemySpawns
    interval: (typeof opts.interval === 'number') ? opts.interval : 6,
    maxAlive: (typeof opts.maxAlive === 'number') ? opts.maxAlive : 2,
    activateRange: (typeof opts.activateRange === 'number') ? opts.activateRange : 28,
    autoSpawn: opts.autoSpawn !== false,
    spawnAcc: 0,
    // shared
    tickAcc: 0,
    playerInside: false,
    anchorId: opts.anchorId != null ? opts.anchorId : null
  };

  mesh.userData.zoneRef = ref;
  scene.add(mesh);
  worldZones.push(ref);
  applyWorldZoneVisual(ref);
  return ref;
}

function findWorldZoneById(id) {
  if (id == null) return null;
  for (let i = 0; i < worldZones.length; i++) {
    if (worldZones[i].id === id) return worldZones[i];
  }
  return null;
}

function applyWorldZoneVisual(zone) {
  if (!zone || !zone.mesh) return;
  const on = zone.enabled !== false;
  zone.mesh.traverse(function (o) {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(function (m) {
      if (!m.userData) m.userData = {};
      if (m.transparent && m.opacity !== undefined) {
        if (m.userData._opOn == null) m.userData._opOn = m.opacity;
        if (o.geometry && o.geometry.type === 'CircleGeometry') {
          m.opacity = on ? 0.12 : 0.03;
        } else if (o.geometry && o.geometry.type === 'RingGeometry') {
          m.opacity = on ? 0.55 : 0.18;
        } else {
          m.opacity = on ? m.userData._opOn : Math.min(0.2, m.userData._opOn * 0.35);
        }
      }
      if (m.emissiveIntensity !== undefined) {
        if (m.userData._emiOn == null) m.userData._emiOn = m.emissiveIntensity;
        m.emissiveIntensity = on ? m.userData._emiOn : 0.1;
      }
    });
  });
}

function setWorldZoneEnabled(zoneOrId, on) {
  const zone = (typeof zoneOrId === 'object' && zoneOrId) ? zoneOrId : findWorldZoneById(zoneOrId);
  if (!zone) return false;
  zone.enabled = !!on;
  if (!zone.enabled) {
    zone.tickAcc = 0;
    zone.spawnAcc = 0;
    zone.playerInside = false;
  }
  applyWorldZoneVisual(zone);
  try {
    if (typeof lvToast === 'function') {
      lvToast((zone.label || zone.mode) + (zone.enabled ? ' · ON' : ' · OFF'));
    }
  } catch (e) {}
  return true;
}

function toggleWorldZoneEnabled(zoneOrId) {
  const zone = (typeof zoneOrId === 'object' && zoneOrId) ? zoneOrId : findWorldZoneById(zoneOrId);
  if (!zone) return false;
  return setWorldZoneEnabled(zone, !(zone.enabled !== false));
}

function clearWorldZones() {
  [...worldZones].forEach(function (z) {
    try { scene.remove(z.mesh); } catch (e) {}
    try {
      z.mesh.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
          else o.material.dispose();
        }
      });
    } catch (e) {}
  });
  worldZones.length = 0;
  _zoneIdSeq = 1;
}

function isInsideWorldZone(zone, pos) {
  if (!zone || !pos) return false;
  const dx = pos.x - zone.x;
  const dz = pos.z - zone.z;
  return (dx * dx + dz * dz) <= (zone.radius * zone.radius);
}

/** Friend of a faction zone: same NPC faction, or player with ally flag (T3). */
function isFactionZoneFriend(zone, entity) {
  if (!zone || !zone.faction || !entity) return false;
  try {
    if (entity.camera || entity === player) {
      if (typeof isPlayerFactionAlly === 'function') return isPlayerFactionAlly(zone.faction);
      return !!(entity.factionAllies && entity.factionAllies[zone.faction]);
    }
  } catch (e) {}
  return !!(entity.faction && entity.faction === zone.faction);
}

function applyFactionZoneTickToEntity(zone, entity, t) {
  if (!zone || !entity || !(t > 0)) return;
  if (entity.health == null || entity.health <= 0) return;
  if (entity.state === 'dead') return;
  const friend = isFactionZoneFriend(zone, entity);
  const maxHp = entity.maxHealth || 100;
  if (friend) {
    const before = entity.health;
    entity.health = Math.min(maxHp, before + (zone.hps || 10) * t);
    if (entity.health > before) {
      try {
        if (entity.updateStatsHUD) entity.updateStatsHUD();
        if (entity.mesh && entity.mesh.userData) entity.mesh.userData.health = entity.health;
      } catch (e) {}
    }
  } else {
    // Soft DoT (no takeDamage flinch spam) — same feel as classic damage zones
    const dmg = (zone.dps || 12) * t;
    entity.health = Math.max(0, entity.health - dmg);
    try {
      if (entity.updateStatsHUD) entity.updateStatsHUD();
      if (entity.mesh && entity.mesh.userData) entity.mesh.userData.health = entity.health;
    } catch (e) {}
    if (entity.health <= 0) {
      try {
        if (entity === player && typeof showGameOver === 'function') showGameOver();
        else if (typeof entity.die === 'function') entity.die();
      } catch (e2) {}
    }
  }
}

function countZoneSpawnAlive(zone) {
  if (!zone || typeof npcs === 'undefined') return 0;
  let n = 0;
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (npc && npc.health > 0 && npc.zoneSpawnId === zone.id) n++;
  }
  return n;
}

function worldZoneSpawnOne(zone) {
  if (!zone || typeof spawnRobot !== 'function') return null;
  const ang = Math.random() * Math.PI * 2;
  const rad = Math.random() * zone.radius * 0.75;
  const sx = zone.x + Math.cos(ang) * rad;
  const sz = zone.z + Math.sin(ang) * rad;
  // One band per spawn group. Legacy/serialized zones without faction still
  // cycle so older worlds keep their mixed waves.
  let faction = zone.faction || null;
  if (!faction) {
    try {
      const list = (typeof NPC_FACTIONS !== 'undefined' && NPC_FACTIONS.length)
        ? NPC_FACTIONS : ['red', 'blue', 'yellow'];
      zone._factionCursor = (zone._factionCursor || 0) | 0;
      faction = list[zone._factionCursor % list.length];
      zone._factionCursor++;
    } catch (e) {}
  }
  let npc = null;
  try {
    npc = faction
      ? spawnRobot(new THREE.Vector3(sx, 0, sz), { faction: faction })
      : spawnRobot(new THREE.Vector3(sx, 0, sz));
  } catch (e) { return null; }
  if (npc) {
    npc.zoneSpawnId = zone.id;
    npc.faction = faction || npc.faction;
    npc.isHostile = true;
    try { npc.detectionRange = Math.max(npc.detectionRange || 16, 18); } catch (e) {}
  }
  return npc;
}

function updateWorldZones(delta) {
  if (!worldZones.length) return;
  if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
  const p = (typeof player !== 'undefined') ? player : null;
  const pos = p && p.container ? p.container.position : null;

  for (let i = 0; i < worldZones.length; i++) {
    const z = worldZones[i];
    if (z.enabled === false) {
      z.tickAcc = 0;
      z.spawnAcc = 0;
      z.playerInside = false;
      continue;
    }

    const inside = !!(pos && isInsideWorldZone(z, pos));
    const wasInside = z.playerInside;
    z.playerInside = inside;

    if (inside && !wasInside) {
      try {
        if (typeof lvToast === 'function') lvToast(z.label || z.mode);
      } catch (e) {}
    }

    if (z.mode === 'damage' || z.mode === 'heal') {
      if (!inside || !p) {
        z.tickAcc = 0;
        continue;
      }
      z.tickAcc += delta;
      // aplicar por segundo acumulado
      if (z.tickAcc >= 0.25) {
        const t = z.tickAcc;
        z.tickAcc = 0;
        if (z.mode === 'damage') {
          const dmg = (z.dps || 12) * t;
          p.health = Math.max(0, (p.health || 0) - dmg);
          try { p.updateStatsHUD(); } catch (e) {}
          z._fxAcc = (z._fxAcc || 0) + t;
          if (z._fxAcc >= 0.7) {
            z._fxAcc = 0;
            try { p.applyDamageEffect(); playSound('damage-taken'); } catch (e) {}
          }
          if (p.health <= 0) {
            try { if (typeof showGameOver === 'function') showGameOver(); } catch (e) {}
          }
        } else {
          const maxHp = p.maxHealth || 100;
          const before = p.health || 0;
          p.health = Math.min(maxHp, before + (z.hps || 10) * t);
          if (p.health > before) {
            try { p.updateStatsHUD(); } catch (e) {}
            z._fxAcc = (z._fxAcc || 0) + t;
            if (z._fxAcc >= 1.2) {
              z._fxAcc = 0;
              try { playSound('health-regen'); } catch (e) {}
            }
          }
        }
      }
      continue;
    }

    // T1 territorial: heal faction friends / damage everyone else (player + NPCs)
    if (z.mode === 'faction') {
      z.tickAcc += delta;
      if (z.tickAcc < 0.25) continue;
      const t = z.tickAcc;
      z.tickAcc = 0;
      if (p && p.container && isInsideWorldZone(z, p.container.position)) {
        // Sonido de regen solo mientras la salud realmente sube: al 100% calla
        // (base/plaza propias ya no suenan sin motivo) y resetea el acumulador.
        const friend = isFactionZoneFriend(z, p);
        const hpBefore = p.health || 0;
        applyFactionZoneTickToEntity(z, p, t);
        const healedNow = (p.health || 0) > hpBefore;
        if (friend && !healedNow) {
          z._fxAcc = 0;
        } else {
          z._fxAcc = (z._fxAcc || 0) + t;
          if (z._fxAcc >= 0.9) {
            z._fxAcc = 0;
            try {
              if (friend) playSound('health-regen');
              else { p.applyDamageEffect(); playSound('damage-taken'); }
            } catch (e) {}
          }
        }
      }
      try {
        if (typeof npcs !== 'undefined' && npcs) {
          for (let ni = 0; ni < npcs.length; ni++) {
            const n = npcs[ni];
            if (!n || !n.container || n.health <= 0 || n.state === 'dead') continue;
            if (!isInsideWorldZone(z, n.container.position)) continue;
            applyFactionZoneTickToEntity(z, n, t);
          }
        }
      } catch (e) {}
      continue;
    }

    if (z.mode === 'spawn') {
      if (z.autoSpawn === false) continue;
      if (!pos) continue;
      const dist = Math.hypot(pos.x - z.x, pos.z - z.z);
      if (dist > (z.activateRange || 28)) {
        z.spawnAcc = 0;
        continue;
      }
      const cap = (typeof z.maxAlive === 'number') ? z.maxAlive : 2;
      const alive = countZoneSpawnAlive(z);
      if (alive >= cap) {
        z.spawnAcc = 0;
        continue;
      }
      z.spawnAcc += delta;
      if (z.spawnAcc >= (z.interval || 6)) {
        z.spawnAcc = 0;
        try { worldZoneSpawnOne(z); } catch (e) {}
      }
    }
  }
}

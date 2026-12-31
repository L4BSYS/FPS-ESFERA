// js/19-levels.js (part 19). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// ============================================================
//  Gestor de niveles / escenas
//  - Un nivel = "celda" cuadrada cerrada por 4 muros.
//  - Cada muro puede tener una PUERTA-PORTAL que lleva a otro nivel.
//  - Los niveles built-in se definen acá; los del usuario y los
//    compartidos se guardan/cargan de Firestore (snapshotScene).
// ============================================================

var LEVEL = {
  defs: {},              // id -> definición de nivel
  userLevels: [],
  sharedLevels: [],
  current: null,
  working: null,         // nivel que se está editando
  transitioning: false,
  loading: false,        // true mientras loadLevel reconstruye la escena
  transientWorld: false, // mundo de sala coop: nunca se guarda en el snapshot local
  menuOpen: false,
  menuView: 'jugar',
  menuBusy: false,
  tutorialDone: false,
  awaitingDeploy: false   // Fase C: mundo cargado, menú madre al frente
};


// DIRECTOR + tutorial steps: modes/tutorial-director.js (fase playground).
// Stub para que loadLevel/HUD no fallen si la fase aún no cargó.
if (typeof DIRECTOR === 'undefined') {
  var DIRECTOR = { active: false };
  try { window.DIRECTOR = DIRECTOR; } catch (eDir) {}
}

var roomObjects = [];    // muros + puertas-portal de la celda actual
var roomGround = null;   // GroundTerrain de la celda actual
var levelHudEl = null;

function lvEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function lvBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.className = 'rg-btn ' + (cls || '');
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

/** Home mode tile: big icon + small subtitle (icon-first). */
function lvModeBtn(icon, label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'rg-mode-btn' + (cls ? (' ' + cls) : '');
  b.innerHTML =
    '<span class="rg-mode-ico" aria-hidden="true">' + icon + '</span>' +
    '<span class="rg-mode-label">' + label + '</span>';
  b.addEventListener('click', onClick);
  return b;
}
// Aviso flotante autónomo (showMessage del loop es local, no siempre disponible).
function lvToast(text) {
  try {
    const hud = document.getElementById('hud');
    if (!hud) return;
    const msg = document.createElement('div');
    msg.className = 'hud-message';
    msg.textContent = text;
    hud.appendChild(msg);
    setTimeout(function () { msg.remove(); }, 2200);
  } catch (e) {}
}

// Crear mundo queda reservado a administradores; el resto está habilitado.
function fpsFeatureUnlocked(feature) {
  if (feature === 'create') {
    try {
      if (!(typeof fpsIsToolsAdmin === 'function' && fpsIsToolsAdmin())) return false;
    } catch (e) { return false; }
  }
  return true;
}
function fpsCreatorAllowed() {
  try { return typeof fpsIsToolsAdmin === 'function' && fpsIsToolsAdmin(); } catch (e) { return false; }
}
function fpsUnlockLabel(feature) {
  return feature === 'create' ? 'Solo administradores.' : '';
}

// ------------------------------------------------------------
//  Registro de niveles
// ------------------------------------------------------------
function registerLevel(def) {
  if (!def || !def.id) return def;
  LEVEL.defs[def.id] = def;
  return def;
}
function resolveLevelDef(id) {
  if (!id) return null;
  if (LEVEL.defs[id]) return LEVEL.defs[id];
  for (const l of LEVEL.userLevels) if (l.id === id) return l;
  for (const l of LEVEL.sharedLevels) if (l.id === id) return l;
  return null;
}
function defFromDoc(id, data) {
  return {
    id: id,
    name: (data && data.name) || id,
    kind: (data && data.kind) || 'user',
    size: (data && data.size) || 100,
    spawn: (data && data.spawn) || { x: 0, z: 0, rot: Math.PI },
    doors: (data && data.doors) || {},
    resetInventory: !data || data.resetInventory !== false,
    env: (data && data.env) || null,
    resourceLevel: (data && data.resourceLevel) || null,
    content: (data && data.content) || null,
    owner: data && data.owner,
    shared: !!(data && data.shared)
  };
}

// ------------------------------------------------------------
//  Construcción de la celda (piso + muros + puertas-portal)
// ------------------------------------------------------------
function buildRoom(def) {
  const size = def.size || 100;
  const wallHeight = 6, wallThickness = 1, gap = 4;
  const half = size / 2;

  // Oleada 5: ground + struct-neutral walls
  roomGround = new GroundTerrain(scene, collidableObjects, { size: size + 24, color: identityTint('ground', 0x558855) });
  groundMesh = roomGround.collider;

  const wallMat = materialFromToken('struct-neutral', { roughness: 0.8, metalness: 0.2 });
  const addBox = function (w, h, d, x, y, z, rotY, name) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat.clone());
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY || 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    mesh.userData.allowBuildingOnTop = true;
    mesh.isStatic = true;
    mesh.geometry.computeBoundingBox();
    mesh.updateMatrixWorld(true);
    mesh.userData.worldBoundingBox = new THREE.Box3().setFromObject(mesh);
    scene.add(mesh);
    collidableObjects.push(mesh);
    roomObjects.push(mesh);
    return mesh;
  };

  const doors = def.doors || {};
  ['north', 'south', 'east', 'west'].forEach(function (side) {
    const hasDoor = !!doors[side];
    const horizontal = (side === 'north' || side === 'south');
    const fixed = (side === 'north') ? -half - wallThickness / 2
      : (side === 'south') ? half + wallThickness / 2
        : (side === 'west') ? -half - wallThickness / 2
          : half + wallThickness / 2;

    if (!hasDoor) {
      if (horizontal) addBox(size + wallThickness * 2, wallHeight, wallThickness, 0, wallHeight / 2, fixed, 0, 'Wall_' + side);
      else addBox(wallThickness, wallHeight, size, fixed, wallHeight / 2, 0, 0, 'Wall_' + side);
      return;
    }

    const segLen = half - gap / 2;
    const segCenter = (half + gap / 2) / 2;
    if (horizontal) {
      addBox(segLen, wallHeight, wallThickness, -segCenter, wallHeight / 2, fixed, 0, 'Wall_' + side + '_L');
      addBox(segLen, wallHeight, wallThickness, segCenter, wallHeight / 2, fixed, 0, 'Wall_' + side + '_R');
      addPortalDoor(side, 0, fixed, 0, doors[side]);
    } else {
      addBox(wallThickness, wallHeight, segLen, fixed, wallHeight / 2, -segCenter, 0, 'Wall_' + side + '_L');
      addBox(wallThickness, wallHeight, segLen, fixed, wallHeight / 2, segCenter, 0, 'Wall_' + side + '_R');
      addPortalDoor(side, fixed, 0, Math.PI / 2, doors[side]);
    }
  });
}

function addPortalDoor(side, x, z, rotY, spec) {
  if (!spec || !spec.to) return null;
  spec = (typeof spec === 'string') ? { to: spec } : spec;
  const door = createLockedDoor(new THREE.Vector3(x, 3, z));
  // La puerta base es 2x4x0.2; la escalamos a 4x6x1 para que selle la abertura
  // (gap=4 de ancho, wallHeight=6) y que el grosor coincida con el muro.
  door.scale.set(2, 1.5, 5);
  door.updateMatrixWorld(true);
  door.rotation.y = rotY || 0;
  // La caja cacheada era pre-scale/pre-rotación: refrescar tras mover el root.
  if (typeof refreshDoorColliderBox === 'function') refreshDoorColliderBox(door);
  // Mundo real del sello: gap 4 + solape, alto de muro, espesor de muro.
  // (Con la escala sola el collideMesh 1.2×5 quedaba un túnel de 6m.)
  if (typeof setPortalColliderSize === 'function') setPortalColliderSize(door, 4.4, 6, 1.2);
  door.userData.portal = true;
  door.userData.doorSide = side;
  const target = {
    to: spec.to,
    spawn: spec.spawn || null,
    quadrant: spec.quadrant || null,
    tile: spec.tile != null ? spec.tile : null,
    owner: spec.owner || null,
    tileOwner: spec.tileOwner || null,
    region: spec.region != null ? spec.region : null,
    place: spec.place || null
  };
  const targetName = spec.name || spec.to;
  const locked = !!spec.locked;
  const requiredKey = locked ? (spec.key || 'golden_key') : null;
  door.userData.target = target;
  door.userData.targetName = targetName;
  door.userData.locked = locked;
  door.userData.requiredKey = requiredKey;
  // Propagar a hoja/collider (raycast E pega ahí, no al Group raíz).
  function syncPortalHit(mesh) {
    if (!mesh || !mesh.userData) return;
    mesh.userData.portal = true;
    mesh.userData.doorSide = side;
    mesh.userData.target = target;
    mesh.userData.targetName = targetName;
    mesh.userData.locked = locked;
    mesh.userData.requiredKey = requiredKey;
    mesh.userData.isDoor = true;
    mesh.userData.doorRoot = door;
    mesh.isInteractable = true;
  }
  syncPortalHit(door.userData.doorLeaf);
  syncPortalHit(door.userData.collideMesh);
  if (door.children && door.children.length) {
    door.children.forEach(function (c) {
      if (c && c.isMesh) syncPortalHit(c);
    });
  }
  if (!locked) {
    try {
      const leaf = door.userData.doorLeaf;
      if (leaf && leaf.material && leaf.material.color) {
        leaf.material.color.setHex(0x2a7be0);
      } else if (door.material && door.material.color) {
        door.material.color.setHex(0x2a7be0);
      }
    } catch (e) {}
  }
  roomObjects.push(door);
  return door;
}

function createLevelItem(itemDef, x, z, y) {
  if (!itemDef || !itemDef.createModel) return null;
  const item = Object.assign({}, itemDef);
  const model = itemDef.createModel();
  model.position.set(x, (typeof y === 'number' ? y : 1), z);
  model.rotation.y = Math.PI / 4;
  model.scale.set(0.5, 0.5, 0.5);
  model.isPickupable = true;
  model.name = itemDef.id;
  model.userData = Object.assign({}, model.userData, {
    collected: false,
    itemData: item,
    itemKey: itemDef.key || itemDef.id,
    healAmount: itemDef.healAmount,
    damageAmount: itemDef.damageAmount
  });
  if (itemDef.type === 'consumable') {
    model.isCollectible = true;
    model.inContact = true;
    model.type = itemDef.id;
  }
  // Ammo: same walk-over pickup as food/toxin (NPC death drops + floor boxes)
  if (itemDef.type === 'ammo') {
    model.isCollectible = true;
    model.inContact = true;
    model.isPickupable = false; // contact pickup, not E-to-hands
    model.type = 'ammo';
    model.userData.ammoType = itemDef.ammoType || model.userData.ammoType || 'pistol';
    model.userData.amount = (typeof itemDef.amount === 'number')
      ? itemDef.amount
      : (model.userData.amount || 12);
  }
  if (itemDef.type === 'key' && typeof decorateGoldenKey === 'function') decorateGoldenKey(model);
  scene.add(model);
  collidableObjects.push(model);
  if (typeof worldItems !== 'undefined' && !worldItems.includes(model)) worldItems.push(model);
  return model;
}

// ------------------------------------------------------------
//  Contenido de niveles built-in
// ------------------------------------------------------------
// Tutorial (DIRECTOR + pasos): js/26-tutorial-director.js
// Playground layout: js/25-playground.js

/**
 * La Grieta: one faction territory (ancla + zone + guards) per band.
 * All three sit far from the north entrance so the player chooses a side.
 */
function buildGrietaFactionTerritories(def, missingOnly) {
  const s = def.size || 160;
  const edge = Math.max(30, s / 2 - 25);
  const radius = Math.max(7, Math.min(10, s / 20));
  const spots = [
    { faction: 'red', x: -edge, z: edge * 0.18 },
    { faction: 'blue', x: edge, z: edge * 0.18 },
    { faction: 'yellow', x: 0, z: edge }
  ];
  const present = {};
  if (missingOnly && typeof factionAnchors !== 'undefined' && factionAnchors) {
    for (let a = 0; a < factionAnchors.length; a++) {
      const anchor = factionAnchors[a];
      if (anchor && anchor.alive && anchor.hp > 0 && anchor.faction) present[anchor.faction] = true;
    }
  }
  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    if (missingOnly && present[spot.faction]) continue;
    try {
      if (typeof placeFactionTerritoryBundle !== 'function') return;
      placeFactionTerritoryBundle({
        faction: spot.faction,
        x: spot.x,
        z: spot.z,
        radius: radius,
        spawnRadius: Math.max(4, radius - 1),
        activateRange: 34,
        meleeCount: 2,
        rangedCount: 1,
        hp: 240
      });
    } catch (e) {
      console.warn('faction territory ' + spot.faction, e);
    }
  }
}

function buildWorldLevel(def) {
  const s = def.size || 160;
  const b = Math.max(24, s / 2 - 10);
  // En modo cuadrante manda el dueño real del atlas (34-host.js); no se
  // siembran las tres facciones de campaña ni spawns mixtos.
  const quadrantMode = (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true);
  try {
    if (typeof generateWorldResources === 'function') generateWorldResources(def);
  } catch (e) { console.warn('resources', e); }

  // Referencia del spawn para orientar el tótem
  const spawn = def.spawn || { x: 0, z: 0, rot: Math.PI };
  const rot = typeof spawn.rot === 'number' ? spawn.rot : Math.PI;
  const fx = -Math.sin(rot), fz = -Math.cos(rot);
  const sx = spawn.x || 0, sz = spawn.z || 0;

  // Los niveles de campaña tienen presencia de las tres facciones.
  if (!quadrantMode && def.kind === 'campaign' && typeof placeFactionTerritoryBundle === 'function') {
    buildGrietaFactionTerritories(def);
  } else if (!quadrantMode && def.kind !== 'quadrant') {
    // Otros mapas (no campaña, no cuadrante dedicado) conservan spawns mixtos.
    try {
      const bands = ['red', 'blue', 'yellow'];
      for (let i = 0; i < 4; i++) {
        addEnemySpawn(
          THREE.MathUtils.randFloat(-b, b),
          THREE.MathUtils.randFloat(-b, b),
          true,
          bands[i % bands.length]
        );
      }
      spawnRobot(null, { faction: bands[0] });
      spawnRobot(null, { faction: bands[1] });
    } catch (e) {}
  }

  if (!quadrantMode) {
    placeTotem(['La Grieta', 'construí tu base', 'y defendela'], sx + fx * 8, sz + fz * 8);
  } else {
    // JUGAR → capital entra por mundo-1 + flag cuadrante (34-host), no por
    // buildQuadrantLevel. Municipio solo si place es capital (conurbano/…).
    try {
      if (typeof tryPlaceGovBuildingForCurrentCapital === 'function') {
        tryPlaceGovBuildingForCurrentCapital();
      } else {
        console.warn('[gov] tryPlaceGovBuildingForCurrentCapital missing');
      }
    } catch (eGov) {
      console.warn('gov_building capital (mundo-1 cuadrante)', eGov);
    }
  }
}

// Nivel dedicado a un cuadrante controlado por una sola facción.
// Solo el territorio (ancla) de la facción dueña está presente.
// El ambiente (env) se define en el registro del nivel y puede ser
// sobreescrito por el cuadrante via param `env` en la URL.
function buildQuadrantLevel(def) {
  const factionKey = (def && def.factionOwner) || 'franjaDegrassa';
  const FACTION_TO_BAND = { peronia: 'red', chetoslovakia: 'blue', franjaDegrassa: 'yellow' };
  const band = FACTION_TO_BAND[factionKey] || 'yellow';
  const s = def.size || 160;
  const b = Math.max(24, s / 2 - 10);
  try { if (typeof generateWorldResources === 'function') generateWorldResources(def); } catch (e) { console.warn('resources', e); }
  try {
    if (typeof placeFactionTerritoryBundle === 'function') {
      placeFactionTerritoryBundle({
        faction: band,
        x: 0,
        z: Math.max(24, s / 2 - 34),
        radius: 9,
        spawnRadius: 7,
        activateRange: 40,
        meleeCount: 2,
        rangedCount: 1,
        hp: 240,
        lines: ['Ancla ' + factionKey, 'Territorio del cuadrante', 'Destruila para conquistar'],
        detail: [
          'Este cuadrante está controlado por ' + factionKey + '.',
          'Destruí el ancla para conquistarlo.'
        ]
      });
    }
  } catch (e) { console.warn('quadrant territory', e); }
  try {
    const spawn = def.spawn || { x: 0, z: 0, rot: Math.PI };
    const rot = typeof spawn.rot === 'number' ? spawn.rot : Math.PI;
    const fx = -Math.sin(rot), fz = -Math.cos(rot);
    const sx = spawn.x || 0, sz = spawn.z || 0;
    placeTotem(['Cuadrante', factionKey, 'control territorial'], sx + fx * 8, sz + fz * 8);
  } catch (e) {}
  // Exterior municipal (1× capital). Offset evita totem spawn + FactionAnchor.
  try {
    if (typeof placeGovBuildingForCapital === 'function') {
      placeGovBuildingForCapital(factionKey);
    }
  } catch (e) { console.warn('gov_building capital', e); }
  // Casa faccional después del scrub natural del municipio.
  try {
    if (typeof tryPlaceFactionHouseForCurrentCapital === 'function') {
      tryPlaceFactionHouseForCurrentCapital({ faction: factionKey });
    }
  } catch (eHouse) { console.warn('faction house capital', eHouse); }
  try {
    if (typeof tryPlaceInfoBoothForCurrentCapital === 'function') {
      tryPlaceInfoBoothForCurrentCapital({ faction: factionKey });
    }
  } catch (eBooth) { console.warn('info booth capital', eBooth); }
}

// ------------------------------------------------------------
//  Limpieza / carga de niveles
// ------------------------------------------------------------
function clearNpcsSilent() {
  if (typeof npcs === 'undefined' || !npcs || !npcs.length) return;
  for (let i = npcs.length - 1; i >= 0; i--) {
    const npc = npcs[i];
    if (!npc) continue;
    try {
      if (typeof scene !== 'undefined' && scene) {
        if (npc.container) scene.remove(npc.container);
        if (npc.collider && npc.collider.parent) scene.remove(npc.collider);
      }
    } catch (e) {}
    try {
      if (npc.body && typeof npc.body.dispose === 'function') npc.body.dispose();
    } catch (e) {}
    try {
      if (typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(npc);
    } catch (e) {}
    try { npc.health = 0; npc.state = 'dead'; } catch (e) {}
  }
  npcs.length = 0;
}

function clearActiveBullets() {
  if (typeof bullets === 'undefined' || !bullets || !bullets.length) return;
  for (let i = bullets.length - 1; i >= 0; i--) {
    try {
      if (bullets[i] && typeof bullets[i].destroy === 'function') bullets[i].destroy();
    } catch (e) {}
  }
  bullets.length = 0;
}

// opts.silentNpcs: sacar NPCs sin die()/loot (cruce de cuadrante / soft travel).
/** Saca de collidableObjects el proxy hit (collideMesh / lookCollider / gov) de un root. */
function scrubCollidableProxies(root) {
  if (!root || typeof collidableObjects === 'undefined' || !collidableObjects) return;
  function pull(o) {
    if (!o) return;
    const i = collidableObjects.indexOf(o);
    if (i > -1) collidableObjects.splice(i, 1);
  }
  try {
    if (root.userData && root.userData.collideMesh) pull(root.userData.collideMesh);
  } catch (e) {}
  try {
    if (typeof root.traverse === 'function') {
      root.traverse(function (o) {
        if (!o || !o.userData) return;
        if (o.userData.lookCollider || o.userData.govCollider ||
            (o.userData.isDoor && o !== root)) {
          pull(o);
        }
      });
    }
  } catch (e2) {}
  pull(root);
}

/** Colliders huérfanos: ya no cuelgan de scene (ghost AABB municipio/LOOK). */
function purgeOrphanColliders() {
  if (typeof collidableObjects === 'undefined' || !collidableObjects) return 0;
  if (typeof scene === 'undefined' || !scene) return 0;
  let removed = 0;
  for (let i = collidableObjects.length - 1; i >= 0; i--) {
    const o = collidableObjects[i];
    if (!o) {
      collidableObjects.splice(i, 1);
      removed++;
      continue;
    }
    let inScene = false;
    try {
      let p = o;
      while (p) {
        if (p === scene) { inScene = true; break; }
        p = p.parent;
      }
    } catch (e) { inScene = false; }
    if (inScene) continue;
    // No tocar ground activo (se limpia aparte si roomGround).
    if (roomGround && (o === roomGround.collider || o === roomGround.mesh)) continue;
    if (typeof groundMesh !== 'undefined' && o === groundMesh) continue;
    collidableObjects.splice(i, 1);
    removed++;
  }
  if (removed) {
    try { console.warn('[teardown] purged orphan colliders', removed); } catch (eL) {}
  }
  return removed;
}

function teardownLevel(opts) {
  opts = opts || {};
  const silentNpcs = opts.silentNpcs === true;
  try { if (typeof deactivateCombatLab === 'function') deactivateCombatLab(); } catch (e) {}
  try { if (typeof clearWorldContainers === 'function') clearWorldContainers(); } catch (e) {}
  try { if (typeof clearWorldZones === 'function') clearWorldZones(); } catch (e) {}
  try { if (typeof clearFactionAnchors === 'function') clearFactionAnchors(); } catch (e) {}
  try { if (typeof clearNeuralFauna === 'function') clearNeuralFauna(); } catch (e) {}
  try { if (typeof cancelPlacement === 'function') cancelPlacement(true); } catch (e) {}
  try { if (typeof decayingBlocks !== 'undefined' && decayingBlocks) decayingBlocks.length = 0; } catch (e) {}
  try { clearBlocks(); } catch (e) {}
  try { clearWorldProps(); } catch (e) {}
  try { workbenches.slice().forEach(function (w) { destroyBench(w, true); }); } catch (e) {}
  try { clearStructures(); } catch (e) {}
  try {
    placedStatics.slice().forEach(function (x) {
      scrubCollidableProxies(x.mesh);
      try { scene.remove(x.mesh); } catch (eRm) {}
    });
    placedStatics.length = 0;
  } catch (e) {}
  try {
    if (silentNpcs) clearNpcsSilent();
    else {
      npcs.slice().forEach(function (n) { try { n.die(); } catch (e) {} });
      npcs.length = 0;
    }
  } catch (e) {
    try { clearNpcsSilent(); } catch (e2) {}
  }
  try { clearActiveBullets(); } catch (e) {}
  try {
    if (typeof enemySpawns !== 'undefined' && enemySpawns) enemySpawns.length = 0;
  } catch (e) {}
  roomObjects.slice().forEach(function (o) {
    scrubCollidableProxies(o);
    try { scene.remove(o); } catch (e) {}
  });
  roomObjects = [];
  if (roomGround) {
    try {
      const i = collidableObjects.indexOf(roomGround.collider);
      if (i > -1) collidableObjects.splice(i, 1);
      roomGround.dispose();
    } catch (e) {}
    roomGround = null;
  }
  try { if (typeof clearFloorPatches === 'function') clearFloorPatches(); } catch (eFl) {}
  // Barrido final: collideMesh LOOK/gov que quedaron en el array sin parent en scene.
  try { purgeOrphanColliders(); } catch (ePurge) {}
  try { updateSpatialPartition(); } catch (e) {}
}

function placePlayerAt(sp) {
  if (typeof player === 'undefined' || !player) return;
  const x = (sp && typeof sp.x === 'number') ? sp.x : 0;
  const z = (sp && typeof sp.z === 'number') ? sp.z : 0;
  // Piso real del GroundTerrain (caja 0.25 centrada en y≈0 → top ~0.125).
  // Antes era halfHeight+2: al cruzar cuadrante el jugador nacía en el aire y caía.
  let groundTop = 0.125;
  try {
    if (roomGround && roomGround.collider) {
      const box = new THREE.Box3().setFromObject(roomGround.collider);
      if (box && isFinite(box.max.y)) groundTop = box.max.y;
    }
  } catch (e) {}
  const hh = (typeof player.halfHeight === 'number' && player.halfHeight > 0)
    ? player.halfHeight : 0.9;
  const y = (sp && typeof sp.y === 'number')
    ? sp.y
    : (groundTop + hh + 0.05);
  player.container.position.set(x, y, z);
  player.container.rotation.y = (sp && typeof sp.rot === 'number') ? sp.rot : Math.PI;
  try { player.velocity.set(0, 0, 0); } catch (e) {}
  try { player.isOnGround = true; } catch (e) {}
  try { player.updateColliderPosition(); } catch (e) {}
  try { player.updateColliderBox(); } catch (e) {}
  try { playerSpawnPos = player.container.position.clone(); } catch (e) {}
}

function inventoryLooksEmpty(inv) {
  if (!inv) return true;
  try {
    if ((inv.slots || []).some(Boolean)) return false;
    if ((inv.quickSlots || []).some(Boolean)) return false;
  } catch (e) { return true; }
  return true;
}

function resetPlayerInventory() {
  if (typeof player === 'undefined' || !player || !player.inventory) return;
  const inv = player.inventory;
  if (typeof inv.resetAll === 'function') inv.resetAll();
  else {
    inv.slots = new Array(INV_MAX_BAG_SLOTS).fill(null);
    inv.quickSlots = [null, null, null, null, null];
    inv.bagTier = 0;
    inv.equippedItem = null;
    inv.selectedSlot = 0;
    inv.craftedFlags = {};
    inv._keys = [];
  }
  try { player.heldItem = null; } catch (e) {}
  try { if (typeof detachOrphanToolModels === 'function') detachOrphanToolModels(); } catch (e) {}
  try { player.currentTool = TOOLS.HANDS; } catch (e) {}
  try { player.updateToolModelVisibility(); } catch (e) {}
  try { player.updateToolHUD(); } catch (e) {}
  try { inv.updateQuickSlotUI(); } catch (e) {}
  try { inv.updateAmmoUI(); } catch (e) {}
  try { inv.updateWeaponHUD(); } catch (e) {}
  try { updateResourceHUD(); } catch (e) {}
  try { updateActionButton(); } catch (e) {}
}

function updateLevelHUD(def) {
  if (!levelHudEl) {
    levelHudEl = document.createElement('div');
    levelHudEl.id = 'levelHud';
    levelHudEl.className = 'level-hud';
    document.body.appendChild(levelHudEl);
  }
  levelHudEl.textContent = '🗺 ' + (def.name || def.id);
  levelHudEl.style.display = 'block';
}

function fadeLevelTransition(cb) {
  let f = document.getElementById('levelFade');
  if (!f) {
    f = document.createElement('div');
    f.id = 'levelFade';
    f.className = 'level-fade';
    document.body.appendChild(f);
  }
  f.style.display = 'block';
  // force reflow then fade in
  void f.offsetWidth;
  f.style.opacity = '1';
  setTimeout(function () {
    try { cb(); } catch (e) { console.error(e); }
    setTimeout(function () {
      f.style.opacity = '0';
      setTimeout(function () { f.style.display = 'none'; }, 420);
    }, 80);
  }, 340);
}

// ------------------------------------------------------------
//  Snapshots por nivel de campaña (base, cofres y recursos)
//  Se guardan al salir de un mundo y al cerrar la pestaña para que
//  la base vuelva a aparecer al regresar por una puerta.
// ------------------------------------------------------------
function levelSnapshotKey(id) {
  return 'lagrieta_level_snapshot_' + id;
}
function quadrantSnapshotKey(qid) {
  return 'lagrieta_quadrant_snapshot_v1_' + qid;
}
function currentQuadrantSnapshotId() {
  try {
    if (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true) {
      if (window.__lagrietaQuadrantId) return String(window.__lagrietaQuadrantId);
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.quadrantId) return String(LEVEL.quadrantId);
    }
  } catch (e) {}
  return null;
}
function quadrantSnapshotSubset(data) {
  // Solo lo construido / modificado por el jugador dentro del cuadrante.
  // Tótems, anclas, zonas y spawns los reconstruye 34-host desde el control
  // territorial; si viajaran en el snapshot se duplicarían al volver.
  const src = data || {};
  const keepPlayer = (arr) => (Array.isArray(arr) ? arr : []).filter(d => !(d && d.baseMap));
  return {
    blocks: keepPlayer(src.blocks),
    items: keepPlayer(src.items),
    nodes: keepPlayer(src.nodes),
    benches: keepPlayer(src.benches),
    containers: keepPlayer(src.containers),
    stairs: keepPlayer(src.stairs),
    doors: keepPlayer(src.doors),
    statics: keepPlayer(src.statics),
    spawns: [],
    zones: [],
    totems: []
  };
}
function levelSnapshotEligible(def) {
  return !!(def && def.kind === 'campaign' && def.id);
}
function saveLevelSnapshot(id) {
  if (!id || typeof snapshotScene !== 'function') return false;
  if (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true) {
    // Snapshot por cuadrante: persiste lo construido sin pisar la campaña
    // ni mezclar objetos entre cuadrantes distintos.
    if (id !== 'mundo-1') return false;
    const qid = currentQuadrantSnapshotId();
    if (!qid) return false;
    try {
      const raw = snapshotScene();
      const data = quadrantSnapshotSubset(raw);
      localStorage.setItem(quadrantSnapshotKey(qid), JSON.stringify({
        v: 1, ts: Date.now(), qid: qid, data: data
      }));
      return true;
    } catch (e) {
      console.warn('No pude guardar el snapshot del cuadrante', qid, e);
      return false;
    }
  }
  if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.transientWorld) return false;
  if (typeof tutorialDone === 'function' && !tutorialDone()) return false;
  const def = resolveLevelDef(id);
  if (!levelSnapshotEligible(def)) return false;
  try {
    const data = snapshotScene();
    localStorage.setItem(levelSnapshotKey(id), JSON.stringify({ v: 1, ts: Date.now(), data: data }));
    return true;
  } catch (e) {
    console.warn('No pude guardar el snapshot del nivel', id, e);
    return false;
  }
}
function restoreLevelSnapshot(id) {
  if (!id || typeof applySceneData !== 'function') return false;
  if (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true) {
    // Restaurar únicamente el snapshot del cuadrante actual (clave por qid).
    if (id !== 'mundo-1') return false;
    const qid = currentQuadrantSnapshotId();
    if (!qid) return false;
    let qraw = null;
    try { qraw = localStorage.getItem(quadrantSnapshotKey(qid)); } catch (e) { return false; }
    if (!qraw) return false;
    try {
      const savedQ = JSON.parse(qraw);
      if (!savedQ || savedQ.v !== 1 || savedQ.qid !== qid || !savedQ.data) return false;
      applySceneData(quadrantSnapshotSubset(savedQ.data));
      return true;
    } catch (eQ) {
      console.warn('No pude restaurar el snapshot del cuadrante', qid, eQ);
      return false;
    }
  }
  if (typeof tutorialDone === 'function' && !tutorialDone()) return false;
  const def = resolveLevelDef(id);
  if (!levelSnapshotEligible(def)) return false;
  let raw = null;
  try { raw = localStorage.getItem(levelSnapshotKey(id)); } catch (e) { return false; }
  if (!raw) return false;
  try {
    const saved = JSON.parse(raw);
    if (!saved || saved.v !== 1 || !saved.data) return false;
    // La Grieta replaced roaming wave spawns with faction territories: old
    // snapshots must not bring the legacy enemySpawns back.
    if (def.id === 'mundo-1') saved.data.spawns = [];
    applySceneData(saved.data);
    return true;
  } catch (e) {
    console.warn('No pude restaurar el snapshot del nivel', id, e);
    return false;
  }
}
function _installLevelSnapshotHooks() {
  if (typeof window === 'undefined' || window.__lagrietaLevelSnapshotHooked) return;
  window.__lagrietaLevelSnapshotHooked = true;
  window.addEventListener('beforeunload', function () {
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current) saveLevelSnapshot(LEVEL.current);
    } catch (e) {}
  });
}

function loadLevel(id, opts) {
  opts = opts || {};
  const def = resolveLevelDef(id);
  if (!def) { try { lvToast('No encontré el mundo: ' + id); } catch (e) {} return; }
  LEVEL.transitioning = false;
  LEVEL.loading = true;
  // Semilla determinista para salas coop: todos los clientes generan el mismo mundo.
  const seedNum = (opts.seed != null && isFinite(Number(opts.seed))) ? (Number(opts.seed) >>> 0) : null;
  let restoreRandom = null;
  if (seedNum != null) {
    const originalRandom = Math.random;
    let s = seedNum || 1;
    Math.random = function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    restoreRandom = function () { Math.random = originalRandom; };
  }
  try {
    // Guardamos cómo quedó el mundo anterior (base, cofres, recursos) sólo si era local.
    // En modo cuadrante el guardado es explícito en el viaje/beforeunload: si
    // guardáramos acá, el rebuild inicial pisaría el snapshot con el mundo vacío.
    if (LEVEL.current && !LEVEL.transientWorld &&
        !(typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true)) {
      saveLevelSnapshot(LEVEL.current);
    }
    LEVEL.transientWorld = !!opts.transientWorld;
    try { if (typeof resetDirector === 'function') resetDirector(); } catch (e) {}
    // soft travel / cruzar cuadrante: silentNpcs evita loot y contadores de kill
    // mientras se barre la habitación anterior antes de construir la nueva.
    teardownLevel({
      silentNpcs: opts.silentTeardown === true || opts.silentNpcs === true ||
        (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true)
    });
    buildRoom(def);
    if (typeof def.build === 'function') {
      try { def.build(def); } catch (e) { console.error('build level ' + def.id, e); }
    } else if (def.content) {
      try { applySceneData(def.content); } catch (e) { console.error('apply content ' + def.id, e); }
    }
    // Si ya visitamos este mundo de campaña, volvemos a poner lo construido.
    // En una sala coop el mundo lo manda el host: opts.skipRestore evita mezclar la base local.
    // En modo cuadrante siempre restauramos el snapshot del qid actual (aislado).
    var quadrantRestore = (typeof window !== 'undefined' &&
      window.__lagrietaQuadrantMode === true && def.id === 'mundo-1');
    if (!opts.skipRestore || quadrantRestore) {
      try { restoreLevelSnapshot(def.id); } catch (e) { console.warn('restore snapshot', e); }
    }
    // Old snapshots predate the faction territories: restore any missing band.
    // En modo cuadrante no: el dueño real lo coloca 34-host.js.
    if (def.kind === 'campaign' && !(typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true)) {
      try { buildGrietaFactionTerritories(def, true); } catch (e) { console.warn('faction territories', e); }
    }
    // Ambiente (cielo / luz / oscuridad) y fauna neuronal del mundo
    try { if (typeof applyLevelAmbience === 'function') applyLevelAmbience(def); } catch (e) {}
    // Tutorial/lab: sin fauna. Capital urbana: sin fauna de harvest/ambiente.
    // Diferida si el menú madre sigue al frente (holdAtMenu).
    var skipFauna = def.kind === 'tutorial' || def.kind === 'lab' ||
      (typeof DIRECTOR !== 'undefined' && DIRECTOR && DIRECTOR.active) ||
      !!(opts.holdAtMenu || LEVEL.awaitingDeploy) ||
      (typeof isGovCapitalSession === 'function' && isGovCapitalSession());
    if (!skipFauna) {
      try {
        if (typeof spawnNeuralFauna === 'function') {
          spawnNeuralFauna(def);
        } else if (typeof FPS !== 'undefined' && FPS && typeof FPS.load === 'function') {
          var faunaLevelId = def.id;
          FPS.load('neural').then(function () {
            if (LEVEL.current === faunaLevelId && typeof spawnNeuralFauna === 'function' &&
                !LEVEL.awaitingDeploy) {
              spawnNeuralFauna(def);
            }
          }).catch(function (err) { console.warn('neural phase', err); });
        }
      } catch (e) {}
    }
    placePlayerAt(opts.spawn || def.spawn);

    const carryInventory = opts.preserveInventory === true;
    const isLab = def.kind === 'lab' || def.id === 'combat_lab';
    // Leaving / entering: clear lab flag unless this load is the lab itself.
    try {
      if (!isLab && typeof deactivateCombatLab === 'function') deactivateCombatLab();
    } catch (e) {}
    if (!carryInventory && def.resetInventory !== false) resetPlayerInventory();
    // Mochila: en soft-travel (misma sesión) preserveInventory mantiene la instancia.
    // Tras un hard reload con resume, la instancia nace vacía: hidratamos desde disco
    // si la bolsa/cinturón no tienen nada (sin pisar un carry en memoria).
    // Lab never restores the persistent profile (fixed loadout).
    if (!isLab && def.kind !== 'tutorial' && typeof player !== 'undefined' && player &&
        player.inventory && typeof player.inventory.restoreProfile === 'function') {
      try {
        if (!carryInventory) {
          player.inventory.restoreProfile();
        } else if (typeof inventoryLooksEmpty === 'function' ? inventoryLooksEmpty(player.inventory)
            : (!(player.inventory.slots || []).some(Boolean) && !(player.inventory.quickSlots || []).some(Boolean))) {
          player.inventory.restoreProfile();
        }
      } catch (e) {}
    }
    // Vuelta del gremio (hard reload capital): perfil + toast pendientes.
    if (!isLab) {
      try {
        var gProfRaw = sessionStorage.getItem('gremioLabInvProfile');
        if (gProfRaw && player && player.inventory && typeof player.inventory.applyProfile === 'function') {
          sessionStorage.removeItem('gremioLabInvProfile');
          player.inventory.applyProfile(JSON.parse(gProfRaw));
          try { player.inventory.updateQuickSlotUI(); } catch (eQui) {}
          try {
            if (typeof player.updateToolModelVisibility === 'function') player.updateToolModelVisibility();
          } catch (eVis) {}
          try { if (typeof player.updateToolHUD === 'function') player.updateToolHUD(); } catch (eHud) {}
        }
      } catch (eGremioInv) {}
      try {
        var gToast = sessionStorage.getItem('gremioLabReturnToast');
        if (gToast) {
          sessionStorage.removeItem('gremioLabReturnToast');
          setTimeout(function () {
            try {
              if (typeof lvToast === 'function') {
                lvToast(gToast === 'win' ? 'Volviste a la plaza · gremio OK' : 'Volviste a la plaza');
              }
            } catch (eToast) {}
          }, 700);
        }
      } catch (eGremioToast) {}
    }

    LEVEL.current = def.id;
    try { if (typeof netSetLevel === 'function') netSetLevel(def.id); } catch (e) {}
    try { localStorage.setItem('lagrieta_last_level', def.id); } catch (e) {}
    updateLevelHUD(def);

    // holdAtMenu / awaitingDeploy: mundo listo, menú madre al frente (Fase C).
    var hold = !!(opts.holdAtMenu || LEVEL.awaitingDeploy);
    if (hold) {
      LEVEL.awaitingDeploy = true;
      isGamePaused = true;
      try { document.exitPointerLock(); } catch (e) {}
      try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
      try { if (typeof refreshBuildBarVisibility === 'function') refreshBuildBarVisibility(); } catch (e) {}
      try { updateResourceHUD(); } catch (e) {}
    } else {
      LEVEL.awaitingDeploy = false;
      isGamePaused = false;
      hideMainMenu();
      try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
      try { if (typeof refreshBuildBarVisibility === 'function') refreshBuildBarVisibility(); } catch (e) {}
      try { updateResourceHUD(); } catch (e) {}
      try { lockPointer(); } catch (e) {}
      try { lvToast('📍 ' + def.name); } catch (e) {}
    }

    if (isLab && typeof onCombatLabLoaded === 'function') {
      try { onCombatLabLoaded(def); } catch (e) { console.error('combat lab load', e); }
    }
  } finally {
    LEVEL.loading = false;
    if (restoreRandom) restoreRandom();
  }
  // Recién acá la mochila queda marcada como persistente y se guarda.
  if (opts.from === 'tutorial' && def.id !== 'tutorial') markTutorialDone();
  // Primer mundo listo: soltar la pantalla de carga y habilitar la física.
  try { __fpsHideLoading(); } catch (e) {}
}

// Inicia la PARTIDA en un mundo: desactiva modo creador y estado de edición.
// Asegura fases lazy (playground/lab/campaign/neural) antes de construir.
// Sync cuando las fases ya están cargadas — callers (host totems/anchors,
// onlineEnsureLevel) asumen loadLevel terminado al retornar.
function playLevel(id, opts) {
  opts = opts || {};
  if (opts.holdAtMenu === false) {
    LEVEL.awaitingDeploy = false;
  } else if (LEVEL.awaitingDeploy && opts.holdAtMenu == null) {
    // Rebuilds (host) mientras el intro está abierto: no pointer-lock.
    opts.holdAtMenu = true;
  }
  try { if (typeof creatorMode !== 'undefined' && creatorMode && typeof setCreatorMode === 'function') setCreatorMode(false); } catch (e) {}
  LEVEL.working = null;

  function run() {
    loadLevel(id, opts);
  }

  if (typeof FPS !== 'undefined' && FPS && typeof FPS.ensureForLevel === 'function') {
    var ensureOpts = opts;
    if (FPS.phasesReadyForLevel && FPS.phasesReadyForLevel(id, ensureOpts)) {
      run();
      return Promise.resolve();
    }
    return FPS.ensureForLevel(id, ensureOpts).then(run).catch(function (err) {
      console.error('playLevel ensure', id, err);
      try {
        if (typeof lvToast === 'function') lvToast('No se pudo cargar el nivel');
        else if (typeof onlineToast === 'function') onlineToast('No se pudo cargar el nivel');
      } catch (eToast) {}
      // No llamar run(): loadLevel sin fases = escena a medias.
      throw err;
    });
  }
  run();
  return Promise.resolve();
}

// Al llegar por una puerta, aparece del otro lado de ESA puerta mirando al
// centro del mundo, para que se entienda por dónde entró y ver la próxima.
function arrivalSpawn(def, fromId) {  if (!def) return null;
  const half = (def.size || 100) / 2;
  const inset = 3;
  const doors = def.doors || {};
  let side = null;
  ['north', 'south', 'east', 'west'].forEach(function (s) {
    if (side || !doors[s]) return;
    const d = doors[s];
    const to = (typeof d === 'string') ? d : d.to;
    if (to === fromId) side = s;
  });
  // Si no hay puerta que conecte con el origen, usar una puerta al azar.
  if (!side) {
    side = ['north', 'south', 'east', 'west'].filter(function (s) { return !!doors[s]; })[0] || null;
  }
  if (!side) return null;
  if (side === 'north') return { x: 0, z: -(half - inset), rot: Math.PI };
  if (side === 'south') return { x: 0, z: (half - inset), rot: 0 };
  if (side === 'west') return { x: -(half - inset), z: 0, rot: -Math.PI / 2 };
  return { x: (half - inset), z: 0, rot: Math.PI / 2 }; // east
}

// El tile del jugador dentro del sector, derivado de su posición real en el
// arena 4x4. Al cruzar una puerta conservamos la coordenada del eje de viaje.
function tileIndexAtPlayer(def) {
  if (typeof player === 'undefined' || !player || !player.container) return null;
  const size = (def && def.size) || 160;
  const half = size / 2;
  const cell = size / 4;
  const pos = player.container.position;
  const tc = Math.max(0, Math.min(3, Math.floor((pos.x + half) / cell)));
  const tr = Math.max(0, Math.min(3, Math.floor((pos.z + half) / cell)));
  return tr * 4 + tc;
}

function tileAcrossSide(index, side) {
  if (index == null) return null;
  let tc = index % 4;
  let tr = Math.floor(index / 4);
  if (side === 'east') tc = 0;
  else if (side === 'west') tc = 3;
  else if (side === 'north') tr = 3;
  else if (side === 'south') tr = 0;
  return tr * 4 + tc;
}

function goThroughDoor(door) {
  if (LEVEL.transitioning) return;
  // Coop: portales entre mundos desynclean la sala — bloqueados (PR2 / portalDoorsInCoop).
  if (typeof onlineIsActive === 'function' && onlineIsActive() &&
      typeof ONLINE_CONFIG !== 'undefined' && ONLINE_CONFIG.portalDoorsInCoop === false) {
    try {
      if (typeof onlineToast === 'function') onlineToast('En coop las puertas-portal están bloqueadas');
      else if (typeof lvToast === 'function') lvToast('En coop las puertas-portal están bloqueadas');
    } catch (e) {}
    return;
  }
  // Preferir root LOOK (hoja/collider pueden no traer target).
  const rootDoor = (door && door.userData && door.userData.doorRoot) || door;
  const rootSpec = (rootDoor && rootDoor.userData && rootDoor.userData.target) ||
    (door && door.userData && door.userData.target);
  if (!rootSpec || !rootSpec.to) return;
  // Oficina municipal: pocket in-scene (no loadLevel / no tirar host cuadrante).
  if (rootSpec.to === 'gov_office' || rootSpec.to === 'gov_office_exit') {
    try {
      if (rootSpec.to === 'gov_office_exit') {
        if (typeof exitGovOfficePocket === 'function') exitGovOfficePocket();
        else if (typeof lvToast === 'function') lvToast('Salida de oficina no disponible');
      } else {
        if (typeof enterGovOfficePocket === 'function') enterGovOfficePocket();
        else if (typeof lvToast === 'function') lvToast('Oficina no cargada');
      }
    } catch (eOffice) {
      console.warn('[door] gov office pocket', eOffice);
    }
    return;
  }
  // Puerta entre cuadrantes: soft travel en la misma sesión (fade + loadLevel).
  // Fallback a full reload sólo si el host de cuadrante no está montado.
  if (rootSpec.quadrant) {
    try {
      const exitSide = (rootDoor.userData && rootDoor.userData.doorSide) ||
        (door.userData && door.userData.doorSide);
      const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' }[exitSide];
      const originTile = tileIndexAtPlayer(resolveLevelDef(LEVEL.current));
      const entryTile = tileAcrossSide(originTile, exitSide);
      const nextTile = entryTile != null ? entryTile : rootSpec.tile;
      // Dueño provisional del tile destino (sectores mixtos): cache del mapa.
      let tileOwnerHint = rootSpec.tileOwner || null;
      let ownerHint = rootSpec.owner || null;
      try {
        const wm = window.LaGrietaWorldMap;
        const control = wm && typeof wm.controlFor === 'function'
          ? wm.controlFor(rootSpec.quadrant) : null;
        if (control) {
          if (!ownerHint && control.faction) ownerHint = control.faction;
          if (nextTile != null && control.tiles && control.tiles[nextTile] &&
              control.tiles[nextTile].f) {
            tileOwnerHint = control.tiles[nextTile].f;
          } else if (!tileOwnerHint && control.faction) {
            tileOwnerHint = control.faction;
          }
        }
      } catch (e) {}
      // Guardrail: no “viajar” al mismo cuadrante (bug de target / vecinos).
      let hereQ = null;
      try {
        hereQ = (typeof window !== 'undefined' && window.__lagrietaQuadrantId) ||
          (window.__lagrietaQuadrantInfo && window.__lagrietaQuadrantInfo.quadrantId) ||
          null;
      } catch (eHere) { hereQ = null; }
      if (hereQ && rootSpec.quadrant === hereQ &&
          (nextTile == null || nextTile === (window.__lagrietaQuadrantInfo &&
            window.__lagrietaQuadrantInfo.tile))) {
        try {
          if (typeof lvToast === 'function') lvToast('Esa puerta no lleva a otro sector');
        } catch (eT) {}
        console.warn('[door] same-quadrant target blocked', rootSpec.quadrant);
        return;
      }
      const travelOpts = {
        quadrantId: rootSpec.quadrant,
        arrive: opposite || null,
        tile: nextTile != null ? nextTile : null,
        place: rootSpec.place || null,
        owner: ownerHint,
        tileOwner: tileOwnerHint,
        region: rootSpec.region || null
      };
      if (typeof window.__lagrietaTravelQuadrant === 'function') {
        try { playSound('door_open'); } catch (e) {}
        if (window.__lagrietaTravelQuadrant(travelOpts)) return;
      }
      // Fallback legacy: hard nav (mapa embed / host ausente).
      const url = new URL(window.location.href);
      ['owner', 'region', 'place', 'mode', 'session', 'arrive', 'tile'].forEach(function (key) {
        url.searchParams.delete(key);
      });
      url.searchParams.set('quadrant', rootSpec.quadrant);
      if (opposite) url.searchParams.set('arrive', opposite);
      if (nextTile != null) url.searchParams.set('tile', nextTile);
      if (rootSpec.owner) url.searchParams.set('owner', rootSpec.owner);
      if (rootSpec.region) url.searchParams.set('region', rootSpec.region);
      if (rootSpec.place) url.searchParams.set('place', rootSpec.place);
      url.searchParams.set('resume', '1');
      url.searchParams.set('from', 'door');
      window.__fpsLeaving = true;
      try {
        if (typeof suppressUnlockPause !== 'undefined') suppressUnlockPause = true;
      } catch (e) {}
      window.location.href = url.toString();
      return;
    } catch (e) {
      console.warn('No se pudo viajar al cuadrante vecino:', e);
    }
    return;
  }
  // Sin quadrant: portal entre niveles del FPS (tutorial/playground). Nunca
  // recargar mundo-1 “porque to:mundo-1” en modo cuadrante — eso te deja igual.
  if (typeof window !== 'undefined' && window.__lagrietaQuadrantMode === true &&
      rootSpec.to === 'mundo-1') {
    console.warn('[door] quadrant portal missing .quadrant; abort reload same world');
    try {
      if (typeof lvToast === 'function') lvToast('Puerta sin destino de cuadrante');
    } catch (eT2) {}
    return;
  }
  LEVEL.transitioning = true;
  const from = LEVEL.current;
  const dest = rootSpec.to;
  const spawn = rootSpec.spawn || arrivalSpawn(resolveLevelDef(dest), from) || null;
  try { playSound('door_open'); } catch (e) {}
  fadeLevelTransition(function () {
    loadLevel(dest, { spawn: spawn, from: from, preserveInventory: true });
  });
}

// ------------------------------------------------------------
//  Progreso (tutorial → login → crear mundo)
// ------------------------------------------------------------
function tutorialDone() {
  try { return localStorage.getItem('lagrieta_tutorial_done') === '1'; } catch (e) { return false; }
}
function markTutorialDone() {
  try { localStorage.setItem('lagrieta_tutorial_done', '1'); } catch (e) {}
  LEVEL.tutorialDone = true;
  // A partir de acá la mochila y las herramientas sobreviven a los cambios de mundo.
  try {
    if (typeof player !== 'undefined' && player && player.inventory &&
        typeof player.inventory.saveProfile === 'function') player.inventory.saveProfile();
  } catch (e) {}
  setTimeout(function () { try { showTutorialReward(); } catch (e) {} }, 900);
}
function showTutorialReward() {
  let m = document.getElementById('tutorialReward');
  if (!m) {
    m = document.createElement('div');
    m.id = 'tutorialReward';
    m.className = 'rg-overlay';
    document.body.appendChild(m);
  }
  m.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'rg-panel rg-modalbox narrow';
  panel.style.textAlign = 'center';
  const h = document.createElement('h2');
  h.className = 'rg-title';
  h.textContent = '🎉 ¡COMPLETASTE EL TUTORIAL!';
  panel.appendChild(h);

  const user = currentUser();
  const p = document.createElement('div');
  p.className = 'rg-hint';
  p.style.margin = '10px 0';
  p.textContent = user
    ? ('Sesión: ' + (user.displayName || user.email || 'tu cuenta') + '. Elegí cómo seguir.')
    : 'Ingresá con Google para guardar y publicar tus mundos, o seguí explorando sin cuenta.';
  panel.appendChild(p);

  const close = function () {
    m.style.display = 'none';
    isGamePaused = false;
    try { lockPointer(); } catch (e) {}
  };
  const play = function (id) {
    m.style.display = 'none';
    isGamePaused = false;
    playLevel(id);
  };

  const row = document.createElement('div');
  row.className = 'rg-menubtns';
  row.appendChild(lvBtn('▶ Continuar (La Grieta)', 'rg-btn-primary', function () {
    m.style.display = 'none';
    launchModoLaGrieta({ from: 'modos' });
  }));
  row.appendChild(lvBtn('🗺 Mis mundos', '', function () {
    m.style.display = 'none';
    isGamePaused = true;
    showMainMenu('mine');
  }));
  if (fpsCreatorAllowed()) {
    row.appendChild(lvBtn('➕ Crear mundo', '', function () {
      m.style.display = 'none';
      isGamePaused = true;
      showMainMenu('create');
    }));
  }
  panel.appendChild(row);

  const row2 = document.createElement('div');
  row2.className = 'rg-menubtns';
  row2.style.marginTop = '10px';
  if (!user) {
    row2.appendChild(lvBtn('Ingresar con Google', 'rg-btn-primary', function () { lvLogin(); }));
  }
  row2.appendChild(lvBtn('Seguir explorando', user ? '' : 'rg-btn-primary', close));
  panel.appendChild(row2);

  m.appendChild(panel);
  isGamePaused = true;
  try { document.exitPointerLock(); } catch (e) {}
  m.style.display = 'flex';
}

// ------------------------------------------------------------
//  Firestore
// ------------------------------------------------------------
function fbReady() {
  return !!(window.firebase && firebase.auth && firebase.firestore && firebase.apps && firebase.apps.length);
}
function currentUser() {
  try { return (fbReady() && firebase.auth().currentUser) || null; } catch (e) { return null; }
}
function fpsLevelsCol(uid) {
  return firebase.firestore().collection('fps').doc('levels').collection(uid);
}
function fpsSharedLevelsCol() {
  return firebase.firestore().collection('fpsSharedLevels');
}
function lvLogin() {
  if (!fbReady()) { try { lvToast('El login se está cargando...'); } catch (e) {} return; }
  const provider = new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(provider).catch(function (e) {
    console.error('login popup', e);
    try { firebase.auth().signInWithRedirect(provider); } catch (err) {}
  });
}
function lvLogout() {
  if (fbReady() && firebase.auth) firebase.auth().signOut().catch(function (e) { console.error(e); });
}
async function fsListUserLevels() {
  const user = currentUser();
  if (!user) return [];
  const snap = await fpsLevelsCol(user.uid).orderBy('updatedAt', 'desc').limit(50).get();
  const out = [];
  snap.forEach(function (doc) { out.push(defFromDoc(doc.id, doc.data())); });
  return out;
}
async function fsListSharedLevels() {
  const snap = await fpsSharedLevelsCol().orderBy('updatedAt', 'desc').limit(50).get();
  const out = [];
  snap.forEach(function (doc) { out.push(defFromDoc(doc.id, doc.data())); });
  return out;
}
async function fsSaveWorking() {
  const user = currentUser();
  if (!user) throw new Error('login');
  const w = LEVEL.working;
  if (!w) throw new Error('sin nivel');
  w.content = snapshotScene();
  const total = objectCount(w.content);
  if (total > 2000) throw new Error('muy grande (máx 2000)');
  await fpsLevelsCol(user.uid).doc(w.id).set({
    name: w.name, kind: 'user', size: w.size, spawn: w.spawn, doors: w.doors,
    resetInventory: w.resetInventory !== false, env: w.env || null, resourceLevel: w.resourceLevel || null, content: w.content,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(), owner: user.uid
  }, { merge: true });
  registerLevel(w);
  return w;
}
async function fsPublishWorking() {
  const user = currentUser();
  if (!user) throw new Error('login');
  const w = LEVEL.working;
  if (!w) throw new Error('sin nivel');
  w.content = snapshotScene();
  const total = objectCount(w.content);
  if (total > 2000) throw new Error('muy grande (máx 2000)');
  await fpsSharedLevelsCol().doc(w.id).set({
    name: w.name, kind: 'shared', size: w.size, spawn: w.spawn, doors: w.doors,
    resetInventory: w.resetInventory !== false, env: w.env || null, resourceLevel: w.resourceLevel || null, content: w.content, shared: true,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(), owner: user.uid,
    updatedByName: user.displayName || (user.email ? user.email.split('@')[0] : 'alguien')
  }, { merge: true });
  return w;
}
async function fsDownloadShared(id) {
  const snap = await fpsSharedLevelsCol().doc(id).get();
  if (!snap.exists) throw new Error('no existe');
  const def = defFromDoc(id, snap.data());
  registerLevel(def);
  if (!LEVEL.sharedLevels.find(function (l) { return l.id === id; })) LEVEL.sharedLevels.push(def);
  return def;
}
function objectCount(snap) {
  if (!snap) return 0;
  return (snap.blocks || []).length + (snap.items || []).length + (snap.nodes || []).length +
    (snap.benches || []).length + (snap.stairs || []).length + (snap.doors || []).length +
    (snap.spawns || []).length + (snap.statics || []).length + (snap.totems || []).length;
}

// ------------------------------------------------------------
//  Menú principal / gestor de niveles
// ------------------------------------------------------------
function mainMenuEl() {
  let m = document.getElementById('mainMenu');
  if (!m) {
    m = document.createElement('div');
    m.id = 'mainMenu';
    m.className = 'rg-overlay';
    document.body.appendChild(m);
  }
  return m;
}
// Tema visual del menú por bando (menu-flavor.css → body[data-bando]).
function applyMenuBando(factionKey) {
  var map = {
    peronia: 'peronia',
    chetoslovakia: 'chetoslovaquia',
    franjaDegrassa: 'franja'
  };
  var key = 'neutro';
  try {
    if (factionKey && map[factionKey]) key = map[factionKey];
    else {
      var p = new URLSearchParams(window.location.search);
      var owner = p.get('owner') || p.get('tileOwner') || '';
      if (map[owner]) key = map[owner];
    }
  } catch (e) {}
  try { document.body.setAttribute('data-bando', key); } catch (e) {}
  try { if (typeof LaGrietaHud !== 'undefined' && typeof LaGrietaHud.refresh === 'function') LaGrietaHud.refresh(); } catch (e) {}
  var labels = {
    neutro: 'SIN BANDO',
    peronia: 'PERONIA',
    chetoslovaquia: 'CHETOSLOVAQUIA',
    franja: 'FRANJA DEGRASSA'
  };
  return labels[key] || 'SIN BANDO';
}
window.applyMenuBando = applyMenuBando;

// ---- Menú madre v2 (plan UX): JUGAR · TUTORIAL · MODOS · SOCIAL · OPCIONES ----
function normalizeMotherView(view) {
  var v = view || 'jugar';
  if (v === 'home' || v === 'start') return 'jugar';
  return v;
}
function motherFamilyOf(view) {
  var v = normalizeMotherView(view);
  if (v === 'jugar' || v === 'tutorial' || v === 'modos' || v === 'social' ||
      v === 'opciones' || v === 'exit-confirm') return v;
  if (v === 'mine' || v === 'online' || v === 'community' || v === 'create' || v === 'editorial') {
    return 'social';
  }
  return 'jugar';
}
function motherSessionTitle() {
  try {
    var p = new URLSearchParams(window.location.search);
    var place = p.get('place');
    var mode = p.get('mode') || '';
    var names = {
      conurbano: 'Conurbano Profundo',
      lujania: 'Lujania',
      chetohills: 'Cheto Hills',
      esperanza: 'Villa Esperanza'
    };
    if (place && names[place]) {
      var modeLabel = mode === 'attack' ? 'Ataque' : (mode === 'defend' ? 'Defensa' : '');
      return names[place] + (modeLabel ? (' · ' + modeLabel) : '');
    }
    if (window.__lagrietaQuadrantMode) return 'Territorio · Cuadrante';
    if (window.__lagrietaQuadrantInfo && window.__lagrietaQuadrantInfo.title) {
      return String(window.__lagrietaQuadrantInfo.title);
    }
  } catch (e) {}
  return 'La Grieta';
}
function motherDeploy() {
  // CTA JUGAR: desplegar sesión ya cargada (o playLevel si aún no hay mundo).
  if (LEVEL.awaitingDeploy && LEVEL.current && !LEVEL.loading) {
    LEVEL.awaitingDeploy = false;
    try { hideMainMenu(); } catch (e) {}
    try { isGamePaused = false; } catch (e) {}
    try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
    try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
    try {
      var def = resolveLevelDef(LEVEL.current);
      lvToast('📍 ' + ((def && def.name) || motherSessionTitle()));
    } catch (e) {}
    return;
  }
  // Cuadrante/capital: el mundo lo arma 34-host. No caer a campaña (soloStart).
  if (fpsHasQuadrantParam() || (typeof window !== 'undefined' && window.__lagrietaQuadrantMode)) {
    try { window.__lagrietaQuadrantMode = true; } catch (e0) {}
    if (LEVEL.current && !LEVEL.loading) {
      LEVEL.awaitingDeploy = false;
      try { hideMainMenu(); } catch (e1) {}
      try { isGamePaused = false; } catch (e2) {}
      try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e3) {}
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e4) {}
      return;
    }
    // Host todavía no cargó: mantener menú; reintentar deploy en breve.
    LEVEL.awaitingDeploy = true;
    try { showMainMenu('jugar'); } catch (e5) {}
    try {
      setTimeout(function () {
        try {
          if (LEVEL.awaitingDeploy && LEVEL.current && !LEVEL.loading &&
              typeof motherDeploy === 'function') {
            motherDeploy();
          }
        } catch (e6) {}
      }, 400);
    } catch (e7) {}
    return;
  }
  LEVEL.awaitingDeploy = false;
  try { hideMainMenu(); } catch (e) {}
  try { isGamePaused = false; } catch (e) {}
  if (LEVEL.current && !LEVEL.loading) {
    try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
    return;
  }
  // Sin cuadrante en URL: capital del bando (no campaña pelada).
  try {
    if (typeof launchModoLaGrieta === 'function') {
      launchModoLaGrieta({ from: 'modos' });
      return;
    }
  } catch (eCap) {
    console.error('motherDeploy capital', eCap);
  }
  try { playLevel(soloStartLevelId()); } catch (e) {
    console.error('motherDeploy', e);
  }
}
function showMainMenu(view) {
  try { applyMenuBando(); } catch (e) {}
  LEVEL.menuOpen = true;
  LEVEL.menuView = normalizeMotherView(view || 'jugar');
  isGamePaused = true;
  try { document.exitPointerLock(); } catch (e) {}
  try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
  mainMenuEl().style.display = 'flex';
  renderMainMenu();
  refreshMenuLevels();
  try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (e) {}
}
function hideMainMenu() {
  LEVEL.menuOpen = false;
  const m = document.getElementById('mainMenu');
  if (m) m.style.display = 'none';
  try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (e) {}
}
function renderMainMenu() {
  // Sacar opciones compartidas del DOM del madre ANTES de wipe (si no, se pierden).
  try {
    if (typeof returnSharedOptionsToPause === 'function') returnSharedOptionsToPause();
  } catch (e) {}
  const m = mainMenuEl();
  m.innerHTML = '';
  const shell = document.createElement('div');
  shell.className = 'rg-panel rg-shell rg-menu-shell';

  const family = motherFamilyOf(LEVEL.menuView);

  // ---- Rail: 5 familias + pie Volver a La Grieta ----
  const rail = document.createElement('aside');
  rail.className = 'rg-rail';
  const brand = document.createElement('div');
  brand.className = 'rg-rail-brand';
  brand.textContent = 'LA GRIETA';
  rail.appendChild(brand);
  const bandoLabel = applyMenuBando();
  const sub = document.createElement('div');
  sub.className = 'rg-rail-sub rg-rail-bando';
  sub.textContent = 'BANDO: ' + bandoLabel;
  rail.appendChild(sub);

  const nav = document.createElement('nav');
  nav.className = 'rg-rail-nav';
  [
    ['jugar', '▶', 'Jugar'],
    ['tutorial', '🎓', 'Tutorial'],
    ['modos', '⚔', 'Modos'],
    ['social', '👥', 'Social'],
    ['opciones', '⚙️', 'Opciones']
  ].forEach(function (item) {
    const view = item[0], icon = item[1], label = item[2];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rg-rail-btn' + (family === view ? ' on' : '');
    b.innerHTML = '<span class="rg-rail-ico">' + icon + '</span><span>' + label + '</span>';
    b.addEventListener('click', function () {
      LEVEL.menuView = view;
      renderMainMenu();
    });
    nav.appendChild(b);
  });
  rail.appendChild(nav);

  const foot = document.createElement('div');
  foot.className = 'rg-rail-foot';
  const u = currentUser();
  const who = document.createElement('div');
  who.className = 'rg-rail-user';
  who.textContent = u ? ('👤 ' + (u.displayName || u.email || u.uid)) : 'Modo invitado';
  foot.appendChild(who);
  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'rg-rail-btn rg-rail-exit' + (LEVEL.menuView === 'exit-confirm' ? ' on' : '');
  exitBtn.innerHTML = '<span class="rg-rail-ico">🚪</span><span>Volver a La Grieta</span>';
  exitBtn.title = 'Cerrar el FPS y volver al sitio.';
  exitBtn.addEventListener('click', function () {
    LEVEL.menuView = 'exit-confirm';
    renderMainMenu();
  });
  foot.appendChild(exitBtn);
  rail.appendChild(foot);
  shell.appendChild(rail);

  // ---- Contenido + SISTEMA ----
  const main = document.createElement('main');
  main.className = 'rg-shell-main';
  main.appendChild(mainMenuHeader(family));
  const body = document.createElement('div');
  body.id = 'mainMenuBody';
  body.className = 'rg-shell-body';
  main.appendChild(body);
  shell.appendChild(main);
  m.appendChild(shell);

  const view = normalizeMotherView(LEVEL.menuView);
  if (view === 'exit-confirm') renderExitConfirm(body);
  else if (view === 'tutorial') renderTutorialFamily(body);
  else if (view === 'modos') renderModosFamily(body);
  else if (view === 'social') renderSocialFamily(body);
  else if (view === 'opciones') renderMotherOptions(body);
  else if (view === 'mine') renderMine(body);
  else if (view === 'online') {
    if (typeof FPS !== 'undefined' && FPS && typeof FPS.ensureOnline === 'function' &&
        !FPS.isPhaseLoaded('online')) {
      body.innerHTML = '<div class="rg-hint">Cargando multijugador…</div>';
      FPS.ensureOnline().then(function () { renderMainMenu(); })
        .catch(function (err) {
          console.error('online phase', err);
          body.innerHTML = '<div class="rg-hint">No se pudo cargar multijugador.</div>';
        });
    } else {
      renderOnlineMenu(body);
    }
  }
  else if (view === 'community') renderCommunity(body);
  else if (view === 'create') {
    if (fpsCreatorAllowed()) renderCreateForm(body); else renderCreatorAdminOnly(body);
  }
  else if (view === 'editorial') {
    if (fpsCreatorAllowed()) renderEditorView(body); else renderCreatorAdminOnly(body);
  }
  else renderPlayIntro(body);
}
function renderCreatorAdminOnly(body) {
  const h = document.createElement('div');
  h.className = 'rg-hint';
  h.textContent = 'El modo construccion y el editor de mundos son solo para administradores.';
  body.appendChild(h);
}
function mainMenuHeader(family) {
  const head = document.createElement('div');
  head.className = 'rg-shell-head';
  const title = document.createElement('h2');
  title.className = 'rg-title';
  const labels = {
    jugar: 'Jugar',
    tutorial: 'Tutorial',
    modos: 'Modos',
    social: 'Social',
    opciones: 'Opciones',
    'exit-confirm': 'Volver a La Grieta',
    mine: 'Mis mundos',
    online: 'Con amigos',
    community: 'Comunidad',
    create: 'Crear mundo',
    editorial: 'Editar mundo'
  };
  const view = normalizeMotherView(LEVEL.menuView);
  title.textContent = labels[view] || 'LA GRIETA';
  head.appendChild(title);

  const system = document.createElement('div');
  system.className = 'rg-system';
  system.setAttribute('role', 'toolbar');
  system.setAttribute('aria-label', 'Accesos rápidos');
  const fam = family || motherFamilyOf(LEVEL.menuView);
  [
    ['jugar', '▶', 'Jugar'],
    ['tutorial', '🎓', 'Tutorial'],
    ['modos', '⚔', 'Modos'],
    ['social', '👥', 'Social'],
    ['opciones', '⚙️', 'Opciones']
  ].forEach(function (item) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rg-system-btn' + (fam === item[0] ? ' on' : '');
    b.title = item[2];
    b.setAttribute('aria-label', item[2]);
    b.textContent = item[1];
    b.addEventListener('click', function () {
      LEVEL.menuView = item[0];
      renderMainMenu();
    });
    system.appendChild(b);
  });
  head.appendChild(system);
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'mainMenuCloseBtn';
  closeBtn.className = 'rg-close-btn';
  closeBtn.title = 'Cerrar menú y jugar';
  closeBtn.setAttribute('aria-label', 'Cerrar menú');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', function () {
    try {
      if (typeof motherDeploy === 'function') motherDeploy();
      else {
        hideMainMenu();
        isGamePaused = false;
        if (typeof lockPointer === 'function') lockPointer();
      }
    } catch (e) {}
  });
  head.appendChild(closeBtn);
  return head;
}
function renderPlayIntro(body) {
  const wrap = document.createElement('div');
  wrap.className = 'rg-play-intro';
  const kicker = document.createElement('div');
  kicker.className = 'rg-home-kicker';
  // Sin datos de cuadrante en el madre (van a ESC → Jugador / Argenlandia).
  kicker.textContent = 'La Grieta';
  wrap.appendChild(kicker);
  const slogan = document.createElement('div');
  slogan.className = 'rg-home-title rg-home-slogan';
  slogan.innerHTML = 'Explora &amp; Craftea.<br>Construye &amp; Combate.<br>Comercia &amp; Conquista!';
  wrap.appendChild(slogan);
  const desc = document.createElement('div');
  desc.className = 'rg-home-desc';
  desc.textContent = 'Esta es tu sesión. Defendé el ancla de tu capital. ESC abre el menú de partida.';
  wrap.appendChild(desc);
  const foot = document.createElement('div');
  foot.className = 'rg-play-intro-foot rg-play-intro-foot-center';
  const cta = document.createElement('button');
  cta.type = 'button';
  cta.className = 'rg-btn rg-btn-primary rg-play-cta rg-play-cta-pulse';
  cta.textContent = 'JUGAR';
  cta.addEventListener('click', function () { motherDeploy(); });
  foot.appendChild(cta);
  wrap.appendChild(foot);
  body.appendChild(wrap);
}
function renderTutorialFamily(body) {
  const wrap = document.createElement('div');
  wrap.className = 'rg-play-intro';
  const kicker = document.createElement('div');
  kicker.className = 'rg-home-kicker';
  kicker.textContent = 'Tutorial';
  wrap.appendChild(kicker);
  const title = document.createElement('div');
  title.className = 'rg-home-title';
  title.textContent = tutorialDone() ? 'Ya completaste el tutorial' : 'Aprendé lo básico';
  wrap.appendChild(title);
  const desc = document.createElement('div');
  desc.className = 'rg-home-desc';
  desc.textContent = tutorialDone()
    ? 'Los modos de práctica y la campaña están en MODOS.'
    : 'Juntá recursos, crafteá y levantá tu primera base. Después volvés al menú.';
  wrap.appendChild(desc);
  const foot = document.createElement('div');
  foot.className = 'rg-play-intro-foot rg-play-intro-foot-center';
  if (tutorialDone()) {
    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'rg-btn rg-btn-primary rg-play-cta rg-play-cta-pulse';
    cta.textContent = 'MODOS';
    cta.addEventListener('click', function () {
      LEVEL.menuView = 'modos';
      renderMainMenu();
    });
    foot.appendChild(cta);
  } else {
    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'rg-btn rg-btn-primary rg-play-cta rg-play-cta-pulse';
    cta.textContent = 'EMPEZAR';
    cta.addEventListener('click', function () {
      LEVEL.awaitingDeploy = false;
      playLevel('tutorial', { holdAtMenu: false });
    });
    foot.appendChild(cta);
  }
  wrap.appendChild(foot);
  body.appendChild(wrap);
}
function renderModeListItem(parent, icon, label, blurb, onClick, locked) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'rg-mode-row' + (locked ? ' is-locked' : '');
  row.disabled = !!locked;
  const ico = document.createElement('span');
  ico.className = 'rg-mode-row-ico';
  ico.textContent = icon;
  row.appendChild(ico);
  const text = document.createElement('span');
  text.className = 'rg-mode-row-text';
  const name = document.createElement('strong');
  name.textContent = label;
  text.appendChild(name);
  const hint = document.createElement('span');
  hint.textContent = locked ? ('Bloqueado · ' + blurb) : blurb;
  text.appendChild(hint);
  row.appendChild(text);
  if (!locked && typeof onClick === 'function') row.addEventListener('click', onClick);
  parent.appendChild(row);
}
function renderModosFamily(body) {
  const list = document.createElement('div');
  list.className = 'rg-mode-list';
  renderModeListItem(list, '▶', 'Modo La Grieta', 'Capital de tu bando · mismo path que JUGAR.', function () {
    LEVEL.awaitingDeploy = false;
    launchModoLaGrieta({ from: 'modos' });
  });
  renderModeListItem(list, '🎓', 'Tutorial', 'Repetir el aprendizaje básico.', function () {
    LEVEL.awaitingDeploy = false;
    playLevel('tutorial', { holdAtMenu: false });
  });
  renderModeListItem(list, '⚔', 'Combat Lab', 'Práctica de combate sin meta de mapa.', function () {
    LEVEL.awaitingDeploy = false;
    playLevel('combat_lab', { holdAtMenu: false });
  });
  renderModeListItem(
    list, '🧪', 'Playground', 'Mundo libre de prueba.',
    function () {
      LEVEL.awaitingDeploy = false;
      playLevel('playground', { holdAtMenu: false });
    },
    !fpsFeatureUnlocked('playground')
  );
  renderModeListItem(
    list, '➕', 'Crear mundo', 'Abrí el editor (mismo destino que en Social).',
    function () { LEVEL.menuView = 'create'; renderMainMenu(); },
    !fpsFeatureUnlocked('create')
  );
  body.appendChild(list);
}
function renderSocialFamily(body) {
  const list = document.createElement('div');
  list.className = 'rg-mode-list';
  renderModeListItem(
    list, '👥', 'Con amigos', 'Salas coop · crear o unirse por código.',
    function () { LEVEL.menuView = 'online'; renderMainMenu(); },
    !fpsFeatureUnlocked('online')
  );
  renderModeListItem(
    list, '🗺', 'Mis mundos', 'Mundos guardados y en edición.',
    function () { LEVEL.menuView = 'mine'; renderMainMenu(); refreshMenuLevels(); },
    !fpsFeatureUnlocked('mine')
  );
  renderModeListItem(
    list, '🌐', 'Comunidad', 'Mundos publicados por otros.',
    function () { LEVEL.menuView = 'community'; renderMainMenu(); refreshMenuLevels(); },
    !fpsFeatureUnlocked('community')
  );
  renderModeListItem(
    list, '➕', 'Crear mundo', 'Mismo editor que en Modos.',
    function () { LEVEL.menuView = 'create'; renderMainMenu(); },
    !fpsFeatureUnlocked('create')
  );
  body.appendChild(list);
}
function renderExitConfirm(body) {
  const wrap = document.createElement('div');
  wrap.className = 'rg-play-intro';
  const title = document.createElement('div');
  title.className = 'rg-home-title';
  title.textContent = '¿Volver a La Grieta?';
  wrap.appendChild(title);
  const desc = document.createElement('div');
  desc.className = 'rg-home-desc';
  desc.textContent = 'Se cierra el FPS y volvés al sitio. Tu mundo local se guarda antes de salir.';
  wrap.appendChild(desc);
  const foot = document.createElement('div');
  foot.className = 'rg-play-intro-foot rg-exit-actions';
  foot.appendChild(lvBtn('Quedarme', '', function () {
    LEVEL.menuView = 'jugar';
    renderMainMenu();
  }));
  foot.appendChild(lvBtn('Confirmar salida', 'rg-btn-primary', function () {
    if (typeof fpsExitToSite === 'function') fpsExitToSite();
  }));
  wrap.appendChild(foot);
  body.appendChild(wrap);
}
function renderMotherOptions(body) {
  // Mismo panel que ESC → Opciones (un solo DOM reubicado).
  const mount = document.createElement('div');
  mount.id = 'motherOptionsMount';
  mount.className = 'rg-settings-mount';
  body.appendChild(mount);
  try {
    if (!pauseMenu && typeof createPauseMenu === 'function') pauseMenu = createPauseMenu();
  } catch (e) {}
  if (typeof mountSharedOptionsInto === 'function') {
    mountSharedOptionsInto(mount);
  } else {
    mount.innerHTML = '<div class="rg-hint">No se pudo cargar Opciones.</div>';
  }
}
/** @deprecated Home ensalada — reemplazado por renderPlayIntro / familias. */
function renderHome(body) {
  renderPlayIntro(body);
}
// Entrada única al multijugador: crear sala, unirse por código o gestionar
// la sala activa. Vive en el menú principal (no en el menú de pausa) para que
// "Jugar con amigos" sea un destino claro y no un truco de pausa.
function renderOnlineMenu(body) {
  const hero = document.createElement('div');
  hero.className = 'rg-home-hero';
  const kicker = document.createElement('div');
  kicker.className = 'rg-home-kicker';
  kicker.textContent = 'Multijugador cooperativo';
  hero.appendChild(kicker);
  const title = document.createElement('div');
  title.className = 'rg-home-title';
  title.textContent = 'JUGÁ CON AMIGOS';
  hero.appendChild(title);
  const desc = document.createElement('div');
  desc.className = 'rg-home-desc';
  desc.innerHTML = 'Creá una sala y compartí el <b>código</b> o el <b>link</b>. ' +
    'La partida corre en el mundo del host y se sincroniza por Firebase: no hace falta servidor dedicado. ' +
    'Para jugar solo, volvé a <b>Jugar</b> o <b>Mis mundos</b>.';
  hero.appendChild(desc);
  body.appendChild(hero);

  // --- Estado de sesión ---
  const auth = document.createElement('div');
  auth.id = 'mmOnlineAuth';
  auth.className = 'rg-section';
  auth.style.marginTop = '12px';
  const authHint = document.createElement('div');
  authHint.id = 'mmOnlineAuthHint';
  authHint.className = 'rg-hint';
  auth.appendChild(authHint);
  const authBtn = document.createElement('button');
  authBtn.id = 'mmOnlineLoginBtn';
  authBtn.type = 'button';
  authBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
  authBtn.textContent = 'Ingresar con Google';
  authBtn.addEventListener('click', function () { lvLogin(); });
  auth.appendChild(authBtn);
  body.appendChild(auth);

  // --- Crear / unirse ---
  const setup = document.createElement('div');
  setup.id = 'mmOnlineSetup';
  setup.className = 'rg-home-grid';
  setup.style.marginTop = '14px';

  const createCard = document.createElement('div');
  createCard.className = 'rg-home-card';
  const createTitle = document.createElement('h3');
  createTitle.textContent = 'Crear sala';
  createCard.appendChild(createTitle);
  const createDesc = document.createElement('p');
  createDesc.textContent = 'Vos sos el host. Elegí el mundo, creá la sala y pasale el código a tus amigos.';
  createCard.appendChild(createDesc);
  const levelRow = document.createElement('div');
  levelRow.className = 'rg-menubtns';
  levelRow.style.justifyContent = 'flex-start';
  levelRow.style.marginTop = '8px';
  const levelSel = document.createElement('select');
  levelSel.id = 'mmOnlineLevel';
  levelSel.className = 'rg-select';
  const defs = (typeof LEVEL !== 'undefined' && LEVEL.defs) ? LEVEL.defs : {};
  Object.keys(defs).forEach(function (id) {
    const def = defs[id];
    if (!def || def.kind === 'user' || def.shared || def.kind === 'tutorial') return;
    const o = document.createElement('option');
    o.value = id;
    o.textContent = def.name || id;
    levelSel.appendChild(o);
  });
  if (!levelSel.options.length) {
    const o = document.createElement('option');
    o.value = 'mundo-1';
    o.textContent = 'La Grieta';
    levelSel.appendChild(o);
  }
  levelSel.value = 'mundo-1';
  levelRow.appendChild(levelSel);
  createCard.appendChild(levelRow);
  const createRow = document.createElement('div');
  createRow.className = 'rg-menubtns';
  createRow.style.justifyContent = 'flex-start';
  const createBtn = document.createElement('button');
  createBtn.id = 'mmOnlineCreateBtn';
  createBtn.type = 'button';
  createBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
  createBtn.textContent = 'Crear sala';
  createBtn.addEventListener('click', function () {
    const id = levelSel.value || 'mundo-1';
    try { onlineCreateRoom({ levelId: id }); } catch (e) {}
  });
  createRow.appendChild(createBtn);
  createCard.appendChild(createRow);
  setup.appendChild(createCard);

  const joinCard = document.createElement('div');
  joinCard.className = 'rg-home-card';
  const joinTitle = document.createElement('h3');
  joinTitle.textContent = 'Unirme a una sala';
  joinCard.appendChild(joinTitle);
  const joinDesc = document.createElement('p');
  joinDesc.textContent = 'Pegá el código de 6 caracteres que te pasó el host, o abrí el link de invitación.';
  joinCard.appendChild(joinDesc);
  const joinRow = document.createElement('div');
  joinRow.className = 'rg-menubtns';
  joinRow.style.justifyContent = 'flex-start';
  joinRow.style.marginTop = '8px';
  const joinInput = document.createElement('input');
  joinInput.id = 'mmOnlineJoinCode';
  joinInput.type = 'text';
  joinInput.maxLength = 6;
  joinInput.placeholder = 'CÓDIGO';
  joinInput.autocomplete = 'off';
  joinInput.className = 'rg-select';
  joinInput.style.width = '130px';
  joinInput.style.textTransform = 'uppercase';
  joinInput.addEventListener('keydown', function (ev) {
    ev.stopPropagation();
    if (ev.key === 'Enter') { try { onlineJoinFromMenuInput(); } catch (e) {} }
  });
  const joinBtn = document.createElement('button');
  joinBtn.id = 'mmOnlineJoinBtn';
  joinBtn.type = 'button';
  joinBtn.className = 'rg-btn rg-btn-small';
  joinBtn.textContent = 'Unirme';
  joinBtn.addEventListener('click', function () { try { onlineJoinFromMenuInput(); } catch (e) {} });
  joinRow.appendChild(joinInput);
  joinRow.appendChild(joinBtn);
  joinCard.appendChild(joinRow);
  setup.appendChild(joinCard);
  body.appendChild(setup);

  // --- Sala activa ---
  const panel = document.createElement('div');
  panel.id = 'mmOnlinePanel';
  panel.className = 'rg-home-card';
  panel.style.display = 'none';
  panel.style.marginTop = '14px';
  const panelTitle = document.createElement('h3');
  panelTitle.textContent = 'Tu sala';
  panel.appendChild(panelTitle);
  const codeRow = document.createElement('div');
  codeRow.className = 'rg-stats';
  codeRow.innerHTML = 'Código: <b id="mmOnlineCode">—</b> ';
  const copyCode = document.createElement('button');
  copyCode.type = 'button';
  copyCode.className = 'rg-btn rg-btn-small';
  copyCode.textContent = 'Copiar código';
  copyCode.addEventListener('click', function () { try { onlineCopyCode(); } catch (e) {} });
  codeRow.appendChild(copyCode);
  const copyInvite = document.createElement('button');
  copyInvite.type = 'button';
  copyInvite.className = 'rg-btn rg-btn-small rg-btn-primary';
  copyInvite.textContent = 'Copiar link';
  copyInvite.addEventListener('click', function () { try { onlineCopyInvite(); } catch (e) {} });
  codeRow.appendChild(copyInvite);
  panel.appendChild(codeRow);
  const roleEl = document.createElement('div');
  roleEl.id = 'mmOnlineRole';
  roleEl.className = 'rg-hint';
  panel.appendChild(roleEl);
  const stateEl = document.createElement('div');
  stateEl.id = 'mmOnlineState';
  stateEl.className = 'rg-stats';
  panel.appendChild(stateEl);
  const playersEl = document.createElement('div');
  playersEl.id = 'mmOnlinePlayers';
  playersEl.className = 'rg-hint';
  panel.appendChild(playersEl);
  const actionsRow = document.createElement('div');
  actionsRow.className = 'rg-menubtns';
  actionsRow.style.justifyContent = 'flex-start';
  actionsRow.style.marginTop = '10px';
  const readyBtn = document.createElement('button');
  readyBtn.id = 'mmOnlineReadyBtn';
  readyBtn.type = 'button';
  readyBtn.className = 'rg-btn rg-btn-small';
  readyBtn.textContent = 'Estoy listo';
  readyBtn.addEventListener('click', function () { try { onlineSetReady(); } catch (e) {} });
  const startBtn = document.createElement('button');
  startBtn.id = 'mmOnlineStartBtn';
  startBtn.type = 'button';
  startBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
  startBtn.textContent = 'Iniciar partida';
  startBtn.addEventListener('click', function () { try { onlineStartGame(); } catch (e) {} });
  const enterBtn = document.createElement('button');
  enterBtn.id = 'mmOnlineEnterBtn';
  enterBtn.type = 'button';
  enterBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
  enterBtn.textContent = 'Volver al juego';
  enterBtn.style.display = 'none';
  enterBtn.addEventListener('click', function () { try { onlineEnterGame(); } catch (e) {} });
  const leaveBtn = document.createElement('button');
  leaveBtn.id = 'mmOnlineLeaveBtn';
  leaveBtn.type = 'button';
  leaveBtn.className = 'rg-btn rg-btn-small rg-btn-danger';
  leaveBtn.textContent = 'Salir de la sala';
  leaveBtn.addEventListener('click', function () { try { onlineLeaveRoom(); } catch (e) {} });
  actionsRow.appendChild(readyBtn);
  actionsRow.appendChild(startBtn);
  actionsRow.appendChild(enterBtn);
  actionsRow.appendChild(leaveBtn);
  panel.appendChild(actionsRow);
  body.appendChild(panel);

  const footNote = document.createElement('div');
  footNote.className = 'rg-hint';
  footNote.style.marginTop = '12px';
  footNote.textContent = 'Mientras esperás en el lobby podés seguir en el menú. Cuando el host inicia, todos entran juntos al mismo mundo.';
  body.appendChild(footNote);

  setTimeout(function () { try { onlineRefreshUI(); } catch (e) {} }, 60);
}

function renderMine(body) {
  const localHint = document.createElement('div');
  localHint.className = 'rg-hint';
  localHint.style.marginBottom = '8px';
  localHint.innerHTML = 'Tus mundos guardados para jugar solo. Para una sala coop en vivo, usá <b>Con amigos</b>.';
  body.appendChild(localHint);
  if (!currentUser()) {
    const h = document.createElement('div');
    h.className = 'rg-hint';
    h.textContent = 'Ingresá con Google para ver y guardar tus mundos.';
    body.appendChild(h);
    body.appendChild(lvBtn('Ingresar con Google', 'rg-btn-primary', function () { lvLogin(); }));
    return;
  }
  const tools = document.createElement('div');
  tools.className = 'rg-menubtns';
  if (fpsCreatorAllowed()) tools.appendChild(lvBtn('➕ Crear mundo', 'rg-btn-primary', function () { LEVEL.menuView = 'create'; renderMainMenu(); }));
  tools.appendChild(lvBtn('🔄 Actualizar', 'rg-btn-small', function () { refreshMenuLevels(true); }));
  body.appendChild(tools);

  const list = document.createElement('div');
  list.id = 'mineList';
  body.appendChild(list);
  if (LEVEL.menuBusy) { list.textContent = 'Cargando...'; return; }

  // Mundo en edición sin guardar (para que no "desaparezca")
  let hasAny = false;
  if (LEVEL.working && !LEVEL.userLevels.some(function (l) { return l.id === LEVEL.working.id; })) {
      const w = LEVEL.working;
      const card = document.createElement('div');
      card.className = 'rg-card';
      const name = document.createElement('span');
      name.className = 'rg-card-name';
      name.textContent = '🆕 ' + (w.name || 'sin nombre') + ' · sin guardar';
      card.appendChild(name);
      card.appendChild(lvBtn('💾 Guardar', 'rg-btn-small rg-btn-primary', function () { saveWorkingFromPause(false); }));
      if (fpsCreatorAllowed()) card.appendChild(lvBtn('✎', 'rg-btn-small', function () { LEVEL.menuView = 'editorial'; renderMainMenu(); }));
      list.appendChild(card);
      hasAny = true;
  }

  LEVEL.userLevels.forEach(function (def) { list.appendChild(levelCard(def, 'user')); hasAny = true; });
  if (!hasAny) list.innerHTML = '<div class="rg-hint">Todavía no tenés mundos. Creá uno.</div>';
}
function renderCommunity(body) {
  const communityHint = document.createElement('div');
  communityHint.className = 'rg-hint';
  communityHint.style.marginBottom = '8px';
  communityHint.innerHTML = 'Mundos publicados para jugar cuando quieras. Para salas coop en vivo, usá <b>Con amigos</b>.';
  body.appendChild(communityHint);
  if (!fbReady()) {
    const h = document.createElement('div');
    h.className = 'rg-hint';
    h.textContent = 'Los servicios online se están cargando...';
    body.appendChild(h);
    return;
  }
  if (!currentUser()) {
    const h = document.createElement('div');
    h.className = 'rg-hint';
    h.textContent = 'Ingresá con Google para ver y jugar mundos de la Comunidad.';
    body.appendChild(h);
    body.appendChild(lvBtn('Ingresar con Google', 'rg-btn-primary', function () { lvLogin(); }));
    return;
  }
  const tools = document.createElement('div');
  tools.className = 'rg-menubtns';
  tools.appendChild(lvBtn('🔄 Actualizar', 'rg-btn-small', function () { refreshMenuLevels(true); }));
  body.appendChild(tools);
  const list = document.createElement('div');
  list.id = 'sharedList';
  body.appendChild(list);
  if (LEVEL.menuBusy) { list.textContent = 'Cargando...'; return; }
  if (!LEVEL.sharedLevels.length) { list.innerHTML = '<div class="rg-hint">Nadie publicó niveles todavía. ¡Sé el primero!</div>'; return; }
  LEVEL.sharedLevels.forEach(function (def) { list.appendChild(levelCard(def, 'shared')); });
}
// Borra un mundo por completo: doc propio + copia pública + datos de red (RTDB).
function deleteWorld(def) {
  if (!def || !def.id) return;
  if (!confirm('¿Borrar "' + def.name + '"? Se elimina de tus mundos y de la Comunidad.')) return;
  const u = currentUser();
  if (!u) { alert('Ingresá con Google para borrar mundos.'); return; }
  Promise.all([
    fpsLevelsCol(u.uid).doc(def.id).delete(),
    // Si nunca se publicó, el doc no existe y la regla puede negarlo: lo ignoramos.
    fpsSharedLevelsCol().doc(def.id).delete().catch(function () {})
  ]).then(function () {
    // Only the owner's own player node can be removed (RTDB no longer allows wiping the level tree).
    try {
      if (typeof netPlayerRef !== 'undefined' && netPlayerRef && LEVEL.current === def.id) netPlayerRef.remove();
    } catch (e) {}
    LEVEL.userLevels = LEVEL.userLevels.filter(function (l) { return l.id !== def.id; });
    LEVEL.sharedLevels = LEVEL.sharedLevels.filter(function (l) { return l.id !== def.id; });
    delete LEVEL.defs[def.id];
    if (LEVEL.working && LEVEL.working.id === def.id) LEVEL.working = null;
    try { lvToast('Mundo eliminado'); } catch (e) {}
    if (LEVEL.current === def.id) { try { playLevel('playground'); return; } catch (e) {} }
    renderMainMenu();
  }).catch(function (e) { alert('No se pudo borrar: ' + e.message); });
}
function levelCard(def, kind) {
  const card = document.createElement('div');
  card.className = 'rg-card';
  const name = document.createElement('span');
  name.className = 'rg-card-name';
  let extra = '';
  try { if (def.resourceLevel && typeof resourceLevelLabel === 'function') extra = ' · ' + resourceLevelLabel(def.resourceLevel); } catch (e) {}
  name.textContent = def.name + ' · ' + (def.size || 100) + '²' + extra;
  card.appendChild(name);
  if (kind === 'user') {
    card.appendChild(lvBtn('▶', 'rg-btn-small rg-btn-primary', function () { playLevel(def.id); }));
      if (fpsCreatorAllowed()) {
        card.appendChild(lvBtn('✎', 'rg-btn-small', function () { LEVEL.working = def; LEVEL.menuView = 'editorial'; renderMainMenu(); }));
        card.appendChild(lvBtn('📤', 'rg-btn-small', function () {
          LEVEL.working = def;
          fsPublishWorking().then(function () { try { lvToast('Publicado'); } catch (e) {} })
            .catch(function (e) { alert('No se pudo publicar: ' + e.message); });
        }));
      }
    card.appendChild(lvBtn('🗑', 'rg-btn-small rg-btn-danger', function () { deleteWorld(def); }));
  } else {
    card.appendChild(lvBtn('▶ Jugar', 'rg-btn-small rg-btn-primary', function () {
      fsDownloadShared(def.id).then(function (d) { playLevel(d.id); })
        .catch(function (e) { alert('No se pudo bajar: ' + e.message); });
    }));
    if (fpsCreatorAllowed()) card.appendChild(lvBtn('➕ Clonar', 'rg-btn-small', function () {
      fsDownloadShared(def.id).then(function (d) {
        LEVEL.working = {
          id: 'lv_' + Date.now().toString(36), name: d.name + ' (copia)', kind: 'user',
          size: d.size, spawn: d.spawn, doors: d.doors, resetInventory: d.resetInventory, env: d.env || null, resourceLevel: d.resourceLevel || null, content: d.content
        };
        registerLevel(LEVEL.working);
        loadLevel(LEVEL.working.id);
        try { if (typeof setCreatorMode === 'function') setCreatorMode(true); } catch (e) {}
        try { if (typeof grantCreatorHammer === 'function') grantCreatorHammer(); } catch (e) {}
      }).catch(function (e) { alert('No se pudo clonar: ' + e.message); });
    }));
    const u = currentUser();
    if (u && def.owner === u.uid) {
      card.appendChild(lvBtn('🗑', 'rg-btn-small rg-btn-danger', function () { deleteWorld(def); }));
    }
  }
  return card;
}
const ENV_OPTIONS = [
  ['', 'Ciclo día/noche (auto)'],
  ['day', 'Día claro'],
  ['dawn', 'Amanecer'],
  ['dusk', 'Atardecer'],
  ['night', 'Noche cerrada (oscuro)'],
  ['blood', 'Cielo de sangre'],
  ['void', 'Surreal (vacío)']
];
function renderEnvSelector(parent, value) {
  const row = document.createElement('div');
  row.className = 'rg-keys-row';
  const label = document.createElement('span');
  label.className = 'rg-rownote';
  label.textContent = 'Ambiente';
  const sel = document.createElement('select');
  sel.className = 'rg-select';
  ENV_OPTIONS.forEach(function (o) {
    const opt = document.createElement('option');
    opt.value = o[0];
    opt.textContent = o[1];
    sel.appendChild(opt);
  });
  sel.value = value || '';
  row.appendChild(label);
  row.appendChild(sel);
  parent.appendChild(row);
  return sel;
}
const RESOURCE_LEVEL_OPTIONS = [
  ['none', 'Sin recursos'],
  ['low', 'Pocos'],
  ['normal', 'Normal'],
  ['high', 'Abundantes'],
  ['abundant', 'Exuberantes']
];
function renderResourceSelector(parent, value, getSize) {
  const row = document.createElement('div');
  row.className = 'rg-keys-row';
  const label = document.createElement('span');
  label.className = 'rg-rownote';
  label.textContent = 'Recursos';
  const sel = document.createElement('select');
  sel.className = 'rg-select';
  RESOURCE_LEVEL_OPTIONS.forEach(function (o) {
    const opt = document.createElement('option');
    opt.value = o[0];
    opt.textContent = o[1];
    sel.appendChild(opt);
  });
  sel.value = value || 'none';
  const info = document.createElement('span');
  info.className = 'rg-rownote';
  function refresh() {
    const s = (typeof getSize === 'function' && getSize()) || 100;
    let n = 0;
    try { n = (typeof resourceTargetCount === 'function') ? resourceTargetCount(s, sel.value) : 0; } catch (e) {}
    info.textContent = n > 0 ? ('≈ ' + n + ' nodos + sueltos') : '';
  }
  sel.addEventListener('change', refresh);
  refresh();
  row.appendChild(label);
  row.appendChild(sel);
  row.appendChild(info);
  parent.appendChild(row);
  return sel;
}
function renderCreateForm(body) {
  const hint = document.createElement('div');
  hint.className = 'rg-hint';
  hint.textContent = 'Elegí el tamaño y las puertas. Después entrás al modo creador: construí y guardá desde el menú de pausa (pestaña "Jugar" → 💾 Guardar mundo).';
  body.appendChild(hint);

  const nameRow = document.createElement('div');
  nameRow.className = 'rg-keys-row';
  const nl = document.createElement('span'); nl.className = 'rg-rownote'; nl.textContent = 'Nombre';
  const nameIn = document.createElement('input'); nameIn.className = 'rg-input'; nameIn.value = 'Mi mundo';
  nameRow.appendChild(nl); nameRow.appendChild(nameIn);
  body.appendChild(nameRow);

  const sizeRow = document.createElement('div');
  sizeRow.className = 'rg-keys-row';
  const sl = document.createElement('span'); sl.className = 'rg-rownote'; sl.textContent = 'Tamaño';
  const sizeSel = document.createElement('select'); sizeSel.className = 'rg-select';
  [['60', 'Chico 60²'], ['100', 'Mediano 100²'], ['160', 'Grande 160²'], ['220', 'Enorme 220²']]
    .forEach(function (o) { const opt = document.createElement('option'); opt.value = o[0]; opt.textContent = o[1]; sizeSel.appendChild(opt); });
  sizeSel.value = '160';
  sizeRow.appendChild(sl); sizeRow.appendChild(sizeSel);
  body.appendChild(sizeRow);

  const doorSelects = renderDoorSelectors(body, {});
  const envSel = renderEnvSelector(body, '');
  const resourceSel = renderResourceSelector(body, 'normal', function () { return parseInt(sizeSel.value, 10) || 100; });
  sizeSel.addEventListener('change', function () { try { resourceSel.dispatchEvent(new Event('change')); } catch (e) {} });

  const resetRow = document.createElement('label');
  resetRow.className = 'rg-rownote';
  resetRow.style.display = 'block';
  const resetChk = document.createElement('input'); resetChk.type = 'checkbox'; resetChk.checked = true;
  resetRow.appendChild(resetChk);
  resetRow.appendChild(document.createTextNode(' Empezar con inventario vacío'));
  body.appendChild(resetRow);

  const row = document.createElement('div');
  row.className = 'rg-menubtns';
  row.appendChild(lvBtn('Crear y editar', 'rg-btn-primary', function () {
    const doors = collectDoorTargets(doorSelects);
    createNewWorldFromForm(nameIn.value.trim() || 'Mi mundo', parseInt(sizeSel.value, 10) || 100, doors, resetChk.checked, envSel.value || null, resourceSel.value || 'normal');
  }));
  body.appendChild(row);
}
function renderEditorView(body) {
  const def = LEVEL.working;
  if (!def) {
    body.innerHTML = '<div class="rg-hint">No hay nivel en edición.</div>';
    return;
  }
  const hint = document.createElement('div');
  hint.className = 'rg-hint';
  hint.textContent = 'Cambiá el tamaño o las puertas y aplicá. El contenido que construiste se conserva.';
  body.appendChild(hint);

  const nameRow = document.createElement('div');
  nameRow.className = 'rg-keys-row';
  const nl = document.createElement('span'); nl.className = 'rg-rownote'; nl.textContent = 'Nombre';
  const nameIn = document.createElement('input'); nameIn.className = 'rg-input'; nameIn.value = def.name || 'Mi mundo';
  nameRow.appendChild(nl); nameRow.appendChild(nameIn);
  body.appendChild(nameRow);

  const sizeRow = document.createElement('div');
  sizeRow.className = 'rg-keys-row';
  const sl = document.createElement('span'); sl.className = 'rg-rownote'; sl.textContent = 'Tamaño';
  const sizeSel = document.createElement('select'); sizeSel.className = 'rg-select';
  [60, 100, 160, 220].forEach(function (n) {
    const opt = document.createElement('option'); opt.value = String(n); opt.textContent = n + '²';
    if ((def.size || 100) === n) opt.selected = true;
    sizeSel.appendChild(opt);
  });
  sizeRow.appendChild(sl); sizeRow.appendChild(sizeSel);
  body.appendChild(sizeRow);

  const doorSelects = renderDoorSelectors(body, def.doors || {});
  const envSel = renderEnvSelector(body, def.env || '');
  const resourceSel = renderResourceSelector(body, def.resourceLevel || 'none', function () { return parseInt(sizeSel.value, 10) || def.size || 100; });
  sizeSel.addEventListener('change', function () { try { resourceSel.dispatchEvent(new Event('change')); } catch (e) {} });

  const resetRow = document.createElement('label');
  resetRow.className = 'rg-rownote';
  resetRow.style.display = 'block';
  const resetChk = document.createElement('input'); resetChk.type = 'checkbox'; resetChk.checked = def.resetInventory !== false;
  resetRow.appendChild(resetChk);
  resetRow.appendChild(document.createTextNode(' Empezar con inventario vacío'));
  body.appendChild(resetRow);

  const row = document.createElement('div');
  row.className = 'rg-menubtns';
  row.appendChild(lvBtn('💾 Guardar', 'rg-btn-primary', function () {
    def.name = nameIn.value.trim() || def.name;
    def.size = parseInt(sizeSel.value, 10) || def.size;
    def.doors = collectDoorTargets(doorSelects);
    def.resetInventory = resetChk.checked;
    def.env = envSel.value || null;
    def.resourceLevel = resourceSel.value || 'none';
    LEVEL.working = def;
    fsSaveWorking().then(function () {
      try { lvToast('Nivel guardado'); } catch (e) {}
      hideMainMenu(); isGamePaused = false;
      loadLevel(def.id);
    }).catch(function (e) {
      alert(e.message === 'login' ? 'Ingresá con Google para guardar' : ('No se pudo guardar: ' + e.message));
    });
  }));
  row.appendChild(lvBtn('💾 Aplicar al mundo', '', function () {
    def.name = nameIn.value.trim() || def.name;
    def.size = parseInt(sizeSel.value, 10) || def.size;
    def.doors = collectDoorTargets(doorSelects);
    def.resetInventory = resetChk.checked;
    def.env = envSel.value || null;
    def.resourceLevel = resourceSel.value || 'none';
    LEVEL.working = def;
    applyWorkingRoom(def);
    hideMainMenu(); isGamePaused = false;
    try { lockPointer(); } catch (e) {}
  }));
  row.appendChild(lvBtn('📤 Publicar', 'rg-btn-warn', function () {
    def.name = nameIn.value.trim() || def.name;
    def.size = parseInt(sizeSel.value, 10) || def.size;
    def.doors = collectDoorTargets(doorSelects);
    def.resetInventory = resetChk.checked;
    def.env = envSel.value || null;
    def.resourceLevel = resourceSel.value || 'none';
    LEVEL.working = def;
    fsSaveWorking().then(function () { return fsPublishWorking(); }).then(function () {
      try { lvToast('Publicado en Comunidad'); } catch (e) {}
    }).catch(function (e) {
      alert(e.message === 'login' ? 'Ingresá con Google para publicar' : ('No se pudo publicar: ' + e.message));
    });
  }));
  row.appendChild(lvBtn('🎯 Spawn acá', 'rg-btn-small', function () {
    if (typeof player === 'undefined' || !player) return;
    def.spawn = { x: Math.round(player.container.position.x * 100) / 100, z: Math.round(player.container.position.z * 100) / 100, rot: player.container.rotation.y };
    LEVEL.working = def;
    try { lvToast('Spawn fijado en tu posición'); } catch (e) {}
  }));
  row.appendChild(lvBtn('♻ Recursos', 'rg-btn-small', function () {
    def.size = parseInt(sizeSel.value, 10) || def.size;
    def.resourceLevel = resourceSel.value || 'none';
    LEVEL.working = def;
    let gen = { nodes: 0, loose: 0 };
    try { if (typeof generateWorldResources === 'function') gen = generateWorldResources(def, { clear: true }) || gen; } catch (e) {}
    try {
      lvToast(gen.nodes > 0
        ? ('Recursos regenerados: ' + gen.nodes + ' nodos + ' + gen.loose + ' sueltos')
        : 'Recursos automáticos quitados');
    } catch (e) {}
  }));
  body.appendChild(row);

  const note = document.createElement('div');
  note.className = 'rg-hint';
  note.style.marginTop = '6px';
  note.textContent = 'Tip: usá el Modo Creador (pestaña Crear del menú de pausa) para poner bloques y objetos.';
  body.appendChild(note);
}
function renderDoorSelectors(body, doors) {
  const wrap = document.createElement('div');
  wrap.className = 'rg-doorwrap';
  const sides = [['north', 'Norte ↑'], ['south', 'Sur ↓'], ['east', 'Este →'], ['west', 'Oeste ←']];
  const out = {};
  sides.forEach(function (s) {
    const side = s[0];
    const row = document.createElement('div');
    row.className = 'rg-keys-row';
    const lab = document.createElement('span'); lab.className = 'rg-rownote'; lab.textContent = 'Puerta ' + s[1];
    const sel = document.createElement('select'); sel.className = 'rg-select';
    const none = document.createElement('option'); none.value = ''; none.textContent = '— sin puerta —'; sel.appendChild(none);
    const pg = document.createElement('option'); pg.value = 'playground'; pg.textContent = 'Playground'; sel.appendChild(pg);
    const tut = document.createElement('option'); tut.value = 'tutorial'; tut.textContent = 'Tutorial'; sel.appendChild(tut);
    Object.keys(LEVEL.defs).forEach(function (id) {
      if (id === 'playground' || id === 'tutorial' || id === 'mundo-1' || id === 'mundo-2') return;
      const o = document.createElement('option'); o.value = id; o.textContent = (LEVEL.defs[id].name || id); sel.appendChild(o);
    });
    const cur = doors[side];
    if (cur && cur.to) sel.value = cur.to;
    row.appendChild(lab); row.appendChild(sel);
    wrap.appendChild(row);
    out[side] = sel;
  });
  body.appendChild(wrap);
  return out;
}
function collectDoorTargets(selects) {
  const doors = {};
  Object.keys(selects).forEach(function (side) {
    const v = selects[side].value;
    if (v) doors[side] = { to: v };
  });
  return doors;
}
function createNewWorldFromForm(name, size, doors, resetInventory, env, resourceLevel) {
  LEVEL.working = {
    id: 'lv_' + Date.now().toString(36), name: name, kind: 'user',
    size: size, spawn: { x: 0, z: 0, rot: Math.PI }, doors: doors,
    resetInventory: resetInventory, env: env || null, resourceLevel: resourceLevel || 'normal', content: null
  };
  registerLevel(LEVEL.working);
  loadLevel(LEVEL.working.id);
  let gen = { nodes: 0, loose: 0 };
  try {
    if (typeof generateWorldResources === 'function') gen = generateWorldResources(LEVEL.working, { clear: true }) || gen;
  } catch (e) {}
  try { if (typeof setCreatorMode === 'function') setCreatorMode(true); } catch (e) {}
  try { if (typeof grantCreatorHammer === 'function') grantCreatorHammer(); } catch (e) {}
  try {
    lvToast((gen.nodes > 0 ? ('Recursos: ' + gen.nodes + ' nodos + ' + gen.loose + ' sueltos. ') : '') +
      'Para guardar: ESC → pestaña "Jugar" → 💾 Guardar mundo.');
  } catch (e) {}
}
function applyWorkingRoom(def) {
  const content = snapshotScene();
  teardownLevel();
  buildRoom(def);
  try { applySceneData(content); } catch (e) { console.error(e); }
  try { if (typeof applyLevelAmbience === 'function') applyLevelAmbience(def); } catch (e) {}
  placePlayerAt(def.spawn);
  updateLevelHUD(def);
  registerLevel(def);
}
async function refreshMenuLevels(force) {
  LEVEL.menuBusy = true;
  if (LEVEL.menuView === 'mine' || LEVEL.menuView === 'community') renderMainMenu();
  try {
    if (fbReady() && currentUser()) {
      LEVEL.userLevels = await fsListUserLevels();
      if (LEVEL.menuView === 'community' || force) LEVEL.sharedLevels = await fsListSharedLevels();
    }
  } catch (e) { console.warn('No pude listar niveles', e); }
  LEVEL.menuBusy = false;
  if (LEVEL.menuOpen) renderMainMenu();
}
function getLastLevelId() {
  try { return localStorage.getItem('lagrieta_last_level'); } catch (e) { return null; }
}

// Nivel de campaña donde retomar. Ignora tutorial/playground/lab y mundos
// de usuario para que "Jugar solo" siempre caiga en la campaña.
function soloStartLevelId() {
  const last = getLastLevelId();
  const def = last ? resolveLevelDef(last) : null;
  if (def && def.kind === 'campaign') return last;
  return 'mundo-1';
}

/** Bando para lanzar capital (mismo criterio que site JUGAR / gremio return). */
function resolveFactionKeyForCapital() {
  function norm(k) {
    if (!k) return null;
    try {
      if (typeof LaGrietaFactions !== 'undefined' && LaGrietaFactions && LaGrietaFactions.normalize) {
        return LaGrietaFactions.normalize(k) || null;
      }
    } catch (e) {}
    var s = String(k).trim();
    if (s === 'peronia' || s === 'chetoslovakia' || s === 'franjaDegrassa') return s;
    if (s === 'red') return 'peronia';
    if (s === 'blue') return 'chetoslovakia';
    if (s === 'yellow') return 'franjaDegrassa';
    return null;
  }
  try {
    var p = new URLSearchParams(window.location.search);
    var fromUrl = norm(p.get('owner') || p.get('tileOwner') || p.get('devFaction') || p.get('faction'));
    if (fromUrl) return fromUrl;
  } catch (e0) {}
  try {
    var dev = window.LaGrietaDevAuth;
    if (dev && typeof dev.getAlignment === 'function') {
      var a = norm(dev.getAlignment());
      if (a) return a;
    }
  } catch (e1) {}
  try {
    if (typeof getPlayerFaction === 'function') {
      var band = norm(getPlayerFaction());
      if (band) return band;
    }
  } catch (e2) {}
  try {
    var rawPos = localStorage.getItem('lagrieta_lastpos_v1');
    if (rawPos) {
      var pos = JSON.parse(rawPos);
      var o = pos && norm(pos.owner);
      if (o) return o;
    }
  } catch (e3) {}
  return 'franjaDegrassa';
}

/**
 * Modo La Grieta / Continuar: capital del bando (34-host), no playLevel('mundo-1') pelado.
 * Mismo bootstrap que site JUGAR y Volver a la plaza del gremio.
 */
function launchModoLaGrieta(opts) {
  opts = opts || {};
  var fromTag = opts.from || 'modos';
  var F = (typeof LaGrietaFactions !== 'undefined') ? LaGrietaFactions : null;
  var faction = resolveFactionKeyForCapital();
  var params = (F && typeof F.playParamsForCapital === 'function')
    ? F.playParamsForCapital(faction)
    : null;
  if (!params || !params.quadrant) {
    try {
      if (typeof lvToast === 'function') lvToast('No hay capital para el bando');
    } catch (eT) {}
    return false;
  }
  // Reanudar última posición de cuadrante (espejo site openGame).
  try {
    var savedPos = null;
    var rawPos = localStorage.getItem('lagrieta_lastpos_v1');
    if (rawPos) savedPos = JSON.parse(rawPos);
    if (savedPos && savedPos.mode === 'quadrant' && savedPos.quadrantId &&
        (!savedPos.ts || (Date.now() - savedPos.ts) < 30 * 24 * 3600 * 1000)) {
      params = Object.assign({}, params, {
        quadrant: savedPos.quadrantId,
        tile: savedPos.tile != null ? savedPos.tile : params.tile,
        px: savedPos.x,
        pz: savedPos.z,
        py: savedPos.y,
        pyaw: savedPos.yaw
      });
      if (savedPos.owner) params.owner = savedPos.owner;
      if (savedPos.place) params.place = savedPos.place;
      else delete params.place;
    }
  } catch (ePos) {}

  // Ya en ese cuadrante con host: solo desplegar (sin reload).
  try {
    var cur = new URLSearchParams(window.location.search);
    var sameQ = cur.get('quadrant') && String(cur.get('quadrant')) === String(params.quadrant);
    if (sameQ && window.__lagrietaQuadrantMode && LEVEL && LEVEL.current === 'mundo-1' &&
        !LEVEL.loading) {
      LEVEL.awaitingDeploy = false;
      try { hideMainMenu(); } catch (eH) {}
      try { isGamePaused = false; } catch (eP) {}
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
      } catch (ePm) {}
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (eL) {}
      try {
        if (typeof lvToast === 'function') lvToast('📍 ' + motherSessionTitle());
      } catch (eToast) {}
      return true;
    }
  } catch (eSame) {}

  try {
    var u = new URL(window.location.href);
    ['owner', 'region', 'place', 'mode', 'session', 'arrive', 'tile', 'resume', 'from',
      'px', 'pz', 'py', 'pyaw', 'quadrant', 'tileOwner'].forEach(function (k) {
      u.searchParams.delete(k);
    });
    Object.keys(params).forEach(function (k) {
      if (params[k] != null && params[k] !== '') u.searchParams.set(k, String(params[k]));
    });
    u.searchParams.set('resume', '1');
    u.searchParams.set('from', fromTag);
    // Conservar / reinyectar betatest local.
    try {
      var curQ = new URLSearchParams(window.location.search);
      if (curQ.get('devAuth') === '1' || (window.LaGrietaDevAuth && window.LaGrietaDevAuth.isActive &&
          window.LaGrietaDevAuth.isActive())) {
        u.searchParams.set('devAuth', '1');
        u.searchParams.set('devFaction', faction);
      } else if (curQ.get('devAuth')) {
        u.searchParams.set('devAuth', curQ.get('devAuth'));
        if (curQ.get('devFaction')) u.searchParams.set('devFaction', curQ.get('devFaction'));
      }
    } catch (eDev) {}
    try { window.__fpsLeaving = true; } catch (eLeave) {}
    try { LEVEL.awaitingDeploy = false; } catch (eAd) {}
    location.assign(u.toString());
    return true;
  } catch (eAssign) {
    console.error('launchModoLaGrieta', eAssign);
    try {
      if (typeof lvToast === 'function') lvToast('No se pudo abrir la capital');
    } catch (eT2) {}
    return false;
  }
}

// ¿Llegamos a mitad de sesión in-FPS? (puerta entre cuadrantes / resume)
// En ese caso NO reabrir el menú madre: el jugador ya estaba jugando.
function fpsShouldResumeInWorld() {
  try {
    var params = new URLSearchParams(window.location.search);
    if (!params.get('quadrant')) return false;
    var arrive = (params.get('arrive') || '').toLowerCase();
    if (arrive === 'north' || arrive === 'south' || arrive === 'east' || arrive === 'west') return true;
    if (params.get('resume') === '1') return true;
    var from = (params.get('from') || '').toLowerCase();
    if (from === 'door' || from === 'fps-map' || from === 'fps' || from === 'gremio' || from === 'modos') return true;
  } catch (e) {}
  return false;
}

// Arranque: carga el mundo y deja el menú madre (JUGAR) al frente.
// El CTA JUGAR (motherDeploy) recién hace pointer-lock / despausa.
// Excepción: cruce de puerta / resume → entrar directo al mundo.
function fpsHasQuadrantParam() {
  try {
    return !!(new URLSearchParams(window.location.search).get('quadrant'));
  } catch (e) {
    return false;
  }
}

function fpsAutoStartSolo() {
  function runSolo() {
    try {
    // Modo cuadrante: host muta doors/spawn y hace UN solo loadLevel.
    // Si acá también cargamos, el mundo se rebuildéa dos veces al entrar.
    var quadrantBoot = false;
    try {
      quadrantBoot = !!(typeof window !== 'undefined' && window.__lagrietaQuadrantMode) ||
        fpsHasQuadrantParam();
      if (quadrantBoot && typeof window !== 'undefined') {
        window.__lagrietaQuadrantMode = true;
      }
    } catch (e) { quadrantBoot = false; }
    if (quadrantBoot) {
      if (fpsShouldResumeInWorld()) {
        LEVEL.awaitingDeploy = false;
        try { hideMainMenu(); } catch (e) {}
        try {
          if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
        } catch (e) {}
      } else {
        LEVEL.awaitingDeploy = true;
        showMainMenu('jugar');
      }
      try { window.__lagrietaQuadrantAwaitHostLoad = true; } catch (e) {}
      return;
    }
    var startId = soloStartLevelId();
    if (fpsShouldResumeInWorld()) {
      LEVEL.awaitingDeploy = false;
      loadLevel(startId, {
        holdAtMenu: false,
        preserveInventory: true,
        skipRestore: true,
        transientWorld: true
      });
      try { hideMainMenu(); } catch (e) {}
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
      } catch (e) {}
      return;
    }
    LEVEL.awaitingDeploy = true;
    loadLevel(startId, { holdAtMenu: true });
  } catch (eAuto) {
    console.error('fpsAutoStartSolo', eAuto);
  }
  }

  var startId = 'mundo-1';
  try { startId = soloStartLevelId(); } catch (e) {}
  if (typeof FPS !== 'undefined' && FPS && typeof FPS.ensureForLevel === 'function') {
    // Menú madre / holdAtMenu: campaign sí, neural después (al spawn o al Jugar).
    var autoOpts = { skipNeural: true };
    if (FPS.phasesReadyForLevel && FPS.phasesReadyForLevel(startId, autoOpts)) {
      runSolo();
      return Promise.resolve();
    }
    return FPS.ensureForLevel(startId, autoOpts).then(runSolo).catch(function (err) {
      console.error('auto-start ensure', err);
      // Sin fases: no construir nivel a medias.
    });
  }
  runSolo();
  return Promise.resolve();
}

// Salir del FPS y volver al sitio. Es una acción deliberada del menú:
// no hay botón flotante ni atajo de teclado que lo haga por accidente.
function fpsExitToSite() {
  var exited = false;

  function finishExit() {
    if (exited) return;
    exited = true;
    try { if (typeof isGamePaused !== 'undefined') isGamePaused = true; } catch (e) {}
    try { document.exitPointerLock(); } catch (e) {}
    // Desde acá el iframe puede morir: silenciamos los errores de requests
    // canceladas por la navegación.
    try { window.__fpsLeaving = true; } catch (e) {}
    try {
      if (window.parent && window.parent !== window &&
          window.parent.LaGrietaApp &&
          typeof window.parent.LaGrietaApp.closeFps === 'function') {
        window.parent.LaGrietaApp.closeFps();
        return;
      }
    } catch (e) {}
    // FPS abierto solo (sin el sitio alrededor): volvemos a la home.
    try { window.location.href = '../../index.html'; } catch (e) {}
  }

  finishExit();
}

// ------------------------------------------------------------
//  Panel compacto dentro del menú de pausa (pestaña Niveles)
// ------------------------------------------------------------
function renderLevelsPanel() {
  const box = document.getElementById('levelsPanel');
  if (!box) return;
  box.innerHTML = '';
  const cur = LEVEL.current ? resolveLevelDef(LEVEL.current) : null;
  const info = document.createElement('div');
  info.className = 'rg-hint';
  info.textContent = cur ? ('Mundo actual: ' + cur.name + (cur.kind ? ' (' + cur.kind + ')' : '')) : 'Sin mundo cargado.';
  box.appendChild(info);

  // Si estás creando/editando, el guardado va primero y bien visible.
  if (LEVEL.working) {
      const w = LEVEL.working;
      const wInfo = document.createElement('div');
      wInfo.className = 'rg-hint';
      wInfo.textContent = 'Editando «' + (w.name || 'sin nombre') + '». Guardá para que aparezca en "Mis mundos".';
      box.appendChild(wInfo);
      const saveRow = document.createElement('div');
      saveRow.className = 'rg-menubtns';
      saveRow.appendChild(lvBtn('💾 Guardar mundo', 'rg-btn-primary', function () { saveWorkingFromPause(false); }));
      saveRow.appendChild(lvBtn('📤 Guardar y publicar', 'rg-btn-small', function () { saveWorkingFromPause(true); }));
      if (fpsCreatorAllowed()) saveRow.appendChild(lvBtn('✎ Nombre / puertas', 'rg-btn-small', function () { LEVEL.menuView = 'editorial'; showMainMenu('editorial'); }));
      box.appendChild(saveRow);
      const status = document.createElement('div');
      status.className = 'rg-hint';
      status.id = 'levelsSaveStatus';
      if (!currentUser()) status.textContent = 'Ingresá con Google (pestaña Cuenta) para guardar.';
      box.appendChild(status);
  }

  const row = document.createElement('div');
  row.className = 'rg-menubtns';
  row.appendChild(lvBtn('🗺 Mis mundos', 'rg-btn-primary', function () { showMainMenu('mine'); }));
  row.appendChild(lvBtn('▶ Playground', 'rg-btn-small', function () { playLevel('playground'); }));
  row.appendChild(lvBtn('Tutorial', 'rg-btn-small', function () { playLevel('tutorial'); }));
  if (fpsCreatorAllowed() && tutorialDone()) row.appendChild(lvBtn('➕ Crear mundo', 'rg-btn-small', function () { showMainMenu('create'); }));
  box.appendChild(row);
}

// Guarda (y opcionalmente publica) el mundo en edición, refresca la lista y da feedback.
function saveWorkingFromPause(publish) {
  const st = document.getElementById('levelsSaveStatus');
  const set = function (t) { if (st) st.textContent = t; try { setPauseStatus(t); } catch (e) {} };
  if (!LEVEL.working) { set('No hay mundo para guardar. Creá uno desde "Mis mundos".'); return; }
  if (!currentUser()) { set('Ingresá con Google (pestaña Cuenta) para guardar.'); return; }
  set('Guardando…');
  fsSaveWorking()
    .then(function () { return publish ? fsPublishWorking() : null; })
    .then(function () {
      set(publish ? 'Guardado y publicado ✓' : 'Mundo guardado ✓');
      try { lvToast(publish ? 'Mundo guardado y publicado ✓' : 'Mundo guardado ✓'); } catch (e) {}
      return refreshMenuLevels(true);
    })
    .then(function () { try { renderLevelsPanel(); } catch (e) {} })
    .catch(function (e) {
      const m = (e && e.message) || 'error';
      set(m === 'login' ? 'Ingresá con Google para guardar.' : ('No se pudo guardar: ' + m));
    });
}

// ------------------------------------------------------------
//  Init
// ------------------------------------------------------------
function initLevels() {
  _installLevelSnapshotHooks();
  // Playground / tutorial / lab: defs stub; el build real llega con la fase lazy
  // (modes/*). playLevel → FPS.ensureForLevel carga la fase antes de build.
  registerLevel({
    id: 'playground', name: 'Playground', kind: 'playground', size: 100,
    spawn: { x: 0, z: 0, rot: Math.PI }, resetInventory: true, env: 'day',
    doors: { south: { to: 'mundo-1', locked: true, key: 'golden_key' } },
    build: function (def) {
      if (typeof buildPlaygroundLevel === 'function') buildPlaygroundLevel(def);
      else console.error('[levels] playground phase not loaded');
    }
  });
  registerLevel({
    id: 'tutorial', name: 'Tutorial', kind: 'tutorial', size: 100,
    spawn: { x: 0, z: 0, rot: Math.PI }, resetInventory: true, env: 'day',
    doors: { south: { to: 'mundo-1', locked: true, key: 'golden_key' } },
    build: function (def) {
      if (typeof buildTutorialLevel === 'function') buildTutorialLevel(def);
      else console.error('[levels] playground/tutorial phase not loaded');
    }
  });
  registerLevel({
    id: 'combat_lab', name: 'Combat Lab', kind: 'lab', size: 60,
    // 1v1 cerca del centro — config elige modo al entrar
    spawn: { x: 5, z: 0, rot: Math.PI }, resetInventory: true, env: 'day',
    doors: {},
    build: function (def) {
      if (typeof buildCombatLabLevel === 'function') buildCombatLabLevel(def);
      else console.error('[levels] lab phase not loaded');
    }
  });
  registerLevel({
    id: 'mundo-1', name: 'La Grieta', kind: 'campaign', size: 160,
    spawn: { x: 0, z: -77, rot: Math.PI }, resetInventory: true, env: 'cycle', resourceLevel: 'normal',
    doors: { north: { to: 'playground' }, east: { to: 'mundo-2' } },
    build: buildWorldLevel
  });
  registerLevel({
    id: 'mundo-2', name: 'La Grieta — Frontera', kind: 'campaign', size: 220,
    spawn: { x: -107, z: 0, rot: -Math.PI / 2 }, resetInventory: true, env: 'dusk', resourceLevel: 'high',
    doors: { west: { to: 'mundo-1' }, east: { to: 'mundo-3' } },
    build: buildWorldLevel
  });
  registerLevel({
    id: 'mundo-3', name: 'La Grieta — Las Profundidades', kind: 'campaign', size: 200,
    spawn: { x: -97, z: 0, rot: -Math.PI / 2 }, resetInventory: true, env: 'night', resourceLevel: 'low',
    doors: { west: { to: 'mundo-2' } },
    build: function (def) {
      buildWorldLevel(def);
      // Antorchas para sobrevivir en la oscuridad
      try {
        const sp = def.spawn || { x: 0, z: 0, rot: -Math.PI / 2 };
        const rot = typeof sp.rot === 'number' ? sp.rot : -Math.PI / 2;
        const fx = -Math.sin(rot), fz = -Math.cos(rot);
        const rx = Math.cos(rot), rz = -Math.sin(rot);
        const at = function (a, b) {
          return new THREE.Vector3(sp.x + fx * b + rx * a, 0.35, sp.z + fz * b + rz * a);
        };
        placeWorldItem('torch', at(0, 3));
        placeWorldItem('torch', at(2, 6));
        placeWorldItem('torch', new THREE.Vector3(0, 0.35, 0));
      } catch (e) {}
    }
  });
  var QUADRANT_LEVELS = [
    { id: 'cuadrante-peronia', name: 'Cuadrante · Peronia', faction: 'peronia', env: 'cycle', resourceLevel: 'normal' },
    { id: 'cuadrante-chetoslovakia', name: 'Cuadrante · Chetoslovaquia', faction: 'chetoslovakia', env: 'cycle', resourceLevel: 'normal' },
    { id: 'cuadrante-franja', name: 'Cuadrante · Franja Degrassa', faction: 'franjaDegrassa', env: 'cycle', resourceLevel: 'normal' }
  ];
  for (var qi = 0; qi < QUADRANT_LEVELS.length; qi++) {
    (function (qdef) {
      registerLevel({
        id: qdef.id,
        name: qdef.name,
        kind: 'quadrant',
        size: 160,
        spawn: { x: 0, z: -77, rot: Math.PI },
        resetInventory: true,
        env: qdef.env,
        resourceLevel: qdef.resourceLevel,
        doors: {},
        factionOwner: qdef.faction,
        build: function (def) { buildQuadrantLevel(def); }
      });
    })(QUADRANT_LEVELS[qi]);
  }
  LEVEL.tutorialDone = tutorialDone();

  // Reflejar estado de sesión en el menú (con reintentos hasta que Firebase esté listo)
  (function wireAuth() {
    try {
      if (!window.firebase || !firebase.auth || !firebase.apps.length) { setTimeout(wireAuth, 400); return; }
      firebase.auth().onAuthStateChanged(function (u) {
        if (LEVEL.menuOpen) renderMainMenu();
        const m = document.getElementById('tutorialReward');
        if (m && m.style.display && m.style.display !== 'none') { try { showTutorialReward(); } catch (e) {} }
      });
    } catch (e) { setTimeout(wireAuth, 600); }
  })();

  try { renderLevelsPanel(); } catch (e) {}
}

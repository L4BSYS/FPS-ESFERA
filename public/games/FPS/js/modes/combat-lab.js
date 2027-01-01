// js/modes/combat-lab.js — Combat Lab pocket (config-first roster, fists/armas, bases 4v4v4).
// LOAD: fase lab (manifest). Entrada: menú ⚔ / diálogo gremioLab. Salida: capital o menú.

/** Arena pocket SSOT — Plantilla A (spawns por equipo / facción). */
function combatLabBuildArenaData() {
  function slot(x, z, teamId, index) {
    return {
      x: +Number(x).toFixed(2),
      z: +Number(z).toFixed(2),
      rot: +Math.atan2(-x, -z).toFixed(4), // mirar hacia el centro
      teamId: teamId,
      index: index
    };
  }
  // 1v1: cerca del centro (~10 m) para pelear ya.
  var one = [slot(5, 0, 0, 0), slot(-5, 0, 1, 1)];
  // 4v4: clusters Oeste (team 0) vs Este (team 1), mates juntos.
  var four = [];
  [-6, -2, 2, 6].forEach(function (z) {
    four.push(slot(-14, z, 0, four.length));
  });
  [-6, -2, 2, 6].forEach(function (z) {
    four.push(slot(14, z, 1, four.length));
  });
  // 4v4v4: 3 clusters × 4 (triángulo), mates juntos.
  var tri = [];
  var hubs = [[0, -18], [16, 10], [-16, 10]];
  hubs.forEach(function (c, team) {
    var len = Math.hypot(c[0], c[1]) || 1;
    var tx = -c[1] / len;
    var tz = c[0] / len;
    [-3, -1, 1, 3].forEach(function (o) {
      tri.push(slot(c[0] + tx * o, c[1] + tz * o, team, tri.length));
    });
  });
  var cover = [
    { id: 'arena_cover_e', x: 8, z: 0, w: 1.5, h: 1.2, d: 1.5 },
    { id: 'arena_cover_w', x: -8, z: 0, w: 1.5, h: 1.2, d: 1.5 },
    { id: 'arena_cover_s', x: 0, z: 8, w: 1.5, h: 1.2, d: 1.5 },
    { id: 'arena_cover_n', x: 0, z: -8, w: 1.5, h: 1.2, d: 1.5 }
  ];
  return {
    size: 60,
    walls: true,
    wallHeight: 6,
    ceiling: false,
    cover: cover,
    modes: {
      '1v1': { id: 'arena_spawns_1v1', slots: one },
      '4v4': { id: 'arena_spawns_4v4', slots: four },
      'captura': { id: 'arena_spawns_captura', slots: four },
      '4v4v4': { id: 'arena_spawns_4v4v4', slots: tri }
    },
    // Armas: un cargador lleno, sin reserva (tick en config).
    loadouts: {
      melee: { tool: 'hands' },
      ranged: { tool: 'pistol', ammo: null, ammoQty: 0 }
    },
    auxRing: [
      { x: 20, z: 0 }, { x: -20, z: 0 },
      { x: 0, z: 20 }, { x: 0, z: -20 }
    ]
  };
}

var COMBAT_LAB = {
  id: 'combat_lab',
  kind: 'lab',
  // fists = boxing layer (symmetric strike + guard). Future: ballistics / mixed.
  layer: 'fists',
  craft: false,
  resourceNodes: false,
  persistInventory: false,
  // Paridad total (2026-12-31): el rival del lab ya no tiene números propios
  // (ni velocidad, daño, detección o guardia custom) — nace como cualquier
  // hostil del mundo vía spawnRobot + personalidad. El kiteo a velocidad de
  // mundo (2.5 base) se resuelve, si hace falta, tocando el default global.
  enemyPolicy: {
    meleeOnly: true,
    fists: true,
    npcFights: true,
    count: 1,
    onKillSpawn: 0,
    maxAlive: 12,
    attackRange: null
  },
  loadout: {
    belt: [null, null, null, null, null],
    bag: []
  },
  restartKey: 'F8',
  arena: null,
  arenaHalf: 30,
  spawnPoints: []
};

COMBAT_LAB.arena = combatLabBuildArenaData();
COMBAT_LAB.arenaHalf = (COMBAT_LAB.arena.size || 60) / 2;
(function () {
  var pts = [];
  var slots = (COMBAT_LAB.arena.modes['1v1'] && COMBAT_LAB.arena.modes['1v1'].slots) || [];
  for (var i = 0; i < slots.length; i++) pts.push({ x: slots[i].x, z: slots[i].z });
  var ring = COMBAT_LAB.arena.auxRing || [];
  for (var r = 0; r < ring.length; r++) pts.push({ x: ring[r].x, z: ring[r].z });
  COMBAT_LAB.spawnPoints = pts;
})();

function combatLabModeSlots(modeId) {
  modeId = modeId || '1v1';
  try {
    var m = COMBAT_LAB.arena && COMBAT_LAB.arena.modes && COMBAT_LAB.arena.modes[modeId];
    return (m && m.slots) ? m.slots : [];
  } catch (e) {
    return [];
  }
}

function combatLabPlayerSpawn(modeId) {
  var slots = combatLabModeSlots(modeId || (LAB && LAB.mode) || '1v1');
  var s = slots[0] || { x: 5, z: 0, rot: Math.PI / 2 };
  // slot.rot es frente +Z (convención NPC/cono); el jugador mira con frente
  // −Z: sin el +π nacía de espaldas a la arena (minimapa N lo mostraba
  // mirando al este). Con +π mira al centro de la arena (ej. 1v1: al oeste).
  var rot = (typeof s.rot === 'number') ? s.rot + Math.PI : Math.PI / 2;
  return { x: s.x, z: s.z, rot: rot };
}

function combatLabSlotsForTeam(modeId, teamId) {
  var slots = combatLabModeSlots(modeId);
  var out = [];
  for (var i = 0; i < slots.length; i++) {
    if (slots[i] && slots[i].teamId === teamId) out.push(slots[i]);
  }
  return out;
}

function combatLabEnemySlots(modeId) {
  var slots = combatLabModeSlots(modeId || (LAB && LAB.mode) || '1v1');
  if (!slots.length) return [];
  var playerTeam = (slots[0] && slots[0].teamId != null) ? slots[0].teamId : 0;
  var out = [];
  for (var i = 0; i < slots.length; i++) {
    if (!slots[i]) continue;
    if (slots[i].teamId !== playerTeam) out.push(slots[i]);
  }
  return out;
}

function combatLabAllySlots(modeId) {
  var slots = combatLabModeSlots(modeId || (LAB && LAB.mode) || '1v1');
  if (!slots.length) return [];
  var playerTeam = (slots[0] && slots[0].teamId != null) ? slots[0].teamId : 0;
  var out = [];
  for (var i = 1; i < slots.length; i++) {
    if (slots[i] && slots[i].teamId === playerTeam) out.push(slots[i]);
  }
  return out;
}

function combatLabNormalizeMode(modeId) {
  modeId = String(modeId || '1v1');
  if (modeId === '1v1' || modeId === '4v4' || modeId === '4v4v4' || modeId === 'captura') return modeId;
  return '1v1';
}

/** Tu banda + rivales del atlas (red/blue/yellow). */
function combatLabResolveFactions() {
  var bands = ['red', 'blue', 'yellow'];
  var mine = null;
  try {
    if (typeof getPlayerFaction === 'function') mine = getPlayerFaction();
  } catch (e) {}
  try {
    if (!mine && typeof player !== 'undefined' && player && player.faction) mine = player.faction;
  } catch (e2) {}
  try {
    if (!mine && typeof normalizeNpcFactionId === 'function') {
      // no-op helper presence
    }
  } catch (e3) {}
  if (mine === 'peronia') mine = 'red';
  if (mine === 'chetoslovakia' || mine === 'chetos') mine = 'blue';
  if (mine === 'franjadegrassa' || mine === 'franja') mine = 'yellow';
  if (bands.indexOf(mine) < 0) mine = 'red';
  var rivals = [];
  for (var i = 0; i < bands.length; i++) {
    if (bands[i] !== mine) rivals.push(bands[i]);
  }
  return { player: mine, rivals: rivals };
}

function combatLabFactionForTeam(teamId) {
  var f = combatLabResolveFactions();
  if (teamId === 0) return f.player;
  if (teamId === 1) {
    // Captura: rival random ≠ jugador, elegido al iniciar la ronda.
    if (LAB && LAB.mode === 'captura' && LAB._captureRivalBand) return LAB._captureRivalBand;
    return f.rivals[0] || 'blue';
  }
  return f.rivals[1] || f.rivals[0] || 'yellow';
}

function combatLabApplyRoundPolicy() {
  if (!COMBAT_LAB || !COMBAT_LAB.enemyPolicy) return;
  try { gremioLabBackupPolicy(); } catch (eB) {}
  var modeId = combatLabNormalizeMode(LAB.mode || '1v1');
  var enemies = combatLabEnemySlots(modeId);
  var allies = combatLabAllySlots(modeId);
  var n = enemies.length + allies.length;
  COMBAT_LAB.enemyPolicy.count = Math.max(1, enemies.length);
  COMBAT_LAB.enemyPolicy.onKillSpawn = 0;
  COMBAT_LAB.enemyPolicy.maxAlive = Math.max(1, n);
  COMBAT_LAB.enemyPolicy.npcFights = true;
  var armed = !!(LAB && LAB.weapons);
  COMBAT_LAB.enemyPolicy.meleeOnly = !armed;
  COMBAT_LAB.enemyPolicy.fists = !armed;
  LAB.layer = armed ? 'ranged' : 'fists';
}

var LAB = {
  active: false,
  layer: null,
  craft: true,
  persistInventory: true,
  def: null,
  /** 1v1 | 4v4 | 4v4v4 — elegido en config, no mid-fight. */
  mode: '1v1',
  /** true = todos pistola + 1 cargador (sin reserva). */
  weapons: false,
  /** 'gremio' | 'menu' */
  entry: 'menu',
  /** legacy alias: gremio entry still sets match for belt helpers */
  match: null,
  matchState: null, // 'config' | 'fighting' | 'won' | 'lost'
  /** 4v4v4 only: { list, byTeam } lab shacks / claim props */
  bases: null,
  /** Prize already granted this round */
  prizeGranted: false,
  /** { key, amount } win prize to re-apply after inventory restore on exit */
  prizeDelta: null,
  /** True while tearing down bases (ignore combatLabOnBaseDestroyed) */
  _clearingBases: false,
  invStash: null,
  returnCtx: null,
  policyBackup: null,
  pocketSession: false,
  worldSessionBackup: null,
  stats: {
    swings: 0,
    hits: 0,
    kills: 0,
    headshots: 0,
    blocks: 0,
    clashes: 0,
    lastZone: null,
    lastDamage: 0,
    lastHand: null,
    lastClash: null
  }
};

/** Params de atlas/capital que no deben vivir en la URL del pocket. */
var COMBAT_LAB_ATLAS_PARAMS = [
  'quadrant', 'place', 'tile', 'owner', 'tileOwner', 'region', 'mode',
  'arrive', 'session', 'resume', 'from', 'px', 'pz', 'py', 'pyaw'
];

/**
 * Hygiene pocket: el lab no hereda sesión de cuadrante.
 * Llamar DESPUÉS de guardar gremioLabReturnHref / returnCtx.
 */
function enterCombatLabPocketSession() {
  if (LAB.pocketSession) return;
  var backup = {
    quadrantMode: false,
    quadrantId: null,
    href: null
  };
  try {
    backup.quadrantMode = !!window.__lagrietaQuadrantMode;
    backup.quadrantId = window.__lagrietaQuadrantId || null;
  } catch (e0) {}
  try { backup.href = String(location.href || ''); } catch (e1) {}
  LAB.worldSessionBackup = backup;
  try {
    sessionStorage.setItem('combatLabWorldSession', JSON.stringify(backup));
  } catch (eS) {}

  try { window.__lagrietaQuadrantMode = false; } catch (e2) {}
  try { window.__lagrietaQuadrantId = null; } catch (e3) {}
  try { window.__lagrietaQuadrantInfo = null; } catch (e4) {}
  try { window.__lagrietaQuadrantAwaitHostLoad = false; } catch (e5) {}
  try {
    if (document.body) document.body.classList.remove('rg-quadrant-active');
  } catch (e6) {}

  try {
    var u = new URL(location.href);
    for (var i = 0; i < COMBAT_LAB_ATLAS_PARAMS.length; i++) {
      u.searchParams.delete(COMBAT_LAB_ATLAS_PARAMS[i]);
    }
    var next = u.pathname + u.search + u.hash;
    history.replaceState(null, '', next);
  } catch (eUrl) {}

  // Scrub grilla de tiles del host (no pertenece al pocket).
  try { scrubCombatLabQuadrantTiles(); } catch (eTile) {}

  LAB.pocketSession = true;
}

function scrubCombatLabQuadrantTiles() {
  try {
    if (typeof LaGrietaQuadrantTiles !== 'undefined' && LaGrietaQuadrantTiles &&
        typeof LaGrietaQuadrantTiles.clear === 'function') {
      LaGrietaQuadrantTiles.clear();
    }
  } catch (e) {}
  try {
    if (typeof scene === 'undefined' || !scene) return;
    var doomed = [];
    scene.traverse(function (o) {
      if (!o) return;
      if (o.name === 'QuadrantTileLayer' || (o.userData && o.userData.isQuadrantTileLayer)) {
        doomed.push(o);
      }
    });
    for (var i = 0; i < doomed.length; i++) {
      var g = doomed[i];
      try {
        if (typeof collidableObjects !== 'undefined' && collidableObjects) {
          var meshes = [];
          g.traverse(function (m) { if (m && m.isMesh) meshes.push(m); });
          for (var ci = collidableObjects.length - 1; ci >= 0; ci--) {
            if (meshes.indexOf(collidableObjects[ci]) >= 0) collidableObjects.splice(ci, 1);
          }
        }
      } catch (eC) {}
      try { if (g.parent) g.parent.remove(g); } catch (eR) {}
    }
  } catch (e2) {}
}

function clearCombatLabPocketSession() {
  LAB.pocketSession = false;
  LAB.worldSessionBackup = null;
  try { sessionStorage.removeItem('combatLabWorldSession'); } catch (e) {}
}

function resetCombatLabStats() {
  LAB.stats = {
    swings: 0, hits: 0, kills: 0, headshots: 0, blocks: 0, clashes: 0,
    lastZone: null, lastDamage: 0, lastHand: null, lastClash: null
  };
}

function noteCombatLabMeleeHit(info) {
  if (!LAB.active || !LAB.stats) return;
  info = info || {};
  LAB.stats.hits++;
  LAB.stats.lastZone = info.zone || LAB.stats.lastZone;
  LAB.stats.lastDamage = info.damage || 0;
  LAB.stats.lastHand = info.hand != null ? (info.hand > 0 ? 'R' : 'L') : LAB.stats.lastHand;
  if (info.zone === 'head') LAB.stats.headshots++;
  try { updateCombatLabHud(); } catch (e) {}
}

function noteCombatLabBlock(who) {
  if (!LAB.active || !LAB.stats) return;
  LAB.stats.blocks++;
  try { updateCombatLabHud(); } catch (e) {}
}

function noteCombatLabClash(result) {
  if (!LAB.active || !LAB.stats) return;
  LAB.stats.clashes++;
  LAB.stats.lastClash = result || null;
  try { updateCombatLabHud(); } catch (e) {}
}

function noteCombatLabKill() {
  if (!LAB.active || !LAB.stats) return;
  LAB.stats.kills++;
  try { updateCombatLabHud(); } catch (e) {}
  try { gremioLabCheckWin(); } catch (eW) {}
}

function combatLabCountAlive() {
  var alive = 0;
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      for (var i = 0; i < npcs.length; i++) {
        if (npcs[i] && npcs[i].health > 0 && npcs[i].state !== 'dead') alive++;
      }
    }
  } catch (e) {}
  return alive;
}

function combatLabOnKillSpawn() {
  // Roster fijo: sin hydra.
  return;
}

/** Cuenta rivales vivos (otra facción que el player). */
function combatLabCountEnemyAlive() {
  var n = 0;
  var myBand = null;
  try { myBand = combatLabResolveFactions().player; } catch (e) {}
  try {
    if (typeof npcs === 'undefined' || !npcs) return 0;
    for (var i = 0; i < npcs.length; i++) {
      var npc = npcs[i];
      if (!npc || npc.health <= 0 || npc.state === 'dead') continue;
      // Paridad: en 1v1/4v4 no hay marca labEnemy; se cuenta por team de ronda.
      if (!npc.labEnemy && npc.labTeamId == null) continue;
      if (myBand && npc.faction === myBand) continue;
      n++;
    }
  } catch (e2) {}
  return n;
}

function combatLabSpawnOneAtSlot(slot, teamId) {
  if (typeof spawnRobot !== 'function' || !slot) return null;
  var pos = new THREE.Vector3(slot.x, 0, slot.z);
  var npc = null;
  try { npc = spawnRobot(pos); } catch (e) { npc = null; }
  if (!npc) return null;
  // Paso 1 paridad de spawn (2026-12-31): el rival mira al centro igual que
  // el jugador (slot.rot). Sin esto nacía con yaw 0 mirando al sur: el
  // jugador quedaba a 90° de su cono de visión, no lo detectaba y su
  // intención por defecto era vagar hasta chocar con la pared de la arena.
  try {
    if (typeof slot.rot === 'number') npc.container.rotation.y = slot.rot;
  } catch (eR) {}
  try { npc.labTeamId = teamId; } catch (eT) {}
  applyCombatLabEnemyPolicy(npc, teamId);
  return npc;
}

/** Roster completo: aliados (misma facción) + rivales (otras), clusters por team. */
function spawnCombatLabEnemyRoster() {
  var modeId = combatLabNormalizeMode((LAB && LAB.mode) || '1v1');
  var slots = combatLabModeSlots(modeId);
  for (var i = 0; i < slots.length; i++) {
    var s = slots[i];
    if (!s) continue;
    if (i === 0 && s.teamId === 0) continue; // slot 0 = player
    combatLabSpawnOneAtSlot(s, s.teamId);
  }
}

/** Premios por win (moneda de tu banda). TODO E: balance fino / UI. */
var COMBAT_LAB_PRIZES = {
  '1v1': 50,
  '4v4': 100,
  'captura': 100,
  '4v4v4': 180
};

function combatLabCurrencyKeyForBand(band) {
  if (band === 'blue') return 'chetoslovakia';
  if (band === 'yellow') return 'franjaDegrassa';
  return 'peronia';
}

function combatLabGrantWinPrize() {
  if (!LAB || LAB.prizeGranted) return null;
  LAB.prizeGranted = true;
  var modeId = combatLabNormalizeMode(LAB.mode || '1v1');
  var amt = COMBAT_LAB_PRIZES[modeId] != null ? COMBAT_LAB_PRIZES[modeId] : 50;
  var band = combatLabResolveFactions().player;
  var key = combatLabCurrencyKeyForBand(band);
  var added = 0;
  try {
    if (typeof player !== 'undefined' && player && player.inventory &&
        typeof player.inventory.addCurrency === 'function') {
      added = player.inventory.addCurrency(key, amt) || 0;
    }
  } catch (e) {}
  if (LAB.prizeDelta && LAB.prizeDelta.key === key) {
    LAB.prizeDelta.amount = (LAB.prizeDelta.amount || 0) + amt;
  } else {
    LAB.prizeDelta = { key: key, amount: amt };
  }
  try {
    if (added > 0 && typeof lvToast === 'function') {
      lvToast('Premio gremio: +' + added + ' ' + key);
    }
  } catch (eT) {}
  return { key: key, amount: added };
}

/** Hubs 4v4v4: dentro de jaula ±30 con footprint casa ~6×scale 0.88. */
function combatLabBaseSlots(modeId) {
  var m = combatLabNormalizeMode(modeId || (LAB && LAB.mode) || '1v1');
  if (m === 'captura') {
    return [
      { teamId: 0, x: -24, z: 0 },
      { teamId: 1, x: 24, z: 0 }
    ];
  }
  return [
    { teamId: 0, x: 0, z: -24.5 },
    { teamId: 1, x: 21, z: 13 },
    { teamId: 2, x: -21, z: 13 }
  ];
}

function combatLabModeHasBases(modeId) {
  var m = combatLabNormalizeMode(modeId || (LAB && LAB.mode) || '1v1');
  return m === '4v4v4' || m === 'captura';
}

/**
 * Closest point on lab base outer AABB (engage surface — no entrar al volumen).
 */
function combatLabAnchorSurfacePos(anchor, fromPos) {
  if (!anchor || !anchor.pos) return null;
  var hx = (anchor.halfExtents && anchor.halfExtents.x) || 2.1;
  var hz = (anchor.halfExtents && anchor.halfExtents.z) || 1.85;
  var cx = anchor.pos.x;
  var cz = anchor.pos.z;
  var fx = fromPos ? fromPos.x : cx;
  var fz = fromPos ? fromPos.z : cz;
  var qx = Math.min(cx + hx, Math.max(cx - hx, fx));
  var qz = Math.min(cz + hz, Math.max(cz - hz, fz));
  var inside = Math.abs(fx - cx) < hx - 0.05 && Math.abs(fz - cz) < hz - 0.05;
  if (inside) {
    var dx = fx - cx;
    var dz = fz - cz;
    var toX = hx - Math.abs(dx);
    var toZ = hz - Math.abs(dz);
    if (toX < toZ) {
      qx = cx + (dx >= 0 ? hx : -hx);
      qz = fz;
    } else {
      qz = cz + (dz >= 0 ? hz : -hz);
      qx = fx;
    }
  }
  var ox = fx - qx;
  var oz = fz - qz;
  var ol = Math.hypot(ox, oz) || 1;
  return {
    x: qx + (ox / ol) * 0.35,
    y: 1.15,
    z: qz + (oz / ol) * 0.35
  };
}

/** Remap focus pos/target to outer surface for lab bases. */
function combatLabRemapFocusSurface(focus, fromPos) {
  if (!focus || (focus.kind !== 'anchor' && focus.kind !== 'base')) return focus;
  var anc = focus.ref;
  if (!anc || !anc.labBase) return focus;
  var sp = combatLabAnchorSurfacePos(anc, fromPos);
  if (!sp) return focus;
  try {
    if (typeof THREE !== 'undefined') {
      focus.pos = new THREE.Vector3(sp.x, sp.y, sp.z);
    } else {
      focus.pos = sp;
    }
  } catch (e) {
    focus.pos = sp;
  }
  focus.target = {
    container: { position: focus.pos },
    height: 1.4,
    collider: anc.collideMesh || anc.mesh,
    mesh: anc.mesh,
    labBase: true,
    factionAnchorRef: anc
  };
  return focus;
}

function combatLabClearBases() {
  if (!LAB) return;
  LAB._clearingBases = true;
  try {
    var list = (LAB.bases && LAB.bases.list) ? LAB.bases.list.slice() : [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a) continue;
      try {
        if (typeof destroyFactionAnchor === 'function' && a.alive !== false) {
          destroyFactionAnchor(a, true);
        }
      } catch (e) {}
    }
    LAB.bases = null;
  } finally {
    LAB._clearingBases = false;
  }
}

/** Band atlas → key que entiende placeFactionHouse / houseVariantForFaction. */
function combatLabHouseFactionKey(band) {
  if (band === 'blue') return 'chetoslovakia';
  if (band === 'yellow') return 'franjaDegrassa';
  return 'peronia';
}

/** HP por variante: rancho / clase media / casa grande. */
function combatLabHouseHpForFaction(band) {
  if (band === 'blue') return 260;
  if (band === 'yellow') return 160;
  return 200;
}

/**
 * Base 4v4v4 = casa faccional real (chetos grande, peronia clase media, franja rancho).
 * Engage a superficie vía collideMesh footprint.
 */
function spawnCombatLabShack(opts) {
  opts = opts || {};
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
  var teamId = opts.teamId != null ? opts.teamId : 0;
  var band = opts.faction || combatLabFactionForTeam(teamId);
  var houseKey = combatLabHouseFactionKey(band);
  var x = opts.x || 0;
  var z = opts.z || 0;
  var rotY = Math.atan2(-x, -z); // puerta / frente mirando al centro
  var maxHp = opts.hp != null ? opts.hp : combatLabHouseHpForFaction(band);

  var root = null;
  try {
    if (typeof placeFactionHouse === 'function') {
      root = placeFactionHouse({
        faction: houseKey,
        factionKey: houseKey,
        x: x,
        z: z,
        rotY: rotY,
        scale: 0.88
      });
    }
  } catch (ePlace) {
    try { console.warn('lab house place', ePlace); } catch (eW) {}
    root = null;
  }
  if (!root) {
    try { console.warn('lab house missing placeFactionHouse — no base for', houseKey); } catch (e) {}
    return null;
  }

  // Lab: sin diálogo de visita / claim world
  try {
    root.userData.dialogId = null;
    root.userData.labBase = true;
    root.userData.noInteract = true;
  } catch (eUd) {}

  var fp = (root.userData && root.userData.footprint) || { w: 6.4, d: 5.6, h: 4.4 };
  var scale = (root.scale && root.scale.x) ? root.scale.x : 0.88;
  var hx = (fp.w * 0.92 * scale) / 2;
  var hz = (fp.d * 0.92 * scale) / 2;
  var hh = (fp.h * scale) / 2;

  var col = root.userData.collideMesh || null;
  if (col) {
    col.userData.labBaseCollider = true;
    col.userData.solid = true;
    try {
      col.updateMatrixWorld(true);
      col.userData.worldBoundingBox = new THREE.Box3().setFromObject(col);
      col.isStatic = true;
    } catch (eB) {}
  }

  var label = 'Base';
  try {
    if (typeof houseVariantForFaction === 'function') {
      var v = houseVariantForFaction(houseKey);
      if (v === 'chetos') label = 'Casa Chetos';
      else if (v === 'franja') label = 'Rancho Franja';
      else label = 'Casa Peronia';
    }
  } catch (eL) {}

  var anchor = {
    id: 'lab_base_' + teamId + '_' + Date.now(),
    faction: band,
    kind: 'house',
    name: label,
    mesh: root,
    totem: null,
    pos: new THREE.Vector3(x, 0, z),
    hp: maxHp,
    maxHp: maxHp,
    zoneId: null,
    spawnZoneId: null,
    bar: null,
    alive: true,
    labBase: true,
    labTeamId: teamId,
    houseVariant: houseKey,
    collideMesh: col,
    halfExtents: { x: hx, z: hz, y: hh }
  };

  root.userData.factionAnchorRef = anchor;
  root.userData.isFactionAnchor = true;
  if (col) {
    col.userData.factionAnchorRef = anchor;
    col.userData.isFactionAnchor = true;
  }
  try {
    root.traverse(function (o) {
      if (o.isMesh) {
        o.userData.factionAnchorRef = anchor;
        o.userData.isFactionAnchor = true;
      }
    });
  } catch (eT) {}

  try {
    var barMat = new THREE.SpriteMaterial({ color: 0x4CAF50 });
    var bar = new THREE.Sprite(barMat);
    bar.scale.set(1.8, 0.14, 1);
    bar.position.set(0, (fp.h * scale) + 0.65, 0);
    bar.raycast = function () {};
    root.add(bar);
    anchor.bar = bar;
  } catch (eBar) {}

  try {
    if (typeof factionAnchors !== 'undefined' && factionAnchors) factionAnchors.push(anchor);
  } catch (eA) {}
  // Captura mock: cerebro de colmena para que setHivePosture tenga a quién
  // ordenar (las bases 4v4v4 no lo crean: sus NPCs son roster de lab).
  if (LAB && LAB.mode === 'captura') {
    anchor.stock = { wood: 0, stone: 0, metal: 0 };
    try { if (typeof createFactionBrain === 'function') createFactionBrain(anchor); } catch (eBr) {}
  }
  try {
    if (typeof tintFactionAnchor === 'function') tintFactionAnchor(anchor);
    if (typeof updateFactionAnchorBar === 'function') updateFactionAnchorBar(anchor);
  } catch (eTint) {}

  return anchor;
}

/** Solo 4v4v4: una base por equipo (destruir rivales = win). */
function spawnCombatLabBases() {
  combatLabClearBases();
  if (!combatLabModeHasBases(LAB && LAB.mode)) {
    LAB.bases = null;
    return null;
  }
  var slots = combatLabBaseSlots();
  var list = [];
  var byTeam = {};
  for (var i = 0; i < slots.length; i++) {
    var s = slots[i];
    var a = spawnCombatLabShack({
      teamId: s.teamId,
      faction: combatLabFactionForTeam(s.teamId),
      x: s.x,
      z: s.z
    });
    if (!a) continue;
    list.push(a);
    byTeam[s.teamId] = a;
  }
  LAB.bases = { list: list, byTeam: byTeam };
  return LAB.bases;
}

/** Captura mock: TU casa en amistoso + diálogo de órdenes en tu casa.
 *  La rival NO se fuerza: queda con el comportamiento de colmena del mundo
 *  (roles duros por defecto, disparadores de guerra activos si la atacan). */
function setupCombatLabCaptureMock() {
  if (!LAB || !LAB.bases || !LAB.bases.byTeam) return;
  var ownForFriendly = LAB.bases.byTeam[0];
  if (ownForFriendly && typeof setHivePosture === 'function') {
    try { setHivePosture(ownForFriendly, 'friendly'); } catch (eP) {}
  }
  var own = LAB.bases.byTeam[0];
  if (own && own.mesh) {
    try { own.mesh.userData.noInteract = false; } catch (eU) {}
    try { own.mesh.userData.dialogId = 'lab.house'; } catch (eU2) {}
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog &&
          typeof LaGrietaDialog.attachPropMesh === 'function') {
        LaGrietaDialog.attachPropMesh(own.mesh, { dialogId: 'lab.house', prompt: '[E] Casa', mask: 'lectura' });
      }
    } catch (eD) {}
  }
  try { if (typeof lvToast === 'function') lvToast('Captura: E en tu casa para dar órdenes a la colmena'); } catch (eT) {}
}

/** Captura mock: repone caídos en la casa mientras siga en pie (tick ~0.15s vía HUD). */
function combatLabCaptureTick() {
  if (!LAB || !LAB.active || LAB.mode !== 'captura' || LAB.matchState !== 'fighting' || !LAB.bases) return;
  var now = performance.now();
  if (LAB._capRespawnAt && now < LAB._capRespawnAt) return;
  LAB._capRespawnAt = now + 4000;
  [0, 1].forEach(function (teamId) {
    var anch = LAB.bases.byTeam[teamId];
    if (!anch || !anch.alive || anch.hp <= 0) return;
    var wantNpcs = (teamId === 0) ? 3 : 4;
    var alive = 0;
    try {
      if (typeof npcs !== 'undefined' && npcs) {
        for (var i = 0; i < npcs.length; i++) {
          var n = npcs[i];
          if (n && n.health > 0 && n.state !== 'dead' && n.labTeamId === teamId) alive++;
        }
      }
    } catch (eC) {}
    if (alive >= wantNpcs) return;
    var fx = (anch.pos && anch.pos.x > 0) ? -1 : 1;
    var slot = { x: anch.pos.x + fx * 4.5, z: anch.pos.z, teamId: teamId };
    var fresh = null;
    try { fresh = combatLabSpawnOneAtSlot(slot, teamId); } catch (eS) {}
    if (fresh) {
      try {
        var br = (typeof getFactionBrainForAnchor === 'function') ? getFactionBrainForAnchor(anch) : null;
        if (br && br.memory && br.memory.posture && typeof setHivePosture === 'function') {
          setHivePosture(anch, br.memory.posture);
        }
      } catch (eP) {}
    }
  });
}

function combatLabPlayerBaseAlive() {
  if (!LAB || !LAB.bases || !LAB.bases.byTeam) return true;
  var b = LAB.bases.byTeam[0];
  return !!(b && b.alive && b.hp > 0);
}

function combatLabRivalBasesAliveCount() {
  if (!LAB || !LAB.bases || !LAB.bases.list) return 0;
  var n = 0;
  for (var i = 0; i < LAB.bases.list.length; i++) {
    var a = LAB.bases.list[i];
    if (!a || a.labTeamId === 0) continue;
    if (a.alive && a.hp > 0) n++;
  }
  return n;
}

function combatLabOnBaseDestroyed(anchor) {
  if (!LAB || !LAB.active || LAB._clearingBases) return;
  if (LAB.matchState !== 'fighting') return;
  if (!anchor || !anchor.labBase) return;
  try { gremioLabCheckWin(); } catch (e) {}
  if (LAB.matchState === 'fighting' && anchor.labTeamId === 0) {
    try { gremioLabOnPlayerDown(); } catch (e2) {}
  }
}

/**
 * SoftBrain lab: prefer enemy fighters nearby; else hunt rival base (4v4v4).
 */
function tickCombatLabBaseHunt(npc) {
  if (!npc || !npc.labEnemy || !npc.container) return null;
  if (!combatLabModeHasBases(LAB && LAB.mode) || !LAB.bases || !LAB.bases.list) {
    npc.baseHunt = null;
    return null;
  }
  var pos = npc.container.position;
  var nearFighter = false;
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      for (var i = 0; i < npcs.length; i++) {
        var o = npcs[i];
        if (!o || o === npc || !(o.health > 0) || !o.labEnemy || !o.container) continue;
        if (npc.faction && o.faction === npc.faction) continue;
        var df = Math.hypot(pos.x - o.container.position.x, pos.z - o.container.position.z);
        if (df < 7.5) { nearFighter = true; break; }
      }
    }
  } catch (e) {}
  try {
    if (!nearFighter && typeof player !== 'undefined' && player && player.container &&
        typeof npcTreatsPlayerAsEnemy === 'function' && npcTreatsPlayerAsEnemy(npc)) {
      var dp = Math.hypot(pos.x - player.container.position.x, pos.z - player.container.position.z);
      if (dp < 7.5) nearFighter = true;
    }
  } catch (e2) {}

  if (nearFighter) {
    npc.baseHunt = null;
    return null;
  }

  var best = null;
  var bestD = Infinity;
  for (var bi = 0; bi < LAB.bases.list.length; bi++) {
    var a = LAB.bases.list[bi];
    if (!a || !a.alive || !(a.hp > 0) || !a.pos) continue;
    if (npc.faction && a.faction === npc.faction) continue;
    var d = Math.hypot(pos.x - a.pos.x, pos.z - a.pos.z);
    if (d < bestD) { bestD = d; best = a; }
  }
  if (!best || bestD > 36) {
    npc.baseHunt = null;
    return null;
  }
  npc.baseHunt = best;
  npc._baseHuntKind = 'anchor';
  return best;
}

function spawnCombatLabEnemies(count) {
  spawnCombatLabEnemyRoster();
}

function isCombatLabActive() {
  return !!(LAB && LAB.active);
}

function deactivateCombatLab() {
  // Leave fighting before teardown so quiet base destroys cannot win/lose.
  LAB.matchState = null;
  try { hideCombatLabConfigScreen(); } catch (eO) {}
  try { combatLabClearBases(); } catch (eBase) {}
  try { gremioLabRestorePolicy(); } catch (ePol) {}
  try { hideCombatLabHud(); } catch (eUi) {}
  LAB.active = false;
  LAB.layer = null;
  LAB.craft = true;
  LAB.persistInventory = true;
  LAB.def = null;
  LAB.mode = '1v1';
  LAB.weapons = false;
  LAB.entry = 'menu';
  LAB.match = null;
  LAB.matchState = null;
  LAB.bases = null;
  LAB.prizeGranted = false;
  LAB.prizeDelta = null;
  LAB._clearingBases = false;
  try { clearCombatLabPocketSession(); } catch (ePocket) {}
  try {
    if (typeof player !== 'undefined' && player) {
      player.fistsCombat = false;
      if (typeof player.setGuard === 'function') player.setGuard(false);
      player._meleePending = null;
    }
  } catch (e) {}
  // Clear lab combat flags on any leaked NPCs (teardown may leave them briefly)
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (!n) continue;
        n.fistsCombat = false;
        n.labEnemy = false;
        n.guardChance = 0;
        if (typeof n.setGuard === 'function') n.setGuard(false);
        n._meleePending = null;
        n._lastAttacker = null;
      }
    }
  } catch (e) {}
  try {
    var el = document.getElementById('combatLabHud');
    if (el) el.style.display = 'none';
  } catch (e) {}
}

function activateCombatLab(def) {
  LAB.active = true;
  LAB.mode = combatLabNormalizeMode(LAB.mode || '1v1');
  LAB.weapons = !!LAB.weapons;
  LAB.layer = LAB.weapons ? 'ranged' : 'fists';
  LAB.craft = !!(COMBAT_LAB && COMBAT_LAB.craft);
  LAB.persistInventory = !!(COMBAT_LAB && COMBAT_LAB.persistInventory);
  LAB.def = def || COMBAT_LAB;
  try { enterCombatLabPocketSession(); } catch (ePocket) {
    try { console.warn('combat lab pocket session', ePocket); } catch (eW) {}
  }
  resetCombatLabStats();
  try { hideCombatLabHud(); } catch (e) {}
}

/** In-fight telemetry HUD removed (inmersión). Keep hide helper for cleanup. */
function hideCombatLabHud() {
  try {
    var el = document.getElementById('combatLabHud');
    if (el) el.style.display = 'none';
  } catch (e) {}
  try {
    var ax = document.getElementById('combatLabAxes');
    if (ax && ax.parentNode) ax.parentNode.removeChild(ax);
  } catch (e2) {}
}

function updateCombatLabHud() {
  try { combatLabCaptureTick(); } catch (eCap) {}
  hideCombatLabHud();
}

function combatLabMakeItem(defKey) {
  if (!defKey || typeof ITEM_DEFINITIONS === 'undefined') return null;
  var def = ITEM_DEFINITIONS[defKey];
  if (!def) return null;
  var entry = Object.assign({}, def, { quantity: 1 });
  try {
    if (def.createModel) entry.model = def.createModel();
  } catch (e) {}
  try {
    if (typeof attachToolModel === 'function') attachToolModel(entry, def);
  } catch (e) {}
  return entry;
}

/** Player loadout from LAB.weapons: fists o pistola con 1 cargador (sin reserva). */
function applyCombatLabLoadout() {
  if (typeof player === 'undefined' || !player || !player.inventory) return;
  var inv = player.inventory;
  var fists = !LAB.weapons;
  LAB.layer = fists ? 'fists' : 'ranged';
  // Solo vaciar belt/bag — nunca resetAll/_resetEconomy (borra wallet/docs/bagTier).
  inv._suspendPersist = true;
  try {
    if (typeof inv.resetBagOnly === 'function') {
      inv.resetBagOnly();
    } else {
      for (var i = 0; i < inv.quickSlots.length; i++) inv.quickSlots[i] = null;
      if (inv.slots) {
        for (var si = 0; si < inv.slots.length; si++) inv.slots[si] = null;
      }
      inv.equippedItem = null;
    }
    if (fists) {
      try { inv.equippedItem = null; } catch (e) {}
      try {
        player.currentTool = TOOLS.HANDS;
        player.fistsCombat = true;
        player.setGuard(false);
        player.nextHand = 1;
        player._meleePending = null;
        if (typeof player.setTool === 'function') player.setTool(TOOLS.HANDS);
      } catch (e2) {}
    } else {
      var gun = combatLabMakeItem('pistol');
      if (gun) {
        try {
          if (typeof gun.magazineSize === 'number') gun.magazine = gun.magazineSize;
        } catch (eM) {}
        inv.quickSlots[0] = gun;
        try { inv.equippedItem = gun; } catch (eE) {}
        try {
          player.fistsCombat = false;
          player.setGuard(false);
          player._meleePending = null;
          if (gun.toolType) player.currentTool = gun.toolType;
          if (typeof player.setTool === 'function' && gun.toolType) player.setTool(gun.toolType);
        } catch (eT) {}
      }
      // Sin ammo reserva a propósito (un cargador).
    }
  } finally {
    inv._suspendPersist = false;
  }
  try { inv.updateQuickSlotUI(); } catch (e) {}
  try { if (typeof player.updateToolModelVisibility === 'function') player.updateToolModelVisibility(); } catch (e) {}
  try { if (typeof player.syncBodyToolMount === 'function') player.syncBodyToolMount(); } catch (e) {}
  try { if (typeof player.updateToolHUD === 'function') player.updateToolHUD(); } catch (e) {}
  try { if (typeof updateActionButton === 'function') updateActionButton(); } catch (e) {}
}

function combatLabSilentClearNpcs() {
  if (typeof npcs === 'undefined' || !npcs) return;
  var list = npcs.slice();
  for (var i = 0; i < list.length; i++) {
    var n = list[i];
    if (!n) continue;
    try { n._deadCounted = true; } catch (e) {}
    try {
      n.state = 'dead'; n.health = 0;
    } catch (e) {}
    try {
      if (typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(n);
    } catch (e) {}
    try {
      if (n.body && typeof n.body.dispose === 'function') n.body.dispose();
      n.body = null;
    } catch (e) {}
    try { if (n.mesh && n.mesh.parent) scene.remove(n.mesh); } catch (e) {}
    try { if (n.container && n.container.parent) scene.remove(n.container); } catch (e) {}
  }
  npcs.length = 0;
}

function applyCombatLabEnemyPolicy(npc, teamId) {
  if (!npc || !COMBAT_LAB || !COMBAT_LAB.enemyPolicy) return npc;
  var ep = COMBAT_LAB.enemyPolicy;
  var armed = !!(LAB && LAB.weapons);
  var wantFists = !armed;
  var meleeOnly = !armed;
  // Paridad: sin bases (1v1/4v4) el NPC NO lleva marca de lab → perfil
  // hostil común (sentidos reales, investigar última posición, huída global).
  // Con bases (4v4v4) conserva la identidad de lab: la caza/remap de bases
  // es estructura del modo y no tiene equivalente 1:1 en 1v1.
  var _labModeId = combatLabNormalizeMode((LAB && LAB.mode) || '1v1');
  var _isCapture = (_labModeId === 'captura');
  // Captura: sin marca labEnemy (perfil colmena vía factionAnchorId, abajo).
  var _parity = _isCapture || !(typeof combatLabModeHasBases === 'function' && combatLabModeHasBases(_labModeId));
  npc.labEnemy = !_parity;
  if (_parity) npc.isHostile = true;
  npc.labWeapons = armed;
  npc._labDryFists = false;
  npc._labFleeLatch = false;
  npc._labFleeT = 0;
  // Equipos por facción: aliados NO te atacan.
  npc.ignoreFactionAlliance = false;
  if (teamId == null) teamId = npc.labTeamId != null ? npc.labTeamId : 1;
  var band = combatLabFactionForTeam(teamId);
  try {
    if (typeof applyNpcFaction === 'function') applyNpcFaction(npc, band);
    else npc.faction = band;
  } catch (eF) {
    npc.faction = band;
  }
  try { npc.labTeamId = teamId; } catch (eT) {}
  // Captura mock: el luchador nace tentáculo de su casa (el brain lo ordena).
  if (_isCapture && LAB.bases && LAB.bases.byTeam && LAB.bases.byTeam[teamId] &&
      LAB.bases.byTeam[teamId].id != null) {
    npc.factionAnchorId = LAB.bases.byTeam[teamId].id;
    npc.territoryRole = armed ? 'ranged' : 'melee';
  }

  if (wantFists && typeof enableFistsCombat === 'function') {
    // Sin overrides numéricos: daño/velocidad/detección/guardia = mundo
    // (spawnRobot + personalidad, aplicados arriba/abajo como en el mundo).
    enableFistsCombat(npc, {
      meleeOnly: meleeOnly,
      attackRange: (typeof ep.attackRange === 'number') ? ep.attackRange : undefined
    });
  } else if (!armed) {
    npc.fistsCombat = true;
    npc.canRanged = false;
    npc.rangedRange = 0;
  } else {
    // Armado: pistola, un cargador (sin reserva / sin refill).
    npc.fistsCombat = false;
    npc.canRanged = true;
    npc.rangedRange = 18;
    // Melee fallback reach (spawn enableFists leaves ~1.4 — restore gunfight spacing).
    npc.attackRange = 2.4;
    npc.attackMode = 'ranged';
  }
  try {
    if (typeof applyNpcPersonality === 'function') {
      npc._persBase = null;
      applyNpcPersonality(npc, npc.personality || null);
    }
  } catch (e) {}
  try {
    if (typeof applyNpcWeaponKit === 'function') {
      applyNpcWeaponKit(npc, armed ? 'pistol' : 'unarmed');
    }
  } catch (eW) {}
  if (armed) {
    try {
      // Un cargador: magazine lleno, sin ammo bag / sin refill.
      npc.ammo = 0;
      npc.magazineSize = npc.magazineSize || 12;
      npc.magazine = npc.magazineSize;
      npc.fistsCombat = false;
      npc.canRanged = true;
      npc.holsters = true;
      npc.weaponKit = 'pistol';
      if (npc.body && typeof npc.body.ensureGunProp === 'function') {
        npc.body.ensureGunProp(true);
      } else if (npc.body && typeof npc.body.setGun === 'function') {
        npc.body.setGun(true);
      }
    } catch (eMag) {}
  }
  return npc;
}

function spawnCombatLabPack() {
  try { combatLabApplyRoundPolicy(); } catch (eP) {}
  spawnCombatLabEnemyRoster();
}

/** Arranca un round con LAB.mode + LAB.weapons actuales. */
function beginCombatLabRound() {
  if (!LAB.active) return;
  // Teardown while not fighting — quiet base clears must not win/lose.
  LAB.matchState = 'resetting';
  LAB.prizeGranted = false;
  // Keep LAB.prizeDelta across rematches; exit restore re-applies the total.
  if (LAB.entry === 'gremio') LAB.match = 'lab_match';
  try { hideCombatLabConfigScreen(); } catch (eH) {}
  try { combatLabSilentClearNpcs(); } catch (e) {}
  try { combatLabClearBases(); } catch (eB) {}
  try { resetCombatLabStats(); } catch (e) {}
  try { combatLabApplyRoundPolicy(); } catch (eP) {}
  var modeId = combatLabNormalizeMode(LAB.mode || '1v1');
  if (modeId === 'captura') {
    var _riv = combatLabResolveFactions().rivals;
    LAB._captureRivalBand = _riv.length ? _riv[Math.floor(Math.random() * _riv.length)] : 'blue';
  }
  try {
    if (player) {
      player.health = player.maxHealth || 100;
      player.stamina = player.maxStamina || 100;
      player.staminaExhausted = false;
      player._staminaRestTimer = 0;
      try { player.velocity.set(0, 0, 0); } catch (eV) {}
      player._meleePending = null;
      if (typeof player.setGuard === 'function') player.setGuard(false);
      if (typeof placePlayerAt === 'function') placePlayerAt(combatLabPlayerSpawn(modeId));
      try {
        player.faction = combatLabResolveFactions().player;
      } catch (eF) {}
      try { player.updateStatsHUD(); } catch (eH2) {}
    }
  } catch (e4) {}
  try { if (typeof meleeCooldown !== 'undefined') meleeCooldown = 0; } catch (e) {}
  try { applyCombatLabLoadout(); } catch (e) {}
  try { spawnCombatLabBases(); } catch (eBase) { console.warn('lab bases', eBase); }
  try { spawnCombatLabPack(); } catch (e) {}
  if (modeId === 'captura') {
    try { setupCombatLabCaptureMock(); } catch (eCap) { console.warn('lab captura mock', eCap); }
  }
  LAB.matchState = 'fighting';
  try {
    isGamePaused = false;
    if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
  } catch (eP) {}
  try {
    if (typeof lockPointer === 'function') lockPointer();
  } catch (eL) {}
  try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (eH) {}
}

function restartCombatLab() {
  if (!LAB.active) return;
  beginCombatLabRound();
}

function onCombatLabLoaded(def) {
  activateCombatLab(def);
  try {
    if (typeof enemySpawns !== 'undefined' && enemySpawns) enemySpawns.length = 0;
    waveNumber = 0;
    waveRespawnAt = 0;
  } catch (e) {}
  var pending = null;
  try {
    pending = (typeof window !== 'undefined' && window.__gremioMatchPending) || null;
    if (typeof window !== 'undefined') window.__gremioMatchPending = null;
  } catch (eP) { pending = null; }
  if (pending) {
    LAB.entry = 'gremio';
    LAB.match = 'lab_match';
    try {
      if (!LAB.invStash) LAB.invStash = gremioLabSnapshotInventory();
    } catch (eS) {}
    try {
      if (!LAB.returnCtx) LAB.returnCtx = gremioLabCaptureReturnCtx();
    } catch (eR) {}
  } else {
    LAB.entry = LAB.entry || 'menu';
    if (LAB.entry !== 'gremio') LAB.match = null;
  }
  LAB.mode = combatLabNormalizeMode(LAB.mode || '1v1');
  try {
    if (typeof placePlayerAt === 'function') placePlayerAt(combatLabPlayerSpawn(LAB.mode));
  } catch (eSp) {}
  // Config primero — no pelea automática.
  LAB.matchState = 'config';
  try { showCombatLabConfigScreen({ result: null }); } catch (eC) {
    console.error('combat lab config', eC);
  }
}

function buildCombatLabLevel(def) {
  // Room walls come from buildRoom(def). Covers + carteles = arena pocket 60.
  var arena = (COMBAT_LAB && COMBAT_LAB.arena) || combatLabBuildArenaData();
  var half = (def && def.size ? def.size : arena.size || 60) / 2;
  var cartelZ = Math.max(8, half - 2.5);

  try {
    if (typeof placeCartel === 'function') {
      placeCartel(
        ['COMBAT LAB', 'Pocket 60', 'Elegí modo en el menú'],
        {
          x: 0, z: cartelZ, rotY: Math.PI, width: 3.2, height: 1.45, style: 'poste',
          detail: [
            'Habitación-pocket: sin tiles ni capital.',
            '1v1 · 4v4 · 4v4v4 — equipos por facción.',
            '4v4v4: romper base rival + eliminar su equipo.',
            'Tick Armas: un cargador (sin reserva).'
          ]
        }
      );
    }
  } catch (e) { console.warn('combat lab cartel', e); }

  // Cover boxes (Plantilla A) — colliders
  try {
    var covers = arena.cover || [];
    for (var ci = 0; ci < covers.length; ci++) {
      var c = covers[ci];
      if (!c) continue;
      var mat = null;
      try {
        mat = typeof materialFromToken === 'function'
          ? materialFromToken('wood-prop', { roughness: 0.85 })
          : null;
      } catch (eM) { mat = null; }
      if (!mat && typeof THREE !== 'undefined') {
        mat = new THREE.MeshStandardMaterial({ color: 0x8a6f45, roughness: 0.9 });
      }
      var mesh = new THREE.Mesh(
        new THREE.BoxGeometry(c.w || 1.5, c.h || 1.2, c.d || 1.5),
        mat
      );
      mesh.position.set(c.x, (c.h || 1.2) / 2, c.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = c.id || ('arena_cover_' + ci);
      mesh.userData.arenaCover = true;
      mesh.userData.allowBuildingOnTop = false;
      mesh.isStatic = true;
      try {
        mesh.geometry.computeBoundingBox();
        mesh.updateMatrixWorld(true);
        mesh.userData.worldBoundingBox = new THREE.Box3().setFromObject(mesh);
      } catch (eB) {}
      scene.add(mesh);
      try { if (typeof collidableObjects !== 'undefined') collidableObjects.push(mesh); } catch (eC) {}
      try { if (typeof roomObjects !== 'undefined') roomObjects.push(mesh); } catch (eR) {}
    }
  } catch (eCov) { console.warn('combat lab cover', eCov); }

  // Pads en spawns 1v1 + aux (orientación)
  try {
    var pts = COMBAT_LAB.spawnPoints || [];
    for (var k = 0; k < pts.length; k++) {
      var m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12),
        typeof materialFromToken === 'function'
          ? materialFromToken('struct-neutral', { roughness: 0.9 })
          : new THREE.MeshStandardMaterial({ color: 0x555555 })
      );
      m.position.set(pts[k].x, 0.04, pts[k].z);
      m.receiveShadow = true;
      m.raycast = function () {};
      scene.add(m);
      if (typeof roomObjects !== 'undefined') roomObjects.push(m);
    }
  } catch (e) {}
}

function combatLabBlocksCraft() {
  return isCombatLabActive() && LAB.craft === false;
}

/** Cinturón cerrado en rounds fists (entrada gremio o lab sin armas). */
function isGremioBeltLocked() {
  return !!(LAB && LAB.active && LAB.matchState === 'fighting' && !LAB.weapons);
}

function gremioLabSnapshotEconomy(inv) {
  var eco = null;
  try {
    if (!inv || typeof inv.serializeProfile !== 'function') return null;
    var full = inv.serializeProfile();
    if (!full) return null;
    eco = {
      bagTier: full.bagTier,
      craftedFlags: full.craftedFlags,
      keys: full.keys,
      currencies: full.currencies,
      marketProgress: full.marketProgress,
      docs: full.docs,
      tramiteTerritorial: full.tramiteTerritorial,
      statsClient: full.statsClient,
      bagStashes: full.bagStashes,
      deathBag: full.deathBag
    };
  } catch (e) {}
  return eco;
}

function gremioLabRestoreEconomy(inv, eco) {
  if (!inv || !eco) return;
  try {
    if (typeof inv._hydrateEconomy === 'function') {
      inv._hydrateEconomy(eco);
    } else if (eco.currencies && inv.currencies) {
      inv.currencies = Object.assign({}, eco.currencies);
    }
  } catch (eH) {}
  try {
    if (eco.bagTier != null) inv.bagTier = eco.bagTier | 0;
  } catch (eB) {}
  try {
    if (eco.craftedFlags) inv.craftedFlags = Object.assign({}, eco.craftedFlags);
  } catch (eC) {}
  try {
    if (Array.isArray(eco.keys)) {
      inv._keys = eco.keys.filter(function (k) { return k && k.id; })
        .map(function (k) { return { id: k.id, name: k.name || k.id }; });
    }
  } catch (eK) {}
  try {
    if (eco.bagStashes) inv.bagStashes = JSON.parse(JSON.stringify(eco.bagStashes));
  } catch (eS) {}
  try {
    inv.deathBag = eco.deathBag ? JSON.parse(JSON.stringify(eco.deathBag)) : null;
  } catch (eD) {}
}

function gremioLabSnapshotInventory() {
  var snap = { quickSlots: [], slots: [], equipped: null, economy: null };
  try {
    if (typeof player === 'undefined' || !player || !player.inventory) return snap;
    var inv = player.inventory;
    inv._suspendPersist = true;
    try {
      for (var i = 0; i < (inv.quickSlots || []).length; i++) {
        snap.quickSlots[i] = inv.quickSlots[i] || null;
      }
      for (var j = 0; j < (inv.slots || []).length; j++) {
        snap.slots[j] = inv.slots[j] || null;
      }
      snap.equipped = inv.equippedItem || null;
      snap.economy = gremioLabSnapshotEconomy(inv);
    } finally {
      inv._suspendPersist = false;
    }
  } catch (e) {}
  return snap;
}

/**
 * Restore pre-lab belt/bag + economy. Optional prizeDelta re-applied after economy
 * restore so win currency survives a full economy roll-back.
 */
function gremioLabRestoreInventory(snap, prizeDelta) {
  if (!snap) return;
  try {
    if (typeof player === 'undefined' || !player || !player.inventory) return;
    var inv = player.inventory;
    inv._suspendPersist = true;
    try {
      var qi = 0;
      for (qi = 0; qi < inv.quickSlots.length; qi++) {
        inv.quickSlots[qi] = (snap.quickSlots && snap.quickSlots[qi]) ? snap.quickSlots[qi] : null;
      }
      if (inv.slots && snap.slots) {
        for (var si = 0; si < inv.slots.length; si++) {
          inv.slots[si] = snap.slots[si] || null;
        }
      }
      inv.equippedItem = snap.equipped || null;
      if (snap.economy) gremioLabRestoreEconomy(inv, snap.economy);
      if (prizeDelta && prizeDelta.key && prizeDelta.amount > 0 &&
          typeof inv.addCurrency === 'function') {
        try { inv.addCurrency(prizeDelta.key, prizeDelta.amount); } catch (eP) {}
      }
      try {
        if (inv.equippedItem && inv.equippedItem.toolType) {
          player.currentTool = inv.equippedItem.toolType;
        } else {
          player.currentTool = (typeof TOOLS !== 'undefined' && TOOLS.HANDS) ? TOOLS.HANDS : player.currentTool;
        }
      } catch (eT) {}
    } finally {
      inv._suspendPersist = false;
    }
    try { inv.updateQuickSlotUI(); } catch (e) {}
    try { if (typeof player.updateToolModelVisibility === 'function') player.updateToolModelVisibility(); } catch (e) {}
    try { if (typeof player.syncBodyToolMount === 'function') player.syncBodyToolMount(); } catch (e) {}
    try { if (typeof player.updateToolHUD === 'function') player.updateToolHUD(); } catch (e) {}
    try { if (typeof updateActionButton === 'function') updateActionButton(); } catch (e) {}
  } catch (e2) {}
}

function gremioLabCaptureReturnCtx() {
  var ctx = {
    href: null,
    levelId: null,
    spawn: null,
    quadrant: !!(typeof window !== 'undefined' && window.__lagrietaQuadrantMode)
  };
  try { ctx.href = String(location.href || ''); } catch (e) {}
  try {
    if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current) ctx.levelId = LEVEL.current;
  } catch (e2) {}
  try {
    if (typeof player !== 'undefined' && player && player.container) {
      ctx.spawn = {
        x: player.container.position.x,
        z: player.container.position.z,
        rot: player.container.rotation.y
      };
    }
  } catch (e3) {}
  return ctx;
}

function gremioLabBackupPolicy() {
  if (!COMBAT_LAB || !COMBAT_LAB.enemyPolicy) return;
  if (LAB.policyBackup) return;
  try {
    LAB.policyBackup = JSON.parse(JSON.stringify(COMBAT_LAB.enemyPolicy));
  } catch (e) {
    LAB.policyBackup = {
      count: COMBAT_LAB.enemyPolicy.count,
      onKillSpawn: COMBAT_LAB.enemyPolicy.onKillSpawn,
      maxAlive: COMBAT_LAB.enemyPolicy.maxAlive,
      npcFights: COMBAT_LAB.enemyPolicy.npcFights
    };
  }
}

function gremioLabRestorePolicy() {
  if (!LAB.policyBackup || !COMBAT_LAB || !COMBAT_LAB.enemyPolicy) {
    LAB.policyBackup = null;
    return;
  }
  try {
    var b = LAB.policyBackup;
    var keys = Object.keys(b);
    for (var i = 0; i < keys.length; i++) {
      COMBAT_LAB.enemyPolicy[keys[i]] = b[keys[i]];
    }
  } catch (e) {
    try {
      var b2 = LAB.policyBackup;
      COMBAT_LAB.enemyPolicy.count = b2.count;
      COMBAT_LAB.enemyPolicy.onKillSpawn = b2.onKillSpawn;
      COMBAT_LAB.enemyPolicy.maxAlive = b2.maxAlive;
      COMBAT_LAB.enemyPolicy.npcFights = b2.npcFights;
      if (b2.meleeOnly != null) COMBAT_LAB.enemyPolicy.meleeOnly = b2.meleeOnly;
      if (b2.fists != null) COMBAT_LAB.enemyPolicy.fists = b2.fists;
    } catch (e2) {}
  }
  LAB.policyBackup = null;
}

function gremioLabApplyMatchPolicy() {
  gremioLabBackupPolicy();
  if (!COMBAT_LAB || !COMBAT_LAB.enemyPolicy) return;
  COMBAT_LAB.enemyPolicy.count = 1;
  COMBAT_LAB.enemyPolicy.onKillSpawn = 0;
  COMBAT_LAB.enemyPolicy.maxAlive = 1;
  COMBAT_LAB.enemyPolicy.npcFights = false;
}

/** Legacy: ya no arranca pelea; abre config (por si algo lo llama). */
function beginGremioMatch(mode) {
  try {
    if (!LAB.invStash) LAB.invStash = gremioLabSnapshotInventory();
  } catch (eS) {}
  try {
    if (!LAB.returnCtx) LAB.returnCtx = gremioLabCaptureReturnCtx();
  } catch (eR) {}
  LAB.entry = 'gremio';
  LAB.match = 'lab_match';
  LAB.matchState = 'config';
  showCombatLabConfigScreen({ result: null });
}

/**
 * Entrada desde diálogo capital → lab → pantalla config (mismo flujo que menú ⚔).
 */
function startGremioLabMatch(mode) {
  mode = mode || '1v1_melee';
  LAB.entry = 'gremio';
  try {
    LAB.invStash = gremioLabSnapshotInventory();
    LAB.returnCtx = gremioLabCaptureReturnCtx();
  } catch (e) {}
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('gremioLabReturnHref', (LAB.returnCtx && LAB.returnCtx.href) || '');
    }
  } catch (eS) {}
  try { window.__gremioMatchPending = mode; } catch (eP) {}
  if (typeof playLevel !== 'function') {
    try {
      if (typeof lvToast === 'function') lvToast('No se pudo cargar el Combat Lab');
    } catch (eT) {}
    return;
  }
  playLevel('combat_lab', {
    holdAtMenu: false,
    preserveInventory: true,
    gremioMatch: mode
  });
}

function gremioLabCheckWin() {
  if (!LAB.active || LAB.matchState !== 'fighting') return;
  if (LAB.matchState === 'won' || LAB.matchState === 'lost') return;

  // 4v4v4: win = bases rivales rotas Y todos los rivales muertos; lose = tu base caída
  if (combatLabModeHasBases(LAB.mode) && LAB.bases) {
    if (!combatLabPlayerBaseAlive()) {
      gremioLabOnPlayerDown();
      return;
    }
    var rivalsDead = combatLabCountEnemyAlive() <= 0;
    var basesDown = combatLabRivalBasesAliveCount() <= 0;
    if (rivalsDead && basesDown) {
      LAB.matchState = 'won';
      try { localStorage.setItem('gremio_1v1_last', 'win'); } catch (eF) {}
      try { combatLabGrantWinPrize(); } catch (eP) {}
      showCombatLabConfigScreen({ result: 'won' });
      return;
    }
    return;
  }

  var alive = combatLabCountEnemyAlive();
  if (alive <= 0) {
    LAB.matchState = 'won';
    try { localStorage.setItem('gremio_1v1_last', 'win'); } catch (eF2) {}
    try { combatLabGrantWinPrize(); } catch (eP2) {}
    showCombatLabConfigScreen({ result: 'won' });
  }
}

function gremioLabOnPlayerDown() {
  if (!LAB.active || LAB.matchState !== 'fighting') return false;
  if (LAB.matchState === 'won' || LAB.matchState === 'lost') return true;
  LAB.matchState = 'lost';
  try {
    if (typeof player !== 'undefined' && player) {
      player.health = Math.max(player.health, 1);
      try { player.updateStatsHUD(); } catch (e) {}
    }
  } catch (e2) {}
  showCombatLabConfigScreen({ result: 'lost' });
  return true;
}

function isGremioLabOverlayOpen() {
  try {
    return !!document.getElementById('gremioLabOverlay');
  } catch (e) {
    return false;
  }
}

function gremioLabClearModalFlag() {
  try {
    if (typeof openModal !== 'undefined' && openModal === 'gremioLab') openModal = null;
  } catch (e) {}
}

function hideCombatLabConfigScreen() {
  try {
    var el = document.getElementById('gremioLabOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  } catch (e) {}
  gremioLabClearModalFlag();
}

function gremioLabHideOverlay() {
  hideCombatLabConfigScreen();
}

function gremioLabShowOverlay(result) {
  showCombatLabConfigScreen({ result: result });
}

/**
 * Pantalla config unificada (antes y después del round).
 * opts.result: null | 'won' | 'lost'
 */
function showCombatLabConfigScreen(opts) {
  opts = opts || {};
  hideCombatLabConfigScreen();
  LAB.matchState = (opts.result === 'won' || opts.result === 'lost') ? opts.result : 'config';

  try {
    if (typeof beginModalPause === 'function') beginModalPause();
    else {
      isGamePaused = true;
      try { document.exitPointerLock(); } catch (eX) {}
    }
  } catch (ePause) {
    try { isGamePaused = true; } catch (eP2) {}
    try { document.exitPointerLock(); } catch (eX2) {}
  }
  try {
    if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
  } catch (eHide) {}
  try { openModal = 'gremioLab'; } catch (eOm) {}

  var mode = combatLabNormalizeMode(LAB.mode || '1v1');
  var weapons = !!LAB.weapons;
  var fromGremio = LAB.entry === 'gremio';
  var hasReturn = false;
  try {
    hasReturn = !!(LAB.returnCtx && LAB.returnCtx.href) ||
      !!(typeof sessionStorage !== 'undefined' && sessionStorage.getItem('gremioLabReturnHref'));
  } catch (eR) {}

  var el = document.createElement('div');
  el.id = 'gremioLabOverlay';
  el.className = 'rg-overlay';

  var card = document.createElement('div');
  card.className = 'rg-panel rg-modalbox narrow rg-lab-card';

  if (opts.result === 'won' || opts.result === 'lost') {
    var resultEl = document.createElement('div');
    resultEl.className = 'rg-lab-result ' + (opts.result === 'won' ? 'won' : 'lost');
    resultEl.textContent = opts.result === 'won' ? 'GANASTE' : 'PERDISTE';
    card.appendChild(resultEl);
  }

  var titleEl = document.createElement('h2');
  titleEl.className = 'rg-title';
  titleEl.textContent = fromGremio ? 'GREMIO' : 'COMBAT LAB';
  card.appendChild(titleEl);

  var blurb = document.createElement('p');
  blurb.className = 'rg-lab-blurb';
  blurb.textContent =
    'Elegí el formato y si pelean con armas. Los equipos son por facción: tus compañeros no te atacan. ' +
    'Con Armas, todos (vos y NPCs) entran con pistola y un solo cargador — sin balas de reserva. ' +
    '4v4v4: cada equipo tiene una base; ganás rompiendo las bases rivales y matando a todos los de esos equipos (perdés si cae la tuya).';
  card.appendChild(blurb);

  var modeRow = document.createElement('div');
  modeRow.className = 'rg-lab-modes';
  function syncModeBtns() {
    var all = modeRow.querySelectorAll('button[data-mode]');
    for (var i = 0; i < all.length; i++) {
      var on = all[i].getAttribute('data-mode') === mode;
      all[i].classList.toggle('is-on', on);
      all[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  ['1v1', '4v4', 'captura', '4v4v4'].forEach(function (m) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rg-btn rg-btn-small rg-lab-mode';
    b.textContent = m;
    b.setAttribute('data-mode', m);
    b.addEventListener('click', function (ev) {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
      mode = m;
      LAB.mode = m;
      syncModeBtns();
    });
    modeRow.appendChild(b);
  });
  syncModeBtns();
  card.appendChild(modeRow);

  var tickRow = document.createElement('label');
  tickRow.className = 'rg-hud-opt rg-lab-tick';
  var tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.checked = weapons;
  tick.addEventListener('change', function () {
    weapons = !!tick.checked;
    LAB.weapons = weapons;
  });
  tickRow.appendChild(tick);
  tickRow.appendChild(document.createTextNode('Armas (pistola · 1 cargador)'));
  card.appendChild(tickRow);

  var row = document.createElement('div');
  row.className = 'rg-lab-actions';
  function mkBtn(label, primary, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rg-btn' + (primary ? ' rg-btn-primary' : '');
    b.textContent = label;
    var busy = false;
    b.addEventListener('click', function (ev) {
      try { ev.preventDefault(); } catch (e) {}
      try { ev.stopPropagation(); } catch (e2) {}
      if (busy) return;
      busy = true;
      try { fn(); } finally {
        setTimeout(function () { busy = false; }, 400);
      }
    });
    return b;
  }
  var startLabel = (opts.result === 'won' || opts.result === 'lost') ? 'Otra vez' : 'Empezar';
  row.appendChild(mkBtn(startLabel, true, function () {
    LAB.mode = mode;
    LAB.weapons = !!tick.checked;
    beginCombatLabRound();
  }));
  if (fromGremio || hasReturn) {
    row.appendChild(mkBtn('Volver a la plaza', false, function () {
      returnFromGremioLab();
    }));
  } else {
    row.appendChild(mkBtn('Salir', false, function () {
      leaveCombatLabToMenu();
    }));
  }
  card.appendChild(row);
  el.appendChild(card);
  el.addEventListener('mousedown', function (ev) {
    try { ev.stopPropagation(); } catch (e) {}
  });
  el.addEventListener('click', function (ev) {
    try { ev.stopPropagation(); } catch (e) {}
  });
  document.body.appendChild(el);
  try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (eH) {}
}

function leaveCombatLabToMenu() {
  try { hideCombatLabConfigScreen(); } catch (e) {}
  try { deactivateCombatLab(); } catch (e2) {}
  try {
    if (typeof LEVEL !== 'undefined' && LEVEL) {
      LEVEL.awaitingDeploy = true;
      LEVEL.menuOpen = true;
    }
  } catch (e3) {}
  try {
    if (typeof renderMainMenu === 'function') renderMainMenu();
  } catch (e4) {
    try {
      if (typeof playLevel === 'function') playLevel('mundo-1', { holdAtMenu: true });
    } catch (e5) {}
  }
}

/** ¿El href es capital/cuadrante (path JUGAR del site), no campaña pelada? */
function gremioLabHrefLooksLikeCapital(href) {
  if (!href) return false;
  try {
    var u = new URL(String(href), location.href);
    return !!(u.searchParams.get('quadrant') || u.searchParams.get('place'));
  } catch (e) {
    return /(?:\?|&)(?:quadrant|place)=/.test(String(href));
  }
}

/** URL de vuelta: mismo sector + resume directo (sin menú madre). */
function gremioLabBuildCapitalReturnHref(href, spawn) {
  var u = new URL(String(href), location.href);
  u.searchParams.set('resume', '1');
  u.searchParams.set('from', 'gremio');
  try {
    if (spawn && isFinite(Number(spawn.x)) && isFinite(Number(spawn.z))) {
      u.searchParams.set('px', String(spawn.x));
      u.searchParams.set('pz', String(spawn.z));
      if (isFinite(Number(spawn.rot))) u.searchParams.set('pyaw', String(spawn.rot));
    }
  } catch (e) {}
  return u.toString();
}

/** Persistir mochila para hard-reload (saveProfile bloquea en combat_lab). */
function gremioLabPersistInvForReload(stash, prizeDelta) {
  try { gremioLabRestoreInventory(stash, prizeDelta); } catch (e) {}
  try {
    if (typeof player === 'undefined' || !player || !player.inventory) return;
    if (typeof player.inventory.serializeProfile !== 'function') return;
    var prof = player.inventory.serializeProfile();
    try { sessionStorage.setItem('gremioLabInvProfile', JSON.stringify(prof)); } catch (eS) {}
    try { localStorage.setItem('lagrieta_inventory_profile_v1', JSON.stringify(prof)); } catch (eL) {}
  } catch (e2) {}
}

function returnFromGremioLab() {
  var stash = LAB.invStash;
  var ctx = LAB.returnCtx;
  var prizeDelta = LAB.prizeDelta ? { key: LAB.prizeDelta.key, amount: LAB.prizeDelta.amount } : null;
  var won = LAB.matchState === 'won';
  try { gremioLabHideOverlay(); } catch (e) {}
  try { isGamePaused = true; } catch (e) {}
  try { document.exitPointerLock(); } catch (eLock) {}
  LAB.invStash = null;
  // Desactivar lab antes de persistir (candados de perfil / cinturón).
  try { deactivateCombatLab(); } catch (e3) {}
  try { gremioLabPersistInvForReload(stash, prizeDelta); } catch (e2) {}

  var href = ctx && ctx.href;
  try {
    if (!href && typeof sessionStorage !== 'undefined') {
      href = sessionStorage.getItem('gremioLabReturnHref') || '';
    }
  } catch (eS) {}

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('gremioLabReturnToast', won ? 'win' : 'lose');
    }
  } catch (eT) {}

  // Path producto: hard return al href de capital (34-host re-arma plaza/NPC).
  if (gremioLabHrefLooksLikeCapital(href)) {
    var dest = gremioLabBuildCapitalReturnHref(href, ctx && ctx.spawn);
    try { window.__fpsLeaving = true; } catch (eL) {}
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('gremioLabReturnHref');
    } catch (eC) {}
    try { location.assign(dest); } catch (eA) {
      try { location.href = dest; } catch (eH) {}
    }
    return;
  }

  // Fallback: entrada sin cuadrante (menú ⚔ Combat Lab) — soft mundo-1 campaña.
  if (typeof playLevel === 'function') {
    var spawn = (ctx && ctx.spawn) ? ctx.spawn : undefined;
    var p = playLevel('mundo-1', {
      holdAtMenu: false,
      preserveInventory: true,
      spawn: spawn
    });
    var after = function () {
      try { gremioLabRestoreInventory(stash, prizeDelta); } catch (eR) {}
      try {
        if (typeof lvToast === 'function') {
          lvToast(won ? 'Volviste · gremio OK' : 'Volviste del gremio');
        }
      } catch (eToast) {}
      try {
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('gremioLabReturnToast');
      } catch (eRm) {}
    };
    if (p && typeof p.then === 'function') p.then(after).catch(after);
    else after();
    return;
  }
  if (href) {
    try { location.assign(href); } catch (eL2) {}
  }
}

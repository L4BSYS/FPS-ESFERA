// js/32-faction-territory.js — Fantasy territorial: FactionAnchor + bipolar zone + keep-alive spawn.
// LOAD: after 24-world-zone.js + npcPresence.js (FACTION_SHIRT) + 02-systems placeTotem + 07-spawns.
// Ancla = prop abstracto (skin house en cuadrante, totem en demo). HP destruible tipo mesa.
// T2: spawn keep-alive 2 melee + 1 ranged while anchor alive (generic for all factions).

var factionAnchors = [];
// Stock acopiado por faccion: sobrevive al recreado del ancla (la casa se
// mueve al reclamar otro tile y vuelve a dibujarse; el botin queda).
var _anchorStockByFaction = {};
// Stock por CASA (quadrant+faccion), persistido en localStorage: la casa que
// quedo en otro quadrant conserva lo suyo al volver; quadrant virgen = 0.
try {
  var savedStockRaw = (typeof localStorage !== 'undefined')
    ? localStorage.getItem('lagrieta_hive_stock_v1') : null;
  if (savedStockRaw) {
    var parsedStock = JSON.parse(savedStockRaw);
    if (parsedStock && typeof parsedStock === 'object') _anchorStockByFaction = parsedStock;
  }
} catch (eStockLoad) {}

function hiveStockKeyFor(faction) {
  var qid = 'local';
  try {
    if (typeof window !== 'undefined') {
      if (window.__lagrietaQuadrantId) qid = String(window.__lagrietaQuadrantId);
      else if (window.location) {
        var qp = new URLSearchParams(window.location.search).get('quadrant');
        if (qp) qid = qp;
      }
    }
    if (qid === 'local' && typeof LEVEL !== 'undefined' && LEVEL && LEVEL.quadrantId) {
      qid = String(LEVEL.quadrantId);
    }
  } catch (e) {}
  return qid + ':' + faction;
}

function hivePersistStockSnapshot() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('lagrieta_hive_stock_v1', JSON.stringify(_anchorStockByFaction));
    }
  } catch (e) {}
}
// Luces de casa por faccion (mismo lenguaje que la capital: sodio/LED/fogata).
var _anchorLights = [];
var _anchorLightLoopOn = false;
var _anchorLightLastTs = 0;
/** Radio de la esfera de deposito alrededor de la caja (cualquier lado). */
var HIVE_DEPOSIT_R = 5.0;
var HIVE_DEBUG_WORK = false;
try {
  HIVE_DEBUG_WORK = (typeof window !== 'undefined' && window.location &&
    /[?&]debugWork=1\b/.test(window.location.search));
} catch (eDbgFlag) {}
var _factionAnchorIdSeq = 1;

var FACTION_ANCHOR_LABEL = {
  red: 'Rojos',
  blue: 'Azules',
  yellow: 'Amarillos'
};

function updateFactionAnchorBar(anchor) {
  if (!anchor || !anchor.bar) return;
  var r = Math.max(0, Math.min(1, anchor.hp / (anchor.maxHp || 1)));
  try {
    anchor.bar.scale.x = 1.4 * r;
    anchor.bar.material.color.set(r > 0.6 ? 0x4CAF50 : (r > 0.3 ? 0xFFA500 : 0xff3333));
  } catch (e) {}
}

function tintFactionAnchor(anchor) {
  if (!anchor || !anchor.totem || !anchor.totem.top || !anchor.totem.top.material) return;
  var shirt = (typeof FACTION_SHIRT !== 'undefined' && FACTION_SHIRT[anchor.faction])
    ? FACTION_SHIRT[anchor.faction]
    : ({ red: 0xa53a3a, blue: 0x3a5a8a, yellow: 0xd6b73a }[anchor.faction] || 0x66e06a);
  try {
    anchor.totem.top.material.color.setHex(shirt);
    anchor.totem.top.material.emissive.setHex(shirt);
    anchor.totem.top.material.emissiveIntensity = anchor.hp > 0 ? 0.85 : 0.1;
  } catch (e) {}
}

/**
 * Place a FactionAnchor (totem skin) with HP. Links optional zone ids.
 * @param {object} opts { faction, x, z, kind?, hp?, label?, zoneId?, spawnZoneId? }
 */
/**
 * Mástil de capital: poste alto con bandera de facción. Es el ancla central
 * de la plaza; desde ahí spawnea la defensa. La bandera es `top` para el
 * tinte por facción de tintFactionAnchor.
 */
function buildFactionMast(faction, x, z) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) {
    return null;
  }
  var shirt = (typeof FACTION_SHIRT !== 'undefined' && FACTION_SHIRT[faction]) ||
    0x888888;
  var g = new THREE.Group();
  g.name = 'factionMast_' + faction;
  var base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.75, 0.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x555550, roughness: 0.9 }));
  base.position.y = 0.25;
  var pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.11, 7.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.6, metalness: 0.3 }));
  pole.position.y = 3.85;
  var flagMat = new THREE.MeshStandardMaterial({
    color: shirt, emissive: shirt, emissiveIntensity: 0.85,
    roughness: 0.7, side: THREE.DoubleSide
  });
  var flag = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.05), flagMat);
  flag.position.set(1.0, 6.9, 0);
  var finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), flagMat);
  finial.position.y = 7.55;
  g.add(base);
  g.add(pole);
  g.add(flag);
  g.add(finial);
  g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  g.position.set(x, 0, z);
  scene.add(g);
  try {
    if (typeof collidableObjects !== 'undefined' &&
        collidableObjects.indexOf(g) === -1) collidableObjects.push(g);
  } catch (e) {}
  try {
    if (typeof roomObjects !== 'undefined' && roomObjects.indexOf(g) === -1) {
      roomObjects.push(g);
    }
  } catch (e2) {}
  return {
    mesh: g,
    pos: new THREE.Vector3(x, 0, z),
    top: flag,
    mast: true
  };
}

function placeFactionAnchor(opts) {
  opts = opts || {};
  var faction = opts.faction || 'red';
  var x = (typeof opts.x === 'number') ? opts.x : 0;
  var z = (typeof opts.z === 'number') ? opts.z : 0;
  var kind = opts.kind || 'totem';
  var name = FACTION_ANCHOR_LABEL[faction] || faction;
  var lines = opts.lines || ['Ancla ' + name, 'E · unirse (ya)', 'Pegale · romper'];
  var detail = opts.detail || [
    'Territorio ' + name + '.',
    'La zona cura a los de la banda y daña al resto.',
    'Destruí el ancla para apagar el territorio.',
    'T3: E abrirá el modal de alianza.'
  ];

  // Skin casa (cuadrante): el ancla ES la casa de la facción — spawnea su
  // hive desde la puerta y marca el territorio con su cartel de banda.
  // Sin house factory, cae al tótem clásico (demo/playground).
  var tb = null;
  if (kind === 'mast') {
    try { tb = buildFactionMast(faction, x, z); } catch (eMast) { tb = null; }
  }
  if (!tb && kind === 'house' && typeof placeFactionHouse === 'function') {
    var houseMesh = null;
    try {
      houseMesh = placeFactionHouse({
        faction: faction, x: x, z: z, scale: 0.92
      });
    } catch (eHouse) { houseMesh = null; }
    if (houseMesh) {
      var fpH = houseMesh.userData.footprint || { w: 6.4, d: 5.6, h: 4.4 };
      var signMat = new THREE.MeshStandardMaterial({
        color: 0x333333, roughness: 0.6, metalness: 0.1,
        emissive: 0x000000, emissiveIntensity: 0.85
      });
      var sign = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.08), signMat);
      sign.position.set(0, 2.55, (fpH.d / 2) + 0.06);
      houseMesh.add(sign);
      tb = {
        mesh: houseMesh,
        pos: new THREE.Vector3(x, 0, z),
        top: sign,
        house: true
      };
      // Dialogo de la casa (stock de la colmena): sin esto la E no abria nada.
      try {
        if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog &&
            typeof LaGrietaDialog.attachPropMesh === 'function' &&
            !(houseMesh.userData && houseMesh.userData.dialogRef)) {
          LaGrietaDialog.attachPropMesh(houseMesh, {
            dialogId: 'house_visit',
            prompt: '[E] Casa · stock'
          });
        }
      } catch (eHouseDlg) {}
    }
  }
  if (!tb) {
    if (typeof placeTotem !== 'function') {
      console.warn('placeFactionAnchor: placeTotem missing');
      return null;
    }
    tb = placeTotem(lines, x, z, {
      detail: detail,
      role: 'faction_anchor',
      faction: faction,
      label: opts.label || ('Ancla ' + name),
      zoneId: opts.zoneId != null ? opts.zoneId : null
    });
  }
  if (!tb || !tb.mesh) return null;

  var id = _factionAnchorIdSeq++;
  var maxHp = (typeof opts.hp === 'number') ? opts.hp : 220;
  var anchor = {
    id: id,
    faction: faction,
    kind: kind,
    name: name,
    mesh: tb.mesh,
    totem: tb,
    pos: tb.pos.clone ? tb.pos.clone() : new THREE.Vector3(x, 0, z),
    hp: maxHp,
    maxHp: maxHp,
    stock: null, // se asigna abajo: objeto compartido por faccion (persiste)
    zoneId: opts.zoneId != null ? opts.zoneId : null,
    spawnZoneId: opts.spawnZoneId != null ? opts.spawnZoneId : null,
    bar: null,
    alive: true
  };

  tb.factionAnchor = anchor;
  tb.mesh.userData.factionAnchorRef = anchor;
  tb.mesh.userData.isFactionAnchor = true;
  try {
    tb.mesh.traverse(function (o) {
      if (o.isMesh) {
        o.userData.factionAnchorRef = anchor;
        o.userData.isFactionAnchor = true;
      }
    });
  } catch (e) {}

  try {
    var barMat = new THREE.SpriteMaterial({ color: 0x4CAF50 });
    var bar = new THREE.Sprite(barMat);
    bar.scale.set(1.4, 0.1, 1);
    bar.position.set(0, kind === 'house' ? 4.6 : (kind === 'mast' ? 8.3 : 2.7), 0);
    bar.raycast = function () {};
    tb.mesh.add(bar);
    anchor.bar = bar;
  } catch (e) {}

  if (!anchor.stock) {
    var stockKey = hiveStockKeyFor(faction);
    anchor.stock = _anchorStockByFaction[stockKey] || { wood: 0, stone: 0, metal: 0 };
    _anchorStockByFaction[stockKey] = anchor.stock;
  }
  factionAnchors.push(anchor);
  if (kind === 'house') {
    try {
      buildAnchorDepositCrate(anchor);
      refreshAnchorCrateVisual(anchor);
    } catch (eCrate) {}
    try { buildAnchorHouseLight(anchor); } catch (eLight) {}
  }
  tintFactionAnchor(anchor);
  updateFactionAnchorBar(anchor);
  try {
    if (typeof createFactionBrain === 'function') createFactionBrain(anchor);
  } catch (e) {}
  return anchor;
}

// —— Santuario faccional: aura ligada a los tiles reclamados en Lujania ——
var SANCTUARY_BAND_TO_KEY = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' };
function sanctuaryPowerForBand(band) {
  var key = SANCTUARY_BAND_TO_KEY[band] || band;
  var counts = (typeof window !== 'undefined' && window.__lagrietaPlaceTiles &&
    window.__lagrietaPlaceTiles.lujania) || {};
  var tiles = counts[key] || 0;
  if (!(tiles > 0)) return null;
  return {
    tiles: tiles,
    radius: 10 + tiles * 2,
    healPerSec: 0.6 + tiles * 0.25,
    damageCut: Math.min(0.4, tiles * 0.03)
  };
}

var _sanctuaryAuraAcc = 0;
function updateSanctuaryAuras(delta) {
  _sanctuaryAuraAcc += (delta || 0);
  if (_sanctuaryAuraAcc < 0.5) return;
  var dt = _sanctuaryAuraAcc;
  _sanctuaryAuraAcc = 0;
  if (!factionAnchors.length) return;
  if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
  var byBand = {};
  factionAnchors.forEach(function (a) {
    if (!a || !a.alive || a.hp <= 0) return;
    var p = sanctuaryPowerForBand(a.faction);
    if (p) byBand[a.faction] = p;
  });
  if (!Object.keys(byBand).length) return;
  // La casa territorial se repara de a poco bajo el aura.
  factionAnchors.forEach(function (a) {
    if (!a || !a.alive || a.hp <= 0) return;
    var p = byBand[a.faction];
    if (!p || a.hp >= a.maxHp) return;
    a.hp = Math.min(a.maxHp, a.hp + p.healPerSec * dt);
    updateFactionAnchorBar(a);
  });
  // Los NPCs del bando se curan cerca de su casa (radio del santuario).
  if (typeof npcs === 'undefined' || !npcs) return;
  for (var i = 0; i < npcs.length; i++) {
    var n = npcs[i];
    if (!n || n.health <= 0 || n.state === 'dead' || !n.container) continue;
    var np = byBand[n.faction];
    if (!np || n.health >= (n.maxHealth || 100)) continue;
    for (var j = 0; j < factionAnchors.length; j++) {
      var a2 = factionAnchors[j];
      if (!a2 || a2.faction !== n.faction || !a2.alive) continue;
      var dx = n.container.position.x - a2.pos.x;
      var dz = n.container.position.z - a2.pos.z;
      if (dx * dx + dz * dz <= np.radius * np.radius) {
        n.health = Math.min(n.maxHealth || 100, n.health + np.healPerSec * 2 * dt);
        break;
      }
    }
  }
}

function damageFactionAnchor(anchor, n, opts) {
  if (!anchor || !anchor.alive || anchor.hp <= 0) return;
  opts = opts || {};
  var dmg = n != null ? n : 15;
  if (!(dmg > 0)) return;
  var sp = sanctuaryPowerForBand(anchor.faction);
  if (sp) dmg = Math.max(1, Math.round(dmg * (1 - sp.damageCut)));
  anchor.hp -= dmg;
  updateFactionAnchorBar(anchor);
  tintFactionAnchor(anchor);
  try {
    if (typeof brainNotify === 'function') {
      brainNotify({
        type: 'anchorDamaged', anchorId: anchor.id, faction: anchor.faction,
        pos: anchor.pos || null,
        targetRef: opts.fromNpc || null,
        attackerRef: opts.fromNpc || (opts.fromPlayer ? opts.attackerRef : null),
        attacker: opts.fromNpc || null
      });
    }
  } catch (e) {}
  if (anchor.hp <= 0) {
    anchor.hp = 0;
    destroyFactionAnchor(anchor, false);
  }
}

function destroyFactionAnchor(anchor, quiet) {
  if (!anchor || !anchor.alive) return;
  anchor.alive = false;
  anchor.hp = 0;

  // Apagar zonas ligadas (territorio muere con el ancla)
  try {
    if (anchor.zoneId != null && typeof setWorldZoneEnabled === 'function') {
      setWorldZoneEnabled(anchor.zoneId, false);
    }
    if (anchor.spawnZoneId != null && typeof setWorldZoneEnabled === 'function') {
      setWorldZoneEnabled(anchor.spawnZoneId, false);
    }
  } catch (e) {}

  try {
    if (anchor.mesh) {
      scene.remove(anchor.mesh);
      var ci = collidableObjects.indexOf(anchor.mesh);
      if (ci > -1) collidableObjects.splice(ci, 1);
      try {
        anchor.mesh.traverse(function (o) {
          if (!o.isMesh) return;
          var j = collidableObjects.indexOf(o);
          if (j > -1) collidableObjects.splice(j, 1);
        });
      } catch (e2) {}
    }
  } catch (e) {}

  try {
    _anchorLights = _anchorLights.filter(function (e) { return e.anchor !== anchor; });
  } catch (eLightUnreg) {}

  try {
    if (anchor.depositCrate && anchor.depositCrate.mesh) {
      var crateG = anchor.depositCrate.mesh;
      try { if (crateG.parent) crateG.parent.remove(crateG); } catch (eCr) {}
      try { scene.remove(crateG); } catch (eCr2) {}
      if (typeof collidableObjects !== 'undefined' && collidableObjects) {
        crateG.traverse(function (o) {
          if (!o.isMesh) return;
          var j = collidableObjects.indexOf(o);
          if (j > -1) collidableObjects.splice(j, 1);
        });
      }
    }
  } catch (eCrateRm) {}

  try {
    if (typeof totems !== 'undefined' && anchor.totem) {
      var ti = totems.indexOf(anchor.totem);
      if (ti > -1) totems.splice(ti, 1);
    }
  } catch (e) {}

  try {
    if (typeof roomObjects !== 'undefined' && anchor.mesh) {
      var ri = roomObjects.indexOf(anchor.mesh);
      if (ri > -1) roomObjects.splice(ri, 1);
    }
  } catch (e3) {}

  var ai = factionAnchors.indexOf(anchor);
  if (ai > -1) factionAnchors.splice(ai, 1);

  try {
    if (typeof destroyFactionBrain === 'function') destroyFactionBrain(anchor.id);
  } catch (e) {}

  if (!quiet) {
    try {
      if (typeof lvToast === 'function') lvToast('Ancla ' + (anchor.name || '') + ' destruida');
      else if (typeof showPlacementMessage === 'function') showPlacementMessage('Ancla destruida');
    } catch (e) {}
    try { playSound('explosion'); } catch (e) {}
  }
  try {
    if (typeof combatLabOnBaseDestroyed === 'function') combatLabOnBaseDestroyed(anchor);
  } catch (eLab) {}
}

function clearFactionAnchors() {
  [...factionAnchors].forEach(function (a) {
    try { destroyFactionAnchor(a, true); } catch (e) {}
  });
  factionAnchors.length = 0;
  _factionAnchorIdSeq = 1;
  try {
    if (typeof clearFactionBrains === 'function') clearFactionBrains();
  } catch (e) {}
}

/**
 * Bundle: ancla + zona bipolar + spawn hermano keep-alive (T2).
 * Spawn starts OFF; proximity (activateRange) wakes it while anchor lives.
 * @param {object} opts { faction, x, z, radius?, spawnRadius?, enabled?, wakeSpawn?, meleeCount?, rangedCount? }
 */
function placeFactionTerritoryBundle(opts) {
  opts = opts || {};
  var faction = opts.faction || 'red';
  var x = (typeof opts.x === 'number') ? opts.x : 0;
  var z = (typeof opts.z === 'number') ? opts.z : 0;
  var radius = (typeof opts.radius === 'number') ? opts.radius : 7;
  var spawnRadius = (typeof opts.spawnRadius === 'number') ? opts.spawnRadius : Math.max(4, radius * 0.85);
  var enabled = opts.enabled !== false;
  var wakeSpawn = opts.wakeSpawn !== false; // proximity wake (default)
  var meleeCount = (typeof opts.meleeCount === 'number') ? opts.meleeCount : 2;
  var rangedCount = (typeof opts.rangedCount === 'number') ? opts.rangedCount : 1;
  // Paso E: Life civilians on house claims only (not mast/totem)
  var anchorKind = opts.kind || 'totem';
  var lifeCount = (typeof opts.lifeCount === 'number')
    ? opts.lifeCount
    : (anchorKind === 'house' ? 1 : 0);
  var name = FACTION_ANCHOR_LABEL[faction] || faction;

  if (typeof placeWorldZone !== 'function') {
    console.warn('placeFactionTerritoryBundle: placeWorldZone missing');
    return null;
  }

  var bipolar = placeWorldZone({
    mode: 'faction',
    faction: faction,
    x: x,
    z: z,
    radius: radius,
    hps: (typeof opts.hps === 'number') ? opts.hps : 14,
    dps: (typeof opts.dps === 'number') ? opts.dps : 10,
    enabled: enabled,
    label: 'Territorio ' + name,
    autoSpawn: false
  });

  var spawnZ = placeWorldZone({
    mode: 'spawn',
    faction: faction,
    x: x,
    z: z,
    radius: spawnRadius,
    enabled: false,
    autoSpawn: false, // T2 owns spawning via updateFactionTerritorySpawns
    maxAlive: meleeCount + rangedCount + lifeCount,
    interval: (typeof opts.spawnInterval === 'number') ? opts.spawnInterval : 4.5,
    label: 'Spawn ' + name,
    activateRange: (typeof opts.activateRange === 'number') ? opts.activateRange : 32
  });

  if (spawnZ) {
    spawnZ.factionKeepAlive = true;
    spawnZ.wakeOnProximity = wakeSpawn;
    spawnZ.rosterMelee = meleeCount;
    spawnZ.rosterRanged = rangedCount;
    spawnZ.rosterLife = lifeCount;
    spawnZ.lifeSpawnAcc = 0;
    spawnZ.spawnAcc = 0;
  }

  var anchor = placeFactionAnchor({
    faction: faction,
    x: x,
    z: z,
    kind: anchorKind,
    hp: opts.hp,
    zoneId: bipolar ? bipolar.id : null,
    spawnZoneId: spawnZ ? spawnZ.id : null,
    lines: opts.lines,
    detail: opts.detail
  });

  if (bipolar && anchor) bipolar.anchorId = anchor.id;
  if (spawnZ && anchor) spawnZ.anchorId = anchor.id;

  return {
    faction: faction,
    anchor: anchor,
    zone: bipolar,
    spawnZone: spawnZ
  };
}

// --- T3: player faction + cumulative alliances ---
// Primary faction comes from the site profile (users/{uid}.alignment) or from
// the first FactionAnchor the player joins. Allies are cumulative.

var _joinFactionAnchor = null;
var joinFactionOpen = false;

// Canonical band map lives in npcPresence.normalizeFactionBand — no second table here.
var _playerFactionKey = null;

function normalizePlayerFaction(faction) {
  if (!faction || typeof faction !== 'string') return null;
  try {
    if (typeof normalizeFactionBand === 'function') return normalizeFactionBand(faction);
  } catch (e) {}
  return null;
}

/** Player's primary band (red|blue|yellow) or null when neutral. */
function getPlayerFaction() {
  if (_playerFactionKey) return _playerFactionKey;
  try {
    if (typeof player !== 'undefined' && player && player.faction) return player.faction;
  } catch (e) {}
  return null;
}

/** Paint the player's visible body shirt with the primary band color. */
function applyPlayerFactionVisual(faction) {
  var key = faction || getPlayerFaction();
  if (!key) return false;
  var shirt = (typeof FACTION_SHIRT !== 'undefined') ? FACTION_SHIRT[key] : null;
  if (shirt == null) return false;
  try {
    if (typeof player === 'undefined' || !player || !player.body) return false;
    if (typeof player.body.setShirtColor === 'function') {
      return !!player.body.setShirtColor(shirt);
    }
    if (player.body.skin && typeof player.body.skin.setColor === 'function') {
      player.body.skin.setColor('shirt', shirt);
      return true;
    }
  } catch (e) {}
  return false;
}

function syncPlayerFactionToPlayer() {
  if (typeof player === 'undefined' || !player) return false;
  if (!player.factionAllies) {
    player.factionAllies = { red: false, blue: false, yellow: false };
  }
  if (!_playerFactionKey) return false;
  player.faction = _playerFactionKey;
  player.factionAllies[_playerFactionKey] = true;
  applyPlayerFactionVisual(_playerFactionKey);
  return true;
}

/**
 * Set the player's primary faction (profile alignment mapping or manual join).
 * Same-faction NPCs stop treating the player as an enemy from this frame on.
 */
function applyPlayerFaction(faction, opts) {
  var key = normalizePlayerFaction(faction);
  if (!key) return false;
  opts = opts || {};
  var changed = (_playerFactionKey !== key);
  _playerFactionKey = key;
  try {
    if (typeof player !== 'undefined' && player) {
      player.faction = key;
      player.factionAllies = player.factionAllies || { red: false, blue: false, yellow: false };
      player.factionAllies[key] = true;
    }
  } catch (e) {}
  applyPlayerFactionVisual(key);
  if (changed) {
    try { calmFactionNpcsTowardPlayer(key); } catch (e) {}
    if (!opts.silent) {
      var name = FACTION_ANCHOR_LABEL[key] || key;
      try {
        if (typeof lvToast === 'function') lvToast('Bando del jugador: ' + name);
        else if (typeof showMessage === 'function') showMessage('Bando del jugador: ' + name);
      } catch (e) {}
    }
  }
  return true;
}

/** Read users/{uid}.alignment and map it to the FPS color band. */
function loadPlayerFactionFromProfile() {
  try {
    if (typeof firebase === 'undefined' || !firebase) return;
    if (typeof firebase.auth !== 'function' || typeof firebase.firestore !== 'function') return;
    var auth = firebase.auth();
    var user = auth && auth.currentUser;
    if (!user || !user.uid) return;
    firebase.firestore().collection('users').doc(user.uid).get().then(function (doc) {
      if (!doc || !doc.exists) return;
      var mapped = normalizePlayerFaction((doc.data() || {}).alignment);
      if (mapped) applyPlayerFaction(mapped, { silent: true });
    }).catch(function () {});
  } catch (e) {}
}

try {
  if (typeof firebase !== 'undefined' && firebase && typeof firebase.auth === 'function') {
    firebase.auth().onAuthStateChanged(function (user) {
      if (user) loadPlayerFactionFromProfile();
    });
  }
} catch (e) {}

function ensurePlayerFactionAllies() {
  if (typeof player === 'undefined' || !player) return null;
  if (!player.factionAllies) {
    player.factionAllies = { red: false, blue: false, yellow: false };
  }
  if (_playerFactionKey) {
    if (!player.faction) player.faction = _playerFactionKey;
    player.factionAllies[_playerFactionKey] = true;
  }
  return player.factionAllies;
}

function isPlayerFactionAlly(faction) {
  if (!faction) return false;
  if (getPlayerFaction() === faction) return true;
  var a = ensurePlayerFactionAllies();
  return !!(a && a[faction]);
}

/** NPC treats player as combat threat? False for same band / allied band. */
function npcTreatsPlayerAsEnemy(npc) {
  if (!npc) return true;
  // Agresor activo contra esta colmena (dano concreto): se lo trata como
  // enemigo hasta que la guerra expira, aunque sea de la misma faccion.
  try {
    if (npc.factionAnchorId != null && typeof getFactionBrain === 'function') {
      var brW = getFactionBrain(npc.factionAnchorId);
      if (brW && brW.memory && brW.memory.warPlayerAggressor) return true;
    }
  } catch (eW) {}
  // Tutorial dummies and Combat Lab sparring partners always fight.
  if (npc.ignoreFactionAlliance) return true;
  if (!npc.faction) return true;
  return !isPlayerFactionAlly(npc.faction);
}

function calmFactionNpcsTowardPlayer(faction) {
  if (!faction || typeof npcs === 'undefined' || !npcs) return;
  for (var i = 0; i < npcs.length; i++) {
    var n = npcs[i];
    if (!n || n.faction !== faction || n.health <= 0 || n.state === 'dead') continue;
    try {
      if (n.target === player || (n.target && n.target.camera)) {
        n.target = null;
      }
      n._lastAttacker = null;
      n._lastAttackerUntil = 0;
      if (n._sense) {
        n._sense.aware = false;
        n._sense.heard = false;
      }
      try {
        if (typeof getFactionBrain === 'function') {
          var brC = getFactionBrain(faction);
          if (brC && brC.memory) brC.memory.warPlayerAggressor = false;
        }
      } catch (eCalmW) {}
      // Hive tentacles: drop an active hunt order and ask the brain for civil work.
      if (n.order && n.order.type === 'hunt') {
        n.order = null;
        try {
          if (typeof brainRequestOrder === 'function') brainRequestOrder(n);
        } catch (eOrder) {}
      }
      if (n.state === 'chasing' || n.state === 'attacking' || n.state === 'searching' || n.state === 'fleeing') {
        n.state = 'idle';
        n.lastKnownPlayerPos = null;
        n._lastKnownT = 0;
        n._searchLookT = 0;
        try {
          if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(n, 99, false, false);
        } catch (e2) {}
      }
    } catch (e) {}
  }
}

function joinFaction(faction) {
  var key = normalizePlayerFaction(faction);
  var a = ensurePlayerFactionAllies();
  if (!a || !key) return false;
  var name = FACTION_ANCHOR_LABEL[key] || key;
  if (a[key]) {
    try {
      if (typeof lvToast === 'function') lvToast('Ya sos aliado de los ' + name);
    } catch (e) {}
    return true;
  }
  // First band joined becomes the player's primary faction (profile wins).
  if (!getPlayerFaction() && typeof player !== 'undefined' && player) {
    _playerFactionKey = key;
    player.faction = key;
    applyPlayerFactionVisual(key);
  }
  a[key] = true;
  calmFactionNpcsTowardPlayer(key);
  try {
    if (typeof lvToast === 'function') lvToast('Aliado de los ' + name);
    else if (typeof showMessage === 'function') showMessage('Aliado de los ' + name);
  } catch (e) {}
  try { playSound('health-regen'); } catch (e) {}
  return true;
}

function ensureJoinFactionModal() {
  var m = document.getElementById('joinFactionModal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'joinFactionModal';
  m.className = 'rg-overlay';
  m.style.display = 'none';
  m.style.justifyContent = 'center';
  m.style.alignItems = 'center';
  m.innerHTML =
    '<div class="rg-panel rg-modalbox narrow" style="text-align:center;">' +
      '<h2 class="rg-title" id="joinFactionTitle">🏴 Ancla</h2>' +
      '<div id="joinFactionBody" style="font-size:20px;line-height:1.5;margin:10px 0 14px;"></div>' +
      '<div id="joinFactionActions" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;"></div>' +
    '</div>';
  document.body.appendChild(m);
  return m;
}

function closeJoinFactionModal() {
  var m = document.getElementById('joinFactionModal');
  if (m) m.style.display = 'none';
  joinFactionOpen = false;
  _joinFactionAnchor = null;
  try {
    if (typeof openModal !== 'undefined' && openModal === 'joinFaction') openModal = null;
  } catch (e) {}
  try {
    var otherOpen = (typeof invOpen !== 'undefined' && invOpen) ||
      (typeof benchOpen !== 'undefined' && benchOpen) ||
      (typeof totemOpen !== 'undefined' && totemOpen);
    if (!otherOpen) {
      isGamePaused = false;
      if (typeof lockPointer === 'function') lockPointer();
    }
  } catch (e) {}
}

function openJoinFactionModal(anchor) {
  if (!anchor || !anchor.alive) return false;
  ensurePlayerFactionAllies();
  var m = ensureJoinFactionModal();
  _joinFactionAnchor = anchor;
  var name = anchor.name || FACTION_ANCHOR_LABEL[anchor.faction] || anchor.faction;
  var already = isPlayerFactionAlly(anchor.faction);
  var title = document.getElementById('joinFactionTitle');
  var body = document.getElementById('joinFactionBody');
  var actions = document.getElementById('joinFactionActions');
  if (title) title.textContent = '🏴 Ancla ' + name;
  if (body) {
    if (already) {
      body.innerHTML = 'Ya sos <b>aliado</b> de los ' + name + '.<br>No te atacan; su zona te cura.';
    } else {
      body.innerHTML = '¿Unirte a los <b>' + name + '</b>?<br>' +
        '<span class="rg-hint">Acumulativo: podés ser amigo de varias bandas.</span>';
    }
  }
  if (actions) {
    actions.innerHTML = '';
    if (already) {
      var closeBtn = document.createElement('button');
      closeBtn.className = 'rg-btn rg-btn-small';
      closeBtn.textContent = 'Cerrar (E/ESC)';
      closeBtn.onclick = function () { closeJoinFactionModal(); };
      actions.appendChild(closeBtn);
    } else {
      var yes = document.createElement('button');
      yes.className = 'rg-btn rg-btn-primary';
      yes.textContent = 'Sí, unirme';
      yes.onclick = function () {
        joinFaction(anchor.faction);
        closeJoinFactionModal();
      };
      var no = document.createElement('button');
      no.className = 'rg-btn rg-btn-small';
      no.textContent = 'No';
      no.onclick = function () { closeJoinFactionModal(); };
      actions.appendChild(yes);
      actions.appendChild(no);
    }
  }
  try {
    if (typeof cartelOpen !== 'undefined' && cartelOpen && typeof toggleCartel === 'function') toggleCartel(false);
    if (typeof invOpen !== 'undefined' && invOpen && typeof toggleInventory === 'function') toggleInventory();
    if (typeof benchOpen !== 'undefined' && benchOpen && typeof toggleBench === 'function') toggleBench(false);
    if (typeof totemOpen !== 'undefined' && totemOpen && typeof toggleTotem === 'function') toggleTotem(false);
  } catch (e) {}
  isGamePaused = true;
  try { document.exitPointerLock(); } catch (e) {}
  m.style.display = 'flex';
  joinFactionOpen = true;
  try { openModal = 'joinFaction'; } catch (e) {}
  return true;
}

/** E on FactionAnchor → join modal (T3). */
function tryJoinFactionAnchor(anchor) {
  if (!anchor || !anchor.alive) return false;
  if (joinFactionOpen && _joinFactionAnchor === anchor) {
    closeJoinFactionModal();
    return true;
  }
  return openJoinFactionModal(anchor);
}

// --- T2 keep-alive spawn (generic for any faction) ---

/** Personality bias by faction strategy (pack vs lone). */
function pickTerritoryPersonality(faction) {
  var strat = 'lone';
  try {
    if (typeof getFactionStrategy === 'function') strat = getFactionStrategy(faction) || 'lone';
    else if (typeof FACTION_STRATEGY !== 'undefined' && FACTION_STRATEGY[faction]) {
      strat = FACTION_STRATEGY[faction];
    }
  } catch (e) {}
  var r = Math.random();
  if (strat === 'pack') {
    // pack: more bruiser / balanced, fewer cowards
    if (r < 0.4) return 'bruiser';
    if (r < 0.8) return 'balanced';
    return 'coward';
  }
  // lone: more extremes
  if (r < 0.35) return 'bruiser';
  if (r < 0.7) return 'coward';
  return 'balanced';
}

function isTerritoryMeleeNpc(npc) {
  if (!npc) return false;
  if (npc.territoryRole === 'melee') return true;
  if (npc.territoryRole === 'ranged') return false;
  if (npc.weaponKit === 'unarmed' || npc.canRanged === false || !(npc.rangedRange > 0)) return true;
  return false;
}

function countTerritoryRoster(spawnZone) {
  var out = { melee: 0, ranged: 0, total: 0 };
  if (!spawnZone || typeof npcs === 'undefined' || !npcs) return out;
  for (var i = 0; i < npcs.length; i++) {
    var n = npcs[i];
    if (!n || n.health <= 0 || n.state === 'dead') continue;
    if (n.zoneSpawnId !== spawnZone.id) continue;
    // Paso E: Life civilians are a separate roster
    if (n.territoryLife || (n.civilian && !n.territoryDefender)) continue;
    out.total++;
    if (isTerritoryMeleeNpc(n)) out.melee++;
    else out.ranged++;
  }
  return out;
}

/** Paso E — SoftBrain Life townies tied to a house spawn zone (no hive tentacle). */
function countTerritoryLife(spawnZone) {
  var n = 0;
  if (!spawnZone || typeof npcs === 'undefined' || !npcs) return n;
  for (var i = 0; i < npcs.length; i++) {
    var npc = npcs[i];
    if (!npc || npc.health <= 0 || npc.state === 'dead') continue;
    if (!npc.territoryLife) continue;
    if (npc.zoneSpawnId !== spawnZone.id) continue;
    n++;
  }
  return n;
}

/**
 * SoftBrain home pos for tile Life: door POI if house mesh registered, else anchor/zone.
 */
function territoryLifeHomePos(spawnZone) {
  var hx = spawnZone ? spawnZone.x : 0;
  var hz = spawnZone ? spawnZone.z : 0;
  var kind = 'house';
  var refId = spawnZone && spawnZone.anchorId != null ? spawnZone.anchorId : null;
  try {
    var anchor = null;
    if (refId != null && typeof factionAnchors !== 'undefined' && factionAnchors) {
      for (var ai = 0; ai < factionAnchors.length; ai++) {
        if (factionAnchors[ai] && factionAnchors[ai].id === refId) {
          anchor = factionAnchors[ai];
          break;
        }
      }
    }
    if (anchor) {
      if (anchor.kind === 'house') kind = 'house';
      else if (anchor.kind === 'mast') kind = 'plaza';
      else kind = 'anchor';
      if (anchor.pos) {
        hx = anchor.pos.x;
        hz = anchor.pos.z;
      }
      if (anchor.mesh && typeof FPSAI !== 'undefined' && FPSAI.pois &&
          typeof FPSAI.pois.worldPosFromRef === 'function') {
        var door = FPSAI.pois.worldPosFromRef(anchor.mesh);
        if (door) {
          hx = door.x;
          hz = door.z;
        }
      }
    }
  } catch (e) {}
  return { x: hx, z: hz, kind: kind, refId: refId };
}

function territoryAnchorById(id) {
  if (id == null || typeof factionAnchors === 'undefined' || !factionAnchors) return null;
  for (var i = 0; i < factionAnchors.length; i++) {
    if (factionAnchors[i] && factionAnchors[i].id === id) return factionAnchors[i];
  }
  return null;
}

/** Push xz fuera del rectangulo de la casa-ancla (con margen). Rotacion-aware via local coords. */
function territoryPushOutOfHouse(anchor, x, z, margin) {
  var out = { x: x, z: z };
  if (!anchor || anchor.kind !== 'house' || !anchor.mesh || typeof THREE === 'undefined') return out;
  try {
    anchor.mesh.updateMatrixWorld(true);
    var local = anchor.mesh.worldToLocal(new THREE.Vector3(x, 0, z));
    var fp = anchor.mesh.userData.footprint || { w: 6.4, d: 5.6 };
    var sc = (anchor.mesh.scale && anchor.mesh.scale.x) || 1;
    var hw = (fp.w * sc) / 2 + (margin != null ? margin : 1.0);
    var hd = (fp.d * sc) / 2 + (margin != null ? margin : 1.0);
    if (Math.abs(local.x) < hw && Math.abs(local.z) < hd) {
      if (hw - Math.abs(local.x) < hd - Math.abs(local.z)) local.x = local.x >= 0 ? hw : -hw;
      else local.z = local.z >= 0 ? hd : -hd;
      var w = anchor.mesh.localToWorld(local);
      out.x = w.x; out.z = w.z;
    }
  } catch (e) {}
  return out;
}

function territoryNearestResourceXZ(x, z) {
  var best = null, bestD = Infinity;
  try {
    if (typeof resourceNodes === 'undefined' || !resourceNodes) return null;
    for (var i = 0; i < resourceNodes.length; i++) {
      var node = resourceNodes[i];
      if (!node || node.isHarvested || node.visible === false) continue;
      var nx = null, nz = null;
      if (node.position) { nx = node.position.x; nz = node.position.z; }
      try {
        if (node.userData && node.userData.worldBoundingBox && node.userData.worldBoundingBox.getCenter) {
          var c = node.userData.worldBoundingBox.getCenter(new THREE.Vector3());
          nx = c.x; nz = c.z;
        }
      } catch (eB) {}
      if (nx == null || nz == null) continue;
      var d = Math.hypot(nx - x, nz - z);
      if (d < bestD) { bestD = d; best = { x: nx, z: nz, d: d }; }
    }
  } catch (e) {}
  return best;
}

/** Posicion de spawn jugable: fuera de la casa y a >1.6 m del recurso mas cercano. */
function territoryClearSpawnPos(anchor, x, z) {
  var pos = territoryPushOutOfHouse(anchor, x, z, 1.0);
  for (var iter = 0; iter < 4; iter++) {
    var near = territoryNearestResourceXZ(pos.x, pos.z);
    if (!near || near.d >= 1.6) break;
    var dx = pos.x - near.x, dz = pos.z - near.z;
    var len = Math.hypot(dx, dz);
    if (len < 1e-4) { dx = 1; dz = 0; len = 1; }
    dx /= len; dz /= len;
    if (iter >= 2) { var tmp = dx; dx = -dz; dz = tmp; } // escape perpendicular si rebota contra la casa
    pos = territoryPushOutOfHouse(anchor, near.x + dx * 1.9, near.z + dz * 1.9, 1.0);
  }
  return pos;
}

/**
 * Spawn one roster member for a territory spawn zone.
 * @param {'melee'|'ranged'} role
 */
function spawnTerritoryNpc(spawnZone, role) {
  if (!spawnZone || typeof spawnRobot !== 'function') return null;
  var faction = spawnZone.faction;
  if (!faction) return null;
  var ang = Math.random() * Math.PI * 2;
  var rad = Math.random() * (spawnZone.radius || 5) * 0.75;
  var sx = spawnZone.x + Math.cos(ang) * rad;
  var sz = spawnZone.z + Math.sin(ang) * rad;
  var cleared = territoryClearSpawnPos(territoryAnchorById(spawnZone.anchorId), sx, sz);
  sx = cleared.x; sz = cleared.z;
  var personality = pickTerritoryPersonality(faction);
  var npc = null;
  try {
    npc = spawnRobot(new THREE.Vector3(sx, 0, sz), {
      faction: faction,
      personality: personality
    });
  } catch (e) { return null; }
  if (!npc) return null;

  npc.zoneSpawnId = spawnZone.id;
  npc.factionAnchorId = spawnZone.anchorId != null ? spawnZone.anchorId : null;
  npc.territoryRole = role === 'ranged' ? 'ranged' : 'melee';
  npc.isHostile = true;
  // Paso D: tile Combat defender (casa/claim) — SoftBrain Engage/Flee + _home
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.combat && FPSAI.combat.markTileDefender) {
      FPSAI.combat.markTileDefender(npc, { role: npc.territoryRole });
    } else {
      npc.territoryDefender = true;
    }
  } catch (eDef) { npc.territoryDefender = true; }
  // Paso A: SoftBrain _home from house/anchor claim (not totem-leash philosophy)
  try {
    var homeAnchor = null;
    if (npc.factionAnchorId != null && typeof factionAnchors !== 'undefined' && factionAnchors) {
      for (var ai = 0; ai < factionAnchors.length; ai++) {
        if (factionAnchors[ai] && factionAnchors[ai].id === npc.factionAnchorId) {
          homeAnchor = factionAnchors[ai];
          break;
        }
      }
    }
    var homeRadius = 20;
    try {
      if (typeof HIVE_HOME_RADIUS === 'number') {
        homeRadius = Math.max(18, HIVE_HOME_RADIUS * 1.6);
      }
      if (spawnZone.radius) homeRadius = Math.max(homeRadius, spawnZone.radius * 2.4);
    } catch (eR) {}
    if (typeof attachNpcHomeFromAnchor === 'function') {
      attachNpcHomeFromAnchor(npc, homeAnchor, {
        x: homeAnchor ? undefined : spawnZone.x,
        z: homeAnchor ? undefined : spawnZone.z,
        radius: homeRadius
      });
    } else if (typeof FPSAI !== 'undefined' && FPSAI.softBrain && FPSAI.softBrain.attachHomeFromAnchor) {
      FPSAI.softBrain.attachHomeFromAnchor(npc, homeAnchor, {
        x: homeAnchor ? undefined : spawnZone.x,
        z: homeAnchor ? undefined : spawnZone.z,
        radius: homeRadius
      });
    } else if (typeof attachNpcHome === 'function' || (FPSAI && FPSAI.softBrain && FPSAI.softBrain.attachHome)) {
      var ah = (typeof attachNpcHome === 'function') ? attachNpcHome : FPSAI.softBrain.attachHome;
      ah(npc, {
        x: (homeAnchor && homeAnchor.pos) ? homeAnchor.pos.x : spawnZone.x,
        z: (homeAnchor && homeAnchor.pos) ? homeAnchor.pos.z : spawnZone.z,
        radius: homeRadius,
        kind: (homeAnchor && homeAnchor.kind === 'house') ? 'house' : 'anchor',
        refId: npc.factionAnchorId
      });
    }
  } catch (eHome) {}
  hiveRetargetHomeToCrate(npc);
  // Wake-frame grace: no hunt/engage until settled on civil order (see HIVE_SPAWN_GRACE_MS)
  try {
    npc._hiveSpawnAt = (typeof hiveNowMs === 'function') ? hiveNowMs()
      : ((typeof performance !== 'undefined') ? performance.now() : Date.now());
  } catch (e) { npc._hiveSpawnAt = Date.now(); }

  try {
    if (role === 'melee') {
      if (typeof applyNpcWeaponKit === 'function') applyNpcWeaponKit(npc, 'unarmed');
      else {
        npc.weaponKit = 'unarmed';
        npc.holsters = false;
        npc.canRanged = false;
        npc.rangedRange = 0;
      }
      if (typeof enableFistsCombat === 'function') {
        enableFistsCombat(npc, { meleeOnly: true, guardChance: npc.guardChance != null ? npc.guardChance : 0.35 });
      }
      // Re-apply personality after kit so flee/guard stick
      if (typeof applyNpcPersonality === 'function') {
        npc._persBase = null;
        applyNpcPersonality(npc, personality);
      }
    } else {
      if (typeof applyNpcWeaponKit === 'function') applyNpcWeaponKit(npc, 'pistol');
      if (typeof applyNpcPersonality === 'function') {
        npc._persBase = null;
        applyNpcPersonality(npc, personality);
      }
    }
  } catch (e) {}

  try { npc.detectionRange = Math.max(npc.detectionRange || 16, 18); } catch (e) {}
  try {
    if (typeof brainNotify === 'function') {
      brainNotify({ type: 'rosterChanged', anchorId: npc.factionAnchorId, faction: faction });
    }
  } catch (e) {}
  try {
    // H1: ask brain for guard/patrol/rest (falls back to idle if brain missing)
    if (typeof brainRequestOrder === 'function') brainRequestOrder(npc);
    else if (typeof assignIdleOrder === 'function') assignIdleOrder(npc);
  } catch (e) {}
  return npc;
}

/**
 * Paso E — SoftBrain Life (civilian) at tile house claim.
 * No factionAnchorId → npc.civilian profile (not hive tentacle).
 * _home = casa/door; BrowsePoi uses door POI when present.
 */
function spawnTerritoryLifeNpc(spawnZone) {
  if (!spawnZone || typeof spawnRobot !== 'function') return null;
  var faction = spawnZone.faction;
  if (!faction) return null;
  var home = territoryLifeHomePos(spawnZone);
  var ang = Math.random() * Math.PI * 2;
  var rad = 2.4 + Math.random() * 2.2;
  var sx = home.x + Math.cos(ang) * rad;
  var sz = home.z + Math.sin(ang) * rad;
  var clearedLife = territoryClearSpawnPos(territoryAnchorById(home.refId), sx, sz);
  sx = clearedLife.x; sz = clearedLife.z;
  var flavors = ['slim', 'normie', 'normie_blue', 'tank'];
  var flavor = flavors[(Math.random() * flavors.length) | 0];
  var npc = null;
  try {
    npc = spawnRobot(new THREE.Vector3(sx, 0, sz), {
      faction: faction,
      civilian: true,
      isHostile: false,
      flavorId: flavor,
      curiosityBias: 0.85 + Math.random() * 0.55
    });
  } catch (e) { return null; }
  if (!npc) return null;

  try {
    if (typeof makeNpcCivilian === 'function') {
      makeNpcCivilian(npc, {
        curiosityBias: npc.curiosityBias,
        homeX: home.x,
        homeZ: home.z,
        homeRadius: 16
      });
    }
  } catch (eCiv) {}

  npc.territoryLife = true;
  npc.territoryDefender = false;
  npc.civilian = true;
  npc.isHostile = false;
  npc.factionAnchorId = null;
  npc.zoneSpawnId = spawnZone.id;
  npc.territoryRole = 'life';

  var homeRadius = 16;
  try {
    if (spawnZone.radius) homeRadius = Math.max(14, Math.min(22, spawnZone.radius * 2.2));
  } catch (eR) {}
  try {
    if (typeof attachNpcHome === 'function') {
      attachNpcHome(npc, {
        x: home.x,
        z: home.z,
        radius: homeRadius,
        kind: home.kind || 'house',
        refId: home.refId
      });
    } else if (typeof FPSAI !== 'undefined' && FPSAI.softBrain && FPSAI.softBrain.attachHome) {
      FPSAI.softBrain.attachHome(npc, {
        x: home.x,
        z: home.z,
        radius: homeRadius,
        kind: home.kind || 'house',
        refId: home.refId
      });
    }
  } catch (eHome) {}

  try {
    if (faction && typeof applyNpcFaction === 'function') applyNpcFaction(npc, faction);
    else if (faction) npc.faction = faction;
  } catch (eFac) {}

  return npc;
}

function wakeTerritorySpawnIfNear(spawnZone, playerPos) {
  if (!spawnZone || !spawnZone.wakeOnProximity || spawnZone.enabled) return false;
  if (!playerPos) return false;
  var ar = spawnZone.activateRange != null ? spawnZone.activateRange : 32;
  var dist = Math.hypot(playerPos.x - spawnZone.x, playerPos.z - spawnZone.z);
  if (dist > ar) return false;
  try {
    if (typeof setWorldZoneEnabled === 'function') setWorldZoneEnabled(spawnZone, true);
    else spawnZone.enabled = true;
  } catch (e) { spawnZone.enabled = true; }
  try {
    if (typeof lvToast === 'function') lvToast((spawnZone.label || 'Spawn') + ' · despierto');
  } catch (e) {}
  return true;
}

/**
 * Per-frame: for each alive FactionAnchor, keep roster on its spawn zone.
 * Call from game loop after updateWorldZones.
 */
function updateFactionTerritorySpawns(delta) {
  if (!factionAnchors.length) return;
  if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
  var playerPos = null;
  try {
    if (typeof player !== 'undefined' && player && player.container) {
      playerPos = player.container.position;
    }
  } catch (e) {}

  for (var i = 0; i < factionAnchors.length; i++) {
    var anchor = factionAnchors[i];
    if (!anchor || !anchor.alive || anchor.hp <= 0) continue;
    if (anchor.spawnZoneId == null) continue;
    var spawnZ = (typeof findWorldZoneById === 'function')
      ? findWorldZoneById(anchor.spawnZoneId) : null;
    if (!spawnZ || !spawnZ.factionKeepAlive) continue;

    // Dead anchor should already have disabled spawn; belt-and-suspenders
    if (!anchor.alive) {
      try { if (typeof setWorldZoneEnabled === 'function') setWorldZoneEnabled(spawnZ, false); } catch (e) {}
      continue;
    }

    if (!spawnZ.enabled) {
      wakeTerritorySpawnIfNear(spawnZ, playerPos);
      if (!spawnZ.enabled) continue;
    }

    var needMelee = spawnZ.rosterMelee != null ? spawnZ.rosterMelee : 2;
    var needRanged = spawnZ.rosterRanged != null ? spawnZ.rosterRanged : 1;
    var needLife = spawnZ.rosterLife != null ? spawnZ.rosterLife : 0;
    var roster = countTerritoryRoster(spawnZ);
    var lifeCountNow = needLife > 0 ? countTerritoryLife(spawnZ) : 0;
    var missingMelee = Math.max(0, needMelee - roster.melee);
    var missingRanged = Math.max(0, needRanged - roster.ranged);
    var missingLife = Math.max(0, needLife - lifeCountNow);
    if (missingMelee <= 0 && missingRanged <= 0 && missingLife <= 0) {
      spawnZ.spawnAcc = 0;
      spawnZ.lifeSpawnAcc = 0;
      continue;
    }

    spawnZ.spawnAcc = (spawnZ.spawnAcc || 0) + (delta || 0);
    var interval = spawnZ.interval != null ? spawnZ.interval : 4.5;
    // First wave: fill faster
    if (roster.total === 0 && (missingMelee > 0 || missingRanged > 0)) {
      interval = Math.min(interval, 1.2);
    }

    // Combat roster first
    if (missingMelee > 0 || missingRanged > 0) {
      if (spawnZ.spawnAcc >= interval) {
        spawnZ.spawnAcc = 0;
        var role = null;
        if (missingMelee > 0 && missingRanged > 0) {
          role = Math.random() < 0.65 ? 'melee' : 'ranged';
        } else if (missingMelee > 0) {
          role = 'melee';
        } else {
          role = 'ranged';
        }
        try { spawnTerritoryNpc(spawnZ, role); } catch (e) {}
      }
    } else {
      spawnZ.spawnAcc = 0;
    }

    // Paso E: Life after at least one defender exists (stable claim feel)
    if (missingLife > 0 && roster.total >= 1) {
      spawnZ.lifeSpawnAcc = (spawnZ.lifeSpawnAcc || 0) + (delta || 0);
      var lifeInterval = Math.max(interval * 1.35, 5.5);
      if (lifeCountNow === 0) lifeInterval = Math.min(lifeInterval, 2.8);
      if (spawnZ.lifeSpawnAcc >= lifeInterval) {
        spawnZ.lifeSpawnAcc = 0;
        try { spawnTerritoryLifeNpc(spawnZ); } catch (eLife) {}
      }
    } else if (missingLife <= 0) {
      spawnZ.lifeSpawnAcc = 0;
    }
  }
}

// ===== faction-hive (antes world/faction-hive.js) =====
// js/33-faction-hive.js — FactionBrain (Hive v0). LOAD after 32-faction-territory.js.
// Tentacles: report facts → brain assigns order; execute only.
// Hard kit: ranged=patrol, melee work|rest. Fight = order hunt (individual).
// Paso F: FactionAnchor = HP/claim/UI + roster id. SoftBrain destinations use
// `_home` (hiveClaimHomePos) — not “walk to totem tip”. Totem-sitter leash deprecated.
// Contract: FPS/plan.md

var factionBrains = [];
var _factionBrainTickAcc = 0;
var FACTION_BRAIN_TICK = 0.75;
/** Civil work / emergency leash ring around SoftBrain claim home (not totem worship). */
var HIVE_HOME_RADIUS = 12;
/** Must cover playground node offsets (yellow ≈11.3 m). */
var HIVE_WORK_SEEK = 20;
/** Visual engage for tentacles — inside home, not classic 18 m aggro bubble. */
var HIVE_ENGAGE_R = 7;
var HIVE_WORK_COOLDOWN_MS = 18000;
/** ms without fresh threat / fighting before alert → peace */
var HIVE_ALERT_TIMEOUT_MS = 10000;

function npcIsHiveTentacle(npc) {
  return !!(npc && npc.factionAnchorId != null);
}

/** Tentacle asks ancla what to do (under current mood). */
/**
 * Controlador directo de tentaculos (sin SoftBrain): un solo arbitro por tick.
 * Prioridad: herido a casa > orden de la colmena (tickNpcHiveOrder) >
 * combate delegado solo con foco valido. Devuelve true si controlo al NPC.
 * Los civiles de vida siguen con SoftBrain (perfil civilian), no son tentaculos.
 */
/**
 * Phase 1: tentacles now run through the shared AI agent (core/agent.js) with
 * the hiveOrders brain + registry tasks (core/hiveOrders.js). This wrapper
 * keeps the classic global for engine/npcs.js; the legacy body stays as the
 * fallback when the profile is not loaded (e.g. lab phase).
 */
function hiveDirectStep(npc, dt, world) {
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.profiles && FPSAI.profiles.npcHive &&
        typeof FPSAI.profiles.npcHive.step === 'function') {
      if (FPSAI.profiles.npcHive.step(npc, dt, world || {})) return true;
    }
  } catch (eStep) {}
  return hiveDirectStepLegacy(npc, dt, world);
}

function hiveDirectStepLegacy(npc, dt, world) {
  if (!npc || !npc.container || npc.health <= 0 || npc.state === 'dead') return false;
  if (npc.factionAnchorId == null) return false;
  var collidables = (world && world.collidables) || [];
  var player = world ? world.player : null;
  try {
    if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc) &&
        typeof hiveForceReturnHomeWounded === 'function') {
      hiveForceReturnHomeWounded(npc);
    }
  } catch (eW) {}
  if (!npc.order || npc.order.type === 'idle' || npc.order.type === 'combat') {
    try { brainRequestOrder(npc); } catch (eO) {}
  }
  try {
    if (typeof hiveEnforceFightAuthority === 'function') hiveEnforceFightAuthority(npc);
  } catch (eA) {}
  var mayFight = false;
  try {
    mayFight = !!(typeof hiveTentacleMayFight === 'function' && hiveTentacleMayFight(npc));
  } catch (eMF) {}
  if (mayFight) {
    var focus = null;
    try { focus = npc.selectFocus(player); } catch (eF) {}
    var validFocus = !!(focus && (focus.kind === 'player' || focus.kind === 'npc' ||
      focus.kind === 'base' || focus.kind === 'anchor'));
    if (validFocus) {
      var focusDist = 999;
      try { focusDist = npc.container.position.distanceTo(focus.pos); } catch (eD) {}
      var sense = {};
      try {
        if (typeof npc.senseThreat === 'function') sense = npc.senseThreat(player, collidables, dt) || {};
      } catch (eS) {}
      var ctxE = {
        focusDist: focusDist,
        baseFocus: (focus.kind === 'base' || focus.kind === 'anchor'),
        mayFight: true
      };
      try {
        if (typeof FPSAI !== 'undefined' && FPSAI.actions && FPSAI.actions.npc &&
            typeof FPSAI.actions.npc.runNpcHiveIntention === 'function') {
          FPSAI.actions.npc.runNpcHiveIntention(npc, 'EngageThreat',
            { player: player, collidables: collidables, focus: focus, context: ctxE, sense: sense }, dt);
          try { hiveSyncCombatEdge(npc); } catch (eSE) {}
          return true;
        }
      } catch (eEng) {}
    }
    // Sin foco valido: la caza camina por tickNpcHiveOrder (rama hunt), pero
    // el estado quedo en 'chasing' desde la asignacion y el tick se inhibe en
    // estados de combate -> congelado a mitad de camino. Liberar a wandering.
    try {
      if (hiveIsCombatState(npc.state)) npc.state = 'wandering';
    } catch (eFree) {}
  }
  var out = null;
  try { out = tickNpcHiveOrder(npc, dt); } catch (eT) {}
  if (!out) return false;
  if (out.hold && npc.order && npc.order.type === 'rest') {
    var sitHold = false;
    try {
      if (typeof updateNpcPresence === 'function') sitHold = !!updateNpcPresence(npc, player, dt);
    } catch (eP) {}
    if (sitHold) npc.input.forward = 0;
  }
  if (out.moved && npc.state === 'idle') npc.state = 'wandering';
  if (out.hold && npc.order && npc.order.type === 'rest') npc.state = 'idle';
  if (out.work && npc.state === 'idle') npc.state = 'wandering';
  try {
    if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, 999, mayFight, mayFight);
  } catch (eG) {}
  try {
    if (typeof tickNpcLocoColor === 'function') {
      tickNpcLocoColor(npc, dt, mayFight ? 'chase' : (out.moved ? 'wander' : 'idle'));
    }
  } catch (eL) {}
  try { hiveSyncCombatEdge(npc); } catch (eSE2) {}
  return true;
}

function brainWhatNow(npc) {
  return brainRequestOrder(npc);
}

function hiveNowMs() {
  return (typeof performance !== 'undefined') ? performance.now() : Date.now();
}

function hiveIsAlertMood(mood) {
  return mood === 'alert' || mood === 'combat' || mood === 'assault';
}

/** Clone xz (and y if present) into a plain pos the brain can keep. */
function hiveCopyPos(pos) {
  if (!pos) return null;
  return {
    x: pos.x != null ? pos.x : 0,
    y: pos.y != null ? pos.y : 0,
    z: pos.z != null ? pos.z : 0
  };
}

/** Playground/campaign half-extent from current level (fallback 48 = size 100). */
function hiveArenaHalf() {
  try {
    if (typeof LEVEL !== 'undefined' && LEVEL) {
      var def = null;
      if (LEVEL.def && LEVEL.def.size) def = LEVEL.def;
      else if (LEVEL.current && LEVEL.defs && LEVEL.defs[LEVEL.current]) def = LEVEL.defs[LEVEL.current];
      else if (typeof resolveLevelDef === 'function' && LEVEL.current) def = resolveLevelDef(LEVEL.current);
      if (def && def.size) return Math.max(20, def.size * 0.5 - 2);
    }
    if (typeof currentLevelDef !== 'undefined' && currentLevelDef && currentLevelDef.size) {
      return Math.max(20, currentLevelDef.size * 0.5 - 2);
    }
  } catch (e) {}
  return 48;
}

/** ms after spawn before tentacle may report/engage (stops wake-frame stampede). */
var HIVE_SPAWN_GRACE_MS = 1800;

function hiveInSpawnGrace(npc) {
  if (!npc || npc._hiveSpawnAt == null) return false;
  return (hiveNowMs() - npc._hiveSpawnAt) < HIVE_SPAWN_GRACE_MS;
}

/** Clamp a world xz point inside the arena square. */
function hiveClampToArena(pos) {
  if (!pos) return null;
  var h = hiveArenaHalf();
  var out = hiveCopyPos(pos);
  if (out.x > h) out.x = h;
  if (out.x < -h) out.x = -h;
  if (out.z > h) out.z = h;
  if (out.z < -h) out.z = -h;
  return out;
}

/**
 * Paso F — claim home xz for SoftBrain / Duty locomotion.
 * Prefers npc._home (casa/puerta); else door/center from anchor; never “tótem tip” as concept.
 */
function hiveClaimHomePos(brain, npc) {
  try {
    if (npc) {
      var h = null;
      if (typeof getNpcHome === 'function') h = getNpcHome(npc);
      else if (typeof FPSAI !== 'undefined' && FPSAI.softBrain && FPSAI.softBrain.getHome) {
        h = FPSAI.softBrain.getHome(npc);
      } else {
        h = npc._home || npc._plazaHome || null;
      }
      if (!h && brain && brain.anchor && typeof attachNpcHomeFromAnchor === 'function') {
        attachNpcHomeFromAnchor(npc, brain.anchor, {});
        h = (typeof getNpcHome === 'function') ? getNpcHome(npc) : (npc._home || null);
      }
      if (h) return { x: h.x, y: 0, z: h.z };
    }
  } catch (e) {}
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.claim &&
        typeof FPSAI.claim.claimCenterFromAnchor === 'function' && brain && brain.anchor) {
      var c = FPSAI.claim.claimCenterFromAnchor(brain.anchor);
      if (c) return { x: c.x, y: c.y || 0, z: c.z };
    }
  } catch (e2) {}
  if (brain && brain.anchor && brain.anchor.pos) {
    return {
      x: brain.anchor.pos.x,
      y: brain.anchor.pos.y || 0,
      z: brain.anchor.pos.z
    };
  }
  return null;
}

/**
 * Clamp pos to a disk around SoftBrain claim home (keeps hunt/work inside barrio).
 * @returns {object|null}
 */
/**
 * Punto de entrega de la casa: frente a la puerta y FUERA de la huella.
 * La puerta misma esta pegada a la pared: apuntar a ella desde atras/side
 * clavaba al obrero contra el muro sin poder cerrar la distancia.
 */
/**
 * Caja de acopio de la casa: prop fisica fuera de la puerta donde la colmena
 * deposita lo cosechado. Punto de entrega preferido (accesible y visible);
 * niveles visibles segun stock (base siempre, apiladas a 8 / 20).
 */
function anchorLightDarkness() {
  try {
    if (typeof AMB !== 'undefined' && AMB && AMB.current) {
      var a = Number(AMB.current.ambient);
      if (isFinite(a)) return Math.max(0, Math.min(1, 1 - (a - 0.10) / 0.52));
    }
  } catch (e) {}
  return 0;
}

function ensureAnchorLightLoop() {
  if (_anchorLightLoopOn) return;
  _anchorLightLoopOn = true;
  function frame(ts) {
    try {
      var dark = anchorLightDarkness();
      var lampMul = 0.25 + 0.75 * dark;
      var tt = ts / 1000;
      _anchorLights.forEach(function (e) {
        if (!e.light) return;
        if (e.kind === 'fire') {
          var n = 0.82 + 0.18 * Math.sin(tt * 11 + e.phase) +
            0.1 * Math.sin(tt * 23 + e.phase * 2.7);
          e.light.intensity = e.base * (0.35 + 0.85 * dark) * Math.max(0.4, n);
          if (e.flame) {
            var sc = 0.9 + 0.18 * Math.sin(tt * 9 + e.phase);
            e.flame.scale.set(sc, 0.9 + 0.22 * Math.sin(tt * 13 + e.phase), sc);
          }
        } else {
          e.light.intensity = e.base * lampMul;
        }
      });
    } catch (e) {}
    if (_anchorLights.length && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(frame);
    } else {
      _anchorLightLoopOn = false;
      _anchorLightLastTs = 0;
    }
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
}

/**
 * Luz de la casa de reclamo segun faccion (como en la capital):
 * red/peronia = farol de sodio, blue/chetos = LED frio, yellow/franja = fogata.
 * Cuelga del mesh de la casa: muere con el ancla.
 */
function buildAnchorHouseLight(anchor) {
  if (!anchor || !anchor.mesh || typeof THREE === 'undefined') return null;
  try {
    var mesh = anchor.mesh;
    var fp = mesh.userData.footprint || { w: 6.4, d: 5.6, h: 4.4 };
    var door = mesh.userData.doorAnchor || { x: -0.7, z: (fp.d / 2) - 0.1 };
    var band = String(anchor.faction || '').toLowerCase();
    var g = new THREE.Group();
    g.name = 'AnchorHouseLight';
    var lx = (door.x || 0) + 1.35;
    var lz = (typeof door.z === 'number' ? door.z : fp.d / 2) + 0.55;
    g.position.set(lx, 0, lz);
    mesh.add(g);
    function std(col, rough, metal, emissive, ei) {
      return new THREE.MeshStandardMaterial({
        color: col, roughness: rough != null ? rough : 0.85,
        metalness: metal || 0,
        emissive: emissive || 0x000000, emissiveIntensity: ei || 0
      });
    }
    var entry = { anchor: anchor, light: null, base: 0, kind: 'lamp', phase: Math.random() * 100, flame: null };
    if (band === 'yellow') {
      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.8, 10), std(0x6e4a2f, 0.85, 0.35));
      barrel.position.y = 0.4;
      barrel.castShadow = true;
      g.add(barrel);
      var flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.7, 8),
        new THREE.MeshStandardMaterial({
          color: 0xff7a26, emissive: 0xff7a26, emissiveIntensity: 2.2,
          transparent: true, opacity: 0.85, roughness: 0.6
        }));
      flame.position.y = 1.05;
      g.add(flame);
      entry.kind = 'fire';
      entry.flame = flame;
      entry.base = 1.3;
      var liF = new THREE.PointLight(0xff8c3a, entry.base, 15, 1.3);
      liF.position.set(0, 1.25, 0);
      g.add(liF);
      entry.light = liF;
    } else if (band === 'blue') {
      var poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.6, 8), std(0x9aa4ae, 0.35, 0.7));
      poleB.position.y = 2.3;
      poleB.castShadow = true;
      g.add(poleB);
      var armB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.9), std(0x9aa4ae, 0.35, 0.7));
      armB.position.set(0, 4.55, 0.4);
      g.add(armB);
      var headB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.62), std(0xd6ecff, 0.3, 0.2, 0xd6ecff, 2.6));
      headB.position.set(0, 4.5, 0.72);
      g.add(headB);
      entry.base = 1.5;
      var liB = new THREE.PointLight(0xbfe0ff, entry.base, 18, 1.2);
      liB.position.set(0, 4.4, 0.72);
      g.add(liB);
      entry.light = liB;
    } else {
      // red (y default): sodio calido de barrio.
      var poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 8), std(0x3a3f3a, 0.6, 0.5));
      poleR.position.y = 1.9;
      poleR.castShadow = true;
      g.add(poleR);
      var armR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.0), std(0x3a3f3a, 0.6, 0.5));
      armR.position.set(0, 3.75, 0.42);
      g.add(armR);
      var headR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.55), std(0xffb84d, 0.4, 0.1, 0xffb84d, 2.4));
      headR.position.set(0, 3.68, 0.85);
      g.add(headR);
      entry.base = 1.6;
      var liR = new THREE.PointLight(0xffb84d, entry.base, 17, 1.2);
      liR.position.set(0, 3.55, 0.85);
      g.add(liR);
      entry.light = liR;
    }
    g.traverse(function (o) { if (o && o.isMesh) o.raycast = function () {}; });
    _anchorLights.push(entry);
    anchor.houseLight = entry;
    ensureAnchorLightLoop();
    return entry;
  } catch (e) { return null; }
}

function buildAnchorDepositCrate(anchor) {
  if (!anchor || !anchor.pos || typeof THREE === 'undefined' ||
      typeof scene === 'undefined' || !scene) return null;
  try {
    var grp = new THREE.Group();
    grp.name = 'AnchorDepositCrate';
    var tex = null;
    try {
      if (typeof makePixelTextureFromGrid === 'function') {
        tex = makePixelTextureFromGrid(
          ['11111111', '23322332', '22233222', '11111111', '32222332', '22332222', '11111111', '22233221'],
          { '1': '#4a2e19', '2': '#7a4e2b', '3': '#9e6b3d' },
          'anchor-crate-wood');
      }
    } catch (eTex) { tex = null; }
    function crateMesh(w, h, d, y) {
      var m = null;
      try {
        if (typeof makeTexBox === 'function') m = makeTexBox(w, h, d, tex, 0.85);
      } catch (eM) { m = null; }
      if (!m) {
        m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
          new THREE.MeshStandardMaterial({ color: 0x7a4e2b, roughness: 0.85, flatShading: true }));
      }
      m.position.y = y;
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
      return m;
    }
    var tiers = [
      crateMesh(1.15, 0.62, 0.85, 0.31),
      crateMesh(1.0, 0.55, 0.75, 0.9),
      crateMesh(0.8, 0.45, 0.6, 1.4)
    ];
    tiers[1].visible = false;
    tiers[2].visible = false;
    // Frente a la puerta, corrido a la derecha: no bloquea el paso de salida.
    var fwd = { x: 0, z: 1 };
    try {
      if (anchor.mesh && anchor.mesh.getWorldDirection) {
        var v = new THREE.Vector3();
        anchor.mesh.getWorldDirection(v);
        var l = Math.hypot(v.x, v.z) || 1;
        fwd = { x: v.x / l, z: v.z / l };
      }
    } catch (eF) {}
    var fp = (anchor.mesh && anchor.mesh.userData && anchor.mesh.userData.footprint) ||
      { w: 6.4, d: 5.6 };
    var sc = (anchor.mesh && anchor.mesh.scale && anchor.mesh.scale.x) || 0.92;
    var frontDist = (fp.d * sc) / 2 + 1.5;
    var cx = anchor.pos.x + fwd.x * frontDist + fwd.z * 2.1;
    var cz = anchor.pos.z + fwd.z * frontDist - fwd.x * 2.1;
    try {
      var pushed = territoryPushOutOfHouse(anchor, cx, cz, 0.9);
      cx = pushed.x; cz = pushed.z;
    } catch (ePush) {}
    grp.position.set(cx, 0, cz);
    grp.rotation.y = Math.atan2(fwd.x, fwd.z);
    scene.add(grp);
    // Esfera de deposito visible solo en debug (?debugWork=1): no colisiona.
    try {
      if (HIVE_DEBUG_WORK && typeof THREE !== 'undefined') {
        var zone = new THREE.Mesh(
          new THREE.SphereGeometry(HIVE_DEPOSIT_R, 18, 10),
          new THREE.MeshBasicMaterial({
            color: 0x7dff8a, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false
          }));
        zone.position.set(0, 0.6, 0);
        zone.userData.noCollide = true;
        zone.raycast = function () {};
        grp.add(zone);
      }
    } catch (eZone) {}
    try {
      grp.updateMatrixWorld(true);
      var base = tiers[0];
      base.userData.solid = true;
      base.isStatic = true;
      base.userData.worldBoundingBox = new THREE.Box3().setFromObject(base, true);
      if (typeof collidableObjects !== 'undefined' && collidableObjects.indexOf(base) === -1) {
        collidableObjects.push(base);
      }
    } catch (eCol) {}
    anchor.depositCrate = { mesh: grp, pos: { x: cx, z: cz }, front: { x: fwd.x, z: fwd.z }, tiers: tiers };
    return anchor.depositCrate;
  } catch (e) {
    if (HIVE_DEBUG_WORK) { try { console.warn('[crate] fallo al construir:', e); } catch (eDbgC) {} }
    return null;
  }
}

function refreshAnchorCrateVisual(anchor) {
  try {
    var dc = anchor && anchor.depositCrate;
    if (!dc || !dc.tiers) return;
    var st = anchor.stock || { wood: 0, stone: 0, metal: 0 };
    var tot = (st.wood || 0) + (st.stone || 0) + (st.metal || 0);
    dc.tiers[0].visible = true;
    if (dc.tiers[1]) dc.tiers[1].visible = tot >= 8;
    if (dc.tiers[2]) dc.tiers[2].visible = tot >= 20;
  } catch (e) {}
}

/**
 * El _home de los tentaculos apunta a la caja, no a la puerta: todo el
 * trafico de regreso (alerta, herido, guardia, leash) va a la caja, que
 * esta fuera de la huella. Nada de empujar contra la pared de la casa.
 */
function hiveRetargetHomeToCrate(npc) {
  try {
    if (!npc || npc.factionAnchorId == null) return;
    var a = territoryAnchorById(npc.factionAnchorId);
    var dc = a && a.depositCrate;
    if (!dc || !dc.pos) return;
    if (npc._home && typeof npc._home === 'object') {
      npc._home.x = dc.pos.x;
      npc._home.z = dc.pos.z;
    }
    if (npc._plazaHome && typeof npc._plazaHome === 'object') {
      npc._plazaHome.x = dc.pos.x;
      npc._plazaHome.z = dc.pos.z;
    }
  } catch (e) {}
}

/** El segmento XZ (mundo) cruza la huella expandida de la casa-ancla? */
function hiveSegmentHitsHouse(anchor, x1, z1, x2, z2, pad) {
  if (!anchor || anchor.kind !== 'house' || !anchor.mesh || typeof THREE === 'undefined') return false;
  try {
    var m = anchor.mesh;
    m.updateMatrixWorld(true);
    var a = m.worldToLocal(new THREE.Vector3(x1, 0, z1));
    var b = m.worldToLocal(new THREE.Vector3(x2, 0, z2));
    var fp = m.userData.footprint || { w: 6.4, d: 5.6 };
    var sc = (m.scale && m.scale.x) || 1;
    var hw = (fp.w * sc) / 2 + (pad != null ? pad : 0.9);
    var hd = (fp.d * sc) / 2 + (pad != null ? pad : 0.9);
    // Slab method segmento vs AABB local.
    var dx = b.x - a.x, dz = b.z - a.z;
    var tmin = 0, tmax = 1;
    var axes = [
      { o: a.x, d: dx, lo: -hw, hi: hw },
      { o: a.z, d: dz, lo: -hd, hi: hd }
    ];
    for (var i = 0; i < axes.length; i++) {
      var ax = axes[i];
      if (Math.abs(ax.d) < 1e-9) {
        if (ax.o < ax.lo || ax.o > ax.hi) return false;
      } else {
        var t1 = (ax.lo - ax.o) / ax.d;
        var t2 = (ax.hi - ax.o) / ax.d;
        if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return false;
      }
    }
    return true;
  } catch (e) { return false; }
}

/** Punto abierto frente a la casa (patio): paso intermedio cuando el regreso cruza la huella. */
function hiveYardPoint(brain) {
  try {
    var anchor = brain && brain.anchor;
    var dc = anchor && anchor.depositCrate;
    if (dc && dc.pos) {
      var fr = dc.front || { x: 0, z: 1 };
      var fl = Math.hypot(fr.x, fr.z) || 1;
      var pt = { x: dc.pos.x + (fr.x / fl) * 3.2, z: dc.pos.z + (fr.z / fl) * 3.2 };
      if (typeof territoryPushOutOfHouse === 'function') {
        var pushed = territoryPushOutOfHouse(anchor, pt.x, pt.z, 1.2);
        pt.x = pushed.x; pt.z = pushed.z;
      }
      return { x: pt.x, y: 0, z: pt.z };
    }
  } catch (e) {}
  return null;
}

function hiveDeliveryPoint(brain, npc) {
  var ap = hiveClaimHomePos(brain, npc);
  if (!ap) return null;
  try {
    var dc0 = brain && brain.anchor && brain.anchor.depositCrate;
    if (dc0 && dc0.pos) {
      // Centro de la caja: el deposito es una esfera grande a su alrededor
      // (ver HIVE_DEPOSIT_R) — se llega desde cualquier lado y se deposita
      // al entrar, sin tocar nunca el asset.
      return { x: dc0.pos.x, y: 0, z: dc0.pos.z };
    }
  } catch (eDc0) {}
  var anchor = brain && brain.anchor;
  if (anchor && anchor.kind === 'house' && anchor.mesh) {
    try {
      var fwd = null;
      if (typeof THREE !== 'undefined' && anchor.mesh.getWorldDirection) {
        fwd = new THREE.Vector3();
        anchor.mesh.getWorldDirection(fwd);
      }
      if (fwd && isFinite(fwd.x) && isFinite(fwd.z) && (fwd.x !== 0 || fwd.z !== 0)) {
        var len = Math.hypot(fwd.x, fwd.z) || 1;
        var pt = { x: ap.x + (fwd.x / len) * 4.0, z: ap.z + (fwd.z / len) * 4.0 };
        if (typeof territoryPushOutOfHouse === 'function') {
          var pushed = territoryPushOutOfHouse(anchor, pt.x, pt.z, 1.2);
          pt.x = pushed.x; pt.z = pushed.z;
        }
        return { x: pt.x, y: 0, z: pt.z };
      }
    } catch (e) {}
  }
  return ap;
}

function hiveDeliverCarried(npc, brain, apNear) {
  if (!npc || !brain || !brain.anchor || !npc._carried) return false;
  var anchorSt = brain.anchor;
  if (!anchorSt.stock) anchorSt.stock = { wood: 0, stone: 0, metal: 0 };
  var parts = [];
  Object.keys(npc._carried).forEach(function (tp) {
    var amt = npc._carried[tp] || 0;
    if (amt > 0) {
      anchorSt.stock[tp] = (anchorSt.stock[tp] || 0) + amt;
      parts.push('+' + amt + ' ' + tp);
    }
  });
  npc._carried = null;
  try { hivePersistStockSnapshot(); } catch (ePersist) {}
  // Entregado: la orden de regreso cumplio — soltarla para que el cerebro
  // reasigne trabajo en el proximo tick en vez de orbitar la caja.
  if (npc.order && npc.order.type === 'returnHome') npc.order = null;
  try { if (typeof detachNpcCarryVisual === 'function') detachNpcCarryVisual(npc); } catch (e) {}
  try { refreshAnchorCrateVisual(anchorSt); } catch (eCrateRef) {}
  if (parts.length && HIVE_DEBUG_WORK) {
    try { console.warn('[work] entrega:', parts.join(' · '), 'stock:', JSON.stringify(anchorSt.stock)); } catch (eDbg) {}
  }
  if (parts.length) {
    var nearPlayer = false;
    try {
      if (typeof player !== 'undefined' && player && player.container && apNear) {
        nearPlayer = Math.hypot(player.container.position.x - apNear.x,
          player.container.position.z - apNear.z) < 32;
      }
    } catch (eNear) {}
    if (nearPlayer && typeof lvToast === 'function') {
      lvToast('La colmena acopia en la casa: ' + parts.join(' · '));
    }
    return true;
  }
  return false;
}

function hiveClampToHome(brain, pos, maxR, npc) {
  if (!pos) return null;
  var ap = hiveClaimHomePos(brain, npc) || (brain && brain.anchor && brain.anchor.pos);
  if (!ap) return hiveClampToArena(pos);
  var r = maxR != null ? maxR : HIVE_HOME_RADIUS;
  var dx = (pos.x != null ? pos.x : 0) - ap.x;
  var dz = (pos.z != null ? pos.z : 0) - ap.z;
  var d = Math.hypot(dx, dz);
  var out;
  if (d <= r || d < 1e-4) {
    out = hiveCopyPos(pos);
  } else {
    var s = r / d;
    out = { x: ap.x + dx * s, y: pos.y != null ? pos.y : 0, z: ap.z + dz * s };
  }
  return hiveClampToArena(out);
}

/** True if tentacle xz is past SoftBrain home ring (abort outward chase). */
function hiveTentacleTooFarFromHome(npc, mult) {
  if (!npc || npc.factionAnchorId == null) return false;
  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain) return false;
  var m = mult != null ? mult : 1.2;
  var r = HIVE_HOME_RADIUS * m;
  try {
    var home = (typeof getNpcHome === 'function') ? getNpcHome(npc) : (npc._home || null);
    if (home && home.radius) r = Math.max(r, home.radius * m);
  } catch (e) {}
  return hiveDistToAnchor(npc, brain) > r;
}


function getFactionBrain(factionOrAnchorId) {
  if (factionOrAnchorId == null) return null;
  for (var i = 0; i < factionBrains.length; i++) {
    var b = factionBrains[i];
    if (!b) continue;
    if (b.anchorId === factionOrAnchorId || b.faction === factionOrAnchorId) return b;
  }
  return null;
}

function getFactionBrainForAnchor(anchor) {
  if (!anchor) return null;
  return getFactionBrain(anchor.id) || getFactionBrain(anchor.faction);
}

function createFactionBrain(anchor) {
  if (!anchor || !anchor.alive) return null;
  var existing = getFactionBrain(anchor.id);
  if (existing) {
    existing.anchorId = anchor.id;
    existing.faction = anchor.faction;
    existing.anchor = anchor;
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup) FPSAI.hiveGroup.ensure(existing);
    } catch (eGrpEx) {}
    return existing;
  }
  var brain = {
    anchorId: anchor.id,
    faction: anchor.faction,
    anchor: anchor,
    mood: 'peace',
    memory: {
      enemyAnchorPos: null,
      lastAllyDeathAt: 0,
      lastThreatPos: null,
      lastThreatAt: 0,
      lastAnchorDamageAt: 0,
      lastWorkAt: 0,
      moodChangedAt: 0
    },
    slots: {},
    patrolWaypoints: null,
    rebalance: true,
    tickAcc: 0,
    alive: true
  };
  factionBrains.push(brain);
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup) FPSAI.hiveGroup.ensure(brain);
  } catch (eGrpNew) {}
  _hiveEnsurePatrolWaypoints(brain);
  return brain;
}

function destroyFactionBrain(anchorOrId) {
  var id = (anchorOrId && typeof anchorOrId === 'object') ? anchorOrId.id : anchorOrId;
  if (id == null) return;
  for (var i = factionBrains.length - 1; i >= 0; i--) {
    var b = factionBrains[i];
    if (!b || b.anchorId !== id) continue;
    b.alive = false;
    b.anchor = null;
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup) FPSAI.hiveGroup.drop(b);
    } catch (eGrpDrop) {}
    b.group = null;
    factionBrains.splice(i, 1);
  }
}

function clearFactionBrains() {
  for (var cb = 0; cb < factionBrains.length; cb++) {
    if (factionBrains[cb]) factionBrains[cb].group = null;
  }
  factionBrains.length = 0;
  _factionBrainTickAcc = 0;
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup) FPSAI.hiveGroup.dropAll();
  } catch (eGrpClear) {}
}

function hiveIsCivilOrder(order) {
  if (!order || !order.type) return false;
  return order.type === 'guard' || order.type === 'patrol' || order.type === 'rest' ||
    order.type === 'idle' || order.type === 'work' || order.type === 'returnHome';
}

function hiveIsHuntOrder(order) {
  return !!(order && order.type === 'hunt');
}

function hiveIsCombatState(state) {
  return state === 'chasing' || state === 'attacking' || state === 'fleeing' || state === 'searching';
}

/** True while brain authorized this tentacle to fight. */
function hiveTentacleMayFight(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  if (hiveIsWoundedHome(npc)) return false;
  return hiveIsHuntOrder(npc.order);
}

/**
 * Combat FSM edge: presence only. Engage was already authorized via brainNotify → hunt.
 * No second enemySeen (avoids notify thrash).
 */
function hiveOnCombatStart(npc) {
  if (!npc || npc.factionAnchorId == null) return;
  try {
    if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
  } catch (e) {}
  try {
    if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(npc);
  } catch (e) {}
}

/**
 * After chase/flee/search ends → wounded home hard; else SoftBrain Alert / soft pull.
 */
function hiveOnCombatEnd(npc) {
  if (!npc || npc.factionAnchorId == null) return;
  if (npc.order && npc.order.type === 'returnHome' && npc.order._woundedHome) return;
  if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc)) {
    try { hiveForceReturnHomeWounded(npc); } catch (e) {}
    return;
  }
  // Paso C: prefer Alert recoil over Duty leash spam
  if (hiveSoftBrainRecoilHome(npc)) return;
  try { hiveForceReturnHomeLeash(npc); } catch (e) {
    try {
      if (typeof brainWhatNow === 'function') brainWhatNow(npc);
      else if (typeof brainRequestOrder === 'function') brainRequestOrder(npc);
    } catch (e2) {}
  }
}

/**
 * Kick tentacle out of unauthorized combat (no hunt order).
 * @returns {boolean} true if state was corrected
 */
function hiveEnforceFightAuthority(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  if (!hiveIsCombatState(npc.state)) return false;
  if (hiveTentacleMayFight(npc)) return false;
  if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) {
    npc.state = 'wandering';
    npc.target = null;
    npc._hiveInCombat = false;
    return true;
  }
  npc.state = 'wandering';
  npc.target = null;
  npc._hiveInCombat = false;
  // Paso C: Alert recoil first; hard leash only if SoftBrain Alert unavailable
  if (!hiveSoftBrainRecoilHome(npc)) {
    try { hiveForceReturnHomeLeash(npc); } catch (e) {}
  }
  return true;
}

/** HP ratio that triggers home heal (personality-aware). */
function hiveWoundedHomeThreshold(npc) {
  var t = 0.28;
  try {
    if (typeof getEffectiveFleeHealthThreshold === 'function') {
      t = getEffectiveFleeHealthThreshold(npc);
    } else if (npc && npc.fleeHealthThreshold != null) {
      t = npc.fleeHealthThreshold;
    }
  } catch (e) {}
  if (npc && npc.personality === 'coward') t = Math.max(t, 0.48);
  else if (npc && npc.personality === 'bruiser') t = Math.min(Math.max(t, 0.1), 0.18);
  else t = Math.max(t, 0.28);
  return t;
}

function hiveShouldReturnHomeWounded(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  if (npc.health <= 0 || npc.state === 'dead') return false;
  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain || !brain.alive || !brain.anchor || !brain.anchor.alive) return false;
  var maxH = npc.maxHealth || 100;
  return npc.health <= maxH * hiveWoundedHomeThreshold(npc);
}

/**
 * Break combat/civil work and limp to SoftBrain claim home (zone heals friends).
 * @returns {boolean} true if order applied
 */
function hiveForceReturnHomeWounded(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain || !brain.anchor) return false;
  var homePos = hiveClaimHomePos(brain, npc);
  if (!homePos) return false;
  try {
    if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(npc);
  } catch (e) {}
  try {
    if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
  } catch (e) {}
  assignHiveOrder(npc, 'returnHome', {
    target: homePos,
    source: 'brain',
    woundedHome: true,
    until: hiveNowMs() + 20000
  });
  npc.order._homeHoldT = 0;
  npc.order._leashHome = false;
  npc.target = null;
  npc.isHostile = true;
  // Leave combat FSM so tickNpcHiveOrder owns locomotion
  if (npc.state === 'chasing' || npc.state === 'attacking' || npc.state === 'fleeing' ||
      npc.state === 'searching') {
    npc.state = 'wandering';
  }
  npc._hiveInCombat = false;
  return true;
}

/** True while limping home — only re-engage at punch range. */
function hiveIsWoundedHome(npc) {
  return !!(npc && npc.order && npc.order.type === 'returnHome' && npc.order._woundedHome);
}

function hiveIsLeashHome(npc) {
  return !!(npc && npc.order && npc.order.type === 'returnHome' && npc.order._leashHome);
}

/** xz distance NPC → SoftBrain claim home (Paso F). Infinity if unknown. */
function hiveDistToAnchor(npc, brain) {
  if (!npc || !npc.container) return Infinity;
  var ap = hiveClaimHomePos(brain, npc);
  if (!ap) return Infinity;
  var p = npc.container.position;
  return Math.hypot(p.x - ap.x, p.z - ap.z);
}

function hiveIsOutsideHome(npc, brain, radius) {
  var r = radius != null ? radius : HIVE_HOME_RADIUS;
  return hiveDistToAnchor(npc, brain) > r;
}

/**
 * SoftBrain Alert recoil toward claim home (Paso C preferred over Duty leash).
 * @returns {boolean} true if Alert started
 */
function hiveSoftBrainRecoilHome(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  try {
    if (typeof FPSAI === 'undefined' || !FPSAI.alert ||
        typeof FPSAI.alert.beginAlert !== 'function') return false;
    if (FPSAI.alert.isAlerting(npc)) return true;
    // Ensure _home exists from anchor if missing
    try {
      if ((!npc._home && !npc._plazaHome) && typeof attachNpcHomeFromAnchor === 'function') {
        var br = getFactionBrain(npc.factionAnchorId);
        if (br && br.anchor) attachNpcHomeFromAnchor(npc, br.anchor, {});
      }
    } catch (eH) {}
    return !!FPSAI.alert.beginAlert(npc, {
      mode: 'recoil',
      threatPos: null,
      duration: 2.4 + Math.random() * 0.6
    });
  } catch (e) {}
  return false;
}

/**
 * Hard leash order: only emergency (arena rim / SoftBrain missing).
 * Prefer hiveSoftBrainRecoilHome / Alert in calm roam (Paso C).
 * @returns {boolean} true if order applied
 */
function hiveForceReturnHomeLeash(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  if (npc.health <= 0 || npc.state === 'dead') return false;
  if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) return true;
  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain || !brain.anchor) return false;
  var homePos = hiveClaimHomePos(brain, npc);
  if (!homePos) return false;
  try {
    if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(npc);
  } catch (e) {}
  try {
    if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
  } catch (e) {}
  assignHiveOrder(npc, 'returnHome', {
    target: homePos,
    source: 'brain',
    leashHome: true,
    until: hiveNowMs() + 25000
  });
  npc.order._homeHoldT = 0;
  npc.target = null;
  if (npc.state === 'chasing' || npc.state === 'attacking' || npc.state === 'fleeing' ||
      npc.state === 'searching') {
    npc.state = 'wandering';
  }
  npc._hiveInCombat = false;
  return true;
}

/**
 * Paso C: yank only past SoftBrain `_home` (or ~2.2× HIVE_HOME), prefer Alert.
 * Hunters / combat / wounded untouched. No longer a continuous 12 m totem leash.
 */
function hiveLeashIfPeaceOutside(npc) {
  if (!npc || npc.factionAnchorId == null) return false;
  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain || !brain.alive) return false;
  if (hiveIsCombatState(npc.state)) return false;
  if (hiveIsHuntOrder(npc.order)) return false;
  if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) return false;

  var r = HIVE_HOME_RADIUS * 2.2;
  try {
    var home = null;
    if (typeof getNpcHome === 'function') home = getNpcHome(npc);
    else if (typeof FPSAI !== 'undefined' && FPSAI.softBrain && FPSAI.softBrain.getHome) {
      home = FPSAI.softBrain.getHome(npc);
    } else {
      home = npc._home || npc._plazaHome || null;
    }
    if (home && home.radius) r = Math.max(r, home.radius * 1.05);
  } catch (eR) {}

  if (!hiveIsOutsideHome(npc, brain, r)) return false;

  if (hiveSoftBrainRecoilHome(npc)) return true;
  return hiveForceReturnHomeLeash(npc);
}

/**
 * Call once per updateAI after the FSM switch.
 * Detects combat â†” calm edges for territory tentacles.
 */
function hiveSyncCombatEdge(npc) {
  if (!npc || npc.factionAnchorId == null) return;
  if (npc.state === 'dead' || npc.health <= 0) {
    npc._hiveInCombat = false;
    return;
  }
  var inCombat = hiveIsCombatState(npc.state);
  if (inCombat) {
    if (!npc._hiveInCombat) {
      npc._hiveInCombat = true;
      hiveOnCombatStart(npc);
    }
  } else if (npc._hiveInCombat) {
    npc._hiveInCombat = false;
    hiveOnCombatEnd(npc);
  }
}

function hiveOrderActive(order, now) {
  if (!order || !order.type) return false;
  if (order.until == null) return true;
  return now <= order.until;
}

function assignIdleOrder(npc, opts) {
  if (!npc) return null;
  opts = opts || {};
  var until = opts.until;
  if (until == null) {
    var now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    until = now + 8000 + Math.random() * 6000;
  }
  npc.order = {
    type: 'idle',
    target: null,
    until: until,
    source: opts.source || 'brain',
    wpIndex: 0
  };
  return npc.order;
}

function assignHiveOrder(npc, type, opts) {
  if (!npc) return null;
  opts = opts || {};
  var now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  var dur =
    type === 'rest' ? (999999) :
    type === 'patrol' ? (999999) :
    type === 'guard' ? (999999) :
    type === 'work' ? (999999) :
    type === 'hunt' ? (999999) :
    type === 'returnHome' ? (20000 + Math.random() * 6000) :
    (8000 + Math.random() * 6000);
  // until: null = sticky until shuffle beat / mood change
  var until = (opts.until !== undefined) ? opts.until : (now + dur);
  if (type === 'hunt' && opts.until === undefined) until = null;
  npc.order = {
    type: type || 'idle',
    target: opts.target != null ? opts.target : null,
    until: until,
    source: opts.source || 'brain',
    wpIndex: opts.wpIndex != null ? opts.wpIndex : 0,
    _mimeStarted: false,
    _homeHoldT: 0,
    _fromWork: !!opts.fromWork,
    _woundedHome: !!opts.woundedHome,
    _leashHome: !!opts.leashHome
  };
  if (npc.order.type !== 'guard') npc._hiveFormationSlot = null;
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
        typeof FPSAI.hiveGroup.onOrder === 'function') {
      var brainOrd = (npc.factionAnchorId != null && typeof getFactionBrain === 'function')
        ? getFactionBrain(npc.factionAnchorId) : null;
      FPSAI.hiveGroup.onOrder(brainOrd, npc, npc.order);
    }
  } catch (eOrdGroup) {}
  return npc.order;
}

/**
 * Authorize THIS tentacle to fight (individual hunt). Never roster-wide.
 * @param {object} [opts] { pos, targetRef, engage }
 * @returns {object|null} order
 */
function hiveAssignHunt(npc, brain, opts) {
  if (!npc || !brain || !brain.anchor) return null;
  opts = opts || {};
  // Sticky home: do not re-arm hunt while limping back (damage may still call with force)
  if (hiveIsWoundedHome(npc)) return npc.order || null;
  if (hiveIsLeashHome(npc) && !opts.force) return npc.order || null;
  // Already hunting — refresh target only (no presence cancel thrash)
  if (hiveIsHuntOrder(npc.order) && hiveIsCombatState(npc.state)) {
    var pos0 = hiveCopyPos(opts.pos);
    if (pos0) {
      npc.order.target = pos0;
      if (!brain.memory) brain.memory = {};
      brain.memory.lastThreatPos = pos0;
      brain.memory.lastThreatAt = hiveNowMs();
    }
    if (opts.targetRef) npc.target = opts.targetRef;
    return npc.order;
  }
  try {
    if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(npc);
  } catch (e) {}
  try {
    if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
  } catch (e) {}
  npc._hivePresenceCleared = true;
  var pos = hiveCopyPos(opts.pos) || hiveCopyPos(brain.memory && brain.memory.lastThreatPos);
  if (!pos) {
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
          typeof FPSAI.hiveGroup.latestThreat === 'function') {
        pos = hiveCopyPos(FPSAI.hiveGroup.latestThreat(brain));
      }
    } catch (eAlertPos) {}
  }
  if (!pos) pos = hiveClaimHomePos(brain, npc);
  // Never point hunt through arena walls / past SoftBrain home ring
  // (war mobilization passes a wider ring so defenders reach the invader)
  pos = hiveClampToHome(brain, pos, opts.clampR != null ? opts.clampR : HIVE_HOME_RADIUS, npc);
  if (pos) {
    if (!brain.memory) brain.memory = {};
    brain.memory.lastThreatPos = pos;
    brain.memory.lastThreatAt = hiveNowMs();
  }
  assignHiveOrder(npc, 'hunt', { target: pos, source: 'brain', until: null });
  npc.isHostile = true;
  if (opts.targetRef) npc.target = opts.targetRef;
  if (opts.engage !== false && npc.state !== 'dead') {
    if (!hiveIsCombatState(npc.state)) npc.state = 'chasing';
  } else if (!hiveIsCombatState(npc.state) && npc.state !== 'dead') {
    npc.state = 'wandering';
  }
  return npc.order;
}

/** Mood flag only — never yanks roster into hunt. */
function hiveMarkAlert(brain, pos) {
  if (!brain) return;
  if (!brain.memory) brain.memory = {};
  var now = hiveNowMs();
  brain.memory.lastThreatAt = now;
  if (pos) brain.memory.lastThreatPos = hiveCopyPos(pos);
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
        typeof FPSAI.hiveGroup.raiseAlert === 'function') {
      FPSAI.hiveGroup.raiseAlert(brain, brain.memory.lastThreatPos || pos || null, {
        ttl: HIVE_ALERT_TIMEOUT_MS,
        source: 'hiveMarkAlert'
      });
    }
  } catch (eGroupAlert) {}
  if (brain.mood === 'peace') {
    brain.mood = 'alert';
    brain.memory.moodChangedAt = now;
  }
}

/**
 * Set faction mood; on change (or forcePush) re-push orders to roster.
 * @returns {boolean} true if mood string changed
 */
function hiveSetMood(brain, mood, forcePush) {
  if (!brain || !mood) return false;
  var prev = brain.mood;
  var changed = prev !== mood;
  if (changed) {
    brain.mood = mood;
    if (!brain.memory) brain.memory = {};
    brain.memory.moodChangedAt = hiveNowMs();
  }
  if (changed || forcePush) {
    try { pushMoodOrders(brain); } catch (e) {}
  }
  return changed;
}

/**
 * Peace → hard kit roles. Alert → no roster yank (fight is per-npc hunt).
 */
function pushMoodOrders(brain) {
  if (!brain || !brain.alive || !brain.anchor) return;
  if (hiveIsAlertMood(brain.mood)) return;
  hiveAssignHardRosterRoles(brain);
}

/** Nearest harvestable resource node to SoftBrain claim home (xz), within maxDist. */
function _hiveFindWorkNodeNearAnchor(brain, maxDist, npcFor) {
  if (!brain || !brain.anchor) return null;
  if (typeof resourceNodes === 'undefined' || !resourceNodes || !resourceNodes.length) return null;
  var center = hiveClaimHomePos(brain, null);
  if (!center) return null;
  var maxD = maxDist != null ? maxDist : HIVE_WORK_SEEK;
  var ax = center.x;
  var az = center.z;
  // Tile propio y mapa de duenos para puntuar (el botin es del territorio).
  var ownTile = -1;
  var owners = null;
  var ownKey = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' }[brain.faction] || null;
  try {
    if (typeof quadrantTileIndexAt === 'function' && brain.anchor.pos) {
      ownTile = quadrantTileIndexAt(brain.anchor.pos.x, brain.anchor.pos.z);
    }
    var qt = (typeof window !== 'undefined') ? window.LaGrietaQuadrantTiles : null;
    if (qt && typeof qt.getTileOwners === 'function') owners = qt.getTileOwners();
  } catch (eTileInfo) {}
  var best = null;
  var bestBlack = null;
  var bestScore = Infinity;
  for (var i = 0; i < resourceNodes.length; i++) {
    var node = resourceNodes[i];
    if (!node || node.isHarvested || node.visible === false || !node.position) continue;
    var d = Math.hypot(node.position.x - ax, node.position.z - az);
    if (d > maxD) continue;
    var score = d;
    try {
      if (typeof quadrantTileIndexAt === 'function') {
        var nTile = quadrantTileIndexAt(node.position.x, node.position.z);
        if (ownTile >= 0 && nTile !== ownTile) score += 25;
        if (owners && nTile >= 0 && owners[nTile] && ownKey && owners[nTile] !== ownKey) score += 40;
      }
    } catch (eScore) {}
    // Que otro obrero ya este yendo a este nodo: repartir frentes.
    try {
      if (typeof npcs !== 'undefined' && npcs) {
        for (var oi = 0; oi < npcs.length; oi++) {
          var on = npcs[oi];
          if (!on || on._workMime || (on.order && on.order.type === 'work' && on.order.target === node)) {
            if (on && (on._workMime && on._workMime.target === node)) { score += 8; }
            else if (on && on.order && on.order.type === 'work' && on.order.target === node) { score += 8; }
          }
        }
      }
    } catch (eBusy) {}
    // Group layer: another worker owns this node reservation.
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
          typeof FPSAI.hiveGroup.isWorkReservedByOther === 'function' &&
          FPSAI.hiveGroup.isWorkReservedByOther(brain, npcFor, node)) {
        score += 12;
      }
    } catch (eGroupRes) {}
    // Nodo que este obrero no logro alcanzar: fuera de su busqueda (fallback
    // solo si no hay ninguno sano ni expandiendo el radio).
    try {
      if (npcFor && npcFor._workFailed && npcFor._workFailed.node === node &&
          npcFor._workFailed.until > hiveNowMs()) {
        if (!bestBlack) bestBlack = node;
        continue;
      }
    } catch (eFailScore) {}
    if (score < bestScore) { bestScore = score; best = node; }
  }
  if (!best && maxD < 30) {
    var expanded = _hiveFindWorkNodeNearAnchor(brain, 30, npcFor);
    if (expanded) return expanded;
  }
  return best || bestBlack;
}

function _hiveCanAssignWork(brain, now) {
  if (!brain || hiveIsAlertMood(brain.mood)) return false;
  var last = brain.memory && brain.memory.lastWorkAt ? brain.memory.lastWorkAt : 0;
  if (last && (now - last) < HIVE_WORK_COOLDOWN_MS) return false;
  return !!_hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK);
}

/** Patrol ring around SoftBrain claim home (casa/puerta). force=true rebuilds. */
function _hiveEnsurePatrolWaypoints(brain, force) {
  if (!brain || !brain.anchor) return;
  // Waypoints sobre los tiles reclamados por esta faccion (centro + esquina
  // alternada): la patrulla cubre la propiedad real, no un aro fijo.
  var sig = 'ring';
  try {
    var qt = (typeof window !== 'undefined') ? window.LaGrietaQuadrantTiles : null;
    var owners = (qt && typeof qt.getTileOwners === 'function') ? qt.getTileOwners() : null;
    var bandKey = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' }[brain.faction] || null;
    if (owners && bandKey) {
      sig = owners.map(function (o) { return o === bandKey ? '1' : '0'; }).join('');
      if (!force && brain.patrolWaypoints && brain.patrolWaypoints.length >= 2 &&
          brain._patrolSig === sig) return;
      var sizeP = 160;
      try {
        var dP = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs['mundo-1']) || null;
        if (dP && dP.size) sizeP = dP.size;
      } catch (eSizeP) {}
      var cellP = sizeP / 4;
      var wps = [];
      for (var ti2 = 0; ti2 < 16; ti2++) {
        if (owners[ti2] !== bandKey) continue;
        var colP = ti2 % 4, rowP = Math.floor(ti2 / 4);
        var cxP = -sizeP / 2 + (colP + 0.5) * cellP;
        var czP = -sizeP / 2 + (rowP + 0.5) * cellP;
        wps.push({ x: cxP, y: 0, z: czP });
        var sgn = (wps.length % 2 === 0) ? 1 : -1;
        wps.push({ x: cxP + sgn * cellP * 0.32, y: 0, z: czP + sgn * cellP * 0.32 });
      }
      if (wps.length >= 2) {
        brain.patrolWaypoints = wps;
        brain._patrolSig = sig;
        return;
      }
    }
  } catch (ePatrolTiles) {}
  if (!force && brain.patrolWaypoints && brain.patrolWaypoints.length >= 5 &&
      brain._patrolSig === sig) return;
  var center = hiveClaimHomePos(brain, null);
  if (!center) return;
  var ax = center.x;
  var az = center.z;
  var rMax = Math.max(4.5, HIVE_HOME_RADIUS * 0.65);
  var r = Math.min(rMax, 5.2 + Math.random() * 1.2);
  var n = 6;
  var phase = Math.random() * Math.PI * 2;
  brain.patrolWaypoints = [];
  for (var i = 0; i < n; i++) {
    var a = phase + (i / n) * Math.PI * 2;
    var rr = r + (Math.random() - 0.5) * 0.6;
    brain.patrolWaypoints.push({
      x: ax + Math.sin(a) * rr,
      y: 0,
      z: az + Math.cos(a) * rr
    });
  }
  brain._patrolSig = sig;
}

function _hiveShuffleArray(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = (Math.random() * (i + 1)) | 0;
    var tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function _hiveIsRangedTentacle(npc) {
  if (!npc) return false;
  if (npc.territoryRole === 'ranged') return true;
  if (npc.weaponKit === 'pistol') return true;
  if (npc.canRanged === true && npc.weaponKit !== 'unarmed') return true;
  return false;
}

/**
 * Sticky kit role: ranged→patrol, one melee→work (if node), other melee→rest.
 * Stored on npc._hiveHardRole so combat doesn't reshuffle identities.
 */
function hiveRecordHardRole(brain, npc, role) {
  if (npc) npc._hiveHardRole = role;
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
        typeof FPSAI.hiveGroup.setRole === 'function') {
      FPSAI.hiveGroup.setRole(brain, npc, role);
    }
  } catch (eRoleGroup) {}
  return role;
}

function hiveEnsureHardRole(npc, brain) {
  if (!npc) return 'rest';
  try {
    if (brain && brain.memory && brain.memory.posture === 'rest') {
      return hiveRecordHardRole(brain, npc, 'rest');
    }
  } catch (ePosture) {}
  if (_hiveIsRangedTentacle(npc)) {
    return hiveRecordHardRole(brain, npc, 'patrol');
  }
  // Melee = obrero: todos cosechan si hay nodos al alcance (el stock finito
  // del territorio es el botin). Descanso solo cuando no queda nada por juntar.
  if (npc._hiveHardRole === 'work') return 'work';
  var node = brain ? _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK, npc) : null;
  return hiveRecordHardRole(brain, npc, node ? 'work' : 'rest');
}

/** Apply one NPC's sticky hard role (civil). */
function hiveAssignHardRole(npc, brain) {
  if (!npc || !brain || !brain.anchor) return null;
  if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) return npc.order || null;
  if (hiveIsCombatState(npc.state)) return npc.order || null;
  if (hiveIsHuntOrder(npc.order)) return npc.order || null;

  var type = hiveEnsureHardRole(npc, brain);
  var node = _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK, npc);
  if (type === 'work' && !node) {
    // Keep sticky work for later; sit as filler without permanent demotion thrash
    type = 'rest';
  }

  // Already on matching civil order — do not cancel sit
  if (npc.order && npc.order.type === type && npc.order.source === 'brain') {
    if (type === 'work' && node) {
      npc.order.target = node;
      try {
        if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
            typeof FPSAI.hiveGroup.reserveWork === 'function') {
          FPSAI.hiveGroup.reserveWork(brain, npc, node, 45000);
        }
      } catch (eResUpd) {}
    }
    return npc.order;
  }
  // Sticky work temporarily resting: leave rest alone until node exists
  if (npc._hiveHardRole === 'work' && type === 'rest' && npc.order && npc.order.type === 'rest') {
    return npc.order;
  }

  try {
    if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(npc);
  } catch (e) {}
  try {
    if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
  } catch (e) {}

  var ap = hiveClaimHomePos(brain, npc);
  if (!ap) return npc.order || null;
  var opts = { source: 'brain', until: null };
  if (type === 'work') {
    opts.target = node;
  } else if (type === 'patrol') {
    _hiveEnsurePatrolWaypoints(brain, false);
    opts.target = ap;
    opts.wpIndex = (npc.eid || 0) % ((brain.patrolWaypoints && brain.patrolWaypoints.length) || 1);
  } else {
    // rest: sit near SoftBrain claim home (casa/puerta), fuera de la huella
    var ang = ((npc.eid || 1) * 1.7) % (Math.PI * 2);
    var restPos = territoryPushOutOfHouse(brain.anchor,
      ap.x + Math.sin(ang) * 2.2, ap.z + Math.cos(ang) * 2.2, 1.1);
    opts.target = {
      x: restPos.x,
      y: 0,
      z: restPos.z
    };
  }
  assignHiveOrder(npc, type, opts);
  npc._hivePresenceCleared = false;
  if (type === 'rest') {
    try { npc.sitBias = Math.max(npc.sitBias || 1, 1.7); } catch (e) {}
  }
  if (!hiveIsCombatState(npc.state) && npc.state !== 'dead') {
    if (npc.state !== 'idle' && npc.state !== 'wandering') npc.state = 'wandering';
  }
  return npc.order;
}

/**
 * Hard roster: kit roles, no random shuffle.
 * ranged = soldier patrol; 1 melee = worker; other melee = rest at claim `_home`
 * (Paso F: not “sitter at totem”).
 */
function hiveAssignHardRosterRoles(brain) {
  if (!brain || !brain.anchor) return;
  _hiveEnsurePatrolWaypoints(brain, false);
  var all = _hiveListTentacles(brain);
  for (var i = 0; i < all.length; i++) {
    var n = all[i];
    if (!n) continue;
    if (hiveIsCombatState(n.state)) continue;
    if (hiveIsWoundedHome(n) || hiveIsLeashHome(n)) continue;
    if (hiveIsHuntOrder(n.order)) continue; // mid-fight authorization
    // Already on correct sticky civil order — leave alone (avoid sit cancel)
    var want = hiveEnsureHardRole(n, brain);
    if (n.order && n.order.type === want && n.order.source === 'brain') continue;
    if (n.order && n.order.type === 'returnHome' && (n.order._fromWork || n.order._leashHome || n.order._woundedHome)) {
      continue;
    }
    hiveAssignHardRole(n, brain);
  }
  brain.rebalance = false;
  try {
    if (brain.memory) brain.memory.lastShuffleAt = hiveNowMs();
  } catch (e) {}
}

/**
 * Orden manual desde la puerta de la casa: todos los melee de la colmena
 * salen a cosechar ya (limpia mime/presencia y el blacklist de fallos).
 */
try {
  if (HIVE_DEBUG_WORK && typeof window !== 'undefined') {
    window.__hiveDebug = function () {
      return factionAnchors.map(function (a) {
        var br = null;
        try { br = getFactionBrain(a.id); } catch (e) {}
        return {
          id: a.id, faction: a.faction, kind: a.kind, stock: a.stock,
          crate: !!(a.depositCrate && a.depositCrate.pos),
          cratePos: a.depositCrate ? a.depositCrate.pos : null,
          tentacles: br ? _hiveListTentacles(br).map(function (n) {
            return {
              role: n._hiveHardRole, order: n.order && n.order.type,
              carried: n._carried || null,
              pos: n.container ? [n.container.position.x.toFixed(1), n.container.position.z.toFixed(1)] : null
            };
          }) : []
        };
      });
    };
  }
} catch (eDbgExp) {}

/**
 * Posturas de la colmena desde la puerta de la casa:
 * work (cosechar) / recall (todos a la caja) / defend (guardia+patrulla) /
 * attack (asalto al rival mas cercano) / friendly (no pelear) / rest (descanso).
 */
function setHivePosture(anchor, mode) {
  var brain = null;
  try {
    if (anchor && typeof getFactionBrainForAnchor === 'function') brain = getFactionBrainForAnchor(anchor);
  } catch (e) {}
  if (!brain || !brain.anchor) return { ok: false, sent: 0, total: 0, reason: 'no-brain' };
  if (!brain.memory) brain.memory = {};
  var tents = _hiveListTentacles(brain);
  if (mode !== 'defend') {
    for (var dfi = 0; dfi < tents.length; dfi++) {
      if (tents[dfi]) tents[dfi]._hiveFormationSlot = null;
    }
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
          typeof FPSAI.hiveGroup.clearDefendFormation === 'function') {
        FPSAI.hiveGroup.clearDefendFormation(brain);
      }
    } catch (eClrDefForm) {}
  }
  var sent = 0;
  function cancelCivil(n) {
    try { if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(n); } catch (e1) {}
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(n); } catch (e2) {}
  }
  function wake(n) {
    if (n.state === 'idle') n.state = 'wandering';
  }
  if (mode === 'work') {
    brain.memory.posture = 'work';
    brain.memory.friendlyUntil = 0;
    var rw = sendHiveWorkersToWork(anchor);
    return { ok: rw.sent > 0, sent: rw.sent, total: tents.length, reason: rw.sent ? null : 'sin-nodos' };
  }
  if (mode === 'recall') {
    calmHouseLife();
    brain.memory.posture = null;
    brain.memory.friendlyUntil = 0;
    brain.memory.warTargetRef = null;
    if (brain.memory.posture === 'attack') brain.memory.posture = null;
    brain.memory.warPlayerAggressor = false;
    brain.memory.warUntil = 0;
    hiveSetMood(brain, 'peace', false);
    var delR = hiveDeliveryPoint(brain, null) || hiveClaimHomePos(brain, null);
    tents.forEach(function (n) {
      if (hiveIsWoundedHome(n)) return;
      cancelCivil(n);
      n.target = null;
      if (hiveIsCombatState(n.state)) n.state = 'wandering';
      assignHiveOrder(n, 'returnHome', {
        target: delR, source: 'manual', until: hiveNowMs() + 25000
      });
      wake(n);
      sent++;
    });
    return { ok: true, sent: sent, total: tents.length };
  }
  if (mode === 'defend') {
    brain.memory.posture = 'defend';
    brain.memory.friendlyUntil = 0;
    brain.mood = 'combat';
    brain.memory.moodChangedAt = hiveNowMs();
    var delG = hiveDeliveryPoint(brain, null) || hiveClaimHomePos(brain, null);
    var guardTents = [];
    tents.forEach(function (n) {
      if (hiveIsWoundedHome(n)) return;
      cancelCivil(n);
      if (_hiveIsRangedTentacle(n)) {
        try { brainRequestOrder(n); } catch (eR) {}
        if (!(n.order && n.order.type === 'patrol')) {
          assignHiveOrder(n, 'patrol', { target: delG, source: 'manual', until: null });
        }
        hiveRecordHardRole(brain, n, 'patrol');
      } else {
        assignHiveOrder(n, 'guard', { target: delG, source: 'manual', until: null });
        hiveRecordHardRole(brain, n, 'guard');
        guardTents.push(n);
      }
      if (hiveIsCombatState(n.state) && !hiveIsHuntOrder(n.order)) n.state = 'wandering';
      wake(n);
      sent++;
    });
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
          typeof FPSAI.hiveGroup.applyDefendFormation === 'function') {
        FPSAI.hiveGroup.applyDefendFormation(brain, delG, guardTents);
      }
    } catch (eDefForm) {}
    return { ok: true, sent: sent, total: tents.length };
  }
  if (mode === 'attack') {
    brain.memory.posture = 'attack';
    brain.memory.friendlyUntil = 0;
    var target = null;
    var tpos = null;
    try {
      var ap0 = brain.anchor.pos;
      var bestD = 60;
      var list = (typeof npcs !== 'undefined' && npcs) ? npcs : [];
      for (var i = 0; i < list.length; i++) {
        var en = list[i];
        if (!en || en.health <= 0 || en.state === 'dead' || !en.container) continue;
        if (!en.faction || en.faction === brain.faction) continue;
        var dd = Math.hypot(en.container.position.x - ap0.x, en.container.position.z - ap0.z);
        if (dd < bestD) { bestD = dd; target = en; }
      }
      if (!target && typeof factionAnchors !== 'undefined' && factionAnchors) {
        var bestA2 = null;
        var bestAd2 = Infinity;
        for (var j = 0; j < factionAnchors.length; j++) {
          var oa = factionAnchors[j];
          if (!oa || !oa.alive || !(oa.hp > 0) || oa.faction === brain.faction || !oa.pos) continue;
          var da = Math.hypot(oa.pos.x - ap0.x, oa.pos.z - ap0.z);
          if (da < bestAd2) { bestAd2 = da; bestA2 = oa; }
        }
        if (bestA2) {
          target = {
            faction: bestA2.faction, health: bestA2.hp, state: 'alive',
            container: { position: bestA2.pos }, _anchorRef: bestA2
          };
        }
      }
    } catch (eAT) {}
    if (!target) {
      // Sin ancla rival: marchar al tile enemigo mas cercano de este sector.
      try {
        var qtA = (typeof window !== 'undefined') ? window.LaGrietaQuadrantTiles : null;
        var ownersA = (qtA && typeof qtA.getTileOwners === 'function') ? qtA.getTileOwners() : null;
        var ownKeyA = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' }[brain.faction] || null;
        if (ownersA && ownKeyA) {
          var sizeA = 160;
          try {
            var dA = (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs && LEVEL.defs['mundo-1']) || null;
            if (dA && dA.size) sizeA = dA.size;
          } catch (eSizeA) {}
          var cellA = sizeA / 4;
          var bestTileD = Infinity;
          for (var ti3 = 0; ti3 < 16; ti3++) {
            if (!ownersA[ti3] || ownersA[ti3] === ownKeyA) continue;
            var tcx = -sizeA / 2 + ((ti3 % 4) + 0.5) * cellA;
            var tcz = -sizeA / 2 + (Math.floor(ti3 / 4) + 0.5) * cellA;
            var ddt = Math.hypot(tcx - ap0.x, tcz - ap0.z);
            if (ddt < bestTileD) {
              bestTileD = ddt;
              target = {
                faction: ownersA[ti3], health: 100, state: 'alive',
                container: { position: { x: tcx, y: 0, z: tcz } }
              };
            }
          }
        }
      } catch (eTileTarget) {}
    }
    if (!target) {
      brain.memory.posture = null;
      return { ok: false, sent: 0, total: tents.length, reason: 'sin-objetivos' };
    }
    try { tpos = hiveCopyPos(target.container.position); } catch (eTP) {}
    hiveMobilizeRoster(brain, target, tpos);
    return { ok: true, sent: tents.length, total: tents.length };
  }
  if (mode === 'friendly') {
    brain.memory.posture = 'friendly';
    brain.memory.friendlyUntil = hiveNowMs() + 180000;
    brain.memory.warTargetRef = null;
    brain.memory.warPlayerAggressor = false;
    brain.memory.warUntil = 0;
    hiveSetMood(brain, 'peace', false);
    tents.forEach(function (n) {
      n.target = null;
      if (n.order && n.order.type === 'hunt') {
        n.order = null;
        try { brainRequestOrder(n); } catch (eF) {}
      }
      sent++;
    });
    return { ok: true, sent: sent, total: tents.length };
  }
  function calmHouseLife() {
    try {
      if (typeof npcs === 'undefined' || !npcs) return;
      npcs.forEach(function (ln) {
        if (!ln || !ln.territoryLife) return;
        var mine = (anchor.spawnZoneId != null && ln.zoneSpawnId === anchor.spawnZoneId) ||
          (ln._home && ln._home.refId === anchor.id);
        if (!mine) return;
        try { if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(ln); } catch (eL1) {}
        try { if (ln._presence) ln._presence.workCd = 30; } catch (eL2) {}
      });
    } catch (eCalmLife) {}
  }
  if (mode === 'rest') {
    calmHouseLife();
    brain.memory.posture = 'rest';
    brain.memory.friendlyUntil = 0;
    hiveSetMood(brain, 'peace', false);
    var delRest = hiveDeliveryPoint(brain, null) || hiveClaimHomePos(brain, null);
    tents.forEach(function (n) {
      if (hiveIsWoundedHome(n)) return;
      cancelCivil(n);
      hiveRecordHardRole(brain, n, 'rest');
      var ang = (((n.eid || 1) * 1.7) % (Math.PI * 2));
      var rp = { x: delRest.x + Math.sin(ang) * 2.9, z: delRest.z + Math.cos(ang) * 2.9 };
      try {
        var pushed = territoryPushOutOfHouse(brain.anchor, rp.x, rp.z, 1.1);
        rp.x = pushed.x; rp.z = pushed.z;
      } catch (eRP) {}
      assignHiveOrder(n, 'rest', { target: { x: rp.x, y: 0, z: rp.z }, source: 'manual', until: null });
      wake(n);
      sent++;
    });
    return { ok: true, sent: sent, total: tents.length };
  }
  return { ok: false, sent: 0, total: tents.length, reason: 'modo-desconocido' };
}

function sendHiveWorkersToWork(anchor) {
  if (!anchor) return { sent: 0, total: 0, reason: 'no-anchor' };
  var brain = null;
  try {
    if (typeof getFactionBrainForAnchor === 'function') brain = getFactionBrainForAnchor(anchor);
    else if (typeof getFactionBrain === 'function') brain = getFactionBrain(anchor.id);
  } catch (e) {}
  if (!brain || !brain.anchor) return { sent: 0, total: 0, reason: 'no-brain' };
  if (!brain.memory) brain.memory = {};
  brain.memory.manualWorkUntil = hiveNowMs() + 120000;
  var tents = _hiveListTentacles(brain);
  var sent = 0;
  for (var i = 0; i < tents.length; i++) {
    var n = tents[i];
    if (!n || _hiveIsRangedTentacle(n)) continue;
    if (hiveIsWoundedHome(n) || hiveIsCombatState(n.state)) continue;
    try { if (typeof cancelNpcWorkMime === 'function') cancelNpcWorkMime(n); } catch (e1) {}
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(n); } catch (e2) {}
    n._workFailed = null;
    hiveRecordHardRole(brain, n, 'work');
    var node = _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK, n);
    if (node) {
      assignHiveOrder(n, 'work', { target: node, source: 'manual', until: null });
      try {
        if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
            typeof FPSAI.hiveGroup.reserveWork === 'function') {
          FPSAI.hiveGroup.reserveWork(brain, n, node, 45000);
        }
      } catch (eResManual) {}
      if (n.state === 'idle') n.state = 'wandering';
      sent++;
    }
  }
  return { sent: sent, total: tents.length };
}

/** @deprecated name kept for call sites — now hard kit roles */
function hiveShuffleRosterRoles(brain) {
  hiveAssignHardRosterRoles(brain);
}

function _hiveListTentacles(brain) {
  try {
    if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
        typeof FPSAI.hiveGroup.members === 'function') {
      return FPSAI.hiveGroup.members(brain);
    }
  } catch (eGroupMembers) {}
  var list = [];
  if (!brain || typeof npcs === 'undefined' || !npcs) return list;
  for (var i = 0; i < npcs.length; i++) {
    var npc = npcs[i];
    if (!npc || npc.health <= 0 || npc.state === 'dead') continue;
    if (npc.factionAnchorId !== brain.anchorId) continue;
    list.push(npc);
  }
  return list;
}

function _hiveIsMeleeTentacle(npc) {
  try {
    if (typeof isTerritoryMeleeNpc === 'function') return !!isTerritoryMeleeNpc(npc);
  } catch (e) {}
  return !!(npc && (npc.territoryRole === 'melee' || npc.weaponKit === 'unarmed' || npc.canRanged === false));
}

/**
 * Pick guard/patrol/rest for one NPC given current counts of others.
 */
function _hivePickRoleType(brain, npc, othersCounts, rosterLen) {
  var wantGuard = rosterLen >= 1 ? 1 : 0;
  var wantPatrol = rosterLen >= 2 ? 1 : 0;
  // Pack keeps a patrol when possible; lone still gets 1 patrol max (reads the ring)
  if (countsNeed(othersCounts.guard, wantGuard)) {
    if (_hiveIsMeleeTentacle(npc) || othersCounts.guard === 0) return 'guard';
  }
  if (countsNeed(othersCounts.patrol, wantPatrol)) return 'patrol';
  return 'rest';
}

function countsNeed(have, want) {
  return (have || 0) < (want || 0);
}

function _hiveCountOrders(tentacles, skipNpc, now) {
  var c = { guard: 0, patrol: 0, rest: 0, idle: 0, work: 0, returnHome: 0, other: 0 };
  for (var i = 0; i < tentacles.length; i++) {
    var n = tentacles[i];
    if (skipNpc && n === skipNpc) continue;
    var o = n.order;
    if (!hiveOrderActive(o, now)) continue;
    if (c[o.type] != null) c[o.type]++;
    else c.other++;
  }
  return c;
}

function _hiveIsBusyWorker(npc, now) {
  var o = npc && npc.order;
  if (!o || !hiveOrderActive(o, now)) return false;
  return o.type === 'work' || o.type === 'returnHome';
}

function brainRequestOrder(npc) {
  if (!npc) return null;
  var brain = null;
  try {
    if (npc.factionAnchorId != null) brain = getFactionBrain(npc.factionAnchorId);
  } catch (e) {}
  if (!brain || !brain.alive || !brain.anchor) {
    return assignIdleOrder(npc, { source: 'local' });
  }
  // Hard kit role for this tentacle (alert mood no longer forces hunt)
  return hiveAssignHardRole(npc, brain);
}

/** Radio de guerra: los defensores persiguen al invasor mas alla del anillo civil. */
var HIVE_WAR_RADIUS = 34;
var HIVE_WAR_MS = 20000;

/** ref es NPC de otra faccion (o tentaculo rival sin tag)? */
function hiveRefIsEnemyNpc(brain, ref) {
  if (!brain || !ref || !ref.container || ref.health == null) return false;
  if (!!(ref.faction && brain.faction)) return ref.faction !== brain.faction;
  return ref.factionAnchorId != null;
}

function hivePlayerFactionKey() {
  try {
    if (typeof getPlayerFaction === 'function') return getPlayerFaction();
  } catch (e) {}
  try {
    if (typeof player !== 'undefined' && player && player.faction) return player.faction;
  } catch (e2) {}
  return null;
}

/** ref es el jugador y de faccion rival a este brain? */
function hiveRefIsEnemyPlayer(brain, ref) {
  if (!brain || !ref || !(ref.container)) return false;
  try {
    if (typeof player === 'undefined' || !player || ref !== player) return false;
  } catch (e) { return false; }
  var pf = hivePlayerFactionKey();
  return !!(pf && brain.faction && pf !== brain.faction);
}

/**
 * Movilizacion total: TODA la faccion caza a targetRef (NPC rival o jugador
 * rival que ataca aliados/casa). No es un enemySeen comun: solo se dispara
 * ante dano concreto (takeDamage con fromNpc, dano a la casa, muerte aliada)
 * o ante el barrido de guerra del tick. El tick refuerza a los que spawnean tarde.
 */
function hiveMobilizeRoster(brain, targetRef, pos) {
  if (!brain || !brain.anchor || !targetRef) return false;
  if (!brain.memory) brain.memory = {};
  var now = hiveNowMs();
  var sameWar = brain.memory.warTargetRef === targetRef &&
    brain.memory.warUntil && brain.memory.warUntil > now;
  brain.memory.warTargetRef = targetRef;
  brain.memory.warUntil = now + HIVE_WAR_MS;
  try {
    if (typeof player !== 'undefined' && player && targetRef === player) {
      brain.memory.warPlayerAggressor = true;
    }
  } catch (eWP) {}
  var wp = null;
  try { wp = hiveCopyPos(pos) || (targetRef.container ? hiveCopyPos(targetRef.container.position) : null); } catch (e) {}
  if (wp) brain.memory.warPos = wp;
  hiveMarkAlert(brain, wp);
  brain.mood = 'combat';
  brain.memory.moodChangedAt = now;
  if (sameWar) return true; // el tick de refuerzo mantiene al roster entero en hunt
  var p0 = wp;
  try { if (targetRef.container) p0 = hiveCopyPos(targetRef.container.position) || wp; } catch (e2) {}
  // Radio de guerra hasta el objetivo: fijo en 34m la caza frenaba en el
  // anillo y jamas alcanzaba una casa rival a 80m+ (bug del modo ataque).
  var warRadius = HIVE_WAR_RADIUS;
  try {
    var homeW2 = hiveClaimHomePos(brain, null);
    if (homeW2 && p0) {
      var distGoal = Math.hypot(p0.x - homeW2.x, p0.z - homeW2.z);
      warRadius = Math.max(HIVE_WAR_RADIUS, Math.min(240, distGoal + 8));
    }
  } catch (eWR) {}
  brain.memory.warRadius = warRadius;
  var tents = _hiveListTentacles(brain);
  for (var i = 0; i < tents.length; i++) {
    var n = tents[i];
    if (hiveIsWoundedHome(n)) continue;
    try {
      hiveAssignHunt(n, brain, { pos: p0, targetRef: targetRef, engage: true, force: true, clampR: warRadius });
    } catch (eH) {}
  }
  return true;
}

/**
 * Barrido periodico de guerra: un rival en combate cerca de casa (peleando
 * con un aliado, con el jugador de nuestra faccion, o simplemente contra
 * cualquiera junto a la casa) dispara la movilizacion.
 */
function hiveScanWarTriggers(brain) {
  if (!brain || !brain.anchor || typeof npcs === 'undefined' || !npcs) return false;
  try {
    if (brain.memory && brain.memory.friendlyUntil && brain.memory.friendlyUntil > hiveNowMs()) return false;
  } catch (eFS) {}
  var home = hiveClaimHomePos(brain, null);
  if (!home) return false;
  var pf = hivePlayerFactionKey();
  var pl = null;
  try { if (typeof player !== 'undefined') pl = player; } catch (e) {}
  for (var i = 0; i < npcs.length; i++) {
    var n = npcs[i];
    if (!n || n.health <= 0 || n.state === 'dead' || !n.container) continue;
    if (!n.faction || !brain.faction || n.faction === brain.faction) continue;
    if (n.state !== 'chasing' && n.state !== 'attacking') continue;
    var dHome = Math.hypot(n.container.position.x - home.x, n.container.position.z - home.z);
    if (dHome > 36) continue;
    var tgt = n.target || null;
    var hitsAlly = !!(tgt && tgt !== n && tgt.faction && tgt.faction === brain.faction);
    var hitsPlayer = !!(pl && pf && pf === brain.faction && tgt === pl);
    if (hitsAlly || hitsPlayer || dHome < 22) {
      return hiveMobilizeRoster(brain, n, n.container.position);
    }
  }
  return false;
}

/**
 * NPC reports a fact. Brain updates memory and may authorize THAT npc to hunt.
 * Never assigns hunt to the whole roster.
 */
function brainNotify(event) {
  if (!event || !event.type) return;
  var brain = null;
  try {
    if (event.anchorId != null) brain = getFactionBrain(event.anchorId);
    else if (event.faction) brain = getFactionBrain(event.faction);
    else if (event.npc && event.npc.factionAnchorId != null) brain = getFactionBrain(event.npc.factionAnchorId);
    else if (event.npc && event.npc.faction) brain = getFactionBrain(event.npc.faction);
  } catch (e) {}
  if (!brain) return;
  if (!brain.memory) brain.memory = {};

  var now = hiveNowMs();
  if (event.type === 'anchorDamaged') {
    brain.memory.friendlyUntil = 0;
    if (brain.memory.posture === 'friendly') brain.memory.posture = null;
    brain.memory.lastAnchorDamageAt = now;
    hiveMarkAlert(brain, event.pos || null);
    // La casa es de la faccion: dano concreto -> todo el roster defiende.
    var aRef = event.targetRef || event.attackerRef || event.attacker || null;
    var aIsPlayer = false;
    try { aIsPlayer = !!(typeof player !== 'undefined' && player && aRef === player); } catch (eAP) {}
    if (aRef && hiveRefIsEnemyNpc(brain, aRef)) {
      hiveMobilizeRoster(brain, aRef, event.pos || (aRef.container ? aRef.container.position : null));
    } else if (aRef && (hiveRefIsEnemyPlayer(brain, aRef) || aIsPlayer)) {
      hiveMobilizeRoster(brain, aRef, event.pos || (aRef.container ? aRef.container.position : null));
    } else if (!aRef && event.attackerRef === undefined) {
      // atacante desconocido: como minimo, mood combat con guardia en casa
      if (brain.mood === 'peace') { brain.mood = 'combat'; brain.memory.moodChangedAt = now; }
    }
  } else if (event.type === 'allyDeath') {
    brain.memory.lastAllyDeathAt = now;
    if (event.enemyAnchorPos) brain.memory.enemyAnchorPos = hiveCopyPos(event.enemyAnchorPos);
    hiveMarkAlert(brain, event.pos || null);
    var dRef = event.targetRef || event.attackerRef || null;
    var dIsPlayer = false;
    try { dIsPlayer = !!(typeof player !== 'undefined' && player && dRef === player); } catch (eDP) {}
    if (dRef && (hiveRefIsEnemyNpc(brain, dRef) || hiveRefIsEnemyPlayer(brain, dRef) || dIsPlayer)) {
      hiveMobilizeRoster(brain, dRef, event.pos || null);
    }
  } else if (event.type === 'enemySeen') {
    // Modo amistoso: los avistamientos simples no cazan (el dano concreto, force, si).
    if (!event.force && brain.memory.friendlyUntil && brain.memory.friendlyUntil > now) return;
    hiveMarkAlert(brain, event.pos || null);
    var eRef = event.targetRef || null;
    // Dano concreto de un rival (force desde takeDamage) -> guerra total.
    // Vista comun de jugador sin dano previo sigue siendo hunt individual.
    var warVsNpc = !!(event.force && eRef && hiveRefIsEnemyNpc(brain, eRef));
    var refIsPlayer = false;
    try { refIsPlayer = !!(typeof player !== 'undefined' && player && eRef === player); } catch (eRP) {}
    var warVsPlayer = !!(event.force && eRef && (hiveRefIsEnemyPlayer(brain, eRef) || refIsPlayer));
    if (event.npc && event.npc.factionAnchorId != null) {
      hiveAssignHunt(event.npc, brain, {
        pos: event.pos || null,
        targetRef: eRef,
        engage: event.engage !== false,
        force: !!event.force
      });
    }
    if (warVsNpc || warVsPlayer) {
      hiveMobilizeRoster(brain, eRef, event.pos || null);
    }
  } else if (event.type === 'noise') {
    // Gunshot: alert intel only — do NOT mass-assign hunt (that emptied the camp)
    hiveMarkAlert(brain, event.pos || null);
  } else if (event.type === 'enemyLost') {
    brain.memory.lastThreatAt = now;
    if (event.npc && event.npc.factionAnchorId != null) {
      try { hiveForceReturnHomeLeash(event.npc); } catch (e) {}
    }
  } else if (event.type === 'rosterChanged') {
    brain.rebalance = true;
  }
}

/** True if any tentacle is mid fight FSM (keeps alert from decaying). */
function hiveRosterIsFighting(brain) {
  var tentacles = _hiveListTentacles(brain);
  for (var i = 0; i < tentacles.length; i++) {
    if (hiveIsCombatState(tentacles[i].state)) return true;
  }
  return false;
}

/**
 * alert → peace when timeout elapsed and nobody fighting; then push civil.
 */
function hiveTickAlertDecay(brain) {
  if (!brain || !hiveIsAlertMood(brain.mood)) return false;
  if (brain.mood === 'combat' || brain.mood === 'assault') {
    // Guerra: expira cuando el objetivo murio / paso el timer y nadie pelea.
    if (hiveRosterIsFighting(brain)) {
      if (!brain.memory) brain.memory = {};
      brain.memory.warUntil = hiveNowMs() + 8000;
      return false;
    }
    if (!brain.memory) brain.memory = {};
    var wt = brain.memory.warTargetRef || null;
    var wtAlive = !!(wt && wt.health > 0 && wt.state !== 'dead');
    if (wtAlive && brain.memory.warUntil && brain.memory.warUntil > hiveNowMs()) return false;
    if (!wtAlive && brain.memory.warUntil && brain.memory.warUntil > hiveNowMs() && brain.memory.warTargetRef) return false;
    // Objetivo-ancla pseudo: reflejar salud real del ancla rival.
    try {
      if (wt && wt._anchorRef) {
        wt.health = wt._anchorRef.hp;
        if (!(wt._anchorRef.alive && wt._anchorRef.hp > 0)) wt.state = 'dead';
      }
    } catch (eSyncW) {}
    // Postura ataque sostenida: si el objetivo cayo/expiro, re-movilizar
    // contra el siguiente rival en vez de volver a paz.
    try {
      if (brain.memory.posture === 'attack' && brain.anchor && typeof setHivePosture === 'function') {
        var reAtk = setHivePosture(brain.anchor, 'attack');
        if (reAtk && reAtk.ok) return false;
      }
    } catch (eReAtk) {}
    brain.memory.warTargetRef = null;
    brain.memory.warPlayerAggressor = false;
    brain.memory.warUntil = 0;
    brain.memory.warPos = null;
    var tents = _hiveListTentacles(brain);
    for (var wi = 0; wi < tents.length; wi++) {
      var wn = tents[wi];
      if (hiveIsHuntOrder(wn.order) && !hiveIsCombatState(wn.state)) {
        wn.order = null;
        try { brainRequestOrder(wn); } catch (eCW) {}
      }
    }
    hiveSetMood(brain, 'peace', true);
    return true;
  }
  if (hiveRosterIsFighting(brain)) {
    brain.memory.lastThreatAt = hiveNowMs();
    return false;
  }
  var last = brain.memory && brain.memory.lastThreatAt ? brain.memory.lastThreatAt : 0;
  if (!last) last = brain.memory.moodChangedAt || 0;
  if (hiveNowMs() - last < HIVE_ALERT_TIMEOUT_MS) return false;
  hiveSetMood(brain, 'peace', true);
  return true;
}

function _hiveSyncBrainsToAnchors() {
  if (typeof factionAnchors === 'undefined' || !factionAnchors) {
    clearFactionBrains();
    return;
  }
  var liveIds = {};
  for (var i = 0; i < factionAnchors.length; i++) {
    var a = factionAnchors[i];
    if (!a || !a.alive || !(a.hp > 0)) continue;
    liveIds[a.id] = true;
    if (!getFactionBrain(a.id)) createFactionBrain(a);
    else {
      var b = getFactionBrain(a.id);
      if (b) {
        b.anchor = a;
        _hiveEnsurePatrolWaypoints(b);
      }
    }
  }
  for (var j = factionBrains.length - 1; j >= 0; j--) {
    var br = factionBrains[j];
    if (!br || !liveIds[br.anchorId]) factionBrains.splice(j, 1);
  }
}

/**
 * Per-frame civil locomotion for tentacles in idle/wander.
 * @returns {{ active:boolean, hold:boolean, moved:boolean, work:boolean }}
 */
function tickNpcHiveOrder(npc, dt) {
  var out = { active: false, hold: false, moved: false, work: false, hunt: false };
  if (!npc || !npc.order || !npc.container) return out;
  var o = npc.order;
  if (o.type !== 'guard' && o.type !== 'patrol' && o.type !== 'rest' &&
      o.type !== 'work' && o.type !== 'returnHome' && o.type !== 'hunt') return out;
  // Combat FSM owns the body
  if (npc.state === 'chasing' || npc.state === 'attacking' || npc.state === 'fleeing' ||
      npc.state === 'searching') return out;

  out.active = true;
  var now = hiveNowMs();

  function _hiveStandBeforeMove() {
    // Cancel sit/emote once when leaving Hold — not every loco frame
    if (npc._hivePresenceCleared) return;
    var sitting = false;
    try {
      if (npc._presence && npc._presence.wasSit) sitting = true;
      if (npc.body && typeof npc.body.getPoseId === 'function' && npc.body.getPoseId() === 'sit') {
        sitting = true;
      }
      if (npc.body && typeof npc.body.isEmoting === 'function' && npc.body.isEmoting()) {
        sitting = true;
      }
    } catch (e) {}
    if (!sitting && npc._hivePresenceCleared) return;
    try {
      if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc);
    } catch (e) {}
    try {
      if (npc.body && typeof npc.body.cancelEmote === 'function') npc.body.cancelEmote();
    } catch (e) {}
    npc._hivePresenceCleared = true;
  }

  // Sticky roles (until:null) do not expire; only returnHome / idle refresh
  if (o.until != null && !hiveOrderActive(o, now)) {
    if (o.type === 'returnHome') {
      /* fall through — arrival logic handles end */
    } else {
      brainRequestOrder(npc);
      o = npc.order;
      if (!o || (o.type !== 'guard' && o.type !== 'patrol' && o.type !== 'rest' &&
          o.type !== 'work' && o.type !== 'returnHome' && o.type !== 'hunt')) {
        out.active = false;
        return out;
      }
    }
  }

  var brain = getFactionBrain(npc.factionAnchorId);
  if (!brain || !brain.anchor) {
    out.hold = true;
    return out;
  }
  var ap = hiveClaimHomePos(brain, npc);
  if (!ap) {
    out.hold = true;
    return out;
  }
  var px = npc.container.position.x;
  var pz = npc.container.position.z;
  var distA = Math.hypot(px - ap.x, pz - ap.z);
  var deliveryPt = hiveDeliveryPoint(brain, npc) || ap;
  var distDel = Math.hypot(px - deliveryPt.x, pz - deliveryPt.z);

  // Entrega garantizada: pasar en radio del punto de entrega deposita la
  // carga sin importar la orden vigente.
  try {
    if (distDel <= HIVE_DEPOSIT_R && npc._carried) hiveDeliverCarried(npc, brain, ap);
  } catch (eDeliver) {}

  // Hunt — walk toward clamped lastThreat (never raw player pos past walls)
  if (o.type === 'hunt') {
    out.hunt = true;
    var tp = o.target || (brain.memory && brain.memory.lastThreatPos);
    var huntR = HIVE_HOME_RADIUS;
    try {
      if (brain.memory && brain.memory.warTargetRef &&
          brain.memory.warUntil && brain.memory.warUntil > now) {
        huntR = brain.memory.warRadius || 34;
      }
    } catch (eWR) {}
    tp = hiveClampToHome(brain, tp, huntR, npc);
    if (!tp) {
      out.hold = true;
      return out;
    }
    o.target = tp;
    if (brain.memory) brain.memory.lastThreatPos = tp;
    var tx = tp.x;
    var tz = tp.z;
    var distT = Math.hypot(px - tx, pz - tz);
    if (distT > 2.8) {
      _hiveStandBeforeMove();
      if (typeof npc.moveTo === 'function') npc.moveTo({ x: tx, y: tp.y || 0, z: tz });
      out.moved = true;
    } else {
      out.hold = true;
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        npc.input.left = 0;
        npc.input.right = 0;
      } catch (e) {}
    }
    return out;
  }

  // H2: symbolic harvest → return with "load"
  if (o.type === 'work') {
    out.work = true;
    var node = o.target;
    if (!node || node.isHarvested || node.visible === false) {
      node = _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK, npc);
      o.target = node;
      if (node) {
        try {
          if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup &&
              typeof FPSAI.hiveGroup.reserveWork === 'function') {
            FPSAI.hiveGroup.reserveWork(brain, npc, node, 45000);
          }
        } catch (eResTick) {}
      }
    }
    if (!node) {
      assignHiveOrder(npc, 'rest', { target: ap, source: 'brain' });
      out.hold = true;
      return out;
    }
    var miming = (typeof isNpcWorkMime === 'function') && isNpcWorkMime(npc);
    if (!o._mimeStarted && !miming) {
      _hiveStandBeforeMove();
      var started = false;
      try {
        if (typeof startNpcWorkMime === 'function') started = !!startNpcWorkMime(npc, node);
      } catch (e) { started = false; }
      o._mimeStarted = true;
      if (!started) {
        var restPt = null;
        try { restPt = hiveYardPoint(brain); } catch (eRestPt) {}
        if (!restPt && brain.anchor && typeof territoryPushOutOfHouse === 'function') {
          var pushedRest = territoryPushOutOfHouse(brain.anchor, ap.x, ap.z, 1.2);
          restPt = { x: pushedRest.x, y: 0, z: pushedRest.z };
        }
        assignHiveOrder(npc, 'rest', { target: restPt || ap, source: 'brain', until: null });
        out.hold = true;
        return out;
      }
      miming = true;
    }
    var busy = false;
    try {
      if (typeof tickNpcWorkMime === 'function') busy = !!tickNpcWorkMime(npc, dt);
    } catch (e) { busy = false; }
    miming = (typeof isNpcWorkMime === 'function') && isNpcWorkMime(npc);
    if (o._mimeStarted && !miming && !busy) {
      if (brain.memory) brain.memory.lastWorkAt = now;
      _hiveStandBeforeMove();
      assignHiveOrder(npc, 'returnHome', {
        target: ap,
        source: 'brain',
        fromWork: true,
        until: now + 25000
      });
      out.moved = true;
      return out;
    }
    out.moved = !!busy;
    out.hold = !busy;
    return out;
  }

  if (o.type === 'returnHome') {
    if (distDel > HIVE_DEPOSIT_R) {
      _hiveStandBeforeMove();
      if (typeof npc.moveTo === 'function') {
        // Si la casa esta en el medio: patio con steering (el directo empuja
        // la esquina en loop). Sin obstaculo y cerca: directo a la caja.
        var blockedByHouse = false;
        try {
          blockedByHouse = hiveSegmentHitsHouse(brain.anchor, px, pz, deliveryPt.x, deliveryPt.z, 0.9);
        } catch (eSeg) {}
        if (blockedByHouse) {
          var yardPt = hiveYardPoint(brain);
          if (yardPt) npc.moveTo(yardPt);
          else npc.moveTo(deliveryPt);
        } else {
          npc.moveTo(deliveryPt, distDel <= 9 ? { direct: true } : null);
        }
      }
      out.moved = true;
      o._homeHoldT = 0;
    } else {
      out.hold = true;
      o._homeHoldT = (o._homeHoldT || 0) + dt;
      if (o._woundedHome) {
        var thr = hiveWoundedHomeThreshold(npc);
        var maxH = npc.maxHealth || 100;
        var okHp = npc.health > maxH * Math.min(0.9, thr * 1.4 + 0.1);
        if ((o._homeHoldT >= 2.0 && okHp) || o._homeHoldT >= 8.0) {
          o._woundedHome = false;
          brainRequestOrder(npc);
        }
      } else if (o._leashHome && o._homeHoldT > 0.45) {
        o._leashHome = false;
        brainRequestOrder(npc);
      } else if (o._fromWork && o._homeHoldT > 0.55) {
        // Worker cycle: back at claim `_home` → same hard role (work again)
        o._fromWork = false;
        brainRequestOrder(npc);
      } else if (!o._fromWork && o._homeHoldT > 1.0) {
        brainRequestOrder(npc);
      }
    }
    return out;
  }

  if (o.type === 'guard') {
    var gp = npc._hiveFormationSlot || deliveryPt || ap;
    var distG = Math.hypot(px - gp.x, pz - gp.z);
    var inner = 4.0;
    var outer = 8.0;
    var mid = (inner + outer) * 0.5;
    if (distG > outer) {
      _hiveStandBeforeMove();
      if (typeof npc.moveTo === 'function') npc.moveTo(gp);
      out.moved = true;
    } else if (distG < inner * 0.8) {
      _hiveStandBeforeMove();
      var ang = Math.atan2(px - gp.x, pz - gp.z);
      if (typeof npc.moveTo === 'function') {
        npc.moveTo({ x: gp.x + Math.sin(ang) * mid, y: 0, z: gp.z + Math.cos(ang) * mid });
      }
      out.moved = true;
    } else {
      out.hold = true;
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        npc.input.left = 0;
        npc.input.right = 0;
      } catch (e) {}
      try {
        var faceOut = Math.atan2(px - gp.x, pz - gp.z);
        var cur = npc.container.rotation.y;
        var diff = faceOut - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.container.rotation.y += Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
      } catch (e) {}
    }
    return out;
  }

  if (o.type === 'patrol') {
    _hiveEnsurePatrolWaypoints(brain, false);
    var wps = brain.patrolWaypoints || [];
    if (!wps.length) {
      out.hold = true;
      return out;
    }
    var idx = o.wpIndex || 0;
    if (idx < 0 || idx >= wps.length) idx = 0;
    var wp = wps[idx];
    var d = Math.hypot(px - wp.x, pz - wp.z);
    if (d < 1.35) {
      idx = (idx + 1) % wps.length;
      o.wpIndex = idx;
      wp = wps[idx];
    }
    _hiveStandBeforeMove();
    if (typeof npc.moveTo === 'function') npc.moveTo(wp);
    out.moved = true;
    return out;
  }

  // rest: walk to sit spot, then hold (presence may sit — character clears input)
  var restTarget = o.target || ap;
  var trx = restTarget.x != null ? restTarget.x : ap.x;
  var trz = restTarget.z != null ? restTarget.z : ap.z;
  var distRest = Math.hypot(px - trx, pz - trz);
  if (distRest > 1.6) {
    _hiveStandBeforeMove();
    if (typeof npc.moveTo === 'function') npc.moveTo({ x: trx, y: 0, z: trz });
    out.moved = true;
  } else {
    out.hold = true;
    npc._hivePresenceCleared = false; // allow sit again at posto
    try {
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.input.left = 0;
      npc.input.right = 0;
    } catch (e) {}
  }
  return out;
}

function updateFactionBrains(delta) {
  if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
  _hiveSyncBrainsToAnchors();
  if (!factionBrains.length) return;

  _factionBrainTickAcc += (delta || 0);
  if (_factionBrainTickAcc < FACTION_BRAIN_TICK) return;
  _factionBrainTickAcc = 0;

  for (var i = 0; i < factionBrains.length; i++) {
    var brain = factionBrains[i];
    if (!brain || !brain.alive || !brain.anchor || !brain.anchor.alive) continue;
    _hiveEnsurePatrolWaypoints(brain, false);
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.hiveGroup && FPSAI.hiveGroup.tick) {
        FPSAI.hiveGroup.tick(brain, delta);
      }
    } catch (eGrpTick) {}
    var tentacles = _hiveListTentacles(brain);
    var force = !!brain.rebalance;
    brain.rebalance = false;

    for (var wh = 0; wh < tentacles.length; wh++) {
      var wnpc = tentacles[wh];
      if (!hiveShouldReturnHomeWounded(wnpc)) continue;
      if (hiveIsWoundedHome(wnpc)) continue;
      hiveForceReturnHomeWounded(wnpc);
    }

    // Barrido de entrega: deposita aunque el perfil este en alerta lejos del tick Hive.
    try {
      var delPtAll = hiveDeliveryPoint(brain, null);
      if (delPtAll) {
        for (var dv = 0; dv < tentacles.length; dv++) {
          var dn = tentacles[dv];
          if (!dn || !dn._carried || !dn.container) continue;
          var ddx = dn.container.position.x - delPtAll.x;
          var ddz = dn.container.position.z - delPtAll.z;
          hiveRetargetHomeToCrate(dn);
          var distSweep = Math.sqrt(ddx * ddx + ddz * ddz);
          if (HIVE_DEBUG_WORK) {
            try { console.warn('[work] sweep dist:', distSweep.toFixed(2), 'carried:', JSON.stringify(dn._carried)); } catch (eDbgS) {}
          }
          if (distSweep <= HIVE_DEPOSIT_R) hiveDeliverCarried(dn, brain, delPtAll);
        }
      }
    } catch (eSweep) {}

    // Paso C: rare emergency yank past SoftBrain home (not continuous 12 m leash)
    for (var lh = 0; lh < tentacles.length; lh++) {
      hiveLeashIfPeaceOutside(tentacles[lh]);
    }

    // Guerra entre facciones: barrido de disparadores + refuerzo continuo
    try { hiveScanWarTriggers(brain); } catch (eWS) {}
    try {
      if (brain.memory && brain.memory.warTargetRef &&
          brain.memory.warUntil && brain.memory.warUntil > hiveNowMs() &&
          (brain.mood === 'combat' || brain.mood === 'assault')) {
        var wt2 = brain.memory.warTargetRef;
        var wt2Near = false;
        try {
          var homeW = hiveClaimHomePos(brain, null);
          if (homeW && wt2 && wt2.container) {
            wt2Near = Math.hypot(wt2.container.position.x - homeW.x,
              wt2.container.position.z - homeW.z) < 42;
          }
        } catch (eWN) {}
        if (wt2 && wt2.health > 0 && wt2.state !== 'dead' && (wt2Near || hiveRosterIsFighting(brain))) {
          for (var ri = 0; ri < tentacles.length; ri++) {
            var rn = tentacles[ri];
            if (hiveIsHuntOrder(rn.order) || hiveIsWoundedHome(rn)) continue;
            var rp = null;
            try { rp = rn.container ? hiveCopyPos(wt2.container.position) : null; } catch (eRP) {}
            hiveAssignHunt(rn, brain, {
              pos: rp || brain.memory.warPos || null,
              targetRef: wt2, engage: true, force: true,
              clampR: brain.memory.warRadius || HIVE_WAR_RADIUS
            });
          }
          brain.memory.warUntil = hiveNowMs() + HIVE_WAR_MS;
        }
      }
    } catch (eWR2) {}

    // Alert: decay only (no roster yank)
    if (hiveIsAlertMood(brain.mood)) {
      hiveTickAlertDecay(brain);
      continue;
    }

    var needsAssign = !!force;
    for (var n = 0; n < tentacles.length; n++) {
      var npc = tentacles[n];
      if (hiveIsCombatState(npc.state)) continue;
      if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) continue;
      if (hiveIsHuntOrder(npc.order)) continue;
      var o = npc.order;
      if (o && o.type === 'returnHome' && (o._fromWork || o._leashHome || o._woundedHome)) {
        continue;
      }
      var want = hiveEnsureHardRole(npc, brain);
      // Sticky work sentado = descanso: solo tolerable SIN nodo disponible.
      // Con nodo, reasignar (el mime puede haber fallado al arrancar una vez
      // y la orden de descanso no expira nunca -> quedaba varado).
      if (npc._hiveHardRole === 'work' && o && o.type === 'rest') {
        if (!_hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK, npc)) continue;
      }
      if (!o || o.type !== want) {
        needsAssign = true;
      }
    }
    if (needsAssign) hiveAssignHardRosterRoles(brain);
  }
}

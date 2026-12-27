// js/32-faction-territory.js — Fantasy territorial: FactionAnchor + bipolar zone + keep-alive spawn.
// LOAD: after 24-world-zone.js + npcPresence.js (FACTION_SHIRT) + 02-systems placeTotem + 07-spawns.
// Ancla = prop abstracto (skin house en cuadrante, totem en demo). HP destruible tipo mesa.
// T2: spawn keep-alive 2 melee + 1 ranged while anchor alive (generic for all factions).

var factionAnchors = [];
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

  factionAnchors.push(anchor);
  tintFactionAnchor(anchor);
  updateFactionAnchorBar(anchor);
  try {
    if (typeof createFactionBrain === 'function') createFactionBrain(anchor);
  } catch (e) {}
  return anchor;
}

function damageFactionAnchor(anchor, n) {
  if (!anchor || !anchor.alive || anchor.hp <= 0) return;
  var dmg = n != null ? n : 15;
  if (!(dmg > 0)) return;
  anchor.hp -= dmg;
  updateFactionAnchorBar(anchor);
  tintFactionAnchor(anchor);
  try {
    if (typeof brainNotify === 'function') {
      brainNotify({ type: 'anchorDamaged', anchorId: anchor.id, faction: anchor.faction });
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

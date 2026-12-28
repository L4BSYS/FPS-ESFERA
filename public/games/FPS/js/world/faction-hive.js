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
var HIVE_WORK_SEEK = 13;
/** Visual engage for tentacles — inside home, not classic 18 m aggro bubble. */
var HIVE_ENGAGE_R = 7;
var HIVE_WORK_COOLDOWN_MS = 18000;
/** ms without fresh threat / fighting before alert → peace */
var HIVE_ALERT_TIMEOUT_MS = 10000;

function npcIsHiveTentacle(npc) {
  return !!(npc && npc.factionAnchorId != null);
}

/** Tentacle asks ancla what to do (under current mood). */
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
    factionBrains.splice(i, 1);
  }
}

function clearFactionBrains() {
  factionBrains.length = 0;
  _factionBrainTickAcc = 0;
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
  if (!pos) pos = hiveClaimHomePos(brain, npc);
  // Never point hunt through arena walls / past SoftBrain home ring
  pos = hiveClampToHome(brain, pos, HIVE_HOME_RADIUS, npc);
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
function _hiveFindWorkNodeNearAnchor(brain, maxDist) {
  if (!brain || !brain.anchor) return null;
  if (typeof resourceNodes === 'undefined' || !resourceNodes || !resourceNodes.length) return null;
  var center = hiveClaimHomePos(brain, null);
  if (!center) return null;
  var maxD = maxDist != null ? maxDist : HIVE_WORK_SEEK;
  var ax = center.x;
  var az = center.z;
  var best = null;
  var bestD = maxD;
  for (var i = 0; i < resourceNodes.length; i++) {
    var node = resourceNodes[i];
    if (!node || node.isHarvested || node.visible === false || !node.position) continue;
    var d = Math.hypot(node.position.x - ax, node.position.z - az);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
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
  if (!force && brain.patrolWaypoints && brain.patrolWaypoints.length >= 5) return;
  var center = hiveClaimHomePos(brain, null);
  if (!center) return;
  var ax = center.x;
  var az = center.z;
  // Stay inside home ring (leave margin for rest/work)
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
function hiveEnsureHardRole(npc, brain) {
  if (!npc) return 'rest';
  if (_hiveIsRangedTentacle(npc)) {
    npc._hiveHardRole = 'patrol';
    return 'patrol';
  }
  // Sticky patrol/work/rest — but allow promoting rest→work if a node appears and no worker
  if (npc._hiveHardRole === 'work' || npc._hiveHardRole === 'patrol') {
    return npc._hiveHardRole;
  }
  var node = brain ? _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK) : null;
  var hasWorker = false;
  var others = brain ? _hiveListTentacles(brain) : [];
  for (var i = 0; i < others.length; i++) {
    var o = others[i];
    if (!o || o === npc) continue;
    if (o._hiveHardRole === 'work') { hasWorker = true; break; }
  }
  if (npc._hiveHardRole === 'rest') {
    if (node && !hasWorker) npc._hiveHardRole = 'work';
    return npc._hiveHardRole;
  }
  // First assign
  if (node && !hasWorker) npc._hiveHardRole = 'work';
  else npc._hiveHardRole = 'rest';
  return npc._hiveHardRole;
}

/** Apply one NPC's sticky hard role (civil). */
function hiveAssignHardRole(npc, brain) {
  if (!npc || !brain || !brain.anchor) return null;
  if (hiveIsWoundedHome(npc) || hiveIsLeashHome(npc)) return npc.order || null;
  if (hiveIsCombatState(npc.state)) return npc.order || null;
  if (hiveIsHuntOrder(npc.order)) return npc.order || null;

  var type = hiveEnsureHardRole(npc, brain);
  var node = _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK);
  if (type === 'work' && !node) {
    // Keep sticky work for later; sit as filler without permanent demotion thrash
    type = 'rest';
  }

  // Already on matching civil order — do not cancel sit
  if (npc.order && npc.order.type === type && npc.order.source === 'brain') {
    if (type === 'work' && node) npc.order.target = node;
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
    // rest: sit near SoftBrain claim home (casa/puerta)
    var ang = ((npc.eid || 1) * 1.7) % (Math.PI * 2);
    opts.target = {
      x: ap.x + Math.sin(ang) * 2.2,
      y: 0,
      z: ap.z + Math.cos(ang) * 2.2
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

/** @deprecated name kept for call sites — now hard kit roles */
function hiveShuffleRosterRoles(brain) {
  hiveAssignHardRosterRoles(brain);
}

function _hiveListTentacles(brain) {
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
    brain.memory.lastAnchorDamageAt = now;
    hiveMarkAlert(brain, event.pos || null);
  } else if (event.type === 'allyDeath') {
    brain.memory.lastAllyDeathAt = now;
    if (event.enemyAnchorPos) brain.memory.enemyAnchorPos = hiveCopyPos(event.enemyAnchorPos);
    hiveMarkAlert(brain, event.pos || null);
  } else if (event.type === 'enemySeen') {
    hiveMarkAlert(brain, event.pos || null);
    // Individual authorize: only the reporting tentacle (LOS engage)
    if (event.npc && event.npc.factionAnchorId != null) {
      hiveAssignHunt(event.npc, brain, {
        pos: event.pos || null,
        targetRef: event.targetRef || null,
        engage: event.engage !== false,
        force: !!event.force
      });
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
  if (brain.mood === 'combat' || brain.mood === 'assault') return false;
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

  // Hunt — walk toward clamped lastThreat (never raw player pos past walls)
  if (o.type === 'hunt') {
    out.hunt = true;
    var tp = o.target || (brain.memory && brain.memory.lastThreatPos);
    tp = hiveClampToHome(brain, tp, HIVE_HOME_RADIUS, npc);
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
      node = _hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK);
      o.target = node;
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
        assignHiveOrder(npc, 'rest', { target: ap, source: 'brain', until: null });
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
    if (distA > 3.0) {
      _hiveStandBeforeMove();
      if (typeof npc.moveTo === 'function') npc.moveTo(ap);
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
    var inner = 4.0;
    var outer = 8.0;
    var mid = (inner + outer) * 0.5;
    if (distA > outer) {
      _hiveStandBeforeMove();
      if (typeof npc.moveTo === 'function') npc.moveTo(ap);
      out.moved = true;
    } else if (distA < inner * 0.8) {
      _hiveStandBeforeMove();
      var ang = Math.atan2(px - ap.x, pz - ap.z);
      if (typeof npc.moveTo === 'function') {
        npc.moveTo({ x: ap.x + Math.sin(ang) * mid, y: 0, z: ap.z + Math.cos(ang) * mid });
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
        var faceOut = Math.atan2(px - ap.x, pz - ap.z);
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
    var tentacles = _hiveListTentacles(brain);
    var force = !!brain.rebalance;
    brain.rebalance = false;

    for (var wh = 0; wh < tentacles.length; wh++) {
      var wnpc = tentacles[wh];
      if (!hiveShouldReturnHomeWounded(wnpc)) continue;
      if (hiveIsWoundedHome(wnpc)) continue;
      hiveForceReturnHomeWounded(wnpc);
    }

    // Paso C: rare emergency yank past SoftBrain home (not continuous 12 m leash)
    for (var lh = 0; lh < tentacles.length; lh++) {
      hiveLeashIfPeaceOutside(tentacles[lh]);
    }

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
      // Sticky work sitting as rest filler is OK — not a mismatch thrash
      if (npc._hiveHardRole === 'work' && o && o.type === 'rest' &&
          !_hiveFindWorkNodeNearAnchor(brain, HIVE_WORK_SEEK)) {
        continue;
      }
      if (!o || (o.type !== want && !(npc._hiveHardRole === 'work' && o.type === 'rest'))) {
        needsAssign = true;
      }
    }
    if (needsAssign) hiveAssignHardRosterRoles(brain);
  }
}
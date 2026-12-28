// js/npcPresence.js — NPC idle presence (emotes + gaze) + alert holster/draw + WorkMime.
// Idle life v2: no-repeat emotes, calm look-at, sit/stand polish, flavor social/sit bias.
// WorkMime: visual verbs (seek node → use → swing) for future mini-AI; no harvest/loot.
// From sketch-player createNpcAI subset. Classic script.
// LOAD: after bodyRig.js + 04-character.js.
// Contract: Character owns locomotion/combat AI.
// weaponKit is faction-ready: 'unarmed' | 'pistol' (future dagger/rifle/…).

(function (global) {
  'use strict';

  var WAVE_DIST = 4;
  var TALK_DIST = 14;
  var LOOK_DIST = 12; // calm look-at / soft body face (no combat alert)
  var WAVE_CD = 10;
  // Legacy distance hysteresis (only if aware not provided). Prefer sense.aware.
  var ALERT_ON = 9;
  var ALERT_OFF = 11;
  // WorkMime (activity parity — visual only)
  var WORK_SEEK_DIST = 10;
  var WORK_REACH = 1.9;
  var WORK_CD_MIN = 14;
  var WORK_CD_MAX = 28;

  /**
   * Visual + presence + kit flavors (spawn).
   * socialBias: wave/talk/point/cheer weight. sitBias: sit likelihood + longer sits.
   * Capa 0 factions: shirt color is overridden by applyNpcFaction (red/blue/yellow).
   */
  var NPC_FLAVORS = [
    {
      id: 'normie',
      bodyTypeId: 'normie',
      palette: { shirt: 0xa53a3a },
      presenceBias: 1,
      socialBias: 1,
      sitBias: 1,
      curiosityBias: 1,
      weaponKit: 'pistol'
    },
    {
      id: 'tank',
      bodyTypeId: 'tank',
      palette: { shirt: 0x3f9a4a },
      presenceBias: 1.35,
      socialBias: 0.65,
      sitBias: 1.45,
      curiosityBias: 0.65,
      weaponKit: 'pistol'
    },
    {
      id: 'slim',
      bodyTypeId: 'slim',
      palette: { shirt: 0xd6b73a },
      presenceBias: 0.85,
      socialBias: 1.4,
      sitBias: 0.55,
      curiosityBias: 1.35,
      weaponKit: 'pistol'
    },
    {
      id: 'normie_blue',
      bodyTypeId: 'normie',
      palette: { shirt: 0x3a5a8a },
      presenceBias: 1,
      socialBias: 1.1,
      sitBias: 0.9,
      curiosityBias: 1.05,
      weaponKit: 'pistol'
    }
  ];

  /** Capa 0: three color bands. Player may belong to one (profile/join) and ally with others. */
  var NPC_FACTIONS = ['red', 'blue', 'yellow'];
  // Colores world desde COLOR bible (00-identity); fallbacks si falta el módulo.
  var FACTION_SHIRT = {
    red: identityColor('faction-red-world', 0xa53a3a),
    blue: identityColor('faction-blue-world', 0x3a5a8a),
    yellow: identityColor('faction-yellow-world', 0xd6b73a)
  };

  /**
   * Canonical product alignment → NPC/player band (red|blue|yellow).
   * Single source for spawn shirts, capital townies, and territory player faction.
   */
  var ALIGNMENT_TO_BAND = {
    peronia: 'red',
    red: 'red',
    chetoslovakia: 'blue',
    chetos: 'blue',
    blue: 'blue',
    franjadegrassa: 'yellow',
    franja: 'yellow',
    yellow: 'yellow'
  };

  /** @returns {string|null} red|blue|yellow or null if unknown (no random) */
  function normalizeFactionBand(preferId) {
    if (!preferId || typeof preferId !== 'string') return null;
    var mapped = ALIGNMENT_TO_BAND[preferId.trim().toLowerCase()];
    if (mapped) return mapped;
    if (NPC_FACTIONS.indexOf(preferId) >= 0) return preferId;
    return null;
  }

  function normalizeNpcFactionId(preferId) {
    return normalizeFactionBand(preferId);
  }

  function pickNpcFaction(preferId) {
    var mapped = normalizeFactionBand(preferId);
    if (mapped) return mapped;
    return NPC_FACTIONS[(Math.random() * NPC_FACTIONS.length) | 0];
  }

  /**
   * Tag faction + force readable shirt color. Safe before/after body mount.
   * @param {object} npc
   * @param {string} [factionId] red|blue|yellow or product key (peronia|…) — random if omitted/unknown
   */
  function applyNpcFaction(npc, factionId) {
    if (!npc) return npc;
    var id = pickNpcFaction(factionId || npc.faction);
    npc.faction = id;
    var shirt = FACTION_SHIRT[id];
    try {
      if (npc.config) {
        npc.config.palette = npc.config.palette || {};
        npc.config.palette.shirt = shirt;
      }
      if (npc.body && typeof npc.body.setShirtColor === 'function') {
        npc.body.setShirtColor(shirt);
      } else if (npc.body && npc.body.palette) {
        npc.body.palette.shirt = shirt;
      }
    } catch (e) {}
    try { applyNpcFactionStrategy(npc); } catch (e) {}
    return npc;
  }

  /** Same faction = allies. Missing faction = not a faction enemy (lab FFA / legacy). */
  function isFactionEnemy(a, b) {
    if (!a || !b) return false;
    var fa = a.faction;
    var fb = b.faction;
    if (!fa || !fb) return false;
    return fa !== fb;
  }

  /**
   * May NPC A fight NPC B?
   * - Faction enemies: yes (Solo + lab).
   * - Lab FFA: yes when neither has faction (legacy lab).
   * - Same faction / missing tags outside lab: no.
   */
  function canNpcFightNpc(a, b) {
    if (!a || !b || a === b) return false;
    if (b.health != null && b.health <= 0) return false;
    if (b.state === 'dead') return false;
    if (isFactionEnemy(a, b)) return true;
    try {
      if (typeof isCombatLabActive === 'function' && isCombatLabActive()) {
        if (!a.faction && !b.faction) return true;
      }
    } catch (e) {}
    return false;
  }

  /**
   * Capa 2 — faction mini-strategy (modulates personality, does not replace it).
   * Fixed per color so bands read in mesa: red/yellow pack, blue lone.
   */
  var FACTION_STRATEGY = {
    red: 'pack',
    blue: 'lone',
    yellow: 'pack'
  };

  function getFactionStrategy(factionId) {
    if (factionId && FACTION_STRATEGY[factionId]) return FACTION_STRATEGY[factionId];
    return 'lone';
  }

  function applyNpcFactionStrategy(npc, strategyId) {
    if (!npc) return npc;
    var s = strategyId || getFactionStrategy(npc.faction);
    if (s !== 'pack' && s !== 'lone') s = 'lone';
    npc.factionStrategy = s;
    return npc;
  }

  /** Nearest living same-faction ally within maxDist (default 14). */
  function findNearestFactionAlly(npc, maxDist) {
    if (!npc || !npc.faction || !npc.container) return null;
    if (typeof npcs === 'undefined' || !npcs) return null;
    var maxD = maxDist != null ? maxDist : 14;
    var best = null;
    var bestD = maxD;
    try {
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (!n || n === npc || n.health <= 0 || n.state === 'dead') continue;
        if (n.faction !== npc.faction || !n.container) continue;
        var d = npc.container.position.distanceTo(n.container.position);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
    } catch (e) {}
    return best;
  }

  /**
   * Pack chase aim: blend focus toward nearest ally so the band converges.
   * Bruiser clings less; coward clings more.
   */
  function getPackChaseAim(npc, focusPos) {
    if (!npc || !focusPos || npc.factionStrategy !== 'pack') return focusPos;
    var ally = findNearestFactionAlly(npc, 14);
    if (!ally || !ally.container) return focusPos;
    var dAlly = 0;
    try {
      dAlly = npc.container.position.distanceTo(ally.container.position);
    } catch (e) { return focusPos; }
    if (dAlly < 3.5 || dAlly > 15) return focusPos;
    var blend = Math.min(0.48, (dAlly - 3.5) / 12);
    if (npc.personality === 'bruiser') blend *= 0.65;
    else if (npc.personality === 'coward') blend *= 1.25;
    blend = Math.min(0.55, Math.max(0, blend));
    try {
      var out = focusPos.clone ? focusPos.clone() : new THREE.Vector3(focusPos.x, focusPos.y, focusPos.z);
      out.lerp(ally.container.position, blend);
      return out;
    } catch (e) {
      return focusPos;
    }
  }

  /**
   * Effective flee HP ratio. Pack + ally nearby → braver; alone coward / lone → a bit jumpy.
   */
  function getEffectiveFleeHealthThreshold(npc) {
    var t = (npc && npc.fleeHealthThreshold != null) ? npc.fleeHealthThreshold : 0.25;
    if (!npc) return t;
    if (npc.factionStrategy === 'pack') {
      var ally = findNearestFactionAlly(npc, 10);
      if (ally) {
        t *= 0.72;
        if (npc.personality === 'bruiser') t *= 0.85;
      } else if (npc.personality === 'coward') {
        t *= 1.15;
      }
    } else if (npc.factionStrategy === 'lone') {
      if (npc.personality === 'coward') t *= 1.08;
      if (npc.personality === 'bruiser') t *= 0.95;
    }
    return t;
  }

  /**
   * Capa 1 personalities — bias existing hooks only (flee / guard / dmg / sense range / loco).
   * bravucón = bruiser, cagón = coward, equilibrado = balanced.
   */
  var NPC_PERSONALITIES = {
    bruiser: {
      label: 'bravucón',
      fleeHealthThreshold: 0.12,
      guardChance: 0.15,
      guardDuration: 0.45,
      attackDamageMult: 1.2,
      rangedDamageMult: 1.1,
      senseRangeMult: 1.12,
      speedMult: 1.06,
      socialBiasMult: 0.75,
      sitBiasMult: 0.7,
      chaseSprintChance: 0.88,
      attackCooldownMult: 0.88
    },
    coward: {
      label: 'cagón',
      fleeHealthThreshold: 0.42,
      guardChance: 0.55,
      guardDuration: 0.85,
      attackDamageMult: 0.85,
      rangedDamageMult: 0.9,
      senseRangeMult: 0.92,
      speedMult: 1.04,
      socialBiasMult: 0.85,
      sitBiasMult: 1.35,
      chaseSprintChance: 0.42,
      attackCooldownMult: 1.12
    },
    balanced: {
      label: 'equilibrado',
      fleeHealthThreshold: 0.25,
      guardChance: 0.35,
      guardDuration: 0.65,
      attackDamageMult: 1,
      rangedDamageMult: 1,
      senseRangeMult: 1,
      speedMult: 1,
      socialBiasMult: 1,
      sitBiasMult: 1,
      chaseSprintChance: 0.72,
      attackCooldownMult: 1
    }
  };

  function pickNpcPersonality(preferId) {
    if (preferId && NPC_PERSONALITIES[preferId]) return preferId;
    var r = Math.random();
    if (r < 0.3) return 'bruiser';
    if (r < 0.55) return 'coward';
    return 'balanced';
  }

  /**
   * Apply personality biases. Safe to call after fists / lab policy.
   * Remembers base stats on first apply so re-apply does not stack.
   */
  function applyNpcPersonality(npc, personalityId) {
    if (!npc) return npc;
    var id = pickNpcPersonality(personalityId || npc.personality);
    var def = NPC_PERSONALITIES[id] || NPC_PERSONALITIES.balanced;
    npc.personality = id;
    if (!npc._persBase) {
      npc._persBase = {
        attackDamage: npc.attackDamage != null ? npc.attackDamage : 8,
        rangedDamage: npc.rangedDamage != null ? npc.rangedDamage : 6,
        detectionRange: npc.detectionRange != null ? npc.detectionRange : 18,
        visionRange: npc.visionRange != null ? npc.visionRange : 18,
        hearingRange: npc.hearingRange != null ? npc.hearingRange : 14,
        speed: (npc.config && npc.config.speed != null) ? npc.config.speed : 2.5,
        socialBias: npc.socialBias != null ? npc.socialBias : 1,
        sitBias: npc.sitBias != null ? npc.sitBias : 1,
        attackCooldownBase: npc.attackCooldownBase != null ? npc.attackCooldownBase : 1.5
      };
    }
    var b = npc._persBase;
    var sm = def.senseRangeMult != null ? def.senseRangeMult : 1;
    npc.fleeHealthThreshold = def.fleeHealthThreshold;
    npc.guardChance = def.guardChance;
    if (def.guardDuration != null) npc.guardDuration = def.guardDuration;
    npc.attackDamage = Math.max(1, Math.round(b.attackDamage * (def.attackDamageMult || 1)));
    npc.rangedDamage = Math.max(1, Math.round(b.rangedDamage * (def.rangedDamageMult || 1)));
    npc.detectionRange = b.detectionRange * sm;
    npc.visionRange = b.visionRange * sm;
    npc.hearingRange = b.hearingRange * sm;
    var spd = b.speed * (def.speedMult || 1);
    try {
      if (npc.config) npc.config.speed = spd;
      npc.speed = spd;
    } catch (e) {}
    npc.socialBias = b.socialBias * (def.socialBiasMult || 1);
    npc.sitBias = b.sitBias * (def.sitBiasMult || 1);
    npc.chaseSprintChance = def.chaseSprintChance != null ? def.chaseSprintChance : 0.72;
    npc.attackCooldownBase = b.attackCooldownBase * (def.attackCooldownMult || 1);
    return npc;
  }

  function angDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pickNpcFlavor(preferId) {
    if (preferId) {
      for (var i = 0; i < NPC_FLAVORS.length; i++) {
        if (NPC_FLAVORS[i].id === preferId || NPC_FLAVORS[i].bodyTypeId === preferId) {
          return NPC_FLAVORS[i];
        }
      }
    }
    return NPC_FLAVORS[Math.floor(Math.random() * NPC_FLAVORS.length)];
  }

  /**
   * Apply weapon kit. Safe to call after body is mounted.
   * @param {object} npc
   * @param {string} kit 'unarmed' | 'pistol'
   */
  function applyNpcWeaponKit(npc, kit) {
    if (!npc) return npc;
    kit = kit || 'unarmed';
    npc.weaponKit = kit;
    if (kit === 'pistol') {
      npc.holsters = true;
      if (npc.canRanged === false && !npc.labEnemy) {
        /* keep explicit canRanged=false (lab) */
      } else if (npc.labEnemy && !npc.labWeapons) {
        // Combat Lab fists round: keep sparring partners unarmed.
        npc.holsters = false;
        npc.weaponKit = 'unarmed';
        try {
          if (npc.body && typeof npc.body.hideGunProp === 'function') npc.body.hideGunProp();
        } catch (e) {}
        return npc;
      } else {
        // Includes labWeapons rounds: labEnemy may carry a finite mag.
        if (npc.canRanged == null || npc.labWeapons) npc.canRanged = true;
        if (!(npc.rangedRange > 0)) npc.rangedRange = 15;
        // Keep holsters=true so syncNpcGunAlert can draw/holster.
        // Lab Armas: spawn already drawn (everyone enters ready to shoot).
        if (npc.labWeapons) npc.holsters = true;
      }
      try {
        if (npc.body && typeof npc.body.ensureGunProp === 'function') {
          npc.body.ensureGunProp(!!npc.labWeapons); // lab Armas: drawn; else hip
        }
      } catch (e) {}
    } else {
      // unarmed / future melee kits without sidearm
      npc.holsters = false;
      npc.weaponKit = kit === 'unarmed' ? 'unarmed' : kit;
      if (kit === 'unarmed') {
        npc.canRanged = false;
        npc.rangedRange = 0;
      }
      try {
        if (npc.body && typeof npc.body.hideGunProp === 'function') npc.body.hideGunProp();
      } catch (e) {}
    }
    return npc;
  }

  function ensurePresenceState(npc) {
    var bias = npc.presenceBias != null ? npc.presenceBias : 1;
    if (!npc._presence) {
      npc._presence = {
        emT: (2.5 + Math.random() * 3.5) * bias,
        waveCd: 1 + Math.random() * 5,
        sitCd: 2 + Math.random() * 6,
        workCd: 6 + Math.random() * 10,
        alert: false,
        lastEmote: null,
        wasSit: false
      };
    }
    var st = npc._presence;
    if (st.sitCd == null) st.sitCd = 2 + Math.random() * 4;
    if (st.workCd == null) st.workCd = 6 + Math.random() * 10;
    if (st.lastEmote === undefined) st.lastEmote = null;
    if (st.wasSit == null) st.wasSit = false;
    return st;
  }

  function socialOf(npc) {
    return npc.socialBias != null ? npc.socialBias : 1;
  }

  function sitBiasOf(npc) {
    return npc.sitBias != null ? npc.sitBias : 1;
  }

  function presenceCombatBusy(npc) {
    if (!npc) return true;
    if (npc.isGuarding) return true;
    if (npc._staggerT > 0) return true;
    if (npc._meleePending && !npc._meleePending.resolved) return true;
    if (npc._strikeCooldown > 0.05) return true;
    try {
      if (npc.body && typeof npc.body.isGunActing === 'function' && npc.body.isGunActing()) return true;
      if (npc.body && npc.body.driver && typeof npc.body.driver.combatBusy === 'function') {
        return npc.body.driver.combatBusy();
      }
    } catch (e) {}
    return false;
  }

  function gunReadyForEmote(npc) {
    if (!npc.holsters || !npc.body) return true;
    try {
      if (typeof npc.body.isGunActing === 'function' && npc.body.isGunActing()) return false;
      return !!npc.body.gunWanted === !!npc.body.gunDrawn;
    } catch (e) {}
    return true;
  }

  /**
   * Sync holster/draw.
   * Calm: draw only if sense.aware (seen/heard) — NOT raw distance (that caused
   * "draws at 9m behind you in crouch but doesn't look/attack").
   * forceAlert true: combat. aware true/false: from senseThreat / npc._sense.
   * Post-search: idle/wander call with forceAlert=false + aware=false → holster.
   */
  function syncNpcGunAlert(npc, dist, forceAlert, aware) {
    if (!npc || !npc.holsters || !npc.body || typeof npc.body.setGun !== 'function') return;
    var st = ensurePresenceState(npc);
    var want = false;
    var combat = npc.state === 'chasing' || npc.state === 'attacking' ||
      npc.state === 'fleeing' || npc.state === 'searching';

    // Transition frame: state already idle/wander + explicit calm request → holster
    // even if caller still passed a leftover forceAlert from the previous branch.
    if ((npc.state === 'idle' || npc.state === 'wandering') && aware === false && forceAlert !== true) {
      want = false;
      st.alert = false;
    } else if (forceAlert === true || combat) {
      want = true;
      st.alert = true;
    } else if (aware === true) {
      want = true;
      st.alert = true;
    } else if (aware === false) {
      want = false;
      st.alert = false;
    } else if (npc._sense && typeof npc._sense.aware === 'boolean') {
      want = !!npc._sense.aware;
      st.alert = want;
    } else if (dist != null) {
      // Legacy fallback only when no sense data
      if (dist == null) dist = 999;
      if (st.alert) want = dist < ALERT_OFF;
      else want = dist < ALERT_ON;
      st.alert = want;
    }
    try {
      if (npc.body.gunWanted !== want || npc.body.gunDrawn !== want) {
        npc.body.setGun(want);
      }
    } catch (e) {}
  }

  function cancelNpcPresence(npc) {
    if (!npc) return;
    try {
      if (npc.body && typeof npc.body.cancelEmote === 'function') npc.body.cancelEmote();
    } catch (e) {}
    cancelNpcWorkMime(npc);
    // Clear sit bookkeeping so shuffle/move never slides while "sitting"
    try {
      if (npc._presence) {
        npc._presence.wasSit = false;
        npc._presence.lastEmote = null;
        npc._presence.emT = 0.4 + Math.random() * 0.6;
      }
    } catch (e) {}
    // Loco color is owned by tickNpcLocoColor(context) — do not clear here
    // (chase/flee call cancelPresence every frame).
    npc._gazeYaw = 0;
    npc._gazePitch = 0;
  }

  // --- Loco color: walk / crouch_walk / sprint bursts (visual + speed) ---

  function clearNpcLocoColor(npc) {
    if (!npc) return;
    npc.isSprinting = false;
    try {
      if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
      else npc.crouched = false;
    } catch (e) { npc.crouched = false; }
    if (npc._loco) {
      npc._loco.mode = 'walk';
      npc._loco.t = 0;
    }
  }

  /**
   * Vary locomotion while calm / fleeing. Future mini-AI can set context explicitly.
   * @param {'idle'|'wander'|'flee'|'chase'|'work'|'attack'} context
   */
  function tickNpcLocoColor(npc, dt, context) {
    if (!npc || dt < 0) return;
    if (npc.state === 'dead' || npc.health <= 0) {
      clearNpcLocoColor(npc);
      return;
    }
    if (!npc._loco) npc._loco = { mode: 'walk', t: 0 };
    var L = npc._loco;
    var ctx = context || 'wander';

    if (ctx === 'idle' || ctx === 'work' || ctx === 'attack') {
      clearNpcLocoColor(npc);
      return;
    }

    if (ctx === 'flee') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      // Keep enough stamina to actually sprint away
      if (npc.stamina != null && npc.maxStamina != null && npc.stamina < 25) {
        npc.stamina = Math.min(npc.maxStamina, npc.stamina + 35);
        npc.staminaExhausted = false;
      }
      npc.isSprinting = true;
      L.mode = 'sprint';
      L.t = 1;
      return;
    }

    L.t -= dt;

    if (ctx === 'chase') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      if (L.t <= 0) {
        var sprintP = (npc.chaseSprintChance != null) ? npc.chaseSprintChance : 0.72;
        L.mode = Math.random() < sprintP ? 'sprint' : 'walk';
        L.t = 1.0 + Math.random() * 2.2;
      }
      npc.isSprinting = L.mode === 'sprint';
      if (npc.isSprinting && npc.stamina != null && npc.stamina < 8) {
        npc.stamina = Math.min(npc.maxStamina || 100, (npc.stamina || 0) + 20);
        npc.staminaExhausted = false;
      }
      return;
    }

    // wander: occasional crouch peek or sprint burst
    if (L.t <= 0) {
      var social = socialOf(npc);
      var sitB = sitBiasOf(npc);
      var pCrouch = Math.min(0.28, 0.12 * sitB);
      var pSprint = Math.min(0.3, 0.14 * (0.75 + social * 0.35));
      var r = Math.random();
      if (r < pCrouch) L.mode = 'crouch';
      else if (r < pCrouch + pSprint) L.mode = 'sprint';
      else L.mode = 'walk';
      L.t = (L.mode === 'crouch' ? 2.2 : 1.8) + Math.random() * 3.2;
    }

    if (L.mode === 'crouch') {
      npc.isSprinting = false;
      try {
        if (typeof npc.setCrouched === 'function') npc.setCrouched(true);
        else npc.crouched = true;
      } catch (e) { npc.crouched = true; }
    } else if (L.mode === 'sprint') {
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
      if (npc.stamina != null && npc.stamina < 10) {
        npc.stamina = Math.min(npc.maxStamina || 100, (npc.stamina || 0) + 18);
        npc.staminaExhausted = false;
      }
      npc.isSprinting = true;
    } else {
      npc.isSprinting = false;
      try {
        if (npc.crouched && typeof npc.setCrouched === 'function') npc.setCrouched(false);
        else npc.crouched = false;
      } catch (e) {}
    }
  }

  // --- WorkMime: callable visual verbs for future mini-AI (no resource economy) ---

  function isNpcWorkMime(npc) {
    return !!(npc && npc._workMime && npc._workMime.phase && npc._workMime.phase !== 'done');
  }

  function cancelNpcWorkMime(npc) {
    if (!npc) return;
    npc._workMime = null;
  }

  /** Nearest harvestable resource node within maxDist (xz). */
  function findNpcWorkTarget(npc, maxDist) {
    if (!npc || !npc.container) return null;
    if (typeof resourceNodes === 'undefined' || !resourceNodes || !resourceNodes.length) return null;
    var maxD = maxDist != null ? maxDist : WORK_SEEK_DIST;
    var nx = npc.container.position.x;
    var nz = npc.container.position.z;
    var best = null;
    var bestD = maxD;
    for (var i = 0; i < resourceNodes.length; i++) {
      var node = resourceNodes[i];
      if (!node || node.isHarvested || node.visible === false) continue;
      if (!node.position) continue;
      var d = Math.hypot(node.position.x - nx, node.position.z - nz);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  /**
   * Start work mime toward a node (or nearest). Returns true if started.
   * Future AI: call this when motive === WorkMime.
   */
  function startNpcWorkMime(npc, target) {
    if (!npc || !npc.body) return false;
    if (npc.state === 'dead' || npc.health <= 0) return false;
    if (presenceCombatBusy(npc)) return false;
    var node = target || findNpcWorkTarget(npc, WORK_SEEK_DIST);
    if (!node || !node.position) return false;
    if (typeof node.position.x !== 'number' || typeof node.position.z !== 'number') return false;
    try {
      if (typeof npc.body.cancelEmote === 'function') npc.body.cancelEmote();
    } catch (e) {}
    npc._workMime = {
      target: node,
      phase: 'seek',
      swingsLeft: node.isStall ? (1 + Math.floor(Math.random() * 2)) : (2 + Math.floor(Math.random() * 2)),
      didUse: false,
      swingCd: 0,
      timeout: node.isStall ? 8 : 12
    };
    return true;
  }

  /** Visual work at a world point (market stall) — no harvest node required. */
  function startNpcStallMime(npc, x, y, z) {
    if (x == null || z == null) return false;
    return startNpcWorkMime(npc, {
      isStall: true,
      position: { x: x, y: y || 0, z: z }
    });
  }

  /** Soft chance to begin WorkMime (idle/wander). Honors workCd. */
  function maybeStartNpcWorkMime(npc) {
    if (!npc || isNpcWorkMime(npc)) return false;
    if (npc.state !== 'idle' && npc.state !== 'wandering') return false;
    var st = ensurePresenceState(npc);
    if (st.workCd > 0) return false;
    // tank less worky, slim a bit more curious
    var sitB = sitBiasOf(npc);
    var chance = 0.28 / Math.max(0.6, sitB * 0.85);
    if (Math.random() > chance) {
      st.workCd = 3 + Math.random() * 4;
      return false;
    }
    if (!startNpcWorkMime(npc, null)) {
      st.workCd = 5 + Math.random() * 5;
      return false;
    }
    return true;
  }

  function workMimeGazeAt(npc, pos) {
    if (!npc || !pos || !npc.container) return;
    try {
      var nx = npc.container.position.x;
      var ny = npc.container.position.y;
      var nz = npc.container.position.z;
      var face = npc.container.rotation.y;
      var toT = Math.atan2(pos.x - nx, pos.z - nz);
      npc._gazeYaw = angDiff(face, toT);
      var eye = ny + (npc.halfHeight || 0.8) * 0.9;
      npc._gazePitch = Math.atan2((pos.y + 0.6) - eye, Math.max(0.4, Math.hypot(pos.x - nx, pos.z - nz)));
    } catch (e) {}
  }

  function workMimePlay(npc, kind) {
    if (!npc || !npc.body) return;
    try {
      if (kind === 'use') {
        if (typeof npc.body.setAction === 'function') npc.body.setAction('use');
      } else if (typeof npc.body.playSwing === 'function') {
        npc.body.playSwing({});
      } else if (typeof npc.body.setAction === 'function') {
        npc.body.setAction('swing');
      }
    } catch (e) {}
  }

  /**
   * Tick WorkMime. @returns {boolean} true if busy (caller skips normal wander).
   */
  function tickNpcWorkMime(npc, dt) {
    if (!npc || !isNpcWorkMime(npc) || dt <= 0) return false;
    var w = npc._workMime;
    var st = ensurePresenceState(npc);
    w.timeout -= dt;
    if (w.timeout <= 0) {
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN + Math.random() * (WORK_CD_MAX - WORK_CD_MIN);
      return false;
    }
    var node = w.target;
    if (!node || !node.position) {
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN * 0.5;
      return false;
    }
    // Real harvest nodes can vanish; stall proxies never do
    if (!node.isStall && (node.isHarvested || node.visible === false)) {
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN * 0.5;
      return false;
    }
    if (presenceCombatBusy(npc)) {
      cancelNpcWorkMime(npc);
      return false;
    }

    var nx = npc.container.position.x;
    var nz = npc.container.position.z;
    var dist = Math.hypot(node.position.x - nx, node.position.z - nz);
    workMimeGazeAt(npc, node.position);

    if (w.phase === 'seek') {
      if (dist > WORK_REACH) {
        try {
          if (typeof npc.moveTo === 'function') npc.moveTo(node.position);
          else if (typeof npc.faceTarget === 'function') {
            npc.faceTarget(node.position);
            npc.input.forward = -1;
          }
        } catch (e) {}
        return true;
      }
      w.phase = 'act';
      w.swingCd = 0.15;
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        if (typeof npc.faceTarget === 'function') npc.faceTarget(node.position);
      } catch (e) {}
      return true;
    }

    if (w.phase === 'act') {
      try {
        npc.input.forward = 0;
        npc.input.backward = 0;
        if (typeof npc.faceTarget === 'function') npc.faceTarget(node.position);
      } catch (e) {}
      w.swingCd -= dt;
      if (w.swingCd > 0) return true;

      if (!w.didUse) {
        w.didUse = true;
        workMimePlay(npc, 'use');
        w.swingCd = 0.45;
        return true;
      }
      if (w.swingsLeft > 0) {
        w.swingsLeft -= 1;
        workMimePlay(npc, 'swing');
        w.swingCd = 0.55 + Math.random() * 0.15;
        return true;
      }
      // done — visual only, never calls node.harvest
      w.phase = 'done';
      cancelNpcWorkMime(npc);
      st.workCd = WORK_CD_MIN + Math.random() * (WORK_CD_MAX - WORK_CD_MIN);
      st.emT = Math.max(st.emT || 0, 2 + Math.random() * 2);
      return false;
    }

    cancelNpcWorkMime(npc);
    return false;
  }

  /** Weighted calm emote; skips lastEmote; null = idle pause (no gesture). */
  function pickCalmEmote(st, dist, social, sitB) {
    var pool = [];
    function add(id, w) {
      if (w < 0.02) return;
      if (id && id === st.lastEmote) w *= 0.06;
      if (w >= 0.02) pool.push({ id: id, w: w });
    }
    if (dist < TALK_DIST) add('talk', 0.38 * social);
    add('point', 0.2 * social);
    add('cheer', 0.07 * social);
    add('emote_shrug', 0.22);
    add('emote_no', 0.12);
    if (st.sitCd <= 0) add('sit', 0.22 * sitB);
    add(null, 0.18); // stand still / look around — feels alive

    var sum = 0;
    for (var i = 0; i < pool.length; i++) sum += pool[i].w;
    if (sum <= 0) return null;
    var r = Math.random() * sum;
    for (var j = 0; j < pool.length; j++) {
      r -= pool[j].w;
      if (r <= 0) return pool[j].id;
    }
    return pool[pool.length - 1].id;
  }

  /**
   * Tick presence while calm. Call from NPC.updateAI during idle/wandering.
   * @returns {boolean} true if sit emote is holding movement
   */
  function updateNpcPresence(npc, player, dt) {
    if (!npc || !npc.body || dt <= 0) return false;
    if (npc.state === 'dead' || npc.health <= 0) return false;
    if (npc.state !== 'idle' && npc.state !== 'wandering') {
      cancelNpcPresence(npc);
      return false;
    }
    if (typeof creatorMode !== 'undefined' && creatorMode) return false;

    var st = ensurePresenceState(npc);
    var bias = npc.presenceBias != null ? npc.presenceBias : 1;
    var social = socialOf(npc);
    var sitB = sitBiasOf(npc);

    st.waveCd -= dt;
    st.emT -= dt;
    st.sitCd -= dt;
    st.workCd -= dt;

    // WorkMime owns locomotion + gaze while active (tickNpcWorkMime sets look-at node)
    if (isNpcWorkMime(npc)) return false;

    var p = player;
    var dist = 999;
    var toP = 0;
    if (p && p.container) {
      var nx = npc.container.position.x;
      var ny = npc.container.position.y;
      var nz = npc.container.position.z;
      var px = p.container.position.x;
      var py = p.container.position.y;
      var pz = p.container.position.z;
      dist = Math.hypot(px - nx, pz - nz);
      toP = Math.atan2(px - nx, pz - nz);
      var face = npc.container.rotation.y;

      // Gaze at player while calm (clamped by bodyRig feel.gaze)
      if (dist < LOOK_DIST + 6) {
        npc._gazeYaw = angDiff(face, toP);
        var eyeNpc = ny + (npc.halfHeight || 0.8) * 0.9;
        var eyePl = py + (p.halfHeight || 0.8) * 0.9;
        npc._gazePitch = Math.atan2(eyePl - eyeNpc, Math.max(0.5, dist));
      } else {
        npc._gazeYaw *= Math.max(0, 1 - dt * 2);
        npc._gazePitch *= Math.max(0, 1 - dt * 2);
      }

      // Soft body face turns the VISION CONE. For hostiles, only if already aware —
      // otherwise sneaking from behind made them slowly face you and "discover" you.
      var awareFace = !!(npc._sense && npc._sense.aware);
      if (npc.state === 'idle' && dist < LOOK_DIST && (awareFace || npc.isHostile === false)) {
        try {
          var faceAmt = dist < TALK_DIST ? 0.42 : 0.22;
          var step = Math.min(1, dt * 2.0);
          npc.container.rotation.y += angDiff(face, toP) * step * faceAmt;
        } catch (e) {}
      }
    } else {
      npc._gazeYaw = 0;
      npc._gazePitch = 0;
    }

    // Draw only if senses say aware (not distance telepathy)
    var aware = !!(npc._sense && npc._sense.aware);
    syncNpcGunAlert(npc, dist, null, aware);

    if (presenceCombatBusy(npc)) {
      try { if (npc.body.cancelEmote) npc.body.cancelEmote(); } catch (e) {}
      st.wasSit = false;
      return false;
    }

    var emoting = typeof npc.body.isEmoting === 'function' && npc.body.isEmoting();
    var poseId = typeof npc.body.getPoseId === 'function' ? npc.body.getPoseId() : null;
    var sitting = emoting && poseId === 'sit';
    var orderType = (npc.order && npc.order.type) || null;
    var hiveCivil = (orderType === 'guard' || orderType === 'patrol' || orderType === 'rest' ||
      orderType === 'work' || orderType === 'returnHome');
    // Work / haul home: no calm emotes (mime owns the beat)
    if (orderType === 'work' || orderType === 'returnHome') {
      return false;
    }

    // Sit ended → cooldown so they stand a while before sitting again
    if (st.wasSit && !sitting) {
      st.sitCd = (7 + Math.random() * 8) / Math.max(0.45, sitB);
      st.emT = Math.max(st.emT, (2 + Math.random() * 2.5) * bias);
      // Rest order: shorter stand gap so they sit again at home
      if (orderType === 'rest') st.sitCd *= 0.45;
    }
    st.wasSit = sitting;

    if (sitting) return true;
    if (emoting) return false;
    if (!gunReadyForEmote(npc)) return false;

    // H1: patrol greets same-faction ally on the ring
    if (orderType === 'patrol' && st.waveCd <= 0) {
      var ally = (typeof findNearestFactionAlly === 'function')
        ? findNearestFactionAlly(npc, 6) : null;
      if (ally && npc.body.playEmote('wave')) {
        st.lastEmote = 'wave';
        st.waveCd = (WAVE_CD * bias) / Math.max(0.5, social);
        st.emT = (3 + Math.random() * 3) * bias;
        return false;
      }
    }

    // Near greeting (player) — skip guard post; skip hostile enemies (don't delay sit)
    if (orderType !== 'guard' && dist < WAVE_DIST && st.waveCd <= 0) {
      var treatEnemy = false;
      try {
        treatEnemy = (typeof npcTreatsPlayerAsEnemy === 'function') && npcTreatsPlayerAsEnemy(npc);
      } catch (eE) {}
      if (treatEnemy && orderType === 'rest') {
        st.waveCd = 4 + Math.random() * 3;
      } else {
        var waveChance = Math.min(0.95, 0.55 + 0.35 * social);
        if (Math.random() < waveChance && npc.body.playEmote('wave')) {
          st.lastEmote = 'wave';
          st.waveCd = (WAVE_CD * bias) / Math.max(0.5, social);
          st.emT = (3 + Math.random() * 3) * bias;
        } else {
          st.waveCd = 2 + Math.random() * 3;
        }
        return false;
      }
    }

    if (st.emT <= 0) {
      var id = null;
      if (orderType === 'rest') {
        // Totem sitter: long sit; when standing, wave then sit again
        if (st.sitCd <= 0) id = 'sit';
        else if (st.waveCd <= 0 && Math.random() < 0.55) id = 'wave';
        else id = null;
      } else if (orderType === 'guard') {
        // On post: rare shrug only
        id = (Math.random() < 0.12) ? 'emote_shrug' : null;
      } else if (orderType === 'patrol') {
        // Walking the ring: no sit; rare shrug
        id = (Math.random() < 0.1) ? 'emote_shrug' : null;
      } else {
        id = pickCalmEmote(st, dist, social, sitB);
      }
      if (id === 'sit') {
        var sitDur = (5.5 + Math.random() * 5) * Math.min(1.35, 0.75 + sitB * 0.4);
        // Hard rest: sit a long stretch (indio en el piso)
        if (orderType === 'rest') sitDur = (12 + Math.random() * 10) * Math.min(1.4, 0.85 + sitB * 0.35);
        if (npc.body.playEmote('sit', { duration: sitDur })) {
          st.lastEmote = 'sit';
          st.wasSit = true;
        }
      } else if (id) {
        if (npc.body.playEmote(id)) {
          st.lastEmote = id;
          if (id === 'wave' && orderType === 'rest') st.waveCd = 8 + Math.random() * 6;
        }
      } else {
        st.lastEmote = null; // idle pause
      }
      st.emT = (3 + Math.random() * 4.5) * bias;
      if (hiveCivil) st.emT *= (orderType === 'guard' ? 1.6 : 1.15);
      if (orderType === 'rest' && !id) st.emT = (1.2 + Math.random() * 1.5) * bias;
      else if (!id) st.emT *= 0.75; // shorter gap after a pause beat
    }
    return false;
  }

  global.NPC_FLAVORS = NPC_FLAVORS;
  global.NPC_FACTIONS = NPC_FACTIONS;
  global.FACTION_SHIRT = FACTION_SHIRT;
  global.ALIGNMENT_TO_BAND = ALIGNMENT_TO_BAND;
  global.normalizeFactionBand = normalizeFactionBand;
  global.ALERT_ON = ALERT_ON;
  global.ALERT_OFF = ALERT_OFF;
  global.LOOK_DIST = LOOK_DIST;
  global.WORK_SEEK_DIST = WORK_SEEK_DIST;
  global.pickNpcFlavor = pickNpcFlavor;
  global.pickNpcFaction = pickNpcFaction;
  global.applyNpcFaction = applyNpcFaction;
  global.isFactionEnemy = isFactionEnemy;
  global.canNpcFightNpc = canNpcFightNpc;
  global.FACTION_STRATEGY = FACTION_STRATEGY;
  global.getFactionStrategy = getFactionStrategy;
  global.applyNpcFactionStrategy = applyNpcFactionStrategy;
  global.findNearestFactionAlly = findNearestFactionAlly;
  global.getPackChaseAim = getPackChaseAim;
  global.getEffectiveFleeHealthThreshold = getEffectiveFleeHealthThreshold;
  global.NPC_PERSONALITIES = NPC_PERSONALITIES;
  global.pickNpcPersonality = pickNpcPersonality;
  global.applyNpcPersonality = applyNpcPersonality;
  global.applyNpcWeaponKit = applyNpcWeaponKit;
  global.syncNpcGunAlert = syncNpcGunAlert;
  global.updateNpcPresence = updateNpcPresence;
  global.cancelNpcPresence = cancelNpcPresence;
  global.findNpcWorkTarget = findNpcWorkTarget;
  global.startNpcWorkMime = startNpcWorkMime;
  global.startNpcStallMime = startNpcStallMime;
  global.maybeStartNpcWorkMime = maybeStartNpcWorkMime;
  global.tickNpcWorkMime = tickNpcWorkMime;
  global.cancelNpcWorkMime = cancelNpcWorkMime;
  global.isNpcWorkMime = isNpcWorkMime;
  global.tickNpcLocoColor = tickNpcLocoColor;
  global.clearNpcLocoColor = clearNpcLocoColor;
})(typeof window !== 'undefined' ? window : this);

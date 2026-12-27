// engine/ai/context.js — blackboard snapshot builders.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function planarDist(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function clamp01(v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v;
  }

  /** Plaza browse runtime on npc (single bag — avoids scattered _poi* fields). */
  function ensurePlazaBrowse(npc) {
    if (!npc) return null;
    if (!npc._plaza) {
      npc._plaza = { poiId: null, lookT: 0, cd: 0, heatGiven: false };
    }
    return npc._plaza;
  }

  /**
   * Combat threat near a civilian (curiosity yields).
   * @returns {0|1}
   */
  function scanCombatThreatNear(npc, world) {
    world = world || {};
    var playerDist = world.playerDist != null ? world.playerDist : 999;
    try {
      if (typeof npcs !== 'undefined' && npcs && npc && npc.container) {
        var cx = npc.container.position.x;
        var cz = npc.container.position.z;
        for (var ti = 0; ti < npcs.length; ti++) {
          var other = npcs[ti];
          if (!other || other === npc || !(other.health > 0)) continue;
          if (!other.isHostile || other.civilian) continue;
          var st = other.state;
          if (st !== 'chasing' && st !== 'attacking' && st !== 'fleeing' && st !== 'searching') continue;
          if (!other.container) continue;
          var td = Math.hypot(other.container.position.x - cx, other.container.position.z - cz);
          if (td < 14) return 1;
        }
      }
      if (world.player && typeof npcTreatsPlayerAsEnemy === 'function' &&
          npcTreatsPlayerAsEnemy(npc) && playerDist < 12) {
        return 1;
      }
    } catch (eTh) {}
    return 0;
  }

  /**
   * Context for fauna.ambient (Motive Bible v0).
   * @param {Object} creature  AmbientCreature-like
   * @param {Object} [world]   { playerPos, ambient, nowMs }
   */
  function buildFaunaContext(creature, world) {
    world = world || {};
    var px = creature.group ? creature.group.position.x : 0;
    var pz = creature.group ? creature.group.position.z : 0;
    var p = world.playerPos || null;
    var threatDist = 9997;
    if (p) threatDist = planarDist(px, pz, p.x, p.z);

    var ambient = world.ambient != null ? world.ambient : 0.5;
    var now = world.nowMs != null ? world.nowMs : (typeof performance !== 'undefined' ? performance.now() : 0);
    var phase = creature.phase || 0;

    var nearNode = creature.nearNode || null;
    var resourceNear = 0;
    var resourceReach = 0;
    if (nearNode && nearNode.position) {
      var nd = planarDist(px, pz, nearNode.position.x, nearNode.position.z);
      if (nd < 9) resourceNear = 1;
      if (nd < 3.2) resourceReach = 1;
    }

    var size = (creature.size != null ? creature.size : (world.size != null ? world.size : 120));
    var half = Math.max(8, size / 2);
    var edge = Math.max(0, Math.min(half - Math.abs(px), half - Math.abs(pz))) / half;

    return {
      profile: 'fauna.ambient',
      threatDist: threatDist,
      threatClose: threatDist < 4.2 ? 1 : 0,
      threatMid: (threatDist >= 5 && threatDist <= 18) ? 1 : 0,
      alone: threatDist > 14 ? 1 : 0,
      resourceNear: resourceNear,
      resourceReach: resourceReach,
      ambient: ambient,
      bright: ambient > 0.42 ? 1 : 0,
      dark: ambient < 0.24 ? 1 : 0,
      restPulse: Math.sin(now * 0.00013 + phase) > 0.35 ? 1 : 0,
      edge: edge,
      playerPos: p,
      pos: { x: px, z: pz }
    };
  }

  /**
   * Context for npc.lab (Combat Lab sparring).
   * @param {Object} npc
   * @param {Object} world  { player, collidables, focus, focusDist, sense }
   */
  function buildNpcLabContext(npc, world) {
    world = world || {};
    var maxH = npc.maxHealth || 100;
    var hpFrac = maxH > 0 ? (npc.health || 0) / maxH : 0;
    var fleeT = 0.25;
    try {
      if (typeof getEffectiveFleeHealthThreshold === 'function') {
        fleeT = getEffectiveFleeHealthThreshold(npc);
      } else if (npc.fleeHealthThreshold != null) {
        fleeT = npc.fleeHealthThreshold;
      }
    } catch (e) {}

    var focus = world.focus || null;
    var focusDist = world.focusDist != null ? world.focusDist : 999;
    var detection = npc.detectionRange != null ? npc.detectionRange : 22;
    var strikeReach = npc.attackRange || 1.4;
    try {
      if (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat() &&
          typeof npc.getFistsStats === 'function') {
        var fs = npc.getFistsStats();
        if (fs && fs.reach) strikeReach = fs.reach;
      }
    } catch (e2) {}

    var inDetect = focusDist < detection;
    // Lab sparring: distance gate only (no LOS required)
    var aware = inDetect;

    return {
      profile: 'npc.lab',
      hpFrac: hpFrac,
      fleeThreshold: fleeT,
      focusDist: focusDist,
      focusKind: focus && focus.kind ? focus.kind : null,
      detectionRange: detection,
      strikeReach: strikeReach,
      inDetect: inDetect ? 1 : 0,
      inStrike: focusDist <= strikeReach * 1.05 ? 1 : 0,
      outOfStrike: focusDist > strikeReach * 1.12 ? 1 : 0,
      aware: aware ? 1 : 0,
      fists: (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat()) ? 1 : 0
    };
  }

  /**
   * Context for npc.hostile (playground / lone enemies).
   */
  function buildNpcHostileContext(npc, world) {
    world = world || {};
    var base = buildNpcLabContext(npc, world);
    var sense = world.sense || {};
    var focus = world.focus || null;
    var focusKind = focus && focus.kind ? focus.kind : null;
    var baseFocus = focusKind === 'base' || focusKind === 'anchor';
    var enemyPlayer = true;
    if (focusKind === 'player') {
      try {
        if (typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(npc)) {
          enemyPlayer = false;
        }
      } catch (e) {}
    }
    var aware = !!sense.aware;
    if (baseFocus) aware = true;
    if (focusKind === 'npc' && base.inDetect) aware = true;
    if (focusKind === 'player' && !enemyPlayer) aware = false;

    var hasLastKnown = !!(npc.lastKnownPlayerPos && (npc._lastKnownT || 0) > 0);

    base.profile = 'npc.hostile';
    base.aware = aware ? 1 : 0;
    base.seen = sense.seen ? 1 : 0;
    base.hasLos = sense.hasLos ? 1 : 0;
    base.hasLastKnown = hasLastKnown ? 1 : 0;
    base.baseFocus = baseFocus ? 1 : 0;
    base.enemyPlayer = enemyPlayer ? 1 : 0;
    base.inDetect = (base.focusDist < base.detectionRange) ? 1 : 0;
    return base;
  }

  /**
   * Context for npc.hive tentacles (Duty from FactionBrain order).
   */
  function buildNpcHiveContext(npc, world) {
    world = world || {};
    var base = buildNpcHostileContext(npc, world);
    var order = npc.order || null;
    var orderType = order && order.type ? order.type : null;
    var mayFight = false;
    try {
      if (typeof hiveTentacleMayFight === 'function') mayFight = !!hiveTentacleMayFight(npc);
      else mayFight = orderType === 'hunt';
    } catch (e) {}
    var woundedHome = false;
    try {
      if (typeof hiveShouldReturnHomeWounded === 'function') {
        woundedHome = !!hiveShouldReturnHomeWounded(npc);
      }
    } catch (e2) {}
    var inGrace = false;
    try {
      if (typeof hiveInSpawnGrace === 'function') inGrace = !!hiveInSpawnGrace(npc);
    } catch (e3) {}
    var engageR = (typeof HIVE_ENGAGE_R === 'number') ? HIVE_ENGAGE_R : 7;
    var punchR = (npc.attackRange || 1.5) * 1.25;
    var reportR = woundedHome ? punchR : engageR;
    var threatInEngage = !!(base.focusDist < Math.max(reportR, engageR * 1.4) &&
      (base.aware || base.seen || base.focusKind === 'npc' || base.baseFocus));

    base.profile = 'npc.hive';
    base.orderType = orderType;
    base.mayFight = mayFight && !inGrace ? 1 : 0;
    base.woundedHome = woundedHome ? 1 : 0;
    base.inGrace = inGrace ? 1 : 0;
    base.engageR = engageR;
    base.reportR = reportR;
    base.threatInEngage = threatInEngage ? 1 : 0;
    base.hasDutyOrder = (orderType && orderType !== 'idle' && orderType !== 'combat') ? 1 : 0;
    return base;
  }

  /**
   * Context for npc.civilian (Social / Rest / WorkMime).
   */
  function buildNpcCivilianContext(npc, world) {
    world = world || {};
    var playerDist = world.playerDist != null ? world.playerDist : 999;
    var socialBias = npc.socialBias != null ? npc.socialBias : 1;
    var sitBias = npc.sitBias != null ? npc.sitBias : 1;
    var curiosityBias = npc.curiosityBias != null ? npc.curiosityBias : 1;
    var talkDist = 14;
    var lookDist = 12;
    var waveDist = 4;
    var nearPlayer = playerDist < lookDist ? 1 : 0;
    var talkClose = playerDist < talkDist ? 1 : 0;
    var waveClose = playerDist < waveDist ? 1 : 0;

    var workReady = 0;
    var resourceNear = 0;
    try {
      if (typeof isNpcWorkMime === 'function' && isNpcWorkMime(npc)) workReady = 1;
      else if (npc._presence && !(npc._presence.workCd > 0)) {
        // soft: resource within seek range
        if (typeof resourceNodes !== 'undefined' && resourceNodes && npc.container) {
          var px = npc.container.position.x;
          var pz = npc.container.position.z;
          for (var i = 0; i < resourceNodes.length; i++) {
            var n = resourceNodes[i];
            if (!n || !n.visible || n.isHarvested || !n.position) continue;
            if (Math.hypot(n.position.x - px, n.position.z - pz) < 10) {
              resourceNear = 1;
              break;
            }
          }
        }
        if (resourceNear) workReady = 1;
      }
    } catch (e) {}

    var alone = playerDist > 16 ? 1 : 0;
    var restPulse = 0;
    try {
      var t = world.nowMs != null ? world.nowMs : (typeof performance !== 'undefined' ? performance.now() : 0);
      var phase = npc._civPhase != null ? npc._civPhase : (npc._civPhase = Math.random() * Math.PI * 2);
      restPulse = Math.sin(t * 0.00011 + phase) > 0.25 ? 1 : 0;
    } catch (e2) {}

    var plaza = ensurePlazaBrowse(npc);
    // Map symbols: prefer hot plaza POI (flock), else nearest
    var poiId = null;
    var poiDist = 999;
    var poiHot = 0;
    var poiNear = 0;
    var poiBrowse = 0;
    var poiPos = null;
    var poiKind = null;
    try {
      if (FPSAI.pois && typeof FPSAI.pois.pickForNpc === 'function') {
        var onCd = plaza && plaza.cd > 0;
        if (!onCd) {
          var picked = FPSAI.pois.pickForNpc(npc, {
            kinds: (FPSAI.pois.PLAZA_KINDS || ['market', 'sign', 'door']),
            range: 42
          });
          if (picked && picked.poi) {
            poiId = picked.poi.id;
            poiDist = picked.dist;
            poiHot = picked.hot ? 1 : 0;
            poiKind = picked.poi.kind || 'market';
            poiPos = { x: picked.poi.x, y: picked.poi.y || 0, z: picked.poi.z };
            var browseR = picked.poi.browseRange != null ? picked.poi.browseRange : 2.2;
            poiNear = poiDist < 22 ? 1 : 0;
            poiBrowse = poiDist <= browseR * 1.15 ? 1 : 0;
          }
        }
      }
    } catch (ePoi) {}

    var threatNear = scanCombatThreatNear(npc, {
      player: world.player,
      playerDist: playerDist
    });

    // Curiosity: approach interesting POI; hot POI boosts flock
    var curiosityRaw = 0;
    if (!threatNear && poiId && poiNear) {
      var prox = clamp01(1 - poiDist / 22);
      curiosityRaw = clamp01(
        (0.35 + prox * 0.45 + poiHot * 0.35) * curiosityBias
      );
      if (plaza && plaza.poiId === poiId && (plaza.lookT > 0 || poiBrowse)) {
        curiosityRaw = Math.max(curiosityRaw, 0.72);
      }
    }

    return {
      profile: 'npc.civilian',
      playerDist: playerDist,
      nearPlayer: nearPlayer,
      talkClose: talkClose,
      waveClose: waveClose,
      socialBias: socialBias,
      sitBias: sitBias,
      curiosityBias: curiosityBias,
      workReady: workReady,
      resourceNear: resourceNear,
      alone: alone,
      restPulse: restPulse,
      threatNear: threatNear,
      poiId: poiId,
      poiDist: poiDist,
      poiHot: poiHot,
      poiNear: poiNear,
      poiBrowse: poiBrowse,
      poiPos: poiPos,
      poiKind: poiKind,
      socialRaw: nearPlayer ? Math.min(1, (socialBias * (waveClose ? 1 : talkClose ? 0.75 : 0.45))) : 0,
      restRaw: (sitBias * 0.55) * (alone || restPulse ? 1 : 0.35),
      curiosityRaw: curiosityRaw
    };
  }

  FPSAI.context = {
    buildFaunaContext: buildFaunaContext,
    buildNpcLabContext: buildNpcLabContext,
    buildNpcHostileContext: buildNpcHostileContext,
    buildNpcHiveContext: buildNpcHiveContext,
    buildNpcCivilianContext: buildNpcCivilianContext,
    ensurePlazaBrowse: ensurePlazaBrowse,
    scanCombatThreatNear: scanCombatThreatNear,
    planarDist: planarDist
  };
})(typeof window !== 'undefined' ? window : this);

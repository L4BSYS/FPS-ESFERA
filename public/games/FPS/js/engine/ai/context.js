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
   * Short reposition wander (civilian): walk to a nearby point, then hold.
   * Not endless SoftBrain drive.
   */
  function ensurePlazaWander(npc) {
    if (!npc) return null;
    if (!npc._plazaWander) {
      npc._plazaWander = { tx: null, tz: null, holdT: 0, cd: 0 };
    }
    return npc._plazaWander;
  }

  /**
   * Nearest other plaza townie (civilian, not hive tentacle) for gesture Emote.
   * Paso G: prefers FPSAI.perception.scanPeerNear.
   * @returns {{ peer: object, dist: number, pos: {x,y,z} }|null}
   */
  function scanCivilianPeerNear(npc, opts) {
    try {
      if (FPSAI.perception && typeof FPSAI.perception.scanPeerNear === 'function') {
        return FPSAI.perception.scanPeerNear(npc, opts);
      }
    } catch (eP) {}
    opts = opts || {};
    var range = opts.range != null ? opts.range : 6.5;
    if (!npc || !npc.container) return null;
    if (typeof npcs === 'undefined' || !npcs) return null;
    var cx = npc.container.position.x;
    var cz = npc.container.position.z;
    var best = null;
    var bestD = range;
    try {
      for (var i = 0; i < npcs.length; i++) {
        var other = npcs[i];
        if (!other || other === npc || !(other.health > 0)) continue;
        if (other.state === 'dead') continue;
        if (!other.civilian && other.isHostile !== false) continue;
        if (other.factionAnchorId != null) continue;
        if (!other.container) continue;
        var d = Math.hypot(other.container.position.x - cx, other.container.position.z - cz);
        if (d < bestD) {
          bestD = d;
          best = other;
        }
      }
    } catch (e) {}
    if (!best) return null;
    return {
      peer: best,
      dist: bestD,
      pos: {
        x: best.container.position.x,
        y: best.container.position.y,
        z: best.container.position.z
      }
    };
  }

  /**
   * Combat threat near a civilian (curiosity yields).
   * Paso G / B: FPSAI.perception → FPSAI.alert.scanThreat.
   * @returns {0|1}
   */
  function scanCombatThreatNear(npc, world) {
    try {
      if (FPSAI.perception && typeof FPSAI.perception.scanThreat === 'function') {
        var hitP = FPSAI.perception.scanThreat(npc, world);
        return hitP && hitP.near ? 1 : 0;
      }
      if (FPSAI.alert && typeof FPSAI.alert.scanThreat === 'function') {
        var hit = FPSAI.alert.scanThreat(npc, world);
        return hit && hit.near ? 1 : 0;
      }
    } catch (eA) {}
    world = world || {};
    var playerDist = world.playerDist != null ? world.playerDist : 999;
    try {
      if (typeof npcs !== 'undefined' && npcs && npc && npc.container) {
        var cx = npc.container.position.x;
        var cz = npc.container.position.z;
        for (var ti = 0; ti < npcs.length; ti++) {
          var other = npcs[ti];
          if (!other || other === npc || !(other.health > 0)) continue;
          var fighter = other.isHostile === true || other.factionAnchorId != null;
          if (!fighter) continue;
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
    var fistsOn = false;
    try {
      fistsOn = typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat();
      if (fistsOn && typeof npc.getFistsStats === 'function') {
        var fs = npc.getFistsStats();
        if (fs && fs.reach) strikeReach = fs.reach;
      }
    } catch (e2) {}

    var inDetect = focusDist < detection;
    // Lab sparring: distance gate only (no LOS required)
    var aware = inDetect;

    // SoftBrain ranged debug / engage: Armas tick → labWeapons + mag finito.
    var armed = !!(npc.labWeapons && npc.canRanged !== false && (npc.rangedRange || 0) > 0 && !fistsOn);
    var magLeft = (typeof npc.magazine === 'number') ? npc.magazine : (armed ? 12 : 0);
    var canShoot = !!(armed && magLeft > 0);
    var gunRange = npc.rangedRange || 18;
    var gunOk = !npc.holsters || !!(npc.body && npc.body.gunDrawn);
    var inGunRange = !!(canShoot && focusDist <= gunRange);
    var focusKind = focus && focus.kind ? focus.kind : null;
    var baseFocus = focusKind === 'base' || focusKind === 'anchor';
    if (baseFocus) aware = true;

    return {
      profile: 'npc.lab',
      hpFrac: hpFrac,
      fleeThreshold: fleeT,
      focusDist: focusDist,
      focusKind: focusKind,
      detectionRange: detection,
      strikeReach: strikeReach,
      inDetect: inDetect ? 1 : 0,
      inStrike: focusDist <= strikeReach * 1.05 ? 1 : 0,
      outOfStrike: focusDist > strikeReach * 1.12 ? 1 : 0,
      aware: aware ? 1 : 0,
      fists: fistsOn ? 1 : 0,
      armed: armed ? 1 : 0,
      canShoot: canShoot ? 1 : 0,
      magLeft: magLeft,
      gunRange: gunRange,
      gunOk: gunOk ? 1 : 0,
      inGunRange: inGunRange ? 1 : 0,
      baseFocus: baseFocus ? 1 : 0
    };
  }

  /**
   * Context for npc.hostile (playground / lone enemies).
   */
  function buildNpcHostileContext(npc, world) {
    world = world || {};
    var base = buildNpcLabContext(npc, world);
    var sense = world.sense || {};
    // Paso G: optional perception overlay (home + sense bag)
    var perc = null;
    try {
      if (FPSAI.perception && typeof FPSAI.perception.sample === 'function') {
        perc = FPSAI.perception.sample(npc, {
          player: world.player,
          playerDist: world.focusDist,
          sense: world.sense,
          skipPoi: true,
          skipPeer: true
        });
        if (perc && perc.sense && perc.sense.raw) sense = perc.sense.raw;
      }
    } catch (ePerc) {}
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
    if (perc) {
      base.home = perc.home;
      base.homeEdge = perc.homeEdge;
    }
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
   * Paso G: world snapshot via FPSAI.perception.sample (sense/home/threat/poi/peer).
   */
  function buildNpcCivilianContext(npc, world) {
    world = world || {};
    var plaza = ensurePlazaBrowse(npc);
    var perc = null;
    try {
      if (FPSAI.perception && typeof FPSAI.perception.sample === 'function') {
        perc = FPSAI.perception.sample(npc, world);
      }
    } catch (ePerc) { perc = null; }

    var playerDist = perc && perc.playerDist != null
      ? perc.playerDist
      : (world.playerDist != null ? world.playerDist : 999);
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
    var stallNear = 0;
    var stallPos = null;
    try {
      if (typeof isNpcWorkMime === 'function' && isNpcWorkMime(npc)) workReady = 1;
      else if (!(npc._presence && npc._presence.workCd > 0)) {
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
        if (!resourceNear && FPSAI.pois && typeof FPSAI.pois.list === 'function' && npc.container) {
          var mx = npc.container.position.x;
          var mz = npc.container.position.z;
          var markets = FPSAI.pois.list('market') || [];
          for (var mi = 0; mi < markets.length; mi++) {
            var mp = markets[mi];
            if (!mp) continue;
            var md = Math.hypot((mp.x || 0) - mx, (mp.z || 0) - mz);
            if (md < 9) {
              stallNear = 1;
              stallPos = { x: mp.x, y: mp.y || 0, z: mp.z };
              break;
            }
          }
        }
        if (resourceNear || stallNear) workReady = 1;
      }
    } catch (e) {}

    var alone = playerDist > 16 ? 1 : 0;
    var restPulse = 0;
    try {
      var t = perc && perc.nowMs != null
        ? perc.nowMs
        : (world.nowMs != null ? world.nowMs : (typeof performance !== 'undefined' ? performance.now() : 0));
      var phase = npc._civPhase != null ? npc._civPhase : (npc._civPhase = Math.random() * Math.PI * 2);
      restPulse = Math.sin(t * 0.00011 + phase) > 0.25 ? 1 : 0;
    } catch (e2) {}

    var poiId = null;
    var poiDist = 999;
    var poiHot = 0;
    var poiNear = 0;
    var poiBrowse = 0;
    var poiPos = null;
    var poiKind = null;
    if (perc && perc.poi) {
      poiId = perc.poi.id;
      poiDist = perc.poi.dist;
      poiHot = perc.poi.hot ? 1 : 0;
      poiNear = perc.poi.near ? 1 : 0;
      poiBrowse = perc.poi.browse ? 1 : 0;
      poiPos = perc.poi.pos;
      poiKind = perc.poi.kind;
    }

    var threatNear = perc ? (perc.threatNear ? 1 : 0) : 0;
    var threatPos = perc ? perc.threatPos : null;
    if (!perc) {
      try {
        threatNear = scanCombatThreatNear(npc, {
          player: world.player,
          playerDist: playerDist
        });
      } catch (eTh) {}
    }

    var peerNear = 0;
    var peerWaveClose = 0;
    var peerDist = 999;
    var peerPos = null;
    var peerId = null;
    var peerCd = 0;
    try {
      if (!npc._civSocial) npc._civSocial = { peerCd: 0, peerId: null };
      peerCd = npc._civSocial.peerCd || 0;
      if (peerCd <= 0 && !threatNear) {
        var peerHit = (perc && perc.peer) ? perc.peer : scanCivilianPeerNear(npc, { range: 6.5 });
        if (peerHit) {
          peerDist = peerHit.dist;
          peerPos = peerHit.pos;
          peerId = peerHit.id != null
            ? peerHit.id
            : (peerHit.peer && (peerHit.peer.eid != null ? peerHit.peer.eid : peerHit.peer.id));
          peerNear = peerDist < 6.5 ? 1 : 0;
          peerWaveClose = peerDist < 5.0 ? 1 : 0;
        }
      }
    } catch (ePeer) {}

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

    var socialRaw = 0;
    if (nearPlayer) {
      socialRaw = Math.min(1, socialBias * (waveClose ? 1 : talkClose ? 0.75 : 0.45));
    }
    if (peerWaveClose) {
      socialRaw = Math.max(socialRaw, Math.min(1, socialBias * 0.9));
    } else if (peerNear) {
      socialRaw = Math.max(socialRaw, Math.min(1, socialBias * 0.55));
    }

    return {
      profile: 'npc.civilian',
      playerDist: playerDist,
      nearPlayer: nearPlayer,
      talkClose: talkClose,
      waveClose: waveClose,
      peerNear: peerNear,
      peerWaveClose: peerWaveClose,
      peerDist: peerDist,
      peerPos: peerPos,
      peerId: peerId,
      peerCd: peerCd,
      socialBias: socialBias,
      sitBias: sitBias,
      curiosityBias: curiosityBias,
      workReady: workReady,
      resourceNear: resourceNear,
      stallNear: stallNear,
      stallPos: stallPos,
      alone: alone && !peerNear ? 1 : 0,
      restPulse: restPulse,
      lingerSit: !!(plaza && plaza.lingerSit),
      threatNear: threatNear,
      threatPos: threatPos,
      home: perc ? perc.home : null,
      homeEdge: perc ? perc.homeEdge : null,
      sense: perc ? perc.sense : null,
      poiId: poiId,
      poiDist: poiDist,
      poiHot: poiHot,
      poiNear: poiNear,
      poiBrowse: poiBrowse,
      poiPos: poiPos,
      poiKind: poiKind,
      socialRaw: socialRaw,
      restRaw: clamp01(
        (sitBias * 0.55) * (alone || restPulse ? 1 : 0.35) +
        ((plaza && plaza.lingerSit) ? 0.45 * sitBias : 0)
      ),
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
    ensurePlazaWander: ensurePlazaWander,
    scanCivilianPeerNear: scanCivilianPeerNear,
    scanCombatThreatNear: scanCombatThreatNear,
    planarDist: planarDist
  };
})(typeof window !== 'undefined' ? window : this);

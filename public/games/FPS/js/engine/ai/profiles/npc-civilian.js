// engine/ai/profiles/npc-civilian.js — Social / Rest / WorkMime for allies & townies.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function isHiveTentacle(npc) {
    try {
      if (typeof npcIsHiveTentacle === 'function') return !!npcIsHiveTentacle(npc);
    } catch (e) {}
    return !!(npc && npc.factionAnchorId != null);
  }

  function isAlliedToPlayer(npc) {
    try {
      if (typeof npcTreatsPlayerAsEnemy === 'function') {
        return !npcTreatsPlayerAsEnemy(npc);
      }
    } catch (e) {}
    // No faction helper: explicit civilian flag only
    return npc && npc.isHostile === false;
  }

  /**
   * Mark NPC as a non-combat townie (Social/Rest profile).
   */
  function makeNpcCivilian(npc, opts) {
    opts = opts || {};
    if (!npc) return npc;
    npc.isHostile = false;
    npc.civilian = true;
    npc.baseHunt = null;
    if (npc.curiosityBias == null) {
      npc.curiosityBias = opts.curiosityBias != null
        ? opts.curiosityBias
        : (0.7 + Math.random() * 0.7);
    }
    try {
      if (opts.unarmed !== false && typeof applyNpcWeaponKit === 'function') {
        applyNpcWeaponKit(npc, 'unarmed');
      }
    } catch (e) {}
    try {
      npc.canRanged = false;
      npc.rangedRange = 0;
    } catch (e2) {}
    if (opts.homeX != null && opts.homeZ != null) {
      attachPlazaHome(npc, opts.homeX, opts.homeZ, opts.homeRadius);
    }
    return npc;
  }

  /**
   * Soft plaza home for capital townies (Paso A: writes unified _home).
   * Origin = hub/gov door when known, else market. Generous radius.
   */
  function defaultPlazaHomeRadius() {
    try {
      if (typeof hiveArenaHalf === 'function') {
        return Math.max(28, Math.min(42, hiveArenaHalf() * 0.78));
      }
    } catch (e) {}
    return 36;
  }

  function attachPlazaHome(npc, x, z, radius) {
    if (!npc) return null;
    var r = radius != null ? radius : defaultPlazaHomeRadius();
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.attachHome === 'function') {
        return FPSAI.softBrain.attachHome(npc, {
          x: x || 0,
          z: z || 0,
          radius: r,
          kind: 'plaza',
          refId: null
        });
      }
    } catch (e) {}
    // Fallback if softBrain missing
    var home = { x: x || 0, z: z || 0, radius: r, kind: 'plaza', refId: null };
    npc._home = home;
    npc._plazaHome = home;
    return home;
  }

  /** 0 = at/past rim, 1 = plenty of room inside home. */
  function plazaHomeEdge(npc) {
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.homeEdge === 'function') {
        return FPSAI.softBrain.homeEdge(npc);
      }
    } catch (e) {}
    var home = (FPSAI.softBrain && FPSAI.softBrain.getHome)
      ? FPSAI.softBrain.getHome(npc)
      : (npc && (npc._home || npc._plazaHome));
    if (!home || !npc.container) return 1;
    var dx = npc.container.position.x - home.x;
    var dz = npc.container.position.z - home.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var r = home.radius || 36;
    if (r <= 1) return 0;
    var room = (r - d) / r;
    if (room <= 0) return 0;
    if (room >= 1) return 1;
    return room;
  }

  function usesNpcCivilianProfile(npc) {
    if (!npc) return false;
    if (npc.labEnemy) return false;
    if (isHiveTentacle(npc)) return false;
    var allied = false;
    try { allied = isAlliedToPlayer(npc); } catch (e) {}
    var explicit = npc.isHostile === false || npc.civilian === true;
    if (!(explicit || allied)) return false;
    // If still hostile-tagged but allied (same faction capital), treat as civilian
    return !!(FPSAI.profiles && FPSAI.profiles.npcCivilian &&
      FPSAI.intentions && FPSAI.intentions.decideNpcCivilian &&
      FPSAI.actions && FPSAI.actions.npc && FPSAI.actions.npc.runNpcCivilianIntention);
  }

  function syncLoco(npc, loco) {
    try {
      if (typeof tickNpcLocoColor === 'function') tickNpcLocoColor(npc, 0, loco || 'idle');
    } catch (e) {}
  }

  function stepNpcCivilian(npc, delta, world) {
    if (!usesNpcCivilianProfile(npc)) return false;
    if (!world || !world.player) return false;
    if (npc.state === 'dead' || npc._deadCounted || !(npc.health > 0)) return false;

    var player = world.player;
    var collidables = world.collidables || [];
    var playerDist = 999;
    try {
      if (player.container && npc.container) {
        playerDist = typeof npc.container.position.distanceTo === 'function'
          ? npc.container.position.distanceTo(player.container.position)
          : Math.hypot(
            npc.container.position.x - player.container.position.x,
            npc.container.position.z - player.container.position.z
          );
      }
    } catch (e) {}

    var decideWorld = {
      player: player,
      collidables: collidables,
      playerDist: playerDist,
      nowMs: (typeof performance !== 'undefined') ? performance.now() : 0
    };

    // Per-NPC plaza browse cooldown (heat ticks once per frame in loop)
    try {
      if (FPSAI.context && FPSAI.context.ensurePlazaBrowse) {
        var pl = FPSAI.context.ensurePlazaBrowse(npc);
        if (pl.cd > 0) pl.cd -= delta || 0;
      }
    } catch (eCd) {}
    // Peer-gesture cooldown
    try {
      if (npc._civSocial && npc._civSocial.peerCd > 0) {
        npc._civSocial.peerCd -= delta || 0;
      }
    } catch (ePeerCd) {}
    // Wander hold/cd tick only while not actively walking a leg (runner owns hold)
    try {
      if (FPSAI.context && FPSAI.context.ensurePlazaWander) {
        FPSAI.context.ensurePlazaWander(npc);
      }
    } catch (eW) {}

    npc._aiTickAcc = (npc._aiTickAcc || 0) + (delta || 0);
    var due = npc._aiTickAcc >= 0.2 || !npc._aiDecision;
    var decision = npc._aiDecision;
    if (due) {
      npc._aiTickAcc = 0;
      if (npc.curiosityBias == null) npc.curiosityBias = 0.7 + Math.random() * 0.7;
      decision = FPSAI.intentions.decideNpcCivilian(npc, decideWorld, {});
      npc._aiDecision = decision;
      try {
        if (FPSAI.softBrain && FPSAI.softBrain.sampleFaunaSteer) {
          var edge = plazaHomeEdge(npc);
          FPSAI.softBrain.sampleFaunaSteer(npc, { edge: edge }, { blend: 0.3 });
          if (FPSAI.softBrain.syncBrainOutFromSteer) {
            FPSAI.softBrain.syncBrainOutFromSteer(npc);
          }
        }
      } catch (e2) {}
      if (FPSAI.feedback && FPSAI.feedback.attachAiDebug) {
        FPSAI.feedback.attachAiDebug(npc, decision, npc.state);
      }
    }
    if (!decision) return false;

    var ctx = FPSAI.context.buildNpcCivilianContext(npc, decideWorld);
    decision.context = ctx;
    var intention = decision.intention;

    // Sticky WorkMime while active (unless browsing / threat)
    try {
      if (intention !== 'BrowsePoi' && !ctx.threatNear &&
          typeof isNpcWorkMime === 'function' && isNpcWorkMime(npc)) {
        intention = 'Work';
      }
    } catch (e3) {}

    // Mid-step threat → shared Alert (Paso B)
    if (ctx.threatNear && intention !== 'Alert') {
      intention = 'Alert';
    }
    try {
      if (FPSAI.alert && FPSAI.alert.isAlerting(npc) && !ctx.threatNear) {
        // Finish active alert step even if threat cleared this tick
        if (intention === 'Wander' || intention === 'BrowsePoi') intention = 'Alert';
      }
    } catch (eAl) {}

    // Outside SoftBrain home: drop browse/work and walk back (soft leash)
    try {
      var hasHome = !!(npc._home || npc._plazaHome);
      if (hasHome && plazaHomeEdge(npc) < 0.12 &&
          intention !== 'Emote' && intention !== 'Sit') {
        intention = 'Wander';
      }
    } catch (eHome) {}

    var ok = FPSAI.actions.npc.runNpcCivilianIntention(npc, intention, {
      player: player,
      collidables: collidables,
      context: ctx
    }, delta);

    var loco = 'wander';
    if (intention === 'Alert') loco = 'flee';
    else if (intention === 'Work') loco = 'work';
    else if (intention === 'Sit' || intention === 'Emote') loco = 'idle';
    else if (intention === 'BrowsePoi' && npc._plaza && npc._plaza.lookT > 0) loco = 'idle';
    syncLoco(npc, loco);

    try {
      if (typeof syncNpcGunAlert === 'function') {
        syncNpcGunAlert(npc, playerDist, false, false);
      }
    } catch (e4) {}

    npc.baseHunt = null;
    npc._aiIntention = intention;
    return !!ok;
  }

  /**
   * Spawn 2–3 plaza townies near a market (no hive anchor) so BrowsePoi is visible.
   * @param {THREE.Object3D} marketGroup
   * @param {Object} [opts]  { faction, count }
   */
  function spawnPlazaTowniesNearMarket(marketGroup, opts) {
    opts = opts || {};
    if (!marketGroup || typeof spawnRobot !== 'function') return [];
    if (typeof THREE === 'undefined') return [];
    var count = opts.count != null ? opts.count : 3;
    if (count < 1) return [];
    if (count > 4) count = 4;
    var faction = opts.faction || (marketGroup.userData && marketGroup.userData.factionKey) || null;
    // Hub passes product keys (peronia|…); NPC shirts use red|blue|yellow bands
    try {
      if (faction && typeof pickNpcFaction === 'function') {
        faction = pickNpcFaction(faction);
      }
    } catch (eMap) {}
    var base = null;
    try {
      if (FPSAI.pois && typeof FPSAI.pois.worldPosFromMarket === 'function') {
        base = FPSAI.pois.worldPosFromMarket(marketGroup);
      }
    } catch (e) {}
    if (!base && marketGroup.position) {
      base = { x: marketGroup.position.x, y: 0, z: marketGroup.position.z };
    }
    if (!base) return [];

    // Plaza home: prefer hub/gov door origin (generous leash), else market
    var homeX = opts.homeX != null ? opts.homeX : base.x;
    var homeZ = opts.homeZ != null ? opts.homeZ : base.z;
    var homeRadius = opts.homeRadius != null ? opts.homeRadius : defaultPlazaHomeRadius();

    var out = [];
    var flavors = ['slim', 'normie', 'normie_blue', 'tank'];
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + 0.4;
      // Tight ring so peer gestures can fire before they wander apart
      var rad = 2.8 + (i % 2) * 0.7;
      var x = base.x + Math.cos(ang) * rad;
      var z = base.z + Math.sin(ang) * rad;
      var npc = null;
      try {
        npc = spawnRobot(new THREE.Vector3(x, 0, z), {
          faction: faction,
          civilian: true,
          isHostile: false,
          flavorId: flavors[i % flavors.length],
          curiosityBias: i === 0 ? 1.4 : (0.75 + Math.random() * 0.5)
        });
      } catch (eSp) { npc = null; }
      if (!npc) continue;
      try {
        makeNpcCivilian(npc, {
          curiosityBias: npc.curiosityBias,
          homeX: homeX,
          homeZ: homeZ,
          homeRadius: homeRadius
        });
      } catch (eCiv) {}
      // Ensure not a hive tentacle
      try {
        npc.factionAnchorId = null;
        npc.zoneSpawnId = null;
        npc.isHostile = false;
        npc.civilian = true;
        if (faction && typeof applyNpcFaction === 'function') applyNpcFaction(npc, faction);
        else if (faction) npc.faction = faction;
        attachPlazaHome(npc, homeX, homeZ, homeRadius);
      } catch (eClr) {}
      out.push(npc);
    }
    return out;
  }

  /**
   * After capital hub place: spawn same-faction townies at the market mesh.
   * Called from quadrant-host (not dialog).
   */
  function onCapitalHubPlaced(placed, opts) {
    opts = opts || {};
    if (!placed || !placed.props) return [];
    var faction = opts.faction || placed.faction || null;
    var market = null;
    for (var i = 0; i < placed.props.length; i++) {
      var ref = placed.props[i];
      var mesh = ref && ref.mesh;
      if (!mesh || !mesh.userData) continue;
      if (mesh.userData.urbanMarket || mesh.userData.kind === 'urbanMarket') {
        market = mesh;
        break;
      }
    }
    if (!market) return [];
    // Idempotent: skip if plaza townies already exist for this hub market
    try {
      if (market.userData && market.userData._plazaTowniesSpawned) return [];
      if (typeof npcs !== 'undefined' && npcs) {
        var existing = 0;
        for (var n = 0; n < npcs.length; n++) {
          if (npcs[n] && npcs[n].civilian && npcs[n].health > 0 && !npcs[n].factionAnchorId) existing++;
        }
        if (existing >= 2) {
          market.userData._plazaTowniesSpawned = true;
          return [];
        }
      }
    } catch (eIdem) {}
    var homeX = null;
    var homeZ = null;
    try {
      if (placed.hubOrigin) {
        homeX = placed.hubOrigin.x;
        homeZ = placed.hubOrigin.z;
      }
    } catch (eHub) {}
    var spawned = spawnPlazaTowniesNearMarket(market, {
      faction: faction,
      count: opts.count != null ? opts.count : 3,
      homeX: homeX,
      homeZ: homeZ
    });
    try { market.userData._plazaTowniesSpawned = true; } catch (eMark) {}
    return spawned;
  }

  FPSAI.profiles = FPSAI.profiles || {};
  FPSAI.profiles.npcCivilian = {
    id: 'npc.civilian',
    step: stepNpcCivilian,
    uses: usesNpcCivilianProfile,
    makeCivilian: makeNpcCivilian,
    attachPlazaHome: attachPlazaHome,
    plazaHomeEdge: plazaHomeEdge,
    spawnPlazaTowniesNearMarket: spawnPlazaTowniesNearMarket,
    onCapitalHubPlaced: onCapitalHubPlaced
  };
  // Paso E: migration alias — same Life SoftBrain engine (plaza + tile house)
  FPSAI.profiles.npcLife = FPSAI.profiles.npcCivilian;

  FPSAI.capital = FPSAI.capital || {};
  FPSAI.capital.onHubPlaced = onCapitalHubPlaced;

  // Global helper for spawns / creator
  global.makeNpcCivilian = makeNpcCivilian;
  global.attachPlazaHome = attachPlazaHome;
  global.spawnPlazaTowniesNearMarket = spawnPlazaTowniesNearMarket;
})(typeof window !== 'undefined' ? window : this);

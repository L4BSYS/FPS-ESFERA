// engine/ai/actions-npc.js — intention runners for npc.lab + npc.hostile.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  function faceAway(npc, fromPos, delta) {
    if (!fromPos || !npc.container) return;
    var dir = new THREE.Vector3().subVectors(npc.container.position, fromPos);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return;
    var targetY = Math.atan2(dir.x, dir.z);
    var diff = ((targetY - npc.container.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
    npc.container.rotation.y += THREE.MathUtils.clamp(diff, -delta * 3, delta * 3);
  }

  function runFlee(npc, focus, delta) {
    if (npc.isGuarding) npc.setGuard(false);
    faceAway(npc, focus && focus.pos ? focus.pos : null, delta);
    npc.input.forward = -1;
    npc.state = 'fleeing';
  }

  function runWander(npc, delta, collidables, player, opts) {
    opts = opts || {};
    if (npc.isGuarding) npc.setGuard(false);
    var steer = npc.steer || { turn: 0.5, drive: 0.65 };
    npc.container.rotation.y += (steer.turn - 0.5) * (opts.turnScale != null ? opts.turnScale : 2.0) * delta;
    try {
      if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player);
    } catch (e) {}
    if (opts.breakBlocks) {
      try { if (typeof npc.tryBreakBlockAhead === 'function') npc.tryBreakBlockAhead(); } catch (e2) {}
    }
    if ((steer.drive || 0) > 0.5) npc.input.forward = -1;
    else if ((steer.drive || 0) < 0.22 && opts.allowBack) npc.input.backward = -1;
    npc.state = 'wandering';
  }

  function runEngageFists(npc, focus, ctx, delta, collidables, player) {
    var focusDist = ctx.focusDist;
    var strikeReach = ctx.strikeReach || npc.attackRange || 1.35;
    var inPunch = focusDist <= strikeReach * 1.05;
    var outOfReach = focusDist > strikeReach * 1.12;
    if (focus && focus.pos) npc.turnTowards(focus.pos, delta, 3.0);
    if (!outOfReach) {
      npc.state = 'attacking';
      npc.attackMode = 'melee';
      if (npc.isGuarding && npc._guardAiT <= 0) npc.setGuard(false);
      if (npc.isGuarding) return;
      if ((npc.attackCooldown || 0) <= 0) {
        var gc = npc.guardChance != null ? npc.guardChance : 0.35;
        var fs = (typeof npc.getFistsStats === 'function') ? npc.getFistsStats() : null;
        if (inPunch && Math.random() < gc) {
          npc.setGuard(true);
          npc._guardAiT = npc.guardDuration != null ? npc.guardDuration : 0.65;
          npc.attackCooldown = 0.35;
        } else if (inPunch) {
          npc.startStrike({
            fists: true,
            damage: npc.attackDamage,
            reach: strikeReach,
            aimAt: focus.ref,
            aimPos: focus.pos
          });
          npc.attackCooldown = (fs && fs.cooldown) ? (fs.cooldown + 0.1) : 0.42;
        } else {
          npc.state = 'chasing';
          npc.input.forward = -1;
          try { npc.smartAvoidance(collidables, player); } catch (e) {}
        }
      }
      return;
    }
    if (npc.isGuarding) npc.setGuard(false);
    npc.state = 'chasing';
    npc.input.forward = -1;
    try { npc.smartAvoidance(collidables, player); } catch (e2) {}
  }

  function runEngageHostile(npc, focus, ctx, delta, collidables, player, sense) {
    sense = sense || {};
    if (npc.isGuarding) npc.setGuard(false);
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc); } catch (e) {}
    try {
      if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, ctx.focusDist, true);
    } catch (e2) {}

    var focusDist = ctx.focusDist;
    var atkPad = (focus && (focus.kind === 'base' || focus.kind === 'anchor')) ? 0.5 : 0;
    var attackRange = (npc.attackRange || 3) + atkPad;

    // Fists path if enabled
    if (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat()) {
      runEngageFists(npc, focus, ctx, delta, collidables, player);
      return;
    }

    var blockingBlock = null;
    try {
      if (typeof npc.findBlockingBlock === 'function') blockingBlock = npc.findBlockingBlock();
    } catch (e3) {}

    if (blockingBlock) {
      npc.state = 'chasing';
      if (focus && focus.pos) npc.turnTowards(focus.pos, delta, 3.0);
      npc.input.forward = -1;
      if ((npc.attackCooldown || 0) <= 0 && typeof npc.attackPlacedBlock === 'function') {
        npc.attackPlacedBlock(blockingBlock);
        npc.attackCooldown = npc.attackCooldownBase || 1.5;
      }
      return;
    }

    if (focusDist < attackRange) {
      npc.state = 'attacking';
      if (focus && focus.pos) npc.turnTowards(focus.pos, delta, 3.0);
      var atkGunOk = !npc.holsters || (npc.body && npc.body.gunDrawn);
      if (npc.canRanged !== false && npc.rangedRange > 0 && atkGunOk &&
          focusDist > attackRange && focusDist <= npc.rangedRange &&
          (ctx.baseFocus || (npc.energy || 0) > 30)) {
        npc.attackMode = 'ranged';
      } else {
        npc.attackMode = 'melee';
      }
      if (focusDist > (npc.attackRange || 3) * 2.0) {
        npc.state = 'chasing';
        npc.input.forward = -1;
        try { npc.smartAvoidance(collidables, player); } catch (e4) {}
        return;
      }
      if ((npc.attackCooldown || 0) <= 0 && typeof npc.attackFocus === 'function') {
        npc.attackFocus(focus);
        npc.attackCooldown = npc.attackCooldownBase || 1.5;
        if (npc.attackMode === 'ranged' && !ctx.baseFocus) npc.energy = (npc.energy || 0) - 20;
      }
      return;
    }

    // Chase
    npc.state = 'chasing';
    try { npc.smartAvoidance(collidables, player); } catch (e5) {}
    try { if (typeof npc.tryBreakBlockAhead === 'function') npc.tryBreakBlockAhead(); } catch (e6) {}
    npc.input.forward = -1;
    var chaseAim = focus && focus.pos ? focus.pos : null;
    try {
      if (npc.factionStrategy === 'pack' && typeof getPackChaseAim === 'function' && chaseAim) {
        chaseAim = getPackChaseAim(npc, chaseAim) || chaseAim;
      }
    } catch (e7) {}
    if (chaseAim) npc.turnTowards(chaseAim, delta, (npc.config && npc.config.speed ? npc.config.speed : 5) * 2.0);

    var chaseGunOk = !npc.holsters || (npc.body && npc.body.gunDrawn);
    if (npc.canRanged !== false && npc.rangedRange > 0 && chaseGunOk &&
        focusDist <= npc.rangedRange && (npc.attackCooldown || 0) <= 0 &&
        (ctx.baseFocus || (npc.energy || 0) > 30) &&
        (ctx.baseFocus || sense.hasLos || sense.aware) &&
        focus && focus.target && typeof npc.shootAt === 'function') {
      npc.shootAt(focus.target);
      npc.attackCooldown = (npc.attackCooldownBase || 1.5) * 1.5;
      if (!ctx.baseFocus) npc.energy = (npc.energy || 0) - 20;
    }
  }

  function runInvestigate(npc, delta, player, sense) {
    sense = sense || {};
    if (npc.isGuarding) npc.setGuard(false);
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc); } catch (e) {}
    try {
      if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, sense.dist || 0, true);
    } catch (e2) {}

    npc.state = 'searching';

    if (sense.aware &&
        (typeof npcTreatsPlayerAsEnemy !== 'function' || npcTreatsPlayerAsEnemy(npc))) {
      npc.target = player;
      npc._searchLookT = 0;
      // Caller will re-decide Engage next tick; push chase now
      npc.state = 'chasing';
      return;
    }
    if (sense.aware && typeof npcTreatsPlayerAsEnemy === 'function' && !npcTreatsPlayerAsEnemy(npc)) {
      npc.lastKnownPlayerPos = null;
      npc._lastKnownT = 0;
      npc._searchLookT = 0;
      npc.state = 'idle';
      npc.target = null;
      return;
    }

    npc._searchTimeout = (npc._searchTimeout != null ? npc._searchTimeout : 12) - delta;
    var lk = npc.lastKnownPlayerPos;
    if (!lk || npc._searchTimeout <= 0) {
      npc.lastKnownPlayerPos = null;
      npc._lastKnownT = 0;
      npc._searchLookT = 0;
      npc.state = 'idle';
      npc.target = null;
      try {
        if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, sense.dist || 0, false, false);
      } catch (e3) {}
      return;
    }

    var dLk = Math.hypot(lk.x - npc.container.position.x, lk.z - npc.container.position.z);

    if (npc._searchLookT > 0) {
      npc._searchLookT -= delta;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.container.rotation.y += delta * 1.35;
      if (npc._searchLookT <= 0) {
        npc.lastKnownPlayerPos = null;
        npc._lastKnownT = 0;
        npc.state = 'idle';
        npc.target = null;
      }
      return;
    }

    if (dLk < 1.7) {
      npc._searchLookT = 1.1 + Math.random() * 0.9;
      npc._searchStuckT = 0;
      return;
    }

    var spd = Math.hypot(npc.velocity && npc.velocity.x || 0, npc.velocity && npc.velocity.z || 0);
    if (spd < 0.3 && dLk > 2.2) {
      npc._searchStuckT = (npc._searchStuckT || 0) + delta;
      if (npc._searchStuckT > 1.5) {
        npc.lastKnownPlayerPos = null;
        npc._lastKnownT = 0;
        npc._searchLookT = 0;
        npc._searchStuckT = 0;
        npc.state = 'idle';
        npc.target = null;
        return;
      }
    } else {
      npc._searchStuckT = 0;
    }

    try {
      if (typeof npc.moveTo === 'function') npc.moveTo(lk);
      else {
        if (typeof npc.faceTarget === 'function') npc.faceTarget(lk);
        npc.input.forward = -1;
      }
    } catch (e4) {
      npc.input.forward = -1;
    }
  }

  function runNpcLabIntention(npc, intention, world, delta) {
    world = world || {};
    var focus = world.focus;
    var ctx = world.context || {};
    var player = world.player;
    var collidables = world.collidables;
    if (intention === 'FleeThreat') {
      runFlee(npc, focus, delta);
      return true;
    }
    if (intention === 'EngageThreat') {
      if (ctx.fists || (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat())) {
        runEngageFists(npc, focus, ctx, delta, collidables, player);
      } else {
        runEngageHostile(npc, focus, ctx, delta, collidables, player, world.sense);
      }
      return true;
    }
    runWander(npc, delta, collidables, player, {});
    return true;
  }

  function runNpcHostileIntention(npc, intention, world, delta) {
    world = world || {};
    var focus = world.focus;
    var ctx = world.context || {};
    var player = world.player;
    var collidables = world.collidables;
    var sense = world.sense || {};

    if (intention === 'FleeThreat') {
      runFlee(npc, focus, delta);
      return true;
    }
    if (intention === 'EngageThreat') {
      runEngageHostile(npc, focus, ctx, delta, collidables, player, sense);
      return true;
    }
    if (intention === 'Investigate') {
      if (npc._searchTimeout == null || npc._searchTimeout <= 0) {
        npc._searchTimeout = 10 + Math.random() * 4;
        npc._searchLookT = 0;
      }
      runInvestigate(npc, delta, player, sense);
      return true;
    }
    runWander(npc, delta, collidables, player, { breakBlocks: true, allowBack: true, turnScale: 2.2 });
    return true;
  }

  /**
   * Civil Duty: tickNpcHiveOrder + rest presence. Returns hive tick result.
   */
  function runHiveDutyOrder(npc, delta, player) {
    var hive = { active: false, hold: false, moved: false, work: false, hunt: false };
    try {
      if (typeof tickNpcHiveOrder === 'function') hive = tickNpcHiveOrder(npc, delta) || hive;
    } catch (e) {}
    var sitHold = false;
    if (hive.active && hive.hold && npc.order && npc.order.type === 'rest') {
      try {
        if (typeof updateNpcPresence === 'function') {
          sitHold = !!updateNpcPresence(npc, player, delta);
        }
      } catch (e2) {}
    }
    if (sitHold || hive.hold) {
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.input.left = 0;
      npc.input.right = 0;
    } else if (hive.moved) {
      try {
        if (typeof npc.smartAvoidance === 'function') {
          npc.smartAvoidance(
            (typeof collidableObjects !== 'undefined') ? collidableObjects : [],
            player
          );
        }
      } catch (e3) {}
    }
    if (hive.moved && !sitHold && npc.state === 'idle') npc.state = 'wandering';
    if (hive.hold && npc.order && npc.order.type === 'rest') npc.state = 'idle';
    if (hive.work) npc.state = npc.state === 'idle' ? 'wandering' : npc.state;
    return { hive: hive, sitHold: sitHold };
  }

  function runNpcHiveIntention(npc, intention, world, delta) {
    world = world || {};
    var focus = world.focus;
    var ctx = world.context || {};
    var player = world.player;
    var collidables = world.collidables;
    var sense = world.sense || {};

    if (intention === 'ReturnHome') {
      try {
        if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc) &&
            typeof hiveForceReturnHomeWounded === 'function') {
          hiveForceReturnHomeWounded(npc);
        } else if (typeof hiveForceReturnHomeLeash === 'function') {
          hiveForceReturnHomeLeash(npc);
        }
      } catch (e) {}
      runHiveDutyOrder(npc, delta, player);
      npc.baseHunt = null;
      return true;
    }

    if (intention === 'EngageThreat') {
      // Tentacles never panic-flee; combat under hunt auth only
      try {
        if (typeof hiveEnforceFightAuthority === 'function') hiveEnforceFightAuthority(npc);
      } catch (e2) {}
      if (typeof hiveTentacleMayFight === 'function' && !hiveTentacleMayFight(npc)) {
        runHiveDutyOrder(npc, delta, player);
        return true;
      }
      runEngageHostile(npc, focus, ctx, delta, collidables, player, sense);
      // If engage tried to flee, force home instead
      if (npc.state === 'fleeing') {
        npc.state = 'wandering';
        try {
          if (typeof hiveForceReturnHomeWounded === 'function') hiveForceReturnHomeWounded(npc);
          else if (typeof hiveForceReturnHomeLeash === 'function') hiveForceReturnHomeLeash(npc);
        } catch (e3) {}
      }
      npc.baseHunt = null;
      return true;
    }

    if (intention === 'HuntApproach' || intention === 'GuardPost' || intention === 'Patrol' ||
        intention === 'Rest' || intention === 'Work') {
      // Hunt walk uses tick; when close to threat with mayFight, caller may switch to Engage
      if (intention === 'HuntApproach' && ctx.mayFight && ctx.threatInEngage && focus &&
          (focus.kind === 'player' || focus.kind === 'npc')) {
        runEngageHostile(npc, focus, ctx, delta, collidables, player, sense);
        npc.baseHunt = null;
        return true;
      }
      runHiveDutyOrder(npc, delta, player);
      npc.baseHunt = null;
      return true;
    }

    // Wander: ask brain for a real order, then soft hold
    try {
      if (typeof brainWhatNow === 'function') brainWhatNow(npc);
      else if (typeof brainRequestOrder === 'function') brainRequestOrder(npc);
    } catch (e4) {}
    runHiveDutyOrder(npc, delta, player);
    npc.baseHunt = null;
    return true;
  }

  function plazaOf(npc) {
    if (FPSAI.context && typeof FPSAI.context.ensurePlazaBrowse === 'function') {
      return FPSAI.context.ensurePlazaBrowse(npc);
    }
    if (!npc._plaza) npc._plaza = { poiId: null, lookT: 0, cd: 0, heatGiven: false };
    return npc._plaza;
  }

  function runBrowsePoi(npc, world, delta) {
    world = world || {};
    var ctx = world.context || {};
    var player = world.player;
    var collidables = world.collidables;
    var plaza = plazaOf(npc);
    var poiPos = ctx.poiPos;
    var poiId = ctx.poiId;
    if (!poiPos || !poiId) {
      runWander(npc, delta, collidables, player, { turnScale: 1.6, allowBack: false });
      return true;
    }

    // Threat mid-browse: abort, short cooldown
    if (ctx.threatNear) {
      plaza.lookT = 0;
      plaza.poiId = null;
      plaza.cd = Math.max(plaza.cd || 0, 4);
      plaza.heatGiven = false;
      runWander(npc, delta, collidables, player, { turnScale: 1.8, allowBack: false });
      return true;
    }

    if (plaza.poiId !== poiId) {
      plaza.poiId = poiId;
      plaza.lookT = 0;
      plaza.heatGiven = false;
    }

    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var dist = Math.hypot(poiPos.x - px, poiPos.z - pz);
    var arriveR = 2.2;
    try {
      if (FPSAI.pois && typeof FPSAI.pois.getById === 'function') {
        var _bp = FPSAI.pois.getById(poiId);
        if (_bp && _bp.browseRange != null) arriveR = _bp.browseRange;
      }
    } catch (eBr) {}

    // Looking / holding at symbol
    if (plaza.lookT > 0) {
      plaza.lookT -= delta;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.input.left = 0;
      npc.input.right = 0;
      npc.state = 'idle';
      try {
        if (typeof npc.turnTowards === 'function') {
          npc.turnTowards(poiPos, delta, 2.2);
        }
      } catch (eFace) {}
      if (!plaza.heatGiven) {
        plaza.heatGiven = true;
        try {
          if (FPSAI.pois && typeof FPSAI.pois.addHeat === 'function') {
            FPSAI.pois.addHeat(poiId, 0.5, 28000);
          }
        } catch (eH) {}
      }
      if (plaza.lookT <= 0) {
        plaza.poiId = null;
        plaza.cd = 8 + Math.random() * 6;
        plaza.heatGiven = false;
      }
      return true;
    }

    if (dist <= arriveR) {
      var kind = ctx.poiKind || 'market';
      var lookBase = kind === 'sign' ? 3.0 : (kind === 'door' ? 2.6 : 2.2);
      var lookSpan = kind === 'sign' ? 2.5 : 2.0;
      plaza.lookT = lookBase + Math.random() * lookSpan;
      npc.input.forward = 0;
      npc.state = 'idle';
      return true;
    }

    // Walk to symbol
    npc.state = 'wandering';
    try {
      if (typeof npc.moveTo === 'function') npc.moveTo(poiPos);
      else if (typeof npc.turnTowards === 'function') {
        npc.turnTowards(poiPos, delta, 2.4);
        npc.input.forward = -1;
      }
    } catch (eMove) {
      npc.input.forward = -1;
    }
    try {
      if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player);
    } catch (eAv) {}
    return true;
  }

  function runNpcCivilianIntention(npc, intention, world, delta) {
    world = world || {};
    var player = world.player;
    var collidables = world.collidables;

    // Never combat as civilian
    if (npc.isGuarding) {
      try { npc.setGuard(false); } catch (e) {}
    }

    if (intention === 'BrowsePoi') {
      return runBrowsePoi(npc, world, delta);
    }

    if (intention === 'Work') {
      var busy = false;
      try {
        if (typeof tickNpcWorkMime === 'function') busy = !!tickNpcWorkMime(npc, delta);
        if (!busy && typeof maybeStartNpcWorkMime === 'function') {
          if (maybeStartNpcWorkMime(npc) && typeof tickNpcWorkMime === 'function') {
            busy = !!tickNpcWorkMime(npc, delta);
          }
        }
      } catch (e2) {}
      if (busy) {
        npc.state = 'wandering';
        return true;
      }
      // fall through to presence / wander if mime did not start
    }

    if (intention === 'Emote' || intention === 'Sit' || intention === 'Work') {
      var sitHold = false;
      try {
        if (typeof updateNpcPresence === 'function') {
          // Presence only runs on idle/wandering — keep state calm
          if (npc.state !== 'idle' && npc.state !== 'wandering') npc.state = 'idle';
          sitHold = !!updateNpcPresence(npc, player, delta);
        }
      } catch (e3) {}
      if (sitHold || intention === 'Sit' || intention === 'Emote') {
        if (sitHold) {
          npc.input.forward = 0;
          npc.input.backward = 0;
          npc.input.left = 0;
          npc.input.right = 0;
          npc.state = 'idle';
        } else if (intention === 'Emote') {
          npc.state = 'idle';
        }
        return true;
      }
    }

    // Wander + soft gaze via presence (non-holding)
    if (npc.state === 'idle') npc.state = 'wandering';
    runWander(npc, delta, collidables, player, { turnScale: 1.6, allowBack: false });
    try {
      if (typeof updateNpcPresence === 'function') {
        updateNpcPresence(npc, player, delta);
      }
    } catch (e4) {}
    return true;
  }

  FPSAI.actions = FPSAI.actions || {};
  FPSAI.actions.npc = {
    runNpcLabIntention: runNpcLabIntention,
    runNpcHostileIntention: runNpcHostileIntention,
    runNpcHiveIntention: runNpcHiveIntention,
    runNpcCivilianIntention: runNpcCivilianIntention
  };
})(typeof window !== 'undefined' ? window : this);

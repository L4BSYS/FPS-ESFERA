// engine/ai/actions-npc.js — intention runners for npc.lab + npc.hostile.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  /** Route waypoint walks through the shared movement actuator (core/actuators.js). */
  function actuatorGoTo(npc, target, opts) {
    if (FPSAI.actuators && typeof FPSAI.actuators.goTo === 'function') {
      return FPSAI.actuators.goTo(npc, target, opts);
    }
    if (typeof npc.moveTo === 'function') {
      npc.moveTo(target, opts);
      return true;
    }
    return false;
  }

  function faceAway(npc, fromPos, delta) {
    if (!fromPos || !npc.container) return;
    var dir = new THREE.Vector3().subVectors(npc.container.position, fromPos);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return;
    var targetY = Math.atan2(dir.x, dir.z);
    var diff = ((targetY - npc.container.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
    npc.container.rotation.y += THREE.MathUtils.clamp(diff, -delta * 3, delta * 3);
  }

  /**
   * Flee: away from threat; if SoftBrain _home exists (tile/casa), blend toward home.
   * Paso D — same retreat for hostile + tile defenders.
   */
  function runFlee(npc, focus, delta) {
    if (npc.isGuarding) npc.setGuard(false);
    var threatPos = focus && focus.pos ? focus.pos : null;
    var home = homeOf(npc);
    if (home && threatPos && npc.container) {
      var px = npc.container.position.x;
      var pz = npc.container.position.z;
      var awayX = px - threatPos.x;
      var awayZ = pz - threatPos.z;
      var al = Math.sqrt(awayX * awayX + awayZ * awayZ) || 1;
      var toHx = home.x - px;
      var toHz = home.z - pz;
      var hl = Math.sqrt(toHx * toHx + toHz * toHz) || 1;
      var bx = (awayX / al) * 0.5 + (toHx / hl) * 0.5;
      var bz = (awayZ / al) * 0.5 + (toHz / hl) * 0.5;
      var bl = Math.sqrt(bx * bx + bz * bz) || 1;
      var tx = px + (bx / bl) * 10;
      var tz = pz + (bz / bl) * 10;
      var ddx = tx - home.x;
      var ddz = tz - home.z;
      var dd = Math.sqrt(ddx * ddx + ddz * ddz);
      var hr = (home.radius || 36) * 0.92;
      if (dd > hr && dd > 0.001) {
        tx = home.x + ddx * (hr / dd);
        tz = home.z + ddz * (hr / dd);
      }
      try {
        if (typeof npc.turnTowards === 'function') {
          npc.turnTowards({ x: tx, y: npc.container.position.y, z: tz }, delta, 3.4);
        } else {
          faceAway(npc, threatPos, delta);
        }
      } catch (e) {
        faceAway(npc, threatPos, delta);
      }
    } else {
      faceAway(npc, threatPos, delta);
    }
    npc.input.forward = -1;
    npc.state = 'fleeing';
  }

  /** Soft XZ push so lab packs don't fuse into one mass. */
  function separateLabPeers(npc, delta) {
    if (!npc || !npc.container || typeof npcs === 'undefined' || !npcs) return;
    var minD = 1.25;
    var minD2 = minD * minD;
    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var pushX = 0;
    var pushZ = 0;
    var hits = 0;
    for (var i = 0; i < npcs.length; i++) {
      var o = npcs[i];
      if (!o || o === npc || !(o.health > 0) || !o.container) continue;
      if (!o.labEnemy && !npc.labEnemy) continue;
      var dx = px - o.container.position.x;
      var dz = pz - o.container.position.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < 1e-6 || d2 >= minD2) continue;
      var d = Math.sqrt(d2);
      var w = (minD - d) / minD;
      pushX += (dx / d) * w;
      pushZ += (dz / d) * w;
      hits++;
    }
    if (!hits) return;
    var dt = (typeof delta === 'number' && delta > 0) ? Math.min(delta, 0.05) : 0.016;
    var str = 2.8 * dt;
    npc.container.position.x += pushX * str;
    npc.container.position.z += pushZ * str;
    // Slight yaw peel so they don't share the same chase lane
    if (Math.abs(pushX) + Math.abs(pushZ) > 0.01) {
      npc.container.rotation.y += (pushX > 0 ? 0.04 : -0.04);
    }
  }

  /**
   * Mag seco en lab Armas → fists stack (melee armado sin fists no daña NPCs).
   */
  function promoteLabDryToFists(npc) {
    if (!npc || npc._labDryFists) return;
    npc._labDryFists = true;
    npc.canRanged = false;
    npc.rangedRange = 0;
    npc.attackMode = 'melee';
    npc.magazine = 0;
    try {
      if (typeof enableFistsCombat === 'function') {
        enableFistsCombat(npc, {
          meleeOnly: true,
          guardChance: 0.28,
          guardDuration: 0.55,
          attackCooldownBase: 0.42
        });
      } else {
        npc.fistsCombat = true;
      }
    } catch (e) {
      npc.fistsCombat = true;
    }
    try {
      if (npc.body && typeof npc.body.setGun === 'function') npc.body.setGun(false);
      else if (npc.body && typeof npc.body.hideGunProp === 'function') npc.body.hideGunProp();
    } catch (e2) {}
    try { npc._aiCombatNote = 'lab_dry_fists'; } catch (e3) {}
  }

  /**
   * Combat Lab flee: fast face-away (evita correr hacia la amenaza mientras gira),
   * peer separate, panic shot ocasional si aún hay mag.
   */
  function runFleeLab(npc, focus, ctx, delta, collidables, player) {
    ctx = ctx || {};
    if (npc.isGuarding) npc.setGuard(false);
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc); } catch (e0) {}

    npc._labFleeT = (npc._labFleeT || 0) + (delta || 0);
    npc.state = 'fleeing';

    var threatPos = focus && focus.pos ? focus.pos : null;
    var shootTarget = focus && (focus.target || focus.ref) ? (focus.target || focus.ref) : null;
    var focusDist = ctx.focusDist != null ? ctx.focusDist : 999;

    if (threatPos && npc.container) {
      var px = npc.container.position.x;
      var pz = npc.container.position.z;
      var ax = px - threatPos.x;
      var az = pz - threatPos.z;
      var al = Math.hypot(ax, az) || 1;
      // Lateral peel by eid so the pack fans out instead of one file
      var peel = 0.35;
      try {
        var h = 0;
        var id = String(npc.eid || npc.id || '');
        for (var ci = 0; ci < id.length; ci++) h = (h + id.charCodeAt(ci) * (ci + 3)) | 0;
        peel = (h & 1) ? 0.55 : -0.55;
      } catch (eP) {}
      var fx = ax / al;
      var fz = az / al;
      var lx = -fz * peel;
      var lz = fx * peel;
      var tx = px + fx * 8 + lx;
      var tz = pz + fz * 8 + lz;
      var targetY = Math.atan2(tx - px, tz - pz);
      var diff = ((targetY - npc.container.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      // Giro rápido: el flee lento del runner genérico los hacía “perseguir” un rato
      var turnRate = (npc._labFleeT < 0.35) ? 10 : 5.5;
      npc.container.rotation.y += THREE.MathUtils.clamp(diff, -delta * turnRate, delta * turnRate);
      // Primeros frames: snap duro si aún miran casi de frente a la amenaza
      if (npc._labFleeT < 0.2 && Math.abs(diff) > 1.2) {
        npc.container.rotation.y = targetY;
      }
    } else {
      faceAway(npc, threatPos, delta);
    }

    npc.input.forward = -1;
    try { separateLabPeers(npc, delta); } catch (eSep) {}
    try { if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player); } catch (eAv) {}

    // Panic shot: mag restante, sin frenar la huida (tiro de espalda / flanco)
    var magOk = typeof npc.magazine === 'number' ? npc.magazine > 0 : !!npc.labWeapons;
    var canPanic = !!(npc.labWeapons && npc.canRanged !== false && magOk &&
      shootTarget && typeof npc.shootAt === 'function' &&
      focusDist < (npc.rangedRange || 18) && (npc.attackCooldown || 0) <= 0 &&
      (npc.energy || 0) > 25 && (npc._labFleeT || 0) > 0.25);
    if (canPanic && Math.random() < 0.35) {
      try {
        npc.attackMode = 'ranged';
        var fired = npc.shootAt(shootTarget);
        npc.attackCooldown = 0.85;
        npc.energy = Math.max(0, (npc.energy || 0) - 14);
        npc._aiCombatNote = (fired === false ? 'lab_flee_dry' : 'lab_flee_shot') +
          ' d=' + focusDist.toFixed(1);
      } catch (eSh) {}
    } else {
      try {
        npc._aiCombatNote = 'lab_flee t=' + (npc._labFleeT || 0).toFixed(1) +
          ' d=' + focusDist.toFixed(1);
      } catch (eN) {}
    }

    // Si se secaron mid-flee, preparar fists para cuando vuelvan a Engage
    if (npc.labWeapons && typeof npc.magazine === 'number' && npc.magazine <= 0) {
      try { promoteLabDryToFists(npc); } catch (eDry) {}
    }
  }

  function homeOf(npc) {
    try {
      if (FPSAI.softBrain && typeof FPSAI.softBrain.getHome === 'function') {
        return FPSAI.softBrain.getHome(npc);
      }
    } catch (e) {}
    return npc ? (npc._home || npc._plazaHome || null) : null;
  }

  /**
   * Emergency only: past hard home rim → walk home.
   * Normal townie motion uses short-destination wander (runCivilianWander).
   */
  function pullPlazaHome(npc, delta) {
    var home = homeOf(npc);
    if (!home || !npc.container) return false;
    var dx = home.x - npc.container.position.x;
    var dz = home.z - npc.container.position.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var r = home.radius || 36;
    if (d <= r * 1.05) return false;
    var target = { x: home.x, y: npc.container.position.y, z: home.z };
    try {
      if (typeof npc.turnTowards === 'function') npc.turnTowards(target, delta, 3.2);
    } catch (e) {}
    npc.input.forward = -1;
    npc.input.backward = 0;
    npc.state = 'wandering';
    try {
      var bag = FPSAI.context && FPSAI.context.ensurePlazaWander
        ? FPSAI.context.ensurePlazaWander(npc) : null;
      if (bag) {
        bag.tx = home.x;
        bag.tz = home.z;
        bag.holdT = 0;
      }
    } catch (eBag) {}
    return true;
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

  /** Pick a short reposition point (5–12 m), clamped inside SoftBrain home. */
  function pickCivilianWanderDest(npc) {
    if (!npc || !npc.container) return null;
    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var home = homeOf(npc);
    var ang = Math.random() * Math.PI * 2;
    var dist = 5 + Math.random() * 7;
    // Near rim: bias toward home so reposition stays in plaza
    if (home) {
      var toHx = home.x - px;
      var toHz = home.z - pz;
      var fromHome = Math.sqrt(toHx * toHx + toHz * toHz);
      var r = home.radius || 36;
      if (fromHome > r * 0.55) {
        ang = Math.atan2(toHx, toHz) + (Math.random() - 0.5) * 0.9;
        dist = 4 + Math.random() * 6;
      }
    }
    var tx = px + Math.sin(ang) * dist;
    var tz = pz + Math.cos(ang) * dist;
    if (home) {
      var hx = home.x;
      var hz = home.z;
      var hr = (home.radius || 36) * 0.88;
      var ddx = tx - hx;
      var ddz = tz - hz;
      var dd = Math.sqrt(ddx * ddx + ddz * ddz);
      if (dd > hr && dd > 0.001) {
        var s = hr / dd;
        tx = hx + ddx * s;
        tz = hz + ddz * s;
      }
    }
    return { x: tx, z: tz };
  }

  /**
   * Civilian Wander: short walk to a point, then idle hold — reposition context.
   * Endless SoftBrain drive is not used here.
   */
  function runCivilianWander(npc, world, delta) {
    world = world || {};
    var player = world.player;
    var collidables = world.collidables;
    if (npc.isGuarding) {
      try { npc.setGuard(false); } catch (eG) {}
    }
    // Emergency rim only
    if (homeOf(npc) && pullPlazaHome(npc, delta)) {
      try {
        if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player);
      } catch (eAv) {}
      return true;
    }

    var bag = null;
    try {
      bag = FPSAI.context && FPSAI.context.ensurePlazaWander
        ? FPSAI.context.ensurePlazaWander(npc) : null;
    } catch (eBag) { bag = null; }
    if (!bag) {
      runWander(npc, delta, collidables, player, { turnScale: 1.2, allowBack: false });
      return true;
    }

    if (bag.holdT > 0) {
      bag.holdT -= delta || 0;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.input.left = 0;
      npc.input.right = 0;
      npc.state = 'idle';
      try {
        if (typeof updateNpcPresence === 'function') updateNpcPresence(npc, player, delta);
      } catch (eP) {}
      if (bag.holdT <= 0) {
        bag.tx = null;
        bag.tz = null;
        bag.cd = 0.6 + Math.random() * 1.2;
      }
      return true;
    }

    if (bag.cd > 0) {
      bag.cd -= delta || 0;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.state = 'idle';
      try {
        if (typeof updateNpcPresence === 'function') updateNpcPresence(npc, player, delta);
      } catch (eP2) {}
      return true;
    }

    if (bag.tx == null || bag.tz == null) {
      var dest = pickCivilianWanderDest(npc);
      if (!dest) {
        bag.holdT = 1.2 + Math.random() * 1.5;
        return true;
      }
      bag.tx = dest.x;
      bag.tz = dest.z;
    }

    var dx = bag.tx - npc.container.position.x;
    var dz = bag.tz - npc.container.position.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist <= 1.15) {
      bag.tx = null;
      bag.tz = null;
      bag.holdT = 1.4 + Math.random() * 2.2;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.state = 'idle';
      return true;
    }

    try {
      if (actuatorGoTo(npc, { x: bag.tx, y: npc.container.position.y, z: bag.tz })) {
        // moved by the shared actuator
      } else {
        npc.turnTowards({ x: bag.tx, y: 0, z: bag.tz }, delta, 2.2);
        npc.input.forward = -1;
      }
    } catch (eMove) {
      npc.input.forward = -1;
    }
    try {
      if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player);
    } catch (eAv2) {}
    npc.state = 'wandering';
    return true;
  }

  function runEngageFists(npc, focus, ctx, delta, collidables, player) {
    var focusDist = ctx.focusDist;
    var strikeReach = ctx.strikeReach || npc.attackRange || 1.35;
    var inPunch = focusDist <= strikeReach * 1.05;
    var outOfReach = focusDist > strikeReach * 1.12;
    // En banda de combate se encara al foco; lejos manda el ruteo por
    // waypoint (abajo) y un turnTowards directo pelearía con su yaw.
    if (focus && focus.pos && focusDist <= strikeReach * 1.35) npc.turnTowards(focus.pos, delta, 3.0);
    if (!outOfReach) {
      npc.state = 'attacking';
      npc.attackMode = 'melee';
      if (npc.isGuarding && npc._guardAiT <= 0) npc.setGuard(false);
      if (npc.isGuarding) return;
      // Guardia REACTIVA (2026-12-31): reemplaza el dado aleatorio. Si el
      // foco inició un strike (windup activo, peak ~0.12s), está en rango
      // y de frente, el NPC reacciona levantando la guardia antes del
      // impacto. Probabilidad por distancia: 0.9 en rango de puño, 0.5 en
      // el borde (reach×1.35). Ignora el cooldown de ataque (es defensa).
      var _incoming = false;
      try {
        var _ref = focus && focus.ref;
        var _pend = _ref && _ref._meleePending;
        if (_pend && !_pend.resolved && !_pend.cancelled && _pend.fists) _incoming = true;
      } catch (eIn) {}
      if (_incoming && focusDist <= strikeReach * 1.35) {
        var _dx = (focus.pos ? focus.pos.x : 0) - npc.container.position.x;
        var _dz = (focus.pos ? focus.pos.z : 0) - npc.container.position.z;
        var _len = Math.hypot(_dx, _dz) || 1;
        var _ry = npc.container.rotation.y || 0;
        var _dot = (Math.sin(_ry) * _dx + Math.cos(_ry) * _dz) / _len;
        var _pReact = inPunch ? 0.9 : 0.5;
        if (_dot > 0.2 && Math.random() < _pReact) {
          npc.setGuard(true);
          npc._guardAiT = npc.guardDuration != null ? npc.guardDuration : 0.65;
          return;
        }
      }
      if ((npc.attackCooldown || 0) <= 0) {
        var fs = (typeof npc.getFistsStats === 'function') ? npc.getFistsStats() : null;
        if (inPunch) {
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
    // Persecución ruteada (2026-12-31): actuatorGoTo usa moveTo con waypoint
    // de desvío + watchdog anti-atasco ya existentes, en vez de avance directo
    // contra el obstáculo (la caja entre NPC y jugador se rodea por su esquina).
    var _routed = false;
    try { _routed = !!(typeof actuatorGoTo === 'function' && focus && focus.pos && actuatorGoTo(npc, focus.pos, { dt: delta })); } catch (eR) {}
    if (!_routed) npc.input.forward = -1;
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

    // Fists path: solo melee-only, cargador seco, o ya en banda de puño.
    // Corrección (2027-01-01): el flag de puños lo activa spawnRobot en todos
    // los robots, así que antes TODO hostil peleaba a puños siempre, incluso
    // armado a distancia. Ahora el armado usa la rama ranged de abajo y entra
    // a puños al acortar distancia (o si el arma no sirve).
    if (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat()) {
      var _sr = ctx.strikeReach || npc.attackRange || 1.35;
      var _dryMag = (typeof npc.magazine === 'number' && npc.magazine <= 0);
      var _fistsOnly = (npc.canRanged === false || !(npc.rangedRange > 0) || _dryMag);
      if (_fistsOnly || focusDist <= _sr * 1.12) {
        runEngageFists(npc, focus, ctx, delta, collidables, player);
        return;
      }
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

    // Chase ruteado: mismo actuador con waypoint de desvío que la persecución
    // de puños (fallback: giro directo + avance, como antes).
    npc.state = 'chasing';
    try { if (typeof npc.tryBreakBlockAhead === 'function') npc.tryBreakBlockAhead(); } catch (e6) {}
    var chaseAim = focus && focus.pos ? focus.pos : null;
    try {
      if (npc.factionStrategy === 'pack' && typeof getPackChaseAim === 'function' && chaseAim) {
        chaseAim = getPackChaseAim(npc, chaseAim) || chaseAim;
      }
    } catch (e7) {}
    var _chaseRouted = false;
    try { _chaseRouted = !!(typeof actuatorGoTo === 'function' && chaseAim && actuatorGoTo(npc, chaseAim, { dt: delta })); } catch (eR2) {}
    if (!_chaseRouted) {
      npc.input.forward = -1;
      if (chaseAim) npc.turnTowards(chaseAim, delta, (npc.config && npc.config.speed ? npc.config.speed : 5) * 2.0);
    }
    try { npc.smartAvoidance(collidables, player); } catch (e5) {}

    var chaseGunOk = !npc.holsters || (npc.body && npc.body.gunDrawn);
    // Plaza/hive: need sense.aware|hasLos. Lab cage: SoftBrain ctx.aware/inDetect is enough.
    var labAware = !!(npc.labEnemy && (ctx.aware || ctx.inDetect || ctx.canShoot));
    // Foco NPC/jugador: ctx.aware ya incluye inDetect para foco npc (contexto
    // hostil) — disparar a un rival NPC no depende del LOS contra el jugador.
    var focusAware = !!(ctx.aware && focus && (focus.kind === 'npc' || focus.kind === 'player'));
    var senseOk = !!(sense.hasLos || sense.aware || labAware || focusAware);
    if (npc.canRanged !== false && npc.rangedRange > 0 && chaseGunOk &&
        focusDist <= npc.rangedRange && (npc.attackCooldown || 0) <= 0 &&
        (ctx.baseFocus || (npc.energy || 0) > 30) &&
        senseOk &&
        focus && focus.target && typeof npc.shootAt === 'function') {
      npc.attackMode = 'ranged';
      npc.shootAt(focus.target);
      npc.attackCooldown = (npc.attackCooldownBase || 1.5) * 1.5;
      if (!ctx.baseFocus) npc.energy = (npc.energy || 0) - 20;
      try { npc._aiCombatNote = 'chase_shoot mag=' + (npc.magazine != null ? npc.magazine : '?'); } catch (eN) {}
    } else {
      try {
        npc._aiCombatNote = 'chase_no_shot' +
          ' canR=' + (npc.canRanged !== false) +
          ' gunOk=' + chaseGunOk +
          ' sense=' + senseOk +
          ' eng=' + Math.floor(npc.energy || 0) +
          ' mag=' + (npc.magazine != null ? npc.magazine : '-');
      } catch (eN2) {}
    }
  }

  /**
   * Combat Lab Engage — SoftBrain ctx drives fists vs pistola.
   * Prefer shoot while inGunRange; close the gap only if out of gun band or dry.
   */
  function runEngageLab(npc, focus, ctx, delta, collidables, player, sense) {
    sense = sense || {};
    ctx = ctx || {};

    // Mag seco → fists (antes del branch ranged; melee sin fists no pega a NPCs)
    if (npc.labWeapons && typeof npc.magazine === 'number' && npc.magazine <= 0 && !npc.fistsCombat) {
      try { promoteLabDryToFists(npc); } catch (eDry) {}
      ctx.fists = 1;
      ctx.canShoot = 0;
      ctx.armed = 0;
    }

    if (ctx.fists || (typeof npc.usesFistsCombat === 'function' && npc.usesFistsCombat())) {
      runEngageFists(npc, focus, ctx, delta, collidables, player);
      try { separateLabPeers(npc, delta); } catch (eSep0) {}
      try { npc._aiCombatNote = 'lab_fists'; } catch (e) {}
      return;
    }

    if (npc.isGuarding) npc.setGuard(false);
    try { if (typeof cancelNpcPresence === 'function') cancelNpcPresence(npc); } catch (e0) {}
    try {
      if (typeof syncNpcGunAlert === 'function') syncNpcGunAlert(npc, ctx.focusDist, true);
    } catch (e1) {}

    var focusDist = ctx.focusDist != null ? ctx.focusDist : 999;
    var canShoot = !!(ctx.canShoot || (npc.labWeapons && npc.canRanged !== false &&
      (typeof npc.magazine !== 'number' || npc.magazine > 0)));
    var gunRange = ctx.gunRange || npc.rangedRange || 18;
    var gunOk = !npc.holsters || !!(npc.body && npc.body.gunDrawn);
    var strikeReach = ctx.strikeReach || npc.attackRange || 2.4;
    var shootTarget = focus && (focus.target || focus.ref) ? (focus.target || focus.ref) : null;

    if (focus && focus.pos) {
      npc.turnTowards(focus.pos, delta, 3.2);
    }
    try { separateLabPeers(npc, delta); } catch (eSep1) {}

    // Prefer ranged: hold band ~6–14 m, shoot on cooldown (bases: energy gate laxer).
    var energyOk = ctx.baseFocus ? (npc.energy || 0) > 8 : (npc.energy || 0) > 15;
    if (canShoot && gunOk && shootTarget && typeof npc.shootAt === 'function' &&
        focusDist <= gunRange && focusDist > strikeReach * 0.85) {
      npc.state = 'attacking';
      npc.attackMode = 'ranged';
      // Ease forward if far, stop if mid band
      if (focusDist > Math.min(gunRange * 0.65, 12)) {
        npc.input.forward = -1;
        try { npc.smartAvoidance(collidables, player); } catch (e2) {}
      } else {
        npc.input.forward = 0;
      }
      if ((npc.attackCooldown || 0) <= 0 && energyOk) {
        var fired = npc.shootAt(shootTarget);
        npc.attackCooldown = Math.max(0.55, (npc.attackCooldownBase || 1.2) * 0.85);
        npc.energy = Math.max(0, (npc.energy || 0) - (ctx.baseFocus ? 8 : 12));
        if (fired === false || (typeof npc.magazine === 'number' && npc.magazine <= 0)) {
          try { promoteLabDryToFists(npc); } catch (eD2) {}
        }
        try {
          npc._aiCombatNote = (fired === false ? 'lab_dry' : 'lab_shot') +
            ' d=' + focusDist.toFixed(1) + ' mag=' + (npc.magazine != null ? npc.magazine : '?');
        } catch (e3) {}
      } else {
        try {
          npc._aiCombatNote = 'lab_hold d=' + focusDist.toFixed(1) +
            ' cd=' + (npc.attackCooldown || 0).toFixed(2) +
            ' mag=' + (npc.magazine != null ? npc.magazine : '?');
        } catch (e4) {}
      }
      return;
    }

    // Too close with ammo: backpedal / hip shot band, else fists if dry
    if (focusDist <= strikeReach * 1.08) {
      if (canShoot && shootTarget && typeof npc.shootAt === 'function' && (npc.attackCooldown || 0) <= 0) {
        npc.state = 'attacking';
        npc.attackMode = 'ranged';
        npc.input.forward = 0;
        try { npc.shootAt(shootTarget); } catch (eHs) {}
        npc.attackCooldown = 0.5;
        try { npc._aiCombatNote = 'lab_hip d=' + focusDist.toFixed(1); } catch (e5a) {}
        return;
      }
      npc.state = 'attacking';
      npc.attackMode = 'melee';
      npc.input.forward = 0;
      if (!npc.fistsCombat) {
        try { promoteLabDryToFists(npc); } catch (eD3) {}
        runEngageFists(npc, focus, ctx, delta, collidables, player);
        return;
      }
      if ((npc.attackCooldown || 0) <= 0 && typeof npc.attackFocus === 'function') {
        npc.attackFocus(focus);
        npc.attackCooldown = npc.attackCooldownBase || 1.2;
      }
      try { npc._aiCombatNote = 'lab_melee d=' + focusDist.toFixed(1); } catch (e5) {}
      return;
    }

    // Close distance (out of gun band or gun not ready)
    npc.state = 'chasing';
    npc.input.forward = -1;
    try { npc.smartAvoidance(collidables, player); } catch (e6) {}
    if (!gunOk && canShoot && npc.body && typeof npc.body.setGun === 'function') {
      try { npc.body.setGun(true); } catch (e7) {}
    }
    try {
      npc._aiCombatNote = 'lab_chase d=' + focusDist.toFixed(1) +
        ' canShoot=' + (canShoot ? 1 : 0) + ' gunOk=' + (gunOk ? 1 : 0);
    } catch (e8) {}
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
      if (actuatorGoTo(npc, lk)) { /* moved by actuator */ }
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
      runFleeLab(npc, focus, ctx, delta, collidables, player);
      return true;
    }
    if (intention === 'EngageThreat') {
      // Clear flee latch timer when re-engaging
      try { npc._labFleeT = 0; } catch (e) {}
      runEngageLab(npc, focus, ctx, delta, collidables, player, world.sense || {});
      return true;
    }
    runWander(npc, delta, collidables, player, {});
    try { separateLabPeers(npc, delta); } catch (eW) {}
    return true;
  }

  /**
   * Wander hostil acotado (2026-12-31): reemplaza la deriva continua.
   * Ciclo scan (barrido de cono ~1.5s) → destino corto 3–6m → scan.
   * Rescate por atascado/timeout a scan en vez de moler la pared.
   * Cada tick la decisión global puede interrumpir (ver/oír → Engage,
   * última posición → Investigate): este runner solo corre en Wander.
   */
  function pickHostileWanderDest(npc, collidables) {
    if (!npc || !npc.container) return null;
    var px = npc.container.position.x;
    var pz = npc.container.position.z;
    var home = homeOf(npc);
    for (var tries = 0; tries < 6; tries++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = 6 + Math.random() * 4;
      var tx = px + Math.sin(ang) * dist;
      var tz = pz + Math.cos(ang) * dist;
      if (home) {
        var hr = (home.radius || 36) * 0.88;
        var ddx = tx - home.x, ddz = tz - home.z;
        var dd = Math.sqrt(ddx * ddx + ddz * ddz);
        if (dd > hr && dd > 0.001) { tx = home.x + ddx * (hr / dd); tz = home.z + ddz * (hr / dd); }
      }
      // Validar punto: no adentro de un sólido (los que ya contienen la
      // posición actual —pisos, suelo— se ignoran).
      var bad = false;
      if (collidables && typeof npc.getObjectBoundingBox === 'function') {
        for (var ci = 0; ci < collidables.length; ci++) {
          var b = null;
          try { b = npc.getObjectBoundingBox(collidables[ci]); } catch (eB) {}
          if (!b) continue;
          var inDest = tx > b.min.x && tx < b.max.x && tz > b.min.z && tz < b.max.z;
          var inNow = px > b.min.x && px < b.max.x && pz > b.min.z && pz < b.max.z;
          if (inDest && !inNow) { bad = true; break; }
        }
      }
      if (!bad) return { x: tx, z: tz };
    }
    return null;
  }

  function runHostileBoundedWander(npc, delta, collidables, player) {
    if (npc.isGuarding) npc.setGuard(false);
    npc.state = 'wandering';
    if (!npc._hwPhase) { npc._hwPhase = 'scan'; npc._hwT = 0.7 + Math.random() * 0.5; }
    if (npc._hwPhase === 'scan') {
      npc.state = 'idle';
      npc._hwT -= delta || 0;
      npc.input.forward = 0;
      npc.input.backward = 0;
      npc.container.rotation.y += (delta || 0) * 1.35;
      if (npc._hwT <= 0) {
        var dest = pickHostileWanderDest(npc, collidables);
        if (dest) {
          npc._hwDest = dest;
          npc._hwPhase = 'go';
          npc._hwT = 7;
          npc._hwStuckT = 0;
        } else {
          npc._hwT = 0.7 + Math.random() * 0.5;
        }
      }
      return true;
    }
    // Fase go: destino corto con rescate a scan (llegada / atascado / timeout).
    var dest = npc._hwDest;
    if (!dest) { npc._hwPhase = 'scan'; npc._hwT = 0.7 + Math.random() * 0.5; return true; }
    var dx = dest.x - npc.container.position.x;
    var dz = dest.z - npc.container.position.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    npc._hwT -= delta || 0;
    var spd = Math.hypot(npc.velocity && npc.velocity.x || 0, npc.velocity && npc.velocity.z || 0);
    if (spd < 0.3 && dist > 2.2) npc._hwStuckT = (npc._hwStuckT || 0) + (delta || 0);
    else npc._hwStuckT = 0;
    if (dist <= 1.15 || npc._hwStuckT > 1.5 || npc._hwT <= 0) {
      npc._hwPhase = 'scan';
      npc._hwT = 0.7 + Math.random() * 0.5;
      npc._hwDest = null;
      npc._hwStuckT = 0;
      npc.input.forward = 0;
      npc.input.backward = 0;
      return true;
    }
    try {
      if (!(typeof actuatorGoTo === 'function' && actuatorGoTo(npc, { x: dest.x, y: npc.container.position.y, z: dest.z }, { dt: delta }))) {
        npc.turnTowards({ x: dest.x, y: 0, z: dest.z }, delta, 2.2);
        npc.input.forward = -1;
      }
    } catch (eMove) {
      npc.input.forward = -1;
    }
    try { if (typeof npc.smartAvoidance === 'function') npc.smartAvoidance(collidables, player); } catch (eAv) {}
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
      npc._hwPhase = null;
      runFlee(npc, focus, delta);
      return true;
    }
    if (intention === 'EngageThreat') {
      npc._hwPhase = null;
      runEngageHostile(npc, focus, ctx, delta, collidables, player, sense);
      return true;
    }
    if (intention === 'Investigate') {
      npc._hwPhase = null;
      if (npc._searchTimeout == null || npc._searchTimeout <= 0) {
        npc._searchTimeout = 10 + Math.random() * 4;
        npc._searchLookT = 0;
      }
      runInvestigate(npc, delta, player, sense);
      return true;
    }
    // Wander acotado (scan → destino corto → scan); la deriva continua
    // anterior grindaba paredes sin timeout de atascado.
    runHostileBoundedWander(npc, delta, collidables, player);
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
      // Con carga: entregar manda — Duty directo, sin recoil de alerta.
      try {
        if (npc._carried && Object.keys(npc._carried).length) {
          runHiveDutyOrder(npc, delta, player);
          npc.baseHunt = null;
          return true;
        }
      } catch (eCarry) {}
      try {
        if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc) &&
            typeof hiveForceReturnHomeWounded === 'function') {
          hiveForceReturnHomeWounded(npc);
        } else if (typeof hiveSoftBrainRecoilHome === 'function' && hiveSoftBrainRecoilHome(npc)) {
          // Paso C: SoftBrain Alert owns the walk home
        } else if (typeof hiveForceReturnHomeLeash === 'function') {
          hiveForceReturnHomeLeash(npc);
        }
      } catch (e) {}
      try {
        if (FPSAI.alert && FPSAI.alert.isAlerting(npc) &&
            FPSAI.alert.stepAlert(npc, { player: player, collidables: collidables }, delta)) {
          npc.baseHunt = null;
          return true;
        }
      } catch (eAl) {}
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
      try {
        if (FPSAI.combat && typeof FPSAI.combat.clearAlertForEngage === 'function') {
          FPSAI.combat.clearAlertForEngage(npc);
        }
      } catch (eClr) {}
      runEngageHostile(npc, focus, ctx, delta, collidables, player, sense);
      // Paso D: panic flee → home-biased SoftBrain flee (same as hostile), wounded stays hard
      if (npc.state === 'fleeing') {
        try {
          if (typeof hiveShouldReturnHomeWounded === 'function' && hiveShouldReturnHomeWounded(npc) &&
              typeof hiveForceReturnHomeWounded === 'function') {
            hiveForceReturnHomeWounded(npc);
          } else {
            runFlee(npc, focus, delta);
          }
        } catch (e3) {
          runFlee(npc, focus, delta);
        }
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
    if (!npc._plaza) npc._plaza = { poiId: null, lookT: 0, cd: 0, heatGiven: false, lingerSit: false };
    return npc._plaza;
  }

  /** Paso B: shared Alert recoil via FPSAI.alert. */
  function seedCivilianRecoil(npc, ctx) {
    ctx = ctx || {};
    try {
      if (FPSAI.alert && typeof FPSAI.alert.beginAlert === 'function') {
        FPSAI.alert.beginAlert(npc, {
          mode: 'recoil',
          threatPos: ctx.threatPos || null,
          duration: 2.6 + Math.random() * 0.8
        });
        return;
      }
    } catch (e) {}
  }

  function runNpcAlert(npc, world, delta) {
    world = world || {};
    var ctx = world.context || {};
    try {
      if (FPSAI.alert && FPSAI.alert.isAlerting(npc) && FPSAI.alert.stepAlert(npc, world, delta)) {
        return true;
      }
      if (FPSAI.alert && typeof FPSAI.alert.beginAlert === 'function') {
        FPSAI.alert.beginAlert(npc, {
          mode: 'recoil',
          threatPos: ctx.threatPos || null
        });
        if (FPSAI.alert.stepAlert(npc, world, delta)) return true;
      }
    } catch (e) {}
    seedCivilianRecoil(npc, ctx);
    return runCivilianWander(npc, world, delta);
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

    // Threat mid-browse: abort → shared Alert recoil
    if (ctx.threatNear) {
      plaza.lookT = 0;
      plaza.poiId = null;
      plaza.cd = Math.max(plaza.cd || 0, 4);
      plaza.heatGiven = false;
      plaza.lingerSit = false;
      return runNpcAlert(npc, world, delta);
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
        // After browse: chance to linger / sit (plaza life)
        var sitB = npc.sitBias != null ? npc.sitBias : 1;
        if (Math.random() < 0.42 * Math.min(1.4, sitB)) {
          plaza.lingerSit = true;
        }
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
      if (actuatorGoTo(npc, poiPos)) { /* moved by actuator */ }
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

  /** Soft mutual wave between plaza townies (gesture only — no dialog). */
  function runCivilianPeerGesture(npc, ctx, delta) {
    ctx = ctx || {};
    if (!ctx.peerPos) return false;
    if (!npc._civSocial) npc._civSocial = { peerCd: 0, peerId: null };
    if ((npc._civSocial.peerCd || 0) > 0) return false;

    npc.input.forward = 0;
    npc.input.backward = 0;
    npc.input.left = 0;
    npc.input.right = 0;
    npc.state = 'idle';
    try {
      if (typeof npc.turnTowards === 'function') npc.turnTowards(ctx.peerPos, delta, 2.4);
    } catch (eFace) {}

    var waved = false;
    try {
      if (npc.body && typeof npc.body.playEmote === 'function') {
        waved = !!npc.body.playEmote('wave');
      }
    } catch (eEm) {}

    // Soft invite: peer faces back and waves if their peerCd is free
    try {
      if (typeof npcs !== 'undefined' && npcs && ctx.peerId != null) {
        for (var i = 0; i < npcs.length; i++) {
          var peer = npcs[i];
          if (!peer || peer === npc || !(peer.health > 0)) continue;
          var id = peer.eid != null ? peer.eid : peer.id;
          if (id !== ctx.peerId) continue;
          if (!peer._civSocial) peer._civSocial = { peerCd: 0, peerId: null };
          if ((peer._civSocial.peerCd || 0) > 0) break;
          try {
            if (typeof peer.turnTowards === 'function' && npc.container) {
              peer.turnTowards(npc.container.position, delta, 2.2);
            }
          } catch (ePFace) {}
          try {
            if (peer.body && typeof peer.body.playEmote === 'function') {
              peer.body.playEmote('wave');
            }
          } catch (ePEm) {}
          peer._civSocial.peerCd = 7 + Math.random() * 5;
          peer._civSocial.peerId = npc.eid != null ? npc.eid : npc.id;
          break;
        }
      }
    } catch (ePeer) {}

    npc._civSocial.peerCd = 8 + Math.random() * 6;
    npc._civSocial.peerId = ctx.peerId;
    return waved || true;
  }

  function runNpcCivilianIntention(npc, intention, world, delta) {
    world = world || {};
    var player = world.player;
    var collidables = world.collidables;
    var ctx = world.context || {};

    // Never combat as civilian
    if (npc.isGuarding) {
      try { npc.setGuard(false); } catch (e) {}
    }

    if (intention === 'Alert') {
      return runNpcAlert(npc, world, delta);
    }

    if (intention === 'BrowsePoi') {
      return runBrowsePoi(npc, world, delta);
    }

    if (intention === 'Work') {
      var busy = false;
      try {
        if (typeof tickNpcWorkMime === 'function') busy = !!tickNpcWorkMime(npc, delta);
        if (!busy) {
          var started = false;
          if (ctx.stallPos && typeof startNpcStallMime === 'function') {
            started = !!startNpcStallMime(npc, ctx.stallPos.x, ctx.stallPos.y, ctx.stallPos.z);
          }
          if (!started && typeof maybeStartNpcWorkMime === 'function') {
            started = !!maybeStartNpcWorkMime(npc);
          }
          if (started && typeof tickNpcWorkMime === 'function') {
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

    if (intention === 'Emote' && ctx.peerWaveClose && ctx.peerPos) {
      if (runCivilianPeerGesture(npc, ctx, delta)) return true;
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
      if (intention === 'Sit') {
        try {
          var plz = plazaOf(npc);
          if (plz) plz.lingerSit = false;
        } catch (eLs) {}
      }
      if (sitHold || intention === 'Sit' || intention === 'Emote') {
        if (sitHold) {
          npc.input.forward = 0;
          npc.input.backward = 0;
          npc.input.left = 0;
          npc.input.right = 0;
          npc.state = 'idle';
        } else if (intention === 'Emote') {
          npc.state = 'idle';
        } else if (intention === 'Sit') {
          // Nudge sit emote once if presence didn't hold yet
          try {
            if (npc.body && typeof npc.body.playEmote === 'function' &&
                !(typeof npc.body.isEmoting === 'function' && npc.body.isEmoting())) {
              npc.body.playEmote('sit');
            }
          } catch (eSit) {}
          npc.input.forward = 0;
          npc.input.backward = 0;
          npc.state = 'idle';
        }
        return true;
      }
    }

    // Threat without Alert intention: still use shared Alert
    if (ctx.threatNear) {
      return runNpcAlert(npc, world, delta);
    }

    // Short reposition wander (not endless SoftBrain drive)
    return runCivilianWander(npc, world, delta);
  }

  FPSAI.actions = FPSAI.actions || {};
  FPSAI.actions.npc = {
    runNpcLabIntention: runNpcLabIntention,
    runNpcHostileIntention: runNpcHostileIntention,
    runNpcHiveIntention: runNpcHiveIntention,
    runNpcCivilianIntention: runNpcCivilianIntention,
    promoteLabDryToFists: promoteLabDryToFists,
    separateLabPeers: separateLabPeers
  };
})(typeof window !== 'undefined' ? window : this);

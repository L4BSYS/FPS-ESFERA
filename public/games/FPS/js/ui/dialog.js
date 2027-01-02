// 38-dialog.js — C · Diálogo (Contrato C §5.5)
// Motor diálogo (#dialogRoot): mensaje → opciones → feedback → flujo.
// Lectura unifica cartel / tótem lore / ficha Lore. tryOpenTotem sigue siendo dispatcher de mundo.
(function (global) {
  'use strict';

  var MASKS = { lectura: 1, hablar: 1, terminal: 1, tramite: 1 };
  var MASK_LABEL = {
    lectura: 'Lectura',
    hablar: 'Hablar',
    terminal: 'Terminal',
    tramite: 'Trámite'
  };

  var scripts = Object.create(null);
  var FLAGS_KEY = 'lagrieta-dialog-flags';
  var flags = (function () {
    try {
      var raw = localStorage.getItem(FLAGS_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        return Object.assign(Object.create(null), parsed);
      }
    } catch (e) {}
    return Object.create(null);
  })();
  function persistDialogFlags() {
    try { localStorage.setItem(FLAGS_KEY, JSON.stringify(flags)); } catch (e) {}
  }
  var values = Object.create(null); // inputs de Trámite / formularios
  var props = [];

  // NPC de ventanilla (2026-12-25): empleado visible de la municipalidad que
  // atiende el trámite del expediente territorial. Cuerpo estático con idle
  // (sin IA de combate), anclado al mismo diálogo de la ventanilla.
  var ventanillaNpcs = [];
  var ventanillaAnimRunning = false;
  var ventanillaLastTs = 0;

  function ensureVentanillaAnimLoop() {
    if (ventanillaAnimRunning) return;
    ventanillaAnimRunning = true;
    function frame(ts) {
      var dt = ventanillaLastTs ?
        Math.min(0.05, (ts - ventanillaLastTs) / 1000) : 0.016;
      ventanillaLastTs = ts;
      for (var i = ventanillaNpcs.length - 1; i >= 0; i--) {
        var n = ventanillaNpcs[i];
        if (!n || !n.wrap || !n.wrap.parent) {
          ventanillaNpcs.splice(i, 1);
          continue;
        }
        var movingNow = false;
        try {
          var target = 0;
          var p = (typeof player !== 'undefined' && player && player.container) ?
            player.container.position : null;
          if (n.seated && n.clerk) {
            // Empleado de oficina: camina entre su silla y la ventanilla;
            // sentado solo gira hacia el jugador si atiende.
            var moodNow = officeClerkMoodNow(n.clerk);
            if (n.ref) n.ref.prompt = officeClerkPrompt(n.clerk);
            movingNow = stepOfficeClerkWalk(n, dt, moodNow, p);
            if (!movingNow && moodNow === 'atento' && p) {
              var wp = new THREE.Vector3();
              n.wrap.getWorldPosition(wp);
              var cdx = p.x - wp.x;
              var cdz = p.z - wp.z;
              if ((cdx * cdx + cdz * cdz) < 144) {
                target = Math.max(-0.7, Math.min(0.7, Math.atan2(cdx, cdz)));
              }
            }
          } else if (p) {
            var dx = p.x - n.wrap.position.x;
            var dz = p.z - n.wrap.position.z;
            if ((dx * dx + dz * dz) < 144) target = Math.atan2(dx, dz);
          }
          if (!movingNow) {
            var cur = n.wrap.rotation.y;
            var diff = target - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            n.wrap.rotation.y = cur + diff * Math.min(1, dt * 3.5);
          }
        } catch (e2) {}
        try {
          n.body.update(dt, {
            moving: movingNow,
            onGround: true,
            speedH: movingNow ? 1.15 : 0
          });
        } catch (e) {}
      }
      if (ventanillaNpcs.length) {
        requestAnimationFrame(frame);
      } else {
        ventanillaAnimRunning = false;
        ventanillaLastTs = 0;
      }
    }
    requestAnimationFrame(frame);
  }

  // Proxy invisible para que el raycast de diálogo encuentre el cuerpo:
  // las mallas de skin tienen raycast anulado (no robar rayos de bala).
  function addDialogHitProxy(wrap, height) {
    try {
      var h = height || 1.7;
      var mat = new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0, depthWrite: false
      });
      mat.colorWrite = false;
      var geo = new THREE.CapsuleGeometry(0.38, Math.max(0.5, h - 0.76), 4, 10);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'dialogHitProxy';
      mesh.position.y = h / 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      wrap.add(mesh);
    } catch (e) {}
  }

  function placeVentanillaNpc(factionKey, x, z, dialogId, prompt) {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) {
      return null;
    }
    if (typeof createBody !== 'function') return null;
    var SHIRTS = { peronia: 0xa53a3a, chetoslovakia: 0x3a5a8a, franjaDegrassa: 0xd6b73a };
    var body = null;
    try {
      body = createBody({
        mode: 'npc',
        bodyTypeId: 'normie',
        palette: { shirt: SHIRTS[factionKey] || 0xa53a3a },
        showGunStub: false,
        mountOnCharacter: true
      });
    } catch (e) { return null; }
    if (!body || !body.root) return null;
    var wrap = new THREE.Group();
    wrap.name = 'ventanillaNpc_' + factionKey;
    wrap.position.set(x, 0, z);
    wrap.add(body.root);
    addDialogHitProxy(wrap, 1.7);
    try { body.root.position.y = 0.02; } catch (e2) {}
    try { body.update(0.016, { moving: false, onGround: true }); } catch (e3) {}
    scene.add(wrap);
    var ref = attachPropMesh(wrap, {
      dialogId: dialogId || ('hub.ventanilla.' + factionKey),
      prompt: prompt || '[E] Ventanilla · Expediente territorial'
    });
    ventanillaNpcs.push({ wrap: wrap, body: body, ref: ref });
    ensureVentanillaAnimLoop();
    return ref;
  }

  // —— Empleados de oficina con humor (2026-12-25) ——
  // Tres ventanillas interiores (1 Territorio, 2 Documentos, 3 Crédito/
  // teletransporte), cada una con su empleado sentado en su estación de
  // trabajo. El humor por facción cicla entre atento/ocupado/café: solo
  // atiende cuando está atento; si no, el diálogo abre la excusa del momento.
  var OFFICE_MOOD_PROFILES = {
    peronia: { atento: 0.65, ocupado: 0.25, cafe: 0.10 },
    chetoslovakia: { atento: 0.40, ocupado: 0.40, cafe: 0.20 },
    franjaDegrassa: { atento: 0.50, ocupado: 0.20, cafe: 0.30 }
  };
  var OFFICE_MOOD_LINES = {
    peronia: {
      ocupado: 'El empleado está coreando una consigna y no escucha.',
      cafe: 'Pausa para mate y torta frita. La fila puede esperar.'
    },
    chetoslovakia: {
      ocupado: 'El empleado está revisando amenities y documentación preferente.',
      cafe: 'Pausa de spa laboral. Vuelva con turno (no hay turnos).'
    },
    franjaDegrassa: {
      ocupado: 'El empleado está renegociando el mate con la fila.',
      cafe: 'Salió a la feria dos minutos. Nadie sabe cuándo vuelve.'
    }
  };
  var OFFICE_MOOD_DURATION_MS = {
    atento: [60000, 120000],
    ocupado: [30000, 60000],
    cafe: [20000, 45000]
  };
  var OFFICE_CLERK_WINDOWS = [
    { num: 1, x: -2.5, label: 'Expediente territorial' },
    { num: 2, x: 0, label: 'Documentos' },
    { num: 3, x: 2.5, label: 'Crédito y teletransporte' }
  ];
  var OFFICE_CHAIR_Z = -11.35;
  var OFFICE_WINDOW_Z = -9.25;
  var OFFICE_SEAT_Y = 0.20;
  var officeClerks = [];

  function rollOfficeMood(factionKey) {
    var p = OFFICE_MOOD_PROFILES[factionKey] || OFFICE_MOOD_PROFILES.peronia;
    var r = Math.random();
    if (r < p.atento) return 'atento';
    if (r < p.atento + p.ocupado) return 'ocupado';
    return 'cafe';
  }

  function officeMoodDuration(mood) {
    var d = OFFICE_MOOD_DURATION_MS[mood] || OFFICE_MOOD_DURATION_MS.atento;
    return d[0] + Math.random() * (d[1] - d[0]);
  }

  function seededInitialMood(factionKey, winNum) {
    var hour = Math.floor(Date.now() / 3600000);
    var s = factionKey + ':' + winNum + ':' + hour;
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
    var p = OFFICE_MOOD_PROFILES[factionKey] || OFFICE_MOOD_PROFILES.peronia;
    var r = (h % 1000) / 1000;
    if (r < p.atento) return 'atento';
    if (r < p.atento + p.ocupado) return 'ocupado';
    return 'cafe';
  }

  function officeClerkFor(factionKey, winNum) {
    for (var i = 0; i < officeClerks.length; i++) {
      if (officeClerks[i].factionKey === factionKey &&
          officeClerks[i].windowNum === winNum) return officeClerks[i];
    }
    return null;
  }

  function officeClerkMoodNow(clerk) {
    if (!clerk) return 'atento';
    var now = Date.now();
    if (now >= clerk.moodUntil) {
      clerk.mood = rollOfficeMood(clerk.factionKey);
      clerk.moodUntil = now + officeMoodDuration(clerk.mood);
    }
    return clerk.mood;
  }

  function officeClerkPrompt(clerk) {
    var labels = { 1: 'Expediente territorial', 2: 'Documentos', 3: 'Crédito y teletransporte' };
    if (clerk.mood === 'ocupado') {
      return '[E] Ventanilla ' + clerk.windowNum + ' · (ocupado)';
    }
    if (clerk.mood === 'cafe') {
      return '[E] Ventanilla ' + clerk.windowNum + ' · (pausa café)';
    }
    return '[E] Ventanilla ' + clerk.windowNum + ' · ' + labels[clerk.windowNum];
  }

  function makeOfficeBell(winNum) {
    var g = new THREE.Group();
    g.name = 'officeBell' + winNum;
    var gold = new THREE.MeshStandardMaterial({
      color: 0xd4af37, metalness: 0.65, roughness: 0.35
    });
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.03, 12), gold);
    base.position.y = 0.015;
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    dome.position.y = 0.03;
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), gold);
    knob.position.y = 0.13;
    g.add(base);
    g.add(dome);
    g.add(knob);
    return g;
  }

  // Camina entre la silla (estación de trabajo) y el frente de la ventanilla,
  // rodeando el escritorio de costado para no atravesarlo. Devuelve true si
  // está en movimiento. Vuelve a la silla cuando deja de atender o el
  // jugador se aleja.
  function stepOfficeClerkWalk(entry, dt, mood, playerPos) {
    var clerk = entry.clerk;
    var wrap = entry.wrap;
    if (mood !== 'atento') clerk.walkToWindow = false;
    if (clerk.walkToWindow && playerPos) {
      var wp = new THREE.Vector3();
      wrap.getWorldPosition(wp);
      var pdx = playerPos.x - wp.x;
      var pdz = playerPos.z - wp.z;
      if ((pdx * pdx + pdz * pdz) > 144) clerk.walkToWindow = false;
    }
    var destX = clerk.windowX;
    var destZ = clerk.walkToWindow ? OFFICE_WINDOW_Z : OFFICE_CHAIR_Z;
    var dist = Math.sqrt(
      Math.pow(destX - wrap.position.x, 2) + Math.pow(destZ - wrap.position.z, 2));
    var targetY = (!clerk.walkToWindow && dist < 0.12) ? OFFICE_SEAT_Y : 0.02;
    wrap.position.y += (targetY - wrap.position.y) * Math.min(1, dt * 6);
    if (dist < 0.12) {
      if (!clerk.walkToWindow && !entry.sitOn) {
        try { entry.body.playEmote('sit'); } catch (e) {}
        entry.sitOn = true;
      }
      return false;
    }
    entry.sitOn = false;
    // Camino con índice de waypoint persistente por sentido: silla -> costado
    // -> ventanilla (y viceversa). Sin estado, el punto de costado se vuelve
    // su propio objetivo y el empleado camina en el lugar contra el mueble.
    var sideX2 = clerk.windowX + 1.15;
    var path = clerk.walkToWindow ? [
      { x: sideX2, z: OFFICE_CHAIR_Z },
      { x: sideX2, z: OFFICE_WINDOW_Z },
      { x: clerk.windowX, z: OFFICE_WINDOW_Z }
    ] : [
      { x: sideX2, z: OFFICE_WINDOW_Z },
      { x: sideX2, z: OFFICE_CHAIR_Z },
      { x: clerk.windowX, z: OFFICE_CHAIR_Z }
    ];
    var dirKey = clerk.walkToWindow ? 'out' : 'back';
    if (clerk._walkDir !== dirKey) {
      clerk._walkDir = dirKey;
      var bi = 0;
      var bd = Infinity;
      path.forEach(function (pp, ii) {
        var dd = Math.sqrt(
          Math.pow(pp.x - wrap.position.x, 2) + Math.pow(pp.z - wrap.position.z, 2));
        if (dd < bd) { bd = dd; bi = ii; }
      });
      clerk._wp = bi;
    }
    if (typeof clerk._wp !== 'number') clerk._wp = 0;
    while (clerk._wp < path.length &&
        Math.sqrt(Math.pow(path[clerk._wp].x - wrap.position.x, 2) +
          Math.pow(path[clerk._wp].z - wrap.position.z, 2)) < 0.15) {
      clerk._wp++;
    }
    var wpT = clerk._wp < path.length ?
      path[clerk._wp] : { x: destX, z: destZ };
    var mdx = wpT.x - wrap.position.x;
    var mdz = wpT.z - wrap.position.z;
    var mdist = Math.sqrt(mdx * mdx + mdz * mdz);
    if (mdist < 0.02) return true;
    var stepLen = Math.min(mdist, 1.15 * dt);
    wrap.position.x += (mdx / mdist) * stepLen;
    wrap.position.z += (mdz / mdist) * stepLen;
    var moveTarget = Math.atan2(mdx, mdz);
    var curR = wrap.rotation.y;
    var dR = moveTarget - curR;
    while (dR > Math.PI) dR -= Math.PI * 2;
    while (dR < -Math.PI) dR += Math.PI * 2;
    wrap.rotation.y = curR + dR * Math.min(1, dt * 8);
    return true;
  }

  function placeOfficeEmployees(factionKey, officeRoot) {
    if (!officeRoot || typeof THREE === 'undefined') return 0;
    if (typeof createBody !== 'function') return 0;
    var SHIRTS = { peronia: 0xa53a3a, chetoslovakia: 0x3a5a8a, franjaDegrassa: 0xd6b73a };
    var placed = 0;
    removeOfficeEmployees();
    OFFICE_CLERK_WINDOWS.forEach(function (win) {
      try {
        var body = createBody({
          mode: 'npc',
          bodyTypeId: 'normie',
          palette: { shirt: SHIRTS[factionKey] || 0xa53a3a },
          showGunStub: false,
          mountOnCharacter: true
        });
        if (!body || !body.root) return;
        var wrap = new THREE.Group();
        wrap.name = 'officeClerk' + win.num + '_' + factionKey;
        wrap.position.set(win.x, OFFICE_SEAT_Y, OFFICE_CHAIR_Z);
        wrap.add(body.root);
        // Sin trigger en el empleado: el prompt detras del mostrador
        // confundia y casi nunca era alcanzable. Entra por campanilla.
        officeRoot.add(wrap);
        try { body.playEmote('sit'); } catch (e) {}
        try { body.update(0.016, { moving: false, onGround: true }); } catch (e2) {}
        var clerk = {
          factionKey: factionKey,
          windowNum: win.num,
          wrap: wrap,
          body: body,
          ref: null,
          mood: seededInitialMood(factionKey, win.num),
          moodUntil: 0,
          rings: 0,
          windowX: win.x,
          walkToWindow: false
        };
        clerk.moodUntil = Date.now() + officeMoodDuration(clerk.mood);
        clerk.ref = null;
        // Campanilla de mostrador: tocarla llama al empleado; cuántas veces
        // haya que insistir depende de su humor (atento 1, ocupado 3, café 4).
        var bell = makeOfficeBell(win.num);
        bell.position.set(win.x, 1.08, -7.55);
        officeRoot.add(bell);
        clerk.bell = bell;
        // Hit generoso e invisible: apuntar al mostrador ya encuentra
        // la campanilla sin pelear con props vecinos.
        var bellHitMat = new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0, depthWrite: false
        });
        bellHitMat.colorWrite = false;
        var bellHit = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 8, 6), bellHitMat);
        bellHit.name = 'officeBellHit' + win.num;
        bellHit.position.set(win.x, 1.08, -7.55);
        officeRoot.add(bellHit);
        clerk.bellHit = bellHit;
        clerk.bellRef = attachPropMesh(bellHit, {
          dialogId: 'hub.bell' + win.num + '.' + factionKey,
          prompt: '[E] Campanilla · Ventanilla ' + win.num
        });
        officeClerks.push(clerk);
        ventanillaNpcs.push({ wrap: wrap, body: body, ref: null, clerk: clerk, seated: true });
        placed++;
      } catch (e3) {}
    });
    if (placed) ensureVentanillaAnimLoop();
    if (placed) loadMunicipalBoard(factionKey);
    return placed;
  }

  // —— Boletín municipal vivo + honor de facción ——
  // Los readables dinámicos de la oficina (cartelera, diario, directorio
  // y display de turno) leen el snapshot del host (tiles, cotización,
  // bóvedas, lugares) más el tablero verificado del servidor.
  var boardCache = { at: 0, faction: null, data: null, loading: false, syncing: false };

  // Reconciliacion de boveda: el saldo local (docs.credito.balance) pudo
  // crecer sin que reportVaultMovement llegara (deploy posterior, offline,
  // error tragado). Si el verificado del servidor va atras, se reporta
  // solo la diferencia que falta — nunca de mas: los retiros/gastos bajan
  // el saldo local pero no el historico verificado, asi que no re-suma.
  function syncVaultBalance() {
    if (boardCache.syncing) return;
    var board = boardCache.data;
    if (!board || !board.caller) return;
    var fk = null;
    var balance = 0;
    try {
      var inv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
      var cr = inv && inv.getCredito ? inv.getCredito() : null;
      if (!cr || !cr.balance) return;
      fk = cr.faction || currentOfficeFaction();
      balance = Math.floor(Number(cr.balance) || 0);
    } catch (eSync0) { return; }
    var verified = Math.floor(Number(board.caller.vault) || 0);
    var missing = balance - verified;
    if (missing <= 0) return;
    if (typeof firebase === 'undefined' || !firebase.functions) return;
    boardCache.syncing = true;
    try {
      firebase.functions().httpsCallable('reportVaultMovement')({
        currency: fk, delta: missing, reconcile: true
      }).then(function (res) {
        boardCache.syncing = false;
        boardCache.at = 0;
        boardCache.data = null;
        try {
          var vt2 = window.__lagrietaVaultTotals || (window.__lagrietaVaultTotals = {});
          var vaultNow = res && res.data &&
            Math.floor(Number(res.data.vault));
          vt2[fk] = (vaultNow != null && isFinite(vaultNow) && vaultNow >= 0)
            ? vaultNow
            : Math.max(0, Math.floor(Number(vt2[fk]) || 0) + missing);
        } catch (eVt2) {}
      }).catch(function (err) {
        boardCache.syncing = false;
        try {
          console.warn('[municipal] sync boveda fallo:', err && err.message);
        } catch (eSyncLog) {}
      });
    } catch (eSync1) { boardCache.syncing = false; }
  }

  function currentOfficeFaction() {
    if (officeClerks.length && officeClerks[0].factionKey) {
      return officeClerks[0].factionKey;
    }
    try {
      var inv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
      if (inv && inv.docs && inv.docs.pasaporte &&
          inv.docs.pasaporte.faction) return inv.docs.pasaporte.faction;
    } catch (eCf) {}
    return 'peronia';
  }

  function loadMunicipalBoard(fk) {
    if (!fk || boardCache.loading) return;
    if (boardCache.faction === fk && boardCache.data &&
        Date.now() - boardCache.at < 60000) return;
    if (typeof firebase === 'undefined' || !firebase.functions) return;
    boardCache.loading = true;
    try {
      firebase.functions().httpsCallable('getLeaderboard')({ faction: fk })
        .then(function (res) {
          boardCache.loading = false;
          if (res && res.data) {
            boardCache.data = res.data;
            boardCache.faction = fk;
            boardCache.at = Date.now();
            try {
              var bv = Math.floor(Number(res.data.vault));
              if (isFinite(bv) && bv >= 0) {
                var vt3 = window.__lagrietaVaultTotals ||
                  (window.__lagrietaVaultTotals = {});
                vt3[fk] = bv;
              }
            } catch (eBoardVault) {}
            syncVaultBalance();
          }
        })
        .catch(function () { boardCache.loading = false; });
    } catch (eBoard) { boardCache.loading = false; }
  }

  var vaultReadAt = 0;
  function refreshVaultMirror() {
    var now = Date.now();
    if (now - vaultReadAt < 60000) return;
    vaultReadAt = now;
    try {
      if (typeof LaGrietaTramites !== 'undefined' &&
          LaGrietaTramites.readVaultTotals) {
        LaGrietaTramites.readVaultTotals();
      }
    } catch (eRefreshVault) {}
  }

  function boardOf(fk) {
    loadMunicipalBoard(fk);
    refreshVaultMirror();
    return (boardCache.faction === fk) ? boardCache.data : null;
  }

  function municipalBulletinLines(fk, kind) {
    var pack = HUB_PACKS[fk] || HUB_PACKS.peronia;
    var B = null;
    try {
      if (typeof LaGrietaTramites !== 'undefined' &&
          LaGrietaTramites.bulletin) B = LaGrietaTramites.bulletin();
    } catch (eB) {}
    B = B || { counts: {}, fx: null, placeTiles: {}, vault: {}, machine: null };
    var counts = B.counts || {};
    var glyph = pack.ventanilla.currencyGlyph || '';
    var labelOf = {
      peronia: 'Peronia', chetoslovakia: 'Chetoslovaquia',
      franjaDegrassa: 'Franja Degrassa'
    };
    var totalTiles = 0;
    Object.keys(counts).forEach(function (k) { totalTiles += counts[k] || 0; });
    function moodTxt(n) {
      var c = officeClerkFor(fk, n);
      var m = c ? officeClerkMoodNow(c) : 'atento';
      return m === 'atento' ? 'atiende ahora'
        : (m === 'ocupado' ? 'ocupado (campanilla ×3)' : 'pausa café (campanilla ×4)');
    }
    function honorLines(maxN) {
      var board = boardOf(fk);
      if (!board || !board.entries || !board.entries.length) {
        return ['Honor municipal: cargando puntajes verificados…'];
      }
      var out = board.entries.slice(0, maxN).map(function (e, i) {
        return (i + 1) + '. ' + e.name + ' — ' + e.score + ' pts';
      });
      if (board.caller) {
        out.push('Vos: puesto ' + board.caller.rank + ' · ' +
          board.caller.score + ' pts (' + board.caller.tiles +
          ' reclamos, ' + board.caller.defenses + ' guardias, ' +
          board.caller.vault + ' a la bóveda)');
        try {
          var invC = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
          var crC = invC && invC.getCredito ? invC.getCredito() : null;
          if (crC && crC.balance > 0) {
            out.push('Guardado ahora en tu cuenta: ' + crC.balance + ' ' + glyph);
          }
        } catch (eCallerVault) {}
      }
      return out;
    }
    if (kind === 'number_display') {
      var freeWin = null;
      [1, 2, 3].forEach(function (n) {
        if (!freeWin && moodTxt(n) === 'atiende ahora') freeWin = n;
      });
      return ['#TURNO',
        freeWin ? ('VENTANILLA ' + freeWin + ' LIBRE')
          : 'SIN VENTANILLAS LIBRES',
        'Tocá la campanilla del mostrador si está en pausa.'];
    }
    if (kind === 'directory_sign') {
      return ['#DIRECTORIO',
        'Ventanilla 1 · Expediente territorial — ' + moodTxt(1),
        'Ventanilla 2 · Documentos — ' + moodTxt(2),
        'Ventanilla 3 · Crédito y teletransporte — ' + moodTxt(3),
        'Plaza: mercado al este · cabina Argentek al oeste · santuario junto a la puerta'];
    }
    if (kind === 'newspaper_open') {
      var vaultLeader = null, vaultBest = -1;
      Object.keys(labelOf).forEach(function (k) {
        var vv = B.vault[k] || 0;
        if (vv > vaultBest) { vaultBest = vv; vaultLeader = k; }
      });
      var domLine = vaultLeader && vaultBest > 0
        ? (vaultLeader === fk
            ? 'Tu facción lidera la bóveda municipal (' + vaultBest + ' ' + glyph + ')'
            : 'La bóveda la lidera ' + labelOf[vaultLeader] + ' (' + vaultBest + ' ' + glyph + ')')
        : 'La bóveda municipal está en cero: primer depósito, primer titular';
      var lujN = (B.placeTiles.lujania || {})[fk] || 0;
      var panN = (B.placeTiles.pandora || {})[fk] || 0;
      return ['#LA GACETA MUNICIPAL',
        domLine + '.',
        'Aura de Lujania para tu facción: ' + lujN + ' tiles. ' +
          'Pandora rinde para tu facción en ' + panN + ' tiles.',
        'Bóveda municipal: ' + (B.vault[fk] || 0) + ' ' + glyph +
          ' guardados por la facción.',
        'Honor municipal:'].concat(honorLines(3)).concat([
        pack.npc.quienSos || '']);
    }
    // notice_board (default): solo datos de tu faccion. Los tiles del
    // sector son los de la capital (siempre propios): no aportan nada.
    var lines = ['#BOLETÍN MUNICIPAL',
      pack.capital + ' · ' + (labelOf[fk] || fk),
      'Bóveda de tu facción: ' + (B.vault[fk] || 0) + ' ' + glyph];
    try {
      var invA = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
      var crA = invA && invA.getCredito ? invA.getCredito() : null;
      if (crA) {
        lines.push('Tu cuenta de crédito: deuda ' + crA.debt +
          ' · a favor ' + crA.balance + ' ' + glyph);
      }
    } catch (eAcct) {}
    lines.push('Honor municipal (reclamos, guardias y aportes a la bóveda):');
    return lines.concat(honorLines(5));
  }

  function registerOfficeDynamicScripts() {
    var titles = {
      notice_board: 'Cartelera municipal',
      newspaper_open: 'La Gaceta municipal',
      directory_sign: 'Directorio',
      number_display: 'Display de turno'
    };
    Object.keys(titles).forEach(function (kind) {
      register('office_dyn.' + kind, {
        mask: 'lectura',
        title: titles[kind],
        start: 'start',
        steps: {
          start: function () {
            var fk = currentOfficeFaction();
            return {
              message: municipalBulletinLines(fk, kind),
              options: [{ label: '[cerrar]', next: null }]
            };
          }
        }
      });
    });
  }

  function removeOfficeEmployees() {
    officeClerks.forEach(function (clerk) {
      try {
        var i = props.indexOf(clerk.ref);
        if (i > -1) props.splice(i, 1);
      } catch (e) {}
      try { if (clerk.body && clerk.body.dispose) clerk.body.dispose(); } catch (e2) {}
      try {
        if (clerk.wrap) {
          clerk.wrap.traverse(function (o) {
            if (o.geometry) o.geometry.dispose();
            if (o.material) o.material.dispose();
          });
        }
      } catch (e6) {}
      try {
        if (clerk.wrap && clerk.wrap.parent) clerk.wrap.parent.remove(clerk.wrap);
      } catch (e3) {}
      try {
        if (clerk.bellHit && clerk.bellHit.parent) clerk.bellHit.parent.remove(clerk.bellHit);
        if (clerk.bellHit && clerk.bellHit.geometry) clerk.bellHit.geometry.dispose();
      } catch (eBellHit) {}
      try {
        var bi = props.indexOf(clerk.bellRef);
        if (bi > -1) props.splice(bi, 1);
      } catch (e4) {}
      try {
        if (clerk.bell && clerk.bell.parent) clerk.bell.parent.remove(clerk.bell);
        if (clerk.bell) {
          clerk.bell.traverse(function (o) {
            if (o.geometry) o.geometry.dispose();
            if (o.material) o.material.dispose();
          });
        }
      } catch (e5) {}
    });
    officeClerks.length = 0;
    for (var j = ventanillaNpcs.length - 1; j >= 0; j--) {
      if (ventanillaNpcs[j].seated) ventanillaNpcs.splice(j, 1);
    }
  }

  var open = false;
  var currentScriptId = null;
  var currentScript = null;
  var currentStepId = null;
  var currentMask = 'lectura';
  var currentProp = null;
  var currentCartelRef = null; // adapter: cartel viejo abierto por Lectura
  var currentTotemRef = null;  // PR2 prep / toggle
  var returnPause = false;
  var closeReturnTo = null;    // 'loreBig' | 'pauseArgenlandia' | null
  var closeOnClose = null;
  var ownedByLore = false;
  var closingGuard = false;
  var currentPortraitId = null; // líder: media en Lectura
  var currentResolvedStep = null; // paso visible; los steps función se evalúan al renderizar
  // Hablar cabina: 1ª visita a un step de respuesta = mood del step;
  // 2ª pregunta (otra u otra vez la misma) en la misma apertura → hartado.
  var tutorAnswerCount = 0;
  var tutorVisitedSteps = Object.create(null);
  var typewriterTimer = null;
  var typewriterDone = true;
  var typewriterFullLines = null;
  var typewriterLineEls = null;
  var CARTEL_SCRIPT_ID = '__cartel.live';
  var LECTURA_SCRIPT_ID = '__lectura.live';

  var rootEl = null;
  var titleEl = null;
  var maskTagEl = null;
  var bodyEl = null;
  var optionsEl = null;
  var footEl = null;
  var hablarBustEl = null;

  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normalizeMask(m) {
    var key = String(m || 'lectura').toLowerCase();
    if (key === 'trámite' || key === 'tramite') return 'tramite';
    return MASKS[key] ? key : 'lectura';
  }

  function ensureDom() {
    rootEl = $('dialogRoot');
    if (!rootEl) return false;
    titleEl = $('dialogTitle');
    maskTagEl = $('dialogMaskTag');
    bodyEl = $('dialogBody');
    optionsEl = $('dialogOptions');
    footEl = $('dialogFoot');
    var panel = rootEl.querySelector('.dlg-panel');
    if (panel && !hablarBustEl) {
      hablarBustEl = panel.querySelector('.dlg-hablar-bust');
      if (!hablarBustEl) {
        hablarBustEl = document.createElement('div');
        hablarBustEl.className = 'dlg-hablar-bust';
        hablarBustEl.setAttribute('aria-hidden', 'true');
        panel.insertBefore(hablarBustEl, panel.firstChild);
      }
    }
    if (!rootEl._dlgWired) {
      rootEl._dlgWired = true;
      var closeBtn = $('dialogCloseBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () { closeDialog(); });
      }
      var backdrop = rootEl.querySelector('.dlg-backdrop');
      if (backdrop) {
        backdrop.addEventListener('click', function () { closeDialog(); });
      }
      if (bodyEl) {
        bodyEl.addEventListener('click', function () {
          if (open && currentMask === 'hablar' && !typewriterDone) {
            finishTypewriter();
          }
        });
      }
      document.addEventListener('keydown', function (ev) {
        if (!open || currentMask !== 'hablar' || typewriterDone) return;
        if (ev.key === ' ' || ev.key === 'Enter') {
          ev.preventDefault();
          finishTypewriter();
        }
      });
    }
    return true;
  }

  function resolveTutorForScript(script, step, stepId, prevStepId) {
    var mood = 'neutral';
    try {
      if (step && step.mood) mood = String(step.mood);
      else if (script && script.mood) mood = String(script.mood);
    } catch (eM) {}
    if (typeof LaGrietaTutorPortraits !== 'undefined' &&
        LaGrietaTutorPortraits.normalizeMood) {
      mood = LaGrietaTutorPortraits.normalizeMood(mood);
    } else {
      mood = String(mood || 'neutral').toLowerCase();
      if (mood !== 'amable' && mood !== 'hartado') mood = 'neutral';
    }

    var sid = stepId != null ? String(stepId) : '';
    var prev = prevStepId != null ? String(prevStepId) : '';
    var isGreeting = !sid || sid === 'hola';

    if (!isGreeting) {
      // Re-render del mismo step (typewriter/skip path no aplica; por si acaso):
      // no mutar contadores; conservar hartado si ya correspondía.
      if (prev && prev === sid) {
        if (tutorVisitedSteps[sid] && tutorAnswerCount > 1) mood = 'hartado';
        else if (tutorAnswerCount > 1) mood = 'hartado';
      } else {
        // Navegación real hacia una respuesta.
        // Hartado si: ya hubo otra respuesta antes, O este step ya se preguntó.
        var repeatTopic = !!tutorVisitedSteps[sid];
        var laterQuestion = tutorAnswerCount > 0;
        if (repeatTopic || laterQuestion) mood = 'hartado';
        tutorVisitedSteps[sid] = true;
        tutorAnswerCount += 1;
      }
    }

    var tutorId = null;
    try {
      if (script && script.tutorId) tutorId = script.tutorId;
      else if (script && script.factionKey &&
          typeof LaGrietaTutorPortraits !== 'undefined' &&
          LaGrietaTutorPortraits.tutorForFaction) {
        tutorId = LaGrietaTutorPortraits.tutorForFaction(script.factionKey);
      }
    } catch (eT) {}
    if (typeof LaGrietaTutorPortraits !== 'undefined' &&
        LaGrietaTutorPortraits.normalizeTutorId) {
      tutorId = LaGrietaTutorPortraits.normalizeTutorId(tutorId);
    }
    return { tutorId: tutorId, mood: mood };
  }

  // Interlocutor de Hablar: { kind:'tutor'|'machine'|'vendor', id, mood }.
  // Máquina y mercader usan el mood del step; el hartazgo por insistir es del tutor.
  function resolveSpeaker(script, step, stepId, prevStepId) {
    if (script && script.speaker) {
      return {
        kind: script.speaker,
        id: script.factionKey,
        mood: (step && step.mood) || script.mood || 'neutral'
      };
    }
    var tutorRef = resolveTutorForScript(script, step, stepId, prevStepId);
    return { kind: 'tutor', id: tutorRef.tutorId, mood: tutorRef.mood };
  }

  function portraitsFor(kind) {
    if (kind === 'machine') return global.LaGrietaMachinePortraits;
    if (kind === 'vendor') return global.LaGrietaVendorPortraits;
    return global.LaGrietaTutorPortraits;
  }

  function paintHablarBust(speaker) {
    if (!hablarBustEl) return;
    hablarBustEl.innerHTML = '';
    var portraits = portraitsFor(speaker.kind);
    if (!speaker.id || !portraits || !portraits.makePortraitCanvas) {
      hablarBustEl.hidden = true;
      return;
    }
    try {
      var canvas = portraits.makePortraitCanvas(speaker.id, speaker.mood, 5);
      if (!canvas) {
        hablarBustEl.hidden = true;
        return;
      }
      canvas.className = 'dlg-tutor-bust';
      canvas.setAttribute('aria-hidden', 'true');
      hablarBustEl.appendChild(canvas);
      hablarBustEl.hidden = false;
    } catch (eBust) {
      hablarBustEl.hidden = true;
    }
  }

  function stopTypewriter() {
    if (typewriterTimer != null) {
      try { clearTimeout(typewriterTimer); } catch (eTw) {}
      typewriterTimer = null;
    }
    typewriterDone = true;
    typewriterFullLines = null;
    typewriterLineEls = null;
    if (bodyEl) bodyEl.classList.remove('is-typing');
    if (optionsEl) optionsEl.classList.remove('is-waiting');
  }

  function finishTypewriter() {
    if (typewriterDone) return;
    if (typewriterTimer != null) {
      try { clearTimeout(typewriterTimer); } catch (eTw2) {}
      typewriterTimer = null;
    }
    if (typewriterLineEls && typewriterFullLines) {
      for (var i = 0; i < typewriterLineEls.length; i++) {
        if (typewriterLineEls[i]) {
          typewriterLineEls[i].textContent = typewriterFullLines[i] || '';
        }
      }
    }
    typewriterDone = true;
    typewriterFullLines = null;
    typewriterLineEls = null;
    if (bodyEl) bodyEl.classList.remove('is-typing');
    if (optionsEl) optionsEl.classList.remove('is-waiting');
  }

  function startHablarTypewriter(lines) {
    stopTypewriter();
    if (!bodyEl) return;
    var full = (lines || []).map(function (l) {
      return String(l == null ? '' : l);
    });
    bodyEl.innerHTML = '';
    var els = [];
    for (var i = 0; i < full.length; i++) {
      var el = document.createElement('div');
      el.className = 'dlg-line';
      el.textContent = '';
      bodyEl.appendChild(el);
      els.push(el);
    }
    if (full.length === 0 || full.every(function (s) { return !s; })) {
      typewriterDone = true;
      if (optionsEl) optionsEl.classList.remove('is-waiting');
      return;
    }
    typewriterDone = false;
    typewriterFullLines = full;
    typewriterLineEls = els;
    bodyEl.classList.add('is-typing');
    if (optionsEl) optionsEl.classList.add('is-waiting');

    var li = 0;
    var ci = 0;
    var CPS = 42; // chars / segundo aprox
    var delay = Math.max(12, Math.floor(1000 / CPS));

    function tick() {
      if (typewriterDone) return;
      if (li >= full.length) {
        finishTypewriter();
        return;
      }
      var text = full[li];
      if (ci >= text.length) {
        li += 1;
        ci = 0;
        typewriterTimer = setTimeout(tick, delay * 4);
        return;
      }
      // Avance por chunks cortos (más fluido que 1 char).
      var step = text.length - ci > 48 ? 3 : (text.length - ci > 16 ? 2 : 1);
      ci = Math.min(text.length, ci + step);
      if (els[li]) els[li].textContent = text.slice(0, ci);
      typewriterTimer = setTimeout(tick, delay);
    }
    typewriterTimer = setTimeout(tick, 30);
  }

  function toast(text) {
    if (!text) return;
    try {
      if (typeof lvToast === 'function') { lvToast(String(text)); return; }
      if (typeof showPlacementMessage === 'function') { showPlacementMessage(String(text)); return; }
    } catch (e) {}
    try { console.log('[dialog]', text); } catch (e2) {}
  }

  function applyFeedback(fb) {
    if (!fb || typeof fb !== 'object') return;
    if (fb.toast) toast(fb.toast);
    if (fb.flag) flags[String(fb.flag)] = true;
    if (fb.clearFlag) delete flags[String(fb.clearFlag)];
    if (fb.flag || fb.clearFlag) persistDialogFlags();
  }

  // Resultado de trámite persistente en el diálogo (éxito/fracaso legible
  // hasta elegir salir, sin depender de la duración del toast).
  function showTramiteResult(action, res, originId) {
    if (!res || !res.lines) return;
    var parts = String(action).split(':');
    // Viajes (máquina): el resultado vuelve al mismo diálogo. Si el jugador ya
    // lo cerró, alcanza con el toast del host.
    if (parts[0] !== 'tramite') {
      if (!open || !originId || currentScriptId !== originId) return;
      if ((res.ok && parts[0] !== 'fx') || !currentScript.resultStep) { closeDialog(); return; }
      setValue('res_title', res.title || 'Viaje rechazado');
      setValue('res_line1', res.lines[0] || '');
      setValue('res_line2', res.lines[1] || '');
      renderStep(currentScript.resultStep);
      return;
    }
    var winByKind = {
      territorio: 1, pasaporte: 2, mapaPapel: 2, credito: 3, teleporterRenew: 3
    };
    var winNum = winByKind[parts[1]] || (String(parts[1]).indexOf('credito') === 0 ? 3 : 1);
    setValue('res_title', res.title || (res.ok ? 'Trámite emitido' : 'Trámite rechazado'));
    setValue('res_line1', res.lines[0] || '');
    setValue('res_line2', res.lines[1] || '');
    openDialog('hub.ventanilla' + winNum + '.' + (parts[2] || ''), {
      force: true,
      step: res.ok ? 'tramiteOk' : 'tramiteFail'
    });
  }

  function runAction(action, originId) {
    if (!action) return;
    try {
      if (String(action).indexOf('housePosture:') === 0) {
        var modeP = String(action).split(':')[1];
        try {
          if (typeof player !== 'undefined' && player && player.container &&
              typeof factionAnchors !== 'undefined' && factionAnchors &&
              typeof setHivePosture === 'function') {
            var px3 = player.container.position.x, pz3 = player.container.position.z;
            var bestAP = null, bestAdp = 7;
            for (var aip = 0; aip < factionAnchors.length; aip++) {
              var ancp = factionAnchors[aip];
              if (!ancp || !ancp.alive || !ancp.pos) continue;
              var ddp = Math.hypot(ancp.pos.x - px3, ancp.pos.z - pz3);
              if (ddp < bestAdp) { bestAdp = ddp; bestAP = ancp; }
            }
            if (!bestAP) {
              if (typeof lvToast === 'function') lvToast('No hay casa cerca');
            } else {
              var pBandP = null;
              try { pBandP = player.faction || null; } catch (ePp) {}
              var bandToKeyP = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' };
              var aKeyP = bandToKeyP[String(bestAP.faction || '').toLowerCase()] || bestAP.faction;
              var pKeyP = bandToKeyP[String(pBandP || '').toLowerCase()] || pBandP;
              if (pKeyP && aKeyP && pKeyP !== aKeyP) {
                if (typeof lvToast === 'function') lvToast('Esa casa es de otra facción');
              } else {
                var resP = setHivePosture(bestAP, modeP);
                if (resP && resP.ok) {
                  var namesP = {
                    work: 'La colmena sale a cosechar', defend: 'Defensa activa: guardia y patrulla',
                    attack: '¡A atacar al rival!', friendly: 'Modo amistoso: sin peleas',
                    rest: 'La colmena descansa en la casa', recall: 'Todos a la caja'
                  };
                  if (typeof lvToast === 'function') {
                    lvToast((namesP[modeP] || 'Orden recibida') + ' (' + (resP.sent || 0) + ')');
                  }
                } else if (typeof lvToast === 'function') {
                  lvToast(resP && resP.reason === 'sin-objetivos' ? 'Sin objetivos al alcance' :
                    (modeP === 'work' ? 'Sin nodos al alcance de la casa' : 'La colmena no responde'));
                }
              }
            }
          }
        } catch (ePosture) {}
        return;
      }
      if (action === 'houseSendWorkers') {
        try {
          if (typeof player !== 'undefined' && player && player.container &&
              typeof factionAnchors !== 'undefined' && factionAnchors &&
              typeof sendHiveWorkersToWork === 'function') {
            var px2 = player.container.position.x, pz2 = player.container.position.z;
            var bestAw = null, bestAdw = 7;
            for (var aiw = 0; aiw < factionAnchors.length; aiw++) {
              var ancw = factionAnchors[aiw];
              if (!ancw || !ancw.alive || !ancw.pos) continue;
              var ddw = Math.hypot(ancw.pos.x - px2, ancw.pos.z - pz2);
              if (ddw < bestAdw) { bestAdw = ddw; bestAw = ancw; }
            }
            if (!bestAw) {
              if (typeof lvToast === 'function') lvToast('No hay casa cerca');
            } else {
              var pBandW = null;
              try { pBandW = player.faction || null; } catch (ePw) {}
              var bandToKeyW = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' };
              var aKeyW = bandToKeyW[String(bestAw.faction || '').toLowerCase()] || bestAw.faction;
              var pKeyW = bandToKeyW[String(pBandW || '').toLowerCase()] || pBandW;
              if (pKeyW && aKeyW && pKeyW !== aKeyW) {
                if (typeof lvToast === 'function') lvToast('Esa casa es de otra facción');
              } else {
                var resW = sendHiveWorkersToWork(bestAw);
                if (resW && resW.sent > 0) {
                  if (typeof lvToast === 'function') lvToast('La colmena sale a cosechar (' + resW.sent + ' obreros)');
                } else if (typeof lvToast === 'function') {
                  lvToast('Sin nodos al alcance de la casa');
                }
              }
            }
          }
        } catch (eSend) {}
        return;
      }
      if (String(action).indexOf('houseWithdraw:') === 0) {
        var wt = String(action).split(':')[1];
        try {
          if (typeof player !== 'undefined' && player && player.container &&
              player.inventory && typeof factionAnchors !== 'undefined' && factionAnchors) {
            var px = player.container.position.x, pz = player.container.position.z;
            var bestA = null, bestAd = 7;
            for (var ai = 0; ai < factionAnchors.length; ai++) {
              var anc = factionAnchors[ai];
              if (!anc || !anc.alive || !anc.pos) continue;
              var dd = Math.hypot(anc.pos.x - px, anc.pos.z - pz);
              if (dd < bestAd) { bestAd = dd; bestA = anc; }
            }
            if (!bestA) {
              if (typeof lvToast === 'function') lvToast('No hay casa cerca');
            } else {
              var pBand = null;
              try { pBand = player.faction || null; } catch (ePf) {}
              var bandToKey = { red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa' };
              var aKey = bandToKey[String(bestA.faction || '').toLowerCase()] || bestA.faction;
              var pKey = bandToKey[String(pBand || '').toLowerCase()] || pBand;
              if (pKey && aKey && pKey !== aKey) {
                if (typeof lvToast === 'function') lvToast('Esa casa es de otra facción');
              } else if (!bestA.stock || !(bestA.stock[wt] > 0)) {
                if (typeof lvToast === 'function') lvToast('Sin stock: los tuyos todavía no juntaron');
              } else {
                var want = bestA.stock[wt];
                bestA.stock[wt] = 0;
                var addedW = 0;
                try { addedW = player.inventory.addResource(wt, want) || 0; } catch (eAdd) { addedW = 0; }
                if (addedW < want) bestA.stock[wt] = want - addedW;
                if (addedW > 0) {
                  try { if (typeof hivePersistStockSnapshot === 'function') hivePersistStockSnapshot(); } catch (ePersistW) {}
                  try { if (typeof refreshAnchorCrateVisual === 'function') refreshAnchorCrateVisual(bestA); } catch (eCrateW) {}
                  try { if (typeof updateResourceHUD === 'function') updateResourceHUD(); } catch (eHud) {}
                  if (typeof lvToast === 'function') lvToast('+' + addedW + ' de la casa ' + (wt === 'wood' ? 'madera' : wt === 'stone' ? 'piedra' : 'metal'));
                } else if (typeof lvToast === 'function') {
                  lvToast('Mochila llena — quedó en la casa');
                }
              }
            }
          }
        } catch (eWithdraw) {}
        return;
      }
      if (action === 'houseWithdrawAll') {
        try {
          var ancWA = houseAnchorForDialog();
          if (!ancWA || !player || !player.inventory) {
            if (typeof lvToast === 'function') lvToast('No hay casa cerca');
          } else if (!houseAnchorOwnedByPlayer(ancWA)) {
            if (typeof lvToast === 'function') lvToast('Esa casa es de otra facción');
          } else {
            var partsW = [];
            var movedAll = 0;
            ['wood', 'stone', 'metal'].forEach(function (rt) {
              var wantW = Math.max(0,
                Math.floor(Number(ancWA.stock && ancWA.stock[rt]) || 0));
              if (!wantW) return;
              ancWA.stock[rt] = 0;
              var addedOne = 0;
              try {
                addedOne = player.inventory.addResource(rt, wantW) || 0;
              } catch (eAddW) { addedOne = 0; }
              if (addedOne < wantW) ancWA.stock[rt] = wantW - addedOne;
              if (addedOne > 0) {
                movedAll += addedOne;
                partsW.push('+' + addedOne + ' ' + rt);
              }
            });
            if (movedAll > 0) {
              try {
                if (typeof hivePersistStockSnapshot === 'function') {
                  hivePersistStockSnapshot();
                }
              } catch (ePW1) {}
              try {
                if (typeof refreshAnchorCrateVisual === 'function') {
                  refreshAnchorCrateVisual(ancWA);
                }
              } catch (ePW2) {}
              try {
                if (typeof updateResourceHUD === 'function') {
                  updateResourceHUD();
                }
              } catch (ePW3) {}
              if (typeof lvToast === 'function') {
                lvToast('Retiraste de la casa: ' + partsW.join(' · '));
              }
            } else if (typeof lvToast === 'function') {
              lvToast('Sin stock: los tuyos todavía no juntaron');
            }
          }
        } catch (eWithdrawAll) {}
        return;
      }
      if (action === 'houseDepositAll') {
        try {
          var ancD = houseAnchorForDialog();
          if (!ancD || !player || !player.inventory) {
            if (typeof lvToast === 'function') lvToast('No hay casa cerca');
          } else if (!houseAnchorOwnedByPlayer(ancD)) {
            if (typeof lvToast === 'function') lvToast('Esa casa es de otra facción');
          } else {
            var invD = player.inventory;
            var partsD = [];
            ancD.stock = ancD.stock || { wood: 0, stone: 0, metal: 0 };
            ['wood', 'stone', 'metal'].forEach(function (rt) {
              var amt = 0;
              try {
                amt = invD.countResource ?
                  Math.max(0, Math.floor(Number(invD.countResource(rt)) || 0)) : 0;
              } catch (eCnt) { amt = 0; }
              if (!amt) return;
              var movedD = 0;
              try {
                movedD = invD.removeResource ?
                  (invD.removeResource(rt, amt) || 0) : 0;
              } catch (eRem) { movedD = 0; }
              if (movedD > 0) {
                ancD.stock[rt] =
                  Math.max(0, Math.floor(Number(ancD.stock[rt]) || 0)) + movedD;
                partsD.push('+' + movedD + ' ' + rt);
              }
            });
            if (partsD.length) {
              try {
                if (typeof hivePersistStockSnapshot === 'function') {
                  hivePersistStockSnapshot();
                }
              } catch (ePD1) {}
              try {
                if (typeof refreshAnchorCrateVisual === 'function') {
                  refreshAnchorCrateVisual(ancD);
                }
              } catch (ePD2) {}
              try {
                if (typeof updateResourceHUD === 'function') {
                  updateResourceHUD();
                }
              } catch (ePD3) {}
              if (typeof lvToast === 'function') {
                lvToast('Depositaste en la casa: ' + partsD.join(' · '));
              }
            } else if (typeof lvToast === 'function') {
              lvToast('Tu mochila no trae madera, piedra ni metal');
            }
          }
        } catch (eDepositAll) {}
        return;
      }
      if (action === 'openWallet' || action === 'openDni') {
        if (typeof LaGrietaWallet !== 'undefined') {
          if (LaGrietaWallet.open) LaGrietaWallet.open();
          if (action === 'openDni' && LaGrietaWallet.openDni) LaGrietaWallet.openDni();
        }
        return;
      }
      if (String(action).indexOf('openMarket') === 0) {
        var mk = String(action);
        var faction = mk.indexOf(':') >= 0 ? mk.slice(mk.indexOf(':') + 1) : '';
        if (typeof LaGrietaMarket !== 'undefined' && LaGrietaMarket.open) {
          LaGrietaMarket.open(faction);
        } else if (typeof openMarket === 'function') {
          openMarket(faction);
        }
      }
      if (String(action).indexOf('gremioLab:') === 0) {
        var gMode = String(action).slice('gremioLab:'.length) || '1v1_melee';
        try { closeDialog(); } catch (eClose) {}
        function launchGremio() {
          if (typeof startGremioLabMatch === 'function') {
            startGremioLabMatch(gMode);
            return;
          }
          // Último recurso si la fase lab no expuso la API
          try { global.__gremioMatchPending = gMode; } catch (eP) {}
          if (typeof playLevel === 'function') {
            playLevel('combat_lab', { holdAtMenu: false, preserveInventory: true, gremioMatch: gMode });
          } else {
            toast('El gremio todavía no cargó. Probá desde el menú ⚔ Combat Lab.');
          }
        }
        try {
          if (typeof startGremioLabMatch === 'function') {
            launchGremio();
          } else if (typeof FPS !== 'undefined' && typeof FPS.ensureForLevel === 'function') {
            toast('Cargando jaula del gremio…');
            FPS.ensureForLevel('combat_lab').then(launchGremio).catch(function (err) {
              try { console.warn('gremio ensure', err); } catch (e) {}
              toast('No se pudo cargar la jaula del gremio.');
            });
          } else {
            launchGremio();
          }
        } catch (eG) {
          toast('No se pudo abrir la jaula del gremio.');
        }
        return;
      }
      if (String(action).indexOf('openVentanilla:') === 0) {
        var ventFaction = String(action).slice('openVentanilla:'.length);
        openDialog('hub.ventanilla1.' + ventFaction, { force: true });
        return;
      }
      if (String(action).indexOf('clerkNag:') === 0) {
        var nagParts = String(action).split(':');
        var nagClerk = officeClerkFor(nagParts[1], Number(nagParts[2]));
        if (nagClerk && Math.random() < 0.45) {
          nagClerk.mood = 'atento';
          nagClerk.moodUntil = Date.now() + 30000;
          nagClerk.rings = 0;
          nagClerk.walkToWindow = true;
          if (nagClerk.ref) nagClerk.ref.prompt = officeClerkPrompt(nagClerk);
          toast('Te atiende, de mala gana. Aprovechá los 30 segundos.');
        } else {
          toast('Nada. El empleado sigue en la suya.');
        }
        return;
      }
      if (String(action).indexOf('ringAgain:') === 0) {
        var rp = String(action).split(':');
        openDialog('hub.bell' + Number(rp[2]) + '.' + rp[1], { force: true });
        return;
      }
      if (String(action).indexOf('openWindow:') === 0) {
        var wp = String(action).split(':');
        var wNum = Number(wp[2]);
        var wClerk = officeClerkFor(wp[1], wNum);
        if (wClerk) {
          wClerk.rings = 0;
          wClerk.mood = 'atento';
          wClerk.moodUntil = Date.now() + 45000;
          wClerk.walkToWindow = true;
          if (wClerk.ref) wClerk.ref.prompt = officeClerkPrompt(wClerk);
        }
        openDialog('hub.ventanilla' + wNum + '.' + wp[1], { force: true });
        return;
      }
      // Trámites pagos de ventanilla y teletransporte (2026-12-25): la lógica
      // vive en el host de cuadrante (LaGrietaTramites), que está cargado
      // siempre que existe una plaza de capital.
      if (String(action).indexOf('tramite:') === 0 ||
          String(action).indexOf('teleport:') === 0 ||
          String(action).indexOf('teleportMission:') === 0 ||
          String(action).indexOf('placeTeleport:') === 0 ||
          String(action).indexOf('fx:') === 0) {
        var tramiteAction = String(action);
        var tramiteDown = {
          ok: false,
          title: 'Sin respuesta',
          lines: ['No se pudo completar la operación.', 'Probá de nuevo en unos segundos.']
        };
        if (typeof LaGrietaTramites !== 'undefined' && LaGrietaTramites.runAction) {
          var tramiteResult = null;
          try { tramiteResult = LaGrietaTramites.runAction(tramiteAction); } catch (e) {}
          if (tramiteResult && typeof tramiteResult.then === 'function') {
            tramiteResult.then(function (res) {
              showTramiteResult(tramiteAction, res, originId);
            }, function () {
              showTramiteResult(tramiteAction, tramiteDown, originId);
            });
          } else {
            showTramiteResult(tramiteAction, tramiteResult || tramiteDown, originId);
          }
        } else {
          toast('Los trámites no están disponibles en este modo.');
          if (originId) showTramiteResult(tramiteAction, tramiteDown, originId);
        }
        return;
      }
    } catch (e) {}
  }

  function register(id, script) {
    if (!id || !script || !script.steps) return false;
    scripts[String(id)] = script;
    return true;
  }

  function getScript(id) {
    return scripts[String(id)] || null;
  }

  function hasFlag(flag) {
    return !!flags[String(flag)];
  }

  function clearFlags() {
    flags = Object.create(null);
    persistDialogFlags();
  }

  function importFlags(incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    var changed = false;
    Object.keys(incoming).forEach(function (k) {
      if (incoming[k] && !flags[k]) {
        flags[k] = true;
        changed = true;
      }
    });
    if (changed) persistDialogFlags();
  }

  function getValue(id) {
    return values[String(id)];
  }

  function getValues() {
    return Object.assign({}, values);
  }

  function setValue(id, val) {
    if (id == null || id === '') return;
    values[String(id)] = val == null ? '' : String(val);
  }

  function clearValues() {
    values = Object.create(null);
  }

  function isOpen() { return !!open; }

  function interpolateText(text) {
    return String(text == null ? '' : text).replace(/\{\{(\w+)\}\}/g, function (_, id) {
      return values[id] != null ? String(values[id]) : '';
    });
  }

  function resolveStart(script, opts) {
    opts = opts || {};
    if (opts.step) return opts.step;
    var rules = script && script.startWhen;
    if (Array.isArray(rules)) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r && r.flag && hasFlag(r.flag) && r.step) return r.step;
      }
    }
    if (typeof script.start === 'function') {
      try { return script.start(flags, values) || 'start'; } catch (e) { return 'start'; }
    }
    return script.start || 'start';
  }

  function collectInputs(step) {
    var out = Object.create(null);
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (!inp || !inp.id) continue;
      var el = document.getElementById('dlg-input-' + inp.id);
      var raw = el ? String(el.value || '').trim() : '';
      out[inp.id] = raw;
    }
    return out;
  }

  function validateInputs(step, collected) {
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (!inp || !inp.id) continue;
      var required = inp.required !== false; // por defecto obligatorio
      if (required && !(collected[inp.id] && String(collected[inp.id]).length)) {
        return { ok: false, message: inp.requiredMessage || ('Completá: ' + (inp.label || inp.id)) };
      }
      if (inp.minLength && collected[inp.id] &&
          String(collected[inp.id]).length < inp.minLength) {
        return { ok: false, message: inp.requiredMessage || ('Mínimo ' + inp.minLength + ' caracteres') };
      }
    }
    return { ok: true };
  }

  function renderInputsHtml(step) {
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    if (!list.length) return '';
    return list.map(function (inp) {
      if (!inp || !inp.id) return '';
      var id = 'dlg-input-' + inp.id;
      var label = esc(inp.label || inp.id);
      var ph = esc(inp.placeholder || '');
      var prev = values[inp.id] != null ? esc(values[inp.id]) : '';
      var kind = inp.kind === 'textarea' ? 'textarea' : 'text';
      if (kind === 'textarea') {
        return '<label class="dlg-field">' +
          '<span class="dlg-field-label">' + label + '</span>' +
          '<textarea id="' + id + '" class="dlg-input" rows="3" placeholder="' + ph + '">' + prev + '</textarea>' +
          '</label>';
      }
      return '<label class="dlg-field">' +
        '<span class="dlg-field-label">' + label + '</span>' +
        '<input id="' + id + '" class="dlg-input" type="text" placeholder="' + ph + '" value="' + prev + '" autocomplete="off" />' +
        '</label>';
    }).join('');
  }

  function closeOtherOverlays(opts) {
    opts = opts || {};
    try {
      if (typeof cartelOpen !== 'undefined' && cartelOpen && typeof toggleCartel === 'function') {
        toggleCartel(false);
      }
    } catch (e) {}
    try {
      if (typeof totemOpen !== 'undefined' && totemOpen && typeof toggleTotem === 'function') {
        toggleTotem(false);
      }
    } catch (e) {}
    try {
      if (typeof invOpen !== 'undefined' && invOpen && typeof toggleInventory === 'function') {
        toggleInventory();
      }
    } catch (e) {}
    try {
      if (typeof marketOpen !== 'undefined' && marketOpen && typeof closeMarket === 'function') {
        closeMarket();
      }
    } catch (eMkt) {}
    // No cerrar ficha Lore si esta Lectura la posee (PR1).
    if (opts.skipLoreText) return;
    try {
      if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen()) {
        LaGrietaLore.closeText();
      }
    } catch (e) {}
  }

  function beginPause() {
    var pauseShown = false;
    try {
      pauseShown = typeof pauseMenu !== 'undefined' && pauseMenu &&
        pauseMenu.style.display !== 'none' && pauseMenu.style.display !== '';
    } catch (e) {}
    if (pauseShown) {
      returnPause = true;
      try { pauseMenu.style.display = 'none'; } catch (e2) {}
      try { isGamePaused = true; } catch (e3) {}
      try { document.exitPointerLock(); } catch (e4) {}
      return;
    }
    returnPause = false;
    if (typeof beginModalPause === 'function') beginModalPause();
    else {
      try { isGamePaused = true; } catch (e5) {}
      try { document.exitPointerLock(); } catch (e6) {}
    }
  }

  function endPause() {
    if (returnPause) {
      returnPause = false;
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
      } catch (e) {}
      return;
    }
    if (typeof endModalPause === 'function') endModalPause();
    else {
      try { isGamePaused = false; } catch (e2) {}
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e3) {}
    }
  }

  function applyCloseReturn(ret) {
    if (ret === 'loreBig') {
      try { isGamePaused = true; } catch (e) {}
      return;
    }
    if (ret === 'pauseArgenlandia') {
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
        if (typeof showPauseTab === 'function') showPauseTab('argenlandia');
      } catch (e2) {}
      return;
    }
    endPause();
  }

  function setOverLoreClass(on) {
    if (!ensureDom() || !rootEl) return;
    if (on) rootEl.classList.add('dlg-over-lore');
    else rootEl.classList.remove('dlg-over-lore');
  }

  function messageLines(step) {
    var out = [];
    if (!step) return out;
    if (Array.isArray(step.message)) {
      out = step.message.map(function (l) { return String(l == null ? '' : l); });
    } else if (step.message != null) {
      out = [String(step.message)];
    } else if (Array.isArray(step.lines)) {
      out = step.lines.map(function (l) { return String(l == null ? '' : l); });
    }
    // Casa faccional: mostrar el stock acopiado por la colmena de este ancla.
    try {
      if (currentScriptId === 'house_visit') {
        var anc = null;
        if (currentProp && currentProp.mesh && currentProp.mesh.userData &&
            currentProp.mesh.userData.factionAnchorRef) {
          anc = currentProp.mesh.userData.factionAnchorRef;
        }
        if (!anc && typeof factionAnchors !== 'undefined' && factionAnchors &&
            typeof player !== 'undefined' && player && player.container) {
          var px = player.container.position.x, pz = player.container.position.z;
          var bd = 7;
          for (var ai2 = 0; ai2 < factionAnchors.length; ai2++) {
            var aa = factionAnchors[ai2];
            if (!aa || !aa.alive || !aa.pos) continue;
            var dd2 = Math.hypot(aa.pos.x - px, aa.pos.z - pz);
            if (dd2 < bd) { bd = dd2; anc = aa; }
          }
        }
        if (anc) {
          var st = anc.stock || { wood: 0, stone: 0, metal: 0 };
          var postureName = 'Libre (según tarea)';
          try {
            var brP = (typeof getFactionBrain === 'function')
              ? (getFactionBrain(anc.id) || getFactionBrain(anc.faction)) : null;
            var postMap = {
              work: 'Trabajar', defend: 'Defensa', attack: 'Ataque',
              friendly: 'Amistoso', rest: 'Descanso'
            };
            if (brP && brP.memory && brP.memory.posture && postMap[brP.memory.posture]) {
              postureName = postMap[brP.memory.posture];
            }
          } catch (ePost) {}
          out.push('Postura de la colmena: ' + postureName);
          out.push('Acopiado en la casa: ' + (st.wood || 0) + ' madera · ' +
            (st.stone || 0) + ' piedra · ' + (st.metal || 0) + ' metal.');
        }
      }
    } catch (eStockLine) {}
    return out;
  }

  function renderStep(stepId) {
    if (!ensureDom() || !currentScript) return;
    var step = currentScript.steps[stepId];
    if (typeof step === 'function') {
      try { step = step(); } catch (eStep) {
        try { console.warn('[dialog] step', stepId, eStep); } catch (e) {}
        step = null;
      }
    }
    if (!step) {
      closeDialog();
      return;
    }
    currentResolvedStep = step;
    var prevStepId = currentStepId;
    currentStepId = stepId;
    currentMask = normalizeMask(step.mask || currentScript.mask || currentMask);

    rootEl.setAttribute('data-mask', currentMask);
    rootEl.setAttribute('aria-hidden', 'false');
    rootEl.classList.add('is-open');
    rootEl.style.display = 'block';

    if (titleEl) {
      titleEl.textContent = step.title || currentScript.title || MASK_LABEL[currentMask] || 'Diálogo';
    }
    if (maskTagEl) maskTagEl.textContent = MASK_LABEL[currentMask] || currentMask;

    if (currentMask === 'hablar') {
      paintHablarBust(resolveSpeaker(currentScript, step, stepId, prevStepId));
    } else {
      if (hablarBustEl) {
        hablarBustEl.innerHTML = '';
        hablarBustEl.hidden = true;
      }
    }

    var lines = messageLines(step).map(function (l) {
      return interpolateText(l);
    });
    stopTypewriter();
    if (bodyEl) {
      if (currentMask === 'hablar') {
        startHablarTypewriter(lines);
      } else {
        var html = '';
        // Lectura: retrato de líder (cartel). Hablar: busto tutor va en .dlg-hablar-bust.
        if (currentPortraitId &&
            typeof LaGrietaLeaderPortraits !== 'undefined' &&
            LaGrietaLeaderPortraits.makePortraitCanvas) {
          try {
            var pc = LaGrietaLeaderPortraits.makePortraitCanvas(currentPortraitId, 5);
            if (pc) {
              pc.className = 'dlg-portrait';
              pc.setAttribute('aria-hidden', 'true');
              html += '<div class="dlg-portrait-wrap"></div>';
            }
          } catch (ePort) {}
        }
        html += lines.map(function (l) {
          return '<div class="dlg-line">' + esc(l) + '</div>';
        }).join('');
        html += renderInputsHtml(step);
        bodyEl.innerHTML = html;
        if (currentPortraitId &&
            typeof LaGrietaLeaderPortraits !== 'undefined' &&
            LaGrietaLeaderPortraits.makePortraitCanvas) {
          try {
            var wrap = bodyEl.querySelector('.dlg-portrait-wrap');
            if (wrap) {
              var canvas = LaGrietaLeaderPortraits.makePortraitCanvas(currentPortraitId, 5);
              if (canvas) {
                canvas.className = 'dlg-portrait';
                wrap.appendChild(canvas);
              }
            }
          } catch (ePort2) {}
        }
      }
    }

    var opts = Array.isArray(step.options) ? step.options : [];
    if (optionsEl) {
      optionsEl.innerHTML = '';
      if (opts.length === 0) {
        // Caso mínimo = solo lectura: un botón Cerrar.
        var alone = document.createElement('button');
        alone.type = 'button';
        alone.className = 'dlg-opt';
        alone.textContent = step.closeLabel || 'Cerrar';
        alone.addEventListener('click', function () {
          applyFeedback(step.feedback);
          closeDialog();
        });
        optionsEl.appendChild(alone);
      } else {
        opts.forEach(function (opt, idx) {
          if (!opt) return;
          if (opt.header) {
            var hd = document.createElement('div');
            hd.className = 'dlg-opt-head';
            hd.textContent = String(opt.label != null ? opt.label : '');
            optionsEl.appendChild(hd);
            return;
          }
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dlg-opt';
          btn.textContent = String(opt.label != null ? opt.label : ('Opción ' + (idx + 1)));
          btn.addEventListener('click', function () { choose(idx); });
          optionsEl.appendChild(btn);
        });
      }
      if (currentMask === 'hablar' && !typewriterDone) {
        optionsEl.classList.add('is-waiting');
      }
    }

    if (footEl) {
      footEl.innerHTML = '';
      if (currentMask !== 'hablar') {
        var hint = document.createElement('div');
        hint.className = 'dlg-hint';
        if (step.inputs && step.inputs.length) {
          hint.textContent = 'Completá el campo · ESC cierra';
        } else if (opts.length > 0) {
          hint.textContent = 'ESC cierra · clic elige';
        } else {
          hint.textContent = 'ESC cierra';
        }
        footEl.appendChild(hint);
      }
    }

    // Foco al primer input (Trámite).
    try {
      if (step.inputs && step.inputs[0] && step.inputs[0].id) {
        var focusEl = document.getElementById('dlg-input-' + step.inputs[0].id);
        if (focusEl && typeof focusEl.focus === 'function') focusEl.focus();
      }
    } catch (eFocus) {}
  }

  function openDialog(scriptId, opts) {
    opts = opts || {};
    var script = getScript(scriptId);
    if (!script) {
      try { console.warn('[dialog] script missing:', scriptId); } catch (e) {}
      return false;
    }
    if (!ensureDom()) return false;

    if (open && currentScriptId === String(scriptId) && !opts.force) {
      closeDialog();
      return true;
    }
    if (open) closeDialog();

    closeOtherOverlays({ skipLoreText: !!opts.skipLoreText });
    closeReturnTo = opts.returnTo || null;
    closeOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    ownedByLore = !!opts.ownedByLore;

    if (closeReturnTo === 'loreBig') {
      returnPause = false;
      try { isGamePaused = true; } catch (e0) {}
      setOverLoreClass(true);
    } else if (closeReturnTo === 'pauseArgenlandia') {
      returnPause = false;
      setOverLoreClass(false);
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
      } catch (e1) {}
      try { isGamePaused = true; } catch (e2) {}
      try { document.exitPointerLock(); } catch (e3) {}
    } else {
      setOverLoreClass(false);
      beginPause();
    }

    currentScriptId = String(scriptId);
    currentScript = script;
    currentProp = opts.prop || null;
    currentMask = normalizeMask(opts.mask || script.mask || 'lectura');
    tutorAnswerCount = 0;
    tutorVisitedSteps = Object.create(null);
    open = true;
    try { global.openModal = 'dialog'; } catch (e4) {}

    var startId = resolveStart(script, opts);
    renderStep(startId);
    return true;
  }

  function closeDialog() {
    if (!open || closingGuard) return;
    closingGuard = true;
    open = false;
    currentScriptId = null;
    currentScript = null;
    currentStepId = null;
    currentResolvedStep = null;
    currentProp = null;
    currentCartelRef = null;
    currentTotemRef = null;
    currentPortraitId = null;
    tutorAnswerCount = 0;
    tutorVisitedSteps = Object.create(null);
    stopTypewriter();
    if (hablarBustEl) {
      hablarBustEl.innerHTML = '';
      hablarBustEl.hidden = true;
    }
    var ret = closeReturnTo;
    var cb = closeOnClose;
    closeReturnTo = null;
    closeOnClose = null;
    ownedByLore = false;
    if (rootEl) {
      rootEl.classList.remove('is-open');
      rootEl.classList.remove('dlg-over-lore');
      rootEl.style.display = 'none';
      rootEl.setAttribute('aria-hidden', 'true');
    }
    try {
      if (global.openModal === 'dialog') global.openModal = null;
    } catch (e) {}
    try { applyCloseReturn(ret); } catch (e2) {}
    try { if (typeof cb === 'function') cb(); } catch (e3) {}
    closingGuard = false;
  }

  // Lectura genérica (Lore ficha, cartel, tótem lore). Ephemeral script.
  function openLectura(opts) {
    opts = opts || {};
    if (!ensureDom()) return false;
    var title = opts.title != null ? String(opts.title) : 'Lectura';
    var raw = opts.lines != null ? opts.lines : opts.message;
    var lines;
    if (Array.isArray(raw)) {
      lines = raw.map(function (l) { return String(l == null ? '' : l); });
    } else if (raw != null) {
      lines = [String(raw)];
    } else {
      lines = ['(Sin texto)'];
    }
    var flagId = opts.flag ? String(opts.flag) : null;
    var portraitId = opts.portraitId ||
      (opts.prop && opts.prop.cartelRef && opts.prop.cartelRef.portraitId) ||
      null;
    currentPortraitId = portraitId || null;
    register(LECTURA_SCRIPT_ID, {
      mask: 'lectura',
      title: title,
      start: 'start',
      steps: {
        start: {
          title: title,
          message: lines,
          options: [],
          closeLabel: opts.closeLabel || 'Cerrar',
          feedback: flagId ? { flag: flagId } : null
        }
      }
    });
    return openDialog(LECTURA_SCRIPT_ID, {
      force: true,
      mask: 'lectura',
      returnTo: opts.returnTo || null,
      onClose: opts.onClose || null,
      ownedByLore: !!opts.ownedByLore,
      skipLoreText: !!opts.ownedByLore || !!opts.skipLoreText,
      prop: opts.prop || null
    });
  }

  // Adapter: cartel viejo → Lectura.
  function openFromCartel(ref, opts) {
    opts = opts || {};
    if (!ref) return false;
    if (!ensureDom()) return false;

    if (open && currentCartelRef === ref && !opts.force) {
      closeDialog();
      return true;
    }

    var block = (ref.detail && ref.detail.length)
      ? ref.detail
      : (ref.lines || []);
    var lines = (Array.isArray(block) ? block : []).map(function (l) {
      return String(l == null ? '' : l);
    });
    if (!lines.length) lines = ['(Cartel vacío)'];

    var title = ref.loreTitle || 'Cartel';
    var flagId = ref.loreId ? ('cartel_' + ref.loreId) : null;
    var userOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    try {
      if (ref.loreId && typeof LaGrietaLore !== 'undefined' && LaGrietaLore.notifyCartelOpened) {
        LaGrietaLore.notifyCartelOpened(ref);
      }
    } catch (e) {}

    var ok = openLectura({
      title: title,
      lines: lines,
      flag: flagId,
      force: true,
      portraitId: ref.portraitId || null,
      prop: { dialogId: LECTURA_SCRIPT_ID, cartelRef: ref, mask: 'lectura' },
      onClose: function () {
        currentCartelRef = null;
        currentPortraitId = null;
        if (userOnClose) try { userOnClose(); } catch (e2) {}
      }
    });
    if (ok) currentCartelRef = ref;
    return ok;
  }

  // Adapter: tótem de solo-lectura → Lectura. No absorber zone_switch / ancla / onActivate.
  function openFromTotem(tb, opts) {
    opts = opts || {};
    if (!tb) return false;
    if (!ensureDom()) return false;

    if (open && currentTotemRef === tb && !opts.force) {
      closeDialog();
      return true;
    }

    var block = (tb.detail && tb.detail.length) ? tb.detail : (tb.lines || []);
    var lines = (Array.isArray(block) ? block : []).map(function (l) {
      return String(l == null ? '' : l);
    });
    if (!lines.length) lines = ['(Tótem sin texto)'];

    var title = '🗿 Tótem';
    if (tb.role === 'key') title = '🗿 Tótem puzzle';
    else if (tb.role === 'faction_anchor') title = '🏴 Ancla de facción';

    var userOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    var ok = openLectura({
      title: title,
      lines: lines,
      force: true,
      prop: { dialogId: LECTURA_SCRIPT_ID, totemRef: tb, mask: 'lectura' },
      onClose: function () {
        currentTotemRef = null;
        if (userOnClose) try { userOnClose(); } catch (e2) {}
      }
    });
    if (ok) currentTotemRef = tb;
    return ok;
  }

  function getCurrentCartelRef() {
    return currentCartelRef;
  }

  function getCurrentTotemRef() {
    return currentTotemRef;
  }

  function isOwnedByLore() {
    return !!ownedByLore;
  }

  function choose(index) {
    if (!open || !currentScript || currentStepId == null) return false;
    if (currentMask === 'hablar' && !typewriterDone) {
      finishTypewriter();
      return false;
    }
    var step = currentResolvedStep;
    if (!step) return false;
    var opts = Array.isArray(step.options) ? step.options : [];
    var opt = opts[index];
    if (!opt) return false;

    // Rellenar: recolectar inputs si el paso tiene campos (siempre guardar lo tipeado).
    if (step.inputs && step.inputs.length) {
      var collected = collectInputs(step);
      Object.keys(collected).forEach(function (k) { setValue(k, collected[k]); });
      if (opt.requireInputs) {
        var check = validateInputs(step, collected);
        if (!check.ok) {
          toast(check.message || 'Completá el formulario');
          return false;
        }
      }
    }

    applyFeedback(opt.feedback || null);
    applyFeedback(step.feedbackOnChoose || null);

    var action = opt.action || (opt.feedback && opt.feedback.action) || null;
    var next = opt.next;
    if (opt.stayOpen && action) {
      var originId = currentScriptId;
      if (currentScript.pendingStep) renderStep(currentScript.pendingStep);
      runAction(action, originId);
      return true;
    }
    if (next == null || next === '' || next === 'end' || next === 'fin' || next === false) {
      applyFeedback(opt.feedbackClose || null);
      closeDialog();
      if (action) runAction(action);
      return true;
    }
    if (!currentScript.steps[next]) {
      toast('Fin del diálogo');
      closeDialog();
      if (action) runAction(action);
      return true;
    }
    renderStep(next);
    if (action) runAction(action);
    return true;
  }

  // —— Props in-world ——
  function makeFaceTexture(lines, accent) {
    var cols = Array.isArray(lines) ? lines.slice(0, 5).map(function (l) {
      return String(l == null ? '' : l);
    }) : ['Diálogo'];
    var w = 512, h = 320;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = accent === 'hablar' ? '#1a2430' : '#2a2218';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent === 'hablar' ? '#5a9ab8' : '#c4a574';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f0e2c0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px VT323, "Courier New", monospace';
    var padX = 40;
    var top = 70;
    var bottom = h - 70;
    var span = Math.max(1, cols.length - 1);
    for (var i = 0; i < cols.length; i++) {
      var y = cols.length === 1 ? h / 2 : top + (bottom - top) * (i / span);
      ctx.fillText(cols[i], padX, y, w - padX * 2);
    }
    ctx.fillStyle = accent === 'hablar' ? '#7ad4ff' : '#a89070';
    ctx.font = 'bold 28px VT323, "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('E · diálogo', w - 28, h - 28);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function placeProp(opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var dialogId = opts.dialogId || opts.scriptId;
    if (!dialogId || !getScript(dialogId)) {
      try { console.warn('[dialog] placeProp: script missing', dialogId); } catch (e) {}
      return null;
    }
    var mask = normalizeMask(opts.mask || getScript(dialogId).mask || 'lectura');
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var y = typeof opts.y === 'number' ? opts.y : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    var prompt = opts.prompt || (mask === 'hablar' ? '[E] Hablar' : '[E] Leer');
    var faceLines = opts.face || getScript(dialogId).face || [getScript(dialogId).title || 'Diálogo'];

    var g = new THREE.Group();
    var ref = {
      dialogId: String(dialogId),
      mask: mask,
      mesh: g,
      prompt: prompt,
      pos: new THREE.Vector3(x, y, z)
    };

    if (mask === 'hablar') {
      // NPC mock: cápsula + placa
      // Oleada 5: body / skin / paper-sign
      var bodyMat = materialCloneFromToken('faction-blue-world', { roughness: 0.7, metalness: 0.1 });
      bodyMat.emissive.setHex(identityTint('faction-blue-world', 0x102030));
      bodyMat.emissiveIntensity = 0.35;
      var torsoGeo = THREE.CapsuleGeometry
        ? new THREE.CapsuleGeometry(0.35, 0.9, 4, 8)
        : new THREE.CylinderGeometry(0.35, 0.38, 1.5, 10);
      var torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = 1.05;
      torso.castShadow = true;
      g.add(torso);
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        materialFromToken('skin', { roughness: 0.85 })
      );
      head.position.y = 1.95;
      head.castShadow = true;
      g.add(head);
      var tex = makeFaceTexture(faceLines, 'hablar');
      var plateMat = materialCloneFromToken('paper-sign', { roughness: 0.7 });
      plateMat.map = tex;
      plateMat.emissive.setHex(identityTint('faction-blue-world', 0x0a2030));
      plateMat.emissiveIntensity = 0.2;
      var plate = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.7),
        plateMat
      );
      plate.position.set(0, 2.55, 0.2);
      g.add(plate);
      ref.texture = tex;
    } else {
      // Lectura / terminal / trámite: LOOK cartel near (plaza cerca; sin LOD root huérfano).
      var usedLookCartel = false;
      try {
        var lookC = null;
        if (typeof meshPropFromLook === 'function') lookC = meshPropFromLook('cartel');
        if (!lookC && typeof meshNearFromLook === 'function') lookC = meshNearFromLook('cartel');
        if (lookC) {
          usedLookCartel = true;
          if (typeof adoptLookPropInto === 'function') adoptLookPropInto(lookC, g);
          else {
            while (lookC.children.length) {
              var ch = lookC.children[0];
              lookC.remove(ch);
              g.add(ch);
            }
            if (lookC.userData && lookC.userData.collideMesh) {
              g.userData.collideMesh = lookC.userData.collideMesh;
            }
          }
          var toRm = [];
          g.traverse(function (o) {
            if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' &&
                !(o.userData && o.userData.lookCollider)) toRm.push(o);
          });
          toRm.forEach(function (o) { if (o.parent) o.parent.remove(o); });
          var texL = makeFaceTexture(faceLines, mask);
          var faceMatL = materialCloneFromToken('paper-sign', { roughness: 0.75 });
          faceMatL.map = texL;
          faceMatL.emissive.setHex(identityTint('wood-prop', 0x1a1510));
          faceMatL.emissiveIntensity = 0.25;
          var faceL = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.72), faceMatL);
          faceL.position.set(0, 1.45, 0.07);
          g.add(faceL);
          ref.texture = texL;
          g.userData.lookId = 'cartel';
        }
      } catch (eLookHub) { usedLookCartel = false; }

      if (!usedLookCartel) {
        // Fallback oleada 5: poste + placa
        var frameMat = materialFromToken('wood-prop', { roughness: 0.88 });
        var poleMat = materialFromToken('wood-prop', { roughness: 0.9 });
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), poleMat);
        pole.position.set(0, 0.75, -0.12);
        pole.castShadow = true;
        g.add(pole);
        var base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 10), frameMat);
        base.position.set(0, 0.05, -0.12);
        g.add(base);
        var width = 1.6, height = 1.0;
        var plateY = 1.55;
        var frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, height + 0.1, 0.07), frameMat);
        frame.position.set(0, plateY, 0);
        frame.castShadow = true;
        g.add(frame);
        var tex = makeFaceTexture(faceLines, mask);
        var faceMat = materialCloneFromToken('paper-sign', { roughness: 0.75 });
        faceMat.map = tex;
        faceMat.emissive.setHex(identityTint('wood-prop', 0x1a1510));
        faceMat.emissiveIntensity = 0.25;
        var face = new THREE.Mesh(
          new THREE.PlaneGeometry(width, height),
          faceMat
        );
        face.position.set(0, plateY, 0.04);
        g.add(face);
        ref.texture = tex;
      }
    }

    g.position.set(x, y, z);
    g.rotation.y = rotY;
    g.name = 'DialogProp';
    g.isStatic = true;
    g.userData.isDialogProp = true;
    g.userData.dialogRef = ref;
    g.userData.solid = true;
    try {
      g.updateMatrixWorld(true);
      g.userData.worldBoundingBox = new THREE.Box3().setFromObject(g, true);
    } catch (e) {}

    scene.add(g);
    if (typeof collidableObjects !== 'undefined' && collidableObjects.indexOf(g) === -1) {
      collidableObjects.push(g);
    }
    props.push(ref);
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
        FPSAI.pois.attachWorldProp(g, {
          mask: mask,
          dialogId: dialogId,
          factionKey: opts.factionKey || opts.faction || null
        });
      }
    } catch (ePoi) {}
    return ref;
  }

  function clearProps() {
    if (open) closeDialog();
    ventanillaNpcs.forEach(function (n) {
      try { if (n.body && n.body.dispose) n.body.dispose(); } catch (e) {}
    });
    ventanillaNpcs.length = 0;
    props.slice().forEach(function (p) {
      try {
        if (!p || !p.mesh) return;
        try {
          if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.detachMesh === 'function') {
            FPSAI.pois.detachMesh(p.mesh);
          }
        } catch (eDet) {}
        scene.remove(p.mesh);
        var i = collidableObjects.indexOf(p.mesh);
        if (i > -1) collidableObjects.splice(i, 1);
        if (p.texture) p.texture.dispose();
        p.mesh.traverse(function (o) {
          if (o.material) {
            if (o.material.map) o.material.map.dispose();
            o.material.dispose();
          }
          if (o.geometry) o.geometry.dispose();
        });
      } catch (e) {}
    });
    props.length = 0;
  }

  function rayHitProp(maxDist) {
    if (typeof camera === 'undefined' || !camera || !props.length) return null;
    var dist = typeof maxDist === 'number' ? maxDist : 4.2;
    var o = new THREE.Vector3();
    camera.getWorldPosition(o);
    var d = camera.getWorldDirection(new THREE.Vector3());
    var ray = new THREE.Raycaster(o, d, 0.1, dist);
    var hits = ray.intersectObjects(props.map(function (p) { return p.mesh; }), true);
    for (var i = 0; i < hits.length; i++) {
      var node = hits[i].object;
      while (node) {
        if (node.userData && node.userData.dialogRef) return node.userData.dialogRef;
        node = node.parent;
      }
    }
    return null;
  }

  function tryOpenDialog() {
    var ref = rayHitProp(4.2);
    if (!ref) return false;
    // Cabina informes A/C/D: misma vía que carteles (lore markRead + Lectura).
    if (ref.openAsCartel) {
      return openFromCartel(ref, { force: true });
    }
    return openDialog(ref.dialogId, { prop: ref, mask: ref.mask });
  }

  function dialogLookPrompt() {
    var ref = rayHitProp(4.2);
    if (!ref) return '';
    return ref.prompt || '[E] Diálogo';
  }

  // —— Capital hub §5.4 (plaza: mismos slots, copy por facción) ——
  // Relativo al cartel de bienvenida (cx, cz). En capital la plaza vive
  // delante del municipio (getGovCapitalLayout); 34-host puede pasar slots.
  // Default (si el host no pasa getGovCapitalLayout().hub):
  // puesto espejo este del mástil — mismos números que gov infoBoothOuter/anchorGap.
  var HUB_SLOTS = {
    ventanilla: { dx: -5.2, dz: 3.2, rotY: 0 },
    npc: { dx: 2.6, dz: 3.2, rotY: 0 },
    puesto: { dx: 9.5, dz: 14, rotY: -Math.PI / 2 },
    teleporter: { dx: -3.6, dz: 6.8, rotY: 0 },
    santuario: { dx: 3.6, dz: 6.8, rotY: 0 }
  };

  var HUB_PACKS = {
    peronia: {
      key: 'peronia',
      capital: 'Conurbano Profundo',
      ventanilla: {
        face: ['VENTANILLA', 'Expediente territorial', 'E · trámite'],
        title: 'Ventanilla · Municipalidad',
        prompt: '[E] Ventanilla · Expediente territorial',
        currency: 'Peronios',
        currencyGlyph: '₱',
        ask: 'Pasá. Trámites pagos con Peronios. Sin expediente territorial no se registra ningún reclamo.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. reclamo cable / apodo',
        done: 'Anotado en el libro. Sin cola digital todavía — esto es Conurbano Profundo.',
        toast: 'Trámite Conurbano OK'
      },
      npc: {
        tutorId: 'marito',
        face: ['Marito', '¿Todo bien?', 'E · charlar'],
        title: 'Marito',
        prompt: '[E] Hablar',
        hola: 'Che, bienvenido al Conurbano Profundo. Acá la plaza siempre tiene gente. ¿Qué necesitás?',
        quienSos: 'Soy Marito. Estoy en la cabina para ayudarte. ¿Qué necesitás saber?',
        mirar: 'El ancla del medio es lo nuestro. Las puertas llevan a pelear tiles. La oficina adentro atiende trámites; afuera, el cartel de trámites de la cabina resume el reclamo de tiles.',
        laburo: 'Laburo de oficina, después. La plata rápida es el gremio de barras bravas: 1v1 a piñas, cinturón cerrado. Después vienen más modos.',
        toast: 'Charla con Marito'
      },
      puesto: {
        face: ['Feria Peronia', 'Peronios', 'E · mercado'],
        title: 'Doña Rosa · Feria Peronia',
        prompt: '[E] Hablar con Doña Rosa',
        hola: 'Pasá, corazón, que acá no se le niega nada a nadie. Bueno, fiado sí.',
        quienSos: 'Doña Rosa. Este puesto lo armó mi vieja con dos cajones y una sombrilla. Compro recursos y vendo de todo un poco.',
        toast: 'Chau, Doña Rosa'
      },
      maquina: {
        prompt: '[E] Hablar con la máquina',
        hola: 'Bzzt… hola, compañero. Cabina Argentek, atada con alambre pero andando. ¿A dónde te mando?',
        estado: 'Mantenimiento: parcheada. Tengo cinta en el tablero, un cable pelado y una caja de madera que hace de repuesto. Nunca perdí a nadie. Que yo sepa.'
      },
      santuario: {
        name: 'La Efita del Conurbano',
        prompt: '[E] Santuario de Efita',
        hola: 'Pasá, compañero. Acá se reza bajito y se milagrea fuerte.',
        topic: 'Efita heredó la fe de Lujania: cada tile que tu facción reclame allá agranda su bendición sobre nuestras casas territoriales.'
      }
    },
    chetoslovakia: {
      key: 'chetoslovakia',
      capital: 'Cheto Hills',
      ventanilla: {
        face: ['VENTANILLA', 'Expediente territorial', 'E · trámite'],
        title: 'Ventanilla · Consulado',
        prompt: '[E] Ventanilla · Expediente territorial',
        currency: 'Chetodólares',
        currencyGlyph: 'C$',
        ask: 'Buenos días. Trámites pagos con Chetodólares. Sin expediente territorial no se registra ningún reclamo.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. amenities / consulta',
        done: 'Quedó registrado. Preferente o no, el sistema es el mismo.',
        toast: 'Trámite Cheto Hills OK'
      },
      npc: {
        tutorId: 'alexander',
        face: ['Alexander', '¿Amenities?', 'E · charlar'],
        title: 'Alexander',
        prompt: '[E] Hablar',
        hola: 'Bienvenido a Cheto Hills. Mantengamos el orden. ¿En qué lo ayudo?',
        quienSos: 'Alexander, informes de plaza. Estoy para ayudarte. ¿Qué necesita saber?',
        mirar: 'Vidrio, fila y ancla cuidada. Las puertas son para el territorio; la oficina adentro atiende trámites. El cartel de trámites de esta cabina resume cómo reclamar un tile.',
        laburo: 'El cowork llega después. La vía rápida de ingresos: gremio de barras bravas — 1v1 a piñas, sin armas en el cinturón. Después vienen más modos.',
        toast: 'Charla con Alexander'
      },
      puesto: {
        face: ['Boutique', 'Chetodólares', 'E · mercado'],
        title: 'Valeria · Boutique Cheto Hills',
        prompt: '[E] Hablar con Valeria',
        hola: 'Bienvenido a la boutique. Todo lo que ves es selección premium. ¿Qué estás buscando?',
        quienSos: 'Valeria, atención personalizada. Tomamos recursos en parte de pago y ofrecemos equipo de primera línea.',
        toast: 'Gracias por su visita'
      },
      maquina: {
        prompt: '[E] Hablar con la máquina',
        hola: 'Buenos días. Cabina Argentek, servicio ejecutivo. Seleccione su destino.',
        estado: 'Mantenimiento: impecable. Service al día, vidrios sin una marca y LED calibrados esta mañana. Le agradezco no apoyar los dedos.'
      },
      santuario: {
        name: 'Jebús de las Colinas',
        prompt: '[E] Santuario de Jebús',
        hola: 'Bienvenido al santuario. Todo premium: hasta la fe, con vista al lago.',
        topic: 'Jebús no hace milagros gratis, pero sí auspicia: los tiles reclamados en Lujania por tu facción agrandan el aura que protege tus casas.'
      }
    },
    franjaDegrassa: {
      key: 'franjaDegrassa',
      capital: 'Villa Esperanza',
      ventanilla: {
        face: ['VENTANILLA', 'Expediente territorial', 'E · trámite'],
        title: 'Ventanilla · Junta vecinal',
        prompt: '[E] Ventanilla · Expediente territorial',
        currency: 'Grassos',
        currencyGlyph: 'G$',
        ask: 'Pasá. Trámites pagos con Grassos. Sin expediente territorial no se registra ningún reclamo.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. queja al cable / apodo',
        done: 'Listo, quedó en la carpeta de la junta. Sin economía todavía.',
        toast: 'Trámite Villa Esperanza OK'
      },
      npc: {
        tutorId: 'braian',
        face: ['Braian', '¿Todo piola?', 'E · charlar'],
        title: 'Braian',
        prompt: '[E] Hablar',
        hola: 'Ey. Primera vez en Esperanza, ¿no? Acá sobrevivimos con estilo. ¿Qué buscás?',
        quienSos: 'Braian. Estoy para ayudarte, ¿qué necesitás saber?',
        mirar: 'Ancla al medio, puertas a pelear tiles, junta adentro del edificio. La feria compra recursos del afuera y vende mejoras. El cartel de trámites de la cabina resume el reclamo de tiles.',
        laburo: 'El taller llega. Mientras, la plata rápida es el gremio de barras bravas: 1v1 a piñas, cinturón trabado. Después vienen más modos.',
        toast: 'Charla con Braian'
      },
      puesto: {
        face: ['Trueque', 'Grassos', 'E · mercado'],
        title: 'Tito · Trueque Villa Esperanza',
        prompt: '[E] Hablar con Tito',
        hola: 'Qué hacés, fiera. Traé lo que juntaste afuera y algo arreglamos.',
        quienSos: 'Tito, el del trueque. Lo que a vos te sobra a otro le falta: yo estoy en el medio y me quedo con un vuelto.',
        toast: 'Nos vemos, Tito'
      },
      maquina: {
        prompt: '[E] Hablar con la máquina',
        hola: 'Ey… krrk… ¿me escuchás? Cabina Argentek. Si la antena aguanta, te llevo.',
        estado: 'Mantenimiento: improvisada. Chapa de un techo, nylon por si llueve y una antena que enderezan a los golpes. Mientras parpadee en ámbar, ando.'
      },
      santuario: {
        name: 'El Guachito de la Esperanza',
        prompt: '[E] Santuario del Guachito',
        hola: 'Ey, fiera. El Guacho escucha... si hay cinta roja de por medio.',
        topic: 'El Guachito cuida a los suyos: cada tile reclamado en Lujania agranda el círculo bendito alrededor de nuestras casas.'
      }
    }
  };

  function normalizeHubFaction(key) {
    if (!key) return null;
    var k = String(key);
    if (HUB_PACKS[k]) return k;
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.normalize) {
        var n = global.LaGrietaFactions.normalize(k);
        if (HUB_PACKS[n]) return n;
      }
    } catch (e) {}
    return null;
  }

  function capitalFactionFor(quadrantId, placeId) {
    var caps = null;
    try {
      caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
    } catch (e) { caps = null; }
    if (!caps) return null;
    var found = null;
    Object.keys(caps).forEach(function (k) {
      if (found) return;
      var c = caps[k];
      if (!c) return;
      if (quadrantId && c.quadrant === quadrantId) found = k;
      else if (placeId && c.place === placeId) found = k;
    });
    return normalizeHubFaction(found);
  }

  // —— Mercader de puesto (hablar) ——
  // Saldo, nivel, tarifas y ofertas se leen de LaGrietaMarket en cada step.
  function marketVendorScript(fk, pack) {
    var p = pack.puesto;
    var RES_LABEL = { wood: 'Madera', stone: 'Piedra', metal: 'Metal' };
    var openOpt = {
      label: 'Comprar o vender',
      next: null,
      action: 'openMarket:' + fk,
      feedback: { flag: 'hub_puesto_ok_' + fk }
    };
    var backOpt = { label: 'Volver', next: 'hola' };
    function market() { return global.LaGrietaMarket || null; }
    function summary() {
      var m = market();
      return m && m.summary ? m.summary(fk) : null;
    }
    function closedStep() {
      return {
        mood: 'hartado',
        message: ['Ahora no puedo atenderte. Volvé en un rato.'],
        options: [{ label: 'Chau.', next: null }]
      };
    }
    return {
      mask: 'hablar',
      speaker: 'vendor',
      factionKey: fk,
      title: p.title,
      face: p.face,
      start: 'hola',
      steps: {
        hola: function () {
          var s = summary();
          if (!s) return closedStep();
          return {
            mood: 'amable',
            message: [
              p.hola,
              'Tenés ' + s.currency + ' ' + s.currencyGlyph + ' (' + s.currencyName +
                '). Mercado nivel ' + s.level + ' · ' + s.levelName + '.'
            ],
            options: [
              openOpt,
              { label: '¿Qué vendés?', next: 'ofertas' },
              { label: '¿Qué me comprás?', next: 'compra' },
              { label: '¿Cómo sube el mercado?', next: 'nivel' },
              { label: '¿Quién sos?', next: 'quienSos' },
              { label: 'Chau.', next: null, feedback: { toast: p.toast } }
            ]
          };
        },
        ofertas: function () {
          var m = market();
          var list = m && m.offers ? m.offers(fk) : [];
          if (!list.length) return closedStep();
          return {
            mood: 'neutral',
            message: ['Esto es lo que hay hoy:'].concat(list.map(function (o) {
              return '· ' + o.name + ' — ' + o.priceTxt + ' (' + o.status + ')';
            })),
            options: [openOpt, backOpt]
          };
        },
        compra: function () {
          var s = summary();
          if (!s) return closedStep();
          var total = 0;
          var lines = Object.keys(RES_LABEL).map(function (rk) {
            var have = s.resources[rk] || 0;
            var price = s.sellPrices[rk] || 0;
            total += have * price;
            return '· ' + RES_LABEL[rk] + ': pago ' + price + ' ' + s.currencyGlyph +
              ' por unidad. Tenés ' + have + '.';
          });
          return {
            mood: total > 0 ? 'amable' : 'neutral',
            message: ['Te compro recursos:'].concat(lines, total > 0 ?
              'Por todo lo que traés te doy ' + total + ' ' + s.currencyGlyph + '.' :
              'Hoy no traés nada para vender. Juntá afuera de ' + pack.capital + ' y volvé.'),
            options: [openOpt, backOpt]
          };
        },
        nivel: function () {
          var s = summary();
          if (!s) return closedStep();
          return {
            mood: 'neutral',
            message: [
              'Nivel ' + s.level + ' · ' + s.levelName + '. Operaciones: ' + s.trades + '.',
              s.maxed ?
                'El mercado está al máximo: ya tenés todo desbloqueado.' :
                'Cada compra y cada venta suma. Vas ' + s.xp + ' de ' + s.nextXp +
                  ' para desbloquear más ofertas.'
            ],
            options: [openOpt, backOpt]
          };
        },
        quienSos: {
          mood: 'amable',
          message: [p.quienSos],
          options: [openOpt, backOpt]
        }
      }
    };
  }

  // —— Máquina de teletransporte (hablar) ——
  // La validación y el cobro ocurren en LaGrietaTramites.teleportToCapital;
  // acá solo se muestra el estado actual y se elige destino.
  function teleporterMachineScript(fk, pack) {
    var q = pack.maquina;
    var glyph = pack.ventanilla.currencyGlyph || '';
    var scriptId = 'hub.teleporter.' + fk;
    var caps = (global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS) || {};
    var qid = caps[fk] && caps[fk].quadrant;
    var backOpt = { label: 'Volver', next: 'hola' };

    function permit() {
      var api = global.LaGrietaTramites;
      if (!api || !api.machineState) return { ok: false, text: 'sin conexión con el registro' };
      var st = api.machineState(qid);
      if (!st) return { ok: false, pending: true, text: 'consultando el registro…' };
      if (st.error) return { ok: false, text: 'sin conexión con el registro' };
      if (st.validUntil > Date.now()) {
        return { ok: true, text: 'vigente hasta ' + new Date(st.validUntil).toLocaleString('es-AR') };
      }
      return { ok: false, text: st.validUntil ? 'vencida' : 'nunca emitida' };
    }

    // Refresca en segundo plano y redibuja solo si el texto visible cambió.
    function refreshPermit() {
      var api = global.LaGrietaTramites;
      if (!api || !api.refreshMachineState) return;
      var before = permit().text;
      api.refreshMachineState(qid, function () {
        if (!open || currentScriptId !== scriptId || permit().text === before) return;
        if (currentStepId === 'hola' || currentStepId === 'requisitos' ||
            currentStepId === 'estado') renderStep(currentStepId);
      });
    }

    function travelOptions() {
      return Object.keys(HUB_PACKS).filter(function (k) { return k !== fk; }).map(function (k) {
        var fare = (typeof invTeleportFare === 'function' && caps[k]) ?
          invTeleportFare(qid, caps[k].quadrant) : 0;
        return {
          label: 'Viajar a ' + HUB_PACKS[k].capital + (fare ? ' · ' + fare + ' ' + glyph : ''),
          next: null,
          action: 'teleport:' + k,
          stayOpen: true
        };
      });
    }

    return {
      mask: 'hablar',
      speaker: 'machine',
      factionKey: fk,
      title: 'Cabina Argentek · ' + pack.capital,
      face: ['TELEPORTE', pack.capital, 'E · viajar'],
      pendingStep: 'procesando',
      resultStep: 'resultado',
      start: function () { refreshPermit(); return 'hola'; },
      steps: {
        hola: function () {
          var pm = permit();
          return {
            mood: pm.ok ? 'amable' : (pm.pending ? 'neutral' : 'hartado'),
            message: [q.hola, 'Habilitación: ' + pm.text + '.'],
            options: travelOptions().concat([
              { label: '¿Qué necesito para viajar?', next: 'requisitos' },
              { label: '¿En qué estado estás?', next: 'estado' },
              { label: 'Chau.', next: null }
            ])
          };
        },
        requisitos: function () {
          var inv = null;
          try { inv = typeof getPlayerInv === 'function' ? getPlayerInv() : null; } catch (e) {}
          var pf = null;
          try { pf = normalizeHubFaction(player.faction); } catch (e2) {}
          var pasaporte = !!(inv && inv.hasPasaporte(pf));
          var mapa = !!(inv && inv.hasMapaPapel());
          var credito = inv ? inv.getCredito() : null;
          var pm = permit();
          function mark(ok) { return ok ? '✓ ' : '✗ '; }
          return {
            mood: pasaporte && mapa && pm.ok ? 'amable' : 'neutral',
            message: [
              mark(pasaporte) + 'Pasaporte de tu facción (ventanilla 2 de tu municipalidad).',
              mark(mapa) + 'Mapa papel (ventanilla 2 de tu municipalidad).',
              mark(pm.ok) + 'Habilitación de la máquina: ' + pm.text +
                (pm.ok ? '.' : ' (se renueva en la ventanilla 3 de esta capital).'),
              'Saldo: ' + (inv ? inv.getCurrency(fk) : 0) + ' ' + glyph +
                (credito ? ' · crédito disponible: ' + Math.max(0, credito.limit - credito.debt) : '') +
                '. La tarifa depende de la distancia.'
            ],
            options: [backOpt, { label: 'Chau.', next: null }]
          };
        },
        estado: function () {
          var pm = permit();
          return {
            mood: pm.ok ? 'amable' : 'neutral',
            message: [q.estado, 'Habilitación: ' + pm.text + '.'],
            options: [backOpt, { label: 'Chau.', next: null }]
          };
        },
        procesando: {
          mood: 'neutral',
          message: ['Calibrando destino…'],
          options: [{ header: true, label: 'Esperá un momento…' }]
        },
        resultado: {
          mood: 'hartado',
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [backOpt, { label: 'Chau.', next: null }]
        }
      }
    };
  }

  function registerHubScriptsFor(factionKey) {
    var pack = HUB_PACKS[factionKey];
    if (!pack) return false;
    var v = pack.ventanilla;
    var n = pack.npc;
    var fk = pack.key;

    var okFlag = 'hub_ventanilla_ok_' + fk;
    // Tarifas de trámites: fuente en inventory (INV_TRAMITE_DEFS); fallback
    // espejado por si el orden de carga cambia.
    var TD = (typeof INV_TRAMITE_DEFS !== 'undefined' && INV_TRAMITE_DEFS) || {
      territorio: { fee: 150, charges: 3, ttlMs: 20 * 60 * 1000 },
      pasaporte: { fee: 250 },
      credito: { fee: 60, limit: 500 },
      mapaPapel: { fee: 80 },
      teleporterRenew: { fee: 200 }
    };
    function feeTxt(n) {
      return n + (v.currencyGlyph ? ' ' + v.currencyGlyph : '') +
        ' ' + (v.currency || 'de moneda local');
    }
    // Tres ventanillas de oficina (2026-12-25): 1 Territorio, 2 Documentos,
    // 3 Crédito y teletransporte. El cartel de plaza (hub.ventanilla) solo
    // deriva adentro; el humor del empleado abre el menú o una excusa.
    function dialogPlayerFaction() {
      try {
        var invP = (typeof getPlayerInv === 'function') ? getPlayerInv() : null;
        if (invP && invP.docs && invP.docs.pasaporte &&
            invP.docs.pasaporte.faction) {
          return invP.docs.pasaporte.faction;
        }
      } catch (ePf0) {}
      try {
        if (typeof LaGrietaWallet !== 'undefined' &&
            LaGrietaWallet.getCachedProfile) {
          var profP = LaGrietaWallet.getCachedProfile();
          if (profP && profP.alignment) return profP.alignment;
        }
      } catch (ePf1) {}
      return null;
    }
    function clerkStartStep(winNum) {
      return function () {
        // Municipio ajeno: sin permiso (pasaporte + predominio gremial
        // en el Monte Libertador) la ventanilla no atiende.
        var pfHere = dialogPlayerFaction();
        if (pfHere && pfHere !== fk) {
          var fstHere = null;
          try {
            if (typeof LaGrietaTramites !== 'undefined' &&
                LaGrietaTramites.foreignTramites) {
              fstHere = LaGrietaTramites.foreignTramites();
            }
          } catch (ePf2) {}
          try {
            if (typeof LaGrietaTramites !== 'undefined' &&
                LaGrietaTramites.refreshForeignTramites) {
              LaGrietaTramites.refreshForeignTramites();
            }
          } catch (ePf3) {}
          if (!fstHere || !fstHere.ok) return 'foreignDenied';
        }
        var c = officeClerkFor(fk, winNum);
        var mood = c ? officeClerkMoodNow(c) : 'atento';
        if (mood === 'cafe') return 'cafe';
        if (mood === 'ocupado') return 'busy';
        if (c) c.walkToWindow = true;
        return 'menu';
      };
    }
    function busyStepsFor(winNum) {
      var labels = {
        1: 'Ventanilla 1 · Expediente territorial',
        2: 'Ventanilla 2 · Documentos',
        3: 'Ventanilla 3 · Crédito y teletransporte'
      };
      var lines = OFFICE_MOOD_LINES[fk] || OFFICE_MOOD_LINES.peronia;
      return {
        foreignDenied: function () {
          var fst = null;
          try {
            if (typeof LaGrietaTramites !== 'undefined' &&
                LaGrietaTramites.foreignTramites) {
              fst = LaGrietaTramites.foreignTramites();
            }
          } catch (eFd0) {}
          var lines = [
            'Esta es una municipalidad extranjera: no tramitamos ' +
              'para otras facciones... todavía.',
            'Con pasaporte vigente y predominio de tu facción en el ' +
              'Monte Libertador (Los Gremios), el gremio te habilita ' +
              'a tramitar acá como un vecino más.'
          ];
          if (fst) {
            lines.push('Monte Libertador: tus tiles ' +
              (fst.monteTiles || 0) + '/16' +
              (fst.monteOwner
                ? ' · manda ' + fst.monteOwner
                : ' · sin dueño') +
              ' · Pasaporte: ' +
              (fst.hasPassport ? 'emitido' : 'sin emitir') + '.');
          }
          return {
            message: lines,
            options: [{ label: 'Entendido', next: null }]
          };
        },
        busy: {
          message: [lines.ocupado, labels[winNum] + ': el empleado está con la vista en el expediente.'],
          options: [
            { label: 'Insistir con un saludo', next: null, action: 'clerkNag:' + fk + ':' + winNum },
            { label: 'Salir', next: null }
          ]
        },
        cafe: {
          message: [lines.cafe, labels[winNum] + ': la ventanilla está en pausa.'],
          options: [
            { label: 'Insistir con un saludo', next: null, action: 'clerkNag:' + fk + ':' + winNum },
            { label: 'Salir', next: null }
          ]
        }
      };
    }

    register('hub.ventanilla.' + fk, {
      mask: 'tramite',
      title: v.title,
      face: v.face,
      start: 'info',
      steps: {
        info: {
          message: [
            'Los trámites municipales se hacen adentro de la oficina (puerta del municipio).',
            'Ventanilla 1 · Expediente territorial para reclamar tiles.',
            'Ventanilla 2 · Pasaporte y mapa papel.',
            'Ventanilla 3 · Crédito y habilitación del teletransportador.'
          ],
          options: [{ label: 'Entendido', next: null }]
        }
      }
    });

    register('hub.ventanilla1.' + fk, {
      mask: 'tramite',
      title: 'Ventanilla 1 · Expediente territorial',
      face: ['VENTANILLA 1', 'Expediente territorial', 'E · trámite'],
      start: clerkStartStep(1),
      steps: Object.assign({
        menu: {
          message: [
            'Expediente territorial: ' + feeTxt(TD.territorio.fee) + '.',
            TD.territorio.charges + ' cupones de reclamo en tu mochila (Q): se gastan solos al reclamar un tile.',
            'Sirve para reclamar tiles en el piso y para registrar capturas de ancla.'
          ],
          options: [
            { label: 'Pagar y emitir expediente', next: null, action: 'tramite:territorio:' + fk },
            { label: 'Nota de plaza (formulario)', next: 'form' },
            { label: 'Carpeta de plaza', next: 'archivo' },
            { label: 'Ver DNI (billetera)', next: null, action: 'openDni' },
            { label: 'Salir', next: null }
          ]
        },
        form: {
          message: v.ask,
          inputs: [
            {
              id: 'plaza_tag',
              label: v.inputLabel || 'Dato de plaza',
              kind: 'text',
              required: true,
              minLength: 2,
              placeholder: v.inputPh || '…',
              requiredMessage: 'Escribí al menos 2 caracteres'
            }
          ],
          options: [
            {
              label: 'Confirmar trámite',
              next: 'hecho',
              requireInputs: true,
              feedback: { toast: v.toast, flag: okFlag }
            },
            {
              label: 'Ver DNI (billetera)',
              next: null,
              action: 'openDni',
              feedback: { flag: 'hub_ventanilla_dni_' + fk }
            },
            { label: 'Cancelar', next: 'menu' }
          ]
        },
        hecho: {
          message: [v.done, 'Anotaste: {{plaza_tag}}'],
          options: [
            { label: 'Ver DNI', next: null, action: 'openDni' },
            { label: 'Cerrar', next: null }
          ]
        },
        archivo: function () {
          var stats = [];
          try {
            var bl = municipalBulletinLines(fk, 'notice_board');
            stats = bl.slice(2, 5);
          } catch (eArchivo) {}
          return {
            message: ['Carpeta de plaza lista.',
              'Último dato: {{plaza_tag}}'].concat(stats).concat([
              'Podés ver el DNI o rehacer el trámite.']),
            options: [
            { label: 'Ver DNI', next: null, action: 'openDni' },
            {
              label: 'Rehacer trámite',
              next: 'form',
              feedback: { clearFlag: okFlag }
            },
            { label: 'Menú de trámites', next: 'menu' },
            { label: 'Cerrar', next: null }
            ]
          };
        },
        tramiteOk: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        },
        tramiteFail: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        }
      }, busyStepsFor(1))
    });

    register('hub.ventanilla2.' + fk, {
      mask: 'tramite',
      title: 'Ventanilla 2 · Documentos',
      face: ['VENTANILLA 2', 'Pasaporte y mapa', 'E · trámite'],
      start: clerkStartStep(2),
      steps: Object.assign({
        menu: {
          message: ['Documentos oficiales de Argenlandia. Pagás con ' + (v.currency || 'tu moneda') + ' o con tu línea de crédito.'],
          options: [
            { label: 'Pasaporte', next: 'pasaporte' },
            { label: 'Mapa papel', next: 'mapa' },
            { label: 'Salir', next: null }
          ]
        },
        pasaporte: {
          message: [
            'Pasaporte: ' + feeTxt(TD.pasaporte.fee) + '.',
            'Documento permanente de tu facción. Requisito para usar el teletransporte.'
          ],
          options: [
            { label: 'Pagar y emitir pasaporte', next: null, action: 'tramite:pasaporte:' + fk },
            { label: 'Volver', next: 'menu' }
          ]
        },
        mapa: {
          message: [
            'Mapa papel oficial: ' + feeTxt(TD.mapaPapel.fee) + '.',
            'Plano de Argenlandia. Requisito para usar el teletransportador (no reemplaza la tecla M).'
          ],
          options: [
            { label: 'Pagar y emitir mapa papel', next: null, action: 'tramite:mapaPapel:' + fk },
            { label: 'Volver', next: 'menu' }
          ]
        },
        tramiteOk: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        },
        tramiteFail: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        }
      }, busyStepsFor(2))
    });

    register('hub.ventanilla3.' + fk, {
      mask: 'tramite',
      title: 'Ventanilla 3 · Crédito y teletransporte',
      face: ['VENTANILLA 3', 'Crédito y teletransporte', 'E · trámite'],
      start: clerkStartStep(3),
      steps: Object.assign({
        menu: {
          message: ['Crédito para cuando no alcanza, y la habilitación de la máquina de teletransporte.'],
          options: [
            { label: 'Línea de crédito', next: 'credito' },
            { label: 'Habilitación teletransportador', next: 'tele' },
            { label: 'Salir', next: null }
          ]
        },
        credito: function () {
          var inv = null;
          try { inv = (typeof getPlayerInv === 'function') ? getPlayerInv() : null; } catch (e) {}
          var cr = inv && inv.getCredito ? inv.getCredito() : null;
          if (!cr) {
            return {
              message: [
                'Línea de crédito: emisión ' + feeTxt(TD.credito.fee) + '.',
                'Límite de ' + TD.credito.limit + '. Cubre faltantes al pagar trámites y teletransportes.'
              ],
              options: [
                { label: 'Pagar y emitir crédito', next: null, action: 'tramite:credito:' + fk },
                { label: 'Volver', next: 'menu' }
              ]
            };
          }
          var saldo = inv ? inv.getCurrency(fk) : 0;
          return {
            message: [
              'Cuenta de crédito activa: deuda ' + cr.debt + ' · saldo a favor ' + cr.balance + ' ' + (v.currencyGlyph || '') + '.',
              'Depositar pasa tu moneda a la bóveda de tu facción: primero salda tu deuda y el resto queda a favor para pagar trámites. Retirar lo devuelve a tu billetera.',
              'Tenés ' + saldo + ' ' + (v.currencyGlyph || '') + ' en la billetera.'
            ],
            options: [
              { label: 'Depositar 100', next: null, action: 'tramite:creditoDepositar100:' + fk },
              { label: 'Depositar todo (' + saldo + ')', next: null, action: 'tramite:creditoDepositarTodo:' + fk },
              { label: 'Retirar 100 de la cuenta', next: null, action: 'tramite:creditoRetirar100:' + fk },
              { label: 'Retirar todo el saldo', next: null, action: 'tramite:creditoRetirarTodo:' + fk },
              { label: 'Volver', next: 'menu' }
            ]
          };
        },
        tele: {
          message: [
            'Habilitación del teletransportador de ' + pack.capital + ': ' + feeTxt(TD.teleporterRenew.fee) + '.',
            'Renueva la máquina 30 días. Lo paga un miembro de la facción; sale de tu moneda local.'
          ],
          options: [
            { label: 'Pagar y renovar habilitación', next: null, action: 'tramite:teleporterRenew:' + fk },
            { label: 'Volver', next: 'menu' }
          ]
        },
        tramiteOk: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        },
        tramiteFail: {
          message: ['{{res_title}}', '{{res_line1}}', '{{res_line2}}'],
          options: [
            { label: 'Volver al menú', next: 'menu' },
            { label: 'Salir', next: null }
          ]
        }
      }, busyStepsFor(3))
    });

    // Campanillas de mostrador (2026-12-25): cada toque suma insistencia;
    // el empleado atiende al alcanzar el umbral de su humor actual
    // (atento 1, ocupado 3, pausa café 4). El start cuenta el toque porque
    // resolveStart lo invoca una sola vez por apertura del diálogo.
    [1, 2, 3].forEach(function (winNum) {
      var moodLines =
        OFFICE_MOOD_LINES[fk] || OFFICE_MOOD_LINES.peronia;
      register('hub.bell' + winNum + '.' + fk, {
        mask: 'terminal',
        title: 'Campanilla · Ventanilla ' + winNum,
        face: ['CAMPANILLA', 'Ventanilla ' + winNum, 'E · tocar'],
        start: function () {
          var c = officeClerkFor(fk, winNum);
          if (!c) return 'noClerk';
          c.rings = (c.rings || 0) + 1;
          var mood = officeClerkMoodNow(c);
          var need = mood === 'atento' ? 1 : (mood === 'ocupado' ? 3 : 4);
          if (c.rings >= need) {
            c.walkToWindow = true;
            return 'success';
          }
          if (c.rings <= 1) return 'ringing0';
          if (c.rings === 2) return 'ringing1';
          return 'ringing2';
        },
        steps: {
          noClerk: {
            message: ['No hay empleado en esta ventanilla.'],
            options: [{ label: 'Salir', next: null }]
          },
          ringing0: {
            message: [
              'Suena la campanilla, clarito.',
              moodLines.ocupado
            ],
            options: [
              { label: 'Tocar de nuevo', next: null, action: 'ringAgain:' + fk + ':' + winNum },
              { label: 'Salir', next: null }
            ]
          },
          ringing1: {
            message: [
              'La campanilla suena otra vez.',
              'El empleado sigue en la suya. La insistencia tiene premio... en algún momento.'
            ],
            options: [
              { label: 'Tocar de nuevo', next: null, action: 'ringAgain:' + fk + ':' + winNum },
              { label: 'Salir', next: null }
            ]
          },
          ringing2: {
            message: [
              'Campanillazo vigoroso.',
              'Al fondo se escucha un suspiro burocrático.'
            ],
            options: [
              { label: 'Tocar de nuevo', next: null, action: 'ringAgain:' + fk + ':' + winNum },
              { label: 'Salir', next: null }
            ]
          },
          success: {
            message: ['El empleado levanta la vista, resignado.'],
            options: [
              { label: 'Hacer el trámite', next: null, action: 'openWindow:' + fk + ':' + winNum },
              { label: 'Después vuelvo', next: null }
            ]
          }
        }
      });
    });

    var factionLabel = fk;
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.FACTIONS &&
          global.LaGrietaFactions.FACTIONS[fk] &&
          global.LaGrietaFactions.FACTIONS[fk].label) {
        factionLabel = global.LaGrietaFactions.FACTIONS[fk].label;
      }
    } catch (eLab) {}
    if (fk === 'peronia') factionLabel = factionLabel || 'Peronia';
    if (fk === 'chetoslovakia') factionLabel = factionLabel || 'Chetoslovaquia';
    if (fk === 'franjaDegrassa') factionLabel = factionLabel || 'Franja Degrassa';

    // Orientación de plaza (¿Dónde estoy?): capital + municipio + mercado + Argentek.
    var dondeEstoyLines = [
      'Estás en la capital de ' + factionLabel + '.',
      'Acá podés hacer trámites en el Municipio. Los trámites te sirven para teletransportarte y conquistar terreno en Argenlandia.',
      'También podés ir al mercado y vender los recursos que coseches afuera de ' + pack.capital + '.',
      'Y no te olvides de usar el Teletransportador de Argentek para moverte más rápido por Argenlandia.'
    ];
    var dondeEstoyOpts = [
      { label: '¿Qué hago?', next: 'queHago' },
      { label: '¿Cómo conquisto un tile?', next: 'reclamo' },
      { label: 'Pero…', next: 'hola' },
      { label: 'Chau.', next: null, feedback: { toast: 'Chau' } }
    ];
    var queHagoOpts = [
      {
        label: 'Unirme al gremio de barras bravas',
        next: 'gremioIntro',
        feedback: { flag: 'hub_asked_laburo_' + fk }
      },
      { label: '¿Cómo conquisto un tile?', next: 'reclamo' },
      { label: 'Pero…', next: 'hola' },
      { label: 'Chau.', next: null, feedback: { toast: 'Chau' } }
    ];

    register('hub.npc.' + fk, {
      mask: 'hablar',
      title: n.title,
      face: n.face,
      tutorId: n.tutorId || null,
      factionKey: fk,
      mood: 'neutral',
      start: 'hola',
      steps: {
        hola: {
          mood: 'neutral',
          message: n.hola,
          options: [
            { label: '¿Quién sos?', next: 'quienSos' },
            { label: '¿Dónde estoy?', next: 'dondeEstoy' },
            { label: '¿Qué hago?', next: 'queHago' }
          ]
        },
        quienSos: {
          mood: 'amable',
          message: n.quienSos || 'Estoy para ayudarte. ¿Qué necesitás saber?',
          options: [
            { label: '¿Dónde estoy?', next: 'dondeEstoy' },
            { label: '¿Qué hago?', next: 'queHago' },
            { label: 'Chau.', next: null, feedback: { toast: 'Chau' } }
          ]
        },
        dondeEstoy: {
          mood: 'neutral',
          message: dondeEstoyLines,
          options: dondeEstoyOpts
        },
        queHago: {
          mood: 'amable',
          message: [n.laburo],
          options: queHagoOpts
        },
        gremioIntro: {
          mood: 'hartado',
          message: [
            'Gremio · barras bravas — jaula de combate.',
            'Adentro elegís 1v1, 4v4 o 4v4v4, y si pelean a piñas o con armas (un cargador).',
            'Al terminar volvés a la misma pantalla o a la plaza.'
          ],
          options: [
            {
              label: 'Entrar a la jaula',
              next: null,
              action: 'gremioLab:1v1_melee',
              feedback: { flag: 'hub_spoke_npc_' + fk }
            },
            { label: 'Después', next: null, feedback: { toast: n.toast } },
            { label: 'Pero…', next: 'queHago' }
          ]
        },
        reclamo: {
          mood: 'amable',
          message: [
            'Para reclamar un tile necesitás el expediente territorial.',
            'El paso a paso está en el cartel de trámites al costado de esta cabina — leelo con E.',
            'Con el expediente en la mochila, reclamás desde el marcador del tile en el piso.'
          ],
          options: [
            { label: 'Voy a leer el cartel', next: null, feedback: { toast: n.toast } },
            { label: 'Pero…', next: 'queHago' }
          ]
        }
      }
    });

    register('hub.puesto.' + fk, marketVendorScript(fk, pack));
    register('hub.teleporter.' + fk, teleporterMachineScript(fk, pack));

    // Santuario faccional: nicho de la capital conectado con los sectores
    // reclamados en Lujania. El aura protege casas territoriales de la
    // facción (curación de NPCs + resistencia), escala con tiles en Lujania.
    register('hub.santuario.' + fk, {
      mask: 'hablar',
      speaker: 'machine',
      factionKey: fk,
      title: pack.santuario.name + ' · ' + pack.capital,
      face: ['SANTUARIO', pack.santuario.name, 'E · rezar'],
      start: 'hola',
      steps: {
        hola: function () {
          var counts = (global.__lagrietaPlaceTiles && global.__lagrietaPlaceTiles.lujania) || {};
          var mine = counts[fk] || 0;
          var tier = mine === 0 ? 'sin vínculo' : (mine <= 4 ? 'vecindario' : (mine <= 9 ? 'parroquia' : 'catedral'));
          var lines = [pack.santuario.hola];
          lines.push('Vínculo con Lujania: ' + mine + ' tiles de tu facción allí (' + tier + ').');
          if (mine > 0) {
            lines.push('Aura sobre tus casas territoriales: ' + (10 + mine * 2) + ' m. Tus NPCs se curan a ' +
              (0.6 + mine * 0.25).toFixed(1) + ' PS/s y las casas resisten ' + Math.min(40, mine * 3) + '% más de daño.');
          } else {
            lines.push('Sin tiles en Lujania el santuario duerme: reclamá sectores allá y la bendición despierta sobre tus casas.');
          }
          return {
            mood: mine > 0 ? 'amable' : 'neutral',
            message: lines,
            options: [
              { label: 'Contame de Lujania', next: 'lujania' },
              { label: 'Chau.', next: null }
            ]
          };
        },
        lujania: {
          mood: 'neutral',
          message: [
            pack.santuario.topic,
            'Cada tile reclamado en Lujania agranda el aura del santuario sobre todas las casas territoriales de tu facción, en cualquier cuadrante.'
          ],
          options: [
            { label: 'Volver', next: 'hola' },
            { label: 'Chau.', next: null }
          ]
        }
      }
    });
    return true;
  }

  function registerAllHubScripts() {
    Object.keys(HUB_PACKS).forEach(function (k) { registerHubScriptsFor(k); });
    registerOfficeDynamicScripts();
  }

  /** Adjunta un mesh ya colocado (casa/mercado) al raycast de diálogo. */
  function attachPropMesh(mesh, opts) {
    opts = opts || {};
    if (!mesh) return null;
    var dialogId = opts.dialogId || opts.scriptId;
    if (!dialogId) return null;
    if (!getScript(dialogId)) {
      try { console.warn('[dialog] attachPropMesh: script missing', dialogId); } catch (e) {}
    }
    var mask = normalizeMask(opts.mask || (getScript(dialogId) && getScript(dialogId).mask) || 'lectura');
    var ref = {
      dialogId: String(dialogId),
      mask: mask,
      mesh: mesh,
      prompt: opts.prompt || '[E] Diálogo',
      pos: mesh.position ? mesh.position.clone() : new THREE.Vector3()
    };
    mesh.userData.isDialogProp = true;
    mesh.userData.dialogRef = ref;
    mesh.userData.solid = true;
    props.push(ref);
    // House/market register at place*; attach only leftover dialog props (cartels)
    try {
      var ud = mesh.userData || {};
      var isHouse = !!(ud.urbanHouse || ud.kind === 'urbanHouse');
      var isMarket = !!(ud.urbanMarket || ud.kind === 'urbanMarket');
      // Cabina: POI en el Group root (placeInfoBooth); no 4 POIs en hits A–D.
      var isBoothHit = !!(ud.infoBoothHotspot || ud.urbanInfoBooth || ud.kind === 'urbanInfoBooth');
      if (!isHouse && !isMarket && !isBoothHit && typeof FPSAI !== 'undefined' && FPSAI.pois &&
          typeof FPSAI.pois.attachWorldProp === 'function') {
        FPSAI.pois.attachWorldProp(mesh, {
          mask: mask,
          dialogId: dialogId,
          factionKey: opts.factionKey || ud.factionKey || null
        });
      }
    } catch (ePoiA) {}
    return ref;
  }

  function houseAnchorForDialog() {
    try {
      if (typeof player === 'undefined' || !player || !player.container) return null;
      if (typeof factionAnchors === 'undefined' || !factionAnchors) return null;
      var px = player.container.position.x;
      var pz = player.container.position.z;
      var best = null;
      var bd = 7;
      for (var i = 0; i < factionAnchors.length; i++) {
        var a = factionAnchors[i];
        if (!a || !a.alive || !a.pos) continue;
        var d = Math.hypot(a.pos.x - px, a.pos.z - pz);
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    } catch (eHouseFind) { return null; }
  }

  function houseStockOf(anc) {
    var s = (anc && anc.stock) || {};
    return {
      wood: Math.max(0, Math.floor(Number(s.wood) || 0)),
      stone: Math.max(0, Math.floor(Number(s.stone) || 0)),
      metal: Math.max(0, Math.floor(Number(s.metal) || 0))
    };
  }

  function houseAnchorOwnedByPlayer(anc) {
    if (!anc) return false;
    try {
      var bandToKey = {
        red: 'peronia', blue: 'chetoslovakia', yellow: 'franjaDegrassa'
      };
      var aKey = bandToKey[String(anc.faction || '').toLowerCase()] || anc.faction;
      var pBand = (typeof player !== 'undefined' && player) ?
        (player.faction || null) : null;
      var pKey = bandToKey[String(pBand || '').toLowerCase()] || pBand;
      return !(pKey && aKey && pKey !== aKey);
    } catch (eHouseOwn) { return false; }
  }

  // Mocks sueltos (dev); en capital los reemplaza placeCapitalHub.
  function registerSamples() {
    register('house_visit', {
      mask: 'lectura',
      title: 'Casa faccional',
      face: ['Casa', 'Timbre', 'E · visitar'],
      start: 'door',
      steps: {
        door: function () {
          var anc = houseAnchorForDialog();
          var st = houseStockOf(anc);
          var mine = { wood: 0, stone: 0, metal: 0 };
          try {
            var invH = (typeof getPlayerInv === 'function') ?
              getPlayerInv() : null;
            if (invH && invH.countResource) {
              mine.wood = Math.max(0,
                Math.floor(Number(invH.countResource('wood')) || 0));
              mine.stone = Math.max(0,
                Math.floor(Number(invH.countResource('stone')) || 0));
              mine.metal = Math.max(0,
                Math.floor(Number(invH.countResource('metal')) || 0));
            }
          } catch (eMine) {}
          var opts = [];
          if (anc) {
            opts.push({ header: true, label: '── Acopio de la casa ──' });
            opts.push({
              label: '📦 Retirar todo (🪵 ' + st.wood + ' · 🪨 ' + st.stone +
                ' · 🔩 ' + st.metal + ')',
              next: null, action: 'houseWithdrawAll'
            });
            opts.push({
              label: '🪵 Madera (' + st.wood + ')',
              next: null, action: 'houseWithdraw:wood'
            });
            opts.push({
              label: '🪨 Piedra (' + st.stone + ')',
              next: null, action: 'houseWithdraw:stone'
            });
            opts.push({
              label: '🔩 Metal (' + st.metal + ')',
              next: null, action: 'houseWithdraw:metal'
            });
            opts.push({ header: true, label: '── Tu mochila ──' });
            opts.push({
              label: '🎒 Depositar todo (🪵 ' + mine.wood + ' · 🪨 ' +
                mine.stone + ' · 🔩 ' + mine.metal + ')',
              next: null, action: 'houseDepositAll'
            });
          } else {
            opts.push({ label: 'Sin casa cerca', next: null });
          }
          opts.push({ header: true, label: '── Colmena ──' });
          opts.push({
            label: '⛏️ Órdenes a la colmena',
            next: 'postures'
          });
          opts.push({ label: '[irse]', next: null });
          return {
            message: [
              'La casa guarda lo que cosechan los tuyos.',
              'Retirá acopio a tu mochila o depositá lo que traés.'
            ],
            options: opts
          };
        },
        postures: function () {
          var anc = houseAnchorForDialog();
          var cur = '';
          try {
            if (anc && typeof getFactionBrain === 'function') {
              var br = getFactionBrain(anc.faction);
              cur = br && br.posture ? String(br.posture) : '';
            }
          } catch (eCur) {}
          function plab(icon, txt, key) {
            return (cur === key ? '● ' : '○ ') + icon + ' ' + txt;
          }
          return {
            message: ['Orden actual: ' + (cur || '—') + '.'],
            options: [
              {
                label: plab('⛏️', 'Trabajar: cosechar y acopiar', 'work'),
                next: null, action: 'housePosture:work'
              },
              {
                label: plab('📦', 'Llamar a todos a la caja', 'recall'),
                next: null, action: 'housePosture:recall'
              },
              {
                label: plab('🛡️', 'Defensa: guardia y patrulla', 'defend'),
                next: null, action: 'housePosture:defend'
              },
              {
                label: plab('⚔️', 'Ataque al rival cercano', 'attack'),
                next: null, action: 'housePosture:attack'
              },
              {
                label: plab('🕊️', 'Amistoso: no pelear', 'friendly'),
                next: null, action: 'housePosture:friendly'
              },
              {
                label: plab('😴', 'Descanso en la casa', 'rest'),
                next: null, action: 'housePosture:rest'
              },
              { label: '← Volver a la casa', next: 'door' }
            ]
          };
        }
      }
    });
    // Mock Captura (Combat Lab): solo defensa/ataque/amistoso sobre la casa-ancla.
    register('lab.house', {
      mask: 'lectura',
      title: 'Casa faccional',
      face: ['Casa', 'Timbre', 'E · visitar'],
      start: 'door',
      steps: {
        door: {
          message: [
            'Los tuyos guardan la casa. Dales una orden.'
          ],
          options: [
            { label: '🛡️ Defensa: guardia y patrulla', next: null, action: 'housePosture:defend' },
            { label: '⚔️ Ataque al rival cercano', next: null, action: 'housePosture:attack' },
            { label: '🕊️ Amistoso: no pelear', next: null, action: 'housePosture:friendly' },
            { label: '[irse]', next: null }
          ]
        }
      }
    });
    register('mock.lectura.aviso', {
      mask: 'lectura',
      title: 'Aviso del sector',
      face: ['Aviso', 'Diálogo C', 'E · leer'],
      start: 'start',
      steps: {
        start: {
          message: [
            'Mock de Lectura (Contrato C). En capital esto lo reemplaza la plaza hub.'
          ],
          options: [],
          feedback: { flag: 'read_mock_aviso', toast: 'Aviso leído' }
        }
      }
    });
    register('mock.hablar.portero', {
      mask: 'hablar',
      title: 'Portero',
      face: ['Portero', '¿Hablamos?', 'E · charlar'],
      start: 'hola',
      steps: {
        hola: {
          message: 'Mock Hablar. En capital el NPC de plaza lleva el copy del bando.',
          options: [
            { label: 'Chau.', next: null, feedback: { flag: 'spoke_portero', toast: 'Chau' } }
          ]
        }
      }
    });
  }

  function placeMocksNear(cx, cz) {
    cx = typeof cx === 'number' ? cx : 0;
    cz = typeof cz === 'number' ? cz : -5;
    placeProp({
      dialogId: 'mock.lectura.aviso',
      x: cx - 4.5,
      z: cz - 2,
      rotY: Math.PI * 0.15,
      face: ['Aviso', 'Diálogo C', 'E · leer']
    });
    placeProp({
      dialogId: 'mock.hablar.portero',
      x: cx + 4.5,
      z: cz - 1.5,
      rotY: -Math.PI * 0.2,
      face: ['Portero', '¿Hablamos?']
    });
  }

  function placeCapitalHub(opts) {
    opts = opts || {};
    var cx = typeof opts.x === 'number' ? opts.x : 0;
    var cz = typeof opts.z === 'number' ? opts.z : -5;
    var faction = normalizeHubFaction(opts.faction) ||
      capitalFactionFor(opts.quadrantId, opts.placeId);
    if (!faction || !HUB_PACKS[faction]) return null;

    registerHubScriptsFor(faction);
    var pack = HUB_PACKS[faction];
    var placed = { faction: faction, capital: pack.capital, props: [] };
    var slotMap = HUB_SLOTS;
    if (opts.slots && typeof opts.slots === 'object') {
      slotMap = Object.assign({}, HUB_SLOTS, opts.slots);
    }

    function slot(name, dialogId, face, prompt) {
      var s = slotMap[name];
      if (!s) return null;
      return placeProp({
        dialogId: dialogId,
        x: cx + s.dx,
        z: cz + s.dz,
        rotY: s.rotY,
        face: face,
        prompt: prompt,
        mask: (getScript(dialogId) && getScript(dialogId).mask) || undefined
      });
    }

    placed.hubOrigin = { x: cx, z: cz };
    // Cartel plaza ventanilla: absorbido por cabina (hotspot D) cuando
    // opts.skipPlazaVentanilla. Scripts igual se registran arriba.
    if (!opts.skipPlazaVentanilla) {
      placed.props.push(slot(
        'ventanilla',
        'hub.ventanilla.' + faction,
        pack.ventanilla.face,
        pack.ventanilla.prompt
      ));
    } else {
      placed.skippedPlazaVentanilla = true;
    }
    // Los empleados viven adentro de la oficina (placeOfficeEmployees al
    // entrar al pocket); el cartel de plaza solo deriva hacia adentro.
    // Vecino de plaza: absorbido por cabina de informes (hotspot B) cuando
    // opts.skipPlazaNpc. Si no, cuerpo idle o cartel fallback.
    var npcPlaced = false;
    if (!opts.skipPlazaNpc) {
      try {
        var npcSlotPos = slotMap.npc;
        if (npcSlotPos && typeof placeVentanillaNpc === 'function') {
          var npcBodyRef = placeVentanillaNpc(
            faction,
            cx + npcSlotPos.dx,
            cz + npcSlotPos.dz,
            'hub.npc.' + faction,
            pack.npc.prompt
          );
          if (npcBodyRef) {
            placed.props.push(npcBodyRef);
            npcPlaced = true;
          }
        }
      } catch (eNpcPlaza) {}
      if (!npcPlaced) {
        placed.props.push(slot(
          'npc',
          'hub.npc.' + faction,
          pack.npc.face,
          pack.npc.prompt
        ));
      }
    } else {
      placed.skippedPlazaNpc = true;
    }

    // Puesto = building de mercado faccional (CANTERA); fallback cartel stub.
    var puestoSlot = slotMap.puesto;
    var puestoDialogId = 'hub.puesto.' + faction;
    var puestoRef = null;
    if (puestoSlot && typeof placeMarketBuilding === 'function') {
      try {
        var market = placeMarketBuilding({
          faction: faction,
          x: cx + puestoSlot.dx,
          z: cz + puestoSlot.dz,
          rotY: puestoSlot.rotY || 0,
          dialogId: puestoDialogId,
          scale: 0.88
        });
        if (market) {
          var maskP = normalizeMask((getScript(puestoDialogId) && getScript(puestoDialogId).mask) || 'terminal');
          puestoRef = {
            dialogId: puestoDialogId,
            mask: maskP,
            mesh: market,
            prompt: pack.puesto.prompt || '[E] Puesto',
            pos: market.position.clone()
          };
          market.userData.isDialogProp = true;
          market.userData.dialogRef = puestoRef;
          market.userData.solid = true;
          props.push(puestoRef);
        }
      } catch (eMkt) {
        try { console.warn('[dialog] market puesto', eMkt); } catch (e) {}
        puestoRef = null;
      }
    }
    if (!puestoRef) {
      puestoRef = slot(
        'puesto',
        puestoDialogId,
        pack.puesto.face,
        pack.puesto.prompt
      );
    }
    placed.props.push(puestoRef);

    // Teletransportador = máquina Argentek faccional; fallback cartel terminal.
    var teleSlot = slotMap.teleporter;
    var teleDialogId = 'hub.teleporter.' + faction;
    var teleRef = null;
    if (teleSlot && typeof placeTeleporterMachine === 'function') {
      try {
        var machine = placeTeleporterMachine({
          faction: faction,
          x: cx + teleSlot.dx,
          z: cz + teleSlot.dz,
          rotY: teleSlot.rotY || 0,
          dialogId: teleDialogId
        });
        if (machine) {
          teleRef = attachPropMesh(machine, {
            dialogId: teleDialogId,
            prompt: pack.maquina.prompt,
            factionKey: faction
          });
        }
      } catch (eTele) {
        try { console.warn('[dialog] teleporter', eTele); } catch (e) {}
        teleRef = null;
      }
    }
    if (!teleRef && teleSlot) {
      teleRef = placeProp({
        dialogId: teleDialogId,
        x: cx + teleSlot.dx,
        z: cz + teleSlot.dz,
        rotY: teleSlot.rotY,
        prompt: pack.maquina.prompt,
        mask: 'terminal'
      });
    }
    placed.props.push(teleRef);

    // Santuario faccional: nicho espejo de la cabina, mismo tamaño.
    var santSlot = slotMap.santuario;
    var santDialogId = 'hub.santuario.' + faction;
    var santRef = null;
    if (santSlot && typeof placeSanctuary === 'function') {
      try {
        var shrine = placeSanctuary({
          faction: faction,
          x: cx + santSlot.dx,
          z: cz + santSlot.dz,
          rotY: santSlot.rotY || 0,
          dialogId: santDialogId
        });
        if (shrine) {
          santRef = attachPropMesh(shrine, {
            dialogId: santDialogId,
            prompt: pack.santuario.prompt,
            factionKey: faction
          });
        }
      } catch (eSant) {
        try { console.warn('[dialog] santuario', eSant); } catch (e) {}
        santRef = null;
      }
    }
    if (!santRef && santSlot) {
      santRef = placeProp({
        dialogId: santDialogId,
        x: cx + santSlot.dx,
        z: cz + santSlot.dz,
        rotY: santSlot.rotY,
        face: ['SANTUARIO', pack.santuario.name, 'E · rezar'],
        prompt: pack.santuario.prompt,
        mask: 'terminal'
      });
    }
    placed.props.push(santRef);

    try { console.log('[dialog] capital hub', pack.capital, faction); } catch (e) {}
    return placed;
  }
  // Townie spawn lives in FPSAI.capital.onHubPlaced (quadrant-host after placeCapitalHub).

  registerSamples();
  registerAllHubScripts();

  global.LaGrietaDialog = {
    register: register,
    getScript: getScript,
    open: openDialog,
    close: closeDialog,
    isOpen: isOpen,
    choose: choose,
    hasFlag: hasFlag,
    clearFlags: clearFlags,
    getFlags: function () { return Object.assign({}, flags); },
    importFlags: importFlags,
    getValue: getValue,
    getValues: getValues,
    setValue: setValue,
    clearValues: clearValues,
    placeProp: placeProp,
    attachPropMesh: attachPropMesh,
    clearProps: clearProps,
    placeMocksNear: placeMocksNear,
    placeCapitalHub: placeCapitalHub,
    placeOfficeEmployees: placeOfficeEmployees,
    removeOfficeEmployees: removeOfficeEmployees,
    capitalFactionFor: capitalFactionFor,
    normalizeHubFaction: normalizeHubFaction,
    registerHubScriptsFor: registerHubScriptsFor,
    HUB_SLOTS: HUB_SLOTS,
    HUB_PACKS: HUB_PACKS,
    openLectura: openLectura,
    openFromCartel: openFromCartel,
    openFromTotem: openFromTotem,
    getCurrentCartelRef: getCurrentCartelRef,
    getCurrentTotemRef: getCurrentTotemRef,
    isOwnedByLore: isOwnedByLore,
    tryOpen: tryOpenDialog,
    lookPrompt: dialogLookPrompt,
    MASKS: Object.keys(MASKS)
  };

  // Globals sueltos para el cableado tipo cartel/tótem.
  global.tryOpenDialog = tryOpenDialog;
  global.dialogLookPrompt = dialogLookPrompt;
})(window);

// js/host/quadrant-presence.js — Presencia + chat del sector en modo cuadrante.
// Fase 1 económica (2026-12-26): sharding por celdas de 20 m (suscripción
// 3x3), pose empaquetada [seq,x10,y10,z10,yaw16,estado] estilo coop, meta
// (nombre/facción) separada escrita una vez por celda, buffer de
// interpolación con delay y marcha procedural sobre la cápsula.
// Rutas RTDB: quadrantPresence/{qid}/cells/{cell}/players/{uid} (pose)
//             quadrantPresence/{qid}/cells/{cell}/meta/{uid}    {n,f}
//             quadrantPresence/{qid}/chat/{pushId}               {u,n,m,t}
//             quadrantPresence/{qid}/emotes/{pushId}             {u,n,e,t}
// Pose v2: [seq,x10,y10,z10,yaw16,poseState,toolState] — toolState 0 sin
// pistola · 1 enfundada · 2 en mano (compatible: clientes viejos mandan 6).
// Requiere usuario Firebase real (devAuth no publica).
(function (global) {
  'use strict';

  var FACTION_HEX = {
    peronia: 0xb02a2a,
    chetoslovakia: 0x2a4a7a,
    franjaDegrassa: 0xd4af37
  };
  var FACTION_CSS = {
    peronia: '#e0604a',
    chetoslovakia: '#5b8fe5',
    franjaDegrassa: '#e0b93f'
  };
  var CELL_SIZE = 20;
  var CELL_GRID = 8;
  var SNAP_KEEP = 8;

  // —— Presupuesto de red tunable (sin redeploy) ——
  // Capas: defaults por perfil <- localStorage del jugador <- RTDB
  // worldSettings/presence (admin). La topologia de celdas no se toca.
  var PRESENCE_PROFILES = {
    eco:      { publishTickMs: 1000, publishMoveM: 0.6,  publishYawRad: 0.2,  heartbeatMs: 10000, interestM: 48, interpDelayMs: 130, staleMs: 20000 },
    standard: { publishTickMs: 334,  publishMoveM: 0.35, publishYawRad: 0.12, heartbeatMs: 7000,  interestM: 48, interpDelayMs: 180, staleMs: 20000 },
    smooth:   { publishTickMs: 200,  publishMoveM: 0.2,  publishYawRad: 0.08, heartbeatMs: 5000,  interestM: 36, interpDelayMs: 120, staleMs: 20000 }
  };
  var PRESENCE_RANGES = {
    publishTickMs: [100, 2000], publishMoveM: [0.05, 2], publishYawRad: [0.02, 1],
    heartbeatMs: [3000, 30000], interestM: [16, 80], interpDelayMs: [0, 500], staleMs: [8000, 60000]
  };
  var PRESENCE_LOCAL_KEY = 'lagrieta_presence_cfg';
  var presenceLocalCfg = {};
  var presenceRemoteCfg = {};
  try {
    var savedCfg = JSON.parse(localStorage.getItem(PRESENCE_LOCAL_KEY) || 'null');
    if (savedCfg && typeof savedCfg === 'object') presenceLocalCfg = savedCfg;
  } catch (eCfg) {}
  // Vars efectivas (las consume el codigo caliente de abajo).
  var PUBLISH_MOVE_M = 0.35;
  var PUBLISH_YAW_RAD = 0.12;
  var HEARTBEAT_MS = 7000;
  var STALE_MS = 20000;
  var INTEREST_M = 48;
  var INTERP_DELAY_MS = 180;

  function sanitizePresenceCfg(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(PRESENCE_RANGES).forEach(function (k) {
      var v = Number(raw[k]);
      if (isFinite(v)) {
        var r = PRESENCE_RANGES[k];
        out[k] = Math.max(r[0], Math.min(r[1], v));
      }
    });
    if (typeof raw.profile === 'string') out.profile = raw.profile.slice(0, 20);
    return out;
  }
  function effectivePresenceCfg() {
    var c = Object.assign(
      {}, PRESENCE_PROFILES.standard,
      sanitizePresenceCfg(presenceLocalCfg),
      sanitizePresenceCfg(presenceRemoteCfg)
    );
    if (!c.profile) c.profile = 'standard';
    return c;
  }
  function applyEffectivePresenceCfg() {
    var c = effectivePresenceCfg();
    PUBLISH_MOVE_M = c.publishMoveM;
    PUBLISH_YAW_RAD = c.publishYawRad;
    HEARTBEAT_MS = c.heartbeatMs;
    STALE_MS = c.staleMs;
    INTEREST_M = c.interestM;
    INTERP_DELAY_MS = c.interpDelayMs;
    if (state.tickTimer && state.tickMs !== c.publishTickMs) {
      clearInterval(state.tickTimer);
      state.tickMs = c.publishTickMs;
      state.tickTimer = setInterval(tick, state.tickMs);
    }
    return c;
  }
  function saveLocalPresenceCfg() {
    try { localStorage.setItem(PRESENCE_LOCAL_KEY, JSON.stringify(presenceLocalCfg)); } catch (e) {}
  }
  function setLocalPresenceCfg(patchObj) {
    presenceLocalCfg = sanitizePresenceCfg(
      Object.assign({}, presenceLocalCfg, patchObj || {}));
    saveLocalPresenceCfg();
    return applyEffectivePresenceCfg();
  }
  function resetLocalPresenceCfg() {
    presenceLocalCfg = {};
    saveLocalPresenceCfg();
    return applyEffectivePresenceCfg();
  }

  var state = {
    started: false,
    uid: null,
    qid: null,
    cell: null,
    name: 'Jugador',
    faction: null,
    seq: 0,
    ownPlayersRef: null,
    ownMetaRef: null,
    metaKey: '',
    cellSubs: {},
    chatRef: null,
    remotes: {},
    pendingMeta: {},
    lastPub: { x: 0, y: 0, z: 0, yaw: 0, ts: 0 },
    lastSend: 0,
    combatSeq: 0,
    combatLast: {},
    combatSeen: {},
    combatSeqBySender: {},
    combatLastHit: {},
    combatPruneAt: 0,
    panelOpen: false,
    hinted: false
  };
  var capsuleGeo = null;
  var blobGeo = null;
  var animRunning = false;
  var lastTs = 0;

  function db() {
    try {
      if (typeof firebase !== 'undefined' && firebase.database) return firebase.database();
    } catch (e) {}
    return null;
  }

  function authUser() {
    try {
      var u = firebase.auth().currentUser;
      if (!u || !u.uid) return null;
      if (String(u.uid).indexOf('dev-local-') === 0) return null;
      return u;
    } catch (e) { return null; }
  }

  function myFaction() {
    try {
      var p = global.LaGrietaWallet && global.LaGrietaWallet.getCachedProfile &&
        global.LaGrietaWallet.getCachedProfile();
      if (p && p.alignment) return p.alignment;
    } catch (e) {}
    try {
      if (document.body && document.body.dataset && document.body.dataset.bando) {
        return document.body.dataset.bando;
      }
    } catch (e2) {}
    try {
      var info = global.__lagrietaQuadrantInfo;
      if (info && info.owner) return info.owner;
    } catch (e3) {}
    return null;
  }

  function myName() {
    try {
      var p = global.LaGrietaWallet && global.LaGrietaWallet.getCachedProfile &&
        global.LaGrietaWallet.getCachedProfile();
      var n = p && (p.nickname || p.name || p.displayName);
      if (n) return String(n).slice(0, 16);
    } catch (e) {}
    try {
      var u = authUser();
      if (u) {
        if (u.displayName) return String(u.displayName).slice(0, 16);
        if (u.email) return String(u.email.split('@')[0]).slice(0, 16);
      }
    } catch (e2) {}
    return 'Jugador';
  }

  function currentQid() {
    try {
      if (global.__lagrietaQuadrantId) return global.__lagrietaQuadrantId;
      var info = global.__lagrietaQuadrantInfo;
      if (info && info.quadrantId) return info.quadrantId;
    } catch (e) {}
    return null;
  }

  function inCoopRoom() {
    try {
      if (global.ONLINE && global.ONLINE.roomId) return true;
    } catch (e) {}
    return false;
  }

  function cellKeyFor(x, z) {
    var cx = Math.floor((x + 80) / CELL_SIZE);
    var cz = Math.floor((z + 80) / CELL_SIZE);
    cx = Math.max(0, Math.min(CELL_GRID - 1, cx));
    cz = Math.max(0, Math.min(CELL_GRID - 1, cz));
    return cx + '_' + cz;
  }

  function parseCellKey(key) {
    var parts = String(key || '').split('_');
    return {
      cx: Math.max(0, Math.min(CELL_GRID - 1, Math.floor(Number(parts[0]) || 0))),
      cz: Math.max(0, Math.min(CELL_GRID - 1, Math.floor(Number(parts[1]) || 0)))
    };
  }

  function makeNameTag(name, cssColor, bubbleMsg) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = bubbleMsg ? 112 : 64;
    var ctx = canvas.getContext('2d');
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    var label = String(name || 'Jugador').slice(0, 16);
    ctx.strokeText(label, 128, 34);
    ctx.fillStyle = cssColor || '#ffffff';
    ctx.fillText(label, 128, 34);
    if (bubbleMsg) {
      var msg = String(bubbleMsg).slice(0, 60);
      ctx.fillStyle = 'rgba(8,14,10,0.82)';
      ctx.fillRect(14, 56, 228, 46);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 56, 228, 46);
      ctx.font = '19px monospace';
      ctx.fillStyle = '#eaffea';
      var words = msg.split(' ');
      var line1 = '';
      var line2 = '';
      for (var wi = 0; wi < words.length; wi++) {
        var probe = line1 ? line1 + ' ' + words[wi] : words[wi];
        if (!line2 && probe.length <= 26) line1 = probe;
        else if (line2.length + words[wi].length <= 26) line2 = (line2 ? line2 + ' ' : '') + words[wi];
      }
      ctx.fillText(line1, 128, 72);
      if (line2) ctx.fillText(line2, 128, 94);
    }
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false
    });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.7, bubbleMsg ? 0.74 : 0.425, 1);
    sprite.renderOrder = 999;
    return sprite;
  }

  function redrawTag(r, bubbleMsg) {
    if (!r || !r.tag) return;
    try {
      var fresh = makeNameTag(r.name, r.css, bubbleMsg || null);
      fresh.position.copy(r.tag.position);
      fresh.visible = r.tag.visible;
      scene.add(fresh);
      var old = r.tag;
      r.tag = fresh;
      if (old.parent) old.parent.remove(old);
      if (old.material) {
        if (old.material.map) old.material.map.dispose();
        old.material.dispose();
      }
    } catch (e) {}
  }

  function removeRemote(uid) {
    var r = state.remotes[uid];
    if (!r) return;
    if (r.body) { try { r.body.dispose(); } catch (eB) {} }
    try { if (r.mesh && r.mesh.parent) r.mesh.parent.remove(r.mesh); } catch (e) {}
    try { if (r.tag && r.tag.parent) r.tag.parent.remove(r.tag); } catch (e2) {}
    try { if (r.blob && r.blob.parent) r.blob.parent.remove(r.blob); } catch (e3) {}
    try { if (r.mesh && r.mesh.material) r.mesh.material.dispose(); } catch (e4) {}
    try { if (r.blob && r.blob.material) r.blob.material.dispose(); } catch (e5) {}
    try {
      if (r.tag && r.tag.material) {
        if (r.tag.material.map) r.tag.material.map.dispose();
        r.tag.material.dispose();
      }
    } catch (e6) {}
    delete state.remotes[uid];
    delete state.pendingMeta[uid];
  }

  function applyRemoteMeta(r, uid, meta) {
    if (!meta) return;
    var name = String(meta.n || 'Jugador').slice(0, 16);
    var faction = meta.f || null;
    if (r.name === name && r.faction === faction) return;
    var hex = FACTION_HEX[faction] || 0x888888;
    var css = FACTION_CSS[faction] || '#ffffff';
    r.name = name;
    r.faction = faction;
    r.css = css;
    try {
      if (r.mesh && r.mesh.material && r.mesh.material.color) r.mesh.material.color.setHex(hex);
    } catch (e) {}
    try { if (r.body && r.body.setShirtColor) r.body.setShirtColor(hex); } catch (eS) {}
    try {
      if (r.tag && r.tag.parent) r.tag.parent.remove(r.tag);
      if (r.tag && r.tag.material) {
        if (r.tag.material.map) r.tag.material.map.dispose();
        r.tag.material.dispose();
      }
      var freshTag = makeNameTag(name, css);
      freshTag.position.set(r.mesh.position.x, r.mesh.position.y + 1.5, r.mesh.position.z);
      scene.add(freshTag);
      r.tag = freshTag;
    } catch (e2) {}
  }

  // Cuerpo remoto (Fase 1): BodyRig npc con camiseta de faccion; el yaw del
  // snapshot es del container del jugador remoto, y el cuerpo local se monta
  // con yaw+PI sobre el container (BODY_MOUNT.yawPlayer) -> mismo offset aca.
  function createRemoteBody(uid, snap, meta, hex, css) {
    if (typeof createBody !== 'function') return null;
    var body = null;
    try {
      body = createBody({
        mode: 'npc',
        bodyTypeId: 'normie',
        palette: { shirt: hex },
        showGunStub: false,
        mountOnCharacter: false
      });
    } catch (e) { return null; }
    if (!body || !body.root) return null;
    try {
      if (!blobGeo) blobGeo = new THREE.CircleGeometry(0.42, 20);
      var blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({
        color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false
      }));
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(snap.x, Math.max(0.14, snap.y - 0.85), snap.z);
      blob.renderOrder = 1;
      body.root.position.set(snap.x, snap.y - 0.8, snap.z);
      body.root.rotation.y = snap.yaw + Math.PI;
      scene.add(body.root);
      scene.add(blob);
      var tag = makeNameTag(String(meta.n || 'Jugador').slice(0, 16), css);
      tag.position.set(snap.x, snap.y + 0.95, snap.z);
      scene.add(tag);
      body.update(0.016, { moving: false, onGround: true, speedH: 0 });
      var r = {
        kind: 'body',
        body: body,
        mesh: body.root,
        blob: blob,
        tag: tag,
        css: css,
        snaps: [snap],
        name: String(meta.n || 'Jugador').slice(0, 16),
        faction: meta.f || null,
        toolState: snap.toolState || 0,
        ts: Date.now(),
        phase: 0,
        speed: 0,
        lastX: snap.x,
        lastZ: snap.z,
        emoteT: 0,
        bubbleUntil: 0
      };
      if (r.toolState >= 1 && body.ensureGunProp) {
        try { body.ensureGunProp(r.toolState === 2); } catch (eG) {}
      }
      tagPresenceRemote(r, uid);
      state.remotes[uid] = r;
      ensureAnimLoop();
      return r;
    } catch (e2) {
      try { if (body.dispose) body.dispose(); } catch (e3) {}
      return null;
    }
  }

  function createRemote(uid, snap) {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var meta = state.pendingMeta[uid] || {};
    var faction = meta.f || null;
    var name = String(meta.n || 'Jugador').slice(0, 16);
    var hex = FACTION_HEX[faction] || 0x888888;
    var css = FACTION_CSS[faction] || '#ffffff';
    var asBody = createRemoteBody(uid, snap, meta, hex, css);
    if (asBody) return asBody;
    if (!capsuleGeo) {
      try { capsuleGeo = new THREE.CapsuleGeometry(0.35, 1.0, 4, 8); }
      catch (e) { return null; }
    }
    if (!blobGeo) {
      try { blobGeo = new THREE.CircleGeometry(0.42, 20); }
      catch (e2) { return null; }
    }
    var mesh = new THREE.Mesh(capsuleGeo, new THREE.MeshStandardMaterial({
      color: hex, roughness: 0.6, transparent: true, opacity: 0.92
    }));
    mesh.position.set(snap.x, snap.y, snap.z);
    mesh.rotation.y = snap.yaw;
    var blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false
    }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(snap.x, Math.max(0.14, snap.y - 0.85), snap.z);
    blob.renderOrder = 1;
    var tag = makeNameTag(name, css);
    tag.position.set(snap.x, snap.y + 1.5, snap.z);
    try { scene.add(mesh); scene.add(blob); scene.add(tag); }
    catch (e3) { return null; }
    var r = {
      mesh: mesh,
      blob: blob,
      tag: tag,
      snaps: [snap],
      name: name,
      faction: faction,
      ts: Date.now(),
      phase: 0,
      speed: 0,
      lastX: snap.x,
      lastZ: snap.z
    };
    tagPresenceRemote(r, uid);
    state.remotes[uid] = r;
    ensureAnimLoop();
    return r;
  }

  function decodePose(arr) {
    if (!Array.isArray(arr) || arr.length < 6) return null;
    for (var i = 1; i < 6; i++) {
      if (typeof arr[i] !== 'number' || !isFinite(arr[i])) return null;
    }
    var yaw16 = ((Math.floor(arr[4]) % 16) + 16) % 16;
    return {
      seq: Math.floor(Number(arr[0]) || 0),
      x: arr[1] / 10,
      y: arr[2] / 10,
      z: arr[3] / 10,
      yaw: (yaw16 / 16) * Math.PI * 2,
      poseState: Math.max(0, Math.min(2, Math.floor(arr[5] || 0))),
      toolState: Math.max(0, Math.min(2, Math.floor(arr[6] || 0))),
      t: Date.now()
    };
  }

  function pushSnapshot(uid, arr) {
    var snap = decodePose(arr);
    if (!snap) return;
    var r = state.remotes[uid] || createRemote(uid, snap);
    if (!r) return;
    var last = r.snaps[r.snaps.length - 1];
    if (last && snap.seq === last.seq) return;
    r.snaps.push(snap);
    while (r.snaps.length > SNAP_KEEP) r.snaps.shift();
    r.ts = Date.now();
  }

  function sampleRemote(r, renderTs) {
    var snaps = r.snaps;
    if (!snaps.length) return null;
    if (snaps.length === 1 || renderTs <= snaps[0].t) return snaps[0];
    for (var i = 1; i < snaps.length; i++) {
      if (snaps[i].t >= renderTs) {
        var a = snaps[i - 1];
        var b = snaps[i];
        var span = Math.max(1, b.t - a.t);
        var f = Math.min(1, Math.max(0, (renderTs - a.t) / span));
        var dyaw = b.yaw - a.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        return {
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
          z: a.z + (b.z - a.z) * f,
          yaw: a.yaw + dyaw * f,
          poseState: b.poseState,
          toolState: b.toolState || 0
        };
      }
    }
    return snaps[snaps.length - 1];
  }

  function ensureAnimLoop() {
    if (animRunning) return;
    animRunning = true;
    function frame(ts) {
      var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      var hasRemotes = false;
      try {
        var p = (typeof player !== 'undefined' && player && player.container) ?
          player.container.position : null;
        var renderTs = Date.now() - INTERP_DELAY_MS;
        var maxD2 = INTEREST_M * INTEREST_M;
        Object.keys(state.remotes).forEach(function (uid) {
          var r = state.remotes[uid];
          if (!r) return;
          hasRemotes = true;
          var s = sampleRemote(r, renderTs);
          if (!s) return;
          var moved = Math.sqrt(
            Math.pow(s.x - r.lastX, 2) + Math.pow(s.z - r.lastZ, 2));
          var instSpeed = dt > 0 ? moved / dt : 0;
          r.speed += (instSpeed - r.speed) * Math.min(1, dt * 8);
          r.lastX = s.x;
          r.lastZ = s.z;
          var moving = r.speed > 0.35;
          if (moving) r.phase += dt * (4 + r.speed * 2.2);
          var bob = moving ?
            Math.abs(Math.sin(r.phase)) * (s.poseState === 2 ? 0.09 : 0.06) : 0;
          if (r.kind !== 'body' && r.emoteT && (Date.now() - r.emoteT) < 900) bob += 0.12;
          r.mesh.position.set(s.x, s.y + bob, s.z);
          r.mesh.rotation.y = s.yaw;
          r.mesh.rotation.z = moving ? Math.sin(r.phase) * 0.05 : 0;
          r.mesh.scale.y = moving ? 1 - Math.abs(Math.sin(r.phase)) * 0.04 : 1;
          if (r.kind === 'body' && r.body && r.body.root) {
            r.body.root.position.set(s.x, s.y - 0.8 + bob, s.z);
            r.body.root.rotation.y = s.yaw + Math.PI;
            r.body.root.rotation.z = 0;
            r.body.root.scale.y = 1;
            if ((s.toolState || 0) !== r.toolState) {
              r.toolState = s.toolState || 0;
              try {
                if (r.toolState >= 1 && r.body.ensureGunProp) r.body.ensureGunProp(r.toolState === 2);
                else if (r.body.hideGunProp) r.body.hideGunProp();
              } catch (eT) {}
            }
            try {
              r.body.update(dt, {
                moving: moving, onGround: true, speedH: r.speed,
                sprint: s.poseState === 2
              });
            } catch (eU) {}
          }
          if (r.bubbleUntil && Date.now() > r.bubbleUntil) {
            r.bubbleUntil = 0;
            redrawTag(r, null);
          }
          if (r.blob) {
            r.blob.position.set(s.x, Math.max(0.14, s.y - 0.85), s.z);
          }
          r.tag.position.set(
            s.x,
            (r.kind === 'body' ? s.y - 0.8 : s.y) + bob + (r.kind === 'body' ? 1.78 : 1.5),
            s.z
          );
          var visible = true;
          var dist = 0;
          if (p) {
            var dx = s.x - p.x;
            var dz = s.z - p.z;
            dist = Math.sqrt(dx * dx + dz * dz);
            if (dist > INTEREST_M) visible = false;
          }
          var fade = 1;
          if (dist > 30) fade = Math.max(0.45, 1 - (dist - 30) / 18 * 0.55);
          if (r.mesh.material) r.mesh.material.opacity = 0.92 * fade;
          if (r.tag.material) {
            r.tag.material.opacity = dist < 20 ? 1 :
              Math.max(0, 1 - (dist - 20) / 10);
          }
          if (r.tag.material) r.tag.visible = visible && dist < 30;
          r.mesh.visible = visible;
          if (r.blob) r.blob.visible = visible;
        });
      } catch (e) {}
      if (hasRemotes || state.qid) {
        requestAnimationFrame(frame);
      } else {
        animRunning = false;
        lastTs = 0;
      }
    }
    requestAnimationFrame(frame);
  }

  function playersPath(qid, cell) {
    return 'quadrantPresence/' + qid + '/cells/' + cell + '/players';
  }

  function metaPath(qid, cell) {
    return 'quadrantPresence/' + qid + '/cells/' + cell + '/meta';
  }

  function combatPath(qid, cell) {
    return 'quadrantPresence/' + qid + '/cells/' + cell + '/combat';
  }

  function tagPresenceRemote(r, uid) {
    try {
      if (!r || !r.mesh) return;
      r.mesh.userData = r.mesh.userData || {};
      r.mesh.userData.isRemotePlayer = true;
      r.mesh.userData.remoteUid = uid;
      r.mesh.userData.presenceFree = true;
    } catch (eTagP) {}
  }

  // Combate entre pares cercanos: eventos discretos (no stream). El
  // tirador raycastea contra el remoto interpolado y solo avisa si
  // hubo hit; la victima valida distancia/cooldown/dano y aplica.
  function publishCombatEvent(targetUid, kind, weapon, dmg, reach) {
    try {
      if (!state.uid || !state.qid || !state.cell || inCoopRoom()) return false;
      if (!targetUid || targetUid === state.uid) return false;
      var nowP = Date.now();
      var minGapP = kind === 'shot' ? 100 : 250;
      if (nowP - (state.combatLast[kind] || 0) < minGapP) return false;
      state.combatLast[kind] = nowP;
      var database = db();
      if (!database) return false;
      var pp = (typeof player !== 'undefined' && player &&
        player.container) ? player.container.position : null;
      if (!pp) return false;
      state.combatSeq++;
      var capP = kind === 'shot' ? 20 : 32;
      var payload = {
        u: targetUid, k: kind,
        w: String(weapon || '').slice(0, 14),
        d: Math.max(1, Math.min(capP, Math.round(Number(dmg) || 1))),
        t: nowP, s: state.combatSeq,
        x: Math.round(pp.x * 10), y: Math.round(pp.y * 10),
        z: Math.round(pp.z * 10),
        r: Math.round((Number(reach) || 2.2) * 10) / 10
      };
      var cRef = database.ref(combatPath(state.qid, state.cell))
        .child(state.uid);
      cRef.push(payload).catch(function () {});
      if (nowP - (state.combatPruneAt || 0) > 5000) {
        state.combatPruneAt = nowP;
        try {
          cRef.orderByChild('t').endAt(nowP - 30000).once('value')
            .then(function (snapOld) {
              if (!snapOld) return;
              snapOld.forEach(function (ch) {
                try { ch.ref.remove(); } catch (eRm) {}
              });
            }).catch(function () {});
        } catch (ePrune) {}
      }
      return true;
    } catch (eCombatOut) { return false; }
  }

  function handleCombatEvent(senderUid, eventId, p) {
    try {
      if (!p || p.u !== state.uid) return;
      var seenKey = senderUid + '/' + eventId;
      if (state.combatSeen[seenKey]) return;
      state.combatSeen[seenKey] = 1;
      var seenKeys = Object.keys(state.combatSeen);
      if (seenKeys.length > 400) {
        for (var si2 = 0; si2 < 200; si2++) {
          delete state.combatSeen[seenKeys[si2]];
        }
      }
      var nowC = Date.now();
      var ts = Math.floor(Number(p.t) || 0);
      if (!ts || Math.abs(nowC - ts) > 6000) return;
      var seqC = Math.floor(Number(p.s) || 0);
      if (seqC <= (state.combatSeqBySender[senderUid] || 0)) return;
      state.combatSeqBySender[senderUid] = seqC;
      var kindC = String(p.k || '');
      if (kindC !== 'shot' && kindC !== 'melee' && kindC !== 'tool') return;
      var lk = senderUid + ':' + kindC;
      var minGapC = kindC === 'shot' ? 90 : 220;
      if (nowC - (state.combatLastHit[lk] || 0) < minGapC) return;
      var remoteC = state.remotes[senderUid];
      var senderFaction = remoteC && remoteC.faction ? remoteC.faction : null;
      if (!senderFaction) {
        var pendM = state.pendingMeta[senderUid];
        senderFaction = pendM && pendM.f ? pendM.f : null;
      }
      var myFac = myFaction();
      if (!senderFaction || !myFac || senderFaction === myFac) return;
      var px = (typeof player !== 'undefined' && player &&
        player.container) ? player.container.position : null;
      if (!px) return;
      var distC = Math.hypot(
        Math.floor(Number(p.x) || 0) / 10 - px.x,
        Math.floor(Number(p.z) || 0) / 10 - px.z);
      var maxDistC = kindC === 'shot' ? 150 :
        (Math.floor(Number(p.r) || 22) / 10 + 3.5);
      if (distC > maxDistC) return;
      var dmgC = Math.floor(Number(p.d) || 0);
      if (dmgC <= 0) return;
      var capC = kindC === 'shot' ? 20 : 32;
      if (dmgC > capC) dmgC = capC;
      state.combatLastHit[lk] = nowC;
      if (typeof player !== 'undefined' && player &&
          typeof player.takeDamage === 'function') {
        player.takeDamage(dmgC, { preScaled: true, fromPlayer: true });
      }
    } catch (eCombatIn) {}
  }

  function collectPresenceHitMeshes() {
    var out = [];
    try {
      Object.keys(state.remotes).forEach(function (uid) {
        var r = state.remotes[uid];
        if (r && r.mesh) out.push(r.mesh);
      });
    } catch (eCollect) {}
    return out;
  }

  function subscribeCell(cell) {
    if (state.cellSubs[cell] || !state.qid) return;
    var database = db();
    if (!database) return;
    var sub = { playersRef: null, metaRef: null };
    try {
      sub.playersRef = database.ref(playersPath(state.qid, cell));
      var onPose = function (snap) {
        if (!snap || snap.key === state.uid) return;
        pushSnapshot(snap.key, snap.val());
      };
      sub.playersRef.on('child_added', onPose);
      sub.playersRef.on('child_changed', onPose);
      sub.playersRef.on('child_removed', function (snap) {
        if (snap) removeRemote(snap.key);
      });
    } catch (e) { sub.playersRef = null; }
    try {
      sub.metaRef = database.ref(metaPath(state.qid, cell));
      var onMeta = function (snap) {
        if (!snap || snap.key === state.uid) return;
        var m = snap.val();
        state.pendingMeta[snap.key] = m || {};
        var r = state.remotes[snap.key];
        if (r) applyRemoteMeta(r, snap.key, m);
      };
      sub.metaRef.on('child_added', onMeta);
      sub.metaRef.on('child_changed', onMeta);
      sub.metaRef.on('child_removed', function (snap) {
        if (snap) delete state.pendingMeta[snap.key];
      });
    } catch (e2) { sub.metaRef = null; }
    try {
      sub.combatRef = database.ref(combatPath(state.qid, cell));
      sub.combatSenders = {};
      sub.combatRef.on('child_added', function (snap) {
        if (!snap || snap.key === state.uid) return;
        var senderUid = snap.key;
        if (sub.combatSenders[senderUid]) return;
        var sRef = sub.combatRef.child(senderUid);
        sub.combatSenders[senderUid] = sRef;
        sRef.on('child_added', function (evSnap) {
          if (evSnap) {
            handleCombatEvent(senderUid, evSnap.key, evSnap.val());
          }
        });
      });
    } catch (e3) { sub.combatRef = null; }
    state.cellSubs[cell] = sub;
  }

  function unsubscribeCell(cell) {
    var sub = state.cellSubs[cell];
    if (!sub) return;
    try { if (sub.playersRef) sub.playersRef.off(); } catch (e) {}
    try { if (sub.metaRef) sub.metaRef.off(); } catch (e2) {}
    try {
      if (sub.combatSenders) {
        Object.keys(sub.combatSenders).forEach(function (sk) {
          try { sub.combatSenders[sk].off(); } catch (eSk) {}
        });
      }
      if (sub.combatRef) sub.combatRef.off();
    } catch (e3) {}
    delete state.cellSubs[cell];
  }

  function syncNeighborhoods(myCell) {
    if (!myCell || !state.qid) return;
    var c = parseCellKey(myCell);
    var need = {};
    for (var dx = -1; dx <= 1; dx++) {
      for (var dz = -1; dz <= 1; dz++) {
        var nx = c.cx + dx;
        var nz = c.cz + dz;
        if (nx < 0 || nz < 0 || nx >= CELL_GRID || nz >= CELL_GRID) continue;
        need[nx + '_' + nz] = true;
      }
    }
    Object.keys(state.cellSubs).forEach(function (k) {
      if (!need[k]) unsubscribeCell(k);
    });
    Object.keys(need).forEach(subscribeCell);
  }

  function joinCell(cell) {
    var database = db();
    if (!database || !cell || !state.qid || !state.uid) return;
    var oldCell = state.cell;
    if (oldCell && oldCell !== cell) {
      try {
        if (state.ownPlayersRef) state.ownPlayersRef.onDisconnect().cancel();
        state.ownPlayersRef && state.ownPlayersRef.remove();
      } catch (e) {}
      try {
        if (state.ownMetaRef) state.ownMetaRef.onDisconnect().cancel();
        state.ownMetaRef && state.ownMetaRef.remove();
      } catch (e2) {}
    }
    state.cell = cell;
    state.ownPlayersRef = database.ref(playersPath(state.qid, cell) + '/' + state.uid);
    state.ownMetaRef = database.ref(metaPath(state.qid, cell) + '/' + state.uid);
    try { state.ownPlayersRef.onDisconnect().remove(); } catch (e3) {}
    try { state.ownMetaRef.onDisconnect().remove(); } catch (e4) {}
    state.metaKey = '';
    syncNeighborhoods(cell);
    publishPose(true);
  }

  function publishPose(force) {
    if (!state.uid || !state.qid || !state.cell || inCoopRoom()) return;
    if (!state.ownPlayersRef) return;
    if (typeof player === 'undefined' || !player || !player.container) return;
    if (typeof document !== 'undefined' && document.hidden && !force) return;
    try {
      var pp = player.container.position;
      var yaw = player.container.rotation.y || 0;
      var now = Date.now();
      var dx = pp.x - state.lastPub.x;
      var dz = pp.z - state.lastPub.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var dyaw = Math.abs(yaw - state.lastPub.yaw);
      var heartbeat = (now - state.lastPub.ts) > HEARTBEAT_MS;
      if (!force && dist <= PUBLISH_MOVE_M && dyaw < PUBLISH_YAW_RAD && !heartbeat) return;
      var dtPub = Math.max(0.25, (now - state.lastPub.ts) / 1000);
      var speed = state.lastPub.ts ? dist / dtPub : 0;
      var poseState = 0;
      if (player.isSprinting || speed > 7) poseState = 2;
      else if (speed > 0.4 || dist > PUBLISH_MOVE_M) poseState = 1;
      var yawNorm = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      var yaw16 = Math.floor((yawNorm / (Math.PI * 2)) * 16) % 16;
      var toolState = 0;
      try {
        if (player.currentTool === 'gun') toolState = 2;
        else if (player.inventory && player.inventory.items &&
          player.inventory.items.some(function (it) {
            return it && (it.id === 'pistol' || it.toolType === 'gun');
          })) toolState = 1;
      } catch (eTool) {}
      state.seq++;
      state.ownPlayersRef.set([
        state.seq,
        Math.round(pp.x * 10),
        Math.round(pp.y * 10),
        Math.round(pp.z * 10),
        yaw16,
        poseState,
        toolState
      ]);
      var metaNow = myName() + '|' + (myFaction() || '');
      if (metaNow !== state.metaKey && state.ownMetaRef) {
        state.metaKey = metaNow;
        state.ownMetaRef.set({ n: myName(), f: myFaction() });
      }
      state.lastPub = { x: pp.x, y: pp.y, z: pp.z, yaw: yaw, ts: now };
    } catch (e) {}
  }

  function unsubscribeQid() {
    Object.keys(state.cellSubs).forEach(unsubscribeCell);
    try { if (state.chatRef) state.chatRef.off(); } catch (e2) {}
    state.chatRef = null;
    try { if (state.emotesRef) state.emotesRef.off(); } catch (e2) {}
    state.emotesRef = null;
    Object.keys(state.remotes).forEach(removeRemote);
  }

  function leaveCurrentQid() {
    if (state.qid && state.uid && state.cell) {
      try {
        var database = db();
        if (database) {
          database.ref(playersPath(state.qid, state.cell) + '/' + state.uid).remove();
          database.ref(metaPath(state.qid, state.cell) + '/' + state.uid).remove();
        }
      } catch (e) {}
    }
    unsubscribeQid();
    state.qid = null;
    state.cell = null;
    state.ownPlayersRef = null;
    state.ownMetaRef = null;
    state.metaKey = '';
    state.lastPub = { x: 0, y: 0, z: 0, yaw: 0, ts: 0 };
  }

  // Limpieza de canales con push (chat/emotes): las poses se sobreescriben
  // en la misma clave y se borran al salir, pero push acumula para siempre.
  // Cada cliente purga lo de mas de 1 hora al suscribirse y cada minuto; las
  // reglas solo permiten borrar mensajes con t < now - 1h.
  function pruneChannel(qid, channel) {
    var database = db();
    if (!database || !qid) return;
    try {
      var ref = database.ref('quadrantPresence/' + qid + '/' + channel);
      ref.orderByChild('t').limitToFirst(50).once('value', function (snap) {
        var cutoff = Date.now() - 3600000;
        var updates = {};
        var n = 0;
        if (snap) {
          snap.forEach(function (child) {
            var d = child && child.val();
            var t = d ? Number(d.t) : 0;
            if (t && t < cutoff) {
              updates[child.key] = null;
              n++;
            }
          });
        }
        if (n) {
          var pr = ref.update(updates);
          if (pr && pr.catch) pr.catch(function () {});
        }
      }, function () {});
    } catch (e) {}
  }
  function pruneOldChannelMessages() {
    if (!state.qid || !state.uid) return;
    var now = Date.now();
    if (state.lastPrune && now - state.lastPrune < 60000) return;
    state.lastPrune = now;
    pruneChannel(state.qid, 'chat');
    pruneChannel(state.qid, 'emotes');
  }

  function subscribeChat(qid) {
    var database = db();
    if (!database) return;
    try {
      state.chatRef = database.ref('quadrantPresence/' + qid + '/chat').limitToLast(30);
      pruneChannel(qid, 'chat');
      state.chatRef.on('child_added', function (snap) {
        var d = snap && snap.val();
        if (!d || typeof d.m !== 'string') return;
        chatLine(d.n || '?', d.m, d.u === state.uid, d.u);
      });
    } catch (e) { state.chatRef = null; }
  }

  // —— Chat de sector (patrón del chat coop) ——
  function ensurePanel() {
    var panel = document.getElementById('quadChat');
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'quadChat';
    panel.style.cssText = 'position:fixed;left:12px;bottom:96px;width:340px;max-width:70vw;' +
      'background:rgba(10,14,18,.88);border:1px solid #3a5a3a;border-radius:6px;padding:8px;' +
      'color:#dfe8d8;font:12px/1.45 monospace;z-index:9998;display:none;';
    panel.innerHTML = '<div id="quadChatLog" style="height:120px;overflow-y:auto;margin-bottom:6px;"></div>' +
      '<input id="quadChatInput" maxlength="140" placeholder="Enter: enviar · Esc: cerrar" ' +
      'autocomplete="off" style="width:100%;box-sizing:border-box;background:#0c120c;color:#dfe8d8;' +
      'border:1px solid #3a5a3a;border-radius:4px;padding:5px 7px;font:12px monospace;">';
    document.body.appendChild(panel);
    var input = document.getElementById('quadChatInput');
    input.addEventListener('keydown', function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter') sendChat();
      if (ev.key === 'Escape') toggleChat(false);
    });
    return panel;
  }

  function chatLine(name, msg, mine, uid) {
    var box = document.getElementById('quadChatLog');
    if (!box) return;
    var div = document.createElement('div');
    var b = document.createElement('b');
    b.textContent = String(name).slice(0, 16) + ': ';
    b.style.color = mine ? '#9fd49f' : '#d8c98a';
    var span = document.createElement('span');
    span.textContent = String(msg).slice(0, 140);
    div.appendChild(b);
    div.appendChild(span);
    box.appendChild(div);
    while (box.children.length > 30) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
    if (uid && !mine) {
      var rB = state.remotes[uid];
      if (rB) {
        rB.bubbleUntil = Date.now() + 4000;
        redrawTag(rB, msg);
      }
    }
  }

  function toggleChat(force) {
    var panel = ensurePanel();
    if (!panel) return;
    var show = (typeof force === 'boolean') ? force : !state.panelOpen;
    state.panelOpen = show;
    panel.style.display = show ? 'block' : 'none';
    if (show) {
      try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
      setTimeout(function () {
        try {
          var input = document.getElementById('quadChatInput');
          if (input) input.focus();
        } catch (e2) {}
      }, 50);
    } else {
      try {
        if (typeof lockPointer === 'function') lockPointer();
      } catch (e3) {}
    }
  }

  function sendChat() {
    if (!state.uid || !state.qid || inCoopRoom()) return;
    var input = document.getElementById('quadChatInput');
    if (!input) return;
    var text = (input.value || '').trim().slice(0, 140);
    if (!text) return;
    var now = Date.now();
    if (now - state.lastSend < 1500) return;
    state.lastSend = now;
    input.value = '';
    var database = db();
    if (!database) return;
    try {
      var msg = {
        u: state.uid,
        n: myName(),
        m: text,
        t: firebase.database.ServerValue.TIMESTAMP
      };
      var chatPush = database.ref('quadrantPresence/' + state.qid + '/chat').push(msg);
      if (chatPush && chatPush.catch) chatPush.catch(function () {});
    } catch (e) {}
  }

  // —— Emotes entre jugadores cercanos (Fase 2) ——
  function playEmote(emote) {
    var e = emote === 'cheer' ? 'cheer' : 'wave';
    var now = Date.now();
    if (state.lastEmote && now - state.lastEmote < 2000) return false;
    state.lastEmote = now;
    try {
      if (typeof player !== 'undefined' && player && player.body && player.body.playEmote) {
        player.body.playEmote(e);
      }
    } catch (err) {}
    if (state.uid && state.qid && !inCoopRoom()) {
      var database = db();
      if (database) {
        try {
          var emotePush = database.ref('quadrantPresence/' + state.qid + '/emotes').push({
            u: state.uid, n: myName(), e: e,
            t: firebase.database.ServerValue.TIMESTAMP
          });
          if (emotePush && emotePush.catch) emotePush.catch(function () {});
        } catch (e2) {}
      }
    }
    return true;
  }

  function applyRemoteEmote(uid, emote) {
    var r = state.remotes[uid];
    if (!r) return;
    r.emoteT = Date.now();
    if (r.body && r.body.playEmote) {
      try { r.body.playEmote(emote === 'cheer' ? 'cheer' : 'wave'); } catch (e) {}
    }
  }

  function subscribeEmotes(qid) {
    var database = db();
    if (!database) return;
    try {
      state.emotesRef = database.ref('quadrantPresence/' + qid + '/emotes').limitToLast(20);
      pruneChannel(qid, 'emotes');
      state.emotesRef.on('child_added', function (snap) {
        var d = snap && snap.val();
        if (!d || !d.u || d.u === state.uid) return;
        if (d.t && (Date.now() - Number(d.t)) > 15000) return;
        applyRemoteEmote(d.u, d.e);
      });
    } catch (e) { state.emotesRef = null; }
  }

  // Inspeccionar al jugador mas cercano (<7 m): nombre, faccion y pistola.
  function inspectNearest() {
    var best = null;
    var bd = 7;
    try {
      var pp = (typeof player !== 'undefined' && player && player.container) ?
        player.container.position : null;
      if (!pp) return null;
      Object.keys(state.remotes).forEach(function (uid) {
        var r = state.remotes[uid];
        if (!r || !r.mesh) return;
        var dx = r.mesh.position.x - pp.x;
        var dz = r.mesh.position.z - pp.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < bd) { bd = dist; best = { r: r, dist: dist }; }
      });
    } catch (e) {}
    var msg;
    if (!best) {
      msg = 'No hay nadie cerca para inspeccionar.';
    } else {
      var fl = ({ peronia: 'Peronia', chetoslovakia: 'Chetoslovakia', franjaDegrassa: 'Franja Degrassa' })[best.r.faction] || 'sin facción';
      var tool = best.r.toolState === 2 ? ' · pistola en mano' :
        (best.r.toolState === 1 ? ' · pistola enfundada' : '');
      msg = best.r.name + ' · ' + fl + tool + ' · a ' + best.dist.toFixed(1) + ' m';
    }
    try { if (typeof lvToast === 'function') lvToast(msg); } catch (e2) {}
    return best ? { name: best.r.name, faction: best.r.faction, dist: best.dist } : null;
  }

  // —— Settings remotos (worldSettings/presence en RTDB; solo admins escriben) ——
  function subscribePresenceSettings() {
    if (state.settingsRef) return;
    var database = db();
    if (!database) return;
    try {
      state.settingsRef = database.ref('worldSettings/presence');
      state.settingsRef.on('value', function (snap) {
        var v = snap && snap.val();
        presenceRemoteCfg = sanitizePresenceCfg(v || {});
        applyEffectivePresenceCfg();
        refreshPresencePanel();
      });
    } catch (e) { state.settingsRef = null; }
  }

  // —— Panel de presupuesto de red (F2, ajuste local en vivo) ——
  var presencePanelOpen = false;
  function ensurePresencePanel() {
    var panel = document.getElementById('presenceCfgPanel');
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'presenceCfgPanel';
    panel.style.cssText = 'position:fixed;right:12px;top:96px;width:300px;max-width:88vw;' +
      'background:rgba(10,14,18,.92);border:1px solid #3a5a3a;border-radius:6px;padding:10px;' +
      'color:#dfe8d8;font:12px/1.5 monospace;z-index:9998;display:none;';
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
      '<b>Red de presencia</b><span id="pccSource" style="opacity:.75"></span></div>' +
      '<label style="display:block;margin-bottom:8px;">Perfil ' +
      '<select id="pccProfile" style="width:100%;background:#0c120c;color:#dfe8d8;border:1px solid #3a5a3a;padding:4px;">' +
      '<option value="eco">Eco (ahorro)</option>' +
      '<option value="standard">Estándar</option>' +
      '<option value="smooth">Suave</option>' +
      '<option value="custom">Personalizado</option></select></label>' +
      '<label style="display:block;">Publicación <span id="pccTickVal"></span><br>' +
      '<input id="pccTick" type="range" min="100" max="1000" step="16" style="width:100%;"></label>' +
      '<label style="display:block;">Radio de interés <span id="pccInterestVal"></span><br>' +
      '<input id="pccInterest" type="range" min="16" max="80" step="2" style="width:100%;"></label>' +
      '<label style="display:block;">Delay de interpolación <span id="pccInterpVal"></span><br>' +
      '<input id="pccInterp" type="range" min="0" max="400" step="10" style="width:100%;"></label>' +
      '<label style="display:block;">Heartbeat <span id="pccHbVal"></span><br>' +
      '<input id="pccHb" type="range" min="3000" max="20000" step="1000" style="width:100%;"></label>' +
      '<div style="display:flex;gap:8px;margin-top:8px;align-items:center;">' +
      '<button id="pccReset" type="button" style="background:#14261a;color:#dfe8d8;border:1px solid #3a5a3a;padding:4px 8px;cursor:pointer;">Restablecer local</button>' +
      '<span id="pccNote" style="opacity:.7"></span></div>' +
      '<div style="opacity:.65;margin-top:6px;">Ajuste local en vivo. Si hay config remota (admin), manda esa.</div>';
    document.body.appendChild(panel);
    function onInput() {
      setLocalPresenceCfg({
        profile: 'custom',
        publishTickMs: Number(document.getElementById('pccTick').value),
        interestM: Number(document.getElementById('pccInterest').value),
        interpDelayMs: Number(document.getElementById('pccInterp').value),
        heartbeatMs: Number(document.getElementById('pccHb').value)
      });
      var prof = document.getElementById('pccProfile');
      if (prof) prof.value = 'custom';
      refreshPresencePanel();
    }
    ['pccTick', 'pccInterest', 'pccInterp', 'pccHb'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', onInput);
    });
    var profEl = document.getElementById('pccProfile');
    if (profEl) {
      profEl.addEventListener('change', function () {
        var preset = PRESENCE_PROFILES[profEl.value];
        if (!preset) return;
        presenceLocalCfg = Object.assign({}, preset, { profile: profEl.value });
        saveLocalPresenceCfg();
        applyEffectivePresenceCfg();
        refreshPresencePanel();
      });
    }
    var resetEl = document.getElementById('pccReset');
    if (resetEl) {
      resetEl.addEventListener('click', function () {
        resetLocalPresenceCfg();
        refreshPresencePanel();
      });
    }
    return panel;
  }

  function refreshPresencePanel() {
    var panel = document.getElementById('presenceCfgPanel');
    if (!panel) return;
    var c = effectivePresenceCfg();
    function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = String(v); }
    function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
    setVal('pccTick', c.publishTickMs);
    setVal('pccInterest', c.interestM);
    setVal('pccInterp', c.interpDelayMs);
    setVal('pccHb', c.heartbeatMs);
    setTxt('pccTickVal', (1000 / Math.max(1, c.publishTickMs)).toFixed(1) + ' poses/s máx');
    setTxt('pccInterestVal', c.interestM + ' m');
    setTxt('pccInterpVal', c.interpDelayMs + ' ms');
    setTxt('pccHbVal', (c.heartbeatMs / 1000).toFixed(0) + ' s quieto');
    var prof = document.getElementById('pccProfile');
    if (prof) {
      prof.value = PRESENCE_PROFILES[c.profile] ? c.profile : 'custom';
    }
    var remoteOn = Object.keys(sanitizePresenceCfg(presenceRemoteCfg)).length > 0;
    setTxt('pccSource', remoteOn ? '(remoto activo)' : '');
    setTxt('pccNote', 'tick ' + c.publishTickMs + ' ms');
  }

  function togglePresencePanel(force) {
    var panel = ensurePresencePanel();
    if (!panel) return;
    presencePanelOpen = typeof force === 'boolean' ? force : !presencePanelOpen;
    panel.style.display = presencePanelOpen ? 'block' : 'none';
    if (presencePanelOpen) refreshPresencePanel();
  }

  function tick() {
    if (!state.uid || inCoopRoom()) {
      if (state.qid) leaveCurrentQid();
      return;
    }
    var qid = currentQid();
    if (!qid) {
      if (state.qid) leaveCurrentQid();
      return;
    }
    if (qid !== state.qid) {
      leaveCurrentQid();
      state.qid = qid;
      subscribeChat(qid);
      subscribeEmotes(qid);
      if (!state.hinted) {
        state.hinted = true;
        try {
          if (typeof lvToast === 'function') {
            lvToast('Sector compartido: T chat · H saludo · O cheer · I inspeccionar · F2 red.');
          }
        } catch (e) {}
      }
    }
    if (typeof player !== 'undefined' && player && player.container) {
      var myCell = cellKeyFor(
        player.container.position.x, player.container.position.z);
      if (myCell !== state.cell) joinCell(myCell);
    }
    publishPose(false);
    pruneOldChannelMessages();
    var now = Date.now();
    Object.keys(state.remotes).forEach(function (uid) {
      var r = state.remotes[uid];
      if (r && (now - r.ts) > STALE_MS) removeRemote(uid);
    });
  }

  function boot() {
    if (state.started) return;
    state.started = true;
    state.tickMs = effectivePresenceCfg().publishTickMs;
    applyEffectivePresenceCfg();
    state.tickTimer = setInterval(tick, state.tickMs);
    try {
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'F2') {
          var act = document.activeElement;
          if (act && act.id === 'quadChatInput') return;
          ev.preventDefault();
          togglePresencePanel();
          return;
        }
        if (!state.qid) return;
        var active = document.activeElement;
        if (active && active.id === 'quadChatInput') return;
        var key = String(ev.key || '').toLowerCase();
        if (key !== 't' && key !== 'h' && key !== 'o' && key !== 'i') return;
        try {
          if (global.LaGrietaDialog && global.LaGrietaDialog.isOpen()) return;
        } catch (e) {}
        try {
          if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
        } catch (e2) {}
        ev.preventDefault();
        if (key === 't') toggleChat();
        else if (key === 'h') playEmote('wave');
        else if (key === 'o') playEmote('cheer');
        else inspectNearest();
      }, true);
    } catch (e3) {}
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged(function (user) {
          if (user && user.uid && String(user.uid).indexOf('dev-local-') !== 0) {
            state.uid = user.uid;
            state.name = myName();
            subscribePresenceSettings();
            tick();
          } else {
            state.uid = null;
            leaveCurrentQid();
          }
        });
      }
    } catch (e4) {}
  }

  global.LaGrietaQuadrantPresence = {
    boot: boot,
    toggleChat: toggleChat,
    playEmote: playEmote,
    inspectNearest: inspectNearest,
    getState: function () {
      return {
        uid: state.uid,
        qid: state.qid,
        cell: state.cell,
        remotes: Object.keys(state.remotes).length,
        panelOpen: state.panelOpen,
        tickMs: state.tickMs || 0,
        cfg: effectivePresenceCfg(),
        remoteCfg: Object.assign({}, presenceRemoteCfg)
      };
    },
    getConfig: function () { return effectivePresenceCfg(); },
    setLocalConfig: function (patchObj) {
      var c = setLocalPresenceCfg(patchObj);
      refreshPresencePanel();
      return c;
    },
    resetLocalConfig: function () {
      var c = resetLocalPresenceCfg();
      refreshPresencePanel();
      return c;
    },
    toggleConfigPanel: function (force) { togglePresencePanel(force); },
    collectHitMeshes: collectPresenceHitMeshes,
    reportHit: publishCombatEvent
  };

  boot();
})(window);

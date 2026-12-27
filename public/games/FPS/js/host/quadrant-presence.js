// js/host/quadrant-presence.js — Presencia + chat del sector en modo cuadrante.
// Fase 1 económica (2026-12-26): sharding por celdas de 20 m (suscripción
// 3x3), pose empaquetada [seq,x10,y10,z10,yaw16,estado] estilo coop, meta
// (nombre/facción) separada escrita una vez por celda, buffer de
// interpolación con delay y marcha procedural sobre la cápsula.
// Rutas RTDB: quadrantPresence/{qid}/cells/{cell}/players/{uid} (pose)
//             quadrantPresence/{qid}/cells/{cell}/meta/{uid}    {n,f}
//             quadrantPresence/{qid}/chat/{pushId}               {u,n,m,t}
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
  var PUBLISH_MOVE_M = 0.6;
  var PUBLISH_YAW_RAD = 0.2;
  var HEARTBEAT_MS = 10000;
  var STALE_MS = 20000;
  var INTEREST_M = 48;
  var INTERP_DELAY_MS = 130;
  var SNAP_KEEP = 8;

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

  function makeNameTag(name, cssColor) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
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
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false
    });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.7, 0.425, 1);
    sprite.renderOrder = 999;
    return sprite;
  }

  function removeRemote(uid) {
    var r = state.remotes[uid];
    if (!r) return;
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
    try {
      if (r.mesh.material && r.mesh.material.color) r.mesh.material.color.setHex(hex);
    } catch (e) {}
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

  function createRemote(uid, snap) {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var meta = state.pendingMeta[uid] || {};
    var faction = meta.f || null;
    var name = String(meta.n || 'Jugador').slice(0, 16);
    var hex = FACTION_HEX[faction] || 0x888888;
    var css = FACTION_CSS[faction] || '#ffffff';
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
          poseState: b.poseState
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
          r.mesh.position.set(s.x, s.y + bob, s.z);
          r.mesh.rotation.y = s.yaw;
          r.mesh.rotation.z = moving ? Math.sin(r.phase) * 0.05 : 0;
          r.mesh.scale.y = moving ? 1 - Math.abs(Math.sin(r.phase)) * 0.04 : 1;
          if (r.blob) {
            r.blob.position.set(s.x, Math.max(0.14, s.y - 0.85), s.z);
          }
          r.tag.position.set(s.x, s.y + bob + 1.5, s.z);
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
    state.cellSubs[cell] = sub;
  }

  function unsubscribeCell(cell) {
    var sub = state.cellSubs[cell];
    if (!sub) return;
    try { if (sub.playersRef) sub.playersRef.off(); } catch (e) {}
    try { if (sub.metaRef) sub.metaRef.off(); } catch (e2) {}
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
      state.seq++;
      state.ownPlayersRef.set([
        state.seq,
        Math.round(pp.x * 10),
        Math.round(pp.y * 10),
        Math.round(pp.z * 10),
        yaw16,
        poseState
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

  function subscribeChat(qid) {
    var database = db();
    if (!database) return;
    try {
      state.chatRef = database.ref('quadrantPresence/' + qid + '/chat').limitToLast(30);
      state.chatRef.on('child_added', function (snap) {
        var d = snap && snap.val();
        if (!d || typeof d.m !== 'string') return;
        chatLine(d.n || '?', d.m, d.u === state.uid);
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

  function chatLine(name, msg, mine) {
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
      database.ref('quadrantPresence/' + state.qid + '/chat').push(msg);
    } catch (e) {}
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
      if (!state.hinted) {
        state.hinted = true;
        try {
          if (typeof lvToast === 'function') {
            lvToast('Estás en un sector compartido: T abre el chat del sector.');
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
    var now = Date.now();
    Object.keys(state.remotes).forEach(function (uid) {
      var r = state.remotes[uid];
      if (r && (now - r.ts) > STALE_MS) removeRemote(uid);
    });
  }

  function boot() {
    if (state.started) return;
    state.started = true;
    setInterval(tick, 1000);
    try {
      document.addEventListener('keydown', function (ev) {
        if (!state.qid) return;
        var active = document.activeElement;
        if (active && active.id === 'quadChatInput') return;
        if (ev.key !== 't' && ev.key !== 'T') return;
        try {
          if (global.LaGrietaDialog && global.LaGrietaDialog.isOpen()) return;
        } catch (e) {}
        try {
          if (typeof isGamePaused !== 'undefined' && isGamePaused) return;
        } catch (e2) {}
        ev.preventDefault();
        toggleChat();
      }, true);
    } catch (e3) {}
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged(function (user) {
          if (user && user.uid && String(user.uid).indexOf('dev-local-') !== 0) {
            state.uid = user.uid;
            state.name = myName();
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
    getState: function () {
      return {
        uid: state.uid,
        qid: state.qid,
        cell: state.cell,
        remotes: Object.keys(state.remotes).length,
        panelOpen: state.panelOpen
      };
    }
  };

  boot();
})(window);

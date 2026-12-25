// js/host/quadrant-presence.js — Presencia + chat del sector en modo cuadrante.
// Reutiliza los patrones del coop (net.js): cápsula + tag de nombre por
// remoto, interpolación suave, panel de chat con tope de 140 caracteres.
// A diferencia del legado por sectores del net, acá la clave es el
// cuadrante del atlas: solo ves a quienes están en tu mismo sector de
// Argenlandia. Requiere usuario Firebase real (devAuth no publica).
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
  var PUBLISH_MOVE_M = 0.6;
  var PUBLISH_YAW_RAD = 0.2;
  var HEARTBEAT_MS = 5000;
  var STALE_MS = 20000;
  var INTEREST_M = 48;

  var state = {
    started: false,
    uid: null,
    qid: null,
    name: 'Jugador',
    faction: null,
    playersRef: null,
    chatRef: null,
    remotes: {},
    lastPub: { x: 0, y: 0, z: 0, yaw: 0, ts: 0 },
    lastSend: 0,
    panelOpen: false,
    hinted: false
  };
  var capsuleGeo = null;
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
    try {
      if (r.mesh && r.mesh.material) r.mesh.material.dispose();
    } catch (e3) {}
    try {
      if (r.tag && r.tag.material) {
        if (r.tag.material.map) r.tag.material.map.dispose();
        r.tag.material.dispose();
      }
    } catch (e4) {}
    delete state.remotes[uid];
  }

  function remoteAvatar(uid, d) {
    if (!d || typeof d.x !== 'number' || typeof d.z !== 'number') return;
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return;
    var faction = d.f || null;
    var hex = FACTION_HEX[faction] || 0x888888;
    var css = FACTION_CSS[faction] || '#ffffff';
    var name = String(d.n || 'Jugador').slice(0, 16);
    var r = state.remotes[uid];
    if (!r) {
      if (!capsuleGeo) {
        try { capsuleGeo = new THREE.CapsuleGeometry(0.35, 1.0, 4, 8); }
        catch (e) { return; }
      }
      var mesh = new THREE.Mesh(capsuleGeo, new THREE.MeshStandardMaterial({
        color: hex, roughness: 0.6, transparent: true, opacity: 0.92
      }));
      mesh.position.set(d.x, (typeof d.y === 'number' ? d.y : 0.9), d.z);
      mesh.rotation.y = typeof d.yaw === 'number' ? d.yaw : 0;
      var tag = makeNameTag(name, css);
      tag.position.set(d.x, mesh.position.y + 1.5, d.z);
      try { scene.add(mesh); scene.add(tag); } catch (e) { return; }
      r = state.remotes[uid] = {
        mesh: mesh,
        tag: tag,
        tx: d.x, ty: typeof d.y === 'number' ? d.y : 0.9, tz: d.z,
        yaw: typeof d.yaw === 'number' ? d.yaw : 0,
        ts: Date.now(),
        name: name,
        faction: faction
      };
      ensureAnimLoop();
      return;
    }
    r.tx = d.x;
    r.ty = typeof d.y === 'number' ? d.y : r.ty;
    r.tz = d.z;
    if (typeof d.yaw === 'number') r.yaw = d.yaw;
    r.ts = Date.now();
    if (r.name !== name || r.faction !== faction) {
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
        var k = Math.min(1, dt * 10);
        var maxD2 = INTEREST_M * INTEREST_M;
        Object.keys(state.remotes).forEach(function (uid) {
          var r = state.remotes[uid];
          if (!r) return;
          hasRemotes = true;
          r.mesh.position.x += (r.tx - r.mesh.position.x) * k;
          r.mesh.position.z += (r.tz - r.mesh.position.z) * k;
          r.mesh.position.y += ((r.ty + 0.9) - r.mesh.position.y) * k;
          r.mesh.rotation.y = r.yaw;
          r.tag.position.set(
            r.mesh.position.x, r.mesh.position.y + 1.5, r.mesh.position.z);
          var visible = true;
          if (p) {
            var dx = r.mesh.position.x - p.x;
            var dz = r.mesh.position.z - p.z;
            if ((dx * dx + dz * dz) > maxD2) visible = false;
          }
          r.mesh.visible = visible;
          r.tag.visible = visible;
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

  function publishPose(force) {
    if (!state.uid || !state.qid || inCoopRoom()) return;
    var database = db();
    if (!database) return;
    if (typeof player === 'undefined' || !player || !player.container) return;
    if (typeof document !== 'undefined' && document.hidden && !force) return;
    try {
      var pp = player.container.position;
      var yaw = player.container.rotation.y || 0;
      var now = Date.now();
      var dx = pp.x - state.lastPub.x;
      var dyaw = Math.abs(yaw - state.lastPub.yaw);
      var moved = Math.sqrt(dx * dx + Math.pow(pp.z - state.lastPub.z, 2)) > PUBLISH_MOVE_M;
      var heartbeat = (now - state.lastPub.ts) > HEARTBEAT_MS;
      if (!force && !moved && dyaw < PUBLISH_YAW_RAD && !heartbeat) return;
      state.lastPub = { x: pp.x, y: pp.y, z: pp.z, yaw: yaw, ts: now };
      database.ref('quadrantPresence/' + state.qid + '/players/' + state.uid).set({
        x: Math.round(pp.x * 100) / 100,
        y: Math.round(pp.y * 100) / 100,
        z: Math.round(pp.z * 100) / 100,
        yaw: Math.round(yaw * 1000) / 1000,
        f: myFaction(),
        n: myName(),
        ts: now
      });
    } catch (e) {}
  }

  function unsubscribeQid() {
    try { if (state.playersRef) state.playersRef.off(); } catch (e) {}
    try { if (state.chatRef) state.chatRef.off(); } catch (e2) {}
    state.playersRef = null;
    state.chatRef = null;
    Object.keys(state.remotes).forEach(removeRemote);
  }

  function leaveCurrentQid() {
    if (state.qid && state.uid) {
      try {
        db() && db().ref(
          'quadrantPresence/' + state.qid + '/players/' + state.uid).remove();
      } catch (e) {}
    }
    unsubscribeQid();
    state.qid = null;
    state.lastPub = { x: 0, y: 0, z: 0, yaw: 0, ts: 0 };
  }

  function subscribeQid(qid) {
    var database = db();
    if (!database || !state.uid) return;
    try {
      state.playersRef = database.ref('quadrantPresence/' + qid + '/players');
      var onRemote = function (snap) {
        if (!snap || snap.key === state.uid) return;
        var d = snap.val();
        remoteAvatar(snap.key, d);
      };
      state.playersRef.on('child_added', onRemote);
      state.playersRef.on('child_changed', onRemote);
      state.playersRef.on('child_removed', function (snap) {
        if (snap) removeRemote(snap.key);
      });
    } catch (e) { state.playersRef = null; }
    try {
      state.chatRef = database.ref('quadrantPresence/' + qid + '/chat').limitToLast(30);
      state.chatRef.on('child_added', function (snap) {
        var d = snap && snap.val();
        if (!d || typeof d.m !== 'string') return;
        chatLine(d.n || '?', d.m, d.u === state.uid);
      });
    } catch (e2) { state.chatRef = null; }
    try {
      var ownRef = database.ref('quadrantPresence/' + qid + '/players/' + state.uid);
      ownRef.onDisconnect().remove();
    } catch (e3) {}
    publishPose(true);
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
      subscribeQid(qid);
      if (!state.hinted) {
        state.hinted = true;
        try {
          if (typeof lvToast === 'function') {
            lvToast('Estás en un sector compartido: T abre el chat del sector.');
          }
        } catch (e) {}
      }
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
        remotes: Object.keys(state.remotes).length,
        panelOpen: state.panelOpen
      };
    }
  };

  boot();
})(window);

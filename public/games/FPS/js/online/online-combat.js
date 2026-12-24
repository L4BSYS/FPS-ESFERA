// online-combat.js — mobs / puppets / combat sync (PR5).
// Depende de: online-core.js
// --- PR5a/PR5b: mobs publish / puppets / combat ---
function onlineSyncMobsEnabled() {
  return !!(ONLINE_CONFIG.syncMobs || ONLINE_CONFIG.syncCombat);
}
function onlineCombatSync() {
  return !!(ONLINE_CONFIG.syncCombat && onlineIsActive() && ONLINE.meta && ONLINE.meta.status === 'playing');
}
function onlineIsGuestCombat() {
  return onlineCombatSync() && !ONLINE.isHost;
}
function onlineOnBecameGuestCombat() {
  if (!ONLINE_CONFIG.syncCombat) return;
  onlineClearLocalNpcsSilent();
  onlineClearPuppets();
  if (ONLINE.mobsCache) onlineApplyMobsToPuppets(ONLINE.mobsCache);
}
function onlineNextEid() {
  ONLINE.eidSeq = (ONLINE.eidSeq || 0) + 1;
  return 'm' + ONLINE.eidSeq;
}
function onlineEnsureNpcEid(npc) {
  if (!npc) return null;
  if (npc.eid) return npc.eid;
  npc.eid = onlineNextEid();
  return npc.eid;
}
var ONLINE_MOB_FACTIONS = ['red', 'blue', 'yellow'];

function onlineMobFaction(arr) {
  const fi = Number(arr && arr[5]);
  return ONLINE_MOB_FACTIONS[fi] || null;
}

function onlinePackMob(npc) {
  if (!npc || !npc.container) return null;
  const p = npc.container.position;
  const yawRaw = ((npc.container.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const st = ONLINE_MOB_ST[npc.state] != null ? ONLINE_MOB_ST[npc.state] : 0;
  const fi = ONLINE_MOB_FACTIONS.indexOf(npc.faction);
  return [
    Math.round(p.x * 10),
    Math.round(p.z * 10),
    Math.round((yawRaw / (Math.PI * 2)) * 16) % 16,
    Math.max(0, Math.round(Number(npc.health) || 0)),
    st | 0,
    fi >= 0 ? fi : 3
  ];
}
function onlineClearLocalNpcsSilent() {
  try {
    if (typeof npcs === 'undefined' || !npcs) return;
    npcs.slice().forEach(function (n) {
      try {
        if (!n) return;
        n._deadCounted = true;
        n.state = 'dead';
        if (typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(n);
        if (n.container && n.container.parent) scene.remove(n.container);
        else if (n.mesh && n.mesh.parent) scene.remove(n.mesh);
      } catch (e) {}
    });
    npcs.length = 0;
  } catch (e) {}
}
function onlineSpawnAdoptedMob(eid, arr) {
  // RTDB may deliver arrays as objects {"0":â€¦,"1":â€¦}; require indices 0..4.
  if (typeof spawnRobot !== 'function' || !arr || typeof arr !== 'object') return null;
  if (arr[0] == null || arr[1] == null || arr[3] == null) return null;
  const x = Number(arr[0]) / 10;
  const z = Number(arr[1]) / 10;
  if (!isFinite(x) || !isFinite(z)) return null;
  const faction = onlineMobFaction(arr);
  let npc = null;
  try {
    npc = faction
      ? spawnRobot(new THREE.Vector3(x, 0, z), { faction: faction })
      : spawnRobot(new THREE.Vector3(x, 0, z));
  } catch (e) { return null; }
  if (!npc) return null;
  npc.eid = String(eid);
  const hp = Math.max(1, Math.min(100000, Math.round(Number(arr[3]) || 100)));
  npc.health = hp;
  try {
    if (npc.mesh) {
      npc.mesh.health = hp;
      npc.mesh.userData.health = hp;
    }
  } catch (e) {}
  const yaw16 = Number(arr[2]) || 0;
  try { npc.container.rotation.y = (yaw16 / 16) * Math.PI * 2; } catch (e) {}
  const stIdx = Number(arr[4]) || 0;
  if (ONLINE_MOB_ST_NAME[stIdx]) npc.state = ONLINE_MOB_ST_NAME[stIdx];
  const num = parseInt(String(eid).replace(/^m/i, ''), 10);
  if (isFinite(num) && num >= (ONLINE.eidSeq || 0)) ONLINE.eidSeq = num;
  return npc;
}
function onlineListenMobsCache() {
  // Cache for claim/adopt. With syncCombat, guests also render puppets (never AIâˆ¥puppets).
  if (!ONLINE.refs || !ONLINE.refs.mobs) return;
  if (!onlineSyncMobsEnabled()) return;
  if (ONLINE.subs && ONLINE.subs.onMobs) return;
  const onMobs = function (snap) {
    ONLINE.mobsCache = snap.exists() ? (snap.val() || {}) : {};
    if (onlineIsGuestCombat()) {
      try { onlineApplyMobsToPuppets(ONLINE.mobsCache); } catch (e) {}
    }
  };
  try {
    ONLINE.refs.mobs.on('value', onMobs);
    if (ONLINE.subs) ONLINE.subs.onMobs = onMobs;
  } catch (e) {}
}
function onlineClearPuppets() {
  const map = ONLINE.puppets || {};
  for (const eid in map) {
    try { onlineDestroyPuppet(eid); } catch (e) {}
  }
  ONLINE.puppets = {};
}
function onlineDestroyPuppet(eid) {
  const p = ONLINE.puppets && ONLINE.puppets[eid];
  if (!p) return;
  try {
    if (p.npc && typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(p.npc);
    else if (p.mesh) {
      const ci = collidableObjects.indexOf(p.mesh);
      if (ci > -1) collidableObjects.splice(ci, 1);
    }
  } catch (e) {}
  try {
    if (p.npc) {
      const ni = npcs.indexOf(p.npc);
      if (ni > -1) npcs.splice(ni, 1);
      p.npc.isPuppet = true;
      p.npc._deadCounted = true;
      if (p.npc.container && p.npc.container.parent) scene.remove(p.npc.container);
    } else if (p.group && p.group.parent) {
      scene.remove(p.group);
    }
  } catch (e) {}
  delete ONLINE.puppets[eid];
}
function onlineEnsurePuppet(eid, arr) {
  if (!ONLINE.puppets) ONLINE.puppets = {};
  let p = ONLINE.puppets[eid];
  const x = Number(arr[0]) / 10;
  const z = Number(arr[1]) / 10;
  const yaw16 = Number(arr[2]) || 0;
  const hp = Math.max(0, Math.round(Number(arr[3]) || 0));
  const yaw = (yaw16 / 16) * Math.PI * 2;
  if (!p) {
    if (typeof spawnRobot !== 'function') return null;
    const faction = onlineMobFaction(arr);
    let npc = null;
    try {
      npc = faction
        ? spawnRobot(new THREE.Vector3(x, 0, z), { faction: faction })
        : spawnRobot(new THREE.Vector3(x, 0, z));
    } catch (e) { return null; }
    if (!npc) return null;
    npc.isPuppet = true;
    npc.eid = String(eid);
    npc.state = 'idle';
    // Puppets never chase/attack; AI skipped in loop.
    p = ONLINE.puppets[eid] = {
      eid: String(eid),
      npc: npc,
      mesh: npc.mesh,
      tx: x,
      tz: z,
      tyaw: yaw,
      hp: hp
    };
  }
  p.tx = x;
  p.tz = z;
  p.tyaw = yaw;
  p.hp = hp;
  if (p.npc) {
    p.npc.eid = String(eid);
    p.npc.isPuppet = true;
    p.npc.health = Math.max(1, hp);
    try {
      if (p.npc.mesh) {
        p.npc.mesh.health = p.npc.health;
        p.npc.mesh.userData.health = p.npc.health;
      }
    } catch (e) {}
  }
  return p;
}
function onlineApplyMobsToPuppets(data) {
  if (!onlineIsGuestCombat()) return;
  // Never keep local AI sims alongside puppets.
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      for (let i = npcs.length - 1; i >= 0; i--) {
        const n = npcs[i];
        if (n && !n.isPuppet) {
          try {
            n._deadCounted = true;
            n.state = 'dead';
            if (typeof unregisterNpcCollidables === 'function') unregisterNpcCollidables(n);
            if (n.container && n.container.parent) scene.remove(n.container);
          } catch (e) {}
          npcs.splice(i, 1);
        }
      }
    }
  } catch (e) {}
  data = data || {};
  const seen = {};
  let px = 0, pz = 0;
  try {
    if (typeof player !== 'undefined' && player && player.container) {
      px = player.container.position.x;
      pz = player.container.position.z;
    }
  } catch (e) {}
  const interest = Number(ONLINE_CONFIG.mobsInterestRadius) || 48;
  const interestSq = interest * interest;
  for (const eid in data) {
    if (!Object.prototype.hasOwnProperty.call(data, eid)) continue;
    const arr = data[eid];
    if (!arr || typeof arr !== 'object') continue;
    const hp = Number(arr[3]);
    if (!(hp > 0)) continue;
    const x = Number(arr[0]) / 10;
    const z = Number(arr[1]) / 10;
    if (!isFinite(x) || !isFinite(z)) continue;
    const dx = x - px, dz = z - pz;
    if (dx * dx + dz * dz > interestSq) {
      if (ONLINE.puppets && ONLINE.puppets[eid]) onlineDestroyPuppet(eid);
      continue;
    }
    onlineEnsurePuppet(eid, arr);
    seen[eid] = 1;
  }
  const map = ONLINE.puppets || {};
  for (const eid in map) {
    if (!seen[eid]) onlineDestroyPuppet(eid);
  }
}
function onlineUpdatePuppets(delta) {
  if (!onlineIsGuestCombat()) return;
  const map = ONLINE.puppets || {};
  const k = Math.min(1, (delta || 0.016) * 8);
  for (const eid in map) {
    const p = map[eid];
    if (!p || !p.npc || !p.npc.container) continue;
    const c = p.npc.container;
    c.position.x += (p.tx - c.position.x) * k;
    c.position.z += (p.tz - c.position.z) * k;
    // Keep ground-snapped Y from spawn.
    let dy = p.tyaw - c.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    c.rotation.y += dy * k;
    try { p.npc.updateColliderPosition(); p.npc.updateColliderBox(); } catch (e) {}
  }
}
function onlinePublishMobs(now) {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.mobs) return;
  if (!onlineSyncMobsEnabled()) return;
  if (!ONLINE.meta || ONLINE.meta.status !== 'playing') return;
  if (ONLINE.adoptingMobs) return;
  now = now || Date.now();
  let alive = 0;
  let list = [];
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      list = npcs;
      for (let i = 0; i < npcs.length; i++) {
        if (npcs[i] && npcs[i].health > 0) alive++;
      }
    }
  } catch (e) {}
  const hz = onlineEffectiveMobsHz(alive);
  const interval = 1000 / Math.max(0.1, hz);
  if (now - (ONLINE.lastMobsPub || 0) < interval) return;
  ONLINE.lastMobsPub = now;
  const updates = {};
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const npc = list[i];
    if (!npc || !(npc.health > 0) || !npc.container) continue;
    const eid = onlineEnsureNpcEid(npc);
    const packed = onlinePackMob(npc);
    if (!eid || !packed) continue;
    updates[eid] = packed;
    seen[eid] = 1;
  }
  const prev = ONLINE.mobsPubKeys || {};
  for (const eid in prev) {
    if (!seen[eid]) updates[eid] = null;
  }
  ONLINE.mobsPubKeys = seen;
  if (!Object.keys(updates).length) return;
  try {
    let bytes = 64;
    try { bytes = JSON.stringify(updates).length + 32; } catch (e2) {}
    onlineNetStat('mobsBytes', bytes);
  } catch (e) {}
  try { ONLINE.refs.mobs.update(updates); } catch (e) {}
}
async function onlineAdoptMobsFromRtdb() {
  if (!ONLINE.isHost || !onlineSyncMobsEnabled()) return false;
  if (!ONLINE_CONFIG.hostAdoptMobsOnClaim) return false;
  if (ONLINE.adoptingMobs) return false;
  ONLINE.adoptingMobs = true;
  try {
    onlineClearPuppets();
    let data = ONLINE.mobsCache;
    if (ONLINE.refs && ONLINE.refs.mobs) {
      try {
        const snap = await ONLINE.refs.mobs.get();
        data = snap.exists() ? snap.val() : null;
      } catch (e) { /* keep cache */ }
    }
    ONLINE.mobsCache = data || {};
    const entries = [];
    if (data && typeof data === 'object') {
      for (const eid in data) {
        if (!Object.prototype.hasOwnProperty.call(data, eid)) continue;
        const arr = data[eid];
        if (!arr || typeof arr !== 'object') continue;
        const hp = Number(arr[3]);
        if (!(hp > 0)) continue;
        entries.push({ eid: eid, a: arr });
      }
    }
    if (entries.length) {
      onlineClearLocalNpcsSilent();
      const pubKeys = {};
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const npc = onlineSpawnAdoptedMob(e.eid, e.a);
        if (npc) pubKeys[e.eid] = 1;
      }
      ONLINE.mobsPubKeys = pubKeys;
      ONLINE.lastMobsPub = 0;
      const w = Number(ONLINE.state && ONLINE.state.w) || 0;
      if (w > 0) {
        ONLINE.spawnedWave = w;
        try { if (typeof waveNumber !== 'undefined') waveNumber = Math.max(waveNumber || 0, w); } catch (e) {}
      }
      onlineToast('Adoptaste ' + entries.length + ' enemigos del host anterior');
      return true;
    }
    // mobs vacÃ­o: si la oleada estaba activa, restart (producto)
    const st = ONLINE.state || {};
    const w = Number(st.w) || 0;
    const left = Number(st.left) || 0;
    if (w > 0 && left > 0) {
      onlineClearLocalNpcsSilent();
      try { waveNumber = w; } catch (e) {}
      ONLINE.spawnedWave = Math.max(0, w - 1);
      ONLINE.mobsPubKeys = {};
      ONLINE.lastMobsPub = 0;
      onlineSpawnWave(w);
      try { onlinePublishEvent({ k: 'wave', w: w }); } catch (e) {}
      onlineToast('Oleada ' + w + ' reiniciada (sin mobs en RTDB)');
      return true;
    }
    onlineClearLocalNpcsSilent();
    ONLINE.mobsPubKeys = {};
    if (w > 0) ONLINE.spawnedWave = w;
    return false;
  } finally {
    ONLINE.adoptingMobs = false;
  }
}

function onlineRejectAction(aOrReason, fromUid, reason) {
  // Host: onlineRejectAction(action, fromUid, reason) â†’ event nack by seq.
  // Legacy: onlineRejectAction('reason') solo incrementa contador.
  let a = null, uid = null, why = 'reject';
  if (typeof aOrReason === 'string' && arguments.length < 2) {
    why = aOrReason;
  } else {
    a = aOrReason;
    uid = fromUid;
    why = reason || 'reject';
  }
  try { ONLINE.actionsRejected = (ONLINE.actionsRejected || 0) + 1; } catch (e) {}
  try { onlineNetStat('actionsRejected'); } catch (e) {}
  if (a && uid && ONLINE.isHost) {
    const s = Number(a.s);
    if (isFinite(s) && s >= 0) {
      try {
        onlinePublishEvent({
          k: 'nack',
          s: s,
          target: String(uid),
          reason: String(why || 'reject').slice(0, 32)
        });
      } catch (e) {}
    }
  }
  return false;
}
function onlineTrackPendingBySeq(seq, info) {
  if (!seq || ONLINE.isHost) return;
  if (!ONLINE.pendingBySeq) ONLINE.pendingBySeq = {};
  const s = Number(seq);
  if (!isFinite(s)) return;
  const prev = ONLINE.pendingBySeq[s];
  if (prev && prev.timer) { try { clearTimeout(prev.timer); } catch (e) {} }
  const entry = Object.assign({ at: Date.now(), timer: null }, info || {});
  const ms = ONLINE_CONFIG.buildAckTimeoutMs || 2000;
  entry.timer = setTimeout(function () {
    if (!ONLINE.pendingBySeq || !ONLINE.pendingBySeq[s]) return;
    onlineClearPendingBySeq(s, true);
  }, ms);
  ONLINE.pendingBySeq[s] = entry;
}
function onlineClearPendingBySeq(seq, doRollback) {
  if (!ONLINE.pendingBySeq) ONLINE.pendingBySeq = {};
  const s = Number(seq);
  const p = ONLINE.pendingBySeq[s];
  if (!p) return null;
  try { if (p.timer) clearTimeout(p.timer); } catch (e) {}
  delete ONLINE.pendingBySeq[s];
  if (doRollback) onlineRollbackPendingBySeq(s, p);
  return p;
}
function onlineClearAllPendingBySeq(rollback) {
  if (!ONLINE.pendingBySeq) { ONLINE.pendingBySeq = {}; return; }
  Object.keys(ONLINE.pendingBySeq).forEach(function (k) {
    onlineClearPendingBySeq(k, !!rollback);
  });
}
function onlineRollbackPendingBySeq(seq, p) {
  if (!p) return;
  if (p.kind === 'build' && p.key) {
    if (ONLINE.pendingBuild && ONLINE.pendingBuild[p.key]) {
      onlineClearGuestBuildPending(p.key, true);
    }
    return;
  }
  if (p.kind === 'struct') {
    try { onlineRollbackGuestStruct(p); } catch (e) {}
    return;
  }
  if (p.kind === 'craft') {
    try { onlineToast('El host rechazÃ³ el craft (' + (p.op || '') + ')'); } catch (e) {}
    return;
  }
  if (p.kind === 'chest' || p.kind === 'loot' || p.kind === 'harvest') {
    try { onlineToast('AcciÃ³n rechazada' + (p.reason ? ': ' + p.reason : '')); } catch (e) {}
  }
}
function onlineApplyNackEvent(ev) {
  if (!ev) return;
  const me = onlineUser();
  if (!me || String(ev.target) !== me.uid) return;
  if (ONLINE.isHost) return;
  const s = Number(ev.s);
  if (!isFinite(s)) return;
  if (ONLINE.rttSentAt && ONLINE.rttSentAt[s]) {
    onlineNoteRttSample(Date.now() - ONLINE.rttSentAt[s]);
    delete ONLINE.rttSentAt[s];
  }
  const p = ONLINE.pendingBySeq && ONLINE.pendingBySeq[s];
  if (p) {
    p.reason = ev.reason || p.reason;
    onlineClearPendingBySeq(s, true);
    return;
  }
  if (ONLINE.pendingBuild) {
    for (const key in ONLINE.pendingBuild) {
      const b = ONLINE.pendingBuild[key];
      if (b && Number(b.s) === s) {
        onlineClearGuestBuildPending(key, true);
        return;
      }
    }
  }
  try {
    if (ev.reason) onlineToast('Rechazado: ' + String(ev.reason).slice(0, 32));
  } catch (e) {}
}
function onlineGetRemotePose(uid) {
  try {
    if (typeof remotes !== 'undefined' && remotes && remotes[uid]) {
      const r = remotes[uid];
      return {
        x: r.tx, y: r.ty, z: r.tz, yaw: r.yaw,
        hp: (typeof r.hp === 'number') ? r.hp : null
      };
    }
  } catch (e) {}
  return null;
}
function onlineEnsureRemoteHp(uid) {
  if (!ONLINE.remoteHp) ONLINE.remoteHp = {};
  if (ONLINE.remoteHp[uid] == null) {
    const pose = onlineGetRemotePose(uid);
    ONLINE.remoteHp[uid] = (pose && pose.hp != null) ? Math.max(0, Number(pose.hp)) : 100;
  }
  return ONLINE.remoteHp[uid];
}
function onlineHostDamagePlayer(uid, amount, src) {
  if (!ONLINE.isHost || !uid || !(amount > 0)) return false;
  const me = onlineUser();
  // Self-hit on host uses local player HP path; still publish hurt for consistency when damaging remotes only.
  if (me && uid === me.uid) {
    if (typeof player === 'undefined' || !player) return false;
    player.health = Math.max(0, (player.health || 0) - amount);
    try { player.applyDamageEffect(); player.updateStatsHUD(); } catch (e) {}
    try { playSound('damage-taken'); } catch (e) {}
    const hp = Math.max(0, Math.round(player.health));
    onlinePublishEvent({
      k: 'hurt', target: uid, hp: hp, down: hp <= 0, src: src || 'env'
    });
    if (hp <= 0) {
      try { if (typeof showGameOver === 'function') showGameOver(); } catch (e) {}
    }
    return true;
  }
  if (!ONLINE.info[uid]) return false;
  let hp = onlineEnsureRemoteHp(uid);
  hp = Math.max(0, Math.round(hp - amount));
  ONLINE.remoteHp[uid] = hp;
  onlinePublishEvent({
    k: 'hurt', target: uid, hp: hp, down: hp <= 0, src: src || 'env'
  });
  return true;
}
function onlineApplyHurtEvent(ev) {
  if (!ev) return;
  const me = onlineUser();
  if (!me || ev.target !== me.uid) return;
  if (typeof player === 'undefined' || !player) return;
  try { onlineNetStat('hurtEvents'); } catch (e) {}
  const next = Math.max(0, Math.round(Number(ev.hp)));
  if (!isFinite(next)) return;
  // Fuente de verdad de daÃ±o entrante: no subir HP vÃ­a hurt (revive usa event revive).
  const cur = Math.max(0, Math.round(player.health || 0));
  if (next > cur) return;
  player.health = next;
  try { player.applyDamageEffect(); player.updateStatsHUD(); } catch (e) {}
  try { playSound('damage-taken'); } catch (e) {}
  if (ev.down || next <= 0) {
    try { if (typeof showGameOver === 'function') showGameOver(); } catch (e) {}
  }
}
function onlinePackShootIntent(origin, dir, pitch) {
  ONLINE.shotSeq = (ONLINE.shotSeq || 0) + 1;
  return {
    k: 'shoot',
    d: {
      x: Math.round(origin.x * 10),
      y: Math.round(origin.y * 10),
      z: Math.round(origin.z * 10),
      dx: Math.round(dir.x * 1000),
      dy: Math.round(dir.y * 1000),
      dz: Math.round(dir.z * 1000),
      pitch: Math.round((pitch || 0) * 100),
      seq: ONLINE.shotSeq
    }
  };
}
function onlineSendShootIntent(origin, dir, pitch) {
  if (!onlineIsGuestCombat()) return false;
  return onlineSendAction(onlinePackShootIntent(origin, dir, pitch));
}
function onlineSendAtkIntent(opts) {
  if (!onlineIsGuestCombat()) return false;
  opts = opts || {};
  const d = {};
  if (opts.eid) d.eid = String(opts.eid);
  if (opts.targetUid) d.targetUid = String(opts.targetUid);
  if (opts.x != null) d.x = Math.round(Number(opts.x) * 10);
  if (opts.y != null) d.y = Math.round(Number(opts.y) * 10);
  if (opts.z != null) d.z = Math.round(Number(opts.z) * 10);
  return onlineSendAction({ k: 'atk', d: d });
}
function onlineValidateShootOrigin(fromUid, d) {
  const pose = onlineGetRemotePose(fromUid);
  if (!pose) return null;
  const ox = Number(d.x) / 10, oy = Number(d.y) / 10, oz = Number(d.z) / 10;
  if (!isFinite(ox) || !isFinite(oy) || !isFinite(oz)) return null;
  const distXZ = Math.hypot(ox - pose.x, oz - pose.z);
  if (distXZ > (ONLINE_CONFIG.shootOriginTolM || 2)) return null;
  const eyeY = pose.y + 1.4;
  if (Math.abs(oy - eyeY) > (ONLINE_CONFIG.shootEyeTolM || 1.5)) return null;
  return { ox: ox, oy: oy, oz: oz, pose: pose };
}
function onlineRebuildShootDir(d, pose) {
  let dx = Number(d.dx) / 1000, dy = Number(d.dy) / 1000, dz = Number(d.dz) / 1000;
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 0.001)) return null;
  dx /= len; dy /= len; dz /= len;
  const pitch = Number(d.pitch) / 100;
  const yaw = pose.yaw || 0;
  // Forward from pose yaw (game faces -Z at yaw 0) + pitch from intent.
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const cp = Math.cos(pitch || 0);
  const sp = Math.sin(pitch || 0);
  const refX = fwdX * cp;
  const refY = sp;
  const refZ = fwdZ * cp;
  const rlen = Math.hypot(refX, refY, refZ) || 1;
  const rx = refX / rlen, ry = refY / rlen, rz = refZ / rlen;
  const dot = Math.max(-1, Math.min(1, dx * rx + dy * ry + dz * rz));
  const ang = Math.acos(dot) * (180 / Math.PI);
  if (ang > (ONLINE_CONFIG.shootAimTolDeg || 25)) return null;
  return { x: dx, y: dy, z: dz };
}
function onlineHostHitscan(origin, dir, range, fromUid) {
  if (typeof THREE === 'undefined') return null;
  const ray = new THREE.Raycaster(
    new THREE.Vector3(origin.x, origin.y, origin.z),
    new THREE.Vector3(dir.x, dir.y, dir.z).normalize(),
    0,
    range || ONLINE_CONFIG.shootRangeM || 80
  );
  const targets = [];
  try {
    if (typeof npcs !== 'undefined' && npcs) {
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n && n.health > 0 && n.mesh && !n.isPuppet) targets.push(n.mesh);
      }
    }
  } catch (e) {}
  // Friendly fire: remotes hittable (not shooter).
  if (ONLINE_CONFIG.friendlyFire) {
    try {
      if (typeof remotes !== 'undefined' && remotes) {
        for (const uid in remotes) {
          if (uid === fromUid) continue;
          const r = remotes[uid];
          if (r && r.mesh) targets.push(r.mesh);
        }
      }
    } catch (e) {}
  }
  // Host can also be hit by guest FF via local player mesh.
  if (ONLINE_CONFIG.friendlyFire) {
    try {
      const me = onlineUser();
      if (me && fromUid !== me.uid && typeof player !== 'undefined' && player) {
        if (player.mesh) targets.push(player.mesh);
        if (player.collider) targets.push(player.collider);
      }
    } catch (e) {}
  }
  if (!targets.length) return { kind: 'miss' };
  const hits = ray.intersectObjects(targets, true);
  if (!hits.length) return { kind: 'miss' };
  const hit = hits[0];
  let anc = hit.object;
  while (anc) {
    if (anc.userData && anc.userData.parentCharacter && anc.userData.parentCharacter.health > 0 &&
        !anc.userData.parentCharacter.isPuppet) {
      return { kind: 'npc', npc: anc.userData.parentCharacter, point: hit.point };
    }
    if (anc.userData && anc.userData.isRemotePlayer && anc.userData.remoteUid) {
      return { kind: 'player', uid: anc.userData.remoteUid, point: hit.point };
    }
    if (typeof player !== 'undefined' && player &&
        (anc === player.mesh || anc === player.collider || anc === player.container)) {
      const me = onlineUser();
      if (me) return { kind: 'player', uid: me.uid, point: hit.point };
    }
    anc = anc.parent;
  }
  return { kind: 'miss' };
}
function onlineHandleShootAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineCombatSync()) return;
  const d = a && a.d;
  if (!d) return onlineRejectAction(a, fromUid, 'no-d');
  const validated = onlineValidateShootOrigin(fromUid, d);
  if (!validated) return onlineRejectAction(a, fromUid, 'origin');
  const dir = onlineRebuildShootDir(d, validated.pose);
  if (!dir) return onlineRejectAction(a, fromUid, 'aim');
  const hit = onlineHostHitscan(
    { x: validated.ox, y: validated.oy, z: validated.oz },
    dir,
    ONLINE_CONFIG.shootRangeM || 80,
    fromUid
  );
  const dmg = ONLINE_CONFIG.gunDamage || 15;
  if (!hit || hit.kind === 'miss') return;
  if (hit.kind === 'npc' && hit.npc) {
    try { hit.npc.takeDamage(dmg); } catch (e) {}
    return;
  }
  if (hit.kind === 'player' && hit.uid && hit.uid !== fromUid) {
    onlineHostDamagePlayer(hit.uid, dmg, 'player:' + fromUid);
  }
}
function onlineHandleAtkAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineCombatSync()) return;
  const d = a && a.d;
  if (!d) return onlineRejectAction(a, fromUid, 'no-d');
  const pose = onlineGetRemotePose(fromUid);
  if (!pose) return onlineRejectAction(a, fromUid, 'no-pose');
  const dmg = ONLINE_CONFIG.atkDamageDefault || 8;
  const reach = 2.6;
  if (d.eid) {
    let npc = null;
    try {
      if (typeof npcs !== 'undefined' && npcs) {
        for (let i = 0; i < npcs.length; i++) {
          if (npcs[i] && npcs[i].eid === String(d.eid) && npcs[i].health > 0) {
            npc = npcs[i];
            break;
          }
        }
      }
    } catch (e) {}
    if (!npc || !npc.container) return onlineRejectAction(a, fromUid, 'no-npc');
    const dist = Math.hypot(
      npc.container.position.x - pose.x,
      npc.container.position.z - pose.z
    );
    if (dist > reach + 1.5) return onlineRejectAction(a, fromUid, 'atk-range');
    try { npc.takeDamage(dmg); } catch (e) {}
    return;
  }
  if (d.targetUid && ONLINE_CONFIG.friendlyFire) {
    const tid = String(d.targetUid);
    if (tid === fromUid) return onlineRejectAction(a, fromUid, 'self');
    const tpose = onlineGetRemotePose(tid);
    const me = onlineUser();
    let tx, tz;
    if (tpose) { tx = tpose.x; tz = tpose.z; }
    else if (me && tid === me.uid && player && player.container) {
      tx = player.container.position.x;
      tz = player.container.position.z;
    } else return onlineRejectAction(a, fromUid, 'no-target');
    const dist = Math.hypot(tx - pose.x, tz - pose.z);
    if (dist > reach + 1.5) return onlineRejectAction(a, fromUid, 'atk-range');
    onlineHostDamagePlayer(tid, dmg, 'player:' + fromUid);
  }
}


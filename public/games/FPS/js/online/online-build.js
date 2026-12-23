// online-build.js — bloques, mesas, guest ACK/rollback (PR3), wave spawn.
// Depende de: online-core.js
function onlineRemoveBlockAt(x, y, z) {
  try {
    const key = getGridKey(x, y, z);
    const block = blockGrid.get(key);
    if (!block) return false;
    const i = placedBlocks.indexOf(block);
    if (i > -1) placedBlocks.splice(i, 1);
    scene.remove(block);
    if (typeof updateSpatialPartition === 'function') updateSpatialPartition();
    return true;
  } catch (e) { return false; }
}
function onlineApplyBlockDelta(d, force) {
  if (!d) return;
  const me = onlineUser();
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
  if (!d.rm && !onlineBlockTypeAllowed(d.t)) return;
  const key = onlineBlockKey(x, y, z);
  // Guest ACK: el host escribiÃ³ nuestro delta â†’ limpiar pending, no re-aplicar.
  if (!force && me && d.by === me.uid) {
    onlineAckGuestBuild(key);
    onlineTrackBuildKey(key);
    return;
  }
  // Cualquier verdad del host en esta celda cancela nuestro pending (sin double-rollback).
  if (ONLINE.pendingBuild && ONLINE.pendingBuild[key]) {
    onlineAckGuestBuild(key);
  }
  ONLINE.applyingRemote = true;
  try {
    if (d.rm) {
      const block = blockGrid.get(getGridKey(x, y, z));
      if (block && typeof destroyBlock === 'function') destroyBlock(block, true);
      else onlineRemoveBlockAt(x, y, z);
      onlineTrackBuildKey(key);
      return;
    }
    const existing = blockGrid.get(getGridKey(x, y, z));
    if (existing) {
      // Si ya estÃ¡ igual, no lo tocamos: destruirlo harÃ­a caer bloques apoyados.
      const sameType = !d.t || (existing.userData && existing.userData.type === d.t);
      const sameRot = Math.abs((existing.rotation.y || 0) - (Number(d.r) || 0)) < 0.01;
      if (sameType && sameRot) { onlineTrackBuildKey(key); return; }
      if (typeof destroyBlock === 'function') destroyBlock(existing, true);
      else onlineRemoveBlockAt(x, y, z);
    }
    if (d.t && typeof rebuildBlock === 'function') rebuildBlock(d.t, x, y, z, Number(d.r) || 0);
    onlineTrackBuildKey(key);
  } catch (e) {
    console.warn('onlineApplyBlockDelta', e);
  } finally {
    ONLINE.applyingRemote = false;
  }
}
// --- Mesas de trabajo compartidas ---
// Cada jugador es dueÃ±o de su mesa. Las mesas se replican como eventos para
// que todos vean las bases de los demÃ¡s y el host pueda simular su HP.
function onlineBenchAt(x, y, z) {
  try {
    const list = (typeof workbenches !== 'undefined' && workbenches) ? workbenches : [];
    for (const w of list) {
      if (!w || !w.pos) continue;
      const dx = w.pos.x - x, dy = w.pos.y - y, dz = w.pos.z - z;
      if (dx * dx + dy * dy + dz * dz < 2.25) return w;
    }
  } catch (e) {}
  return null;
}
function onlineRemoveBenchAt(x, y, z) {
  const wb = onlineBenchAt(x, y, z);
  if (!wb) return false;
  try {
    scene.remove(wb.mesh);
    (wb.solids || []).forEach(function (m) {
      const i = collidableObjects.indexOf(m);
      if (i > -1) collidableObjects.splice(i, 1);
    });
    const j = workbenches.indexOf(wb);
    if (j > -1) workbenches.splice(j, 1);
    if (typeof currentBench !== 'undefined' && currentBench === wb) {
      currentBench = null;
      if (typeof benchOpen !== 'undefined' && benchOpen) toggleBench(false);
    }
  } catch (e) { return false; }
  return true;
}
function onlineBaseHpMap() {
  const map = {};
  try {
    const list = (typeof workbenches !== 'undefined' && workbenches) ? workbenches : [];
    for (const w of list) {
      if (!w || !w.pos) continue;
      const key = onlineBlockKey(w.pos.x, w.pos.y, w.pos.z);
      map[key] = Math.max(0, Number(w.hp || 0));
    }
  } catch (e) {}
  return map;
}
// Host escribe el evento; invitado manda la acciÃ³n al host.
function onlinePublishBench(delta) {
  if (!delta || !ONLINE.roomId || !ONLINE.meta || ONLINE.meta.status !== 'playing') return false;
  if (ONLINE.applyingWorld || ONLINE.applyingRemoteBench) return false;
  const x = Number(delta.x), y = Number(delta.y), z = Number(delta.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
  const rm = !!delta.rm;
  const hp = rm ? 0 : Math.max(1, Math.min(300, Number(delta.hp) || 300));
  if (!ONLINE.isHost) {
    return onlineSendAction({ k: 'bench', d: { x: x, y: y, z: z, hp: hp, rm: rm } });
  }
  const owner = delta.owner || (onlineUser() && onlineUser().uid) || (ONLINE.meta && ONLINE.meta.host) || '';
  if (!owner) return false;
  return onlinePublishEvent({
    k: 'bench', x: x, y: y, z: z, rm: rm, hp: hp,
    owner: owner
  });
}
function onlineHandleBenchAction(a, fromUid) {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.events) return;
  const d = a && a.d;
  if (!d) return onlineRejectAction(a, fromUid, 'bench-d');
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return onlineRejectAction(a, fromUid, 'bench-pos');
  if (x < -10000 || x > 10000 || y < -1000 || y > 1000 || z < -10000 || z > 10000) return onlineRejectAction(a, fromUid, 'bench-bounds');
  const existing = onlineBenchAt(x, y, z);
  if (d.rm) {
    // SÃ³lo podÃ©s retirar tu propia mesa.
    if (!existing) return onlineRejectAction(a, fromUid, 'no-bench');
    if (!existing.ownerUid || existing.ownerUid !== fromUid) return onlineRejectAction(a, fromUid, 'not-owner');
  } else {
    if (existing) return onlineRejectAction(a, fromUid, 'occupied');
    if (!onlineAllowBuild(fromUid)) return onlineRejectAction(a, fromUid, 'build-rate');
    let owned = 0;
    try {
      const list = (typeof workbenches !== 'undefined' && workbenches) ? workbenches : [];
      for (const w of list) if (w && w.ownerUid === fromUid) owned++;
    } catch (e) {}
    if (owned >= ONLINE_CONFIG.maxBenchesPerPlayer) return onlineRejectAction(a, fromUid, 'bench-cap');
  }
  const hp = d.rm ? 0 : Math.max(1, Math.min(300, Number(d.hp) || 300));
  onlinePublishEvent({ k: 'bench', x: x, y: y, z: z, rm: !!d.rm, hp: hp, owner: fromUid });
}
function onlineApplyBenchEvent(ev) {
  if (!ev) return;
  const x = Number(ev.x), y = Number(ev.y), z = Number(ev.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
  const existing = onlineBenchAt(x, y, z);
  if (ev.rm) {
    if (!existing) return;
    onlineRemoveBenchAt(x, y, z);
    return;
  }
  if (existing) {
    const hp = Number(ev.hp);
    if (isFinite(hp)) {
      existing.hp = Math.max(0, Math.min(Number(existing.maxHp) || 300, hp));
      try { if (typeof updateBenchBar === 'function') updateBenchBar(existing); } catch (e) {}
    }
    return;
  }
  ONLINE.applyingRemoteBench = true;
  try {
    const wb = placeWorkbench(new THREE.Vector3(x, y, z), { remote: true, ownerUid: ev.owner || ev.by || null });
    if (wb) {
      const hp = Number(ev.hp);
      if (isFinite(hp)) wb.hp = Math.max(1, Math.min(Number(wb.maxHp) || 300, hp));
      try { if (typeof updateBenchBar === 'function') updateBenchBar(wb); } catch (e) {}
    }
  } catch (e) {
    console.warn('onlineApplyBenchEvent', e);
  } finally {
    ONLINE.applyingRemoteBench = false;
  }
}
// Cuando entra alguien nuevo, el host reemite las mesas actuales para que
// aparezcan aunque hayan sido colocadas hace mÃ¡s de la retenciÃ³n de eventos.
function onlineRebroadcastBenches() {
  if (!ONLINE.isHost || !onlineIsActive() || !ONLINE.meta || ONLINE.meta.status !== 'playing') return;
  const now = Date.now();
  if (now - ONLINE.lastBenchSync < 5000) return;
  ONLINE.lastBenchSync = now;
  try {
    const list = (typeof workbenches !== 'undefined' && workbenches) ? workbenches.slice(0, 40) : [];
    for (const wb of list) {
      if (!wb || !wb.pos) continue;
      const owner = wb.ownerUid || (ONLINE.meta && ONLINE.meta.host) || null;
      if (!owner) continue;
      onlinePublishEvent({
        k: 'bench', x: wb.pos.x, y: wb.pos.y, z: wb.pos.z,
        rm: false, hp: Math.max(1, Number(wb.hp) || 300), owner: owner
      });
    }
  } catch (e) {}
}

async function onlineApplyBuildDeltas() {
  if (!ONLINE.refs || !ONLINE.refs.build) { ONLINE.buildReady = true; return; }
  ONLINE.buildReady = false;
  let all = {};
  try {
    const snap = await ONLINE.refs.build.get();
    if (snap.exists()) all = snap.val() || {};
  } catch (e) {
    console.warn('onlineApplyBuildDeltas', e);
  }
  const keys = Object.keys(all).sort(function (a, b) {
    const da = Number(all[a] && all[a].at) || 0;
    const db = Number(all[b] && all[b].at) || 0;
    return da - db;
  }).slice(0, ONLINE_CONFIG.maxBuildDeltas);
  ONLINE.buildKeys = {};
  ONLINE.buildCount = 0;
  keys.forEach(function (k) { onlineApplyBlockDelta(all[k], true); });
  ONLINE.buildReady = true;
  const queued = ONLINE.buildQueue || {};
  ONLINE.buildQueue = {};
  Object.keys(queued).forEach(function (k) { onlineApplyBlockDelta(queued[k], false); });
}
// --- Guest build pending / ACK / rollback (PR3) ---
function onlineClearGuestBuildPending(key, doRollback) {
  if (!ONLINE.pendingBuild) ONLINE.pendingBuild = {};
  const p = ONLINE.pendingBuild[key];
  if (!p) return null;
  try { if (p.timer) clearTimeout(p.timer); } catch (e) {}
  delete ONLINE.pendingBuild[key];
  if (p.s) onlineClearPendingBySeq(p.s, false);
  if (doRollback) {
    try { onlineNetStat('buildRollbacks'); } catch (e) {}
    onlineRollbackGuestBuildEntry(key, p);
  }
  return p;
}
function onlineAckGuestBuild(key) {
  const p = ONLINE.pendingBuild && ONLINE.pendingBuild[key];
  if (p && p.s && ONLINE.rttSentAt && ONLINE.rttSentAt[p.s]) {
    onlineNoteRttSample(Date.now() - ONLINE.rttSentAt[p.s]);
    delete ONLINE.rttSentAt[p.s];
  }
  onlineClearGuestBuildPending(key, false);
}
function onlineCoordsFromBuildKey(key) {
  const local = (typeof onlineLocalKeyFromGrid === 'function') ? onlineLocalKeyFromGrid(key) : null;
  if (!local) return null;
  const p = local.split('|');
  if (p.length !== 3) return null;
  const x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null;
  return { x: x, y: y, z: z };
}
function onlineRollbackGuestBuildEntry(key, p) {
  if (!p) return;
  const pos = onlineCoordsFromBuildKey(key);
  if (!pos) return;
  ONLINE.applyingRemote = true;
  try {
    if (p.rm) {
      // Host rejected destroy â†’ restore block.
      if (p.t && typeof rebuildBlock === 'function') {
        try { rebuildBlock(p.t, pos.x, pos.y, pos.z, Number(p.r) || 0); } catch (e) {}
      }
      try { onlineToast('El host rechazÃ³ destruir el bloque'); } catch (e) {}
    } else {
      // Host rejected place â†’ remove optimistic block + refund.
      let removed = false;
      try {
        const block = (typeof blockGrid !== 'undefined') ? blockGrid.get(getGridKey(pos.x, pos.y, pos.z)) : null;
        if (block && typeof destroyBlock === 'function') {
          destroyBlock(block, true);
          removed = true;
        } else if (typeof onlineRemoveBlockAt === 'function') {
          removed = !!onlineRemoveBlockAt(pos.x, pos.y, pos.z);
        }
      } catch (e) {}
      if (p.cost > 0 && p.t && typeof player !== 'undefined' && player && player.inventory && player.inventory.resources) {
        try {
          player.inventory.resources[p.t] = (player.inventory.resources[p.t] || 0) + p.cost;
          if (typeof updateResourceHUD === 'function') updateResourceHUD();
        } catch (e) {}
      }
      try { onlineToast(removed ? 'El host rechazÃ³ el bloque (reembolsado)' : 'ConstrucciÃ³n rechazada'); } catch (e) {}
    }
  } finally {
    ONLINE.applyingRemote = false;
  }
}
function onlineMarkGuestBuildPending(base, opts) {
  if (!base || ONLINE.isHost || ONLINE.applyingRemote) return;
  if (!ONLINE.meta || ONLINE.meta.status !== 'playing') return;
  if (!ONLINE.pendingBuild) ONLINE.pendingBuild = {};
  const key = onlineGridKey(base.x, base.y, base.z);
  onlineClearGuestBuildPending(key, false);
  const entry = {
    rm: !!base.rm,
    t: base.rm ? ((opts && opts.t) || null) : (base.t || null),
    r: Number((opts && opts.r != null) ? opts.r : base.r) || 0,
    cost: Math.max(0, Number(opts && opts.cost) || 0),
    at: Date.now(),
    s: Number(ONLINE.actionSeq) || 0,
    timer: null
  };
  const ms = ONLINE_CONFIG.buildAckTimeoutMs || 2000;
  entry.timer = setTimeout(function () {
    if (!ONLINE.pendingBuild || !ONLINE.pendingBuild[key]) return;
    onlineClearGuestBuildPending(key, true);
  }, ms);
  ONLINE.pendingBuild[key] = entry;
  if (entry.s) onlineTrackPendingBySeq(entry.s, { kind: 'build', key: key });
}
function onlineClearAllGuestBuildPending(rollback) {
  if (!ONLINE.pendingBuild) { ONLINE.pendingBuild = {}; return; }
  const keys = Object.keys(ONLINE.pendingBuild);
  keys.forEach(function (k) { onlineClearGuestBuildPending(k, !!rollback); });
}

function onlineBroadcastBlock(delta, opts) {
  if (!delta || !ONLINE.roomId || !ONLINE.refs || !ONLINE.refs.build) return;
  if (ONLINE.applyingRemote) return;
  if (!ONLINE.meta || ONLINE.meta.status !== 'playing') return;
  const x = Number(delta.x), y = Number(delta.y), z = Number(delta.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
  const rm = !!delta.rm;
  if (!rm && !onlineBlockTypeAllowed(delta.t)) return;
  const me = onlineUser();
  const key = onlineBlockKey(x, y, z);
  const base = {
    x: x, y: y, z: z,
    rm: rm,
    t: rm ? null : delta.t,
    r: Number(delta.r) || 0
  };
  // Host autoritativo: escribe directo. Invitado: pide al host por actions + pending ACK.
  if (!ONLINE.isHost) {
    onlineSendAction({ k: 'build', d: base });
    onlineMarkGuestBuildPending(base, opts || {});
    return;
  }
  if (!ONLINE.buildKeys[key] && ONLINE.buildCount >= ONLINE_CONFIG.maxBuildDeltas) return;
  const payload = Object.assign({}, base, { by: me ? me.uid : null, at: onlineServerNow() });
  try {
    ONLINE.refs.build.child(key).set(payload);
    onlineTrackBuildKey(key);
  } catch (e) {}
}
function onlineWaveRand(wave, i) {
  let s = (onlineSeed() ^ Math.imul(wave | 0, 2654435761) ^ Math.imul((i | 0) + 1, 40503)) >>> 0;
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  s ^= s >>> 13;
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 4294967296;
}
function onlineWaveSpawns(wave) {
  let pts = [];
  try { pts = (typeof enemySpawns !== 'undefined' && enemySpawns) ? enemySpawns.slice() : []; } catch (e) {}
  if (!pts.length) return [];
  const count = Math.min(2 + (wave | 0), 6);
  const out = [];
  for (let k = 0; k < count; k++) {
    const sp = pts[k % pts.length];
    out.push({
      x: sp.x + (onlineWaveRand(wave, k) - 0.5) * 4,
      z: sp.z + (onlineWaveRand(wave, k + 97) - 0.5) * 4,
      faction: sp.faction || null
    });
  }
  return out;
}
function onlineSpawnWave(wave) {
  // PR5b syncCombat: guest never spawns local AI (puppets from mobs).
  // Host (and pre-combat guests) still spawn local simulators here.
  if (onlineCombatSync() && !ONLINE.isHost) {
    ONLINE.pendingWave = 0;
    ONLINE.spawnedWave = wave | 0;
    return false;
  }
  if (typeof spawnRobot !== 'function') return false;
  const pts = onlineWaveSpawns(wave);
  if (!pts.length) { ONLINE.pendingWave = wave; return false; }
  pts.forEach(function (p) {
    try { spawnRobot(new THREE.Vector3(p.x, 0, p.z), { faction: p.faction || null }); } catch (e) {}
  });
  ONLINE.pendingWave = 0;
  ONLINE.spawnedWave = wave | 0;
  return true;
}

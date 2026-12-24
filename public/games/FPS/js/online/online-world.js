// online-world.js — struct/craft (PR8) + chests/doors (PR7) + reapplyWorld.
// Depende de: online-core.js (+ build/loot en runtime)
// --- PR8: struct stairs/door + shared craft consume ---
function onlineStructSync() {
  return !!(ONLINE_CONFIG.syncStruct && onlineIsActive() && ONLINE.meta && ONLINE.meta.status === 'playing');
}
function onlineCraftSync() {
  return !!(ONLINE_CONFIG.syncCraft && onlineIsActive() && ONLINE.meta && ONLINE.meta.status === 'playing');
}
function onlineFindStairsAt(x, y, z) {
  try {
    if (typeof placedStairs === 'undefined' || !placedStairs) return null;
    for (let i = 0; i < placedStairs.length; i++) {
      const gr = placedStairs[i];
      if (!gr || !gr.position) continue;
      if (Math.abs(gr.position.x - x) < 0.3 && Math.abs(gr.position.z - z) < 0.3) return gr;
    }
  } catch (e) {}
  return null;
}
function onlineRemoveStairsAt(x, y, z) {
  const gr = onlineFindStairsAt(x, y, z);
  if (!gr) return false;
  try {
    gr.traverse(function (o) {
      if (o.isMesh) {
        const i = collidableObjects.indexOf(o);
        if (i > -1) collidableObjects.splice(i, 1);
      }
    });
    scene.remove(gr);
    const j = placedStairs.indexOf(gr);
    if (j > -1) placedStairs.splice(j, 1);
  } catch (e) { return false; }
  return true;
}
function onlineRemoveDoorAt(x, y, z) {
  try {
    if (typeof placedDoors === 'undefined' || !placedDoors) return false;
    for (let i = placedDoors.length - 1; i >= 0; i--) {
      const d = placedDoors[i];
      if (!d || !d.position) continue;
      if (Math.abs(d.position.x - x) < 0.35 && Math.abs(d.position.z - z) < 0.35) {
        try { scene.remove(d); } catch (e) {}
        try {
          const ci = collidableObjects.indexOf(d);
          if (ci > -1) collidableObjects.splice(ci, 1);
        } catch (e) {}
        placedDoors.splice(i, 1);
        return true;
      }
    }
  } catch (e) {}
  return false;
}
function onlineBroadcastStruct(delta) {
  if (!delta || !onlineStructSync()) return false;
  if (ONLINE.applyingRemote || ONLINE.applyingWorld) return false;
  const t = String(delta.t || '');
  if (t !== 'stairs' && t !== 'door') return false;
  const x = Number(delta.x), y = Number(delta.y), z = Number(delta.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false;
  const rm = !!delta.rm;
  const r = Number(delta.r) || 0;
  const base = { t: t, x: x, y: y, z: z, rm: rm, r: r };
  if (!ONLINE.isHost) {
    const ok = onlineSendAction({ k: 'struct', d: base });
    if (ok) {
      onlineTrackPendingBySeq(ONLINE.actionSeq, {
        kind: 'struct', t: t, x: x, y: y, z: z, rm: rm, r: r
      });
    }
    return ok;
  }
  return onlinePublishStructEvent(base, onlineUser() && onlineUser().uid);
}
function onlinePublishStructEvent(base, byUid) {
  if (!ONLINE.isHost || !base) return false;
  return onlinePublishEvent({
    k: 'struct',
    t: String(base.t),
    x: Number(base.x),
    y: Number(base.y),
    z: Number(base.z),
    rm: !!base.rm,
    r: Number(base.r) || 0,
    by: byUid || null
  });
}
function onlineHandleStructAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineStructSync()) return;
  const d = a && a.d;
  if (!d || !d.t) return onlineRejectAction(a, fromUid, 'struct-d');
  const t = String(d.t);
  if (t !== 'stairs' && t !== 'door') return onlineRejectAction(a, fromUid, 'bad-type');
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return onlineRejectAction(a, fromUid, 'struct-pos');
  if (x < -10000 || x > 10000 || y < -1000 || y > 1000 || z < -10000 || z > 10000) {
    return onlineRejectAction(a, fromUid, 'struct-bounds');
  }
  const rm = !!d.rm;
  const r = Number(d.r) || 0;
  if (rm) {
    const exists = (t === 'stairs') ? onlineFindStairsAt(x, y, z) : onlineFindDoorByApprox(x, z);
    if (!exists) return onlineRejectAction(a, fromUid, 'no-struct');
  } else {
    if (t === 'stairs' && onlineFindStairsAt(x, y, z)) return onlineRejectAction(a, fromUid, 'occupied');
    if (t === 'door' && onlineFindDoorByApprox(x, z)) return onlineRejectAction(a, fromUid, 'occupied');
  }
  // Host applies locally then publishes (guests apply from event; host skips self via applying flag).
  ONLINE.applyingRemote = true;
  try {
    onlineApplyStructLocal(t, x, y, z, rm, r);
  } finally {
    ONLINE.applyingRemote = false;
  }
  onlinePublishStructEvent({ t: t, x: x, y: y, z: z, rm: rm, r: r }, fromUid);
}
function onlineFindDoorByApprox(x, z) {
  try {
    if (typeof placedDoors === 'undefined' || !placedDoors) return null;
    for (let i = 0; i < placedDoors.length; i++) {
      const d = placedDoors[i];
      if (!d || !d.position) continue;
      if (Math.abs(d.position.x - x) < 0.35 && Math.abs(d.position.z - z) < 0.35) return d;
    }
  } catch (e) {}
  return null;
}
function onlineApplyStructLocal(t, x, y, z, rm, r) {
  if (rm) {
    if (t === 'stairs') onlineRemoveStairsAt(x, y, z);
    else onlineRemoveDoorAt(x, y, z);
    return;
  }
  const pos = new THREE.Vector3(x, y, z);
  if (t === 'stairs') {
    if (onlineFindStairsAt(x, y, z)) return;
    if (typeof placeStairs === 'function') placeStairs(pos, r);
  } else if (t === 'door') {
    if (onlineFindDoorByApprox(x, z)) return;
    if (typeof placeDoor === 'function') {
      const door = placeDoor(pos, r);
      try { if (typeof ensureDoorStableId === 'function') ensureDoorStableId(door); } catch (e) {}
    }
  }
}
function onlineApplyStructEvent(ev) {
  if (!ev || !onlineStructSync()) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  // Guest ACK: clear pending for our own struct place.
  if (mine && !ONLINE.isHost) {
    const sKeys = ONLINE.pendingBySeq ? Object.keys(ONLINE.pendingBySeq) : [];
    for (let i = 0; i < sKeys.length; i++) {
      const p = ONLINE.pendingBySeq[sKeys[i]];
      if (p && p.kind === 'struct' && p.t === ev.t &&
          Math.abs(Number(p.x) - Number(ev.x)) < 0.2 &&
          Math.abs(Number(p.z) - Number(ev.z)) < 0.2) {
        onlineClearPendingBySeq(sKeys[i], false);
        break;
      }
    }
    // Host already applied for guest intents on host; guest still needs local apply
    // unless they already optimistic-placed (we do optimistic place).
    if (!ev.rm) return;
  }
  if (ONLINE.isHost && mine) return;
  ONLINE.applyingRemote = true;
  try {
    onlineApplyStructLocal(
      String(ev.t),
      Number(ev.x), Number(ev.y), Number(ev.z),
      !!ev.rm,
      Number(ev.r) || 0
    );
  } finally {
    ONLINE.applyingRemote = false;
  }
}
function onlineRollbackGuestStruct(p) {
  if (!p) return;
  ONLINE.applyingRemote = true;
  try {
    if (p.rm) {
      // Rejected destroy â†’ re-place.
      onlineApplyStructLocal(p.t, p.x, p.y, p.z, false, p.r || 0);
      try { onlineToast('El host rechazÃ³ quitar la estructura'); } catch (e) {}
    } else {
      onlineApplyStructLocal(p.t, p.x, p.y, p.z, true, p.r || 0);
      try { onlineToast('El host rechazÃ³ la estructura'); } catch (e) {}
    }
  } finally {
    ONLINE.applyingRemote = false;
  }
}

function onlineEnsureBenchCid(wb) {
  if (!wb || !wb.pos) return null;
  if (wb.cid) return wb.cid;
  try {
    if (typeof makeContainerId === 'function') {
      wb.cid = makeContainerId(wb.pos.x, wb.pos.y, wb.pos.z, 'bench');
    }
  } catch (e) {}
  return wb.cid || null;
}
function onlinePublishBenchStorageSlots(wb, byUid) {
  if (!ONLINE.isHost || !wb) return;
  const cid = onlineEnsureBenchCid(wb);
  if (!cid || !Array.isArray(wb.storage)) return;
  for (let i = 0; i < wb.storage.length; i++) {
    const s = wb.storage[i];
    if (!s) {
      onlinePublishChestEvent({ cid: cid, op: 'put', slot: i, id: '', q: 0, by: byUid || null });
    } else {
      onlinePublishChestEvent({
        cid: cid, op: 'put', slot: i, id: s.id, q: s.quantity || 1, by: byUid || null
      });
    }
  }
}
function onlinePublishLinkedChestSlots(wb, byUid) {
  if (!ONLINE.isHost || !wb) return;
  let chests = [];
  try {
    chests = (typeof linkedChestsFor === 'function') ? linkedChestsFor(wb) : [];
  } catch (e) {}
  for (let c = 0; c < chests.length; c++) {
    const ref = chests[c];
    if (!ref || !ref.cid || !ref.slots) continue;
    for (let i = 0; i < ref.slots.length; i++) {
      const s = ref.slots[i];
      if (!s) {
        onlinePublishChestEvent({ cid: ref.cid, op: 'put', slot: i, id: '', q: 0, by: byUid || null });
      } else {
        onlinePublishChestEvent({
          cid: ref.cid, op: 'put', slot: i, id: s.id, q: s.quantity || 1, by: byUid || null
        });
      }
    }
  }
}
function onlineFindBenchByPos(x, y, z) {
  return onlineBenchAt(x, y, z);
}
function onlineSendCraftAmmoIntent(wb, dispenserCid) {
  if (!onlineCraftSync() || ONLINE.isHost || !wb || !wb.pos) return false;
  const d = {
    op: 'ammo',
    x: Number(wb.pos.x),
    y: Number(wb.pos.y),
    z: Number(wb.pos.z)
  };
  if (dispenserCid) d.cid = String(dispenserCid);
  const ok = onlineSendAction({ k: 'craft', d: d });
  if (ok) {
    onlineTrackPendingBySeq(ONLINE.actionSeq, { kind: 'craft', op: 'ammo' });
  }
  return ok;
}
function onlineHandleCraftAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineCraftSync()) return;
  const d = a && a.d;
  if (!d || !d.op) return onlineRejectAction(a, fromUid, 'craft-d');
  if (!onlineAllowRate('craftRate', fromUid, ONLINE_CONFIG.craftMaxPerSec || 3)) {
    return onlineRejectAction(a, fromUid, 'rate');
  }
  const op = String(d.op);
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(z)) return onlineRejectAction(a, fromUid, 'craft-pos');
  const wb = onlineFindBenchByPos(x, y, z);
  if (!wb) return onlineRejectAction(a, fromUid, 'no-bench');
  if (op === 'ammo') {
    const cost = (typeof BENCH_AMMO_COST !== 'undefined') ? BENCH_AMMO_COST : { metal: 2, wood: 1 };
    const batch = (typeof BENCH_AMMO_BATCH !== 'undefined') ? BENCH_AMMO_BATCH : 12;
    if (typeof benchConsumeBase !== 'function' || !benchConsumeBase(wb, cost)) {
      return onlineRejectAction(a, fromUid, 'no-mats');
    }
    // Prefer world dispenser by cid; else bench built-in dispenser stock.
    let ref = null;
    if (d.cid) ref = onlineFindContainerByCid(String(d.cid));
    let stockAmt = null;
    if (ref && ref.mode === 'dispenser' && ref.stock) {
      ref.stock.amount = (ref.stock.amount || 0) + batch;
      stockAmt = ref.stock.amount;
      onlinePublishChestEvent({
        cid: ref.cid, op: 'put', id: ref.stock.id || 'pistol_ammo',
        q: batch, amount: ref.stock.amount, by: fromUid
      });
    } else {
      const cap = wb.dispenserCap || 240;
      wb.dispenserStock = Math.min(cap, (wb.dispenserStock || 0) + batch);
      stockAmt = wb.dispenserStock;
    }
    onlinePublishBenchStorageSlots(wb, fromUid);
    onlinePublishLinkedChestSlots(wb, fromUid);
    try {
      onlinePublishEvent({
        k: 'fx', fk: 'craft', x: x, y: y, z: z, amount: stockAmt, by: fromUid
      });
    } catch (e) {}
    return;
  }
  return onlineRejectAction(a, fromUid, 'bad-op');
}
function onlineHostCraftConsume(wb, cost, dispenserRef) {
  // Host-local shared craft consume + publish storage deltas.
  if (!onlineCraftSync() || !ONLINE.isHost || !wb) return false;
  if (typeof benchConsumeBase !== 'function') return false;
  if (!benchConsumeBase(wb, cost)) return false;
  const batch = (typeof BENCH_AMMO_BATCH !== 'undefined') ? BENCH_AMMO_BATCH : 12;
  let stockAmt = null;
  if (dispenserRef && dispenserRef.mode === 'dispenser' && dispenserRef.stock) {
    dispenserRef.stock.amount = (dispenserRef.stock.amount || 0) + batch;
    stockAmt = dispenserRef.stock.amount;
    onlinePublishChestEvent({
      cid: dispenserRef.cid, op: 'put', id: dispenserRef.stock.id || 'pistol_ammo',
      q: batch, amount: dispenserRef.stock.amount
    });
  } else {
    const cap = wb.dispenserCap || 240;
    wb.dispenserStock = Math.min(cap, (wb.dispenserStock || 0) + batch);
    stockAmt = wb.dispenserStock;
  }
  onlinePublishBenchStorageSlots(wb, onlineUser() && onlineUser().uid);
  onlinePublishLinkedChestSlots(wb, onlineUser() && onlineUser().uid);
  try {
    onlinePublishEvent({
      k: 'fx', fk: 'craft',
      x: wb.pos.x, y: wb.pos.y, z: wb.pos.z,
      amount: stockAmt,
      by: onlineUser() && onlineUser().uid
    });
  } catch (e) {}
  return true;
}

// --- PR7: chests / dispensers / doors ---
function onlineChestsSync() {
  return !!(ONLINE_CONFIG.syncChests && onlineIsActive() && ONLINE.meta && ONLINE.meta.status === 'playing');
}
function onlineFindContainerByCid(cid) {
  if (!cid) return null;
  try {
    if (typeof worldContainers !== 'undefined' && worldContainers) {
      for (let i = 0; i < worldContainers.length; i++) {
        const c = worldContainers[i];
        if (c && c.cid === cid) return c;
      }
    }
  } catch (e) {}
  // Bench built-in storage exposed as synthetic container for craft sync.
  try {
    if (typeof workbenches !== 'undefined' && workbenches) {
      for (let i = 0; i < workbenches.length; i++) {
        const w = workbenches[i];
        if (!w) continue;
        onlineEnsureBenchCid(w);
        if (w.cid === cid) {
          if (!Array.isArray(w.storage)) w.storage = new Array(w.storageCapacity || 12).fill(null);
          return { cid: w.cid, mode: 'storage', slots: w.storage, pos: w.pos, _bench: w };
        }
      }
    }
  } catch (e) {}
  return null;
}
function onlineFindDoorByDid(did) {
  if (!did) return null;
  const lists = [];
  try { if (typeof placedDoors !== 'undefined' && placedDoors) lists.push(placedDoors); } catch (e) {}
  try { if (typeof roomObjects !== 'undefined' && roomObjects) lists.push(roomObjects); } catch (e) {}
  for (let li = 0; li < lists.length; li++) {
    const arr = lists[li];
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i];
      if (!d || !d.userData || !d.userData.isDoor) continue;
      const id = d.did || d.userData.did;
      if (id === did) return d;
    }
  }
  return null;
}
function onlineSendChestIntent(d) {
  if (!onlineChestsSync() || ONLINE.isHost) return false;
  if (!ONLINE.worldStamp) return false;
  if (!d || !d.cid || !d.op) return false;
  return onlineSendAction({ k: 'chest', d: d });
}
function onlineSendDoorIntent(did, open) {
  if (!onlineChestsSync() || ONLINE.isHost) return false;
  if (!did) return false;
  return onlineSendAction({ k: 'door', d: { did: String(did), open: !!open } });
}
function onlinePublishChestEvent(ev) {
  if (!ONLINE.isHost) return false;
  return onlinePublishEvent(Object.assign({ k: 'chest' }, ev || {}));
}
function onlinePublishDoorEvent(did, open, byUid) {
  if (!ONLINE.isHost) return false;
  return onlinePublishEvent({
    k: 'door',
    did: String(did),
    open: !!open,
    by: byUid || null
  });
}
function onlineChestSlotEntry(id, q) {
  const def = (typeof resolveContainerDef === 'function') ? resolveContainerDef(id) : { id: id, name: id, type: 'item' };
  const entry = {
    id: id,
    name: def.name || id,
    type: def.type || 'item',
    quantity: Math.max(1, Number(q) || 1),
    stackable: !!(def.stackable || def.type === 'resource' || def.type === 'ammo')
  };
  if (def.ammoType) entry.ammoType = def.ammoType;
  if (def.type === 'ammo' && !entry.ammoType) {
    entry.ammoType = (String(id).indexOf('pistol') >= 0) ? 'pistol' : 'pistol';
  }
  if (def.toolType) entry.toolType = def.toolType;
  if (def.healAmount) entry.healAmount = def.healAmount;
  if (def.efficiency) entry.efficiency = def.efficiency;
  if (def.magazineSize) entry.magazineSize = def.magazineSize;
  if (entry.type === 'ammo') entry.amount = entry.quantity;
  return entry;
}
function onlineApplyChestSlotState(ref, slotIdx, id, q) {
  if (!ref || ref.mode !== 'storage' || !ref.slots) return;
  const i = Number(slotIdx);
  if (!isFinite(i) || i < 0 || i >= ref.slots.length) return;
  const qty = Math.max(0, Number(q) || 0);
  if (!id || qty <= 0) {
    ref.slots[i] = null;
  } else {
    ref.slots[i] = onlineChestSlotEntry(id, qty);
  }
  try {
    if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
      refreshContainerModal();
    }
  } catch (e) {}
}
function onlineGrantChestTakeToLocal(id, q) {
  if (!id || typeof player === 'undefined' || !player || !player.inventory) return false;
  const inv = player.inventory;
  const qty = Math.max(1, Number(q) || 1);
  const def = (typeof resolveContainerDef === 'function') ? resolveContainerDef(id) : null;
  const type = (def && def.type) || 'item';
  try {
    if (type === 'resource' || id === 'wood' || id === 'stone' || id === 'metal') {
      const added = inv.addResource(id, qty);
      try { updateResourceHUD(); } catch (e) {}
      return added > 0;
    }
    if (type === 'ammo' || (def && def.ammoType)) {
      const ammoType = (def && def.ammoType) || 'pistol';
      if (typeof inv.addAmmoAmount === 'function') return inv.addAmmoAmount(ammoType, qty) > 0;
      return !!inv.addAmmo(ammoType, qty);
    }
    const entry = Object.assign({}, def || {}, {
      id: id,
      name: (def && def.name) || id,
      type: type,
      quantity: 1
    });
    try {
      if (def && def.createModel && (type === 'weapon' || type === 'tool')) {
        entry.model = def.createModel();
      }
    } catch (e) {}
    let moved = 0;
    for (let k = 0; k < qty; k++) {
      if (!inv.addItem(Object.assign({}, entry, { quantity: 1 }))) break;
      moved++;
    }
    try { inv.updateInventoryUI(); inv.updateQuickSlotUI(); } catch (e) {}
    return moved > 0;
  } catch (e) { return false; }
}
function onlineHandleChestAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineChestsSync()) return;
  const d = a && a.d;
  if (!d || !d.cid || !d.op) return onlineRejectAction(a, fromUid, 'chest-d');
  if (!ONLINE.worldStamp) return onlineRejectAction(a, fromUid, 'no-world');
  if (!onlineAllowRate('lootRate', fromUid, ONLINE_CONFIG.chestMaxPerSec || 4)) {
    return onlineRejectAction(a, fromUid, 'rate');
  }
  const ref = onlineFindContainerByCid(String(d.cid));
  if (!ref) return onlineRejectAction(a, fromUid, 'no-chest');
  const op = String(d.op);
  if (op === 'put') {
    if (ref.mode !== 'storage') return onlineRejectAction(a, fromUid, 'mode');
    const id = String(d.id || '');
    const q = Math.max(1, Math.min(200, Number(d.q) || 1));
    if (!id) return onlineRejectAction(a, fromUid, 'no-id');
    let slot = (d.slot != null) ? Number(d.slot) : -1;
    const entry = onlineChestSlotEntry(id, q);
    if (!(slot >= 0 && slot < ref.slots.length)) {
      slot = (typeof findFreeOrStackSlot === 'function') ? findFreeOrStackSlot(ref, entry) : -1;
    }
    if (!(slot >= 0)) return onlineRejectAction(a, fromUid, 'full');
    if (ref.slots[slot] && ref.slots[slot].id === entry.id &&
        (ref.slots[slot].ammoType || null) === (entry.ammoType || null)) {
      ref.slots[slot].quantity = (ref.slots[slot].quantity || 0) + q;
      if (ref.slots[slot].type === 'ammo') ref.slots[slot].amount = ref.slots[slot].quantity;
    } else {
      ref.slots[slot] = entry;
    }
    const outQ = ref.slots[slot].quantity || q;
    onlinePublishChestEvent({
      cid: ref.cid, op: 'put', slot: slot, id: id, q: outQ, by: fromUid
    });
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
        refreshContainerModal();
      }
    } catch (e) {}
    return;
  }
  if (op === 'take') {
    // Dispenser take (no slot / stock)
    if (ref.mode === 'dispenser') {
      if (!ref.stock || (ref.stock.amount || 0) <= 0) return onlineRejectAction(a, fromUid, 'empty');
      const id = ref.stock.id || d.id || 'pistol_ammo';
      ref.stock.amount = Math.max(0, (ref.stock.amount || 0) - 1);
      onlinePublishChestEvent({
        cid: ref.cid, op: 'take', id: id, q: 1, amount: ref.stock.amount, by: fromUid
      });
      try {
        if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
          refreshContainerModal();
        }
      } catch (e) {}
      return;
    }
    if (ref.mode !== 'storage') return onlineRejectAction(a, fromUid, 'mode');
    const slot = Number(d.slot);
    if (!(slot >= 0) || slot >= ref.slots.length || !ref.slots[slot]) return onlineRejectAction(a, fromUid, 'empty');
    const cur = ref.slots[slot];
    const want = Math.max(1, Math.min(Number(d.q) || (cur.quantity || 1), cur.quantity || 1));
    const id = cur.id;
    cur.quantity = (cur.quantity || 1) - want;
    if (cur.type === 'ammo') cur.amount = cur.quantity;
    const left = cur.quantity;
    if (left <= 0) ref.slots[slot] = null;
    onlinePublishChestEvent({
      cid: ref.cid,
      op: 'take',
      slot: slot,
      id: id,
      q: want,
      amount: Math.max(0, left),
      by: fromUid
    });
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
        refreshContainerModal();
      }
    } catch (e) {}
  }
}
function onlineHandleDoorAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineChestsSync()) return;
  const d = a && a.d;
  if (!d || !d.did || typeof d.open !== 'boolean') return onlineRejectAction(a, fromUid, 'door-d');
  const door = onlineFindDoorByDid(String(d.did));
  if (!door || !door.userData) return onlineRejectAction(a, fromUid, 'no-door');
  // Portals may open visually but goThroughDoor stays blocked.
  onlineApplyDoorState(door, !!d.open);
  onlinePublishDoorEvent(door.did || door.userData.did, !!d.open, fromUid);
}
function onlineApplyDoorState(door, open) {
  if (!door || !door.userData) return;
  door.userData.open = !!open;
  if (open) {
    door.userData.locked = false;
    try {
      door.material.transparent = true;
      door.material.opacity = 0.3;
      door.material.color.setHex(identityTint('ok-green', 0x00FF00));
    } catch (e) {}
    try {
      const index = collidableObjects.indexOf(door);
      if (index > -1) collidableObjects.splice(index, 1);
    } catch (e) {}
    try { playSound('door_open'); } catch (e) {}
  } else {
    try {
      door.material.transparent = false;
      door.material.opacity = 1;
      door.material.color.setHex(identityTint('wood-prop', 0x8B4513));
    } catch (e) {}
    try {
      if (collidableObjects.indexOf(door) === -1) collidableObjects.push(door);
    } catch (e) {}
    try { playSound('door_close'); } catch (e) {}
  }
}
function onlineApplyChestEvent(ev) {
  if (!ev || !ev.cid) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  const ref = onlineFindContainerByCid(String(ev.cid));
  if (!ref) return;
  const op = String(ev.op || '');
  if (ref.mode === 'dispenser' && op === 'take') {
    if (!(ONLINE.isHost && mine)) {
      if (ref.stock && typeof ev.amount === 'number') ref.stock.amount = Math.max(0, Number(ev.amount));
      else if (ref.stock) ref.stock.amount = Math.max(0, (ref.stock.amount || 0) - (Number(ev.q) || 1));
    }
    if (mine && !ONLINE.isHost) {
      onlineGrantChestTakeToLocal(ev.id || (ref.stock && ref.stock.id), Number(ev.q) || 1);
      try { playSound('pickup'); } catch (e) {}
    }
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
        refreshContainerModal();
      }
    } catch (e) {}
    return;
  }
  if (op === 'put') {
    // Dispenser stock refill (craft ammo) uses amount, not slots.
    if (ref.mode === 'dispenser' && ref.stock && typeof ev.amount === 'number') {
      if (!(ONLINE.isHost && mine)) {
        ref.stock.amount = Math.max(0, Number(ev.amount));
      }
      try {
        if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
          refreshContainerModal();
        }
        if (typeof currentBench !== 'undefined' && currentBench && typeof renderBenchBaseUI === 'function') {
          renderBenchBaseUI(currentBench);
        }
      } catch (e) {}
      return;
    }
    if (!(ONLINE.isHost && mine)) {
      onlineApplyChestSlotState(ref, ev.slot, ev.id, ev.q);
    }
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
        refreshContainerModal();
      }
      if (ref._bench && typeof renderBenchBaseUI === 'function') {
        renderBenchBaseUI(ref._bench);
      }
    } catch (e) {}
    return;
  }
  if (op === 'take') {
    // Update slot for everyone except host actor (already mutated).
    if (!(ONLINE.isHost && mine)) {
      const left = (typeof ev.amount === 'number') ? ev.amount : 0;
      onlineApplyChestSlotState(ref, ev.slot, left > 0 ? ev.id : null, left);
    }
    if (mine && !ONLINE.isHost) {
      onlineGrantChestTakeToLocal(ev.id, Number(ev.q) || 1);
      try { playSound('pickup'); } catch (e) {}
    }
    try {
      if (typeof containerOpen !== 'undefined' && containerOpen && currentContainer === ref) {
        refreshContainerModal();
      }
    } catch (e) {}
  }
}
function onlineApplyDoorEvent(ev) {
  if (!ev || !ev.did) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  // Host already applied local/remote intent.
  if (ONLINE.isHost && mine) return;
  if (ONLINE.isHost && !mine) return; // host applied in handleDoorAction
  const door = onlineFindDoorByDid(String(ev.did));
  if (!door) return;
  onlineApplyDoorState(door, !!ev.open);
}

async function onlineReapplyWorld() {
  if (!ONLINE.roomId) return null;
  // No aplicar sobre otra escena: onlineEnsureLevel se encarga al cargar el nivel.
  if (ONLINE.loadedLevel !== onlineRoomLevel()) return null;
  // Si nunca cargÃ³ el snapshot, lo carga. Si ya lo tiene, sÃ³lo re-aplica deltas:
  // volver a aplicar el snapshot resetearÃ­a el HP actual de la base.
  if (!ONLINE.worldStamp) return onlineLoadWorld(true);
  ONLINE.buildReady = false;
  await onlineApplyBuildDeltas();
  return true;
}

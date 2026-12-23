// online-loot.js — loot / harvest / drop (PR6).
// Depende de: online-core.js
// --- PR6: loot / harvest / drop ---
function onlineLootSync() {
  return !!(ONLINE_CONFIG.syncLoot && onlineIsActive() && ONLINE.meta && ONLINE.meta.status === 'playing');
}
function onlineAllowRate(bucketName, uid, maxPerSec) {
  if (!uid) return false;
  const now = Date.now();
  if (!ONLINE[bucketName]) ONLINE[bucketName] = {};
  let bucket = ONLINE[bucketName][uid];
  if (!bucket || now - bucket.t > 1000) {
    bucket = ONLINE[bucketName][uid] = { t: now, n: 0 };
  }
  if (bucket.n >= (maxPerSec || 4)) return false;
  bucket.n++;
  return true;
}
function onlineFindNodeByNid(nid) {
  if (!nid) return null;
  try {
    if (typeof resourceNodes !== 'undefined' && resourceNodes) {
      for (let i = 0; i < resourceNodes.length; i++) {
        const n = resourceNodes[i];
        if (!n) continue;
        const id = n.nid || (n.userData && n.userData.nid);
        if (id === nid) return n;
      }
    }
  } catch (e) {}
  return null;
}
function onlineFindItemByIid(iid) {
  if (!iid) return null;
  try {
    if (typeof worldItems !== 'undefined' && worldItems) {
      for (let i = 0; i < worldItems.length; i++) {
        const it = worldItems[i];
        if (!it) continue;
        const id = it.iid || (it.userData && it.userData.iid);
        if (id === iid) return it;
      }
    }
  } catch (e) {}
  try {
    if (typeof collidableObjects !== 'undefined' && collidableObjects) {
      for (let i = 0; i < collidableObjects.length; i++) {
        const it = collidableObjects[i];
        if (!it || (!it.isPickupable && !it.isCollectible)) continue;
        const id = it.iid || (it.userData && it.userData.iid);
        if (id === iid) return it;
      }
    }
  } catch (e) {}
  return null;
}
function onlineRemoveWorldItem(item) {
  if (!item) return false;
  try {
    if (item.parent) item.parent.remove(item);
    else if (typeof scene !== 'undefined') scene.remove(item);
  } catch (e) {}
  try {
    const ci = collidableObjects.indexOf(item);
    if (ci > -1) collidableObjects.splice(ci, 1);
  } catch (e) {}
  try {
    if (typeof worldItems !== 'undefined') {
      const wi = worldItems.indexOf(item);
      if (wi > -1) worldItems.splice(wi, 1);
    }
  } catch (e) {}
  try { item.userData = item.userData || {}; item.userData.collected = true; } catch (e) {}
  return true;
}
function onlineDepleteNodeVisual(node) {
  if (!node) return;
  try {
    node.health = 0;
    node.isHarvested = true;
    node.visible = false;
    const ci = collidableObjects.indexOf(node);
    if (ci > -1) collidableObjects.splice(ci, 1);
  } catch (e) {}
}
function onlineGrantLootToLocal(ev) {
  if (!ev || typeof player === 'undefined' || !player || !player.inventory) return false;
  const id = ev.id || ev.k;
  const amount = Math.max(1, Number(ev.amount) || 1);
  const inv = player.inventory;
  try {
    if (ev.ammoType || (id && String(id).indexOf('ammo') >= 0)) {
      const ammoType = ev.ammoType || 'pistol';
      if (typeof inv.addAmmo === 'function') inv.addAmmo(ammoType, amount);
      else if (typeof inv.addAmmoAmount === 'function') inv.addAmmoAmount(ammoType, amount);
      try { inv.updateAmmoUI(); } catch (e) {}
      try { playSound('ammo-pickup'); } catch (e) {}
      return true;
    }
    if (ev.res || ev.resourceKey) {
      const key = ev.res || ev.resourceKey;
      const added = inv.addResource(key, amount);
      try { updateResourceHUD(); } catch (e) {}
      try { playSound('pickup'); } catch (e) {}
      return added > 0;
    }
    if (typeof ITEM_DEFINITIONS !== 'undefined' && ITEM_DEFINITIONS[id]) {
      const def = ITEM_DEFINITIONS[id];
      if (def.type === 'ammo') {
        const ammoType = def.ammoType || 'pistol';
        const amt = amount || def.amount || 12;
        if (typeof inv.addAmmo === 'function') inv.addAmmo(ammoType, amt);
        try { inv.updateAmmoUI(); } catch (e) {}
        try { playSound('ammo-pickup'); } catch (e) {}
        return true;
      }
      if (def.type === 'resource') {
        const key = def.resourceKey || def.id;
        inv.addResource(key, amount);
        try { updateResourceHUD(); } catch (e) {}
        try { playSound('pickup'); } catch (e) {}
        return true;
      }
      if (def.type === 'key') {
        inv.addKey(def.keyId || def.id, def.name);
        try { playSound('key-pickup'); } catch (e) {}
        return true;
      }
      const entry = { ...def, quantity: 1 };
      if (inv.addItem(entry)) {
        try { playSound('pickup'); } catch (e) {}
        try {
          if (player.updateToolHUD) player.updateToolHUD();
          if (inv.updateQuickSlotUI) inv.updateQuickSlotUI();
        } catch (e) {}
        return true;
      }
    }
  } catch (e) {}
  return false;
}
function onlineSendHarvestIntent(nid, tool) {
  if (!onlineLootSync() || ONLINE.isHost) return false;
  if (!ONLINE.worldStamp) return false;
  if (!nid) return false;
  return onlineSendAction({ k: 'harvest', d: { nid: String(nid), tool: String(tool || '') } });
}
function onlineSendLootIntent(iid) {
  if (!onlineLootSync() || ONLINE.isHost) return false;
  if (!ONLINE.worldStamp) return false;
  if (!iid) return false;
  if (ONLINE.pendingLoot && ONLINE.pendingLoot[iid]) return false;
  if (!ONLINE.pendingLoot) ONLINE.pendingLoot = {};
  ONLINE.pendingLoot[iid] = Date.now();
  const ok = onlineSendAction({ k: 'loot', d: { iid: String(iid) } });
  if (!ok) delete ONLINE.pendingLoot[iid];
  return ok;
}
function onlineSendDropIntent(payload) {
  if (!onlineLootSync() || ONLINE.isHost) return false;
  payload = payload || {};
  return onlineSendAction({
    k: 'drop',
    d: {
      id: String(payload.id || 'food'),
      x: Math.round(Number(payload.x) * 10) / 10,
      y: Math.round(Number(payload.y) * 10) / 10,
      z: Math.round(Number(payload.z) * 10) / 10,
      amount: Math.max(1, Number(payload.amount) || 1)
    }
  });
}
function onlineHostPublishNodeHit(node, gainedRes, gainedQ, byUid) {
  if (!node) return false;
  try { if (typeof ensureNodeStableId === 'function') ensureNodeStableId(node); } catch (e) {}
  const nid = node.nid || (node.userData && node.userData.nid);
  if (!nid) return false;
  const hp = Math.max(0, Math.round(Number(node.health) || 0));
  const rm = !!(node.isHarvested || hp <= 0);
  const ev = { k: 'node', nid: nid, hp: hp, rm: rm };
  if (gainedRes && gainedQ > 0) {
    ev.gained = { res: String(gainedRes), q: Math.max(1, Math.min(20, Math.round(gainedQ))) };
  }
  if (byUid) ev.by = byUid;
  return onlinePublishEvent(ev);
}
function onlineHostPublishLootRemove(item, byUid) {
  if (!item) return false;
  try { if (typeof ensureItemStableId === 'function') ensureItemStableId(item); } catch (e) {}
  const iid = item.iid || (item.userData && item.userData.iid);
  if (!iid) return false;
  if (!ONLINE.claimedIids) ONLINE.claimedIids = {};
  ONLINE.claimedIids[iid] = byUid || 1;
  const key = (item.userData && item.userData.itemKey) || item.name || 'item';
  const amount = (item.userData && item.userData.amount) || 1;
  const p = item.position || { x: 0, y: 0, z: 0 };
  return onlinePublishEvent({
    k: 'loot',
    iid: iid,
    id: key,
    x: Math.round(p.x * 100) / 100,
    y: Math.round(p.y * 100) / 100,
    z: Math.round(p.z * 100) / 100,
    amount: amount,
    rm: true,
    by: byUid || null
  });
}
function onlineHostSpawnLootAt(id, pos, amount) {
  if (!ONLINE.isHost || !onlineLootSync()) return null;
  if (typeof placeWorldItem !== 'function') return null;
  const key = String(id || 'food');
  if (typeof ITEM_DEFINITIONS === 'undefined' || !ITEM_DEFINITIONS[key]) return null;
  const model = placeWorldItem(key, pos.clone ? pos.clone() : new THREE.Vector3(pos.x, pos.y, pos.z));
  if (!model) return null;
  if (amount != null) {
    try { model.userData.amount = amount; } catch (e) {}
  }
  try { if (typeof ensureItemStableId === 'function') ensureItemStableId(model); } catch (e) {}
  // Unique drop iid: append seq so death/drop don't collide on same grid cell.
  ONLINE.dropSeq = (ONLINE.dropSeq || 0) + 1;
  let base = model.iid;
  if (!base && typeof makeItemId === 'function') {
    try { base = makeItemId(model.position.x, model.position.y, model.position.z, key); } catch (e) {}
  }
  model.iid = (base || ('i_drop_' + key)) + '_d' + ONLINE.dropSeq;
  try { model.userData.iid = model.iid; } catch (e) {}
  onlinePublishEvent({
    k: 'loot',
    iid: model.iid,
    id: key,
    x: Math.round(model.position.x * 100) / 100,
    y: Math.round(model.position.y * 100) / 100,
    z: Math.round(model.position.z * 100) / 100,
    amount: amount || 1,
    rm: false
  });
  return model;
}
function onlineHostDeathLoot(npc) {
  if (!ONLINE.isHost || !onlineLootSync() || !npc || !npc.container) return;
  if (Math.random() > (ONLINE_CONFIG.deathLootChance != null ? ONLINE_CONFIG.deathLootChance : 0.55)) return;
  const p = npc.container.position;
  const pos = new THREE.Vector3(
    p.x + (Math.random() - 0.5) * 1.2,
    (typeof groundTopY === 'function' ? groundTopY(p.x, p.z) : 0) + 0.35,
    p.z + (Math.random() - 0.5) * 1.2
  );
  const pool = [];
  try {
    if (typeof ITEM_DEFINITIONS !== 'undefined') {
      if (ITEM_DEFINITIONS.food) pool.push('food');
      if (ITEM_DEFINITIONS.pistol_ammo) pool.push('pistol_ammo');
      if (ITEM_DEFINITIONS.toxin) pool.push('toxin');
    }
  } catch (e) {}
  if (!pool.length) return;
  const id = pool[(Math.random() * pool.length) | 0];
  onlineHostSpawnLootAt(id, pos, id === 'pistol_ammo' ? 8 : 1);
}
function onlineHandleHarvestAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineLootSync()) return;
  const d = a && a.d;
  if (!d || !d.nid) return onlineRejectAction(a, fromUid, 'no-nid');
  if (!ONLINE.worldStamp) return onlineRejectAction(a, fromUid, 'no-world');
  if (!onlineAllowRate('harvestRate', fromUid, ONLINE_CONFIG.harvestMaxPerSec || 5)) {
    return onlineRejectAction(a, fromUid, 'rate');
  }
  const node = onlineFindNodeByNid(String(d.nid));
  if (!node || node.isHarvested) return onlineRejectAction(a, fromUid, 'no-node');
  const pose = onlineGetRemotePose(fromUid);
  if (pose) {
    const dist = Math.hypot(node.position.x - pose.x, node.position.z - pose.z);
    if (dist > 4.5) return onlineRejectAction(a, fromUid, 'range');
  }
  const tool = String(d.tool || '');
  let required = '';
  if (node.type === 'wood') required = (typeof TOOLS !== 'undefined' ? TOOLS.AXE : 'axe');
  else if (node.type === 'stone' || node.type === 'metal') required = (typeof TOOLS !== 'undefined' ? TOOLS.PICKAXE : 'pickaxe');
  if (required && tool && tool !== String(required)) return onlineRejectAction(a, fromUid, 'tool');
  const efficiency = 1;
  let gained = 0;
  try { gained = node.harvest(efficiency); } catch (e) { return onlineRejectAction(a, fromUid, 'harvest'); }
  if (!(gained > 0)) return;
  let amount = gained;
  try {
    if (node.userData && node.userData.pollinatedUntil && performance.now() < node.userData.pollinatedUntil) {
      amount += 1;
    }
  } catch (e) {}
  // Guest grant via event; host does not add to guest bag locally.
  onlineHostPublishNodeHit(node, node.type, amount, fromUid);
}
function onlineHandleLootAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineLootSync()) return;
  const d = a && a.d;
  if (!d || !d.iid) return onlineRejectAction(a, fromUid, 'no-iid');
  if (!ONLINE.worldStamp) return onlineRejectAction(a, fromUid, 'no-world');
  if (!onlineAllowRate('lootRate', fromUid, ONLINE_CONFIG.lootMaxPerSec || 4)) {
    return onlineRejectAction(a, fromUid, 'rate');
  }
  const iid = String(d.iid);
  if (!ONLINE.claimedIids) ONLINE.claimedIids = {};
  if (ONLINE.claimedIids[iid]) return onlineRejectAction(a, fromUid, 'dupe');
  const item = onlineFindItemByIid(iid);
  if (!item || (item.userData && item.userData.collected)) return onlineRejectAction(a, fromUid, 'no-item');
  const pose = onlineGetRemotePose(fromUid);
  if (pose && item.position) {
    const dist = Math.hypot(item.position.x - pose.x, item.position.z - pose.z);
    if (dist > 4.5) return onlineRejectAction(a, fromUid, 'range');
  }
  ONLINE.claimedIids[iid] = fromUid;
  onlineHostPublishLootRemove(item, fromUid);
  onlineRemoveWorldItem(item);
}
function onlineHandleDropAction(a, fromUid) {
  if (!ONLINE.isHost || !onlineLootSync()) return;
  const d = a && a.d;
  if (!d || !d.id) return onlineRejectAction(a, fromUid, 'no-id');
  if (!onlineAllowRate('lootRate', fromUid, ONLINE_CONFIG.lootMaxPerSec || 4)) {
    return onlineRejectAction(a, fromUid, 'rate');
  }
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(z)) return onlineRejectAction(a, fromUid, 'pos');
  const pose = onlineGetRemotePose(fromUid);
  if (pose) {
    const dist = Math.hypot(x - pose.x, z - pose.z);
    if (dist > 5) return onlineRejectAction(a, fromUid, 'range');
  }
  const pos = new THREE.Vector3(x, isFinite(y) ? y : 0.4, z);
  onlineHostSpawnLootAt(String(d.id), pos, Number(d.amount) || 1);
}
function onlineApplyNodeEvent(ev) {
  if (!ev || !ev.nid) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  // Host already applied local harvest for own swings; still sync guest-driven hits.
  const node = onlineFindNodeByNid(ev.nid);
  if (node && !(ONLINE.isHost && mine)) {
    if (typeof ev.hp === 'number') node.health = Math.max(0, Number(ev.hp));
    if (ev.rm || node.health <= 0) onlineDepleteNodeVisual(node);
    else {
      try {
        const origin = node.position.clone();
        origin.y += 0.5;
        createHarvestEffect(origin);
      } catch (e) {}
    }
  }
  // Grant only to the actor guest (host granted locally on own harvest).
  if (mine && !ONLINE.isHost && ev.gained && ev.gained.res && typeof player !== 'undefined' && player && player.inventory) {
    const q = Math.max(1, Math.min(20, Number(ev.gained.q) || 1));
    try {
      const added = player.inventory.addResource(ev.gained.res, q);
      if (added > 0) {
        try { updateResourceHUD(); } catch (e) {}
        try { playSound('harvest'); } catch (e) {}
        try {
          showMessage('+' + added + ' ' + ((typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[ev.gained.res]) || ev.gained.res));
        } catch (e) {}
      }
    } catch (e) {}
  }
}
function onlineApplyLootEvent(ev) {
  if (!ev || !ev.iid) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  const iid = String(ev.iid);
  if (ONLINE.pendingLoot) delete ONLINE.pendingLoot[iid];
  if (ev.rm) {
    if (!ONLINE.claimedIids) ONLINE.claimedIids = {};
    ONLINE.claimedIids[iid] = ev.by || 1;
    const item = onlineFindItemByIid(iid);
    if (item) onlineRemoveWorldItem(item);
    // Bag grant only for the picker; host already picked locally.
    if (mine && !ONLINE.isHost) onlineGrantLootToLocal(ev);
    return;
  }
  // Spawn (drop / death loot): host already spawned if publisher.
  if (ONLINE.isHost && mine) return;
  if (onlineFindItemByIid(iid)) return;
  if (typeof placeWorldItem !== 'function') return;
  const key = ev.id || 'food';
  if (typeof ITEM_DEFINITIONS === 'undefined' || !ITEM_DEFINITIONS[key]) return;
  const pos = new THREE.Vector3(Number(ev.x) || 0, Number(ev.y) || 0.4, Number(ev.z) || 0);
  const model = placeWorldItem(key, pos);
  if (!model) return;
  model.iid = iid;
  try {
    model.userData.iid = iid;
    if (ev.amount != null) model.userData.amount = ev.amount;
  } catch (e) {}
}


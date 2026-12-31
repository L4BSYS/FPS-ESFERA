// js/23-world-container.js — Cofre/dispenser reutilizable (modos storage | dispenser).
var worldContainers = [];
var currentContainer = null;
var containerOpen = false;

function buildWorldContainerMesh(mode) {
  const isDisp = mode === 'dispenser';
  const lookId = isDisp ? 'dispenser' : 'chest';
  try {
    if (typeof meshWorldFromLook === 'function') {
      const lookG = meshWorldFromLook(lookId);
      if (lookG) {
        lookG.name = isDisp ? 'WorldDispenser' : 'WorldChest';
        return lookG;
      }
    }
    if (typeof meshPropFromLook === 'function') {
      const lookP = meshPropFromLook(lookId);
      if (lookP) {
        lookP.name = isDisp ? 'WorldDispenser' : 'WorldChest';
        return lookP;
      }
    }
  } catch (eLookCont) {}
  const g = new THREE.Group();

  // Fallback oleada 2: wood-prop / metal-prop / ok-green-world | skin.
  const bodyMat = isDisp
    ? materialFromToken('metal-prop', { roughness: 0.85, metalness: 0.35 })
    : materialFromToken('wood-prop', { roughness: 0.85, metalness: 0.08 });
  const trimMat = isDisp
    ? materialFromToken('metal-prop', { roughness: 0.7, metalness: 0.5 })
    : materialFromToken('wood-prop', { roughness: 0.7, metalness: 0.05 });
  const accent = isDisp
    ? materialFromToken('ok-green-world')
    : materialFromToken('skin', { roughness: 0.5, metalness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.75), bodyMat);
  body.position.y = 0.45;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.78), trimMat);
  lid.position.y = 0.92;
  lid.castShadow = true;
  g.add(lid);

  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.08), accent);
  latch.position.set(0, 0.7, 0.4);
  g.add(latch);

  if (isDisp) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.06), accent);
    slot.position.set(0, 0.5, 0.4);
    g.add(slot);
  }

  g.name = isDisp ? 'WorldDispenser' : 'WorldChest';
  return g;
}

function resolveContainerDef(id) {
  if (typeof ITEM_DEFINITIONS !== 'undefined') {
    if (ITEM_DEFINITIONS[id]) return ITEM_DEFINITIONS[id];
    for (const k in ITEM_DEFINITIONS) {
      if (ITEM_DEFINITIONS[k] && ITEM_DEFINITIONS[k].id === id) return ITEM_DEFINITIONS[k];
    }
  }
  if (id === 'wood' || id === 'stone' || id === 'metal') {
    return { id: id, name: (typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[id]) || id, type: 'resource' };
  }
  return { id: id, name: id, type: 'item' };
}

function containerItemLabel(entry) {
  if (!entry) return '—';
  const n = entry.name || entry.id || '?';
  const q = entry.quantity || entry.amount || 1;
  return q > 1 ? (n + ' ×' + q) : n;
}

// opts: { mode, x, z, y?, rotY?, slots?, stock?, cooldown?, label?, seed?, cid? }
function placeWorldContainer(opts) {
  opts = opts || {};
  const mode = opts.mode === 'dispenser' ? 'dispenser' : 'storage';
  const x = (typeof opts.x === 'number') ? opts.x : 0;
  const z = (typeof opts.z === 'number') ? opts.z : 0;
  const y = (typeof opts.y === 'number') ? opts.y : 0;
  const rotY = (typeof opts.rotY === 'number') ? opts.rotY : 0;
  const label = opts.label || (mode === 'dispenser' ? 'Dispenser' : 'Cofre');
  const slotCount = Math.max(1, Math.min(24, opts.slots || 12));

  const mesh = buildWorldContainerMesh(mode);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.isStatic = true;
  mesh.userData.solid = true;
  try {
    mesh.updateMatrixWorld(true);
    mesh.userData.worldBoundingBox = new THREE.Box3().setFromObject(mesh, true);
  } catch (e) {}
  if (mesh.userData.collideMesh && typeof collidableObjects !== 'undefined') {
    try {
      mesh.userData.collideMesh.updateMatrixWorld(true);
      mesh.userData.collideMesh.userData.worldBoundingBox =
        new THREE.Box3().setFromObject(mesh.userData.collideMesh);
      mesh.userData.collideMesh.userData.solid = true;
      mesh.userData.collideMesh.isStatic = true;
    } catch (eColW) {}
  }

  let cid = opts.cid || null;
  if (!cid && typeof makeContainerId === 'function') {
    try { cid = makeContainerId(x, y, z, mode); } catch (e) { cid = null; }
  }

  const ref = {
    mode: mode,
    label: label,
    cid: cid,
    mesh: mesh,
    pos: new THREE.Vector3(x, y, z),
    slots: [],
    stock: null,
    cooldown: (typeof opts.cooldown === 'number') ? opts.cooldown : 1.25,
    takeAmount: Math.max(1, (typeof opts.takeAmount === 'number') ? opts.takeAmount : 1),
    lastTakeAt: 0
  };
  try { mesh.userData.cid = cid; } catch (e) {}

  if (mode === 'storage') {
    for (let i = 0; i < slotCount; i++) ref.slots.push(null);
    if (Array.isArray(opts.seed)) {
      opts.seed.forEach(function (s, i) {
        if (i >= ref.slots.length || !s) return;
        ref.slots[i] = Object.assign({}, s);
      });
    }
  } else {
    const sid = (opts.stock && opts.stock.id) || 'pistol_ammo';
    const def = resolveContainerDef(sid);
    ref.stock = {
      id: sid,
      name: (opts.stock && opts.stock.name) || def.name || sid,
      type: def.type || 'ammo',
      ammoType: def.ammoType || (sid.indexOf('ammo') >= 0 ? 'pistol' : undefined),
      amount: (opts.stock && typeof opts.stock.amount === 'number') ? opts.stock.amount : 24,
      healAmount: def.healAmount
    };
  }

  mesh.userData.containerRef = ref;
  mesh.userData.isWorldContainer = true;
  scene.add(mesh);
  if (typeof collidableObjects !== 'undefined') {
    const col = mesh.userData.collideMesh || mesh;
    if (collidableObjects.indexOf(col) === -1) collidableObjects.push(col);
  }
  worldContainers.push(ref);
  return ref;
}

function clearWorldContainers() {
  [...worldContainers].forEach(function (c) {
    try {
      scene.remove(c.mesh);
      const i = collidableObjects.indexOf(c.mesh);
      if (i > -1) collidableObjects.splice(i, 1);
      c.mesh.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
          else o.material.dispose();
        }
      });
    } catch (e) {}
  });
  worldContainers.length = 0;
  if (containerOpen) try { toggleContainer(false); } catch (e) {}
}

function setContainerStatus(msg) {
  const el = document.getElementById('containerMsg');
  if (el) el.textContent = msg || '';
}

var containerSelected = null;
var containerMoveQty = 0;

function containerSlotEl(area, idx, item, ref) {
  return makeItemSlot(item, {
    surface: 'container',
    area: area,
    idx: idx,
    selected: !!(containerSelected && containerSelected.area === area && containerSelected.idx === idx),
    emptyIcon: '·',
    emptyTitle: area === 'chest' ? 'Espacio libre del cofre' : (area === 'belt' ? 'Casillero del cinturón' : 'Espacio libre de la mochila'),
    keyLabel: area === 'belt' ? String(idx + 1) : ''
  });
}

function containerSelectedItem(ref) {
  if (!containerSelected) return null;
  if (containerSelected.area === 'chest') return (ref && ref.slots) ? (ref.slots[containerSelected.idx] || null) : null;
  const inv = getPlayerInv();
  return inv ? inv.itemAt(containerSelected.area, containerSelected.idx) : null;
}

function renderContainerDetail(ref) {
  const detail = document.getElementById('containerDetail');
  const actions = document.getElementById('containerActions');
  if (!detail || !actions) return;
  detail.innerHTML = '';
  actions.innerHTML = '';
  const item = containerSelectedItem(ref);
  if (!item) {
    detail.innerHTML = '<b>Seleccioná un objeto</b><br>' +
      'Clic para elegir; doble clic para mover entre cofre, cinturón y mochila. ' +
      'También podés arrastrar de un lado al otro.';
    return;
  }
  const sel = containerSelected;
  const title = document.createElement('div');
  title.className = 'inv-detail-title';
  title.textContent = itemIcon(item) + ' ' + item.name + ((item.quantity || 1) > 1 ? ' ×' + item.quantity : '');
  detail.appendChild(title);
  const meta = document.createElement('div');
  meta.className = 'inv-detail-meta';
  meta.textContent = invTypeLabel(item) + (sel.area === 'chest' ? ' · cofre' : (sel.area === 'belt' ? ' · cinturón ' + (sel.idx + 1) : ' · mochila'));
  detail.appendChild(meta);
  const desc = document.createElement('div');
  desc.className = 'inv-detail-desc';
  desc.textContent = invItemDesc(item, getPlayerInv());
  detail.appendChild(desc);

  var qtyAll = item.quantity || item.amount || 1;
  var canQty = qtyAll > 1 &&
    (item.type === 'resource' || item.type === 'ammo' || item.stackable);
  if (canQty) {
    if (!containerMoveQty || containerMoveQty > qtyAll) containerMoveQty = qtyAll;
    var qRow = document.createElement('div');
    qRow.style.cssText = 'margin:8px 0 2px;display:block;';
    qRow.innerHTML = '<label>Cantidad <span id="containerQtyVal">' + containerMoveQty + '</span> / ' + qtyAll + '</label>';
    var slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '1';
    slider.max = String(qtyAll);
    slider.value = String(containerMoveQty);
    slider.style.width = '100%';
    slider.id = 'containerQtySlider';
    slider.addEventListener('input', function () {
      containerMoveQty = Number(slider.value) || 1;
      var lbl = document.getElementById('containerQtyVal');
      if (lbl) lbl.textContent = String(containerMoveQty);
      document.querySelectorAll('[data-qty-label]').forEach(function (b) {
        b.textContent = (b.getAttribute('data-qty-label') || '')
          .replace('{q}', String(containerMoveQty));
      });
    });
    qRow.appendChild(slider);
    detail.appendChild(qRow);
  } else {
    containerMoveQty = qtyAll;
  }
  function containerQtyNow() {
    return Math.max(1, Math.min(qtyAll, containerMoveQty || qtyAll));
  }

  if (sel.area === 'chest') {
    var wBtn = invDetailBtn('Pasar a la mochila × {q}', 'rg-btn-primary', () => {
      containerWithdrawSlot(sel.idx, containerQtyNow());
      containerSelected = null;
      refreshContainerModal();
    });
    wBtn.setAttribute('data-qty-label', 'Pasar a la mochila × {q}');
    wBtn.textContent = wBtn.textContent.replace('{q}', String(containerQtyNow()));
    actions.appendChild(wBtn);
    return;
  }

  const inv = getPlayerInv();
  if (item.toolType || item.type === 'weapon') {
    if (inv && inv.equippedItem === item) {
      actions.appendChild(invDetailBtn('Desequipar', '', () => {
        inv.unequipItem();
        try { player.currentTool = TOOLS.HANDS; player.updateToolHUD(); } catch (e) {}
        renderContainerDetail(ref);
      }));
    } else {
      actions.appendChild(invDetailBtn('Equipar', 'rg-btn-primary', () => {
        if (inv) inv.equipItem(item);
        try { player.updateToolHUD(); updateActionButton(); } catch (e) {}
        renderContainerDetail(ref);
      }));
    }
  } else if (item.type === 'consumable' && item.healAmount > 0) {
    actions.appendChild(invDetailBtn('Usar', 'rg-btn-primary', () => {
      if (inv) inv.useItem(item);
      try { if (typeof directorOnFoodLesson === 'function') directorOnFoodLesson(); } catch (e) {}
      renderContainerDetail(ref);
    }));
  } else if (item.type === 'ammo') {
    actions.appendChild(invDetailBtn('Recargar arma', 'rg-btn-primary', () => {
      if (inv && inv.equippedItem && inv.equippedItem.ammoType) inv.reloadWeapon();
      else setContainerStatus('Equipá un arma para recargar');
      renderContainerDetail(ref);
    }));
  }
  const equipped = !!(inv && inv.equippedItem === item);
  var dBtn = invDetailBtn('Guardar en cofre × {q}', 'rg-btn-primary', () => {
    if (equipped) { setContainerStatus('Desequipá el ítem antes de guardarlo'); return; }
    containerDepositInv(sel.area, sel.idx, containerQtyNow());
    containerSelected = null;
    refreshContainerModal();
  });
  dBtn.setAttribute('data-qty-label', 'Guardar en cofre × {q}');
  dBtn.textContent = dBtn.textContent.replace('{q}', String(containerQtyNow()));
  actions.appendChild(dBtn);
  if (invCanDrop(item)) {
    actions.appendChild(invDetailBtn('Soltar', 'rg-btn-warn', () => {
      invDropSlot(sel.area, sel.idx);
      containerSelected = null;
      refreshContainerModal();
    }));
  }
}

function refreshContainerModal() {
  const ref = currentContainer;
  const body = document.getElementById('containerBody');
  const title = document.getElementById('containerTitle');
  if (!ref || !body) return;
  if (title) {
    var tIco = identityGlyph(ref.mode === 'dispenser' ? 'dispenser' : 'chest',
      ref.mode === 'dispenser' ? '🏭' : '🧰');
    title.textContent = tIco + ' ' + (ref.label || 'Contenedor');
  }
  if (containerSelected && !containerSelectedItem(ref)) containerSelected = null;

  const inv = getPlayerInv();
  body.innerHTML = '';

  // ---- Izquierda: cinturón + mochila (misma plantilla que mochila/mesa) ----
  const left = document.createElement('section');
  left.className = 'rg-inv-left';
  if (inv) {
    const beltLabel = document.createElement('div');
    beltLabel.className = 'rg-inv-label';
    beltLabel.innerHTML = 'CINTURÓN <span>teclas 1-5 · almacenamiento rápido</span>';
    left.appendChild(beltLabel);
    const belt = document.createElement('div');
    belt.className = 'rg-item-grid rg-belt-grid';
    for (let i = 0; i < inv.quickSlots.length; i++) belt.appendChild(containerSlotEl('belt', i, inv.quickSlots[i], ref));
    left.appendChild(belt);
    const bagLabel = document.createElement('div');
    bagLabel.className = 'rg-inv-label';
    bagLabel.innerHTML = 'MOCHILA <span>' + inv.usedBagSlots + '/' + inv.capacity + '</span>';
    left.appendChild(bagLabel);
    const bag = document.createElement('div');
    bag.className = 'rg-item-grid';
    for (let i = 0; i < inv.capacity; i++) bag.appendChild(containerSlotEl('bag', i, inv.slots[i], ref));
    left.appendChild(bag);
  }
  body.appendChild(left);

  // ---- Derecha: detalle (descripción + slider) y contenido de la caja ----
  const side = document.createElement('section');
  side.className = 'rg-inv-right';
  side.style.cssText = 'overflow-y:auto;padding-right:4px;';
  const detail = document.createElement('div');
  detail.id = 'containerDetail';
  detail.className = 'rg-inv-detail';
  side.appendChild(detail);
  const actions = document.createElement('div');
  actions.id = 'containerActions';
  actions.className = 'rg-item-actions';
  side.appendChild(actions);

  if (ref.mode === 'dispenser') {
    const dispLabel = document.createElement('div');
    dispLabel.className = 'rg-inv-label';
    dispLabel.innerHTML = 'DISPENSER <span>saca de a ' + Math.max(1, ref.takeAmount || 1) + '</span>';
    side.appendChild(dispLabel);
    const box = document.createElement('div');
    box.className = 'rg-inv-detail';
    const s = ref.stock || { name: 'Balas', amount: 0 };
    const stock = s.amount || 0;
    const now = performance.now() / 1000;
    const wait = Math.max(0, (ref.lastTakeAt + ref.cooldown) - now);
    const h = document.createElement('div');
    h.className = 'inv-detail-title';
    h.textContent = identityGlyph('pistolAmmo', '📦') + ' ' + (s.name || 'Balas');
    box.appendChild(h);
    const d = document.createElement('div');
    d.className = 'inv-detail-desc';
    d.textContent = 'Stock: ' + stock + ' balas.\nTomá ' + Math.max(1, ref.takeAmount || 1) + ' por vez; con una mesa asociada podés producir lotes usando el almacén.';
    box.appendChild(d);

    const takeBtn = document.createElement('button');
    takeBtn.className = 'rg-btn rg-btn-primary';
    takeBtn.disabled = stock <= 0 || wait > 0.05;
    takeBtn.textContent = stock <= 0 ? 'Vacío' : (wait > 0.05 ? ('Esperá ' + wait.toFixed(1) + 's') : ('Tomar ' + Math.max(1, ref.takeAmount || 1)));
    takeBtn.addEventListener('click', () => containerDispenseOne());
    box.appendChild(takeBtn);

    const linked = (typeof containerLinkedBench === 'function') ? containerLinkedBench(ref) : null;
    if (linked && typeof benchStorageTotals === 'function') {
      const totals = benchStorageTotals(linked);
      const cost = (typeof BENCH_AMMO_COST !== 'undefined') ? BENCH_AMMO_COST : { metal: 2, wood: 1 };
      const batch = (typeof BENCH_AMMO_BATCH !== 'undefined') ? BENCH_AMMO_BATCH : 12;
      const can = Object.keys(cost).every(k => (totals[k] || 0) >= cost[k]);
      const link = document.createElement('div');
      link.className = 'rg-hint';
      link.style.margin = '8px 0 4px';
      link.textContent = 'Mesa asociada · almacén: ' + identityResLine(totals);
      box.appendChild(link);
      const prodBtn = document.createElement('button');
      prodBtn.className = 'rg-btn rg-btn-small rg-btn-primary';
      prodBtn.disabled = !can;
      prodBtn.textContent = 'Producir ' + batch + ' balas (' + cost.metal + ' metal + ' + cost.wood + ' madera)';
      prodBtn.addEventListener('click', () => containerProduceAmmo());
      box.appendChild(prodBtn);
    } else {
      const hint = document.createElement('div');
      hint.className = 'rg-hint';
      hint.textContent = 'Colocá este dispenser dentro del área de una mesa para producir munición con recursos del almacén.';
      box.appendChild(hint);
    }
    side.appendChild(box);
  } else {
    const chestLabel = document.createElement('div');
    chestLabel.className = 'rg-inv-label';
    chestLabel.innerHTML = 'COFRE <span>' + ref.slots.length + ' espacios</span>';
    side.appendChild(chestLabel);
    const grid = document.createElement('div');
    grid.className = 'rg-item-grid';
    ref.slots.forEach((slot, idx) => grid.appendChild(containerSlotEl('chest', idx, slot, ref)));
    side.appendChild(grid);
  }
  body.appendChild(side);

  renderContainerDetail(ref);
  document.querySelectorAll('#containerBody .inv-slot[data-surface="container"]').forEach((el) => {
    const area = el.dataset.area;
    const idx = parseInt(el.dataset.idx, 10);
    el.addEventListener('click', () => {
      containerSelected = { area: area, idx: idx };
      containerMoveQty = 0;
      refreshContainerModal();
    });
    el.addEventListener('dblclick', () => {
      if (area === 'chest') containerWithdrawSlot(idx);
      else containerDepositInv(area, idx);
      containerSelected = null;
      refreshContainerModal();
    });
  });
  try { renderMaterialChips(document.getElementById('containerFoot')); } catch (e) {}
  const hint = document.getElementById('containerHint');
  if (hint) hint.textContent = ref.mode === 'dispenser'
    ? 'Clic para seleccionar · doble clic mueve objetos · el stock de balas se toma con los botones'
    : 'Clic para seleccionar · doble clic para mover · arrastrá entre cofre, cinturón y mochila';
}

// --- Mover/ordenar dentro del cofre y arrastrar entre cofre e inventario ---
function containerMoveSlot(from, to) {
  const ref = currentContainer;
  if (!ref || ref.mode !== 'storage' || !ref.slots) return;
  if (from === to) return;
  // PR7: guest no reordena el cofre canónico (usá sacar/guardar).
  try {
    if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
        typeof ONLINE !== 'undefined' && !ONLINE.isHost) {
      setContainerStatus('En coop: sacá y volvé a guardar para mover ítems');
      return;
    }
  } catch (e) {}
  const a = ref.slots[from];
  if (!a) return;
  const b = ref.slots[to];
  const same = b && a.id === b.id && a.type === b.type && (a.ammoType || null) === (b.ammoType || null);
  if (same) {
    const max = a.type === 'resource' ? 200 : ((typeof INV_AMMO_STACK !== 'undefined' && INV_AMMO_STACK[a.ammoType]) || 200);
    const space = Math.max(0, max - (b.quantity || 0));
    const take = Math.min(space, a.quantity || 1);
    if (take > 0) {
      b.quantity = (b.quantity || 0) + take;
      a.quantity = (a.quantity || 0) - take;
      if ((a.quantity || 0) <= 0) ref.slots[from] = null;
    }
  } else {
    ref.slots[to] = a;
    ref.slots[from] = b || null;
  }
  refreshContainerModal();
}

function containerSlotUnder(x, y) {
  const els = document.querySelectorAll('#containerBody .inv-slot[data-surface="container"]');
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
      return { area: el.dataset.area, idx: parseInt(el.dataset.idx, 10) };
    }
  }
  return null;
}

var _containerDrag = null;
document.addEventListener('pointerdown', (e) => {
  if (!containerOpen) return;
  if (e.target && e.target.closest && e.target.closest('button')) return;
  const el = e.target && e.target.closest ? e.target.closest('#containerBody .inv-slot[data-surface="container"]') : null;
  if (!el) return;
  const area = el.dataset.area;
  const idx = parseInt(el.dataset.idx, 10);
  const ref = currentContainer;
  const item = area === 'chest' ? (ref && ref.slots ? ref.slots[idx] : null) : (getPlayerInv() ? getPlayerInv().itemAt(area, idx) : null);
  if (!item) return;
  containerSelected = { area: area, idx: idx };
  e.preventDefault();
  _containerDrag = { area: area, idx: idx, item: item, x: e.clientX, y: e.clientY, moved: false };
});
document.addEventListener('pointermove', (e) => {
  if (!_containerDrag) return;
  if (Math.abs(e.clientX - _containerDrag.x) + Math.abs(e.clientY - _containerDrag.y) > 6) {
    _containerDrag.moved = true;
    try { invDragGhost(_containerDrag.item, e.clientX, e.clientY); } catch (err) {}
  }
});
document.addEventListener('pointerup', (e) => {
  if (!_containerDrag) return;
  const drag = _containerDrag;
  _containerDrag = null;
  const g = document.getElementById('invDragGhost');
  if (g) g.remove();
  if (!drag.moved) return;
  const target = containerSlotUnder(e.clientX, e.clientY);
  const inv = getPlayerInv();
  if (target) {
    if (drag.area === 'chest' && target.area === 'chest') {
      containerMoveSlot(drag.idx, target.idx);
    } else if (drag.area !== 'chest' && target.area === 'chest') {
      containerDepositInv(drag.area, drag.idx);
    } else if (drag.area === 'chest' && target.area !== 'chest') {
      containerWithdrawSlot(drag.idx);
    } else if (inv && drag.area !== 'chest' && target.area !== 'chest') {
      inv.moveItem(drag.area, drag.idx, target.area, target.idx);
    }
  }
  containerSelected = target;
  refreshContainerModal();
});
document.addEventListener('pointercancel', () => {
  if (!_containerDrag) return;
  _containerDrag = null;
  const g = document.getElementById('invDragGhost');
  if (g) g.remove();
  refreshContainerModal();
});


function findFreeOrStackSlot(ref, entry) {
  if (!ref || !entry) return -1;
  for (let i = 0; i < ref.slots.length; i++) {
    const s = ref.slots[i];
    if (s && s.id === entry.id && s.type === entry.type &&
        (s.ammoType || null) === (entry.ammoType || null)) {
      return i;
    }
  }
  for (let j = 0; j < ref.slots.length; j++) {
    if (!ref.slots[j]) return j;
  }
  return -1;
}

function containerDepositInv(area, idx, qty) {
  const ref = currentContainer;
  const inv = player && player.inventory;
  if (!ref || ref.mode !== 'storage' || !inv) return;
  const item = (typeof inv.itemAt === 'function') ? inv.itemAt(area, idx) : inv.items[idx];
  if (!item) return;
  if (inv.equippedItem === item) {
    setContainerStatus('Desequipá el ítem antes de guardarlo');
    return;
  }
  const entry = {
    id: item.id,
    name: item.name,
    type: item.type,
    quantity: item.stackable
      ? Math.max(1, Math.min(item.quantity || 1, Math.floor(Number(qty) || (item.quantity || 1))))
      : 1,
    toolType: item.toolType,
    ammoType: item.ammoType,
    magazineSize: item.magazineSize,
    healAmount: item.healAmount,
    damageAmount: item.damageAmount,
    efficiency: item.efficiency,
    stackable: !!item.stackable
  };
  const guestChest = (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
      typeof ONLINE !== 'undefined' && !ONLINE.isHost);
  if (guestChest) {
    if (!ref.cid) { setContainerStatus('Cofre sin id de red'); return; }
    inv.removeItem(item, entry.quantity);
    try { playSound('pickup'); } catch (e) {}
    setContainerStatus('Guardando…');
    try { inv.updateInventoryUI(); inv.updateQuickSlotUI(); } catch (e) {}
    try {
      onlineSendChestIntent({
        cid: ref.cid, op: 'put', id: entry.id, q: entry.quantity
      });
    } catch (e) {}
    refreshContainerModal();
    return;
  }
  const slot = findFreeOrStackSlot(ref, entry);
  if (slot < 0) { setContainerStatus('Cofre lleno'); return; }
  if (ref.slots[slot] && ref.slots[slot].id === entry.id) {
    ref.slots[slot].quantity = (ref.slots[slot].quantity || 1) + entry.quantity;
  } else {
    ref.slots[slot] = entry;
  }
  inv.removeItem(item, entry.quantity);
  try { playSound('pickup'); } catch (e) {}
  setContainerStatus('Guardado: ' + entry.name);
  refreshContainerModal();
  try { inv.updateInventoryUI(); inv.updateQuickSlotUI(); } catch (e) {}
  try {
    if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
        typeof ONLINE !== 'undefined' && ONLINE.isHost && ref.cid) {
      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
      onlinePublishChestEvent({
        cid: ref.cid, op: 'put', slot: slot, id: entry.id,
        q: ref.slots[slot].quantity || entry.quantity, by: me ? me.uid : null
      });
    }
  } catch (e) {}
}

function containerDepositResource(resId) {
  const ref = currentContainer;
  const inv = player && player.inventory;
  if (!ref || ref.mode !== 'storage' || !inv) return;
  if ((inv.countResource ? inv.countResource(resId) : (inv.resources[resId] || 0)) < 1) return;
  const entry = {
    id: resId,
    name: (typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[resId]) || resId,
    type: 'resource',
    quantity: 1,
    stackable: true
  };
  const guestChest = (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
      typeof ONLINE !== 'undefined' && !ONLINE.isHost);
  if (guestChest) {
    if (!ref.cid) return;
    inv.removeResource(resId, 1);
    try { updateResourceHUD(); playSound('pickup'); } catch (e) {}
    setContainerStatus('Guardando…');
    try { onlineSendChestIntent({ cid: ref.cid, op: 'put', id: resId, q: 1 }); } catch (e) {}
    refreshContainerModal();
    return;
  }
  const slot = findFreeOrStackSlot(ref, entry);
  if (slot < 0) { setContainerStatus('Cofre lleno'); return; }
  inv.removeResource(resId, 1);
  if (ref.slots[slot] && ref.slots[slot].id === resId) {
    ref.slots[slot].quantity = (ref.slots[slot].quantity || 1) + 1;
  } else {
    ref.slots[slot] = entry;
  }
  try { updateResourceHUD(); playSound('pickup'); } catch (e) {}
  setContainerStatus('Guardado: ' + entry.name);
  refreshContainerModal();
  try {
    if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
        typeof ONLINE !== 'undefined' && ONLINE.isHost && ref.cid) {
      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
      onlinePublishChestEvent({
        cid: ref.cid, op: 'put', slot: slot, id: resId,
        q: ref.slots[slot].quantity || 1, by: me ? me.uid : null
      });
    }
  } catch (e) {}
}

function containerDepositAmmo(ammoType) {
  const ref = currentContainer;
  const inv = player && player.inventory;
  if (!ref || ref.mode !== 'storage' || !inv) return;
  const have = (inv.countAmmo ? inv.countAmmo(ammoType) : (inv.ammo[ammoType] || 0));
  if (have <= 0) return;
  const want = Math.min(5, have);
  const entry = {
    id: ammoType + '_ammo',
    name: 'Balas ' + ammoType,
    type: 'ammo',
    ammoType: ammoType,
    quantity: want,
    amount: want,
    stackable: true
  };
  const guestChest = (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
      typeof ONLINE !== 'undefined' && !ONLINE.isHost);
  if (guestChest) {
    if (!ref.cid) return;
    const take = inv.removeAmmo(ammoType, want);
    if (take <= 0) return;
    try { inv.updateAmmoUI(); playSound('ammo-pickup'); } catch (e) {}
    setContainerStatus('Guardando…');
    try {
      onlineSendChestIntent({ cid: ref.cid, op: 'put', id: entry.id, q: take });
    } catch (e) {}
    refreshContainerModal();
    return;
  }
  const slot = findFreeOrStackSlot(ref, entry);
  if (slot < 0) { setContainerStatus('Cofre lleno'); return; }
  const take = inv.removeAmmo(ammoType, want);
  if (take <= 0) return;
  if (ref.slots[slot] && ref.slots[slot].ammoType === ammoType && ref.slots[slot].type === 'ammo') {
    ref.slots[slot].quantity = (ref.slots[slot].quantity || 0) + take;
    ref.slots[slot].amount = ref.slots[slot].quantity;
  } else {
    ref.slots[slot] = entry;
  }
  try { inv.updateAmmoUI(); playSound('ammo-pickup'); } catch (e) {}
  setContainerStatus('Guardadas ' + take + ' balas');
  refreshContainerModal();
  try {
    if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
        typeof ONLINE !== 'undefined' && ONLINE.isHost && ref.cid) {
      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
      onlinePublishChestEvent({
        cid: ref.cid, op: 'put', slot: slot, id: entry.id,
        q: ref.slots[slot].quantity || take, by: me ? me.uid : null
      });
    }
  } catch (e) {}
}

function containerWithdrawSlot(idx, wantQty) {
  const ref = currentContainer;
  const inv = player && player.inventory;
  if (!ref || ref.mode !== 'storage' || !inv) return;
  const slot = ref.slots[idx];
  if (!slot) return;

  const guestChest = (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
      typeof ONLINE !== 'undefined' && !ONLINE.isHost);
  if (guestChest) {
    if (!ref.cid) return;
    setContainerStatus('Sacando…');
    try {
      onlineSendChestIntent({
        cid: ref.cid, op: 'take', slot: idx, id: slot.id,
        q: wantQty != null ? Math.max(1, Math.min(slot.quantity || 1, Math.floor(Number(wantQty) || 1))) : (slot.quantity || 1)
      });
    } catch (e) {}
    return;
  }

  function publishHostTake(id, moved, left) {
    try {
      if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
          typeof ONLINE !== 'undefined' && ONLINE.isHost && ref.cid) {
        const me = (typeof onlineUser === 'function') ? onlineUser() : null;
        onlinePublishChestEvent({
          cid: ref.cid, op: 'take', slot: idx, id: id, q: moved,
          amount: Math.max(0, left), by: me ? me.uid : null
        });
      }
    } catch (e) {}
  }

  const haveAll = slot.quantity || slot.amount || 1;
  const want = wantQty != null
    ? Math.max(1, Math.min(haveAll, Math.floor(Number(wantQty) || haveAll)))
    : haveAll;
  if (slot.type === 'resource') {
    const moved = inv.addResource(slot.id, want);
    if (moved <= 0) { setContainerStatus('Mochila llena'); return; }
    slot.quantity = (slot.quantity || 1) - moved;
    const left = slot.quantity;
    if (slot.quantity <= 0) ref.slots[idx] = null;
    try { updateResourceHUD(); playSound('pickup'); } catch (e) {}
    setContainerStatus('Sacaste ' + moved + ' ' + slot.name);
    refreshContainerModal();
    publishHostTake(slot.id || 'wood', moved, left);
    return;
  }

  if (slot.type === 'ammo') {
    const amt = want;
    const moved = inv.addAmmoAmount ? inv.addAmmoAmount(slot.ammoType || 'pistol', amt) : (inv.addAmmo(slot.ammoType || 'pistol', amt) ? amt : 0);
    if (moved <= 0) { setContainerStatus('Mochila llena'); return; }
    slot.quantity = amt - moved;
    slot.amount = slot.quantity;
    const left = slot.quantity;
    const id = slot.id;
    if (slot.quantity <= 0) ref.slots[idx] = null;
    setContainerStatus('Sacaste munición ×' + moved);
    refreshContainerModal();
    publishHostTake(id, moved, left);
    return;
  }

  // item / tool / consumable / weapon
  const def = (typeof ITEM_DEFINITIONS !== 'undefined' && ITEM_DEFINITIONS[slot.id]) || null;
  const entry = Object.assign({}, def || {}, {
    id: slot.id,
    name: slot.name,
    type: slot.type,
    quantity: want,
    toolType: slot.toolType,
    ammoType: slot.ammoType,
    magazineSize: slot.magazineSize,
    healAmount: slot.healAmount,
    damageAmount: slot.damageAmount,
    efficiency: slot.efficiency,
    stackable: slot.stackable
  });
  try {
    if (def && def.createModel && (entry.type === 'weapon' || entry.type === 'tool')) {
      entry.model = def.createModel();
    }
  } catch (e) {}
  const qty = Math.max(1, Math.floor(entry.quantity || 1));
  let moved = 0;
  if (entry.stackable && qty > 1) {
    // Alta de a una: si la mochila se llena a mitad de camino no duplicamos.
    for (let k = 0; k < qty; k++) {
      if (!inv.addItem(Object.assign({}, entry, { quantity: 1 }))) break;
      moved++;
    }
  } else if (inv.addItem(entry)) {
    moved = qty;
  }
  if (moved <= 0) {
    setContainerStatus('Mochila llena');
    return;
  }
  let left = 0;
  if (entry.stackable) {
    slot.quantity = qty - moved;
    left = slot.quantity;
    if (slot.quantity <= 0) ref.slots[idx] = null;
  } else {
    ref.slots[idx] = null;
    left = 0;
  }
  try { playSound('pickup'); } catch (e) {}
  setContainerStatus('Sacaste ' + entry.name + (moved > 1 ? ' ×' + moved : ''));
  refreshContainerModal();
  try { inv.updateInventoryUI(); inv.updateQuickSlotUI(); } catch (e) {}
  publishHostTake(entry.id, moved, left);
}
function containerDispenseOne() {
  const ref = currentContainer;
  if (!ref || ref.mode !== 'dispenser' || !ref.stock) return;
  const now = performance.now() / 1000;
  if (now < ref.lastTakeAt + ref.cooldown) {
    setContainerStatus('Cooldown…');
    refreshContainerModal();
    return;
  }
  if ((ref.stock.amount || 0) <= 0) {
    setContainerStatus('Vacío');
    refreshContainerModal();
    return;
  }
  const takeN = Math.max(1, Math.min(ref.takeAmount || 1, ref.stock.amount || 1));
  const guestChest = (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
      typeof ONLINE !== 'undefined' && !ONLINE.isHost);
  if (guestChest) {
    if (!ref.cid) return;
    ref.lastTakeAt = now;
    setContainerStatus('Tomando…');
    try {
      onlineSendChestIntent({
        cid: ref.cid, op: 'take', id: ref.stock.id || 'pistol_ammo', q: takeN
      });
    } catch (e) {}
    return;
  }
  const inv = player && player.inventory;
  if (!inv) return;
  const s = ref.stock;
  let ok = false;
  let given = takeN;
  if (s.type === 'ammo' || s.ammoType) {
    // Prefer addAmmoAmount so we only debit what actually fit (stack/bag limits)
    if (typeof inv.addAmmoAmount === 'function') {
      given = inv.addAmmoAmount(s.ammoType || 'pistol', takeN) || 0;
      ok = given > 0;
    } else {
      ok = inv.addAmmo(s.ammoType || 'pistol', takeN);
      given = ok ? takeN : 0;
    }
  } else if (s.type === 'consumable' || s.healAmount || s.id === 'food' || s.id === 'toxin') {
    const def = resolveContainerDef(s.id);
    const entry = Object.assign({}, def, { quantity: takeN });
    try { if (def.createModel) entry.model = def.createModel(); } catch (e) {}
    ok = inv.addItem(entry);
  } else if (s.type === 'resource') {
    given = inv.addResource(s.id, takeN);
    ok = given > 0;
    try { updateResourceHUD(); } catch (e) {}
  } else {
    const def = resolveContainerDef(s.id);
    const entry = Object.assign({}, def, { quantity: takeN });
    try { if (def.createModel) entry.model = def.createModel(); } catch (e) {}
    ok = inv.addItem(entry);
  }
  if (!ok) {
    setContainerStatus('No pudiste recibir el ítem (mochila?)');
    return;
  }
  ref.stock.amount -= given;
  ref.lastTakeAt = now;
  try { playSound('pickup'); } catch (e) {}
  setContainerStatus('Tomaste ' + given + ' × ' + (s.name || s.id));
  refreshContainerModal();
  try {
    if (typeof onlineChestsSync === 'function' && onlineChestsSync() &&
        typeof ONLINE !== 'undefined' && ONLINE.isHost && ref.cid) {
      const me = (typeof onlineUser === 'function') ? onlineUser() : null;
      onlinePublishChestEvent({
        cid: ref.cid, op: 'take', id: s.id, q: given, amount: ref.stock.amount, by: me ? me.uid : null
      });
    }
  } catch (e) {}
  // Refrescar botón cuando termine el cooldown.
  try {
    setTimeout(function () {
      if (containerOpen && currentContainer === ref) refreshContainerModal();
    }, Math.ceil(ref.cooldown * 1000) + 30);
  } catch (e) {}
}

// Produce munición usando el almacén de la mesa asociada (mesa o cofres).
function containerProduceAmmo() {
  const ref = currentContainer;
  if (!ref || ref.mode !== 'dispenser' || !ref.stock) return;
  const linked = (typeof containerLinkedBench === 'function') ? containerLinkedBench(ref) : null;
  if (!linked) { setContainerStatus('Este dispenser no está en el área de una mesa'); return; }
  const cost = (typeof BENCH_AMMO_COST !== 'undefined') ? BENCH_AMMO_COST : { metal: 2, wood: 1 };
  const batch = (typeof BENCH_AMMO_BATCH !== 'undefined') ? BENCH_AMMO_BATCH : 12;
  // PR8: guest → craft intent; host consumes shared storage and syncs stock.
  try {
    if (typeof onlineCraftSync === 'function' && onlineCraftSync() &&
        typeof ONLINE !== 'undefined' && !ONLINE.isHost &&
        typeof onlineSendCraftAmmoIntent === 'function') {
      if (onlineSendCraftAmmoIntent(linked, ref.cid)) {
        setContainerStatus('Esperando al host para cargar el dispenser…');
        return;
      }
      setContainerStatus('No se pudo pedir el craft al host');
      return;
    }
    if (typeof onlineCraftSync === 'function' && onlineCraftSync() &&
        typeof ONLINE !== 'undefined' && ONLINE.isHost &&
        typeof onlineHostCraftConsume === 'function') {
      if (!onlineHostCraftConsume(linked, cost, ref)) {
        setContainerStatus('Faltan recursos en la mesa o en los cofres asociados');
        return;
      }
      setContainerStatus('Dispenser cargado: +' + batch + ' balas');
      try { playSound('ammo-pickup'); } catch (e) {}
      refreshContainerModal();
      return;
    }
  } catch (e) {}
  if (!benchConsumeBase(linked, cost)) {
    setContainerStatus('Faltan recursos en la mesa o en los cofres asociados');
    return;
  }
  ref.stock.amount = (ref.stock.amount || 0) + batch;
  setContainerStatus('Dispenser cargado: +' + batch + ' balas');
  try { playSound('ammo-pickup'); } catch (e) {}
  refreshContainerModal();
}

function bindContainerCloseBtn() {
  const btn = document.getElementById('containerCloseBtn');
  if (!btn || btn.dataset.closeBound) return;
  btn.dataset.closeBound = '1';
  // Cerrar ya en pointerdown (capture): si el pointer lock vuelve a
  // engancharse o un handler suprime el click, el botón igual responde.
  const closeNow = (e) => {
    if (typeof containerOpen !== 'undefined' && !containerOpen) return;
    e.stopPropagation();
    toggleContainer(false);
  };
  btn.addEventListener('pointerdown', closeNow, true);
  btn.addEventListener('click', closeNow);
}

function toggleContainer(open, ref) {
  const modal = document.getElementById('containerModal');
  if (!modal) return;
  bindContainerCloseBtn();
  if (open) {
    currentContainer = ref || currentContainer;
    if (!currentContainer) return;
    containerSelected = null;
    if (typeof invOpen !== 'undefined' && invOpen) toggleInventory();
    if (typeof benchOpen !== 'undefined' && benchOpen) toggleBench(false);
    if (typeof totemOpen !== 'undefined' && totemOpen && typeof toggleTotem === 'function') toggleTotem(false);
    if (typeof cartelOpen !== 'undefined' && cartelOpen && typeof toggleCartel === 'function') toggleCartel(false);
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen() &&
          !(LaGrietaDialog.isOwnedByLore && LaGrietaDialog.isOwnedByLore())) {
        LaGrietaDialog.close();
      }
    } catch (eDlg) {}
    if (typeof beginModalPause === 'function') beginModalPause();
    else {
      if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
      isGamePaused = true;
      try { document.exitPointerLock(); } catch (e) {}
    }
    setContainerStatus('');
    refreshContainerModal();
    modal.style.display = 'flex';
    containerOpen = true;
    openModal = 'container';
  } else {
    modal.style.display = 'none';
    containerOpen = false;
    currentContainer = null;
    containerSelected = null;
    if (typeof openModal !== 'undefined' && openModal === 'container') openModal = null;
    if ((typeof invOpen === 'undefined' || !invOpen) && (typeof benchOpen === 'undefined' || !benchOpen)) {
      isGamePaused = false;
      // Relock al frame siguiente: el gesto que cerró (mousedown/up/click)
      // no debe interactuar con el puntero recién capturado.
      setTimeout(() => {
        if (containerOpen || isGamePaused) return;
        if (typeof invOpen !== 'undefined' && invOpen) return;
        if (typeof benchOpen !== 'undefined' && benchOpen) return;
        try { lockPointer(); } catch (e) {}
      }, 0);
    }
  }
}

function tryOpenWorldContainer() {
  if (typeof player === 'undefined' || !player || !worldContainers.length) return false;
  const o = new THREE.Vector3(); camera.getWorldPosition(o);
  const d = camera.getWorldDirection(new THREE.Vector3());
  const ray = new THREE.Raycaster(o, d, 0.1, 3.4);
  const hits = ray.intersectObjects(worldContainers.map(function (c) { return c.mesh; }), true);
  for (let i = 0; i < hits.length; i++) {
    let p = hits[i].object, ref = null;
    while (p) {
      if (p.userData && p.userData.containerRef) { ref = p.userData.containerRef; break; }
      p = p.parent;
    }
    if (ref) {
      if (containerOpen && currentContainer === ref) toggleContainer(false);
      else toggleContainer(true, ref);
      return true;
    }
  }
  return false;
}

function containerLookPrompt() {
  if (typeof camera === 'undefined' || !camera || !worldContainers.length) return '';
  const o = new THREE.Vector3(); camera.getWorldPosition(o);
  const d = camera.getWorldDirection(new THREE.Vector3());
  const ray = new THREE.Raycaster(o, d, 0.1, 3.4);
  const hits = ray.intersectObjects(worldContainers.map(function (c) { return c.mesh; }), true);
  if (!hits.length) return '';
  let p = hits[0].object;
  while (p) {
    if (p.userData && p.userData.containerRef) {
      const ref = p.userData.containerRef;
      return ref.mode === 'dispenser' ? '[E] Usar dispenser' : '[E] Abrir cofre';
    }
    p = p.parent;
  }
  return '';
}

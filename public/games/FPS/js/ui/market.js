// js/ui/market.js — Mercados faccionales: monedas, trueque, ofertas y mejoras.
// Reutiliza la presentación e interacción de slots de la mochila (#invModal).
(function (global) {
  'use strict';

  var CURRENCY_META = {
    peronia: { key: 'peronia', name: 'Peronio', plural: 'Peronios', glyph: '₱', identityId: 'currency:peronia', colorToken: 'faction-red-ui', css: '#c53a27' },
    chetoslovakia: { key: 'chetoslovakia', name: 'Chetodólar', plural: 'Chetodólares', glyph: 'C$', identityId: 'currency:chetoslovakia', colorToken: 'faction-blue-ui', css: '#3b6fe0' },
    franjaDegrassa: { key: 'franjaDegrassa', name: 'Grasso', plural: 'Grassos', glyph: 'G$', identityId: 'currency:franjaDegrassa', colorToken: 'faction-yellow-ui', css: '#d3a928' }
  };

  // Catálogo de ofertas y precios de trueque por facción.
  // levelXp: umbral de experiencia acumulada para cada nivel de mercado.
  // sellPrices: cuánto paga el mercado por cada recurso que trae el jugador.
  var MARKET_DEFS = {
    peronia: {
      factionKey: 'peronia',
      name: 'Feria Peronia',
      capital: 'Conurbano Profundo',
      glyph: '🧺',
      levelNames: ['Feria de barrio', 'Feria popular', 'Feria grande'],
      levelXp: [0, 4, 12],
      sellPrices: { wood: 4, stone: 5, metal: 7 },
      offers: [
        { id: 'wood4', kind: 'resource', resource: 'wood', amount: 4, price: 22, unlockLevel: 1 },
        { id: 'stone4', kind: 'resource', resource: 'stone', amount: 4, price: 26, unlockLevel: 1 },
        { id: 'metal3', kind: 'resource', resource: 'metal', amount: 3, price: 30, unlockLevel: 1 },
        { id: 'torch', recipeId: 'torch', price: 18, unlockLevel: 1 },
        { id: 'dressing', recipeId: 'dressing', price: 14, unlockLevel: 1 },
        { id: 'hammer', recipeId: 'hammer', price: 42, unlockLevel: 1 },
        { id: 'axe', recipeId: 'axe', price: 68, unlockLevel: 2 },
        { id: 'pickaxe', recipeId: 'pickaxe', price: 92, unlockLevel: 2 },
        { id: 'ammo', recipeId: 'ammo', price: 30, unlockLevel: 2 },
        { id: 'backpack1', recipeId: 'backpack1', price: 85, unlockLevel: 2 },
        { id: 'pistol', recipeId: 'pistol', price: 175, unlockLevel: 3 },
        { id: 'backpack2', recipeId: 'backpack2', price: 165, unlockLevel: 3 },
        { id: 'backpack3', recipeId: 'backpack3', price: 260, unlockLevel: 3 }
      ]
    },
    chetoslovakia: {
      factionKey: 'chetoslovakia',
      name: 'Isla Chetos',
      capital: 'Cheto Hills',
      glyph: '🏧',
      levelNames: ['Boutique de barrio', 'Boutique premium', 'Isla de lujo'],
      levelXp: [0, 4, 12],
      sellPrices: { wood: 3, stone: 4, metal: 8 },
      offers: [
        { id: 'wood4', kind: 'resource', resource: 'wood', amount: 4, price: 30, unlockLevel: 1 },
        { id: 'stone4', kind: 'resource', resource: 'stone', amount: 4, price: 32, unlockLevel: 1 },
        { id: 'metal4', kind: 'resource', resource: 'metal', amount: 4, price: 34, unlockLevel: 1 },
        { id: 'torch', recipeId: 'torch', price: 22, unlockLevel: 1 },
        { id: 'dressing', recipeId: 'dressing', price: 18, unlockLevel: 1 },
        { id: 'ammo', recipeId: 'ammo', price: 24, unlockLevel: 1 },
        { id: 'backpack1', recipeId: 'backpack1', price: 75, unlockLevel: 1 },
        { id: 'hammer', recipeId: 'hammer', price: 50, unlockLevel: 2 },
        { id: 'axe', recipeId: 'axe', price: 72, unlockLevel: 2 },
        { id: 'pickaxe', recipeId: 'pickaxe', price: 98, unlockLevel: 2 },
        { id: 'pistol', recipeId: 'pistol', price: 150, unlockLevel: 2 },
        { id: 'backpack2', recipeId: 'backpack2', price: 150, unlockLevel: 2 },
        { id: 'backpack3', recipeId: 'backpack3', price: 235, unlockLevel: 3 }
      ]
    },
    franjaDegrassa: {
      factionKey: 'franjaDegrassa',
      name: 'Kiosco Franja',
      capital: 'Villa Esperanza',
      glyph: '🏪',
      levelNames: ['Kiosco de trueque', 'Kiosco del barrio', 'Kiosco grande'],
      levelXp: [0, 4, 12],
      sellPrices: { wood: 5, stone: 4, metal: 6 },
      offers: [
        { id: 'wood4', kind: 'resource', resource: 'wood', amount: 4, price: 24, unlockLevel: 1 },
        { id: 'stone4', kind: 'resource', resource: 'stone', amount: 4, price: 25, unlockLevel: 1 },
        { id: 'metal4', kind: 'resource', resource: 'metal', amount: 4, price: 30, unlockLevel: 1 },
        { id: 'torch', recipeId: 'torch', price: 16, unlockLevel: 1 },
        { id: 'dressing', recipeId: 'dressing', price: 12, unlockLevel: 1 },
        { id: 'hammer', recipeId: 'hammer', price: 40, unlockLevel: 1 },
        { id: 'axe', recipeId: 'axe', price: 58, unlockLevel: 2 },
        { id: 'pickaxe', recipeId: 'pickaxe', price: 84, unlockLevel: 2 },
        { id: 'ammo', recipeId: 'ammo', price: 28, unlockLevel: 2 },
        { id: 'backpack1', recipeId: 'backpack1', price: 80, unlockLevel: 2 },
        { id: 'pistol', recipeId: 'pistol', price: 170, unlockLevel: 3 },
        { id: 'backpack2', recipeId: 'backpack2', price: 155, unlockLevel: 3 },
        { id: 'backpack3', recipeId: 'backpack3', price: 245, unlockLevel: 3 }
      ]
    }
  };

  // —— Pandora mueve los precios regionales ——
  // La facción que predomina en la Feria de Pandora vende más caro (+0,5%
  // por tile, tope +50%) y compra con descuento (tope -20%) en todos los
  // mercados regionales de su moneda.
  var PANDORA_FACTIONS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
  function pandoraInfluence() {
    var counts = (typeof window !== 'undefined' && window.__lagrietaPlaceTiles &&
      window.__lagrietaPlaceTiles.pandora) || {};
    var leader = null;
    var lead = 0;
    var second = 0;
    PANDORA_FACTIONS.forEach(function (f) {
      var c = counts[f] || 0;
      if (c > lead) { second = lead; lead = c; leader = f; }
      else if (c > second) { second = c; }
    });
    return { counts: counts, leader: lead > 0 ? leader : null, leadTiles: lead, secondTiles: second };
  }
  function pandoraSellMult(marketKey) {
    var inf = pandoraInfluence();
    if (inf.leader !== marketKey) return 1;
    return 1 + Math.min(0.5, (inf.leadTiles / 16) * 0.5);
  }
  function pandoraBuyMult(marketKey) {
    var inf = pandoraInfluence();
    if (inf.leader !== marketKey) return 1;
    return 1 - Math.min(0.2, (inf.leadTiles / 16) * 0.2);
  }
  function effectiveSellPrice(def, key, rk) {
    var base = def && def.sellPrices ? def.sellPrices[rk] : 0;
    return base ? Math.max(1, Math.round(base * pandoraSellMult(key))) : 0;
  }

  global.marketOpen = false;
  var currentMarketFaction = null;
  var marketSelected = null;
  var marketStatusText = '';

  function playerInv() {
    try { if (typeof getPlayerInv === 'function') return getPlayerInv(); } catch (e) {}
    try { return (typeof player !== 'undefined' && player && player.inventory) ? player.inventory : null; } catch (e2) { return null; }
  }

  function normalizeFactionKey(value) {
    var k = String(value || '');
    if (MARKET_DEFS[k]) return k;
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.normalize) {
        var n = global.LaGrietaFactions.normalize(k);
        if (MARKET_DEFS[n]) return n;
      }
    } catch (e) {}
    var low = k.toLowerCase();
    if (low === 'franja' || low === 'yellow') return 'franjaDegrassa';
    if (low === 'chetos' || low === 'blue') return 'chetoslovakia';
    if (low === 'red') return 'peronia';
    return null;
  }

  function curGlyph(key) {
    var c = CURRENCY_META[key];
    if (!c) return '';
    return (typeof identityGlyph === 'function') ? identityGlyph(c.identityId, c.glyph) : (c.glyph || '');
  }

  function curName(key, plural) {
    var c = CURRENCY_META[key];
    if (!c) return key || '';
    return plural ? (c.plural || c.name) : c.name;
  }

  function curCss(key) {
    var c = CURRENCY_META[key];
    if (!c) return 'inherit';
    if (typeof identityColorCss === 'function') return identityColorCss(c.colorToken, c.css || '#ffffff');
    return c.css || '#ffffff';
  }

  function resolveRecipe(recipeId) {
    if (!recipeId) return null;
    if (typeof recipeById === 'function') return recipeById(recipeId);
    if (typeof CRAFT_RECIPES !== 'undefined' && Array.isArray(CRAFT_RECIPES)) {
      for (var i = 0; i < CRAFT_RECIPES.length; i++) {
        if (CRAFT_RECIPES[i] && CRAFT_RECIPES[i].id === recipeId) return CRAFT_RECIPES[i];
      }
    }
    return null;
  }

  function findOffer(def, offerId) {
    if (!def || !Array.isArray(def.offers)) return null;
    for (var i = 0; i < def.offers.length; i++) {
      if (def.offers[i] && def.offers[i].id === offerId) return def.offers[i];
    }
    return null;
  }

  function describeOffer(offer) {
    var out = { offer: offer, recipe: null, displayItem: null, name: '', typeLabel: 'Oferta', desc: '' };
    if (!offer) return out;
    if (offer.kind === 'resource') {
      var rk = offer.resource;
      var rn = (typeof INV_RESOURCE_NAMES !== 'undefined' && INV_RESOURCE_NAMES[rk]) ||
        (typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[rk]) || rk;
      rn = String(rn || rk);
      var cap = rn.charAt(0).toUpperCase() + rn.slice(1);
      var amount = offer.amount || 1;
      out.name = offer.label || (cap + ' x' + amount);
      out.typeLabel = 'Recurso';
      out.desc = offer.desc || ('Lote de ' + amount + ' de ' + rn + '. Se guarda en la mochila y sirve para construir y craftear.');
      out.displayItem = { id: rk, name: out.name, type: 'resource', resourceKey: rk, quantity: 1 };
      return out;
    }
    var r = offer.recipeId ? resolveRecipe(offer.recipeId) : null;
    out.recipe = r;
    if (!r) {
      out.name = offer.label || 'Oferta';
      out.displayItem = { id: offer.id, name: out.name };
      return out;
    }
    if (r.kind === 'tool' || r.kind === 'item') {
      var d = (typeof ITEM_DEFINITIONS !== 'undefined' && r.defKey) ? ITEM_DEFINITIONS[r.defKey] : null;
      out.name = r.name || (d && d.name) || r.label || r.id;
      out.typeLabel = r.kind === 'tool' ? 'Herramienta' : 'Consumible';
      out.displayItem = { id: r.defKey || r.id, name: out.name, type: d ? d.type : r.kind };
      if (r.kind === 'tool') {
        out.desc = 'Crafteable: se entrega listo para equipar' +
          (r.ammoBonus && r.ammoBonus.pistol ? ' (incluye ' + r.ammoBonus.pistol + ' balas)' : '') + '.';
      } else {
        out.desc = (d && d.healAmount)
          ? ('Cura ' + d.healAmount + ' de vida. Crafteable, acá lo comprás hecho.')
          : 'Objeto crafteable listo para usar.';
      }
    } else if (r.kind === 'ammo') {
      out.name = r.name || 'Balas x12';
      out.typeLabel = 'Munición';
      out.desc = 'Lote de 12 balas de pistola para tu reserva. Crafteable, acá lo comprás hecho.';
      out.displayItem = { id: 'pistolAmmo', name: out.name, type: 'ammo', ammoType: 'pistol' };
    } else if (r.kind === 'upgrade') {
      var tier = null;
      if (typeof INV_BAG_TIERS !== 'undefined' && Array.isArray(INV_BAG_TIERS)) {
        for (var i = 0; i < INV_BAG_TIERS.length; i++) {
          if (INV_BAG_TIERS[i].tier === r.bagTier) { tier = INV_BAG_TIERS[i]; break; }
        }
      }
      out.name = r.name || (tier && tier.name) || r.label || 'Mejora';
      out.typeLabel = 'Mejora de mochila';
      out.displayItem = { id: r.id, name: out.name, type: 'gear' };
      out.desc = tier
        ? ('Mejora de mochila — ' + tier.name + ' (' + tier.slots + ' espacios). ' + (tier.desc || ''))
        : 'Mejora la capacidad de la mochila.';
    } else {
      out.name = r.name || r.label || r.id;
      out.displayItem = { id: r.id, name: out.name };
    }
    return out;
  }

  function levelFromXp(def, xp) {
    var thresholds = (def && def.levelXp) || [0];
    var level = 1;
    for (var i = 0; i < thresholds.length; i++) {
      if (xp >= thresholds[i]) level = i + 1;
    }
    return Math.max(1, Math.min(thresholds.length, level));
  }

  function marketLevelInfo(def, inv, key) {
    var progress = inv.getMarketProgress(key);
    var xp = progress.xp;
    var thresholds = (def && def.levelXp) || [0];
    var level = levelFromXp(def, xp);
    var nextXp = level < thresholds.length ? thresholds[level] : null;
    var prevXp = thresholds[level - 1] || 0;
    var pct = nextXp == null
      ? 100
      : Math.max(0, Math.min(100, Math.round(((xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100)));
    return {
      xp: xp,
      trades: progress.trades,
      level: level,
      name: (def && def.levelNames && def.levelNames[level - 1]) || ('Nivel ' + level),
      nextXp: nextXp,
      pct: pct,
      maxed: nextXp == null
    };
  }

  function offerState(offer, def, inv, key) {
    var info = describeOffer(offer);
    var prog = marketLevelInfo(def, inv, key);
    var unlockLevel = offer && offer.unlockLevel ? offer.unlockLevel : 1;
    var lockedLevel = unlockLevel > prog.level;
    var price = offer ? Math.max(1, Math.round(offer.price * pandoraBuyMult(key))) : 0;
    var currency = inv.getCurrency(key);
    var canAfford = currency >= price;
    var owned = false;
    var requiresPrev = null;
    if (info.recipe) {
      var r = info.recipe;
      if (r.kind === 'upgrade' && r.bagTier) {
        if ((inv.bagTier || 0) >= r.bagTier) {
          owned = true;
        } else if ((inv.bagTier || 0) < r.bagTier - 1) {
          var prev = null;
          if (typeof CRAFT_RECIPES !== 'undefined' && Array.isArray(CRAFT_RECIPES)) {
            for (var i = 0; i < CRAFT_RECIPES.length; i++) {
              var x = CRAFT_RECIPES[i];
              if (x && x.kind === 'upgrade' && x.bagTier === r.bagTier - 1) { prev = x; break; }
            }
          }
          requiresPrev = prev ? (prev.name || prev.label) : ('mochila nivel ' + (r.bagTier - 1));
        }
      } else if (r.kind === 'tool' && !r.repeatable) {
        var tdef = (typeof ITEM_DEFINITIONS !== 'undefined' && r.defKey) ? ITEM_DEFINITIONS[r.defKey] : null;
        if (tdef) owned = inv.items.some(function (it) { return it && it.toolType === tdef.toolType; });
      } else if (r.kind === 'item' && !r.repeatable) {
        owned = !!(inv.craftedFlags && inv.craftedFlags[r.id]);
      }
    }
    if (offer && offer.kind === 'resource') { owned = false; requiresPrev = null; }
    return {
      info: info,
      levelInfo: prog,
      lockedLevel: lockedLevel,
      unlockLevel: unlockLevel,
      owned: owned,
      requiresPrev: requiresPrev,
      canAfford: canAfford,
      price: price,
      currency: currency,
      purchasable: !lockedLevel && !owned && !requiresPrev && canAfford
    };
  }

  function fail(message) {
    marketStatusText = message || '';
    try { if (global.marketOpen) refreshMarketModal(); } catch (e) {}
    return { ok: false, message: marketStatusText };
  }

  function finishTrade(key, value, baseMessage) {
    var inv = playerInv();
    var def = MARKET_DEFS[key];
    if (!inv || !def) return fail('Mercado no disponible');
    var before = marketLevelInfo(def, inv, key);
    var gain = Math.max(1, Math.round(Math.max(0, value || 0) / 5));
    var levelAfter = levelFromXp(def, before.xp + gain);
    var msg = baseMessage;
    if (levelAfter > before.level) {
      msg += ' · ¡Subió el mercado a nivel ' + levelAfter + ' (' + def.levelNames[levelAfter - 1] + ')!';
    }
    marketStatusText = msg;
    inv.addMarketProgress(key, gain, 1);
    try { if (typeof playSound === 'function') playSound('pickup'); } catch (e) {}
    try { if (global.marketOpen) refreshMarketModal(); } catch (e2) {}
    return { ok: true, message: msg, gain: gain, level: levelAfter };
  }

  function buyOffer(marketKey, offerId, qty) {
    var key = normalizeFactionKey(marketKey);
    var def = key ? MARKET_DEFS[key] : null;
    var inv = playerInv();
    if (!def || !inv) return fail('Mercado no disponible');
    var offer = findOffer(def, offerId);
    if (!offer) return fail('Oferta no encontrada');
    var q = Math.max(1, Math.min(99, Math.floor(Number(qty) || 1)));
    if (offer.kind !== 'resource') q = 1;
    var st = offerState(offer, def, inv, key);
    var info = st.info;
    if (st.lockedLevel) return fail('Se desbloquea en nivel ' + st.unlockLevel + ' del mercado');
    if (st.owned) return fail('Ya tenés ' + info.name);
    if (st.requiresPrev) return fail('Primero comprá: ' + st.requiresPrev);
    var total = st.price * q;
    if (inv.getCurrency(key) < total) {
      return fail('No te alcanza: faltan ' + (total - inv.getCurrency(key)) + ' ' + curName(key, true));
    }

    if (offer.kind === 'resource') {
      var units = (offer.amount || 1) * q;
      var added = inv.addResource(offer.resource, units);
      if (added <= 0) return fail('Mochila llena: no entra ' + info.name);
      if (added < units) {
        inv.removeResource(offer.resource, added);
        return fail('Mochila llena: no entra el lote completo');
      }
      inv.spendCurrency(key, total);
      return finishTrade(key, total, 'Compraste ' + info.name + ' por ' + total + ' ' + curGlyph(key));
    }

    var r = info.recipe;
    if (!r) return fail('Oferta inválida');
    if (r.kind === 'upgrade') {
      if (!inv.upgradeBackpack(r.bagTier)) return fail('No se pudo aplicar la mejora de mochila');
    } else if (r.kind === 'tool' || r.kind === 'item') {
      var itemDef = (typeof ITEM_DEFINITIONS !== 'undefined' && r.defKey) ? ITEM_DEFINITIONS[r.defKey] : null;
      if (!itemDef) return fail('Objeto no definido');
      var entry = Object.assign({}, itemDef, { quantity: 1 });
      try { if (typeof itemDef.createModel === 'function') entry.model = itemDef.createModel(); } catch (eModel) {}
      if (!inv.addItem(entry)) return fail('Mochila llena: no entra ' + info.name);
      if (r.kind === 'tool') {
        var addedItem = null;
        try { addedItem = inv.items.find(function (it) { return it && it.toolType === itemDef.toolType; }); } catch (eFind) {}
        if (!addedItem) addedItem = entry;
        try { if (typeof attachToolModel === 'function') attachToolModel(addedItem, itemDef); } catch (eAttach) {}
        try {
          if (addedItem.type === 'weapon' || addedItem.type === 'tool') {
            var emptySlot = inv.quickSlots.findIndex(function (s) { return !s; });
            if (emptySlot >= 0 && typeof inv.assignToQuickSlot === 'function') inv.assignToQuickSlot(addedItem, emptySlot);
            if (typeof player !== 'undefined' && player && typeof player.autoAssignQuickSlots === 'function') player.autoAssignQuickSlots();
            else if (typeof inv.updateQuickSlotUI === 'function') inv.updateQuickSlotUI();
          }
        } catch (eSlot) {}
        try {
          if (typeof player !== 'undefined' && player && typeof player.setTool === 'function') player.setTool(itemDef.toolType);
        } catch (eTool) {}
        if (r.ammoBonus) {
          for (var a in r.ammoBonus) {
            if (Object.prototype.hasOwnProperty.call(r.ammoBonus, a)) inv.addAmmoAmount(a, r.ammoBonus[a]);
          }
        }
      }
    } else if (r.kind === 'ammo') {
      var want = 12;
      var addedAmmo = inv.addAmmoAmount('pistol', want);
      if (addedAmmo <= 0) return fail('Mochila llena: no entra munición');
      if (addedAmmo < want) {
        inv.removeAmmo('pistol', addedAmmo);
        return fail('Mochila llena: no entra el lote completo');
      }
    } else {
      return fail('Esa oferta no se puede entregar');
    }
    if (inv.craftedFlags) inv.craftedFlags[r.id] = true;
    inv.spendCurrency(key, total);
    return finishTrade(key, total, 'Compraste ' + info.name + ' por ' + total + ' ' + curGlyph(key));
  }

  function sellResource(marketKey, resourceKey, qty) {
    var key = normalizeFactionKey(marketKey);
    var def = key ? MARKET_DEFS[key] : null;
    var inv = playerInv();
    if (!def || !inv) return fail('Mercado no disponible');
    var price = effectiveSellPrice(def, key, resourceKey);
    var rn = (typeof INV_RESOURCE_NAMES !== 'undefined' && INV_RESOURCE_NAMES[resourceKey]) ||
      (typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[resourceKey]) || resourceKey;
    if (!price) return fail('El mercado no compra ' + rn);
    var have = inv.countResource(resourceKey);
    if (have <= 0) return fail('No tenés ' + rn + ' para vender');
    var sellQty = (qty === 'all' || qty === 'todo' || qty === Infinity)
      ? have
      : Math.max(1, Math.floor(Number(qty) || 1));
    sellQty = Math.min(have, sellQty);
    var removed = inv.removeResource(resourceKey, sellQty);
    if (removed <= 0) return fail('No se pudo vender ' + rn);
    var total = removed * price;
    inv.addCurrency(key, total);
    return finishTrade(key, total, 'Vendiste ' + removed + ' ' + rn + ' por ' + total + ' ' + curGlyph(key));
  }

  function buySelectedOffer(offerId, qty) {
    var res = buyOffer(currentMarketFaction, offerId, qty);
    try { if (global.marketOpen) refreshMarketModal(); } catch (e) {}
    return res;
  }

  function sellSelectedResource(qty) {
    var inv = playerInv();
    if (!inv || !marketSelected || marketSelected.surface !== 'inv') return fail('Elegí un recurso de tu mochila');
    var item = inv.itemAt(marketSelected.area, marketSelected.idx);
    if (!item || item.type !== 'resource') return fail('Elegí un recurso de tu mochila');
    var rk = item.resourceKey || item.id;
    var res = sellResource(currentMarketFaction, rk, qty);
    if (res.ok && marketSelected && marketSelected.surface === 'inv') {
      if (!inv.itemAt(marketSelected.area, marketSelected.idx)) marketSelected = null;
    }
    try { if (global.marketOpen) refreshMarketModal(); } catch (e) {}
    return res;
  }

  function buildMarketHeader(def, key, inv, prog) {
    var titleEl = document.getElementById('marketTitle');
    if (titleEl) titleEl.textContent = def.glyph + ' ' + def.name + ' · ' + def.capital;
    var progTxt = document.getElementById('marketProgTxt');
    if (progTxt) {
      progTxt.textContent = 'Nivel ' + prog.level + ' · ' + prog.name +
        (prog.maxed ? ' · mercado al máximo' : (' · ' + prog.xp + '/' + prog.nextXp + ' xp'));
    }
    var bar = document.getElementById('marketProgBar');
    if (bar) {
      bar.style.width = prog.pct + '%';
      bar.className = 'rg-progress-fill' + (prog.pct > 75 && !prog.maxed ? ' warn' : '');
    }
    var curEl = document.getElementById('marketCurrency');
    if (curEl) {
      curEl.innerHTML = '';
      Object.keys(CURRENCY_META).forEach(function (ck) {
        var c = CURRENCY_META[ck];
        var chip = document.createElement('span');
        chip.className = 'rg-mcur-chip' + (ck === key ? ' active' : '');
        chip.style.borderColor = curCss(ck);
        chip.title = c.name + ' (' + c.plural + ')';
        var g = document.createElement('b');
        g.style.color = curCss(ck);
        g.textContent = curGlyph(ck);
        chip.appendChild(g);
        chip.appendChild(document.createTextNode(' ' + inv.getCurrency(ck)));
        curEl.appendChild(chip);
      });
    }
  }

  function marketInvSlotEl(area, idx, item, key, def) {
    var selected = !!(marketSelected && marketSelected.surface === 'inv' &&
      marketSelected.area === area && marketSelected.idx === idx);
    var extra = '';
    if (item && item.type === 'resource') {
      var rk = item.resourceKey || item.id;
      var price = effectiveSellPrice(def, key, rk);
      if (price) extra = ' · el mercado paga ' + curGlyph(key) + price;
    }
    return makeItemSlot(item, {
      surface: 'market',
      area: area,
      idx: idx,
      selected: selected,
      emptyIcon: '·',
      emptyTitle: area === 'belt' ? 'Casillero del cinturón' : 'Espacio libre de la mochila',
      keyLabel: area === 'belt' ? String(idx + 1) : '',
      extraTitle: extra
    });
  }

  function marketActionBtn(label, cls, disabled, reason, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rg-btn rg-btn-small ' + (cls || '');
    b.textContent = label;
    if (disabled) {
      b.disabled = true;
      b.style.opacity = '0.5';
      b.style.cursor = 'not-allowed';
      if (reason) b.title = reason;
    } else {
      b.addEventListener('click', fn);
    }
    return b;
  }

  function renderMarketOfferDetail(def, key, inv, offerId, detail, actions) {
    var offer = findOffer(def, offerId);
    if (!offer) { marketSelected = null; return false; }
    var st = offerState(offer, def, inv, key);
    var info = st.info;
    var title = document.createElement('div');
    title.className = 'inv-detail-title';
    title.textContent = (typeof itemIcon === 'function' ? itemIcon(info.displayItem) : '') + ' ' + info.name;
    detail.appendChild(title);
    var meta = document.createElement('div');
    meta.className = 'inv-detail-meta';
    meta.textContent = info.typeLabel + ' · oferta del mercado';
    detail.appendChild(meta);
    var desc = document.createElement('div');
    desc.className = 'inv-detail-desc';
    var lines = [info.desc];
    lines.push('Precio: ' + curGlyph(key) + st.price + ' ' + curName(key, true) + ' · Tenés: ' + curGlyph(key) + inv.getCurrency(key));
    if (st.lockedLevel) {
      lines.push('🔒 Se desbloquea en nivel ' + st.unlockLevel + ' (' + ((def.levelNames && def.levelNames[st.unlockLevel - 1]) || ('Nivel ' + st.unlockLevel)) + ').');
    }
    if (st.owned) lines.push('✓ Ya lo tenés.');
    if (st.requiresPrev) lines.push('🔒 Requiere primero: ' + st.requiresPrev + '.');
    if (!st.lockedLevel && !st.owned && !st.requiresPrev && !st.canAfford) {
      lines.push('Faltan ' + (st.price - inv.getCurrency(key)) + ' ' + curName(key, true) + ' para comprar.');
    }
    desc.textContent = lines.join('\n');
    detail.appendChild(desc);

    if (offer.kind === 'upgrade') {
      actions.appendChild(marketActionBtn(st.owned ? '✓ Mejora lista' : 'Mejorar — ' + curGlyph(key) + st.price,
        'rg-btn-primary', !st.purchasable, st.lockedLevel ? 'Bloqueada' : (st.requiresPrev ? 'Requiere ' + st.requiresPrev : 'Sin saldo'),
        function () { buySelectedOffer(offer.id, 1); }));
      return true;
    }
    if (!st.owned) {
      var buyLabel = (info.recipe && info.recipe.kind === 'upgrade' ? 'Mejorar' : 'Comprar') +
        ' — ' + curGlyph(key) + st.price;
      var reason = st.lockedLevel ? ('Nivel ' + st.unlockLevel) : (st.requiresPrev ? ('Requiere ' + st.requiresPrev) : 'Sin saldo');
      actions.appendChild(marketActionBtn(buyLabel, 'rg-btn-primary', !st.purchasable, reason,
        function () { buySelectedOffer(offer.id, 1); }));
      if (offer.kind === 'resource') {
        var total5 = st.price * 5;
        var can5 = !st.lockedLevel && inv.getCurrency(key) >= total5;
        actions.appendChild(marketActionBtn('Comprar x5 — ' + curGlyph(key) + total5, '',
          !can5, 'Sin saldo', function () { buySelectedOffer(offer.id, 5); }));
      }
    } else {
      actions.appendChild(marketActionBtn('✓ Ya lo tenés', '', true, '', function () {}));
    }
    return true;
  }

  function renderMarketInvDetail(def, key, inv, sel, detail, actions) {
    var item = inv.itemAt(sel.area, sel.idx);
    if (!item) { marketSelected = null; return false; }
    var title = document.createElement('div');
    title.className = 'inv-detail-title';
    title.textContent = (typeof itemIcon === 'function' ? itemIcon(item) : '') + ' ' + item.name +
      ((item.quantity || 1) > 1 ? ' ×' + item.quantity : '');
    detail.appendChild(title);
    var meta = document.createElement('div');
    meta.className = 'inv-detail-meta';
    meta.textContent = (typeof invTypeLabel === 'function' ? invTypeLabel(item) : 'Objeto') +
      (sel.area === 'belt' ? ' · cinturón ' + (sel.idx + 1) : ' · mochila');
    detail.appendChild(meta);
    var desc = document.createElement('div');
    desc.className = 'inv-detail-desc';
    var text = (typeof invItemDesc === 'function' ? invItemDesc(item, inv) : (item.desc || ''));
    if (item.type === 'resource') {
      var rk = item.resourceKey || item.id;
      var price = effectiveSellPrice(def, key, rk);
      var rn = (typeof INV_RESOURCE_NAMES !== 'undefined' && INV_RESOURCE_NAMES[rk]) ||
        (typeof RESOURCE_ES !== 'undefined' && RESOURCE_ES[rk]) || rk;
      if (price) {
        var have = inv.countResource(rk);
        text += '\n\nEl mercado paga ' + curGlyph(key) + price + ' por unidad de ' + rn +
          '. Tenés ' + have + ' → ' + curGlyph(key) + (have * price) + '.';
      } else {
        text += '\n\nEl mercado no compra este recurso.';
      }
    } else {
      text += '\n\nEl mercado solo compra recursos (madera, piedra, metal).';
    }
    desc.textContent = text;
    detail.appendChild(desc);

    if (item.type === 'resource') {
      var rk2 = item.resourceKey || item.id;
      var price2 = effectiveSellPrice(def, key, rk2);
      if (price2) {
        var have2 = inv.countResource(rk2);
        var totalAll = have2 * price2;
        actions.appendChild(marketActionBtn('Vender 1 — +' + curGlyph(key) + price2, 'rg-btn-primary', false, '',
          function () { sellSelectedResource(1); }));
        actions.appendChild(marketActionBtn('Vender todo (' + have2 + ') — +' + curGlyph(key) + totalAll, '', false, '',
          function () { sellSelectedResource('all'); }));
      }
    }
    return true;
  }

  function wireMarketModal() {
    var body = document.getElementById('marketBody');
    if (!body || body._marketWired) return;
    body._marketWired = true;
    body.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      var offerEl = t.closest('[data-offer]');
      if (offerEl) {
        marketSelected = { surface: 'offer', offerId: offerEl.dataset.offer };
        refreshMarketModal();
        return;
      }
      var invEl = t.closest('[data-surface="market"][data-area]');
      if (invEl) {
        var inv = playerInv();
        var area = invEl.dataset.area;
        var idx = parseInt(invEl.dataset.idx, 10);
        if (inv && inv.itemAt(area, idx)) marketSelected = { surface: 'inv', area: area, idx: idx };
        else marketSelected = null;
        refreshMarketModal();
      }
    });
    body.addEventListener('dblclick', function (e) {
      var t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      var offerEl = t.closest('[data-offer]');
      if (offerEl) {
        marketSelected = { surface: 'offer', offerId: offerEl.dataset.offer };
        buySelectedOffer(offerEl.dataset.offer, 1);
        return;
      }
      var invEl = t.closest('[data-surface="market"][data-area]');
      if (!invEl) return;
      var inv = playerInv();
      if (!inv) return;
      var area = invEl.dataset.area;
      var idx = parseInt(invEl.dataset.idx, 10);
      var item = inv.itemAt(area, idx);
      if (item && item.type === 'resource') {
        marketSelected = { surface: 'inv', area: area, idx: idx };
        sellSelectedResource(1);
      }
    });
  }

  function refreshMarketModal() {
    var inv = playerInv();
    var modal = document.getElementById('marketModal');
    if (!inv || !modal) return;
    var key = normalizeFactionKey(currentMarketFaction);
    if (!key || !MARKET_DEFS[key]) return;
    var def = MARKET_DEFS[key];

    if (marketSelected) {
      if (marketSelected.surface === 'offer') {
        if (!findOffer(def, marketSelected.offerId)) marketSelected = null;
      } else if (marketSelected.surface === 'inv') {
        if (!inv.itemAt(marketSelected.area, marketSelected.idx)) marketSelected = null;
      } else {
        marketSelected = null;
      }
    }

    var prog = marketLevelInfo(def, inv, key);
    buildMarketHeader(def, key, inv, prog);

    var msgEl = document.getElementById('marketMsg');
    if (msgEl) msgEl.textContent = marketStatusText || '';

    var body = document.getElementById('marketBody');
    if (!body) return;
    body.innerHTML = '';

    // ---- Columna izquierda: ofertas del mercado ----
    var left = document.createElement('section');
    left.className = 'rg-item-col';
    var lab = document.createElement('div');
    lab.className = 'rg-inv-label';
    lab.innerHTML = 'OFERTAS DEL MERCADO <span>nivel ' + prog.level + ' · ' + def.levelNames[prog.level - 1] + '</span>';
    left.appendChild(lab);
    var rates = document.createElement('div');
    rates.className = 'rg-hint rg-market-rates';
    var rateParts = ['wood', 'stone', 'metal'].map(function (rk) {
      var p = effectiveSellPrice(def, key, rk);
      if (!p) return '';
      return identityGlyph(rk, rk) + ' ' + p;
    }).filter(Boolean);
    rates.textContent = 'Te compra recursos: ' + rateParts.join(' · ') + ' por unidad.';
    var pInf = pandoraInfluence();
    if (pInf.leader) {
      rates.textContent += ' Pandora: manda ' + pInf.leader + ' (' + pInf.leadTiles + ' tiles)' +
        (pInf.leader === key
          ? ' · vendés a +' + Math.round((pandoraSellMult(key) - 1) * 100) + '% y comprás con descuento.'
          : ' · sin bono en este puesto.');
    }
    left.appendChild(rates);
    var offersGrid = document.createElement('div');
    offersGrid.className = 'rg-item-grid rg-market-offers';
    def.offers.forEach(function (offer) {
      var st = offerState(offer, def, inv, key);
      var info = st.info;
      var badge = st.lockedLevel ? ('🔒 N' + st.unlockLevel) : (st.owned ? '✓' : (curGlyph(key) + st.price));
      var slot = makeItemSlot(info.displayItem, {
        surface: 'market',
        offerId: offer.id,
        selected: !!(marketSelected && marketSelected.surface === 'offer' && marketSelected.offerId === offer.id),
        badge: badge,
        locked: st.lockedLevel || !!st.requiresPrev,
        owned: st.owned,
        extraTitle: ' · ' + (st.lockedLevel ? ('nivel ' + st.unlockLevel) : (st.owned ? 'ya lo tenés' : (st.price + ' ' + curName(key, true))))
      });
      offersGrid.appendChild(slot);
    });
    left.appendChild(offersGrid);
    body.appendChild(left);

    // ---- Columna central: cinturón + mochila ----
    var mid = document.createElement('section');
    mid.className = 'rg-item-col';
    var beltLabel = document.createElement('div');
    beltLabel.className = 'rg-inv-label';
    beltLabel.innerHTML = 'TU CINTURÓN <span>teclas 1-5</span>';
    mid.appendChild(beltLabel);
    var beltGrid = document.createElement('div');
    beltGrid.className = 'rg-item-grid rg-belt-grid';
    for (var bi = 0; bi < inv.quickSlots.length; bi++) {
      beltGrid.appendChild(marketInvSlotEl('belt', bi, inv.quickSlots[bi], key, def));
    }
    mid.appendChild(beltGrid);
    var bagLabel = document.createElement('div');
    bagLabel.className = 'rg-inv-label';
    bagLabel.innerHTML = 'TU MOCHILA <span>' + inv.usedBagSlots + '/' + inv.capacity + ' · vendé recursos</span>';
    mid.appendChild(bagLabel);
    var bagGrid = document.createElement('div');
    bagGrid.className = 'rg-item-grid';
    for (var si = 0; si < inv.capacity; si++) {
      bagGrid.appendChild(marketInvSlotEl('bag', si, inv.slots[si], key, def));
    }
    mid.appendChild(bagGrid);
    body.appendChild(mid);

    // ---- Columna derecha: detalle + acciones ----
    var side = document.createElement('aside');
    side.className = 'rg-item-side';
    var detail = document.createElement('div');
    detail.id = 'marketDetail';
    detail.className = 'rg-inv-detail';
    side.appendChild(detail);
    var actions = document.createElement('div');
    actions.id = 'marketActions';
    actions.className = 'rg-item-actions';
    side.appendChild(actions);
    body.appendChild(side);

    var picked = false;
    if (marketSelected && marketSelected.surface === 'offer') {
      picked = renderMarketOfferDetail(def, key, inv, marketSelected.offerId, detail, actions);
      if (!picked) marketSelected = null;
    } else if (marketSelected && marketSelected.surface === 'inv') {
      picked = renderMarketInvDetail(def, key, inv, marketSelected, detail, actions);
      if (!picked) marketSelected = null;
    }
    if (!picked) {
      var empty = document.createElement('div');
      empty.className = 'rg-inv-detail-empty';
      empty.innerHTML = '<b>Elegí una oferta o un recurso</b><br>' +
        'Las ofertas se compran con la moneda local del mercado.<br>' +
        'Los recursos de tu mochila se venden acá y suman progreso al mercado.<br>' +
        'Clic: seleccionar · doble clic: comprar / vender uno.';
      detail.appendChild(empty);
    }

    try { if (typeof renderMaterialChips === 'function') renderMaterialChips(document.getElementById('marketFoot')); } catch (eChips) {}
    var hint = document.getElementById('marketHint');
    if (hint) {
      hint.textContent = 'Clic: seleccionar · doble clic en oferta: comprar · doble clic en recurso: vender 1 · ESC/E: cerrar';
    }
  }

  function openMarket(factionKey) {
    var key = normalizeFactionKey(factionKey);
    if (!key || !MARKET_DEFS[key]) return false;
    var modal = document.getElementById('marketModal');
    if (!modal) return false;
    try { if (typeof invOpen !== 'undefined' && invOpen && typeof toggleInventory === 'function') toggleInventory(); } catch (eInv) {}
    try { if (typeof benchOpen !== 'undefined' && benchOpen && typeof toggleBench === 'function') toggleBench(false); } catch (eBench) {}
    try { if (typeof containerOpen !== 'undefined' && containerOpen && typeof toggleContainer === 'function') toggleContainer(false); } catch (eCont) {}
    currentMarketFaction = key;
    marketSelected = null;
    marketStatusText = '';
    // Marcar abierto ANTES de cerrar diálogos/overlays: endModalPause() respeta
    // el modal activo y no re-lockea el mouse a mitad de la transición.
    global.marketOpen = true;
    try { if (typeof openModal !== 'undefined') openModal = 'market'; } catch (eOpenModal) { global.openModal = 'market'; }
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen()) {
        LaGrietaDialog.close();
      }
    } catch (eDlg) {}
    wireMarketModal();
    try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (ePause) {}
    try {
      if (typeof beginModalPause === 'function') beginModalPause();
      else {
        if (typeof isGamePaused !== 'undefined') isGamePaused = true;
        try { document.exitPointerLock(); } catch (eLock) {}
      }
    } catch (eBegin) {}
    modal.style.display = 'flex';
    refreshMarketModal();
    return true;
  }

  function closeMarket() {
    if (!global.marketOpen) return;
    var modal = document.getElementById('marketModal');
    if (modal) modal.style.display = 'none';
    global.marketOpen = false;
    currentMarketFaction = null;
    marketSelected = null;
    try { if (typeof openModal !== 'undefined' && openModal === 'market') openModal = null; } catch (e) { global.openModal = null; }
    try {
      if (typeof endModalPause === 'function') endModalPause();
      else {
        if (typeof isGamePaused !== 'undefined') isGamePaused = false;
        if (typeof lockPointer === 'function') lockPointer();
      }
    } catch (eEnd) {}
  }

  function toggleMarket(open, faction) {
    if (open) {
      var key = normalizeFactionKey(faction || currentMarketFaction);
      if (!key) return false;
      if (global.marketOpen && currentMarketFaction === key) return true;
      if (global.marketOpen) closeMarket();
      return openMarket(key);
    }
    closeMarket();
    return true;
  }

  // Lectura en vivo para el diálogo del mercader (hablar): saldo, nivel,
  // recursos de la mochila, tarifas de venta y estado de cada oferta.
  function marketSummary(factionKey) {
    var key = normalizeFactionKey(factionKey);
    var def = key ? MARKET_DEFS[key] : null;
    var inv = playerInv();
    if (!def || !inv) return null;
    var prog = marketLevelInfo(def, inv, key);
    var resources = {};
    ['wood', 'stone', 'metal'].forEach(function (rk) {
      resources[rk] = (typeof inv.countResource === 'function') ? inv.countResource(rk) : 0;
    });
    return {
      key: key,
      name: def.name,
      capital: def.capital,
      currency: inv.getCurrency(key),
      currencyName: curName(key, true),
      currencyGlyph: curGlyph(key),
      level: prog.level,
      levelName: prog.name,
      xp: prog.xp,
      nextXp: prog.nextXp,
      pct: prog.pct,
      maxed: prog.maxed,
      trades: prog.trades,
      resources: resources,
      sellPrices: {
        wood: effectiveSellPrice(def, key, 'wood'),
        stone: effectiveSellPrice(def, key, 'stone'),
        metal: effectiveSellPrice(def, key, 'metal')
      },
      pandora: (function () {
        var inf = pandoraInfluence();
        return {
          leader: inf.leader,
          leadTiles: inf.leadTiles,
          sellMult: pandoraSellMult(key),
          buyMult: pandoraBuyMult(key)
        };
      })(),
      bagUsed: inv.usedBagSlots,
      bagCapacity: inv.capacity
    };
  }

  function marketOfferList(factionKey) {
    var key = normalizeFactionKey(factionKey);
    var def = key ? MARKET_DEFS[key] : null;
    var inv = playerInv();
    if (!def || !inv) return [];
    return (def.offers || []).map(function (offer) {
      var st = offerState(offer, def, inv, key);
      var info = st.info;
      var status = st.lockedLevel ? ('nivel ' + st.unlockLevel)
        : (st.owned ? 'ya lo tenés'
          : (st.requiresPrev ? ('requiere ' + st.requiresPrev)
            : (st.canAfford ? 'disponible' : 'sin saldo')));
      return {
        id: offer.id,
        name: info.name,
        typeLabel: info.typeLabel,
        desc: info.desc,
        kind: offer.kind || 'item',
        price: st.price,
        currency: st.currency,
        currencyGlyph: curGlyph(key),
        priceTxt: st.price + ' ' + curGlyph(key),
        unlockLevel: st.unlockLevel,
        lockedLevel: st.lockedLevel,
        owned: st.owned,
        requiresPrev: st.requiresPrev,
        canAfford: st.canAfford,
        purchasable: st.purchasable,
        status: status
      };
    });
  }

  // Overrides de precios desde economyConfig/markets (admin Economia):
  // sellPrices por recurso y precio por oferta id. {} = defaults de codigo.
  function applyPriceOverrides(cfg) {
    if (!cfg || !cfg.factions || typeof cfg.factions !== 'object') return 0;
    var applied = 0;
    Object.keys(cfg.factions).forEach(function (fk) {
      var def = MARKET_DEFS[fk];
      var src = cfg.factions[fk];
      if (!def || !src || typeof src !== 'object') return;
      if (src.sellPrices) {
        ['wood', 'stone', 'metal'].forEach(function (rk) {
          var v = Math.floor(Number(src.sellPrices[rk]));
          if (isFinite(v) && v >= 0 && v <= 100000) {
            def.sellPrices[rk] = v;
            applied++;
          }
        });
      }
      if (src.offers && def.offers) {
        def.offers.forEach(function (of) {
          var pv = Math.floor(Number(src.offers[of.id]));
          if (isFinite(pv) && pv >= 0 && pv <= 100000) {
            of.price = pv;
            applied++;
          }
        });
      }
    });
    return applied;
  }

  global.LaGrietaMarket = {
    CURRENCIES: CURRENCY_META,
    MARKETS: MARKET_DEFS,
    normalizeFaction: normalizeFactionKey,
    currencyGlyph: curGlyph,
    currencyName: curName,
    open: openMarket,
    close: closeMarket,
    toggle: toggleMarket,
    isOpen: function () { return !!global.marketOpen; },
    refresh: refreshMarketModal,
    buy: buyOffer,
    sell: sellResource,
    summary: marketSummary,
    offers: marketOfferList,
    applyPriceOverrides: applyPriceOverrides
  };

  global.toggleMarket = toggleMarket;
  global.openMarket = openMarket;
  global.closeMarket = closeMarket;
  global.refreshMarketModal = refreshMarketModal;

})(typeof window !== 'undefined' ? window : this);

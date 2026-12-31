// js/00-identity.js — Catálogo maestro de identidades (flavor §1.8).
// LOAD: after 01-config, before 02-systems / 03-worlddata / 15-ui.
// Fuente de verdad para glifo + nombre ES. Consumers: itemIcon, creator, tech, actionBtn.
(function (global) {
  'use strict';

  /** @type {Object.<string, object>} */
  var IDENTITY = {
    // --- tools / armas ---
    hands: { id: 'hands', nameES: 'Manos', class: 'tool', glyph: '✊', glyphFuture: null, colorToken: 'skin' },
    pistol: { id: 'pistol', nameES: 'Pistola', class: 'arma', glyph: '🔫', glyphFuture: null, colorToken: 'metal-gun' },
    hammer: { id: 'hammer', nameES: 'Martillo de obra', class: 'tool', glyph: '🔨', glyphFuture: null, colorToken: ['metal-tool', 'wood-haft'] },
    axe: { id: 'axe', nameES: 'Hacha de leñador', class: 'tool', glyph: '🪓', glyphFuture: null, colorToken: ['metal-tool', 'wood-haft'] },
    pickaxe: { id: 'pickaxe', nameES: 'Pico minero', class: 'tool', glyph: '⛏️', glyphFuture: null, colorToken: ['metal-tool', 'wood-haft'] },
    torch: { id: 'torch', nameES: 'Antorcha', class: 'tool', glyph: '🔥', glyphFuture: null, colorToken: ['wood-haft', 'flame'] },

    // --- consumibles / ammo / llaves / gear ---
    food: { id: 'food', nameES: 'Comida', class: 'consumible', glyph: '🍎', glyphFuture: null, colorToken: 'food' },
    toxin: { id: 'toxin', nameES: 'Toxina', class: 'consumible', glyph: '☠️', glyphFuture: null, colorToken: 'toxin' },
    bandage: { id: 'bandage', nameES: 'Venda', class: 'consumible', glyph: '🩹', glyphFuture: null, colorToken: ['paper-white', 'accent-red'], aliases: ['dressing'] },
    pistolAmmo: { id: 'pistolAmmo', nameES: 'Balas de pistola', class: 'ammo', glyph: '📦', glyphFuture: null, colorToken: 'ammo-box', aliases: ['pistol_ammo', 'ammo'] },
    key_golden: { id: 'key_golden', nameES: 'Llave dorada', class: 'llave', glyph: '🔑', glyphFuture: null, colorToken: 'gold-key', aliases: ['golden_key'] },
    cupon_reclamo: { id: 'cupon_reclamo', nameES: 'Cupón de reclamo', class: 'documento', glyph: '🎟️', glyphFuture: null, colorToken: 'paper-sign' },
    backpack1: { id: 'backpack1', nameES: 'Mochila de lona', class: 'gear', glyph: '🎒', glyphFuture: null, colorToken: 'gear-bag', aliases: ['backpack_lona'] },
    backpack2: { id: 'backpack2', nameES: 'Mochila reforzada', class: 'gear', glyph: '🎒', glyphFuture: null, colorToken: 'gear-bag', aliases: ['backpack_reforzada'] },
    backpack3: { id: 'backpack3', nameES: 'Mochila de explorador', class: 'gear', glyph: '🎒', glyphFuture: null, colorToken: 'gear-bag', aliases: ['backpack_explorador'] },
    tutorial_bag: { id: 'tutorial_bag', nameES: 'Mochila tutorial', class: 'gear', glyph: '🎒', glyphFuture: null, colorToken: 'gear-bag' },

    // --- recursos + nodos ---
    wood: { id: 'wood', nameES: 'Madera', class: 'recurso', glyph: '🪵', glyphFuture: null, colorToken: 'res-wood' },
    stone: { id: 'stone', nameES: 'Piedra', class: 'recurso', glyph: '🪨', glyphFuture: null, colorToken: 'res-stone' },
    metal: { id: 'metal', nameES: 'Metal', class: 'recurso', glyph: '⚙️', glyphFuture: null, colorToken: 'res-metal' },
    branch: { id: 'branch', nameES: 'Rama', class: 'recurso', glyph: '🪵', glyphFuture: null, colorToken: 'res-wood' },
    pebble: { id: 'pebble', nameES: 'Piedra suelta', class: 'recurso', glyph: '🪨', glyphFuture: null, colorToken: 'res-stone' },
    scrap: { id: 'scrap', nameES: 'Chatarra', class: 'recurso', glyph: '⚙️', glyphFuture: null, colorToken: 'res-metal' },
    'node:wood': { id: 'node:wood', nameES: 'Árbol / tocón', class: 'nodo', glyph: '🪵', glyphFuture: null, colorToken: 'res-wood' },
    // Decor LOOK (§15) — silueta pixel; no es nodo mineable
    'decor:tree': { id: 'decor:tree', nameES: 'Árbol pixel', class: 'decor', glyph: '🌳', glyphFuture: null, colorToken: ['res-wood', 'flora-leaf'], aliases: ['pixel_tree'] },
    'decor:rock': { id: 'decor:rock', nameES: 'Roca decor', class: 'decor', glyph: '🪨', glyphFuture: null, colorToken: 'res-stone', aliases: ['pixel_rock'] },
    'decor:mushroom': { id: 'decor:mushroom', nameES: 'Hongo pixel', class: 'decor', glyph: '🍄', glyphFuture: null, colorToken: ['flora-leaf', 'accent-red'], aliases: ['pixel_mushroom'] },
    'decor:house': { id: 'decor:house', nameES: 'Casita pixel', class: 'decor', glyph: '🏠', glyphFuture: null, colorToken: ['wood-prop', 'res-stone'], aliases: ['pixel_house'] },
    tutorial_bag: { id: 'tutorial_bag', nameES: 'Mochila tutorial', class: 'prop-base', glyph: '🎒', glyphFuture: null, colorToken: 'wood-prop' },
    tutorial_crate: { id: 'tutorial_crate', nameES: 'Cajón tutorial', class: 'prop-base', glyph: '📦', glyphFuture: null, colorToken: 'wood-prop', aliases: ['crate'] },
    'node:stone': { id: 'node:stone', nameES: 'Roca mineable', class: 'nodo', glyph: '🪨', glyphFuture: null, colorToken: 'res-stone' },
    'node:metal': { id: 'node:metal', nameES: 'Mineral', class: 'nodo', glyph: '⚙️', glyphFuture: null, colorToken: 'res-metal' },

    // --- base / structs / bloques ---
    workbench: { id: 'workbench', nameES: 'Mesa de trabajo', class: 'prop-base', glyph: '🛠', glyphFuture: null, colorToken: 'claim-amber', aliases: ['bench'] },
    chest: { id: 'chest', nameES: 'Cofre', class: 'prop-base', glyph: '🧰', glyphFuture: null, colorToken: 'wood-prop' },
    dispenser: { id: 'dispenser', nameES: 'Dispenser de munición', class: 'prop-base', glyph: '🏭', glyphFuture: null, colorToken: ['metal-prop', 'ok-green'] },
    bench_chest: { id: 'bench_chest', nameES: 'Cofre de mesa', class: 'prop-base', glyph: '🏗️', glyphFuture: null, colorToken: 'wood-prop' },
    bench_dispenser: { id: 'bench_dispenser', nameES: 'Dispenser de mesa', class: 'prop-base', glyph: '🏭', glyphFuture: null, colorToken: 'metal-prop' },
    'struct:stairs': { id: 'struct:stairs', nameES: 'Escalera', class: 'struct', glyph: '🪜', glyphFuture: null, colorToken: 'wood-prop', aliases: ['stairs'] },
    'struct:door': { id: 'struct:door', nameES: 'Puerta', class: 'struct', glyph: '🚪', glyphFuture: null, colorToken: ['wood-prop', 'gold-key'], aliases: ['door'] },
    'struct:platform': { id: 'struct:platform', nameES: 'Plataforma', class: 'struct', glyph: '🛖', glyphFuture: null, colorToken: 'struct-neutral' },
    'struct:cube': { id: 'struct:cube', nameES: 'Cubo', class: 'struct', glyph: '🧱', glyphFuture: null, colorToken: 'struct-neutral' },
    'struct:wall': { id: 'struct:wall', nameES: 'Muro', class: 'struct', glyph: '🚧', glyphFuture: null, colorToken: 'struct-neutral' },
    'block:wood': { id: 'block:wood', nameES: 'Bloque madera', class: 'bloque', glyph: '🟫', glyphFuture: null, colorToken: 'res-wood' },
    'block:stone': { id: 'block:stone', nameES: 'Bloque piedra', class: 'bloque', glyph: '⬜', glyphFuture: null, colorToken: 'res-stone' },
    'block:metal': { id: 'block:metal', nameES: 'Bloque metal', class: 'bloque', glyph: '⬛', glyphFuture: null, colorToken: 'res-metal' },
    cartel: { id: 'cartel', nameES: 'Cartel', class: 'prop-base', glyph: '', glyphFuture: null, colorToken: 'paper-sign' },
    totem: { id: 'totem', nameES: 'Tótem', class: 'prop-base', glyph: '', glyphFuture: null, colorToken: 'faction-red-world' },
    // Exterior municipal (CANTERA MUNICIPIOS). Variants: middle|luxury|ruined — ver GOV_BUILDING_*.
    // Mesh/factory de porteo pendiente; IDENTITY primero para ids + mapa capital.
    gov_building: {
      id: 'gov_building',
      nameES: 'Edificio municipal',
      class: 'prop-base',
      glyph: '🏛',
      glyphFuture: null,
      colorToken: ['struct-neutral', 'paper-cream', 'paper-sign', 'gold-key', 'res-stone', 'accent-red'],
      aliases: ['struct:gov_building', 'struct:municipio', 'municipio', 'tramites', 'cerrado']
    },
    // Puestos urbanos capital (CANTERA prop mercado x faccion) — mesh: market-building.js
    'urban:market_franja': {
      id: 'urban:market_franja',
      nameES: 'Kiosco Franja',
      class: 'prop-base',
      glyph: '🏪',
      glyphFuture: null,
      colorToken: ['wood-prop', 'metal-prop', 'faction-yellow-world', 'paper-sign'],
      aliases: ['market_franja']
    },
    'urban:market_peronia': {
      id: 'urban:market_peronia',
      nameES: 'Feria Peronia',
      class: 'prop-base',
      glyph: '🧺',
      glyphFuture: null,
      colorToken: ['wood-haft', 'paper-cream', 'faction-red-world', 'food'],
      aliases: ['market_peronia']
    },
    'urban:market_chetos': {
      id: 'urban:market_chetos',
      nameES: 'Isla Chetos',
      class: 'prop-base',
      glyph: '🏧',
      glyphFuture: null,
      colorToken: ['struct-neutral', 'paper-white', 'faction-blue-world', 'metal-prop'],
      aliases: ['market_chetos']
    },
    // Viviendas urbanas capital (CANTERA prop casa faccion) — mesh: house-building.js
    'urban:house_franja': {
      id: 'urban:house_franja',
      nameES: 'Casa Franja',
      class: 'prop-base',
      glyph: '🏚️',
      glyphFuture: null,
      colorToken: ['paper-sign', 'metal-prop', 'faction-yellow-world', 'ground'],
      aliases: ['house_franja']
    },
    'urban:house_peronia': {
      id: 'urban:house_peronia',
      nameES: 'Casa Peronia',
      class: 'prop-base',
      glyph: '🏠',
      glyphFuture: null,
      colorToken: ['paper-cream', 'wood-haft', 'faction-red-world', 'flora-leaf'],
      aliases: ['house_peronia']
    },
    'urban:house_chetos': {
      id: 'urban:house_chetos',
      nameES: 'Casa Chetos',
      class: 'prop-base',
      glyph: '🏡',
      glyphFuture: null,
      colorToken: ['paper-white', 'struct-neutral', 'faction-blue-world', 'metal-prop'],
      aliases: ['house_chetos']
    },
    // Cabina de informes capital (CANTERA prop cabina informes) — mesh: info-booth-building.js
    'urban:info_booth_peronia': {
      id: 'urban:info_booth_peronia',
      nameES: 'Informes Peronia',
      class: 'prop-base',
      glyph: '📋',
      glyphFuture: null,
      colorToken: ['paper-cream', 'wood-haft', 'faction-red-world', 'paper-sign'],
      aliases: ['info_booth_peronia']
    },
    'urban:info_booth_chetos': {
      id: 'urban:info_booth_chetos',
      nameES: 'Informes Chetos',
      class: 'prop-base',
      glyph: '📋',
      glyphFuture: null,
      colorToken: ['struct-neutral', 'paper-white', 'faction-blue-world', 'metal-prop'],
      aliases: ['info_booth_chetos']
    },
    'urban:info_booth_franja': {
      id: 'urban:info_booth_franja',
      nameES: 'Informes Franja',
      class: 'prop-base',
      glyph: '📋',
      glyphFuture: null,
      colorToken: ['metal-prop', 'wood-prop', 'faction-yellow-world', 'paper-sign'],
      aliases: ['info_booth_franja']
    },
    // Máquinas de teletransporte capital (CANTERA prop cabina Argentek) — mesh: teleporter-building.js
    'urban:teleporter_peronia': {
      id: 'urban:teleporter_peronia',
      nameES: 'Cabina Argentek Peronia',
      class: 'prop-base',
      glyph: '🌀',
      glyphFuture: null,
      colorToken: ['wood-haft', 'faction-red-world', 'paper-cream', 'claim-amber'],
      aliases: ['teleporter_peronia']
    },
    'urban:teleporter_chetos': {
      id: 'urban:teleporter_chetos',
      nameES: 'Cabina Argentek Chetos',
      class: 'prop-base',
      glyph: '🌀',
      glyphFuture: null,
      colorToken: ['paper-white', 'struct-neutral', 'faction-blue-world', 'metal-prop'],
      aliases: ['teleporter_chetos']
    },
    'urban:teleporter_franja': {
      id: 'urban:teleporter_franja',
      nameES: 'Cabina Argentek Franja',
      class: 'prop-base',
      glyph: '🌀',
      glyphFuture: null,
      colorToken: ['res-stone', 'metal-prop', 'faction-yellow-world', 'claim-amber'],
      aliases: ['teleporter_franja']
    },
    'urban:sanctuary_peronia': {
      id: 'urban:sanctuary_peronia',
      nameES: 'Santuario de Efita',
      class: 'prop-base',
      glyph: '🕯️',
      glyphFuture: null,
      colorToken: ['accent-red', 'paper-cream', 'claim-amber', 'paper-sign'],
      aliases: ['sanctuary_peronia']
    },
    'urban:sanctuary_chetos': {
      id: 'urban:sanctuary_chetos',
      nameES: 'Santuario de Jebús',
      class: 'prop-base',
      glyph: '✨',
      glyphFuture: null,
      colorToken: ['paper-white', 'faction-blue-world', 'struct-neutral', 'metal-prop'],
      aliases: ['sanctuary_chetos']
    },
    'urban:sanctuary_franja': {
      id: 'urban:sanctuary_franja',
      nameES: 'Santuario del Guachito',
      class: 'prop-base',
      glyph: '🎀',
      glyphFuture: null,
      colorToken: ['accent-red', 'faction-yellow-world', 'faction-blue-world', 'wood-prop'],
      aliases: ['sanctuary_franja']
    },
    'enemy:spawn': { id: 'enemy:spawn', nameES: 'Spawn enemigo', class: 'ui-meta', glyph: '👾', glyphFuture: null, colorToken: 'zone-spawn' },
    'erase:erase': { id: 'erase:erase', nameES: 'Sacar', class: 'ui-meta', glyph: '❌', glyphFuture: null, colorToken: 'zone-damage' },

    // Papeles / bandos / zonas / cuerpos (lectura simbólica)
    'paper:dni': { id: 'paper:dni', nameES: 'DNI', class: 'papel', glyph: '🪪', glyphFuture: null, colorToken: 'paper-cream' },
    'bando:neutro': { id: 'bando:neutro', nameES: 'Sin bando', class: 'bando', glyph: '', glyphFuture: null, colorToken: 'bando-neutro' },
    'bando:peronia': { id: 'bando:peronia', nameES: 'Peronia', class: 'bando', glyph: '', glyphFuture: null, colorToken: ['faction-red-ui', 'faction-red-world'] },
    'bando:chetoslovaquia': { id: 'bando:chetoslovaquia', nameES: 'Chetoslovaquia', class: 'bando', glyph: '', glyphFuture: null, colorToken: ['faction-blue-ui', 'faction-blue-world'] },
    'bando:franja': { id: 'bando:franja', nameES: 'Franja Degrassa', class: 'bando', glyph: '', glyphFuture: null, colorToken: ['faction-yellow-ui', 'faction-yellow-world'] },
    'faction:red': { id: 'faction:red', nameES: 'Rojos', class: 'bando', glyph: '', glyphFuture: null, colorToken: 'faction-red-world' },
    'faction:blue': { id: 'faction:blue', nameES: 'Azules', class: 'bando', glyph: '', glyphFuture: null, colorToken: 'faction-blue-world' },
    'faction:yellow': { id: 'faction:yellow', nameES: 'Amarillos', class: 'bando', glyph: '', glyphFuture: null, colorToken: 'faction-yellow-world' },

    // --- monedas faccionales (economía de mercado) ---
    'currency:peronia': { id: 'currency:peronia', nameES: 'Peronio', class: 'moneda', glyph: '₱', glyphFuture: null, colorToken: 'faction-red-ui', aliases: ['peronio', 'peronios'] },
    'currency:chetoslovakia': { id: 'currency:chetoslovakia', nameES: 'Chetodólar', class: 'moneda', glyph: 'C$', glyphFuture: null, colorToken: 'faction-blue-ui', aliases: ['chetodolar', 'chetodolares'] },
    'currency:franjaDegrassa': { id: 'currency:franjaDegrassa', nameES: 'Grasso', class: 'moneda', glyph: 'G$', glyphFuture: null, colorToken: 'faction-yellow-ui', aliases: ['grasso', 'grassos'] },
    'zone:heal': { id: 'zone:heal', nameES: 'Zona cura', class: 'zona', glyph: '', glyphFuture: null, colorToken: 'zone-heal' },
    'zone:spawn': { id: 'zone:spawn', nameES: 'Zona spawn', class: 'zona', glyph: '', glyphFuture: null, colorToken: 'zone-spawn' },
    'zone:damage': { id: 'zone:damage', nameES: 'Zona daño', class: 'zona', glyph: '', glyphFuture: null, colorToken: 'zone-damage' },
    claim_ring: { id: 'claim_ring', nameES: 'Área de base', class: 'zona', glyph: '', glyphFuture: null, colorToken: 'claim-amber' },
    'fauna:neural': { id: 'fauna:neural', nameES: 'Fauna neural', class: 'criatura', glyph: '', glyphFuture: null, colorToken: 'fauna' }
  };

  /**
   * Contrato capitales (CANTERA/PROPS/CONTRATO-gov-capitales.md):
   * Conurbano Profundo/Peronia → middle/municipio
   * Cheto Hills/Chetos → luxury/trámites
   * Villa Esperanza/Franja → ruined/cerrado
   */
  var GOV_BUILDING_VARIANT_BY_PLACE = {
    conurbano: 'middle',
    lujania: 'middle',
    chetohills: 'luxury',
    esperanza: 'ruined'
  };
  var GOV_BUILDING_ROLE_BY_VARIANT = {
    middle: 'municipio',
    luxury: 'tramites',
    ruined: 'cerrado'
  };
  var GOV_BUILDING_VARIANT_BY_FACTION = {
    peronia: 'middle',
    red: 'middle',
    chetoslovakia: 'luxury',
    blue: 'luxury',
    franjaDegrassa: 'ruined',
    franjadegrassa: 'ruined',
    yellow: 'ruined'
  };

  function govBuildingVariantForPlace(placeId) {
    if (!placeId) return null;
    var k = String(placeId).trim().toLowerCase();
    return GOV_BUILDING_VARIANT_BY_PLACE[k] || null;
  }

  function govBuildingVariantForFaction(factionKey) {
    if (!factionKey) return null;
    var k = String(factionKey).trim().toLowerCase();
    return GOV_BUILDING_VARIANT_BY_FACTION[k] || null;
  }

  function govBuildingRoleForVariant(variant) {
    if (!variant) return null;
    return GOV_BUILDING_ROLE_BY_VARIANT[variant] || null;
  }

  var _aliasIndex = null;

  function rebuildAliasIndex() {
    _aliasIndex = Object.create(null);
    Object.keys(IDENTITY).forEach(function (k) {
      var e = IDENTITY[k];
      _aliasIndex[k] = e;
      if (e.id && e.id !== k) _aliasIndex[e.id] = e;
      var a = e.aliases;
      if (a) for (var i = 0; i < a.length; i++) _aliasIndex[a[i]] = e;
    });
  }
  rebuildAliasIndex();

  function identityGet(id) {
    if (id == null || id === '') return null;
    var s = String(id);
    var e = _aliasIndex[s];
    if (e) return e;
    // pick keys "item:pistol" → pistol
    var colon = s.indexOf(':');
    if (colon >= 0) {
      e = _aliasIndex[s];
      if (e) return e;
      var tail = s.slice(colon + 1);
      e = _aliasIndex[tail];
      if (e) return e;
      // item:pistolAmmo already full id with prefix kind
      e = _aliasIndex[s.slice(0, colon) === 'item' ? tail : s];
      if (e) return e;
    }
    return null;
  }

  function identityGlyph(id, fallback) {
    var e = identityGet(id);
    if (e && e.glyph) return e.glyph;
    if (arguments.length >= 2) return fallback;
    return '❔';
  }

  function identityNameES(id, fallback) {
    var e = identityGet(id);
    if (e && e.nameES) return e.nameES;
    if (arguments.length >= 2) return fallback;
    return String(id || '');
  }

  /** Resolve creator pick "item:hammer" / "node:metal" / "prop:workbench". */
  function identityGlyphForPick(pick, fallback) {
    if (!pick) return (arguments.length >= 2) ? fallback : '❔';
    var e = identityGet(pick);
    if (e && e.glyph) return e.glyph;
    var colon = String(pick).indexOf(':');
    if (colon >= 0) {
      var kind = pick.slice(0, colon);
      var id = pick.slice(colon + 1);
      if (kind === 'prop' && id === 'workbench') return identityGlyph('workbench', fallback);
      if (kind === 'item') return identityGlyph(id, fallback);
      if (kind === 'node') return identityGlyph('node:' + id, fallback);
      if (kind === 'block') return identityGlyph('block:' + id, fallback);
      if (kind === 'struct') return identityGlyph('struct:' + id, fallback);
      if (kind === 'enemy') return identityGlyph('enemy:' + id, fallback);
      if (kind === 'erase') return identityGlyph('erase:erase', fallback);
      return identityGlyph(id, fallback);
    }
    return identityGlyph(pick, fallback);
  }

  /** Línea "🪵 n · 🪨 n · ⚙️ n" para chips de base/almacén. */
  function identityResLine(totals) {
    totals = totals || {};
    return identityGlyph('wood', '🪵') + ' ' + (totals.wood || 0) +
      ' · ' + identityGlyph('stone', '🪨') + ' ' + (totals.stone || 0) +
      ' · ' + identityGlyph('metal', '⚙️') + ' ' + (totals.metal || 0);
  }

  // --- Color bible (§2 / flavor) — canónico; meshes legacy pueden diferir hasta art pass ---
  // Facciones: DOS roles (world shirt vs UI accent). No unificar a un solo hex.
  /** @type {Object.<string, {hex:number, css:string, role?:string}>} */
  var COLOR = {
    // Recursos (tint simbólico; VFX HARD_TINT como ancla)
    'res-wood': { hex: 0x8B6B4A, css: '#8B6B4A', role: 'world' },
    'res-stone': { hex: 0x8D9094, css: '#8D9094', role: 'world' },
    'res-metal': { hex: 0x6B7278, css: '#6B7278', role: 'world' },
    // Base / claim
    'claim-amber': { hex: 0xffb300, css: '#ffb300', role: 'shared' },
    // Facciones mundo (shirt / zonas / tótem)
    'faction-red-world': { hex: 0xa53a3a, css: '#a53a3a', role: 'world' },
    'faction-blue-world': { hex: 0x3a5a8a, css: '#3a5a8a', role: 'world' },
    'faction-yellow-world': { hex: 0xd6b73a, css: '#d6b73a', role: 'world' },
    // Alias cortos → world (IDENTITY colorToken / FACTION_SHIRT)
    'faction-red': { hex: 0xa53a3a, css: '#a53a3a', role: 'world' },
    'faction-blue': { hex: 0x3a5a8a, css: '#3a5a8a', role: 'world' },
    'faction-yellow': { hex: 0xd6b73a, css: '#d6b73a', role: 'world' },
    // Facciones UI (menu-flavor data-bando)
    'faction-red-ui': { hex: 0xc53a27, css: '#c53a27', role: 'ui' },
    'faction-blue-ui': { hex: 0x3b6fe0, css: '#3b6fe0', role: 'ui' },
    'faction-yellow-ui': { hex: 0xd3a928, css: '#d3a928', role: 'ui' },
    'bando-neutro': { hex: 0x7dd34a, css: '#7dd34a', role: 'ui' },
    // Zonas
    'zone-heal': { hex: 0x4caf50, css: '#4caf50', role: 'world' },
    'zone-spawn': { hex: 0xff9800, css: '#ff9800', role: 'world' },
    'zone-damage': { hex: 0xf44336, css: '#f44336', role: 'world' },
    // Cuerpo / props
    'skin': { hex: 0xc4a574, css: '#c4a574', role: 'world' },
    'wood-haft': { hex: 0x8B5A2B, css: '#8B5A2B', role: 'world' },
    'metal-tool': { hex: 0x9aa2ab, css: '#9aa2ab', role: 'world' },
    'metal-gun': { hex: 0x7c828a, css: '#7c828a', role: 'world' },
    'wood-prop': { hex: 0x6b4a2a, css: '#6b4a2a', role: 'world' },
    'metal-prop': { hex: 0x6d7278, css: '#6d7278', role: 'world' },
    'struct-neutral': { hex: 0x808080, css: '#808080', role: 'world' },
    'gold-key': { hex: 0xffd700, css: '#ffd700', role: 'world' },
    'toxin': { hex: 0x3d8b3d, css: '#3d8b3d', role: 'world' },
    'food': { hex: 0xc4a574, css: '#c4a574', role: 'world' },
    'flame': { hex: 0xff6600, css: '#ff6600', role: 'world' },
    'ammo-box': { hex: 0x5a5a5a, css: '#5a5a5a', role: 'world' },
    'gear-bag': { hex: 0x3d5a3d, css: '#3d5a3d', role: 'world' },
    'paper-cream': { hex: 0xf4efe4, css: '#f4efe4', role: 'ui' },
    'paper-sign': { hex: 0xd9cbb5, css: '#d9cbb5', role: 'world' },
    'paper-white': { hex: 0xf5f5f5, css: '#f5f5f5', role: 'world' },
    'accent-red': { hex: 0xff4444, css: '#ff4444', role: 'shared' },
    // HUD retro
    'ok-green': { hex: 0x33ff66, css: '#33ff66', role: 'ui' },
    'ok-green-world': { hex: 0x4caf50, css: '#4caf50', role: 'world' },
    'rg-amber': { hex: 0xffb300, css: '#ffb300', role: 'ui' },
    'rg-bg': { hex: 0x0b0e0b, css: '#0b0e0b', role: 'ui' },
    'rg-panel': { hex: 0x12160f, css: '#12160f', role: 'ui' },
    'rg-ink': { hex: 0xd6ffd6, css: '#d6ffd6', role: 'ui' },
    'ground': { hex: 0x558855, css: '#558855', role: 'world' },
    'fauna': { hex: 0x66ff99, css: '#66ff99', role: 'world' },
    'flora-leaf': { hex: 0x3f7a35, css: '#3f7a35', role: 'world' },
    // Floor tiles (CANTERA tiles v2 → 00-floors.js)
    'floor-dirt': { hex: 0x7a5c3a, css: '#7a5c3a', role: 'world' },
    'floor-dry-grass': { hex: 0x8a8a4a, css: '#8a8a4a', role: 'world' },
    'floor-mud': { hex: 0x4a3a2a, css: '#4a3a2a', role: 'world' },
    'floor-asphalt': { hex: 0x3a3a3e, css: '#3a3a3e', role: 'world' },
    'floor-plaza': { hex: 0xc8c0a8, css: '#c8c0a8', role: 'world' },
    'floor-sand': { hex: 0xc8b878, css: '#c8b878', role: 'world' }
  };

  function colorEntry(token) {
    if (token == null || token === '') return null;
    if (Object.prototype.toString.call(token) === '[object Array]') {
      return colorEntry(token[0]);
    }
    return COLOR[String(token)] || null;
  }

  /** Hex numérico Three.js (0xRRGGBB). */
  function identityColor(token, fallbackHex) {
    var e = colorEntry(token);
    if (e) return e.hex;
    if (arguments.length >= 2) return fallbackHex;
    return 0xffffff;
  }

  /** String CSS #rrggbb. */
  function identityColorCss(token, fallbackCss) {
    var e = colorEntry(token);
    if (e) return e.css;
    if (arguments.length >= 2) return fallbackCss;
    return '#ffffff';
  }

  // --- Material factory (Three.js) — puerta única para pintar meshes ---
  // Requiere THREE global (CDN antes de 00-identity en index.html).
  // Cachea por token+params. Para mutar un mesh usá .clone().
  var MATERIAL_SPEC = {
    'res-wood': { roughness: 0.7, metalness: 0 },
    'res-stone': { roughness: 0.5, metalness: 0.1 },
    'res-metal': { roughness: 0.3, metalness: 0.8 },
    'claim-amber': { roughness: 0.8, metalness: 0.05 },
    'skin': { roughness: 0.9, metalness: 0 },
    'wood-haft': { roughness: 0.85, metalness: 0 },
    'metal-tool': { roughness: 0.35, metalness: 0.85 },
    'metal-gun': { roughness: 0.35, metalness: 0.8 },
    'wood-prop': { roughness: 0.85, metalness: 0 },
    'metal-prop': { roughness: 0.4, metalness: 0.75 },
    'struct-neutral': { roughness: 0.6, metalness: 0.15 },
    'gold-key': { roughness: 0.35, metalness: 0.7 },
    'food': { roughness: 0.9, metalness: 0 },
    'toxin': { roughness: 0.35, metalness: 0.05 },
    'ammo-box': { roughness: 0.6, metalness: 0.3 },
    'paper-white': { roughness: 0.9, metalness: 0 },
    'paper-cream': { roughness: 0.85, metalness: 0 },
    'paper-sign': { roughness: 0.75, metalness: 0 },
    'accent-red': { roughness: 0.8, metalness: 0 },
    'fauna': { roughness: 0.5, metalness: 0 },
    'gear-bag': { roughness: 0.85, metalness: 0.05 },
    'ground': { roughness: 0.95, metalness: 0 },
    'ok-green-world': { roughness: 0.45, metalness: 0.2 },
    'flora-leaf': { roughness: 0.9, metalness: 0 },
    'floor-dirt': { roughness: 1, metalness: 0 },
    'floor-dry-grass': { roughness: 1, metalness: 0 },
    'floor-mud': { roughness: 1, metalness: 0 },
    'floor-asphalt': { roughness: 0.95, metalness: 0.02 },
    'floor-plaza': { roughness: 0.9, metalness: 0.02 },
    'floor-sand': { roughness: 1, metalness: 0 }
  };

  var _matCache = Object.create(null);
  var _basicMatCache = Object.create(null);

  function materialSpec(token) {
    var e = colorEntry(token);
    var spec = MATERIAL_SPEC[token] || {};
    return {
      token: token,
      color: e ? e.hex : 0xffffff,
      css: e ? e.css : '#ffffff',
      roughness: spec.roughness != null ? spec.roughness : 0.7,
      metalness: spec.metalness != null ? spec.metalness : 0
    };
  }

  /**
   * MeshStandardMaterial compartido por token.
   * @param {string} token COLOR key (ej. 'res-wood')
   * @param {{roughness?:number, metalness?:number, flatShading?:boolean, side?:number, fallbackHex?:number}} [opts]
   */
  function materialFromToken(token, opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || !THREE.MeshStandardMaterial) {
      throw new Error('materialFromToken: THREE.MeshStandardMaterial missing');
    }
    var base = materialSpec(token);
    var color = identityColor(token, opts.fallbackHex != null ? opts.fallbackHex : base.color);
    var roughness = opts.roughness != null ? opts.roughness : base.roughness;
    var metalness = opts.metalness != null ? opts.metalness : base.metalness;
    var flat = !!opts.flatShading;
    var side = opts.side != null ? opts.side : THREE.FrontSide;
    var key = String(token) + '|S|' + color + '|' + roughness + '|' + metalness + '|' + (flat ? 1 : 0) + '|' + side;
    if (_matCache[key]) return _matCache[key];
    var mat = new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness,
      metalness: metalness,
      flatShading: flat,
      side: side
    });
    _matCache[key] = mat;
    return mat;
  }

  /** Clone listo para mutar (placement, damage tint, etc.). */
  function materialCloneFromToken(token, opts) {
    return materialFromToken(token, opts).clone();
  }

  /**
   * MeshBasicMaterial para overlays (claim ring, etc.).
   * @param {string} token
   * @param {{opacity?:number, transparent?:boolean, side?:number, depthWrite?:boolean, fallbackHex?:number}} [opts]
   */
  function basicMaterialFromToken(token, opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || !THREE.MeshBasicMaterial) {
      throw new Error('basicMaterialFromToken: THREE.MeshBasicMaterial missing');
    }
    var color = identityTint(token, opts.fallbackHex != null ? opts.fallbackHex : 0xffffff);
    var opacity = opts.opacity != null ? opts.opacity : 1;
    var transparent = opts.transparent != null ? !!opts.transparent : opacity < 1;
    var side = opts.side != null ? opts.side : THREE.FrontSide;
    var depthWrite = opts.depthWrite != null ? !!opts.depthWrite : !transparent;
    var key = String(token) + '|B|' + color + '|' + opacity + '|' + (transparent ? 1 : 0) + '|' + side + '|' + (depthWrite ? 1 : 0);
    if (_basicMatCache[key]) return _basicMatCache[key];
    var mat = new THREE.MeshBasicMaterial({
      color: color,
      opacity: opacity,
      transparent: transparent,
      side: side,
      depthWrite: depthWrite
    });
    _basicMatCache[key] = mat;
    return mat;
  }

  /** Tint numérico para VFX/partículas (mismo COLOR que los meshes). */
  function identityTint(token, fallbackHex) {
    return identityColor(token, fallbackHex);
  }

  global.IDENTITY = IDENTITY;
  global.COLOR = COLOR;
  global.MATERIAL_SPEC = MATERIAL_SPEC;
  global.GOV_BUILDING_VARIANT_BY_PLACE = GOV_BUILDING_VARIANT_BY_PLACE;
  global.GOV_BUILDING_ROLE_BY_VARIANT = GOV_BUILDING_ROLE_BY_VARIANT;
  global.GOV_BUILDING_VARIANT_BY_FACTION = GOV_BUILDING_VARIANT_BY_FACTION;
  global.govBuildingVariantForPlace = govBuildingVariantForPlace;
  global.govBuildingVariantForFaction = govBuildingVariantForFaction;
  global.govBuildingRoleForVariant = govBuildingRoleForVariant;
  global.identityGet = identityGet;
  global.identityGlyph = identityGlyph;
  global.identityNameES = identityNameES;
  global.identityGlyphForPick = identityGlyphForPick;
  global.identityResLine = identityResLine;
  global.identityColor = identityColor;
  global.identityColorCss = identityColorCss;
  global.identityTint = identityTint;
  global.materialSpec = materialSpec;
  global.materialFromToken = materialFromToken;
  global.materialCloneFromToken = materialCloneFromToken;
  global.basicMaterialFromToken = basicMaterialFromToken;
  global.identityRebuildAliasIndex = rebuildAliasIndex;
})(typeof window !== 'undefined' ? window : this);

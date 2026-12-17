// js/00-look-gov.js — LOOK registry para gov_building (capitales).
// LOAD: after 00-look-catalog.js. Near mesh = createGovBuilding (36-gov-building.js) en runtime.
(function (global) {
  'use strict';

  var LOOK = global.LOOK || (global.LOOK = {});

  function govGrid(variant) {
    var W = 24;
    var H = 16;
    var rows = [];
    var y;
    var x;
    for (y = 0; y < H; y++) {
      var r = '';
      for (x = 0; x < W; x++) {
        var ch = '.';
        if (y >= H - 2) ch = 'p';
        else if (y >= 4 && y < H - 2 && x >= 2 && x < W - 2) ch = 'w';
        if (y >= 5 && y < H - 3 && (x === 4 || x === 9 || x === 14 || x === 19)) ch = 'c';
        if (y >= H - 6 && y < H - 2 && x >= 10 && x <= 13) ch = 'd';
        if (y >= 2 && y <= 4 && x >= 3 && x < W - 3) ch = 'r';
        if (y === 1 && x >= 6 && x < W - 6) ch = 'r';
        if (y === 0 && x >= 10 && x <= 13) ch = 'f';
        if (variant === 'luxury' && y === 6 && x >= 5 && x <= 18) ch = 't';
        if (variant === 'ruined' && y < 8 && x > 16 && x < 22 && y > 3) ch = '.';
        if (variant === 'ruined' && y === 5 && x >= 3 && x <= 6) ch = '.';
        r += ch;
      }
      rows.push(r);
    }
    return rows;
  }

  var PAL = {
    middle: {
      w: { token: 'struct-neutral', fallback: 0x6a6e58 },
      c: { token: 'res-stone', fallback: 0x8a8e70 },
      p: { token: 'res-stone', fallback: 0x5a5e48 },
      d: { token: 'metal-prop', fallback: 0x3a3a3a },
      r: { token: 'metal-prop', fallback: 0x4a4e40 },
      f: { token: 'faction-red-world', fallback: 0xcc4444 },
      t: { token: 'ammo-box', fallback: 0x888866 }
    },
    luxury: {
      w: { token: 'paper-cream', fallback: 0xe8dcc8 },
      c: { token: 'gold-key', fallback: 0xd4af37 },
      p: { token: 'paper-cream', fallback: 0xd0c4a8 },
      d: { token: 'wood-prop', fallback: 0x5a3a20 },
      r: { token: 'struct-neutral', fallback: 0x5a5a5a },
      f: { token: 'faction-blue-world', fallback: 0x4488ff },
      t: { token: 'gold-key', fallback: 0xd4af37 }
    },
    ruined: {
      w: { token: 'res-stone', fallback: 0x6a5a4a },
      c: { token: 'accent-red', fallback: 0x8a4a3a },
      p: { token: 'res-stone', fallback: 0x5a4a3a },
      d: { token: 'metal-prop', fallback: 0x2a2a2a },
      r: { token: 'wood-prop', fallback: 0x4a3a30 },
      f: { token: 'faction-yellow-world', fallback: 0x884422 },
      t: { token: 'accent-red', fallback: 0xaa3333 }
    }
  };

  function registerGov(id, variant) {
    LOOK[id] = {
      id: id,
      identityId: 'gov_building',
      variant: variant,
      mode: 'govBuildingProp',
      renderMode: 'govBuildingProp',
      // Siempre createGovBuilding (near=far). view2d solo para iconos HUD.
      lod: false,
      collide: true,
      collideW: 16.5,
      collideH: 10,
      collideD: 13,
      size: 14,
      view2d: {
        mode: 'billboard2d',
        width: 18,
        height: 12,
        grid: govGrid(variant),
        palette: PAL[variant] || PAL.middle
      }
    };
  }

  registerGov('gov_building', 'middle');
  registerGov('gov_building_luxury', 'luxury');
  registerGov('gov_building_ruined', 'ruined');
  // Aliases contrato capitales
  LOOK.municipio = LOOK.gov_building;
  LOOK.tramites = LOOK.gov_building_luxury;
  LOOK.cerrado = LOOK.gov_building_ruined;
  LOOK['struct:gov_building'] = LOOK.gov_building;
  LOOK['struct:municipio'] = LOOK.gov_building;

  function meshGovNearFromLook(id) {
    var def = (typeof lookGet === 'function') ? lookGet(id) : LOOK[id];
    if (!def || def.renderMode !== 'govBuildingProp') return null;
    if (typeof createGovBuilding !== 'function') return null;
    var g = createGovBuilding(def.variant || 'middle');
    if (!g) return null;
    g.userData.lookId = def.id;
    g.userData.lookMode = 'govBuildingProp';
    g.userData.identityId = 'gov_building';
    return g;
  }

  var _meshNearBase = global.meshNearFromLook;
  global.meshNearFromLook = function (id) {
    var gov = meshGovNearFromLook(id);
    if (gov) return gov;
    return _meshNearBase ? _meshNearBase(id) : null;
  };

  function lookIdForGovVariant(variant) {
    if (variant === 'luxury' || variant === 'tramites') return 'gov_building_luxury';
    if (variant === 'ruined' || variant === 'cerrado') return 'gov_building_ruined';
    return 'gov_building';
  }

  global.meshGovNearFromLook = meshGovNearFromLook;
  global.lookIdForGovVariant = lookIdForGovVariant;

  try {
    console.info('[LOOK] gov_building registered', ['gov_building', 'gov_building_luxury', 'gov_building_ruined'].join(', '));
  } catch (e) {}
})(typeof window !== 'undefined' ? window : this);

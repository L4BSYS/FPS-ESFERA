// js/assets/look-urban-teleporter.js — LOOK far/icon máquina de teletransporte; near = createTeleporterMachine.
// LOAD: core, after look-urban-info.js. Builder: campaign teleporter-building.js.
// Far: gridFar estático (billboard) + layers pixel para el fallback 25D.
(function (global) {
  "use strict";

  var LOOK = global.LOOK || (global.LOOK = {});

  function registerTeleporterLook(def) {
    if (!def || !def.id) return;
    def.identityId = def.identityId || def.id;
    def.renderMode = "urbanTeleporterProp";
    def.lod = def.lodDistance || 22;
    LOOK[def.id] = def;
    var bare = String(def.id).replace(/^urban:/, "");
    if (bare && !LOOK[bare]) LOOK[bare] = def;
  }

  registerTeleporterLook({
    id: 'urban:teleporter_peronia',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 2.6, h: 3.15, d: 2.2 },
    pixelSize: 0.22,
    collideRadius: 1.7,
    variant: 'peronia',
    palette: {
      '.': null,
      'R': { token: 'faction-red-world', fallback: 0xc42b2b },
      'r': { token: 'accent-red', fallback: 0x8e2418 },
      'C': { token: 'paper-cream', fallback: 0xe6dcc2 },
      'W': { token: 'wood-prop', fallback: 0x6d4726 },
      'w': { token: 'wood-haft', fallback: 0x9b6b3b },
      'M': { token: 'metal-prop', fallback: 0x5c636b },
      'A': { token: 'claim-amber', fallback: 0xc88a28 },
      'D': { token: 'metal-gun', fallback: 0x2c3038 },
      'G': { token: 'ground', fallback: 0x585e54 }
    },
    gridFar: [
      '.....RRRRRR.....',
      '....RrAAAArR....',
      '....RCCCCCCR....',
      '...RRCMDDMCRR...',
      '...RRCMCCMCRR...',
      '...RRCCCCCCRR...',
      '....RCCCCCCR....',
      '...RRRRRRRRRR...',
      '...MWWWWWWWWM...',
      '..GWWWWWWWWWWG..'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '................',
          '....MMMMMMMM....',
          '...MWWWWWWWWM...',
          '...MWCCCCCCWM...',
          '...MWCDDDDCWM...',
          '...MWCCCCCCWM...',
          '....WWWWWWWW....',
          '...WWWWWWWWWW...',
          '..GGGGGGGGGGGG..'
        ]
      },
      {
        zOffset: 0.08,
        grid: [
          '.....RRRRRR.....',
          '....RrAAAArR....',
          '....RRRRRRRR....',
          '....RCWCCCWR....',
          '....RCDDDDCR....',
          '....RCAACACR....',
          '.....RRRRRR.....',
          '......RCCR......',
          '.......AA.......',
          '................'
        ]
      }
    ]
  });

  registerTeleporterLook({
    id: 'urban:teleporter_chetos',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 2.6, h: 3.15, d: 2.2 },
    pixelSize: 0.22,
    collideRadius: 1.7,
    variant: 'chetos',
    palette: {
      '.': null,
      'B': { token: 'faction-blue-world', fallback: 0x2d6fd6 },
      'L': { token: 'faction-blue-ui', fallback: 0x7ac4ff },
      'W': { token: 'paper-white', fallback: 0xf4efe4 },
      'S': { token: 'struct-neutral', fallback: 0xb8bcc2 },
      'M': { token: 'metal-prop', fallback: 0x5c636b },
      'D': { token: 'metal-gun', fallback: 0x2c3038 },
      'A': { token: 'claim-amber', fallback: 0xc88a28 },
      'G': { token: 'struct-neutral', fallback: 0xb8bcc2 }
    },
    gridFar: [
      '......BBBB......',
      '......BLLB......',
      '....BBWWWWBB....',
      '....BWWDDWWB....',
      '....BWWBBWWB....',
      '....BWWWWWWB....',
      '.....BWWWWB.....',
      '....BBBBBBBB....',
      '...BMWWWWWWMB...',
      '..GSSSSSSSSSSG..'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '................',
          '....MMMMMMMM....',
          '...MSWWWWWWSM...',
          '...MSWDDDDWSM...',
          '...MSWWWWWWSM...',
          '...MSWWWWWWSM...',
          '....WWWWWWWW....',
          '...SWWWWWWWWS...',
          '..GGGGGGGGGGGG..'
        ]
      },
      {
        zOffset: 0.08,
        grid: [
          '......BBBB......',
          '......BLLB......',
          '......BBBB......',
          '....BBWWWWBB....',
          '....BWLLLLWB....',
          '....BWLDDLWB....',
          '....BWLLLLWB....',
          '.....BWWWWB.....',
          '.......LL.......',
          '................'
        ]
      }
    ]
  });

  registerTeleporterLook({
    id: 'urban:teleporter_franja',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 2.6, h: 3.15, d: 2.2 },
    pixelSize: 0.22,
    collideRadius: 1.7,
    variant: 'franja',
    palette: {
      '.': null,
      'Y': { token: 'faction-yellow-world', fallback: 0xd8b428 },
      'A': { token: 'claim-amber', fallback: 0xc88a28 },
      'r': { token: 'accent-red', fallback: 0x8e2418 },
      'M': { token: 'metal-prop', fallback: 0x5c636b },
      'm': { token: 'metal-gun', fallback: 0x2c3038 },
      'S': { token: 'res-stone', fallback: 0x8d8f91 },
      'W': { token: 'paper-sign', fallback: 0xd8c398 },
      'D': { token: 'metal-gun', fallback: 0x2c3038 },
      'G': { token: 'ground', fallback: 0x585e54 }
    },
    gridFar: [
      '.......M........',
      '......YAM.......',
      '....SSSSSSSS....',
      '....SMYAAYMS....',
      '....SMWDDWMS....',
      '....SMWAAWMS....',
      '.....SMYYMS.....',
      '....SSSSSSSS....',
      '...SMMSSSSMMS...',
      '..GGGGGGGGGGGG..'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '.......M........',
          '....MMMMMMMM....',
          '...MSWWWWWWSM...',
          '...MSWDDDDWSM...',
          '...MSWWWWWWSM...',
          '...MSWWWWWWSM...',
          '....SMSSSSMS....',
          '...SSSSSSSSSS...',
          '..GGGGGGGGGGGG..'
        ]
      },
      {
        zOffset: 0.08,
        grid: [
          '.......A........',
          '.......M........',
          '.....YYYYYY.....',
          '....YYYYYYYY....',
          '....YSDDDDSY....',
          '....YSAAAAYS....',
          '....YSYDDYSY....',
          '.....YYYYYY.....',
          '.......AA.......',
          '................'
        ]
      }
    ]
  });

  function teleporterVariantFromId(id) {
    var s = String(id || '');
    if (s.indexOf('franja') >= 0) return 'franja';
    if (s.indexOf('peronia') >= 0) return 'peronia';
    if (s.indexOf('chetos') >= 0) return 'chetos';
    return null;
  }

  function meshTeleporterNearFromLook(id) {
    var def = (typeof lookGet === 'function') ? lookGet(id) : LOOK[id];
    if (!def || def.renderMode !== 'urbanTeleporterProp') return null;
    if (typeof createTeleporterMachine !== 'function') return null;
    var variant = def.variant || teleporterVariantFromId(def.id);
    if (!variant) return null;
    var g = createTeleporterMachine(variant);
    if (!g) return null;
    g.userData.lookId = def.id;
    g.userData.lookMode = 'urbanTeleporterProp';
    g.userData.identityId = def.identityId || def.id;
    return g;
  }

  var _meshNearBase = global.meshNearFromLook;
  global.meshNearFromLook = function (id) {
    var m = meshTeleporterNearFromLook(id);
    if (m) return m;
    return _meshNearBase ? _meshNearBase(id) : null;
  };

  global.meshTeleporterNearFromLook = meshTeleporterNearFromLook;
  global.lookIdForTeleporterVariant = function (variant) {
    if (variant === 'franja') return 'urban:teleporter_franja';
    if (variant === 'peronia') return 'urban:teleporter_peronia';
    if (variant === 'chetos') return 'urban:teleporter_chetos';
    return null;
  };

  try {
    console.info('[LOOK] urban teleporters registered',
      ['urban:teleporter_peronia', 'urban:teleporter_chetos', 'urban:teleporter_franja'].join(', '));
  } catch (e) {}
})(typeof window !== "undefined" ? window : this);

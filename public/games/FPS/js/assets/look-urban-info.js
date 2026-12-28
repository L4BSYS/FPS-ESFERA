// js/assets/look-urban-info.js — LOOK far/icon cabina informes; near = createInfoBooth.
// LOAD: after look-urban.js / look-urban-houses.js. Builder: campaign info-booth-building.js.
// Far v1: static gridFar (no multi-layer parallax at runtime).
(function (global) {
  "use strict";

  var LOOK = global.LOOK || (global.LOOK = {});

  function registerInfoBoothLook(def) {
    if (!def || !def.id) return;
    def.identityId = def.identityId || def.id;
    def.renderMode = "urbanInfoBoothProp";
    def.lod = def.lodDistance || 22;
    LOOK[def.id] = def;
    var bare = String(def.id).replace(/^urban:/, "");
    if (bare && !LOOK[bare]) LOOK[bare] = def;
  }

  registerInfoBoothLook({
    id: 'urban:info_booth_peronia',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 3.8, h: 3.3, d: 2.8 },
    pixelSize: 0.25,
    collideRadius: 2.0,
    variant: 'peronia',
    palette: {
      'W': { token: 'wood-prop', fallback: 0x6d4726 },
      'H': { token: 'wood-haft', fallback: 0x9b6b3b },
      'C': { token: 'paper-cream', fallback: 0xe6dcc2 },
      'P': { token: 'paper-sign', fallback: 0xd8c398 },
      'R': { token: 'faction-red-world', fallback: 0xc42b2b },
      'A': { token: 'accent-red', fallback: 0xb83232 },
      'S': { token: 'skin', fallback: 0xd6a682 },
      'F': { token: 'food', fallback: 0xd66838 },
      'D': { token: 'metal-gun', fallback: 0x2c3038 }
    },
    // gridFar = body/front composite from sketch (static far, no parallax)
    gridFar: [
      '..PPPPPPPPPPPP..',
      '..PAAAPAAAPAAAP.',
      '.RRCCRRCCRRCCRR.',
      '.CCCC.SSSS.CCCC.',
      '.CCCC.RRRR.CCCC.',
      '.CCCHHHHHHHHCCC.',
      '.WWWWCCCCCCWWWW.',
      '.WWWWWWWWWWWWWW.',
      'WWWWWWWWWWWWWWWW'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '................',
          '.HHHHHHHHHHHHHH.',
          '.CCCCCCCCCCCCCC.',
          '.CCCC......CCCC.',
          '.CCCC......CCCC.',
          '.CCCC......CCCC.',
          '.CCCC......CCCC.',
          '.CCCHHHHHHHHCCC.',
          '.WWWWWWWWWWWWWW.',
          '.WWWWCCCCCCWWWW.',
          '.WWWWWWWWWWWWWW.',
          '.WWWWWWWWWWWWWW.',
          'WWWWWWWWWWWWWWWW'
        ]
      },
      {
        zOffset: 0.06,
        grid: [
          '..PPPPPPPPPPPP..',
          '..PAAAPAAAPAAAP.',
          '..PPPPPPPPPPPP..',
          '.RRCCRRCCRRCCRR.',
          '.RC..CR..RC..CR.',
          '..........RR....',
          '..........RC....',
          '................',
          '....HHHHHHHH....',
          '......F..R......',
          '................',
          '................',
          '................',
          '................'
        ]
      }
    ]
  });

  registerInfoBoothLook({
    id: 'urban:info_booth_chetos',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 3.8, h: 3.3, d: 2.8 },
    pixelSize: 0.25,
    collideRadius: 2.0,
    variant: 'chetos',
    palette: {
      'N': { token: 'struct-neutral', fallback: 0xc8ccd0 },
      'W': { token: 'paper-white', fallback: 0xe8eaec },
      'B': { token: 'faction-blue-world', fallback: 0x2b7de0 },
      'M': { token: 'metal-prop', fallback: 0x5c636b },
      'D': { token: 'metal-gun', fallback: 0x2c3038 },
      'A': { token: 'claim-amber', fallback: 0xc88a28 },
      'G': { token: 'ammo-box', fallback: 0x3b6e4c },
      'S': { token: 'skin', fallback: 0xd6a682 }
    },
    gridFar: [
      '..BBBBBBBBBBBB..',
      '..BWWBWWWBWWWB..',
      '.WWWWWWWWWWWWWW.',
      '.BNNN.SSSS.NNNB.',
      '.BNNN.BBBB.NNNB.',
      '.BNNWWWWWWWWNNB.',
      '.WNNNNBBBBNNNNW.',
      '.WNNNNNNNNNNNNW.',
      'MMMMMMMMMMMMMMMM'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '................',
          '.WWWWWWWWWWWWWW.',
          '.BNNNNNNNNNNNNB.',
          '.BNNN......NNNB.',
          '.BNNN......NNNB.',
          '.BNNN......NNNB.',
          '.BNNN......NNNB.',
          '.BNNWWWWWWWWNNB.',
          '.BNNNNNNNNNNNNB.',
          '.WNNNNBBBBNNNNW.',
          '.WNNNNNNNNNNNNW.',
          '.MMMMMMMMMMMMMM.',
          'MMMMMMMMMMMMMMMM'
        ]
      },
      {
        zOffset: 0.06,
        grid: [
          '..BBBBBBBBBBBB..',
          '..BWWBWWWBWWWB..',
          '..BBBBBBBBBBBB..',
          '.WWWWWWWWWWWWWW.',
          '....D......D....',
          '....D......D....',
          '..........G.....',
          '................',
          '....WWWWWWWW....',
          '.....A....G.....',
          '................',
          '................',
          '................',
          '................'
        ]
      }
    ]
  });

  registerInfoBoothLook({
    id: 'urban:info_booth_franja',
    mode: 'layers25d',
    lodFar: 'billboard2d',
    lodDistance: 22,
    size: { w: 3.8, h: 3.3, d: 2.8 },
    pixelSize: 0.25,
    collideRadius: 2.0,
    variant: 'franja',
    palette: {
      'M': { token: 'metal-prop', fallback: 0x5c636b },
      'W': { token: 'wood-prop', fallback: 0x6d4726 },
      'R': { token: 'res-stone', fallback: 0x8d8f91 },
      'Y': { token: 'faction-yellow-world', fallback: 0xd8b428 },
      'P': { token: 'paper-sign', fallback: 0xd8c398 },
      'A': { token: 'claim-amber', fallback: 0xc88a28 },
      'E': { token: 'accent-red', fallback: 0xb83232 },
      'G': { token: 'ground', fallback: 0x585e54 },
      'D': { token: 'metal-gun', fallback: 0x2c3038 },
      'S': { token: 'skin', fallback: 0xd6a682 }
    },
    gridFar: [
      '..PPPPPPPPPPP...',
      '..PEEEPEEEPEEP..',
      '.YYYYMMMMMYYYY..',
      '.WMMW.SSSS.MMW..',
      '.WWMW.YYYY.MWW..',
      '.WAAWWWWWWWWWW..',
      '.RRRRWWAAWWRRR..',
      '.GGGGGGGGGGGGGG.',
      'GGGGGGGGGGGGGGGG'
    ],
    layers: [
      {
        zOffset: 0.0,
        grid: [
          '................',
          '................',
          '.MMMMMMWWMMMMM..',
          '.WMMMWWWWWMMMW..',
          '.WMMW......MMW..',
          '.WMMW......MMW..',
          '.WWMW......MWW..',
          '.WWWW......MWW..',
          '.WAAWWWWWWWWWW..',
          '.WRRMWWWWWMRRW..',
          '.RRRRWWAAWWRRR..',
          '.RRWRWWMMWWRRR..',
          '.GGGGGGGGGGGGGG.',
          'GGGGGGGGGGGGGGGG'
        ]
      },
      {
        zOffset: 0.06,
        grid: [
          '..PPPPPPPPPPP...',
          '..PEEEPEEEPEEP..',
          '..PPPPPPPPPPP...',
          '.YYYYY..YYYYYY..',
          '.YY..Y....YY..Y.',
          '..A..........A..',
          '................',
          '................',
          '....WWWWWWWW....',
          '.....P....A.....',
          '................',
          '................',
          '................',
          '................'
        ]
      }
    ]
  });

  function meshInfoBoothNearFromLook(id) {
    var def = (typeof lookGet === "function") ? lookGet(id) : LOOK[id];
    if (!def || def.renderMode !== "urbanInfoBoothProp") return null;
    if (typeof createInfoBooth !== "function") return null;
    var variant = null;
    if (def.id.indexOf("franja") >= 0) variant = "franja";
    else if (def.id.indexOf("peronia") >= 0) variant = "peronia";
    else if (def.id.indexOf("chetos") >= 0) variant = "chetos";
    if (!variant && def.variant) variant = def.variant;
    if (!variant) return null;
    var g = createInfoBooth(variant);
    if (!g) return null;
    g.userData.lookId = def.id;
    g.userData.lookMode = "urbanInfoBoothProp";
    g.userData.identityId = def.identityId || def.id;
    return g;
  }

  var _meshNearBase = global.meshNearFromLook;
  global.meshNearFromLook = function (id) {
    var m = meshInfoBoothNearFromLook(id);
    if (m) return m;
    return _meshNearBase ? _meshNearBase(id) : null;
  };

  global.meshInfoBoothNearFromLook = meshInfoBoothNearFromLook;
  global.lookIdForInfoBoothVariant = function (variant) {
    if (variant === "franja") return "urban:info_booth_franja";
    if (variant === "peronia") return "urban:info_booth_peronia";
    if (variant === "chetos") return "urban:info_booth_chetos";
    return null;
  };

  try {
    console.info("[LOOK] urban info booths registered",
      ["urban:info_booth_peronia", "urban:info_booth_chetos", "urban:info_booth_franja"].join(", "));
  } catch (e) {}
})(typeof window !== "undefined" ? window : this);

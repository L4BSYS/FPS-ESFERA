// js/assets/look-urban.js — LOOK far/icon para puestos urbanos; near = createMarketBuilding.
// LOAD: after look-catalog.js (core). Builder vive en campaign (market-building.js).
(function (global) {
  "use strict";

  var LOOK = global.LOOK || (global.LOOK = {});

  function registerMarketLook(def) {
    if (!def || !def.id) return;
    def.identityId = def.identityId || def.id;
    def.renderMode = "urbanMarketProp";
    // Near = builder 3D; layers/gridFar alimentan icon + far.
    def.lod = def.lodDistance || 22;
    LOOK[def.id] = def;
    var bare = String(def.id).replace(/^urban:/, "");
    if (bare && !LOOK[bare]) LOOK[bare] = def;
  }

  registerMarketLook({
          id: 'urban:market_franja',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 4.2, h: 3.2, d: 3.0 },
          pixelSize: 0.25,
          collideRadius: 2.1,
          palette: {
            'Y': { token: 'faction-yellow-world', fallback: 0xd8b428 },
            'M': { token: 'metal-prop', fallback: 0x5c636b },
            'W': { token: 'wood-prop', fallback: 0x6d4726 },
            'S': { token: 'res-stone', fallback: 0x8d8f91 },
            'P': { token: 'paper-sign', fallback: 0xd8c398 },
            'R': { token: 'accent-red', fallback: 0xb83232 },
            'A': { token: 'claim-amber', fallback: 0xc88a28 },
            'G': { token: 'ground', fallback: 0x585e54 }
          },
          // 3 capas (back / mid / front) en 16x13 celdas (~4.0 x 3.25 m a pixelSize 0.25)
          layers: [
            // Back: chapas desparejas + fondo oscuro
            [
              '....MMMMMMM.....',
              '..MMMMMMMMMMMM..',
              '.MMYYMMMMMYYMMM.',
              '.W............M.',
              '.W..PPPPPP....M.',
              '.W..PRRRRP....M.',
              '.W............M.',
              '.W..WWWWWW....S.',
              '.W..WAAWAA....S.',
              '.S..WWWWWW....S.',
              '.S..W....W....S.',
              'GGGGGGGGGGGGGGGG'
            ],
            // Mid: mostrador improvisado + mercadería amontonada
            [
              '................',
              '..YYYY..MMMM....',
              '.YY..YYYY..MM...',
              '................',
              '................',
              '................',
              '...AA..RR..YY...',
              '..WWWWWWWWWWWW..',
              '..WAAWWWWWWAAW..',
              '..WW..PPPP..WW..',
              '..SS..WAAW..SS..',
              'GGGGGGGGGGGGGGGG'
            ],
            // Front: toldo nylon roto + cartel choto + pilotes
            [
              '.....PPPPPP.....',
              '....PRRRRRRP....',
              '.YYYY..YY..YYY..',
              '.YY..........Y..',
              '.W............W.',
              '................',
              '....SS....AA....',
              '..WWWWWWWWWWWW..',
              '....AA....PP....',
              '..S..........S..',
              '..S..........S..',
              'GGGGGGGGGGGGGGGG'
            ]
          ],
          gridFar: [
            '.....PPPPPP.....',
            '..YYYYMMMMYYYY..',
            '.YYMMMMMMMMMMYY.',
            '.W..PPPPPP....W.',
            '.W..PRRRRP....W.',
            '.W............W.',
            '..WWWWWWWWWWWW..',
            '..WAAWWWWWWAAW..',
            '..SS..AAAA..SS..',
            'GGGGGGGGGGGGGGGG'
          ]
        });
  registerMarketLook({
          id: 'urban:market_peronia',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 4.2, h: 3.2, d: 3.0 },
          pixelSize: 0.25,
          collideRadius: 2.1,
          palette: {
            'R': { token: 'faction-red-world', fallback: 0xc42b2b },
            'C': { token: 'paper-cream', fallback: 0xe6dcc2 },
            'H': { token: 'wood-haft', fallback: 0x9b6b3b },
            'W': { token: 'wood-prop', fallback: 0x6d4726 },
            'P': { token: 'paper-sign', fallback: 0xd8c398 },
            'F': { token: 'food', fallback: 0xd66838 },
            'L': { token: 'flora-leaf', fallback: 0x3b8a3e },
            'A': { token: 'accent-red', fallback: 0xb83232 }
          },
          layers: [
            // Back: postes madera + lona trasera
            [
              '....RRRRRRRR....',
              '..RRCCRRCCRRCC..',
              '.H............H.',
              '.H..PPPPPPPP..H.',
              '.H..PAAAAAAAP.H.',
              '.H..PPPPPPPP..H.',
              '.H............H.',
              '.H..WWWWWWWW..H.',
              '.H..WCCCCCCW..H.',
              '.H..WRRRRRRW..H.',
              '.H............H.',
              'WWWWWWWWWWWWWWWW'
            ],
            // Mid: cajones con fruta/hoja + mostrador madera
            [
              '...CCCCCCCCCC...',
              '..RRCCRRCCRRCC..',
              '.H............H.',
              '................',
              '................',
              '....FF....LL....',
              '...FFFF..LLLL...',
              '..HHHHHHHHHHHH..',
              '..WCCRRRRRRCCW..',
              '..WFFWWWWWWLLW..',
              '..W..WWWWWW..W..',
              'WWWWWWWWWWWWWWWW'
            ],
            // Front: toldo rayado + banderines + mantel
            [
              '....PPPPPPPP....',
              '.RRCCRRCCRRCCRR.',
              '.RC.CR.RC.CR.RC.',
              '.H............H.',
              '................',
              '................',
              '...FF..PP..LL...',
              '..HHHHHHHHHHHH..',
              '..WRRCCCCCCRRW..',
              '..H..CCCCCC..H..',
              '..H..........H..',
              'WWWWWWWWWWWWWWWW'
            ]
          ],
          gridFar: [
            '....PPPPPPPP....',
            '.RRCCRRCCRRCCRR.',
            '.RC.CR.RC.CR.RC.',
            '.H............H.',
            '.H..FF....LL..H.',
            '..HHHHHHHHHHHH..',
            '..WRRCCCCCCRRW..',
            '..W..CCCCCC..W..',
            'WWWWWWWWWWWWWWWW'
          ]
        });
  registerMarketLook({
          id: 'urban:market_chetos',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 4.2, h: 3.2, d: 3.0 },
          pixelSize: 0.25,
          collideRadius: 2.1,
          palette: {
            'N': { token: 'struct-neutral', fallback: 0xc8ccd0 },
            'W': { token: 'paper-white', fallback: 0xe8eaec },
            'B': { token: 'faction-blue-world', fallback: 0x2b7de0 },
            'D': { token: 'metal-gun', fallback: 0x2c3038 },
            'M': { token: 'metal-prop', fallback: 0x5c636b },
            'A': { token: 'claim-amber', fallback: 0xc88a28 },
            'G': { token: 'ammo-box', fallback: 0x3b6e4c }
          },
          layers: [
            // Back: chasis isla corporativa
            [
              '..WWWWWWWWWWWW..',
              '.BBBBBBBBBBBBBB.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.WNNNNNNNNNNNNW.',
              '.MMMMMMMMMMMMMM.',
              'MMMMMMMMMMMMMMMM'
            ],
            // Mid: interior heladera + chasis ATM
            [
              '..WWWWWWWWWWWW..',
              '.WBBBBBBBBBBBBW.',
              '.WNDDDDNDDDDDDW.',
              '.WNDBBDNDGWGWNW.',
              '.WNDBBDNDDDDDDW.',
              '.WNDDDDNDWGWGNW.',
              '.WNMMMANDDDDDDW.',
              '.WNMMMANDMMMMMW.',
              '.WNNNNNNNNNNNNW.',
              '.WBBBBBBBBBBBBW.',
              '.MMMMMMMMMMMMMM.',
              'MMMMMMMMMMMMMMMM'
            ],
            // Front: LED fascia + pantalla ATM + vitrina productos
            [
              '..BBBBBBBBBBBB..',
              '.WWWWWWWWWWWWWW.',
              '.WNDDDDNDDDDDDW.',
              '.WNDBBDNDGBWBNW.',
              '.WNDBBDNDDDDDDW.',
              '.WNDDDDNDWBGBNW.',
              '.WNMMMANDDDDDDW.',
              '.WNDDDANDMMMMMW.',
              '.WNNNNNNNNNNNNW.',
              '.WBBBBBBBBBBBBW.',
              '.MMMMMMMMMMMMMM.',
              'MMMMMMMMMMMMMMMM'
            ]
          ],
          gridFar: [
            '..BBBBBBBBBBBB..',
            '.WWWWWWWWWWWWWW.',
            '.WNDDDDNDDDDDDW.',
            '.WNDBBDNDGBWBNW.',
            '.WNDDDDNDWBGBNW.',
            '.WNMMMANDDDDDDW.',
            '.WNNNNNNNNNNNNW.',
            '.WBBBBBBBBBBBBW.',
            'MMMMMMMMMMMMMMMM'
          ]
        });

  function meshMarketNearFromLook(id) {
    var def = (typeof lookGet === "function") ? lookGet(id) : LOOK[id];
    if (!def || def.renderMode !== "urbanMarketProp") return null;
    if (typeof createMarketBuilding !== "function") return null;
    var variant = null;
    if (def.id.indexOf("franja") >= 0) variant = "franja";
    else if (def.id.indexOf("peronia") >= 0) variant = "peronia";
    else if (def.id.indexOf("chetos") >= 0) variant = "chetos";
    if (!variant && def.variant) variant = def.variant;
    if (!variant) return null;
    var g = createMarketBuilding(variant);
    if (!g) return null;
    g.userData.lookId = def.id;
    g.userData.lookMode = "urbanMarketProp";
    g.userData.identityId = def.identityId || def.id;
    return g;
  }

  var _meshNearBase = global.meshNearFromLook;
  global.meshNearFromLook = function (id) {
    var m = meshMarketNearFromLook(id);
    if (m) return m;
    return _meshNearBase ? _meshNearBase(id) : null;
  };

  global.meshMarketNearFromLook = meshMarketNearFromLook;
  global.lookIdForMarketVariant = function (variant) {
    if (variant === "franja") return "urban:market_franja";
    if (variant === "peronia") return "urban:market_peronia";
    if (variant === "chetos") return "urban:market_chetos";
    return null;
  };

  try {
    console.info("[LOOK] urban markets registered",
      ["urban:market_franja", "urban:market_peronia", "urban:market_chetos"].join(", "));
  } catch (e) {}
})(typeof window !== "undefined" ? window : this);

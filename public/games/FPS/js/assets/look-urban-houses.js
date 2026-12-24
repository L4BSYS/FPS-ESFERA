// js/assets/look-urban-houses.js — LOOK far/icon casas faccionales; near = createFactionHouse.
// LOAD: after look-urban.js. Builder: campaign house-building.js.
(function (global) {
  "use strict";

  var LOOK = global.LOOK || (global.LOOK = {});

  function registerHouseLook(def) {
    if (!def || !def.id) return;
    def.identityId = def.identityId || def.id;
    def.renderMode = "urbanHouseProp";
    def.lod = def.lodDistance || 22;
    LOOK[def.id] = def;
    var bare = String(def.id).replace(/^urban:/, "");
    if (bare && !LOOK[bare]) LOOK[bare] = def;
  }

  registerHouseLook({
          id: 'urban:house_franja',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 4.8, h: 3.1, d: 4.2 },
          collideRadius: 2.5,
          palette: {
            '.': null,
            'Y': { token: 'faction-yellow-world', fallback: 0xd4aa22 },
            'R': { token: 'metal-prop', fallback: 0x6c7278 },
            'O': { token: 'claim-amber', fallback: 0xb56d2a },
            'N': { token: 'metal-gun', fallback: 0x2b2d33 },
            'W': { token: 'paper-sign', fallback: 0xc9b98b },
            'B': { token: 'accent-red', fallback: 0x9b3b2c },
            'D': { token: 'wood-prop', fallback: 0x6b4526 },
            'S': { token: 'res-stone', fallback: 0x7d7a74 },
            'G': { token: 'ground', fallback: 0x455a3b }
          },
          // 16x12 rancho chico con techo a un agua
          grid: [
            '..........N.....',
            '.........NNN....',
            '..RRRRROORRNNN..',
            '..RRRRROORRNNN..',
            '..WWBWWYYYYWBW..',
            '..WBWDDWWNWNBW..',
            '..WWWDYDWNWNWW..',
            '..BWWDDDWWWWBW..',
            '..WWWDWDWWWBWW..',
            '..BBWDDDGGGGWW..',
            '..SSSSSSSSSSSS..',
            '.DD..........OO.'
          ],
          layers: [
            {
              zOffset: -1.35,
              grid: [
                '..........N.....',
                '.........NNN....',
                '..RRRRROORRNNN..',
                '..WWWWBWWWWWBW..',
                '..WWWWWWWWWWWW..',
                '..BWWWWWWWWWBW..',
                '..WWWWWWWWWWWW..',
                '..WWWWWWWWWWWW..',
                '..WWWWWWWWWWWW..',
                '..BBWWWWWWWWWW..',
                '..SSSSSSSSSSSS..',
                '................'
              ]
            },
            {
              zOffset: 0.0,
              grid: [
                '................',
                '................',
                '..RRRRROORRNNN..',
                '..RRRRROORRNNN..',
                '..WWBWWYYYYWBW..',
                '..WBWWWWWNWNBW..',
                '..WWWWWWWNWNWW..',
                '..BWWWWWWWWWBW..',
                '..WWWWWWWWWWWW..',
                '..BBWWWWWWWWWW..',
                '..SSSSSSSSSSSS..',
                '................'
              ]
            },
            {
              zOffset: 1.35,
              grid: [
                '................',
                '................',
                '................',
                '..RRRRROORRNNN..',
                '......YYYY......',
                '....DDD..NNWN...',
                '....DYD..NNWN...',
                '....DDD.........',
                '....DWD.........',
                '....DDD.........',
                '..SSSSSSSSSSSS..',
                '.DD..........OO.'
              ]
            }
          ]
        });
  registerHouseLook({
          id: 'urban:house_peronia',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 6.4, h: 4.4, d: 5.6 },
          collideRadius: 3.2,
          palette: {
            '.': null,
            'C': { token: 'paper-cream', fallback: 0xe6dcc5 },
            'W': { token: 'paper-white', fallback: 0xf2f2ec },
            'R': { token: 'faction-red-world', fallback: 0xb83232 },
            'G': { token: 'struct-neutral', fallback: 0x7b8086 },
            'M': { token: 'metal-prop', fallback: 0x454a50 },
            'D': { token: 'wood-prop', fallback: 0x6b4526 },
            'H': { token: 'wood-haft', fallback: 0x8d6239 },
            'L': { token: 'flora-leaf', fallback: 0x3b7a3b },
            'A': { token: 'claim-amber', fallback: 0xd99b26 }
          },
          grid: [
            '.....GGGG...M...',
            '.....GGGG..MMM..',
            '.....M..M...M...',
            '.HHHHHHHHHHHHHH.',
            'GGGGGGGGGGGGGGGG',
            '.CCCCCCCCCCCCCC.',
            '.CCCACCCCWRWRWR.',
            '.CCCDDDCCMMMMMM.',
            '.CCCDHDCCMMMMMM.',
            '.CCCDDDCCMMMMMM.',
            '.CCCDDDLLLLCCCC.',
            '.GGCDDDCRRCCGGG.',
            'GGGGGGGGGGGGGGGG',
            '................'
          ],
          layers: [
            {
              zOffset: -1.8,
              grid: [
                '.....GGGG...M...',
                '.....GGGG..MMM..',
                '.....M..M...M...',
                '.HHHHHHHHHHHHHH.',
                'GGGGGGGGGGGGGGGG',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.GGGGGGGGGGGGGG.',
                'GGGGGGGGGGGGGGGG',
                '................'
              ]
            },
            {
              zOffset: 0.0,
              grid: [
                '................',
                '................',
                '................',
                '.HHHHHHHHHHHHHH.',
                'GGGGGGGGGGGGGGGG',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCCCCCC.',
                '.CCCCCCCCCWWWWC.',
                '.CCCCCCCCCMMMMC.',
                '.CCCCCCCCCMMMMC.',
                '.CCCCCCCCCCCCCC.',
                '.GGGGGGGGGGGGGG.',
                'GGGGGGGGGGGGGGGG',
                '................'
              ]
            },
            {
              zOffset: 1.8,
              grid: [
                '................',
                '................',
                '................',
                '................',
                '................',
                '................',
                '....A....WRWRWR.',
                '...DDD...MMMMMM.',
                '...DHD...MMMMMM.',
                '...DDD...MMMMMM.',
                '...DDD..LLL.....',
                '...DDD..RRR.....',
                '..GGGGGGGGGGGG..',
                '................'
              ]
            }
          ]
        });
  registerHouseLook({
          id: 'urban:house_chetos',
          mode: 'layers25d',
          lodFar: 'billboard2d',
          lodDistance: 22,
          size: { w: 6.6, h: 6.4, d: 5.8 },
          collideRadius: 3.4,
          palette: {
            '.': null,
            'W': { token: 'paper-white', fallback: 0xf4f6f8 },
            'G': { token: 'struct-neutral', fallback: 0xc2c8cf },
            'M': { token: 'metal-prop', fallback: 0x555d66 },
            'D': { token: 'metal-gun', fallback: 0x222830 },
            'B': { token: 'faction-blue-world', fallback: 0x2f7be5 },
            'P': { token: 'ammo-box', fallback: 0x3b4f6e },
            'V': { token: 'ok-green-world', fallback: 0x3cb35a },
            'L': { token: 'flora-leaf', fallback: 0x3b7a3b }
          },
          // 16x18 duplex 2 pisos opulento
          grid: [
            '................',
            '..PPPPPP.PPPPPP.',
            '..WWWWWWWWWWWWWW',
            '..BBBBBBBBBBBBBB',
            '..WWWWBBWWWWWWMM',
            '..WWDDDDDDDDDDDM',
            '..WWDDWWDDDDWWDD',
            '..WWDDDDDDDDDDDD',
            '.WWWWWWWWWWWWWWW',
            '.BBBBBBBBBBBBBBB',
            '.GGGGGGGGGGGGGGG',
            '.WWWWWWWWWWWWWW.',
            '.WWBDDBWWDDDDDD.',
            '.WWBDDDWBDDWWDD.',
            '.WWBDDDBWDDDDDD.',
            '.LLBDDDBWWWWWWL.',
            'GGGGGGGGGGGGGGGG',
            '.VVVVVVVVVVVVVV.'
          ],
          layers: [
            {
              zOffset: -1.8,
              grid: [
                '................',
                '..PPPPPP.PPPPPP.',
                '..WWWWWWWWWWWWWW',
                '..GGGGGGGGGGGGGG',
                '..WWWWWWWWWWWWWW',
                '..WWWWWWWWWWWWWW',
                '..WWWWWWWWWWWWWW',
                '..WWWWWWWWWWWWWW',
                '.WWWWWWWWWWWWWWW',
                '.GGGGGGGGGGGGGGG',
                '.GGGGGGGGGGGGGGG',
                '.WWWWWWWWWWWWWW.',
                '.WWWWWWWWWWWWWW.',
                '.WWWWWWWWWWWWWW.',
                '.WWWWWWWWWWWWWW.',
                '.GGGGGGGGGGGGGG.',
                'GGGGGGGGGGGGGGGG',
                '................'
              ]
            },
            {
              zOffset: 0.0,
              grid: [
                '................',
                '................',
                '..WWWWWWWWWWWWWW',
                '..GGGGGGGGGGGGGG',
                '..WWWWWWWWWWWWWW',
                '..WWDDDDDDDDDDDD',
                '..WWDDWWDDDDWWDD',
                '..WWDDDDDDDDDDDD',
                '.WWWWWWWWWWWWWWW',
                '.GGGGGGGGGGGGGGG',
                '.GGGGGGGGGGGGGGG',
                '.WWWWWWWWWWWWWW.',
                '.WWWWWWWWDDDDDD.',
                '.WWWWWWWWDDWWDD.',
                '.WWWWWWWWDDDDDD.',
                '.GGGGGGGGGGGGGG.',
                'GGGGGGGGGGGGGGGG',
                '................'
              ]
            },
            {
              zOffset: 1.9,
              grid: [
                '................',
                '................',
                '..WWWWWWWWWWWWWW',
                '..BBBBBBBBBBBBBB',
                '......BB......MM',
                '..............DM',
                '................',
                '................',
                '.WWWWWWWWWWWWWWW',
                '.BBBBBBBBBBBBBBB',
                '.MMMMMMMMMMMMMMM',
                '................',
                '...BDDB..DDDDDD.',
                '...BDDD.BDDWWDD.',
                '...BDDDB.DDDDDD.',
                '.LLBDDDB......L.',
                '..GGGGGGGGGGGG..',
                '.VVVVVVVVVVVVVV.'
              ]
            }
          ]
        });

  function meshHouseNearFromLook(id) {
    var def = (typeof lookGet === "function") ? lookGet(id) : LOOK[id];
    if (!def || def.renderMode !== "urbanHouseProp") return null;
    if (typeof createFactionHouse !== "function") return null;
    var variant = null;
    if (def.id.indexOf("franja") >= 0) variant = "franja";
    else if (def.id.indexOf("peronia") >= 0) variant = "peronia";
    else if (def.id.indexOf("chetos") >= 0) variant = "chetos";
    if (!variant && def.variant) variant = def.variant;
    if (!variant) return null;
    var g = createFactionHouse(variant);
    if (!g) return null;
    g.userData.lookId = def.id;
    g.userData.lookMode = "urbanHouseProp";
    g.userData.identityId = def.identityId || def.id;
    return g;
  }

  var _meshNearBase = global.meshNearFromLook;
  global.meshNearFromLook = function (id) {
    var m = meshHouseNearFromLook(id);
    if (m) return m;
    return _meshNearBase ? _meshNearBase(id) : null;
  };

  global.meshHouseNearFromLook = meshHouseNearFromLook;
  global.lookIdForHouseVariant = function (variant) {
    if (variant === "franja") return "urban:house_franja";
    if (variant === "peronia") return "urban:house_peronia";
    if (variant === "chetos") return "urban:house_chetos";
    return null;
  };

  try {
    console.info("[LOOK] urban houses registered",
      ["urban:house_franja", "urban:house_peronia", "urban:house_chetos"].join(", "));
  } catch (e) {}
})(typeof window !== "undefined" ? window : this);

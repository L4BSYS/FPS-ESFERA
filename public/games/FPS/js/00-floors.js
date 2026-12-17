// js/00-floors.js — Floor tiles (Canvas2D Nearest) from CANTERA/PROPS/tiles - deepseek.html v2.
// LOAD: after 00-identity.js (COLOR + material factory). Before 06-entities GroundTerrain.
(function (global) {
  'use strict';

  var FLOOR_FOOTSTEP_ALIAS = { mud: 'dirt', asphalt: 'stone' };
  var _texCache = Object.create(null);
  var _matCache = Object.create(null);
  var floorPatches = [];

  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      v = Math.max(0, Math.min(255, Math.round(v)));
      return ('0' + v.toString(16)).slice(-2);
    }).join('');
  }
  function hexOf(token) {
    if (typeof identityColorCss === 'function') {
      var css = identityColorCss(token, null);
      if (css) return css;
    }
    return '#ff00ff';
  }
  function shade(hex, f) {
    var c = hexToRgb(hex);
    if (f >= 0) { c[0] += (255 - c[0]) * f; c[1] += (255 - c[1]) * f; c[2] += (255 - c[2]) * f; }
    else { var k = 1 + f; c[0] *= k; c[1] *= k; c[2] *= k; }
    return rgbToHex(c[0], c[1], c[2]);
  }
  function mix(hexA, hexB, t) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    return rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function genTile(ctx, res, seed, fn) {
    var rng = mulberry32(seed);
    var px = function (x, y, c) {
      x = ((x | 0) % res + res) % res;
      y = ((y | 0) % res + res) % res;
      ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1);
    };
    var rect = function (x, y, w, h, c) {
      for (var i = 0; i < w; i++) for (var j = 0; j < h; j++) px(x + i, y + j, c);
    };
    var fill = function (c) { ctx.fillStyle = c; ctx.fillRect(0, 0, res, res); };
    var pick = function (a) { return a[(Math.floor(rng() * a.length))]; };
    var ri = function (n) { return Math.floor(rng() * n); };
    fn({ px: px, rect: rect, fill: fill, pick: pick, ri: ri, res: res, rng: rng });
  }

  var FLOOR = {

    'floor:dirt': {
      nameES: 'Tierra', use: 'world',
      tokens: ['floor-dirt', 'res-wood'], baseToken: 'floor-dirt',
      tileM: 2, seamless: true, footstepSurface: 'dirt',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 101,
      portNotes: 'Default del open world. Reemplaza el material ground plano en bioma tierra.',
      gen: function (ctx, res) {
        genTile(ctx, res, 101, function (g) {
          var b = hexOf('floor-dirt');
          g.fill(b);
          for (var i = 0; i < 90; i++) g.px(g.ri(res), g.ri(res), g.pick([
            shade(b, -0.15), shade(b, 0.08), shade(b, -0.28), shade(b, 0.03)
          ]));
          for (var k = 0; k < 5; k++) g.rect(g.ri(res), g.ri(res), 2, 2, shade(b, -0.35));
        });
      }
    },

    'floor:grass': {
      nameES: 'Pasto', use: 'world',
      tokens: ['ground', 'flora-leaf'], baseToken: 'ground',
      tileM: 2, seamless: true, footstepSurface: 'dirt',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 202,
      portNotes: 'Reusa ground (#558855). Briznas verticales 2â€“3 px. Match directo con GroundTerrain actual.',
      gen: function (ctx, res) {
        genTile(ctx, res, 202, function (g) {
          var b = hexOf('ground');
          var leaf = hexOf('flora-leaf');
          g.fill(b);
          for (var i = 0; i < 70; i++) {
            var c = g.pick([shade(b, 0.15), shade(leaf, 0.05), leaf, shade(b, 0.25)]);
            g.rect(g.ri(res), g.ri(res - 2), 1, 2 + g.ri(2), c);
          }
        });
      }
    },

    'floor:dry_grass': {
      nameES: 'Pasto seco', use: 'world',
      tokens: ['floor-dry-grass', 'ground'], baseToken: 'floor-dry-grass',
      tileM: 2, seamless: true, footstepSurface: 'dirt',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 303,
      portNotes: 'Lectura grieta/sequÃ­a. Distinto de grass a 20 m (verde vs amarillo seco).',
      gen: function (ctx, res) {
        genTile(ctx, res, 303, function (g) {
          var b = hexOf('floor-dry-grass');
          g.fill(b);
          for (var i = 0; i < 80; i++) {
            g.rect(g.ri(res), g.ri(res - 2), 1, 2 + g.ri(2), g.pick([
              shade(b, 0.1), shade(b, -0.15), shade(b, 0.18), shade(b, -0.25)
            ]));
          }
          for (var k = 0; k < 4; k++) g.rect(g.ri(res), g.ri(res - 2), 3, 2, shade(b, -0.3));
        });
      }
    },

    'floor:mud': {
      nameES: 'Barro', use: 'world',
      tokens: ['floor-mud', 'wood-prop'], baseToken: 'floor-mud',
      tileM: 2, seamless: true, footstepSurface: 'mud',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 404,
      portNotes: 'footstepSurface=mud (extensiÃ³n). Fallback en FPS actual: dirt. Ver FLOOR_FOOTSTEP_ALIAS.',
      gen: function (ctx, res) {
        genTile(ctx, res, 404, function (g) {
          var b = hexOf('floor-mud');
          g.fill(b);
          for (var i = 0; i < 50; i++) g.rect(g.ri(res), g.ri(res), 2 + g.ri(2), 2 + g.ri(2), g.pick([
            shade(b, -0.2), shade(b, 0.15), shade(b, -0.3)
          ]));
          for (var k = 0; k < 3; k++) g.rect(g.ri(res), g.ri(res), 2, 1, shade(b, 0.3));
        });
      }
    },

    'floor:gravel': {
      nameES: 'Ripio', use: 'world',
      tokens: ['res-stone', 'struct-neutral'], baseToken: 'res-stone',
      tileM: 2, seamless: true, footstepSurface: 'dirt',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 505,
      portNotes: 'Guijarros 1â€“2 px. A 20 m gris cÃ¡lido. Encaja como banquina / ripio de ruta.',
      gen: function (ctx, res) {
        genTile(ctx, res, 505, function (g) {
          var b = hexOf('res-stone');
          g.fill(b);
          for (var i = 0; i < 120; i++) g.rect(g.ri(res), g.ri(res), 1 + g.ri(2), 1 + g.ri(2), g.pick([
            shade(b, -0.2), shade(b, 0.15), shade(b, 0.05), shade(b, -0.3)
          ]));
        });
      }
    },

    'floor:asphalt': {
      nameES: 'Asfalto', use: 'capital',
      tokens: ['floor-asphalt', 'ammo-box'], baseToken: 'floor-asphalt',
      tileM: 2, seamless: true, footstepSurface: 'asphalt',
      roughness: 0.95, metalness: 0.02, res: 32, seed: 606,
      portNotes: 'footstepSurface=asphalt (extensiÃ³n). Fallback en FPS actual: stone. Grietas 1px + parche municipal.',
      gen: function (ctx, res) {
        genTile(ctx, res, 606, function (g) {
          var b = hexOf('floor-asphalt');
          g.fill(b);
          for (var i = 0; i < 100; i++) g.px(g.ri(res), g.ri(res), g.pick([
            shade(b, -0.2), shade(b, 0.15), shade(b, -0.1)
          ]));
          for (var k = 0; k < 3; k++) {
            var x0 = g.ri(res - 6), y0 = g.ri(res);
            for (var j = 0; j < 8; j++) g.px(x0 + j, y0 + (g.ri(2) - 1), shade(b, -0.4));
          }
          g.rect(g.ri(res), g.ri(res), 4, 3, shade(b, -0.2));
        });
      }
    },

    'floor:cement': {
      nameES: 'Cemento', use: 'capital',
      tokens: ['struct-neutral', 'paper-sign'], baseToken: 'struct-neutral',
      tileM: 2, seamless: true, footstepSurface: 'stone',
      roughness: 0.95, metalness: 0.02, res: 32, seed: 707,
      portNotes: 'Reusa struct-neutral (#9a9a92). Junta de colado horizontal + 2 grietas finas. Municipal gastado.',
      gen: function (ctx, res) {
        genTile(ctx, res, 707, function (g) {
          var b = hexOf('struct-neutral');
          g.fill(b);
          for (var i = 0; i < 80; i++) g.px(g.ri(res), g.ri(res), g.pick([
            shade(b, -0.1), shade(b, 0.08), shade(b, 0.02)
          ]));
          g.rect(0, 15, res, 1, shade(b, -0.35));
          for (var k = 0; k < 2; k++) {
            var x0 = g.ri(res - 6), y0 = g.ri(res);
            for (var j = 0; j < 8; j++) g.px(x0 + j, y0, shade(b, -0.35));
          }
        });
      }
    },

    'floor:plaza_tile': {
      nameES: 'Baldosa de plaza', use: 'capital',
      tokens: ['floor-plaza', 'paper-cream', 'struct-neutral'], baseToken: 'floor-plaza',
      tileM: 2, seamless: true, footstepSurface: 'stone',
      roughness: 0.9, metalness: 0.02, res: 32, seed: 808,
      portNotes: 'Damero crema/oscuro con junta oscura. A 20 m lee municipal; a 1 m lee bevel + desgaste.',
      gen: function (ctx, res) {
        genTile(ctx, res, 808, function (g) {
          var joint = shade(hexOf('struct-neutral'), -0.35);
          var tileA = hexOf('floor-plaza');
          g.fill(joint);
          var half = res / 2;
          for (var ty = 0; ty < 2; ty++) for (var tx = 0; tx < 2; tx++) {
            var X = tx * half + 1, Y = ty * half + 1;
            var W = half - 1, H = half - 1;
            var tc = (tx + ty) % 2 === 0 ? tileA : shade(tileA, -0.08);
            g.rect(X, Y, W, H, tc);
            g.rect(X, Y, W, 1, shade(tc, 0.15));
            g.rect(X, Y + H - 1, W, 1, shade(tc, -0.2));
            for (var k = 0; k < 6; k++) g.px(X + g.ri(W), Y + g.ri(H), shade(tc, -0.15));
          }
        });
      }
    },

    'floor:sidewalk': {
      nameES: 'Vereda', use: 'capital',
      tokens: ['struct-neutral', 'paper-sign'], baseToken: 'struct-neutral',
      tileM: 2, seamless: true, footstepSurface: 'stone',
      roughness: 0.95, metalness: 0.02, res: 32, seed: 909,
      portNotes: 'Losas grises 2Ã—2 con junta oscura. Parecida a plaza_tile pero gris y mÃ¡s "vereda".',
      gen: function (ctx, res) {
        genTile(ctx, res, 909, function (g) {
          var b = hexOf('struct-neutral');
          var joint = shade(b, -0.4);
          g.fill(joint);
          var half = res / 2;
          for (var ty = 0; ty < 2; ty++) for (var tx = 0; tx < 2; tx++) {
            var X = tx * half + 1, Y = ty * half + 1;
            var W = half - 1, H = half - 1;
            var tc = shade(b, g.pick([-0.05, 0.05, 0.1, -0.1]));
            g.rect(X, Y, W, H, tc);
            g.rect(X, Y, W, 1, shade(tc, 0.1));
            g.rect(X, Y + H - 1, W, 1, shade(tc, -0.15));
            for (var k = 0; k < 5; k++) g.px(X + g.ri(W), Y + g.ri(H), shade(tc, -0.1));
          }
        });
      }
    },

    'floor:wood_plank': {
      nameES: 'TablÃ³n', use: 'build',
      tokens: ['wood-prop', 'wood-haft', 'res-wood'], baseToken: 'wood-prop',
      tileM: 2, seamless: true, footstepSurface: 'wood',
      roughness: 0.9, metalness: 0.02, res: 32, seed: 1010,
      portNotes: 'TablÃ³n horizontal 4Ã—8 px. Veta + clavos. Reemplaza res-wood/wood-prop en struct:platform de madera.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1010, function (g) {
          var b = hexOf('wood-prop');
          var haft = hexOf('wood-haft');
          var joint = shade(b, -0.5);
          g.fill(joint);
          var rows = 4, rh = res / rows;
          for (var r = 0; r < rows; r++) {
            var Y = r * rh + 1;
            var plank = shade(b, g.pick([-0.05, 0.05, 0.1, 0]));
            g.rect(0, Y, res, rh - 1, plank);
            for (var k = 0; k < 4; k++) g.rect(g.ri(res - 8), Y + 1 + g.ri(rh - 2), 4 + g.ri(6), 1, shade(haft, -0.1));
            g.px(2, Y + Math.floor((rh - 1) / 2), shade(b, -0.55));
            g.px(res - 3, Y + Math.floor((rh - 1) / 2), shade(b, -0.55));
          }
        });
      }
    },

    'floor:stone_tile': {
      nameES: 'Losa de piedra', use: 'build',
      tokens: ['res-stone', 'struct-neutral'], baseToken: 'res-stone',
      tileM: 2, seamless: true, footstepSurface: 'stone',
      roughness: 0.9, metalness: 0.02, res: 32, seed: 1111,
      portNotes: 'Losa gastada 2Ã—2. Reemplaza res-stone en struct:cube / struct:platform de piedra.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1111, function (g) {
          var b = hexOf('res-stone');
          var joint = shade(b, -0.5);
          g.fill(joint);
          var half = res / 2;
          for (var ty = 0; ty < 2; ty++) for (var tx = 0; tx < 2; tx++) {
            var X = tx * half + 1, Y = ty * half + 1;
            var W = half - 1, H = half - 1;
            var tc = shade(b, g.pick([0, -0.05, 0.05]));
            g.rect(X, Y, W, H, tc);
            g.rect(X, Y, W, 1, shade(tc, 0.15));
            g.rect(X, Y + H - 1, W, 1, shade(tc, -0.2));
            for (var k = 0; k < 8; k++) g.px(X + g.ri(W), Y + g.ri(H), g.pick([
              shade(tc, -0.15), shade(tc, 0.1)
            ]));
          }
        });
      }
    },

    'floor:metal_grate': {
      nameES: 'Rejilla metÃ¡lica', use: 'build',
      tokens: ['metal-prop', 'res-metal'], baseToken: 'metal-prop',
      tileM: 1, seamless: true, footstepSurface: 'metal',
      roughness: 0.55, metalness: 0.5, res: 32, seed: 1212,
      portNotes: 'Barras 4 px cada 8 px. metalness alto. Reemplaza metal-prop en rejillas de piso / alcantarilla.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1212, function (g) {
          var b = hexOf('metal-prop');
          var hole = shade(b, -0.55);
          var hi = shade(b, 0.25);
          var rivet = shade(b, 0.4);
          g.fill(hole);
          var step = 8;
          for (var i = 0; i < 4; i++) {
            g.rect(i * step, 0, 4, res, b);
            g.rect(0, i * step, res, 4, b);
            g.rect(i * step, 0, 1, res, hi);
            g.rect(0, i * step, res, 1, hi);
          }
          for (var a = 0; a < 4; a++) for (var c = 0; c < 4; c++) g.px(a * step + 2, c * step + 2, rivet);
        });
      }
    },

    'floor:rubble': {
      nameES: 'Escombro', use: 'world',
      tokens: ['res-stone', 'accent-red', 'wood-prop'], baseToken: 'res-stone',
      tileM: 2, seamless: true, footstepSurface: 'stone',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 1313,
      portNotes: 'Escombro de demoliciÃ³n. Ladrillo accent-red + madera rota. Grieta / ruina.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1313, function (g) {
          var b = hexOf('res-stone');
          var brick = hexOf('accent-red');
          var wood = hexOf('wood-prop');
          g.fill(shade(b, -0.1));
          for (var i = 0; i < 60; i++) g.rect(g.ri(res), g.ri(res), 2 + g.ri(3), 2 + g.ri(2), g.pick([
            shade(b, -0.2), shade(b, 0.1), shade(b, -0.35), shade(b, 0.05)
          ]));
          for (var k = 0; k < 4; k++) g.rect(g.ri(res), g.ri(res), 3, 1, brick);
          for (var k2 = 0; k2 < 2; k2++) g.rect(g.ri(res), g.ri(res), 2, 1, shade(wood, -0.1));
        });
      }
    },

    'floor:sand': {
      nameES: 'Arena', use: 'world',
      tokens: ['floor-sand', 'paper-sign'], baseToken: 'floor-sand',
      tileM: 2, seamless: true, footstepSurface: 'dirt',
      roughness: 1.0, metalness: 0.0, res: 32, seed: 1414,
      portNotes: 'OndulaciÃ³n diagonal 1 px cada 8 px. A 20 m lee playa / mÃ©dano.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1414, function (g) {
          var b = hexOf('floor-sand');
          g.fill(b);
          for (var i = 0; i < 80; i++) g.px(g.ri(res), g.ri(res), g.pick([
            shade(b, 0.1), shade(b, -0.1), shade(b, -0.2)
          ]));
          for (var y = 0; y < res; y += 8) for (var x = 0; x < res; x++) {
            g.px(x, (y + Math.floor(x * 0.5)) % res, shade(b, -0.15));
          }
        });
      }
    },

    'floor:water_edge': {
      nameES: 'Borde de agua', use: 'edge',
      tokens: ['metal-prop', 'flora-leaf', 'ground', 'paper-sign'], baseToken: 'metal-prop',
      tileM: 1, seamless: false, seamlessAxis: 'x', footstepSurface: 'dirt',
      roughness: 0.7, metalness: 0.15, res: 32, seed: 1515,
      portNotes: 'Borde simbÃ³lico (franja 1 m). Agua = mix(metal-prop, flora-leaf) â†’ verde-gris. NO agua jugable. Seamless sÃ³lo en X.',
      gen: function (ctx, res) {
        genTile(ctx, res, 1515, function (g) {
          var dirt = hexOf('ground');
          var water = mix(hexOf('metal-prop'), hexOf('flora-leaf'), 0.35);
          var waterHi = mix(hexOf('metal-prop'), hexOf('flora-leaf'), 0.15);
          var foam = hexOf('paper-sign');
          // Mitad superior: tierra/barro
          g.fill(shade(dirt, -0.1));
          for (var i = 0; i < 40; i++) g.px(g.ri(res), g.ri(res / 2), shade(dirt, -0.25));
          // Mitad inferior: agua simbÃ³lica
          g.rect(0, res / 2, res, res / 2, water);
          // Espuma
          g.rect(0, res / 2 - 1, res, 2, foam);
          // Ondas
          for (var x = 0; x < res; x += 4) g.rect(x, res / 2 + 2 + ((x % 8 === 0) ? 0 : 2), 2, 1, waterHi);
        });
      }
    }

  };

  function floorGet(id) {
    if (!id) return null;
    return FLOOR[id] || FLOOR['floor:' + id] || null;
  }
  function lookHasFloor(id) { return !!floorGet(id); }

  function resolveFloorFootstep(idOrSurface) {
    var def = floorGet(idOrSurface);
    var s = def ? def.footstepSurface : idOrSurface;
    if (!s) return 'dirt';
    if (FLOOR_FOOTSTEP_ALIAS[s]) return FLOOR_FOOTSTEP_ALIAS[s];
    return s;
  }

  function textureFromFloor(id) {
    var def = floorGet(id);
    if (!def || typeof THREE === 'undefined') return null;
    var key = def.id || id;
    if (!def.id) def.id = id;
    if (_texCache[key]) return _texCache[key];
    var res = def.res || 32;
    var c = document.createElement('canvas');
    c.width = res; c.height = res;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    def.gen(ctx, res);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 1;
    tex.userData = tex.userData || {};
    tex.userData.floorId = key;
    _texCache[key] = tex;
    return tex;
  }

  function materialFromFloor(id, opts) {
    opts = opts || {};
    var def = floorGet(id);
    if (!def || typeof THREE === 'undefined') return null;
    var rx = opts.repeatX != null ? opts.repeatX : 1;
    var rz = opts.repeatZ != null ? opts.repeatZ : (opts.repeatY != null ? opts.repeatY : 1);
    var mk = id + '|' + rx + '|' + rz + '|' + (def.roughness || 1) + '|' + (def.metalness || 0);
    if (_matCache[mk] && !opts.fresh) return _matCache[mk];
    var baseTex = textureFromFloor(id);
    if (!baseTex) return null;
    var tex = baseTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(rx, rz);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    var mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: def.roughness != null ? def.roughness : 0.95,
      metalness: def.metalness != null ? def.metalness : 0,
      flatShading: true
    });
    mat.userData = { floorId: id, sharedFloorMat: true };
    if (!opts.fresh) _matCache[mk] = mat;
    return mat;
  }

  /** Clone material for a mesh that may mutate map/color. */
  function materialCloneFromFloor(id, opts) {
    var m = materialFromFloor(id, Object.assign({}, opts || {}, { fresh: true }));
    return m;
  }

  /** Top of GroundTerrain visual box (centered at y=0, height 0.25 → ~0.125). */
  function groundVisualTopY() {
    try {
      if (typeof roomGround !== 'undefined' && roomGround && roomGround.mesh) {
        var b = new THREE.Box3().setFromObject(roomGround.mesh);
        if (b && isFinite(b.max.y)) return b.max.y;
      }
    } catch (e) {}
    try {
      if (typeof groundMesh !== 'undefined' && groundMesh) {
        var b2 = new THREE.Box3().setFromObject(groundMesh);
        if (b2 && isFinite(b2.max.y)) return Math.max(b2.max.y, 0.125);
      }
    } catch (e2) {}
    return 0.125;
  }

  /**
   * Visual floor patch ABOVE ground top. Raycast target for footsteps.
   * Plane (not thin box buried in grass). Not a movement collider.
   */
  function placeFloorPatch(id, x, z, w, d, opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return null;
    var def = floorGet(id);
    if (!def) return null;
    w = w != null ? w : 8;
    d = d != null ? d : 8;
    var top = groundVisualTopY();
    var y = opts.y != null ? opts.y : (top + 0.04);
    var tileM = def.tileM || 2;
    var mat = materialCloneFromFloor(id, { repeatX: Math.max(0.5, w / tileM), repeatZ: Math.max(0.5, d / tileM) });
    if (!mat) return null;
    // Evitar z-fight con el pasto
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -2;
    mat.depthWrite = true;
    var geo = new THREE.PlaneGeometry(w, d);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    mesh.name = 'FloorPatch';
    mesh.userData.floorId = id;
    mesh.userData.footstepSurface = resolveFloorFootstep(id);
    mesh.userData.isFloorPatch = true;
    mesh.userData.isGround = true;
    mesh.userData.allowBuildingOnTop = true;
    mesh.userData.govCapitalFloor = !!opts.govCapitalFloor;
    mesh.userData.floorW = w;
    mesh.userData.floorD = d;
    scene.add(mesh);
    floorPatches.push(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // Rules tontas: familia de piso → qué props/nodos se admiten (mundo 3D only).
  // ---------------------------------------------------------------------------
  var FLOOR_FAMILY_BY_ID = {
    'floor:dirt': 'natural',
    'floor:grass': 'natural',
    'floor:dry_grass': 'natural',
    'floor:mud': 'natural',
    'floor:sand': 'natural',
    'floor:water_edge': 'natural',
    'floor:gravel': 'paved',
    'floor:asphalt': 'paved',
    'floor:cement': 'paved',
    'floor:plaza_tile': 'paved',
    'floor:sidewalk': 'paved',
    'floor:stone_tile': 'paved',
    'floor:metal_grate': 'paved',
    'floor:wood_plank': 'paved',
    'floor:rubble': 'ruin'
  };

  /** deny gana; si no hay deny y hay allow, tiene que estar en allow; sin listas = todo ok. */
  var FLOOR_PROP_RULES = {
    natural: {
      allow: null,
      deny: []
    },
    paved: {
      allow: ['stone', 'metal', 'pebble', 'scrap', 'decor:rock', 'tutorial_crate'],
      deny: ['wood', 'branch', 'decor:tree', 'decor:mushroom', 'decor:house']
    },
    ruin: {
      allow: ['stone', 'metal', 'pebble', 'scrap', 'wood', 'branch', 'decor:rock', 'decor:mushroom'],
      deny: ['decor:tree', 'decor:house']
    }
  };

  function floorFamilyOf(floorId) {
    if (!floorId) return 'natural';
    var id = String(floorId);
    if (FLOOR_FAMILY_BY_ID[id]) return FLOOR_FAMILY_BY_ID[id];
    var def = floorGet(id);
    if (def && def.use === 'capital') return 'paved';
    if (def && def.use === 'build') return 'paved';
    return 'natural';
  }

  function normalizeFloorPropKey(kind) {
    if (!kind) return '';
    var k = String(kind);
    if (k.indexOf('node:') === 0) k = k.slice(5);
    if (k === 'tree' || k === 'decor:tree') return 'decor:tree';
    if (k === 'rock' || k === 'decor:rock') return 'decor:rock';
    if (k === 'mushroom' || k === 'decor:mushroom') return 'decor:mushroom';
    if (k === 'house' || k === 'decor:house') return 'decor:house';
    return k;
  }

  /**
   * floorId bajo (x,z): patch más alto que contenga el punto, si no ground default.
   */
  function floorIdAt(x, z) {
    var bestId = null;
    var bestY = -Infinity;
    for (var i = 0; i < floorPatches.length; i++) {
      var m = floorPatches[i];
      if (!m || !m.userData) continue;
      var w = m.userData.floorW != null ? m.userData.floorW : 0;
      var d = m.userData.floorD != null ? m.userData.floorD : 0;
      if (!(w > 0 && d > 0)) continue;
      var px = m.position.x;
      var pz = m.position.z;
      if (Math.abs(x - px) > w * 0.5 || Math.abs(z - pz) > d * 0.5) continue;
      var py = m.position.y;
      if (py >= bestY) {
        bestY = py;
        bestId = m.userData.floorId || null;
      }
    }
    if (bestId) return bestId;
    try {
      if (typeof roomGround !== 'undefined' && roomGround && roomGround.mesh &&
          roomGround.mesh.userData && roomGround.mesh.userData.floorId) {
        return roomGround.mesh.userData.floorId;
      }
    } catch (e) {}
    try {
      if (typeof groundMesh !== 'undefined' && groundMesh && groundMesh.userData &&
          groundMesh.userData.floorId) {
        return groundMesh.userData.floorId;
      }
    } catch (e2) {}
    return 'floor:grass';
  }

  function floorAllowsProp(floorIdOrX, zOrKind, maybeKind) {
    var floorId;
    var kind;
    if (typeof zOrKind === 'number' && maybeKind != null) {
      floorId = floorIdAt(floorIdOrX, zOrKind);
      kind = maybeKind;
    } else {
      floorId = floorIdOrX;
      kind = zOrKind;
    }
    kind = normalizeFloorPropKey(kind);
    if (!kind) return true;
    var fam = floorFamilyOf(floorId);
    var rules = FLOOR_PROP_RULES[fam] || FLOOR_PROP_RULES.natural;
    if (rules.deny && rules.deny.indexOf(kind) !== -1) return false;
    if (rules.allow && rules.allow.length && rules.allow.indexOf(kind) === -1) return false;
    return true;
  }

  /**
   * Parche bajo nodo stone/metal (coherencia visual).
   * stone → gravel · metal → rubble. Marca autoResourceFloor para clear.
   * Size generoso: el mesh LOOK del nodo tapa ~1–2 m; el aro tiene que sobresalir.
   */
  function stampFloorUnderResource(type, x, z, opts) {
    opts = opts || {};
    type = String(type || '');
    if (type !== 'stone' && type !== 'metal') return null;
    if (typeof placeFloorPatch !== 'function') return null;
    var id = type === 'metal' ? 'floor:rubble' : 'floor:gravel';
    var size = opts.size != null ? opts.size : 5.0;
    var top = groundVisualTopY();
    // Explicit Y: no pasar undefined (opts.y: undefined pisaba el default).
    var y = (opts.y != null) ? opts.y : (top + 0.11);
    var mesh = placeFloorPatch(id, x, z, size, size, {
      y: y,
      govCapitalFloor: false
    });
    if (mesh) {
      mesh.userData.autoResourceFloor = true;
      mesh.userData.resourceStampType = type;
      mesh.renderOrder = 6;
      try {
        if (mesh.material) {
          mesh.material.polygonOffset = true;
          mesh.material.polygonOffsetFactor = -2;
          mesh.material.polygonOffsetUnits = -4;
          mesh.material.needsUpdate = true;
        }
      } catch (eMat) {}
    }
    return mesh;
  }

  function clearAutoResourceFloors() {
    return clearFloorPatches(function (m) {
      return !!(m && m.userData && m.userData.autoResourceFloor);
    });
  }

  /** Saca nodos/loose/decor auto que quedaron sobre piso que los niega (post-patches). */
  function scrubPropsForbiddenOnFloors() {
    var removed = 0;
    function keyOf(obj) {
      if (!obj) return '';
      if (obj.isResourceNode || obj.type === 'wood' || obj.type === 'stone' || obj.type === 'metal') {
        return obj.type || '';
      }
      var ud = obj.userData || {};
      if (ud.itemKey) return ud.itemKey;
      if (ud.lookId) return ud.lookId;
      if (ud.autoLoose && obj.name) return obj.name;
      return ud.identityId || '';
    }
    function scrubList(arr, isArr) {
      if (!arr) return;
      var list = isArr ? arr.slice() : arr.slice();
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (!o || !o.position) continue;
        var ud = o.userData || {};
        if (ud.govPlazaShowcase || ud.govCapitalFloor || ud.isFloorPatch) continue;
        if (!(ud.autoResource || ud.autoLoose || o.isResourceNode)) continue;
        var k = keyOf(o);
        if (!k) continue;
        if (floorAllowsProp(o.position.x, o.position.z, k)) continue;
        try {
          if (o.parent) o.parent.remove(o);
          if (typeof scene !== 'undefined' && scene) scene.remove(o);
        } catch (e) {}
        try {
          if (typeof collidableObjects !== 'undefined') {
            var ci = collidableObjects.indexOf(o);
            if (ci > -1) collidableObjects.splice(ci, 1);
            if (ud.collideMesh) {
              var cj = collidableObjects.indexOf(ud.collideMesh);
              if (cj > -1) collidableObjects.splice(cj, 1);
            }
          }
        } catch (e2) {}
        try {
          if (typeof resourceNodes !== 'undefined') {
            var ri = resourceNodes.indexOf(o);
            if (ri > -1) resourceNodes.splice(ri, 1);
          }
        } catch (e3) {}
        try {
          if (typeof worldItems !== 'undefined') {
            var wi = worldItems.indexOf(o);
            if (wi > -1) worldItems.splice(wi, 1);
          }
        } catch (e4) {}
        removed++;
      }
    }
    try { if (typeof resourceNodes !== 'undefined') scrubList(resourceNodes, true); } catch (eR) {}
    try { if (typeof worldItems !== 'undefined') scrubList(worldItems, true); } catch (eW) {}
    try { console.warn('[floor] scrub forbidden props', removed); } catch (eL) {}
    return removed;
  }

  function clearFloorPatches(filterFn) {
    var kept = [];
    for (var i = 0; i < floorPatches.length; i++) {
      var m = floorPatches[i];
      if (filterFn && !filterFn(m)) { kept.push(m); continue; }
      try { if (m.parent) m.parent.remove(m); } catch (e) {}
      try { if (typeof scene !== 'undefined' && scene) scene.remove(m); } catch (e2) {}
    }
    floorPatches.length = 0;
    for (var j = 0; j < kept.length; j++) floorPatches.push(kept[j]);
  }

  /**
   * Base del tótem/ancla capital: damero 5×5 de baldosas (nada en la puerta del municipio).
   * Celdas 2 m (= tileM plaza) → pad 10×10 m centrado en layout.anchor.
   */
  function placeGovCapitalPlazaFloors(layout) {
    layout = layout || (typeof getGovCapitalLayout === 'function' ? getGovCapitalLayout() : null);
    if (!layout || !layout.anchor) return [];
    clearFloorPatches(function (m) { return m && m.userData && m.userData.govCapitalFloor; });
    var ax = layout.anchor.x;
    var az = layout.anchor.z;
    var n = 5;
    var cell = 2;
    var half = (n * cell) * 0.5;
    var placed = [];
    var top = groundVisualTopY();
    var yUnder = top + 0.035;
    var yBase = top + 0.05;
    // Bajo cemento un poco más ancho (marco) — identidad de “plinto”
    var under = placeFloorPatch('floor:cement', ax, az, n * cell + 1.2, n * cell + 1.2, {
      govCapitalFloor: true,
      y: yUnder
    });
    if (under) placed.push(under);
    for (var iz = 0; iz < n; iz++) {
      for (var ix = 0; ix < n; ix++) {
        var x = ax - half + cell * 0.5 + ix * cell;
        var z = az - half + cell * 0.5 + iz * cell;
        // Damero plaza / sidewalk para leer el 5×5 a distancia
        var id = ((ix + iz) % 2 === 0) ? 'floor:plaza_tile' : 'floor:sidewalk';
        var m = placeFloorPatch(id, x, z, cell * 0.96, cell * 0.96, {
          govCapitalFloor: true,
          y: yBase
        });
        if (m) placed.push(m);
      }
    }
    try {
      console.warn('[floor] totem pad 5x5', {
        cells: n * n,
        at: { x: ax, z: az },
        y: yBase,
        groundTop: top,
        placed: placed.length
      });
    } catch (eLog) {}
    try { scrubPropsForbiddenOnFloors(); } catch (eScrub) {}
    return placed;
  }

  // Attach id onto FLOOR entries for cache keys
  Object.keys(FLOOR).forEach(function (id) { FLOOR[id].id = id; });

  global.FLOOR = FLOOR;
  global.FLOOR_FOOTSTEP_ALIAS = FLOOR_FOOTSTEP_ALIAS;
  global.FLOOR_FAMILY_BY_ID = FLOOR_FAMILY_BY_ID;
  global.FLOOR_PROP_RULES = FLOOR_PROP_RULES;
  global.floorGet = floorGet;
  global.lookHasFloor = lookHasFloor;
  global.floorFamilyOf = floorFamilyOf;
  global.floorIdAt = floorIdAt;
  global.floorAllowsProp = floorAllowsProp;
  global.scrubPropsForbiddenOnFloors = scrubPropsForbiddenOnFloors;
  global.stampFloorUnderResource = stampFloorUnderResource;
  global.clearAutoResourceFloors = clearAutoResourceFloors;
  global.resolveFloorFootstep = resolveFloorFootstep;
  global.textureFromFloor = textureFromFloor;
  global.materialFromFloor = materialFromFloor;
  global.materialCloneFromFloor = materialCloneFromFloor;
  global.placeFloorPatch = placeFloorPatch;
  global.clearFloorPatches = clearFloorPatches;
  global.placeGovCapitalPlazaFloors = placeGovCapitalPlazaFloors;
  global.floorPatches = floorPatches;

  try { console.info('[FLOOR] registered', Object.keys(FLOOR).length, 'tiles'); } catch (e) {}
})(typeof window !== 'undefined' ? window : this);


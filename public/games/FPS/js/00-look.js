// js/00-look.js — Capa LOOK (pixel / 2D·2.5D) sobre IDENTITY + COLOR.
// LOAD: after 00-identity.js, before 02-systems / world builders.
// Contrato §15 flavor: LOOK[id] = cómo se dibuja; IDENTITY = qué es.
(function (global) {
  'use strict';

  /**
   * 'pixel' = meshFromLook cuando hay entrada LOOK.
   * 'primitives' = builders legacy (createModel / etc.) sin LOOK.
   * El primer port (decor:tree) usa pixel; el resto del juego sigue primitives.
   */
  var LOOK_MODE = 'pixel';

  /**
   * @typedef {{ token?: string, fallback?: number|string }|string|number} LookSwatch
   * palette[ch] → token COLOR, '#rrggbb', hex number, o { token, fallback }
   */
  /** @type {Object.<string, object>} */
  var LOOK = {
    // Port 1 desde CANTERA Props 2D GEMINI (pixel_tree / cross2d) — bases del pipeline.
    'decor:tree': {
      id: 'decor:tree',
      identityId: 'decor:tree',
      mode: 'cross2d',
      size: 3.0,
      collideRadius: 0.35,
      // Tokens COLOR + fallback hex del mock (fidelidad del primer port).
      palette: {
        a: { token: 'wood-prop', fallback: 0x2a1810 },
        b: { token: 'res-wood', fallback: 0x5a3822 },
        c: { token: 'wood-haft', fallback: 0x7a4e30 },
        '1': { token: 'flora-leaf', fallback: 0x1b4d22 },
        '2': { token: 'ok-green-world', fallback: 0x2d7a36 },
        '3': { token: 'flora-leaf', fallback: 0x4ca644 },
        '4': { token: 'fauna', fallback: 0x7ed459 },
        f: { token: 'accent-red', fallback: 0xd93b3b }
      },
      grid: [
        '......2332......',
        '....23443322....',
        '...2343323321...',
        '..2332f2234321..',
        '.23432212332211.',
        '.2332233221f221.',
        '..122343221121..',
        '..112232212211..',
        '...1112111111...',
        '.....11ab11.....',
        '......abca......',
        '......abca......',
        '......abca......',
        '.....aabcaa.....',
        '....aabcbcaa....',
        '...21aabcaa12...'
      ]
    }
  };

  var _texCache = Object.create(null);
  var _billboards = [];

  function lookGet(id) {
    if (!id) return null;
    if (LOOK[id]) return LOOK[id];
    for (var k in LOOK) {
      if (LOOK[k] && LOOK[k].identityId === id) return LOOK[k];
    }
    return null;
  }

  function lookParseHex(v, fallback) {
    if (typeof v === 'number' && isFinite(v)) return v >>> 0;
    if (typeof v === 'string' && v.charAt(0) === '#') {
      var n = parseInt(v.slice(1), 16);
      return isFinite(n) ? n : (fallback || 0xffffff);
    }
    return fallback != null ? fallback : 0xffffff;
  }

  /** Resuelve swatch de palette → hex numérico (via COLOR token si hay). */
  function lookResolveSwatch(swatch) {
    if (swatch == null) return 0xffffff;
    if (typeof swatch === 'number') return swatch >>> 0;
    if (typeof swatch === 'string') {
      if (swatch.charAt(0) === '#') return lookParseHex(swatch, 0xffffff);
      if (typeof identityColor === 'function') return identityColor(swatch, 0xffffff);
      return 0xffffff;
    }
    if (typeof swatch === 'object') {
      var fb = lookParseHex(swatch.fallback, 0xffffff);
      if (swatch.token && typeof identityColor === 'function') {
        return identityColor(swatch.token, fb);
      }
      return fb;
    }
    return 0xffffff;
  }

  function lookResolvePaletteCss(palette) {
    var out = Object.create(null);
    if (!palette) return out;
    for (var ch in palette) {
      if (!Object.prototype.hasOwnProperty.call(palette, ch)) continue;
      var hex = lookResolveSwatch(palette[ch]);
      var s = hex.toString(16);
      while (s.length < 6) s = '0' + s;
      out[ch] = '#' + s;
    }
    return out;
  }

  /**
   * CanvasTexture nearest desde grid ASCII + palette LOOK.
   * @param {string[]} grid
   * @param {object} palette
   * @param {string} [cacheKey]
   */
  function makePixelTextureFromGrid(grid, palette, cacheKey) {
    if (typeof THREE === 'undefined') throw new Error('makePixelTextureFromGrid: THREE missing');
    var key = cacheKey || (grid.join('|') + '::' + JSON.stringify(palette));
    if (_texCache[key]) return _texCache[key];
    if (typeof document === 'undefined') return null;

    var rows = grid.length;
    var cols = grid[0].length;
    var c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var cssPal = lookResolvePaletteCss(palette);
    for (var r = 0; r < rows; r++) {
      var row = grid[r];
      for (var col = 0; col < cols; col++) {
        var ch = row[col];
        if (!ch || ch === '.' || cssPal[ch] == null) continue;
        ctx.fillStyle = cssPal[ch];
        ctx.fillRect(col, r, 1, 1);
      }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    _texCache[key] = tex;
    return tex;
  }

  function textureFromLook(id) {
    var def = lookGet(id);
    if (!def || !def.grid) return null;
    return makePixelTextureFromGrid(def.grid, def.palette, String(def.id) + '|tex');
  }

  function makeLookSpriteMaterial(tex) {
    // Clone-ready path: callers that mutate must .clone(). Shared OK if read-only.
    return new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0,
      flatShading: true,
      depthWrite: true
    });
  }

  /**
   * Mesh / Group desde LOOK.
   * Modes v1: cross2d | billboard2d. layers25d → después.
   * @param {string} id
   * @param {string} [modeOverride]
   * @returns {THREE.Object3D|null}
   */
  function meshFromLook(id, modeOverride) {
    var def = lookGet(id);
    if (!def) return null;
    if (typeof THREE === 'undefined') throw new Error('meshFromLook: THREE missing');

    var mode = modeOverride || def.mode || 'cross2d';
    var tex = textureFromLook(id);
    if (!tex) return null;
    var mat = makeLookSpriteMaterial(tex);
    var size = def.size != null ? def.size : 3;
    var geo = new THREE.PlaneGeometry(size, size);
    var group = new THREE.Group();
    group.name = 'Look_' + def.id;
    group.userData.lookId = def.id;
    group.userData.lookMode = mode;
    group.userData.kind = 'lookProp';

    if (mode === 'billboard2d') {
      var plane = new THREE.Mesh(geo, mat);
      plane.position.y = size / 2;
      plane.castShadow = false;
      plane.receiveShadow = false;
      plane.raycast = function () {};
      group.add(plane);
      group.userData.billboard = true;
      _billboards.push(group);
    } else {
      // cross2d default — dos planos en X (barato, sin update de yaw)
      var p1 = new THREE.Mesh(geo, mat);
      p1.position.y = size / 2;
      p1.raycast = function () {};
      var p2 = new THREE.Mesh(geo.clone(), mat);
      p2.position.y = size / 2;
      p2.rotation.y = Math.PI / 2;
      p2.raycast = function () {};
      group.add(p1, p2);
    }

    var cr = def.collideRadius != null ? def.collideRadius : 0.35;
    if (cr > 0) {
      var col = new THREE.Mesh(
        new THREE.BoxGeometry(cr * 2, size * 0.7, cr * 2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      col.position.y = size * 0.35;
      col.name = 'LookCollider';
      col.userData.lookCollider = true;
      group.add(col);
      group.userData.collideMesh = col;
    }

    return group;
  }

  /**
   * Coloca un prop LOOK en el mundo (decor prototype).
   * @param {string} id
   * @param {number} x
   * @param {number} z
   * @param {{y?:number, rotY?:number, mode?:string, collide?:boolean}} [opts]
   */
  function placeLookProp(id, x, z, opts) {
    opts = opts || {};
    if (LOOK_MODE === 'primitives') return null;
    var mesh = meshFromLook(id, opts.mode);
    if (!mesh) return null;
    var y = opts.y != null ? opts.y : 0;
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.updateMatrixWorld(true);
    try {
      mesh.userData.worldBoundingBox = new THREE.Box3().setFromObject(mesh);
      mesh.userData.solid = opts.collide !== false;
      mesh.isStatic = true;
    } catch (e) {}
    if (typeof scene !== 'undefined' && scene) scene.add(mesh);
    // Collider = caja invisible hija; el group queda en roomObjects para cleanup de nivel.
    if (opts.collide !== false && typeof collidableObjects !== 'undefined' && collidableObjects) {
      var hit = mesh.userData.collideMesh || mesh;
      try {
        hit.updateMatrixWorld(true);
        hit.userData.worldBoundingBox = new THREE.Box3().setFromObject(hit);
        hit.userData.solid = true;
        hit.isStatic = true;
      } catch (e2) {}
      if (collidableObjects.indexOf(hit) === -1) collidableObjects.push(hit);
    }
    if (typeof roomObjects !== 'undefined' && roomObjects && roomObjects.indexOf(mesh) === -1) {
      roomObjects.push(mesh);
    }
    return mesh;
  }

  /** Yaw billboards hacia la cámara (llamar desde el loop si hay alguno). */
  function updateLookBillboards(camera) {
    if (!camera || !_billboards.length) return;
    for (var i = 0; i < _billboards.length; i++) {
      var g = _billboards[i];
      if (!g || !g.parent) continue;
      g.rotation.y = Math.atan2(
        (camera.position.x - g.position.x),
        (camera.position.z - g.position.z)
      );
    }
  }

  function lookClearBillboards() {
    _billboards.length = 0;
  }

  global.LOOK = LOOK;
  global.LOOK_MODE = LOOK_MODE;
  global.lookGet = lookGet;
  global.lookResolveSwatch = lookResolveSwatch;
  global.textureFromLook = textureFromLook;
  global.meshFromLook = meshFromLook;
  global.placeLookProp = placeLookProp;
  global.updateLookBillboards = updateLookBillboards;
  global.lookClearBillboards = lookClearBillboards;
  global.makePixelTextureFromGrid = makePixelTextureFromGrid;
})(typeof window !== 'undefined' ? window : this);

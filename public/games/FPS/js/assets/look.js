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
    var k;
    for (k in LOOK) {
      if (LOOK[k] && LOOK[k].identityId === id) return LOOK[k];
    }
    // struct:stairs → stairs, etc.
    var s = String(id);
    var colon = s.indexOf(':');
    if (colon >= 0) {
      var bare = s.slice(colon + 1);
      if (LOOK[bare]) return LOOK[bare];
    }
    // IDENTITY aliases (struct:stairs aliases: ['stairs'])
    if (typeof IDENTITY !== 'undefined' && IDENTITY[id] && IDENTITY[id].aliases) {
      var als = IDENTITY[id].aliases;
      for (var i = 0; i < als.length; i++) {
        if (LOOK[als[i]]) return LOOK[als[i]];
      }
    }
    return null;
  }

  /** Mueve hijos + collideMesh de un meshProp LOOK hacia target Group. */
  function adoptLookPropInto(lookG, targetG) {
    var solids = [];
    if (!lookG || !targetG) return solids;
    while (lookG.children.length) {
      var c = lookG.children[0];
      lookG.remove(c);
      targetG.add(c);
      if (c.isMesh && !(c.userData && c.userData.lookCollider)) solids.push(c);
    }
    if (lookG.userData && lookG.userData.collideMesh) {
      targetG.userData.collideMesh = lookG.userData.collideMesh;
    }
    if (lookG.userData && lookG.userData.lookId) {
      targetG.userData.lookId = lookG.userData.lookId;
      targetG.userData.lookMode = lookG.userData.lookMode;
    }
    return solids;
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

  var LOD_FAR_M = 22;
  var _lodProps = [];

  function lookHas(id) {
    return !!lookGet(id);
  }

  /**
   * CanvasTexture nearest desde grid ASCII + palette LOOK.
   * @param {string[]} grid
   * @param {object} palette
   * @param {string} [cacheKey]
   * @param {number} [repeatX]
   * @param {number} [repeatY]
   */
  function makePixelTextureFromGrid(grid, palette, cacheKey, repeatX, repeatY) {
    if (typeof THREE === 'undefined') throw new Error('makePixelTextureFromGrid: THREE missing');
    if (!grid || !grid.length || !grid[0]) return null;
    var key = cacheKey || (grid.join('|') + '::' + JSON.stringify(palette) + '|' + (repeatX || 1) + 'x' + (repeatY || 1));
    if (_texCache[key]) return _texCache[key];
    if (typeof document === 'undefined') return null;

    var rows = grid.length;
    var cols = grid[0].length;
    var c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cols, rows);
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
    if (repeatX || repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    tex.needsUpdate = true;
    _texCache[key] = tex;
    return tex;
  }

  function textureFromLook(id, which) {
    var def = lookGet(id);
    if (!def) return null;
    which = which || 'main';
    if (which === 'far' && def.view2d && def.view2d.grid) {
      return makePixelTextureFromGrid(
        def.view2d.grid,
        def.view2d.palette || def.palette,
        String(def.id) + '|far'
      );
    }
    if (which === 'icon' && def.icon && def.icon.grid) {
      return makePixelTextureFromGrid(def.icon.grid, def.icon.palette || def.palette, String(def.id) + '|icon');
    }
    var grid = def.grid;
    if (!grid && def.layers && def.layers[0] && def.layers[0].grid) grid = def.layers[0].grid;
    if (!grid && def.view2d && def.view2d.grid) grid = def.view2d.grid;
    if (!grid) return null;
    var pal = def.palette || (def.view2d && def.view2d.palette);
    return makePixelTextureFromGrid(grid, pal, String(def.id) + '|tex');
  }

  function makeLookSpriteMaterial(tex) {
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

  function makeInvisibleColliderMat() {
    return new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xff00ff
    });
  }

  /** layers25d merge (GEMINI makeMergedPixelLayers) — vertex colors, flat. */
  function makeMergedPixelLayers(layers, palette, pixelSize) {
    if (typeof THREE === 'undefined' || !layers || !layers.length) return null;
    pixelSize = pixelSize != null ? pixelSize : 0.065;
    var unitBox = new THREE.BoxGeometry(1, 1, 1);
    var uPos = unitBox.attributes.position;
    var uNorm = unitBox.attributes.normal;
    var uIdx = unitBox.index;
    var positions = [];
    var normals = [];
    var colors = [];
    var indices = [];
    var colObj = new THREE.Color();
    var vertBase = 0;
    var li, r, c, ch, row, grid, rows, cols, depth, zOff, v, k, hex;

    for (li = 0; li < layers.length; li++) {
      grid = layers[li].grid;
      if (!grid || !grid.length) continue;
      rows = grid.length;
      cols = grid[0].length;
      depth = layers[li].depth != null ? layers[li].depth : pixelSize;
      zOff = layers[li].zOffset || 0;
      for (r = 0; r < rows; r++) {
        row = grid[r];
        for (c = 0; c < cols; c++) {
          ch = row[c];
          if (!ch || ch === '.' || palette[ch] == null) continue;
          hex = lookResolveSwatch(palette[ch]);
          colObj.setHex(hex);
          var px = (c - cols / 2 + 0.5) * pixelSize;
          var py = (rows - 1 - r + 0.5) * pixelSize;
          var pz = zOff;
          for (v = 0; v < uPos.count; v++) {
            positions.push(
              uPos.getX(v) * pixelSize + px,
              uPos.getY(v) * pixelSize + py,
              uPos.getZ(v) * depth + pz
            );
            normals.push(uNorm.getX(v), uNorm.getY(v), uNorm.getZ(v));
            colors.push(colObj.r, colObj.g, colObj.b);
          }
          for (k = 0; k < uIdx.count; k++) {
            indices.push(uIdx.getX(k) + vertBase);
          }
          vertBase += uPos.count;
        }
      }
    }
    unitBox.dispose();
    if (!positions.length) return null;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.85,
        metalness: 0.05
      })
    );
  }

  function makeTexBox(w, h, d, tex, roughness) {
    return new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        map: tex || null,
        color: tex ? 0xffffff : 0x888888,
        roughness: roughness != null ? roughness : 0.88,
        metalness: 0.05,
        flatShading: true
      })
    );
  }

  function attachLookCollider(group, def, sizeHint) {
    var cr = def.collideRadius;
    var cw = def.collideW;
    var ch = def.collideH;
    var cd = def.collideD;
    if (cr == null && cw == null && def.collide === false) return;
    if (cr == null && cw == null) cr = 0.35;
    var sx = cw != null ? cw : (cr * 2);
    var sy = ch != null ? ch : (sizeHint != null ? sizeHint * 0.7 : 1.2);
    var sz = cd != null ? cd : (cr != null ? cr * 2 : sx);
    var col = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      makeInvisibleColliderMat()
    );
    col.visible = true;
    col.position.y = sy * 0.5;
    col.name = 'LookCollider';
    col.userData.lookCollider = true;
    col.userData.solid = true;
    col.isStatic = true;
    group.add(col);
    group.userData.collideMesh = col;
  }

  function meshBillboardOrCross(def, mode) {
    var tex = null;
    var useBb = (mode === 'billboard2d' || mode === 'flat2d' || mode === 'flatFloor2d');
    if (useBb && def.view2d && def.view2d.grid) {
      tex = makePixelTextureFromGrid(
        def.view2d.grid,
        def.view2d.palette || def.palette,
        String(def.id) + '|bb'
      );
    } else if (def.view2d && def.view2d.grid) {
      tex = makePixelTextureFromGrid(
        def.view2d.grid,
        def.view2d.palette || def.palette,
        String(def.id) + '|v2d'
      );
    } else {
      tex = textureFromLook(def.id, 'main');
    }
    if (!tex) return null;
    var mat = makeLookSpriteMaterial(tex);
    var size = def.size;
    if (size == null && def.view2d && def.view2d.width) size = def.view2d.width;
    // layers25d sin view2d.width: estimar por pixelSize × grid (evita far enano a 1.2)
    if (size == null && def.layers && def.layers[0] && def.layers[0].grid) {
      var _ps = def.pixelSize != null ? def.pixelSize : 0.065;
      var _lg = def.layers[0].grid;
      size = Math.max(_lg[0].length, _lg.length) * _ps;
    }
    if (size == null && def.view2d && def.view2d.pixelSize && def.layers && def.layers[0] && def.layers[0].grid) {
      size = Math.max(def.layers[0].grid[0].length, def.layers[0].grid.length) * def.view2d.pixelSize;
    }
    if (size == null) size = 1.2;
    var planeW = (def.view2d && def.view2d.width) || size;
    var planeH = (def.view2d && def.view2d.height) || size;
    if (!(def.view2d && def.view2d.width) && def.layers && def.layers[0] && def.layers[0].grid) {
      var _ps2 = def.pixelSize != null ? def.pixelSize : 0.065;
      planeW = def.layers[0].grid[0].length * _ps2;
      planeH = def.layers[0].grid.length * _ps2;
    }
    var geo = new THREE.PlaneGeometry(planeW, planeH);
    var group = new THREE.Group();
    group.name = 'Look_' + def.id;
    group.userData.lookId = def.id;
    group.userData.lookMode = mode;
    group.userData.kind = 'lookProp';
    if (useBb || mode === 'billboard2d') {
      var plane = new THREE.Mesh(geo, mat);
      plane.position.y = planeH / 2;
      plane.raycast = function () {};
      group.add(plane);
      group.userData.billboard = true;
      group.userData.planeW = planeW;
      group.userData.planeH = planeH;
      _billboards.push(group);
    } else {
      var p1 = new THREE.Mesh(geo, mat);
      p1.position.y = planeH / 2;
      p1.raycast = function () {};
      var p2 = new THREE.Mesh(geo.clone(), mat);
      p2.position.y = planeH / 2;
      p2.rotation.y = Math.PI / 2;
      p2.raycast = function () {};
      group.add(p1, p2);
      group.userData.planeW = planeW;
      group.userData.planeH = planeH;
    }
    attachLookCollider(group, def, Math.max(planeW, planeH));
    return group;
  }

  /**
   * Escala el far (planos billboard/cross) al bounding box visual del near.
   * Así el pop LOD no achica/agranda el prop.
   */
  function fitLookFarToNear(near, far) {
    if (!near || !far || typeof THREE === 'undefined') return;
    var hidden = [];
    near.traverse(function (o) {
      if (o.userData && o.userData.lookCollider) {
        hidden.push(o);
        o.visible = false;
      }
    });
    near.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(near);
    var hi;
    for (hi = 0; hi < hidden.length; hi++) hidden[hi].visible = true;
    if (!box || box.isEmpty()) return;
    var size = new THREE.Vector3();
    box.getSize(size);
    var w = Math.max(size.x, size.z, 0.12);
    var h = Math.max(size.y, 0.12);
    // Cap suave: props muy flat en un eje no deben quedar como aguja
    if (w < h * 0.25) w = h * 0.35;
    if (h < w * 0.25) h = w * 0.35;
    var minY = box.min.y;
    // box está en espacio del parent común (root); far es hermano de near
    far.traverse(function (o) {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
      var pw = (o.geometry.parameters && o.geometry.parameters.width) || 1;
      var ph = (o.geometry.parameters && o.geometry.parameters.height) || 1;
      if (!(pw > 0) || !(ph > 0)) return;
      o.scale.set(w / pw, h / ph, 1);
      o.position.y = minY + h * 0.5;
    });
    far.userData.fitToNear = { w: w, h: h, minY: minY };
  }

  function meshLayers25d(def) {
    if (!def.layers || !def.layers.length) return null;
    var pixelSize = def.pixelSize != null ? def.pixelSize : 0.065;
    var mesh = makeMergedPixelLayers(def.layers, def.palette, pixelSize);
    if (!mesh) return null;
    var group = new THREE.Group();
    group.name = 'Look_' + def.id;
    group.userData.lookId = def.id;
    group.userData.lookMode = 'layers25d';
    group.userData.kind = 'lookProp';
    if (def.baseY) mesh.position.y = def.baseY;
    group.add(mesh);
    var bb = mesh.geometry && mesh.geometry.boundingBox;
    var h = bb ? (bb.max.y - bb.min.y) : 1;
    var w = bb ? Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) : 0.8;
    if (def.collide !== false) {
      attachLookCollider(group, {
        collideW: def.collideW != null ? def.collideW : w * 0.9,
        collideH: def.collideH != null ? def.collideH : Math.max(0.4, h * 0.85),
        collideD: def.collideD != null ? def.collideD : w * 0.9,
        collide: true
      }, h);
    }
    return group;
  }

  /**
   * Mesh mundo “cerca” según def.mode / renderMode.
   */
  function meshNearFromLook(id) {
    var def = lookGet(id);
    if (!def) return null;
    var mode = def.mode || def.renderMode || 'layers25d';
    if (mode === 'layers25d') return meshLayers25d(def);
    if (mode === 'billboard2d' || mode === 'cross2d') return meshBillboardOrCross(def, mode);
    // Placeables / structs: por ahora layers o cross si hay datos; builders *Prop llegan después.
    if (def.layers) return meshLayers25d(def);
    if (def.grid) return meshBillboardOrCross(def, def.mode === 'billboard2d' ? 'billboard2d' : 'cross2d');
    return null;
  }

  /** Mesh mundo “lejos” (figurita billboard/cross). */
  function meshFarFromLook(id) {
    var def = lookGet(id);
    if (!def) return null;
    if (def.lod === false) return meshNearFromLook(id);
    var farMode = (def.view2d && def.view2d.mode) || 'billboard2d';
    if (farMode === 'flat2d' || farMode === 'flatFloor2d') farMode = 'billboard2d';
    if (def.mode === 'cross2d' && !def.view2d) farMode = 'cross2d';
    return meshBillboardOrCross(def, farMode);
  }

  /**
   * Mesh / Group desde LOOK (compat). modeOverride fuerza far/near mode.
   */
  function meshFromLook(id, modeOverride) {
    var def = lookGet(id);
    if (!def) return null;
    if (typeof THREE === 'undefined') throw new Error('meshFromLook: THREE missing');
    if (modeOverride === 'far' || modeOverride === 'billboard2d') return meshFarFromLook(id);
    if (modeOverride === 'near' || modeOverride === 'layers25d') return meshNearFromLook(id);
    if (modeOverride === 'cross2d' || modeOverride === 'billboard2d') {
      return meshBillboardOrCross(def, modeOverride);
    }
    return meshNearFromLook(id);
  }

  /**
   * Viewmodel / mano: layers25d compacto (toyscale 3D + pixel).
   * @param {string} id
   * @param {{scale?:number}} [opts]
   */
  function meshHandFromLook(id, opts) {
    opts = opts || {};
    var def = lookGet(id);
    if (!def) return null;
    var g = meshNearFromLook(id);
    if (!g) return null;
    var hs = (def.hand && def.hand.scale != null) ? def.hand.scale : (opts.scale != null ? opts.scale : 0.85);
    g.scale.setScalar(hs);
    if (def.hand && def.hand.pos) {
      g.position.set(def.hand.pos[0] || 0, def.hand.pos[1] || 0, def.hand.pos[2] || 0);
    }
    if (def.hand && def.hand.rotY != null) g.rotation.y = def.hand.rotY;
    g.userData.lookSurface = 'hand';
    return g;
  }

  /**
   * Icono 2D (dataURL o canvas) desde grid LOOK para fillIconElement.
   * @returns {{ canvas: HTMLCanvasElement, dataUrl: string }|null}
   */
  function iconFromLook(id, px) {
    var def = lookGet(id);
    if (!def || typeof document === 'undefined') return null;
    var grid = (def.icon && def.icon.grid) || def.grid ||
      (def.layers && def.layers[0] && def.layers[0].grid) ||
      (def.view2d && def.view2d.grid);
    var pal = (def.icon && def.icon.palette) || def.palette ||
      (def.view2d && def.view2d.palette);
    if (!grid || !pal) return null;
    px = px || 4;
    var rows = grid.length;
    var cols = grid[0].length;
    var c = document.createElement('canvas');
    c.width = cols * px;
    c.height = rows * px;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var cssPal = lookResolvePaletteCss(pal);
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        var ch = grid[r][col];
        if (!ch || ch === '.' || cssPal[ch] == null) continue;
        ctx.fillStyle = cssPal[ch];
        ctx.fillRect(col * px, r * px, px, px);
      }
    }
    var dataUrl = null;
    try { dataUrl = c.toDataURL('image/png'); } catch (e) {}
    return { canvas: c, dataUrl: dataUrl, width: c.width, height: c.height };
  }

  /** Grupo mundo con near+far children + LOD registro. */
  function meshWorldLodFromLook(id) {
    var def = lookGet(id);
    if (!def) return null;
    var root = new THREE.Group();
    root.name = 'LookLod_' + (def.id || id);
    root.userData.lookId = def.id || id;
    root.userData.kind = 'lookProp';
    root.userData.lod = def.lod !== false;
    var near = meshNearFromLook(id);
    var far = (def.lod === false) ? null : meshFarFromLook(id);
    if (near) {
      near.userData.lookLod = 'near';
      root.add(near);
      // Collider en el root: sigue activo aunque near se oculte a distancia.
      if (near.userData.collideMesh) {
        var col = near.userData.collideMesh;
        if (col.parent) col.parent.remove(col);
        root.add(col);
        root.userData.collideMesh = col;
        near.userData.collideMesh = col;
      }
    }
    if (far && far !== near) {
      far.userData.lookLod = 'far';
      far.visible = false;
      if (far.userData.collideMesh && far.userData.collideMesh.parent) {
        far.remove(far.userData.collideMesh);
        far.userData.collideMesh = null;
      }
      if (near) fitLookFarToNear(near, far);
      root.add(far);
    }
    root.userData.near = near;
    root.userData.far = far;
    if (root.userData.lod && far) _lodProps.push(root);
    return root;
  }

  /**
   * Si el id tiene LOD, devuelve meshWorldLodFromLook; si no, meshNear/meshProp.
   * Usar en place* para no aplastar near/far.
   */
  function meshWorldFromLook(id) {
    var def = lookGet(id);
    if (!def) return null;
    if (def.lod !== false) return meshWorldLodFromLook(id);
    return meshNearFromLook(id);
  }

  var _lodCamWorld = null;
  var _lodRootWorld = null;

  function updateLookLod(camera) {
    if (!camera || !_lodProps.length) return;
    // camera.position es LOCAL al player — hay que usar mundo.
    if (!_lodCamWorld) _lodCamWorld = new THREE.Vector3();
    if (!_lodRootWorld) _lodRootWorld = new THREE.Vector3();
    camera.getWorldPosition(_lodCamWorld);
    var farM = LOD_FAR_M;
    var i, root, def, d2, lim, lim2, useFar, wasFar, yaw;
    var cx = _lodCamWorld.x;
    var cz = _lodCamWorld.z;
    for (i = 0; i < _lodProps.length; i++) {
      root = _lodProps[i];
      if (!root || !root.parent) continue;
      def = lookGet(root.userData.lookId);
      lim = (def && def.lodFar != null) ? def.lodFar : farM;
      lim2 = lim * lim;
      root.getWorldPosition(_lodRootWorld);
      d2 = (_lodRootWorld.x - cx) * (_lodRootWorld.x - cx) +
        (_lodRootWorld.z - cz) * (_lodRootWorld.z - cz);
      useFar = d2 >= lim2;
      wasFar = !!root.userData._lodUseFar;
      if (root.userData.near) root.userData.near.visible = !useFar;
      if (root.userData.far) root.userData.far.visible = useFar;

      // Facing hacia cámara (mismo criterio que el billboard far).
      // En far: el root mira al player. Al pasar a near, se congela ese yaw
      // para que el 3D respete el frente que tenías en 2D.
      yaw = Math.atan2(cx - _lodRootWorld.x, cz - _lodRootWorld.z);
      if (useFar) {
        root.rotation.y = yaw;
        // El yaw lo lleva el root; el hijo far no debe sumar otra rotación.
        if (root.userData.far) root.userData.far.rotation.y = 0;
      } else if (wasFar) {
        root.rotation.y = yaw;
      }
      // NOTA colliders: el resolver usa la AABB cacheada al colocar el prop.
      // Rotar el root sin refrescarla dejaba el collider en la pose inicial
      // (pared invisible corrida / hueco donde el mesh ya estaba). Refrescar
      // sólo cuando el yaw realmente cambia.
      if ((useFar || wasFar) && root.userData._lodYaw !== yaw) {
        root.userData._lodYaw = yaw;
        var _col = root.userData.collideMesh;
        if (_col) {
          try {
            _col.updateMatrixWorld(true);
            _col.userData.worldBoundingBox = new THREE.Box3().setFromObject(_col, true);
            if (root.userData.worldBoundingBox) {
              root.userData.worldBoundingBox = new THREE.Box3().setFromObject(root, true);
            }
          } catch (eColLod) {}
        }
      }
      root.userData._lodUseFar = useFar;
    }
  }

  /**
   * Coloca un prop LOOK en el mundo.
   * @param {string} id
   * @param {number} x
   * @param {number} z
   * @param {{y?:number, rotY?:number, mode?:string, collide?:boolean, lod?:boolean}} [opts]
   */
  function placeLookProp(id, x, z, opts) {
    opts = opts || {};
    if (LOOK_MODE === 'primitives') return null;
    // Piso 3D: no decor:tree/mushroom/house sobre paved (salvo force).
    if (!opts.forceFloor && typeof floorAllowsProp === 'function') {
      try {
        if (!floorAllowsProp(x, z, id)) return null;
      } catch (eFloor) {}
    }
    var def = lookGet(id);
    var useLod = opts.lod != null ? opts.lod : (def && def.lod !== false && !opts.mode);
    var mesh = useLod ? meshWorldLodFromLook(id) : meshFromLook(id, opts.mode);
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
    if (opts.collide !== false && typeof collidableObjects !== 'undefined' && collidableObjects) {
      var hit = mesh.userData.collideMesh || mesh;
      try {
        hit.updateMatrixWorld(true);
        hit.userData.worldBoundingBox = new THREE.Box3().setFromObject(hit);
        hit.userData.solid = true;
        hit.isStatic = true;
        hit.visible = true;
      } catch (e2) {}
      if (collidableObjects.indexOf(hit) === -1) collidableObjects.push(hit);
    }
    if (typeof roomObjects !== 'undefined' && roomObjects && roomObjects.indexOf(mesh) === -1) {
      roomObjects.push(mesh);
    }
    return mesh;
  }

  var _bbWorld = null;
  var _bbCamWorld = null;

  /** Yaw billboards hacia la cámara (llamar desde el loop si hay alguno). */
  function updateLookBillboards(camera) {
    if (!camera || !_billboards.length) return;
    if (!_bbWorld) _bbWorld = new THREE.Vector3();
    if (!_bbCamWorld) _bbCamWorld = new THREE.Vector3();
    camera.getWorldPosition(_bbCamWorld);
    for (var i = 0; i < _billboards.length; i++) {
      var g = _billboards[i];
      if (!g || !g.parent || g.visible === false) continue;
      var p = g.parent;
      if (p && p.visible === false) continue;
      // LOD far: el yaw lo aplica updateLookLod en el root (para heredarlo al near).
      if (g.userData && g.userData.lookLod === 'far') continue;
      if (p && p.userData && p.userData.lod && p.userData.far === g) continue;
      g.getWorldPosition(_bbWorld);
      g.rotation.y = Math.atan2(
        (_bbCamWorld.x - _bbWorld.x),
        (_bbCamWorld.z - _bbWorld.z)
      );
    }
  }

  function lookClearBillboards() {
    _billboards.length = 0;
    _lodProps.length = 0;
  }

  global.LOOK = LOOK;
  global.LOOK_MODE = LOOK_MODE;
  global.LOD_FAR_M = LOD_FAR_M;
  global.lookGet = lookGet;
  global.lookHas = lookHas;
  global.lookResolveSwatch = lookResolveSwatch;
  global.textureFromLook = textureFromLook;
  global.meshFromLook = meshFromLook;
  global.meshNearFromLook = meshNearFromLook;
  global.meshFarFromLook = meshFarFromLook;
  global.meshHandFromLook = meshHandFromLook;
  global.meshWorldLodFromLook = meshWorldLodFromLook;
  global.meshWorldFromLook = meshWorldFromLook;
  global.iconFromLook = iconFromLook;
  global.placeLookProp = placeLookProp;
  global.updateLookBillboards = updateLookBillboards;
  global.updateLookLod = updateLookLod;
  global.lookClearBillboards = lookClearBillboards;
  global.makePixelTextureFromGrid = makePixelTextureFromGrid;
  global.makeMergedPixelLayers = makeMergedPixelLayers;
  global.makeTexBox = makeTexBox;

  /** createModel-compatible: mesh near/hand from LOOK, or null. */
  function createModelFromLook(id) {
    if (!lookHas(id)) return null;
    return meshHandFromLook(id) || meshNearFromLook(id);
  }
  global.createModelFromLook = createModelFromLook;

  function lookTexFromPart(part, repX, repY, cacheKey) {
    if (!part || !part.grid || !part.palette) return null;
    return makePixelTextureFromGrid(part.grid, part.palette, cacheKey, repX, repY);
  }

  /**
   * Placeables / structs GEMINI (workbenchProp, chestProp, …).
   * lod:false — siempre near-3D.
   */
  function meshPropFromLook(id) {
    var def = lookGet(id);
    if (!def || typeof THREE === 'undefined') return null;
    var mode = def.renderMode || def.mode;
    var tex = def.textures || {};
    var g = new THREE.Group();
    g.name = 'LookProp_' + def.id;
    g.userData.lookId = def.id;
    g.userData.lookMode = mode;
    g.userData.kind = 'lookProp';
    g.userData.lod = false;

    function texPart(name, rx, ry) {
      var part = tex[name] || (name === 'default' ? (tex.default || def.texture) : null);
      if (!part && def.texture && name === 'default') part = def.texture;
      if (!part) return null;
      var pal = {};
      var k;
      if (part.palette) {
        for (k in part.palette) {
          if (!Object.prototype.hasOwnProperty.call(part.palette, k)) continue;
          var v = part.palette[k];
          if (typeof v === 'number') pal[k] = { fallback: v >>> 0 };
          else if (typeof v === 'string' && v.charAt(0) === '#') pal[k] = v;
          else pal[k] = v;
        }
      }
      return makePixelTextureFromGrid(part.grid, pal, def.id + '|' + name, rx, ry);
    }

    if (mode === 'workbenchProp') {
      var tWood = texPart('wood', 2, 1);
      var tWoodLeg = texPart('wood', 1, 2);
      var tFlag = texPart('flag');
      var tTool = texPart('tableTool');
      [[-0.85, -0.4], [0.85, -0.4], [-0.85, 0.4], [0.85, 0.4]].forEach(function (pos) {
        var leg = makeTexBox(0.16, 0.9, 0.16, tWoodLeg);
        leg.position.set(pos[0], 0.45, pos[1]);
        g.add(leg);
      });
      var shelf = makeTexBox(1.8, 0.08, 0.85, tWood);
      shelf.position.y = 0.28;
      g.add(shelf);
      var top = makeTexBox(2.05, 0.14, 1.05, tWood);
      top.position.y = 0.95;
      g.add(top);
      var viseMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, flatShading: true, metalness: 0.5, roughness: 0.4 });
      var vise = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.24), viseMat);
      vise.position.set(-0.75, 1.10, 0.42);
      var jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), viseMat);
      jaw.position.set(-0.75, 1.14, 0.58);
      g.add(vise, jaw);
      if (tTool) {
        var toolPlate = new THREE.Mesh(
          new THREE.PlaneGeometry(0.55, 0.22),
          new THREE.MeshStandardMaterial({ map: tTool, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 })
        );
        toolPlate.rotation.x = -Math.PI / 2;
        toolPlate.rotation.z = 0.35;
        toolPlate.position.set(0.1, 1.03, 0.05);
        g.add(toolPlate);
      }
      var mast = makeTexBox(0.08, 1.4, 0.08, tWoodLeg);
      mast.position.set(0.88, 1.65, -0.38);
      g.add(mast);
      if (tFlag) {
        var flag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.75, 0.45),
          new THREE.MeshStandardMaterial({ map: tFlag, side: THREE.DoubleSide, roughness: 0.8 })
        );
        flag.position.set(1.25, 2.12, -0.38);
        g.add(flag);
      }
    } else if (mode === 'chestProp') {
      var tW = texPart('wood', 2, 1);
      var tF = texPart('front');
      var body = makeTexBox(1.2, 0.55, 0.8, tW);
      body.position.y = 0.275;
      var lid = makeTexBox(1.24, 0.26, 0.84, tW);
      lid.position.y = 0.68;
      g.add(body, lid);
      if (tF) {
        var frontFace = new THREE.Mesh(
          new THREE.PlaneGeometry(1.18, 0.72),
          new THREE.MeshStandardMaterial({ map: tF, roughness: 0.85 })
        );
        frontFace.position.set(0, 0.41, 0.425);
        g.add(frontFace);
      }
      var latch = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.2, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xffd230, flatShading: true, metalness: 0.5, roughness: 0.3 })
      );
      latch.position.set(0, 0.53, 0.44);
      g.add(latch);
    } else if (mode === 'dispenserProp') {
      var tM = texPart('metal', 1, 2);
      var tFd = texPart('front');
      var cab = makeTexBox(1.05, 1.45, 0.8, tM);
      cab.position.y = 0.725;
      g.add(cab);
      if (tFd) {
        var face = new THREE.Mesh(
          new THREE.PlaneGeometry(0.95, 1.32),
          new THREE.MeshStandardMaterial({ map: tFd, roughness: 0.6, metalness: 0.2 })
        );
        face.position.set(0, 0.725, 0.405);
        g.add(face);
      }
      var pipeMat = new THREE.MeshStandardMaterial({ color: 0x7d8896, flatShading: true, metalness: 0.6, roughness: 0.35 });
      var tubeV = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8), pipeMat);
      tubeV.position.set(0.25, 1.72, -0.1);
      var tubeH = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 8), pipeMat);
      tubeH.rotation.z = Math.PI / 2;
      tubeH.position.set(0.42, 1.94, -0.1);
      var tray = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.22), pipeMat);
      tray.position.set(0, 0.24, 0.48);
      g.add(tubeV, tubeH, tray);
    } else if (mode === 'cartelProp') {
      var tCw = texPart('wood', 1, 2);
      var tFace = texPart('face');
      var post = makeTexBox(0.16, 1.25, 0.16, tCw);
      post.position.y = 0.625;
      var board = makeTexBox(1.45, 0.85, 0.12, tCw);
      board.position.y = 1.45;
      g.add(post, board);
      if (tFace) {
        var faceC = new THREE.Mesh(
          new THREE.PlaneGeometry(1.32, 0.72),
          new THREE.MeshStandardMaterial({ map: tFace, roughness: 0.9 })
        );
        faceC.position.set(0, 1.45, 0.065);
        g.add(faceC);
      }
    } else if (mode === 'totemProp') {
      var tStone = texPart('stone');
      var tPillar = texPart('pillar');
      var base = makeTexBox(0.95, 0.38, 0.95, tStone);
      base.position.y = 0.19;
      var pillar = makeTexBox(0.55, 1.75, 0.55, tPillar);
      pillar.position.y = 0.38 + 0.875;
      g.add(base, pillar);
      if (def.crystal && def.crystal.layers) {
        var crystal = makeMergedPixelLayers(def.crystal.layers, def.crystal.palette, def.crystal.pixelSize || 0.06);
        if (crystal) {
          crystal.position.y = 2.28;
          g.add(crystal);
        }
      }
    } else if (mode === 'crateProp') {
      var tCrate = texPart('default') || textureFromLook(id);
      var c1 = makeTexBox(1.1, 1.1, 1.1, tCrate);
      c1.position.y = 0.55;
      var c2 = makeTexBox(0.82, 0.82, 0.82, tCrate);
      c2.position.set(0.05, 1.51, -0.04);
      c2.rotation.y = 0.25;
      g.add(c1, c2);
    } else if (mode === 'stairsProp') {
      var tSt = texPart('default') || textureFromLook(id);
      var steps = 8, stepH = 0.30, stepD = 0.35, width = 2.2;
      for (var si = 0; si < steps; si++) {
        var sh = (si + 1) * stepH;
        var step = makeTexBox(width, sh, stepD, tSt);
        step.position.set(0, sh / 2, -si * stepD);
        g.add(step);
      }
      g.rotation.y = -Math.PI / 2;
    } else if (mode === 'doorProp') {
      var tFrame = texPart('frame');
      var tLeaf = texPart('leaf');
      var frame = makeTexBox(1.4, 2.4, 0.22, tFrame);
      frame.position.y = 1.2;
      g.add(frame);
      var leaf = makeTexBox(1.1, 2.1, 0.12, tLeaf || tFrame);
      leaf.position.set(0, 1.15, 0.02);
      g.add(leaf);
    } else if (mode === 'structBox') {
      var tBox = texPart('default') || textureFromLook(id);
      var bw = def.w != null ? def.w : 1;
      var bh = def.h != null ? def.h : 1;
      var bd = def.d != null ? def.d : 1;
      var box = makeTexBox(bw, bh, bd, tBox);
      box.position.y = bh / 2;
      g.add(box);
    } else if (mode === 'pixelHouse') {
      var tWall = texPart('wall');
      var tRoof = texPart('roof');
      var tDoor = texPart('door');
      var tWin = texPart('window');
      var walls = makeTexBox(3.2, 2.2, 2.8, tWall);
      walls.position.y = 1.1;
      g.add(walls);
      var roof = makeTexBox(3.6, 0.35, 3.2, tRoof);
      roof.position.y = 2.4;
      g.add(roof);
      if (tDoor) {
        var doorP = new THREE.Mesh(
          new THREE.PlaneGeometry(0.9, 1.5),
          new THREE.MeshStandardMaterial({ map: tDoor, roughness: 0.85 })
        );
        doorP.position.set(0, 0.85, 1.41);
        g.add(doorP);
      }
      if (tWin) {
        [-1, 1].forEach(function (s) {
          var w = new THREE.Mesh(
            new THREE.PlaneGeometry(0.7, 0.7),
            new THREE.MeshStandardMaterial({ map: tWin, roughness: 0.7 })
          );
          w.position.set(s * 1.0, 1.4, 1.41);
          g.add(w);
        });
      }
    } else {
      return null;
    }

    attachLookCollider(g, {
      collide: true,
      collideW: def.collideW != null ? def.collideW : 1.6,
      collideH: def.collideH != null ? def.collideH : 1.8,
      collideD: def.collideD != null ? def.collideD : 1.2
    }, 1.8);
    return g;
  }

  // Prefer prop builder when renderMode is a *Prop / struct.
  var _meshNearBase = meshNearFromLook;
  meshNearFromLook = function (id) {
    var def = lookGet(id);
    if (def && def.renderMode && /Prop$|structBox|pixelHouse/.test(def.renderMode)) {
      var propMesh = meshPropFromLook(id);
      if (propMesh) return propMesh;
    }
    return _meshNearBase(id);
  };
  global.meshNearFromLook = meshNearFromLook;
  global.meshPropFromLook = meshPropFromLook;
  global.adoptLookPropInto = adoptLookPropInto;
})(typeof window !== 'undefined' ? window : this);

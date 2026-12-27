// js/world/house-building.js — viviendas urbanas faccionales (CANTERA prop casa faccion).
// LOAD: campaign phase, after identity/look; with market/gov.
(function (global) {
  'use strict';

  var HOUSE_SPECS = {
    franja: {
      variant: 'franja', factionKey: 'franjaDegrassa', label: 'Casa Franja',
      dialogId: 'house_visit', lookId: 'urban:house_franja',
      // Rancho chico a un agua (villa miseria) — sketch prop casa faccion
      footprint: { w: 4.8, d: 4.2, h: 3.1, front: '+Z' },
      doorAnchor: { x: -0.6, y: 0.16, z: 1.77, rotY: 0, width: 0.95, height: 1.9 },
      interactAnchor: { x: -0.6, y: 0.16, z: 2.55, rotY: 0 },
      paletteTokens: {
        wall: 'paper-sign', brick: 'accent-red', roof: 'metal-prop', tarp: 'metal-gun',
        trim: 'wood-prop', door: 'wood-prop', accent: 'faction-yellow-world',
        rust: 'claim-amber', plinth: 'res-stone', sign: 'paper-sign', groundDetail: 'ground'
      }
    },
    peronia: {
      variant: 'peronia', factionKey: 'peronia', label: 'Casa Peronia',
      dialogId: 'house_visit', lookId: 'urban:house_peronia',
      footprint: { w: 6.4, d: 5.6, h: 4.4, front: '+Z' },
      doorAnchor: { x: -0.7, y: 0.25, z: 2.32, rotY: 0, width: 1.1, height: 2.1 },
      interactAnchor: { x: -0.7, y: 0.25, z: 3.15, rotY: 0 },
      paletteTokens: {
        wall: 'paper-cream', roof: 'struct-neutral', trim: 'wood-haft', door: 'wood-prop',
        accent: 'faction-red-world', plinth: 'res-stone', foliage: 'flora-leaf'
      }
    },
    chetos: {
      variant: 'chetos', factionKey: 'chetoslovakia', label: 'Casa Chetos',
      dialogId: 'house_visit', lookId: 'urban:house_chetos',
      // Duplex 2 pisos tecno-snob — sketch prop casa faccion
      footprint: { w: 6.6, d: 5.8, h: 6.4, front: '+Z' },
      doorAnchor: { x: -0.7, y: 0.25, z: 2.32, rotY: 0, width: 1.1, height: 2.1 },
      interactAnchor: { x: -0.7, y: 0.25, z: 3.15, rotY: 0 },
      paletteTokens: {
        wall: 'paper-white', roof: 'struct-neutral', trim: 'metal-prop', door: 'metal-gun',
        accent: 'faction-blue-world', glass: 'metal-gun', panel: 'ammo-box',
        turf: 'ok-green-world', hedge: 'flora-leaf', plinth: 'struct-neutral',
        led: 'faction-blue-world'
      }
    }
  };

  function tokenCss(token) {
    var hex = (typeof identityColor === 'function') ? identityColor(token, 0xff00ff) : 0xff00ff;
    return '#' + ('000000' + (hex >>> 0).toString(16)).slice(-6);
  }

  function makeTokenMat(token, opts) {
    opts = opts || {};
    var mat;
    if (typeof materialCloneFromToken === 'function') {
      mat = materialCloneFromToken(token, {
        flatShading: true,
        roughness: opts.roughness,
        metalness: opts.metalness
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: (typeof identityColor === 'function') ? identityColor(token, 0xff00ff) : 0xff00ff,
        flatShading: true,
        roughness: opts.roughness != null ? opts.roughness : 0.88,
        metalness: opts.metalness != null ? opts.metalness : 0.06
      });
    }
    if (opts.map) {
      mat.map = opts.map;
      mat.color.setHex(opts.tint != null ? opts.tint : 0xffffff);
      mat.needsUpdate = true;
    }
    if (opts.emissiveToken) {
      var em = (typeof identityColor === 'function') ? identityColor(opts.emissiveToken, 0x000000) : 0x000000;
      mat.emissive = new THREE.Color(em);
      mat.emissiveIntensity = opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.55;
    }
    return mat;
  }

  function makePixelCanvasTex(w, h, drawFn) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  // =====================================================================
  // TEXTURAS PIXEL-ART POR FACCIÓN (100% CanvasTexture + tokens COLOR)
  // =====================================================================
  function buildFranjaTextures() {
    var wallTex = makePixelCanvasTex(28, 20, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('paper-sign');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('ground');
      for (var x = 0; x < w; x += 2) {
        var hh = 2 + ((x * 5) % 3);
        ctx.fillRect(x, h - hh, 2, hh);
      }
      var patches = [[2, 3, 6, 5], [17, 9, 8, 6], [9, 1, 5, 4]];
      patches.forEach(function (p) {
        ctx.fillStyle = tokenCss('accent-red');
        ctx.fillRect(p[0], p[1], p[2], p[3]);
        ctx.fillStyle = tokenCss('wood-prop');
        for (var yy = p[1]; yy < p[1] + p[3]; yy += 2) {
          ctx.fillRect(p[0], yy, p[2], 1);
        }
      });
      ctx.fillStyle = tokenCss('faction-yellow-world');
      ctx.fillRect(0, 11, w, 3);
      ctx.fillStyle = tokenCss('claim-amber');
      ctx.fillRect(4, 12, 5, 2);
      ctx.fillRect(16, 11, 5, 3);
    });

    var roofTex = makePixelCanvasTex(28, 24, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-prop');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('res-metal');
      for (var x = 0; x < w; x += 3) ctx.fillRect(x, 0, 1, h);
      ctx.fillStyle = tokenCss('claim-amber');
      ctx.fillRect(2, 4, 8, 7);
      ctx.fillRect(15, 13, 9, 7);
      ctx.fillStyle = tokenCss('wood-prop');
      ctx.fillRect(4, 6, 4, 3);
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(17, 2, 10, 9);
      ctx.fillStyle = tokenCss('ammo-box');
      ctx.fillRect(18, 3, 8, 7);
    });

    var signTex = makePixelCanvasTex(32, 12, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('paper-sign');
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = tokenCss('wood-prop');
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      ctx.fillStyle = tokenCss('accent-red');
      ctx.font = 'bold 8px monospace';
      ctx.fillText('NO ROVAR', 2, 9);
    });

    return { wallTex: wallTex, roofTex: roofTex, signTex: signTex };
  }

  function buildPeroniaTextures() {
    var wallTex = makePixelCanvasTex(32, 24, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('paper-cream');
      ctx.fillRect(0, 0, w, h);
      // Zócalo inferior prolijo
      ctx.fillStyle = tokenCss('struct-neutral');
      ctx.fillRect(0, h - 5, w, 5);
      ctx.fillStyle = tokenCss('res-stone');
      for (var x = 0; x < w; x += 4) ctx.fillRect(x, h - 5, 1, 5);
      // Detalle leve de pintura barrio
      ctx.fillStyle = tokenCss('paper-white');
      ctx.fillRect(0, h - 6, w, 1);
    });

    var awningTex = makePixelCanvasTex(24, 12, function (ctx, w, h) {
      for (var x = 0; x < w; x += 4) {
        ctx.fillStyle = (x % 8 === 0) ? tokenCss('faction-red-world') : tokenCss('paper-white');
        ctx.fillRect(x, 0, 4, h);
      }
      ctx.fillStyle = tokenCss('wood-haft');
      ctx.fillRect(0, h - 2, w, 2);
    });

    var grilleWinTex = makePixelCanvasTex(16, 16, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('ammo-box');
      ctx.fillRect(2, 2, w - 4, h - 4);
      // Rejas verticales + travesaño
      ctx.fillStyle = tokenCss('metal-prop');
      for (var x = 3; x < w - 2; x += 3) ctx.fillRect(x, 1, 1, h - 2);
      ctx.fillRect(1, 7, w - 2, 1);
    });

    return { wallTex: wallTex, awningTex: awningTex, grilleWinTex: grilleWinTex };
  }

  function buildChetosTextures() {
    var wallTex = makePixelCanvasTex(32, 24, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('paper-white');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('struct-neutral');
      ctx.fillRect(0, 11, w, 1);
      ctx.fillRect(15, 0, 1, h);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillStyle = tokenCss('faction-blue-world');
      ctx.fillRect(0, 2, w, 1);
    });

    var smartWinTex = makePixelCanvasTex(20, 12, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('ammo-box');
      ctx.fillRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = tokenCss('paper-white');
      ctx.fillRect(3, 2, 2, 2);
      ctx.fillRect(5, 4, 2, 2);
      ctx.fillRect(7, 6, 2, 2);
      ctx.fillRect(12, 2, 2, 2);
      ctx.fillRect(14, 4, 2, 2);
      ctx.fillStyle = tokenCss('faction-blue-world');
      ctx.fillRect(0, h - 1, w, 1);
    });

    var solarTex = makePixelCanvasTex(20, 14, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('ammo-box');
      ctx.fillRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = tokenCss('faction-blue-world');
      for (var x = 4; x < w - 1; x += 4) ctx.fillRect(x, 1, 1, h - 2);
      for (var y = 4; y < h - 1; y += 4) ctx.fillRect(1, y, w - 2, 1);
    });

    var badgeTex = makePixelCanvasTex(24, 10, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss('faction-blue-world');
      ctx.fillRect(0, 0, w, 1);
      ctx.fillRect(0, h - 1, w, 1);
      ctx.fillStyle = tokenCss('paper-white');
      ctx.font = 'bold 7px monospace';
      ctx.fillText('CH·VIP', 1, 8);
    });

    return { wallTex: wallTex, smartWinTex: smartWinTex, solarTex: solarTex, badgeTex: badgeTex };
  }

  function makeLabelBoardTex(title, sub, accentToken) {
    return makePixelCanvasTex(96, 36, function (ctx, w, h) {
      ctx.fillStyle = tokenCss('metal-gun');
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tokenCss(accentToken);
      ctx.fillRect(0, 0, w, 5);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillStyle = tokenCss('paper-white');
      ctx.font = 'bold 10px monospace';
      ctx.fillText(title, 5, 18);
      ctx.fillStyle = tokenCss('paper-sign');
      ctx.font = '9px monospace';
      ctx.fillText(sub, 5, 29);
    });
  }

  // =====================================================================
  // FACTORY DEL PROP — createFactionHouse(variantKey)
  // =====================================================================
  function addPart(group, w, h, d, x, y, z, mat, opts) {
    opts = opts || {};
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (opts.rotX) mesh.rotation.x = opts.rotX;
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    if (opts.rotZ) mesh.rotation.z = opts.rotZ;
    if (opts.subKind) mesh.userData.subKind = opts.subKind;
    if (opts.collide) mesh.userData.isCollider = true;
    group.add(mesh);
    return mesh;
  }

  function createFactionHouse(variantKey) {
    var spec = HOUSE_SPECS[variantKey];
    if (!spec) { try { console.warn('[house] unknown variant', variantKey); } catch (e) {} return null; }

    var g = new THREE.Group();
    g.name = 'house_' + variantKey;

    // Contrato userData obligatorio
    g.userData = {
      kind: 'urbanHouse',
      variant: spec.variant,
      factionKey: spec.factionKey,
      label: spec.label,
      footprint: Object.assign({}, spec.footprint),
      doorAnchor: Object.assign({}, spec.doorAnchor),
      interactAnchor: Object.assign({}, spec.interactAnchor),
      dialogId: spec.dialogId,
      paletteTokens: Object.assign({}, spec.paletteTokens),
      lookId: spec.lookId,
      identityId: spec.lookId,
      govPlazaShowcase: true,
      urbanHouse: true
    };

    var pt = spec.paletteTokens;
    var doorX = spec.doorAnchor.x;
    var doorW = spec.doorAnchor.width;
    var doorH = spec.doorAnchor.height;

    // -----------------------------------------------------------------
    // 1) FRANJA — rancho chico + techo a un agua (villa miseria)
    // -----------------------------------------------------------------
    if (variantKey === 'franja') {
      var tx = buildFranjaTextures();
      var wallMat = makeTokenMat(pt.wall, { map: tx.wallTex });

      addPart(g, 4.6, 0.16, 4.0, 0, 0.08, 0.15, makeTokenMat(pt.plinth));

      addPart(g, 4.1, 2.15, 3.5, 0, 0.16 + 1.075, 0, wallMat, { collide: true });
      addPart(g, 4.1, 0.62, 1.4, 0, 2.48, -1.05, makeTokenMat(pt.wall, { map: tx.wallTex }));
      addPart(g, 4.1, 0.34, 1.1, 0, 2.34, 0.15, makeTokenMat(pt.wall, { map: tx.wallTex }));

      addPart(g, 1.15, 0.12, 0.55, doorX + 0.06, 0.06, 2.38, makeTokenMat('res-stone'), { rotY: 0.09 });

      addPart(g, doorW + 0.14, doorH + 0.1, 0.14, doorX, 0.16 + doorH / 2, 1.76, makeTokenMat('wood-prop'));
      addPart(g, doorW - 0.04, doorH - 0.04, 0.11, doorX, 0.16 + doorH / 2, 1.80, makeTokenMat('claim-amber'), { rotZ: 0.035, subKind: 'door' });
      addPart(g, 0.1, 0.1, 0.07, doorX + 0.3, 1.08, 1.87, makeTokenMat('metal-prop'));

      addPart(g, 1.25, 0.85, 0.12, 0.95, 1.42, 1.77, makeTokenMat('metal-gun'));
      addPart(g, 1.42, 0.14, 0.1, 0.95, 1.56, 1.83, makeTokenMat('wood-haft'), { rotZ: -0.18 });
      addPart(g, 1.38, 0.14, 0.1, 0.95, 1.26, 1.85, makeTokenMat('wood-prop'), { rotZ: 0.14 });

      addPart(g, 4.65, 0.12, 4.15, 0, 2.58, 0.08, makeTokenMat(pt.roof, { map: tx.roofTex }), { rotX: 0.18 });
      addPart(g, 2.2, 0.09, 2.4, 1.05, 2.68, -0.35, makeTokenMat('claim-amber'), { rotX: 0.18, rotZ: -0.03 });
      addPart(g, 0.38, 0.2, 0.28, -1.2, 2.62, 0.95, makeTokenMat('accent-red'), { rotX: 0.18 });
      addPart(g, 0.34, 0.18, 0.26, 0.9, 2.86, -0.65, makeTokenMat('res-stone'), { rotX: 0.18 });

      addPart(g, 0.08, 1.05, 0.08, 1.15, 3.18, -0.85, makeTokenMat('metal-prop'), { rotZ: -0.24, rotX: 0.1 });
      addPart(g, 0.72, 0.05, 0.05, 1.28, 3.55, -0.88, makeTokenMat('metal-tool'), { rotZ: 0.16 });
      addPart(g, 0.04, 0.95, 0.04, 2.0, 2.05, 1.7, makeTokenMat('metal-gun'), { rotZ: 0.15 });

      addPart(g, 1.1, 0.42, 0.07, 0.95, 2.04, 1.83, makeTokenMat('paper-sign', { map: tx.signTex }), { rotZ: -0.08, subKind: 'bell' });

      addPart(g, 0.48, 0.07, 0.48, -1.75, 0.52, 2.1, makeTokenMat('wood-prop'), { rotZ: -0.15, collide: true });
      addPart(g, 0.08, 0.36, 0.08, -1.92, 0.34, 2.26, makeTokenMat('wood-prop'));
      addPart(g, 0.08, 0.36, 0.08, -1.56, 0.34, 1.92, makeTokenMat('wood-prop'));
      addPart(g, 0.48, 0.54, 0.07, -1.75, 0.78, 1.88, makeTokenMat('wood-haft'), { rotZ: -0.12 });

      addPart(g, 0.48, 0.28, 0.24, 1.72, 0.42, 2.15, makeTokenMat('claim-amber'), { rotY: -0.4 });
      addPart(g, 0.22, 0.22, 0.22, 1.52, 0.60, 2.25, makeTokenMat('claim-amber'), { rotY: -0.4 });
      addPart(g, 0.07, 0.2, 0.07, 1.58, 0.26, 2.08, makeTokenMat('wood-prop'));
      addPart(g, 0.07, 0.2, 0.07, 1.86, 0.26, 2.2, makeTokenMat('wood-prop'));
    }

    // -----------------------------------------------------------------
    // 2) PERONIA — mediopelo (sin cambios tipológicos)
    // -----------------------------------------------------------------
    if (variantKey === 'peronia') {
      var tx = buildPeroniaTextures();
      addPart(g, 6.4, 0.25, 5.6, 0, 0.125, 0.2, makeTokenMat(pt.plinth));
      // Cuerpo principal crema con zócalo
      addPart(g, 5.8, 2.9, 4.6, 0, 1.7, 0, makeTokenMat(pt.wall, { map: tx.wallTex }), { collide: true });

      // Puerta barrio + marco madera + farolito
      addPart(g, doorW + 0.22, doorH + 0.14, 0.16, doorX, 0.25 + doorH / 2, 2.31, makeTokenMat('wood-haft'));
      addPart(g, doorW - 0.04, doorH - 0.02, 0.12, doorX, 0.25 + doorH / 2, 2.35, makeTokenMat('wood-prop'), { subKind: 'door' });
      addPart(g, 0.18, 0.24, 0.18, doorX - 0.78, 2.1, 2.42, makeTokenMat('claim-amber', { emissiveToken: 'claim-amber', emissiveIntensity: 0.45 }), { subKind: 'bell' });

      // Ventana con rejas + toldito rayado rojo/blanco
      addPart(g, 1.9, 1.15, 0.14, 1.15, 1.72, 2.32, makeTokenMat('metal-prop', { map: tx.grilleWinTex }));
      addPart(g, 2.15, 0.14, 0.78, 1.15, 2.42, 2.66, makeTokenMat('faction-red-world', { map: tx.awningTex }), { rotX: 0.32 });

      // Maceta roja con plantita al lado de la puerta
      addPart(g, 0.48, 0.42, 0.48, 0.26, 0.46, 2.7, makeTokenMat('faction-red-world'), { collide: true });
      addPart(g, 0.56, 0.45, 0.56, 0.26, 0.85, 2.7, makeTokenMat('flora-leaf'));

      // Techo bajo prolijo con cenefa madera
      addPart(g, 6.2, 0.26, 5.1, 0, 3.28, 0, makeTokenMat('struct-neutral'));
      addPart(g, 6.3, 0.12, 5.2, 0, 3.16, 0, makeTokenMat('wood-haft'));

      // Tanque de agua elevado clásico sobre patas + antena TV espina de pescado
      addPart(g, 0.12, 0.55, 0.12, -1.65, 3.68, -0.7, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.55, 0.12, -0.85, 3.68, -0.7, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.55, 0.12, -1.65, 3.68, 0.1, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.55, 0.12, -0.85, 3.68, 0.1, makeTokenMat('metal-prop'));
      addPart(g, 1.05, 0.95, 1.05, -1.25, 4.35, -0.3, makeTokenMat('struct-neutral'));
      addPart(g, 1.12, 0.12, 1.12, -1.25, 4.85, -0.3, makeTokenMat('metal-prop'));
      // Antena TV
      addPart(g, 0.07, 1.15, 0.07, 1.75, 3.95, -0.8, makeTokenMat('metal-prop'));
      addPart(g, 0.9, 0.05, 0.05, 1.75, 4.45, -0.8, makeTokenMat('res-metal'));
      addPart(g, 0.55, 0.05, 0.05, 1.75, 4.25, -0.8, makeTokenMat('res-metal'));
    }

    // -----------------------------------------------------------------
    // 3) CHETOS — duplex 2 pisos tecno-snob
    // -----------------------------------------------------------------
    if (variantKey === 'chetos') {
      var tx = buildChetosTextures();
      var wallMat1 = makeTokenMat(pt.wall, { map: tx.wallTex });
      var wallMat2 = makeTokenMat(pt.wall, { map: tx.wallTex });

      addPart(g, 6.6, 0.25, 5.8, 0, 0.125, 0.2, makeTokenMat(pt.plinth));
      addPart(g, 6.0, 0.06, 0.95, 0, 0.28, 2.8, makeTokenMat('ok-green-world'));
      addPart(g, 0.52, 0.52, 0.52, -2.55, 0.54, 2.75, makeTokenMat('flora-leaf'), { collide: true });
      addPart(g, 0.52, 0.52, 0.52, 2.55, 0.54, 2.75, makeTokenMat('flora-leaf'), { collide: true });

      addPart(g, 5.9, 2.9, 4.6, 0, 1.7, 0, wallMat1, { collide: true });

      addPart(g, doorW + 0.22, doorH + 0.16, 0.14, doorX, 0.25 + doorH / 2, 2.31, makeTokenMat('faction-blue-world', { emissiveToken: 'faction-blue-world', emissiveIntensity: 0.45 }));
      addPart(g, doorW, doorH, 0.16, doorX, 0.25 + doorH / 2, 2.34, makeTokenMat('metal-gun'), { subKind: 'door' });
      addPart(g, 0.12, 0.22, 0.08, doorX + 0.72, 1.35, 2.36, makeTokenMat('faction-blue-world', { emissiveToken: 'faction-blue-world', emissiveIntensity: 0.8 }), { subKind: 'bell' });

      addPart(g, 2.2, 1.25, 0.12, 1.2, 1.72, 2.32, makeTokenMat('metal-gun', { map: tx.smartWinTex }));

      addPart(g, 6.45, 0.28, 5.5, 0, 3.24, 0.3, makeTokenMat('paper-white'));
      addPart(g, 6.35, 0.08, 0.12, 0, 3.12, 3.0, makeTokenMat('faction-blue-world', { emissiveToken: 'faction-blue-world', emissiveIntensity: 0.65 }));

      addPart(g, 6.1, 0.42, 0.1, 0, 3.6, 2.95, makeTokenMat('ammo-box'));
      addPart(g, 6.2, 0.08, 0.14, 0, 3.85, 2.95, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.52, 0.12, -3.0, 3.64, 2.95, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.52, 0.12, 0.0, 3.64, 2.95, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.52, 0.12, 3.0, 3.64, 2.95, makeTokenMat('metal-prop'));

      addPart(g, 5.4, 2.55, 4.1, 0.25, 4.65, -0.15, wallMat2);
      addPart(g, 0.32, 2.9, 0.32, -2.85, 1.7, 2.25, makeTokenMat('struct-neutral'));

      addPart(g, 3.6, 1.45, 0.14, 0.4, 4.65, 1.91, makeTokenMat('metal-gun', { map: tx.smartWinTex }));
      addPart(g, 1.25, 0.46, 0.08, -1.65, 5.48, 1.94, makeTokenMat('paper-white', { map: tx.badgeTex }));

      addPart(g, 6.0, 0.3, 4.8, 0.25, 6.05, 0.0, makeTokenMat('paper-white'));
      addPart(g, 5.9, 0.08, 0.12, 0.25, 5.9, 2.36, makeTokenMat('faction-blue-world', { emissiveToken: 'faction-blue-world', emissiveIntensity: 0.7 }));

      addPart(g, 2.0, 0.1, 1.35, -0.85, 6.4, -0.15, makeTokenMat('ammo-box', { map: tx.solarTex }), { rotX: 0.34 });
      addPart(g, 2.0, 0.1, 1.35, 1.45, 6.4, -0.15, makeTokenMat('ammo-box', { map: tx.solarTex }), { rotX: 0.34 });
      addPart(g, 0.12, 0.3, 0.12, -1.5, 6.26, -0.5, makeTokenMat('metal-prop'));
      addPart(g, 0.12, 0.3, 0.12, 1.8, 6.26, -0.5, makeTokenMat('metal-prop'));

      addPart(g, 0.18, 0.18, 0.42, 2.75, 5.65, 2.08, makeTokenMat('paper-white'), { rotY: -0.35, rotX: 0.35 });
      addPart(g, 0.1, 0.1, 0.06, 2.81, 5.58, 2.27, makeTokenMat('faction-blue-world', { emissiveToken: 'faction-blue-world', emissiveIntensity: 0.85 }));
    }

    return g;
  }


  function houseVariantForFaction(factionKey) {
    var k = String(factionKey || '');
    try {
      if (typeof LaGrietaFactions !== 'undefined' && LaGrietaFactions && LaGrietaFactions.normalize) {
        k = LaGrietaFactions.normalize(k) || k;
      }
    } catch (e) {}
    if (k === 'franjaDegrassa' || k === 'franja' || k === 'yellow') return 'franja';
    if (k === 'peronia' || k === 'red') return 'peronia';
    if (k === 'chetoslovakia' || k === 'chetos' || k === 'blue') return 'chetos';
    return null;
  }

  function placeFactionHouse(opts) {
    opts = opts || {};
    var variant = opts.variant || houseVariantForFaction(opts.faction || opts.factionKey);
    if (!variant) {
      try { console.warn('[house] unknown variant/faction', opts); } catch (e) {}
      return null;
    }
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var g = createFactionHouse(variant);
    if (!g) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    if (opts.dialogId) g.userData.dialogId = opts.dialogId;
    if (opts.scale && opts.scale !== 1) g.scale.setScalar(opts.scale);

    scene.add(g);
    // Colliders = los meshes visibles marcados `collide` al construir (cuerpo
    // principal, maceta, barril...), cada uno con su AABB mundo cacheada.
    // Nada de caja fantasma de huella completa: se puede acercar a la pared
    // visible y los NPCs chocan (y pegan) contra lo que se ve.
    var collideMeshes = [];
    var mainCol = null;
    var mainVol = -1;
    try {
      g.updateMatrixWorld(true);
      g.traverse(function (o) {
        if (!o || !o.isMesh || !(o.userData && o.userData.isCollider)) return;
        try {
          o.userData.solid = true;
          o.isStatic = true;
          o.userData.worldBoundingBox = new THREE.Box3().setFromObject(o, true);
          var sz = new THREE.Vector3();
          o.userData.worldBoundingBox.getSize(sz);
          var vol = sz.x * sz.y * sz.z;
          if (vol > mainVol) { mainVol = vol; mainCol = o; }
          collideMeshes.push(o);
          if (typeof collidableObjects !== 'undefined' && collidableObjects &&
              collidableObjects.indexOf(o) === -1) collidableObjects.push(o);
        } catch (eCol) {}
      });
    } catch (eC) {}
    g.userData.collideMeshes = collideMeshes;
    g.userData.collideMesh = mainCol;
    try {
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(g);
    } catch (eR) {}

    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
        FPSAI.pois.attachWorldProp(g, {
          kind: 'door',
          factionKey: g.userData && g.userData.factionKey
        });
      }
    } catch (ePoi) {}

    try {
      console.warn('[house] placed', {
        variant: variant,
        lookId: g.userData.lookId,
        dialogId: g.userData.dialogId,
        pos: { x: x, z: z }
      });
    } catch (eL) {}
    return g;
  }

  /** ¿La casa tiene mesh visible? (evita husks vacíos tras scrub viejo). */
  function _houseHasVisibleMesh(root) {
    if (!root) return false;
    var ok = false;
    try {
      root.traverse(function (c) {
        if (ok) return;
        if (c && c.isMesh && c.visible !== false &&
            !(c.userData && c.userData.lookCollider)) ok = true;
      });
    } catch (e) {}
    return ok;
  }

  /** Una casa por capital; idempotente si ya hay urbanHouse con mesh. */
  function tryPlaceFactionHouseForCurrentCapital(opts) {
    opts = opts || {};
    if (typeof placeFactionHouse !== 'function') return null;
    if (typeof isGovCapitalSession === 'function' && !isGovCapitalSession()) return null;
    try {
      if (typeof scene !== 'undefined' && scene) {
        var husks = [];
        var healthy = null;
        scene.traverse(function (o) {
          if (!o || !o.userData) return;
          if (!(o.userData.urbanHouse || o.userData.kind === 'urbanHouse')) return;
          if (_houseHasVisibleMesh(o)) healthy = o;
          else husks.push(o);
        });
        husks.forEach(function (h) {
          try {
            if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.detachMesh === 'function') {
              FPSAI.pois.detachMesh(h);
            }
          } catch (eDet) {}
          try {
            if (typeof collidableObjects !== 'undefined' && collidableObjects) {
              if (h.userData && h.userData.collideMeshes) {
                h.userData.collideMeshes.forEach(function (m) {
                  var ci2 = collidableObjects.indexOf(m);
                  if (ci2 > -1) collidableObjects.splice(ci2, 1);
                });
              }
              if (h.userData && h.userData.collideMesh) {
                var ci3 = collidableObjects.indexOf(h.userData.collideMesh);
                if (ci3 > -1) collidableObjects.splice(ci3, 1);
              }
            }
          } catch (eColRm) {}
          try {
            if (h.parent) h.parent.remove(h);
            scene.remove(h);
          } catch (eRm) {}
        });
        if (healthy) {
          try {
            console.warn('[house] already present', {
              variant: healthy.userData.variant,
              pos: healthy.position ? { x: healthy.position.x, z: healthy.position.z } : null
            });
          } catch (eLog) {}
          try {
            if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
              FPSAI.pois.attachWorldProp(healthy, {
                kind: 'door',
                factionKey: healthy.userData && healthy.userData.factionKey
              });
            }
          } catch (ePoiH) {}
          return healthy;
        }
      }
    } catch (eEx) {}

    var faction = opts.faction || null;
    var qid = opts.quadrantId || null;
    try {
      var q = new URLSearchParams(window.location.search);
      if (!faction) faction = q.get('owner') || q.get('tileOwner') || q.get('devFaction');
      if (!qid) qid = q.get('quadrant');
    } catch (e) {}
    try {
      if (!qid) qid = window.__lagrietaQuadrantId || null;
      var info = window.__lagrietaQuadrantInfo;
      if (info) {
        if (!qid && info.quadrantId) qid = info.quadrantId;
        if (!faction && (info.owner || info.tileOwner)) faction = info.owner || info.tileOwner;
      }
    } catch (e2) {}
    if (!faction && qid) {
      try {
        var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
        if (caps) {
          Object.keys(caps).forEach(function (k) {
            if (faction) return;
            if (caps[k] && caps[k].quadrant === qid) faction = k;
          });
        }
      } catch (e3) {}
    }

    var layout = (typeof getGovCapitalLayout === 'function') ? getGovCapitalLayout() : null;
    var hPos = (layout && layout.house) || { x: -10, z: 8, rotY: 0 };
    var mesh = placeFactionHouse({
      faction: faction,
      x: hPos.x,
      z: hPos.z,
      rotY: hPos.rotY || 0,
      dialogId: 'house_visit',
      scale: 0.92
    });
    if (!mesh) return null;
    try {
      console.warn('[house] after scrub', {
        faction: faction,
        variant: mesh.userData && mesh.userData.variant,
        pos: { x: hPos.x, z: hPos.z },
        children: mesh.children ? mesh.children.length : 0
      });
    } catch (eAfter) {}
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog &&
          typeof LaGrietaDialog.attachPropMesh === 'function') {
        LaGrietaDialog.attachPropMesh(mesh, {
          dialogId: 'house_visit',
          prompt: '[E] Casa',
          mask: 'lectura'
        });
      } else {
        mesh.userData.isDialogProp = true;
      }
    } catch (eDlg) {}
    return mesh;
  }

  global.HOUSE_SPECS = HOUSE_SPECS;
  global.createFactionHouse = createFactionHouse;
  global.placeFactionHouse = placeFactionHouse;
  global.houseVariantForFaction = houseVariantForFaction;
  global.tryPlaceFactionHouseForCurrentCapital = tryPlaceFactionHouseForCurrentCapital;

})(typeof window !== 'undefined' ? window : this);

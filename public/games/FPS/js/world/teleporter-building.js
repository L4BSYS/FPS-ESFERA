// js/world/teleporter-building.js — máquina de teletransporte urbana (CANTERA prop cabina Argentek).
// Misma base para las tres facciones; cambia el estado de mantenimiento y los toques locales:
//  - Peronia (Conurbano): parcheada con cinta, cables pelados y una caja de madera.
//  - Chetoslovaquia (Cheto Hills): impecable, LED azul frío, vidrio y cromo corporativo.
//  - Franja Degrassa (Villa Esperanza): improvisada con chapas, tela amarilla y antena torcida.
// LOAD: campaign phase, after identity/look, before/with gov-building.
(function (global) {
  'use strict';

  var TELEPORTER_SPECS = {
    peronia: {
      variant: 'peronia',
      factionKey: 'peronia',
      label: 'Cabina Argentek · Conurbano',
      maintenance: 'parcheada',
      lookId: 'urban:teleporter_peronia',
      footprint: { w: 2.6, d: 2.2, h: 3.15, front: '+z' },
      interactAnchor: { x: 0, y: 1.3, z: 1.35, rotY: 0 },
      paletteTokens: {
        casing: 'wood-haft', casingDark: 'wood-prop', trim: 'faction-red-world',
        accent: 'paper-cream', metal: 'metal-prop', coil: 'claim-amber', glow: 'faction-red-world',
        pad: 'paper-cream', cable: 'faction-yellow-world', ground: 'ground'
      }
    },
    chetos: {
      variant: 'chetos',
      factionKey: 'chetoslovakia',
      label: 'Cabina Argentek · Cheto Hills',
      maintenance: 'impecable',
      lookId: 'urban:teleporter_chetos',
      footprint: { w: 2.6, d: 2.2, h: 3.15, front: '+z' },
      interactAnchor: { x: 0, y: 1.3, z: 1.35, rotY: 0 },
      paletteTokens: {
        casing: 'paper-white', casingDark: 'struct-neutral', trim: 'faction-blue-world',
        accent: 'paper-white', metal: 'metal-prop', coil: 'faction-blue-world', glow: 'faction-blue-world',
        pad: 'paper-white', cable: 'faction-blue-world', ground: 'struct-neutral'
      }
    },
    franja: {
      variant: 'franja',
      factionKey: 'franjaDegrassa',
      label: 'Cabina Argentek · Villa Esperanza',
      maintenance: 'improvisada',
      lookId: 'urban:teleporter_franja',
      footprint: { w: 2.6, d: 2.2, h: 3.15, front: '+z' },
      interactAnchor: { x: 0, y: 1.3, z: 1.35, rotY: 0 },
      paletteTokens: {
        casing: 'res-stone', casingDark: 'metal-prop', trim: 'faction-yellow-world',
        accent: 'claim-amber', metal: 'metal-prop', coil: 'claim-amber', glow: 'faction-yellow-world',
        pad: 'ground', cable: 'accent-red', ground: 'ground'
      }
    }
  };

  function hexCss(hex) {
    return '#' + ('000000' + ((hex >>> 0).toString(16))).slice(-6);
  }

  function tokenHex(token, fallback) {
    if (typeof identityColor === 'function') {
      var c = identityColor(token, null);
      if (c != null) return c;
    }
    return fallback != null ? fallback : 0xff00ff;
  }

  function makePixelTexture(rows, paletteMap, opts) {
    opts = opts || {};
    var h = rows.length;
    var w = rows[0].length;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    for (var y = 0; y < h; y++) {
      var row = rows[y];
      for (var x = 0; x < w; x++) {
        var ch = row[x];
        if (!ch || ch === '.' || ch === ' ') continue;
        var col = paletteMap[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.NearestFilter != null) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
    }
    tex.generateMipmaps = false;
    if (opts.repeatX || opts.repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(opts.repeatX || 1, opts.repeatY || 1);
    }
    return tex;
  }

  function makeScreenTexture(rows, paletteMap) {
    return makePixelTexture(rows, paletteMap);
  }

  function makeLabelTexture(text, bgCss, fgCss, accentCss) {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 32;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = bgCss;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accentCss || bgCss;
    ctx.fillRect(0, 0, canvas.width, 3);
    ctx.fillRect(0, canvas.height - 3, canvas.width, 3);
    ctx.fillRect(0, 0, 3, canvas.height);
    ctx.fillRect(canvas.width - 3, 0, 3, canvas.height);
    ctx.fillStyle = fgCss;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.NearestFilter != null) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
    }
    tex.generateMipmaps = false;
    return tex;
  }

  function matFromToken(token, extra) {
    extra = extra || {};
    var mat;
    if (typeof materialCloneFromToken === 'function') {
      mat = materialCloneFromToken(token, {
        flatShading: true,
        roughness: extra.roughness != null ? extra.roughness : undefined,
        metalness: extra.metalness != null ? extra.metalness : undefined,
        side: extra.side
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: tokenHex(token, 0x888888),
        flatShading: true,
        roughness: 0.86,
        metalness: 0.08,
        side: extra.side != null ? extra.side : THREE.FrontSide
      });
    }
    if (extra.map) {
      mat.map = extra.map;
      mat.needsUpdate = true;
    }
    if (extra.alphaTest != null) {
      mat.transparent = true;
      mat.alphaTest = extra.alphaTest;
    }
    if (extra.emissive != null) {
      mat.emissive = new THREE.Color(extra.emissive);
      mat.emissiveIntensity = extra.emissiveIntensity != null ? extra.emissiveIntensity : 0.4;
    }
    return mat;
  }

  function makeBoxMesh(w, h, d, x, y, z, mat, opts) {
    opts = opts || {};
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  function makeRing(radius, tube, y, z, mat, opts) {
    opts = opts || {};
    var mesh;
    if (typeof THREE.TorusGeometry === 'function') {
      mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 18), mat);
    } else {
      // Fallback blocky: cuatro barras formando un aro cuadrado.
      var g = new THREE.Group();
      var len = radius * 2;
      g.add(makeBoxMesh(len, tube * 2, tube * 2, 0, radius, 0, mat));
      g.add(makeBoxMesh(len, tube * 2, tube * 2, 0, -radius, 0, mat));
      g.add(makeBoxMesh(tube * 2, len, tube * 2, radius, 0, 0, mat));
      g.add(makeBoxMesh(tube * 2, len, tube * 2, -radius, 0, 0, mat));
      mesh = g;
    }
    mesh.position.set(opts.x || 0, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  function createTeleporterMachine(variantKey) {
    var spec = TELEPORTER_SPECS[variantKey];
    if (!spec) {
      try { console.warn('[teleporter] unknown variant', variantKey); } catch (e) {}
      return null;
    }

    var group = new THREE.Group();
    group.name = 'teleporter_' + variantKey;
    group.userData = {
      kind: 'urbanTeleporter',
      urbanTeleporter: true,
      variant: spec.variant,
      factionKey: spec.factionKey,
      label: spec.label,
      maintenance: spec.maintenance,
      footprint: Object.assign({}, spec.footprint),
      interactAnchor: Object.assign({}, spec.interactAnchor),
      dialogId: null,
      paletteTokens: Object.assign({}, spec.paletteTokens),
      lookId: spec.lookId,
      identityId: spec.lookId,
      govPlazaShowcase: true
    };

    var C = {
      casing: hexCss(tokenHex(spec.paletteTokens.casing, 0x8c8c8c)),
      casingDark: hexCss(tokenHex(spec.paletteTokens.casingDark, 0x555555)),
      trim: hexCss(tokenHex(spec.paletteTokens.trim, 0xc53a27)),
      accent: hexCss(tokenHex(spec.paletteTokens.accent, 0xe6dcc2)),
      metal: hexCss(tokenHex(spec.paletteTokens.metal, 0x5c636b)),
      coil: hexCss(tokenHex(spec.paletteTokens.coil, 0xc88a28)),
      glow: hexCss(tokenHex(spec.paletteTokens.glow, 0x33ff66)),
      pad: hexCss(tokenHex(spec.paletteTokens.pad, 0x6d4726)),
      cable: hexCss(tokenHex(spec.paletteTokens.cable, 0xd8b428)),
      dark: '#1c2026',
      red: hexCss(tokenHex('faction-red-world', 0xc42b2b)),
      cream: hexCss(tokenHex('paper-cream', 0xe6dcc2)),
      white: hexCss(tokenHex('paper-white', 0xf4efe4)),
      blue: hexCss(tokenHex('faction-blue-world', 0x2d6fd6)),
      blueLight: '#8ad4ff',
      yellow: hexCss(tokenHex('faction-yellow-world', 0xd8b428)),
      amber: hexCss(tokenHex('claim-amber', 0xc88a28)),
      rust: '#7a5a3a',
      ground: hexCss(tokenHex('ground', 0x585e54))
    };

    var casingMat = matFromToken(spec.paletteTokens.casing, { roughness: 0.82, metalness: 0.06 });
    var casingDarkMat = matFromToken(spec.paletteTokens.casingDark, { roughness: 0.9, metalness: 0.08 });
    var trimMat = matFromToken(spec.paletteTokens.trim, { roughness: 0.78, metalness: 0.1 });
    var accentMat = matFromToken(spec.paletteTokens.accent, { roughness: 0.8 });
    var metalMat = matFromToken(spec.paletteTokens.metal, { roughness: 0.55, metalness: 0.45 });
    var darkMat = new THREE.MeshStandardMaterial({ color: C.dark, roughness: 0.85, metalness: 0.2, flatShading: true });
    var glowMat = matFromToken(spec.paletteTokens.glow, {
      roughness: 0.45,
      metalness: 0.15,
      emissive: tokenHex(spec.paletteTokens.glow, 0x33ff66),
      emissiveIntensity: variantKey === 'chetos' ? 0.85 : (variantKey === 'franja' ? 0.55 : 0.65)
    });
    var coilMat = matFromToken(spec.paletteTokens.coil, {
      roughness: 0.5,
      metalness: 0.35,
      emissive: tokenHex(spec.paletteTokens.coil, 0xc88a28),
      emissiveIntensity: variantKey === 'chetos' ? 0.55 : 0.3
    });
    var cableMat = new THREE.MeshStandardMaterial({ color: C.cable, roughness: 0.8, flatShading: true });
    var redMat = new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.85, flatShading: true });

    // -----------------------------------------------------------------
    // Base común: plataforma, cabina trasera, aro emisor y baliza.
    // -----------------------------------------------------------------
    // Zócalo / plataforma de la máquina (toca y=0).
    group.add(makeBoxMesh(2.5, 0.14, 2.1, 0, 0.07, 0, casingDarkMat));
    // Pad de teletransporte elevado y aro de piso.
    group.add(makeBoxMesh(1.94, 0.1, 1.5, 0, 0.19, 0.1, matFromToken(spec.paletteTokens.pad, { roughness: 0.75 })));
    group.add(makeBoxMesh(1.56, 0.06, 1.12, 0, 0.26, 0.1, glowMat));
    group.add(makeBoxMesh(1.22, 0.05, 0.78, 0, 0.3, 0.1, darkMat));
    // Esquineros del pad.
    [[-0.94, 0.0], [0.94, 0.0], [-0.94, 0.8], [0.94, 0.8]].forEach(function (p) {
      group.add(makeBoxMesh(0.16, 0.18, 0.16, p[0], 0.3, p[1] + 0.1, metalMat));
      group.add(makeBoxMesh(0.08, 0.06, 0.08, p[0], 0.4, p[1] + 0.1, coilMat));
    });

    // Cabina trasera (housing): cuerpo principal centrado atrás.
    group.add(makeBoxMesh(2.15, 2.0, 0.62, 0, 1.14, -0.72, casingMat));
    group.add(makeBoxMesh(2.25, 0.16, 0.7, 0, 2.19, -0.72, trimMat));
    group.add(makeBoxMesh(2.2, 0.18, 0.68, 0, 0.23, -0.72, casingDarkMat));
    // Columnas laterales.
    [-1.06, 1.06].forEach(function (sx) {
      group.add(makeBoxMesh(0.22, 2.56, 0.4, sx, 1.44, -0.22, casingMat));
      group.add(makeBoxMesh(0.26, 0.16, 0.46, sx, 2.76, -0.22, trimMat));
      group.add(makeBoxMesh(0.26, 0.16, 0.46, sx, 0.24, -0.22, casingDarkMat));
    });

    // Consola / pantalla central sobre el housing (mira al +z).
    var screenRows = variantKey === 'chetos' ? [
      'BBBBBBBBBBBBBBBB',
      'BDDDDDDDDDDDDDDB',
      'BDBWWDWWDWWDBBDB',
      'BDDDDDDDDDDDDDDB',
      'BDBLLLDLLLDLBBDB',
      'BDDDDDDDDDDDDDDB',
      'BDBBDDDDDDWWBBDB',
      'BDBBDDDDDDABBBDB',
      'BDDDDDDDDDDDDDDB',
      'BBBBBBBBBBBBBBBB'
    ] : (variantKey === 'peronia' ? [
      'RRRRRRRRRRRRRRRR',
      'RDDDDDDDDDDDDDDR',
      'RDCWDWCWDCWDDDDR',
      'RDDDDDDDDDDDDDDR',
      'RDLLLLLLLLLDDDDR',
      'RDDDDDDDDDDDDDDR',
      'RDDDDDDDDDAAADDR',
      'RDDDDDDDDDADADDR',
      'RDDDDDDDDDDDDDDR',
      'RRRRRRRRRRRRRRRR'
    ] : [
      'YYYYYYYYYYYYYYYY',
      'YDDDDDDDDDDDDDDY',
      'YDWDWDWDWDWDDDDY',
      'YDDDDDDDDDDDDDDY',
      'YDAAAAAAAAAADDDY',
      'YDDDDDDDDDDDDDDY',
      'YDDDDDDDDDWWDDDY',
      'YDDDDDDDDDAADDDY',
      'YDDDDDDDDDDDDDDY',
      'YYYYYYYYYYYYYYYY'
    ]);
    var screenPal = variantKey === 'chetos'
      ? { B: C.blue, D: C.dark, W: C.white, L: C.blueLight, A: C.amber }
      : (variantKey === 'peronia'
        ? { R: C.red, D: C.dark, C: C.cream, W: C.cream, L: C.amber, A: C.cream }
        : { Y: C.yellow, D: C.dark, W: C.cream, A: C.amber });
    var screenTex = makeScreenTexture(screenRows, screenPal);
    var screenMat = matFromToken(
      variantKey === 'chetos' ? 'paper-white' : (variantKey === 'peronia' ? 'faction-red-world' : 'faction-yellow-world'),
      {
        map: screenTex,
        emissive: tokenHex(spec.paletteTokens.glow, 0x33ff66),
        emissiveIntensity: variantKey === 'chetos' ? 0.6 : 0.28
      }
    );
    group.add(makeBoxMesh(1.28, 0.78, 0.1, 0, 1.56, -0.37, darkMat));
    group.add(makeBoxMesh(1.12, 0.62, 0.06, 0, 1.56, -0.31, screenMat));
    // Teclado / palanca bajo la pantalla.
    group.add(makeBoxMesh(0.66, 0.24, 0.14, 0, 1.0, -0.36, metalMat));
    group.add(makeBoxMesh(0.5, 0.12, 0.06, 0, 1.02, -0.28, darkMat));
    group.add(makeBoxMesh(0.08, 0.26, 0.08, 0.42, 1.04, -0.28, glowMat));

    // Aro emisor superior (portal) entre las columnas.
    var ring = makeRing(0.62, 0.07, 2.62, 0.16, coilMat, { rx: Math.PI / 2 });
    group.add(ring);
    var ringInner = makeRing(0.44, 0.045, 2.62, 0.16, glowMat, { rx: Math.PI / 2 });
    group.add(ringInner);
    // Baliza superior.
    group.add(makeBoxMesh(0.18, 0.34, 0.18, 0, 2.96, -0.72, casingDarkMat));
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), glowMat);
    beacon.position.set(0, 3.1, -0.72);
    group.add(beacon);
    if (variantKey === 'chetos') {
      // Tiras LED limpias en columnas y cenefa.
      [-1.06, 1.06].forEach(function (sx) {
        group.add(makeBoxMesh(0.05, 1.9, 0.06, sx + (sx < 0 ? 0.14 : -0.14), 1.42, -0.02, glowMat));
      });
      group.add(makeBoxMesh(1.9, 0.06, 0.06, 0, 2.28, -0.38, glowMat));
    }
    // Cartel con nombre sobre la cabina.
    var labelBg = variantKey === 'chetos' ? C.blue : (variantKey === 'peronia' ? C.red : C.amber);
    var labelFg = variantKey === 'peronia' ? C.cream : (variantKey === 'franja' ? C.dark : C.white);
    var labelTex = makeLabelTexture('ARGENTEK', labelBg, labelFg, variantKey === 'chetos' ? C.blueLight : C.dark);
    var labelMat = matFromToken(variantKey === 'chetos' ? 'faction-blue-world' : 'paper-sign', {
      map: labelTex,
      emissive: variantKey === 'chetos' ? tokenHex('faction-blue-world', 0x2d6fd6) : 0x000000,
      emissiveIntensity: variantKey === 'chetos' ? 0.4 : 0
    });
    var label = makeBoxMesh(1.72, 0.42, 0.08, 0, 2.44, -0.37,
      labelMat, { rz: variantKey === 'franja' ? -0.03 : 0 });
    group.add(label);

    // -----------------------------------------------------------------
    // Toques locales por facción (mantenimiento).
    // -----------------------------------------------------------------
    if (variantKey === 'peronia') {
      // Parches de chapa y cinta sobre el housing.
      var tapeMat = new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.92, flatShading: true });
      group.add(makeBoxMesh(0.62, 0.44, 0.05, -0.78, 1.05, -0.38, casingDarkMat, { rz: 0.06 }));
      group.add(makeBoxMesh(0.55, 0.09, 0.06, -0.78, 1.28, -0.35, tapeMat, { rz: 0.2 }));
      group.add(makeBoxMesh(0.42, 0.32, 0.05, 0.82, 0.72, -0.38, casingMat, { rz: -0.05 }));
      // Cables pelados colgando de la columna derecha al housing.
      group.add(makeBoxMesh(0.06, 1.1, 0.06, 1.28, 1.2, -0.34, cableMat, { rz: 0.12 }));
      group.add(makeBoxMesh(0.06, 0.75, 0.06, 1.36, 0.72, -0.28, redMat, { rz: -0.18 }));
      // Caja de madera usada como banco/herramientas al costado izquierdo.
      group.add(makeBoxMesh(0.46, 0.42, 0.46, -1.42, 0.35, 0.38, casingDarkMat, { ry: 0.22 }));
      group.add(makeBoxMesh(0.5, 0.08, 0.5, -1.42, 0.6, 0.38, casingMat, { ry: 0.22 }));
      // Banderín rojo/crema atado a la columna.
      group.add(makeBoxMesh(0.3, 0.22, 0.04, -1.24, 2.12, -0.2, redMat, { rz: 0.16 }));
    } else if (variantKey === 'franja') {
      // Chapas remendando el housing y el techo.
      var chapaTex = makePixelTexture([
        'MMMMMMMMMMMMMMMM',
        'MMmMMmMMMMmMMmMM',
        'MmMMMmMMmMMMmMMM',
        'MMmAAmMMMMmMMmMM',
        'MmMMMmMMmMMmAMMM',
        'MMmMMmMMMmMMmMMM',
        'MmMMmMMmMMMMmMMM',
        'MMMMMMMMmMMmMMMM'
      ], { M: C.metal, m: '#444a50', A: C.amber });
      var chapaMat = matFromToken('metal-prop', { map: chapaTex });
      group.add(makeBoxMesh(0.72, 0.86, 0.05, -0.62, 1.18, -0.39, chapaMat, { rz: 0.04 }));
      group.add(makeBoxMesh(0.58, 0.44, 0.05, 0.78, 1.8, -0.39, chapaMat, { rz: -0.06 }));
      group.add(makeBoxMesh(1.5, 0.08, 0.86, 0.02, 2.3, -0.62, chapaMat, { rx: 0.07, rz: -0.02 }));
      // Nylon amarillo atado arriba.
      var nylonTex = makePixelTexture([
        'YYYYYYYYYYYYYYYY',
        'YyYYYYyYYYYYYYYY',
        'YYYY.YYYYyYYYYYY',
        'YYyYYYY.YYYYyYYY',
        'Y..Y...YY...Y..Y'
      ], { Y: C.yellow, y: '#8c7218' });
      var nylonMat = matFromToken('faction-yellow-world', { map: nylonTex, alphaTest: 0.4, side: THREE.DoubleSide });
      group.add(makeBoxMesh(1.5, 0.38, 0.05, 0.12, 2.16, -0.1, nylonMat, { rx: -0.2 }));
      // Antena torcida y farolito ámbar.
      group.add(makeBoxMesh(0.06, 0.78, 0.06, -0.96, 2.86, -0.72, metalMat, { rz: 0.24 }));
      group.add(makeBoxMesh(0.12, 0.12, 0.12, -1.06, 3.24, -0.72, coilMat));
      group.add(makeBoxMesh(0.16, 0.22, 0.16, 1.28, 1.92, -0.22, coilMat));
      // Soga / alambre enrollado en una columna.
      group.add(makeBoxMesh(0.3, 0.05, 0.3, 1.06, 1.14, -0.2, darkMat));
      group.add(makeBoxMesh(0.3, 0.05, 0.3, 1.06, 0.94, -0.2, darkMat));
    } else {
      // Chetos: vidrio frontal limpio, matafuegos corporativo y detalle cromado.
      var glass = makeBoxMesh(0.14, 0.56, 0.04, 1.1, 1.66, 0.02, matFromToken('paper-white', {
        emissive: 0x163a66,
        emissiveIntensity: 0.3
      }));
      glass.userData.teleporterDetail = 'glass';
      group.add(glass);
      group.add(makeBoxMesh(0.24, 0.4, 0.16, -1.32, 0.62, -0.22, redMat));
      group.add(makeBoxMesh(0.1, 0.12, 0.06, -1.32, 0.88, -0.22, darkMat));
    }

    try {
      group.updateMatrixWorld(true);
    } catch (eMw) {}
    return group;
  }

  function teleporterVariantForFaction(factionKey) {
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

  function placeTeleporterMachine(opts) {
    opts = opts || {};
    var variant = opts.variant || teleporterVariantForFaction(opts.faction || opts.factionKey);
    if (!variant) {
      try { console.warn('[teleporter] unknown variant/faction', opts); } catch (e) {}
      return null;
    }
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var g = createTeleporterMachine(variant);
    if (!g) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    if (opts.dialogId) g.userData.dialogId = opts.dialogId;
    if (opts.scale && opts.scale !== 1) g.scale.setScalar(opts.scale);

    // Collider AABB: visible + opacity 0 (resolveCollisions salta visible:false).
    // worldBoundingBox + isStatic: cull NPC usa AABB mundo, no pos local del hijo.
    var fp = g.userData.footprint || { w: 2.6, d: 2.2, h: 3.15 };
    var col = new THREE.Mesh(
      new THREE.BoxGeometry(fp.w, fp.h, fp.d),
      new THREE.MeshBasicMaterial({
        visible: true, transparent: true, opacity: 0, depthWrite: false
      })
    );
    col.position.set(0, fp.h * 0.5, 0);
    col.userData.lookCollider = true;
    col.userData.solid = true;
    col.isStatic = true;
    g.add(col);
    g.userData.collideMesh = col;

    scene.add(g);
    try {
      g.updateMatrixWorld(true);
      col.userData.worldBoundingBox = new THREE.Box3().setFromObject(col, true);
    } catch (eBox) {}
    try {
      if (typeof collidableObjects !== 'undefined' && collidableObjects) collidableObjects.push(col);
    } catch (eC) {}
    try {
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(g);
    } catch (eR) {}

    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
        FPSAI.pois.attachWorldProp(g, { kind: 'teleporter', factionKey: g.userData && g.userData.factionKey });
      }
    } catch (ePoi) {}

    try {
      console.warn('[teleporter] placed', {
        variant: variant,
        lookId: g.userData.lookId,
        dialogId: g.userData.dialogId,
        pos: { x: x, z: z }
      });
    } catch (eL) {}
    return g;
  }

  global.TELEPORTER_SPECS = TELEPORTER_SPECS;
  global.createTeleporterMachine = createTeleporterMachine;
  global.placeTeleporterMachine = placeTeleporterMachine;
  global.teleporterVariantForFaction = teleporterVariantForFaction;

})(typeof window !== 'undefined' ? window : this);

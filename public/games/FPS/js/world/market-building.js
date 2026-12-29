// js/world/market-building.js — puestos urbanos faccionales (CANTERA prop mercado x faccion).
// LOAD: campaign phase, after identity/look, before or with gov-building.
(function (global) {
  'use strict';

  var MARKET_SPECS = {
    franja: {
      variant: 'franja',
      factionKey: 'franjaDegrassa',
      label: 'Kiosco Franja',
      dialogId: null,
      lookId: 'urban:market_franja',
      footprint: { w: 4.2, d: 3.0, h: 3.2, front: '+z' },
      interactAnchor: { x: 0, y: 0.9, z: 2.0, rotY: 0 },
      vendor: {
        id: 'franja', name: 'Tito',
        spot: { x: 0.15, y: 0.14, z: -0.25, rotY: 0 }
      },
      paletteTokens: {
        frame: 'wood-prop', blocks: 'res-stone', roofSheet: 'metal-prop', counter: 'wood-prop',
        signBoard: 'paper-sign', tarpAccent: 'faction-yellow-world', plinth: 'ground'
      }
    },
    peronia: {
      variant: 'peronia',
      factionKey: 'peronia',
      label: 'Feria Peronia',
      dialogId: null,
      lookId: 'urban:market_peronia',
      footprint: { w: 4.2, d: 3.0, h: 3.2, front: '+z' },
      interactAnchor: { x: 0, y: 0.9, z: 2.0, rotY: 0 },
      vendor: {
        id: 'peronia', name: 'Doña Rosa',
        spot: { x: -0.15, y: 0.16, z: -0.2, rotY: 0 }
      },
      paletteTokens: {
        frame: 'wood-haft', deck: 'wood-prop', awningA: 'faction-red-world', awningB: 'paper-cream',
        signBoard: 'paper-sign', goods: 'food', plinth: 'wood-prop'
      }
    },
    chetos: {
      variant: 'chetos',
      factionKey: 'chetoslovakia',
      label: 'Isla Chetos',
      dialogId: null,
      lookId: 'urban:market_chetos',
      footprint: { w: 4.2, d: 3.0, h: 3.2, front: '+z' },
      interactAnchor: { x: 0, y: 0.9, z: 2.0, rotY: 0 },
      vendor: {
        id: 'chetos', name: 'Valeria',
        // Delante del módulo (la repisa del kiosco ocupa z≈1.25).
        spot: { x: -1.28, y: 0.0, z: 1.76, rotY: 0 }
      },
      paletteTokens: {
        shell: 'struct-neutral', trim: 'paper-white', metal: 'metal-prop',
        ledAccent: 'faction-blue-world', screen: 'paper-white', plinth: 'metal-prop'
      }
    }
  };

  function hexCss(hex) {
    return '#' + ('000000' + ((hex >>> 0).toString(16))).slice(-6);
  }

  function tokenHex(token) {
    if (typeof identityColor === 'function') return identityColor(token, 0xff00ff);
    return 0xff00ff;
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
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (opts.repeatX || opts.repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(opts.repeatX || 1, opts.repeatY || 1);
    }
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
        color: tokenHex(token),
        flatShading: true,
        roughness: 0.88,
        metalness: 0.04,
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

  // Mercader de puesto (NPC de plaza): busto blocky faccional + hit proxy
  // invisible para que E hable con la persona (no con una terminal).
  function createMarketVendor(variantKey, spec) {
    spec = spec || MARKET_SPECS[variantKey];
    if (!spec || !spec.vendor) return null;
    var v = spec.vendor;
    var g = new THREE.Group();
    g.name = 'marketVendor_' + variantKey;
    g.userData = {
      kind: 'marketVendor',
      marketVendor: true,
      vendorId: v.id,
      vendorName: v.name,
      variant: variantKey,
      factionKey: spec.factionKey
    };

    var skinMat = matFromToken('skin');
    var pantsMat = matFromToken(variantKey === 'chetos' ? 'paper-white' : 'metal-gun');
    var shoeMat = matFromToken('metal-gun');
    var accentMat = matFromToken(
      variantKey === 'peronia' ? 'faction-red-world' :
        (variantKey === 'chetos' ? 'faction-blue-world' : 'faction-yellow-world'));
    var clothMat = matFromToken(variantKey === 'franja' ? 'wood-prop' : 'metal-prop');
    var creamMat = matFromToken('paper-cream');
    var whiteMat = matFromToken('paper-white');

    // Piernas y zapatos.
    g.add(makeBoxMesh(0.17, 0.62, 0.19, -0.13, 0.31, 0, pantsMat));
    g.add(makeBoxMesh(0.17, 0.62, 0.19, 0.13, 0.31, 0, pantsMat));
    g.add(makeBoxMesh(0.19, 0.1, 0.28, -0.13, 0.05, 0.03, shoeMat));
    g.add(makeBoxMesh(0.19, 0.1, 0.28, 0.13, 0.05, 0.03, shoeMat));

    // Torso + delantal/chaleco.
    g.add(makeBoxMesh(0.5, 0.62, 0.27, 0, 0.95, 0, clothMat));
    if (variantKey === 'peronia') {
      g.add(makeBoxMesh(0.42, 0.5, 0.05, 0, 0.9, 0.15, creamMat));
      g.add(makeBoxMesh(0.18, 0.16, 0.05, -0.15, 1.2, 0.15, accentMat));
      g.add(makeBoxMesh(0.18, 0.16, 0.05, 0.15, 1.2, 0.15, accentMat));
    } else if (variantKey === 'chetos') {
      g.add(makeBoxMesh(0.14, 0.56, 0.05, 0, 0.98, 0.15, whiteMat));
      g.add(makeBoxMesh(0.08, 0.5, 0.06, 0, 0.98, 0.16, accentMat));
      g.add(makeBoxMesh(0.18, 0.22, 0.06, 0.24, 0.98, 0.17, creamMat));
      g.add(makeBoxMesh(0.13, 0.17, 0.03, 0.24, 0.98, 0.2, accentMat));
    } else {
      g.add(makeBoxMesh(0.3, 0.58, 0.05, 0, 0.94, 0.15, accentMat));
      g.add(makeBoxMesh(0.3, 0.2, 0.06, 0, 0.76, 0.16, woodMatSafe()));
      g.add(makeBoxMesh(0.16, 0.08, 0.06, 0, 1.06, 0.16, creamMat));
    }

    // Brazos y manos.
    g.add(makeBoxMesh(0.14, 0.5, 0.16, -0.33, 0.97, 0, clothMat));
    g.add(makeBoxMesh(0.14, 0.5, 0.16, 0.33, 0.97, 0, clothMat));
    g.add(makeBoxMesh(0.13, 0.13, 0.15, -0.33, 0.68, 0.02, skinMat));
    g.add(makeBoxMesh(0.13, 0.13, 0.15, 0.33, 0.68, 0.02, skinMat));

    // Cabeza + ojos + boca.
    g.add(makeBoxMesh(0.34, 0.34, 0.32, 0, 1.5, 0, skinMat));
    g.add(makeBoxMesh(0.05, 0.04, 0.02, -0.08, 1.55, 0.17, shoeMat));
    g.add(makeBoxMesh(0.05, 0.04, 0.02, 0.08, 1.55, 0.17, shoeMat));
    g.add(makeBoxMesh(0.1, 0.03, 0.02, 0, 1.41, 0.17, shoeMat));

    if (variantKey === 'peronia') {
      // Pañuelo claro, pelo gris y rodete.
      g.add(makeBoxMesh(0.42, 0.16, 0.38, 0, 1.68, 0, creamMat));
      g.add(makeBoxMesh(0.08, 0.3, 0.34, -0.2, 1.5, 0, matFromToken('paper-sign')));
      g.add(makeBoxMesh(0.08, 0.3, 0.34, 0.2, 1.5, 0, matFromToken('paper-sign')));
      g.add(makeBoxMesh(0.12, 0.12, 0.12, 0.24, 1.66, -0.02, accentMat));
      g.add(makeBoxMesh(0.1, 0.08, 0.06, 0, 1.74, 0.16, accentMat));
    } else if (variantKey === 'chetos') {
      // Pelo rubio + vincha + auricular.
      g.add(makeBoxMesh(0.4, 0.14, 0.36, 0, 1.68, -0.01, matFromToken('claim-amber')));
      g.add(makeBoxMesh(0.08, 0.28, 0.34, -0.2, 1.5, -0.02, matFromToken('claim-amber')));
      g.add(makeBoxMesh(0.08, 0.28, 0.34, 0.2, 1.5, -0.02, matFromToken('claim-amber')));
      g.add(makeBoxMesh(0.06, 0.14, 0.1, 0.2, 1.52, 0.02, shoeMat));
      g.add(makeBoxMesh(0.02, 0.03, 0.16, 0.16, 1.42, 0.12, shoeMat));
    } else {
      // Gorra amarilla con visera y pelo despeinado.
      g.add(makeBoxMesh(0.4, 0.16, 0.36, 0, 1.69, 0, accentMat));
      g.add(makeBoxMesh(0.44, 0.05, 0.2, 0, 1.63, 0.24, matFromToken('faction-yellow-world')));
      g.add(makeBoxMesh(0.07, 0.22, 0.3, -0.2, 1.52, -0.04, matFromToken('wood-prop')));
      g.add(makeBoxMesh(0.07, 0.22, 0.3, 0.2, 1.52, -0.04, matFromToken('wood-prop')));
    }

    // Hit proxy: el raycast de diálogo lo encuentra y abre hub.puesto.<fk>.
    var hitMat = new THREE.MeshBasicMaterial({
      visible: true, transparent: true, opacity: 0, depthWrite: false
    });
    if (typeof hitMat.colorWrite !== 'undefined') hitMat.colorWrite = false;
    var hitGeo = (typeof THREE.CapsuleGeometry === 'function')
      ? new THREE.CapsuleGeometry(0.34, 1.0, 4, 10)
      : new THREE.CylinderGeometry(0.34, 0.36, 1.7, 10);
    var hit = new THREE.Mesh(hitGeo, hitMat);
    hit.name = 'marketVendorHit';
    hit.position.y = 0.9;
    hit.userData.marketNpcHit = true;
    hit.userData.solid = false;
    hit.userData.vendorId = v.id;
    hit.userData.factionKey = spec.factionKey;
    g.add(hit);
    g.userData.hitMesh = hit;

    var spot = v.spot || { x: 0, y: 0, z: 0, rotY: 0 };
    g.position.set(spot.x || 0, spot.y || 0, spot.z || 0);
    g.rotation.y = spot.rotY || 0;
    return g;
  }

  function woodMatSafe() {
    return matFromToken('wood-prop');
  }

  function createMarketBuilding(variantKey) {
    var spec = MARKET_SPECS[variantKey];
    if (!spec) { try { console.warn('[market] unknown variant', variantKey); } catch (e) {} return null; }

    var group = new THREE.Group();
    group.name = 'market_' + variantKey;
    group.userData = {
      kind: 'urbanMarket',
      variant: spec.variant,
      factionKey: spec.factionKey,
      label: spec.label,
      footprint: Object.assign({}, spec.footprint),
      interactAnchor: Object.assign({}, spec.interactAnchor),
      dialogId: spec.dialogId,
      paletteTokens: Object.assign({}, spec.paletteTokens),
      lookId: spec.lookId,
      identityId: spec.lookId,
      govPlazaShowcase: true,
      urbanMarket: true
    };

    // Paletas CSS rápidas desde tokens
    var C = {
      yellow: hexCss(tokenHex('faction-yellow-world')),
      yellowDark: '#8c7218',
      red: hexCss(tokenHex('faction-red-world')),
      redDark: hexCss(tokenHex('accent-red')),
      blue: hexCss(tokenHex('faction-blue-world')),
      blueLight: '#7ac4ff',
      wood: hexCss(tokenHex('wood-prop')),
      woodLight: hexCss(tokenHex('wood-haft')),
      stone: hexCss(tokenHex('res-stone')),
      metal: hexCss(tokenHex('metal-prop')),
      dark: hexCss(tokenHex('metal-gun')),
      neutral: hexCss(tokenHex('struct-neutral')),
      white: hexCss(tokenHex('paper-white')),
      cream: hexCss(tokenHex('paper-cream')),
      sign: hexCss(tokenHex('paper-sign')),
      amber: hexCss(tokenHex('claim-amber')),
      food: hexCss(tokenHex('food')),
      leaf: hexCss(tokenHex('flora-leaf')),
      ammo: hexCss(tokenHex('ammo-box')),
      ground: hexCss(tokenHex('ground'))
    };

    // -------------------------------------------------------------------
    // 1) FRANJA DE GRASA — puesto improvisado, choto, chapas y nylon
    // -------------------------------------------------------------------
    if (variantKey === 'franja') {
      var texChapa = makePixelTexture([
        'MMMMMMMMMMMMMMMM',
        'MMmMMmMMMMmMMmMM',
        'MmMMMmMMmMMMmMMM',
        'MMmAAmMMMMmMMmMM',
        'MmMMMmMMmMMmAMMM',
        'MMmMMmMMMmMMmMMM',
        'MmMMmMMmMMMMmMMM',
        'MMMMMMMMmMMmMMMM'
      ], { M: C.metal, m: '#444a50', A: C.amber });

      var texNylon = makePixelTexture([
        'YYYYYYYYYYYYYYYY',
        'YyYYYYyYYYYYYYYy',
        'YYYYyYYYYyYY.YYY',
        'YyYYYYYYYYYYYYyY',
        'YYYY.YYYYyYYYYYY',
        'YYyYYYY.YYYYyYYY',
        'YYYY..YYYY.YYYYY',
        'Y.Y....YY...Y..Y'
      ], { Y: C.yellow, y: C.yellowDark });

      var texCarton = makePixelTexture([
        'WWWWWWWWWWWWWWWW',
        'WAAAAAAAAAAAAAAW',
        'WwwwwwwwwwwwwwwW',
        'WwwWAAAAAAAAWwwW',
        'WwwWwwwwwwwwWwwW',
        'WwwWwwwwwwwwWwwW',
        'WAAAAAAAAAAAAAAW',
        'WWWWWWWWWWWWWWWW'
      ], { W: C.woodLight, w: C.wood, A: C.amber });

      var texSign = makePixelTexture([
        'PPPPPPPPPPPPPPPPPPPPPPPP',
        'PRRRPPPPPPRRRPPRRRPPPRPP',
        'PRPRPRRRPPRPPPPRPRPRPRPP',
        'PRPRPRPPPPRRRPPRRRPPPRPP',
        'PRRRPRRPPPRPPPPRPRPPPRPP',
        'PPPPPRPPPPPRPPPRPRPPPRPP',
        'PPYYYYYYYYYYYYYYYYYYYYPP',
        'PPPPPPPPPPPPPPPPPPPPPPPP'
      ], { P: C.sign, R: C.redDark, Y: C.yellow });

      // Zócalo irregular de tierra/escombro (tocando y=0)
      group.add(makeBoxMesh(4.1, 0.14, 2.9, 0, 0.07, 0, matFromToken('ground')));

      // Pilotes desparejos: ladrillos abajo + maderas torcidas
      var stoneMat = matFromToken('res-stone');
      var woodMat = matFromToken('wood-prop');
      [
        [-1.85, -1.2], [1.85, -1.2], [-1.85, 1.15], [1.85, 1.15]
      ].forEach(function (pt, idx) {
        group.add(makeBoxMesh(0.36, 0.35, 0.36, pt[0], 0.31, pt[1], stoneMat));
        var tilt = (idx % 2 === 0 ? 1 : -1) * 0.04;
        group.add(makeBoxMesh(0.18, 2.35, 0.18, pt[0], 1.5, pt[1], woodMat, { rz: tilt }));
      });

      // Fondo trasero de chapas torcidas
      var chapaMat = matFromToken('metal-prop', { map: texChapa });
      group.add(makeBoxMesh(2.05, 1.85, 0.1, -0.95, 1.25, -1.22, chapaMat, { rz: 0.03 }));
      group.add(makeBoxMesh(2.05, 1.75, 0.1, 0.98, 1.2, -1.16, chapaMat, { rz: -0.05, ry: 0.06 }));

      // Mostrador improvisado: tablón chueco sobre cajones/bloques
      group.add(makeBoxMesh(1.1, 0.85, 0.95, -1.2, 0.56, 0.65, matFromToken('wood-haft', { map: texCarton }), { ry: 0.06 }));
      group.add(makeBoxMesh(1.0, 0.82, 0.9, 1.15, 0.55, 0.68, stoneMat, { ry: -0.05 }));
      group.add(makeBoxMesh(0.95, 0.8, 0.85, 0.0, 0.54, 0.65, woodMat));
      group.add(makeBoxMesh(4.05, 0.14, 1.15, 0, 1.04, 0.72, woodMat, { rz: -0.015 }));

      // Mercadería amontonada (cajas/latas/cinta)
      var cartonMat = matFromToken('wood-haft', { map: texCarton });
      group.add(makeBoxMesh(0.55, 0.45, 0.45, -1.25, 1.32, 0.7, cartonMat, { ry: 0.25 }));
      group.add(makeBoxMesh(0.42, 0.36, 0.38, -1.18, 1.72, 0.68, cartonMat, { ry: -0.3 }));
      group.add(makeBoxMesh(0.28, 0.38, 0.28, -0.25, 1.29, 0.8, matFromToken('faction-yellow-world')));
      group.add(makeBoxMesh(0.24, 0.3, 0.24, 0.12, 1.25, 0.76, matFromToken('accent-red')));
      group.add(makeBoxMesh(0.52, 0.4, 0.42, 1.2, 1.3, 0.65, cartonMat, { ry: -0.18 }));

      // Techo mixto: 2 chapas torcidas + nylon amarillo roto colgando adelante
      group.add(makeBoxMesh(2.4, 0.08, 3.1, -0.95, 2.66, 0.0, chapaMat, { rx: 0.1, rz: 0.07 }));
      group.add(makeBoxMesh(2.3, 0.08, 3.0, 1.0, 2.58, 0.04, chapaMat, { rx: 0.14, rz: -0.08 }));

      var nylonMat = matFromToken('faction-yellow-world', { map: texNylon, alphaTest: 0.4, side: THREE.DoubleSide });
      group.add(makeBoxMesh(3.9, 0.58, 0.06, -0.05, 2.38, 1.36, nylonMat, { rx: -0.18, rz: -0.03 }));
      group.add(makeBoxMesh(1.4, 0.75, 0.06, -1.3, 2.08, 1.28, nylonMat, { rz: 0.12 }));

      // Cartel mal pintado arriba, ligeramente chueco
      var signMat = matFromToken('paper-sign', { map: texSign });
      group.add(makeBoxMesh(2.35, 0.68, 0.1, 0.1, 2.98, 1.22, signMat, { rz: -0.06, ry: 0.04 }));
      group.add(makeBoxMesh(0.1, 0.45, 0.1, -0.7, 2.68, 1.18, woodMat));
      group.add(makeBoxMesh(0.1, 0.45, 0.1, 0.85, 2.62, 1.18, woodMat));
    }

    // -------------------------------------------------------------------
    // 2) PERONIA — feria artesanal (madera, rayas, banderines, cajones)
    // -------------------------------------------------------------------
    else if (variantKey === 'peronia') {
      var texAwning = makePixelTexture([
        'RRCCRRCCRRCCRRCC',
        'RRCCRRCCRRCCRRCC',
        'RRCCRRCCRRCCRRCC',
        'rrccrrccrrccrrcc'
      ], { R: C.red, C: C.cream, r: C.redDark, c: '#cabda0' }, { repeatX: 2, repeatY: 2 });

      var texBunting = makePixelTexture([
        'RRRR.CCCC.RRRR.CCCC.RRRR.CCCC.',
        'RRRR.CCCC.RRRR.CCCC.RRRR.CCCC.',
        '.RR...CC...RR...CC...RR...CC..',
        '.RR...CC...RR...CC...RR...CC..',
        '..R....C....R....C....R....C..'
      ], { R: C.red, C: C.cream });

      var texWood = makePixelTexture([
        'HHHHHHHHHHHHHHHH',
        'wwwwwwwwwwwwwwww',
        'HHHHHHHHHHHHHHHH',
        'HHHHHHHHHHHHHHHH',
        'wwwwwwwwwwwwwwww',
        'HHHHHHHHHHHHHHHH'
      ], { H: C.woodLight, w: C.wood });

      var texSign = makePixelTexture([
        'PPPPPPPPPPPPPPPPPPPPPPPP',
        'PPRRRPPRRRPPRRRPPRPPPRPP',
        'PPRPPPPRPPPPRPRPRRPPPRPP',
        'PPRRRPPRRRPPRRRPPRPRPRPP',
        'PPRPPPPRPPPPRRPPPRPPPRPP',
        'PPRPPPPRRRPPRPRPRRPPPRPP',
        'PPCCCCCCCCCCCCCCCCCCCCPP',
        'PPPPPPPPPPPPPPPPPPPPPPPP'
      ], { P: C.sign, R: C.redDark, C: C.red });

      var deckMat = matFromToken('wood-prop', { map: texWood });
      var postMat = matFromToken('wood-haft');

      // Tarima de madera tocando y=0
      group.add(makeBoxMesh(4.1, 0.16, 2.9, 0, 0.08, 0, deckMat));

      // 4 postes parejos y limpios + travesaños
      [[-1.88, -1.25], [1.88, -1.25], [-1.88, 1.1], [1.88, 1.1]].forEach(function (pt) {
        group.add(makeBoxMesh(0.18, 2.45, 0.18, pt[0], 1.38, pt[1], postMat));
      });
      group.add(makeBoxMesh(3.9, 0.14, 0.14, 0, 2.55, 1.1, postMat));
      group.add(makeBoxMesh(3.9, 0.14, 0.14, 0, 2.68, -1.25, postMat));

      // Tela trasera cálida
      group.add(makeBoxMesh(3.7, 1.75, 0.08, 0, 1.55, -1.22, matFromToken('paper-cream')));

      // Mostrador madera + mantel rojo/crema
      group.add(makeBoxMesh(3.6, 0.92, 0.95, 0, 0.62, 0.68, deckMat));
      group.add(makeBoxMesh(3.74, 0.1, 1.08, 0, 1.12, 0.68, postMat));
      group.add(makeBoxMesh(2.3, 0.72, 0.06, 0, 0.66, 1.18, matFromToken('faction-red-world')));
      group.add(makeBoxMesh(1.5, 0.56, 0.07, 0, 0.68, 1.2, matFromToken('paper-cream')));

      // Cajones artesanales inclinados con mercadería (food + flora-leaf)
      var crateMat = matFromToken('wood-haft');
      var foodMat = matFromToken('food');
      var leafMat = matFromToken('flora-leaf');
      [-1.15, 1.15].forEach(function (cx, idx) {
        group.add(makeBoxMesh(0.92, 0.24, 0.68, cx, 1.28, 0.68, crateMat, { rx: 0.2 }));
        var gMat = idx === 0 ? foodMat : leafMat;
        group.add(makeBoxMesh(0.26, 0.22, 0.24, cx - 0.22, 1.42, 0.68, gMat, { rx: 0.2 }));
        group.add(makeBoxMesh(0.26, 0.24, 0.24, cx + 0.14, 1.44, 0.64, idx === 0 ? leafMat : foodMat, { rx: 0.2 }));
      });
      // Pan / artesanías al centro
      group.add(makeBoxMesh(0.45, 0.2, 0.35, -0.1, 1.26, 0.66, matFromToken('paper-sign')));
      group.add(makeBoxMesh(0.24, 0.28, 0.24, 0.35, 1.3, 0.7, matFromToken('claim-amber')));

      // Toldo inclinado a rayas rojo/crema
      var awningMat = matFromToken('paper-cream', { map: texAwning, side: THREE.DoubleSide });
      group.add(makeBoxMesh(4.15, 0.1, 3.0, 0, 2.74, 0.05, awningMat, { rx: 0.16 }));

      // Cenefa de banderines pixel al frente
      var buntingMat = matFromToken('paper-white', { map: texBunting, alphaTest: 0.45, side: THREE.DoubleSide });
      group.add(makeBoxMesh(3.85, 0.5, 0.04, 0, 2.28, 1.38, buntingMat));

      // Cartel artesanal arriba
      var signMat = matFromToken('paper-sign', { map: texSign });
      group.add(makeBoxMesh(2.2, 0.6, 0.1, 0, 3.06, 0.95, signMat));
    }

    // -------------------------------------------------------------------
    // 3) CHETOSLOVAQUIA — ATM / heladera dispenser de mall (frío, corporate)
    // -------------------------------------------------------------------
    else {
      var texScreen = makePixelTexture([
        'BBBBBBBBBBBBBBBB',
        'BDDDDDDDDDDDDDDB',
        'BDBWWBWWWBWWWBDB',
        'BDDDDDDDDDDDDDDB',
        'BDLLLLLLLLLLLLDB',
        'BDDDDDDDDDDDDDDB',
        'BDBBDDDDDDWWWBDB',
        'BDBBDDDDDDAAABDB',
        'BDDDDDDDDDDDDDDB',
        'BBBBBBBBBBBBBBBB'
      ], { B: C.blue, D: C.dark, W: C.white, L: C.blueLight, A: C.amber });

      var texKeypad = makePixelTexture([
        'MMMMMMMMMMMM',
        'MNNMNMMNMMAM',
        'MNNMNMMNMMRM',
        'MNNMNMMNMMGM',
        'MMMMMMMMMMMM',
        'MDDDDDDDDDDM',
        'MMMMMMMMMMMM'
      ], { M: C.metal, N: C.neutral, A: C.amber, R: C.red, G: C.ammo, D: C.dark });

      var texFridge = makePixelTexture([
        'BBBBBBBBBBBBBBBB',
        'BDDDDDDDDDDDDDDB',
        'BDWWBDGGBDBBBDDB',
        'BDWWBDGGBDBBBDDB',
        'BMMMMMMMMMMMMMMB',
        'BDDDDDDDDDDDDDDB',
        'BDBBBDWWBDAAADDB',
        'BDBBBDWWBDAAADDB',
        'BMMMMMMMMMMMMMMB',
        'BDDDDDDDDDDDDDDB',
        'BDGGBDBBBDWWBDDB',
        'BDGGBDBBBDWWBDDB',
        'BDDDDDDDDDDDDDDB',
        'BBBBBBBBBBBBBBBB'
      ], { B: C.blue, D: C.dark, W: C.white, G: C.ammo, M: C.metal, A: C.amber });

      var texFascia = makePixelTexture([
        'BBBBBBBBBBBBBBBBBBBBBBBB',
        'BLLLLLLLLLLLLLLLLLLLLLLB',
        'BLWWWWLWWWLWWWLWWWLWWWLb',
        'BLWLLWLWLLLWLLWLWLLWLLLb',
        'BLLLLLLLLLLLLLLLLLLLLLLB',
        'BBBBBBBBBBBBBBBBBBBBBBBB'
      ], { B: C.blue, b: C.blue, L: C.blueLight, W: C.white });

      var plinthMat = matFromToken('metal-prop');
      var shellMat = matFromToken('struct-neutral');
      var whiteMat = matFromToken('paper-white');
      var ledMat = matFromToken('faction-blue-world', {
        emissive: tokenHex('faction-blue-world'),
        emissiveIntensity: 0.45
      });

      // Zócalo metálico limpio tocando y=0
      group.add(makeBoxMesh(4.1, 0.22, 2.85, 0, 0.11, 0, plinthMat));

      // Cuerpo isla mall (dos módulos unidos: izquierda ATM + derecha heladera dispenser)
      group.add(makeBoxMesh(3.85, 2.42, 2.25, 0, 1.43, -0.1, shellMat));
      // Paneles laterales blancos corporate
      group.add(makeBoxMesh(0.14, 2.44, 2.34, -1.96, 1.43, -0.1, whiteMat));
      group.add(makeBoxMesh(0.14, 2.44, 2.34, 1.96, 1.43, -0.1, whiteMat));

      // Repisa/mostrador frontal de apoyo para tarjetas/productos
      group.add(makeBoxMesh(3.86, 0.12, 0.65, 0, 0.96, 1.25, whiteMat));
      group.add(makeBoxMesh(3.86, 0.74, 0.45, 0, 0.54, 1.12, plinthMat));

      // Módulo izquierdo: pantalla pixel ATM + teclado + slot tarjeta
      var screenMat = matFromToken('paper-white', {
        map: texScreen,
        emissive: 0x163a66,
        emissiveIntensity: 0.55
      });
      group.add(makeBoxMesh(1.38, 1.02, 0.08, -0.92, 1.88, 1.04, screenMat));
      group.add(makeBoxMesh(0.75, 0.42, 0.1, -1.1, 1.16, 1.16, matFromToken('metal-prop', { map: texKeypad }), { rx: -0.35 }));
      // Slot tarjeta iluminado ámbar
      group.add(makeBoxMesh(0.32, 0.22, 0.1, -0.45, 1.22, 1.08, matFromToken('claim-amber')));
      group.add(makeBoxMesh(0.22, 0.05, 0.12, -0.45, 1.24, 1.1, matFromToken('metal-gun')));

      // Módulo derecho: puerta heladera con "productos" blocky (CanvasTexture + volumen interior)
      var fridgeMat = matFromToken('paper-white', {
        map: texFridge,
        emissive: 0x123255,
        emissiveIntensity: 0.35
      });
      group.add(makeBoxMesh(1.52, 1.56, 0.1, 0.95, 1.72, 1.06, fridgeMat));
      // Manija metálica + tira LED vertical fría
      group.add(makeBoxMesh(0.08, 0.65, 0.12, 0.28, 1.72, 1.14, plinthMat));
      group.add(makeBoxMesh(0.08, 2.38, 0.08, 0.02, 1.44, 1.06, ledMat));

      // Cenefa superior azul LED + cartel mall
      group.add(makeBoxMesh(4.12, 0.44, 2.52, 0, 2.86, -0.02, whiteMat));
      var fasciaMat = matFromToken('faction-blue-world', {
        map: texFascia,
        emissive: 0x1a56b0,
        emissiveIntensity: 0.45
      });
      group.add(makeBoxMesh(3.92, 0.34, 0.08, 0, 2.86, 1.25, fasciaMat));
      // Tira LED perimetral inferior del techo
      group.add(makeBoxMesh(4.16, 0.07, 2.56, 0, 2.63, -0.02, ledMat));
    }

    // Mercader del puesto: figura + hit proxy invisible (raycast → grupo con dialogRef).
    var vendor = createMarketVendor(variantKey, spec);
    if (vendor) {
      group.add(vendor);
      group.userData.marketVendor = vendor;
      group.userData.vendorId = spec.vendor.id;
      group.userData.vendorName = spec.vendor.name;
    }

    return group;
  }

  // =====

  function marketVariantForFaction(factionKey) {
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

  function placeMarketBuilding(opts) {
    opts = opts || {};
    var variant = opts.variant || marketVariantForFaction(opts.faction || opts.factionKey);
    if (!variant) {
      try { console.warn('[market] unknown variant/faction', opts); } catch (e) {}
      return null;
    }
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var g = createMarketBuilding(variant);
    if (!g) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    if (opts.dialogId) g.userData.dialogId = opts.dialogId;
    if (opts.scale && opts.scale !== 1) g.scale.setScalar(opts.scale);

    // Collider AABB: visible+opacity0 (resolveCollisions salta visible:false).
    // worldBoundingBox + isStatic: cull NPC usa pos local del hijo → sin AABB mundo
    // los townies atraviesan mercado/cabina lejos del origen.
    var fp = g.userData.footprint || { w: 4.2, d: 3.0, h: 3.2 };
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
        FPSAI.pois.attachWorldProp(g, { kind: 'market', factionKey: g.userData && g.userData.factionKey });
      }
    } catch (ePoi) {}

    try {
      console.warn('[market] placed', {
        variant: variant,
        lookId: g.userData.lookId,
        dialogId: g.userData.dialogId,
        pos: { x: x, z: z }
      });
    } catch (eL) {}
    return g;
  }

  global.MARKET_SPECS = MARKET_SPECS;
  global.createMarketBuilding = createMarketBuilding;
  global.placeMarketBuilding = placeMarketBuilding;
  global.marketVariantForFaction = marketVariantForFaction;

})(typeof window !== 'undefined' ? window : this);

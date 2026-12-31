// js/36-gov-building.js — Exterior municipal (CANTERA MUNICIPIOS → FPS).
// LOAD: after 00-identity + 08-build (createLockedDoor). Used by 19-levels buildQuadrantLevel.
// Contrato: CONTRATO-gov-capitales.md — middle@conurbano, luxury@chetohills, ruined@esperanza.
(function (global) {
  'use strict';

  var GEO_BOX = null;
  var GEO_TRI = null;
  var _matCache = Object.create(null);
  var _texCache = Object.create(null);

  function ensureGeo() {
    if (!GEO_BOX) GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
    if (!GEO_TRI) GEO_TRI = new THREE.CylinderGeometry(0.5, 0.5, 1, 3);
  }

  function tok(name, fb) {
    if (typeof identityColor === 'function') return identityColor(name, fb != null ? fb : 0xff00ff);
    return fb != null ? fb : 0xff00ff;
  }

  function M(colorHex, o) {
    o = o || {};
    var rough = o.r != null ? o.r : 0.9;
    var metal = o.m != null ? o.m : 0.05;
    var e = o.e || 0;
    var ei = o.ei || 0;
    var k = colorHex + '|' + e + '|' + ei + '|' + rough + '|' + metal;
    if (_matCache[k]) return _matCache[k];
    var mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      flatShading: true,
      roughness: rough,
      metalness: metal,
      emissive: e,
      emissiveIntensity: ei
    });
    _matCache[k] = mat;
    return mat;
  }

  function mulberry32(a) {
    return function () {
      var t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function B(parent, color, w, h, d, x, y, z, o) {
    o = o || {};
    ensureGeo();
    var mesh = new THREE.Mesh(GEO_BOX, M(color, o));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    parent.add(mesh);
    return mesh;
  }

  function P(parent, color, width, height, depth, x, yBottom, z, o) {
    o = o || {};
    ensureGeo();
    var sx = width / 0.866;
    var sy = depth;
    var sz = height / 0.75;
    var mesh = new THREE.Mesh(GEO_TRI, M(color, o));
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, yBottom + height / 3, z);
    parent.add(mesh);
    return mesh;
  }

  function makeSignTexture(spec, key) {
    var ck = 'gov_sign_' + key + '_' + (spec.text || '');
    if (_texCache[ck]) return _texCache[ck];
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = spec.bg || '#1a1408';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = spec.border || '#888';
    ctx.fillRect(0, 0, 256, 4);
    ctx.fillRect(0, 60, 256, 4);
    ctx.fillRect(0, 0, 4, 64);
    ctx.fillRect(252, 0, 4, 64);
    ctx.fillStyle = spec.fg || '#eee';
    ctx.font = 'bold 28px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.text || '', 128, 34);
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    _texCache[ck] = t;
    return t;
  }

  // Sign texts = contrato capitales (no los del sketch v5 cruzados).
  var GOV_VARIANTS = {
    luxury: {
      key: 'luxury', label: 'Trámites',
      W: 16, D: 10, H: 7,
      steps: 3, stepH: 0.35, stepRun: 0.85,
      doorW: 2.6, doorH: 3.2,
      colH: 4.4, colThick: 0.85,
      colX: [-5.0, -1.9, 1.9, 5.0],
      friezeH: 1.6, friezeD: 1.0,
      pediment: true, wings: 'full', statues: true, lamps: true, flag: true, damage: 0,
      tokens: {
        wall: 'paper-cream', wall2: 'paper-white', trim: 'gold-key',
        accent: 'claim-amber', roof: 'struct-neutral', door: 'wood-prop',
        glass: 'metal-prop', plaza: 'paper-cream',
        sign: { bg: '#1a1408', fg: '#f0d98a', border: '#d4af37', text: 'TRÁMITES' },
        plaque: { bg: '#1a1408', fg: '#f0d98a', border: '#d4af37', text: 'ENTRADA' }
      }
    },
    middle: {
      key: 'middle', label: 'Municipio',
      W: 16, D: 10, H: 7,
      steps: 3, stepH: 0.35, stepRun: 0.85,
      doorW: 2.6, doorH: 3.2,
      colH: 4.4, colThick: 0.85,
      colX: [-5.0, -1.9, 1.9, 5.0],
      friezeH: 1.6, friezeD: 1.0,
      pediment: 'stub', wings: 'stub', statues: false, lamps: false, flag: true, damage: 0.35,
      tokens: {
        wall: 'struct-neutral', wall2: 'res-stone', trim: 'metal-prop',
        accent: 'ammo-box', roof: 'metal-prop', door: 'metal-prop',
        glass: 'metal-prop', plaza: 'res-stone',
        sign: { bg: '#1a1c14', fg: '#c8b98a', border: '#5a6a3a', text: 'MUNICIPIO' },
        plaque: { bg: '#1a1c14', fg: '#c8b98a', border: '#5a6a3a', text: 'ENTRADA' }
      }
    },
    ruined: {
      key: 'ruined', label: 'Cerrado',
      W: 16, D: 10, H: 7,
      steps: 3, stepH: 0.35, stepRun: 0.85,
      doorW: 2.6, doorH: 3.2,
      colH: 4.4, colThick: 0.85,
      colX: [-5.0, -1.9, 1.9, 5.0],
      friezeH: 1.6, friezeD: 1.0,
      pediment: 'broken', wings: 'none', statues: false, lamps: false, flag: 'broken', damage: 1.0,
      tokens: {
        wall: 'res-stone', wall2: 'wood-prop', trim: 'accent-red',
        accent: 'accent-red', roof: 'metal-prop', door: 'metal-prop',
        glass: 'metal-prop', plaza: 'res-stone',
        sign: { bg: '#1c1a14', fg: '#8a8060', border: '#5a3a2a', text: 'CERRADO' },
        plaque: { bg: '#1c1a14', fg: '#8a8060', border: '#5a3a2a', text: 'NO ATIENDE' }
      }
    }
  };

  function createGovBuilding(variantKey) {
    var cfg = GOV_VARIANTS[variantKey] || GOV_VARIANTS.middle;
    var g = new THREE.Group();
    g.name = 'GovBuilding_' + cfg.key;
    g.userData.kind = 'govBuilding';
    g.userData.variant = cfg.key;
    g.userData.role = (typeof govBuildingRoleForVariant === 'function')
      ? govBuildingRoleForVariant(cfg.key) : cfg.label;
    g.userData.label = cfg.label;
    g.userData.identityId = 'gov_building';

    var rnd = mulberry32(cfg.key.charCodeAt(0) * 977 + 13);
    var W = cfg.W, D = cfg.D, H = cfg.H;
    var baseY = cfg.steps * cfg.stepH;
    var frontDepth = cfg.steps * cfg.stepRun;
    var T = cfg.tokens;
    var col = function (name) { return tok(T[name], 0x888888); };
    var R = { r: cfg.damage >= 1 ? 1.0 : 0.85, m: 0.05 };

    // Plaza flat (sin noise atlas — barato)
    B(g, col('plaza'), W + 8, 0.08, frontDepth + 6, 0, 0.04, D / 2 + (frontDepth + 6) / 2 - 0.5, R);

    var i, k, sw, sd, sy, sz, isTop, stepCol;
    for (i = 0; i < cfg.steps; i++) {
      k = cfg.steps - i;
      sw = W + k * 0.5;
      sd = k * cfg.stepRun;
      sy = i * cfg.stepH + cfg.stepH / 2;
      sz = D / 2 + sd / 2;
      isTop = i === cfg.steps - 1;
      stepCol = isTop ? col('trim') : col('wall2');
      if (cfg.damage >= 1 && isTop) {
        B(g, stepCol, sw * 0.34, cfg.stepH, sd, -sw * 0.33, sy - 0.04, sz, Object.assign({ rz: 0.03 }, R));
        B(g, stepCol, sw * 0.26, cfg.stepH, sd * 0.8, sw * 0.37, sy - 0.09, sz + 0.15, Object.assign({ rz: -0.05 }, R));
      } else {
        B(g, stepCol, sw, cfg.stepH, sd, 0, sy, sz, R);
      }
    }

    B(g, col('wall2'), W, baseY, D, 0, baseY / 2, 0, R);
    if (cfg.wings === 'full') {
      [-1, 1].forEach(function (s) {
        B(g, col('wall2'), 3.6, baseY, D * 0.75, s * (W / 2 + 1.8), baseY / 2, -0.8, R);
      });
    } else if (cfg.wings === 'stub') {
      [-1, 1].forEach(function (s) {
        B(g, col('wall2'), 1.6, baseY, D * 0.5, s * (W / 2 + 0.8), baseY / 2, -1.5, R);
      });
    }

    B(g, col('wall'), W, H, D, 0, baseY + H / 2, 0, R);
    B(g, col('roof'), W + 0.6, 0.35, D + 0.6, 0, baseY + H + 0.17, 0, R);

    if (cfg.wings === 'full') {
      [-1, 1].forEach(function (s) {
        var wh = H * 0.78;
        B(g, col('wall2'), 3.6, wh, D * 0.75, s * (W / 2 + 1.8), baseY + wh / 2, -0.8, R);
        B(g, col('roof'), 4.0, 0.3, D * 0.75 + 0.4, s * (W / 2 + 1.8), baseY + wh + 0.15, -0.8, R);
      });
    } else if (cfg.wings === 'stub') {
      [-1, 1].forEach(function (s) {
        var wh = H * 0.45;
        B(g, col('wall2'), 1.6, wh, D * 0.5, s * (W / 2 + 0.8), baseY + wh / 2, -1.5, R);
      });
    }

    var CO = cfg.colX;
    var colZ = D / 2 + 0.75;
    var colTop = baseY + cfg.colH;
    for (i = 0; i < CO.length; i++) {
      var cx = CO[i];
      var isBroken = cfg.damage >= 1 && (i === 1 || i === 2);
      if (isBroken) {
        var bh = cfg.colH * 0.28;
        B(g, col('wall2'), cfg.colThick, bh, cfg.colThick, cx, baseY + bh / 2, colZ, R);
        continue;
      }
      B(g, col('trim'), cfg.colThick + 0.3, 0.25, cfg.colThick + 0.3, cx, baseY + 0.125, colZ, R);
      B(g, col('wall'), cfg.colThick, cfg.colH, cfg.colThick, cx, baseY + cfg.colH / 2, colZ, R);
      B(g, col('trim'), cfg.colThick + 0.35, 0.28, cfg.colThick + 0.35, cx, baseY + cfg.colH - 0.14, colZ, R);
    }

    var friezeW = Math.abs(CO[0]) * 2 + 2.0;
    var friezeY = colTop + cfg.friezeH / 2;
    if (cfg.damage >= 1) {
      var gapW = 4.6;
      var pieceW = Math.max(1.4, (friezeW - gapW) / 2);
      var off = gapW / 2 + pieceW / 2;
      B(g, col('trim'), pieceW, cfg.friezeH, cfg.friezeD, -off, friezeY, colZ, Object.assign({ rz: 0.04 }, R));
      B(g, col('trim'), pieceW, cfg.friezeH, cfg.friezeD, off, friezeY - 0.1, colZ, Object.assign({ rz: -0.07 }, R));
    } else {
      B(g, col('trim'), friezeW, cfg.friezeH, cfg.friezeD, 0, friezeY, colZ, R);
    }

    var pedY = colTop + cfg.friezeH;
    if (cfg.pediment === true) {
      P(g, col('wall'), friezeW + 0.3, 1.5, cfg.friezeD, 0, pedY, colZ, R);
      B(g, col('trim'), 0.55, 0.75, 0.55, 0, pedY + 1.85, colZ, R);
    } else if (cfg.pediment === 'stub') {
      P(g, col('wall2'), friezeW * 0.5, 1.0, cfg.friezeD, -friezeW * 0.25, pedY, colZ, R);
    } else if (cfg.pediment === 'broken') {
      B(g, col('wall2'), 2.6, 0.5, 1.3, 3.2, pedY + 0.25, colZ + 1.2, Object.assign({ rz: 0.35 }, R));
      B(g, col('wall2'), 1.6, 0.4, 1.1, -3.6, pedY + 0.2, colZ + 1.0, Object.assign({ rz: -0.28 }, R));
    }

    // Cartel
    var signTex = makeSignTexture(T.sign, cfg.key);
    var signFace = new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.85, metalness: 0.05,
      emissive: 0x111008, emissiveIntensity: 0.15
    });
    var signEdge = M(col('trim'), { r: 0.85 });
    var signMesh = new THREE.Mesh(GEO_BOX, [signEdge, signEdge, signEdge, signEdge, signFace, signEdge]);
    var signW = cfg.damage >= 1 ? 5.6 : 7.4;
    var signH = cfg.damage >= 1 ? 1.05 : 1.3;
    signMesh.scale.set(signW, signH, 0.14);
    signMesh.position.set(0, cfg.damage >= 1 ? friezeY - 0.15 : friezeY, colZ + cfg.friezeD / 2 + 0.04);
    if (cfg.damage >= 1) signMesh.rotation.z = -0.12;
    g.add(signMesh);

    // Ventanas frontales
    function winFront(x, y, w, h, broken) {
      B(g, col('trim'), w + 0.3, h + 0.3, 0.12, x, y, D / 2 + 0.05, R);
      B(g, broken ? 0x050505 : col('glass'), w, h, 0.14, x, y, D / 2 + 0.1, R);
    }
    [-1, 1].forEach(function (s) {
      [3.45, 6.7].forEach(function (wx) {
        [baseY + H * 0.55, baseY + H * 0.82].forEach(function (wy) {
          winFront(s * wx, wy, 1.2, 1.5, rnd() < cfg.damage * 0.9);
        });
      });
    });

    // Puerta visual
    var doorZ = D / 2 + 0.08;
    B(g, col('trim'), cfg.doorW + 0.6, cfg.doorH + 0.4, 0.32, 0, baseY + (cfg.doorH + 0.4) / 2, doorZ, R);
    // Hoja visual: es EL trigger de interacción (ver portal en placeGovBuilding).
    g.userData.doorMesh = B(g, col('door'), cfg.doorW, cfg.doorH, 0.3, 0, baseY + cfg.doorH / 2, doorZ + 0.08, R);
    if (cfg.damage >= 1) {
      B(g, 0x050505, cfg.doorW * 0.94, cfg.doorH * 0.9, 0.34, 0, baseY + cfg.doorH * 0.45, doorZ + 0.14, R);
    }

    // Placa entrada
    var plaqueZ = frontDepth + D / 2 - 0.15;
    B(g, col('trim'), 0.1, 1.3, 0.1, 0, 0.65, plaqueZ, R);
    var ptex = makeSignTexture(T.plaque, cfg.key + '_pl');
    var pface = new THREE.MeshStandardMaterial({
      map: ptex, roughness: 0.85, metalness: 0.05,
      emissive: 0x111008, emissiveIntensity: 0.12
    });
    var pm = new THREE.Mesh(GEO_BOX, [signEdge, signEdge, signEdge, signEdge, pface, signEdge]);
    pm.scale.set(1.55, 0.55, 0.1);
    pm.position.set(0, 1.55, plaqueZ + 0.02);
    g.add(pm);

    if (cfg.statues) {
      [-1, 1].forEach(function (s) {
        var sx = s * (W / 2 + 1.5);
        var szz = D / 2 + frontDepth * 0.65;
        B(g, col('wall2'), 1.2, 1.1, 1.2, sx, 0.55, szz, R);
        B(g, col('wall'), 0.65, 1.35, 0.65, sx, 1.8, szz, R);
        B(g, col('wall'), 0.45, 0.45, 0.45, sx, 2.7, szz, R);
      });
    }
    if (cfg.lamps) {
      [-1, 1].forEach(function (s) {
        var lx = s * (W / 2 + 0.9);
        var lz = D / 2 + frontDepth + 1.0;
        B(g, col('trim'), 0.16, 3.1, 0.16, lx, 1.7, lz, R);
        B(g, tok('claim-amber', 0xffeebb), 0.5, 0.5, 0.5, lx, 3.45, lz, { e: tok('claim-amber', 0xffcc66), ei: 0.9 });
      });
    }
    if (cfg.flag === true) {
      var fx = W / 2 - 2.2, fz = -D / 4;
      B(g, tok('metal-prop'), 0.14, 4.0, 0.14, fx, baseY + H + 2.0, fz, R);
      // Acento facción se aplica en placeGovBuilding si hay band
      B(g, tok('accent-red'), 1.8, 1.1, 0.08, fx + 0.9, baseY + H + 3.3, fz, R);
    } else if (cfg.flag === 'broken') {
      B(g, tok('metal-prop'), 0.14, 2.4, 0.14, W / 2 - 2.2, baseY + H + 1.2, -D / 4, Object.assign({ rz: 0.2 }, R));
    }

    if (cfg.damage >= 0.3) {
      for (i = 0; i < (cfg.damage >= 1 ? 8 : 4); i++) {
        B(g, 0x3a352c, 0.12 + rnd() * 0.2, 0.9 + rnd() * 2, 0.04,
          (rnd() - 0.5) * (W - 2.5), baseY + 0.8 + rnd() * (H - 1.8), D / 2 + 0.04,
          Object.assign({ rz: (rnd() - 0.5) * 0.25 }, R));
      }
    }

    var fpW = W;
    if (cfg.wings === 'full') fpW = W + 7.2;
    else if (cfg.wings === 'stub') fpW = W + 3.2;

    g.userData.doorAnchor = {
      x: 0, y: 0, z: frontDepth + D / 2,
      rotY: 0, width: cfg.doorW, height: cfg.doorH
    };
    g.userData.footprint = { w: fpW, d: D, h: baseY + H + 1.5, front: frontDepth };
    return g;
  }

  /**
   * Layout capital (casa): JUGAR sin arrive entra por SUR (~0,+77, rot 0 → mira −Z).
   * Fachada fija al sur (rotY 0, frente local +Z). Edificio casi centro con offset −Z
   * para que la plaza quede hacia el player. Ancla más al frente (distinta del prop).
   */
  var GOV_CAPITAL_LAYOUT = {
    building: { x: 0, z: -4, rotY: 0 },
    // doorLocalZ ≈ steps*stepRun + D/2 = 2.55+5 (todas las variantes D=10, steps=3)
    doorLocalZ: 7.55,
    // Una sola fila frente a la puerta (mismo Z): nada tapando a otro desde el sur.
    rowZ: 3.2,
    // Separación lateral respecto al eje de la puerta (no del edificio entero).
    xOuter: 5.2,
    xInner: 2.6,
    // Cabina: oeste del mástil, fuera del pad de baldosas 10×10 (borde ≈ ±5).
    // 9.5 m deja aire baldosa↔cabina (cara este del booth ~−8.1); no usar xOuter 5.2.
    infoBoothOuter: 9.5,
    // Bienvenida más cerca del ancla que del edificio.
    welcomeGapFromAnchor: 3.5,
    anchorGap: 14
  };

  function getGovCapitalLayout() {
    var b = GOV_CAPITAL_LAYOUT.building;
    var doorX = b.x;
    var doorZ = b.z + GOV_CAPITAL_LAYOUT.doorLocalZ;
    var rowZ = GOV_CAPITAL_LAYOUT.rowZ;
    var xO = GOV_CAPITAL_LAYOUT.xOuter;
    var xI = GOV_CAPITAL_LAYOUT.xInner;
    var anchorZ = doorZ + GOV_CAPITAL_LAYOUT.anchorGap;
    var welcomeZ = anchorZ - GOV_CAPITAL_LAYOUT.welcomeGapFromAnchor;
    // Cara +Z local → rotY 0 mira al sur (spawn casa).
    // Fila hub: ventanilla | (vano) | npc | puesto — mismo dz, sin apilar en profundidad.
    return {
      building: { x: b.x, z: b.z, rotY: b.rotY },
      door: { x: doorX, z: doorZ },
      welcome: { x: doorX, z: welcomeZ, rotY: 0 },
      // Poster del líder: al costado del cartel de bienvenida.
      leaderPoster: { x: doorX + 3.4, z: welcomeZ, rotY: 0 },
      plaza: { x: doorX, z: welcomeZ, rotY: 0 },
      hubOrigin: { x: doorX, z: doorZ },
      hub: {
        ventanilla: { dx: -xO, dz: rowZ, rotY: 0 },
        npc: { dx: xI, dz: rowZ, rotY: 0 },
        // Mercado: espejo este de la cabina (misma Z mástil, fachada oeste).
        // Relativo a hubOrigin=door → world (infoBoothOuter, anchorZ).
        puesto: {
          dx: GOV_CAPITAL_LAYOUT.infoBoothOuter,
          dz: GOV_CAPITAL_LAYOUT.anchorGap,
          rotY: -Math.PI / 2
        },
        // Máquina de teletransporte: entre la casa y el eje de la puerta.
        teleporter: { dx: -3.6, dz: 6.8, rotY: 0 },
        // Santuario faccional: espejo este de la cabina Argentek.
        santuario: { dx: 3.6, dz: 6.8, rotY: 0 }
      },
      // Casa faccional: oeste de la plaza, visible al acercarse desde el sur.
      // Más cerca que -14 para no quedar “fuera de cámara” en el approach.
      house: { x: doorX - 10, z: doorZ + 4.5, rotY: 0 },
      // Cabina de informes: ancla espacial = mástil (layout.anchor), NO la fila hub de puerta.
      // Desde el mástil mirando oeste: cabina en línea recta, fachada al este (rotY +π/2).
      // Más afuera que el pad de baldosas (±5 m) — gap tipo mercado vs plaza.
      infoBooth: {
        x: doorX - GOV_CAPITAL_LAYOUT.infoBoothOuter,
        z: anchorZ,
        rotY: Math.PI / 2
      },
      anchor: { x: doorX, z: anchorZ }
    };
  }

  /**
   * Coloca el edificio + collider + portal invisible solo en el hueco de puerta.
   * @param {{variant?:string, x:number, z:number, rotY?:number, doorTo?:string, factionBand?:string, invisiblePortal?:boolean}} opts
   */
  function placeGovBuilding(opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return null;
    var variant = opts.variant || 'middle';
    var lookId = (typeof lookIdForGovVariant === 'function')
      ? lookIdForGovVariant(variant)
      : 'gov_building';
    var mesh = null;
    // LOOK: siempre createGovBuilding (lod:false — sin billboard far).
    try {
      if (typeof meshNearFromLook === 'function' && typeof lookHas === 'function' && lookHas(lookId)) {
        mesh = meshNearFromLook(lookId);
      } else if (typeof meshGovNearFromLook === 'function') {
        mesh = meshGovNearFromLook(lookId);
      }
    } catch (eLookGov) { mesh = null; }
    if (!mesh) mesh = createGovBuilding(variant);

    // Propagar contrato door/footprint desde near → root LOD.
    var srcMeta = (mesh.userData && mesh.userData.near) ? mesh.userData.near : mesh;
    if (srcMeta && srcMeta.userData) {
      if (srcMeta.userData.doorAnchor) mesh.userData.doorAnchor = srcMeta.userData.doorAnchor;
      if (srcMeta.userData.doorMesh) mesh.userData.doorMesh = srcMeta.userData.doorMesh;
      if (srcMeta.userData.footprint) mesh.userData.footprint = srcMeta.userData.footprint;
      if (srcMeta.userData.variant) mesh.userData.variant = srcMeta.userData.variant;
      if (srcMeta.userData.label) mesh.userData.label = srcMeta.userData.label;
      if (srcMeta.userData.role) mesh.userData.role = srcMeta.userData.role;
    }
    mesh.userData.kind = 'govBuilding';
    mesh.userData.identityId = 'gov_building';
    mesh.userData.variant = mesh.userData.variant || variant;
    mesh.userData.lookId = lookId;

    var x = opts.x || 0;
    var z = opts.z || 0;
    var rotY = opts.rotY || 0;
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    mesh.updateMatrixWorld(true);
    mesh.isStatic = true;
    mesh.userData.solid = true;

    // Collider cuerpo + escalones (estilo casa): no dejar caminar “adentro” del mesh.
    // Deja un hueco fino en la puerta para el portal. visible=true + opacity 0
    // (resolveCollisions saltea !obj.visible).
    var fp = mesh.userData.footprint || { w: 16, d: 10, h: 10, front: 2.55 };
    var front = typeof fp.front === 'number' ? fp.front : 2.55;
    var hit = mesh.userData.collideMesh || null;
    if (!hit) {
      var hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0xff00ff
      });
      // Profundidad = cuerpo + ~70% de escalones; shift +Z hacia la fachada.
      var colD = (fp.d || 10) + front * 0.7;
      var colZ = front * 0.32;
      hit = new THREE.Mesh(
        new THREE.BoxGeometry((fp.w || 16) * 0.96, (fp.h || 10) * 0.9, colD),
        hitMat
      );
      hit.position.set(0, (fp.h || 10) * 0.45, colZ);
      hit.name = 'GovBuildingCollider';
      hit.visible = true;
      hit.userData.solid = true;
      hit.userData.govCollider = true;
      hit.userData.lookCollider = true;
      hit.isStatic = true;
      mesh.add(hit);
      mesh.userData.collideMesh = hit;
    }
    hit.updateMatrixWorld(true);
    hit.userData.worldBoundingBox = new THREE.Box3().setFromObject(hit);
    hit.userData.solid = true;
    hit.userData.govCollider = true;
    hit.userData.lookCollider = true;
    hit.isStatic = true;
    mesh.userData.worldBoundingBox = new THREE.Box3().setFromObject(hit);

    scene.add(mesh);
    if (typeof collidableObjects !== 'undefined' && collidableObjects) {
      if (collidableObjects.indexOf(hit) === -1) collidableObjects.push(hit);
    }
    if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(mesh);

    // Bandera acento facción (si hay)
    if (opts.factionBand && typeof FACTION_SHIRT !== 'undefined' && FACTION_SHIRT[opts.factionBand] != null) {
      try {
        mesh.traverse(function (o) {
          if (o.isMesh && o.material && o.material.color && o.userData && o.userData.factionFlag) {
            o.material.color.setHex(FACTION_SHIRT[opts.factionBand]);
          }
        });
      } catch (e) {}
    }

    // Portal generoso EN LA PLAZA frente a la puerta (no solo el hueco puntual).
    // visible=true + opacity 0 para raycast/E.
    var doorTo = opts.doorTo != null ? opts.doorTo : 'gov_office';
    var da = mesh.userData.doorAnchor;
    var door = null;
    var invisiblePortal = opts.invisiblePortal !== false;
    if (da && typeof createLockedDoor === 'function' && doorTo) {
      var cfgDoor = GOV_VARIANTS[variant] || GOV_VARIANTS.middle;
      // Adelante de la fachada (~2 m hacia la plaza) + centro a altura torso.
      var local = new THREE.Vector3(
        da.x,
        Math.max(1.35, (cfgDoor.doorH || 3.2) * 0.45),
        da.z + 2.1
      );
      mesh.localToWorld(local);
      door = createLockedDoor(local);
      door.rotation.y = rotY + (da.rotY || 0);
      // Geo base 2×4×0.2 → volumen generoso (~5 m ancho × ~3.2 alto × ~3.5 profundo).
      var sx = Math.max(2.4, (cfgDoor.doorW || 2.6) * 1.9) / 2;
      var sy = Math.max(3.0, (cfgDoor.doorH || 3.2) * 1.05) / 4;
      var sz = 3.5 / 0.2;
      door.scale.set(sx, sy, sz);
      door.updateMatrixWorld(true);
      if (typeof refreshDoorColliderBox === 'function') refreshDoorColliderBox(door);
      // Acotar el túnel: la escala asume hoja 0.2 pero el collideMesh base
      // tiene 1.2 de profundidad → ~21m de collider en la plaza. Mundo real:
      // ancho puerta+1.2, alto puerta, 2m de fondo centrado en el portal.
      if (typeof setPortalColliderSize === 'function') {
        setPortalColliderSize(door, (cfgDoor.doorW || 2.6) + 1.2, cfgDoor.doorH || 3.2, 2.0);
      }
      door.userData.portal = true;
      door.userData.locked = false;
      door.userData.requiredKey = null;
      door.userData.target = { to: doorTo };
      door.userData.targetName = doorTo === 'gov_office' ? 'Oficina' : doorTo;
      door.userData.govBuilding = true;
      door.name = 'GovPortalDoor';
      // Reconversión (2026-12-31): el portal ya NO es una caja invisible
      // sólida en la plaza. Su collideMesh sale de collidableObjects (y
      // queda noCollide por si tryOpenDoor lo re-agrega al cerrar): el grupo
      // portal sigue siendo el destino/viaje (doorRoot), pero el trigger de
      // prompt/E es la hoja visual de la fachada — el jugador camina hasta
      // la puerta y le da E, sin chocar con aire ni ver el prompt de lejos.
      if (door.userData.collideMesh && typeof collidableObjects !== 'undefined' && collidableObjects) {
        var _pci = collidableObjects.indexOf(door.userData.collideMesh);
        if (_pci > -1) collidableObjects.splice(_pci, 1);
        door.userData.collideMesh.userData.noCollide = true;
      }
      var facadeDoor = mesh.userData.doorMesh;
      if (facadeDoor) {
        facadeDoor.userData.isDoor = true;
        facadeDoor.userData.isInteractable = true;
        facadeDoor.isInteractable = true;
        facadeDoor.userData.portal = true;
        facadeDoor.userData.locked = false;
        facadeDoor.userData.target = { to: doorTo };
        facadeDoor.userData.targetName = door.userData.targetName;
        facadeDoor.userData.doorRoot = door;
        facadeDoor.userData.noCollide = true;
        if (typeof collidableObjects !== 'undefined' && collidableObjects &&
            collidableObjects.indexOf(facadeDoor) === -1) {
          collidableObjects.push(facadeDoor);
        }
      }
      if (invisiblePortal) {
        try {
          var hideMats = [];
          if (door.material) hideMats.push(door);
          if (door.userData && door.userData.doorLeaf) hideMats.push(door.userData.doorLeaf);
          door.traverse(function (o) {
            if (o.isMesh && o.material && !(o.userData && o.userData.lookCollider)) hideMats.push(o);
          });
          hideMats.forEach(function (o) {
            if (!o.material) return;
            o.material.transparent = true;
            o.material.opacity = 0;
            o.material.depthWrite = false;
            o.castShadow = false;
            o.receiveShadow = false;
          });
        } catch (eInv) {}
      }
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(door);
      mesh.userData.portalDoor = door;
    }

    if (typeof lvToast === 'function') {
      try {
        lvToast((mesh.userData.label || 'Municipio') + ' · E en la puerta → ' + doorTo);
      } catch (e3) {}
    }
    return mesh;
  }

  /**
   * Showcase LOOK (2–3 props): laterales / atrás del municipio.
   * Nada en fachada (+Z), hub, welcome ni tótem/ancla. Marcados govPlazaShowcase
   * para que clearGovCapitalPlazaClutter no los borre.
   */
  function placeGovCapitalPlazaExtras(opts) {
    opts = opts || {};
    if (typeof placeLookProp !== 'function') return [];
    var layout = opts.layout ||
      ((typeof getGovCapitalLayout === 'function') ? getGovCapitalLayout() : null);
    if (!layout || !layout.building) return [];
    try {
      if (typeof scene !== 'undefined' && scene) {
        var already = false;
        scene.traverse(function (o) {
          if (already) return;
          if (o && o.userData && o.userData.govPlazaShowcase) already = true;
        });
        if (already) return [];
      }
    } catch (eDup) {}
    var bx = layout.building.x;
    var bz = layout.building.z;
    // Cuerpo ~W16×D10; frente +Z (puerta/plaza). Atrás = −Z.
    var sideX = 12.0;
    var midZ = bz - 1.0;
    var backZ = bz - 9.0;
    var placed = [];
    function put(id, x, z, extra) {
      try {
        var m = placeLookProp(id, x, z, Object.assign({
          collide: true,
          lod: false
        }, extra || {}));
        if (m) {
          m.userData.govPlazaShowcase = true;
          m.userData.govPlaza = true;
          placed.push(m);
        }
      } catch (e) {}
    }
    // 3 props: 2 laterales (fuera del vano) + 1 atrás (fuera del path sur→puerta→tótem)
    put('decor:rock', bx - sideX, midZ, { rotY: 0.35 });
    put('tutorial_crate', bx + sideX - 0.3, midZ + 0.8, { rotY: -0.4 });
    put('decor:tree', bx - 4.5, backZ, {});
    try {
      console.warn('[gov] plaza showcase LOOK', placed.length, {
        sideX: sideX, midZ: midZ, backZ: backZ
      });
    } catch (eLog) {}
    return placed;
  }

  /** Radio único plaza+ancla: edificio, puerta, hub, tótem y salida de NPCs. */
  var GOV_CAPITAL_KEEP_OUT_R = 28;

  function getGovCapitalKeepOut(layout) {
    layout = layout || getGovCapitalLayout();
    var bx = (layout && layout.building && typeof layout.building.x === 'number') ? layout.building.x : 0;
    var bz = (layout && layout.building && typeof layout.building.z === 'number') ? layout.building.z : -4;
    var ax = (layout && layout.anchor && typeof layout.anchor.x === 'number') ? layout.anchor.x : bx;
    var az = (layout && layout.anchor && typeof layout.anchor.z === 'number') ? layout.anchor.z : (bz + 22);
    return {
      x: (bx + ax) * 0.5,
      z: (bz + az) * 0.5,
      radius: GOV_CAPITAL_KEEP_OUT_R
    };
  }

  function pointInGovCapitalKeepOut(x, z, keep) {
    keep = keep || getGovCapitalKeepOut();
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    return Math.hypot(x - keep.x, z - keep.z) < keep.radius;
  }

  /** Solo capitales reales (place/quadrant), no cualquier tile de facción. */
  function isGovCapitalKeepOutActive() {
    try {
      if (typeof isGovCapitalSession === 'function' && isGovCapitalSession()) return true;
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current &&
          String(LEVEL.current).indexOf('cuadrante-') === 0) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  function _govClutterProtected(obj) {
    if (!obj) return true;
    // Subir por padres: el scrub no debe vaciar hijos de casa/mercado/gov.
    var node = obj;
    var hops = 0;
    while (node && hops < 12) {
      var ud = node.userData || {};
      if (ud.strategicResource) return true;
      if (ud.govPlazaShowcase || ud.govCapitalDecor || ud.govCapitalFloor || ud.isFloorPatch) return true;
      if (ud.urbanMarket || ud.kind === 'urbanMarket') return true;
      if (ud.urbanHouse || ud.kind === 'urbanHouse') return true;
      if (ud.urbanInfoBooth || ud.kind === 'urbanInfoBooth') return true;
      if (ud.kind === 'govBuilding' || ud.govBuilding || ud.govCollider || ud.govPlaza === false) return true;
      if (ud.portal || node.isDoor || ud.isDoor) return true;
      if (ud.isTotem || ud.kind === 'totem' || ud.totem) return true;
      if (ud.isCartel || ud.kind === 'cartel' || ud.cartel) return true;
      if (ud.factionAnchor || ud.kind === 'factionAnchor' || ud.isFactionAnchor) return true;
      if (ud.capitalHub || ud.hubSlot || ud.dialogProp || ud.isDialogProp || ud.hubNpc) return true;
      if (ud.kind === 'workbench' || ud.isWorkbench) return true;
      if (ud.kind === 'chest' || ud.isChest || ud.kind === 'dispenser' || ud.isDispenser) return true;
      if (ud.kind === 'npc' || ud.isNpc) return true;
      if (node.name && /^(Gov|FactionAnchor|Portal|Totem|Cartel|Hub|house_|market_)/i.test(String(node.name))) return true;
      node = node.parent;
      hops++;
    }
    return false;
  }

  function _govScrubClutterObject(obj) {
    if (!obj || _govClutterProtected(obj)) return false;
    try {
      obj.isHarvested = true;
      obj.visible = false;
    } catch (eH) {}
    try {
      if (obj.parent) obj.parent.remove(obj);
    } catch (eP) {}
    try {
      if (typeof scene !== 'undefined' && scene) scene.remove(obj);
    } catch (eS) {}
    function pull(arr, o) {
      if (!arr || !o) return;
      var i = arr.indexOf(o);
      if (i > -1) arr.splice(i, 1);
    }
    try {
      if (typeof collidableObjects !== 'undefined') {
        pull(collidableObjects, obj);
        if (obj.userData && obj.userData.collideMesh) pull(collidableObjects, obj.userData.collideMesh);
      }
    } catch (eC) {}
    try { if (typeof resourceNodes !== 'undefined') pull(resourceNodes, obj); } catch (eR) {}
    try { if (typeof worldItems !== 'undefined') pull(worldItems, obj); } catch (eW) {}
    try { if (typeof roomObjects !== 'undefined') pull(roomObjects, obj); } catch (eRo) {}
    return true;
  }

  function _govIsNaturalClutterId(id) {
    id = String(id || '');
    return /^(decor:tree|decor:rock|decor:mushroom|decor:house|tutorial_crate|node:|branch|pebble|scrap)$/.test(id) ||
      /^node:/.test(id);
  }

  function _govIsNaturalLooseKey(key) {
    return /^(branch|pebble|scrap|food|toxin|bandage|pistolAmmo|pistol_ammo)$/.test(String(key || ''));
  }

  /**
   * Saca nodos / loose / decor natural.
   * opts.wholeMap — todo el nivel (capital urbana).
   * Sin wholeMap — solo plaza+ancla (keep-out) para no trabar NPCs del tótem.
   */
  function clearGovCapitalPlazaClutter(opts) {
    opts = opts || {};
    var wholeMap = !!opts.wholeMap;
    var keep = wholeMap ? null : (opts.keepOut || getGovCapitalKeepOut(opts.layout));
    var removed = 0;
    var _wp = null;

    function inZone(obj) {
      if (wholeMap) return !!obj;
      if (!obj) return false;
      try {
        if (typeof THREE !== 'undefined' && obj.getWorldPosition) {
          if (!_wp) _wp = new THREE.Vector3();
          obj.getWorldPosition(_wp);
          return pointInGovCapitalKeepOut(_wp.x, _wp.z, keep);
        }
        if (obj.position) return pointInGovCapitalKeepOut(obj.position.x, obj.position.z, keep);
      } catch (e) {}
      return false;
    }

    if (typeof resourceNodes !== 'undefined' && resourceNodes) {
      resourceNodes.slice().forEach(function (n) {
        if (inZone(n) && _govScrubClutterObject(n)) removed++;
      });
    }
    if (typeof worldItems !== 'undefined' && worldItems) {
      worldItems.slice().forEach(function (it) {
        if (!inZone(it)) return;
        var key = (it.userData && (it.userData.itemKey || it.userData.lookId)) || it.name || '';
        var clutterPickup = !!(it.isPickupable || it.isCollectible ||
          (it.userData && (it.userData.autoResource || it.userData.autoLoose)) ||
          _govIsNaturalLooseKey(key));
        if (clutterPickup && _govScrubClutterObject(it)) removed++;
      });
    }
    if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined') {
      var doomed = [];
      scene.traverse(function (o) {
        if (!o || !o.isObject3D) return;
        if (_govClutterProtected(o)) return;
        if (!inZone(o)) return;
        var ud = o.userData || {};
        var id = ud.lookId || ud.identityId || '';
        // wholeMap: solo naturales/harvest (no decor showcase protegido arriba).
        var clutter = !!(o.isResourceNode || ud.autoResource || ud.autoLoose ||
          (wholeMap
            ? (/^node:/.test(id) || _govIsNaturalLooseKey(id) || _govIsNaturalLooseKey(o.name))
            : (_govIsNaturalClutterId(id) || (ud.solid && _govIsNaturalClutterId(ud.lookId || ud.identityId || o.name)))));
        if (!clutter) return;
        doomed.push(o);
      });
      doomed.forEach(function (o) {
        var p = o.parent;
        while (p) {
          if (doomed.indexOf(p) !== -1) return;
          p = p.parent;
        }
        if (_govScrubClutterObject(o)) removed++;
      });
    }
    try {
      console.warn(wholeMap ? '[gov] capital natural scrub' : '[gov] plaza clutter cleared', {
        removed: removed,
        wholeMap: wholeMap,
        keep: keep
      });
    } catch (eLog) {}
    return removed;
  }

  /** Capital urbana: limpia nodos/loose en todo el footprint. */
  function clearGovCapitalNaturalResources(opts) {
    opts = opts || {};
    opts.wholeMap = true;
    return clearGovCapitalPlazaClutter(opts);
  }

  /**
   * Spawnea el gov de la capital (layout casi-centro, fachada al sur / spawn casa).
   */
  function placeGovBuildingForCapital(factionKeyOrPlace) {
    var variant = null;
    var band = null;
    if (typeof govBuildingVariantForFaction === 'function') {
      variant = govBuildingVariantForFaction(factionKeyOrPlace);
    }
    if (!variant && typeof govBuildingVariantForPlace === 'function') {
      variant = govBuildingVariantForPlace(factionKeyOrPlace);
    }
    if (!variant) variant = 'middle';

    var FACTION_TO_BAND = {
      peronia: 'red', chetoslovakia: 'blue', franjaDegrassa: 'yellow',
      red: 'red', blue: 'blue', yellow: 'yellow'
    };
    band = FACTION_TO_BAND[String(factionKeyOrPlace || '').toLowerCase()] || null;

    var layout = getGovCapitalLayout();
    var mesh = placeGovBuilding({
      variant: variant,
      x: layout.building.x,
      z: layout.building.z,
      rotY: layout.building.rotY,
      doorTo: 'gov_office',
      factionBand: band,
      invisiblePortal: true
    });
    // Primero naturales de todo el sector; después piso plaza + showcase (protegido).
    try { clearGovCapitalNaturalResources({ layout: layout }); } catch (eCl) {}
    try {
      if (typeof placeGovCapitalPlazaFloors === 'function') placeGovCapitalPlazaFloors(layout);
    } catch (eFl) {}
    try { placeGovCapitalPlazaExtras({ layout: layout, factionBand: band }); } catch (ePl) {}
    // Casa: tryPlaceFactionHouseForCurrentCapital (después del scrub de totems/host).
    try {
      console.warn('[gov] capital placed', {
        variant: variant,
        key: factionKeyOrPlace,
        band: band,
        lookId: mesh && mesh.userData && mesh.userData.lookId,
        pos: mesh && mesh.position ? { x: mesh.position.x, z: mesh.position.z } : null,
        layout: layout,
        inScene: !!(mesh && mesh.parent)
      });
    } catch (eLog) {}
    return mesh;
  }

  /**
   * ¿Esta sesión ES la capital de alguna facción?
   * Solo por place canónico alineado al quadrant actual, o por quadrant id.
   * Nunca “tengo facción ⇒ pongo municipio” (eso reincarnaba la capital en cada vecino).
   */
  function isGovCapitalSession(opts) {
    opts = opts || {};
    var place = opts.place || null;
    var qid = opts.quadrantId || null;
    try {
      var q = new URLSearchParams(window.location.search);
      if (!place) place = q.get('place');
      if (!qid) qid = q.get('quadrant');
    } catch (e) {}
    try {
      if (!qid && typeof window !== 'undefined') qid = window.__lagrietaQuadrantId || null;
      var info = window.__lagrietaQuadrantInfo;
      if (info) {
        if (!qid && info.quadrantId) qid = info.quadrantId;
        // place del info solo si el info es del mismo quadrant (anti-stale post-travel)
        if (!place && info.placeId && (!qid || !info.quadrantId || info.quadrantId === qid)) {
          place = info.placeId;
        }
      }
    } catch (e2) {}

    var caps = null;
    try {
      caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
    } catch (e3) { caps = null; }

    if (qid && caps) {
      var keys = Object.keys(caps);
      for (var i = 0; i < keys.length; i++) {
        var c = caps[keys[i]];
        if (c && c.quadrant === qid) return true;
      }
    }
    if (place && typeof govBuildingVariantForPlace === 'function' && govBuildingVariantForPlace(place)) {
      if (qid && caps) {
        var keys2 = Object.keys(caps);
        for (var j = 0; j < keys2.length; j++) {
          var c2 = caps[keys2[j]];
          if (c2 && c2.place === place) return c2.quadrant === qid;
        }
      }
      // Place capital sin qid conocido (boot raro): permitir.
      if (!qid) return true;
    }
    return false;
  }

  /**
   * Path real de JUGAR/capital: 34-host carga mundo-1 + __lagrietaQuadrantMode.
   * Solo spawnea si el cuadrante/place actual ES capital — no por facción sola.
   */
  function tryPlaceGovBuildingForCurrentCapital(opts) {
    opts = opts || {};
    if (typeof placeGovBuildingForCapital !== 'function') {
      console.warn('[gov] placeGovBuildingForCapital missing — ¿cargó 36-gov-building.js?');
      return null;
    }
    var place = opts.place || null;
    var faction = opts.faction || null;
    var qid = opts.quadrantId || null;
    try {
      var q = new URLSearchParams(window.location.search);
      if (!place) place = q.get('place');
      if (!faction) faction = q.get('owner') || q.get('tileOwner') || q.get('devFaction');
      if (!qid) qid = q.get('quadrant');
    } catch (e) {}
    try {
      if (!qid && typeof window !== 'undefined') qid = window.__lagrietaQuadrantId || null;
      var info = window.__lagrietaQuadrantInfo;
      if (info) {
        if (!qid && info.quadrantId) qid = info.quadrantId;
        if (!place && info.placeId && (!qid || !info.quadrantId || info.quadrantId === qid)) {
          place = info.placeId;
        }
        if (!faction && (info.owner || info.tileOwner)) faction = info.owner || info.tileOwner;
      }
    } catch (e2) {}

    if (!isGovCapitalSession({ place: place, quadrantId: qid })) {
      console.warn('[gov] skip — not capital sector', { place: place, qid: qid, faction: faction });
      return null;
    }

    var variant = null;
    if (place && typeof govBuildingVariantForPlace === 'function') {
      variant = govBuildingVariantForPlace(place);
    }
    if (!variant && qid) {
      try {
        var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
        if (caps) {
          Object.keys(caps).forEach(function (k) {
            if (variant) return;
            var c = caps[k];
            if (c && c.quadrant === qid) {
              place = place || c.place;
              faction = faction || k;
              if (typeof govBuildingVariantForPlace === 'function') {
                variant = govBuildingVariantForPlace(c.place);
              }
              if (!variant && typeof govBuildingVariantForFaction === 'function') {
                variant = govBuildingVariantForFaction(k);
              }
            }
          });
        }
      } catch (eCap) {}
    }
    if (!variant) {
      console.warn('[gov] skip — no capital variant', { place: place, faction: faction, qid: qid });
      return null;
    }
    console.warn('[gov] tryPlace', { place: place, faction: faction, variant: variant, qid: qid });
    return placeGovBuildingForCapital(faction || place);
  }

  global.GOV_VARIANTS = GOV_VARIANTS;
  global.GOV_CAPITAL_LAYOUT = GOV_CAPITAL_LAYOUT;
  global.getGovCapitalLayout = getGovCapitalLayout;
  global.createGovBuilding = createGovBuilding;
  global.placeGovBuilding = placeGovBuilding;
  global.placeGovBuildingForCapital = placeGovBuildingForCapital;
  global.tryPlaceGovBuildingForCurrentCapital = tryPlaceGovBuildingForCurrentCapital;
  global.isGovCapitalSession = isGovCapitalSession;
  global.placeGovCapitalPlazaExtras = placeGovCapitalPlazaExtras;
  global.GOV_CAPITAL_KEEP_OUT_R = GOV_CAPITAL_KEEP_OUT_R;
  global.getGovCapitalKeepOut = getGovCapitalKeepOut;
  global.pointInGovCapitalKeepOut = pointInGovCapitalKeepOut;
  global.isGovCapitalKeepOutActive = isGovCapitalKeepOutActive;
  global.clearGovCapitalPlazaClutter = clearGovCapitalPlazaClutter;
  global.clearGovCapitalNaturalResources = clearGovCapitalNaturalResources;
})(typeof window !== 'undefined' ? window : this);

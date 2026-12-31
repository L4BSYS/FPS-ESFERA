// js/world/sanctuary-building.js — santuario faccional de capital (mismo
// tamaño que la cabina Argentek): nicho + estatua + altar según la facción.
//  - Peronia: Efita — flores rojas, velas y marco luminoso.
//  - Chetoslovaquia: Jebús — blanco/azul, vidrio y halo LED frío.
//  - Franja Degrassa: el Guachito — cintas rojas, banda celeste y altar pobre.
// LOAD: campaign phase, con teleporter-building.

(function (global) {
  'use strict';

  var SANCTUARY_SPECS = {
    peronia: {
      variant: 'peronia', factionKey: 'peronia',
      saint: 'Efita', label: 'Santuario de Efita · Conurbano',
      lookId: 'urban:sanctuary_peronia',
      robe: 'faction-red-world', robeDark: 'accent-red', trim: 'paper-cream', glow: 'claim-amber'
    },
    chetos: {
      variant: 'chetos', factionKey: 'chetoslovakia',
      saint: 'Jebús', label: 'Santuario de Jebús · Cheto Hills',
      lookId: 'urban:sanctuary_chetos',
      robe: 'paper-white', robeDark: 'struct-neutral', trim: 'faction-blue-world', glow: 'faction-blue-world'
    },
    franja: {
      variant: 'franja', factionKey: 'franjaDegrassa',
      saint: 'El Guachito', label: 'Santuario del Guachito · Villa Esperanza',
      lookId: 'urban:sanctuary_franja',
      robe: 'faction-red-world', robeDark: 'wood-prop', trim: 'faction-yellow-world', glow: 'claim-amber'
    }
  };

  function tokenHex(token, fallback) {
    if (typeof identityColor === 'function') {
      var c = identityColor(token, null);
      if (c != null) return c;
    }
    return fallback != null ? fallback : 0x888888;
  }
  function mat(token, rough, extra) {
    extra = extra || {};
    if (typeof materialCloneFromToken === 'function') {
      return materialCloneFromToken(token, {
        flatShading: true, roughness: rough,
        emissive: extra.emissive != null ? extra.emissive : undefined,
        emissiveIntensity: extra.emissiveIntensity
      });
    }
    return new THREE.MeshStandardMaterial({
      color: tokenHex(token, 0x888888), roughness: rough != null ? rough : 0.85, flatShading: true
    });
  }
  function box(parent, w, h, d, x, y, z, material, rz) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    if (rz) m.rotation.z = rz;
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  function labelTexture(text, bg, fg) {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 56;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 56);
    ctx.strokeStyle = fg; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 248, 48);
    ctx.fillStyle = fg;
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 30);
    var tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function createSanctuary(variantKey) {
    var spec = SANCTUARY_SPECS[variantKey];
    if (!spec) return null;
    var g = new THREE.Group();
    g.name = 'sanctuary_' + variantKey;
    g.userData = {
      kind: 'urbanSanctuary',
      urbanSanctuary: true,
      variant: spec.variant,
      factionKey: spec.factionKey,
      saint: spec.saint,
      label: spec.label,
      lookId: spec.lookId,
      identityId: spec.lookId,
      footprint: { w: 2.6, d: 2.2, h: 3.0, front: '+z' },
      interactAnchor: { x: 0, y: 1.3, z: 1.35, rotY: 0 },
      dialogId: null
    };
    var robeMat = mat(spec.robe, 0.8);
    var robeDarkMat = mat(spec.robeDark, 0.88);
    var trimMat = mat(spec.trim, 0.75);
    var stoneMat = mat('res-stone', 0.92);
    var stoneDarkMat = mat('metal-prop', 0.7);
    var glowMat = mat(spec.glow, 0.5, {
      emissive: tokenHex(spec.glow, 0xffaa33),
      emissiveIntensity: variantKey === 'chetos' ? 0.9 : 0.55
    });
    var candleMat = mat('paper-cream', 0.6, { emissive: 0xff9a33, emissiveIntensity: 0.8 });
    var skinMat = mat('skin', 0.85);

    // Base y fondo del nicho.
    box(g, 2.4, 0.18, 2.0, 0, 0.09, 0, stoneDarkMat);
    box(g, 2.2, 2.7, 0.35, 0, 1.5, -0.72, robeDarkMat);
    box(g, 2.3, 0.22, 0.5, 0, 2.9, -0.7, trimMat);
    box(g, 0.28, 2.5, 0.3, -1.06, 1.42, -0.55, stoneMat);
    box(g, 0.28, 2.5, 0.3, 1.06, 1.42, -0.55, stoneMat);
    box(g, 0.28, 0.35, 0.36, -1.06, 2.75, -0.55, trimMat);
    box(g, 0.28, 0.35, 0.36, 1.06, 2.75, -0.55, trimMat);

    // Estatua: manto cónico, cabeza, halo y brazos.
    var robe = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 1.5, 10), robeMat);
    robe.position.set(0, 1.15, -0.45);
    g.add(robe);
    box(g, 0.5, 0.55, 0.3, 0, 1.95, -0.38, robeMat);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), skinMat);
    head.position.set(0, 2.38, -0.42);
    g.add(head);
    var halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 18), glowMat);
    halo.position.set(0, 2.52, -0.52);
    g.add(halo);
    box(g, 0.14, 0.62, 0.14, -0.42, 1.85, -0.3, robeMat, 0.5);
    box(g, 0.14, 0.62, 0.14, 0.42, 1.85, -0.3, robeMat, -0.5);
    box(g, 0.16, 0.16, 0.16, -0.24, 2.05, -0.2, skinMat);
    box(g, 0.16, 0.16, 0.16, 0.24, 2.05, -0.2, skinMat);

    // Altar con ofrendas y velas.
    box(g, 1.7, 0.55, 0.6, 0, 0.46, 0.35, trimMat);
    box(g, 1.85, 0.12, 0.72, 0, 0.8, 0.35, stoneDarkMat);
    [-0.62, -0.2, 0.2, 0.62].forEach(function (cx, i) {
      box(g, 0.07, 0.22 + (i % 2) * 0.08, 0.07, cx, 0.97, 0.5, candleMat);
    });
    box(g, 0.34, 0.2, 0.3, -0.35, 0.96, 0.28, robeMat);
    box(g, 0.3, 0.16, 0.26, 0.38, 0.94, 0.3, stoneMat);

    // Cartel superior con el nombre del santo.
    var bg = variantKey === 'chetos' ? '#2d6fd6' : (variantKey === 'franja' ? '#d8b428' : '#c42b2b');
    var fg = variantKey === 'franja' ? '#1c1a14' : '#f4efe4';
    var labMat = mat('paper-sign', 0.7);
    labMat.map = labelTexture(spec.saint.toUpperCase(), bg, fg);
    labMat.needsUpdate = true;
    box(g, 1.7, 0.38, 0.08, 0, 2.95, -0.42, labMat);

    if (variantKey === 'peronia') {
      // Flores rojas y marco de retrato luminoso tras la estatua.
      box(g, 1.3, 1.7, 0.06, 0, 1.75, -0.56, glowMat);
      [-0.7, 0.7].forEach(function (sx) {
        box(g, 0.3, 0.24, 0.3, sx, 0.3, 0.75, robeMat);
        box(g, 0.2, 0.18, 0.2, sx, 0.52, 0.75, candleMat);
      });
    } else if (variantKey === 'chetos') {
      // Cruz LED y vidrio corporativo.
      box(g, 0.12, 0.9, 0.08, 0, 2.35, -0.6, glowMat);
      box(g, 0.62, 0.12, 0.08, 0, 2.5, -0.6, glowMat);
      box(g, 0.06, 1.5, 0.05, -1.22, 1.5, -0.3, glowMat);
      box(g, 0.06, 1.5, 0.05, 1.22, 1.5, -0.3, glowMat);
    } else {
      // Cintas del Guachito: roja colgando a un lado, celeste al otro.
      var redMat = mat('accent-red', 0.85);
      var skyMat = mat('faction-blue-world', 0.85);
      box(g, 0.18, 1.6, 0.05, -1.22, 1.9, -0.35, redMat, 0.08);
      box(g, 0.18, 1.3, 0.05, 1.22, 2.05, -0.35, skyMat, -0.06);
      box(g, 0.5, 0.12, 0.1, 0, 3.12, -0.55, redMat);
      box(g, 0.12, 0.5, 0.1, 0, 2.92, -0.55, redMat);
    }
    return g;
  }

  function sanctuaryVariantForFaction(factionKey) {
    var k = String(factionKey || '');
    try {
      if (typeof LaGrietaFactions !== 'undefined' && LaGrietaFactions.normalize) {
        k = LaGrietaFactions.normalize(k) || k;
      }
    } catch (e) {}
    if (k === 'franjaDegrassa' || k === 'franja' || k === 'yellow') return 'franja';
    if (k === 'peronia' || k === 'red') return 'peronia';
    if (k === 'chetoslovakia' || k === 'chetos' || k === 'blue') return 'chetos';
    return null;
  }

  function placeSanctuary(opts) {
    opts = opts || {};
    var variant = opts.variant || sanctuaryVariantForFaction(opts.faction || opts.factionKey);
    if (!variant) return null;
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var g = createSanctuary(variant);
    if (!g) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    g.position.set(x, 0, z);
    g.rotation.y = typeof opts.rotY === 'number' ? opts.rotY : 0;
    if (opts.dialogId) g.userData.dialogId = opts.dialogId;
    var fp = g.userData.footprint;
    var col = new THREE.Mesh(
      new THREE.BoxGeometry(fp.w, fp.h, fp.d),
      new THREE.MeshBasicMaterial({ visible: true, transparent: true, opacity: 0, depthWrite: false })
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
    } catch (e) {}
    try {
      if (typeof collidableObjects !== 'undefined' && collidableObjects) collidableObjects.push(col);
    } catch (e) {}
    try {
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(g);
    } catch (e) {}
    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
        FPSAI.pois.attachWorldProp(g, { kind: 'sanctuary', factionKey: g.userData.factionKey });
      }
    } catch (e) {}
    return g;
  }

  global.SANCTUARY_SPECS = SANCTUARY_SPECS;
  global.createSanctuary = createSanctuary;
  global.placeSanctuary = placeSanctuary;
  global.sanctuaryVariantForFaction = sanctuaryVariantForFaction;
})(typeof window !== 'undefined' ? window : this);

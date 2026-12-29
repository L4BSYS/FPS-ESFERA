// js/assets/plaza-portraits.js — retratos pixel 48×48 de plaza:
//  - LaGrietaMachinePortraits: cabina Argentek (peronia|chetos|franja × neutral|amable|hartado)
//  - LaGrietaVendorPortraits: mercaderes de puesto (peronia|chetos|franja × neutral|amable|hartado)
// LOAD: campaign phase, after tutor-portraits.js (speaker machine/vendor del diálogo hablar).
(function (global) {
  'use strict';

  var MOODS = ['neutral', 'amable', 'hartado'];
  var MACHINE_VARIANTS = ['peronia', 'chetos', 'franja'];
  var VENDOR_IDS = ['peronia', 'chetos', 'franja'];

  var MACHINE_PALETTES = {
    peronia: {
      body: '#7a3b2a', bodyDark: '#4e2419', trim: '#e6dcc2', accent: '#c42b2b',
      screen: '#1a1512', glow: '#ffc46a', glowDim: '#b07a36', led: '#8e2418', patch: '#d8c398'
    },
    chetos: {
      body: '#e8eef6', bodyDark: '#9aa9bd', trim: '#2d6fd6', accent: '#7ac4ff',
      screen: '#0d1f38', glow: '#8ae4ff', glowDim: '#3a7fa8', led: '#2d6fd6', patch: '#f4efe4'
    },
    franja: {
      body: '#6f6a58', bodyDark: '#454238', trim: '#d8b428', accent: '#c88a28',
      screen: '#1b1710', glow: '#ffd06a', glowDim: '#9a7a2e', led: '#8c7218', patch: '#8d8f91'
    }
  };

  function logicalCanvas(scale) {
    var s = Math.max(1, (scale | 0) || 5);
    var canvas = document.createElement('canvas');
    canvas.width = 48 * s;
    canvas.height = 48 * s;
    var ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
    return { canvas: canvas, ctx: ctx, s: s };
  }

  function px(ctx, s, x, y, w, h, color) {
    if (!ctx || !color) return;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x) * s, Math.round(y) * s, Math.round(w) * s, Math.round(h) * s);
  }

  function normalizeMood(mood) {
    var m = String(mood || 'neutral').toLowerCase();
    return MOODS.indexOf(m) >= 0 ? m : 'neutral';
  }

  function machinePalette(variant) {
    return MACHINE_PALETTES[variant] || MACHINE_PALETTES.peronia;
  }

  // —— Rostro de máquina ——
  function drawMachineMood(ctx, s, p, mood) {
    // Ojos en la pantalla (coordenadas lógicas 48×48, pantalla 13..35 x 10..31).
    if (mood === 'amable') {
      // Ojos contentos (arcos escalonados).
      [[17, 17], [29, 17]].forEach(function (e) {
        px(ctx, s, e[0] - 1, e[1] + 1, 5, 1, p.glow);
        px(ctx, s, e[0], e[1], 3, 1, p.glow);
        px(ctx, s, e[0] - 2, e[1] + 2, 2, 1, p.glowDim);
        px(ctx, s, e[0] + 3, e[1] + 2, 2, 1, p.glowDim);
      });
      // Sonrisa escalonada.
      px(ctx, s, 19, 25, 10, 1, p.glow);
      px(ctx, s, 17, 24, 2, 1, p.glow);
      px(ctx, s, 29, 24, 2, 1, p.glow);
      px(ctx, s, 20, 26, 8, 1, p.glowDim);
    } else if (mood === 'hartado') {
      // Cejas enojadas y ojos entrecerrados.
      px(ctx, s, 15, 14, 7, 1, p.accent);
      px(ctx, s, 27, 14, 7, 1, p.accent);
      px(ctx, s, 18, 15, 2, 1, p.accent);
      px(ctx, s, 29, 15, 2, 1, p.accent);
      px(ctx, s, 17, 18, 5, 3, p.glow);
      px(ctx, s, 27, 18, 5, 3, p.glow);
      px(ctx, s, 19, 19, 1, 1, p.screen);
      px(ctx, s, 29, 19, 1, 1, p.screen);
      // Boca zigzag / glitch.
      [[18, 25], [20, 26], [22, 25], [24, 26], [26, 25], [28, 26]].forEach(function (b) {
        px(ctx, s, b[0], b[1], 2, 1, p.glow);
      });
      // Chispas de falla.
      px(ctx, s, 34, 12, 1, 2, p.accent);
      px(ctx, s, 35, 15, 1, 1, p.accent);
      px(ctx, s, 12, 22, 1, 2, p.accent);
    } else {
      // Neutral: ojos rectangulares con brillo y boca plana.
      px(ctx, s, 17, 16, 5, 4, p.glow);
      px(ctx, s, 27, 16, 5, 4, p.glow);
      px(ctx, s, 18, 17, 2, 1, p.screen);
      px(ctx, s, 28, 17, 2, 1, p.screen);
      px(ctx, s, 19, 25, 10, 1, p.glowDim);
    }
  }

  function drawMachineScreenDecor(ctx, s, p, variant) {
    if (variant === 'chetos') {
      // Marco LED fino y líneas de interfaz.
      px(ctx, s, 12, 9, 24, 1, p.accent);
      px(ctx, s, 12, 32, 24, 1, p.accent);
      for (var i = 0; i < 3; i++) px(ctx, s, 14 + i * 7, 21, 4, 1, p.glowDim);
    } else if (variant === 'peronia') {
      // Pantalla parcheada: rayas y un bloque de cinta.
      px(ctx, s, 15, 12, 4, 1, p.glowDim);
      px(ctx, s, 29, 28, 5, 1, p.glowDim);
      px(ctx, s, 33, 25, 2, 3, p.patch);
    } else {
      // Pantalla rayada y manchas.
      px(ctx, s, 26, 11, 5, 1, p.glowDim);
      px(ctx, s, 14, 29, 3, 1, p.glowDim);
      px(ctx, s, 18, 13, 1, 2, p.glowDim);
    }
  }

  function drawMachinePortrait(variant, mood) {
    var def = logicalCanvas(5);
    var ctx = def.ctx;
    var s = def.s;
    var p = machinePalette(variant);
    mood = normalizeMood(mood);

    // Antena / baliza.
    px(ctx, s, 23, 1, 2, 5, p.bodyDark);
    px(ctx, s, 21, 0, 6, 2, mood === 'hartado' ? p.accent : p.glow);
    // Carcasa con esquinas escalonadas.
    px(ctx, s, 7, 6, 34, 36, p.bodyDark);
    px(ctx, s, 5, 9, 38, 30, p.body);
    px(ctx, s, 8, 6, 32, 3, p.body);
    px(ctx, s, 8, 39, 32, 3, p.body);
    // Pantalla.
    px(ctx, s, 11, 10, 26, 23, p.screen);
    px(ctx, s, 12, 9, 24, 1, p.bodyDark);
    px(ctx, s, 12, 33, 24, 1, p.bodyDark);
    drawMachineScreenDecor(ctx, s, p, variant);
    drawMachineMood(ctx, s, p, mood);

    // Panel de controles inferior.
    px(ctx, s, 9, 35, 30, 6, p.bodyDark);
    px(ctx, s, 12, 37, 4, 2, mood === 'hartado' && variant === 'peronia' ? p.glowDim : p.glow);
    px(ctx, s, 18, 37, 4, 2, p.accent);
    px(ctx, s, 24, 37, 4, 2, p.led);
    px(ctx, s, 31, 37, 5, 2, p.trim);

    // Toques locales.
    if (variant === 'peronia') {
      // Parche de chapa con cinta y cables.
      px(ctx, s, 36, 12, 5, 9, p.patch);
      px(ctx, s, 35, 12, 1, 3, p.trim);
      px(ctx, s, 38, 9, 1, 4, p.accent);
      px(ctx, s, 4, 18, 2, 10, p.accent);
      px(ctx, s, 3, 26, 2, 4, p.bodyDark);
      px(ctx, s, 30, 20, 3, 1, p.glowDim);
    } else if (variant === 'chetos') {
      // LEDs laterales y detalle cromado.
      px(ctx, s, 4, 10, 1, 28, p.accent);
      px(ctx, s, 43, 10, 1, 28, p.accent);
      px(ctx, s, 8, 42, 6, 2, p.trim);
      px(ctx, s, 34, 42, 6, 2, p.trim);
      px(ctx, s, 15, 3, 18, 1, p.trim);
    } else {
      // Chapa remendada, nylon y tornillos.
      px(ctx, s, 38, 20, 5, 12, p.patch);
      px(ctx, s, 37, 22, 1, 2, p.bodyDark);
      px(ctx, s, 42, 26, 1, 2, p.bodyDark);
      px(ctx, s, 6, 8, 7, 3, p.trim);
      px(ctx, s, 33, 4, 4, 2, p.accent);
      px(ctx, s, 10, 42, 3, 2, p.patch);
      px(ctx, s, 35, 42, 4, 2, p.bodyDark);
    }
    return def.canvas;
  }

  // —— Rostros de mercaderes ——
  var VENDOR_SPECS = {
    peronia: {
      id: 'peronia',
      name: 'Doña Rosa',
      skin: '#d6a682', skinShade: '#b07e5c',
      hair: '#d8d2c4', hairShade: '#9c968a',
      cloth: '#c42b2b', clothDark: '#8e2418', apron: '#e6dcc2',
      hat: '#efe6d2', hatShade: '#c8bca4', eye: '#2a1c14'
    },
    chetos: {
      id: 'chetos',
      name: 'Valeria',
      skin: '#e6b992', skinShade: '#bd8b65',
      hair: '#e8c96a', hairShade: '#b3923c',
      cloth: '#2d6fd6', clothDark: '#1f4c96', apron: '#f4efe4',
      hat: null, hatShade: null, eye: '#1e2a3a'
    },
    franja: {
      id: 'franja',
      name: 'Tito',
      skin: '#c9976e', skinShade: '#9b6c48',
      hair: '#3a2a1c', hairShade: '#241810',
      cloth: '#4a4640', clothDark: '#2c2a26', apron: '#d8b428',
      hat: '#d8b428', hatShade: '#8c7218', eye: '#1c1610'
    }
  };

  function drawVendorFace(ctx, s, v, mood) {
    // Cuello (une el rostro con el torso) y rostro base.
    px(ctx, s, 21, 28, 6, 7, v.skinShade);
    px(ctx, s, 17, 14, 14, 14, v.skin);
    px(ctx, s, 16, 18, 1, 7, v.skin);
    px(ctx, s, 31, 18, 1, 7, v.skin);
    px(ctx, s, 19, 28, 10, 1, v.skinShade);
    // Ojos / cejas / boca según ánimo.
    if (mood === 'amable') {
      px(ctx, s, 19, 20, 3, 1, v.eye);
      px(ctx, s, 26, 20, 3, 1, v.eye);
      px(ctx, s, 20, 19, 1, 1, v.eye);
      px(ctx, s, 27, 19, 1, 1, v.eye);
      px(ctx, s, 22, 25, 4, 1, v.skinShade);
      px(ctx, s, 21, 24, 1, 1, v.skinShade);
      px(ctx, s, 26, 24, 1, 1, v.skinShade);
    } else if (mood === 'hartado') {
      px(ctx, s, 18, 18, 4, 1, v.hairShade);
      px(ctx, s, 26, 18, 4, 1, v.hairShade);
      px(ctx, s, 19, 20, 2, 2, v.eye);
      px(ctx, s, 27, 20, 2, 2, v.eye);
      px(ctx, s, 22, 25, 4, 1, v.skinShade);
      px(ctx, s, 21, 26, 1, 1, v.skinShade);
      px(ctx, s, 26, 26, 1, 1, v.skinShade);
      // Gota de sudor.
      px(ctx, s, 33, 17, 1, 3, '#8ad4ff');
    } else {
      px(ctx, s, 19, 20, 2, 2, v.eye);
      px(ctx, s, 27, 20, 2, 2, v.eye);
      px(ctx, s, 21, 25, 6, 1, v.skinShade);
    }
  }

  function drawVendorPortrait(variant, mood) {
    var v = VENDOR_SPECS[variant] || VENDOR_SPECS.peronia;
    var def = logicalCanvas(5);
    var ctx = def.ctx;
    var s = def.s;
    mood = normalizeMood(mood);

    // Hombros / torso (escote en V simple).
    px(ctx, s, 8, 34, 32, 14, v.cloth);
    px(ctx, s, 6, 38, 4, 10, v.clothDark);
    px(ctx, s, 38, 38, 4, 10, v.clothDark);
    px(ctx, s, 20, 34, 8, 5, v.skin);
    px(ctx, s, 21, 36, 6, 6, v.apron);

    if (variant === 'peronia') {
      // Delantal claro y chal rojo.
      px(ctx, s, 13, 39, 22, 9, v.apron);
      px(ctx, s, 10, 35, 7, 3, v.clothDark);
      px(ctx, s, 31, 35, 7, 3, v.clothDark);
      // Pelo gris y pañuelo.
      px(ctx, s, 13, 12, 22, 5, v.hair);
      px(ctx, s, 12, 15, 3, 10, v.hair);
      px(ctx, s, 33, 15, 3, 10, v.hair);
      px(ctx, s, 12, 7, 24, 7, v.hat);
      px(ctx, s, 10, 12, 28, 2, v.hatShade);
      px(ctx, s, 22, 7, 4, 2, v.cloth);
      px(ctx, s, 15, 9, 1, 4, v.hatShade);
      px(ctx, s, 32, 9, 1, 4, v.hatShade);
      drawVendorFace(ctx, s, v, mood);
    } else if (variant === 'chetos') {
      // Blazer azul, solapa blanca y auricular.
      px(ctx, s, 19, 34, 10, 4, v.apron);
      px(ctx, s, 22, 35, 2, 8, v.clothDark);
      px(ctx, s, 14, 35, 4, 9, v.apron);
      px(ctx, s, 30, 35, 4, 9, v.apron);
      // Pelo rubio prolijo.
      px(ctx, s, 12, 9, 24, 9, v.hair);
      px(ctx, s, 11, 13, 4, 12, v.hair);
      px(ctx, s, 33, 13, 4, 12, v.hair);
      px(ctx, s, 14, 8, 20, 2, v.hairShade);
      px(ctx, s, 22, 6, 4, 3, v.hair);
      // Auricular corporativo.
      px(ctx, s, 35, 17, 2, 5, '#2c3038');
      px(ctx, s, 31, 20, 4, 1, '#2c3038');
      px(ctx, s, 27, 26, 2, 1, '#2c3038');
      drawVendorFace(ctx, s, v, mood);
    } else {
      // Chaleco amarillo, remera oscura y gorra.
      px(ctx, s, 16, 35, 5, 13, v.apron);
      px(ctx, s, 27, 35, 5, 13, v.apron);
      px(ctx, s, 21, 36, 6, 10, v.cloth);
      px(ctx, s, 22, 39, 4, 2, v.apron);
      // Pelo despeinado y gorra con visera.
      px(ctx, s, 12, 12, 5, 10, v.hair);
      px(ctx, s, 31, 12, 5, 10, v.hair);
      px(ctx, s, 13, 8, 22, 6, v.hat);
      px(ctx, s, 10, 13, 28, 2, v.hatShade);
      px(ctx, s, 21, 8, 6, 3, v.hatShade);
      drawVendorFace(ctx, s, v, mood);
    }
    return def.canvas;
  }

  function machineVariantForFaction(factionKey) {
    var k = String(factionKey || '').trim();
    if (!k) return null;
    var low = k.toLowerCase();
    if (low === 'peronia' || low === 'red') return 'peronia';
    if (low === 'chetos' || low === 'chetoslovakia' || low === 'blue') return 'chetos';
    if (low === 'franja' || low === 'franjadegrassa' || low === 'franjaDegrassa'.toLowerCase() || low === 'yellow') return 'franja';
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.normalize) {
        var n = global.LaGrietaFactions.normalize(factionKey);
        if (n) return machineVariantForFaction(n);
      }
    } catch (e) {}
    return null;
  }

  function vendorForFaction(factionKey) {
    return machineVariantForFaction(factionKey);
  }

  function vendorNameFor(variant) {
    var v = VENDOR_SPECS[variant];
    return v ? v.name : null;
  }

  global.LaGrietaMachinePortraits = {
    VARIANTS: MACHINE_VARIANTS,
    MOODS: MOODS,
    variantForFaction: machineVariantForFaction,
    normalizeMood: normalizeMood,
    makePortraitCanvas: function (variant, mood, scale) {
      var v = MACHINE_VARIANTS.indexOf(variant) >= 0 ? variant : machineVariantForFaction(variant);
      if (!v) return null;
      return drawMachinePortrait(v, mood || 'neutral');
    }
  };

  global.LaGrietaVendorPortraits = {
    VENDORS: VENDOR_IDS,
    NAMES: { peronia: VENDOR_SPECS.peronia.name, chetos: VENDOR_SPECS.chetos.name, franja: VENDOR_SPECS.franja.name },
    MOODS: MOODS,
    vendorForFaction: vendorForFaction,
    nameFor: vendorNameFor,
    normalizeMood: normalizeMood,
    makePortraitCanvas: function (vendorId, mood, scale) {
      var v = VENDOR_IDS.indexOf(vendorId) >= 0 ? vendorId : vendorForFaction(vendorId);
      if (!v) return null;
      return drawVendorPortrait(v, mood || 'neutral');
    }
  };

  // Alias corto para retratos de plaza (máquina + mercader).
  global.LaGrietaPlazaPortraits = {
    machine: global.LaGrietaMachinePortraits,
    vendor: global.LaGrietaVendorPortraits
  };
})(typeof window !== 'undefined' ? window : this);

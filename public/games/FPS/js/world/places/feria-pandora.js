// js/world/places/feria-pandora.js — Feria de Pandora: comerciantes.
// Monumento: tres puestos de feria con toldos rayados y cajones.
(function (global) {
  'use strict';

  var CANOPY_COLORS = [0xc53a27, 0x3a7a4a, 0xd8b83a];

  function stall(B, g, x, z, rotY, colorHex) {
    var st = new THREE.Group();
    st.position.set(x, 0, z);
    st.rotation.y = rotY;
    g.add(st);
    var wood = B.mat(0x7a5230, 0.9, 0);
    var dark = B.mat(0x2b241c, 0.9, 0);
    // Mostrador y mercadería amontonada.
    B.box(st, 3.4, 1.0, 1.2, 0, 0, 0.5, wood);
    B.box(st, 0.7, 0.5, 0.7, -1.1, 1.0, 0.5, B.mat(0xc98a3a, 0.9, 0));
    B.box(st, 0.6, 0.4, 0.6, -0.3, 1.0, 0.4, B.mat(0x8a5a8a, 0.9, 0));
    B.box(st, 0.8, 0.45, 0.5, 0.7, 1.0, 0.55, B.mat(0x8a9a5a, 0.9, 0));
    // Cajones al costado.
    B.box(st, 0.8, 0.8, 0.8, 2.1, 0, 0.3, dark);
    B.box(st, 0.7, 0.7, 0.7, 2.05, 0.8, 0.25, wood, 0.3);
    // Postes y toldo rayado inclinado.
    [[-1.6, -0.9], [1.6, -0.9], [-1.6, 1.1], [1.6, 1.1]].forEach(function (p) {
      B.cyl(st, 0.05, 0.05, 2.7, p[0], 0, p[1], dark, 6);
    });
    var canopyMat = B.mat(colorHex, 0.85, 0);
    var canopy = B.box(st, 3.9, 0.1, 2.7, 0, 2.55, 0.1, canopyMat);
    canopy.rotation.z = 0.14;
    B.box(st, 3.9, 0.12, 0.5, 0, 2.62, 1.05, B.mat(0xeee6cf, 0.85, 0));
  }

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    stall(B, g, -6.5, 0, 0.1, CANOPY_COLORS[0]);
    stall(B, g, 0, -1.5, -0.06, CANOPY_COLORS[2]);
    stall(B, g, 6.5, 0, -0.12, CANOPY_COLORS[1]);
    // Cartel alto de la feria.
    var wood = B.mat(0x7a5230, 0.9, 0);
    B.cyl(g, 0.09, 0.11, 4.6, 0, 0, 2.8, wood, 8);
    B.box(g, 3.6, 0.9, 0.12, 0, 4.0, 2.8,
      B.mat(0xd8b83a, 0.6, 0.1, 0xd8b83a, 0.25));
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('feria-pandora', {
      label: 'Feria de Pandora · comerciantes',
      footprint: { w: 15, d: 5, h: 5 },
      mount: mount
    });
  }
})(window);

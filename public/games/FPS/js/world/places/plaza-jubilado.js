// js/world/places/plaza-jubilado.js — Plaza del Jubilado Justiciero: jubilados y pensionados.
// Monumento: estatua del Jubilado sobre pedestal, fuente y bancos de plaza.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var stone = B.mat(0xb9bcbe, 0.9, 0);
    var stoneDark = B.mat(0x8a8d90, 0.9, 0);
    var bronze = B.mat(0x8a6a3a, 0.45, 0.65);
    var water = B.mat(0x3a6a9a, 0.25, 0.1, 0x2a5a8a, 0.3);
    var wood = B.mat(0x7a5230, 0.9, 0);

    // Fuente circular con agua y chorro central.
    B.cyl(g, 3.2, 3.5, 0.55, 0, 0, 0, stoneDark, 18);
    B.cyl(g, 2.8, 2.8, 0.12, 0, 0.45, 0, water, 18);
    B.cyl(g, 0.16, 0.22, 1.1, 0, 0.5, 0, bronze, 8);
    // Pedestal y estatua del Jubilado (brazo alto, bastón).
    B.box(g, 1.4, 1.7, 1.4, 0, 1.6, 0, stone);
    B.box(g, 0.62, 1.7, 0.38, 0, 3.3, 0, bronze);
    B.sphere(g, 0.3, 0, 5.35, 0, bronze, 1);
    B.box(g, 0.16, 1.5, 0.16, 0.55, 4.3, 0.1, bronze, -0.5);
    B.box(g, 0.14, 1.4, 0.14, -0.5, 3.9, 0.15, bronze, 0.25);
    // Bancos de plaza alrededor.
    [[-4.5, 2.5], [4.5, 2.5], [0, 5.5]].forEach(function (p) {
      B.box(g, 2.2, 0.12, 0.55, p[0], 0.45, p[1], wood);
      B.box(g, 2.2, 0.5, 0.1, p[0], 0.75, p[1] + 0.28, wood);
      B.box(g, 0.18, 0.45, 0.5, p[0] - 0.9, 0, p[1], stoneDark);
      B.box(g, 0.18, 0.45, 0.5, p[0] + 0.9, 0, p[1], stoneDark);
    });
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('plaza-jubilado', {
      label: 'Plaza del Jubilado Justiciero · jubilados y pensionados',
      footprint: { w: 11, d: 11, h: 6 },
      mount: mount
    });
  }
})(window);

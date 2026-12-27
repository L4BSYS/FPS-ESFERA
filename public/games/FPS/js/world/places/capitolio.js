// js/world/places/capitolio.js — El Capitolio: poder político y la ley.
// Monumento: templo con columnata, cúpula y alas laterales.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var marble = B.mat(0xe6e0d0, 0.7, 0.05);
    var marbleDark = B.mat(0xcac0aa, 0.8, 0.05);
    var domeMat = B.mat(0x5a7a8a, 0.45, 0.55);
    var gold = B.mat(0xd4af37, 0.35, 0.6, 0xd4af37, 0.4);
    var dark = B.mat(0x23211c, 0.9, 0);

    // Podio escalonado.
    B.box(g, 17, 0.5, 12, 0, 0, 0, marbleDark);
    B.box(g, 15, 0.5, 10.5, 0, 0.5, 0, marble);
    B.box(g, 13, 0.5, 9, 0, 1.0, 0, marbleDark);
    // Cuerpo central y alas.
    B.box(g, 10, 4.2, 7, 0, 1.5, -1, marble);
    B.box(g, 4, 2.8, 6, -8.2, 1.5, -1, marbleDark);
    B.box(g, 4, 2.8, 6, 8.2, 1.5, -1, marbleDark);
    // Columnata frontal (6 columnas).
    for (var i = 0; i < 6; i++) {
      B.cyl(g, 0.28, 0.32, 4.2, -5 + i * 2, 1.5, 3.6, marble, 10);
    }
    // Entablamento y puerta oscura.
    B.box(g, 12.4, 0.8, 8.2, 0, 5.7, -0.4, marble);
    B.box(g, 2.4, 3.4, 0.25, 0, 1.5, 2.65, dark);
    // Cúpula con linterna dorada.
    B.sphere(g, 3.4, 0, 6.4, -1, domeMat, 0.75);
    B.cyl(g, 0.5, 0.65, 1.2, 0, 8.4, -1, marbleDark, 10);
    B.sphere(g, 0.45, 0, 9.9, -1, gold, 1);
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('capitolio', {
      label: 'El Capitolio · poder político y la ley',
      footprint: { w: 18, d: 12, h: 10 },
      mount: mount
    });
  }
})(window);

// js/world/places/cueva-libertino.js — Cueva del Libertino: agrícolas.
// Monumento: boca de cueva entre rocas con surcos de cultivo al frente.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var rock = B.mat(0x7a7264, 1, 0);
    var rockDark = B.mat(0x5c564a, 1, 0);
    var dark = B.mat(0x0c0a08, 1, 0);
    var crop = B.mat(0x5a8a3a, 0.9, 0);
    var crop2 = B.mat(0xd8b83a, 0.9, 0);
    var wood = B.mat(0x7a5230, 0.9, 0);

    // Boca de cueva: dos rocas laterales, dintel y fondo negro.
    B.cone(g, 3.4, 5.5, -3.6, 0, 0, rock, 7);
    B.cone(g, 3.0, 4.6, 3.6, 0, 0.4, rockDark, 7);
    B.box(g, 8.5, 1.6, 2.2, 0, 3.9, 0.6, rock, 0.06);
    B.box(g, 3.4, 3.4, 0.4, 0, 0, 1.7, dark);
    B.box(g, 4.4, 0.5, 2.6, 0, 4.6, 1.2, rockDark);
    // Alambrado rústico y surcos de cultivo.
    for (var i = 0; i < 5; i++) {
      B.cyl(g, 0.05, 0.06, 1.1, -6 + i * 3, 0, 5.2, wood, 6);
    }
    B.box(g, 13, 0.07, 0.07, 0, 0.85, 5.2, wood);
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 5; c++) {
        B.box(g, 0.55, 0.5, 0.55, -5 + c * 2.5, 0, 6.8 + r * 1.6,
          (r + c) % 2 ? crop : crop2);
      }
    }
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('cueva-libertino', {
      label: 'Cueva del Libertino · agrícolas',
      footprint: { w: 14, d: 13, h: 6 },
      mount: mount
    });
  }
})(window);

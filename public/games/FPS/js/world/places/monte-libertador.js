// js/world/places/monte-libertador.js — Monte Libertador: transportistas.
// Monumento: la montaña con torre-mirador y bandera en la cima.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var rock = B.mat(0x8a8478, 1, 0);
    var rockDark = B.mat(0x6e685c, 1, 0);
    var snow = B.mat(0xf2f4f6, 0.9, 0);
    var wood = B.mat(0x7a5230, 0.9, 0);
    var flagMat = B.mat(0xc53a27, 0.7, 0, 0xc53a27, 0.35);

    // Masa montañosa de conos escalonados + falda de rocas.
    B.cone(g, 8.5, 10, -2, 0, -2, rock, 8);
    B.cone(g, 5.5, 7, 5.5, 0, 3, rockDark, 7);
    B.cone(g, 4.5, 5.5, -9, 0, 4, rockDark, 7);
    B.cone(g, 2.6, 3.2, -2, 8.2, -2, snow, 8);
    for (var i = 0; i < 6; i++) {
      var bx = -10 + i * 4;
      B.box(g, 1.4, 0.8, 1.1, bx, 0, 6.5 + (i % 2) * 1.5, rockDark, i * 0.4);
    }
    // Torre mirador en la ladera norte con balcón y bandera.
    B.box(g, 1.8, 5.5, 1.8, 3.4, 4.6, -1, wood);
    B.box(g, 2.8, 0.25, 2.8, 3.4, 10.1, -1, wood);
    B.cyl(g, 0.05, 0.06, 2.6, 3.4, 10.3, -1, B.mat(0x4a4238, 0.6, 0.4), 6);
    B.box(g, 1.5, 0.85, 0.05, 4.05, 11.9, -1, flagMat);
    // Tirolesa-ish: poste bajo con cable simulado (barra fina inclinada).
    B.box(g, 0.18, 0.18, 9, 6.5, 4.2, 4.5, B.mat(0x35383d, 0.5, 0.6), 0.5);
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('monte-libertador', {
      label: 'Monte Libertador · transportistas',
      footprint: { w: 20, d: 18, h: 13 },
      mount: mount
    });
  }
})(window);

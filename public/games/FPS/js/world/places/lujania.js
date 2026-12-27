// js/world/places/lujania.js — Lujania: poder religioso (la Basílica y la Fe).
// Monumento: basílica de piedra con torre-campanario y cruz dorada.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var stone = B.mat(0xd8cfb8, 0.95, 0);
    var stoneDark = B.mat(0xb8ab8e, 0.95, 0);
    var roof = B.mat(0x7a4a3a, 0.85, 0.1);
    var dark = B.mat(0x1c1a16, 0.9, 0);
    var gold = B.mat(0xd4af37, 0.35, 0.6, 0xd4af37, 0.5);
    var glow = B.mat(0xffc98a, 0.5, 0, 0xffb84d, 0.8);

    // Nave principal y techo escalonado.
    B.box(g, 9, 5.5, 13, 0, 0, 0, stone);
    B.box(g, 6, 1.8, 12.4, 0, 5.5, 0, roof);
    B.box(g, 3, 1.2, 11.5, 0, 7.3, 0, roof);
    // Portada y puerta oscura al frente (+Z local).
    B.box(g, 3.4, 4.2, 0.5, 0, 0, 6.55, stoneDark);
    B.box(g, 1.8, 3.2, 0.2, 0, 0, 6.85, dark);
    // Ventana circular luminosa sobre la puerta.
    B.cyl(g, 0.85, 0.85, 0.18, 0, 4.1, 6.8, glow, 18, Math.PI / 2);
    // Torre campanario con chapitel y cruz.
    B.box(g, 3, 11, 3, -5.2, 0, 4.5, stone);
    B.cone(g, 2.3, 3.2, -5.2, 11, 4.5, roof, 4);
    B.box(g, 0.14, 1.7, 0.14, -5.2, 14.1, 4.5, gold);
    B.box(g, 1.0, 0.14, 0.14, -5.2, 14.55, 4.5, gold);
    // Ala lateral baja (capilla).
    B.box(g, 5, 3.4, 7, 6.2, 0, 2.5, stoneDark);
    B.box(g, 5.4, 0.3, 7.4, 6.2, 3.4, 2.5, roof);
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('lujania', {
      label: 'Lujania · grupo religioso',
      footprint: { w: 12, d: 14, h: 12 },
      mount: mount
    });
  }
})(window);

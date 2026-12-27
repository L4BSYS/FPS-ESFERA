// js/world/places/kiosco-figuritas.js — Kiosco de Figuritas: industriales.
// Monumento: galpón industrial con chimeneas y cartel luminoso de figuritas.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var shed = B.mat(0x5a6a7a, 0.55, 0.55);
    var shedDark = B.mat(0x424e5a, 0.6, 0.5);
    var roof = B.mat(0x35383d, 0.6, 0.5);
    var brick = B.mat(0x9a4a38, 0.95, 0);
    var sign = B.mat(0xf2f4f6, 0.5, 0.1, 0x9fd8ff, 0.7);

    // Galpón principal con techo diente de sierra (3 diedros).
    B.box(g, 13, 4.2, 7, 0, 0, 0, shed);
    for (var i = 0; i < 3; i++) {
      var tooth = B.box(g, 3.6, 0.18, 7.2, -4.2 + i * 4.2, 4.9, 0, roof);
      tooth.rotation.z = 0.42;
    }
    // Chimeneas de ladrillo con banda metálica.
    [[-4.5, -1], [3.8, -1.6]].forEach(function (p) {
      B.cyl(g, 0.55, 0.7, 4.6, p[0], 4.2, p[1], brick, 10);
      B.cyl(g, 0.62, 0.62, 0.5, p[0], 8.3, p[1], shedDark, 10);
    });
    // Portón industrial y cartel luminoso "FIGURITAS".
    B.box(g, 4.2, 3.2, 0.2, -2.5, 0, 3.55, shedDark);
    B.box(g, 8.5, 1.1, 0.15, 0, 4.6, 3.58, sign);
    // Ventanales de oficina bajos.
    var win = B.mat(0x3a5a7a, 0.3, 0.3, 0x9fd8ff, 0.5);
    B.box(g, 2.2, 1.1, 0.12, 3.6, 1.4, 3.56, win);
    B.box(g, 2.2, 1.1, 0.12, 3.6, 2.9, 3.56, win);
    // Tambores y cajones de repuestos al costado.
    B.cyl(g, 0.35, 0.35, 0.95, 7.4, 0, 2.5, shedDark, 10);
    B.cyl(g, 0.35, 0.35, 0.95, 8.2, 0, 2.2, B.mat(0xd8b83a, 0.7, 0.3), 10);
    B.box(g, 1.2, 0.9, 1.2, 7.2, 0, 4.2, brick, 0.2);
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('kiosco-figuritas', {
      label: 'Kiosco de Figuritas · industriales',
      footprint: { w: 17, d: 9, h: 9 },
      mount: mount
    });
  }
})(window);

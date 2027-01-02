// js/world/places/bombobanda.js — La Bombobanda: estadio de fútbol y casa
// de los gremios (poder deportivo-sindical). Tribunas en anillo, cancha,
// arcos, reflectores y banderas celeste y blanco.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    var hormigon = B.mat(0xb8b4a8, 0.95, 0);
    var hormigonOsc = B.mat(0x8f8a7c, 0.95, 0);
    var cesped = B.mat(0x3f7a34, 0.95, 0);
    var cespedOsc = B.mat(0x356b2a, 0.95, 0);
    var blanco = B.mat(0xf2f0e8, 0.7, 0.05);
    var celeste = B.mat(0x74acdf, 0.7, 0.05, 0x74acdf, 0.3);
    var amarillo = B.mat(0xd8b428, 0.7, 0.1, 0xd8b428, 0.35);
    var metal = B.mat(0x5c636b, 0.55, 0.5);
    var oscuro = B.mat(0x2b2b26, 0.85, 0.1);

    // --- Cancha (césped con franjas y líneas) ---
    B.box(g, 16, 0.18, 10, 0, -0.05, 0, cesped, 0, { collide: false });
    for (var f = 0; f < 4; f++) {
      B.box(g, 4, 0.05, 10, -6 + f * 4, 0.13, 0, cespedOsc, 0, { collide: false });
    }
    B.box(g, 16, 0.06, 0.3, 0, 0.13, -4.85, blanco, 0, { collide: false });
    B.box(g, 16, 0.06, 0.3, 0, 0.13, 4.85, blanco, 0, { collide: false });
    B.box(g, 0.3, 0.06, 10, 0, 0.13, 0, blanco, 0, { collide: false });
    B.cyl(g, 1.1, 1.1, 0.06, 0, 0.13, 0, blanco, 16, 0, 0, { collide: false });

    // --- Arcos ---
    [-7.4, 7.4].forEach(function (gx) {
      B.box(g, 0.18, 2.2, 0.18, gx, 0, -2.2, blanco);
      B.box(g, 0.18, 2.2, 0.18, gx, 0, 2.2, blanco);
      B.box(g, 0.18, 0.18, 4.6, gx, 2.2, 0, blanco);
    });

    // --- Tribunas en anillo (dos niveles escalonados) ---
    var i, ang, tx, tz, ux, uz;
    var SEG = 14;
    for (i = 0; i < SEG; i++) {
      ang = (i / SEG) * Math.PI * 2;
      ux = Math.cos(ang);
      uz = Math.sin(ang);
      // Nivel bajo
      tx = ux * 11.4;
      tz = uz * 8.2;
      B.box(g, 4.6, 2.2, 1.6, tx, 0, tz, i % 2 ? hormigon : hormigonOsc, -ang + Math.PI / 2);
      // Nivel alto, corrido hacia afuera y arriba
      tx = ux * 13.2;
      tz = uz * 9.6;
      B.box(g, 4.6, 2.0, 1.6, tx, 2.2, tz, i % 2 ? hormigonOsc : hormigon, -ang + Math.PI / 2);
      // Bandera de color alternada en el borde superior
      if (i % 2 === 0) {
        B.box(g, 1.4, 0.5, 0.08, ux * 13.2, 4.2, uz * 9.6,
          i % 4 === 0 ? celeste : amarillo, -ang + Math.PI / 2, { collide: false });
      }
    }

    // --- Acceso principal (frente sur): túnel y cartel ---
    B.box(g, 4.2, 3.4, 1.2, 0, 0, 10.6, hormigonOsc);
    B.box(g, 2.2, 2.4, 0.3, 0, 0, 11.15, oscuro);
    B.box(g, 3.4, 0.9, 0.18, 0, 3.55, 11.2, celeste, 0, { collide: false });
    B.box(g, 3.4, 0.35, 0.2, 0, 3.15, 11.2, blanco, 0, { collide: false });

    // --- Reflectores en las cuatro esquinas ---
    [[-12.5, -9], [12.5, -9], [-12.5, 9], [12.5, 9]].forEach(function (cp) {
      B.cyl(g, 0.09, 0.16, 7.5, cp[0], 0, cp[1], metal, 6);
      B.box(g, 1.5, 0.8, 0.25, cp[0], 7.5, cp[1], oscuro, Math.atan2(-cp[0], -cp[1]));
      B.box(g, 1.3, 0.6, 0.1, cp[0], 7.55, cp[1], amarillo,
        Math.atan2(-cp[0], -cp[1]), { collide: false });
    });

    // --- Banderines de esquina ---
    [[-7.8, -4.9], [7.8, -4.9], [-7.8, 4.9], [7.8, 4.9]].forEach(function (bp) {
      B.cyl(g, 0.03, 0.03, 1.4, bp[0], 0, bp[1], metal, 5, 0, 0, { collide: false });
      B.box(g, 0.5, 0.3, 0.04, bp[0] + 0.25, 1.15, bp[1], amarillo, 0, { collide: false });
    });

    // --- Palco de prensa (frente norte, alto) ---
    B.box(g, 5.5, 1.6, 1.4, 0, 4.4, -9.4, oscuro);
    B.box(g, 5.5, 0.5, 1.6, 0, 6.0, -9.4, hormigonOsc);
    B.box(g, 5.0, 0.9, 0.1, 0, 4.9, -8.65, celeste, 0, { collide: false });

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('bombobanda', {
      label: 'La Bombobanda · estadio de fútbol y casa de los gremios',
      powerGroupId: 'deportivo',
      footprint: { w: 28, d: 22, h: 9 },
      mount: mount
    });
  }
})(window);

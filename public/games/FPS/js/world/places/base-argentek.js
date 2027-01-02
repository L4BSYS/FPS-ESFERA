// js/world/places/base-argentek.js — Base Argentek: la fuerza militar de Argenlandia.
// Hangar con avión de juguete grande, torre de control, domo de radar, mástil
// con bandera, pista, búnkeres y alambrado perimetral. Estética utilitaria
// verde oliva + celeste patrio, burocracia con camuflaje.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    var oliva    = B.mat(0x5a6448, 0.9, 0.1);
    var olivaOsc = B.mat(0x424a36, 0.92, 0.1);
    var hormigon = B.mat(0x9a9a94, 0.95, 0);
    var asfalto  = B.mat(0x3c3f42, 0.98, 0);
    var oscuro   = B.mat(0x1c1e1a, 0.9, 0);
    var celeste  = B.mat(0x74acdf, 0.7, 0.05, 0x74acdf, 0.35);
    var blanco   = B.mat(0xf2f0e8, 0.8, 0);
    var amarillo = B.mat(0xd8b428, 0.7, 0.2, 0xd8b428, 0.4);
    var metal    = B.mat(0x5c636b, 0.55, 0.5);

    // --- Plataforma y pista de aterrizaje (decorativa, sin colisión) ---
    B.box(g, 24, 0.25, 19, 0, -0.12, 0, hormigon, 0, { collide: false });
    B.box(g, 6, 0.08, 16, 7, 0.01, 0, asfalto, 0, { collide: false });
    [-6, -3, 0, 3, 6].forEach(function (z) {
      B.box(g, 0.35, 0.09, 1.6, 7, 0.02, z, blanco, 0, { collide: false });
    });

    // --- Hangar principal (izquierda, portón oscuro al frente) ---
    B.box(g, 9, 4.2, 7, -6.5, 0, -2, oliva);
    B.box(g, 9.6, 0.5, 7.6, -6.5, 4.2, -2, olivaOsc);
    B.box(g, 6.4, 3.0, 0.25, -6.5, 0, 1.6, oscuro);           // portón
    B.box(g, 6.4, 0.3, 0.3, -6.5, 3.0, 1.6, metal);           // dintel
    B.box(g, 1.2, 1.2, 0.2, -9.8, 2.4, -2, oscuro);           // ventana
    B.box(g, 1.2, 1.2, 0.2, -3.2, 2.4, -2, oscuro);

    // Avión utilitario asomando del hangar (fuselaje + ala + cola)
    var avion = B.groupAt({ x: 0, z: 0 });
    avion.position.set(-6.5, 0, 2.8);
    avion.rotation.y = 0;
    g.add(avion);
    var fus = B.cyl(avion, 0.55, 0.65, 4.6, 0, 0.9, 0, metal, 10, Math.PI / 2);
    fus.rotation.x = Math.PI / 2;
    B.box(avion, 5.6, 0.18, 1.1, 0, 1.55, -0.4, olivaOsc);    // ala
    B.box(avion, 0.18, 1.1, 1.0, 0, 1.9, 2.1, olivaOsc);      // estabilizador vertical
    B.box(avion, 2.2, 0.14, 0.8, 0, 1.5, 2.1, olivaOsc);      // estabilizador horizontal
    B.sphere(avion, 0.5, 0, 1.15, -2.2, celeste, 0.9);       // nariz celeste
    B.box(avion, 0.5, 0.3, 1.4, 0, 1.85, -1.2, oscuro);       // cabina
    B.cyl(avion, 0.28, 0.28, 0.18, -0.75, 0.35, -0.6, oscuro, 8, 0, Math.PI / 2);
    B.cyl(avion, 0.28, 0.28, 0.18, 0.75, 0.35, -0.6, oscuro, 8, 0, Math.PI / 2);
    B.cyl(avion, 0.22, 0.22, 0.18, 0, 0.3, 1.6, oscuro, 8, 0, Math.PI / 2);

    // --- Torre de control (derecha) ---
    B.box(g, 2.2, 6.5, 2.2, 6.5, 0, -5.5, hormigon);
    B.box(g, 3.2, 1.6, 3.2, 6.5, 6.5, -5.5, oscuro);          // cabina vidriada
    B.box(g, 3.5, 0.35, 3.5, 6.5, 8.1, -5.5, olivaOsc);       // techo
    B.cyl(g, 0.05, 0.07, 2.4, 6.5, 8.45, -5.5, metal, 6);     // antena
    B.sphere(g, 0.16, 6.5, 10.6, -5.5, amarillo, 1);          // baliza

    // --- Domo de radar (centro atrás) ---
    B.cyl(g, 1.6, 1.9, 2.2, -1, 0, -7.5, hormigon, 12);
    B.sphere(g, 1.9, -1, 2.0, -7.5, blanco, 0.85);
    B.box(g, 0.14, 1.1, 0.14, -1, 3.6, -7.5, metal);

    // --- Mástil con bandera celeste y blanca (frente, centro) ---
    B.cyl(g, 0.09, 0.14, 8.5, 1.5, 0, 4.5, metal, 8);
    B.box(g, 2.6, 0.85, 0.06, 2.9, 7.4, 4.5, celeste, 0, { collide: false });
    B.box(g, 2.6, 0.3, 0.07, 2.9, 7.15, 4.5, blanco, 0, { collide: false });

    // --- Búnkeres y cajas de munición (frentes laterales) ---
    [-10.5, 10.5].forEach(function (sx) {
      B.box(g, 3.2, 1.6, 2.4, sx, 0, 2.5, olivaOsc);
      B.box(g, 3.4, 0.35, 2.6, sx, 1.6, 2.5, hormigon);
      B.box(g, 1.1, 1.0, 0.2, sx, 0.2, 3.8, oscuro);
    });
    [[-3.5, 5.5], [-2.6, 5.5], [-3.0, 4.6]].forEach(function (p) {
      B.box(g, 0.8, 0.55, 0.8, p[0], 0, p[1], oliva);
    });

    // --- Alambrado perimetral (postes, decorativo) ---
    [-9, -4.5, 0, 4.5, 8.5].forEach(function (z) {
      B.cyl(g, 0.05, 0.05, 2.2, -11.5, 0, z, metal, 6, 0, 0, { collide: false });
      B.cyl(g, 0.05, 0.05, 2.2, 11.5, 0, z, metal, 6, 0, 0, { collide: false });
    });
    [-11.5, -6, 0, 6, 11.5].forEach(function (x) {
      B.cyl(g, 0.05, 0.05, 2.2, x, 0, -9, metal, 6, 0, 0, { collide: false });
    });

    // --- Garita de guardia junto al ingreso (frente derecha) ---
    B.box(g, 1.4, 2.6, 1.4, 9.5, 0, 6.5, hormigon);
    B.box(g, 1.7, 0.25, 1.7, 9.5, 2.6, 6.5, olivaOsc);
    B.box(g, 1.0, 0.9, 0.15, 9.5, 1.6, 7.25, oscuro);

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('base-argentek', {
      label: 'Base Argentek · fuerza militar de Argenlandia (hangar, torre y radar)',
      powerGroupId: 'militar',
      footprint: { w: 24, d: 19, h: 11 },
      mount: mount
    });
  }
})(window);

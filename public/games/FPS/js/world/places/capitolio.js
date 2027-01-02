// js/world/places/capitolio.js — El Capitolio: poder político y la ley.
// Rediseño inspirado en el Palacio del Congreso de la Nación Argentina (Buenos Aires).
// Estilo: alto academicismo italiano, piedra caliza gris, basamento de granito,
// peristilo hexástilo con frontón triangular, cúpula de cobre verde y cuadriga alada.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (Congreso de la Nación) ---
    var caliza     = B.mat(0xb8b8b0, 0.85, 0.02);      // piedra caliza gris
    var calizaOsc  = B.mat(0x9a9a92, 0.9, 0.02);       // caliza en sombra
    var granito    = B.mat(0x7a7a7a, 0.92, 0.05);      // basamento de granito
    var granitoOsc = B.mat(0x5a5a5a, 0.95, 0.05);      // granito oscuro
    var cobre      = B.mat(0x4a8a7a, 0.6, 0.4);        // cúpula de cobre verde
    var cobreOsc   = B.mat(0x3a6a5a, 0.65, 0.35);      // cobre en sombra
    var bronce     = B.mat(0xb8860b, 0.4, 0.7, 0xb8860b, 0.5); // cuadriga y remates
    var oscuro     = B.mat(0x1a1814, 0.9, 0);          // vanos de puertas
    var marmol     = B.mat(0xe8e4d8, 0.75, 0.02);      // cariátides y detalles

    // =================================================================
    // 1. PODIO Y ESCALINATA (basamento de granito)
    // =================================================================
    // Gran plataforma de granito (podio principal)
    B.box(g, 20, 1.2, 14, 0, 0, 0, granito);
    B.box(g, 18, 0.8, 12.5, 0, 1.2, 0, granitoOsc);
    B.box(g, 16, 0.6, 11, 0, 2.0, 0, granito);

    // Escalinata central de acceso (flanqueada por rampas)
    B.box(g, 6.0, 0.35, 2.8, 0, 0, 7.0, calizaOsc);
    B.box(g, 5.4, 0.35, 2.4, 0, 0.35, 6.6, caliza);
    B.box(g, 4.8, 0.35, 2.0, 0, 0.7, 6.2, calizaOsc);
    B.box(g, 4.2, 0.35, 1.6, 0, 1.05, 5.8, caliza);

    // Rampas laterales (simplificadas como bloques inclinados)
    B.box(g, 1.2, 0.3, 3.0, -3.6, 0.5, 7.0, granito);
    B.box(g, 1.2, 0.3, 3.0, 3.6, 0.5, 7.0, granito);

    // =================================================================
    // 2. CUERPO PRINCIPAL (planta alargada, muros de piedra caliza)
    // =================================================================
    // Nave central: 12 de ancho x 10 de largo x 6 de alto
    B.box(g, 12, 6, 10, 0, 2.6, -1.5, caliza);
    // Ático superior (tercer cuerpo, remate del edificio)
    B.box(g, 10, 1.8, 8, 0, 8.6, -1.5, calizaOsc);
    // Techo plano del ático
    B.box(g, 10.4, 0.4, 8.4, 0, 10.4, -1.5, granitoOsc);

    // Alas laterales (pabellones administrativos)
    B.box(g, 3.5, 4.5, 8, -7.75, 2.6, -1.5, calizaOsc);
    B.box(g, 3.5, 4.5, 8, 7.75, 2.6, -1.5, calizaOsc);
    // Techos de las alas
    B.box(g, 3.8, 0.5, 8.4, -7.75, 7.1, -1.5, granitoOsc);
    B.box(g, 3.8, 0.5, 8.4, 7.75, 7.1, -1.5, granitoOsc);

    // =================================================================
    // 3. FACHADA PRINCIPAL: PERISTILO HEXÁSTILO + FRONTÓN TRIANGULAR
    // =================================================================
    // Atrio central (plataforma de acceso)
    B.box(g, 7.0, 0.4, 3.2, 0, 2.6, 5.4, caliza);

    // Seis columnas corintias (peristilo hexástilo)
    for (var i = 0; i < 6; i++) {
      var cx = -5.0 + i * 2.0;
      // Columna: fuste cilíndrico
      B.cyl(g, 0.32, 0.36, 5.0, cx, 2.6, 5.6, caliza, 12);
      // Capitel simplificado (bloque)
      B.box(g, 0.7, 0.4, 0.7, cx, 7.6, 5.6, marmol);
    }

    // Entablamento sobre las columnas
    B.box(g, 12.8, 0.8, 1.0, 0, 8.0, 5.6, caliza);

    // Frontón triangular (bloques escalonados para simular el triángulo)
    B.box(g, 11.0, 0.5, 0.8, 0, 8.5, 5.6, caliza);
    B.box(g, 9.0, 0.5, 0.8, 0, 9.0, 5.6, caliza);
    B.box(g, 7.0, 0.5, 0.8, 0, 9.5, 5.6, caliza);
    B.box(g, 5.0, 0.5, 0.8, 0, 10.0, 5.6, caliza);
    B.box(g, 3.0, 0.5, 0.8, 0, 10.5, 5.6, caliza);
    B.box(g, 1.2, 0.5, 0.8, 0, 11.0, 5.6, caliza);

    // Tímpano del frontón (relleno triangular)
    B.box(g, 9.5, 2.0, 0.4, 0, 9.3, 5.4, calizaOsc);

    // Puerta de honor (vano oscuro bajo el peristilo)
    B.box(g, 2.8, 4.2, 0.3, 0, 2.6, 5.2, oscuro);
    B.box(g, 1.8, 3.2, 0.2, 0, 2.6, 5.45, oscuro);

    // Cariátides (simplificadas como columnas escultóricas a ambos lados)
    [-3.6, 3.6].forEach(function (cx) {
      B.cyl(g, 0.28, 0.32, 4.8, cx, 2.6, 5.5, marmol, 10);
      B.box(g, 0.5, 0.6, 0.5, cx, 7.3, 5.5, marmol); // "cabeza" de la cariátide
    });

    // =================================================================
    // 4. CÚPULA DE COBRE VERDE (80 m en la realidad, ~24 u. en el juego)
    // =================================================================
    // Basamento cuadrado de la cúpula (sobre el centro del edificio)
    B.box(g, 6.0, 2.0, 6.0, 0, 10.6, -2.5, calizaOsc);
    // Tambor circular (20 m de diámetro real -> ~4.5 u.)
    B.cyl(g, 3.2, 3.4, 3.0, 0, 12.6, -2.5, caliza, 16);
    // Ventanas termales del tambor (bloques oscuros)
    for (var a = 0; a < 8; a++) {
      var ang = (a / 8) * Math.PI * 2;
      var wx = Math.sin(ang) * 3.35;
      var wz = -2.5 + Math.cos(ang) * 3.35;
      B.box(g, 0.8, 1.4, 0.2, wx, 13.2, wz, oscuro);
    }
    // Cúpula principal (esfera achatada de cobre verde)
    B.sphere(g, 3.8, 0, 15.6, -2.5, cobre, 0.85);
    // Nervios de la cúpula (bloques verticales)
    for (var n = 0; n < 8; n++) {
      var angN = (n / 8) * Math.PI * 2;
      var nx = Math.sin(angN) * 3.4;
      var nz = -2.5 + Math.cos(angN) * 3.4;
      B.box(g, 0.25, 3.0, 0.25, nx, 16.2, nz, cobreOsc);
    }
    // Linterna (templete sobre la cúpula)
    B.cyl(g, 0.9, 1.0, 1.8, 0, 19.2, -2.5, caliza, 10);
    B.sphere(g, 0.7, 0, 20.8, -2.5, cobreOsc, 1);
    // Aguja y pararrayos
    B.cone(g, 0.25, 2.5, 0, 21.5, -2.5, bronce, 6);
    B.box(g, 0.08, 1.5, 0.08, 0, 23.8, -2.5, bronce);

    // =================================================================
    // 5. CUADRIGA ALADA (remate escultórico sobre el frontón)
    // =================================================================
    // Base de la cuadriga
    B.box(g, 1.6, 0.5, 1.2, 0, 11.6, 5.2, bronce);
    // Caballos (bloques simplificados)
    for (var h = 0; h < 4; h++) {
      var hx = -0.6 + h * 0.4;
      B.box(g, 0.35, 0.8, 0.5, hx, 12.2, 5.0, bronce);
      B.box(g, 0.2, 0.3, 0.4, hx, 12.7, 5.2, bronce); // cabeza
    }
    // Figura alada de la victoria (bloque central)
    B.box(g, 0.6, 1.2, 0.5, 0, 12.4, 5.4, bronce);
    // Alas (bloques laterales inclinados)
    B.box(g, 0.8, 0.3, 0.2, -0.5, 13.0, 5.4, bronce);
    B.box(g, 0.8, 0.3, 0.2, 0.5, 13.0, 5.4, bronce);

    // =================================================================
    // 6. ÁBSIDE CIVIL (parte trasera, semicircular)
    // =================================================================
    B.cyl(g, 3.5, 3.5, 6.0, 0, 2.6, -7.5, caliza, 12);
    B.cone(g, 3.8, 1.5, 0, 8.6, -7.5, granitoOsc, 12);

    // =================================================================
    // 7. DETALLES: VENTANAS, CORNISAS Y REMATES
    // =================================================================
    // Ventanas en las alas laterales (bloques oscuros)
    for (var w = -2; w <= 2; w += 2) {
      B.box(g, 0.2, 1.8, 0.8, -9.6, 4.0, -1.5 + w, oscuro);
      B.box(g, 0.2, 1.8, 0.8, 9.6, 4.0, -1.5 + w, oscuro);
    }

    // Cornisa superior del cuerpo principal
    B.box(g, 12.4, 0.4, 10.4, 0, 8.4, -1.5, granitoOsc);

    // Leones alados (simplificados como bloques en las esquinas de la escalinata)
    [-3.8, 3.8].forEach(function (lx) {
      B.box(g, 0.6, 0.8, 0.6, lx, 0.8, 7.2, marmol);
      B.box(g, 0.4, 0.4, 0.4, lx, 1.3, 7.2, marmol); // cabeza
    });

    // Faroles en la fachada
    [-4.5, 4.5].forEach(function (fx) {
      B.box(g, 0.25, 0.6, 0.25, fx, 8.8, 5.4, bronce);
    });

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('capitolio', {
      label: 'El Capitolio · Palacio del Congreso de la Nación Argentina (academicismo italiano)',
      powerGroupId: 'politico',
      footprint: { w: 20, d: 14, h: 24 },
      mount: mount
    });
  }
})(window);
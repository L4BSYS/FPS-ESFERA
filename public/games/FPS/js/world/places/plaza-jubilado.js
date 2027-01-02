// js/world/places/plaza-jubilado.js — Palacio de la Seguridad Social.
// Rediseño: poder de los jubilados y pensionados en Argentina.
// Inspirado en la Torre de la Vida (Chajarí, Entre Ríos), la Casa del Teatro
// (Art Decó, albergue para artistas jubilados), y las sedes de ANSES y PAMI.
// Un monumento que celebra las etapas de la vida y la institucionalidad previsional.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (Palacio de la Seguridad Social) ---
    var piedra       = B.mat(0xc8bca8, 0.9, 0.02);        // piedra caliza institucional
    var piedraOsc    = B.mat(0xa89a86, 0.92, 0.02);       // piedra en sombra
    var hormigon     = B.mat(0xa8a49a, 0.95, 0);          // bases y plataformas
    var bronce       = B.mat(0x8a6a3a, 0.45, 0.65);       // esculturas y remates
    var bronceOsc    = B.mat(0x6a5230, 0.5, 0.6);         // bronce en sombra
    var artDeco      = B.mat(0xd8c8b0, 0.75, 0.05);       // detalles Art Decó (Casa del Teatro)
    var artDecoOsc   = B.mat(0xb8a890, 0.8, 0.05);        // Art Decó en sombra
    var cobre        = B.mat(0x4a8a7a, 0.6, 0.4);         // cúpula de cobre (PAMI)
    var vidrio       = B.mat(0x6a9ac0, 0.35, 0.2, 0x4a7aa0, 0.5); // ventanales
    var dorado       = B.mat(0xd4af37, 0.3, 0.7, 0xd4af37, 0.5);  // remates y alegorías
    var oscuro       = B.mat(0x1a1814, 0.9, 0);           // vanos y puertas

    // =================================================================
    // 1. PLATAFORMA CÍVICA Y ESCALINATA (el espacio público del jubilado)
    // =================================================================
    B.box(g, 20, 0.6, 18, 0, 0, 0, hormigon);
    B.box(g, 18, 0.4, 16, 0, 0.6, 0, piedraOsc);

    // Escalinata de acceso al palacio (peldaños amplios)
    B.box(g, 8.0, 0.35, 2.8, 0, 0, 7.5, piedraOsc);
    B.box(g, 7.4, 0.35, 2.4, 0, 0.35, 7.1, piedra);
    B.box(g, 6.8, 0.35, 2.0, 0, 0.7, 6.7, piedraOsc);
    B.box(g, 6.2, 0.35, 1.6, 0, 1.05, 6.3, piedra);

    // =================================================================
    // 2. TORRE DE LA VIDA (monumento central, inspirado en Chajarí)
    // =================================================================
    // Estructura de la torre: base cuadrada y fuste esbelto
    B.box(g, 3.0, 2.0, 3.0, -4.5, 1.0, 2.0, piedra);
    B.cyl(g, 1.2, 1.4, 12.0, -4.5, 2.5, 2.0, piedraOsc, 12);

    // Cuatro figuras simbólicas en espiral ascendente (etapas de la vida)
    // Figura 1: Niñez (dos niños jugando)
    B.box(g, 0.7, 0.5, 0.7, -4.0, 4.0, 2.5, bronce);
    B.box(g, 0.5, 0.4, 0.5, -3.6, 4.4, 2.8, bronce);

    // Figura 2: Adolescencia (joven bailando)
    B.box(g, 0.6, 0.9, 0.5, -4.8, 6.5, 2.2, bronce);
    B.box(g, 0.5, 0.5, 0.5, -4.8, 7.2, 2.2, bronce); // cabeza

    // Figura 3: Adultez (hombre forjando el acero)
    B.box(g, 0.7, 1.1, 0.5, -4.2, 9.0, 1.8, bronce);
    B.box(g, 0.5, 0.5, 0.5, -4.2, 9.8, 1.8, bronce);

    // Figura 4: Vejez (figura semi-alada mirando al horizonte)
    B.box(g, 0.8, 1.4, 0.6, -4.5, 11.5, 2.3, bronce);
    B.box(g, 0.6, 0.6, 0.6, -4.5, 12.6, 2.3, bronce);
    // Alas de la figura (bloques laterales)
    B.box(g, 0.9, 0.2, 0.3, -3.8, 12.2, 2.3, bronce);
    B.box(g, 0.9, 0.2, 0.3, -5.2, 12.2, 2.3, bronce);

    // Remate superior de la torre (escalera caracol simplificada)
    B.cyl(g, 0.8, 1.0, 2.0, -4.5, 13.5, 2.0, piedra, 10);
    B.cone(g, 0.6, 1.5, -4.5, 15.0, 2.0, bronce, 8);
    B.sphere(g, 0.35, -4.5, 16.3, 2.0, dorado, 1);

    // =================================================================
    // 3. EDIFICIO INSTITUCIONAL (ANSES / PAMI, con cúpula de cobre)
    // =================================================================
    // Cuerpo principal del edificio (estilo academicista)
    B.box(g, 9.0, 6.0, 7.0, 3.0, 1.5, -2.0, piedra);
    // Ático superior
    B.box(g, 7.5, 1.5, 5.5, 3.0, 7.5, -2.0, piedraOsc);
    // Cornisa
    B.box(g, 9.4, 0.4, 7.4, 3.0, 7.1, -2.0, artDecoOsc);

    // Cúpula de cobre (inspirada en el edificio del PAMI)
    B.cyl(g, 2.2, 2.4, 2.5, 3.0, 8.5, -2.0, piedraOsc, 14);
    B.sphere(g, 2.5, 3.0, 11.2, -2.0, cobre, 0.85);
    // Linterna y remate dorado
    B.cyl(g, 0.6, 0.7, 1.2, 3.0, 13.2, -2.0, piedra, 8);
    B.sphere(g, 0.4, 3.0, 14.4, -2.0, dorado, 1);

    // Pórtico de entrada (columnas y frontón)
    for (var i = 0; i < 4; i++) {
      var cx = 0.5 + i * 1.8;
      B.cyl(g, 0.28, 0.32, 4.5, cx, 1.5, 2.0, artDeco, 10);
    }
    B.box(g, 8.0, 0.7, 1.0, 3.0, 6.2, 2.0, piedra);
    // Frontón triangular
    B.box(g, 7.0, 0.4, 0.8, 3.0, 6.8, 2.0, piedra);
    B.box(g, 5.0, 0.4, 0.8, 3.0, 7.3, 2.0, piedra);
    B.box(g, 3.0, 0.4, 0.8, 3.0, 7.8, 2.0, piedra);

    // Portal de entrada (vano oscuro)
    B.box(g, 2.0, 3.2, 0.25, 3.0, 1.5, 2.3, oscuro);

    // =================================================================
    // 4. DETALLES ART DECÓ (Casa del Teatro: pirámide escalonada)
    // =================================================================
    // Pirámide escalonada en el remate del ático (homenaje a Virasoro)
    B.box(g, 2.0, 0.5, 2.0, 3.0, 9.0, -4.5, artDeco);
    B.box(g, 1.4, 0.5, 1.4, 3.0, 9.5, -4.5, artDecoOsc);
    B.box(g, 0.8, 0.5, 0.8, 3.0, 10.0, -4.5, artDeco);
    B.box(g, 0.4, 0.5, 0.4, 3.0, 10.5, -4.5, dorado);

    // =================================================================
    // 5. ESCULTURA "NI AÚN VENCIDO" (la mano, símbolo de resistencia)
    // =================================================================
    // Pedestal de la escultura
    B.box(g, 1.2, 1.0, 1.2, 9.0, 1.0, 4.0, piedraOsc);
    // La mano (bloques que simulan dedos)
    B.box(g, 0.6, 1.8, 0.5, 9.0, 2.5, 4.0, bronce);
    // Dedos (bloques verticales)
    B.box(g, 0.15, 1.0, 0.15, 8.7, 3.5, 4.0, bronce);
    B.box(g, 0.15, 1.2, 0.15, 8.9, 3.7, 4.0, bronce);
    B.box(g, 0.15, 1.3, 0.15, 9.1, 3.8, 4.0, bronce);
    B.box(g, 0.15, 1.1, 0.15, 9.3, 3.6, 4.0, bronce);
    // Pulgar
    B.box(g, 0.3, 0.8, 0.3, 8.5, 3.0, 4.1, bronce);

    // =================================================================
    // 6. BANCOS Y ESPACIO DE ENCUENTRO (la plaza del jubilado)
    // =================================================================
    // Bancos de piedra y madera alrededor de la plaza
    [[-8.0, 6.0], [8.0, 8.0], [0, 9.0]].forEach(function (p) {
      B.box(g, 2.5, 0.15, 0.6, p[0], 0.8, p[1], piedraOsc);
      B.box(g, 2.5, 0.12, 0.5, p[0], 1.05, p[1], B.mat(0x7a5230, 0.9, 0));
      // Patas del banco
      B.box(g, 0.2, 0.8, 0.5, p[0] - 1.0, 0.4, p[1], piedraOsc);
      B.box(g, 0.2, 0.8, 0.5, p[0] + 1.0, 0.4, p[1], piedraOsc);
    });

    // Faroles de iluminación (esferas emisivas)
    [[-6.0, 7.0], [6.0, 7.0], [0, 10.0]].forEach(function (p) {
      B.cyl(g, 0.08, 0.1, 3.0, p[0], 0.8, p[1], B.mat(0x4a4238, 0.7, 0.4), 6);
      B.sphere(g, 0.25, p[0], 3.9, p[1], B.mat(0xffe8a0, 0.3, 0, 0xffe8a0, 0.9), 0.8);
    });

    // =================================================================
    // 7. CARTEL INSTITUCIONAL (la identidad del poder previsional)
    // =================================================================
    B.box(g, 5.0, 0.8, 0.2, 3.0, 5.5, 2.2, B.mat(0xd8b83a, 0.6, 0.1, 0xd8b83a, 0.3));
    // Letras (bloques oscuros)
    [1.5, 2.5, 3.5, 4.5].forEach(function (lx) {
      B.box(g, 0.5, 0.5, 0.1, lx, 5.5, 2.35, B.mat(0x1a1a1a, 0.9, 0));
    });

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('plaza-jubilado', {
      label: 'Palacio de la Seguridad Social · poder de los jubilados y pensionados',
      powerGroupId: 'jubilados',
      footprint: { w: 20, d: 18, h: 20 },
      mount: mount
    });
  }
})(window);
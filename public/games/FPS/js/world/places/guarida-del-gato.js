// js/world/places/guarida-del-gato.js — Guarida de El Gato: financistas y bancarios.
// Rediseño: Palacio Financiero de Argentina.
// Inspirado en la sede histórica del BCRA (San Martín 275, neorrenacentista),
// el Palacio Bursátil de la Bolsa de Comercio (Sarmiento 299, academicismo francés)
// y la torre moderna de Reconquista 266 (Bauhaus). Base institucional clásica +
// torre de vidrio que representa el poder financiero actual.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (Palacio Financiero) ---
    var piedra       = B.mat(0xc8bca8, 0.85, 0.02);      // piedra caliza de la base historicista
    var piedraOsc    = B.mat(0xa89a86, 0.9, 0.02);       // piedra en sombra
    var granito      = B.mat(0x6a6a6a, 0.92, 0.05);      // basamento de granito
    var granitoOsc   = B.mat(0x4a4a4a, 0.95, 0.05);      // granito oscuro
    var vidrio       = B.mat(0x6a9ac0, 0.35, 0.2, 0x4a7aa0, 0.5); // torre de vidrio azulado
    var acero        = B.mat(0x8a9098, 0.55, 0.6);       // estructura metálica
    var aceroOsc     = B.mat(0x5a6068, 0.6, 0.65);       // refuerzos y marcos
    var dorado       = B.mat(0xd4af37, 0.3, 0.7, 0xd4af37, 0.5); // remates y alegorías
    var oscuro       = B.mat(0x14161a, 0.9, 0.2);        // vanos y puertas
    var marmol       = B.mat(0xe8e4d8, 0.75, 0.02);      // columnas y estatuas
    var pantallaVerde = B.mat(0x2a8a4a, 0.5, 0.2, 0x2a8a4a, 0.8); // cotizaciones en alza
    var pantallaRojo  = B.mat(0xc53a27, 0.5, 0.2, 0xc53a27, 0.8); // cotizaciones en baja
    var oroPálido     = B.mat(0xe0c060, 0.4, 0.5, 0xe0c060, 0.4); // detalles de riqueza

    // =================================================================
    // 1. PODIO Y ESCALINATA (basamento de granito, como el BCRA)
    // =================================================================
    B.box(g, 20, 1.4, 16, 0, 0, 0, granito);
    B.box(g, 18, 0.8, 14.5, 0, 1.4, 0, granitoOsc);
    B.box(g, 16, 0.6, 13, 0, 2.2, 0, granito);

    // Escalinata de acceso (peldaños de piedra)
    B.box(g, 7.0, 0.35, 2.8, 0, 0, 7.5, piedraOsc);
    B.box(g, 6.4, 0.35, 2.4, 0, 0.35, 7.1, piedra);
    B.box(g, 5.8, 0.35, 2.0, 0, 0.7, 6.7, piedraOsc);
    B.box(g, 5.2, 0.35, 1.6, 0, 1.05, 6.3, piedra);

    // =================================================================
    // 2. CUERPO PRINCIPAL (base institucional clásica: BCRA / Bolsa)
    // =================================================================
    // Bloque principal de piedra (12 de ancho x 7 de alto x 9 de fondo)
    B.box(g, 12, 7.0, 9.0, 0, 2.8, -1.0, piedra);
    // Ático superior (tercer cuerpo, remate)
    B.box(g, 10, 1.8, 7.5, 0, 9.8, -1.0, piedraOsc);
    // Cornisa de granito
    B.box(g, 12.4, 0.5, 9.4, 0, 9.3, -1.0, granitoOsc);

    // Columnata frontal (peristilo de 6 columnas jónicas)
    for (var i = 0; i < 6; i++) {
      var cx = -5.0 + i * 2.0;
      B.cyl(g, 0.32, 0.36, 5.5, cx, 2.8, 4.2, marmol, 12);
      B.box(g, 0.7, 0.4, 0.7, cx, 8.3, 4.2, marmol); // capitel
    }

    // Entablamento y frontón triangular (como la Bolsa de Comercio)
    B.box(g, 12.8, 0.9, 1.2, 0, 8.7, 4.2, piedra);
    // Frontón escalonado (triángulo)
    B.box(g, 11.2, 0.5, 0.9, 0, 9.2, 4.2, piedra);
    B.box(g, 9.2, 0.5, 0.9, 0, 9.7, 4.2, piedra);
    B.box(g, 7.2, 0.5, 0.9, 0, 10.2, 4.2, piedra);
    B.box(g, 5.2, 0.5, 0.9, 0, 10.7, 4.2, piedra);
    B.box(g, 3.2, 0.5, 0.9, 0, 11.2, 4.2, piedra);
    B.box(g, 1.4, 0.5, 0.9, 0, 11.7, 4.2, piedra);
    // Tímpano del frontón (relleno)
    B.box(g, 9.6, 2.2, 0.4, 0, 9.9, 4.0, piedraOsc);

    // =================================================================
    // 3. PORTAL DE BÓVEDA (símbolo del dinero y la reserva)
    // =================================================================
    // Gran puerta circular de bóveda en el centro del peristilo
    B.cyl(g, 1.6, 1.6, 0.4, 0, 4.2, 4.6, acero, 20, Math.PI / 2);
    B.cyl(g, 1.1, 1.1, 0.35, 0, 4.2, 4.85, oscuro, 20, Math.PI / 2);
    // Volante de la bóveda (anillo)
    var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 8, 20), aceroOsc);
    wheel.position.set(0, 4.2, 5.1);
    g.add(wheel);
    // Pomo dorado central
    B.sphere(g, 0.22, 0, 4.2, 5.25, dorado, 1);

    // =================================================================
    // 4. TORRE DE VIDRIO (poder financiero actual: mercados y banca)
    // =================================================================
    // Torre detrás del cuerpo clásico (16 de alto, estilo moderno)
    B.box(g, 7.0, 15.0, 5.5, 0, 2.8, -5.5, vidrio);
    // Líneas horizontales de acero (pisos)
    for (var p = 0; p < 6; p++) {
      B.box(g, 7.4, 0.2, 5.9, 0, 4.0 + p * 2.2, -5.5, aceroOsc);
    }
    // Remate de la torre (cúpula dorada y aguja)
    B.sphere(g, 1.8, 0, 18.0, -5.5, dorado, 0.8);
    B.cone(g, 0.35, 2.5, 0, 19.2, -5.5, dorado, 8);
    B.box(g, 0.08, 1.8, 0.08, 0, 21.2, -5.5, dorado);

    // =================================================================
    // 5. PANTALLAS DE COTIZACIONES (el mercado en tiempo real)
    // =================================================================
    // Pantallas en las alas laterales del cuerpo clásico
    B.box(g, 1.8, 0.6, 0.15, -8.5, 6.0, 2.2, pantallaVerde);
    B.box(g, 1.8, 0.6, 0.15, 8.5, 6.0, 2.2, pantallaRojo);
    B.box(g, 1.5, 0.5, 0.15, -8.5, 5.2, 2.2, pantallaRojo);
    B.box(g, 1.5, 0.5, 0.15, 8.5, 5.2, 2.2, pantallaVerde);

    // =================================================================
    // 6. ALAS LATERALES (bancos y oficinas)
    // =================================================================
    B.box(g, 3.5, 5.0, 7.0, -7.75, 2.8, -1.0, piedraOsc);
    B.box(g, 3.5, 5.0, 7.0, 7.75, 2.8, -1.0, piedraOsc);
    // Techos de las alas
    B.box(g, 3.8, 0.5, 7.4, -7.75, 7.8, -1.0, granitoOsc);
    B.box(g, 3.8, 0.5, 7.4, 7.75, 7.8, -1.0, granitoOsc);

    // =================================================================
    // 7. ALEGORÍA DE LA RIQUEZA (estatua sobre el frontón)
    // =================================================================
    // Figura femenina simplificada (bloques) coronando el frontón
    B.box(g, 0.6, 1.6, 0.5, 0, 12.0, 4.2, marmol); // cuerpo
    B.box(g, 0.5, 0.5, 0.5, 0, 12.9, 4.2, marmol); // cabeza
    // Cornucopia (bloque curvo simplificado)
    B.box(g, 0.8, 0.3, 0.3, 0.5, 12.4, 4.2, dorado);

    // =================================================================
    // 8. DETALLES: FAROLES, REJAS Y SEÑALIZACIÓN
    // =================================================================
    // Faroles en la fachada
    [-4.5, 4.5].forEach(function (fx) {
      B.box(g, 0.25, 0.7, 0.25, fx, 9.0, 4.0, dorado);
    });

    // Rejas en las ventanas laterales (bloques finos)
    for (var v = -3; v <= 3; v += 2) {
      B.box(g, 0.15, 1.5, 0.8, -9.6, 4.5, -1.0 + v, aceroOsc);
      B.box(g, 0.15, 1.5, 0.8, 9.6, 4.5, -1.0 + v, aceroOsc);
    }

    // Cartel de la institución (bloque dorado sobre el frontón)
    B.box(g, 3.5, 0.4, 0.15, 0, 10.5, 4.3, oroPálido);

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('guarida-del-gato', {
      label: 'Guarida de El Gato · Palacio Financiero (BCRA / Bolsa de Comercio)',
      powerGroupId: 'financiero',
      footprint: { w: 20, d: 16, h: 22 },
      mount: mount
    });
  }
})(window);
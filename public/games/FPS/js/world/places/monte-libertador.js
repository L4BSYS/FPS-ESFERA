// js/world/places/monte-libertador.js — Complejo Multimodal de Transporte.
// Rediseño: poder del transporte argentino.
// Inspirado en la hidrovía del Paraná (80% de las exportaciones), los puertos
// con grúas pórtico, los ferrocarriles de carga (Belgrano, San Martín, Urquiza)
// y el histórico puente ferroviario giratorio de Ensenada (monumento nacional).

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (complejo multimodal) ---
    var hormigon      = B.mat(0xa8a49a, 0.95, 0);        // muelles y plataformas
    var hormigonOsc   = B.mat(0x8a867c, 0.95, 0);        // contrapiso
    var acero         = B.mat(0x8a9098, 0.6, 0.5);       // grúas y estructuras
    var aceroOsc      = B.mat(0x5a6068, 0.65, 0.55);     // refuerzos y celosías
    var amarilloGrua  = B.mat(0xe0b83a, 0.8, 0.2);       // grúas pórtico
    var agua          = B.mat(0x3a6a8a, 0.3, 0.1);       // canal / río
    var riel          = B.mat(0x4a4a4a, 0.7, 0.5);       // vías
    var trenRojo      = B.mat(0xc53a27, 0.85, 0.1);      // locomotora
    var trenGris      = B.mat(0x7a7a7a, 0.85, 0.1);      // vagones
    var camionBlanco  = B.mat(0xe8e0d0, 0.85, 0.1);      // acoplados
    var camionAzul    = B.mat(0x2a5a8a, 0.85, 0.1);      // cabinas
    var cartel        = B.mat(0xf2f4f6, 0.5, 0.1, 0x9fd8ff, 0.7); // señalización
    var ladrillo      = B.mat(0x9a4a38, 0.95, 0);        // casilla de maniobras
    var contenedor1   = B.mat(0xc53a27, 0.85, 0.1);      // contenedores
    var contenedor2   = B.mat(0x2a5a8a, 0.85, 0.1);
    var contenedor3   = B.mat(0x3a7a4a, 0.85, 0.1);

    // =================================================================
    // 1. PLATAFORMA Y CANAL (la base del nodo logístico)
    // =================================================================
    // Plataforma de hormigón que sostiene el complejo
    B.box(g, 30, 0.4, 24, 0, 0, 0, hormigon);
    // Canal de agua (la hidrovía) que atraviesa el complejo de norte a sur
    B.box(g, 6.0, 0.15, 24.0, 10.0, 0.25, 0, agua);

    // =================================================================
    // 2. PUERTO FLUVIAL CON GRÚAS PÓRTICO (la salida al mundo)
    // =================================================================
    // Muelle de hormigón sobre el canal
    B.box(g, 8.0, 0.6, 6.0, 10.0, 0.5, -6.0, hormigonOsc);

    // Grúa pórtico 1 (estructura amarilla, sobre el muelle)
    // Patas de la grúa
    [[7.0, -8.5], [7.0, -3.5], [13.0, -8.5], [13.0, -3.5]].forEach(function (p) {
      B.box(g, 0.4, 4.0, 0.4, p[0], 1.0, p[1], aceroOsc);
    });
    // Viga superior (doble voladizo)
    B.box(g, 7.0, 0.5, 0.5, 10.0, 5.2, -6.0, amarilloGrua);
    // Cabina del operador
    B.box(g, 1.2, 1.0, 1.0, 10.0, 5.9, -6.0, acero);
    // Brazo de la grúa (pluma inclinada)
    var pluma = B.box(g, 0.4, 0.4, 6.0, 10.0, 5.6, -3.0, amarilloGrua);
    pluma.rotation.x = 0.35;
    // Contenedor izado (carga)
    B.box(g, 2.0, 1.0, 1.0, 10.0, 3.2, -1.5, contenedor1);

    // Grúa pórtico 2 (más pequeña, junto al muelle)
    B.box(g, 0.3, 3.5, 0.3, 8.5, 1.0, 3.0, aceroOsc);
    B.box(g, 0.3, 3.5, 0.3, 11.5, 1.0, 3.0, aceroOsc);
    B.box(g, 4.0, 0.4, 0.4, 10.0, 4.6, 3.0, amarilloGrua);
    B.box(g, 1.8, 0.9, 0.9, 10.0, 5.2, 3.0, acero);

    // Buque de carga (cerealero / portacontenedores) en el canal
    B.box(g, 2.2, 1.8, 8.0, 10.0, 0.5, 5.0, B.mat(0x2a2a2a, 0.8, 0.2)); // casco
    B.box(g, 2.4, 0.2, 8.2, 10.0, 0.3, 5.0, trenRojo); // línea de flotación
    B.box(g, 1.8, 1.2, 1.5, 10.0, 1.6, 1.8, B.mat(0xd8d0c0, 0.8, 0.1)); // puente
    B.box(g, 1.6, 0.5, 3.0, 10.0, 1.4, 5.5, contenedor2); // contenedores en cubierta

    // =================================================================
    // 3. PUENTE FERROVIARIO GIRATORIO (el hito histórico)
    // =================================================================
    // Pilar central de mampostería sobre el que pivota el puente
    B.cyl(g, 0.8, 0.9, 2.0, 3.0, 0.5, 6.0, ladrillo, 12);

    // Estructura metálica del puente (arco parabólico simplificado)
    // Viga principal (arco)
    B.box(g, 10.0, 0.4, 0.6, 3.0, 3.2, 6.0, acero);
    // Celosías laterales (barras inclinadas)
    for (var i = 0; i < 5; i++) {
      var bx = -1.5 + i * 2.2;
      var celosia = B.box(g, 0.15, 2.5, 0.15, 3.0 + bx, 2.0, 5.6, aceroOsc);
      celosia.rotation.z = 0.35;
      var celosia2 = B.box(g, 0.15, 2.5, 0.15, 3.0 + bx, 2.0, 6.4, aceroOsc);
      celosia2.rotation.z = -0.35;
    }
    // Tablero del puente (vía férrea)
    B.box(g, 10.0, 0.15, 1.0, 3.0, 1.5, 6.0, riel);
    // Rieles
    B.box(g, 10.0, 0.08, 0.12, 3.0, 1.65, 5.7, B.mat(0x3a3a3a, 0.6, 0.5));
    B.box(g, 10.0, 0.08, 0.12, 3.0, 1.65, 6.3, B.mat(0x3a3a3a, 0.6, 0.5));

    // Casilla de maniobras (chapa acanalada, como la histórica)
    B.box(g, 1.4, 1.2, 1.4, 3.0, 1.0, 8.2, B.mat(0x8a9a8a, 0.7, 0.3));
    B.box(g, 1.6, 0.15, 1.6, 3.0, 1.65, 8.2, B.mat(0x5a6a5a, 0.8, 0.2)); // techo a dos aguas

    // =================================================================
    // 4. VÍAS FÉRREAS Y TREN DE CARGAS (el ferrocarril Belgrano/San Martín)
    // =================================================================
    // Vía principal que cruza el puente y se interna en la terminal
    B.box(g, 24.0, 0.12, 0.15, -3.0, 0.52, 6.0, riel);
    B.box(g, 24.0, 0.12, 0.15, -3.0, 0.52, 6.6, riel);
    // Vía secundaria (desvío a la terminal de cargas)
    B.box(g, 14.0, 0.12, 0.15, -8.0, 0.52, 9.5, riel);
    B.box(g, 14.0, 0.12, 0.15, -8.0, 0.52, 10.1, riel);

    // Locomotora (roja, sobre la vía principal)
    B.box(g, 3.0, 1.2, 1.2, -6.0, 1.0, 6.3, trenRojo);
    B.box(g, 1.0, 0.9, 1.1, -4.2, 1.0, 6.3, trenRojo); // cabina
    // Vagones de carga (tolvas cerealeras)
    [-9.5, -12.0, -14.5].forEach(function (vx) {
      B.box(g, 2.2, 1.0, 1.1, vx, 1.0, 6.3, trenGris);
    });

    // =================================================================
    // 5. TERMINAL DE CARGAS Y CAMIONES (la logística del interior)
    // =================================================================
    // Galpón de transferencia (estructura simple)
    B.box(g, 6.0, 3.0, 4.0, -12.0, 0.5, 12.0, B.mat(0x6a7a8a, 0.55, 0.55));
    B.box(g, 6.4, 0.3, 4.4, -12.0, 3.6, 12.0, B.mat(0x4a5662, 0.6, 0.5));
    // Portón del galpón
    B.box(g, 2.5, 2.2, 0.2, -12.0, 0.5, 10.0, B.mat(0x2a2e33, 0.9, 0.1));

    // Camiones cerealeros (bloques simplificados)
    // Camión 1
    B.box(g, 2.2, 1.0, 1.2, -16.0, 1.0, 8.0, camionBlanco); // acoplado
    B.box(g, 0.9, 0.9, 1.1, -14.4, 0.9, 8.0, camionAzul);   // cabina
    // Camión 2
    B.box(g, 2.2, 1.0, 1.2, -18.0, 1.0, 10.5, camionBlanco);
    B.box(g, 0.9, 0.9, 1.1, -16.4, 0.9, 10.5, trenRojo);

    // =================================================================
    // 6. CONTENEDORES APILADOS (la carga intermodal)
    // =================================================================
    // Pila de contenedores junto al muelle
    B.box(g, 2.4, 1.0, 1.0, 14.5, 0.9, -8.0, contenedor1);
    B.box(g, 2.4, 1.0, 1.0, 14.5, 1.9, -8.0, contenedor2);
    B.box(g, 2.4, 1.0, 1.0, 14.5, 0.9, -9.5, contenedor3);
    // Otra pila en la terminal
    B.box(g, 2.4, 1.0, 1.0, -15.0, 0.9, 13.5, contenedor2);
    B.box(g, 2.4, 1.0, 1.0, -15.0, 1.9, 13.5, contenedor1);

    // =================================================================
    // 7. CARTEL DE SEÑALIZACIÓN (la identidad del nodo logístico)
    // =================================================================
    // Cartel principal sobre la terminal
    B.box(g, 6.0, 1.0, 0.25, -12.0, 4.5, 14.2, cartel);
    // Postes del cartel
    B.cyl(g, 0.12, 0.14, 4.5, -14.0, 0.5, 14.2, aceroOsc, 8);
    B.cyl(g, 0.12, 0.14, 4.5, -10.0, 0.5, 14.2, aceroOsc, 8);
    // Letras (bloques oscuros)
    [-13.0, -12.0, -11.0].forEach(function (lx) {
      B.box(g, 0.7, 0.6, 0.1, lx, 4.5, 14.35, B.mat(0x1a1a1a, 0.9, 0));
    });

    // =================================================================
    // 8. DETALLES: SEÑALES, FAROLES Y TOPES DE VÍA
    // =================================================================
    // Topes de vía al final de las vías (bloques rojos)
    B.box(g, 0.5, 0.6, 0.8, -19.0, 0.8, 6.3, trenRojo);
    B.box(g, 0.5, 0.6, 0.8, -19.0, 0.8, 10.0, trenRojo);

    // Faroles de señalización en el muelle
    [6.0, 14.0].forEach(function (fx) {
      B.cyl(g, 0.1, 0.1, 3.0, fx, 0.8, -10.0, aceroOsc, 6);
      B.sphere(g, 0.2, fx, 3.8, -10.0, B.mat(0xffe8a0, 0.3, 0, 0xffe8a0, 0.9), 0.8);
    });

    // Bolardos de amarre en el muelle
    [[8.0, -3.0], [12.0, -3.0], [8.0, -9.0], [12.0, -9.0]].forEach(function (p) {
      B.cyl(g, 0.2, 0.25, 0.6, p[0], 0.6, p[1], aceroOsc, 8);
    });

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('monte-libertador', {
      label: 'Complejo Multimodal de Transporte · hidrovía, ferrocarril y puerto',
      powerGroupId: 'gremios',
      footprint: { w: 30, d: 24, h: 16 },
      mount: mount
    });
  }
})(window);
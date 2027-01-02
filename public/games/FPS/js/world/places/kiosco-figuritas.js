// js/world/places/kiosco-figuritas.js — Complejo Industrial Argentino.
// Rediseño: poder industrial argentino.
// Inspirado en la arquitectura fabril nacional: naves con techo diente de sierra
// (shed), chimeneas de ladrillo, tanques de almacenamiento, torre de procesos y
// cartel luminoso de la industria. Del ingenio azucarero al polo petroquímico.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (complejo industrial) ---
    var chapa         = B.mat(0x6a7a8a, 0.55, 0.55);      // chapa ondulada de las naves
    var chapaOsc      = B.mat(0x4a5662, 0.6, 0.5);       // chapa en sombra
    var ladrillo      = B.mat(0x9a4a38, 0.95, 0);        // ladrillo visto de chimeneas
    var ladrilloOsc   = B.mat(0x7a3a2a, 0.95, 0);        // ladrillo en sombra
    var hormigon      = B.mat(0xa8a49a, 0.95, 0);        // pisos y bases
    var hormigonOsc   = B.mat(0x8a867c, 0.95, 0);        // contrapiso
    var acero         = B.mat(0x8a9098, 0.6, 0.5);       // estructuras metálicas
    var aceroOsc      = B.mat(0x5a6068, 0.65, 0.55);     // refuerzos
    var tanque        = B.mat(0xb8b0a0, 0.7, 0.35);      // tanques de almacenamiento
    var tanqueOsc     = B.mat(0x9a9284, 0.75, 0.3);      // tanques en sombra
    var cartel        = B.mat(0xf2f4f6, 0.5, 0.1, 0x9fd8ff, 0.7); // cartel luminoso
    var puerta        = B.mat(0x2a2e33, 0.9, 0.1);       // portones y vanos
    var ladrilloClaro = B.mat(0xb86a4a, 0.95, 0);        // detalles y arcos
    var techoTeja     = B.mat(0x8a4a2a, 0.9, 0);         // tejas de oficinas
    var ventana       = B.mat(0x3a5a7a, 0.3, 0.3, 0x9fd8ff, 0.5); // ventanales

    // =================================================================
    // 1. PLATAFORMA Y CONTRAPISO (base de hormigón del complejo)
    // =================================================================
    B.box(g, 28, 0.4, 20, 0, 0, 0, hormigon);
    B.box(g, 24, 0.3, 16, 0, 0.4, 0, hormigonOsc);

    // =================================================================
    // 2. NAVE PRINCIPAL (galpón con techo diente de sierra, el corazón fabril)
    // =================================================================
    // Cuerpo de la nave: 16 de ancho x 5.5 de alto x 10 de fondo
    B.box(g, 16, 5.5, 10, 0, 0.7, 0, chapa);

    // Techo diente de sierra (5 dientes triangulares, típico shed industrial)
    for (var d = 0; d < 5; d++) {
      var dx = -6.4 + d * 3.2;
      // Cada diente es un bloque inclinado que forma el triángulo
      var diente = B.box(g, 2.8, 0.18, 10.2, dx, 6.6, 0, chapaOsc);
      diente.rotation.z = 0.55;
      // Cara vertical del diente (el lado "shed")
      B.box(g, 0.18, 1.8, 10.2, dx + 1.4, 6.0, 0, chapa);
    }

    // =================================================================
    // 3. PORTÓN INDUSTRIAL Y MUELLE DE CARGA (la logística del complejo)
    // =================================================================
    // Portón principal (hoja metálica enrollable, bloque oscuro)
    B.box(g, 5.0, 4.2, 0.25, -1.5, 0.7, 5.1, puerta);
    // Marco del portón (ladrillo claro)
    B.box(g, 5.6, 0.5, 0.3, -1.5, 5.2, 5.1, ladrilloClaro);
    B.box(g, 0.4, 4.6, 0.3, -4.2, 0.7, 5.1, ladrilloClaro);
    B.box(g, 0.4, 4.6, 0.3, 1.2, 0.7, 5.1, ladrilloClaro);

    // Muelle de carga elevado (plataforma de hormigón frente al portón)
    B.box(g, 6.5, 0.7, 2.0, -1.5, 0.3, 6.2, hormigon);
    // Rampa de acceso de camiones
    var rampa = B.box(g, 2.5, 0.15, 2.5, 2.8, 0.5, 7.0, hormigon);
    rampa.rotation.x = -0.25;

    // =================================================================
    // 4. CHIMENEAS DE LADRILLO (la silueta inconfundible de la fábrica)
    // =================================================================
    // Chimenea 1 (alta, junto a la nave)
    B.cyl(g, 0.7, 0.9, 7.0, -5.5, 0.7, -3.5, ladrillo, 12);
    B.cyl(g, 0.75, 0.75, 0.6, -5.5, 7.7, -3.5, ladrilloOsc, 12); // banda de refuerzo
    B.cyl(g, 0.55, 0.6, 0.8, -5.5, 8.3, -3.5, ladrilloOsc, 12); // remate superior

    // Chimenea 2 (más baja, al otro lado)
    B.cyl(g, 0.6, 0.8, 5.5, 5.5, 0.7, -4.0, ladrillo, 10);
    B.cyl(g, 0.65, 0.65, 0.5, 5.5, 6.2, -4.0, ladrilloOsc, 10);
    B.cyl(g, 0.45, 0.5, 0.7, 5.5, 6.7, -4.0, ladrilloOsc, 10);

    // =================================================================
    // 5. TANQUES DE ALMACENAMIENTO (silos y depósitos, herencia agroindustrial)
    // =================================================================
    // Tanque 1 (cilíndrico vertical, junto al lateral izquierdo)
    B.cyl(g, 2.0, 2.2, 5.0, -10.5, 0.7, 1.5, tanque, 14);
    B.cone(g, 2.1, 1.0, -10.5, 5.7, 1.5, tanqueOsc, 14); // techo cónico

    // Tanque 2 (más pequeño, al fondo)
    B.cyl(g, 1.6, 1.8, 4.0, 9.5, 0.7, -3.0, tanqueOsc, 12);
    B.cone(g, 1.7, 0.8, 9.5, 4.7, -3.0, tanque, 12);

    // =================================================================
    // 6. TORRE DE PROCESOS (destilación / petroquímica, el poder energético)
    // =================================================================
    // Torre vertical esbelta (estructura metálica)
    B.cyl(g, 0.8, 1.0, 9.0, 9.0, 0.7, 3.0, acero, 10);
    // Plataformas de la torre (anillos)
    [2.0, 4.0, 6.0, 8.0].forEach(function (py) {
      B.cyl(g, 1.2, 1.2, 0.2, 9.0, py, 3.0, aceroOsc, 10);
    });
    // Cabeza de la torre (cúpula)
    B.sphere(g, 1.0, 9.0, 9.8, 3.0, aceroOsc, 0.8);

    // =================================================================
    // 7. CINTAS TRANSPORTADORAS Y TUBERÍAS (el flujo interno)
    // =================================================================
    // Cinta 1: desde la nave hacia el tanque 1 (horizontal)
    B.box(g, 5.0, 0.35, 0.6, -7.5, 5.8, 1.5, aceroOsc);
    // Cinta 2: desde el tanque 2 hacia la torre de procesos (inclinada)
    var cintaTorre = B.box(g, 4.5, 0.35, 0.6, 9.2, 5.5, 0.0, acero);
    cintaTorre.rotation.z = 0.45;

    // =================================================================
    // 8. OFICINAS Y LABORATORIO (el cerebro administrativo del complejo)
    // =================================================================
    // Edificio de oficinas adosado al lateral derecho de la nave
    B.box(g, 4.5, 3.5, 4.0, 9.5, 0.7, 5.0, ladrilloClaro);
    // Techo de teja de las oficinas
    B.box(g, 4.8, 0.5, 4.3, 9.5, 4.2, 5.0, techoTeja);
    // Ventanales de oficina (bloques emisivos)
    B.box(g, 1.0, 1.2, 0.15, 9.0, 2.5, 7.1, ventana);
    B.box(g, 1.0, 1.2, 0.15, 10.0, 2.5, 7.1, ventana);
    // Puerta de oficina
    B.box(g, 0.9, 2.0, 0.2, 9.5, 0.7, 7.0, puerta);

    // =================================================================
    // 9. CARTEL LUMINOSO "INDUSTRIA ARGENTINA" (la identidad del poder)
    // =================================================================
    // Estructura del cartel sobre la nave
    B.box(g, 12.0, 1.2, 0.3, 0, 7.8, 5.2, cartel);
    // Postes del cartel
    B.cyl(g, 0.15, 0.18, 7.8, -5.5, 0.7, 5.2, aceroOsc, 8);
    B.cyl(g, 0.15, 0.18, 7.8, 5.5, 0.7, 5.2, aceroOsc, 8);
    // Letras (bloques oscuros sobre el cartel, simulando "INDUSTRIA")
    [-4.5, -3.0, -1.5, 0, 1.5, 3.0, 4.5].forEach(function (lx) {
      B.box(g, 0.8, 0.7, 0.12, lx, 7.8, 5.35, B.mat(0x1a1a1a, 0.9, 0));
    });

    // =================================================================
    // 10. DETALLES: ESCALERAS, CAÑOS Y SEÑALIZACIÓN
    // =================================================================
    // Escalera exterior de la torre de procesos
    for (var e = 0; e < 6; e++) {
      B.box(g, 0.5, 0.15, 0.3, 9.8, 1.5 + e * 1.3, 3.0, aceroOsc);
    }

    // Caños verticales en la fachada de la nave
    [-3.0, 3.0].forEach(function (px) {
      B.cyl(g, 0.15, 0.15, 4.5, px, 0.7, 5.15, aceroOsc, 6);
    });

    // Tambores y cajones junto al muelle (logística menuda)
    B.cyl(g, 0.35, 0.35, 0.95, 3.5, 0.7, 5.5, aceroOsc, 8);
    B.box(g, 1.0, 0.8, 1.0, -5.0, 0.7, 6.5, ladrilloClaro);

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('kiosco-figuritas', {
      label: 'Complejo Industrial Argentino · poder industrial',
      powerGroupId: 'industria',
      footprint: { w: 28, d: 20, h: 16 },
      mount: mount
    });
  }
})(window);
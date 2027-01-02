// js/world/places/cueva-libertino.js — Central agrícola argentina.
// Rediseño inspirado en el complejo agroexportador del Gran Rosario
// (Santa Fe, Argentina): batería de silos, elevador de granos, cintas
// transportadoras, muelle y buque cerealero. El poder del campo argentino.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // --- Paleta de materiales (terminal agroexportadora) ---
    var hormigon     = B.mat(0xa8a49a, 0.95, 0);        // piso y bases
    var hormigonOsc  = B.mat(0x8a867c, 0.95, 0);        // contrapiso
    var acero        = B.mat(0x8a9098, 0.6, 0.5);       // silos y estructuras metálicas
    var aceroOsc     = B.mat(0x5a6068, 0.65, 0.55);     // sombras y refuerzos
    var chapa         = B.mat(0xb8b0a0, 0.7, 0.35);      // techos y galerías
    var granoAmarillo = B.mat(0xe0b83a, 0.9, 0);         // maíz
    var granoVerde    = B.mat(0x6a8a3a, 0.9, 0);         // soja
    var granoRojo     = B.mat(0xc86a3a, 0.9, 0);         // trigo / girasol
    var agua          = B.mat(0x3a6a8a, 0.3, 0.1);       // río
    var casco         = B.mat(0x2a2a2a, 0.8, 0.2);       // casco del buque
    var rojo          = B.mat(0xc53a27, 0.85, 0);        // detalles y señalización

    // =================================================================
    // 1. PLATAFORMA PORTUARIA (hormigón, base de todo el complejo)
    // =================================================================
    B.box(g, 28, 0.4, 22, 0, 0, 0, hormigon);
    // Contrapiso elevado en la zona de silos
    B.box(g, 16, 0.5, 14, -4, 0.4, 0, hormigonOsc);

    // =================================================================
    // 2. BATERÍA DE SILOS (el corazón del poder agrícola)
    // =================================================================
    // Silos verticales: 3 hileras x 4 columnas, cada uno de 6 de alto
    for (var fila = 0; fila < 3; fila++) {
      for (var col = 0; col < 4; col++) {
        var sx = -10 + col * 3.2;
        var sz = -4 + fila * 3.2;
        // Cuerpo del silo (cilindro metálico)
        B.cyl(g, 1.2, 1.3, 6.0, sx, 0.9, sz, acero, 12);
        // Techo cónico del silo
        B.cone(g, 1.4, 1.2, sx, 6.9, sz, aceroOsc, 12);
        // Aro de refuerzo superior
        B.cyl(g, 1.35, 1.35, 0.2, sx, 5.8, sz, aceroOsc, 12);
      }
    }

    // =================================================================
    // 3. ELEVADOR DE GRANOS (torre principal, más alta que los silos)
    // =================================================================
    // Torre del elevador (estructura metálica revestida)
    B.box(g, 3.0, 9.0, 3.0, -4, 1.0, 2.5, acero);
    // Cuerpo superior más esbelto
    B.box(g, 2.2, 2.5, 2.2, -4, 10.0, 2.5, aceroOsc);
    // Cabina de control en la cima (vidrio)
    B.box(g, 1.8, 1.2, 1.8, -4, 12.2, 2.5, B.mat(0x8ac0d8, 0.3, 0.2));
    // Antena / pararrayos
    B.box(g, 0.12, 2.5, 0.12, -4, 13.6, 2.5, aceroOsc);

    // =================================================================
    // 4. CINTAS TRANSPORTADORAS (conectan silos, elevador y muelle)
    // =================================================================
    // Cinta 1: desde la batería de silos hasta el elevador (horizontal)
    B.box(g, 7.0, 0.35, 0.6, -7.5, 7.2, 2.5, chapa);
    // Cinta 2: desde el elevador hasta el muelle (inclinada hacia el río)
    var cintaMuelle = B.box(g, 8.0, 0.35, 0.6, 0.5, 9.0, 2.5, chapa);
    cintaMuelle.rotation.z = -0.35;
    // Cinta 3: desde los silos hacia la zona de camiones (horizontal)
    B.box(g, 6.0, 0.35, 0.6, -7.5, 5.0, 5.5, chapa);

    // =================================================================
    // 5. MUELLE Y BUQUE CEREALERO (la salida al mundo)
    // =================================================================
    // Muelle de hormigón que se interna en el río
    B.box(g, 8.0, 0.6, 5.0, 10, 0.2, 8.0, hormigon);
    // Pilotes del muelle (columnas sumergidas)
    [[7, 6.5], [7, 9.5], [13, 6.5], [13, 9.5]].forEach(function (p) {
      B.cyl(g, 0.3, 0.3, 2.0, p[0], -1.0, p[1], hormigonOsc, 8);
    });

    // Buque cerealero (casco y superestructura)
    // Casco principal (granelero)
    B.box(g, 2.5, 1.8, 9.0, 15, 0.3, 8.0, casco);
    // Proa redondeada (bloque)
    B.box(g, 2.0, 1.2, 2.0, 15, 0.9, 12.8, casco);
    // Superestructura (puente de mando)
    B.box(g, 2.2, 1.8, 1.8, 15, 2.2, 4.5, B.mat(0xd8d0c0, 0.8, 0.1));
    // Chimenea
    B.cyl(g, 0.25, 0.3, 1.2, 15, 3.2, 4.0, rojo, 8);
    // Bodegas abiertas (granos visibles)
    B.box(g, 1.8, 0.4, 5.0, 15, 1.5, 8.0, granoAmarillo);
    // Línea de flotación (detalle rojo en el casco)
    B.box(g, 2.6, 0.2, 9.2, 15, 0.0, 8.0, rojo);

    // =================================================================
    // 6. ZONA DE ACOPIO Y CAMIONES (la logística del interior)
    // =================================================================
    // Galpón de acopio (estructura simple)
    B.box(g, 6.0, 3.5, 5.0, -11, 1.2, -8.0, acero);
    B.box(g, 6.4, 0.4, 5.4, -11, 4.9, -8.0, chapa);
    // Portón oscuro del galpón
    B.box(g, 2.5, 2.8, 0.2, -11, 1.2, -5.4, B.mat(0x1a1612, 0.9, 0));

    // Camiones cerealeros (bloques simplificados)
    // Camión 1 (junto al galpón)
    B.box(g, 2.2, 1.0, 1.2, -6.5, 1.2, -8.0, B.mat(0xd8d0c0, 0.8, 0.1)); // acoplado
    B.box(g, 0.9, 0.9, 1.1, -5.0, 1.1, -8.0, rojo);                       // cabina
    // Camión 2 (en la zona de carga)
    B.box(g, 2.2, 1.0, 1.2, 4.5, 1.2, -8.0, B.mat(0xd8d0c0, 0.8, 0.1));
    B.box(g, 0.9, 0.9, 1.1, 6.0, 1.1, -8.0, B.mat(0x2a5a8a, 0.8, 0.1));

    // =================================================================
    // 7. CAMPOS DE CULTIVO (el origen de la riqueza)
    // =================================================================
    // Franjas de cultivo al fondo del complejo (soja y maíz)
    for (var c = 0; c < 6; c++) {
      // Franja de soja (verde)
      B.box(g, 2.2, 0.3, 1.2, -16 + c * 2.6, 0.55, -13, granoVerde);
      // Franja de maíz (amarillo)
      B.box(g, 2.2, 0.3, 1.2, -16 + c * 2.6, 0.55, -15, granoAmarillo);
    }

    // =================================================================
    // 8. DETALLES: TUBOS, ESCALERAS Y SEÑALIZACIÓN
    // =================================================================
    // Tuberías de carga entre silos y elevador
    B.cyl(g, 0.25, 0.25, 5.0, -8, 4.0, 2.5, aceroOsc, 8).rotation.z = Math.PI / 2;
    B.cyl(g, 0.25, 0.25, 4.0, -8, 4.0, 5.5, aceroOsc, 8).rotation.z = Math.PI / 2;

    // Escalera exterior del elevador (bloques)
    for (var e = 0; e < 8; e++) {
      B.box(g, 0.5, 0.15, 0.3, -5.6, 1.5 + e * 1.1, 2.5, aceroOsc);
    }

    // Cartel de la terminal (sobre la entrada)
    B.box(g, 4.0, 0.8, 0.2, 0, 4.5, 10.5, B.mat(0xd8b83a, 0.6, 0.1, 0xd8b83a, 0.3));
    // Postes del cartel
    B.cyl(g, 0.1, 0.1, 4.5, -1.8, 0, 10.5, aceroOsc, 6);
    B.cyl(g, 0.1, 0.1, 4.5, 1.8, 0, 10.5, aceroOsc, 6);

    // =================================================================
    // 9. RÍO (lámina de agua que recibe al buque)
    // =================================================================
    B.box(g, 14, 0.08, 12, 12, 0.02, 8, agua);

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('cueva-libertino', {
      label: 'Central agrícola · Terminal agroexportadora del Gran Rosario',
      powerGroupId: 'agro',
      footprint: { w: 30, d: 24, h: 15 },
      mount: mount
    });
  }
})(window);
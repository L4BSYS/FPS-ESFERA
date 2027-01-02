// js/world/places/lujania.js — Lujania: poder religioso (la Basílica y la Fe).
// Rediseño inspirado en la Basílica Nacional de Nuestra Señora de Luján (Argentina).
// Estilo: neogótico simplificado en bloques, con piedra rosada, torres simétricas,
// agujas, cruces doradas, rosetón y portales ojivales.

(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;

    var g = B.groupAt(ctx);

    // --- Paleta de materiales (estilo Basílica de Luján) ---
    var rosa       = B.mat(0xd8b8a8, 0.92, 0);      // piedra rosada característica
    var rosaOscuro = B.mat(0xb89a8a, 0.95, 0);      // piedra rosada en sombra
    var piedraGris = B.mat(0x9a8a7a, 0.95, 0);      // contrafuertes y detalles
    var techo      = B.mat(0x5a3a2a, 0.85, 0.1);    // techumbre de pizarra oscura
    var oscuro     = B.mat(0x1a1612, 0.9, 0);       // vanos de puertas
    var dorado     = B.mat(0xd4af37, 0.3, 0.7, 0xd4af37, 0.6); // cruces y remates
    var vitral     = B.mat(0xffb84d, 0.45, 0, 0xff9933, 0.9);  // rosetón y vitrales
    var vitralAzul = B.mat(0x6a9ac0, 0.45, 0, 0x4a7aa0, 0.7);  // vitrales secundarios

    // =================================================================
    // 1. NAVE PRINCIPAL (cuerpo alargado, planta de cruz latina)
    // =================================================================
    // Nave central: 8 de ancho x 12 de largo x 7 de alto
    B.box(g, 8, 7, 12, 0, 0, 0, rosa);
    // Techo escalonado de la nave (3 niveles para dar altura gótica)
    B.box(g, 5.5, 1.2, 11.6, 0, 7, 0, techo);
    B.box(g, 3.5, 1.0, 10.8, 0, 8.2, 0, techo);
    B.box(g, 1.8, 0.8, 9.5, 0, 9.2, 0, techo);

    // Naves laterales más bajas (a ambos lados)
    B.box(g, 2.2, 5, 10.5, -5.1, 0, -0.3, rosaOscuro);
    B.box(g, 2.2, 5, 10.5, 5.1, 0, -0.3, rosaOscuro);
    // Techos inclinados de naves laterales (bloques)
    B.box(g, 2.6, 0.8, 10.5, -5.1, 5, -0.3, techo);
    B.box(g, 2.6, 0.8, 10.5, 5.1, 5, -0.3, techo);

    // =================================================================
    // 2. FACHADA PRINCIPAL (tripartita, con dos torres simétricas)
    // =================================================================
    // Cuerpo central de la fachada (entre las torres)
    B.box(g, 3.6, 8.5, 0.8, 0, 0, 6.1, rosa);
    // Rosetón central (vitral circular) sobre el portal mayor
    B.cyl(g, 1.1, 1.1, 0.2, 0, 5.5, 6.4, vitral, 16, Math.PI / 2);
    // Marco del rosetón (anillo de piedra)
    B.cyl(g, 1.3, 1.3, 0.15, 0, 5.5, 6.35, piedraGris, 16, Math.PI / 2);

    // Tres portales en la base (arcos ojivales simplificados)
    // Portal central (mayor)
    B.box(g, 1.8, 3.2, 0.5, 0, 0, 6.5, oscuro);
    B.box(g, 1.4, 2.6, 0.2, 0, 0, 6.75, oscuro);
    // Portales laterales
    B.box(g, 1.0, 2.2, 0.4, -2.4, 0, 6.5, oscuro);
    B.box(g, 1.0, 2.2, 0.4, 2.4, 0, 6.5, oscuro);

    // =================================================================
    // 3. TORRES CAMPANARIO (dos torres de 106 m en la realidad,
    //    aquí escaladas a ~16 unidades de altura para el juego)
    // =================================================================
    // Torre izquierda (oeste)
    B.box(g, 3.0, 14, 3.0, -4.8, 0, 5.0, rosa);
    // Cuerpo superior de la torre (más esbelto)
    B.box(g, 2.2, 3.0, 2.2, -4.8, 14, 5.0, rosaOscuro);
    // Aguja (chapitel) cónica
    B.cone(g, 2.0, 4.5, -4.8, 17, 5.0, techo, 8);
    // Pináculo dorado en la punta
    B.cone(g, 0.3, 1.2, -4.8, 21.5, 5.0, dorado, 6);
    // Cruz monumental en la cima
    B.box(g, 0.12, 1.8, 0.12, -4.8, 23.2, 5.0, dorado);
    B.box(g, 1.0, 0.12, 0.12, -4.8, 23.7, 5.0, dorado);

    // Torre derecha (este) — simétrica
    B.box(g, 3.0, 14, 3.0, 4.8, 0, 5.0, rosa);
    B.box(g, 2.2, 3.0, 2.2, 4.8, 14, 5.0, rosaOscuro);
    B.cone(g, 2.0, 4.5, 4.8, 17, 5.0, techo, 8);
    B.cone(g, 0.3, 1.2, 4.8, 21.5, 5.0, dorado, 6);
    B.box(g, 0.12, 1.8, 0.12, 4.8, 23.2, 5.0, dorado);
    B.box(g, 1.0, 0.12, 0.12, 4.8, 23.7, 5.0, dorado);

    // =================================================================
    // 4. CRUCERO Y CÚPULA (sobre el encuentro de naves)
    // =================================================================
    // Cuerpo del crucero (más ancho que la nave)
    B.box(g, 6, 7.5, 4, 0, 0, -1.5, rosa);
    // Techo del crucero
    B.box(g, 4.5, 1.2, 3.6, 0, 7.5, -1.5, techo);
    // Cúpula octogonal (tambor + cúpula)
    B.cyl(g, 1.8, 1.8, 2.5, 0, 8.5, -1.5, rosaOscuro, 8);
    B.cone(g, 2.0, 1.8, 0, 11, -1.5, techo, 8);
    // Linterna y cruz en la cúpula
    B.cyl(g, 0.5, 0.5, 1.0, 0, 12.5, -1.5, dorado, 8);
    B.box(g, 0.1, 1.2, 0.1, 0, 13.8, -1.5, dorado);
    B.box(g, 0.6, 0.1, 0.1, 0, 14.2, -1.5, dorado);

    // =================================================================
    // 5. ÁBSIDE Y DEAMBULATORIO (parte trasera)
    // =================================================================
    // Ábside semicircular (bloque poligonal)
    B.cyl(g, 3.0, 3.0, 5.5, 0, 0, -6.5, rosa, 12);
    // Techo del ábside
    B.cone(g, 3.2, 1.5, 0, 5.5, -6.5, techo, 12);
    // Capillas radiantes (pequeños bloques alrededor del ábside)
    for (var i = 0; i < 5; i++) {
      var ang = (i - 2) * 0.45;
      var cx = Math.sin(ang) * 3.4;
      var cz = -6.5 + Math.cos(ang) * 3.4;
      B.box(g, 1.2, 3.5, 1.2, cx, 0, cz, rosaOscuro);
    }

    // =================================================================
    // 6. DETALLES: VITRALES, PINÁCULOS Y CONTRAFUERTES
    // =================================================================
    // Vitrales en las naves laterales (pequeños bloques emisivos)
    for (var j = -4; j <= 4; j += 2) {
      B.box(g, 0.3, 1.8, 0.8, -6.3, 2.5, j, vitralAzul);
      B.box(g, 0.3, 1.8, 0.8, 6.3, 2.5, j, vitralAzul);
    }

    // Pináculos en las esquinas de la fachada (remates puntiagudos)
    [-4.8, 4.8].forEach(function (tx) {
      [-1.5, 1.5].forEach(function (tz) {
        B.cone(g, 0.4, 1.2, tx, 14.8, 5.0 + tz, piedraGris, 6);
      });
    });

    // Contrafuertes laterales (bloques inclinados simplificados)
    for (var k = -3; k <= 3; k += 2) {
      B.box(g, 0.8, 4.5, 0.8, -6.0, 0, k, piedraGris);
      B.box(g, 0.8, 4.5, 0.8, 6.0, 0, k, piedraGris);
    }

    // Escalinata de acceso (3 peldaños de piedra rosada)
    B.box(g, 4.0, 0.3, 1.2, 0, 0, 7.3, rosaOscuro);
    B.box(g, 3.4, 0.3, 0.9, 0, 0.3, 7.1, rosa);
    B.box(g, 2.8, 0.3, 0.6, 0, 0.6, 6.9, rosa);

    // =================================================================
    // 7. FAROLES Y DETALLES DE ILUMINACIÓN
    // =================================================================
    // Faroles en la fachada (pequeños bloques emisivos)
    B.box(g, 0.2, 0.5, 0.2, -2.8, 4.2, 6.4, vitral);
    B.box(g, 0.2, 0.5, 0.2, 2.8, 4.2, 6.4, vitral);

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('lujania', {
      label: 'Lujania · Basílica de Nuestra Señora de Luján (neogótico)',
      powerGroupId: 'religioso',
      footprint: { w: 16, d: 18, h: 24 },
      mount: mount
    });
  }
})(window);
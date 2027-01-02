// js/world/places/feria-pandora.js — Feria de Pandora: comerciantes.
// Rediseño inspirado en La Salada (Ingeniero Budge, Lomas de Zamora, Argentina).
// Estilo: galpón ferial techado, pasillos estrechos, puestos metálicos modulares,
// toldos de colores, mercadería apilada (ropa, camisetas, cajas) y cartelería popular.

(function (global) {
  'use strict';

  // Paleta de toldos y lonas (colores saturados y variados, típicos de La Salada)
  var TOLDOS = [
    0xc53a27, // rojo
    0x3a7a4a, // verde
    0xd8b83a, // amarillo
    0x2a5a8a, // azul
    0x8a3a6a, // magenta
    0xd87a2a  // naranja
  ];

  // Materiales base compartidos
  var METAL_ESTRUCTURA = 0x8a8a8a;
  var METAL_OSCURO = 0x4a4a4a;
  var MADERA = 0x7a5230;
  var MADERA_OSCURA = 0x3a2a1a;
  var LIENZO_BLANCO = 0xe8e0d0;
  var CAJA_CARTON = 0xb89a6a;

  // ---------------------------------------------------------------
  // MÓDULO DE PUESTO (estructura metálica + mostrador + mercadería)
  // ---------------------------------------------------------------
  function puesto(B, parent, x, z, rotY, colorToldo, variante) {
    var p = new THREE.Group();
    p.position.set(x, 0, z);
    p.rotation.y = rotY;
    parent.add(p);

    var toldoMat = B.mat(colorToldo, 0.85, 0);
    var metalMat = B.mat(METAL_ESTRUCTURA, 0.7, 0.3);
    var metalOscMat = B.mat(METAL_OSCURO, 0.8, 0.4);
    var maderaMat = B.mat(MADERA, 0.9, 0);
    var maderaOscMat = B.mat(MADERA_OSCURA, 0.9, 0);

    // 1. Estructura metálica: 4 postes verticales
    [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]].forEach(function (pos) {
      B.cyl(p, 0.06, 0.06, 2.6, pos[0], 0, pos[1], metalOscMat, 6);
    });

    // 2. Techo fijo de chapa (estructura móvil, como en La Salada)
    B.box(p, 2.8, 0.08, 1.8, 0, 2.6, 0, metalMat);

    // 3. Toldo/lona frontal (color variable) ligeramente inclinado
    var toldo = B.box(p, 2.9, 0.06, 0.7, 0, 2.55, 0.9, toldoMat);
    toldo.rotation.x = -0.15;

    // 4. Mostrador (tabla de madera sobre caballetes metálicos)
    B.box(p, 2.2, 0.08, 0.7, 0, 0.85, 0.3, maderaMat);
    // Caballetes (patas)
    [[-0.9, 0.3], [0.9, 0.3]].forEach(function (pos) {
      B.box(p, 0.08, 0.85, 0.08, pos[0], 0, pos[1], metalOscMat);
    });

    // 5. Mercadería apilada sobre el mostrador (varía según variante)
    if (variante === 0) {
      // Ropa doblada (bloques de colores)
      B.box(p, 0.6, 0.25, 0.5, -0.6, 0.9, 0.3, B.mat(0x3a6a9a, 0.9, 0));
      B.box(p, 0.5, 0.3, 0.45, 0.1, 0.9, 0.35, B.mat(0xc53a27, 0.9, 0));
      B.box(p, 0.7, 0.2, 0.4, 0.7, 0.9, 0.25, B.mat(0x4a7a3a, 0.9, 0));
    } else if (variante === 1) {
      // Camisetas de fútbol colgadas (planos verticales)
      B.box(p, 0.45, 0.7, 0.05, -0.5, 1.4, 0.6, B.mat(0xffffff, 0.9, 0));
      B.box(p, 0.45, 0.7, 0.05, 0.1, 1.4, 0.6, B.mat(0x2a5a8a, 0.9, 0));
      B.box(p, 0.45, 0.7, 0.05, 0.7, 1.4, 0.6, B.mat(0xc53a27, 0.9, 0));
    } else {
      // Cajas y bolsos apilados
      B.box(p, 0.5, 0.4, 0.4, -0.5, 0.9, 0.3, B.mat(CAJA_CARTON, 0.9, 0));
      B.box(p, 0.4, 0.35, 0.35, 0.1, 0.9, 0.25, B.mat(0x8a6a4a, 0.9, 0));
      B.box(p, 0.6, 0.3, 0.5, 0.6, 0.9, 0.3, B.mat(0x2a2a2a, 0.9, 0));
    }

    // 6. Cajones al costado (almacenamiento)
    B.box(p, 0.7, 0.6, 0.6, 1.6, 0, 0.2, maderaOscMat);
    B.box(p, 0.6, 0.5, 0.55, 1.55, 0.6, 0.15, maderaMat);

    // 7. Cartel del puesto (pequeño panel con "oferta")
    B.box(p, 1.2, 0.3, 0.05, 0, 2.2, 0.95, B.mat(0xd8b83a, 0.7, 0, 0xd8b83a, 0.2));
  }

  // ---------------------------------------------------------------
  // MONTAJE PRINCIPAL: GALPÓN FERIAL CON PASILLOS Y PUESTOS
  // ---------------------------------------------------------------
  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);

    // Materiales del galpón
    var chapaTecho = B.mat(0x6a6a6a, 0.8, 0.2);
    var chapaPared = B.mat(0x8a8a8a, 0.85, 0.1);
    var pisoHormigon = B.mat(0x9a9a9a, 0.95, 0);
    var vigaMetal = B.mat(0x4a4a4a, 0.75, 0.3);

    // 1. PISO DEL GALPÓN (hormigón)
    B.box(g, 24, 0.15, 18, 0, 0, 0, pisoHormigon);

    // 2. ESTRUCTURA DEL GALPÓN (columnas y vigas perimetrales)
    // Columnas metálicas en el perímetro
    var colsX = [-10, -5, 0, 5, 10];
    var colsZ = [-7.5, 0, 7.5];
    colsX.forEach(function (cx) {
      colsZ.forEach(function (cz) {
        if (Math.abs(cx) === 10 || Math.abs(cz) === 7.5) {
          B.cyl(g, 0.18, 0.2, 5.0, cx, 0, cz, vigaMetal, 8);
        }
      });
    });

    // 3. TECHO DE CHAPA (dos aguas, simplificado en bloques)
    // Ala izquierda del techo
    var techoIzq = B.box(g, 12.5, 0.12, 16, -5.8, 5.0, 0, chapaTecho);
    techoIzq.rotation.z = 0.12;
    // Ala derecha del techo
    var techoDer = B.box(g, 12.5, 0.12, 16, 5.8, 5.0, 0, chapaTecho);
    techoDer.rotation.z = -0.12;
    // Cumbrera (viga central)
    B.box(g, 0.3, 0.3, 16, 0, 5.7, 0, vigaMetal);

    // 4. PAREDES LATERALES Y FONDO (chapa acanalada, bloques)
    B.box(g, 0.2, 4.0, 16, -11.5, 2.0, 0, chapaPared); // pared izquierda
    B.box(g, 0.2, 4.0, 16, 11.5, 2.0, 0, chapaPared);  // pared derecha
    B.box(g, 23, 4.0, 0.2, 0, 2.0, -8.5, chapaPared);  // pared del fondo

    // 5. PASILLOS Y PUESTOS (la esencia de La Salada)
    // Pasillo central (más ancho) y pasillos laterales
    // Los puestos se organizan en dos hileras por pasillo, mirando al centro

    // Hilera izquierda del pasillo central (mirando hacia +X)
    var coloresUsados = 0;
    for (var i = 0; i < 4; i++) {
      var zPos = -6 + i * 3.5;
      puesto(B, g, -3.5, zPos, Math.PI / 2, TOLDOS[coloresUsados % TOLDOS.length], i % 3);
      coloresUsados++;
    }
    // Hilera derecha del pasillo central (mirando hacia -X)
    for (var j = 0; j < 4; j++) {
      var zPos2 = -6 + j * 3.5;
      puesto(B, g, 3.5, zPos2, -Math.PI / 2, TOLDOS[coloresUsados % TOLDOS.length], (j + 1) % 3);
      coloresUsados++;
    }

    // Pasillo lateral izquierdo (puestos contra la pared)
    for (var k = 0; k < 4; k++) {
      var zPos3 = -6 + k * 3.5;
      puesto(B, g, -9.0, zPos3, Math.PI / 2, TOLDOS[coloresUsados % TOLDOS.length], (k + 2) % 3);
      coloresUsados++;
    }

    // Pasillo lateral derecho (puestos contra la pared)
    for (var m = 0; m < 4; m++) {
      var zPos4 = -6 + m * 3.5;
      puesto(B, g, 9.0, zPos4, -Math.PI / 2, TOLDOS[coloresUsados % TOLDOS.length], m % 3);
      coloresUsados++;
    }

    // 6. CARTEL PRINCIPAL DE LA SALADA (sobre la entrada)
    var cartelMat = B.mat(0xd8b83a, 0.6, 0.1, 0xd8b83a, 0.3);
    // Estructura del cartel
    B.box(g, 6.0, 1.2, 0.3, 0, 4.5, 9.0, cartelMat);
    // Postes del cartel
    B.cyl(g, 0.12, 0.14, 4.5, -2.8, 0, 9.0, vigaMetal, 8);
    B.cyl(g, 0.12, 0.14, 4.5, 2.8, 0, 9.0, vigaMetal, 8);
    // Letras (bloques oscuros sobre el cartel)
    B.box(g, 0.6, 0.6, 0.1, -1.8, 4.5, 9.15, B.mat(0x1a1a1a, 0.9, 0));
    B.box(g, 0.6, 0.6, 0.1, -0.6, 4.5, 9.15, B.mat(0x1a1a1a, 0.9, 0));
    B.box(g, 0.6, 0.6, 0.1, 0.6, 4.5, 9.15, B.mat(0x1a1a1a, 0.9, 0));
    B.box(g, 0.6, 0.6, 0.1, 1.8, 4.5, 9.15, B.mat(0x1a1a1a, 0.9, 0));

    // 7. DETALLES: LUCES COLGANTES Y CORTINAS DE NYLON
    // Bombillas colgantes (esferas emisivas)
    for (var lx = -8; lx <= 8; lx += 4) {
      for (var lz = -5; lz <= 5; lz += 5) {
        B.sphere(g, 0.15, lx, 4.2, lz, B.mat(0xffe8a0, 0.3, 0, 0xffe8a0, 0.9), 0.8);
      }
    }

    // Cortinas de nylon transparente en algunos puestos (separación)
    // (Representadas como planos semi-transparentes, aunque el helper no soporta transparencia directa;
    // se simulan con bloques muy finos de color claro)
    B.box(g, 2.0, 1.8, 0.03, -3.5, 1.5, -4.5, B.mat(0xd8e8f0, 0.2, 0, 0xd8e8f0, 0.3));
    B.box(g, 2.0, 1.8, 0.03, 3.5, 1.5, 1.0, B.mat(0xd8e8f0, 0.2, 0, 0xd8e8f0, 0.3));

    // 8. BASE DEL GALPÓN (zócalo de hormigón)
    B.box(g, 23.5, 0.3, 17.5, 0, -0.15, 0, B.mat(0x7a7a7a, 0.95, 0));

    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('feria-pandora', {
      label: 'Feria de Pandora · La Salada (mercado popular argentino)',
      powerGroupId: 'comercial',
      footprint: { w: 24, d: 18, h: 6 },
      mount: mount
    });
  }
})(window);
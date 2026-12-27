// js/world/places/guarida-del-gato.js — Guarida de El Gato: financistas y bancarios.
// Monumento: bóveda-búnker de hormigón con puerta de caja fuerte.
(function (global) {
  'use strict';

  function mount(ctx) {
    var B = ctx.helpers;
    if (!B) return null;
    var g = B.groupAt(ctx);
    var concrete = B.mat(0x4a4d52, 0.95, 0.05);
    var concreteDark = B.mat(0x35383d, 0.95, 0.05);
    var steel = B.mat(0x8a8f94, 0.35, 0.8);
    var gold = B.mat(0xd4af37, 0.3, 0.7, 0xd4af37, 0.5);
    var dark = B.mat(0x14161a, 0.9, 0.2);

    // Masa principal y zócalo.
    B.box(g, 11, 5, 8, 0, 0, 0, concrete);
    B.box(g, 12, 0.8, 9, 0, 0, 0, concreteDark);
    B.box(g, 11.6, 0.5, 8.6, 0, 5.0, 0, concreteDark);
    // Puerta de bóveda circular al frente (+Z local).
    B.cyl(g, 1.9, 1.9, 0.35, 0, 1.9, 4.1, steel, 20, Math.PI / 2);
    B.cyl(g, 1.35, 1.35, 0.3, 0, 1.9, 4.35, dark, 20, Math.PI / 2);
    B.cyl(g, 0.4, 0.4, 0.45, 0, 1.9, 4.5, gold, 12, Math.PI / 2);
    // Volante de la bóveda (anillo).
    var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 20), steel);
    wheel.position.set(0, 1.9, 4.62);
    wheel.castShadow = true;
    g.add(wheel);
    // Columnas laterales y banda dorada superior.
    B.box(g, 0.9, 5, 0.9, -5.4, 0, 3.6, concreteDark);
    B.box(g, 0.9, 5, 0.9, 5.4, 0, 3.6, concreteDark);
    B.box(g, 9, 0.7, 0.15, 0, 4.4, 4.05, B.mat(0x2a4a7a, 0.5, 0.2, 0x2a4a7a, 0.4));
    // Troneras oscuras laterales.
    B.box(g, 1.6, 0.5, 0.15, -3.4, 3.4, 4.02, dark);
    B.box(g, 1.6, 0.5, 0.15, 3.4, 3.4, 4.02, dark);
    return g;
  }

  if (global.LaGrietaPlaceMonuments) {
    global.LaGrietaPlaceMonuments.register('guarida-del-gato', {
      label: 'Guarida de El Gato · financistas y bancarios',
      footprint: { w: 12, d: 9, h: 6 },
      mount: mount
    });
  }
})(window);

// js/world/places/base.js — Base de monumentos de lugares canónicos.
// Cada lugar no-capital tiene su archivo en esta carpeta (lujania.js,
// capitolio.js, ...) que registra un def { mount(ctx) } vía
// LaGrietaPlaceMonuments.register. El host monta el monumento del lugar
// actual si su doc declara `script` (worldPlaces). Acá: helpers de
// construcción procedural, registro, montaje con collider y limpieza.
//
// v2 — Sistema de colisiones opt-out + filtro automático de decoraciones +
//      collider explícito (def.collider / B.collider). 100% backward compatible.
(function (global) {
  'use strict';

  var registry = {};
  var mounted = null;
  var matCache = {};

  function mat(hex, rough, metal, emissiveHex, emissiveI) {
    var key = [hex, rough != null ? rough : 0.9, metal || 0,
      emissiveHex || 0, emissiveI || 0].join('|');
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough != null ? rough : 0.9,
      metalness: metal || 0,
      emissive: emissiveHex || 0x000000,
      emissiveIntensity: emissiveI || 0
    });
    matCache[key] = m;
    return m;
  }

  // ─────────────────────────────────────────────────────────────
  // Helpers — todos aceptan `opts` opcional como último argumento.
  //   opts.collide === false  → mesh decorativo, nunca colisiona
  //   opts.collider === true  → mesh colisionador, salta filtros de tamaño
  // ─────────────────────────────────────────────────────────────
  function _flags(opts) {
    if (!opts) return { isCollider: true, isColliderProxy: false };
    return {
      isCollider: opts.collide !== false,
      isColliderProxy: !!opts.collider
    };
  }

  // y = base del volumen (igual que office-building): el centro queda en y+h/2.
  function box(parent, w, h, d, x, y, z, material, rotY, opts) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y + h / 2, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    var f = _flags(opts);
    mesh.userData.isCollider = f.isCollider;
    mesh.userData.isColliderProxy = f.isColliderProxy;
    mesh.userData.dims = { w: w, h: h, d: d };
    parent.add(mesh);
    return mesh;
  }

  function cyl(parent, rTop, rBot, h, x, y, z, material, seg, rotX, rotZ, opts) {
    var mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, h, seg || 10), material);
    mesh.position.set(x, y + h / 2, z);
    if (rotX) mesh.rotation.x = rotX;
    if (rotZ) mesh.rotation.z = rotZ;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    var f = _flags(opts);
    mesh.userData.isCollider = f.isCollider;
    mesh.userData.isColliderProxy = f.isColliderProxy;
    var rMax = Math.max(rTop, rBot);
    mesh.userData.dims = { w: rMax * 2, h: h, d: rMax * 2 };
    parent.add(mesh);
    return mesh;
  }

  function cone(parent, r, h, x, y, z, material, seg, opts) {
    var mesh = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, seg || 10), material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    var f = _flags(opts);
    mesh.userData.isCollider = f.isCollider;
    mesh.userData.isColliderProxy = f.isColliderProxy;
    mesh.userData.dims = { w: r * 2, h: h, d: r * 2 };
    parent.add(mesh);
    return mesh;
  }

  function sphere(parent, r, x, y, z, material, scaleY, opts) {
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), material);
    mesh.position.set(x, y, z);
    if (scaleY && scaleY !== 1) mesh.scale.y = scaleY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    var f = _flags(opts);
    mesh.userData.isCollider = f.isCollider;
    mesh.userData.isColliderProxy = f.isColliderProxy;
    mesh.userData.dims = { w: r * 2, h: r * 2 * (scaleY || 1), d: r * 2 };
    parent.add(mesh);
    return mesh;
  }

  // Caja de colisión invisible: siempre se incluye, salta todos los filtros.
  // Usala para definir el volumen sólido de un monumento sin depender de la
  // geometría visual. Es la forma recomendada de "compartir" visual y colisión.
  function collider(parent, w, h, d, x, y, z, rotY) {
    var mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    mesh.position.set(x, y + h / 2, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.userData.isCollider = true;
    mesh.userData.isColliderProxy = true;
    mesh.userData.dims = { w: w, h: h, d: d };
    parent.add(mesh);
    return mesh;
  }

  // Desactiva la colisión de un mesh ya creado.
  function noCollide(mesh) {
    if (mesh && mesh.userData) {
      mesh.userData.isCollider = false;
      mesh.userData.isColliderProxy = false;
    }
    return mesh;
  }

  // Desactiva la colisión de todos los meshes de un grupo.
  function noCollideGroup(group) {
    if (!group) return group;
    group.traverse(function (o) {
      if (o && o.userData) {
        o.userData.isCollider = false;
        o.userData.isColliderProxy = false;
      }
    });
    return group;
  }

  function seededRand(seedStr) {
    var h = 2166136261;
    var s = String(seedStr || 'place');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h >>>= 0;
    return function () {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      h ^= h >>> 13;
      h = Math.imul(h ^ (h >>> 16), 3266489917);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  }

  function groupAt(ctx) {
    var g = new THREE.Group();
    var x = (ctx && typeof ctx.x === 'number') ? ctx.x : 0;
    var z = (ctx && typeof ctx.z === 'number') ? ctx.z : 0;
    g.position.set(x, 0, z);
    g.rotation.y = (ctx && typeof ctx.rotY === 'number') ?
      ctx.rotY : Math.atan2(-x, -z);
    return g;
  }

  var helpers = {
    mat: mat,
    box: box,
    cyl: cyl,
    cone: cone,
    sphere: sphere,
    collider: collider,
    noCollide: noCollide,
    noCollideGroup: noCollideGroup,
    seededRand: seededRand,
    groupAt: groupAt
  };

  function register(id, def) {
    if (!id || !def || typeof def.mount !== 'function') return false;
    registry[String(id)] = def;
    return true;
  }

  function moduleIdForScript(script) {
    var m = /([a-z0-9_-]+)\.js$/i.exec(String(script || ''));
    return m ? m[1].toLowerCase() : null;
  }

  function clearPlaceMonuments() {
    if (!mounted) return;
    try {
      if (typeof collidableObjects !== 'undefined') {
        var cols = mounted.colliders && mounted.colliders.length ? mounted.colliders :
          (mounted.collider ? [mounted.collider] : []);
        cols.forEach(function (c) {
          var ci = collidableObjects.indexOf(c);
          if (ci > -1) collidableObjects.splice(ci, 1);
        });
      }
    } catch (e) {}
    try {
      if (mounted.group && mounted.group.parent) {
        mounted.group.parent.remove(mounted.group);
      }
      if (mounted.group) {
        mounted.group.traverse(function (o) {
          if (o && o.geometry) o.geometry.dispose();
        });
      }
    } catch (e2) {}
    mounted = null;
  }

  // ─────────────────────────────────────────────────────────────
  // Filtro de colisión — decide si un mesh se convierte en collider.
  // Reglas en orden:
  //   1. isCollider === false      → fuera (opt-out explícito)
  //   2. isColliderProxy === true  → dentro (collider explícito)
  //   3. Pieza plana pegada al piso (<0.3 alto, base <0.35) → fuera
  //   4. Decoración diminuta (todas las dims pequeñas) → fuera
  //   5. Poste/antena fina (huella horizontal < 0.25 y < 0.6) → fuera
  //   6. Baranda/postecito bajo (huella ≤ 0.2 y alto ≤ 0.5) → fuera
  //   7. Por encima del alcance del jugador (base > 8.0) → fuera
  //   8. Si no, colisionador
  // ─────────────────────────────────────────────────────────────
  function shouldBeCollider(o, bb, sz) {
    if (!o || !o.isMesh || o.visible === false) return false;
    var ud = o.userData || {};

    if (ud.isCollider === false) return false;
    if (ud.isColliderProxy === true) return true;

    // Pieza plana pegada al piso (piso, placa, alfombra)
    if (sz.y < 0.3 && bb.min.y < 0.35) return false;

    // Decoración diminuta
    if (sz.x < 0.4 && sz.z < 0.4 && sz.y < 0.8) return false;

    // Poste, antena, cable (huella horizontal pequeña, no es muro)
    var minH = Math.min(sz.x, sz.z);
    var maxH = Math.max(sz.x, sz.z);
    if (minH < 0.25 && maxH < 0.6) return false;

    // Baranda baja, postecito decorativo
    if (minH <= 0.2 && sz.y <= 0.5) return false;

    // Por encima del alcance del jugador (banderas, cruces, agujas)
    if (bb.min.y > 8.0) return false;

    return true;
  }

  function mountForPlace(place, ctx) {
    clearPlaceMonuments();
    if (!place || !place.script) return null;
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) {
      return null;
    }
    var id = moduleIdForScript(place.script);
    var def = id ? registry[id] : null;
    if (!def || typeof def.mount !== 'function') return null;

    var g = null;
    try {
      g = def.mount(Object.assign({}, ctx || {}, {
        place: place,
        helpers: helpers
      }));
    } catch (e) {
      try { console.warn('[places] mount falló', id, e); } catch (e2) {}
      return null;
    }
    if (!g) return null;
    g.name = 'placeMonument_' + place.id;
    scene.add(g);

    var colliders = [];

    try {
      g.updateMatrixWorld(true);

      // 1. Colliders explícitos declarados en el def (spec o array de specs).
      //    Se agregan como cajas invisibles al grupo.
      if (def.collider) {
        var specs = Array.isArray(def.collider) ? def.collider : [def.collider];
        specs.forEach(function (spec) {
          if (!spec || typeof spec.w !== 'number') return;
          collider(g, spec.w, spec.h || 1, spec.d || spec.w,
            spec.x || 0, spec.y || 0, spec.z || 0, spec.rotY || 0);
        });
        // re-actualizar matrices tras agregar colliders
        g.updateMatrixWorld(true);
      }

      // 2. Auto-traverse (salvo que el def lo desactive).
      if (def.autoCollider !== false) {
        g.traverse(function (o) {
          if (!o || !o.isMesh || o.visible === false) return;
          try {
            var bb = new THREE.Box3().setFromObject(o, true);
            var sz = new THREE.Vector3(); bb.getSize(sz);
            if (!shouldBeCollider(o, bb, sz)) return;
            o.userData.solid = true;
            o.isStatic = true;
            o.userData.worldBoundingBox = bb;
            colliders.push(o);
            if (typeof collidableObjects !== 'undefined' &&
                collidableObjects.indexOf(o) === -1) {
              collidableObjects.push(o);
            }
          } catch (eCol) {}
        });
      } else {
        // Modo "solo collider explícito": recolectar solo los proxies.
        g.traverse(function (o) {
          if (!o || !o.isMesh || o.visible === false) return;
          if (!(o.userData && o.userData.isColliderProxy)) return;
          try {
            var bb = new THREE.Box3().setFromObject(o, true);
            o.userData.solid = true;
            o.isStatic = true;
            o.userData.worldBoundingBox = bb;
            colliders.push(o);
            if (typeof collidableObjects !== 'undefined' &&
                collidableObjects.indexOf(o) === -1) {
              collidableObjects.push(o);
            }
          } catch (eCol) {}
        });
      }
    } catch (e3) {}

    // Aviso si el conteo sigue siendo alto
    if (colliders.length > 60) {
      try {
        console.warn('[places] ' + place.id + ' tiene ' + colliders.length +
          ' colliders. Considerá usar def.collider o marcar decoraciones con ' +
          '{ collide: false }.');
      } catch (eW) {}
    }

    g.userData.collideMeshes = colliders;
    g.userData.collideMesh = colliders.length ? colliders[0] : null;
    mounted = { group: g, collider: colliders[0] || null, colliders: colliders, placeId: place.id };
    return g;
  }

  global.LaGrietaPlaceBase = helpers;
  global.LaGrietaPlaceMonuments = {
    register: register,
    mountForPlace: mountForPlace,
    clear: clearPlaceMonuments,
    list: function () { return Object.keys(registry); }
  };
})(window);
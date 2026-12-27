// js/world/places/base.js — Base de monumentos de lugares canónicos.
// Cada lugar no-capital tiene su archivo en esta carpeta (lujania.js,
// capitolio.js, ...) que registra un def { mount(ctx) } vía
// LaGrietaPlaceMonuments.register. El host monta el monumento del lugar
// actual si su doc declara `script` (worldPlaces). Acá: helpers de
// construcción procedural, registro, montaje con collider y limpieza.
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

  // y = base del volumen (igual que office-building): el centro queda en y+h/2.
  function box(parent, w, h, d, x, y, z, material, rotY) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y + h / 2, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cyl(parent, rTop, rBot, h, x, y, z, material, seg, rotX, rotZ) {
    var mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, h, seg || 10), material);
    mesh.position.set(x, y + h / 2, z);
    if (rotX) mesh.rotation.x = rotX;
    if (rotZ) mesh.rotation.z = rotZ;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cone(parent, r, h, x, y, z, material, seg) {
    var mesh = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, seg || 10), material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function sphere(parent, r, x, y, z, material, scaleY) {
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), material);
    mesh.position.set(x, y, z);
    if (scaleY && scaleY !== 1) mesh.scale.y = scaleY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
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
      if (mounted.collider && typeof collidableObjects !== 'undefined') {
        var ci = collidableObjects.indexOf(mounted.collider);
        if (ci > -1) collidableObjects.splice(ci, 1);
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
    var fp = def.footprint || { w: 8, d: 8, h: 5 };
    var col = new THREE.Mesh(
      new THREE.BoxGeometry(fp.w * 0.92, fp.h, fp.d * 0.92),
      new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 }));
    col.position.set(0, fp.h * 0.5, 0);
    col.userData.lookCollider = true;
    col.userData.solid = true;
    g.add(col);
    try {
      if (typeof collidableObjects !== 'undefined') collidableObjects.push(col);
    } catch (e3) {}
    mounted = { group: g, collider: col, placeId: place.id };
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

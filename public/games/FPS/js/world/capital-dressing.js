// js/world/capital-dressing.js — Vestuario urbano de capitales (2026-12-26).
// Luz de noche con identidad por facción:
//  - Peronia (Conurbano): sodio amarillo, paredones de ladrillo con chapa.
//  - Chetoslovaquia (Cheto Hills): LED fríos, hormigón, alambrado electrificado.
//  - Franja Degrassa (Villa Esperanza): fogatas tenues y basura alrededor.
// Las luces reales (PointLight) son pocas y plafonadas; el resto es
// emisivo visual. La intensidad sigue la oscuridad del ciclo de ambiente.
(function (global) {
  'use strict';

  var group = null;
  var lampLights = [];
  var fireLights = [];
  var animRunning = false;
  var lastTs = 0;
  var matCache = {};

  function stdMat(hex, rough, metal, emissiveHex, emissiveI) {
    var key = [hex, rough || 0.9, metal || 0, emissiveHex || 0, emissiveI || 0].join('|');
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

  function box(parent, w, h, d, x, y, z, mat, rotY) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cyl(parent, r1, r2, h, x, y, z, mat, seg) {
    var mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r1, r2, h, seg || 10), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function seededRand(seedStr) {
    var h = 2166136261;
    var s = String(seedStr || 'capital');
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

  function darknessNow() {
    try {
      if (typeof AMB !== 'undefined' && AMB && AMB.current) {
        var a = Number(AMB.current.ambient);
        if (isFinite(a)) {
          return Math.max(0, Math.min(1, 1 - (a - 0.10) / 0.52));
        }
      }
    } catch (e) {}
    return 0;
  }

  function addLamp(parent, x, z, kind, withLight) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    parent.add(g);
    if (kind === 'sodio') {
      var poleMat = stdMat(0x3a3f3a, 0.6, 0.5);
      cyl(g, 0.06, 0.09, 4.4, 0, 2.2, 0, poleMat, 8);
      box(g, 1.1, 0.08, 0.08, 0.45, 4.35, 0, poleMat);
      var head = box(g, 0.55, 0.14, 0.26, 0.85, 4.28, 0,
        stdMat(0xffb84d, 0.4, 0.1, 0xffb84d, 2.4));
      head.rotation.z = -0.12;
      if (withLight) {
        var li = new THREE.PointLight(0xffb84d, 1.8, 30, 1.2);
        li.position.set(0.85, 4.1, 0);
        g.add(li);
        lampLights.push({ light: li, base: 1.8 });
      }
    } else {
      // LED frío: poste esbelto con tira luminosa.
      var poleMat2 = stdMat(0x9aa4ae, 0.35, 0.7);
      cyl(g, 0.05, 0.08, 5.2, 0, 2.6, 0, poleMat2, 8);
      box(g, 0.7, 0.07, 0.18, 0.28, 5.15, 0,
        stdMat(0xd6ecff, 0.3, 0.2, 0xd6ecff, 2.6));
      if (withLight) {
        var li2 = new THREE.PointLight(0xbfe0ff, 1.7, 32, 1.2);
        li2.position.set(0.28, 5.0, 0);
        g.add(li2);
        lampLights.push({ light: li2, base: 1.7 });
      }
    }
    g.rotation.y = Math.atan2(-x, -z);
  }

  function addFireBarrel(parent, x, z, rand) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    parent.add(g);
    cyl(g, 0.34, 0.3, 0.85, 0, 0.43, 0, stdMat(0x6e4a2f, 0.85, 0.35), 10);
    var flameMat = new THREE.MeshStandardMaterial({
      color: 0xff7a26, emissive: 0xff7a26, emissiveIntensity: 2.2,
      transparent: true, opacity: 0.85, roughness: 0.6
    });
    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 8), flameMat);
    flame.position.y = 1.15;
    g.add(flame);
    var light = new THREE.PointLight(0xff8c3a, 1.4, 20, 1.3);
    light.position.y = 1.3;
    g.add(light);
    fireLights.push({
      light: light,
      flame: flame,
      base: 1.4,
      phase: rand() * 100
    });
  }

  function addTrashPile(parent, x, z, rand) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rand() * Math.PI * 2;
    parent.add(g);
    var mats = [
      stdMat(0x5a5a4a, 0.95, 0), stdMat(0x707a6a, 0.95, 0),
      stdMat(0x6e4a2f, 0.8, 0.3), stdMat(0x4a4d52, 0.7, 0.4)
    ];
    var n = 3 + Math.floor(rand() * 3);
    for (var i = 0; i < n; i++) {
      var ox = (rand() - 0.5) * 1.8;
      var oz = (rand() - 0.5) * 1.8;
      if (rand() < 0.25) {
        var tire = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.11, 8, 14),
          stdMat(0x1c1e20, 0.95, 0));
        tire.position.set(ox, 0.14, oz);
        tire.rotation.x = Math.PI / 2;
        tire.rotation.z = rand() * Math.PI;
        tire.receiveShadow = true;
        g.add(tire);
      } else {
        box(g,
          0.4 + rand() * 0.7, 0.25 + rand() * 0.5, 0.4 + rand() * 0.7,
          ox, 0.2 + rand() * 0.3, oz,
          mats[Math.floor(rand() * mats.length)],
          rand() * Math.PI);
      }
    }
  }

  // Recorre los 4 bordes de la arena (mitad = 78) con segmentos cada `step`,
  // saltando los vanos de puerta (|coord| < 9 en el centro de cada lado).
  function eachPerimeterSegment(step, fn) {
    var H = 78;
    var coords = [];
    for (var c = -H; c <= H; c += step) coords.push(c);
    coords.forEach(function (c) {
      if (Math.abs(c) < 9) return;
      fn('north', c, -H, 0);
      fn('south', c, H, 0);
      fn('west', -H, c, Math.PI / 2);
      fn('east', H, c, Math.PI / 2);
    });
  }

  function buildPeroniaPerimeter(parent, rand) {
    var bricks = [
      stdMat(0x9a4a38, 1, 0), stdMat(0x8a4132, 1, 0), stdMat(0xa8523c, 1, 0)
    ];
    var chapaMats = [stdMat(0x8a8f94, 0.5, 0.65), stdMat(0x7a7568, 0.6, 0.5)];
    eachPerimeterSegment(8, function (side, x, z, rotY) {
      var seg = new THREE.Group();
      seg.position.set(x, 0, z);
      seg.rotation.y = rotY;
      parent.add(seg);
      box(seg, 8, 2.6, 0.4, 0, 1.3, 0, bricks[Math.floor(rand() * bricks.length)]);
      if (rand() < 0.55) {
        var innerZ = (side === 'south' || side === 'east') ? -0.26 : 0.26;
        box(seg,
          1.6 + rand() * 1.6, 1.2 + rand() * 0.9, 0.05,
          (rand() - 0.5) * 4.5, 1.1 + rand() * 0.7, innerZ,
          chapaMats[Math.floor(rand() * chapaMats.length)],
          (rand() - 0.5) * 0.08);
      }
    });
  }

  function buildChetoPerimeter(parent, rand) {
    var postMat = stdMat(0x9aa4ae, 0.35, 0.75);
    var wireMat = stdMat(0xb9c4ce, 0.4, 0.8);
    var hotMat = stdMat(0x36444e, 0.4, 0.6, 0x66d9ff, 0.7);
    eachPerimeterSegment(8, function (side, x, z, rotY) {
      var seg = new THREE.Group();
      seg.position.set(x, 0, z);
      seg.rotation.y = rotY;
      parent.add(seg);
      cyl(seg, 0.05, 0.05, 2.6, -4, 1.3, 0, postMat, 6);
      cyl(seg, 0.05, 0.05, 2.6, 4, 1.3, 0, postMat, 6);
      box(seg, 8, 0.045, 0.045, 0, 2.45, 0, wireMat);
      box(seg, 8, 0.045, 0.045, 0, 1.55, 0, wireMat);
      box(seg, 8, 0.05, 0.05, 0, 1.05, 0, wireMat);
      box(seg, 8, 0.06, 0.06, 0, 2.68, 0, hotMat);
    });
    // Carteles de advertencia cada ~28 m sobre el alambrado.
    eachPerimeterSegment(28, function (side, x, z, rotY) {
      var sign = new THREE.Group();
      sign.position.set(x, 0, z);
      sign.rotation.y = rotY;
      parent.add(sign);
      var innerZ = (side === 'south' || side === 'east') ? -0.12 : 0.12;
      box(sign, 1.1, 0.65, 0.05, 0, 1.8, innerZ,
        stdMat(0xf2c832, 0.55, 0.1, 0xf2c832, 0.35));
    });
    // Hormigón de plaza: slabs y barreras bajas.
    var conc = stdMat(0xb9bcbe, 0.9, 0.02);
    box(parent, 20, 0.08, 13, 0, 0.05, 8, conc);
    box(parent, 13, 0.08, 20, -30, 0.05, -20, conc);
    box(parent, 13, 0.08, 20, 30, 0.05, -20, conc);
    [[-14, 14], [14, 14], [-14, -24], [14, -24]].forEach(function (p) {
      box(parent, 3.2, 0.85, 0.6, p[0], 0.43, p[1], conc);
    });
  }

  function ensureAnimLoop() {
    if (animRunning) return;
    animRunning = true;
    function frame(ts) {
      var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      try {
        var dark = darknessNow();
        var lampMul = 0.25 + 0.75 * dark;
        lampLights.forEach(function (e) {
          e.light.intensity = e.base * lampMul;
        });
        var tt = ts / 1000;
        fireLights.forEach(function (f) {
          var n = 0.82 + 0.18 * Math.sin(tt * 11 + f.phase) +
            0.1 * Math.sin(tt * 23 + f.phase * 2.7);
          f.light.intensity = f.base * (0.35 + 0.85 * dark) * Math.max(0.4, n);
          if (f.flame) {
            var sc = 0.9 + 0.18 * Math.sin(tt * 9 + f.phase);
            f.flame.scale.set(sc, 0.9 + 0.22 * Math.sin(tt * 13 + f.phase), sc);
          }
        });
      } catch (e) {}
      if (group) {
        requestAnimationFrame(frame);
      } else {
        animRunning = false;
        lastTs = 0;
      }
    }
    requestAnimationFrame(frame);
  }

  function clearCapitalDressing() {
    if (group) {
      try {
        if (group.parent) group.parent.remove(group);
        group.traverse(function (o) {
          if (o && o.geometry) o.geometry.dispose();
        });
      } catch (e) {}
      group = null;
    }
    lampLights = [];
    fireLights = [];
  }

  function normalizeDressingFaction(raw) {
    var k = String(raw || '').trim().toLowerCase();
    if (k === 'peronia' || k === 'red') return 'peronia';
    if (k === 'chetoslovakia' || k === 'chetos' || k === 'blue') return 'chetoslovakia';
    if (k === 'franjaDegrassa' || k === 'franja' || k === 'yellow') return 'franjaDegrassa';
    try {
      var caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
      if (caps) {
        var keys = Object.keys(caps);
        for (var i = 0; i < keys.length; i++) {
          if (keys[i].toLowerCase() === k) return keys[i];
        }
      }
    } catch (e) {}
    return null;
  }

  function placeCapitalDressing(opts) {
    opts = opts || {};
    clearCapitalDressing();
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) {
      return null;
    }
    var factionKey = normalizeDressingFaction(opts.factionKey || opts.faction);
    if (!factionKey) return null;
    var rand = seededRand(String(opts.quadrantId || factionKey));
    group = new THREE.Group();
    group.name = 'capitalDressing_' + factionKey;

    var ring1 = [0, 45, 90, 135, 180, 225, 270, 315];
    if (factionKey === 'franjaDegrassa') {
      ring1.forEach(function (deg) {
        var a = (deg * Math.PI) / 180;
        addFireBarrel(group, Math.cos(a) * 24, Math.sin(a) * 24, rand);
      });
      [[-40, -48], [44, -52], [-52, 30], [52, 36], [0, -62], [-18, 58]].forEach(function (p) {
        addFireBarrel(group, p[0], p[1], rand);
      });
      for (var i = 0; i < 14; i++) {
        var ang = rand() * Math.PI * 2;
        var rad = 52 + rand() * 20;
        var tx = Math.cos(ang) * rad;
        var tz = Math.sin(ang) * rad;
        if (Math.abs(tx) < 4 && Math.abs(tz) > 66) continue;
        if (Math.abs(tz) < 4 && Math.abs(tx) > 66) continue;
        addTrashPile(group, tx, tz, rand);
      }
    } else {
      var lampKind = factionKey === 'peronia' ? 'sodio' : 'led';
      ring1.forEach(function (deg) {
        var a = (deg * Math.PI) / 180;
        addLamp(group, Math.cos(a) * 24, Math.sin(a) * 24, lampKind, true);
      });
      ring1.forEach(function (deg) {
        var a = ((deg + 22) * Math.PI) / 180;
        addLamp(group, Math.cos(a) * 54, Math.sin(a) * 54, lampKind, false);
      });
      if (factionKey === 'peronia') buildPeroniaPerimeter(group, rand);
      else buildChetoPerimeter(group, rand);
    }

    scene.add(group);
    ensureAnimLoop();
    return group;
  }

  global.placeCapitalDressing = placeCapitalDressing;
  global.clearCapitalDressing = clearCapitalDressing;
})(window);

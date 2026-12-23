// js/31-combat-vfx.js — Combat VFX catalog port (Gemini recipes + Deepseek pickup/borrowed light).
// Classic script. LOAD after Three is available; call only when `scene` exists.
// Matrix: FPS/rec/cat/VFX-MATRIX.md

(function (global) {
  'use strict';

  var GEO_SPHERE = null;
  var GEO_BOX = null;
  var GEO_DISC = null;
  var GEO_RING = null;
  var GEO_CONE = null;

  var active = [];
  var ticking = false;
  var borrowedSparkLight = null;
  // Tints VFX = misma bible COLOR (identityTint / factory path).
  var HARD_TINT = {
    wood: identityTint('res-wood', 0x8B6B4A),
    stone: identityTint('res-stone', 0x8D9094),
    metal: identityTint('res-metal', 0x6B7278)
  };

  function ensureGeo() {
    if (GEO_SPHERE) return;
    GEO_SPHERE = new THREE.SphereGeometry(1, 6, 6);
    GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
    GEO_DISC = new THREE.CircleGeometry(1, 12);
    GEO_RING = new THREE.RingGeometry(0.75, 1.0, 18);
    GEO_CONE = new THREE.CylinderGeometry(0.25, 1.0, 1, 8, 1, true);
  }

  function v3(x, y, z) {
    return new THREE.Vector3(x, y, z);
  }

  function clonePos(p) {
    if (!p) return v3(0, 0, 0);
    return p.clone ? p.clone() : v3(p.x || 0, p.y || 0, p.z || 0);
  }

  function defaultNormal(n) {
    if (n && n.clone) return n.clone().normalize();
    if (n) return v3(n.x || 0, n.y || 0, n.z || 0).normalize();
    return v3(0, 0.35, 1).normalize();
  }

  function spawnParticle(opts) {
    if (typeof scene === 'undefined' || !scene) return;
    ensureGeo();
    var mat = new THREE.MeshBasicMaterial({
      color: opts.color,
      transparent: true,
      opacity: opts.opacity != null ? opts.opacity : 0.9,
      depthWrite: false,
      side: (opts.billboard || opts.flatGround) ? THREE.DoubleSide : THREE.FrontSide
    });
    var mesh = new THREE.Mesh(opts.geo, mat);
    mesh.position.copy(opts.pos);
    var ss = opts.scaleStart || v3(0.05, 0.05, 0.05);
    mesh.scale.copy(ss);
    if (opts.flatGround) mesh.rotation.x = -Math.PI / 2;
    if (opts.lookDir) {
      mesh.lookAt(opts.pos.clone().add(opts.lookDir));
    }
    scene.add(mesh);
    active.push({
      mesh: mesh,
      mat: mat,
      age: 0,
      delay: opts.delay || 0,
      life: opts.life || 0.3,
      vel: opts.vel ? opts.vel.clone() : v3(0, 0, 0),
      gravity: opts.gravity || 0,
      drag: opts.drag || 0,
      spin: opts.spin ? opts.spin.clone() : null,
      billboard: !!opts.billboard,
      floorY: opts.floorY != null ? opts.floorY : null,
      scaleStart: ss.clone(),
      scaleEnd: opts.scaleEnd ? opts.scaleEnd.clone() : ss.clone(),
      opacityStart: opts.opacity != null ? opts.opacity : 0.9,
      opacityEnd: opts.opacityEnd != null ? opts.opacityEnd : 0,
      alignToVel: !!opts.alignToVel
    });
    if (opts.delay > 0) mesh.visible = false;
    kickTick();
  }

  function flashBorrowedSpark(pos, color, intensity, distance, lifeSec) {
    if (typeof scene === 'undefined' || !scene) return;
    if (!borrowedSparkLight) {
      borrowedSparkLight = new THREE.PointLight(color || 0xD9A760, 0, distance || 2.4);
      borrowedSparkLight.decay = 2;
      scene.add(borrowedSparkLight);
    }
    borrowedSparkLight.color.setHex(color || 0xD9A760);
    borrowedSparkLight.distance = distance || 2.4;
    borrowedSparkLight.position.copy(pos);
    borrowedSparkLight.intensity = intensity != null ? intensity : 1.1;
    var life = lifeSec != null ? lifeSec : 0.09;
    var start = performance.now();
    var maxI = borrowedSparkLight.intensity;
    function fade() {
      var t = (performance.now() - start) / (life * 1000);
      if (t >= 1) {
        borrowedSparkLight.intensity = 0;
        return;
      }
      borrowedSparkLight.intensity = maxI * (1 - t);
      requestAnimationFrame(fade);
    }
    requestAnimationFrame(fade);
  }

  function kickTick() {
    if (ticking) return;
    ticking = true;
    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      var cam = null;
      try {
        if (typeof player !== 'undefined' && player && player.camera) cam = player.camera;
      } catch (e) {}

      for (var i = active.length - 1; i >= 0; i--) {
        var p = active[i];
        p.age += dt;
        if (p.age < p.delay) continue;
        if (!p.mesh.visible) p.mesh.visible = true;
        var localAge = p.age - p.delay;
        if (localAge >= p.life) {
          try { scene.remove(p.mesh); } catch (e) {}
          try { p.mat.dispose(); } catch (e2) {}
          active.splice(i, 1);
          continue;
        }
        var u = localAge / p.life;
        if (p.drag > 0) {
          var damp = Math.exp(-p.drag * dt);
          p.vel.multiplyScalar(damp);
        }
        if (p.gravity) p.vel.y += p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.floorY != null && p.mesh.position.y < p.floorY) {
          p.mesh.position.y = p.floorY;
          p.vel.y *= -0.15;
          p.vel.x *= 0.7;
          p.vel.z *= 0.7;
        }
        if (p.spin) {
          p.mesh.rotation.x += p.spin.x * dt;
          p.mesh.rotation.y += p.spin.y * dt;
          p.mesh.rotation.z += p.spin.z * dt;
        }
        if (p.billboard && cam) {
          p.mesh.quaternion.copy(cam.quaternion);
        }
        if (p.alignToVel && p.vel.lengthSq() > 1e-6) {
          p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
        }
        var sx = p.scaleStart.x + (p.scaleEnd.x - p.scaleStart.x) * u;
        var sy = p.scaleStart.y + (p.scaleEnd.y - p.scaleStart.y) * u;
        var sz = p.scaleStart.z + (p.scaleEnd.z - p.scaleStart.z) * u;
        p.mesh.scale.set(sx, sy, sz);
        p.mat.opacity = p.opacityStart + (p.opacityEnd - p.opacityStart) * u;
      }

      if (active.length > 0) requestAnimationFrame(frame);
      else ticking = false;
    }
    requestAnimationFrame(frame);
  }

  // --- Public recipes (matrix) ---

  function playVfxHitFlesh(point, normal) {
    ensureGeo();
    var p = clonePos(point);
    var n = defaultNormal(normal);
    var cols = [0x8A0303, 0x520202, 0x6A0404];
    for (var i = 0; i < 5; i++) {
      var vel = n.clone().multiplyScalar(1.4 + Math.random() * 1.6);
      vel.x += (Math.random() - 0.5) * 1.6;
      vel.y += Math.random() * 1.3;
      vel.z += (Math.random() - 0.5) * 1.6;
      spawnParticle({
        geo: GEO_SPHERE,
        color: cols[i % cols.length],
        pos: p.clone(),
        vel: vel,
        gravity: -9.8,
        floorY: Math.max(0.02, p.y - 1.2),
        life: 0.20 + Math.random() * 0.06,
        scaleStart: v3(0.028, 0.045, 0.028),
        scaleEnd: v3(0.014, 0.022, 0.014),
        opacity: 0.92,
        opacityEnd: 0.1
      });
    }
    for (var j = 0; j < 2; j++) {
      spawnParticle({
        geo: GEO_DISC,
        color: j === 0 ? 0x520202 : 0x2B0404,
        pos: p.clone().addScaledVector(n, 0.04),
        vel: n.clone().multiplyScalar(0.35 + j * 0.2),
        billboard: true,
        life: 0.22 + j * 0.04,
        scaleStart: v3(0.09, 0.09, 1),
        scaleEnd: v3(0.22, 0.22, 1),
        opacity: 0.55,
        opacityEnd: 0
      });
    }
  }

  function playVfxHitRobot(point, normal) {
    ensureGeo();
    var p = clonePos(point);
    var n = defaultNormal(normal);
    for (var i = 0; i < 4; i++) {
      var vel = n.clone().multiplyScalar(1.5 + Math.random() * 1.4);
      vel.x += (Math.random() - 0.5) * 1.7;
      vel.y += 0.4 + Math.random() * 1.1;
      vel.z += (Math.random() - 0.5) * 1.7;
      spawnParticle({
        geo: GEO_BOX,
        color: 0x5A6268,
        pos: p.clone(),
        vel: vel,
        gravity: -9.8,
        floorY: Math.max(0.02, p.y - 1.2),
        spin: v3(10, 8, 9),
        life: 0.22,
        scaleStart: v3(0.03, 0.04, 0.015),
        scaleEnd: v3(0.02, 0.025, 0.01),
        opacity: 0.95,
        opacityEnd: 0.1
      });
    }
    for (var a = 0; a < 3; a++) {
      var vel2 = n.clone().multiplyScalar(2.4 + Math.random() * 1.6);
      vel2.x += (Math.random() - 0.5) * 2.2;
      vel2.y += (Math.random() - 0.2) * 1.8;
      vel2.z += (Math.random() - 0.5) * 2.2;
      spawnParticle({
        geo: GEO_BOX,
        color: a === 0 ? 0x98B4B8 : 0x4A7C82,
        pos: p.clone(),
        vel: vel2,
        alignToVel: true,
        lookDir: vel2,
        life: 0.11,
        scaleStart: v3(0.012, 0.012, 0.1),
        scaleEnd: v3(0.008, 0.008, 0.035),
        opacity: 0.9,
        opacityEnd: 0
      });
    }
    spawnParticle({
      geo: GEO_DISC,
      color: 0x4A7C82,
      pos: p.clone().addScaledVector(n, 0.04),
      vel: n.clone().multiplyScalar(0.4),
      billboard: true,
      life: 0.2,
      scaleStart: v3(0.08, 0.08, 1),
      scaleEnd: v3(0.2, 0.2, 1),
      opacity: 0.4,
      opacityEnd: 0
    });
  }

  function playVfxHitHard(point, materialHint, normal) {
    ensureGeo();
    var p = clonePos(point);
    var n = defaultNormal(normal);
    var key = (materialHint || 'stone').toLowerCase();
    var tint = HARD_TINT[key] || HARD_TINT.stone;
    for (var i = 0; i < 4; i++) {
      var vel = n.clone().multiplyScalar(1.6 + Math.random() * 1.8);
      vel.x += (Math.random() - 0.5) * 2.0;
      vel.y += 0.6 + Math.random() * 1.4;
      vel.z += (Math.random() - 0.5) * 2.0;
      spawnParticle({
        geo: GEO_BOX,
        color: tint,
        pos: p.clone(),
        vel: vel,
        gravity: -9.8,
        floorY: Math.max(0.02, p.y - 1.5),
        spin: v3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0.26 + Math.random() * 0.06,
        scaleStart: v3(0.03, 0.08, 0.02),
        scaleEnd: v3(0.022, 0.055, 0.016),
        opacity: 0.95,
        opacityEnd: 0.2
      });
    }
    var dustCols = [0x8D9094, 0x4E5052, 0x7A7D80];
    for (var j = 0; j < 3; j++) {
      spawnParticle({
        geo: GEO_DISC,
        color: dustCols[j],
        pos: p.clone().addScaledVector(n, 0.05),
        vel: n.clone().multiplyScalar(0.35 + j * 0.18).add(v3(0, 0.22, 0)),
        billboard: true,
        life: 0.25 + j * 0.03,
        scaleStart: v3(0.08, 0.08, 1),
        scaleEnd: v3(0.28, 0.28, 1),
        opacity: 0.48,
        opacityEnd: 0
      });
    }
    if (key === 'metal') playVfxHitSpark(point, normal);
  }

  function playVfxHitSpark(point, normal) {
    ensureGeo();
    var p = clonePos(point);
    var n = defaultNormal(normal);
    var sparkCols = [0xD9A760, 0xA87438, 0x6B7278];
    for (var i = 0; i < 5; i++) {
      var vel = n.clone().multiplyScalar(3.2 + Math.random() * 2.4);
      vel.x += (Math.random() - 0.5) * 2.8;
      vel.y += (Math.random() - 0.2) * 2.4;
      vel.z += (Math.random() - 0.5) * 2.8;
      spawnParticle({
        geo: GEO_BOX,
        color: sparkCols[i % sparkCols.length],
        pos: p.clone(),
        vel: vel,
        drag: 4.5,
        alignToVel: true,
        lookDir: vel,
        life: 0.12 + Math.random() * 0.04,
        scaleStart: v3(0.014, 0.014, 0.13),
        scaleEnd: v3(0.008, 0.008, 0.03),
        opacity: 0.95,
        opacityEnd: 0
      });
    }
    flashBorrowedSpark(p.clone().addScaledVector(n, 0.1), 0xD9A760, 1.1, 2.4, 0.09);
  }

  function playVfxMuzzlePuff(point, forward) {
    ensureGeo();
    var p = clonePos(point);
    var fwd = defaultNormal(forward || v3(0, 0, -1));
    spawnParticle({
      geo: GEO_CONE,
      color: 0xD8A657,
      pos: p.clone().addScaledVector(fwd, 0.07),
      vel: fwd.clone().multiplyScalar(0.35),
      lookDir: fwd,
      life: 0.055,
      scaleStart: v3(0.05, 0.14, 0.05),
      scaleEnd: v3(0.02, 0.06, 0.02),
      opacity: 0.85,
      opacityEnd: 0
    });
    for (var j = 0; j < 2; j++) {
      spawnParticle({
        geo: GEO_DISC,
        color: j === 0 ? 0x6E7378 : 0x3B3E42,
        pos: p.clone().addScaledVector(fwd, 0.04),
        vel: fwd.clone().multiplyScalar(0.8 + j * 0.35).add(v3(0, 0.28, 0)),
        billboard: true,
        life: 0.09 + j * 0.02,
        scaleStart: v3(0.06, 0.06, 1),
        scaleEnd: v3(0.17, 0.17, 1),
        opacity: 0.42,
        opacityEnd: 0
      });
    }
    flashBorrowedSpark(p, 0xD8A657, 0.9, 2.5, 0.05);
  }

  function playVfxDeathPuff(point) {
    ensureGeo();
    var p = clonePos(point);
    var smokeCols = [0x464A4D, 0x2D3033, 0x6E7378];
    for (var i = 0; i < 5; i++) {
      spawnParticle({
        geo: GEO_DISC,
        color: smokeCols[i % smokeCols.length],
        pos: p.clone().add(v3((Math.random() - 0.5) * 0.25, (Math.random() - 0.2) * 0.2, (Math.random() - 0.5) * 0.25)),
        vel: v3((Math.random() - 0.5) * 0.35, 0.45 + Math.random() * 0.35, (Math.random() - 0.5) * 0.35),
        billboard: true,
        delay: i * 0.035,
        life: 0.45 + Math.random() * 0.1,
        scaleStart: v3(0.16, 0.16, 1),
        scaleEnd: v3(0.52, 0.52, 1),
        opacity: 0.5,
        opacityEnd: 0
      });
    }
    var shardCols = [0x464A4D, 0x2D3033, 0x5A1A1A];
    for (var k = 0; k < 5; k++) {
      var ang = (k / 5) * Math.PI * 2 + Math.random() * 0.4;
      spawnParticle({
        geo: GEO_BOX,
        color: shardCols[k % shardCols.length],
        pos: p.clone(),
        vel: v3(Math.cos(ang) * 1.4, 1.4 + Math.random() * 0.8, Math.sin(ang) * 1.4),
        gravity: -9.8,
        floorY: Math.max(0.04, p.y - 1.4),
        spin: v3(5, 6, 4),
        life: 0.52,
        scaleStart: v3(0.06, 0.05, 0.08),
        scaleEnd: v3(0.05, 0.04, 0.07),
        opacity: 0.92,
        opacityEnd: 0
      });
    }
    spawnParticle({
      geo: GEO_RING,
      color: 0x3A3F42,
      pos: v3(p.x, Math.max(0.04, p.y - 0.9), p.z),
      flatGround: true,
      life: 0.48,
      scaleStart: v3(0.20, 0.20, 1),
      scaleEnd: v3(0.85, 0.85, 1),
      opacity: 0.38,
      opacityEnd: 0
    });
  }

  function playVfxDeathResidual(point) {
    ensureGeo();
    var p = clonePos(point);
    for (var i = 0; i < 3; i++) {
      spawnParticle({
        geo: GEO_DISC,
        color: i % 2 === 0 ? 0x3C4245 : 0x26292B,
        pos: v3(p.x + (Math.random() - 0.5) * 0.4, p.y * 0.3 + 0.14, p.z + (Math.random() - 0.5) * 0.4),
        vel: v3((Math.random() - 0.5) * 0.08, 0.32 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08),
        billboard: true,
        delay: i * 0.12,
        life: 0.95,
        scaleStart: v3(0.045, 0.045, 1),
        scaleEnd: v3(0.11, 0.11, 1),
        opacity: 0.30,
        opacityEnd: 0
      });
    }
    [0.25, 0.70].forEach(function (delaySec) {
      for (var s = 0; s < 2; s++) {
        var vel = v3((Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 1.4);
        spawnParticle({
          geo: GEO_BOX,
          color: 0x4A7C82,
          pos: v3(p.x, p.y * 0.25 + 0.18, p.z),
          vel: vel,
          alignToVel: true,
          lookDir: vel,
          delay: delaySec,
          life: 0.09,
          scaleStart: v3(0.012, 0.012, 0.11),
          scaleEnd: v3(0.008, 0.008, 0.04),
          opacity: 0.85,
          opacityEnd: 0
        });
      }
    });
  }

  function playVfxDeath(point) {
    var p = clonePos(point);
    playVfxDeathPuff(p);
    setTimeout(function () {
      try { playVfxDeathResidual(p); } catch (e) {}
    }, 350);
  }

  function playVfxPickupSoft(point) {
    ensureGeo();
    var p = clonePos(point);
    spawnParticle({
      geo: GEO_DISC,
      color: 0x9fd39f,
      pos: p.clone(),
      vel: v3(0, 0.05, 0),
      billboard: true,
      life: 0.5,
      scaleStart: v3(0.15, 0.15, 1),
      scaleEnd: v3(0.7, 0.7, 1),
      opacity: 0.5,
      opacityEnd: 0
    });
    for (var i = 0; i < 3; i++) {
      spawnParticle({
        geo: GEO_DISC,
        color: 0xa8d8a8,
        pos: p.clone().add(v3((Math.random() - 0.5) * 0.1, 0.05, (Math.random() - 0.5) * 0.1)),
        vel: v3((Math.random() - 0.5) * 0.05, 0.18, (Math.random() - 0.5) * 0.05),
        billboard: true,
        life: 0.45 + Math.random() * 0.12,
        scaleStart: v3(0.04, 0.04, 1),
        scaleEnd: v3(0.02, 0.02, 1),
        opacity: 0.5,
        opacityEnd: 0
      });
    }
  }

  global.playVfxHitFlesh = playVfxHitFlesh;
  global.playVfxHitRobot = playVfxHitRobot;
  global.playVfxHitHard = playVfxHitHard;
  global.playVfxHitSpark = playVfxHitSpark;
  global.playVfxMuzzlePuff = playVfxMuzzlePuff;
  global.playVfxDeathPuff = playVfxDeathPuff;
  global.playVfxDeathResidual = playVfxDeathResidual;
  global.playVfxDeath = playVfxDeath;
  global.playVfxPickupSoft = playVfxPickupSoft;
})(typeof window !== 'undefined' ? window : this);

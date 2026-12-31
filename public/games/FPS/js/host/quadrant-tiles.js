// js/39-quadrant-tiles.js — Piso 4×4 pintado por facción + marcador de reclamo por tile.
// Solo actúa en modo cuadrante (?quadrant=…): 34-host.js alimenta el control real
// y provee onClaim(tileIndex) para pedir la captura al servidor.
(function (global) {
  'use strict';

  var FALLBACK_COLORS = {
    peronia: 0xe0604a,
    chetoslovakia: 0x5b8ff5,
    franjaDegrassa: 0xe0b93f
  };
  var FACTION_LABELS = {
    peronia: 'Peronia',
    chetoslovakia: 'Chetoslovaquia',
    franjaDegrassa: 'Franja Degrassa'
  };
  var NEUTRAL_FILL = 0x596456;
  var WATER_FILL = 0x1b4f82;
  var NEUTRAL_MARKER = 0x8a98a5;
  var OWNER_OPACITY = 0.46;
  var NEUTRAL_OPACITY = 0.18;
  var HIGHLIGHT_COLOR = 0xffb300;

  var group = null;
  var floorCells = [];
  var markers = [];
  var highlight = null;
  var builtKey = '';
  var floorY = 0.137;
  var layout = null;
  var tileTypes = [];
  var tileOwners = [];
  var tileEmblems = [];
  var tileProps = [];
  var biomeCells = [];
  var ctx = {
    quadrantId: null,
    tile: 0,
    control: null,
    playerFaction: null,
    onClaim: null
  };

  function normalizeFaction(value) {
    if (value == null || value === '') return null;
    var raw = String(value).trim();
    if (FACTION_LABELS[raw]) return raw;
    try {
      if (global.LaGrietaTerritory && global.LaGrietaTerritory.normalizeFaction) {
        var tf = global.LaGrietaTerritory.normalizeFaction(raw);
        if (tf) return tf;
      }
    } catch (e) {}
    try {
      if (global.LaGrietaWorldMap && global.LaGrietaWorldMap.normalizeFaction) {
        var wf = global.LaGrietaWorldMap.normalizeFaction(raw);
        if (wf) return wf;
      }
    } catch (e2) {}
    var lower = raw.toLowerCase();
    if (FACTION_LABELS[lower]) return lower;
    if (lower === 'red') return 'peronia';
    if (lower === 'blue') return 'chetoslovakia';
    if (lower === 'yellow') return 'franjaDegrassa';
    return null;
  }

  function factionLabel(key) {
    return FACTION_LABELS[key] || 'neutral';
  }

  function colorHex(key) {
    if (!key) return NEUTRAL_MARKER;
    try {
      var F = global.LaGrietaFactions;
      if (F && typeof F.color === 'function') {
        var css = F.color(key, 'dark');
        if (css) {
          var m = /^#?([0-9a-f]{6})$/i.exec(String(css).trim());
          if (m) return parseInt(m[1], 16);
        }
      }
    } catch (e) {}
    return FALLBACK_COLORS[key] || NEUTRAL_MARKER;
  }

  function tileCenter(index) {
    if (!layout) return { x: 0, z: 0 };
    var tc = index % 4;
    var tr = Math.floor(index / 4);
    return {
      x: -layout.half + (tc + 0.5) * layout.cell,
      z: -layout.half + (tr + 0.5) * layout.cell
    };
  }

  function disposeObject(obj) {
    if (!obj) return;
    try {
      obj.traverse(function (o) {
        if (o.geometry && !o.geometry.__sharedEmblem && typeof o.geometry.dispose === 'function') o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) {
            o.material.forEach(function (m) { try { m.dispose(); } catch (e) {} });
          } else if (typeof o.material.dispose === 'function') {
            o.material.dispose();
          }
        }
      });
    } catch (e) {}
  }

  // ------------------------------------------------------------
  //  Biome emblems (small data-driven silhouettes, one per tile)
  // ------------------------------------------------------------
  function disposeEmblem(em) {
    if (!em) return;
    try {
      em.traverse(function (o) {
        if (!o) return;
        if (o.material && !(o.material.userData && o.material.userData.__sharedBiomeMat)) {
          try { o.material.dispose(); } catch (e) {}
        }
        if (o.geometry && !o.geometry.__sharedEmblem && typeof o.geometry.dispose === 'function') {
          try { o.geometry.dispose(); } catch (e2) {}
        }
      });
    } catch (e3) {}
  }

  // Emblema hero por tile: pixel prop del catalogo LOOK (decor:*) o def local
  // layers25d con el mismo formato grilla+paleta corta. Solido = collider.
  // ------------------------------------------------------------
  //  TileKit (formato tiles_biomas.html): grids pixel 16x16 por tipo,
  //  4 variantes (base + sellos), palette derivada de color/accent.
  // ------------------------------------------------------------
  var TILEKIT_GRIDS = {
    pampa:['--1-----------1-','-3----a-----3---','-3a---a-----3a--','-1a--1------1---','-----------a----','--------3--aA---','---1----3a-1----','-----------------','a-------1-------','aA---3-------1--','-1---3a---------','------1----3----','----------a3----','--3-------a1----','--3a---1--------','--1---------a---'],
    litoral:['11------------11','1--a--------3---','---a--1-----3a--','---1-------11---','------kkk-------','--3--kwwwk---a--','--3a-kwWwwk--a--','--1--kkwwwk--1--','------1kkk1-----','-a----111-------','-a-------3---a--','-1--11---3a--aA-','----1----1----1-','--------------11','--3----a--------','11a----1------11'],
    monte:['----------------','--kk-------1----','-k33k-----a-----','-k11k----a------','--kk----a-------','-------1--------','--------------a-','a-1-------1--a--','-a----------a---','--a-----kk------','---a---k3-k-----','--------kk1--1--','----1-----------','-3--------------','-3a----a----3---','-1-----1----1---'],
    sierras:['333k-------k3333','3--1k-----k3----','----1k----k-----','-----1kkkk1-----','------k333k-----','1----k3---1k----','k1---k----11k---','3kkkk1---111kkkk','33--k111111k33--','----k11111k3----','-----kkkkk3-----','-----k3333k-----','----k3----1k----','kkkk3------1kkkk','333k1------k1333','11k11------k1111'],
    patagonia:['----------------','-kk-------aa----','k3Ak-----a------','k11k--------kk--','-kk--------k3-k-','-----aA----k11k-','----a-------kk--','--------1-------','---kk-----------','--k3Ak-------a--','--k11k------aa--','---kk----1------','----------kk----','-a-------k3-k---','aa--------kk----','-------A--------'],
    puna:['----1k------3---','----1k----------','-----1k---------','-----1kk------33','------1-kk------','kk---1----kkk---','11kkk1-------kkk','----1k-------111','----1k----------','---1k-----aa----','---1k----aAAa---','--1k------aa----','kk1k------------','11-1kk-------kkk','------kk---kk111','-------1kkk1----'],
    delta:['----------------','--333-----------','-3---3----------','--------11------','----------------','---------333----','11------3---3---','----------------','----aa----------','---aAAa------11-','----aa----------','----------------','-------333------','------3---3-----','-11-------------','-------------333'],
    conurbano:['----1-----------','-3---------1----','--------3-------','------1-------3-','aaaa--------aaaa','---------1------','--1-------------','-------3----1---','-----------k----','---1------k-----','---------k------','-3-------k-1----','--------k-----3-','----1---k-------','-------k--------','----------3---1-'],
    capital:['kkkkkkkkkkkkkkkk','k333333kk333333k','k3----1kk3----1k','k3----1kk3----1k','k3----1kk3----1k','k111111kk111111k','kkkkkkkkkkkkkkkk','kkkkkkkkkkkkkkkk','333kk333333kk333','--1kk3----1kk3--','--1kk3----1kk3--','--1kk3----1kk3--','111kk111111kk111','kkkkkkkkkkkkkkkk','k-1k-1k-1k-1k-1k','kkkkkkkkkkkkkkkk'],
    selva:['11aa----11---aa-','1aAAa--kk1--aAAa','-aaAa-1aak---aaa','--kk1-aAAak-----','----k-1aaak--11-','-aa----kkk--aa--','aAAa--------aAa-','1aaak--11----aak','-kkk--aa1-----k-','-----aAAa--kk---','11----aaak-aak--','1aa----kk1aAAak-','aAAa------1aaak-','1aaak-------kk--','-kkk---aa-------','------aAAa---11-'],
    chaco:['------k---------','------k-----a---','-----k-----a----','----k-----a-----','kkkk----aaa-----','----kk----------','------k------kkk','------k---kkk---','------kkkk------','-----k----------','a----k------a---','-a--k-------a---','--kkk------a----','kk---kk---------','-------k-----kkk','------k---------'],
    andes:['SSSs-------sSSSS','SSs----------sSS','s------kk------s','------k33k------','-----k3311k-----','------kkkk------','----------------','--ss------------','-sSSss-------kk-','sSSSSSs-----k3-k','-ssSSs-------kk-','---ss-----------','----------------','--kk------ss---s','s-------sSSSs-sS','SSs------sSSsSSS'],
    malvinas:['-3---1----3-----','-3a--a----3a--1-','-1a--------1----','-----kk---------','----k33k----3---','-3--k11k----3a--','-3a--kk-----1---','-1----------a---','-------3--------','--1----3a----kk-','-------1----k3-k','---a---------kk-','--aA------------','---1----3-------','--------3a---a--','-kk-----1----a--']
  };
  var TILEKIT_STAMPS = {
    roca:['.kkk..','k33-k.','k--11k','.kkkk.'],
    mata:['a...a.','.a.aA.','.aAa..','..1...'],
    flor:['.y....','yay...','.y..y.','.1..a.'],
    charco:['.kkkk.','kwWwwk','kwwwWk','.kkkk.'],
    grieta:['k.....','.kk...','...k..','....kk'],
    hoja:['..aA..','.aAak.','aaak..','kkk...'],
    nieve:['.sSS..','sSSSS.','sSSSss','.sss..'],
    rama:['.....a','a..aa.','.aa...','...a..']
  };
  var TILEKIT_EXTRA = {
    pampa:['flor','mata','roca'], litoral:['hoja','charco','mata'], monte:['roca','rama','mata'],
    sierras:['roca','grieta','mata'], patagonia:['roca','mata','grieta'], puna:['roca','grieta','mata'],
    delta:['hoja','hoja','mata'], conurbano:['grieta','roca','charco'], capital:['grieta','mata','hoja'],
    selva:['flor','hoja','rama'], chaco:['rama','mata','roca'], andes:['nieve','roca','nieve'],
    malvinas:['charco','roca','flor']
  };
  var tilekitTexCache = {};
  var tilekitMatCache = {};

  function tilekitCss(hex, f) {
    var n = (typeof hex === 'number') ? hex : 0x7d9a52;
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function adj(v) { return Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))); }
    return 'rgb(' + adj(r) + ',' + adj(g) + ',' + adj(b) + ')';
  }

  function tilekitTexture(typeId, variant, color, accent) {
    var THREE = global.THREE;
    if (!THREE || !TILEKIT_GRIDS[typeId]) return null;
    var key = typeId + '|' + variant + '|' + color + '|' + accent;
    if (tilekitTexCache[key]) return tilekitTexCache[key];
    var pal = {
      '-': tilekitCss(color, 0), '1': tilekitCss(color, -0.18), '3': tilekitCss(color, 0.18),
      'k': tilekitCss(color, -0.45), 'a': tilekitCss(accent, 0), 'A': tilekitCss(accent, 0.3),
      'w': '#3d6f7a', 'W': '#8fc4c8', 's': '#c3ccd8', 'S': '#f2f5f8', 'y': '#f0c430'
    };
    var grid = TILEKIT_GRIDS[typeId].slice(0, 16).map(function (r) {
      return (r + '----------------').slice(0, 16).split('');
    });
    if (variant > 0 && TILEKIT_EXTRA[typeId]) {
      var stamp = TILEKIT_STAMPS[TILEKIT_EXTRA[typeId][variant - 1]];
      var oxs = [3, 7, 5], oys = [8, 3, 6];
      var ox = oxs[variant - 1], oy = oys[variant - 1];
      if (stamp) stamp.forEach(function (r, y) {
        r.split('').forEach(function (ch, x) {
          if (ch !== '.' && grid[oy + y] && grid[oy + y][ox + x] !== undefined) grid[oy + y][ox + x] = ch;
        });
      });
    }
    var c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    var g2 = c.getContext('2d');
    g2.imageSmoothingEnabled = false;
    for (var y = 0; y < 16; y++) {
      for (var x = 0; x < 16; x++) {
        g2.fillStyle = pal[grid[y][x]] || pal['-'];
        g2.fillRect(x, y, 1, 1);
      }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tilekitTexCache[key] = tex;
    return tex;
  }

  function tilekitMaterial(typeId, variant, color, accent) {
    var THREE = global.THREE;
    var tex = tilekitTexture(typeId, variant, color, accent);
    if (!THREE || !tex) return null;
    var key = typeId + '|' + variant + '|' + color + '|' + accent;
    if (tilekitMatCache[key]) return tilekitMatCache[key];
    var m = new THREE.MeshStandardMaterial({
      map: tex, roughness: typeId === 'delta' ? 0.5 : 0.92, metalness: 0
    });
    m.onBeforeCompile = function (s) {
      s.vertexShader = 'varying vec2 vW;\n' + s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvec4 wp=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvW=(modelMatrix*wp).xz;');
      s.fragmentShader = 'varying vec2 vW;\n' + s.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb*=1.0+0.07*sin(vW.x*0.31+sin(vW.y*0.17)*2.0)*sin(vW.y*0.27);');
    };
    tilekitMatCache[key] = m;
    return m;
  }

  function tileVariantFor(index) {
    var h = 2166136261;
    var s = String(ctx.quadrantId || '') + ':' + index;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 7) % 4;
  }

  function seededRandFor(seedStr) {
    var h = 2166136261;
    var s = String(seedStr || 'tile');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h >>>= 0;
    return function () {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  }

  // ---- registro de colliders solidos de un grupo (props de bioma / mini-casas) ----
  function collectFlaggedMeshes(root, flag) {
    var out = [];
    if (!root) return out;
    try {
      root.traverse(function (o) {
        if (o && o.isMesh && o.userData && o.userData[flag]) out.push(o);
      });
    } catch (e) {}
    return out;
  }

  function setGroupColliders(root, on, flag) {
    if (!root || typeof collidableObjects === 'undefined' || !collidableObjects) return;
    var list = collectFlaggedMeshes(root, flag || 'biomeSolid');
    try { root.userData._biomeSolidMeshes = list; } catch (e) {}
    if (on) {
      try { root.updateWorldMatrix(true, true); } catch (eU) {}
      list.forEach(function (m) {
        try {
          m.userData.solid = true;
          m.isStatic = true;
          m.userData.worldBoundingBox = new global.THREE.Box3().setFromObject(m, true);
        } catch (eB) {}
        if (collidableObjects.indexOf(m) === -1) collidableObjects.push(m);
      });
    } else {
      list.forEach(function (m) {
        var ci = collidableObjects.indexOf(m);
        if (ci > -1) collidableObjects.splice(ci, 1);
      });
    }
  }

  function unregisterGroupColliders(root) {
    if (!root || typeof collidableObjects === 'undefined' || !collidableObjects) return;
    var meshes = [];
    try { root.traverse(function (o) { if (o && o.isMesh) meshes.push(o); }); } catch (e) {}
    meshes.forEach(function (m) {
      var ci = collidableObjects.indexOf(m);
      if (ci > -1) collidableObjects.splice(ci, 1);
    });
  }

  // ---- props de bioma: pixel props layers25d (mismo formato que el catalogo
  // LOOK de herramientas/nodos: grillas ASCII + paleta corta + pixeles sin
  // suavizado via makeMergedPixelLayers / makePixelTextureFromGrid) ----
  function pixLayer(grid, depth, zOff) { return { grid: grid, depth: depth, zOffset: zOff || 0 }; }

  var PIXEL_PROP_DEFS = {
    tuft: { ps: 0.07, pal: { '1': 0x2f6b2d, '2': 0x4f9a55, '3': 0x8fce6a }, layers: [
      pixLayer(['...3....2...', '..232..33...', '.23.2.3.2...', '22322232231.', '12221221221.', '.1111111111.'], 0.2, 0),
      pixLayer(['..3...2.....', '.232.33.....', '22322232....', '12221221....', '.1111111....'], 0.08, 0.14),
      pixLayer(['..3...2.....', '.232.33.....', '22322232....', '12221221....', '.1111111....'], 0.08, -0.14)
    ]},
    flower: { ps: 0.06, pal: { g: 0x3f6b2d, y: 0xf0c430, o: 0xe08800, w: 0xfff6d8 }, layers: [
      pixLayer(['..yy....', '.yoyoy..', 'yywowyy.', '.yoyoy..', '..yy....', '...g....', '..gg....', '..gg....', '.ggg....'], 0.12, 0),
      pixLayer(['..y.....', '.yoy....', '..y.....', '...g....', '...g....', '..g.....'], 0.05, 0.09),
      pixLayer(['..y.....', '.yoy....', '..y.....', '...g....', '...g....', '..g.....'], 0.05, -0.09)
    ]},
    bush: { ps: 0.09, pal: { '1': 0x2f6b35, '2': 0x4f9a55, '3': 0x8fce6a, '4': 0xc4e884 }, layers: [
      pixLayer(['.....444......', '...443344.....', '..433222334...', '.43221222234..', '44322222212344', '43222222222134', '.11222222211..', '..111111111...'], 0.34, 0),
      pixLayer(['....444.......', '..43344334....', '.4322222234...', '432222222234..', '.1122222211...', '..11111111....'], 0.12, 0.23),
      pixLayer(['....444.......', '..43344334....', '.4322222234...', '432222222234..', '.1122222211...', '..11111111....'], 0.12, -0.23)
    ]},
    rockSmall: { ps: 0.1, pal: { '1': 0x5c6066, '2': 0x8a8f96, '3': 0xb0b4ba, '4': 0x787f86 }, layers: [
      pixLayer(['....1111....', '..11444211..', '.1332222211.', '133222222331', '122222222221', '.1111111111.'], 0.3, 0),
      pixLayer(['.....111....', '...144421...', '..13322231..', '.332222233...', '..1111111...'], 0.1, 0.2),
      pixLayer(['.....111....', '...144421...', '..13322231..', '.332222233...', '..1111111...'], 0.1, -0.2)
    ]},
    log: { ps: 0.09, pal: { '1': 0x4a2e1a, '2': 0x6e4526, '3': 0x8f5d38, '4': 0xb08a5a }, layers: [
      pixLayer(['..............', '....111111....', '..1332222231..', '.1322222222321', '..1111111111..'], 0.22, 0),
      pixLayer(['....1111......', '..13222331....', '.322222223....', '..111111......'], 0.08, 0.15),
      pixLayer(['....1111......', '..13222331....', '.322222223....', '..111111......'], 0.08, -0.15)
    ]},
    cactus: { ps: 0.11, pal: { g: 0x3f7f45, G: 0x5da85f, l: 0x9fd08a, k: 0x24402a }, layers: [
      pixLayer(['...gggg...', '..gGGGGg..', '.gGgGGgGg.', '.gGGGGGGg.', 'kggggggggk', '...gggg...', '...gggg...', '...gggg...', '..gggggg..'], 0.26, 0),
      pixLayer(['...ggg....', '..gGGGg...', '.gGGGGGg..', '...gggg...', '...ggg....', '..gggg....'], 0.1, 0.18),
      pixLayer(['...ggg....', '..gGGGg...', '.gGGGGGg..', '...gggg...', '...ggg....', '..gggg....'], 0.1, -0.18)
    ]},
    snowmound: { ps: 0.13, pal: { s: 0xc3ccd8, S: 0xf2f5f8, b: 0x9fb2c8 }, layers: [
      pixLayer(['.....SS.....', '...SSSSSS...', '..SSsSSSSs..', '.SSsSSSSsS..', 'SSSSSSSSSSs.', '.bbbbbbbb...'], 0.36, 0),
      pixLayer(['....SSS.....', '..SSSSSSS...', '.SSsSSSSs...', 'SSSSSSSSs...', '.bbbbbbb....'], 0.12, 0.24),
      pixLayer(['....SSS.....', '..SSSSSSS...', '.SSsSSSSs...', 'SSSSSSSSs...', '.bbbbbbb....'], 0.12, -0.24)
    ]},
    treeFallback: { ps: 0.16, pal: { '1': 0x1b2a1b, '2': 0x2d5a2d, '3': 0x4f9a55, '4': 0x8fce6a, a: 0x6b4a2c, b: 0x8f6b3d, c: 0xb08a5a }, layers: [
      pixLayer(['....3333......', '..23443322....', '.23433223321..', '2332212343211.', '1221112232211.', '.1111abca111..', '.....abca.....', '.....abca.....', '....aabcaa....', '...aaabbbcaaa..'], 0.5, 0),
      pixLayer(['...34433......', '..34332233....', '.3322123432...', '.2211122322...', '..11.abca.....', '.....abca.....', '....abcbca....', '...aabbbcaa...'], 0.18, 0.34),
      pixLayer(['...34433......', '..34332233....', '.3322123432...', '.2211122322...', '..11.abca.....', '.....abca.....', '....abcbca....', '...aabbbcaa...'], 0.18, -0.34)
    ]}
  };

  var PIXEL_FLAT_DEFS = {
    puddle: { pal: { k: 0x26343a, w: 0x3d6f7a, W: 0x8fc4c8, s: 0xc3ccd8 }, grid: [
      '....kkkk....', '..kkwwwwkk..', '.kwwWWwwwwwk.', '.kwwwwwwsswk.', '..kkwwwwkk..', '....kkkk....'] },
    crack: { pal: { k: 0x2e2a24, a: 0x5a4a33 }, grid: [
      'k...........', '.kk.........', '...kkk......', '.....kk..a..', '...a.kkk....', '..kkk.......', '............'] },
    snowpatch: { pal: { S: 0xf2f5f8, s: 0xc3ccd8 }, grid: [
      '....SSSS....', '..SSSSSSSS..', '.SSsSSSSSsS.', '.SSSSSSSSs..', '..SSSSSS....', '....SSSS....'] }
  };

  var pixelPropCache = {};
  function pixelPropMesh(kind) {
    var THREE = global.THREE;
    if (!THREE || typeof global.makeMergedPixelLayers !== 'function') return null;
    var def = PIXEL_PROP_DEFS[kind];
    if (!def) return null;
    var cached = pixelPropCache[kind];
    if (!cached) {
      var proto = global.makeMergedPixelLayers(def.layers, def.pal, def.ps);
      if (!proto) return null;
      try { proto.geometry.__sharedEmblem = true; } catch (e) {}
      try { proto.material.userData = proto.material.userData || {}; proto.material.userData.__sharedBiomeMat = true; } catch (e2) {}
      cached = pixelPropCache[kind] = { geo: proto.geometry, mat: proto.material };
    }
    return new THREE.Mesh(cached.geo, cached.mat);
  }

  var pixelFlatMatCache = {};
  var pixelFlatGeo = null;
  function pixelFlatMesh(kind, size) {
    var THREE = global.THREE;
    var def = PIXEL_FLAT_DEFS[kind];
    if (!THREE || !def || typeof global.makePixelTextureFromGrid !== 'function') return null;
    if (!pixelFlatGeo) pixelFlatGeo = new THREE.PlaneGeometry(1, 1);
    var mat = pixelFlatMatCache[kind];
    if (!mat) {
      var tex = global.makePixelTextureFromGrid(def.grid, def.pal, 'biomeflat-' + kind);
      if (!tex) return null;
      mat = new THREE.MeshStandardMaterial({
        map: tex, transparent: true, alphaTest: 0.08, roughness: kind === 'puddle' ? 0.25 : 0.95,
        metalness: 0, polygonOffset: true, polygonOffsetFactor: -1
      });
      try { mat.userData = mat.userData || {}; mat.userData.__sharedBiomeMat = true; } catch (e) {}
      pixelFlatMatCache[kind] = mat;
    }
    var m = new THREE.Mesh(pixelFlatGeo, mat);
    m.scale.set(size || 2, size || 2, 1);
    m.rotation.x = -Math.PI / 2;
    m.raycast = function () {};
    return m;
  }

  function catalogPropMesh(id, scale) {
    try {
      if (typeof global.meshNearFromLook !== 'function') return null;
      var g = global.meshNearFromLook(id);
      if (!g) return null;
      if (scale && scale !== 1) g.scale.setScalar(scale);
      return g;
    } catch (e) { return null; }
  }

  var BIOME_RECIPES = {
    pampa: [['tuft', 6], ['flower', 2], ['pebble', 1]],
    litoral: [['puddle', 1], ['tuft', 5], ['leaf', 2], ['mushroom', 1]],
    monte: [['pebble', 2], ['tuft', 3], ['twig', 2]],
    sierras: [['pebble', 2], ['crack', 1], ['leaf', 1]],
    patagonia: [['pebble', 3], ['tuft', 3]],
    puna: [['crack', 2], ['pebble', 2]],
    delta: [['leaf', 2], ['tuft', 3], ['puddle', 1]],
    conurbano: [['crack', 2], ['pebble', 1]],
    capital: [],
    selva: [['leaf', 3], ['tuft', 3], ['twig', 1], ['flower', 1], ['mushroom', 1]],
    chaco: [['crack', 1], ['twig', 2], ['tuft', 3], ['leaf', 1]],
    andes: [['snow', 2], ['pebble', 2], ['crack', 1]],
    malvinas: [['tuft', 6], ['pebble', 2], ['puddle', 1]]
  };

  function buildBiomeProps(typeId, color, accent, seedStr) {
    var THREE = global.THREE;
    var recipe = BIOME_RECIPES[typeId];
    if (!THREE || !recipe || !recipe.length || !layout) return null;
    var rand = seededRandFor(seedStr);
    var grp = new THREE.Group();
    grp.name = 'BiomeProps';
    grp.userData.mats = [];
    var half = layout.cell * 0.42;
    function spot() {
      for (var t = 0; t < 5; t++) {
        var x = (rand() * 2 - 1) * half;
        var z = (rand() * 2 - 1) * half;
        if (Math.hypot(x, z) > 3.2) return { x: x, z: z };
      }
      return { x: half * 0.8, z: half * 0.8 };
    }
    function markSolids(root) {
      root.traverse(function (o) {
        if (o && o.isMesh && !(o.userData && o.userData.lookCollider)) {
          o.userData.biomeSolid = true;
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
    }
    function addPixel(kind, solid, scaleMul) {
      var at = spot();
      var m = pixelPropMesh(kind);
      if (!m) return;
      m.position.set(at.x, 0, at.z);
      m.rotation.y = rand() * Math.PI * 2;
      var s = (0.85 + rand() * 0.45) * (scaleMul || 1);
      m.scale.setScalar(s);
      if (solid) { m.userData.biomeSolid = true; m.castShadow = true; m.receiveShadow = true; }
      else m.raycast = function () {};
      grp.add(m);
    }
    function addFlat(kind, sizeMul) {
      var at = spot();
      var m = pixelFlatMesh(kind, 2.1 * (sizeMul || 1) * (0.8 + rand() * 0.5));
      if (!m) return;
      m.position.set(at.x, 0.015, at.z);
      m.rotation.z = rand() * Math.PI * 2;
      grp.add(m);
    }
    function addKind(kind) {
      if (kind === 'tuft') addPixel('tuft', false);
      else if (kind === 'flower') addPixel('flower', false);
      else if (kind === 'leaf') addPixel('bush', true);
      else if (kind === 'pebble') addPixel('rockSmall', true);
      else if (kind === 'twig') addPixel('log', true);
      else if (kind === 'puddle') addFlat('puddle', 1);
      else if (kind === 'crack') addFlat('crack', 1);
      else if (kind === 'snow') addFlat('snowpatch', 1.2);
      else if (kind === 'mushroom') {
        var at = spot();
        var g = catalogPropMesh('decor:mushroom', 0.95);
        if (!g) { addPixel('bush', true); return; }
        g.position.set(at.x, 0, at.z);
        g.rotation.y = rand() * Math.PI * 2;
        markSolids(g);
        grp.add(g);
      }
    }
    recipe.forEach(function (entry) {
      var kind = entry[0], n = entry[1] || 1;
      for (var i = 0; i < n; i++) addKind(kind);
    });
    return grp;
  }

  function disposeBiomeProps(grp) {
    if (!grp) return;
    try {
      grp.traverse(function (o) {
        if (!o || !o.isMesh) return;
        if (o.material && !(o.material.userData && o.material.userData.__sharedBiomeMat)) {
          try { o.material.dispose(); } catch (e) {}
        }
        if (o.geometry && !o.geometry.__sharedEmblem && o.geometry.dispose) {
          try { o.geometry.dispose(); } catch (e2) {}
        }
      });
    } catch (e3) {}
  }

  function markEmblemSolids(root, solid) {
    try {
      root.traverse(function (o) {
        if (!o || !o.isMesh) return;
        if (o.userData && o.userData.lookCollider) return;
        if (solid) {
          o.userData.biomeSolid = true;
          o.castShadow = true;
          o.receiveShadow = true;
        } else {
          o.raycast = function () {};
        }
      });
    } catch (e) {}
  }

  function buildTileEmblem(kind, color, accent) {
    var THREE = global.THREE;
    if (!THREE) return null;
    var em = new THREE.Group();
    em.name = 'BiomeEmblem';
    var sprite = null;
    if (kind === 'tree') {
      sprite = catalogPropMesh('decor:tree', 1.35) || pixelPropMesh('treeFallback');
      if (sprite && sprite.isMesh) { markEmblemSolids(sprite, true); em.add(sprite); return em; }
      if (sprite) { markEmblemSolids(sprite, true); em.add(sprite); return em; }
      return null;
    }
    if (kind === 'rock') {
      sprite = catalogPropMesh('decor:rock', 1.25);
      if (!sprite) {
        var rm = pixelPropMesh('rockSmall');
        if (!rm) return null;
        rm.scale.setScalar(1.7);
        markEmblemSolids(rm, true);
        em.add(rm);
        return em;
      }
      markEmblemSolids(sprite, true);
      em.add(sprite);
      return em;
    }
    if (kind === 'cactus') {
      var cm = pixelPropMesh('cactus');
      if (!cm) return null;
      markEmblemSolids(cm, true);
      em.add(cm);
      return em;
    }
    if (kind === 'water') {
      var flat = pixelFlatMesh('puddle', 4.4);
      if (!flat) return null;
      flat.position.y = 0.02;
      em.add(flat);
      return em;
    }
    if (kind === 'city') {
      sprite = catalogPropMesh('decor:house', 0.62);
      if (!sprite) {
        var hm = pixelPropMesh('bush');
        if (!hm) return null;
        hm.scale.setScalar(1.3);
        markEmblemSolids(hm, true);
        em.add(hm);
        return em;
      }
      markEmblemSolids(sprite, true);
      em.add(sprite);
      return em;
    }
    if (kind === 'snow') {
      var sm = pixelPropMesh('snowmound');
      if (!sm) return null;
      markEmblemSolids(sm, true);
      em.add(sm);
      return em;
    }
    // grass (default): tuft pixel grande
    var tm = pixelPropMesh('tuft');
    if (!tm) return null;
    tm.scale.setScalar(2.6);
    markEmblemSolids(tm, true);
    em.add(tm);
    return em;
  }

  function applyTileTypesToLayer() {
    if (!group || !layout) return;
    for (var i = 0; i < 16; i++) {
      if (tileEmblems[i]) {
        unregisterGroupColliders(tileEmblems[i]);
        try { group.remove(tileEmblems[i]); } catch (e) {}
        disposeEmblem(tileEmblems[i]);
        tileEmblems[i] = null;
      }
      if (tileProps[i]) {
        unregisterGroupColliders(tileProps[i]);
        try { group.remove(tileProps[i]); } catch (e2) {}
        disposeBiomeProps(tileProps[i]);
        tileProps[i] = null;
      }
      var t = tileTypes[i];
      var bc = biomeCells[i];
      if (bc) {
        var bmat = (t && t.id) ? tilekitMaterial(t.id, tileVariantFor(i), t.color, t.accent) : null;
        if (bmat) { bc.material = bmat; bc.visible = true; bc.userData.hasGrid = true; }
        else { bc.visible = false; bc.userData.hasGrid = false; }
      }
      if (!t || !t.emblem) continue;
      var c = tileCenter(i);
      var em = buildTileEmblem(t.emblem, t.color, t.accent);
      if (em) {
        em.position.set(c.x + layout.cell * 0.28, floorY, c.z + layout.cell * 0.28);
        em.name = 'QuadrantTileBiome_' + i;
        group.add(em);
        setGroupColliders(em, true, 'biomeSolid');
        tileEmblems[i] = em;
      }
      var props = buildBiomeProps(t.id, t.color, t.accent,
        String(ctx.quadrantId || '') + ':' + i + ':' + t.id);
      if (props) {
        props.position.set(c.x, floorY, c.z);
        props.name = 'QuadrantTileProps_' + i;
        group.add(props);
        setGroupColliders(props, true, 'biomeSolid');
        tileProps[i] = props;
      }
    }
  }

  function setTileTypes(list) {
    tileTypes = Array.isArray(list) ? list.slice(0, 16) : [];
    if (group) {
      applyTileTypesToLayer();
      applyControl();
    }
  }

  function clear() {
    if (group) {
      try {
        if (typeof scene !== 'undefined' && scene && group.parent === scene) scene.remove(group);
      } catch (e) {}
      try {
        if (typeof collidableObjects !== 'undefined' && group) {
          var deadMeshes = [];
          group.traverse(function (o) { if (o && o.isMesh) deadMeshes.push(o); });
          for (var ci = collidableObjects.length - 1; ci >= 0; ci--) {
            if (deadMeshes.indexOf(collidableObjects[ci]) > -1) {
              collidableObjects.splice(ci, 1);
            }
          }
        }
      } catch (e) {}
      disposeObject(group);
    }
    group = null;
    floorCells = [];
    markers = [];
    tileOwners = [];
    tileEmblems = [];
    tileProps = [];
    biomeCells = [];
    highlight = null;
    builtKey = '';
    layout = null;
  }

  function groundTopY() {
    var y = 0.125;
    try {
      if (typeof roomGround !== 'undefined' && roomGround && roomGround.collider && global.THREE) {
        var box = new global.THREE.Box3().setFromObject(roomGround.collider);
        if (box && isFinite(box.max.y)) y = box.max.y;
      }
    } catch (e) {}
    return y + 0.014;
  }

  function build(def, quadrantId) {
    var THREE = global.THREE;
    if (!THREE || typeof scene === 'undefined' || !scene) return false;
    var size = (def && def.size) || 160;
    var half = size / 2;
    var cell = size / 4;
    var gap = Math.max(0.5, cell * 0.022);
    floorY = groundTopY();
    layout = { size: size, half: half, cell: cell, gap: gap };
    builtKey = quadrantId + ':' + size;

    group = new THREE.Group();
    group.name = 'QuadrantTileLayer';
    group.userData.isQuadrantTileLayer = true;

    var floorGeo = new THREE.PlaneGeometry(cell - gap, cell - gap);
    for (var i = 0; i < 16; i++) {
      var c = tileCenter(i);
      // Iluminado (no básico): de noche el piso ya no brilla solo; la luz
      // viene del ambiente y de las fuentes de la capital.
      var mat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_FILL,
        transparent: true,
        opacity: NEUTRAL_OPACITY,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 0.95,
        metalness: 0
      });
      // Piso de bioma TileKit (opaco, textura 16x16 del tipo): va debajo del
      // tinte de control para no perder la lectura de dueño del tile.
      var biomeMesh = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({
        color: NEUTRAL_FILL, roughness: 0.95, metalness: 0
      }));
      biomeMesh.rotation.x = -Math.PI / 2;
      biomeMesh.position.set(c.x, floorY, c.z);
      biomeMesh.name = 'QuadrantTileBiomeGround_' + i;
      biomeMesh.raycast = function () {};
      group.add(biomeMesh);
      biomeCells.push(biomeMesh);

      var mesh = new THREE.Mesh(floorGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(c.x, floorY + 0.012, c.z);
      mesh.name = 'QuadrantTileFloor_' + i;
      mesh.renderOrder = 1;
      mesh.raycast = function () {};
      group.add(mesh);
      floorCells.push(mesh);

      // Marcador chico por tile: base + poste + cristal con color del dueño.
      var marker = new THREE.Group();
      marker.position.set(c.x, floorY, c.z);
      marker.name = 'QuadrantTileMarker_' + i;
      marker.isInteractable = true;
      marker.userData.isTileMarker = true;
      marker.userData.tileIndex = i;
      marker.userData.interactPrompt = 'Reclamar tile';
      marker.userData.interact = (function (idx) {
        return function () {
          if (typeof ctx.onClaim === 'function') ctx.onClaim(idx);
        };
      })(i);

      var baseMat = new THREE.MeshStandardMaterial({ color: 0x20261d, roughness: 0.9, metalness: 0.05 });
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.14, 10), baseMat);
      base.position.y = 0.07;
      base.castShadow = false;

      var poleMat = new THREE.MeshStandardMaterial({ color: 0x8a8f86, roughness: 0.45, metalness: 0.55 });
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.05, 6), poleMat);
      pole.position.y = 0.62;
      pole.castShadow = false;

      var crystalMat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_MARKER,
        emissive: NEUTRAL_MARKER,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.15
      });
      var crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), crystalMat);
      crystal.position.y = 1.33;
      crystal.castShadow = false;

      marker.add(base);
      marker.add(pole);
      marker.add(crystal);
      marker.userData.markerBase = base;
      marker.userData.markerPole = pole;
      marker.userData.markerCrystal = crystal;
      group.add(marker);
      markers.push(marker);
    }

    // Resaltado del tile actual: marco ámbar + velo suave.
    highlight = new THREE.Group();
    highlight.name = 'QuadrantTileHighlight';
    var hlFillMat = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_COLOR,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var hlFill = new THREE.Mesh(new THREE.PlaneGeometry(cell - gap, cell - gap), hlFillMat);
    hlFill.rotation.x = -Math.PI / 2;
    hlFill.position.y = 0.024;
    hlFill.renderOrder = 2;
    hlFill.raycast = function () {};
    highlight.add(hlFill);

    var bar = Math.max(0.35, cell * 0.018);
    var span = cell - gap;
    var hlMat = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_COLOR,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var edges = [
      { w: span, d: bar, x: 0, z: -(span - bar) / 2 },
      { w: span, d: bar, x: 0, z: (span - bar) / 2 },
      { w: bar, d: span - bar, x: -(span - bar) / 2, z: 0 },
      { w: bar, d: span - bar, x: (span - bar) / 2, z: 0 }
    ];
    edges.forEach(function (e4) {
      var edge = new THREE.Mesh(new THREE.PlaneGeometry(e4.w, e4.d), hlMat.clone());
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(e4.x, 0.03, e4.z);
      edge.renderOrder = 3;
      edge.raycast = function () {};
      highlight.add(edge);
    });
    group.add(highlight);

    applyTileTypesToLayer();
    scene.add(group);
    return true;
  }

  function worldMapRef() {
    return global.LaGrietaWorldMap || null;
  }

  function capitalOwnerOf(quadrantId) {
    if (!quadrantId) return null;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.capitalOwnerForQuadrant === 'function') {
        return normalizeFaction(wm.capitalOwnerForQuadrant(quadrantId));
      }
    } catch (e) {}
    return null;
  }

  function tileInPerimeter(quadrantId, index) {
    if (!quadrantId) return true;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.tileInPerimeter === 'function') {
        return !!wm.tileInPerimeter(quadrantId, index);
      }
    } catch (e) {}
    return true;
  }

  function quadrantInPerimeter(quadrantId) {
    if (!quadrantId) return false;
    try {
      var wm = worldMapRef();
      if (wm && typeof wm.quadrantInPerimeter === 'function') {
        return !!wm.quadrantInPerimeter(quadrantId);
      }
    } catch (e) {}
    return true;
  }

  function tileOwnerAt(index) {
    var qid = ctx.quadrantId;
    if (qid && !tileInPerimeter(qid, index)) return null;
    var cap = capitalOwnerOf(qid);
    if (cap) return cap;
    var control = ctx.control;
    var tiles = control && control.tiles;
    if (tiles && tiles[index]) {
      return normalizeFaction(tiles[index].f);
    }
    // Sin tiles reales no hay dueño: el control macro no siembra el piso.
    return null;
  }

  var highlightEnabled = false;
  function setHighlightEnabled(v) {
    highlightEnabled = !!v;
    updateHighlight();
  }

  function updateHighlight() {
    if (!highlight) return;
    if (!highlightEnabled) { highlight.visible = false; return; }
    var index = Number(ctx.tile);
    if (!isFinite(index) || index < 0 || index > 15 ||
        (ctx.quadrantId && !tileInPerimeter(ctx.quadrantId, index))) {
      highlight.visible = false;
      return;
    }
    var c = tileCenter(index);
    highlight.position.set(c.x, floorY, c.z);
    highlight.visible = true;
  }

  // Capital: el mini-tótem inactivo de cada tile pasa a ser una casita de la
  // facción (sin spawn ni interacción). Se crea una sola vez por marcador.
  //
  // Collider OBB (2026-12-31): la casa rota por tile (atan2 al centro) y su
  // AABB mundo se inflaba a un cuadrado con esquinas vacías — el jugador
  // chocaba con aire en las esquinas y el frente no coincidía con la hoja.
  // Ahora hay UN proxy invisible clon del cuerpo principal, hijo de la casa
  // (hereda rotación/escala), con ejes orientados guardados: el resolver
  // hace SAT contra él y el volumen sólido sigue la dirección del prop.
  function buildCapitalTileHouse(marker, factionKey, idx) {
    try {
      if (typeof createFactionHouse !== 'function') return null;
      var variant = (typeof houseVariantForFaction === 'function') ?
        houseVariantForFaction(factionKey) : null;
      if (!variant) return null;
      var house = createFactionHouse(variant);
      if (!house) return null;
      var cIdx = tileCenter(idx);
      house.scale.setScalar(0.85);
      house.rotation.y = Math.atan2(-cIdx.x, -cIdx.z);
      marker.add(house);
      marker.userData.capitalHouse = house;
      // Cuerpo principal = mesh isCollider de mayor volumen (mismo criterio
      // que placeFactionHouse para elegir mainCol).
      var body = null, bodyVol = -1;
      house.traverse(function (o) {
        if (!o || !o.isMesh || !(o.userData && o.userData.isCollider)) return;
        var p = o.geometry && o.geometry.parameters;
        if (!p || !p.width) return;
        var v = p.width * p.height * p.depth;
        if (v > bodyVol) { bodyVol = v; body = o; }
      });
      if (!body) return house;
      var bp = body.geometry.parameters;
      var proxy = new THREE.Mesh(
        new THREE.BoxGeometry(bp.width, bp.height, bp.depth),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.name = 'CapitalTileHouseOBB';
      proxy.position.copy(body.position);
      proxy.rotation.copy(body.rotation);
      proxy.userData.solid = true;
      proxy.userData.obb = true;
      proxy.isStatic = true;
      house.add(proxy);
      try {
        proxy.updateWorldMatrix(true, true);
        var m = proxy.matrixWorld.elements;
        var ax = new THREE.Vector3(m[0], m[1], m[2]);
        var ay = new THREE.Vector3(m[4], m[5], m[6]);
        var az = new THREE.Vector3(m[8], m[9], m[10]);
        var sx = ax.length(), sy = ay.length(), sz = az.length();
        proxy.userData.obbCenter = new THREE.Vector3(m[12], m[13], m[14]);
        proxy.userData.obbAxes = [ax.normalize(), ay.normalize(), az.normalize()];
        proxy.userData.obbHalf = [bp.width * sx / 2, bp.height * sy / 2, bp.depth * sz / 2];
        proxy.userData.worldBoundingBox = new THREE.Box3().setFromObject(proxy, true);
      } catch (eObb) { return house; }
      marker.userData.capitalHouseProxy = proxy;
      return house;
    } catch (e2) { return null; }
  }

  // Registra/quita el proxy OBB de la casa del tile según visibilidad capital.
  function setCapitalTileHouseCollider(marker, on) {
    var proxy = marker.userData.capitalHouseProxy;
    if (!proxy || typeof collidableObjects === 'undefined' || !collidableObjects) return;
    var ci = collidableObjects.indexOf(proxy);
    if (on) {
      proxy.visible = true;
      if (ci === -1) collidableObjects.push(proxy);
    } else {
      proxy.visible = false;
      if (ci > -1) collidableObjects.splice(ci, 1);
    }
  }

  function applyControl() {
    var playerF = normalizeFaction(ctx.playerFaction);
    var capOwner = capitalOwnerOf(ctx.quadrantId);
    for (var i = 0; i < 16; i++) {
      var land = tileInPerimeter(ctx.quadrantId, i);
      var owner = land ? tileOwnerAt(i) : null;
      tileOwners[i] = owner;
      var cellMesh = floorCells[i];
      var ttype = tileTypes[i] || null;
      var biomeColor = (ttype && typeof ttype.color === 'number') ? ttype.color : NEUTRAL_FILL;
      if (cellMesh && cellMesh.material) {
        if (!land) {
          // Agua: borde del mundo explorado. Se representa como agua y no
          // siembra ni reclama nada (emblema y marcador ya están ocultos).
          cellMesh.material.color.setHex(WATER_FILL);
          cellMesh.material.opacity = 0.82;
        } else {
          cellMesh.material.color.setHex(owner ? colorHex(owner) : biomeColor);
          cellMesh.material.opacity = owner ? OWNER_OPACITY : (ttype ? 0.24 : NEUTRAL_OPACITY);
        }
      }
      var emblem = tileEmblems[i];
      if (emblem) emblem.visible = !!land;
      var propsG = tileProps[i];
      if (propsG) propsG.visible = !!land;
      var biomeCell = biomeCells[i];
      if (biomeCell && biomeCell.userData.hasGrid) biomeCell.visible = !!land;
      var marker = markers[i];
      if (!marker) continue;
      marker.visible = land;
      marker.isInteractable = land && !capOwner;
      try {
        var capHouse = marker.userData.capitalHouse || null;
        if (capOwner && land) {
          if (!capHouse) capHouse = buildCapitalTileHouse(marker, capOwner, i);
          if (capHouse) {
            capHouse.visible = true;
            setCapitalTileHouseCollider(marker, true);
          }
          if (marker.userData.markerCrystal) marker.userData.markerCrystal.visible = false;
          if (marker.userData.markerPole) marker.userData.markerPole.visible = false;
          if (marker.userData.markerBase) marker.userData.markerBase.visible = false;
        } else if (capHouse) {
          setCapitalTileHouseCollider(marker, false);
          capHouse.visible = false;
          if (marker.userData.markerCrystal) marker.userData.markerCrystal.visible = true;
          if (marker.userData.markerPole) marker.userData.markerPole.visible = true;
          if (marker.userData.markerBase) marker.userData.markerBase.visible = true;
        }
      } catch (eCapHouse) {}
      var crystal = marker.userData.markerCrystal;
      if (crystal && crystal.material) {
        var col = owner ? colorHex(owner) : NEUTRAL_MARKER;
        crystal.material.color.setHex(col);
        crystal.material.emissive.setHex(col);
        crystal.material.emissiveIntensity = owner ? 0.45 : 0.18;
      }
      marker.userData.tileOwner = owner;
      marker.userData.tileInPerimeter = land;
      if (!land) {
        marker.userData.interactPrompt = 'Fuera de Argenlandia';
      } else if (capOwner) {
        marker.userData.interactPrompt = 'Capital permanente de ' + factionLabel(capOwner);
      } else if (!playerF) {
        marker.userData.interactPrompt = owner
          ? 'Tile de ' + factionLabel(owner) + ' · elegí bando para reclamar'
          : 'Tile neutral · elegí bando para reclamar';
      } else if (owner === playerF) {
        marker.userData.interactPrompt = 'Tile de tu facción (' + factionLabel(playerF) + ')';
      } else {
        marker.userData.interactPrompt = 'Reclamar tile para ' + factionLabel(playerF) +
          (owner ? ' (hoy ' + factionLabel(owner) + ')' : ' (neutral)');
      }
    }
    updateHighlight();
  }

  function sync(opts) {
    opts = opts || {};
    if (opts.quadrantId != null && opts.quadrantId !== ctx.quadrantId) {
      tileTypes = [];
    }
    if (opts.quadrantId != null) ctx.quadrantId = opts.quadrantId;
    if (opts.tile != null) {
      var t = Number(opts.tile);
      if (isFinite(t)) ctx.tile = t;
    }
    if (opts.control !== undefined) ctx.control = opts.control;
    if (opts.playerFaction !== undefined) ctx.playerFaction = normalizeFaction(opts.playerFaction);
    if (typeof opts.onClaim === 'function') ctx.onClaim = opts.onClaim;

    if (!ctx.quadrantId || !global.__lagrietaQuadrantMode ||
        !quadrantInPerimeter(ctx.quadrantId)) {
      if (group) clear();
      return false;
    }
    var def = null;
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.defs) def = LEVEL.defs['mundo-1'] || null;
    } catch (e) {}
    if (!def || typeof scene === 'undefined' || !scene || !global.THREE) return false;

    var key = ctx.quadrantId + ':' + ((def && def.size) || 160);
    if (!group || builtKey !== key) {
      clear();
      if (!build(def, ctx.quadrantId)) return false;
    } else if (group.parent !== scene) {
      try { scene.add(group); } catch (e2) {}
    }
    applyControl();
    return true;
  }

  function setTile(tile) {
    var t = Number(tile);
    if (!isFinite(t)) return;
    ctx.tile = t;
    updateHighlight();
  }

  function refresh() {
    if (!group) return false;
    applyControl();
    return true;
  }

  global.LaGrietaQuadrantTiles = {
    sync: sync,
    setTile: setTile,
    setTileTypes: setTileTypes,
    setHighlightEnabled: setHighlightEnabled,
    getTileTypes: function () { return tileTypes.slice(); },
    getTileOwners: function () { return tileOwners.slice(); },
    refresh: refresh,
    clear: clear,
    getInteractables: function () {
      return markers;
    },
    getState: function () {
      var cap = capitalOwnerOf(ctx.quadrantId);
      return {
        quadrantId: ctx.quadrantId,
        tile: ctx.tile,
        hasLayer: !!group,
        markers: markers.length,
        capitalOwner: cap,
        claimableTiles: (function () {
          var out = [];
          if (!ctx.quadrantId || cap) return out;
          for (var i = 0; i < 16; i++) {
            if (tileInPerimeter(ctx.quadrantId, i)) out.push(i);
          }
          return out;
        })()
      };
    }
  };
})(window);

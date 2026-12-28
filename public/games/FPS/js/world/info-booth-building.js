// js/world/info-booth-building.js — cabina de informes faccional (CANTERA prop cabina informes).
// LOAD: campaign phase, after identity/look, with market/house builders.
(function (global) {
  'use strict';

  var INFO_BOOTH_SPECS = {
    peronia: {
      variant: 'peronia',
      factionKey: 'peronia',
      label: 'Informes · Peronia',
      dialogId: 'info_booth',
      lookId: 'urban:info_booth_peronia',
      footprint: { w: 3.8, d: 2.8, h: 3.3, front: '+z' },
      windowAnchor: { x: 0, y: 1.65, z: 1.32, rotY: 0, width: 1.5, height: 1.15 },
      doorDecorAnchor: { x: 0.65, y: 0.12, z: -1.51, rotY: Math.PI },
      npcSpot: { x: 0, y: 0.12, z: -0.22, rotY: 0, radius: 0.5, clearH: 2.1 },
      interactAnchor: { x: 0, y: 1.32, z: 1.36, rotY: 0 },
      paletteTokens: {
        wall: 'paper-cream',
        wainscot: 'wood-prop',
        roof: 'wood-haft',
        trim: 'wood-haft',
        window: 'paper-sign',
        sign: 'paper-sign',
        signInk: 'accent-red',
        accent: 'faction-red-world',
        counter: 'wood-haft',
        propDetail: 'food',
        npcSkin: 'skin'
      },
      hotspots: [
        {
          id: 'A', kind: 'sign_roof', local: { x: 0, y: 3.1, z: 1.44 },
          dialogId: 'info_booth_welcome', label: 'Cartel Bienvenida',
          lines: [
            'BIENVENIDO A PERONIA (Conurbano)',
            'Si ves una vereda despareja, es patrimonio barrial.'
          ]
        },
        {
          id: 'B', kind: 'npc', local: { x: 0, y: 1.32, z: 1.36 },
          dialogId: 'info_booth_tutor', label: 'Atención · Vecino Tutor',
          lines: [
            'Buenas, vecino. Acá te tiro la posta:',
            'WASD caminás · E hablás/usás · Click picás o tirás.',
            'Juntá recursos afuera y pasá por la feria de al lado.'
          ]
        },
        {
          id: 'C', kind: 'sign_wall', local: { x: -1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_leader', label: 'Poster Líder · Perron',
          lines: [
            'PERRON · CONDUCCIÓN',
            '“Al compañero todo; al que no junta recurso, ni la hora.”'
          ]
        },
        {
          id: 'D', kind: 'sign_wall', local: { x: 1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_tramites', label: 'Cartelera Trámites',
          lines: [
            'TRÁMITES Y RECLAMO DE TILE',
            '1) Buscá lote libre. 2) Sellá reclamo. 3) Defendelo.'
          ]
        }
      ]
    },
    chetos: {
      variant: 'chetos',
      factionKey: 'chetoslovakia',
      label: 'Informes · Chetos',
      dialogId: 'info_booth',
      lookId: 'urban:info_booth_chetos',
      footprint: { w: 3.8, d: 2.8, h: 3.3, front: '+z' },
      windowAnchor: { x: 0, y: 1.65, z: 1.32, rotY: 0, width: 1.5, height: 1.15 },
      doorDecorAnchor: { x: 0.65, y: 0.12, z: -1.51, rotY: Math.PI },
      npcSpot: { x: 0, y: 0.12, z: -0.22, rotY: 0, radius: 0.5, clearH: 2.1 },
      interactAnchor: { x: 0, y: 1.32, z: 1.36, rotY: 0 },
      paletteTokens: {
        wall: 'struct-neutral',
        wainscot: 'metal-prop',
        roof: 'paper-white',
        trim: 'paper-white',
        window: 'metal-gun',
        sign: 'faction-blue-world',
        signInk: 'paper-white',
        accent: 'faction-blue-world',
        counter: 'paper-white',
        propDetail: 'claim-amber',
        badgeOk: 'ammo-box',
        npcSkin: 'skin'
      },
      hotspots: [
        {
          id: 'A', kind: 'sign_roof', local: { x: 0, y: 3.1, z: 1.44 },
          dialogId: 'info_booth_welcome', label: 'Cartel Atención Mall',
          lines: [
            'CHETOSLOVAQUIA · CHE-TO HILLS',
            'Módulo de Atención al Cliente. Favor de mantener la distancia.'
          ]
        },
        {
          id: 'B', kind: 'npc', local: { x: 0, y: 1.32, z: 1.36 },
          dialogId: 'info_booth_tutor', label: 'Asesor · Onboarding',
          lines: [
            'Hola, ¿cómo estás? Bienvenido a la experiencia.',
            'WASD para moverte · E para gestionar · Click para operar.',
            'Optimizá materiales y pasá por nuestro ATM de plaza.'
          ]
        },
        {
          id: 'C', kind: 'sign_wall', local: { x: -1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_leader', label: 'Poster Líder · BigotIA',
          lines: [
            'BIGOTIA · CEO SUPREMO',
            '“Eficiencia corporativa: un solo ojo rojo ve más que dos.”'
          ]
        },
        {
          id: 'D', kind: 'sign_wall', local: { x: 1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_tramites', label: 'Pantalla Gestión',
          lines: [
            'PORTAL DE GESTIÓN DE PARCELAS',
            '1) Validá tile. 2) Reclamá escritura. 3) Expensas al día.'
          ]
        }
      ]
    },
    franja: {
      variant: 'franja',
      factionKey: 'franjaDegrassa',
      label: 'Informes · Franja',
      dialogId: 'info_booth',
      lookId: 'urban:info_booth_franja',
      footprint: { w: 3.8, d: 2.8, h: 3.3, front: '+z' },
      windowAnchor: { x: 0, y: 1.65, z: 1.32, rotY: 0, width: 1.5, height: 1.15 },
      doorDecorAnchor: { x: 0.65, y: 0.12, z: -1.51, rotY: Math.PI },
      npcSpot: { x: 0, y: 0.12, z: -0.22, rotY: 0, radius: 0.5, clearH: 2.1 },
      interactAnchor: { x: 0, y: 1.32, z: 1.36, rotY: 0 },
      paletteTokens: {
        wall: 'wood-prop',
        wainscot: 'res-stone',
        roof: 'metal-prop',
        trim: 'claim-amber',
        window: 'paper-sign',
        sign: 'paper-sign',
        signInk: 'accent-red',
        accent: 'faction-yellow-world',
        counter: 'wood-prop',
        base: 'ground',
        npcSkin: 'skin'
      },
      hotspots: [
        {
          id: 'A', kind: 'sign_roof', local: { x: 0, y: 3.1, z: 1.44 },
          dialogId: 'info_booth_welcome', label: 'Cartel Cartón Arriba',
          lines: [
            'YNFORMES FRANJA (Villa Esperanza)',
            'Si se despega el cartel, pegale otra vuelta de cinta.'
          ]
        },
        {
          id: 'B', kind: 'npc', local: { x: 0, y: 1.32, z: 1.36 },
          dialogId: 'info_booth_tutor', label: 'Atiende · Barrio Tutor',
          lines: [
            '¿Qué hacés campeón? Todo lo básico en 10 segundos:',
            'WASD te movés · E agarrás/hablás · Click picás o tirás.',
            'No regales chatarra y vichá el kiosco de al lado.'
          ]
        },
        {
          id: 'C', kind: 'sign_wall', local: { x: -1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_leader', label: 'Poster Líder · Doña María',
          lines: [
            'DOÑA MARÍA · REFERENTA',
            '“Con dos chapas, cinta y ganas se levanta el barrio entero.”'
          ]
        },
        {
          id: 'D', kind: 'sign_wall', local: { x: 1.94, y: 1.55, z: 0 },
          dialogId: 'info_booth_tramites', label: 'Cartón Trámites',
          lines: [
            'COMO RECLAMAR TU LOTE',
            '1) Buscá baldío. 2) Plantá el reclamo. 3) No te duermas.'
          ]
        }
      ]
    }
  };

  function hexCss(hex) {
    return '#' + ('000000' + ((hex >>> 0).toString(16))).slice(-6);
  }

  function tokenHex(token) {
    if (typeof identityColor === 'function') return identityColor(token, 0xff00ff);
    return 0xff00ff;
  }

  function makePixelTexture(rows, paletteMap, opts) {
    opts = opts || {};
    var h = rows.length;
    var w = rows[0].length;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    for (var y = 0; y < h; y++) {
      var row = rows[y];
      for (var x = 0; x < w; x++) {
        var ch = row[x];
        if (!ch || ch === '.' || ch === ' ') continue;
        var col = paletteMap[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (opts.repeatX || opts.repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(opts.repeatX || 1, opts.repeatY || 1);
    }
    return tex;
  }

  var FONT_3X5 = {
    'A': ['010', '101', '111', '101', '101'],
    'B': ['110', '101', '110', '101', '110'],
    'C': ['011', '100', '100', '100', '011'],
    'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'],
    'F': ['111', '100', '110', '100', '100'],
    'G': ['011', '100', '101', '101', '011'],
    'H': ['101', '101', '111', '101', '101'],
    'I': ['111', '010', '010', '010', '111'],
    'J': ['001', '001', '001', '101', '010'],
    'L': ['100', '100', '100', '100', '111'],
    'M': ['101', '111', '111', '101', '101'],
    'N': ['101', '111', '111', '111', '101'],
    'O': ['010', '101', '101', '101', '010'],
    'P': ['110', '101', '110', '100', '100'],
    'Q': ['010', '101', '101', '011', '001'],
    'R': ['110', '101', '110', '101', '101'],
    'S': ['011', '100', '010', '001', '110'],
    'T': ['111', '010', '010', '010', '010'],
    'U': ['101', '101', '101', '101', '111'],
    'V': ['101', '101', '101', '101', '010'],
    'Y': ['101', '101', '010', '010', '010'],
    'Z': ['111', '001', '010', '100', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['110', '001', '010', '100', '111'],
    '3': ['110', '001', '010', '001', '110'],
    ':': ['000', '010', '000', '010', '000'],
    '.': ['000', '000', '000', '000', '010'],
    '-': ['000', '000', '111', '000', '000'],
    '/': ['001', '001', '010', '100', '100'],
    '!': ['010', '010', '010', '000', '010'],
    ' ': ['000', '000', '000', '000', '000']
  };

  function drawBitmapText(ctx, text, startX, startY, scale, color) {
    ctx.fillStyle = color;
    var up = String(text).toUpperCase();
    var cx = startX;
    for (var i = 0; i < up.length; i++) {
      var glyph = FONT_3X5[up[i]] || FONT_3X5[' '];
      for (var gy = 0; gy < 5; gy++) {
        for (var gx = 0; gx < 3; gx++) {
          if (glyph[gy][gx] === '1') {
            ctx.fillRect(cx + gx * scale, startY + gy * scale, scale, scale);
          }
        }
      }
      cx += 4 * scale;
    }
  }

  function makePixelSignTexture(w, h, bg, border, line1, col1, line2, col2, opts) {
    opts = opts || {};
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (border) {
      ctx.fillStyle = border;
      ctx.fillRect(0, 0, w, 1);
      ctx.fillRect(0, h - 1, w, 1);
      ctx.fillRect(0, 0, 1, h);
      ctx.fillRect(w - 1, 0, 1, h);
    }
    if (opts.tapeCorners) {
      ctx.fillStyle = opts.tapeCorners;
      ctx.fillRect(0, 0, 5, 2);
      ctx.fillRect(w - 5, 0, 5, 2);
      ctx.fillRect(0, h - 2, 5, 2);
      ctx.fillRect(w - 5, h - 2, 5, 2);
    }
    if (opts.stripeColor) {
      ctx.fillStyle = opts.stripeColor;
      ctx.fillRect(2, 2, w - 4, 2);
    }
    var s1 = opts.scale1 || 2;
    var w1 = line1.length * 4 * s1 - s1;
    drawBitmapText(ctx, line1, Math.max(2, Math.floor((w - w1) / 2)), opts.y1 || 3, s1, col1);
    if (line2) {
      var s2 = opts.scale2 || 1;
      var w2 = line2.length * 4 * s2 - s2;
      drawBitmapText(ctx, line2, Math.max(2, Math.floor((w - w2) / 2)), opts.y2 || (h - 7), s2, col2 || col1);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function makeLeaderPosterTexture(variantKey, C) {
    var rows, pal, caption, bg, frame, tape;
    if (variantKey === 'peronia') {
      bg = C.cream;
      frame = C.wood;
      caption = 'PERRON';
      pal = {
        F: frame, B: bg, R: C.red, A: C.redDark,
        K: '#231c18', E: '#8a5a3a', N: '#c28c5c', S: '#dfb892', W: C.white
      };
      rows = [
        'FFFFFFFFFFFFFFFFFFFFFFFF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBRRRRRRRRRRRRRRRRRRBBF',
        'FBBRBBBBBBBBBBBBBBBBRBBF',
        'FBBRBBBEEEBBBBEEEBBBRBBF',
        'FBBRBBEEEEEBBEEEEEBBRBBF',
        'FBBRBBEEENNNNNEEEBBBRBBF',
        'FBBRBBEENNNNNNNEEBBBRBBF',
        'FBBRBBEENWKWNKWNEEBBRBBF',
        'FBBRBBENNNNNNNNNEBBBRBBF',
        'FBBRBBENNNKKKNNNEBBBRBBF',
        'FBBRBBBNNSSKSSNNEBBBRBBF',
        'FBBRBBBNNSSSSSNNEBBBRBBF',
        'FBBRBBBBNNSSSNNBBBBBRBBF',
        'FBBRBBBBBRRRRRRBBBBBRBBF',
        'FBBRBBBRRRAWWWRRRBBBRBBF',
        'FBBRBBRRRRAAAAARRRBBRBBF',
        'FBBRBRRRRRRRRRRRRRRBRBBF',
        'FBBRBRRRRRRRRRRRRRRBRBBF',
        'FBBRBBBBBBBBBBBBBBBBRBBF',
        'FBBRRRRRRRRRRRRRRRRRRBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FFFFFFFFFFFFFFFFFFFFFFFF'
      ];
    } else if (variantKey === 'chetos') {
      bg = '#1b2b44';
      frame = C.white;
      caption = 'BIGOTIA';
      pal = {
        F: frame, B: bg, L: C.blue, C: C.blueLight,
        M: '#9ea6b0', D: C.dark, R: '#ff2b2b', K: '#181a20', W: C.white
      };
      rows = [
        'FFFFFFFFFFFFFFFFFFFFFFFF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBCCCCCCCCCCCCCCCCCCBBF',
        'FBBCBBBBBBBBBBBBBBBBCBBF',
        'FBBCBBBBMMMMMMMMBBBBCBBF',
        'FBBCBBBMMMMMMMMMMBBBCBBF',
        'FBBCBBMMMMMMMMMMMMBBCBBF',
        'FBBCBBMMDDDDDDDDMMBBCBBF',
        'FBBCBBMMDWWDDRDDMMBBCBBF',
        'FBBCBBMMDDDDDDDDMMBBCBBF',
        'FBBCBBMMMMMMMMMMMMBBCBBF',
        'FBBCBBMMKKKKKKKKMMBBCBBF',
        'FBBCBBKKKKKKKKKKKKBBCBBF',
        'FBBCBBMMKKKKKKKKMMBBCBBF',
        'FBBCBBBMMMMMMMMMMBBBCBBF',
        'FBBCBBBBBBBBLLBBBBBBCBBF',
        'FBBCBBBLLLLLLLLLLBBBCBBF',
        'FBBCBBLLLLLWWLLLLLBBCBBF',
        'FBBCBBLLLLLWWLLLLLBBCBBF',
        'FBBCBBBBBBBBBBBBBBBBCBBF',
        'FBBCCCCCCCCCCCCCCCCCCBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FFFFFFFFFFFFFFFFFFFFFFFF'
      ];
    } else {
      bg = C.sign;
      frame = C.wood;
      tape = C.amber;
      caption = 'D.MARIA';
      pal = {
        F: frame, B: bg, T: tape, Y: C.yellow, M: '#a67b1c',
        G: '#c8ccd0', H: '#9aa0a6', S: C.skin, D: C.dark, W: C.white, A: C.redDark
      };
      rows = [
        'TTTTFFFFFFFFFFFFFFFFTTTT',
        'TBBBBBBBBBBBBBBBBBBBBBBT',
        'FBBBBBBBBGGGGGGGBBBBBBBF',
        'FBBBBBBBGGGGGGGGGBBBBBBF',
        'FBBBBBBGGHHHHHHHGGGBBBBF',
        'FBBBBBBGGSSSSSSSSGGBBBBF',
        'FBBBBBBHSSDDDDDDSSGBBBBF',
        'FBBBBBBHSSDWWDDWWSGBBBBF',
        'FBBBBBBHSSDDDDDDSSGBBBBF',
        'FBBBBBBBSSSSSSSSSSBBBBBF',
        'FBBBBBBBSSSDDDSSSSBBBBBF',
        'FBBBBBBBBSSSSSSSSBBBBBBF',
        'FBBBBBBBBBBSSSSBBBBBBBBF',
        'FBBBBBBBYYYYYYYYYYBBBBBF',
        'FBBBBBBYYYYMMMMYYYYBBBBF',
        'FBBBBBBYYYYMMMMYYYYBBBBF',
        'FBBBBBBYYYYYYYYYYYYBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'FBBBBBBBBBBBBBBBBBBBBBBF',
        'TBBBBBBBBBBBBBBBBBBBBBBT',
        'TTTTFFFFFFFFFFFFFFFFTTTT'
      ];
    }

    var scale = 2;
    var pw = rows[0].length * scale;
    var ph = rows.length * scale;
    var c = document.createElement('canvas');
    c.width = pw;
    c.height = ph + 16;
    var ctx = c.getContext('2d');
    ctx.fillStyle = frame;
    ctx.fillRect(0, 0, c.width, c.height);
    for (var y = 0; y < rows.length; y++) {
      var r = rows[y];
      for (var x = 0; x < r.length; x++) {
        var col = pal[r[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    ctx.fillStyle = bg;
    ctx.fillRect(2, ph - 2, c.width - 4, 15);
    var labelScale = 1;
    var tw = caption.length * 4 * labelScale - 1;
    drawBitmapText(
      ctx,
      caption,
      Math.max(3, Math.floor((c.width - tw) / 2)),
      ph + 3,
      labelScale,
      variantKey === 'chetos' ? C.white : (variantKey === 'peronia' ? C.redDark : C.wood)
    );
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function matFromToken(token, extra) {
    extra = extra || {};
    var mat;
    if (typeof materialCloneFromToken === 'function') {
      mat = materialCloneFromToken(token, {
        flatShading: true,
        roughness: extra.roughness != null ? extra.roughness : undefined,
        metalness: extra.metalness != null ? extra.metalness : undefined,
        side: extra.side
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: tokenHex(token),
        flatShading: true,
        roughness: 0.88,
        metalness: 0.04,
        side: extra.side != null ? extra.side : THREE.FrontSide
      });
    }
    if (extra.map) {
      mat.map = extra.map;
      mat.needsUpdate = true;
    }
    if (extra.alphaTest != null) {
      mat.transparent = true;
      mat.alphaTest = extra.alphaTest;
    }
    if (extra.emissive != null) {
      mat.emissive = new THREE.Color(extra.emissive);
      mat.emissiveIntensity = extra.emissiveIntensity != null ? extra.emissiveIntensity : 0.4;
    }
    // Overlays (marco ventana / puerta) frente a paredes coplanares.
    if (extra.polygonOffset) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = extra.polygonOffsetFactor != null ? extra.polygonOffsetFactor : -1;
      mat.polygonOffsetUnits = extra.polygonOffsetUnits != null ? extra.polygonOffsetUnits : -1;
    }
    return mat;
  }

  function makeBoxMesh(w, h, d, x, y, z, mat, opts) {
    opts = opts || {};
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  function createBoothNpcStub(variantKey, spot, boothGroup) {
    var npc = new THREE.Group();
    npc.name = 'npc_stub_' + variantKey;
    npc.position.set(spot.x, spot.y, spot.z);
    npc.rotation.y = spot.rotY || 0;

    var shirtTok = variantKey === 'peronia'
      ? 'faction-red-world'
      : (variantKey === 'chetos' ? 'faction-blue-world' : 'faction-yellow-world');
    var pantsTok = variantKey === 'chetos' ? 'metal-gun' : 'metal-prop';
    var skinMat = matFromToken('skin');
    var shirtMat = matFromToken(shirtTok);
    var pantsMat = matFromToken(pantsTok);
    var hairMat = matFromToken(variantKey === 'franja' ? 'wood-prop' : 'metal-gun');

    npc.add(makeBoxMesh(0.16, 0.62, 0.16, -0.11, 0.31, 0, pantsMat));
    npc.add(makeBoxMesh(0.16, 0.62, 0.16, 0.11, 0.31, 0, pantsMat));
    npc.add(makeBoxMesh(0.46, 0.56, 0.24, 0, 0.90, 0, shirtMat));
    npc.add(makeBoxMesh(0.13, 0.42, 0.14, -0.31, 0.94, 0.10, shirtMat, { rx: -0.45 }));
    npc.add(makeBoxMesh(0.13, 0.42, 0.14, 0.31, 0.94, 0.10, shirtMat, { rx: -0.45 }));
    npc.add(makeBoxMesh(0.11, 0.11, 0.11, -0.31, 0.80, 0.27, skinMat));
    npc.add(makeBoxMesh(0.11, 0.11, 0.11, 0.31, 0.80, 0.27, skinMat));
    npc.add(makeBoxMesh(0.32, 0.32, 0.32, 0, 1.36, 0.02, skinMat));
    var eyeMat = matFromToken('metal-gun');
    npc.add(makeBoxMesh(0.05, 0.05, 0.03, -0.07, 1.38, 0.18, eyeMat));
    npc.add(makeBoxMesh(0.05, 0.05, 0.03, 0.07, 1.38, 0.18, eyeMat));

    if (variantKey === 'peronia') {
      npc.add(makeBoxMesh(0.34, 0.08, 0.34, 0, 1.54, 0.02, hairMat));
      npc.add(makeBoxMesh(0.14, 0.04, 0.03, 0, 1.30, 0.18, hairMat));
      npc.add(makeBoxMesh(0.14, 0.16, 0.04, 0.12, 1.00, 0.13, matFromToken('paper-cream')));
    } else if (variantKey === 'chetos') {
      npc.add(makeBoxMesh(0.35, 0.07, 0.35, 0, 1.54, 0.01, hairMat));
      npc.add(makeBoxMesh(0.04, 0.14, 0.12, -0.18, 1.36, 0.06, matFromToken('faction-blue-world')));
      npc.add(makeBoxMesh(0.12, 0.03, 0.03, -0.12, 1.30, 0.16, matFromToken('metal-prop')));
    } else {
      npc.add(makeBoxMesh(0.34, 0.09, 0.34, 0, 1.54, 0.01, matFromToken('faction-yellow-world'), { rz: 0.08 }));
      npc.add(makeBoxMesh(0.28, 0.04, 0.16, 0.04, 1.51, 0.19, matFromToken('claim-amber'), { ry: -0.18 }));
    }

    npc.traverse(function (ch) {
      if (ch.isMesh) {
        ch.userData.hotspotId = 'B';
        ch.userData.boothRef = boothGroup;
      }
    });
    return npc;
  }

  function createInfoBooth(variantKey) {
    var spec = INFO_BOOTH_SPECS[variantKey];
    if (!spec) {
      try { console.warn('[info-booth] unknown variant', variantKey); } catch (e) {}
      return null;
    }

    var group = new THREE.Group();
    group.name = 'info_booth_' + variantKey;
    group.userData = {
      kind: 'urbanInfoBooth',
      variant: spec.variant,
      factionKey: spec.factionKey,
      label: spec.label,
      footprint: Object.assign({}, spec.footprint),
      windowAnchor: Object.assign({}, spec.windowAnchor),
      doorDecorAnchor: Object.assign({}, spec.doorDecorAnchor),
      npcSpot: Object.assign({}, spec.npcSpot),
      interactAnchor: Object.assign({}, spec.interactAnchor),
      hotspots: spec.hotspots.map(function (h) {
        return {
          id: h.id,
          kind: h.kind,
          local: Object.assign({}, h.local),
          dialogId: h.dialogId,
          label: h.label,
          lines: h.lines.slice()
        };
      }),
      dialogId: spec.dialogId,
      paletteTokens: Object.assign({}, spec.paletteTokens),
      lookId: spec.lookId,
      identityId: spec.lookId,
      urbanInfoBooth: true,
      govPlazaShowcase: true
    };

    var C = {
      red: hexCss(tokenHex('faction-red-world')),
      redDark: hexCss(tokenHex('accent-red')),
      blue: hexCss(tokenHex('faction-blue-world')),
      blueLight: '#7ac4ff',
      yellow: hexCss(tokenHex('faction-yellow-world')),
      yellowDark: '#8c7218',
      wood: hexCss(tokenHex('wood-prop')),
      woodLight: hexCss(tokenHex('wood-haft')),
      stone: hexCss(tokenHex('res-stone')),
      metal: hexCss(tokenHex('metal-prop')),
      dark: hexCss(tokenHex('metal-gun')),
      neutral: hexCss(tokenHex('struct-neutral')),
      white: hexCss(tokenHex('paper-white')),
      cream: hexCss(tokenHex('paper-cream')),
      sign: hexCss(tokenHex('paper-sign')),
      amber: hexCss(tokenHex('claim-amber')),
      food: hexCss(tokenHex('food')),
      ammo: hexCss(tokenHex('ammo-box')),
      skin: hexCss(tokenHex('skin')),
      ground: hexCss(tokenHex('ground'))
    };

    function tagHotspot(mesh, id) {
      mesh.userData.hotspotId = id;
      mesh.userData.boothRef = group;
      return mesh;
    }

    var W = 3.8, D = 2.8;
    var plinthH = 0.12;
    var wallBottom = plinthH;
    var sillY = 1.08;
    var vanoTop = 2.23;
    var wallTop = 2.77;
    var vanoW = 1.50;

    var plinthMat, wallMat, lowerWallMat, trimMat, roofMat, counterMat, doorMat;
    // trim/door: mats propios + polygonOffset (no reusar el mat de pared).
    var trimOpts = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    var doorOpts = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };

    if (variantKey === 'peronia') {
      var stuccoTex = makePixelTexture([
        'CCCCCCCCCCCCCCCC',
        'CCcCCCCCCCCCCCCC',
        'CCCCCCCCCCCcCCCC',
        'CCCCCCCCCCCCCCCC',
        'CCCCcCCCCCCCCCCC',
        'CCCCCCCCCCCCCCCC'
      ], { C: C.cream, c: '#d8ceb0' }, { repeatX: 2, repeatY: 2 });
      var woodTex = makePixelTexture([
        'WWWWWWWWWWWWWWWW',
        'wwwwwwwwwwwwwwww',
        'WWWWWWWWWWWWWWWW',
        'WWWWWWWWWWWWWWWW'
      ], { W: C.woodLight, w: C.wood });
      var woodTexDoor = makePixelTexture([
        'WWWWWWWWWWWWWWWW',
        'wwwwwwwwwwwwwwww',
        'WWWWWWWWWWWWWWWW',
        'WWWWWWWWWWWWWWWW'
      ], { W: C.woodLight, w: C.wood });
      plinthMat = matFromToken('wood-prop');
      wallMat = matFromToken('paper-cream', { map: stuccoTex });
      lowerWallMat = matFromToken('wood-prop', { map: woodTex });
      trimMat = matFromToken('wood-haft', trimOpts);
      roofMat = matFromToken('wood-haft');
      counterMat = matFromToken('wood-haft', trimOpts);
      doorMat = matFromToken('wood-prop', Object.assign({ map: woodTexDoor }, doorOpts));
    } else if (variantKey === 'chetos') {
      var panelTex = makePixelTexture([
        'NNNNNNNNNNNNNNNN',
        'NWWWWWWWWWWWWWNM',
        'NWWWWWWWWWWWWWNM',
        'NWWWWWWWWWWWWWNM',
        'NWWWWWWWWWWWWWNM',
        'NWWWWWWWWWWWWWNM',
        'NWWWWWWWWWWWWWNM',
        'MMMMMMMMMMMMMMMM'
      ], { N: C.neutral, W: C.white, M: C.metal }, { repeatX: 2, repeatY: 2 });
      plinthMat = matFromToken('metal-prop');
      wallMat = matFromToken('struct-neutral', { map: panelTex });
      lowerWallMat = matFromToken('struct-neutral', { map: panelTex });
      trimMat = matFromToken('paper-white', trimOpts);
      roofMat = matFromToken('paper-white');
      counterMat = matFromToken('paper-white', trimOpts);
      doorMat = matFromToken('metal-prop', doorOpts);
    } else {
      var chapaTex = makePixelTexture([
        'MMMMMMMMMMMMMMMM',
        'MmMMmMMMMmMMmMMM',
        'MMmMMmAAmMMmMMMM',
        'MmMMmMMMMmMMmMMM',
        'MMmMMmMMmMMmAMMM',
        'MMMMMMMMMMMMMMMM'
      ], { M: C.metal, m: '#444a50', A: C.amber }, { repeatX: 2, repeatY: 2 });
      var woodScrapTex = makePixelTexture([
        'WWWWWWWWWWWWWWWW',
        'WwwwwWAAAwwwwWWW',
        'WWWWWWWWWWWWWWWW',
        'wwwWWwwwwWWwwwww'
      ], { W: C.woodLight, w: C.wood, A: C.amber });
      var woodScrapDoor = makePixelTexture([
        'WWWWWWWWWWWWWWWW',
        'WwwwwWAAAwwwwWWW',
        'WWWWWWWWWWWWWWWW',
        'wwwWWwwwwWWwwwww'
      ], { W: C.woodLight, w: C.wood, A: C.amber });
      plinthMat = matFromToken('ground');
      wallMat = matFromToken('metal-prop', { map: chapaTex });
      lowerWallMat = matFromToken('wood-prop', { map: woodScrapTex });
      trimMat = matFromToken('wood-prop', trimOpts);
      roofMat = matFromToken('metal-prop', { map: chapaTex });
      counterMat = matFromToken('wood-prop', Object.assign({ map: woodScrapTex }, trimOpts));
      doorMat = matFromToken('wood-prop', Object.assign({ map: woodScrapDoor }, doorOpts));
    }

    group.add(makeBoxMesh(W, plinthH, D, 0, plinthH / 2, 0, plinthMat));
    group.add(makeBoxMesh(W - 0.34, 0.02, D - 0.34, 0, plinthH + 0.01, 0,
      matFromToken(variantKey === 'chetos' ? 'metal-prop' : 'wood-prop')));

    var sideW = 0.16;
    var wallH = wallTop - wallBottom;
    var wallCenterY = (wallBottom + wallTop) / 2;
    var lowerH = sillY - wallBottom;
    var lowerY = (wallBottom + sillY) / 2;
    var upperH = wallTop - sillY;
    var upperY = (sillY + wallTop) / 2;

    group.add(makeBoxMesh(W, lowerH, sideW, 0, lowerY, -D / 2 + sideW / 2, lowerWallMat));
    group.add(makeBoxMesh(W, upperH, sideW, 0, upperY, -D / 2 + sideW / 2, wallMat));

    [-1, 1].forEach(function (sx) {
      var px = sx * (W / 2 - sideW / 2);
      group.add(makeBoxMesh(sideW, lowerH, D - sideW * 2, px, lowerY, 0, lowerWallMat));
      group.add(makeBoxMesh(sideW, upperH, D - sideW * 2, px, upperY, 0, wallMat));
    });

    var fz = D / 2 - sideW / 2;
    // Cara exterior frontal de la pared (+Z). Marcos/mostrador van AFUERA (evita z-fight).
    var frontFaceZ = fz + sideW / 2;
    var trimZ = frontFaceZ + 0.055;
    var trimDepth = 0.10;
    var sidePillarW = (W - vanoW) / 2;
    var pillarCenterX = vanoW / 2 + sidePillarW / 2;
    var pillarH = vanoTop - sillY;
    var pillarY = (sillY + vanoTop) / 2;
    var lintelH = wallTop - vanoTop;
    var lintelY = (vanoTop + wallTop) / 2;

    group.add(makeBoxMesh(W, lowerH, sideW, 0, lowerY, fz, lowerWallMat));
    group.add(makeBoxMesh(sidePillarW, pillarH, sideW, -pillarCenterX, pillarY, fz, wallMat));
    group.add(makeBoxMesh(sidePillarW, pillarH, sideW, pillarCenterX, pillarY, fz, wallMat));
    group.add(makeBoxMesh(W, lintelH, sideW, 0, lintelY, fz, wallMat));

    var counter = makeBoxMesh(vanoW + 0.36, 0.08, 0.48, 0, sillY + 0.04, frontFaceZ + 0.22, counterMat);
    tagHotspot(counter, 'B');
    group.add(counter);
    // Placa de raycast B = vano de ventanilla (no cubo suelto 0.9).
    var winHit = makeBoxMesh(
      vanoW * 0.92, pillarH * 0.92, 0.28,
      0, pillarY, frontFaceZ + 0.16,
      new THREE.MeshBasicMaterial({
        visible: true, transparent: true, opacity: 0, depthWrite: false
      })
    );
    winHit.userData.solid = false;
    winHit.userData.infoBoothHit = 'B';
    tagHotspot(winHit, 'B');
    group.add(winHit);
    group.userData._hotspotMeshB = winHit;

    // Marco ventana: fuera de la fachada (antes compartía fz con pilares → flicker madera).
    group.add(makeBoxMesh(0.08, pillarH, trimDepth, -vanoW / 2 - 0.04, pillarY, trimZ, trimMat));
    group.add(makeBoxMesh(0.08, pillarH, trimDepth, vanoW / 2 + 0.04, pillarY, trimZ, trimMat));
    group.add(makeBoxMesh(vanoW + 0.16, 0.08, trimDepth, 0, vanoTop + 0.04, trimZ, trimMat));
    group.add(makeBoxMesh(vanoW + 0.16, 0.07, trimDepth, 0, sillY + 0.02, trimZ, trimMat));

    // Puerta trasera: fuera de la cara exterior −Z (antes solapaba pared trasera ~3 cm).
    var dx = spec.doorDecorAnchor.x;
    var rearFaceZ = -D / 2;
    var doorFrameZ = rearFaceZ - 0.06;
    var doorPanelZ = rearFaceZ - 0.11;
    group.add(makeBoxMesh(1.04, 2.08, 0.08, dx, plinthH + 1.04, doorFrameZ, trimMat));
    group.add(makeBoxMesh(0.86, 1.98, 0.06, dx, plinthH + 1.01, doorPanelZ, doorMat));
    group.add(makeBoxMesh(0.08, 0.16, 0.06, dx - 0.30, plinthH + 1.00, doorPanelZ - 0.04, matFromToken('claim-amber')));
    if (variantKey === 'chetos') {
      group.add(makeBoxMesh(0.14, 0.22, 0.06, dx - 0.64, plinthH + 1.25, doorPanelZ - 0.02, matFromToken('metal-gun')));
      group.add(makeBoxMesh(0.06, 0.06, 0.07, dx - 0.64, plinthH + 1.30, doorPanelZ - 0.02, matFromToken('ammo-box')));
    }

    if (variantKey === 'peronia') {
      var escaTex = makePixelTexture([
        '..BBBB..',
        '.BWWWWB.',
        'BWWYYWWB',
        'BWWYYWWB',
        '.BWWWWB.',
        '..BBBB..'
      ], { B: C.blueLight, W: C.white, Y: C.yellow });
      group.add(makeBoxMesh(0.36, 0.36, 0.04, -1.32, 1.72, fz + 0.09, matFromToken('paper-white', { map: escaTex })));

      var awningTex = makePixelTexture([
        'RRCCRRCCRRCC',
        'RRCCRRCCRRCC',
        'rrccrrccrrcc'
      ], { R: C.red, C: C.cream, r: C.redDark, c: '#cabda0' });
      var awningMat = matFromToken('paper-cream', { map: awningTex, side: THREE.DoubleSide });
      group.add(makeBoxMesh(2.2, 0.08, 0.72, 0, 2.38, fz + 0.34, awningMat, { rx: 0.28 }));
      group.add(makeBoxMesh(2.2, 0.22, 0.04, 0, 2.18, fz + 0.68, awningMat));

      group.add(tagHotspot(makeBoxMesh(0.10, 0.24, 0.10, 0.56, sillY + 0.15, fz + 0.12, matFromToken('food')), 'B'));
      group.add(tagHotspot(makeBoxMesh(0.09, 0.12, 0.09, 0.40, sillY + 0.09, fz + 0.16, matFromToken('accent-red')), 'B'));
      group.add(makeBoxMesh(W + 0.35, 0.16, D + 0.35, 0, wallTop + 0.08, 0.04, roofMat));
    } else if (variantKey === 'chetos') {
      var ledMat = matFromToken('faction-blue-world', {
        emissive: tokenHex('faction-blue-world'),
        emissiveIntensity: 0.5
      });
      group.add(makeBoxMesh(0.08, wallH, 0.08, -W / 2 + 0.04, wallCenterY, fz + 0.06, ledMat));
      group.add(makeBoxMesh(0.08, wallH, 0.08, W / 2 - 0.04, wallCenterY, fz + 0.06, ledMat));
      group.add(makeBoxMesh(vanoW + 0.2, 0.06, 0.06, 0, vanoTop + 0.09, fz + 0.10, ledMat));

      var glassTex = makePixelTexture([
        'DDDDDDDD',
        'DDDLDDDD',
        'DDLDDDDD',
        'DLDDDDDD',
        'DDDDDLDD',
        'DDDDLDDD',
        'DDDDDDDD'
      ], { D: C.dark, L: C.blueLight });
      var opaqueGlassMat = matFromToken('paper-white', { map: glassTex });
      group.add(makeBoxMesh(0.26, 0.96, 0.04, -0.60, 1.66, fz + 0.02, opaqueGlassMat));
      group.add(makeBoxMesh(0.26, 0.96, 0.04, 0.60, 1.66, fz + 0.02, opaqueGlassMat));

      group.add(tagHotspot(makeBoxMesh(0.22, 0.16, 0.14, -0.48, sillY + 0.11, fz + 0.12, matFromToken('metal-gun'), { rx: -0.35 }), 'B'));
      group.add(tagHotspot(makeBoxMesh(0.14, 0.18, 0.06, 0.54, sillY + 0.12, fz + 0.12, matFromToken('claim-amber')), 'B'));

      group.add(makeBoxMesh(W + 0.24, 0.18, D + 0.28, 0, wallTop + 0.09, 0.02, roofMat));
      group.add(makeBoxMesh(W + 0.28, 0.06, D + 0.32, 0, wallTop - 0.01, 0.02, ledMat));
    } else {
      group.add(makeBoxMesh(W + 0.42, 0.10, D + 0.40, -0.04, wallTop + 0.10, 0.04, roofMat, { rx: 0.08, rz: 0.03 }));
      var nylonTex = makePixelTexture([
        'YYYYYYYYYYYYYYYY',
        'YyYYYYyYYYYYYYYY',
        'YYYY.YYYYyYYYYYY',
        'YYyYYYY.YYYYyYYY',
        'Y..Y...YY...Y..Y'
      ], { Y: C.yellow, y: C.yellowDark });
      var nylonMat = matFromToken('faction-yellow-world', { map: nylonTex, alphaTest: 0.4, side: THREE.DoubleSide });
      group.add(makeBoxMesh(2.4, 0.42, 0.05, -0.05, 2.34, fz + 0.38, nylonMat, { rx: -0.25, rz: -0.04 }));
      group.add(makeBoxMesh(0.32, 0.10, 0.04, -0.95, 2.48, fz + 0.12, matFromToken('claim-amber'), { rz: 0.25 }));
      group.add(makeBoxMesh(0.32, 0.10, 0.04, 0.95, 2.45, fz + 0.12, matFromToken('claim-amber'), { rz: -0.22 }));
      group.add(tagHotspot(makeBoxMesh(0.14, 0.18, 0.14, 0.50, sillY + 0.12, fz + 0.14, matFromToken('faction-yellow-world')), 'B'));
      group.add(tagHotspot(makeBoxMesh(0.28, 0.03, 0.22, -0.45, sillY + 0.04, fz + 0.12, matFromToken('paper-sign'), { ry: 0.24 }), 'B'));
    }

    var roofSignTex;
    if (variantKey === 'peronia') {
      roofSignTex = makePixelSignTexture(68, 20, C.sign, C.redDark, 'INFORMES', C.redDark, 'PERONIA', C.red, {
        scale1: 2, y1: 2, scale2: 1, y2: 13, stripeColor: C.red
      });
    } else if (variantKey === 'chetos') {
      roofSignTex = makePixelSignTexture(68, 20, C.blue, C.white, 'ATENCION', C.white, 'CHETOS MALL', C.blueLight, {
        scale1: 2, y1: 2, scale2: 1, y2: 13
      });
    } else {
      roofSignTex = makePixelSignTexture(68, 20, C.sign, C.wood, 'YNFORMES', C.redDark, 'FRANJA', C.yellowDark, {
        scale1: 2, y1: 2, scale2: 1, y2: 13, tapeCorners: C.amber
      });
    }
    var roofSign = makeBoxMesh(
      2.9, 0.72, 0.12,
      0, 3.16, fz + 0.14,
      matFromToken(variantKey === 'chetos' ? 'faction-blue-world' : 'paper-sign', {
        map: roofSignTex,
        emissive: variantKey === 'chetos' ? 0x103060 : 0x000000,
        emissiveIntensity: variantKey === 'chetos' ? 0.35 : 0
      }),
      { rz: variantKey === 'franja' ? -0.035 : 0 }
    );
    tagHotspot(roofSign, 'A');
    group.add(roofSign);
    group.userData._hotspotMeshA = roofSign;
    group.add(makeBoxMesh(0.10, 0.34, 0.10, -1.05, 2.94, fz + 0.12, trimMat));
    group.add(makeBoxMesh(0.10, 0.34, 0.10, 1.05, 2.94, fz + 0.12, trimMat));

    var leaderTex = makeLeaderPosterTexture(variantKey, C);
    var leaderMesh = makeBoxMesh(
      0.04, 1.35, 0.90,
      -W / 2 - 0.03, 1.56, 0,
      matFromToken('paper-white', { map: leaderTex }),
      { rz: variantKey === 'franja' ? 0.03 : 0 }
    );
    tagHotspot(leaderMesh, 'C');
    group.add(leaderMesh);
    // Hit C: un poco más grueso que el poster (0.04) para raycast fiable sin cubo 0.9.
    var hitMatInv = new THREE.MeshBasicMaterial({
      visible: true, transparent: true, opacity: 0, depthWrite: false
    });
    var hitC = makeBoxMesh(0.22, 1.32, 0.88, -W / 2 - 0.12, 1.56, 0, hitMatInv);
    hitC.userData.solid = false;
    tagHotspot(hitC, 'C');
    group.add(hitC);
    group.userData._hotspotMeshC = hitC;

    var tramTex;
    if (variantKey === 'peronia') {
      tramTex = makePixelSignTexture(52, 24, C.sign, C.wood, 'TRAMITES', C.redDark, 'RECLAMO TILE', C.wood, {
        scale1: 1, y1: 4, scale2: 1, y2: 14, stripeColor: C.red
      });
    } else if (variantKey === 'chetos') {
      tramTex = makePixelSignTexture(52, 24, '#14243a', C.blueLight, 'TRAMITES', C.white, 'GESTION / QR', C.blueLight, {
        scale1: 1, y1: 4, scale2: 1, y2: 14
      });
    } else {
      tramTex = makePixelSignTexture(52, 24, C.sign, C.wood, 'TRAMITE', C.redDark, 'LOTE ACA!', C.wood, {
        scale1: 1, y1: 4, scale2: 1, y2: 14, tapeCorners: C.amber
      });
    }
    var tramMesh = makeBoxMesh(
      0.04, 1.02, 1.36,
      W / 2 + 0.03, 1.56, 0,
      matFromToken(variantKey === 'chetos' ? 'paper-white' : 'paper-sign', { map: tramTex }),
      { rz: variantKey === 'franja' ? -0.04 : 0 }
    );
    tagHotspot(tramMesh, 'D');
    group.add(tramMesh);
    var hitD = makeBoxMesh(
      0.22, 1.00, 1.32, W / 2 + 0.12, 1.56, 0,
      new THREE.MeshBasicMaterial({
        visible: true, transparent: true, opacity: 0, depthWrite: false
      })
    );
    hitD.userData.solid = false;
    tagHotspot(hitD, 'D');
    group.add(hitD);
    group.userData._hotspotMeshD = hitD;

    var npcStub = createBoothNpcStub(variantKey, spec.npcSpot, group);
    group.add(npcStub);
    group.userData._npcStub = npcStub;
    group.userData._npcBaseY = spec.npcSpot.y;

    return group;
  }

  function infoBoothVariantForFaction(factionKey) {
    var k = String(factionKey || '');
    try {
      if (typeof LaGrietaFactions !== 'undefined' && LaGrietaFactions && LaGrietaFactions.normalize) {
        k = LaGrietaFactions.normalize(k) || k;
      }
    } catch (e) {}
    if (k === 'franjaDegrassa' || k === 'franja' || k === 'yellow') return 'franja';
    if (k === 'peronia' || k === 'red') return 'peronia';
    if (k === 'chetoslovakia' || k === 'chetos' || k === 'blue') return 'chetos';
    return null;
  }

  function placeInfoBooth(opts) {
    opts = opts || {};
    var variant = opts.variant || infoBoothVariantForFaction(opts.faction || opts.factionKey);
    if (!variant) {
      try { console.warn('[info-booth] unknown variant/faction', opts); } catch (e) {}
      return null;
    }
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var g = createInfoBooth(variant);
    if (!g) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    if (opts.dialogId) g.userData.dialogId = opts.dialogId;
    if (opts.scale && opts.scale !== 1) g.scale.setScalar(opts.scale);

    var fp = g.userData.footprint || { w: 3.8, d: 2.8, h: 3.3 };
    // visible:true + opacity 0: resolveCollisions salta visible:false.
    // worldBoundingBox + isStatic: cull NPC no use pos local del hijo (0,0).
    var col = new THREE.Mesh(
      new THREE.BoxGeometry(fp.w, fp.h, fp.d),
      new THREE.MeshBasicMaterial({
        visible: true, transparent: true, opacity: 0, depthWrite: false
      })
    );
    col.position.set(0, fp.h * 0.5, 0);
    col.userData.lookCollider = true;
    col.userData.solid = true;
    col.isStatic = true;
    g.add(col);
    g.userData.collideMesh = col;

    scene.add(g);
    try {
      g.updateMatrixWorld(true);
      col.userData.worldBoundingBox = new THREE.Box3().setFromObject(col, true);
    } catch (eBox) {}
    try {
      if (typeof collidableObjects !== 'undefined' && collidableObjects) collidableObjects.push(col);
    } catch (eC) {}
    try {
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(g);
    } catch (eR) {}

    try {
      if (typeof FPSAI !== 'undefined' && FPSAI.pois && typeof FPSAI.pois.attachWorldProp === 'function') {
        // SoftBrain plaza: kind sign (browse en interactAnchor / vano).
        FPSAI.pois.attachWorldProp(g, {
          kind: 'sign',
          factionKey: g.userData && g.userData.factionKey,
          id: g.name || undefined,
          dialogId: g.userData && g.userData.dialogId
        });
      }
    } catch (ePoi) {}

    try {
      console.warn('[info-booth] placed', {
        variant: variant,
        lookId: g.userData.lookId,
        dialogId: g.userData.dialogId,
        pos: { x: x, z: z }
      });
    } catch (eL) {}
    return g;
  }

  function _boothHasVisibleMesh(root) {
    var ok = false;
    try {
      root.traverse(function (o) {
        if (ok) return;
        if (o && o.isMesh && o.material && o.userData && !o.userData.lookCollider) ok = true;
      });
    } catch (e) {}
    return ok;
  }

  /** Una cabina por capital; idempotente si ya hay urbanInfoBooth sano. */
  function tryPlaceInfoBoothForCurrentCapital(opts) {
    opts = opts || {};
    if (typeof placeInfoBooth !== 'function') return null;
    if (typeof isGovCapitalSession === 'function' && !isGovCapitalSession()) return null;
    try {
      if (typeof scene !== 'undefined' && scene) {
        var husks = [];
        var healthy = null;
        scene.traverse(function (o) {
          if (!o || !o.userData) return;
          if (!(o.userData.urbanInfoBooth || o.userData.kind === 'urbanInfoBooth')) return;
          // Builds viejos sin _hotspotMesh* → reemplazar (hotzones / wire nuevos).
          if (_boothHasVisibleMesh(o) && o.userData._hotspotMeshB && o.userData._hotspotMeshA) {
            healthy = o;
          } else {
            husks.push(o);
          }
        });
        husks.forEach(function (h) {
          try {
            if (h.userData && h.userData.collideMesh && typeof collidableObjects !== 'undefined' && collidableObjects) {
              var ci = collidableObjects.indexOf(h.userData.collideMesh);
              if (ci > -1) collidableObjects.splice(ci, 1);
            }
          } catch (eCol) {}
          try {
            if (h.parent) h.parent.remove(h);
            scene.remove(h);
          } catch (eRm) {}
        });
        if (healthy) {
          try { wireInfoBoothInteractions(healthy, healthy.userData.factionKey); } catch (eW) {}
          return healthy;
        }
      }
    } catch (eEx) {}

    var faction = opts.faction || null;
    var qid = opts.quadrantId || null;
    try {
      var q = new URLSearchParams(window.location.search);
      if (!faction) faction = q.get('owner') || q.get('tileOwner') || q.get('devFaction');
      if (!qid) qid = q.get('quadrant');
    } catch (e) {}
    try {
      if (!qid) qid = window.__lagrietaQuadrantId || null;
      var info = window.__lagrietaQuadrantInfo;
      if (info) {
        if (!qid && info.quadrantId) qid = info.quadrantId;
        if (!faction && (info.owner || info.tileOwner)) faction = info.owner || info.tileOwner;
      }
    } catch (e2) {}
    if (!faction && qid) {
      try {
        var caps = window.LaGrietaFactions && window.LaGrietaFactions.FACTION_CAPITALS;
        if (caps) {
          Object.keys(caps).forEach(function (k) {
            if (faction) return;
            if (caps[k] && caps[k].quadrant === qid) faction = k;
          });
        }
      } catch (e3) {}
    }

    var layout = (typeof getGovCapitalLayout === 'function') ? getGovCapitalLayout() : null;
    // Fallback ≈ oeste del mástil, fuera del pad baldosas (no xOuter 5.2).
    var pos = (layout && layout.infoBooth) || { x: -9.5, z: 17.55, rotY: Math.PI / 2 };
    var mesh = placeInfoBooth({
      faction: faction,
      x: pos.x,
      z: pos.z,
      rotY: typeof pos.rotY === 'number' ? pos.rotY : Math.PI / 2,
      scale: opts.scale != null ? opts.scale : 1
    });
    if (!mesh) return null;
    // Preferir factionKey canónica del mesh (spec); el arg URL puede ser alias.
    try { wireInfoBoothInteractions(mesh, mesh.userData.factionKey || faction); } catch (eWire) {}
    return mesh;
  }

  /**
   * Cablea E a meshes reales del prop (no proxies 0.9 sueltos):
   * A techo, B vano ventanilla, C poster líder, D cartel trámites.
   * B → hub.npc.*; A/C/D → lore openAsCartel (D = cómo reclamar tile / expediente).
   */
  function wireInfoBoothInteractions(booth, factionKey) {
    if (!booth || !booth.userData) return;
    if (booth.userData._infoBoothWired) return;

    // Canon = userData.factionKey del spec (peronia|chetoslovakia|franjaDegrassa).
    // LaGrietaFactions.normalize NO mapea alias chetos/franja → clave larga.
    var faction = booth.userData.factionKey || null;
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.normalizeHubFaction) {
        faction = LaGrietaDialog.normalizeHubFaction(factionKey) ||
          LaGrietaDialog.normalizeHubFaction(faction) ||
          faction;
      }
    } catch (eN) {}
    if (!faction && factionKey) {
      var v = infoBoothVariantForFaction(factionKey);
      if (v && INFO_BOOTH_SPECS[v]) faction = INFO_BOOTH_SPECS[v].factionKey;
    }
    if (!faction) {
      try { console.warn('[info-booth] wire: no faction', factionKey); } catch (e) {}
      return;
    }
    booth.userData.factionKey = faction;

    if (typeof LaGrietaDialog === 'undefined' || typeof LaGrietaDialog.attachPropMesh !== 'function') return;
    try {
      if (typeof LaGrietaDialog.registerHubScriptsFor === 'function') {
        LaGrietaDialog.registerHubScriptsFor(faction);
      }
    } catch (eReg) {}

    var pack = null;
    try {
      pack = LaGrietaDialog.HUB_PACKS && LaGrietaDialog.HUB_PACKS[faction];
    } catch (eP) {}

    function attachHit(id, mesh, opts) {
      if (!mesh) {
        try { console.warn('[info-booth] missing hotspot mesh', id); } catch (e) {}
        return null;
      }
      mesh.userData.infoBoothHotspot = id;
      mesh.userData.solid = false;
      var ref = LaGrietaDialog.attachPropMesh(mesh, opts);
      if (ref) {
        // attachPropMesh marca solid=true; hotspots de cabina no bloquean walk.
        mesh.userData.solid = false;
        booth.userData['_hsRef' + id] = ref;
      }
      return ref;
    }

    var meshA = booth.userData._hotspotMeshA;
    var meshB = booth.userData._hotspotMeshB;
    var meshC = booth.userData._hotspotMeshC;
    var meshD = booth.userData._hotspotMeshD;

    var entryA = null;
    var entryC = null;
    var entryD = null;
    try {
      if (typeof LaGrietaLore !== 'undefined') {
        entryA = LaGrietaLore.entryForFaction && LaGrietaLore.entryForFaction(faction);
        entryC = LaGrietaLore.leaderEntryForFaction && LaGrietaLore.leaderEntryForFaction(faction);
        entryD = LaGrietaLore.tramitesEntryForFaction && LaGrietaLore.tramitesEntryForFaction(faction);
      }
    } catch (eE) {}

    var refA = attachHit('A', meshA, {
      dialogId: 'lectura',
      mask: 'lectura',
      prompt: '[E] Bienvenida',
      factionKey: faction
    });
    if (refA && entryA) {
      refA.openAsCartel = true;
      refA.loreId = entryA.id;
      refA.loreTitle = entryA.title;
      refA.detail = (entryA.body || []).slice();
      if (entryA.portraitId) refA.portraitId = entryA.portraitId;
    } else if (refA) {
      // Fallback: lines del hotspot A del spec si falta lore.
      var hsA = (booth.userData.hotspots || []).filter(function (h) { return h.id === 'A'; })[0];
      if (hsA && hsA.lines) {
        refA.openAsCartel = true;
        refA.loreTitle = booth.userData.label || 'Informes';
        refA.detail = hsA.lines.slice();
      }
    }

    attachHit('B', meshB, {
      dialogId: 'hub.npc.' + faction,
      prompt: (pack && pack.npc && pack.npc.prompt) || '[E] Hablar',
      factionKey: faction
    });

    var refC = attachHit('C', meshC, {
      dialogId: 'lectura',
      mask: 'lectura',
      prompt: '[E] Líder',
      factionKey: faction
    });
    if (refC && entryC) {
      refC.openAsCartel = true;
      refC.loreId = entryC.id;
      refC.loreTitle = entryC.title;
      refC.detail = (entryC.body || []).slice();
      if (entryC.portraitId) refC.portraitId = entryC.portraitId;
    }

    var refD = attachHit('D', meshD, {
      dialogId: 'lectura',
      mask: 'lectura',
      prompt: '[E] Trámites',
      factionKey: faction
    });
    if (refD && entryD) {
      refD.openAsCartel = true;
      refD.loreId = entryD.id;
      refD.loreTitle = entryD.title;
      refD.detail = (entryD.body || []).slice();
    } else if (refD) {
      var hsD = (booth.userData.hotspots || []).filter(function (h) { return h.id === 'D'; })[0];
      if (hsD && hsD.lines) {
        refD.openAsCartel = true;
        refD.loreTitle = 'Trámites';
        refD.detail = hsD.lines.slice();
      }
    }

    booth.userData._infoBoothWired = true;
    try {
      console.warn('[info-booth] wired', {
        faction: faction,
        A: !!refA, B: !!booth.userData._hsRefB,
        C: !!refC, D: !!refD,
        scripts: {
          npc: !!(LaGrietaDialog.getScript && LaGrietaDialog.getScript('hub.npc.' + faction)),
          tramitesLore: !!entryD
        }
      });
    } catch (eL) {}
  }

  global.INFO_BOOTH_SPECS = INFO_BOOTH_SPECS;
  global.createInfoBooth = createInfoBooth;
  global.placeInfoBooth = placeInfoBooth;
  global.infoBoothVariantForFaction = infoBoothVariantForFaction;
  global.tryPlaceInfoBoothForCurrentCapital = tryPlaceInfoBoothForCurrentCapital;
  global.wireInfoBoothInteractions = wireInfoBoothInteractions;

})(typeof window !== 'undefined' ? window : this);

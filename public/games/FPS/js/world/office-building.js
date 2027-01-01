// js/world/office-building.js — interior municipal pocket (CANTERA oficina_municipio).
// LOAD: campaign phase, after gov-building. Pocket in-scene (no loadLevel).
(function (global) {
  'use strict';

  var HP = Math.PI / 2;
  var GOV_OFFICE_POCKET_ORIGIN = { x: 0, y: 0, z: 420 };
  var _pocket = {
    active: false,
    root: null,
    colliders: [],
    exitDoor: null,
    floor: null,
    returnPose: null,
    factionBand: null
  };

const TOKEN_FALLBACK = {
  'paper-white': 0xeeeeee,
  'paper-cream': 0xeee6cf,
  'paper-sign': 0xd8b878,
  'wood-prop': 0x7a5230,
  'wood-haft': 0x5a3a1a,
  'res-wood': 0x8b5a2b,
  'res-stone': 0x8a8f94,
  'res-metal': 0x70757a,
  'metal-prop': 0x6a6f74,
  'metal-tool': 0x2b2d33,
  'metal-gun': 0x1c1e24,
  'struct-neutral': 0xc9c2a6,
  'ground': 0x7a7f78,
  'claim-amber': 0xc08a50,
  'gold-key': 0xd4af37,
  'flora-leaf': 0x6a8a3a,
  'ok-green': 0x2f6f4a,
  'ok-green-world': 0x44ee66,
  'accent-red': 0xb02a2a,
  'faction-red-world': 0xb02a2a,
  'faction-blue-world': 0x2a4a7a,
  'faction-yellow-world': 0xd4af37,
  'zone-spawn': 0x8fc4e8,
  'zone-heal': 0x99ccdd
};

const FACTION_WORLD_TOKEN = {
  red: 'faction-red-world',
  blue: 'faction-blue-world',
  yellow: 'faction-yellow-world'
};

const usedTokens = new Set();
const baseMatTemplates = Object.create(null);

function tokenHex(token) {
  usedTokens.add(token);
  if (TOKEN_FALLBACK[token] === undefined) {
    console.warn('[SKETCH OFICINA] token sin fallback:', token);
    return 0xff00ff;
  }
  return TOKEN_FALLBACK[token];
}

function tokenCss(token) {
  return '#' + tokenHex(token).toString(16).padStart(6, '0');
}

function materialCloneFromToken(token, opts) {
  opts = opts || {};
  const hex = tokenHex(token);
  if (opts.basic) {
    return new THREE.MeshBasicMaterial({
      color: hex,
      transparent: !!opts.transparent,
      opacity: opts.opacity !== undefined ? opts.opacity : 1.0
    });
  }
  if (!baseMatTemplates[token]) {
    baseMatTemplates[token] = new THREE.MeshStandardMaterial({
      color: hex,
      flatShading: true,
      roughness: 0.85,
      metalness: 0.05
    });
  }
  const mat = baseMatTemplates[token].clone();
  if (opts.roughness !== undefined) mat.roughness = opts.roughness;
  if (opts.metalness !== undefined) mat.metalness = opts.metalness;
  if (opts.transparent) {
    mat.transparent = true;
    mat.opacity = opts.opacity !== undefined ? opts.opacity : 1.0;
  }
  return mat;
}

// =====================================================================
// HELPERS DE GEOMETRÍA Y CANVASTEXTURE (y = base del volumen)
// =====================================================================
function addBox(group, w, h, d, x, y, z, token, opts) {
  opts = opts || {};
  const mat = materialCloneFromToken(token, opts.matOpts);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  group.add(mesh);
  return mesh;
}

function addCyl(group, rBottom, h, x, y, z, token, opts) {
  opts = opts || {};
  const rTop = opts.rTop !== undefined ? opts.rTop : rBottom;
  const segs = opts.segs || 8;
  const mat = materialCloneFromToken(token, opts.matOpts);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segs), mat);
  mesh.position.set(x, y + h / 2, z);
  group.add(mesh);
  return mesh;
}

function addTextPlane(group, w, h, x, y, z, bgToken, fgToken, linesOrDrawFn, opts) {
  opts = opts || {};
  const W = 256;
  const H = Math.max(16, Math.round(256 * h / w));
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  if (bgToken) {
    ctx.fillStyle = tokenCss(bgToken);
    ctx.fillRect(0, 0, W, H);
  }

  if (typeof linesOrDrawFn === 'function') {
    linesOrDrawFn(ctx, W, H, tokenCss);
  } else if (Array.isArray(linesOrDrawFn)) {
    ctx.fillStyle = tokenCss(fgToken || 'metal-gun');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = H / (linesOrDrawFn.length + 1);
    linesOrDrawFn.forEach(function (raw, idx) {
      const isBig = raw[0] === '#';
      const line = isBig ? raw.slice(1) : raw;
      let fontSize = Math.min(step * (isBig ? 1.0 : 0.75), isBig ? 44 : 26);
      function applyFont() {
        ctx.font = (isBig ? 'bold ' : '') + fontSize + 'px monospace';
      }
      applyFont();
      while (ctx.measureText(line).width > W * 0.92 && fontSize > 6) {
        fontSize--;
        applyFont();
      }
      ctx.fillText(line, W / 2, step * (idx + 1));
    });
    group.userData.txt = (group.userData.txt || []).concat(linesOrDrawFn);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  mesh.position.set(x, y, z);
  mesh.rotation.set(opts.rotX || 0, opts.rotY || 0, 0);
  group.add(mesh);
  return mesh;
}

// =====================================================================
// FACTORIES DE PROPS (35 props legibles, mismo catálogo de OFICINA.html)
// =====================================================================
function createDniCard() {
  const g = new THREE.Group();
  addBox(g, 0.086, 0.002, 0.054, 0, 0, 0, 'zone-spawn');
  addTextPlane(g, 0.086, 0.054, 0, 0.0021, 0, 'zone-spawn', 'metal-gun',
    ['#DNI', 'APELLIDO, Nombre', 'Nº 00.000.000'], { rotX: -HP });
  addBox(g, 0.025, 0.0006, 0.03, -0.026, 0.002, 0.002, 'res-wood');
  addBox(g, 0.012, 0.0006, 0.009, 0.026, 0.002, -0.015, 'gold-key');
  return g;
}

function createPassport() {
  const g = new THREE.Group();
  addBox(g, 0.088, 0.012, 0.125, 0, 0, 0, 'faction-blue-world');
  addCyl(g, 0.02, 0.001, 0, 0.012, 0, 'gold-key', { segs: 6 });
  addTextPlane(g, 0.07, 0.03, 0, 0.0132, 0.04, 'faction-blue-world', 'gold-key',
    ['#PASAPORTE'], { rotX: -HP });
  return g;
}

function createFingerprintPad() {
  const g = new THREE.Group();
  addBox(g, 0.09, 0.012, 0.06, 0, 0, 0, 'metal-tool');
  addBox(g, 0.07, 0.002, 0.04, 0, 0.012, 0, 'faction-blue-world');
  addCyl(g, 0.012, 0.0008, 0, 0.014, 0, 'metal-gun', { segs: 10 });
  addBox(g, 0.09, 0.001, 0.06, 0, 0, 0.07, 'paper-cream');
  addTextPlane(g, 0.09, 0.06, 0, 0.0011, 0.07, 'paper-cream', 'metal-gun',
    ['#HUELLA', '(índice derecho)'], { rotX: -HP });
  return g;
}

function createFormBlank() {
  const g = new THREE.Group();
  addBox(g, 0.21, 0.001, 0.297, 0, 0, 0, 'paper-cream');
  addTextPlane(g, 0.2, 0.28, 0, 0.0011, 0, 'paper-cream', 'metal-gun', [
    '#FORMULARIO 27-B',
    'Apellido: ________',
    'Nombre: ________',
    'Domicilio: ______',
    'Firma: _______',
    '(por duplicado)'
  ], { rotX: -HP });
  return g;
}

function createFormStack() {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    addBox(
      g, 0.21, 0.003, 0.297,
      Math.sin(i * 2.1) * 0.008, i * 0.003, Math.cos(i * 1.7) * 0.006,
      'paper-cream', { rotY: Math.sin(i) * 0.05 }
    );
  }
  addTextPlane(g, 0.2, 0.28, 0, 0.0245, 0, 'paper-cream', 'metal-gun',
    ['#FORMULARIO 27-B', 'Apellido: ________'], { rotX: -HP });
  return g;
}

function createFolderManila() {
  const g = new THREE.Group();
  addBox(g, 0.24, 0.004, 0.33, 0, 0, 0, 'paper-sign');
  addBox(g, 0.08, 0.004, 0.03, 0.06, 0, -0.18, 'paper-sign');
  addTextPlane(g, 0.07, 0.02, 0.06, 0.0041, -0.18, 'paper-sign', 'metal-gun',
    ['EXP. 4471/B'], { rotX: -HP });
  return g;
}

function createFileTower() {
  const g = new THREE.Group();
  const palette = ['paper-sign', 'faction-blue-world', 'ok-green', 'paper-sign'];
  for (let i = 0; i < 14; i++) {
    addBox(
      g,
      0.4 + 0.05 * Math.sin(i * 1.7), 0.12, 0.3,
      Math.sin(i * 2.3) * 0.07, i * 0.12, Math.cos(i * 1.3) * 0.05,
      palette[i % 4], { rotY: Math.sin(i) * 0.15 }
    );
  }
  addBox(g, 0.3, 0.01, 0.2, 0, 1.68, 0, 'paper-cream');
  return g;
}

function buildStampGroup(padToken) {
  const g = new THREE.Group();
  addBox(g, 0.07, 0.008, 0.05, 0, 0, 0, padToken);
  addBox(g, 0.07, 0.012, 0.05, 0, 0.008, 0, 'metal-tool');
  addCyl(g, 0.012, 0.06, 0, 0.02, 0, 'wood-prop', { segs: 8 });
  addCyl(g, 0.02, 0.015, 0, 0.08, 0, 'wood-prop', { segs: 8 });
  return g;
}

function createStampApproved() { return buildStampGroup('ok-green'); }
function createStampRejected() { return buildStampGroup('accent-red'); }

function createTicketNumber() {
  const g = new THREE.Group();
  addBox(g, 0.06, 0.002, 0.1, 0, 0, 0, 'paper-cream');
  addTextPlane(g, 0.058, 0.098, 0, 0.0021, 0, 'paper-cream', 'metal-gun',
    ['#N°', '#147', 'TURNO'], { rotX: -HP });
  return g;
}

function createPaymentSlip() {
  const g = new THREE.Group();
  addBox(g, 0.2, 0.001, 0.1, 0, 0, 0, 'paper-cream');
  addTextPlane(g, 0.19, 0.06, 0, 0.0011, -0.015, 'paper-cream', 'metal-gun',
    ['#TASA MUNICIPAL', 'Monto: $12.345', 'Vence: ayer'], { rotX: -HP });
  for (let i = 0; i < 14; i++) {
    addBox(g, 0.003 + (i % 3) * 0.002, 0.0006, 0.015, -0.08 + i * 0.0125, 0.001, 0.04, 'metal-tool');
  }
  return g;
}

function createNewspaperOpen() {
  const g = new THREE.Group();
  addBox(g, 0.58, 0.002, 0.4, 0, 0, 0, 'paper-cream');
  addTextPlane(g, 0.28, 0.38, -0.145, 0.0021, 0, 'paper-cream', 'metal-gun', [
    '#EL DIARIO DEL DÍA', '', '#“HOY SÍ”: PROMETEN',
    '#TRÁMITE EN 5 MINUTOS', 'Fuentes dudan del plazo',
    'Cola recorre tres cuadras', 'Cierre: ventanilla única'
  ], { rotX: -HP });
  addTextPlane(g, 0.28, 0.38, 0.145, 0.0021, 0, 'paper-cream', 'metal-gun', [
    '#CLASIFICADOS', 'Vendo sello usado', 'Busco turno 2019',
    'Pierdo expediente', 'Cambio DNI por paz', 'Se alquila fila'
  ], { rotX: -HP });
  return g;
}

function createNewspaperFolded() {
  const g = new THREE.Group();
  addBox(g, 0.28, 0.008, 0.4, 0, 0, 0, 'paper-cream');
  addTextPlane(g, 0.27, 0.2, 0, 0.0081, -0.08, 'paper-cream', 'metal-gun',
    ['#EL DIARIO DEL DÍA', '#VUELVA MAÑANA', 'Edición Nº 9.999'], { rotX: -HP });
  return g;
}

function createBookOpen() {
  const g = new THREE.Group();
  addBox(g, 0.3, 0.012, 0.22, 0, 0, 0, 'accent-red');
  addBox(g, 0.28, 0.012, 0.2, 0, 0.012, 0, 'paper-cream');
  addTextPlane(g, 0.135, 0.19, -0.07, 0.0241, 0, 'paper-cream', 'metal-gun',
    ['#ART. 14', 'Todo trámite requerirá', 'constancia previa de', 'otra constancia previa.'], { rotX: -HP });
  addTextPlane(g, 0.135, 0.19, 0.07, 0.0241, 0, 'paper-cream', 'metal-gun',
    ['#ART. 15', 'Ver Art. 14.'], { rotX: -HP });
  return g;
}

function createRequirementsPoster() {
  const g = new THREE.Group();
  addBox(g, 0.06, 1.9, 0.06, -0.5, 0, 0, 'metal-tool');
  addBox(g, 0.06, 1.9, 0.06, 0.5, 0, 0, 'metal-tool');
  addBox(g, 1.1, 1.2, 0.04, 0, 0.5, 0, 'wood-prop');
  addTextPlane(g, 1.0, 1.1, 0, 1.1, 0.032, 'paper-cream', 'metal-gun', [
    '#REQUISITOS',
    '1. DNI original y copia',
    '2. Fotocopia por duplicado',
    '3. Constancia de domicilio',
    '4. Libre deuda',
    '5. Foto 4x4 fondo celeste',
    '6. Sellado previo',
    '#NO SE ACEPTAN SEGUROS'
  ]);
  return g;
}

function createNoticeBoard() {
  const g = new THREE.Group();
  addBox(g, 0.05, 1.5, 0.05, -0.7, 0, 0, 'metal-tool');
  addBox(g, 0.05, 1.5, 0.05, 0.7, 0, 0, 'metal-tool');
  addBox(g, 1.5, 1.0, 0.05, 0, 0.8, 0, 'wood-prop');
  addBox(g, 1.4, 0.9, 0.02, 0, 0.85, 0.025, 'claim-amber');
  addTextPlane(g, 0.3, 0.22, -0.4, 1.35, 0.037, 'paper-cream', 'metal-gun',
    ['#SE BUSCA', 'testigo', 'para trámite']);
  addTextPlane(g, 0.3, 0.22, 0.1, 1.2, 0.037, 'paper-sign', 'accent-red',
    ['#ATENCIÓN', 'cerrado por', 'duelo (desde 2019)']);
  addTextPlane(g, 0.3, 0.22, 0.45, 1.4, 0.037, 'zone-spawn', 'metal-gun',
    ['#TURNOS', 'solo con', 'turno previo']);
  return g;
}

function createFloorPlanWall() {
  const g = new THREE.Group();
  addBox(g, 0.06, 1.5, 0.06, -0.7, 0, 0, 'metal-tool');
  addBox(g, 0.06, 1.5, 0.06, 0.7, 0, 0, 'metal-tool');
  addBox(g, 1.6, 1.1, 0.05, 0, 0.7, 0, 'metal-tool');
  addTextPlane(g, 1.5, 1.0, 0, 1.25, 0.032, null, null, function (ctx, W, H, css) {
    ctx.fillStyle = css('paper-cream');
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = css('metal-gun');
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.strokeRect(10, 10, 100, H * 0.5);
    ctx.strokeRect(110, 10, 70, H * 0.5);
    ctx.strokeRect(10, H * 0.5 + 10, W * 0.55, H * 0.5 - 20);
    ctx.fillStyle = css('metal-gun');
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('MESA ENTR.', 20, 40);
    ctx.fillText('V.3', 130, 40);
    ctx.fillText('ARCHIVO', 20, H * 0.5 + 40);
    ctx.fillStyle = css('accent-red');
    ctx.beginPath();
    ctx.arc(200, H - 45, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText('USTED ESTÁ AQUÍ', 150, H - 20);
  });
  g.userData.txt = ['USTED ESTÁ AQUÍ', 'PB Mesa de Entradas · V.3 · Archivo'];
  return g;
}

function createDirectorySign() {
  const g = new THREE.Group();
  addBox(g, 0.06, 1.7, 0.06, 0, 0, 0, 'metal-tool');
  addBox(g, 0.9, 1.0, 0.05, 0, 1.0, 0, 'metal-tool');
  addTextPlane(g, 0.85, 0.95, 0, 1.5, 0.032, 'metal-gun', 'ok-green-world', [
    '#DIRECTORIO',
    'PB  Mesa de Entradas',
    '1°  Ventanilla 3',
    '2°  Archivo',
    '3°  (no existe)'
  ]);
  return g;
}

function createDirectionalSign() {
  const g = new THREE.Group();
  addCyl(g, 0.04, 2.2, 0, 0, 0, 'res-stone', { segs: 6 });
  addBox(g, 0.9, 0.25, 0.04, 0.4, 1.8, 0.06, 'ok-green');
  addTextPlane(g, 0.88, 0.23, 0.4, 1.925, 0.081, 'ok-green', 'paper-white', ['#→ Ventanilla 3']);
  addBox(g, 0.9, 0.25, 0.04, -0.4, 1.45, 0.06, 'accent-red');
  addTextPlane(g, 0.88, 0.23, -0.4, 1.575, 0.081, 'accent-red', 'paper-white', ['#← Baños (cerrados)']);
  return g;
}

function createPushpinBig() {
  const g = new THREE.Group();
  addCyl(g, 0.014, 0.004, 0, 0, 0, 'accent-red', { segs: 8 });
  addCyl(g, 0.008, 0.014, 0, 0.004, 0, 'accent-red', { segs: 8 });
  addCyl(g, 0.0012, 0.02, 0, 0.018, 0, 'res-stone', { segs: 5 });
  return g;
}

function createCounterWindow(opts) {
  opts = opts || {};
  const wn = opts.windowNum || 3;
  const bandToken = opts.factionBand ? FACTION_WORLD_TOKEN[opts.factionBand] : 'ok-green';
  const g = new THREE.Group();
  addBox(g, 2.5, 1.05, 0.7, 0, 0, 0, 'res-stone');
  addBox(g, 2.5, 0.05, 0.8, 0, 1.05, 0, 'wood-prop');
  // Vidrio stub: MeshBasic baja opacidad con token (sin PBR glass)
  addBox(g, 0.95, 0.95, 0.03, -0.675, 1.1, -0.25, 'zone-heal', {
    matOpts: { basic: true, transparent: true, opacity: 0.28 }
  });
  addBox(g, 0.95, 0.95, 0.03, 0.675, 1.1, -0.25, 'zone-heal', {
    matOpts: { basic: true, transparent: true, opacity: 0.28 }
  });
  addBox(g, 2.5, 0.1, 0.1, 0, 2.05, -0.25, 'metal-tool');
  addBox(g, 0.1, 1.0, 0.1, -1.2, 1.1, -0.25, 'metal-tool');
  addBox(g, 0.1, 1.0, 0.1, 1.2, 1.1, -0.25, 'metal-tool');
  addTextPlane(g, 1.2, 0.28, 0, 2.3, -0.19, bandToken, 'paper-white', ['#VENTANILLA ' + wn]);
  return g;
}

function createClosedSign() {
  const g = new THREE.Group();
  addBox(g, 0.4, 0.04, 0.4, 0, 0, 0, 'metal-tool');
  addCyl(g, 0.03, 1.3, 0, 0.04, 0, 'res-stone', { segs: 6 });
  addBox(g, 0.9, 0.5, 0.04, 0, 1.3, 0, 'paper-white');
  addTextPlane(g, 0.9, 0.5, 0, 1.55, 0.021, 'accent-red', 'paper-white', ['#VUELVA', '#MAÑANA']);
  return g;
}

function createNumberDisplay(opts) {
  opts = opts || {};
  const fgToken = opts.factionBand ? FACTION_WORLD_TOKEN[opts.factionBand] : 'accent-red';
  const g = new THREE.Group();
  addBox(g, 0.4, 0.04, 0.4, 0, 0, 0, 'metal-tool');
  addCyl(g, 0.04, 1.6, 0, 0.04, 0, 'res-stone', { segs: 6 });
  addBox(g, 1.0, 0.5, 0.15, 0, 1.6, 0, 'metal-tool');
  addTextPlane(g, 0.9, 0.4, 0, 1.85, 0.076, 'metal-gun', fgToken, ['#N° 147', 'VENTANILLA 3']);
  return g;
}

function createTicketDispenser() {
  const g = new THREE.Group();
  addBox(g, 0.3, 1.2, 0.25, 0, 0, 0, 'accent-red');
  addBox(g, 0.2, 0.1, 0.02, 0, 0.85, 0.125, 'metal-tool');
  addBox(g, 0.08, 0.001, 0.12, 0, 0.88, 0.2, 'paper-cream');
  addTextPlane(g, 0.2, 0.14, 0, 1.05, 0.126, 'metal-tool', 'gold-key', ['#TOME SU', '#TURNO']);
  return g;
}

function createDeskClerk() {
  const g = new THREE.Group();
  addBox(g, 1.4, 0.04, 0.7, 0, 0.72, 0, 'wood-prop');
  [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]].forEach(function (p) {
    addBox(g, 0.05, 0.72, 0.05, p[0], 0, p[1], 'metal-tool');
  });
  addBox(g, 0.3, 0.05, 0.2, -0.5, 0.76, -0.1, 'res-stone');
  addBox(g, 0.28, 0.12, 0.18, -0.5, 0.81, -0.1, 'paper-cream');
  addBox(g, 0.28, 0.1, 0.18, -0.2, 0.76, -0.15, 'paper-sign');
  addTextPlane(g, 0.3, 0.07, 0.2, 0.8, 0.3, 'metal-tool', 'gold-key', ['EMPLEADO']);
  return g;
}

function createOfficeChair() {
  const g = new THREE.Group();
  addBox(g, 0.45, 0.06, 0.45, 0, 0.45, 0, 'metal-tool');
  addBox(g, 0.45, 0.5, 0.06, 0, 0.51, -0.2, 'metal-tool');
  addCyl(g, 0.03, 0.4, 0, 0.05, 0, 'res-stone', { segs: 6 });
  addBox(g, 0.5, 0.04, 0.06, 0, 0.02, 0, 'metal-tool');
  addBox(g, 0.5, 0.04, 0.06, 0, 0.02, 0, 'metal-tool', { rotY: HP });
  return g;
}

function createWaitingBench() {
  const g = new THREE.Group();
  addBox(g, 1.8, 0.06, 0.45, 0, 0.45, 0, 'faction-blue-world');
  addBox(g, 1.8, 0.4, 0.05, 0, 0.51, -0.2, 'faction-blue-world');
  addBox(g, 0.05, 0.45, 0.4, -0.8, 0, 0, 'metal-tool');
  addBox(g, 0.05, 0.45, 0.4, 0.8, 0, 0, 'metal-tool');
  return g;
}

function createQueueStanchion(opts) {
  opts = opts || {};
  const g = new THREE.Group();
  addCyl(g, 0.18, 0.03, 0, 0, 0, 'metal-tool', { segs: 8 });
  addCyl(g, 0.02, 1.0, 0, 0.03, 0, 'res-stone', { segs: 6 });
  addCyl(g, 0.04, 0.04, 0, 1.03, 0, 'gold-key', { segs: 8 });
  if (!opts.noBelt) {
    addBox(g, 0.7, 0.04, 0.01, 0.37, 0.9, 0, 'accent-red');
  }
  return g;
}

function createFilingCabinet() {
  const g = new THREE.Group();
  addBox(g, 0.45, 1.3, 0.6, 0, 0, 0, 'res-stone');
  for (let i = 0; i < 4; i++) {
    addBox(g, 0.4, 0.28, 0.01, 0, 0.04 + i * 0.32, 0.305, 'metal-prop');
    addBox(g, 0.12, 0.03, 0.02, 0, 0.2 + i * 0.32, 0.32, 'metal-tool');
  }
  return g;
}

function createFileShelves() {
  const g = new THREE.Group();
  const binderTokens = ['faction-blue-world', 'ok-green', 'accent-red', 'paper-sign'];
  addBox(g, 0.04, 2.0, 0.35, -0.6, 0, 0, 'metal-tool');
  addBox(g, 0.04, 2.0, 0.35, 0.6, 0, 0, 'metal-tool');
  for (let s = 0; s < 4; s++) {
    addBox(g, 1.2, 0.04, 0.35, 0, 0.1 + s * 0.5, 0, 'metal-tool');
    for (let i = 0; i < 8; i++) {
      addBox(g, 0.1, 0.34, 0.28, -0.5 + i * 0.14, 0.14 + s * 0.5, 0, binderTokens[(i + s) % 4]);
    }
  }
  return g;
}

function createWallClockStuck() {
  const g = new THREE.Group();
  addBox(g, 0.04, 1.7, 0.04, 0, 0, 0, 'metal-tool');
  addBox(g, 0.6, 0.6, 0.05, 0, 1.7, 0, 'metal-tool');
  addTextPlane(g, 0.52, 0.52, 0, 2.0, 0.026, null, null, function (ctx, W, H, css) {
    ctx.fillStyle = css('paper-white');
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = css('metal-gun');
    function hand(ang, len, width) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(W / 2, H / 2);
      ctx.lineTo(W / 2 + Math.sin(ang) * len, H / 2 - Math.cos(ang) * len);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.lineWidth = i % 3 ? 3 : 7;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.sin(a) * 100, H / 2 - Math.cos(a) * 100);
      ctx.lineTo(W / 2 + Math.sin(a) * 118, H / 2 - Math.cos(a) * 118);
      ctx.stroke();
    }
    hand(1.457, 70, 9);
    hand(4.92, 100, 5);
  });
  g.userData.txt = ['2:47', '(clavado desde el último decreto)'];
  return g;
}

function createFlagStand(opts) {
  opts = opts || {};
  const bandToken = opts.factionBand ? FACTION_WORLD_TOKEN[opts.factionBand] : 'zone-spawn';
  const g = new THREE.Group();
  addCyl(g, 0.2, 0.05, 0, 0, 0, 'metal-tool', { segs: 8 });
  addCyl(g, 0.015, 2.4, 0, 0.05, 0, 'res-stone', { segs: 6 });
  addBox(g, 0.9, 0.6, 0.02, 0.46, 1.75, 0, bandToken);
  addBox(g, 0.9, 0.2, 0.025, 0.46, 1.95, 0, 'paper-white');
  return g;
}

function createCrtComputer() {
  const g = new THREE.Group();
  addBox(g, 0.2, 0.4, 0.4, 0.35, 0, 0, 'struct-neutral');
  addBox(g, 0.4, 0.34, 0.38, -0.1, 0.02, 0, 'struct-neutral');
  addBox(g, 0.4, 0.02, 0.14, -0.1, 0, 0.3, 'struct-neutral');
  addTextPlane(g, 0.3, 0.22, -0.1, 0.2, 0.192, 'metal-gun', 'ok-green-world',
    ['> TRÁMITE PENDIENTE', '> CARGANDO...', '_']);
  return g;
}

function createDeskBell() {
  const g = new THREE.Group();
  addCyl(g, 0.05, 0.02, 0, 0, 0, 'gold-key', { segs: 8 });
  addCyl(g, 0.045, 0.04, 0, 0.02, 0, 'gold-key', { segs: 8, rTop: 0.012 });
  addCyl(g, 0.01, 0.015, 0, 0.06, 0, 'gold-key', { segs: 6 });
  return g;
}

function createSadPlant() {
  const g = new THREE.Group();
  addCyl(g, 0.1, 0.22, 0, 0, 0, 'res-wood', { segs: 8, rTop: 0.13 });
  addCyl(g, 0.01, 0.3, 0, 0.22, 0, 'wood-haft', { segs: 5 });
  addBox(g, 0.15, 0.01, 0.06, 0.08, 0.42, 0, 'flora-leaf', { rotY: 0.4 });
  addBox(g, 0.15, 0.01, 0.06, -0.08, 0.38, 0, 'flora-leaf', { rotY: -0.4 });
  return g;
}

// =====================================================================
// CATÁLOGO DECLARATIVO (35 props) + LOOK METADATA
// =====================================================================
const PROP_CATALOG = [
  { cat: 'id', id: 'dni_card', name: 'DNI', hero: true, sc: 6, fn: createDniCard, palette: { primary: 'zone-spawn', ink: 'metal-gun', accent: 'gold-key' } },
  { cat: 'id', id: 'passport', name: 'Pasaporte', hero: false, sc: 6, fn: createPassport, palette: { primary: 'faction-blue-world', accent: 'gold-key' } },
  { cat: 'id', id: 'fingerprint_pad', name: 'Almohadilla de huella', hero: true, sc: 5, fn: createFingerprintPad, palette: { primary: 'metal-tool', ink: 'faction-blue-world', paper: 'paper-cream' } },

  { cat: 'pap', id: 'form_blank', name: 'Formulario', hero: false, sc: 3, fn: createFormBlank, palette: { primary: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'pap', id: 'form_stack', name: 'Pila de formularios', hero: false, sc: 3, fn: createFormStack, palette: { primary: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'pap', id: 'folder_manila', name: 'Carpeta manila', hero: false, sc: 3, fn: createFolderManila, palette: { primary: 'paper-sign', ink: 'metal-gun' } },
  { cat: 'pap', id: 'file_tower', name: 'Torre de expedientes', hero: true, sc: 1, fn: createFileTower, palette: { primary: 'paper-sign', secondary: 'faction-blue-world', accent: 'ok-green' } },
  { cat: 'pap', id: 'stamp_approved', name: 'Sello APROBADO', hero: true, sc: 4, fn: createStampApproved, palette: { primary: 'wood-prop', pad: 'ok-green', trim: 'metal-tool' } },
  { cat: 'pap', id: 'stamp_rejected', name: 'Sello RECHAZADO', hero: true, sc: 4, fn: createStampRejected, palette: { primary: 'wood-prop', pad: 'accent-red', trim: 'metal-tool' } },
  { cat: 'pap', id: 'ticket_number', name: 'Ticket de turno', hero: true, sc: 6, fn: createTicketNumber, palette: { primary: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'pap', id: 'payment_slip', name: 'Boleta de tasa', hero: false, sc: 4, fn: createPaymentSlip, palette: { primary: 'paper-cream', ink: 'metal-tool' } },

  { cat: 'lec', id: 'newspaper_open', name: 'Diario abierto', hero: true, sc: 2.5, fn: createNewspaperOpen, palette: { primary: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'lec', id: 'newspaper_folded', name: 'Diario doblado', hero: false, sc: 3, fn: createNewspaperFolded, palette: { primary: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'lec', id: 'book_open', name: 'Libro abierto', hero: false, sc: 4, fn: createBookOpen, palette: { primary: 'accent-red', paper: 'paper-cream', ink: 'metal-gun' } },
  { cat: 'lec', id: 'requirements_poster', name: 'Cartel de requisitos', hero: true, sc: 1, fn: createRequirementsPoster, palette: { frame: 'wood-prop', post: 'metal-tool', paper: 'paper-cream' } },
  { cat: 'lec', id: 'notice_board', name: 'Cartelera con avisos', hero: false, sc: 1, fn: createNoticeBoard, palette: { frame: 'wood-prop', cork: 'claim-amber', note: 'paper-cream' } },

  { cat: 'map', id: 'floor_plan_wall', name: 'Plano “usted está aquí”', hero: true, sc: 1, fn: createFloorPlanWall, palette: { frame: 'metal-tool', paper: 'paper-cream', marker: 'accent-red' } },
  { cat: 'map', id: 'directory_sign', name: 'Directorio', hero: false, sc: 1, fn: createDirectorySign, palette: { frame: 'metal-tool', screen: 'metal-gun', text: 'ok-green-world' } },
  { cat: 'map', id: 'directional_sign', name: 'Cartel de flechas', hero: false, sc: 1, fn: createDirectionalSign, palette: { pole: 'res-stone', ok: 'ok-green', closed: 'accent-red' } },
  { cat: 'map', id: 'pushpin_big', name: 'Chinche gigante', hero: true, sc: 8, fn: createPushpinBig, palette: { head: 'accent-red', pin: 'res-stone' } },

  { cat: 'ofi', id: 'counter_window', name: 'Ventanilla', hero: true, sc: 1, fn: createCounterWindow, palette: { base: 'res-stone', top: 'wood-prop', header: 'ok-green', glass: 'zone-heal' } },
  { cat: 'ofi', id: 'closed_sign', name: 'Cartel VUELVA MAÑANA', hero: true, sc: 1, fn: createClosedSign, palette: { post: 'res-stone', sign: 'accent-red', text: 'paper-white' } },
  { cat: 'ofi', id: 'number_display', name: 'Display de turno', hero: true, sc: 1, fn: createNumberDisplay, palette: { body: 'metal-tool', led: 'accent-red', bg: 'metal-gun' } },
  { cat: 'ofi', id: 'ticket_dispenser', name: 'Expendedora de turnos', hero: false, sc: 1, fn: createTicketDispenser, palette: { body: 'accent-red', trim: 'metal-tool', text: 'gold-key' } },
  { cat: 'ofi', id: 'desk_clerk', name: 'Escritorio de empleado', hero: false, sc: 1, fn: createDeskClerk, palette: { top: 'wood-prop', legs: 'metal-tool', paper: 'paper-cream' } },
  { cat: 'ofi', id: 'office_chair', name: 'Silla de oficina', hero: false, sc: 1, fn: createOfficeChair, palette: { seat: 'metal-tool', stem: 'res-stone' } },
  { cat: 'ofi', id: 'waiting_bench', name: 'Banco de espera', hero: true, sc: 1, fn: createWaitingBench, palette: { seat: 'faction-blue-world', legs: 'metal-tool' } },
  { cat: 'ofi', id: 'queue_stanchion', name: 'Poste de fila', hero: true, sc: 1, fn: createQueueStanchion, palette: { pole: 'res-stone', cap: 'gold-key', belt: 'accent-red' } },
  { cat: 'ofi', id: 'filing_cabinet', name: 'Archivero', hero: false, sc: 1, fn: createFilingCabinet, palette: { body: 'res-stone', drawer: 'metal-prop', handle: 'metal-tool' } },
  { cat: 'ofi', id: 'file_shelves', name: 'Estantería de biblioratos', hero: false, sc: 1, fn: createFileShelves, palette: { frame: 'metal-tool', a: 'faction-blue-world', b: 'ok-green' } },
  { cat: 'ofi', id: 'wall_clock_stuck', name: 'Reloj clavado 2:47', hero: false, sc: 1, fn: createWallClockStuck, palette: { frame: 'metal-tool', face: 'paper-white', hands: 'metal-gun' } },
  { cat: 'ofi', id: 'flag_stand', name: 'Mástil con bandera', hero: false, sc: 1, fn: createFlagStand, palette: { pole: 'res-stone', band: 'zone-spawn', stripe: 'paper-white' } },
  { cat: 'ofi', id: 'crt_computer', name: 'PC con monitor CRT', hero: false, sc: 1, fn: createCrtComputer, palette: { casing: 'struct-neutral', screen: 'metal-gun', text: 'ok-green-world' } },
  { cat: 'ofi', id: 'desk_bell', name: 'Timbre de mostrador', hero: false, sc: 5, fn: createDeskBell, palette: { primary: 'gold-key' } },
  { cat: 'ofi', id: 'sad_plant', name: 'Planta mustia', hero: false, sc: 1, fn: createSadPlant, palette: { pot: 'res-wood', stem: 'wood-haft', leaf: 'flora-leaf' } }
];

const PROP_MAP = Object.create(null);
PROP_CATALOG.forEach(function (def) { PROP_MAP[def.id] = def; });

function identityPrefixForCat(cat) {
  return (cat === 'id' || cat === 'pap') ? 'tramite:' : 'office:';
}

function countTris(root) {
  let tris = 0;
  root.traverse(function (o) {
    if (o.isMesh && o.geometry) {
      tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}

function createOfficeProp(id, opts) {
  const def = PROP_MAP[id];
  if (!def) throw new Error('Unknown office prop id: ' + id);
  const group = def.fn(opts || {});
  group.userData = Object.assign({}, group.userData, {
    id: def.id,
    identityId: identityPrefixForCat(def.cat) + def.id,
    category: def.cat,
    label: def.name
  });
  return group;
}

// =====================================================================
// LAYOUT CONGELADO DE OFICINA + createOfficeInterior()
// =====================================================================
const OFFICE_LAYOUT_PROPS = [
  // Ventanillas y puestos internos
  { id: 'counter_window', x: -2.5, z: -8, rotY: 0, windowNum: 1 },
  { id: 'counter_window', x: 0, z: -8, rotY: 0, windowNum: 2 },
  { id: 'counter_window', x: 2.5, z: -8, rotY: 0, windowNum: 3 },
  { id: 'desk_clerk', x: -2.5, z: -10.5, rotY: 0 },
  { id: 'desk_clerk', x: 0, z: -10.5, rotY: 0 },
  { id: 'desk_clerk', x: 2.5, z: -10.5, rotY: 0 },
  { id: 'office_chair', x: -2.5, z: -11.35, rotY: 0 },
  { id: 'office_chair', x: 0, z: -11.35, rotY: 0 },
  { id: 'office_chair', x: 2.5, z: -11.35, rotY: 0 },
  { id: 'crt_computer', x: -2.12, z: -10.45, rotY: Math.PI, y: 0.76 },
  { id: 'crt_computer', x: 0.38, z: -10.45, rotY: Math.PI, y: 0.76 },
  { id: 'crt_computer', x: 2.88, z: -10.45, rotY: Math.PI, y: 0.76 },

  // Señalética de sala
  { id: 'closed_sign', x: 4.3, z: -7.35, rotY: 0 },
  { id: 'number_display', x: -6.5, z: -6.6, rotY: 0 },
  { id: 'flag_stand', x: 7.2, z: -6.8, rotY: 0 },
  { id: 'wall_clock_stuck', x: -8.2, z: -6.8, rotY: 0 },

  // Sobre el mostrador (ordenado por ventanilla: 1 Territorio, 2 Documentos, 3 Credito/tele)
  { id: 'dni_card', x: -1.9, z: -7.85, rotY: 0.3, y: 1.1, scale: 2 },
  { id: 'passport', x: 3.4, z: -7.9, rotY: -0.4, y: 1.1, scale: 1.8 },
  { id: 'fingerprint_pad', x: 1.1, z: -8.15, rotY: 0, y: 1.1, scale: 1.6 },
  { id: 'ticket_number', x: 2.95, z: -7.95, rotY: 0.2, y: 1.1, scale: 4 },
    { id: 'payment_slip', x: 2.05, z: -7.95, rotY: 0.2, y: 1.1, scale: 3 },
  { id: 'form_stack', x: -3.3, z: -8, rotY: 0, y: 1.1, scale: 2.2 },
  { id: 'stamp_approved', x: -2.75, z: -7.9, rotY: 0, y: 1.1, scale: 2.5 },
  { id: 'stamp_rejected', x: -2.15, z: -7.9, rotY: 0, y: 1.1, scale: 2.5 },
  { id: 'folder_manila', x: 0.55, z: -8.05, rotY: 0.3, y: 1.1, scale: 1.8 },
  { id: 'form_blank', x: -1.75, z: -7.95, rotY: 0.2, y: 1.1, scale: 1.8 },

  // Archivo al fondo
  { id: 'filing_cabinet', x: -0.9, z: -13.65, rotY: 0 },
  { id: 'filing_cabinet', x: -0.45, z: -13.65, rotY: 0 },
  { id: 'filing_cabinet', x: 0, z: -13.65, rotY: 0 },
  { id: 'filing_cabinet', x: 0.45, z: -13.65, rotY: 0 },
  { id: 'filing_cabinet', x: 0.9, z: -13.65, rotY: 0 },
  { id: 'file_shelves', x: -4.8, z: -13.78, rotY: 0 },
  { id: 'file_shelves', x: -3.6, z: -13.78, rotY: 0 },
  { id: 'file_shelves', x: 3.6, z: -13.78, rotY: 0 },
  { id: 'file_shelves', x: 4.8, z: -13.78, rotY: 0 },
  { id: 'file_tower', x: -8.3, z: -13.5, rotY: 0 },
  { id: 'file_tower', x: 8.3, z: -13.5, rotY: 0 },

  // Espera y fila
  { id: 'waiting_bench', x: -4.8, z: -2, rotY: Math.PI },
  { id: 'waiting_bench', x: -4.8, z: -4, rotY: Math.PI },
  { id: 'waiting_bench', x: 4.8, z: -2, rotY: Math.PI },
  { id: 'waiting_bench', x: 4.8, z: -4, rotY: Math.PI },
  { id: 'newspaper_open', x: -4.4, z: -2, rotY: 0.15, y: 0.51, scale: 1 },
  { id: 'newspaper_folded', x: 4.6, z: -4, rotY: -0.3, y: 0.51, scale: 1 },

  { id: 'queue_stanchion', x: -1, z: -2.0, rotY: HP },
  { id: 'queue_stanchion', x: -1, z: -2.7, rotY: HP },
  { id: 'queue_stanchion', x: -1, z: -3.4, rotY: HP },
  { id: 'queue_stanchion', x: -1, z: -4.1, rotY: HP },
  { id: 'queue_stanchion', x: -1, z: -4.8, rotY: HP },
  { id: 'queue_stanchion', x: -1, z: -5.5, rotY: HP, noBelt: true },
  { id: 'queue_stanchion', x: 1, z: -2.0, rotY: HP },
  { id: 'queue_stanchion', x: 1, z: -2.7, rotY: HP },
  { id: 'queue_stanchion', x: 1, z: -3.4, rotY: HP },
  { id: 'queue_stanchion', x: 1, z: -4.1, rotY: HP },
  { id: 'queue_stanchion', x: 1, z: -4.8, rotY: HP },
  { id: 'queue_stanchion', x: 1, z: -5.5, rotY: HP, noBelt: true },

  { id: 'ticket_dispenser', x: -3.2, z: 1.86, rotY: Math.PI },

  // Cartelería en paredes y plantas
  { id: 'notice_board', x: -8.9, z: -4.5, rotY: HP },
  { id: 'requirements_poster', x: -8.9, z: -0.5, rotY: HP },
  { id: 'floor_plan_wall', x: 8.9, z: -3.5, rotY: -HP },
  { id: 'directory_sign', x: 8.9, z: 0, rotY: -HP },
  { id: 'directional_sign', x: 6.8, z: -0.2, rotY: 0 },
  { id: 'sad_plant', x: -8.4, z: 1.3, rotY: 0 },
  { id: 'sad_plant', x: 8.4, z: 1.3, rotY: 0 },
  { id: 'sad_plant', x: -8.4, z: -12.8, rotY: 0 },
  { id: 'sad_plant', x: 3.2, z: -5.2, rotY: 0 }
];

const OFFICE_SPEC = {
  id: 'gov_office_interior',
  identityId: 'level:gov_office',
  aliases: ['oficina-gubernamental'],
  kind: 'govOfficeInterior',
  status: 'proposed',
  label: 'Oficina municipal / mesa de entradas',
  footprint: { w: 18, d: 16, h: 3.2 },
  spawn: { x: 0, y: 0, z: 0.8, rotY: 0 },
  exitDoorAnchor: { x: 0, y: 0, z: 2.15, rotY: 0, width: 3.0, height: 2.6, to: 'capital_quadrant' },
  factionBandOptional: true,
  factionAccentTokens: FACTION_WORLD_TOKEN,
  props: OFFICE_LAYOUT_PROPS.map(function (p) {
    return {
      id: p.id,
      x: p.x,
      z: p.z,
      rotY: p.rotY || 0,
      y: p.y || 0,
      scale: p.scale || 1
    };
  }),
  note: 'escenario + E leer; sin mecánica de trámite'
};

function createOfficeInterior(opts) {
  opts = opts || {};
  const factionBand = opts.factionBand || null;
  const root = new THREE.Group();
  const placedReadables = [];

  // Piso damero (tokens ground + res-stone)
  addTextPlane(root, 18, 16, 0, 0.001, -6, null, null, function (ctx, W, H, css) {
    const tileA = css('ground');
    const tileB = css('res-stone');
    for (let i = 0; i < 18; i++) {
      for (let j = 0; j < 16; j++) {
        ctx.fillStyle = (i + j) % 2 ? tileA : tileB;
        ctx.fillRect(i * W / 18, j * H / 16, W / 18 + 1, H / 16 + 1);
      }
    }
  }, { rotX: -HP });

  // Muros + zócalo institucional
  const wallRects = [
    [0, -14.15, 18.6, 0.3],
    [-9.15, -6, 0.3, 16.6],
    [9.15, -6, 0.3, 16.6],
    [-5.4, 2.15, 7.8, 0.3],
    [5.4, 2.15, 7.8, 0.3]
  ];
  var accentToken = FACTION_WORLD_TOKEN[factionBand] || 'ok-green';
  wallRects.forEach(function (w) {
    addBox(root, w[2], 3.2, w[3], w[0], 0, w[1], 'struct-neutral');
    addBox(
      root,
      w[2] < 1 ? w[2] + 0.04 : w[2], 1.0, w[3] < 1 ? w[3] + 0.04 : w[3],
      w[0], 0, w[1], accentToken
    );
  });

  // Dintel de salida + cartel SALIDA (exitDoorAnchor)
  addBox(root, 3.0, 0.6, 0.3, 0, 2.6, 2.15, 'struct-neutral');
  addTextPlane(root, 0.8, 0.2, 0, 2.9, 1.99, 'ok-green', 'paper-white', ['#SALIDA'], { rotY: Math.PI });
  // Hoja de salida: es EL trigger E (ver _placeExitPortal) y el tapón sólido del vano.
  var exitPanel = addBox(root, 2.8, 2.55, 0.12, 0, 0, 2.25, 'metal-tool', {
    matOpts: { basic: true, transparent: true, opacity: 0.35 }
  });
  placedReadables.push({
    d: { id: 'exit_door', name: 'Salida al exterior', cat: 'ofi', sc: 1 },
    x: 0,
    z: 2.15,
    txt: ['#SALIDA', 'Vuelve al exterior del municipio', '(stub de porteo → capital cuadrante)'],
    tris: 12
  });

  // Techo y tubos fluorescentes
  addBox(root, 18.6, 0.1, 16.6, 0, 3.2, -6, 'struct-neutral');
  for (let i = -2; i <= 2; i += 2) {
    for (let j = 0; j < 4; j++) {
      addBox(root, 1.4, 0.04, 0.25, i * 3.5, 3.16, -1 - j * 3.5, 'paper-white', {
        matOpts: { basic: true }
      });
    }
  }

  // Laterales del mostrador continuo
  addBox(root, 5.25, 1.05, 0.7, -6.375, 0, -8, 'res-stone');
  addBox(root, 5.25, 0.05, 0.8, -6.375, 1.05, -8, 'wood-prop');
  addBox(root, 5.25, 1.05, 0.7, 6.375, 0, -8, 'res-stone');
  addBox(root, 5.25, 0.05, 0.8, 6.375, 1.05, -8, 'wood-prop');

  // Iluminación interior propia: el pocket vive lejos de las luces del
  // cuadrante y de noche el ambiente global lo deja a oscuras (el piso
  // damero usa material básico y "brilla", pero paredes/props no).
  var officeLights = new THREE.Group();
  officeLights.name = 'officeLights';
  officeLights.add(new THREE.AmbientLight(0xffe9c4, 0.55));
  [
    [0, 2.7, 0.5, 1.6],
    [-2.5, 2.7, -8, 2.0], [0, 2.7, -8, 2.0], [2.5, 2.7, -8, 2.0],
    [0, 2.7, -12.5, 1.2],
    [-5.5, 2.7, -4, 1.1], [5.5, 2.7, -4, 1.1]
  ].forEach(function (lp) {
    var pl = new THREE.PointLight(0xffdfae, lp[3], 16, 1.3);
    pl.position.set(lp[0], lp[1], lp[2]);
    officeLights.add(pl);
  });
  root.add(officeLights);

  // Alfombra de ingreso en color de facción (decorativa, sin colisión).
  addBox(root, 3.0, 0.04, 9.6, 0, 0.02, -2.7, accentToken);
  // Banners verticales flanqueando los mostradores, con nombre de facción.
  var factionBannerTxt = {
    red: '#PERONIA', blue: '#CHETOSLOVAQUIA', yellow: '#FRANJA DEGRASSA'
  }[factionBand] || '#MUNICIPALIDAD';
  [-5.4, 5.4].forEach(function (bx) {
    addBox(root, 0.9, 1.85, 0.12, bx, 1.35, -7.9, accentToken);
    addTextPlane(root, 0.8, 0.3, bx, 2.55, -7.82,
      accentToken, 'paper-white', [factionBannerTxt]);
  });

  // Props del interior
  OFFICE_LAYOUT_PROPS.forEach(function (spec) {
    const propGroup = createOfficeProp(spec.id, {
      windowNum: spec.windowNum,
      noBelt: spec.noBelt,
      factionBand: factionBand
    });
    propGroup.position.set(spec.x, spec.y || 0, spec.z);
    propGroup.rotation.y = spec.rotY || 0;
    if (spec.scale && spec.scale !== 1) propGroup.scale.setScalar(spec.scale);
    root.add(propGroup);

    const def = PROP_MAP[spec.id];
    placedReadables.push({
      d: def,
      x: spec.x,
      z: spec.z,
      txt: propGroup.userData.txt || null,
      tris: countTris(propGroup)
    });
  });

  root.userData = {
    kind: OFFICE_SPEC.kind,
    identityId: OFFICE_SPEC.identityId,
    footprint: OFFICE_SPEC.footprint,
    spawn: OFFICE_SPEC.spawn,
    exitDoorAnchor: OFFICE_SPEC.exitDoorAnchor,
    exitDoorMesh: exitPanel,
    factionBand: factionBand,
    props: OFFICE_SPEC.props,
    readables: placedReadables
  };

  return root;
}

// =====================================================================

  // Prefer runtime COLOR SSOT when available.
  var _tokenHexBase = tokenHex;
  tokenHex = function (token) {
    if (typeof identityColor === 'function') {
      try {
        var hx = identityColor(token, null);
        if (hx != null && hx !== 0xff00ff) {
          usedTokens.add(token);
          return hx >>> 0;
        }
      } catch (e) {}
    }
    return _tokenHexBase(token);
  };

  var _matCloneBase = materialCloneFromToken;
  materialCloneFromToken = function (token, opts) {
    opts = opts || {};
    if (typeof global.materialCloneFromToken === 'function' &&
        global.materialCloneFromToken !== materialCloneFromToken) {
      try {
        var m = global.materialCloneFromToken(token, {
          flatShading: true,
          roughness: opts.roughness,
          metalness: opts.metalness
        });
        if (m) {
          if (opts.basic) {
            return new THREE.MeshBasicMaterial({
              color: (m.color && m.color.getHex) ? m.color.getHex() : tokenHex(token),
              transparent: !!opts.transparent,
              opacity: opts.opacity != null ? opts.opacity : 1
            });
          }
          if (opts.transparent) {
            m.transparent = true;
            m.opacity = opts.opacity != null ? opts.opacity : 1;
          }
          usedTokens.add(token);
          return m;
        }
      } catch (e2) {}
    }
    return _matCloneBase(token, opts);
  };

  function _pushCollider(mesh) {
    if (!mesh) return;
    mesh.userData = mesh.userData || {};
    mesh.userData.solid = true;
    mesh.userData.govOfficeCollider = true;
    try {
      if (typeof collidableObjects !== 'undefined' && collidableObjects) {
        collidableObjects.push(mesh);
        _pocket.colliders.push(mesh);
      }
    } catch (e) {}
  }

  function _addWallColliders(root) {
    if (!root) return;
    root.traverse(function (o) {
      if (!o || !o.isMesh) return;
      var ud = o.userData || {};
      if (ud.lookCollider || ud.govOfficeFloor) return;
      try {
        var g = o.geometry;
        if (!g || !g.parameters) return;
        var p = g.parameters;
        var maxXZ = Math.max(p.width || 0, p.depth || 0);
        var h = p.height || 0;
        if (h >= 2.5 && maxXZ >= 0.25) _pushCollider(o);
        else if (h >= 0.9 && maxXZ >= 2.0) _pushCollider(o);
      } catch (e) {}
    });
  }

  /** Piso sólido del pocket (sin esto el player cae al vacío: no hay groundMesh a z=420). */
  function _addOfficeFloor(root) {
    if (!root || typeof THREE === 'undefined') return null;
    var fp = (root.userData && root.userData.footprint) || OFFICE_SPEC.footprint || { w: 18, d: 16 };
    var fw = (fp.w || 18) + 4;
    var fd = (fp.d || 16) + 4;
    var floor = new THREE.Mesh(
      new THREE.BoxGeometry(fw, 0.5, fd),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        color: 0x00ff88
      })
    );
    // Layout sketch: damero centrado en z=-6 local.
    floor.position.set(0, -0.25, -6);
    floor.name = 'GovOfficeFloor';
    floor.visible = true;
    floor.isStatic = true;
    floor.userData.solid = true;
    floor.userData.allowBuildingOnTop = true;
    floor.userData.govOfficeFloor = true;
    floor.userData.govOfficeCollider = true;
    root.add(floor);
    floor.updateMatrixWorld(true);
    floor.userData.worldBoundingBox = new THREE.Box3().setFromObject(floor);
    _pushCollider(floor);
    _pocket.floor = floor;
    return floor;
  }

  function _removeColliders() {
    try {
      if (typeof collidableObjects === 'undefined' || !collidableObjects) {
        _pocket.colliders = [];
        return;
      }
      for (var i = 0; i < _pocket.colliders.length; i++) {
        var c = _pocket.colliders[i];
        var ix = collidableObjects.indexOf(c);
        if (ix > -1) collidableObjects.splice(ix, 1);
      }
    } catch (e) {}
    _pocket.colliders = [];
  }

  function _placeExitPortal(root) {
    if (typeof createLockedDoor !== 'function' || typeof THREE === 'undefined') return null;
    var anch = (root.userData && root.userData.exitDoorAnchor) || OFFICE_SPEC.exitDoorAnchor;
    var ox = GOV_OFFICE_POCKET_ORIGIN.x;
    var oz = GOV_OFFICE_POCKET_ORIGIN.z;
    // Volumen generoso delante del cartel SALIDA (hacia adentro de la sala).
    var pos = new THREE.Vector3(
      ox + anch.x,
      Math.max(1.35, (anch.height || 2.6) * 0.45),
      oz + anch.z - 1.4
    );
    var door = createLockedDoor(pos);
    door.rotation.y = anch.rotY || 0;
    var sx = Math.max(2.2, (anch.width || 3) * 1.4) / 2;
    var sy = Math.max(2.8, (anch.height || 2.6) * 1.05) / 4;
    var sz = 3.2 / 0.2;
    door.scale.set(sx, sy, sz);
    door.updateMatrixWorld(true);
    if (typeof refreshDoorColliderBox === 'function') refreshDoorColliderBox(door);
    if (typeof setPortalColliderSize === 'function') {
      setPortalColliderSize(door,
        Math.max(3.4, (anch.width || 3) * 1.3),
        Math.max(2.6, (anch.height || 2.6) * 1.1), 1.2);
    }
    door.userData.portal = true;
    door.userData.locked = false;
    door.userData.requiredKey = null;
    door.userData.target = { to: 'gov_office_exit' };
    door.userData.targetName = 'Plaza';
    door.userData.govOfficeExit = true;
    door.name = 'GovOfficeExitDoor';
    // Reconversión espejo de la entrada al municipio (2026-12-31): el portal
    // deja de ser una caja invisible sólida 1.4m adentro de la sala (tropezaba
    // la navegación del pocket). El grupo portal queda sólo como destino/
    // viaje (doorRoot, noCollide); el trigger E/prompt pasa a la hoja visual
    // del vano (panel translúcido SALIDA), que sigue siendo sólida como
    // puerta cerrada — se camina hasta ella y se presiona E.
    if (door.userData.collideMesh && typeof collidableObjects !== 'undefined' && collidableObjects) {
      var _eci = collidableObjects.indexOf(door.userData.collideMesh);
      if (_eci > -1) collidableObjects.splice(_eci, 1);
      door.userData.collideMesh.userData.noCollide = true;
    }
    var exitPanelMesh = root.userData.exitDoorMesh;
    if (exitPanelMesh) {
      exitPanelMesh.userData.isDoor = true;
      exitPanelMesh.userData.isInteractable = true;
      exitPanelMesh.isInteractable = true;
      exitPanelMesh.userData.portal = true;
      exitPanelMesh.userData.locked = false;
      exitPanelMesh.userData.target = { to: 'gov_office_exit' };
      exitPanelMesh.userData.targetName = 'Plaza';
      exitPanelMesh.userData.doorRoot = door;
      exitPanelMesh.userData.govOfficeExit = true;
      try {
        if (typeof collidableObjects !== 'undefined' && collidableObjects &&
            collidableObjects.indexOf(exitPanelMesh) === -1) {
          _pushCollider(exitPanelMesh);
        }
      } catch (eEp) {}
    }
    try {
      door.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        if (o.userData && o.userData.lookCollider) return;
        o.material.transparent = true;
        o.material.opacity = 0;
        o.material.depthWrite = false;
      });
    } catch (eInv) {}
    try {
      if (typeof roomObjects !== 'undefined' && roomObjects) roomObjects.push(door);
    } catch (eRo) {}
    root.userData.exitDoor = door;
    _pocket.exitDoor = door;
    return door;
  }

  function _bandFromCapital() {
    try {
      var info = global.__lagrietaQuadrantInfo;
      var owner = (info && (info.owner || info.tileOwner)) || null;
      if (!owner) {
        var q = new URLSearchParams(global.location.search);
        owner = q.get('owner') || q.get('tileOwner') || q.get('devFaction');
      }
      if (typeof LaGrietaFactions !== 'undefined' && LaGrietaFactions && LaGrietaFactions.normalize) {
        owner = LaGrietaFactions.normalize(owner) || owner;
      }
      if (owner === 'peronia' || owner === 'red') return 'red';
      if (owner === 'chetoslovakia' || owner === 'chetos' || owner === 'blue') return 'blue';
      if (owner === 'franjaDegrassa' || owner === 'franja' || owner === 'yellow') return 'yellow';
    } catch (e) {}
    return null;
  }

  function isGovOfficePocketActive() {
    return !!_pocket.active;
  }

  function enterGovOfficePocket(opts) {
    opts = opts || {};
    if (_pocket.active) {
      try { console.warn('[office] already in pocket'); } catch (e) {}
      return false;
    }
    if (typeof onlineIsActive === 'function' && onlineIsActive() &&
        typeof ONLINE_CONFIG !== 'undefined' && ONLINE_CONFIG &&
        ONLINE_CONFIG.portalDoorsInCoop === false) {
      try {
        if (typeof lvToast === 'function') lvToast('En coop la oficina está cerrada');
      } catch (eT) {}
      return false;
    }
    if (typeof scene === 'undefined' || !scene || typeof THREE === 'undefined') return false;

    var band = opts.factionBand != null ? opts.factionBand : _bandFromCapital();
    var root = createOfficeInterior({ factionBand: band });
    if (!root) return false;

    root.position.set(
      GOV_OFFICE_POCKET_ORIGIN.x,
      GOV_OFFICE_POCKET_ORIGIN.y,
      GOV_OFFICE_POCKET_ORIGIN.z
    );
    root.name = 'govOfficePocket';
    scene.add(root);
    _addOfficeFloor(root);
    _addWallColliders(root);
    _placeExitPortal(root);
    // Empleados sentados en las tres ventanillas (diálogo de trámites adentro).
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.placeOfficeEmployees) {
        var fk = band === 'red' ? 'peronia' :
          band === 'blue' ? 'chetoslovakia' :
          band === 'yellow' ? 'franjaDegrassa' : null;
        if (fk) LaGrietaDialog.placeOfficeEmployees(fk, root);
      }
    } catch (eEmp) {}

    var pose = null;
    try {
      if (typeof player !== 'undefined' && player && player.container) {
        pose = {
          x: player.container.position.x,
          y: player.container.position.y,
          z: player.container.position.z,
          yaw: (typeof yaw === 'number') ? yaw : (player.container.rotation.y || 0)
        };
        if (typeof getGovCapitalLayout === 'function') {
          var lay = getGovCapitalLayout();
          if (lay && lay.door) {
            pose.x = lay.door.x;
            pose.z = lay.door.z + 3.2;
            pose.yaw = Math.PI;
          }
        }
      }
    } catch (ePose) {}
    _pocket.returnPose = pose;
    _pocket.root = root;
    _pocket.factionBand = band;
    _pocket.active = true;
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL) LEVEL.govOfficePocket = true;
    } catch (eL) {}

    try {
      var sp = root.userData.spawn || OFFICE_SPEC.spawn;
      if (player && player.container) {
        var feetY = 0.05;
        var hh = (typeof player.halfHeight === 'number' && player.halfHeight > 0)
          ? player.halfHeight
          : 0.8;
        player.container.position.set(
          GOV_OFFICE_POCKET_ORIGIN.x + sp.x,
          feetY + hh,
          GOV_OFFICE_POCKET_ORIGIN.z + sp.z
        );
        if (typeof player.velocity !== 'undefined' && player.velocity) {
          player.velocity.y = 0;
          player.velocity.x = 0;
          player.velocity.z = 0;
        }
        try { player.isOnGround = true; } catch (eG) {}
        if (typeof yaw === 'number') yaw = sp.rotY || 0;
        if (typeof pitch === 'number') pitch = 0;
        try {
          if (typeof player.updateColliderBox === 'function') player.updateColliderBox();
        } catch (eBox) {}
      }
    } catch (eTp) {}

    try {
      if (typeof lvToast === 'function') lvToast('Oficina municipal · E en SALIDA para volver');
      console.warn('[office] enter pocket', { band: band, origin: GOV_OFFICE_POCKET_ORIGIN });
    } catch (eLog) {}
    return true;
  }

  function exitGovOfficePocket() {
    if (!_pocket.active) return false;
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.removeOfficeEmployees) {
        LaGrietaDialog.removeOfficeEmployees();
      }
    } catch (eEmpOut) {}
    try {
      if (_pocket.exitDoor) {
        if (_pocket.exitDoor.parent) _pocket.exitDoor.parent.remove(_pocket.exitDoor);
        if (typeof scene !== 'undefined' && scene) scene.remove(_pocket.exitDoor);
        try {
          if (typeof roomObjects !== 'undefined' && roomObjects) {
            var ri = roomObjects.indexOf(_pocket.exitDoor);
            if (ri > -1) roomObjects.splice(ri, 1);
          }
        } catch (eRo) {}
        try {
          if (typeof placedDoors !== 'undefined' && placedDoors) {
            var di = placedDoors.indexOf(_pocket.exitDoor);
            if (di > -1) placedDoors.splice(di, 1);
          }
        } catch (ePd) {}
      }
    } catch (eDoor) {}
    _removeColliders();
    try {
      if (_pocket.root) {
        if (_pocket.root.parent) _pocket.root.parent.remove(_pocket.root);
        if (typeof scene !== 'undefined' && scene) scene.remove(_pocket.root);
      }
    } catch (eRm) {}

    var pose = _pocket.returnPose;
    _pocket.active = false;
    _pocket.root = null;
    _pocket.exitDoor = null;
    _pocket.floor = null;
    _pocket.returnPose = null;
    _pocket.factionBand = null;
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL) LEVEL.govOfficePocket = false;
    } catch (eL2) {}

    try {
      if (pose && typeof player !== 'undefined' && player && player.container) {
        player.container.position.set(pose.x, pose.y || 0, pose.z);
        if (typeof yaw === 'number') yaw = pose.yaw || 0;
        if (typeof pitch === 'number') pitch = 0;
      }
    } catch (eRest) {}

    try {
      if (typeof lvToast === 'function') lvToast('Plaza · municipio');
      console.warn('[office] exit pocket');
    } catch (eLog2) {}
    return true;
  }

  function attachOfficeReadables(root) {
    if (!root) return;
    if (typeof LaGrietaDialog === 'undefined' || !LaGrietaDialog) return;
    var n = 0;
    try {
      root.traverse(function (o) {
        if (!o || !o.isObject3D) return;
        var txt = o.userData && o.userData.txt;
        if (!txt || !txt.length) return;
        var lines = txt.map(function (s) {
          return (s && s[0] === '#') ? s.slice(1) : s;
        });
        o.userData.readLines = lines;
        var dynKinds = {
          notice_board: 1, newspaper_open: 1,
          directory_sign: 1, number_display: 1
        };
        var dynKind = dynKinds[o.userData.id] ? o.userData.id : null;
        var sid = dynKind
          ? 'office_dyn.' + dynKind
          : 'office_read.' + (o.userData.id || o.name || 'prop') + '.' + (n++);
        if (!dynKind && typeof LaGrietaDialog.register === 'function') {
          LaGrietaDialog.register(sid, {
            mask: 'lectura',
            title: (o.userData && o.userData.label) || 'Lectura',
            start: 'start',
            steps: {
              start: {
                message: lines,
                options: [{ label: '[cerrar]', next: null }]
              }
            }
          });
        }
        if (typeof LaGrietaDialog.attachPropMesh === 'function') {
          LaGrietaDialog.attachPropMesh(o, {
            dialogId: sid,
            prompt: '[E] Leer',
            mask: 'lectura'
          });
        } else {
          o.userData.isDialogProp = true;
        }
      });
    } catch (eAtt) {}
  }

  var _createInteriorBase = createOfficeInterior;
  createOfficeInterior = function (opts) {
    var root = _createInteriorBase(opts);
    try { attachOfficeReadables(root); } catch (e) {}
    return root;
  };

  global.GOV_OFFICE_POCKET_ORIGIN = GOV_OFFICE_POCKET_ORIGIN;
  global.OFFICE_PROP_CATALOG = PROP_CATALOG;
  global.OFFICE_LAYOUT_SPEC = OFFICE_SPEC;
  global.createOfficeProp = createOfficeProp;
  global.createOfficeInterior = createOfficeInterior;
  global.enterGovOfficePocket = enterGovOfficePocket;
  global.exitGovOfficePocket = exitGovOfficePocket;
  global.isGovOfficePocketActive = isGovOfficePocketActive;

  try {
    console.info('[office] building ready · props=', PROP_CATALOG.length,
      'layout=', OFFICE_LAYOUT_PROPS.length);
  } catch (eInfo) {}
})(typeof window !== 'undefined' ? window : this);

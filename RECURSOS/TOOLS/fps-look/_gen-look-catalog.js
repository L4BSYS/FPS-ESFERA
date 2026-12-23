const fs = require('fs');
const path = require('path');
const dir = __dirname;
// Runtime catalog lives in the FPS js folder; raw inputs stay next to this tool.
const outDir = path.resolve(dir, '../../../public/games/FPS/js/assets');
const raw = require(path.join(dir, 'look-gemini-raw.json'));
const mapFile = require(path.join(dir, 'look-gemini-map.json'));
const map = mapFile.map || mapFile;
const props = raw.props || raw;

// lod:false = siempre near (sin billboard far). Structs de colisión / cross fijo.
// Placeables interactivos (mesa/cofre/tótem/…) ahora tienen LOD far billboard.
const noLod = new Set([
  'stairs', 'door', 'cube', 'wall', 'platform', 'pixel_tree',
  'decor:tree', 'block:cube'
]);

function normalizePalette(pal) {
  if (!pal) return {};
  const out = {};
  for (const k of Object.keys(pal)) {
    const v = pal[k];
    if (typeof v === 'number') out[k] = { fallback: v >>> 0 };
    else if (typeof v === 'string' && v[0] === '#') out[k] = { fallback: parseInt(v.slice(1), 16) };
    else out[k] = v;
  }
  return out;
}

const LOOK = {};
for (const p of props) {
  const lookId = map[p.id] || p.id;
  const mode = p.renderMode || (p.layers ? 'layers25d' : (p.grid ? 'cross2d' : 'layers25d'));
  const entry = {
    id: lookId,
    identityId: lookId,
    geminiId: p.id,
    mode: mode === 'cross2d' ? 'cross2d' : (p.layers ? 'layers25d' : mode),
    renderMode: p.renderMode || mode,
    lod: !noLod.has(p.id) && !noLod.has(lookId),
    pixelSize: p.pixelSize,
    size: p.size,
    baseY: p.baseY,
    collide: p.collide !== false,
    collideRadius: p.collideRadius,
    palette: normalizePalette(p.palette)
  };
  if (p.layers) entry.layers = p.layers;
  if (p.grid) entry.grid = p.grid;
  if (p.view2d) {
    entry.view2d = Object.assign({}, p.view2d, {
      palette: normalizePalette(p.view2d.palette || p.palette)
    });
  }
  if (p.textures) entry.textures = p.textures;
  if (p.texture) {
    entry.textures = entry.textures || {};
    if (!entry.textures.default) entry.textures.default = p.texture;
    entry.texture = p.texture;
  }
  if (p.crystal) entry.crystal = p.crystal;
  if (p.padlock) entry.padlock = p.padlock;
  if (p.pointLight) entry.pointLight = p.pointLight;
  if (p.floatSpin) entry.floatSpin = true;
  if (p.w != null) entry.w = p.w;
  if (p.h != null) entry.h = p.h;
  if (p.d != null) entry.d = p.d;
  if (p.layers && (p.renderMode === 'layers25d' || !p.renderMode)) entry.mode = 'layers25d';
  if (p.renderMode === 'cross2d') entry.mode = 'cross2d';
  LOOK[lookId] = entry;
}

const header =
  '// AUTO-GENERATED from look-gemini-raw.json — do not edit by hand.\n' +
  '// LOAD after 00-look.js (merges into global.LOOK).\n';
const body =
  '(function (global) {\n' +
  "  'use strict';\n" +
  '  var LOOK = global.LOOK || (global.LOOK = {});\n' +
  '  var DATA = ' + JSON.stringify(LOOK) + ';\n' +
  '  Object.keys(DATA).forEach(function (k) {\n' +
  '    LOOK[k] = DATA[k];\n' +
  '  });\n' +
  "  try { console.info('[LOOK] catalog merged', Object.keys(DATA).length); } catch (e) {}\n" +
  "})(typeof window !== 'undefined' ? window : this);\n";

const outFile = path.join(outDir, '00-look-catalog.js');
fs.writeFileSync(outFile, header + body);
console.log('wrote', Object.keys(LOOK).length, 'entries', fs.statSync(outFile).size, 'bytes', '→', outFile);
console.log(Object.keys(LOOK).join(', '));

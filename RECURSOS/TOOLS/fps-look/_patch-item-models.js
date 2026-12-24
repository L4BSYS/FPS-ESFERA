const fs = require('fs');
const path = require('path');
const file = path.resolve(__dirname, '../../../public/games/FPS/js/engine/worlddata.js');
let s = fs.readFileSync(file, 'utf8');

if (!s.includes('function itemModelFromLook')) {
  const helper = `function itemModelFromLook(id, legacyFn) {
  try {
    if (typeof createModelFromLook === 'function') {
      var m = createModelFromLook(id);
      if (m) {
        if (id === 'pistol' && !m.getObjectByName('muzzlePoint')) {
          var mz = new THREE.Object3D();
          mz.name = 'muzzlePoint';
          mz.position.set(0, 0.05, -0.45);
          m.add(mz);
        }
        if (id === 'torch' && typeof THREE !== 'undefined') {
          try {
            var pl = new THREE.PointLight(0xff9933, 0.85, 6);
            pl.position.set(0, 0.35, 0);
            m.add(pl);
          } catch (eL) {}
        }
        return m;
      }
    }
  } catch (e) {}
  return typeof legacyFn === 'function' ? legacyFn() : null;
}

`;
  s = s.replace('const ITEM_DEFINITIONS = {', helper + 'const ITEM_DEFINITIONS = {');
}

const ids = [
  'pistol', 'hammer', 'axe', 'pickaxe', 'torch', 'food', 'toxin', 'bandage',
  'branch', 'pebble', 'scrap'
];
// pistol_ammo / golden_key / bandage use different object keys

function wrapCreateModel(src, lookId) {
  // Replace first "createModel: () => {" after lookId occurrence once — careful.
  // Simpler: for each item block, if createModel not already itemModelFromLook, wrap.
  return src;
}

// Direct replacements for known createModel arrow starts — wrap body by changing to itemModelFromLook
const pairs = [
  { key: "pistol:", look: 'pistol' },
  { key: "hammer:", look: 'hammer' },
  { key: "axe:", look: 'axe' },
  { key: "pickaxe:", look: 'pickaxe' },
  { key: "id: 'torch'", look: 'torch' },
  { key: "id: 'food'", look: 'food' },
  { key: "id: 'toxin'", look: 'toxin' },
  { key: "id: 'bandage'", look: 'bandage' },
  { key: "id: 'pistol_ammo'", look: 'pistolAmmo' },
  { key: "id: 'golden_key'", look: 'key_golden' },
  { key: "id: 'branch'", look: 'branch' },
  { key: "id: 'pebble'", look: 'pebble' },
  { key: "id: 'scrap'", look: 'scrap' }
];

for (const p of pairs) {
  const idx = s.indexOf(p.key);
  if (idx < 0) {
    console.warn('missing key', p.key);
    continue;
  }
  const cm = s.indexOf('createModel:', idx);
  if (cm < 0 || cm > idx + 800) {
    console.warn('no createModel near', p.key);
    continue;
  }
  if (s.slice(cm, cm + 80).includes('itemModelFromLook')) {
    console.log('already wrapped', p.look);
    continue;
  }
  // Find matching createModel: () => { ... },
  const start = s.indexOf('{', cm);
  if (start < 0) continue;
  let depth = 0;
  let end = -1;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) {
    console.warn('unbalanced', p.look);
    continue;
  }
  const legacyBody = s.slice(start, end + 1);
  const wrapped =
    'createModel: () => itemModelFromLook(\'' + p.look + '\', () => ' + legacyBody + ')';
  // replace "createModel: () => { ... }" — include from createModel to end
  const from = cm;
  // include trailing comma if present
  let to = end + 1;
  s = s.slice(0, from) + wrapped + s.slice(to);
  console.log('wrapped', p.look);
}

fs.writeFileSync(file, s);
console.log('done');

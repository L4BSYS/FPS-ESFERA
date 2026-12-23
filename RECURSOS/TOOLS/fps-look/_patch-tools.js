const fs = require('fs');
const path = require('path');
const file = path.resolve(__dirname, '../../../public/games/FPS/js/engine/worlddata.js');
let s = fs.readFileSync(file, 'utf8');

function wrapLook(look) {
  // Find createModel after `id: 'look'` or `look: {` item block — use unique string
  const needle = "id: '" + (look === 'pickaxe' ? 'pickaxe' : look) + "'";
  // For hammer/axe/pickaxe the id line is inside the item
  let searchFrom = 0;
  // Prefer ITEM block: after ITEM_DEFINITIONS
  const base = s.indexOf('const ITEM_DEFINITIONS');
  searchFrom = base > 0 ? base : 0;
  let idxId = s.indexOf(needle, searchFrom);
  // hammer id line
  if (look === 'hammer') idxId = s.indexOf("id: 'hammer'", searchFrom);
  if (look === 'axe') idxId = s.indexOf("id: 'axe'", searchFrom);
  if (look === 'pickaxe') idxId = s.indexOf("id: 'pickaxe'", searchFrom);
  if (idxId < 0) {
    console.warn('id not found', look);
    return;
  }
  const cm = s.indexOf('createModel:', idxId);
  if (cm < 0) {
    console.warn('createModel not found', look);
    return;
  }
  if (s.slice(cm, cm + 80).includes('itemModelFromLook')) {
    console.log('already', look);
    return;
  }
  const start = s.indexOf('{', cm);
  let depth = 0;
  let end = -1;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = s.slice(start, end + 1);
  const wrapped = "createModel: () => itemModelFromLook('" + look + "', () => " + body + ')';
  s = s.slice(0, cm) + wrapped + s.slice(end + 1);
  console.log('wrapped', look);
}

['hammer', 'axe', 'pickaxe'].forEach(wrapLook);
fs.writeFileSync(file, s);
console.log('syntax check next');

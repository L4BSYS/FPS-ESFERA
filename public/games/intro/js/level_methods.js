function replaceLevelSpriteXY(x, y, item) {
    line_nr = y / size.tile.target.h - line_offset_y
    replaceLevelSprite(x / size.tile.target.w, line_nr, item)
}

function replaceLevelSprite(pos, line, item) {
    current_level.level[line] = current_level.level[line].replaceAt(pos, item);
}

function getLevelSpriteXY(x, y) {
    line_nr = y / size.tile.target.h - line_offset_y;
    return getLevelSprite(x / size.tile.target.w, line_nr);
}

function getLevelSprite(pos, line) {
    return current_level.level[line].charAt(pos);
}

function getIndicesOf(searchStr, str) {
    var startIndex = 0, searchStrLen = searchStr.length;
    var index, indices = [];
    while ((index = str.indexOf(searchStr, startIndex)) > -1) {
        indices.push(index);
        startIndex = index + searchStrLen;
    }
    return indices;
}

function getLevelSpritePositions(type) {
    var positions = []
    current_level.level.forEach(function (linecontent, pos_y) {
            getIndicesOf(type, linecontent).forEach(function (pos_x) {
                    positions.push({x:pos_x, y:pos_y})
                }
            )
        }
    )
    return positions
}

function getLastLevelSpritePosition(type, x) {
    var pos
    positions = getLevelSpritePositions(type)
    positions.sort(function (a, b) {
        return a.x - b.x
    });
    positions.forEach(function (position) {
        if (!pos || (pos.x < position.x && position.x * size.tile.target.w <= x)) {
            pos = position
        }
    })
    return pos
}

var blocks = {};
// sin usar  Y  - _ $ ¢ % & ¶ ¡ «
blocks['#'] = {sx:5, sy:0, collide:true, solid:true};
blocks['+'] = {sx:4, sy:2, collide:true, solid:true};
blocks['n'] = {sx:10, sy:1, collide:true, solid:true};
blocks['x'] = {sx:12, sy:9, collide:true, solid:true};
blocks['d'] = {sx:12, sy:10, collide:true, solid:true};
blocks['H'] = {sx:2, sy:2, collide:true, solid:true};
blocks['k'] = {sx:6, sy:0, collide:true, solid:true};
blocks['q'] = {sx:0, sy:2, collide:true, solid:true};
blocks['w'] = {sx:1, sy:2, collide:true, solid:true};
blocks['a'] = {sx:0, sy:3, collide:true, solid:true};
blocks['s'] = {sx:1, sy:3, collide:true, solid:true};

blocks['r'] = {sx:4, sy:4, collide:true, solid:true};
blocks['u'] = {sx:4, sy:5, collide:true, solid:true};
blocks['i'] = {sx:5, sy:4, collide:true, solid:true};
blocks['I'] = {sx:5, sy:5, collide:true, solid:true};
blocks['P'] = {sx:6, sy:4, collide:true, solid:true};
blocks['S'] = {sx:6, sy:5, collide:true, solid:true};

blocks['ö'] = {sx:6, sy:9, collide:true, solid:true};
blocks['¡'] = {sx:7, sy:9, collide:true, solid:true};
blocks['ä'] = {sx:6, sy:10, collide:true, solid:true};
blocks['¶'] = {sx:7, sy:10, collide:true, solid:true};

blocks['¢'] = {sx:3, sy:6, collide:true, solid:true};
blocks['$'] = {sx:4, sy:6, collide:true, solid:true};
blocks['-'] = {sx:5, sy:6, collide:true, solid:true};
blocks['_'] = {sx:4, sy:8, collide:true, solid:true};
blocks['«'] = {sx:5, sy:8, collide:true, solid:true};
blocks['≤'] = {sx:6, sy:8, collide:true, solid:true};


blocks['z'] = {sx:9, sy:9, collide:true, solid:true};
blocks['8'] = {sx:0, sy:6, collide:true, solid:true};
blocks['7'] = {sx:0, sy:0, collide:true, solid:true};
blocks['9'] = {sx:5, sy:2, collide:true, solid:true};
blocks['G'] = {sx:12, sy:3, collide:true, type:'extra_life' };
blocks['c'] = {sx:8, sy:9, collide:true, type:'coin' };
blocks['L'] = {sx:8, sy:10, collide:true, type:'coin' };
blocks['e'] = {sx:10, sy:9, collide:true, type:'coin' };
blocks['m'] = {sx:11, sy:9, collide:true, type:'coin' };
blocks['µ'] = {sx:7, sy:3, collide:true, solid:true, type:'hidden_block'};
blocks['y'] = {sx:3, sy:2, type:'respawn'};
blocks['~'] = {sx:9, sy:0, collide:true, type:'trampoline'};
blocks['ß'] = {sx:1, sy:11, collide:true, solid:true};
blocks['?'] = {sx:0, sy:11, collide:true, solid:true, type:'block_coin'};
blocks['B'] = {sx:1, sy:6, collide:true, type:'exit'};
blocks['h'] = {sx:10, sy:10, collide:true, deadly:true};
blocks['@'] = {sx:9, sy:2, collide:true, deadly:true};
blocks['Ä'] = {sx:10, sy:2, collide:true, deadly:true};
blocks['Ö'] = {sx:11, sy:2, collide:true, deadly:true};
blocks['Q'] = {sx:0, sy:12, deadly:true, solid:true, type:'enemy', speed_x:8, initial: {sx:0, sy:12}, walking: {sx:1, sy:12}, dead: {sx:2, sy:12}};
blocks['o'] = {sx:3, sy:12, deadly:true, solid:true, type:'enemy', speed_x:6, initial: {sx:3, sy:12}, walking: {sx:4, sy:12}, dead: {sx:5, sy:12}};
blocks['p'] = {sx:6, sy:12, deadly:true, solid:true, type:'enemy', speed_x:4, initial: {sx:6, sy:12}, walking: {sx:7, sy:12}, dead: {sx:8, sy:12}};
blocks['/'] = {sx:0, sy:1};
blocks['^'] = {sx:1, sy:0};
blocks['ü'] = {sx:1, sy:1};
blocks['g'] = {sx:4, sy:1};
blocks['K'] = {sx:3, sy:1};
blocks['`'] = {sx:2, sy:1};
blocks['{'] = {sx:2, sy:0};
blocks['='] = {sx:3, sy:0};
blocks['}'] = {sx:4, sy:0};
blocks['1'] = {sx:0, sy:9};
blocks['2'] = {sx:1, sy:9};
blocks['3'] = {sx:2, sy:9};
blocks['4'] = {sx:0, sy:10};
blocks['5'] = {sx:1, sy:10};
blocks['6'] = {sx:2, sy:10};
blocks['b'] = {sx:13, sy:4};
blocks['\''] = {sx:2, sy:3};
blocks['°'] = {sx:3, sy:8};
blocks['R'] = {sx:3, sy:3};
blocks['|'] = {sx:3, sy:4};
blocks['*'] = {sx:1, sy:4};

blocks['N'] = {sx:10, sy:1};
blocks['M'] = {sx:8, sy:7};
blocks['F'] = {sx:8, sy:8};
blocks['V'] = {sx:9, sy:8};
blocks['v'] = {sx:10, sy:8};
blocks['E'] = {sx:9, sy:7};
blocks['t'] = {sx:9, sy:6};

blocks['W'] = {sx:0, sy:4};
blocks['U'] = {sx:2, sy:6};
blocks['O'] = {sx:1, sy:5};
blocks['X'] = {sx:2, sy:4};
blocks['l'] = {sx:0, sy:5};
blocks['j'] = {sx:2, sy:5};

blocks['('] = {sx:11, sy:0};
blocks[')'] = {sx:12, sy:0};
blocks['['] = {sx:11, sy:1};
blocks[']'] = {sx:12, sy:1};
blocks['J'] = {sx:2, sy:5};
blocks['Z'] = {sx:9, sy:10};
blocks['f'] = {sx:12, sy:2};
blocks['!'] = {sx:9, sy:5};
blocks['§'] = {sx:9, sy:4};
blocks[':'] = {sx:9, sy:3};
blocks['A'] = {sx:7, sy:0};
blocks['Ü'] = {sx:8, sy:1};
blocks['T'] = {sx:7, sy:5};
blocks['C'] = {sx:8, sy:5};

function getLevelObject(character) {
    var object = blocks[character];
    return object
}

function prerenderLevelObjects() {
    for (char in blocks) {
        var block = blocks[char]
        var canvas = document.createElement('canvas')
        canvas.width = size.tile.target.w
        canvas.height = size.tile.target.h
        canvas.getContext("2d").drawImage(
            spriteMap,
            block.sx * (size.tile.source.w + 1) + 0.5,
            block.sy * (size.tile.source.h + 1) + 0.5,
            size.tile.source.w - 0.8,
            size.tile.source.h - 0.8,
            0,
            0,
            size.tile.target.w,
            size.tile.target.h);
        block.sprite = new Image();
        try {
            block.sprite.src = canvas.toDataURL("image/png");
        }
        catch (err) {
            // image loading fails locally in chromium
        }
    }
}

function cloneBlock(obj) {
    var clone = Object.assign({}, obj);

    // Ensure that specific properties are not shared by reference
    if (obj.initial) {
        clone.initial = Object.assign({}, obj.initial);
    }
    if (obj.walking) {
        clone.walking = Object.assign({}, obj.walking);
    }
    if (obj.dead) {
        clone.dead = Object.assign({}, obj.dead);
    }

    return clone;
}
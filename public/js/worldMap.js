// worldMap.js
//
// Núcleo compartido del atlas de Argenlandia: grilla, sectores 4x4,
// tiles de control, lugares canónicos, paleta de facciones y estado
// territorial.
//
// Un sector es la unidad que se juega en el FPS. Cada sector se divide en
// 4x4 tiles: cada tile es una celda fina del mapa y la unidad real de
// control. Un documento `quadrants/{id}` guarda los 16 tiles, así que subir
// la resolución no multiplica documentos ni lecturas.
//
// No toca el DOM. Lo usa el mapa (public/mapa/index.html) y el host del FPS.
//
// Depende de public/js/factions.js, que debe cargarse antes.
// El mapa dibuja la grilla fina por su cuenta; acá viven las coordenadas y
// las reglas para que todos los sistemas hablen del mismo sector.

(function (global) {
    'use strict';

    var VERSION = 4;

    // ------------------------------------------------------------
    //  1) Geometría base
    // ------------------------------------------------------------

    // Valores históricos del mapa: celda de 0.2° lat, longitud corregida
    // por el coseno de 38° para que Argentina no se vea estirada.
    var CELL = 0.2;
    var LON0 = -74;
    var LAT0 = -21;
    var DLON = CELL / Math.cos(38 * Math.PI / 180);
    var COLS = Math.ceil(21 / DLON);
    var ROWS = Math.ceil(34.2 / CELL);

    // Un sector es un bloque de 4x4 celdas. Son 21x43 = 903 sectores sobre
    // Argenlandia. El FPS entra a un sector y el control real vive en sus
    // 4x4 = 16 tiles (una celda fina cada uno).
    var QUADRANT_SIZE = 4;
    var TILE_SIZE = 1;
    var TILES_PER_SIDE = Math.floor(QUADRANT_SIZE / TILE_SIZE);
    var TILES = TILES_PER_SIDE * TILES_PER_SIDE;
    var QCOLS = Math.ceil(COLS / QUADRANT_SIZE);
    var QROWS = Math.ceil(ROWS / QUADRANT_SIZE);

    var DEG = Math.PI / 180;
    var COS_REF = Math.cos(38 * DEG);

    function rowOf(lat) {
        return Math.floor((LAT0 - lat) / CELL);
    }

    function colOf(lon) {
        return Math.floor((lon - LON0) / DLON);
    }

    function cellCenterLatLon(col, row) {
        return {
            lat: LAT0 - (row + 0.5) * CELL,
            lon: LON0 + (col + 0.5) * DLON
        };
    }

    function inGrid(col, row, cols, rows) {
        return col >= 0 && row >= 0 && col < (cols || COLS) && row < (rows || ROWS);
    }

    // ------------------------------------------------------------
    //  2) Cuadrantes
    // ------------------------------------------------------------

    // Formato estable y sin ambigüedad: qc<col>r<row>, por ejemplo qc3r12.
    function quadrantId(qc, qr) {
        return 'qc' + qc + 'r' + qr;
    }

    function parseQuadrantId(id) {
        if (!id || typeof id !== 'string') return null;
        var m = /^qc(\d+)r(\d+)$/.exec(id.trim());
        if (!m) return null;
        return { id: 'qc' + Number(m[1]) + 'r' + Number(m[2]), qc: Number(m[1]), qr: Number(m[2]) };
    }

    // c1 y r1 son EXCLUSIVOS: el cuadrante cubre [c0, c1) x [r0, r1).
    function quadrantForCell(col, row, cols, rows) {
        var maxCols = cols || COLS;
        var maxRows = rows || ROWS;
        if (!inGrid(col, row, maxCols, maxRows)) return null;
        var qc = Math.floor(col / QUADRANT_SIZE);
        var qr = Math.floor(row / QUADRANT_SIZE);
        var c0 = qc * QUADRANT_SIZE;
        var r0 = qr * QUADRANT_SIZE;
        var c1 = Math.min(maxCols, c0 + QUADRANT_SIZE);
        var r1 = Math.min(maxRows, r0 + QUADRANT_SIZE);
        return {
            id: quadrantId(qc, qr),
            qc: qc,
            qr: qr,
            c0: c0,
            r0: r0,
            c1: c1,
            r1: r1,
            width: c1 - c0,
            height: r1 - r0
        };
    }

    function quadrantForLatLon(lat, lon, cols, rows) {
        if (typeof lat !== 'number' || typeof lon !== 'number') return null;
        return quadrantForCell(colOf(lon), rowOf(lat), cols, rows);
    }

    // Los lugares del mapa resuelven su celda antes de llegar acá.
    function quadrantForPlace(place) {
        if (!place) return null;
        if (typeof place.col === 'number' && typeof place.row === 'number') {
            return quadrantForCell(place.col, place.row);
        }
        return null;
    }

    function quadrantCenterCell(quadrant) {
        if (!quadrant) return null;
        return {
            col: (quadrant.c0 + quadrant.c1 - 1) / 2,
            row: (quadrant.r0 + quadrant.r1 - 1) / 2
        };
    }

    function quadrantCenterLatLon(quadrant) {
        var center = quadrantCenterCell(quadrant);
        if (!center) return null;
        return cellCenterLatLon(center.col, center.row);
    }

    // Vecinos cardinales de un sector. Devuelve null cuando el vecino
    // cae fuera de la grilla.
    function neighborQuadrants(id) {
        var parsed = parseQuadrantId(id);
        if (!parsed) return null;
        var qcols = QCOLS;
        var qrows = QROWS;
        function at(qc, qr) {
            if (qc < 0 || qr < 0 || qc >= qcols || qr >= qrows) return null;
            return quadrantId(qc, qr);
        }
        return {
            north: at(parsed.qc, parsed.qr - 1),
            south: at(parsed.qc, parsed.qr + 1),
            west: at(parsed.qc - 1, parsed.qr),
            east: at(parsed.qc + 1, parsed.qr)
        };
    }

    // Vecinos jugables: además de estar en la grilla, deben tener tierra
    // dentro de la silueta de Argenlandia. Las puertas y enlaces usan esta
    // versión para no ofrecer acceso a mar abierto.
    function neighborQuadrantsInPerimeter(id) {
        var nb = neighborQuadrants(id);
        if (!nb) return null;
        var out = {};
        ['north', 'south', 'west', 'east'].forEach(function (side) {
            out[side] = nb[side] && quadrantInPerimeter(nb[side]) ? nb[side] : null;
        });
        return out;
    }

    // ------------------------------------------------------------
    //  2b) Tiles de control (16 por sector)
    // ------------------------------------------------------------

    // Índice local estable 0..15, fila por fila dentro del sector.
    function tileIndexForCell(col, row) {
        var quadrant = quadrantForCell(col, row);
        if (!quadrant) return null;
        var tc = col - quadrant.qc * QUADRANT_SIZE;
        var tr = row - quadrant.qr * QUADRANT_SIZE;
        if (tc < 0 || tr < 0 || tc >= TILES_PER_SIDE || tr >= TILES_PER_SIDE) return null;
        return tr * TILES_PER_SIDE + tc;
    }

    function tileForCell(col, row) {
        var quadrant = quadrantForCell(col, row);
        var index = tileIndexForCell(col, row);
        if (!quadrant || index == null) return null;
        return {
            index: index,
            tc: index % TILES_PER_SIDE,
            tr: Math.floor(index / TILES_PER_SIDE),
            col: col,
            row: row,
            quadrantId: quadrant.id
        };
    }

    // Al cruzar una puerta, el tile de entrada del sector vecino mantiene la
    // coordenada del eje de viaje y se pega al borde opuesto.
    function tileIndexForSide(index, side) {
        if (index == null || invalidTileIndex(index)) return null;
        var tc = index % TILES_PER_SIDE;
        var tr = Math.floor(index / TILES_PER_SIDE);
        if (side === 'east') tc = 0;
        else if (side === 'west') tc = TILES_PER_SIDE - 1;
        else if (side === 'north') tr = TILES_PER_SIDE - 1;
        else if (side === 'south') tr = 0;
        else return index;
        return tr * TILES_PER_SIDE + tc;
    }

    function invalidTileIndex(index) {
        var value = Number(index);
        return !isFinite(value) || value < 0 || value >= TILES || Math.floor(value) !== value;
    }

    // ------------------------------------------------------------
    //  2c) Perímetro de Argenlandia y capitales
    // ------------------------------------------------------------

    // Cada tile es una celda fina de la grilla del mapa. Sólo la tierra
    // dentro de la silueta es jugable/conquistable.
    function cellIsLand(col, row) {
        if (!inGrid(col, row)) return false;
        var terrain = getTerrain();
        return !!(terrain && terrain.LAND && terrain.LAND[row * COLS + col]);
    }

    function tileCellCoords(quadrantIdValue, tileIndex) {
        var parsed = parseQuadrantId(quadrantIdValue);
        if (!parsed || invalidTileIndex(tileIndex)) return null;
        var idx = Number(tileIndex);
        var tc = idx % TILES_PER_SIDE;
        var tr = Math.floor(idx / TILES_PER_SIDE);
        var col = parsed.qc * QUADRANT_SIZE + tc;
        var row = parsed.qr * QUADRANT_SIZE + tr;
        if (!inGrid(col, row)) return null;
        return { col: col, row: row, index: idx, quadrantId: parsed.id };
    }

    function tileInPerimeter(quadrantIdValue, tileIndex) {
        var coords = tileCellCoords(quadrantIdValue, tileIndex);
        return coords ? cellIsLand(coords.col, coords.row) : false;
    }

    function tileIndicesInPerimeter(quadrantIdValue) {
        var parsed = parseQuadrantId(quadrantIdValue);
        if (!parsed) return [];
        var out = [];
        for (var i = 0; i < TILES; i++) {
            if (tileInPerimeter(parsed.id, i)) out.push(i);
        }
        return out;
    }

    function quadrantInPerimeter(quadrantIdValue) {
        var parsed = parseQuadrantId(quadrantIdValue);
        if (!parsed || parsed.qc < 0 || parsed.qr < 0 || parsed.qc >= QCOLS || parsed.qr >= QROWS) {
            return false;
        }
        var c0 = parsed.qc * QUADRANT_SIZE;
        var r0 = parsed.qr * QUADRANT_SIZE;
        var c1 = Math.min(COLS, c0 + QUADRANT_SIZE);
        var r1 = Math.min(ROWS, r0 + QUADRANT_SIZE);
        for (var r = r0; r < r1; r++) {
            for (var c = c0; c < c1; c++) {
                if (cellIsLand(c, r)) return true;
            }
        }
        return false;
    }

    function firstTileInPerimeter(quadrantIdValue) {
        var parsed = parseQuadrantId(quadrantIdValue);
        if (!parsed) return null;
        for (var i = 0; i < TILES; i++) {
            if (tileInPerimeter(parsed.id, i)) return i;
        }
        return null;
    }

    function capitalEntries() {
        var caps = registry && registry.FACTION_CAPITALS ? registry.FACTION_CAPITALS : null;
        if (!caps) return [];
        var out = [];
        Object.keys(caps).forEach(function (key) {
            var cap = caps[key];
            if (!cap || !cap.quadrant) return;
            var parsed = parseQuadrantId(cap.quadrant);
            if (!parsed) return;
            out.push({
                faction: normalizeFaction(key) || key,
                place: cap.place || null,
                name: cap.name || cap.place || key,
                quadrant: parsed.id,
                tile: cap.tile != null ? Number(cap.tile) : null,
                region: cap.region != null ? Number(cap.region) : null
            });
        });
        return out;
    }

    function capitalForQuadrant(quadrantIdValue) {
        var parsed = parseQuadrantId(quadrantIdValue);
        if (!parsed) return null;
        var list = capitalEntries();
        for (var i = 0; i < list.length; i++) {
            if (list[i].quadrant === parsed.id) return list[i];
        }
        return null;
    }

    function capitalOwnerForQuadrant(quadrantIdValue) {
        var cap = capitalForQuadrant(quadrantIdValue);
        return cap ? cap.faction : null;
    }

    function capitalFactionForPlace(placeId) {
        if (!placeId) return null;
        var id = String(placeId).trim();
        var list = capitalEntries();
        for (var i = 0; i < list.length; i++) {
            if (list[i].place === id) return list[i].faction;
        }
        return null;
    }

    function capitalTiles(factionKey) {
        var owner = normalizeFaction(factionKey);
        var tiles = emptyTiles();
        if (!owner) return tiles;
        for (var i = 0; i < TILES; i++) tiles[i] = { f: owner, p: 0 };
        return tiles;
    }

    function emptyTiles() {
        var tiles = new Array(TILES);
        for (var i = 0; i < TILES; i++) tiles[i] = null;
        return tiles;
    }

    // Acepta array u objeto {0:{...}} y devuelve siempre 16 entradas.
    // Cada tile guarda dueño (`f`) y puntos de defensa del dueño (`p`).
    function normalizeTiles(raw) {
        if (!raw) return null;
        var source = raw;
        if (!Array.isArray(source)) {
            if (typeof source !== 'object') return null;
            source = [];
            for (var i = 0; i < TILES; i++) source.push(raw[i] || raw[String(i)] || null);
        }
        var tiles = new Array(TILES);
        for (var t = 0; t < TILES; t++) {
            var entry = source[t];
            if (!entry) { tiles[t] = null; continue; }
            var owner = normalizeFaction(entry.f || entry.faction);
            var points = entry.p != null ? entry.p : entry.points;
            tiles[t] = owner ? {
                f: owner,
                p: Math.max(0, Math.round(Number(points) || 0))
            } : null;
        }
        return tiles;
    }

    // Control macro derivado de los tiles: mayoría estricta (> 8) para
    // considerar el sector controlado. Si no hay mayoría, el sector es
    // neutral pero conserva su facción dominante para pintar la ficha.
    function macroFromTiles(tiles) {
        var counts = Object.create(null);
        var points = Object.create(null);
        var factions = [];
        for (var i = 0; i < TILES; i++) {
            var tile = tiles && tiles[i];
            if (!tile || !tile.f) continue;
            if (counts[tile.f] == null) {
                counts[tile.f] = 0;
                points[tile.f] = 0;
                factions.push(tile.f);
            }
            counts[tile.f]++;
            points[tile.f] += tile.p || 0;
        }
        factions.sort(function (a, b) {
            return (counts[b] - counts[a]) || (points[b] - points[a]);
        });
        var dominant = factions.length ? factions[0] : null;
        var leaderCount = dominant ? counts[dominant] : 0;
        var faction = leaderCount > TILES / 2 ? dominant : null;
        return {
            faction: faction,
            dominant: dominant,
            points: dominant ? points[dominant] : 0,
            contested: factions.length > 0 && (factions.length > 1 || !faction),
            tileCounts: counts
        };
    }

    // Siembra los 16 tiles con el dueño macro actual. Se usa al migrar un
    // documento viejo que sólo tenía `control.faction`.
    function seedTiles(control) {
        var tiles = emptyTiles();
        var owner = control && normalizeFaction(control.faction);
        if (owner) {
            for (var i = 0; i < TILES; i++) tiles[i] = { f: owner, p: 0 };
        }
        return tiles;
    }

    // Recorre la matriz fina de regiones y arma el catálogo de cuadrantes.
    // geo: { COLS, ROWS, REG, LAND, places }
    function buildQuadrants(geo) {
        geo = geo || {};
        var cols = geo.COLS || COLS;
        var rows = geo.ROWS || ROWS;
        var REG = geo.REG || null;
        var LAND = geo.LAND || null;
        var places = geo.places || [];
        var qcols = Math.ceil(cols / QUADRANT_SIZE);
        var qrows = Math.ceil(rows / QUADRANT_SIZE);
        var list = [];
        var byId = Object.create(null);
        var placeIds = Object.create(null);

        for (var i = 0; i < places.length; i++) {
            var placeQuadrant = quadrantForPlace(places[i]);
            if (placeQuadrant) {
                placeIds[placeQuadrant.id] = placeIds[placeQuadrant.id] || [];
                placeIds[placeQuadrant.id].push(places[i].id);
            }
        }

        for (var qr = 0; qr < qrows; qr++) {
            for (var qc = 0; qc < qcols; qc++) {
                var c0 = qc * QUADRANT_SIZE;
                var r0 = qr * QUADRANT_SIZE;
                var c1 = Math.min(cols, c0 + QUADRANT_SIZE);
                var r1 = Math.min(rows, r0 + QUADRANT_SIZE);
                var total = (c1 - c0) * (r1 - r0);
                var landCells = 0;
                var regionCells = { 1: 0, 2: 0, 3: 0 };

                if (REG) {
                    for (var r = r0; r < r1; r++) {
                        for (var c = c0; c < c1; c++) {
                            var index = r * cols + c;
                            var reg = REG[index];
                            if (reg >= 1 && reg <= 3) regionCells[reg]++;
                            if (!LAND || LAND[index]) landCells++;
                        }
                    }
                }

                var dominant = 0;
                var best = -1;
                for (var key = 1; key <= 3; key++) {
                    if (regionCells[key] > best) {
                        best = regionCells[key];
                        dominant = key;
                    }
                }

                var id = quadrantId(qc, qr);
                var quadrant = {
                    id: id,
                    qc: qc,
                    qr: qr,
                    c0: c0,
                    r0: r0,
                    c1: c1,
                    r1: r1,
                    width: c1 - c0,
                    height: r1 - r0,
                    region: dominant,
                    faction: regionFaction(dominant),
                    landCells: landCells,
                    totalCells: total,
                    landRatio: total ? landCells / total : 0,
                    inPerimeter: landCells > 0,
                    capital: capitalForQuadrant(id),
                    regionCells: regionCells,
                    placeIds: placeIds[id] || []
                };
                list.push(quadrant);
                byId[id] = quadrant;
            }
        }

        return {
            size: QUADRANT_SIZE,
            cols: cols,
            rows: rows,
            qcols: qcols,
            qrows: qrows,
            list: list,
            byId: byId
        };
    }

    // ------------------------------------------------------------
    //  3) Faccciones y regiones
    // ------------------------------------------------------------

    var registry = global.LaGrietaFactions || null;

    if (!registry && typeof console !== 'undefined' && console.warn) {
        console.warn('worldMap.js: falta cargar factions.js antes. La paleta y las etiquetas pueden no estar disponibles.');
    }

    var REGION_LABELS = registry
        ? registry.REGION_LABELS
        : { 0: 'Mar', 1: 'Peronia', 2: 'Franja Degrassa', 3: 'Chetoslovaquia' };

    function faction(key) {
        return registry ? registry.byKey(key) : null;
    }

    function normalizeFaction(value) {
        return registry ? registry.normalize(value) : null;
    }

    function regionFaction(reg) {
        var numeric = Number(reg);
        if (!numeric) return null;
        return registry ? registry.REGION_FACTION[numeric] || null : null;
    }

    function regionLabel(reg) {
        var numeric = Number(reg);
        return REGION_LABELS[numeric] || REGION_LABELS[0];
    }

    function factionColor(keyOrRegion, theme) {
        return registry ? registry.color(keyOrRegion, theme) : null;
    }

    function factionRgba(keyOrRegion, alpha, theme) {
        var hex = factionColor(keyOrRegion, theme);
        if (!hex) return 'rgba(0,0,0,0)';
        var value = hex.replace('#', '');
        if (value.length === 3) {
            value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
        }
        var num = parseInt(value, 16);
        if (isNaN(num)) return 'rgba(0,0,0,0)';
        return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + alpha + ')';
    }

    // ------------------------------------------------------------
    //  4) Lugares canónicos
    // ------------------------------------------------------------

    // t = posición dentro de la banda de la región, z = zoom mínimo.
    // El mapa resuelve row/col con su matriz REG; acá vive sólo la definición.
    // Los defaults viven en código; worldPlaces/{id} guarda overrides y
    // lugares nuevos sin necesidad de redeploy. CANONICAL_PLACES es la lista
    // activa que leen el mapa y el FPS.
    var DEFAULT_PLACES = [
        { id: 'capitolio', name: 'El Capitolio', icon: '\uD83C\uDFDB\uFE0F', lat: -34.2, reg: 2, t: 0.481928, tAbsolute: true, z: 2.5, script: 'capitolio.js', desc: 'Sede del gobierno y epicentro del poder político. Todos mandan, nadie responde.', powerGroupId: 'politico', npc: { name: 'Sinodio, el acomodador eterno', role: 'Acomodador del Congreso · en el puesto desde que había fila con número', greeting: 'Pase, pase. Acá se debate todo: menos quién paga el café.', topic: 'Cada tile que tu facción reclame en este sector suma influencia política. El expediente se saca en la municipalidad de tu capital: ventanilla 1, sin atajos.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'lujania', name: 'Lujania', icon: '\u26EA', lat: -31, reg: 1, t: 0.301205, tAbsolute: true, z: 2.5, script: 'lujania.js', desc: 'Capital de La Fe, con su imponente Basílica y sus devotos fanáticos.', powerGroupId: 'religioso', npc: { name: 'Hermana Prudencia', role: 'Organizadora de peregrinos y de milagros con turno', greeting: 'Bienvenido, hijo. Milagros hay; la fila, también.', topic: 'La influencia acá se mide en tiles reclamados y promesas cumplidas. Traé el expediente territorial: la fe no reemplaza el papel.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'esperanza', name: 'Villa Esperanza', icon: '\uD83C\uDFDA\uFE0F', lat: -43, reg: 2, t: 0.5, z: 1, capital: true, desc: 'La base inicial. Acá se gesta la rebelión.', powerGroupId: 'capital' },
        { id: 'monte', name: 'Monte Libertador', icon: '\u26F0\uFE0F', lat: -27.5, reg: 2, t: 0.566265, tAbsolute: true, z: 2.5, script: 'monte-libertador.js', desc: 'Montaña mitológica cargada de leyendas y secretos ocultos.', powerGroupId: 'gremios', npc: { name: 'Don José, el Centinela del Cruce', role: 'Guardián del paso · lee el viento mejor que el diario', greeting: 'Acá el viento opina más que un congreso entero.', topic: 'Reclamá tiles para tu facción y el paso queda bajo tu bandera. Eso sí: arriba, el frío no perdona ni a los próceres.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'conurbano', name: 'Conurbano Profundo', icon: '\uD83C\uDF2D', lat: -36, reg: 1, t: 0.4, z: 1, capital: true, desc: 'Fervor político, choripán y lealtad al líder carismático.', powerGroupId: 'capital' },
        { id: 'chetohills', name: 'Cheto Hills', icon: '\uD83E\uDD42', lat: -30, reg: 3, t: 0.5, z: 1, capital: true, desc: 'Barrio cerrado de Chetoslovacos orgullosos de su privilegio.', powerGroupId: 'capital' },
        { id: 'pandora', name: 'Feria de Pandora', icon: '\uD83D\uDCB0', lat: -37.5, reg: 2, t: 0.481928, tAbsolute: true, z: 3, script: 'feria-pandora.js', desc: 'Pandora, la astuta comerciante, tiene todo… a un precio.', powerGroupId: 'comercial', npc: { name: 'Pandora', role: 'La Reina del Trueque · todo tiene precio, hasta esto', greeting: 'Entrá, mirá, regateá. Es el deporte nacional de la feria.', topic: 'El mercado local de este lugar carga la feria de tu facción. Vendé lo cosechado y la influencia comercial sube.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'jubilado', name: 'Plaza del Jubilado Justiciero', icon: '\uD83D\uDC74', lat: -28.5, reg: 1, t: 0.301205, tAbsolute: true, z: 5, script: 'plaza-jubilado.js', desc: 'Sabiduría de barrio. Siempre tiene algo para decirte.', powerGroupId: 'jubilados', npc: { name: 'Don Ramón, el Jubilado Justiciero', role: 'Vecino que todo lo sabe · cronista no oficial de la plaza', greeting: 'Sentate, pibe. Antes esto era todo campo... y estaba mejor.', topic: 'Los tiles de esta plaza guardan memoria de barrio: reclamalos para tu facción y contale a Ramón quién manda ahora.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'gato', name: 'Guarida de El Gato', icon: '\uD83D\uDC08\u200D\u2B1B', lat: -33.5, reg: 3, t: 0.674699, tAbsolute: true, z: 5, script: 'guarida-del-gato.js', desc: 'El Chetoslovako más hábil en el arte del engaño.', powerGroupId: 'financiero', npc: { name: 'El Gato', role: 'Especialista en atajos · peaje según la cara', greeting: '¿Apurado? Tengo un atajo bárbaro. Con peaje, obvio.', topic: 'Acá la influencia se gana con picardía: tiles reclamados, bolsillo lleno y cero testigos.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'libertino', name: 'Cueva del Libertino', icon: '\uD83E\uDD85', lat: -47, reg: 2, t: 0.228916, tAbsolute: true, z: 7, script: 'cueva-libertino.js', desc: 'Temperamental y libertario. Mejor no despertarlo.', powerGroupId: 'agro', npc: { name: 'El Libertino', role: 'Voz de la cueva · enemigo declarado de la fila', greeting: 'Bienvenido. Afuera hay impuestos; adentro, mate y viento.', topic: 'Reclamá tiles sin pedir permiso a nadie más que a tu expediente. La cueva no cobra peaje... todavía.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'figuritas', name: 'Kiosco de Figuritas', icon: '\u26BD', lat: -38.5, reg: 1, t: 0.277108, tAbsolute: true, z: 9, script: 'kiosco-figuritas.js', desc: 'Ídolos del fútbol argentino y el legendario Libro Gordo de Petete.', powerGroupId: 'industria', npc: { name: 'El Kiosquero del Álbum', role: 'Custodio del álbum · memoriza faltantes ajenos', greeting: '¿Te falta la difícil? Todos buscan la difícil.', topic: 'Completar el álbum es sagrado; reclamar tiles, también. Tu facción suma influencia deportiva tile a tile.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'bombobanda', name: 'La Bombobanda', icon: '\uD83C\uDFDF\uFE0F', lat: -34.9, reg: 1, t: 0.36, tAbsolute: true, z: 5, script: 'bombobanda.js', desc: 'El estadio de La Bombobanda: fútbol, gremios y barras bravas. Donde el deporte y el trabajo se bancan en la misma tribuna.', powerGroupId: 'deportivo', npc: { name: 'Don Cata, el Bombo Mayor', role: 'Capo de la tribuna · jefe de la barra y del gremio', greeting: '¡Dale campeooón! Acá se alienta, se trabaja y se reclama.', topic: 'Los tiles de este sector son de la hinchada que labura: reclamalos para tu facción y la tribuna canta más fuerte.' }, services: { npc: true, market: true, teleporter: true } },
        { id: 'base-argentek', name: 'Base Argentek', icon: '\uD83E\uDE96', lat: -51.8, reg: 3, t: 0.8133, tAbsolute: true, z: 2.5, script: 'base-argentek.js', desc: 'La fuerza militar de Argenlandia, en la Isla Soledad de las Malvinas: hangares, radar y burocracia con uniforme. Sin sello, no hay destino.', powerGroupId: 'militar', npc: { name: 'Sargento Primero Argentek', role: 'Encargado de la guarnición · sin sello no hay destino', greeting: '¡Alto ahí! Identifíquese: pasaporte, mapa papel y línea de crédito. En ese orden.', topic: 'La Base Argentek es el poder militar de Argenlandia. Llegar cuesta: documentos, tarifa alta y crédito activo. Adentro, el teletransportador queda a tu disposición.' }, services: { npc: true, market: true, teleporter: true }, teleporterAccess: { fare: 400, requiresPassport: true, requiresMap: true, requiresCredit: true } }
    ];

    // Grupo de poder que representa el lugar (influencia por tiles reclamados).
    var POWER_GROUP_LABELS = {
        politico: 'Poder político', religioso: 'La Fe', comercial: 'El Comercio',
        deportivo: 'El Deporte y la Pasión', jubilados: 'Los Jubilados', frontera: 'La Frontera',
        picardia: 'La Picardía', libertario: 'El Libertario', militar: 'La Fuerza Militar',
        gremios: 'Los Gremios', industria: 'La Industria Argentina',
        agro: 'El Agro', financiero: 'La Patria Financiera',
        capital: 'Capital de facción'
    };
    // Grupo de poder segun el archivo JS asociado del lugar (monumento en
    // games/FPS/js/world/places/): cada def registra su powerGroupId junto
    // a la descripcion del asset; world.js lo asigna automaticamente
    // cuando el lugar no trae grupo explicito.
    var SCRIPT_POWER_GROUPS = {
        'capitolio.js': 'politico',
        'lujania.js': 'religioso',
        'monte-libertador.js': 'gremios',
        'feria-pandora.js': 'comercial',
        'plaza-jubilado.js': 'jubilados',
        'guarida-del-gato.js': 'financiero',
        'cueva-libertino.js': 'agro',
        'kiosco-figuritas.js': 'industria',
        'base-argentek.js': 'militar',
        'bombobanda.js': 'deportivo'
    };
    var CANONICAL_PLACES = DEFAULT_PLACES.map(clonePlace);

    function clonePlace(place) {
        return {
            id: place.id,
            name: place.name,
            icon: place.icon,
            lat: place.lat,
            reg: place.reg,
            t: place.t,
            z: place.z,
            capital: !!place.capital,
            locked: !!place.locked,
            game: place.game || null,
            script: place.script || null,
            tAbsolute: place.tAbsolute === true,
            desc: place.desc || '',
            powerGroup: normalizePowerGroup(place),
            npc: place.npc ? Object.assign({}, place.npc) : null,
            services: place.services ? Object.assign({}, place.services) : null,
            teleporterAccess: place.teleporterAccess ? Object.assign({}, place.teleporterAccess) : null,
            teleporterMission: place.teleporterMission ? Object.assign({}, place.teleporterMission) : null
        };
    }

    function clonePlaces() {
        return CANONICAL_PLACES.map(clonePlace);
    }

    function defaultPlaces() {
        return DEFAULT_PLACES.map(clonePlace);
    }

    function isDefaultPlace(id) {
        var key = String(id || '').trim().toLowerCase();
        for (var i = 0; i < DEFAULT_PLACES.length; i++) {
            if (DEFAULT_PLACES[i].id === key) return true;
        }
        return false;
    }

    // Teletransportador de misión (configurable desde el admin de sitios):
    // destino + preset de inventario al llegar. Null = lugar sin máquina.
    function normalizeTeleporterMission(tm) {
        if (!tm || typeof tm !== 'object') return null;
        var dest = String(tm.destQuadrantId || '').trim();
        if (!/^qc\d+r\d+$/.test(dest)) return null;
        var preset = tm.loadoutPreset === 'armado' ? 'armado' :
            (tm.loadoutPreset === 'basico' ? 'basico' : null);
        if (!preset) return null;
        var destTile = Math.floor(Number(tm.destTile) || 0);
        return {
            destQuadrantId: dest,
            destTile: Math.max(0, Math.min(15, destTile)),
            loadoutPreset: preset,
            fare: Math.max(0, Math.min(100000, Math.floor(Number(tm.fare) || 0)))
        };
    }

    function normalizePowerGroup(raw) {
        var id = '', label = '';
        if (raw && typeof raw === 'object' && raw.powerGroup && typeof raw.powerGroup === 'object') {
            id = String(raw.powerGroup.id || '').trim().toLowerCase();
            label = String(raw.powerGroup.label || '').trim().slice(0, 60);
        }
        if (!id && raw) id = String(raw.powerGroupId || '').trim().toLowerCase();
        if (!id && raw && raw.script) {
            var scriptKey = String(raw.script).trim().toLowerCase();
            id = SCRIPT_POWER_GROUPS[scriptKey] || '';
        }
        if (!id) return null;
        if (!/^[a-z0-9][a-z0-9_-]{0,24}$/.test(id)) return null;
        if (!label && raw) label = String(raw.powerGroupLabel || '').trim().slice(0, 60);
        return { id: id, label: label || POWER_GROUP_LABELS[id] || id };
    }

    // NPC de informes del lugar (cabina + diálogo). Null = sin personaje.
    function normalizePlaceNpc(raw) {
        if (!raw || typeof raw !== 'object') return null;
        var src = (raw.npc && typeof raw.npc === 'object') ? raw.npc : null;
        function field(objKey, flatKey, max) {
            var v = src && src[objKey] != null ? src[objKey] : (raw[flatKey] != null ? raw[flatKey] : '');
            return String(v == null ? '' : v).trim().slice(0, max);
        }
        var name = field('name', 'npcName', 60);
        if (!name) return null;
        return {
            name: name,
            role: field('role', 'npcRole', 100),
            greeting: field('greeting', 'npcGreeting', 300),
            topic: field('topic', 'npcTopic', 400)
        };
    }

    // Servicios del lugar: cabina de informes, mercado local y teletransportador
    // de la red. Las capitales ya tienen su hub: default apagado ahí.
    function normalizePlaceServices(raw) {
        var isCapital = !!(raw && raw.capital === true);
        var src = (raw && raw.services && typeof raw.services === 'object') ? raw.services : null;
        function flag(key, dflt) {
            if (src && typeof src[key] === 'boolean') return src[key];
            if (src && (src[key] === 'true' || src[key] === 'false')) return src[key] === 'true';
            return dflt;
        }
        var dflt = !isCapital;
        return {
            npc: flag('npc', dflt),
            market: flag('market', dflt),
            teleporter: flag('teleporter', dflt)
        };
    }

    // Acceso al teletransportador de este lugar como DESTINO: sobrecargo de
    // tarifa + requisitos (documentos = burocracia, crédito = solvencia).
    function normalizeTeleporterAccess(raw) {
        var src = (raw && typeof raw === 'object' && raw.teleporterAccess && typeof raw.teleporterAccess === 'object')
            ? raw.teleporterAccess : (raw && typeof raw === 'object' ? raw : null);
        if (!src) return { fare: 0, requiresPassport: true, requiresMap: true, requiresCredit: false };
        return {
            fare: Math.max(0, Math.min(100000, Math.floor(Number(src.fare) || 0))),
            requiresPassport: src.requiresPassport !== false,
            requiresMap: src.requiresMap !== false,
            requiresCredit: src.requiresCredit === true
        };
    }

    // Archivo JS del lugar (monumento en games/FPS/js/world/places/):
    // reemplaza al campo game histórico. Solo nombres simples, sin rutas.
    function normalizePlaceScript(raw) {
        var s = String(raw == null ? '' : raw).trim().toLowerCase();
        return /^[a-z0-9][a-z0-9_-]{0,44}\.js$/.test(s) ? s : null;
    }

    function normalizePlace(raw, fallbackId) {
        if (!raw || typeof raw !== 'object') return null;
        var id = String(raw.id || fallbackId || '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(id)) return null;
        var name = String(raw.name == null ? '' : raw.name).trim().slice(0, 80);
        if (!name) return null;
        var lat = Number(raw.lat);
        if (!isFinite(lat) || lat < -90 || lat > 90) return null;
        var reg = Math.round(Number(raw.reg));
        if (!isFinite(reg) || reg < 0 || reg > 3) reg = 0;
        var t = Number(raw.t);
        if (!isFinite(t)) t = 0.5;
        t = Math.max(0, Math.min(1, t));
        var z = Number(raw.z);
        if (!isFinite(z) || z <= 0) z = 1;
        z = Math.max(1, Math.min(20, z));
        var icon = String(raw.icon == null ? '' : raw.icon).trim().slice(0, 16) || '\uD83D\uDCCD';
        var game = raw.game == null ? '' : String(raw.game).trim().toLowerCase();
        if (game && !/^[a-z0-9_-]{1,32}$/.test(game)) game = '';
        var desc = String(raw.desc == null ? '' : raw.desc).trim().slice(0, 600);
        return {
            id: id,
            name: name,
            icon: icon,
            lat: lat,
            reg: reg,
            t: t,
            z: z,
            capital: raw.capital === true,
            locked: raw.locked === true,
            game: game || null,
            script: normalizePlaceScript(raw.script),
            tAbsolute: raw.tAbsolute === true,
            desc: desc,
            powerGroup: normalizePowerGroup(raw),
            npc: normalizePlaceNpc(raw),
            services: normalizePlaceServices(raw),
            teleporterAccess: normalizeTeleporterAccess(raw),
            teleporterMission: normalizeTeleporterMission(raw.teleporterMission)
        };
    }

    // Aplica el mapa de overrides {id: data} sobre los defaults. Un doc con
    // hidden:true oculta ese lugar (útil para "borrar" un default sin tocar
    // el código). Los lugares nuevos salen de docs que no existen como default.
    function applyPlaceOverrides(overrides) {
        var source = overrides && typeof overrides === 'object' ? overrides : {};
        var byId = Object.create(null);
        Object.keys(source).forEach(function (id) {
            var key = String(id || '').trim().toLowerCase();
            if (key) byId[key] = source[id];
        });
        var result = [];
        DEFAULT_PLACES.forEach(function (base) {
            var override = byId[base.id];
            if (override && override.hidden === true) return;
            var raw = override ? Object.assign({}, base, override, {id: base.id}) : base;
            result.push(normalizePlace(raw, base.id) || clonePlace(base));
        });
        Object.keys(byId).sort().forEach(function (id) {
            if (isDefaultPlace(id)) return;
            var override = byId[id];
            if (!override || override.hidden === true) return;
            var normalized = normalizePlace(Object.assign({}, override, {id: id}), id);
            if (normalized) result.push(normalized);
        });
        CANONICAL_PLACES.length = 0;
        result.forEach(function (place) { CANONICAL_PLACES.push(place); });
        return clonePlaces();
    }

    var placeLoadPromise = null;
    var PLACE_FIREBASE_CONFIG = {
        apiKey: 'AIzaSyDmRGzi6Vfekya8GkylXpmgMOzqa7npm24',
        authDomain: 'jugandoenlagrieta.firebaseapp.com',
        databaseURL: 'https://jugandoenlagrieta.firebaseio.com',
        projectId: 'jugandoenlagrieta',
        storageBucket: 'jugandoenlagrieta.appspot.com',
        messagingSenderId: '675383101263',
        appId: '1:675383101263:web:1f2e7115af91909d3b673a',
        measurementId: 'G-RPB387PVLE'
    };

    function placeFirestore() {
        var fb = global.firebase;
        if (!fb || typeof fb.firestore !== 'function') return null;
        try {
            if (!fb.apps.length) {
                fb.initializeApp(global.LAGRIETA_FIREBASE_CONFIG || PLACE_FIREBASE_CONFIG);
            }
            return fb.firestore();
        } catch (e) {
            return null;
        }
    }

    // Lee worldPlaces una vez y deja CANONICAL_PLACES listo para mapa/FPS.
    function loadPlaceOverrides(force) {
        if (placeLoadPromise && !force) return placeLoadPromise;
        var db = placeFirestore();
        if (!db) {
            applyPlaceOverrides({});
            placeLoadPromise = Promise.resolve(clonePlaces());
            return placeLoadPromise;
        }
        placeLoadPromise = db.collection('worldPlaces').limit(500).get()
            .then(function (snapshot) {
                var map = {};
                snapshot.forEach(function (doc) {
                    map[doc.id] = doc.data() || {};
                });
                return applyPlaceOverrides(map);
            })
            .catch(function (error) {
                if (global.console && console.warn) {
                    console.warn('No se pudieron leer los lugares canónicos:', error);
                }
                return applyPlaceOverrides({});
            });
        return placeLoadPromise;
    }

    function refreshPlaceOverrides() {
        return loadPlaceOverrides(true);
    }

    // ------------------------------------------------------------
    //  5) Control territorial (memoria; Firestore lo hidrata después)
    // ------------------------------------------------------------

    var controls = Object.create(null);

    function setControl(id, data) {
        var parsed = parseQuadrantId(id);
        if (!parsed) return null;
        if (!data || !quadrantInPerimeter(parsed.id)) {
            delete controls[parsed.id];
            return null;
        }
        var capOwner = capitalOwnerForQuadrant(parsed.id);
        if (capOwner) {
            var capRaw = normalizeTiles(data.tiles);
            var capTiles = emptyTiles();
            for (var ci = 0; ci < TILES; ci++) {
                var capP = capRaw && capRaw[ci] && capRaw[ci].f === capOwner ? capRaw[ci].p : 0;
                capTiles[ci] = { f: capOwner, p: Math.max(0, capP || 0) };
            }
            var capMacro = macroFromTiles(capTiles);
            var capControl = {
                quadrantId: parsed.id,
                faction: capOwner,
                dominant: capOwner,
                points: capMacro.points,
                contested: false,
                tiles: capTiles,
                tileCounts: capMacro.tileCounts,
                seasonId: data.seasonId || null,
                updatedAt: data.updatedAt || null,
                capital: true
            };
            controls[parsed.id] = capControl;
            return capControl;
        }
        var tiles = normalizeTiles(data.tiles);
        if (tiles) {
            // Fuera del perímetro no hay dueño posible: se limpia cualquier
            // tile de mar que llegue de un documento viejo o manipulado.
            for (var ti = 0; ti < TILES; ti++) {
                if (tiles[ti] && !tileInPerimeter(parsed.id, ti)) tiles[ti] = null;
            }
        }
        var macro = tiles ? macroFromTiles(tiles) : null;
        var key = normalizeFaction(data.faction) ||
            (macro && (macro.faction || macro.dominant)) ||
            normalizeFaction(data.dominant) || null;
        if (!key && !tiles) {
            delete controls[parsed.id];
            return null;
        }
        // Sin grilla no se inventan 16 tiles por facción: sólo se conserva el
        // macro explícito si vino en data, con grilla vacía (neutral por tile).
        if (!tiles) {
            tiles = emptyTiles();
            macro = macroFromTiles(tiles);
        }
        if (!key && macro && !macro.dominant) {
            delete controls[parsed.id];
            return null;
        }
        var control = {
            quadrantId: parsed.id,
            faction: macro ? macro.faction : null,
            dominant: macro ? macro.dominant : key,
            points: macro ? macro.points : Math.max(0, Math.round(Number(data.points) || 0)),
            contested: macro ? macro.contested : data.contested === true,
            tiles: tiles,
            tileCounts: macro ? macro.tileCounts : null,
            seasonId: data.seasonId || null,
            updatedAt: data.updatedAt || null
        };
        controls[parsed.id] = control;
        return control;
    }

    function setControls(map) {
        controls = Object.create(null);
        if (!map) return;
        Object.keys(map).forEach(function (id) {
            setControl(id, map[id]);
        });
    }

    function controlFor(id) {
        var parsed = parseQuadrantId(id);
        return parsed ? controls[parsed.id] || null : null;
    }

    function listControls() {
        return Object.keys(controls).map(function (id) { return controls[id]; });
    }

    function clearControls() {
        controls = Object.create(null);
    }

    // ------------------------------------------------------------
    //  6) Terreno (silueta → LAND / REG) — compartido sitio + FPS mini
    // ------------------------------------------------------------

    // Polígonos históricos del mapa (lon, lat). Misma fuente que mapa/index.
    var SILHOUETTE_MAIN = [[-67.2,-22.8],[-65.5,-22.1],[-64.6,-22.2],[-63.9,-22.0],[-62.8,-22.3],[-62.0,-22.5],[-60.0,-24.0],[-58.2,-25.3],[-57.6,-25.5],[-57.6,-27.3],[-55.9,-27.4],[-55.0,-26.0],[-54.6,-25.6],[-53.7,-26.3],[-54.5,-27.3],[-55.7,-28.2],[-56.8,-29.5],[-57.6,-30.2],[-58.2,-32.0],[-58.4,-33.0],[-58.4,-33.9],[-58.2,-34.3],[-57.5,-35.2],[-57.2,-36.2],[-56.7,-36.9],[-57.5,-38.0],[-58.8,-38.5],[-60.5,-38.9],[-62.2,-38.8],[-62.1,-39.3],[-62.2,-40.6],[-63.8,-41.0],[-65.1,-41.1],[-65.0,-42.0],[-63.6,-42.5],[-64.9,-42.8],[-65.0,-43.3],[-64.3,-44.3],[-65.7,-44.8],[-67.5,-45.9],[-67.5,-46.4],[-65.9,-47.75],[-67.7,-49.3],[-68.4,-50.0],[-68.4,-51.6],[-68.3,-52.4],[-69.0,-52.2],[-70.0,-52.0],[-72.3,-51.5],[-72.0,-50.0],[-73.5,-49.5],[-72.6,-47.5],[-72.0,-46.0],[-71.7,-44.5],[-71.9,-43.0],[-71.7,-41.8],[-71.5,-40.5],[-71.2,-39.0],[-70.4,-38.0],[-70.4,-36.5],[-70.0,-35.2],[-70.4,-33.9],[-70.0,-32.5],[-69.9,-30.5],[-69.0,-29.0],[-68.3,-27.0],[-68.5,-25.5],[-68.3,-24.0]];
    var SILHOUETTE_TDF = [[-68.6,-52.65],[-67.8,-53.8],[-66.4,-54.4],[-65.3,-54.7],[-66.5,-55.05],[-68.6,-54.9]];
    // Islas Malvinas (Gran Malvina y Soledad): polígonos propios; en el
    // terreno van en pasada separada para no ensanchar el span regional.
    var SILHOUETTE_MALVINAS = [
        [[-59.2,-51.75],[-58.8,-51.55],[-58.1,-51.55],[-57.85,-51.75],[-58.0,-52.05],[-58.5,-52.3],[-59.0,-52.2],[-59.25,-51.95]],
        [[-57.7,-51.6],[-57.0,-51.45],[-56.3,-51.6],[-56.05,-51.95],[-56.4,-52.3],[-57.1,-52.35],[-57.6,-52.05],[-57.75,-51.8]]
    ];

    var terrainCache = null;

    function pointInPoly(x, y, poly) {
        var inside = false;
        for (var a = 0, b = poly.length - 1; a < poly.length; b = a++) {
            var xi = poly[a][0], yi = poly[a][1], xj = poly[b][0], yj = poly[b][1];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }

    function getTerrain() {
        if (terrainCache) return terrainCache;
        var MN = new Int16Array(ROWS);
        var MX = new Int16Array(ROWS);
        var B1 = new Float32Array(ROWS);
        var B2 = new Float32Array(ROWS);
        var LAND = new Uint8Array(COLS * ROWS);
        var REG = new Uint8Array(COLS * ROWS);
        var r, c;
        for (r = 0; r < ROWS; r++) { MN[r] = -1; MX[r] = -1; }
        for (r = 0; r < ROWS; r++) {
            for (c = 0; c < COLS; c++) {
                var lon = LON0 + (c + 0.5) * DLON;
                var lat = LAT0 - (r + 0.5) * CELL;
                if (pointInPoly(lon, lat, SILHOUETTE_MAIN) || pointInPoly(lon, lat, SILHOUETTE_TDF)) {
                    LAND[r * COLS + c] = 1;
                    if (MN[r] < 0) MN[r] = c;
                    MX[r] = c;
                }
            }
            if (MN[r] >= 0) {
                var w = MX[r] - MN[r] + 1;
                B1[r] = MN[r] + w * 0.37 + Math.sin(r * 0.11) * 1.8 + Math.sin(r * 0.37 + 1) * 0.8;
                B2[r] = MN[r] + w * 0.63 + Math.sin(r * 0.09 + 2) * 1.8 + Math.sin(r * 0.31) * 0.8;
                for (c = MN[r]; c <= MX[r]; c++) {
                    if (LAND[r * COLS + c]) {
                        REG[r * COLS + c] = c < B1[r] ? 1 : (c < B2[r] ? 2 : 3);
                    }
                }
            }
        }
        // Malvinas: pasada separada (REG=3, extremo este) para no ensanchar
        // el span MN..MX del continente en las filas australes.
        for (r = 0; r < ROWS; r++) {
            for (c = 0; c < COLS; c++) {
                if (LAND[r * COLS + c]) continue;
                var lonM = LON0 + (c + 0.5) * DLON;
                var latM = LAT0 - (r + 0.5) * CELL;
                var inMal = false;
                for (var mi = 0; mi < SILHOUETTE_MALVINAS.length; mi++) {
                    if (pointInPoly(lonM, latM, SILHOUETTE_MALVINAS[mi])) { inMal = true; break; }
                }
                if (inMal) {
                    LAND[r * COLS + c] = 1;
                    REG[r * COLS + c] = 3;
                }
            }
        }
        function band(g, row) {
            return [
                [0, MN[row], B1[row], B2[row]][g],
                [0, B1[row], B2[row], MX[row] + 1][g]
            ];
        }
        terrainCache = {
            LAND: LAND,
            REG: REG,
            MN: MN,
            MX: MX,
            B1: B1,
            B2: B2,
            band: band,
            COLS: COLS,
            ROWS: ROWS
        };
        return terrainCache;
    }

    // ------------------------------------------------------------
    //  6b) Bioma por defecto según lat/lon (aprox. real, escala 0.2°)
    // ------------------------------------------------------------

    // Orden importa: islas, cordillera, puna, selva, chaco, sierras,
    // estepa, monte, delta, litoral y por defecto pampa húmeda.
    function biomeForLatLon(lat, lon) {
        if (lat <= -50.5 && lon >= -62 && lon <= -55) return 'malvinas';
        if (lat < -52) return 'patagonia';
        if (lon <= -69) return 'andes';
        if (lat >= -28 && lon <= -66) return 'puna';
        if (lat >= -28.5 && lon >= -58.5) return 'selva';
        if (lat >= -27 && lon > -65 && lon < -58.5) return 'chaco';
        if (lat >= -34 && lat < -27.5 && lon > -66.5 && lon <= -63.5) return 'sierras';
        if (lat <= -38.5) return 'patagonia';
        if (lat >= -33 && lat < -29 && lon <= -64) return 'monte';
        if (lat >= -35.5 && lat < -33 && lon >= -59.5) return 'delta';
        if (lon >= -58.5 && lat < -28) return 'litoral';
        if (lon <= -63.5) return 'monte';
        return 'pampa';
    }

    function biomeForQuadrantTile(quadrantIdValue, tileIndex) {
        var coords = tileCellCoords(quadrantIdValue, tileIndex);
        if (!coords) return 'pampa';
        var center = cellCenterLatLon(coords.col, coords.row);
        return biomeForLatLon(center.lat, center.lon);
    }

    // ------------------------------------------------------------
    //  7) API pública
    // ------------------------------------------------------------

    global.LaGrietaWorldMap = {
        VERSION: VERSION,

        // Geometría
        CELL: CELL,
        LON0: LON0,
        LAT0: LAT0,
        DLON: DLON,
        COLS: COLS,
        ROWS: ROWS,
        QUADRANT_SIZE: QUADRANT_SIZE,
        TILE_SIZE: TILE_SIZE,
        TILES_PER_SIDE: TILES_PER_SIDE,
        TILES: TILES,
        QCOLS: QCOLS,
        QROWS: QROWS,

        // Coordenadas
        rowOf: rowOf,
        colOf: colOf,
        cellCenterLatLon: cellCenterLatLon,
        inGrid: inGrid,

        // Cuadrantes
        quadrantId: quadrantId,
        parseQuadrantId: parseQuadrantId,
        quadrantForCell: quadrantForCell,
        quadrantForLatLon: quadrantForLatLon,
        quadrantForPlace: quadrantForPlace,
        quadrantCenterCell: quadrantCenterCell,
        quadrantCenterLatLon: quadrantCenterLatLon,
        neighborQuadrants: neighborQuadrants,
        neighborQuadrantsInPerimeter: neighborQuadrantsInPerimeter,
        buildQuadrants: buildQuadrants,

        // Perímetro de Argenlandia
        cellIsLand: cellIsLand,
        tileCellCoords: tileCellCoords,
        tileInPerimeter: tileInPerimeter,
        biomeForLatLon: biomeForLatLon,
        biomeForQuadrantTile: biomeForQuadrantTile,
        tileIndicesInPerimeter: tileIndicesInPerimeter,
        quadrantInPerimeter: quadrantInPerimeter,
        firstTileInPerimeter: firstTileInPerimeter,

        // Capitales (permanentes, control total de su cuadrante)
        capitalForQuadrant: capitalForQuadrant,
        capitalOwnerForQuadrant: capitalOwnerForQuadrant,
        capitalFactionForPlace: capitalFactionForPlace,
        capitalTiles: capitalTiles,

        // Tiles de control
        tileIndexForCell: tileIndexForCell,
        tileForCell: tileForCell,
        tileIndexForSide: tileIndexForSide,
        invalidTileIndex: invalidTileIndex,
        emptyTiles: emptyTiles,
        normalizeTiles: normalizeTiles,
        macroFromTiles: macroFromTiles,
        seedTiles: seedTiles,

        // Faccciones y regiones
        faction: faction,
        normalizeFaction: normalizeFaction,
        regionFaction: regionFaction,
        regionLabel: regionLabel,
        factionColor: factionColor,
        factionRgba: factionRgba,
        REGION_LABELS: REGION_LABELS,

        // Lugares
        CANONICAL_PLACES: CANONICAL_PLACES,
        clonePlaces: clonePlaces,
        defaultPlaces: defaultPlaces,
        isDefaultPlace: isDefaultPlace,
        normalizePlaceInput: normalizePlace,
        applyPlaceOverrides: applyPlaceOverrides,
        setPlaceOverrides: applyPlaceOverrides,
        loadPlaceOverrides: loadPlaceOverrides,
        refreshPlaceOverrides: refreshPlaceOverrides,

        // Control territorial
        setControl: setControl,
        setControls: setControls,
        controlFor: controlFor,
        listControls: listControls,
        clearControls: clearControls,

        // Terreno compartido (costa / regiones)
        getTerrain: getTerrain
    };
})(typeof window !== 'undefined' ? window : globalThis);

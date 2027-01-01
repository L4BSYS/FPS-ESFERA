// territoryClient.js
//
// Puente cliente del sistema de cuadrantes. Lo usan el mapa, el host del
// sitio y el FPS para hablar el mismo idioma:
//   - leer el estado público de un cuadrante (Firestore `quadrants/{id}`),
//   - consultar el estado autoritativo validado por Cloud Functions,
//   - reportar una captura o defensa sin sesiones persistidas.
//
// El cliente nunca es autoridad: el servidor decide el dueño, los puntos y
// si una captura vale. Si Firebase no está disponible, todo degrada a un
// estado local para que el mapa y el FPS sigan funcionando.

(function (global) {
    'use strict';

    var VERSION = 4;
    var TILES = 16;

    var FACTION_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
    var BAND_TO_FACTION = {
        red: 'peronia',
        blue: 'chetoslovakia',
        yellow: 'franjaDegrassa'
    };
    var FACTION_LABELS = {
        peronia: 'Peronia',
        chetoslovakia: 'Chetoslovaquia',
        franjaDegrassa: 'Franja Degrassa'
    };

    var CONFIG = global.LAGRIETA_FIREBASE_CONFIG || {
        apiKey: 'AIzaSyDmRGzi6Vfekya8GkylXpmgMOzqa7npm24',
        authDomain: 'jugandoenlagrieta.firebaseapp.com',
        databaseURL: 'https://jugandoenlagrieta.firebaseio.com',
        projectId: 'jugandoenlagrieta',
        storageBucket: 'jugandoenlagrieta.appspot.com',
        messagingSenderId: '675383101263',
        appId: '1:675383101263:web:1f2e7115af91909d3b673a',
        measurementId: 'G-RPB387PVLE'
    };

    function ensureFirebase() {
        var fb = global.firebase;
        if (!fb) return null;
        try {
            if (!fb.apps.length) fb.initializeApp(CONFIG);
        } catch (e) {
            return null;
        }
        return fb;
    }

    function firestore() {
        var fb = ensureFirebase();
        if (!fb || typeof fb.firestore !== 'function') return null;
        try { return fb.firestore(); } catch (e) { return null; }
    }

    function functions() {
        var fb = ensureFirebase();
        if (!fb || typeof fb.functions !== 'function') return null;
        try { return fb.functions(); } catch (e) { return null; }
    }

    function normalizeFaction(value) {
        if (!value || typeof value !== 'string') return null;
        var raw = value.trim();
        if (FACTION_KEYS.indexOf(raw) !== -1) return raw;
        var lower = raw.toLowerCase();
        for (var i = 0; i < FACTION_KEYS.length; i++) {
            if (FACTION_KEYS[i].toLowerCase() === lower) return FACTION_KEYS[i];
        }
        return null;
    }

    function factionFromBand(value) {
        if (!value || typeof value !== 'string') return null;
        return BAND_TO_FACTION[value.trim().toLowerCase()] || normalizeFaction(value);
    }

    function normalizeQuadrantId(value) {
        if (!value || typeof value !== 'string') return null;
        var m = /^qc(\d+)r(\d+)$/.exec(value.trim());
        if (!m) return null;
        return 'qc' + Number(m[1]) + 'r' + Number(m[2]);
    }

    // Tile local del sector: 0..15 (4x4). Null si no es válido.
    function normalizeTile(value) {
        if (value == null || value === '') return null;
        var tile = Number(value);
        if (!isFinite(tile) || Math.floor(tile) !== tile || tile < 0 || tile >= TILES) return null;
        return tile;
    }

    // Normaliza los 16 tiles de un documento. El cliente sólo lee; el
    // servidor es quien decide dueños y puntos.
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

    function exactTiles() {
        var tiles = new Array(TILES);
        for (var i = 0; i < TILES; i++) tiles[i] = null;
        return tiles;
    }

    function worldMap() {
        return global.LaGrietaWorldMap || null;
    }

    function capitalOwnerFor(quadrantId) {
        var id = normalizeQuadrantId(quadrantId);
        if (!id) return null;
        var wm = worldMap();
        if (wm && typeof wm.capitalOwnerForQuadrant === 'function') {
            return normalizeFaction(wm.capitalOwnerForQuadrant(id));
        }
        var reg = global.LaGrietaFactions;
        var caps = reg && reg.FACTION_CAPITALS;
        if (!caps) return null;
        var keys = Object.keys(caps);
        for (var i = 0; i < keys.length; i++) {
            var cap = caps[keys[i]];
            if (cap && cap.quadrant === id) return normalizeFaction(keys[i]);
        }
        return null;
    }

    function quadrantInPerimeter(quadrantId) {
        var id = normalizeQuadrantId(quadrantId);
        if (!id) return false;
        var wm = worldMap();
        if (wm && typeof wm.quadrantInPerimeter === 'function') {
            return !!wm.quadrantInPerimeter(id);
        }
        return true;
    }

    function tileInPerimeter(quadrantId, tileIndex) {
        var id = normalizeQuadrantId(quadrantId);
        var tile = normalizeTile(tileIndex);
        if (!id || tile == null) return false;
        var wm = worldMap();
        if (wm && typeof wm.tileInPerimeter === 'function') {
            return !!wm.tileInPerimeter(id, tile);
        }
        return true;
    }

    function sanitizeTilesFor(quadrantId, tiles) {
        if (!Array.isArray(tiles)) return tiles;
        var id = normalizeQuadrantId(quadrantId);
        var out = new Array(TILES);
        for (var i = 0; i < TILES; i++) {
            var entry = i < tiles.length ? tiles[i] : null;
            if (entry && id && tileInPerimeter(id, i)) {
                out[i] = entry;
            } else {
                out[i] = null;
            }
        }
        return out;
    }

    function tileCounts(tiles) {
        var counts = {};
        if (!tiles) return null;
        tiles.forEach(function (tile) {
            if (!tile || !tile.f) return;
            counts[tile.f] = (counts[tile.f] || 0) + 1;
        });
        return counts;
    }

    function tileSummary(tiles) {
        var counts = tileCounts(tiles);
        if (!counts) return {dominant: null, majority: null, counts: null};
        var dominant = null;
        Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })
            .forEach(function (key) { if (!dominant) dominant = key; });
        var majority = dominant && counts[dominant] > TILES / 2 ? dominant : null;
        return {dominant: dominant, majority: majority, counts: counts};
    }

    function seedTiles(faction) {
        var key = normalizeFaction(faction);
        if (!key) return null;
        var tiles = new Array(TILES);
        for (var i = 0; i < TILES; i++) tiles[i] = { f: key, p: 0 };
        return tiles;
    }

    // Normaliza una grilla 4×4. Las capitales siempre quedan con los 16
    // tiles de su facción; fuera del perímetro ningún tile tiene dueño.
    function ensureTiles(control) {
        if (!control) return control;
        var id = normalizeQuadrantId(control.quadrantId);
        if (id) control.quadrantId = id;
        var cap = id ? capitalOwnerFor(id) : null;
        var raw = control.tiles && control.tiles.length === TILES ? control.tiles : null;
        if (cap) {
            var capTiles = new Array(TILES);
            for (var ci = 0; ci < TILES; ci++) {
                var prev = raw ? raw[ci] : null;
                var prevP = prev && normalizeFaction(prev.f) === cap ? Math.max(0, Number(prev.p) || 0) : 0;
                capTiles[ci] = { f: cap, p: prevP };
            }
            control.faction = cap;
            control.dominant = cap;
            control.contested = false;
            control.tiles = capTiles;
            control.tileCounts = tileCounts(capTiles);
            return control;
        }
        if (raw) {
            control.tiles = sanitizeTilesFor(id, raw);
            control.tileCounts = tileCounts(control.tiles);
            return control;
        }
        // Sin grilla válida: 16 slots neutros. Nunca sembrar facción por región.
        control.tiles = id ? sanitizeTilesFor(id, exactTiles()) : exactTiles();
        control.tileCounts = tileCounts(control.tiles);
        return control;
    }

    function fallbackControl(quadrantId, fallbackFaction) {
        var id = normalizeQuadrantId(quadrantId);
        // Sólo la capital tiene dueño inicial garantizado. Cualquier otro
        // sector arranca neutral hasta que existan tiles reclamados reales.
        var faction = id ? capitalOwnerFor(id) : null;
        var tiles = faction ? seedTiles(faction) : (id ? sanitizeTilesFor(id, exactTiles()) : exactTiles());
        return ensureTiles({
            quadrantId: id || quadrantId,
            faction: faction,
            dominant: faction,
            points: 0,
            contested: false,
            tiles: tiles,
            tileCounts: tiles ? tileCounts(tiles) : null,
            seasonId: null,
            defense: { anchorHp: 240, npcTier: 1 },
            source: 'fallback'
        });
    }

    var LOCAL_KEY = 'lagrieta_territory_local_v1';

    function readLocalControls() {
        try {
            var raw = global.localStorage ? global.localStorage.getItem(LOCAL_KEY) : null;
            if (!raw) return {};
            var parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) {
            return {};
        }
    }

    function writeLocalControls(map) {
        try {
            if (global.localStorage) global.localStorage.setItem(LOCAL_KEY, JSON.stringify(map));
        } catch (e) {}
    }

    function timestampMs(value) {
        if (value == null) return 0;
        if (typeof value === 'number') return isFinite(value) ? value : 0;
        if (typeof value === 'string') {
            var parsed = Date.parse(value);
            return isFinite(parsed) ? parsed : 0;
        }
        if (typeof value.toMillis === 'function') {
            try { return Number(value.toMillis()) || 0; } catch (e) {}
        }
        if (typeof value.seconds === 'number') {
            return Number(value.seconds) * 1000;
        }
        return 0;
    }

    function normalizeControlEntry(id, raw) {
        if (!raw) return null;
        var qid = normalizeQuadrantId(id);
        if (!qid) return null;
        if (!quadrantInPerimeter(qid)) return null;
        var cap = capitalOwnerFor(qid);
        var tiles = normalizeTiles(raw.tiles);
        if (tiles) tiles = sanitizeTilesFor(qid, tiles);
        var summary = tileSummary(tiles);
        var macroFaction = normalizeFaction(raw.faction);
        var faction = cap || (tiles ? summary.majority : macroFaction);
        if (!cap && !tiles && !faction) return null;
        return ensureTiles({
            quadrantId: qid,
            faction: faction || null,
            dominant: cap || normalizeFaction(raw.dominant) || summary.dominant || faction || null,
            points: Math.max(0, Math.round(Number(raw.points) || 0)),
            contested: cap ? false : raw.contested === true,
            tiles: tiles,
            tileCounts: cap ? tileCounts(seedTiles(cap)) : summary.counts,
            seasonId: raw.seasonId || null,
            defense: raw.defense || null,
            updatedAt: raw.updatedAt || null,
            source: raw.source || 'local'
        });
    }

    // En modo local (sin Functions/emulador) el FPS puede reclamar tiles y
    // persistirlos para que el mapa del sitio los lea en la misma máquina.
    // En producción el servidor es autoridad y este override nunca se escribe.
    function saveLocalControl(quadrantId, control) {
        var id = normalizeQuadrantId(quadrantId);
        if (!id || !control) return null;
        if (!quadrantInPerimeter(id)) return null;
        var cap = capitalOwnerFor(id);
        var tiles = normalizeTiles(control.tiles);
        if (cap) {
            var capOwner = cap;
            var capRaw = tiles;
            tiles = seedTiles(capOwner);
            if (capRaw) {
                for (var i = 0; i < TILES; i++) {
                    if (capRaw[i] && normalizeFaction(capRaw[i].f) === capOwner) {
                        tiles[i].p = Math.max(0, Math.round(Number(capRaw[i].p) || 0));
                    }
                }
            }
        } else if (tiles) {
            tiles = sanitizeTilesFor(id, tiles);
        }
        var summary = tileSummary(tiles);
        var map = readLocalControls();
        map[id] = {
            quadrantId: id,
            faction: cap || (tiles ? summary.majority : normalizeFaction(control.faction)),
            dominant: cap || normalizeFaction(control.dominant) || summary.dominant || null,
            points: cap ? (tiles ? tiles.reduce(function (sum, t) { return sum + ((t && t.p) || 0); }, 0) : 0)
                : Math.max(0, Math.round(Number(control.points) || 0)),
            contested: cap ? false : control.contested === true,
            tiles: tiles,
            tileCounts: summary.counts,
            seasonId: control.seasonId || null,
            defense: control.defense || null,
            updatedAt: Date.now(),
            source: 'local'
        };
        writeLocalControls(map);
        return map[id];
    }

    function clearLocalControl(quadrantId) {
        var id = normalizeQuadrantId(quadrantId);
        if (!id) return;
        var map = readLocalControls();
        delete map[id];
        writeLocalControls(map);
    }

    function clearLocalControls() {
        writeLocalControls({});
    }

    function preferNewer(local, server) {
        if (!local) return server;
        if (!server) return local;
        var localTs = timestampMs(local.updatedAt);
        var serverTs = timestampMs(server.updatedAt);
        return localTs > serverTs ? local : server;
    }

    function controlFromDoc(quadrantId, data, fallbackFaction) {
        var qid = normalizeQuadrantId(quadrantId) || quadrantId;
        if (!data) return fallbackControl(qid, fallbackFaction);
        // Un documento legacy de la grilla 8x8 no describe este sector 4x4.
        // Se usa el fallback del mapa hasta que el servidor lo migre.
        if (!data.tiles && data.schema !== 2) {
            return fallbackControl(qid, fallbackFaction);
        }
        var control = data.control || {};
        var cap = capitalOwnerFor(qid);
        var tiles = normalizeTiles(data.tiles);
        if (tiles) tiles = sanitizeTilesFor(qid, tiles);
        var summary = tileSummary(tiles);
        var faction = cap || (tiles ? summary.majority : normalizeFaction(control.faction));
        if (!faction && !tiles) faction = cap || null;
        var points = Number(control.points);
        return ensureTiles({
            quadrantId: qid,
            faction: faction || null,
            dominant: cap || normalizeFaction(control.dominant) || summary.dominant || faction || null,
            points: isFinite(points) ? Math.max(0, Math.round(points)) : 0,
            contested: cap ? false : (control.contested === true ||
                !!(summary.counts && Object.keys(summary.counts).length > 1)),
            tiles: tiles,
            tileCounts: summary.counts,
            seasonId: control.seasonId || null,
            defense: data.defense || { anchorHp: 240, npcTier: 1 },
            updatedAt: control.updatedAt || null,
            source: 'firestore'
        });
    }

    // Lee el estado de un cuadrante. Siempre resuelve: si no hay Firebase o
    // el documento no existe, devuelve el control provisorio del mapa.
    function localFor(id) {
        var map = readLocalControls();
        return normalizeControlEntry(id, map && map[id]);
    }

    function load(quadrantId, fallbackFaction) {
        var id = normalizeQuadrantId(quadrantId);
        if (!id) return Promise.resolve(null);
        if (!quadrantInPerimeter(id)) return Promise.resolve(null);
        var local = localFor(id);
        var db = firestore();
        if (!db) return Promise.resolve(preferNewer(local, fallbackControl(id, fallbackFaction)));
        return db.collection('quadrants').doc(id).get()
            .then(function (snap) {
                var server = controlFromDoc(id, snap.exists ? snap.data() : null, fallbackFaction);
                return preferNewer(local, server);
            })
            .catch(function () {
                return preferNewer(local, fallbackControl(id, fallbackFaction));
            });
    }

    // Lee todos los sectores con control persistido. El mapa lo usa para
    // pintar el estado real; los sectores sin documento quedan neutros y no
    // cuestan lecturas. El tope cubre los 903 sectores del atlas.
    function loadAll() {
        var locals = readLocalControls();
        var localMap = {};
        Object.keys(locals || {}).forEach(function (id) {
            var entry = normalizeControlEntry(id, locals[id]);
            if (entry) localMap[id] = entry;
        });
        function mergeLocals(map) {
            Object.keys(localMap).forEach(function (id) {
                map[id] = preferNewer(localMap[id], map[id] || null);
            });
            return map;
        }
        var db = firestore();
        if (!db) return Promise.resolve(mergeLocals({}));
        return db.collection('quadrants').limit(1000).get()
            .then(function (snapshot) {
                var map = {};
                snapshot.forEach(function (doc) {
                    var data = doc.data() || {};
                    var control = data.control || {};
                    var tiles = normalizeTiles(data.tiles);
                    // Documentos de la grilla 8x8 anterior no comparten
                    // geometría con los sectores 4x4: no se pintan para no
                    // mostrar control en el lugar equivocado. El servidor los
                    // migra cuando alguien entra a ese sector.
                    if (!tiles && data.schema !== 2) return;
                    var summary = tileSummary(tiles);
                    var macroFaction = normalizeFaction(control.faction);
                    var faction = tiles ? summary.majority : macroFaction;
                    if (!tiles && !faction) return;
                    map[doc.id] = {
                        quadrantId: doc.id,
                        faction: faction || null,
                        dominant: normalizeFaction(control.dominant) || summary.dominant || faction || null,
                        points: Math.max(0, Math.round(Number(control.points) || 0)),
                        contested: control.contested === true,
                        tiles: tiles,
                        tileCounts: summary.counts,
                        seasonId: control.seasonId || null,
                        defense: data.defense || null,
                        updatedAt: control.updatedAt || null
                    };
                });
                return mergeLocals(map);
            })
            .catch(function () { return mergeLocals({}); });
    }

    function callable(name) {
        var fns = functions();
        if (!fns || typeof fns.httpsCallable !== 'function') return null;
        try { return fns.httpsCallable(name); } catch (e) { return null; }
    }

    // Consulta el estado de cuadrante. El servidor valida bando, cuadrante y
    // devuelve la semilla y el estado autoritativo sin crear sesiones.
    // Nunca lanza: si falla, el FPS sigue en modo local.
    function startSession(opts) {
        opts = opts || {};
        var id = normalizeQuadrantId(opts.quadrantId);
        if (!id) return Promise.resolve(null);
        var call = callable('startGameSession');
        if (!call) return Promise.resolve(null);
        var payload = {
            quadrantId: id,
            gameId: opts.gameId || 'fps',
            mode: opts.mode === 'defend' ? 'defend' : 'attack',
            owner: normalizeFaction(opts.owner)
        };
        var tile = normalizeTile(opts.tile);
        if (tile != null) payload.tile = tile;
        return call(payload).then(function (result) {
            return result && result.data ? result.data : null;
        }).catch(function (error) {
            if (global.console && console.warn) {
                console.warn('No se pudo consultar el estado del cuadrante:', error);
            }
            return null;
        });
    }

    // Reporta un evento de territorio. El servidor decide si la captura
    // cambia el dueño del tile. Devuelve el estado nuevo o null si falló.
    function report(opts) {
        opts = opts || {};
        var id = normalizeQuadrantId(opts.quadrantId);
        if (!id) return Promise.resolve(null);
        var call = callable('reportTerritoryEvent');
        if (!call) return Promise.resolve(null);
        var payload = {
            quadrantId: id,
            type: opts.type === 'defend_anchor' ? 'defend_anchor' : 'capture_anchor'
        };
        if (opts.via) payload.via = String(opts.via) === 'anchor' ? 'anchor' : 'channel';
        var tile = normalizeTile(opts.tile);
        if (tile != null) payload.tile = tile;
        return call(payload).then(function (result) {
            return result && result.data ? result.data : null;
        }).catch(function (error) {
            // Cooldowns del servidor (defensa 5 min, captura 60 s): son
            // rechazos esperados, no errores. Se avisan en una línea sin el
            // objeto Error (nada de stack en consola) y quedan registrados
            // para que el host no reintente hasta que venzan.
            var code = error && error.code;
            var message = (error && error.message) || '';
            var waitMatch = /esperá\s+(\d+)\s*s/.exec(message);
            var waitS = waitMatch ? Number(waitMatch[1]) : 0;
            var benign = code === 'functions/resource-exhausted' ||
                code === 'resource-exhausted' ||
                /esperá\s+\d+\s*s|período de gracia|en curso/i.test(message);
            if (global.console && console.warn) {
                if (benign) {
                    console.warn('Territorio: ' + message);
                } else {
                    console.warn('No se pudo reportar el evento de cuadrante:', error);
                }
            }
            // El host lo lee para mostrar el motivo real (cooldown, candado…).
            try {
                global.__lagrietaTerritoryError = {
                    code: code,
                    message: message,
                    waitS: waitS,
                    benign: benign
                };
                if (benign && waitS > 0 && opts.type === 'defend_anchor') {
                    localStorage.setItem('lagrieta_defendCooldownUntil',
                        String(Date.now() + waitS * 1000));
                }
            } catch (e) {}
            return null;
        });
    }

    global.LaGrietaTerritory = {
        VERSION: VERSION,
        TILES: TILES,
        FACTION_KEYS: FACTION_KEYS,
        FACTION_LABELS: FACTION_LABELS,
        BAND_TO_FACTION: BAND_TO_FACTION,
        normalizeFaction: normalizeFaction,
        factionFromBand: factionFromBand,
        normalizeQuadrantId: normalizeQuadrantId,
        normalizeTile: normalizeTile,
        normalizeTiles: normalizeTiles,
        tileCounts: tileCounts,
        fallbackControl: fallbackControl,
        load: load,
        loadAll: loadAll,
        startSession: startSession,
        report: report,
        saveLocalControl: saveLocalControl,
        clearLocalControl: clearLocalControl,
        clearLocalControls: clearLocalControls
    };
})(typeof window !== 'undefined' ? window : globalThis);

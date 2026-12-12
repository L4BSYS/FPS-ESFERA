// gameRegistry.js
//
// Manifiesto único de juegos de La Grieta. Toma los datos visibles de
// gameCatalog.js y les agrega el contrato que necesita el host de mundos:
// modos, jugadores, capacidades, plantillas y scoring.
//
// El cliente puede leer esto; el servidor mantiene su propia whitelist en
// functions/index.js. Este archivo no es autoridad de recompensas.
//
// Depende de gameCatalog.js (cargarlo antes).

(function (global) {
    'use strict';

    var VERSION = 1;

    // Contrato por juego canónico. Lo visible (título, era, URL) sigue
    // viviendo en gameCatalog.js para no duplicarlo.
    var CONTRACTS = {
        intro: {
            version: '1.0.0',
            modes: ['solo'],
            minPlayers: 1,
            maxPlayers: 1,
            capabilities: ['score', 'missions'],
            templates: ['arcade-run'],
            scoring: { maxScore: 1000000, influenceWeight: 0 }
        },
        fps: {
            version: '1.0.0',
            modes: ['solo', 'coop'],
            minPlayers: 1,
            maxPlayers: 5,
            capabilities: ['score', 'missions', 'worldState', 'inventory', 'building'],
            templates: ['fps-base', 'fps-arena', 'hub-plaza'],
            scoring: { maxScore: 100000000, influenceWeight: 0.01 }
        }
    };

    function catalog() {
        return global.LaGrietaGameCatalog || { GAMES: [] };
    }

    function list() {
        var games = catalog().GAMES || [];
        return games.map(function (game) {
            var contract = CONTRACTS[game.id] || {};
            return {
                id: game.id,
                title: game.title,
                era: game.era,
                eraLabel: game.eraLabel,
                blurb: game.blurb,
                how: game.how,
                status: game.status || 'live',
                accent: contract.accent || game.accent,

                // Contrato de host
                version: contract.version || '1.0.0',
                entry: game.url,
                modes: contract.modes || ['solo'],
                minPlayers: contract.minPlayers || 1,
                maxPlayers: contract.maxPlayers || 1,
                capabilities: contract.capabilities || (game.scoring ? ['score'] : []),
                templates: contract.templates || [],
                scoring: game.scoring ? (contract.scoring || null) : null
            };
        });
    }

    function byId(id) {
        var games = list();
        for (var i = 0; i < games.length; i++) {
            if (games[i].id === id) return games[i];
        }
        return null;
    }

    function templateById(templateId) {
        var games = list();
        for (var i = 0; i < games.length; i++) {
            if (games[i].templates.indexOf(templateId) !== -1) return games[i];
        }
        return null;
    }

    // Construye la URL de lanzamiento con parámetros de mundo/escena/sesión.
    function urlFor(id, params) {
        var game = byId(id);
        if (!game || !game.entry) return null;
        var query = [];
        Object.keys(params || {}).forEach(function (key) {
            var value = params[key];
            if (value === null || value === undefined || value === '') return;
            query.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
        });
        if (!query.length) return game.entry;
        return game.entry + (game.entry.indexOf('?') === -1 ? '?' : '&') + query.join('&');
    }

    global.LaGrietaGameRegistry = {
        VERSION: VERSION,
        contracts: CONTRACTS,
        list: list,
        byId: byId,
        templateById: templateById,
        urlFor: urlFor
    };
})(window);

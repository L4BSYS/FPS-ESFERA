// gameCatalog.js
//
// Catálogo de juegos y eras de La Grieta. Lo usan el home y el admin.
// Cada juego tiene una era, un bando "dueño" del tono visual y una forma de
// aportar influencia a la línea temporal global.

(function (global) {
    'use strict';

    var registry = global.LaGrietaFactions;
    if (!registry) {
        console.warn('gameCatalog.js: factions.js no está cargado aún; catálogo degradado.');
        registry = { FACTIONS: {} };
    }

    var FACTIONS = registry.FACTIONS || {};

    var GAMES = [
        {
            id: 'intro',
            title: 'CheMario',
            era: '2096',
            eraLabel: 'UNIFEDERALES',
            accent: 'peronia',
            url: 'games/intro/',
            blurb: 'El último salto del peronismo pixelado. Corré, juntá y ' +
                'sobreviví para que el milagro llegue al conurbano.',
            how: 'Tu mejor run empuja a tu bando y deja huella en la tabla.',
            scoring: true,
            status: 'live'
        },
        {
            id: 'fps',
            title: 'FPS: Conurbano Cósmico',
            era: '2666',
            eraLabel: 'FRANJA DEGRASSA',
            accent: 'franjaDegrassa',
            url: 'games/FPS/?v=61',
            blurb: 'El conurbano llegó al espacio. Supervivencia, bases y ' +
                'pruebas de tiempo en un mundo que ya no da.',
            how: 'Completar una prueba de tiempo aporta caos a la grieta.',
            scoring: true,
            status: 'live'
        }
    ];

    function byId(id) {
        for (var i = 0; i < GAMES.length; i++) {
            if (GAMES[i].id === id) return GAMES[i];
        }
        return null;
    }

    function faction(key) {
        return FACTIONS[key] || null;
    }

    global.LaGrietaGameCatalog = {
        FACTIONS: FACTIONS,
        GAMES: GAMES,
        byId: byId,
        faction: faction
    };
})(window);

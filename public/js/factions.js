// factions.js
//
// Fuente única de la paleta, etiquetas y mapeo de regiones de La Grieta.
// Lo cargan como script clásico el mapa y el catálogo de juegos, y también
// lo importa factionService.js como efecto de lado para el gate del sitio.
//
// Las claves y colores deben coincidir con functions/index.js.
// Si este archivo se ejecuta dos veces (script clásico + módulo), el guard
// deja la primera definición intacta.

(function (global) {
    'use strict';

    if (global.LaGrietaFactions) return;

    var VERSION = 1;

    // color: uso general en UI y canvas (tema claro).
    // colorDark: variante con más luminosidad para fondos oscuros.
    var FACTIONS = {
        peronia: {
            key: 'peronia',
            label: 'Peronia',
            short: 'P',
            color: '#c23b22',
            colorDark: '#e0604a',
            emoji: '\u270A',
            copy: 'Pueblo, lealtad, milagro colectivo'
        },
        chetoslovakia: {
            key: 'chetoslovakia',
            label: 'Chetoslovaquia',
            short: 'C',
            color: '#2f6fed',
            colorDark: '#5b8ff5',
            emoji: '\uD83C\uDFE2',
            copy: 'Privilegio, orden, living con vista'
        },
        franjaDegrassa: {
            key: 'franjaDegrassa',
            label: 'Franja Degrassa',
            short: 'D',
            color: '#c9a227',
            colorDark: '#e0b93f',
            emoji: '\u26A1',
            copy: 'Caos, conurbano cósmico, el sistema no da'
        }
    };

    var FACTION_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];

    // Región del mapa (REG de mapa/index.html) -> clave de facción.
    var REGION_FACTION = {
        1: 'peronia',
        2: 'franjaDegrassa',
        3: 'chetoslovakia'
    };

    var REGION_LABELS = {
        0: 'Mar',
        1: 'Peronia',
        2: 'Franja Degrassa',
        3: 'Chetoslovaquia'
    };

    function byKey(key) {
        if (!key) return null;
        return FACTIONS[key] || null;
    }

    function normalize(value) {
        if (!value || typeof value !== 'string') return null;
        var trimmed = value.trim();
        if (FACTIONS[trimmed]) return trimmed;
        var lower = trimmed.toLowerCase();
        for (var i = 0; i < FACTION_KEYS.length; i++) {
            if (FACTION_KEYS[i].toLowerCase() === lower) return FACTION_KEYS[i];
        }
        return null;
    }

    // Acepta una clave de facción o un número de región.
    function forRegion(reg) {
        if (typeof reg === 'string' && FACTIONS[reg]) return FACTIONS[reg];
        var key = REGION_FACTION[Number(reg)];
        return key ? FACTIONS[key] : null;
    }

    function color(keyOrRegion, theme) {
        var faction = forRegion(keyOrRegion);
        if (!faction) return null;
        return theme === 'dark' ? faction.colorDark : faction.color;
    }

    function labelForRegion(reg) {
        return REGION_LABELS[Number(reg)] || REGION_LABELS[0];
    }

    global.LaGrietaFactions = {
        VERSION: VERSION,
        FACTIONS: FACTIONS,
        FACTION_KEYS: FACTION_KEYS,
        REGION_FACTION: REGION_FACTION,
        REGION_LABELS: REGION_LABELS,
        byKey: byKey,
        normalize: normalize,
        forRegion: forRegion,
        color: color,
        labelForRegion: labelForRegion
    };
})(window);

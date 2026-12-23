/*
 * CheMario - bandos canónicos de La Grieta.
 */
var CHEMARIO_FACTIONS = {
    peronia: {
        key: 'peronia',
        label: 'Peronia',
        short: 'P',
        color: '#c23b22',
        emoji: '\uD83D\uDFE5'
    },
    chetoslovakia: {
        key: 'chetoslovakia',
        label: 'Chetoslovaquia',
        short: 'C',
        color: '#2f6fed',
        emoji: '\uD83D\uDFE6'
    },
    franjaDegrassa: {
        key: 'franjaDegrassa',
        label: 'Franja Degrassa',
        short: 'D',
        color: '#c9a227',
        emoji: '\uD83D\uDFE8'
    }
};

var CHEMARIO_FACTION_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];

function cheMarioFaction(key) {
    return CHEMARIO_FACTIONS[key] || null;
}

function cheMarioNormalizeFaction(value) {
    if (!value || typeof value !== 'string') return null;
    var trimmed = value.trim();
    if (CHEMARIO_FACTIONS[trimmed]) return trimmed;
    var lower = trimmed.toLowerCase();
    for (var i = 0; i < CHEMARIO_FACTION_KEYS.length; i++) {
        var key = CHEMARIO_FACTION_KEYS[i];
        if (key.toLowerCase() === lower) return key;
    }
    return null;
}

function cheMarioFactionClass(key) {
    var faction = cheMarioNormalizeFaction(key);
    return faction ? 'faction-' + faction : 'faction-unknown';
}

function cheMarioEscapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cheMarioFactionBadge(key) {
    var faction = cheMarioFaction(key);
    if (!faction) {
        return '<span class="faction-badge faction-unknown" title="Sin bando">?</span>';
    }
    return '<span class="faction-badge ' + cheMarioFactionClass(faction.key) +
        '" title="' + cheMarioEscapeHtml(faction.label) + '">' +
        faction.short + '</span>';
}

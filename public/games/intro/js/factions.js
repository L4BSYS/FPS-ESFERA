/*
 * CheMario - influencia por bando.
 *
 * La lealtad del jugador (users/{uid}.alignment) se lleva la mayor parte del
 * poder de la run. El estilo de la run reparte el resto entre los tres bandos.
 *
 * Constantes ajustables:
 *   loyaltyShare = 0.6  -> 60% del poder va al bando del jugador.
 *   styleShare   = 0.4  -> 40% se reparte según el estilo de la run.
 *   levelPower   = 10   -> cada nivel aporta 10 puntos de poder.
 *
 * Señales de estilo:
 *   monedas (score - kills)  -> chetoslovakia (status / living)
 *   kills                    -> franjaDegrassa (violencia / caos)
 *   vidas sobrantes + nivel  -> peronia (cuidado colectivo / aguante)
 *   tiempo extremo sin avance -> franjaDegrassa leve (cuarentena eterna)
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

var CHEMARIO_INFLUENCE = {
    loyaltyShare: 0.6,
    styleShare: 0.4,
    levelPower: 10,
    maxPower: 1000000,
    coinWeight: 1,
    killWeight: 1.25,
    lifeWeight: 8,
    levelWeight: 6,
    idleTimeSeconds: 300,
    idleMaxLevel: 1,
    idleMaxKills: 5,
    idleMaxCoins: 10,
    idleMaxLives: 1,
    idleTimePenalty: 30
};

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

function cheMarioNum(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) return (fallback == null ? 0 : fallback);
    return n;
}

function cheMarioRunStats(run) {
    run = run || {};
    return {
        score: Math.max(0, cheMarioNum(run.score, 0)),
        kills: Math.max(0, cheMarioNum(run.kills, 0)),
        lives: Math.max(0, cheMarioNum(run.lives, 0)),
        time: Math.max(0, cheMarioNum(run.time, 0)),
        level: Math.max(0, cheMarioNum(run.level, 0)),
        checkpoint: Math.max(0, cheMarioNum(run.checkpoint, 0))
    };
}

function cheMarioStyleVector(run) {
    var stats = cheMarioRunStats(run);
    var coinsProxy = Math.max(0, stats.score - stats.kills);
    var raw = {
        peronia: Math.max(0, stats.lives - 1) * CHEMARIO_INFLUENCE.lifeWeight +
            stats.level * CHEMARIO_INFLUENCE.levelWeight,
        chetoslovakia: coinsProxy * CHEMARIO_INFLUENCE.coinWeight,
        franjaDegrassa: stats.kills * CHEMARIO_INFLUENCE.killWeight
    };

    var idle = stats.time >= CHEMARIO_INFLUENCE.idleTimeSeconds &&
        stats.level <= CHEMARIO_INFLUENCE.idleMaxLevel &&
        stats.kills <= CHEMARIO_INFLUENCE.idleMaxKills &&
        stats.lives <= CHEMARIO_INFLUENCE.idleMaxLives &&
        coinsProxy <= CHEMARIO_INFLUENCE.idleMaxCoins;
    if (idle) raw.franjaDegrassa += CHEMARIO_INFLUENCE.idleTimePenalty;

    var total = raw.peronia + raw.chetoslovakia + raw.franjaDegrassa;
    var vector = { peronia: 0, chetoslovakia: 0, franjaDegrassa: 0 };
    if (total > 0) {
        for (var i = 0; i < CHEMARIO_FACTION_KEYS.length; i++) {
            var key = CHEMARIO_FACTION_KEYS[i];
            vector[key] = raw[key] / total;
        }
    }

    return {
        raw: raw,
        vector: vector,
        coinsProxy: coinsProxy,
        total: total,
        idle: idle
    };
}

function cheMarioPower(run) {
    var stats = cheMarioRunStats(run);
    var power = stats.score + stats.level * CHEMARIO_INFLUENCE.levelPower;
    return Math.min(CHEMARIO_INFLUENCE.maxPower, Math.round(power));
}

function cheMarioComputeInfluence(run, alignment) {
    var faction = cheMarioNormalizeFaction(alignment);
    var power = cheMarioPower(run);
    var style = cheMarioStyleVector(run);
    var influence = { peronia: 0, chetoslovakia: 0, franjaDegrassa: 0 };
    var loyalty = power * CHEMARIO_INFLUENCE.loyaltyShare;
    var stylePower = power * CHEMARIO_INFLUENCE.styleShare;

    if (faction) influence[faction] += loyalty;
    for (var i = 0; i < CHEMARIO_FACTION_KEYS.length; i++) {
        var key = CHEMARIO_FACTION_KEYS[i];
        influence[key] += stylePower * style.vector[key];
    }
    for (var j = 0; j < CHEMARIO_FACTION_KEYS.length; j++) {
        var k = CHEMARIO_FACTION_KEYS[j];
        influence[k] = Math.max(0, Math.round(influence[k]));
    }

    return {
        power: power,
        style: style,
        influence: influence,
        alignment: faction
    };
}

function cheMarioInfluenceDelta(next, previous) {
    next = next || {};
    previous = previous || {};
    var delta = { peronia: 0, chetoslovakia: 0, franjaDegrassa: 0 };
    for (var i = 0; i < CHEMARIO_FACTION_KEYS.length; i++) {
        var key = CHEMARIO_FACTION_KEYS[i];
        delta[key] = Math.max(0, Math.round(
            cheMarioNum(next[key], 0) - cheMarioNum(previous[key], 0)
        ));
    }
    return delta;
}

function cheMarioInfluenceText(influence) {
    influence = influence || {};
    return 'P+' + cheMarioNum(influence.peronia, 0) +
        '  C+' + cheMarioNum(influence.chetoslovakia, 0) +
        '  D+' + cheMarioNum(influence.franjaDegrassa, 0);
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

function cheMarioStyleExplanation(run) {
    var style = cheMarioStyleVector(run);
    if (style.idle) {
        return 'tiempo extremo sin progreso \u2192 cuarentena degrassa';
    }
    if (style.total <= 0) {
        return 'run sin señales de estilo: todo va a tu bando';
    }
    var winner = null;
    var best = -1;
    for (var i = 0; i < CHEMARIO_FACTION_KEYS.length; i++) {
        var key = CHEMARIO_FACTION_KEYS[i];
        if (style.raw[key] > best) {
            best = style.raw[key];
            winner = key;
        }
    }
    if (winner === 'chetoslovakia') {
        return 'monedas altas \u2192 leak cheto';
    }
    if (winner === 'franjaDegrassa') {
        return 'kills altos \u2192 caos degrassa';
    }
    if (winner === 'peronia') {
        return 'vidas y progreso \u2192 aguante peronio';
    }
    return '';
}

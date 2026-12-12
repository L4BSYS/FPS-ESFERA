// home.js
//
// Home de La Grieta: estado global de influencia + acceso al FPS.
// Se inyecta dentro de #content, así que todo se renderiza a mano y se
// re-renderiza cuando cambia el login o el bando.

(function (global) {
    'use strict';

    var root = null;

    function catalog() {
        return global.LaGrietaGameCatalog || { GAMES: [], FACTIONS: {} };
    }

    function factionsApi() {
        return global.LaGrietaFactions || null;
    }

    function influenceApi() {
        return global.LaGrietaInfluence || null;
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatNumber(value) {
        var n = Number(value) || 0;
        try {
            return n.toLocaleString('es-AR');
        } catch (e) {
            return String(Math.round(n));
        }
    }

    function formatPercent(part, total) {
        if (!total) return '0%';
        return Math.round((part / total) * 100) + '%';
    }

    function currentUser() {
        try {
            return firebase.auth().currentUser;
        } catch (e) {
            return null;
        }
    }

    function factionMeta(key) {
        return catalog().FACTIONS[key] || null;
    }

    function keyOfAlignment(value) {
        if (!value) return null;
        var key = String(value).trim();
        if (catalog().FACTIONS[key]) return key;
        var lower = key.toLowerCase();
        var keys = Object.keys(catalog().FACTIONS);
        for (var i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === lower) return keys[i];
        }
        return null;
    }

    /* ------------------------------------------------------------------ */
    /* Influencia global                                                   */
    /* ------------------------------------------------------------------ */

    function renderInfluence(data) {
        var factions = catalog().FACTIONS;
        var keys = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
        var totals = {};
        var sum = 0;
        for (var i = 0; i < keys.length; i++) {
            totals[keys[i]] = Math.max(0, Number(data && data[keys[i]]) || 0);
            sum += totals[keys[i]];
        }

        var stack = document.getElementById('influence-stack');
        var legend = document.getElementById('influence-legend');
        var leading = document.getElementById('influence-leading');
        var updated = document.getElementById('influence-updated');

        if (stack) {
            if (!sum) {
                stack.innerHTML = '<span class="is-empty"></span>';
            } else {
                stack.innerHTML = keys.map(function (key) {
                    var faction = factions[key];
                    var width = (totals[key] / sum) * 100;
                    return '<span style="width:' + width.toFixed(2) +
                        '%;background:' + faction.color + '" title="' +
                        escapeHtml(faction.label) + ': ' +
                        formatNumber(totals[key]) + '"></span>';
                }).join('');
            }
        }

        if (legend) {
            legend.innerHTML = keys.map(function (key) {
                var faction = factions[key];
                return '<div class="influence-row">' +
                    '<span class="influence-dot" style="background:' +
                    faction.color + '"></span>' +
                    '<span class="influence-row-name">' +
                    escapeHtml(faction.label) + '</span>' +
                    '<span class="influence-row-pct">' +
                    formatPercent(totals[key], sum) + '</span>' +
                    '<span class="influence-row-value">' +
                    formatNumber(totals[key]) + '</span>' +
                    '</div>';
            }).join('');
        }

        if (leading) {
            var leadKey = data && data.leading ? keyOfAlignment(data.leading) : null;
            if (sum > 0 && leadKey) {
                var leadFaction = factions[leadKey];
                leading.innerHTML = 'Va ganando <strong class="influence-faction-' +
                    leadKey + '">' + escapeHtml(leadFaction.label) +
                    '</strong> con ' + formatNumber(totals[leadKey]) +
                    ' de influencia. Cada partida puede darlo vuelta.';
            } else {
                leading.innerHTML = 'Todavía no hay influencia registrada. ' +
                    'La primera partida decide quién arranca arriba.';
            }
        }

        if (updated) {
            var millis = data && data.updatedAt && data.updatedAt.toMillis ?
                data.updatedAt.toMillis() : null;
            updated.textContent = millis ?
                'Actualizado ' + new Date(millis).toLocaleString('es-AR') :
                '';
        }
    }

    function loadInfluence() {
        if (!influenceApi() || !global.firebase) {
            renderInfluence({});
            return Promise.resolve({});
        }
        return influenceApi().getInfluence()
            .then(function (data) {
                renderInfluence(data || {});
                return data || {};
            })
            .catch(function (error) {
                console.warn('No se pudo leer la influencia global:', error);
                renderInfluence({});
                return {};
            });
    }

    /* ------------------------------------------------------------------ */
    /* Contexto del jugador                                                */
    /* ------------------------------------------------------------------ */

    function loadContext() {
        var user = currentUser();
        if (!user) {
            return Promise.resolve({
                signedIn: false,
                uid: null,
                alignment: null,
                state: null
            });
        }
        var api = factionsApi();
        var statePromise = api ?
            api.loadFactionState(user.uid, true) :
            Promise.resolve({ alignment: null });

        return statePromise.then(function (state) {
            return {
                signedIn: true,
                uid: user.uid,
                alignment: keyOfAlignment(state && state.alignment),
                state: state
            };
        }).catch(function (error) {
            console.warn('No se pudo leer el bando:', error);
            return {
                signedIn: true,
                uid: user.uid,
                alignment: null,
                state: null,
                error: true
            };
        });
    }

    /* ------------------------------------------------------------------ */
    /* Acciones                                                            */
    /* ------------------------------------------------------------------ */

    function openLogin() {
        if (global.LaGrietaApp && typeof global.LaGrietaApp.openLogin === 'function') {
            global.LaGrietaApp.openLogin();
            return;
        }
        var loginLink = document.getElementById('nav-play');
        if (loginLink) loginLink.click();
    }

    function openGate() {
        var api = factionsApi();
        if (api && typeof api.openFactionGate === 'function') {
            api.openFactionGate();
        }
    }

    function openGame() {
        if (global.LaGrietaApp && typeof global.LaGrietaApp.openGame === 'function') {
            global.LaGrietaApp.openGame();
            return;
        }
        window.location.href = 'games/FPS/';
    }

    /* ------------------------------------------------------------------ */
    /* CTA del hero                                                        */
    /* ------------------------------------------------------------------ */

    function renderCta(ctx) {
        var cta = document.getElementById('home-cta');
        if (!cta) return;

        if (!ctx.signedIn) {
            cta.innerHTML =
                '<button type="button" class="btn btn-warning" id="home-login">' +
                'INGRESAR</button>' +
                '<span class="home-cta-note">Para entrar al FPS y empujar la ' +
                'grieta necesitás cuenta. El login es rápido y el bando se ' +
                'elige una sola vez.</span>';
            var loginBtn = document.getElementById('home-login');
            if (loginBtn) loginBtn.addEventListener('click', openLogin);
            return;
        }

        if (ctx.error) {
            cta.innerHTML =
                '<button type="button" class="btn btn-warning" id="home-retry">' +
                'REINTENTAR</button>' +
                '<span class="home-cta-note">No pudimos leer tu bando. ' +
                'Revisá la conexión y probá de nuevo.</span>';
            var retryBtn = document.getElementById('home-retry');
            if (retryBtn) retryBtn.addEventListener('click', refresh);
            return;
        }

        if (!ctx.alignment) {
            cta.innerHTML =
                '<button type="button" class="btn btn-warning" id="home-choose">' +
                'ELEGIR MI BANDO</button>' +
                '<span class="home-cta-note">Ya estás adentro. Falta el paso ' +
                'más importante: elegir de qué lado de la grieta jugás.</span>';
            var chooseBtn = document.getElementById('home-choose');
            if (chooseBtn) chooseBtn.addEventListener('click', openGate);
            return;
        }

        var faction = factionMeta(ctx.alignment);
        cta.innerHTML =
            '<button type="button" class="home-play" id="home-play">' +
            '<i class="fa fa-play" aria-hidden="true"></i> JUGAR</button>' +
            '<span class="home-cta-faction">' +
            '<span class="faction-badge faction-' + ctx.alignment + '">' +
            (faction ? faction.short : '?') + '</span>' +
            '<strong>Jugás para ' + escapeHtml(faction ? faction.label : '') +
            '</strong></span>' +
            '<span class="home-cta-note">Entrás directo al FPS: el sitio se ' +
            'oculta y volvés desde el menú del juego.</span>';
        var playBtn = document.getElementById('home-play');
        if (playBtn) playBtn.addEventListener('click', openGame);
    }

    /* ------------------------------------------------------------------ */
    /* Mapa del home                                                       */
    /* ------------------------------------------------------------------ */

    var mapAdmin = false;

    function mapUrl(focus) {
        var url = 'mapa/?embed=1&v=6';
        if (mapAdmin) url += '&admin=1';
        if (focus) url += '&focus=' + encodeURIComponent(focus);
        return url;
    }

    // Los ids y coordenadas técnicas sólo se muestran a administradores.
    // El mapa arranca sin ellas y el padre le avisa cuando corresponde.
    function syncMapAdmin() {
        var api = global.LaGrietaApp;
        if (!api || typeof api.isAdmin !== 'function') return;
        api.isAdmin().then(function (admin) {
            if (!admin || mapAdmin) return;
            mapAdmin = true;
            var frame = document.getElementById('home-map-frame');
            if (!frame) return;
            var src = frame.getAttribute('src') || 'mapa/?embed=1&v=6';
            if (src.indexOf('admin=1') !== -1) return;
            frame.src = src + (src.indexOf('?') === -1 ? '?' : '&') + 'admin=1';
        });
    }

    function bindMap() {
        var frame = document.getElementById('home-map-frame');
        if (!frame || frame.dataset.bound === '1') return;
        frame.dataset.bound = '1';
        var chips = document.querySelectorAll('.home-map-chip');
        for (var i = 0; i < chips.length; i++) {
            chips[i].addEventListener('click', function () {
                var focus = this.getAttribute('data-focus');
                var game = this.getAttribute('data-game');
                for (var j = 0; j < chips.length; j++) {
                    chips[j].classList.toggle('is-active', chips[j] === this);
                }
                // Los lugares jugables abren la escena; el resto sólo enfoca
                // el mapa para leer su ficha.
                if (game && window.LaGrietaApp && window.LaGrietaApp.playGame) {
                    var launch = {
                        place: this.getAttribute('data-place') || '',
                        from: 'home'
                    };
                    var quadrant = this.getAttribute('data-quadrant');
                    if (quadrant) launch.quadrant = quadrant;
                    var owner = this.getAttribute('data-owner');
                    if (owner) launch.owner = owner;
                    var env = this.getAttribute('data-env');
                    if (env) launch.env = env;
                    window.LaGrietaApp.playGame(game, launch);
                    return;
                }
                if (!focus) return;
                frame.src = mapUrl(focus);
            });
        }
    }

    /* ------------------------------------------------------------------ */
    /* Ciclo de vida                                                       */
    /* ------------------------------------------------------------------ */

    function refresh() {
        root = document.getElementById('home-root');
        if (!root) return Promise.resolve();
        bindMap();
        syncMapAdmin();
        // El CTA no espera a Firestore: el botón JUGAR aparece al toque.
        var context = loadContext().then(function (ctx) {
            renderCta(ctx);
            return ctx;
        });
        return Promise.all([loadInfluence(), context])
            .then(function (results) {
                return results[1];
            })
            .catch(function (error) {
                console.warn('No se pudo cargar el home:', error);
            });
    }

    function bindGlobal() {
        if (global.__homeFactionBound) return;
        global.__homeFactionBound = true;
        document.addEventListener('lagrieta:faction-changed', function () {
            if (document.getElementById('home-root')) refresh();
        });
        document.addEventListener('lagrieta:auth-changed', function () {
            if (document.getElementById('home-root')) refresh();
        });
        document.addEventListener('lagrieta:game-exited', function () {
            if (document.getElementById('home-root')) refresh();
        });
    }

    bindGlobal();
    global.__homeRefresh = refresh;
    global.LaGrietaHome = { refresh: refresh };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', refresh);
    } else {
        refresh();
    }
})(window);

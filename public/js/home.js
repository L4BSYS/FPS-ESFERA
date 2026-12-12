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
                    '</div>';
            }).join('');
        }

        if (leading) {
            var leadKey = data && data.leading ? keyOfAlignment(data.leading) : null;
            if (sum > 0 && leadKey) {
                var leadFaction = factions[leadKey];
                leading.innerHTML = 'Va ganando <strong class="influence-faction-' +
                    leadKey + '">' + escapeHtml(leadFaction.label) + '</strong>.';
            } else {
                leading.innerHTML = 'Sin influencia aún.';
            }
        }

        if (updated) {
            var millis = data && data.updatedAt && data.updatedAt.toMillis ?
                data.updatedAt.toMillis() : null;
            if (!millis) {
                updated.textContent = '';
            } else {
                try {
                    updated.textContent = new Date(millis).toLocaleTimeString('es-AR', {
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                } catch (e) {
                    updated.textContent = '';
                }
            }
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
        /* Cache local primero (post-gate optimista) para no mostrar ELEGIR BANDO de más. */
        var cached = api && typeof api.getFactionState === 'function' ?
            api.getFactionState() : null;
        var cachedAlignment = cached && cached.uid === user.uid ?
            keyOfAlignment(cached.alignment) : null;

        var statePromise = api && typeof api.loadFactionState === 'function' ?
            api.loadFactionState(user.uid, true) :
            Promise.resolve(cached || { alignment: null });

        return statePromise.then(function (state) {
            var alignment = keyOfAlignment(state && state.alignment) || cachedAlignment;
            return {
                signedIn: true,
                uid: user.uid,
                alignment: alignment,
                state: state
            };
        }).catch(function (error) {
            console.warn('No se pudo leer el bando:', error);
            if (cachedAlignment) {
                return {
                    signedIn: true,
                    uid: user.uid,
                    alignment: cachedAlignment,
                    state: cached
                };
            }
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

    function pressFeedback(el) {
        if (!el) return;
        el.classList.add('is-pressed');
        window.setTimeout(function () {
            el.classList.remove('is-pressed');
        }, 140);
    }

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
        var user = currentUser();
        /* Releer estado: si ya hay bando, refrescar CTA a JUGAR (no reabrir gate). */
        if (api && user && typeof api.ensureFactionGate === 'function') {
            api.ensureFactionGate(user.uid).then(function (state) {
                if (state && state.alignment) refresh();
            });
            return;
        }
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

    function openHistoria() {
        if (global.LaGrietaApp && typeof global.LaGrietaApp.loadTimeline === 'function') {
            global.LaGrietaApp.loadTimeline();
            return;
        }
        var link = document.querySelector('.load-timeline');
        if (link) link.click();
    }

    function openMapa() {
        if (global.LaGrietaApp && typeof global.LaGrietaApp.loadMap === 'function') {
            global.LaGrietaApp.loadMap();
            return;
        }
        var link = document.querySelector('.load-map');
        if (link) link.click();
    }

    function setMenuNote(html) {
        var note = document.getElementById('home-menu-note');
        if (note) note.innerHTML = html || '';
    }

    /* ------------------------------------------------------------------ */
    /* Botón primario del menú (Ingresar / Jugar / …)                      */
    /* ------------------------------------------------------------------ */

    function renderCta(ctx) {
        var cta = document.getElementById('home-cta');
        if (!cta) return;

        function primaryButton(id, label) {
            return '<button type="button" class="home-menu-btn home-menu-btn-primary" id="' +
                id + '">' + label + '</button>';
        }

        if (!ctx.signedIn) {
            cta.innerHTML = primaryButton('home-login', 'INGRESAR');
            setMenuNote('Entrá con tu cuenta para jugar.');
            var loginBtn = document.getElementById('home-login');
            if (loginBtn) {
                loginBtn.addEventListener('click', function () {
                    pressFeedback(loginBtn);
                    openLogin();
                });
            }
            return;
        }

        if (ctx.error) {
            cta.innerHTML = primaryButton('home-retry', 'REINTENTAR');
            setMenuNote('No se pudo leer tu bando.');
            var retryBtn = document.getElementById('home-retry');
            if (retryBtn) {
                retryBtn.addEventListener('click', function () {
                    pressFeedback(retryBtn);
                    refresh();
                });
            }
            return;
        }

        if (!ctx.alignment) {
            cta.innerHTML = primaryButton('home-choose', 'ELEGIR BANDO');
            setMenuNote('Elegí de qué lado de la grieta jugás.');
            var chooseBtn = document.getElementById('home-choose');
            if (chooseBtn) {
                chooseBtn.addEventListener('click', function () {
                    pressFeedback(chooseBtn);
                    openGate();
                });
            }
            return;
        }

        var faction = factionMeta(ctx.alignment);
        cta.innerHTML = primaryButton('home-play', '▶  JUGAR');
        setMenuNote(
            '<span class="faction-badge faction-' + ctx.alignment + '">' +
            escapeHtml(faction ? faction.short : '?') + '</span>' +
            escapeHtml(faction ? faction.label : '')
        );
        var playBtn = document.getElementById('home-play');
        if (playBtn) {
            playBtn.addEventListener('click', function () {
                pressFeedback(playBtn);
                openGame();
            });
        }
    }

    /* ------------------------------------------------------------------ */
    /* Menú fijo (Historia / Mapa) + tease mapa solo-mirar                 */
    /* ------------------------------------------------------------------ */

    function bindMenu() {
        var rootEl = document.getElementById('home-root');
        if (!rootEl || rootEl.dataset.menuBound === '1') return;
        rootEl.dataset.menuBound = '1';

        function wire(id, action) {
            var btn = document.getElementById(id);
            if (!btn) return;
            btn.addEventListener('click', function () {
                pressFeedback(btn);
                action();
            });
        }

        wire('home-go-historia', openHistoria);
        wire('home-go-mapa', openMapa);
    }

    function bindMap() {
        /* Preview: pan/zoom en el iframe; sin abrir celdas (mapa ?preview=1). */
        var frame = document.getElementById('home-map-frame');
        if (!frame) return;
        var want = 'mapa/?embed=1&preview=1&v=8';
        var src = frame.getAttribute('src') || '';
        if (src.indexOf('preview=1') === -1 || src.indexOf('v=8') === -1) frame.src = want;
    }

    /* ------------------------------------------------------------------ */
    /* Ciclo de vida                                                       */
    /* ------------------------------------------------------------------ */

    function setHomeShell(on) {
        try {
            /* Solo activar layout full si el splash ya se pasó (o se salteó). */
            if (on && !(global.__lagrietaSplashEntered || global.__lagrietaSplashSkip)) {
                return;
            }
            document.body.classList.toggle('lagrieta-home', !!on);
        } catch (e) {}
    }

    function refresh() {
        root = document.getElementById('home-root');
        if (!root) {
            return Promise.resolve();
        }
        setHomeShell(true);
        bindMenu();
        bindMap();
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
        document.addEventListener('lagrieta:faction-changed', function (ev) {
            if (!document.getElementById('home-root')) return;
            var detailAlign = ev && ev.detail && ev.detail.alignment;
            if (detailAlign) {
                /* Pintar JUGAR al toque; refresh completa con Firestore. */
                renderCta({
                    signedIn: true,
                    uid: currentUser() && currentUser().uid,
                    alignment: keyOfAlignment(detailAlign),
                    state: { alignment: detailAlign }
                });
            }
            refresh();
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
    global.LaGrietaHome = {
        refresh: refresh,
        setHomeShell: setHomeShell
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', refresh);
    } else {
        refresh();
    }
})(window);

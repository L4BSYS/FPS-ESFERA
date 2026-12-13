// devAuth.js
//
// Modo tester local: saltea Firebase Auth y el gate de Firestore.
// Solo en localhost / 127.0.0.1. Activar con ?devAuth=1 (queda en
// sessionStorage). Apagar con ?devAuth=0.
// Facción por defecto: franjaDegrassa. Override: ?devFaction=peronia

(function (global) {
    'use strict';

    var STORAGE_KEY = 'lagrieta-dev-auth';
    var FACTION_KEY = 'lagrieta-dev-faction';
    var DEFAULT_FACTION = 'franjaDegrassa';
    var VALID = { peronia: 1, chetoslovakia: 1, franjaDegrassa: 1 };

    var state = {
        active: false,
        user: null,
        liveUser: null,
        alignment: DEFAULT_FACTION,
        patched: false
    };

    function isLocalHost() {
        var h = (location.hostname || '').toLowerCase();
        return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
    }

    function normalizeFaction(value) {
        if (!value || typeof value !== 'string') return null;
        var key = value.trim();
        if (VALID[key]) return key;
        var lower = key.toLowerCase();
        if (VALID[lower]) return lower;
        return null;
    }

    function readQuery() {
        try {
            return new URLSearchParams(location.search);
        } catch (e) {
            return null;
        }
    }

    function persist(on, faction) {
        try {
            if (on) {
                sessionStorage.setItem(STORAGE_KEY, '1');
                sessionStorage.setItem(FACTION_KEY, faction || DEFAULT_FACTION);
            } else {
                sessionStorage.removeItem(STORAGE_KEY);
                sessionStorage.removeItem(FACTION_KEY);
            }
        } catch (e) {}
    }

    function storedActive() {
        try {
            return sessionStorage.getItem(STORAGE_KEY) === '1';
        } catch (e) {
            return false;
        }
    }

    function storedFaction() {
        try {
            return normalizeFaction(sessionStorage.getItem(FACTION_KEY)) || DEFAULT_FACTION;
        } catch (e) {
            return DEFAULT_FACTION;
        }
    }

    function makeUser(alignment) {
        var uid = 'dev-local-' + (alignment || DEFAULT_FACTION);
        return {
            uid: uid,
            displayName: 'Tester Local',
            email: 'dev@localhost',
            emailVerified: true,
            phoneNumber: null,
            photoURL: null,
            isAnonymous: false,
            providerData: [{
                providerId: 'dev.local',
                uid: uid,
                displayName: 'Tester Local',
                email: 'dev@localhost'
            }],
            getIdToken: function () {
                return Promise.resolve('dev-local-token');
            },
            getIdTokenResult: function () {
                return Promise.resolve({ token: 'dev-local-token', claims: { dev: true } });
            }
        };
    }

    function patchFirebaseCurrentUser() {
        if (state.patched) return;
        if (!global.firebase || !firebase.auth) return;
        try {
            var auth = firebase.auth();
            // Snapshot del user real antes de pisar el getter.
            try { state.liveUser = auth.currentUser; } catch (e) { state.liveUser = null; }
            auth.onAuthStateChanged(function (u) {
                state.liveUser = u;
            });
            Object.defineProperty(auth, 'currentUser', {
                configurable: true,
                enumerable: true,
                get: function () {
                    if (state.active && state.user) return state.user;
                    return state.liveUser;
                }
            });
            state.patched = true;
        } catch (e) {
            console.warn('devAuth: no se pudo parchear currentUser', e);
        }
    }

    function showBanner() {
        var existing = document.getElementById('lagrieta-dev-banner');
        if (existing) {
            existing.style.display = state.active ? 'block' : 'none';
            if (state.active) {
                existing.textContent = 'MODO TESTER LOCAL · ' +
                    (state.alignment || DEFAULT_FACTION) +
                    ' · sin Firebase Auth · ?devAuth=0 para salir';
            }
            return;
        }
        if (!state.active) return;
        var el = document.createElement('div');
        el.id = 'lagrieta-dev-banner';
        el.setAttribute('role', 'status');
        el.textContent = 'MODO TESTER LOCAL · ' +
            (state.alignment || DEFAULT_FACTION) +
            ' · sin Firebase Auth · ?devAuth=0 para salir';
        el.style.cssText = [
            'position:fixed',
            'top:0',
            'left:0',
            'right:0',
            'z-index:99999',
            'padding:4px 10px',
            'font:12px/1.3 system-ui,sans-serif',
            'background:#7a1f1f',
            'color:#fff',
            'text-align:center',
            'pointer-events:none'
        ].join(';');
        document.body.appendChild(el);
    }

    function applyFactionCache() {
        var api = global.LaGrietaFactions;
        if (api && typeof api.applyDevFactionState === 'function') {
            api.applyDevFactionState(state.user.uid, state.alignment);
            return;
        }
        // factionService aún no cargó: se aplica al boot de app.js
    }

    function activate(faction) {
        if (!isLocalHost()) {
            console.warn('devAuth solo en localhost / 127.0.0.1');
            return false;
        }
        var align = normalizeFaction(faction) || storedFaction() || DEFAULT_FACTION;
        state.active = true;
        state.alignment = align;
        state.user = makeUser(align);
        persist(true, align);
        patchFirebaseCurrentUser();
        applyFactionCache();
        showBanner();
        return true;
    }

    function deactivate() {
        state.active = false;
        state.user = null;
        persist(false);
        showBanner();
        return true;
    }

    function isActive() {
        return !!(state.active && state.user && isLocalHost());
    }

    function getUser() {
        return isActive() ? state.user : null;
    }

    function getAlignment() {
        return isActive() ? state.alignment : null;
    }

    // Lee query / session y activa si corresponde. No dispara UI del sitio.
    function bootstrapFromUrl() {
        if (!isLocalHost()) return false;
        var q = readQuery();
        if (q) {
            var flag = q.get('devAuth');
            if (flag === '0' || flag === 'false' || flag === 'off') {
                deactivate();
                return false;
            }
            if (flag === '1' || flag === 'true' || flag === 'on') {
                var f = normalizeFaction(q.get('devFaction')) || DEFAULT_FACTION;
                return activate(f);
            }
            var onlyFaction = normalizeFaction(q.get('devFaction'));
            if (onlyFaction && storedActive()) {
                return activate(onlyFaction);
            }
        }
        if (storedActive()) return activate(storedFaction());
        return false;
    }

    global.LaGrietaDevAuth = {
        STORAGE_KEY: STORAGE_KEY,
        DEFAULT_FACTION: DEFAULT_FACTION,
        isLocalHost: isLocalHost,
        isActive: isActive,
        getUser: getUser,
        getAlignment: getAlignment,
        activate: activate,
        deactivate: deactivate,
        bootstrapFromUrl: bootstrapFromUrl,
        showBanner: showBanner,
        patchFirebaseCurrentUser: patchFirebaseCurrentUser
    };
})(window);

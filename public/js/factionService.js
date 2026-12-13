// factionService.js
//
// Onboarding de bando de LaGrieta: elección única, gate obligatorio en el home
// y solicitud de cambio con revisión admin.
//
// La paleta y las etiquetas viven en factions.js (fuente única). Este módulo
// lo importa como efecto de lado para garantizar que el registro exista.
// Las claves y colores deben coincidir con functions/index.js.
// El cliente NO escribe alignment: sólo llama a las Cloud Functions
// chooseFaction / requestFactionChange / cancelFactionChange.

import './factions.js';

const FACTION_REGISTRY = window.LaGrietaFactions;

export const FACTIONS = FACTION_REGISTRY.FACTIONS;
export const FACTION_KEYS = FACTION_REGISTRY.FACTION_KEYS;
export const FACTION_CHANGE_COOLDOWN_DAYS = 30;
export const FACTION_CHANGE_REJECT_COOLDOWN_DAYS = 7;
export const FACTION_REASON_MIN = 20;
export const FACTION_REASON_MAX = 280;

const DAY_MS = 24 * 60 * 60 * 1000;

let cachedState = {
    uid: null,
    loaded: false,
    alignment: null,
    locked: false,
    chosenAt: null,
    request: null,
    resolvedAt: null
};

let statePromise = null;
let pendingChoice = null;
let toastTimer = null;

export function normalizeFaction(value) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (FACTIONS[trimmed]) return trimmed;
    const lower = trimmed.toLowerCase();
    for (let i = 0; i < FACTION_KEYS.length; i++) {
        const key = FACTION_KEYS[i];
        if (key.toLowerCase() === lower) return key;
    }
    return null;
}

export function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function toMillis(value) {
    if (!value) return null;
    if (typeof value.toMillis === 'function') return value.toMillis();
    if (typeof value.toDate === 'function') return value.toDate().getTime();
    if (value instanceof Date) return value.getTime();
    if (typeof value.seconds === 'number') return value.seconds * 1000;
    const n = Number(value);
    return isFinite(n) ? n : null;
}

function formatDay(millis) {
    if (!millis) return '';
    const d = new Date(millis);
    return d.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
}

export function factionBadge(key) {
    const faction = FACTIONS[normalizeFaction(key)];
    if (!faction) {
        return '<span class="faction-badge faction-unknown" title="Sin bando">?</span>';
    }
    return '<span class="faction-badge faction-' + faction.key +
        '" title="' + escapeHtml(faction.label) + '">' + faction.short +
        '</span>';
}

function stateFromData(uid, data) {
    data = data || {};
    return {
        uid: uid,
        loaded: true,
        alignment: normalizeFaction(data.alignment),
        locked: data.alignmentLocked === true,
        chosenAt: data.alignmentChosenAt || null,
        request: data.alignmentChangeRequest || null,
        resolvedAt: data.alignmentChangeResolvedAt || null
    };
}

export function getFactionState() {
    return cachedState;
}

export function applyDevFactionState(uid, alignment) {
    const key = normalizeFaction(alignment);
    cachedState = {
        uid: uid || null,
        loaded: true,
        alignment: key,
        locked: !!key,
        chosenAt: Date.now(),
        request: null,
        resolvedAt: null
    };
    statePromise = null;
    renderNavBadge(cachedState);
    document.dispatchEvent(new CustomEvent('lagrieta:faction-changed', {
        detail: { alignment: key, uid: uid || null, dev: true }
    }));
    return cachedState;
}

export function loadFactionState(uid, force) {
    if (!uid) {
        cachedState = {
            uid: null,
            loaded: true,
            alignment: null,
            locked: false,
            chosenAt: null,
            request: null,
            resolvedAt: null
        };
        return Promise.resolve(cachedState);
    }
    // Modo tester local: no pega a Firestore.
    var dev = typeof window !== 'undefined' && window.LaGrietaDevAuth;
    if (dev && typeof dev.isActive === 'function' && dev.isActive()) {
        var align = (typeof dev.getAlignment === 'function' && dev.getAlignment()) ||
            cachedState.alignment;
        if (cachedState.uid === uid && cachedState.loaded && cachedState.alignment === align) {
            return Promise.resolve(cachedState);
        }
        applyDevFactionState(uid, align);
        return Promise.resolve(cachedState);
    }
    if (!force && cachedState.uid === uid && cachedState.loaded) {
        return Promise.resolve(cachedState);
    }
    if (!force && statePromise && cachedState.uid === uid) {
        return statePromise;
    }
    cachedState = Object.assign({}, cachedState, { uid: uid, loaded: false });
    statePromise = firebase.firestore().collection('users').doc(uid).get()
        .then(function (doc) {
            cachedState = stateFromData(uid, doc.exists ? doc.data() : {});
            statePromise = null;
            return cachedState;
        })
        .catch(function (error) {
            console.warn('No se pudo leer el bando:', error);
            cachedState = Object.assign({}, cachedState, {
                uid: uid,
                loaded: true
            });
            statePromise = null;
            return cachedState;
        });
    return statePromise;
}

export function factionCooldown(state) {
    state = state || cachedState;
    const request = state.request || {};
    if (request.status === 'cancelled') return null;
    const resolvedAt = toMillis(state.resolvedAt);
    if (!resolvedAt) return null;
    const days = request.status === 'rejected' ?
        FACTION_CHANGE_REJECT_COOLDOWN_DAYS :
        FACTION_CHANGE_COOLDOWN_DAYS;
    return resolvedAt + days * DAY_MS;
}

function callable(name) {
    return firebase.functions().httpsCallable(name);
}

function applyOptimisticAlignment(uid, key) {
    if (!uid || !key) return;
    cachedState = Object.assign({}, cachedState, {
        uid: uid,
        loaded: true,
        alignment: key,
        locked: true,
        chosenAt: cachedState.chosenAt || Date.now()
    });
}

export function chooseFaction(faction) {
    const key = normalizeFaction(faction);
    if (!key) return Promise.reject(new Error('Bando inválido.'));
    return callable('chooseFaction')({ faction: key })
        .then(function (result) {
            const user = firebase.auth().currentUser;
            const uid = user ? user.uid : null;
            /* Optimista: el home no debe quedar en ELEGIR BANDO si el CF ya OK. */
            applyOptimisticAlignment(uid, key);
            return loadFactionState(uid, true)
                .then(function (state) {
                    if (!state.alignment) applyOptimisticAlignment(uid, key);
                    return result.data;
                });
        });
}

export function requestFactionChange(faction, reason) {
    const key = normalizeFaction(faction);
    if (!key) return Promise.reject(new Error('Elegí un bando válido.'));
    return callable('requestFactionChange')({ faction: key, reason: reason })
        .then(function (result) {
            const user = firebase.auth().currentUser;
            return loadFactionState(user ? user.uid : null, true)
                .then(function () {
                    return result.data;
                });
        });
}

export function cancelFactionChange(requestId) {
    return callable('cancelFactionChange')({ requestId: requestId || null })
        .then(function (result) {
            const user = firebase.auth().currentUser;
            return loadFactionState(user ? user.uid : null, true)
                .then(function () {
                    return result.data;
                });
        });
}

/* ------------------------------------------------------------------ */
/* Gate obligatorio                                                    */
/* ------------------------------------------------------------------ */

function gateError(message) {
    const el = document.getElementById('faction-gate-error');
    if (!el) return;
    el.textContent = message || '';
    el.style.display = message ? 'block' : 'none';
}

function selectPending(key) {
    pendingChoice = normalizeFaction(key);
    const options = document.getElementById('faction-gate-options');
    const confirm = document.getElementById('faction-gate-confirm');
    const name = document.getElementById('faction-gate-confirm-name');
    const accept = document.getElementById('faction-gate-accept');
    if (!options || !confirm || !name || !accept) return;

    const buttons = options.querySelectorAll('[data-faction]');
    for (let i = 0; i < buttons.length; i++) {
        const isSelected = buttons[i].getAttribute('data-faction') === pendingChoice;
        buttons[i].classList.toggle('is-selected', isSelected);
        buttons[i].setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }

    if (pendingChoice) {
        name.textContent = FACTIONS[pendingChoice].label;
        confirm.style.display = 'block';
        accept.disabled = false;
        accept.textContent = 'Confirmar bando';
        gateError('');
    } else {
        confirm.style.display = 'none';
    }
}

function acceptPending() {
    if (!pendingChoice) return;
    const accept = document.getElementById('faction-gate-accept');
    const faction = FACTIONS[pendingChoice];
    if (accept) {
        accept.disabled = true;
        accept.textContent = 'Registrando...';
    }
    gateError('');

    const chosen = pendingChoice;
    chooseFaction(chosen)
        .then(function () {
            applyOptimisticAlignment(
                (firebase.auth().currentUser && firebase.auth().currentUser.uid) || cachedState.uid,
                chosen
            );
            closeFactionGate();
            showFactionToast('Bando elegido: ' + faction.label + '. Ya empujás la grieta.');
            refreshFactionUI();
            document.dispatchEvent(new CustomEvent('lagrieta:faction-changed', {
                detail: { alignment: chosen, source: 'gate' }
            }));
        })
        .catch(function (error) {
            console.error('Error eligiendo bando:', error);
            const message = (error && error.message) || 'No se pudo guardar tu bando.';
            gateError(message);
            if (accept) {
                accept.disabled = false;
                accept.textContent = 'Confirmar bando';
            }
            // Si el bando ya estaba elegido, refrescamos el estado real.
            const user = firebase.auth().currentUser;
            if (user) {
                loadFactionState(user.uid, true).then(function (state) {
                    if (state.alignment) {
                        closeFactionGate();
                        refreshFactionUI();
                    }
                });
            }
        });
}

function wireGate() {
    const gate = document.getElementById('faction-gate');
    if (!gate || gate.dataset.wired === '1') return gate;
    gate.dataset.wired = '1';

    const options = document.getElementById('faction-gate-options');
    if (options) {
        options.innerHTML = FACTION_KEYS.map(function (key) {
            const faction = FACTIONS[key];
            return '<button type="button" class="faction-option faction-' + key +
                '" data-faction="' + key + '" aria-pressed="false">' +
                '<span class="faction-option-emoji" aria-hidden="true">' +
                faction.emoji + '</span>' +
                '<span class="faction-option-text">' +
                '<strong>' + escapeHtml(faction.label) + '</strong>' +
                '<small>' + escapeHtml(faction.copy) + '</small>' +
                '</span></button>';
        }).join('');
        options.addEventListener('click', function (event) {
            const button = event.target.closest('[data-faction]');
            if (!button) return;
            selectPending(button.getAttribute('data-faction'));
        });
    }

    const back = document.getElementById('faction-gate-back');
    if (back) back.addEventListener('click', function () {
        /* Si ya hay bando (reentrada / estado optimista), Volver cierra el gate. */
        if (cachedState && cachedState.alignment) {
            closeFactionGate();
            return;
        }
        selectPending(null);
    });

    const accept = document.getElementById('faction-gate-accept');
    if (accept) accept.addEventListener('click', acceptPending);

    // El gate no se cierra con Esc ni con click afuera: sólo confirmando.
    // Igual atrapamos el foco para que Tab no se escape al home.
    gate.addEventListener('keydown', function (event) {
        if (event.key !== 'Tab') return;
        const focusables = gate.querySelectorAll(
            'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });

    return gate;
}

export function openFactionGate() {
    /* No reabrir si ya hay bando cargado. */
    if (cachedState && cachedState.alignment) {
        closeFactionGate();
        renderNavBadge(cachedState);
        return;
    }
    const gate = wireGate();
    if (!gate) return;
    gate.style.display = 'flex';
    document.body.classList.add('faction-gate-open');
    selectPending(null);
    gateError('');
    const first = gate.querySelector('#faction-gate-options [data-faction]');
    if (first) first.focus({ preventScroll: true });
}

export function closeFactionGate() {
    const gate = document.getElementById('faction-gate');
    if (gate) gate.style.display = 'none';
    document.body.classList.remove('faction-gate-open');
    pendingChoice = null;
}

export function ensureFactionGate(uid) {
    return loadFactionState(uid, true).then(function (state) {
        if (!state.alignment) {
            openFactionGate();
        } else {
            closeFactionGate();
        }
        renderNavBadge(state);
        return state;
    });
}

export function renderNavBadge(state) {
    state = state || cachedState;
    const badge = document.getElementById('nav-faction-badge');
    if (!badge) return;
    const faction = FACTIONS[state.alignment];
    if (!faction) {
        badge.style.display = 'none';
        badge.className = 'faction-badge faction-unknown';
        badge.textContent = '';
        badge.title = '';
        return;
    }
    badge.style.display = 'inline-block';
    badge.className = 'faction-badge nav-faction-badge faction-' + faction.key;
    badge.textContent = faction.short;
    badge.title = 'Tu bando: ' + faction.label;
}

export function refreshFactionUI() {
    const user = firebase.auth().currentUser;
    if (!user) {
        renderNavBadge({ alignment: null });
        return Promise.resolve(null);
    }
    return loadFactionState(user.uid, true).then(function (state) {
        renderNavBadge(state);
        return state;
    });
}

export function showFactionToast(message, kind) {
    const el = document.getElementById('faction-toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'faction-toast' + (kind ? ' faction-toast-' + kind : '');
    el.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
        el.style.display = 'none';
    }, 4200);
}

/* ------------------------------------------------------------------ */
/* Tarjeta de perfil                                                   */
/* ------------------------------------------------------------------ */

function applyCardTheme(alignment) {
    const card = document.getElementById('profileCard');
    if (!card) return;
    for (let i = 0; i < FACTION_KEYS.length; i++) {
        card.classList.remove('profile-faction-' + FACTION_KEYS[i]);
    }
    card.classList.remove('profile-faction-none');
    card.classList.add('profile-faction-' + (alignment || 'none'));
}

function requestFormHtml(state) {
    const current = state.alignment;
    const options = FACTION_KEYS
        .filter(function (key) { return key !== current; })
        .map(function (key) {
            return '<option value="' + key + '">' +
                escapeHtml(FACTIONS[key].label) + '</option>';
        })
        .join('');
    return '<div class="faction-request-form" data-faction-form hidden>' +
        '<label class="faction-request-label">Nuevo bando' +
        '<select class="form-control form-control-sm" data-faction-select>' +
        options + '</select></label>' +
        '<label class="faction-request-label">Motivo (mínimo ' +
        FACTION_REASON_MIN + ' caracteres)' +
        '<textarea class="form-control form-control-sm" data-faction-reason ' +
        'maxlength="' + FACTION_REASON_MAX + '" rows="3" ' +
        'placeholder="Contá por qué querés cambiar de lado."></textarea>' +
        '</label>' +
        '<div class="faction-request-counter"><span data-faction-count>0</span>/' +
        FACTION_REASON_MAX + '</div>' +
        '<p class="faction-request-disclaimer">Tu pedido será revisado por un ' +
        'admin. Mientras tanto seguís en ' +
        escapeHtml(FACTIONS[current].label) + '.</p>' +
        '<div class="faction-request-actions">' +
        '<button type="button" class="btn btn-sm btn-warning" ' +
        'data-faction-action="submit-request">Enviar solicitud</button>' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-faction-action="close-request">Cancelar</button>' +
        '</div>' +
        '<div class="faction-request-error" data-faction-error hidden></div>' +
        '</div>';
}

function profileFactionHtml(state) {
    if (!state.alignment) {
        return '<div class="faction-card-alert">' +
            '<div class="faction-card-alert-text">' +
            '<strong>Te falta elegir bando.</strong>' +
            '<span>Sin bando no entrás a la grieta ni a las tablas ' +
            'competitivas.</span>' +
            '</div>' +
            '<button type="button" class="btn btn-warning btn-sm" ' +
            'data-faction-action="open-gate">Elegir bando</button>' +
            '</div>';
    }

    const faction = FACTIONS[state.alignment];
    const request = state.request || null;
    const cooldownUntil = factionCooldown(state);
    const now = Date.now();
    let html = '<div class="faction-card-head faction-' + faction.key + '">' +
        factionBadge(faction.key) +
        '<div class="faction-card-head-text">' +
        '<span class="faction-card-label">Tu bando</span>' +
        '<strong class="faction-card-name">' +
        escapeHtml(faction.label) + '</strong>' +
        '<span class="faction-card-copy">' +
        escapeHtml(faction.copy) + '</span>' +
        '</div>' +
        '<span class="faction-card-lock" title="Elegido una sola vez">' +
        '<i class="fa fa-lock" aria-hidden="true"></i></span>' +
        '</div>';

    if (request && request.status === 'pending') {
        const target = FACTIONS[normalizeFaction(request.requested || request.to)];
        html += '<div class="faction-card-state faction-pending">' +
            '<strong>Tu pedido de deserción está en revisión</strong>' +
            '<span>Pediste pasar a ' +
            escapeHtml(target ? target.label : 'otro bando') +
            '. Seguís en ' + escapeHtml(faction.label) + '.</span>' +
            (request.reason ?
                '<span class="faction-card-reason">“' +
                escapeHtml(request.reason) + '”</span>' : '') +
            '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
            'data-faction-action="cancel-request">Cancelar solicitud</button>' +
            '</div>';
        return html;
    }

    if (request && request.status === 'rejected') {
        html += '<div class="faction-card-state faction-rejected">' +
            '<strong>Tu pedido fue rechazado</strong>' +
            (request.adminNote ?
                '<span class="faction-card-note">Nota admin: ' +
                escapeHtml(request.adminNote) + '</span>' :
                '<span>El admin no dejó nota.</span>') +
            '</div>';
    }

    if (request && request.status === 'approved') {
        const approvedAt = toMillis(request.resolvedAt);
        html += '<div class="faction-card-state faction-approved">' +
            '<strong>Cambio aprobado</strong>' +
            '<span>Tu bando se actualizó' +
            (approvedAt ? ' el ' + formatDay(approvedAt) : '') + '.</span>' +
            '</div>';
    }

    if (cooldownUntil && now < cooldownUntil) {
        html += '<div class="faction-card-state faction-cooldown">' +
            '<strong>Cooldown activo</strong>' +
            '<span>Podés pedir otro cambio a partir del ' +
            formatDay(cooldownUntil) + '.</span>' +
            '</div>';
        return html;
    }

    html += '<button type="button" class="btn btn-sm btn-outline-light ' +
        'faction-request-open" data-faction-action="open-request">' +
        'Solicitar cambio de facción</button>';
    html += requestFormHtml(state);
    return html;
}

function wireProfileBlock(container, state) {
    container.onclick = function (event) {
        const trigger = event.target.closest('[data-faction-action]');
        if (!trigger) return;
        const action = trigger.getAttribute('data-faction-action');

        if (action === 'open-gate') {
            openFactionGate();
            return;
        }
        if (action === 'open-request') {
            const form = container.querySelector('[data-faction-form]');
            if (form) form.hidden = false;
            if (trigger) trigger.style.display = 'none';
            return;
        }
        if (action === 'close-request') {
            const form = container.querySelector('[data-faction-form]');
            if (form) form.hidden = true;
            const open = container.querySelector('[data-faction-action="open-request"]');
            if (open) open.style.display = '';
            return;
        }
        if (action === 'cancel-request') {
            if (!confirm('¿Cancelar tu pedido de cambio de bando?')) return;
            trigger.disabled = true;
            cancelFactionChange()
                .then(function () {
                    showFactionToast('Solicitud cancelada. Seguís en ' +
                        FACTIONS[state.alignment].label + '.');
                    renderProfileFaction(container.id);
                })
                .catch(function (error) {
                    trigger.disabled = false;
                    console.error('Error cancelando solicitud:', error);
                    showFactionToast((error && error.message) ||
                        'No se pudo cancelar la solicitud.', 'error');
                });
            return;
        }
        if (action === 'submit-request') {
            const select = container.querySelector('[data-faction-select]');
            const reason = container.querySelector('[data-faction-reason]');
            const errorBox = container.querySelector('[data-faction-error]');
            const value = reason ? reason.value.trim() : '';
            const target = select ? select.value : '';

            function fail(message) {
                if (errorBox) {
                    errorBox.textContent = message;
                    errorBox.hidden = false;
                }
            }
            if (!target || target === state.alignment) {
                fail('Elegí un bando distinto al actual.');
                return;
            }
            if (value.length < FACTION_REASON_MIN) {
                fail('El motivo necesita al menos ' + FACTION_REASON_MIN +
                    ' caracteres.');
                return;
            }
            if (errorBox) errorBox.hidden = true;
            trigger.disabled = true;
            trigger.textContent = 'Enviando...';
            requestFactionChange(target, value)
                .then(function () {
                    showFactionToast('Pedido enviado. Queda en revisión.');
                    renderProfileFaction(container.id);
                    document.dispatchEvent(new CustomEvent('lagrieta:faction-changed', {
                        detail: { source: 'request' }
                    }));
                })
                .catch(function (error) {
                    trigger.disabled = false;
                    trigger.textContent = 'Enviar solicitud';
                    console.error('Error pidiendo cambio de bando:', error);
                    fail((error && error.message) || 'No se pudo enviar el pedido.');
                });
        }
    };

    const reason = container.querySelector('[data-faction-reason]');
    const counter = container.querySelector('[data-faction-count]');
    if (reason && counter) {
        reason.addEventListener('input', function () {
            counter.textContent = reason.value.length;
        });
    }
}

export function renderProfileFaction(containerId, userData) {
    const container = document.getElementById(containerId || 'profile-faction-block');
    if (!container) return Promise.resolve(null);

    const user = firebase.auth().currentUser;
    if (!user) {
        container.innerHTML = '';
        container.style.display = 'none';
        applyCardTheme(null);
        return Promise.resolve(null);
    }

    const ready = userData ?
        Promise.resolve(stateFromData(user.uid, userData)) :
        loadFactionState(user.uid, true);

    return ready.then(function (state) {
        cachedState = state;
        applyCardTheme(state.alignment);
        container.innerHTML = profileFactionHtml(state);
        container.style.display = 'block';
        wireProfileBlock(container, state);
        return state;
    }).catch(function (error) {
        console.warn('No se pudo renderizar el bando del perfil:', error);
        return null;
    });
}

/* ------------------------------------------------------------------ */
/* API global para scripts clásicos (profile.js, admin, etc.)          */
/* ------------------------------------------------------------------ */

// Conservar helpers de factions.js (capitales, regiones, colores).
window.LaGrietaFactions = Object.assign({}, FACTION_REGISTRY || {}, {
    FACTIONS: FACTIONS,
    FACTION_KEYS: FACTION_KEYS,
    FACTION_CHANGE_COOLDOWN_DAYS: FACTION_CHANGE_COOLDOWN_DAYS,
    FACTION_CHANGE_REJECT_COOLDOWN_DAYS: FACTION_CHANGE_REJECT_COOLDOWN_DAYS,
    FACTION_REASON_MIN: FACTION_REASON_MIN,
    FACTION_REASON_MAX: FACTION_REASON_MAX,
    normalizeFaction: normalizeFaction,
    factionBadge: factionBadge,
    escapeHtml: escapeHtml,
    toMillis: toMillis,
    getFactionState: getFactionState,
    loadFactionState: loadFactionState,
    applyDevFactionState: applyDevFactionState,
    factionCooldown: factionCooldown,
    chooseFaction: chooseFaction,
    requestFactionChange: requestFactionChange,
    cancelFactionChange: cancelFactionChange,
    openFactionGate: openFactionGate,
    closeFactionGate: closeFactionGate,
    ensureFactionGate: ensureFactionGate,
    renderNavBadge: renderNavBadge,
    refreshFactionUI: refreshFactionUI,
    showFactionToast: showFactionToast,
    renderProfileFaction: renderProfileFaction
});

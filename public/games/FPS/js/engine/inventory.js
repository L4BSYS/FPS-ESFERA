// js/05-inventory.js (part 5/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// ==== Inventory System: mochila por slots + cinturón (1-5) ====
//
// La mochila y el cinturón son almacenamiento real: cada recurso, munición,
// herramienta o consumible ocupa una posición. `resources` y `ammo` siguen
// existiendo como "vistas" (getters/setters) sobre esos slots para que el resto
// del juego siga funcionando igual (inv.resources.wood, inv.ammo.pistol, etc.).
const INV_RESOURCE_KEYS = ['wood', 'stone', 'metal'];
const INV_AMMO_TYPES = ['pistol', 'rifle', 'shotgun', 'energy'];
const INV_RESOURCE_STACK = 60;
const INV_AMMO_STACK = { pistol: 60, rifle: 120, shotgun: 30, energy: 60 };
const INV_RESOURCE_NAMES = { wood: 'Madera', stone: 'Piedra', metal: 'Metal' };
const INV_AMMO_NAMES = { pistol: 'Pistola', rifle: 'Rifle', shotgun: 'Escopeta', energy: 'Energía' };
const INV_BELT_SLOTS = 5;
// Economía faccional: una moneda y un progreso de mercado por facción.
const INV_CURRENCY_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
const INV_MARKET_FACTIONS = INV_CURRENCY_KEYS;
// Burocracia (2026-12-25): trámites pagos de la municipalidad. El expediente
// territorial habilita reclamar tiles (cupones con vencimiento); pasaporte y
// mapa papel son requisitos del teletransportador; el crédito es una línea
// de deuda que cubre faltantes al pagar trámites/teletransporte.
const INV_TRAMITE_DEFS = {
    territorio: { fee: 150, charges: 3 },
    pasaporte: { fee: 250 },
    credito: { fee: 60, limit: 500 },
    mapaPapel: { fee: 80 },
    teleporterRenew: { fee: 200 }
};
const INV_TELEPORT_BASE_FEE = 60;
const INV_TELEPORT_PER_CELL = 10;
// Tarifa del teletransporte según distancia en la grilla de cuadrantes.
function invTeleportFare(fromQid, toQid) {
    const parse = (q) => {
        const m = /^qc(\d+)r(\d+)$/.exec(String(q || ''));
        return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
    };
    const a = parse(fromQid);
    const b = parse(toQid);
    if (!a || !b) return INV_TELEPORT_BASE_FEE;
    return INV_TELEPORT_BASE_FEE +
        (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * INV_TELEPORT_PER_CELL;
}
// La mochila arranca con "bolsillos" y cada mejora suma espacios.
const INV_BAG_TIERS = [
    { tier: 0, name: 'Bolsillos', slots: 8, desc: 'Lo que llevás encima desde el principio.' },
    { tier: 1, name: 'Mochila de lona', slots: 14, desc: 'Primera mochila: +6 espacios.' },
    { tier: 2, name: 'Mochila reforzada', slots: 20, desc: 'Costuras y remaches: +6 espacios.' },
    { tier: 3, name: 'Mochila de explorador', slots: 26, desc: 'Equipo de expedición: +6 espacios.' }
];
const INV_MAX_BAG_SLOTS = INV_BAG_TIERS[INV_BAG_TIERS.length - 1].slots;
// Perfil persistente de la mochila: se guarda recién después del tutorial.
const INV_PROFILE_KEY = 'lagrieta_inventory_profile_v1';

class Inventory {
    constructor(player, maxSlots = INV_MAX_BAG_SLOTS) {
        this.player = player;
        this.bagTier = 0;
        this.slots = new Array(maxSlots || INV_MAX_BAG_SLOTS).fill(null);
        this.quickSlots = new Array(INV_BELT_SLOTS).fill(null);
        this.equippedItem = null;
        this.selectedSlot = 0;
        this.craftedFlags = {};
        this._keys = [];
        this._resetEconomy();
        this._suspendPersist = false;
        this._installPools();
        this.updateInventoryUI();
        this._installPersistenceHooks();
    }

    // ---------- Persistencia (post-tutorial) ----------
    _installPersistenceHooks() {
        if (typeof window === 'undefined' || window.__lagrietaInvPersistHooked) return;
        window.__lagrietaInvPersistHooked = true;
        window.addEventListener('beforeunload', function () {
            try {
                if (typeof player !== 'undefined' && player && player.inventory &&
                    typeof player.inventory.saveProfile === 'function') {
                    player.inventory.saveProfile();
                }
            } catch (e) {}
        });
    }

    _packSlot(slot) {
        if (!slot) return null;
        const out = {};
        Object.keys(slot).forEach(function (k) {
            if (k === 'model') return;
            const v = slot[k];
            const t = typeof v;
            if (v == null || t === 'function' || t === 'object') return;
            out[k] = v;
        });
        return out.id ? out : null;
    }

    _hydrateSlot(raw) {
        if (!raw || !raw.id) return null;
        const def = (typeof ITEM_DEFINITIONS !== 'undefined' && ITEM_DEFINITIONS[raw.id]) || null;
        const item = def ? Object.assign({}, def) : {};
        Object.assign(item, raw);
        if (typeof item.quantity !== 'number') item.quantity = 1;
        if (typeof item.createModel === 'function') {
            try {
                item.model = item.createModel();
                item.model.visible = false;
            } catch (e) {}
        }
        return item;
    }

    serializeProfile() {
        const equipped = this.equippedItem ? this.findSlot(this.equippedItem) : null;
        const currencies = {};
        const marketProgress = {};
        INV_CURRENCY_KEYS.forEach((k) => {
            currencies[k] = Math.max(0, Math.floor(this.currencies[k] || 0));
            const p = this.marketProgress && this.marketProgress[k] ? this.marketProgress[k] : null;
            marketProgress[k] = {
                xp: Math.max(0, Math.floor(p && p.xp || 0)),
                trades: Math.max(0, Math.floor(p && p.trades || 0))
            };
        });
        return {
            v: 1,
            bagTier: this.bagTier | 0,
            selectedSlot: this.selectedSlot | 0,
            craftedFlags: Object.assign({}, this.craftedFlags || {}),
            keys: (this._keys || []).map(function (k) { return { id: k.id, name: k.name }; }),
            currencies: currencies,
            marketProgress: marketProgress,
            docs: this._serializeBurocraciaDocs(),
            tramiteTerritorial: this.tramiteTerritorial ?
                Object.assign({}, this.tramiteTerritorial) : null,
            statsClient: this.getStatsClient(),
            bagStashes: this._serializeBagStashes(),
            benches: Array.isArray(this.benchRegistry)
                ? this.benchRegistry.slice(0, 3).map(function (e) {
                    return JSON.parse(JSON.stringify(e));
                  })
                : [],
            deathBag: this.deathBag ? JSON.parse(JSON.stringify(this.deathBag)) : null,
            bag: this.slots.map((s) => this._packSlot(s)),
            belt: this.quickSlots.map((s) => this._packSlot(s)),
            equipped: equipped ? { area: equipped.area, idx: equipped.idx } : null
        };
    }

    applyProfile(data) {
        if (!data || data.v !== 1) return false;
        this._suspendPersist = true;
        try {
            this.bagTier = Math.max(0, Math.min(INV_BAG_TIERS.length - 1, data.bagTier | 0));
            this.slots = new Array(INV_MAX_BAG_SLOTS).fill(null);
            this.quickSlots = new Array(INV_BELT_SLOTS).fill(null);
            if (Array.isArray(data.bag)) {
                data.bag.slice(0, this.slots.length).forEach((raw, i) => {
                    this.slots[i] = this._hydrateSlot(raw);
                });
            }
            if (Array.isArray(data.belt)) {
                data.belt.slice(0, this.quickSlots.length).forEach((raw, i) => {
                    this.quickSlots[i] = this._hydrateSlot(raw);
                });
            }
            this.craftedFlags = (data.craftedFlags && typeof data.craftedFlags === 'object')
                ? Object.assign({}, data.craftedFlags) : {};
            this._keys = Array.isArray(data.keys)
                ? data.keys.filter(function (k) { return k && k.id; })
                    .map(function (k) { return { id: k.id, name: k.name || k.id }; })
                : [];
            this._hydrateEconomy(data);
            this.benchRegistry = Array.isArray(data.benches)
                ? data.benches.filter(function (e) {
                    return e && typeof e.x === 'number' && typeof e.z === 'number';
                  }).slice(0, 3)
                : [];
            this.selectedSlot = Math.max(0, Math.min(INV_BELT_SLOTS - 1, data.selectedSlot | 0));
            this.equippedItem = null;
            if (data.equipped && (data.equipped.area === 'belt' || data.equipped.area === 'bag')) {
                const arr = this._areaArr(data.equipped.area);
                const idx = data.equipped.idx | 0;
                const item = (arr && idx >= 0 && idx < arr.length) ? arr[idx] : null;
                if (item) {
                    this.equippedItem = item;
                    if (item.model) item.model.visible = true;
                    if (item.toolType && this.player) this.player.currentTool = item.toolType;
                    try { if (typeof attachToolModel === 'function') attachToolModel(item, null); } catch (e) {}
                }
            }
        } finally {
            this._suspendPersist = false;
        }
        this._changed();
        try { if (typeof updateActionButton === 'function') updateActionButton(); } catch (e) {}
        try { if (this.player && typeof this.player.updateToolModelVisibility === 'function') this.player.updateToolModelVisibility(); } catch (e) {}
        try { if (this.player && typeof this.player.updateToolHUD === 'function') this.player.updateToolHUD(); } catch (e) {}
        return true;
    }

    saveProfile() {
        if (this._suspendPersist) return false;
        if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.loading) return false;
        if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'tutorial') return false;
        // Combat Lab: fixed loadout — never write the persistent backpack profile.
        if (typeof isCombatLabActive === 'function' && isCombatLabActive()) return false;
        if (typeof LAB !== 'undefined' && LAB && LAB.active && LAB.persistInventory === false) return false;
        if (typeof LEVEL !== 'undefined' && LEVEL && (LEVEL.current === 'combat_lab' || (LEVEL.defs && LEVEL.defs[LEVEL.current] && LEVEL.defs[LEVEL.current].kind === 'lab'))) return false;
        try {
            localStorage.setItem(INV_PROFILE_KEY, JSON.stringify(this.serializeProfile()));
            return true;
        } catch (e) {
            return false;
        }
    }

    restoreProfile() {
        // Sin el candado por flag de tutorial: el caller (loadLevel) ya
        // excluye el nivel tutorial; bloquear por el flag dejaba la mochila
        // vacía tras cualquier reload (ej. teletransporte por mapa).
        if (typeof LEVEL !== 'undefined' && LEVEL && (LEVEL.current === 'tutorial')) return false;
        let raw = null;
        try { raw = localStorage.getItem(INV_PROFILE_KEY); } catch (e) { return false; }
        if (!raw) return false;
        try { return this.applyProfile(JSON.parse(raw)); } catch (e) { return false; }
    }

    clearProfile() {
        try { localStorage.removeItem(INV_PROFILE_KEY); } catch (e) {}
    }

    // ---------- Economía faccional: monedas + progreso de mercado ----------
    _resetEconomy() {
        this.currencies = {};
        this.marketProgress = {};
        this.docs = this._emptyDocs();
        this.tramiteTerritorial = null;
        this.statsClient = { teleports: 0, docsIssued: 0, firstTeleportAt: 0 };
        this.bagStashes = {};
        this.deathBag = null;
        INV_CURRENCY_KEYS.forEach((k) => {
            this.currencies[k] = 0;
            this.marketProgress[k] = { xp: 0, trades: 0 };
        });
    }

    _hydrateEconomy(data) {
        this.currencies = {};
        this.marketProgress = {};
        const cur = data && data.currencies && typeof data.currencies === 'object' ? data.currencies : {};
        const mkt = data && data.marketProgress && typeof data.marketProgress === 'object' ? data.marketProgress : {};
        INV_CURRENCY_KEYS.forEach((k) => {
            const n = Number(cur[k]);
            this.currencies[k] = isFinite(n) && n > 0 ? Math.floor(n) : 0;
            const p = mkt[k] && typeof mkt[k] === 'object' ? mkt[k] : null;
            const xp = p ? Number(p.xp) : 0;
            const trades = p ? Number(p.trades) : 0;
            this.marketProgress[k] = {
                xp: isFinite(xp) && xp > 0 ? Math.floor(xp) : 0,
                trades: isFinite(trades) && trades > 0 ? Math.floor(trades) : 0
            };
        });
        this._hydrateBurocracia(data);
    }

    getCurrency(key) {
        if (!INV_CURRENCY_KEYS.includes(key)) return 0;
        return Math.max(0, Math.floor(this.currencies[key] || 0));
    }

    addCurrency(key, amount) {
        if (!INV_CURRENCY_KEYS.includes(key)) return 0;
        const add = Math.floor(Number(amount) || 0);
        if (add <= 0) return 0;
        this.currencies[key] = this.getCurrency(key) + add;
        this._changed();
        return add;
    }

    spendCurrency(key, amount) {
        if (!INV_CURRENCY_KEYS.includes(key)) return false;
        const cost = Math.floor(Number(amount) || 0);
        if (cost < 0) return false;
        if (this.getCurrency(key) < cost) return false;
        this.currencies[key] = this.getCurrency(key) - cost;
        if (cost > 0) this._changed();
        return true;
    }

    getMarketProgress(key) {
        const p = this.marketProgress && this.marketProgress[key] ? this.marketProgress[key] : null;
        return {
            xp: Math.max(0, Math.floor(p && p.xp || 0)),
            trades: Math.max(0, Math.floor(p && p.trades || 0))
        };
    }

    addMarketProgress(key, xpGain, tradeGain) {
        if (!INV_CURRENCY_KEYS.includes(key)) return null;
        const p = this.getMarketProgress(key);
        p.xp += Math.max(0, Math.floor(Number(xpGain) || 0));
        p.trades += Math.max(0, Math.floor(Number(tradeGain) || 0));
        this.marketProgress[key] = p;
        this._changed();
        return this.getMarketProgress(key);
    }

    // ---------- Burocracia: documentos, crédito y expediente territorial ----------
    _emptyDocs() {
        return { pasaporte: null, credito: null, mapaPapel: null };
    }

    _serializeBurocraciaDocs() {
        const d = this.docs || this._emptyDocs();
        const out = this._emptyDocs();
        ['pasaporte', 'credito', 'mapaPapel'].forEach((k) => {
            if (d[k] && typeof d[k] === 'object') out[k] = Object.assign({}, d[k]);
        });
        return out;
    }

    _hydrateBurocracia(data) {
        this.docs = this._emptyDocs();
        const raw = data && data.docs && typeof data.docs === 'object' ? data.docs : {};
        ['pasaporte', 'credito', 'mapaPapel'].forEach((k) => {
            if (raw[k] && typeof raw[k] === 'object') this.docs[k] = Object.assign({}, raw[k]);
        });
        if (this.docs.credito) {
            this.docs.credito.limit = Math.max(0, Math.floor(Number(this.docs.credito.limit) || 0));
            this.docs.credito.debt = Math.max(0, Math.floor(Number(this.docs.credito.debt) || 0));
            this.docs.credito.balance = Math.max(0, Math.floor(Number(this.docs.credito.balance) || 0));
            if (!INV_CURRENCY_KEYS.includes(this.docs.credito.faction)) this.docs.credito.faction = '';
        }
        const t = data && data.tramiteTerritorial && typeof data.tramiteTerritorial === 'object' ?
            data.tramiteTerritorial : null;
        this.tramiteTerritorial = t ? {
            faction: String(t.faction || ''),
            charges: Math.max(0, Math.floor(Number(t.charges) || 0)),
            issuedAt: Math.floor(Number(t.issuedAt) || 0),
            expiresAt: Math.floor(Number(t.expiresAt) || 0)
        } : null;
        // Migración: el expediente viejo (cupones como estado) pasa a ítems
        // físicos de mochila una sola vez, si estaba vigente.
        const legacyCharges = t ? Math.max(0, Math.floor(Number(t.charges) || 0)) : 0;
        const legacyExpired = !t || !t.expiresAt || Date.now() > Number(t.expiresAt);
        if (legacyCharges > 0 && !legacyExpired && this.slots) {
            this.addCupones(legacyCharges);
            this.tramiteTerritorial = null;
        }
        const sc = data && data.statsClient && typeof data.statsClient === 'object' ?
            data.statsClient : {};
        this.statsClient = {
            teleports: Math.max(0, Math.floor(Number(sc.teleports) || 0)),
            docsIssued: Math.max(0, Math.floor(Number(sc.docsIssued) || 0)),
            firstTeleportAt: Math.floor(Number(sc.firstTeleportAt) || 0)
        };
        const bs = data && data.bagStashes && typeof data.bagStashes === 'object' ?
            data.bagStashes : {};
        this.bagStashes = {};
        Object.keys(bs).forEach((k) => {
            if (bs[k] && typeof bs[k] === 'object' && !Array.isArray(bs[k])) {
                this.bagStashes[k] = bs[k];
            }
        });
        const dbag = data && data.deathBag && typeof data.deathBag === 'object' &&
            !Array.isArray(data.deathBag) ? data.deathBag : null;
        this.deathBag = (dbag && dbag.quadrantId &&
            Array.isArray(dbag.bag) && Array.isArray(dbag.belt)) ? {
            quadrantId: String(dbag.quadrantId),
            x: Math.round((Number(dbag.x) || 0) * 100) / 100,
            y: Math.round((Number(dbag.y) || 0) * 100) / 100,
            z: Math.round((Number(dbag.z) || 0) * 100) / 100,
            bag: dbag.bag,
            belt: dbag.belt,
            ts: Math.floor(Number(dbag.ts) || 0)
        } : null;
    }

    getStatsClient() {
        const s = this.statsClient || {};
        return {
            teleports: Math.max(0, Math.floor(Number(s.teleports) || 0)),
            docsIssued: Math.max(0, Math.floor(Number(s.docsIssued) || 0)),
            firstTeleportAt: Math.floor(Number(s.firstTeleportAt) || 0)
        };
    }

    recordTeleport() {
        if (!this.statsClient) {
            this.statsClient = { teleports: 0, docsIssued: 0, firstTeleportAt: 0 };
        }
        this.statsClient.teleports += 1;
        if (!this.statsClient.firstTeleportAt) {
            this.statsClient.firstTeleportAt = Date.now();
        }
        this._changed();
    }

    getDocs() {
        return this._serializeBurocraciaDocs();
    }

    hasPasaporte(factionKey) {
        const p = this.docs && this.docs.pasaporte;
        if (!p) return false;
        return !factionKey || p.faction === factionKey;
    }

    hasMapaPapel() {
        return !!(this.docs && this.docs.mapaPapel);
    }

    getCredito() {
        const c = this.docs && this.docs.credito;
        if (!c) return null;
        return {
            limit: Math.max(0, Math.floor(Number(c.limit) || 0)),
            debt: Math.max(0, Math.floor(Number(c.debt) || 0)),
            balance: Math.max(0, Math.floor(Number(c.balance) || 0)),
            faction: INV_CURRENCY_KEYS.includes(c.faction) ? c.faction : '',
            issuedAt: Math.floor(Number(c.issuedAt) || 0)
        };
    }

    // Cuenta de crédito en la municipalidad propia: depositar pasa moneda de
    // la billetera a la cuenta (bóveda de la facción). Primero salda la
    // deuda; el resto queda como saldo a favor usable en esa misma moneda.
    depositCredit(factionKey, amount) {
        const cr = this.getCredito();
        if (!cr) return { ok: false, error: 'Sin línea de crédito: emitila en la ventanilla 3' };
        if (cr.faction && cr.faction !== factionKey) {
            return { ok: false, error: 'Tu cuenta es de ' + cr.faction + ': depositá en tu municipalidad' };
        }
        const wallet = this.getCurrency(factionKey);
        let amt = amount === 'all' ? wallet : Math.floor(Number(amount) || 0);
        amt = Math.max(0, Math.min(wallet, amt));
        if (amt <= 0) return { ok: false, error: wallet > 0 ? 'Monto inválido' : 'No tenés ' + factionKey + ' en tu billetera' };
        if (!this.spendCurrency(factionKey, amt)) return { ok: false, error: 'Saldo insuficiente en tu billetera' };
        const repaid = Math.min(cr.debt, amt);
        this.docs.credito.debt = cr.debt - repaid;
        this.docs.credito.balance = cr.balance + (amt - repaid);
        if (!this.docs.credito.faction) this.docs.credito.faction = factionKey;
        this._changed();
        return {
            ok: true, amount: amt, repaid: repaid, toBalance: amt - repaid,
            debt: this.docs.credito.debt, balance: this.docs.credito.balance
        };
    }

    withdrawCredit(factionKey, amount) {
        const cr = this.getCredito();
        if (!cr) return { ok: false, error: 'Sin línea de crédito activa' };
        if (cr.faction && cr.faction !== factionKey) {
            return { ok: false, error: 'Tu cuenta es de ' + cr.faction + ': retirá en tu municipalidad' };
        }
        let amt = amount === 'all' ? cr.balance : Math.floor(Number(amount) || 0);
        amt = Math.max(0, Math.min(cr.balance, amt));
        if (amt <= 0) return { ok: false, error: 'Sin saldo a favor en tu cuenta' };
        this.docs.credito.balance = cr.balance - amt;
        if (!this.docs.credito.faction) this.docs.credito.faction = factionKey;
        this.addCurrency(factionKey, amt);
        return {
            ok: true, amount: amt,
            debt: this.docs.credito.debt, balance: this.docs.credito.balance
        };
    }

    // Cambio de moneda (Guarida del Gato): la cotización la calcula el host
    // según la influencia del cuadrante; acá solo se mueven los saldos.
    exchangeCurrency(fromKey, toKey, amountFrom, amountTo) {
        if (!INV_CURRENCY_KEYS.includes(fromKey) || !INV_CURRENCY_KEYS.includes(toKey) || fromKey === toKey) {
            return { ok: false, error: 'Par de monedas inválido' };
        }
        const fromAmt = Math.max(0, Math.floor(Number(amountFrom) || 0));
        const toAmt = Math.max(0, Math.floor(Number(amountTo) || 0));
        if (fromAmt <= 0 || toAmt <= 0) return { ok: false, error: 'Monto inválido' };
        if (this.getCurrency(fromKey) < fromAmt) return { ok: false, error: 'Saldo insuficiente' };
        if (!this.spendCurrency(fromKey, fromAmt)) return { ok: false, error: 'Saldo insuficiente' };
        this.addCurrency(toKey, toAmt);
        this._changed();
        return { ok: true, fromAmount: fromAmt, toAmount: toAmt };
    }

    // Paga un trámite con saldo de la moneda indicada; si falta, usa primero
    // el saldo a favor de la cuenta (solo en su moneda) y después la deuda de
    // la línea hasta su límite. Devuelve el desglose para reembolsar.
    payTramite(factionKey, amount) {
        const cost = Math.max(0, Math.floor(Number(amount) || 0));
        if (!INV_CURRENCY_KEYS.includes(factionKey)) {
            return { ok: false, error: 'Facción inválida' };
        }
        const balance = this.getCurrency(factionKey);
        if (balance >= cost) {
            if (cost > 0) this.spendCurrency(factionKey, cost);
            return { ok: true, fromBalance: cost, fromCredit: 0, fromDeposit: 0 };
        }
        const credito = this.getCredito();
        if (!credito) return { ok: false, error: 'Saldo insuficiente y sin crédito' };
        let deficit = cost - balance;
        let fromDeposit = 0;
        if (credito.faction === factionKey && credito.balance > 0) {
            fromDeposit = Math.min(credito.balance, deficit);
            deficit -= fromDeposit;
        }
        if (deficit > credito.limit - credito.debt) {
            return { ok: false, error: 'Saldo insuficiente y crédito agotado' };
        }
        if (balance > 0) this.spendCurrency(factionKey, balance);
        if (fromDeposit > 0) this.docs.credito.balance = credito.balance - fromDeposit;
        this.docs.credito.debt = credito.debt + deficit;
        this._changed();
        return { ok: true, fromBalance: balance, fromCredit: deficit, fromDeposit: fromDeposit };
    }

    refundTramite(factionKey, payment) {
        if (!payment) return;
        if (payment.fromBalance > 0) this.addCurrency(factionKey, payment.fromBalance);
        if (this.docs && this.docs.credito) {
            let touched = false;
            if (payment.fromCredit > 0) {
                const debt = Math.max(0, Math.floor(Number(this.docs.credito.debt) || 0));
                this.docs.credito.debt = Math.max(0, debt - payment.fromCredit);
                touched = true;
            }
            if (payment.fromDeposit > 0) {
                const bal = Math.max(0, Math.floor(Number(this.docs.credito.balance) || 0));
                this.docs.credito.balance = bal + payment.fromDeposit;
                touched = true;
            }
            if (touched) this._changed();
        }
    }

    issueDoc(kind, factionKey) {
        if (!this.docs) this.docs = this._emptyDocs();
        const now = Date.now();
        if (kind === 'pasaporte') {
            this.docs.pasaporte = { faction: factionKey, issuedAt: now };
        } else if (kind === 'mapaPapel') {
            this.docs.mapaPapel = { issuedAt: now };
        } else if (kind === 'credito') {
            this.docs.credito = { limit: INV_TRAMITE_DEFS.credito.limit, debt: 0, balance: 0, faction: factionKey, issuedAt: now };
        } else {
            return false;
        }
        if (!this.statsClient) {
            this.statsClient = { teleports: 0, docsIssued: 0, firstTeleportAt: 0 };
        }
        this.statsClient.docsIssued += 1;
        this._changed();
        return true;
    }

    // Reinicio total de la progresión local (época nueva de Argenlandia):
    // mochila/billetera/documentos/contadores a cero. La nube lo dispara
    // cuando la época del servidor cambió; ver persist/cloud-save.js.
    resetProfile() {
        this._suspendPersist = true;
        try {
            this.bagTier = 0;
            this.slots = new Array(INV_MAX_BAG_SLOTS).fill(null);
            this.quickSlots = new Array(INV_BELT_SLOTS).fill(null);
            this.craftedFlags = {};
            this.benchRegistry = [];
            this._keys = [];
            this.selectedSlot = 0;
            this.equippedItem = null;
            this._resetEconomy();
        } finally {
            this._suspendPersist = false;
        }
        this._changed();
    }

    // Cupones de reclamo: ítems físicos de la mochila que se gastan al
    // reclamar un tile. El expediente ya no es un estado con vencimiento:
    // el papel queda en la mochila hasta que se usa.
    territorioTramiteStatus(factionKey) {
        const charges = this.countCupones();
        if (charges > 0) return { ok: true, reason: 'ok', charges: charges };
        return { ok: false, reason: 'sin-cupones', charges: 0 };
    }

    grantTerritorioTramite(factionKey) {
        const added = this.addCupones(INV_TRAMITE_DEFS.territorio.charges);
        return { ok: added > 0, charges: this.countCupones(), added: added };
    }

    consumeTerritorioTramite(factionKey) {
        return this.consumeCupon();
    }

    countCupones() {
        let n = 0;
        for (const arr of [this.slots, this.quickSlots]) {
            if (!arr) continue;
            for (const s of arr) {
                if (s && s.id === 'cupon_reclamo') {
                    n += Math.max(0, Math.floor(Number(s.quantity) || 0));
                }
            }
        }
        return n;
    }

    addCupones(amount) {
        const want = Math.max(0, Math.floor(Number(amount) || 0));
        if (!want) return 0;
        const proto = {
            id: 'cupon_reclamo',
            name: 'Cupón de reclamo',
            type: 'key',
            stackable: true,
            maxStack: 99
        };
        const left = this._addStacks(proto, want, ['bag', 'belt']);
        const added = want - left;
        if (added > 0) this._changed();
        else this._notify('Mochila llena: no entran los cupones');
        return added;
    }

    consumeCupon() {
        if (this.countCupones() <= 0) return false;
        return this.removeItemById('cupon_reclamo', 1);
    }

    // ---------- Equipaje en custodia por cuadrante (teletransporte) ----------
    // El teletransportador entre capitales no mueve objetos: tu mochila queda
    // guardada en la capital de origen y al volver la recuperás. Se guarda
    // como perfil completo (sin bagStashes anidado) por cuadrante de origen.
    _serializeBagStashes() {
        const out = {};
        const src = this.bagStashes || {};
        Object.keys(src).forEach((k) => {
            try { out[k] = JSON.parse(JSON.stringify(src[k])); } catch (e) {}
        });
        return out;
    }

    _serializeWithoutStashes() {
        const p = this.serializeProfile();
        delete p.bagStashes;
        return p;
    }

    stashCurrentBag(qid) {
        if (!qid) return;
        if (!this.bagStashes) this.bagStashes = {};
        this.bagStashes[qid] = this._serializeWithoutStashes();
    }

    getBagStash(qid) {
        return (this.bagStashes && qid) ? (this.bagStashes[qid] || null) : null;
    }

    restoreBagStash(qid) {
        const stash = this.getBagStash(qid);
        if (!stash) return false;
        const keepStashes = this.bagStashes || {};
        delete keepStashes[qid];
        // Solo viaja la mochila: identidad (documentos, moneda, progreso,
        // tier de mochila) es global y se conserva la actual, para no
        // perder ni el pasaporte recién emitido ni la guita ganada afuera.
        const merged = JSON.parse(JSON.stringify(stash));
        merged.currencies = JSON.parse(JSON.stringify(this.currencies || {}));
        merged.marketProgress = JSON.parse(JSON.stringify(this.marketProgress || {}));
        merged.docs = this._serializeBurocraciaDocs();
        merged.statsClient = this.getStatsClient();
        merged.bagTier = Math.max(this.bagTier || 0, Math.floor(Number(merged.bagTier) || 0));
        merged.craftedFlags = Object.assign({}, merged.craftedFlags || {}, this.craftedFlags || {});
        let ok = false;
        try { ok = this.applyProfile(merged); }
        catch (e) { ok = false; }
        this.bagStashes = keepStashes;
        if (ok) this._changed();
        return ok;
    }

    // Vacía solo la mochila (slots/equipo, cupones incluidos: iban en el
    // stash). Moneda, documentos y contadores quedan intactos: son
    // perfil/billetera, no equipaje transportable.
    // Muerte en cuadrante: la mochila y el cinturón quedan en el piso como
    // deathBag persistente (recuperable volviendo al lugar); el jugador
    // reaparece con la mochila vacía pero conserva perfil/billetera/docs.
    setDeathBag(qid, pos) {
        const packArr = (arr) => (arr || []).map((s) => (s ? this._packSlot(s) : null));
        const bag = packArr(this.slots);
        const belt = packArr(this.quickSlots);
        const hasItems = bag.some(Boolean) || belt.some(Boolean);
        this.deathBag = {
            quadrantId: qid || null,
            x: Math.round(((pos && pos.x) || 0) * 100) / 100,
            y: Math.round(((pos && pos.y) || 0) * 100) / 100,
            z: Math.round(((pos && pos.z) || 0) * 100) / 100,
            bag: bag,
            belt: belt,
            ts: Date.now()
        };
        this.resetBagOnly();
        return hasItems;
    }

    recoverDeathBag() {
        const dbag = this.deathBag;
        if (!dbag) return { ok: false, remaining: 0 };
        const leftBag = [];
        const leftBelt = [];
        let remaining = 0;
        const tryAdd = (entry, leftArr) => {
            if (!entry) return;
            const def = (typeof ITEM_DEFINITIONS !== 'undefined' &&
                ITEM_DEFINITIONS[entry.id]) || null;
            const proto = def ? Object.assign({}, def, entry) : Object.assign({}, entry);
            if (!this.addItem(proto)) {
                leftArr.push(entry);
                remaining++;
            }
        };
        (dbag.bag || []).forEach((e) => tryAdd(e, leftBag));
        (dbag.belt || []).forEach((e) => tryAdd(e, leftBelt));
        if (remaining === 0) {
            this.deathBag = null;
        } else {
            this.deathBag = Object.assign({}, dbag, { bag: leftBag, belt: leftBelt });
        }
        this._changed();
        return { ok: remaining === 0, remaining: remaining };
    }

    resetBagOnly() {
        this.slots = new Array(INV_MAX_BAG_SLOTS).fill(null);
        this.quickSlots = new Array(INV_BELT_SLOTS).fill(null);
        this.equippedItem = null;
        this.selectedSlot = 0;
        this._keys = [];
        try { if (this.player) this.player.heldItem = null; } catch (e) {}
        try { if (typeof detachOrphanToolModels === 'function') detachOrphanToolModels(); } catch (e2) {}
        try { if (this.player && this.player.updateToolModelVisibility) this.player.updateToolModelVisibility(); } catch (e3) {}
        this._changed();
    }

    _countItemId(id) {
        let n = 0;
        for (const arr of [this.slots, this.quickSlots]) {
            if (!arr) continue;
            for (const s of arr) {
                if (s && s.id === id) n += Math.max(0, Math.floor(Number(s.quantity) || 0));
            }
        }
        return n;
    }

    // Inventario precargado de misión: vacía la mochila y mete el equipo.
    applyItemLoadout(loadout) {
        this.resetBagOnly();
        if (!Array.isArray(loadout)) return 0;
        let addedTotal = 0;
        loadout.forEach((entry) => {
            if (!entry || !entry.id) return;
            const qty = Math.max(1, Math.floor(Number(entry.qty) || 1));
            if (INV_RESOURCE_KEYS.includes(entry.id)) {
                addedTotal += this.addResource(entry.id, qty);
                return;
            }
            const def = (typeof ITEM_DEFINITIONS !== 'undefined' && ITEM_DEFINITIONS[entry.id]) || null;
            if (!def) return;
            if (def.type === 'ammo') {
                addedTotal += this.addAmmoAmount(def.ammoType, qty);
                return;
            }
            const before = this._countItemId(entry.id);
            this.addItem(Object.assign({}, def, { id: entry.id, quantity: qty }));
            addedTotal += Math.max(0, this._countItemId(entry.id) - before);
        });
        return addedTotal;
    }

    // ---------- Vistas compatibles: resources / ammo ----------
    _installPools() {
        const self = this;
        this.resources = {
            get keys() { return self._keys; },
            set keys(v) { self._keys = Array.isArray(v) ? v : []; }
        };
        INV_RESOURCE_KEYS.forEach((k) => {
            Object.defineProperty(this.resources, k, {
                enumerable: true,
                configurable: true,
                get() { return self.countResource(k); },
                set(v) { self.setResourceTotal(k, v); }
            });
        });
        this.ammo = {};
        INV_AMMO_TYPES.forEach((t) => {
            Object.defineProperty(this.ammo, t, {
                enumerable: true,
                configurable: true,
                get() { return self.countAmmo(t); },
                set(v) { self.setAmmoTotal(t, v); }
            });
        });
    }

    // ---------- Helpers de slots ----------
    _areaArr(area) {
        return area === 'belt' ? this.quickSlots : this.slots;
    }
    _areaLimit(area) {
        return area === 'belt' ? this.quickSlots.length : Math.min(this.capacity, this.slots.length);
    }
    _areaName(area) {
        return area === 'belt' ? 'el cinturón' : 'la mochila';
    }
    get capacity() {
        const t = INV_BAG_TIERS[Math.max(0, Math.min(INV_BAG_TIERS.length - 1, this.bagTier | 0))];
        return t ? t.slots : INV_BAG_TIERS[0].slots;
    }
    get bagTierName() {
        const t = INV_BAG_TIERS[Math.max(0, Math.min(INV_BAG_TIERS.length - 1, this.bagTier | 0))];
        return t ? t.name : INV_BAG_TIERS[0].name;
    }
    get nextBagTier() {
        return this.bagTier < INV_BAG_TIERS.length - 1 ? INV_BAG_TIERS[this.bagTier + 1] : null;
    }
    get usedBagSlots() {
        let n = 0;
        for (let i = 0; i < this.capacity; i++) if (this.slots[i]) n++;
        return n;
    }
    get usedBeltSlots() {
        let n = 0;
        for (let i = 0; i < this.quickSlots.length; i++) if (this.quickSlots[i]) n++;
        return n;
    }
    // Lista plana compatible con el código viejo (cinturón primero).
    get items() {
        const out = [];
        for (let i = 0; i < this.quickSlots.length; i++) if (this.quickSlots[i]) out.push(this.quickSlots[i]);
        for (let i = 0; i < this.capacity; i++) if (this.slots[i]) out.push(this.slots[i]);
        return out;
    }
    findSlot(item) {
        if (!item) return null;
        for (let i = 0; i < this.quickSlots.length; i++) {
            if (item === this.quickSlots[i]) return { area: 'belt', idx: i };
        }
        for (let i = 0; i < this.capacity; i++) {
            if (item === this.slots[i]) return { area: 'bag', idx: i };
        }
        return null;
    }
    itemAt(area, idx) {
        const arr = this._areaArr(area);
        if (!arr || idx < 0 || idx >= this._areaLimit(area)) return null;
        return arr[idx] || null;
    }
    firstEmpty(area) {
        const arr = this._areaArr(area);
        const lim = this._areaLimit(area);
        for (let i = 0; i < lim; i++) if (!arr[i]) return i;
        return -1;
    }
    _orderFor(proto) {
        // Herramientas/armas al cinturón; recursos/municiones a la mochila.
        const beltFirst = proto && (proto.type === 'tool' || proto.type === 'weapon');
        return beltFirst ? ['belt', 'bag'] : ['bag', 'belt'];
    }
    _maxStack(item) {
        if (!item) return 1;
        if (typeof item.maxStack === 'number' && item.maxStack > 0) return item.maxStack;
        if (item.type === 'ammo') return INV_AMMO_STACK[item.ammoType] || 60;
        if (item.type === 'resource') return INV_RESOURCE_STACK;
        return item.stackable ? 99 : 1;
    }
    _stackKey(item) {
        if (!item) return '';
        return [item.type || '', item.resourceKey || item.id || '', item.ammoType || ''].join('|');
    }
    _sameStack(a, b) {
        return !!a && !!b && this._stackKey(a) === this._stackKey(b);
    }
    _addStacks(proto, qty, order) {
        let left = Math.max(0, Math.floor(qty || 0));
        if (left <= 0) return 0;
        for (const area of order) {
            if (left <= 0) break;
            const arr = this._areaArr(area);
            const lim = this._areaLimit(area);
            for (let i = 0; i < lim && left > 0; i++) {
                const s = arr[i];
                if (!s || !this._sameStack(s, proto)) continue;
                const max = this._maxStack(s);
                if ((s.quantity || 0) >= max) continue;
                const take = Math.min(max - (s.quantity || 0), left);
                s.quantity = (s.quantity || 0) + take;
                left -= take;
            }
            for (let i = 0; i < lim && left > 0; i++) {
                if (arr[i]) continue;
                const max = this._maxStack(proto);
                const take = Math.min(max, left);
                const copy = Object.assign({}, proto);
                copy.quantity = take;
                arr[i] = copy;
                left -= take;
            }
        }
        return left;
    }
    _addUnique(proto, order) {
        for (const area of order) {
            const idx = this.firstEmpty(area);
            if (idx >= 0) {
                const copy = Object.assign({}, proto);
                copy.quantity = 1;
                this._areaArr(area)[idx] = copy;
                return true;
            }
        }
        return false;
    }

    // ---------- Alta de objetos ----------
    addItem(item) {
        if (!item) return false;
        if (item.type === 'ammo') {
            const added = this.addAmmoAmount(item.ammoType, item.amount || item.quantity || 1);
            return added > 0;
        }
        if (item.type === 'resource') {
            const key = item.resourceKey || item.id;
            const added = this.addResource(key, item.amount || item.quantity || 1);
            return added > 0;
        }
        const qty = Math.max(1, Math.floor(item.quantity || 1));
        let left = qty;
        if (item.stackable) {
            left = this._addStacks(Object.assign({}, item, { quantity: qty }), qty, this._orderFor(item));
        } else {
            for (const area of this._orderFor(item)) {
                if (this._addUnique(item, [area])) { left -= 1; break; }
            }
        }
        const added = qty - left;
        if (added > 0) this._changed();
        else this._notify('Mochila llena');
        return left === 0;
    }

    addResource(key, amount) {
        if (!INV_RESOURCE_KEYS.includes(key)) return 0;
        const want = Math.max(0, Math.floor(amount || 0));
        if (!want) return 0;
        const proto = {
            id: key,
            name: INV_RESOURCE_NAMES[key] || key,
            type: 'resource',
            resourceKey: key,
            stackable: true,
            maxStack: INV_RESOURCE_STACK
        };
        const left = this._addStacks(proto, want, ['bag', 'belt']);
        const added = want - left;
        if (added > 0) this._changed();
        else this._notify('Mochila llena: no entra ' + (INV_RESOURCE_NAMES[key] || key).toLowerCase());
        return added;
    }

    countResource(key) {
        let n = 0;
        for (let i = 0; i < this.capacity; i++) {
            const s = this.slots[i];
            if (s && s.type === 'resource' && (s.resourceKey || s.id) === key) n += s.quantity || 0;
        }
        for (let i = 0; i < this.quickSlots.length; i++) {
            const s = this.quickSlots[i];
            if (s && s.type === 'resource' && (s.resourceKey || s.id) === key) n += s.quantity || 0;
        }
        return n;
    }

    removeResource(key, amount) {
        let left = Math.max(0, Math.floor(amount || 0));
        if (left <= 0) return 0;
        const want = left;
        const areas = [['bag', this.slots], ['belt', this.quickSlots]];
        for (const [area, arr] of areas) {
            const lim = this._areaLimit(area);
            for (let i = 0; i < lim && left > 0; i++) {
                const s = arr[i];
                if (!s || s.type !== 'resource' || (s.resourceKey || s.id) !== key) continue;
                const take = Math.min(s.quantity || 0, left);
                s.quantity -= take;
                left -= take;
                if ((s.quantity || 0) <= 0) arr[i] = null;
            }
        }
        const removed = want - left;
        if (removed > 0) this._changed();
        return removed;
    }

    setResourceTotal(key, total) {
        const target = Math.max(0, Math.floor(total || 0));
        const cur = this.countResource(key);
        if (target > cur) return this.addResource(key, target - cur);
        if (target < cur) return -this.removeResource(key, cur - target);
        return 0;
    }

    addAmmoAmount(type, amount) {
        if (!INV_AMMO_TYPES.includes(type)) return 0;
        const want = Math.max(0, Math.floor(amount || 0));
        if (!want) return 0;
        const proto = {
            id: type + '_ammo',
            name: 'Balas de ' + (INV_AMMO_NAMES[type] || type).toLowerCase(),
            type: 'ammo',
            ammoType: type,
            stackable: true,
            maxStack: INV_AMMO_STACK[type] || 60,
            amount: 1
        };
        const left = this._addStacks(proto, want, ['bag', 'belt']);
        const added = want - left;
        if (added > 0) this._changed();
        else this._notify('Mochila llena: no entra munición');
        return added;
    }

    // Compat: devuelve true si entró al menos una bala.
    addAmmo(type, amount) {
        return this.addAmmoAmount(type, amount) > 0;
    }

    countAmmo(type) {
        let n = 0;
        const check = (s) => {
            if (s && s.type === 'ammo' && s.ammoType === type) n += s.quantity || 0;
        };
        for (let i = 0; i < this.capacity; i++) check(this.slots[i]);
        for (let i = 0; i < this.quickSlots.length; i++) check(this.quickSlots[i]);
        return n;
    }

    removeAmmo(type, amount) {
        let left = Math.max(0, Math.floor(amount || 0));
        if (left <= 0) return 0;
        const want = left;
        const areas = [['bag', this.slots], ['belt', this.quickSlots]];
        for (const [area, arr] of areas) {
            const lim = this._areaLimit(area);
            for (let i = 0; i < lim && left > 0; i++) {
                const s = arr[i];
                if (!s || s.type !== 'ammo' || s.ammoType !== type) continue;
                const take = Math.min(s.quantity || 0, left);
                s.quantity -= take;
                left -= take;
                if ((s.quantity || 0) <= 0) arr[i] = null;
            }
        }
        const removed = want - left;
        if (removed > 0) this._changed();
        return removed;
    }

    setAmmoTotal(type, total) {
        const target = Math.max(0, Math.floor(total || 0));
        const cur = this.countAmmo(type);
        if (target > cur) return this.addAmmoAmount(type, target - cur);
        if (target < cur) return -this.removeAmmo(type, cur - target);
        return 0;
    }

    useAmmo(type, amount) {
        if (this.countAmmo(type) < (amount || 1)) {
            try { playSound('weapon_empty'); } catch (e) {}
            return false;
        }
        this.removeAmmo(type, amount || 1);
        this.updateAmmoUI();
        return true;
    }

    // ---------- Baja / movimiento ----------
    removeItem(item, quantity = 1) {
        const loc = this.findSlot(item);
        if (!loc) return false;
        const arr = this._areaArr(loc.area);
        const slot = arr[loc.idx];
        if (!slot) return false;
        const qty = Math.max(1, Math.floor(quantity || 1));
        if (slot.stackable && (slot.quantity || 1) > qty) {
            slot.quantity -= qty;
        } else {
            arr[loc.idx] = null;
            if (this.equippedItem === slot) this.unequipItem();
        }
        this._changed();
        return true;
    }

    removeItemById(id, quantity = 1) {
        let left = Math.max(1, Math.floor(quantity || 1));
        const areas = [['bag', this.slots], ['belt', this.quickSlots]];
        for (const [area, arr] of areas) {
            const lim = this._areaLimit(area);
            for (let i = 0; i < lim && left > 0; i++) {
                const s = arr[i];
                if (!s || s.id !== id) continue;
                const take = Math.min(left, s.stackable ? (s.quantity || 1) : 1);
                if (s.stackable && (s.quantity || 1) > take) s.quantity -= take;
                else {
                    arr[i] = null;
                    if (this.equippedItem === s) this.unequipItem();
                }
                left -= take;
            }
        }
        if (left < Math.max(1, Math.floor(quantity || 1))) {
            this._changed();
            return true;
        }
        return false;
    }

    hasItemId(id) {
        return this.items.some((it) => it && it.id === id);
    }

    // Mueve/mezcla entre cinturón y mochila. Devuelve true si cambió algo.
    moveItem(fromArea, fromIdx, toArea, toIdx) {
        if (fromArea !== 'belt' && fromArea !== 'bag') return false;
        if (toArea !== 'belt' && toArea !== 'bag') return false;
        const fromArr = this._areaArr(fromArea);
        const toArr = this._areaArr(toArea);
        if (fromIdx < 0 || fromIdx >= this._areaLimit(fromArea)) return false;
        if (toIdx < 0 || toIdx >= this._areaLimit(toArea)) return false;
        if (fromArea === toArea && fromIdx === toIdx) return true;
        const a = fromArr[fromIdx];
        if (!a) return false;
        const b = toArr[toIdx];
        if (b && a.stackable && b.stackable && this._sameStack(a, b)) {
            const max = this._maxStack(b);
            const space = Math.max(0, max - (b.quantity || 0));
            if (space > 0) {
                const take = Math.min(space, a.quantity || 1);
                b.quantity = (b.quantity || 0) + take;
                if (a.stackable && (a.quantity || 1) > take) a.quantity -= take;
                else fromArr[fromIdx] = null;
                this._changed();
                return true;
            }
        }
        fromArr[fromIdx] = b || null;
        toArr[toIdx] = a;
        this._changed();
        return true;
    }

    // Mueve un objeto al primer hueco de la mochila. Devuelve el índice o -1.
    moveToBag(area, idx) {
        const free = this.firstEmpty('bag');
        if (free < 0) return -1;
        return this.moveItem(area, idx, 'bag', free) ? free : -1;
    }

    // ---------- Equipar / usar ----------
    equipItem(item) {
        if (!item || !this.findSlot(item)) return false;
        try {
            if (item && !item.model && item.toolType) {
                for (const k in ITEM_DEFINITIONS) {
                    const d = ITEM_DEFINITIONS[k];
                    if (d.toolType === item.toolType && d.createModel) { item.model = d.createModel(); break; }
                }
            }
            if (typeof attachToolModel === 'function') attachToolModel(item, null);
        } catch (e) {}

        if (this.equippedItem === item) return true;

        if (this.equippedItem?.model) this.equippedItem.model.visible = false;
        if (item.model) item.model.visible = true;
        this.equippedItem = item;

        if (item.toolType) this.player.currentTool = item.toolType;
        try {
            if (this.player && typeof this.player.syncFistsGuardGate === 'function') {
                this.player.syncFistsGuardGate();
            }
        } catch (e) {}

        if (item.ammoType) {
            this.ensureWeaponMagazine(item);
            if ((item.magazine || 0) <= 0 && this.countAmmo(item.ammoType) > 0) this.reloadWeapon();
        }

        this._changed();
        updateActionButton();
        try { if (this.player && typeof this.player.updateToolModelVisibility === 'function') this.player.updateToolModelVisibility(); } catch (e) {}
        return true;
    }

    unequipItem() {
        // Don't force-hide: holster path (syncBodyToolMount) may keep pistol visible on hip_R.
        if (this.equippedItem?.model &&
            !(this.equippedItem.model.userData && this.equippedItem.model.userData._bodyHolstered)) {
            this.equippedItem.model.visible = false;
        }
        this.equippedItem = null;
        this._changed();
    }

    useItem(item) {
        if (!item || item.type !== 'consumable') return false;
        if (item.healAmount > 0) {
            if (this.player.health >= (this.player.maxHealth || 100)) {
                this._notify('Vida al máximo');
                return false;
            }
            this.player.health = Math.min(this.player.maxHealth || 100, this.player.health + (item.healAmount || 30));
            try { this.player.updateStatsHUD(); playSound('health-regen'); } catch (e) {}
            return this.removeItem(item, 1);
        }
        this._notify('Ese consumible no se puede usar');
        return false;
    }

    // ---------- Armas / recarga ----------
    getMagazineSize(item) {
        if (!item) return 0;
        if (typeof item.magazineSize === 'number' && item.magazineSize > 0) return item.magazineSize;
        const byType = { pistol: 12, rifle: 30, shotgun: 6, energy: 20 };
        return byType[item.ammoType] || 12;
    }

    ensureWeaponMagazine(item) {
        if (!item || !item.ammoType) return;
        if (typeof item.magazineSize !== 'number' || item.magazineSize <= 0) {
            item.magazineSize = this.getMagazineSize(item);
        }
        if (typeof item.magazine !== 'number' || item.magazine < 0) item.magazine = 0;
        if (item.magazine > item.magazineSize) item.magazine = item.magazineSize;
    }

    reloadWeapon() {
        const item = this.equippedItem;
        if (!item || !item.ammoType) return false;
        this.ensureWeaponMagazine(item);
        const magSize = item.magazineSize;
        const cur = item.magazine || 0;
        if (cur >= magSize) {
            try { if (typeof lvToast === 'function') lvToast('Cargador lleno'); } catch (e) {}
            return false;
        }
        const reserve = this.countAmmo(item.ammoType);
        if (reserve <= 0) {
            try { playSound('weapon_empty'); } catch (e) {}
            try { if (typeof lvToast === 'function') lvToast('Sin balas de reserva'); } catch (e) {}
            return false;
        }
        const take = Math.min(magSize - cur, reserve);
        this.removeAmmo(item.ammoType, take);
        item.magazine = cur + take;
        // Reload SFX/VFX come from body.on('reload'|'reload_seat'|'reloaded') via bindBodyJuice
        this.updateAmmoUI();
        try { if (typeof shootCooldown !== 'undefined') shootCooldown = Math.max(shootCooldown || 0, 0.55); } catch (e) {}
        // Fase C: reload pose on body (emits reload → seat → reloaded)
        try {
            if (typeof player !== 'undefined' && player && player.body) {
                if (typeof player.body.playReload === 'function') player.body.playReload();
                else if (typeof player.body.setAction === 'function') player.body.setAction('reload');
            }
        } catch (e) {}
        this._changed();
        return true;
    }

    getMaxAmmo(type) {
        // Ya no hay tope global: el límite es el espacio físico de la mochila.
        return 9999;
    }

    // ---------- Mochila: mejoras ----------
    upgradeBackpack(tier) {
        const t = Math.max(0, Math.min(INV_BAG_TIERS.length - 1, Math.floor(tier || 0)));
        if (t <= this.bagTier) return false;
        this.bagTier = t;
        this._changed();
        try { if (typeof lvToast === 'function') lvToast('Mochila: ' + this.bagTierName + ' (' + this.capacity + ' espacios)'); } catch (e) {}
        return true;
    }

    resetAll() {
        this.slots = new Array(this.slots.length || INV_MAX_BAG_SLOTS).fill(null);
        for (let i = 0; i < this.quickSlots.length; i++) this.quickSlots[i] = null;
        this.bagTier = 0;
        this.equippedItem = null;
        this.selectedSlot = 0;
        this.craftedFlags = {};
        this._keys = [];
        this._resetEconomy();
        this._changed();
    }

    // ---------- Llaves ----------
    addKey(keyId, keyName) {
        if (!this._keys.some(k => k.id === keyId)) {
            this._keys.push({ id: keyId, name: keyName });
            this._changed();
            return true;
        }
        return false;
    }
    hasKey(keyId) {
        return this._keys.some(k => k.id === keyId);
    }
    removeKey(keyId) {
        const i = this._keys.findIndex(k => k.id === keyId);
        if (i < 0) return false;
        this._keys.splice(i, 1);
        this._changed();
        return true;
    }

    spendResources(cost) {
        if (!cost) return true;
        for (const k in cost) {
            if (this.countResource(k) < cost[k]) return false;
        }
        for (const k in cost) this.removeResource(k, cost[k]);
        return true;
    }

    // ---------- Refresco de UI ----------
    _notify(msg) {
        try {
            if (typeof lvToast === 'function') lvToast(msg);
            else if (typeof showMessage === 'function') showMessage(msg);
        } catch (e) {}
    }

    _changed() {
        try { this.updateInventoryUI(); } catch (e) {}
        try { this.updateQuickSlotUI(); } catch (e) {}
        try { this.updateAmmoUI(); } catch (e) {}
        try { this.updateWeaponHUD(); } catch (e) {}
        try { if (typeof updateResourceHUD === 'function') updateResourceHUD(); } catch (e) {}
        try { if (typeof marketOpen !== 'undefined' && marketOpen && typeof refreshMarketModal === 'function') refreshMarketModal(); } catch (e) {}
        try { if (typeof invOpen !== 'undefined' && invOpen && typeof refreshInvModal === 'function') refreshInvModal(); } catch (e) {}
        try { if (typeof refreshCraftUI === 'function') refreshCraftUI(); } catch (e) {}
        try {
            if (typeof benchOpen !== 'undefined' && benchOpen && typeof renderBenchBaseUI === 'function') {
                renderBenchBaseUI(typeof currentBench !== 'undefined' ? currentBench : null);
            }
        } catch (e) {}
        try {
            if (typeof pauseUI !== 'undefined' && pauseUI.activeTab === 'craft' && typeof refreshTechTreeState === 'function') {
                refreshTechTreeState();
            }
        } catch (e) {}
        try { this.saveProfile(); } catch (e) {}
    }

    // HUD lateral legado (oculto): resumen corto.
    updateInventoryUI() {
        const inventoryDiv = document.getElementById('inventory');
        if (!inventoryDiv) return;
        let html = '<h3>Mochila ' + this.usedBagSlots + '/' + this.capacity + '</h3>';
        if (this._keys.length) {
            html += '<div class="keys"><h4>Llaves</h4><ul>';
            this._keys.forEach(key => { html += '<li>' + key.name + '</li>'; });
            html += '</ul></div>';
        }
        inventoryDiv.innerHTML = html;
    }

    updateAmmoUI() {
        const ammoDiv = document.getElementById('ammo');
        const ammoTypeDiv = document.getElementById('ammoType');
        if (!ammoDiv || !ammoTypeDiv) return;
        if (this.equippedItem?.ammoType) {
            this.ensureWeaponMagazine(this.equippedItem);
            const mag = this.equippedItem.magazine || 0;
            const magSize = this.equippedItem.magazineSize || this.getMagazineSize(this.equippedItem);
            const reserve = this.countAmmo(this.equippedItem.ammoType);
            ammoDiv.textContent = `${mag}/${magSize} | ${reserve}`;
            ammoTypeDiv.textContent = 'R RECARGAR · ' + String(this.equippedItem.ammoType).toUpperCase();
            if (mag <= 0) ammoDiv.style.color = 'red';
            else if (mag / magSize < 0.35) ammoDiv.style.color = '#ffcc66';
            else ammoDiv.style.color = 'white';
        } else {
            ammoDiv.textContent = '';
            ammoTypeDiv.textContent = '';
        }
    }

    updateWeaponHUD() {
        const weaponDiv = document.getElementById('weaponInfo');
        if (!weaponDiv) return;
        const hud = document.getElementById('weaponHud');
        const hasItem = !!this.equippedItem;
        if (hud) hud.style.display = hasItem ? 'block' : 'none';
        weaponDiv.innerHTML = '';
        const row = document.createElement('span');
        row.className = 'weapon-hud-row';
        const ico = document.createElement('span');
        ico.className = 'weapon-hud-ico';
        const item = this.equippedItem;
        const lookId = item
            ? (item.id || item.defKey || item.resourceKey || 'hands')
            : 'hands';
        if (typeof fillIconElement === 'function') {
            fillIconElement(ico, lookId, {
                size: 20,
                fallback: (typeof itemIcon === 'function' && item) ? itemIcon(item) : '✊'
            });
        }
        const name = document.createElement('span');
        name.textContent = item ? item.name : 'MANOS';
        row.appendChild(ico);
        row.appendChild(name);
        weaponDiv.appendChild(row);
    }

    // ---------- Cinturón / atajos ----------
    quickSelect(slotIndex) {
        if (slotIndex < 0 || slotIndex >= this.quickSlots.length) return;
        try {
            if (typeof isGremioBeltLocked === 'function' && isGremioBeltLocked()) {
                this._notify('Cinturón cerrado · lab a piñas');
                return;
            }
        } catch (eLock) {}
        const item = this.quickSlots[slotIndex];
        if (!item) {
            this.unequipItem();
            this.player.currentTool = TOOLS.HANDS;
            try {
                if (this.player && typeof this.player.syncFistsGuardGate === 'function') {
                    this.player.syncFistsGuardGate();
                }
            } catch (e) {}
            updateActionButton();
            this.updateQuickSlotUI();
            this.player.updateToolHUD();
            return;
        }
        if (item.type === 'consumable' && item.healAmount > 0) {
            this.useItem(item);
            this.updateQuickSlotUI();
            return;
        }
        if (item.toolType || item.type === 'weapon') {
            this.equipItem(item);
            this.player.currentTool = item.toolType || TOOLS.HANDS;
            try {
                if (this.player && typeof this.player.syncFistsGuardGate === 'function') {
                    this.player.syncFistsGuardGate();
                }
            } catch (e) {}
            updateActionButton();
        } else if (item.type === 'ammo' || item.type === 'resource') {
            this._notify('Ese espacio guarda ' + item.name + ' (no se equipa)');
        } else {
            this._notify(item.name + ' no se puede equipar');
        }
        this.updateQuickSlotUI();
        this.player.updateToolHUD();
    }

    assignToQuickSlot(item, slotIndex) {
        if (slotIndex < 0 || slotIndex >= this.quickSlots.length) return false;
        const loc = this.findSlot(item);
        if (!loc) return false;
        if (loc.area === 'belt') return this.moveItem('belt', loc.idx, 'belt', slotIndex);
        return this.moveItem('bag', loc.idx, 'belt', slotIndex);
    }

    clearQuickSlot(slotIndex) {
        if (slotIndex < 0 || slotIndex >= this.quickSlots.length) return false;
        if (!this.quickSlots[slotIndex]) return true;
        const free = this.firstEmpty('bag');
        if (free < 0) {
            this._notify('Mochila llena: no puedo moverlo');
            return false;
        }
        return this.moveItem('belt', slotIndex, 'bag', free);
    }

    updateQuickSlotUI() {
        const quickSlotElements = document.querySelectorAll('#quickSlots .quick-slot');
        quickSlotElements.forEach((el) => {
            const index = parseInt(el.getAttribute('data-slot'), 10);
            if (isNaN(index)) return;
            el.innerHTML = '';
            el.classList.remove('active', 'empty');
            const item = this.quickSlots[index];
            const icon = document.createElement('div');
            icon.className = 'quick-slot-icon';
            if (item) {
                if (typeof fillIconElement === 'function') {
                    fillIconElement(icon, item.id || item.defKey || item.resourceKey, {
                        size: 28,
                        fallback: (typeof itemIcon === 'function') ? itemIcon(item) : '❔'
                    });
                } else {
                    icon.textContent = (typeof itemIcon === 'function') ? itemIcon(item) : '❔';
                }
                el.setAttribute('title', item.name + (item.quantity > 1 ? ' x' + item.quantity : ''));
                if (item.stackable && (item.quantity || 1) > 1) {
                    const q = document.createElement('span');
                    q.className = 'quick-slot-qty';
                    q.textContent = item.quantity;
                    el.appendChild(q);
                }
                el.oncontextmenu = (e) => { e.preventDefault(); this.clearQuickSlot(index); };
                if (this.equippedItem === item) el.classList.add('active');
            } else {
                el.removeAttribute('title');
                icon.textContent = '＋';
                icon.style.opacity = '0.5';
                el.classList.add('empty');
                el.oncontextmenu = (e) => { e.preventDefault(); this.clearQuickSlot(index); };
            }
            const keyNum = document.createElement('div');
            keyNum.className = 'quick-slot-key';
            keyNum.textContent = index + 1;
            el.appendChild(icon);
            el.appendChild(keyNum);
        });
    }
}

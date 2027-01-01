// js/persist/cloud-save.js — Persistencia cloud de la progresión (Fase 1).
// Local-first: localStorage sigue mandando durante la partida; la nube recibe
// UN documento por jugador (players/{uid}) con flush diferido (90 s) y en
// eventos (trámite/reclamo/teletransporte vía flushNow del host). La época
// del mundo (worldMeta/current.epoch) invalida saves de eras anteriores:
// al cambiar, el perfil local se reinicia, limpio.
(function (global) {
  'use strict';

  var META_KEY = 'lagrieta_cloudsave_v1';
  var FLUSH_MS = 90 * 1000;
  var TICK_MS = 15 * 1000;

  var state = {
    started: false,
    uid: null,
    epoch: 0,
    rev: 0,
    dirty: false,
    inflight: false,
    loadDone: false,
    decision: null,
    pendingProfile: null,
    cloudRev: 0,
    serverStats: null,
    serverAchievements: null,
    idToken: null,
    lastTokenAt: 0,
    lastFlushAt: 0,
    lastPosition: null
  };

  function db() {
    try {
      if (typeof firebase !== 'undefined' && firebase.firestore) return firebase.firestore();
    } catch (e) {}
    return null;
  }

  function authUser() {
    try {
      var u = firebase.auth().currentUser;
      if (!u || !u.uid) return null;
      if (String(u.uid).indexOf('dev-local-') === 0) return null;
      return u;
    } catch (e) { return null; }
  }

  function playerInv() {
    try {
      if (typeof getPlayerInv === 'function') return getPlayerInv();
    } catch (e) {}
    return null;
  }

  function isTutorialActive() {
    try {
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'tutorial') return true;
    } catch (e) {}
    return false;
  }

  // Mismo criterio que Inventory.saveProfile: tutorial/lab no persisten.
  // En coop tampoco: el perfil de sala lo manda el host.
  function canPersist() {
    try {
      if (isTutorialActive()) return false;
      if (typeof isCombatLabActive === 'function' && isCombatLabActive()) return false;
      if (typeof LEVEL !== 'undefined' && LEVEL && LEVEL.current === 'combat_lab') return false;
      if (global.ONLINE && global.ONLINE.roomId) return false;
    } catch (e) {}
    return true;
  }

  function readMeta() {
    try {
      var raw = localStorage.getItem(META_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function saveMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify({
        uid: state.uid, epoch: state.epoch, rev: state.rev
      }));
    } catch (e) {}
  }

  function capturePosition() {
    try {
      if (typeof global.__lagrietaLastPosition === 'function') {
        return global.__lagrietaLastPosition();
      }
    } catch (e) {}
    return null;
  }

  function writeLastPosMirror(pos) {
    if (!pos || pos.mode !== 'quadrant') return;
    try { localStorage.setItem('lagrieta_lastpos_v1', JSON.stringify(pos)); } catch (e) {}
  }

  // Extras de progresión que viajan con el flush: flags de lore/diálogo
  // (monótonas, se fusionan por unión) y última posición jugable.
  function readLocalExtras() {
    var out = {};
    try {
      var l = localStorage.getItem('lagrieta-lore-read');
      if (l) out.loreFlags = JSON.parse(l);
    } catch (e) {}
    try {
      var d = localStorage.getItem('lagrieta-dialog-flags');
      if (d) out.dialogFlags = JSON.parse(d);
    } catch (e2) {}
    var pos = capturePosition();
    if (pos) out.lastPosition = pos;
    return out;
  }

  function mergeFlagsLs(key, incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    try {
      var cur = {};
      var raw = localStorage.getItem(key);
      if (raw) cur = JSON.parse(raw) || {};
      Object.keys(incoming).forEach(function (k) {
        if (incoming[k]) cur[k] = true;
      });
      localStorage.setItem(key, JSON.stringify(cur));
    } catch (e) {}
  }

  function applyCloudExtras(data) {
    if (!data) return;
    mergeFlagsLs('lagrieta-lore-read', data.loreFlags);
    mergeFlagsLs('lagrieta-dialog-flags', data.dialogFlags);
    try {
      if (global.LaGrietaLore && global.LaGrietaLore.importFlags) {
        global.LaGrietaLore.importFlags(data.loreFlags || {});
      }
    } catch (e) {}
    try {
      if (global.LaGrietaDialog && global.LaGrietaDialog.importFlags) {
        global.LaGrietaDialog.importFlags(data.dialogFlags || {});
      }
    } catch (e2) {}
    if (data.lastPosition && typeof data.lastPosition === 'object') {
      state.lastPosition = data.lastPosition;
      writeLastPosMirror(data.lastPosition);
    }
  }

  function clearQuadrantSnapshots() {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('lagrieta_quadrant_snapshot_') === 0) keys.push(k);
      }
      keys.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    } catch (e) {}
  }

  function resetLocalForEpoch(inv) {
    clearQuadrantSnapshots();
    // Sin esto, los flags locales (dialogo/lore) se re-sincronizan a la
    // nube en el proximo flush y la era anterior resucita en parte.
    try { localStorage.removeItem('lagrieta-dialog-flags'); } catch (e) {}
    try { localStorage.removeItem('lagrieta-lore-read'); } catch (e) {}
    try {
      if (global.LaGrietaDialog && global.LaGrietaDialog.clearFlags) {
        global.LaGrietaDialog.clearFlags();
      }
    } catch (e) {}
    try { if (inv && inv.resetProfile) inv.resetProfile(); } catch (e) {}
    try { if (inv && inv.clearProfile) inv.clearProfile(); } catch (e) {}
    state.rev = 0;
    state.dirty = true;
    saveMeta();
  }

  function notifyEpochReset() {
    try {
      if (typeof lvToast === 'function') {
        lvToast('Argenlandia reinició: tu progresión empezó de cero.');
      }
    } catch (e) {}
  }

  function ensureHook(inv) {
    if (!inv || inv.__cloudSaveHooked) return;
    try { inv.__cloudSaveHooked = true; } catch (e) { return; }
    if (typeof inv._changed === 'function') {
      var origChanged = inv._changed.bind(inv);
      inv._changed = function () {
        try { origChanged(); } catch (e) {}
        markDirty();
      };
    }
    if (typeof inv.restoreProfile === 'function') {
      var origRestore = inv.restoreProfile.bind(inv);
      inv.restoreProfile = function () {
        if (!isTutorialActive()) {
          if (state.decision === 'cloud' && state.pendingProfile) {
            var p = state.pendingProfile;
            state.pendingProfile = null;
            var ok = false;
            try { ok = inv.applyProfile(p); } catch (e) { ok = false; }
            if (ok) {
              state.rev = state.cloudRev;
              state.dirty = false;
              saveMeta();
              return true;
            }
          }
          if (state.decision === 'reset') {
            state.decision = null;
            resetLocalForEpoch(inv);
            return true;
          }
        }
        return origRestore();
      };
    }
  }

  function markDirty() {
    state.dirty = true;
  }

  function refreshToken(force) {
    var u = authUser();
    if (!u || typeof u.getIdToken !== 'function') return;
    if (!force && state.idToken && (Date.now() - state.lastTokenAt) < 25 * 60 * 1000) return;
    u.getIdToken(false).then(function (t) {
      state.idToken = t || null;
      state.lastTokenAt = Date.now();
    }).catch(function () {});
  }

  function applyCloudProfile(inv, profile, cloudRev) {
    // Nunca pisar una mochila con cosas por una copia cloud vacía: si lo
    // local tiene ítems y lo cloud no, lo local manda (y empuja la nube).
    try {
      var invHasItems = !!((inv.slots || []).some(Boolean) ||
        (inv.quickSlots || []).some(Boolean));
      var cloudHasItems = !!profile &&
        ((profile.bag || []).some(Boolean) || (profile.belt || []).some(Boolean));
      if (invHasItems && !cloudHasItems) {
        state.dirty = true;
        return false;
      }
    } catch (e) {}
    var ok = false;
    try { ok = inv.applyProfile(profile); } catch (e) { ok = false; }
    if (ok) {
      state.pendingProfile = null;
      state.rev = cloudRev;
      state.dirty = false;
      saveMeta();
      try { inv.saveProfile(); } catch (e2) {}
    }
    return ok;
  }

  async function readEpoch() {
    var epoch = Math.max(1, Math.floor(Number(state.epoch) || 0)) || 1;
    try {
      var snap = await db().doc('worldMeta/current').get();
      if (snap.exists) {
        epoch = Math.max(1, Math.floor(Number(snap.data().epoch) || 1));
      }
    } catch (e) {}
    return epoch;
  }

  async function loadCloud() {
    if (state.loadDone || !state.uid || !db()) return;
    state.loadDone = true;
    var meta = readMeta();
    var epochCur = await readEpoch();
    state.epoch = epochCur;
    var epochStale = !!(meta && meta.uid === state.uid &&
      Number(meta.epoch || 0) && Number(meta.epoch) !== epochCur);
    var snap = null;
    try {
      snap = await db().collection('players').doc(state.uid).get();
    } catch (e) { return; }
    var data = snap && snap.exists ? snap.data() : null;
    if (data) {
      state.serverStats = data.statsServer || null;
      state.serverAchievements = data.achievementsServer || null;
    }
    var cloudEpochStale = !!(data && Number(data.epoch || 0) &&
      Number(data.epoch) !== epochCur);
    if (epochStale || cloudEpochStale) {
      state.decision = 'reset';
      state.rev = 0;
      saveMeta();
      var inv0 = playerInv();
      if (inv0) {
        ensureHook(inv0);
        if (!isTutorialActive()) resetLocalForEpoch(inv0);
      }
      return;
    }
    applyCloudExtras(data);
    if (!data || !data.profile) {
      state.rev = (meta && meta.uid === state.uid) ?
        Math.max(0, Math.floor(Number(meta.rev) || 0)) : 0;
      return;
    }
    var cloudRev = Math.max(0, Math.floor(Number(data.rev) || 0));
    var localRev = (meta && meta.uid === state.uid) ?
      Math.max(0, Math.floor(Number(meta.rev) || 0)) : 0;
    // Empate de rev: gana lo local (localStorage se guarda en cada cambio y
    // puede tener hasta un flush de ventaja sobre la copia cloud).
    if (cloudRev > localRev) {
      state.decision = 'cloud';
      state.pendingProfile = data.profile;
      state.cloudRev = cloudRev;
      var inv = playerInv();
      if (inv) {
        ensureHook(inv);
        if (!isTutorialActive()) applyCloudProfile(inv, data.profile, cloudRev);
      }
    } else {
      state.rev = localRev;
      state.dirty = true;
    }
  }

  function flushNow() {
    if (!state.uid || state.inflight || !canPersist() || !db()) {
      return Promise.resolve(false);
    }
    var inv = playerInv();
    if (!inv) return Promise.resolve(false);
    ensureHook(inv);
    state.inflight = true;
    return (async function () {
      try {
        var epochCur = await readEpoch();
        if (epochCur !== state.epoch) {
          state.epoch = epochCur;
          resetLocalForEpoch(inv);
          notifyEpochReset();
        }
        var newRev = Math.max(0, Math.floor(Number(state.rev) || 0)) + 1;
        var doc = {
          uid: state.uid,
          epoch: state.epoch,
          rev: newRev,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          profile: inv.serializeProfile(),
          statsClient: inv.getStatsClient ? inv.getStatsClient() : null
        };
        var extras = readLocalExtras();
        if (extras.loreFlags) doc.loreFlags = extras.loreFlags;
        if (extras.dialogFlags) doc.dialogFlags = extras.dialogFlags;
        if (extras.lastPosition) {
          doc.lastPosition = extras.lastPosition;
          state.lastPosition = extras.lastPosition;
          writeLastPosMirror(extras.lastPosition);
        }
        await db().collection('players').doc(state.uid).set(doc, { merge: true });
        state.rev = newRev;
        state.dirty = false;
        state.lastFlushAt = Date.now();
        saveMeta();
        refreshToken(false);
        return true;
      } catch (e) {
        try { console.warn('[cloud-save] flush falló:', e && e.message); } catch (e2) {}
        state.dirty = true;
        return false;
      } finally {
        state.inflight = false;
      }
    })();
  }

  // REST value encoder para el flush keepalive de cierre de pestaña.
  function restValue(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'string') return { stringValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') {
      if (isFinite(v) && Math.floor(v) === v) return { integerValue: String(v) };
      return { doubleValue: v };
    }
    if (Array.isArray(v)) return { arrayValue: { values: v.map(restValue) } };
    if (typeof v === 'object') {
      var fields = {};
      Object.keys(v).forEach(function (k) {
        var val = v[k];
        if (typeof val !== 'function' && val !== undefined) fields[k] = restValue(val);
      });
      return { mapValue: { fields: fields } };
    }
    return { stringValue: String(v) };
  }

  function flushKeepalive() {
    if (!state.uid || !canPersist()) return;
    var inv = playerInv();
    if (!inv || !state.idToken) return;
    var projectId = null;
    try { projectId = firebase.app().options.projectId; } catch (e) {}
    if (!projectId) return;
    var newRev = Math.max(0, Math.floor(Number(state.rev) || 0)) + 1;
    var fields = {
      uid: { stringValue: state.uid },
      epoch: { integerValue: String(state.epoch || 1) },
      rev: { integerValue: String(newRev) },
      updatedAt: { timestampValue: new Date().toISOString() },
      profile: restValue(inv.serializeProfile()),
      statsClient: restValue(inv.getStatsClient ? inv.getStatsClient() : {})
    };
    var masks = ['uid', 'epoch', 'rev', 'updatedAt', 'profile', 'statsClient'];
    var extrasK = readLocalExtras();
    if (extrasK.loreFlags) {
      fields.loreFlags = restValue(extrasK.loreFlags);
      masks.push('loreFlags');
    }
    if (extrasK.dialogFlags) {
      fields.dialogFlags = restValue(extrasK.dialogFlags);
      masks.push('dialogFlags');
    }
    if (extrasK.lastPosition) {
      fields.lastPosition = restValue(extrasK.lastPosition);
      masks.push('lastPosition');
      state.lastPosition = extrasK.lastPosition;
      writeLastPosMirror(extrasK.lastPosition);
    }
    var url = 'https://firestore.googleapis.com/v1/projects/' + projectId +
      '/databases/(default)/documents/players/' + encodeURIComponent(state.uid) +
      '?' + masks.map(function (m) { return 'updateMask.fieldPaths=' + m; }).join('&');
    state.rev = newRev;
    state.dirty = false;
    state.lastFlushAt = Date.now();
    saveMeta();
    try {
      fetch(url, {
        method: 'PATCH',
        keepalive: true,
        headers: {
          'Authorization': 'Bearer ' + state.idToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ fields: fields })
      }).catch(function () {});
    } catch (e) {}
  }

  function tick() {
    var inv = playerInv();
    if (inv) ensureHook(inv);
    refreshToken(false);
    if (state.dirty && !state.inflight &&
        (Date.now() - state.lastFlushAt) >= FLUSH_MS) {
      flushNow();
    }
  }

  function boot() {
    if (state.started) return;
    state.started = true;
    var inv0 = playerInv();
    if (inv0) ensureHook(inv0);
    setInterval(tick, TICK_MS);
    try {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') flushKeepalive();
      });
      window.addEventListener('beforeunload', function () { flushKeepalive(); });
      window.addEventListener('online', function () { flushNow(); });
    } catch (e) {}
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged(function (user) {
          if (user && user.uid && String(user.uid).indexOf('dev-local-') !== 0) {
            state.uid = user.uid;
            refreshToken(true);
            loadCloud();
          } else {
            state.uid = null;
          }
        });
      }
    } catch (e2) {}
  }

  global.LaGrietaCloudSave = {
    boot: boot,
    markDirty: markDirty,
    flushNow: flushNow,
    getState: function () {
      return {
        uid: state.uid,
        epoch: state.epoch,
        rev: state.rev,
        dirty: state.dirty,
        serverStats: state.serverStats,
        serverAchievements: state.serverAchievements,
        lastPosition: state.lastPosition
      };
    }
  };
})(window);

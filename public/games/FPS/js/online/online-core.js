// online-core.js — sala, bus actions/events, lobby, UI, tick, auth wire.
// Fase online: después de online-config.js + net.js; antes de build/combat/loot/world.
// js/28-online.js (part 28). LaGrieta FPS â€” salas cooperativas.
// Contrato RTDB: rooms/{roomId}/{meta,players,playersInfo,state,world,build,events,actions,chat,mobs}
// - 2 a 5 jugadores, host autoritativo del mundo.
// - Protocol v2 (PR4): actions/events polimÃ³rficos + slots 0â€“11 + mobs host-write.
// - Join acepta meta.v âˆˆ {1,2}; salas nuevas escriben v:2.
// - La pose la publica 17-net.js en rooms/{id}/players cuando netSetRoom(id) estÃ¡ activo.
// Sin sesiÃ³n no hace nada y no rompe el modo local.

// ONLINE_CONFIG: ver online-config.js (fase online del manifiesto).

var ONLINE = {
  roomId: null,
  code: null,
  isHost: false,
  meta: null,
  state: null,
  info: {},
  ready: false,
  busy: false,
  error: '',
  loadedLevel: null,
  worldStamp: null,
  worldLoading: false,
  tick: 0,
  lastHostBeat: 0,
  lastHostMetaAt: 0,
  lastSnapshot: 0,
  lastSeen: 0,
  lastClaim: 0,
  uiAcc: 0,
  refs: null,
  subs: null,
  heartbeatTimer: 0,
  roomLevel: null,
  startedAt: 0,
  leaving: false,
  seed: 0,
  buildReady: false,
  buildQueue: {},
  applyingRemote: false,
  applyingWorld: false,
  applyingRemoteBench: false,
  lastBenchSync: 0,
  pendingWave: 0,
  spawnedWave: 0,
  eventSince: 0,
  down: false,
  downAt: 0,
  lastBaseEvent: 0,
  lastEventPrune: 0,
  connected: null,
  disconnectedAt: 0,
  lastPrune: 0,
  lastWorldTry: 0,
  actionSeq: 0,
  lastReviveAsk: 0,
  actionsRootSub: null,
  actionSubs: {},
  inviteCode: null,
  buildKeys: {},
  buildCount: 0,
  buildRate: {},
  lastActionPrune: 0,
  lastChatPrune: 0,
  pendingBuild: {}, // onlineGridKey -> { rm, t, r, cost, at, timer, s } (guest ACK/rollback)
  pendingBySeq: {}, // actionSeq -> { kind, key, at, timer, meta } for nack rollback
  craftRate: {},
  roomProtocol: 1,
  reliableSeq: 0,
  actionSlotBusy: {}, // slot -> { s, at, k }
  actionsRejected: 0,
  // PR5a/PR5b mobs mirror + guest puppets + combat
  lastMobsPub: 0,
  mobsCache: null,
  mobsPubKeys: {},
  eidSeq: 0,
  adoptingMobs: false,
  puppets: {},
  remoteHp: {},
  lastActionSeqByUid: {},
  shotSeq: 0,
  claimedIids: {},
  pendingLoot: {},
  lootRate: {},
  harvestRate: {},
  dropSeq: 0
};

// NPC AI state â†’ compact st byte for mobs/{eid}[4]
var ONLINE_MOB_ST = {
  idle: 0,
  wandering: 1,
  chasing: 2,
  attacking: 3,
  fleeing: 4,
  dead: 5
};
var ONLINE_MOB_ST_NAME = ['idle', 'wandering', 'chasing', 'attacking', 'fleeing', 'dead'];

function onlineUser() {
  try { return (window.firebase && firebase.auth) ? firebase.auth().currentUser : null; } catch (e) { return null; }
}
function onlineDb() {
  try {
    if (typeof netDb === 'function') return netDb();
    return firebase.database();
  } catch (e) { return null; }
}
function onlineToast(text) {
  try { if (typeof lvToast === 'function') lvToast(text); } catch (e) {}
  try { if (typeof setPauseStatus === 'function') setPauseStatus(text); } catch (e) {}
}
function onlineIsActive() {
  return !!(ONLINE.roomId && ONLINE.meta);
}
function onlineNormalizeCode(code) {
  return String(code == null ? '' : code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ONLINE_CONFIG.codeLength);
}
function onlineRoomCodeValid(code) {
  const c = onlineNormalizeCode(code);
  return c.length === ONLINE_CONFIG.codeLength && c.split('').every(function (ch) {
    return ONLINE_CONFIG.codeAlphabet.indexOf(ch) >= 0;
  });
}
function onlineGenerateCode() {
  const alphabet = ONLINE_CONFIG.codeAlphabet;
  let out = '';
  try {
    if (window.crypto && crypto.getRandomValues) {
      const buf = new Uint32Array(ONLINE_CONFIG.codeLength);
      crypto.getRandomValues(buf);
      for (let i = 0; i < ONLINE_CONFIG.codeLength; i++) out += alphabet[buf[i] % alphabet.length];
      return out;
    }
  } catch (e) {}
  for (let i = 0; i < ONLINE_CONFIG.codeLength; i++) out += alphabet[(Math.random() * alphabet.length) | 0];
  return out;
}
function onlineOwnName(user) {
  return String((user && (user.displayName || (user.email ? user.email.split('@')[0] : null))) || 'Jugador').slice(0, 16);
}
function onlineOwnColor(user) {
  try { return netColorFor(user.uid); } catch (e) { return '#33ff66'; }
}
function onlineOwnInfo(user, ready, code) {
  return {
    n: onlineOwnName(user),
    c: onlineOwnColor(user),
    ready: !!ready,
    lastSeen: onlineServerNowMs(),
    down: false,
    code: code || ''
  };
}
function onlineRoomRef(path) {
  const db = onlineDb();
  if (!db || !ONLINE.roomId) return null;
  return db.ref('rooms/' + ONLINE.roomId + (path ? '/' + path : ''));
}
function onlineRoomLevel() {
  return ONLINE.roomLevel || (ONLINE.meta && ONLINE.meta.levelId) || ONLINE_CONFIG.defaultLevel;
}
// SÃ³lo mundos coop allow-list: tutorial/user/shared quedan fuera (PR2 client guard).
function onlineCoopLevelAllowed(id) {
  const list = ONLINE_CONFIG.coopLevels || ['playground', 'mundo-1', 'mundo-2', 'mundo-3'];
  return list.indexOf(id) !== -1;
}
function onlineSafeLevelId(id) {
  if (!id || id === 'tutorial' || !onlineCoopLevelAllowed(id)) return ONLINE_CONFIG.defaultLevel;
  try {
    const def = (typeof LEVEL !== 'undefined' && LEVEL.defs) ? LEVEL.defs[id] : null;
    if (def && def.kind !== 'user' && !def.shared && def.kind !== 'tutorial') return id;
  } catch (e) {}
  return ONLINE_CONFIG.defaultLevel;
}
function onlineDisableCreatorForCoop() {
  try {
    if (typeof creatorMode !== 'undefined' && creatorMode && typeof setCreatorMode === 'function') {
      setCreatorMode(false);
    }
  } catch (e) {}
}
function onlineSeedFromString(s) {
  let h = 2166136261;
  const str = String(s || 'lagrieta');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function onlineSeed() {
  const s = Number(ONLINE.seed || 0);
  return s ? (s >>> 0) : onlineSeedFromString(ONLINE.roomId || 'lagrieta');
}
function onlineIsStale(uid, now) {
  const d = ONLINE.info[uid];
  if (!d) return true;
  const seen = Number(d.lastSeen || 0);
  if (!seen) return false;
  const current = (now != null) ? now : onlineServerNowMs();
  return (current - seen) > ONLINE_CONFIG.staleMs;
}
function onlinePlayerCount() {
  const now = onlineServerNowMs();
  let n = 0;
  for (const uid in ONLINE.info) {
    if (!onlineIsStale(uid, now)) n++;
  }
  return Math.max(1, n);
}
function onlineRoomIsSmall() {
  return !!(onlineIsActive() && onlinePlayerCount() <= (ONLINE_CONFIG.poseHzRoomSmallMax || 3));
}
function onlineEffectivePoseMovingHz() {
  if (!onlineIsActive()) return null;
  if (onlineRoomIsSmall()) return Number(ONLINE_CONFIG.poseHzRoomMoving) || 4;
  return (ONLINE_CONFIG.poseHzRoomMovingLarge != null)
    ? Number(ONLINE_CONFIG.poseHzRoomMovingLarge) : 2;
}
function onlineEffectiveMobsHz(alive) {
  const large = onlineIsActive() && !onlineRoomIsSmall();
  if (alive > 0) {
    return large
      ? (ONLINE_CONFIG.mobsHzCombatLarge || 1)
      : (ONLINE_CONFIG.mobsHzCombat || 2);
  }
  return large
    ? (ONLINE_CONFIG.mobsHzIdleLarge || 0.35)
    : (ONLINE_CONFIG.mobsHzIdle || 0.5);
}
function onlineFlagsSummary() {
  return 'sync M/C/L/Ch/S/Cr ' +
    (ONLINE_CONFIG.syncMobs ? '1' : '0') +
    (ONLINE_CONFIG.syncCombat ? '1' : '0') +
    (ONLINE_CONFIG.syncLoot ? '1' : '0') +
    (ONLINE_CONFIG.syncChests ? '1' : '0') +
    (ONLINE_CONFIG.syncStruct ? '1' : '0') +
    (ONLINE_CONFIG.syncCraft ? '1' : '0') +
    ' FF:' + (ONLINE_CONFIG.friendlyFire ? 'on' : 'off') +
    ' pose:' + (onlineEffectivePoseMovingHz() || '-') + 'Hz';
}
function onlineNetStat(key, delta) {
  try {
    if (typeof netStats === 'undefined' || !netStats) return;
    const d = (delta == null) ? 1 : Number(delta);
    if (!isFinite(d)) return;
    netStats[key] = (Number(netStats[key]) || 0) + d;
  } catch (e) {}
}
function onlineNoteRttSample(ms) {
  if (!(ms >= 0) || !isFinite(ms) || ms > 15000) return;
  try {
    if (typeof netStats === 'undefined' || !netStats) return;
    const prev = Number(netStats.rttEstimate) || 0;
    netStats.rttEstimate = prev > 0 ? (prev * 0.7 + ms * 0.3) : ms;
  } catch (e) {}
}
function onlineOtherUids() {
  const me = onlineUser();
  const now = onlineServerNowMs();
  return Object.keys(ONLINE.info).filter(function (uid) {
    return (!me || uid !== me.uid) && !onlineIsStale(uid, now);
  });
}
// ---------------------------------------------------------------------------
// Grid keys â€” bijection with getGridKey (js/08-build.js)
//   Local Map (blockGrid): getGridKey â†’ "1.5|0|2"  (half-unit floats, '|')
//   RTDB path-safe:        onlineGridKey â†’ "3_0_4" (ints = round(n*2), '_')
// Same snap: ix = Math.round(x*2), iy = Math.round(y*2), iz = Math.round(z*2).
// Convert: online "3_0_4" â†” local "1.5|0|2"  (ix/2, iy/2, iz/2).
// Do NOT migrate blockGrid to underscore keys; onlineGridKey is RTDB-only.
// ---------------------------------------------------------------------------
function onlineGridKey(x, y, z) {
  return Math.round(Number(x) * 2) + '_' + Math.round(Number(y) * 2) + '_' + Math.round(Number(z) * 2);
}
/** @deprecated alias â€” prefer onlineGridKey for new code */
function onlineBlockKey(x, y, z) {
  return onlineGridKey(x, y, z);
}
function onlineLocalKeyFromGrid(gridKey) {
  if (!gridKey || typeof gridKey !== 'string') return null;
  const p = gridKey.split('_');
  if (p.length !== 3) return null;
  const ix = Number(p[0]), iy = Number(p[1]), iz = Number(p[2]);
  if (!isFinite(ix) || !isFinite(iy) || !isFinite(iz)) return null;
  return (ix / 2) + '|' + (iy / 2) + '|' + (iz / 2);
}
function onlineGridKeyFromLocal(localKey) {
  if (!localKey || typeof localKey !== 'string') return null;
  const p = localKey.split('|');
  if (p.length !== 3) return null;
  const x = Number(p[0]), y = Number(p[1]), z = Number(p[2]);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null;
  return onlineGridKey(x, y, z);
}
function onlineServerNow() {
  try {
    if (window.firebase && firebase.database && firebase.database.ServerValue) {
      return firebase.database.ServerValue.TIMESTAMP;
    }
  } catch (e) {}
  return Date.now();
}
// Hora estimada del servidor: offset cacheado desde .info/serverTimeOffset.
// Reference.val() no existe â€” hay que suscribirse a 'value' y leer el snapshot.
var onlineServerTimeOffsetMs = 0;
var onlineServerTimeOffsetWired = false;
function onlineEnsureServerTimeOffset() {
  if (onlineServerTimeOffsetWired) return;
  try {
    const db = onlineDb();
    if (!db) return;
    onlineServerTimeOffsetWired = true;
    db.ref('.info/serverTimeOffset').on('value', function (snap) {
      onlineServerTimeOffsetMs = Number(snap.val()) || 0;
    });
  } catch (e) {
    onlineServerTimeOffsetWired = false;
  }
}
function onlineServerNowMs() {
  onlineEnsureServerTimeOffset();
  return Date.now() + onlineServerTimeOffsetMs;
}
function onlineBlockTypeAllowed(t) {
  try { return !!(typeof BLOCK_MATERIALS !== 'undefined' && BLOCK_MATERIALS[t]); } catch (e) { return false; }
}
function onlineTrackBuildKey(key) {
  if (!key || ONLINE.buildKeys[key]) return;
  ONLINE.buildKeys[key] = 1;
  ONLINE.buildCount = (ONLINE.buildCount || 0) + 1;
}
// LÃ­mite simple por segundo para acciones de construcciÃ³n de invitados.
function onlineAllowBuild(uid) {
  if (!uid) return false;
  const now = Date.now();
  let bucket = ONLINE.buildRate[uid];
  if (!bucket || now - bucket.t > 1000) {
    bucket = ONLINE.buildRate[uid] = { t: now, n: 0 };
  }
  if (bucket.n >= ONLINE_CONFIG.buildActionMaxPerSec) return false;
  bucket.n++;
  return true;
}
function onlineProtocolAccepted(v) {
  const n = Number(v || 0);
  // Client v2 joins rooms v1|v2 during transition (PR4).
  if (ONLINE_CONFIG.protocolVersion >= 2) return n === 1 || n === 2;
  return n === ONLINE_CONFIG.protocolVersion;
}
function onlineRoomSupportsV2() {
  return Number(ONLINE.roomProtocol || (ONLINE.meta && ONLINE.meta.v) || 0) >= 2;
}
function onlinePickActionSlot(k) {
  if (!ONLINE.actionSlotBusy) ONLINE.actionSlotBusy = {};
  const now = Date.now();
  if (ONLINE_LOSSY_ACTIONS[k]) {
    // Lossy combat: always coalesce onto one slot (overwrite OK).
    return String(ONLINE_CONFIG.lossyActionSlot != null ? ONLINE_CONFIG.lossyActionSlot : 6);
  }
  // Reliable: ring 0..reliableActionSlots-1; avoid overwriting pending < 2s.
  const n = Math.max(1, Math.min(6, ONLINE_CONFIG.reliableActionSlots || 6));
  if (typeof ONLINE.reliableSeq !== 'number') ONLINE.reliableSeq = 0;
  for (let i = 0; i < n; i++) {
    const cand = String((ONLINE.reliableSeq + i) % n);
    const busy = ONLINE.actionSlotBusy[cand];
    if (!busy || (now - Number(busy.at || 0)) > 2000) {
      ONLINE.reliableSeq = (Number(cand) + 1) % n;
      return cand;
    }
  }
  return null;
}
// Los invitados no escriben build directamente: mandan una acciÃ³n al host.
function onlineSendAction(action) {
  if (!ONLINE.roomId || !ONLINE.refs || !ONLINE.refs.actions || !action) return false;
  const me = onlineUser();
  if (!me) return false;
  const k = action.k;
  if (!k) return false;
  const isLegacy = (k === 'revive' || k === 'build' || k === 'bench');
  const isKnown = !!(isLegacy || ONLINE_RELIABLE_ACTIONS[k] || ONLINE_LOSSY_ACTIONS[k]);
  if (!isKnown) return false;
  // New action kinds need room protocol v2 (rules + host).
  if (!isLegacy && !onlineRoomSupportsV2()) {
    try { ONLINE.actionsRejected = (ONLINE.actionsRejected || 0) + 1; } catch (e) {}
    try { onlineNetStat('actionsRejected'); } catch (e) {}
    return false;
  }
  const slot = onlinePickActionSlot(k);
  if (slot == null) {
    try { ONLINE.actionsRejected = (ONLINE.actionsRejected || 0) + 1; } catch (e) {}
    try { onlineNetStat('actionsRejected'); } catch (e) {}
    try { onlineToast('Servidor ocupado, reintentÃ¡'); } catch (e) {}
    return false;
  }
  const seq = ++ONLINE.actionSeq;
  const ref = ONLINE.refs.actions.child(me.uid).child(slot);
  try {
    ref.set(Object.assign({ at: onlineServerNow(), by: me.uid, s: seq }, action));
    ONLINE.actionSlotBusy[slot] = { s: seq, at: Date.now(), k: k };
    try { onlineNetStat('actionsOut'); } catch (e) {}
    if (!ONLINE.rttSentAt) ONLINE.rttSentAt = {};
    ONLINE.rttSentAt[seq] = Date.now();
    // El dueÃ±o limpia su acciÃ³n; el host tambiÃ©n poda las vencidas.
    setTimeout(function () {
      try {
        ref.once('value').then(function (snap) {
          const v = snap.val();
          if (v && Number(v.s) === seq) ref.remove();
          if (ONLINE.actionSlotBusy && ONLINE.actionSlotBusy[slot] && Number(ONLINE.actionSlotBusy[slot].s) === seq) {
            delete ONLINE.actionSlotBusy[slot];
          }
        }).catch(function () {});
      } catch (e) {}
    }, 6000);
    return true;
  } catch (e) { return false; }
}
function onlineEnsureBanner() {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById('onlineConnBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'onlineConnBanner';
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:6px 10px;text-align:center;' +
      'font:600 13px/1.3 system-ui,-apple-system,sans-serif;background:#7a2a2a;color:#fff;display:none;' +
      'box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:none;';
    document.body.appendChild(el);
  }
  return el;
}
function onlineSetBanner(text, kind) {
  const el = onlineEnsureBanner();
  if (!el) return;
  if (!text) { el.style.display = 'none'; return; }
  el.textContent = text;
  el.style.display = 'block';
  el.style.background = kind === 'ok' ? '#1f6b3a' : (kind === 'warn' ? '#7a5a12' : '#7a2a2a');
}
function onlinePreserveLocalWorld() {
  try {
    if (ONLINE.roomId) return;
    if (typeof LEVEL === 'undefined' || !LEVEL || !LEVEL.current) return;
    if (LEVEL.transientWorld) return;
    if (typeof saveLevelSnapshot === 'function') saveLevelSnapshot(LEVEL.current);
  } catch (e) {}
}
function onlineInviteUrl() {
  const code = ONLINE.code;
  if (!code) return null;
  try {
    const u = new URL(window.location.href);
    u.searchParams.set('sala', code);
    u.hash = '';
    return u.toString();
  } catch (e) {
    return window.location.origin + window.location.pathname + '?sala=' + code;
  }
}

// --- CÃ³digos de sala ---
function onlineClaimCode(db, code, roomId, uid) {
  return db.ref('roomCodes/' + code).transaction(function (cur) {
    if (cur) return; // ya existe: abortar
    return { roomId: roomId, host: uid, createdAt: Date.now() };
  }).then(function (res) {
    return !!(res && res.committed);
  }).catch(function () { return false; });
}

// --- Crear / unir / salir ---
async function onlineCreateRoom(opts) {
  opts = opts || {};
  if (ONLINE.busy) return null;
  const user = onlineUser();
  if (!user) { onlineToast('IngresÃ¡ con Google para crear una sala'); return null; }
  const db = onlineDb();
  if (!db) { onlineToast('Firebase todavÃ­a no estÃ¡ listo'); return null; }
  ONLINE.busy = true;
  ONLINE.error = '';
  onlineRefreshUI();
  try {
    if (ONLINE.roomId) await onlineLeaveRoom({ silent: true });
    onlinePreserveLocalWorld();
    const roomId = db.ref('rooms').push().key;
    let levelId = onlineSafeLevelId(opts.levelId || ((typeof LEVEL !== 'undefined' && LEVEL.current && !LEVEL.transientWorld) ? LEVEL.current : ONLINE_CONFIG.defaultLevel));
    const seed = (Date.now() ^ ((Math.random() * 0x7fffffff) | 0)) >>> 0;
    const now = Date.now();
    const meta = {
      v: ONLINE_CONFIG.protocolVersion,
      host: user.uid,
      hostEpoch: 1,
      hostSeen: onlineServerNow(),
      levelId: levelId,
      seed: seed,
      mode: 'coop',
      status: 'lobby',
      maxPlayers: ONLINE_CONFIG.maxPlayers,
      playerCount: 1,
      createdAt: now,
      updatedAt: now
    };
    const world = {
      v: ONLINE_CONFIG.protocolVersion,
      levelId: levelId,
      seed: seed,
      mode: 'coop',
      createdAt: now
    };
    // Orden obligatorio por reglas:
    // 1) rooms/{id}/meta (define el host), 2) roomCodes/{code} (apunta a la
    // sala), 3) playersInfo/{uid} (incluye el cÃ³digo como prueba de pertenencia).
    try {
      await db.ref('rooms/' + roomId + '/meta').set(meta);
      await db.ref('rooms/' + roomId + '/world').set(world);
    } catch (writeErr) {
      try { await db.ref('rooms/' + roomId).remove(); } catch (e3) {}
      throw writeErr;
    }
    let code = null;
    let claimed = false;
    for (let i = 0; i < 8 && !claimed; i++) {
      code = onlineGenerateCode();
      claimed = await onlineClaimCode(db, code, roomId, user.uid);
    }
    if (!claimed) {
      try { await db.ref('rooms/' + roomId).remove(); } catch (e4) {}
      throw new Error('No se pudo reservar un cÃ³digo de sala');
    }
    try {
      await db.ref('rooms/' + roomId + '/playersInfo/' + user.uid).set(onlineOwnInfo(user, false, code));
      try { db.ref('rooms/' + roomId + '/playersInfo/' + user.uid).onDisconnect().remove(); } catch (e) {}
      try { db.ref('rooms/' + roomId + '/players/' + user.uid).onDisconnect().remove(); } catch (e) {}
    } catch (infoErr) {
      try { await db.ref('roomCodes/' + code).remove(); } catch (e5) {}
      try { await db.ref('rooms/' + roomId).remove(); } catch (e6) {}
      throw infoErr;
    }
    await onlineAttach({ roomId: roomId, code: code, isHost: true, meta: meta, levelId: levelId });
    onlineToast('Sala ' + code + ' creada. CompartÃ­ el cÃ³digo.');
    return { roomId: roomId, code: code };
  } catch (e) {
    ONLINE.error = (e && e.message) || 'No se pudo crear la sala';
    console.error('onlineCreateRoom', e);
    onlineToast('No se pudo crear la sala: ' + ONLINE.error);
    return null;
  } finally {
    ONLINE.busy = false;
    onlineRefreshUI();
  }
}

async function onlineJoinRoom(rawCode) {
  if (ONLINE.busy) return false;
  const user = onlineUser();
  if (!user) { onlineToast('IngresÃ¡ con Google para unirte a una sala'); return false; }
  const code = onlineNormalizeCode(rawCode);
  if (!onlineRoomCodeValid(code)) { ONLINE.error = 'CÃ³digo invÃ¡lido: usÃ¡ 6 letras/nÃºmeros'; onlineToast(ONLINE.error); return false; }
  const db = onlineDb();
  if (!db) { onlineToast('Firebase todavÃ­a no estÃ¡ listo'); return false; }
  ONLINE.busy = true;
  ONLINE.error = '';
  onlineRefreshUI();
  try {
    const codeSnap = await db.ref('roomCodes/' + code).get();
    if (!codeSnap.exists()) throw new Error('Ese cÃ³digo no existe o venciÃ³');
    const ref = codeSnap.val() || {};
    const roomId = ref.roomId;
    if (!roomId) throw new Error('CÃ³digo de sala invÃ¡lido');
    const metaSnap = await db.ref('rooms/' + roomId + '/meta').get();
    if (!metaSnap.exists()) throw new Error('La sala ya no existe');
    const meta = metaSnap.val() || {};
    // Sala abandonada: el host dejÃ³ de latir hace mucho y nadie la limpiÃ³.
    const updatedAt = Number(meta.updatedAt || 0);
    if (updatedAt && onlineServerNowMs() - updatedAt > ONLINE_CONFIG.staleRoomMs) {
      try { await db.ref('rooms/' + roomId).remove(); } catch (e) {}
      try { await db.ref('roomCodes/' + code).remove(); } catch (e) {}
      throw new Error('La sala venciÃ³ por inactividad');
    }
    if (!onlineProtocolAccepted(meta.v)) throw new Error('VersiÃ³n incompatible');
    meta.levelId = onlineSafeLevelId(meta.levelId);
    if (meta.status === 'ended') throw new Error('La partida ya terminÃ³');
    if (Number(meta.playerCount || 1) >= Number(meta.maxPlayers || ONLINE_CONFIG.maxPlayers)) throw new Error('La sala estÃ¡ llena');
    if (ONLINE.roomId) await onlineLeaveRoom({ silent: true });
    onlinePreserveLocalWorld();
    const infoRef = db.ref('rooms/' + roomId + '/playersInfo/' + user.uid);
    await infoRef.set(onlineOwnInfo(user, false, code));
    try { infoRef.onDisconnect().remove(); } catch (e) {}
    await onlineAttach({ roomId: roomId, code: code, isHost: (meta.host === user.uid), meta: meta, levelId: meta.levelId });
    onlineToast('Entraste a la sala ' + code);
    if (meta.status === 'playing') onlineEnsureLevel(meta.levelId);
    return true;
  } catch (e) {
    ONLINE.error = (e && e.message) || 'No se pudo unir a la sala';
    console.warn('onlineJoinRoom', e);
    onlineToast('No se pudo unir: ' + ONLINE.error);
    return false;
  } finally {
    ONLINE.busy = false;
    onlineRefreshUI();
  }
}

async function onlineAttach(opts) {
  onlineDetach();
  ONLINE.roomId = opts.roomId;
  ONLINE.code = opts.code || null;
  ONLINE.isHost = !!opts.isHost;
  ONLINE.meta = opts.meta || null;
  ONLINE.roomLevel = onlineSafeLevelId(opts.levelId || (opts.meta && opts.meta.levelId) || ONLINE_CONFIG.defaultLevel);
  ONLINE.roomProtocol = Number((opts.meta && opts.meta.v) || ONLINE_CONFIG.protocolVersion) || 1;
  ONLINE.reliableSeq = 0;
  ONLINE.actionSlotBusy = {};
  // PR2: creator/tutorial fuera de coop â€” apagar creador al entrar a la sala.
  onlineDisableCreatorForCoop();
  ONLINE.info = {};
  ONLINE.state = null;
  ONLINE.ready = false;
  ONLINE.error = '';
  ONLINE.tick = 0;
  ONLINE.lastHostBeat = 0;
  ONLINE.lastHostMetaAt = opts.meta ? Date.now() : 0;
  ONLINE.lastSnapshot = 0;
  ONLINE.lastSeen = 0;
  ONLINE.lastClaim = 0;
  ONLINE.startedAt = 0;
  ONLINE.loadedLevel = null;
  ONLINE.worldStamp = null;
  ONLINE.seed = Number(opts.meta && opts.meta.seed) || onlineSeedFromString(ONLINE.roomId);
  ONLINE.buildReady = false;
  ONLINE.buildQueue = {};
  ONLINE.pendingWave = 0;
  ONLINE.spawnedWave = 0;
  ONLINE.eventSince = onlineServerNowMs() - 1500;
  ONLINE.down = false;
  ONLINE.downAt = 0;
  ONLINE.lastBaseEvent = 0;
  ONLINE.lastEventPrune = 0;
  ONLINE.connected = null;
  ONLINE.disconnectedAt = 0;
  ONLINE.lastPrune = 0;
  ONLINE.lastWorldTry = 0;
  ONLINE.actionSeq = 0;
  ONLINE.lastReviveAsk = 0;
  ONLINE.actionsRootSub = null;
  ONLINE.actionSubs = {};
  ONLINE.buildKeys = {};
  ONLINE.buildCount = 0;
  ONLINE.buildRate = {};
  ONLINE.pendingBuild = {};
  ONLINE.pendingBySeq = {};
  ONLINE.craftRate = {};
  ONLINE.rttSentAt = {};
  ONLINE.lastActionPrune = 0;
  ONLINE.lastChatPrune = 0;
  ONLINE.applyingWorld = false;
  ONLINE.applyingRemoteBench = false;
  ONLINE.lastBenchSync = 0;
  ONLINE.lastMobsPub = 0;
  ONLINE.mobsCache = null;
  ONLINE.mobsPubKeys = {};
  ONLINE.eidSeq = 0;
  ONLINE.adoptingMobs = false;
  ONLINE.puppets = {};
  ONLINE.remoteHp = {};
  ONLINE.lastActionSeqByUid = {};
  ONLINE.shotSeq = 0;
  ONLINE.claimedIids = {};
  ONLINE.pendingLoot = {};
  ONLINE.lootRate = {};
  ONLINE.harvestRate = {};
  ONLINE.dropSeq = 0;
  onlineStopActions();

  const db = onlineDb();
  if (db) {
    ONLINE.refs = {
      room: db.ref('rooms/' + ONLINE.roomId),
      meta: db.ref('rooms/' + ONLINE.roomId + '/meta'),
      info: db.ref('rooms/' + ONLINE.roomId + '/playersInfo'),
      state: db.ref('rooms/' + ONLINE.roomId + '/state'),
      world: db.ref('rooms/' + ONLINE.roomId + '/world'),
      build: db.ref('rooms/' + ONLINE.roomId + '/build'),
      events: db.ref('rooms/' + ONLINE.roomId + '/events'),
      actions: db.ref('rooms/' + ONLINE.roomId + '/actions'),
      chat: db.ref('rooms/' + ONLINE.roomId + '/chat'),
      mobs: db.ref('rooms/' + ONLINE.roomId + '/mobs'),
      connected: db.ref('.info/connected'),
      code: ONLINE.code ? db.ref('roomCodes/' + ONLINE.code) : null
    };
    onlineListen();
  }
  // Conectar la pose de 17-net al nodo de la sala.
  try {
    if (typeof netSetRoom === 'function' && typeof netOn !== 'undefined' && netOn) {
      if (typeof netLevel !== 'undefined') netLevel = ONLINE.roomLevel;
      netSetRoom(ONLINE.roomId);
    } else {
      onlineWaitForNet();
    }
  } catch (e) {}
  // Latido de respaldo por si el juego estÃ¡ en pausa o sin loop.
  if (!ONLINE.heartbeatTimer) {
    ONLINE.heartbeatTimer = setInterval(function () {
      try { onlineHeartbeat(); } catch (e) {}
    }, ONLINE_CONFIG.hostHeartbeatMs);
  }
  onlineRefreshUI();
}
function onlineWaitForNet(tries) {
  tries = tries || 0;
  if (!ONLINE.roomId) return;
  try {
    if (typeof netOn !== 'undefined' && netOn && typeof netSetRoom === 'function') {
      if (typeof netLevel !== 'undefined') netLevel = onlineRoomLevel();
      netSetRoom(ONLINE.roomId);
      return;
    }
  } catch (e) {}
  if (tries < 40) setTimeout(function () { onlineWaitForNet(tries + 1); }, 500);
}
function onlineListen() {
  if (!ONLINE.refs) return;
  onlineEnsureServerTimeOffset();
  const metaRef = ONLINE.refs.meta;
  const infoRef = ONLINE.refs.info;
  const stateRef = ONLINE.refs.state;
  const buildRef = ONLINE.refs.build;
  const eventsRef = ONLINE.refs.events;
  const connRef = ONLINE.refs.connected;
  const onErr = function (err) { try { ONLINE.error = (err && err.code) || 'error-sala'; } catch (e) {} };
  const onMeta = function (snap) {
    if (ONLINE.leaving) return;
    if (!snap.exists()) {
      ONLINE.error = 'La sala se cerrÃ³';
      onlineDetach();
      onlineRefreshUI();
      return;
    }
    const m = snap.val() || {};
    ONLINE.meta = m;
    ONLINE.roomProtocol = Number(m.v || ONLINE.roomProtocol || 1) || 1;
    ONLINE.lastHostMetaAt = Date.now();
    ONLINE.roomLevel = onlineSafeLevelId(m.levelId || ONLINE.roomLevel);
    if (m.seed) ONLINE.seed = Number(m.seed) >>> 0;
    const uid = onlineUser() && onlineUser().uid;
    const wasHost = ONLINE.isHost;
    ONLINE.isHost = !!(uid && m.host === uid);
    if (ONLINE.isHost && !wasHost) {
      onlineToast('Ahora sos el host de la sala');
      ONLINE.lastHostBeat = 0;
      onlineClearPuppets();
      onlineListenActions();
      Promise.resolve(onlineReapplyWorld()).then(function () {
        try { return onlineAdoptMobsFromRtdb(); } catch (e) { return null; }
      }).catch(function () {});
    } else if (!ONLINE.isHost && wasHost) {
      onlineStopActions();
      ONLINE.mobsPubKeys = {};
      ONLINE.lastMobsPub = 0;
      // Dejamos de simular AI: pasamos a puppets si syncCombat.
      try { onlineOnBecameGuestCombat(); } catch (e) {}
    }
    if (m.status === 'playing') {
      ONLINE.startedAt = Number(m.startedAt || ONLINE.startedAt || 0);
      onlineEnsureLevel(m.levelId || ONLINE.roomLevel);
    }
    onlineRefreshUI();
  };
  const onInfo = function (snap) {
    if (!snap.exists()) { delete ONLINE.info[snap.key]; onlineRefreshUI(); return; }
    const isNew = !ONLINE.info[snap.key];
    ONLINE.info[snap.key] = snap.val() || {};
    // Si entrÃ³ alguien nuevo, el host reemite las mesas actuales.
    if (isNew && ONLINE.isHost) onlineRebroadcastBenches();
    const uid = onlineUser() && onlineUser().uid;
    if (snap.key === uid) {
      ONLINE.ready = !!(ONLINE.info[snap.key].ready);
      const wasDown = ONLINE.down;
      ONLINE.down = !!(ONLINE.info[snap.key].down);
      // Si recargamos la pÃ¡gina estando caÃ­dos, retomamos el estado correcto.
      if (ONLINE.down && !wasDown && ONLINE.meta && ONLINE.meta.status === 'playing') {
        ONLINE.downAt = onlineServerNowMs();
        try { if (typeof showGameOver === 'function') showGameOver(); } catch (e) {}
      }
    }
    onlineRefreshUI();
  };
  const onInfoRem = function (snap) { delete ONLINE.info[snap.key]; onlineRefreshUI(); };
  const onState = function (snap) {
    ONLINE.state = snap.exists() ? snap.val() : null;
    if (!ONLINE.state) return;
    if (!ONLINE.isHost) {
      const hp = Number(ONLINE.state.hp);
      if (isFinite(hp)) onlineApplyBaseHp(hp, ONLINE.state.bases);
      const w = Number(ONLINE.state.w);
      if (isFinite(w) && w > (typeof waveNumber !== 'undefined' ? waveNumber : 0)) {
        try { waveNumber = w; } catch (e) {}
      }
      // PR5b syncCombat: guest NO spawnea AI local (puppets desde mobs).
      // Pre-PR5b / syncMobs only: catch-up wave spawn local.
      if (isFinite(w) && w > ONLINE.spawnedWave && ONLINE.worldStamp && !onlineCombatSync()) {
        try { onlineSpawnWave(w); } catch (e) {}
      } else if (isFinite(w) && onlineCombatSync()) {
        ONLINE.spawnedWave = Math.max(ONLINE.spawnedWave || 0, w);
      }
    }
  };
  const onBuild = function (snap) {
    const d = snap.val();
    if (!d) return;
    if (!ONLINE.buildReady) { ONLINE.buildQueue[snap.key] = d; return; }
    onlineApplyBlockDelta(d, false);
  };
  const onEvent = function (snap) {
    if (!snap.exists()) return;
    onlineApplyEvent(snap.val());
  };
  const onConn = function (snap) {
    const ok = !!snap.val();
    const was = ONLINE.connected;
    ONLINE.connected = ok;
    if (!ok) {
      ONLINE.disconnectedAt = Date.now();
      onlineSetBanner('Sin conexiÃ³n. Reconectandoâ€¦', 'warn');
      return;
    }
    onlineSetBanner('');
    if (was === false && ONLINE.roomId) {
      onlineToast('Reconectado');
      // Reaplicar sÃ³lo deltas: recargar el snapshot resetearÃ­a el HP de la base.
      try { onlineReapplyWorld(); } catch (e) {}
    }
  };
  try {
    metaRef.on('value', onMeta, onErr);
    infoRef.on('child_added', onInfo, onErr);
    infoRef.on('child_changed', onInfo, onErr);
    infoRef.on('child_removed', onInfoRem, onErr);
    stateRef.on('value', onState, onErr);
    if (buildRef) {
      buildRef.on('child_added', onBuild, onErr);
      buildRef.on('child_changed', onBuild, onErr);
    }
    if (eventsRef) eventsRef.on('child_added', onEvent, onErr);
    if (connRef) connRef.on('value', onConn, onErr);
    ONLINE.subs = { onMeta, onInfo, onInfoRem, onState, onBuild, onEvent, onConn };
    if (ONLINE.isHost) onlineListenActions();
    onlineListenMobsCache();
  } catch (e) {}
}
function onlineDetach() {
  const refs = ONLINE.refs;
  const subs = ONLINE.subs;
  onlineStopActions();
  try { onlineClearAllGuestBuildPending(false); } catch (e) { ONLINE.pendingBuild = {}; }
  try { onlineClearAllPendingBySeq(false); } catch (e) { ONLINE.pendingBySeq = {}; }
  ONLINE.craftRate = {};
  if (refs && subs) {
    try { refs.meta.off('value', subs.onMeta); } catch (e) {}
    try { refs.info.off('child_added', subs.onInfo); } catch (e) {}
    try { refs.info.off('child_changed', subs.onInfo); } catch (e) {}
    try { refs.info.off('child_removed', subs.onInfoRem); } catch (e) {}
    try { refs.state.off('value', subs.onState); } catch (e) {}
    try { if (refs.build && subs.onBuild) { refs.build.off('child_added', subs.onBuild); refs.build.off('child_changed', subs.onBuild); } } catch (e) {}
    try { if (refs.events && subs.onEvent) refs.events.off('child_added', subs.onEvent); } catch (e) {}
    try { if (refs.connected && subs.onConn) refs.connected.off('value', subs.onConn); } catch (e) {}
    try { if (refs.mobs && subs.onMobs) refs.mobs.off('value', subs.onMobs); } catch (e) {}
  }
  ONLINE.refs = null;
  ONLINE.subs = null;
  try { onlineClearPuppets(); } catch (e) {}
  ONLINE.mobsCache = null;
  ONLINE.mobsPubKeys = {};
  ONLINE.lastMobsPub = 0;
  ONLINE.eidSeq = 0;
  ONLINE.adoptingMobs = false;
  ONLINE.puppets = {};
  ONLINE.remoteHp = {};
  ONLINE.lastActionSeqByUid = {};
  ONLINE.shotSeq = 0;
  ONLINE.claimedIids = {};
  ONLINE.pendingLoot = {};
  ONLINE.lootRate = {};
  ONLINE.harvestRate = {};
  ONLINE.dropSeq = 0;
  if (ONLINE.heartbeatTimer) { clearInterval(ONLINE.heartbeatTimer); ONLINE.heartbeatTimer = 0; }
  ONLINE.roomId = null;
  ONLINE.code = null;
  ONLINE.isHost = false;
  ONLINE.meta = null;
  ONLINE.state = null;
  ONLINE.info = {};
  ONLINE.ready = false;
  ONLINE.roomProtocol = 1;
  ONLINE.actionSlotBusy = {};
  ONLINE.roomLevel = null;
  ONLINE.loadedLevel = null;
  ONLINE.worldStamp = null;
  ONLINE.worldLoading = false;
  ONLINE.startedAt = 0;
  ONLINE.buildReady = false;
  ONLINE.buildQueue = {};
  ONLINE.pendingWave = 0;
  ONLINE.spawnedWave = 0;
  ONLINE.down = false;
  ONLINE.downAt = 0;
  ONLINE.lastBaseEvent = 0;
  ONLINE.lastHostMetaAt = 0;
  ONLINE.connected = null;
  ONLINE.disconnectedAt = 0;
  ONLINE.lastWorldTry = 0;
  ONLINE.buildKeys = {};
  ONLINE.buildCount = 0;
  ONLINE.buildRate = {};
  ONLINE.lastActionPrune = 0;
  ONLINE.lastChatPrune = 0;
  ONLINE.applyingWorld = false;
  ONLINE.applyingRemoteBench = false;
  ONLINE.lastBenchSync = 0;
  onlineSetBanner('');
  try { if (typeof netSetRoom === 'function') netSetRoom(null); } catch (e) {}
}
function onlineListenActions() {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.actions || ONLINE.actionsRootSub) return;
  const root = ONLINE.refs.actions;
  const onUser = function (snap) {
    const uid = snap.key;
    if (!uid || ONLINE.actionSubs[uid]) return;
    const cb = function (seqSnap) {
      if (!seqSnap.exists()) return;
      onlineHandleAction(seqSnap.val(), uid);
    };
    try {
      snap.ref.on('child_added', cb);
      snap.ref.on('child_changed', cb);
      ONLINE.actionSubs[uid] = { ref: snap.ref, cb: cb };
    } catch (e) {}
  };
  try { root.on('child_added', onUser); ONLINE.actionsRootSub = onUser; } catch (e) {}
}
function onlineStopActions() {
  const refs = ONLINE.refs;
  if (refs && ONLINE.actionsRootSub) {
    try { refs.actions.off('child_added', ONLINE.actionsRootSub); } catch (e) {}
  }
  ONLINE.actionsRootSub = null;
  for (const uid in ONLINE.actionSubs) {
    const s = ONLINE.actionSubs[uid];
    try { if (s && s.ref && s.cb) { s.ref.off('child_added', s.cb); s.ref.off('child_changed', s.cb); } } catch (e) {}
  }
  ONLINE.actionSubs = {};
}
function onlineHandleAction(a, fromUid) {
  if (!ONLINE.isHost || !a || !fromUid) return;
  const now = onlineServerNowMs();
  if (a.at && now - Number(a.at) > ONLINE_CONFIG.actionRetentionMs) return;
  // SÃ³lo miembros activos pueden pedir acciones.
  if (!ONLINE.info[fromUid] || onlineIsStale(fromUid, now)) return;
  // Downed players cannot shoot/atk.
  if ((a.k === 'shoot' || a.k === 'atk') && ONLINE.info[fromUid].down) return;
  // Lossy coalesce: ignore stale seq per uid.
  if (ONLINE_LOSSY_ACTIONS[a.k] && a.s != null) {
    const prev = Number((ONLINE.lastActionSeqByUid && ONLINE.lastActionSeqByUid[fromUid]) || 0);
    const s = Number(a.s) || 0;
    if (s && s <= prev) return;
    if (!ONLINE.lastActionSeqByUid) ONLINE.lastActionSeqByUid = {};
    ONLINE.lastActionSeqByUid[fromUid] = s;
  }
  if (a.k === 'revive') {
    if (!a.target || a.target === fromUid) return;
    const target = ONLINE.info[a.target];
    if (!target || !target.down) return;
    onlinePublishEvent({ k: 'revive', target: a.target, by: fromUid });
    return;
  }
  if (a.k === 'build') onlineHandleBuildAction(a, fromUid);
  else if (a.k === 'bench') onlineHandleBenchAction(a, fromUid);
  else if (a.k === 'shoot') onlineHandleShootAction(a, fromUid);
  else if (a.k === 'atk') onlineHandleAtkAction(a, fromUid);
  else if (a.k === 'harvest') onlineHandleHarvestAction(a, fromUid);
  else if (a.k === 'loot') onlineHandleLootAction(a, fromUid);
  else if (a.k === 'drop') onlineHandleDropAction(a, fromUid);
  else if (a.k === 'chest') onlineHandleChestAction(a, fromUid);
  else if (a.k === 'door') onlineHandleDoorAction(a, fromUid);
  else if (a.k === 'struct') onlineHandleStructAction(a, fromUid);
  else if (a.k === 'craft') onlineHandleCraftAction(a, fromUid);
}
// El host valida y escribe los bloques que piden los invitados. AsÃ­ un
// invitado no puede inundar rooms/{id}/build ni colocar tipos arbitrarios.
function onlineHandleBuildAction(a, fromUid) {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.build) return;
  const d = a && a.d;
  if (!d || !onlineAllowBuild(fromUid)) return onlineRejectAction(a, fromUid, 'build-rate');
  const x = Number(d.x), y = Number(d.y), z = Number(d.z);
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return onlineRejectAction(a, fromUid, 'build-pos');
  if (x < -10000 || x > 10000 || y < -1000 || y > 1000 || z < -10000 || z > 10000) return onlineRejectAction(a, fromUid, 'build-bounds');
  const rm = !!d.rm;
  const key = onlineBlockKey(x, y, z);
  let existing = null;
  try { existing = (typeof blockGrid !== 'undefined') ? blockGrid.get(getGridKey(x, y, z)) : null; } catch (e) {}
  if (rm) {
    // No se puede borrar algo que el host no tiene: evita deltas fantasma.
    if (!existing) return onlineRejectAction(a, fromUid, 'no-block');
  } else {
    if (existing) return onlineRejectAction(a, fromUid, 'occupied');
    if (!onlineBlockTypeAllowed(d.t)) return onlineRejectAction(a, fromUid, 'bad-type');
  }
  if (!ONLINE.buildKeys[key] && ONLINE.buildCount >= ONLINE_CONFIG.maxBuildDeltas) return onlineRejectAction(a, fromUid, 'build-cap');
  const payload = {
    x: x, y: y, z: z,
    rm: rm,
    t: rm ? null : d.t,
    r: Number(d.r) || 0,
    by: fromUid,
    at: onlineServerNow()
  };
  try {
    ONLINE.refs.build.child(key).set(payload);
    onlineTrackBuildKey(key);
  } catch (e) {}
}
function onlinePublishEvent(ev) {
  if (!ONLINE.isHost || !ONLINE.roomId || !ONLINE.refs || !ONLINE.refs.events) return false;
  if (!ONLINE.meta || ONLINE.meta.status !== 'playing') return false;
  const me = onlineUser();
  const payload = Object.assign({ at: onlineServerNow(), by: me ? me.uid : null }, ev || {});
  try {
    ONLINE.refs.events.push(payload);
    if (payload.k === 'hurt') { try { onlineNetStat('hurtEvents'); } catch (e2) {} }
    return true;
  } catch (e) { return false; }
}
function onlinePruneEvents() {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.events) return;
  const now = onlineServerNowMs();
  if (now - ONLINE.lastEventPrune < 60000) return;
  ONLINE.lastEventPrune = now;
  const cutoff = now - ONLINE_CONFIG.eventRetentionMs;
  try {
    ONLINE.refs.events.orderByChild('at').endAt(cutoff).once('value').then(function (snap) {
      if (!snap.exists()) return;
      const updates = {};
      snap.forEach(function (ch) { updates[ch.key] = null; });
      try { ONLINE.refs.events.update(updates); } catch (e) {}
    }).catch(function () {});
  } catch (e) {}
}
// Poda de acciones vencidas: un invitado no puede dejar crecer actions/.
function onlinePruneActions() {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.actions) return;
  const now = onlineServerNowMs();
  if (now - ONLINE.lastActionPrune < 30000) return;
  ONLINE.lastActionPrune = now;
  try {
    ONLINE.refs.actions.once('value').then(function (snap) {
      if (!snap.exists()) return;
      const updates = {};
      snap.forEach(function (userSnap) {
        userSnap.forEach(function (seqSnap) {
          const a = seqSnap.val() || {};
          const at = Number(a.at) || 0;
          if (!at || now - at > ONLINE_CONFIG.actionRetentionMs) {
            updates[userSnap.key + '/' + seqSnap.key] = null;
          }
        });
      });
      if (Object.keys(updates).length) {
        try { ONLINE.refs.actions.update(updates); } catch (e) {}
      }
    }).catch(function () {});
  } catch (e) {}
}
// Poda de chat: deja sÃ³lo los Ãºltimos mensajes para que no crezca sin lÃ­mite.
function onlinePruneChat() {
  if (!ONLINE.isHost || !ONLINE.refs || !ONLINE.refs.chat) return;
  const now = onlineServerNowMs();
  if (now - ONLINE.lastChatPrune < 60000) return;
  ONLINE.lastChatPrune = now;
  try {
    ONLINE.refs.chat.once('value').then(function (snap) {
      if (!snap.exists()) return;
      const keys = [];
      snap.forEach(function (ch) { keys.push(ch.key); });
      const excess = keys.length - ONLINE_CONFIG.maxChatMessages;
      if (excess <= 0) return;
      const updates = {};
      keys.slice(0, excess).forEach(function (k) { updates[k] = null; });
      try { ONLINE.refs.chat.update(updates); } catch (e) {}
    }).catch(function () {});
  } catch (e) {}
}
function onlineApplyEvent(ev) {
  if (!ev || !ev.k) return;
  // Las mesas se reemiten al entrar: no descartarlas por antigÃ¼edad.
  if (ev.k !== 'bench' && ev.at && ONLINE.eventSince && Number(ev.at) < ONLINE.eventSince) return;
  const me = onlineUser();
  const mine = !!(me && ev.by === me.uid);
  if (ev.k === 'wave') {
    if (mine) return;
    const w = Number(ev.w) || 0;
    if (!w || w <= ONLINE.spawnedWave) return;
    if (w > (typeof waveNumber !== 'undefined' ? waveNumber : 0)) {
      try { waveNumber = w; } catch (e) {}
    }
    // PR5b: guest con syncCombat no spawnea AI (puppets).
    if (onlineCombatSync() && !ONLINE.isHost) {
      ONLINE.spawnedWave = w;
      ONLINE.pendingWave = 0;
      if (typeof showMessage === 'function') showMessage('Â¡Oleada ' + w + '!');
      return;
    }
    // Esperar a que el mundo compartido estÃ© aplicado: los spawns deben ser los del host.
    if (!ONLINE.worldStamp) { ONLINE.pendingWave = w; return; }
    if (onlineSpawnWave(w) && typeof showMessage === 'function') showMessage('Â¡Oleada ' + w + '!');
    return;
  }
  if (ev.k === 'base') {
    if (mine) return;
    onlineApplyBaseHp(Number(ev.hp), ev.bases);
    return;
  }
  if (ev.k === 'bench') {
    onlineApplyBenchEvent(ev);
    return;
  }
  if (ev.k === 'hurt') {
    onlineApplyHurtEvent(ev);
    return;
  }
  if (ev.k === 'node') {
    onlineApplyNodeEvent(ev);
    return;
  }
  if (ev.k === 'loot') {
    onlineApplyLootEvent(ev);
    return;
  }
  if (ev.k === 'chest') {
    onlineApplyChestEvent(ev);
    return;
  }
  if (ev.k === 'door') {
    onlineApplyDoorEvent(ev);
    return;
  }
  if (ev.k === 'struct') {
    onlineApplyStructEvent(ev);
    return;
  }
  if (ev.k === 'nack') {
    onlineApplyNackEvent(ev);
    return;
  }
  if (ev.k === 'fx' && ev.fk === 'craft') {
    const me2 = onlineUser();
    if (me2 && ev.by === me2.uid && !ONLINE.isHost && ONLINE.pendingBySeq) {
      const keys = Object.keys(ONLINE.pendingBySeq);
      for (let i = 0; i < keys.length; i++) {
        const p = ONLINE.pendingBySeq[keys[i]];
        if (p && p.kind === 'craft') { onlineClearPendingBySeq(keys[i], false); break; }
      }
    }
    // Bench built-in dispenser stock (no world cid).
    if (!ONLINE.isHost && typeof ev.amount === 'number') {
      const wbFx = onlineBenchAt(Number(ev.x), Number(ev.y), Number(ev.z));
      if (wbFx) {
        wbFx.dispenserStock = Math.max(0, Number(ev.amount));
        try {
          if (typeof currentBench !== 'undefined' && currentBench === wbFx && typeof renderBenchBaseUI === 'function') {
            renderBenchBaseUI(wbFx);
          }
        } catch (e) {}
      }
    }
    return;
  }
  if (ev.k === 'revive') {
    if (me && ev.target === me.uid) onlineCompleteRevive(ev.by);
  }
}
function onlinePublishBaseDamage() {
  if (!onlineIsActive() || !ONLINE.isHost) return;
  const hp = onlineBaseHp();
  const now = Date.now();
  // Throttle: como mÃ¡ximo 2 eventos/s, salvo que la base llegue a 0.
  if (hp > 0 && now - ONLINE.lastBaseEvent < 500) return;
  ONLINE.lastBaseEvent = now;
  onlinePublishEvent({ k: 'base', hp: hp, bases: onlineBaseHpMap() });
}
// Aplica el HP por mesa. Nunca usa el HP agregado del host para borrar las
// mesas de otros jugadores (ese era el bug de la mesa que desaparecÃ­a).
function onlineApplyBaseHp(hp, bases) {
  let list = [];
  try { list = (typeof workbenches !== 'undefined' && workbenches) ? workbenches.slice() : []; } catch (e) {}
  if (!list.length) return;
  const map = (bases && typeof bases === 'object') ? bases : null;
  if (map) {
    for (const w of list) {
      if (!w || !w.pos) continue;
      const key = onlineBlockKey(w.pos.x, w.pos.y, w.pos.z);
      if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
      const max = Number(w.maxHp) || 300;
      const next = Math.max(0, Math.min(max, Number(map[key]) || 0));
      if (next <= 0) {
        onlineRemoveBenchAt(w.pos.x, w.pos.y, w.pos.z);
        continue;
      }
      w.hp = next;
      try { if (typeof updateBenchBar === 'function') updateBenchBar(w); } catch (e) {}
    }
    return;
  }
  // Compatibilidad con salas viejas: sÃ³lo tocamos mesas del host o sin dueÃ±o.
  if (!isFinite(hp)) return;
  const hostUid = (ONLINE.meta && ONLINE.meta.host) || null;
  if (hp <= 0) {
    list.forEach(function (w) {
      if (!w.ownerUid || w.ownerUid === hostUid) {
        onlineRemoveBenchAt(w.pos.x, w.pos.y, w.pos.z);
      }
    });
    return;
  }
  let remaining = hp;
  for (const w of list) {
    if (w.ownerUid && w.ownerUid !== hostUid) continue;
    const max = Number(w.maxHp) || 300;
    w.hp = Math.max(0, Math.min(max, remaining));
    remaining -= w.hp;
    try { if (typeof updateBenchBar === 'function') updateBenchBar(w); } catch (e) {}
    if (remaining <= 0) break;
  }
}

async function onlineLeaveRoom(opts) {
  opts = opts || {};
  const user = onlineUser();
  const roomId = ONLINE.roomId;
  const code = ONLINE.code;
  const wasHost = ONLINE.isHost;
  const meta = ONLINE.meta || {};
  const db = onlineDb();
  ONLINE.leaving = true;
  const others = onlineOtherUids();
  try {
    if (typeof player !== 'undefined' && player && player.inventory && typeof player.inventory.saveProfile === 'function') {
      try { player.inventory.saveProfile(); } catch (e) {}
    }
    // En salas el mundo es transitorio: saveLevelSnapshot() ya ignora LEVEL.transientWorld.
    if (typeof LEVEL !== 'undefined' && LEVEL.current && typeof saveLevelSnapshot === 'function' && ONLINE.loadedLevel) {
      try { saveLevelSnapshot(LEVEL.current); } catch (e) {}
    }
  } catch (e) {}
  try {
    if (db && roomId && user) {
      if (wasHost && others.length) {
        await db.ref('rooms/' + roomId + '/meta').update({
          host: others[0],
          hostEpoch: Number(meta.hostEpoch || 1) + 1,
          hostSeen: onlineServerNow(),
          updatedAt: onlineServerNow()
        });
      }
      await db.ref('rooms/' + roomId + '/players/' + user.uid).remove();
      try { await db.ref('rooms/' + roomId + '/actions/' + user.uid).remove(); } catch (e) {}
      await db.ref('rooms/' + roomId + '/playersInfo/' + user.uid).remove();
      if (wasHost && !others.length) {
        if (code) { try { await db.ref('roomCodes/' + code).remove(); } catch (e) {} }
        // No hay regla de escritura en la raÃ­z de la sala: limpiamos hijo por hijo.
        const roomRef = db.ref('rooms/' + roomId);
        const children = ['playersInfo', 'players', 'actions', 'events', 'build', 'mobs', 'state', 'world', 'chat', 'meta'];
        for (let i = 0; i < children.length; i++) {
          try { await roomRef.child(children[i]).remove(); } catch (e) {}
        }
        try { await roomRef.remove(); } catch (e) {}
      }
    }
  } catch (e) { ONLINE.error = (e && e.message) || 'No se pudo salir limpio'; }
  onlineDetach();
  ONLINE.leaving = false;
  if (!opts.silent) onlineToast('Saliste de la sala');
  onlineRefreshUI();
}

// --- Lobby ---
async function onlineSetReady(value) {
  const user = onlineUser();
  if (!user || !ONLINE.roomId) return;
  const db = onlineDb();
  if (!db) return;
  const ready = (typeof value === 'boolean') ? value : !ONLINE.ready;
  try {
    await db.ref('rooms/' + ONLINE.roomId + '/playersInfo/' + user.uid).update({ ready: ready, lastSeen: onlineServerNowMs() });
    ONLINE.ready = ready;
    onlineRefreshUI();
  } catch (e) { onlineToast('No se pudo marcar listo: ' + ((e && e.message) || e)); }
}
async function onlineStartGame() {
  const user = onlineUser();
  if (!user || !ONLINE.roomId || !ONLINE.isHost) { onlineToast('SÃ³lo el host puede iniciar'); return false; }
  const db = onlineDb();
  if (!db) return false;
  const meta = ONLINE.meta || {};
  if (meta.status === 'playing') { onlineEnsureLevel(meta.levelId); return true; }
  const now = Date.now();
  const seed = Number(meta.seed || ((now ^ 0x5f3759df) >>> 0)) >>> 0;
  ONLINE.seed = seed;
  // SÃ³lo compartimos el snapshot si el host ya estÃ¡ en ESE mundo. Si creÃ³ la
  // sala desde el menÃº principal, la escena actual puede ser otra: en ese caso
  // arrancamos con el mundo determinÃ­stico del nivel elegido.
  const targetLevel = onlineSafeLevelId(meta.levelId || ONLINE_CONFIG.defaultLevel);
  const canSnapshot = (typeof LEVEL !== 'undefined' && LEVEL.current === targetLevel && !LEVEL.transientWorld);
  const worldSnap = canSnapshot ? onlineWorldSnapshot() : null;
  try {
    // La partida arranca con un mundo limpio de eventos/deltas viejos.
    try { await db.ref('rooms/' + ONLINE.roomId + '/events').remove(); } catch (e) {}
    try { await db.ref('rooms/' + ONLINE.roomId + '/build').remove(); } catch (e) {}
    try { await db.ref('rooms/' + ONLINE.roomId + '/state').remove(); } catch (e) {}
    try { await db.ref('rooms/' + ONLINE.roomId + '/actions').remove(); } catch (e) {}
    ONLINE.buildKeys = {};
    ONLINE.buildCount = 0;
    const payload = {
      'meta/status': 'playing',
      'meta/startedAt': now,
      'meta/hostSeen': onlineServerNow(),
      'meta/updatedAt': onlineServerNowMs(),
      'meta/seed': seed,
      'world/levelId': targetLevel,
      'world/seed': seed,
      'world/createdAt': now,
      'world/savedAt': now
    };
    // Si no hay snapshot, limpiamos el anterior para no cargar un mundo viejo.
    payload['world/snapshot'] = worldSnap || null;
    await db.ref('rooms/' + ONLINE.roomId).update(payload);
    ONLINE.eventSince = onlineServerNowMs() - 1000;
    ONLINE.spawnedWave = 0;
    ONLINE.pendingWave = 0;
    onlineEnsureLevel(meta.levelId || ONLINE_CONFIG.defaultLevel);
    onlineToast('Â¡Empieza la defensa!');
    onlineRefreshUI();
    return true;
  } catch (e) {
    onlineToast('No se pudo iniciar: ' + ((e && e.message) || e));
    return false;
  }
}
function onlineWorldSnapshot() {
  try {
    if (typeof snapshotScene !== 'function') return null;
    const s = snapshotScene();
    if (!s) return null;
    // v:2 includes stable nid/iid/cid (+ optional node hp) for coop round-trip (PR2).
    const out = { v: 2 };
    out.blocks = Array.isArray(s.blocks) ? s.blocks.slice(0, ONLINE_CONFIG.maxWorldBlocks) : [];
    if (Array.isArray(s.items)) out.items = s.items.slice(0, ONLINE_CONFIG.maxWorldItems);
    if (Array.isArray(s.nodes)) out.nodes = s.nodes.slice(0, ONLINE_CONFIG.maxWorldNodes);
    if (Array.isArray(s.benches)) out.benches = s.benches.slice(0, 16);
    if (Array.isArray(s.stairs)) out.stairs = s.stairs.slice(0, ONLINE_CONFIG.maxWorldStairs);
    if (Array.isArray(s.doors)) out.doors = s.doors.slice(0, ONLINE_CONFIG.maxWorldDoors);
    if (Array.isArray(s.containers)) out.containers = s.containers.slice(0, ONLINE_CONFIG.maxWorldContainers);
    if (Array.isArray(s.spawns)) out.spawns = s.spawns.slice(0, ONLINE_CONFIG.maxWorldSpawns);
    if (Array.isArray(s.zones)) out.zones = s.zones.slice(0, ONLINE_CONFIG.maxWorldZones);
    if (Array.isArray(s.totems)) out.totems = s.totems.slice(0, ONLINE_CONFIG.maxWorldTotems);
    if (Array.isArray(s.statics)) out.statics = s.statics.slice(0, ONLINE_CONFIG.maxWorldStatics);
    return out;
  } catch (e) { return null; }
}
/** Acceptance helper PR2: ids present after snapshot (call from console). */
function onlineStableIdReport(snap) {
  const s = snap || (typeof snapshotScene === 'function' ? snapshotScene() : null);
  if (!s) return null;
  return {
    nodes: (s.nodes || []).map(function (n) { return n.nid || null; }),
    items: (s.items || []).map(function (i) { return i.iid || null; }),
    containers: (s.containers || []).map(function (c) { return c.cid || null; })
  };
}
async function onlineLoadWorld(force) {
  if (!ONLINE.roomId || !ONLINE.refs || !ONLINE.refs.world) return null;
  if (ONLINE.worldLoading) return null;
  ONLINE.worldLoading = true;
  try {
    const snap = await ONLINE.refs.world.get();
    if (!snap.exists()) return null;
    const w = snap.val() || {};
    if (!w.snapshot) return null;
    const stamp = ONLINE.roomId + ':' + (w.savedAt || w.createdAt || '0');
    if (!force && ONLINE.worldStamp === stamp) return null;
    if (typeof applySceneData !== 'function') return null;
    ONLINE.buildReady = false;
    ONLINE.applyingWorld = true;
    let res = null;
    try {
      res = applySceneData(w.snapshot);
    } finally {
      ONLINE.applyingWorld = false;
    }
    ONLINE.worldStamp = stamp;
    // Las mesas que vienen del snapshot sin dueÃ±o pertenecen al host.
    try {
      const hostUid = (ONLINE.meta && ONLINE.meta.host) || null;
      if (hostUid && typeof workbenches !== 'undefined' && workbenches) {
        for (const w of workbenches) { if (w && !w.ownerUid) w.ownerUid = hostUid; }
      }
    } catch (e) {}
    await onlineApplyBuildDeltas();
    if (onlineIsGuestCombat()) {
      // PR5b: guest never local-spawns; clear any level AI and hydrate puppets.
      ONLINE.pendingWave = 0;
      const wv = Number(ONLINE.state && ONLINE.state.w);
      if (isFinite(wv) && wv > 0) ONLINE.spawnedWave = Math.max(ONLINE.spawnedWave || 0, wv);
      try { onlineOnBecameGuestCombat(); } catch (e) {}
      if (ONLINE.mobsCache) {
        try { onlineApplyMobsToPuppets(ONLINE.mobsCache); } catch (e) {}
      }
    } else if (ONLINE.pendingWave) {
      const wv = ONLINE.pendingWave;
      ONLINE.pendingWave = 0;
      onlineSpawnWave(wv);
    } else {
      // Alcanzar la oleada en curso si el estado llegÃ³ antes que el mundo.
      const wv = Number(ONLINE.state && ONLINE.state.w);
      if (isFinite(wv) && wv > ONLINE.spawnedWave) onlineSpawnWave(wv);
    }
    onlineToast('Mundo compartido cargado');
    return res;
  } catch (e) {
    console.warn('onlineLoadWorld', e);
    return null;
  } finally {
    ONLINE.worldLoading = false;
  }
}
function onlineEnsureLevel(levelId) {
  const id = onlineSafeLevelId(levelId || onlineRoomLevel());
  if (!id || typeof playLevel !== 'function') return Promise.resolve();
  if (ONLINE.loadedLevel === id) {
    // Si el mundo llegó después de cargar el nivel, aplicarlo una sola vez.
    if (!ONLINE.worldStamp) onlineLoadWorld();
    return Promise.resolve();
  }
  ONLINE.loadedLevel = id;
  ONLINE.worldStamp = null;
  ONLINE.buildReady = false;
  ONLINE.buildQueue = {};
  ONLINE.pendingWave = 0;
  ONLINE.applyingWorld = true;
  return Promise.resolve(playLevel(id, {
    preserveInventory: true,
    skipRestore: true,
    seed: onlineSeed(),
    transientWorld: true,
    skipNeural: true
  })).then(function () {
    if (typeof LEVEL !== 'undefined' && LEVEL.current !== id) {
      ONLINE.loadedLevel = null;
      return;
    }
    onlineLoadWorld();
  }).catch(function (e) {
    ONLINE.loadedLevel = null;
    console.warn('onlineEnsureLevel', e);
  }).then(function () {
    ONLINE.applyingWorld = false;
  });
}

// --- Latidos / host ---
function onlineHeartbeat() {
  if (!ONLINE.roomId || !ONLINE.refs) return;
  const user = onlineUser();
  if (!user) return;
  const now = Date.now();
  if (ONLINE.isHost) {
    if (now - ONLINE.lastHostBeat < ONLINE_CONFIG.hostHeartbeatMs) return;
    ONLINE.lastHostBeat = now;
    const count = onlinePlayerCount();
    try {
      ONLINE.refs.meta.update({ hostSeen: onlineServerNow(), playerCount: count, updatedAt: onlineServerNowMs() });
    } catch (e) {}
    // El host tambiÃ©n mantiene fresca su propia presencia.
    try { ONLINE.refs.info.child(user.uid).update({ lastSeen: onlineServerNowMs() }); } catch (e) {}
    if (ONLINE.meta && ONLINE.meta.status === 'playing') {
      onlineHostSnapshot(now);
    }
    onlinePruneEvents();
    onlinePruneActions();
    onlinePruneChat();
    return;
  }
  if (now - ONLINE.lastSeen > ONLINE_CONFIG.presenceHeartbeatMs) {
    ONLINE.lastSeen = now;
    try { ONLINE.refs.info.child(user.uid).update({ lastSeen: onlineServerNowMs() }); } catch (e) {}
  }
  if (ONLINE.connected === false) return;
  const hostSeen = Number((ONLINE.meta && ONLINE.meta.hostSeen) || 0);
  const sinceHost = ONLINE.lastHostMetaAt
    ? (now - ONLINE.lastHostMetaAt)
    : (hostSeen ? onlineServerNowMs() - hostSeen : 0);
  if (sinceHost > ONLINE_CONFIG.hostTimeoutMs) {
    if (now - ONLINE.lastClaim > ONLINE_CONFIG.hostClaimCooldownMs) {
      ONLINE.lastClaim = now;
      onlineSetBanner('El host no responde. Intentando tomar el controlâ€¦', 'warn');
      onlineTryClaimHost();
    }
  } else if (ONLINE.connected) {
    onlineSetBanner('');
  }
}
function onlineBaseHp() {
  try {
    if (typeof workbenches !== 'undefined' && workbenches && workbenches.length) {
      let hp = 0;
      for (let i = 0; i < workbenches.length; i++) hp += Math.max(0, Number(workbenches[i].hp || 0));
      return hp;
    }
  } catch (e) {}
  return 0;
}
function onlineHostSnapshot(now) {
  if (!ONLINE.refs || !ONLINE.meta || ONLINE.meta.status !== 'playing') return;
  if (now - ONLINE.lastSnapshot < ONLINE_CONFIG.snapshotMs) return;
  ONLINE.lastSnapshot = now;
  let alive = 0;
  try { if (typeof npcs !== 'undefined' && npcs) alive = npcs.filter(function (n) { return n && n.health > 0; }).length; } catch (e) {}
  const st = {
    t: ++ONLINE.tick,
    hp: onlineBaseHp(),
    bases: onlineBaseHpMap(),
    w: (typeof waveNumber !== 'undefined') ? waveNumber : 0,
    left: alive,
    timer: ONLINE.startedAt ? Math.max(0, Math.round((now - ONLINE.startedAt) / 1000)) : 0,
    updatedAt: now
  };
  try { ONLINE.refs.state.update(st); } catch (e) {}
}
async function onlineTryClaimHost() {
  if (!ONLINE.roomId || !ONLINE.refs || !onlineUser()) return false;
  const user = onlineUser();
  const ref = ONLINE.refs.meta;
  try {
    // Leer primero evita lanzar una transacciÃ³n (y su warning de permisos)
    // cuando el host estÃ¡ vivo y las reglas no nos dejarÃ­an escribir.
    const snap = await ref.get();
    const cur = snap.val();
    if (!cur || cur.host === user.uid) return false;
    const seen = Number(cur.hostSeen || 0);
    if (seen && onlineServerNowMs() - seen < ONLINE_CONFIG.hostTimeoutMs) return false;
  } catch (e) { return false; }
  try {
    const res = await ref.transaction(function (cur) {
      if (!cur) return cur;
      if (cur.host === user.uid) return cur;
      const seen = Number(cur.hostSeen || 0);
      const srvNow = onlineServerNowMs();
      if (seen && srvNow - seen < ONLINE_CONFIG.hostTimeoutMs) return; // abortar
      cur.host = user.uid;
      cur.hostEpoch = Number(cur.hostEpoch || 1) + 1;
      cur.hostSeen = srvNow;
      cur.updatedAt = srvNow;
      return cur;
    }, undefined, false);
    if (res && res.committed) {
      ONLINE.isHost = true;
      ONLINE.lastHostBeat = 0;
      onlineSetBanner('Sos el host ahora. Reaplicando el mundoâ€¦', 'ok');
      onlineToast('El host se cayÃ³: tomaste el control');
      onlineListenActions();
      await onlineReapplyWorld();
      try { await onlineAdoptMobsFromRtdb(); } catch (e) {}
      onlineSetBanner('');
      onlineRefreshUI();
      return true;
    }
  } catch (e) { /* otro cliente ganÃ³ la carrera */ }
  return false;
}

// --- UI ---
function onlineRoomStatusText() {
  if (!onlineIsActive()) return '';
  const meta = ONLINE.meta || {};
  const role = ONLINE.isHost ? 'host' : 'invitado';
  const status = meta.status === 'playing' ? 'en partida' : (meta.status === 'ended' ? 'terminada' : 'lobby');
  const count = onlinePlayerCount();
  return 'Sala ' + (ONLINE.code || '?') + ' Â· ' + role + ' Â· ' + status + ' Â· ' + count + '/' + (meta.maxPlayers || ONLINE_CONFIG.maxPlayers);
}
// Actualiza la vista "Con amigos" del menÃº principal. Usa IDs propios
// (mmOnline*) para no chocar con la pestaÃ±a Online del menÃº de pausa.
function onlineRefreshMenuUI() {
  if (typeof document === 'undefined' || !document.body) return;
  const user = onlineUser();
  const active = onlineIsActive();
  const meta = ONLINE.meta || {};
  const authHint = document.getElementById('mmOnlineAuthHint');
  const loginBtn = document.getElementById('mmOnlineLoginBtn');
  const setup = document.getElementById('mmOnlineSetup');
  const panel = document.getElementById('mmOnlinePanel');
  const createBtn = document.getElementById('mmOnlineCreateBtn');
  const joinBtn = document.getElementById('mmOnlineJoinBtn');
  const joinInput = document.getElementById('mmOnlineJoinCode');
  const codeEl = document.getElementById('mmOnlineCode');
  const roleEl = document.getElementById('mmOnlineRole');
  const stateEl = document.getElementById('mmOnlineState');
  const playersEl = document.getElementById('mmOnlinePlayers');
  const readyBtn = document.getElementById('mmOnlineReadyBtn');
  const startBtn = document.getElementById('mmOnlineStartBtn');
  const enterBtn = document.getElementById('mmOnlineEnterBtn');
  const leaveBtn = document.getElementById('mmOnlineLeaveBtn');

  if (authHint) {
    if (user) authHint.textContent = 'SesiÃ³n: ' + (user.displayName || user.email || user.uid);
    else if (window.firebase && firebase.auth) authHint.textContent = 'IngresÃ¡ con Google para crear o unirte a una sala.';
    else authHint.textContent = 'Cargando los servicios onlineâ€¦';
  }
  if (loginBtn) loginBtn.style.display = user ? 'none' : 'inline-block';
  if (setup) setup.style.display = active ? 'none' : '';
  if (panel) panel.style.display = active ? 'block' : 'none';
  if (createBtn) {
    createBtn.disabled = ONLINE.busy || !user;
    createBtn.textContent = ONLINE.busy ? 'Creandoâ€¦' : 'Crear sala';
  }
  if (joinBtn) joinBtn.disabled = ONLINE.busy || !user;
  if (!active) {
    if (joinInput && ONLINE.inviteCode && !joinInput.value) joinInput.value = ONLINE.inviteCode;
    return;
  }

  if (codeEl) codeEl.textContent = ONLINE.code || 'â€”';
  if (roleEl) roleEl.textContent = ONLINE.isHost ? 'Sos el host de esta sala.' : 'Sos invitado en esta sala.';
  if (stateEl) {
    let txt = meta.status === 'playing' ? 'En partida' : 'Esperando en el lobby';
    const st = ONLINE.state;
    if (st && meta.status === 'playing') {
      txt += ' Â· oleada ' + (Number(st.w) || 0) + ' Â· base ' + Math.round(Number(st.hp) || 0) +
        ' Â· enemigos ' + (Number(st.left) || 0);
    }
    if (ONLINE.down) txt += ' Â· ESTÃS CAÃDO (un compaÃ±ero puede revivirte con E)';
    if (ONLINE.connected === false) txt += ' Â· sin conexiÃ³n';
    if (ONLINE.error) txt += ' Â· ' + ONLINE.error;
    stateEl.textContent = txt;
  }
  if (playersEl) {
    playersEl.innerHTML = '';
    const now = onlineServerNowMs();
    const uids = Object.keys(ONLINE.info).filter(function (uid) { return !onlineIsStale(uid, now); }).sort();
    if (!uids.length) playersEl.textContent = 'Conectandoâ€¦';
    uids.forEach(function (uid) {
      const d = ONLINE.info[uid] || {};
      const row = document.createElement('div');
      const isMe = user && uid === user.uid;
      const host = meta.host === uid;
      row.textContent = (host ? 'â˜… ' : 'â— ') + (d.n || 'Jugador') + (isMe ? ' (vos)' : '') +
        (d.ready ? ' â€” listo' : '') + (d.down ? ' â€” caÃ­do' : '');
      try { row.style.color = d.c || '#fff'; } catch (e) {}
      playersEl.appendChild(row);
    });
  }
  if (readyBtn) {
    readyBtn.style.display = (ONLINE.isHost || meta.status === 'playing') ? 'none' : 'inline-block';
    readyBtn.textContent = ONLINE.ready ? 'Cancelar listo' : 'Estoy listo';
  }
  if (startBtn) {
    startBtn.style.display = (ONLINE.isHost && meta.status !== 'playing') ? 'inline-block' : 'none';
    startBtn.disabled = meta.status === 'playing';
  }
  if (enterBtn) enterBtn.style.display = meta.status === 'playing' ? 'inline-block' : 'none';
  if (leaveBtn) leaveBtn.style.display = 'inline-block';
}

function onlineRefreshUI() {
  if (typeof document === 'undefined' || !document.body) return;
  try { onlineRefreshMenuUI(); } catch (e) {}
  const setup = document.getElementById('onlineRoomSetup');
  const panel = document.getElementById('onlineRoomPanel');
  const codeEl = document.getElementById('onlineRoomCode');
  const roleEl = document.getElementById('onlineRoomRole');
  const stateEl = document.getElementById('onlineRoomState');
  const listEl = document.getElementById('onlineRoomPlayers');
  const readyBtn = document.getElementById('onlineReadyBtn');
  const startBtn = document.getElementById('onlineStartBtn');
  const inviteBtn = document.getElementById('onlineInviteBtn');
  const active = onlineIsActive();
  const user = onlineUser();
  if (setup) setup.style.display = active ? 'none' : 'block';
  if (panel) panel.style.display = active ? 'block' : 'none';
  if (!active) return;
  const meta = ONLINE.meta || {};
  if (codeEl) codeEl.textContent = ONLINE.code || 'â€”';
  if (inviteBtn) inviteBtn.style.display = ONLINE.code ? 'inline-block' : 'none';
  if (roleEl) roleEl.textContent = ONLINE.isHost ? 'Sos el host' : 'Invitado';
  if (stateEl) {
    const st = ONLINE.state;
    let txt = meta.status === 'playing' ? 'En partida' : 'Esperando en el lobby';
    if (st && meta.status === 'playing') {
      txt += ' Â· oleada ' + (Number(st.w) || 0) + ' Â· base ' + Math.round(Number(st.hp) || 0) + ' Â· enemigos ' + (Number(st.left) || 0);
    }
    if (ONLINE.down) txt += ' Â· ESTÃS CAÃDO (E de un compaÃ±ero para revivirte)';
    if (ONLINE.connected === false) txt += ' Â· sin conexiÃ³n';
    if (ONLINE.error) txt += ' Â· ' + ONLINE.error;
    stateEl.textContent = txt;
  }
  if (listEl) {
    listEl.innerHTML = '';
    const now = onlineServerNowMs();
    const uids = Object.keys(ONLINE.info).filter(function (uid) { return !onlineIsStale(uid, now); }).sort();
    if (!uids.length) listEl.textContent = 'Conectandoâ€¦';
    uids.forEach(function (uid) {
      const d = ONLINE.info[uid] || {};
      const row = document.createElement('div');
      const isMe = user && uid === user.uid;
      const host = meta.host === uid;
      row.textContent = (host ? 'â˜… ' : 'â— ') + (d.n || 'Jugador') + (isMe ? ' (vos)' : '') + (d.ready ? ' â€” listo' : '') + (d.down ? ' â€” caÃ­do' : '');
      try { row.style.color = d.c || '#fff'; } catch (e) {}
      listEl.appendChild(row);
    });
  }
  if (readyBtn) {
    readyBtn.style.display = ONLINE.isHost ? 'none' : 'inline-block';
    readyBtn.textContent = ONLINE.ready ? 'Cancelar listo' : 'Estoy listo';
  }
  if (startBtn) {
    startBtn.style.display = ONLINE.isHost ? 'inline-block' : 'none';
    startBtn.disabled = meta.status === 'playing';
    startBtn.textContent = meta.status === 'playing' ? 'Partida en curso' : 'Iniciar partida';
  }
}
function onlineCopyCode() {
  const code = ONLINE.code;
  if (!code) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code);
      onlineToast('CÃ³digo copiado: ' + code);
      return;
    }
  } catch (e) {}
  onlineToast('CÃ³digo de sala: ' + code);
}
function onlineCopyInvite() {
  const url = onlineInviteUrl();
  if (!url) { onlineCopyCode(); return; }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url);
      onlineToast('Link de invitaciÃ³n copiado');
      return;
    }
  } catch (e) {}
  onlineToast('Link: ' + url);
}
function onlineOpenMenu() {
  // Destino Ãºnico del multijugador: la vista "Con amigos" del menÃº principal.
  // Antes se intentaba abrir la pestaÃ±a Online del menÃº de pausa; si el juego
  // ya estaba pausado (como al volver del menÃº principal) el toggle no hacÃ­a
  // nada y quedaba la partida pausada sin ningÃºn panel visible.
  try {
    if (typeof showMainMenu === 'function') showMainMenu('online');
    else if (typeof LEVEL !== 'undefined') {
      LEVEL.menuOpen = true;
      LEVEL.menuView = 'online';
      if (typeof renderMainMenu === 'function') renderMainMenu();
    }
  } catch (e) { console.warn('onlineOpenMenu', e); }
  setTimeout(function () { try { onlineRefreshUI(); } catch (e) {} }, 60);
}
function onlineJoinFromMenuInput() {
  const input = document.getElementById('mmOnlineJoinCode');
  if (!input) return;
  onlineJoinRoom(input.value);
}
function onlineEnterGame() {
  if (!onlineIsActive()) return false;
  const id = onlineRoomLevel();
  try {
    if (typeof LEVEL !== 'undefined' && LEVEL.current === id && ONLINE.loadedLevel === id) {
      if (typeof hideMainMenu === 'function') hideMainMenu();
      if (typeof isGamePaused !== 'undefined') isGamePaused = false;
      try { if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none'; } catch (e) {}
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
      return true;
    }
  } catch (e) {}
  onlineEnsureLevel(id);
  return true;
}
function onlineMarkDown() {
  if (!onlineIsActive()) return;
  const user = onlineUser();
  ONLINE.down = true;
  ONLINE.downAt = Date.now();
  if (!user || !ONLINE.refs) return;
  try { ONLINE.refs.info.child(user.uid).update({ down: true, lastSeen: onlineServerNowMs() }); } catch (e) {}
}
function onlineClearDown() {
  ONLINE.down = false;
  ONLINE.downAt = 0;
  const user = onlineUser();
  if (!user || !ONLINE.refs) return;
  try { ONLINE.refs.info.child(user.uid).update({ down: false, lastSeen: onlineServerNowMs() }); } catch (e) {}
}
function onlineNearestDowned(maxDist) {
  if (!onlineIsActive() || !ONLINE.meta || ONLINE.meta.status !== 'playing') return null;
  const me = onlineUser();
  if (!me || typeof player === 'undefined' || !player || !player.container) return null;
  let best = null;
  let bd = maxDist || 3.5;
  for (const uid in ONLINE.info) {
    if (uid === me.uid) continue;
    const d = ONLINE.info[uid];
    if (!d || !d.down) continue;
    const r = (typeof remotes !== 'undefined') ? remotes[uid] : null;
    if (!r) continue;
    const dist = Math.hypot(r.tx - player.container.position.x, r.tz - player.container.position.z);
    if (dist < bd) { bd = dist; best = uid; }
  }
  return best;
}
function onlineTryRevive() {
  const target = onlineNearestDowned(3.5);
  if (!target) return false;
  const me = onlineUser();
  if (!me || !ONLINE.refs || !ONLINE.refs.actions) return false;
  const now = Date.now();
  if (now - ONLINE.lastReviveAsk < 2000) return true;
  ONLINE.lastReviveAsk = now;
  const ok = onlineSendAction({ k: 'revive', target: target });
  if (ok) onlineToast('Pediste revivir a un compaÃ±eroâ€¦');
  else onlineToast('No se pudo pedir el revivir');
  return ok;
}
function onlineCompleteRevive(byUid) {
  ONLINE.down = false;
  ONLINE.downAt = 0;
  const by = (byUid && ONLINE.info[byUid] && ONLINE.info[byUid].n) || 'un compaÃ±ero';
  try { if (typeof respawnPlayer === 'function') respawnPlayer(); } catch (e) {}
  onlineClearDown();
  onlineToast('Â¡Te reviviÃ³ ' + by + '!');
}

// --- Ciclo ---
function onlineUpdate(delta) {
  if (!ONLINE.roomId) return;
  const now = Date.now();
  ONLINE.uiAcc += (delta || 0);
  if (ONLINE.uiAcc > 1) { ONLINE.uiAcc = 0; onlineRefreshUI(); }
  onlineHeartbeat();
  // Si nadie te revive en 20s, te recuperÃ¡s solo para no trabar la partida.
  if (ONLINE.down && ONLINE.downAt && now - ONLINE.downAt > 20000) {
    ONLINE.down = false;
    ONLINE.downAt = 0;
    try { if (typeof respawnPlayer === 'function') respawnPlayer(); } catch (e) {}
    onlineClearDown();
    onlineToast('Te recuperaste solo.');
  }
  if (now - ONLINE.lastPrune > 5000) {
    ONLINE.lastPrune = now;
    const srvNow = onlineServerNowMs();
    for (const uid in ONLINE.info) {
      if (onlineIsStale(uid, srvNow)) delete ONLINE.info[uid];
    }
  }
  if (ONLINE.meta && ONLINE.meta.status === 'playing' && !ONLINE.worldStamp &&
      ONLINE.loadedLevel === onlineRoomLevel() && now - ONLINE.lastWorldTry > 5000) {
    ONLINE.lastWorldTry = now;
    onlineLoadWorld();
  }
  // PR5a: host mirror de NPCs vivos â†’ rooms/.../mobs @ 2 Hz (combat) / 0.5 Hz idle.
  if (ONLINE.isHost && ONLINE.meta && ONLINE.meta.status === 'playing') {
    try { onlinePublishMobs(now); } catch (e) {}
  }
  // PR5b: guest puppets lerp.
  if (onlineIsGuestCombat()) {
    try { onlineUpdatePuppets(delta); } catch (e) {}
  }
  // PR6: clear stale pending loot intents (host reject / lost event).
  if (ONLINE.pendingLoot) {
    for (const iid in ONLINE.pendingLoot) {
      if (now - Number(ONLINE.pendingLoot[iid] || 0) > 3000) delete ONLINE.pendingLoot[iid];
    }
  }
}
// Limpieza de salas muertas: la salida normal ya borra la sala, pero un
// host que cierra el navegador la deja huérfana. Al loguearse, cada cliente
// purga (máx. 1 vez por sesión): ended hace >1h, lobby abandonada hace
// >24h, o en juego con hostSeen de hace >6h. Las reglas solo permiten
// borrar salas en esos mismos estados.
var _onlinePrunedAt = 0;
async function onlinePruneStaleRooms() {
  const user = onlineUser();
  const db = onlineDb();
  if (!user || !db) return 0;
  const now = Date.now();
  if (_onlinePrunedAt && now - _onlinePrunedAt < 600000) return 0;
  _onlinePrunedAt = now;
  let removed = 0;
  try {
    const snap = await db.ref('rooms')
      .orderByChild('meta/updatedAt').limitToFirst(50).once('value');
    const updates = {};
    snap.forEach(function (child) {
      const roomId = child.key;
      if (!roomId || roomId === ONLINE.roomId) return;
      const val = child.val() || {};
      const meta = val.meta || {};
      const status = meta.status;
      const upd = Number(meta.updatedAt) || 0;
      const hostSeen = Number(meta.hostSeen) || 0;
      const endedOld = status === 'ended' && upd && (now - upd) > 3600000;
      const abandoned = status && status !== 'playing' && upd && (now - upd) > 86400000;
      const stalePlaying = status === 'playing' && hostSeen && (now - hostSeen) > 21600000;
      if (endedOld || abandoned || stalePlaying) {
        updates[roomId] = null;
        removed++;
      }
    });
    if (removed) await db.ref('rooms').update(updates);
  } catch (e) {}
  return removed;
}

function onlineOnAuth(user) {
  if (!user) {
    if (ONLINE.roomId) onlineDetach();
    if (ONLINE.inviteCode) { try { onlineOpenMenu(); } catch (e) {} }
    onlineRefreshUI();
    return;
  }
  onlineRefreshUI();
  try { onlinePruneStaleRooms().catch(function () {}); } catch (e) {}
  if (ONLINE.inviteCode && !ONLINE.roomId && !ONLINE.busy) {
    const code = ONLINE.inviteCode;
    ONLINE.inviteCode = null;
    try { onlineOpenMenu(); } catch (e) {}
    setTimeout(function () { try { onlineJoinRoom(code); } catch (e) {} }, 700);
  }
}
function wireOnlineAuth() {
  if (!window.firebase || !firebase.auth) { setTimeout(wireOnlineAuth, 500); return; }
  try {
    firebase.auth().onAuthStateChanged(function (user) { onlineOnAuth(user); });
  } catch (e) { setTimeout(wireOnlineAuth, 1000); }
}
function onlineCheckInviteParam() {
  try {
    if (typeof window === 'undefined' || !window.location) return;
    const u = new URL(window.location.href);
    const raw = u.searchParams.get('sala') || u.searchParams.get('join') || '';
    const code = onlineNormalizeCode(raw);
    if (!onlineRoomCodeValid(code)) return;
    ONLINE.inviteCode = code;
    u.searchParams.delete('sala');
    u.searchParams.delete('join');
    try { history.replaceState(null, '', u.toString()); } catch (e) {}
    onlineToast('InvitaciÃ³n a la sala ' + code + '. IngresÃ¡ para unirte.');
    // Este script se carga antes de init(); abrimos el hub cuando el menÃº ya existe.
    setTimeout(function () {
      if (!ONLINE.inviteCode || ONLINE.roomId) return;
      try { onlineOpenMenu(); } catch (e) {}
    }, 1200);
  } catch (e) {}
}
if (typeof window !== 'undefined') {
  // Al cerrar la pestaÃ±a, intentar sacar la presencia de la sala.
  window.addEventListener('beforeunload', function () {
    if (!ONLINE.roomId) return;
    try {
      const user = onlineUser();
      const db = onlineDb();
      if (db && user) db.ref('rooms/' + ONLINE.roomId + '/playersInfo/' + user.uid).remove();
    } catch (e) {}
  });
}
onlineCheckInviteParam();
wireOnlineAuth();


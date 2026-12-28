// js/online/online-config.js — config coop (cargado antes de online.js).
var ONLINE_CONFIG = {
  protocolVersion: 2,
  maxPlayers: 5,
  defaultLevel: 'mundo-1',
  // Niveles permitidos en sala coop (client guard; rules pueden listar tutorial aÃºn).
  coopLevels: ['playground', 'mundo-1', 'mundo-2', 'mundo-3'],
  codeLength: 6,
  codeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // sin I, O, 0, 1
  hostHeartbeatMs: 5000,
  hostTimeoutMs: 15000,   // tolera pestaÃ±as en segundo plano sin migrar de mÃ¡s
  hostClaimCooldownMs: 10000,
  presenceHeartbeatMs: 12000,
  staleMs: 32000, // un jugador sin latido por 32 s se considera desconectado
  snapshotMs: 2000,
  maxWorldBlocks: 800,
  maxWorldItems: 200,
  maxWorldNodes: 400,
  maxWorldSpawns: 30,
  maxWorldZones: 30,
  maxWorldTotems: 30,
  maxWorldStatics: 60,
  maxWorldContainers: 40,
  maxWorldStairs: 40,
  maxWorldDoors: 20,
  eventRetentionMs: 60000,
  // LÃ­mites anti-abuso. El host es la Ãºnica autoridad que escribe build/events.
  maxBuildDeltas: 2000,
  maxActionsPerUser: 20,
  actionSlots: 12, // MUST match rules $seq /^([0-9]|1[01])$/ (0..11)
  reliableActionSlots: 6, // 0â€“5
  lossyActionSlot: 6,     // shoot/atk coalesce here (2P)
  maxChatMessages: 200,
  actionRetentionMs: 20000,
  buildActionMaxPerSec: 8,
  maxBenchesPerPlayer: 4,
  staleRoomMs: 900000, // 15 min sin latido: sala abandonada
  // Sync feature flags (PR5+). Interim: guest AI+damage local ON until syncCombat.
  syncMobs: true,        // PR5a: host publica/adopta mobs; guest NO renderiza puppets
  syncCombat: true,      // PR5b: puppets + hurt; AI local OFF (implica path mobs)
  shootOriginTolM: 2.0,
  shootEyeTolM: 1.5,
  shootAimTolDeg: 25,
  shootRangeM: 80,
  gunDamage: 15,
  atkDamageDefault: 8,
  syncLoot: true,        // PR6: harvest/loot/drop host-authoritative
  syncChests: true,      // PR7: live chest/dispenser + door toggle
  syncStruct: true,      // PR8: stairs/door struct intents + events
  syncCraft: true,       // PR8: shared craft consume chest/bench via host
  craftMaxPerSec: 3,
  harvestMaxPerSec: 5,
  lootMaxPerSec: 4,
  deathLootChance: 0.55,
  chestMaxPerSec: 4,
  portalDoorsInCoop: false,
  friendlyFire: true,    // producto: FF on
  poseHzRoomMoving: 4,   // salas â‰¤3 (producto)
  poseHzRoomMovingLarge: 2, // salas 4â€“5: eco pose
  poseHzRoomSmallMax: 3, // umbral small vs large
  buildAckTimeoutMs: 2000, // guest place/destroy: rollback si el host no ACK
  mobsHzCombat: 2,
  mobsHzIdle: 0.5,
  mobsHzCombatLarge: 1,  // eco mobs en salas 4â€“5
  mobsHzIdleLarge: 0.35,
  mobsInterestRadius: 48,
  hostAdoptMobsOnClaim: true
};

// Action classes for slot QoS (PR4).
var ONLINE_RELIABLE_ACTIONS = {
  build: 1, bench: 1, loot: 1, drop: 1, harvest: 1, chest: 1, door: 1, struct: 1, craft: 1, revive: 1
};
var ONLINE_LOSSY_ACTIONS = { shoot: 1, atk: 1 };
try {
  if (window.LAGRIETA_ONLINE_CONFIG && typeof window.LAGRIETA_ONLINE_CONFIG === 'object') {
    Object.assign(ONLINE_CONFIG, window.LAGRIETA_ONLINE_CONFIG);
  }
} catch (e) {}


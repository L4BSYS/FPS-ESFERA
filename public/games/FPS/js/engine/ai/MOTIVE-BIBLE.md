# Motive Bible — fauna.ambient (v0)

Unified AI matrix: **context → motives → intention → action → feedback**.  
SoftBrain: **named weights + noise** (not the heavy `NeuralNetwork` hot path).  
First slice: ambient fauna. NPC profiles deferred until this path proves parity.

## Motives (fauna)

| Id | Meaning | Context drivers |
|----|---------|-----------------|
| `safety` | Stay away from the player threat | `threatClose` (1 when player near) |
| `forage` | Tend resource nodes (pollinate) | `resourceNear`, `resourceReach` |
| `rest` | Low activity when bright + alone | `bright`, `alone`, `restPulse` |
| `curiosity` | Soft interest in the player at night | `dark`, `threatMid` |
| `wander` | Default explore drive | baseline + SoftBrain noise |

Aggression / Duty / Social are **off** for this profile (score 0, not selected).

## Context channels (0..1 unless noted)

Built each motive tick (~5 Hz) for an `AmbientCreature`:

| Channel | Formula (v0) |
|---------|----------------|
| `threatDist` | planar distance to player (m); 999 if none |
| `threatClose` | `1` if dist &lt; 4.2, else `0` (smooth optional later) |
| `threatMid` | `1` if 5 ≤ dist ≤ 18, else `0` |
| `alone` | `1` if dist &gt; 14, else `0` |
| `resourceNear` | `1` if a visible unharvested node within 9 m |
| `resourceReach` | `1` if nearest node within 3.2 m |
| `ambient` | `AMB.current.ambient` (0..1-ish) |
| `bright` | `1` if ambient &gt; 0.42 |
| `dark` | `1` if ambient &lt; 0.24 |
| `restPulse` | `1` if `sin(t*0.00013 + phase) > 0.35` |
| `edge` | distance-to-world-edge factor (legacy NN input; optional bias) |

## SoftBrain weights (named)

Profile preset `faunaAmbient` (defaults):

```
wSafety: 1.15
wForage: 1.0
wRest: 0.95
wCuriosity: 1.0
wWander: 0.55
noiseAmp: 0.06   // per-tick uniform jitter on each motive before pick
```

`biased = clamp01(raw * w + (rand*2-1)*noiseAmp)`

## Raw motive scores (before SoftBrain)

Parity with legacy if/else priority:

1. **safety** = `threatClose`  
2. **forage** = `resourceNear` (0 if safety would win — still scored; intention pick enforces priority)  
3. **rest** = `bright * alone * restPulse`  
4. **curiosity** = `dark * threatMid`  
5. **wander** = `0.35` baseline (always available)

## Intention pick (priority gate, then max score)

Hard priority (matches old fauna):

1. If `safety ≥ 0.5` → `FleeThreat`  
2. Else if `forage ≥ 0.5` → `Pollinate`  
3. Else if `rest ≥ 0.5` → `Rest`  
4. Else if `curiosity ≥ 0.5` → `Investigate`  
5. Else → `Wander`

(SoftBrain can push a near-threshold score over 0.5; it cannot invent Aggression.)

## Intention → feedback (labels)

| Intention | Legacy `FAUNA_STATES` key | Label text |
|-----------|---------------------------|------------|
| `FleeThreat` | `asustada` | `!  asustada` |
| `Pollinate` | `polinizando` | `✿  polinizando` |
| `Rest` | `dormida` | `zZ  dormida` |
| `Investigate` | `curiosa` | `?  curiosa` |
| `Wander` | `explorando` | `✦  explorando` |

SFX: chirp cadence still keyed off intention (alert / curious / explore); Rest skips chirp.

## Action runners (Phase 2 — shipped)

Implemented in `engine/ai/actions-fauna.js`; profile `step()` calls them each frame.

| Intention | Movement summary |
|-----------|------------------|
| `FleeThreat` | heading away from player, speed 3.4, turnRate 8 |
| `Pollinate` | approach node; orbit when close; `markFaunaPollinated` |
| `Investigate` | approach player to ~5.5 then circle |
| `Rest` | tiny drift, slow bob / ring |
| `Wander` | SoftBrain `steer.{turn,drive,bob}` (no fauna `NeuralNetwork`) |

`AmbientCreature` keeps visuals/SFX/lights; XZ motion comes only from runners.

## Phase policy

- **Phase 1:** done — motives + label.  
- **Phase 2:** done — intention runners + SoftBrain wander steer; fauna NN removed from hot path.  
- **NPC slices:** `npc.lab`, `npc.hostile`, `npc.hive` (Duty) shipped — see sections below.  
- **SoftBrain-only baseHunt:** `FPSAI.softBrain.tickBaseHunt` + `updateEnemyBrains` (no NeuralNetwork). See npc.hostile raid weights.  
- **Cleanup (safe):** `neuralnet.js` not loaded by manifest (file archived).  
- **Cleanup (medium):** deleted `executeHiveTentacleCalm`; FSM switch → `FPSAI.runtime.stepNpcAI` (profile order + fallback).  
- **Cleanup (review):** canonical `normalizeFactionBand` only (no second alignment table); `pois.attachWorldProp` / `detachMesh`; sticky browse via `npc._plaza.poiId` only; townies via `FPSAI.capital.onHubPlaced` (host); `tickHeat` once in loop.

---

# Motive Bible — npc.lab (v0)

Combat Lab sparring NPCs (`labEnemy`). Motives: **Safety**, **Aggression**, **Wander**.  
No Duty / Social / Forage. SoftBrain preset `npcLab`.

## Context channels

| Channel | Formula |
|---------|---------|
| `hpFrac` | health / maxHealth |
| `fleeThreshold` | effective flee HP fraction (default 0.25) |
| `focusDist` | distance to `selectFocus` target |
| `focusKind` | `player` \| `npc` \| … |
| `detectionRange` | npc.detectionRange |
| `strikeReach` | fists reach or attackRange |
| `inDetect` | focusDist &lt; detectionRange |
| `inStrike` | focusDist ≤ strikeReach × 1.05 |
| `outOfStrike` | focusDist &gt; strikeReach × 1.12 |
| `aware` | lab: `inDetect` (no LOS required for sparring) |

## SoftBrain `npcLab`

```
wSafety: 1.2
wAggression: 1.05
wWander: 0.45
noiseAmp: 0.04
```

## Raw motives

1. **safety** = 1 if `hpFrac ≤ fleeThreshold` and `inDetect`, else 0  
2. **aggression** = 1 if `aware` / `inDetect`, else 0  
3. **wander** = 0.3 baseline  

## Intention pick

1. safety ≥ 0.5 → `FleeThreat`  
2. aggression ≥ 0.5 → `EngageThreat`  
3. else → `Wander`

## Intention → FSM compat state + loco

| Intention | `npc.state` | loco |
|-----------|-----------|------|
| `FleeThreat` | `fleeing` | flee |
| `EngageThreat` (far) | `chasing` | chase |
| `EngageThreat` (in strike band) | `attacking` | attack |
| `Wander` | `wandering` | wander |

## Action runners (`actions-npc.js`)

| Intention | Behavior |
|-----------|----------|
| `FleeThreat` | face away from focus, forward |
| `EngageThreat` | chase with `smartAvoidance` / turnTowards; in fists range guard-or-strike (legacy lab fists rules) |
| `Wander` | SoftBrain steer yaw + forward |

Wired only when `npc.labEnemy` and `FPSAI.profiles.npcLab` loaded (lab phase).

---

# Motive Bible — npc.hostile (v0)

Playground / lone hostiles: **not** `labEnemy`, **not** hive tentacle.  
Motives: **Safety**, **Aggression**, **Curiosity**, **Wander**. SoftBrain preset `npcHostile`.

## Eligibility

```
isHostile && !labEnemy && !npcIsHiveTentacle(npc)
```

Hive tentacles use `npc.hive` (Duty + FactionBrain); slim legacy fallback only if the profile misses a frame.

## Context channels

| Channel | Formula |
|---------|---------|
| `hpFrac` / `fleeThreshold` | same as npc.lab |
| `focusDist` / `focusKind` | from `selectFocus` |
| `aware` | `sense.aware` (cone+LOS+noise) for player; structures always “aware” if focused |
| `hasLastKnown` | lastKnownPlayerPos && lastKnownT &gt; 0 |
| `strikeReach` / `inStrike` / `outOfStrike` | melee/fists bands |
| `baseFocus` | focusKind is `base` or `anchor` |
| `enemyPlayer` | player focus and `npcTreatsPlayerAsEnemy` |

## SoftBrain `npcHostile`

```
wSafety: 1.25
wAggression: 1.1
wCuriosity: 0.9
wWander: 0.5
wRaid: 1.05
raidRange: 26
raidPlayerSlack: 8
raidScoreMin: 0.45
noiseAmp: 0.05
```

### SoftBrain baseHunt

`tickBaseHunt(npc, { playerDist })` (core SoftBrain; also called from `npc.hostile` decide tick and neural-phase `updateEnemyBrains`):

1. Skip labEnemy / hive tentacles  
2. Nearest living workbench or enemy faction anchor within `raidRange`  
3. Require `wbDist < playerDist + raidPlayerSlack`  
4. Score = clamp01(proximity × wRaid + noise); set `npc.baseHunt` if ≥ `raidScoreMin`  
5. Clear if player is clearly closer (`playerDist + 4 < wbDist`) or target dead  

`selectFocus` still prioritizes `baseHunt` → EngageThreat via aggression / baseFocus.

## Raw motives

1. **safety** = wounded && (aware \|\| inDetect)  
2. **aggression** = enemyPlayer aware \|\| baseFocus \|\| (npc focus in detect)  
3. **curiosity** = hasLastKnown && !aware  
4. **wander** = 0.3  

## Intention pick

1. safety ≥ 0.5 → `FleeThreat`  
2. aggression ≥ 0.5 → `EngageThreat`  
3. curiosity ≥ 0.5 → `Investigate`  
4. else → `Wander`

## Actions

| Intention | Behavior |
|-----------|----------|
| `FleeThreat` | away from focus |
| `EngageThreat` | chase/attack; break blocks; ranged on move; fists if enabled; pack chase aim |
| `Investigate` | moveTo lastKnown → look → clear (legacy search) |
| `Wander` | SoftBrain steer + avoidance + tryBreakBlockAhead |

Presence / WorkMime: deferred for lone hostiles. Hive Duty: see **npc.hive** below.

---

# Motive Bible — npc.hive (v0)

Hive tentacles (`factionAnchorId`). **FactionBrain remains authority** (orders, hunt auth, mood).  
Profile scores **Duty** from the current order and runs intentions; never invents jobs.

## Eligibility

```
npcIsHiveTentacle(npc)  // factionAnchorId != null
```

## Authority (unchanged)

- Tentacle reports `enemySeen` → brain may `hiveAssignHunt` for **that** npc  
- `hiveTentacleMayFight` = order.type === `hunt` (and not wounded-home)  
- Civil roles from `brainRequestOrder` / hard kit  
- Panic flee away-from-player is **forbidden**; safety → `ReturnHome`

## Motives

| Id | Drivers |
|----|---------|
| `safety` | wounded-home threshold |
| `aggression` | mayFight && threat in engage band |
| `duty` | active civil/hunt order from brain |
| `wander` | low baseline (idle sticker only) |

SoftBrain `npcHive`: `wSafety 1.3`, `wAggression 1.05`, `wDuty 1.15`, `wWander 0.25`, `noiseAmp 0.03`

## Intention pick

1. safety ≥ 0.5 → `ReturnHome`  
2. aggression ≥ 0.5 → `EngageThreat`  
3. duty ≥ 0.5 → map `order.type`:  
   `guard`→`GuardPost`, `patrol`→`Patrol`, `rest`→`Rest`, `work`→`Work`,  
   `returnHome`→`ReturnHome`, `hunt`→`HuntApproach`  
4. else → `Wander` (request order)

## Actions

| Intention | Implementation |
|-----------|----------------|
| `ReturnHome` | `hiveForceReturnHomeWounded` / `hiveForceReturnHomeLeash` / tick order |
| `EngageThreat` | chase/attack (reuse hostile engage); no panic flee |
| `HuntApproach` | `tickNpcHiveOrder` hunt walk, then Engage when close |
| `GuardPost` / `Patrol` / `Work` / `Rest` | `tickNpcHiveOrder` + rest presence |
| `Wander` | `brainWhatNow` then soft hold |

Loaded in **campaign** phase after `faction-hive.js`.

---

# Motive Bible — npc.civilian (v1)

Allied / non-hostile townies. **No combat motives.** Social / Curiosity (map POIs) / Rest / Work (mime) / Wander.

## Who counts as civilian

```
!labEnemy && !hiveTentacle && (
  isHostile === false
  OR !npcTreatsPlayerAsEnemy(npc)   // same faction / ally — e.g. capital friends
)
```

Hive tentacles stay on `npc.hive` (Rest/Work via Duty). Enemy hostiles stay on `npc.hostile`.  
**Flock v0:** only civilians browse market POIs (hostiles/hive out).

## Motives

| Id | Drivers |
|----|---------|
| `social` | player within talk/look range × socialBias |
| `curiosity` | nearest/hot market POI × curiosityBias; hot POI flock bonus |
| `rest` | sitBias pulse when alone-ish or after idle |
| `work` | WorkMime available (cooldown clear, resource near) |
| `wander` | baseline |

SoftBrain `npcCivilian`: `wSocial 1.1`, `wRest 1.0`, `wWork 0.85`, `wCuriosity 0.95`, `wWander 0.55`, `noiseAmp 0.04`

## Map symbols (`FPSAI.pois`)

- Plaza kinds: `market` | `sign` | `door` (`PLAZA_KINDS`).
- Register: market on `placeMarketBuilding`; sign on hub `placeProp`/`attachPropMesh` (not `hablar`); door on `placeFactionHouse`.
- Anchors: interactAnchor / doorAnchor / sign front offset.
- Heat: first browser `addHeat` → POI hot ~28s → others prefer same id (flock).
- One intention `BrowsePoi` for all kinds (look duration: sign ≥ door ≥ market).
- Rule: **Curiosity picks destination; threatNear aborts Browse** (no combat).

## Intention pick

1. `threatNear` → `Wander` (abort browse)  
2. social ≥ 0.5 + wave/talk close → `Emote`  
3. curiosity ≥ 0.5 + poiId → `BrowsePoi`  
4. work ≥ 0.5 → `Work` (WorkMime)  
5. rest ≥ 0.5 → `Sit` / hold  
6. else → `Wander`

## Actions

| Intention | API |
|-----------|-----|
| `BrowsePoi` | `moveTo` plaza POI → look (kind-tuned) → `pois.addHeat` → cooldown |
| `Emote` / `Sit` | `updateNpcPresence` |
| `Work` | `maybeStartNpcWorkMime` + `tickNpcWorkMime` |
| `Wander` | SoftBrain steer + light presence gaze |

Helper: `makeNpcCivilian(npc)` sets `isHostile=false`, unarmed kit, default `curiosityBias`.  
Flavors: slim high curiosity, tank low. `spawnRobot({ civilian: true })` applies civilian.  
Capital hub: `quadrant-host` → `FPSAI.capital.onHubPlaced` spawns 2–3 same-band townies (no `factionAnchorId`); hive tentacles stay on Duty.

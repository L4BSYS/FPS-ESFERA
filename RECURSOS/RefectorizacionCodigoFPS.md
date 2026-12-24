# Plan: carga modular del FPS (sin perder funciones)

> **Estado 2026-12-23: COMPLETO** (pasos 0–6 del plan). No incluye partir `character` / `online` (post-plan).

## Hecho

0. **Grasa:** orphans → `RECURSOS/TOOLS/fps-orphans/`; look tools → `RECURSOS/TOOLS/fps-look/`.
1. **Manifiesto + loader:** `js/boot/manifest.js` + `js/boot/loader.js`.
2. **Boot explícito:** `fpsBoot()` / `FPS.boot`; loader: `core` → `fpsBoot` → fases URL → `fpsAutoStartSolo`.
3. **Carpetas (`git mv`):** `config/`, `assets/`, `engine/`, `world/`, `ui/`, `levels/` (+ `templates/`), `persist/`, `online/`, `modes/`, `host/`, `boot/`.
4. **Lazy fases:** `campaign`, `playground`, `lab`, `online`, `neural`, `map`, `quadrant` bajo demanda (`FPS.load` / `ensureForLevel` / menú Online / tecla M / `?quadrant=`).
5. **Firebase único:** `public/js/lagrietaFirebase.js` (sitio + FPS). **dat.gui** solo con `?debug=1`.
6. **Templates:** `levels/templates/{campaign,playground,combat-lab}.js` + `online/online-config.js` + `persist/cloud.js`.

## Criterio de éxito (verificado headless)

| Escenario | core | campaign | online | neural | playground | lab | map | quadrant |
|-----------|------|----------|--------|--------|------------|-----|-----|----------|
| Menú `?devAuth=1` | ok | ok | — | — | — | — | — | — |
| `?quadrant=` capital | ok | ok | — | (al jugar) | — | — | ok | ok |

Flags DOM: `data-fps-loader`, `data-fps-boot`, `data-fps-phase-*`, `data-fps-body`.

## Arranque actual

```text
index.html
  vendors (Three, Firebase*) + lagrietaFirebase.js
  flag ?quadrant  + factions + devAuth + worldMap + FirebaseUI + authService
  boot/manifest.js → boot/loader.js
    FPS.start():
      load(core) → fpsBoot() → ensureStartup(campaign [+map+quadrant si URL])
      → fpsAutoStartSolo()
```

`playLevel(id)` → `FPS.ensureForLevel(id)` → `loadLevel`.  
Menú **Con amigos** → `FPS.ensureOnline()`.  
Tecla **M** → `FPS.ensureMap()`.

## Oleada online (2026-12-23)

`online/online.js` partido en:

- `online-core.js` — sala, bus, lobby, UI, tick
- `online-build.js` — bloques / mesas / ACK
- `online-combat.js` — mobs / puppets (PR5)
- `online-loot.js` — loot / harvest / drop (PR6)
- `online-world.js` — craft / chests / doors (PR7–8)

## Oleada character (2026-12-23)

`engine/character.js` partido en:

- `character-base.js` — helpers + `class Character`
- `player.js` — `class Player`
- `npc.js` — `class NPC`

## Fuera de este plan (después)

- Partir Player en movement / combat / inventory (si hace falta).
- Bundler ESM / Webpack.
- Sitio hub / intro / esfera-static.

## Smoke local

```text
http://localhost:8765/?devAuth=1          → JUGAR
http://localhost:8765/games/FPS/?devAuth=1
?debug=1 → carga dat.gui
```

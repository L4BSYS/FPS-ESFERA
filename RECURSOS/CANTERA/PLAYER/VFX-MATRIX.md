# Matriz VFX combate — decisión final

Base: **Gemini** · Extras: **Deepseek** (`vfx_pickup_soft` + PointLight prestada).

## Evento → VFX

| # | Evento en el juego | VFX | Notas de port |
|---|--------------------|-----|----------------|
| 1 | Puño / melee hit a personaje (carne) | `vfx_hit_flesh` | Reemplaza sangre/esfera genérica en hit melee |
| 2 | Bala hit a personaje (carne) | `vfx_hit_flesh` | Mismo recipe; opcional +1 gota si headshot |
| 3 | Hit a NPC robot / mech | `vfx_hit_robot` | **No sangre**; chips + micro-arc cian muted |
| 4 | Bala/melee hit a bloque / pared | `vfx_hit_hard` | Astillas + polvo; tint wood/stone/metal |
| 5 | Bala/melee hit metal (bloque o arma) | `vfx_hit_hard` + `vfx_hit_spark` | Spark con **PointLight prestada** (Deepseek) |
| 6 | Harvest tool → wood / stone | `vfx_hit_hard` | Sustituye `createHarvestEffect` amarillo |
| 7 | Harvest tool → metal | `vfx_hit_hard` + `vfx_hit_spark` | |
| 8 | Player dispara (muzzle) | `vfx_muzzle_puff` | Además de la PointLight muzzle actual (se puede suavizar) |
| 9 | NPC muere (post-crumple) | `vfx_death_puff` → (+~350 ms) `vfx_death_residual` | Sustituye `createDeathEffect` firework |
| 10 | Pickup / collectible | `vfx_pickup_soft` | Sustituye spark amarillo en pickup |
| 11 | Collectible “fx genérico” viejo | — | Dejar de llamar `createHarvestEffect` para todo |

## Qué **no** entra en v1 de port

| Idea | Motivo |
|------|--------|
| Decals permanentes / charcos | Scope / cleanup |
| Screen shake por VFX | Ya hay recoil/camera; no sumar |
| PNG/atlas de humo | Procedural only |
| Crear/destruir PointLight por cada spark | Usar luz prestada reutilizable |
| Sustituir audio | Los SFX actuales se quedan; solo visual |

## Helpers a crear en FPS (nombres tentativos)

```text
playVfxHitFlesh(point, normal?)
playVfxHitRobot(point, normal?)
playVfxHitHard(point, materialTint?)   // wood|stone|metal
playVfxHitSpark(point)                 // borrowed light
playVfxMuzzlePuff(point, forward?)
playVfxDeathPuff(point)                // then schedule residual
playVfxDeathResidual(point)
playVfxPickupSoft(point)
```

Luego:
- `createHarvestEffect` → delega a `playVfxHitHard` (o se depreca)
- `createDeathEffect` → `playVfxDeathPuff` + residual
- `createBloodEffect` → `playVfxHitFlesh` (o robot si aplica)
- pickup paths → `playVfxPickupSoft`

## Orden de implementación sugerido

1. Hit flesh + hit hard (mata lo más feo del día a día)
2. Death puff + residual
3. Spark + muzzle
4. Hit robot + pickup soft

## Port status (2026-11-19)

- Module: `FPS/js/31-combat-vfx.js`
- Wired: harvest, impact, block hit, blood→flesh, NPC hit→robot, death, muzzle, pickup soft
- Cache: character/entities/build/loop `?v=23`, combat-vfx `?v=1`

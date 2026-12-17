# Contrato de presentación LOOK (GEMINI → FPS)

**Estado:** cerrado 2026-12-16 (aprobado en sesión).  
**Fuente sketch:** `Props 2D GEMINI.html` (~32 parejas).  
**Runtime:** `public/games/FPS/js/00-look.js` (+ IDENTITY / COLOR).  
**Siguiente:** plan de reemplazo prop-a-prop (matriz / oleadas) — aún no código de port masivo.

## Premisa

| Surface | Decisión |
|---------|----------|
| Mundo | Híbrido por distancia: cerca 2.5D/cajas tex pixel; lejos billboard/cross |
| Mano / viewmodel | 3D toyscale + textura pixel (Minecraft-ish), mismos grids |
| HUD / mochila / hotbar | Icono 2D del mismo grid (`iconFromLook`) |
| LOD | Global ~22 m (rango 18–25); override `LOOK[id].lodFar` |

Un prop = un `LOOK[id]`. Surfaces derivadas. Colisión = AABB (visible + opacity 0).

## Modes

- `billboard2d` → mundo lejos  
- `cross2d` → árboles / decor en X  
- `layers25d` → mundo cerca (tools, pickups, nodos chicos)  
- `*Prop` / `structBox` / `pixelHouse` → placeables/estructuras **sin** swap a billboard  

Palette sketch → tokens COLOR + fallback hex.

## Surfaces (resumen)

1. Mundo cerca — layers/cajas tex  
2. Mundo lejos — billboard/cross si `lod !== false`  
3. Pickup suelo — = mundo cerca  
4. Mano 1P — 3D + tex pixel  
5. Holster / NPC held — familia mano  
6. HUD — iconFromLook (fallback glyph IDENTITY)  
7. Creator ghost — near ghost  
8. Estructuras / mesa/cofre/dispenser — siempre near-3D  
9. Cartel/tótem/dialog hub — builders actuales hasta oleada  
10. Mapa/site — fuera de LOOK mesh  
11. Net — id + LOOK local; LOD por cámara  
12. VFX/SFX — attach, no reemplazan mesh  

**Fuera:** gov_building/MUNICIPIOS, cuerpos, fauna, cielo, CRT, port del HTML galería.

## Inventario GEMINI (referencia)

Z1 tools/pickups ×13 · Z2 nodos/naturaleza ×6 · Z3 base/decor ×7 · Z4 estructuras ×6.

## Progreso implementación (2026-12-16/17)

- [x] Contrato surfaces  
- [x] Matriz de reemplazo (plan sesión)  
- [x] Infra: `layers25d`, `meshNear/Far/Hand`, `iconFromLook`, LOD ~22 m, catálogo `00-look-catalog.js` (32 ids GEMINI)  
- [x] Holdables `createModel` → LOOK (fallback primitives)  
- [x] Nodos mineables → `meshNearFromLook(node:*)`  
- [ ] Placeables *Prop (mesa/cofre/…) builders datos-driven  
- [ ] Estructuras stairs/door/house reskin  
- [ ] Smoke visual capital/playground + cache bump continuo  

## Regenerar catálogo

`node public/games/FPS/js/_gen-look-catalog.js` (desde raw JSON extraído del HTML GEMINI).

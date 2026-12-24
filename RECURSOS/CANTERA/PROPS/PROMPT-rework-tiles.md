# Prompt rework — tiles / pisos (DeepSeek)

**Archivo a adjuntar:** `CANTERA/PROPS/tiles - deepseek.html` (galería 15 pisos Canvas2D).  
**Salida esperada:** HTML nuevo (p.ej. `tiles-v2-look.html`) **listo para portar** a La Grieta FPS.  
**No editar** `sketch-fps-base-NOTOCAR.html`.

---

## Qué es hoy (para no tirar lo bueno)

- Catálogo `CATALOG` con **15** ids `floor:*`.
- Cada entrada: `nameES`, `tileM`, `seamless`, `footstepSurface`, `res`, `gen(ctx, res)`.
- Helpers: `mulberry32`, `genTile` (px/rect/fill/pick/ri).
- Runtime galería: planos 2×2 m, `CanvasTexture` + **NearestFilter**, sin mipmaps, wrap repeat, tecla **R** = test seamless 2×2.
- Footsteps propuestos: `dirt` | `wood` | `stone` | `metal` | **`mud`** | **`asphalt`** (los dos últimos aún no existen en el FPS).
- Estética actual: hex sueltos en `gen` — **pre–COLOR** (no hay `tokens` / `palette` / `proposed[]`).

### Inventario actual (conservar ids)

| id | nameES | footstep | tileM | seamless |
|----|--------|----------|-------|----------|
| floor:dirt | Tierra | dirt | 2 | sí |
| floor:grass | Pasto | dirt | 2 | sí |
| floor:dry_grass | Pasto seco | dirt | 2 | sí |
| floor:mud | Barro | mud | 2 | sí |
| floor:gravel | Ripio | dirt | 2 | sí |
| floor:asphalt | Asfalto | asphalt | 2 | sí |
| floor:cement | Cemento | stone | 2 | sí |
| floor:plaza_tile | Baldosa de plaza | stone | 2 | sí |
| floor:sidewalk | Vereda | stone | 2 | sí |
| floor:wood_plank | Tablón | wood | 2 | sí |
| floor:stone_tile | Losa de piedra | stone | 2 | sí |
| floor:metal_grate | Rejilla metálica | metal | 1 | sí |
| floor:rubble | Escombro | stone | 2 | sí |
| floor:sand | Arena | dirt | 2 | sí |
| floor:water_edge | Borde de agua | dirt | 1 | no (parcial) |

---

## PROMPT PARA DEEPSEEK / CLAUDE (copiar y pegar)

```text
REWORK — tiles - deepseek.html → destino estético + contrato de porte La Grieta
==============================================================================

Te adjunto `tiles - deepseek.html` (galería de pisos procedurales Canvas2D, 15 floor:*).
Rehacé el archivo completo (nueva versión v2). No me des un diff: HTML jugable file://.

PURPOSE
-------
Catálogo visual de TEXTURAS DE PISO para La Grieta FPS: open world, capital/plaza municipal,
bloques/build y bordes. Showroom betatest: volar, mirar, R = test seamless. Sin props 3D nuevos.

CONSERVAR (no romper porteo)
----------------------------
- Los 15 ids `floor:*` de la tabla (mismas keys). Podés FUSIONAR visualmente 2 entradas
  solo si documentás alias; no inventes una docena de ids nuevos.
- Shape por entrada:
    id, nameES, tileM, seamless, footstepSurface, res, gen(ctx, res)
  + NUEVO obligatorio:
    tokens: string[]          // COLOR bible (nombres)
    baseToken: string         // token dominante (fill)
    roughness / metalness     // números sugeridos para MeshStandardMaterial
    use: 'world'|'capital'|'build'|'edge'
    portNotes: string         // 1–2 líneas
- Helpers `mulberry32` + `genTile` (o equivalente) — PRNG determinista por seed fija por id.
- `buildTexture(def)` → CanvasTexture: NearestFilter, generateMipmaps=false, RepeatWrapping.
- Galería: planos etiquetados + tecla R (repeat 1× ↔ 2×) para validar seamless.
- Comentario PURPOSE / título actualizados a v2.

DESTINO ESTÉTICO (obligatorio)
------------------------------
Norte visual La Grieta 2026-12:
- Híbrido DOOM/Minecraft toyscale · procedural honest · sátira argentina (calle, trámite, grieta).
- NO foto, NO PBR Substance, NO asset store, NO normal maps obligatorios.
- Lectura a 1 m y a 20 m: el tile tiene que “decir” tierra/plaza/asfalto sin zoom de textura AAA.
- Capital/plaza: baldosa/cemento/vereda/asfalto con vibe municipio argentino gastado
  (no mármol europeo, no azulejo shopping).
- Open world: pasto seco, tierra, ripio, escombro, barro — grieta / conurbano, no forest fantasy.
- water_edge: borde simbólico (franja), NO agua jugable ni shaders de olas.

COLORES — tokens (no hex sueltos como verdad)
---------------------------------------------
Reescribí cada `gen` para pintar desde una mini-palette resuelta por token:

  function hexOf(token, fallbackCss) { /* tabla local en el sketch */ }

Tokens EXISTENTES a reusar (prioridad):
  ground, flora-leaf, res-wood, res-stone, res-metal,
  wood-prop, wood-haft, metal-prop, struct-neutral,
  paper-cream, paper-white, paper-sign, ammo-box, accent-red, claim-amber

Tokens NUEVOS solo si hace falta (máx ~6). Documentá en un bloque COLOR_FLOOR al tope:
  floor-dirt, floor-dry-grass, floor-mud, floor-asphalt, floor-plaza, floor-sand
  → { hex, css, roughness, metalness, role:'world' }

Mapeo sugerido (ajustá si mejora lectura; no renombres los floor:* ids):
  floor:dirt       → floor-dirt / res-wood
  floor:grass      → ground / flora-leaf
  floor:dry_grass  → floor-dry-grass / ground
  floor:mud        → floor-mud / wood-prop
  floor:gravel     → res-stone / struct-neutral
  floor:asphalt    → floor-asphalt / ammo-box
  floor:cement     → struct-neutral / paper-sign
  floor:plaza_tile → floor-plaza / paper-cream / struct-neutral
  floor:sidewalk   → struct-neutral / paper-sign
  floor:wood_plank → wood-prop / wood-haft / res-wood
  floor:stone_tile → res-stone / struct-neutral
  floor:metal_grate→ metal-prop / res-metal
  floor:rubble     → res-stone / accent-red (toques) / wood-prop
  floor:sand       → floor-sand / paper-sign
  floor:water_edge → flora-leaf / metal-prop (agua simbólica) / ground

FOOTSTEPS
---------
Conservá footstepSurface. El FPS hoy tiene: dirt | wood | stone | metal.
- Preferí mapear mud → dirt (o documentá mud como extensión + fallback dirt).
- Preferí mapear asphalt → stone (o extensión + fallback stone).
- Si dejás mud/asphalt como keys nuevas, listá en proposed[]:
    footstepAlias: { mud: 'dirt', asphalt: 'stone' }

ALINEACIÓN CON EL ENGINE (porteo)
---------------------------------
Target: public/games/FPS/ (plano y-up). GroundTerrain hoy = color token `ground` plano.
Contrato de porte (documentá en proposed[] y comentario):

  textureFromFloor(id) → CanvasTexture (cache por id|res|seed)
  materialFromFloor(id) → MeshStandardMaterial map=tex, roughness/metalness del def
    (NUNCA mutar shared; clone si se tintea en runtime)
  userData.floorId
  userData.footstepSurface

Oleada de porte sugerida (anotá en el HTML):
  1) floor:grass (= ground actual), floor:dirt, floor:plaza_tile, floor:asphalt
  2) floor:cement, floor:sidewalk, floor:dry_grass, floor:gravel
  3) floor:wood_plank, floor:stone_tile, floor:metal_grate, floor:rubble
  4) floor:mud, floor:sand, floor:water_edge

FPS_SKETCH.proposed[] (o FLOOR_PROPOSED[]):
  un objeto por floor:* con fields de porte + tokens + portNotes.
  kind: 'floorTile'

CALIDAD / FIXES
---------------
- Seamless real en los que digan seamless:true (R no debe mostrar costura fuerte).
- water_edge puede ser seamless:false; documentá eje (solo X / solo Z).
- Seeds fijas por id (reproducible).
- res default 32; si subís a 64 en plaza/asfalto, justificá en portNotes.
- Sin dependencias npm; Three r128 CDN OK como ahora.
- Mutar materiales compartidos = prohibido.

AHORRAR TOKENS — NO HACER
-------------------------
- No editar sketch-fps-base-NOTOCAR.html.
- No HUD inventario, craft, disparo, net, Firebase, ES modules.
- No municipio 3D, no props LOOK, no NPCs, no heightmap, no streaming de chunks.
- No PNG/JPG externos ni texturas descargadas.
- No renombrar los 15 floor:* salvo alias documentado.
- No gastes líneas en UI nueva; galería mínima alcanza.

ENTREGA
-------
1) HTML completo v2 (título / PURPOSE / changelog 3–6 bullets vs v1).
2) CATALOG con tokens + roughness/metalness + use + portNotes por id.
3) COLOR_FLOOR (solo tokens nuevos) + footstepAlias si aplica.
4) proposed[] / FLOOR_PROPOSED[] listo para portar.
5) Nada más.
```

---

## Checklist tuyo al recibir el v2

- [ ] Siguen los 15 `floor:*` (o aliases documentados)  
- [ ] Cada `gen` pinta vía tokens (hex solo fallback de token)  
- [ ] Seamless OK con R en dirt/grass/plaza/asphalt/cement  
- [ ] `proposed[]` con `kind:'floorTile'`, tokens, footstep, roughness  
- [ ] footstepAlias mud/asphalt → dirt/stone (o keys nuevas justificadas)  
- [ ] Sin PNG externos / sin PBR  

## Porteo después (nosotros)

- API tentativa: `js/00-floors.js` o extensión de `00-look.js` / factory (`textureFromFloor` / `materialFromFloor`).  
- Enchufe 1: `GroundTerrain` default → `floor:grass` o seguir token `ground` + map.  
- Enchufe 2: parches capital (plaza delante del municipio) → `floor:plaza_tile` / `floor:cement`.  
- `footstepSurface()` en character: leer `userData.footstepSurface` del hit.  
- IDENTITY: ids `floor:*` opcionales en catálogo (no bloquean porte de textura).

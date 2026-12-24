# Contexto — contrato visual para props urbanos (pre-rework)

**Para qué sirve este doc:** antes de rehacer mercado / props de capital, alinear sketches al contrato ya cerrado del FPS, de modo que el siguiente paso sea **solo porteo** (ids, footprint, anchors → `placeLookProp` / builders), no reinventar look.

**Estado del contrato LOOK:** cerrado 2026-12-16 (`CONTRATO-look-presentacion.md`).  
**Fuentes canónicas (leer en este orden):**

| Prioridad | Archivo | Rol |
|-----------|---------|-----|
| 1 | `RECURSOS/CANTERA/PROPS/CONTRATO-look-presentacion.md` | Surfaces, modes, LOD, qué entra/sale de LOOK |
| 2 | `RECURSOS/CANTERA/PROPS/Props 2D GEMINI.html` | Sketch fuente (~32 parejas); grids + palette |
| 3 | `public/games/FPS/js/config/identity.js` | `IDENTITY` + **`COLOR` tokens** + `materialFromToken` |
| 4 | `public/games/FPS/js/assets/look.js` (+ `look-catalog.js`, `look-gov.js`) | Runtime: mesh/icon/LOD desde LOOK[id] |
| 5 | `RECURSOS/TOOLS/fps-look/` | Raw/map GEMINI → regenerar catálogo |
| 6 | `RECURSOS/CANTERA/PROPS/CONTRATO-gov-capitales.md` + `PROMPT-rework-municipios.md` | Gov / capital (familia aparte; ya parcialmente portado) |
| 7 | `public/GAME-INTENT.md` §5.4 | Producto: capital = plaza hub + director de props por facción |
| 8 | `public/GAME-STATUS.md` | Qué está cableado (diálogo, lore, wallet) vs pendiente |

---

## 1. Cómo dibuja el juego un prop hoy

Tres capas (no mezclar roles):

```
IDENTITY[id]     → qué es (nombre, clase, glyph, colorToken)
COLOR[token]     → paleta única del mundo/UI (hex + roughness/metalness)
LOOK[id]         → cómo se dibuja (mode, palette→tokens, grid/layers, size, collide)
```

**Builders de alto nivel** (siguen siendo el camino “oficial” de colocación):

| API | Uso |
|-----|-----|
| `placeTotem(lines, x, z, opts)` | Prefiere `meshWorldFromLook('totem')`; cara/texto dinámico; tint por facción/rol |
| `placeCartel(lines, opts)` | Poste: LOOK `cartel` + textura de texto; pared: caja + `paper-sign` |
| `placeLookProp(id, x, z, opts)` | Prop estático desde LOOK (ej. `decor:tree`) |
| `meshNearFromLook` / `meshWorldFromLook` / `meshHandFromLook` / `iconFromLook` | Surfaces derivadas del mismo id |
| `materialFromToken(token)` | Única puerta de materiales; **no** inventar hex sueltos en runtime |
| `createGovBuilding` / `placeGovBuilding*` | Familia **fuera** del catálogo GEMINI genérico (contrato gov aparte) |

Ejemplo real: `placeTotem` intenta LOOK `totem`; si falla, cae a cajas + tokens. `placeCartel` estilo `poste` monta LOOK `cartel` y pega la cara de texto.

**Norte estético (producto):** híbrido DOOM/Minecraft — toyscale, siluetas claras, procedural honest, sátira burocrática argentina. Lectura a distancia > detalle archviz. Sin PNG externos; CanvasTexture / grids pixel nearest OK.

---

## 2. Contrato LOOK (cerrado) — resumen operativo

De `CONTRATO-look-presentacion.md`:

| Surface | Decisión |
|---------|----------|
| Mundo cerca | `layers25d` / cajas tex pixel |
| Mundo lejos | `billboard2d` o `cross2d` (árboles); LOD global ~22 m |
| Mano / viewmodel | 3D toyscale + misma tex/grid |
| HUD / mochila | `iconFromLook` (mismo grid) |
| Estructuras / mesa / cofre | Near-3D, sin swap billboard (`*Prop` / `structBox`) |
| Cartel / tótem / dialog hub | Builders actuales + LOOK skin donde ya hay id |

**Un prop = un `LOOK[id]`.** Colisión = AABB (mesh visible + collider opacity 0).

**Modes útiles para props urbanos:**

- `layers25d` — stalls, puestos, props de plaza cerca
- `billboard2d` — far LOD
- `cross2d` — vegetación / verticales en X
- `*Prop` / cajas estructurales — placeables sin billboard

**Palette:** en sketch GEMINI aparecen hex (`#7a4e2d`…); en runtime deben mapear a **tokens COLOR** + `fallback` hex (ver `decor:tree` en `look.js`).

**Fuera de LOOK mesh (no rehacer como GEMINI genérico):** cuerpos player/NPC, fauna neural, cielo/CRT, showroom HTML, **gov_building** (familia MUNICIPIOS).

---

## 3. Paleta COLOR (tokens que el rework debe usar)

Subset frecuente para plaza / mercado / cartelería (definición en `identity.js`):

| Token | Uso típico |
|-------|------------|
| `wood-prop` / `wood-haft` / `res-wood` | Madera puestos, postes, mesas |
| `metal-prop` / `metal-tool` / `res-metal` | Hierro, chapas, herramientas |
| `res-stone` / `struct-neutral` | Piedra / hormigón / neutro |
| `paper-sign` / `paper-cream` / `paper-white` | Carteles, toldos claros, mármol light |
| `claim-amber` / `gold-key` / `rg-amber` | Acentos oro / claim |
| `accent-red` / `faction-*-world` | Acento / bando (bandera, toldo facción) |
| `floor-plaza` / `floor-asphalt` / `floor-dirt` | Piso urbano vs yermo |
| `ammo-box` / `gear-bag` / `food` | Cajas / mercadería |

Regla: en sketch nuevo documentar `paletteTokens: { awnA: 'accent-red', … }` y hex solo como fallback. Mutar materiales compartidos = prohibido (clone / mat propio).

---

## 4. Pipeline GEMINI → runtime (ya existe)

```
Props 2D GEMINI.html
  → RECURSOS/TOOLS/fps-look/look-gemini-raw.json
  → look-gemini-map.json  (32 ids)
  → node RECURSOS/TOOLS/fps-look/_gen-look-catalog.js
  → public/games/FPS/js/assets/look-catalog.js  (merge en LOOK)
```

Mapa actual (ejemplos): `pixel_tree`→`decor:tree`, `cartel`→`cartel`, `totem`→`totem`, `workbench`→`workbench`, …  
**No hay id de mercado/stall en el catálogo GEMINI de 32.** Mercado = prop **nuevo** a diseñar bajo el mismo contrato, luego agregar al catálogo / IDENTITY.

---

## 5. Qué hay en CANTERA/PROPS y su deuda vs contrato

| Archivo | Fecha approx | Alineación |
|---------|--------------|------------|
| `Props 2D GEMINI.html` | 2026-12-15 | **Fuente del contrato** LOOK |
| `CONTRATO-look-presentacion.md` | cerrado 16/12 | Norma |
| `MUNICIPIOS.html` + `CONTRATO-gov-capitales.md` | 16/12 | Gov; prompt rework ya pide tokens COLOR |
| `PROMPT-rework-municipios.md` / `PROMPT-rework-tiles.md` | — | Plantillas de rework |
| `sketch-mercado (2).html` | **15/12** (antes del cierre LOOK) | **Pre-contrato:** hex sueltos (`awnA: 0xb3172b`…), `FPS_SKETCH.proposed` tipo `market_stall_*`, primitiva box/cylinder, **sin** tokens COLOR / LOOK modes / iconFromLook |
| `sketch-huerta`, `sketch-chalin`, `sketch-factionbases-*`, `sketch_ARBOLES*`, `tiles - deepseek.html`, `OFICINA.html` | varios | Revisar uno a uno; asumir pre-COLOR salvo que digan tokens |

Conclusión para capital urbana: **mercado (y props de plaza) hay que rehacerlos** contra este contrato; el HTML viejo sirve de **layout / gameplay intent** (puestos, slots, interacción), no de look final.

---

## 6. Producto capital (por qué importan estos props)

De `GAME-INTENT` §5.4:

- Capital = **plaza hub** de facción (no empty room + cartel).
- Mismos **slots** / verbos; distinto skin / SFX / NPCs / props por bando (director).
- Lore en carteles + props; diálogo C (`38-dialog` / `ui/dialog.js`) es el motor de interacción (compra/venta = oleada posterior).
- Gov exterior ya en juego; interior oficina = frente 4 del roadmap capital.

PR1 reciente: capital sin nodos naturales ni fauna neural → suelo libre para props urbanos.

---

## 7. Checklist para un sketch “listo para portar” (mercado u otro)

Un HTML nuevo (ej. `sketch-mercado-vLOOK.html`) debería cumplir:

1. **Id estable** propuesto: p.ej. `urban:market_stall` / `market_stall_a|b|c` (documentar en `FPS_SKETCH.proposed[]`).
2. **Modes** explícitos: near `layers25d` (o `*Prop` si es placeable fijo); far `billboard2d` opcional; `lodFar` si distinto de ~22.
3. **Palette solo tokens COLOR** + fallback hex (misma forma que LOOK/`decor:tree`).
4. **Grid o layers** pixel (como GEMINI), no PBR / no assets externos.
5. **Footprint + collide** (`w,d,h` o `collideRadius`) y ancla de interacción si E abre diálogo (`userData.dialogProp` / slot hub).
6. **No** reinventar HUD, inventario, net, player body.
7. **Showroom** mínimo file:// (1–3 variantes facción o toldo) para betatest visual.
8. `portNotes`: mapear → `LOOK[id]` + `IDENTITY` + `placeLookProp` / slot en `placeCapitalHub` / plaza gov.

Plantilla de prompt: copiar estructura de `PROMPT-rework-municipios.md` cambiando PURPOSE a mercado/plaza y tokens toldo/mostrador/caja.

---

## 8. Qué NO hacer en el rework

- Portar `sketch-mercado (2).html` tal cual al FPS (paleta paralela).
- Nuevos hex globales fuera de `COLOR`.
- Tratar gov_building como otro id GEMINI genérico.
- Meter nodos/recursos naturales en capital (PR1 ya los saca).
- Cablear compra/venta o interior oficina en el mismo paso que el look (frentes 3–4 del roadmap).

---

## 9. Siguiente paso (lo da el usuario)

Con este contexto cerrado, el paso siguiente típico es:

1. Elegir el prop piloto (mercado / stall),  
2. Generar sketch HTML bajo el checklist §7,  
3. Extraer grids → catálogo LOOK + IDENTITY,  
4. Port mecánico a plaza capital (`placeCapitalHub` / layout gov).

**Esperar instrucción explícita** antes de regenerar assets o tocar runtime.

# Prompt + catálogo — LOOK props (sketch)

**Fecha:** 2026-12-16  
**Uso:** pegar a Claude/DeepSeek **junto con** una *copia* de `RECURSOS/sketch-fps-base-NOTOCAR.html` (no editar el NOTOCAR).  
**Objetivo:** galería / catálogo visual de props **desde cero** (estilo DOOM/Minecraft híbrido 2D · 2.5D · caja), listo para betatestear caminando.  
**Fuera:** HUD inventado, menús, craft, net, balance, cuerpos/NPC, VFX de combate, audio, tutorial flow, “Props 2D GEMINI” (no existe para este brief).

---

## Cómo usarlo

1. Copiá `sketch-fps-base-NOTOCAR.html` → p.ej. `CANTERA/sketch-props-look-catalog.html`.
2. Pegá el bloque **PROMPT PARA LA IA** (abajo) + este archivo o el inventario.
3. La IA escribe **solo** en esa copia (`FPS_SKETCH.proposed` + runtime mínimo de galería).
4. Vos abrís el HTML en el browser, caminás, mirás. Si gusta → porteamos a `00-look.js` / iconos / createModel.

---

## Inventario a modelar (IDs canónicos IDENTITY)

Solo **props / items / structs del mundo**. Un `id` = una silueta (y opcionalmente variantes de tint, no otro id).

### A — Holdables / tools / arma (prioridad alta)

| id | nameES | colorToken(s) | Nota visual |
|----|--------|---------------|-------------|
| pistol | Pistola | metal-gun, wood-haft | Arma corta toyscale |
| hammer | Martillo de obra | metal-tool, wood-haft | Cabeza + mango |
| axe | Hacha de leñador | metal-tool, wood-haft | |
| pickaxe | Pico minero | metal-tool, wood-haft | |
| torch | Antorcha | wood-haft, flame | Mango + llama legible |

*No modelar `hands` como prop.*

### B — Consumibles / ammo / llave / gear

| id | nameES | colorToken(s) | Nota |
|----|--------|---------------|------|
| food | Comida | food | Hamburguesa / comida chatarra absurda OK |
| toxin | Toxina | toxin, fauna | Frasco / vial |
| bandage | Venda | paper-white, accent-red | |
| pistolAmmo | Balas de pistola | ammo-box, gold-key | Caja + vainas |
| key_golden | Llave dorada | gold-key, claim-amber | Lectura “objetivo” |
| backpack1 | Mochila de lona | gear-bag | Base |
| backpack2 | Mochila reforzada | gear-bag | Misma silueta, tint/detalle + |
| backpack3 | Mochila de explorador | gear-bag | Idem |
| tutorial_bag | Mochila tutorial | gear-bag | Puede = backpack1 con marca |

### C — Recursos sueltos + nodos

| id | nameES | colorToken(s) | Nota |
|----|--------|---------------|------|
| wood | Madera | res-wood | Stack / leño |
| stone | Piedra | res-stone | |
| metal | Metal | res-metal | |
| branch | Rama | res-wood | Pickup chico |
| pebble | Piedra suelta | res-stone | |
| scrap | Chatarra | res-metal | |
| node:wood | Árbol / tocón | res-wood, flora-leaf | Mineable, distinto de decor |
| node:stone | Roca mineable | res-stone | |
| node:metal | Mineral | res-metal | |

### D — Base / placeables / structs / bloques

| id | nameES | colorToken(s) | Nota |
|----|--------|---------------|------|
| workbench | Mesa de trabajo | wood-prop, metal-prop, claim-amber | Claim vibe |
| chest | Cofre | wood-prop, metal-prop | |
| dispenser | Dispenser de munición | metal-prop, ok-green-world | |
| cartel | Cartel | wood-prop, paper-sign | Poste + cara (texto stub OK) |
| totem | Tótem | res-stone, wood-prop, ok-green-world | Baliza |
| struct:stairs | Escalera | wood-prop / res-wood | |
| struct:door | Puerta | wood-prop, gold-key | |
| struct:platform | Plataforma | struct-neutral | |
| struct:cube | Cubo | struct-neutral | |
| struct:wall | Muro | struct-neutral | |
| block:wood | Bloque madera | res-wood | Cubo textura/pixel |
| block:stone | Bloque piedra | res-stone | |
| block:metal | Bloque metal | res-metal | |

`bench_chest` / `bench_dispenser`: **no** siluetas nuevas; reusar chest/dispenser (anotar en proposed).

### E — Decor

| id | nameES | colorToken(s) | Nota |
|----|--------|---------------|------|
| decor:tree | Árbol (decor) | res-wood, flora-leaf | **Rediseñar de cero**; ignorar cualquier árbol previo |

### Fuera de este sketch (no gastar tokens)

- `hands`, `enemy:spawn`, `erase:erase`
- Bandos / facciones / zonas (`zone:*`, `claim_ring`, `bando:*`, `faction:*`)
- `paper:dni`, `fauna:neural`
- Player body, NPC, robots, VFX disparo, SFX, menú, inventario UI, craft
- Firebase / online / ES modules
- Recrear “Props 2D GEMINI” o copiar sus grids

---

## Tokens COLOR (usar nombres; hex solo si hace falta en el sketch)

`res-wood` `res-stone` `res-metal` `wood-prop` `wood-haft` `metal-prop` `metal-tool` `metal-gun` `struct-neutral` `claim-amber` `gold-key` `skin` `food` `toxin` `flame` `fauna` `flora-leaf` `ok-green` `ok-green-world` `accent-red` `ammo-box` `gear-bag` `paper-white` `paper-cream` `paper-sign` `ground`

---

## Shape de cada entrada en `proposed[]` (portable a LOOK)

```js
{
  status: 'proposed',
  kind: 'lookProp',          // catálogo visual
  id: 'pistol',              // = IDENTITY id
  nameES: 'Pistola',
  mode: 'layers25d',         // o billboard2d | cross2d | structBox
  pixelSize: 0.07,           // si aplica
  size: null,                // si cross2d / billboard fijo
  collide: true,
  collideRadius: 0.25,
  palette: { /* ch → token COLOR o { token, fallback:'#hex' } */ },
  grid: [ /* filas ASCII, solo si 2D / cross */ ],
  layers: [ /* { zOffset, depth, grid } solo si layers25d */ ],
  note: 'opcional'
}
```

**Regla:** un `grid` (o layers[0].grid) debe servir también como **icono UI** al portar (nearest / pixel). No hace falta dibujar el HUD en el sketch.

---

## PROMPT PARA LA IA

```text
Contexto
--------
Estás extendiendo UNA COPIA del archivo sketch-fps-base-NOTOCAR.html (La Grieta FPS).
NO edites el NOTOCAR original. El archivo de trabajo se llama sketch-props-look-catalog.html
(o el nombre que te pase el usuario).

Objetivo
--------
Armar una GALERÍA / CATÁLOGO visual de props del juego, estilo híbrido DOOM + Minecraft
(pixel nearest, siluetas claras, toyscale, “procedural honest” / chatarra útil).
Sátira argentina absurda de fondo, sin folklore de souvenir ni AAA pulido.

Trabajá COMO SI no existiera ningún mock previo de props 2D. Diseñá siluetas de cero.
No copies shapes del FPS actual (cajas procedurals) salvo que ayuden como escala.

Alcance ESTRICTO (ahorrar tokens)
---------------------------------
SÍ:
- Modelar TODOS los ids de la lista “Inventario a modelar” del brief (secciones A–E).
- Colocarlos en una celda tipo showroom (filas/zonas por categoría, pads o labels mínimos).
- WASD + mouse para caminar y mirar (betatest visual). Colisión simple en props grandes.
- Datos en FPS_SKETCH.proposed[] con kind:'lookProp' y el shape del brief (id, mode, palette, grid/layers).
- palette preferí tokens COLOR del brief; fallback #hex OK.
- Un grid por prop debe poder usarse después como icono UI (legible a 32×32).

NO (prohibido gastar tokens):
- HUD de inventario, craft, menús, pause, minimapa, damage overlay.
- Gameplay real (cosecha, craft, disparo con balas, zonas heal/damage, tótem lógica).
- Cuerpos player/NPC, enemigos, VFX, SFX, Firebase, online, ES modules, bundler.
- Renombrar ids. Inventar ids nuevos fuera de la lista (salvo status proposed documentado).
- Texturas de archivo PNG/JPG externos; todo canvas/procedural/ASCII grid.
- Recrear o citar “Props 2D GEMINI” u otros HTML de cantera.

Extensión
---------
PURPOSE: Catálogo LOOK props La Grieta — showroom betatest.
EXTENDS: lookVisual, props, levelLayout
PROPOSED_SURFACE: FPS_SKETCH.proposed

Criterio de calidad
-------------------
- Misma familia visual entre tools / recursos / base (no cada prop de un estilo distinto).
- Lectura a distancia: silueta > detalle.
- backpack2/3/tutorial_bag = variantes de backpack1, no tres diseños ajenos.
- bench_chest/bench_dispenser: no modelos nuevos (reusar chest/dispenser).
- decor:tree ≠ node:wood (decor vs mineable).
- antialias off / pixel feel OK.

Entrega
-------
1) HTML completo jugable (file://).
2) proposed[] completo con un lookProp por id de la lista A–E.
3) Comentario corto al inicio: cómo están agrupadas las zonas del catálogo.
4) Nada más.
```

---

## Porteo después (humano / Grok — no para Claude)

1. Aprobar catálogo a ojo.  
2. Pasar cada `lookProp` → `LOOK[id]` en `js/00-look.js`.  
3. Iconos: ya entra por `00-icons.js` si hay `grid`.  
4. Mundo: `placeLookProp` / `createModel` → `meshFromLook` por oleadas.  
5. Held: último (viewmodel).

---

## Checklist rápido (vos)

- [ ] Copia NOTOCAR creada  
- [ ] Prompt + este md a la IA  
- [ ] Abrir HTML, recorrer A–E  
- [ ] Anotar ids flojos / a rehacer  
- [ ] Port a LOOK cuando el set cierre  

# Prompt — refactor OFICINA → contrato LOOK/COLOR (antes de porteo)

**Objetivo:** conservar el contenido de `OFICINA.html` (catálogo de props de trámite + layout de oficina caminable) y **refactorizarlo** para que quede compatible con el engine actual del FPS, **antes** de portar al runtime.

**No es un redesign.** Es un lift de contrato: tokens COLOR, `proposed[]` rico, factories legibles, LOOK documentado, sin biblia hex paralela.

---

## Adjuntar a la IA externa (obligatorio)

1. `RECURSOS/sketch-fps-base-NOTOCAR.html` — BASE SAGRADO (contrato `FPS_SKETCH`).  
2. `RECURSOS/CANTERA/PROPS/OFICINA.html` — **fuente de contenido a conservar** (props + oficina tecla O).

**Opcional (contexto, no editar):**  
`RECURSOS/CANTERA/PROPS/CONTEXTO-contrato-look-props-urbanos.md`  
`RECURSOS/CANTERA/PROPS/CONTRATO-gov-capitales.md` (puerta del municipio → interior; hoy apunta a `tutorial` temp).

**Referencia de calidad de pipeline (no partir el mesh de):**  
`RECURSOS/CANTERA/PROPS/prop casa faccion.html` o `prop mercado x faccion.html` — mismo estilo de `proposed[]`, tokens, CanvasTexture nearest, showroom.

**No editar** el base sagrado.  
**Sí conservar** el humor, IDs de props, layout de la oficina y catálogo de `OFICINA.html`.

**Salida esperada:**  
`RECURSOS/CANTERA/PROPS/prop oficina municipal.html`  
(HTML completo nuevo; `OFICINA.html` queda como archivo viejo de referencia, no lo pises.)

---

## Cómo usarlo

1. Nueva chat en la otra IA.  
2. Adjuntá `sketch-fps-base-NOTOCAR.html` + `OFICINA.html`.  
3. Pegá el bloque **PROMPT PARA LA IA** de abajo.  
4. Pedí HTML completo, no diff.  
5. Cuando vuelva, lo revisamos acá; el porteo al FPS (`level` interior + builders) es **otro paso**.

---

## Diagnóstico rápido (para humanos) — gaps de `OFICINA.html` hoy

| Área | Estado actual | Target post-refactor |
|------|---------------|----------------------|
| Fecha / contrato | 13/12, pre-LOOK cerrado | Contrato 2026-12-16 LOOK/COLOR |
| Color | Hex sueltos `PA,MA,RD,GR,BL,GY,DK,WD,GD,LB` + `mats[c]` compartidos | Tokens COLOR + `materialCloneFromToken` / clone local; hex solo fallback |
| `FPS_SKETCH.proposed` | `{id,name,category,status,tris}` mínimo | kind, footprint, paletteTokens, look, interact/read text, layout office |
| Código | One-liners densos (`B`/`C`/`T`) | Factories legibles por prop + `createOfficeInterior()` |
| Texturas | Canvas OK pero aniso / hex CSS | CanvasTexture **nearest**, tokens en paint |
| Oficina | Layout embebido tecla O, sin door/exit contract | `kind: 'govOfficeInterior'` + `exitDoorAnchor` + spawn |
| Mecánica | E leer + walk | Igual (stub). Sin trámites reales / economía |
| Facción | Una sola oficina genérica | **Una tipología**; acento opcional `factionBand` (red/blue/yellow) en bandera / cartel / LED — no 3 tipologías distintas |
| Exterior | N/A | No rehacer `gov_building` / MUNICIPIOS |

---

## PROMPT PARA LA IA (copiar y pegar)

```text
SKETCH REFACTOR — oficina municipal / trámite (desde OFICINA.html + base NOTOCAR)
=================================================================================

Te adjunto:
1) sketch-fps-base-NOTOCAR.html  → BASE SAGRADO (contrato). NO lo edites “en vivo”.
2) OFICINA.html                  → CONTENIDO A CONSERVAR (props + layout oficina).

Entregá un HTML NUEVO completo, jugable con file:// / doble click.
NO me des un diff. NO pises OFICINA.html: el nuevo archivo es el sucesor compatible.

TÍTULO / ARCHIVO
----------------
- Título HTML: SKETCH FPS — oficina municipal (trámite)
- Nombre sugerido: prop oficina municipal.html
- Comentario de tope:
  PURPOSE: interior municipal / mesa de entradas + catálogo de props de trámite
           (refactor LOOK/COLOR de OFICINA.html; conservar humor y layout).
  EXTENDS: props, lookVisual, levelLayout
  PROPOSED_SURFACE: FPS_SKETCH.proposed[]
  SOURCE: OFICINA.html (2026-12-13) — conservar IDs/props/layout; adaptar contrato.
  DATE: (hoy)

PURPOSE DE JUEGO
----------------
En el FPS La Grieta, la puerta del municipio (gov_building) debe llevar a un
INTERIOR de oficina burocrática (PR4). Hoy la puerta apunta a `tutorial` temp.

Este sketch es el minicontract del interior + props simbólicos de trámite.
NO es el exterior MUNICIPIOS/gov_building.
NO es mercado ni casa faccional.
NO implementes economía / inventario / Firebase / diálogos reales de trámite:
solo escena caminable + E leer textos (como OFICINA).

CONSERVAR DE OFICINA.html (obligatorio)
---------------------------------------
- Las ~35 defs de props y sus categorías:
  id / pap / lec / map / ofi
  (dni_card, passport, fingerprint_pad, form_*, folder_manila, file_tower,
   stamp_*, ticket_number, payment_slip, newspaper_*, book_open,
   requirements_poster, notice_board, floor_plan_wall, directory_sign,
   directional_sign, pushpin_big, counter_window, closed_sign, number_display,
   ticket_dispenser, desk_clerk, office_chair, waiting_bench, queue_stanchion,
   filing_cabinet, file_shelves, wall_clock_stuck, flag_stand, crt_computer,
   desk_bell, sad_plant — mismos ids estables).
- Humor burocrático argentino (VUELVA MAÑANA, Art. 14, cola, 2:47, etc.).
- Layout de la oficina (tecla O en el viejo): piso damero, muros, mostrador
  con 3 ventanillas, espera + postes de fila, archivo al fondo, cartelería,
  plantas mustias, salida.
- Modos útiles: showroom de props + oficina caminable (podés renombrar teclas,
  pero manténé ambos modos).
- Lectura E de textos en props (userData.txt / read overlay).

ADAPTAR AL CONTRATO ACTUAL (obligatorio)
----------------------------------------
- Partí de la ESTRUCTURA del base NOTOCAR (FPS_SKETCH.meta/contract/proposed,
  playerConfigMirror, colorTokensHint, lookModesHint, allowedExtensions).
- Colores: SOLO tokens COLOR del colorTokensHint del base.
  Hex solo como fallback marcado en look.palette / TOKEN_FALLBACK.
  PROHIBIDO: biblia hex paralela tipo PA/MA/RD/… como fuente de verdad.
  PROHIBIDO: mats[c] compartidos mutables (cada mesh = material clone propio).
- Preferí materialCloneFromToken(token) o stub local que clone + flatShading.
- CanvasTexture: mag/min = NearestFilter, generateMipmaps = false.
- SIN PNG/JPG externos. SIN GLB. SIN glass PBR / HDRI / normal maps.
  Vidrio de ventanilla = metal-prop / paper-white opaco o MeshBasic baja opacity
  con token — no PBR glass.
- Código LEGIBLE: una factory por prop (createDniCard, createCounterWindow, …)
  o al menos bloques claros. No one-liners densos de 200 chars.
- Three r128 CDN como el base. antialias off OK. flatShading.
- Target porteo: public/games/FPS/  (y-up). NO esfera-static.

FPS_SKETCH.proposed[] (rico, porteable)
---------------------------------------
A) Cada prop del catálogo:
  {
    id: '<mismo id estable>',           // ej. 'counter_window'
    identityId: 'office:<id>' o 'tramite:<id>',  // prefijo para no chocar frozen
    aliases: ['<id>'],
    status: 'proposed',
    kind: 'officeProp',
    category: 'id'|'pap'|'lec'|'map'|'ofi',
    label: string,
    hero: boolean,
    footprint: { w, d, h } aproximado,
    interactAnchor: { x, y, z } opcional,
    readLines: string[] | null,         // lo que muestra E
    paletteTokens: { ... },
    look: {                             // lookVisual — far/icon cuando aplique
      id: 'office:<id>',
      mode: 'layers25d' | 'billboard2d' | 'primitives',
      lodFar: 'billboard2d',
      lodDistance: 22,
      size: { w, h, d },
      palette: { char: { token, fallback }, ... },
      grid y/o layers: opcional (props chicos pueden ser primitives-only)
    }
  }

B) Layout de nivel interior (UNO):
  {
    id: 'gov_office_interior',          // o 'level:gov_office'
    kind: 'govOfficeInterior',
    status: 'proposed',
    label: 'Oficina municipal / mesa de entradas',
    footprint: { w, d, h },             // sala completa ~18×16×3.2 como OFICINA
    spawn: { x, y, z, rotY },           // jugador al entrar (cerca de SALIDA)
    exitDoorAnchor: { x, y, z, rotY, width, height },  // vuelve al exterior capital
    factionBandOptional: true,          // acento red|blue|yellow sin cambiar tipología
    props: [ { id, x, z, rotY, y?, scale? }, ... ],  // layout congelado para porteo
    note: 'escenario + E leer; sin mecánica de trámite'
  }

NO inventes 3 tipologías de oficina distintas. Una sola tipología.
Acento faccional opcional: bandera / cartel / LED / sello con
faction-red-world | faction-blue-world | faction-yellow-world
(alineado a gov exterior middle/luxury/ruined — no repintar muros enteros).

LOOK / ESTÉTICA
---------------
- Pixel + low-poly toyscale (DOOM–Minecraft). Lectura a 8–20 m en sala.
- Humor > realismo. Sin folklore souvenir. Sin AAA.
- Props “hero” del viejo (hero:1) deben seguir siendo los más legibles.
- Near mesh = boxes/cylinders + CanvasTexture (como gov/mercado/casa).
- Far/icon: documentá look; no hace falta rasterizador LOOK completo del FPS.

FACTORY / API SKETCH
--------------------
- createOfficeProp(id) -> THREE.Group   // catálogo
- createOfficeInterior(opts?) -> THREE.Group
    opts.factionBand?: 'red'|'blue'|'yellow'|null
    userData: kind 'govOfficeInterior', footprint, spawn, exitDoorAnchor, props[]
- Showroom: fila/grilla de props (modo show) + tecla para entrar a la oficina
  (modo office), como O en OFICINA.
- E: overlay de lectura con readLines / userData.txt.
- WASD / mouse / Shift según playerConfigMirror del base.
- Colisión simple en oficina (clamp AABB o walls) OK; no physics engine nuevo.

ESCALA (referencia OFICINA — documentá si ajustás)
--------------------------------------------------
- Sala ~ W18 × D16 × H3.2; piso damero; salida al +Z / sur.
- Mostrador ~ z=-8; archivo al fondo z≈-13.5; espera z≈-2..-4.
- Origen de cada prop = centro de la base (y=0 toca piso), como OFICINA.

AHORRAR TOKENS — NO HACER
-------------------------
- No redesign de props ni nuevo lore que reemplace el humor existente.
- No interior multi-piso / ascensor / baños jugables.
- No NPCs con AI, no fauna, no harvest, no craft, no Firebase, no net.
- No rehacer gov_building exterior ni MUNICIPIOS.html.
- No pisar IDs frozen del base ni decor:house / urban:market_* / urban:house_*.
- No biblia de color paralela; no mats compartidos mutables.
- No PNG/GLB/PBR glass.
- No README aparte; no diff; no “próximos pasos” eternos.

ENTREGA
-------
1) HTML completo file:// (PURPOSE/EXTENDS/SOURCE/DATE en comentario tope).
2) FPS_SKETCH.proposed[] con TODOS los props + el layout gov_office_interior.
3) portNotes[] cortos: mapear a
   - IDENTITY office:* / tramite:*
   - LOOK office:*
   - level id (ej. gov_office) + door del gov_building → ese level
   - exitDoor → capital cuadrante (no tutorial)
4) 4–8 bullets al tope: qué se conservó vs qué se adaptó del contrato.
5) Self-check de tokens (lista tokens usados ⊆ colorTokensHint) si podés.
6) Nada más.
```

---

## Contexto porteo FPS (para nosotros, no hace falta a la IA)

| Hoy | Después del sketch OK |
|-----|------------------------|
| `gov_building` puerta → `tutorial` | → level `gov_office` (o id acordado) |
| Interior inexistente | `createOfficeInterior` + template level |
| Props sin IDENTITY | `office:*` / `tramite:*` en identity + LOOK opcional |
| Una oficina genérica | Misma tipología; `factionBand` desde capital |

**Fuera de este refactor:** buy/sell del mercado, interior de casas, economía de trámites reales, NPCs empleados.

---

## Después de que la otra IA entregue

1. file:// — showroom + oficina (O): ¿siguen los gags? ¿tokens? ¿E lee?  
2. Checklist `CONTEXTO-contrato-look-props-urbanos.md` §7.  
3. Revisamos acá; **recién entonces** porteo: level + door del municipio + builders.

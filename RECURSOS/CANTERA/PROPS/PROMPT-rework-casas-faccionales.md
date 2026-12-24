# Prompt — casas faccionales (3 skins)

**Adjuntar a la otra IA (obligatorio):**  
`RECURSOS/sketch-fps-base-NOTOCAR.html`  

**Opcional (contexto, no editar):**  
`RECURSOS/CANTERA/PROPS/CONTEXTO-contrato-look-props-urbanos.md`  

**Referencia de calidad (no partir de):**  
`RECURSOS/CANTERA/PROPS/prop mercado x faccion.html` — mismo pipeline (`proposed[]`, tokens, CanvasTexture, showroom).  
**No editar** el base sagrado: la IA **copia** el base → HTML nuevo.  
**No confundir con:** `decor:house` (casita pixel decor) ni `gov_building` (municipio). Estas son **viviendas / ranchos urbanos** de facción.

**Salida esperada:**  
`RECURSOS/CANTERA/PROPS/sketch-casas-faccionales.html` (o `prop casas x faccion.html`) — file:// jugable, showroom de 3.

---

## Cómo usarlo

1. Nueva chat en la otra IA.  
2. Adjuntá `sketch-fps-base-NOTOCAR.html`.  
3. Pegá el bloque **PROMPT PARA LA IA** de abajo.  
4. Pedí HTML completo, no diff.  
5. Cuando vuelva, lo revisamos acá y portamos al FPS (como el mercado).

---

## PROMPT PARA LA IA (copiar y pegar)

```text
SKETCH NUEVO — casas faccionales La Grieta (desde sketch-fps-base)
=================================================================

Te adjunto sketch-fps-base-NOTOCAR.html (BASE SAGRADO).
NO lo edites “en vivo”. Copiá su estructura a un HTML NUEVO completo,
jugable con file:// / doble click. No me des un diff: entregá el archivo entero.

TÍTULO / ARCHIVO
----------------
- Título HTML: SKETCH FPS — casas faccionales
- Nombre sugerido: sketch-casas-faccionales.html
- PURPOSE / EXTENDS en comentario de tope:
  PURPOSE: vivienda / casa urbana toyscale para capitales faccionales (3 skins).
  EXTENDS: props, lookVisual, levelLayout
  PROPOSED_SURFACE: FPS_SKETCH.proposed[] (kind urbanHouse / house_building)

PURPOSE DE JUEGO
----------------
En las capitales faccionales del FPS (plaza urbana, sin nodos de harvest) necesitamos
CASAS / viviendas legibles a distancia: baratas, llamativas, humorísticas, comunicativas.
Misma tipología de “casa de una planta + techo + puerta” (misma familia de silueta / footprint);
cambia el SKIN por facción — no tres tipologías distintas (no rancho vs torre vs loft).

NO es el municipio (gov_building). NO es la casita decor:house del catálogo GEMINI.
NO es el mercado/puesto. Es vivienda de barrio / “casa del bando” en la capital.

Tres variantes (keys estables — no renombrar):

1) franja  → Franja de Grasa
   Look: CHOTO y PEDORRO. Casa improvisada: chapas, nylon, ladrillo a la vista,
   revoque caído, antena torcida, cable colgando, silla rota afuera, cartel “SE VENDE”
   o “NO ROBAR” mal escrito, perro mental (solo silueta blocky opcional, sin AI).
   Amarillo facción mugriento. Humor de villa / trapicheo / “sobrevivo como puedo”.
   Nada de miseria solemnemente realista: sátira toyscale, legible y fea con cariño.

2) peronia → Peronia
   Look: MEDIOPELO CLASE MEDIA. Casa de barrio: revoque crema/beige, rejas,
   maceta, toldito de lona, portón chico, TV antenna o tanque de agua en techo,
   “orgullo de patio”. Rojo facción en maceta / toldo / detalle — no pintura entera.
   Ni villa ni country: el medio pelo argentino absurdo, cálido, reconocible.

3) chetos  → Chetoslovaquia
   Look: TECNO-SNOB. Casa “smart” berreta de barrio cerrado / loft de showroom:
   volúmenes limpios, blanco/gris, panel solar falso, cámara de seguridad blocky,
   timbre LED, ventanal “inteligente”, césped plástico, monograma ridículo.
   Azul facción en LED / acento frío. Corporate snob barato — no Apple Store ni PBR glass.

ESTÉTICA (obligatoria)
----------------------
- Pixel art 2D (CanvasTexture / grids nearest) + low poly / toyscale 3D (cajas).
- Híbrido DOOM–Minecraft. PRIORIZAR acentos de TEXTURA sobre fotorealismo.
- Siluetas claras; lectura a 15–25 m > detalle cerca.
- Humor burocrático / barrial argentino; sin folklore souvenir; sin AAA.
- flatShading; antialias off OK; Three r128 CDN como el base.
- SIN PNG/JPG externos. SIN GLB. SIN glass PBR / HDRI / normal maps.
- Colores: tokens COLOR del contrato del base (colorTokensHint). Hex solo fallback.
  NO inventar biblia de color paralela.

Tokens sugeridos (ajustar por variante):
- franja: wood-prop, res-stone, metal-prop, accent-red, paper-sign, ground,
  claim-amber, faction-yellow-world
- peronia: wood-haft, wood-prop, paper-cream, paper-sign, paper-white, flora-leaf,
  accent-red, faction-red-world, struct-neutral
- chetos: struct-neutral, paper-white, metal-prop, metal-gun, claim-amber,
  ammo-box, faction-blue-world

LOOK (extensión lookVisual — documentar para porteo)
----------------------------------------------------
Por cada variante, en proposed[] incluí:
  {
    id: 'urban:house_franja' | 'urban:house_peronia' | 'urban:house_chetos',
    identityId: mismo o alias,
    mode: 'layers25d' (near) — far opcional billboard2d,
    size / collideRadius o footprint,
    palette: { char: { token: '...', fallback: 0x...... }, ... },
    grid y/o layers: strings pixel,
    lodFar / lodDistance (~22) opcional
  }
No hace falta el rasterizador LOOK completo del FPS: dibujá con BoxGeometry +
CanvasTexture; los datos LOOK deben quedar listos para look-catalog / porteo.
Near mesh de verdad en el porteo será el builder 3D (como mercado / gov).

CONSERVAR DEL BASE (contrato de porteo)
---------------------------------------
- window.FPS_SKETCH con meta / contract / proposed.
- proposed[] = ÚNICO lugar de IDs nuevos; status: "proposed".
- NO renombrar frozenIds. NO pisar ids: decor:house, gov_building, urban:market_*.
- Mesh sketch = stub porteable.
- Mutar materiales: siempre clone / mat propio.
- Target: public/games/FPS/ plano y-up. NO esfera.
- Sin Firebase, ES modules, bundler, servidor.
- WASD / mouse / E mínimos OK; no reinventar inventario/craft/HUD gordo.

FACTORY DEL PROP
----------------
createFactionHouse(variantKey) -> THREE.Group
userData:
  kind: 'urbanHouse'
  variant: 'franja' | 'peronia' | 'chetos'
  factionKey: 'franjaDegrassa' | 'peronia' | 'chetoslovakia'
  label: string corto UI
  footprint: { w, d, h, front }   // front = fachada / puerta
  doorAnchor: { x, y, z, rotY, width, height }  // y≈0, vano puerta — futuro entrar; NO interior ahora
  interactAnchor: { x, y, z, rotY }             // E stub (timbre / “casa de …”)
  dialogId: 'house_visit'                       // stub; sin economía / sin inventario
  paletteTokens: { wall, roof, trim, door, accent, ... }

Showroom en la celda:
- Tres casas lado a lado (franja | peronia | chetos), Y=0, espaciadas ~10–12 m
  (más anchas que el mercado).
- Cartel / label por variante.
- Player spawn mirando el trío.
- E en interactAnchor o puerta: toast “Casa · (facción) · (stub)” — sin entrar.

ESCALA / FOOTPRINT (sugerido, documentá si cambiás)
----------------------------------------------------
- Huella casa toyscale: ~W 5.5–7 × D 4.5–6 × H 3.5–5 (más grande que el puesto mercado ~4.2×3).
- Puerta legible en fachada +Z (o documentá front).
- Podium / base tocando piso (nada flotando).
- Clearance frente puerta ≥ 1.5 m.
- Chimenea / tanque / panel solar / antena = acentos de silueta (1 glance = facción).

DETALLES QUE SUMAN LEGIBILIDAD (elige 2–4 por skin, no satures)
---------------------------------------------------------------
- franja: chapa oxidada, nylon, ladrillo, cable, cartel pedorro, escalón roto.
- peronia: rejas, maceta, toldito, tanque de agua, zócalo, farolito.
- chetos: LED, cámara, panel solar falso, césped plástico, monograma, vidrio opaco blocky
  (metal-prop oscuro / paper-white — NO glass PBR).

AHORRAR TOKENS — NO HACER
-------------------------
- No portes sketch-mercado ni MUNICIPIOS como base de mesh.
- No interior caminable, no NPCs con AI, no fauna, no nodos harvest.
- No economía / craft / Firebase / net.
- No fotorealismo.
- No renombres tools/items frozen.
- No gastes líneas en CRT HUD fancy ni minimapa.
- No hagas 3 tipologías distintas (bungalow vs tower vs mansion): misma familia, distinto skin.

ENTREGA
-------
1) HTML completo file:// (comentario tope PURPOSE/EXTENDS/PROPOSED_SURFACE + fecha).
2) FPS_SKETCH.proposed[] con las 3 variantes, footprint, doorAnchor, interactAnchor,
   paletteTokens, y bloques look (mode/palette/grid|layers) listos para porteo.
3) portNotes[]: mapear a IDENTITY + LOOK + placeFactionHouse / plaza capital
   (lejos del municipio y del slot puesto/mercado).
4) 4–8 bullets al tope: decisiones de look por facción.
5) Self-check de tokens (como el mercado) si podés.
6) Nada más (sin README aparte, sin diff).
```

---

## Mapa facción ↔ variant (porteo FPS)

| variant | Facción | Capital (ref) | Acento | Vibe |
|---------|---------|---------------|--------|------|
| `franja` | `franjaDegrassa` | Esperanza / `qc5r27` | `faction-yellow-world` | choto / pedorro |
| `peronia` | `peronia` | Conurbano / `qc5r18` | `faction-red-world` | mediopelo clase media |
| `chetos` | `chetoslovakia` | Cheto Hills / `qc14r11` | `faction-blue-world` | tecno-snob |

Ids LOOK sugeridos: `urban:house_franja`, `urban:house_peronia`, `urban:house_chetos`.  
Aliases: `house_franja`, etc. — **no** reusar `decor:house`.

---

## Después de que la otra IA entregue

1. file:// — caminar las 3 casas (legibilidad + humor + E stub).  
2. Checklist `CONTEXTO-contrato-look-props-urbanos.md` §7.  
3. Porteo acá: IDENTITY + `world/house-building.js` (o similar) + LOOK + slot plaza (fuera del hub puesto/municipio).

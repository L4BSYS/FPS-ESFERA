# Prompt — building de mercado faccional (3 skins)

**Adjuntar a la otra IA (obligatorio):**  
`RECURSOS/sketch-fps-base-NOTOCAR.html`  

**Opcional (contexto, no editar):**  
`RECURSOS/CANTERA/PROPS/CONTEXTO-contrato-look-props-urbanos.md`  

**No adjuntar / no partir de:** `sketch-mercado (2).html` (pre-contrato; solo referencia mental de “puestos”).  
**No editar** el base sagrado: la IA debe **copiar** el base → HTML nuevo.

**Salida esperada:**  
`RECURSOS/CANTERA/PROPS/sketch-mercado-faccional.html` (file:// jugable, showroom de 3 variantes).

---

## Cómo usarlo

1. Nueva chat en la otra IA.  
2. Adjuntá `sketch-fps-base-NOTOCAR.html`.  
3. Pegá el bloque **PROMPT PARA LA IA** de abajo (todo el fenced `text`).  
4. Pedí HTML completo, no diff.  
5. Cuando vuelva el archivo, lo dejamos en CANTERA y recién ahí portamos al FPS.

---

## PROMPT PARA LA IA (copiar y pegar)

```text
SKETCH NUEVO — mercado faccional La Grieta (desde sketch-fps-base)
=================================================================

Te adjunto sketch-fps-base-NOTOCAR.html (BASE SAGRADO).
NO lo edites “en vivo”. Copiá su estructura a un HTML NUEVO completo,
jugable con file:// / doble click. No me des un diff: entregá el archivo entero.

TÍTULO / ARCHIVO
----------------
- Título HTML: SKETCH FPS — mercado faccional
- Nombre sugerido: sketch-mercado-faccional.html
- PURPOSE / EXTENDS en comentario de tope:
  PURPOSE: building de mercado / puesto urbano para capitales faccionales (3 skins).
  EXTENDS: props, lookVisual, levelLayout
  PROPOSED_SURFACE: FPS_SKETCH.proposed[] (kind urbanMarket / market_building)

PURPOSE DE JUEGO
----------------
En las capitales faccionales del FPS (plaza urbana, sin nodos de harvest) necesitamos
un BUILDING de mercado legible a distancia, barato de hacer, llamativo y comunicativo.
Misma tipología de “puesto / kiosco / isla comercial” (misma familia de silueta / footprint);
cambia el SKIN por facción — no tres tipologías distintas.

Tres variantes (keys estables — no renombrar):

1) franja  → Franja de Grasa
   Look: CHOTO y FEO. Puesto improvisado, chapas torcidas, nylon, cinta, cartón,
   toldo roto, letras mal pintadas, mercadería amontonada. Sátira de feria berreta /
   trapicheo. Amarillo facción como acento mugriento, no como lujo.

2) peronia → Peronia
   Look: FERIA ARTESANAL. Madera, telas, banderines, cajones, “hecho a mano”,
   cartelitos, aroma visual a plaza popular / trueque. Rojo facción en tela/banderín.
   Cálido, saturado, legible — no souvenir turístico AAA.

3) chetos  → Chetoslovaquia
   Look: CAJERO AUTOMÁTICO o HELADERA DISPENSER de centro comercial.
   Isla de mall: plástico gris/blanco, luz fría, display pixel, slot de tarjetas /
   puerta de heladera con “productos” blocky. Azul facción como LED/acento frío.
   Limpio-falso, corporate berreta — no Apple Store fotoreal.

ESTÉTICA (obligatoria)
----------------------
- Pixel art + low poly / toyscale. Híbrido DOOM–Minecraft.
- PRIORIZAR acentos de TEXTURA (CanvasTexture / grids pixel nearest / ASCII) sobre
  fotorealismo, bevels, PBR glass, AO bake, normal maps.
- Siluetas claras; lectura a 15–25 m > detalle cerca.
- Assets baratos pero comunicativos: 1 glance = sabés qué facción / qué verbo (comprar).
- flatShading en cajas; antialias off OK; Three r128 CDN como el base.
- SIN PNG/JPG externos. SIN modelos GLB.
- Colores: preferí TOKENS del contrato del base (colorTokensHint). Hex solo fallback
  documentado. NO inventar biblia de color paralela.

Tokens sugeridos (ajustar por variante):
- franja: wood-prop, res-stone, metal-prop, accent-red, paper-sign, ground, claim-amber,
  faction-yellow-world
- peronia: wood-haft, wood-prop, paper-cream, paper-sign, flora-leaf, food, accent-red,
  faction-red-world
- chetos: struct-neutral, metal-prop, paper-white, ammo-box, metal-gun, claim-amber,
  faction-blue-world

LOOK (extensión lookVisual — documentar para porteo)
----------------------------------------------------
Por cada variante (o shared + overrides), en proposed[] incluí shape compatible:
  {
    id: 'urban:market_franja' | 'urban:market_peronia' | 'urban:market_chetos',
    identityId: mismo o alias,
    mode: 'layers25d' (near) — far opcional billboard2d,
    size, collideRadius o footprint,
    palette: { char: { token: 'wood-prop', fallback: 0x...... }, ... },
    grid y/o layers: arrays de strings pixel (como contrato LOOK / GEMINI spirit),
    lodFar opcional (~22)
  }
No hace falta implementar el rasterizador LOOK completo del FPS en el sketch:
podés dibujar con BoxGeometry + CanvasTexture que *imite* esos grids; pero los
datos LOOK deben quedar en proposed[] listos para portar a look-catalog.

CONSERVAR DEL BASE (contrato de porteo)
---------------------------------------
- window.FPS_SKETCH con meta / contract / proposed.
- proposed[] = ÚNICO lugar de IDs nuevos; status: "proposed".
- NO renombrar frozenIds del base.
- Mesh sketch = stub porteable; el FPS real usará LOOK / placeLookProp / builder.
- Mutar materiales: siempre clone / mat propio (forbidden: mutateSharedMaterials).
- Target: public/games/FPS/ plano y-up. NO esfera.
- Sin Firebase, ES modules, bundler, servidor.
- WASD / mouse / E mínimos OK; no reinventar inventario/craft/disparo útil/HUD gordo.

FACTORY DEL PROP
----------------
createMarketBuilding(variantKey) -> THREE.Group
userData:
  kind: 'urbanMarket'           // o 'marketBuilding' — documentá uno y pegate
  variant: 'franja' | 'peronia' | 'chetos'
  factionKey: 'franjaDegrassa' | 'peronia' | 'chetoslovakia'
  label: string corto UI
  footprint: { w, d, h, front } // metros toyscale; front = lado de atención al player
  interactAnchor: { x, y, z, rotY }  // y≈0..1.2, frente mostrador / slot ATM — futuro diálogo compra/venta
  dialogId: 'market_trade'      // stub string; NO implementes economía real
  paletteTokens: { ... }        // mapa parte→token COLOR

Showroom en la celda:
- Tres instancias lado a lado (franja | peronia | chetos), mismas Y=0, espaciadas ~8–10 m.
- Cartel o hint por variante (texto canvas / cartel stub).
- Player spawn mirando el trío.
- E en interactAnchor: solo toast/msg “Mercado · (facción) · (stub trade)” — sin shop real.

ESCALA / FOOTPRINT (sugerido, ajustable si documentás)
------------------------------------------------------
- Huella típica puesto: ~W 3.5–5 × D 2.5–4 × H 2.5–3.5 (toyscale, no edificio municipio).
- Clearance frente interact ≥ 1.5 m.
- Nada flotando: podium / patas / base tocando piso.

AHORRAR TOKENS — NO HACER
-------------------------
- No portes ni copies sketch-mercado viejo.
- No modele interior caminable, NPCs, fauna, gov_building, nodos harvest.
- No economía / inventario / Firebase / net.
- No fotorealismo, no glass PBR, no HDRI.
- No renombres tools/items frozen.
- No gastes líneas en CRT HUD fancy ni minimapa.

ENTREGA
-------
1) HTML completo file:// (comentario tope PURPOSE/EXTENDS/PROPOSED_SURFACE + fecha).
2) FPS_SKETCH.proposed[] con las 3 variantes, footprint, interactAnchor, paletteTokens,
   y bloques look (mode/palette/grid|layers) listos para porteo.
3) portNotes[] claros: cómo mapear a IDENTITY + LOOK + placeLookProp / plaza capital.
4) 4–8 bullets al tope: decisiones de look por facción.
5) Nada más (sin README aparte, sin diff).
```

---

## Mapa facción ↔ variant (porteo FPS)

| variant sketch | Facción | Capital (ref) | Acento COLOR |
|----------------|---------|---------------|--------------|
| `franja` | `franjaDegrassa` | Villa Esperanza / `qc5r27` | `faction-yellow-world` |
| `peronia` | `peronia` | Conurbano / `qc5r18` | `faction-red-world` |
| `chetos` | `chetoslovakia` | Cheto Hills / `qc14r11` | `faction-blue-world` |

Ids LOOK sugeridos al portar: `urban:market_franja`, `urban:market_peronia`, `urban:market_chetos`.

---

## Después de que la otra IA entregue

1. Abrir file:// y caminar las 3 islas (legibilidad + E stub).  
2. Revisar `proposed[]` vs checklist del `CONTEXTO-contrato-look-props-urbanos.md` §7.  
3. Recién ahí: IDENTITY + LOOK catalog + slot en plaza capital (frente 2 del roadmap).

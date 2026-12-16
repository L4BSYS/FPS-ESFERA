# Prompt rework — MUNICIPIOS.html (edificio de trámites)

**Archivo a adjuntar:** `CANTERA/PROPS/MUNICIPIOS.html` (v3 DeepSeek — exterior gov en 3 estados).  
**Salida esperada:** un HTML nuevo (p.ej. `MUNICIPIOS-v4-look.html`) **listo para portar** a La Grieta FPS.  
**No editar** `sketch-fps-base-NOTOCAR.html`.

---

## Qué es hoy (para no tirar lo bueno)

- Prop propuesto `gov_building` con variantes **`luxury` | `middle` | `ruined`**.
- Factory `createGovBuilding(variantKey)` → `THREE.Group`.
- Contrato de porteo útil: **`doorAnchor`**, **`footprint`**, podium anti-flotación, 3 edificios en showroom.
- Estética actual: cajas flat + hex sueltos (mármol / gris / ruinoso) — **pre–COLOR / pre–LOOK**.

---

## PROMPT PARA DEEPSEEK / CLAUDE (copiar y pegar)

```text
REWORK — MUNICIPIOS.html → destino estético final La Grieta
============================================================

Te adjunto MUNICIPIOS.html (sketch FPS, edificio de trámites exterior v3).
Rehacé el archivo completo (nueva versión v4). No me des un diff: HTML jugable file://.

PURPOSE
-------
Exterior de edificio gubernamental / oficina de trámites municipales en 3 estados
(lujo · clase media · ruinoso). Interior NO. Showroom betatest: caminar, mirar, E en entrada.

CONSERVAR (no romper porteo)
----------------------------
- id propuesto: gov_building (o alias documentado municipio / struct:gov_building).
- 3 variantes: luxury | middle | ruined (mismas keys).
- createGovBuilding(variantKey) -> THREE.Group con:
    userData.kind = 'govBuilding'
    userData.variant
    userData.label
    userData.doorAnchor = { x, y, z, rotY, width, height }  // y=0, borde escalinata, enganche interior
    userData.footprint = { w, d, h, front }
- Podium / fundación bajo cuerpo y alas (nada flotando atrás/costados).
- Trigger de interacción solo como shim de sketch (NO se porta); el doorAnchor SÍ.
- Geometrías reutilizadas (box/cyl); flatShading; antialias off OK.
- Tres instancias en el level (luxury / middle / ruined) para comparar lado a lado.
- FPS_SKETCH.proposed[] actualizado con portNotes claros.

DESTINO ESTÉTICO (obligatorio — esto cambia el look)
----------------------------------------------------
Norte visual La Grieta 2026-12:
- Híbrido DOOM / Minecraft: toyscale, siluetas claras, “procedural honest”, chatarra burocrática.
- Sátira argentina absurda de trámite / municipio / ventanilla — SIN folklore de souvenir, SIN AAA PBR.
- Lectura a distancia > detalle. Menos molduras “render archviz”, más bloque legible + acento.
- Colores: preferí TOKENS (nombres) en el cfg de variantes; hex solo como fallback.
  Tokens útiles:
  luxury → paper-cream / paper-white / gold-key / claim-amber / struct-neutral
  middle → struct-neutral / metal-prop / paper-sign / ammo-box
  ruined → wood-prop / res-stone / accent-red (óxido/roto) / ground
  carteles → paper-sign + wood-prop
  vidrio → metal-prop oscuro o struct-neutral (no glass PBR)
- Si usás texturas: SOLO CanvasTexture procedural / ASCII pixel nearest (como LOOK).
  Nada de PNG/JPG externos. Opcional: frisos/carteles pixel; el cuerpo puede seguir siendo cajas tintadas.
- Una silueta-familia para las 3 variantes (mismo “edificio”); cambia estado (lujo→ruina), no el typology.

ALINEACIÓN CON EL ENGINE (porteo)
---------------------------------
- Target: public/games/FPS/ (plano y-up). NO esfera.
- El porteador mapeará createGovBuilding → builder / LOOK / placeable.
- Documentá en proposed[].paletteTokens o cfg: mapa wall/wall2/trim/door/sign → token COLOR.
- Si agregás grid/layers LOOK para fachada o cartel, usá shape:
  { id, mode, palette, grid|layers } con ids estables
  (ej. gov_building:luxury:sign) — opcional, no bloqueante.
- Mutar materiales compartidos = prohibido (cada mesh su mat o clone).

AHORRAR TOKENS — NO HACER
-------------------------
- No reinventar HUD de inventario, craft, disparo útil, net, Firebase, ES modules.
- No modelar el interior.
- No agregar player body, NPCs, VFX de combate, minimapa.
- No renombrar frozenIds del base.
- No copiar ni citar “Props 2D GEMINI”.
- Podés dejar WASD/mouse/E mínimos del sketch; no gastes líneas en features nuevas de UI.
- No hace falta el nodo madera / pickup llave / bloque B salvo que sirvan de escala; preferí celda limpia + 3 edificios.

CALIDAD / FIXES A MANTENER DEL v3
---------------------------------
- Escalinata solo al frente; podium completa huella.
- Columnas sin clip con la puerta; estatuas/frisos sin atravesar.
- doorAnchor estable y documentado.
- Carteles legibles (canvas); cache de texturas OK.

ENTREGA
-------
1) HTML completo v4 (título / comentario PURPOSE actualizados).
2) proposed[] con id gov_building, variants, doorAnchor/footprint, mapa token COLOR.
3) Comentario corto al tope: qué cambió vs v3 en look (3–6 bullets).
4) Nada más.
```

---

## Checklist tuyo al recibir el v4

- [ ] Tres edificios lado a lado, sin flotar  
- [ ] `doorAnchor` presente y coherente en las 3 variantes  
- [ ] Look toyscale / trámite (no archviz)  
- [ ] Tokens COLOR documentados (o fallback hex etiquetado)  
- [ ] `proposed[]` listo para portar a builder/LOOK  

## Porteo después (nosotros)

ID tentativo IDENTITY: `gov_building` o `struct:municipio` (decidir al insertar).  
Enchufe: placeable / level content — **después** de aprobar el showroom.

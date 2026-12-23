# Prompt rework — sketch-player.html (cuerpo 1P/3P + manos)

**Archivo a adjuntar:** `CANTERA/PLAYER/sketch-player.html` (minicontrato bodyRig + driver + skin + NPC lab).  
**Salida esperada:** HTML nuevo (p.ej. `sketch-player-v2-look.html`) **listo para alinear / re-portar** a La Grieta FPS.  
**No editar** `sketch-fps-base-NOTOCAR.html`.

---

## Qué es hoy (para no tirar lo bueno)

- Pipeline: **rig → driver (poseId) → skin box-doll → cámara en `head` → tool en `wrist_R.toolMount`**.
- Contrato rico ya en `FPS_SKETCH.proposedBody` + `proposed[]` (`body-rig-v1`, anim, port, events, hitzones, feel, lab).
- **17 joints** congelados; ejes: +Y up, +Z forward, **derecha anatómica = −X** (`*_R` en x≤0).
- Sockets: `wrist_R` (toolMount), `wrist_L`, `back`, `hip_R` (holster).
- bodyTypes: `normie` / `tank` / `slim`.
- 1P: head mesh off, brazos/piernas visibles; 3P/NPC: cabeza on.
- Overlays: reload / holster / draw / flinch / emotes / reach / pickup / gather…
- Pistola stub en puño; holster hip_R; Pose Lab (P), debug F1 — **dev tools, no se portan**.
- Estética actual: hex sueltos en `skin.palette` (`0xe0b090` skin, shirt azul, etc.) — **pre–COLOR / pre–factory / pre–LOOK hand**.

### Ya existe en el FPS (no reinventar API)

- `js/bodyRig.js` → `createBody` (porte parcial del sketch).
- `js/00-identity.js` → IDENTITY + COLOR + `materialFromToken` / `materialCloneFromToken`.
- `js/00-look.js` → `meshHandFromLook(id)` (viewmodel toyscale 3D+pixel); props mundo aparte.
- Presentación: mano/viewmodel = **3D toyscale + pixel**; NO billboard far en la mano.
- Shirts facción mundo: tokens `faction-red-world` / `faction-blue-world` / `faction-yellow-world` (+ alias cortos).
- Token `skin` canónico: `#c4a574` / `0xc4a574`.

---

## PROMPT PARA CLAUDE / DEEPSEEK (copiar y pegar)

```text
REWORK — sketch-player.html → IDENTITY / COLOR / factory / LOOK hand
====================================================================

Te adjunto sketch-player.html (celda FPS: BodyRig compartido player 1P + NPC 3P).
Rehacé el archivo completo (nueva versión v2). No me des un diff: HTML jugable file://.

PURPOSE
-------
Misma fábrica de cuerpo humanoide (player + NPC), con look toyscale La Grieta:
tokens COLOR + materiales estilo factory + tools en mano vía contrato LOOK-hand.
Showroom betatest: caminar en 1P (manos/pies/arma), V = 3ª persona, 2–3 NPCs
con bodyTypes y shirts de facción. Sin net, sin inventar HUD de inventario.

CONSERVAR (contrato de porte — NO romper)
-----------------------------------------
- 17 joint ids y jerarquía (hips…ankle_R). topologyVersion puede subir a 2 solo
  si documentás el delta; preferí topologyVersion: 1 si no tocás rests.
- axes: up +Y, forward +Z, anatomicalRight −X (joints *_R en x≤0, *_L en x≥0).
- createRig / createDriver / createSkin / createBody (nombres OK; sin ES modules).
- poseIds + poseMeta (layers locomotion|overlay|state + priorities). Podés pulir
  timings; NO borres el catálogo ni inventes ragdoll/IK de pies.
- sockets: wrist_R (toolMount), wrist_L, back, hip_R — mismos ids.
- bodyTypes: normie / tank / slim ({height,width,fat}).
- player.headMeshVisible=false; npc head visible.
- crouchPolicy (heightFactor/speedFactor/canJump/eyeFollowsCapsule) como contrato.
- events / hitZones / feel: conservá el shape; timings OK de ajustar.
- proposedBody.portNotes: actualizá targetFiles a la realidad:
    FPS/js/bodyRig.js (YA existe), 04-character.js, 00-identity.js, 00-look.js
  Aceptance: createBody npc; cámara 1P en head; poseId estable; axes −X.
- Celda mínima del base (suelo, totem/portal stub, 1 nodo, 1 key visual) solo
  como escala — no gastes tokens en build-B / craft.

DESTINO ESTÉTICO (obligatorio)
------------------------------
Norte La Grieta 2026-12:
- Híbrido toyscale (Playmobil/Minecraft/Roblox) ↔ sátira argentina (calle/trámite/grieta).
- Box-doll flatShading, lectura silueta > detalle facial AAA.
- NO GLB, NO Mixamo, NO PBR skins, NO asset store, NO finger joints.

COLORES / FACTORY (obligatorio)
-------------------------------
Reemplazá hex sueltos de skin.palette por TOKENS:

  skin.paletteTokens = {
    skin:  'skin',                 // 0xc4a574
    shirt: 'faction-blue-world',   // default player; ver abajo
    pants: 'ammo-box' o token nuevo floor-/pants documentado (o struct-neutral oscuro),
    shoe:  'ammo-box' / metal-prop oscuro
  }

En el sketch: tabla local COLOR (copia de nombres+hex del FPS) + helper:

  function matFromToken(token, opts) {
    // MeshStandardMaterial flatShading true, roughness/metalness por spec
    // Cache por token|params; si vas a mutar color/emissive/opacity → .clone()
  }

NUNCA mutar un material shared después de asignarlo a varios meshes
(bug histórico del FPS: tint compartido en puertas/props).

NPC shirts por facción (3 NPCs en celda):
  normie → faction-red-world
  tank   → faction-blue-world   (o invertí, pero documentá)
  slim   → faction-yellow-world
Player default → faction-blue-world (o neutro documentado). Tecla opcional
[ ] ciclar shirt del player entre las 3 facciones (demo tokens) — OK si es barato.

Tokens útiles: skin, faction-*-world, wood-prop, metal-prop, metal-gun, wood-haft,
struct-neutral, ammo-box, claim-amber, accent-red, paper-sign, ground.

MANOS / VIEWMODEL / TOOLS (LOOK hand)
-------------------------------------
Contrato presentación: en mano = 3D toyscale (+ pixel si hay grid), NO billboard far.

1) Manos vacías (tool hands):
   - Cajas/skin actuales OK, tint token `skin`.
   - Guardia 1P legible en FOV bajo (como ITER2).

2) Tools montadas en wrist_R (fase showroom):
   Prioridad: pistol, hammer (opcional axe/torch si entra fácil).
   Shape portable (aunque el gen sea local al sketch):

   LOOK_HAND = {
     pistol: {
       id: 'pistol',
       mode: 'layers25d' | 'structBox',
       tokens: { body:'metal-gun', grip:'wood-haft' },
       // gen local: cajas o layers pixel nearest — sin PNG
       hand: { scale: 0.85, pos:[…], rotY:… }  // tip
     },
     …
   }

   meshHandFromLook(id) en el sketch (stub) → Group parentado a toolMount.
   Holster/draw siguen moviendo el MISMO mesh entre wrist_R y hip_R.

3) Escala: viewmodelToWorld ~0.32 (documentá en proposedBody.toolMount).
   La pistola en 3P/NPC debe verse toyscale (~0.2 m), no el FOV gigante de camera.add viejo.

4) IDs canónicos IDENTITY: pistol, hammer, axe, pickaxe, torch, hands, key_golden
   (alias golden_key solo documentado). No inventes pistol_gun.

1P vs 3P
--------
- 1P: sin mesh de cabeza; cámara en joint head (nudge −Z documentado, tip 0.12).
- 3P (V) y NPCs: cabeza+nariz simbólica OK (caja chica), shirt facción legible a 15 m.
- Mismo createBody({ mode:'player'|'npc', bodyType, paletteTokens }).

RIG / ANIM — qué NO tocar de más
--------------------------------
- Character/cápsula del sketch sigue dueño de locomoción en el showroom.
- NO portes un segundo motor de física; portNotes.doNotPort se mantiene
  (stepCapsule sketch, AI stub, Pose Lab, cámara V stub, limp capsule.downFactor).
- Online = streamear poseId string (+ yaw/pos), NO 17 quaternions — reiteralo en portNotes.

ALINEACIÓN ENGINE (documentar en proposed)
------------------------------------------
Actualizá FPS_SKETCH.proposed[]:

  { id:'body-rig-v2', status:'proposed', surface:'playerFeel',
    summary:'BodyRig + COLOR factory + LOOK hand mounts',
    jointIds:[…], sockets:[…], paletteTokens:{…},
    lookHandIds:['pistol','hammer',…],
    identityIds:['hands','pistol','hammer',…] }

  { id:'body-materials-v1', … mapa key skin|shirt|pants|shoe → token + roughness }

  { id:'body-look-hand-v1', … meshHandFromLook stub + viewmodelToWorld }

meta.kind = 'player-body-look-v2'
meta.extends note: base NOTOCAR / sketch-fps-base (no editar NOTOCAR)

AHORRAR TOKENS — NO HACER
-------------------------
- No editar sketch-fps-base-NOTOCAR.html.
- No Firebase, net pose stream real, ES modules, inventario UI, craft tree, map.
- No ragdoll, full IK, finger bones, facial blendshapes, Mixamo.
- No rehacer combat feedback VFX completo (flash stub de muzzle OK).
- No copiar “Props 2D GEMINI” grids enteros; tools = siluetas mínimas tokens.
- No renombrar frozen joint ids ni anatomicalRight a +X.
- Pose Lab / F1 pueden quedar; listalos en doNotPort.

ENTREGA
-------
1) HTML completo v2 (PURPOSE + changelog 5–8 bullets vs sketch-player.html actual).
2) proposedBody con paletteTokens + tool LOOK-hand + portNotes frescos (bodyRig.js ya existe).
3) proposed[] body-rig-v2 / materials / look-hand.
4) Demo: player 1P + tecla V 3P + ≥2 NPCs (bodyTypes + shirts facción distintas).
5) Consola / data-*: data-sketch-body="ok" data-sketch-tokens="ok" data-sketch-look-hand="ok"
6) Nada más.
```

---

## Checklist tuyo al recibir el v2

- [ ] 17 joints + anatomicalRight `−X` intactos  
- [ ] Materials por token; shirts facción distintas en NPCs  
- [ ] 1P: sin cabeza mesh; manos + tool en FOV; holster/draw OK  
- [ ] `meshHandFromLook` (stub) / pistol toyscale en 3P  
- [ ] `proposed[]` con paletteTokens + lookHandIds  
- [ ] portNotes apunta a `bodyRig.js` existente (no “módulo nuevo” a ciegas)  
- [ ] Sin GLB / sin mutar materiales shared  

## Porteo después (nosotros)

- Diff visual → `js/bodyRig.js` `createSkin` / palette (factory).  
- Tools: `meshHandFromLook` real desde `00-look.js` + sockets ya cableados.  
- Faction shirt en spawn NPC / player vía `faction-*-world`.  
- No reemplazar Character locomotion en el mismo PR que el look.

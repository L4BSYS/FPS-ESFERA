# La Grieta — Backlog de ideas vivas

> **Qué es:** lista corta de **ideas de producto aún no cerradas en código** (o solo a medias).  
> La tríada `GAME-STATUS` / `GAME-INTENT` / `GAME-STRATEGY` fue **borrada** (2026-12-28; histórico en git). El norte y lo pendiente viven acá.  
> **Qué no es:** inventario as-is ni estrategia larga. Para look/feel ver [`games/FPS/flavor-status-plus-intent.md`](./games/FPS/flavor-status-plus-intent.md). SoftBrain: [`games/FPS/js/engine/ai/MOTIVE-BIBLE.md`](./games/FPS/js/engine/ai/MOTIVE-BIBLE.md).

**Norte estable (una frase):** país-virtual con piel survival; el FPS es la cara; la web es puente fino (splash → home → JUGAR → capital).

---

## Ya bajó (no reabrir como “idea”)

Tratar como hecho salvo regresión:

### Shell / país in-FPS
- Vía 3 / splash / home corto / JUGAR → capital + `devAuth`
- Soft travel de cuadrantes · N anclas por presencia de tiles
- Mapa / Lore / Billetera in-FPS (bases)
- Diálogo unificado (`LaGrietaDialog`) · máscaras · carteles/tótem lore · `totemModal` retirado
- Capital hub: slots + ventanilla Trámite v1 · menú madre/ESC (labs atrás; tools = admin)
- Flavor intent canónico en `flavor-status-plus-intent.md`

### Economía / HUD / persistencia
- Mini-mercado de capital con economía (2026-12-24): monedas por facción, compra/venta, niveles (`ui/market.js`)
- HUD compacto iconográfico con toggles (prefs `lagrieta_hud_prefs_v1`)
- Cloud progresión Fase 1 (`persist/cloud-save.js`, `players/{uid}`, epoch / Reinicio total) — **pendiente deploy** rules/functions
- Reanudación: lore/diálogo en nube (unión), última posición, equipaje en teleports, teleports de misión desde admin

### Territorio / burocracia
- Piso 4×4 + reclamo (`claimTile`) · expediente pago + cupones · cooldowns server en `reportTerritoryEvent`
- Documentos pasaporte / crédito / mapa papel · teletransportador entre capitales (habilitación + tarifa)
- Muerte con recuperación de mochila en el cuadrante (coop: caído/revivir)
- Ancla = casa de facción · tiles de agua en borde · capitales con mástil + vestuario nocturno
- Región geográfica retirada como identidad · biomas lat/lon + Malvinas · admin Mundo por tabs · monumentos `world/places/`

### Colmena / reclamo (2026-12-27)
- Nodos visibles en tiles reclamados **sin regenerar** hasta liberar el tile
- Obreros cosechan de verdad → stock por casa (`anchor.stock`, localStorage) · retiro en diálogo de casa (misma facción)
- Posturas de colmena en puerta (`setHivePosture`): trabajar / caja / defensa / ataque / amistoso / descanso
- Caja de acopio pixel fuera de la puerta = único `_home` de retorno · herramienta LOOK en toolMount
- Steering local en `moveTo` + ruteo por esquinas · movilización total ante daño a casa/tentáculo

### Look / mundo / código (2026-12-26–28)
- Props bioma + emblemas en LOOK pixel (`layers25d`) · recursos pesados por bioma · anillos estratégicos
- Pisos TileKit 16×16 · props de bioma con collider · colliders de mesh visible en casas/monumentos
- Reloj mundial de cuadrante (RTDB offset, ciclo 5 min) · demo sigue local
- Presencia de jugadores en cuadrante (`quadrant-presence`) + chat de sector (T)
- Limpieza JS: muertos borrados · fusiones `npcs` / `faction-territory` / `net` / `boot` · SoftBrain modular vigente
- Cabina de informes capital (`urban:info_booth_*`): flanco oeste, fachada este; absorbe welcome + leader + `hub.npc` + `hub.ventanilla` plaza → hotspots A/B/C/D; stub NPC; far estático v1
- Tutores cabina `hablar` (2026-12-28): Marito / Alexander / Braian × neutral|amable|hartado → `tutor-portraits.js`; layout centrado 3 bloques + typewriter; árbol ¿Quién sos?/¿Dónde estoy?/¿Qué hago? (sin demo); reclamo corto → cartel D `capital-tramites-*`
- IA Fase 1+2 (2026-12-28): capa `engine/ai/core/` (`actuators` · `tasks` registro · `agent` árbitro único · `heuristic` estrategia · `hiveOrders` cerebro de colmena); perfiles `npc-civilian`/`npc-hostile`/`npc-lab`/`fauna-ambient` declarativos sobre el agente; tentáculos de casa salen de `hiveDirectStep` (wrapper + fallback legacy) y corren por cerebro de órdenes + tareas `hive.order`/`hive.engage`; API global y perfiles preservados
- IA Fase 3+4 (2026-12-28): capa de grupo con pizarra compartida (`core/group.js`: miembros · roles con cupos · reservas con TTL · alertas compartidas · formaciones anillo/línea/cuña/grilla) + adaptador de colmena (`core/hiveGroup.js`: `FactionBrain` ↔ grupo `hive:<anchorId>`, roles, reservas de nodos, alertas de `hiveMarkAlert`, formación de guardias en `defend`); `core/lod.js` (LOD por distancia: cadencia ×2.5/×6 y caché de frame lejano, combate cercano a full) integrado en `agent`; `core/neural.js` (MLP opcional determinista que sólo emite intenciones de alto nivel y cae al cerebro heurístico si no está configurado); hooks con fallback legacy en `faction-territory.js`; manifest 105 scripts, `index.html?v=65`
- Lugares canónicos con servicios (2026-12-30): cada lugar no-capital monta cabina de informes con su personaje (grupo de poder), mercado local de la facción del jugador y cabina de la red de teletransportadores; acceso por destino configurable (sobrecargo + pasaporte/mapa/crédito) en `worldPlaces` vía admin Mundo. Nuevo lugar **Base Argentek** en las Malvinas (Isla Soledad, qc16r38): poder militar, acceso duro (pasaporte + mapa + crédito activo + tarifa alta). Bóveda municipal y puntaje por cosecha siguen en G1/G2.
- Colliders OBB + exclusión de recursos en lugares canónicos (2027-01-01): los meshes de monumento ahora guardan OBB (ejes orientados desde matriz mundo) y el resolver SAT sigue el asset en vez de la AABB inflada por rotación —verificado en Lujania: nave 8×7×12 con AABB 14.3×14, OBB exacta 8×7×12, 38/38 colliders con OBB—. Piezas con base >3.2 m ya no colisionan (techos/vitrales altos). Exclusiones publicadas antes del loadLevel (monumento diag/2+2 + cabina/mercado/teleportador r3.6): scatter, anillo estratégico (radio desde huella), clusters de oleada y barrido post-montaje/post-servicios dejan 0 auto-nodos adentro (42 afuera en la prueba).
- Cofre con la misma plantilla (2026-12-31): cinturón+mochila a la izquierda; a la derecha, detalle con slider de cantidad y el contenido de la caja (o el dispenser). Depositar/retirar por botón respeta la cantidad elegida; doble clic y arrastre siguen moviendo todo el stack.
- UI unificada mochila/mesa (2026-12-31): la mesa usa la misma plantilla que la mochila —cinturón+mochila a la izquierda en su lugar fijo, y a la derecha el anexo: detalle, almacén de la base, fabricar en la mesa, mejoras, dispenser y materiales—. Mismos ids, cero cambios de lógica.
- Árbol Rust (2026-12-31): a mano se sobrevive (hacha, pico, antorcha, venda, mochila básica); la mesa (con pico) abre la construcción —martillo y el resto en la mesa—. Herramientas y mesa repetibles (hasta 3 mesas): podés craftear repuestos para guardar.
- Mesas de trabajo persistentes (2026-12-31): máximo 3 por jugador, registradas en el perfil (local + nube) con posición, HP, mejoras y contenido del cofre; al morir se puede reaparecer en cualquiera desde el menú de muerte (sin mesas: la capital). En la UI de la mesa, depositar elige destino (cofre de mesa vs cofre vecino, sin desborde automático) y un slider mueve cantidades exactas.
- Santuarios faccionales + Pandora financiera (2026-12-30): nicho en cada capital (Efita/Jebús/el Guachito, tamaño cabina Argentek) conectado con los tiles reclamados en Lujania — a más tiles, mayor radio de aura sobre las casas territoriales: cura NPCs del bando y la casa resiste hasta -40% de daño. Los mercados regionales ajustan precios según Pandora: la facción predominante vende hasta +50% y compra hasta -20%.
- Limpieza de salas coop (2026-12-31): al loguearse, cada cliente purga salas muertas (ended >1h, lobby abandonada >24h, partida con hostSeen >6h; nunca la sala propia) y las reglas solo permiten borrar salas en esos estados. La salida normal ya borraba la sala; quedaban las huérfanas por cierre abrupto del host.
- Limpieza RTDB automática (2026-12-31): chat y emotes ya no acumulan para siempre — cada cliente purga los push de más de 1 hora al suscribirse y cada minuto, y las reglas solo permiten borrar mensajes viejos. Las poses/meta ya se sobreescribían por clave y se borraban al salir.
- Combat Lab 1v1 puños — pasada 1 (2026-12-31): guardia del rival reactiva al windup del jugador (`_meleePending` + rango + frente, prob. por distancia, sin dado aleatorio — ya global vía stack de puños) · overlay azul `#staminaOverlay` por demanda sin recurso (puño soft, guardia imposible, bloqueo cansado, sprint en 0 throttleado) vía `flashStaminaOverlay` (ya global). Golpe y guardia del jugador sin cambios (validados).
- Paridad total lab↔mundo (2026-12-31): en 1v1/4v4 el rival nace como hostil común — sin marca de lab, sin números propios (velocidad base de mundo 2.5×personalidad, visión 18 con cono/LOS/oído reales, daño 8×personalidad, investigar última posición, huída global). El conteo de victoria pasó a `labTeamId`. Spawn: el rival ahora nace mirando al centro (`slot.rot` en `combatLabSpawnOneAtSlot`, igual que el jugador) — sin esto nacía con yaw 0, el jugador quedaba fuera de su cono y su intención por defecto era vagar hasta la pared. Persecución ruteada (2026-12-31): las dos persecuciones violentas (puños y a distancia) ahora locomocionan vía `actuatorGoTo`/`moveTo` — waypoint de esquina cuando el segmento al foco cruza una AABB, sonda de paso libre y watchdog anti-atasco ya existentes — en vez de avance directo + evasión local. Reutiliza el stagger ~150ms y el gate >3m del actuador; sin pathfinding nuevo. Gate de proximidad intrínseco de `moveTo` (default 4.5m a la caja inflada, override opt-in por caller): el waypoint recién se calcula cuando el obstáculo está cerca — antes el segmento se testeaba a cualquier distancia y el NPC curvaba desde lejos (omnisciente). Vale para todo destino vía actuador: persecuciones, vagar civil, investigar, retornos a hogar y deliveries de colmena. Fix sonda de paso libre (`_steerYawFor`): las cajas-piso (top ≤ pies+0.36) ya no cuentan como bloqueo — el suelo de ~184m contenía siempre el punto sondeado y forzaba yaw lateral ±0.85 permanente (curva constante), defecto latente del steering que la persecución ruteada expuso. Investigate conserva su locomoción propia por ahora. Corrección melee>ranged (2027-01-01): `runEngageHostile` ya no entra a puños por tener el flag activo (spawnRobot lo activa en todos) — puños solo si melee-only, cargador seco o banda corta (≤reach×1.12); el armado a distancia usa la rama ranged, y el disparo a foco NPC se habilita con `ctx.aware` (inDetect) sin depender del LOS contra el jugador.
- Mock Captura en Combat Lab (2027-01-01): modo `captura` 4v4 con 2 casas-ancla (la tuya + rival random ≠ tu facción), luchadores como tentáculos de su casa (cerebro de colmena real), tu casa en amistoso al arrancar (la rival SIN forzado: colmena de mundo con disparadores de guerra activos), diálogo `lab.house` reducido a Defensa/Ataque/Amistoso en tu casa, respawn de caídos en casa mientras siga en pie (tick 4s), victoria = casa rival + equipo rival muertos (misma lógica que 4v4v4). 4v4v4 conserva su identidad de lab. Playtest pendiente: comportamiento de tentáculos en arena sin tiles/nodos y reacción de la casa rival. Foco-ancla corregido (2027-01-01): `selectFocus` no elige la casa mientras haya defensores vivos a ≤8m, y el foco-ancla se remapea a superficie (el centro era inalcanzable tras el collider y el NPC empujaba la pared sin pegar).
Wander hostil acotado (2026-12-31): el Wander por defecto del perfil hostil pasó de deriva continua a ciclo escaneo corto (~0.7–1.2s, estado idle) → destino 6–10m validado contra AABBs (clamp a hogar si existe) → escaneo, con rescate por atascado (1.5s) y timeout de trayecto (7s) — sin avance permanente ni grind contra paredes. Rotación de `moveTo` escalada por tiempo (3.2 rad/s vía `opts.dt`; callers sin dt usan fallback 1/60). Civiles/fauna/colmena no se tocaron. Playtest pendiente: ritmo del escaneo y detección por barrido. Excepción: 4v4v4 con bases conserva identidad de lab (caza de bases es estructura del modo). El kiteo a velocidad de mundo queda pendiente a propósito: si 5.6 valida en lab, se porta tocando el default global.
- Casas de tile capital con collider orientado (2026-12-31): cada casita por tile de capital (`buildCapitalTileHouse`, `quadrant-tiles.js`) ahora colisiona vía proxy OBB clon del cuerpo principal (hijo de la casa, hereda rotación/escala) resuelto por SAT en `character-base.js` — el sólido sigue la dirección del prop en vez de la AABB mundo inflada (esquinas vacías al rotar 45°). La AABB cacheada queda sólo como broadphase.
- Colliders — pasada sistémica (2026-12-31): resolver con preferencia por eje de entrada (posición pre-move) + rama de suelo activa (era `_lastPenetrationDepth`, jamás asignada) + substeps ≤0.12m anti-tunneling en `character-base.js`; AABB de puerta refrescada tras rotar/escalar en los 5 callers (`refreshDoorColliderBox`: arena sellaba el gap con caja pre-escala 1.6×1.2 en vez de 6×3.2 — se cruzaba el muro por el costado); LOD LOOK refresca su AABB al rotar hacia cámara; sin doble registro grupo+proxy en carteles/tótems/mesas y sin caja envolvente en escaleras LOOK (eran bloque sólido in-inclinable). Pendiente playtest: segmentar caja-footprint de gov/cabina/mercado/teleporter/santuario por paredes. Portal gov sin túnel (2026-12-31): `setPortalColliderSize` acota el collideMesh portal a tamaño mundo (arena 4.4×6×1.2, tutorial/oficina ídem) — antes la escala ×17.5 sobre la caja base 1.2 dejaba un túnel de ~21m frente al municipio que bloqueaba la plaza y disparaba "E Cruzar → Oficina" desde lejos. Reconversión final: la caja portal salió de `collidableObjects` (noCollide) y el trigger E/prompt es la hoja visual de la fachada (`doorMesh` 2.6×3.2 raycast-only, `doorRoot` = grupo portal para el viaje) — se camina hasta la puerta y se presiona E, sin caja invisible en la plaza. Espejo oficina→plaza (2026-12-31): misma cirugía en `office-building.js` — caja portal fuera/noCollide; trigger en el panel-hoja del vano SALIDA (`exitDoorMesh`, sólido como puerta cerrada, `doorRoot` = portal de salida); al salir del pocket se deregistra vía `_pocket.colliders`.
- Presupuesto de red tunable sin redeploy (2026-12-30): `PRESENCE_CONFIG` por capas en quadrant-presence — perfiles eco/standard/smooth, ajuste local persistido (panel F2: Hz de publicación, radio de interés, delay de interpolación, heartbeat) y override remoto por RTDB `worldSettings/presence` (solo admins, setup único en consola). RTDB Spark: 100 conexiones simultáneas y 10 GB/mes de descarga como techos.
- Presencia con cuerpos y emotes (2026-12-30): los remotos del cuadrante pasan de cápsula a BodyRig con camiseta de facción, pose de marcha/sprint y pistola enfundada/en mano (toolState en el payload, compatible); emotes wave/cheer por canal RTDB, burbuja de chat sobre el nametag e inspección de jugadores cercanos (I). RTDB Spark: 100 conexiones simultáneas y 10 GB/mes de descarga como techos.
- Cuenta de crédito y bóveda (2026-12-30): la línea de crédito ahora es cuenta en la ventanilla 3 — depositar moneda local salda deuda y deja saldo a favor usable en esa moneda; retirar devuelve a la billetera. Cada movimiento reporta a `factionVault/{facción}` (callable `reportVaultMovement`, espejado en `influence/current` como `vault_<facción>`). La Guarida del Gato cambia monedas entre facciones con cotización según influencia del sector (la moneda del bando predominante rinde hasta +25%).
- Máquina Argentek + mercaderes (2026-12-29): `world/teleporter-building.js` (misma cabina, 3 estados: parcheada · impecable · improvisada) en la plaza; máquina y mercado pasan a `hablar` con retratos (`assets/plaza-portraits.js`) y datos en vivo (habilitación, requisitos, saldo, ofertas); vendedores Doña Rosa · Valeria · Tito
- Limpieza de huérfanos (2026-12-28): 56 archivos sin referencias borrados (`public/AssetBundles/*`, `public/css/timeline.css`, `public/_admin/configuration.html`, `.xcf`/flechas activas de `games/intro/images`, 41 imágenes viejas de `public/images`); 0 referencias colgantes; se conservan las pantallas legacy aparcadas (`historia.html`, `juegos.html`, `mecenas.html`, `modules/mercadopago_subscripcion.html`)

---

## Ideas vivas (evaluar una a una antes de implementar)

Cada ítem: **mantener** · **aparcar** · **matar**. Por defecto: *mantener*.

### A · Claridad de sesión

| ID | Idea | Notas |
|----|------|--------|
| **A1** | Chip / modo visible **Demo vs Territorio** | Sin `fpsSessionMode` en código. |
| **A2** | Tip corta 1ª vez en cuadrante | “El piso son 16 tiles…” |
| **A3** | Redirect raíz → FPS (Fase B) | Hoy CTA fuerte alcanza. |

### B · Capital / plaza (más allá del mock)

| ID | Idea | Notas |
|----|------|--------|
| **B1** | Casa / refugio con **curar HP** | Hay mesh; falta verbo curar. |
| **B3** | Taller / laburo → **plata** | Ventanilla ya cobra trámites; falta laburo como trabajo. |
| **B4** | NPCs con rutinas básicas | Empleado ventanilla + vecino idle ya existen; faltan colas/rutinas. |
| **B5** | Packs flavor por capital (SFX/VFX/props) | Director copy ya; packs gordos no. |

### C · Territorio / mapa

| ID | Idea | Notas |
|----|------|--------|
| **C1** | **Construir** solo post-reclamo (regla UX) | Reclamo existe; formalizar “build después”. |
| **C2** | Mini-mapa personal vs mapa sitio | M in-FPS existe; copy/contrato pendiente. |
| **C3** | Tras capturar, consecuencia clara **in-FPS** | Pintura piso sí; feedback país más fuerte. |
| **C4** | Huella perfil → peso en puja del sitio | No cableado 2-ways. |

### D · Identidad / trámites

| ID | Idea | Notas |
|----|------|--------|
| **D1** | Ventanilla **escribe** perfil del sitio (2-ways) | Perfil local mochila sí; sitio aún lectura (DNI). |
| **D2** | Trámites pasaporte / crédito / mapa | **v1 hecho.** Pendiente: saldar deuda + pagos server-side (G1/G2). |

### E · País / absorción (vía 3 restante)

| ID | Idea | Notas |
|----|------|--------|
| **E1** | Perfil / facción más profundo in-FPS | Billetera + lore parcial. |
| **E2** | Comunidad sitio desde FPS | Chat de **sector** ya bajó (H2); comunidad/web chat del hub aún aparte. |
| **E3** | Retiro gradual del hub legacy | Cuando E1–E2 maduren. |

### F · Aparcados este ciclo

| ID | Idea | Estado |
|----|------|--------|
| **F1** | Avatar / foro fuerte | Aparcado |
| **F2** | Mercado sitio gordo / Mecenas / CheMario al frente | Aparcado |
| **F3** | Rehacer salidas “Volver a La Grieta” | Aparcado — alcanza el actual |
| **F4** | Biblia / brújula / prop mapa físico in-world | Aparcado / nice-to-have |
| **F5** | P.U.T.O. in-FPS | Admin web hoy |

### G · Burocracia / teletransporte (v1 bajada; pendientes)

| ID | Pendiente | Notas |
|----|------|--------|
| **G1** | Cobertura server-side de pagos | Moneda/documentos aún cliente; falta billetera validada por CFs. |
| **G4** | Semilla de habilitación | Primera renovación la paga un miembro de la facción. |

---

## Línea viva — próximos pasos

1. **Rotar la clave de servicio en GCP** (urgente): estuvo en historial git; archivo local aún puede existir. Ya fuera de repo/deploy zip; falta revocar/rotar en Google Cloud.
2. **Deploy + playtest** oleada persistencia/territorio: `firebase deploy --only firestore:rules,functions` · expediente → reclamo + cooldowns · docs + teleporter · `players/{uid}` · reset admin ± Reinicio total · presencia + chat T · muerte pausada · móvil (toque acción / HUD).
3. **A1** Chip Demo vs Territorio.
4. **Billetera verificable por servidor** (G1, para que la bóveda no dependa de reportes del cliente).
5. **B3 + B4** Laburo + rutinas de plaza.
6. Supervivencia real (drenaje energía/hambre) o quitar el chip ⚡.
7. Coop: mercado / teletransporte / cuerpos remotos (`onlineBody`) en superficies hoy locales.
8. Cierre de campaña `mundo-3` (win condition).
9. Tests emulador `reportTerritoryEvent` / `renewTeleporter` (requiere Java).

---

## Cómo usar este archivo

1. Antes de un feature: mirar la tabla → ¿sigue vivo?
2. Si se implementa: mover a “Ya bajó” (**una línea**).
3. Si se descarta: tachar o mover a F con “matar”.
4. Feel / art → `flavor-status-plus-intent.md`. Motives IA → `MOTIVE-BIBLE.md`.

---

*Creado 2026-12-23 al retirar la tríada. Tríada borrada del árbol 2026-12-28. Actualizar al cerrar o aparcar ítems.*

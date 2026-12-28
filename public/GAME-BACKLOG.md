# La Grieta — Backlog de ideas vivas

> **Qué es:** lista corta de **ideas de producto aún no cerradas en código** (o solo a medias).  
> Reemplaza la tríada `GAME-STATUS` / `GAME-INTENT` / `GAME-STRATEGY` (retirada 2026-12-23): mucho de aquello ya bajó al refactor FPS (shell vía 3, diálogo, capital hub, tiles/reclamo, soft travel, menú).  
> **Qué no es:** inventario as-is ni estrategia larga. Para look/feel ver [`games/FPS/flavor-status-plus-intent.md`](./games/FPS/flavor-status-plus-intent.md).

**Norte estable (una frase):** país-virtual con piel survival; el FPS es la cara; la web es puente fino (splash → home → JUGAR → capital).

---

## Ya bajó (no reabrir como “idea”)

Tratar como hecho salvo regresión:

- Vía 3 / splash / home corto / JUGAR → capital + `devAuth`
- Soft travel de cuadrantes · N anclas por presencia de tiles
- Mapa / Lore / Billetera in-FPS (bases)
- Diálogo unificado (`LaGrietaDialog`) · máscaras · carteles/tótem lore/ficha Lore · `totemModal` retirado
- Capital hub: slots + ventanilla Trámite v1 (input / confirmar / Ver DNI / archivo)
- Piso 4×4 por facción + gesto de reclamo (`quadrant-tiles` / `claimTile`)
- Mini-mercado de capital **con economía** (2026-12-24): monedas por facción, vender recursos del afuera, comprar herramientas/munición/mejoras, niveles de mercado (`ui/market.js`)
- HUD compacto iconográfico con toggles (2026-12-24): vida/energía/aguante, moneda + recursos, persistido en `lagrieta_hud_prefs_v1`
- **Persistencia cloud de progresión (Fase 1, 2026-12-25; pendiente deploy de rules/functions):** colección `players/{uid}` (un doc: perfil de mochila/monedas/documentos + contadores locales `statsClient` + contadores verificados `statsServer` que suma `reportTerritoryEvent`). Sync local-first con flush diferido (90 s) y en eventos; `worldMeta/current.epoch` invalida saves viejos. Panel Mundo del admin: checkbox «Reinicio total» en el reset existente — sube la época y purga `players` en batches. Módulo `persist/cloud-save.js`
- **Persistencia completa + reanudación (2026-12-25):** flags de lore y de diálogo sincronizadas a la nube (fusión por unión, nunca se pierde una lectura), última posición jugable persistida y reanudable (JUGAR vuelve donde estabas si es reciente), el equipaje viaja con vos en los teletransportes normales (puertas, admin por mapa y entre capitales), y teletransportadores de misión configurables desde los lugares canónicos del admin (preset básico/armado + tarifa, prop in-FPS en su cuadrante)
- **Territorio reclamado: stock finito cosechado por la colmena (2026-12-27, reemplaza el ocultamiento):** los nodos quedan visibles en tiles reclamados pero no regeneran mientras dure el reclamo (al liberarse, vuelven a renovar). El obrero de la casa cosecha de verdad (mime con daño al nodo, bulto visible branch/pebble/scrap) y al volver entrega a `anchor.stock`: beneficio tangible del reclamo, retirable en la puerta de la casa (diálogo house_visit, solo misma facción). La búsqueda de nodos prefiere el tile propio, penaliza tiles ajenos y reparte objetivos entre obreros. Roles: todo melee cosecha si hay nodos (descanso solo sin stock en el tile), el ranged patrulla los tiles reclamados de su facción (centro+esquina por tile, firma de owners para regenerar); la puerta suma posturas de colmena reutilizando los comportamientos existentes —trabajar, llamar a todos a la caja, defensa (guardia+patrulla), ataque (movilización al rival más cercano), amistoso (sin cazar ni scan de guerra hasta que expire o ataquen la casa) y descanso— vía `setHivePosture` (menú agrupado Colmena/Recursos con íconos, encabezados no clickeables y línea de postura vigente; EngageThreat solo con foco válido —sin foco, la caza camina a su objetivo— y ataque con fallback al tile enemigo más cercano; radio de guerra dinámico hasta el objetivo —el fijo de 34 m frenaba la caza en el anillo y jamás alcanzaba una casa rival lejana— con re-movilización automática si la postura ataque sigue activa al expirar la guerra, controlador directo sin SoftBrain para tentáculos (un solo árbitro: herido > combate con foco válido > orden de la colmena) y liberación del estado `chasing` cuando la caza no tiene foco (el tick se inhibía en estados de combate y quedaba congelado a mitad de camino)); la entrega además corre en barrido del tick del cerebro y tiene prioridad sobre el recoil de alerta cuando hay carga (ese recoil le robaba el tick a la entrega y los dejaba orbitando la puerta); daño concreto del jugador a un tentáculo moviliza a toda la colmena contra él aunque sea de la misma facción, hasta que la guerra expira; el movimiento ganó steering local en `moveTo` (sonda de paso libre cada ~150 ms con giro suave + watchdog anti-atasco con desvío alternado —el snap-yaw viejo anulaba la evasión y clavaba a los NPCs contra casas/nodos) y el obrero aborda el nodo por el borde de su collider con aproximación directa final, cosecha unidades proporcionales al daño con ritmo humano (~5 s por viaje de 10 unidades: golpes débiles y cadencia lenta, el pool del nodo no cambia) y el stock es por casa (quadrant+facción, persistido en localStorage): sobrevive a la mudanza/recreación del ancla, un quadrant virgen nace en cero y al volver a un quadrant la casa reaparece en el centroide de sus tiles reclamados con su stock (la caja recreada ya nace con el nivel correcto) y cada casa de reclamo lleva su luz de facción como las capitales: farol de sodio Peronia, LED frío Chetos y fogata Franja, con intensidad según oscuridad ambiente y flicker en el fuego y su movimiento rutea por esquinas cuando el segmento cruza un AABB grande (el steering lo desviaba alrededor del propio nodo y nunca cosechaba), con blacklist temporal del nodo inalcanzable (excluido de la búsqueda de ese obrero, corte a los ~3,5 s sin progresar y expansión a 30 m si no hay nodos a 20 m), caja de acopio física pixel fuera de la puerta (corrida a un lado, 3 niveles visibles según stock) como único punto de regreso: esfera de depósito de 5 m alrededor del centro de la caja (se entra desde cualquier lado y deposita al cruzar el borde, sin tocar el asset; esfera wireframe visible solo con `?debugWork=1`; el regreso detecta si el segmento cruza la huella y rutea por el patio con steering —directo solo con paso libre—, el watchdog ya no alterna lado en cada stall, y al depositar la orden de regreso se suelta para reasignar trabajo al instante (sin quedar en descanso pegado si el mime falló al arrancar una vez, y sin rutear alrededor de la propia caja cuando el obrero parte desde su zona)), el `_home` de cada tentáculo se reapunta a la caja (spawn + barrido), así alerta, heridos, guardia, leash y regreso van solo a la caja —nada apunta a la puerta— —sin depender de la rama returnHome— con aproximación directa final (la puerta pegada a la pared era inalcanzable desde atrás y el steering orbitaba el punto), herramienta visible (hacha/pica LOOK en el toolMount del cuerpo; el mime se autocancelaba tras el primer 'use' porque su propio swing/use marca combatBusy —excepción para overlays propios—) y histéresis anti-flicker en el enfunde/desenfunde del arma; la puerta de la casa suma «enviar a la colmena a trabajar» (orden manual inmediata, solo misma facción); el diálogo de la casa quedó enganchado al ancla-casa y muestra la línea «Acopiado en la casa: N madera · N piedra · N metal». En capitales no se siembra nada: solo naturaleza/decoración
- **Props pixel LOOK y distribución lógica de recursos (2026-12-27):** los props de bioma y el emblema de tile dejaron de ser geometría smooth: ahora son pixel props `layers25d` con el formato del catálogo LOOK (grillas ASCII + paleta corta + sin suavizado vía `makeMergedPixelLayers`/`makePixelTextureFromGrid`; árbol/roca/casa/hongo salen del propio catálogo `decor:*`, el resto son defs locales tuft/flor/arbusto/roca/tronco/cactus/nieve y planos pixel charco/grieta/nieve), con colliders en los sólidos. La generación de recursos (`generateWorldResources`) ahora pesa el tipo dominante por bioma del tile (selva→madera, sierras/andes/puna→piedra/metal, conurbano→metal…), el relleno dejó de ser madera fija, y hay anillos estratégicos garantizados con los 3 recursos + sueltos en el spawn, tras montar cada monumento canónico (`ensureStrategicResourceRing`) y alrededor de cada monumento canónico (las capitales quedan sin recursos: solo naturaleza/decoración). Pendiente de playtest visual
- **Tiles TileKit y props de bioma con collider (2026-12-27):** el piso de cada tile usa el formato `tiles_biomas.html` — textura pixel 16×16 por tipo con 4 variantes (base + sellos), palette derivada color/accent del catálogo y manchas de mundo por shader para disimular la repetición — debajo del tinte de control de facción (que no cambió). Cada bioma además siembra props 3D chicos según sus capas del formato (tufts, flores, arbustos, piedras, troncos, charcos, grietas, nieve): los sólidos (arbusto/roca/tronco y el emblema principal) tienen collider con AABB cacheada para jugador y NPCs, con limpieza al reaplicar tipos; las mini-casas de capital pasaron de caja fantasma a colliders de sus partes visibles (se registran al mostrarse). Los nodos de recurso ya eran sólidos. Pendiente de playtest visual en navegador real
- **Colliders visibles y guerra de facciones (2026-12-27):** casas de facción y monumentos ya no usan caja fantasma de huella completa — cada mesh visible es su propio collider con AABB cacheada (se llega hasta la pared real y los NPCs pegan contra lo visible); spawns de territorio salen fuera de la huella de la casa y lejos de recursos (centro, borde y escape perpendicular si un recurso está frente a la puerta), y el descanso del roster también respeta la huella. Daño a la casa con atacante identificado (melee/bala/attackFocus) + daño rival a un tentáculo o muerte aliada disparan movilización total: mood combat, hunt a todo el roster con radio amplio, refuerzo por tick a spawns tardíos y barrido que detecta rivales peleando cerca de casa (incluido contra el jugador de la misma facción). La vista común sin daño previo sigue siendo hunt individual
- **Limpieza de archivos JS (2026-12-27):** borrados los muertos (`influenceClient.js` —apuntaba a una CF de scores inexistente—, `neuralnet.js` archivado reemplazado por SoftBrain, `persist/cloud.js` sin consumidores) y fusionados por propósito: `engine/npcs.js` (clase NPC + presencia + spawns), `world/faction-territory.js` (+hive adentro), `online/net.js` (+config), `boot/boot.js` (+init). El subsistema IA (`engine/ai/`, SoftBrain modular por fases) queda como está: es el diseño vigente, no suelto
- **Región eliminada como identidad (2026-12-26):** el mapa y el admin ya no muestran regiones geográficas viejas ni tintan tierra sin reclamar: lo no reclamado se lee neutro/sin dueño (las capitales siempre muestran su control total) y la ficha de sector describe solo estado real de control. Los lugares migraron a coordenada absoluta `t` (las bandas históricas quedan solo como compatibilidad para overrides viejos, invisibles)
- **Biomas por defecto y Malvinas (2026-12-26):** clasificador lat/lon→bioma en `worldMap.biomeForLatLon` (selva misionera, chaco, puna, cordillera, sierras, espinal, delta, litoral, pampa, estepa patagónica, turba malvinera) usado al sembrar tiles cuando no hay mapa base publicado por admin (lo publicado manda). Islas Malvinas agregadas como polígonos del perímetro en cliente y servidor en paridad: tiles de tierra en qc15r38/qc16r38/qc17r38, océano sigue agua sin siembra
- **Admin modular + datos honestos (2026-12-26):** Mundo organizado en tabs por acción (Mapa/sector, Lugares, Capitales, Guardados, Mantenimiento); lugares canónicos ubicables con clic en el mapa (lat/t/región derivados + preview de cuadrante); el editor siembra biomas reales por defecto vía el clasificador lat/lon (Malvinas incluidas) y la propiedad de cuadrante solo cuenta tiles reclamados (puntos > 0) —sin reclamos, neutral; las capitales siempre muestran control total
- **Monumentos de lugares canónicos (2026-12-26):** cada punto de poder no-capital tiene su archivo en `world/places/` (base compartida + un módulo por lugar con su monumento procedural) y el campo `script` del lugar (reemplaza al `game` histórico; editable en el admin) decide cuál se monta en su cuadrante
- **Ancla-casa y tiles de agua (2026-12-26):** el ancla de facción en cuadrantes es ahora la casa de la facción (con cartel de banda; en capitales reemplaza también a la casa decorativa por deduplicación), y los tiles fuera del perímetro se pintan como agua sin recursos ni assets sembrados: son el borde del mundo explorable. En capitales, el ancla central es un mástil alto con bandera (spawn de defensores) y los mini-tótems inactivos por tile son casitas de facción sin spawn. Las capitales además tienen vestuario nocturno por facción (`world/capital-dressing.js`): Peronia sodio amarillo + paredones de ladrillo/chapa, Cheto Hills LED + hormigón + alambrado electrificado, Villa Esperanza fogatas tenues + basura perimetral; el piso de tiles dejó de ser material básico (ya no brilla solo de noche)
- **Muerte con recuperación (2026-12-25):** al morir en un cuadrante soltás la mochila con inventario y cinturón en ese lugar (persistente entre sesiones, E para recuperar) y reaparecés en tu capital con la mochila vacía. En coop no aplica (rigen caído/revivir)
- **Integridad territorial + burocracia (2026-12-25):** reclamo de tile y captura de ancla exigen **expediente territorial pago** en la ventanilla de tu municipalidad (150 de tu moneda, 3 cupones de reclamo como ítem de mochila (se gastan al reclamar), canal de 3 s sobre el tile); el servidor aplica **cooldown entre capturas (60 s), candado del tile recién capturado (2 min) y cooldown de defensa (5 min)** dentro de la transacción de `reportTerritoryEvent`. Documentos **pasaporte / crédito / mapa papel** emitibles en ventanilla (pagos con saldo o línea de crédito, deuda en el perfil). **Teletransportador** entre capitales: prop terminal en cada capital, requiere pasaporte + mapa papel + **habilitación vigente de la máquina** (`quadrants/{capital}.teleporter.validUntil`, renovable por un miembro de la facción vía `renewTeleporter`, 30 días), tarifa según distancia en moneda de la capital de origen. Billetera muestra el estado de los documentos
- Menú madre/ESC reordenado (labs atrás; tools construir = admin)
- Flavor intent canónico en `flavor-status-plus-intent.md` (art)

---

## Ideas vivas (evaluar una a una antes de implementar)

Cada ítem: **mantener** (sigue valiendo) · **aparcar** · **matar**.  
Por defecto: *mantener* hasta que digamos lo contrario.

### A · Claridad de sesión

| ID | Idea | Notas |
|----|------|--------|
| **A1** | Chip / modo visible **Demo vs Territorio** | Ex-STRATEGY 0.B. Sin `fpsSessionMode` en código. |
| **A2** | Tip corta 1ª vez en cuadrante | “El piso son 16 tiles…” |
| **A3** | Redirect raíz → FPS (Fase B) | Ex-0.A.3; hoy CTA fuerte alcanza. |

### B · Capital / plaza (más allá del mock)

| ID | Idea | Notas |
|----|------|--------|
| **B1** | Casa / refugio con **curar HP** | Hay mesh/casa; falta verbo curar. |
| **B3** | Taller / laburo → **plata** | Copy NPC lo menciona; sin loop. La ventanilla ya opera trámites pagos (2026-12-25), falta el laburo como trabajo. |
| **B4** | NPCs con rutinas básicas | Patrol hive ≠ cola ventanilla / idle puesto. El empleado de ventanilla ya es un cuerpo visible con idle que mira al jugador y abre el trámite (2026-12-25); el vecino de plaza también es cuerpo idle, y los empleados caminan de su silla a la ventanilla al atender (vuelven al cortarse la atención). Rutinas/colas siguen pendientes. |
| **B5** | Packs flavor por capital (SFX/VFX/props) | Director copy ya; packs gordos no. |

### C · Territorio / mapa

| ID | Idea | Notas |
|----|------|--------|
| **C1** | **Construir** solo post-reclamo (regla explícita UX) | Reclamo existe; formalizar “build después”. |
| **C2** | Mini-mapa personal vs mapa sitio (dos capas claras) | M in-FPS existe; copy/contrato pendiente. |
| **C3** | Tras capturar, consecuencia clara **in-FPS** (no solo toast) | Pintura piso sí; feedback país más fuerte. |
| **C4** | Huella perfil → peso en puja del sitio | INTENT viejo; no cableado 2-ways. |

### D · Identidad / trámites

| ID | Idea | Notas |
|----|------|--------|
| **D1** | Ventanilla **escribe** perfil del sitio (2-ways) | Hoy escribe el perfil local de la mochila (documentos/expediente/deuda); el sitio sigue siendo solo lectura (DNI). |
| **D2** | Más trámites (pasaporte / crédito / mapa papel) vía Dialog | **Hecho v1 (2026-12-25):** emisión paga en ventanilla + estado en billetera. Pendiente: saldar deuda de crédito con ventas de mercado y verificar pagos del lado del servidor (requiere billetera cloud). |

### E · País / absorción (vía 3 restante)

| ID | Idea | Notas |
|----|------|--------|
| **E1** | Perfil / facción mínimo nativo más profundo in-FPS | Billetera + lore parcial. |
| **E2** | Comunidad / chat desde FPS | Aún web. |
| **E3** | Retiro gradual del hub legacy | Cuando E1–E2 existan. |

### F · Aparcados este ciclo (ex-D6 / salidas)

| ID | Idea | Estado |
|----|------|--------|
| **F1** | Avatar / foro fuerte | Aparcado |
| **F2** | Mercado sitio gordo / Mecenas / CheMario al frente | Aparcado |
| **F3** | Rehacer salidas “Volver a La Grieta” (0.E/0.F) | Aparcado — alcanza el actual |
| **F4** | Biblia / brújula / prop mapa físico in-world | Aparcado / nice-to-have |
| **F5** | P.U.T.O. in-FPS | Admin web hoy |

### G · Burocracia / teletransporte (v1 bajada 2026-12-25)

| ID | Pendiente | Notas |
|----|------|--------|
| **G1** | Cobertura server-side de pagos | La persistencia ya bajó (`players/{uid}`, 2026-12-25), pero moneda/documentos siguen siendo del cliente: el servidor no puede verificar saldo ni reembolsos. Falta billetera validada por CFs (ver línea viva 4). |
| **G2** | Saldar deuda de crédito | Hoy la deuda solo crece al pagar; falta repago con ventas de mercado o en ventanilla. |
| **G3** | Máquina 3D dedicada | La máquina de teletransporte es un prop terminal de diálogo; falta su mesh dedicado. Los trámites ya se atienden adentro de la oficina: tres empleados sentados en sus estaciones (ventanillas 1/2/3 por tema), con humor por facción que abre o excusa la atención, y campanillas de mostrador por ventanilla cuya insistencia necesaria depende del humor (atento 1, ocupado 3, café 4) (2026-12-25). |
| **G4** | Semilla de habilitación | Ninguna máquina trae habilitación de fábrica: la primera renovación la paga un miembro de la facción de esa capital. |

### H · Mundo compartido en vivo

| ID | Idea | Estado |
|----|------|--------|
| **H1** | Presencia visible en cuadrante | **Implementado (2026-12-25) + fase económica (2026-12-26):** `host/quadrant-presence.js` publica pose empaquetada `[seq,x10,y10,z10,yaw16,estado]` (meta nombre/facción separada, una vez por celda) en RTDB `quadrantPresence/{qid}/cells/{cell}/players|meta/{uid}`, suscribiendo solo celdas de 20 m vecinas (3×3); render con buffer de interpolación (delay 130 ms), marcha procedural, sombra de contacto y fade por distancia (patrón `netAvatar`). `onDisconnect` borra; la limpieza del admin borra el árbol entero. |
| **H2** | Chat de sector en cuadrante | **Implementado (2026-12-25):** `quadrantPresence/{qid}/chat` (push con ServerTimestamp, reglas auth+140 caracteres), panel propio con T para abrir/cerrar (sale y recupera pointer lock), últimos 30 mensajes. |
| **H3** | Mundo asíncrono compartido + reloj común | **Ya existe:** tiles/influencia en Firestore + progresión cloud por jugador + última posición. **Reloj mundial (2026-12-27):** en cuadrante el ciclo día/noche se deriva de la hora de servidor RTDB (`.info/serverTimeOffset`, cero escrituras) anclada a época fija, ciclo de 5 min: todos ven el mismo cielo; la demo conserva su ciclo local. `window.__lagrietaWorldClock` queda para eventos futuros sobre el mismo tick. |

---

## Línea viva — orden sugerido de próximos pasos

1. **Rotar la clave de servicio en GCP** (manual, urgente): `serviceAccountKey.json` existió en el historial git (commit `f58e48d`) y el archivo sigue en disco local. Ya quedó fuera del repo y del zip de deploy (`firebase.json` + `.gitignore`); falta revocar/rotar la clave en Google Cloud.
2. **Deploy + playtest manual de la oleada 2026-12-25** (sin Java no corrió el emulador): `firebase deploy --only firestore:rules,functions` · sin expediente el marcador no reclama · emitir expediente en ventanilla y reclamar 1 tile (canal 3 s) · intentar segundo reclamo inmediato (toast de cooldown del servidor) · pasaporte + mapa + renovación de máquina → teletransportar a otra capital · verificar en Firestore que se crea `players/{uid}` con perfil/contadores · reset del admin **sin** tildar jugadores → al reconectar la época fuerza cero · reset **con** «Reinicio total» → colección `players` vacía · flags de lore/diálogo sobreviven al reload y a otro dispositivo · teletransporte entre capitales: el inventario y el cinturón llegan intactos · JUGAR reanuda en la última posición · teletransportador de misión (admin: lugar con destino+preset) deja el equipaje precargado al llegar · con dos clientes en el mismo cuadrante: se ven las cápsulas con nombre y el chat de sector (T) llega al otro · menú de muerte: juego pausado detrás, ESC no destraba, sin botón Reiniciar · en móvil: el prompt 👆 y el botón de acción abren puertas/diálogos al primer toque, sin cartel de misión ni banner superior por defecto, y el resaltado ámbar del tile/cuadrante actual apagado salvo toggle «Resaltar mi tile» en Opciones HUD. Loading inicial hasta que el mundo carga (sin caída al spawnear).
3. **A1** Chip Demo vs Territorio (único pendiente de claridad de sesión).
4. **Billetera verificable por servidor** — la persistencia `players/{uid}` ya bajó; falta que el servidor valide moneda/documentos en vez del cliente.
5. **B3 + B4** Laburo como loop + NPCs de plaza con rutinas (la ventanilla ya es funcional).
6. Supervivencia real (drenaje de energía/hambre) o quitar el chip ⚡.
7. Coop: mercado/teletransporte/cuerpos remotos (`onlineBody`) — hoy esas superficies son solo locales.
8. Cierre de campaña en `mundo-3` (hoy no hay win condition).
9. Tests con emuladores para `reportTerritoryEvent`/`renewTeleporter` (requiere Java en la máquina dev).

---

## Cómo usar este archivo

1. Antes de un feature: mirar la tabla → ¿sigue vivo?  
2. Si se implementa: mover a “Ya bajó” (una línea).  
3. Si se descarta: tachar o mover a F con “matar”.  
4. No resusitar STATUS/INTENT/STRATEGY enteros; si hace falta feel de art → `flavor-status-plus-intent.md`.

---

*Creado al retirar la tríada GAME-* (2026-12-23). Actualizado 2026-12-25 (integridad territorial, trámites y teletransporte). Actualizar al cerrar o aparcar ítems.*

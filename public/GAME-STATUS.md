# La Grieta — Status de producto (as-is)

> **Retirado 2026-12-23.** La línea viva del proyecto (estado, pendientes y orden de pasos) está en [`GAME-BACKLOG.md`](./GAME-BACKLOG.md). Este documento queda como histórico del 2026-12-14.

> **Qué es este documento:** inventario de **lo que existe hoy** en `public/`, desde la mirada del jugador (y del admin). Sirve para recuperar contexto compartido sobre pantallas, modos, loops y cableados.
>
> **Qué no es:** no define feel, fantasy ni roadmap. Eso irá en un documento aparte de **intención / target experience**. Después se contrastan ambos para decidir cómo acercarnos.
>
> **Fecha de lectura del código:** 2026-12-14 · Ámbito: sitio + FPS + intro + admin + mapa.
> **Última pasada as-is:** shell vía 3 (mapa/lore/billetera in-FPS) + soft travel de cuadrantes + anclas por presencia de tiles.

---

## 0. Mapa mental del producto

```text
┌─────────────────────────────────────────────────────────────┐
│  SITIO — Jugando en La Grieta (hub / PWA)                   │
│  Auth · Bando · Influencia · Lore · Wallet · Chat           │
│         │                                                   │
│         ├─ MAPA (atlas territorial) ──entra──► FPS cuadrante│
│         ├─ HISTORIA (wiki)                                  │
│         ├─ INTRO CheMario (platformer)                      │
│         └─ FPS Conurbano Cósmico (shell fullscreen)         │
│                                                             │
│  ADMIN — Mundo · Usuarios (Auth+Firestore) · Firestore      │
└─────────────────────────────────────────────────────────────┘
```

Dos **instancias de juego** viven bajo el hub:

| Instancia | Título de catálogo | Era / tono | Entrada típica |
|-----------|-------------------|------------|----------------|
| **A · Sitio + metajuego** | La Grieta (hub) | Argenlandia / grieta | `index.html` |
| **B · FPS** | FPS: Conurbano Cósmico | 2666 · Franja Degrassa | `games/FPS/` (nav JUGAR, mapa) |
| **C · Intro** | CheMario | 2096 · Peronia | `games/intro/` (catálogo / API; no es el CTA JUGAR) |

El resto (mapa, admin, wallet, chat) **orquesta** o **mide** esas instancias; no son “juegos” aparte para el jugador casual.

---

# Parte A — Sitio web (hub)

## A1. Qué es

**Jugando en La Grieta** es un hub web/PWA (`jugandoenlagrieta.web.app`) de juegos independientes ambientados en **Argenlandia**: distopía satírica argentina partida por “la grieta”. Une lore, mapa territorial, elección de **bando**, wallet (ArgenCoin/Soberanos), Mecenas (Mercado Pago), chat y dos juegos embebidos (FPS + CheMario). La **influencia** de cada bando sale sólo de los **tiles controlados** en el mapa; no se guardan sesiones, minutos jugados ni puntajes globales.

Shell: `index.html` + `js/app.js` (`window.LaGrietaApp`).

## A2. Pantallas y navegación

| Entrada | Qué ve el jugador |
|---------|-------------------|
| **INICIO** | Home: hero, CTA ingresar/jugar, mapa embebido, chips a lugares |
| **HISTORIA** | Wiki de lore (`historia.html`) + mapa embebido |
| **MAPA** | Atlas a pantalla / iframe (`mapa/?embed=1`) |
| **JUGAR / INGRESAR** | Sin sesión → login. Con sesión y bando → **abre el FPS en la capital del bando** (`playParamsForCapital`: `quadrant` + `tile` + `owner` + `mode=defend`). Sin bando → gate de facción |
| **MI PERFIL** | Datos, bando, créditos; link ADMIN si aplica |
| **FPS embebido** | Overlay `#game-shell` fullscreen; el sitio se oculta hasta “Salir a La Grieta” |

**Gate de bando:** modal obligatorio post-login si no hay `alignment` (Peronia / Chetoslovaquia / Franja Degrassa).

**Footer (logueado):** wallet, código P.U.T.O., chat “ChusmetoMatik 3000”, instalar PWA.

**Deep link:** `?play=<gameId>&place=…&quadrant=…` — tras auth, lanza el juego y limpia la query.

### Superficies que existen pero no están en el nav actual

- `juegos.html` — catálogo/mercado Firestore (aviso de remodelación; compra de pago sin checkout cableado).
- `mecenas.html` — Mecenas; copy de footer aún dice “0 mecenas” en tramos estáticos.

## A3. Auth y cuenta

| Estado | Puede |
|--------|--------|
| **Anónimo** | Ver home, historia, mapa, influencia territorial pública. CTA = INGRESAR. No juega vía shell, no ve wallet/chat/P.U.T.O. |
| **Logueado sin bando** | Gate modal; no entra a juegos hasta elegir |
| **Logueado con bando** | JUGAR → FPS; perfil; wallet; chat; badge de facción en nav |

Auth: Firebase Auth + FirebaseUI (Google / Facebook / Email). Perfil en Firestore `users/{uid}`.

Cambio de bando: primera vez libre (`chooseFaction`); después solicitud con motivo + cooldowns (aprox. 30 días post-cambio / 7 post-rechazo); admin aprueba.

## A4. Metajuego que el jugador percibe

### Tres bandos (`js/factions.js`)

| Key | Label | Color | Copy corto |
|-----|-------|-------|------------|
| `peronia` | Peronia | rojo | Pueblo, lealtad, milagro colectivo |
| `chetoslovakia` | Chetoslovaquia | azul | Privilegio, orden, living con vista |
| `franjaDegrassa` | Franja Degrassa | dorado | Caos, conurbano cósmico |

Regiones del mapa: 1→Peronia, 2→Franja, 3→Chetoslovaquia.

### Influencia

- `influence/current` guarda `peronia`, `chetoslovakia`, `franjaDegrassa`, `leading`, `source: "territory"` y `schema: 2`.
- Se calcula **sólo** contando tiles controlados en `quadrants/{id}`; las capitales cuentan siempre sus 16 tiles.
- FPS reporta capturas/defensas a `reportTerritoryEvent`; el backend actualiza la influencia por delta de tile. No hay scoring, playtime ni sesiones persistidas.

### Territorio

- Atlas en celdas; **sectores 4×4** (`qc{N}r{M}`); 16 tiles de control por sector.
- Estado Firestore `quadrants/{id}`.
- Desde el mapa: ficha de lugar/sector → **Entrar** lanza el FPS con query de cuadrante/tile.
- Captura en FPS → CF `reportTerritoryEvent` + `postMessage` al sitio → el mapa refresca controles.

## A5. Catálogo de juegos (cómo se abre hoy)

| Id | Título | Cómo se abre **hoy** |
|----|--------|----------------------|
| `fps` | FPS: Conurbano Cósmico | Nav **JUGAR**, CTA home, mapa “Entrar…”, `?play=fps` |
| `intro` | CheMario | `playGame('intro')` / shell; **no** es el destino del botón JUGAR |

Metadata de lugares (`worldMap.js`) a veces marca `game: 'intro'` (p.ej. Capitolio), pero la entrada territorial del mapa **siempre** abre FPS.

## A6. Mapa (`mapa/`)

**Propósito:** atlas de Argenlandia — lore de lugares, ver quién controla sectores/tiles, **entrar al FPS** en un cuadrante.

**Acciones:** pan/zoom, ficha de lugar o sector, “Entrar a este cuadrante/tile”, modal de orígenes, focus por query (`?focus=place:esperanza`), embed (`?embed=1`), admin readout (`?admin=1`).

**Entrar desde el atlas del sitio:** el CTA de entrada a cuadrante está **bloqueado para jugadores** (copy admin / futuro P.U.T.O.); con `?admin=1` sí teleporta. El camino canónico de jugador es **JUGAR → capital**. In-FPS el mismo atlas vive en overlay **M** (iframe `mapa/?embed=1&fps=1`) con pin de sesión y teleport admin.

Lugares canónicos (ej.): Capitolio, Lujania, Villa Esperanza, Conurbano Profundo, Cheto Hills, Feria de Pandora, Plaza del Jubilado; varios locked (Monte Libertador, Guarida de El Gato, etc.).

## A7. Intro — CheMario (`games/intro/`)

Platformer 2D canvas: menú Jugar, pausa, game over, selector de bando, teclado/gamepad/táctil, tema “suse”, editor `level_editor.html`.

**Loop:** correr / saltar / recolectar / enemigos; vidas; timer y puntaje local de la partida. No reporta scores ni influencia al backend.

**Salida al sitio:** `parent.LaGrietaApp.closeFps()` o `index.html`.

Relación con el hub: está en catálogo/registry como juego live, pero el CTA principal del sitio empuja al FPS.

## A8. Admin (`_admin/`)

Acceso: `/_admin/admin.html` si `users.isAdmin === true` (si no, redirect). Link ADMIN en perfil.

Panel con tres solapas: **Mundo**, **Usuarios** y **Firestore** (vía callable admin `adminData`, Admin SDK).

| Panel | Poder (producto) |
|-------|------------------|
| Mundo | Mapa, editor de cuadrantes/tiles, mapa base FPS, capitales, lugares canónicos y mantenimiento Firestore/RTDB |
| Usuarios | Listado combinado de Firebase Authentication y perfiles `users/{uid}`; editar/deshabilitar cuenta, contraseña, verificar email, borrar usuario y abrir su documento Firestore |
| Firestore | Listado de colecciones raíz con conteo, documentos paginados, visor/editor JSON con tipos especiales, creación/edición/borrado y navegación a subcolecciones |

---

# Parte B — FPS: Conurbano Cósmico

## B1. Qué es

FPS de supervivencia en el navegador (Three.js + Firebase) en el “conurbano cósmico”: celdas cerradas por muros, recursos, craft, base (mesa + claim), melee/pistola, NPCs de facciones (anclas + hive), oleadas vía tótems, tutorial dirigido, playground, campaña de tres mundos, lab de combate, coop 2–5, mundos de usuario/comunidad y **cuadrantes** ligados al mapa del sitio.

Tagline del menú: **SOBREVIVÍ. CONSTRUÍ. DEFENDÉ.**

## B2. Cómo se entra y pantallas

### Arranque real (importante)

**Sin `?quadrant=`:** `fpsAutoStartSolo()` entra a campaña (último `lagrieta_last_level` kind `campaign`, o `mundo-1`). Menú principal a demanda (pausa → Menú principal).

**Con `?quadrant=` (JUGAR capital / mapa admin / soft travel):** modo cuadrante (`__lagrietaQuadrantMode`). El auto-start **no** construye el mundo; `34-host` muta doors/spawn y hace **un** `loadLevel`. Resume (`resume=1` / `from=door|home-play`) evita reabrir el menú madre.

Local: `?devAuth=1` (+ opcional `devFaction=…`) para auth de desarrollo.

### Menú principal (`#mainMenu`)

Rail: **Jugar · Mis mundos · Con amigos · Comunidad · Crear mundo** (crear mundo sólo admin; el resto habilitado).  
Home: Modo La Grieta · Tutorial · Combat Lab · Playground · Crear mundo (sólo admin).  
En modo cuadrante el rail **Argenlandia** suma accesos a **Mapa · Lore · Perfil/Billetera** (vía 3).

### Pausa (ESC)

Tabs: Mundo · Tecnología · Crear · Cuenta/Online · Ajustes · Seguir · Menú principal · Salir al sitio.  
**Jugador:** Mochila + **Billetera**. Overlays de mapa/lore/billetera pausan el mundo (`beginModalPause`).

### Overlays fijos / shell vía 3

HUD (vida, objetivo, base, arma, slots) · barra de build · game over / caído · mochila (Q) · mesa (E) · contenedor · tótem/cartel · hint de pointer lock · controles mobile.

| Overlay | Tecla / entrada | Qué hay hoy |
|---------|-----------------|-------------|
| **Mapa país** | **M** (iframe atlas); **N** mini 3×3 costa | Pin GPS de sesión; admin teleport; mini se esconde con ESC/overlays |
| **Lore** | menú Argenlandia / Perfil | Overlay big; ficha vía Dialog Lectura (`returnTo` loreBig/pause); capital = cartel bienvenida; flags al leer |
| **Tótem (mundo)** | **E** | Dispatcher: zone_switch / ancla / onActivate sin Lectura; role lore → `openFromTotem` |
| **Billetera** | **B** + ESC→Jugador | 2×2 DNI / PASAPORTE / CRÉDITO / MAPA(prop); DNI carnet 1 vía sitio→FPS |
| **Diálogo (C)** | **E** / clic | `#dialogRoot` único shell Lectura/Hablar/Terminal/Trámite; carteles + tótem lore + ficha Lore → Lectura; `totemModal` **retirado** |
| **Capital hub (§5.4)** | auto en capital | 3 slots; ventanilla Trámite v1 = input + confirmar + Ver DNI + archivo si flag; NPC Hablar; puesto Terminal |

## B3. Modos de juego (uno por uno)

### Tutorial (`tutorial`)

- **Propósito:** onboarding guiado (`26-tutorial-director.js`, pasos 0–7).
- **Loop:** vestíbulo (llave → patio) → hacha/madera → pico/piedra → mochila Q → mesa → robot → comida → tótem libera llave sur.
- **Salida:** portal sur a `mundo-1` → marca tutorial hecho + pantalla de reward.
- Inventario bloqueado hasta agarrar mochila.

### Playground (`playground`)

- **Propósito:** patio de práctica por sectores (controles, tools, contenedor, daño/cura, combate, tres territorios).
- **Loop:** explorar, craft, prender tótems (oleadas), pelear. Sin win condition.
- Puerta sur a `mundo-1` (locked + llave dorada).

### Campaña (`mundo-1` / `mundo-2` / `mundo-3`)

| Id | Nombre | Ambiente | Recursos | Portales |
|----|--------|----------|----------|----------|
| `mundo-1` | La Grieta | cycle | normal | N→playground · E→mundo-2 |
| `mundo-2` | Frontera | dusk | high | W↔1 · E→3 |
| `mundo-3` | Las Profundidades | night | low | W→2 (+ antorchas al spawn) |

- **Loop:** recolectar → craft → mesa/base → pelear facciones/oleadas → cruzar portales.
- **Win de campaña:** no hay victoria narrativa; muerte → reaparecer (mantiene mundo) o reiniciar (reload).
- Snapshots locales al cambiar de nivel (post-tutorial).

### Combat Lab (`combat_lab`)

Jaula melee a puños: craft OFF, hydra (matar 1 → spawnea 2, cap ~8), NPCs pelean entre sí, **F8** reinicia. Sin win.

### Trial (`18-trial.js`) — legado

Runtime de speedrun “llave → puerta” con best en localStorage. La sección en pausa está **oculta** (`display: none`). Ya no reporta scores ni influencia.

### Online / coop (`28-online.js`)

- 2–5 jugadores, host autoritativo, RTDB `rooms/…`, protocolo v2.
- Crear sala (elige nivel) o unirse por código 6 chars / link → ready → host inicia.
- Niveles coop: `playground`, `mundo-1`, `mundo-2`, `mundo-3`.
- Muerte = “caído” (revive con E o auto ~20 s). Portales entre mundos **off** en coop. Creator off.

### Cuadrante (`34-host.js` + `mundo-1` mutado)

**Modelo espacial (as-is):**

| Concepto | Qué es in-FPS |
|----------|----------------|
| **Habitación** | **1 cuadrante/sector** entero (`qcXrY`) |
| **Tile** | Una de **16 celdas** (4×4) **dentro** de esa habitación (dato + anclas); no es otra escena |
| **Puertas N/S/E/O** | Soft travel al **cuadrante vecino** (misma sesión JS) |

**Entrada:**

- Canónica jugador: **JUGAR** → capital (`owner`/`tileOwner`/`tile`/`mode=defend` en URL).
- Admin / deep link: `?quadrant=&tile=&owner=&tileOwner=&mode=attack|defend…`.
- Cruce de puerta: **`__lagrietaTravelQuadrant`** — fade + un `loadLevel`, `history.replaceState`, sin full reload; HP/inv se mantienen; barrido silencioso de NPCs/anclas/balas; `travelGen` descarta callbacks viejos.

**Anclas faccionales (espejo del mapa):**

- Fuente: `control.tiles` del sector (cache `LaGrietaWorldMap` / Firestore / fallback sembrado).
- **1 ancla por facción** con ≥1 tile; neutrales no generan ancla.
- Posición = **centroide** de los tiles de esa facción en el piso (`tileSpot`).
- Mono-facción → 1 ancla (16 tiles iguales ≈ centro del cuarto). Mixto → 2–3 anclas.
- Hidratación: boot y soft travel siembran control+tiles si falta cache; puertas llevan `owner`/`tileOwner`/`region` del vecino; región se actualiza al viajar.
- Ataque = destruir ancla enemiga → `reportTerritoryEvent` (tile de esa ancla); defensa = proteger.
- Mundo **efímero** (`transientWorld`; no pisa snapshot de campaña).

**Props de sector (no son anclas de control):**

- Capital: cartel de bienvenida/lore en zona central `(0,-5)`.
- No-capital: tótem/cartel de sector en la misma zona.
- Carteles de puerta en los bordes (destino vecino).

### Creator / Mis mundos / Comunidad

- **Creator:** vuelo, colocar gratis, enemigos pasivos; crear mundo queda reservado a administradores (sin unlocks por tiempo). Guardar como mundo usuario (Firestore).
- **Mis mundos / Crear / Comunidad:** celdas con puertas, publicar compartidos; Mis mundos, Comunidad y online habilitados; Crear sólo admin.

## B4. Sistemas que el jugador siente

| Sistema | Experiencia |
|---------|-------------|
| Movimiento | WASD, look, salto, sprint/crouch, pointer lock |
| Melee | Puños y tools; clash/guard fuerte en lab |
| Armas | Pistola (mesa), cargador, **R** recarga |
| Recursos | Árboles / piedra / metal; hacha / pico |
| Inventario | Cinturón 1–5 + mochila por slots (tiers); Q |
| Craft | Botones de receta en mochila (mano) y mesa; árbol tech en pausa |
| Build | Martillo; solo dentro del claim de la mesa (~14); mesa muerta → decaimiento ~30 s |
| Base | Mesa = claim + craft avanzado + upgrades (cofre/dispenser) |
| Contenedores | Cofre; dispenser “Tomar” munición |
| Carteles / tótems | E lee; tótem de oleadas prende/apaga zona; en cuadrante, carteles de lore/sector aparte de anclas |
| Zonas | damage / heal / spawn / faction |
| Facciones in-world | **Campaña/playground:** hasta 3 anclas fijas (rojo/azul/amarillo). **Modo cuadrante:** N anclas = facciones con tiles en el sector (centroide); romper ancla enemiga reporta captura de tile |
| Hive | NPCs del ancla: patrulla / trabajo / caza |
| Oleadas | Tras limpiar spawns del tótem → countdown ~5 s (campaña/playground) |
| Portales | Campaña: puertas entre mundos. Cuadrante: puertas a sectores vecinos (soft travel) |
| Territorio | El FPS sólo reporta capturas/defensas de tiles; la influencia global se deriva de tiles controlados |
| Mobile | Joystick + botones |

## B5. Progresión y persistencia

### Local

| Clave | Qué guarda |
|-------|------------|
| `lagrieta_tutorial_done` | Tutorial completado |
| `lagrieta_inventory_profile_v1` | Mochila / cinturón / craftedFlags (post-tutorial) |
| `lagrieta_level_snapshot_<id>` | Escena de campaña al cambiar nivel |
| `lagrieta_last_level` | Retomar “Jugar solo” |
| `lagrieta_keys` / `lagrieta_ghosts` | Teclas / fantasmas net |
| `lagrieta_best_trial-*` | Bests de trial (legado) |

### Desbloqueos (`19-levels.js`)

Sin progresión por minutos ni perfiles de tiempo: crear mundo está reservado a administradores; explorar, jugar online, comunidad, playground y “Mis mundos” quedan habilitados.

### Cloud

- Firestore: mundos `fps/levels/{uid}`, compartidos, escenas desde pausa.
- RTDB: salas coop.
- Mochila **no** es perfil cloud global (sí va dentro de snapshots de escena/mundo).

## B6. Coop — qué se sincroniza (alto nivel)

Meta/presencia/ready/chat · snapshot + deltas de build · poses · mobs + combate (host) · loot/harvest/drop · cofres/puertas · craft vía host · revive · FF on.

Límites de cantidad y rate limits en cliente host. La autoridad real también depende de Security Rules (no versionadas en este árbol `public/`).

---

# Parte C — Ambiguidades y contexto perdido

Cosas donde el código, el README y la UI **no cuentan la misma historia**. Útiles para la pasada de intención.

1. **Boot vs “home cinema”:** el changelog habla de home cinematográfico Continuar/Tutorial; el FPS **auto-inicia campaña** (sin cuadrante). No hay clases `.rg-cinema*` vigentes en el CSS del FPS.
2. **Craft A+B / bandeja** del README vs **grid de botones de receta** actual (archivos craft/tray citados ya no están en el árbol FPS).
3. **JUGAR del sitio = solo FPS (capital)**; CheMario está live en catálogo pero fuera del CTA principal. Entrar a un tile arbitrario desde el mapa del **sitio** está bloqueado para no-admin.
4. **`juegos.html` / `mecenas.html`** sin entrada de menú; mercado con “Comprar” sin checkout.
5. **`place.game` del mapa** (p.ej. intro en Capitolio) no se usa al entrar — siempre FPS.
6. **Trial** vivo en runtime, muerto en UI; ya no reporta scores ni influencia.
7. **Campañas sin win condition** narrativa; “nivel completado” del README no tiene overlay equivalente al reward del tutorial.
8. **Dos caminos de guardado:** “Mis escenas” (pausa) vs “Mis mundos” (LEVEL con puertas).
9. **Ancla facción (campaña):** copy anticipa “T3 modal de alianza” no cerrado.
10. **Oleadas (tótems)** y **territorios/hive** coexisten como dos sensaciones de amenaza (sobre todo fuera de modo cuadrante).
11. **Versiones `?v=`** desalineadas (catálogo vs `openFps`); SW cache-first antiguo.
12. **Admin tiene Mundo, Usuarios y Firestore**: gestiona cuadrantes/lugares, cuentas de Authentication + perfiles y documentos de Firestore mediante `adminData`. `isAdmin` se cambia desde el perfil o Firestore y las reglas/funciones siguen siendo la defensa real.
13. **`esfera-static/`** (hermano del monorepo): patio FPS modular con `window.Game` — no es el producto desplegado en `public/`, pero muestra una partición más clara.
14. **Mapa vs habitación:** el atlas pinta 16 tiles; in-FPS solo hay **N anclas** (una por facción presente), no 16 tótems. Sin `control.tiles` reales (Firestore vacío) el cliente **siembra** 16 tiles del dueño provisional (URL/atlas/región) → se ve mono-ancla aunque el mapa “grande” aún no tenga grilla persistida.
15. **Billetera / Lore / Mapa in-FPS** son bases vía 3; **Diálogo C** ya tiene motor paralelo (`38-dialog.js`, mocks Lectura+Hablar). Aún pendiente: fusionar/recortar vs `totemModal`, 2-ways wallet, prop mapa, brújula, Biblia, P.U.T.O.

---

# Parte D — Anexo corto de cableados

### Firebase (proyecto `jugandoenlagrieta`)

Auth · Firestore · RTDB · Functions. Config **duplicada** en varios entrypoints (shell, FPS, admin, intro, territory).

Callables vistas desde cliente: `chooseFaction`, `requestFactionChange`, `cancelFactionChange`, `resolveFactionChange`, `startGameSession`, `reportTerritoryEvent`, `createSubscription`, `adminRooms`, `adminWorld`, `adminData`.

### Puente sitio ↔ juegos

- `window.LaGrietaApp` — `playGame`, `openFps`, `openShell`, `closeFps`, `isAdmin`, loads de pantallas.
- Shell: iframe `#game-shell-frame`.
- `postMessage`: `lagrieta:quadrant-captured` (FPS → parent) → `lagrieta:refresh-controls` a iframes de mapa.
- CustomEvents: `lagrieta:faction-changed`, `lagrieta:auth-changed`, `lagrieta:game-exited`.

### Globals satélite

`LaGrietaFactions`, `LaGrietaGameCatalog`, `LaGrietaGameRegistry`, `LaGrietaTerritory`, `LaGrietaWorldMap`, `LaGrietaHome`.

In-FPS (vía 3): `LaGrietaMapView`, `LaGrietaLore`, `LaGrietaWallet`, `LaGrietaDialog`, `__lagrietaTravelQuadrant`, `__lagrietaQuadrantInfo`.

### FPS — orden de scripts (no reordenar a ciegas)

Three + Firebase → factions/worldMap/auth → `01`…`08` core → menú → **`35-map-view` / `36-lore` / `37-wallet` / `38-dialog`** → init/controls/loop/UI/net → `19-levels` → zones/territory/hive/tutorial/tech/**online**/playground/lab → `16-boot` → territoryClient → **`34-host`**.

Scripts clásicos = **globals compartidos**; el orden en `games/FPS/index.html` es contrato duro. En modo cuadrante, `19-levels` deferre el primer load a `34-host`.

### Relación sitio ↔ FPS (metajuego)

```text
Sitio (bando + mapa)
        │ JUGAR → capital URL  /  admin mapa → quadrant URL
        ▼
FPS cuadrante (soft travel puerta↔puerta, N anclas por tiles,
   mapa M / lore / billetera B, captura/defensa de ancla)
        │ reportTerritoryEvent / postMessage
        ▼
Backend (influencia = conteo de tiles) → mapa refresca controles
```

---

## Contraste rápido (doc 2026-12-12 → código 2026-12-14)

| Antes en este STATUS | Ahora en código (verificado) |
|----------------------|------------------------------|
| Cuadrante = “un ancla del dueño” + URL mapa | Habitación = sector; **N anclas** = facciones con tiles; centroide; soft travel |
| Entrada mapa como camino principal | **JUGAR → capital**; mapa sitio entrar = admin |
| Sin mapa/lore/billetera in-FPS | **M / Lore / B** bases vía 3 |
| Cruce de cuadrante implícito vía reload | **`__lagrietaTravelQuadrant`** sin full reload |
| Scripts hasta `34-host` | + `35` mapa, `36` lore, `37` wallet, `38` diálogo (paralelo a totem) |

---

## Documentos relacionados

- **Intención (to-be):** [`GAME-INTENT.md`](./GAME-INTENT.md) — país-virtual; **FPS = cara/portal**; mapa/lore/perfil desde el juego.
- **Contraste + oleadas:** [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) — **vía 3 adoptada** (FPS-shell + absorción progresiva).

---

*Actualizado 2026-12-14 desde lectura de `public/` + smoke local capital/puertas (`?devAuth=1`). Si rules/functions en deploy difieren, revalidar el backend.*

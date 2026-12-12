# La Grieta — Status de producto (as-is)

> **Qué es este documento:** inventario de **lo que existe hoy** en `public/`, desde la mirada del jugador (y del admin). Sirve para recuperar contexto compartido sobre pantallas, modos, loops y cableados.
>
> **Qué no es:** no define feel, fantasy ni roadmap. Eso irá en un documento aparte de **intención / target experience**. Después se contrastan ambos para decidir cómo acercarnos.
>
> **Fecha de lectura del código:** 2026-12-12 · Ámbito: sitio + FPS + intro + admin + mapa.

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
│  ADMIN — usuarios, facciones, mundo, salas, catálogo        │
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

**Jugando en La Grieta** es un hub web/PWA (`jugandoenlagrieta.web.app`) de juegos independientes ambientados en **Argenlandia**: distopía satírica argentina partida por “la grieta”. Une lore, mapa territorial, elección de **bando**, wallet (ArgenCoin/Soberanos), Mecenas (Mercado Pago), chat y dos juegos embebidos (FPS + CheMario). Las partidas pueden reportar score e **influencia** al backend; el mapa muestra **control de sectores/tiles**.

Shell: `index.html` + `js/app.js` (`window.LaGrietaApp`).

## A2. Pantallas y navegación

| Entrada | Qué ve el jugador |
|---------|-------------------|
| **INICIO** | Home: hero, CTA ingresar/jugar, barras de influencia, mapa embebido, chips a lugares |
| **HISTORIA** | Wiki de lore (`historia.html`) + mapa embebido |
| **MAPA** | Atlas a pantalla / iframe (`mapa/?embed=1`) |
| **JUGAR / INGRESAR** | Sin sesión → login. Con sesión y bando → **abre el FPS**. Sin bando → gate de facción |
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
| **Anónimo** | Ver home, historia, mapa, influencia pública. CTA = INGRESAR. No juega vía shell, no ve wallet/chat/P.U.T.O. |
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

- Home muestra barras + “va ganando X” (`influence/current`).
- Copy: jugar empuja el bando. El cliente **no escribe** influence; llama Cloud Function `reportGameScore`.
- FPS e intro reportan scores; el peso exacto puede diferir entre `gameRegistry` e `influenceClient` (ver § D).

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

Lugares canónicos (ej.): Capitolio, Lujania, Villa Esperanza, Conurbano Profundo, Cheto Hills, Feria de Pandora, Plaza del Jubilado; varios locked (Monte Libertador, Guarida de El Gato, etc.).

## A7. Intro — CheMario (`games/intro/`)

Platformer 2D canvas: menú Jugar, pausa, game over, scoreboard, teclado/gamepad/táctil, tema “suse”, editor `level_editor.html`.

**Loop:** correr / saltar / recolectar / enemigos; vidas; timer y puntaje. Al terminar puede mostrar breakdown de influencia si hay sesión/bando.

**Salida al sitio:** `parent.LaGrietaApp.closeFps()` o `index.html`.

Relación con el hub: está en catálogo/registry como juego live, pero el CTA principal del sitio empuja al FPS.

## A8. Admin (`_admin/`)

Acceso: `/_admin/admin.html` si `users.isAdmin === true` (si no, redirect). Link ADMIN en perfil.

| Panel | Poder (producto) |
|-------|------------------|
| Resumen | Totales usuarios, influencia, salas |
| Usuarios | Editor (rol, créditos, flag admin) |
| Facciones | Cola de cambio de bando aprobar/rechazar |
| Mundo e influencia | Barras, cuadrantes/tiles, rankings, purga legacy |
| Salas | Listar/borrar salas FPS online |
| Configuración | Soberanos, Mecenas, monedas, categorías e items de mercado |
| Notificaciones / cashflow / MP | Listados operativos |

---

# Parte B — FPS: Conurbano Cósmico

## B1. Qué es

FPS de supervivencia en el navegador (Three.js + Firebase) en el “conurbano cósmico”: celdas cerradas por muros, recursos, craft, base (mesa + claim), melee/pistola, NPCs de facciones (anclas + hive), oleadas vía tótems, tutorial dirigido, playground, campaña de tres mundos, lab de combate, coop 2–5, mundos de usuario/comunidad y **cuadrantes** ligados al mapa del sitio.

Tagline del menú: **SOBREVIVÍ. CONSTRUÍ. DEFENDÉ.**

## B2. Cómo se entra y pantallas

### Arranque real (importante)

Al cargar, `fpsAutoStartSolo()` entra **directo a campaña** (último `lagrieta_last_level` de kind `campaign`, o `mundo-1`). **No** abre un “home cinema” al primer paint. El menú principal se abre a demanda (pausa → Menú principal).

Con `?quadrant=…` se activa modo cuadrante **antes** del boot (evita sembrar las tres bases de campaña).

### Menú principal (`#mainMenu`)

Rail: **Jugar · Mis mundos · Con amigos · Comunidad · Crear mundo** (últimas según minutos jugados).  
Home: Jugar solo · Tutorial · Playground · Combat Lab · cards de progreso.

### Pausa (ESC)

Tabs: Mundo · Tecnología · Crear · Cuenta/Online · Ajustes · Seguir · Menú principal · Salir al sitio.

### Overlays fijos

HUD (vida, objetivo, base, arma, slots) · barra de build · game over / caído · mochila (Q) · mesa (E) · contenedor · tótem/cartel · hint de pointer lock · controles mobile.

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

Runtime de speedrun “llave → puerta” con best en localStorage. La sección en pausa está **oculta** (`display: none`). Influencia aún contempla bonus de pruebas.

### Online / coop (`28-online.js`)

- 2–5 jugadores, host autoritativo, RTDB `rooms/…`, protocolo v2.
- Crear sala (elige nivel) o unirse por código 6 chars / link → ready → host inicia.
- Niveles coop: `playground`, `mundo-1`, `mundo-2`, `mundo-3`.
- Muerte = “caído” (revive con E o auto ~20 s). Portales entre mundos **off** en coop. Creator off.

### Cuadrante (`34-host.js` + levels `cuadrante-*`)

- Entrada principal: URL del mapa (`?quadrant=&tile=&owner=&mode=attack|defend…`).
- Un ancla de la facción dueña; ataque = destruir ancla (captura); defensa = proteger.
- Mundo efímero (no pisa snapshot de campaña).

### Creator / Mis mundos / Comunidad

- **Creator:** vuelo, colocar gratis, enemigos pasivos; unlock ~30 min. Guardar como mundo usuario (Firestore).
- **Mis mundos / Crear / Comunidad:** celdas con puertas, publicar compartidos; unlocks 10–60 min.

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
| Carteles / tótems | E lee; tótem prende/apaga zona / oleadas |
| Zonas | damage / heal / spawn / faction |
| Facciones in-world | Tres anclas (mismas bandas del sitio); E “unirse” (texto); romper ancla apaga territorio |
| Hive | NPCs del ancla: patrulla / trabajo / caza |
| Oleadas | Tras limpiar spawns del tótem → countdown ~5 s |
| Portales | Puertas en muros de celda; llave si locked |
| Influencia sesión | Tiempo, builds, kills, oleadas → reporte al sitio |
| Mobile | Joystick + botones |

## B5. Progresión y persistencia

### Local

| Clave | Qué guarda |
|-------|------------|
| `lagrieta_tutorial_done` | Tutorial completado |
| `lagrieta_inventory_profile_v1` | Mochila / cinturón / craftedFlags (post-tutorial) |
| `lagrieta_level_snapshot_<id>` | Escena de campaña al cambiar nivel |
| `lagrieta_last_level` | Retomar “Jugar solo” |
| `lagrieta_fps_progress:…` | Minutos / sesiones |
| `lagrieta_keys` / `lagrieta_ghosts` | Teclas / fantasmas net |
| `lagrieta_best_trial-*` | Bests de trial (legado) |

### Desbloqueos por minutos (`29-progress.js`)

Rangos: Vecino nuevo → … → Dueño de la grieta (360 min).  
Unlocks: Mis mundos **10** · Playground / Constructor **30** · Online / Comunidad / Crear **60**.

### Cloud

- Firestore: `fpsProfiles/{uid}`, mundos `fps/levels/{uid}`, compartidos, escenas desde pausa.
- RTDB: salas coop.
- Mochila **no** es perfil cloud global (sí va dentro de snapshots de escena/mundo).

## B6. Coop — qué se sincroniza (alto nivel)

Meta/presencia/ready/chat · snapshot + deltas de build · poses · mobs + combate (host) · loot/harvest/drop · cofres/puertas · craft vía host · revive · FF on.

Límites de cantidad y rate limits en cliente host. La autoridad real también depende de Security Rules (no versionadas en este árbol `public/`).

---

# Parte C — Ambiguidades y contexto perdido

Cosas donde el código, el README y la UI **no cuentan la misma historia**. Útiles para la pasada de intención.

1. **Boot vs “home cinema”:** el changelog habla de home cinematográfico Continuar/Tutorial; el FPS **auto-inicia campaña**. No hay clases `.rg-cinema*` vigentes en el CSS del FPS.
2. **Craft A+B / bandeja** del README vs **grid de botones de receta** actual (archivos craft/tray citados ya no están en el árbol FPS).
3. **JUGAR del sitio = solo FPS**; CheMario está live en catálogo pero fuera del CTA principal.
4. **`juegos.html` / `mecenas.html`** sin entrada de menú; mercado con “Comprar” sin checkout.
5. **`place.game` del mapa** (p.ej. intro en Capitolio) no se usa al entrar — siempre FPS.
6. **Trial** vivo en runtime, muerto en UI; influencia aún lo menciona.
7. **Campañas sin win condition** narrativa; “nivel completado” del README no tiene overlay equivalente al reward del tutorial.
8. **Dos caminos de guardado:** “Mis escenas” (pausa) vs “Mis mundos” (LEVEL con puertas).
9. **Ancla facción:** copy anticipa “T3 modal de alianza” no cerrado.
10. **Oleadas (tótems)** y **territorios/hive** coexisten como dos sensaciones de amenaza.
11. **Versiones `?v=`** desalineadas (catálogo vs `openFps`); SW cache-first antiguo.
12. **Admin escribe privilegios desde el browser** (`isAdmin`, catálogo); la defensa real debería estar en rules/functions fuera de este árbol.
13. **`esfera-static/`** (hermano del monorepo): patio FPS modular con `window.Game` — no es el producto desplegado en `public/`, pero muestra una partición más clara.

---

# Parte D — Anexo corto de cableados

### Firebase (proyecto `jugandoenlagrieta`)

Auth · Firestore · RTDB · Functions. Config **duplicada** en varios entrypoints (shell, FPS, admin, intro, territory).

Callables vistas desde cliente: `reportGameScore`, `chooseFaction`, `requestFactionChange`, `cancelFactionChange`, `startGameSession`, `reportTerritoryEvent`, `createSubscription`, `adminRooms`, `adminPurgeLegacy`.

### Puente sitio ↔ juegos

- `window.LaGrietaApp` — `playGame`, `openFps`, `openShell`, `closeFps`, `isAdmin`, loads de pantallas.
- Shell: iframe `#game-shell-frame`.
- `postMessage`: `lagrieta:quadrant-captured` (FPS → parent) → `lagrieta:refresh-controls` a iframes de mapa.
- CustomEvents: `lagrieta:faction-changed`, `lagrieta:auth-changed`, `lagrieta:game-exited`, `lagrieta:fps-progress`.

### Globals satélite

`LaGrietaFactions`, `LaGrietaGameCatalog`, `LaGrietaGameRegistry`, `LaGrietaInfluence`, `LaGrietaTerritory`, `LaGrietaWorldMap`, `LaGrietaHome`.

### FPS — orden de scripts (no reordenar a ciegas)

Three + Firebase → factions/worldMap/influence/auth → `01`…`08` core → menú/init/controls/loop/UI/net → `19-levels` → zones/territory/hive/tutorial/tech/**online**/playground/lab/progress/influence → `16-boot` → territoryClient → **`34-host`**.

Scripts clásicos = **globals compartidos**; el orden en `games/FPS/index.html` es contrato duro.

### Relación sitio ↔ FPS (metajuego)

```text
Sitio (bando + influencia + mapa)
        │ play / quadrant URL
        ▼
FPS (sesión, progreso minutos, captura de ancla, scores)
        │ reportGameScore / reportTerritoryEvent / postMessage
        ▼
Sitio (barras, tiles, refresh mapa)
```

---

## Documentos relacionados

- **Intención (to-be):** [`GAME-INTENT.md`](./GAME-INTENT.md) — país-virtual; **FPS = cara/portal**; mapa/lore/perfil desde el juego.
- **Contraste + oleadas:** [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) — **vía 3 adoptada** (FPS-shell + absorción progresiva).

---

*Generado desde lectura del código en `public/`. Si el comportamiento desplegado (rules/functions) difiere, actualizar este doc tras verificar el backend.*

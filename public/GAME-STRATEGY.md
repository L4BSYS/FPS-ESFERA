# La Grieta — Contraste y estrategia de acercamiento

> **Retirado 2026-12-23.** La línea viva del proyecto (estado, pendientes y orden de pasos) está en [`GAME-BACKLOG.md`](./GAME-BACKLOG.md). Este documento queda como histórico del 2026-12-14.

> **Qué es:** lectura cruzada de [`GAME-STATUS.md`](./GAME-STATUS.md) (hoy) vs [`GAME-INTENT.md`](./GAME-INTENT.md) (queremos). Incluye **vías de arquitectura** (migrar / rehacer / FPS-shell) y oleadas.
>
> **Qué no es:** backlog ticket-a-ticket ni diseño pixel.

---

## 1. Brecha en una imagen

```text
HOY (post puente web)                       INTENT
────                                        ────────────────────
Splash + home AAA corto                 →   (puente OK) → FPS = hogar
JUGAR = capital de facción (defend)     →   mismo verbo; luego desde FPS
Mapa/lore/perfil aún en la web          →   Accesibles desde el FPS
Nav “LA GRIETA” + P.U.T.O. admin        →   País = overlays del mismo cliente
Menú interno FPS = ensalada (pendiente) →   Pocas puertas; talleres atrás
Demo / “modo La Grieta” sin enganche    →   Demo nombrada ≠ meta mapa
Mapa→cuadrante cableado                 →   Núcleo: facción + territorio + feel
```

**Diagnóstico:** el loop territorial **ya existe** en backend/cableado. La vía 3 está adoptada. **Oleada 0 (capa web)** adelgazó el hub y ató JUGAR al meta (capital). Falta: etiquetas demo/territorio y menú FPS (resto Oleada 0), luego absorción mapa in-FPS (Oleada 1).

---

## 2. Tabla de contraste (hoy → queremos)

| Tema | Hoy (post puente web) | Queremos (intent) | Brecha |
|------|----------------------|-------------------|--------|
| **Entrada** | Splash → home AAA → JUGAR capital | Abrir ≈ ya estás en el FPS | Media (boot fino hecho; redirect/FPS-hogar pendiente) |
| **Hogar del jugador** | Home web corto (LA GRIETA) | Cliente FPS + overlays de país | Alta |
| **JUGAR** | Facción → capital / `mode=defend` | Mismo verbo; también desde mapa in-FPS | Baja en web; media in-FPS |
| **Mapa / lore / perfil / comunidad** | Páginas/iframes del sitio | Accesibles **desde** el FPS | Alta (UI país-en-juego) |
| **Juego madre** | Cableado; feel aún flojo | Push facciones + mapa + skin Rust | Media (auditoría) |
| **Demo** | Campaña sin etiqueta; no es destino de JUGAR | Modo prueba nombrado, separado del meta | Media |
| **Menú FPS** | Rail ensalada (lab, mundos, crear…) | Minimal; talleres atrás | Alta |
| **“Salir al sitio”** | Aún existe en FPS | Volver a mapa/país in-FPS o cerrar | Media |
| **Mobile / PC** | Home pensado ambos; FPS menús PC-first | PC y touch al mismo nivel (D5) | Media |
| **Avatar / foro fuerte** | Débil / futuro | Desde el FPS, después del núcleo | Baja ahora |
| **Coop** | Sistema grande | Mantener; no lidera el rebrand | — |
| **Dev / betatest local** | `?devAuth=1` (fake auth localhost) | Solo herramienta local; no producto | — |

---

## 3. Activos a apalancar

1. Facciones compartidas (`factions.js`).
2. Mapa → URL cuadrante → `34-host` → captura → refresh — esqueleto del núcleo.
3. Clientes ya usados por el FPS: `territoryClient`, `worldMap`, auth.
4. Campaña `mundo-1…3` + tutorial → candidata a **demo**.
5. Skin supervivencia (mesa, claim, anclas, hive) → piel Rust.
6. Pausa / main menu del FPS → lugar natural para **overlays de país** (mapa, perfil, lore).

---

## 4. Ruido (choca con el intent)

| Pieza | Por qué |
|-------|---------|
| Hub web como lobby principal | Compite con “FPS = cara” |
| “Salir a La Grieta” hacia el sitio | Refuerza dos mundos |
| Home FPS con lab/playground/creator/comunidad al mismo nivel | Ensalada |
| Demo sin etiqueta | Confunde prueba vs territorio |
| Trial / CheMario / mercado en el frente | Diluyen el país-FPS |
| Unlocks atados a tiempo jugado | Premia abrumar (ya retirados) |

---

## 5. Vías de arquitectura (1 / 2 / 3)

El intent pide: **país accesible desde el FPS**. Tres caminos:

### Vía 1 — Migrar el sitio dentro del FPS

**Idea:** embeber pantallas actuales del hub (mapa, historia, perfil, comunidad…) *dentro* del FPS (iframes, webviews, paneles que cargan `mapa/`, `historia.html`, etc.).

| Pros | Contras |
|------|---------|
| Reusa UI ya hecha | Arrastra jQuery/Bootstrap/AJAX al juego |
| Más rápido “verse completo” | Dos stacks visuales; touch peor |
| | Deuda y bugs de iframe/pointer-lock |
| | No cura la ensalada: solo la muda de casa |

**Cuándo tiene sentido:** prototipo corto “mapa visible desde pausa” sin rediseñar.

### Vía 2 — Olvidar el sitio; rehacer la esencia en el FPS

**Idea:** el hub web deja de ser producto. Se lista la esencia (bandos, mapa, influencia, lore, perfil, social, auth) y se **implementa de cero** como UI nativa del FPS. El dominio `web.app` solo sirve el juego (y auth mínima).

| Pros | Contras |
|------|---------|
| Una sola UX, cohesión máxima | Big-bang / largo tiempo sin país usable |
| Sin legado de shell | Riesgo de reimplementar mal el mapa/territorio |
| Alineado al feel “todo es el juego” | SEO/PWA/landing hay que reinventar o aceptar pérdida |

**Cuándo tiene sentido:** equipo dispuesto a un corte limpio y un MVP país-en-FPS chico.

### Vía 3 — FPS-shell + absorción progresiva · **ADOPTADA**

> **Decisión cerrada:** el equipo elige la vía 3. Las vías 1 y 2 quedan como referencia / escape hatch, no como plan activo.

**Idea:** el **FPS es el shell del producto**. La web queda una **capa fina**:

- boot / redirect al FPS,
- auth / deep links / PWA / (opcional) landing mínima,

y las superficies de país se **absorben por oleadas** como **overlays nativos** del FPS (mismo look que menús del juego), hablando con el **mismo backend** (Firestore, Functions, RTDB, `LaGrietaTerritory`, influencia por tiles, factions).

No se migra el sitio entero de un saque (vía 1) ni se tira todo el día uno (vía 2). Se **captura esencia** y se **reimplementa por superficie**, empezando por lo que mueve el juego madre:

1. Mapa + entrar cuadrante + feedback territorial  
2. Facción / perfil mínimo  
3. Lore  
4. Comunidad / chat  
5. Avatar / extras  

El sitio viejo (`index.html` nav, footer, iframes) se **retira** a medida que cada superficie nace dentro del FPS; meanwhile puede redirigir o vivir como fallback.

| Pros | Contras |
|------|---------|
| FPS = cara desde temprano | Hay que priorizar qué overlay primero |
| Reusa backend y contratos ya cableados | Temporalmente coexisten shell viejo + overlays |
| Evita iframe-hell y big-bang | Requiere disciplina: no “meter todo el sitio” |
| UI de país se diseña una vez en el juego (PC + touch) | — |
| Encaja con demo vs territorio ya definidos | — |

**Escape hatch:** un spike **acotado** de vía 1 (iframe mapa) solo si hace falta validar “mapa desde pausa” en días, con fecha de caducidad y reemplazo por overlay nativo. Vía 2 (corte limpio total) solo si se decide explícitamente más adelante.

---

## 6. Decisiones de producto · **cerradas (cuestionario equipo)**

| # | Estado | Decisión acordada |
|---|--------|-------------------|
| **D0** | **Cerrada** | **FPS es la cara main y el portal.** Abrir La Grieta ≈ estar en el FPS. El hub web deja de ser el hogar. |
| **D0b** | **Cerrada** | Arquitectura = **vía 3** (FPS-shell + absorción progresiva). Vía 1 = spike caducable si hace falta; vía 2 = solo con decisión explícita futura. |
| **D1** | **Cerrada** | **Dos caminos** en el FPS: **(A) Modo prueba / demo** · **(B) Mapa → territorio / cuadrantes**. |
| **D2** | **Cerrada** | Lab / playground / creator / similares **fuera de la 1ª pantalla** → carpeta **Taller / Más** (siguen existiendo atrás). |
| **D3** | **Cerrada** | Auditoría prioritaria: **mapa ↔ cuadrante ↔ captura ↔ feedback in-FPS**. |
| **D4** | **Cerrada** | Etiquetar **siempre visible** en UI: demo vs territorio (banner/título). |
| **D5** | **Cerrada** | **PC y touch al mismo nivel** — no priorizar uno sobre el otro; diseñar ambos desde el inicio. |
| **D6** | **Cerrada** | Avatar, foro fuerte, mercado, Mecenas, CheMario: **aparcar / no priorizar en este ciclo**. |
| **D7** | **Cerrada** | Coop: **se mantiene; no lidera** el rebrand (no es slogan ni 1ª puerta). |
| **D8** | **Cerrada** | Destino feliz = **mapa/país in-FPS** o **cerrar cliente** (no empujar el hub web). Redirect raíz → FPS cuando D0 esté en marcha. |

Notas del cierre: D5 y D6 **difieren** de la propuesta inicial (antes: touch-first; “después del núcleo”). El resto alineó con la recomendación.

---

## 7. Oleadas (reordenadas al intent FPS-cara)

### Oleada 0 — Relato + puerta

Objetivo original: el jugador siente que el **hogar es el FPS**, con **dos caminos nombrados** (D1/D4), menú sin ensalada (D2), y salidas alineadas a D8. **Sin** overlay de mapa nativo aún (Oleada 1). PC y touch al mismo nivel (D5).

**Approach real aplicado primero:** se **simplificó la capa web** (0.W) y después el **menú madre/ESC del FPS** (familias JUGAR · Tutorial · MODOS · SOCIAL · Opciones; ESC Jugador · Tecnología · Argenlandia · Opciones).  
**Estado 2026-12-14:** 0.C/0.D **hechos en código** (el texto viejo “ensalada pendiente” estaba desactualizado). 0.E/0.F **aparcados** (salidas: innecesario ahora). Queda **0.B** (chips demo vs territorio). Crear/tools de construcción libre en ESC = **solo admin**.

#### 0.W — Capa web fina · **HECHO** (approach conceptual)

| # | Cambio | Estado | Dónde / notas |
|---|--------|--------|----------------|
| 0.W.1 | Splash de entrada (logo clickeable; chrome oculto hasta entrar) | **Hecho** | `index.html`, `css/app.css` |
| 0.W.2 | Home AAA: menú corto + tease del mapa; viewport filled | **Hecho** | `home.html`, `css/home.css`, `js/home.js` |
| 0.W.3 | Nav **Inicio → LA GRIETA**; P.U.T.O. solo admin | **Hecho** | `index.html`, `js/app.js` |
| 0.W.4 | Gate login → facción antes de jugar | **Hecho** | `factionService.js`, home CTA |
| 0.W.5 | **JUGAR = capital de facción** (`mode=defend`) | **Hecho** | `factions.js` `FACTION_CAPITALS` · `app.js` `openGame` → `playGame('fps', …)` |
| 0.W.6 | Mapa: capitales Lujania / Cheto Hills / Villa Esperanza | **Hecho** | Mapeo estable; cuadrantes `qc6r12` / `qc14r11` / `qc5r27` |
| 0.W.7 | Entrada por celda del mapa (botón cuadrante) intacta | **Hecho** (sin cambio de regla) | `mapa/index.html` `enterQuadrant` |
| 0.W.8 | Demo / menú FPS **no** es destino de JUGAR del home | **Acordado** | Enganche “modo La Grieta” = pasada posterior |
| 0.W.9 | Dev auth local `?devAuth=1` (solo localhost) | **Hecho** (herramienta) | `js/devAuth.js` — no es producto |

Regla de producto cerrada en código:

> **facción + JUGAR (home/nav) → spawn en capital · defend.**  
> Peronia→Lujania · Chetoslovaquia→Cheto Hills · Franja→Villa Esperanza.

#### 0.A — Boot / entrada hacia FPS-hogar (D0) · **parcial**

| # | Cambio | Estado | Notas |
|---|--------|--------|-------|
| 0.A.1 | Copy nav “Entrar a La Grieta” | **Superseded** | Nav sigue diciendo **JUGAR** pero lanza capital (0.W.5), no FPS pelado. |
| 0.A.2 | CTA home = JUGAR → país | **Hecho** vía 0.W | Capital defend, no campaña. |
| 0.A.3 | Redirect raíz → FPS | **Pendiente** (Fase B) | Fase A = CTA fuerte + splash + home fino. |
| 0.A.4 | Shell fullscreen / foco iframe | **Hecho** | `openShell` / `playGame`. |

#### 0.B — Etiquetas demo vs territorio (D1 / D4) · **pendiente**

| # | Cambio | Dónde | Notas |
|---|--------|-------|-------|
| 0.B.1 | Helper `fpsSessionMode()` → `'demo' \| 'territory' \| 'other'` | `19-levels.js` / `34-host.js` | `territory` si `?quadrant=`; `demo` si campaña sin cuadrante. |
| 0.B.2 | Chip/banner **siempre visible** en partida | HUD / `retro.css` | Territorio ya parcialmente en `34-host`; unificar. |
| 0.B.3 | Mismo chip en menú principal y pausa | `19-levels.js`, `09-menu.js` | |
| 0.B.4 | Unificar copy con UI de cuadrante | `34-host.js` | |

#### 0.C — Home / familias del menú FPS (D1 / D2) · **HECHO** (as-built)

Menú madre v2 en `19-levels.js`: **JUGAR · Tutorial · MODOS · SOCIAL · Opciones** (+ Volver a La Grieta).

| # | Cambio | Estado |
|---|--------|--------|
| 0.C.1 | CTA **JUGAR** = deploy de la sesión (capital / mundo ya cargado) | **Hecho** |
| 0.C.2 | Tutorial = familia propia (no ensalada en JUGAR) | **Hecho** |
| 0.C.3–4 | Combat Lab / Playground / Crear mundo bajo **MODOS** (y Crear también en SOCIAL) | **Hecho** |
| 0.C.5 | Mapa in-FPS | **Hecho** vía Oleada país (M / ESC Argenlandia); no era placeholder eterno |
| 0.C.6 | Demo sin `?quadrant=` = **MODOS → Modo La Grieta** (no es el JUGAR del sitio) | **Hecho** / documentado |

#### 0.D — Rail ESC + madre (D2) · **HECHO** (as-built)

| # | Cambio | Estado |
|---|--------|--------|
| 0.D.1 | ESC: Jugador · Tecnología · Argenlandia · Opciones (+ Menú principal / Volver a La Grieta) | **Hecho** |
| 0.D.2 | Talleres / labs no están en la primera cara de JUGAR | **Hecho** |
| 0.D.3 | **Construir libre / herramientas** en ESC → Jugador | **Solo admin** (2026-12-14) |

#### 0.E / 0.F — Pausa y salidas (D8) · **APARCADO**

Decisión de producto (2026-12-14): **innecesario ahora**. Seguir con “Volver a La Grieta” confirmado. No priorizar rename Volver al mapa / Cerrar hasta reabrir D8.

#### 0.G — Fuera de alcance Oleada 0

- Overlay mapa nativo (Oleada 1)
- Auditoría jugable profunda (Oleada 2 / D3)
- Absorber lore/perfil/comunidad (Oleada 3)
- Avatar / Mecenas / CheMario (D6)
- Rewrite CSS total (Oleada 4)
- Redirect hard del dominio (0.A.3 Fase B)
- Enganche formal del “modo La Grieta” del menú FPS al loop (post 0.C)

#### Criterio de done Oleada 0

**Capa web (0.W) — cumplido**

- [x] Splash + home corto; no ensalada de puertas.
- [x] JUGAR (home/nav) = capital de facción en defend.
- [x] Sin login/facción no se entra al FPS.
- [x] Nav LA GRIETA; P.U.T.O. admin-only.

**Capa FPS (0.B–0.F)**

- [ ] **0.B** En partida/menú/pausa veo si estoy en **Modo prueba** o **Territorio**.
- [x] **0.C/0.D** Menú madre/ESC sin ensalada (labs bajo MODOS; JUGAR = deploy).
- [x] **0.D.3** Herramientas construir libre ESC = admin-only.
- [~] **0.E/0.F** Salidas — **aparcado** (Volver a La Grieta alcanza por ahora).
- [x] PC y touch: shell actual usable; refinamiento D5 continuo.

### Oleada 1 — Spike o primer overlay de mapa en el FPS

- **Preferido (vía 3):** panel Mapa nativo mínimo (territorio + Entrar a cuadrante) usando clients existentes.
- **Alternativa corta (vía 1):** iframe/`mapa/?embed=1` desde pausa, con plan de reemplazo.
- Tras pelear: feedback de captura **sin depender** de “volver al hub web”.

*Éxito:* mapa → pelear → ver efecto sin pasar por `index.html`.

### Oleada 2 — Auditoría jugable del núcleo

Pilares del intent: facción, territorio, verbo, consecuencia, lore, presencia — playtest touch.

### Oleada 3 — Absorber país (perfil / facción / lore)

Overlays nativos siguientes; apagar entradas equivalentes del sitio a medida que existan.

### Oleada 4 — Menús minimalistas + cohesión visual única

Una gramática UI; touch; talleres colapsados.

### Oleada 5 — Retiro del hub legacy + social/avatar

Redirect total; comunidad/avatar; creator como taller.

---

## 8. Matriz cortar / aparcar / promover / construir

| Acción | Piezas |
|--------|--------|
| **Promover** | FPS como shell; JUGAR→capital; mapa-en-FPS; cuadrantes; facciones; demo nombrada; feedback territorial |
| **Reencuadrar** | Campaña = demo (no destino de JUGAR home); clients del sitio = backend del país-en-juego; home web = lobby fino |
| **Aparcar** | Lab, playground, creator, comunidad-web, trial, CheMario en el frente |
| **Retirar (gradual)** | Hub gordo, footer como hogar, “Salir al sitio” como centro |
| **No construir aún** | Avatar completo, foro fuerte, rewrite total vía 2 sin mapa nativo |
| **Auditar** | Loop mapa↔FPS (Oleada 2) |
| **Herramienta local** | `devAuth` — betatest sin Firebase; no ship a prod |

---

## 9. Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Iframe del sitio eterno (vía 1 se vuelve permanente) | Spike con fecha; Oleada 1 prefiere nativo |
| Big-bang vía 2 sin mapa jugable | No elegir 2 hasta cerrar núcleo en 3 |
| Dos hogares (web + FPS) meses | D0 + redirect temprano; apagar nav |
| Pointer-lock vs overlays | Misma disciplina que pausa actual |
| Scope “meter todo el país” | Absorber en orden: mapa → facción/perfil → lore → social |

---

## 10. Criterios “estamos más cerca”

- [x] Vía 3 + D0–D8 cerradas por cuestionario.
- [x] Capa web fina: splash + home corto + JUGAR→capital (Oleada 0.W).
- [ ] Abrir La Grieta ≈ estoy en el FPS (D0 completo / redirect o shell-first).
- [ ] Sé si estoy en **demo** o en **territorio** (D1/D4 · **0.B** — único pendiente gordo de Oleada 0 FPS).
- [x] Lab/creator no están en la primera pantalla del menú FPS (D2 · 0.C/0.D).
- [x] Puedo abrir **mapa** in-FPS (M / Argenlandia) sin el hub web (base Oleada país).
- [ ] Tras capturar, veo consecuencia en el mapa **in-FPS** (D3 · tiles visibles / reclamo · INTENT §5.3).
- [ ] El pitch del intent §11 / §5.3–5.4 lo entiende alguien fuera del repo.

---

## 11. Próximo paso operativo sugerido

1. ~~D0–D8~~ **Hecho** (vía 3 + cuestionario).
2. ~~Oleada 0.W~~ **Hecho**.
3. ~~0.C/0.D menú FPS~~ **Hecho** (as-built 2026-12-14).
4. ~~0.E/0.F salidas~~ **Aparcado**.
5. **Siguiente:** **0.B** chips demo/territorio, **o** mock tiles en piso / reclamo (INTENT §5.3), **o** capital hub flavor (INTENT §5.4).
6. **Oleada 2+** — auditoría D3 territorial. D6 aparcado este ciclo.

---

## Documentos

| Doc | Rol |
|------|-----|
| [`GAME-STATUS.md`](./GAME-STATUS.md) | As-is |
| [`GAME-INTENT.md`](./GAME-INTENT.md) | To-be (norte FPS + puente web fina) |
| **Este archivo** | Contraste · vías 1/2/3 · oleadas |

*D0–D8 cerradas. Oleada 0.W + menú 0.C/0.D hechos. 0.E/0.F aparcado. 0.B pendiente. Actualizar al terminar cada oleada o si se reabre una decisión.*

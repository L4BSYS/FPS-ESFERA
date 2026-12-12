# La Grieta — Contraste y estrategia de acercamiento

> **Qué es:** lectura cruzada de [`GAME-STATUS.md`](./GAME-STATUS.md) (hoy) vs [`GAME-INTENT.md`](./GAME-INTENT.md) (queremos). Incluye **vías de arquitectura** (migrar / rehacer / FPS-shell) y oleadas.
>
> **Qué no es:** backlog ticket-a-ticket ni diseño pixel.

---

## 1. Brecha en una imagen

```text
HOY                                         INTENT (actualizado)
────                                        ────────────────────
Sitio = lobby; FPS = iframe / “Jugar”   →   FPS = cara main y portal
Mapa/lore/perfil viven en la web        →   Accesibles desde el FPS
“Salir al sitio” = centro de gravedad   →   País = overlays del mismo cliente
Sitio + FPS = dos productos             →   Un país-virtual en primera persona
Nav / menús = ensalada                  →   Pocas puertas; PC + touch al mismo nivel
JUGAR ≈ abrir FPS campaña               →   Demo nombrada ≠ meta mapa
Mapa→cuadrante cableado, poco feel      →   Núcleo: facción + territorio
```

**Diagnóstico:** el loop territorial **ya existe** en backend/cableado. El salto de intención ahora es de **forma del producto**: el hub web deja de ser el hogar; el **FPS es el hogar**. Falta decidir *cómo* absorber el país (vías §5) y ejecutar por oleadas.

---

## 2. Tabla de contraste (hoy → queremos)

| Tema | Hoy (status) | Queremos (intent) | Brecha |
|------|--------------|-------------------|--------|
| **Entrada** | `index.html` hub → CTA abre FPS | Abrir ≈ ya estás en el FPS | Alta (producto + boot) |
| **Hogar del jugador** | Sitio (nav, footer, mapa iframe) | Cliente FPS + overlays de país | Alta |
| **Mapa / lore / perfil / comunidad** | Páginas/iframes del sitio | Accesibles **desde** el FPS | Alta (UI país-en-juego) |
| **Juego madre** | Difuso (hub + modos FPS) | Push facciones + mapa + skin Rust | Media (foco + auditoría) |
| **Demo** | Campaña sin etiqueta clara | Modo prueba nombrado, separado del meta | Baja–media |
| **Menú FPS** | Rail ensalada (lab, mundos, crear…) | Minimal; talleres atrás | Alta |
| **“Salir al sitio”** | Destino natural | Deja de ser el hub; volver a mapa/país in-FPS | Media |
| **Mobile / PC** | Overlay de controles; menús PC-first | PC y touch al mismo nivel (D5) | Media |
| **Avatar / foro fuerte** | Débil / futuro | Desde el FPS, después del núcleo | Baja ahora |
| **Coop** | Sistema grande | Mantener; no lidera el rebrand | — |

---

## 3. Activos a apalancar

1. Facciones compartidas (`factions.js`).
2. Mapa → URL cuadrante → `34-host` → captura → refresh — esqueleto del núcleo.
3. Clientes ya usados por el FPS: `influenceClient`, `territoryClient`, `worldMap`, auth.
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
| Unlock por minutos que suman botones | Premia abrumar |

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

y las superficies de país se **absorben por oleadas** como **overlays nativos** del FPS (mismo look que menús del juego), hablando con el **mismo backend** (Firestore, Functions, RTDB, `LaGrietaTerritory`, influence, factions).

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

### Oleada 0 — Relato + puerta · **cambios concretos**

Objetivo: el jugador siente que el **hogar es el FPS**, con **dos caminos nombrados** (D1/D4), menú sin ensalada (D2), y salidas alineadas a D8. **Sin** overlay de mapa nativo aún (eso es Oleada 1). PC y touch al mismo nivel en cualquier UI tocada (D5).

#### 0.A — Boot / entrada (D0)

| # | Cambio | Dónde | Notas |
|---|--------|-------|-------|
| 0.A.1 | Nav logueado: copy **Entrar a La Grieta** (o “Abrir La Grieta”) en lugar de solo **JUGAR** | `js/app.js` → `setNavPlayLabel` | Sigue llamando `openFps()` / `openGame()`. |
| 0.A.2 | CTA home: mismo lenguaje + nota “Entrá al país (FPS); el mapa y la demo viven adentro” | `js/home.js` → `renderCta` (~270–279) | Hoy dice “Entrás directo al FPS… volvés desde el menú”. |
| 0.A.3 | Redirect opcional raíz → FPS | `index.html` o `app.js` boot | **Fase A (esta oleada):** deep link / CTA fuertes. **Fase B (luego):** `location` → `games/FPS/` o shell auto-open. No romper auth/gate de bando. |
| 0.A.4 | Abrir FPS a pantalla completa shell como hoy | `app.js` → `openFps` / `openShell` | Sin cambio de arquitectura; solo asegurar foco al iframe. |

#### 0.B — Etiquetas demo vs territorio (D1 / D4)

| # | Cambio | Dónde | Notas |
|---|--------|-------|-------|
| 0.B.1 | Helper `fpsSessionMode()` → `'demo' \| 'territory' \| 'other'` | p.ej. nuevo helper en `19-levels.js` o `34-host.js` | `territory` si `__lagrietaQuadrantMode` / `?quadrant=`; `demo` si campaña/tutorial sin cuadrante; `other` lab/playground/online. |
| 0.B.2 | Chip/banner **siempre visible** en partida | HUD (`index.html` / `15-ui.js` / CSS `retro.css`) | Demo: `Modo prueba · La Grieta`. Territorio: `Territorio · [facción/lugar] · Atacar/Defender` (reusar datos de `34-host`). |
| 0.B.3 | Mismo chip en menú principal y pausa (header) | `19-levels.js` `mainMenuHeader` / `renderHome`; `09-menu.js` head | Refuerza D4 fuera del mundo 3D. |
| 0.B.4 | `34-host` ya tiene UI de cuadrante | `34-host.js` | Unificar copy con el chip global; no dos lenguajes distintos. |

#### 0.C — Home del menú FPS (D1 / D2)

Archivo principal: `games/FPS/js/19-levels.js` → `renderHome` + `renderMainMenu`.

| # | Cambio | Hoy | Queda |
|---|--------|-----|-------|
| 0.C.1 | CTA primario | `Jugar solo` → campaña | **Continuar modo prueba** / **Probar La Grieta** → `soloStartLevelId()` / `mundo-1` |
| 0.C.2 | Tutorial | Botón al mismo nivel | Secundario bajo el CTA demo (“Primera vez: Tutorial”) o dentro de Taller |
| 0.C.3 | Playground | En home si unlock | **Solo en Taller / Más** |
| 0.C.4 | Combat Lab | Siempre en home | **Solo en Taller / Más** |
| 0.C.5 | Segundo CTA primario | — | **Mapa / Territorio** → por ahora: abrir flujo mapa existente (p.ej. `parent` → mapa, o `../../mapa/`, o mensaje “próximo: mapa in-game”). *Placeholder aceptable en 0; nativo = Oleada 1.* |
| 0.C.6 | Kicker / desc | “FPS de supervivencia…” genérico | Copy país: demo vs empujar facción en el mapa |
| 0.C.7 | `modeNote` | Menciona Combat Lab | Menciona solo demo + mapa; talleres atrás |

#### 0.D — Rail del menú principal (D2 / D7)

`19-levels.js` → rail `['home','mine','online','community','create']`.

| # | Cambio | Notas |
|---|--------|-------|
| 0.D.1 | Rail primario: **Jugar** (home) · **Mapa** (nueva vista o acción 0.C.5) · **Con amigos** (online, D7: visible pero no slogan) | Orden sugerido: Jugar → Mapa → Con amigos |
| 0.D.2 | **Mis mundos / Comunidad / Crear mundo** → bajo **Taller** (un solo botón rail que abre subvistas) | No desaparecen; no están en 1ª mirada |
| 0.D.3 | Unlock por minutos: no **revelar botones en home**; como máximo desbloquean ítems dentro de Taller | Ajuste de copy en `29-progress` labels si hace falta |

#### 0.E — Pausa (D2 / D8)

`games/FPS/js/09-menu.js` + `index.html` (botón salir si aplica).

| # | Cambio | Hoy | Queda |
|---|--------|-----|-------|
| 0.E.1 | Rail foot exit | **Salir al sitio** | Si territorio: **Volver al mapa** (placeholder → mapa web o overlay futuro). Si demo/other: **Cerrar** / **Salir** (cierra shell o confirma). |
| 0.E.2 | No eliminar `fpsExitToSite` aún | Sigue existiendo | Renombrar copy; opcional segundo ítem “Sitio web” dentro de Taller/Ajustes (secundario, D8) |
| 0.E.3 | Tabs densos | Mundo / Tech / Crear / Cuenta / Ajustes | **No rediseñar tabs enteros en Oleada 0**; solo foot + chip de modo. Tabs = Oleada 4. |

#### 0.F — Salidas y `fpsExitToSite` (D8)

| # | Cambio | Dónde |
|---|--------|-------|
| 0.F.1 | Función `fpsExitToCountry()` | Si `territory` → intentar mapa (`parent` postMessage / `../../mapa/` / futuro overlay). Si no → cerrar shell (`closeFps`) sin vender “volver al sitio”. |
| 0.F.2 | Standalone (sin parent) | Hoy va a `../../index.html` — cambiar default a quedarse / menú país / mapa según modo, no hub como victoria UX |
| 0.F.3 | Game over / caído | Revisar botones que digan “Salir al sitio” (`index.html` ~83, UI muerte) → mismo lenguaje 0.E.1 |

#### 0.G — Fuera de alcance Oleada 0 (no hacer ahora)

- Overlay mapa nativo (Oleada 1)
- Auditoría jugable profunda (Oleada 2 / D3)
- Absorber lore/perfil/comunidad (Oleada 3)
- Avatar / Mecenas / CheMario (D6 aparcado)
- Rewrite CSS total / unificar marca hub↔FPS (Oleada 4)
- Redirect hard obligatorio del dominio (solo Fase B de 0.A.3)

#### Criterio de done Oleada 0

- [ ] Entrar desde el hub se siente “entro a La Grieta (FPS)”, no “abro un minijuego”.
- [ ] En partida/menú/pausa veo si estoy en **Modo prueba** o **Territorio**.
- [ ] Home del menú: **demo + mapa** al frente; lab/playground/creator **solo en Taller**.
- [ ] No hay CTA primario “Salir al sitio”; hay **Volver al mapa** / **Cerrar**.
- [ ] PC y touch: botones nuevos usables con dedo (targets decentes), sin rediseñar todo.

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
| **Promover** | FPS como shell; mapa-en-FPS; cuadrantes; facciones; demo nombrada; feedback territorial |
| **Reencuadrar** | Campaña = demo; clients del sitio = backend del país-en-juego |
| **Aparcar** | Lab, playground, creator, comunidad-web, trial, CheMario en el frente |
| **Retirar (gradual)** | Nav hub, footer como hogar, “Salir al sitio” como centro |
| **No construir aún** | Avatar completo, foro fuerte, rewrite total vía 2 sin mapa nativo |
| **Auditar** | Loop mapa↔FPS (Oleada 2) |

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

- [ ] Abrir La Grieta ≈ estoy en el FPS (D0) — *falta ejecutar Oleada 0*.
- [ ] Puedo abrir **mapa** (y entrar a territorio) **sin** el hub web (Oleada 1).
- [ ] Sé si estoy en **demo** o en **territorio** (D1/D4 · Oleada 0).
- [ ] Lab/creator no están en la primera pantalla (D2 · Oleada 0).
- [ ] Tras capturar, veo consecuencia en el mapa **in-FPS** (D3 · Oleadas 1–2).
- [x] Vía 3 + D0–D8 cerradas por cuestionario.
- [ ] El pitch del intent §10 lo entiende alguien fuera del repo.

---

## 11. Próximo paso operativo sugerido

1. ~~D0–D8~~ **Hecho** (vía 3 + cuestionario).
2. ~~Bajar Oleada 0 a cambios concretos~~ **Hecho** (sección 7 · Oleada 0).
3. **Oleada 0 · paso 1 (en curso / hecho):** splash de entrada al sitio — fondo negro + `logo_headcolor.png` clickeable; header/footer ocultos hasta el click → sitio actual. (Implementado en `index.html` / `css/app.css` / `js/app.js`.)
4. Seguir Oleada 0 según diga el equipo (p.ej. 0.B chip, 0.C menú FPS…), no en paralelo automático.
5. **Oleada 1** — mapa in-FPS (reemplaza el placeholder de 0.C.5).
6. **Oleada 2** — auditoría D3. D6 aparcado este ciclo.

---

## Documentos

| Doc | Rol |
|------|-----|
| [`GAME-STATUS.md`](./GAME-STATUS.md) | As-is |
| [`GAME-INTENT.md`](./GAME-INTENT.md) | To-be (FPS cara main) |
| **Este archivo** | Contraste · vías 1/2/3 · oleadas |

*D0–D8 cerradas (cuestionario). Actualizar al terminar cada oleada o si se reabre una decisión.*

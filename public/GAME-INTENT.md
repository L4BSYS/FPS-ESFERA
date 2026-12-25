# La Grieta — Intención de producto (target)

> **Retirado 2026-12-23.** La línea viva del proyecto (estado, pendientes y orden de pasos) está en [`GAME-BACKLOG.md`](./GAME-BACKLOG.md). Este documento queda como histórico del 2026-12-14.

> **Qué es este documento:** la **esencia** de hacia dónde queremos llevar el producto: feel, cohesión, foco del jugador y fantasía madre. No es un plan de implementación ni un wireframe detallado.
>
> **Pareja:** [`GAME-STATUS.md`](./GAME-STATUS.md) (hoy) · [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) (contraste, vías de arquitectura, oleadas).
>
> **Idioma del diseño (D5):** **PC y touch/pad al mismo nivel** — diseñar ambos desde el inicio (no touch-first exclusivo).
>
> **Actualización:** web transitoria + territorio (§5.3) + capitales hub (§5.4) + **sistema de diálogo/interacción** (§5.5: mensaje + opciones + feedback + máscaras) — 2026-12-14.

---

## 1. Idea madre

Crear un **país-virtual**: un foro jugable / hub social con **piel de Rust**.

El **juego madre** es el **push de facciones** sobre un **mapa territorial**: conquistar / defender celdas, empujar al bando, ver el país cambiar. El FPS no es “otro producto”: es la **cara y el portal de entrada** a ese juego madre.

A lo bruto (norte estable):

> **Abrís La Grieta y ya estás en el juego del país.**  
> Mapa, comunidad, lore, perfil/avatar, y el resto, se alcanzan **desde adentro del cliente de juego**.  
> Seguís peleando territorio con skin de supervivencia (Rust-like); el metajuego de facciones sigue siendo el norte.

No es “un sitio con un FPS adentro”. Es **La Grieta en primera persona**, con el país (mapa, bandos, lore, gente) como capas del mismo cliente.

| Pieza | Rol en la fantasía |
|-------|-------------------|
| **FPS** | Cara main · portal · cuerpo en el territorio |
| **Mapa** | Tablero político-territorial |
| **Facciones** | “Nosotros vs ellos” que da sentido a cada acción |
| **Lore / comunidad / perfil** | Identidad y pertenencia del país-virtual |
| **Demo / modo prueba** | Probar la grieta sin confundirla con la guerra del mapa |
| **Home web (transitorio)** | Lobby fino: splash → menú corto → **JUGAR = tu capital** |

Skin de Rust = supervivencia cruda, bases, loot, peligro, UI humilde cuando hace falta — **sin** ensalada de modos.

---

## 2. Capa web transitoria (puente, no destino)

La vía 3 (FPS-shell) sigue adoptada. Mientras el país no viva *dentro* del FPS, la web **no** vuelve a ser un portal gordo: se **adelgaza**.

### Qué queremos de esta capa

1. **Splash** — ritual de entrada (“entrás a La Grieta”), no un menú.
2. **Home AAA corto** — pocas puertas grandes: **JUGAR**, Historia, Mapa (tease), estado de la grieta. Sin ensalada.
3. **JUGAR = territorio de tu facción** — no abrir el menú/campaña pelada del FPS. Con bando, spawneás en la **capital** asociada:
   - Peronia → **Lujania**
   - Chetoslovaquia → **Cheto Hills**
   - Franja Degrassa → **Villa Esperanza**  
   Modo: **defend** en esa celda/cuadrante.
4. **Gate claro** — sin login o sin facción no hay FPS: login → elegir bando → capital.
5. **Nav mínima** — pestaña **LA GRIETA** (hogar), no un “Inicio” genérico; P.U.T.O. solo admin.
6. **Demo / “modo La Grieta” del menú FPS** — se engancha **después** al loop; no es el destino del botón JUGAR del home.

### Relación con el norte

```text
Norte (estable)     Web fina (ahora)              Absorción (después)
────────────────    ─────────────────────────     ────────────────────
FPS = hogar         Home = lobby corto            Overlays país in-FPS
Mapa desde FPS      Mapa = tease + página mapa    Mapa nativo in-FPS
JUGAR = país        JUGAR = capital / defend      Mismo verbo, sin hub
```

La web transitoria **sirve al juego madre** (facción → celda). No compite con el FPS como “otro producto”; lo **alimenta** con una sola promesa por pantalla.

---

## 3. Dolores que queremos curar

### 3.1 Dos productos pegados → un solo país

Hoy sitio y FPS se sienten distintos. El puente: el home deja de ser catálogo y pasa a ser **puerta al territorio**. El destino: mapa/lore/perfil **desde** el FPS.

### 3.2 Ensalada de botones

Demasiadas puertas en web y en menús del FPS. Queremos navegación **intuitiva / moderna / minimalista / ordenada**, usable en **PC y touch** (D5): pocas acciones grandes; talleres atrás.

### 3.3 JUGAR ambiguo

“Jugar” no puede significar “abrir el FPS suelto”. Significa **entrar al loop del país** (hoy: capital de tu bando; mañana: también ataque/otros verbos desde mapa o desde el menú in-FPS).

---

## 4. Fantasía del jugador (feel / flow)

### Quién soy

Un vecino de Argenlandia con **bando**. Más adelante: **avatar**. Hoy ya importan facción, presencia en el mapa, huella en la grieta.

### Sesión típica deseada (puente actual)

1. **Splash** → entrás a La Grieta.
2. **Home** — menú corto + tease del mapa / estado de facciones.
3. Login + **elegir bando** (si falta).
4. **JUGAR** → spawn en **capital** de tu facción (`mode=defend`).
5. Pelear / defender ancla → (próximo) ver consecuencia en el mapa.
6. Historia / Mapa web = lectura y tablero; no son el CTA primario.
7. (Más adelante) desde el FPS: demo nombrada, mapa in-game, “modo La Grieta” enganchado al loop.

### Sesión típica deseada (norte, post-absorción)

1. Abrir La Grieta → ya en el **cliente FPS**.
2. Desde ahí: mapa / bando / lore / perfil.
3. Actuar en cuadrante → consecuencia territorial **sin** “volver a otra app”.
4. Demo aparte del meta del mapa.

### Cómo debería sentirse

| Capa | Feel |
|------|------|
| Splash / entrada | Ritual: ya entré al país |
| Home web (puente) | Pocas puertas; JUGAR = mi capital |
| País (overlays / mapa) | Mismo tono que el juego |
| FPS (cuadrante) | Cuerpo en el barro: riesgo, facción, ancla |
| FPS (demo) | Probar sin contaminar el meta del mapa |
| Social | Gente detrás de los bandos |

---

## 5. Arquitectura de producto deseada (esencia)

```text
        ┌─────────────────────────────────────────────┐
        │         NORTE: CLIENTE = FPS (cara main)     │
        │  portal · mundo 3D · menús país · overlays   │
        │                                             │
        │   ┌─────────┐  ┌──────────┐  ┌───────────┐ │
        │   │  DEMO   │  │  MAPA /  │  │ LORE ·    │ │
        │   │  prueba │  │ CUADRANT │  │ COMUNIDAD │ │
        │   │         │  │ FACCIÓN  │  │ PERFIL    │ │
        │   └─────────┘  └────┬─────┘  └───────────┘ │
        │                     ▼                       │
        │            pelear tile / ancla               │
        └─────────────────────────────────────────────┘
                         ▲
                         │ hoy: capa web fina
        ┌────────────────┴────────────────┐
        │  splash · home AAA · auth/gate  │
        │  JUGAR → capital (defend)       │
        │  mapa/historia = secundarios    │
        └─────────────────────────────────┘
```

### 5.1 Demo / modo prueba

Entrada clara para **probar** el feel (campaña / tutorial), **separada** del meta mapa/cuadrantes. No es el destino de JUGAR del home. Se engancha al loop en una pasada posterior (menú FPS / Taller).

### 5.2 Núcleo: mapa · cuadrantes · facciones

- Mapa = tablero.
- Cuadrante = verbo de facción (atacar / defender / empujar).
- **Capital de facción** = spawn por defecto al jugar desde el home.
- Resultado = territorio + push de bando, legible.
- Lore de lugar amarra *por qué peleo acá*.

Playground, lab, creator = **talleres**, no frente.

### 5.3 Contrato territorial (tile · cuadrante · conquista · UX)

Bloque coherente para **jugador y código**: qué se ve, qué se reclama, cómo pega en el mapa, sin 16 tótems.

#### Vocabulario (una frase cada uno)

| Término | Significado |
|---------|-------------|
| **Tile** | Celda chica de control (1 de 16 en la grilla 4×4 de un sector). Unidad real de “esto es mío / de ellos”. |
| **Cuadrante / sector** | Habitación FPS = **todo** el sector del atlas. Las puertas van a **otro cuadrante**, no a otro tile. |
| **Mapa (atlas)** | Tablero del país: colores por tile / resumen de sector. |
| **Mini-mapa in-FPS** | Lectura rápida de **tu** sesión / entorno cercano (mismo vocabulario tile/sector). |
| **Ancla / tótem de facción** | Presencia jugable de una facción **en el cuadrante** (peligro, hive, reclamo). **No** es “un tótem por tile”. |
| **Reclamar / conquistar tile** | Acto que cambia el dueño de **esa** celda. |
| **Construir** | Acto opcional **después** del reclamo (base, alambrado, bandera “de verdad”, etc.). |

#### 1) Ver los tiles en el mundo

En el piso de la habitación el jugador **ve la grilla 4×4**: cada tile con el **color de la facción poseedora** (o neutro).  
No hace falta adivinar el mapa: **el suelo es el tablero**.

#### 2) Cómo se reclama / se pierde (reglas simples)

**Dos tareas, vinculadas:**

1. **Reclamar** — convierte el tile a tu facción (o lo saca del enemigo).  
2. **Construir** — opcional, **solo si el tile ya es tuyo** (no build de facción sin reclamo previo).

**Conquistar un tile (jugador):**

- Estás en el cuadrante, sobre / en el tile.
- Activás el **gesto de reclamo** de ese tile (mock: botón/cartel en el centro del tile; después: bandera / alambrar / formular / costo).
- El tile pasa a tu color **en el piso** y en **tu mapa / mini-mapa** de sesión.
- Si había presencia enemiga que dependía solo de ese tile, se recalcula (ver anclas).

**Perder un tile:**

- Un enemigo reclama ese tile (o un sistema de presión/defensa falla).
- El color vuelve al de ellos / neutral; tu build de facción en ese tile queda en riesgo o se apaga (detalle de oleada).

**Cuadrante “de una facción”:**

- No hace falta un botón aparte “conquistar sector”.
- El sector se **lee** del mapa: mayoría / presencia de tiles.
- “Sacar a una facción del cuadrante” = **dejarla en 0 tiles** ahí (y entonces ya no spawnea ancla de esa facción).

#### 3) Anclas / tótems: territorio ≠ 16 espinas

**Regla madre:** el mapa puede tener hasta 16 tiles pintados; el mundo **no** spawnea 16 tótems.

| Situación en el cuadrante | Qué se ve in-FPS |
|---------------------------|------------------|
| Una sola facción con ≥1 tile | **1 ancla** de esa facción (zona / centroide de sus tiles) |
| Varias facciones con tiles | **1 ancla por facción presente** (máx. 3) |
| Facción con 0 tiles | **Sin** ancla de esa facción |
| Tile neutral | Color neutro en piso; **no** genera ancla |

Tener territorio **sí** implica poder tener ancla **si** tenés ≥1 tile.  
Tener territorio **no** implica un tótem por celda.

#### 4) Dos capas de mapa (no son 1:1 ciego)

Decisión de intención:

| Capa | Qué es | Cómo se mueve |
|------|--------|----------------|
| **FPS / tu sesión** | Tu **mapa personal** de iteración: lo que reclamás se ve **ya** en piso + mini-mapa / mapa in-FPS | Feedback inmediato, aprendizaje rápido |
| **Mapa del sitio (país)** | **Puja general de facciones** — el tablero político compartido | No es un espejo frame-a-frame de tu click; incorpora presión de facción, agregados, perfil |

**Perfil del jugador:** guarda tu huella (tiles tocados, defensas, méritos). Esa huella **influye** en el mapa sitio (peso / push de bando), sin que cada gesto personal redibuje el país entero como si fueras el único autor.

Así se evita: “toqué un botón y reescribí Argenlandia sola”.  
Y se sostiene: “lo que hago en el barro **cuenta** para mi bando”.

#### 5) Mock → UX final (mismo contrato)

**Mock (para aprender el verbo):**

- Tiles visibles en piso con color.
- En el centro de cada tile: cartel / botón **Reclamar**.
- Al tocarlo: color → tu facción; mini-mapa / mapa in-FPS se actualizan; se recalculan anclas (0/1/N).

**Después (mismo verbo, mejor gesto):**

- Bandera, alambrar, ritual, costo en recursos, cooldown, riesgo de defensa, desbloqueos.
- Los costos/beneficios se diseñan en oleada; **no** cambian el vocabulario tile/cuadrante/reclamar/construir.

#### 6) Feedback y aprendizaje (fácil de pillar)

El jugador tiene que poder explicar esto en 20 segundos:

> “El piso son 16 tiles. Reclamo uno y se pone de mi color. Si mi facción tiene tiles, hay un tótem de los nuestros; si el enemigo tiene, hay uno de ellos. Construir viene después. El mapa grande del país es la guerra de bandos; acá adentro empujo mi parte.”

Guía deseada:

- Primera vez en cuadrante: tip corto (tiles en el piso / E o botón en el centro).
- Al reclamar: feedback claro (color, sonido, toast mínimo, ancla aparece o se va).
- Al mirar M / mini: mismos colores que el piso.
- Sin jerga de “schema / Firestore” en la cara del jugador.

#### Coherencia con el resto del país

| Sistema | Cómo encaja |
|---------|-------------|
| **JUGAR → capital** | Caés en la **plaza hub** de tu bando (§5.4); de ahí al piso de tiles (§5.3) |
| **Soft travel puertas** | Cambiás de **cuadrante**; la grilla 4×4 es otra, mismas reglas |
| **Lore / carteles** | Cuentan el lugar; en capital también vive en props/NPCs de la plaza |
| **Billetera / perfil** | Trámites en ventanilla de capital; huella hacia la puja del sitio |
| **Demo / campaña** | Afuera del meta mapa (D1/D4); no ensuciar conquista de país |

#### Anti-metas de este contrato

- 16 tótems = 16 tiles.
- Construir sin reclamar.
- Que el mapa sitio ignore por completo lo que hiciste in-FPS.
- Que el mapa sitio sea un paint 1:1 de cada click personal sin puja de facción.
- Cuadrante = “una sola celda” (confusión tile/habitación).

### 5.4 Capitales = hubs de facción (plaza · flavor · director)

Las tres capitales no son “el mismo empty room con otro cartel”. Son la **casa de tu bando**: una **plaza / hub** donde operás en mini y sentís la identidad de la facción.

#### Idea en una frase

> **Misma escena reutilizable (mismos slots / mismas funciones); distinto skin, SFX, VFX, NPCs y props por facción — un director arma la plaza según el bando.**

#### Las tres plazas (mismo menú de verbos, distinto sabor)

| Capital | Facción | Flavor (esencia, no asset list) |
|---------|---------|----------------------------------|
| **Lujania** | Peronia | Popular, denso, cartelera, altavoz, barro con orgullo |
| **Cheto Hills** | Chetoslovaquia | Pulido, vidrio, fila preferente, “amenities” |
| **Villa Esperanza** | Franja Degrassa | Vecinal, feria, taller, radio casera, sobrevivir con estilo |

#### Funciones compartidas (el “qué”)

En **las tres** podés, a groso modo:

- Tramitar identidad (DNI / pasaporte / lo que viva en Billetera).
- **Trabajar** un rato: recursos → plata (o crédito del país).
- **Comprar / vender** en un puesto de mercado chico.
- Curarte / descansar / stash básico de facción.
- Leer lore local, ver estado del bando, salir al mapa / a pelear tiles.

El **verbo es el mismo**; cambia el **cómo se siente** (cola, dialoguito, prop, sonido).

#### Escena reutilizable + director (el “cómo se arma”)

Un **layout fijo de slots** (plaza central):

| Slot (siempre en el mismo lugar del layout) | Función | Ejemplo de skin |
|---------------------------------------------|---------|-----------------|
| Casa / refugio | Recuperar HP / descanso | Rancho · loft · casilla |
| Ventanilla | Trámites (DNI, etc.) | Municipalidad · consulado · junta |
| Puesto / feria | Mercado mini | Verdulería · boutique · trueque |
| Taller / laburo | Convertir recursos → plata | Obra · cowork · taller |
| NPCs con rutina mínima | Vida de plaza | Guardia, vendedor, vecino, burocrata |

El **director de capital** (fantasía de sistema): recibe `facción` → elige el pack de props/SFX/VFX/diálogos para esos slots.  
No hace falta tres niveles distintos desde cero: **una plantilla, tres skins**.

#### NPCs

Rutinas **básicas** (patrulla corta, idle en puesto, cola en ventanilla).  
Alcanza para que la plaza **respire**; no hace falta simulación pesada.

#### Relación con el resto

| Sistema | Encaje |
|---------|--------|
| **JUGAR → capital** | Caés en **tu** plaza, no en un vacío |
| **Billetera** | Los trámites de la ventanilla alimentan DNI/pasaporte/crédito |
| **Territorio (§5.3)** | Desde la plaza salís a reclamar tiles; la capital sigue siendo casa |
| **Lore** | La plaza enseña el bando con el cuerpo; lecturas pasan por el sistema §5.5 |
| **Mercado / laburo** | Mini-loop económico **in-world**; diálogos de puesto = misma motor §5.5 |
| **Diálogo (§5.5)** | NPCs, ventanilla, consolas: mismo sistema, máscaras distintas |

#### Anti-metas de capitales

- Tres mapas totalmente distintos sin slots compartidos (imposible de mantener).
- Capital = solo cartel + ancla, sin nada que hacer.
- Misma estética calcada en las tres (solo cambia el nombre).
- Meter todo el hub web adentro de la plaza de un saque (vía 3: absorción por oleadas).

### 5.5 Sistema de diálogo / interacción (mensaje · opciones · feedback · máscaras)

Hoy el FPS tiene **interactuables + modales de solo lectura + cerrar**.  
Queremos un **sistema interno único** que corra detrás de casi toda interacción “con contenido”: no solo leer un cartel, sino **charlas con ramas**, consolas, trámites, toggles, etc.

#### Idea en una frase

> **Un solo motor: mostrar mensaje → (opcional) elegir opción → (opcional) feedback → seguir el flujo. La “máscara” (cómo se ve y se siente) cambia según el prop; el sistema de fondo es el mismo.**

#### Qué hace el sistema (núcleo)

| Capacidad | Para qué |
|-----------|----------|
| **Mensaje** | Texto / info que el jugador lee |
| **Opciones** | 0…N elecciones (seguir charla, on/off, abrir otra pantalla, confirmar trámite) |
| **Feedback** | Toast, sonido, cambio de mundo, flag, XP, etc. — cuando el paso lo pida |
| **Flujo** | El contenido del siguiente paso depende de la selección (árbol / grafo simple) |

Ejemplos con el **mismo** sistema:

- **NPC:** pregunta → tres respuestas → cambia el texto / abre otra pregunta / cierra con feedback.  
- **Consola / PC / pad:** pantalla de info → opciones para iterar, toggles on/off, volver.  
- **Cartel / lore (hoy):** mensaje + cerrar (opciones = 0; es el caso mínimo).  
- **Ventanilla / formulario:** pasos de trámite con confirmaciones (máscara distinta).

#### Máscaras (presentación), no sistemas distintos

El motor es uno. La **máscara** define cámara, layout y tono:

| Máscara (ejemplos) | Sensación |
|--------------------|-----------|
| **Hablar (NPC)** | Camera-lock al NPC; diálogo abajo; opciones más abajo |
| **Terminal / PC / pad** | Pantalla “dispositivo”; info + lista / switches |
| **Trámite / formulario** | Pasos formales (ventanilla, DNI); confirmaciones claras |
| **Lectura (cartel/tótem)** | Modal tipo actual; foco en texto; cerrar |

Misma API mental: “abrir interacción → pasos → salir”.  
Distinto skin / cámara / chrome según el prop que la disparó.

#### Relación con lo que ya hay

| Hoy | Mañana en esta intención |
|-----|---------------------------|
| `totemModal` solo lectura | Caso mínimo del mismo sistema (mensaje + cerrar) |
| Cartel / tótem / lore | Fuentes que alimentan el motor (y pueden ganar opciones después) |
| Lore archivo | Sigue registrando lo leído; no reemplaza el motor in-world |
| Capital hub (§5.4) | NPCs, ventanilla, consola usan este sistema + máscaras |
| Reclamo tile mock (§5.3) | Puede ser un paso del mismo motor (confirmar reclamo) |

#### Principios

- **Un verbo de fondo**, muchas bocas y máscaras.  
- **PC y touch** al mismo nivel en opciones (D5).  
- **No** un modal nuevo por feature (billetera gorda / mapa grande pueden seguir siendo overlays de país; el *hablar/operar en el mundo* pasa por este sistema).  
- Contenido (qué dice el NPC) ≠ motor (cómo se muestra y se elige).

#### Anti-metas

- Un framework de diálogo distinto por NPC / por consola / por trámite.  
- Solo lectura para siempre (sin opciones ni ramas).  
- Árboles de quest/Biblia gigantes como requisito del v1 del sistema (el motor escala; el contenido gordo puede esperar).  
- Confundir este sistema con chat online o con el wiki del sitio.

#### Contrato C · Diálogo v1 (cerrado en chat — 2026-12-14)

Acuerdo simple para implementar después. Criollo y corto.

**1. Un paso =**
- **Mensaje** (siempre)
- **Opciones** 0…N (si 0, es “solo leer”, como el cartel de hoy)
- **Feedback** opcional al elegir / al cerrar

**2. Abrir / cerrar**
- Abrir: **E** o clic en el prop
- Cerrar: opción tipo **Cerrar / Listo / Chau**, o **ESC**
- ESC no debe dejar el mundo roto (misma disciplina que `beginModalPause` hoy)

**3. Máscaras en v1 (las cuatro nombradas)**
| Máscara | Uso |
|---------|-----|
| **Lectura** | Cartel / tótem / lore texto |
| **Hablar** | NPC: camera-lock, diálogo abajo, opciones abajo |
| **Terminal** | PC / pad / consola |
| **Trámite** | Ventanilla / formulario |

La implementación puede ir por oleadas; el contrato ya las incluye.

**4. Ramas**
- Cada opción apunta a un **id de paso** o a **fin**
- Grafo simple (sin scripts raros en v1)

**5. Feedback v1**
- Toast / copy visible
- **Flag** leída / hecho (para Lore o “ya hablé”)
- Cerrar cuando toque
- Sin economía / quests gordas en este contrato

**6. Contenido**
- El prop lleva un **id de diálogo**
- Los pasos viven en **JS/JSON local** in-FPS
- Sin CMS / Firestore editorial en v1

**Fuera de v1**
- Chat online, wiki del sitio, Biblia/misiones largas, scripting por opción

**Done cuando**
- Un cartel viejo se puede abrir por el mismo motor (máscara Lectura)
- Un NPC mock hace pregunta → 2–3 opciones → otro paso o fin + toast/flag
- ESC / Cerrar salen limpio
- Cambiar de máscara no inventa otro sistema

---

## 6. Cómo llegar ahí — tres vías (esencia)

Detalle en [`GAME-STRATEGY.md`](./GAME-STRATEGY.md):

| Vía | Idea bruta |
|-----|------------|
| **1 · Migrar el sitio dentro del FPS** | Meter pantallas del hub adentro del FPS. Reusa UI; arrastra legado. |
| **2 · Olvidar el sitio; rehacer en el FPS** | Cortar el hub; rehacer esencia nativa. Limpio; big-bang. |
| **3 · FPS-shell + absorción progresiva · ADOPTADA** | FPS = shell. Web = capa fina. País se absorbe por oleadas como overlays nativos, reusando backend. |

**Vía técnica cerrada:** vía 3 (D0/D0b). **D1–D8 cerradas** — ver STRATEGY §6.

**Matiz de ejecución reciente:** Oleada 0 no empezó rediseñando el menú interno del FPS; empezó **simplificando la capa web** (splash, home, JUGAR→capital) para que el puente ya empuje el juego madre. Eso no reabre D0: es el boot fino de la vía 3.

---

## 7. Cohesión y navegación (principio)

| Dimensión | Queremos |
|-----------|----------|
| Entrada | Splash → hogar **LA GRIETA** (web fina hoy; FPS mañana) |
| JUGAR | Facción → capital / cuadrante (defend); no FPS pelado |
| País | Mapa, lore, comunidad, perfil — hacia overlays del FPS |
| Identidad | Una marca, un tono, mismos bandos |
| Input | PC y touch/pad al mismo nivel (D5) |
| Modos | Demo vs territorio **nombrados** (D1/D4); demo ≠ botón JUGAR del home |
| Salidas | Destino = mapa/país o cerrar cliente (D8) |

**Menos puertas. Más claras.** Una decisión grande por pantalla cuando se pueda.

---

## 8. Pilares del loop núcleo (auditoría)

1. **Facción** — ¿refuerza pertenencia y conflicto?
2. **Territorio** — ¿veo tiles en el piso y el color cambia al reclamar?
3. **Acción** — ¿verbo claro: reclamar tile (construir opcional después)?
4. **Consecuencia** — ¿mi mapa personal responde ya; el sitio absorbe puja de bando?
5. **Lore** — ¿el lugar tiene identidad?
6. **Presencia** — ¿hay (o habrá) gente / avatar / comunidad?

Lo que no empuje estos pilares → secundario, demo o corte.

---

## 9. Futuro en la fantasía (sin el cómo)

- Creación de **avatar**, foro fuerte, **mercado sitio gordo**, Mecenas, CheMario — **aparcados este ciclo (D6)**; el **mercado mini / laburo en capital** vive en §5.4
- **Capitales con director + packs de flavor** — oleada cuando toque (después de tiles visibles / reclamo mock si hace falta)
- **Lore** como superficie de absorción (después de mapa/facción)
- Creator / mundos como **taller**, no entrada (D2)
- Enganche del **modo La Grieta / demo** del FPS al mismo loop territorial

---

## 10. Anti-metas

- Volver a un hub web gordo como lobby principal
- Que JUGAR abra el FPS sin facción/celda (meta país invisible)
- Que mapa/lore/perfil solo existan fuera del juego para siempre
- Que playground/lab/creator griten más que el mapa
- Que “Salir al sitio” sea el centro de gravedad
- Mobile como afterthought
- Influencia/territorio como número invisible
- 16 tótems = 16 tiles; construir sin reclamar; confundir tile con habitación
- Que el mapa sitio sea paint 1:1 de cada click personal (sin puja de facción)

---

## 11. Norte en una frase

> **La Grieta es un país-virtual con piel de Rust: la cara es el juego; hoy la web te deja entrar limpio a la capital de tu bando; en el cuadrante el piso son 16 tiles que reclamás (y después podés construir); tu mapa personal responde ya, el mapa del sitio es la puja de facciones; mañana abrís y ya estás en el FPS, con mapa, facción, lore y perfil adentro — con una demo limpia aparte del meta del mapa.**

---

## Documentos

| Doc | Rol |
|------|-----|
| [`GAME-STATUS.md`](./GAME-STATUS.md) | As-is |
| **Este archivo** | To-be esencia (norte FPS + puente web + territorio §5.3 + capitales §5.4 + diálogo §5.5) |
| [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) | Contraste, vías 1/2/3, oleadas |

*Documento de intención. No prescribe APIs ni sprints.*

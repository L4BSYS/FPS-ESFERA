# La Grieta — Intención de producto (target)

> **Qué es este documento:** la **esencia** de hacia dónde queremos llevar el producto: feel, cohesión, foco del jugador y fantasía madre. No es un plan de implementación ni un wireframe detallado.
>
> **Pareja:** [`GAME-STATUS.md`](./GAME-STATUS.md) (hoy) · [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) (contraste, vías de arquitectura, oleadas).
>
> **Idioma del diseño (D5):** **PC y touch/pad al mismo nivel** — diseñar ambos desde el inicio (no touch-first exclusivo).
>
> **Actualización:** incorpora la **capa web transitoria** (splash + home simplificado + JUGAR → capital) como puente hacia el norte FPS-portal, sin cambiar la idea madre.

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
2. **Territorio** — ¿el mapa cambia de forma legible?
3. **Acción** — ¿verbo claro al entrar al cuadrante?
4. **Consecuencia** — ¿se ve el efecto sin cambiar de “app”?
5. **Lore** — ¿el lugar tiene identidad?
6. **Presencia** — ¿hay (o habrá) gente / avatar / comunidad?

Lo que no empuje estos pilares → secundario, demo o corte.

---

## 9. Futuro en la fantasía (sin el cómo)

- Creación de **avatar**, foro fuerte, mercado, Mecenas, CheMario — **aparcados este ciclo (D6)**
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

---

## 11. Norte en una frase

> **La Grieta es un país-virtual con piel de Rust: la cara es el juego; hoy la web solo te deja entrar limpio y te tira a la capital de tu bando; mañana abrís y ya estás en el FPS, con mapa, facción, lore y perfil adentro — empujando territorio, con una demo limpia aparte del meta del mapa.**

---

## Documentos

| Doc | Rol |
|------|-----|
| [`GAME-STATUS.md`](./GAME-STATUS.md) | As-is |
| **Este archivo** | To-be esencia (norte FPS + puente web fina) |
| [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) | Contraste, vías 1/2/3, oleadas |

*Documento de intención. No prescribe APIs ni sprints.*

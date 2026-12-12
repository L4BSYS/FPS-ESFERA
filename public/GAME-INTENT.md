# La Grieta — Intención de producto (target)

> **Qué es este documento:** la **esencia** de hacia dónde queremos llevar el producto: feel, cohesión, foco del jugador y fantasía madre. No es un plan de implementación ni un wireframe detallado.
>
> **Pareja:** [`GAME-STATUS.md`](./GAME-STATUS.md) (hoy) · [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) (contraste, vías de arquitectura, oleadas).
>
> **Idioma del diseño (D5):** **PC y touch/pad al mismo nivel** — diseñar ambos desde el inicio (no touch-first exclusivo).

---

## 1. Idea madre

Crear un **país-virtual**: un foro jugable / hub social con **piel de Rust**.

El **juego madre** es el **push de facciones** sobre un **mapa territorial**: conquistar / defender celdas, empujar al bando, ver el país cambiar. El FPS no es “otro producto”: es la **cara y el portal de entrada** a ese juego madre.

A lo bruto:

> **Abrís el sitio y ya estás en el FPS.**  
> Mapa, comunidad, lore, perfil/avatar, y el resto de lo que hoy vive en la web, se alcanza **desde adentro del FPS**.  
> Seguís peleando territorio con skin de supervivencia (Rust-like); el metajuego de facciones sigue siendo el norte; el FPS es la puerta y el cuerpo.

No es “un sitio con un FPS adentro”. Es **La Grieta en primera persona**, con el país (mapa, bandos, lore, gente) como capas del mismo cliente.

| Pieza | Rol en la fantasía |
|-------|-------------------|
| **FPS** | Cara main · portal · cuerpo en el territorio |
| **Mapa** | Tablero político-territorial (accesible desde el FPS) |
| **Facciones** | “Nosotros vs ellos” que da sentido a cada acción |
| **Lore / comunidad / perfil** | Identidad y pertenencia del país-virtual (también desde el FPS) |
| **Demo / modo prueba** | Probar la grieta sin confundirla con la guerra del mapa |

Skin de Rust = supervivencia cruda, bases, loot, peligro, UI humilde cuando hace falta — **sin** ensalada de modos. El “hub” deja de ser un portal web separado y pasa a ser **capa de país dentro del mismo cliente FPS**.

---

## 2. Dolores que queremos curar

### 2.1 Dos productos pegados → un solo portal

Hoy sitio y FPS se sienten distintos. La intención nueva va más lejos que “misma marca”: el FPS **es** la entrada. El jugador no “sale al sitio para usar el mapa”; **abre el mapa (y el resto) desde el juego**.

### 2.2 Ensalada de botones

Demasiadas puertas en web y en menús del FPS. Queremos navegación **intuitiva / moderna / minimalista / ordenada**, usable en **PC y touch** (D5): pocas acciones grandes (mapa / territorio / facción / perfil / demo), talleres atrás.

---

## 3. Fantasía del jugador (feel / flow)

### Quién soy

Un vecino de Argenlandia con **bando**. Más adelante: **avatar**. Hoy ya importan facción, presencia en el mapa, huella en la grieta.

### Sesión típica deseada

1. **Abrir La Grieta** → aterrizás en el **FPS** (no en un home web de enlaces).
2. Desde el FPS: ver estado del país / **mapa** / bando / lore / perfil.
3. **Actuar** — entrar a un cuadrante/tile y pelear con propósito (atacar / defender / empujar).
4. **Ver consecuencia** — el mapa y la facción reflejan lo que pasó (sin “volver a otra app”).
5. (Opcional) **Modo prueba / demo** — sentir la grieta sin ser el meta territorial.

Flow: **corto, táctil, una promesa clara por pantalla**, siempre dentro del mismo cliente.

### Cómo debería sentirse

| Capa | Feel |
|------|------|
| Entrada | Ya estoy *en* La Grieta (FPS), no en un portal genérico |
| País (overlays) | Mapa, lore, comunidad, perfil — mismo tono que el juego |
| FPS (cuadrante) | Cuerpo en el barro: riesgo, facción, ancla, captura/defensa |
| FPS (demo) | Probar sin contaminar el meta del mapa |
| Social | Gente detrás de los bandos (chat, perfil, futuro avatar) |

---

## 4. Arquitectura de producto deseada (esencia)

```text
        ┌─────────────────────────────────────────────┐
        │            CLIENTE = FPS (cara main)         │
        │  portal · mundo 3D · menús país · overlays   │
        │                                             │
        │   ┌─────────┐  ┌──────────┐  ┌───────────┐ │
        │   │  DEMO   │  │  MAPA /  │  │ LORE ·    │ │
        │   │  prueba │  │ CUADRANT │  │ COMUNIDAD │ │
        │   │         │  │ FACCIÓN  │  │ PERFIL    │ │
        │   └─────────┘  └────┬─────┘  └───────────┘ │
        │                     │                       │
        │                     ▼                       │
        │            pelear tile / ancla               │
        │            → territorio + push facción       │
        └─────────────────────────────────────────────┘
                         ▲
                         │ boot / deep link / PWA (capa fina)
```

### 4.1 Demo / modo prueba

Entrada clara para **probar** el feel de La Grieta (p.ej. experiencia campaña), **separada** del meta mapa/cuadrantes. No es playground/lab/creator como puerta principal.

### 4.2 Núcleo: mapa · cuadrantes · facciones

- Mapa = tablero (ahora **dentro** del flujo FPS).
- Cuadrante = verbo de facción (atacar / defender / empujar).
- Resultado = territorio + push de bando, legible al cerrar el combate.
- Lore de lugar amarra *por qué peleo acá*.

Playground, lab, creator, etc. = **talleres**, no frente.

---

## 5. Cómo llegar ahí — tres vías (esencia)

El deseo (“todo el país accesible desde el FPS”) se puede encarar de tres maneras. El detalle de trade-offs y recomendación vive en [`GAME-STRATEGY.md`](./GAME-STRATEGY.md); acá solo la esencia:

| Vía | Idea bruta |
|-----|------------|
| **1 · Migrar el sitio dentro del FPS** | Meter las pantallas/flujos actuales del hub (mapa, lore, perfil, comunidad…) *adentro* del cliente FPS (paneles, iframes, shell embebido). Reutiliza UI existente; arrastra legado. |
| **2 · Olvidar el sitio; rehacer la esencia en el FPS** | El hub web deja de ser producto. Se captura lo conceptual (bandos, mapa, influencia, lore, perfil, social) y se **reproduce de cero** como UI nativa del FPS. Limpio; más costo y riesgo de big-bang. |
| **3 · FPS-shell + absorción progresiva · ADOPTADA** | El FPS **es** el shell del producto. La web queda **capa fina** (boot, auth, deep links, PWA, SEO si hace falta) que abre directo al FPS. Las superficies de país se van **reconstruyendo como overlays nativos** del FPS, reusando **backend/esencia** (Firebase, facciones, territorio, influence) — **sin** emigrar el jQuery/Bootstrap del sitio de un saque ni reescribir todo el día uno. Absorción por oleadas: primero mapa-en-FPS, luego perfil/facción, lore, comunidad… |

**Vía técnica cerrada:** vía 3 (D0/D0b). **D1–D8 cerradas** por cuestionario — ver [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) §6 (nota: D5 = PC+touch al mismo nivel; D6 = aparcado este ciclo).

---

## 6. Cohesión y navegación (principio)

| Dimensión | Queremos |
|-----------|----------|
| Entrada | Abrir La Grieta ≈ estar en el FPS |
| País | Mapa, lore, comunidad, perfil **desde** menús/overlays del FPS |
| Identidad | Una marca, un tono, mismos bandos |
| Input | PC y touch/pad al mismo nivel (D5) |
| Modos | Demo vs territorio **nombrados y siempre visibles** (D1/D4) |
| Salidas | Destino = mapa/país o cerrar cliente (D8); no “Salir al sitio” como centro |

**Menos puertas. Más claras.** Una decisión grande por pantalla cuando se pueda.

---

## 7. Pilares del loop núcleo (auditoría)

1. **Facción** — ¿refuerza pertenencia y conflicto?
2. **Territorio** — ¿el mapa cambia de forma legible?
3. **Acción** — ¿verbo claro al entrar al cuadrante?
4. **Consecuencia** — ¿se ve el efecto sin cambiar de “app”?
5. **Lore** — ¿el lugar tiene identidad?
6. **Presencia** — ¿hay (o habrá) gente / avatar / comunidad?

Lo que no empuje estos pilares → secundario, demo o corte.

---

## 8. Futuro en la fantasía (sin el cómo)

- Creación de **avatar**, foro fuerte, mercado, Mecenas, CheMario — **aparcados este ciclo (D6)**; vuelven cuando el núcleo país-en-FPS esté asentado
- **Lore** como superficie de absorción (después de mapa/facción), sin ser el foco ahora
- Creator / mundos como **taller**, no entrada (D2)

---

## 9. Anti-metas

- Seguir usando el sitio web como lobby principal mientras el FPS es “el juego de adentro”
- Que mapa/lore/perfil solo existan fuera del FPS
- Que playground/lab/creator griten más que el mapa
- Que “Salir al sitio” sea el centro de gravedad del flow
- Mobile como afterthought
- Influencia/territorio como número invisible

---

## 10. Norte en una frase

> **La Grieta es un país-virtual con piel de Rust cuya cara es el FPS: abrís y ya estás adentro; desde ahí abrís mapa, facción, lore y perfil; el juego madre es empujar tu bando conquistando territorio — con una demo limpia aparte del meta del mapa.**

---

## Documentos

| Doc | Rol |
|------|-----|
| [`GAME-STATUS.md`](./GAME-STATUS.md) | As-is |
| **Este archivo** | To-be esencia (incluye FPS como cara main) |
| [`GAME-STRATEGY.md`](./GAME-STRATEGY.md) | Contraste, vías 1/2/3, oleadas |

*Documento de intención. No prescribe APIs ni sprints.*

# Contrato de portabilidad — Flavor del menú FPS (HTML monolítico)

> **Para qué es este doc:** que otra IA (o diseñador) genere un **HTML monolítico de look & feel** del menú de La Grieta FPS, de forma que después se pueda **portar al código real** con el mínimo de reinterpretación.
>
> **No es** un redesign de información ni de flujo. La **organización del contenido ya está cerrada**. Este contrato fija **cáscara, slots, nombres y límites técnicos** del mock.
>
> **Consumidor del HTML:** el equipo / IA que mantiene `games/FPS` (shell `rg-shell`, rail DOM, CSS en `retro.css`).

---

## 1. Objetivo del HTML que tenés que entregar

Un **solo archivo `.html`** (CSS embebido en `<style>`, sin build) que muestre el **flavor visual** de:

1. **Menú madre** (cold start / post-JUGAR del sitio)
2. **Menú ESC** (pausa in-partida)

Misma gramática visual en ambos. El HTML es un **mock navegable por pestañas** (click cambia el panel derecho). No hace falta que “juegue”; sí hace falta que se vea y se entienda cada pantalla.

**Éxito =** quien porte el HTML puede decir:  
“este bloque del mock = este nodo del shell real”, sin inventar una arquitectura nueva.

---

## 2. Arquitectura real (obligatorio respetar)

El FPS **no** usa canvas para el menú. Usa **DOM + CSS** encima del juego (Three.js abajo, menú arriba).

```text
┌─────────────────────────────────────────────────────────────┐
│  SHELL (panel overlay)                                      │
│  ┌──────────┬─────────────────────────────────────────────┐ │
│  │ RAIL     │  HEAD: título de familia + SISTEMA (iconos) │ │
│  │ (izq.)   ├─────────────────────────────────────────────┤ │
│  │ familias │  DISPLAY / BODY                             │ │
│  │ + chrome │  (solo contenido de la familia activa)      │ │
│  │          │  ✗ sin barra lateral adentro del display    │ │
│  │          │                                             │ │
│  └──────────┴─────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

| Zona | Rol | En el mock HTML |
|------|-----|-----------------|
| **Shell** | Contenedor del menú | Un `.shell` por pantalla (madre / esc) |
| **Rail** | Navegación de familias (única barra vertical) | Columna izquierda fija |
| **Head** | Título + **SISTEMA** (iconos = mismos destinos que el rail) | Fila superior del panel derecho |
| **Display** | Contenido de la familia activa | Área derecha; **prohibido** meter otro rail/nav vertical |
| **Chrome rail** | Acciones de marco (Menú principal, Volver al sitio) | Arriba/abajo del rail, no mezcladas como “contenido” |

**Regla dura:** el display **nunca** tiene barra lateral de navegación. Solo el rail del shell.

---

## 3. Inventario de pantallas (no inventar familias)

### 3.1 Menú madre

**Rail (en este orden):**

1. Jugar  
2. Tutorial  
3. Modos  
4. Social  
5. Opciones  

**Pie del rail:** Volver a La Grieta → abre panel de **confirmación** en el display (no salir a ciegas).

**SISTEMA (head):** 5 iconos = mismos 5 destinos del rail (sin texto o con tooltip).

| Familia | Contenido del display (ya acordado; solo flavor) |
|---------|--------------------------------------------------|
| **Jugar** | Kicker genérico (“La Grieta”) · slogan · texto corto · CTA grande **JUGAR** (debajo, llamativo). **Sin** card de cuadrante. |
| **Tutorial** | Misma estética que Jugar · CTA Empezar / o MODOS si completo |
| **Modos** | Lista vertical de filas (icono + título + blurb): La Grieta, Tutorial, Combat Lab, Playground, Crear mundo |
| **Social** | Lista igual: Con amigos, Mis mundos, Comunidad, Crear mundo |
| **Opciones** | Sonido, teclas, controles/sensibilidad, cuenta (mismo contenido que ESC→Opciones) |
| **Confirm salir** | Título pregunta · texto · Quedarme · Confirmar salida |

Slogan canónico (no cambiar copy a menos que el pedido diga lo contrario):

> Explora & Craftea. Construye & Combate. Comercia & Conquista!

### 3.2 Menú ESC (partida)

**Chrome arriba del rail:** botón destacado **Menú principal**.

**Rail:**

1. Jugador  
2. Tecnología  
3. Argenlandia  
4. Opciones  

**Pie del rail:** Volver a La Grieta → confirmación en display.

**SISTEMA (head):** primero icono **Menú principal**, luego iconos de las 4 pestañas.

| Familia | Contenido del display |
|---------|------------------------|
| **Jugador** | Badge compacto de sector/cuadrante (**sin botones**) · HP/estado · atajo Mochila · CTA **CONTINUAR** · (opcional) herramientas de construcción. **Sin** bloque “Mundos” / links a playground. |
| **Tecnología** | Placeholder de árbol/tech (cards o nodos visuales; no hace falta lógica) |
| **Argenlandia** | Card **gorda** de sector/cuadrante (barra ancla, modo, tile, etc.) + botón **Volver a La Grieta** · debajo mocks: Mapa / Lore / Perfil (próximamente) |
| **Opciones** | **Idéntico** al panel Opciones del madre |
| **Confirm salir** | Igual patrón que en el madre |

---

## 4. Contrato HTML — estructura semántica obligatoria

Usá **estos `data-*` (o IDs equivalentes)**. No renombres las familias en el markup.

```html
<!-- Madre -->
<section data-shell="mother" class="shell">
  <aside data-rail="mother" class="rail">...</aside>
  <div class="main">
    <header data-head="mother" class="head">
      <h1 data-title></h1>
      <nav data-system="mother" class="system">...</nav>
    </header>
    <div data-display="mother" class="display">
      <article data-panel="jugar">...</article>
      <article data-panel="tutorial" hidden>...</article>
      <article data-panel="modos" hidden>...</article>
      <article data-panel="social" hidden>...</article>
      <article data-panel="opciones" hidden>...</article>
      <article data-panel="exit-confirm" hidden>...</article>
    </div>
  </div>
</section>

<!-- ESC -->
<section data-shell="esc" class="shell">
  <aside data-rail="esc" class="rail">
    <button data-chrome="menu-principal">...</button>
    <!-- tabs -->
    <button data-chrome="volver-sitio">...</button>
  </aside>
  ...
  <div data-display="esc" class="display">
    <article data-panel="jugador">...</article>
    <article data-panel="tecnologia" hidden>...</article>
    <article data-panel="argenlandia" hidden>...</article>
    <article data-panel="opciones" hidden>...</article>
    <article data-panel="exit-confirm" hidden>...</article>
  </div>
</section>
```

**Valores `data-panel` permitidos:**  
`jugar` | `tutorial` | `modos` | `social` | `opciones` | `exit-confirm` | `jugador` | `tecnologia` | `argenlandia`

Botones de rail / sistema: `data-go="jugar"` (etc.) que solo muestran/ocultan `data-panel`.

CTA importantes:

- `data-cta="deploy"` → JUGAR (madre)  
- `data-cta="continuar"` → CONTINUAR (ESC)  
- `data-cta="exit-confirm"` / `data-cta="exit-abort"`  

Badge vs card de territorio:

- `data-territory="badge"` → solo en Jugador (compacto, sin botones)  
- `data-territory="card"` → solo en Argenlandia (completo + salir)

---

## 5. Qué está permitido (flavor)

- CSS moderno: variables, flex/grid, tipografía display, bordes, glow, scanlines, noise sutil en CSS, degradés, glass/blur **ligero**
- Iconos: emoji, SVG inline, o icon font embebido
- Microinteracciones CSS: hover, pulse en CTA JUGAR, transiciones cortas
- Dos shells en la misma página (tabs “Vista: Madre | ESC” arriba del mock para comparar)
- Paleta y tipografía **propuestas** (documentá hex y font names en un comentario al tope del HTML)

## 6. Qué está prohibido (rompe portabilidad)

| Prohibido | Por qué |
|-----------|---------|
| **Canvas / WebGL / Three** para el menú | El menú real es DOM |
| React / Vue / Svelte / build step | El entregable debe abrir en doble-click |
| Iframes a Figma u otros | Queremos un archivo único |
| Segundo rail **dentro** del display | Viola la regla de producto |
| Renombrar familias (ej. “Home”, “Settings”, “Map”) | Rompe el mapa mental ya cerrado |
| Meter el cuadrante en el panel **Jugar** del madre | Decisión explícita: no |
| Sustituir listas Modos/Social por carousels 3D / maze de pantallas | El contenido es lista de filas |
| Lógica de juego, Firebase, pointer-lock | Fuera de scope del mock |
| “Salir al sitio” sin pantalla de confirmación | El flujo real confirma |

---

## 7. Look de referencia (sin pixelar por vos)

Orientación de tono (podés empujar el flavor, no el layout):

- País-virtual / Rust-like: crudo, industrial, HUD de supervivencia, no clean-saas  
- Ya existe en prod una base “retro green terminal” (`Press Start`-ish); el mock puede **evolucionar** esa piel o proponer variante, pero manteniendo la **cáscara de 2 columnas**  
- CTA primario: grande, debajo del texto, imposible de no ver  
- Touch-friendly: targets ≥ 44px en rail y SISTEMA  

Si proponés tipografías web, usá Google Fonts por `<link>` o `@import` (una o dos familias máx.).

---

## 8. Checklist de entrega (la otra IA debe marcar)

- [ ] Un solo `.html` monolítico, abre offline (salvo fonts CDN)  
- [ ] Shells **madre** y **esc** presentes  
- [ ] `data-shell` / `data-rail` / `data-display` / `data-panel` / `data-system` usados  
- [ ] Display sin nav vertical interna  
- [ ] Madre→Jugar sin card de cuadrante; ESC→Jugador con badge; ESC→Argenlandia con card + salir  
- [ ] Opciones madre y ESC visualmente el mismo bloque  
- [ ] CTA JUGAR con énfasis (tamaño + pulse o equivalente CSS)  
- [ ] Comentario al inicio: paleta (hex), fuentes, y 5 líneas de “intención de flavor”  
- [ ] Sin canvas / sin framework  

---

## 9. Prompt corto sugerido (para pegarle a la otra IA)

```text
Leé el contrato MENU-FLAVOR-CONTRACT.md y generá UN html monolítico
que mockee el menú madre + ESC de La Grieta FPS.

Respetá la cáscara rail|head+sistema|display, los data-panel listados,
y las prohibiciones (no canvas, no rail dentro del display, no cuadrante
en Jugar del madre). El contenido/información ya está definido: tu trabajo
es FLAVOR visual (tipografía, color, bordes, glow, CTA pulse).

Al final del archivo, un comentario con paleta hex + fuentes + intención.
```

---

## 10. Cómo se porta después (para quien recibe el HTML)

| Mock | Código real (orientativo) |
|------|---------------------------|
| `data-shell="mother"` | `#mainMenu` / `renderMainMenu` (`19-levels.js`) |
| `data-shell="esc"` | `#pauseMenu` / `createPauseMenu` (`09-menu.js`) |
| Rail / system | `.rg-rail` / `.rg-system` (`retro.css`) |
| Paneles | `renderPlayIntro`, `renderModosFamily`, … / tabs ESC |
| Territory badge/card | `badgeHtml` / `infoHtml` (`34-host.js`) |
| Opciones compartidas | `settingsHost` / `mountSharedOptionsInto` |

El porte debería ser sobre todo **tokens CSS + clases**, no reescribir el árbol de información.

---

*Contrato vivo: si cambia una familia o la regla del display, actualizar este archivo antes de pedir un nuevo mock.*

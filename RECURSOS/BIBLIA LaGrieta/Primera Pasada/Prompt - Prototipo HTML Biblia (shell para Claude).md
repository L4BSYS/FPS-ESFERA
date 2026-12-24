# Prompt para Claude — Prototipo HTML “Biblia La Grieta” (SOLO SHELL + PLACEHOLDERS)

Pegá todo lo que está bajo “PROMPT” a Claude.  
Objetivo: que arme el **soporte visual/interactivo**. Los textos reales los integra después otro agente/humano desde la biblia.  
Claude **no** debe inventar lore canónico serio: solo **placeholders** obvios (`[TÍTULO NUDO 0]`, `Lorem lore…`, etc.).

---

## Contexto breve (para vos / para Claude)

Producto híbrido:
1. **Portada brochure Argentek** (humor negro, “tech cuántica”, CTA).
2. **Pasillo 2D de cartas** = timeline de nudos 0–11 (NO es 3D).
3. **El Loco / Limbo** = carta/túnel especial que atraviesa el pasillo (no un nudo numerado más).
4. Paneles de **contratos cerrados** (llave, presente/burbuja, enganche, etc.) por click/expand.
5. Biblia **unificada**, **solo lectura**, **solo contratos cerrados** (nada de triage, fricciones ni “n.1/n.2” en UI).

Compatible (yapa) con https://jugandoenlagrieta.web.app/ : esa web carga fragmentos HTML en `#content` vía jQuery AJAX (como `historia.html`), usa Bootstrap + jQuery + animate.css, SPA simple.

---

## PROMPT

```text
Necesito un PROTOTIPO HTML de soporte (shell) para showcasear una “biblia narrativa” de un universo llamado La Grieta. 

IMPORTANTE — Alcance:
- Construí SOLO la carcasa UI/UX + navegación + slots de contenido.
- TODOS los textos de lore deben ser PLACEHOLDERS claramente marcados (ej. “[NUDO 0 — TÍTULO]”, “[MINICONTRATO: una frase]”, “TODO: pegar respiración Era 7”). No escribas lore canónico inventado como si fuera final.
- Un solo entregable preferido: `biblia.html` autónomo que abra directo en el navegador (CSS/JS inline o archivos hermanos mínimos: `biblia.css`, `biblia.js`).
- **CRÍTICO — cero servidor:** tiene que abrirse con **doble click** en el `.html` (`file://…`). Prohibido cualquier cosa que obligue a `localhost`, `npx serve`, Live Server, fetch a JSON externos, ES modules que fallen en file://, o “hay que levantar un server”. Si usás CSS/JS hermanos, que sean relativos y funcionen en file://. Preferible TODO inline en un solo `biblia.html` para maximizar que el doble click ande siempre.
- Español en labels de UI.
- Solo lectura. Solo click/expand. Sin login, sin backend, sin build step (nada de React/Vite/npm obligatorio).
- Tono visual: mezcla brochure corporativo cínico + mito argentino nocturno (humor negro). Oscuro, tipografía legible, mobile-friendly.

────────────────────────────────────────
CONCEPTO DE PRODUCTO (HÍBRIDO A+B)
────────────────────────────────────────

A) PORTADA “ARGENTEK BROCHURE”
- Hero estilo aviso publicitario de viaje en el tiempo / “modificá el ayer”.
- Jerga falsa-cuántica de marketing.
- CTA primario: entrar al pasillo / “Contratar salto” / “Ver letra chica” (el copy exacto puede ser placeholder).
- Un disclose de “letra chica” que revele que lo que sigue es la biblia (placeholder).

B) PASILLO 2D DE CARTAS (NO 3D)
- “Pasillo” = corredor visual horizontal (o wrap) de CARTAS/FICHAS clickeables = nudos temporales 0…11.
- NO uses Three.js ni mundo caminable. Es UI 2D tipo tarot/timeline.
- Carta especial “EL LOCO” (Limbo): no es un escalón más en la secuencia escolar; es el TÚNEL entre eras. Debe verse distinto (overlay, carta flotante, o transición). Placeholder de explicación.

Al click de una carta del pasillo:
- Abrir panel/drawer/modal con slots:
  - Título
  - Época blanda
  - Una frase
  - Minicontrato (lista corta)
  - Eco faccional (opcional)
  - Nota “arcilla/niebla” si aplica
Todos esos campos = placeholders.

C) BLOQUES DE CONTRATOS CERRADOS (fuera o junto al pasillo)
Navegación secundaria o accordion/tabs con slots para (IDs estables, ver contrato de datos abajo):
- Nucleo (respiración / qué es este universo)
- Llave (Virgen/beacon + caja + máquina)
- Limbo / El Loco (túnel)
- Presente / Burbuja / Era 7 (starting point)
- Enganche (cómo arranca el viajero)
- Saber del beacon (quién sabe qué)
- Embale / origen de la caja
- Niebla (custodia opaca + tarifario-gesto + glitch raro) — agrupar “cosas deliberadamente no cerradas en detalle”
No inventes el contenido real; dejá placeholders con esos nombres de sección.

D) FOOTER / META
- “Biblia unificada — placeholder creativo — solo lectura”
- Sin mencionar creadores n.1/n.2 en la UI.

────────────────────────────────────────
TOOLS / COMPONENTES QUE TIENE QUE TENER EL HTML
(Para que después se pueda integrar la biblia real sin rediseñar)
────────────────────────────────────────

1) Router UI simple por hash o data-attributes:
   - `#brochure` | `#pasillo` | `#contrato/<id>` | `#nudo/<0-11>` | `#loco`
2) Componente CardRail (pasillo):
   - Render de N cartas desde un array JS
   - Scroll horizontal con snap si es posible
   - Estado selected
3) Componente CardDetail (panel de nudo)
4) Componente ContratoPanel (accordion o tabs de contratos)
5) Componente LocoOverlay / LocoCard (túnel)
6) BrochureLanding con CTA → pasillo
7) DATA LAYER OBLIGATORIO (contrato de portado de contenido):
   Un objeto global o módulo claro, por ejemplo `window.LA_GRIETA_BIBLIA = { ... }`
   con esta forma mínima (placeholders adentro):

   {
     meta: { title, subtitle, toneNote },
     brochure: { headline, subhead, ctaLabel, finePrint },
     loco: { title, oneLiner, bullets[] },
     nodos: [
       { id: 0, title, epoch, oneLiner, contract: [], factionEcho, fogNote },
       … hasta id: 11
     ],
     contratos: [
       { id: "nucleo", title, body[], bullets[] },
       { id: "llave", ... },
       { id: "limbo", ... },
       { id: "burbuja", ... },
       { id: "enganche", ... },
       { id: "saber", ... },
       { id: "embale", ... },
       { id: "niebla", ... }
     ]
   }

   La UI DEBE leer SOLO de ese objeto (no hardcodear copy suelto en el HTML excepto chrome de UI: “Pasillo”, “Cerrar”, etc.).
   Así después reemplazamos placeholders sin tocar el layout.

8) Accesibilidad básica: focus, Esc cierra paneles, botones con aria-label.
9) Responsive: en mobile el rail apila o scrollea; paneles full-screen.

────────────────────────────────────────
COMPATIBILIDAD CON jugandoenlagrieta.web.app (YAPA)
────────────────────────────────────────

Esa web es una SPA vieja: jQuery + Bootstrap; carga HTML parcial en `#content` (ej. historia.html).

Entregá el prototipo en MODO DUAL:

1) Modo STANDALONE (default): `biblia.html` completo con `<html>`… funciona abriéndolo solo.

2) Modo EMBED (mismo archivo o `biblia-embed.html`):
   - Fragmento pensado para inyectarse en `#content` SIN pelearse con el shell del sitio.
   - Envolver TODO en un root único: `<div id="lagrieta-biblia-root" class="lagrieta-biblia">…</div>`
   - CSS scopiado bajo `.lagrieta-biblia` (evitar romper Bootstrap global; podés usar prefijo; no resetear `body` a lo bestia en modo embed).
   - JS namespaced: `window.LaGrietaBiblia = { init(rootEl), destroy() }`
   - `init` debe poder llamarse después de un AJAX inject.
   - No requerir ES modules ni bundler (scripts clásicos).
   - Opcional: si detectás `window.jQuery`, no dependas de él; vanilla primero.
   - Documentá al final del archivo (comentario HTML) cómo engancharlo tipo:
     loadBiblia: $.ajax('biblia-embed.html') → $('#content').html(output) → LaGrietaBiblia.init(document.getElementById('lagrieta-biblia-root'))

No hace falta implementar el menú del sitio live; solo dejar el embed listo para que n.1 lo sume fácil si le gusta.

────────────────────────────────────────
LO QUE NO QUIERO
────────────────────────────────────────

- No 3D / Three.js / WebGL.
- No lore canónico inventado “bonito” que después haya que borrar: PLACEHOLDERS explícitos.
- No secciones de “fricción”, “triage”, “creador 1 vs 2”, gameplay, Unity, pricing tables numéricas.
- No login Firebase.
- No multi-page app compleja.
- No servidores locales ni instrucciones tipo “corré X para verlo”. El test de aceptación es: doble click al HTML → se ve y se navega.

────────────────────────────────────────
ENTREGABLE
────────────────────────────────────────

1. `biblia.html` (standalone) + si hace falta `biblia.css` / `biblia.js`
2. `biblia-embed.html` (fragmento) O un flag/modo en el mismo JS documentado
3. Comentario breve al tope: cómo editar `LA_GRIETA_BIBLIA` y cómo embeber en jugandoenlagrieta.web.app
4. 12 nodos placeholder (0–11) + bloque loco + 8 contratos listados arriba, todos con texto dummy marcado

Empezá por el data object + rail + brochure; después detalle panels. Priorizá claridad de slots sobre ornamentación.
```

---

## Notas internas (NO pegar a Claude salvo que quieras)

### 1) Repaso biblia → qué se showcasea (contenido real, post-Claude)

| Slot UI | Fuente en biblia |
|---------|------------------|
| Brochure | Tono Argentek puterío + mentira cuántica |
| Nudos 0–11 | §4.3 + §4.1.x |
| El Loco | §3.5 |
| nucleo | §1 + §5.2 respiración |
| llave | §3.4 + Manuel §5.7 |
| limbo | §3.5 |
| burbuja | §5.3 |
| enganche | §5.5 |
| saber | §5.6 |
| embale | §5.7 |
| niebla | §5.8 + §5.9 + §5.10 |

### 2) Tools decididas (resumen)

Brochure · CardRail 2D · CardDetail · Loco · ContratoPanels · Hash router · **Data object único** · Dual standalone/embed · CSS scopiado.

### 3) Contrato de portado

Quien integre después solo rellena `LA_GRIETA_BIBLIA` y no rediseña. Embed = mismo patrón que `historia.html`.

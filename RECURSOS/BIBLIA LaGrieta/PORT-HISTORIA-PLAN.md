# Port Historia — auditoría mock → pestaña nativa

> **Estado:** v1 **Opción A hecha** — pestaña Historia = head nativo + frame (libro iframe / wiki toggle), espejo de Mapa.  
> **Referencias:** `historia-sitio-extracto.md`, `libro-contenido-extracto.md`, `public/historia/libro.html`, `.site-historia`.

---

## 1. Qué hay hoy

### A) Pestaña Historia (sitio)

| Aspecto | Hoy |
|---------|-----|
| Carga | `loadTimeline()` → AJAX `historia.html` dentro de `#content` |
| Forma | **Wiki larga** scroll vertical: índice anclas, secciones (Origen, Cronología, Facciones, Espejo, Geografía, Personajes, Objetos, Mundo jugable, Lo que nos une, Glosario) |
| Layout | `.wiki` max-width ~1120px, padding; **no** ocupa viewport como el mapa; scrollea el documento del hub (header 56 + footer 40) |
| Feel | Archivo / enciclopedia; mucho texto; búsqueda local |
| Contenido | ~26k chars extractados → `historia-sitio-extracto.md` |

### B) `la_grieta_libro.html` (mock / RECURSOS)

| Aspecto | Hoy |
|---------|-----|
| Forma | **Libro por slides** fullscreen propio (`html/body` height 100%, `overflow: hidden`) |
| Shell | Topbar (capítulo + progreso) · stage scroll interno · nav Atrás/Siguiente · índice overlay |
| Datos | JSON `#libro-data`: 8 capítulos, **17 slides**, tipos `texto` / `eleccion` (+ narb por facción) |
| Arte | Props pixel en canvas (grids en JSON); max-width app **760px** (pensado mobile/mock, no hub) |
| Estado | `localStorage` `lagrieta_libro_v1` (capítulo, slide, facción elegida, visitados) |
| Contenido | Pitch corto / onboarding narrativo → `libro-contenido-extracto.md` |

### C) Referencia Mapa (nativo en hub)

```text
header (nav)
└─ #content
   └─ .site-map (max-width ~1080, centrado)
      ├─ .site-map-head (eyebrow + título + lead + “abrir ↗”)
      └─ .site-map-frame
         height: calc(100vh - 250px); min-height 480;
         overflow hidden; border-radius; iframe 100%
footer
```

Principios: **contenido centrado**, **máxima área útil** entre chrome del sitio, **sin pelear con scrollbars del browser** en el frame principal (el scroll vive *adentro* del frame si hace falta).

---

## 2. Relación de contenidos (no son 1:1)

| Libro (mock) | Wiki Historia |
|--------------|---------------|
| País roto / tres bandos | Origen + Facciones (mucho más largo) |
| Elegí tu gente (elección) | No hay gesto de elección; solo lectura |
| Capital / municipio / laburo / yermo | Eco en Mundo jugable / Geografía |
| Libro roto / cierre | No equivalente |

**Conclusión:** el libro **no reemplaza** el chorizo wiki; es otra **forma** (experiencia guiada). El wiki es referencia/archivo. Conviene **convivencia**: libro = entrada / ritual; wiki = profundidad (o fases).

---

## 3. Auditoría mock → nativo (antes de codear)

### Problemas del mock en el hub

1. **Viewport:** `100vh` + `overflow:hidden` en `html/body` pelea con header/footer del sitio.  
2. **Ancho 760px:** en desktop del hub se ve “app chica”; el mapa usa ~1080 y frame alto.  
3. **Standalone:** asume ser la página entera; en `#content` hay que **iframe o shell embebido** con altura `calc(100vh - chrome)`.  
4. **Tipografía Georgia / estética libro** vs chrome Bootstrap del hub — hay que **hermanar** (eyebrow, bordes, radio como `.site-map`) sin matar el feel libro.  
5. **Touch:** ya tiene prev/next; en hub también teclado/swipe opcionales.  
6. **Persistencia:** key local OK; opcional atar a uid después.  
7. **Elección de facción:** en sitio real el bando ya puede existir (gate). El slide `eleccion` debe **respetar facción logueada** o ser “solo lectura / lore” si ya hay alignment.  
8. **Doble fuente de verdad:** wiki HTML vs JSON libro — a mediano plazo **una fuente** (MD/JSON) → render.

### Criterios “se siente nativo” (checklist)

- [ ] Misma “caja” mental que Mapa: head corto + frame grande centrado  
- [ ] Sin scrollbar de `body` molesta; scroll solo dentro del libro/wiki  
- [ ] Desktop: frame ~`calc(100vh - 220–260px)`, min-height razonable  
- [ ] Mobile: usable con nav inferior del libro; no recortado por footer  
- [ ] “Abrir en pestaña ↗” opcional (como mapa) para fullscreen real  
- [ ] No romper nav LA GRIETA / HISTORIA / MAPA  

---

## 4. Opciones de implementación

### Opción A — Embed del libro (como Mapa) · **recomendada v1**

`loadTimeline()` monta:

```text
.site-historia (misma familia CSS que .site-map)
  head: “Archivo / Libro de La Grieta”
  frame: iframe → libro.html (portado a public/historia/ o games/…)
  opcional: link “Abrir archivo completo (wiki) ↓” o tab secundaria
```

| Pros | Contras |
|------|---------|
| Paridad UX con Mapa | Iframe (pointer / focus) |
| Mock se porta con pocos cambios de CSS de viewport | Dos URLs que mantener |
| Ship rápido del ritual narrativo | Wiki sigue siendo scroll aparte o segunda vista |

### Opción B — Libro nativo en `#content` (sin iframe)

Reimplementar shell del libro con CSS del hub (flex column en `#content`).

| Pros | Contras |
|------|---------|
| Un solo DOM; más “nativo” | Más trabajo; riesgo de pelear estilos globales |
| Mejor teclado/a11y | |

### Opción C — Solo wiki “mapa-izada”

Envolver wiki actual en frame scroll interno estilo mapa; **no** portar libro aún.

| Pros | Contras |
|------|---------|
| Rápido polish | Pierde la mecánica slide/elección/arte del libro |

### Opción D — Híbrido por fases (alineado a vía 3)

1. **v1:** Opción A (libro en frame) + head nativo.  
2. **v1b:** Wiki accesible desde índice del libro o toggle “Archivo”.  
3. **v2:** Contenido unificado (MD/JSON) → ambos renders.  
4. **Después:** absorción in-FPS (Lore ya existe; Biblia = otra oleada).

---

## 5. Recomendación

**Fase 0 (esta conversación):** extractos OK · plan OK · **acordar opción**.  
**Fase 1:** Port visual nativo estilo Mapa + libro en iframe (A) o shell nativo (B).  
**Fase 2:** Decisión facción vs gate sitio; no forzar re-elección.  
**Fase 3:** Destilar wiki → MD canónico; no perder el chorizo.  
**No hacer aún:** borrar wiki; meter libro crudo a pantalla completa tapando nav.

---

## 6. Archivos generados en BIBLIA

| Archivo | Rol |
|---------|-----|
| `historia-sitio-extracto.md` | Chorizo wiki actual |
| `libro-contenido-extracto.md` | Texto/slides del JSON del libro |
| `la_grieta_libro.html` | Mock interactivo (fuente) |
| `PORT-HISTORIA-PLAN.md` | Este plan |

---

## 7. Pregunta de cierre

¿Seguimos con **Opción A (embed tipo Mapa)** como v1, **B (nativo sin iframe)**, o **C (solo polish wiki)**?

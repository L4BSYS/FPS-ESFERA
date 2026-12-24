# Brief — 3 líderes carismáticos (posters / lore)

Canon visual para Historia (`c2` del tour cosmético).  
**Estado:** los tres están en `public/historia/libro.html` (`lider_perron`, `lider_bigotia`, `lider_pocho`) solo en el tour cosmético de su facción (`c2`).  
**No** cableados al FPS ni a lore coleccionable por ahora.

Pipeline: brief → Imagine / Narb → PIXEL_ART_MASTER_3000 → JSON `imagenes` (**64×96** preferido si ya hay Narb; 32×40 OK).

**Regla de set:** los tres son “poster de pared” con silueta legible a thumbnail; **no** mismo encuadre.  
**Encuadre:** Perron y BigotIA = **busto** ¾. Pocho = **emblema de cuerpo entero** (monumento / San Jorge), no retrato.

| ID asset (JSON)        | Nombre en juego | Facción            | Color acento |
|------------------------|-----------------|--------------------|--------------|
| `lider_perron`         | **Perron**      | Peronia            | `#C53A27`    |
| `lider_bigotia`        | **BigotIA**     | Chetoslovaquia     | `#3B6FE0`    |
| `lider_pocho`          | **Pocho**       | Franja de Grasa    | `#D3A928`    |

Nombres de archivo concepto (sugeridos): `concepto-perron.png`, `concepto-bigotia.png`, `concepto-pocho.png`.

---

## 1) Perron — Peronia

### Quién es
Parodia cariñosa / absurda del **líder carismático estilo Perón**: balcón, pecho hinchado, mirada de “el pueblo soy yo”… pero con **orejas de perro** y **hocico de perro**. Sigue siendo un humanoide en traje de líder; las orejas y el hocico son el chiste, no un furry full-body.

### Nombre
**Perron** (canon). No “Perón”.

### Traits fijos (no negociar entre variantes)
- Orejas de perro (caninas, proporcionales a la cabeza; visibles sobre el peinado).
- Hocico de perro corto/medio (nariz húmeda, no snout de dibujo infantil extremo).
- Cabello oscuro peinado hacia atrás / “líder de época”.
- Torso de traje oscuro o levita; posible banda/sash roja o escarapela (sin texto).
- Expresión solemne-carismática, ligeramente ridícula por el hocico.
- Edad: adulto maduro (no joven, no anciano caricaturesco).

### Mood / facción
Calor, mito, pueblo, anti-asepsia. Poster que se cuelga en Lujania y se besa o se discute.

### Prompt Imagine (copiar tal cual)

> Bust portrait poster of Perron, a charismatic mid-20th-century Argentine-style political leader parody: human body in a dark formal suit with a red sash, slicked-back black hair, proud chest-out pose looking slightly past the camera. He has clear dog ears on top of his head and a short dog snout with a wet nose, still readable as a statesman parody not a full furry. Flat graphic poster illustration, bold shapes, limited palette with deep red accent (#C53A27), high-contrast silhouette, centered composition, head and shoulders only, plain muted warm background, no text, no logos, no crowd.

**Aspect ratio:** `2:3` o `1:1` (busto). Preferir `2:3`.

### Anti-deriva
- No lobo / no anime snout enorme.
- No Evita al lado, no balcón con muchedumbre (eso es escena; acá es poster).
- No collar de perro ni correa.

---

## 2) BigotIA — Chetoslovaquia

### Quién es
Parodia de **militar bigotudo** (arquetipo Videla / proceso) cruzado con **Terminator**: todavía **más humano que máquina**. Un ojo (o cuenca) rojo cibernético, placas o cables discretos en sien/cuello; el resto es cara humana, bigote, gorra o uniforme de gala frío.

### Nombre
**BigotIA** (canon en libro). Subtítulo interno: “Videla × T-800, mayoría carne”.

### Traits fijos
- Bigote militar marcado.
- Un ojo rojo brillante / lente (izquierdo o derecho: **fijar izquierdo del personaje** = derecha en imagen si mira de frente — documentar en el PNG final: *ojo cibernético = izquierda del personaje*).
- 1–3 detalles cyber visibles: placa en sien, cable fino al cuello, junta metálica en mandíbula — **pocos**, no exoesqueleto.
- Uniforme militar gris/verde frío o negro; gorra opcional de oficial.
- Expresión hierática, orden, amenaza limpia.
- Piel todavía humana (arrugas, poros sugeridos en concepto; en pixel se simplifica).

### Mood / facción
Silencio, filas, aire filtrado, “el orden es la moral”. Poster de vigilancia en el Litoral.

### Prompt Imagine (copiar tal cual)

> Bust portrait poster of BigotIA, a cold Argentine military strongman parody merged with a subtle Terminator hybrid: human face with a thick dark mustache, pale skin, stern eyes, one cybernetic red glowing eye and a few small metal plates and thin cables at the temple and neck, still mostly flesh not robot. Grey-blue formal military uniform, peaked cap optional, rigid posture, looking straight at the viewer. Flat graphic poster illustration, bold shapes, limited palette with steel blue accent (#3B6FE0), high-contrast silhouette, centered head-and-shoulders composition, plain cool grey background, no text, no logos, no weapons in frame.

**Aspect ratio:** `2:3` o `1:1`. Preferir `2:3`.

### Anti-deriva
- No full chrome skull / no endoesqueleto a la vista.
- No dos ojos rojos (rompe el “más humano que máquina”).
- No swastikas ni insignias históricas reales; inventar geometría abstracta si hace falta distintivo.

---

## 3) Pocho — Franja de Grasa

### Quién es
Parodia / homenaje jugable de **Pocho Lepratti**, el **Ángel de la Bicicleta**: activista/hippie de barrio en bici, cercanía, viveza buena, asamblea. En La Grieta es el **mito-símbolo** de Villa Esperanza — no una burla cruel; el humor viene del mundo (basura→algo, mate, viveza), no de humillar al referente.

**No es un retrato.** Es un **emblema de prócer**: misma lógica visual que San Jorge vs. el dragón / monumento ecuestre, pero la montura es la **bicicleta** y el monstruo es una **serpiente** bajo la rueda o el pie.

### Nombre
**Pocho** en UI corta; en lore largo: **Pocho, el Ángel de la Bicicleta**.

### Traits fijos
- **Figura de cuerpo entero** (o 3/4 alto), leíble como estatua/poster de plaza — no close-up de cara.
- Barba y pelo largo (silueta de hippie/activista); la cara es **secundaria** (pocos píxeles, sin “acting”).
- Ropa sencilla: camisa y pantalones holgados; sin uniforme militar ni traje de líder.
- **Composición canónica:** jinete/ciclista en diagonal heroica, bicicleta clara (rueda + cuadro), **pisando / aplastando una serpiente** en el suelo (eco San Jorge vs. dragón).
- Aureola mínima opcional (círculo fino, sticker); si ensucia el pixel, sacar.
- Alas: **no** (o apenas un trazo esquemático); el “ángel” lo da el mito + la pose, no CGI de plumas.

### Mood / facción
Poca bandera, mucha viveza; asamblea; “manejate, gato”. Poster que alguien pegó con cinta. El símbolo dice: el barrio vence a la vibora.

### Prompt Imagine (copiar tal cual)

> Monumental emblem poster of Pocho, the Angel of the Bicycle: a full-body folk-hero statue composition inspired by Saint George slaying the dragon, but the hero rides a bicycle instead of a horse and crushes a snake under the front wheel or foot. Long hair and beard, simple loose shirt and pants, calm upright heroic pose, face small and secondary — this is a plaza monument symbol, not an emotional bust portrait. Bold graphic silhouette, high contrast, limited mustard-gold accent (#D3A928), flat propaganda/folk poster illustration, centered full figure, dusty warm plain background, no text, no logos, no blood, no guns, no police, respectful mythic tone.

**Aspect ratio:** `2:3` (vertical monumento). Evitar `1:1` si recorta rueda o serpiente.

### Anti-deriva
- **No busto / no close-up de expresión** (eso comunica mal el mito).
- No escena de tiroteo ni realismo documental de 2001.
- No ángel hollywoodense con alas plumosas enormes.
- No serpiente gore ni dragón fantasy hiperdetallado: vibora/serpiente clara, 2–3 formas.
- No caballo disfrazado: tiene que leerse **bicicleta** a thumbnail.

---

## Spec compartida → Master 3000

| Campo | Valor |
|-------|--------|
| Salida pixel | **32×40** celdas (canon) |
| Paleta | “Usar paleta del juego” ON |
| Máx. colores | **12–16** |
| Fondo | transparente (`transparentIndex: -1`) |
| Export | JSON Master + PNG ×8 para review móvil |
| Claves libro | `DATA.imagenes.lider_perron` / `lider_bigotia` / `lider_pocho` |
| Slide | `c2` variantes: `arte: [{ prop: "marco_poster" }, { imagen: "lider_…" }]` (o solo imagen si el marco se integra después) |

### Checklist de aprobación del trío
- [ ] Perron / BigotIA: busto a escala parecida.
- [ ] Pocho: **cuerpo entero** emblemático (excepción a propósito).
- [ ] Se reconoce el chiste/mito de cada uno a thumbnail.
- [ ] Perron: orejas + hocico legibles.
- [ ] BigotIA: un solo ojo rojo + bigote; carne > metal.
- [ ] Pocho: bicicleta + serpiente pisada legibles; cara no es el foco.
- [ ] Sin texto en el bitmap.
- [ ] Mismo “set” de posters La Grieta (paleta / borde / peso), aunque Pocho no sea busto.

---

## Notas de port / copy (para cuando se cablee)

Texto actual `c2` (ajustar nombres si hace falta):

- Peronia: *Perron te mira desde la pared…*
- Cheto: *BigotIA te observa…* (ya calza)
- Franja: *Pocho, el Ángel de la Bicicleta…* (hoy dice “El Ángel de la Bicicleta” — unificar a **Pocho** en UI)

Esto **no** elige facción de perfil; es lore visual cosmético / coleccionable.

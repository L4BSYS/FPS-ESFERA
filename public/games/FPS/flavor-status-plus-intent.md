# Flavor — Status + Intent

**Proyecto:** La Grieta FPS (`public/games/FPS`)  
**Fecha:** 2026-12-15 · **pasada docs:** 2026-12-28  
**Alcance:** look / feel / estética / flavor (no balance ni networking)  
**Estado del intent:** **bajada canónica cerrada** (2026-12-15) — do/don't + párrafo; moodboard sigue abierto  
**Estructura del doc:** orden de **dirección artística** (causal), no orden histórico de exploración.

> **Brújula (2026-12-28):** **§0 Intent** es la fuente de verdad de art/feel. Los inventarios §§2–14 son foto histórica (dic-15) y pueden estar atrasados vs el runtime actual (refactor de paths + LOOK pixel shipped). Producto vivo → [`GAME-BACKLOG.md`](../../GAME-BACKLOG.md). Paths canónicos hoy: `js/config/identity.js`, `js/assets/look.js` (+ `look-catalog.js`, `look-gov.js`, `look-urban*.js`).

Este documento es el registro monolítico de status + intent. El intent es brújula de cohesión para art/UI/audio passes.

### Cómo leerlo

1. **§0 Intent** — párrafo canónico + do/don't + rules (fuente de verdad).  
2. **§1 Catálogo identidades** — contrato 1:1 (paso 1 de fabricación).  
3. **§2–§12 Status por capa** — foto dic-15; contrastar con código antes de implementar.  
4. **§13 Copy** — voz (gap fino).  
5. **§14 Coherencia + deuda** — tensiones; varias ya movidas o parcialmente cerradas.  
6. **§15 Norte LOOK pixel** — contrato + **runtime shipped** (props/floors/biomas); moodboard / body LOOK / iconos custom siguen abiertos.  
7. Docs hijos se miden contra §0 + §1 + §15.


---

## 0. Intent + pillars *(cerrado 2026-12-15)*

### Párrafo canónico

**La Grieta** es sátira absurda de una Argentina futura rota: sobrevivís entre trámites, bandos y chatarra útil. El gag y la crítica mandan; el survival FPS es el vehículo, no el alma. Se siente **trámite + calle + grieta** (DNI, ventanilla, rioplatense, instituciones ridículas) — sin folklore de souvenir. El look es **procedural honest**: flat, cajas, color, “hecho con lo que hay”; eso *es* el estilo, no un placeholder avergonzado. UI y mundo hablan el mismo idioma de escasez burocrática y humor negro.

### Centro de gravedad

| Rol | Eje |
|-----|-----|
| **Manda** | Absurdo / sátira / crítica social |
| **Acompaña** | Distopía de bandos, post-apo de escasez, futuro pobre (tech improvisada) |
| **Vehículo** | Loop FPS survival (cosechar, craft, base, combate) |
| **Lectura “Argentina”** | Trámite + calle + grieta (papeles, bandos, copy); no mate, no postcard |

### Pilares (mapa)

| Eje | Qué aporta bajo este intent |
|-----|------------------------------|
| **Absurdo / sátira** | Centro: el mundo es ridículo y peligroso a la vez |
| **Crítica social** | Bandos, papeles, influencia, contención — se tiene que *leer* |
| **Argentina / Argenlandia** | DNI, ventanilla, nombres de bando, tono rioplatense |
| **Post-apocalipsis** | Escasez y reparación como staging del gag |
| **Futuro pobre** | Tech rota / improvisada; nunca cyber limpio |
| **Distopía** | Territorio, oleadas, bases — el chiste tiene dientes |

### Principio de cohesión

> Lo que se ve, se oye, se lee y se agarra debería sentirse del **mismo mundo**: chatarra útil, burocracia absurda, humor negro, futuro pobre — sátira jugable, no FPS genérico con skin argentina.

### Do (5)

1. **Priorizar el gag estructural** (sistema, copy, rituales: trámite, bandos, carteles) sobre realismo militar.  
2. **Leer Argentina como trámite + calle + grieta** — papeles, ventanilla, rioplatense.  
3. **Abrazar procedural honest** — flat shading, siluetas claras, materiales de color; la pobreza de medios es diegética.  
4. **Unificar lectura** — mismo idioma entre props, cuerpos, UI, VFX/SFX y menús (DNI/trámite como norte de “papeles”).  
5. **Dejar que el silencio y el bed tenso carguen** — el vacío también es chiste negro.

### Don't (5)

1. **No** hacer survival serio que “a veces tiene humor”. El humor manda.  
2. **No** folklore de souvenir (mate-asado-bandera como sticker) ni cyberpunk pulido.  
3. **No** avergonzarse del box-doll / flat / emoji-provisorio fingiendo AAA.  
4. **No** dejar capas huérfanas (NPC “robot” con cara humana, iconos distintos por pantalla, cielo sky-blue genérico sin intención).  
5. **No** saturar con OST épica ni gag visual constante que mate la amenaza: el absurdo necesita dientes.

*(Las **rules 1–7** de fabricación abajo tienen el mismo peso que estos do/don't.)*

### Decisiones de producción (cerradas)

| Tema | Decisión |
|------|----------|
| **Fabricación visual** | Procedural honest / chatarra útil = estilo final de esta etapa (no “placeholder a esconder”) |
| **Emoji UI** | **Puente temporal** — unificar 1:1 ahora; meta a iconografía custom alineada al mundo |
| **Música** | **Híbrido:** bed ruido + creaks + silencio tenso como base; gotas/procedural como capa actual; puerta abierta a tracks reales después sin obligar reemplazo total |
| **Lectura AR** | Trámite + calle + grieta |

### Desafíos / rules (constraints de fabricación)

Reglas del mismo campo que el intent: si un asset, VFX, SFX o UI las rompe, no entra — aunque “se vea lindo”.

| # | Rule | Implica |
|---|------|---------|
| 1 | **Sin assets externos** | No GLB/texturas/SFX/fonts de store o packs ajenos. Todo se genera en código, canvas, o assets *propios* del proyecto. Web Audio + Three procedural = default. |
| 2 | **Barato y eficiente en código** | Pocas draw calls, geo compartida, materiales reutilizados, sin sistemas pesados “por belleza”. El costo de runtime cuenta como estética. |
| 3 | **Llamativo o con impacto** | Silueta, color o motion tienen que *pegar* a distancia o en el momento del beat (pickup, hit, trámite). Barato ≠ invisible. |
| 4 | **Fácil lectura simbólica** | Se entiende qué es en un vistazo (herramienta, peligro, bando, papel). Priorizar símbolo claro sobre detalle realista. |
| 5 | **Paridad 1:1 con iconos futuros** | Cada prop/sistema jugable tiene *un* glifo canónico. Hoy emoji puente; mañana icono custom — misma identidad, sin variantes por pantalla. |
| 6 | **Reutilizable al máximo** | Kits, paletas, builders, sockets, recetas VFX/SFX y tokens CSS se comparten. Un martillo = mismo idioma en mundo, viewmodel, HUD e icono. |
| 7 | **Híbrido toyscale ↔ auteur** | Base **Playmobil / Minecraft / Roblox**: bloques, proportions legibles, juguete. Capa **Fallout / Skyrim / AAA personalizado**: lore, sátira, papeles, bandos, atmósfera con dientes. Ni Lego vacío ni AAA cosplay. |

**Fórmula corta:** *juguete procedural con alma de sátira argentina — sin store assets, barato, simbólico, 1:1, reutilizable, impacto alto.*

### Aún abierto (no bloquea el intent)

- ~~Paleta canónica~~ → `COLOR` + roles world/ui (§2)  
- Moodboard / referencias ancla  
- CRT on/off  
- Cuándo y cómo reemplazar emoji por iconos custom (**propios**, rule 1+5) — ver §15 LOOK (mismo grid → icono)  
- Forma exacta de la OST futura (si llega: **propia** o procedural; no pack externo)  
- Inventario y bible de copy (§13)  
- Art pass meshes → `identityColor` / eventual `LOOK` (§15)  
- Alinear hex site (`factions.js`) con `*-ui` del FPS  
- Hasta dónde estirar el polo “Fallout/AAA” sin romper toyscale (rule 2+7)

### Semillas a no pisar (amplificar)

- **Argenlandia / papeles:** billetera, DNI crema, “República de Argenlandia”, máscara dialog trámite  
- **Bandos con nombre propio:** Peronia / Chetoslovaquia / Franja Degrassa ↔ rojo/azul/amarillo  
- **Absurdo útil:** hamburguesa, toxina, llave dorada, fauna que “poliniza” nodos  
- **Base precaria:** mesa con bandera ámbar, claim ring, dispenser chatarra  
- **Lectura del mundo:** carteles + tótems + dialog 4 máscaras  
- **Procedural honest:** box-doll + flat shading  
- **Atmósfera extrema ya cableada:** presets blood / void  
- **Tutorial por carteles:** voz en el espacio  

### Moodboard / referencias

**Gap:** no hay moodboard en repo. Próximo paso de dirección: 5–10 anclas visuales/sonoras alineadas a este párrafo.

---

## 1. Catálogo maestro de identidades jugables *(paso 1 — contrato)*

**Propósito:** una fila = una identidad que el jugador agarra, ve o reconoce. Fuente de verdad para props, iconos (hoy emoji / mañana custom), nombres ES y tints simbólicos. Medido contra §0 (intent + rules 1–7).

**Estado:** v1 inventariado desde código. `glifo_futuro` vacío = pendiente de iconografía propia. `color_token` = nombre de token (hex bible en §2 / pass posterior).

### Leyenda

| Campo | Significado |
|-------|-------------|
| `clase` | tool / arma / recurso / consumible / ammo / llave / gear / prop-base / nodo / bloque / struct / papel / bando / zona / criatura / ui-meta |
| `glifo_hoy` | emoji puente (rule 5: unificar ya) |
| `glifo_futuro` | mismo significado, asset propio (rule 1) |
| `color_token` | tint simbólico reutilizable |
| `silueta` | lectura toyscale en 3–6 palabras |
| `reuso` | builders / kits / APIs compartidas |
| `ok` | ¿cumple barato + simbólico + sin externo? (✓ / ~ / ✗) |

### 1.1 Tools / armas / holdables

| id | nombre_ES | clase | glifo_hoy | glifo_futuro | color_token | silueta | reuso | ok |
|----|-----------|-------|-----------|--------------|-------------|---------|-------|-----|
| `hands` | Manos | tool | ✊ | | `skin` | puños vacíos | melee fists / actionBtn | ✓ |
| `pistol` | Pistola | arma | 🔫 | | `metal-gun` | slide + cañón + grip | ITEM_DEFINITIONS · toolMount · holster | ✓ |
| `hammer` | Martillo de obra | tool | 🔨 | | `metal-tool` + `wood-haft` | mango + cabeza garra | ITEM_DEFINITIONS · build mode | ✓ |
| `axe` | Hacha de leñador | tool | 🪓 | | `metal-tool` + `wood-haft` | mango + hoja | ITEM_DEFINITIONS · harvest wood | ✓ |
| `pickaxe` | Pico minero | tool | ⛏️ | | `metal-tool` + `wood-haft` | mango + doble punta | ITEM_DEFINITIONS · harvest stone/metal | ✓ |
| `torch` | Antorcha | tool | 🔥 | | `wood-haft` + `flame` | palo + llama | ITEM_DEFINITIONS · PointLight | ✓ |

### 1.2 Consumibles / ammo / llaves / gear

| id | nombre_ES | clase | glifo_hoy | glifo_futuro | color_token | silueta | reuso | ok |
|----|-----------|-------|-----------|--------------|-------------|---------|-------|-----|
| `food` | Comida | consumible | 🍎 | | `food` | hamburguesa | ITEM_DEFINITIONS · heal | ✓ |
| `toxin` | Toxina | consumible | ☠️ | | `toxin` | frasco verde | ITEM_DEFINITIONS · damage self | ✓ |
| `bandage` | Venda | consumible | 🩹 | | `paper-white` + `accent-red` | rollo + tira | ITEM_DEFINITIONS · recipe dressing | ✓ |
| `pistolAmmo` | Balas de pistola | ammo | 📦 | | `ammo-box` | caja + casquillos | ITEM_DEFINITIONS · mag/reserve | ✓ |
| `key_golden` | Llave dorada | llave | 🔑 | | `gold-key` | llave + glow | ITEM_DEFINITIONS · door · CanvasTexture | ✓ |
| `backpack1` | Mochila de lona | gear | 🎒 | | `gear-bag` | (sin mesh mundo) | inventory capacity · tech | ~ |
| `backpack2` | Mochila reforzada | gear | 🎒 | | `gear-bag` | (sin mesh mundo) | inventory capacity · tech | ~ |
| `backpack3` | Mochila de explorador | gear | 🎒 | | `gear-bag` | (sin mesh mundo) | inventory capacity · tech | ~ |
| `tutorial_bag` | Mochila tutorial | gear | 🎒 | | `gear-bag` | tela + correas + hebilla | buildTutorialBagModel | ✓ |

**Nota `pistolAmmo`:** 📦 reservado a balas (§1.7).  
**Nota backpacks (~):** mismo glifo para 3 tiers — ok toyscale; diferenciar por frame/badge en icono futuro.

### 1.3 Recursos sueltos + nodos

| id | nombre_ES | clase | glifo_hoy | glifo_futuro | color_token | silueta | reuso | ok |
|----|-----------|-------|-----------|--------------|-------------|---------|-------|-----|
| `branch` | Rama | recurso | 🪵 | | `res-wood` | palito + ramita | pickup → wood chip | ✓ |
| `pebble` | Piedra suelta | recurso | 🪨 | | `res-stone` | 3 dodecaedros | pickup → stone chip | ✓ |
| `scrap` | Chatarra | recurso | ⚙️ | | `res-metal` | placa + tornillo | pickup → metal chip | ✓ |
| `node:wood` | Árbol / tocón | nodo | 🪵 | | `res-wood` | tocón + hojas | buildResourceNodeModel | ✓ |
| `node:stone` | Roca mineable | nodo | 🪨 | | `res-stone` | montículo rocas | buildResourceNodeModel | ✓ |
| `node:metal` | Mineral | nodo | ⚙️ | | `res-metal` | rocas + cristales | buildResourceNodeModel | ✓ |

**✓ cerrado:** `node:metal` usa el mismo glifo que scrap/chip → **⚙️** (ver §1.7).

### 1.4 Base / placeables / estructuras / bloques

| id | nombre_ES | clase | glifo_hoy | glifo_futuro | color_token | silueta | reuso | ok |
|----|-----------|-------|-----------|--------------|-------------|---------|-------|-----|
| `workbench` | Mesa de trabajo | prop-base | 🛠 | | `claim-amber` | mesa + tornillo + bandera | placeWorkbench · claim ring | ✓ |
| `chest` | Cofre | prop-base | 🧰 | | `wood-prop` | caja + tapa + pestillo | container storage | ✓ |
| `dispenser` | Dispenser de munición | prop-base | 🏭 | | `metal-prop` + `ok-green` | caja + slot verde | container ammo · tech | ✓ |
| `bench_chest` | Cofre de mesa | prop-base | 🏗️ | | `wood-prop` | upgrade mesh mesa | tech upgrade | ~ |
| `bench_dispenser` | Dispenser de mesa | prop-base | 🏭 | | `metal-prop` | upgrade mesh mesa | tech upgrade | ✓ |
| `struct:stairs` | Escalera | struct | 🪜 | | `wood-prop` | peldaños | creator | ✓ |
| `struct:door` | Puerta | struct | 🚪 | | `wood-prop` + `gold-key` | puerta + candado | creator · key | ✓ |
| `struct:platform` | Plataforma | struct | 🛖 | | `struct-neutral` | caja baja ancha | creator | ~ |
| `struct:cube` | Cubo | struct | 🧱 | | `struct-neutral` | cubo 3³ | creator | ✓ |
| `struct:wall` | Muro | struct | 🚧 | | `struct-neutral` | placa vertical | creator | ✓ |
| `block:wood` | Bloque madera | bloque | 🟫 / swatch | | `res-wood` | cubo 1³ | buildBar · grid | ~ |
| `block:stone` | Bloque piedra | bloque | ⬜ / swatch | | `res-stone` | cubo 1³ | buildBar · grid | ~ |
| `block:metal` | Bloque metal | bloque | ⬛ / swatch | | `res-metal` | cubo 1³ | buildBar · grid | ~ |
| `cartel` | Cartel | prop-base | — | | `paper-sign` | marco + cara texto | placeCartel · CanvasTexture | ✓ |
| `totem` | Tótem | prop-base | — | | `faction-*` / role | piedra + joya | placeTotem · FactionAnchor | ✓ |
| `enemy:spawn` | Spawn enemigo | ui-meta | 👾 | | `zone-spawn` | marker creator | creator only | ✓ |

**✓ cerrado:** dispenser / bench_dispenser → **🏭**; ammo item → **📦**. Mesa → **🛠** (sin VS16). Ver §1.7.

### 1.5 Papeles / bandos / zonas / criaturas (lectura simbólica)

| id | nombre_ES | clase | glifo_hoy | glifo_futuro | color_token | silueta | reuso | ok |
|----|-----------|-------|-----------|--------------|-------------|---------|-------|-----|
| `paper:dni` | DNI | papel | 🪪 | | `paper-cream` | documento crema | wallet | ✓ |
| `paper:passport` | Pasaporte | papel | 🛂 | | `paper-cream` | (locked) | wallet | ✓ |
| `paper:credit` | Crédito | papel | 🏦 | | `paper-cream` | (locked) | wallet | ✓ |
| `paper:map` | Mapa (billetera) | papel | 🗺️ | | `paper-cream` | (locked) | wallet | ✓ |
| `bando:neutro` | Sin bando | bando | — | | `bando-neutro` | accent verde menú | data-bando | ✓ |
| `bando:peronia` | Peronia | bando | — | | `faction-red` | shirt + accent rojo | FACTION_SHIRT · CSS | ✓ |
| `bando:chetoslovaquia` | Chetoslovaquia | bando | — | | `faction-blue` | shirt + accent azul | FACTION_SHIRT · CSS | ✓ |
| `bando:franja` | Franja Degrassa | bando | — | | `faction-yellow` | shirt + accent oro | FACTION_SHIRT · CSS | ✓ |
| `faction:red` | Rojos | bando | — | | `faction-red` | banda mundo | = Peronia | ✓ |
| `faction:blue` | Azules | bando | — | | `faction-blue` | banda mundo | = Chetoslovaquia | ✓ |
| `faction:yellow` | Amarillos | bando | — | | `faction-yellow` | banda mundo | = Franja | ✓ |
| `zone:heal` | Zona cura | zona | — | | `zone-heal` | anillo verde piso | world-zone | ✓ |
| `zone:spawn` | Zona spawn | zona | — | | `zone-spawn` | anillo naranja piso | world-zone | ✓ |
| `zone:damage` | Zona daño | zona | — | | `zone-damage` | anillo rojo piso | world-zone | ✓ |
| `zone:faction` | Zona bipolar | zona | — | | `faction-*` | anillo color banda | territory | ✓ |
| `claim_ring` | Área de base | zona | — | | `claim-amber` | anillo ámbar r=14 | workbench | ✓ |
| `fauna:neural` | Fauna neural | criatura | — | | `fauna` | icosaedro + core + ring | neural-fauna · chirp | ✓ |
| `body:normie` | Cuerpo normie | ui-meta | — | | `skin` + shirt | box-doll 1.6 | bodyRig | ✓ |
| `body:tank` | Cuerpo tank | ui-meta | — | | `skin` + shirt | más bajo/ancho | bodyRig | ✓ |
| `body:slim` | Cuerpo slim | ui-meta | — | | `skin` + shirt | más alto/delgado | bodyRig | ✓ |

### 1.6 Tokens de color

Ver **§2 Color bible** (`COLOR` en `js/config/identity.js`). Hex canónicos cerrados; facciones = world vs ui.

### 1.7 Decisiones clavadas (rule 5) *(cerrado 2026-12-15)*

| # | Conflicto | Decisión |
|---|-----------|----------|
| 1 | Metal nodo vs chip | **Un glifo: `⚙️`** en `scrap`, chip `res-metal`, `node:metal` y creator nodos. |
| 2 | Mesa 🛠 vs 🛠️ | **Canónico: `🛠`** (U+1F6E0, sin variation selector). Tech/HUD/creator/itemIcon alineados. |
| 3 | Dispenser vs ammo | **`📦` = solo `pistolAmmo` (balas).** **`🏭` = `dispenser` y `bench_dispenser`.** Nunca compartir glifo. |
| 4 | Cartel / tótem | **Sin glifo de ítem** mientras no sean inventariables. Identidad solo en mundo + `color_token`. Si más adelante van a mochila, se les asigna glifo en esta tabla *antes* de codear el pickup. |

**Sigue abierto:**  
- Rellenar `glyphFuture` cuando exista set propio.  
- ~~Hex por `colorToken`~~ → cerrado en §2 / `COLOR`.  
- Tiers de mochila: mismo 🎒 + badge futuro.  
- `bench_chest` 🏗️ vs cofre 🧰 — aceptable; revisar en pass UI.  
- Art pass: meshes legacy → `identityColor(token)`.

### 1.8 Shape canónico en código *(cableado — `js/config/identity.js`)*

Un solo mapa global. Los consumers (`itemIcon`, creator, tech, chips, actionBtn) **leen acá**; no hardcodean emoji/nombre.

```js
// Propuesta de módulo (nombre de archivo a elegir al cablear, ej. identityCatalog.js
// o bloque al inicio de 03-worlddata.js / 15-ui.js). Classic globals OK.

/**
 * @typedef {'tool'|'arma'|'recurso'|'consumible'|'ammo'|'llave'|'gear'|
 *   'prop-base'|'nodo'|'bloque'|'struct'|'papel'|'bando'|'zona'|'criatura'|'ui-meta'} IdentityClass
 *
 * @typedef {Object} IdentityEntry
 * @property {string} id              // key estable (= código actual cuando existe)
 * @property {string} nameES          // un solo nombre canónico UI
 * @property {IdentityClass} class
 * @property {string} glyph           // glifo_hoy (emoji puente o '' si no aplica)
 * @property {string|null} glyphFuture // null hasta icono propio
 * @property {string|string[]} colorToken // token(s) de §1.6
 * @property {string} [silhouette]    // opcional; docs / debug
 * @property {string[]} [aliases]     // ids legacy: pistol_ammo → pistolAmmo
 */

/** @type {Object.<string, IdentityEntry>} */
var IDENTITY = {
  pistolAmmo: {
    id: 'pistolAmmo',
    nameES: 'Balas de pistola',
    class: 'ammo',
    glyph: '📦',
    glyphFuture: null,
    colorToken: 'ammo-box',
    aliases: ['pistol_ammo']
  },
  dispenser: {
    id: 'dispenser',
    nameES: 'Dispenser de munición',
    class: 'prop-base',
    glyph: '🏭',
    glyphFuture: null,
    colorToken: ['metal-prop', 'ok-green']
  },
  'node:metal': {
    id: 'node:metal',
    nameES: 'Mineral',
    class: 'nodo',
    glyph: '⚙️',
    glyphFuture: null,
    colorToken: 'res-metal'
  },
  workbench: {
    id: 'workbench',
    nameES: 'Mesa de trabajo',
    class: 'prop-base',
    glyph: '🛠',
    glyphFuture: null,
    colorToken: 'claim-amber',
    aliases: ['bench']
  },
  cartel: {
    id: 'cartel',
    nameES: 'Cartel',
    class: 'prop-base',
    glyph: '',          // decisión 4: sin glifo de ítem
    glyphFuture: null,
    colorToken: 'paper-sign'
  }
  // …una entrada por fila de §1.1–§1.5
};

function identityGet(id) {
  if (!id) return null;
  var e = IDENTITY[id];
  if (e) return e;
  for (var k in IDENTITY) {
    var a = IDENTITY[k].aliases;
    if (a && a.indexOf(id) >= 0) return IDENTITY[k];
  }
  return null;
}

function identityGlyph(id, fallback) {
  var e = identityGet(id);
  if (e && e.glyph) return e.glyph;
  return (fallback != null) ? fallback : '❔';
}

function identityNameES(id, fallback) {
  var e = identityGet(id);
  if (e && e.nameES) return e.nameES;
  return (fallback != null) ? fallback : String(id || '');
}
```

**API mínima del primer PR:** `IDENTITY` + `identityGet` + `identityGlyph` + `identityNameES`.  
**Done:** cambiar `IDENTITY.pistolAmmo.glyph` se refleja en mochila, chips y cualquier consumer migrado; creator nodo metal muestra ⚙️; tech dispenser muestra 🏭; mesa 🛠 en todos lados.

**Consumers a migrar (orden sugerido):**  
1. `itemIcon` / `resIcon` / `recipeIcon` (`15-ui.js`)  
2. Creator palette glyphs  
3. Tech tree icons (`27-tech.js`)  
4. actionBtn tool map (`11-controls.js`)  
5. Chips / labels sueltos que aún hardcodeen emoji

---

## 2. Sistema de color, tipografía y materiales

### Foto técnica global

| Capa | Estado actual |
|------|----------------|
| Modelos | **Procedurales** Three.js. **Cero** `.glb`/`.gltf` en esta carpeta |
| Texturas de archivo | **Ninguna** (0 png/jpg/webp/…) |
| Texturas runtime | Pocas `CanvasTexture` (carteles, glow llave, nameplates, fauna, dialog) |
| Materiales | `MeshStandardMaterial` flat: `color` + `roughness`/`metalness`/`emissive` |
| Iconos UI | **Emoji** en texto |
| SFX / música | Web Audio procedural (`13-audio.js`), sin samples |
| VFX | Partículas mesh procedurales |
| Tipografía | Press Start 2P, VT323, Chakra Petch, JetBrains Mono |
| Theme CSS | `retro.css` + `menu-flavor.css` + dialog/wallet/map-view |

El juego es un **prototipo procedural coherente en método**, **sin bible estética unificada**.

### Tipografía (roles)

| Fuente | Rol |
|--------|-----|
| VT323 | Body, HUD, overlays, dialog body, chat |
| Press Start 2P | Títulos, botones retro, ammo name, dialog titles |
| Chakra Petch (`--rg-ui`) | Shell menú/pausa, map/lore titles |
| JetBrains Mono (`--rg-mono`) | Kickers, settings, dialog máscara terminal |

### Tokens de color *(bible cerrada — `COLOR` en `js/config/identity.js`)*

Fuente de verdad: `COLOR` + `identityColor` / `identityColorCss`.  
**Decisión facciones:** dos roles — `*-world` (shirt/mesh/zona) vs `*-ui` (accent menú). No unificar a un solo hex.

#### Facciones / bandos

| Token | Hex | Rol | Uso |
|-------|-----|-----|-----|
| `faction-red-world` | `#a53a3a` / `0xa53a3a` | world | Shirt Peronia / Rojos |
| `faction-red-ui` | `#c53a27` | ui | `data-bando=peronia` |
| `faction-blue-world` | `#3a5a8a` / `0x3a5a8a` | world | Shirt Chetos / Azules |
| `faction-blue-ui` | `#3b6fe0` | ui | `data-bando=chetoslovaquia` |
| `faction-yellow-world` | `#d6b73a` / `0xd6b73a` | world | Shirt Franja / Amarillos |
| `faction-yellow-ui` | `#d3a928` | ui | `data-bando=franja` |
| `bando-neutro` | `#7dd34a` | ui | Sin bando |

*Nota site:* `public/js/factions.js` usa hex vecinos (`#c23b22`, `#2f6fed`, `#c9a227`) — fuera de esta bible FPS hasta un pass site↔FPS.

#### Recursos / base / zonas / HUD

| Token | Hex canónico | Rol |
|-------|--------------|-----|
| `res-wood` | `#8B6B4A` | world (ancla VFX) |
| `res-stone` | `#8D9094` | world |
| `res-metal` | `#6B7278` | world |
| `claim-amber` / `rg-amber` | `#ffb300` | shared |
| `zone-heal` | `#4caf50` | world |
| `zone-spawn` | `#ff9800` | world |
| `zone-damage` | `#f44336` | world |
| `ok-green` | `#33ff66` | ui (fósforo HUD) |
| `ok-green-world` | `#4caf50` | world (slot dispenser) |
| `skin` | `#c4a574` | world |
| `ground` | `#558855` | world |
| `paper-cream` | `#f4efe4` | ui (DNI) |
| `rg-bg` / `rg-panel` / `rg-ink` | `#0b0e0b` / `#12160f` / `#d6ffd6` | ui |

**Legacy:** muchos meshes aún hardcodean hex vecinos (madera `0x8B5A2B`, bloques `0x8B4513`, etc.). La bible es el **norte**; el art pass los alinea. `FACTION_SHIRT` ya lee `identityColor(*-world)`.

### Texturas / materiales

| Tipo | Hay? |
|------|------|
| Albedo/normal/roughness de archivo | **No** |
| `TextureLoader` | **No** |
| `CanvasTexture` | **Sí, pocas** |
| Flat color materials | **Casi todo** |

Conclusión: **nada o casi nada** de texturing tradicional. Material language = color + roughness/metalness/emissive.

### Silueta / lectura a distancia (borrador desde código)

| Qué | Cómo se lee hoy |
|-----|----------------|
| Jugador | 1P sin cabeza mesh; tools en mano |
| NPC | Box-doll + shirt de facción + barra HP |
| Aliado vs enemigo | Mismo mesh; color de camisa / facción |
| Prop pickup | Geometría chica en piso + prompt |
| Nodo recurso | Árbol/roca/mineral a escala humana |
| Peligro zona | Anillo rojo/naranja/verde en suelo |
| Base propia | Ring ámbar + bandera + mesa |
| Online remote | Cápsula (no doll) |

**Gap:** no hay documento de silueta/readability formal; la tabla de arriba es inferencia del status.

---

## 3. Mundo y atmósfera

Fuentes: `10-init.js`, `21-ambience.js`, `06-entities.js` (GroundTerrain), `23/24` world, `19-levels`, claim en `02-systems`.

### Cielo / fog / luces base

- Init: background+fog `0x87CEEB`, fog 60→220.
- Luces: Ambient `0xAAAAAA` 0.8; Directional blanco 1.5 @ (25,35,15), shadow 2048 PCF soft.
- Renderer: ACES Filmic, SRGB, exposure 1.0 (ambience la modifica).
- Post: sin bloom/SSAO. `#rg-crt` scanlines **implementado y apagado**.

### Ambience

Cúpula shader gradiente + 900 estrellas + disco sol/luna.  
Presets: **day / dawn / dusk / night / blood / void**.  
Ciclo night→dawn→day→dusk→night (speed 1/200).

Env por nivel: playground/tutorial/lab → `day`; mundo-1 → `cycle`; mundo-2 → `dusk`; mundo-3 → `night`.

### Suelo / celda

- `GroundTerrain`: caja plana `0x558855`; size = celda+24.
- Muros celda: `0xbbbbbb` altura 6.
- Sin heightmap ni textura.

### Zonas / claim (look espacial)

- Zonas: Circle+Ring (heal verde / spawn naranja / damage rojo / faction = shirt).
- Contenedores: cofre marrón / dispenser gris-verde emissive.
- Claim ring mesa: ámbar radio 14, pulso; bandera ámbar.
- FactionAnchor = tótem tintado + barra HP sprite.

---

## 4. Personajes y cuerpos

Fuentes: `bodyRig.js`, `npcPresence.js`, `04-character.js`, `07-spawns.js`.

### Arquitectura

- BodyRig procedural: 17 joints + skin de cajas (`flatShading`, roughness 0.9).
- BodyDriver = poses/overlays; Character posee física/AI.
- +Y up, +Z forward; derecha anatómica = local −X.
- Paleta: `skin` / `shirt` / `pants` / `shoe`.
- Cabeza NPC visible (+ nariz); player oculta.
- Sockets: `wrist_R` (tool), `wrist_L`, `back` (sin uso), `hip_R` (holster).
- Cámara 1P: `useBodyHeadCamera` → head joint + nudge −Z 0.12.

### Body types

| id | height | width | fat | spawn speed NPC |
|----|--------|-------|-----|-----------------|
| `normie` | 1.6 | 1.0 | 1.0 | 2.5 |
| `tank` | 1.55 | 1.15 | 1.25 | 2.15 |
| `slim` | 1.75 | 0.9 | 0.85 | 2.75 |

Player siempre `normie`.

### Flavors NPC

| id | body | shirt default | socialBias | sitBias | kit |
|----|------|---------------|------------|---------|-----|
| `normie` | normie | `0xa53a3a` | 1 | 1 | pistol |
| `tank` | tank | `0x3f9a4a` | 0.65 | 1.45 | pistol |
| `slim` | slim | `0xd6b73a` | 1.4 | 0.55 | pistol |
| `normie_blue` | normie | `0x3a5a8a` | 1.1 | 0.9 | pistol |

Facción **pisa shirt** (red/blue/yellow). Kits: `pistol` | `unarmed`.

### Player vs NPC vs “robot”

- Visible: **box-doll humanoide** compartido.
- `spawnRobot` construye cápsula metálica **escondida**; doll encima.
- Hit VFX NPC = chips robot; SFX `robot_servo` — tensión vs look humano.
- Online remotes: cápsulas (`onlineBody: false`).

### Viewmodel

- Escala a sockets ~0.30–0.36 (`viewmodelToWorld` 0.30).
- Tools en `wrist_R`; holster `hip_R`.
- NPC: stub boxes, no `ITEM_DEFINITIONS`.

### Poses / presencia

poseIds: idle, walk, sprint, jump, fall, land, crouch(+walk), use, swing, punch, guard, reload, flinch, hurt, limp, dead, holster, draw, talk, wave, cheer, point, sit, emote_shrug, emote_no.  
WorkMime visual. Muerte: limp→dead crumple ~0.5s; sin ragdoll; despawn ~1.45s.

---

## 5. Motion feel / animación

Fuentes: `meleeCombat.js`, `MELEE_*` en `03-worlddata`, `bodyRig.js`, `04-character.js`, `12-loop.js`, `bindBodyJuice`.

### Melee

Bands: short 1.35 / mid 2.2 / long 2.9.  
Tools con peak/duration/cooldown/stagger.  
Fists: punchCost 9, guard drain 12/s, clash 140 ms, soft punch si agotado.  
Hit en peak; forgiveness 0.08; guard = chip only.

### Cámara / disparo

- Cámara en head joint (bob clásico off cuando body-head activo).
- Hips bob walk 0.022 / sprint 0.035; land squash.
- Recoil pitch fijo `0.02` (args de callers **ignorados**).
- Shoot: spread 0.005, CD 0.12, muzzle puff+light 45 ms; sway 1P.

### Feedback daño / muerte / stamina

- Flinch 0.38 / heavy 0.55; `#damageOverlay`.
- Death crumple; VFX @ 520 ms.
- Stamina sprint ×1.6; toast “Sin aguante…”; HUD “(agotado)”.
- Footsteps sync 1P + juice NPC → SFX.

---

## 6. Props e interactables

Fuente: `ITEM_DEFINITIONS`, `buildResourceNodeModel`, workbench/cofre/dispenser, creator structs, tutorial.

### Pickups / ítems con mesh

| Key | Nombre | Aspecto |
|-----|--------|---------|
| `pistol` | Pistola | Slide, cañón, grip, mira, cargador |
| `hammer` | Martillo de obra | Mango + cabeza con garra |
| `axe` | Hacha de leñador | Mango + hoja |
| `pickaxe` | Pico minero | Mango + cruz con puntas |
| `torch` | Antorcha | Palo + llama + PointLight |
| `food` | Comida | Hamburguesa |
| `toxin` | Toxina | Frasco verde |
| `bandage` | Venda | Rollo + tira roja |
| `pistolAmmo` | Balas | Caja + casquillos |
| `key_golden` | Llave dorada | Llave + glow |
| `branch` | Rama | → wood |
| `pebble` | Piedra suelta | → stone |
| `scrap` | Chatarra | → metal |

### Nodos mineables

| Tipo | Visual | Suelta |
|------|--------|--------|
| `wood` | Tocón + troncos + hojas | `branch` |
| `stone` | Montículo de rocas | `pebble` |
| `metal` | Rocas + cristales | `scrap` |

### Base / placeables / estructuras

| Prop | Visual |
|------|--------|
| Mesa de trabajo | Mesa, tornillo, herramienta, bandera |
| Cofre | Caja madera + tapa |
| Dispenser | Caja metal + slot verde |
| Carteles / tótems | Procedurales (lectura / anclas) |
| Escalera, puerta, platform/cube/wall | Creator |
| Bloques wood/stone/metal | Construcción |
| Mochila tutorial | Mesh; backpacks 1/2/3 **sin** mesh mundo |

---

## 7. Feedback audiovisual (VFX + SFX + música)

### VFX (`31-combat-vfx.js`)

| API | Feel |
|-----|------|
| `playVfxHitFlesh` | Sangre / discos rojos |
| `playVfxHitRobot` | Chips + streaks teal |
| `playVfxHitHard` | Astillas + polvo (wood/stone/metal) |
| `playVfxHitSpark` | Chispas + PointLight (metal) |
| `playVfxMuzzlePuff` | Flash cañón + humo |
| `playVfxDeath` (+ residual) | Humo, shards, anillo |
| `playVfxPickupSoft` | Anillo verde suave |

Extras: destrucción bloques, trail/decal/fade de bala, muzzle light, damage overlay, glow llave.

### SFX (`13-audio.js`)

~35 generadores procedurales + bed. Sin `.mp3`/`.wav`.

Familias: movimiento · armas · impactos · harvest/block_break · pickups · puertas · UI · ambiente (`ambient_creak`, bed) · robot/fauna · estado (`heartbeat`, damage, regen, explosion).  
Spatial: `playSoundAt`.

### Música

**Mínima procedural** — no OST:

- `startAmbientMusic()`: sine cada **7 s**, gain pico ~0.005.
- Toggle menú + `musicVolume`.
- Bed noise + creaks aparte; independiente del cielo.

---

## 8. Menús, dialog y papeles (capa Argenlandia)

Fuentes: `09-menu.js`, `19-levels.js`, `36-lore`, `37-wallet`, `38-dialog`, CSS flavor/dialog/wallet/map.

### Shell

- Menú principal: rail Jugar / Tutorial / Modos / Social / Opciones + CTA JUGAR.
- Pausa: Jugador / Tecnología / Argenlandia / Opciones.
- Flavor por `data-bando` (ver §1).

### Dialog / lore / wallet

- Dialog 4 máscaras: lectura · hablar · terminal (cyan) · **trámite** (oro ventanilla).
- Lore overlay gemelo del mapa.
- Wallet 2×2 + **DNI papel crema** “República de Argenlandia”.
- Mapa grande + mini-mapa (theme flavor).

---

## 9. HUD in-game

**Core (`#hud`):** crosshair · vida/energía/aguante · objective · base HP + flecha ▲ · tool · weapon/ammo · inventory lateral legado.

**Contextual:** quick slots 1–5 · build bar (martillo) · creator bar/FAB · prompts · toasts · mini-mapa · trial HUD · net chat.

**Mobile:** joystick, look, ☰ 💬, secundaria, action (emoji tool), salto.

**No-HUD:** mochila Q, mesa, contenedor, billetera, dialog, menú ESC, game over.

---

## 10. Iconografía (1:1 con props)

Sistema: `itemIcon` / `resIcon` / `recipeIcon` (`15-ui.js`). Todo emoji.

| Ítem / prop | Icono |
|-------------|-------|
| Pistola | 🔫 |
| Martillo | 🔨 |
| Hacha | 🪓 |
| Pico | ⛏️ |
| Antorcha | 🔥 |
| Tool fallback | 🔧 |
| Comida | 🍎 |
| Toxina | ☠️ |
| Venda | 🩹 |
| Balas | 📦 |
| Llave | 🔑 |
| Mochilas | 🎒 |
| Cofre | 🧰 |
| Madera / branch | 🪵 |
| Piedra / pebble | 🪨 |
| Metal / scrap | ⚙️ |
| Slot vacío | · |
| Lock / done | 🔒 / ✓ |

### Desalineaciones

| Tema | Hoy |
|------|-----|
| Metal recurso vs nodo creator | ⚙️ vs 🔩 |
| Mesa | 🛠 vs 🛠️ |
| Dispenser | 🏭 (tech) vs 📦 (`itemIcon`) |
| Bloques | emoji creator vs swatch buildBar |

**Contrato deseado:** un prop visible ↔ un icono canónico ↔ un nombre ES.

Otros emoji: menús, chat emotes, billetera, mobile, actionBtn.

---

## 11. Facciones, fauna y presencia de mundo

### Facciones

| Banda | Label ancla | Shirt | Story / CSS |
|-------|-------------|-------|-------------|
| red | Rojos | `0xa53a3a` | Peronia / `peronia` |
| blue | Azules | `0x3a5a8a` | Chetoslovaquia / `chetoslovaquia` |
| yellow | Amarillos | `0xd6b73a` | Franja Degrassa / `franja` |

Visual: shirt + tint tótem/ancla + zona bipolar + menú + card cuadrante.  
Hive: solo AI (sin mesh).  
Influencia territorial: toast/texto de captura o defensa — **sin look 3D**.

### Fauna neural

Icosaedro+core+ring, labels de estado, glow al polinizar nodos, `fauna_chirp`.

---

## 12. Post-proceso y presentación de cámara *(gap fino)*

- CRT apagado: ¿reactivarlo con el intent o dejarlo muerto?
- Exposure/fog: diegesis vs filtro de menú
- Sin bloom/SSAO hoy
- Feedback de vulnerabilidad (heartbeat, exhausted, under-attack, damage overlay) inventariado en motion/HUD/SFX — falta **bible de una sola voz**

---

## 13. Copy / voz del juego *(gap)*

- Objetivos, toasts, carteles, dialog, trial  
- Rioplatense vs neutro  
- Absurdo vs solemnidad distópica — cuánto de cada uno  
- **Sin inventario concienzudo de strings aún**

---

## 14. Coherencia, tensiones y deuda

### Matriz de cohesión (a completar en taller)

| Pregunta | Props | UI/HUD | Menús | SFX | VFX | Cuerpos | Mundo | Facciones | Copy |
|----------|-------|--------|-------|-----|-----|---------|-------|-----------|------|
| ¿Escaso / chatarra? | | | | | | | | | |
| ¿Argenlandia? | | | | | | | | | |
| ¿Futuro pobre? | | | | | | | | | |
| ¿Humor sin romper amenaza? | | | | | | | | | |
| ¿Crítica social se lee? | | | | | | | | | |

Hoy: **método unificado** (procedural) ≠ **mensaje unificado**.

### Tensiones halladas

| Tensión | Detalle |
|---------|---------|
| NPC “robot” vs doll humanoide | Mesh humano + VFX/SFX robot |
| Cielo init sky-blue vs ambience | Ambience pisa; default genérico |
| UI dual | Retro fósforo HUD + shell Chakra por bando |
| Recoil API | Args de magnitud ignorados |
| Música | “Gotas” casi inaudibles vs bed |
| Influencia | Derivada sólo de tiles controlados (sin playtime/score) |
| Online bodies | Cápsulas vs dolls locales |

### Deuda

**Rápida:** unificar iconos metal/mesa/dispenser · contrato 1:1 · buildBar emoji vs swatch · CRT on/off · fix/doc `applyRecoil`.

**Mediana:** bible de color · resolver robot vs humano · pass de copy · pares SFX↔VFX faltantes · rediseñar o abrazar música mínima.

**Grande:** identidad de cuerpos en el mundo · atmósfera default Argenlandia/post-apo · texturas/GLB vs procedural · online bodies · influencia territorial visible.

### Próximos pasos

1. ~~Bajada intent (párrafo + do/don't)~~ ✓  
2. ~~Norte LOOK pixel in-engine + oleada props/floors/biomas~~ ✓ (ver §15 + `GAME-BACKLOG` 2026-12-27).  
3. Moodboard 5–10 anclas alineadas a §0.  
4. Resolver tensiones abiertas (prioridad: robot vs humano, iconos custom 1:1, body LOOK).  
5. Inventario de copy (§13) con voz sátira-primero.  
6. Art passes medidos contra §0 (cuerpos → audio → UI iconos custom). **Sin** portar HTML de CANTERA tal cual.

---

## 15. Norte LOOK pixel / contrato *(shipped en runtime — actualización 2026-12-28)*

**Estado:** brújula cerrada + **runtime shipped** (`js/assets/look.js` + `look-catalog.js` + `look-gov.js` + `look-urban*.js`).  
**Referencia conceptual:** `RECURSOS/CANTERA/Props 2D GEMINI.html` — no se portó el HTML; se bajó el contrato y el catálogo vía pipeline `RECURSOS/TOOLS/fps-look/`.

### Norte

Llevar el look hacia un híbrido **DOOM / Minecraft**: figuritas 2D (billboard + pixel nearest), maquetas 2.5D (capas/extrusión), y cajas 3D con la **misma silueta/datos** — un solo método para texturas, meshes e iconos, alineado a reuso + centralización (IDENTITY / COLOR / factory).

### Veredicto de viabilidad

| Pregunta | Respuesta |
|----------|-----------|
| ¿El engine actual lo aguanta? | **Sí** (Three.js + `CanvasTexture` ya en carteles/labels; primitives + factory). |
| ¿Hace falta otro engine / GLB store? | **No.** |
| ¿Rompe IDENTITY / factory? | **No** — se **extienden** con una capa LOOK. |
| ¿Urgente vs spaghetti materials? | **Resuelto como norte activo:** LOOK ya es el skin de props/biomas/pisos. |

### Contrato de capas (premisa)

| Capa | Rol |
|------|-----|
| **IDENTITY** | Qué es (`id`, nombre, glifo, clase, `colorToken`) — `js/config/identity.js` |
| **COLOR / MATERIAL_SPEC / factory** | Tint y PBR flat canónico; mutaciones → **clone** |
| **LOOK** | Cómo se dibuja: `mode`, `grid`/`layers`, `palette` → tokens COLOR (+ fallback hex). Runtime: `js/assets/look.js` + catálogos |
| **Builders** | `placeLookProp` / `meshNearFromLook` / `meshFromLook` / factory 3D para gov/urban |

API viva: `lookGet` · `textureFromLook` · `meshFromLook` · `meshNearFromLook` · `placeLookProp` · `iconFromLook` · `updateLookBillboards` · `makeMergedPixelLayers` / `makePixelTextureFromGrid`. Modes en uso: `billboard2d`, `cross2d`, `layers25d`.

### Modes (del mock → política Grieta)

| Mode | Uso sugerido |
|------|----------------|
| `billboard2d` | Decor lejano, figurita DOOM |
| `layers25d` | Pickups / holdables / props chicos (legible al girar) |
| `cross2d` | Árboles / decor en X |
| Caja + tex pixel repeat | Bloques / muros / piso |
| Fallback `primitives` | Estado actual hasta migrar por oleada |

Flag global conceptual: `LOOK_MODE = 'primitives' | 'pixel'` para migrar sin big-bang. Colisión: **cajas actuales**; el pixel es skin (como hit proxy vs bodyRig).

### Shipped (resumen 2026-12-16 → 2026-12-27)

| Pieza | Detalle |
|-------|---------|
| Contrato + catálogo | `LOOK[*]` + pipeline GEMINI→`look-catalog.js` |
| Props bioma / emblemas | `layers25d` pixel + colliders en sólidos |
| Pisos | TileKit 16×16 por bioma + manchas shader |
| Gov / urban | `look-gov.js`, `look-urban*.js` + builders de capital |
| Icons | `js/assets/icons.js` (`iconFor` / LOOK→dataURL) |

### Contrato de presentación (cerrado 2026-12-16)

Doc canónico: `RECURSOS/CANTERA/PROPS/CONTRATO-look-presentacion.md`.  
Mundo = LOD híbrido (~22 m); mano = 3D+tex pixel; HUD = icono del mismo grid.

### Orden siguiente (post-ship)

1. ~~Shape LOOK + palette→COLOR / prototype / contrato presentación / oleada props+floors~~ ✓.  
2. Playtest visual biomas + colliders en navegador real.  
3. Iconos custom restantes (cerrar emoji puente donde aún quede).  
4. Cuerpos / postFX pixel **después**.  
5. Moodboard fotográfico alineado a §0.

### Riesgos a no olvidar

- Cache compartido + `setHex` (lección puerta/`wood-prop`): texturas/mats mutables → clone.  
- Perf: extrusión pixel a pixel sin merge escala mal — merge/atlas como el mock.  
- Billboards: lista + yaw a cámara (hoy no hay helper genérico).  
- Mundo pixel + HUD emoji = falla rule 5; iconos del mismo grid.  
- No spawnear N builders sueltos tipo sketch (`workbenchProp`…): **datos + 3–4 builders genéricos**.

### Fuera de alcance de este §

Gameplay, net, balance; port del HTML CANTERA; art pass cuerpos; moodboard fotográfico completo.

---

## Apéndice A — Índice de fuentes

| Tema | Archivos |
|------|----------|
| Norte LOOK (mock) | `RECURSOS/CANTERA/Props 2D GEMINI.html` (conceptual) |
| LOOK runtime | `js/assets/look.js` + `look-catalog.js` / `look-gov.js` / `look-urban*.js` (tras `js/config/identity.js`) |
| Ítems / world data | `js/engine/worlddata.js` |
| Build / nodos | `js/world/build.js` |
| Systems / carteles | `js/engine/systems.js` |
| Iconos | `js/assets/icons.js`, `js/ui/ui.js`, `js/world/tech.js` |
| SFX / música | `js/engine/audio.js` |
| VFX | `js/engine/combat-vfx.js` |
| HUD / inventario | `index.html`, `js/engine/player.js`, `js/engine/inventory.js`, `js/ui/hud.js` |
| CSS | `css/retro.css`, `menu-flavor.css`, `dialog.css`, `wallet.css`, `map-view.css` |
| Body / presence | `js/engine/bodyRig.js`, `js/engine/npcPresence.js` (vía `npcs.js`) |
| Melee | `js/engine/meleeCombat.js` |
| Luz / ambience | `js/boot/init.js`, `js/engine/ambience.js` |
| Fauna | `js/modes/neural-fauna.js` + `js/engine/ai/` |
| Zonas / contenedores | `js/world/zones.js`, `js/world/containers.js` |
| Territorio / hive / host | `js/world/faction-territory.js`, `js/host/quadrant-host.js` |
| Map / wallet / dialog / lore | `js/ui/map-view.js`, `js/ui/wallet.js`, `js/ui/dialog.js`, `js/ui/lore.js` |
| Menú / levels | `js/ui/menu.js`, `js/levels/manager.js` |
| *(nota 2026-12-28)* | Apéndice A reescrito a paths post-refactor; §§2–14 pueden citar nombres viejos `js/NN-*.js`. |

---

## Apéndice B — Historial

| Fecha | Qué |
|-------|-----|
| 2026-12-15 | Inventario exploratorio (props→iconos→texturas→VFX/SFX→HUD→gaps). |
| 2026-12-15 | Repaso cuerpos, mundo, UI, motion, facciones/ambience/música. |
| 2026-12-15 | **Reordenado** a estructura de dirección artística (intent → sistema → mundo → cuerpos → motion → props → AV → menús → HUD → iconos → facciones → gaps → coherencia). |
| 2026-12-15 | **Intent cerrado:** sátira/absurdo manda; AR = trámite+calle+grieta; procedural honest; emoji puente; música híbrida (bed/silencio + procedural + OST futura opcional). |
| 2026-12-15 | **Rules 1–7:** sin assets externos; barato; impacto; lectura simbólica; paridad 1:1 iconos; máximo reuso; híbrido toyscale (Playmobil/MC/Roblox) ↔ auteur (Fallout/Skyrim/AAA). |
| 2026-12-15 | **§1 Catálogo maestro de identidades** (paso 1): tablas 1:1 id/nombre/glifo/token/silueta + backlog unificación. |
| 2026-12-15 | **§1.7–1.8 clavados:** metal=⚙️; mesa=🛠; 📦 ammo / 🏭 dispenser; cartel/tótem sin glifo ítem; shape `IDENTITY` + get/glyph/nameES. |
| 2026-12-15 | **Cableado §1.8:** `js/config/identity.js` + migrados `itemIcon`/`resIcon`/`recipeIcon`, creator bar, tech tree, actionBtn; dispenser def `🏭`. |
| 2026-12-15 | **Paso 1 leftovers loop:** `identityResLine`; chips/hints mesa; botón dispenser 🏭; objetivos HUD; títulos mochila/mesa/base vía IDENTITY. |
| 2026-12-15 | **Paso 2 color bible:** `COLOR` + `identityColor`/`identityColorCss`; facciones world vs ui; `FACTION_SHIRT` lee bible; sin repaint masivo. |
| 2026-12-15 | **Higiene C:** sin `icon:` en defs/tech; sin `typeof identity*` spam; boot assert; `HARD_TINT`/`BLOCK_MATERIALS`/`FACTION_COLORS` ← COLOR. |
| 2026-12-15 | **Material factory:** `materialFromToken` / `materialCloneFromToken` / `identityTint`; `BLOCK_MATERIALS` cableado; HARD_TINT vía tint. |
| 2026-12-15 | **Oleada 1 factory:** `basicMaterialFromToken` + `flora-leaf`; nodos mineables; claim ring + bandera; mesa body → oleada 2. |
| 2026-12-15 | **Oleada 2 factory:** mesa wood/metal-prop; cofre/dispenser bench + world containers; accent ok-green-world sin emissive. |
| 2026-12-15 | **Oleada 3 factory:** tools/arma createModel — pistol metal-gun+wood-haft; hammer/axe/pickaxe wood-haft+wood-prop+metal-tool; torch wood-prop+claim-amber/gold-key Basic; pickups branch/pebble/scrap → res-*. |
| 2026-12-15 | **Oleada 4 factory:** food/toxin/bandage/ammo/llave createModel + decorateGoldenKey FX; MATERIAL_SPEC food/toxin/ammo-box/paper-*/accent-red/fauna; toxin/key usan clone+emissive/opacity. |
| 2026-12-15 | **Oleada 5 factory (barrido js/):** cartel/tótem/ghosts/structs (`02-systems`); zonas; tutorial bag/crates/pads; dialog props; entities/spawns/build leftovers; bodyRig gun stub; trial/levels/combat-lab; character debug/HB; ambience sun. Deferred: debug grid markers `08-build`, neural-fauna `col` dinámico, VFX opts.color, bodyRig shirt palette. |
| 2026-12-15 | **Fix cache tint:** puerta usaba `materialFromToken('wood-prop')` compartido + open `setHex(verde)` → todos los props wood-prop parpadeaban. `createLockedDoor` → `materialCloneFromToken`; ghosts/HB clonan antes de mutar. |
| 2026-12-15 | **§15 Norte LOOK pixel / contrato:** viabilidad DOOM/Minecraft híbrido 2D·2.5D·3D; capa LOOK sobre IDENTITY/factory; mock CANTERA = referencia, no port. |
| 2026-12-15 | **LOOK prototype:** `js/assets/look.js` + IDENTITY `decor:tree`; port árbol CANTERA (`cross2d`); 1 instancia en playground; loop `updateLookBillboards`. |
| 2026-12-16 | **Merge tiles → main:** traído commit mapa/cuadrantes (`39-quadrant-tiles`, host/map/controls/levels/character/territory/mapa); LOOK + `devAuth` unlock + playground árbol intactos. |
| 2026-12-16 | **ICON controller:** `js/assets/icons.js` (`iconFor` / `fillIconElement` / LOOK→dataURL); mochila+quickslots; demo chip playground `decor:tree` (mismo grid que el prop). |
| 2026-12-16 | **Brief catálogo LOOK:** `RECURSOS/CANTERA/PROMPT-sketch-props-look-catalog.md` — inventario IDENTITY A–E + prompt Claude (showroom props, cero HUD/gameplay; sin GEMINI). |
| 2026-12-16 | **Cierre slice feel pixel art:** CONTRATO-look-presentacion restaurado; floors+stamps+rules; gov always-3D; icon 1:1 bench costs (`27-tech`); audit PASS LOOK/floors/order; deuda body LOOK / CRT / emoji títulos. |
| 2026-12-16 | **Contrato gov×capitales:** Lujania/Peronia→`middle`/municipio; Cheto Hills/Chetos→`luxury`/trámites; Esperanza/Franja→`ruined`/cerrado. Puerta→tutorial (temp). Audit vs totem+FactionAnchor en `CANTERA/PROPS/CONTRATO-gov-capitales.md`. |
| 2026-12-16 | **IDENTITY gov_building:** fila + aliases; `GOV_BUILDING_VARIANT_BY_PLACE/FACTION` + helpers. Factory mesh / placeGov pendientes. |
| 2026-12-16 | **gov_building in-game:** `36-gov-building.js` create/place; 1× capital en `buildQuadrantLevel`; puerta→tutorial; carteles municipio/trámites/cerrado. |
| 2026-12-27 | **LOOK oleada mundo:** props bioma pixel + TileKit floors + colliders mesh; recursos por bioma (ver `GAME-BACKLOG`). |
| 2026-12-28 | **Pasada docs public/:** banner SoT §0; paths post-refactor; §15 marcado shipped; Apéndice A actualizado. Tríada GAME-* borrada. |

---

*Actualizar cuando haya moodboard, body LOOK, o inventario de copy. §§2–14 no se reescriben en cada oleada — contrastar con código.*

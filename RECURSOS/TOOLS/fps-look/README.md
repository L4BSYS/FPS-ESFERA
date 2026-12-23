# FPS look tools (fuera del runtime)

Generadores y datos brutos del catálogo LOOK. El juego en runtime solo carga `public/games/FPS/js/00-look-catalog.js` (generado).

| Archivo | Rol |
|---------|-----|
| `look-gemini-raw.json` | Props/brutos de Gemini |
| `look-gemini-map.json` | Mapa id → look id |
| `_gen-look-catalog.js` | Escribe `public/games/FPS/js/assets/look-catalog.js` |
| `_patch-tools.js` / `_patch-item-models.js` | Parches one-shot sobre `engine/worlddata.js` |

```bash
node RECURSOS/TOOLS/fps-look/_gen-look-catalog.js
```

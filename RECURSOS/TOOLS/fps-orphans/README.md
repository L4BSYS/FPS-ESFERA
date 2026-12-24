# FPS orphans (archivados)

Scripts que **no forman parte del runtime** del FPS. Se sacaron de `public/games/FPS/js/` en la pasada de grasa previa al refactor de carga modular.

| Archivo | Por qué salió |
|---------|----------------|
| `18-trial.js` | Speedrun legado; UI de pausa ya oculta; no reportaba scores. |
| `29-progress.js` | Nunca cableado en `index.html`; unlocks reemplazados por stub en `19-levels.js`. |
| `30-influence.js` | Nunca cableado; la influencia de producto es por territorio, no por score de partida. |

No volver a meterlos al manifiesto de producción sin una decisión de producto nueva.

Plan: carga modular del FPS (sin perder funciones)

Diagnóstico

Hoy [public/games/FPS/index.html](public/games/FPS/index.html) declara ~50 scripts en serie. El comentario del propio HTML es correcto: classic scripts share globals; LOAD ORDER MATTERS.

Números relevantes (~51k líneas de juego):





[04-character.js](public/games/FPS/js/04-character.js) ~5.5k, [28-online.js](public/games/FPS/js/28-online.js) ~4.2k, [19-levels.js](public/games/FPS/js/19-levels.js) ~2.7k, [34-host.js](public/games/FPS/js/34-host.js) ~2.4k, [02-systems.js](public/games/FPS/js/02-systems.js) ~2.6k



[16-boot.js](public/games/FPS/js/16-boot.js) ejecuta init() al parsear. Por eso todo tiene que existir antes de boot, incluso modos que no vas a usar.



Cuadrante: el flag se setea inline antes de boot, pero [34-host.js](public/games/FPS/js/34-host.js) corre después. Es frágil.



Firebase se inicializa dos veces (inline en el FPS + [authService.js](public/js/authService.js) en el sitio).



Vendors siempre: Three, Firebase (app/auth/firestore/database/functions), FirebaseUI, dat.gui, y scripts de sitio (factions, worldMap, influenceClient) aunque no haya ?quadrant.



Herramientas de patch (_patch-tools.js, _gen-look-catalog.js) viven al lado del runtime; no deberían cargarse en producción.

El sitio abre el FPS en iframe (app.js openShell). El juego no hereda los scripts del home: por eso el FPS vuelve a bajar Firebase y facciones. Eso está bien; lo que hay que unificar es el contrato (config, facciones, territorio), no mezclar jQuery/Bootstrap/MercadoPago dentro del canvas.

flowchart TD
  sitio[Sitio index.html] -->|iframe openShell| fpsHtml[games/FPS/index.html]
  fpsHtml --> allJs[50 scripts secuenciales]
  allJs --> boot[16-boot.js init inmediato]
  boot --> mundo[Three.js + menú + mundo]
  allJs -.-> unused[online neural playground host siempre parseados]

Qué recomiendo (y qué no)

Sí: un manifiesto + loader y carpetas por dominio. Los archivos actuales se mueven, no se fusionan. La eficiencia sale de no parsear 28-online / 20-neuralnet / 34-host / playground hasta el momento en que el menú o la URL lo piden.

No ahora: Webpack/Vite ni convertir todo a import/export. El juego es un grafo enorme de globals (scene, player, LEVEL, LOOK). Un bundler ESM de golpe rompe orden, onclick= del HTML y el iframe. Tampoco conviene concatenar character+inventory+entities en un solo archivo: empeora el diff y no acelera nada si igual se carga todo.

Seguridad: no es un .js del cliente. La autoridad sigue en [functions/index.js](functions/index.js) y [database.rules.json](database.rules.json). En el cliente solo un wrapper fino que llama Cloud Functions / RTDB. Cualquier “módulo de seguridad” en el browser es cosmética.

Arquitectura objetivo

Un solo punto de entrada en el HTML:

<script src="js/boot/loader.js"></script>

El loader lee un manifiesto y carga fases. Dentro de cada fase, scripts en serie (para no romper orden). Entre fases independientes, se puede paralelizar vendors vs datos.

flowchart LR
  html[index.html] --> loader[boot/loader.js]
  loader --> P0[Fase vendors]
  loader --> P1[Fase nucleo]
  P1 --> menu[Menu + init escena vacia]
  menu -->|Jugar / URL| P2[Fase mundo]
  menu -->|Online| P3[Fase coop]
  menu -->|Playground| P4[Fase tutorial]
  urlQ["?quadrant"] --> P5[Fase cuadrante]

Fases de carga







Fase



Cuándo



Contenido





0 vendors



Siempre



Three, Firebase app/auth/firestore/database/functions. FirebaseUI solo si hay login in-game. dat.gui solo si ?debug=1 o debugMode.





1 shared



Siempre



Config Firebase única, factions.js, devAuth.js. authService si el wallet/DNI lo necesita.





2 identity + assets



Siempre



config, identity, floors, look, look-catalog, icons. look-gov no (solo capital).





3 engine



Siempre



systems, worlddata, VFX, bodyRig, melee, character, npcPresence, inventory, entities, spawns, build, menu (pausa), init, controls, loop, audio, serialize, ui, dialog, wallet, ambience, tech, progress





4 levels-core



Siempre



Gestor de niveles sin layouts temáticos. Boot explícito (loader llama fpsBoot(), 16-boot deja de auto-ejecutar).





5 campaign



Al entrar a mundo-1/2/3



lore, faction-territory, faction-hive, gov-building si capital, influence





6 playground



Al elegir Playground



playground + tutorial-director





7 lab



Combat lab / trial



combat-lab, trial





8 online



Crear/unirse a sala o si ya hay room en URL



net + online (~5k líneas que hoy se pagan siempre)





9 map UI



Tecla mapa / menú mapa



map-view





10 quadrant



?quadrant=



worldMap, territoryClient, influenceClient, quadrant-tiles, 34-host. Flag de cuadrante antes de construir mundo-1.





11 neural



Si el nivel usa fauna / debug neural



neuralnet + neural-fauna

playLevel(id) (en [19-levels.js](public/games/FPS/js/19-levels.js)) será el gancho: await FPS.load('playground') antes de buildPlaygroundLevel().

Carpetas y archivos (mapa 1:1 de lo existente)

No inventar decenas de módulos nuevos. Mover con git mv y un manifiesto que lista paths. Prefijo numérico puede quedar dentro del archivo; el orden lo define el manifiesto, no el nombre.

public/games/FPS/js/
  boot/
    loader.js          NUEVO — fetch/eval o <script> secuencial + Promise
    manifest.js        NUEVO — fases, deps, query flags
    boot.js            ex 16-boot.js — exporta fpsBoot(), no auto-init
    init.js            ex 10-init.js
  config/
    config.js          ex 01-config.js (globals de runtime)
    identity.js        ex 00-identity.js
  assets/
    floors.js, look.js, look-catalog.js, look-gov.js, icons.js
    look-gemini-*.json + _gen-look-catalog.js  (dev, no en manifiesto prod)
  engine/
    systems.js, worlddata.js, character.js, inventory.js,
    entities.js, spawns.js, bodyRig.js, meleeCombat.js,
    npcPresence.js, combat-vfx.js, controls.js, loop.js, audio.js
  world/
    build.js, containers.js, zones.js, tech.js
    faction-territory.js, faction-hive.js, gov-building.js
  ui/
    menu.js, ui.js, dialog.js, wallet.js, map-view.js, lore.js
  levels/
    manager.js         extraer de 19-levels.js la máquina loadLevel/playLevel/menú
    templates/
      playground.js    defs + buildPlaygroundLevel (hoy al final de 19 + 25)
      mundo-1.js, mundo-2.js, mundo-3.js
  persist/
    serialize.js, progress.js, influence.js
    cloud.js           NUEVO y fino: wrappers a functions (score, sesión cuadrante)
  online/
    net.js, online.js, online-config.js  (sacar ONLINE_CONFIG de 28-online)
  modes/
    trial.js, combat-lab.js, tutorial-director.js
  host/
    quadrant-host.js, quadrant-tiles.js

Compartido sitio + FPS (una sola copia):





[public/js/lagrietaFirebase.js](public/js/) NUEVO — LAGRIETA_FIREBASE_CONFIG + initializeApp idempotente. Lo usan index.html del sitio y el FPS. Elimina el bloque inline duplicado.



Se quedan donde están: factions.js, devAuth.js, worldMap.js, territoryClient.js, influenceClient.js, authService.js.



El manifiesto FPS los apunta con ../../js/... solo en las fases que los necesitan.

No cargar en prod: _patch-*.js, _gen-look-catalog.js.

Cambios de comportamiento mínimos (para que el lazy load funcione)





Boot diferido: [16-boot.js](public/games/FPS/js/16-boot.js) pasa a función. El loader garantiza fases 0–4 y después llama fpsBoot().



Cuadrante antes del mundo: si hay ?quadrant, el loader corre fase 10 antes de loadLevel('mundo-1'). Se elimina la carrera documentada en el HTML (líneas 287–296 vs 34-host al final).



Guards ya existentes: muchos archivos ya hacen typeof x === 'function'. Completar eso en buildPlaygroundLevel, hive, gov, neural fauna, para que un nivel campaign no requiera playground.



HTML onclick: respawnPlayer(), toggleInventory(), etc. siguen globales. El namespace window.FPS es opt-in para código nuevo; no reescribir 04-character en esta etapa.



Service worker: [public/sw.js](public/sw.js) ya es network-first para /games/FPS/*.js. El loader usa query ?v= del manifiesto para cache-bust.

Cómo extraer [19-levels.js](public/games/FPS/js/19-levels.js) sin romper el menú

Hoy mezcla tres cosas: estado LEVEL, UI del menú madre, y LEVEL.defs (playground / mundo-1/2/3 al final del archivo).





levels/manager.js: LEVEL, loadLevel, playLevel, portales, HUD.



levels/templates/*.js: cada uno llama registerLevel({ id, size, build }).



El menú “Jugar / Playground / Online / Crear” puede quedarse en manager al principio; no es el cuello de descarga.

[28-online.js](public/games/FPS/js/28-online.js) y [04-character.js](public/games/FPS/js/04-character.js) no se parten en este plan. Son refactors internos posteriores, con tests de humo por modo.

Sitio (fuera del FPS)

Alcance acotado: no rearmar Bootstrap del home.





Mismo lagrietaFirebase.js en [public/index.html](public/index.html).



El catálogo ya está bien: [gameCatalog.js](public/js/gameCatalog.js) + [gameRegistry.js](public/js/gameRegistry.js). El FPS no debe volver a definir URL/modos.



Vendors del home (jQuery, Sortable, MercadoPago, recaptcha) nunca entran al iframe del juego.

Orden de implementación (seguro, incremental)

Cada corte debe dejar el juego jugable: mismo HTML de overlays, mismas URLs (?quadrant, ?play=fps, ?devAuth).





Manifiesto = lista actual y loader que inyecta los mismos 50 scripts. Cero cambio de comportamiento. Quitar tags <script> sueltos del HTML.



Boot explícito (fpsBoot).



git mv a carpetas + actualizar paths del manifiesto.



Lazy fases 6–11 enganchadas en playLevel / menú Online / query quadrant.



Firebase único + dat.gui condicional + no shippear _patch*.



Extraer templates de 19-levels (defs al final del archivo).



Recién después: partir character/online por sistemas (combate, inventario de player, sync loot).

Criterio de éxito: abrir el menú del FPS sin descargar 28-online.js ni 20-neuralnet.js; abrir ?quadrant= sigue capturando ancla; playground y combat lab iguales; coop crea sala como hoy.

Riesgos

Orden de globals: el loader debe ser estrictamente serial dentro de cada fase.


34-host asume mundo ya construido en algunos caminos y flag pre-boot en otros: la fase 10 tiene que documentar “pre-world” vs “post-world” (dos subpasos si hace falta).


Iframe + scripts dinámicos: mantener crossOrigin y versiones ?v= para el SW.


No medir “módulos” por cantidad de archivos; medir bytes hasta menú y bytes hasta Jugar.


// js/25-playground.js — Layout temático del Playground (sectores).
// Depende de: carteles, containers, zones, totems, createLevelItem, pads tutoriales.

function pickupPlaygroundBag(mesh) {
  try {
    if (!mesh) return;
    mesh.userData.collected = true;
    try { scene.remove(mesh); } catch (e) {}
    const i = collidableObjects.indexOf(mesh);
    if (i > -1) collidableObjects.splice(i, 1);
    if (typeof roomObjects !== 'undefined') {
      const j = roomObjects.indexOf(mesh);
      if (j > -1) roomObjects.splice(j, 1);
    }
  } catch (e) {}
  try {
    if (typeof lvToast === 'function') lvToast('Mochila · Q abre inventario');
    else if (typeof showMessage === 'function') showMessage('Mochila lista · Q inventario');
  } catch (e) {}
}

function buildPlaygroundLevel() {
  // Spawn mira al sur (+Z, rot=π). Derecha = oeste (−X); izquierda = este (+X).

  // --- Frente (+Z): controles ---
  try {
    placeCartel(
      ['WASD  mover', 'Mouse mirar', 'E     usar / agarrar'],
      {
        x: 0, z: 4.2, rotY: Math.PI, width: 2.4, height: 1.35, style: 'poste',
        detail: [
          'Movimiento WASD y mirá con el mouse.',
          'E interactúa: ítems, puertas, carteles, tótems, cofres.',
          'Girá a la derecha → herramientas.',
          'Girá a la izquierda → mochila y cofre.',
          'Giro completo (norte) → zonas de daño y cura.',
          'Sureste → combate (pistola, puños).',
          'Idle: gestos, sit, nodos; sprint/crouch al andar.',
          'Draw solo si te ven/oyen. Crouch detrás de un árbol tapa LOS.',
          'Pasos, desenfundar y golpes tienen sonido (acercate).',
          'R recarga: L baja → bajo la pistola → vuelve.',
          '1–5 cinturón. Q mochila.'
        ]
      }
    );
  } catch (e) { console.warn('playground cartel controles', e); }

  // --- LOOK prototype (§15): 1 árbol pixel (CANTERA → cross2d) frente-derecha del spawn ---
  try {
    if (typeof placeLookProp === 'function') {
      placeLookProp('decor:tree', 4.2, 6.5, { collide: true });
      placeCartel(
        ['LOOK + ICON', 'árbol 1:1', 'mundo = HUD'],
        {
          x: 4.2, z: 5.2, rotY: Math.PI, width: 1.6, height: 0.9, style: 'poste',
          detail: [
            'Prop LOOK (decor:tree) + iconFromLook.',
            'Misma silueta/grid en mundo y chip HUD.',
            'Slots de mochila/cinturón ya usan fillIconElement.',
            'No mineable — demo de pipeline.'
          ]
        }
      );
      // Chip HUD: mismo raster que el prop 3D (controlador de iconos).
      try {
        var hud = document.getElementById('hud');
        if (hud && typeof fillIconElement === 'function') {
          var old = document.getElementById('lookIconDemo');
          if (old && old.parentNode) old.parentNode.removeChild(old);
          var chip = document.createElement('div');
          chip.id = 'lookIconDemo';
          chip.title = 'decor:tree · icon = LOOK.grid';
          var label = document.createElement('span');
          label.className = 'look-icon-demo-label';
          label.textContent = 'ICON';
          var ico = document.createElement('span');
          ico.className = 'look-icon-demo-ico';
          fillIconElement(ico, 'decor:tree', { size: 48, fallback: '🌳' });
          chip.appendChild(label);
          chip.appendChild(ico);
          hud.appendChild(chip);
        }
      } catch (eHud) {}
    }
  } catch (e) { console.warn('playground LOOK tree', e); }

  // --- Oeste (−X): Herramientas ---
  try {
    placeCartel(
      ['Herramientas', 'Hacha · pico · martillo', 'Click cosecha / melee'],
      {
        x: -8.2, z: 1.2, rotY: Math.PI / 2, width: 2.5, height: 1.4, style: 'poste',
        detail: [
          'Hacha → madera. Pico → piedra y metal.',
          'Click izquierdo cosecha si mirás un nodo.',
          'Con herramienta en mano también hacés melee.',
          'Martillo coloca bloques dentro del claim de tu mesa.',
          'La pistola está en el sector de combate (sureste).'
        ]
      }
    );
    const axe = createLevelItem(ITEM_DEFINITIONS.axe, -5.6, 0.2, 1.15);
    const pico = createLevelItem(ITEM_DEFINITIONS.pickaxe, -5.6, 1.2, 1.15);
    const hamm = createLevelItem(ITEM_DEFINITIONS.hammer, -5.6, 2.2, 1.15);
    try {
      placeTutorialToolPad(-5.6, 0.2, 'PgAxe');
      placeTutorialToolPad(-5.6, 1.2, 'PgPick');
      placeTutorialToolPad(-5.6, 2.2, 'PgHammer');
      if (axe) emphasizeTutorialTool(axe);
      if (pico) emphasizeTutorialTool(pico);
      if (hamm) emphasizeTutorialTool(hamm);
    } catch (e) {}
  } catch (e) { console.warn('playground sector herramientas', e); }

  // Materias primas livianas: 1–2 por tipo (la escena ya carga bandas + props).
  try {
    const topY = function (x, z) {
      try { return (typeof groundTopY === 'function') ? groundTopY(x, z) : 0; } catch (e) { return 0; }
    };
    // Junto a herramientas: un ejemplar de cada
    [['wood', -11, 0], ['stone', -11.5, -2], ['metal', -13.5, 1]].forEach(function (c) {
      const n = createResourceNode(c[0], new THREE.Vector3(c[1], topY(c[1], c[2]), c[2]));
      collidableObjects.push(n); scene.add(n);
    });
    placeWorldItem('branch', new THREE.Vector3(-6.8, 0.35, -0.6));
    placeWorldItem('pebble', new THREE.Vector3(-6.5, 0.35, -1.4));
    // Lejos: un segundo de cada tipo (sin clusters densos)
    [['wood', -22, 8], ['stone', 22, 14], ['metal', 32, 8]].forEach(function (c) {
      const n = createResourceNode(c[0], new THREE.Vector3(c[1], topY(c[1], c[2]), c[2]));
      collidableObjects.push(n); scene.add(n);
    });
  } catch (e) { console.warn('playground resources', e); }

  // --- Este (+X): Contenedor ---
  try {
    placeCartel(
      ['Contenedor', 'Mochila · cofre', 'Q inventario · E cofre'],
      {
        x: 8.2, z: 1.2, rotY: -Math.PI / 2, width: 2.5, height: 1.4, style: 'poste',
        detail: [
          'La mochila del pedestal: E para tomarla (en Playground Q ya anda).',
          'Q abre inventario / craft a mano.',
          'Cofre: E abre. Click slot = sacar; click mochila = guardar.',
          'El dispenser de balas está junto al combate (sureste).'
        ]
      }
    );
    placeWorldContainer({
      mode: 'storage',
      x: 5.4, z: 2.3, rotY: -Math.PI / 2,
      label: 'Cofre de prueba',
      slots: 12,
      seed: [
        { id: 'food', name: 'Comida', type: 'consumable', quantity: 2, healAmount: 30, stackable: true }
      ]
    });
    try { placeTutorialToolPad(5.4, 0.3, 'PgBag'); } catch (e) {}
    const bag = buildTutorialBagModel();
    bag.position.set(5.4, 0.15, 0.3);
    bag.rotation.y = -Math.PI / 2;
    bag.scale.set(1.15, 1.15, 1.15);
    bag.isPickupable = true;
    bag.isStatic = false;
    bag.name = 'Mochila';
    bag.userData.collected = false;
    bag.userData.playgroundBag = true;
    bag.userData.solid = false;
    try {
      bag.updateMatrixWorld(true);
      bag.userData.worldBoundingBox = new THREE.Box3().setFromObject(bag, true);
    } catch (e) {}
    scene.add(bag);
    collidableObjects.push(bag);
    if (typeof roomObjects !== 'undefined') roomObjects.push(bag);
  } catch (e) { console.warn('playground sector contenedor', e); }

  // --- Norte (−Z): daño + cura ---
  try {
    placeCartel(
      ['Zonas', 'Daño · cura', 'E en tótem prende'],
      {
        x: 0, z: -6.8, rotY: 0, width: 2.5, height: 1.4, style: 'poste',
        detail: [
          'El tótem es el marcador de la zona (reemplaza la baliza).',
          'Las zonas empiezan apagadas (OFF).',
          'E en el tótem: prende / apaga.',
          'Roja (derecha): daño por segundo si entrás.',
          'Verde (izquierda): cura por segundo si entrás.',
          'Los anillos no se tocan: cada zona es independiente.'
        ]
      }
    );
    const zDmg = placeWorldZone({
      mode: 'damage', x: 8.5, z: -15.2, radius: 5.5, dps: 14, label: 'Zona de daño'
    });
    const zHeal = placeWorldZone({
      mode: 'heal', x: -8.5, z: -15.2, radius: 5.5, hps: 12, label: 'Zona de cura'
    });
    placeTotemBeacon({
      role: 'zone_switch', zoneId: zDmg.id, x: zDmg.x, z: zDmg.z,
      label: 'Zona de daño',
      lines: ['Tótem', 'Daño OFF', 'E — prender']
    });
    placeTotemBeacon({
      role: 'zone_switch', zoneId: zHeal.id, x: zHeal.x, z: zHeal.z,
      label: 'Zona de cura',
      lines: ['Tótem', 'Cura OFF', 'E — prender']
    });
  } catch (e) { console.warn('playground zonas daño/cura', e); }

  // --- Sureste: Combate ---
  // NPCs = territorios de banda (T5). Sin oleadas / arena spawn.
  try {
    const combatCartelX = 12.5;
    const combatCartelZ = 14.5;
    const faceSpawn = Math.atan2(-combatCartelX, -combatCartelZ);
    placeCartel(
      ['Combate', 'Pistola · puños', 'Bandas en el mapa'],
      {
        x: combatCartelX, z: combatCartelZ, rotY: faceSpawn, width: 2.6, height: 1.45, style: 'poste',
        detail: [
          'Pistola: click dispara · R recarga (cargador 12).',
          'Manos vacías: LMB = puño · RMB = guardia (Aguante).',
          'Clash: si ambos pegan a la vez, gana quien inicia antes.',
          'En idle gesticulan; de cerca saludan; al alertarse desenfundan.',
          'Facciones: camiseta roja / azul / amarilla. Misma facción = aliados.',
          'Bandas distintas pelean entre sí; te odian hasta que te unas (E en ancla).',
          'Territorios: oeste rojos · este azules · norte amarillos (paz al inicio).',
          'Personalidad: bravucón / cagón / equilibrado. Pack vs lone por color.',
          'Con herramienta: click = melee / cosecha (como siempre).',
          'Balas en el piso o en el dispenser (E · Tomar 100).',
          'Ancla de banda: bala o melee baja la barra; romper apaga el territorio.'
        ]
      }
    );

    const pistol = createLevelItem(ITEM_DEFINITIONS.pistol, 10.4, 12.6, 1.2);
    const ammoA = createLevelItem(ITEM_DEFINITIONS.pistolAmmo, 11.2, 12.1, 1.15);
    const ammoB = createLevelItem(ITEM_DEFINITIONS.pistolAmmo, 9.8, 13.2, 1.15);
    try {
      placeTutorialToolPad(10.4, 12.6, 'PgPistol');
      placeTutorialToolPad(11.2, 12.1, 'PgAmmoA');
      placeTutorialToolPad(9.8, 13.2, 'PgAmmoB');
      if (pistol) emphasizeTutorialTool(pistol);
      if (ammoA) emphasizeTutorialTool(ammoA);
      if (ammoB) emphasizeTutorialTool(ammoB);
    } catch (e) {}

    placeWorldContainer({
      mode: 'dispenser',
      x: 13.6, z: 12.2, rotY: faceSpawn,
      label: 'Dispenser de balas',
      cooldown: 0.6,
      takeAmount: 100,
      stock: { id: 'pistol_ammo', name: 'Balas de pistola', amount: 500 }
    });

    [[11.5, 15.8], [14.2, 16.5]].forEach(function (c) {
      placeWorldItem('scrap', new THREE.Vector3(c[0], 0.35, c[1]));
    });
  } catch (e) { console.warn('playground sector combate', e); }

  // T5: tres territorios lejos del spawn (0,0) — paz inicial; spawn despierta por proximidad.
  try {
    if (typeof placeFactionTerritoryBundle === 'function') {
      const territoryDetail = function (name, packLone) {
        return [
          'Territorio ' + name + '.',
          'Piso bipolar: cura a la banda, daña al resto.',
          'Acercate: spawn keep-alive 2 melee + 1 ranged.',
          'Estrategia: ' + packLone + '.',
          'Romper ancla apaga zona + para la fábrica.',
          'E en el ancla: unirte (alianza acumulativa).',
          'Aliado: no te atacan; la zona te cura.'
        ];
      };
      // Triángulo: oeste / este / norte (detrás del spawn que mira +Z)
      [
        { faction: 'red', x: -34, z: 18, packLone: 'pack (juntos)' },
        { faction: 'blue', x: 34, z: 18, packLone: 'lone (cada uno solo)' },
        { faction: 'yellow', x: 0, z: -34, packLone: 'pack (juntos)' }
      ].forEach(function (t) {
        placeFactionTerritoryBundle({
          faction: t.faction,
          x: t.x,
          z: t.z,
          radius: 8,
          enabled: true,
          wakeSpawn: true,
          activateRange: 26,
          detail: territoryDetail(
            ({ red: 'Rojos', blue: 'Azules', yellow: 'Amarillos' })[t.faction],
            t.packLone
          )
        });
        // H2: un nodo cerca del ancla (work simbólico; sin clusters densos)
        try {
          // Keep nodes inside HIVE_WORK_SEEK (~13) and HIVE_HOME_RADIUS (~12)
          var nx = t.x + (t.faction === 'blue' ? -7 : 7);
          var nz = t.z + (t.faction === 'yellow' ? 6 : -2);
          var kind = t.faction === 'red' ? 'wood' : (t.faction === 'blue' ? 'stone' : 'metal');
          var y = (typeof groundTopY === 'function') ? groundTopY(nx, nz) : 0;
          var node = createResourceNode(kind, new THREE.Vector3(nx, y, nz));
          if (node) {
            collidableObjects.push(node);
            scene.add(node);
          }
        } catch (eN) {}
      });
      placeCartel(
        ['Bandas', '3 anclas en el mapa', 'E = unirse · paz al inicio'],
        {
          x: 0, z: -6, rotY: 0, width: 2.5, height: 1.35, style: 'poste',
          detail: [
            'Oeste (−X): Rojos (pack).',
            'Este (+X): Azules (lone).',
            'Norte (−Z): Amarillos (pack).',
            'Spawn dormido hasta que te acerques.',
            'E en el ancla: alianza acumulativa (podés ser amigo de las 3).',
            'Misma camiseta = aliados entre NPCs; bandas distintas pelean.'
          ]
        }
      );
    }
  } catch (e) { console.warn('playground faction territory T5', e); }

  // Comida / toxina / llave (próximo pase de sectores).
  createLevelItem(ITEM_DEFINITIONS.toxin, -2, 28);
  createLevelItem(ITEM_DEFINITIONS.food, 2, 28);
  createLevelItem(ITEM_DEFINITIONS.key_golden, 0, 32);
  [[-18, 6], [18, -6]].forEach(function (c) { createLevelItem(ITEM_DEFINITIONS.toxin, c[0], c[1], 1); });
  [[-16, -4], [6, -22]].forEach(function (c) { createLevelItem(ITEM_DEFINITIONS.food, c[0], c[1], 1); });
}

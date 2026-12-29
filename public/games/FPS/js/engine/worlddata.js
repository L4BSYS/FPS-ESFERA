// js/03-worlddata.js (part 3/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// ==== Construction Mode Variables ====
let blueprints = []; // Stores saved structures
let placedBlocks = []; // All placed blocks
let gravityBlocks = []; // Blocks currently affected by gravity
let blockPreview; // Ghost block for placement preview
let currentBlockType = 'wood'; // Default block type
let GRAVITY = -9.8; // Gravity for falling blocks
let blockGrid = new Map(); // Spatial partitioning grid
let showDebugGrid = false;
let lastInvalidReason = "";
let placementMessageTimeout = null;
let activeParticleSystems = []; 

// Block materials
// Materiales de bloque vía factory (00-identity). Placement hace .clone().
const BLOCK_MATERIALS = {
    wood: {
        material: materialFromToken('res-wood'),
        health: 3,
        resistance: 1,
        resourceHealth: 50, // Specific health for resource nodes
        geometry: new THREE.BoxGeometry(1, 1, 1) // You could even define geometry here
    },
    stone: {
        material: materialFromToken('res-stone'),
        health: 6,
        resistance: 2,
        resourceHealth: 80,
        geometry: new THREE.SphereGeometry( 0.8, 6, 4, 0, Math.PI * 2, 0, Math.PI )
    },
    metal: {
        material: materialFromToken('res-metal'),
        health: 10,
        resistance: 3,
        resourceHealth: 100,
        geometry: new THREE.TetrahedronGeometry(0.9,0)
    }
};
// Tool Constants
const TOOLS = {
    HANDS: 'hands',
    GUN: 'gun',
    HAMMER: 'hammer',
    AXE: 'axe',
    PICKAXE: 'pickaxe',
    TORCH: 'torch'
};

// Melee feel: daño / alcance / timings por herramienta (gun = culataza).
// peak = segundos desde el click hasta la ventana de impacto (ray resuelve ahí, no al click).
// duration = largo del swing pose; cooldown = hasta el próximo swing.
//
// Rangos canónicos (escala futura: puño → daga → machete). Tools map onto these bands.
const MELEE_RANGE = {
    short: 1.35, // fists / knife — body-to-body
    mid:   2.2,  // dagger / short blade
    long:  2.9   // machete / axe-class
};

function meleeReachFor(bandOrMeters) {
    if (typeof bandOrMeters === 'number' && isFinite(bandOrMeters)) return bandOrMeters;
    const b = String(bandOrMeters || 'short').toLowerCase();
    if (typeof MELEE_RANGE !== 'undefined' && MELEE_RANGE[b] != null) return MELEE_RANGE[b];
    if (b === 'medium' && MELEE_RANGE) return MELEE_RANGE.mid;
    return (MELEE_RANGE && MELEE_RANGE.short) || 1.35;
}

const MELEE_STATS = {
    hands:   { damage: 5,  rangeBand: 'short', reach: MELEE_RANGE.short, cooldown: 0.36, peak: 0.14, duration: 0.34, stagger: 0.10 },
    axe:     { damage: 12, rangeBand: 'long',  reach: MELEE_RANGE.long,  cooldown: 0.58, peak: 0.24, duration: 0.50, stagger: 0.32 },
    pickaxe: { damage: 10, rangeBand: 'long',  reach: MELEE_RANGE.long,  cooldown: 0.52, peak: 0.22, duration: 0.46, stagger: 0.26 },
    hammer:  { damage: 9,  rangeBand: 'mid',   reach: MELEE_RANGE.mid,   cooldown: 0.48, peak: 0.20, duration: 0.44, stagger: 0.28 },
    gun:     { damage: 6,  rangeBand: 'mid',   reach: MELEE_RANGE.mid,   cooldown: 0.42, peak: 0.16, duration: 0.38, stagger: 0.14 },
    torch:   { damage: 6,  rangeBand: 'mid',   reach: MELEE_RANGE.mid,   cooldown: 0.44, peak: 0.18, duration: 0.40, stagger: 0.16 }
};

/**
 * Fists / boxing layer (global when empty hands; Combat Lab forces it).
 * Symmetric player ↔ enemy. strike = weapon swing hook; guard = shield hook (RMB hold).
 * Future ladder: fists(short) → dagger(mid) → machete(long).
 */
const MELEE_FISTS = {
    damage: 7,
    rangeBand: 'short',
    reach: MELEE_RANGE.short,
    peak: 0.12,
    duration: 0.28,
    cooldown: 0.32,
    stagger: 0.14,
    // Block = real guard: low chip, NO stagger/knockback/flinch on defender.
    guardDamageMult: 0.18,
    chipDamage: true,
    forgive: 0.08,
    // S1 Strict Soft: clash priority + Aguante
    clashWindowMs: 140,
    punchCost: 9,
    guardDrainPerSec: 12,
    blockHitCost: 4,
    guardTiredBelow: 15,
    guardTiredMult: 0.45,
    softDamageMult: 0.5,
    softCooldownMult: 1.4,
    note: 'S1: earlier start wins clash; punch/guard spend stamina; low = soft/tired chip.'
};
// Los modelos LOOK se dibujan como sprite: la pistola crece en +X (grip a la
// izquierda) y las herramientas en +Y desde y=0. El cuerpo (BODY_DEF.grips)
// espera el contrato legacy: pistola con cañón −Z y grip en (0,-0.2,0.16),
// herramientas con mango centrado y grip en y≈-0.2. Sin esta normalización
// la pistola se ve de perfil y el agarre cae fuera de la geometría.
var HELD_LOOK_IDS = { pistol: 1, hammer: 1, axe: 1, pickaxe: 1, torch: 1 };
function normalizeHeldModel(id, m) {
  if (!m || !HELD_LOOK_IDS[id]) return m;
  var def = (typeof lookGet === 'function') ? lookGet(id) : null;
  var grid = def && def.layers && def.layers[0] && def.layers[0].grid;
  var ps = (def && def.pixelSize) || 0.065;
  var h = grid ? grid.length * ps : 0.9;
  m.scale.setScalar(1);
  if (id === 'pistol') {
    // Grip LOOK ≈ (-0.26, 0.20, 0) → (0, -0.20, 0.16); cañón +X → −Z.
    m.rotation.y = Math.PI / 2;
    m.position.set(0, -0.40, -0.10);
  } else {
    // Mango +Y con la cabeza arriba: centrar como el modelo legacy.
    m.position.y = -h / 2;
  }
  var wrap = new THREE.Group();
  wrap.name = 'Held_' + id;
  wrap.userData.lookId = id;
  wrap.userData.heldNormalized = true;
  if (m.userData) {
    if (m.userData.lookMode) wrap.userData.lookMode = m.userData.lookMode;
    if (m.userData.kind) wrap.userData.kind = m.userData.kind;
  }
  wrap.add(m);
  return wrap;
}
function itemModelFromLook(id, legacyFn) {
  try {
    if (typeof createModelFromLook === 'function') {
      var m = createModelFromLook(id);
      if (m) {
        m = normalizeHeldModel(id, m);
        if (id === 'pistol' && !m.getObjectByName('muzzlePoint')) {
          var mz = new THREE.Object3D();
          mz.name = 'muzzlePoint';
          mz.position.set(0, 0.09, -0.55);
          m.add(mz);
        }
        if (id === 'torch' && typeof THREE !== 'undefined') {
          try {
            var pl = new THREE.PointLight(0xff9933, 0.85, 6);
            pl.position.set(0, 0.42, 0);
            m.add(pl);
          } catch (eL) {}
        }
        return m;
      }
    }
  } catch (e) {}
  return typeof legacyFn === 'function' ? legacyFn() : null;
}

const ITEM_DEFINITIONS = {
    // Tools and Weapons
    pistol: {
      id: 'pistol',
      name: 'Pistola',
      type: 'weapon',
      toolType: TOOLS.GUN,
      ammoType: 'pistol',
      magazineSize: 12,
      damage: 15,
      fireRate: 0.2,
      createModel: () => itemModelFromLook('pistol', () => {
        const g = new THREE.Group();
        // Oleada 3: metal-gun + wood-haft (grip)
        const steel = materialFromToken('metal-gun');
        const steelDark = materialFromToken('metal-gun', { metalness: 0.9, roughness: 0.4 });
        const gripMat = materialFromToken('wood-haft');

        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.62), steel);
        slide.position.set(0, 0.02, -0.02); g.add(slide);
        const slideTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.6), steelDark);
        slideTop.position.set(0, 0.1, -0.02); g.add(slideTop);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10), steelDark);
        barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.42); g.add(barrel);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.4, 0.17), gripMat);
        grip.position.set(0, -0.2, 0.16); grip.rotation.x = -0.28; g.add(grip);
        const guard = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 14, Math.PI), steel);
        guard.rotation.x = Math.PI / 2; guard.position.set(0, -0.09, -0.04); g.add(guard);
        const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.07, 0.025), steelDark);
        trigger.position.set(0, -0.07, -0.04); g.add(trigger);
        const sightF = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.02), steelDark);
        sightF.position.set(0, 0.13, -0.3); g.add(sightF);
        const sightB = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.02), steelDark);
        sightB.position.set(0, 0.13, 0.22); g.add(sightB);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), steelDark);
        mag.position.set(0, -0.16, 0.02); g.add(mag);

        const muzzle = new THREE.Object3D();
        muzzle.position.set(0, 0.02, -0.62);
        muzzle.name = 'muzzlePoint';
        g.add(muzzle);
        return g;
      }),
      stackable: false
    },
    hammer: {
      id: 'hammer',
      name: 'Martillo de obra',
      type: 'tool',
      toolType: TOOLS.HAMMER,
      createModel: () => itemModelFromLook('hammer', () => {
        const g = new THREE.Group();
        // Oleada 3: wood-haft / wood-prop (wrap) / metal-tool
        const wood = materialFromToken('wood-haft');
        const wrap = materialFromToken('wood-prop', { roughness: 0.95 });
        const metal = materialFromToken('metal-tool');
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.52, 8), wood);
        g.add(handle);
        const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 8), wrap);
        gripWrap.position.y = -0.2; g.add(gripWrap);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.11), metal);
        head.position.y = 0.26; g.add(head);
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 4), metal);
        claw.rotation.z = Math.PI / 2; claw.position.set(0.18, 0.26, 0); g.add(claw);
        return g;
      }),
      stackable: false
    },
    axe: {
      id: 'axe',
      name: 'Hacha de leñador',
      type: 'tool',
      toolType: TOOLS.AXE,
      efficiency: 2,
      createModel: () => itemModelFromLook('axe', () => {
        const g = new THREE.Group();
        // Oleada 3: wood-haft / wood-prop (wrap) / metal-tool
        const wood = materialFromToken('wood-haft');
        const wrap = materialFromToken('wood-prop', { roughness: 0.95 });
        const metal = materialFromToken('metal-tool');
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.58, 8), wood);
        g.add(handle);
        const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8), wrap);
        gripWrap.position.y = -0.22; g.add(gripWrap);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.14), metal);
        eye.position.y = 0.28; g.add(eye);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.32, 0.3), metal);
        blade.position.set(0.07, 0.28, 0.09); g.add(blade);
        const cheek = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 4), metal);
        cheek.rotation.set(Math.PI / 2, 0, Math.PI / 2); cheek.position.set(0.06, 0.28, 0.18); g.add(cheek);
        return g;
      }),
      stackable: false
    },
    pickaxe: {
      id: 'pickaxe',
      name: 'Pico minero',
      type: 'tool',
      toolType: TOOLS.PICKAXE,
      efficiency: 2,
      createModel: () => itemModelFromLook('pickaxe', () => {
        const g = new THREE.Group();
        // Oleada 3: wood-haft / wood-prop (wrap) / metal-tool
        const wood = materialFromToken('wood-haft');
        const wrap = materialFromToken('wood-prop', { roughness: 0.95 });
        const metal = materialFromToken('metal-tool');
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.58, 8), wood);
        g.add(handle);
        const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8), wrap);
        gripWrap.position.y = -0.22; g.add(gripWrap);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), metal);
        cross.position.y = 0.28; g.add(cross);
        const tipL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), metal);
        tipL.rotation.z = Math.PI / 2; tipL.position.set(-0.32, 0.28, 0); g.add(tipL);
        const tipR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), metal);
        tipR.rotation.z = -Math.PI / 2; tipR.position.set(0.32, 0.28, 0); g.add(tipR);
        return g;
      }),
      stackable: false
    },            
    // Consumables
    food: {
        id: 'food',
        name: 'Comida',
        type: 'consumable',
        healAmount: 30,
        stackable: true,
        maxStack: 5,
        createModel: () => itemModelFromLook('food', () => {
          const g = new THREE.Group();
          // Oleada 4: food + wood-prop / gold-key / flora-leaf
          const bunMat = materialFromToken('food', { roughness: 0.9 });
          const meatMat = materialFromToken('wood-prop', { roughness: 0.85 });
          const cheeseMat = materialFromToken('gold-key', { roughness: 0.7, metalness: 0.15 });
          const lettuceMat = materialFromToken('flora-leaf', { roughness: 0.9 });
          const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 12), bunMat);
          bottom.position.y = -0.12; g.add(bottom);
          const meat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.42), meatMat);
          g.add(meat);
          const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.46), cheeseMat);
          cheese.position.y = 0.06; g.add(cheese);
          const lettuce = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 14), lettuceMat);
          lettuce.rotation.x = Math.PI / 2; lettuce.position.y = 0.1; g.add(lettuce);
          const top = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), bunMat);
          top.position.y = 0.14; g.add(top);
          g.isCollectible = true;
          g.inContact = true;
          g.type = 'food';
          g.userData = { healAmount: 30, collected: false };
          return g;
        })
    },

    toxin: {
        id: 'toxin',
        name: 'Toxina',
        type: 'consumable',
        damageAmount: 30,
        stackable: true,
        maxStack: 3,
        createModel: () => itemModelFromLook('toxin', () => {
          const g = new THREE.Group();
          // Oleada 4: toxin (clone p/ opacity+emissive) + fauna líquido + metal-prop tapa
          const glassMat = materialCloneFromToken('toxin', { roughness: 0.2, metalness: 0.1 });
          glassMat.transparent = true;
          glassMat.opacity = 0.85;
          const liquidMat = materialCloneFromToken('fauna', { roughness: 0.4, metalness: 0 });
          liquidMat.emissive.setHex(identityTint('toxin', 0x2f8b1a));
          liquidMat.emissiveIntensity = 0.5;
          const capMat = materialFromToken('metal-prop', { roughness: 0.6, metalness: 0.4 });
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.4, 12), glassMat);
          g.add(body);
          const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.26, 12), liquidMat);
          liquid.position.y = -0.05; g.add(liquid);
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.12, 10), glassMat);
          neck.position.y = 0.24; g.add(neck);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), capMat);
          cap.position.y = 0.31; g.add(cap);
          g.isCollectible = true;
          g.inContact = true;
          g.type = 'toxin';
          g.userData = { damageAmount: 30, collected: false };
          return g;
        })
    },
    
    // Ammo pickups
    pistolAmmo: {
        id: 'pistol_ammo',
        name: 'Balas de pistola',
        type: 'ammo',
        ammoType: 'pistol',
        amount: 12,
        stackable: true,
        maxStack: 5,
        createModel: () => itemModelFromLook('pistolAmmo', () => {
            const g = new THREE.Group();
            // Oleada 4: ammo-box + gold-key (vainas)
            const boxMat = materialFromToken('ammo-box', { roughness: 0.6, metalness: 0.3 });
            const brassMat = materialFromToken('gold-key', { roughness: 0.3, metalness: 0.9 });
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.22), boxMat);
            g.add(box);
            const lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.24), boxMat);
            lid.position.y = 0.09; g.add(lid);
            for (let i = -1; i <= 1; i++) {
                const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), brassMat);
                b.rotation.x = Math.PI / 2; b.position.set(i * 0.09, 0.14, 0); g.add(b);
            }
            g.isCollectible = true;
            g.inContact = true; // walk-over like food/toxin
            g.type = 'ammo';
            g.userData = {
                ammoType: 'pistol',
                amount: 12,
                collected: false
            };
            return g;
        })
    },

    // Key item definition
    key_golden: {
        id: 'golden_key',
        name: 'Llave dorada',
        type: 'key',
        description: 'A shiny golden key that unlocks special doors',
        createModel: () => itemModelFromLook('key_golden', () => {
            const group = new THREE.Group();
            // Oleada 4: gold-key + claim-amber emissive (clone); gema paper-cream
            const goldMat = materialCloneFromToken('gold-key', { roughness: 0.22, metalness: 0.95 });
            goldMat.emissive.setHex(identityTint('claim-amber', 0xFFB000));
            goldMat.emissiveIntensity = 1.1;
            goldMat.toneMapped = false;

            const bow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.085, 18, 36), goldMat);
            group.add(bow);

            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 10), goldMat);
            shaft.position.y = -0.75;
            group.add(shaft);

            const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.09), goldMat);
            tooth1.position.set(0.10, -1.06, 0);
            group.add(tooth1);

            const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.09), goldMat);
            tooth2.position.set(0.07, -1.18, 0);
            group.add(tooth2);

            const gemMat = materialCloneFromToken('paper-cream', { roughness: 0.18, metalness: 0.5 });
            gemMat.emissive.setHex(identityTint('gold-key', 0xFFD24A));
            gemMat.emissiveIntensity = 2.4;
            gemMat.toneMapped = false;
            const gem = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), gemMat);
            group.add(gem);

            group.name = "Golden Key";
            group.isCollectible = true;
            group.inContact = false;
            group.isPickupable = true;
            group.userData = {
                collected: false,
                itemData: ITEM_DEFINITIONS.key_golden,
                keyId: 'golden_key'
            };

            group.userData.update = (delta) => {
                group.rotation.y += delta * 0.35;
                group.position.y = Math.sin(Date.now() * 0.002) * 0.12 + 1.05;
                const fx = group.userData.objectiveFx;
                if (fx) {
                    const p = 0.5 + 0.5 * Math.sin(Date.now() * 0.0022);
                    if (fx.halo) {
                        fx.halo.material.opacity = 0.55 + p * 0.4;
                        const hs = 2.5 + p * 0.7;
                        fx.halo.scale.set(hs, hs, 1);
                    }
                    if (fx.beam) fx.beam.material.opacity = 0.07 + p * 0.07;
                    if (fx.core) fx.core.material.opacity = 0.14 + p * 0.1;
                    if (fx.ring) fx.ring.material.opacity = 0.18 + p * 0.3;
                    if (fx.light) fx.light.intensity = 1.3 + p * 0.9;
                }
            };

            return group;
        }),
        stackable: false
    },

    // Recursos que se juntan sin herramienta (se suman a wood/stone/metal)
    branch: {
        id: 'branch',
        name: 'Rama',
        type: 'resource',
        resourceKey: 'wood',
        amount: 2,
        stackable: true,
        maxStack: 9,
        createModel: () => itemModelFromLook('branch', () => {
            const g = new THREE.Group();
            // Oleada 3: pickup → res-wood
            const mat = materialFromToken('res-wood', { roughness: 0.9 });
            const main = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 6), mat);
            main.rotation.z = Math.PI / 2.2;
            g.add(main);
            const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 5), mat);
            twig.position.set(0.1, 0.12, 0);
            twig.rotation.z = -Math.PI / 3;
            g.add(twig);
            return g;
        })
    },
    pebble: {
        id: 'pebble',
        name: 'Piedra suelta',
        type: 'resource',
        resourceKey: 'stone',
        amount: 2,
        stackable: true,
        maxStack: 9,
        createModel: () => itemModelFromLook('pebble', () => {
            const g = new THREE.Group();
            // Oleada 3: pickup → res-stone
            const mat = materialFromToken('res-stone', { roughness: 0.95, metalness: 0 });
            [[0, 0, 0, 0.16], [0.14, 0.03, 0.05, 0.11], [-0.1, 0.02, -0.08, 0.1]].forEach(([x, y, z, r]) => {
                const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat);
                m.position.set(x, y, z);
                g.add(m);
            });
            return g;
        })
    },
    scrap: {
        id: 'scrap',
        name: 'Chatarra',
        type: 'resource',
        resourceKey: 'metal',
        amount: 2,
        stackable: true,
        maxStack: 9,
        createModel: () => itemModelFromLook('scrap', () => {
            const g = new THREE.Group();
            // Oleada 3: pickup → res-metal
            const mat = materialFromToken('res-metal', { roughness: 0.4, metalness: 0.8 });
            const plate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.25), mat);
            plate.rotation.y = 0.4;
            g.add(plate);
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), mat);
            bolt.position.set(0.12, 0.06, 0);
            g.add(bolt);
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), mat);
            rod.rotation.z = Math.PI / 2.5;
            rod.position.set(-0.1, 0.08, 0.05);
            g.add(rod);
            return g;
        })
    },

    // Consumible: cura 30 al usarla desde la mochila
    bandage: {
        id: 'bandage',
        name: 'Venda',
        type: 'consumable',
        healAmount: 30,
        stackable: true,
        maxStack: 10,
        createModel: () => itemModelFromLook('bandage', () => {
            const g = new THREE.Group();
            // Oleada 4: paper-white + accent-red
            const roll = new THREE.Mesh(
                new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12),
                materialFromToken('paper-white', { roughness: 0.9 })
            );
            roll.rotation.z = Math.PI / 2;
            g.add(roll);
            const band = new THREE.Mesh(
                new THREE.BoxGeometry(0.28, 0.5, 0.03),
                materialFromToken('accent-red', { roughness: 0.8, metalness: 0 })
            );
            band.position.set(0.05, -0.28, 0);
            band.rotation.z = 0.3;
            g.add(band);
            return g;
        })
    },

    // Cupón de reclamo territorial: papel oficial que se gasta al reclamar un tile
    cupon_reclamo: {
        id: 'cupon_reclamo',
        name: 'Cupón de reclamo',
        type: 'key',
        description: 'Papel de la municipalidad: se gasta solo al reclamar un tile.',
        stackable: true,
        maxStack: 99,
        createModel: () => itemModelFromLook('cupon_reclamo', () => {
            const g = new THREE.Group();
            const paper = new THREE.Mesh(
                new THREE.BoxGeometry(0.42, 0.26, 0.02),
                materialFromToken('paper-sign', { roughness: 0.9 })
            );
            g.add(paper);
            const stripe = new THREE.Mesh(
                new THREE.BoxGeometry(0.42, 0.07, 0.025),
                materialFromToken('gold-key', { roughness: 0.5, metalness: 0.4 })
            );
            stripe.position.y = 0.08;
            g.add(stripe);
            return g;
        })
    },

    // Herramienta-antorchas: emite luz mientras la tenés equipada
    torch: {
        id: 'torch',
        name: 'Antorcha',
        type: 'tool',
        toolType: TOOLS.TORCH,
        stackable: false,
        createModel: () => itemModelFromLook('torch', () => {
            const g = new THREE.Group();
            // Oleada 3: wood-prop mango; llama claim-amber / flame (Basic)
            const handle = new THREE.Mesh(
                new THREE.CylinderGeometry(0.03, 0.04, 0.5, 6),
                materialFromToken('wood-prop', { roughness: 0.9 })
            );
            handle.position.y = -0.1;
            g.add(handle);
            const flame = new THREE.Mesh(
                new THREE.ConeGeometry(0.09, 0.24, 8),
                basicMaterialFromToken('claim-amber')
            );
            flame.position.y = 0.28;
            g.add(flame);
            const core = new THREE.Mesh(
                new THREE.ConeGeometry(0.05, 0.14, 8),
                basicMaterialFromToken('gold-key')
            );
            core.position.y = 0.3;
            g.add(core);
            const light = new THREE.PointLight(identityTint('flame', 0xffb060), 1.6, 16, 2);
            light.position.y = 0.34;
            light.name = 'torchLight';
            g.add(light);
            g.userData.flame = flame;
            g.userData.core = core;
            g.userData.light = light;
            return g;
        })
    },

    // --- Progresión de mochila: cada mejora suma espacios reales ---
    backpack1: {
        id: 'backpack_lona',
        name: 'Mochila de lona',
        type: 'gear',
        bagTier: 1,
        stackable: false,
        desc: 'Mochila básica: +6 espacios para recursos, herramientas y munición.'
    },
    backpack2: {
        id: 'backpack_reforzada',
        name: 'Mochila reforzada',
        type: 'gear',
        bagTier: 2,
        stackable: false,
        desc: 'Costuras reforzadas: +6 espacios más.'
    },
    backpack3: {
        id: 'backpack_explorador',
        name: 'Mochila de explorador',
        type: 'gear',
        bagTier: 3,
        stackable: false,
        desc: 'Equipo de expedición: +6 espacios más.'
    },

    // --- Estructuras colocables (se fabrican en la mesa de trabajo) ---
    chest: {
        id: 'chest',
        name: 'Cofre',
        type: 'prop',
        stackable: false,
        placeable: true,
        desc: 'Cofre de 12 espacios. Se coloca dentro del área de tu mesa y alimenta al dispenser.'
    },
    dispenser: {
        id: 'dispenser',
        name: 'Dispenser de munición',
        type: 'prop',
        stackable: false,
        placeable: true,
        desc: 'Produce balas consumiendo metal y madera del cofre de la mesa o de los cofres asociados.'
    }
};
let _goldenKeyGlowTex = null;
function goldenKeyGlowTexture() {
    if (_goldenKeyGlowTex) return _goldenKeyGlowTex;
    if (typeof document === 'undefined') return null;
    try {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, 'rgba(255,250,220,1)');
        grad.addColorStop(0.22, 'rgba(255,220,110,0.9)');
        grad.addColorStop(0.5, 'rgba(255,185,40,0.35)');
        grad.addColorStop(1, 'rgba(255,170,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        _goldenKeyGlowTex = new THREE.CanvasTexture(c);
        _goldenKeyGlowTex.minFilter = THREE.LinearFilter;
        _goldenKeyGlowTex.magFilter = THREE.LinearFilter;
    } catch (e) {
        _goldenKeyGlowTex = null;
    }
    return _goldenKeyGlowTex;
}
function goldenKeyLabelSprite() {
    if (typeof document === 'undefined') return null;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const rr = (x, y, w, h, r) => {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
        };
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(24,15,0,0.78)';
        rr(8, 10, 496, 108, 26);
        ctx.fill();
        // Oleada 4: label stroke/fill vía COLOR
        ctx.strokeStyle = identityColorCss('gold-key', '#FFD24A');
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.font = 'bold 52px "Trebuchet MS", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = identityColorCss('claim-amber', '#FFB000');
        ctx.shadowBlur = 18;
        ctx.fillStyle = identityColorCss('paper-cream', '#FFE9A0');
        ctx.fillText('LLAVE DORADA', 256, 66);
        const tex = new THREE.CanvasTexture(canvas);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            depthTest: true,
            fog: false
        }));
        sp.name = 'GoldenKeyLabel';
        sp.scale.set(4.6, 1.15, 1);
        sp.raycast = function () {};
        return sp;
    } catch (e) {
        return null;
    }
}
function decorateGoldenKey(group) {
    if (!group) return group;
    if (!group.userData) group.userData = {};
    if (group.userData.objectiveFx) return group;
    const fx = {};
    const glowTex = goldenKeyGlowTexture();
    if (glowTex) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
            depthTest: true,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
            fog: false
        }));
        halo.name = 'GoldenKeyHalo';
        halo.scale.set(2.8, 2.8, 1);
        halo.position.set(0, 0.15, 0);
        halo.raycast = function () {};
        group.add(halo);
        fx.halo = halo;
    }
    // Oleada 4: FX gold-key / paper-cream / claim-amber (clone + additive)
    const beamMat = basicMaterialFromToken('gold-key', {
        opacity: 0.12, transparent: true, depthWrite: false, side: THREE.DoubleSide
    }).clone();
    beamMat.blending = THREE.AdditiveBlending;
    beamMat.toneMapped = false;
    beamMat.fog = false;
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.8, 11, 18, 1, true),
        beamMat
    );
    beam.name = 'GoldenKeyBeam';
    beam.position.y = 3.4;
    beam.raycast = function () {};
    group.add(beam);
    fx.beam = beam;

    const coreMat = basicMaterialFromToken('paper-cream', {
        opacity: 0.2, transparent: true, depthWrite: false, side: THREE.DoubleSide
    }).clone();
    coreMat.blending = THREE.AdditiveBlending;
    coreMat.toneMapped = false;
    coreMat.fog = false;
    const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.22, 11, 14, 1, true),
        coreMat
    );
    core.name = 'GoldenKeyBeamCore';
    core.position.y = 3.4;
    core.raycast = function () {};
    group.add(core);
    fx.core = core;

    const ringMat = basicMaterialFromToken('claim-amber', {
        opacity: 0.3, transparent: true, depthWrite: false, side: THREE.DoubleSide
    }).clone();
    ringMat.blending = THREE.AdditiveBlending;
    ringMat.toneMapped = false;
    ringMat.fog = false;
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.55, 1.95, 40),
        ringMat
    );
    ring.name = 'GoldenKeyRing';
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -2.05;
    ring.raycast = function () {};
    group.add(ring);
    fx.ring = ring;

    const label = goldenKeyLabelSprite();
    if (label) {
        label.position.set(0, 3.0, 0);
        group.add(label);
    }

    const light = new THREE.PointLight(identityTint('gold-key', 0xFFC94A), 1.6, 9, 2);
    light.position.y = 0.4;
    group.add(light);
    fx.light = light;

    group.userData.objectiveFx = fx;
    return group;
}
// Configuration Constants
const PLAYER_CONFIG = {
    height: 1.6,
    radius: 0.3,
    
    speed: 7.0,            // More realistic walking speed
    sprintMultiplier: 1.6,  // Less extreme sprint

    // Aguante: valores por segundo (independientes del framerate)
    maxStamina: 100,
    staminaSprintDrain: 12,   // ~8 s de sprint continuo
    staminaRegen: 15,         // recuperación por segundo
    staminaRegenDelay: 0.6,   // respiro antes de regenerar
    staminaJumpCost: 12,
    staminaExhaustRecover: 35, // hay que recuperar esto para volver a esprintar
    
    jumpSpeed: 5.0,         // More moderate jump
    gravity: -10.0,         // Adjusted gravity
    friction: 0.88,         // Slightly less friction for more slide
    acceleration: 30.0,     // More gradual acceleration
    airControl: 0.2,
    coyoteTimeMax: 0.25,
    jumpGracePeriod: 0.8, 

    sensitivity: 0.002,
    mobileSensitivity: 0.003,
    
    headBobFrequency: 1.8,  // Slower head bob
    headBobAmount: 0.03,    // Less extreme head bob
    recoilAmount: 0.02,
    recoilRecoverySpeed: 0.15,
    maxPitch: Math.PI / 2.1,
    bulletSpeed: 30.0,      // Faster bullets
    bulletLifetime: 1.5,    // Shorter lifetime
    
    groundCheckDistance: 0.1,   
    collisionEpsilon: 0.01,
    maxStepHeight: 0.3,        // Maximum step height
    stepForwardCheck: 0.1,     // Forward detection distance
    horizontalStepBoost: 0.5,  // Momentum multiplier during climbs
    maxSlopeAngle: Math.PI / 4,
    stepClimbSpeed: 0.01, 

    blockReach: 5, // Max distance for block interactions
    interactionReach: 3, // Max distance for interacting/picking up

    // BodyRig (js/bodyRig.js) — PR3+
    useBodyRig: true,          // player 1P box-doll
    useBodyHeadCamera: true,   // camera follows head joint
    bodyHeadForwardNudge: 0.12, // local −Z peek so hands stay in FOV
    gunOnBodyMount: true,      // pistol on wrist_R; other tools stay on camera
    crouchEnabled: true,
    crouchHeightFactor: 0.65,  // mirror BODY_DEF.crouchPolicy
    crouchSpeedFactor: 0.5,
    // Scale: 1 unit = 1 m; height above is the human reference. Viewmodels are oversized for
    // camera FOV — body sockets use BODY_DEF.scale / getViewmodelWorldScale(itemId).
    viewmodelToWorld: 0.30,
    // All TOOLS.* with models mount on wrist (not only gun). Set false to revert melee to camera VM.
    bodyToolsOnMount: true,
    holsterGun: true,          // Fase D: pistol on hip_R when not equipped
    // --- Fase F freeze (dead flags — do not flip without a dedicated plan) ---
    // thirdPerson: local 1P only. Body is already 3P-capable as NPC visuals; enabling this
    // means a cam-orbit branch (head visible, aim retarget). See BODY_DEF.portNotes.deferred.
    thirdPerson: false,
    // onlineBody: remotes stay capsules in 17-net.js netAvatar. Flip only after
    // ONLINE_BODY_PLACEHOLDER work (createBody on remotes + poseId drive). Never stream bones.
    onlineBody: false
};


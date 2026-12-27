// js/boot/manifest.js — fases de carga del FPS (classic globals).
// LOAD ORDER MATTERS. Lazy: playground / lab / online / neural / map / quadrant.
(function (global) {
  'use strict';

  var V = {
    config: 6, identity: 18, floors: 6, look: 8, lookCatalog: 3, lookGov: 2, lookUrban: 1, lookUrbanHouses: 2, icons: 4,
    systems: 47, worlddata: 15, vfx: 3, bodyRig: 19, melee: 9,
    characterBase: 2, player: 6, npcClass: 12, npcPresence: 41,
    inventory: 22, entities: 28, spawns: 26, build: 39, containers: 14, zones: 10, tech: 13,
    menu: 25, wallet: 3, dialog: 31, init: 9, controls: 24, loop: 35, audio: 12,
    serialize: 7, ui: 30, marketUi: 3, hud: 4, ambience: 8, levels: 51, cloud: 1, cloudSave: 4, boot: 10,
    gov: 22, market: 3, house: 8, office: 4, lore: 8, territory: 16, hive: 18,
    leaderPortraits: 1,
    playground: 35, tutorial: 10, lab: 31,
    onlineConfig: 1, net: 6, onlineCore: 1, onlineBuild: 1, onlineCombat: 1, onlineLoot: 1, onlineWorld: 1,
    neural: 6, fauna: 10, map: 20,
    aiSoft: 10, aiAlert: 1, aiCombat: 1, aiPerception: 1, aiContext: 18, aiMotives: 7, aiIntentions: 9, aiFeedback: 3, aiPois: 4, aiRuntime: 1,
    aiFaunaActions: 1, aiFaunaProfile: 2, aiNpcActions: 19, aiNpcLabProfile: 5, aiNpcHostileProfile: 5, aiNpcHiveProfile: 4, aiNpcCivilianProfile: 12,
    territoryClient: 6, tiles: 6, host: 77, authoring: 3, quadrantPresence: 2, capitalDressing: 1
  };

  function q(path, v) { return path + '?v=' + v; }

  var phases = [
    {
      id: 'core',
      when: 'always',
      scripts: [
        q('js/config/config.js', V.config),
        q('js/config/identity.js', V.identity),
        q('js/assets/floors.js', V.floors),
        q('js/assets/look.js', V.look),
        q('js/assets/look-catalog.js', V.lookCatalog),
        q('js/assets/look-gov.js', V.lookGov),
        q('js/assets/look-urban.js', V.lookUrban),
        q('js/assets/look-urban-houses.js', V.lookUrbanHouses),
        q('js/assets/icons.js', V.icons),
        q('js/engine/systems.js', V.systems),
        q('js/engine/worlddata.js', V.worlddata),
        q('js/engine/combat-vfx.js', V.vfx),
        q('js/engine/bodyRig.js', V.bodyRig),
        q('js/engine/meleeCombat.js', V.melee),
        q('js/engine/character-base.js', V.characterBase),
        q('js/engine/player.js', V.player),
        q('js/engine/npc.js', V.npcClass),
        q('js/engine/npcPresence.js', V.npcPresence),
        // Shared AI matrix (fauna + npc profiles load extras in their phases)
        q('js/engine/ai/softBrain.js', V.aiSoft),
        q('js/engine/ai/alert.js', V.aiAlert),
        q('js/engine/ai/combat.js', V.aiCombat),
        q('js/engine/ai/pois.js', V.aiPois),
        q('js/engine/ai/perception.js', V.aiPerception),
        q('js/engine/ai/context.js', V.aiContext),
        q('js/engine/ai/motives.js', V.aiMotives),
        q('js/engine/ai/intentions.js', V.aiIntentions),
        q('js/engine/ai/feedback.js', V.aiFeedback),
        q('js/engine/ai/actions-npc.js', V.aiNpcActions),
        q('js/engine/ai/runtime.js', V.aiRuntime),
        q('js/engine/ai/profiles/npc-hostile.js', V.aiNpcHostileProfile),
        q('js/engine/ai/profiles/npc-civilian.js', V.aiNpcCivilianProfile),
        q('js/engine/inventory.js', V.inventory),
        q('js/engine/entities.js', V.entities),
        q('js/engine/spawns.js', V.spawns),
        q('js/world/build.js', V.build),
        q('js/world/containers.js', V.containers),
        q('js/world/zones.js', V.zones),
        q('js/world/tech.js', V.tech),
        q('js/ui/menu.js', V.menu),
        q('js/ui/wallet.js', V.wallet),
        q('js/ui/dialog.js', V.dialog),
        q('js/boot/init.js', V.init),
        q('js/engine/controls.js', V.controls),
        q('js/engine/loop.js', V.loop),
        q('js/engine/audio.js', V.audio),
        q('js/persist/serialize.js', V.serialize),
        q('js/ui/ui.js', V.ui),
        q('js/ui/market.js', V.marketUi),
        q('js/ui/hud.js', V.hud),
        q('js/engine/ambience.js', V.ambience),
        q('js/levels/manager.js', V.levels),
        q('js/persist/cloud.js', V.cloud),
        q('js/persist/cloud-save.js', V.cloudSave),
        q('js/boot/boot.js', V.boot)
      ]
    },
    {
      id: 'campaign',
      when: 'play:campaign|quadrant',
      scripts: [
        q('js/assets/leader-portraits.js', V.leaderPortraits),
        q('js/ui/lore.js', V.lore),
        q('js/world/faction-territory.js', V.territory),
        q('js/world/faction-hive.js', V.hive),
        q('js/engine/ai/profiles/npc-hive.js', V.aiNpcHiveProfile),
        q('js/world/gov-building.js', V.gov),
        q('js/world/market-building.js', V.market),
        q('js/world/house-building.js', V.house),
        q('js/world/office-building.js', V.office),
        q('js/world/capital-dressing.js', V.capitalDressing),
        q('js/levels/templates/campaign.js', 1)
      ]
    },
    {
      id: 'playground',
      when: 'play:playground|tutorial',
      scripts: [
        q('js/modes/tutorial-director.js', V.tutorial),
        q('js/modes/playground.js', V.playground),
        q('js/levels/templates/playground.js', 1)
      ]
    },
    {
      id: 'lab',
      when: 'play:combat_lab',
      scripts: [
        // Casas faccionales para bases 4v4v4 (si entrás por menú sin campaign).
        q('js/world/faction-territory.js', V.territory),
        q('js/world/house-building.js', V.house),
        q('js/modes/combat-lab.js', V.lab),
        q('js/engine/ai/profiles/npc-lab.js', V.aiNpcLabProfile),
        q('js/levels/templates/combat-lab.js', 1)
      ]
    },
    {
      id: 'online',
      when: 'menu:online|url:room',
      scripts: [
        q('js/online/online-config.js', V.onlineConfig),
        q('js/online/net.js', V.net),
        q('js/online/online-core.js', V.onlineCore),
        q('js/online/online-build.js', V.onlineBuild),
        q('js/online/online-combat.js', V.onlineCombat),
        q('js/online/online-loot.js', V.onlineLoot),
        q('js/online/online-world.js', V.onlineWorld)
      ]
    },
    {
      id: 'neural',
      when: 'level:fauna',
      scripts: [
        // neuralnet.js retired from hot path (SoftBrain); file kept on disk for archive/lab
        q('js/engine/ai/actions-fauna.js', V.aiFaunaActions),
        q('js/engine/ai/profiles/fauna-ambient.js', V.aiFaunaProfile),
        q('js/modes/neural-fauna.js', V.fauna)
      ]
    },
    {
      id: 'map',
      when: 'ui:map|quadrant',
      scripts: [
        q('js/ui/map-view.js', V.map)
      ]
    },
    {
      id: 'quadrant',
      when: 'url:quadrant',
      scripts: [
        q('../../js/territoryClient.js', V.territoryClient),
        q('js/host/quadrant-tiles.js', V.tiles),
        q('js/host/world-authoring.js', V.authoring),
        q('js/host/quadrant-host.js', V.host),
        q('js/host/quadrant-presence.js', V.quadrantPresence),
        q('js/world/places/base.js', V.places),
        q('js/world/places/lujania.js', V.places),
        q('js/world/places/capitolio.js', V.places),
        q('js/world/places/feria-pandora.js', V.places),
        q('js/world/places/guarida-del-gato.js', V.places),
        q('js/world/places/monte-libertador.js', V.places),
        q('js/world/places/plaza-jubilado.js', V.places),
        q('js/world/places/cueva-libertino.js', V.places),
        q('js/world/places/kiosco-figuritas.js', V.places)
      ]
    }
  ];

  global.FPS_MANIFEST = {
    version: 2,
    phases: phases,
    phase: function (id) {
      for (var i = 0; i < phases.length; i++) {
        if (phases[i].id === id) return phases[i];
      }
      return null;
    }
  };
})(typeof window !== 'undefined' ? window : this);

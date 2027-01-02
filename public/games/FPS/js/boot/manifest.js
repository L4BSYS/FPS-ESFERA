// js/boot/manifest.js — fases de carga del FPS (classic globals).
// LOAD ORDER MATTERS. Lazy: playground / lab / online / neural / map / quadrant.
(function (global) {
  'use strict';

  var V = {
    config: 6, identity: 21, floors: 6, look: 9, lookCatalog: 3, lookGov: 2, lookUrban: 1, lookUrbanHouses: 2, lookUrbanInfo: 1, lookUrbanTeleporter: 1, icons: 4,
    systems: 51, worlddata: 16, vfx: 3, bodyRig: 19, melee: 9,
    characterBase: 8, player: 8, npcs: 23,
    inventory: 24, entities: 30, build: 46, containers: 17, zones: 11, tech: 17,
    menu: 26, wallet: 11, dialog: 62, controls: 25, loop: 37, audio: 12,
    serialize: 7, ui: 32, marketUi: 6, hud: 5, ambience: 8, levels: 55, cloudSave: 5, boot: 12,
    gov: 31, market: 5, teleporter: 1, sanctuary: 2, house: 9, office: 9, infoBooth: 10, lore: 9, territory: 40,
    leaderPortraits: 1, tutorPortraits: 1, plazaPortraits: 1,
    playground: 35, tutorial: 12, lab: 37,
    net: 6, onlineCore: 2, onlineBuild: 1, onlineCombat: 1, onlineLoot: 1, onlineWorld: 1,
    neural: 6, fauna: 10, map: 20,
    aiSoft: 10, aiAlert: 1, aiCombat: 1, aiPerception: 1, aiContext: 18, aiMotives: 7, aiIntentions: 10, aiFeedback: 3, aiPois: 5, aiRuntime: 1,
    aiCoreActuators: 1, aiCoreTasks: 1, aiCoreLod: 1, aiCoreGroup: 1, aiCoreAgent: 2,
    aiCoreHeuristic: 1, aiCoreHiveOrders: 1, aiCoreHiveGroup: 1, aiCoreNeural: 1,
    aiFaunaActions: 1, aiFaunaProfile: 3, aiNpcActions: 28, aiNpcLabProfile: 6, aiNpcHostileProfile: 6, aiNpcHiveProfile: 7, aiNpcCivilianProfile: 13,
    places: 5, territoryClient: 8, tiles: 12, host: 97, authoring: 3, quadrantPresence: 8, capitalDressing: 1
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
        q('js/assets/look-urban-info.js', V.lookUrbanInfo),
        q('js/assets/look-urban-teleporter.js', V.lookUrbanTeleporter),
        q('js/assets/icons.js', V.icons),
        q('js/engine/systems.js', V.systems),
        q('js/engine/worlddata.js', V.worlddata),
        q('js/engine/combat-vfx.js', V.vfx),
        q('js/engine/bodyRig.js', V.bodyRig),
        q('js/engine/meleeCombat.js', V.melee),
        q('js/engine/character-base.js', V.characterBase),
        q('js/engine/player.js', V.player),
        q('js/engine/npcs.js', V.npcs),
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
        q('js/engine/ai/core/actuators.js', V.aiCoreActuators),
        q('js/engine/ai/core/tasks.js', V.aiCoreTasks),
        q('js/engine/ai/core/lod.js', V.aiCoreLod),
        q('js/engine/ai/core/group.js', V.aiCoreGroup),
        q('js/engine/ai/core/agent.js', V.aiCoreAgent),
        q('js/engine/ai/core/heuristic.js', V.aiCoreHeuristic),
        q('js/engine/ai/core/hiveOrders.js', V.aiCoreHiveOrders),
        q('js/engine/ai/core/hiveGroup.js', V.aiCoreHiveGroup),
        q('js/engine/ai/core/neural.js', V.aiCoreNeural),
        q('js/engine/ai/runtime.js', V.aiRuntime),
        q('js/engine/ai/profiles/npc-hostile.js', V.aiNpcHostileProfile),
        q('js/engine/ai/profiles/npc-civilian.js', V.aiNpcCivilianProfile),
        q('js/engine/inventory.js', V.inventory),
        q('js/engine/entities.js', V.entities),
        q('js/world/build.js', V.build),
        q('js/world/containers.js', V.containers),
        q('js/world/zones.js', V.zones),
        q('js/world/tech.js', V.tech),
        q('js/ui/menu.js', V.menu),
        q('js/ui/wallet.js', V.wallet),
        q('js/ui/dialog.js', V.dialog),
        q('js/engine/controls.js', V.controls),
        q('js/engine/loop.js', V.loop),
        q('js/engine/audio.js', V.audio),
        q('js/persist/serialize.js', V.serialize),
        q('js/ui/ui.js', V.ui),
        q('js/ui/market.js', V.marketUi),
        q('js/ui/hud.js', V.hud),
        q('js/engine/ambience.js', V.ambience),
        q('js/levels/manager.js', V.levels),
        q('js/persist/cloud-save.js', V.cloudSave),
        q('js/boot/boot.js', V.boot)
      ]
    },
    {
      id: 'campaign',
      when: 'play:campaign|quadrant',
      scripts: [
        q('js/assets/leader-portraits.js', V.leaderPortraits),
        q('js/assets/tutor-portraits.js', V.tutorPortraits),
        q('js/assets/plaza-portraits.js', V.plazaPortraits),
        q('js/ui/lore.js', V.lore),
        q('js/world/faction-territory.js', V.territory),
        q('js/engine/ai/profiles/npc-hive.js', V.aiNpcHiveProfile),
        q('js/world/gov-building.js', V.gov),
        q('js/world/market-building.js', V.market),
        q('js/world/teleporter-building.js', V.teleporter),
        q('js/world/sanctuary-building.js', V.sanctuary),
        q('js/world/house-building.js', V.house),
        q('js/world/info-booth-building.js', V.infoBooth),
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
        q('js/engine/ai/profiles/npc-hive.js', V.aiNpcHiveProfile),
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
        // neuralnet.js retirado (SoftBrain en engine/ai/ es el hot path); archivo eliminado en la limpieza 2026-12-27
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
        q('js/world/places/base-argentek.js', V.places),
        q('js/world/places/feria-pandora.js', V.places),
        q('js/world/places/guarida-del-gato.js', V.places),
        q('js/world/places/monte-libertador.js', V.places),
        q('js/world/places/plaza-jubilado.js', V.places),
        q('js/world/places/cueva-libertino.js', V.places),
        q('js/world/places/kiosco-figuritas.js', V.places),
        q('js/world/places/bombobanda.js', V.places)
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

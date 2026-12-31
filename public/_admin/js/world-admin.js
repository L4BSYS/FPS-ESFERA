// world-admin.js — Vista Mundo del admin: mapa, cuadrantes, capitales,
// lugares canónicos y mantenimiento territorial. Se carga después de
// admin2.js y usa sus helpers globales.

(function () {
  'use strict';

  var TILES = 16;
  var DEFAULT_TYPE = 'pampa';

  var AW = {
    loaded: false,
    loading: null,
    quadrants: {},
    worldMaps: {},
    placeOverrides: {},
    placeEditing: null,
    selectedId: null,
    pendingSelect: null,
    draftTiles: null,
    draftTypes: null,
    draftDirty: false,
    onlySaved: false,
    quadsMeta: null,
    flash: ''
  };

  var AD = {
    loaded: false,
    loading: false,
    flash: ''
  };

  function awCall(action, payload) {
    var fn = firebase.functions().httpsCallable('adminWorld');
    var data = Object.assign({action: action}, payload || {});
    return fn(data).then(function (res) {
      return (res && res.data) || {};
    });
  }

  function awCatalog() {
    var wa = window.LaGrietaWorldAuthoring;
    if (wa && typeof wa.catalog === 'function') {
      try {
        var catalog = wa.catalog();
        if (catalog && catalog.types) return catalog;
      } catch (e) {}
    }
    return {
      types: {
        pampa: {
          id: 'pampa', label: 'Pampa', biome: 'pastizal',
          color: 0x7d9a52
        },
        selva: {
          id: 'selva', label: 'Selva', biome: 'selva',
          color: 0x2f6b35
        },
        chaco: {
          id: 'chaco', label: 'Chaco', biome: 'chaqueno',
          color: 0x8a7a45
        },
        andes: {
          id: 'andes', label: 'Cordillera', biome: 'cordillera',
          color: 0x7c7f86
        },
        malvinas: {
          id: 'malvinas', label: 'Malvinas', biome: 'oceanica',
          color: 0x6b7a5e
        }
      },
      biomes: {
        pastizal: {label: 'Pastizal', types: ['pampa']},
        selva: {label: 'Selva', types: ['selva']},
        chaqueno: {label: 'Chaqueño', types: ['chaco']},
        cordillera: {label: 'Cordillera', types: ['andes']},
        oceanica: {label: 'Oceánica', types: ['malvinas']}
      },
      defaultType: DEFAULT_TYPE
    };
  }

  function awTypeList() {
    var catalog = awCatalog();
    var biomes = catalog.biomes || {};
    return Object.keys(catalog.types || {}).map(function (id) {
      var type = catalog.types[id] || {};
      var biome = biomes[type.biome];
      return {
        id: id,
        label: type.label || id,
        biomeLabel: biome && biome.label ? biome.label : (type.biome || '')
      };
    });
  }

  function awResolveType(id) {
    var catalog = awCatalog();
    if (id && catalog.types && catalog.types[id]) return id;
    var def = catalog.defaultType || DEFAULT_TYPE;
    if (catalog.types && catalog.types[def]) return def;
    var keys = Object.keys(catalog.types || {});
    return keys.length ? keys[0] : DEFAULT_TYPE;
  }

  function awHex(value) {
    try {
      return '#' + ('000000' + Number(value).toString(16)).slice(-6);
    } catch (e) {
      return '#777777';
    }
  }

  function awFactionInfo(key) {
    var list = adminFactions();
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i];
    }
    return null;
  }

  function awFactionLabel(key) {
    var info = awFactionInfo(key);
    return info ? info.label : 'Neutral';
  }

  function awFactionColor(key) {
    var info = awFactionInfo(key);
    return info ? info.color : '#cccccc';
  }

  function awNormalizeFaction(value) {
    var wm = window.LaGrietaWorldMap;
    if (wm && typeof wm.normalizeFaction === 'function') {
      return wm.normalizeFaction(value);
    }
    return null;
  }

  function awCapitalFor(qid) {
    var registry = window.LaGrietaFactions;
    var caps = registry && registry.FACTION_CAPITALS;
    if (!caps) return null;
    var keys = Object.keys(caps);
    for (var i = 0; i < keys.length; i++) {
      var cap = caps[keys[i]];
      if (cap && cap.quadrant === qid) {
        return {
          faction: keys[i],
          place: cap.place,
          name: cap.name,
          tile: cap.tile
        };
      }
    }
    return null;
  }

  function awQuadrantMeta(qid) {
    var wm = window.LaGrietaWorldMap;
    if (!wm) return null;
    if (!AW.quadsMeta) {
      var terrain = wm.getTerrain();
      AW.quadsMeta = wm.buildQuadrants({
        COLS: wm.COLS,
        ROWS: wm.ROWS,
        REG: terrain.REG,
        LAND: terrain.LAND,
        places: []
      });
    }
    return AW.quadsMeta.byId[qid] || null;
  }

  function awNormalizeTiles(qid, data) {
    var out = new Array(TILES);
    var raw = data && data.tiles;
    var source = raw;
    if (!Array.isArray(source)) {
      if (!source || typeof source !== 'object') source = null;
    }
    for (var i = 0; i < TILES; i++) {
      var entry = source ? source[i] : null;
      if (!entry) {
        out[i] = null;
        continue;
      }
      var owner = awNormalizeFaction(entry.f || entry.faction);
      if (!owner) {
        out[i] = null;
        continue;
      }
      var points = entry.p != null ? entry.p : entry.points;
      out[i] = {
        f: owner,
        p: Math.max(0, Math.round(Number(points) || 0))
      };
    }
    return out;
  }

  // Sin tile publicado, siembra desde el bioma real por lat/lon del tile
  // (incluye Malvinas); lo publicado manda siempre.
  function awNormalizeTypes(data, qid) {
    var catalog = awCatalog();
    var def = awResolveType(data && data.defaultType);
    var raw = data && data.tiles;
    var source = Array.isArray(raw) ? raw : [];
    var wmSeed = null;
    try { wmSeed = window.LaGrietaWorldMap || null; } catch (e) {}
    var out = [];
    for (var i = 0; i < TILES; i++) {
      var value = source[i];
      if (value && typeof value === 'object') {
        value = value.t || value.type || value.biome;
      }
      if (typeof value === 'string' && catalog.types &&
          catalog.types[value]) {
        out.push(value);
      } else if (typeof value === 'string' && catalog.biomes &&
          catalog.biomes[value] && catalog.biomes[value].types &&
          catalog.types[catalog.biomes[value].types[0]]) {
        out.push(catalog.biomes[value].types[0]);
      } else {
        var seeded = null;
        try {
          if (qid && wmSeed && typeof wmSeed.biomeForQuadrantTile === 'function') {
            seeded = wmSeed.biomeForQuadrantTile(qid, i);
          }
        } catch (e2) {}
        out.push(seeded && catalog.types && catalog.types[seeded] ? seeded : def);
      }
    }
    return out;
  }

  function awWorldMapSummary(data) {
    var objects = (data && data.objects) || {};
    var total = 0;
    Object.keys(objects).forEach(function (key) {
      if (Array.isArray(objects[key])) total += objects[key].length;
    });
    var updatedAt = data && data.updatedAt;
    var date = adminToDate(updatedAt);
    return {
      objects: total,
      revision: Number(data && data.revision) || 0,
      updatedAt: date,
      updatedByName: (data && data.updatedByName) || ''
    };
  }

  function awControlFromTiles(tiles) {
    var counts = {};
    var points = {};
    var keys = [];
    for (var i = 0; i < TILES; i++) {
      var tile = tiles && tiles[i];
      if (!tile || !tile.f) continue;
      if (counts[tile.f] == null) {
        counts[tile.f] = 0;
        points[tile.f] = 0;
        keys.push(tile.f);
      }
      counts[tile.f]++;
      points[tile.f] += tile.p || 0;
    }
    keys.sort(function (a, b) {
      return (counts[b] - counts[a]) || (points[b] - points[a]);
    });
    var dominant = keys.length ? keys[0] : null;
    var leader = dominant ? counts[dominant] : 0;
    return {
      faction: leader > TILES / 2 ? dominant : null,
      dominant: dominant,
      points: dominant ? points[dominant] : 0,
      contested: keys.length > 0 && (keys.length > 1 || leader <= TILES / 2),
      counts: counts
    };
  }

  // Propiedad real: solo cuentan los tiles reclamados/defendidos (p > 0).
  // Los tiles sembrados con p=0 no marcan dueño en el admin; las capitales
  // son totales por su regla aparte.
  function awClaimedControl(tiles) {
    if (!tiles) {
      return {faction: null, dominant: null, points: 0, counts: {}, claimed: 0};
    }
    var claimedTiles = tiles.map(function (t) {
      return (t && t.f && (t.p || 0) > 0) ? t : null;
    });
    var control = awControlFromTiles(claimedTiles);
    control.claimed = claimedTiles.filter(Boolean).length;
    return control;
  }

  function awTileSummary(tiles) {
    var control = awClaimedControl(tiles);
    var parts = [];
    var owned = 0;
    Object.keys(control.counts).sort(function (a, b) {
      return control.counts[b] - control.counts[a];
    }).forEach(function (key) {
      owned += control.counts[key];
      parts.push(awFactionLabel(key) + ' ' + control.counts[key] + '/' + TILES);
    });
    if (owned < TILES) parts.push('Neutral ' + (TILES - owned) + '/' + TILES);
    return parts.join(' · ');
  }

  function awDateHtml(value) {
    var date = adminToDate(value);
    if (!date) return '—';
    return escapeHtmlAdmin(adminFormatDate(date)) + ' <span class="aw-muted">(' +
      escapeHtmlAdmin(adminRelativeTime(date)) + ')</span>';
  }

  function awCapitalButtonsHtml() {
    var registry = window.LaGrietaFactions;
    var caps = (registry && registry.FACTION_CAPITALS) || {};
    return Object.keys(caps).map(function (key) {
      var cap = caps[key];
      if (!cap || !cap.quadrant) return '';
      return '<button type="button" class="btn btn-sm btn-outline-secondary aw-cap-btn" ' +
        'data-aw-select="' + escapeHtmlAdmin(cap.quadrant) + '" ' +
        'title="' + escapeHtmlAdmin(cap.name || cap.quadrant) + '">' +
        escapeHtmlAdmin(cap.quadrant) + '</button>';
    }).join(' ');
  }

  // ------------------------------------------------------------
  //  Vista Mundo (única)
  // ------------------------------------------------------------
  function awShowTab(name) {
    AW.activeTab = name || 'mapa';
    document.querySelectorAll('[data-aw-tabbtn]').forEach(function (btn) {
      btn.classList.toggle('is-active',
        btn.getAttribute('data-aw-tabbtn') === AW.activeTab);
    });
    document.querySelectorAll('[data-aw-pane]').forEach(function (pane) {
      pane.style.display =
        pane.getAttribute('data-aw-pane') === AW.activeTab ? '' : 'none';
    });
  }

  function awRenderWorldPage() {
    setPage('Mundo', 'Mapa, cuadrantes, capitales, lugares canónicos y mantenimiento.');
    var content = $('#content');
    content.html(
      '<div class="admin-toolbar">' +
      '<button type="button" class="btn btn-sm btn-info" id="aw-refresh">Actualizar</button>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" id="aw-only-saved"> ' +
      'Solo sectores con datos guardados</label>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<span id="aw-page-status" class="admin-toolbar-label"></span>' +
      '</div>' +
      '<div class="aw-tabs" role="tablist">' +
      '<button type="button" class="aw-tab is-active" data-aw-tabbtn="mapa">Mapa y sector</button>' +
      '<button type="button" class="aw-tab" data-aw-tabbtn="lugares">Lugares canónicos</button>' +
      '<button type="button" class="aw-tab" data-aw-tabbtn="capitales">Capitales</button>' +
      '<button type="button" class="aw-tab" data-aw-tabbtn="guardados">Guardados</button>' +
      '<button type="button" class="aw-tab" data-aw-tabbtn="mantenimiento">Mantenimiento</button>' +
      '</div>' +
      '<div class="aw-tab-pane" data-aw-pane="mapa">' +
      '<div class="admin-world-layout">' +
      '<div class="admin-panel aw-map-panel">' +
      '<h3>Mapa de Argenlandia</h3>' +
      '<div class="aw-legend">' +
      '<span><i class="aw-dot" style="background:#c23b22"></i>Peronia</span>' +
      '<span><i class="aw-dot" style="background:#2f6fed"></i>Chetoslovaquia</span>' +
      '<span><i class="aw-dot" style="background:#c9a227"></i>Franja Degrassa</span>' +
      '<span><i class="aw-dot aw-dot-neutral"></i>Neutral / sin datos</span>' +
      '<span><i class="aw-dot aw-dot-capital"></i>Capital</span>' +
      '</div>' +
      '<div id="aw-map" class="aw-map"><div class="admin-empty">Cargando…</div></div>' +
      '<p class="admin-note aw-map-note">Cada celda es un cuadrante 4×4. ' +
      'Click para abrir y editar sus tiles.</p>' +
      '</div>' +
      '<div class="admin-panel aw-editor-panel" id="aw-editor-panel">' +
      '<h3>Sector seleccionado</h3>' +
      '<div class="aw-search">' +
      '<input type="text" id="aw-qid-input" class="form-control form-control-sm" ' +
      'placeholder="qc5r18" maxlength="12" autocomplete="off">' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="aw-open-qid">' +
      'Abrir sector</button>' +
      '<span class="aw-cap-buttons" id="aw-capital-buttons">' +
      awCapitalButtonsHtml() + '</span>' +
      '</div>' +
      '<div id="aw-editor-body"><div class="admin-empty">Elegí un sector en el mapa ' +
      'o escribí su ID para empezar.</div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div id="aw-capitals-panel" class="aw-tab-pane" data-aw-pane="capitales" style="display:none"></div>' +
      '<div id="aw-places-panel" class="aw-tab-pane" data-aw-pane="lugares" style="display:none"></div>' +
      '<div id="aw-saved-panels" class="aw-tab-pane" data-aw-pane="guardados" style="display:none"></div>' +
      '<div class="admin-panel aw-tab-pane" data-aw-pane="mantenimiento" style="display:none">' +
      '<h3>Base de datos y mantenimiento</h3>' +
      '<p class="admin-note" id="ad-page-status"></p>' +
      '<div id="ad-body"><div class="admin-empty">Cargando estado de la base…</div></div>' +
      '</div>'
    );
    awShowTab(AW.activeTab || 'mapa');
    awRefreshAll();
  }

  function awRefreshAll() {
    return Promise.all([awRefreshQuadrants(true), adLoadState()]);
  }

  function awOpenWorld() {
    $('#content').empty();
    awRenderWorldPage();
  }

  function awRefreshQuadrants(keepSelection) {
    var status = document.getElementById('aw-page-status');
    if (status) status.textContent = 'Cargando datos guardados…';
    var db = firebase.firestore();
    AW.loading = Promise.all([
      db.collection('quadrants').limit(1000).get(),
      db.collection('worldMaps').limit(1000).get(),
      db.collection('worldPlaces').limit(500).get().catch(function (error) {
        console.warn('No se pudieron leer los lugares canónicos:', error);
        return null;
      })
    ]).then(function (results) {
      var quadrants = {};
      results[0].forEach(function (doc) {
        quadrants[doc.id] = doc.data() || {};
      });
      var worldMaps = {};
      results[1].forEach(function (doc) {
        worldMaps[doc.id] = doc.data() || {};
      });
      var places = {};
      if (results[2]) {
        results[2].forEach(function (doc) {
          places[doc.id] = doc.data() || {};
        });
      }
      AW.quadrants = quadrants;
      AW.worldMaps = worldMaps;
      AW.placeOverrides = places;
      var wm = window.LaGrietaWorldMap;
      if (wm && typeof wm.applyPlaceOverrides === 'function') {
        wm.applyPlaceOverrides(places);
      }
      AW.loaded = true;
      AW.loading = null;
      if (status) {
        status.textContent = Object.keys(quadrants).length + ' cuadrante(s) · ' +
          Object.keys(worldMaps).length + ' mapa(s) base · ' +
          Object.keys(places).length + ' override(s) de lugar';
      }
      awRenderMapInto();
      awRenderSavedInto();
      awRenderCapitalsInto();
      awRenderPlacesInto();
      if (AW.selectedId && !AW.draftDirty) {
        AW.draftTiles = awNormalizeTiles(AW.selectedId, AW.quadrants[AW.selectedId] || null);
        AW.draftTypes = awNormalizeTypes(AW.worldMaps[AW.selectedId] || null, AW.selectedId);
      }
      var pending = AW.pendingSelect;
      AW.pendingSelect = null;
      if (pending) {
        AW.draftDirty = false;
        awSelectQuadrant(pending);
      } else {
        awRenderEditorBody();
      }
    }).catch(function (error) {
      AW.loading = null;
      console.error('Error loading admin world data:', error);
      var map = document.getElementById('aw-map');
      if (map) {
        map.innerHTML = '<div class="alert alert-danger">No se pudieron leer ' +
          'los cuadrantes, mapas base y lugares. Revisá los permisos de Firestore.</div>';
      }
      var body = document.getElementById('aw-editor-body');
      if (body) {
        body.innerHTML = '<div class="alert alert-danger">No se pudo cargar el editor.</div>';
      }
    });
    return AW.loading;
  }

  function awRenderMapInto() {
    var host = document.getElementById('aw-map');
    if (!host) return;
    var wm = window.LaGrietaWorldMap;
    if (!wm) {
      host.innerHTML = '<div class="alert alert-danger">Falta cargar worldMap.js.</div>';
      return;
    }
    var cells = [];
    var savedCount = 0;
    for (var qr = 0; qr < wm.QROWS; qr++) {
      for (var qc = 0; qc < wm.QCOLS; qc++) {
        var id = wm.quadrantId(qc, qr);
        if (!wm.quadrantInPerimeter(id)) continue;
        var stored = AW.quadrants[id] || null;
        var wmDoc = AW.worldMaps[id] || null;
        var cap = awCapitalFor(id);
        var tiles = stored ? awNormalizeTiles(id, stored) : null;
        var control = tiles ? awClaimedControl(tiles) : null;
        var owner = cap ? cap.faction :
          (control && (control.faction || control.dominant));
        var hasData = !!stored || !!wmDoc;
        if (hasData) savedCount++;
        if (AW.onlySaved && !hasData) continue;
        var color = owner ? awFactionColor(owner) : '#e4e4e4';
        var classes = ['aw-cell'];
        if (cap) classes.push('is-capital');
        if (stored && control && !control.faction && control.dominant) {
          classes.push('is-mixed');
        }
        if (!hasData) classes.push('is-empty');
        if (wmDoc) classes.push('has-map');
        if (AW.selectedId === id) classes.push('is-selected');
        var title = id + ' · ' +
          (cap ? awFactionLabel(cap.faction) + ' (capital permanente)' :
            (owner ? awFactionLabel(owner) : 'Sin reclamos'));
        if (control) title += ' · ' + awTileSummary(tiles);
        if (wmDoc) title += ' · mapa base';
        cells.push(
          '<button type="button" class="' + classes.join(' ') + '" ' +
          'data-aw-select="' + escapeHtmlAdmin(id) + '" ' +
          'title="' + escapeHtmlAdmin(title) + '" ' +
          'style="grid-column:' + (qc + 1) + ';grid-row:' + (qr + 1) +
          ';background:' + color + '"></button>'
        );
      }
    }
    host.innerHTML =
      '<div class="aw-map-grid" style="grid-template-columns:repeat(' +
      wm.QCOLS + ',12px)">' + cells.join('') + '</div>' +
      '<p class="admin-note aw-map-count">' + savedCount +
      ' sector(es) con datos guardados.</p>';
  }

  function awRenderSavedInto() {
    var host = document.getElementById('aw-saved-panels');
    if (!host) return;
    var quadIds = Object.keys(AW.quadrants).sort();
    var wmIds = Object.keys(AW.worldMaps).sort();
    var quadRows = quadIds.map(function (id) {
      var data = AW.quadrants[id] || {};
      var tiles = awNormalizeTiles(id, data);
      var control = awClaimedControl(tiles);
      var owned = tiles.filter(function (t) { return t && t.f && (t.p || 0) > 0; }).length;
      var cap = awCapitalFor(id);
      var updated = adminToDate((data.control && data.control.updatedAt) ||
        data.updatedAt);
      var label = cap ? awFactionLabel(cap.faction) :
        (control.faction ? awFactionLabel(control.faction) :
          (control.dominant ? awFactionLabel(control.dominant) + ' (mixto)' : 'Neutral'));
      return '<button type="button" class="aw-saved-row' +
        (AW.selectedId === id ? ' is-selected' : '') +
        '" data-aw-select="' + escapeHtmlAdmin(id) + '">' +
        '<span class="aw-saved-id">' + escapeHtmlAdmin(id) + '</span>' +
        '<span>' + escapeHtmlAdmin(label) + (cap ? ' · capital' : '') + '</span>' +
        '<span>' + owned + '/' + TILES + ' reclamados</span>' +
        '<span>' + (control.points || 0) + ' pts</span>' +
        '<span class="aw-muted">' +
        escapeHtmlAdmin(updated ? adminFormatDate(updated) : '—') + '</span>' +
        '</button>';
    }).join('');
    var wmRows = wmIds.map(function (id) {
      var summary = awWorldMapSummary(AW.worldMaps[id]);
      var cap = awCapitalFor(id);
      return '<button type="button" class="aw-saved-row' +
        (AW.selectedId === id ? ' is-selected' : '') +
        '" data-aw-select="' + escapeHtmlAdmin(id) + '">' +
        '<span class="aw-saved-id">' + escapeHtmlAdmin(id) + '</span>' +
        '<span>' + summary.objects + ' objetos</span>' +
        '<span>rev ' + summary.revision + '</span>' +
        '<span class="aw-muted">' + escapeHtmlAdmin(summary.updatedByName || '—') + '</span>' +
        '<span class="aw-muted">' +
        escapeHtmlAdmin(summary.updatedAt ? adminFormatDate(summary.updatedAt) : '—') +
        '</span>' +
        (cap ? '<span class="aw-muted">capital</span>' : '') +
        '</button>';
    }).join('');
    host.innerHTML =
      '<div class="aw-saved-grid">' +
      '<div class="admin-panel"><h3>Cuadrantes guardados (' + quadIds.length + ')</h3>' +
      (quadRows ? '<div class="aw-saved-list">' + quadRows + '</div>' :
        '<div class="admin-empty">No hay cuadrantes guardados.</div>') +
      '</div>' +
      '<div class="admin-panel"><h3>Mapas base guardados (' + wmIds.length + ')</h3>' +
      (wmRows ? '<div class="aw-saved-list">' + wmRows + '</div>' :
        '<div class="admin-empty">No hay mapas base publicados.</div>') +
      '</div>' +
      '</div>';
  }

  // ------------------------------------------------------------
  //  Capitales
  // ------------------------------------------------------------
  function awPlaceNameOf(id, fallback) {
    var wm = window.LaGrietaWorldMap;
    if (wm && wm.CANONICAL_PLACES) {
      for (var i = 0; i < wm.CANONICAL_PLACES.length; i++) {
        if (wm.CANONICAL_PLACES[i].id === id) return wm.CANONICAL_PLACES[i].name;
      }
    }
    return fallback || id || '—';
  }

  function awRenderCapitalsInto() {
    var host = document.getElementById('aw-capitals-panel');
    if (!host) return;
    var registry = window.LaGrietaFactions;
    var caps = (registry && registry.FACTION_CAPITALS) || {};
    var rows = Object.keys(caps).map(function (key) {
      var cap = caps[key] || {};
      var faction = awFactionInfo(key);
      var label = faction ? faction.label : key;
      return '<tr>' +
        '<td><strong style="color:' + awFactionColor(key) + '">' +
        escapeHtmlAdmin(label) + '</strong></td>' +
        '<td>' + escapeHtmlAdmin(awPlaceNameOf(cap.place, cap.name)) +
        ' <code>' + escapeHtmlAdmin(cap.place || '') + '</code></td>' +
        '<td><code>' + escapeHtmlAdmin(cap.quadrant || '') + '</code></td>' +
        '<td class="aw-num">' + escapeHtmlAdmin(cap.tile) + '</td>' +
        '<td><button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-aw-select="' + escapeHtmlAdmin(cap.quadrant || '') + '">Abrir sector</button></td>' +
        '</tr>';
    }).join('');
    host.innerHTML =
      '<div class="admin-panel aw-places-panel">' +
      '<h3>Capitales</h3>' +
      '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
      '<thead><tr><th>Facción</th><th>Lugar</th><th>Sector</th>' +
      '<th class="aw-num">Tile</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p class="admin-note">Cada capital controla siempre sus 16 tiles y no se ' +
      'puede capturar.</p>' +
      '</div>';
  }

  // ------------------------------------------------------------
  //  Lugares canónicos (defaults + overrides en worldPlaces)
  // ------------------------------------------------------------
  function awApplyPlaceOverrides() {
    var wm = window.LaGrietaWorldMap;
    if (wm && typeof wm.applyPlaceOverrides === 'function') {
      wm.applyPlaceOverrides(AW.placeOverrides || {});
    }
  }

  function awPlaceList() {
    var wm = window.LaGrietaWorldMap;
    if (!wm) return [];
    var overrides = AW.placeOverrides || {};
    var defaults = typeof wm.defaultPlaces === 'function'
      ? wm.defaultPlaces() : wm.clonePlaces();
    var rows = [];
    var seen = {};
    defaults.forEach(function (base) {
      var override = overrides[base.id] || null;
      var effective = override
        ? Object.assign({}, base, override, {id: base.id}) : base;
      var normalized = (override && typeof wm.normalizePlaceInput === 'function'
        ? wm.normalizePlaceInput(effective, base.id) : null) ||
        (typeof wm.normalizePlaceInput === 'function'
          ? wm.normalizePlaceInput(base, base.id) : base) || base;
      rows.push({
        id: base.id,
        place: normalized,
        override: override,
        isDefault: true,
        hidden: !!(override && override.hidden === true)
      });
      seen[base.id] = true;
    });
    Object.keys(overrides).sort().forEach(function (id) {
      if (seen[id]) return;
      var override = overrides[id] || {};
      var normalized = typeof wm.normalizePlaceInput === 'function'
        ? wm.normalizePlaceInput(Object.assign({}, override, {id: id}), id)
        : Object.assign({id: id}, override);
      if (!normalized) return;
      rows.push({
        id: id,
        place: normalized,
        override: override,
        isDefault: false,
        hidden: override.hidden === true
      });
    });
    return rows;
  }

  function awRenderPlacesInto() {
    var host = document.getElementById('aw-places-panel');
    if (!host) return;
    var rows = awPlaceList();
    var rowHtml = rows.map(function (row) {
      var p = row.place;
      var flags = [];
      flags.push(row.isDefault ? 'default' : 'nuevo');
      if (p.capital) flags.push('capital');
      if (p.powerGroup) flags.push(p.powerGroup.label);
      if (p.services) {
        if (p.services.npc) flags.push('npc');
        if (p.services.market) flags.push('mercado');
        if (p.services.teleporter) flags.push('teletransportador');
      }
      if (row.override && row.isDefault) flags.push('override');
      if (row.hidden) flags.push('oculto');
      var game = p.game ? p.game : '—';
      return '<tr>' +
        '<td>' + escapeHtmlAdmin(p.icon + ' ' + p.name) +
        ' <code>' + escapeHtmlAdmin(p.id) + '</code></td>' +
        '<td>' + escapeHtmlAdmin(p.lat) + ' / reg ' + escapeHtmlAdmin(p.reg) +
        ' · t ' + escapeHtmlAdmin(p.t) + ' · z ' + escapeHtmlAdmin(p.z) + '</td>' +
        '<td>' + escapeHtmlAdmin(game) + '</td>' +
        '<td>' + escapeHtmlAdmin(flags.join(' · ')) + '</td>' +
        '<td class="aw-place-actions">' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-aw-place-edit="' + escapeHtmlAdmin(row.id) + '">Editar</button>' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-aw-place-toggle="' + escapeHtmlAdmin(row.id) + '"' +
        (p.capital && !row.hidden ? ' disabled title="Las capitales no se ocultan"' : '') + '>' +
        (row.hidden ? 'Mostrar' : 'Ocultar') + '</button>' +
        (row.isDefault && row.override
          ? '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
            'data-aw-place-reset="' + escapeHtmlAdmin(row.id) + '">Restaurar</button>' : '') +
        (!row.isDefault
          ? '<button type="button" class="btn btn-sm btn-outline-danger" ' +
            'data-aw-place-delete="' + escapeHtmlAdmin(row.id) + '">Borrar</button>' : '') +
        '</td></tr>';
    }).join('');
    host.innerHTML =
      '<div class="admin-panel aw-places-panel">' +
      '<h3>Lugares canónicos (' + rows.length + ')</h3>' +
      '<div class="admin-toolbar">' +
      '<button type="button" class="btn btn-sm btn-primary" id="aw-place-new">' +
      'Nuevo lugar</button>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<span id="aw-place-status" class="admin-toolbar-label"></span>' +
      '</div>' +
      '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
      '<thead><tr><th>Lugar</th><th>Coordenadas</th><th>Juego</th>' +
      '<th>Estado</th><th></th></tr></thead><tbody>' + rowHtml +
      '</tbody></table></div>' +
      '<div id="aw-place-form"></div>' +
      '<p class="admin-note">Los defaults viven en worldMap.js; acá se guardan ' +
      'overrides y lugares nuevos en <code>worldPlaces/{id}</code>.</p>' +
      '</div>';
    var flash = document.getElementById('aw-place-status');
    if (flash && AW.placeFlash) {
      flash.textContent = AW.placeFlash;
      AW.placeFlash = '';
    }
    awRenderPlaceForm();
  }

  function awPlaceLatLonFromForm() {
    var wm = window.LaGrietaWorldMap;
    var latEl = document.getElementById('aw-place-lat');
    var tEl = document.getElementById('aw-place-t');
    if (!wm || !latEl || !tEl) return null;
    var lat = Number(latEl.value);
    var t = Number(tEl.value);
    if (!isFinite(lat) || !isFinite(t)) return null;
    return { lat: lat, lon: wm.LON0 + t * wm.COLS * wm.DLON };
  }

  function awUpdatePlacePreview() {
    var el = document.getElementById('aw-place-preview');
    if (!el) return;
    var wm = window.LaGrietaWorldMap;
    var ll = awPlaceLatLonFromForm();
    if (!wm || !ll) {
      el.textContent = '—';
      return;
    }
    el.textContent = wm.quadrantForLatLon(ll.lat, ll.lon) || 'fuera del mapa';
  }

  function awApplyPlacePick(qid) {
    var wm = window.LaGrietaWorldMap;
    if (!wm) return;
    var parsed = wm.parseQuadrantId(qid);
    if (!parsed) return;
    var col = Math.min(wm.COLS - 1, parsed.qc * wm.QUADRANT_SIZE + 1);
    var row = Math.min(wm.ROWS - 1, parsed.qr * wm.QUADRANT_SIZE + 1);
    var center = wm.cellCenterLatLon(col, row);
    var latEl = document.getElementById('aw-place-lat');
    var tEl = document.getElementById('aw-place-t');
    var regEl = document.getElementById('aw-place-reg');
    if (latEl) latEl.value = center.lat.toFixed(3);
    if (tEl) tEl.value = ((center.lon - wm.LON0) / (wm.COLS * wm.DLON)).toFixed(3);
    try {
      var terrain = wm.getTerrain && wm.getTerrain();
      if (terrain && regEl && terrain.REG) {
        var reg = terrain.REG[row * wm.COLS + col];
        if (reg >= 1 && reg <= 3) regEl.value = String(reg);
      }
    } catch (e) {}
    awUpdatePlacePreview();
    awShowTab('lugares');
    var st = document.getElementById('aw-page-status');
    if (st) st.textContent = 'Ubicación tomada de ' + qid + '.';
  }

  function awRenderPlaceForm() {
    var host = document.getElementById('aw-place-form');
    if (!host) return;
    if (!AW.placeEditing) {
      host.innerHTML = '';
      return;
    }
    var isNew = AW.placeEditing === 'new';
    var row = null;
    if (!isNew) {
      var rows = awPlaceList();
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].id === AW.placeEditing) { row = rows[i]; break; }
      }
    }
    if (!isNew && !row) {
      AW.placeEditing = null;
      host.innerHTML = '';
      return;
    }
    var p = row ? row.place : {
      id: '', name: '', icon: '', lat: -34, reg: 2, t: 0.5, z: 1,
      locked: false, game: '', desc: ''
    };
    var hidden = row ? row.hidden : false;
    var tmPlace = p.teleporterMission || {};
    var npcP = p.npc || {};
    var svcP = p.services || {};
    var accP = p.teleporterAccess || {};
    var groupP = p.powerGroup || {};
    var groupOptions = [['politico', 'Poder político'], ['religioso', 'La Fe'], ['comercial', 'El Comercio'], ['deportivo', 'El Deporte'], ['jubilados', 'Los Jubilados'], ['frontera', 'La Frontera'], ['picardia', 'La Picardía'], ['libertario', 'El Libertario'], ['militar', 'La Fuerza Militar'], ['capital', 'Capital de facción']].map(function (go) {
      return '<option value="' + go[0] + '"' + (groupP.id === go[0] ? ' selected' : '') + '>' + go[1] + '</option>';
    }).join('') + (!groupP.id ? '<option value="" selected>Sin grupo</option>' : '');
    var regionOptions = [1, 2, 3].map(function (reg) {
      var labels = {1: 'Peronia', 2: 'Franja Degrassa', 3: 'Chetoslovaquia'};
      return '<option value="' + reg + '"' + (Number(p.reg) === reg ? ' selected' : '') + '>' +
        reg + ' · ' + labels[reg] + '</option>';
    }).join('');
    host.innerHTML =
      '<div class="aw-place-form">' +
      '<h4>' + (isNew ? 'Nuevo lugar' : 'Editar ' + escapeHtmlAdmin(p.id)) + '</h4>' +
      '<div class="aw-place-grid">' +
      '<label class="aw-field"><span>ID</span>' +
      '<input type="text" id="aw-place-id" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(p.id) + '" maxlength="40" ' +
      (isNew ? 'placeholder="nuevo-lugar"' : 'disabled') + '></label>' +
      '<label class="aw-field"><span>Nombre</span>' +
      '<input type="text" id="aw-place-name" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(p.name) + '" maxlength="80"></label>' +
      '<label class="aw-field"><span>Ícono</span>' +
      '<input type="text" id="aw-place-icon" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(p.icon) + '" maxlength="16"></label>' +
      '<label class="aw-field"><span>Latitud</span>' +
      '<input type="number" id="aw-place-lat" class="form-control form-control-sm" ' +
      'step="any" min="-90" max="90" value="' + escapeHtmlAdmin(p.lat) + '"></label>' +
      '<label class="aw-field"><span>Posición t (0–1)</span>' +
      '<input type="number" id="aw-place-t" class="form-control form-control-sm" ' +
      'step="0.01" min="0" max="1" value="' + escapeHtmlAdmin(p.t) + '"></label>' +
      '<label class="aw-field"><span>Zoom mínimo z</span>' +
      '<input type="number" id="aw-place-z" class="form-control form-control-sm" ' +
      'step="0.5" min="1" max="20" value="' + escapeHtmlAdmin(p.z) + '"></label>' +
      '<label class="aw-field"><span>Archivo JS del lugar</span>' +
      '<input type="text" id="aw-place-script" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(p.script || '') + '" maxlength="48" ' +
      'placeholder="lujania.js (vacío = sin monumento)"></label>' +
      '<label class="aw-field"><span>Teletransporte misión · destino</span>' +
      '<input type="text" id="aw-place-tm-dest" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(tmPlace.destQuadrantId || '') + '" maxlength="16" ' +
      'placeholder="qcNrM (vacío = sin máquina)"></label>' +
      '<label class="aw-field"><span>Preset de inventario al llegar</span>' +
      '<select id="aw-place-tm-preset" class="form-control form-control-sm">' +
      '<option value=""' + (!tmPlace.loadoutPreset ? ' selected' : '') + '>Sin teletransportador</option>' +
      '<option value="basico"' + (tmPlace.loadoutPreset === 'basico' ? ' selected' : '') + '>Básico</option>' +
      '<option value="armado"' + (tmPlace.loadoutPreset === 'armado' ? ' selected' : '') + '>Armado</option>' +
      '</select></label>' +
      '<label class="aw-field"><span>Tarifa misión (moneda del jugador)</span>' +
      '<input type="number" id="aw-place-tm-fare" class="form-control form-control-sm" ' +
      'min="0" step="1" value="' + escapeHtmlAdmin(tmPlace.fare || 0) + '"></label>' +
      '<label class="aw-field"><span>Grupo de poder</span>' +
      '<select id="aw-place-group" class="form-control form-control-sm">' + groupOptions + '</select></label>' +
      '<label class="aw-field"><span>NPC de informes · nombre</span>' +
      '<input type="text" id="aw-place-npc-name" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(npcP.name || '') + '" maxlength="60" ' +
      'placeholder="Sinodio, el acomodador eterno"></label>' +
      '<label class="aw-field"><span>NPC · rol</span>' +
      '<input type="text" id="aw-place-npc-role" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(npcP.role || '') + '" maxlength="100"></label>' +
      '<label class="aw-field"><span>NPC · saludo</span>' +
      '<input type="text" id="aw-place-npc-greeting" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(npcP.greeting || '') + '" maxlength="300"></label>' +
      '<label class="aw-field"><span>NPC · dato del lugar</span>' +
      '<input type="text" id="aw-place-npc-topic" class="form-control form-control-sm" ' +
      'value="' + escapeHtmlAdmin(npcP.topic || '') + '" maxlength="400"></label>' +
      '<label class="aw-field"><span>Teletransportador · sobrecargo de tarifa</span>' +
      '<input type="number" id="aw-place-acc-fare" class="form-control form-control-sm" ' +
      'min="0" step="1" value="' + escapeHtmlAdmin(accP.fare || 0) + '"></label>' +
      '</div>' +
      '<label class="aw-field"><span>Cuadrante resultante</span>' +
      '<span id="aw-place-preview" class="aw-muted">—</span></label>' +
      '<label class="aw-field"><span>Descripción</span>' +
      '<textarea id="aw-place-desc" class="form-control form-control-sm" ' +
      'rows="2" maxlength="600">' + escapeHtmlAdmin(p.desc || '') + '</textarea></label>' +
      '<div class="aw-bulk-row">' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-svc-npc"' + (svcP.npc ? ' checked' : '') + '> Cabina NPC</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-svc-market"' + (svcP.market ? ' checked' : '') + '> Mercado local</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-svc-teleporter"' + (svcP.teleporter ? ' checked' : '') + '> Teletransportador</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-acc-passport"' + (accP.requiresPassport !== false ? ' checked' : '') + '> Acceso: pasaporte</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-acc-map"' + (accP.requiresMap !== false ? ' checked' : '') + '> Acceso: mapa papel</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-acc-credit"' + (accP.requiresCredit ? ' checked' : '') + '> Acceso: línea de crédito</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-locked"' + (p.locked ? ' checked' : '') + '> Bloqueado</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="aw-place-hidden"' + (p.capital ? ' disabled' : '') +
      (hidden && !p.capital ? ' checked' : '') + '> Oculto' +
      (p.capital ? ' (las capitales no se ocultan)' : '') + '</label>' +
      '</div>' +
      '<div class="aw-actions">' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="aw-place-pick">' +
      'Ubicar en el mapa</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="aw-place-save">' +
      'Guardar lugar</button>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
      'id="aw-place-cancel">Cancelar</button>' +
      '</div>' +
      '<div id="aw-place-form-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>';
  }

  function awPersistPlace(place, hidden, message, onDone) {
    var doc = Object.assign({}, place, {hidden: !!hidden});
    delete doc.updatedAt;
    var db = firebase.firestore();
    var payload = Object.assign({}, doc, {
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    return db.collection('worldPlaces').doc(place.id).set(payload)
      .then(function () {
        AW.placeOverrides[place.id] = doc;
        awApplyPlaceOverrides();
        if (onDone) onDone();
        AW.placeFlash = message || '';
        awRenderPlacesInto();
        awRenderCapitalsInto();
        awRenderMapInto();
        awRenderSavedInto();
        if (AW.selectedId) awRenderEditorBody();
      })
      .catch(function (error) {
        console.error('Error saving world place:', error);
        var status = document.getElementById('aw-place-form-status') ||
          document.getElementById('aw-place-status');
        if (status) status.textContent = 'Error: ' + ((error && error.message) || error);
        var btn = document.getElementById('aw-place-save');
        if (btn) btn.disabled = false;
      });
  }

  function awSavePlaceFromForm() {
    if (!AW.placeEditing) return;
    var wm = window.LaGrietaWorldMap;
    var isNew = AW.placeEditing === 'new';
    var rows = awPlaceList();
    var current = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === AW.placeEditing) { current = rows[i]; break; }
    }
    function val(id) {
      var el = document.getElementById(id);
      return el ? el.value : '';
    }
    function checked(id) {
      var el = document.getElementById(id);
      return !!(el && el.checked);
    }
    var id = isNew ? val('aw-place-id').trim().toLowerCase() : AW.placeEditing;
    if (isNew) {
      for (var j = 0; j < rows.length; j++) {
        if (rows[j].id === id) {
          alert('Ya existe un lugar con id "' + id + '". Editalo desde la lista.');
          return;
        }
      }
    }
    if (!wm || typeof wm.normalizePlaceInput !== 'function') {
      alert('Falta cargar worldMap.js.');
      return;
    }
    var raw = {
      id: id,
      name: val('aw-place-name'),
      icon: val('aw-place-icon'),
      lat: val('aw-place-lat'),
      reg: val('aw-place-reg'),
      t: val('aw-place-t'),
      z: val('aw-place-z'),
      script: val('aw-place-script'),
      game: (current && current.place ? current.place.game : '') || '',
      reg: (current && current.place ? current.place.reg : 0) || 0,
      tAbsolute: true,
      desc: val('aw-place-desc'),
      locked: checked('aw-place-locked'),
      hidden: checked('aw-place-hidden'),
      teleporterMission: {
        destQuadrantId: val('aw-place-tm-dest'),
        destTile: 0,
        loadoutPreset: val('aw-place-tm-preset'),
        fare: val('aw-place-tm-fare')
      },
      powerGroupId: val('aw-place-group'),
      npc: {
        name: val('aw-place-npc-name'),
        role: val('aw-place-npc-role'),
        greeting: val('aw-place-npc-greeting'),
        topic: val('aw-place-npc-topic')
      },
      services: {
        npc: checked('aw-place-svc-npc'),
        market: checked('aw-place-svc-market'),
        teleporter: checked('aw-place-svc-teleporter')
      },
      teleporterAccess: {
        fare: val('aw-place-acc-fare'),
        requiresPassport: checked('aw-place-acc-passport'),
        requiresMap: checked('aw-place-acc-map'),
        requiresCredit: checked('aw-place-acc-credit')
      }
    };
    var normalized = wm.normalizePlaceInput(raw, id);
    if (!normalized) {
      alert('Lugar inválido. Revisá id, nombre, latitud y región.');
      return;
    }
    normalized.capital = current && current.isDefault
      ? !!current.place.capital : false;
    var hidden = checked('aw-place-hidden') && !normalized.capital;
    var status = document.getElementById('aw-place-form-status');
    if (status) status.textContent = 'Guardando…';
    var btn = document.getElementById('aw-place-save');
    if (btn) btn.disabled = true;
    awPersistPlace(
      normalized,
      hidden,
      'Lugar ' + normalized.id + ' guardado.',
      function () { AW.placeEditing = null; }
    );
  }

  function awTogglePlace(id) {
    var rows = awPlaceList();
    var row = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === id) { row = rows[i]; break; }
    }
    if (!row) return;
    if (row.place.capital && !row.hidden) {
      alert('Las capitales no se pueden ocultar.');
      return;
    }
    var hidden = !row.hidden;
    awPersistPlace(row.place, hidden,
      'Lugar ' + id + (hidden ? ' oculto.' : ' visible.') + '');
  }

  function awResetPlace(id) {
    if (!confirm('¿Restaurar el lugar default "' + id + '"? Se borra su override.')) {
      return;
    }
    var db = firebase.firestore();
    db.collection('worldPlaces').doc(id).delete().then(function () {
      delete AW.placeOverrides[id];
      awApplyPlaceOverrides();
      if (AW.placeEditing === id) AW.placeEditing = null;
      AW.placeFlash = 'Lugar ' + id + ' restaurado al default.';
      awRenderPlacesInto();
      awRenderCapitalsInto();
      awRenderMapInto();
      awRenderSavedInto();
      if (AW.selectedId) awRenderEditorBody();
    }).catch(function (error) {
      console.error('Error resetting world place:', error);
      alert('No se pudo restaurar: ' + ((error && error.message) || error));
    });
  }

  function awDeletePlace(id) {
    if (!confirm('¿Borrar el lugar "' + id + '"? Se elimina de worldPlaces.')) {
      return;
    }
    var db = firebase.firestore();
    db.collection('worldPlaces').doc(id).delete().then(function () {
      delete AW.placeOverrides[id];
      awApplyPlaceOverrides();
      if (AW.placeEditing === id) AW.placeEditing = null;
      AW.placeFlash = 'Lugar ' + id + ' borrado.';
      awRenderPlacesInto();
      awRenderCapitalsInto();
      awRenderMapInto();
      awRenderSavedInto();
      if (AW.selectedId) awRenderEditorBody();
    }).catch(function (error) {
      console.error('Error deleting world place:', error);
      alert('No se pudo borrar: ' + ((error && error.message) || error));
    });
  }

  function awSetDraftFor(qid) {
    AW.selectedId = qid;
    AW.draftTiles = awNormalizeTiles(qid, AW.quadrants[qid] || null);
    AW.draftTypes = awNormalizeTypes(AW.worldMaps[qid] || null, qid);
    AW.draftDirty = false;
  }

  function awRenderEditorBody() {
    var host = document.getElementById('aw-editor-body');
    if (!host) return;
    if (!AW.selectedId) {
      host.innerHTML = '<div class="admin-empty">Elegí un sector en el mapa ' +
        'o escribí su ID (por ejemplo qc5r18) para ver y editar sus 16 tiles.</div>';
      return;
    }
    var wm = window.LaGrietaWorldMap;
    var qid = AW.selectedId;
    var parsed = wm ? wm.parseQuadrantId(qid) : null;
    if (!parsed) {
      host.innerHTML = '<div class="alert alert-danger">ID de cuadrante inválido.</div>';
      return;
    }
    var inPerimeter = wm.quadrantInPerimeter(qid);
    var cap = awCapitalFor(qid);
    var meta = awQuadrantMeta(qid);
    var stored = AW.quadrants[qid] || null;
    var wmDoc = AW.worldMaps[qid] || null;
    var storedTiles = stored ? awNormalizeTiles(qid, stored) : null;
    var storedControl = storedTiles ? awClaimedControl(storedTiles) : null;
    var wmSummary = wmDoc ? awWorldMapSummary(wmDoc) : null;
    var regionLabel = meta && wm.regionLabel ?
      wm.regionLabel(meta.region) : '—';
    var landPct = meta ? Math.round((meta.landRatio || 0) * 100) : 0;
    var catalog = awCatalog();
    var types = awTypeList();
    var defType = awResolveType(catalog.defaultType);
    var factionOptions = adminFactions().map(function (faction) {
      return {key: faction.key, label: faction.label};
    });

    var header =
      '<div class="aw-editor-head">' +
      '<div><strong class="aw-sector-id">' + escapeHtmlAdmin(qid) + '</strong> ' +
      (cap ? '<span class="aw-pill is-capital">Capital · ' +
        escapeHtmlAdmin(awFactionLabel(cap.faction)) + '</span>' :
        (inPerimeter ? '<span class="aw-pill">Sector jugable</span>' :
          '<span class="aw-pill is-danger">Fuera del perímetro</span>')) +
      '<span class="aw-pill is-muted">' +
      landPct + '% tierra</span>' +
      (wmDoc ? '<span class="aw-pill is-map">Mapa base publicado</span>' : '') +
      '</div>' +
      '<div class="aw-editor-meta">' +
      '<span>Control guardado: <strong>' +
      (stored ? escapeHtmlAdmin(cap ? awFactionLabel(cap.faction) + ' (capital)' :
        (storedControl.faction ?
          awFactionLabel(storedControl.faction) :
          (storedControl.dominant ?
            awFactionLabel(storedControl.dominant) + ' (mixto)' : 'Sin reclamos'))) : 'sin documento') +
      '</strong></span>' +
      '<span>Actualizado: ' + awDateHtml(stored &&
        ((stored.control && stored.control.updatedAt) || stored.updatedAt)) + '</span>' +
      '<span>Mapa base: ' + (wmSummary ?
        escapeHtmlAdmin(wmSummary.objects + ' objetos · rev ' + wmSummary.revision) :
        'sin publicar') + '</span>' +
      '</div></div>';

    var neighbors = wm.neighborQuadrantsInPerimeter(qid) || {};
    var neighborHtml = ['north', 'south', 'west', 'east'].map(function (dir) {
      var nid = neighbors[dir];
      if (!nid) return '';
      var labels = {north: 'N', south: 'S', west: 'O', east: 'E'};
      return '<button type="button" class="btn btn-sm btn-outline-secondary aw-neighbor" ' +
        'data-aw-select="' + escapeHtmlAdmin(nid) + '">' +
        labels[dir] + ': ' + escapeHtmlAdmin(nid) + '</button>';
    }).join('');
    if (neighborHtml) {
      header += '<div class="aw-neighbors"><span class="aw-muted">Vecinos:</span> ' +
        neighborHtml + '</div>';
    }

    var cells = [];
    for (var i = 0; i < TILES; i++) {
      var tc = i % 4;
      var tr = Math.floor(i / 4);
      var land = wm.tileInPerimeter(qid, i);
      var editableOwner = !!cap || land;
      var entry = AW.draftTiles[i];
      var owner = cap ? cap.faction : (entry ? entry.f : '');
      var points = entry ? entry.p : 0;
      var typeId = awResolveType(AW.draftTypes[i] || defType);
      var typeInfo = null;
      for (var ti = 0; ti < types.length; ti++) {
        if (types[ti].id === typeId) typeInfo = types[ti];
      }
      var tileColor = owner ? awFactionColor(owner) : '#d8d8d8';
      var ownerHtml;
      if (cap) {
        ownerHtml = '<span class="aw-owner-fixed" style="border-color:' +
          awFactionColor(cap.faction) + '">' +
          escapeHtmlAdmin(awFactionLabel(cap.faction)) + '</span>';
      } else if (!land) {
        ownerHtml = '<span class="aw-owner-fixed is-sea">Mar (sin control)</span>';
      } else {
        var opts = '<option value=""' + (!owner ? ' selected' : '') + '>Neutral</option>';
        factionOptions.forEach(function (faction) {
          opts += '<option value="' + escapeHtmlAdmin(faction.key) + '"' +
            (owner === faction.key ? ' selected' : '') + '>' +
            escapeHtmlAdmin(faction.label) + '</option>';
        });
        ownerHtml = '<select class="form-control form-control-sm" ' +
          'data-tile-index="' + i + '" data-field="owner">' + opts + '</select>';
      }
      var typeOptions = types.map(function (type) {
        return '<option value="' + escapeHtmlAdmin(type.id) + '"' +
          (type.id === typeId ? ' selected' : '') + '>' +
          escapeHtmlAdmin(type.label + (type.biomeLabel ? ' · ' + type.biomeLabel : '')) +
          '</option>';
      }).join('');
      var pointsHtml = editableOwner ?
        '<label class="aw-field"><span>Puntos</span>' +
        '<input type="number" min="0" step="1" class="form-control form-control-sm" ' +
        'data-tile-index="' + i + '" data-field="points" value="' + points + '"></label>' :
        '<span class="aw-muted aw-sea-note">Tile de mar</span>';
      cells.push(
        '<div class="aw-tile' + (land ? '' : ' is-sea') + '" style="--tile-color:' +
        tileColor + '">' +
        '<div class="aw-tile-head"><strong>Tile ' + i + '</strong>' +
        '<span class="aw-muted">(' + tc + ',' + tr + ')</span>' +
        (typeInfo ? '<span class="aw-tile-type-dot" title="' +
          escapeHtmlAdmin(typeInfo.label) + '" style="background:' +
          awHex(catalog.types[typeInfo.id].color) + '"></span>' : '') +
        '</div>' +
        '<label class="aw-field"><span>Dueño</span>' + ownerHtml + '</label>' +
        pointsHtml +
        '<label class="aw-field"><span>Bioma / tile type</span>' +
        '<select class="form-control form-control-sm" data-tile-index="' + i +
        '" data-field="type">' + typeOptions + '</select></label>' +
        '</div>'
      );
    }

    var bulkFaction = cap ? '' :
      '<div class="aw-bulk-row">' +
      '<select class="form-control form-control-sm" id="aw-bulk-faction">' +
      '<option value="">Facción…</option>' +
      factionOptions.map(function (faction) {
        return '<option value="' + escapeHtmlAdmin(faction.key) + '">' +
          escapeHtmlAdmin(faction.label) + '</option>';
      }).join('') +
      '</select>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="aw-apply-faction">' +
      'Aplicar a tiles de tierra</button>' +
      '<button type="button" class="btn btn-sm btn-outline-danger" id="aw-clear-tiles">' +
      'Dejar todos neutrales</button>' +
      '</div>';

    var bulkType =
      '<div class="aw-bulk-row">' +
      '<select class="form-control form-control-sm" id="aw-bulk-type">' +
      types.map(function (type) {
        return '<option value="' + escapeHtmlAdmin(type.id) + '"' +
          (type.id === defType ? ' selected' : '') + '>' +
          escapeHtmlAdmin(type.label + (type.biomeLabel ? ' · ' + type.biomeLabel : '')) +
          '</option>';
      }).join('') +
      '</select>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="aw-apply-type">' +
      'Aplicar bioma a los 16 tiles</button>' +
      '</div>';

    var actions =
      '<div class="aw-actions">' +
      '<button type="button" class="btn btn-sm btn-primary" id="aw-save">' +
      'Guardar cuadrante y mapa base</button>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="aw-reset-draft">' +
      'Descartar cambios</button>' +
      (cap ? '' : '<button type="button" class="btn btn-sm btn-outline-danger" id="aw-delete">' +
        'Borrar control guardado</button>') +
      '<span id="aw-dirty-label" class="admin-toolbar-label">' +
      (AW.draftDirty ? 'Cambios sin guardar' : 'Sin cambios pendientes') +
      '</span>' +
      '</div>' +
      '<div id="aw-save-status" class="admin-toolbar-label aw-status"></div>';

    host.innerHTML = header +
      '<div class="aw-tile-grid">' + cells.join('') + '</div>' +
      bulkFaction + bulkType + actions;
  }

  function awSelectQuadrant(qid) {
    var wm = window.LaGrietaWorldMap;
    if (!wm || !wm.parseQuadrantId(qid)) {
      alert('ID de cuadrante inválido. Ejemplo: qc5r18.');
      return false;
    }
    qid = wm.parseQuadrantId(qid).id;
    if (!wm.quadrantInPerimeter(qid)) {
      alert('Ese cuadrante está fuera del perímetro de Argenlandia.');
      return false;
    }
    if (AW.draftDirty && AW.selectedId && AW.selectedId !== qid) {
      if (!confirm('Hay cambios sin guardar en ' + AW.selectedId +
          '. ¿Descartarlos y abrir ' + qid + '?')) {
        return false;
      }
    }
    awSetDraftFor(qid);
    awRenderMapInto();
    awRenderSavedInto();
    awRenderEditorBody();
    var input = document.getElementById('aw-qid-input');
    if (input) input.value = qid;
    return true;
  }

  function awMarkDirty() {
    AW.draftDirty = true;
    var label = document.getElementById('aw-dirty-label');
    if (label) label.textContent = 'Cambios sin guardar';
  }

  function awSaveQuadrant() {
    if (!AW.selectedId) return;
    var qid = AW.selectedId;
    var status = document.getElementById('aw-save-status');
    var saveBtn = document.getElementById('aw-save');
    if (status) status.textContent = 'Guardando…';
    if (saveBtn) saveBtn.disabled = true;
    awCall('save-quadrant', {
      quadrantId: qid,
      tiles: AW.draftTiles,
      tileTypes: AW.draftTypes,
      defaultType: awResolveType(awCatalog().defaultType)
    }).then(function (result) {
      AW.draftDirty = false;
      AW.flash = result.deleted ?
        'Cuadrante ' + qid + ' sin tiles con dueño: se borró su control guardado.' :
        'Cuadrante ' + qid + ' guardado' +
        (result.worldMapSaved ? ' con su mapa base.' : '.');
      return awRefreshAll();
    }).then(function () {
      var s = document.getElementById('aw-save-status');
      if (s) s.textContent = AW.flash || '';
      var pageStatus = document.getElementById('aw-page-status');
      if (pageStatus && AW.flash) pageStatus.textContent = AW.flash;
    }).catch(function (error) {
      console.error('Error saving quadrant:', error);
      if (status) status.textContent = 'Error: ' + ((error && error.message) || error);
      if (saveBtn) saveBtn.disabled = false;
    });
  }

  function awDeleteQuadrant() {
    if (!AW.selectedId) return;
    var qid = AW.selectedId;
    if (awCapitalFor(qid)) {
      alert('Las capitales no se pueden borrar; se restablecen desde Base de datos.');
      return;
    }
    if (!confirm('¿Borrar el control guardado de ' + qid +
        '? No se borra su mapa base (worldMaps).')) {
      return;
    }
    var status = document.getElementById('aw-save-status');
    if (status) status.textContent = 'Borrando control…';
    awCall('delete-quadrant', {quadrantId: qid}).then(function () {
      AW.draftDirty = false;
      AW.flash = 'Control de ' + qid + ' borrado.';
      return awRefreshAll();
    }).then(function () {
      var s = document.getElementById('aw-save-status');
      if (s) s.textContent = AW.flash || '';
    }).catch(function (error) {
      console.error('Error deleting quadrant:', error);
      if (status) status.textContent = 'Error: ' + ((error && error.message) || error);
    });
  }

  // ------------------------------------------------------------
  //  Base de datos y mantenimiento
  // ------------------------------------------------------------
  function adLoadState() {
    AD.loading = true;
    var body = document.getElementById('ad-body');
    if (body && !AD.loaded) {
      body.innerHTML = '<div class="admin-empty">Cargando estado de la base…</div>';
    }
    var pageStatus = document.getElementById('ad-page-status');
    if (pageStatus) pageStatus.textContent = 'Leyendo Firestore y RTDB…';
    awCall('state').then(function (data) {
      AD.loaded = true;
      AD.loading = false;
      AD.state = data;
      if (pageStatus) {
        pageStatus.textContent = 'Actualizado ' +
          adminFormatDate(new Date(data.generatedAt || Date.now()));
      }
      adRenderState(data);
    }).catch(function (error) {
      AD.loading = false;
      console.error('Error inspecting database:', error);
      if (body) {
        body.innerHTML = '<div class="alert alert-danger">No se pudo inspeccionar ' +
          'la base de datos. Verificá que la Function adminWorld esté desplegada ' +
          'y que tu usuario sea admin.</div>';
      }
    });
  }

  function adKindLabel(kind) {
    if (kind === 'essential') return 'Necesaria';
    if (kind === 'ephemeral') return 'Efímera';
    if (kind === 'log') return 'Log';
    if (kind === 'optional') return 'Opcional';
    return kind || '—';
  }

  function adRenderState(data) {
    var body = document.getElementById('ad-body');
    if (!body) return;
    var collections = data.collections || [];
    var quadrants = data.quadrants || [];
    var worldMaps = data.worldMaps || [];
    var rtdb = data.rtdb || {};
    var influence = data.influence || {};
    var usersCount = 0;
    collections.forEach(function (item) {
      if (item.path === 'users' && item.count != null) usersCount = item.count;
    });
    var totalInfluence = (Number(influence.peronia) || 0) +
      (Number(influence.chetoslovakia) || 0) +
      (Number(influence.franjaDegrassa) || 0);

    var summary =
      '<div class="admin-stat-grid">' +
      adminStatCard('Usuarios', adminFormatNumber(usersCount),
        'Cuentas en users/{uid}') +
      adminStatCard('Cuadrantes guardados', adminFormatNumber(quadrants.length),
        'Documentos en quadrants/{id}') +
      adminStatCard('Mapas base', adminFormatNumber(worldMaps.length),
        'Documentos en worldMaps/{id}') +
      adminStatCard('Influencia total', adminFormatNumber(totalInfluence),
        'influence/current') +
      adminStatCard('Salas RTDB', rtdb.rooms == null ? '—' : adminFormatNumber(rtdb.rooms),
        'Códigos: ' + (rtdb.roomCodes == null ? '—' : rtdb.roomCodes) +
        ' · Mensajes: ' + (rtdb.messages == null ? '—' : rtdb.messages)) +
      adminStatCard('Reset inicial', 'Solo capitales',
        '3 cuadrantes capitalinos con 16 tiles y 0 puntos', 'is-amber') +
      '</div>';

    var rows = collections.map(function (item) {
      var kindClass = item.kind === 'ephemeral' ? 'is-ephemeral' :
        (item.kind === 'log' ? 'is-log' :
          (item.kind === 'optional' ? 'is-optional' : 'is-essential'));
      return '<tr>' +
        '<td><strong>' + escapeHtmlAdmin(item.label) + '</strong></td>' +
        '<td><code>' + escapeHtmlAdmin(item.path) + '</code></td>' +
        '<td class="aw-num">' + (item.count == null ? '—' :
          escapeHtmlAdmin(adminFormatNumber(item.count))) + '</td>' +
        '<td><span class="aw-kind ' + kindClass + '">' +
        escapeHtmlAdmin(adKindLabel(item.kind)) + '</span></td>' +
        '<td>' + escapeHtmlAdmin(item.note || '') + '</td>' +
        '</tr>';
    }).join('');
    var collectionsPanel =
      '<div class="admin-panel"><h3>Colecciones de Firestore</h3>' +
      '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
      '<thead><tr><th>Datos</th><th>Ruta</th><th class="aw-num">Docs</th>' +
      '<th>Tipo</th><th>Nota</th></tr></thead><tbody>' + rows +
      '</tbody></table></div></div>';

    var quadRows = quadrants.map(function (q) {
      return '<tr>' +
        '<td><button type="button" class="aw-link" data-aw-select="' +
        escapeHtmlAdmin(q.id) + '">' + escapeHtmlAdmin(q.id) + '</button></td>' +
        '<td>' + (q.capital ? '<span class="aw-pill is-capital">Capital ' +
          escapeHtmlAdmin(awFactionLabel(q.capital)) + '</span>' :
          (q.faction ? escapeHtmlAdmin(awFactionLabel(q.faction)) :
            (q.dominant ? escapeHtmlAdmin(awFactionLabel(q.dominant)) + ' (mixto)' :
              'Neutral'))) + '</td>' +
        '<td class="aw-num">' + q.ownedTiles + '/' + TILES + '</td>' +
        '<td class="aw-num">' + adminFormatNumber(q.points) + '</td>' +
        '<td>' + (q.legacy ? 'legacy' : (q.schema || '—')) + '</td>' +
        '<td>' + awDateHtml(q.updatedAt) + '</td>' +
        '</tr>';
    }).join('');
    var quadrantsPanel =
      '<div class="admin-panel"><h3>Cuadrantes guardados (' + quadrants.length + ')</h3>' +
      (quadrants.length ?
        '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
        '<thead><tr><th>Sector</th><th>Control</th><th class="aw-num">Tiles</th>' +
        '<th class="aw-num">Pts</th><th>Schema</th><th>Actualizado</th></tr></thead>' +
        '<tbody>' + quadRows + '</tbody></table></div>' :
        '<div class="admin-empty">No hay cuadrantes guardados. El mapa está vacío ' +
        'hasta que se cree control o se restablezcan las capitales.</div>') +
      '</div>';

    var wmRows = worldMaps.map(function (w) {
      return '<tr>' +
        '<td><button type="button" class="aw-link" data-aw-select="' +
        escapeHtmlAdmin(w.id) + '">' + escapeHtmlAdmin(w.id) + '</button></td>' +
        '<td class="aw-num">' + w.tiles + '</td>' +
        '<td class="aw-num">' + adminFormatNumber(w.objects) + '</td>' +
        '<td class="aw-num">' + adminFormatNumber(w.revision) + '</td>' +
        '<td>' + escapeHtmlAdmin(w.updatedByName || '—') + '</td>' +
        '<td>' + awDateHtml(w.updatedAt) + '</td>' +
        '</tr>';
    }).join('');
    var worldMapsPanel =
      '<div class="admin-panel"><h3>Mapas base guardados (' + worldMaps.length + ')</h3>' +
      (worldMaps.length ?
        '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
        '<thead><tr><th>Sector</th><th class="aw-num">Tiles</th>' +
        '<th class="aw-num">Objetos</th><th class="aw-num">Revisión</th>' +
        '<th>Autor</th><th>Actualizado</th></tr></thead><tbody>' + wmRows +
        '</tbody></table></div>' :
        '<div class="admin-empty">No hay mapas base publicados.</div>') +
      '</div>';

    var totalsPanel =
      '<div class="admin-panel"><h3>Influencia por tiles controlados</h3>' +
      '<div class="aw-table-wrap"><table class="table table-sm aw-table">' +
      '<thead><tr><th>Fuente</th>' +
      adminFactions().map(function (faction) {
        return '<th class="aw-num">' + escapeHtmlAdmin(faction.label) + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      '<tr><td><strong>Influencia global</strong></td>' +
      adminFactions().map(function (faction) {
        return '<td class="aw-num">' +
          adminFormatNumber(influence[faction.key] || 0) + '</td>';
      }).join('') + '</tr></tbody></table></div>' +
      '<p class="admin-note">Solo tiles de cuadrantes controlados; las capitales ' +
      'cuentan siempre 16 tiles. Líder actual: <strong>' +
      escapeHtmlAdmin(influence.leading ? awFactionLabel(influence.leading) : '—') +
      '</strong>. Actualizado: ' + awDateHtml(influence.updatedAt) + '.</p></div>';

    var flash = AD.flash ?
      '<div class="alert alert-success aw-flash">' + escapeHtmlAdmin(AD.flash) + '</div>' : '';
    AD.flash = '';

    var actionsPanel =
      '<div class="aw-actions-grid">' +
      '<div class="admin-panel aw-danger-panel">' +
      '<h3>Restablecer estado inicial</h3>' +
      '<p class="admin-note">Deja en <code>quadrants</code> únicamente los 3 ' +
      'cuadrantes capitalinos (Conurbano, Cheto Hills y Villa Esperanza), cada uno ' +
      'con sus 16 tiles de la facción capitalina y 0 puntos, y recalcula ' +
      '<code>influence/current</code>. Además sube la época del mundo ' +
      '(<code>worldMeta/current</code>): los clientes descartan su progresión ' +
      'guardada y empiezan de cero. No toca usuarios, pagos, configuración ni ' +
      'lugares canónicos; mapas base y jugadores solo si marcás la opción.</p>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="ad-include-worldmaps"> Borrar también TODOS los mapas base (worldMaps)</label>' +
      '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
      'id="ad-include-players"> Reinicio total: borrar también la progresión ' +
      'y logros de todos los jugadores (colección players)</label>' +
      '<div class="aw-actions">' +
      '<button type="button" class="btn btn-sm btn-warning" id="ad-reset">' +
      'Restablecer mapa territorial (solo capitales)</button>' +
      '</div>' +
      '<div id="ad-reset-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>' +
      '<div class="admin-panel aw-danger-panel">' +
      '<h3>Limpiar base de datos</h3>' +
      '<p class="admin-note">Borra datos legacy (<code>gameSessions</code>, ' +
      '<code>fpsProfiles</code>, <code>gameScores</code> y scores de intro), ' +
      'tokens vencidos, logs de errores, cuadrantes neutrales/legacy/huérfanos ' +
      '(no capitales), mapas base fuera del perímetro y salas RTDB terminadas o ' +
      'inactivas con sus códigos huérfanos. Conserva usuarios, pagos, cashflow, ' +
      'configuración, productos, lugares canónicos, cuadrantes con control, ' +
      'mapas base válidos y recalcula la influencia.</p>' +
      '<div class="aw-actions">' +
      '<button type="button" class="btn btn-sm btn-danger" id="ad-clean">' +
      'Limpiar base de datos</button>' +
      '</div>' +
      '<div id="ad-clean-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>' +
      '</div>';

    body.innerHTML = flash + summary + collectionsPanel +
      quadrantsPanel + worldMapsPanel + totalsPanel + actionsPanel;
  }

  function adDoReset() {
    var includeWM = !!document.getElementById('ad-include-worldmaps').checked;
    var includePlayers = !!document.getElementById('ad-include-players').checked;
    var message = '¿Restablecer el mapa territorial? Se borrarán todos los ' +
      'cuadrantes no capitalinos. Las 3 capitales quedarán definidas con 16 ' +
      'tiles y 0 puntos, se recalculará la influencia y subirá la época del ' +
      'mundo (todos los jugadores pierden su progresión guardada al reconectar).' +
      (includeWM ? ' También se borrarán TODOS los mapas base (worldMaps).' : '') +
      (includePlayers ? ' Y se BORRARÁN las partidas y logros de TODOS los ' +
        'jugadores (colección players). Esto es irreversible.' : '');
    if (!confirm(message)) return;
    var status = document.getElementById('ad-reset-status');
    var btn = document.getElementById('ad-reset');
    if (status) status.textContent = 'Restableciendo…';
    if (btn) btn.disabled = true;
    awCall('reset', {includeWorldMaps: includeWM, includePlayers: includePlayers}).then(function (result) {
      AW.draftDirty = false;
      AW.selectedId = null;
      AW.pendingSelect = null;
      AD.flash = 'Reset listo: ' + (result.deletedQuadrants || 0) +
        ' cuadrante(s) borrado(s), ' + (result.capitals || []).length +
        ' capital(es) definidas, época del mundo n.° ' + (result.epoch || '?') +
        (includeWM ? ', ' + (result.deletedWorldMaps || 0) +
          ' mapa(s) base borrado(s)' : '') +
        (includePlayers ? ', ' + (result.deletedPlayers || 0) +
          ' jugador(es) borrado(s)' : '') + '.';
      return awRefreshAll();
    }).catch(function (error) {
      console.error('Error resetting world:', error);
      if (status) status.textContent = 'Error: ' + ((error && error.message) || error);
      if (btn) btn.disabled = false;
    });
  }

  function adDoClean() {
    if (!confirm('¿Limpiar la base de datos? Se borrarán datos legacy ' +
        '(gameSessions, fpsProfiles, gameScores y scores de intro), tokens ' +
        'vencidos, logs de errores, cuadrantes neutrales/legacy/huérfanos, ' +
        'mapas base fuera del perímetro y salas RTDB terminadas o inactivas. ' +
        'No se tocan usuarios, pagos, configuración, lugares canónicos ni ' +
        'mapas válidos; la influencia se recalcula.')) {
      return;
    }
    var status = document.getElementById('ad-clean-status');
    var btn = document.getElementById('ad-clean');
    if (status) status.textContent = 'Limpiando…';
    if (btn) btn.disabled = true;
    awCall('clean').then(function (result) {
      AD.flash = 'Limpieza lista: ' +
        (result.legacySessions || 0) + ' sesión(es) legacy, ' +
        (result.legacyProfiles || 0) + ' perfil(es) legacy, ' +
        (result.legacyScores || 0) + ' score(s), ' +
        (result.legacyIntro || 0) + ' score(s) intro, ' +
        (result.sessionTokens || 0) + ' token(s), ' +
        (result.errors || 0) + ' log(s), ' +
        (result.quadrants || 0) + ' cuadrante(s), ' +
        (result.worldMaps || 0) + ' mapa(s) base, ' +
        (result.rtdbRooms || 0) + ' sala(s) RTDB y ' +
        (result.rtdbCodes || 0) + ' código(s) borrado(s)' +
        ', ' + (result.quadrantPresence || 0) + ' nodo(s) de presencia/chat de cuadrante.';
      return awRefreshAll();
    }).catch(function (error) {
      console.error('Error cleaning database:', error);
      if (status) status.textContent = 'Error: ' + ((error && error.message) || error);
      if (btn) btn.disabled = false;
    });
  }

  // ------------------------------------------------------------
  //  Eventos delegados
  // ------------------------------------------------------------
  $(document).on('click', '#load-world', function () {
    awOpenWorld();
  });

  $(document).on('click', '#aw-refresh', function () {
    awRefreshAll();
  });

  $(document).on('change', '#aw-only-saved', function () {
    AW.onlySaved = this.checked;
    awRenderMapInto();
  });

  $(document).on('click', '[data-aw-tabbtn]', function () {
    awShowTab(String($(this).attr('data-aw-tabbtn') || 'mapa'));
  });

  $(document).on('click', '#aw-place-pick', function () {
    AW.placePicking = true;
    awShowTab('mapa');
    var st = document.getElementById('aw-page-status');
    if (st) st.textContent = 'Ubicación: hacé clic en un cuadrante del mapa…';
  });

  $(document).on('input', '#aw-place-lat, #aw-place-t', function () {
    awUpdatePlacePreview();
  });

  $(document).on('click', '[data-aw-select]', function () {
    var pickQid = String($(this).attr('data-aw-select') || '').trim();
    if (AW.placePicking && pickQid) {
      AW.placePicking = false;
      awApplyPlacePick(pickQid);
      return;
    }
    var qid = pickQid;
    if (!qid) return;
    awSelectQuadrant(qid);
  });

  $(document).on('click', '#aw-open-qid', function () {
    var input = document.getElementById('aw-qid-input');
    var qid = String((input && input.value) || '').trim().toLowerCase();
    if (qid) awSelectQuadrant(qid);
  });

  $(document).on('keydown', '#aw-qid-input', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#aw-open-qid').trigger('click');
    }
  });

  $(document).on('change input', '.aw-tile-grid [data-tile-index]', function () {
    if (!AW.selectedId || !AW.draftTiles || !AW.draftTypes) return;
    var index = Number(this.getAttribute('data-tile-index'));
    var field = this.getAttribute('data-field');
    if (!isFinite(index) || index < 0 || index >= TILES) return;
    var value = this.value;
    if (field === 'owner') {
      var owner = awNormalizeFaction(value);
      if (owner) {
        AW.draftTiles[index] = {
          f: owner,
          p: AW.draftTiles[index] ? AW.draftTiles[index].p : 0
        };
      } else {
        AW.draftTiles[index] = null;
      }
    } else if (field === 'points') {
      var points = Math.max(0, Math.round(Number(value) || 0));
      if (AW.draftTiles[index]) {
        AW.draftTiles[index].p = points;
      } else if (awCapitalFor(AW.selectedId)) {
        AW.draftTiles[index] = {
          f: awCapitalFor(AW.selectedId).faction,
          p: points
        };
      }
    } else if (field === 'type') {
      AW.draftTypes[index] = awResolveType(value);
      var cell = this.closest('.aw-tile');
      var dot = cell ? cell.querySelector('.aw-tile-type-dot') : null;
      var catalog = awCatalog();
      if (dot && catalog.types[AW.draftTypes[index]]) {
        dot.style.background = awHex(catalog.types[AW.draftTypes[index]].color);
      }
    }
    awMarkDirty();
  });

  $(document).on('click', '#aw-apply-faction', function () {
    var select = document.getElementById('aw-bulk-faction');
    var owner = awNormalizeFaction(select && select.value);
    if (!owner) {
      alert('Elegí una facción para aplicar.');
      return;
    }
    if (awCapitalFor(AW.selectedId)) return;
    var wm = window.LaGrietaWorldMap;
    for (var i = 0; i < TILES; i++) {
      if (!wm.tileInPerimeter(AW.selectedId, i)) continue;
      AW.draftTiles[i] = {
        f: owner,
        p: AW.draftTiles[i] ? AW.draftTiles[i].p : 0
      };
    }
    AW.draftDirty = true;
    awRenderEditorBody();
  });

  $(document).on('click', '#aw-clear-tiles', function () {
    if (awCapitalFor(AW.selectedId)) return;
    if (!confirm('¿Dejar todos los tiles de este cuadrante en neutral? ' +
        'Al guardar se borrará el documento de control si no queda ningún dueño.')) {
      return;
    }
    for (var i = 0; i < TILES; i++) AW.draftTiles[i] = null;
    AW.draftDirty = true;
    awRenderEditorBody();
  });

  $(document).on('click', '#aw-apply-type', function () {
    var select = document.getElementById('aw-bulk-type');
    var typeId = awResolveType(select && select.value);
    for (var i = 0; i < TILES; i++) AW.draftTypes[i] = typeId;
    AW.draftDirty = true;
    awRenderEditorBody();
  });

  $(document).on('click', '#aw-reset-draft', function () {
    if (!AW.selectedId) return;
    if (AW.draftDirty &&
        !confirm('¿Descartar los cambios sin guardar de ' + AW.selectedId + '?')) {
      return;
    }
    awSetDraftFor(AW.selectedId);
    awRenderEditorBody();
  });

  $(document).on('click', '#aw-save', function () {
    awSaveQuadrant();
  });

  $(document).on('click', '#aw-delete', function () {
    awDeleteQuadrant();
  });

  $(document).on('click', '#aw-place-new', function () {
    AW.placeEditing = 'new';
    awRenderPlacesInto();
    var input = document.getElementById('aw-place-id');
    if (input) input.focus();
  });

  $(document).on('click', '[data-aw-place-edit]', function () {
    var id = String($(this).attr('data-aw-place-edit') || '').trim();
    if (!id) return;
    AW.placeEditing = id;
    awRenderPlacesInto();
  });

  $(document).on('click', '#aw-place-cancel', function () {
    AW.placeEditing = null;
    awRenderPlacesInto();
  });

  $(document).on('click', '#aw-place-save', function () {
    awSavePlaceFromForm();
  });

  $(document).on('click', '[data-aw-place-toggle]', function () {
    var id = String($(this).attr('data-aw-place-toggle') || '').trim();
    if (id) awTogglePlace(id);
  });

  $(document).on('click', '[data-aw-place-reset]', function () {
    var id = String($(this).attr('data-aw-place-reset') || '').trim();
    if (id) awResetPlace(id);
  });

  $(document).on('click', '[data-aw-place-delete]', function () {
    var id = String($(this).attr('data-aw-place-delete') || '').trim();
    if (id) awDeletePlace(id);
  });

  $(document).on('click', '#ad-reset', function () {
    adDoReset();
  });

  $(document).on('click', '#ad-clean', function () {
    adDoClean();
  });

  window.LaGrietaAdminWorld = {
    open: awOpenWorld,
    refresh: awRefreshAll
  };
})();

// 36-lore.js — B · Lore bases (ultra-mock)
// Archivo in-FPS: nodos se desbloquean al leer carteles in-world (capitales).
(function (global) {
  'use strict';

  var LS_KEY = 'lagrieta-lore-read';
  var readFlags = Object.create(null);
  var panelEl = null;
  var modalFromPause = false;
  var modalFromLoreBig = false;
  var loreModalOpen = false;
  var bigEl = null;
  var bigBody = null;
  var bigOpen = false;
  var returnPauseAfterBig = false;

  // Tres bienvenidas de capital — ids estables.
  var ENTRIES = {
    'capital-welcome-peronia': {
      id: 'capital-welcome-peronia',
      factionKey: 'peronia',
      title: 'Bienvenida · Conurbano Profundo',
      ico: '🔴',
      sub: 'Capital Peronia',
      unlockHint: 'Leé el cartel de bienvenida en Conurbano Profundo (capital Peronia).',
      face: ['Bienvenidos al Conurbano', 'Capital de Peronia', 'E — leer aviso'],
      body: [
        'Bienvenidos a Conurbano Profundo, corazón de Peronia.',
        'Acá el pueblo manda… o eso dice el cartel.',
        'Defendé el ancla, mirá el mapa, y no te creas toda la propaganda.',
        'Esta lectura queda en Lore (ESC → Argenlandia) para volver a leerla.'
      ]
    },
    'capital-welcome-chetoslovakia': {
      id: 'capital-welcome-chetoslovakia',
      factionKey: 'chetoslovakia',
      title: 'Bienvenida · Cheto Hills',
      ico: '🔵',
      sub: 'Capital Chetoslovaquia',
      unlockHint: 'Leé el cartel de bienvenida en Cheto Hills (capital Chetoslovaquia).',
      face: ['Bienvenidos a Cheto Hills', 'Capital Chetoslovaquia', 'E — leer aviso'],
      body: [
        'Bienvenidos a Cheto Hills, capital de Chetoslovaquia.',
        'El pasto es más verde si lo mirás desde el country.',
        'Acá se discute el país con el aire acondicionado prendido.',
        'Esta lectura queda en Lore (ESC → Argenlandia) para volver a leerla.'
      ]
    },
    'capital-welcome-franjaDegrassa': {
      id: 'capital-welcome-franjaDegrassa',
      factionKey: 'franjaDegrassa',
      title: 'Bienvenida · Villa Esperanza',
      ico: '🟡',
      sub: 'Capital Franja Degrassa',
      unlockHint: 'Leé el cartel de bienvenida en Villa Esperanza (capital Franja).',
      face: ['Bienvenidos a Villa Esperanza', 'Capital Franja Degrassa', 'E — leer aviso'],
      body: [
        'Bienvenidos a Villa Esperanza, capital de la Franja Degrassa.',
        'Ni con unos ni con otros: la grieta también se camina por el medio.',
        'Si llegaste caminando, ya entendés algo del país.',
        'Esta lectura queda en Lore (ESC → Argenlandia) para volver a leerla.'
      ]
    },
    'capital-leader-peronia': {
      id: 'capital-leader-peronia',
      factionKey: 'peronia',
      portraitId: 'peronia',
      title: 'Perron · Líder de Peronia',
      ico: '🐕',
      sub: 'Poster en Conurbano Profundo',
      unlockHint: 'Leé el poster de Perron en la capital Peronia (Conurbano Profundo).',
      face: ['Perron', 'Líder de Peronia', 'E — mirar'],
      body: [
        'Perron te mira desde la pared.',
        'Orejas de perro, hocico de líder: vivo, muerto u holograma, acá al que salva se lo sigue.',
        'El pueblo pega el poster donde hace falta; el mito hace el resto.'
      ]
    },
    'capital-leader-chetoslovakia': {
      id: 'capital-leader-chetoslovakia',
      factionKey: 'chetoslovakia',
      portraitId: 'chetoslovakia',
      title: 'BigotIA · Líder de Chetoslovaquia',
      ico: '🤖',
      sub: 'Poster en Cheto Hills',
      unlockHint: 'Leé el poster de BigotIA en la capital Chetoslovaquia (Cheto Hills).',
      face: ['BigotIA', 'Orden del Litoral', 'E — mirar'],
      body: [
        'BigotIA te observa.',
        'Un ojo de carne, otro de orden: el minimalismo puede ser belleza, o violencia limpia.',
        'En Cheto Hills el silencio también es propaganda.'
      ]
    },
    'capital-leader-franjaDegrassa': {
      id: 'capital-leader-franjaDegrassa',
      factionKey: 'franjaDegrassa',
      portraitId: 'franjaDegrassa',
      title: 'Doña María · Líder de la Franja',
      ico: '👵',
      sub: 'Poster en Villa Esperanza',
      unlockHint: 'Leé el poster de Doña María en la capital Franja (Villa Esperanza).',
      face: ['Doña María', 'Matrona del barrio', 'E — mirar'],
      body: [
        'Doña María te mira desde la pared.',
        'Media curandera, media matrona: con dos gritos te organiza el barrio.',
        'En Villa Esperanza el poder no usa uniforme: usa delantal.'
      ]
    },
    'capital-tramites-peronia': {
      id: 'capital-tramites-peronia',
      factionKey: 'peronia',
      title: 'Trámites · Reclamar un tile',
      ico: '📋',
      sub: 'Cartel en Conurbano Profundo',
      unlockHint: 'Leé el cartel de trámites en la cabina de informes (Conurbano).',
      face: ['TRÁMITES', 'Reclamar tile', 'E — leer'],
      body: [
        'Para reclamar un tile —sea neutral o enemigo— necesitás el expediente territorial vigente.',
        'Entrá a la oficina municipal de Conurbano Profundo. Ventanilla 1: tocá la campanilla y esperá que el empleado te atienda (según su humor, insistí).',
        'Con el expediente en la mochila, andá al cuadrante y reclamá desde el marcador del tile en el piso.',
        'Sin expediente no hay reclamo. La plata del trámite se paga en la moneda local de la capital.'
      ]
    },
    'capital-tramites-chetoslovakia': {
      id: 'capital-tramites-chetoslovakia',
      factionKey: 'chetoslovakia',
      title: 'Trámites · Reclamar un tile',
      ico: '📋',
      sub: 'Cartel en Cheto Hills',
      unlockHint: 'Leé el cartel de trámites en la cabina de informes (Cheto Hills).',
      face: ['TRÁMITES', 'Reclamar tile', 'E — leer'],
      body: [
        'Para reclamar un tile —sea neutral o enemigo— necesitás el expediente territorial vigente.',
        'Entrá a la oficina municipal de Cheto Hills. Ventanilla 1: tocá la campanilla y esperá que el empleado te atienda (según su humor, insistí).',
        'Con el expediente en la mochila, andá al cuadrante y reclamá desde el marcador del tile en el piso.',
        'Sin expediente no hay reclamo. La plata del trámite se paga en Chetodólares.'
      ]
    },
    'capital-tramites-franjaDegrassa': {
      id: 'capital-tramites-franjaDegrassa',
      factionKey: 'franjaDegrassa',
      title: 'Trámites · Reclamar un tile',
      ico: '📋',
      sub: 'Cartel en Villa Esperanza',
      unlockHint: 'Leé el cartel de trámites en la cabina de informes (Villa Esperanza).',
      face: ['TRÁMITES', 'Reclamar tile', 'E — leer'],
      body: [
        'Para reclamar un tile —sea neutral o enemigo— necesitás el expediente territorial vigente.',
        'Entrá a la oficina municipal de Villa Esperanza. Ventanilla 1: tocá la campanilla y esperá que el empleado te atienda (según su humor, insistí).',
        'Con el expediente en la mochila, andá al cuadrante y reclamá desde el marcador del tile en el piso.',
        'Sin expediente no hay reclamo. La plata del trámite se paga en Grassos.'
      ]
    }
  };

  var ENTRY_ORDER = [
    'capital-welcome-peronia',
    'capital-leader-peronia',
    'capital-tramites-peronia',
    'capital-welcome-franjaDegrassa',
    'capital-leader-franjaDegrassa',
    'capital-tramites-franjaDegrassa',
    'capital-welcome-chetoslovakia',
    'capital-leader-chetoslovakia',
    'capital-tramites-chetoslovakia'
  ];

  // Placeholders bloqueados (dilución futura).
  var LOCKED_TEASE = [
    { id: 'tease-grieta', title: 'Qué es la Grieta', ico: '📜', sub: 'Próximamente', unlockHint: 'Se abre con más lecturas / misiones.' },
    { id: 'tease-biblia', title: 'Fragmento de la Biblia', ico: '📖', sub: 'Próximamente', unlockHint: 'Se abre explorando Argenlandia.' }
  ];

  function loadFlags() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        Object.keys(obj).forEach(function (k) {
          if (obj[k]) readFlags[k] = true;
        });
      }
    } catch (e) {}
  }

  function saveFlags() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(readFlags));
    } catch (e) {}
  }

  function isRead(id) {
    return !!readFlags[id];
  }

  // Fusión desde la copia cloud (jugador): lo leído es monótono, nunca se
  // pierde una lectura por venir de otro dispositivo.
  function importFlags(incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    var changed = false;
    Object.keys(incoming).forEach(function (k) {
      if (incoming[k] && !readFlags[k]) {
        readFlags[k] = true;
        changed = true;
      }
    });
    if (changed) {
      saveFlags();
      try { refreshPanel(); } catch (e) {}
    }
  }

  function markRead(id) {
    if (!id || !ENTRIES[id]) return false;
    if (readFlags[id]) return false;
    readFlags[id] = true;
    saveFlags();
    try {
      if (typeof showMessage === 'function') {
        showMessage('Lore desbloqueado: ' + (ENTRIES[id].title || id));
      }
    } catch (e) {}
    try { refreshPanel(); } catch (e2) {}
    return true;
  }

  function entryForFaction(factionKey) {
    if (!factionKey) return null;
    var id = 'capital-welcome-' + factionKey;
    return ENTRIES[id] || null;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openText(title, lines, opts) {
    opts = opts || {};
    // PR1: ficha Lore → LaGrietaDialog Lectura (ya no escribe #totemModal).
    if (typeof LaGrietaDialog === 'undefined' || !LaGrietaDialog.openLectura) {
      try { console.warn('[lore] LaGrietaDialog.openLectura missing'); } catch (e) {}
      return;
    }
    modalFromPause = !!opts.fromPause;
    modalFromLoreBig = !!opts.fromLoreBig || (!!bigOpen && !opts.fromPause);

    var returnTo = null;
    if (modalFromLoreBig) returnTo = 'loreBig';
    else if (modalFromPause) returnTo = 'pauseArgenlandia';

    loreModalOpen = true;
    try { global.openModal = 'lore'; } catch (e) {}

    LaGrietaDialog.openLectura({
      title: title || '📜 Lore',
      lines: lines || [],
      force: true,
      ownedByLore: true,
      returnTo: returnTo,
      portraitId: opts.portraitId || null,
      onClose: function () {
        loreModalOpen = false;
        modalFromLoreBig = false;
        modalFromPause = false;
        try {
          if (global.openModal === 'lore') global.openModal = null;
        } catch (e2) {}
      }
    });
  }

  function closeText() {
    if (!loreModalOpen) {
      // Dialog pudo quedar abierto como Lectura de lore sin flag (edge).
      try {
        if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen() &&
            LaGrietaDialog.isOwnedByLore && LaGrietaDialog.isOwnedByLore()) {
          LaGrietaDialog.close();
        }
      } catch (e) {}
      return;
    }
    // Delegar cierre + returnTo al Dialog (no tocar #totemModal).
    try {
      if (typeof LaGrietaDialog !== 'undefined' && LaGrietaDialog.isOpen && LaGrietaDialog.isOpen()) {
        LaGrietaDialog.close();
        return;
      }
    } catch (e) {}
    loreModalOpen = false;
    modalFromLoreBig = false;
    modalFromPause = false;
    try {
      if (global.openModal === 'lore') global.openModal = null;
    } catch (e2) {}
  }

  function openEntry(id, opts) {
    var e = ENTRIES[id];
    if (!e) return;
    if (typeof opts === 'boolean') opts = { fromPause: opts };
    opts = opts || {};
    if (bigOpen) opts.fromLoreBig = true;
    if (!isRead(id)) {
      openText('🔒 ' + e.title, [
        'Todavía no leíste esto en el mundo.',
        e.unlockHint || 'Se abre con una lectura in-world.'
      ], opts);
      return;
    }
    if (e.portraitId) opts.portraitId = e.portraitId;
    openText('📜 ' + e.title, e.body, opts);
  }

  function notifyCartelOpened(ref) {
    if (!ref || !ref.loreId) return;
    markRead(ref.loreId);
  }

  function buildPanel() {
    var wrap = document.createElement('div');
    wrap.className = 'rg-lore-panel';
    wrap.innerHTML =
      '<div class="rg-hint" style="margin-bottom:8px">Archivo de lo que ya leíste en el mundo. Candado = todavía no.</div>' +
      '<div class="rg-lore-grid"></div>';
    var grid = wrap.querySelector('.rg-lore-grid');
    ENTRY_ORDER.forEach(function (id) {
      grid.appendChild(makeNode(ENTRIES[id], true));
    });
    LOCKED_TEASE.forEach(function (t) {
      grid.appendChild(makeNode(t, false));
    });
    return wrap;
  }

  function makeNode(entry, isReal) {
    var unlocked = isReal && isRead(entry.id);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tech-node ' + (unlocked ? 'done' : 'locked');
    btn.dataset.loreId = entry.id || '';
    btn.innerHTML =
      '<span class="tech-ico">' + esc(entry.ico || '📜') + '</span>' +
      '<span class="tech-body"><span class="tech-name">' + esc(entry.title) + '</span>' +
      '<span class="tech-sub">' + esc(unlocked ? (entry.sub || 'Leído') : (entry.unlockHint || entry.sub || 'Bloqueado')) +
      '</span></span>' +
      '<span class="tech-mark">' + (unlocked ? '✓' : '🔒') + '</span>';
    btn.addEventListener('click', function () {
      if (!isReal) {
        openText('🔒 ' + entry.title, [
          entry.unlockHint || 'Todavía no disponible.',
          'Las bases del Lore se llenan leyendo el mundo.'
        ], { fromLoreBig: true });
        return;
      }
      openEntry(entry.id, { fromLoreBig: true });
    });
    return btn;
  }

  function refreshPanel() {
    if (!panelEl || !panelEl.parentNode) return;
    var parent = panelEl.parentNode;
    var next = buildPanel();
    parent.replaceChild(next, panelEl);
    panelEl = next;
  }

  function mountInto(container) {
    if (!container) return null;
    container.innerHTML = '';
    panelEl = buildPanel();
    container.appendChild(panelEl);
    return panelEl;
  }

  function ensureBigDom() {
    if (bigEl) return bigEl;
    bigEl = document.createElement('div');
    bigEl.id = 'lagrietaLoreBig';
    bigEl.className = 'lg-lore-big';
    bigEl.style.display = 'none';
    bigEl.innerHTML =
      '<div class="lg-lore-big-panel">' +
        '<header class="lg-lore-big-head">' +
          '<h2 class="lg-lore-big-title">LORE · ARGENLANDIA</h2>' +
          '<button type="button" class="rg-btn rg-btn-small" data-lore-close>Cerrar (ESC)</button>' +
        '</header>' +
        '<div class="lg-lore-big-body" data-lore-body></div>' +
        '<footer class="lg-lore-big-foot">Archivo de lecturas in-world · candado = todavía no leído</footer>' +
      '</div>';
    document.body.appendChild(bigEl);
    bigBody = bigEl.querySelector('[data-lore-body]');
    bigEl.querySelector('[data-lore-close]').addEventListener('click', function () {
      closeBig();
    });
    bigEl.addEventListener('click', function (e) {
      if (e.target === bigEl) closeBig();
    });
    return bigEl;
  }

  function openBig() {
    ensureBigDom();
    mountInto(bigBody);
    bigOpen = true;
    bigEl.style.display = 'flex';
    try {
      if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.isBigOpen && LaGrietaMapView.isBigOpen()) {
        LaGrietaMapView.closeBig();
      }
    } catch (e) {}
    try {
      var pauseShown = typeof pauseMenu !== 'undefined' && pauseMenu &&
        pauseMenu.style.display !== 'none' && pauseMenu.style.display !== '';
      if (pauseShown) {
        returnPauseAfterBig = true;
        pauseMenu.style.display = 'none';
        isGamePaused = true;
        try { document.exitPointerLock(); } catch (e2) {}
      } else {
        returnPauseAfterBig = false;
        if (typeof beginModalPause === 'function') beginModalPause();
        else {
          isGamePaused = true;
          try { document.exitPointerLock(); } catch (e3) {}
        }
      }
    } catch (e) {
      returnPauseAfterBig = false;
      isGamePaused = true;
    }
  }

  function closeBig() {
    if (!bigOpen) return;
    if (loreModalOpen) closeText();
    bigOpen = false;
    if (bigEl) bigEl.style.display = 'none';
    if (returnPauseAfterBig) {
      returnPauseAfterBig = false;
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
        if (typeof showPauseTab === 'function') showPauseTab('argenlandia');
      } catch (e) {}
      return;
    }
    if (typeof endModalPause === 'function') endModalPause();
    else {
      isGamePaused = false;
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
    }
  }

  function toggleBig() {
    if (bigOpen) closeBig();
    else openBig();
  }

  function isBigOpen() {
    return !!bigOpen;
  }

  function mountActions(container) {
    if (!container) return null;
    container.innerHTML = '';
    var row = document.createElement('div');
    row.className = 'rg-argen-actions';

    function addKey(label, opts) {
      opts = opts || {};
      var slot = document.createElement('div');
      slot.className = 'rg-argen-action';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rg-btn rg-btn-primary' + (opts.locked ? ' is-locked' : '');
      btn.id = opts.id || '';
      btn.textContent = label;
      if (opts.locked) {
        btn.disabled = true;
        btn.title = opts.title || 'Próximamente';
      }
      if (opts.onClick) btn.addEventListener('click', opts.onClick);
      slot.appendChild(btn);
      row.appendChild(slot);
      return btn;
    }

    addKey('Mapa (M)', {
      id: 'pauseMapBtn',
      onClick: function () {
        try {
          if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleBig) {
            LaGrietaMapView.toggleBig();
          }
        } catch (e) {}
      }
    });
    addKey('Lore', {
      id: 'pauseLoreBtn',
      onClick: function () { openBig(); }
    });
    addKey('Perfil', {
      id: 'pauseProfileBtn',
      locked: true,
      title: 'Tu huella en La Grieta — próximamente'
    });

    container.appendChild(row);
    var hint = document.createElement('div');
    hint.className = 'rg-hint';
    hint.style.marginTop = '8px';
    hint.textContent = 'Mapa · Lore · Perfil — puertas del país (ESC → Argenlandia)';
    container.appendChild(hint);
    return { row: row };
  }

  function resolveCapitalFactionKey(opts) {
    opts = opts || {};
    var caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
    if (!caps) return null;
    var qid = opts.quadrantId || null;
    var placeId = opts.placeId || null;
    var key = null;
    Object.keys(caps).forEach(function (k) {
      if (key) return;
      var c = caps[k];
      if (qid && c.quadrant === qid) key = k;
      else if (placeId && c.place === placeId) key = k;
    });
    return key;
  }

  function leaderEntryForFaction(factionKey) {
    if (!factionKey) return null;
    return ENTRIES['capital-leader-' + factionKey] || null;
  }

  function tramitesEntryForFaction(factionKey) {
    if (!factionKey) return null;
    return ENTRIES['capital-tramites-' + factionKey] || null;
  }

  // Capital welcome cartel for current quadrant (34-host).
  function placeCapitalWelcomeCartel(opts) {
    opts = opts || {};
    if (typeof placeCartel !== 'function') return null;
    var key = resolveCapitalFactionKey(opts);
    if (!key) return null;
    var entry = entryForFaction(key);
    if (!entry) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    // Cara = bienvenida; detail = lore + (opcional) ficha de sector mergeada.
    var detail = (entry.body || []).slice();
    if (Array.isArray(opts.extraDetail) && opts.extraDetail.length) {
      detail.push('');
      detail.push('— Sector —');
      opts.extraDetail.forEach(function (line) {
        if (line != null && String(line) !== '') detail.push(String(line));
      });
    }
    var ref = placeCartel(entry.face, {
      x: x,
      z: z,
      rotY: rotY,
      style: 'poste',
      detail: detail
    });
    if (ref) {
      ref.loreId = entry.id;
      ref.loreTitle = entry.title;
    }
    return ref;
  }

  // Poster del líder carismático (retrato pixel + lore).
  function placeCapitalLeaderPoster(opts) {
    opts = opts || {};
    if (typeof placeCartel !== 'function') return null;
    var key = resolveCapitalFactionKey(opts);
    if (!key) return null;
    var entry = leaderEntryForFaction(key);
    if (!entry) return null;
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    var ref = placeCartel(entry.face || [entry.title], {
      x: x,
      z: z,
      rotY: rotY,
      style: 'poste',
      portraitId: entry.portraitId || key,
      detail: (entry.body || []).slice(),
      width: 1.15,
      height: 1.72
    });
    if (ref) {
      ref.loreId = entry.id;
      ref.loreTitle = entry.title;
      ref.portraitId = entry.portraitId || key;
    }
    return ref;
  }

  loadFlags();

  // Escape lo resuelve closeTopModal / 11-controls; no capturar E acá
  // (competía con interact y dejaba el pause a medias).

  global.LaGrietaLore = {
    ENTRIES: ENTRIES,
    ENTRY_ORDER: ENTRY_ORDER,
    isRead: isRead,
    markRead: markRead,
    openEntry: openEntry,
    openText: openText,
    closeText: closeText,
    openBig: openBig,
    closeBig: closeBig,
    toggleBig: toggleBig,
    isBigOpen: isBigOpen,
    isModalOpen: function () { return !!loreModalOpen; },
    notifyCartelOpened: notifyCartelOpened,
    mountInto: mountInto,
    mountActions: mountActions,
    refreshPanel: refreshPanel,
    placeCapitalWelcomeCartel: placeCapitalWelcomeCartel,
    placeCapitalLeaderPoster: placeCapitalLeaderPoster,
    entryForFaction: entryForFaction,
    importFlags: importFlags,
    leaderEntryForFaction: leaderEntryForFaction,
    tramitesEntryForFaction: tramitesEntryForFaction
  };
})(window);

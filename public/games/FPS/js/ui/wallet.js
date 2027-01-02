// 37-wallet.js — E · Billetera (bases 1 vía: sitio → FPS)
(function (global) {
  'use strict';

  var walletOpen = false;
  var dniOpen = false;
  var profileCache = null;
  var profileLoading = false;
  var returnPause = false;

  function $(id) { return document.getElementById(id); }

  function dash(v) {
    if (v == null || v === '') return '—';
    return String(v);
  }

  function shortUid(uid) {
    if (!uid) return '—';
    var s = String(uid);
    if (s.length <= 10) return s;
    return s.slice(0, 6) + '…' + s.slice(-4);
  }

  function factionLabel(key) {
    try {
      var F = global.LaGrietaFactions;
      if (F && F.byKey) {
        var f = F.byKey(key);
        if (f && f.label) return f.label;
      }
      if (F && F.FACTIONS && F.FACTIONS[key]) return F.FACTIONS[key].label || key;
    } catch (e) {}
    return key || '—';
  }

  function emptyProfile() {
    return {
      uid: null,
      email: null,
      displayName: null,
      photoURL: null,
      name: null,
      nickname: null,
      dni: null,
      birthdate: null,
      phone: null,
      city: null,
      state: null,
      country: null,
      alignment: null,
      source: 'none'
    };
  }

  function fetchProfileReadOnly() {
    profileLoading = true;
    var base = emptyProfile();
    var user = null;
    try {
      if (global.firebase && firebase.auth) user = firebase.auth().currentUser;
    } catch (e) { user = null; }

    if (user) {
      base.uid = user.uid || null;
      base.email = user.email || null;
      base.displayName = user.displayName || null;
      base.photoURL = user.photoURL || null;
      base.source = 'auth';
    }

    // Dev auth / sin firestore
    var isDev = !!(user && String(user.uid || '').indexOf('dev-local-') === 0);
    if (!user || isDev || !global.firebase || !firebase.firestore) {
      if (isDev) {
        base.name = base.displayName || 'Tester Local';
        base.nickname = 'dev';
        base.source = 'devAuth';
        try {
          var params = new URLSearchParams(global.location.search);
          var df = params.get('devFaction');
          if (df) base.alignment = df;
        } catch (e) {}
      }
      profileCache = base;
      profileLoading = false;
      return Promise.resolve(base);
    }

    return firebase.firestore().collection('users').doc(user.uid).get()
      .then(function (doc) {
        if (doc && doc.exists) {
          var d = doc.data() || {};
          base.name = d.name != null ? d.name : base.name;
          base.nickname = d.nickname != null ? d.nickname : base.nickname;
          base.dni = d.dni != null ? d.dni : null;
          base.birthdate = d.birthdate != null ? d.birthdate : null;
          base.phone = d.phone != null ? d.phone : (user.phoneNumber || null);
          base.city = d.city != null ? d.city : null;
          base.state = d.state != null ? d.state : null;
          base.country = d.country != null ? d.country : null;
          base.email = d.email != null ? d.email : base.email;
          base.alignment = d.alignment != null ? d.alignment : base.alignment;
          if (d.photoURL) base.photoURL = d.photoURL;
          base.source = 'firestore';
        }
        profileCache = base;
        profileLoading = false;
        return base;
      })
      .catch(function () {
        profileCache = base;
        profileLoading = false;
        return base;
      });
  }

  function refreshProfile() {
    return fetchProfileReadOnly().then(function (p) {
      if (dniOpen) renderDni(p);
      if (walletOpen) {
        renderDocCells();
        var panelR = $('walletPlacesPanel');
        if (panelR && panelR.style.display !== 'none') {
          renderPlacesList();
        }
      }
      return p;
    });
  }

  function showView(which) {
    var home = $('walletHome');
    var dni = $('walletDni');
    if (home) home.classList.toggle('is-on', which === 'home');
    if (dni) dni.classList.toggle('is-on', which === 'dni');
    var title = $('walletTitle');
    if (title) title.textContent = which === 'dni' ? '🪪 DNI' : '💼 Billetera';
    var back = $('walletBackBtn');
    if (back) back.style.display = which === 'dni' ? '' : 'none';
  }

  function renderDni(p) {
    p = p || profileCache || emptyProfile();
    var photo = $('dniPhoto');
    if (photo) {
      if (p.photoURL) {
        photo.innerHTML = '<img alt="foto" src="' + String(p.photoURL).replace(/"/g, '') + '">';
      } else {
        photo.innerHTML = '<div class="ph">Sin foto<br>carnet</div>';
      }
    }
    var set = function (id, val) {
      var el = $(id);
      if (el) el.textContent = dash(val);
    };
    var displayName = p.name || p.displayName || p.nickname || 'Sin nombre';
    set('dniName', displayName);
    set('dniNick', p.nickname);
    set('dniNumber', p.dni);
    set('dniBirth', p.birthdate);
    set('dniPlace', [p.city, p.state, p.country].filter(Boolean).join(', ') || null);
    set('dniEmail', p.email);
    set('dniUid', shortUid(p.uid));
    var fac = $('dniFaction');
    if (fac) {
      if (p.alignment) {
        fac.style.display = '';
        fac.textContent = factionLabel(p.alignment);
      } else {
        fac.style.display = 'none';
      }
    }
    var src = $('dniSource');
    if (src) {
      src.textContent = p.source === 'firestore'
        ? 'Datos del sitio · solo lectura (1 vía)'
        : (p.source === 'devAuth'
          ? 'Sesión local (?devAuth=1) · placeholders'
          : 'Sin perfil completo · placeholders');
    }
  }

  function openDni() {
    dniOpen = true;
    showView('dni');
    renderDni(profileCache);
    refreshProfile();
  }

  function closeDni() {
    if (!dniOpen) return;
    dniOpen = false;
    showView('home');
  }

  // Documentos de burocracia (2026-12-25): pasaporte/crédito/mapa papel se
  // emiten en la ventanilla de la capital y viven en el perfil de la mochila.
  function walletInv() {
    try {
      if (typeof getPlayerInv === 'function') return getPlayerInv();
    } catch (e) {}
    return null;
  }

  var WALLET_CURRENCIES = [
    { key: 'peronia', glyph: '\u20B1', name: 'Peronios' },
    { key: 'chetoslovakia', glyph: 'C$', name: 'Chetodólares' },
    { key: 'franjaDegrassa', glyph: 'G$', name: 'Grassos' }
  ];
  var PLACE_EFFECTS = {
    lujania: 'Santuario de tu capital: aura sobre anclas (radio, cura y \u2212daño según tus tiles acá).',
    pandora: 'Predomina tu facción: vende más caro y compra más barato en mercados regionales.',
    figuritas: 'Tus obreros cosechan hasta \u00D7(1+T/16) más lejos en tu cuadrante.',
    gato: 'FX: la moneda predominante del sector cotiza con bonus al cambiar.',
    monte: 'Gremios: con predominio acá, tu pasaporte habilita trámites en municipios ajenos.',
    bombobanda: 'Deporte y pasión: la tribuna gremial del fútbol argentino.',
    capitolio: 'Poder político: influencia del sector para tu facción.',
    jubilado: 'Memoria de barrio: influencia del sector para tu facción.',
    libertino: 'Sin peaje: reclamá tiles de la cueva para tu facción.',
    'base-argentek': 'Acceso duro: sobrecargo + pasaporte, mapa papel y línea de crédito.',
    esperanza: 'Tu capital: municipalidad, mercado, teletransporte y santuario.',
    conurbano: 'Tu capital: municipalidad, mercado, teletransporte y santuario.',
    chetohills: 'Tu capital: municipalidad, mercado, teletransporte y santuario.'
  };

  function ownFactionKey() {
    try {
      var invO = walletInv();
      if (invO && invO.docs && invO.docs.pasaporte &&
          invO.docs.pasaporte.faction) return invO.docs.pasaporte.faction;
    } catch (eOwn0) {}
    var p = profileCache;
    return (p && p.alignment) || null;
  }

  function togglePlacesPanel() {
    var panel = $('walletPlacesPanel');
    if (!panel) return;
    var invT = walletInv();
    var hasMapa = false;
    try {
      hasMapa = !!(invT && invT.hasMapaPapel && invT.hasMapaPapel());
    } catch (eMapaT) {}
    if (!hasMapa) {
      showDocStatus('mapaPapel');
      return;
    }
    if (panel.style.display === 'none' || !panel.style.display) {
      renderPlacesList();
      panel.style.display = '';
    } else {
      panel.style.display = 'none';
    }
  }

  function renderPlacesList() {
    var host = $('walletPlaces');
    if (!host) return;
    var wm = null;
    try { wm = global.LaGrietaWorldMap; } catch (eWm) {}
    if (!wm || !wm.clonePlaces) {
      host.innerHTML = '<div class="rg-wallet-tip">Lugares no disponibles.</div>';
      return;
    }
    var own = ownFactionKey();
    var cached = null;
    try {
      cached = global.__lagrietaPlaceTiles || null;
    } catch (eCache) {}
    var fst = null;
    try {
      if (typeof LaGrietaTramites !== 'undefined' &&
          LaGrietaTramites.foreignTramites) {
        fst = LaGrietaTramites.foreignTramites();
      }
    } catch (eFst2) {}
    host.innerHTML = wm.clonePlaces().map(function (pl) {
      var tilesTxt = '';
      if (own && cached && cached[pl.id] &&
          cached[pl.id][own] != null) {
        tilesTxt = ' · ' + cached[pl.id][own] + ' tiles tuyos';
      } else if (pl.id === 'monte' && fst && fst.playerFaction === own) {
        tilesTxt = ' · ' + (fst.monteTiles || 0) + ' tiles tuyos';
      }
      var group = pl.powerGroup
        ? (' · ' + pl.powerGroup.label) : '';
      var effect = PLACE_EFFECTS[pl.id] ||
        'Reclamá tiles para tu facción e influencia en el sector.';
      return '<div class="rg-wallet-place">' +
        '<div class="rg-wallet-place-head"><span class="wc-ico">' +
        escapeHtmlPlace(pl.icon || '') + '</span><strong>' +
        escapeHtmlPlace(pl.name || pl.id) + '</strong>' +
        '<span class="rg-wallet-place-group">' + escapeHtmlPlace(group) +
        tilesTxt + '</span></div>' +
        '<div class="rg-wallet-place-desc">' +
        escapeHtmlPlace(pl.desc || '') + '</div>' +
        '<div class="rg-wallet-place-fx">' + escapeHtmlPlace(effect) +
        '</div></div>';
    }).join('');
  }

  function escapeHtmlPlace(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderDocCells() {
    function setSub(cell, txt, locked) {
      var btn = document.querySelector('[data-wallet-cell="' + cell + '"]');
      if (!btn) return;
      var sub = btn.querySelector('.wc-sub');
      if (sub) sub.textContent = txt;
      btn.classList.toggle('is-locked', !!locked);
    }
    var inv = walletInv();
    if (!inv || typeof inv.getDocs !== 'function') {
      setSub('pasaporte', 'Ventanilla · requisito teletransporte', false);
      setSub('credito', 'Ventanilla · cubre faltantes', false);
      setSub('mapa', 'Papel · requisito teletransporte', false);
      return;
    }
    var docs = inv.getDocs();
    var fstNow = null;
    try {
      if (typeof LaGrietaTramites !== 'undefined' &&
          LaGrietaTramites.foreignTramites) {
        fstNow = LaGrietaTramites.foreignTramites();
      }
    } catch (eFstNow) {}
    try {
      if (typeof LaGrietaTramites !== 'undefined' &&
          LaGrietaTramites.refreshForeignTramites) {
        var fstSeen2 = fstNow;
        LaGrietaTramites.refreshForeignTramites().then(function (fresh) {
          if (fresh && fresh !== fstSeen2) renderDocCells();
        }).catch(function () {});
      }
    } catch (eFstKick2) {}
    setSub('pasaporte',
      docs.pasaporte
        ? ('Emitido · ' + factionLabel(docs.pasaporte.faction) + ' · ' +
            (fstNow && fstNow.ok
              ? 'trámites ajenos: habilitados'
              : 'trámites ajenos: sin Monte'))
        : 'Sin emitir · ventanilla',
      !docs.pasaporte);
    var cr = inv.getCredito ? inv.getCredito() : null;
    var curParts = WALLET_CURRENCIES.map(function (c) {
      var amtC = 0;
      try {
        amtC = inv.getCurrency
          ? Math.max(0, Math.floor(Number(inv.getCurrency(c.key)) || 0)) : 0;
      } catch (eAmtC) { amtC = 0; }
      return c.glyph + amtC;
    });
    setSub('credito',
      curParts.join(' · ') +
        (cr ? (' · cuenta: a favor ' + cr.balance + ' · deuda ' + cr.debt)
          : ' · sin crédito'),
      !cr);
    setSub('mapa',
      docs.mapaPapel ? 'Emitido · tocar para ver lugares' : 'Sin emitir · ventanilla',
      !docs.mapaPapel);
  }

  function showDocStatus(kind) {
    var inv = walletInv();
    var msg;
    if (!inv || typeof inv.getDocs !== 'function') {
      msg = 'Documentos: tramitalos en la ventanilla de tu capital.';
    } else if (kind === 'pasaporte') {
      var p = inv.getDocs().pasaporte;
      var fstMsg = null;
      try {
        if (typeof LaGrietaTramites !== 'undefined' &&
            LaGrietaTramites.foreignTramites) {
          fstMsg = LaGrietaTramites.foreignTramites();
        }
      } catch (eFstMsg) {}
      msg = p ? ('Pasaporte emitido (' + factionLabel(p.faction) +
          '). Sirve para el teletransportador.' +
          (fstMsg && fstMsg.ok
            ? ' Con predominio en el Monte Libertador también ' +
              'podés tramitar en municipios ajenos.'
            : ' Para tramitar en municipios ajenos necesitás ' +
              'predominio en el Monte Libertador.'))
        : 'Sin pasaporte. Emitilo en la ventanilla de tu municipalidad.';
    } else if (kind === 'credito') {
      var c = inv.getCredito();
      msg = c ? ('Crédito activo: límite ' + c.limit + ', deuda ' + c.debt + ', saldo a favor ' + c.balance + '. Depositá en la ventanilla 3 de tu municipalidad: salda deuda y suma a la bóveda de tu facción.')
        : 'Sin línea de crédito. Emitila en la ventanilla de tu municipalidad.';
    } else {
      msg = inv.hasMapaPapel() ? 'Mapa papel emitido. Requisito del teletransportador.'
        : 'Sin mapa papel. Emitilo en la ventanilla de tu municipalidad.';
    }
    try {
      if (typeof showMessage === 'function') showMessage(msg);
      else if (typeof lvToast === 'function') lvToast(msg);
    } catch (e) {}
  }

  function wireCells() {
    var root = $('walletModal');
    if (!root || root.dataset.wired === '1') return;
    root.dataset.wired = '1';
    root.querySelectorAll('[data-wallet-cell]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-wallet-cell');
        if (id === 'dni') openDni();
        else if (id === 'pasaporte') showDocStatus('pasaporte');
        else if (id === 'credito') showDocStatus('credito');
        else if (id === 'mapa') togglePlacesPanel();
      });
    });
    var closeBtn = $('walletCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', function () { close(); });
    var placesCloseBtn = $('walletPlacesClose');
    if (placesCloseBtn) placesCloseBtn.addEventListener('click', function () {
      var panelC = $('walletPlacesPanel');
      if (panelC) panelC.style.display = 'none';
    });
    var backBtn = $('walletBackBtn');
    if (backBtn) backBtn.addEventListener('click', function () { closeDni(); });
    var refreshBtn = $('dniRefreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { refreshProfile(); });
  }

  function open() {
    var modal = $('walletModal');
    if (!modal) return;
    wireCells();
    try {
      var panelO = $('walletPlacesPanel');
      if (panelO) panelO.style.display = 'none';
    } catch (ePanelO) {}
    // Mutua exclusión
    try {
      if (typeof invOpen !== 'undefined' && invOpen && typeof toggleInventory === 'function') toggleInventory();
    } catch (e) {}
    try {
      if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isBigOpen && LaGrietaLore.isBigOpen()) LaGrietaLore.closeBig();
    } catch (e) {}
    try {
      if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.isBigOpen && LaGrietaMapView.isBigOpen()) LaGrietaMapView.closeBig();
    } catch (e) {}

    var pauseShown = false;
    try {
      pauseShown = typeof pauseMenu !== 'undefined' && pauseMenu &&
        pauseMenu.style.display !== 'none' && pauseMenu.style.display !== '';
    } catch (e) {}
    if (pauseShown) {
      returnPause = true;
      try { pauseMenu.style.display = 'none'; } catch (e) {}
      isGamePaused = true;
      try { document.exitPointerLock(); } catch (e) {}
    } else {
      returnPause = false;
      if (typeof beginModalPause === 'function') beginModalPause();
      else {
        isGamePaused = true;
        try { document.exitPointerLock(); } catch (e) {}
      }
    }

    dniOpen = false;
    showView('home');
    modal.style.display = 'flex';
    walletOpen = true;
    renderDocCells();
    try { global.openModal = 'wallet'; } catch (e) {}
    refreshProfile();
  }

  function close() {
    if (!walletOpen) return;
    var modal = $('walletModal');
    if (modal) modal.style.display = 'none';
    walletOpen = false;
    dniOpen = false;
    try {
      if (global.openModal === 'wallet') global.openModal = null;
    } catch (e) {}
    if (returnPause) {
      returnPause = false;
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
        if (typeof showPauseTab === 'function') showPauseTab('player');
      } catch (e) {}
      return;
    }
    if (typeof endModalPause === 'function') endModalPause();
    else {
      isGamePaused = false;
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e) {}
    }
  }

  function toggle() {
    if (walletOpen) close();
    else open();
  }

  // Accesos: tecla B + ESC → Jugador (sin chips HUD).

  global.LaGrietaWallet = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: function () { return !!walletOpen; },
    openDni: openDni,
    closeDni: closeDni,
    isDniOpen: function () { return !!dniOpen; },
    refreshProfile: refreshProfile,
    fetchProfileReadOnly: fetchProfileReadOnly,
    getCachedProfile: function () { return profileCache; }
  };
})(window);

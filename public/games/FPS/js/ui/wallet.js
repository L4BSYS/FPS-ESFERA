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
    setSub('pasaporte',
      docs.pasaporte ? ('Emitido · ' + factionLabel(docs.pasaporte.faction)) : 'Sin emitir · ventanilla',
      !docs.pasaporte);
    var cr = inv.getCredito ? inv.getCredito() : null;
    setSub('credito',
      cr ? ('Límite ' + cr.limit + ' · deuda ' + cr.debt + ' · a favor ' + cr.balance) : 'Sin emitir · ventanilla',
      !cr);
    setSub('mapa',
      docs.mapaPapel ? 'Emitido' : 'Sin emitir · ventanilla',
      !docs.mapaPapel);
  }

  function showDocStatus(kind) {
    var inv = walletInv();
    var msg;
    if (!inv || typeof inv.getDocs !== 'function') {
      msg = 'Documentos: tramitalos en la ventanilla de tu capital.';
    } else if (kind === 'pasaporte') {
      var p = inv.getDocs().pasaporte;
      msg = p ? ('Pasaporte emitido (' + factionLabel(p.faction) + '). Sirve para el teletransportador.')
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
        else if (id === 'mapa') showDocStatus('mapaPapel');
      });
    });
    var closeBtn = $('walletCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', function () { close(); });
    var backBtn = $('walletBackBtn');
    if (backBtn) backBtn.addEventListener('click', function () { closeDni(); });
    var refreshBtn = $('dniRefreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { refreshProfile(); });
  }

  function open() {
    var modal = $('walletModal');
    if (!modal) return;
    wireCells();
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

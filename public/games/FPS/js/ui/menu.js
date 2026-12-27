// js/09-menu.js (part 9/16). LaGrieta FPS — classic scripts share globals. LOAD ORDER MATTERS, do not reorder.
// --- Pause Menu ---
  let pauseMenu;
  const pauseUI = {};
  function hudPrefEnabled(key, fallback) {
      try {
          if (typeof LaGrietaHud !== 'undefined' && typeof LaGrietaHud.getPref === 'function') {
              return !!LaGrietaHud.getPref(key);
          }
      } catch (e) {}
      return !!fallback;
  }
  function hudMiniVisible() {
      try {
          if (typeof LaGrietaMapView !== 'undefined' && typeof LaGrietaMapView.isMiniVisible === 'function') {
              return !!LaGrietaMapView.isMiniVisible();
          }
      } catch (e) {}
      try { return localStorage.getItem('lagrieta-minimap-on') === '1'; } catch (e) {}
      return false;
  }
  function syncHudOptionChecks() {
      if (!pauseUI || !pauseUI.hudChecks) return;
      pauseUI.hudChecks.forEach(function (fn) {
          try { fn(); } catch (e) {}
      });
  }
  window.syncHudOptionChecks = syncHudOptionChecks;
  // Construir libre / herramientas ESC: solo admin (Firestore users.isAdmin).
  // ?devAuth=1 (uid dev-local-*) nunca cuenta como admin.
  let fpsToolsAdmin = false;
  let fpsToolsAdminResolved = false;

  function fpsIsToolsAdmin() {
    return !!fpsToolsAdmin;
  }

  function applyCreatorToolsVisibility() {
    const show = fpsIsToolsAdmin();
    try {
      if (pauseUI.toolsHead) pauseUI.toolsHead.style.display = show ? '' : 'none';
      if (pauseUI.creatorTools) pauseUI.creatorTools.style.display = show ? '' : 'none';
    } catch (e) {}
    if (!show) {
      try {
        if (typeof creatorMode !== 'undefined' && creatorMode && typeof setCreatorMode === 'function') {
          setCreatorMode(false);
        }
      } catch (e2) {}
      try {
        if (typeof player !== 'undefined' && player) player.creatorFly = false;
      } catch (e3) {}
    }
  }

  function resolveFpsToolsAdmin(force) {
    if (!force && fpsToolsAdminResolved) {
      applyCreatorToolsVisibility();
      return;
    }
    fpsToolsAdminResolved = false;
    try {
      let user = null;
      try { user = firebase.auth().currentUser; } catch (e) { user = null; }
      if (!user || !user.uid) {
        fpsToolsAdmin = false;
        fpsToolsAdminResolved = true;
        applyCreatorToolsVisibility();
        return;
      }
      if (String(user.uid).indexOf('dev-local-') === 0) {
        fpsToolsAdmin = false;
        fpsToolsAdminResolved = true;
        applyCreatorToolsVisibility();
        return;
      }
      firebase.firestore().collection('users').doc(user.uid).get()
        .then(function (doc) {
          fpsToolsAdmin = !!(doc.exists && doc.data().isAdmin === true);
          fpsToolsAdminResolved = true;
          try { window.__lagrietaFpsToolsAdmin = fpsToolsAdmin; } catch (e) {}
          applyCreatorToolsVisibility();
        })
        .catch(function () {
          fpsToolsAdmin = false;
          fpsToolsAdminResolved = true;
          applyCreatorToolsVisibility();
        });
    } catch (e) {
      fpsToolsAdmin = false;
      fpsToolsAdminResolved = true;
      applyCreatorToolsVisibility();
    }
  }

  function createPauseMenu() {
      const pauseDiv = document.createElement('div');
      pauseDiv.id = 'pauseMenu';
      pauseDiv.className = 'rg-panel rg-shell rg-pause';
      pauseDiv.style.display = 'none';

      // ---- Rail ESC: chrome Menú principal · 4 pestañas · Volver sitio ----
      const rail = document.createElement('aside');
      rail.className = 'rg-rail';
      const brand = document.createElement('div');
      brand.className = 'rg-rail-brand';
      brand.textContent = 'LA GRIETA';
      rail.appendChild(brand);
      const sub = document.createElement('div');
      sub.className = 'rg-rail-sub rg-rail-bando';
      try {
        sub.textContent = 'BANDO: ' + (typeof applyMenuBando === 'function' ? applyMenuBando() : 'PARTIDA');
      } catch (e) {
        sub.textContent = 'PARTIDA';
      }
      rail.appendChild(sub);

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'rg-rail-btn rg-rail-primary rg-rail-switch';
      menuBtn.innerHTML = '<span class="rg-rail-ico">🏠</span><span>Menú principal</span>';
      menuBtn.title = 'Volver al menú madre (modos, social, intro)';
      menuBtn.addEventListener('click', () => {
        if (pauseMenu) pauseMenu.style.display = 'none';
        isGamePaused = true;
        try { document.exitPointerLock(); } catch (e) {}
        if (typeof showMainMenu === 'function') showMainMenu('jugar');
      });
      rail.appendChild(menuBtn);

      const nav = document.createElement('nav');
      nav.className = 'rg-rail-nav';
      pauseUI.tabs = {};
      const pauseTabs = [
        ['player', '❤', 'Jugador'],
        ['craft', '🧪', 'Tecnología'],
        ['argenlandia', '🗺', 'Argenlandia'],
        ['settings', '⚙️', 'Opciones']
      ];
      pauseTabs.forEach(([key, icon, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rg-rail-btn';
        b.innerHTML = '<span class="rg-rail-ico">' + icon + '</span><span>' + label + '</span>';
        b.addEventListener('click', () => showPauseTab(key));
        nav.appendChild(b);
        pauseUI.tabs[key] = b;
      });
      rail.appendChild(nav);

      const railFoot = document.createElement('div');
      railFoot.className = 'rg-rail-foot';
      const exitBtn = document.createElement('button');
      exitBtn.type = 'button';
      exitBtn.className = 'rg-rail-btn rg-rail-exit';
      exitBtn.innerHTML = '<span class="rg-rail-ico">🚪</span><span>Volver a La Grieta</span>';
      exitBtn.title = 'Cerrar el FPS y volver al sitio.';
      exitBtn.addEventListener('click', () => showPauseTab('exit'));
      railFoot.appendChild(exitBtn);
      rail.appendChild(railFoot);
      pauseDiv.appendChild(rail);

      // ---- Contenido ----
      const main = document.createElement('main');
      main.className = 'rg-shell-main';
      const head = document.createElement('div');
      head.className = 'rg-shell-head';
      const title = document.createElement('h2');
      title.className = 'rg-title';
      title.textContent = 'JUGADOR';
      head.appendChild(title);
      pauseUI.title = title;
      const system = document.createElement('div');
      system.className = 'rg-system';
      system.setAttribute('role', 'toolbar');
      system.setAttribute('aria-label', 'Accesos rápidos de partida');
      pauseUI.systemBtns = {};
      const menuSys = document.createElement('button');
      menuSys.type = 'button';
      menuSys.className = 'rg-system-btn';
      menuSys.title = 'Menú principal';
      menuSys.setAttribute('aria-label', 'Menú principal');
      menuSys.textContent = '🏠';
      menuSys.addEventListener('click', () => {
        if (pauseMenu) pauseMenu.style.display = 'none';
        isGamePaused = true;
        try { document.exitPointerLock(); } catch (e) {}
        if (typeof showMainMenu === 'function') showMainMenu('jugar');
      });
      system.appendChild(menuSys);
      pauseUI.systemBtns.menu = menuSys;
      [
        ['player', '❤', 'Jugador'],
        ['craft', '🧪', 'Tecnología'],
        ['argenlandia', '🗺', 'Argenlandia'],
        ['settings', '⚙️', 'Opciones']
      ].forEach(([key, icon, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rg-system-btn';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.textContent = icon;
        b.addEventListener('click', () => showPauseTab(key));
        system.appendChild(b);
        pauseUI.systemBtns[key] = b;
      });
      head.appendChild(system);
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.id = 'pauseCloseBtn';
      closeBtn.className = 'rg-close-btn';
      closeBtn.title = 'Cerrar y reanudar (ESC)';
      closeBtn.setAttribute('aria-label', 'Cerrar menú de pausa');
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', () => {
        try {
          if (isGamePaused) togglePause();
          else if (pauseMenu) pauseMenu.style.display = 'none';
        } catch (e) {}
      });
      head.appendChild(closeBtn);
      const statsDiv = document.createElement('div');
      statsDiv.id = 'pauseStats';
      statsDiv.className = 'rg-hint';
      statsDiv.style.display = 'none';
      head.appendChild(statsDiv);
      pauseUI.stats = statsDiv;
      main.appendChild(head);

      const body = document.createElement('div');
      body.className = 'rg-shell-body';
      main.appendChild(body);
      pauseDiv.appendChild(main);

      // --- Jugador (estado + Continuar + mochila) ---
      const playerDiv = document.createElement('div');
      playerDiv.className = 'rg-section rg-player-panel';
      playerDiv.id = 'pausePlayerPanel';
      const playerHero = document.createElement('div');
      playerHero.className = 'rg-play-intro';
      const playerKicker = document.createElement('div');
      playerKicker.className = 'rg-home-kicker';
      playerKicker.textContent = 'Tu estado en esta sesión';
      playerHero.appendChild(playerKicker);
      const playerBadge = document.createElement('div');
      playerBadge.id = 'pausePlayerBadge';
      playerBadge.className = 'rg-quadrant-badge-slot';
      playerHero.appendChild(playerBadge);
      const playerStats = document.createElement('div');
      playerStats.id = 'pausePlayerStats';
      playerStats.className = 'rg-home-desc';
      playerStats.textContent = 'HP —';
      playerHero.appendChild(playerStats);
      pauseUI.playerStats = playerStats;
      const playerActions = document.createElement('div');
      playerActions.className = 'rg-menubtns';
      playerActions.style.justifyContent = 'flex-start';
      playerActions.style.marginTop = '12px';
      const invBtn = document.createElement('button');
      invBtn.type = 'button';
      invBtn.className = 'rg-btn';
      invBtn.id = 'pauseInvBtn';
      if (typeof isMobile !== 'undefined' && isMobile) {
        invBtn.textContent = (typeof identityGlyph === 'function' ? identityGlyph('backpack1', '🎒') : '🎒');
        invBtn.title = 'Mochila';
        invBtn.setAttribute('aria-label', 'Mochila');
      } else {
        invBtn.textContent = 'Mochila (Q)';
      }
      invBtn.addEventListener('click', () => {
        try { togglePause(); } catch (e) {}
        try { if (typeof toggleInventory === 'function') toggleInventory(); } catch (e) {}
      });
      playerActions.appendChild(invBtn);
      const walletBtn = document.createElement('button');
      walletBtn.type = 'button';
      walletBtn.className = 'rg-btn';
      walletBtn.id = 'pauseWalletBtn';
      if (typeof isMobile !== 'undefined' && isMobile) {
        walletBtn.textContent = '💼';
        walletBtn.title = 'Billetera';
        walletBtn.setAttribute('aria-label', 'Billetera');
      } else {
        walletBtn.textContent = 'Billetera (B)';
      }
      walletBtn.addEventListener('click', () => {
        try { togglePause(); } catch (e) {}
        try {
          if (typeof LaGrietaWallet !== 'undefined' && LaGrietaWallet.open) LaGrietaWallet.open();
        } catch (e) {}
      });
      playerActions.appendChild(walletBtn);
      playerHero.appendChild(playerActions);
      const playerFoot = document.createElement('div');
      playerFoot.className = 'rg-play-intro-foot';
      const continueBtn = document.createElement('button');
      continueBtn.type = 'button';
      continueBtn.className = 'rg-btn rg-btn-primary rg-play-cta';
      continueBtn.textContent = 'CONTINUAR';
      continueBtn.addEventListener('click', togglePause);
      playerFoot.appendChild(continueBtn);
      playerHero.appendChild(playerFoot);
      playerDiv.appendChild(playerHero);
      body.appendChild(playerDiv);

      // --- Argenlandia (sesión real + mocks país) ---
      const argenDiv = document.createElement('div');
      argenDiv.className = 'rg-section';
      argenDiv.id = 'pauseArgenPanel';
      const argenTitle = document.createElement('h4');
      argenTitle.className = 'rg-h';
      argenTitle.textContent = 'Argenlandia';
      argenDiv.appendChild(argenTitle);
      const argenCard = document.createElement('div');
      argenCard.id = 'pauseArgenCard';
      argenCard.className = 'rg-argen-card';
      argenCard.innerHTML = '<div class="rg-home-card"><h3>Sesión</h3><p>Sin datos de territorio en esta partida.</p></div>';
      argenDiv.appendChild(argenCard);
      pauseUI.argenCard = argenCard;
      const argenMapSlot = document.createElement('div');
      argenMapSlot.id = 'pauseArgenMapSlot';
      argenMapSlot.className = 'lg-map-panel-preview';
      argenDiv.appendChild(argenMapSlot);
      pauseUI.argenMapSlot = argenMapSlot;
      try { mountPauseArgenMap(); } catch (e) {}
      // Mapa · Lore · Perfil viven como botones clave en pauseArgenMapSlot (36-lore).
      body.appendChild(argenDiv);

      // --- Confirmación Volver a La Grieta ---
      const exitDiv = document.createElement('div');
      exitDiv.className = 'rg-section';
      exitDiv.id = 'pauseExitPanel';
      const exitWrap = document.createElement('div');
      exitWrap.className = 'rg-play-intro';
      exitWrap.innerHTML = '<div class="rg-home-title">¿Volver a La Grieta?</div>' +
        '<div class="rg-home-desc">Se cierra el FPS y volvés al sitio. Tu progreso local se guarda antes de salir.</div>';
      const exitFoot = document.createElement('div');
      exitFoot.className = 'rg-play-intro-foot rg-exit-actions';
      const stayBtn = document.createElement('button');
      stayBtn.type = 'button';
      stayBtn.className = 'rg-btn';
      stayBtn.textContent = 'Quedarme';
      stayBtn.addEventListener('click', () => showPauseTab('player'));
      const confirmExitBtn = document.createElement('button');
      confirmExitBtn.type = 'button';
      confirmExitBtn.className = 'rg-btn rg-btn-primary';
      confirmExitBtn.textContent = 'Confirmar salida';
      confirmExitBtn.addEventListener('click', () => {
        if (typeof fpsExitToSite === 'function') fpsExitToSite();
      });
      exitFoot.appendChild(stayBtn);
      exitFoot.appendChild(confirmExitBtn);
      exitWrap.appendChild(exitFoot);
      exitDiv.appendChild(exitWrap);
      body.appendChild(exitDiv);

      // --- Account section (vive en Opciones) ---
      const authDiv = document.createElement('div');
      authDiv.className = 'rg-section';
      const authTitle = document.createElement('h4');
      authTitle.className = 'rg-h';
      authTitle.textContent = 'Cuenta';
      authDiv.appendChild(authTitle);
      const userInfo = document.createElement('div');
      userInfo.className = 'rg-userinfo';
      userInfo.id = 'pauseUserInfo';
      userInfo.textContent = 'Sin sesión';
      authDiv.appendChild(userInfo);
      const loginBtn = document.createElement('button');
      loginBtn.className = 'rg-btn';
      loginBtn.textContent = 'Ingresar con Google';
      loginBtn.addEventListener('click', () => {
        if (!window.firebase || !firebase.auth) { setPauseStatus('El login se está cargando, probá de nuevo'); return; }
        const provider = new firebase.auth.GoogleAuthProvider();
        setPauseStatus('Abriendo el login de Google...');
        firebase.auth().signInWithPopup(provider).catch((e) => {
          console.error('Popup login failed, trying redirect:', e);
          try { firebase.auth().signInWithRedirect(provider); }
          catch (err) { setPauseStatus('Falló el ingreso'); }
        });
      });
      authDiv.appendChild(loginBtn);
      pauseUI.loginBtn = loginBtn;
      const logoutBtn = document.createElement('button');
      logoutBtn.className = 'rg-btn';
      logoutBtn.textContent = 'Salir';
      logoutBtn.style.display = 'none';
      logoutBtn.addEventListener('click', () => {
        if (window.firebase && firebase.auth) firebase.auth().signOut().catch((e) => console.error(e));
      });
      authDiv.appendChild(logoutBtn);
      pauseUI.logoutBtn = logoutBtn;
      body.appendChild(authDiv);
      pauseUI.userInfo = userInfo;

      // --- Scene section (needs sign-in) ---
      const sceneDiv = document.createElement('div');
      sceneDiv.className = 'rg-section';
      sceneDiv.style.display = 'none';
      const sceneTitle = document.createElement('h4');
      sceneTitle.className = 'rg-h';
      sceneTitle.textContent = 'Mis escenas (ingresá para guardar)';
      sceneDiv.appendChild(sceneTitle);
      const sceneHint = document.createElement('div');
      sceneHint.className = 'rg-hint';
      sceneHint.textContent = 'Ingresá en la pestaña Cuenta para guardar y cargar escenas.';
      sceneDiv.appendChild(sceneHint);
      pauseUI.sceneHint = sceneHint;
      const sceneName = document.createElement('input');
      sceneName.className = 'rg-input';
      sceneName.placeholder = 'nombre de escena';
      sceneDiv.appendChild(sceneName);
      pauseUI.sceneName = sceneName;
      const sceneSelect = document.createElement('select');
      sceneSelect.className = 'rg-select';
      sceneSelect.title = 'Your saved scenes';
      sceneSelect.addEventListener('change', () => { if (sceneSelect.value) sceneName.value = sceneSelect.value; });
      sceneDiv.appendChild(sceneSelect);
      pauseUI.sceneSelect = sceneSelect;
      const saveBtn = document.createElement('button');
      saveBtn.className = 'rg-btn rg-btn-primary';
      saveBtn.textContent = 'Guardar';
      saveBtn.addEventListener('click', () => saveSceneToFirestore());
      sceneDiv.appendChild(saveBtn);
      const loadBtn = document.createElement('button');
      loadBtn.className = 'rg-btn';
      loadBtn.textContent = 'Cargar';
      loadBtn.addEventListener('click', () => loadSceneFromFirestore());
      sceneDiv.appendChild(loadBtn);
      body.appendChild(sceneDiv);
      pauseUI.sceneSection = sceneDiv;

      // --- Mundos (gestor de niveles/portales) ---
      const levelsDiv = document.createElement('div');
      levelsDiv.className = 'rg-section';
      const levelsTitle = document.createElement('h4');
      levelsTitle.className = 'rg-h';
      levelsTitle.textContent = 'Mundos';
      levelsDiv.appendChild(levelsTitle);
      const levelsPanel = document.createElement('div');
      levelsPanel.id = 'levelsPanel';
      levelsDiv.appendChild(levelsPanel);
      body.appendChild(levelsDiv);

      // --- Creator section (works offline, no sign-in needed) ---
      const creatorDiv = document.createElement('div');
      creatorDiv.className = 'rg-section';
      const creatorTitle = document.createElement('h4');
      creatorTitle.className = 'rg-h';
      creatorTitle.textContent = 'Construir libre';
      creatorDiv.appendChild(creatorTitle);
      const creatorBtn = document.createElement('button');
      creatorBtn.className = 'rg-btn';
      creatorBtn.textContent = 'Creador: NO';
      creatorBtn.addEventListener('click', () => setCreatorMode(!creatorMode));
      creatorDiv.appendChild(creatorBtn);
      pauseUI.creatorBtn = creatorBtn;
      const flyBtn = document.createElement('button');
      flyBtn.className = 'rg-btn';
      flyBtn.textContent = 'Volar: SÍ';
      flyBtn.style.display = 'none';
      flyBtn.addEventListener('click', () => {
        if (typeof player !== 'undefined' && player) {
          player.creatorFly = !player.creatorFly;
          flyBtn.textContent = 'Volar: ' + (player.creatorFly ? 'SÍ' : 'NO');
        }
      });
      creatorDiv.appendChild(flyBtn);
      pauseUI.flyBtn = flyBtn;
      const palette = document.createElement('div');
      palette.style.display = 'none';
      palette.style.marginTop = '6px';
      const paletteLabel = document.createElement('div');
      paletteLabel.className = 'rg-hint';
      paletteLabel.textContent = 'Poné bloques con clic del martillo (objetos/nodos con lo que sea). Clic derecho saca.';
      palette.appendChild(paletteLabel);
      const paletteHint = document.createElement('div');
      paletteHint.className = 'rg-hint';
      paletteHint.id = 'creatorKeysHint';
      paletteHint.innerHTML = '1) <b>Mantené clic derecho</b> para la barra de bloques (el juego sigue).<br>' +
          '2) Pasá el mouse para elegir qué poner (bloques, objetos, nodos, mesa, escalera, puerta, plataforma, cubo, muro, spawn).<br>' +
          '3) Soltá para volver y hacé <b>clic para ponerlo</b> (bloques: con el martillo). Para sacar, elegí ❌ y hacé clic.<br>' +
          'Volá con Espacio/Shift. En creador los enemigos no atacan. Todo lo que pongas se guarda en Mundo.';

      creatorDiv.appendChild(palette);
      pauseUI.creatorPalette = palette;
      const clearBtn = document.createElement('button');
      clearBtn.className = 'rg-btn rg-btn-danger';
      clearBtn.textContent = '🧹 Vaciar mundo (solo piso y paredes)';
      clearBtn.addEventListener('click', () => {
          if (confirm('¿Vaciar todo (bloques, objetos, base, enemigos)? Quedan piso y paredes.')) clearWorld();
      });
      creatorDiv.appendChild(clearBtn);
      // Mapa base por cuadrante (biomas + objetos persistidos), solo visible con herramientas admin.
      try {
          if (window.LaGrietaWorldAuthoring && typeof window.LaGrietaWorldAuthoring.mountEditor === 'function') {
              window.LaGrietaWorldAuthoring.mountEditor(creatorDiv);
          }
      } catch (eWA) {}
      body.appendChild(creatorDiv);

      // --- Árbol de tecnología (reemplaza la vieja solapa de crafteo) ---
      const craftDiv = document.createElement('div');
      craftDiv.className = 'rg-section rg-tech-section';

      const craftTitle = document.createElement('h4');
      craftTitle.className = 'rg-h';
      craftTitle.textContent = 'Árbol de tecnología';
      craftDiv.appendChild(craftTitle);
      const craftHint = document.createElement('div');
      craftHint.className = 'rg-hint';
      craftHint.style.marginBottom = '6px';
      craftHint.textContent = 'Seguí los pasos: herramientas → base → combate → expedición. Los nodos en la mesa se fabrican/instalan con E en tu mesa de trabajo.';
      craftDiv.appendChild(craftHint);
      const techWrap = document.createElement('div');
      techWrap.id = 'techTree';
      techWrap.className = 'rg-tech-wrap';
      craftDiv.appendChild(techWrap);
      const techFoot = document.createElement('div');
      techFoot.id = 'techFoot';
      techFoot.className = 'rg-matbar';
      craftDiv.appendChild(techFoot);
      body.appendChild(craftDiv);

      // --- Online (multijugador: presencia + chat, por mundo) ---
      const onlineDiv = document.createElement('div');
      onlineDiv.className = 'rg-section';
      const onlineTitle = document.createElement('h4');
      onlineTitle.textContent = 'Jugadores en este mundo';
      onlineTitle.className = 'rg-h';
      onlineDiv.appendChild(onlineTitle);
      const onlineStatus = document.createElement('div');
      onlineStatus.id = 'onlineStatus';
      onlineStatus.className = 'rg-stats';
      onlineDiv.appendChild(onlineStatus);
      const onlinePlayers = document.createElement('div');
      onlinePlayers.id = 'onlinePlayers';
      onlinePlayers.className = 'rg-hint';
      onlineDiv.appendChild(onlinePlayers);
      const btnRefresh = document.createElement('button');
      btnRefresh.textContent = 'Actualizar';
      btnRefresh.className = 'rg-btn rg-btn-small';
      btnRefresh.addEventListener('click', () => refreshOnlineTab(true));
      onlineDiv.appendChild(btnRefresh);
      const btnChat = document.createElement('button');
      btnChat.textContent = 'Abrir chat';
      btnChat.className = 'rg-btn rg-btn-small rg-btn-primary';
      btnChat.addEventListener('click', () => {
          try { togglePause(); } catch (e) {}
          try { toggleNetChat(true); } catch (e) {}
      });
      onlineDiv.appendChild(btnChat);

      // --- Salas coop (Fase 1) ---
      const roomSetup = document.createElement('div');
      roomSetup.id = 'onlineRoomSetup';
      roomSetup.style.marginTop = '10px';
      const roomHint = document.createElement('div');
      roomHint.className = 'rg-hint';
      roomHint.innerHTML = 'Sala coop de 2 a 5 jugadores. El host simula enemigos y base. ' +
        'Para crear o unirte, abrí el menú <b>Con amigos</b>.';
      roomSetup.appendChild(roomHint);
      const btnHub = document.createElement('button');
      btnHub.id = 'onlineMenuBtn';
      btnHub.textContent = 'Crear o unirme a una sala';
      btnHub.className = 'rg-btn rg-btn-small rg-btn-primary';
      btnHub.style.marginTop = '6px';
      btnHub.addEventListener('click', () => {
          try {
              if (typeof onlineOpenMenu === 'function') onlineOpenMenu();
              else if (typeof showMainMenu === 'function') showMainMenu('online');
          } catch (e) {}
      });
      roomSetup.appendChild(btnHub);
      onlineDiv.appendChild(roomSetup);

      const roomPanel = document.createElement('div');
      roomPanel.id = 'onlineRoomPanel';
      roomPanel.style.display = 'none';
      roomPanel.style.marginTop = '10px';
      roomPanel.style.padding = '8px';
      roomPanel.style.border = '1px solid rgba(120,255,170,.35)';
      roomPanel.style.borderRadius = '6px';
      const roomTitle = document.createElement('div');
      roomTitle.className = 'rg-stats';
      roomTitle.innerHTML = 'Sala <b id="onlineRoomCode">—</b> ';
      const btnCopy = document.createElement('button');
      btnCopy.textContent = 'Copiar código';
      btnCopy.className = 'rg-btn rg-btn-small';
      btnCopy.addEventListener('click', () => { try { onlineCopyCode(); } catch (e) {} });
      roomTitle.appendChild(btnCopy);
      const btnInvite = document.createElement('button');
      btnInvite.id = 'onlineInviteBtn';
      btnInvite.textContent = 'Copiar link';
      btnInvite.className = 'rg-btn rg-btn-small rg-btn-primary';
      btnInvite.addEventListener('click', () => { try { onlineCopyInvite(); } catch (e) {} });
      roomTitle.appendChild(btnInvite);
      roomPanel.appendChild(roomTitle);
      const roomRole = document.createElement('div');
      roomRole.id = 'onlineRoomRole';
      roomRole.className = 'rg-hint';
      roomPanel.appendChild(roomRole);
      const roomState = document.createElement('div');
      roomState.id = 'onlineRoomState';
      roomState.className = 'rg-stats';
      roomPanel.appendChild(roomState);
      const roomPlayers = document.createElement('div');
      roomPlayers.id = 'onlineRoomPlayers';
      roomPlayers.className = 'rg-hint';
      roomPanel.appendChild(roomPlayers);
      const roomActions = document.createElement('div');
      roomActions.style.display = 'flex';
      roomActions.style.gap = '6px';
      roomActions.style.flexWrap = 'wrap';
      roomActions.style.marginTop = '6px';
      const btnReady = document.createElement('button');
      btnReady.id = 'onlineReadyBtn';
      btnReady.textContent = 'Estoy listo';
      btnReady.className = 'rg-btn rg-btn-small';
      btnReady.addEventListener('click', () => { try { onlineSetReady(); } catch (e) {} });
      const btnStart = document.createElement('button');
      btnStart.id = 'onlineStartBtn';
      btnStart.textContent = 'Iniciar partida';
      btnStart.className = 'rg-btn rg-btn-small rg-btn-primary';
      btnStart.style.display = 'none';
      btnStart.addEventListener('click', () => { try { onlineStartGame(); } catch (e) {} });
      const btnLeave = document.createElement('button');
      btnLeave.id = 'onlineLeaveBtn';
      btnLeave.textContent = 'Salir de la sala';
      btnLeave.className = 'rg-btn rg-btn-small';
      btnLeave.addEventListener('click', () => { try { onlineLeaveRoom(); } catch (e) {} });
      roomActions.appendChild(btnReady);
      roomActions.appendChild(btnStart);
      roomActions.appendChild(btnLeave);
      roomPanel.appendChild(roomActions);
      onlineDiv.appendChild(roomPanel);
      try { onlineRefreshUI(); } catch (e) {}

      const ghostRow = document.createElement('div');
      ghostRow.style.marginTop = '6px';
      const ghostChk = document.createElement('input');
      ghostChk.type = 'checkbox';
      let ghostsOn = true;
      try { ghostsOn = localStorage.getItem('lagrieta_ghosts') !== '0'; } catch (e) {}
      ghostChk.checked = ghostsOn;
      ghostChk.addEventListener('change', () => {
          try {
              netGhostsVisible = ghostChk.checked;
              localStorage.setItem('lagrieta_ghosts', ghostChk.checked ? '1' : '0');
          } catch (e) {}
      });
      const ghostLab = document.createElement('span');
      ghostLab.textContent = ' Ver jugadores';
      ghostLab.style.fontSize = '18px';
      ghostRow.appendChild(ghostChk);
      ghostRow.appendChild(ghostLab);
      onlineDiv.appendChild(ghostRow);
      pauseUI.onlineDiv = onlineDiv;
      body.appendChild(onlineDiv);

      // --- HUD section (Opciones) ---
      const hudDiv = document.createElement('div');
      hudDiv.className = 'rg-section';
      const hudTitle = document.createElement('h4');
      hudTitle.className = 'rg-h';
      hudTitle.textContent = 'HUD';
      hudDiv.appendChild(hudTitle);
      const hudHint = document.createElement('div');
      hudHint.className = 'rg-hint';
      hudHint.style.marginBottom = '6px';
      hudHint.textContent = 'Por defecto el HUD es mínimo. Prendé solo lo que quieras ver en pantalla.';
      hudDiv.appendChild(hudHint);
      const hudGrid = document.createElement('div');
      hudGrid.className = 'rg-hud-opts';
      pauseUI.hudChecks = [];
      const addHudToggle = function (label, title, getter, setter) {
          const row = document.createElement('label');
          row.className = 'rg-hud-opt';
          if (title) row.title = title;
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          const span = document.createElement('span');
          span.textContent = label;
          row.appendChild(chk);
          row.appendChild(span);
          const sync = function () { chk.checked = !!getter(); };
          chk.addEventListener('change', () => {
              try { setter(!!chk.checked); } catch (e) {}
          });
          sync();
          pauseUI.hudChecks.push(sync);
          hudGrid.appendChild(row);
          return row;
      };
      addHudToggle('Recursos y dinero', 'Moneda de tu facción y madera/piedra/metal',
          function () { return hudPrefEnabled('resources', true); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('resources', v); });
      addHudToggle('Arma y munición', 'Arma equipada y munición',
          function () { return hudPrefEnabled('weapon', true); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('weapon', v); });
      addHudToggle('Herramienta en mano', 'Etiqueta extra de herramienta (normalmente redundante)',
          function () { return hudPrefEnabled('tool', false); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('tool', v); });
      addHudToggle('Mensaje de misión', 'Objetivo/tutorial arriba a la izquierda (apagado por defecto)',
          function () { return hudPrefEnabled('objective', false); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('objective', v); });
      addHudToggle('Cuadrante y tile', 'Banner superior con cuadrante y tile (apagado por defecto)',
          function () { return hudPrefEnabled('quadrant', false); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('quadrant', v); });
      addHudToggle('Resaltar mi tile', 'Marco ámbar del tile actual (apagado por defecto)',
          function () { return hudPrefEnabled('tileHighlight', false); },
          function (v) { if (window.LaGrietaHud) window.LaGrietaHud.setPref('tileHighlight', v); });
      addHudToggle('Minimapa (N)', 'Mini-mapa esquemático arriba a la derecha',
          hudMiniVisible,
          function (v) {
              try {
                  if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView) {
                      if (v) LaGrietaMapView.showMini();
                      else LaGrietaMapView.hideMini();
                  } else {
                      localStorage.setItem('lagrieta-minimap-on', v ? '1' : '0');
                  }
              } catch (e) {}
          });
      hudDiv.appendChild(hudGrid);
      body.appendChild(hudDiv);

      // --- Audio section ---
      const audioDiv = document.createElement('div');
      audioDiv.className = 'rg-section';
      const audioTitle = document.createElement('h4');
      audioTitle.className = 'rg-h';
      audioTitle.textContent = 'Sonido';
      audioDiv.appendChild(audioTitle);
      const musicBtn = document.createElement('button');
      musicBtn.className = 'rg-btn';
      musicBtn.textContent = 'Música: Sí';
      musicBtn.addEventListener('click', () => {
        setMusicEnabled(!musicEnabled);
        musicBtn.textContent = musicEnabled ? 'Música: Sí' : 'Música: No';
      });
      audioDiv.appendChild(musicBtn);
      const volLabel = document.createElement('span');
      volLabel.textContent = ' Volumen ';
      audioDiv.appendChild(volLabel);
      const volSlider = document.createElement('input');
      volSlider.type = 'range';
      volSlider.min = '0';
      volSlider.max = '100';
      volSlider.value = '100';
      volSlider.addEventListener('input', () => { musicVolume = volSlider.value / 100; });
      audioDiv.appendChild(volSlider);
      const sfxBtn = document.createElement('button');
      sfxBtn.className = 'rg-btn';
      sfxBtn.textContent = sfxEnabled ? 'Efectos: Sí' : 'Efectos: No';
      sfxBtn.addEventListener('click', () => {
        if (typeof setSfxEnabled === 'function') setSfxEnabled(!sfxEnabled);
        else sfxEnabled = !sfxEnabled;
        sfxBtn.textContent = sfxEnabled ? 'Efectos: Sí' : 'Efectos: No';
      });
      audioDiv.appendChild(sfxBtn);
      body.appendChild(audioDiv);
      const keysDiv = document.createElement('div');
      keysDiv.className = 'rg-section';
      const keysTitle = document.createElement('h4');
      keysTitle.className = 'rg-h';
      keysTitle.textContent = 'Teclas';
      keysDiv.appendChild(keysTitle);
      const keysBox = document.createElement('div');
      keysBox.id = 'keyRows';
      keysDiv.appendChild(keysBox);
      const keysHint = document.createElement('div');
      keysHint.className = 'rg-hint';
      keysHint.textContent = 'WASD, espacio, shift y 1-5 son fijos. El resto se guarda en este navegador.';
      keysDiv.appendChild(keysHint);
      body.appendChild(keysDiv);
      renderKeyRows();

      // --- Controls section ---
      const controlsDiv = document.createElement('div');
      controlsDiv.className = 'rg-section';
      controlsDiv.style.textAlign = 'left';
      const controlsTitle = document.createElement('h4');
      controlsTitle.className = 'rg-h';
      controlsTitle.textContent = 'Controles';
      controlsTitle.style.textAlign = 'center';
      controlsDiv.appendChild(controlsTitle);
      const sensRow = document.createElement('div');
      sensRow.style.textAlign = 'center';
      sensRow.style.marginBottom = '6px';
      sensRow.textContent = 'Sensibilidad ';
      const sensSlider = document.createElement('input');
      sensSlider.type = 'range';
      sensSlider.min = '0.0005';
      sensSlider.max = '0.01';
      sensSlider.step = '0.0005';
      sensSlider.value = (typeof PLAYER_CONFIG !== 'undefined' && PLAYER_CONFIG.sensitivity) || 0.002;
      sensSlider.addEventListener('input', () => {
        const v = parseFloat(sensSlider.value);
        if (typeof PLAYER_CONFIG !== 'undefined') PLAYER_CONFIG.sensitivity = v;
        if (typeof player !== 'undefined' && player && player.config) player.config.sensitivity = v;
      });
      sensRow.appendChild(sensSlider);
      controlsDiv.appendChild(sensRow);
      const keysList = document.createElement('div');
      keysList.innerHTML = 'WASD moverse &middot; Mouse mirar &middot; Clic disparar / poner<br>' +
        'Q mochila &middot; B billetera &middot; E usar &middot; Rueda atajos &middot; T chat<br>' +
        'Clic derecho destruir (martillo) &middot; E agarrar / usar<br>' +
        'Z/X/C tipo de bloque (martillo) &middot; soltar objetos desde la mochila<br>' +
        'Shift correr &middot; Espacio saltar &middot; ESC pausa/seguir' +
        '<br>Vuelo creador: Espacio subir &middot; Shift bajar';
      controlsDiv.appendChild(keysList);
      body.appendChild(controlsDiv);

      const status = document.createElement('div');
      status.className = 'rg-status';
      status.id = 'pauseStatus';
      body.appendChild(status);
      // Herramientas de construcción libre: solo admin (ocultas hasta resolve).
      const toolsHead = document.createElement('h4');
      toolsHead.className = 'rg-h';
      toolsHead.textContent = 'Herramientas (admin)';
      toolsHead.style.marginTop = '18px';
      toolsHead.style.display = 'none';
      creatorDiv.style.display = 'none';
      playerDiv.appendChild(toolsHead);
      playerDiv.appendChild(creatorDiv);
      pauseUI.toolsHead = toolsHead;
      pauseUI.creatorTools = creatorDiv;
      // levelsDiv (Mis mundos / playground links) queda fuera del display Jugador.
      try { levelsDiv.style.display = 'none'; } catch (e) {}
      try { resolveFpsToolsAdmin(); } catch (e) {}

      const settingsHost = document.createElement('div');
      settingsHost.id = 'pauseSettingsHost';
      settingsHost.className = 'rg-settings-host';
      // Reordenar: meter opciones en un host único (compartible con el madre).
      settingsHost.appendChild(hudDiv);
      settingsHost.appendChild(audioDiv);
      settingsHost.appendChild(keysDiv);
      settingsHost.appendChild(controlsDiv);
      settingsHost.appendChild(authDiv);
      settingsHost.appendChild(onlineDiv);
      body.appendChild(settingsHost);
      pauseUI.settingsHost = settingsHost;

      pauseUI.panels = {
        player: [playerDiv],
        craft: [craftDiv],
        argenlandia: [argenDiv],
        settings: [settingsHost],
        exit: [exitDiv]
      };
      try { sceneDiv.style.display = 'none'; } catch (e) {}
      showPauseTab('player');
      document.body.appendChild(pauseDiv);
      try { renderKeyRows(); } catch (e) {}
      wirePauseAuth();
      return pauseDiv;
  }

  function refreshPausePlayerPanel() {
      if (!pauseUI.playerStats) return;
      let hp = '—';
      let max = '';
      try {
        if (typeof player !== 'undefined' && player) {
          hp = String(Math.max(0, Math.round(player.health)));
          max = player.maxHealth ? (' / ' + Math.round(player.maxHealth)) : '';
        }
      } catch (e) {}
      let extra = '';
      try {
        if (typeof npcs !== 'undefined' && npcs) {
          const alive = npcs.filter((n) => n && n.health > 0).length;
          extra = ' · Amenazas: ' + alive;
        }
      } catch (e) {}
      pauseUI.playerStats.textContent = 'HP ' + hp + max + extra + ' · ESC retoma el mundo';
      try {
        if (typeof isCombatLabActive === 'function' && isCombatLabActive()) {
          /* Combat Lab pocket: sin badge de cuadrante */
        } else if (typeof window !== 'undefined' && window.__lagrietaQuadrantMode &&
            typeof window.renderInfo === 'function') {
          /* 34-host actualiza el badge */
        }
      } catch (e) {}
      try { resolveFpsToolsAdmin(); } catch (e) {}
  }

  function mountPauseArgenMap() {
      var slot = pauseUI.argenMapSlot || document.getElementById('pauseArgenMapSlot');
      if (!slot) return false;
      pauseUI.argenMapSlot = slot;
      function paint() {
        // B · Lore: fila Mapa + Lore (mismo peso).
        if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.mountActions) {
          LaGrietaLore.mountActions(slot);
          return true;
        }
        if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.mountInto) {
          LaGrietaMapView.mountInto(slot);
          return true;
        }
        return false;
      }
      if (paint()) return true;
      // Lazy: campaign trae lore (acciones Mapa/Lore). map-view solo con tecla M / ensureMap.
      if (typeof FPS !== 'undefined' && FPS && typeof FPS.load === 'function') {
        slot.innerHTML = '<div class="rg-hint">Cargando…</div>';
        var chain = Promise.resolve();
        if (!FPS.isPhaseLoaded('campaign')) chain = chain.then(function () { return FPS.load('campaign'); });
        chain.then(function () {
          if (paint()) return;
          slot.innerHTML =
            '<button type="button" class="rg-btn rg-btn-primary" id="pauseMapRetry">Ver mapa (M)</button>' +
            '<div class="rg-hint" style="margin-top:8px">Tecla <b>M</b> carga el mapa.</div>';
          var btn2 = document.getElementById('pauseMapRetry');
          if (btn2) {
            btn2.addEventListener('click', function () {
              FPS.ensureMap().then(function () {
                mountPauseArgenMap();
                if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleBig) {
                  LaGrietaMapView.toggleBig();
                }
              }).catch(function (err) { console.error('map phase', err); });
            });
          }
        }).catch(function (err) {
          console.error('lore/campaign phase', err);
          slot.innerHTML = '<div class="rg-hint">No se pudo cargar el panel.</div>';
        });
        return false;
      }
      slot.innerHTML =
        '<button type="button" class="rg-btn rg-btn-primary" id="pauseMapRetry">Ver mapa (M)</button>' +
        '<div class="rg-hint" style="margin-top:8px">Si el botón no abre, usá la tecla <b>M</b>.</div>';
      var btn = document.getElementById('pauseMapRetry');
      if (btn) {
        btn.addEventListener('click', function () {
          mountPauseArgenMap();
          if (typeof LaGrietaMapView !== 'undefined' && LaGrietaMapView.toggleBig) {
            LaGrietaMapView.toggleBig();
          }
        });
      }
      return false;
  }
  window.mountPauseArgenMap = mountPauseArgenMap;

  function refreshPauseArgenPanel() {
      // 34-host.renderInfo pinta pauseArgenCard con la card gorda + salir.
      // Fallback si no hay cuadrante (o estamos en Combat Lab pocket):
      try { mountPauseArgenMap(); } catch (e) {}
      if (!pauseUI.argenCard) return;
      try {
        if (typeof isCombatLabActive === 'function' && isCombatLabActive()) {
          pauseUI.argenCard.innerHTML =
            '<div class="rg-home-card"><h3>Combat Lab</h3>' +
            '<p>Habitación-pocket de pelea. El territorio (tiles / capital) queda afuera hasta que vuelvas.</p></div>';
          return;
        }
      } catch (eLab) {}
      if (window.__lagrietaQuadrantMode) return;
      pauseUI.argenCard.innerHTML =
        '<div class="rg-home-card"><h3>Sesión local</h3>' +
        '<p>Sin cuadrante de mapa. Mapa, lore y perfil llegan acá cuando el país se absorba al FPS.</p></div>';
  }

  // Opciones compartidas: el madre monta el mismo host del ESC (sin duplicar UI).
  window.mountSharedOptionsInto = function (container) {
    if (!container) return false;
    container.innerHTML = '';
    if (!pauseUI || !pauseUI.settingsHost) {
      try { if (typeof createPauseMenu === 'function' && !pauseMenu) pauseMenu = createPauseMenu(); } catch (e) {}
    }
    if (!pauseUI || !pauseUI.settingsHost) {
      container.innerHTML = '<div class="rg-hint">Opciones no disponibles aún.</div>';
      return false;
    }
    container.appendChild(pauseUI.settingsHost);
    pauseUI.settingsHost.style.display = 'block';
    try { renderKeyRows(); } catch (e) {}
    try { if (typeof applyPauseUnlocks === 'function') applyPauseUnlocks(); } catch (e) {}
    return true;
  };

  window.returnSharedOptionsToPause = function () {
    if (!pauseUI || !pauseUI.settingsHost) return;
    try {
      const body = pauseMenu && pauseMenu.querySelector('.rg-shell-body');
      if (body) body.appendChild(pauseUI.settingsHost);
      // Visible solo cuando la pestaña Opciones del ESC está activa.
      const show = pauseUI.activeTab === 'settings';
      pauseUI.settingsHost.style.display = show ? 'block' : 'none';
    } catch (e) {}
  };
  window.addEventListener('mouseup', (e) => {
      if (e.button === 2 && typeof paletteHold !== 'undefined' && paletteHold) {
          paletteHold = false;
          if (typeof togglePalette === 'function') togglePalette(false);
      }
  });
  var lastPointerUnlockTs = 0;
  function lockPointer() {
      try {
          const canvas = renderer.domElement;
          if (!canvas || document.pointerLockElement === canvas) return;
          const sinceUnlock = Date.now() - lastPointerUnlockTs;
          // Chrome rejects lock requests made right after exiting the lock; wait out the cooldown
          const wait = sinceUnlock < 1500 ? (1500 - sinceUnlock) : 0;
          const doLock = () => {
              if (isGamePaused) return;
              if (document.pointerLockElement === canvas) return;
              try {
                  const r = canvas.requestPointerLock();
                  if (r && typeof r.catch === 'function') {
                      r.catch((e) => {
                          console.warn('Pointer lock deferred, click the game to capture mouse:', (e && e.message) || e);
                      });
                  }
              } catch (e) {
                  console.warn('Pointer lock unavailable:', (e && e.message) || e);
              }
          };
          if (wait > 0) setTimeout(doLock, wait);
          else doLock();
      } catch (e) {
          console.warn('Pointer lock unavailable:', (e && e.message) || e);
      }
  }
  function togglePause() {
      // Con el menú de muerte abierto, la pausa no se conmuta: el juego
      // queda pausado detrás y ESC no puede destrabarlo.
      try {
          var goEl = document.getElementById('gameOver');
          if (goEl && goEl.style.display === 'flex') {
              isGamePaused = true;
              return;
          }
      } catch (e) {}
      // Overlay gremio (win/lose): no abrir ESC encima ni re-lockear.
      try {
          if ((typeof isGremioLabOverlayOpen === 'function' && isGremioLabOverlayOpen()) ||
              (typeof openModal === 'string' && openModal === 'gremioLab') ||
              document.getElementById('gremioLabOverlay')) {
              isGamePaused = true;
              try {
                  if (pauseMenu) pauseMenu.style.display = 'none';
              } catch (ePm) {}
              try { document.exitPointerLock(); } catch (ePl) {}
              return;
          }
      } catch (eG) {}
      isGamePaused = !isGamePaused;
      console.log("Game Paused:", isGamePaused);
      if (isGamePaused) {
          document.exitPointerLock();
          pauseMenu.style.display = 'flex';
          try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (e) {}
          try { if (typeof returnSharedOptionsToPause === 'function') returnSharedOptionsToPause(); } catch (e) {}
          try { if (typeof applyPauseUnlocks === 'function') applyPauseUnlocks(); } catch (e) {}
          refreshPauseStats();
          try { refreshPausePlayerPanel(); } catch (e) {}
          try { refreshPauseArgenPanel(); } catch (e) {}
          try {
            if (typeof window.__lagrietaRenderQuadrantInfo === 'function') {
              window.__lagrietaRenderQuadrantInfo();
            }
          } catch (e) {}
          try { refreshCraftUI(); } catch (e) {}
          try {
            if (typeof showPauseTab === 'function') showPauseTab('player');
          } catch (e) {}
          try {
            if (window.firebase && firebase.auth && firebase.apps.length && firebase.auth().currentUser) {
                updatePauseAuthUI(firebase.auth().currentUser);
            }
          } catch (e) {}
            } else {
          pauseMenu.style.display = 'none';
          setPauseStatus('');
          if (document.hasFocus()) {
               lockPointer();
          }
          try { if (window.__updatePointerHint) window.__updatePointerHint(); } catch (e) {}
      }
  }

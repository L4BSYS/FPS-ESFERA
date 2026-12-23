// js/boot/loader.js — carga por fases + fpsBoot + ensure lazy.
(function (global) {
  'use strict';

  var ROOT = document.documentElement;
  var FPS = global.FPS || (global.FPS = {});

  function mark(key, value) {
    try { ROOT.setAttribute('data-fps-' + key, value); } catch (e) {}
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(src); };
      s.onerror = function () {
        reject(new Error('[FPS loader] failed: ' + src));
      };
      (document.body || document.documentElement).appendChild(s);
    });
  }

  function loadSerial(list) {
    var i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve();
      var src = list[i++];
      return loadScript(src).then(next);
    }
    return next();
  }

  function hasQuadrantParam() {
    try { return !!(new URLSearchParams(global.location.search).get('quadrant')); }
    catch (e) { return false; }
  }

  function hasRoomParam() {
    try {
      var q = new URLSearchParams(global.location.search);
      return !!(q.get('room') || q.get('code') || q.get('join'));
    } catch (e) { return false; }
  }

  function wantsDebugGui() {
    try {
      if (global.debugMode) return true;
      return new URLSearchParams(global.location.search).get('debug') === '1';
    } catch (e) { return false; }
  }

  /** Carga (o no-op) una fase por id. */
  FPS.load = function (phaseId) {
    var man = global.FPS_MANIFEST;
    if (!man || !man.phase) {
      return Promise.reject(new Error('[FPS loader] FPS_MANIFEST missing'));
    }
    var phase = man.phase(phaseId);
    if (!phase) {
      return Promise.reject(new Error('[FPS loader] unknown phase: ' + phaseId));
    }
    if (phase._loaded) return Promise.resolve(phaseId);
    if (phase._loading) return phase._loading;
    phase._loading = loadSerial(phase.scripts || []).then(function () {
      phase._loaded = true;
      phase._loading = null;
      mark('phase-' + phaseId, 'ok');
      return phaseId;
    }).catch(function (err) {
      phase._loading = null;
      throw err;
    });
    return phase._loading;
  };

  FPS.isPhaseLoaded = function (phaseId) {
    var phase = global.FPS_MANIFEST && global.FPS_MANIFEST.phase(phaseId);
    return !!(phase && phase._loaded);
  };

  /** Fases requeridas para un level (misma lógica que ensureForLevel). */
  FPS.phasesForLevel = function (levelId, opts) {
    opts = opts || {};
    var id = String(levelId || '');
    var kind = null;
    try {
      if (typeof resolveLevelDef === 'function') {
        var def = resolveLevelDef(id);
        if (def && def.kind) kind = def.kind;
      }
    } catch (e) {}

    var needCampaign = kind === 'campaign' || kind === 'quadrant' ||
      id === 'mundo-1' || id === 'mundo-2' || id === 'mundo-3' ||
      id.indexOf('cuadrante-') === 0 || id.indexOf('mundo-') === 0;
    var needPlayground = kind === 'playground' || kind === 'tutorial' ||
      id === 'playground' || id === 'tutorial';
    var needLab = kind === 'lab' || id === 'combat_lab';
    var needNeural = !opts.skipNeural && !needLab && id !== 'tutorial' &&
      kind !== 'lab';

    var phases = [];
    if (needCampaign) phases.push('campaign');
    if (needPlayground) phases.push('playground');
    if (needLab) phases.push('lab');
    if (needNeural) phases.push('neural');
    if (global.__lagrietaQuadrantMode || hasQuadrantParam()) {
      phases.push('map', 'quadrant');
    }
    return phases;
  };

  /** true si ensureForLevel no tendría que bajar scripts. */
  FPS.phasesReadyForLevel = function (levelId, opts) {
    var phases = FPS.phasesForLevel(levelId, opts);
    for (var i = 0; i < phases.length; i++) {
      if (!FPS.isPhaseLoaded(phases[i])) return false;
    }
    return true;
  };

  /**
   * Fases necesarias para un level id / kind.
   * opts.skipNeural — menú/holdAtMenu: no bajar fauna hasta jugar de verdad.
   */
  FPS.ensureForLevel = function (levelId, opts) {
    var phases = FPS.phasesForLevel(levelId, opts);
    var chain = Promise.resolve();
    for (var i = 0; i < phases.length; i++) {
      (function (phaseId) {
        chain = chain.then(function () { return FPS.load(phaseId); });
      })(phases[i]);
    }
    return chain;
  };

  FPS.ensureOnline = function () { return FPS.load('online'); };
  FPS.ensureMap = function () { return FPS.load('map'); };

  function runBoot() {
    var bootFn = (typeof global.fpsBoot === 'function')
      ? global.fpsBoot
      : (FPS.boot || null);
    if (typeof bootFn !== 'function') {
      mark('boot', 'fail');
      throw new Error('[FPS loader] fpsBoot() missing');
    }
    bootFn();
    mark('boot', 'ok');
    try { console.info('[FPS loader] fpsBoot()'); } catch (e) {}
  }

  function ensureStartupPhases() {
    var chain = FPS.load('campaign');
    if (hasQuadrantParam() || global.__lagrietaQuadrantMode) {
      chain = chain
        .then(function () { return FPS.load('map'); })
        .then(function () { return FPS.load('quadrant'); });
    }
    if (hasRoomParam()) {
      chain = chain.then(function () { return FPS.load('online'); });
    }
    return chain;
  }

  function runAutoStart() {
    if (typeof global.fpsAutoStartSolo === 'function') {
      return Promise.resolve(global.fpsAutoStartSolo());
    }
    return Promise.resolve();
  }

  /**
   * Arranque completo: core → boot → fases de URL → auto-start.
   * No carga online/neural/playground/lab salvo URL o auto-start de nivel.
   */
  FPS.start = function () {
    var man = global.FPS_MANIFEST;
    if (!man) return Promise.reject(new Error('[FPS loader] FPS_MANIFEST missing'));
    mark('loader', 'loading');
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var coreCount = (man.phase('core') && man.phase('core').scripts || []).length;
    mark('scripts-core', String(coreCount));

    return FPS.load('core').then(function () {
      runBoot();
      return ensureStartupPhases();
    }).then(function () {
      return runAutoStart();
    }).then(function () {
      var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      mark('loader', 'ok');
      mark('load-ms', String(Math.round(t1 - t0)));
      try {
        console.info('[FPS loader] start ok in', Math.round(t1 - t0), 'ms',
          'online=', FPS.isPhaseLoaded('online'),
          'neural=', FPS.isPhaseLoaded('neural'),
          'playground=', FPS.isPhaseLoaded('playground'),
          'lab=', FPS.isPhaseLoaded('lab'));
      } catch (e) {}
    }).catch(function (err) {
      mark('loader', 'fail');
      try { console.error(err); } catch (e2) {}
      throw err;
    });
  };

  // dat.gui condicional: si el HTML no lo trajo y hace falta, avisar.
  if (wantsDebugGui() && typeof global.dat === 'undefined') {
    try { console.warn('[FPS loader] ?debug=1 pero dat.gui no está en el HTML'); } catch (e) {}
  }

  if (!global.FPS_MANIFEST) {
    mark('loader', 'fail');
    console.error('[FPS loader] load manifest.js before loader.js');
  } else {
    FPS.start().catch(function () {});
  }
})(typeof window !== 'undefined' ? window : this);

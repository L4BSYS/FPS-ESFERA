// 38-dialog.js — C · Diálogo (Contrato C §5.5)
// Motor diálogo (#dialogRoot): mensaje → opciones → feedback → flujo.
// Lectura unifica cartel / tótem lore / ficha Lore. tryOpenTotem sigue siendo dispatcher de mundo.
(function (global) {
  'use strict';

  var MASKS = { lectura: 1, hablar: 1, terminal: 1, tramite: 1 };
  var MASK_LABEL = {
    lectura: 'Lectura',
    hablar: 'Hablar',
    terminal: 'Terminal',
    tramite: 'Trámite'
  };

  var scripts = Object.create(null);
  var flags = Object.create(null);
  var values = Object.create(null); // inputs de Trámite / formularios
  var props = [];

  var open = false;
  var currentScriptId = null;
  var currentScript = null;
  var currentStepId = null;
  var currentMask = 'lectura';
  var currentProp = null;
  var currentCartelRef = null; // adapter: cartel viejo abierto por Lectura
  var currentTotemRef = null;  // PR2 prep / toggle
  var returnPause = false;
  var closeReturnTo = null;    // 'loreBig' | 'pauseArgenlandia' | null
  var closeOnClose = null;
  var ownedByLore = false;
  var closingGuard = false;
  var currentPortraitId = null; // líder: media en Lectura
  var CARTEL_SCRIPT_ID = '__cartel.live';
  var LECTURA_SCRIPT_ID = '__lectura.live';

  var rootEl = null;
  var titleEl = null;
  var maskTagEl = null;
  var bodyEl = null;
  var optionsEl = null;
  var footEl = null;

  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normalizeMask(m) {
    var key = String(m || 'lectura').toLowerCase();
    if (key === 'trámite' || key === 'tramite') return 'tramite';
    return MASKS[key] ? key : 'lectura';
  }

  function ensureDom() {
    rootEl = $('dialogRoot');
    if (!rootEl) return false;
    titleEl = $('dialogTitle');
    maskTagEl = $('dialogMaskTag');
    bodyEl = $('dialogBody');
    optionsEl = $('dialogOptions');
    footEl = $('dialogFoot');
    if (!rootEl._dlgWired) {
      rootEl._dlgWired = true;
      var closeBtn = $('dialogCloseBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () { closeDialog(); });
      }
      var backdrop = rootEl.querySelector('.dlg-backdrop');
      if (backdrop) {
        backdrop.addEventListener('click', function () { closeDialog(); });
      }
    }
    return true;
  }

  function toast(text) {
    if (!text) return;
    try {
      if (typeof lvToast === 'function') { lvToast(String(text)); return; }
      if (typeof showPlacementMessage === 'function') { showPlacementMessage(String(text)); return; }
    } catch (e) {}
    try { console.log('[dialog]', text); } catch (e2) {}
  }

  function applyFeedback(fb) {
    if (!fb || typeof fb !== 'object') return;
    if (fb.toast) toast(fb.toast);
    if (fb.flag) flags[String(fb.flag)] = true;
    if (fb.clearFlag) delete flags[String(fb.clearFlag)];
  }

  function runAction(action) {
    if (!action) return;
    try {
      if (action === 'openWallet' || action === 'openDni') {
        if (typeof LaGrietaWallet !== 'undefined') {
          if (LaGrietaWallet.open) LaGrietaWallet.open();
          if (action === 'openDni' && LaGrietaWallet.openDni) LaGrietaWallet.openDni();
        }
        return;
      }
      if (String(action).indexOf('openMarket') === 0) {
        var mk = String(action);
        var faction = mk.indexOf(':') >= 0 ? mk.slice(mk.indexOf(':') + 1) : '';
        if (typeof LaGrietaMarket !== 'undefined' && LaGrietaMarket.open) {
          LaGrietaMarket.open(faction);
        } else if (typeof openMarket === 'function') {
          openMarket(faction);
        }
      }
    } catch (e) {}
  }

  function register(id, script) {
    if (!id || !script || !script.steps) return false;
    scripts[String(id)] = script;
    return true;
  }

  function getScript(id) {
    return scripts[String(id)] || null;
  }

  function hasFlag(flag) {
    return !!flags[String(flag)];
  }

  function clearFlags() {
    flags = Object.create(null);
  }

  function getValue(id) {
    return values[String(id)];
  }

  function getValues() {
    return Object.assign({}, values);
  }

  function setValue(id, val) {
    if (id == null || id === '') return;
    values[String(id)] = val == null ? '' : String(val);
  }

  function clearValues() {
    values = Object.create(null);
  }

  function isOpen() { return !!open; }

  function interpolateText(text) {
    return String(text == null ? '' : text).replace(/\{\{(\w+)\}\}/g, function (_, id) {
      return values[id] != null ? String(values[id]) : '';
    });
  }

  function resolveStart(script, opts) {
    opts = opts || {};
    if (opts.step) return opts.step;
    var rules = script && script.startWhen;
    if (Array.isArray(rules)) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r && r.flag && hasFlag(r.flag) && r.step) return r.step;
      }
    }
    if (typeof script.start === 'function') {
      try { return script.start(flags, values) || 'start'; } catch (e) { return 'start'; }
    }
    return script.start || 'start';
  }

  function collectInputs(step) {
    var out = Object.create(null);
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (!inp || !inp.id) continue;
      var el = document.getElementById('dlg-input-' + inp.id);
      var raw = el ? String(el.value || '').trim() : '';
      out[inp.id] = raw;
    }
    return out;
  }

  function validateInputs(step, collected) {
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (!inp || !inp.id) continue;
      var required = inp.required !== false; // por defecto obligatorio
      if (required && !(collected[inp.id] && String(collected[inp.id]).length)) {
        return { ok: false, message: inp.requiredMessage || ('Completá: ' + (inp.label || inp.id)) };
      }
      if (inp.minLength && collected[inp.id] &&
          String(collected[inp.id]).length < inp.minLength) {
        return { ok: false, message: inp.requiredMessage || ('Mínimo ' + inp.minLength + ' caracteres') };
      }
    }
    return { ok: true };
  }

  function renderInputsHtml(step) {
    var list = step && Array.isArray(step.inputs) ? step.inputs : [];
    if (!list.length) return '';
    return list.map(function (inp) {
      if (!inp || !inp.id) return '';
      var id = 'dlg-input-' + inp.id;
      var label = esc(inp.label || inp.id);
      var ph = esc(inp.placeholder || '');
      var prev = values[inp.id] != null ? esc(values[inp.id]) : '';
      var kind = inp.kind === 'textarea' ? 'textarea' : 'text';
      if (kind === 'textarea') {
        return '<label class="dlg-field">' +
          '<span class="dlg-field-label">' + label + '</span>' +
          '<textarea id="' + id + '" class="dlg-input" rows="3" placeholder="' + ph + '">' + prev + '</textarea>' +
          '</label>';
      }
      return '<label class="dlg-field">' +
        '<span class="dlg-field-label">' + label + '</span>' +
        '<input id="' + id + '" class="dlg-input" type="text" placeholder="' + ph + '" value="' + prev + '" autocomplete="off" />' +
        '</label>';
    }).join('');
  }

  function closeOtherOverlays(opts) {
    opts = opts || {};
    try {
      if (typeof cartelOpen !== 'undefined' && cartelOpen && typeof toggleCartel === 'function') {
        toggleCartel(false);
      }
    } catch (e) {}
    try {
      if (typeof totemOpen !== 'undefined' && totemOpen && typeof toggleTotem === 'function') {
        toggleTotem(false);
      }
    } catch (e) {}
    try {
      if (typeof invOpen !== 'undefined' && invOpen && typeof toggleInventory === 'function') {
        toggleInventory();
      }
    } catch (e) {}
    try {
      if (typeof marketOpen !== 'undefined' && marketOpen && typeof closeMarket === 'function') {
        closeMarket();
      }
    } catch (eMkt) {}
    // No cerrar ficha Lore si esta Lectura la posee (PR1).
    if (opts.skipLoreText) return;
    try {
      if (typeof LaGrietaLore !== 'undefined' && LaGrietaLore.isModalOpen && LaGrietaLore.isModalOpen()) {
        LaGrietaLore.closeText();
      }
    } catch (e) {}
  }

  function beginPause() {
    var pauseShown = false;
    try {
      pauseShown = typeof pauseMenu !== 'undefined' && pauseMenu &&
        pauseMenu.style.display !== 'none' && pauseMenu.style.display !== '';
    } catch (e) {}
    if (pauseShown) {
      returnPause = true;
      try { pauseMenu.style.display = 'none'; } catch (e2) {}
      try { isGamePaused = true; } catch (e3) {}
      try { document.exitPointerLock(); } catch (e4) {}
      return;
    }
    returnPause = false;
    if (typeof beginModalPause === 'function') beginModalPause();
    else {
      try { isGamePaused = true; } catch (e5) {}
      try { document.exitPointerLock(); } catch (e6) {}
    }
  }

  function endPause() {
    if (returnPause) {
      returnPause = false;
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
      } catch (e) {}
      return;
    }
    if (typeof endModalPause === 'function') endModalPause();
    else {
      try { isGamePaused = false; } catch (e2) {}
      try { if (typeof lockPointer === 'function') lockPointer(); } catch (e3) {}
    }
  }

  function applyCloseReturn(ret) {
    if (ret === 'loreBig') {
      try { isGamePaused = true; } catch (e) {}
      return;
    }
    if (ret === 'pauseArgenlandia') {
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) {
          pauseMenu.style.display = 'flex';
          isGamePaused = true;
        }
        if (typeof showPauseTab === 'function') showPauseTab('argenlandia');
      } catch (e2) {}
      return;
    }
    endPause();
  }

  function setOverLoreClass(on) {
    if (!ensureDom() || !rootEl) return;
    if (on) rootEl.classList.add('dlg-over-lore');
    else rootEl.classList.remove('dlg-over-lore');
  }

  function messageLines(step) {
    if (!step) return [];
    if (Array.isArray(step.message)) {
      return step.message.map(function (l) { return String(l == null ? '' : l); });
    }
    if (step.message != null) return [String(step.message)];
    if (Array.isArray(step.lines)) {
      return step.lines.map(function (l) { return String(l == null ? '' : l); });
    }
    return [];
  }

  function renderStep(stepId) {
    if (!ensureDom() || !currentScript) return;
    var step = currentScript.steps[stepId];
    if (!step) {
      closeDialog();
      return;
    }
    currentStepId = stepId;
    currentMask = normalizeMask(step.mask || currentScript.mask || currentMask);

    rootEl.setAttribute('data-mask', currentMask);
    rootEl.setAttribute('aria-hidden', 'false');
    rootEl.classList.add('is-open');
    rootEl.style.display = 'block';

    if (titleEl) {
      titleEl.textContent = step.title || currentScript.title || MASK_LABEL[currentMask] || 'Diálogo';
    }
    if (maskTagEl) maskTagEl.textContent = MASK_LABEL[currentMask] || currentMask;

    var lines = messageLines(step);
    if (bodyEl) {
      var html = '';
      if (currentPortraitId && typeof LaGrietaLeaderPortraits !== 'undefined' &&
          LaGrietaLeaderPortraits.makePortraitCanvas) {
        try {
          var pc = LaGrietaLeaderPortraits.makePortraitCanvas(currentPortraitId, 5);
          if (pc) {
            pc.className = 'dlg-portrait';
            pc.setAttribute('aria-hidden', 'true');
            html += '<div class="dlg-portrait-wrap"></div>';
          }
        } catch (ePort) {}
      }
      html += lines.map(function (l) {
        return '<div class="dlg-line">' + esc(interpolateText(l)) + '</div>';
      }).join('');
      html += renderInputsHtml(step);
      bodyEl.innerHTML = html;
      if (currentPortraitId && typeof LaGrietaLeaderPortraits !== 'undefined' &&
          LaGrietaLeaderPortraits.makePortraitCanvas) {
        try {
          var wrap = bodyEl.querySelector('.dlg-portrait-wrap');
          if (wrap) {
            var canvas = LaGrietaLeaderPortraits.makePortraitCanvas(currentPortraitId, 5);
            if (canvas) {
              canvas.className = 'dlg-portrait';
              wrap.appendChild(canvas);
            }
          }
        } catch (ePort2) {}
      }
    }

    var opts = Array.isArray(step.options) ? step.options : [];
    if (optionsEl) {
      optionsEl.innerHTML = '';
      if (opts.length === 0) {
        // Caso mínimo = solo lectura: un botón Cerrar.
        var alone = document.createElement('button');
        alone.type = 'button';
        alone.className = 'dlg-opt';
        alone.textContent = step.closeLabel || 'Cerrar';
        alone.addEventListener('click', function () {
          applyFeedback(step.feedback);
          closeDialog();
        });
        optionsEl.appendChild(alone);
      } else {
        opts.forEach(function (opt, idx) {
          if (!opt) return;
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dlg-opt';
          btn.textContent = String(opt.label != null ? opt.label : ('Opción ' + (idx + 1)));
          btn.addEventListener('click', function () { choose(idx); });
          optionsEl.appendChild(btn);
        });
      }
    }

    if (footEl) {
      footEl.innerHTML = '';
      var hint = document.createElement('div');
      hint.className = 'dlg-hint';
      if (step.inputs && step.inputs.length) {
        hint.textContent = 'Completá el campo · ESC cierra';
      } else if (opts.length > 0) {
        hint.textContent = 'ESC cierra · clic elige';
      } else {
        hint.textContent = 'ESC cierra';
      }
      footEl.appendChild(hint);
    }

    // Foco al primer input (Trámite).
    try {
      if (step.inputs && step.inputs[0] && step.inputs[0].id) {
        var focusEl = document.getElementById('dlg-input-' + step.inputs[0].id);
        if (focusEl && typeof focusEl.focus === 'function') focusEl.focus();
      }
    } catch (eFocus) {}
  }

  function openDialog(scriptId, opts) {
    opts = opts || {};
    var script = getScript(scriptId);
    if (!script) {
      try { console.warn('[dialog] script missing:', scriptId); } catch (e) {}
      return false;
    }
    if (!ensureDom()) return false;

    if (open && currentScriptId === String(scriptId) && !opts.force) {
      closeDialog();
      return true;
    }
    if (open) closeDialog();

    closeOtherOverlays({ skipLoreText: !!opts.skipLoreText });
    closeReturnTo = opts.returnTo || null;
    closeOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    ownedByLore = !!opts.ownedByLore;

    if (closeReturnTo === 'loreBig') {
      returnPause = false;
      try { isGamePaused = true; } catch (e0) {}
      setOverLoreClass(true);
    } else if (closeReturnTo === 'pauseArgenlandia') {
      returnPause = false;
      setOverLoreClass(false);
      try {
        if (typeof pauseMenu !== 'undefined' && pauseMenu) pauseMenu.style.display = 'none';
      } catch (e1) {}
      try { isGamePaused = true; } catch (e2) {}
      try { document.exitPointerLock(); } catch (e3) {}
    } else {
      setOverLoreClass(false);
      beginPause();
    }

    currentScriptId = String(scriptId);
    currentScript = script;
    currentProp = opts.prop || null;
    currentMask = normalizeMask(opts.mask || script.mask || 'lectura');
    open = true;
    try { global.openModal = 'dialog'; } catch (e4) {}

    var startId = resolveStart(script, opts);
    renderStep(startId);
    return true;
  }

  function closeDialog() {
    if (!open || closingGuard) return;
    closingGuard = true;
    open = false;
    currentScriptId = null;
    currentScript = null;
    currentStepId = null;
    currentProp = null;
    currentCartelRef = null;
    currentTotemRef = null;
    currentPortraitId = null;
    var ret = closeReturnTo;
    var cb = closeOnClose;
    closeReturnTo = null;
    closeOnClose = null;
    ownedByLore = false;
    if (rootEl) {
      rootEl.classList.remove('is-open');
      rootEl.classList.remove('dlg-over-lore');
      rootEl.style.display = 'none';
      rootEl.setAttribute('aria-hidden', 'true');
    }
    try {
      if (global.openModal === 'dialog') global.openModal = null;
    } catch (e) {}
    try { applyCloseReturn(ret); } catch (e2) {}
    try { if (typeof cb === 'function') cb(); } catch (e3) {}
    closingGuard = false;
  }

  // Lectura genérica (Lore ficha, cartel, tótem lore). Ephemeral script.
  function openLectura(opts) {
    opts = opts || {};
    if (!ensureDom()) return false;
    var title = opts.title != null ? String(opts.title) : 'Lectura';
    var raw = opts.lines != null ? opts.lines : opts.message;
    var lines;
    if (Array.isArray(raw)) {
      lines = raw.map(function (l) { return String(l == null ? '' : l); });
    } else if (raw != null) {
      lines = [String(raw)];
    } else {
      lines = ['(Sin texto)'];
    }
    var flagId = opts.flag ? String(opts.flag) : null;
    var portraitId = opts.portraitId ||
      (opts.prop && opts.prop.cartelRef && opts.prop.cartelRef.portraitId) ||
      null;
    currentPortraitId = portraitId || null;
    register(LECTURA_SCRIPT_ID, {
      mask: 'lectura',
      title: title,
      start: 'start',
      steps: {
        start: {
          title: title,
          message: lines,
          options: [],
          closeLabel: opts.closeLabel || 'Cerrar',
          feedback: flagId ? { flag: flagId } : null
        }
      }
    });
    return openDialog(LECTURA_SCRIPT_ID, {
      force: true,
      mask: 'lectura',
      returnTo: opts.returnTo || null,
      onClose: opts.onClose || null,
      ownedByLore: !!opts.ownedByLore,
      skipLoreText: !!opts.ownedByLore || !!opts.skipLoreText,
      prop: opts.prop || null
    });
  }

  // Adapter: cartel viejo → Lectura.
  function openFromCartel(ref, opts) {
    opts = opts || {};
    if (!ref) return false;
    if (!ensureDom()) return false;

    if (open && currentCartelRef === ref && !opts.force) {
      closeDialog();
      return true;
    }

    var block = (ref.detail && ref.detail.length)
      ? ref.detail
      : (ref.lines || []);
    var lines = (Array.isArray(block) ? block : []).map(function (l) {
      return String(l == null ? '' : l);
    });
    if (!lines.length) lines = ['(Cartel vacío)'];

    var title = ref.loreTitle || 'Cartel';
    var flagId = ref.loreId ? ('cartel_' + ref.loreId) : null;
    var userOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    try {
      if (ref.loreId && typeof LaGrietaLore !== 'undefined' && LaGrietaLore.notifyCartelOpened) {
        LaGrietaLore.notifyCartelOpened(ref);
      }
    } catch (e) {}

    var ok = openLectura({
      title: title,
      lines: lines,
      flag: flagId,
      force: true,
      portraitId: ref.portraitId || null,
      prop: { dialogId: LECTURA_SCRIPT_ID, cartelRef: ref, mask: 'lectura' },
      onClose: function () {
        currentCartelRef = null;
        currentPortraitId = null;
        if (userOnClose) try { userOnClose(); } catch (e2) {}
      }
    });
    if (ok) currentCartelRef = ref;
    return ok;
  }

  // Adapter: tótem de solo-lectura → Lectura. No absorber zone_switch / ancla / onActivate.
  function openFromTotem(tb, opts) {
    opts = opts || {};
    if (!tb) return false;
    if (!ensureDom()) return false;

    if (open && currentTotemRef === tb && !opts.force) {
      closeDialog();
      return true;
    }

    var block = (tb.detail && tb.detail.length) ? tb.detail : (tb.lines || []);
    var lines = (Array.isArray(block) ? block : []).map(function (l) {
      return String(l == null ? '' : l);
    });
    if (!lines.length) lines = ['(Tótem sin texto)'];

    var title = '🗿 Tótem';
    if (tb.role === 'key') title = '🗿 Tótem puzzle';
    else if (tb.role === 'faction_anchor') title = '🏴 Ancla de facción';

    var userOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    var ok = openLectura({
      title: title,
      lines: lines,
      force: true,
      prop: { dialogId: LECTURA_SCRIPT_ID, totemRef: tb, mask: 'lectura' },
      onClose: function () {
        currentTotemRef = null;
        if (userOnClose) try { userOnClose(); } catch (e2) {}
      }
    });
    if (ok) currentTotemRef = tb;
    return ok;
  }

  function getCurrentCartelRef() {
    return currentCartelRef;
  }

  function getCurrentTotemRef() {
    return currentTotemRef;
  }

  function isOwnedByLore() {
    return !!ownedByLore;
  }

  function choose(index) {
    if (!open || !currentScript || currentStepId == null) return false;
    var step = currentScript.steps[currentStepId];
    if (!step) return false;
    var opts = Array.isArray(step.options) ? step.options : [];
    var opt = opts[index];
    if (!opt) return false;

    // Rellenar: recolectar inputs si el paso tiene campos (siempre guardar lo tipeado).
    if (step.inputs && step.inputs.length) {
      var collected = collectInputs(step);
      Object.keys(collected).forEach(function (k) { setValue(k, collected[k]); });
      if (opt.requireInputs) {
        var check = validateInputs(step, collected);
        if (!check.ok) {
          toast(check.message || 'Completá el formulario');
          return false;
        }
      }
    }

    applyFeedback(opt.feedback || null);
    applyFeedback(step.feedbackOnChoose || null);

    var action = opt.action || (opt.feedback && opt.feedback.action) || null;
    var next = opt.next;
    if (next == null || next === '' || next === 'end' || next === 'fin' || next === false) {
      applyFeedback(opt.feedbackClose || null);
      closeDialog();
      if (action) runAction(action);
      return true;
    }
    if (!currentScript.steps[next]) {
      toast('Fin del diálogo');
      closeDialog();
      if (action) runAction(action);
      return true;
    }
    renderStep(next);
    if (action) runAction(action);
    return true;
  }

  // —— Props in-world ——
  function makeFaceTexture(lines, accent) {
    var cols = Array.isArray(lines) ? lines.slice(0, 5).map(function (l) {
      return String(l == null ? '' : l);
    }) : ['Diálogo'];
    var w = 512, h = 320;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = accent === 'hablar' ? '#1a2430' : '#2a2218';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent === 'hablar' ? '#5a9ab8' : '#c4a574';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f0e2c0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px VT323, "Courier New", monospace';
    var padX = 40;
    var top = 70;
    var bottom = h - 70;
    var span = Math.max(1, cols.length - 1);
    for (var i = 0; i < cols.length; i++) {
      var y = cols.length === 1 ? h / 2 : top + (bottom - top) * (i / span);
      ctx.fillText(cols[i], padX, y, w - padX * 2);
    }
    ctx.fillStyle = accent === 'hablar' ? '#7ad4ff' : '#a89070';
    ctx.font = 'bold 28px VT323, "Courier New", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('E · diálogo', w - 28, h - 28);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function placeProp(opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene) return null;
    var dialogId = opts.dialogId || opts.scriptId;
    if (!dialogId || !getScript(dialogId)) {
      try { console.warn('[dialog] placeProp: script missing', dialogId); } catch (e) {}
      return null;
    }
    var mask = normalizeMask(opts.mask || getScript(dialogId).mask || 'lectura');
    var x = typeof opts.x === 'number' ? opts.x : 0;
    var z = typeof opts.z === 'number' ? opts.z : 0;
    var y = typeof opts.y === 'number' ? opts.y : 0;
    var rotY = typeof opts.rotY === 'number' ? opts.rotY : 0;
    var prompt = opts.prompt || (mask === 'hablar' ? '[E] Hablar' : '[E] Leer');
    var faceLines = opts.face || getScript(dialogId).face || [getScript(dialogId).title || 'Diálogo'];

    var g = new THREE.Group();
    var ref = {
      dialogId: String(dialogId),
      mask: mask,
      mesh: g,
      prompt: prompt,
      pos: new THREE.Vector3(x, y, z)
    };

    if (mask === 'hablar') {
      // NPC mock: cápsula + placa
      // Oleada 5: body / skin / paper-sign
      var bodyMat = materialCloneFromToken('faction-blue-world', { roughness: 0.7, metalness: 0.1 });
      bodyMat.emissive.setHex(identityTint('faction-blue-world', 0x102030));
      bodyMat.emissiveIntensity = 0.35;
      var torsoGeo = THREE.CapsuleGeometry
        ? new THREE.CapsuleGeometry(0.35, 0.9, 4, 8)
        : new THREE.CylinderGeometry(0.35, 0.38, 1.5, 10);
      var torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.y = 1.05;
      torso.castShadow = true;
      g.add(torso);
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        materialFromToken('skin', { roughness: 0.85 })
      );
      head.position.y = 1.95;
      head.castShadow = true;
      g.add(head);
      var tex = makeFaceTexture(faceLines, 'hablar');
      var plateMat = materialCloneFromToken('paper-sign', { roughness: 0.7 });
      plateMat.map = tex;
      plateMat.emissive.setHex(identityTint('faction-blue-world', 0x0a2030));
      plateMat.emissiveIntensity = 0.2;
      var plate = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.7),
        plateMat
      );
      plate.position.set(0, 2.55, 0.2);
      g.add(plate);
      ref.texture = tex;
    } else {
      // Lectura / terminal / trámite: LOOK cartel near (plaza cerca; sin LOD root huérfano).
      var usedLookCartel = false;
      try {
        var lookC = null;
        if (typeof meshPropFromLook === 'function') lookC = meshPropFromLook('cartel');
        if (!lookC && typeof meshNearFromLook === 'function') lookC = meshNearFromLook('cartel');
        if (lookC) {
          usedLookCartel = true;
          if (typeof adoptLookPropInto === 'function') adoptLookPropInto(lookC, g);
          else {
            while (lookC.children.length) {
              var ch = lookC.children[0];
              lookC.remove(ch);
              g.add(ch);
            }
            if (lookC.userData && lookC.userData.collideMesh) {
              g.userData.collideMesh = lookC.userData.collideMesh;
            }
          }
          var toRm = [];
          g.traverse(function (o) {
            if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' &&
                !(o.userData && o.userData.lookCollider)) toRm.push(o);
          });
          toRm.forEach(function (o) { if (o.parent) o.parent.remove(o); });
          var texL = makeFaceTexture(faceLines, mask);
          var faceMatL = materialCloneFromToken('paper-sign', { roughness: 0.75 });
          faceMatL.map = texL;
          faceMatL.emissive.setHex(identityTint('wood-prop', 0x1a1510));
          faceMatL.emissiveIntensity = 0.25;
          var faceL = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.72), faceMatL);
          faceL.position.set(0, 1.45, 0.07);
          g.add(faceL);
          ref.texture = texL;
          g.userData.lookId = 'cartel';
        }
      } catch (eLookHub) { usedLookCartel = false; }

      if (!usedLookCartel) {
        // Fallback oleada 5: poste + placa
        var frameMat = materialFromToken('wood-prop', { roughness: 0.88 });
        var poleMat = materialFromToken('wood-prop', { roughness: 0.9 });
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), poleMat);
        pole.position.set(0, 0.75, -0.12);
        pole.castShadow = true;
        g.add(pole);
        var base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 10), frameMat);
        base.position.set(0, 0.05, -0.12);
        g.add(base);
        var width = 1.6, height = 1.0;
        var plateY = 1.55;
        var frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, height + 0.1, 0.07), frameMat);
        frame.position.set(0, plateY, 0);
        frame.castShadow = true;
        g.add(frame);
        var tex = makeFaceTexture(faceLines, mask);
        var faceMat = materialCloneFromToken('paper-sign', { roughness: 0.75 });
        faceMat.map = tex;
        faceMat.emissive.setHex(identityTint('wood-prop', 0x1a1510));
        faceMat.emissiveIntensity = 0.25;
        var face = new THREE.Mesh(
          new THREE.PlaneGeometry(width, height),
          faceMat
        );
        face.position.set(0, plateY, 0.04);
        g.add(face);
        ref.texture = tex;
      }
    }

    g.position.set(x, y, z);
    g.rotation.y = rotY;
    g.name = 'DialogProp';
    g.isStatic = true;
    g.userData.isDialogProp = true;
    g.userData.dialogRef = ref;
    g.userData.solid = true;
    try {
      g.updateMatrixWorld(true);
      g.userData.worldBoundingBox = new THREE.Box3().setFromObject(g, true);
    } catch (e) {}

    scene.add(g);
    if (typeof collidableObjects !== 'undefined' && collidableObjects.indexOf(g) === -1) {
      collidableObjects.push(g);
    }
    props.push(ref);
    return ref;
  }

  function clearProps() {
    if (open) closeDialog();
    props.slice().forEach(function (p) {
      try {
        if (!p || !p.mesh) return;
        scene.remove(p.mesh);
        var i = collidableObjects.indexOf(p.mesh);
        if (i > -1) collidableObjects.splice(i, 1);
        if (p.texture) p.texture.dispose();
        p.mesh.traverse(function (o) {
          if (o.material) {
            if (o.material.map) o.material.map.dispose();
            o.material.dispose();
          }
          if (o.geometry) o.geometry.dispose();
        });
      } catch (e) {}
    });
    props.length = 0;
  }

  function rayHitProp(maxDist) {
    if (typeof camera === 'undefined' || !camera || !props.length) return null;
    var dist = typeof maxDist === 'number' ? maxDist : 4.2;
    var o = new THREE.Vector3();
    camera.getWorldPosition(o);
    var d = camera.getWorldDirection(new THREE.Vector3());
    var ray = new THREE.Raycaster(o, d, 0.1, dist);
    var hits = ray.intersectObjects(props.map(function (p) { return p.mesh; }), true);
    for (var i = 0; i < hits.length; i++) {
      var node = hits[i].object;
      while (node) {
        if (node.userData && node.userData.dialogRef) return node.userData.dialogRef;
        node = node.parent;
      }
    }
    return null;
  }

  function tryOpenDialog() {
    var ref = rayHitProp(4.2);
    if (!ref) return false;
    return openDialog(ref.dialogId, { prop: ref, mask: ref.mask });
  }

  function dialogLookPrompt() {
    var ref = rayHitProp(4.2);
    if (!ref) return '';
    return ref.prompt || '[E] Diálogo';
  }

  // —— Capital hub §5.4 (plaza: mismos slots, copy por facción) ——
  // Relativo al cartel de bienvenida (cx, cz). En capital la plaza vive
  // delante del municipio (getGovCapitalLayout); 34-host puede pasar slots.
  // Default: una fila frente a la puerta (mismo Z), mirando al sur.
  var HUB_SLOTS = {
    ventanilla: { dx: -5.2, dz: 3.2, rotY: 0 },
    npc: { dx: 2.6, dz: 3.2, rotY: 0 },
    puesto: { dx: 5.2, dz: 3.2, rotY: 0 }
  };

  var HUB_PACKS = {
    peronia: {
      key: 'peronia',
      capital: 'Conurbano Profundo',
      ventanilla: {
        face: ['Municipalidad', 'Conurbano', 'E · trámite'],
        title: 'Ventanilla · Municipalidad',
        prompt: '[E] Ventanilla',
        ask: 'Pasá. Dejá un dato de plaza (apodo / motivo) y confirmá el trámite.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. reclamo cable / apodo',
        done: 'Anotado en el libro. Sin cola digital todavía — esto es Conurbano Profundo.',
        toast: 'Trámite Conurbano OK'
      },
      npc: {
        face: ['Vecino', '¿Todo bien?', 'E · charlar'],
        title: 'Vecino del Conurbano',
        prompt: '[E] Hablar',
        hola: 'Che, bienvenido al Conurbano Profundo. Acá la plaza siempre tiene gente. ¿Qué necesitás?',
        mirar: 'El ancla del medio es lo nuestro. Las puertas llevan a pelear tiles. La ventanilla atiende trámites.',
        laburo: 'Laburo formal después. Por ahora mirá, charlá y defendé la casa.',
        toast: 'Charla en el Conurbano'
      },
      puesto: {
        face: ['Feria Peronia', 'Peronios', 'E · mercado'],
        title: 'Mercado · Feria Peronia',
        prompt: '[E] Mercado',
        boot: ['> Feria Peronia (Conurbano)', '> moneda local: Peronio (₱)', '> comprá, vendé recursos y mejorá tu equipo'],
        toast: 'Mercado Peronia'
      }
    },
    chetoslovakia: {
      key: 'chetoslovakia',
      capital: 'Cheto Hills',
      ventanilla: {
        face: ['Consulado', 'Cheto Hills', 'E · trámite'],
        title: 'Ventanilla · Consulado',
        prompt: '[E] Ventanilla',
        ask: 'Buenos días. Complete el campo de plaza y confirme. También puede ver su DNI.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. amenities / consulta',
        done: 'Quedó registrado. Preferente o no, el sistema es el mismo.',
        toast: 'Trámite Cheto Hills OK'
      },
      npc: {
        face: ['Conserje', '¿Amenities?', 'E · charlar'],
        title: 'Conserje de Cheto Hills',
        prompt: '[E] Hablar',
        hola: 'Bienvenido a Cheto Hills. Mantengamos el orden. ¿En qué lo ayudo?',
        mirar: 'Vidrio, fila y ancla cuidada. Las puertas son para el territorio; la plaza, para trámites.',
        laburo: 'El cowork / laburo llega después. Hoy: ventanilla y paseo.',
        toast: 'Charla en Cheto Hills'
      },
      puesto: {
        face: ['Boutique', 'Chetodólares', 'E · mercado'],
        title: 'Mercado · Boutique Cheto Hills',
        prompt: '[E] Mercado',
        boot: ['> Boutique Cheto Hills', '> moneda local: Chetodólar (C$)', '> stock premium, mejoras y trueque de recursos'],
        toast: 'Mercado Chetoslovakia'
      }
    },
    franjaDegrassa: {
      key: 'franjaDegrassa',
      capital: 'Villa Esperanza',
      ventanilla: {
        face: ['Junta', 'Esperanza', 'E · trámite'],
        title: 'Ventanilla · Junta vecinal',
        prompt: '[E] Ventanilla',
        ask: 'Pasá. Anotá un dato de plaza (apodo / motivo) y confirmá. O mirá el DNI.',
        inputLabel: 'Dato de plaza',
        inputPh: 'ej. queja al cable / apodo',
        done: 'Listo, quedó en la carpeta de la junta. Sin economía todavía.',
        toast: 'Trámite Villa Esperanza OK'
      },
      npc: {
        face: ['Portero', '¿Todo piola?', 'E · charlar'],
        title: 'Portero de Villa Esperanza',
        prompt: '[E] Hablar',
        hola: 'Ey. Primera vez en Esperanza, ¿no? Acá sobrevivimos con estilo. ¿Qué buscás?',
        mirar: 'Ancla al medio, puertas a pelear tiles, ventanilla de la junta. La feria compra recursos del afuera y vende mejoras.',
        laburo: 'El taller llega. Por ahora mirá la plaza y bancá el barrio.',
        toast: 'Charla en Villa Esperanza'
      },
      puesto: {
        face: ['Trueque', 'Grassos', 'E · mercado'],
        title: 'Mercado · Trueque Villa Esperanza',
        prompt: '[E] Mercado',
        boot: ['> Trueque Villa Esperanza', '> moneda local: Grasso (G$)', '> traé recursos del afuera y canjeá por mejoras'],
        toast: 'Mercado Franja'
      }
    }
  };

  function normalizeHubFaction(key) {
    if (!key) return null;
    var k = String(key);
    if (HUB_PACKS[k]) return k;
    try {
      if (global.LaGrietaFactions && global.LaGrietaFactions.normalize) {
        var n = global.LaGrietaFactions.normalize(k);
        if (HUB_PACKS[n]) return n;
      }
    } catch (e) {}
    return null;
  }

  function capitalFactionFor(quadrantId, placeId) {
    var caps = null;
    try {
      caps = global.LaGrietaFactions && global.LaGrietaFactions.FACTION_CAPITALS;
    } catch (e) { caps = null; }
    if (!caps) return null;
    var found = null;
    Object.keys(caps).forEach(function (k) {
      if (found) return;
      var c = caps[k];
      if (!c) return;
      if (quadrantId && c.quadrant === quadrantId) found = k;
      else if (placeId && c.place === placeId) found = k;
    });
    return normalizeHubFaction(found);
  }

  function registerHubScriptsFor(factionKey) {
    var pack = HUB_PACKS[factionKey];
    if (!pack) return false;
    var v = pack.ventanilla;
    var n = pack.npc;
    var p = pack.puesto;
    var fk = pack.key;

    var okFlag = 'hub_ventanilla_ok_' + fk;
    register('hub.ventanilla.' + fk, {
      mask: 'tramite',
      title: v.title,
      face: v.face,
      start: 'form',
      startWhen: [{ flag: okFlag, step: 'archivo' }],
      steps: {
        form: {
          message: v.ask,
          inputs: [
            {
              id: 'plaza_tag',
              label: v.inputLabel || 'Dato de plaza',
              kind: 'text',
              required: true,
              minLength: 2,
              placeholder: v.inputPh || '…',
              requiredMessage: 'Escribí al menos 2 caracteres'
            }
          ],
          options: [
            {
              label: 'Confirmar trámite',
              next: 'hecho',
              requireInputs: true,
              feedback: { toast: v.toast, flag: okFlag }
            },
            {
              label: 'Ver DNI (billetera)',
              next: null,
              action: 'openDni',
              feedback: { flag: 'hub_ventanilla_dni_' + fk }
            },
            { label: 'Cancelar', next: null }
          ]
        },
        hecho: {
          message: [v.done, 'Anotaste: {{plaza_tag}}'],
          options: [
            { label: 'Ver DNI', next: null, action: 'openDni' },
            { label: 'Cerrar', next: null }
          ]
        },
        archivo: {
          message: [
            'Carpeta de plaza lista.',
            'Último dato: {{plaza_tag}}',
            'Podés ver el DNI o rehacer el trámite.'
          ],
          options: [
            { label: 'Ver DNI', next: null, action: 'openDni' },
            {
              label: 'Rehacer trámite',
              next: 'form',
              feedback: { clearFlag: okFlag }
            },
            { label: 'Cerrar', next: null }
          ]
        }
      }
    });

    register('hub.npc.' + fk, {
      mask: 'hablar',
      title: n.title,
      face: n.face,
      start: 'hola',
      steps: {
        hola: {
          message: n.hola,
          options: [
            { label: 'Solo miro la plaza.', next: 'mirar', feedback: { toast: n.toast } },
            { label: '¿Hay laburo?', next: 'laburo', feedback: { flag: 'hub_asked_laburo_' + fk } },
            { label: 'Chau.', next: null, feedback: { toast: 'Chau' } }
          ]
        },
        mirar: {
          message: n.mirar,
          options: [
            { label: 'Gracias.', next: null, feedback: { flag: 'hub_spoke_npc_' + fk, toast: n.toast } },
            { label: '¿Y el laburo?', next: 'laburo' }
          ]
        },
        laburo: {
          message: n.laburo,
          options: [
            { label: 'Entendido.', next: null, feedback: { flag: 'hub_spoke_npc_' + fk, toast: n.toast } },
            { label: 'Volver', next: 'hola' }
          ]
        }
      }
    });

    register('hub.puesto.' + fk, {
      mask: 'terminal',
      title: p.title,
      face: p.face,
      start: 'boot',
      steps: {
        boot: {
          message: p.boot,
          options: [
            {
              label: '[1] abrir mercado',
              next: null,
              action: 'openMarket:' + fk,
              feedback: { flag: 'hub_puesto_ok_' + fk, toast: p.toast }
            },
            { label: '[2] salir', next: null, feedback: { toast: p.toast } }
          ]
        }
      }
    });
    return true;
  }

  function registerAllHubScripts() {
    Object.keys(HUB_PACKS).forEach(function (k) { registerHubScriptsFor(k); });
  }

  /** Adjunta un mesh ya colocado (casa/mercado) al raycast de diálogo. */
  function attachPropMesh(mesh, opts) {
    opts = opts || {};
    if (!mesh) return null;
    var dialogId = opts.dialogId || opts.scriptId;
    if (!dialogId) return null;
    if (!getScript(dialogId)) {
      try { console.warn('[dialog] attachPropMesh: script missing', dialogId); } catch (e) {}
    }
    var mask = normalizeMask(opts.mask || (getScript(dialogId) && getScript(dialogId).mask) || 'lectura');
    var ref = {
      dialogId: String(dialogId),
      mask: mask,
      mesh: mesh,
      prompt: opts.prompt || '[E] Diálogo',
      pos: mesh.position ? mesh.position.clone() : new THREE.Vector3()
    };
    mesh.userData.isDialogProp = true;
    mesh.userData.dialogRef = ref;
    mesh.userData.solid = true;
    props.push(ref);
    return ref;
  }

  // Mocks sueltos (dev); en capital los reemplaza placeCapitalHub.
  function registerSamples() {
    register('house_visit', {
      mask: 'lectura',
      title: 'Casa faccional',
      face: ['Casa', 'Timbre', 'E · visitar'],
      start: 'door',
      steps: {
        door: {
          message: [
            'Timbre · nadie atiende (v1).',
            'La puerta queda para más adelante — hoy solo el skin de la casa.'
          ],
          options: [
            { label: '[tocar de nuevo]', next: 'door', feedback: { toast: 'Nadie' } },
            { label: '[irse]', next: null }
          ]
        }
      }
    });
    register('mock.lectura.aviso', {
      mask: 'lectura',
      title: 'Aviso del sector',
      face: ['Aviso', 'Diálogo C', 'E · leer'],
      start: 'start',
      steps: {
        start: {
          message: [
            'Mock de Lectura (Contrato C). En capital esto lo reemplaza la plaza hub.'
          ],
          options: [],
          feedback: { flag: 'read_mock_aviso', toast: 'Aviso leído' }
        }
      }
    });
    register('mock.hablar.portero', {
      mask: 'hablar',
      title: 'Portero',
      face: ['Portero', '¿Hablamos?', 'E · charlar'],
      start: 'hola',
      steps: {
        hola: {
          message: 'Mock Hablar. En capital el NPC de plaza lleva el copy del bando.',
          options: [
            { label: 'Chau.', next: null, feedback: { flag: 'spoke_portero', toast: 'Chau' } }
          ]
        }
      }
    });
  }

  function placeMocksNear(cx, cz) {
    cx = typeof cx === 'number' ? cx : 0;
    cz = typeof cz === 'number' ? cz : -5;
    placeProp({
      dialogId: 'mock.lectura.aviso',
      x: cx - 4.5,
      z: cz - 2,
      rotY: Math.PI * 0.15,
      face: ['Aviso', 'Diálogo C', 'E · leer']
    });
    placeProp({
      dialogId: 'mock.hablar.portero',
      x: cx + 4.5,
      z: cz - 1.5,
      rotY: -Math.PI * 0.2,
      face: ['Portero', '¿Hablamos?']
    });
  }

  function placeCapitalHub(opts) {
    opts = opts || {};
    var cx = typeof opts.x === 'number' ? opts.x : 0;
    var cz = typeof opts.z === 'number' ? opts.z : -5;
    var faction = normalizeHubFaction(opts.faction) ||
      capitalFactionFor(opts.quadrantId, opts.placeId);
    if (!faction || !HUB_PACKS[faction]) return null;

    registerHubScriptsFor(faction);
    var pack = HUB_PACKS[faction];
    var placed = { faction: faction, capital: pack.capital, props: [] };
    var slotMap = HUB_SLOTS;
    if (opts.slots && typeof opts.slots === 'object') {
      slotMap = Object.assign({}, HUB_SLOTS, opts.slots);
    }

    function slot(name, dialogId, face, prompt) {
      var s = slotMap[name];
      if (!s) return null;
      return placeProp({
        dialogId: dialogId,
        x: cx + s.dx,
        z: cz + s.dz,
        rotY: s.rotY,
        face: face,
        prompt: prompt,
        mask: (getScript(dialogId) && getScript(dialogId).mask) || undefined
      });
    }

    placed.props.push(slot(
      'ventanilla',
      'hub.ventanilla.' + faction,
      pack.ventanilla.face,
      pack.ventanilla.prompt
    ));
    placed.props.push(slot(
      'npc',
      'hub.npc.' + faction,
      pack.npc.face,
      pack.npc.prompt
    ));

    // Puesto = building de mercado faccional (CANTERA); fallback cartel stub.
    var puestoSlot = slotMap.puesto;
    var puestoDialogId = 'hub.puesto.' + faction;
    var puestoRef = null;
    if (puestoSlot && typeof placeMarketBuilding === 'function') {
      try {
        var market = placeMarketBuilding({
          faction: faction,
          x: cx + puestoSlot.dx,
          z: cz + puestoSlot.dz,
          rotY: puestoSlot.rotY || 0,
          dialogId: puestoDialogId,
          scale: 0.88
        });
        if (market) {
          var maskP = normalizeMask((getScript(puestoDialogId) && getScript(puestoDialogId).mask) || 'terminal');
          puestoRef = {
            dialogId: puestoDialogId,
            mask: maskP,
            mesh: market,
            prompt: pack.puesto.prompt || '[E] Puesto',
            pos: market.position.clone()
          };
          market.userData.isDialogProp = true;
          market.userData.dialogRef = puestoRef;
          market.userData.solid = true;
          props.push(puestoRef);
        }
      } catch (eMkt) {
        try { console.warn('[dialog] market puesto', eMkt); } catch (e) {}
        puestoRef = null;
      }
    }
    if (!puestoRef) {
      puestoRef = slot(
        'puesto',
        puestoDialogId,
        pack.puesto.face,
        pack.puesto.prompt
      );
    }
    placed.props.push(puestoRef);

    try { console.log('[dialog] capital hub', pack.capital, faction); } catch (e) {}
    return placed;
  }

  registerSamples();
  registerAllHubScripts();

  global.LaGrietaDialog = {
    register: register,
    getScript: getScript,
    open: openDialog,
    close: closeDialog,
    isOpen: isOpen,
    choose: choose,
    hasFlag: hasFlag,
    clearFlags: clearFlags,
    getFlags: function () { return Object.assign({}, flags); },
    getValue: getValue,
    getValues: getValues,
    setValue: setValue,
    clearValues: clearValues,
    placeProp: placeProp,
    attachPropMesh: attachPropMesh,
    clearProps: clearProps,
    placeMocksNear: placeMocksNear,
    placeCapitalHub: placeCapitalHub,
    capitalFactionFor: capitalFactionFor,
    HUB_SLOTS: HUB_SLOTS,
    HUB_PACKS: HUB_PACKS,
    openLectura: openLectura,
    openFromCartel: openFromCartel,
    openFromTotem: openFromTotem,
    getCurrentCartelRef: getCurrentCartelRef,
    getCurrentTotemRef: getCurrentTotemRef,
    isOwnedByLore: isOwnedByLore,
    tryOpen: tryOpenDialog,
    lookPrompt: dialogLookPrompt,
    MASKS: Object.keys(MASKS)
  };

  // Globals sueltos para el cableado tipo cartel/tótem.
  global.tryOpenDialog = tryOpenDialog;
  global.dialogLookPrompt = dialogLookPrompt;
})(window);

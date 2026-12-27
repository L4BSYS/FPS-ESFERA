// js/ui/hud.js — HUD compacto e iconográfico + preferencias del jugador.
// Vitales (vida/energía/aguante), dinero de la facción activa y recursos básicos.
// Por defecto el HUD es mínimo; el jugador prende lo extra desde Opciones.
(function (global) {
  'use strict';

  var PREF_KEY = 'lagrieta_hud_prefs_v1';
  var PREF_DEFAULTS = { resources: true, weapon: true, tool: false, objective: false, quadrant: false, tileHighlight: false };
  var CURRENCIES = {
    peronia: { name: 'Peronio', plural: 'Peronios', glyph: '₱' },
    chetoslovakia: { name: 'Chetodólar', plural: 'Chetodólares', glyph: 'C$' },
    franjaDegrassa: { name: 'Grasso', plural: 'Grassos', glyph: 'G$' }
  };
  var CURRENCY_KEYS = ['peronia', 'chetoslovakia', 'franjaDegrassa'];
  var RESOURCE_KEYS = ['wood', 'stone', 'metal'];
  var RESOURCE_NAMES = { wood: 'Madera', stone: 'Piedra', metal: 'Metal' };
  var RESOURCE_GLYPHS = { wood: '🪵', stone: '🪨', metal: '⚙️' };
  var BANDO_TO_FACTION = {
    peronia: 'peronia',
    chetoslovaquia: 'chetoslovakia',
    franja: 'franjaDegrassa'
  };

  var prefs = loadPrefs();
  var vitalRefs = null;
  var resRefs = null;

  function clamp(n, min, max) {
    n = Number(n);
    if (!isFinite(n)) n = min;
    return Math.max(min, Math.min(max, n));
  }

  function loadPrefs() {
    var out = Object.assign({}, PREF_DEFAULTS);
    try {
      var raw = global.localStorage && global.localStorage.getItem(PREF_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && typeof data === 'object') {
          Object.keys(out).forEach(function (k) {
            if (typeof data[k] === 'boolean') out[k] = data[k];
          });
        }
      }
    } catch (e) {}
    return out;
  }

  function savePrefs() {
    try {
      if (global.localStorage) global.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function normalizeFactionKey(key) {
    if (!key) return null;
    var raw = String(key).trim().toLowerCase();
    try {
      if (global.LaGrietaFactions && typeof global.LaGrietaFactions.normalize === 'function') {
        var n = global.LaGrietaFactions.normalize(raw);
        if (n) return n;
      }
    } catch (e) {}
    if (raw === 'peronia' || raw === 'red') return 'peronia';
    if (raw === 'chetoslovakia' || raw === 'chetoslovaquia' || raw === 'blue') return 'chetoslovakia';
    if (raw === 'franjadegrassa' || raw === 'franja' || raw === 'yellow') return 'franjaDegrassa';
    return null;
  }

  function activeFaction() {
    try {
      var bando = (document.body && document.body.getAttribute('data-bando')) || '';
      var mapped = BANDO_TO_FACTION[bando];
      if (mapped) return mapped;
    } catch (e) {}
    try {
      var params = new URLSearchParams(global.location.search);
      var raw = params.get('devFaction') || params.get('faction') || params.get('owner') || params.get('tileOwner');
      var norm = normalizeFactionKey(raw);
      if (norm) return norm;
    } catch (e) {}
    return 'peronia';
  }

  function invRef() {
    try {
      if (typeof global.getPlayerInv === 'function') return global.getPlayerInv();
    } catch (e) {}
    try {
      if (typeof player !== 'undefined' && player && player.inventory) return player.inventory;
    } catch (e) {}
    return null;
  }

  function glyphFor(id, fallback) {
    try {
      if (typeof identityGlyph === 'function') return identityGlyph(id, fallback);
    } catch (e) {}
    return fallback;
  }

  function applyPrefs() {
    var body = document.body;
    if (!body) return;
    body.classList.toggle('hud-hide-resources', prefs.resources === false);
    body.classList.toggle('hud-hide-weapon', prefs.weapon === false);
    body.classList.toggle('hud-hide-objective', prefs.objective === false);
    body.classList.toggle('hud-hide-quadrantinfo', prefs.quadrant === false);
    try {
      var qTiles = global.LaGrietaQuadrantTiles;
      if (qTiles && typeof qTiles.setHighlightEnabled === 'function') {
        qTiles.setHighlightEnabled(prefs.tileHighlight === true);
      }
    } catch (e) {}
    body.classList.toggle('hud-show-tool', prefs.tool === true);
    try {
      if (typeof player !== 'undefined' && player && typeof player.updateToolHUD === 'function') {
        player.updateToolHUD();
      }
    } catch (e) {}
    try {
      if (typeof player !== 'undefined' && player && player.inventory &&
          typeof player.inventory.updateWeaponHUD === 'function') {
        player.inventory.updateWeaponHUD();
      }
    } catch (e) {}
  }

  function buildVitals(root) {
    root.innerHTML =
      '<span class="rg-vital rg-vital-hp" data-vital="hp">' +
        '<span class="rg-vital-ico">♥</span><span class="rg-vital-val">0</span>' +
        '<span class="rg-vital-bar"><b></b></span>' +
      '</span>' +
      '<span class="rg-vital rg-vital-en" data-vital="en">' +
        '<span class="rg-vital-ico">⚡</span><span class="rg-vital-val">0</span>' +
        '<span class="rg-vital-bar"><b></b></span>' +
      '</span>' +
      '<span class="rg-vital rg-vital-st" data-vital="st">' +
        '<span class="rg-vital-ico">🛡</span><span class="rg-vital-val">0</span>' +
        '<span class="rg-vital-bar"><b></b></span>' +
      '</span>';
    vitalRefs = {
      root: root,
      hp: root.querySelector('[data-vital="hp"]'),
      en: root.querySelector('[data-vital="en"]'),
      st: root.querySelector('[data-vital="st"]')
    };
  }

  function setVitalChip(chip, value, max, pct, extraClass, title) {
    if (!chip) return;
    var val = chip.querySelector('.rg-vital-val');
    var bar = chip.querySelector('.rg-vital-bar b');
    if (val && val.textContent !== String(value)) val.textContent = String(value);
    if (bar) bar.style.width = Math.round(pct) + '%';
    if (chip.getAttribute('title') !== title) chip.setAttribute('title', title);
    chip.classList.toggle('low', extraClass.low);
    chip.classList.toggle('exhausted', extraClass.exhausted);
  }

  function renderVitals(p, statsDiv) {
    statsDiv = statsDiv || document.getElementById('stats');
    if (!statsDiv || !p) return;
    if (!vitalRefs || vitalRefs.root !== statsDiv || !statsDiv.querySelector('.rg-vital')) {
      buildVitals(statsDiv);
    }
    var maxHp = Math.max(1, Number(p.maxHealth) || 100);
    var hp = clamp(Math.round(p.health), 0, maxHp);
    var energyMax = 100;
    var energy = clamp(Math.round(p.energy), 0, energyMax);
    var maxSt = Math.max(1, Number(p.maxStamina) || 100);
    var st = clamp(Math.round(p.stamina), 0, maxSt);
    var exhausted = !!p.staminaExhausted;

    setVitalChip(vitalRefs.hp, hp, maxHp, (hp / maxHp) * 100,
      { low: hp <= maxHp * 0.25, exhausted: false },
      'Vida ' + hp + '/' + maxHp);
    setVitalChip(vitalRefs.en, energy, energyMax, (energy / energyMax) * 100,
      { low: energy <= 20, exhausted: false },
      'Energía ' + energy + '/' + energyMax);
    setVitalChip(vitalRefs.st, st, maxSt, (st / maxSt) * 100,
      { low: false, exhausted: exhausted },
      'Aguante ' + st + '/' + maxSt + (exhausted ? ' (agotado)' : ''));
  }

  function buildResources(host) {
    host.innerHTML =
      '<span class="rg-hres rg-hres-money" data-hres="money">' +
        '<span class="rg-hres-ico"></span><span class="rg-hres-val">0</span>' +
      '</span>' +
      '<span class="rg-hres" data-hres="cupones">' +
        '<span class="rg-hres-ico"></span><span class="rg-hres-val">0</span>' +
      '</span>' +
      RESOURCE_KEYS.map(function (k) {
        return '<span class="rg-hres" data-hres="' + k + '">' +
          '<span class="rg-hres-ico"></span><span class="rg-hres-val">0</span>' +
        '</span>';
      }).join('');
    resRefs = {
      root: host,
      money: host.querySelector('[data-hres="money"]'),
      cupones: host.querySelector('[data-hres="cupones"]'),
      wood: host.querySelector('[data-hres="wood"]'),
      stone: host.querySelector('[data-hres="stone"]'),
      metal: host.querySelector('[data-hres="metal"]')
    };
  }

  function setResChip(chip, glyph, value, zero, title, cls) {
    if (!chip) return;
    var ico = chip.querySelector('.rg-hres-ico');
    var val = chip.querySelector('.rg-hres-val');
    if (ico && ico.textContent !== glyph) ico.textContent = glyph;
    if (val && val.textContent !== String(value)) val.textContent = String(value);
    if (chip.getAttribute('title') !== title) chip.setAttribute('title', title);
    chip.classList.toggle('zero', !!zero);
    if (cls) chip.className = cls;
  }

  function renderResources() {
    var host = document.getElementById('hudRes');
    if (!host) return;
    var inv = invRef();
    if (!inv) {
      host.style.display = 'none';
      return;
    }
    host.style.display = '';
    if (!resRefs || resRefs.root !== host || !host.querySelector('.rg-hres')) buildResources(host);

    var faction = activeFaction();
    var meta = CURRENCIES[faction] || CURRENCIES.peronia;
    var bal = 0;
    try { bal = inv.getCurrency ? inv.getCurrency(faction) : 0; } catch (e) { bal = 0; }
    var allBal = [];
    CURRENCY_KEYS.forEach(function (k) {
      var v = 0;
      try { v = inv.getCurrency ? inv.getCurrency(k) : 0; } catch (e) {}
      allBal.push(CURRENCIES[k].name + ': ' + v);
    });
    setResChip(resRefs.money, meta.glyph, bal, false,
      meta.plural + ' (' + meta.name + ')' + '\n' + allBal.join(' · '),
      'rg-hres rg-hres-money cur-' + faction);

    var cupones = 0;
    try { cupones = inv.countCupones ? inv.countCupones() : 0; } catch (e) { cupones = 0; }
    setResChip(resRefs.cupones, '🎟️', cupones, cupones <= 0,
      'Cupones de reclamo: ' + cupones + ' (se gastan al reclamar un tile)', null);

    RESOURCE_KEYS.forEach(function (k) {
      var n = 0;
      try { n = (inv.resources && inv.resources[k]) || 0; } catch (e) { n = 0; }
      var glyph = glyphFor(k, RESOURCE_GLYPHS[k] || '•');
      setResChip(resRefs[k], glyph, n, n <= 0,
        RESOURCE_NAMES[k] + ': ' + n, null);
    });
  }

  function refresh() {
    applyPrefs();
    try {
      if (typeof player !== 'undefined' && player && typeof player.updateStatsHUD === 'function') {
        player.updateStatsHUD();
      }
    } catch (e) {}
    renderResources();
  }

  function getPref(key) {
    if (key in prefs) return !!prefs[key];
    return false;
  }

  function setPref(key, value) {
    if (!(key in PREF_DEFAULTS)) return false;
    prefs[key] = !!value;
    savePrefs();
    refresh();
    return true;
  }

  function getPrefs() {
    return { resources: !!prefs.resources, weapon: !!prefs.weapon, tool: !!prefs.tool };
  }

  function resetPrefs() {
    prefs = Object.assign({}, PREF_DEFAULTS);
    savePrefs();
    refresh();
  }

  global.LaGrietaHud = {
    getPrefs: getPrefs,
    getPref: getPref,
    setPref: setPref,
    resetPrefs: resetPrefs,
    applyPrefs: applyPrefs,
    refresh: refresh,
    renderVitals: renderVitals,
    renderResources: renderResources,
    activeFaction: activeFaction,
    normalizeFactionKey: normalizeFactionKey
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { refresh(); });
  } else {
    applyPrefs();
    renderResources();
  }
})(window);

// engine/ai/core/neural.js — Optional neural/special strategy brain (Phase 4).
// Emits HIGH-LEVEL intentions only; execution stays in profile tasks/runners.
// Disabled by default: only activates when a profile selects brain:'neural'
// (or an NPC opts in via npc._specialBrain = 'neural') AND
// FPSAI.neural.configure(profileId, {...}) provides a net. Any abstain/NaN
// falls back to the profile's fallback brain (heuristic by default).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});
  var configs = {};

  function normId(id) {
    return String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Small deterministic feed-forward net: layers = [in, hidden..., out]. */
  function createNet(layers, opts) {
    opts = opts || {};
    if (!layers || layers.length < 2) return null;
    for (var li = 0; li < layers.length; li++) {
      if (!(layers[li] > 0)) return null;
    }
    var rng = opts.seed != null ? mulberry32(opts.seed) : Math.random;
    var scale = opts.scale != null ? opts.scale : 1;
    var weights = [];
    var biases = [];
    for (var l = 1; l < layers.length; l++) {
      var nIn = layers[l - 1];
      var nOut = layers[l];
      var W = [];
      for (var o = 0; o < nOut; o++) {
        var row = [];
        for (var i = 0; i < nIn; i++) {
          row.push((rng() * 2 - 1) * scale * Math.sqrt(1 / nIn));
        }
        W.push(row);
      }
      weights.push(W);
      var b = [];
      for (var k = 0; k < nOut; k++) b.push(0);
      biases.push(b);
    }
    return { layers: layers.slice(), weights: weights, biases: biases };
  }

  /** Forward pass: tanh hidden layers, linear output. Returns score array. */
  function forward(net, input) {
    if (!net || !input) return null;
    var x = input.slice();
    for (var l = 0; l < net.weights.length; l++) {
      var W = net.weights[l];
      var b = net.biases[l];
      var out = [];
      var isLast = l === net.weights.length - 1;
      for (var o = 0; o < W.length; o++) {
        var sum = b && b[o] != null ? b[o] : 0;
        for (var i = 0; i < W[o].length; i++) sum += W[o][i] * (x[i] || 0);
        out.push(isLast ? sum : Math.tanh(sum));
      }
      x = out;
    }
    return x;
  }

  function defaultFeatures(npc, frame) {
    var hpFrac = 1;
    try {
      if (npc && npc.maxHealth) {
        hpFrac = Math.max(0, Math.min(1, (npc.health || 0) / npc.maxHealth));
      }
    } catch (e) {}
    var focus = frame && frame.focus;
    var focusDist = frame && frame.focusDist != null ? frame.focusDist : 999;
    var sense = (frame && frame.sense) || {};
    return [
      hpFrac,
      Math.max(0, Math.min(1, 1 - focusDist / 24)),
      sense.aware ? 1 : 0,
      sense.seen ? 1 : 0,
      sense.hasLos ? 1 : 0,
      focus && (focus.kind === 'player' || focus.kind === 'npc') ? 1 : 0,
      focus && (focus.kind === 'base' || focus.kind === 'anchor') ? 1 : 0,
      npc && npc.state === 'attacking' ? 1 : 0
    ];
  }

  function configure(profileId, cfg) {
    if (!profileId || !cfg) return null;
    var id = normId(profileId);
    var net = cfg.net || (cfg.layers ? createNet(cfg.layers, cfg) : null);
    if (!net) return null;
    configs[id] = {
      net: net,
      intentions: (cfg.intentions && cfg.intentions.slice()) ||
        ['EngageThreat', 'FleeThreat', 'Investigate', 'Wander'],
      features: typeof cfg.features === 'function' ? cfg.features : defaultFeatures,
      name: cfg.name || 'neural'
    };
    return configs[id];
  }

  function unconfigure(profileId) {
    if (profileId) delete configs[normId(profileId)];
    else configs = {};
  }

  function isConfigured(profileId) {
    return !!configs[normId(profileId)];
  }

  function decide(profileId, npc, frame, delta) {
    var cfg = configs[normId(profileId)];
    if (!cfg || !npc) return null;
    var inputs;
    try {
      inputs = cfg.features(npc, frame || {}, delta);
      if (!inputs || !inputs.length) inputs = defaultFeatures(npc, frame || {});
    } catch (e) {
      return null;
    }
    var out = forward(cfg.net, inputs);
    if (!out || !out.length) return null;
    var n = Math.min(out.length, cfg.intentions.length);
    var best = 0;
    var bestVal = -Infinity;
    var scores = [];
    for (var i = 0; i < n; i++) {
      var v = out[i];
      if (!isFinite(v)) return null;
      scores.push(v);
      if (v > bestVal) {
        bestVal = v;
        best = i;
      }
    }
    var expSum = 0;
    var expBest = 0;
    for (var j = 0; j < scores.length; j++) {
      var e = Math.exp(scores[j] - bestVal);
      expSum += e;
      if (j === best) expBest = e;
    }
    return {
      intention: cfg.intentions[best],
      context: {},
      neural: true,
      neuralProfile: cfg.name,
      confidence: expSum > 0 ? expBest / expSum : 0,
      scores: scores
    };
  }

  var brain = {
    kind: 'neural',
    optional: true,
    decide: decide
  };

  FPSAI.neuralBrain = brain;
  if (FPSAI.agent && typeof FPSAI.agent.registerBrain === 'function') {
    FPSAI.agent.registerBrain('neural', brain);
  }

  FPSAI.neural = {
    createNet: createNet,
    forward: forward,
    defaultFeatures: defaultFeatures,
    configure: configure,
    unconfigure: unconfigure,
    isConfigured: isConfigured,
    decide: decide,
    brain: brain
  };
})(typeof window !== 'undefined' ? window : this);

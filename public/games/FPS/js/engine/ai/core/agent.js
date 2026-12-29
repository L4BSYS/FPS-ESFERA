// engine/ai/core/agent.js — Per-NPC agent arbiter + shared profile pipeline.
// One authority per tick: cadence -> frame/senses -> brain decision ->
// context -> profile overrides (preTask/choose) -> one task from the registry
// -> feedback/loco. Profiles are declarative specs; strategies live in
// FPSAI.brains (heuristic, hiveOrders, future neural).
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var brains = {};

  function registerBrain(id, brain) {
    if (!id || !brain) return null;
    brain.id = id;
    brains[id] = brain;
    FPSAI.brains = brains;
    return brain;
  }

  function getBrain(id) {
    return brains[id] || null;
  }

  function ensure(npc) {
    if (!npc) return null;
    if (!npc._aiAgent) {
      npc._aiAgent = {
        profileKey: null,
        lastIntention: null,
        errors: 0,
        lastError: null
      };
    }
    return npc._aiAgent;
  }

  function debugErrorsEnabled() {
    try {
      if (global.__aiDebugErrors || global.__aiDebug) return true;
      if (typeof localStorage !== 'undefined' && localStorage) {
        return localStorage.getItem('lagrieta_ai_debug') === '1';
      }
    } catch (e) {}
    return false;
  }

  function recordError(npc, phase, err) {
    try {
      var st = ensure(npc);
      if (!st) return;
      st.errors++;
      st.lastError = {
        phase: phase,
        message: err && err.message ? err.message : String(err),
        t: (typeof performance !== 'undefined') ? performance.now() : Date.now()
      };
      if (npc) npc._aiError = st.lastError;
      if (debugErrorsEnabled() && typeof console !== 'undefined' && console.warn) {
        console.warn('[ai] ' + ((npc && npc.eid != null) ? npc.eid : '?') + ' ' + phase + ': ' + st.lastError.message, err);
      }
    } catch (e) {}
  }

  /** Shared decision cadence: every `interval` seconds (0 = every tick, or first tick). */
  function cadenceDue(npc, delta, interval) {
    if (!npc) return false;
    npc._aiTickAcc = (npc._aiTickAcc || 0) + (delta || 0);
    var every = interval != null ? interval : 0.15;
    if (npc._aiTickAcc >= every || !npc._aiDecision) {
      npc._aiTickAcc = 0;
      return true;
    }
    return false;
  }

  function syncLoco(npc, loco, dt) {
    try {
      if (typeof tickNpcLocoColor === 'function') {
        tickNpcLocoColor(npc, dt || 0, loco || 'idle');
      }
    } catch (e) {
      recordError(npc, 'loco', e);
    }
  }

  /**
   * Declarative profile definition. Creates FPSAI.profiles[key] with
   * id/uses/step (same public shape as before). If `runner` + `intentions`
   * are given, one registry task per intention is registered under
   * `taskPrefix + '.' + intention` (default prefix = key).
   */
  function defineProfile(key, spec) {
    spec = spec || {};
    spec.key = key;
    spec.id = spec.id || key;
    spec.taskPrefix = spec.taskPrefix || key;
    FPSAI.profiles = FPSAI.profiles || {};
    FPSAI.tasks = FPSAI.tasks || null;

    if (spec.runner && FPSAI.tasks && FPSAI.tasks.define) {
      var prefix = spec.taskPrefix;
      var intents = spec.intentions || [];
      for (var i = 0; i < intents.length; i++) {
        (function (intent) {
          FPSAI.tasks.define(prefix + '.' + intent, {
            label: spec.id + ':' + intent,
            run: function (npc, task, frame, dt, extra) {
              return spec.runner(npc, intent, frame, dt, extra);
            }
          });
        })(intents[i]);
      }
    }

    var profile = {
      key: key,
      id: spec.id,
      uses: spec.uses || function () { return false; },
      spec: spec
    };
    profile.step = function (npc, delta, world) {
      return runProfile(npc, delta, world, profile);
    };
    FPSAI.profiles[key] = profile;
    return profile;
  }

  function pushBrainId(list, id) {
    if (!id) return;
    if (Array.isArray(id)) {
      for (var i = 0; i < id.length; i++) pushBrainId(list, id[i]);
      return;
    }
    if (typeof id !== 'string') return;
    if (list.indexOf(id) < 0) list.push(id);
  }

  /**
   * Brain selection chain: profile brainFor(npc) > npc._specialBrain >
   * profile brain > heuristic fallback. Optional brains (e.g. neural) that
   * abstain (return null/throw) simply pass to the next entry.
   */
  function resolveBrainChain(spec, npc) {
    var chain = [];
    if (spec && typeof spec.brainFor === 'function') {
      try { pushBrainId(chain, spec.brainFor(npc)); } catch (e) {}
    }
    if (npc && npc._specialBrain) pushBrainId(chain, npc._specialBrain);
    pushBrainId(chain, (spec && spec.brain) || 'heuristic');
    if (spec && !spec.noBrainFallback) {
      pushBrainId(chain, spec.fallbackBrain || 'heuristic');
    }
    return chain;
  }

  function resolveTaskId(spec, intention, npc, frame, ctx, decision) {
    if (typeof spec.taskFor === 'function') {
      try {
        var mapped = spec.taskFor(intention, npc, frame, ctx, decision);
        if (mapped) return mapped;
      } catch (e) {
        recordError(npc, 'taskFor', e);
      }
    }
    if (spec.taskPrefix) return spec.taskPrefix + '.' + intention;
    return intention;
  }

  function finishFrame(npc, st, spec, intention, loco, frame, delta, ok, skipAfter) {
    st.lastIntention = intention || null;
    if (!spec.noLoco) {
      var resolvedLoco = loco;
      if (resolvedLoco == null) {
        if (typeof spec.loco === 'function') {
          try { resolvedLoco = spec.loco(intention, npc, frame, frame.context, frame.decision); }
          catch (e) { recordError(npc, 'locoCalc', e); resolvedLoco = 'idle'; }
        } else {
          resolvedLoco = 'idle';
        }
      }
      syncLoco(npc, resolvedLoco, delta);
    }
    if (!skipAfter && typeof spec.afterStep === 'function') {
      try { spec.afterStep(npc, intention, frame, frame.context, delta, ok); }
      catch (e2) { recordError(npc, 'afterStep', e2); }
    }
    npc._aiIntention = intention;
  }

  function profileAlive(spec, npc) {
    try {
      if (typeof spec.alive === 'function') return !!spec.alive(npc);
    } catch (e) {
      return false;
    }
    return !(npc.state === 'dead' || npc._deadCounted || !(npc.health > 0));
  }

  function runProfile(npc, delta, world, profile) {
    var spec = profile.spec || {};
    if (!npc || !world) return false;
    if (spec.requirePlayer !== false && !world.player) return false;
    if (!profileAlive(spec, npc)) return false;
    try {
      var usesFn = profile.uses || spec.uses;
      if (typeof usesFn === 'function' && !usesFn(npc)) return false;
    } catch (eU) {
      recordError(npc, 'uses', eU);
      return false;
    }

    var st = ensure(npc);
    // Profile switch on the same NPC: drop cached decision/task/frame.
    if (st.profileKey && st.profileKey !== profile.key) {
      npc._aiDecision = null;
      npc._aiTickAcc = 0;
      npc._aiCachedFrame = null;
      if (FPSAI.tasks && FPSAI.tasks.reset) FPSAI.tasks.reset(npc, world, delta);
    }
    st.profileKey = profile.key;

    // Phase 4: distance LOD (never throttles active combat/hunt states).
    var lodOn = !!(spec.lod !== false && FPSAI.lod &&
      typeof FPSAI.lod.enabled === 'function' && FPSAI.lod.enabled());
    var lodTarget = world.player || world.playerPos || null;
    var lodLevel = 'near';
    if (lodOn) {
      try { lodLevel = FPSAI.lod.level(npc, lodTarget); } catch (eLv) { lodLevel = 'near'; }
    }
    npc._aiLod = lodLevel;

    var baseCadence = spec.cadence != null ? spec.cadence : 0.15;
    var cadence = baseCadence;
    if (lodOn && lodLevel !== 'near' && baseCadence > 0) {
      try {
        var mul = FPSAI.lod.cadenceMul(npc, lodTarget);
        if (mul > 1) cadence = baseCadence * mul;
      } catch (eMul) {}
    }
    var due = cadenceDue(npc, delta, cadence);

    var frame;
    if (lodOn && lodLevel === 'far' && !due && npc._aiCachedFrame) {
      // Far non-decision tick: reuse the last perception snapshot.
      frame = npc._aiCachedFrame;
      if (world.player) frame.player = world.player;
      if (world.collidables) frame.collidables = world.collidables;
    } else {
      try {
        frame = typeof spec.frame === 'function'
          ? spec.frame(npc, delta, world)
          : { player: world.player, collidables: world.collidables || [] };
      } catch (eF) {
        recordError(npc, 'frame', eF);
        return false;
      }
      if (!frame) return false;
      if (!frame.player) frame.player = world.player;
      if (!frame.collidables) frame.collidables = world.collidables || [];
      if (lodOn && lodLevel === 'far') npc._aiCachedFrame = frame;
    }

    var decision = npc._aiDecision || null;
    if (due) {
      if (typeof spec.beforeDecide === 'function') {
        try { spec.beforeDecide(npc, frame, delta); } catch (eB) { recordError(npc, 'beforeDecide', eB); }
      }
      var decisionOut = null;
      if (typeof spec.decide === 'function') {
        try { decisionOut = spec.decide(npc, frame, delta); }
        catch (eD) { recordError(npc, 'decide', eD); decisionOut = null; }
      } else {
        var brainIds = resolveBrainChain(spec, npc);
        var brainProfile = spec.brainProfile || spec.id;
        for (var bi = 0; bi < brainIds.length; bi++) {
          var brain = getBrain(brainIds[bi]);
          if (!brain || typeof brain.decide !== 'function') continue;
          try {
            var cand = brain.decide(brainProfile, npc, frame, delta);
            if (cand) {
              decisionOut = cand;
              npc._aiBrainUsed = brainIds[bi];
              break;
            }
          } catch (eBrain) {
            recordError(npc, 'decide:' + brainIds[bi], eBrain);
          }
        }
      }
      decision = decisionOut;
      npc._aiDecision = decision;
      if (decision && typeof spec.afterDecide === 'function') {
        try { spec.afterDecide(npc, decision, frame, delta, st); } catch (eA) { recordError(npc, 'afterDecide', eA); }
      }
    }
    if (!decision) return false;

    var ctx;
    try {
      ctx = typeof spec.buildContext === 'function'
        ? spec.buildContext(npc, frame, delta)
        : (decision.context || frame.context || {});
    } catch (eC) {
      recordError(npc, 'context', eC);
      ctx = {};
    }
    decision.context = ctx;
    frame.context = ctx;
    frame.decision = decision;

    var intention = decision.intention;

    // Pre-task hook (alert / special macros) may claim the frame.
    if (typeof spec.preTask === 'function') {
      var pre = null;
      try { pre = spec.preTask(npc, ctx, decision, frame, delta, st); }
      catch (eP) { recordError(npc, 'preTask', eP); }
      if (pre && pre.handled) {
        var preIntention = pre.intention || intention || 'Alert';
        var preOk = pre.ok !== false;
        finishFrame(npc, st, spec, preIntention, pre.loco, frame, delta, preOk, true);
        return preOk;
      }
    }

    try {
      if (typeof spec.choose === 'function') {
        intention = spec.choose(npc, ctx, decision, frame, delta, st);
      }
    } catch (eCh) {
      recordError(npc, 'choose', eCh);
    }

    var taskId = resolveTaskId(spec, intention, npc, frame, ctx, decision);
    var res = null;
    if (FPSAI.tasks && FPSAI.tasks.run) {
      try {
        res = FPSAI.tasks.run(taskId, npc, frame, delta, {
          intention: intention,
          profile: profile,
          spec: spec,
          decision: decision,
          context: ctx
        });
      } catch (eT) {
        recordError(npc, 'taskRun:' + taskId, eT);
        res = { ok: false };
      }
    }
    if (res && res.missing) {
      recordError(npc, 'missingTask:' + taskId, new Error('missing task'));
      if (typeof spec.runner === 'function') {
        try { res = { ok: !!spec.runner(npc, intention, frame, delta) }; }
        catch (eR) { recordError(npc, 'runner', eR); res = { ok: false }; }
      }
    }
    var ok = !!(res && res.ok);
    var resLoco = (res && res.raw && res.raw.loco) || null;
    finishFrame(npc, st, spec, intention, resLoco, frame, delta, ok, false);
    return ok;
  }

  FPSAI.agent = {
    registerBrain: registerBrain,
    getBrain: getBrain,
    ensure: ensure,
    recordError: recordError,
    cadenceDue: cadenceDue,
    syncLoco: syncLoco,
    resolveBrainChain: resolveBrainChain,
    defineProfile: defineProfile,
    runProfile: runProfile
  };
})(typeof window !== 'undefined' ? window : this);

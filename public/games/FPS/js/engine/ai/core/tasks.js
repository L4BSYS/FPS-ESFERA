// engine/ai/core/tasks.js — Task/behavior registry.
// A task is a named executable unit. Brains/strategies pick a task id;
// the agent runs it through this registry. New abilities register here
// (or via profile.intentions + profile.runner) without editing the pipeline.
(function (global) {
  'use strict';

  var FPSAI = global.FPSAI || (global.FPSAI = {});

  var registry = {};
  var order = [];

  function define(id, spec) {
    if (!id) return null;
    if (typeof spec === 'function') spec = { run: spec };
    spec = spec || {};
    spec.id = id;
    if (!registry[id]) order.push(id);
    registry[id] = spec;
    return spec;
  }

  function get(id) {
    return registry[id] || null;
  }

  function has(id) {
    return !!registry[id];
  }

  function list() {
    return order.slice();
  }

  function exitCurrent(npc, world, dt) {
    var cur = npc && npc._aiTask;
    if (!cur) return;
    var spec = registry[cur.id];
    if (spec && typeof spec.exit === 'function') {
      try { spec.exit(npc, cur, world, dt); } catch (e) {
        if (FPSAI.agent) FPSAI.agent.recordError(npc, 'task.exit:' + cur.id, e);
      }
    }
    npc._aiTask = null;
  }

  /**
   * Run task `id` for this frame. Keeps a per-NPC task instance so stateful
   * tasks survive frames; switching ids calls the previous task's exit().
   * @returns {{ok:boolean, raw:*, missing?:boolean, error?:boolean}}
   */
  function run(id, npc, world, dt, extra) {
    var spec = registry[id];
    if (!spec) return { ok: false, raw: null, missing: true };
    if (!npc) return { ok: false, raw: null };
    var cur = npc._aiTask;
    if (!cur || cur.id !== id) {
      exitCurrent(npc, world, dt);
      cur = npc._aiTask = { id: id, t: 0, data: {} };
      if (typeof spec.enter === 'function') {
        try { spec.enter(npc, cur, world, dt, extra); } catch (e) {
          if (FPSAI.agent) FPSAI.agent.recordError(npc, 'task.enter:' + id, e);
        }
      }
    }
    cur.t += dt || 0;
    var raw;
    try {
      raw = spec.run(npc, cur, world, dt, extra);
    } catch (e2) {
      if (FPSAI.agent) FPSAI.agent.recordError(npc, 'task:' + id, e2);
      return { ok: false, raw: null, error: true };
    }
    if (spec.oneShot || (raw && raw.done)) {
      exitCurrent(npc, world, dt);
    }
    return { ok: !!raw, raw: raw };
  }

  /** Drop the active task (profile change, death, suppression). */
  function reset(npc, world, dt) {
    exitCurrent(npc, world, dt);
  }

  FPSAI.tasks = {
    define: define,
    get: get,
    has: has,
    list: list,
    run: run,
    reset: reset
  };
})(typeof window !== 'undefined' ? window : this);

function resetEvent(clock, t) {
  const events = Array.isArray(clock.resets) ? [...clock.resets] : [];
  if (clock.reset !== null && clock.reset !== undefined) {
    events.push({ time: clock.reset, retune: clock.retune });
  }
  let latest = null;
  for (const event of events) {
    if (event.time <= t && (!latest || event.time >= latest.time)) latest = event;
  }
  return latest;
}

export function clockPhase(clock, t) {
  const event = resetEvent(clock, t);
  if (event) {
    return event.retune !== null && event.retune !== undefined
      ? (event.retune + (t - event.time) / clock.period) % 1
      : (((t - event.time) / clock.period) + clock.phase) % 1;
  }
  return ((t / clock.period) + clock.phase) % 1;
}

function clockValue(clock, t, byName) {
  if (clock.family === "coincidence" && clock.dependencies?.length) {
    const deps = clock.dependencies.map((name) => byName[name]).filter(Boolean);
    if (deps.length) {
      const threshold = clock.threshold ?? 0.5;
      return deps.every((dep) => clockValue(dep, t, byName) >= threshold * dep.amplitude)
        ? clock.amplitude
        : 0;
    }
  }
  const phase = clockPhase(clock, t);
  if (clock.kind === "pulse") return phase < clock.width / clock.period ? clock.amplitude : 0;
  if (clock.kind === "trace" && clock.trace?.length) {
    const u = phase * clock.trace.length;
    const i = Math.floor(u) % clock.trace.length;
    const j = (i + 1) % clock.trace.length;
    const f = u - Math.floor(u);
    return clock.trace[i] * (1 - f) + clock.trace[j] * f;
  }
  return 0.5 * clock.amplitude * (1 + Math.sin(2 * Math.PI * phase));
}

function conditionEvaluator(result, byName) {
  const byId = Object.fromEntries(result.nodes.map((node) => [node.id, node]));
  const inputs = {};
  for (const edge of result.edges) {
    if (!inputs[edge.to]) inputs[edge.to] = [];
    inputs[edge.to].push(edge.from);
  }

  function evaluate(id, t) {
    const node = byId[id];
    if (!node || node.kind !== "condition") return false;
    const params = node.params || [];
    const clock = node.clock ? byName[node.clock] : null;
    switch (node.op) {
      case "level":
        return clock ? clockValue(clock, t, byName) >= params[0] * clock.amplitude : false;
      case "phase": {
        if (!clock) return false;
        const phase = clockPhase(clock, t);
        return phase >= params[0] && phase < params[1];
      }
      case "external":
        return params[1] <= t && t < params[2];
      case "time_before":
        return t < params[0];
      case "time_after":
        return t >= params[0];
      case "time_between":
        return params[0] <= t && t < params[1];
      case "and":
        return (inputs[id] || []).every((arg) => evaluate(arg, t));
      case "or":
        return (inputs[id] || []).some((arg) => evaluate(arg, t));
      case "not":
        return !evaluate((inputs[id] || [])[0], t);
      default:
        return false;
    }
  }

  return evaluate;
}

function metrics(sim, output, clocks, conditions) {
  const y = sim.series[output] || [];
  const high = y.map((value) => value > 50);
  let pulses = 0;
  let firstOn = null;
  let previous = false;
  high.forEach((flag, index) => {
    if (flag && !previous) {
      pulses += 1;
      if (firstOn === null) firstOn = sim.time[index];
    }
    previous = flag;
  });
  return {
    duty_cycle: high.length ? high.filter(Boolean).length / high.length : 0,
    pulses,
    first_on_min: firstOn,
    duration_min: sim.duration,
    output_min: y.length ? Math.min(...y) : 0,
    output_max: y.length ? Math.max(...y) : 0,
    clocks: clocks.length,
    conditions,
  };
}

export function tuneTemporalSimulation(result, overrides = {}) {
  const clocks = result.clocks.map((clock) => ({ ...clock, ...(overrides[clock.name] || {}) }));
  const byName = Object.fromEntries(clocks.map((clock) => [clock.name, clock]));
  const evaluate = conditionEvaluator(result, byName);
  const root = result.edges.find((edge) => edge.to === "Y")?.from;
  const time = result.simulation.time;
  const dt = time.length > 1 ? time[1] - time[0] : 1;
  const series = {};
  for (const clock of clocks) series[`clock:${clock.name}`] = [];
  const externals = [];
  for (const node of result.nodes) {
    if (node.kind === "condition" && node.op === "external" && !externals.some((entry) => entry.name === node.params[0])) {
      externals.push({ name: node.params[0], start: node.params[1], end: node.params[2] });
    }
  }
  for (const external of externals) series[`signal:${external.name}`] = [];
  series.gate = [];
  series[result.output] = [];

  let state = 0;
  const level = result.output_level ?? 100;
  const tau = result.output_tau ?? 2;
  for (const t of time) {
    for (const clock of clocks) series[`clock:${clock.name}`].push(clockValue(clock, t, byName));
    for (const external of externals) {
      series[`signal:${external.name}`].push(external.start <= t && t < external.end ? 100 : 0);
    }
    const active = root ? evaluate(root, t) : false;
    series.gate.push(active ? 100 : 0);
    state = Math.max(0, state + ((active ? level : 0) - state) / tau * dt);
    series[result.output].push(Math.round(state * 100) / 100);
  }

  const sim = {
    ...result.simulation,
    time,
    series,
    duration: result.simulation.duration,
  };
  return {
    sim,
    clocks,
    metrics: metrics(sim, result.output, clocks, result.nodes.filter((node) => node.kind === "condition").length),
  };
}

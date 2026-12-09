function inputValue(input, t) {
  for (const [start, end] of input.pulses || []) {
    if (t >= start && t < end) return Number(input.level ?? 100);
  }
  return 0;
}

function sourceValue(source, values, inputs, t) {
  if (source.kind === "input") {
    const input = inputs.find((entry) => entry.name === source.name);
    return input ? inputValue(input, t) : 0;
  }
  return values[source.name] ?? 0;
}

function derivative(spec, values, t) {
  const out = {};
  for (const node of spec.nodes) {
    const K = Number(node.K);
    const n = Number(node.n);
    let drive;
    if (node.activators?.length) {
      const terms = node.activators.map((source) => {
        const x = Math.max(0, sourceValue(source, values, spec.inputs, t));
        return x > 0 ? x / (K + x) : 0;
      });
      let activation;
      if (node.activation === "or") {
        activation = 1;
        for (const term of terms) activation *= 1 - term;
        activation = 1 - activation;
      } else {
        activation = 1;
        for (const term of terms) activation *= term;
      }
      drive = Number(node.basal) + Number(node.gain) * activation;
    } else {
      drive = Number(node.basal);
    }
    if (node.repressors?.length) {
      let repression = 1;
      for (const source of node.repressors) {
        const x = Math.max(0, sourceValue(source, values, spec.inputs, t));
        repression *= 1 / (1 + (x / K) ** n);
      }
      drive *= repression;
    }
    out[node.name] = drive - Number(node.delta) * (values[node.name] ?? 0);
  }
  return out;
}

export function simulateState(spec, duration = spec.duration, dt = spec.dt || 0.25) {
  const values = Object.fromEntries(spec.nodes.map((node) => [node.name, Number(node.initial ?? 0)]));
  const series = Object.fromEntries([
    ...spec.inputs.map((input) => [`input:${input.name}`, []]),
    ...spec.nodes.map((node) => [`state:${node.name}`, []]),
  ]);
  const time = [];
  const steps = Math.round(duration / dt);
  for (let step = 0; step <= steps; step += 1) {
    const t = step * dt;
    for (const input of spec.inputs) series[`input:${input.name}`].push(round(inputValue(input, t)));
    for (const node of spec.nodes) series[`state:${node.name}`].push(round(values[node.name]));

    const k1 = derivative(spec, values, t);
    const v2 = Object.fromEntries(
      spec.nodes.map((node) => [node.name, Math.max(0, values[node.name] + 0.5 * dt * k1[node.name])]),
    );
    const k2 = derivative(spec, v2, t + 0.5 * dt);
    const v3 = Object.fromEntries(
      spec.nodes.map((node) => [node.name, Math.max(0, values[node.name] + 0.5 * dt * k2[node.name])]),
    );
    const k3 = derivative(spec, v3, t + 0.5 * dt);
    const v4 = Object.fromEntries(
      spec.nodes.map((node) => [node.name, Math.max(0, values[node.name] + dt * k3[node.name])]),
    );
    const k4 = derivative(spec, v4, t + dt);
    for (const node of spec.nodes) {
      const next = values[node.name] + (dt / 6) * (k1[node.name] + 2 * k2[node.name] + 2 * k3[node.name] + k4[node.name]);
      values[node.name] = Math.min(Number(node.vmax ?? 100), Math.max(0, next));
    }
    time.push(round(t));
  }
  return {
    time,
    series,
    inputs: spec.inputs.map((input) => input.name),
    states: spec.nodes.map((node) => node.name),
    vmax: Object.fromEntries(spec.nodes.map((node) => [node.name, Number(node.vmax ?? 100)])),
    output: spec.output,
    pulses: spec.inputs.flatMap((input) =>
      (input.pulses || []).map(([start, end]) => ({ name: input.name, start, end, level: input.level })),
    ),
    duration,
    dt,
  };
}

export function stateMetrics(sim) {
  const outputKey = `state:${sim.output}`;
  const y = sim.series[outputKey] || [];
  const finals = Object.fromEntries(sim.states.map((name) => [name, sim.series[`state:${name}`]?.at(-1) ?? 0]));
  const maxima = sim.vmax || {};
  const half = (name) => 0.5 * (maxima[name] ?? 100);
  let switches = 0;
  let previous = (y[0] ?? 0) > half(sim.output);
  let firstOn = null;
  y.forEach((value, index) => {
    const high = value > half(sim.output);
    if (high !== previous) {
      switches += 1;
      if (high && firstOn === null) firstOn = sim.time[index];
    }
    previous = high;
  });
  const lastPulseEnd = Math.max(0, ...sim.pulses.map((pulse) => pulse.end));
  return {
    output: sim.output,
    final_output: round(finals[sim.output] ?? 0),
    final_state: Object.fromEntries(Object.entries(finals).map(([name, value]) => [name, round(value)])),
    max_output: round(Math.max(...y, 0)),
    min_output: round(Math.min(...y, 0)),
    switches,
    first_on_min: firstOn,
    memory_retained: Object.entries(finals).some(([name, value]) => value > half(name)) && lastPulseEnd < sim.time.at(-1),
    duration_min: sim.duration,
    inputs: sim.inputs.length,
    states: sim.states.length,
  };
}

function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

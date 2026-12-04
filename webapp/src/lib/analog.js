const VMAX = 100;

function clip(value) {
  return Math.max(0, Math.min(VMAX, value));
}

function apply(node, values) {
  const p = node.params || [];
  switch (node.op) {
    case "add": {
      const weights = p[0] || [];
      const raw = values.reduce((sum, value, index) => sum + (weights[index] ?? 0) * value, 0);
      return VMAX * Math.tanh(Math.max(0, raw) / VMAX);
    }
    case "sub":
      return VMAX * Math.tanh(Math.max(0, values[0] - values[1]) / VMAX);
    case "mul":
      return VMAX * Math.tanh(values[0] * values[1] / (VMAX * VMAX));
    case "div": {
      const K = p[0] ?? 20;
      return VMAX * (values[0] / (K + values[0])) * (K / (K + values[1]));
    }
    case "ratio": {
      const eps = p[0] ?? 1e-9;
      return VMAX * values[0] / (values[0] + values[1] + eps);
    }
    case "gain": {
      const k = p[0] ?? 1;
      return VMAX * Math.tanh(Math.max(0, k * values[0]) / VMAX);
    }
    case "hill": {
      const [K, n] = p;
      const x = Math.max(0, values[0]);
      return VMAX * x ** n / (K ** n + x ** n);
    }
    case "bandpass": {
      const [low, high, n, m] = p;
      const x = Math.max(0, values[0]);
      return VMAX * (x ** n / (low ** n + x ** n)) * (high ** m / (high ** m + x ** m));
    }
    case "log": {
      const [K, amax] = p;
      return clip(VMAX * Math.log1p(Math.max(0, values[0]) / K) / Math.log1p(amax / K));
    }
    case "power": {
      const [exponent, amax] = p;
      return clip(VMAX * (Math.max(0, values[0]) / amax) ** exponent);
    }
    case "exp": {
      const [k, amax] = p;
      const x = Math.min(Math.max(0, values[0]), amax);
      return clip(VMAX * (Math.exp(k * x / amax) - 1) / (Math.exp(k) - 1));
    }
    default:
      return 0;
  }
}

export function evaluateAnalog(result, inputs) {
  const values = {};
  for (const node of result.nodes) {
    if (node.op === "input") {
      values[node.id] = Number(inputs[node.params[0]] ?? 0);
    } else if (node.op === "const") {
      values[node.id] = Number(node.params[0] ?? 0);
    } else {
      values[node.id] = apply(node, (node.args || []).map((id) => values[id] ?? 0));
    }
  }
  return { values, output: values[result.output_id] ?? 0 };
}

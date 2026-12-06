"""Analog layer: feed-forward arithmetic, Hill operations and response surfaces."""
from __future__ import annotations
from dataclasses import dataclass, field, replace
import itertools
import math
from typing import Iterable
from .data import *
from .data import _dna
from .construct import *
from .construct import _apply_reporter, _promoter, _resolve_build, _cello

# ---------------------------------------------------------------------------
# Analog layer
#
# Continuous protein concentrations in arbitrary units (a.u.). Operations are
# steady-state transfer functions inspired by published analog gene circuits:
# logarithmic-domain arithmetic in Daniel et al. (2013), tunable cooperative
# Hill responses in Bashor et al. (2019), and band-detect incoherent
# feed-forward loops in Basu et al. (2005). The DNA below is a representative
# part assembly, not a sequence-validated construct.
# ---------------------------------------------------------------------------

VMAX = 100.0

ANALOG_SOURCES = {
    "analog_arithmetic": "Daniel R, Rubens JR, Sarpeshkar R, Lu TK. Synthetic analog computation in living cells. Nature. 2013;497(7451):619-623. doi:10.1038/nature12148",
    "cooperative_hill": "Bashor CJ, Patel N, Choubey S, et al. Complex signal processing in synthetic gene circuits using cooperative regulatory assemblies. Science. 2019;364(6440):593-597. doi:10.1126/science.aau8287",
    "band_detect": "Basu S, Gerchman Y, Collins CH, Arnold FH, Weiss R. A synthetic multicellular system for programmed pattern formation. Nature. 2005;434(7037):1130-1134. doi:10.1038/nature03461",
    "mixed_signal": "Rubens JR, Selvaggio G, Lu TK. Synthetic mixed-signal computation in living cells. Nat Commun. 2016;7:11658. doi:10.1038/ncomms11658",
    "cell_design": "Nielsen AAK, Der BS, Shin J, et al. Genetic circuit design automation. Science. 2016;352(6281):aac7341. doi:10.1126/science.aac7341",
}


@dataclass(frozen=True)
class AnalogNode:
    """A node in a feed-forward analog computation graph."""

    op: str
    args: tuple = ()
    params: tuple = ()
    label: str = ""
    inducer: str = ""


def input_(name, low: float = 0.0, high: float = 100.0, inducer=None) -> AnalogNode:
    """An externally controlled protein or small-molecule input in a.u."""
    if isinstance(name, Inducer):
        label = name.name
        molecule = name.molecule
    else:
        label = str(name)
        molecule = ""
    if inducer is not None:
        molecule = inducer.molecule if isinstance(inducer, Inducer) else str(inducer)
    return AnalogNode("input", (), (label, float(low), float(high)), label, molecule)


def const(value: float) -> AnalogNode:
    return AnalogNode("const", (), (float(value),), f"{float(value):g}")


def add(*xs: AnalogNode, weights: Iterable[float] | None = None) -> AnalogNode:
    """Weighted summation through a shared promoter (saturating output)."""
    if len(xs) < 2:
        raise ValueError("add needs at least two arguments")
    w = tuple(float(v) for v in (weights if weights is not None else [1.0 / len(xs)] * len(xs)))
    if len(w) != len(xs):
        raise ValueError("weights must match the number of arguments")
    return AnalogNode("add", tuple(xs), (w,), "sum")


def sub(a: AnalogNode, b: AnalogNode) -> AnalogNode:
    """Stoichiometric subtraction max(0, a-b), then promoter saturation."""
    return AnalogNode("sub", (a, b), (), "difference")


def mul(a: AnalogNode, b: AnalogNode, K: float = 20.0) -> AnalogNode:
    """Coincidence multiplication: both activators must be present."""
    return AnalogNode("mul", (a, b), (float(K),), "product")


def div(a: AnalogNode, b: AnalogNode, K: float = 20.0) -> AnalogNode:
    """Repressor-based ratiometric division a/(b+K)."""
    return AnalogNode("div", (a, b), (float(K),), "ratio")


def ratio(a: AnalogNode, b: AnalogNode) -> AnalogNode:
    """Normalized ratio a/(a+b)."""
    return AnalogNode("ratio", (a, b), (1e-9,), "fraction")


def gain(a: AnalogNode, k: float = 1.0) -> AnalogNode:
    """Promoter/RBS strength or expression gain."""
    return AnalogNode("gain", (a,), (float(k),), "gain")


def hill(a: AnalogNode, K: float = 50.0, n: float = 2.0) -> AnalogNode:
    """Tunable cooperative threshold (Hill transfer function)."""
    if K <= 0:
        raise ValueError("hill K must be positive")
    return AnalogNode("hill", (a,), (float(K), float(n)), "threshold")


def bandpass(
    a: AnalogNode,
    low: float = 20.0,
    high: float = 80.0,
    n: float = 2.0,
    m: float = 2.0,
) -> AnalogNode:
    """Incoherent feed-forward band-detect response."""
    if not (0 < low < high):
        raise ValueError("bandpass needs 0 < low < high")
    return AnalogNode("bandpass", (a,), (float(low), float(high), float(n), float(m)), "band")


def log(a: AnalogNode, K: float = 10.0, amax: float = 100.0) -> AnalogNode:
    """Logarithmically compressed sensor, normalized to 0-100 a.u."""
    if K <= 0 or amax <= 0:
        raise ValueError("log needs positive K and amax")
    return AnalogNode("log", (a,), (float(K), float(amax)), "log")


def power(a: AnalogNode, p: float = 2.0, amax: float = 100.0) -> AnalogNode:
    """Power-law response, normalized to 0-100 a.u."""
    if amax <= 0:
        raise ValueError("power amax must be positive")
    return AnalogNode("power", (a,), (float(p), float(amax)), "power")


def exp_(a: AnalogNode, k: float = 3.0, amax: float = 100.0) -> AnalogNode:
    """Exponential response, normalized to 0-100 a.u."""
    if amax <= 0:
        raise ValueError("exp amax must be positive")
    return AnalogNode("exp", (a,), (float(k), float(amax)), "exp")


def _clip(x: float) -> float:
    return max(0.0, min(VMAX, x))


def _apply(node: AnalogNode, values: list[float]) -> float:
    op = node.op
    if op == "add":
        (weights,) = node.params
        raw = sum(w * v for w, v in zip(weights, values))
        return VMAX * math.tanh(max(0.0, raw) / VMAX)
    if op == "sub":
        return VMAX * math.tanh(max(0.0, values[0] - values[1]) / VMAX)
    if op == "mul":
        (_K,) = node.params
        a, b = values
        return VMAX * math.tanh((a * b / VMAX) / VMAX)
    if op == "div":
        (K,) = node.params
        a, b = values
        return VMAX * (a / (K + a)) * (K / (K + b))
    if op == "ratio":
        (eps,) = node.params
        a, b = values
        return VMAX * a / (a + b + eps)
    if op == "gain":
        (k,) = node.params
        return VMAX * math.tanh(max(0.0, k * values[0]) / VMAX)
    if op == "hill":
        K, n = node.params
        x = max(0.0, values[0])
        return VMAX * x ** n / (K ** n + x ** n)
    if op == "bandpass":
        low, high, n, m = node.params
        x = max(0.0, values[0])
        return VMAX * (x ** n / (low ** n + x ** n)) * (high ** m / (high ** m + x ** m))
    if op == "log":
        K, amax = node.params
        return _clip(VMAX * math.log1p(max(0.0, values[0]) / K) / math.log1p(amax / K))
    if op == "power":
        p, amax = node.params
        return _clip(VMAX * (max(0.0, values[0]) / amax) ** p)
    if op == "exp":
        k, amax = node.params
        return _clip(VMAX * (math.exp(k * min(max(0.0, values[0]), amax) / amax) - 1.0) / (math.exp(k) - 1.0))
    raise ValueError(f"unknown analog op {op}")


def _eval(node: AnalogNode, env: dict[str, float]) -> float:
    if node.op == "input":
        return float(env[node.params[0]])
    if node.op == "const":
        return float(node.params[0])
    return _apply(node, [_eval(a, env) for a in node.args])


def _topo(root: AnalogNode) -> list[AnalogNode]:
    out: list[AnalogNode] = []
    seen: set[int] = set()

    def visit(n: AnalogNode) -> None:
        if id(n) in seen:
            return
        seen.add(id(n))
        for a in n.args:
            visit(a)
        out.append(n)

    visit(root)
    return out


def _short(n: AnalogNode) -> str:
    if n.op == "input":
        return str(n.params[0])
    if n.op == "const":
        return f"{n.params[0]:g}"
    return n.label or n.op


def _label(n: AnalogNode) -> str:
    if n.op == "input":
        return str(n.params[0])
    if n.op == "const":
        return f"{n.params[0]:g}"
    return f"{n.label or n.op}({','.join(_short(a) for a in n.args)})"


def _jsonable(v):
    if isinstance(v, tuple):
        return [_jsonable(x) for x in v]
    if isinstance(v, float):
        return round(v, 6)
    return v


def _linspace(low: float, high: float, n: int) -> list[float]:
    if n <= 1:
        return [float(low)]
    step = (high - low) / (n - 1)
    return [float(low + i * step) for i in range(n)]


def _curve(output: AnalogNode, vary: AnalogNode, mid: dict[str, float], n: int = 81) -> dict:
    name = str(vary.params[0])
    xs = _linspace(float(vary.params[1]), float(vary.params[2]), n)
    ys = []
    for x in xs:
        env = dict(mid)
        env[name] = x
        ys.append(round(_eval(output, env), 3))
    return {"name": name, "x": [round(x, 3) for x in xs], "y": ys}


def _surface(output: AnalogNode, a: AnalogNode, b: AnalogNode, mid: dict[str, float], n: int = 31) -> dict:
    an, bn = str(a.params[0]), str(b.params[0])
    xs = _linspace(float(a.params[1]), float(a.params[2]), n)
    ys = _linspace(float(b.params[1]), float(b.params[2]), n)
    z = []
    for y in ys:
        row = []
        for x in xs:
            env = dict(mid)
            env[an] = x
            env[bn] = y
            row.append(round(_eval(output, env), 2))
        z.append(row)
    return {
        "x": [round(x, 2) for x in xs],
        "y": [round(y, 2) for y in ys],
        "z": z,
        "xname": an,
        "yname": bn,
    }


def _r2(actual: list[float], ideal: list[float]) -> float | None:
    mean = sum(ideal) / len(ideal)
    ss_tot = sum((v - mean) ** 2 for v in ideal)
    if ss_tot <= 1e-12:
        return None
    ss_res = sum((a - b) ** 2 for a, b in zip(actual, ideal))
    return round(1.0 - ss_res / ss_tot, 4)


def _ideal(output: AnalogNode, vary: AnalogNode, xs: list[float], mid: dict[str, float]) -> list[float] | None:
    """Ideal arithmetic curve for the operations that have one."""
    name = str(vary.params[0])
    args = output.args
    if output.op == "add":
        if any(a.op not in ("input", "const") for a in args):
            return None
        (weights,) = output.params
        out = []
        for x in xs:
            raw = 0.0
            for w, a in zip(weights, args):
                if a.op == "const":
                    raw += w * a.params[0]
                elif a.params[0] == name:
                    raw += w * x
                else:
                    raw += w * mid[a.params[0]]
            out.append(_clip(raw))
        return out
    if output.op == "sub" and all(a.op == "input" for a in args):
        a, b = args
        if a.params[0] == name:
            return [max(0.0, x - mid[b.params[0]]) for x in xs]
        if b.params[0] == name:
            return [max(0.0, mid[a.params[0]] - x) for x in xs]
    if output.op == "mul" and all(a.op == "input" for a in args):
        a, b = args
        if a.params[0] == name:
            return [x * mid[b.params[0]] / VMAX for x in xs]
        if b.params[0] == name:
            return [mid[a.params[0]] * x / VMAX for x in xs]
    if output.op == "ratio" and all(a.op == "input" for a in args):
        a, b = args
        if a.params[0] == name:
            return [VMAX * x / (x + mid[b.params[0]] + 1e-9) for x in xs]
        if b.params[0] == name:
            return [VMAX * mid[a.params[0]] / (mid[a.params[0]] + x + 1e-9) for x in xs]
    return None


def _metrics(output: AnalogNode, curves: dict[str, dict], n_nodes: int, n_ops: int) -> dict:
    first = next(iter(curves.values()))
    ys = first["y"]
    ideal = first.get("ideal")
    lo, hi = min(ys), max(ys)
    diffs = [b - a for a, b in zip(ys, ys[1:])]
    inc = sum(1 for d in diffs if d >= -1e-9) / max(1, len(diffs))
    dec = sum(1 for d in diffs if d <= 1e-9) / max(1, len(diffs))
    sat = sum(1 for y in ys if y > 95.0 or y < 5.0) / max(1, len(ys))
    dx = first["x"][1] - first["x"][0] if len(first["x"]) > 1 else 1.0
    slope = max((abs(d) / dx for d in diffs), default=0.0)
    return {
        "output_op": output.op,
        "output_label": _label(output),
        "linearity_r2": _r2(ys, ideal) if ideal else None,
        "dynamic_range_db": round(20.0 * math.log10((hi + 1e-9) / (lo + 1e-9)), 2) if lo > 0.05 else None,
        "monotonic": round(max(inc, dec), 3),
        "saturation_fraction": round(sat, 3),
        "max_slope_per_unit": round(slope, 3),
        "out_min": round(lo, 3),
        "out_max": round(hi, 3),
        "nodes": n_nodes,
        "operations": n_ops,
    }


def _simulate(
    nodes: list[AnalogNode],
    output: AnalogNode,
    ids: dict[int, str],
    host: dict,
    t_end: float = 120.0,
    dt: float = 0.5,
    step_t: float = 10.0,
) -> dict:
    inputs = [n for n in nodes if n.op == "input"]
    delta = math.log(2.0) / float(host["doubling"])
    state: dict[int, float] = {}
    for n in nodes:
        if n.op == "input":
            state[id(n)] = float(n.params[1])
        elif n.op == "const":
            state[id(n)] = float(n.params[0])
        else:
            state[id(n)] = 0.0
    series = {ids[id(n)]: [] for n in nodes}
    time: list[float] = []
    t = 0.0
    while t <= t_end + 1e-9:
        for n in inputs:
            state[id(n)] = float(n.params[2]) if t >= step_t else float(n.params[1])
        prev = dict(state)
        for n in nodes:
            if n.op in ("input", "const"):
                continue
            target = _apply(n, [prev[id(a)] for a in n.args])
            state[id(n)] = max(0.0, state[id(n)] + delta * (target - state[id(n)]) * dt)
        for n in nodes:
            series[ids[id(n)]].append(round(state[id(n)], 3))
        time.append(round(t, 3))
        t += dt
    return {
        "time": time,
        "series": series,
        "node_meta": {
            ids[id(n)]: {
                "label": _label(n),
                "op": n.op,
                "input": n.op == "input",
                "inducer": n.inducer,
            }
            for n in nodes
        },
        "input_ids": [ids[id(n)] for n in inputs],
        "output_id": ids[id(output)],
        "step": step_t,
        "delta_per_min": round(delta, 5),
    }


def _role(n: AnalogNode) -> str:
    if n.op == "add":
        (w,) = n.params
        return "sum weights=" + ",".join(f"{v:g}" for v in w)
    if n.op == "sub":
        return "subtract"
    if n.op == "mul":
        return f"multiply K={n.params[0]:g}"
    if n.op == "div":
        return f"divide K={n.params[0]:g}"
    if n.op == "ratio":
        return "ratio"
    if n.op == "gain":
        return f"gain k={n.params[0]:g}"
    if n.op == "hill":
        return f"hill K={n.params[0]:g} n={n.params[1]:g}"
    if n.op == "bandpass":
        return f"band {n.params[0]:g}-{n.params[1]:g}"
    if n.op == "log":
        return f"log K={n.params[0]:g}"
    if n.op == "power":
        return f"power p={n.params[0]:g}"
    if n.op == "exp":
        return f"exp k={n.params[0]:g}"
    return n.op


def assemble_analog(nodes: list[AnalogNode], output: AnalogNode, host: dict, build: dict | None = None) -> tuple[str, list[Part]]:
    build = _resolve_build(host, build)
    gc_target = float(host["gc"])
    rbs = build["rbs"]
    term = build["term"]
    ids = {id(n): f"n{i + 1}" for i, n in enumerate(nodes)}
    chunks: list[tuple[str, str, str]] = [
        ("backbone", f"origin {build['origin']}", _dna(f"backbone-{build['backbone']}", 1400, gc_target=gc_target))
    ]
    for n in nodes:
        if n.op != "input":
            continue
        name = str(n.params[0])
        chunks.append(
            (
                f"sensor_{name}",
                f"inducer {n.inducer or name} · sensor {name} [{n.params[1]:g}-{n.params[2]:g}]",
                _promoter("J23100", gc_target, build["promoter"]) + rbs + _dna("cds-AraC", 900, True, gc_target) + term,
            )
        )
    for i, n in enumerate(nodes):
        if n.op in ("input", "const"):
            continue
        cassette = _cello(i)
        chunks.append(
            (
                f"op_{ids[id(n)]}_{cassette['name']}",
                f"{_role(n)} · Cello {cassette['name']}",
                cassette["sequence"],
            )
        )
    rep = REPORTERS[build["reporter"]]
    chunks.append(
        (
            f"reporter_{build['reporter']}",
            f"reporter {rep['label']} · {_label(output)}",
            _promoter("analog-reporter", gc_target, build["promoter"]) + rbs + _dna(f"cds-{build['reporter']}", rep["length"], True, gc_target) + term,
        )
    )
    dna = ""
    parts: list[Part] = []
    for name, role, seq in chunks:
        start = len(dna)
        dna += seq
        parts.append(Part(name, role, start, len(dna), seq))
    return dna, parts


@dataclass
class AnalogResult:
    organism: str
    host: dict
    output_id: str
    inputs: list[dict]
    nodes: list[dict]
    edges: list[dict]
    curves: dict
    surface: dict | None
    metrics: dict
    simulation: dict
    dna: str
    parts: list[Part]
    build: dict = field(default_factory=dict)
    logs: list[str] = field(default_factory=list)
    sources: dict = field(default_factory=lambda: dict(ANALOG_SOURCES))

    def summary(self) -> str:
        m = self.metrics
        lines = [
            f"mode=analog host={self.organism} output={m['output_label']}",
            f"operations={m['operations']} nodes={m['nodes']}",
        ]
        if m["linearity_r2"] is not None:
            lines.append(f"linearity R2={m['linearity_r2']:.4f}")
        lines.append(
            f"output range={m['out_min']:.2f}-{m['out_max']:.2f} a.u. "
            f"monotonic={m['monotonic']:.2f} saturation={m['saturation_fraction']:.2f}"
        )
        return "\n".join(lines)

    def construct_summary(self) -> str:
        return f"DNA={len(self.dna)} bp GC={gc(self.dna):.1f}% parts={len(self.parts)}"

    def to_dict(self) -> dict:
        return {
            "mode": "analog",
            "organism": self.organism,
            "host": self.host,
            "build": self.build,
            "output_id": self.output_id,
            "inputs": self.inputs,
            "nodes": self.nodes,
            "edges": self.edges,
            "curves": self.curves,
            "surface": self.surface,
            "metrics": self.metrics,
            "simulation": self.simulation,
            "dna": self.dna,
            "dna_length": len(self.dna),
            "gc": round(gc(self.dna), 2),
            "parts": [
                {"name": p.name, "role": p.role, "start": p.start, "end": p.end}
                for p in self.parts
            ],
            "logs": self.logs,
            "sources": self.sources,
        }


@dataclass
class AnalogDesign:
    """A composable analog computation. Build it with input/add/hill/etc."""

    output: AnalogNode
    organism: str = "E. coli K-12"
    name: str = "analog"
    parts: dict | Build | None = None
    reporters: list | None = None

    def compile(self) -> AnalogResult:
        """Evaluate the graph, fit its response curves and assemble the DNA."""
        if self.organism not in HOSTS:
            raise ValueError(f"unknown organism '{self.organism}'; choose from {HOST_NAMES}")
        host = HOSTS[self.organism]
        build = _resolve_build(host, self.parts)
        if self.reporters is not None:
            if len(self.reporters) != 1:
                raise ValueError("AnalogDesign needs exactly one output reporter")
            item = self.reporters[0]
            spec = item if isinstance(item, Reporter) else reporter("Y", item)
            build = _apply_reporter(build, spec)
        nodes = _topo(self.output)
        ids = {id(n): f"n{i + 1}" for i, n in enumerate(nodes)}
        inputs = [n for n in nodes if n.op == "input"]
        if not inputs:
            raise ValueError("an analog design needs at least one input()")
        names = [str(n.params[0]) for n in inputs]
        if len(names) != len(set(names)):
            raise ValueError("input names must be unique")
        mid = {str(n.params[0]): (float(n.params[1]) + float(n.params[2])) / 2.0 for n in inputs}
        curves = {str(n.params[0]): _curve(self.output, n, mid) for n in inputs}
        for name, curve in curves.items():
            ideal = _ideal(self.output, next(n for n in inputs if n.params[0] == name), curve["x"], mid)
            if ideal is not None:
                curve["ideal"] = [round(v, 3) for v in ideal]
        surface = _surface(self.output, inputs[0], inputs[1], mid) if len(inputs) >= 2 else None
        metrics = _metrics(self.output, curves, len(nodes), sum(1 for n in nodes if n.op not in ("input", "const")))
        simulation = _simulate(nodes, self.output, ids, host)
        dna, parts = assemble_analog(nodes, self.output, host, build)
        graph_nodes = [
            {
                "id": ids[id(n)],
                "op": n.op,
                "label": _label(n),
                "short": _short(n),
                "params": _jsonable(n.params),
                "args": [ids[id(a)] for a in n.args],
                "inducer": n.inducer,
            }
            for n in nodes
        ]
        edges = [{"from": ids[id(a)], "to": ids[id(n)]} for n in nodes for a in n.args]
        logs = [
            f"host={self.organism} ({host['gram']}, GC {host['gc']}%, {host['doubling']} min, {host['origin']})",
            f"parts: promoter={build['promoter']} rbs={build['rbs_choice']} term={build['terminator']} backbone={build['backbone_choice']}",
            "operations: " + ", ".join(_label(n) for n in nodes if n.op not in ("input", "const")),
            f"output range={metrics['out_min']:.2f}-{metrics['out_max']:.2f} a.u.; monotonic={metrics['monotonic']:.2f}",
            f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%",
            "sources: Daniel 2013; Bashor 2019; Basu 2005; Rubens 2016",
        ]
        for n in inputs:
            logs.insert(2, f"input {n.params[0]} range={n.params[1]:g}-{n.params[2]:g} a.u.")
        return AnalogResult(
            organism=self.organism,
            host=host,
            output_id=ids[id(self.output)],
            inputs=[
                {
                    "id": ids[id(n)],
                    "name": str(n.params[0]),
                    "low": float(n.params[1]),
                    "high": float(n.params[2]),
                    "inducer": n.inducer,
                }
                for n in inputs
            ],
            nodes=graph_nodes,
            edges=edges,
            curves=curves,
            surface=surface,
            metrics=metrics,
            simulation=simulation,
            dna=dna,
            parts=parts,
            build=build,
            logs=logs,
        )


# Natural aliases for user programs.
input = input_
exp = exp_

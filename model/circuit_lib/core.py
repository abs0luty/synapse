"""Composable transcription–degradation circuits.

The interface is ordinary Python. A node is a protein signal; edges are
activation or repression; `A + B + C` builds a circuit. The compiler
synthesizes each target waveform, assigns ssrA tags, and checks a shared
ClpX pool.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from itertools import product
from typing import Iterable, Sequence

import numpy as np

T = np.linspace(0.0, 200.0, 2001)
DT = float(T[1] - T[0])


@dataclass(frozen=True)
class Params:
    k_prod: float = 100.0
    delta: float = 0.01
    B: float = 50.0
    u_basal: float = 0.01
    u_max: float = 1.0
    K_a: float = 50.0
    n: float = 2.0
    aTc_max: float = 200.0


@dataclass(frozen=True)
class Tag:
    name: str
    Vmax: float
    Km: float


TAGS = [
    Tag("no_tag", 0.0, 100.0),
    Tag("AANDENYALAA", 100.0, 100.0),
    Tag("intermediate", 150.0, 80.0),
    Tag("LAA-LAA", 200.0, 60.0),
    Tag("strong", 300.0, 60.0),
]


@dataclass(frozen=True)
class Waveform:
    P: np.ndarray
    dP: np.ndarray


@dataclass(frozen=True)
class TimeGate:
    """A smooth temporal condition: start <= t <= end."""

    start: float | None = None
    end: float | None = None
    width: float = 1.0

    def apply(self, P: np.ndarray, dP: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        if self.width <= 0:
            raise ValueError("gate width must be positive")
        if self.start is not None:
            s1, d1 = _sig(T, self.start, 1.0 / self.width)
        else:
            s1, d1 = np.ones_like(T), np.zeros_like(T)
        if self.end is not None:
            s2, d2 = _sig(T, self.end, 1.0 / self.width)
        else:
            s2, d2 = np.zeros_like(T), np.zeros_like(T)
        mask = s1 * (1.0 - s2)
        dmask = d1 * (1.0 - s2) - s1 * d2
        return P * mask, dP * mask + P * dmask


def _sig(t: np.ndarray, t0: float, k: float) -> tuple[np.ndarray, np.ndarray]:
    s = 1.0 / (1.0 + np.exp(-k * (t - t0)))
    return s, k * s * (1.0 - s)


def pulse(start: float, end: float, amplitude: float, k: float) -> Waveform:
    if not (0 <= start < end <= 200):
        raise ValueError("pulse needs 0 <= start < end <= 200")
    s1, d1 = _sig(T, start, k)
    s2, d2 = _sig(T, end, k)
    return Waveform(amplitude * (s1 - s2), amplitude * (d1 - d2))


def step(start: float, amplitude: float, k: float) -> Waveform:
    if not (0 <= start <= 200):
        raise ValueError("step start must be in [0, 200]")
    s, ds = _sig(T, start, k)
    return Waveform(amplitude * s, amplitude * ds)


def sine(start: float, end: float, period: float, amplitude: float) -> Waveform:
    if not (0 <= start < end <= 200) or period <= 0:
        raise ValueError("sine needs 0 <= start < end <= 200 and period > 0")
    P = np.zeros_like(T)
    dP = np.zeros_like(T)
    mask = (T >= start) & (T <= end)
    x = (T[mask] - start) / period
    P[mask] = amplitude * 0.5 * (1.0 - np.cos(2.0 * np.pi * x))
    dP[mask] = amplitude * 0.5 * (2.0 * np.pi / period) * np.sin(2.0 * np.pi * x)
    return Waveform(P, dP)


def ramp(start: float, end: float, amplitude: float) -> Waveform:
    if not (0 <= start < end <= 200):
        raise ValueError("ramp needs 0 <= start < end <= 200")
    x = np.clip((T - start) / (end - start), 0.0, 1.0)
    P = amplitude * (3.0 * x * x - 2.0 * x * x * x)
    dP = np.where((x > 0) & (x < 1), amplitude * (6.0 * x - 6.0 * x * x) / (end - start), 0.0)
    return Waveform(P, dP)


@dataclass(frozen=True)
class Regulation:
    kind: str
    node: "Node"
    K: float = 40.0
    n: float = 2.0

    def __and__(self, other: "Regulation") -> "RegulationSet":
        return RegulationSet([self, other])


@dataclass(frozen=True)
class RegulationSet:
    items: list[Regulation]

    def __and__(self, other: Regulation) -> "RegulationSet":
        return RegulationSet([*self.items, other])


def activate(node: "Node", K: float = 40.0, n: float = 2.0) -> Regulation:
    return Regulation("activate", node, K, n)


def repress(node: "Node", K: float = 40.0, n: float = 2.0) -> Regulation:
    return Regulation("repress", node, K, n)


@dataclass
class Node:
    name: str
    source: Waveform | None = None
    regulators: list[Regulation] = field(default_factory=list)
    delay: float = 0.0
    gain: float = 1.0
    amplitude: float = 80.0
    basal: float = 0.0
    gate: TimeGate | None = None

    def after(self, start: float, width: float = 1.0) -> "Node":
        return replace(self, gate=TimeGate(start=start, width=width))

    def before(self, end: float, width: float = 1.0) -> "Node":
        return replace(self, gate=TimeGate(end=end, width=width))

    def between(self, start: float, end: float, width: float = 1.0) -> "Node":
        return replace(self, gate=TimeGate(start=start, end=end, width=width))

    def __add__(self, other: "Node | Circuit") -> "Circuit":
        return Circuit([self]) + other

    def __radd__(self, other: "Circuit") -> "Circuit":
        return other + self


def source(name: str, wave: Waveform) -> Node:
    return Node(name=name, source=wave)


def signal(
    name: str,
    regulators: Regulation | RegulationSet | Sequence[Regulation],
    *,
    delay: float = 0.0,
    gain: float = 1.0,
    amplitude: float = 80.0,
    basal: float = 0.0,
) -> Node:
    if isinstance(regulators, Regulation):
        regs = [regulators]
    elif isinstance(regulators, RegulationSet):
        regs = list(regulators.items)
    else:
        regs = list(regulators)
    if not regs:
        raise ValueError(f"signal '{name}' needs at least one regulator")
    return Node(
        name=name,
        regulators=regs,
        delay=delay,
        gain=gain,
        amplitude=amplitude,
        basal=basal,
    )


@dataclass
class NodeResult:
    name: str
    tag: Tag
    P: np.ndarray
    dP: np.ndarray
    u: np.ndarray
    output: np.ndarray
    vmax_req: float
    vmax_eff: float
    max_u: float
    max_atc: float
    status: str


@dataclass
class Compilation:
    nodes: list[NodeResult]
    pool_load: float
    feasible: bool
    strategy: str
    errors: list[str] = field(default_factory=list)


class Circuit:
    def __init__(self, nodes: Iterable[Node] = ()):
        self.nodes: list[Node] = list(nodes)

    def add(self, item: "Node | Circuit") -> "Circuit":
        if isinstance(item, Circuit):
            self.nodes.extend(item.nodes)
        else:
            self.nodes.append(item)
        return self

    def __add__(self, item: "Node | Circuit") -> "Circuit":
        return Circuit([*self.nodes]).add(item)

    def __radd__(self, item: "Node") -> "Circuit":
        return Circuit([item, *self.nodes])

    def __iadd__(self, item: "Node | Circuit") -> "Circuit":
        return self.add(item)

    def __len__(self) -> int:
        return len(self.nodes)

    def _validate(self) -> list[str]:
        errors: list[str] = []
        names = [n.name for n in self.nodes]
        if len(set(names)) != len(names):
            errors.append("signal names must be unique")
        by_name = {n.name: n for n in self.nodes}
        for n in self.nodes:
            if n.source and n.regulators:
                errors.append(f"{n.name}: source and regulators are mutually exclusive")
            if not n.source and not n.regulators:
                errors.append(f"{n.name}: needs a source or at least one regulator")
            for r in n.regulators:
                if r.node.name not in by_name:
                    errors.append(f"{n.name}: unknown regulator {r.node.name}")
                if r.node.name == n.name:
                    errors.append(f"{n.name}: self-regulation is not supported")
        if not any(n.source for n in self.nodes):
            errors.append("circuit needs at least one source")
        if _has_cycle(self.nodes):
            errors.append("regulatory graph contains a cycle")
        return errors

    def _topo(self) -> list[Node]:
        by_name = {n.name: n for n in self.nodes}
        out: list[Node] = []
        seen: set[str] = set()

        def visit(n: Node) -> None:
            if n.name in seen:
                return
            for r in n.regulators:
                visit(by_name[r.node.name])
            seen.add(n.name)
            out.append(n)

        for n in self.nodes:
            visit(n)
        return out

    def _targets(self) -> dict[str, Waveform]:
        out: dict[str, Waveform] = {}
        for node in self._topo():
            if node.source is not None:
                P0, dP0 = node.source.P, node.source.dP
                if node.gate is not None:
                    P0, dP0 = node.gate.apply(P0, dP0)
                out[node.name] = Waveform(P0, dP0)
                continue
            P = np.zeros_like(T)
            shift = max(0, int(round(node.delay / DT)))
            for i in range(len(T)):
                drive = node.basal + node.gain
                for reg in node.regulators:
                    parent = out[reg.node.name].P
                    j = i - shift
                    x = float(parent[j]) if j >= 0 else 0.0
                    if reg.kind == "activate":
                        drive *= x / (reg.K + x)
                    else:
                        drive *= 1.0 / (1.0 + (x / reg.K) ** reg.n)
                P[i] = max(0.0, min(120.0, node.amplitude * drive))
            dP = np.gradient(P, DT)
            if node.gate is not None:
                P, dP = node.gate.apply(P, dP)
            out[node.name] = Waveform(P, dP)
        return out

    def compile(self, tags: Sequence[Tag] = TAGS, params: Params = Params()) -> Compilation:
        errors = self._validate()
        if errors:
            return Compilation([], 0.0, False, "none", errors)
        target = self._targets()
        if len(self.nodes) <= 5:
            best: Compilation | None = None
            best_score = -np.inf
            for combo in product(tags, repeat=len(self.nodes)):
                c = _evaluate(self.nodes, target, list(combo), params)
                s = _score(c, params)
                if s > best_score:
                    best, best_score = c, s
            assert best is not None
            best.strategy = "exhaustive"
            return best
        # Longer additive circuits: choose tags greedily in topological order.
        chosen: list[Tag] = []
        nodes = self._topo()
        for i in range(len(nodes)):
            best_tag = tags[0]
            best_s = -np.inf
            for tag in tags:
                trial = [*chosen, tag]
                # only evaluate a prefix; pad remaining with the first tag
                padded = trial + [tags[-1]] * (len(nodes) - len(trial))
                c = _evaluate(nodes, target, padded, params)
                s = _score(c, params)
                if s > best_s:
                    best_s, best_tag = s, tag
            chosen.append(best_tag)
        c = _evaluate(nodes, target, chosen, params)
        c.strategy = "greedy"
        return c


def _has_cycle(nodes: list[Node]) -> bool:
    state: dict[str, int] = {}
    by_name = {n.name: n for n in nodes}

    def visit(n: Node) -> bool:
        s = state.get(n.name, 0)
        if s == 1:
            return True
        if s == 2:
            return False
        state[n.name] = 1
        for r in n.regulators:
            if visit(by_name[r.node.name]):
                return True
        state[n.name] = 2
        return False

    return any(visit(n) for n in nodes)


def _atc_from_u(u: np.ndarray, p: Params) -> np.ndarray:
    out = np.full_like(u, np.inf, dtype=float)
    ok = (u > p.u_basal) & (u < p.u_max)
    out[ok] = p.K_a * ((u[ok] - p.u_basal) / (p.u_max - u[ok])) ** (1.0 / p.n)
    out[u <= p.u_basal] = 0.0
    return out


def _evaluate(nodes: list[Node], target: dict[str, Waveform], tags: list[Tag], p: Params) -> Compilation:
    order = {n.name: i for i, n in enumerate(nodes)}
    tags_by_name = {n.name: tags[i] for i, n in enumerate(nodes)}
    names = [n.name for n in nodes]
    vmax = np.array([tags_by_name[n].Vmax for n in names])
    Km = np.array([tags_by_name[n].Km for n in names])
    P = np.stack([target[n].P for n in names])
    dP = np.stack([target[n].dP for n in names])

    v = np.zeros_like(P)
    for i in range(len(names)):
        cross = np.zeros_like(T)
        for j in range(len(names)):
            if i != j:
                cross += P[j] / Km[j]
        v[i] = vmax[i] * P[i] / (Km[i] * (1.0 + cross) + P[i] + p.B)

    results: list[NodeResult] = []
    for i, name in enumerate(names):
        u = (dP[i] + p.delta * P[i] + v[i]) / p.k_prod
        max_u = float(np.max(u))
        max_atc = float(np.max(_atc_from_u(u, p)))
        req = 0.0
        for k in range(len(T)):
            need = -dP[i, k] - p.delta * P[i, k]
            if need <= 0:
                continue
            if P[i, k] <= 1e-6:
                if need > 1e-6:
                    req = np.inf
                continue
            cross = sum(P[j, k] / Km[j] for j in range(len(names)) if j != i)
            req = max(req, need * (Km[i] * (1.0 + cross) + P[i, k] + p.B) / P[i, k])
        tag_limited = vmax[i] < req
        promoter_limited = max_u > p.u_max + 1e-9
        atc_limited = max_atc > p.aTc_max + 1e-9
        if not np.isfinite(req):
            status = "zero-touch"
        elif tag_limited:
            status = "tag-limited"
        elif promoter_limited:
            status = "promoter-limited"
        elif atc_limited:
            status = "inducer-limited"
        else:
            status = "feasible"
        results.append(
            NodeResult(
                name=name,
                tag=tags_by_name[name],
                P=P[i],
                dP=dP[i],
                u=u,
                output=P[i].copy(),
                vmax_req=req,
                vmax_eff=float(vmax[i]),
                max_u=max_u,
                max_atc=max_atc,
                status=status,
            )
        )

    # simulate the coupled ODE with clipped inputs
    y = P[:, 0].copy()
    out = np.zeros_like(P)
    out[:, 0] = y
    for k in range(1, len(T)):
        dt = T[k] - T[k - 1]
        current = y.copy()
        for i in range(len(names)):
            cross = sum(current[j] / Km[j] for j in range(len(names)) if j != i)
            d = vmax[i] * current[i] / max(1e-9, Km[i] * (1.0 + cross) + current[i] + p.B)
            u_clip = min(p.u_max, max(p.u_basal, results[i].u[k]))
            y[i] = max(0.0, current[i] + (p.k_prod * u_clip - p.delta * current[i] - d) * dt)
        out[:, k] = y
    for i, r in enumerate(results):
        r.output = out[i]

    pool_load = 0.0
    for k in range(len(T)):
        load = 0.0
        for i in range(len(names)):
            load += v[i, k] / vmax[i] if vmax[i] > 0 else np.inf
        pool_load = max(pool_load, load)
    pool_limited = pool_load > 1.0 + 1e-9
    feasible = (not pool_limited) and all(r.status == "feasible" for r in results)
    return Compilation(results, pool_load, feasible, "exhaustive")


def _score(c: Compilation, p: Params) -> float:
    margins = [min(p.u_max - r.max_u, r.vmax_eff - r.vmax_req) for r in c.nodes]
    return (
        (1000.0 if c.feasible else 0.0)
        + 100.0 * sum(r.status == "feasible" for r in c.nodes)
        + (min(margins) if margins else 0.0)
        - 10.0 * max(0.0, c.pool_load - 1.0)
    )

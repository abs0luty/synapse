"""State layer: feedback networks, toggle memory and state designs."""
from __future__ import annotations
from dataclasses import dataclass, field, replace
import math
from typing import Iterable
from .data import *
from .data import _dna, _degron_delta
from .construct import *
from .construct import _apply_reporter, _promoter, _resolve_build, _cello, _cello_gate

# ---------------------------------------------------------------------------
# Stateful / feedback layer
#
# State nodes may regulate each other in cycles. A node integrates activator
# and repressor inputs through Hill terms and is removed by dilution. This is
# the layer used for bistable toggle memory, self-activating memory, and
# pulse-set / pulse-reset latches.
# ---------------------------------------------------------------------------

@dataclass(frozen=True)
class StateInput:
    name: str
    pulses: tuple[tuple[float, float], ...] = ()
    level: float = 100.0
    inducer: str = ""

    def value(self, t: float) -> float:
        for start, end in self.pulses:
            if start <= t < end:
                return self.level
        return 0.0


@dataclass(eq=False)
class StateNode:
    name: str
    basal: float = 1.0
    gain: float = 100.0
    K: float = 25.0
    n: float = 3.0
    delta: float = 0.05
    initial: float = 0.0
    vmax: float = 100.0
    activation: str = "and"
    gate: str = ""
    activators: list = field(default_factory=list)
    repressors: list = field(default_factory=list)


class StateNetwork:
    """A feedback-capable network of inputs and protein state nodes."""

    def __init__(self):
        self.inputs: list[StateInput] = []
        self.nodes: list[StateNode] = []

    def input(self, name, pulses=(), level: float = 100.0, inducer=None) -> StateInput:
        if isinstance(name, Inducer):
            label = name.name
            molecule = name.molecule
        else:
            label = str(name)
            molecule = ""
        if inducer is not None:
            molecule = inducer.molecule if isinstance(inducer, Inducer) else str(inducer)
        entry = StateInput(
            label,
            tuple((float(a), float(b)) for a, b in pulses),
            float(level),
            molecule,
        )
        self.inputs.append(entry)
        return entry

    def node(
        self,
        name: str,
        *,
        basal: float = 1.0,
        gain: float = 100.0,
        K: float = 25.0,
        n: float = 3.0,
        delta: float = 0.05,
        initial: float = 0.0,
        vmax: float = 100.0,
        activation: str = "and",
        gate: str = "",
    ) -> StateNode:
        if activation not in ("and", "or"):
            raise ValueError("activation must be 'and' or 'or'")
        entry = StateNode(
            str(name), float(basal), float(gain), float(K), float(n),
            float(delta), float(initial), float(vmax), activation, str(gate),
        )
        self.nodes.append(entry)
        return entry

    def activate(self, source, target: StateNode) -> None:
        if target not in self.nodes:
            raise ValueError("target must belong to this network")
        target.activators.append(source)

    def repress(self, source, target: StateNode) -> None:
        if target not in self.nodes:
            raise ValueError("target must belong to this network")
        target.repressors.append(source)

    def by_name(self, name: str) -> StateNode:
        for node in self.nodes:
            if node.name == name:
                return node
        raise ValueError(f"unknown state node '{name}'")


def _state_source_value(source, values: dict[str, float], t: float) -> float:
    if isinstance(source, StateInput):
        return source.value(t)
    return values.get(source.name, 0.0)


def _state_derivative(network: StateNetwork, values: dict[str, float], t: float) -> dict[str, float]:
    out: dict[str, float] = {}
    for node in network.nodes:
        if node.activators:
            terms = []
            for source in node.activators:
                x = max(0.0, _state_source_value(source, values, t))
                terms.append(x / (node.K + x) if x > 0 else 0.0)
            if node.activation == "or":
                activation = 1.0
                for term in terms:
                    activation *= 1.0 - term
                activation = 1.0 - activation
            else:
                activation = 1.0
                for term in terms:
                    activation *= term
            drive = node.basal + node.gain * activation
        else:
            drive = node.basal
        if node.repressors:
            repression = 1.0
            for source in node.repressors:
                x = max(0.0, _state_source_value(source, values, t))
                repression *= 1.0 / (1.0 + (x / node.K) ** node.n)
            drive *= repression
        out[node.name] = drive - node.delta * values.get(node.name, 0.0)
    return out


def _simulate_state(network: StateNetwork, duration: float, dt: float) -> dict:
    values = {node.name: node.initial for node in network.nodes}
    time: list[float] = []
    series: dict[str, list[float]] = {f"input:{entry.name}": [] for entry in network.inputs}
    series.update({f"state:{node.name}": [] for node in network.nodes})
    t = 0.0
    steps = int(round(duration / dt))
    for _ in range(steps + 1):
        for entry in network.inputs:
            series[f"input:{entry.name}"].append(round(entry.value(t), 2))
        for node in network.nodes:
            series[f"state:{node.name}"].append(round(values[node.name], 2))
        k1 = _state_derivative(network, values, t)
        v2 = {name: max(0.0, values[name] + 0.5 * dt * k1[name]) for name in values}
        k2 = _state_derivative(network, v2, t + 0.5 * dt)
        v3 = {name: max(0.0, values[name] + 0.5 * dt * k2[name]) for name in values}
        k3 = _state_derivative(network, v3, t + 0.5 * dt)
        v4 = {name: max(0.0, values[name] + dt * k3[name]) for name in values}
        k4 = _state_derivative(network, v4, t + dt)
        values = {
            name: min(
                next(node.vmax for node in network.nodes if node.name == name),
                max(0.0, values[name] + (dt / 6.0) * (k1[name] + 2.0 * k2[name] + 2.0 * k3[name] + k4[name])),
            )
            for name in values
        }
        time.append(round(t, 2))
        t += dt
    return {
        "time": time,
        "series": series,
        "inputs": [entry.name for entry in network.inputs],
        "states": [node.name for node in network.nodes],
        "vmax": {node.name: node.vmax for node in network.nodes},
        "pulses": [
            {"name": entry.name, "start": a, "end": b, "level": entry.level}
            for entry in network.inputs
            for a, b in entry.pulses
        ],
        "dt": dt,
        "duration": duration,
    }


def _state_metrics(sim: dict, output: str) -> dict:
    y = sim["series"][f"state:{output}"]
    time = sim["time"]
    maxima = sim.get("vmax", {})
    half = 0.5 * maxima.get(output, 100.0)
    switches = 0
    previous = y[0] > half
    first_on = None
    for value, t in zip(y, time):
        high = value > half
        if high != previous:
            switches += 1
            if high and first_on is None:
                first_on = t
        previous = high
    final = y[-1]
    finals = {
        name: sim["series"][f"state:{name}"][-1]
        for name in sim["states"]
    }
    last_pulse_end = max((pulse["end"] for pulse in sim["pulses"]), default=0.0)
    retained = any(value > 0.5 * maxima.get(name, 100.0) for name, value in finals.items()) and last_pulse_end < time[-1]
    return {
        "output": output,
        "final_output": round(final, 2),
        "final_state": {name: round(value, 2) for name, value in finals.items()},
        "max_output": round(max(y), 2),
        "min_output": round(min(y), 2),
        "switches": switches,
        "first_on_min": first_on,
        "memory_retained": retained,
        "duration_min": sim["duration"],
        "inputs": len(sim["inputs"]),
        "states": len(sim["states"]),
    }


def _state_graph(network: StateNetwork, output: str) -> tuple[list[dict], list[dict]]:
    nodes: list[dict] = [
        {
            "id": f"in:{entry.name}",
            "label": entry.name,
            "op": "input",
            "kind": "input",
            "sub": f"inducer · {entry.inducer}" if entry.inducer else "input",
            "inducer": entry.inducer,
            "meta": "pulse input",
        }
        for entry in network.inputs
    ]
    for node in network.nodes:
        nodes.append(
            {
                "id": f"st:{node.name}",
                "label": node.name,
                "op": "state",
                "kind": "output" if node.name == output else "gate",
                "meta": f"basal={node.basal:g} gain={node.gain:g} K={node.K:g} n={node.n:g}",
            }
        )
    nodes.append({"id": "GFP", "label": "GFP", "op": "reporter", "kind": "output", "meta": ""})
    edges: list[dict] = []
    for node in network.nodes:
        for source in node.activators:
            source_id = f"in:{source.name}" if isinstance(source, StateInput) else f"st:{source.name}"
            edges.append({"from": source_id, "to": f"st:{node.name}", "sign": "+"})
        for source in node.repressors:
            source_id = f"in:{source.name}" if isinstance(source, StateInput) else f"st:{source.name}"
            edges.append({"from": source_id, "to": f"st:{node.name}", "sign": "-"})
    edges.append({"from": f"st:{output}", "to": "GFP", "sign": "+"})
    return nodes, edges


def assemble_state(network: StateNetwork, output: str, host: dict, build: dict | None = None) -> tuple[str, list[Part]]:
    build = _resolve_build(host, build)
    gc_target = float(host["gc"])
    rbs = build["rbs"]
    term = build["term"]
    chunks: list[tuple[str, str, str]] = [
        ("backbone", f"origin {build['origin']}", _dna(f"backbone-{build['backbone']}", 1400, gc_target=gc_target))
    ]
    for entry in network.inputs:
        chunks.append(
            (
                f"sensor_{entry.name}",
                f"inducer {entry.inducer or entry.name} · pulse input {entry.name}",
                _promoter("J23100", gc_target, build["promoter"]) + rbs + _dna("cds-AraC", 900, True, gc_target) + term,
            )
        )
    for i, node in enumerate(network.nodes):
        acts = ",".join(source.name for source in node.activators) or "none"
        reps = ",".join(source.name for source in node.repressors) or "none"
        cassette = _cello_gate(node.gate) if node.gate else _cello(i)
        chunks.append(
            (
                f"state_{node.name}_{cassette['name']}",
                f"state {node.name}: act={acts} rep={reps} · Cello {cassette['name']}",
                cassette["sequence"],
            )
        )
    rep = REPORTERS[build["reporter"]]
    chunks.append(
        (
            f"reporter_{build['reporter']}",
            f"reporter {rep['label']} · {output}",
            _promoter("state-reporter", gc_target, build["promoter"]) + rbs + _dna(f"cds-{build['reporter']}", rep["length"], True, gc_target) + term,
        )
    )
    dna = ""
    parts: list[Part] = []
    for name, role, seq in chunks:
        start = len(dna)
        dna += seq
        parts.append(Part(name, role, start, len(dna), seq))
    return dna, parts


def _state_spec(network: StateNetwork, duration: float, dt: float, output: str) -> dict:
    def ref(source):
        return {"kind": "input" if isinstance(source, StateInput) else "state", "name": source.name}

    return {
        "duration": float(duration),
        "dt": float(dt),
        "output": output,
        "inputs": [
            {
                "name": entry.name,
                "pulses": [[float(a), float(b)] for a, b in entry.pulses],
                "level": float(entry.level),
                "inducer": entry.inducer,
            }
            for entry in network.inputs
        ],
        "nodes": [
            {
                "name": node.name,
                "basal": node.basal,
                "gain": node.gain,
                "K": node.K,
                "n": node.n,
                "delta": node.delta,
                "initial": node.initial,
                "vmax": node.vmax,
                "activation": node.activation,
                "activators": [ref(source) for source in node.activators],
                "repressors": [ref(source) for source in node.repressors],
            }
            for node in network.nodes
        ],
    }


@dataclass
class StateResult:
    organism: str
    host: dict
    build: dict
    output: str
    duration: float
    unit: str
    nodes: list[dict]
    edges: list[dict]
    metrics: dict
    simulation: dict
    spec: dict
    dna: str
    parts: list[Part]
    logs: list[str] = field(default_factory=list)

    def summary(self) -> str:
        m = self.metrics
        return "\n".join(
            [
                f"mode=state host={self.organism} output={self.output} duration={self.duration:g} {self.unit}",
                f"states={m['states']} inputs={m['inputs']} switches={m['switches']} final={m['final_output']:.2f}",
                f"memory_retained={m['memory_retained']}",
            ]
        )

    def construct_summary(self) -> str:
        return f"DNA={len(self.dna)} bp GC={gc(self.dna):.1f}% parts={len(self.parts)}"

    def to_dict(self) -> dict:
        return {
            "mode": "state",
            "organism": self.organism,
            "host": self.host,
            "build": self.build,
            "output": self.output,
            "duration": self.duration,
            "unit": self.unit,
            "nodes": self.nodes,
            "edges": self.edges,
            "metrics": self.metrics,
            "simulation": self.simulation,
            "state_spec": self.spec,
            "dna": self.dna,
            "dna_length": len(self.dna),
            "gc": round(gc(self.dna), 2),
            "parts": [{"name": p.name, "role": p.role, "start": p.start, "end": p.end} for p in self.parts],
            "logs": self.logs,
            "sources": {
                "toggle_switch": "Gardner TS, Cantor CR, Collins JJ. Construction of a genetic toggle switch in Escherichia coli. Nature. 2000;403(6767):339-342. doi:10.1038/35002131",
                "latches": "Ajo-Franklin CM, Drubin DA, Eskin JA, Gee EPS, Landgraf D, Phillips I, Silver PA. Rational design of memory in eukaryotic cells. Genes Dev. 2007;21(18):2271-2276. doi:10.1101/gad.1586107",
                "state_machines": "Roquet N, Soleimany AP, Ferris AC, Aaronson S, Lu TK. Synthetic recombinase-based state machines in living cells. Science. 2016;353(6297):aad8559. doi:10.1126/science.aad8559",
            },
        }


@dataclass
class StateDesign:
    network: StateNetwork
    output: str | StateNode
    duration: float = 180.0
    dt: float = 0.25
    organism: str = "E. coli K-12"
    parts: dict | Build | None = None
    unit: str = "min"
    name: str = "state"
    reporters: list | None = None

    def compile(self) -> StateResult:
        """Simulate the feedback network and assemble the state construct."""
        if self.organism not in HOSTS:
            raise ValueError(f"unknown organism '{self.organism}'; choose from {HOST_NAMES}")
        if self.duration <= 0 or self.dt <= 0:
            raise ValueError("duration and dt must be positive")
        output_name = self.output.name if isinstance(self.output, StateNode) else str(self.output)
        self.network.by_name(output_name)
        host = HOSTS[self.organism]
        build = _resolve_build(host, self.parts)
        if self.reporters is not None:
            if len(self.reporters) != 1:
                raise ValueError("StateDesign needs exactly one output reporter")
            item = self.reporters[0]
            spec = item if isinstance(item, Reporter) else reporter(output_name, item)
            if spec.name != output_name:
                raise ValueError(f"reporter '{spec.name}' must match state output '{output_name}'")
            build = _apply_reporter(build, spec)
        sim = _simulate_state(self.network, float(self.duration), float(self.dt))
        metrics = _state_metrics(sim, output_name)
        nodes, edges = _state_graph(self.network, output_name)
        dna, parts = assemble_state(self.network, output_name, host, build)
        logs = [
            f"host={self.organism} ({host['gram']}, GC {host['gc']}%, {host['doubling']} min)",
            f"parts: promoter={build['promoter']} rbs={build['rbs_choice']} term={build['terminator']} backbone={build['backbone_choice']}",
            f"state nodes: {', '.join(node.name for node in self.network.nodes)}",
            f"switches={metrics['switches']} final={metrics['final_output']:.2f} memory={metrics['memory_retained']}",
            f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%",
        ]
        return StateResult(
            organism=self.organism,
            host=host,
            build=build,
            output=output_name,
            duration=float(self.duration),
            unit=self.unit,
            nodes=nodes,
            edges=edges,
            metrics=metrics,
            simulation=sim,
            spec=_state_spec(self.network, float(self.duration), float(self.dt), output_name),
            dna=dna,
            parts=parts,
            logs=logs,
        )


def nor_latch(set_name: str = "S", reset_name: str = "R", q_gate: str = "P2_PhlF", qb_gate: str = "E1_BetI") -> tuple[StateNetwork, StateNode]:
    """A set/reset latch from two cross-coupled NOR gates.

    Q  = NOR(R, Qb)
    Qb = NOR(S, Q)

    Each node takes its K, n and ymax from the chosen Cello gate cassette, its
    turnover from the ssrA-LAA degron, and its production scale from the same
    gate, so no parameter is hand-fitted.
    """
    gate_q = _cello_gate(str(q_gate))
    gate_qb = _cello_gate(str(qb_gate))
    reg_q = gate_q["regulator"]
    reg_qb = gate_qb["regulator"]
    if reg_q == reg_qb:
        raise ValueError("the two latch gates need different output repressors")
    delta = _degron_delta("ssrA-LAA")
    level = max(float(gate_q["ymax"]), float(gate_qb["ymax"]))
    net = StateNetwork()
    S = net.input(set_name, pulses=[], level=level)
    R = net.input(reset_name, pulses=[], level=level)
    Q = net.node(
        reg_q, basal=float(gate_q["ymax"]) * delta, gain=0.0,
        K=float(gate_q["K"]), n=float(gate_q["n"]), delta=delta,
        initial=0.0, vmax=float(gate_q["ymax"]), gate=gate_q["name"],
    )
    Qb = net.node(
        reg_qb, basal=float(gate_qb["ymax"]) * delta, gain=0.0,
        K=float(gate_qb["K"]), n=float(gate_qb["n"]), delta=delta,
        initial=float(gate_qb["ymax"]), vmax=float(gate_qb["ymax"]), gate=gate_qb["name"],
    )
    net.repress(Qb, Q)
    net.repress(R, Q)
    net.repress(Q, Qb)
    net.repress(S, Qb)
    return net, Q


def toggle_switch(set_name: str = "S", reset_name: str = "R") -> tuple[StateNetwork, StateNode]:
    """A gate-level set/reset latch (two cross-coupled NOR gates)."""
    return nor_latch(set_name, reset_name)


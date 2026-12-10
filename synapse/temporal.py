"""Temporal layer: conditions, waveform simulation and the temporal compiler."""
from __future__ import annotations
from dataclasses import dataclass, field, replace
import math
from typing import Iterable
from .data import *
from .data import _dna
from .clocks import *
from .construct import *
from .construct import _apply_reporter, _promoter, _resolve_build, _cello

@dataclass(frozen=True)
class Cond:
    op: str
    args: tuple = ()
    clock: Clock | None = None
    params: tuple = ()
    label: str = ""
    inducer: str = ""

    def eval(self, t: float) -> bool:
        if self.op == "phase":
            start, end = self.params
            return start <= self.clock.phase_at(t) < end
        if self.op == "level":
            return (self.clock.value(t) / max(1e-9, self.clock.amplitude)) >= self.params[0]
        if self.op == "time_before":
            return t < self.params[0]
        if self.op == "time_after":
            return t >= self.params[0]
        if self.op == "time_between":
            return self.params[0] <= t < self.params[1]
        if self.op == "external":
            return self.params[1] <= t < self.params[2]
        if self.op == "and":
            return self.args[0].eval(t) and self.args[1].eval(t)
        if self.op == "or":
            return self.args[0].eval(t) or self.args[1].eval(t)
        if self.op == "not":
            return not self.args[0].eval(t)
        raise ValueError(f"unknown temporal condition {self.op}")


def during(clk: Clock, start: float, end: float) -> Cond:
    if not (0.0 <= start < end <= 1.0):
        raise ValueError("during needs 0 <= start < end <= 1")
    return Cond("phase", (), clk, (float(start), float(end)), f"{clk.name} phase {start:.2f}-{end:.2f}")


def above(clk: Clock, level: float = 0.1) -> Cond:
    """A promoter threshold on the clock level, normalized to the clock peak.

    `level` is in the promoter's dynamic range (0-1), e.g. a Cello gate K in
    RPU. The check is a level comparison, not a phase comparison.
    """
    if not (0.0 < level < 1.0):
        raise ValueError("above level must be between 0 and 1")
    return Cond("level", (), clk, (float(level),), f"{clk.name} >= {level:g}")


def before(t: float) -> Cond:
    return Cond("time_before", (), None, (float(t),), f"t < {t:g}")


def after(t: float) -> Cond:
    return Cond("time_after", (), None, (float(t),), f"t >= {t:g}")


def between(t0: float, t1: float) -> Cond:
    if t1 <= t0:
        raise ValueError("between needs t1 > t0")
    return Cond("time_between", (), None, (float(t0), float(t1)), f"{t0:g} <= t < {t1:g}")


def induced(name, start: float, end: float, molecule: str | None = None) -> Cond:
    """An actual inducer present on [start, end)."""
    if end <= start:
        raise ValueError("induced needs end > start")
    if isinstance(name, Inducer):
        label = name.name
        default_molecule = name.molecule or label
    else:
        label = str(name)
        default_molecule = label
    return Cond(
        "external",
        (),
        None,
        (label, float(start), float(end)),
        f"{label} [{start:g}-{end:g}]",
        str(molecule) if molecule else default_molecule,
    )


def external(name, start: float, end: float, inducer=None) -> Cond:
    """Alias for an abstract external signal; prefer ``induced``."""
    if end <= start:
        raise ValueError("external needs end > start")
    if isinstance(name, Inducer):
        label = name.name
        molecule = name.molecule
    else:
        label = str(name)
        molecule = ""
    if inducer is not None:
        molecule = inducer.molecule if isinstance(inducer, Inducer) else str(inducer)
    return Cond(
        "external",
        (),
        None,
        (label, float(start), float(end)),
        f"{label} [{start:g}-{end:g}]",
        molecule,
    )


def and_(a: Cond, b: Cond) -> Cond:
    return Cond("and", (a, b), None, (), f"({a.label} AND {b.label})")


def or_(a: Cond, b: Cond) -> Cond:
    return Cond("or", (a, b), None, (), f"({a.label} OR {b.label})")


def not_(a: Cond) -> Cond:
    return Cond("not", (a,), None, (), f"NOT({a.label})")


@dataclass(frozen=True)
class TemporalOutput:
    condition: Cond
    name: str = "Y"
    level: float = 100.0
    tau: float = 2.0
    toxin: str = ""


def when(
    condition: Cond,
    name: str = "Y",
    level: float = 100.0,
    tau: float = 2.0,
    toxin: str | None = None,
) -> TemporalOutput:
    """Attach a condition to an output reporter or toxin.

    ``level`` is the output amplitude, ``tau`` the first-order response time,
    and ``toxin`` names an entry in the toxin table when the output should
    kill the cell instead of fluoresce.
    """
    if tau <= 0:
        raise ValueError("when tau must be positive")
    toxin_name = str(toxin or "")
    if toxin_name and toxin_name not in TOXINS:
        raise ValueError(f"unknown toxin '{toxin_name}'; choose from {list(TOXINS)}")
    return TemporalOutput(condition, str(name), float(level), float(tau), toxin_name)


def _clock_walk(cond: Cond) -> list[Clock]:
    out: list[Clock] = []
    seen: set[str] = set()

    def add(c: Clock) -> None:
        if c.name in seen:
            return
        if c.parent is not None:
            add(c.parent)
        for dependency in c.dependencies:
            add(dependency)
        seen.add(c.name)
        out.append(c)

    def visit(c: Cond) -> None:
        if c.clock is not None:
            add(c.clock)
        for a in c.args:
            visit(a)

    visit(cond)
    return out


def _cond_walk(cond: Cond) -> list[Cond]:
    out: list[Cond] = []
    seen: set[int] = set()

    def visit(c: Cond) -> None:
        if id(c) in seen:
            return
        seen.add(id(c))
        for a in c.args:
            visit(a)
        out.append(c)

    visit(cond)
    return out


def _temporal_graph(cond: Cond, output: TemporalOutput) -> tuple[list[dict], list[dict]]:
    clocks = _clock_walk(cond)
    conds = _cond_walk(cond)
    clock_ids = {c.name: f"c{i + 1}" for i, c in enumerate(clocks)}
    cond_ids = {id(c): f"q{i + 1}" for i, c in enumerate(conds)}
    nodes: list[dict] = [
        {
            "id": clock_ids[c.name],
            "label": c.name,
            "op": "clock",
            "kind": "clock",
            "meta": f"{c.family} · {c.kind} P={c.period:g} φ={c.phase:g}",
        }
        for c in clocks
    ]
    for c in conds:
        nodes.append({
            "id": cond_ids[id(c)],
            "label": c.label,
            "op": c.op,
            "kind": "condition",
            "external": c.params[0] if c.op == "external" else None,
            "inducer": c.inducer,
            "clock": c.clock.name if c.clock is not None else None,
            "params": list(c.params),
            "meta": (
                f"external inducer {c.inducer}" if c.op == "external" and c.inducer
                else f"external signal {c.params[0]}" if c.op == "external"
                else ""
            ),
        })
    nodes.append({
        "id": "Y",
        "label": output.name,
        "op": "reporter",
        "kind": "output",
        "level": output.level,
        "tau": output.tau,
        "meta": f"level={output.level:g} τ={output.tau:g}",
    })
    edges: list[dict] = []
    for c in conds:
        if c.clock is not None:
            edges.append({"from": clock_ids[c.clock.name], "to": cond_ids[id(c)]})
        for a in c.args:
            edges.append({"from": cond_ids[id(a)], "to": cond_ids[id(c)]})
    for c in clocks:
        if c.parent is not None and c.parent.name in clock_ids:
            edges.append({"from": clock_ids[c.parent.name], "to": clock_ids[c.name], "kind": "counter"})
        for dependency in c.dependencies:
            if dependency.name in clock_ids:
                edges.append({"from": clock_ids[dependency.name], "to": clock_ids[c.name], "kind": "coincidence"})
    edges.append({"from": cond_ids[id(cond)], "to": "Y"})
    return nodes, edges


def _phase_windows(cond: Cond, duration: float) -> list[dict]:
    out: list[dict] = []
    for c in _cond_walk(cond):
        if c.op != "phase":
            continue
        clk = c.clock
        start, end = c.params
        k0 = math.floor((0.0 / clk.period + clk.phase - start) * -1.0) - 1
        # Sweep enough cycles to cover [0, duration].
        for k in range(-2, int(duration / clk.period) + 4):
            t0 = (start + k - clk.phase) * clk.period
            t1 = (end + k - clk.phase) * clk.period
            if t1 < 0 or t0 > duration:
                continue
            out.append(
                {
                    "clock": clk.name,
                    "start_phase": start,
                    "end_phase": end,
                    "period": clk.period,
                    "start": round(max(0.0, t0), 2),
                    "end": round(min(duration, t1), 2),
                }
            )
    out.sort(key=lambda w: (w["clock"], w["start"]))
    return out


def _external_walk(cond: Cond) -> list[tuple[str, float, float]]:
    out: list[tuple[str, float, float]] = []
    seen: set[str] = set()
    for c in _cond_walk(cond):
        if c.op == "external" and c.params[0] not in seen:
            seen.add(c.params[0])
            out.append((c.params[0], c.params[1], c.params[2]))
    return out


def _simulate_temporal(output: TemporalOutput, duration: float, dt: float) -> dict:
    clocks = _clock_walk(output.condition)
    allocation = _allocate_integrases(clocks)
    state_allocation = _allocate_state_outputs(clocks)
    externals = _external_walk(output.condition)
    series: dict[str, list[float]] = {f"clock:{c.name}": [] for c in clocks}
    series.update({f"signal:{name}": [] for name, _, _ in externals})
    series["gate"] = []
    series[output.name] = []
    time: list[float] = []
    state = 0.0
    t = 0.0
    steps = int(round(duration / dt))
    for _ in range(steps + 1):
        active = output.condition.eval(t)
        for c in clocks:
            series[f"clock:{c.name}"].append(round(c.value(t), 2))
        for name, start, end in externals:
            series[f"signal:{name}"].append(100.0 if start <= t < end else 0.0)
        series["gate"].append(100.0 if active else 0.0)
        target = output.level if active else 0.0
        state = max(0.0, state + ((target - state) / output.tau) * dt)
        series[output.name].append(round(state, 2))
        time.append(round(t, 2))
        t += dt
    return {
        "time": time,
        "series": series,
        "clocks": [
            {
                "name": c.name,
                "period": c.period,
                "phase": c.phase,
                "kind": c.kind,
                "width": c.width,
                "amplitude": c.amplitude,
                "trace": list(c.trace),
                "family": c.family,
                "degron": c.degron,
                "stages": c.stages,
                "parent": c.parent.name if c.parent else None,
                "factor": c.factor,
                "integrases": [entry[0] for entry in allocation.get(c.name, ())],
                "state_outputs": [entry[0] for entry in state_allocation.get(c.name, ())],
                "dependencies": [d.name for d in c.dependencies],
                "threshold": c.threshold,
                "reset": c.reset,
                "retune": c.retune,
                "inducer": c.inducer,
                "repressors": list(c.repressors),
            }
            for c in clocks
        ],
        "windows": _phase_windows(output.condition, duration),
        "externals": [{"name": name, "start": start, "end": end} for name, start, end in externals],
        "output": output.name,
        "duration": duration,
        "dt": dt,
    }


def _temporal_metrics(sim: dict, output: TemporalOutput) -> dict:
    y = sim["series"][output.name]
    time = sim["time"]
    high = [v > 50.0 for v in y]
    duty = sum(high) / max(1, len(high))
    pulses = 0
    prev = False
    first_on = None
    for flag, t in zip(high, time):
        if flag and not prev:
            pulses += 1
            if first_on is None:
                first_on = t
        prev = flag
    return {
        "duty_cycle": round(duty, 3),
        "pulses": pulses,
        "first_on_min": first_on,
        "duration_min": sim["duration"],
        "output_min": round(min(y), 2),
        "output_max": round(max(y), 2),
        "clocks": len(sim["clocks"]),
        "conditions": max(0, len(_cond_walk(output.condition))),
    }


def _counter_integrase_count(clock: Clock) -> int:
    if clock.family == "counter":
        return max(1, math.ceil(math.log2(clock.factor or 2)))
    if clock.family == "recombinase_counter":
        return max(1, clock.stages or 1)
    return 0


def _allocate_integrases(clocks: list[Clock]) -> dict[str, tuple[tuple[str, str, str, str], ...]]:
    """Give every simultaneous counter a disjoint slice of the integrase library."""
    allocation: dict[str, tuple[tuple[str, str, str, str], ...]] = {}
    cursor = 0
    for clock in clocks:
        need = _counter_integrase_count(clock)
        if not need:
            continue
        if cursor + need > len(INTEGRASES):
            raise ValueError(
                f"counter '{clock.name}' needs {need} integrases, but only "
                f"{len(INTEGRASES) - cursor} are left after the earlier counters"
            )
        allocation[clock.name] = tuple(INTEGRASES[cursor:cursor + need])
        cursor += need
    return allocation


STATE_OUTPUTS = (
    ("AmtR", "cds-AmtR"),
    ("BM3R1", "cds-BM3R1"),
    ("SrpR", "cds-SrpR"),
    ("AraC", "cds-AraC"),
    ("LuxR", "cds-LuxR"),
    ("PhlF", "cds-PhlF"),
    ("FadR", "cds-FadR"),
)


def _allocate_state_outputs(clocks: list[Clock]) -> dict[str, tuple[tuple[str, str], ...]]:
    """Give every simultaneous counter a disjoint set of state-output proteins."""
    allocation: dict[str, tuple[tuple[str, str], ...]] = {}
    cursor = 0
    for clock in clocks:
        if clock.family != "counter":
            continue
        need = _counter_integrase_count(clock)
        if not need:
            continue
        if cursor + need > len(STATE_OUTPUTS):
            raise ValueError(
                f"counter '{clock.name}' needs {need} state outputs, but only "
                f"{len(STATE_OUTPUTS) - cursor} are left after the earlier counters"
            )
        allocation[clock.name] = STATE_OUTPUTS[cursor:cursor + need]
        cursor += need
    return allocation


def _allocate_gates(clocks: list[Clock], conds: list[Cond], state_allocation: dict) -> dict:
    """Pick Cello cassettes whose outputs avoid the clock and the state proteins."""
    reserved = {state for entries in state_allocation.values() for state, _ in entries}
    for clock in clocks:
        if clock.family == "repressilator":
            reserved.update(clock.repressors or ())
    pool = []
    seen = set()
    for gate in CELLO_GATES:
        regulator = gate["regulator"]
        if regulator in reserved or regulator in seen:
            continue
        seen.add(regulator)
        pool.append(gate)
    uses = [("decode", c.name) for c in clocks if c.family == "counter"]
    uses += [("cond", i) for i, _ in enumerate(conds)]
    uses += [("coincidence", c.name) for c in clocks if c.family == "coincidence"]
    if len(pool) < len(uses):
        raise ValueError(
            f"the design needs {len(uses)} Cello gates but only {len(pool)} avoid "
            f"the clock and state proteins"
        )
    return {use: pool[i] for i, use in enumerate(uses)}


def _mod_counter_chunks(
    name: str,
    factor: int,
    integrases: tuple[tuple[str, str, str, str], ...],
    states: tuple[tuple[str, str], ...],
    gate: dict,
    carry_cds: str,
    rbs: str,
    term: str,
    gc_target: float,
) -> list[tuple[str, str, str]]:
    """Representative DNA for a modulo counter register.

    Each bit is a real attB/integrase/attP inversion cassette with a state
    output. A Cello gate decodes the terminal state, and a reset cassette
    expresses the integrases for the bits that are 1 in that state. The
    register is real parts; the decode/reset wiring is a design, not a
    validated circuit.
    """
    bits = max(1, math.ceil(math.log2(factor)))
    binary = format(int(factor), f"0{bits}b")
    chunks: list[tuple[str, str, str]] = []
    for i in range(bits):
        int_name, attb, cds, attp = integrases[i]
        state_name, state_cds = states[i]
        chunks.append(
            (
                f"counter_{name}_bit{i}_{int_name}_input",
                f"mod {factor} counter bit {i} input · {int_name} integrase",
                _promoter("P_lac", gc_target, "native") + rbs + REAL_DNA[cds] + term,
            )
        )
        chunks.append(
            (
                f"counter_{name}_bit{i}_{int_name}_state",
                f"mod {factor} counter bit {i} state · attB/attP inversion → {state_name}",
                REAL_DNA[attb]
                + _promoter("J23100", gc_target, "native") + rbs + REAL_DNA[state_cds] + term
                + REAL_DNA[attp],
            )
        )
    chunks.append(
        (
            f"counter_{name}_decode",
            f"mod {factor} decode · state {binary} · Cello {gate['name']}",
            gate["sequence"],
        )
    )
    reset_bits = [i for i in range(bits) if binary[bits - 1 - i] == "1"]
    reset_seq = _promoter("J23100", gc_target, "native") + rbs
    reset_seq += rbs.join(REAL_DNA[integrases[i][2]] for i in reset_bits) + term
    chunks.append(
        (
            f"counter_{name}_reset",
            f"mod {factor} reset · flips bit {', '.join(map(str, reset_bits))} to 0",
            reset_seq,
        )
    )
    chunks.append(
        (
            f"counter_{name}_carry",
            f"mod {factor} carry · pulse to next counter · {carry_cds[4:]} integrase",
            _promoter("P_R", gc_target, "native") + rbs + REAL_DNA[carry_cds] + term,
        )
    )
    return chunks


def _tagged_cds(name: str, degron: str, gc_target: float) -> str:
    seq = _dna(name, 900, True, gc_target)
    tag = DEGRONS.get(degron, {}).get("dna", "")
    if tag and seq.endswith("TAA"):
        return seq[:-3] + tag + "TAA"
    return seq + tag


def assemble_temporal(output: TemporalOutput, host: dict, build: dict | None = None) -> tuple[str, list[Part]]:
    build = _resolve_build(host, build)
    gc_target = float(host["gc"])
    rbs = build["rbs"]
    term = build["term"]
    clocks = _clock_walk(output.condition)
    conds = _cond_walk(output.condition)
    allocation = _allocate_integrases(clocks)
    state_allocation = _allocate_state_outputs(clocks)
    gate_allocation = _allocate_gates(clocks, conds, state_allocation)
    counters = [c for c in clocks if c.family == "counter"]
    next_carry = {
        c.name: allocation[counters[(i + 1) % len(counters)].name][0][2]
        for i, c in enumerate(counters)
    } if counters else {}
    chunks: list[tuple[str, str, str]] = [
        ("backbone", f"origin {build['origin']}", _dna(f"backbone-{build['backbone']}", 1400, gc_target=gc_target))
    ]
    repressilator = [("P_lac", "cds-TetR"), ("P_tet", "cds-cI"), ("P_R", "cds-LacI")]
    for c in clocks:
        if c.family == "repressilator":
            if tuple(c.repressors or ()) == ("TetR", "cI", "LacI"):
                for promoter, cds in repressilator:
                    chunks.append(
                        (
                            f"clock_{c.name}_{cds[4:]}",
                            f"repressilator {c.name} · {promoter} → {cds[4:]}",
                            _promoter(promoter, gc_target, build["promoter"]) + rbs + _tagged_cds(cds, c.degron, gc_target) + term,
                        )
                    )
            else:
                for repressor in c.repressors:
                    chunks.append(
                        (
                            f"clock_{c.name}_{repressor}",
                            f"repressilator {c.name} · {repressor} cassette",
                            _promoter("J23100", gc_target, build["promoter"]) + rbs + _dna(f"cds-{repressor}", 700, True, gc_target) + term,
                        )
                    )
        elif c.family == "recombinase_counter":
            for name, attb, cds, attp in allocation[c.name]:
                chunks.append(
                    (
                        f"counter_{c.name}_{name}",
                        f"{name} recombinase counter stage · divides the input by 2^{c.stages or 1}",
                        REAL_DNA[attb] + REAL_PROMOTERS["P_lac"] + "AAAGAGGAGAAA" + REAL_DNA[cds] + TERM + REAL_DNA[attp],
                    )
                )
        elif c.family == "coincidence":
            gate = gate_allocation[("coincidence", c.name)]
            inputs = " and ".join(dep.name for dep in c.dependencies) or "two clocks"
            chunks.append(
                (
                    f"coincidence_{c.name}",
                    f"coincidence detector · {inputs} · Cello {gate['name']}",
                    gate["sequence"],
                )
            )
        elif c.family == "counter":
            chunks.extend(
                _mod_counter_chunks(
                    c.name,
                    c.factor or 2,
                    allocation[c.name],
                    state_allocation[c.name],
                    gate_allocation[("decode", c.name)],
                    next_carry[c.name],
                    rbs,
                    term,
                    gc_target,
                )
            )
        # external schedules do not have an oscillator CDS
    for i, c in enumerate(conds):
        if c.op == "phase":
            role = c.label
        else:
            role = f"{c.op}: {c.label}"
        cassette = gate_allocation[("cond", i)]
        chunks.append(
            (
                f"logic_{i + 1}_{cassette['name']}",
                f"{role} · Cello {cassette['name']}",
                cassette["sequence"],
            )
        )
    if output.toxin:
        toxin = TOXINS[output.toxin]
        chunks.append(
            (
                f"toxin_{output.toxin}",
                f"toxin {toxin['label']} · {output.name}",
                _promoter("temporal-toxin", gc_target, build["promoter"]) + rbs + REAL_DNA[toxin["cds"]] + term,
            )
        )
    rep = REPORTERS[build["reporter"]]
    chunks.append(
        (
            f"reporter_{build['reporter']}",
            f"reporter {rep['label']} · {'readout' if output.toxin else output.name}",
            _promoter("temporal-reporter", gc_target, build["promoter"]) + rbs + _dna(f"cds-{build['reporter']}", rep["length"], True, gc_target) + term,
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
class TemporalResult:
    organism: str
    host: dict
    build: dict
    output: str
    condition: str
    duration: float
    unit: str
    clocks: list[dict]
    windows: list[dict]
    nodes: list[dict]
    edges: list[dict]
    metrics: dict
    simulation: dict
    dna: str
    parts: list[Part]
    toxin: str = ""
    logs: list[str] = field(default_factory=list)

    def summary(self) -> str:
        m = self.metrics
        return "\n".join(
            [
                f"mode=temporal host={self.organism} output={self.output} duration={self.duration:g} {self.unit}"
                + (f" toxin={self.toxin}" if self.toxin else ""),
                f"clocks={m['clocks']} conditions={m['conditions']} duty={m['duty_cycle']:.2f} pulses={m['pulses']}",
            ]
        )

    def construct_summary(self) -> str:
        return f"DNA={len(self.dna)} bp GC={gc(self.dna):.1f}% parts={len(self.parts)}"

    def to_dict(self) -> dict:
        return {
            "mode": "temporal",
            "organism": self.organism,
            "host": self.host,
            "build": self.build,
            "output": self.output,
            "output_level": next((n.get("level", 100.0) for n in self.nodes if n.get("id") == "Y"), 100.0),
            "output_tau": next((n.get("tau", 2.0) for n in self.nodes if n.get("id") == "Y"), 2.0),
            "condition": self.condition,
            "duration": self.duration,
            "unit": self.unit,
            "clocks": self.clocks,
            "windows": self.windows,
            "nodes": self.nodes,
            "edges": self.edges,
            "metrics": self.metrics,
            "simulation": self.simulation,
            "dna": self.dna,
            "dna_length": len(self.dna),
            "gc": round(gc(self.dna), 2),
            "parts": [{"name": p.name, "role": p.role, "start": p.start, "end": p.end} for p in self.parts],
            "toxin": self.toxin,
            "logs": self.logs,
            "sources": {
                "temporal_logic": "Hsiao V, Swaminathan A, Murray RM. Timing molecular motion and production with a synthetic transcriptional clock. PNAS. 2011;108(40):E784-E793. doi:10.1073/pnas.1100060108",
                "state_machines": "Roquet N, Soleimany AP, Ferris AC, Aaronson S, Lu TK. Synthetic recombinase-based state machines in living cells. Science. 2016;353(6297):aad8559. doi:10.1126/science.aad8559",
                "clock_dynamics": "Potvin-Trottier L, Lord ND, Vinnicombe G, Paulsson J. Synchronous long-term oscillations in a synthetic gene circuit. Nature. 2016;538:514-517. doi:10.1038/nature19841",
            },
        }


@dataclass
class TemporalDesign:
    output: TemporalOutput
    duration: float = 240.0
    dt: float = 0.5
    organism: str = "E. coli K-12"
    parts: dict | Build | None = None
    name: str = "temporal"
    unit: str = "min"
    reporters: list | None = None

    def compile(self) -> TemporalResult:
        """Simulate the condition over time and assemble the temporal construct."""
        if self.organism not in HOSTS:
            raise ValueError(f"unknown organism '{self.organism}'; choose from {HOST_NAMES}")
        if self.duration <= 0 or self.dt <= 0:
            raise ValueError("duration and dt must be positive")
        host = HOSTS[self.organism]
        build = _resolve_build(host, self.parts)
        if self.reporters is not None:
            if len(self.reporters) != 1:
                raise ValueError("TemporalDesign needs exactly one output reporter")
            item = self.reporters[0]
            spec = item if isinstance(item, Reporter) else reporter(self.output.name, item)
            if spec.name != self.output.name:
                raise ValueError(f"reporter '{spec.name}' must match temporal output '{self.output.name}'")
            build = _apply_reporter(build, spec)
        sim = _simulate_temporal(self.output, float(self.duration), float(self.dt))
        metrics = _temporal_metrics(sim, self.output)
        nodes, edges = _temporal_graph(self.output.condition, self.output)
        dna, parts = assemble_temporal(self.output, host, build)
        logs = [
            f"host={self.organism} ({host['gram']}, GC {host['gc']}%, {host['doubling']} min)",
            f"parts: promoter={build['promoter']} rbs={build['rbs_choice']} term={build['terminator']} backbone={build['backbone_choice']}",
            f"clocks: {', '.join(c.name for c in _clock_walk(self.output.condition))} ({self.unit})",
            f"condition: {self.output.condition.label}",
            *[
                f"clock {c.name} family={c.family}"
                + (" (real repressilator DNA)" if c.family == "repressilator" else " (no oscillator DNA: counted/external schedule)")
                for c in _clock_walk(self.output.condition)
            ],
            f"duty={metrics['duty_cycle']:.2f} pulses={metrics['pulses']} first_on={metrics['first_on_min']}",
            f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%",
        ]
        if len(dna) > 30000 and build["backbone"] != "pSC101":
            logs.append(
                f"warning: {len(dna)} bp construct; choose Build(backbone=\"low-copy\") for the pSC101 vector"
            )
        return TemporalResult(
            organism=self.organism,
            host=host,
            build=build,
            output=self.output.name,
            condition=self.output.condition.label,
            duration=float(self.duration),
            unit=self.unit,
            clocks=sim["clocks"],
            windows=sim["windows"],
            nodes=nodes,
            edges=edges,
            metrics=metrics,
            simulation=sim,
            dna=dna,
            parts=parts,
            toxin=self.output.toxin,
            logs=logs,
        )


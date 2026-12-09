"""Construct model and DNA assembly.

Dataclasses for gates, circuits and parts, the representative sequence
builder, and the assembly functions used by every layer.
"""
from __future__ import annotations
from dataclasses import dataclass, field, replace
import math
import random
from typing import Iterable
from .data import *
from .data import _dna

@dataclass(frozen=True)
class Gate:
    inputs: tuple[str, str]
    output: str
    op: str = "NOR"

    def eval(self, a: int, b: int) -> int:
        if self.op == "NOR":
            return 1 if (a == 0 and b == 0) else 0
        if self.op == "AND":
            return 1 if (a == 1 and b == 1) else 0
        if self.op == "OR":
            return 1 if (a == 1 or b == 1) else 0
        if self.op == "XOR":
            return 1 if a != b else 0
        if self.op == "NOT":
            return 1 if a == 0 else 0
        raise ValueError(f"unknown gate op {self.op}")


@dataclass
class Circuit:
    inputs: list[str]
    gates: list[Gate]
    output: str

    def evaluate(self, bits: tuple[int, ...]) -> int:
        values = dict(zip(self.inputs, bits))
        for g in self.gates:
            values[g.output] = g.eval(values[g.inputs[0]], values[g.inputs[1]])
        return values[self.output]

    def truth_table(self) -> list[int]:
        return [self.evaluate(bits) for bits in itertools.product([0, 1], repeat=len(self.inputs))]

    def signature(self) -> tuple:
        return tuple((g.inputs, g.output, g.op) for g in self.gates)


@dataclass
class Part:
    name: str
    role: str
    start: int
    end: int
    sequence: str


@dataclass(frozen=True)
class Inducer:
    """A named external input line and the molecule that drives it."""

    name: str
    molecule: str = ""

    def __str__(self) -> str:
        return self.name


@dataclass(frozen=True)
class Reporter:
    """A named output signal and the protein that reads it out."""

    name: str
    protein: str

    def __str__(self) -> str:
        return self.name


def inducer(name, molecule: str | None = None) -> Inducer:
    return Inducer(str(name), str(molecule) if molecule else "")


def reporter(name, protein) -> Reporter:
    choice = str(protein)
    if choice not in REPORTERS:
        raise ValueError(f"unknown reporter '{choice}'; choose from {list(REPORTERS)}")
    return Reporter(str(name), choice)


def _apply_reporter(build: dict, spec: Reporter) -> dict:
    entry = REPORTERS[spec.protein]
    return {
        **build,
        "reporter": spec.protein,
        "reporter_label": entry["label"],
        "reporter_kind": entry["kind"],
        "reporter_length": entry["length"],
        "reporter_ex": entry["ex"],
        "reporter_em": entry["em"],
    }


@dataclass
class Candidate:
    circuit: Circuit
    truth: list[int]
    matches: int
    score: float
    dna_length: int


@dataclass
class Result:
    inputs: list[str]
    truth_table: list[int]
    candidates: list[Candidate]
    best: Candidate | None
    dna: str
    parts: list[Part]
    logs: list[str] = field(default_factory=list)
    simulation: dict = field(default_factory=dict)
    organism: str = "E. coli K-12"
    host: dict = field(default_factory=dict)
    build: dict = field(default_factory=dict)

    def summary(self) -> str:
        lines = [f"inputs={self.inputs}", f"target={self.truth_table}"]
        for c in self.candidates:
            lines.append(
                f"matches={c.matches}/{len(self.truth_table)} gates={len(c.circuit.gates)} "
                f"dna={c.dna_length}bp out={c.circuit.output}"
            )
        if self.best:
            lines.append(f"best dna: {len(self.dna)} bp, GC={gc(self.dna):.1f}%")
        return "\n".join(lines)

    def to_dict(self) -> dict:
        return {
            "organism": self.organism,
            "host": self.host,
            "build": self.build,
            "inputs": self.inputs,
            "truth_table": self.truth_table,
            "logs": self.logs,
            "candidates": [
                {
                    "matches": c.matches,
                    "score": round(c.score, 4),
                    "gates": [
                        {"inputs": list(g.inputs), "output": g.output, "op": g.op}
                        for g in c.circuit.gates
                    ],
                    "output": c.circuit.output,
                    "dna_length": c.dna_length,
                }
                for c in self.candidates
            ],
            "simulation": self.simulation,
            "best": None
            if self.best is None
            else {
                "matches": self.best.matches,
                "score": round(self.best.score, 4),
                "gates": [
                    {"inputs": list(g.inputs), "output": g.output, "op": g.op}
                    for g in self.best.circuit.gates
                ],
                "output": self.best.circuit.output,
                "dna_length": len(self.dna),
                "gc": round(gc(self.dna), 2),
                "dna": self.dna,
                "parts": [
                    {"name": p.name, "role": p.role, "start": p.start, "end": p.end}
                    for p in self.parts
                ],
            },
        }



def _promoter(name: str, gc_target: float = 50.0, strength: str = "native") -> str:
    if name in REAL_PROMOTERS:
        return REAL_PROMOTERS[name]
    if strength == "weak":
        return REAL_PROMOTERS["J23119"]
    return REAL_PROMOTERS["J23100"]


@dataclass(frozen=True)
class Build:
    """Build parameters for a representative construct.

    These are the four expression and vector choices. Output reporters are
    declared separately with ``reporter(...)``. Pass ``Build(...)`` as
    ``parts`` to any design, or use its ``as_dict`` form where a plain
    mapping is expected.

    ``backbone`` accepts ``"host"`` (the chassis default; pBR322 for E. coli),
    ``"high-copy"`` (pUC) or ``"low-copy"`` (pSC101). Large constructs should
    use ``"low-copy"``; pUC is a poor carrier beyond a few tens of kb.
    """

    promoter: str = "native"
    rbs: str = "host"
    terminator: str = "B0015"
    backbone: str = "host"

    def as_dict(self) -> dict:
        return {
            "promoter": self.promoter,
            "rbs": self.rbs,
            "terminator": self.terminator,
            "backbone": self.backbone,
        }


def _resolve_build(host: dict, parts: dict | Build | None) -> dict:
    if isinstance(parts, Build):
        parts = parts.as_dict()
    if isinstance(parts, dict) and "backbone_choice" in parts:
        return dict(parts)
    raw = dict(BUILD_DEFAULTS)
    raw.update(parts or {})
    promoter = raw.get("promoter", "native")
    if promoter not in ("native", "strong", "weak"):
        promoter = "native"
    rbs_choice = raw.get("rbs", "host")
    rbs = host["rbs"] if rbs_choice == "host" else RBS_VARIANTS.get(rbs_choice, host["rbs"])
    term_choice = raw.get("terminator", "B0015")
    term = TERM_VARIANTS.get(term_choice, host["term"])
    backbone_choice = raw.get("backbone", "host")
    if backbone_choice == "host":
        backbone, origin = host["backbone"], host["backbone"]
    else:
        backbone, origin = BACKBONE_VARIANTS.get(backbone_choice, (host["backbone"], host["backbone"]))
    reporter_choice = raw.get("reporter", "sfGFP")
    reporter = REPORTERS.get(reporter_choice, REPORTERS["sfGFP"])
    return {
        "promoter": promoter,
        "rbs": rbs,
        "rbs_choice": rbs_choice,
        "terminator": term_choice,
        "term": term,
        "backbone": backbone,
        "backbone_choice": backbone_choice,
        "origin": origin,
        "reporter": reporter_choice if reporter_choice in REPORTERS else "sfGFP",
        "reporter_label": reporter["label"],
        "reporter_kind": reporter["kind"],
        "reporter_length": reporter["length"],
        "reporter_ex": reporter["ex"],
        "reporter_em": reporter["em"],
    }


for _gate in CELLO_GATES:
    _gate["sequence"] = _gate["sequence"].upper()


def _cello(index: int) -> dict:
    return CELLO_GATES[index % len(CELLO_GATES)]


def _cello_gate(spec: str) -> dict:
    for gate in CELLO_GATES:
        if gate.get("name") == spec:
            return gate
    for gate in CELLO_GATES:
        if gate.get("regulator") == spec:
            return gate
    raise ValueError(f"no Cello gate cassette matches {spec}")


def _part(name: str, role: str, seq: str) -> tuple[str, str]:
    return name, seq


def assemble(circuit: Circuit, host: dict, build: dict | None = None) -> tuple[str, list[Part]]:
    """Assemble a Boolean circuit into a representative DNA construct.

    Returns the sequence and the ordered part list. Real part sequences are
    used where the table has them; the rest is generated to the requested
    length and GC target.
    """
    build = _resolve_build(host, build)
    gc_target = float(host["gc"])
    rbs = build["rbs"]
    term = build["term"]
    chunks: list[tuple[str, str, str]] = [
        ("backbone", f"origin {build['origin']}", _dna(f"backbone-{build['backbone']}", 1400, gc_target=gc_target))
    ]
    for inp in circuit.inputs:
        chunks.append((f"sensor_{inp}", "sensor", _promoter("J23100", gc_target, build["promoter"]) + rbs + _dna("cds-AraC", 900, True, gc_target) + term))
    for i, g in enumerate(circuit.gates):
        gate = _cello(i)
        chunks.append(
            (
                f"gate_{g.output}_{gate['name']}",
                f"{g.op}({g.inputs[0]},{g.inputs[1]}) · Cello {gate['name']}",
                gate["sequence"],
            )
        )
    rep = REPORTERS[build["reporter"]]
    chunks.append((f"reporter_{build['reporter']}", f"reporter {rep['label']} · output", _promoter("reporter", gc_target, build["promoter"]) + rbs + _dna(f"cds-{build['reporter']}", rep["length"], True, gc_target) + term))
    dna = ""
    parts: list[Part] = []
    for name, role, seq in chunks:
        start = len(dna)
        dna += seq
        parts.append(Part(name, role, start, len(dna), seq))
    return dna, parts


class _Builder:
    def __init__(self, inputs: list[str], tf_names: list[str]):
        self.inputs = inputs
        self.tf_names = tf_names
        self.used = set(inputs)
        self.gates: list[Gate] = []

    def _out(self) -> str:
        free = [t for t in self.tf_names if t not in self.used]
        if not free:
            raise RuntimeError("out of transcription factors")
        name = free[0]
        self.used.add(name)
        return name

    def nor(self, a: str, b: str) -> str:
        out = self._out()
        self.gates.append(Gate((a, b), out))
        return out

    def not_(self, a: str) -> str:
        return self.nor(a, a)

    def or_(self, a: str, b: str) -> str:
        return self.not_(self.nor(a, b))

    def and_(self, a: str, b: str) -> str:
        return self.nor(self.not_(a), self.not_(b))

    def nand(self, a: str, b: str) -> str:
        return self.not_(self.and_(a, b))

    def xor(self, a: str, b: str) -> str:
        return self.and_(self.or_(a, b), self.nand(a, b))

    def circuit(self, output: str) -> Circuit:
        return Circuit(self.inputs, self.gates, output)



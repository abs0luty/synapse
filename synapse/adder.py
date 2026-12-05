"""Multi-bit adder layer: ripple-carry logic and assembly."""
from __future__ import annotations
from dataclasses import dataclass, field, replace
from .data import *
from .data import _dna
from .construct import *
from .construct import _promoter, _resolve_build, _cello

# ---------------------------------------------------------------------------
# Multi-bit binary adder layer
#
# A ripple-carry adder built from explicit XOR / AND / OR logic blocks. The
# result is a multi-output binary circuit with one reporter per result bit.
# Gate blocks are logic-level; a real NOR-only library would decompose each
# block into several NOR gates.
# ---------------------------------------------------------------------------

class LogicBuilder:
    def __init__(self, inputs: list[str]):
        self.inputs = list(inputs)
        self.counter = 0
        self.gates: list[Gate] = []

    def wire(self) -> str:
        self.counter += 1
        return f"w{self.counter}"

    def gate(self, op: str, a: str, b: str | None = None) -> str:
        out = self.wire()
        self.gates.append(Gate((a, b if b is not None else a), out, op))
        return out

    def xor(self, a: str, b: str) -> str:
        return self.gate("XOR", a, b)

    def and_(self, a: str, b: str) -> str:
        return self.gate("AND", a, b)

    def or_(self, a: str, b: str) -> str:
        return self.gate("OR", a, b)

    def not_(self, a: str) -> str:
        return self.gate("NOT", a, a)

    def full_adder(self, a: str, b: str, carry: str | None):
        axb = self.xor(a, b)
        if carry is None:
            total = axb
            next_carry = self.and_(a, b)
        else:
            total = self.xor(axb, carry)
            next_carry = self.or_(self.and_(a, b), self.and_(carry, axb))
        return total, next_carry


def assemble_adder(
    inputs: list[str],
    gates: list[Gate],
    outputs: list[dict],
    host: dict,
    build: dict | None = None,
) -> tuple[str, list[Part]]:
    build = _resolve_build(host, build)
    gc_target = float(host["gc"])
    rbs = build["rbs"]
    term = build["term"]
    chunks: list[tuple[str, str, str]] = [
        ("backbone", f"origin {build['origin']}", _dna(f"backbone-{build['backbone']}", 1400, gc_target=gc_target))
    ]
    for name in inputs:
        chunks.append(
            (
                f"sensor_{name}",
                f"sensor {name}",
                _promoter("J23100", gc_target, build["promoter"]) + rbs + _dna("cds-AraC", 900, True, gc_target) + term,
            )
        )
    for i, gate in enumerate(gates):
        cassette = _cello(i)
        chunks.append(
            (
                f"gate_{i + 1}_{cassette['name']}",
                f"{gate.op}({gate.inputs[0]},{gate.inputs[1]}) · Cello {cassette['name']}",
                cassette["sequence"],
            )
        )
    for entry in outputs:
        rep = REPORTERS[entry["reporter"]]
        chunks.append(
            (
                f"reporter_{entry['reporter']}_{entry['name']}",
                f"reporter {rep['label']} · {entry['name']}",
                _promoter(f"reporter-{entry['name']}", gc_target, build["promoter"]) + rbs + _dna(f"cds-{entry['reporter']}", rep["length"], True, gc_target) + term,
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
class AdderResult:
    organism: str
    host: dict
    build: dict
    bits: int
    inputs: list[str]
    outputs: list[dict]
    full_adders: list[dict]
    gates: list[dict]
    dna: str
    parts: list[Part]
    logs: list[str] = field(default_factory=list)

    def summary(self) -> str:
        return "\n".join(
            [
                f"mode=adder host={self.organism} {self.bits}-bit + {self.bits}-bit",
                f"outputs={', '.join(o['name'] for o in self.outputs)} gates={len(self.gates)} reporters={len(self.outputs)}",
                f"DNA={len(self.dna)} bp GC={gc(self.dna):.1f}%",
            ]
        )

    def to_dict(self) -> dict:
        return {
            "mode": "adder",
            "organism": self.organism,
            "host": self.host,
            "build": self.build,
            "bits": self.bits,
            "inputs": self.inputs,
            "outputs": self.outputs,
            "full_adders": self.full_adders,
            "gates": self.gates,
            "dna": self.dna,
            "dna_length": len(self.dna),
            "gc": round(gc(self.dna), 2),
            "parts": [{"name": p.name, "role": p.role, "start": p.start, "end": p.end} for p in self.parts],
            "logs": self.logs,
        }


@dataclass
class AdderDesign:
    bits: int = 4
    organism: str = "E. coli K-12"
    parts: dict | Build | None = None
    name: str = "adder"

    def compile(self) -> AdderResult:
        """Build the ripple-carry network and assemble the adder construct."""
        if self.bits < 1 or self.bits > 8:
            raise ValueError("bits must be between 1 and 8")
        if self.organism not in HOSTS:
            raise ValueError(f"unknown organism '{self.organism}'; choose from {HOST_NAMES}")
        host = HOSTS[self.organism]
        build = _resolve_build(host, self.parts)
        inputs = [
            *[f"A{i}" for i in range(self.bits)],
            *[f"B{i}" for i in range(self.bits)],
        ]
        builder = LogicBuilder(inputs)
        carry = None
        outputs: list[dict] = []
        full_adders: list[dict] = []
        for i in range(self.bits):
            a, b = f"A{i}", f"B{i}"
            total, carry = builder.full_adder(a, b, carry)
            outputs.append({"name": f"S{i}", "wire": total, "bit": i, "reporter": list(REPORTERS)[i % len(REPORTERS)]})
            full_adders.append({"bit": i, "a": a, "b": b, "carry_in": f"C{i}", "sum": f"S{i}", "carry_out": f"C{i + 1}"})
        outputs.append({"name": f"S{self.bits}", "wire": carry, "bit": self.bits, "reporter": list(REPORTERS)[self.bits % len(REPORTERS)]})
        dna, parts = assemble_adder(inputs, builder.gates, outputs, host, build)
        logs = [
            f"host={self.organism} ({host['gram']}, GC {host['gc']}%)",
            f"parts: promoter={build['promoter']} rbs={build['rbs_choice']} term={build['terminator']} backbone={build['backbone_choice']}",
            f"{self.bits}-bit ripple-carry adder: {len(builder.gates)} logic gates, {len(outputs)} result bits",
            f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%",
        ]
        return AdderResult(
            organism=self.organism,
            host=host,
            build=build,
            bits=self.bits,
            inputs=inputs,
            outputs=outputs,
            full_adders=full_adders,
            gates=[
                {"inputs": list(g.inputs), "output": g.output, "op": g.op}
                for g in builder.gates
            ],
            dna=dna,
            parts=parts,
            logs=logs,
        )

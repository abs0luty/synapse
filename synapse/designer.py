"""Combinatorial genetic-logic designer.

The user writes ordinary Python. The Designer enumerates random NOR/NOT
circuits, simulates their Boolean behavior, and assembles a synthetic DNA
construct for the best candidate. The DNA is a representative assembly,
not a sequence-validated construct.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import itertools
import json
import random
from typing import Iterable

# A curated set of repressor/promoter pairs in the spirit of the Cello
# gate library. The DNA below is synthetic placeholder sequence; only the
# regulatory architecture is meaningful.
TF_INFO = {
    "TetR": ("pTet", "aTc"),
    "LacI": ("pLac", "IPTG"),
    "AraC": ("pAra", "arabinose"),
    "LuxR": ("pLux", "AHL"),
    "PhlF": ("pPhlF", "2,4-D"),
    "SrpR": ("pSrpR", "SRP"),
    "AmtR": ("pAmtR", "AmtR ligand"),
    "BM3R1": ("pBM3R1", "BM3R1 ligand"),
    "IcaRA": ("pIcaRA", "IcaRA ligand"),
    "PsrA": ("pPsrA", "PsrA ligand"),
    "BetI": ("pBetI", "choline"),
    "HlyIIR": ("pHlyIIR", "HlyIIR ligand"),
    "LmrA": ("pLmrA", "LmrA ligand"),
    "QacR": ("pQacR", "QacR ligand"),
    "CinR": ("pCinR", "CinR ligand"),
    "RhlR": ("pRhlR", "C4-HSL"),
    "LasR": ("pLasR", "3OC12-HSL"),
    "TraR": ("pTraR", "3-oxo-C8-HSL"),
    "XylR": ("pXylR", "xylene"),
    "DntR": ("pDntR", "dinitrotoluene"),
    "NagR": ("pNagR", "N-acetylglucosamine"),
    "FapR": ("pFapR", "malonyl-CoA"),
    "FadR": ("pFadR", "fatty acid"),
    "MetJ": ("pMetJ", "methionine"),
    "TrpR": ("pTrpR", "tryptophan"),
    "ArgR": ("pArgR", "arginine"),
}
TF_NAMES = list(TF_INFO)
PTET = "tccctatcagtgatagagattgacatccctatcagtgatagagatactgagcac"
RBS = "AAAGAGGAGAAA"
TERM = "CCAGGCATCAAATAAAACGAAAGGCTCAGTCGAAAGACTGGGCCTTTCGTTTTATCTGTTGTTTGTCGGTGAACGCTCTC"


def _dna(name: str, length: int, cds: bool = False) -> str:
    rng = random.Random(name)
    body = "".join(rng.choice("ATGC") for _ in range(length))
    if cds:
        body = "ATG" + body[3:-3] + "TAA"
    return body


@dataclass(frozen=True)
class Gate:
    inputs: tuple[str, str]
    output: str
    op: str = "NOR"

    def eval(self, a: int, b: int) -> int:
        return 1 if (a == 0 and b == 0) else 0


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


def gc(seq: str) -> float:
    return 100.0 * sum(1 for b in seq if b in "GC") / max(1, len(seq))


def _promoter(name: str) -> str:
    return "TTGACA" + _dna(name + "-spacer", 18) + "TATAAT" + _dna(name + "-up", 18)


def _part(name: str, role: str, seq: str) -> tuple[str, str]:
    return name, seq


def assemble(circuit: Circuit) -> tuple[str, list[Part]]:
    chunks: list[tuple[str, str, str]] = []
    for inp in circuit.inputs:
        chunks.append((f"sensor_{inp}", "sensor", _promoter(f"sensor-{inp}") + RBS + _dna(f"cds-{inp}", 900, True) + TERM))
    for g in circuit.gates:
        chunks.append(
            (
                f"gate_{g.output}",
                f"{g.op}({g.inputs[0]},{g.inputs[1]})",
                _promoter(f"gate-{g.output}") + RBS + _dna(f"cds-{g.output}", 900, True) + TERM,
            )
        )
    chunks.append(("reporter", "output", _promoter("reporter") + RBS + _dna("gfp", 720, True) + TERM))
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


def known_circuits(inputs: list[str]) -> list[Circuit]:
    """Exact NOR realizations for common two- and three-input functions."""
    if len(inputs) == 2:
        a, b = inputs
        specs = {
            "AND": lambda z: z.and_(a, b),
            "OR": lambda z: z.or_(a, b),
            "NAND": lambda z: z.nand(a, b),
            "NOR": lambda z: z.nor(a, b),
            "XOR": lambda z: z.xor(a, b),
            "NOT_A": lambda z: z.not_(a),
            "NOT_B": lambda z: z.not_(b),
        }
        out = []
        for build in specs.values():
            z = _Builder(inputs, TF_NAMES)
            try:
                out.append(z.circuit(build(z)))
            except RuntimeError:
                pass
        return out
    if len(inputs) == 3:
        a, b, c = inputs
        specs = {
            "MAJORITY": lambda z: z.or_(z.or_(z.and_(a, b), z.and_(a, c)), z.and_(b, c)),
            "AND3": lambda z: z.and_(z.and_(a, b), c),
            "OR3": lambda z: z.or_(z.or_(a, b), c),
            "A_AND_B_OR_C": lambda z: z.and_(a, z.or_(b, c)),
            "MUX": lambda z: z.or_(z.and_(a, b), z.and_(z.not_(a), c)),
            "XOR3": lambda z: z.xor(z.xor(a, b), c),
        }
        out = []
        for build in specs.values():
            z = _Builder(inputs, TF_NAMES)
            try:
                out.append(z.circuit(build(z)))
            except RuntimeError:
                pass
        return out
    if len(inputs) == 4:
        a, b, c, d = inputs
        specs = {
            "AND4": lambda z: z.and_(z.and_(z.and_(a, b), c), d),
            "OR4": lambda z: z.or_(z.or_(z.or_(a, b), c), d),
        }
        out = []
        for build in specs.values():
            z = _Builder(inputs, TF_NAMES)
            try:
                out.append(z.circuit(build(z)))
            except RuntimeError:
                pass
        return out
    return []


def simulate(circuit: Circuit, segment: float = 80.0, dt: float = 0.5) -> dict:
    """Phenomenological ODE run of the Boolean circuit as a gene network."""
    rows = list(itertools.product([0, 1], repeat=len(circuit.inputs)))
    time: list[float] = []
    series: dict[str, list[float]] = {x: [] for x in circuit.inputs}
    series.update({g.output: [] for g in circuit.gates})
    predicted: list[int] = []
    boundaries: list[float] = []
    state = {g.output: 0.0 for g in circuit.gates}
    t = 0.0
    for bits in rows:
        state = {g.output: 0.0 for g in circuit.gates}
        boundaries.append(t)
        steps = int(segment / dt)
        for _ in range(steps):
            inputs = dict(zip(circuit.inputs, bits))
            for x in circuit.inputs:
                series[x].append(float(inputs[x]))
            for g in circuit.gates:
                a = inputs.get(g.inputs[0], state.get(g.inputs[0], 0.0))
                b = inputs.get(g.inputs[1], state.get(g.inputs[1], 0.0))
                production = 1.0 / (1.0 + (a / 0.5) ** 2 + (b / 0.5) ** 2)
                state[g.output] = max(0.0, state[g.output] + (4.0 * production - 1.0 * state[g.output]) * dt)
                series[g.output].append(state[g.output])
            time.append(t)
            t += dt
        predicted.append(1 if state[circuit.output] > 0.5 else 0)
    return {
        "time": [round(x, 2) for x in time],
        "series": series,
        "predicted": predicted,
        "target": circuit.truth_table(),
        "boundaries": boundaries,
        "inputs": circuit.inputs,
        "output": circuit.output,
    }


class Designer:
    def __init__(self, tf_names: Iterable[str] = TF_NAMES, seed: int = 7):
        self.tf_names = list(tf_names)
        self.rng = random.Random(seed)

    def search(
        self,
        inputs: list[str],
        truth_table: list[int],
        *,
        max_gates: int = 6,
        trials: int = 4000,
        candidates: int = 8,
        seed: int = 7,
    ) -> Result:
        rng = random.Random(seed)
        logs: list[str] = []
        expected = list(truth_table)
        if len(expected) != 2 ** len(inputs):
            raise ValueError(f"truth table needs {2 ** len(inputs)} entries for inputs {inputs}")
        if len(inputs) < 1 or len(inputs) > 4:
            raise ValueError("this designer supports 1–3 inputs")
        best: dict[tuple, Candidate] = {}
        for circuit in known_circuits(list(inputs)):
            truth = circuit.truth_table()
            matches = sum(int(a == b) for a, b in zip(truth, expected))
            dna_len = len(inputs) * 1000 + len(circuit.gates) * 1000 + 900
            best[circuit.signature()] = Candidate(circuit, truth, matches, matches + 1.0 / (1 + len(circuit.gates)), dna_len)
        for trial in range(trials):
            n_gates = rng.randint(1, max_gates)
            available = list(inputs)
            used = set(inputs)
            gates: list[Gate] = []
            for _ in range(n_gates):
                if len(available) < 2:
                    break
                a, b = rng.sample(available, 2)
                free = [t for t in self.tf_names if t not in used]
                if not free:
                    break
                out = rng.choice(free)
                used.add(out)
                gates.append(Gate((a, b), out))
                available.append(out)
            if not gates:
                continue
            output = rng.choice(available)
            circuit = Circuit(inputs, gates, output)
            truth = circuit.truth_table()
            matches = sum(int(a == b) for a, b in zip(truth, expected))
            score = matches + 1.0 / (1 + len(gates))
            dna_len = sum(1 for _ in [])  # filled below by assembly estimate
            # Estimate without assembling for every trial.
            dna_len = len(inputs) * 1000 + len(gates) * 1000 + 900
            key = circuit.signature()
            cand = Candidate(circuit, truth, matches, score, dna_len)
            old = best.get(key)
            if old is None or score > old.score:
                best[key] = cand
            if (trial + 1) % max(1, trials // 8) == 0:
                logs.append(f"trial {trial + 1}/{trials}: best {max((c.matches for c in best.values()), default=0)}/{len(expected)}")
        ranked = sorted(best.values(), key=lambda c: (-c.matches, len(c.circuit.gates), -c.score))[:candidates]
        if not ranked:
            raise RuntimeError("no circuit candidates generated")
        winner = ranked[0]
        dna, parts = assemble(winner.circuit)
        winner.dna_length = len(dna)
        logs.append(f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%")
        result = Result(inputs, expected, ranked, winner, dna, parts, logs)
        result.simulation = simulate(winner.circuit)
        return result

    def search_and_print(self, *args, **kwargs) -> Result:
        result = self.search(*args, **kwargs)
        print(result.summary())
        return result

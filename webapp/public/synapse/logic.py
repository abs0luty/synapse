"""Boolean layer: NOR/NOT circuit search, simulation and the Designer."""
from __future__ import annotations
from dataclasses import dataclass, field, replace
import itertools
import math
import random
from typing import Iterable
from .data import *
from .construct import *
from .construct import _Builder, _resolve_build

def known_circuits(inputs: list[str], tf_names: list[str] = TF_NAMES) -> list[Circuit]:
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
            z = _Builder(inputs, tf_names)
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
            z = _Builder(inputs, tf_names)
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
            "A_AND_B_OR_C_AND_D": lambda z: z.and_(a, z.or_(b, z.and_(c, d))),
        }
        out = []
        for build in specs.values():
            z = _Builder(inputs, tf_names)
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
    """Search NOR/NOT networks for a Boolean truth table and assemble the best one.

    Known circuits are tried first; random networks fill in the rest. The winner
    is ranked by truth-table matches, then gate count. ``parts`` overrides the
    build defaults without changing the logic.
    """

    def __init__(
        self,
        organism: str = "E. coli K-12",
        tf_names: Iterable[str] = TF_NAMES,
        seed: int = 7,
        parts: dict | Build | None = None,
    ):
        if organism not in HOSTS:
            raise ValueError(f"unknown organism '{organism}'; choose from {HOST_NAMES}")
        self.organism = organism
        self.host = HOSTS[organism]
        self.build = _resolve_build(self.host, parts)
        allowed = set(self.host["tfs"])
        self.tf_names = [t for t in tf_names if t in allowed]
        if len(self.tf_names) < 4:
            raise ValueError(f"{organism} has too few compatible TFs for this library")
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
        """Return the best circuit for ``truth_table``, assembled into DNA.

        ``trials`` random networks are sampled on top of the exact circuits.
        Candidates are ranked by matches, then by gate count, and the winner
        is assembled with the current build parameters.
        """
        rng = random.Random(seed)
        logs: list[str] = []
        expected = list(truth_table)
        if len(expected) != 2 ** len(inputs):
            raise ValueError(f"truth table needs {2 ** len(inputs)} entries for inputs {inputs}")
        if len(inputs) < 1 or len(inputs) > 4:
            raise ValueError("this designer supports 1–3 inputs")
        best: dict[tuple, Candidate] = {}
        for circuit in known_circuits(list(inputs), self.tf_names):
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
        dna, parts = assemble(winner.circuit, self.host, self.build)
        winner.dna_length = len(dna)
        logs.append(f"assembled {len(dna)} bp from {len(parts)} parts; GC={gc(dna):.1f}%")
        logs.insert(0, f"host={self.organism} ({self.host['gram']}, GC {self.host['gc']}%, {self.host['doubling']} min, {self.host['origin']})")
        logs.insert(1, f"parts: promoter={self.build['promoter']} rbs={self.build['rbs_choice']} term={self.build['terminator']} backbone={self.build['backbone_choice']}")
        logs.insert(2, f"compatible TFs={len(self.tf_names)}: {', '.join(self.tf_names)}")
        result = Result(inputs, expected, ranked, winner, dna, parts, logs, organism=self.organism, host=self.host, build=self.build)
        result.simulation = simulate(winner.circuit)
        return result

    def search_and_print(self, *args, **kwargs) -> Result:
        """Run :meth:`search` and print the summary. Handy in a notebook."""
        result = self.search(*args, **kwargs)
        print(result.summary())
        return result



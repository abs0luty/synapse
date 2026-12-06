"""Universal design and simulation entry points for every circuit mode."""
from __future__ import annotations
from dataclasses import dataclass, field

from .construct import Build
from .temporal import TemporalDesign, TemporalOutput
from .analog import AnalogDesign, AnalogNode
from .state import StateDesign, StateNetwork, StateNode
from .adder import AdderDesign


@dataclass(frozen=True)
class AdderTarget:
    bits: int = 4
    inputs: list | None = None
    reporters: list | None = None


@dataclass(frozen=True)
class Simulation:
    """Runtime controls for a compiled design."""

    duration: float | None = None
    dt: float | None = None
    unit: str | None = None

    def run(self, design: "Design"):
        return design._run(self)


class SimulationResult:
    """Simulation output for a design; the DNA belongs to the design."""

    def __init__(self, design: "Design", result):
        self.design = design
        self._result = result

    @property
    def metrics(self):
        return self._result.metrics

    @property
    def simulation(self):
        return self._result.simulation

    @property
    def duration(self):
        return self._result.duration

    @property
    def unit(self):
        return self._result.unit

    @property
    def output(self):
        return self._result.output

    def summary(self) -> str:
        return self._result.summary()

    def to_dict(self) -> dict:
        data = self._result.to_dict()
        for key in ("dna", "dna_length", "gc", "parts"):
            data.pop(key, None)
        data["design"] = self.design.to_dict()
        return data


@dataclass
class Design:
    """Describe a temporal, analog, state or adder circuit.

    The target determines the mode: a ``TemporalOutput``, an ``AnalogNode``
    or a ``StateNode``. ``Design.adder(...)`` builds a binary-adder target.
    Timing belongs to ``Simulation``, not to the design.
    """

    target: object = None
    network: StateNetwork | None = None
    organism: str = "E. coli K-12"
    parts: Build | dict | None = None
    reporters: list | None = None
    name: str | None = None
    _construct: object = field(default=None, init=False, repr=False)

    @classmethod
    def state(cls, network: StateNetwork, output, **kwargs) -> "Design":
        return cls(target=output, network=network, **kwargs)

    @classmethod
    def adder(
        cls,
        bits: int = 4,
        inputs: list | None = None,
        reporters: list | None = None,
        **kwargs,
    ) -> "Design":
        return cls(
            target=AdderTarget(bits=int(bits), inputs=inputs, reporters=reporters),
            **kwargs,
        )

    def simulate(self, duration=None, dt=None, unit=None):
        return Simulation(duration=duration, dt=dt, unit=unit).run(self)

    @property
    def dna(self) -> str:
        return self._assemble().dna

    @property
    def build(self) -> dict:
        return self._assemble().build

    @property
    def host(self) -> dict:
        return self._assemble().host

    def construct_summary(self) -> str:
        return self._assemble().construct_summary()

    def summary(self) -> str:
        return self.construct_summary()

    def to_dict(self) -> dict:
        data = self._assemble().to_dict()
        for key in ("simulation", "metrics", "windows", "logs", "sources", "spec", "duration", "unit"):
            data.pop(key, None)
        return data

    def _assemble(self):
        if self._construct is not None:
            return self._construct
        if isinstance(self.target, TemporalOutput):
            self._construct = TemporalDesign(
                self.target,
                duration=1.0,
                dt=1.0,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "temporal",
                unit="min",
                reporters=self.reporters,
            ).compile()
        elif isinstance(self.target, AnalogNode):
            self._construct = AnalogDesign(
                self.target,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "analog",
                reporters=self.reporters,
            ).compile()
        elif isinstance(self.target, StateNode):
            if self.network is None:
                raise ValueError("a state design needs network=StateNetwork(...)")
            self._construct = StateDesign(
                self.network,
                self.target,
                duration=1.0,
                dt=1.0,
                organism=self.organism,
                parts=self.parts,
                unit="min",
                name=self.name or "state",
                reporters=self.reporters,
            ).compile()
        elif isinstance(self.target, AdderTarget):
            self._construct = AdderDesign(
                bits=self.target.bits,
                inputs=self.target.inputs,
                reporters=self.reporters if self.reporters is not None else self.target.reporters,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "adder",
            ).compile()
        else:
            raise TypeError(
                "Design target must be TemporalOutput, AnalogNode, StateNode "
                "or Design.adder(...)"
            )
        return self._construct

    def _wrap(self, result):
        if self._construct is None:
            self._construct = result
        return SimulationResult(self, result)

    def _run(self, simulation: Simulation):
        if isinstance(self.target, TemporalOutput):
            result = TemporalDesign(
                self.target,
                duration=simulation.duration if simulation.duration is not None else 240.0,
                dt=simulation.dt if simulation.dt is not None else 0.5,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "temporal",
                unit=simulation.unit or "min",
                reporters=self.reporters,
            ).compile()
            return self._wrap(result)
        if isinstance(self.target, AnalogNode):
            result = AnalogDesign(
                self.target,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "analog",
                reporters=self.reporters,
            ).compile()
            return self._wrap(result)
        if isinstance(self.target, StateNode):
            if self.network is None:
                raise ValueError("a state design needs network=StateNetwork(...)")
            result = StateDesign(
                self.network,
                self.target,
                duration=simulation.duration if simulation.duration is not None else 180.0,
                dt=simulation.dt if simulation.dt is not None else 0.25,
                organism=self.organism,
                parts=self.parts,
                unit=simulation.unit or "min",
                name=self.name or "state",
                reporters=self.reporters,
            ).compile()
            return self._wrap(result)
        if isinstance(self.target, AdderTarget):
            result = AdderDesign(
                bits=self.target.bits,
                inputs=self.target.inputs,
                reporters=self.reporters if self.reporters is not None else self.target.reporters,
                organism=self.organism,
                parts=self.parts,
                name=self.name or "adder",
            ).compile()
            return self._wrap(result)
        raise TypeError(
            "Design target must be TemporalOutput, AnalogNode, StateNode "
            "or Design.adder(...)"
        )

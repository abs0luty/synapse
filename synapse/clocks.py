"""Clock layer: periodic signals, counters, the repressilator and degron-tuned periods."""
from __future__ import annotations
from dataclasses import dataclass
import math
from .data import *
from .data import _degron_delta

# Temporal / clock layer
#
# A clock is a periodic protein or inducer waveform. Conditions gate a
# reporter on a phase window of a clock, an absolute time window, or a
# Boolean combination of those conditions. The simulation is a first-order
# protein response, not a measured oscillator.
# ---------------------------------------------------------------------------



def _degron_delta(name: str | None) -> float:
    if not name or name not in DEGRONS:
        return 0.1
    return math.log(2.0) / max(0.1, DEGRONS[name]["half_life"])


@dataclass(frozen=True)
class Clock:
    """A periodic signal used as a temporal input.

    ``kind`` is sine, pulse, trace or an internal counter family. ``family``
    records where the signal came from, and ``degron`` records the tag used
    by a simulated repressilator.
    """

    name: str
    period: float = 60.0
    phase: float = 0.0
    amplitude: float = 100.0
    kind: str = "sine"
    width: float = 10.0
    trace: tuple[float, ...] = ()
    family: str = "external"
    degron: str = "none"
    stages: int = 0
    parent: "Clock | None" = field(default=None, compare=False, repr=False)
    factor: int = 1
    dependencies: tuple["Clock", ...] = field(default=(), compare=False, repr=False)
    threshold: float = 0.5
    reset: float | None = None
    retune: float | None = None

    def phase_at(self, t: float) -> float:
        if self.reset is not None and t >= self.reset:
            if self.retune is not None:
                return (self.retune + (t - self.reset) / self.period) % 1.0
            t -= self.reset
        return ((t / self.period) + self.phase) % 1.0

    def value(self, t: float) -> float:
        if self.kind == "pulse":
            return self.amplitude if self.phase_at(t) < (self.width / self.period) else 0.0
        if self.kind == "trace" and self.trace:
            u = self.phase_at(t) * len(self.trace)
            i = int(u) % len(self.trace)
            j = (i + 1) % len(self.trace)
            f = u - math.floor(u)
            return self.trace[i] * (1.0 - f) + self.trace[j] * f
        return 0.5 * self.amplitude * (1.0 + math.sin(2.0 * math.pi * self.phase_at(t)))


def clock(
    name: str,
    period: float = 60.0,
    phase: float = 0.0,
    amplitude: float = 100.0,
    kind: str = "sine",
    width: float = 10.0,
    family: str = "external",
) -> Clock:
    """Build a sine, pulse or sampled clock.

    The period and phase use the program time unit. A pulse is high for
    ``width`` at the start of each period; a trace supplies its own samples.
    """
    if period <= 0:
        raise ValueError("clock period must be positive")
    if kind not in ("sine", "pulse", "trace"):
        raise ValueError("clock kind must be 'sine', 'pulse' or 'trace'")
    return Clock(str(name), float(period), float(phase), float(amplitude), kind, float(width), (), family)


def sine(name: str, period: float = 60.0, phase: float = 0.0, amplitude: float = 100.0) -> Clock:
    return clock(name, period, phase, amplitude, "sine")


def pulse(name: str, period: float = 60.0, width: float = 10.0, phase: float = 0.0, amplitude: float = 100.0) -> Clock:
    return clock(name, period, phase, amplitude, "pulse", width)


def to_hours(clk: Clock, name: str | None = None) -> Clock:
    """Rescale a clock whose period is in minutes to hours."""
    return Clock(
        str(name or clk.name),
        clk.period / 60.0,
        clk.phase,
        clk.amplitude,
        clk.kind,
        clk.width / 60.0,
        clk.trace,
        clk.family,
        clk.degron,
        clk.stages,
        parent=clk.parent,
        factor=clk.factor,
        threshold=clk.threshold,
        reset=None if clk.reset is None else clk.reset / 60.0,
        retune=clk.retune,
    )


def reset_clock(base: Clock, at: float = 0.0, name: str | None = None) -> Clock:
    """A phase-reset view of a clock.

    The clock restarts its phase at `at`; injecting an inducer at time `at`
    retunes the downstream counter to start from that moment.
    """
    return replace(
        base,
        name=str(name or base.name),
        reset=float(at),
        parent=base.parent,
    )


def retune_clock(base: Clock, at: float = 0.0, phase: float = 0.0, name: str | None = None) -> Clock:
    """Jump a clock to a chosen phase at time `at`."""
    if not 0.0 <= phase < 1.0:
        raise ValueError("retune phase must be in [0, 1)")
    return replace(
        base,
        name=str(name or base.name),
        reset=float(at),
        retune=float(phase),
        parent=base.parent,
    )


def to_days(clk: Clock, name: str | None = None) -> Clock:
    """Rescale a clock whose period is in minutes to days."""
    return Clock(
        str(name or clk.name),
        clk.period / 1440.0,
        clk.phase,
        clk.amplitude,
        clk.kind,
        clk.width / 1440.0,
        clk.trace,
        clk.family,
        clk.degron,
        clk.stages,
        parent=clk.parent,
        factor=clk.factor,
        threshold=clk.threshold,
        reset=None if clk.reset is None else clk.reset / 1440.0,
        retune=clk.retune,
    )


def trace_clock(name: str, period: float, samples, phase: float = 0.0) -> Clock:
    """A clock defined by one period of a sampled waveform."""
    values = tuple(float(v) for v in samples)
    if len(values) < 4:
        raise ValueError("trace_clock needs at least 4 samples")
    if period <= 0:
        raise ValueError("trace_clock period must be positive")
    return Clock(str(name), float(period), float(phase), max(values), "trace", 0.0, values)


def divide_clock(base: Clock, factor: int, name: str | None = None, phase: float = 0.0, hold: int = 1) -> Clock:
    """A slower clock produced by counting `factor` base periods.

    The output is high for `hold` base periods of each divided window and
    zero for the rest. This models a pulse counter/divider, not a second
    protein oscillator.
    """
    factor = int(factor)
    hold = int(hold)
    if factor < 2:
        raise ValueError("divide_clock factor must be at least 2")
    if hold < 1 or hold > factor:
        raise ValueError("divide_clock hold must be between 1 and factor")
    count = len(base.trace) if base.kind == "trace" and base.trace else 64
    high = [float(base.amplitude)] * count
    trace = high * hold + [0.0] * (count * (factor - hold))
    if phase:
        shift = int(phase * len(trace)) % len(trace)
        trace = trace[-shift:] + trace[:-shift]
    return Clock(
        str(name or f"{base.name}/{factor}"),
        float(base.period * factor),
        0.0,
        float(max(trace)),
        "trace",
        0.0,
        tuple(trace),
        "counter",
        parent=base,
        factor=factor,
    )


def coincidence_clock(a: Clock, b: Clock, name: str = "coincidence", threshold: float = 0.5) -> Clock:
    """A beat clock: high only when two clocks are simultaneously above threshold.

    The period is the least common multiple of the two periods in seconds. This
    is a phase-coincidence detector, not an additional protein oscillator.
    """
    if not 0.0 < threshold < 1.0:
        raise ValueError("coincidence threshold must be between 0 and 1")
    a_seconds = max(1, int(round(a.period * 3600)))
    b_seconds = max(1, int(round(b.period * 3600)))
    period_seconds = math.lcm(a_seconds, b_seconds)
    period = period_seconds / 3600.0
    samples = 720
    trace = []
    for i in range(samples):
        t = (i + 0.5) * period / samples
        high = a.value(t) >= threshold * a.amplitude and b.value(t) >= threshold * b.amplitude
        trace.append(100.0 if high else 0.0)
    return Clock(
        str(name), period, 0.0, 100.0, "trace", 0.0, tuple(trace),
        "coincidence", a.degron, dependencies=(a, b), threshold=threshold,
    )


def recombinase_counter_clock(base: Clock, name: str = "counter", stages: int = 1, phase: float = 0.0) -> Clock:
    """A sequence-backed recombinase counter.

    Stages are drawn from the orthogonal integrase library in order. Each
    stage has a real attB + integrase CDS + attP cassette and halves the
    frequency, so N stages divide by 2^N.
    """
    stages = int(stages)
    if stages < 1 or stages > len(INTEGRASES):
        raise ValueError(f"only 1-{len(INTEGRASES)} sequence-backed counter stages are available")
    factor = 2 ** stages
    count = len(base.trace) if base.kind == "trace" and base.trace else 64
    trace = [float(base.amplitude)] * count + [0.0] * (count * (factor - 1))
    if phase:
        shift = int(phase * len(trace)) % len(trace)
        trace = trace[-shift:] + trace[:-shift]
    return Clock(
        str(name),
        float(base.period * factor),
        0.0,
        float(max(trace)),
        "trace",
        0.0,
        tuple(trace),
        "recombinase_counter",
        "none",
        stages,
        parent=base,
        factor=factor,
    )


def repressilator_clock(
    name: str = "repressilator",
    *,
    alpha: float = 100.0,
    n: float = 3.0,
    delta: float | None = None,
    degradation: str | None = None,
    duration: float = 600.0,
    dt: float = 0.5,
    phase: float = 0.0,
) -> Clock:
    """Simulate a three-node repressilator and return one period as a Clock.

    The ODE is dimensionless: dx_i/dt = alpha / (1 + x_{i-1}^n) - delta x_i.
    The measured period, amplitude and waveform come from the simulation, not
    from a prescribed sine.
    """
    if degradation is not None and degradation not in DEGRONS:
        raise ValueError(f"unknown degradation tag '{degradation}'")
    if delta is None:
        delta = math.log(2.0) / 5.0 if degradation == "ssrA-LAA" else 0.1
        if degradation == "LAA-LAA":
            delta = math.log(2.0) / 2.0
    if alpha <= 0 or delta <= 0 or n <= 0:
        raise ValueError("repressilator parameters must be positive")
    steps = int(round(duration / dt))
    x = [0.1, 0.6, 1.0]

    def deriv(v):
        return [alpha / (1.0 + v[(i - 1) % 3] ** n) - delta * v[i] for i in range(3)]

    series = []
    for _ in range(steps + 1):
        series.append(x[0])
        k1 = deriv(x)
        k2 = deriv([x[i] + 0.5 * dt * k1[i] for i in range(3)])
        k3 = deriv([x[i] + 0.5 * dt * k2[i] for i in range(3)])
        k4 = deriv([x[i] + dt * k3[i] for i in range(3)])
        x = [x[i] + (dt / 6.0) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) for i in range(3)]

    tail_start = steps // 2
    tail = series[tail_start:]
    peaks = [i for i in range(1, len(tail) - 1) if tail[i] > tail[i - 1] and tail[i] >= tail[i + 1]]
    if len(peaks) < 2:
        raise ValueError("repressilator did not oscillate; increase alpha or lower delta")
    i0, i1 = peaks[-2], peaks[-1]
    period = (i1 - i0) * dt
    samples = tail[i0:i1]
    if len(samples) < 8:
        raise ValueError("repressilator period is too short for the chosen dt")
    peak = max(samples)
    samples = [value * 100.0 / peak for value in samples]
    return Clock(
        str(name), float(period), float(phase), 100.0, "trace", 0.0,
        tuple(samples), "repressilator", degradation or "none",
    )

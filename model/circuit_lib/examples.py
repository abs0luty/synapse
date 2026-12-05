"""Composable example circuits."""

from __future__ import annotations

from .core import Circuit, activate, pulse, repress, signal, source, step


def incoherent_feedforward() -> Circuit:
    """A activates B and C; B represses C (type-1 I1-FFL)."""
    A = source("A", pulse(20, 80, 80, 0.5))
    B = signal("B", activate(A), delay=10, gain=0.8)
    C = signal("C", activate(A) & repress(B), delay=5, amplitude=70)
    return A + B + C


def cascade() -> Circuit:
    A = source("A", pulse(10, 60, 80, 0.6))
    B = signal("B", activate(A), delay=8, gain=0.9)
    C = signal("C", activate(B), delay=8, gain=0.8)
    return A + B + C


def repression_after_step() -> Circuit:
    A = source("A", step(10, 80, 0.3))
    B = signal("B", activate(A), gain=1.0)
    C = signal("C", repress(B), basal=0.05, amplitude=60)
    return A + B + C


def additive_chain(length: int = 6) -> Circuit:
    """A -> B1 -> ... -> Bn, built by repeated Python addition."""
    A = source("A", pulse(10, 60, 80, 0.6))
    circuit = A + signal("B1", activate(A), delay=6, gain=0.85)
    previous = circuit.nodes[-1]
    for i in range(2, length):
        previous = signal(f"B{i}", activate(previous), delay=6, gain=0.82)
        circuit = circuit + previous
    return circuit


def timed_logic() -> Circuit:
    """A is gated into B early, then C is enabled only after B is off."""
    A = source("A", step(0, 80, 0.3))
    B = signal("B", activate(A), delay=5, gain=0.9).between(20, 80)
    C = signal("C", activate(A) & repress(B), delay=5, amplitude=70).after(90)
    return A + B + C


def parallel_branches() -> Circuit:
    """One source drives two independent branches, then they recombine."""
    A = source("A", pulse(20, 80, 80, 0.5))
    B = signal("B", activate(A), delay=5, gain=0.8)
    C = signal("C", activate(A), delay=15, gain=0.7)
    D = signal("D", activate(B) & repress(C), amplitude=65)
    return A + B + C + D

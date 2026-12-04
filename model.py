"""Two-layer waveform feasibility model.

Layer 1: transcription input u(t) in [0, u_max].
Layer 2: ClpXP/ssrA degradation v(P) = Vmax * P / (Km + P).

The protein dynamics are
    dP/dt = beta * u(t) - delta * P - v(P)

Given a target P*(t), the required input is
    u*(t) = (dP*/dt + delta * P* + v(P*)) / beta

A target is feasible if u*(t) is within [0, u_max] for all t.
Negative u* means the target falls faster than the degradation capacity.
"""

from dataclasses import dataclass, replace
import numpy as np
from scipy.integrate import solve_ivp


@dataclass(frozen=True)
class Params:
    beta: float = 100.0      # translation rate
    delta: float = 0.01      # dilution / first-order loss
    Vmax: float = 0.0        # ClpXP degradation capacity
    Km: float = 100.0        # ClpXP Michaelis constant
    u_max: float = 1.0       # maximum transcription input


TAGS = {
    "no_tag": Params(Vmax=0.0),
    "AANDENYALAA": Params(Vmax=100.0),
    "intermediate": Params(Vmax=150.0),
    "LAA-LAA": Params(Vmax=200.0),
}

T = np.linspace(0.0, 200.0, 2001)
PSS = 80.0


def degradation(P, p: Params):
    if p.Vmax <= 0:
        return np.zeros_like(P)
    return p.Vmax * P / (p.Km + P)


def sigmoid(t, t0, k):
    return 1.0 / (1.0 + np.exp(-k * (t - t0)))


def waveforms(t=T, pss=PSS):
    """Target activity waveforms. All start at 0 and are smooth enough to differentiate."""
    return {
        "step": pss * sigmoid(t, 20, 0.3),
        "slow_pulse": pss * (sigmoid(t, 20, 0.3) - sigmoid(t, 120, 0.3)),
        "medium_pulse": pss * (sigmoid(t, 20, 0.3) - sigmoid(t, 80, 0.5)),
        "fast_pulse": pss * (sigmoid(t, 20, 0.3) - sigmoid(t, 60, 2.0)),
        "very_fast_pulse": pss * (sigmoid(t, 20, 0.3) - sigmoid(t, 50, 4.0)),
        "sine": pss * np.where((t >= 20) & (t <= 100),
                               0.5 * (1.0 - np.cos(2.0 * np.pi * (t - 20) / 80.0)),
                               0.0),
        "ramp": pss * np.clip((t - 20.0) / 80.0, 0.0, 1.0),
        "therapeutic": pss * (sigmoid(t, 10, 0.5) - sigmoid(t, 60, 0.5)),
        "two_phase": pss * (0.6 * sigmoid(t, 20, 0.3) +
                            0.4 * (sigmoid(t, 60, 0.5) - sigmoid(t, 100, 0.5))),
    }


def required_input(P, t=T, p: Params = Params()):
    dP = np.gradient(P, t)
    return (dP + p.delta * P + degradation(P, p)) / p.beta


def simulate(t, u, p: Params, P0=0.0):
    u = np.asarray(u, dtype=float)

    def rhs(tt, y):
        P = y[0]
        uu = np.interp(tt, t, u)
        return [p.beta * uu - p.delta * P - degradation(np.array([P]), p)[0]]

    sol = solve_ivp(rhs, [t[0], t[-1]], [P0], t_eval=t, max_step=0.1,
                    rtol=1e-8, atol=1e-10)
    if not sol.success:
        raise RuntimeError(sol.message)
    return sol.y[0]


def evaluate(name, P, tag_name, t=T, u_max=None):
    p = TAGS[tag_name]
    if u_max is not None:
        p = replace(p, u_max=u_max)
    u_req = required_input(P, t, p)
    tol = 2e-3
    feasible = bool(u_req.min() >= -tol and u_req.max() <= p.u_max + tol)
    u_clipped = np.clip(u_req, 0.0, p.u_max)
    P_sim = simulate(t, u_clipped, p)
    rmse = float(np.sqrt(np.mean((P_sim - P) ** 2)))
    max_fall = float(np.max(-np.gradient(P, t)))
    return {
        "target": name,
        "tag": tag_name,
        "Vmax": p.Vmax,
        "feasible": feasible,
        "min_u": float(u_req.min()),
        "max_u": float(u_req.max()),
        "max_fall_rate": max_fall,
        "rmse": rmse,
        "target_peak": float(P.max()),
        "sim_peak": float(P_sim.max()),
    }


def run_all(u_max=1.0):
    rows = []
    for name, P in waveforms().items():
        for tag_name in TAGS:
            rows.append(evaluate(name, P, tag_name, u_max=u_max))
    return rows

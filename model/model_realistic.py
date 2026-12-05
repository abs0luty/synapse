"""Realistic two-layer waveform model with a TetR/aTc promoter and shared ClpX.

The circuit:
  aTc -> TetR relief -> promoter output u(aTc) in [u_basal, u_max]
  u -> protein production k_prod * u
  ClpXP degrades the tagged protein: v(P) = Vmax * P / (Km + P + B)
  where B is a background tagged substrate competing for the same ClpX pool.

The inverse problem:
  u*(t) = (dP*/dt + delta * P* + v(P*)) / k_prod
  aTc*(t) = K_a * ((u* - u_basal) / (u_max - u*))^(1/n)

A target is feasible only if two independent conditions hold:
  1. tag capacity: Vmax_tag >= Vmax_req, the minimum Vmax that can match the fall;
  2. promoter capacity: u*(t) <= u_max, i.e. the required flux does not exceed
     the promoter maximum.
The two conditions create a pincer: a stronger tag fixes (1) but not (2).
"""

from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class Params:
    k_prod: float = 100.0     # max protein production per unit u
    delta: float = 0.01       # dilution
    B: float = 50.0           # background tagged substrate competing for ClpX
    u_basal: float = 0.01     # promoter leak
    u_max: float = 1.0        # promoter maximum
    K_a: float = 50.0         # aTc half-saturation
    n: float = 2.0            # Hill coefficient
    aTc_max: float = 200.0    # maximum inducer


TAGS = {
    "no_tag": {"kcat": 0.0, "Km": 100.0},
    "AANDENYALAA": {"kcat": 1.0, "Km": 100.0},
    "intermediate": {"kcat": 1.5, "Km": 80.0},
    "LAA-LAA": {"kcat": 2.0, "Km": 60.0},
    "strong": {"kcat": 3.0, "Km": 60.0},
}

T = np.linspace(0.0, 200.0, 2001)
PSS = 80.0


def sig(t, t0, k):
    s = 1.0 / (1.0 + np.exp(-k * (t - t0)))
    return s, k * s * (1.0 - s)


def pulse(t, t_on, t_off, k, pss=PSS):
    s1, d1 = sig(t, t_on, k)
    s2, d2 = sig(t, t_off, k)
    return pss * (s1 - s2), pss * (d1 - d2)


def smoothstep(t, a, b, pss=PSS):
    x = np.clip((t - a) / (b - a), 0.0, 1.0)
    P = pss * (3 * x * x - 2 * x * x * x)
    dP = np.where((x > 0) & (x < 1), pss * (6 * x - 6 * x * x) / (b - a), 0.0)
    return P, dP


def waveforms(t=T, pss=PSS):
    """Return {name: (P, dP)} with analytic derivatives."""
    out = {}
    out["step"] = (pss * sig(t, 20, 0.3)[0], pss * sig(t, 20, 0.3)[1])
    out["slow_pulse"] = pulse(t, 20, 120, 0.3, pss)
    out["medium_pulse"] = pulse(t, 20, 80, 0.5, pss)
    out["fast_pulse"] = pulse(t, 20, 60, 2.0, pss)
    out["very_fast_pulse"] = pulse(t, 20, 50, 4.0, pss)
    # sine: one cycle between 20 and 100, zero outside
    s = np.where((t >= 20) & (t <= 100),
                 0.5 * (1.0 - np.cos(2.0 * np.pi * (t - 20) / 80.0)), 0.0)
    ds = np.where((t >= 20) & (t <= 100),
                  0.5 * (2.0 * np.pi / 80.0) * np.sin(2.0 * np.pi * (t - 20) / 80.0), 0.0)
    out["sine"] = (pss * s, pss * ds)
    out["ramp"] = smoothstep(t, 20, 100, pss)
    out["therapeutic"] = pulse(t, 10, 60, 0.5, pss)
    s1, d1 = sig(t, 20, 0.3)
    s2, d2 = sig(t, 60, 0.5)
    s3, d3 = sig(t, 100, 0.5)
    out["two_phase"] = (pss * (0.6 * s1 + 0.4 * (s2 - s3)),
                        pss * (0.6 * d1 + 0.4 * (d2 - d3)))
    return out


def vmax_of(tag_name):
    return TAGS[tag_name]["kcat"] * 100.0


def u_star(P, dP, tag_name, p: Params = Params()):
    tag = TAGS[tag_name]
    v = vmax_of(tag_name) * P / (tag["Km"] + P + p.B)
    return (dP + p.delta * P + v) / p.k_prod


def atc_from_u(u, p: Params = Params()):
    """Invert the Hill promoter. Returns inf when u >= u_max."""
    u = np.asarray(u, dtype=float)
    out = np.full_like(u, np.inf)
    ok = (u > p.u_basal) & (u < p.u_max)
    out[ok] = p.K_a * ((u[ok] - p.u_basal) / (p.u_max - u[ok])) ** (1.0 / p.n)
    out[u <= p.u_basal] = 0.0
    return out


def vmax_required(P, dP, tag_name, p: Params = Params()):
    """Minimum Vmax that keeps u* >= 0 along the whole target."""
    tag = TAGS[tag_name]
    need = -dP - p.delta * P
    mask = need > 0
    if not np.any(mask):
        return 0.0
    # Only an exact touch of zero with a finite downward slope needs infinite Vmax.
    # A tiny-but-positive P is an exponential tail, where v ~ (Vmax/Km) P and the
    # required Vmax stays finite; using a 1e-6 cutoff here falsely flags such tails.
    if np.any((P <= 0) & (need > 1e-9)):
        return np.inf
    mask = mask & (P > 0)
    if not np.any(mask):
        return 0.0
    return float(np.max(need[mask] * (tag["Km"] + P[mask] + p.B) / P[mask]))


def evaluate(name, P, dP, tag_name, p: Params = Params()):
    u = u_star(P, dP, tag_name, p)
    atc = atc_from_u(u, p)
    vmax_req = vmax_required(P, dP, tag_name, p)
    vmax_tag = vmax_of(tag_name)
    tag_limited = vmax_req > vmax_tag + 1e-9
    promoter_limited = bool(np.max(u) > p.u_max + 1e-9)
    atc_limited = bool(np.nanmax(atc) > p.aTc_max + 1e-9)
    feasible = not (tag_limited or promoter_limited or atc_limited)
    max_fall = float(np.max(-dP))
    return {
        "target": name,
        "tag": tag_name,
        "kcat": TAGS[tag_name]["kcat"],
        "Km": TAGS[tag_name]["Km"],
        "Vmax_tag": vmax_tag,
        "Vmax_req": vmax_req,
        "tag_limited": tag_limited,
        "promoter_limited": promoter_limited,
        "atc_limited": atc_limited,
        "feasible": feasible,
        "min_u": float(np.min(u)),
        "max_u": float(np.max(u)),
        "max_atc": float(np.nanmax(atc)),
        "max_fall": max_fall,
        "P_peak": float(np.max(P)),
    }


def run_all(p: Params = Params()):
    rows = []
    for name, (P, dP) in waveforms().items():
        for tag_name in TAGS:
            rows.append(evaluate(name, P, dP, tag_name, p))
    return rows

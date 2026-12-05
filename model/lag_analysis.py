"""Test the cost of an imperfect promoter: first-order aTc response lag.

The inverse model assumes u(t) can follow u*(t) instantly. Real TetR/aTc
induction has finite kinetics, and aTc is subject to efflux. Here the
promoter output relaxes toward the ideal u*(t) with time constant tau:

    du/dt = (u*(t) - u(t)) / tau

The protein still follows dP/dt = k_prod u - delta P - v(P). A lag cannot
make an infeasible target feasible; it can only add tracking error.
"""

import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.integrate import solve_ivp

import model_realistic as m

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "results", "realistic")
os.makedirs(OUT, exist_ok=True)

NAVY = "#1f3a6e"
CORAL = "#c46a45"
GRAY = "#8a97a6"
GREEN = "#2e7d5b"

TAUS = [0.0, 1.0, 2.0, 5.0, 10.0]
CASES = [("medium_pulse", 20, 80, 0.5), ("fast_pulse", 20, 60, 2.0)]
TAGS = ["AANDENYALAA", "LAA-LAA"]


def simulate(P, dP, tag_name, tau):
    tag = m.TAGS[tag_name]
    u_target = np.clip(m.u_star(P, dP, tag_name), m.Params().u_basal, m.Params().u_max)
    if tau <= 0:
        u = u_target
        y = [P[0]]
        for i in range(1, len(m.T)):
            dt = m.T[i] - m.T[i - 1]
            v = m.vmax_of(tag_name) * y[-1] / (tag["Km"] + y[-1] + m.Params().B)
            y.append(y[-1] + (m.Params().k_prod * u[i] - m.Params().delta * y[-1] - v) * dt)
        return np.array(y), u

    def rhs(t, state):
        uu, yy = state
        target = np.interp(t, m.T, u_target)
        v = m.vmax_of(tag_name) * yy / (tag["Km"] + yy + m.Params().B)
        return [(target - uu) / tau, m.Params().k_prod * uu - m.Params().delta * yy - v]

    sol = solve_ivp(rhs, [0, m.T[-1]], [u_target[0], P[0]], t_eval=m.T,
                    max_step=0.1, rtol=1e-8, atol=1e-10)
    return sol.y[1], sol.y[0]


def main():
    rows = []
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharey=True)
    for ax, (name, t_on, t_off, k) in zip(axes, CASES):
        P, dP = m.pulse(m.T, t_on, t_off, k, m.PSS)
        ax.plot(m.T, P, color="black", lw=2.2, ls="--", label="target")
        for tag_name, color in zip(TAGS, [CORAL, NAVY]):
            for tau in TAUS:
                y, u = simulate(P, dP, tag_name, tau)
                rmse = float(np.sqrt(np.mean((y - P) ** 2)))
                rows.append({
                    "target": name,
                    "tag": tag_name,
                    "tau_min": tau,
                    "rmse": rmse,
                    "max_error": float(np.max(np.abs(y - P))),
                    "max_u": float(np.max(u)),
                })
                if tau in (0.0, 2.0, 10.0):
                    ax.plot(m.T, y, lw=1.4, color=color,
                            ls="-" if tau == 0 else ":" if tau == 2 else "-.",
                            label=f"{tag_name}, tau={tau:g}")
        ax.set_title(name.replace("_", " "))
        ax.set_xlabel("time, min")
        ax.set_xlim(0, 200)
        ax.set_ylim(-3, 105)
        ax.legend(frameon=False, fontsize=7)
    axes[0].set_ylabel("protein, a.u.")
    fig.suptitle("Promoter lag adds tracking error; it cannot rescue an infeasible target", fontsize=11)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_promoter_lag.png"), dpi=200)
    plt.close(fig)

    df = pd.DataFrame(rows)
    df.to_csv(os.path.join(OUT, "promoter_lag.csv"), index=False)
    print(df.round(4).to_string(index=False))
    print("saved", os.path.join(OUT, "fig_promoter_lag.png"))


if __name__ == "__main__":
    main()

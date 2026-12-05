"""Run the realistic pincer model and save results/figures."""

import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

import model_realistic as m

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "results", "realistic")
os.makedirs(OUT, exist_ok=True)

plt.rcParams.update({
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "figure.facecolor": "white",
    "savefig.facecolor": "white",
})
NAVY = "#1f3a6e"
CORAL = "#c46a45"
GRAY = "#8a97a6"
GREEN = "#2e7d5b"
AMBER = "#a9761f"


def pincer_map():
    """Feasible region over tag Vmax and target fall rate (Km=80, P*=80)."""
    fall = np.linspace(1, 100, 60)
    vmax = np.linspace(0, 400, 80)
    region = np.zeros((len(vmax), len(fall)), dtype=int)  # 0 tag-limited, 1 feasible, 2 promoter-limited
    vreq = np.zeros_like(fall)
    for j, fr in enumerate(fall):
        k = 4.0 * fr / m.PSS
        P, dP = m.pulse(m.T, 20, 60, k, m.PSS)
        need = -dP - m.Params().delta * P
        mask = need > 0
        vreq[j] = np.max(need[mask] * (80.0 + P[mask] + m.Params().B) / P[mask]) if np.any(mask) else 0.0
        for i, vm in enumerate(vmax):
            u = (dP + m.Params().delta * P + vm * P / (80.0 + P + m.Params().B)) / m.Params().k_prod
            if u.max() > m.Params().u_max:
                region[i, j] = 2
            elif vm < vreq[j] or u.min() < -1e-9:
                region[i, j] = 0
            else:
                region[i, j] = 1

    tag_limited = "#f4ecdf"
    feasible = "#d9e8e1"
    promoter_limited = "#ebe6f1"

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.contourf(fall, vmax, region, levels=[-0.5, 0.5, 1.5, 2.5],
                colors=[tag_limited, feasible, promoter_limited])
    ax.contour(fall, vmax, region, levels=[0.5, 1.5],
               colors=["#a9bdb4"], linewidths=0.8)
    ax.plot(fall, vreq, color="#1f2933", lw=1.4, label="Vmax required for fall")
    for vm, name, col in [(100, "AANDENYALAA", "#c28a68"), (150, "intermediate", "#98a5ad"),
                          (200, "LAA-LAA", "#5d7594"), (300, "strong", "#b08a4e")]:
        ax.axhline(vm, color=col, ls="--", lw=1.0, label=name)
    for fr, name in [(10, "medium"), (40, "fast"), (80, "very fast")]:
        ax.axvline(fr, color="#aab5b4", ls=":", lw=0.8)
        ax.text(fr + 1.5, 8, name, rotation=90, fontsize=8, color="#7b8887")
    ax.text(10, 235, "feasible", color="#47705f", fontsize=9, fontweight="bold")
    ax.text(78, 372, "promoter limit", color="#756a86", fontsize=8, ha="center")
    ax.text(62, 46, "tag too weak", color="#9a7b54", fontsize=8, ha="center")
    ax.set_xlim(fall[0], fall[-1])
    ax.set_ylim(vmax[0], vmax[-1])
    ax.grid(color="#e4e9e6", lw=0.5, ls=":")
    ax.set_axisbelow(True)
    ax.set_xlabel("target fall rate, protein units / min")
    ax.set_ylabel("tag Vmax (kcat x ClpX)")
    ax.set_title("Feasible tag and fall-rate window")
    ax.legend(frameon=True, framealpha=0.88, edgecolor="none", fontsize=8,
              loc="upper left", bbox_to_anchor=(0.01, 0.99))
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_pincer_map.png"), dpi=200)
    plt.close(fig)
    return fall, vreq, region


def window_plot():
    """1D feasible tag window for medium and fast pulses."""
    vmax = np.linspace(0, 400, 400)
    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, (name, t_off, k) in zip(axes, [("medium pulse", 80, 0.5), ("fast pulse", 60, 2.0)]):
        P, dP = m.pulse(m.T, 20, t_off, k, m.PSS)
        vreq = m.vmax_required(P, dP, "intermediate")
        ok = []
        for vm in vmax:
            u = (dP + m.Params().delta * P + vm * P / (80.0 + P + m.Params().B)) / m.Params().k_prod
            ok.append((vm >= vreq) and (u.max() <= m.Params().u_max) and (u.min() >= -1e-9))
        ok = np.array(ok, dtype=int)
        ax.fill_between(vmax, 0, ok, step="mid", color=GREEN, alpha=0.25)
        ax.axvline(vreq, color=CORAL, lw=1.5, label="tag threshold")
        ax.set_title(name)
        ax.set_xlabel("tag Vmax")
        ax.set_yticks([])
        ax.legend(frameon=False, fontsize=8, loc="upper right")
    axes[0].set_ylabel("feasible")
    fig.suptitle("Two-sided feasible window: weak tags fail the fall; strong tags fail the ON budget")
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_tag_window.png"), dpi=200)
    plt.close(fig)


def required_input_plot():
    t = m.T
    P, dP = m.pulse(t, 20, 60, 2.0, m.PSS)
    fig, axes = plt.subplots(2, 1, figsize=(8, 6), sharex=True,
                             gridspec_kw={"height_ratios": [1, 1.4]})
    axes[0].plot(t, P, color=NAVY, lw=2.2)
    axes[0].set_ylabel("target P*(t)")
    axes[0].set_title("Fast pulse: target and required promoter output")
    for tag, color in [("no_tag", GRAY), ("AANDENYALAA", CORAL), ("LAA-LAA", NAVY), ("strong", AMBER)]:
        u = m.u_star(P, dP, tag)
        axes[1].plot(t, u, color=color, lw=1.8, label=tag)
    axes[1].axhline(0, color="black", lw=0.8)
    axes[1].axhline(1.0, color="black", lw=0.8, ls="--", label="u_max")
    axes[1].set_ylabel("required u*(t)")
    axes[1].set_xlabel("time, min")
    axes[1].legend(frameon=False, ncol=2, fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_required_input.png"), dpi=200)
    plt.close(fig)


def reproduction_plot():
    """Target vs simulated output for a medium pulse with different tags."""
    t = m.T
    P, dP = m.pulse(t, 20, 80, 0.5, m.PSS)
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(t, P, color="black", lw=2.5, label="target")
    for tag, color in [("no_tag", GRAY), ("AANDENYALAA", CORAL), ("LAA-LAA", NAVY), ("strong", AMBER)]:
        u = np.clip(m.u_star(P, dP, tag), m.Params().u_basal, m.Params().u_max)
        # simple integration with the promoter output u
        from scipy.integrate import solve_ivp
        def rhs(tt, y):
            uu = np.interp(tt, t, u)
            return [m.Params().k_prod * uu - m.Params().delta * y[0]
                    - m.vmax_of(tag) * y[0] / (m.TAGS[tag]["Km"] + y[0] + m.Params().B)]
        sol = solve_ivp(rhs, [0, 200], [P[0]], t_eval=t, max_step=0.1, rtol=1e-8, atol=1e-10)
        ax.plot(t, sol.y[0], color=color, lw=1.6, label=tag)
    ax.set_xlabel("time, min")
    ax.set_ylabel("protein, a.u.")
    ax.set_title("Medium pulse: target vs simulated output (realistic promoter cap)")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_reproduction.png"), dpi=200)
    plt.close(fig)


def main():
    rows = m.run_all()
    df = pd.DataFrame(rows)
    df.to_csv(os.path.join(OUT, "feasibility.csv"), index=False)
    with open(os.path.join(OUT, "summary.md"), "w") as f:
        f.write("# Realistic pincer model\n\n")
        f.write("TetR/aTc promoter, shared ClpX with background B=50, k_prod=100, delta=0.01, u_max=1.0, P*=80.\n\n")
        f.write(df[["target", "tag", "Vmax_tag", "Vmax_req", "tag_limited", "promoter_limited",
                    "max_u", "min_u", "max_fall", "feasible"]].round(3).to_markdown(index=False))
        f.write("\n")
    print(df[["target", "tag", "Vmax_tag", "Vmax_req", "tag_limited", "promoter_limited",
              "max_u", "min_u", "max_fall", "feasible"]].round(3).to_string(index=False))
    pincer_map()
    window_plot()
    required_input_plot()
    reproduction_plot()
    print("\nSaved realistic results to", OUT)


if __name__ == "__main__":
    main()

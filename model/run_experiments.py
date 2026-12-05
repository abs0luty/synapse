"""Run the waveform-feasibility experiments and save results/figures."""

import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

import model as m

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "results", "feasibility")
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


def main():
    rows = m.run_all(u_max=1.0)
    df = pd.DataFrame(rows)
    df.to_csv(os.path.join(OUT, "feasibility.csv"), index=False)

    # Summary tables
    feas = df.pivot(index="target", columns="tag", values="feasible")
    rmse = df.pivot(index="target", columns="tag", values="rmse")
    maxu = df.pivot(index="target", columns="tag", values="max_u")
    with open(os.path.join(OUT, "summary.md"), "w") as f:
        f.write("# Waveform feasibility results\n\n")
        f.write("Parameters: beta=100, delta=0.01, Km=100, u_max=1.0, Pss=80.\n\n")
        f.write("## Feasible targets\n\n")
        f.write(feas.to_markdown())
        f.write("\n\n## RMSE with clipped input\n\n")
        f.write(rmse.round(2).to_markdown())
        f.write("\n\n## Maximum required input\n\n")
        f.write(maxu.round(3).to_markdown())
        f.write("\n")

    print("FEASIBLE")
    print(feas.to_string())
    print("\nRMSE")
    print(rmse.round(2).to_string())
    print("\nMAX U")
    print(maxu.round(3).to_string())

    t = m.T
    targets = m.waveforms(t)

    # Figure 1: target and required input for a fast pulse
    P = targets["fast_pulse"]
    fig, axes = plt.subplots(2, 1, figsize=(8, 6), sharex=True,
                             gridspec_kw={"height_ratios": [1, 1.4]})
    axes[0].plot(t, P, color=NAVY, lw=2.2)
    axes[0].set_ylabel("target P*(t)")
    axes[0].set_title("Fast pulse: target and required transcription input")
    for tag, color in [("no_tag", GRAY), ("AANDENYALAA", CORAL), ("LAA-LAA", NAVY)]:
        u = m.required_input(P, t, m.TAGS[tag])
        axes[1].plot(t, u, color=color, lw=2, label=tag)
    axes[1].axhline(0, color="black", lw=0.8)
    axes[1].axhline(1.0, color="black", lw=0.8, ls="--", label="u_max")
    axes[1].set_ylabel("required u*(t)")
    axes[1].set_xlabel("time, min")
    axes[1].legend(frameon=False, ncol=2)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_required_input.png"), dpi=200)
    plt.close(fig)

    # Figure 2: feasibility heatmap
    order = list(targets.keys())
    feas = feas.reindex(order)
    fig, ax = plt.subplots(figsize=(7, 5))
    ax.imshow(feas.values.astype(int), cmap="RdYlGn", vmin=0, vmax=1, aspect="auto")
    ax.set_xticks(range(len(feas.columns)))
    ax.set_xticklabels(feas.columns, rotation=20, ha="right")
    ax.set_yticks(range(len(feas.index)))
    ax.set_yticklabels(feas.index)
    for i in range(feas.shape[0]):
        for j in range(feas.shape[1]):
            ax.text(j, i, "yes" if feas.values[i, j] else "no",
                    ha="center", va="center", fontsize=9,
                    color="black")
    ax.set_title("Feasible target waveforms (green = reproducible)")
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_feasibility.png"), dpi=200)
    plt.close(fig)

    # Figure 3: reproduction of a fast pulse
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(t, P, color="black", lw=2.5, label="target")
    for tag, color in [("no_tag", GRAY), ("AANDENYALAA", CORAL), ("LAA-LAA", NAVY)]:
        p = m.TAGS[tag]
        u = np.clip(m.required_input(P, t, p), 0, p.u_max)
        P_sim = m.simulate(t, u, p)
        ax.plot(t, P_sim, color=color, lw=1.8, label=tag)
    ax.set_xlabel("time, min")
    ax.set_ylabel("protein, a.u.")
    ax.set_title("Fast pulse: target vs simulated output")
    ax.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_reproduction.png"), dpi=200)
    plt.close(fig)

    # Figure 4: trade-off between feasible falls and input headroom
    tags = ["no_tag", "AANDENYALAA", "intermediate", "LAA-LAA"]
    feasible_count = [int(df[(df.tag == tg)].feasible.sum()) for tg in tags]
    step_maxu = [float(df[(df.tag == tg) & (df.target == "step")].max_u.iloc[0]) for tg in tags]
    fig, axes = plt.subplots(1, 2, figsize=(9, 4))
    axes[0].bar(tags, feasible_count, color=[GRAY, CORAL, "#7f8fa6", NAVY])
    axes[0].set_ylabel("feasible targets (of 9)")
    axes[0].set_title("A  Feasible waveforms")
    axes[0].tick_params(axis="x", rotation=20)
    axes[1].bar(tags, step_maxu, color=[GRAY, CORAL, "#7f8fa6", NAVY])
    axes[1].set_ylabel("max u* for step")
    axes[1].set_ylim(0, 1.1)
    axes[1].axhline(1.0, color="black", lw=0.8, ls="--")
    axes[1].set_title("B  Input needed to hold ON")
    axes[1].tick_params(axis="x", rotation=20)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, "fig_tradeoff.png"), dpi=200)
    plt.close(fig)

    print("\nSaved results to", OUT)


if __name__ == "__main__":
    main()

"""How the shared-ClpX background B and promoter ceiling u_max move the window."""

import os
from dataclasses import replace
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

BS = [0, 25, 50, 75, 100]
UMAXES = [0.8, 1.0, 1.2, 1.5]
TAGS = ["AANDENYALAA", "intermediate", "LAA-LAA", "strong"]
TARGETS = ["medium_pulse", "fast_pulse"]


def main():
    rows = []
    grids = {}
    for target in TARGETS:
        P, dP = m.waveforms()[target]
        grid = np.zeros((len(BS), len(UMAXES)), dtype=int)
        for i, B in enumerate(BS):
            for j, umax in enumerate(UMAXES):
                p = replace(m.Params(), B=float(B), u_max=float(umax))
                count = 0
                for tag in TAGS:
                    r = m.evaluate(target, P, dP, tag, p)
                    count += int(r["feasible"])
                    rows.append({
                        "target": target,
                        "B": B,
                        "u_max": umax,
                        "tag": tag,
                        "Vmax_req": r["Vmax_req"],
                        "max_u": r["max_u"],
                        "feasible": r["feasible"],
                    })
                grid[i, j] = count
        grids[target] = grid

    df = pd.DataFrame(rows)
    df.to_csv(os.path.join(OUT, "background_sweep.csv"), index=False)

    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, target in zip(axes, TARGETS):
        grid = grids[target]
        im = ax.imshow(grid, origin="lower", cmap="YlGn", vmin=0, vmax=4, aspect="auto")
        ax.set_xticks(range(len(UMAXES)))
        ax.set_xticklabels([f"{u:g}" for u in UMAXES])
        ax.set_yticks(range(len(BS)))
        ax.set_yticklabels([str(b) for b in BS])
        ax.set_xlabel("promoter maximum u_max")
        ax.set_title(target.replace("_", " "))
        for i in range(len(BS)):
            for j in range(len(UMAXES)):
                ax.text(j, i, str(grid[i, j]), ha="center", va="center", fontsize=10, color="black")
    axes[0].set_ylabel("background tagged load B")
    fig.colorbar(im, ax=axes, shrink=0.8, label="feasible tags (of 4)")
    fig.suptitle("Shared ClpX load shifts the window; a higher promoter reopens it", fontsize=11)
    fig.savefig(os.path.join(OUT, "fig_background_sweep.png"), dpi=200, bbox_inches="tight")
    plt.close(fig)
    print("saved", os.path.join(OUT, "fig_background_sweep.png"))


if __name__ == "__main__":
    main()

"""Run the Python circuit library and generate figures for the physical-model report."""

from __future__ import annotations

import json
import os
from dataclasses import asdict

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, Rectangle
import numpy as np

from circuit_lib import (
    T,
    additive_chain,
    cascade,
    incoherent_feedforward,
    parallel_branches,
    timed_logic,
)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "results", "model")
os.makedirs(OUT, exist_ok=True)

COLORS = ["#2257c5", "#0b6b62", "#b26a1b", "#b03a5b", "#6d4c9a", "#2f7d8c"]
STATUS = {
    "feasible": "#0b6b62",
    "tag-limited": "#6d7f8b",
    "promoter-limited": "#b26a1b",
    "inducer-limited": "#b26a1b",
    "zero-touch": "#b03a5b",
}


def save_timeline(circuit, comp, name: str, title: str) -> None:
    n = len(comp.nodes)
    fig, axes = plt.subplots(n, 1, figsize=(8.4, 1.55 * n), sharex=True)
    if n == 1:
        axes = [axes]
    for ax, r in zip(axes, comp.nodes):
        color = COLORS[list(r.name for r in comp.nodes).index(r.name) % len(COLORS)]
        ax.plot(T, r.P, color="#122129", lw=1.4, ls="--", label="target")
        ax.plot(T, r.output, color=color, lw=2.0, label="predicted")
        ax.set_ylim(-2, 122)
        ax.set_xlim(0, 200)
        ax.set_yticks([0, 60, 120])
        ax.tick_params(labelsize=7)
        ax.set_ylabel("a.u.", fontsize=7)
        ax.text(2, 111, f"{r.name}  ·  {r.tag.name}  ·  {r.status}", fontsize=8, color=STATUS.get(r.status, "#122129"))
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(axis="y", color="#e2ebe8", lw=0.7)
        if ax is axes[0]:
            ax.legend(frameon=False, fontsize=6, loc="upper right")
    axes[-1].set_xlabel("time, min", fontsize=8)
    fig.suptitle(title, fontsize=10, x=0.01, ha="left")
    fig.tight_layout(rect=[0, 0, 1, 0.97])
    fig.savefig(os.path.join(OUT, f"{name}_timeline.png"), dpi=190, bbox_inches="tight")
    plt.close(fig)


def depth(node, by_name, memo=None):
    if memo is None:
        memo = {}
    if node.name in memo:
        return memo[node.name]
    if not node.regulators:
        memo[node.name] = 0
        return 0
    memo[node.name] = 1 + max(depth(r.node, by_name, memo) for r in node.regulators)
    return memo[node.name]


def save_network(circuit, comp, name: str, title: str) -> None:
    by_name = {n.name: n for n in circuit.nodes}
    depths = {}
    for n in circuit.nodes:
        depth(n, by_name, depths)
    groups = {}
    for n in circuit.nodes:
        groups.setdefault(depths[n.name], []).append(n)
    width = 2.6 + 2.0 * (max(groups) + 1)
    height = 1.2 + 0.8 * max(len(v) for v in groups.values())
    fig, ax = plt.subplots(figsize=(width, height))
    ax.set_xlim(-0.05, max(groups) + 0.85)
    ax.set_ylim(0, max(len(v) for v in groups.values()) + 0.2)
    ax.axis("off")
    pos = {}
    for d, group in groups.items():
        for i, node in enumerate(group):
            pos[node.name] = (d + 0.42, (max(len(v) for v in groups.values()) - len(group)) / 2 + i + 0.5)
    for node in circuit.nodes:
        for reg in node.regulators:
            a = pos[reg.node.name]
            b = pos[node.name]
            color = "#2257c5" if reg.kind == "activate" else "#b03a5b"
            ax.add_patch(
                FancyArrowPatch(
                    a, b, arrowstyle="-|>" if reg.kind == "activate" else "-|>",
                    mutation_scale=10, lw=1.2, color=color,
                    connectionstyle="arc3,rad=0.12" if abs(a[0] - b[0]) > 1 else "arc3,rad=0.0",
                )
            )
            if reg.kind == "repress":
                ax.text((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, "−", color=color, fontsize=10, ha="center", va="center")
    for node in circuit.nodes:
        r = next((x for x in comp.nodes if x.name == node.name), None)
        x, y = pos[node.name]
        color = STATUS.get(r.status, "#6d7f8b") if r else "#6d7f8b"
        ax.add_patch(Rectangle((x - 0.34, y - 0.13), 0.68, 0.26, facecolor="white", edgecolor="#d7e0dd", lw=1))
        ax.add_patch(Rectangle((x - 0.34, y - 0.13), 0.03, 0.26, facecolor=color, edgecolor="none"))
        ax.text(x - 0.28, y + 0.05, node.name, fontsize=10, weight="bold", color="#122129")
        rel = "source" if node.source else " ".join(("+" if r.kind == "activate" else "−") + r.node.name for r in node.regulators)
        ax.text(x - 0.28, y - 0.035, rel, fontsize=7, color="#5c6b72")
        ax.text(x - 0.28, y - 0.11, r.tag.name if r else "", fontsize=7, color=color)
    ax.set_title(title, loc="left", fontsize=10)
    fig.tight_layout()
    fig.savefig(os.path.join(OUT, f"{name}_network.png"), dpi=190, bbox_inches="tight")
    plt.close(fig)


def summary(circuit, comp, name: str, title: str) -> dict:
    rows = []
    for r in comp.nodes:
        rows.append(
            {
                "name": r.name,
                "tag": r.tag.name,
                "vmax_req": None if not np.isfinite(r.vmax_req) else round(float(r.vmax_req), 2),
                "max_u": round(float(r.max_u), 3),
                "max_atc": None if not np.isfinite(r.max_atc) else round(float(r.max_atc), 2),
                "status": r.status,
            }
        )
    data = {
        "name": name,
        "title": title,
        "n_signals": len(circuit),
        "feasible": comp.feasible,
        "pool_load": round(float(comp.pool_load), 4) if np.isfinite(comp.pool_load) else None,
        "strategy": comp.strategy,
        "nodes": rows,
    }
    save_timeline(circuit, comp, name, title)
    save_network(circuit, comp, name, title)
    return data


def main() -> None:
    examples = [
        ("iffl", "Incoherent feed-forward: A activates B and C; B represses C", incoherent_feedforward()),
        ("cascade", "Three-stage activation cascade", cascade()),
        ("timed", "Temporal conditions: B is gated 20–80 min; C starts after 90 min", timed_logic()),
        ("additive6", "Additive six-node chain built with Python `+`", additive_chain(6)),
        ("parallel", "Parallel branches recombine into D", parallel_branches()),
    ]
    out = []
    for name, title, circuit in examples:
        comp = circuit.compile()
        out.append(summary(circuit, comp, name, title))
        print(f"{name}: feasible={comp.feasible} pool_load={comp.pool_load:.3f} strategy={comp.strategy}")
        for r in comp.nodes:
            print(f"  {r.name:>3} {r.tag.name:<14} Vmax_req={r.vmax_req:8.1f} max_u={r.max_u:.2f} {r.status}")
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(out, f, indent=2)
    print("wrote", OUT)


if __name__ == "__main__":
    main()

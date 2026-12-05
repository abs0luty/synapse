"""Animate the tag-strength sweep for a medium and a fast pulse."""

import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation, FFMpegWriter, PillowWriter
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
AMBER = "#a9761f"

T = m.T
P_MED, DP_MED = m.pulse(T, 20, 80, 0.5, m.PSS)
P_FAST, DP_FAST = m.pulse(T, 20, 60, 2.0, m.PSS)
VREQ_MED = m.vmax_required(P_MED, DP_MED, "intermediate")
VREQ_FAST = m.vmax_required(P_FAST, DP_FAST, "intermediate")

VMIN, VMAX = 0.0, 320.0
GRID = np.linspace(VMIN, VMAX, 81)
KM = 80.0
B = m.Params().B
DELTA = m.Params().delta
KPROD = m.Params().k_prod
UMAX = m.Params().u_max
UBAS = m.Params().u_basal


def simulate(P, dP, Vmax):
    v = Vmax * P / (KM + P + B)
    u = (dP + DELTA * P + v) / KPROD
    u_clip = np.clip(u, UBAS, UMAX)

    def rhs(tt, y):
        uu = np.interp(tt, T, u_clip)
        return [KPROD * uu - DELTA * y[0] - Vmax * y[0] / (KM + y[0] + B)]

    sol = solve_ivp(rhs, [0, 200], [P[0]], t_eval=T, max_step=0.1, rtol=1e-8, atol=1e-10)
    return sol.y[0], u


def status(P, dP, Vmax):
    v = Vmax * P / (KM + P + B)
    u = (dP + DELTA * P + v) / KPROD
    vreq = m.vmax_required(P, dP, "intermediate")
    if Vmax < vreq:
        return "tag-limited", GRAY
    if u.max() > UMAX:
        return "promoter-limited", AMBER
    return "feasible", GREEN


MED_CURVES = [simulate(P_MED, DP_MED, vm) for vm in GRID]
FAST_CURVES = [simulate(P_FAST, DP_FAST, vm) for vm in GRID]

fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharey=True)
for ax, title in zip(axes, ["Medium pulse", "Fast pulse"]):
    ax.set_title(title)
    ax.set_xlabel("time, min")
    ax.set_xlim(0, 200)
    ax.set_ylim(-3, 105)
axes[0].set_ylabel("protein, a.u.")

line_med, = axes[0].plot([], [], color=NAVY, lw=2)
line_fast, = axes[1].plot([], [], color=NAVY, lw=2)
axes[0].plot(T, P_MED, color="black", ls="--", lw=1.5, label="target")
axes[1].plot(T, P_FAST, color="black", ls="--", lw=1.5, label="target")
axes[0].legend(frameon=False, fontsize=8)
axes[1].legend(frameon=False, fontsize=8)

sup = fig.suptitle("", fontsize=12)
fig.tight_layout()


def update(i):
    vm = GRID[i]
    y_med, u_med = MED_CURVES[i]
    y_fast, u_fast = FAST_CURVES[i]
    line_med.set_data(T, y_med)
    line_fast.set_data(T, y_fast)
    s_med, c_med = status(P_MED, DP_MED, vm)
    s_fast, c_fast = status(P_FAST, DP_FAST, vm)
    line_med.set_color(c_med)
    line_fast.set_color(c_fast)
    sup.set_text(f"tag Vmax = {vm:5.1f}   |   medium: {s_med}   |   fast: {s_fast}")
    return line_med, line_fast, sup


anim = FuncAnimation(fig, update, frames=len(GRID), interval=80, blit=False)

gif = os.path.join(OUT, "tag_sweep.gif")
anim.save(gif, writer=PillowWriter(fps=12), dpi=120)
print("saved", gif)

try:
    mp4 = os.path.join(OUT, "tag_sweep.mp4")
    anim.save(mp4, writer=FFMpegWriter(fps=12), dpi=150)
    print("saved", mp4)
except Exception as e:
    print("mp4 skipped:", e)

plt.close(fig)

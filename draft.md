# Parts 3 and 4 — A two-sided design window for a transcription + degradation waveform circuit

*Working draft. The final document opens with Parts 1 and 2; all new text is marked in navy blue.*

## Part 3. Questions and hypothesis

### Three questions

1. Which target activity waveforms can a circuit with transcriptional control and ClpXP/ssrA degradation reproduce?
2. Does the ssrA tag set a hard limit on the rate at which the output can fall?
3. Is there a trade-off between the fastest reproducible fall and the input needed to hold the ON state?

I selected question 3.

### Hypothesis

The ssrA tag does not have a single "best" strength. A tag is feasible only if it is strong enough to drive the target's fall and weak enough that holding the ON state stays within the promoter's maximum. These constraints make feasible tag strengths a window; fast targets can close it, a higher promoter maximum can reopen it.

### Why this hypothesis

Part 2 showed why a second layer is needed: repression stops synthesis but leaves existing protein. ssrA/ClpXP removes it. The next question is which activity profiles the two layers can draw together, not just how fast they switch off.

The answer follows from the kinetics. If the target is `P*(t)`, the transcription input required to follow it is

```
u*(t) = (dP*/dt + delta · P* + v(P*)) / k_prod
v(P) = Vmax · P / (Km + P + B)
```

Here `v(P)` is ClpXP degradation and `B` is other tagged substrate competing for ClpX. A negative `u*` means the target falls faster than the tag can remove protein; a `u*` above the promoter maximum means the ON state is unaffordable. The second constraint links tag and promoter, so the hypothesis is two-sided rather than a restatement of "a stronger tag degrades faster."

The transcriptional layer is a TetR-repressed, aTc-induced promoter; its Hill response maps `u*` to `aTc*`, and the screen requires `aTc* ≤ aTc_max`. Optogenetic MPC (Lugagne et al., 2024), degradation valves (Sarkar et al., 2026), and optogenetic degradation (Chen et al., 2026) exist, but none gives a feasibility rule for a degradation-limited circuit.

The ssrA tag sets the degradation rate (Jadhav et al., 2025); bacterial degrons set lifetime independently of transcription (Jadhav et al., 2022). The hypothesis turns that into a window: `Vmax` sets the fall, while the same tag raises the ON cost.

## Part 4. Experimental design

### Method

The test is the two-sided window: weak tags should fail the fall, strong tags should fail the ON budget, only intermediate tags should pass both; a fast target should close the window, a higher promoter maximum should reopen it. A deterministic ODE model with an inverse problem is used. ClpXP degradation uses Michaelis–Menten kinetics; the required input comes from inverting the ODE, using the equations in Part 3. The model is Python (`numpy`, `scipy`). Feasible only if `Vmax_tag ≥ Vmax_req`, `u*(t) ≤ u_max`, and `aTc*(t) ≤ aTc_max` for all `t`.

### Samples

- Nine targets: step, slow pulse, medium pulse, fast pulse, very fast pulse, sine, ramp, therapeutic pulse, two-phase pulse.
- Five tags: no tag (`Vmax = 0`, `Km = 100`), `AANDENYALAA` (`100`, `100`), intermediate (`150`, `80`), `LAA-LAA` (`200`, `60`), strong (`300`, `60`). Tags differ in both `kcat` and `Km`, as real degrons do.
- Parameters: `k_prod = 100`, `delta = 0.01`, `B = 50`, `u_max = 1.0`, `K_a = 50`, `n = 2`, `aTc_max = 200`, peak `P* = 80`.

### Controls

- **Negative — no tag (`Vmax = 0`).** Only targets without a significant fall should pass.
- **Positive — `AANDENYALAA`.** A weak active tag should make slow and medium pulses feasible.
- **Pincer — strong tag (`Vmax = 300`).** It should pass the fall but fail the ON budget on most targets.
- **Input-cap — `u_max = 1.5`.** The fast pulse should become feasible with the strong tag.
- **Parameter — vary `Km` and `B`.** The window should shift but remain two-sided.

### Mini experiment

1. Define the nine targets on a 0–200 min grid with analytic derivatives.
2. For each target and tag, compute `Vmax_req`, `u*(t)`, and `aTc*(t)`; mark feasibility only if all three conditions hold and record which one fails.
3. Simulate with `u` clipped to `[u_basal, u_max]` and compare with the target.
4. Repeat at `u_max = 1.5` and across `Km` and `B` ranges.

### Results

| Target | no tag | AANDENYALAA | intermediate | LAA-LAA | strong |
|---|---|---|---|---|---|
| step | yes | yes | yes | yes | no (promoter) |
| slow pulse | no (tag) | yes | yes | yes | no (promoter) |
| medium pulse | no (tag) | yes | yes | yes | no (promoter) |
| fast pulse | no (tag) | no (tag) | no (tag) | no (tag + promoter) | no (promoter) |
| very fast pulse | no (tag) | no (tag + promoter) | no (tag + promoter) | no (tag + promoter) | no (tag + promoter) |
| sine | no (tag) | no (tag) | no (tag) | no (tag) | no (tag + promoter) |
| ramp | yes | yes | yes | yes | no (promoter) |
| therapeutic pulse | no (tag) | yes | yes | yes | no (promoter) |
| two-phase pulse | no (tag) | yes | yes | yes | no (promoter) |

Without a tag, only step and ramp pass (2/9); `AANDENYALAA`, intermediate, and `LAA-LAA` pass 6/9; strong passes 0/9. The fast pulse needs `Vmax` 298.5 (no tag/`AANDENYALAA`) or 218.9 (`LAA-LAA`/strong); `LAA-LAA` also needs `u* = 1.016`, strong 1.366, so none passes. At `u_max = 1.5`, strong becomes feasible, so the failure is a promoter limit. Medium passes with `AANDENYALAA` (73.5, 0.370) and `LAA-LAA` (53.9, 0.850); strong needs 1.271 and fails. Holding `P* = 80` costs 0.008, 0.356, 0.850, and 1.271 with no tag, `AANDENYALAA`, `LAA-LAA`, and strong. Very fast (438.9–598.5) and sine (2198.9–2998.5) are degradation-limited.

### Interpretation

The results support the hypothesis: the feasible set is a window, not a monotone "stronger is better" trend. The design rule is: choose a tag with `Vmax_tag ≥ Vmax_req`, then check that `u_hold ≤ u_max`; if none fits, use a stronger promoter, a slower target, a second degradation route, or split the signal. The browser compiler (`webapp/`) implements the rule.

### Limitations

- Parameters are illustrative, not calibrated; the model is deterministic and omits noise, bursting, and cell-to-cell variability.
- The promoter is driven by an arbitrary `aTc(t)`; TetR dynamics, inducer transport, SspB delivery, and ClpX queueing are omitted, and the shared pool is a constant `B`.
- Targets are smooth; sharp corners require arbitrarily large inputs and were excluded.
- This is a computational prediction, not a wet-lab measurement.

## References

Chen, Y., Wang, S., Xie, L., Zhang, L., Zhu, M., & Xu, Y. (2026). Design principles for optogenetic-based targeted protein degradation. *Synthetic and Systems Biotechnology, 12*, 255–264. https://doi.org/10.1016/j.synbio.2025.12.006

Jadhav, P., Chen, Y., Butzin, N., Buceta, J., & Urchueguía, A. (2022). Bacterial degrons in synthetic circuits. *Open Biology, 12*, 220180. https://doi.org/10.1098/rsob.220180

Jadhav, P., Roy, S., Butzin, X. Y., & Butzin, N. C. (2025). Engineering a new SsrA-based degradation tag (LAA-LAA) and a bacterial synthetic oscillator. *ACS Synthetic Biology, 14*(4), 1062–1071. https://doi.org/10.1021/acssynbio.4c00612

Lugagne, J.-B., Blassick, C. M., & Dunlop, M. J. (2024). Deep model predictive control of gene expression in thousands of single cells. *Nature Communications, 15*, 2148. https://doi.org/10.1038/s41467-024-46361-1

Sarkar, P., Li, S., Yano, U., Chen, J., & Lynch, M. (2026). Improved biosynthesis of ethylene glycol from xylose in engineered *E. coli* utilizing two-stage dynamic control. *Biotechnology Journal, 21*, e70329. https://doi.org/10.1002/biot.70329

## AI statement

Claude (Anthropic) contributed literature search, model formulation, the Python implementation, the parameter screen, the browser compiler, and language editing. The student contributed the biological question, the choice of hypothesis, the controls, the interpretation, and the limitations.

## Supplementary change log

The previous draft applied ClpXP/ssrA to a plant-drought circuit and tested tag strength and linker length. The plant application was dropped; the project now studies the two-layer control system itself.

The new question is which activity waveforms a transcription + degradation circuit can reproduce. The answer is a two-sided rule: rises are promoter-limited, falls are degradation-limited, and the same tag affects both. Parts 1 and 2 remain the introduction; TetR/aTc and enzyme kinetics are new. The plant application is only the context for the pivot.

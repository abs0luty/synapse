# SYNAPSE

**Synthetic Yield Network for Analog Programming and Sequence Engineering**

**Author:** Adi Salimgereyev

![SYNAPSE workbench](chronotherapy_plasmid_ui.png)

SYNAPSE is a browser-based genetic circuit workbench for Boolean logic, continuous analog computation, and clock-driven temporal programs. A circuit is written in ordinary Python. The workbench compiles it, simulates it, assembles a representative DNA construct, and renders the result as a gate or operation graph, a response surface, a time-domain trace, and an interactive sequence map.

**Live workbench:** https://abs0luty.github.io/synapse/

**Technical report:** [SYNAPSE_TECHNICAL_REPORT.pdf](https://abs0luty.github.io/synapse/SYNAPSE_TECHNICAL_REPORT.pdf)

## Vision: a repressor-rich future

The long-term vision is a genetic-circuit design space with hundreds to thousands of orthogonal repressors, not the handful of characterized parts used today. The TetR family shows the scale: genomic mining of 73 TetR homologs yielded 16 orthogonal repressor:promoter pairs with minimal cross-talk in *E. coli* — including TetR, PhlF, SrpR, AmtR, and QacR — and the authors estimated a ceiling of roughly 130 helix-turn-helix repressors ([Stanton et al., 2014](https://doi.org/10.1038/nchembio.1411)). The characterized set is distributed as the [iGEM TetR Orthologs Collection](https://parts.igem.org/Part:BBa_J428017).

- **Natural orthologs.** The 16-pair set is a validated starting library; more genomes can add members, but each new pair needs its operator and cross-reactivity measured.
- **Engineered specificity.** DNA-binding-domain and operator variants can extend the set; every variant must be screened against the existing library, so a computational prediction is not yet an orthogonal part.
- **RNA regulators.** Toehold switches reached 26 validated orthogonal switches from an in silico library of 144 ([Green et al., 2014](https://doi.org/10.1016/j.cell.2014.10.002)); STARs add small RNA activators ([Chappell et al., 2015](https://doi.org/10.1038/nchembio.1750)).
- **CRISPRi.** dCas9 with guide RNAs could in principle address thousands of targets ([Qi et al., 2013](https://doi.org/10.1016/j.cell.2013.02.022)), but the shared dCas9 pool limits multiplexing: 30 orthogonal sgRNA gates were characterized, and dynamic range fell below 10-fold after about 15 sgRNAs in one cell ([Zhang & Voigt, 2018](https://doi.org/10.1093/nar/gky884)).

The bottleneck is measurement, not sequence space. SYNAPSE is the layer that turns a characterized library into circuits; the current build is deliberately small. The vision is a future library of hundreds to thousands of orthogonal repressors, with orthogonality, burden, and resource models growing alongside it.

---

## What it does

- **Boolean logic.** Search for a NOR/NOT network that matches a truth table, simulate it as a gene network, and assemble the gates into DNA.
- **Analog computation.** Compose continuous operations — weighted addition, subtraction, multiplication, division, ratio, gain, Hill threshold, band-pass, logarithm, power law, and exponential — and inspect response curves and two-input surfaces.
- **Temporal / clock logic.** Drive phase windows, level thresholds and absolute-time conditions from sine, pulse, sampled (`trace_clock`), simulated repressilator (`repressilator_clock`), or divided counter (`divide_clock`) clocks, compose them with AND/OR/NOT, and visualize the resulting schedule and reporter waveform. The weekday chronotherapy example uses level thresholds (`above`) with a Cello gate K, not phase windows.
- **State and memory.** Build feedback networks with pulse inputs, simulate set/reset trajectories, and inspect whether a state is retained after the input is removed.
- **Six chassis.** Plan a construct against *E. coli* K-12, *B. subtilis* 168, *P. putida* KT2440, *C. glutamicum* ATCC 13032, *V. natriegens* ATCC 14048, or *L. lactis* MG1363.
- **Build parameters.** Choose promoter strength, RBS strength, terminator, and backbone copy number; the assembler reflects those choices in the construct.
- **Construct inspection.** Use SeqViz linear and circular views; click any annotation to open its details in place; copy the full construct as FASTA.
- **Part library.** Inspect typed promoters, RBSs, terminators, reporters, sensors, gates, clock modules and degradation tags with sequence, host, medium, temperature, K/n and a registry/design/representative status.

The site opens with a short animated main page on the biology (sensors, repression gates, clock phase checks, promoter thresholds, and compilation), then hands off to a single workbench with one tab switcher: **Program**, then the compiled artifact’s sections (**Design**, **Simulation** for Boolean, and **Construct**), plus a standalone **Library** tab. In a temporal design, the compiled circuit graph shows the repressilator proteins, every counter bit input/state, decode, reset and carry node, the conditions, and the reporter; analog input values and state inputs are editable directly in the graph.

The shipped examples are deliberately few and complex: a bistable toggle memory, a 4-bit + 4-bit ripple-carry binary adder with one reporter per result bit, a weekly chronotherapy program driven by an untagged repressilator (day/week counters, promoter-level thresholds, a weekend veto, and an external enable signal), a biocontainment deadman switch (two degron-tuned repressilators → coincidence beat → three-stage recombinase counter → MazF kill output), and a three-input metabolite safety window (band-pass + cofactor threshold + toxin veto). State and adder inputs are editable directly on the computation graph; changes re-simulate immediately.

---

## Quick start

```bash
cd webapp
npm install
npm run dev
```

Open `http://localhost:5174`. Python runs locally in WebAssembly through Pyodide; the first load downloads the Pyodide runtime from jsDelivr.

For a production build:

```bash
cd webapp
npm run build
```

### GitHub Pages

The repository includes `.github/workflows/deploy.yml`. On every push to `main`, GitHub Actions builds `webapp/` and publishes `webapp/dist` to GitHub Pages.

- Site: `https://abs0luty.github.io/synapse/`
- Vite production base: `/synapse/`
- In repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

The technical report PDF is copied into `webapp/public/`, so it is served at `/synapse/SYNAPSE_TECHNICAL_REPORT.pdf`.

---

## Python API

All snippets below assume:

```python
ORGANISM = "E. coli K-12"
```

### Boolean

```python
from synapse import Designer

d = Designer(organism=ORGANISM, seed=11)
result = d.search(
    inputs=["A", "B", "C", "D"],
    truth_table=[int(a and (b or (c and d)))
                 for a, b, c, d in __import__("itertools").product([0, 1], repeat=4)],
    max_gates=12,
    trials=12000,
)
print(result.summary())
```

### Analog

```python
from synapse import AnalogDesign, input, add, gain, hill

A = input("A", 0, 100)
B = input("B", 0, 100)
Y = hill(add(gain(A, 1.2), gain(B, 0.8)), K=50, n=3)
result = AnalogDesign(Y, organism=ORGANISM).compile()
print(result.summary())
```

### Temporal / clock

```python
from synapse import TemporalDesign, clock, during, between, and_, not_, when

circadian = clock("circadian", period=24, phase=0.0)
veto = clock("veto", period=24, phase=0.5)
Y = when(
    and_(
        and_(during(circadian, 0.2, 0.45), between(24, 72)),
        not_(during(veto, 0.2, 0.45)),
    ),
    name="Y",
)
result = TemporalDesign(Y, duration=96, unit="h", organism=ORGANISM).compile()
print(result.summary())
```

The UI supplies `ORGANISM` and `PARAMS` as globals.

`above(clock, level)` is the level-threshold alternative to `during`: it compares the normalized clock value (0–1) with a promoter threshold such as a Cello gate \(K\). The weekday chronotherapy example uses `above(clock, 0.1)`, not a phase window.


### State and memory

```python
from synapse import StateDesign, StateNetwork

net = StateNetwork()
S = net.input("S", pulses=[(20, 40)])
R = net.input("R", pulses=[(100, 120)])
A = net.node("A", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=0.0, activation="or")
B = net.node("B", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=80.0, activation="or")
net.activate(S, A); net.activate(A, A); net.repress(B, A); net.repress(S, B)
net.activate(R, B); net.activate(B, B); net.repress(A, B); net.repress(R, A)
result = StateDesign(net, output=A, duration=260, organism=ORGANISM).compile()
print(result.summary())
```

### Build parameters

`PARAMS` is a dictionary with five keys:

| Key | Values |
|---|---|
| `promoter` | `"native"`, `"strong"`, `"weak"` |
| `rbs` | `"host"`, `"strong"`, `"weak"` |
| `terminator` | `"B0015"`, `"rrnB"`, `"td"` |
| `backbone` | `"host"`, `"high-copy"`, `"low-copy"` |
| `reporter` | `"sfGFP"`, `"mCherry"`, `"mScarlet"`, `"mTurquoise2"`, `"NanoLuc"` |

Pass it to `Designer(..., parts=PARAMS)`, `AnalogDesign(..., parts=PARAMS)`, or `TemporalDesign(..., parts=PARAMS)`.

---

## Chassis profiles

| Chassis | Gram | GC (%) | Doubling (min) | Temperature (°C) | Origin | Compatible TFs |
|---|---|---:|---:|---:|---|---:|
| *E. coli* K-12 | negative | 50.8 | 20 | 37 | pBR322 / p15A | 27 |
| *B. subtilis* 168 | positive | 43.5 | 30 | 37 | pUB110 / pE194 | 9 |
| *P. putida* KT2440 | negative | 61.6 | 30 | 30 | pBBR1 / RSF1010 | 14 |
| *C. glutamicum* ATCC 13032 | positive | 53.8 | 60 | 30 | pBL1 / pCG1 | 8 |
| *V. natriegens* ATCC 14048 | negative | 45.9 | 20 | 37 | pMB1 / p15A | 12 |
| *L. lactis* MG1363 | positive | 35.4 | 40 | 30 | pWV01 / pSH71 | 6 |

GC values are genome-level values. Doubling times are typical laboratory planning values; medium, temperature, and strain history shift them. The TF subsets are conservative planning constraints, not measured part-performance claims.

---

## Model summary

### Boolean

A Boolean target is a truth table. The compiler searches NOR/NOT networks and scores them by matched states and gate count. The simulation uses a repressor-promoter model:

$$
u(a,b)=\frac{1}{1+(a/K)^n+(b/K)^n},\qquad
\frac{dP}{dt}=k_{\mathrm{prod}}u-\delta P.
$$

The reported Boolean state is the output protein level thresholded at 0.5. The gate model captures threshold and rise time; it does not capture promoter architecture or resource competition.

### Analog

Analog designs are feed-forward graphs of steady-state transfer functions. Examples:

- addition: $y=V_{\max}\tanh(\sum w_i x_i/V_{\max})$;
- multiplication: $y=V_{\max}\tanh(ab/V_{\max}^2)$;
- division: $y=V_{\max}\frac{a}{K+a}\frac{K}{K+b}$;
- Hill: $y=V_{\max}\frac{a^n}{K^n+a^n}$;
- band-pass: the product of a high-pass and a low-pass stage, representing an incoherent feed-forward loop.

The workbench reports arithmetic fit ($R^2$ where an ideal exists), dynamic range, monotonicity, saturation, maximum slope, and output range.

### Temporal

Clocks are sine or pulse waveforms:

$$
c(t)=\frac{A}{2}\left[1+\sin\left(2\pi\left(\frac{t}{P}+\phi_0\right)\right)\right],
\qquad
\phi(t)=\left(\frac{t}{P}+\phi_0\right)\bmod 1.
$$

Conditions are phase windows ($s\le\phi(t)<e$), absolute-time windows, or Boolean combinations of those. The reporter follows

$$
\frac{dP}{dt}=\frac{L\,C(t)-P}{\tau}.
$$

The clocks are prescribed inputs, not modeled oscillators. The temporal layer therefore predicts the schedule, not whether a real clock will hold period and phase.

### State

State nodes may regulate each other in cycles. The state equation is

$$
\frac{dP_i}{dt}=b_i+g_i\,A_i(t)\,R_i(t)-\delta_i P_i,
$$

with Hill activation, multiplicative repression, and a hard ceiling $V_{\max}$. Activators can be combined in AND mode (coincidence) or OR mode (either input or self-activation). The shipped toggle uses OR-mode autoregulation plus mutual repression, set/reset pulses, and a retained state after the pulse ends.

### DNA

Every design assembles into backbone, sensors, gates/operations, and reporter. Each unit is a promoter, RBS, coding sequence, and terminator. The reporter is explicit in the build parameters, the part name, and the construct summary: sfGFP (green), mCherry or mScarlet (red), mTurquoise2 (cyan), or NanoLuc (luciferase). Backbones and core CDSs use real sequences (pUC19/pBR322; UniProt/FPbase proteins codon-optimized for E. coli). Boolean and adder gates are assembled from real Cello Eco1C1G1T1 NOR gate cassettes; a repressilator clock uses real P_lac/P_tet/P_R promoters and real TetR/cI/LacI CDSs. Phase and level condition cassettes also use Cello gate parts, but the mapping from abstract conditions to Cello gate inputs is a design assumption and is not validated. A clock-specific inverter library (`P_lac → AmtR`, `P_tet → BM3R1`, `P_R → SrpR`) and 11 real recombinase counter stages (Bxb1, PhiC31, TG1, R4, TP901-1, A118, Wβ, SPβ, MR11, phiBT1 and phiRV1, each `attB` + integrase CDS + `attP`) are included. The TP901-1 attB/attP come from the *L. lactis* MG1363 chromosome (NC_009004.1) and the TP901-1 genome (NC_002747.1); the additional att sites follow the orthogonal set in Yang et al. (2014) and US20220145293A1. Each simultaneous counter is allocated a disjoint slice of the library. The chronotherapy day/week registers use modeled modulo decode/reset, not a validated 12/84 cascade, and the state-output proteins are reused across registers. A real MazF toxin CDS (UniProt P0AE70, codon-optimized) can be appended for kill-switch designs; the MazE antitoxin is not included. The construct view uses SeqViz and supports Copy FASTA.

---

## Repository map

```
waveform_project/
  webapp/
    src/                 React workbench
      App.jsx            application state and worker lifecycle
      components/        Program editor, workspace tabs, plots, construct view
      lib/               Examples, chassis profiles, formatting, part colors
      styles.css         Workbench design system
    public/
      synapse.py         Python compiler, simulators, DNA assembler
      worker.js          Pyodide Web Worker
    index.html
    package.json
  circuit_lib/           Earlier standalone temporal model and examples
  results_model/         Earlier model figures and summary.json
  SYNAPSE_TECHNICAL_REPORT.pdf
```

The React application supersedes the earlier static `app.js` page. The Python core remains a plain module and can be imported and tested without the browser.

---

## Verification

```bash
python3 -c "import sys; sys.path.insert(0, 'webapp/public'); import synapse; print(len(synapse.TF_NAMES))"
cd webapp && npm run build
```

The example programs are deterministic. Boolean searches use fixed seeds; DNA generation is seeded by part name. The workbench has no stochastic simulation.

---

## Technical report

The full physical and computational model is in **`SYNAPSE_TECHNICAL_REPORT.pdf`**. It covers the Boolean gate model, every analog transfer function, band-pass and clock dynamics, DNA assembly, chassis assumptions, numerical methods, verification results, limitations, and references.

---

## Limitations

1. The model is not calibrated to a strain.
2. It is deterministic and well-mixed; no cell-to-cell variability or phase noise.
3. It does not model resource competition, growth burden, or feedback.
4. Clocks are prescribed waveforms, not self-sustaining oscillators. The chronotherapy counter register is assembled from real parts, but its count dynamics are a schedule model, not a molecular recombination simulation. Its level thresholds compare the normalized clock trace to a Cello gate K; the clock-to-RPU normalization is a calibration assumption.
5. State is continuous and deterministic; no stochastic switching, plasmid loss, cell division, or recombinase DNA state.
6. Analog operations are transfer-function approximations, not exact arithmetic.
7. DNA uses real backbone and core CDS sequences, but gate/clock cassettes come from a small repressor pool and are not a synthesis-ready orthogonal library.
8. The Boolean search samples a finite space; a failed search is not a proof of impossibility.
9. No SBOL or GenBank export.
10. No experimental validation.
11. Promoter K/n and expression strengths are design parameters; the compiler does not infer them from DNA or design a promoter for a target K. A real build would select characterized parts or tune them in the lab.

---

## Research basis

- **Boolean design automation:** Nielsen et al. (2016), *Science* 352:aac7341; Galdzicki et al. (2014), *Nature Biotechnology* 32:545–550; Bilitchenko et al. (2011), *PLoS ONE* 6:e18882; Wilson et al. (2016), *ACS Synthetic Biology* 5:471–478.
- **Analog computation:** Daniel et al. (2013), *Nature* 497:619–623; Rubens et al. (2016), *Nature Communications* 7:11658; Bashor et al. (2019), *Science* 364:593–597; Basu et al. (2005), *Nature* 434:1130–1134.
- **Temporal logic and clocks:** Hsiao et al. (2011), *PNAS* 108:E784–E793; Roquet et al. (2016), *Science* 353:aad8559; Potvin-Trottier et al. (2016), *Nature* 538:514–517.
- **State and memory:** Gardner et al. (2000), *Nature* 403:339–342; Ajo-Franklin et al. (2007), *Genes & Development* 21:2271–2276.
- **Chassis genomes:** Blattner et al. (1997); Kunst et al. (1997); Nelson et al. (2002); Ikeda & Nakagawa (2003); Maida et al. (2013); Wegmann et al. (2007).

Full citations are in the technical report.

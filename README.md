# SYNAPSE

**Synthetic Yield Network for Analog Programming and Sequence Engineering**

![SYNAPSE workbench](assets/chronotherapy_plasmid_ui.png)

SYNAPSE is a browser-based genetic circuit workbench for Boolean logic, continuous analog computation, and clock-driven temporal programs. A circuit is written in ordinary Python. The workbench compiles it, simulates it, assembles a representative DNA construct, and renders the result as a gate or operation graph, a response surface, a time-domain trace, and an interactive sequence map.

**Live workbench:** https://abs0luty.github.io/synapse/

**Technical report:** [SYNAPSE_TECHNICAL_REPORT.pdf](https://abs0luty.github.io/synapse/SYNAPSE_TECHNICAL_REPORT.pdf)

## What it does

- **Boolean logic.** Search for a NOR/NOT network that matches a truth table, simulate it as a gene network, and assemble the gates into DNA.
- **Analog computation.** Compose continuous operations — weighted addition, subtraction, multiplication, division, ratio, gain, Hill threshold, band-pass, logarithm, power law, and exponential — and inspect response curves and two-input surfaces.
- **Temporal / clock logic.** Drive phase windows, level thresholds and absolute-time conditions from sine, pulse, sampled (`trace_clock`), library repressilator clocks (`CLOCK_LIBRARY`) with degradation tags (`tag_clock`), or divided counter (`divide_clock`) clocks, compose them with AND/OR/NOT, and visualize the resulting schedule and reporter waveform. The weekday chronotherapy example uses level thresholds (`above`) with a Cello gate K, not phase windows.
- **State and memory.** Build feedback networks with pulse inputs, simulate set/reset trajectories, and inspect whether a state is retained after the input is removed.
- **Six chassis.** Plan a construct against *E. coli* K-12, *B. subtilis* 168, *P. putida* KT2440, *C. glutamicum* ATCC 13032, *V. natriegens* ATCC 14048, or *L. lactis* MG1363.
- **Build parameters.** Set promoter strength, RBS strength, terminator, backbone copy number and reporter in Python with `Build(...)`; the assembler reflects those choices in the construct.
- **Construct inspection.** Use SeqViz linear and circular views; click any annotation to open its details in place; copy the full construct as FASTA.
- **Part library.** Inspect typed promoters, RBSs, terminators, reporters, sensors, gates, clock modules, degradation tags, integrases, attB/attP/attL/attR sites and excisionases with sequence, host, medium, temperature, K/n and a registry/design/representative status.

The site opens with a short animated main page on the biology (sensors, repression gates, clock phase checks, promoter thresholds, and compilation), then hands off to a split workbench: the Python program stays on the left and can be resized by dragging the divider, while the compiled artifact’s sections (**Design**, **Simulation** for Boolean, and **Construct**) and the standalone **Library** open on the right. In a temporal design, the compiled circuit graph shows the repressilator proteins, every counter bit input/state, decode, reset and carry node, the conditions, and the reporter; analog input values and state inputs are editable directly in the graph.

The shipped examples are deliberately few and complex: a bistable toggle memory, a 4-bit + 4-bit ripple-carry binary adder with one reporter per result bit, a weekly chronotherapy program driven by a tagged repressilator (day/week counters, promoter-level thresholds, a weekend veto, and an IPTG enable input), a biocontainment deadman switch (two degron-tuned repressilators → coincidence beat → three-stage recombinase counter → MazF kill output). State and adder inputs are editable directly on the computation graph; changes re-simulate immediately.

---

## Vision: a repressor-rich future

The long-term vision is a genetic-circuit design space with hundreds to thousands of orthogonal repressors, not the handful of characterized parts used today. The TetR family shows the scale: genomic mining of 73 TetR homologs yielded 16 orthogonal repressor:promoter pairs with minimal cross-talk in *E. coli* — including TetR, PhlF, SrpR, AmtR, and QacR — and the authors estimated a ceiling of roughly 130 helix-turn-helix repressors ([Stanton et al., 2014](https://doi.org/10.1038/nchembio.1411)). The characterized set is distributed as the [iGEM TetR Orthologs Collection](https://parts.igem.org/Part:BBa_J428017).

- **Natural orthologs.** The 16-pair set is a validated starting library; more genomes can add members, but each new pair needs its operator and cross-reactivity measured.
- **Engineered specificity.** DNA-binding-domain and operator variants can extend the set; every variant must be screened against the existing library, so a computational prediction is not yet an orthogonal part.
- **RNA regulators.** Toehold switches reached 26 validated orthogonal switches from an in silico library of 144 ([Green et al., 2014](https://doi.org/10.1016/j.cell.2014.10.002)); STARs add small RNA activators ([Chappell et al., 2015](https://doi.org/10.1038/nchembio.1750)).
- **CRISPRi.** dCas9 with guide RNAs could in principle address thousands of targets ([Qi et al., 2013](https://doi.org/10.1016/j.cell.2013.02.022)), but the shared dCas9 pool limits multiplexing: 30 orthogonal sgRNA gates were characterized, and dynamic range fell below 10-fold after about 15 sgRNAs in one cell ([Zhang & Voigt, 2018](https://doi.org/10.1093/nar/gky884)).

The bottleneck is measurement, not sequence space. SYNAPSE is the layer that turns a characterized library into circuits; the current build is deliberately small. The vision is a future library of hundreds to thousands of orthogonal repressors, with orthogonality, burden, and resource models growing alongside it.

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

### Library layout

The Python library is the package in `synapse/` at the repository root. `npm run dev` and `npm run build` sync it into `webapp/public/synapse/`, where the Pyodide worker copies each module into its virtual filesystem before the program runs.

| Module | Contents |
| --- | --- |
| `data.py` | Chassis profiles, DNA parts, degrons and build defaults |
| `construct.py` | Gate, circuit and part model, `Build` parameters, and DNA assembly |
| `logic.py` | Boolean NOR/NOT search and the Designer |
| `analog.py` | Feed-forward analog operations and response surfaces |
| `clocks.py` | Periodic signals, counters and the repressilator |
| `temporal.py` | Conditions, waveform simulation and the temporal compiler |
| `state.py` | Feedback networks and toggle memory |
| `adder.py` | Ripple-carry binary adder |

### Boolean

```python
import itertools

from synapse import Designer

# 1. Target function: A AND (B OR (C AND D)).
truth = [
    int(a and (b or (c and d)))
    for a, b, c, d in itertools.product([0, 1], repeat=4)
]

# 2. Search up to 12 gates. The seed makes the run reproducible.
d = Designer(organism=ORGANISM, seed=11)
result = d.search(
    inputs=["A", "B", "C", "D"],
    truth_table=truth,
    max_gates=12,
    trials=12000,
)
print(result.summary())
print(result.dna)  # assembled plasmid DNA
```

### Analog

```python
from synapse import Design, Simulation, input, add, gain, hill, reporter

# 1. Two inputs in arbitrary units.
A = input("A", 0, 100)
B = input("B", 0, 100)

# 2. Weighted sum, then a cooperative Hill threshold.
Y = hill(add(gain(A, 1.2), gain(B, 0.8)), K=50, n=3)

# 3. Compile the graph and assemble the construct.
READOUT = reporter("Y", "sfGFP")
design = Design(Y, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
result = Simulation().run(design)
print(result.summary())
print(design.dna)  # assembled plasmid DNA
```

### Temporal / clock

```python
from synapse import Design, Simulation, clock, during, between, and_, not_, when, reporter

# 1. Two daily clocks: the main phase and a veto window.
circadian = clock("circadian", period=24, phase=0.0)
veto = clock("veto", period=24, phase=0.5)

# 2. High in the first half of the day, after day 1, unless vetoed.
Y = when(
    and_(
        and_(during(circadian, 0.2, 0.45), between(24, 72)),
        not_(during(veto, 0.2, 0.45)),
    ),
    name="Y",
)

# 3. Simulate 96 h and assemble the construct.
READOUT = reporter("Y", "sfGFP")
design = Design(Y, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
sim = Simulation(duration=96, unit="h")
result = sim.run(design)
print(result.summary())
print(design.dna)  # assembled plasmid DNA
```

`ORGANISM` and `PARAMS` are ordinary Python names. The shipped examples define them at the top of the program, so the chassis and build choices are part of the code that gets saved and shared.

`above(clock, level)` is the level-threshold alternative to `during`: it compares the normalized clock value (0–1) with a promoter threshold such as a Cello gate \(K\). The weekday chronotherapy example uses `above(clock, 0.1)`, not a phase window.


### State and memory

```python
from synapse import Design, Simulation, StateNetwork, reporter

# 1. Network and two external inputs.
net = StateNetwork()
S = net.input("S", pulses=[(20, 40)])
R = net.input("R", pulses=[(100, 120)])

# 2. Two repressors with a basal leak and cooperative repression.
A = net.node("A", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=0.0, activation="or")
B = net.node("B", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=80.0, activation="or")

# 3. Wire the loop: S sets A, R sets B, A and B repress each other.
net.activate(S, A)
net.activate(A, A)
net.repress(B, A)
net.repress(S, B)
net.activate(R, B)
net.activate(B, B)
net.repress(A, B)
net.repress(R, A)

# 4. Simulate and assemble.
READOUT = reporter("A", "sfGFP")
design = Design.state(net, A, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
result = Simulation(duration=260, dt=0.25, unit="min").run(design)
print(result.summary())
print(design.dna)  # assembled plasmid DNA
```

### Build parameters

`Build` is a frozen dataclass with four expression and vector fields:

| Field | Values |
|---|---|
| `promoter` | `"native"`, `"strong"`, `"weak"` |
| `rbs` | `"host"`, `"strong"`, `"weak"` |
| `terminator` | `"B0015"`, `"rrnB"`, `"td"` |
| `backbone` | `"host"`, `"high-copy"`, `"low-copy"` |

```python
from synapse import Build, Designer

ORGANISM = "E. coli K-12"
PARAMS = Build(promoter="strong", backbone="low-copy")
result = Designer(organism=ORGANISM, parts=PARAMS, seed=11).search(...)
```

Pass it to `Designer(..., parts=PARAMS)`, `Design(..., parts=PARAMS)`, or `Design.adder(..., parts=PARAMS)`. Omitting `parts` uses the defaults in `Build()`. Reporters are separate: declare them with `reporter(name, protein)` and pass them as `reporters=[...]`.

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

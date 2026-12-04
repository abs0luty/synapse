---
title: "SYNAPSE"
subtitle: "A compiler, simulator, and construct workbench for synthetic gene circuits"
author: "Adi Salimgereyev"
date: "GE1510 Final Project · 3 December 2026"
geometry: margin=1in
fontsize: 11pt
colorlinks: true
---

# Vision: a repressor-rich future

The long-term vision is a genetic-circuit design space with hundreds to thousands of orthogonal repressors, not the handful of characterized parts used today. The TetR family shows both the promise and the bottleneck. Stanton et al. mined 73 TetR homologs from prokaryotic genomes and found 16 repressor:promoter pairs that repress their cognate promoters with minimal cross-talk in *E. coli* (TetR, PhlF, SrpR, AmtR, QacR, and others); the same work estimated that roughly 130 helix-turn-helix repressors could coexist without crosstalk. That is a ceiling, not a validated library.

Three routes could extend the vocabulary:

- **Natural orthologs.** The 16-pair TetR set, distributed through the iGEM Registry, is a characterized starting library. Mining more genomes can add members, but each pair needs its operator and cross-reactivity measured.
- **Engineered specificity.** Mutating DNA-binding domains and their operators can create new pairs. The design space is large, but every variant must be screened against the existing set; a computational prediction is not an orthogonal part.
- **RNA and CRISPR regulators.** Toehold switches (26 validated orthogonal switches, selected from an in silico library of 144) and STARs add translational and transcriptional control. CRISPRi with dCas9 and guide RNAs could in principle address thousands of targets, but a shared dCas9 pool creates resource competition: Zhang and Voigt characterized 30 orthogonal sgRNA gates and found the dynamic range fell below 10-fold after about 15 sgRNAs in one cell.

The bottleneck is measurement, not sequence space. A compiler like SYNAPSE is the layer that turns a characterized library into circuits; the current build is deliberately small. The vision is a future library of hundreds to thousands of orthogonal repressors, with orthogonality, burden, and resource models growing alongside it.

# Abstract

SYNAPSE is a browser-based workbench for synthetic gene circuits. A user writes ordinary Python that specifies a Boolean truth table, a continuous analog transfer function, a clock-driven schedule, or a stateful feedback network. The workbench compiles the specification into a gene-regulatory network, simulates it, assembles a representative DNA construct, and renders the result as a graph, response curve, timeline, and sequence map. Python executes locally in WebAssembly through Pyodide; the interface is React.

The model is a design-rule calculator, not a calibrated strain model. It makes the regulatory architecture, operating range, and construction choices explicit before experimental work. This report gives the equations, the DNA assembly rules, the chassis assumptions, and the limits of the model.

# 1. Scope

The project has four goals:

1. **A general-purpose language.** Circuits are Python programs, not a custom DSL.
2. **More than binary logic.** Boolean, analog, temporal, and stateful designs are first-class.
3. **A tangible construct.** Every design produces a part list, a plasmid map, and a FASTA sequence.
4. **Honest abstraction.** The equations are phenomenological, and the report states what they do not predict.

SYNAPSE is not Cello, not SBOL, and not a sequence-validated DNA design tool. It does not predict a strain.

# 2. System architecture

| Layer | Implementation | Role |
|---|---|---|
| Core model | `webapp/public/synapse.py` | gate search, analog evaluation, temporal and state simulation, DNA assembly |
| Execution | `worker.js` + Pyodide 0.27.7 | runs user Python locally in a Web Worker |
| Interface | React 18 + Vite | editor, build controls, result tabs, plots, sequence map |
| Visualization | Recharts, SeqViz, custom SVG | response curves, timelines, gate graphs, phase wheels, plasmid maps |

A run sends the Python source, chassis, and build parameters to the worker. The worker loads `synapse.py`, sets `ORGANISM` and `PARAMS`, executes the program, and expects a variable named `result`. The result is serialized with `to_dict()` and returned to React.

# 3. Boolean layer

A Boolean design is a truth table over one to four inputs. The compiler searches a network of NOR and NOT gates that reproduces the table. NOR is functionally complete, so any Boolean function has a representation.

A gate is a threshold element. For inputs $a,b\in\{0,1\}$:

$$
\operatorname{NOR}(a,b)=(1-a)(1-b),\qquad
\operatorname{NOT}(a)=1-a.
$$

AND, OR, NAND, and XOR are compositions:

$$
a\land b=\operatorname{NOR}(\operatorname{NOT}a,\operatorname{NOT}b),\qquad
a\lor b=\operatorname{NOT}(\operatorname{NOR}(a,b)),
$$

$$
a\oplus b=(a\land\neg b)\lor(\neg a\land b).
$$

The search is bounded and deterministic. A failed search is not a proof of impossibility. The compiled graph is rendered as a layered network; selecting a gate shows its wiring and truth-table row.

# 4. Analog layer

Analog designs evaluate a feed-forward graph of continuous operations. A promoter is modeled by a Hill response

$$
f(x)=\frac{x^n}{K^n+x^n},
$$

where $K$ is the half-maximal input and $n$ is cooperativity. The layer supports weighted addition, subtraction, multiplication, division, ratio, gain, Hill threshold, band-pass, logarithm, power law, and exponential.

Weighted addition is

$$
y=\sum_i w_i x_i,
$$

followed by saturation. A band-pass response is the product of an activation and a repression arm:

$$
B(x)=\frac{x^n}{K_1^n+x^n}\cdot\frac{K_2^m}{K_2^m+x^m}.
$$

This is the transfer-function form of an incoherent feed-forward loop. Basu et al. used AHL, LuxR, and the AHL-degrading enzyme AiiA to build a spatial band detector (Basu et al., 2005).

The workbench reports output range, arithmetic fit ($R^2$ against the ideal curve), dynamic range, and the operation count. These are design-level metrics, not fitted parameters.

# 5. Temporal and clock layer

A clock is a periodic waveform. For period $P$ and phase $\phi$,

$$
\theta(t)=\left(\frac{t}{P}+\phi\right)\bmod 1,
$$

and a sine clock has value

$$
c(t)=\frac{A}{2}\left(1+\sin 2\pi\theta(t)\right).
$$

A pulse clock is high while $\theta(t)<w/P$. A phase condition is

$$
\text{active}(t)=\left[s\le \theta(t)<e\right].
$$

Conditions compose with AND, OR, and NOT, and can be combined with absolute-time or external-enable windows. The reporter follows a first-order response:

$$
\tau\frac{dy}{dt}=u(t)-y(t),
$$

where $u(t)$ is the target level while the condition is true and zero otherwise.

A clock can be prescribed (`clock`, `sine`, `pulse`), sampled (`trace_clock`), generated by simulating a three-node repressilator (`repressilator_clock`), or divided from a faster clock (`divide_clock`). A repressilator can carry an ssrA or LAA-LAA degradation tag; the tag changes the measured period (about 150 min untagged, 104 min with ssrA-LAA, and 36 min with LAA-LAA in the model) and is appended to the clock CDS in the construct. In the last two cases the period is not supplied as a sine: the repressilator period is measured from the ODE, and the divider counts base periods. The shipped day/week example divides a ~2 h repressilator by 12 and then by 7; the 24 h and 168 h clocks are counters, not independent protein oscillators.

**Phase is a threshold, not a number.** A promoter reads the concentration of an oscillator protein through its operator. When the protein crosses $K$, occupancy crosses half-maximal and the promoter flips. A window uses two thresholds: a low-$K$ promoter that turns on and a high-$K$ promoter that turns it off. The simulator's `during(clock, start, end)` is a phase-window abstraction: it tests the clock phase directly, not the Hill occupancy. The mapping from a phase boundary to a promoter $K$ is a design assumption, not a molecular computation.

The chronotherapy example does not use `during`. It uses `above(clock, K)` conditions: the clock trace is normalized to the promoter's 0–1 range, and $K=0.1$ is a Cello gate threshold in RPU. The daily counter output is a 2 h pulse; the weekly output is held for two days so the same level check covers the weekend. This is a level comparison, not a phase window; the clock-to-RPU normalization is a calibration assumption.

The biocontainment example combines a 36 min LAA-LAA repressilator and a 104 min ssrA-LAA repressilator into a coincidence clock. `coincidence_clock` takes the least common multiple of the two periods (13.8 h) and emits a pulse only when both normalized traces are above 0.5 at the same time. A three-stage recombinase counter divides eight beats into a 110 h checkpoint; the kill gene fires at a checkpoint when an authorization input is absent. The construct includes both repressilator cassettes, one Cello AND cassette for the coincidence gate, the three real integrase stages, and a real MazF toxin CDS (UniProt P0AE70, codon-optimized) followed by an sfGFP readout. The MazE antitoxin is not assembled. The beat is a threshold AND on two modeled clock traces, not a measured beat frequency, and the model does not simulate MazF biochemistry or cell death.

Two clocks in the same cell are independent only if their protein and promoter families are orthogonal. The current temporal layer treats the count dynamics as a schedule. In the chronotherapy example the day and week periods are derived from the simulated repressilator period, and the counter registers are assembled from real attB/attP and integrase cassettes; the decode/reset wiring is a design. Each simultaneous counter is allocated a disjoint slice of the 11-integrase library, so two registers do not share an integrase. The recombinase counter API assembles real integrase cassettes, but its counting dynamics are still a schedule model. A real repressilator has a period of roughly 2–4 h in *E. coli* (Elowitz and Leibler, 2000). Longer schedules require entrainment, a counter/divider, or a different oscillator family.

# 6. State and memory layer

A state network is a set of protein nodes with activation and repression edges. A node integrates its regulators through Hill terms:

$$
\frac{dX_i}{dt}=b_i+\sum_j \frac{V_{ij} X_j^{n}}{K_{ij}^{n}+X_j^{n}}
-\sum_k \frac{U_{ik} X_k^{m}}{K_{ik}^{m}+X_k^{m}}-\delta_i X_i.
$$

The simulator uses RK4. The canonical example is the mutual-repression toggle: LacI represses cI and cI represses LacI. The two states are stable, so the circuit retains a bit after the input is removed (Gardner et al., 2000). The graph exposes set/reset toggles and live node values; the retained-state metric is computed from the final trajectory.

# 7. DNA assembly and the part library

Every design assembles into a backbone followed by cassettes. A cassette is:

$$
\text{promoter} + \text{RBS} + \text{CDS} + \text{terminator}.
$$

The reporter is explicit in the build parameters and in the construct summary. Supported reporters are sfGFP, mCherry, mScarlet, mTurquoise2, and NanoLuc. The kill-switch example can append a real MazF toxin CDS (UniProt P0AE70, codon-optimized) before the reporter; the MazE antitoxin is not included in that assembly.

The DNA layer now uses real sequences where the library has them:

- **Backbone.** pUC19 (NCBI L09137.2) and pBR322 (NCBI J01749.1).
- **Short parts.** J23100/J23119 promoters, B0034 RBS, B0015 terminator.
- **Protein CDSs.** LacI, TetR, cI, AraC, LuxR, sfGFP, mCherry, mScarlet, mTurquoise2, and NanoLuc are codon-optimized from UniProt/FPbase protein sequences.
- **Repressilator clock.** Three real cassettes: P_lac → TetR, P_tet → cI, and P_R → LacI, using the real CDS sequences above.
- **Boolean and adder gates.** These use the Cello Eco1C1G1T1 UCF gate cassettes: real promoter, ribozyme, RBS, CDS and terminator sequences with measured response parameters.
- **Condition cassettes.** Phase and level conditions use Cello gate parts. The mapping from an abstract condition to a Cello gate input is a design assumption; it is not a validated clock-to-gate assignment.
- **Clock gate library.** Three real sensor/inverter cassettes convert LacI, TetR and cI into the Cello regulators AmtR, BM3R1 and SrpR.
- **Recombinase counter.** Eleven real stages are in the library: Bxb1, PhiC31, TG1, R4, TP901-1, A118, W$\beta$, SP$\beta$, MR11, phiBT1 and phiRV1, each with attB, integrase CDS, attP, a promoter, RBS and terminator. The TP901-1 attB and attP are taken from the *L. lactis* MG1363 chromosome (NC_009004.1) and the TP901-1 genome (NC_002747.1); its integrase CDS translates exactly to UniProt Q38184. The additional att sites are the orthogonal set reported by Yang et al. (2014) and US20220145293A1. Each simultaneous counter is allocated a disjoint slice of the library, so the chronotherapy day register uses four stages and the week register uses the next three. N stages divide by 2^N; the count itself is a schedule model. The state-output proteins are still drawn from a five-protein set, so the readout layer is not fully orthogonal. The chronotherapy registers instead use modulo decode/reset: a 4-bit daily register decodes 12 and a 3-bit weekly register decodes 7. They are assembled from real inversion cassettes and Cello decode gates; the decode/reset wiring is a design, not a validated circuit.

The Library tab exposes each part's sequence, host, medium, temperature, length, GC, parameters, source, and status (`registry`, `design`, or `representative`). A strict schema checks identity, environment, parameters, source, and sequence alphabet.

The workbench therefore distinguishes two claims. The **architecture** is explicit and simulable. The **construct** is a representative part assembly: part order and lengths are meaningful, but the design is not sequence-validated, codon-optimized for a strain, or synthesis-ready.

# 8. Chassis profiles

| Chassis | Gram | Doubling | Origin / backbone | Planning note |
|---|---|---:|---|---|
| *E. coli* K-12 | negative | 20 min | pBR322 / p15A | reference host; largest characterized TF set |
| *B. subtilis* 168 | positive | 30 min | pUB110 / pE194 | endospore former; compact gate set |
| *P. putida* KT2440 | negative | 30 min | pBBR1 / RSF1010 | soil bacterium; high GC |
| *C. glutamicum* | positive | 60 min | pBL1 / pCG1 | industrial amino-acid host |
| *V. natriegens* | negative | 20 min | pMB1 / p15A | fast growth; marine salt |
| *L. lactis* MG1363 | positive | 40 min | pWV01 / pSH71 | food-grade; nisin-inducible expression |

Doubling times, GC, and temperature are typical laboratory values; they shift with medium and strain history. The TF subsets are conservative planning constraints, not measured part-performance claims.

# 9. Verification

The Boolean search is checked against the full truth table. The analog layer is checked against ideal arithmetic curves. The temporal layer is checked for duty cycle, pulse count, phase-window boundaries, and level thresholds. The state layer is checked for retained state after the last input pulse. The adder is checked over all $2^{2b}$ input pairs for $b$ bits.

The repository includes the Python API, the example programs, and the browser build. The same design and build parameters produce the same result because the simulators and DNA generation are deterministic.

# 10. Limitations

1. The model is not calibrated to a strain.
2. It is deterministic and well-mixed; no cell-to-cell variability or phase noise.
3. It does not model resource competition, growth burden, or feedback.
4. Temporal clocks are prescribed schedules, not self-sustaining oscillators. The counter register is assembled from real parts, but its count dynamics are a schedule model. The coincidence clock is a threshold AND on two modeled traces; its period is the least common multiple of the two periods, not a measured beat frequency.
5. State is continuous and deterministic; no stochastic switching, plasmid loss, or recombinase DNA state.
6. Analog operations are transfer-function approximations, not exact arithmetic.
7. The DNA is a representative assembly; it is not sequence-validated or synthesis-ready.
8. Cello gate cassettes are real and characterized, but the assignment of Cello gate inputs to the workbench's abstract phase signals is not validated.
9. The recombinase counter library has 11 real stages and allocates a disjoint set to each simultaneous register, but the state-output proteins are reused across registers and the chronotherapy day/week registers use modeled modulo decode/reset, not a validated 12/84 genetic cascade.
10. Promoter $K$ and $n$ are design values, not measured constants; they must be taken from a characterized library or tuned at the bench.
11. No experimental validation.

# References

Basu, S., Gerchman, Y., Collins, C. H., Arnold, F. H., and Weiss, R. (2005).
A synthetic multicellular system for programmed pattern formation. *Nature* 434, 1130–1134.

Elowitz, M. B., and Leibler, S. (2000).
A synthetic oscillatory network of transcriptional regulators. *Nature* 403, 335–338.

Gardner, T. S., Cantor, C. R., and Collins, J. J. (2000).
Construction of a genetic toggle switch in *Escherichia coli*. *Nature* 403, 339–342.

Daniel, R., Rubens, J. R., Sarpeshkar, R., and Lu, T. K. (2013).
Synthetic analog computation in living cells. *Nature* 497, 698–702.

Nielsen, A. A. K., Der, B. S., Shin, J., Vaidyanathan, P., Paralanov, V., Strychalski, E. A., Ross, D., Densmore, D., and Voigt, C. A. (2016).
Genetic circuit design automation. *Science* 352, aac7341.

Tamsir, A., Tabor, J. J., and Voigt, C. A. (2011).
Robust multicellular computing using genetically encoded NOR gates and chemical wires. *Nature* 469, 212–215.

Chappell, J., Takahashi, M. K., and Lucks, J. B. (2015).
The small transcription activating RNAs (STARs). *Nature Chemical Biology* 11, 214–220.

Green, A. A., Silver, P. A., Collins, J. J., and Yin, P. (2014).
Toehold switches: de-novo-designed regulators of gene expression. *Cell* 159, 925–939.

Qi, L. S., Larson, M. H., Gilbert, L. A., Doudna, J. A., Weissman, J. S., Arkin, A. P., and Lim, W. A. (2013).
Repurposing CRISPR as an RNA-guided platform for sequence-specific control of gene expression. *Cell* 152, 1173–1183.

Stanton, B. C., Nielsen, A. A. K., Tamsir, A., Clancy, K., Peterson, T., and Voigt, C. A. (2014).
Genomic mining of prokaryotic repressors for orthogonal logic gates. *Nature Chemical Biology* 10, 99–105.

Zhang, S., and Voigt, C. A. (2018).
Engineered dCas9 with reduced toxicity in bacteria: implications for genetic circuit design. *Nucleic Acids Research* 46, 11115–11125.

Yang, L., Nielsen, A. A. K., Fernandez-Rodriguez, J., McClune, C. J., Laub, M. T., Lu, T. K., and Voigt, C. A. (2014).
Permanent genetic memory with >1-byte capacity. *Nature Methods* 11, 1261–1266.

US Patent Application US20220145293A1 (2022).
Systems, methods, and compositions for site-specific genetic engineering using programmable addition via site-specific targeting elements (PASTE).

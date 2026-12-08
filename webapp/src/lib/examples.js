function example({ id, label, note, mode, group, code }) {
  return { id, label, note, mode, group, code };
}

const IMPORT = "from synapse import *\n";

export const STATE_EXAMPLES = [
  example({
    id: "toggle_memory",
    label: "Bistable toggle memory",
    note:
      "Use the IPTG and aTc toggles in the graph to set and reset the memory; the state persists after the input is released.",
    mode: "state",
    group: "State / memory",
    code: `${IMPORT}
# Chassis and build parameters.
ORGANISM = "E. coli K-12"
PARAMS = Build()

# Bistable toggle: two repressors lock each other off.
# Pulse IPTG to set the memory; pulse aTc to reset it.

# 1. Network and the two actual inducer inputs.
net = StateNetwork()
S = net.input("IPTG", pulses=[])
R = net.input("aTc", pulses=[])

# 2. Two repressors, each with a basal leak and cooperative repression.
A = net.node("A", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=0.0, activation="or")
B = net.node("B", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=80.0, activation="or")

# 3. Wire the loop: S sets A, R sets B, and A and B repress each other.
net.activate(S, A)
net.activate(A, A)
net.repress(B, A)
net.repress(S, B)
net.activate(R, B)
net.activate(B, B)
net.repress(A, B)
net.repress(R, A)

# 4. Declare the output reporter, simulate and assemble.
READOUT = reporter("A", "sfGFP")
design = Design.state(net, A, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
sim = Simulation(duration=260, dt=0.25, unit="min")
result = sim.run(design)
print(result.summary())
`,
  }),
];

export const BIOCONTAINMENT_EXAMPLE = example({
  id: "biocontainment_deadman",
  label: "Biocontainment deadman switch",
  note:
    "An environmental isolate must be re-authorized at each checkpoint. A 36 min LAA-LAA clock and a 104 min ssrA-LAA clock coincide into a 13.8 h beat; a three-stage recombinase counter divides eight beats into a 110 h checkpoint. Authorization is present for the first 80 h, then removed: the first kill pulse fires at 110 h. The construct carries a real MazF toxin CDS plus an sfGFP readout; the MazE antitoxin is not part of this representative assembly.",
  mode: "temporal",
  group: "Biocontainment",
  code: `${IMPORT}
# Chassis and build parameters.
ORGANISM = "E. coli K-12"
PARAMS = Build()

# Biocontainment: the colony must be re-authorized at each checkpoint.

# 1. Two clocks with different degrons, in hours.
fast = to_hours(tag_clock(CLOCK_LIBRARY["AmtR-BM3R1-SrpR"], "LAA-LAA"), name="fast")
slow = to_hours(tag_clock(CLOCK_LIBRARY["TetR-cI-LacI"], "ssrA-LAA"), name="slow")

# 2. Their coincidence gives a slow beat, and a counter divides it into checkpoints.
beat = coincidence_clock(fast, slow, "beat")
checkpoint = recombinase_counter_clock(beat, "checkpoint", stages=3)

# 3. Authorization is supplied for the first 80 h, then removed.
authorization = induced("aTc", 0, 80)

# 4. Kill only when a checkpoint fires without authorization.
Y = when(
    and_(above(checkpoint, 0.5), not_(authorization)),
    name="kill",
    tau=0.5,
    toxin="MazF",
)

# 5. Declare the output reporter, simulate and assemble.
READOUT = reporter("kill", "sfGFP")
design = Design(Y, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
sim = Simulation(duration=200, unit="h")
result = sim.run(design)
print(result.summary())
`,
});

export const TEMPORAL_EXAMPLES = [
  example({
    id: "weekday_chronotherapy",
    label: "Weekly chronotherapy · repressor clock",
    note:
      "ssrA-LAA repressilator (~1.73 h) divided by 14 into a 24.15 h day and by 7 into a week clock. The extra 0.15 h per day adds about 1 h per week. A promoter threshold reads the day pulse; the week pulse is held for two days to veto the weekend.",
    mode: "temporal",
    group: "Clock programs",
    code: `${IMPORT}
# Chassis and build parameters.
ORGANISM = "E. coli K-12"
PARAMS = Build(backbone="low-copy")  # pSC101, low copy for this large construct

# Weekly chronotherapy: one pulse a day, weekdays only,
# and only while the treatment lasts.

# 1. Base clock. The ssrA-LAA tag shortens the default
#    151.0 min repressilator to about 103.5 min (1.73 h).
base = to_hours(tag_clock(CLOCK_LIBRARY["TetR-cI-LacI"], "ssrA-LAA"))

# 2. Divide by 14. This gives a 24.15 h day, so the day runs
#    about 0.15 h long and the error adds to about 1 h per week.
daily = divide_clock(base, 14, "daily")
weekly = divide_clock(daily, 7, "weekly", phase=5/7, hold=2)

# 3. Treatment is IPTG, an actual inducer.
treatment = induced("IPTG", 0, 170)

# 4. Fire only when the day pulse is high, treatment is on,
#    and the week gate says it is not the weekend.
Y = when(
    and_(
        above(daily, 0.1),  # 0.1 threshold
        and_(treatment, not_(above(weekly, 0.1))),
    ),
    name="Y",
)

# 5. Declare the output reporter, simulate and assemble.
READOUT = reporter("Y", "sfGFP")
design = Design(Y, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
sim = Simulation(duration=170, unit="h")
result = sim.run(design)
print(result.summary())
`,
  }),
  example({
    id: "winter_season_counter",
    label: "Tunable season counter · inducer reset",
    note:
      "One ssrA-LAA repressilator (~104 min) is divided by 14 into a 1.0-day clock, then by 32 into a ~32-day month. A 4-month seasonal clock keeps winter high for 3 months. A first induction is scheduled for day 800 in the program: it restarts the day and month registers and jumps the season clock to the start of winter. The workbench \"Inject inducer\" button adds more induction events at the current simulation time, so winter can be restarted again during playback. The run spans 5 years (1825 days) with 2-day steps; the construct carries the real repressilator and counter stages (~44 kb).",
    mode: "temporal",
    group: "Clock programs",
    code: `${IMPORT}
# Chassis and build parameters.
ORGANISM = "E. coli K-12"
PARAMS = Build()

# Season counter: an inducer resets the calendar to the start of winter.

# 1. Base clock, in days.
base = to_days(tag_clock(CLOCK_LIBRARY["TetR-cI-LacI"], "ssrA-LAA"))

# 2. Day and month registers. IPTG is the reset inducer. The first
#    induction is scheduled for day 800: it restarts both registers and
#    jumps the season clock to the start of winter. The workbench
#    "Inject inducer" button adds more induction events at the current
#    simulation time.
IPTG = inducer("IPTG", "IPTG")
day = divide_clock(base, 14, "winter_day")
day = reset_clock(day, at=800, name="winter_day", inducer=IPTG)
month = recombinase_counter_clock(day, "winter_month", stages=5)
month = reset_clock(month, at=800, name="winter_month", inducer=IPTG)

# 3. Seasonal clock, high for three months.
season = divide_clock(month, 4, "season", phase=0.25, hold=3)
winter = reset_clock(season, at=800, phase=0.25, name="winter", inducer=IPTG)

# 4. Report only while the season register is high.
Y = when(above(winter, 0.5), name="winter", tau=2.0)

# 5. Declare the output reporter, simulate five years and assemble.
READOUT = reporter("winter", "sfGFP")
design = Design(Y, organism=ORGANISM, parts=PARAMS, reporters=[READOUT])
sim = Simulation(duration=1825, dt=2.0, unit="d")
result = sim.run(design)
print(result.summary())
`,
  }),
];

export const TEMPORAL_EXAMPLES_MORE = [];

export const ANALOG_EXAMPLES = [];

export const ADDER_EXAMPLES = [
  example({
    id: "four_bit_binary_adder",
    label: "4-bit + 4-bit binary adder",
    note:
      "Ripple-carry binary adder: eight declared inducer inputs (A0-A3 and B0-B3) produce a five-bit result, each bit carrying its own declared fluorescent or luminescent reporter.",
    mode: "adder",
    group: "Binary arithmetic",
    code: `${IMPORT}
# Chassis and build parameters.
ORGANISM = "E. coli K-12"
PARAMS = Build()

# 1. Eight actual inducer inputs: four bits of A and four bits of B.
INDUCERS = [
    inducer("A0", "IPTG"),
    inducer("A1", "aTc"),
    inducer("A2", "arabinose"),
    inducer("A3", "rhamnose"),
    inducer("B0", "xylose"),
    inducer("B1", "salicylate"),
    inducer("B2", "AHL"),
    inducer("B3", "vanillate"),
]

# 2. Five output reporters, one per result bit S0-S4.
SUM_REPORTERS = [
    reporter("S0", "sfGFP"),
    reporter("S1", "mCherry"),
    reporter("S2", "mScarlet"),
    reporter("S3", "mTurquoise2"),
    reporter("S4", "NanoLuc"),
]

# 3. Build the 17-gate network and assemble the construct.
design = Design.adder(
    bits=4,
    inputs=INDUCERS,
    reporters=SUM_REPORTERS,
    organism=ORGANISM,
    parts=PARAMS,
)
result = Simulation().run(design)
print(result.summary())
`,
  }),
];

export const ALL_EXAMPLES = [
  ...TEMPORAL_EXAMPLES,
  ...STATE_EXAMPLES,
  ...ADDER_EXAMPLES,
  ...ANALOG_EXAMPLES,
  BIOCONTAINMENT_EXAMPLE,
];

export const EXAMPLES_BY_MODE = {
  state: STATE_EXAMPLES,
  adder: ADDER_EXAMPLES,
  temporal: [...TEMPORAL_EXAMPLES, BIOCONTAINMENT_EXAMPLE],
  analog: ANALOG_EXAMPLES,
  boolean: [],
};

export function defaultExample() {
  return ALL_EXAMPLES[0];
}

export function findAnyExample(id) {
  return ALL_EXAMPLES.find((example) => example.id === id) || ALL_EXAMPLES[0];
}

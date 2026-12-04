function stateExample({ id, label, note, code }) {
  return {
    id,
    label,
    note,
    mode: "state",
    group: "State / memory",
    code: `from synapse import *

# ${note}
${code}
result = StateDesign(net, output=A, duration=260, organism=ORGANISM, parts=PARAMS).compile()
print(result.summary())
`,
  };
}

function analogExample({ id, label, note, imports, inputs, body }) {
  return {
    id,
    label,
    note,
    mode: "analog",
    group: "Analog sensors",
    code: `from synapse import *

# ${note}
${inputs || 'A = input("A", 0, 100)\nB = input("B", 0, 100)'}
${body}
result = AnalogDesign(Y, organism=ORGANISM, parts=PARAMS).compile()
print(result.summary())
`,
  };
}

function temporalExample({ id, label, note, imports, body, duration = 240, unit = "min", dt, group = "Clock programs" }) {
  return {
    id,
    label,
    note,
    mode: "temporal",
    group,
    code: `from synapse import *

# ${note}
${body}
result = TemporalDesign(Y, duration=${duration}, unit="${unit}"${dt ? `, dt=${dt}` : ""}, organism=ORGANISM, parts=PARAMS).compile()
print(result.summary())
`,
  };
}

export const STATE_EXAMPLES = [
  stateExample({
    id: "toggle_memory",
    label: "Bistable toggle memory",
    note:
      "Use the S and R toggles in the graph to set and reset the memory; the state persists after the input is released.",
    code: `net = StateNetwork()
S = net.input("S", pulses=[])
R = net.input("R", pulses=[])
A = net.node("A", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=0.0, activation="or")
B = net.node("B", basal=1.0, gain=200.0, K=25.0, n=3.0, delta=0.5, initial=80.0, activation="or")
net.activate(S, A)
net.activate(A, A)
net.repress(B, A)
net.repress(S, B)
net.activate(R, B)
net.activate(B, B)
net.repress(A, B)
net.repress(R, A)`,
  }),
];

export const BIOCONTAINMENT_EXAMPLE = temporalExample({
    id: "biocontainment_deadman",
    label: "Biocontainment deadman switch",
    note:
      "An environmental isolate must be re-authorized with an inducer at each checkpoint. A 36 min LAA-LAA clock and a 104 min ssrA-LAA clock coincide into a 13.8 h beat; a three-stage recombinase counter divides eight beats into a 110 h checkpoint. Authorization is present for the first 80 h, then removed: the first kill pulse fires at 110 h. The construct carries a real MazF toxin CDS plus an sfGFP readout; the MazE antitoxin is not part of this representative assembly.",
    imports:
      "TemporalDesign, repressilator_clock, to_hours, coincidence_clock, recombinase_counter_clock, above, external, and_, not_, when",
    body:
      'fast = to_hours(repressilator_clock("fast", alpha=100, n=3, degradation="LAA-LAA", duration=1200, dt=0.5))\n' +
      'slow = to_hours(repressilator_clock("slow", alpha=100, n=3, degradation="ssrA-LAA", duration=1600, dt=0.5))\n' +
      'beat = coincidence_clock(fast, slow, "beat")\n' +
      'checkpoint = recombinase_counter_clock(beat, "checkpoint", stages=3)\n' +
      'authorization = external("authorization", 0, 80)\n' +
      'Y = when(and_(above(checkpoint, 0.5), not_(authorization)), name="kill", tau=0.5, toxin="MazF")',
    duration: 200,
    unit: "h",
    group: "Biocontainment",
  });

export const TEMPORAL_EXAMPLES = [
  temporalExample({
    id: "winter_season_counter",
    label: "Tunable season counter · inducer reset",
    note:
      "One ssrA-LAA repressilator (~104 min) is divided by 14 into a 1.0-day clock, then by 32 into a ~32-day month. A 4-month seasonal clock keeps winter high for 3 months. Inject inducer resets the day and month registers to 0 and sets the winter register to the start of its high phase, so the circuit thinks it is winter immediately and winter lasts a full 3 months. The run spans 5 years (1825 days) with 2-day steps; the construct carries the real repressilator and counter stages (~44 kb).",
    imports:
      "TemporalDesign, repressilator_clock, to_days, divide_clock, recombinase_counter_clock, reset_clock, above, when",
    body:
      'base = to_days(repressilator_clock("base", alpha=100, n=3, degradation="ssrA-LAA", duration=800, dt=1.0))\n' +
      'day = divide_clock(base, 14, "winter_day")\n' +
      'month = recombinase_counter_clock(day, "winter_month", stages=5)\n' +
      'season = divide_clock(month, 4, "season", phase=0.25, hold=3)\n' +
      'winter = reset_clock(season, 0, "winter")\n' +
      'Y = when(above(winter, 0.5), name="winter", tau=2.0)',
    duration: 1825,
    unit: "d",
    dt: 2.0,
  }),
  temporalExample({
    id: "weekday_chronotherapy",
    label: "Weekly chronotherapy · repressor clock",
    note:
      "Untagged repressilator divided by 12 into a day clock and by 7 into a week clock. A promoter threshold reads the day pulse; the week pulse is held for two days to veto the weekend.",
    imports: "TemporalDesign, repressilator_clock, to_hours, divide_clock, above, external, and_, not_, when",
    body:
      'base = to_hours(repressilator_clock("repressilator", alpha=100, n=3, delta=0.122, duration=1200, dt=0.5))\n' +
      'daily = divide_clock(base, 12, "daily")\n' +
      'weekly = divide_clock(daily, 7, "weekly", phase=5/7, hold=2)\n' +
      'treatment = external("treatment", 0, 170)\n' +
      'Y = when(and_(above(daily, 0.1), and_(treatment, not_(above(weekly, 0.1)))), name="Y")',
    duration: 170,
    unit: "h",
  }),
];

export const TEMPORAL_EXAMPLES_MORE = [];

export const ANALOG_EXAMPLES = [
  analogExample({
    id: "metabolite_safety_window",
    label: "Three-input metabolite safety window",
    note:
      "A band-passed metabolite AND a cofactor threshold, with a toxin veto subtracted: a three-input analog safety rule.",
    imports: "AnalogDesign, input, bandpass, hill, mul, sub",
    inputs:
      'A = input("metabolite", 0, 100)\nB = input("cofactor", 0, 100)\nC = input("toxin", 0, 100)',
    body:
      '# Real-world use: a soil or wastewater bacterium switches on a\n' +
      '# detoxification enzyme only when the contaminant is in the enzyme\n' +
      '# working range, oxygen/cofactor is available, and a heavy-metal\n' +
      '# toxin is below the safety threshold.\n' +
      '\n' +
      '# bandpass = a window: ON only while A is between low and high.\n' +
      '# low opens the window; high closes it; n and m set edge sharpness.\n' +
      'window = bandpass(A, low=20, high=80, n=2, m=2)\n' +
      '\n' +
      '# hill = one threshold: turns ON when B is above K; n sets sharpness.\n' +
      'cofactor_ok = hill(B, K=45, n=3)\n' +
      '\n' +
      '# another hill: toxin above its K becomes a veto signal.\n' +
      'toxin_veto = hill(C, K=70, n=3)\n' +
      '\n' +
      '# AND-like: window * cofactor, then subtract toxin; sub clamps at 0.\n' +
      'Y = sub(mul(window, cofactor_ok), toxin_veto)',
  }),
];

export const ADDER_EXAMPLES = [
  {
    id: "four_bit_binary_adder",
    label: "4-bit + 4-bit binary adder",
    note:
      "Ripple-carry binary adder: eight input bits produce a five-bit result, each bit reported by a different fluorescent or luminescent protein.",
    mode: "adder",
    group: "Binary arithmetic",
    code: `from synapse import *

# Ripple-carry adder: A0-A3 plus B0-B3 -> S0-S4 with five reporters.
result = AdderDesign(bits=4, organism=ORGANISM, parts=PARAMS).compile()
print(result.summary())
`,
  },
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

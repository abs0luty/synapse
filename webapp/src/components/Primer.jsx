import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CLOCK_TRACES as CLOCK_TRACE_DATA } from "../lib/clockTraces";
import "./primer.css";

const GATE_ORDER = ["NOT", "NOR", "OR", "AND", "NAND", "XOR", "XNOR", "BUFFER"];

const XOR_STAGES = [
  [
    { ops: ["A"], gene: "R1" },
    { ops: ["B"], gene: "R2" },
  ],
  [
    { ops: ["R1", "B"], gene: "T1" },
    { ops: ["A", "R2"], gene: "T2" },
  ],
  [{ ops: ["T1", "T2"], gene: "R3" }],
  [{ ops: ["R3"], gene: "Y" }],
];

const GATE_DEFS = {
  NOT: { inputs: 1, expr: "Y = ¬A", stages: [[{ ops: ["A"], gene: "Y" }]] },
  NOR: { inputs: 2, expr: "Y = ¬(A ∨ B)", stages: [[{ ops: ["A", "B"], gene: "Y" }]] },
  OR: {
    inputs: 2,
    expr: "Y = A ∨ B",
    stages: [[{ ops: ["A", "B"], gene: "R" }], [{ ops: ["R"], gene: "Y" }]],
  },
  AND: {
    inputs: 2,
    expr: "Y = A ∧ B",
    stages: [
      [{ ops: ["A"], gene: "R1" }, { ops: ["B"], gene: "R2" }],
      [{ ops: ["R1", "R2"], gene: "Y" }],
    ],
  },
  NAND: {
    inputs: 2,
    expr: "Y = ¬(A ∧ B)",
    stages: [
      [{ ops: ["A"], gene: "R1" }, { ops: ["B"], gene: "R2" }],
      [{ ops: ["R1", "R2"], gene: "R3" }],
      [{ ops: ["R3"], gene: "Y" }],
    ],
  },
  XOR: { inputs: 2, expr: "Y = A ⊕ B", stages: XOR_STAGES },
  XNOR: {
    inputs: 2,
    expr: "Y = ¬(A ⊕ B)",
    stages: [...XOR_STAGES, [{ ops: ["Y"], gene: "Z" }]],
  },
  BUFFER: {
    inputs: 1,
    expr: "Y = A",
    stages: [[{ ops: ["A"], gene: "R" }], [{ ops: ["R"], gene: "Y" }]],
  },
};

function evalStages(stages, inputs) {
  const values = { ...inputs };
  for (const stage of stages) {
    for (const cassette of stage) {
      values[cassette.gene] = cassette.ops.every((op) => !values[op]) ? 1 : 0;
    }
  }
  return values;
}

function gateRows(def) {
  const combos = def.inputs === 1 ? [[0], [1]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
  const outGene = def.stages[def.stages.length - 1][0].gene;
  return combos.map(([a, b]) => {
    const inputs = def.inputs === 1 ? { A: a } : { A: a, B: b };
    return { a, b, y: evalStages(def.stages, inputs)[outGene] };
  });
}

const CONDITIONS = [
  ["repressilator", "~2 h → ÷12 → day"],
  ["week counter", "day ×7 → weekend veto"],
  ["treatment", "enable input"],
];

const CLOCK_CYCLE = CLOCK_TRACE_DATA.none.slice(0, 51);
const CONDITION_SIGNAL = Array.from({ length: 51 }, (_, index) => {
  const time = index / 50;
  return Math.exp(-Math.pow((time - 0.42) / 0.16, 2));
});

const CLOCK_TRACES = [0, 17, 34].map((offset) => {
  const points = CLOCK_CYCLE.map((_, step) => {
    const value = CLOCK_CYCLE[(step + offset) % CLOCK_CYCLE.length];
    const x = 300 + (step / (CLOCK_CYCLE.length - 1)) * 290;
    const y = 95 - (value - 0.5) * 70;
    return `${x},${y}`;
  });
  return `M${points.join(" L")}`;
});

function Section({ id, title, children }) {
  return (
    <section id={id} className="pr-section">
      <header className="pr-section-head">
        <div className="pr-section-heading">
          <h2 className="pr-section-title">{title}</h2>
        </div>
      </header>
      {children}
    </section>
  );
}

function Panel({ title, meta, children, flush = false }) {
  return (
    <div className="pr-panel">
      <div className="pr-panel-bar">
        <span className="pr-panel-title">{title}</span>
        {meta ? <span className="pr-panel-meta">{meta}</span> : null}
      </div>
      <div className={`pr-panel-body${flush ? " pr-panel-flush" : ""}`}>{children}</div>
    </div>
  );
}

function SensorAnimation() {
  return (
    <div className="stage sensor-stage" aria-hidden="true">
      <span className="stage-tag">IPTG · LacI · P_lac</span>
      <div className="sensor-dna" />
      <div className="sensor-promoter">P_lac</div>
      <div className="sensor-operator">O1</div>
      <div className="sensor-gene">gene</div>
      <div className="sensor-laci">LacI</div>
      <div className="sensor-iptg" />
      <div className="sensor-rnap">RNAP</div>
      <div className="sensor-mrna" />
      <div className="sensor-ribosome r1" />
      <div className="sensor-ribosome r2" />
      <div className="sensor-reporter" />
      <div className="sensor-protein p1" />
      <div className="sensor-protein p2" />
      <span className="stage-caption">IPTG releases LacI → RNAP transcribes → GFP</span>
    </div>
  );
}

function GateExplorer() {
  const [gate, setGate] = useState("NAND");
  const [index, setIndex] = useState(0);
  const def = GATE_DEFS[gate];
  const rows = gateRows(def);
  const active = index % rows.length;
  const row = rows[active];
  const inputs = def.inputs === 1 ? { A: row.a } : { A: row.a, B: row.b };
  const values = evalStages(def.stages, inputs);
  const outGene = def.stages[def.stages.length - 1][0].gene;

  useEffect(() => {
    setIndex(0);
  }, [gate]);

  useEffect(() => {
    const id = window.setInterval(() => setIndex((value) => value + 1), 1900);
    return () => window.clearInterval(id);
  }, [gate]);

  return (
    <div className="gate-explorer">
      <div className="gate-tabs" role="tablist" aria-label="Logic gate">
        {GATE_ORDER.map((name) => (
          <button
            type="button"
            key={name}
            className={`gate-tab${gate === name ? " active" : ""}`}
            onClick={() => setGate(name)}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="gate-body">
        <div className="gate-circuit">
          {def.stages.map((stage, stageIndex) => (
            <div className="gate-stage" key={stageIndex}>
              <span className="gate-stage-index">{stageIndex + 1}</span>
              <div className="gate-cassettes">
                {stage.map((cassette) => (
                  <div className="gate-cassette" key={cassette.gene}>
                    <div className="gate-proteins">
                      {cassette.ops.map((op) => (
                        <span key={op} className={`gate-protein${values[op] ? " on" : ""}`}>
                          {op}
                        </span>
                      ))}
                    </div>
                    <div className="gate-dna">
                      <span className="gate-prom" title="promoter">P</span>
                      {cassette.ops.map((op, opIndex) => (
                        <span key={`${op}-${opIndex}`} className="gate-op" title="operator">O</span>
                      ))}
                      <span className={`gate-gene${values[cassette.gene] ? " on" : ""}`} title="coding sequence">
                        <em>gene</em>{cassette.gene}<b>{values[cassette.gene]}</b>
                      </span>
                    </div>
                    <div className={`gate-flow${values[cassette.gene] ? " on" : ""}`}>
                      <span className="gate-rnap">RNAP</span>
                      <span className="gate-flow-arrow">→</span>
                      <span className="gate-mrna">mRNA</span>
                      <span className="gate-flow-arrow">→</span>
                      <span className="gate-product">{cassette.gene} protein</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="gate-side">
          <span className="gate-expr">{def.expr}</span>
          <table className="gate-truth">
            <thead>
              <tr>
                <th>A</th>
                {def.inputs === 2 ? <th>B</th> : null}
                <th>Y</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry, rowIndex) => (
                <tr key={rowIndex} className={rowIndex === active ? "active" : ""}>
                  <td>{entry.a}</td>
                  {def.inputs === 2 ? <td>{entry.b}</td> : null}
                  <td>{entry.y}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="gate-state">
            A={row.a}{def.inputs === 2 ? ` B=${row.b}` : ""} → Y={values[outGene]}
          </span>
        </div>
      </div>

      <span className="gate-note">
        P promoter · O operator · gene coding sequence. RNAP transcribes only when the operators are free.
      </span>
    </div>
  );
}

function ClockAnimation() {
  const [time, setTime] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTime((value) => (value + 0.006) % 1), 90);
    return () => window.clearInterval(id);
  }, []);

  const step = Math.round(time * (CLOCK_CYCLE.length - 1));
  const clock = CLOCK_CYCLE[step];
  const tetR = CLOCK_CYCLE[(step + 17) % CLOCK_CYCLE.length];
  const lacI = CLOCK_CYCLE[(step + 34) % CLOCK_CYCLE.length];
  const phaseOn = clock > 0.5;
  const enable = time > 0.15 && time < 0.8;
  const output = phaseOn && enable;
  const markerX = 120 + time * 400;
  const currentY = 95 - (clock - 0.5) * 70;

  return (
    <div className="stage clock-stage" aria-hidden="true">
      <span className="stage-tag">repressilator · phase check</span>
      <svg viewBox="0 0 620 330" className="clock-svg">
        <text x="20" y="20" fontFamily="IBM Plex Mono" fontSize="10" fill="#617077">gene circuit</text>
        {[
          { rep: "LacI", promoter: "P_lac", gene: "TetR", value: lacI },
          { rep: "TetR", promoter: "P_tet", gene: "cI", value: tetR },
          { rep: "cI", promoter: "P_R", gene: "LacI", value: clock },
        ].map((row, index) => (
          <g key={row.gene} transform={`translate(20 ${34 + index * 54})`}>
            <text x="0" y="14" fontFamily="IBM Plex Mono" fontSize="10" fill="#a33b4e">{row.rep} ⊣</text>
            <rect x="54" y="0" width="48" height="22" fill="#e5f1ed" stroke="#0b6b5f" />
            <text x="78" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10" fill="#0b6b5f">{row.promoter}</text>
            <rect x="102" y="0" width="18" height="22" fill="#fff" stroke="#c7d0ce" strokeDasharray="2 2" />
            <text x="111" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">O</text>
            <rect x="120" y="0" width="64" height="22" fill="#f5f7f6" stroke="#c7d0ce" />
            <text x="152" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10" fill="#0f1b24">{row.gene}</text>
            <rect x="54" y="26" width="48" height="4" fill="#e3e9e7" />
            <rect x="54" y="26" width={48 * row.value} height="4" fill="#0b6b5f" />
          </g>
        ))}

        <line x1="300" y1="150" x2="590" y2="150" stroke="#d5dddf" />
        <line x1="300" y1="30" x2="300" y2="150" stroke="#d5dddf" />
        <line x1="300" y1="95" x2="590" y2="95" stroke="#a86417" strokeDasharray="3 3" />
        <text x="594" y="98" fontFamily="IBM Plex Mono" fontSize="10" fill="#a86417">K</text>
        {CLOCK_TRACES.map((path, index) => (
          <path
            key={index}
            d={path}
            fill="none"
            stroke={index === 0 ? "#0b6b5f" : "#c7d0ce"}
            strokeWidth={index === 0 ? 1.8 : 1}
          />
        ))}
        <line x1={300 + time * 290} y1="30" x2={300 + time * 290} y2="150" stroke="#1d4e89" strokeWidth="0.8" />
        <circle cx={300 + time * 290} cy={currentY} r="3" fill="#0b6b5f" />
        <text x="300" y="166" fontFamily="IBM Plex Mono" fontSize="10" fill="#617077">one clock period</text>
        <text x="300" y="26" fontFamily="IBM Plex Mono" fontSize="10" fill="#0b6b5f">cI (clock)</text>

        <text x="20" y="212" fontFamily="IBM Plex Mono" fontSize="10" fill="#617077">clock &gt; K</text>
        {Array.from({ length: 50 }, (_, index) => {
          const u = index / 50;
          const on = CLOCK_CYCLE[Math.round(u * (CLOCK_CYCLE.length - 1))] > 0.5;
          return (
            <rect
              key={u}
              x={120 + u * 400}
              y="205"
              width="6"
              height="10"
              fill={on ? "#0b6b5f" : "#e3e9e7"}
            />
          );
        })}
        <path d={`M${markerX} 202 l-4 -6 h8 z`} fill="#1d4e89" />
        <line x1={markerX} y1="205" x2={markerX} y2="215" stroke="#1d4e89" strokeWidth="0.8" />

        <text x="20" y="240" fontFamily="IBM Plex Mono" fontSize="10" fill="#617077">enable</text>
        <rect x="120" y="233" width="400" height="9" fill="#e3e9e7" />
        <rect x="180" y="233" width="260" height="9" fill="#a86417" opacity="0.55" />
        <line x1={markerX} y1="230" x2={markerX} y2="245" stroke="#1d4e89" strokeWidth="0.8" />

        <line x1="545" y1="238" x2="545" y2="270" stroke="#c7d0ce" strokeDasharray="3 3" />
        <circle cx="545" cy="281" r="8" fill={output ? "#2f8f5b" : "#d5dddf"} />
        <text x="558" y="284" fontFamily="IBM Plex Mono" fontSize="10" fill="#617077">AND → GFP</text>
        <text x="120" y="284" fontFamily="IBM Plex Mono" fontSize="10" fill={output ? "#2f8f5b" : "#617077"}>
          {output ? "window open: transcription" : "window closed: no transcription"}
        </text>
      </svg>
      <span className="stage-caption">phase is read as a promoter threshold, then gated by AND</span>
    </div>
  );
}

function PromoterPicker() {
  const [low, setLow] = useState(0.25);
  const [high, setHigh] = useState(0.6);
  const [n, setN] = useState(4);
  const [time, setTime] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTime((value) => (value + 0.006) % 1), 90);
    return () => window.clearInterval(id);
  }, []);

  const signalAt = (u) => CONDITION_SIGNAL[Math.round(u * (CONDITION_SIGNAL.length - 1))];
  const response = (x) => {
    const activation = x ** n / (low ** n + x ** n);
    const repression = high ** n / (high ** n + x ** n);
    return activation * repression;
  };

  const signalPath = CONDITION_SIGNAL.map((value, index) => {
    const x = 40 + (index / (CONDITION_SIGNAL.length - 1)) * 560;
    return `${x},${125 - value * 90}`;
  }).join(" L");
  const outputPath = CONDITION_SIGNAL.map((value, index) => {
    const x = 40 + (index / (CONDITION_SIGNAL.length - 1)) * 560;
    return `${x},${225 - response(value) * 38}`;
  }).join(" L");
  const signalNow = signalAt(time);
  const outputNow = response(signalNow);
  const playhead = 40 + time * 560;

  return (
    <div className="promoter-picker">
      <span className="stage-tag">promoter choice = threshold choice</span>
      <svg viewBox="0 0 620 270" className="picker-svg">
        <rect x="40" y="30" width="560" height="105" fill="#fbfcfc" />
        {Array.from({ length: 60 }, (_, index) => {
          const u = index / 60;
          return response(signalAt(u)) > 0.5 ? (
            <rect key={u} x={40 + u * 560} y="30" width="9.4" height="105" fill="#0b6b5f" opacity="0.07" />
          ) : null;
        })}
        <line x1="40" y1="125" x2="600" y2="125" stroke="#d5dddf" />
        <line x1="40" y1="25" x2="40" y2="135" stroke="#d5dddf" />
        <line x1="40" y1={125 - low * 90} x2="600" y2={125 - low * 90} stroke="#a86417" strokeDasharray="3 3" />
        <line x1="40" y1={125 - high * 90} x2="600" y2={125 - high * 90} stroke="#1d4e89" strokeDasharray="3 3" />
        <text x="596" y={125 - low * 90 - 7} textAnchor="end" fontFamily="IBM Plex Mono" fontSize="16" fill="#a86417">K low</text>
        <text x="596" y={125 - high * 90 - 7} textAnchor="end" fontFamily="IBM Plex Mono" fontSize="16" fill="#1d4e89">K high</text>
        <path d={`M${signalPath}`} fill="none" stroke="#0b6b5f" strokeWidth="1.7" />
        <line x1={playhead} y1="25" x2={playhead} y2="135" stroke="#1d4e89" strokeWidth="0.8" />
        <circle cx={playhead} cy={125 - signalNow * 90} r="3" fill="#0b6b5f" />
        <text x="40" y="20" fontFamily="IBM Plex Mono" fontSize="17" fill="#0b6b5f">input signal</text>

        <line x1="40" y1="225" x2="600" y2="225" stroke="#d5dddf" />
        <line x1="40" y1="225" x2="40" y2="180" stroke="#d5dddf" />
        <line x1="40" y1={225 - 0.5 * 38} x2="600" y2={225 - 0.5 * 38} stroke="#a86417" strokeDasharray="3 3" />
        <path d={`M${outputPath}`} fill="none" stroke="#a86417" strokeWidth="1.7" />
        <line x1={playhead} y1="180" x2={playhead} y2="225" stroke="#1d4e89" strokeWidth="0.8" />
        <circle cx={playhead} cy={225 - outputNow * 38} r="3" fill="#a86417" />
        <text x="40" y="174" fontFamily="IBM Plex Mono" fontSize="17" fill="#a86417">promoter output</text>
        <text x="596" y={225 - 0.5 * 38 - 7} textAnchor="end" fontFamily="IBM Plex Mono" fontSize="16" fill="#a86417">0.5</text>
        <text x="500" y="258" fontFamily="IBM Plex Mono" fontSize="15" fill={outputNow > 0.5 ? "#2f8f5b" : "#617077"}>
          {outputNow > 0.5 ? "window open" : "window closed"}
        </text>
      </svg>

      <div className="picker-controls">
        <label>
          <span>K low</span>
          <input
            type="range"
            min="0.05"
            max="0.8"
            step="0.01"
            value={low}
            onChange={(event) => setLow(Math.min(Number(event.target.value), high - 0.05))}
          />
          <code>{low.toFixed(2)}</code>
        </label>
        <label>
          <span>K high</span>
          <input
            type="range"
            min="0.2"
            max="0.95"
            step="0.01"
            value={high}
            onChange={(event) => setHigh(Math.max(Number(event.target.value), low + 0.05))}
          />
          <code>{high.toFixed(2)}</code>
        </label>
        <label>
          <span>cooperativity</span>
          <input
            type="range"
            min="1"
            max="6"
            step="1"
            value={n}
            onChange={(event) => setN(Number(event.target.value))}
          />
          <code>{n}</code>
        </label>
      </div>
      <span className="stage-caption">low-K promoter activates, high-K promoter represses. AND them for a window.</span>
    </div>
  );
}

function CompileAnimation() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setStage((value) => (value + 1) % 3), 2600);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="compile-stage" aria-hidden="true">
      <div className={`compile-step${stage === 0 ? " active" : ""}`}>
        <span className="compile-label">conditions</span>
        <div className="cond-mini">
          {CONDITIONS.map(([name, value]) => (
            <div className="cond-row" key={name}>
              <span>{name}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      </div>

      <span className={`compile-arrow${stage >= 1 ? " lit" : ""}`}>
        <ArrowRight size={14} />
      </span>

      <div className={`compile-step${stage === 1 ? " active" : ""}`}>
        <span className="compile-label">condition netlist</span>
        <svg viewBox="0 0 240 190" className="netlist-mini">
          <defs>
            <marker id="compile-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#7d8b91" />
            </marker>
          </defs>
          <text x="8" y="52" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">daily</text>
          <text x="8" y="102" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">weekend</text>
          <text x="8" y="152" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">treatment</text>

          <path d="M62 48 H120 V74 H156" fill="none" stroke="#7d8b91" markerEnd="url(#compile-arrow)" />
          <path d="M84 98 H100" fill="none" stroke="#7d8b91" markerEnd="url(#compile-arrow)" />
          <path d="M84 148 H132 V136 H156" fill="none" stroke="#7d8b91" markerEnd="url(#compile-arrow)" />

          <rect x="100" y="86" width="38" height="24" fill="#fff" stroke="#a86417" />
          <text x="119" y="101" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="8" fill="#0f1b24">NOT</text>
          <path d="M138 98 H156" fill="none" stroke="#7d8b91" markerEnd="url(#compile-arrow)" />

          <rect x="156" y="66" width="46" height="84" fill="#fff" stroke="#0b6b5f" />
          <text x="179" y="110" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="9" fill="#0f1b24">AND</text>
          <path d="M202 108 H226" fill="none" stroke="#7d8b91" markerEnd="url(#compile-arrow)" />
          <text x="230" y="111" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">Y</text>
        </svg>
      </div>

      <span className={`compile-arrow${stage >= 2 ? " lit" : ""}`}>
        <ArrowRight size={14} />
      </span>

      <div className={`compile-step${stage === 2 ? " active" : ""}`}>
        <span className="compile-label">DNA</span>
        <svg viewBox="0 0 220 220" className="plasmid-mini">
          <circle cx="110" cy="110" r="76" fill="none" stroke="#d5dddf" strokeWidth="1" />
          <circle cx="110" cy="110" r="76" fill="none" stroke="#0b6b5f" strokeWidth="14" strokeDasharray="116 361" transform="rotate(-90 110 110)" />
          <circle cx="110" cy="110" r="76" fill="none" stroke="#1c8fa3" strokeWidth="14" strokeDasharray="96 381" transform="rotate(30 110 110)" />
          <circle cx="110" cy="110" r="76" fill="none" stroke="#a86417" strokeWidth="14" strokeDasharray="61 416" transform="rotate(130 110 110)" />
          <circle cx="110" cy="110" r="76" fill="none" stroke="#6d4c9a" strokeWidth="14" strokeDasharray="61 416" transform="rotate(195 110 110)" />
          <circle cx="110" cy="110" r="76" fill="none" stroke="#2f8f5b" strokeWidth="14" strokeDasharray="91 386" transform="rotate(260 110 110)" />
          <circle cx="110" cy="110" r="60" fill="none" stroke="#e3e9e7" strokeWidth="1" />
          <text x="110" y="104" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="8" fill="#617077">plasmid</text>
          <text x="110" y="118" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="7" fill="#9aa7ab">10.6 kb</text>

        </svg>
        <p className="pr-plasmid-caption">Daily clock · week counter · NOT · AND · RFP</p>
      </div>
    </div>
  );
}

function RecombinaseRegister() {
  const [state, setState] = useState(0);
  const [lastAction, setLastAction] = useState("reverse");

  useEffect(() => {
    const id = window.setInterval(() => {
      setState((current) => (current ? 0 : 1));
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setLastAction(state ? "write" : "reverse");
  }, [state]);

  const write = () => {
    setState(1);
    setLastAction("write");
  };
  const reverse = () => {
    setState(0);
    setLastAction("reverse");
  };

  const leftSite = state ? "attL" : "attB";
  const rightSite = state ? "attR" : "attP";

  return (
    <div className="pr-register">
      <svg
        viewBox="0 0 600 224"
        className="pr-register-svg"
        role="img"
        aria-label={`One-bit cold register in state ${state}. Attachment sites are ${leftSite} and ${rightSite}.`}
      >
        <rect
          x="492"
          y="10"
          width="90"
          height="26"
          rx="2"
          fill={state ? "#e5f1ed" : "#f8f0e3"}
          stroke={state ? "#0b6b5f" : "#a86417"}
        />
        <text
          x="537"
          y="27"
          textAnchor="middle"
          fontFamily="IBM Plex Mono"
          fontSize="14"
          fill={state ? "#0b6b5f" : "#a86417"}
        >
          STATE {state}
        </text>

        <line x1="16" y1="140" x2="584" y2="140" stroke="#b9c4c7" strokeWidth="2" />

        <rect x="28" y="122" width="66" height="36" rx="2" fill="#e5f1ed" stroke="#0b6b5f" />
        <text x="61" y="145" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="13" fill="#0b6b5f">
          P_state
        </text>

        <rect x="104" y="118" width="48" height="44" rx="2" fill="#ffffff" stroke="#0b6b5f" strokeDasharray="4 3" />
        <text x="128" y="110" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="16" fill="#0b6b5f">
          {leftSite}
        </text>

        <rect x="152" y="118" width="272" height="44" rx="4" fill="#f5f7f6" stroke="#b9c4c7" />

        <g transform="translate(288 140)">
          <g className={`pr-term${state ? " flipped" : ""}`}>
            <rect x="-46" y="-16" width="92" height="32" rx="2" fill="#f8f0e3" stroke="#a86417" />
            <rect x="-34" y="-3" width="20" height="6" fill="#a86417" />
            <path d="M-18,-8 L14,0 L-18,8 Z" fill="#a86417" />
          </g>
        </g>

        <rect x="424" y="118" width="48" height="44" rx="2" fill="#ffffff" stroke="#0b6b5f" strokeDasharray="4 3" />
        <text x="448" y="110" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="16" fill="#0b6b5f">
          {rightSite}
        </text>

        <rect x="490" y="122" width="82" height="36" rx="2" fill="#ffffff" stroke="#b9c4c7" />
        <text x="531" y="145" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="13" fill="#0f1b24">
          reporter
        </text>

        <line
          x1="34"
          y1="204"
          x2={state ? "500" : "268"}
          y2="204"
          stroke={state ? "#0b6b5f" : "#a33b4e"}
          strokeWidth="1.4"
          strokeDasharray="4 3"
        />
        <g transform="translate(38 204)">
          <g className={`pr-rnap${state ? " passing" : " blocked"}`}>
            <circle r="10" cx="8" cy="0" fill="#1d4e89" />
          </g>
        </g>

        {state ? null : (
          <line x1="288" y1="194" x2="288" y2="214" stroke="#a33b4e" strokeWidth="2" />
        )}
      </svg>

      <div className="pr-register-controls">
        <button
          type="button"
          className={`pr-register-button${lastAction === "write" ? " active" : ""}`}
          onClick={write}
        >
          Integrase · write
        </button>
        <button
          type="button"
          className={`pr-register-button pr-register-reverse${lastAction === "reverse" ? " active" : ""}`}
          onClick={reverse}
        >
          Integrase + excisionase · reverse
        </button>
      </div>

      <p className="pr-register-status" aria-live="polite">
        <strong>State {state}.</strong>{" "}
        {state
          ? "The terminator is inverted and transcription reads through to the reporter."
          : "The terminator blocks the transcript before the reporter."}
      </p>
    </div>
  );
}

function RepressilatorRing() {
  const nodes = [
    { id: "LacI", x: 210, y: 78, color: "#0b6b5f" },
    { id: "TetR", x: 322, y: 272, color: "#a86417" },
    { id: "cI", x: 98, y: 272, color: "#6d4c9a" },
  ];

  return (
    <svg viewBox="0 0 420 420" className="pr-ring-svg" role="img" aria-label="A ring of three repressors: LacI represses TetR, TetR represses cI, and cI represses LacI.">
      <defs>
        <marker id="pr-inhibit" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
          <path d="M1,1 L1,9" stroke="#0b6b5f" strokeWidth="1.8" />
        </marker>
      </defs>

      <circle cx="210" cy="210" r="132" fill="none" stroke="#e3e9e7" strokeWidth="1" />
      <circle
        cx="210"
        cy="210"
        r="132"
        fill="none"
        stroke="#0b6b5f"
        strokeWidth="1.2"
        strokeDasharray="20 42"
        opacity="0.55"
        className="pr-ring-orbit"
      />

      <path d="M238 92 Q 318 170 332 248" fill="none" stroke="#0b6b5f" strokeWidth="1.4" markerEnd="url(#pr-inhibit)" />
      <path d="M300 294 Q 210 334 120 294" fill="none" stroke="#0b6b5f" strokeWidth="1.4" markerEnd="url(#pr-inhibit)" />
      <path d="M88 250 Q 100 148 184 92" fill="none" stroke="#0b6b5f" strokeWidth="1.4" markerEnd="url(#pr-inhibit)" />

      {nodes.map((node) => (
        <g key={node.id} className="pr-ring-node">
          <circle cx={node.x} cy={node.y} r="32" fill="#ffffff" stroke={node.color} strokeWidth="2" />
          <text
            x={node.x}
            y={node.y + 3}
            textAnchor="middle"
            fontFamily="IBM Plex Mono"
            fontSize="12"
            fill="#0f1b24"
          >
            {node.id}
          </text>
        </g>
      ))}

      <text x="210" y="198" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="11" fill="#617077">
        period
      </text>
      <text x="210" y="228" textAnchor="middle" fontFamily="Source Serif 4, Georgia, serif" fontSize="28" fill="#0f1b24">
        150.5 min
      </text>
    </svg>
  );
}

const DEGRONS = [
  {
    id: "none",
    label: "No tag",
    period: 150.5,
    loss: "dilution",
    color: "#0b6b5f",
  },
  {
    id: "ssrA",
    label: "ssrA-LAA",
    period: 103.5,
    loss: "dilution + ClpXP",
    color: "#a86417",
  },
  {
    id: "laa2",
    label: "LAA-LAA",
    period: 35.5,
    loss: "dilution + ClpXP",
    color: "#6d4c9a",
  },
];

const TRACE_MINUTES = 300;

function tracePath(values) {
  const points = [];
  const last = values.length - 1;
  for (let i = 0; i <= last; i += 1) {
    const x = 44 + (i / last) * 548;
    const y = 140 - values[i] * 100;
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

function DegronTuner() {
  const [selected, setSelected] = useState(0);
  const active = DEGRONS[selected];

  return (
    <div className="pr-degron">
      <div className="pr-degron-tabs" role="tablist" aria-label="Degradation tag">
        {DEGRONS.map((degron, index) => (
          <button
            key={degron.id}
            type="button"
            role="tab"
            aria-selected={index === selected}
            className={`pr-degron-tab${index === selected ? " active" : ""}`}
            style={{ "--tag-color": degron.color }}
            onClick={() => setSelected(index)}
          >
            <span>{degron.label}</span>
            <b>{degron.period} min</b>
          </button>
        ))}
      </div>

      <svg
        viewBox="0 0 640 190"
        className="pr-degron-svg"
        role="img"
        aria-label={`Schematic clock trace for ${active.label}, period ${active.period} minutes`}
      >
        <line x1="44" y1="92" x2="592" y2="92" stroke="#e3e9e7" />
        {[0, 100, 200, 300].map((minute) => {
          const x = 44 + (minute / TRACE_MINUTES) * 548;
          return (
            <g key={minute}>
              <line x1={x} y1="28" x2={x} y2="150" stroke="#eef2f1" />
              <text x={x} y="168" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="13" fill="#617077">
                {minute}
              </text>
            </g>
          );
        })}
        {DEGRONS.map((degron, index) => (
          <path
            key={degron.id}
            d={tracePath(CLOCK_TRACE_DATA[degron.id])}
            fill="none"
            stroke={degron.color}
            strokeWidth={index === selected ? 2.2 : 1}
            opacity={index === selected ? 1 : 0.16}
          />
        ))}
        <text x="44" y="18" fontFamily="IBM Plex Mono" fontSize="13" fill="#617077">
          normalized clock
        </text>
        <text x="592" y="184" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="13" fill="#617077">
          time (min)
        </text>
      </svg>

      <div className="pr-degron-readout">
        <div>
          <span>period</span>
          <strong>{active.period} min</strong>
        </div>
        <div>
          <span>protein loss</span>
          <strong>{active.loss}</strong>
        </div>
      </div>
    </div>
  );
}

function ringPoint(cx, cy, r, angle) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function ringArc(cx, cy, r, start, end) {
  const from = ringPoint(cx, cy, r, start);
  const to = ringPoint(cx, cy, r, end);
  const large = (end - start + 360) % 360 > 180 ? 1 : 0;
  return `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

function ClockFigure() {
  const [selected, setSelected] = useState(0);
  const active = DEGRONS[selected];
  const cx = 170;
  const cy = 140;
  const r = 90;
  const nodes = [
    { name: "LacI", angle: -90, color: "#0b6b5f" },
    { name: "TetR", angle: 30, color: "#a86417" },
    { name: "cI", angle: 150, color: "#6d4c9a" },
  ];
  const nodesByAngle = nodes.reduce((acc, node) => {
    const point = ringPoint(cx, cy, r, node.angle);
    acc.push({ ...node, ...point });
    return acc;
  }, []);
  const periodX = 28 + (Math.min(active.period, 300) / 300) * 300;
  const pulseDuration = Math.max(1.6, active.period / 40);
  const pulseOffset = pulseDuration / 3;

  return (
    <div className="pr-clock-figure">
      <div className="pr-clock-tabs" role="tablist" aria-label="Degradation tag">
        {DEGRONS.map((degron, index) => (
          <button
            key={degron.id}
            type="button"
            role="tab"
            aria-selected={index === selected}
            className={`pr-clock-tab${index === selected ? " active" : ""}`}
            style={{ "--tag-color": degron.color }}
            onClick={() => setSelected(index)}
          >
            <span>{degron.label}</span>
            <b>{degron.period} min</b>
          </button>
        ))}
      </div>

      <div className="pr-clock-body">
        <svg viewBox="0 0 340 280" className="pr-clock-ring" role="img" aria-label={`Repressilator ring with ${active.label}; period ${active.period} minutes.`}>
          <defs>
            {nodesByAngle.map((node, index) => (
              <marker
                key={node.name}
                id={`pr-clock-inhibit-${index}`}
                markerWidth="8"
                markerHeight="8"
                refX="5"
                refY="4"
                orient="auto"
              >
                <path d="M1,1 L1,7" stroke={node.color} strokeWidth="1.6" />
              </marker>
            ))}
          </defs>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e3e9e7" strokeWidth="1" />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={active.color} strokeWidth="1" strokeDasharray="2 10" opacity="0.45" />
          {nodesByAngle.map((node, index) => {
            const next = nodesByAngle[(index + 1) % nodesByAngle.length];
            return (
              <path
                key={`${node.name}-${active.id}-arc`}
                d={ringArc(cx, cy, r, node.angle + 20, next.angle - 20)}
                fill="none"
                stroke={node.color}
                strokeWidth="1.5"
                markerEnd={`url(#pr-clock-inhibit-${index})`}
                opacity="0.35"
              >
                <animate
                  attributeName="opacity"
                  values="0.35;1;0.35"
                  keyTimes="0;0.5;1"
                  dur={`${pulseDuration}s`}
                  begin={`${index * pulseOffset}s`}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="stroke-width"
                  values="1.5;2.8;1.5"
                  keyTimes="0;0.5;1"
                  dur={`${pulseDuration}s`}
                  begin={`${index * pulseOffset}s`}
                  repeatCount="indefinite"
                />
              </path>
            );
          })}
          {nodesByAngle.map((node) => (
            <g key={node.name}>
              <circle cx={node.x} cy={node.y} r="31" fill="#ffffff" stroke={node.color} strokeWidth="2" />
              <text x={node.x} y={node.y + 4} textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="12" fill="#0f1b24">
                {node.name}
              </text>
            </g>
          ))}
          <text x={cx} y={cy - 12} textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">
            period
          </text>
          <text x={cx} y={cy + 16} textAnchor="middle" fontFamily="Source Serif 4, Georgia, serif" fontSize="26" fill="#0f1b24">
            {active.period} min
          </text>
          <text x={cx} y={cy + 34} textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="9" fill={active.color}>
            {active.label}
          </text>
        </svg>

        <svg viewBox="0 0 360 150" className="pr-clock-trace" role="img" aria-label={`Clock trace for ${active.label}.`}>
          <line x1="28" y1="108" x2="328" y2="108" stroke="#dfe5e2" />
          <line x1="28" y1="24" x2="28" y2="108" stroke="#dfe5e2" />
          {DEGRONS.map((degron) => (
            <path
              key={degron.id}
              d={CLOCK_TRACE_DATA[degron.id]
                .map((value, index) => {
                  const x = 28 + (index / (CLOCK_TRACE_DATA[degron.id].length - 1)) * 300;
                  const y = 108 - value * 68;
                  return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(" ")}
              fill="none"
              stroke={degron.color}
              strokeWidth={degron.id === active.id ? 2 : 1}
              opacity={degron.id === active.id ? 1 : 0.12}
            />
          ))}
          <line x1={periodX} y1="24" x2={periodX} y2="108" stroke={active.color} strokeDasharray="3 3" opacity="0.6" />
          <line x1="28" y1="16" x2={periodX} y2="16" stroke="#9aaba6" />
          <line x1="28" y1="13" x2="28" y2="19" stroke="#9aaba6" />
          <line x1={periodX} y1="13" x2={periodX} y2="19" stroke="#9aaba6" />
          <text x={(28 + periodX) / 2} y="11" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">
            one period
          </text>
          <text x="28" y="126" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">0</text>
          <text x="328" y="126" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">300 min</text>
          <text x="328" y="30" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="9" fill="#617077">protein</text>
        </svg>
      </div>
    </div>
  );
}

function VisionSection() {
  return (
    <div className="pr-vision">
      <p className="pr-vision-lead">
        A compiler can only use characterized parts, so the library sets the ceiling. Genomic mining
        found 16 orthogonal TetR-family pairs among 73 homologs, with a theoretical ceiling near 130.
        RNA regulators and CRISPRi extend the vocabulary, but every pair has to be measured against
        the rest.
      </p>
      <div className="pr-vision-grid">
        <div className="pr-vision-item">
          <h3>TetR orthologs</h3>
          <p>16 characterized pairs, including TetR, PhlF, SrpR, AmtR and QacR.</p>
        </div>
        <div className="pr-vision-item">
          <h3>Engineered variants</h3>
          <p>New DNA-binding and operator variants must be screened for cross-talk.</p>
        </div>
        <div className="pr-vision-item">
          <h3>RNA regulators</h3>
          <p>26 validated toehold switches from an in silico library of 144.</p>
        </div>
        <div className="pr-vision-item">
          <h3>CRISPRi</h3>
          <p>Guide RNAs address many targets, but a shared dCas9 pool limits multiplexing.</p>
        </div>
      </div>
      <p className="pr-vision-source">
        Sources:{" "}
        <a href="https://doi.org/10.1038/nchembio.1411" target="_blank" rel="noreferrer">Stanton et al. 2014</a>,{" "}
        <a href="https://doi.org/10.1016/j.cell.2014.10.002" target="_blank" rel="noreferrer">Green et al. 2014</a>,{" "}
        <a href="https://doi.org/10.1038/nchembio.1750" target="_blank" rel="noreferrer">Chappell et al. 2015</a>,{" "}
        <a href="https://doi.org/10.1016/j.cell.2013.02.022" target="_blank" rel="noreferrer">Qi et al. 2013</a>,{" "}
        <a href="https://doi.org/10.1093/nar/gky884" target="_blank" rel="noreferrer">Zhang &amp; Voigt 2018</a>.
      </p>
    </div>
  );
}

function CellIllustration() {
  return (
    <figure className="cell-figure">
      <div className="cell-image-wrap">
        <img
          src={`${import.meta.env.BASE_URL}prokaryote-cell.svg`}
          className="cell-image"
          alt="A prokaryotic cell with its membrane, nucleoid, ribosomes and flagellum"
        />
      </div>
    </figure>
  );
}

export default function Primer({ onOpen }) {
  return (
    <main className="primer pr-page">
      <section className="pr-hero">
        <div className="pr-hero-copy">
          <h1>How a cell computes</h1>
          <p className="pr-hero-lead">
            SYNAPSE compiles a program written in Python into a genetic circuit. Sensors read
            molecules, repressors evaluate logic, recombinases store bits, and an oscillator keeps
            time. The workbench simulates the design and drafts a representative DNA construct.
          </p>
          <div className="pr-hero-actions">
            <button type="button" className="run-button" onClick={onOpen}>
              Open the workbench <ArrowRight size={15} />
            </button>
          </div>
        </div>
        <div className="pr-hero-side">
          <div className="pr-hero-plate">
            <CellIllustration />
          </div>
        </div>
      </section>

      <Section id="library" title="Toward thousands of orthogonal repressors">
        <VisionSection />
      </Section>

      <Section
        id="sense"
        index="01"
        kicker="Sensing"
        title="A sensor couples one molecule to one promoter"
        standfirst="A small molecule changes operator occupancy, and RNA polymerase either reaches the promoter or does not."
      >
        <div className="pr-split">
          <div className="pr-prose">
            <p className="pr-lede">
              IPTG binds LacI and releases it from the operator O1, so RNA polymerase reaches the lac
              promoter and the reporter is made. Remove IPTG and LacI binds again.
            </p>
            <p>
              The same pattern covers inducers, metabolites and environmental signals: the promoter
              reads the signal as a threshold.
            </p>
          </div>
          <Panel title="IPTG sensor">
            <SensorAnimation />
          </Panel>
        </div>
      </Section>

      <Section
        id="logic"
        index="02"
        kicker="Logic"
        title="Repressors compute, and one gate family is enough"
        standfirst="A repressor promoter is a NOT gate, and two operators on one promoter make NOR."
      >
        <div className="pr-wide-body">
          <GateExplorer />
        </div>
      </Section>

      <Section
        id="memory"
        index="03"
        kicker="Memory"
        title="A cold register stores the bit in DNA"
        standfirst="A site-specific recombinase flips a DNA segment, the orientation holds the bit, and the change is inherited."
      >
        <div className="pr-split">
          <div className="pr-prose">
            <p className="pr-lede">
              A recombinase inverts the DNA between attB and attP, and the orientation is the bit.
              Integrase writes attL and attR; integrase with an excisionase reverses the reaction.
            </p>
            <p>
              The change is part of the chromosome, so it survives dilution and division. A counter
              chains the registers, and N stages divide the clock by 2<sup>N</sup>.
            </p>
          </div>
          <Panel title="1-bit cold register">
            <RecombinaseRegister />
          </Panel>
        </div>
      </Section>

      <Section id="clock" title="Repressors keep time, and tags set the pace">
        <div className="pr-prose pr-prose-wide">
          <p className="pr-lede">
            A ring of repressors can form a clock: each protein shuts off the next, so no steady
            level is stable and the pattern travels around the ring. The period emerges from
            production, cooperativity and degradation. The figure uses LacI, TetR and cI as one
            example.
          </p>
          <p>
            A degradation tag sets how long each protein survives. A stronger tag shortens the
            period without rebuilding the oscillator.
          </p>
        </div>
        <ClockFigure />
      </Section>

      <Section
        id="conditions"
        title="Promoters check conditions against thresholds"
      >
        <div className="pr-split pr-condition-split">
          <div className="pr-prose">
            <p className="pr-lede">
              Any input signal can be read by a promoter. The promoter compares the level with a
              threshold K. A low-K promoter switches on earlier, and a high-K promoter switches on
              later. A repressor inverts the test, and AND, OR and NOT combine several tests into one
              condition.
            </p>

            <div className="pr-code">
              <div className="pr-code-row">
                <code>above(signal, 0.1)</code>
                <span>Level test at promoter K = 0.1.</span>
              </div>
              <div className="pr-code-row">
                <code>during(signal, 0.2, 0.5)</code>
                <span>Window between two promoter thresholds.</span>
              </div>
            </div>
          </div>

          <div className="pr-demo">
            <div className="pr-demo-head">
              <h3>Signal and promoter threshold</h3>
            </div>
            <PromoterPicker />
          </div>
        </div>
      </Section>

      <Section
        id="compile"
        index="07"
        kicker="Assembly"
        title="A program becomes a netlist, then DNA"
        standfirst="The compiler turns conditions into promoter thresholds, reduces the logic to a NOT/AND netlist, and assembles cassettes on a backbone."
      >
        <div className="pr-wide-body">
          <CompileAnimation />
        </div>
      </Section>

      <section className="pr-close">
        <div>
          <h2>Compile a program, simulate it, and read the construct.</h2>
        </div>
        <button type="button" className="run-button" onClick={onOpen}>
          Open the workbench <ArrowRight size={15} />
        </button>
      </section>
    </main>
  );
}

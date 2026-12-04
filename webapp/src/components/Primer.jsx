import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

const NOR_STATES = [
  { a: 0, b: 0, out: 1 },
  { a: 1, b: 0, out: 0 },
  { a: 0, b: 1, out: 0 },
  { a: 1, b: 1, out: 0 },
];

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

const CLOCK_TRACES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((phase) => {
  const points = [];
  for (let step = 0; step <= 60; step += 1) {
    const u = step / 60;
    const x = 300 + u * 290;
    const y = 95 - Math.sin(u * 2 * Math.PI + phase) * 38;
    points.push(`${x},${y}`);
  }
  return `M${points.join(" L")}`;
});

function bitsOf(value, width) {
  return Array.from({ length: width }, (_, index) => (value >> (width - 1 - index)) & 1);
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

  const clock = Math.sin(time * 2 * Math.PI);
  const tetR = Math.sin(time * 2 * Math.PI + (2 * Math.PI) / 3);
  const lacI = Math.sin(time * 2 * Math.PI + (4 * Math.PI) / 3);
  const phaseOn = clock > 0.25;
  const enable = time > 0.15 && time < 0.8;
  const output = phaseOn && enable;
  const markerX = 120 + time * 400;
  const currentY = 95 - clock * 38;

  return (
    <div className="stage clock-stage" aria-hidden="true">
      <span className="stage-tag">repressilator · phase check</span>
      <svg viewBox="0 0 620 330" className="clock-svg">
        <text x="20" y="20" fontFamily="IBM Plex Mono" fontSize="7" fill="#617077">gene circuit</text>
        {[
          { rep: "LacI", promoter: "P_lac", gene: "TetR", value: (lacI + 1) / 2 },
          { rep: "TetR", promoter: "P_tet", gene: "cI", value: (tetR + 1) / 2 },
          { rep: "cI", promoter: "P_R", gene: "LacI", value: (clock + 1) / 2 },
        ].map((row, index) => (
          <g key={row.gene} transform={`translate(20 ${34 + index * 54})`}>
            <text x="0" y="14" fontFamily="IBM Plex Mono" fontSize="7" fill="#a33b4e">{row.rep} ⊣</text>
            <rect x="54" y="0" width="48" height="22" fill="#e5f1ed" stroke="#0b6b5f" />
            <text x="78" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="7" fill="#0b6b5f">{row.promoter}</text>
            <rect x="102" y="0" width="18" height="22" fill="#fff" stroke="#c7d0ce" strokeDasharray="2 2" />
            <text x="111" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="6" fill="#617077">O</text>
            <rect x="120" y="0" width="64" height="22" fill="#f5f7f6" stroke="#c7d0ce" />
            <text x="152" y="14" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="7" fill="#0f1b24">{row.gene}</text>
            <rect x="54" y="26" width="48" height="4" fill="#e3e9e7" />
            <rect x="54" y="26" width={48 * row.value} height="4" fill="#0b6b5f" />
          </g>
        ))}

        <line x1="300" y1="150" x2="590" y2="150" stroke="#d5dddf" />
        <line x1="300" y1="30" x2="300" y2="150" stroke="#d5dddf" />
        <line x1="300" y1={95 - 0.25 * 38} x2="590" y2={95 - 0.25 * 38} stroke="#a86417" strokeDasharray="3 3" />
        <text x="594" y={95 - 0.25 * 38 + 3} fontFamily="IBM Plex Mono" fontSize="7" fill="#a86417">K</text>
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
        <text x="300" y="166" fontFamily="IBM Plex Mono" fontSize="7" fill="#617077">one clock period</text>
        <text x="300" y="26" fontFamily="IBM Plex Mono" fontSize="7" fill="#0b6b5f">cI (clock)</text>

        <text x="20" y="212" fontFamily="IBM Plex Mono" fontSize="7" fill="#617077">clock &gt; K</text>
        {Array.from({ length: 50 }, (_, index) => {
          const u = index / 50;
          const on = Math.sin(u * 2 * Math.PI) > 0.25;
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

        <text x="20" y="240" fontFamily="IBM Plex Mono" fontSize="7" fill="#617077">enable</text>
        <rect x="120" y="233" width="400" height="9" fill="#e3e9e7" />
        <rect x="180" y="233" width="260" height="9" fill="#a86417" opacity="0.55" />
        <line x1={markerX} y1="230" x2={markerX} y2="245" stroke="#1d4e89" strokeWidth="0.8" />

        <line x1="545" y1="238" x2="545" y2="270" stroke="#c7d0ce" strokeDasharray="3 3" />
        <circle cx="545" cy="281" r="8" fill={output ? "#2f8f5b" : "#d5dddf"} />
        <text x="558" y="284" fontFamily="IBM Plex Mono" fontSize="7" fill="#617077">AND → GFP</text>
        <text x="120" y="284" fontFamily="IBM Plex Mono" fontSize="7" fill={output ? "#2f8f5b" : "#617077"}>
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

  const response = (u) => {
    const x = Math.max(0, Math.min(1, Math.sin(u * 2 * Math.PI)));
    const activation = x ** n / (low ** n + x ** n);
    const repression = high ** n / (high ** n + x ** n);
    return activation * repression;
  };

  const clockPath = Array.from({ length: 81 }, (_, index) => {
    const u = index / 80;
    return `${40 + u * 560},${80 - Math.sin(u * 2 * Math.PI) * 45}`;
  }).join(" L");
  const outputPath = Array.from({ length: 81 }, (_, index) => {
    const u = index / 80;
    return `${40 + u * 560},${225 - response(u) * 38}`;
  }).join(" L");
  const clockNow = Math.sin(time * 2 * Math.PI);
  const outputNow = response(time);
  const playhead = 40 + time * 560;

  return (
    <div className="promoter-picker">
      <span className="stage-tag">promoter choice = threshold choice</span>
      <svg viewBox="0 0 620 270" className="picker-svg">
        <rect x="40" y="30" width="560" height="105" fill="#fbfcfc" />
        {Array.from({ length: 60 }, (_, index) => {
          const u = index / 60;
          return response(u) > 0.5 ? (
            <rect key={u} x={40 + u * 560} y="30" width="9.4" height="105" fill="#0b6b5f" opacity="0.07" />
          ) : null;
        })}
        <line x1="40" y1="80" x2="600" y2="80" stroke="#d5dddf" />
        <line x1="40" y1="25" x2="40" y2="135" stroke="#d5dddf" />
        <line x1="40" y1={80 - low * 45} x2="600" y2={80 - low * 45} stroke="#a86417" strokeDasharray="3 3" />
        <line x1="40" y1={80 - high * 45} x2="600" y2={80 - high * 45} stroke="#1d4e89" strokeDasharray="3 3" />
        <text x="604" y={80 - low * 45 + 3} fontFamily="IBM Plex Mono" fontSize="7" fill="#a86417">K_low</text>
        <text x="604" y={80 - high * 45 + 3} fontFamily="IBM Plex Mono" fontSize="7" fill="#1d4e89">K_high</text>
        <path d={`M${clockPath}`} fill="none" stroke="#0b6b5f" strokeWidth="1.7" />
        <line x1={playhead} y1="25" x2={playhead} y2="135" stroke="#1d4e89" strokeWidth="0.8" />
        <circle cx={playhead} cy={80 - clockNow * 45} r="3" fill="#0b6b5f" />
        <text x="40" y="19" fontFamily="IBM Plex Mono" fontSize="7" fill="#0b6b5f">clock protein</text>

        <line x1="40" y1="225" x2="600" y2="225" stroke="#d5dddf" />
        <line x1="40" y1="225" x2="40" y2="180" stroke="#d5dddf" />
        <line x1="40" y1={225 - 0.5 * 38} x2="600" y2={225 - 0.5 * 38} stroke="#a86417" strokeDasharray="3 3" />
        <path d={`M${outputPath}`} fill="none" stroke="#a86417" strokeWidth="1.7" />
        <line x1={playhead} y1="180" x2={playhead} y2="225" stroke="#1d4e89" strokeWidth="0.8" />
        <circle cx={playhead} cy={225 - outputNow * 38} r="3" fill="#a86417" />
        <text x="40" y="174" fontFamily="IBM Plex Mono" fontSize="7" fill="#a86417">promoter output</text>
        <text x="604" y={225 - 0.5 * 38 + 3} fontFamily="IBM Plex Mono" fontSize="7" fill="#a86417">0.5</text>
        <text x="500" y="258" fontFamily="IBM Plex Mono" fontSize="7" fill={outputNow > 0.5 ? "#2f8f5b" : "#617077"}>
          {outputNow > 0.5 ? "window open" : "window closed"}
        </text>
      </svg>

      <div className="picker-controls">
        <label>
          <span>K_low</span>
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
          <span>K_high</span>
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
      <span className="stage-caption">low-K promoter activates, high-K promoter represses; AND them for a window</span>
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

          <text x="110" y="20" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="7" fill="#0b6b5f">CLK daily</text>
          <text x="196" y="58" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="7" fill="#1c8fa3">CLK weekly</text>
          <text x="196" y="170" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="7" fill="#a86417">NOT</text>
          <text x="110" y="208" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="7" fill="#6d4c9a">AND</text>
          <text x="24" y="170" textAnchor="start" fontFamily="IBM Plex Mono" fontSize="7" fill="#2f8f5b">RFP</text>
        </svg>
      </div>
    </div>
  );
}

function Concept({ id, title, text, children, reverse, wide }) {
  return (
    <section id={id} className={`concept${reverse ? " reverse" : ""}${wide ? " wide" : ""}`}>
      <div className="concept-copy">
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="concept-stage">{children}</div>
    </section>
  );
}

function VisionSection() {
  return (
    <section className="primer-vision">
      <div className="primer-vision-copy">
        <h2>Toward thousands of orthogonal repressors</h2>
        <p>
          Today&apos;s compilers draw on a small characterized set. Genomic mining found 16 orthogonal
          TetR-family pairs among 73 homologs, with a theoretical ceiling near 130; RNA regulators and
          CRISPRi extend the vocabulary further. The bottleneck is measurement, not sequence space.
        </p>
      </div>
      <div className="primer-vision-grid">
        <div className="primer-vision-item">
          <h3>TetR orthologs</h3>
          <p>16 characterized pairs, including TetR, PhlF, SrpR, AmtR and QacR, distributed through the iGEM Registry.</p>
        </div>
        <div className="primer-vision-item">
          <h3>Engineered variants</h3>
          <p>DNA-binding-domain and operator variants expand the set, but each new pair must be screened against the library.</p>
        </div>
        <div className="primer-vision-item">
          <h3>RNA regulators</h3>
          <p>26 validated toehold switches from an in silico library of 144; STARs add small RNA activators.</p>
        </div>
        <div className="primer-vision-item">
          <h3>CRISPRi</h3>
          <p>Guide RNAs could address thousands of targets, but a shared dCas9 pool limits multiplexing in one cell.</p>
        </div>
      </div>
      <p className="primer-vision-source">
        Sources:{" "}
        <a href="https://doi.org/10.1038/nchembio.1411" target="_blank" rel="noreferrer">Stanton et al. 2014</a>,{" "}
        <a href="https://doi.org/10.1016/j.cell.2014.10.002" target="_blank" rel="noreferrer">Green et al. 2014</a>,{" "}
        <a href="https://doi.org/10.1038/nchembio.1750" target="_blank" rel="noreferrer">Chappell et al. 2015</a>,{" "}
        <a href="https://doi.org/10.1016/j.cell.2013.02.022" target="_blank" rel="noreferrer">Qi et al. 2013</a>,{" "}
        <a href="https://doi.org/10.1093/nar/gky884" target="_blank" rel="noreferrer">Zhang &amp; Voigt 2018</a>.
      </p>
    </section>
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
    <main className="primer">
      <div className="primer-top">
        <div className="primer-wordmark">
          <strong>SYNAPSE</strong>
        </div>
        <div className="primer-top-actions">
          <button type="button" className="run-button" onClick={onOpen}>
            Open the workbench <ArrowRight size={15} />
          </button>
        </div>
      </div>

      <section className="primer-hero">
        <div>
          <h1>How a cell computes</h1>
          <p>SYNAPSE compiles genetic circuits written in Python into logic, analog, clock and memory designs, simulates them, and assembles a representative DNA construct.</p>
          <button type="button" className="run-button" onClick={onOpen}>
            Open the workbench <ArrowRight size={15} />
          </button>
        </div>
        <div className="primer-hero-side">
          <CellIllustration />
        </div>
      </section>

      <VisionSection />

      <Concept
        id="sense"
        title="Sensors switch promoters"
        text="A molecule binds one protein. That protein lets go of an operator, RNA polymerase gets access, and the gene turns on."
      >
        <SensorAnimation />
      </Concept>

      <Concept
        id="logic"
        title="Repressors compute"
        text="A repressor promoter is a NOT gate; two operators on one promoter make NOR. Every other operation is a composition of those inversions, so the compiler can build the whole set from one characterized gate family."
        wide
      >
        <GateExplorer />
      </Concept>

      <Concept
        id="time"
        title="Clocks and phase"
        text="An oscillator makes a protein rise and fall. A promoter whose K matches the level at the chosen phase turns that into a threshold; two promoters with K_low and K_high bracket a window."
        wide
      >
        <div className="phase-merge">
          <ClockAnimation />
          <PromoterPicker />
        </div>
      </Concept>

      <Concept
        id="compile"
        title="Big circuits compile in three steps"
        text="Every circuit compiles the same way: conditions become promoter thresholds, the logic is reduced to a NOR/NOT netlist, and the parts are assembled into DNA. Phase is read as a clock protein crossing K, not as a number."
        wide
      >
        <CompileAnimation />
      </Concept>

    </main>
  );
}

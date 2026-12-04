import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { evaluateAnalog } from "../lib/analog";

function curveData(curve) {
  return curve.x.map((x, index) => ({
    x,
    actual: curve.y[index],
    ideal: curve.ideal ? curve.ideal[index] : undefined,
  }));
}

export default function ResponseView({ result }) {
  if (result.mode !== "analog") return null;
  const m = result.metrics;
  const curves = Object.values(result.curves);

  return (
    <div className="response-view">
      <div className="section-head">
        <div>
          <h3>Steady-state transfer functions</h3>
          <p>
            One input is swept from 0 to 100 a.u.; the others are held at their midpoints. The dashed line is the
            ideal arithmetic response where one exists.
          </p>
        </div>
        <span className="mono-pill">{m.output_label}</span>
      </div>

      <div className="metric-grid compact-grid">
        <Metric label="Output" value={m.output_label} mono />
        <Metric label="Range" value={`${m.out_min.toFixed(1)}–${m.out_max.toFixed(1)} a.u.`} />
        <Metric label="Arithmetic R²" value={m.linearity_r2 === null ? "—" : m.linearity_r2.toFixed(3)} />
        <Metric label="Operations" value={m.operations} />
      </div>

      <AnalogLive result={result} />

      <div className="chart-grid">
        {curves.map((curve) => (
          <CurveCard key={curve.name} curve={curve} />
        ))}
      </div>

      <div className="section-head compact">
        <div>
          <h3>Two-input response surface</h3>
          <p>
            The compiled transfer function over the full input plane. Hover a cell to read the steady-state output.
          </p>
        </div>
      </div>
      {result.surface ? <Heatmap surface={result.surface} /> : (
        <div className="note-panel">
          A response surface requires at least two inputs. This design has one input, so only the transfer curve is
          shown.
        </div>
      )}

      <div className="source-note">
        <strong>Model basis.</strong> Analog arithmetic and log-domain operations follow Daniel et al.,{" "}
        <em>Nature</em> 2013 (doi:10.1038/nature12148). Tunable Hill responses follow Bashor et al.,{" "}
        <em>Science</em> 2019 (doi:10.1126/science.aau8287). Band detection follows Basu et al.,{" "}
        <em>Nature</em> 2005 (doi:10.1038/nature03461). These are design-level transfer functions, not fitted
        parameters.
      </div>
    </div>
  );
}

function CurveCard({ curve }) {
  const data = useMemo(() => curveData(curve), [curve]);
  return (
    <div className="chart-card">
      <div className="chart-card-head">
        <div>
          <h4>Sweep {curve.name}</h4>
          <span>others at midpoint</span>
        </div>
        <span className="mono-pill">0–100 a.u.</span>
      </div>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={data} margin={{ top: 10, right: 14, bottom: 4, left: -6 }}>
          <CartesianGrid stroke="#e7ecec" vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
            stroke="#9aa7ab"
            tickFormatter={(value) => Number(value).toFixed(0)}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
            stroke="#9aa7ab"
            width={34}
          />
          <ReferenceLine x={50} stroke="#d5dddf" strokeDasharray="2 3" />
          <Tooltip
            contentStyle={{
              fontFamily: "IBM Plex Mono",
              fontSize: 11,
              border: "1px solid #d5dddf",
              borderRadius: 0,
            }}
            formatter={(value, name) => [Number(value).toFixed(2), name === "actual" ? "compiled" : "ideal"]}
            labelFormatter={(value) => `${curve.name} = ${Number(value).toFixed(1)}`}
          />
          {curve.ideal ? (
            <Line
              type="monotone"
              dataKey="ideal"
              stroke="#a86417"
              strokeWidth={1.3}
              strokeDasharray="5 4"
              dot={false}
              name="ideal"
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="actual"
            stroke="#0b6b5f"
            strokeWidth={2.2}
            dot={false}
            name="compiled"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function heatColor(value, min, max) {
  const t = max <= min ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  const stops = [
    [237, 244, 241],
    [179, 211, 203],
    [96, 164, 148],
    [11, 107, 95],
    [8, 60, 54],
  ];
  const scaled = t * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - index;
  const a = stops[index];
  const b = stops[index + 1];
  const rgb = a.map((v, i) => Math.round(v + (b[i] - v) * frac));
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function Heatmap({ surface }) {
  const [hover, setHover] = useState(null);
  const { x, y, z, xname, yname } = surface;
  const nx = x.length;
  const ny = y.length;
  const min = Math.min(...z.flat());
  const max = Math.max(...z.flat());
  const W = 620;
  const H = 390;
  const ml = 56;
  const mr = 22;
  const mt = 22;
  const mb = 48;
  const plotW = W - ml - mr;
  const plotH = H - mt - mb;
  const cellW = plotW / nx;
  const cellH = plotH / ny;
  const hovered = hover ? z[hover.j]?.[hover.i] : null;

  const ticks = [0, 0.5, 1];

  return (
    <div className="heatmap-wrap">
      <div className="heatmap-head">
        <span>
          {xname} × {yname} → output
        </span>
        <span className="heat-readout">
          {hover && hovered !== null
            ? `${xname}=${x[hover.i].toFixed(1)} · ${yname}=${y[hover.j].toFixed(1)} · ${hovered.toFixed(2)} a.u.`
            : "hover the surface"}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="heatmap" role="img" aria-label="Two-input response surface">
        {Array.from({ length: ny }).map((_, j) =>
          Array.from({ length: nx }).map((__, i) => (
            <rect
              key={`${i}-${j}`}
              x={ml + i * cellW}
              y={mt + (ny - 1 - j) * cellH}
              width={cellW + 0.4}
              height={cellH + 0.4}
              fill={heatColor(z[j][i], min, max)}
              stroke="none"
              onMouseEnter={() => setHover({ i, j })}
              onMouseLeave={() => setHover(null)}
            />
          )),
        )}
        <rect x={ml} y={mt} width={plotW} height={plotH} fill="none" stroke="#b9c4c7" />
        {ticks.map((t) => (
          <g key={`xt-${t}`}>
            <line
              x1={ml + t * plotW}
              y1={mt + plotH}
              x2={ml + t * plotW}
              y2={mt + plotH + 5}
              stroke="#7d8b91"
            />
            <text
              x={ml + t * plotW}
              y={mt + plotH + 18}
              textAnchor="middle"
              fontFamily="IBM Plex Mono"
              fontSize="10"
              fill="#617077"
            >
              {(x[0] + t * (x[nx - 1] - x[0])).toFixed(0)}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <g key={`yt-${t}`}>
            <line
              x1={ml - 5}
              y1={mt + plotH - t * plotH}
              x2={ml}
              y2={mt + plotH - t * plotH}
              stroke="#7d8b91"
            />
            <text
              x={ml - 10}
              y={mt + plotH - t * plotH + 3}
              textAnchor="end"
              fontFamily="IBM Plex Mono"
              fontSize="10"
              fill="#617077"
            >
              {(y[0] + t * (y[ny - 1] - y[0])).toFixed(0)}
            </text>
          </g>
        ))}
        <text
          x={ml + plotW / 2}
          y={H - 8}
          textAnchor="middle"
          fontFamily="IBM Plex Mono"
          fontSize="10"
          fill="#617077"
        >
          {xname}, a.u.
        </text>
        <text
          x={14}
          y={mt + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${mt + plotH / 2})`}
          fontFamily="IBM Plex Mono"
          fontSize="10"
          fill="#617077"
        >
          {yname}, a.u.
        </text>
      </svg>
      <div className="heat-legend">
        <span>{min.toFixed(1)}</span>
        <div className="heat-gradient" />
        <span>{max.toFixed(1)} a.u.</span>
      </div>
    </div>
  );
}

function AnalogLive({ result }) {
  const [inputs, setInputs] = useState(() =>
    Object.fromEntries(result.inputs.map((entry) => [entry.name, (entry.low + entry.high) / 2])),
  );
  const live = useMemo(() => evaluateAnalog(result, inputs), [result, inputs]);
  const operations = result.nodes.filter((node) => node.op !== "input" && node.op !== "const");

  return (
    <div className="analog-live">
      <div className="analog-live-head">
        <span className="eyebrow">Live input</span>
        <span className="mono-pill">output {live.output.toFixed(1)} a.u.</span>
      </div>
      <div className="analog-live-grid">
        {result.inputs.map((entry) => (
          <label className="live-slider" key={entry.name}>
            <span>{entry.name}</span>
            <input
              type="range"
              min={entry.low}
              max={entry.high}
              step="1"
              value={inputs[entry.name]}
              onChange={(event) => setInputs((prev) => ({ ...prev, [entry.name]: Number(event.target.value) }))}
            />
            <code>{Math.round(inputs[entry.name])}</code>
          </label>
        ))}
      </div>
      <div className="analog-live-ops">
        {operations.map((node) => (
          <span key={node.id}>
            <b>{node.label}</b>
            {live.values[node.id].toFixed(1)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Metric({ label, value, mono }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong className={mono ? "mono" : ""}>{value}</strong>
    </div>
  );
}

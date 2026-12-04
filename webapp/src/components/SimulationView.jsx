import { useEffect, useMemo, useState } from "react";
import { stateMetrics, simulateState } from "../lib/state";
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

const COLORS = ["#1d4e89", "#0b6b5f", "#a86417", "#6d4c9a", "#a33b4e", "#2f7d8c"];

export default function SimulationView({ result, stateSpec, onStateSpec }) {
  if (result.mode === "temporal") return <TemporalSimulation result={result} />;
  if (result.mode === "state") return <StateSimulation result={result} stateSpec={stateSpec} onStateSpec={onStateSpec} />;
  return result.mode === "analog" ? <AnalogSimulation result={result} /> : <BooleanSimulation result={result} />;
}

function BooleanSimulation({ result }) {
  const sim = result.simulation;
  const keys = [...sim.inputs, sim.output];
  const data = useMemo(
    () =>
      sim.time.map((time, index) => {
        const row = { time };
        for (const key of keys) row[key] = sim.series[key]?.[index] ?? 0;
        return row;
      }),
    [sim, keys],
  );
  const matched = sim.predicted.filter((value, index) => value === sim.target[index]).length;

  return (
    <div className="simulation-view">
      <div className="section-head">
        <div>
          <h3>Dynamic gene-network simulation</h3>
          <p>
            Inputs step through every Boolean state. Each segment is 80 min; production and dilution drive the
            protein levels. The black trace is the circuit output.
          </p>
        </div>
        <span className={`mono-pill ${matched === sim.target.length ? "ok" : "bad"}`}>
          {matched}/{sim.target.length} states
        </span>
      </div>

      <div className="chart-card wide">
        <ResponsiveContainer width="100%" height={330}>
          <LineChart data={data} margin={{ top: 12, right: 18, bottom: 8, left: -8 }}>
            <CartesianGrid stroke="#e7ecec" vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              domain={["dataMin", "dataMax"]}
              tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
              stroke="#9aa7ab"
              tickFormatter={(value) => Number(value).toFixed(0)}
            />
            <YAxis
              domain={[0, 1.05]}
              ticks={[0, 0.5, 1]}
              tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
              stroke="#9aa7ab"
              width={34}
            />
            <Tooltip
              contentStyle={{
                fontFamily: "IBM Plex Mono",
                fontSize: 11,
                border: "1px solid #d5dddf",
                borderRadius: 0,
              }}
              labelFormatter={(value) => `t = ${Number(value).toFixed(1)} min`}
              formatter={(value, name) => [Number(value).toFixed(3), name]}
            />
            {sim.boundaries.slice(1).map((boundary) => (
              <ReferenceLine key={boundary} x={boundary} stroke="#d5dddf" strokeDasharray="3 4" />
            ))}
            {keys.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={key === sim.output ? "#171a1c" : COLORS[index % COLORS.length]}
                strokeWidth={key === sim.output ? 2.4 : 1.3}
                strokeDasharray={key === sim.output ? undefined : "5 4"}
                dot={false}
                name={key}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="sim-footer">
        <div className="sim-keys">
          {keys.map((key, index) => (
            <span key={key}>
              <i style={{ background: key === sim.output ? "#171a1c" : COLORS[index % COLORS.length] }} />
              {key}
            </span>
          ))}
        </div>
        <div className="sim-truth">
          <span>
            predicted <b>{sim.predicted.join(" ")}</b>
          </span>
          <span>target {sim.target.join(" ")}</span>
        </div>
      </div>
    </div>
  );
}

function TemporalSimulation({ result }) {
  const sim = result.simulation;
  const keys = Object.keys(sim.series);
  const [hover, setHover] = useState(null);
  const W = 960;
  const H = 360;
  const ml = 48;
  const mr = 20;
  const mt = 18;
  const mb = 34;
  const duration = sim.duration || sim.time[sim.time.length - 1] || 1;
  const x = (t) => ml + (t / duration) * (W - ml - mr);
  const y = (v) => H - mb - (Math.max(0, Math.min(100, v)) / 100) * (H - mt - mb);
  const clockColors = ["#1d4e89", "#0b6b5f", "#6d4c9a", "#a33b4e"];
  const colorFor = (key, index) =>
    key === sim.output ? "#171a1c" : key === "gate" ? "#a86417" : clockColors[index % clockColors.length];

  function onMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const t = ((px - ml) / (W - ml - mr)) * duration;
    const step = sim.dt || 0.5;
    const index = Math.max(0, Math.min(sim.time.length - 1, Math.round(t / step)));
    setHover(index);
  }

  const hoverTime = hover !== null ? sim.time[hover] : null;

  return (
    <div className="simulation-view">
      <div className="section-head">
        <div>
          <h3>Clock timeline</h3>
          <p>
            Periodic inputs drive the condition; shaded bands are the active phase windows. The reporter follows the
            gate through a first-order response.
          </p>
        </div>
        <span className="mono-pill">
          {result.duration.toFixed(0)} {result.unit} · {result.output}
        </span>
      </div>

      <div className="chart-card wide timeline-card">
        <div className="timeline-readout">
          {hover !== null ? (
            <>
              <strong>t = {hoverTime.toFixed(1)} {result.unit}</strong>
              {keys.map((key) => (
                <span key={key}>
                  <i style={{ background: colorFor(key, keys.indexOf(key)) }} />
                  {key} {sim.series[key][hover].toFixed(1)}
                </span>
              ))}
            </>
          ) : (
            <span>Hover the timeline to read each signal at a time point.</span>
          )}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="timeline-svg"
          role="img"
          aria-label="Clock and reporter timeline"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          {[0, 25, 50, 75, 100].map((value) => (
            <g key={`y-${value}`}>
              <line x1={ml} y1={y(value)} x2={W - mr} y2={y(value)} stroke="#e7ecec" />
              <text
                x={ml - 8}
                y={y(value) + 3}
                textAnchor="end"
                fontFamily="IBM Plex Mono"
                fontSize="9"
                fill="#8a969c"
              >
                {value}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const t = frac * duration;
            return (
              <g key={`x-${frac}`}>
                <line x1={x(t)} y1={mt} x2={x(t)} y2={H - mb} stroke="#f0f3f3" />
                <text
                  x={x(t)}
                  y={H - mb + 16}
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono"
                  fontSize="9"
                  fill="#8a969c"
                >
                  {t.toFixed(0)}
                </text>
              </g>
            );
          })}
          {sim.windows.map((window, index) => (
            <rect
              key={`${window.clock}-${window.start}-${index}`}
              x={x(window.start)}
              y={mt}
              width={Math.max(1, x(window.end) - x(window.start))}
              height={H - mt - mb}
              fill="#0b6b5f"
              opacity="0.08"
            />
          ))}
          {keys.map((key, index) => {
            const points = sim.series[key]
              .map((value, i) => `${i === 0 ? "M" : "L"}${x(sim.time[i]).toFixed(1)} ${y(value).toFixed(1)}`)
              .join(" ");
            const isOutput = key === sim.output;
            const isGate = key === "gate";
            return (
              <path
                key={key}
                d={points}
                fill="none"
                stroke={colorFor(key, index)}
                strokeWidth={isOutput ? 2.4 : isGate ? 1.2 : 1.5}
                strokeDasharray={isGate ? "4 4" : undefined}
              />
            );
          })}
          {hover !== null ? (
            <g>
              <line x1={x(hoverTime)} y1={mt} x2={x(hoverTime)} y2={H - mb} stroke="#617077" strokeDasharray="2 3" />
              {keys.map((key, index) => (
                <circle
                  key={`point-${key}`}
                  cx={x(hoverTime)}
                  cy={y(sim.series[key][hover])}
                  r="3"
                  fill={colorFor(key, index)}
                />
              ))}
            </g>
          ) : null}
          <text
            x={(ml + W - mr) / 2}
            y={H - 4}
            textAnchor="middle"
            fontFamily="IBM Plex Mono"
            fontSize="9"
            fill="#8a969c"
          >
            time, {result.unit}
          </text>
        </svg>
      </div>

      <div className="sim-footer">
        <div className="sim-keys">
          {keys.map((key, index) => (
            <span key={key}>
              <i style={{ background: colorFor(key, index) }} />
              {key}
            </span>
          ))}
        </div>
        <div className="sim-meta">
          duty {Math.round(result.metrics.duty_cycle * 100)}% · {result.metrics.pulses} pulses · first on{" "}
          {result.metrics.first_on_min === null ? "—" : `${result.metrics.first_on_min.toFixed(0)} ${result.unit}`}
        </div>
      </div>
    </div>
  );
}

function StateSimulation({ result, stateSpec, onStateSpec }) {
  const spec = stateSpec || result.state_spec;
  const [hover, setHover] = useState(null);
  const [playhead, setPlayhead] = useState(null);
  const [playing, setPlaying] = useState(false);
  const sim = useMemo(
    () => (spec ? simulateState(spec) : result.simulation),
    [spec, result.simulation],
  );
  const metrics = spec ? stateMetrics(sim) : result.metrics;
  const keys = Object.keys(sim.series);
  const W = 960;
  const H = 360;
  const ml = 48;
  const mr = 20;
  const mt = 18;
  const mb = 34;
  const duration = sim.duration || sim.time[sim.time.length - 1] || 1;
  const x = (t) => ml + (t / duration) * (W - ml - mr);
  const y = (v) => H - mb - (Math.max(0, Math.min(100, v)) / 100) * (H - mt - mb);
  const outputKey = `state:${result.output}`;
  const stateColors = ["#1d4e89", "#0b6b5f", "#6d4c9a", "#a33b4e"];
  const colorFor = (key, index) =>
    key === outputKey ? "#171a1c" : key.startsWith("input:") ? "#a86417" : stateColors[index % stateColors.length];

  useEffect(() => {
    if (!playing) return undefined;
    const id = window.setInterval(() => {
      setPlayhead((current) => {
        const next = (current ?? 0) + 4;
        if (next >= sim.time.length - 1) {
          setPlaying(false);
          return sim.time.length - 1;
        }
        return next;
      });
    }, 30);
    return () => window.clearInterval(id);
  }, [playing, sim.time.length]);

  function onMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const t = ((px - ml) / (W - ml - mr)) * duration;
    const step = sim.dt || 0.25;
    const index = Math.max(0, Math.min(sim.time.length - 1, Math.round(t / step)));
    setHover(index);
  }

  function updatePulse(inputIndex, pulseIndex, which, value) {
    if (!spec || !onStateSpec) return;
    const next = structuredClone(spec);
    const pulse = next.inputs[inputIndex].pulses[pulseIndex];
    pulse[which] = Math.max(0, Math.min(duration, Number(value)));
    if (pulse[1] <= pulse[0]) pulse[1] = Math.min(duration, pulse[0] + 5);
    onStateSpec(next);
  }

  function addPulse(inputIndex) {
    if (!spec || !onStateSpec) return;
    const next = structuredClone(spec);
    next.inputs[inputIndex].pulses.push([20, 40]);
    onStateSpec(next);
  }

  function removePulse(inputIndex, pulseIndex) {
    if (!spec || !onStateSpec) return;
    const next = structuredClone(spec);
    next.inputs[inputIndex].pulses.splice(pulseIndex, 1);
    onStateSpec(next);
  }

  function setDuration(value) {
    if (!spec || !onStateSpec) return;
    const next = structuredClone(spec);
    next.duration = Number(value);
    onStateSpec(next);
  }

  const cursor = playing ? playhead : hover;
  const cursorTime = cursor !== null ? sim.time[cursor] : null;

  return (
    <div className="simulation-view">
      <div className="section-head">
        <div>
          <h3>State trajectory</h3>
          <p>
            Set and reset pulses drive a feedback network. Edit a pulse below and the trajectory, metrics, and
            construct checks update immediately.
          </p>
        </div>
        <div className="construct-actions">
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setPlayhead(0);
              setPlaying((value) => !value);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setPlaying(false);
              setPlayhead(null);
              setHover(null);
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {spec ? (
        <div className="state-controls">
          <div className="state-controls-head">
            <span className="eyebrow">Live inputs</span>
            <span className="mono-pill">{sim.time.length} points · {duration} {result.unit}</span>
          </div>
          <label className="duration-control">
            <span>Run duration</span>
            <input
              type="range"
              min="60"
              max="400"
              step="10"
              value={spec.duration}
              onChange={(event) => setDuration(event.target.value)}
            />
            <code>{spec.duration} {result.unit}</code>
          </label>
          {spec.inputs.map((input, inputIndex) => (
            <div className="state-input-control" key={input.name}>
              <div className="state-input-name">
                <strong>{input.name}</strong>
                <span>{input.pulses.length} pulse{input.pulses.length === 1 ? "" : "s"}</span>
              </div>
              {input.pulses.map((pulse, pulseIndex) => (
                <div className="pulse-control" key={`${input.name}-${pulseIndex}`}>
                  <label>
                    <span>on</span>
                    <input
                      type="range"
                      min="0"
                      max={duration}
                      step="2"
                      value={pulse[0]}
                      onChange={(event) => updatePulse(inputIndex, pulseIndex, 0, event.target.value)}
                    />
                    <code>{pulse[0]}</code>
                  </label>
                  <label>
                    <span>off</span>
                    <input
                      type="range"
                      min="0"
                      max={duration}
                      step="2"
                      value={pulse[1]}
                      onChange={(event) => updatePulse(inputIndex, pulseIndex, 1, event.target.value)}
                    />
                    <code>{pulse[1]}</code>
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => removePulse(inputIndex, pulseIndex)}
                    aria-label={`Remove ${input.name} pulse ${pulseIndex + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button type="button" className="text-button" onClick={() => addPulse(inputIndex)}>
                + Add pulse
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="chart-card wide timeline-card">
        <div className="timeline-readout">
          {cursor !== null ? (
            <>
              <strong>t = {cursorTime.toFixed(1)} {result.unit}</strong>
              {keys.map((key) => (
                <span key={key}>
                  <i style={{ background: colorFor(key, keys.indexOf(key)) }} />
                  {key} {sim.series[key][cursor].toFixed(1)}
                </span>
              ))}
            </>
          ) : (
            <span>Hover or play the trajectory to read each state at a time point.</span>
          )}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="timeline-svg"
          role="img"
          aria-label="State trajectory"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          {[0, 25, 50, 75, 100].map((value) => (
            <g key={`y-${value}`}>
              <line x1={ml} y1={y(value)} x2={W - mr} y2={y(value)} stroke="#e7ecec" />
              <text
                x={ml - 8}
                y={y(value) + 3}
                textAnchor="end"
                fontFamily="IBM Plex Mono"
                fontSize="9"
                fill="#8a969c"
              >
                {value}
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const t = frac * duration;
            return (
              <g key={`x-${frac}`}>
                <line x1={x(t)} y1={mt} x2={x(t)} y2={H - mb} stroke="#f0f3f3" />
                <text
                  x={x(t)}
                  y={H - mb + 16}
                  textAnchor="middle"
                  fontFamily="IBM Plex Mono"
                  fontSize="9"
                  fill="#8a969c"
                >
                  {t.toFixed(0)}
                </text>
              </g>
            );
          })}
          {sim.pulses.map((pulse, index) => (
            <rect
              key={`${pulse.name}-${pulse.start}-${index}`}
              x={x(pulse.start)}
              y={mt}
              width={Math.max(1, x(pulse.end) - x(pulse.start))}
              height={H - mt - mb}
              fill="#a86417"
              opacity="0.09"
            />
          ))}
          {keys.map((key, index) => {
            const points = sim.series[key]
              .map((value, i) => `${i === 0 ? "M" : "L"}${x(sim.time[i]).toFixed(1)} ${y(value).toFixed(1)}`)
              .join(" ");
            const input = key.startsWith("input:");
            const output = key === outputKey;
            return (
              <path
                key={key}
                d={points}
                fill="none"
                stroke={colorFor(key, index)}
                strokeWidth={output ? 2.4 : input ? 1.1 : 1.6}
                strokeDasharray={input ? "4 4" : undefined}
              />
            );
          })}
          {cursor !== null ? (
            <g>
              <line x1={x(cursorTime)} y1={mt} x2={x(cursorTime)} y2={H - mb} stroke="#617077" strokeDasharray="2 3" />
              {keys.map((key, index) => (
                <circle
                  key={`point-${key}`}
                  cx={x(cursorTime)}
                  cy={y(sim.series[key][cursor])}
                  r="3"
                  fill={colorFor(key, index)}
                />
              ))}
            </g>
          ) : null}
          <text
            x={(ml + W - mr) / 2}
            y={H - 4}
            textAnchor="middle"
            fontFamily="IBM Plex Mono"
            fontSize="9"
            fill="#8a969c"
          >
            time, {result.unit}
          </text>
        </svg>
      </div>

      <div className="sim-footer">
        <div className="sim-keys">
          {keys.map((key, index) => (
            <span key={key}>
              <i style={{ background: colorFor(key, index) }} />
              {key}
            </span>
          ))}
        </div>
        <div className="sim-meta">
          {metrics.switches} switches · final {metrics.final_output.toFixed(1)} · memory{" "}
          {metrics.memory_retained ? "retained" : "not retained"}
        </div>
      </div>
    </div>
  );
}

function AnalogSimulation({ result }) {
  const sim = result.simulation;
  const [showAll, setShowAll] = useState(false);
  const meta = sim.node_meta;
  const keySignals = [...sim.input_ids, sim.output_id];
  const keys = showAll ? Object.keys(sim.series) : keySignals;
  const data = useMemo(
    () =>
      sim.time.map((time, index) => {
        const row = { time };
        for (const key of keys) row[key] = sim.series[key]?.[index] ?? 0;
        return row;
      }),
    [sim, keys],
  );

  return (
    <div className="simulation-view">
      <div className="section-head">
        <div>
          <h3>Step response</h3>
          <p>
            Every input steps from 0 to 100 a.u. at t = {sim.step} min. Protein levels relax with the host dilution
            rate; the output node is shown in black.
          </p>
        </div>
        <button type="button" className="text-button" onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Show key signals" : "Show all nodes"}
        </button>
      </div>

      <div className="chart-card wide">
        <ResponsiveContainer width="100%" height={330}>
          <LineChart data={data} margin={{ top: 12, right: 18, bottom: 8, left: -8 }}>
            <CartesianGrid stroke="#e7ecec" vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              domain={["dataMin", "dataMax"]}
              tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
              stroke="#9aa7ab"
              tickFormatter={(value) => Number(value).toFixed(0)}
            />
            <YAxis
              domain={[0, 105]}
              tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }}
              stroke="#9aa7ab"
              width={38}
            />
            <Tooltip
              contentStyle={{
                fontFamily: "IBM Plex Mono",
                fontSize: 11,
                border: "1px solid #d5dddf",
                borderRadius: 0,
              }}
              labelFormatter={(value) => `t = ${Number(value).toFixed(1)} min`}
              formatter={(value, name) => [
                Number(value).toFixed(2),
                meta[name]?.label || name,
              ]}
            />
            <ReferenceLine x={sim.step} stroke="#a86417" strokeDasharray="4 4" />
            {keys.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={key === sim.output_id ? "#171a1c" : COLORS[index % COLORS.length]}
                strokeWidth={key === sim.output_id ? 2.4 : 1.3}
                strokeDasharray={sim.input_ids.includes(key) ? "5 4" : undefined}
                dot={false}
                name={meta[key]?.label || key}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="sim-footer">
        <div className="sim-keys">
          {keys.map((key, index) => (
            <span key={key}>
              <i style={{ background: key === sim.output_id ? "#171a1c" : COLORS[index % COLORS.length] }} />
              {meta[key]?.label || key}
            </span>
          ))}
        </div>
        <div className="sim-meta">
          dilution δ = {sim.delta_per_min} min⁻¹ · {Object.keys(sim.series).length} nodes · {sim.time.length} points
        </div>
      </div>
    </div>
  );
}

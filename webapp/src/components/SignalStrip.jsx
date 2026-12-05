import { useMemo } from "react";

const COLORS = ["#a86417", "#1d4e89", "#0b6b5f", "#6d4c9a", "#a33b4e"];

export default function SignalStrip({ sim, output, height = 116, omitKeys = [], resetTimes = [] }) {
  const keys = useMemo(
    () => Object.keys(sim?.series || {}).filter((key) => !omitKeys.includes(key)),
    [sim, omitKeys],
  );
  if (!sim || !sim.time?.length) return null;
  const width = 900;
  const pad = 10;
  const duration = sim.time[sim.time.length - 1] || 1;
  const x = (t) => pad + (t / duration) * (width - pad * 2);
  const y = (v) => height - pad - (Math.max(0, Math.min(100, v)) / 100) * (height - pad * 2);

  function colorFor(key, index) {
    if (key === `state:${output}` || key === output) return "#171a1c";
    if (key.startsWith("input:")) return "#a86417";
    if (key === "gate") return "#a86417";
    return COLORS[index % COLORS.length];
  }

  return (
    <div className="signal-strip">
      <div className="signal-strip-legend">
        {keys.map((key, index) => (
          <span key={key}>
            <i style={{ background: colorFor(key, index) }} />
            {key}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Live signal preview">
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#e7ecec" />
        <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="#e7ecec" />
        {resetTimes
          .filter((time) => time >= 0 && time <= duration)
          .map((time) => (
            <g key={`reset-${time}`}>
              <line
                x1={x(time)}
                y1={pad}
                x2={x(time)}
                y2={height - pad}
                stroke="#a33b4e"
                strokeDasharray="3 3"
                opacity="0.6"
              />
              <text
                x={x(time) + 3}
                y={pad + 8}
                fontFamily="IBM Plex Mono"
                fontSize="7"
                fill="#a33b4e"
              >
                reset
              </text>
            </g>
          ))}
        {keys.map((key, index) => {
          const series = sim.series[key];
          if (!series?.length) return null;
          const path = series
            .map((value, i) => `${i === 0 ? "M" : "L"}${x(sim.time[i]).toFixed(1)} ${y(value).toFixed(1)}`)
            .join(" ");
          const isOutput = key === `state:${output}` || key === output;
          return (
            <path
              key={key}
              d={path}
              fill="none"
              stroke={colorFor(key, index)}
              strokeWidth={isOutput ? 2 : 1.1}
              strokeDasharray={key.startsWith("input:") ? "4 3" : undefined}
            />
          );
        })}
      </svg>
    </div>
  );
}

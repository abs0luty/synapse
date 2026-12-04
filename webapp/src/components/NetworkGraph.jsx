import { useMemo, useRef, useState } from "react";

const COLORS = {
  input: "#0b6b5f",
  arithmetic: "#1d4e89",
  nonlinear: "#6d4c9a",
  output: "#a86417",
  clock: "#1d4e89",
  counter: "#1d4e89",
  register: "#1c8fa3",
  condition: "#6d4c9a",
  gate: "#1f6b4f",
  activation: "#1f6b4f",
  repression: "#a33b4e",
  neutral: "#617077",
};

function truncate(text, limit = 21) {
  const value = String(text ?? "");
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

export default function NetworkGraph({ nodes, edges, selected, onSelect, onNodeClick, ariaLabel = "Circuit graph", layout = "layered", nodeValues = {}, legend, nodeDetails }) {
  const [hover, setHover] = useState(null);
  const [hoverPos, setHoverPos] = useState(null);
  const wrapRef = useRef(null);

  const layoutData = useMemo(() => {
    const layer = Object.fromEntries(nodes.map((node) => [node.id, node.minLayer ?? 0]));
    if (layout === "state") {
      for (const node of nodes) {
        if (node.id.startsWith("in:")) layer[node.id] = 0;
        else if (node.id === "GFP") layer[node.id] = 2;
        else layer[node.id] = 1;
      }
    } else {
      const fixedColumns = new Set(nodes.filter((node) => node.column !== undefined).map((node) => node.id));
      for (let pass = 0; pass < nodes.length; pass += 1) {
        for (const edge of edges) {
          if (fixedColumns.has(edge.from) || fixedColumns.has(edge.to)) continue;
          if (layer[edge.to] === undefined || layer[edge.from] === undefined) continue;
          layer[edge.to] = Math.max(layer[edge.to], layer[edge.from] + 1);
        }
      }
    }
    const columnOf = (node) => node.column ?? layer[node.id] ?? 0;
    const groups = {};
    for (const node of nodes) {
      const column = columnOf(node);
      (groups[column] ||= []).push(node);
    }
    for (const group of Object.values(groups)) {
      group.sort((a, b) => {
        const ga = a.group || "";
        const gb = b.group || "";
        if (ga !== gb) return ga.localeCompare(gb);
        const oa = a.groupOrder ?? 0;
        const ob = b.groupOrder ?? 0;
        if (oa !== ob) return oa - ob;
        return String(a.label).localeCompare(String(b.label));
      });
    }
    const maxColumn = Math.max(...Object.keys(groups).map(Number), 0);
    const rows = Math.max(...Object.values(groups).map((group) => group.length), 1);
    const nodeW = 142;
    const nodeH = 48;
    const gapX = 56;
    const gapY = 18;
    const width = 48 + (maxColumn + 1) * (nodeW + gapX);
    const height = 44 + rows * (nodeH + gapY);
    const positions = {};
    for (const [column, group] of Object.entries(groups)) {
      group.forEach((node, index) => {
        positions[node.id] = {
          x: 24 + Number(column) * (nodeW + gapX),
          y: 22 + (index + (rows - group.length) / 2) * (nodeH + gapY),
        };
      });
    }
    const groupMap = new Map();
    for (const node of nodes) {
      if (!node.group) continue;
      const pos = positions[node.id];
      if (!pos) continue;
      const current = groupMap.get(node.group);
      if (!current) {
        groupMap.set(node.group, {
          key: node.group,
          label: node.groupLabel || node.group,
          minX: pos.x,
          maxX: pos.x + nodeW,
          minY: pos.y,
          maxY: pos.y + nodeH,
        });
      } else {
        current.minX = Math.min(current.minX, pos.x);
        current.maxX = Math.max(current.maxX, pos.x + nodeW);
        current.minY = Math.min(current.minY, pos.y);
        current.maxY = Math.max(current.maxY, pos.y + nodeH);
      }
    }
    const groupBoxes = [...groupMap.values()].map((box) => ({
      ...box,
      x: box.minX - 10,
      y: box.minY - 27,
      width: box.maxX - box.minX + 20,
      height: box.maxY - box.minY + 35,
    }));
    return { positions, width, height, nodeW, nodeH, gapX, groupBoxes };
  }, [nodes, edges, layout]);

  const byId = useMemo(() => Object.fromEntries(nodes.map((node) => [node.id, node])), [nodes]);

  return (
    <div className="network-wrap" ref={wrapRef}>
      {hover && nodeDetails?.[hover] && hoverPos ? (
        <div
          className="network-hover-card"
          style={{
            left: Math.min(hoverPos.x + 14, Math.max(8, layoutData.width - 292)),
            top: Math.min(Math.max(8, hoverPos.y + 14), Math.max(8, layoutData.height - 238)),
          }}
        >
          <span className="eyebrow">{nodeDetails[hover].kind}</span>
          <strong>{byId[hover]?.label}</strong>
          <span className="network-hover-note">{nodeDetails[hover].note}</span>
          {nodeDetails[hover].refs.map((ref) => (
            <div className="network-ref" key={ref.name}>
              <b>{ref.name}</b>
              <span>{ref.meta}</span>
              <code>{ref.params}</code>
            </div>
          ))}
          <span className="network-hover-foot">from the part library</span>
        </div>
      ) : null}
      <svg
        viewBox={`0 0 ${layoutData.width} ${layoutData.height}`}
        className="network-svg"
        style={{ width: layoutData.width, minWidth: "100%", height: "auto" }}
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <marker id="synapse-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill="#7d8b91" />
          </marker>
          <marker id="synapse-arrow-register" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill="#1c8fa3" />
          </marker>
        </defs>
        {layoutData.groupBoxes.map((box) => (
          <g key={box.key}>
            <rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              fill="#f1f7f4"
              stroke="#9aa7ab"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            <text
              x={box.x + 8}
              y={box.y + 14}
              fontFamily="IBM Plex Mono"
              fontSize="8"
              fontWeight="600"
              fill="#0b6b5f"
            >
              {box.label}
            </text>
          </g>
        ))}
        {edges.map((edge, edgeIndex) => {
          const a = layoutData.positions[edge.from];
          const b = layoutData.positions[edge.to];
          if (!a || !b) return null;
          const columnOf = (pos) => Math.round((pos.x - 24) / (layoutData.nodeW + layoutData.gapX));
          const columnA = columnOf(a);
          const columnB = columnOf(b);
          const sameColumn = columnA === columnB;
          const adjacent = Math.abs(columnA - columnB) === 1;
          const x0 = a.x + layoutData.nodeW;
          const y0 = a.y + layoutData.nodeH / 2;
          const x1 = sameColumn ? b.x + layoutData.nodeW : b.x;
          const y1 = b.y + layoutData.nodeH / 2;
          const dx = sameColumn ? 34 : Math.max(30, (x1 - x0) * 0.55);
          let path;
          const leftward = columnB < columnA;
          if (sameColumn) {
            path = `M${x0} ${y0} C${x0 + dx} ${y0}, ${x1 + dx} ${y1}, ${x1} ${y1}`;
          } else if (adjacent && !leftward) {
            path = `M${x0} ${y0} C${x0 + dx} ${y0}, ${x1 - dx} ${y1}, ${x1} ${y1}`;
          } else {
            // Long and leftward edges route through a free lane so they are not hidden under cards.
            const sourceX = leftward ? a.x : a.x + layoutData.nodeW;
            const startX = leftward ? a.x - 14 : a.x + layoutData.nodeW + 14;
            const endX = leftward ? b.x + layoutData.nodeW + 14 : b.x - 14;
            const targetX = leftward ? b.x + layoutData.nodeW : b.x;
            const lo = Math.min(columnA, columnB);
            const hi = Math.max(columnA, columnB);
            const obstacles = Object.values(layoutData.positions)
              .filter((pos) => {
                const column = columnOf(pos);
                return column > lo && column < hi;
              })
              .map((pos) => ({ x: pos.x, y: pos.y, w: layoutData.nodeW, h: layoutData.nodeH }));
            const targetY = (y0 + y1) / 2;
            const candidates = [8, layoutData.height - 8];
            for (const rect of obstacles) {
              candidates.push(rect.y - 8, rect.y + rect.h + 8);
            }
            const free = candidates
              .filter((y) => y > 4 && y < layoutData.height - 4 && obstacles.every((rect) => y <= rect.y - 4 || y >= rect.y + rect.h + 4))
              .sort((u, v) => Math.abs(u - targetY) - Math.abs(v - targetY));
            const laneY = free[0] ?? (targetY < layoutData.height / 2 ? 8 : layoutData.height - 8);
            path = `M${sourceX} ${y0} L${startX} ${y0} L${startX} ${laneY} L${endX} ${laneY} L${endX} ${y1} L${targetX} ${y1}`;
          }
          const registerEdge = edge.kind === "register" && !edge.sign;
          return (
            <path
              key={`${edge.from}-${edge.to}-${edgeIndex}`}
              d={path}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
              stroke={
                registerEdge
                  ? COLORS.register
                  : edge.sign === "+"
                    ? COLORS.activation
                    : edge.sign === "-"
                      ? COLORS.repression
                      : "#7d8b91"
              }
              strokeWidth={registerEdge ? "1.7" : "1.2"}
              strokeDasharray={edge.sign === "-" ? "4 3" : undefined}
              markerEnd={registerEdge ? "url(#synapse-arrow-register)" : "url(#synapse-arrow)"}
            />
          );
        })}
        {nodes.map((node) => {
          const pos = layoutData.positions[node.id];
          if (!pos) return null;
          const color = COLORS[node.kind] || COLORS.neutral;
          const isSelected = selected === node.id;
          const isHover = hover === node.id;
          return (
            <g
              key={node.id}
              className="network-node"
              transform={`translate(${pos.x} ${pos.y})`}
              onClick={(event) => {
                onSelect?.(node.id);
                onNodeClick?.(node, event);
              }}
              onMouseEnter={(event) => {
                setHover(node.id);
                const rect = wrapRef.current?.getBoundingClientRect();
                if (rect) {
                  setHoverPos({ x: event.clientX - rect.left, y: event.clientY - rect.top });
                }
              }}
              onMouseLeave={() => setHover(null)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") onSelect?.(node.id);
              }}
              tabIndex={0}
              role="button"
              aria-label={`${node.label}${node.sub ? `, ${node.sub}` : ""}`}
              style={{ cursor: "pointer" }}
            >
              <title>{`${node.label}${node.sub ? ` · ${node.sub}` : ""}`}</title>
              <rect
                width={layoutData.nodeW}
                height={layoutData.nodeH}
                rx="1"
                fill={node.kind === "output" ? "#fbf4e9" : "#ffffff"}
                stroke={isSelected || isHover ? color : "#c7d0ce"}
                strokeWidth={isSelected ? 2 : 1}
              />
              <rect width="4" height={layoutData.nodeH} fill={color} />
              {node.kind === "counter" ? (
                <>
                  <text
                    x="14"
                    y="19"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="11"
                    fontWeight="600"
                    fill="#0f1b24"
                  >
                    {node.label}
                  </text>
                  <text
                    x="14"
                    y="32"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="8"
                    fill="#617077"
                  >
                    {`count ${Math.round(nodeValues[node.id] ?? 0)} · reset at ${node.modulus}`}
                  </text>
                  {(() => {
                    const value = Math.round(nodeValues[node.id] ?? 0);
                    const bits = node.bits || Math.max(1, Math.ceil(Math.log2(node.modulus)));
                    const binary = value.toString(2).padStart(bits, "0");
                    return Array.from({ length: bits }, (_, i) => {
                      const bit = binary[i];
                      const x = 14 + i * 20;
                      return (
                        <g key={i}>
                          <rect
                            x={x}
                            y={layoutData.nodeH - 11}
                            width="16"
                            height="8"
                            fill={bit === "1" ? color : "#eef2f1"}
                            stroke="#c7d0ce"
                          />
                          <text
                            x={x + 8}
                            y={layoutData.nodeH - 4.5}
                            textAnchor="middle"
                            fontFamily="IBM Plex Mono, monospace"
                            fontSize="6"
                            fill={bit === "1" ? "#ffffff" : "#617077"}
                          >
                            {bit}
                          </text>
                        </g>
                      );
                    });
                  })()}
                </>
              ) : (
                <>
                  {nodeValues[node.id] !== undefined ? (
                    <>
                      <rect
                        x="4"
                        y={layoutData.nodeH - 5}
                        width={Math.max(0, ((layoutData.nodeW - 4) * Math.max(0, Math.min(100, nodeValues[node.id]))) / 100)}
                        height="4"
                        fill={color}
                        opacity="0.55"
                      />
                      <text
                        x={layoutData.nodeW - 8}
                        y="16"
                        textAnchor="end"
                        fontFamily="IBM Plex Mono"
                        fontSize="8"
                        fill={color}
                      >
                        {Math.round(nodeValues[node.id])}
                      </text>
                    </>
                  ) : null}
                  <text
                    x="14"
                    y="20"
                    fontFamily="IBM Plex Sans, sans-serif"
                    fontSize="12"
                    fontWeight="600"
                    fill="#0f1b24"
                  >
                    {truncate(node.label)}
                  </text>
                  <text
                    x="14"
                    y="35"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="8"
                    fill="#617077"
                  >
                    {node.sub}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <div className="network-legend">
        {(legend || (nodes.some((node) => node.kind === "clock")
          ? [
              ["Clock", COLORS.clock],
              ...(nodes.some((node) => node.kind === "register") ? [["Register", COLORS.register]] : []),
              ["Condition", COLORS.condition],
              ["Output", COLORS.output],
            ]
          : edges.some((edge) => edge.sign)
            ? [
                ["Input", COLORS.input],
                ["Activation", COLORS.activation],
                ["Repression", COLORS.repression],
                ["Output", COLORS.output],
              ]
            : [
                ["Input", COLORS.input],
                ["Arithmetic", COLORS.arithmetic],
                ["Nonlinear", COLORS.nonlinear],
                ["Output", COLORS.output],
              ])
        ).map(([label, color]) => (
          <span key={label}>
            <i style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>
      {selected && byId[selected] ? (
        <div className="node-detail">
          <span className="eyebrow">Selected node</span>
          <strong>{byId[selected].label}</strong>
          <span>{byId[selected].sub}</span>
          {byId[selected].meta ? <code>{byId[selected].meta}</code> : null}
        </div>
      ) : null}
    </div>
  );
}

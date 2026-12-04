import { useEffect, useMemo, useRef, useState } from "react";
import NetworkGraph from "./NetworkGraph";
import SignalStrip from "./SignalStrip";
import { simulateState, stateMetrics } from "../lib/state";
import { evaluateAnalog } from "../lib/analog";
import { LIBRARY } from "../lib/library";
import { tuneTemporalSimulation } from "../lib/temporal";

const ARITHMETIC = new Set(["add", "sub", "mul", "div", "ratio", "gain"]);
const LIB_BY_ID = Object.fromEntries(LIBRARY.map((entry) => [entry.id, entry]));
const REPORTER_LIBRARY = {
  sfGFP: "sfgfp",
  mCherry: "mcherry",
  mScarlet: "mscarlet",
  mTurquoise2: "mturquoise2",
  NanoLuc: "nanoluc",
};

function libraryRef(id) {
  const entry = LIB_BY_ID[id];
  if (!entry) return null;
  return {
    name: entry.name,
    meta: `${entry.category} · ${entry.host} · ${entry.temperature} °C`,
    params: entry.params
      .slice(0, 2)
      .map(([label, value, unit]) => `${label} ${value}${unit && unit !== "—" ? ` ${unit}` : ""}`)
      .join(" · "),
  };
}

function temporalNodeDetails(graph, result) {
  const details = {};
  for (const node of graph.nodes) {
    if (node.kind === "condition") {
      let ids = [];
      let note = "";
      if (node.op === "phase") {
        ids = ["p_r", "b0034"];
        note = "Phase boundary: the promoter's K is tuned to the clock protein level at that phase.";
      } else if (node.op === "level") {
        ids = ["clock_counter", "bxb1_cds", "bxb1_attB"];
        note = "Promoter threshold on the clock level, normalized to the promoter's 0-1 range. This is a level comparison, not a phase window.";
      } else if (node.op === "not") {
        ids = ["not_gate", "b0034"];
        note = "NOT gate: one operator; the input repressor turns transcription off.";
      } else if (node.op === "and") {
        ids = ["nor_gate", "not_gate"];
        note = "AND is built from repressor gates: NOR of the two inverted inputs.";
      } else if (node.op === "external") {
        ids = node.label.toLowerCase().includes("treatment")
          ? ["tetr_atc", "luxr_ahl"]
          : ["laci_iptg", "tetr_atc"];
        note = "Enable input: a small molecule is read by its sensor protein.";
      }
      details[node.id] = {
        kind: `Condition · ${node.op}`,
        note,
        refs: ids.map(libraryRef).filter(Boolean),
      };
    } else if (node.kind === "register") {
      let note = "Counter register part.";
      if (node.id.includes(":input")) {
        note = "Input integrase cassette: a pulse expresses the integrase that flips this bit's DNA segment.";
      } else if (node.id.includes(":state")) {
        note = "Invertible attB/attP segment: its orientation stores 0 or 1 and expresses the state output.";
      } else if (node.id.includes(":decode")) {
        note = "Decode gate: fires only at the terminal bit pattern.";
      } else if (node.id.includes(":reset")) {
        note = "Reset cassette: expresses the integrases for the bits that are 1, flipping them back to 0.";
      } else if (node.id.includes(":carry")) {
        note = "Carry pulse emitted when the register wraps; it advances the next counter.";
      }
      const headerId = node.id.split(":")[0];
      const clockNode = result.nodes.find((entry) => entry.id === headerId);
      const clockData = result.clocks.find((entry) => entry.name === clockNode?.label);
      const bitMatch = node.id.match(/:bit(\d+):/);
      const bitIndex = bitMatch ? Number(bitMatch[1]) : null;
      const intName = bitIndex !== null
        ? clockData?.integrases?.[bitIndex]
        : clockData?.integrases?.[0];
      const intId = intName ? intName.toLowerCase() : "bxb1";
      details[node.id] = {
        kind: "Counter register",
        note,
        refs: [`${intId}_cds`, `${intId}_attB`, `${intId}_attP`].map(libraryRef).filter(Boolean),
      };
    } else if (node.kind === "counter") {
      const parent = result.clocks.find((entry) => entry.name === node.parentLabel);
      const first = parent?.integrases?.[0]?.toLowerCase() || "bxb1";
      const ids = node.family === "recombinase_counter"
        ? [`${first}_cds`, `${first}_attB`, `${first}_attP`]
        : ["clock_counter"];
      details[node.id] = {
        kind: `Mod ${node.modulus} counter`,
        note: node.family === "recombinase_counter"
          ? `Each bit is a real DNA inversion cassette. ${node.parentLabel} pulses flip bit 0; each lower bit flips the next when it wraps. At ${node.modulus} the decode gate clears the register and emits one slower pulse.`
          : `The register is assembled from real attB/attP and integrase cassettes. The count dynamics are modeled as a schedule; at ${node.modulus} the decode gate resets the 1-bits to 0 and emits the slower pulse.`,
        refs: ids.map(libraryRef).filter(Boolean),
      };
    } else if (node.kind === "clock") {
      const clockData = result.clocks.find((entry) => entry.name === node.label);
      const family = clockData?.family || "external";
      const counter = family === "counter" || family === "recombinase_counter";
      const coincidence = family === "coincidence";
      const degronId = clockData?.degron === "LAA-LAA"
        ? "degron_laalaa"
        : clockData?.degron === "ssrA-LAA"
          ? "degron_ssra"
          : null;
      const firstIntegrase = clockData?.integrases?.[0]?.toLowerCase() || "bxb1";
      const ids = family === "repressilator"
        ? ["p_lac", "p_tet", "p_r", "laci_iptg", "tetr_atc", ...(degronId ? [degronId] : [])]
        : coincidence
          ? ["nor_gate", "not_gate", "b0034", "clock_counter"]
          : counter
            ? family === "recombinase_counter"
              ? [`${firstIntegrase}_cds`, `${firstIntegrase}_attB`, `${firstIntegrase}_attP`]
              : ["clock_counter", "clock_external"]
            : ["clock_external"];
      details[node.id] = {
        kind: family === "repressilator"
          ? "Repressilator clock"
          : coincidence
            ? "Coincidence detector"
            : counter
              ? "Counter clock"
              : "Clock module",
        note: family === "repressilator"
          ? `Real P_lac/P_tet/P_R cassettes driving TetR, cI and LacI${degronId ? `; ${clockData.degron} tag sets the degradation rate.` : "."}`
          : coincidence
            ? "The coincidence clock is high only when both input clocks cross their thresholds at the same time. The inputs stay independent; the AND gate is the coincidence detector."
            : counter
              ? family === "recombinase_counter"
                ? "A real integrase cascade counts base periods into a slower pulse; the long period is not a second oscillator."
                : "A counter/divider schedule; the long period is counted, not a second protein oscillator."
              : "An external schedule; no oscillator DNA is assembled for this clock.",
        refs: ids.map(libraryRef).filter(Boolean),
      };
    } else if (node.kind === "output") {
      details[node.id] = {
        kind: result.toxin ? "Kill output + reporter" : "Reporter cassette",
        note: result.toxin
          ? `The construct carries a real ${result.toxin} toxin CDS and a ${result.build?.reporter_label || "fluorescent"} readout.`
          : "The reporter is the measured output protein.",
        refs: [
          result.toxin ? result.toxin.toLowerCase() : null,
          REPORTER_LIBRARY[result.build?.reporter],
          "b0034",
        ].map(libraryRef).filter(Boolean),
      };
    }
  }
  return details;
}
const NONLINEAR = new Set(["hill", "bandpass", "log", "power", "exp"]);

function booleanGraph(result) {
  const best = result.best;
  if (!best) return { nodes: [], edges: [] };
  const nodes = result.inputs.map((name) => ({
    id: name,
    label: name,
    sub: "input",
    kind: "input",
  }));
  const known = new Set(nodes.map((node) => node.id));
  for (const gate of best.gates) {
    if (!known.has(gate.output)) {
      known.add(gate.output);
      nodes.push({
        id: gate.output,
        label: gate.output,
        sub: `${gate.op}(${gate.inputs.join(", ")})`,
        kind: "gate",
        meta: `NOR(${gate.inputs[0]}, ${gate.inputs[1]})`,
      });
    }
  }
  nodes.push({
    id: "GFP",
    label: result.build?.reporter_label || "GFP",
    sub: result.build?.reporter_kind || "reporter",
    kind: "output",
  });
  const edges = [];
  for (const gate of best.gates) {
    for (const input of gate.inputs) edges.push({ from: input, to: gate.output });
  }
  edges.push({ from: best.output, to: "GFP" });
  return { nodes, edges };
}

function adderGraph(result) {
  const nodes = result.inputs.map((name) => ({
    id: name,
    label: name,
    sub: `input bit · weight ${2 ** Number(name.slice(1))}`,
    kind: "input",
  }));
  const depth = Object.fromEntries(result.inputs.map((name) => [name, 0]));
  for (const gate of result.gates) {
    const level = Math.max(...gate.inputs.map((input) => (depth[input] ?? 0) + 1));
    depth[gate.output] = level;
    nodes.push({
      id: gate.output,
      label: gate.output,
      sub: `${gate.op}(${gate.inputs.join(", ")})`,
      kind: "gate",
      meta: gate.op,
    });
  }
  const edges = [];
  for (const gate of result.gates) {
    for (const input of gate.inputs) edges.push({ from: input, to: gate.output });
  }
  const lastColumn = Math.max(0, ...Object.values(depth)) + 1;
  for (const output of result.outputs) {
    const id = `out:${output.name}`;
    nodes.push({
      id,
      label: output.name,
      sub: `result bit ${output.bit} → ${output.reporter}`,
      kind: "output",
      column: lastColumn,
    });
    edges.push({ from: output.wire, to: id });
  }
  return { nodes, edges };
}

function temporalGraph(result) {
  const clockNodes = result.nodes.filter((node) => node.kind === "clock");
  const labels = Object.fromEntries(clockNodes.map((node, index) => [node.label, `Clock ${String.fromCharCode(65 + index)}`]));
  const integrases = ["Bxb1", "PhiC31", "TG1", "R4", "TP901", "A118", "Wbeta", "SPbeta", "MR11", "phiBT1", "phiRV1"];
  const stateOutputs = ["AmtR", "BM3R1", "SrpR", "LacI", "TetR"];
  const nodes = [];
  const clockMeta = {};
  let cursor = 0;

  for (const node of clockNodes) {
    const clockData = result.clocks.find((entry) => entry.name === node.label);
    const family = clockData?.family || "external";
    const counter = family === "counter" || family === "recombinase_counter";
    const coincidence = family === "coincidence";
    const group = `clock:${node.label}`;
    const degron = clockData?.degron && clockData.degron !== "none" ? clockData.degron : null;
    const groupLabel = counter
      ? `${labels[node.label]} · mod ${clockData?.factor || "?"}`
      : coincidence
        ? `${labels[node.label]} · coincidence`
        : degron
          ? `${labels[node.label]} · ${degron}`
          : labels[node.label];
    const header = {
      ...node,
      group,
      groupLabel,
      groupOrder: 0,
      column: cursor,
      minLayer: 0,
      sub: family === "repressilator"
        ? `P=${clockData.period.toFixed(1)} ${result.unit}${degron ? ` · ${degron}` : ""}`
        : coincidence
          ? `P=${clockData.period.toFixed(1)} ${result.unit} · coincidence`
          : node.sub,
    };
    nodes.push(header);
    clockMeta[node.label] = { header, family, clockData };

    if (family === "repressilator") {
      [
        ["TetR", "P_lac → TetR"],
        ["cI", "P_tet → cI"],
        ["LacI", "P_R → LacI"],
      ].forEach(([label, sub], index) => {
        nodes.push({
          id: `${node.id}:${label}`,
          label,
          sub: `${sub}${degron ? ` · ${degron}` : ""}`,
          kind: "clock-element",
          group,
          groupLabel,
          groupOrder: index + 1,
          column: cursor,
          minLayer: 0,
          meta: `real repressilator cassette${degron ? ` + ${degron} degron` : ""}`,
        });
      });
      cursor += 1;
    } else if (counter) {
      const factor = clockData?.factor || 2;
      const bits = Math.max(1, Math.ceil(Math.log2(factor)));
      const counterIntegrases = clockData?.integrases?.length ? clockData.integrases : integrases;
      const binary = factor.toString(2).padStart(bits, "0");
      for (let index = 0; index < bits; index += 1) {
        const column = cursor + index;
        nodes.push({
          id: `${node.id}:bit${index}:input`,
          label: `bit ${index} input`,
          sub: `${counterIntegrases[index] || "integrase"} integrase`,
          kind: "register",
          group,
          groupLabel,
          groupOrder: 1,
          column,
          minLayer: 0,
          meta: "inversion input",
        });
        nodes.push({
          id: `${node.id}:bit${index}:state`,
          label: `bit ${index} state`,
          sub: `attB/attP → ${stateOutputs[index] || "output"}`,
          kind: "register",
          group,
          groupLabel,
          groupOrder: 2,
          column,
          minLayer: 0,
          meta: "inversion state",
        });
      }
      const decodeColumn = cursor + bits - 1;
      nodes.push({
        id: `${node.id}:decode`,
        label: `decode ${binary}`,
        sub: `state ${factor}`,
        kind: "register",
        group,
        groupLabel,
        groupOrder: 3,
        column: decodeColumn,
        minLayer: 0,
        meta: "decode gate",
      });
      nodes.push({
        id: `${node.id}:reset`,
        label: `reset at ${factor}`,
        sub: "flips 1-bits to 0",
        kind: "register",
        group,
        groupLabel,
        groupOrder: 4,
        column: decodeColumn,
        minLayer: 0,
        meta: "reset integrases",
      });
      nodes.push({
        id: `${node.id}:carry`,
        label: "carry",
        sub: `→ ${node.label} pulse`,
        kind: "register",
        group,
        groupLabel,
        groupOrder: 5,
        column: decodeColumn,
        minLayer: 0,
        meta: "carry pulse",
      });

      cursor += bits;
    } else if (coincidence) {
      nodes.push({
        id: `${node.id}:coincidence`,
        label: "coincidence gate",
        sub: "AND of both clock thresholds",
        kind: "clock-element",
        group,
        groupLabel,
        groupOrder: 1,
        column: cursor,
        minLayer: 0,
        meta: "Cello AND gate on two clock levels",
      });
      cursor += 1;
    } else {
      nodes.push({
        id: `${node.id}:module`,
        label: "schedule input",
        sub: "external schedule",
        kind: "clock-element",
        group,
        groupLabel,
        groupOrder: 1,
        column: cursor,
        minLayer: 0,
        meta: "see the Clock entry in the part library",
      });
      cursor += 1;
    }
  }

  const metaById = Object.fromEntries(Object.values(clockMeta).map((entry) => [entry.header.id, entry]));
  const edges = result.edges
    .filter((edge) => edge.kind !== "counter")
    .map((edge) => {
      const source = metaById[edge.from];
      if (edge.kind === "coincidence") {
        const from = source?.family === "repressilator" ? `${edge.from}:LacI` : edge.from;
        return { ...edge, from, to: `${edge.to}:coincidence` };
      }
      if (source && (source.family === "counter" || source.family === "recombinase_counter")) {
        return { ...edge, from: `${edge.from}:carry` };
      }
      return edge;
    });

  for (const node of clockNodes) {
    const meta = clockMeta[node.label];
    if (!meta) continue;
    if (meta.family === "repressilator") {
      edges.push(
        { from: `${node.id}:LacI`, to: `${node.id}:TetR`, sign: "-" },
        { from: `${node.id}:TetR`, to: `${node.id}:cI`, sign: "-" },
        { from: `${node.id}:cI`, to: `${node.id}:LacI`, sign: "-" },
      );
    } else if (meta.family === "counter" || meta.family === "recombinase_counter") {
      const factor = meta.clockData?.factor || 2;
      const bits = Math.max(1, Math.ceil(Math.log2(factor)));
      edges.push({ from: node.id, to: `${node.id}:bit0:input`, kind: "register" });
      for (let index = 0; index < bits; index += 1) {
        const input = `${node.id}:bit${index}:input`;
        const state = `${node.id}:bit${index}:state`;
        edges.push({ from: input, to: state, kind: "register" });
        if (index > 0) edges.push({ from: `${node.id}:bit${index - 1}:state`, to: input, kind: "register" });
        edges.push({ from: state, to: `${node.id}:decode`, kind: "register" });
      }
      edges.push({ from: `${node.id}:decode`, to: `${node.id}:reset`, sign: "+", kind: "register" });
      edges.push({ from: `${node.id}:decode`, to: `${node.id}:carry`, kind: "register" });
      for (let index = 0; index < bits; index += 1) {
        edges.push({ from: `${node.id}:reset`, to: `${node.id}:bit${index}:state`, sign: "-", kind: "register" });
      }
    }
    if (meta.clockData?.parent) {
      const parentMeta = clockMeta[meta.clockData.parent];
      if (parentMeta) {
        const from = parentMeta.family === "repressilator"
          ? `${parentMeta.header.id}:LacI`
          : parentMeta.family === "coincidence"
            ? `${parentMeta.header.id}:coincidence`
            : `${parentMeta.header.id}:carry`;
        edges.push({ from, to: `${node.id}:bit0:input`, kind: "register" });
      }
    }
  }

  for (const node of result.nodes) {
    if (node.kind === "clock") continue;
    nodes.push({
      id: node.id,
      label: node.id === "GFP" ? result.build?.reporter_label || node.label : node.label,
      sub: node.id === "GFP" ? result.build?.reporter_kind || node.op : node.op,
      kind: node.kind,
      op: node.op,
      external: node.external,
      minLayer: node.id === "GFP" ? cursor + 1 : cursor,
      meta: node.meta || "",
    });
  }
  return { nodes, edges };
}

function stateGraph(result) {
  return {
    nodes: result.nodes.map((node) => ({
      id: node.id,
      label: node.id === "GFP" ? result.build?.reporter_label || node.label : node.label,
      sub: node.id === "GFP" ? result.build?.reporter_kind || node.op : node.op,
      kind: node.kind,
      meta: node.meta || "",
    })),
    edges: result.edges.filter((edge) => edge.from !== edge.to),
  };
}

function analogGraph(result) {
  const nodes = result.nodes.map((node) => {
    let kind = "neutral";
    if (node.op === "input") kind = "input";
    else if (ARITHMETIC.has(node.op)) kind = "arithmetic";
    else if (NONLINEAR.has(node.op)) kind = "nonlinear";
    return {
      id: node.id,
      label: node.label,
      sub: node.op,
      kind,
      meta: node.params?.length ? JSON.stringify(node.params) : "",
    };
  });
  nodes.push({
    id: "GFP",
    label: result.build?.reporter_label || "GFP",
    sub: result.build?.reporter_kind || "reporter",
    kind: "output",
  });
  const edges = [
    ...result.edges,
    { from: result.output_id, to: "GFP" },
  ];
  return { nodes, edges };
}

function evalNorCircuit(inputs, gates, output, bits) {
  const values = Object.fromEntries(inputs.map((name, index) => [name, bits[index]]));
  for (const gate of gates) {
    const a = values[gate.inputs[0]] ?? 0;
    const b = values[gate.inputs[1]] ?? 0;
    values[gate.output] = a === 0 && b === 0 ? 1 : 0;
  }
  return values[output] ?? 0;
}

function truthRows(result) {
  const n = result.inputs.length;
  const total = 1 << n;
  const rows = [];
  for (let i = 0; i < total; i += 1) {
    const bits = Array.from({ length: n }, (_, index) => (i >> (n - 1 - index)) & 1);
    const predicted = evalNorCircuit(result.inputs, result.best.gates, result.best.output, bits);
    rows.push({ bits, target: result.truth_table[i], predicted });
  }
  return rows;
}

export default function DesignView({ result, stateSpec, onStateSpec, selectedNode, onSelectedNode, onLiveMetrics }) {
  const analog = result.mode === "analog";
  const temporal = result.mode === "temporal";
  const state = result.mode === "state";
  const adder = result.mode === "adder";
  const graph = useMemo(
    () =>
      adder
        ? adderGraph(result)
        : state
          ? stateGraph(result)
          : temporal
            ? temporalGraph(result)
            : analog
              ? analogGraph(result)
              : booleanGraph(result),
    [adder, analog, state, temporal, result],
  );
  const liveState = useMemo(
    () => (state && stateSpec ? simulateState(stateSpec) : null),
    [state, stateSpec],
  );

  if (adder) {
    return (
      <AdderDesignView
        result={result}
        graph={graph}
        selectedNode={selectedNode}
        onSelectedNode={onSelectedNode}
      />
    );
  }

  if (analog) {
    return (
      <AnalogDesignView
        result={result}
        graph={graph}
        selectedNode={selectedNode}
        onSelectedNode={onSelectedNode}
      />
    );
  }

  if (state) {
    return (
      <StateDesignView
        result={result}
        graph={graph}
        sim={liveState}
        stateSpec={stateSpec}
        onStateSpec={onStateSpec}
        selectedNode={selectedNode}
        onSelectedNode={onSelectedNode}
      />
    );
  }

  if (temporal) {
    return (
      <TemporalDesignView
        result={result}
        graph={graph}
        selectedNode={selectedNode}
        onSelectedNode={onSelectedNode}
        onLiveMetrics={onLiveMetrics}
      />
    );
  }

  return (
    <div className="design-view">
      <div className="section-head">
        <div>
          <h3>{analog ? "Computation graph" : "Gate network"}</h3>
          <p>
            {analog
              ? "A feed-forward graph of continuous operations. Select a node to inspect its parameters."
              : "The synthesized NOR/NOT network. Select a gate to inspect its wiring."}
          </p>
        </div>
        <span className="mono-pill">{result.organism}</span>
      </div>

      <div className="graph-panel">
        <NetworkGraph
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selectedNode}
          onSelect={onSelectedNode}
          ariaLabel={analog ? "Analog computation graph" : "Compiled NOR gate network"}
        />
      </div>

      {analog ? (
        <>
          <div className="metric-grid">
            <Metric
              label="Arithmetic fit"
              value={
                result.metrics.linearity_r2 === null
                  ? "—"
                  : result.metrics.linearity_r2.toFixed(3)
              }
              hint="R² against the ideal arithmetic curve for the first input sweep."
            />
            <Metric
              label="Dynamic range"
              value={
                result.metrics.dynamic_range_db === null
                  ? "—"
                  : `${result.metrics.dynamic_range_db.toFixed(1)} dB`
              }
              hint="20 log10(max/min) over the first input sweep."
            />
            <Metric
              label="Monotonicity"
              value={`${Math.round(result.metrics.monotonic * 100)}%`}
              hint="Fraction of adjacent response steps that move in one direction."
            />
            <Metric
              label="Saturation"
              value={`${Math.round(result.metrics.saturation_fraction * 100)}%`}
              hint="Fraction of the sweep in the top or bottom 5% of the output range."
            />
            <Metric
              label="Output range"
              value={`${result.metrics.out_min.toFixed(1)}–${result.metrics.out_max.toFixed(1)}`}
              hint="Steady-state output in a.u."
            />
            <Metric label="Operations" value={result.metrics.operations} hint="Non-input nodes in the graph." />
          </div>

          <div className="section-head compact">
            <div>
              <h3>Operation ledger</h3>
              <p>Each row becomes a transcribed unit in the representative construct.</p>
            </div>
          </div>
          <div className="operation-list">
            {result.nodes
              .filter((node) => node.op !== "input" && node.op !== "const")
              .map((node) => (
                <button
                  type="button"
                  key={node.id}
                  className={`operation-row${selectedNode === node.id ? " selected" : ""}`}
                  onClick={() => onSelectedNode(node.id)}
                >
                  <span className={`op-kind op-${ARITHMETIC.has(node.op) ? "arith" : "nonlinear"}`}>
                    {node.op}
                  </span>
                  <span className="op-label">{node.label}</span>
                  <code>{JSON.stringify(node.params)}</code>
                </button>
              ))}
          </div>
        </>
      ) : (
        <div className="boolean-lower">
          <div>
            <div className="section-head compact">
              <div>
                <h3>Truth table</h3>
                <p>Target compared with the synthesized network.</p>
              </div>
            </div>
            <TruthTable result={result} />
          </div>
          <div>
            <div className="section-head compact">
              <div>
                <h3>Candidate ledger</h3>
                <p>Ranked by matched states, then gate count.</p>
              </div>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Output</th>
                    <th>Matches</th>
                    <th>Gates</th>
                    <th>DNA</th>
                  </tr>
                </thead>
                <tbody>
                  {result.candidates.map((candidate, index) => (
                    <tr key={`${candidate.output}-${index}`} className={candidate.matches === result.truth_table.length ? "good" : ""}>
                      <td>{index + 1}</td>
                      <td className="mono">{candidate.output}</td>
                      <td>
                        {candidate.matches}/{result.truth_table.length}
                      </td>
                      <td>{candidate.gates.length}</td>
                      <td>{candidate.dna_length.toLocaleString()} bp</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TruthTable({ result }) {
  const rows = useMemo(() => truthRows(result), [result]);
  return (
    <div className="data-table-wrap">
      <table className="data-table truth-table">
        <thead>
          <tr>
            {result.inputs.map((input) => (
              <th key={input}>{input}</th>
            ))}
            <th>Target</th>
            <th>Realized</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const ok = row.target === row.predicted;
            return (
              <tr key={index} className={ok ? "good" : "bad"}>
                {row.bits.map((bit, bitIndex) => (
                  <td key={bitIndex}>{bit}</td>
                ))}
                <td>{row.target}</td>
                <td>{row.predicted}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function evalGate(gate, values) {
  const a = values[gate.inputs[0]] ?? 0;
  const b = values[gate.inputs[1]] ?? 0;
  switch (gate.op) {
    case "AND": return a === 1 && b === 1 ? 1 : 0;
    case "OR": return a === 1 || b === 1 ? 1 : 0;
    case "XOR": return a === b ? 0 : 1;
    case "NOT": return a === 0 ? 1 : 0;
    default: return a === 0 && b === 0 ? 1 : 0;
  }
}

const REPORTER_COLORS = {
  sfGFP: "#2f8f5b",
  mCherry: "#b8324f",
  mScarlet: "#d1452f",
  mTurquoise2: "#1c8fa3",
  NanoLuc: "#a86417",
  GFP: "#2f8f5b",
  RFP: "#b8324f",
};

function AdderDesignView({ result, graph, selectedNode, onSelectedNode }) {
  const [bits, setBits] = useState(() => Object.fromEntries(result.inputs.map((name) => [name, 0])));
  const values = useMemo(() => {
    const env = { ...bits };
    for (const gate of result.gates) env[gate.output] = evalGate(gate, env);
    return env;
  }, [result, bits]);
  const nodeValues = {};
  for (const name of result.inputs) nodeValues[name] = values[name];
  for (const gate of result.gates) nodeValues[gate.output] = values[gate.output];
  const resultBits = result.outputs.map((output) => values[output.wire] ?? 0);
  result.outputs.forEach((output, index) => {
    nodeValues[`out:${output.name}`] = resultBits[index];
  });
  const word = (prefix) =>
    result.bits - 1 >= 0
      ? Array.from({ length: result.bits }, (_, offset) => result.bits - 1 - offset)
          .map((index) => bits[`${prefix}${index}`])
          .join("")
      : "";
  const aValue = Number.parseInt(word("A") || "0", 2);
  const bValue = Number.parseInt(word("B") || "0", 2);
  const total = resultBits.reduce((sum, bit, index) => sum + bit * 2 ** index, 0);

  function toggle(node) {
    if (node.kind !== "input") return;
    setBits((prev) => ({ ...prev, [node.id]: prev[node.id] ? 0 : 1 }));
  }

  return (
    <div className="design-view">
      <div className="section-head">
        <div>
          <h3>Ripple-carry adder computation graph</h3>
          <p>
            Eight input bits feed {result.gates.length} logic gates; the carry ripples through four full adders.
            Click any A or B input node to toggle it between 0 and 1 and watch every gate update.
          </p>
        </div>
        <div className="live-control">
          <span className="live-dot" />
          <span className="live-time">
            {aValue} + {bValue} = {total}
          </span>
        </div>
      </div>

      <div className="graph-panel">
        <NetworkGraph
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selectedNode}
          onSelect={onSelectedNode}
          onNodeClick={toggle}
          ariaLabel="Binary adder computation graph"
          nodeValues={nodeValues}
          legend={[
            ["Input bit", "#0b6b5f"],
            ["Logic gate", "#1f6b4f"],
            ["Result bit", "#a86417"],
          ]}
        />
      </div>

      <div className="adder-reporters">
        {result.outputs.map((output) => (
          <span key={output.name}>
            <i style={{ background: REPORTER_COLORS[output.reporter] || "var(--muted)" }} />
            <b>{output.name}</b> → {output.reporter}
          </span>
        ))}
      </div>
      <div className="source-note">
        <strong>Binary arithmetic.</strong> {result.bits} + {result.bits} bits resolve to a {result.bits + 1}-bit
        sum, one reporter per bit. The carry chain is built from XOR/AND/OR gates, so the output is digital rather
        than a weighted analog level.
      </div>
    </div>
  );
}

function AnalogDesignView({ result, graph, selectedNode, onSelectedNode }) {
  const [inputs, setInputs] = useState(() =>
    Object.fromEntries(
      result.inputs.map((entry) => [
        entry.name,
        entry.high - entry.low <= 1 ? entry.low : (entry.low + entry.high) / 2,
      ]),
    ),
  );
  const live = useMemo(() => evaluateAnalog(result, inputs), [result, inputs]);
  const [editor, setEditor] = useState(null);
  const graphRef = useRef(null);

  function handleNodeClick(node, event) {
    if (node.kind !== "input") return;
    const rect = graphRef.current?.getBoundingClientRect();
    if (!rect) return;
    setEditor({ node, x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  return (
    <div className="design-view">
      <div className="section-head">
        <div>
          <h3>Computation graph</h3>
          <p>
            A feed-forward graph of continuous operations. Click an input node to change its value; every operation
            updates immediately.
          </p>
        </div>
        <span className="mono-pill">output {live.output.toFixed(1)} a.u.</span>
      </div>

      <div className="graph-panel" ref={graphRef}>
        <NetworkGraph
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selectedNode}
          onSelect={onSelectedNode}
          onNodeClick={handleNodeClick}
          ariaLabel="Analog computation graph"
          nodeValues={live.values}
        />
        {editor ? (
          <AnalogNodeEditor
            editor={editor}
            result={result}
            inputs={inputs}
            output={live.output}
            onInputs={setInputs}
            onClose={() => setEditor(null)}
          />
        ) : null}
      </div>

      <div className="metric-grid">
        <Metric
          label="Arithmetic fit"
          value={result.metrics.linearity_r2 === null ? "—" : result.metrics.linearity_r2.toFixed(3)}
          hint="R² against the ideal arithmetic curve for the first input sweep."
        />
        <Metric
          label="Dynamic range"
          value={result.metrics.dynamic_range_db === null ? "—" : `${result.metrics.dynamic_range_db.toFixed(1)} dB`}
          hint="20 log10(max/min) over the first input sweep."
        />
        <Metric label="Monotonicity" value={`${Math.round(result.metrics.monotonic * 100)}%`} hint="Fraction of adjacent response steps that move in one direction." />
        <Metric label="Saturation" value={`${Math.round(result.metrics.saturation_fraction * 100)}%`} hint="Fraction of the sweep in the top or bottom 5% of the output range." />
        <Metric label="Output range" value={`${result.metrics.out_min.toFixed(1)}–${result.metrics.out_max.toFixed(1)}`} hint="Steady-state output in a.u." />
        <Metric label="Operations" value={result.metrics.operations} hint="Non-input nodes in the graph." />
      </div>

      <div className="section-head compact">
        <div>
          <h3>Operation ledger</h3>
          <p>Each row becomes a transcribed unit in the representative construct.</p>
        </div>
      </div>
      <div className="operation-list">
        {result.nodes
          .filter((node) => node.op !== "input" && node.op !== "const")
          .map((node) => (
            <button
              type="button"
              key={node.id}
              className={`operation-row${selectedNode === node.id ? " selected" : ""}`}
              onClick={() => onSelectedNode(node.id)}
            >
              <span className={`op-kind op-${ARITHMETIC.has(node.op) ? "arith" : "nonlinear"}`}>{node.op}</span>
              <span className="op-label">{node.label}</span>
              <code>{JSON.stringify(node.params)}</code>
            </button>
          ))}
      </div>
    </div>
  );
}

function AnalogNodeEditor({ editor, result, inputs, output, onInputs, onClose }) {
  const entry = result.inputs.find((input) => input.name === editor.node.label);
  if (!entry) return null;
  const left = Math.max(8, Math.min(editor.x + 12, 270));
  const top = Math.max(8, Math.min(editor.y + 12, 220));
  return (
    <div className="graph-popover" style={{ left, top }} onClick={(event) => event.stopPropagation()}>
      <div className="graph-popover-head">
        <span className="eyebrow">Analog input</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close input editor">×</button>
      </div>
      <strong className="graph-popover-name">{entry.name}</strong>
      <span className="graph-popover-value">output {output.toFixed(1)} a.u.</span>
      <label className="graph-param">
        value
        <input
          type="range"
          min={entry.low}
          max={entry.high}
          step="1"
          value={inputs[entry.name]}
          onChange={(event) => onInputs((prev) => ({ ...prev, [entry.name]: Number(event.target.value) }))}
        />
        <code>{Math.round(inputs[entry.name])}</code>
      </label>
      <p className="graph-popover-note">Drag to change the input; the graph and output update live.</p>
    </div>
  );
}

function StateDesignView({ result, graph, sim, stateSpec, onStateSpec, selectedNode, onSelectedNode }) {
  const m = sim ? stateMetrics(sim) : result.metrics;
  const [playing, setPlaying] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [nodeEditor, setNodeEditor] = useState(null);
  const graphRef = useRef(null);

  useEffect(() => {
    if (!sim || !playing) return undefined;
    const id = window.setInterval(() => {
      setPlayhead((current) => (current + 4) % sim.time.length);
    }, 70);
    return () => window.clearInterval(id);
  }, [playing, sim]);

  const index = sim ? playhead % sim.time.length : 0;
  const nodeValues = {};
  if (sim) {
    for (const [key, series] of Object.entries(sim.series)) {
      if (key.startsWith("input:")) nodeValues[`in:${key.slice(6)}`] = series[index];
      if (key.startsWith("state:")) nodeValues[`st:${key.slice(6)}`] = series[index];
    }
    nodeValues.GFP = sim.series[`state:${result.output}`]?.[index] ?? 0;
  }

  return (
    <div className="design-view">
      <div className="section-head">
        <div>
          <h3>State network</h3>
          <p>
            Feedback edges are allowed. Solid green edges activate; dashed red edges repress. The network holds a
            state after the input pulse ends.
          </p>
        </div>
        <div className="live-control">
          <span className="live-dot" />
          <span className="live-time">
            t = {sim ? sim.time[index].toFixed(0) : "—"} {result.unit}
          </span>
          <button type="button" className="text-button" onClick={() => setPlaying((value) => !value)}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <div className="graph-panel" ref={graphRef}>
        <NetworkGraph
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selectedNode}
          onSelect={onSelectedNode}
          onNodeClick={(node, event) => {
            const rect = graphRef.current?.getBoundingClientRect();
            if (!rect) return;
            setNodeEditor({
              node,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
          }}
          ariaLabel="State and feedback network"
          layout="state"
          nodeValues={nodeValues}
        />
        {nodeEditor && stateSpec ? (
          <NodeEditor
            editor={nodeEditor}
            spec={stateSpec}
            onSpec={onStateSpec}
            value={nodeValues[nodeEditor.node.id]}
            values={nodeValues}
            onClose={() => setNodeEditor(null)}
          />
        ) : null}
      </div>

      {sim ? <SignalStrip sim={sim} output={result.output} /> : null}

      <div className="metric-grid">
        <Metric label="Switches" value={m.switches} hint="Rising or falling crossings of 50 a.u." />
        <Metric label="Final output" value={m.final_output.toFixed(1)} />
        <Metric label="Memory retained" value={m.memory_retained ? "yes" : "no"} hint="At least one state node remains above 50 a.u. after the last input pulse." />
        <Metric label="First on" value={m.first_on_min === null ? "—" : `${m.first_on_min.toFixed(0)} ${result.unit}`} />
        <Metric label="State nodes" value={m.states} />
        <Metric label="Inputs" value={m.inputs} />
      </div>

      <div className="section-head compact">
        <div>
          <h3>Final state</h3>
          <p>Values at the end of the run. A retained state is the point of the feedback loop.</p>
        </div>
      </div>
      <div className="state-table">
        {Object.entries(m.final_state).map(([name, value]) => (
          <div className="state-row" key={name}>
            <span>{name}</span>
            <div className="state-bar">
              <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
            </div>
            <code>{value.toFixed(1)}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

function NodeEditor({ editor, spec, onSpec, value, values, onClose }) {
  if (!editor) return null;
  const { node, x, y } = editor;
  const input = node.id.startsWith("in:") ? spec.inputs.find((entry) => entry.name === node.id.slice(3)) : null;
  const state = node.id.startsWith("st:") ? spec.nodes.find((entry) => entry.name === node.id.slice(3)) : null;
  const left = Math.max(8, Math.min(x + 12, 270));
  const top = Math.max(8, Math.min(y + 12, 230));

  function updateInput(pulseIndex, which, next) {
    const copy = structuredClone(spec);
    const target = copy.inputs.find((entry) => entry.name === input.name);
    const pulse = target.pulses[pulseIndex];
    pulse[which] = Math.max(0, Math.min(copy.duration, Number(next)));
    if (pulse[1] <= pulse[0]) pulse[1] = Math.min(copy.duration, pulse[0] + 5);
    onSpec(copy);
  }

  function addPulse() {
    const copy = structuredClone(spec);
    copy.inputs.find((entry) => entry.name === input.name).pulses.push([20, 40]);
    onSpec(copy);
  }

  function removePulse(pulseIndex) {
    const copy = structuredClone(spec);
    copy.inputs.find((entry) => entry.name === input.name).pulses.splice(pulseIndex, 1);
    onSpec(copy);
  }

  function updateState(key, next) {
    const copy = structuredClone(spec);
    const target = copy.nodes.find((entry) => entry.name === state.name);
    target[key] = Number(next);
    copy.nodes.forEach((node) => {
      node.initial = Number(values?.[`st:${node.name}`] ?? node.initial);
    });
    onSpec(copy);
  }

  return (
    <div className="graph-popover" style={{ left, top }} onClick={(event) => event.stopPropagation()}>
      <div className="graph-popover-head">
        <span className="eyebrow">{input ? "Input pulse" : state ? "State parameters" : "Node"}</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close node editor">×</button>
      </div>
      <strong className="graph-popover-name">{input?.name || state?.name || node.label}</strong>
      {value !== undefined ? <span className="graph-popover-value">live {Math.round(value)}</span> : null}

      {input ? (
        <>
          <div className="input-toggle-row">
            <span className={`input-state ${input.pulses.length ? "on" : ""}`}>
              {input.pulses.length ? "HIGH" : "LOW"}
            </span>
            <button
              type="button"
              className={`toggle-switch${input.pulses.length ? " on" : ""}`}
              role="switch"
              aria-checked={input.pulses.length > 0}
              onClick={() => {
                const copy = structuredClone(spec);
                copy.nodes.forEach((node) => {
                  node.initial = Number(values?.[`st:${node.name}`] ?? node.initial);
                });
                const target = copy.inputs.find((entry) => entry.name === input.name);
                target.pulses = target.pulses.length ? [] : [[0, copy.duration]];
                onSpec(copy);
              }}
              aria-label={`Toggle ${input.name}`}
            >
              <span />
            </button>
          </div>
          <p className="graph-popover-note">Click the switch to hold {input.name} high or low. The trajectory updates immediately.</p>
        </>
      ) : state ? (
        <>
          <label className="graph-param">gain <input type="range" min="10" max="300" step="5" value={state.gain} onChange={(event) => updateState("gain", event.target.value)} /><code>{state.gain}</code></label>
          <label className="graph-param">K <input type="range" min="5" max="100" step="1" value={state.K} onChange={(event) => updateState("K", event.target.value)} /><code>{state.K}</code></label>
          <label className="graph-param">delta <input type="range" min="0.05" max="1" step="0.05" value={state.delta} onChange={(event) => updateState("delta", event.target.value)} /><code>{state.delta}</code></label>
        </>
      ) : (
        <p className="graph-popover-note">Reporter output. Click an input or state node to edit it.</p>
      )}
    </div>
  );
}

function TemporalClockEditor({ editor, clock, override, unit, currentTime, onChange, onInject, onReset, onClose }) {
  if (!editor || !clock) return null;
  const { node, x, y } = editor;
  const current = { ...clock, ...(override || {}) };
  const left = Math.max(8, Math.min(x + 12, window.innerWidth - 310));
  const top = Math.max(8, Math.min(y + 12, window.innerHeight - 300));
  const tunablePeriod = clock.family === "external" || clock.kind === "pulse";
  const isPulse = clock.kind === "pulse";
  const isCoincidence = clock.family === "coincidence";
  const resettable = clock.reset !== null && clock.reset !== undefined;
  const step = Math.max(0.01, clock.period / 100);

  return (
    <div className="graph-popover" style={{ left, top, position: "fixed" }} onClick={(event) => event.stopPropagation()}>
      <div className="graph-popover-head">
        <span className="eyebrow">Clock tuning</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close clock tuning">×</button>
      </div>
      <strong className="graph-popover-name">{node.label}</strong>
      <span className="graph-popover-value">{clock.family} · {clock.kind}</span>

      {tunablePeriod ? (
        <label className="graph-param">
          period
          <input
            type="range"
            min={clock.period * 0.5}
            max={clock.period * 2}
            step={step}
            value={current.period}
            onChange={(event) => {
              const period = Number(event.target.value);
              const patch = { period };
              if (isPulse) patch.width = Math.min(current.width, period * 0.95);
              onChange(patch);
            }}
          />
          <code>{current.period.toFixed(1)} {unit}</code>
        </label>
      ) : (
        <p className="graph-popover-note">Period is fixed by the compiled clock or counter.</p>
      )}

      {isPulse ? (
        <label className="graph-param">
          high window
          <input
            type="range"
            min={1}
            max={Math.max(1, current.period * 0.95)}
            step={step}
            value={Math.min(current.width, current.period * 0.95)}
            onChange={(event) => onChange({ width: Number(event.target.value) })}
          />
          <code>{Math.min(current.width, current.period * 0.95).toFixed(1)} {unit}</code>
        </label>
      ) : null}

      {resettable ? (
        <div className="input-toggle-row">
          <span className="input-state">
            {current.retune !== null && current.retune !== undefined
              ? `winter set at ${Number(current.reset).toFixed(0)} ${unit}`
              : "compiled phase"}
          </span>
          <button type="button" className="text-button" onClick={onInject}>
            Inject inducer
          </button>
        </div>
      ) : null}
      {resettable ? (
        <p className="graph-popover-note">
          Injecting inducer at t = {currentTime.toFixed(0)} {unit} preloads the day, month and winter registers to the winter phase; the circuit now reports winter.
        </p>
      ) : null}

      {isCoincidence ? (
        <label className="graph-param">
          threshold
          <input
            type="range"
            min={0.05}
            max={0.95}
            step={0.05}
            value={current.threshold ?? 0.5}
            onChange={(event) => onChange({ threshold: Number(event.target.value) })}
          />
          <code>{Number(current.threshold ?? 0.5).toFixed(2)}</code>
        </label>
      ) : null}

      <p className="graph-popover-note">Live preview only; the compiled DNA and counter schedules stay unchanged until you run the program again.</p>
      <button type="button" className="text-button" onClick={onReset}>Clear tuning</button>
    </div>
  );
}

function TemporalDesignView({ result, graph, selectedNode, onSelectedNode, onLiveMetrics }) {
  const [playing, setPlaying] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [nodeEditor, setNodeEditor] = useState(null);
  const [overrides, setOverrides] = useState({});
  const graphRef = useRef(null);
  const tuned = useMemo(() => tuneTemporalSimulation(result, overrides), [result, overrides]);
  const hasTuning = Object.keys(overrides).length > 0;
  const sim = hasTuning ? tuned.sim : result.simulation;
  const clocks = hasTuning ? tuned.clocks : result.clocks;
  const m = hasTuning ? tuned.metrics : result.metrics;
  useEffect(() => {
    onLiveMetrics?.(hasTuning ? tuned.metrics : null);
  }, [hasTuning, tuned, onLiveMetrics]);
  useEffect(() => () => onLiveMetrics?.(null), [onLiveMetrics]);
  const playStep = Math.max(4, Math.ceil(sim.time.length / 140));
  useEffect(() => {
    if (!playing || !sim) return undefined;
    const id = window.setInterval(() => {
      setPlayhead((current) => (current + playStep) % sim.time.length);
    }, 70);
    return () => window.clearInterval(id);
  }, [playing, sim, playStep]);
  useEffect(() => {
    setOverrides({});
    setNodeEditor(null);
  }, [result]);
  const index = playhead % sim.time.length;
  const resettableClock = clocks.find((clock) => clock.reset !== null && clock.reset !== undefined);
  const nodeDetails = useMemo(() => temporalNodeDetails(graph, result), [graph, result]);

  function injectInducer() {
    if (!resettableClock) return;
    const byName = Object.fromEntries(clocks.map((clock) => [clock.name, clock]));
    const names = new Set();
    let clock = resettableClock;
    while (clock) {
      if (clock.family === "counter" || clock.family === "recombinase_counter") names.add(clock.name);
      clock = clock.parent ? byName[clock.parent] : null;
    }
    const trace = resettableClock.trace || [];
    const highIndex = trace.findIndex((value) => value > 50);
    const winterPhase = highIndex >= 0 ? highIndex / trace.length : 0;
    const time = sim.time[index];
    setOverrides((current) => {
      const next = { ...current };
      for (const name of names) {
        next[name] = {
          ...(next[name] || {}),
          reset: time,
          retune: name === resettableClock.name ? winterPhase : 0,
        };
      }
      return next;
    });
  }
  const nodeValues = {};
  for (const node of graph.nodes) {
    if (node.kind === "output") nodeValues[node.id] = sim.series[result.output]?.[index] ?? 0;
    else if (node.kind === "clock") nodeValues[node.id] = sim.series[`clock:${node.label}`]?.[index] ?? 0;
    else if (node.sub === "external") nodeValues[node.id] = sim.series[`signal:${node.external}`]?.[index] ?? 0;
    else if (node.kind === "counter") {
      const parent = clocks.find((entry) => entry.name === node.parentLabel);
      if (parent) {
        nodeValues[node.id] = Math.floor(sim.time[index] / parent.period + 1e-9) % node.modulus;
      }
    } else if (node.kind === "register") {
      const headerId = node.id.split(":")[0];
      const clockNode = result.nodes.find((entry) => entry.id === headerId);
      const clockData = clocks.find((entry) => entry.name === clockNode?.label);
      const parent = clocks.find((entry) => entry.name === clockData?.parent);
      if (clockData && parent) {
        const modulus = clockData.factor || 2;
        const reset = clockData.reset !== null && clockData.reset !== undefined && sim.time[index] >= clockData.reset;
        const phase = reset && clockData.retune !== null && clockData.retune !== undefined
          ? (clockData.retune + (sim.time[index] - clockData.reset) / clockData.period) % 1
          : ((((reset ? sim.time[index] - clockData.reset : sim.time[index]) / clockData.period) + clockData.phase) % 1);
        const count = Math.floor(phase * modulus + 1e-9) % modulus;
        if (node.id.includes(":state")) {
          const bitIndex = Number(node.id.match(/:bit(\d+):state/)?.[1] || 0);
          const bits = Math.max(1, Math.ceil(Math.log2(modulus)));
          const binary = count.toString(2).padStart(bits, "0");
          nodeValues[node.id] = binary[bits - 1 - bitIndex] === "1" ? 1 : 0;
        } else if (/:decode|:reset|:carry/.test(node.id)) {
          nodeValues[node.id] = count === 0 ? 100 : 0;
        }
      }
    } else if (node.kind === "clock-element") {
      const headerId = node.id.split(":")[0];
      const clockNode = result.nodes.find((entry) => entry.id === headerId);
      const clockData = clocks.find((entry) => entry.name === clockNode?.label);
      if (clockData) {
        const offset = { LacI: 0, TetR: 1 / 3, cI: 2 / 3 }[node.label] ?? 0;
        const phase = ((sim.time[index] / clockData.period) + clockData.phase + offset) % 1;
        if (clockData.family === "coincidence") {
          nodeValues[node.id] = sim.series[`clock:${clockData.name}`]?.[index] ?? 0;
        } else if (clockData.kind === "trace" && clockData.trace?.length) {
          const traceIndex = Math.floor(phase * clockData.trace.length) % clockData.trace.length;
          nodeValues[node.id] = clockData.trace[traceIndex];
        } else {
          nodeValues[node.id] =
            clockData.kind === "pulse"
              ? phase < clockData.width / clockData.period ? 100 : 0
              : 50 + 50 * Math.sin(2 * Math.PI * phase);
        }
      }
    }
    else if (node.id.startsWith("q")) nodeValues[node.id] = sim.series.gate?.[index] ?? 0;
  }

  return (
    <div className="design-view">
      <div className="section-head">
        <div>
          <h3>Compiled circuit</h3>
          <p>
            The full regulatory circuit: repressilator, counter registers, conditions and reporter. Click a clock
            to tune it live; select any node to inspect its parts.
          </p>
        </div>
        <div className="live-control">
          <span className="live-dot" />
          <span className="live-time">
            t = {sim.time[index].toFixed(0)} / {sim.time[sim.time.length - 1].toFixed(0)} {result.unit}
          </span>
          {resettableClock ? (
            <button
              type="button"
              className="text-button"
              onClick={injectInducer}
            >
              Inject inducer
            </button>
          ) : null}
          <button type="button" className="text-button" onClick={() => setPlaying((value) => !value)}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <div className="graph-panel" ref={graphRef}>
        <NetworkGraph
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selectedNode}
          onSelect={onSelectedNode}
          onNodeClick={(node, event) => {
            if (node.kind !== "clock") return;
            setNodeEditor({ node, x: event.clientX, y: event.clientY });
          }}
          ariaLabel="Temporal condition graph"
          nodeValues={nodeValues}
          nodeDetails={nodeDetails}
        />
        {nodeEditor ? (
          <TemporalClockEditor
            editor={nodeEditor}
            clock={result.clocks.find((entry) => entry.name === nodeEditor.node.label)}
            override={overrides[nodeEditor.node.label]}
            unit={result.unit}
            currentTime={sim.time[index]}
            onInject={injectInducer}
            onChange={(patch) => {
              const name = nodeEditor.node.label;
              setOverrides((current) => ({
                ...current,
                [name]: { ...(current[name] || {}), ...patch },
              }));
            }}
            onReset={() => {
              const name = nodeEditor.node.label;
              setOverrides((current) => {
                const next = { ...current };
                delete next[name];
                return next;
              });
            }}
            onClose={() => setNodeEditor(null)}
          />
        ) : null}
      </div>
      {result.clocks.some((clock) => clock.family === "counter" || clock.family === "recombinase_counter") ? (
        <p className="graph-caption">
          Counter bits are a binary register; the construct assembles the register from real attB/attP and
          integrase cassettes, and each simultaneous register gets a disjoint integrase set. The final decode
          and carry are promoter-level thresholds, not phase windows. Scroll horizontally to see the full circuit.
        </p>
      ) : null}

      <SignalStrip
        sim={sim}
        output={result.output}
        omitKeys={clocks
          .filter((clock) => clock.period < result.duration / 20)
          .map((clock) => `clock:${clock.name}`)}
      />

      <div className="temporal-grid">
        <div>
          <div className="section-head compact">
            <div>
              <h3>Phase windows</h3>
              <p>Highlighted arcs are the phase intervals that satisfy the condition.</p>
            </div>
          </div>
          <div className="phase-grid">
            {clocks.length ? (
              clocks.map((clock) => (
                <PhaseWheel
                  key={clock.name}
                  clock={clock}
                  unit={result.unit}
                  windows={result.windows.filter((window) => window.clock === clock.name)}
                  levelGate={result.condition.includes(`${clock.name} >= `)}
                />
              ))
            ) : (
              <div className="note-panel">This design uses absolute time only; no clock phase is defined.</div>
            )}
          </div>
        </div>

        <div className="condition-card">
          <span className="eyebrow">Reporter condition</span>
          <code>{result.condition}</code>
          <p>
            Output <strong>{result.output}</strong> rises while the condition is true and relaxes when it is false.
            The timeline tab shows the full waveform.
          </p>
          <div className="condition-meta">
            <span>{m.clocks} clocks</span>
            <span>{m.conditions} conditions</span>
            <span>{m.duration_min.toFixed(0)} {result.unit}</span>
          </div>
        </div>
      </div>

      <div className="metric-grid">
        <Metric label="Duty cycle" value={`${Math.round(m.duty_cycle * 100)}%`} hint="Fraction of the run above 50 a.u." />
        <Metric label="Pulses" value={m.pulses} hint="Rising crossings of 50 a.u." />
        <Metric label="First on" value={m.first_on_min === null ? "—" : `${m.first_on_min.toFixed(0)} ${result.unit}`} />
        <Metric label="Output range" value={`${m.output_min.toFixed(0)}–${m.output_max.toFixed(0)}`} />
        <Metric label="Clocks" value={m.clocks} />
        <Metric label="Conditions" value={m.conditions} />
      </div>
    </div>
  );
}

function arcPath(cx, cy, r, start, end) {
  const a0 = ((start * 360 - 90) * Math.PI) / 180;
  const a1 = ((end * 360 - 90) * Math.PI) / 180;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = end - start > 0.5 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function PhaseWheel({ clock, unit, windows, levelGate }) {
  const size = 158;
  const cx = size / 2;
  const cy = size / 2;
  const r = 54;
  const unique = [];
  const seen = new Set();
  for (const window of windows) {
    const key = `${window.start_phase}-${window.end_phase}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(window);
  }
  return (
    <div className="phase-wheel">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${clock.name} phase windows`}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#eef2f1" strokeWidth="14" />
        {unique.map((window) => (
          <path
            key={`${window.start_phase}-${window.end_phase}`}
            d={arcPath(cx, cy, r, window.start_phase, window.end_phase)}
            fill="none"
            stroke="#0b6b5f"
            strokeWidth="14"
            strokeLinecap="butt"
          />
        ))}
        {[0, 0.25, 0.5, 0.75].map((phase) => {
          const angle = ((phase * 360 - 90) * Math.PI) / 180;
          const x0 = cx + (r + 9) * Math.cos(angle);
          const y0 = cy + (r + 9) * Math.sin(angle);
          const x1 = cx + (r + 14) * Math.cos(angle);
          const y1 = cy + (r + 14) * Math.sin(angle);
          const tx = cx + (r + 24) * Math.cos(angle);
          const ty = cy + (r + 24) * Math.sin(angle);
          return (
            <g key={phase}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#b9c4c7" strokeWidth="1" />
              <text
                x={tx}
                y={ty + 3}
                textAnchor="middle"
                fontFamily="IBM Plex Mono"
                fontSize="7"
                fill="#8a969c"
              >
                {phase === 0 ? "0" : phase === 0.25 ? "¼" : phase === 0.5 ? "½" : "¾"}
              </text>
            </g>
          );
        })}
        <line x1={cx} y1={cy - r} x2={cx} y2={cy - r - 8} stroke="#a86417" strokeWidth="2" />
        <circle cx={cx} cy={cy - r} r="3" fill="#a86417" />
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          fontFamily="Source Serif 4, Georgia, serif"
          fontSize="17"
          fontWeight="600"
          fill="#0f1b24"
        >
          {clock.name}
        </text>
        <text
          x={cx}
          y={cy + 13}
          textAnchor="middle"
          fontFamily="IBM Plex Mono"
          fontSize="7"
          fill="#617077"
        >
          P = {clock.period.toFixed(0)} {unit}
        </text>
      </svg>
      <span className="phase-caption">
        {unique.length ? `${unique.length} window${unique.length > 1 ? "s" : ""}` : levelGate ? "level threshold" : "no phase gate"}
      </span>
    </div>
  );
}

function Metric({ label, value, hint }) {
  return (
    <div className="metric" title={hint}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import EditorPanel from "./EditorPanel";
import DesignView from "./DesignView";
import SimulationView from "./SimulationView";
import ConstructView from "./ConstructView";
import LibraryView from "./LibraryView";

const RESULT_TABS = {
  boolean: [
    { id: "design", label: "Design" },
    { id: "simulation", label: "Simulation" },
    { id: "construct", label: "Construct" },
  ],
  analog: [
    { id: "design", label: "Design" },
    { id: "construct", label: "Construct" },
  ],
  temporal: [
    { id: "design", label: "Design" },
    { id: "construct", label: "Construct" },
  ],
  state: [
    { id: "design", label: "Design" },
    { id: "construct", label: "Construct" },
  ],
  adder: [
    { id: "design", label: "Design" },
    { id: "construct", label: "Construct" },
  ],
};

export default function Workspace({
  code,
  onCode,
  examples,
  exampleId,
  onExample,
  host,
  hostNames,
  onHost,
  build,
  onBuild,
  logs,
  status,
  elapsed,
  onRun,
  result,
  mode,
  tab,
  onTab,
  stale,
  selectedPart,
  onSelectedPart,
  selectedNode,
  onSelectedNode,
}) {
  const tabs = [
    { id: "program", label: "Program" },
    ...RESULT_TABS[mode],
    { id: "library", label: "Library" },
  ];
  const effectiveTab = tab === "program" || tab === "library" || result ? tab : "program";
  const [stateSpec, setStateSpec] = useState(result?.state_spec ?? null);
  const [liveMetrics, setLiveMetrics] = useState(null);
  useEffect(() => setLiveMetrics(null), [result]);

  useEffect(() => {
    setStateSpec(result?.state_spec ?? null);
  }, [result]);

  return (
    <section className="panel workspace-panel" aria-label="Workbench">
      <nav className="workspace-tabs" role="tablist" aria-label="Workbench views">
        <div className="tab-set">
          {tabs.map((entry) => {
            const disabled = entry.id !== "program" && entry.id !== "library" && !result;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={effectiveTab === entry.id}
                className={effectiveTab === entry.id ? "active" : ""}
                onClick={() => onTab(entry.id)}
                disabled={disabled}
              >
                {entry.label}
                {disabled ? <span className="tab-lock">run first</span> : null}
              </button>
            );
          })}
        </div>
        <span className="workspace-tab-meta">
          {result ? result.organism : status === "running" ? "compiling" : "no artifact"}
        </span>
      </nav>

      {effectiveTab === "library" ? (
        <div className="workspace-body">
          <LibraryView />
        </div>
      ) : effectiveTab === "program" ? (
        <EditorPanel
          code={code}
          onCode={onCode}
          examples={examples}
          exampleId={exampleId}
          onExample={onExample}
          host={host}
          hostNames={hostNames}
          onHost={onHost}
          build={build}
          onBuild={onBuild}
          logs={logs}
          status={status}
          elapsed={elapsed}
          onRun={onRun}
        />
      ) : (
        <div className="workspace-body">
          <ResultBar result={result} stale={stale} liveMetrics={liveMetrics} />
          {effectiveTab === "design" ? (
            <DesignView
              result={result}
              stateSpec={stateSpec}
              onStateSpec={setStateSpec}
              selectedNode={selectedNode}
              onSelectedNode={onSelectedNode}
              onLiveMetrics={setLiveMetrics}
            />
          ) : null}
          {effectiveTab === "simulation" ? <SimulationView result={result} /> : null}
          {effectiveTab === "construct" ? (
            <ConstructView
              result={result}
              selectedPart={selectedPart}
              onSelectedPart={onSelectedPart}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}

function ResultBar({ result, stale, liveMetrics }) {
  if (!result) return null;
  const analog = result.mode === "analog";
  const temporal = result.mode === "temporal";
  const state = result.mode === "state";
  const adder = result.mode === "adder";
  const metrics = temporal && liveMetrics ? liveMetrics : result.metrics;
  return (
    <>
      <div className="result-bar">
        <div className="result-bar-stats">
          {adder ? (
            <>
              <Stat label="Width" value={`${result.bits} + ${result.bits} bit`} />
              <Stat label="Gates" value={result.gates.length} />
              <Stat label="Reporters" value={result.outputs.length} />
              <Stat label="DNA" value={`${result.dna_length.toLocaleString()} bp`} />
            </>
          ) : state ? (
            <>
              <Stat label="Switches" value={result.metrics.switches} />
              <Stat label="Final output" value={result.metrics.final_output.toFixed(1)} />
              <Stat label="Memory" value={result.metrics.memory_retained ? "retained" : "not retained"} />
              <Stat label="DNA" value={`${result.dna_length.toLocaleString()} bp`} />
              <Stat label="Reporter" value={result.build?.reporter_label || "—"} />
            </>
          ) : temporal ? (
            <>
              <Stat label="Duty cycle" value={`${Math.round(metrics.duty_cycle * 100)}%`} />
              <Stat label="Pulses" value={metrics.pulses} />
              <Stat label="Clocks" value={metrics.clocks} />
              <Stat label="DNA" value={`${result.dna_length.toLocaleString()} bp`} />
            </>
          ) : analog ? (
            <>
              <Stat label="Output" value={result.metrics.output_label} mono />
              <Stat label="Operations" value={result.metrics.operations} />
              <Stat label="Range" value={`${result.metrics.out_min.toFixed(1)}–${result.metrics.out_max.toFixed(1)}`} />
              <Stat label="DNA" value={`${result.dna_length.toLocaleString()} bp`} />
              <Stat label="Reporter" value={result.build?.reporter_label || "—"} />
            </>
          ) : (
            <>
              <Stat label="Truth table" value={`${result.best.matches}/${result.truth_table.length}`} />
              <Stat label="Gates" value={result.best.gates.length} />
              <Stat label="Output" value={result.best.output} mono />
              <Stat label="DNA" value={`${result.best.dna_length.toLocaleString()} bp`} />
              <Stat label="Reporter" value={result.build?.reporter_label || "—"} />
            </>
          )}
        </div>
        <span className="mono-pill">{result.organism}</span>
      </div>
      {stale ? (
        <div className="notice warn">
          <AlertTriangle size={14} />
          <span>Build settings changed. Run the compiler again to refresh this artifact.</span>
        </div>
      ) : null}
    </>
  );
}

function Stat({ label, value, mono }) {
  return (
    <div className="result-stat">
      <span>{label}</span>
      <strong className={mono ? "mono" : ""}>{value}</strong>
    </div>
  );
}

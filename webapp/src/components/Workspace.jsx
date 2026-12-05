import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import EditorPanel from "./EditorPanel";
import RunControls from "./RunControls";
import Select from "./Select";
import DesignView from "./DesignView";
import SimulationView from "./SimulationView";
import ConstructView from "./ConstructView";
import LibraryView from "./LibraryView";
import { tuneTemporalSimulation } from "../lib/temporal";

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
  const tabs = [...RESULT_TABS[mode], { id: "library", label: "Library" }];
  const effectiveTab = tab === "library" || result ? tab : "design";
  const exampleGroups = examples.reduce((acc, example) => {
    (acc[example.group] ||= []).push(example);
    return acc;
  }, {});
  const exampleOptions = Object.entries(exampleGroups).flatMap(([group, entries]) =>
    entries.map((example) => ({ value: example.id, label: example.label, group })),
  );
  const [stateSpec, setStateSpec] = useState(result?.state_spec ?? null);
  const [temporalOverrides, setTemporalOverrides] = useState({});
  const [codeWidth, setCodeWidth] = useState(46);
  const splitRef = useRef(null);
  useEffect(() => {
    setTemporalOverrides({});
  }, [result]);
  const tunedTemporal = useMemo(
    () => (result?.mode === "temporal" ? tuneTemporalSimulation(result, temporalOverrides) : null),
    [result, temporalOverrides],
  );
  const hasTuning = Object.keys(temporalOverrides).length > 0;
  const liveMetrics = hasTuning ? tunedTemporal?.metrics ?? null : null;

  function beginResize(event) {
    event.preventDefault();
    const rect = splitRef.current?.getBoundingClientRect();
    if (!rect) return;
    const move = (pointer) => {
      const percent = ((pointer.clientX - rect.left) / rect.width) * 100;
      setCodeWidth(Math.min(68, Math.max(30, percent)));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  function nudgeResize(delta) {
    setCodeWidth((current) => Math.min(68, Math.max(30, current + delta)));
  }

  useEffect(() => {
    setStateSpec(result?.state_spec ?? null);
  }, [result]);

  return (
    <section className="panel workspace-panel" aria-label="Workbench">
      <div className="workspace-topbar">
        {result ? (
          <nav className="workspace-tabs" role="tablist" aria-label="Artifact views">
            <div className="tab-set">
              {tabs.map((entry) => {
                const disabled = (entry.id === "simulation" || entry.id === "construct") && !result;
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
                  </button>
                );
              })}
            </div>
          </nav>
        ) : null}
        <div className="workspace-topbar-right">
          <div className="workspace-example">
            <Select
              value={exampleId}
              options={exampleOptions}
              onChange={onExample}
              ariaLabel="Example program"
              className="select-example"
            />
          </div>
          <RunControls status={status} elapsed={elapsed} onRun={onRun} />
        </div>
      </div>

      <div
        className={result ? "workspace-split" : "workspace-single"}
        ref={splitRef}
        style={{ "--code-width": `${codeWidth}%` }}
      >
        <div className="workspace-code">
          <EditorPanel code={code} onCode={onCode} logs={logs} />
        </div>

        {result ? (
          <>
            <div
              className="workspace-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the program and artifact panes"
          aria-valuemin={30}
          aria-valuemax={68}
          aria-valuenow={Math.round(codeWidth)}
          tabIndex={0}
          onPointerDown={beginResize}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") nudgeResize(-2);
            if (event.key === "ArrowRight") nudgeResize(2);
          }}
        />

        <div className="workspace-artifact">
          {effectiveTab === "library" ? (
            <div className="workspace-body">
              <LibraryView />
            </div>
          ) : !result ? (
            <div className="workspace-empty">
              <p>
                {status === "running"
                  ? "Compiling the program."
                  : status === "error"
                    ? "The program did not compile. See the log."
                    : "Run the program to build a design."}
              </p>
            </div>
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
                  temporalOverrides={temporalOverrides}
                  onTemporalOverrides={setTemporalOverrides}
                  tunedTemporal={tunedTemporal}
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
            </div>
          </>
        ) : null}
      </div>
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

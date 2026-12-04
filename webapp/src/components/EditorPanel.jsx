import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import { Terminal } from "lucide-react";
import Select from "./Select";
import { HOSTS } from "../lib/hosts";

export default function EditorPanel({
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
}) {
  const hostInfo = HOSTS[host] || HOSTS["E. coli K-12"];
  const groups = examples.reduce((acc, example) => {
    (acc[example.group] ||= []).push(example);
    return acc;
  }, {});
  const exampleOptions = Object.entries(groups).flatMap(([group, entries]) =>
    entries.map((example) => ({ value: example.id, label: example.label, group })),
  );

  return (
    <div className="program-view">
      <div className="program-main">
        <div className="program-head">
          <div>
            <div className="eyebrow">Program</div>
            <h2>Circuit specification</h2>
          </div>
          <div className="example-select">
            <span>Example</span>
            <Select
              value={exampleId}
              options={exampleOptions}
              onChange={onExample}
              ariaLabel="Example program"
              className="select-example"
            />
          </div>
        </div>

        <div className="editor-frame">
          <CodeMirror
            value={code}
            height="470px"
            theme={oneDark}
            extensions={[python()]}
            onChange={onCode}
            basicSetup={{
              lineNumbers: true,
              foldGutter: true,
              highlightActiveLine: true,
              highlightActiveLineGutter: true,
              autocompletion: false,
            }}
          />
        </div>

        <div className="editor-status">
          <span className={`status-dot tone-${status === "error" ? "bad" : status === "running" ? "warn" : "ok"}`} />
          <span>Pyodide · Python 3.12 · local WebAssembly</span>
          <span className="editor-time">
            {status === "running" ? `${elapsed.toFixed(1)} s` : status === "complete" ? "compiled" : ""}
          </span>
        </div>

        <div className="panel-subhead">
          <span>
            <Terminal size={13} /> Compiler log
          </span>
          <span className="run-hint">⌘↵ to run</span>
        </div>
        <pre className="log-view" aria-live="polite">
          {logs.length ? logs.join("\n") : "No compilation yet. Choose a target, set the build parameters, and run."}
        </pre>
      </div>

      <aside className="build-column">
        <BuildCard
          host={host}
          hostNames={hostNames}
          onHost={onHost}
          hostInfo={hostInfo}
          build={build}
          onBuild={onBuild}
        />
        <div className="model-note">
          <span className="eyebrow">Model</span>
          <p>
            Boolean targets are compiled to NOR/NOT gates; analog targets use continuous Hill transfer functions.
            Part sequences and constructs are representative assemblies, not sequence-validated designs.
          </p>
        </div>
      </aside>
    </div>
  );
}

function BuildCard({ host, hostNames, onHost, hostInfo, build, onBuild }) {
  return (
    <div className="build-card">
      <div className="build-head">
        <span className="eyebrow">Build parameters</span>
        <span className="mono-pill">{hostInfo.short}</span>
      </div>

      <div className="build-grid">
        <Field label="Chassis">
          <Select
            value={host}
            options={hostNames.map((name) => ({ value: name, label: name }))}
            onChange={onHost}
            ariaLabel="Chassis"
          />
        </Field>
        <Field label="Promoter">
          <Select
            value={build.promoter}
            options={[
              { value: "native", label: "Native" },
              { value: "strong", label: "Strong" },
              { value: "weak", label: "Weak" },
            ]}
            onChange={(value) => onBuild("promoter", value)}
            ariaLabel="Promoter strength"
          />
        </Field>
        <Field label="RBS">
          <Select
            value={build.rbs}
            options={[
              { value: "host", label: "Host native" },
              { value: "strong", label: "Strong" },
              { value: "weak", label: "Weak" },
            ]}
            onChange={(value) => onBuild("rbs", value)}
            ariaLabel="RBS strength"
          />
        </Field>
        <Field label="Terminator">
          <Select
            value={build.terminator}
            options={[
              { value: "B0015", label: "B0015" },
              { value: "rrnB", label: "rrnB" },
              { value: "td", label: "td" },
            ]}
            onChange={(value) => onBuild("terminator", value)}
            ariaLabel="Terminator"
          />
        </Field>
        <Field label="Backbone">
          <Select
            value={build.backbone}
            options={[
              { value: "host", label: "Host native" },
              { value: "high-copy", label: "High copy" },
              { value: "low-copy", label: "Low copy" },
            ]}
            onChange={(value) => onBuild("backbone", value)}
            ariaLabel="Backbone copy number"
          />
        </Field>
        <Field label="Reporter">
          <Select
            value={build.reporter}
            options={[
              { value: "sfGFP", label: "sfGFP · green" },
              { value: "mCherry", label: "mCherry · red" },
              { value: "mScarlet", label: "mScarlet · red" },
              { value: "mTurquoise2", label: "mTurquoise2 · cyan" },
              { value: "NanoLuc", label: "NanoLuc · luciferase" },
            ]}
            onChange={(value) => onBuild("reporter", value)}
            ariaLabel="Reporter protein"
          />
        </Field>
      </div>

      <dl className="build-stats">
        <div>
          <dt>Envelope</dt>
          <dd>{hostInfo.gram}</dd>
        </div>
        <div>
          <dt>GC</dt>
          <dd>{hostInfo.gc}%</dd>
        </div>
        <div>
          <dt>Doubling</dt>
          <dd>{hostInfo.doubling} min</dd>
        </div>
        <div>
          <dt>Temperature</dt>
          <dd>{hostInfo.temp} °C</dd>
        </div>
        <div className="wide">
          <dt>Origin</dt>
          <dd>{hostInfo.origin}</dd>
        </div>
      </dl>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="build-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

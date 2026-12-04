import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Github,
  Loader2,
  Play,
} from "lucide-react";

const STATUS = {
  booting: { label: "Loading Python", tone: "warn", icon: Loader2, spin: true },
  ready: { label: "Ready", tone: "ok", icon: CheckCircle2 },
  running: { label: "Compiling", tone: "warn", icon: Loader2, spin: true },
  complete: { label: "Design complete", tone: "ok", icon: CheckCircle2 },
  error: { label: "Compile error", tone: "bad", icon: AlertTriangle },
};

function StatusPill({ status, elapsed }) {
  const entry = STATUS[status] || STATUS.ready;
  const Icon = entry.icon;
  return (
    <span className={`status-pill tone-${entry.tone}`}>
      <Icon size={13} className={entry.spin ? "spin" : ""} />
      <span>{entry.label}</span>
      {status === "running" ? <span className="status-time">{elapsed.toFixed(1)} s</span> : null}
    </span>
  );
}

export default function Header({ status, elapsed, onRun, onPrimer }) {
  const busy = status === "running" || status === "booting";
  return (
    <header className="masthead">
      <div className="brand">
        <h1>SYNAPSE</h1>
        <p className="tagline">
          A compiler, simulator, and construct workbench for synthetic gene circuits.
        </p>
      </div>

      <div className="masthead-side">
        <div className="status-row">
          <StatusPill status={status} elapsed={elapsed} />
        </div>

        <div className="control-row">
          <button type="button" className="run-button" onClick={onRun} disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" /> : <Play size={15} fill="currentColor" />}
            <span>{busy ? "Running…" : "Run design"}</span>
          </button>
        </div>

        <div className="header-links">
          {onPrimer ? (
            <button type="button" className="header-link" onClick={onPrimer}>
              <BookOpen size={12} /> Main page
            </button>
          ) : null}
          <span className="dot">·</span>
          <a href="https://github.com/abs0luty/synapse" target="_blank" rel="noreferrer">
            <Github size={12} /> GitHub
          </a>
          <span className="dot">·</span>
          <a
            href={`${import.meta.env.BASE_URL}SYNAPSE_TECHNICAL_REPORT.pdf`}
            target="_blank"
            rel="noreferrer"
          >
            <BookOpen size={12} /> Technical report
          </a>
        </div>
      </div>
    </header>
  );
}

import { AlertTriangle, CheckCircle2, Loader2, Play } from "lucide-react";

const STATUS = {
  booting: { label: "Loading", tone: "warn", icon: Loader2, spin: true },
  ready: { label: "Ready", tone: "ok", icon: CheckCircle2 },
  running: { label: "Compiling", tone: "warn", icon: Loader2, spin: true },
  complete: { label: "Complete", tone: "ok", icon: CheckCircle2 },
  error: { label: "Error", tone: "bad", icon: AlertTriangle },
};

export default function RunControls({ status, elapsed, onRun }) {
  const entry = STATUS[status] || STATUS.ready;
  const Icon = entry.icon;
  const busy = status === "running" || status === "booting";
  return (
    <div className="run-controls">
      <span className={`status-pill tone-${entry.tone}`}>
        <Icon size={13} className={entry.spin ? "spin" : ""} />
        <span>{entry.label}</span>
        {status === "running" ? <span className="status-time">{elapsed.toFixed(1)} s</span> : null}
      </span>
      <button type="button" className="run-button" onClick={onRun} disabled={busy}>
        {busy ? <Loader2 size={15} className="spin" /> : <Play size={15} fill="currentColor" />}
        <span>{busy ? "Running" : "Run design"}</span>
      </button>
    </div>
  );
}

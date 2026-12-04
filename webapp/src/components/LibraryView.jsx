import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  LIBRARY,
  LIBRARY_CATEGORIES,
  LIBRARY_ENVIRONMENTS,
  LIBRARY_ISSUES,
} from "../lib/library";
import { copyText } from "../lib/format";

export default function LibraryView() {
  const [category, setCategory] = useState("All");
  const [environment, setEnvironment] = useState("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(LIBRARY[0].id);
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return LIBRARY.filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (environment !== "All" && entry.host !== environment) return false;
      if (!needle) return true;
      return `${entry.name} ${entry.type} ${entry.host} ${entry.source}`
        .toLowerCase()
        .includes(needle);
    });
  }, [category, environment, query]);

  const selected = LIBRARY.find((entry) => entry.id === selectedId) || filtered[0] || LIBRARY[0];

  async function copySequence() {
    if (!selected.sequence) return;
    const ok = await copyText(`${selected.sequence}\n`);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="library-view">
      <div className="section-head">
        <div>
          <h3>Part library</h3>
          <p>
            Parts are pinned to a host, medium and temperature. K and n are design values unless marked
            measured; sequences are registry parts or representative sequences. Change the environment and
            the effective parameters change with it.
          </p>
        </div>
        <span className={`mono-pill${LIBRARY_ISSUES.length ? " bad" : " ok"}`}>
          {LIBRARY.length} entries · {LIBRARY_ISSUES.length ? `${LIBRARY_ISSUES.length} schema issues` : "strict schema"}
        </span>
      </div>

      <div className="library-toolbar">
        <div className="segmented small" role="group" aria-label="Part category">
          {LIBRARY_CATEGORIES.map((name) => (
            <button
              key={name}
              type="button"
              className={category === name ? "active" : ""}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="library-filters">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter parts"
            aria-label="Filter parts"
          />
          <select value={environment} onChange={(event) => setEnvironment(event.target.value)} aria-label="Environment">
            {LIBRARY_ENVIRONMENTS.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="library-layout">
        <div className="library-list" role="list">
          {filtered.length ? (
            filtered.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="listitem"
                className={`library-row${selected.id === entry.id ? " active" : ""}`}
                onClick={() => setSelectedId(entry.id)}
              >
                <span className="library-row-name">{entry.name}</span>
                <span className="library-row-meta">
                  {entry.category} · {entry.host} · {entry.temperature} °C
                </span>
                <span className="library-row-foot">
                  <span className={`library-status ${entry.status}`}>{entry.status}</span>
                  <code>{entry.length.toLocaleString()} {entry.sequence ? "bp" : ""}</code>
                </span>
              </button>
            ))
          ) : (
            <div className="note-panel">No parts match this filter.</div>
          )}
        </div>

        <div className="library-detail">
          <div className="library-detail-head">
            <div>
              <span className="eyebrow">{selected.category} · {selected.type}</span>
              <h4>{selected.name}</h4>
            </div>
            <span className={`mono-pill${selected.issues.length ? " bad" : " ok"}`}>
              {selected.issues.length ? "schema issue" : "schema ok"}
            </span>
          </div>

          <div className="library-meta">
            <span><b>Host</b>{selected.host}</span>
            <span><b>Medium</b>{selected.medium}</span>
            <span><b>Temperature</b>{selected.temperature} °C</span>
            <span><b>Length</b>{selected.length.toLocaleString()} bp</span>
            <span><b>GC</b>{selected.gc === null ? "—" : `${selected.gc}%`}</span>
            <span><b>Status</b>{selected.status}</span>
          </div>

          <table className="library-params">
            <thead>
              <tr><th>Parameter</th><th>Value</th><th>Unit</th></tr>
            </thead>
            <tbody>
              {selected.params.map(([label, value, unit]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{value}</td>
                  <td>{unit}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="library-sequence-head">
            <span className="eyebrow">Sequence</span>
            {selected.sequence ? (
              <button type="button" className="text-button" onClick={copySequence}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy sequence"}
              </button>
            ) : null}
          </div>
          {selected.sequence ? (
            <p className="library-sequence">{selected.sequence}</p>
          ) : (
            <div className="note-panel">{selected.sequenceNote}</div>
          )}

          <div className="library-source">
            <strong>Source.</strong> {selected.source}
          </div>
          <div className="library-source">
            <strong>Notes.</strong> {selected.notes}
          </div>
        </div>
      </div>
    </div>
  );
}

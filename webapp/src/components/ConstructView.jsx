import { useMemo, useRef, useState } from "react";
import SeqViz from "seqviz";
import { AlignJustify, Check, CircleDot, Copy, X } from "lucide-react";
import { colorForPart } from "../lib/parts";
import { copyText, formatBp, gcPercent } from "../lib/format";

export default function ConstructView({ result, selectedPart, onSelectedPart }) {
  const [view, setView] = useState("linear");
  const [copied, setCopied] = useState("");
  const [popover, setPopover] = useState(null);
  const clickRef = useRef({ x: 0, y: 0 });
  const parts = result.parts || [];
  const dna = result.dna;

  const annotations = useMemo(
    () =>
      parts.map((part, index) => ({
        start: part.start,
        end: part.end,
        name: `${index + 1}. ${part.name}`,
        direction: 1,
        color: colorForPart(part, index),
      })),
    [parts],
  );

  async function copy(value, label) {
    const ok = await copyText(value);
    setCopied(ok ? label : "");
    if (ok) window.setTimeout(() => setCopied(""), 1400);
  }

  function copyFasta() {
    const fasta = `>synapse_construct\n${(dna.match(/.{1,80}/g) || []).join("\n")}\n`;
    copy(fasta, "fasta");
  }

  function handleClick(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    clickRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function handleSelection(selection) {
    if (!selection) return;
    const start = selection.start ?? selection.startIndex;
    const end = selection.end ?? selection.endIndex;
    if (start === undefined || end === undefined) return;
    const index = parts.findIndex((part) => start < part.end && end > part.start);
    if (index < 0) {
      setPopover(null);
      onSelectedPart(null);
      return;
    }
    setPopover({ index, x: clickRef.current.x, y: clickRef.current.y });
    onSelectedPart(index);
  }

  function closePopover() {
    setPopover(null);
    onSelectedPart(null);
  }

  return (
    <div className="construct-view">
      <div className="section-head">
        <div>
          <h3>Construct</h3>
          <p>
            {result.mode === "adder" ? (
              <>
                Reporters: <strong>{result.outputs.map((output) => output.reporter).join(", ")}</strong>, one per
                result bit.
              </>
            ) : (
              <>
                Reporter: <strong>{result.build?.reporter_label || "reporter"}</strong>{" "}
                ({result.build?.reporter_kind || "output protein"}).
                {result.toxin ? (
                  <>
                    {" "}
                    Toxin: <strong>{result.toxin}</strong>.
                  </>
                ) : null}
              </>
            )}{" "}
            Click any annotation to open its details in place. Use the linear viewer for sequence-level inspection and
            the circular viewer for the plasmid architecture.
          </p>
        </div>
        <div className="construct-actions">
          <button type="button" className="text-button" onClick={copyFasta}>
            {copied === "fasta" ? <Check size={13} /> : <Copy size={13} />}
            {copied === "fasta" ? "Copied FASTA" : "Copy FASTA"}
          </button>
        </div>
      </div>

      <div className="construct-toolbar">
        <div className="segmented small" role="group" aria-label="Construct view">
          <button type="button" className={view === "linear" ? "active" : ""} onClick={() => setView("linear")}>
            <AlignJustify size={13} /> SeqViz linear
          </button>
          <button type="button" className={view === "circular" ? "active" : ""} onClick={() => setView("circular")}>
            <CircleDot size={13} /> SeqViz circular
          </button>
        </div>
        <span className="mono-pill">
          {formatBp(dna.length)} bp · GC {gcPercent(dna).toFixed(1)}%
        </span>
      </div>

      {view === "linear" ? (
        <div className="seqviz-stage" onClick={handleClick}>
          <SeqViz
            key={view}
            seq={dna}
            name="SYNAPSE construct"
            annotations={annotations}
            viewer="linear"
            showComplement={false}
            showIndex
            disableExternalFonts
            onSelection={handleSelection}
            style={{ height: "620px" }}
          />
          {popover ? (
            <PartPopover
              part={parts[popover.index]}
              index={popover.index}
              dna={dna}
              x={popover.x}
              y={popover.y}
              copied={copied}
              onCopy={copy}
              onClose={closePopover}
            />
          ) : null}
        </div>
      ) : (
        <div className="circular-layout">
          <div className="seqviz-stage circular-stage" onClick={handleClick}>
            <SeqViz
              key={view}
              seq={dna}
              name="SYNAPSE construct"
              annotations={annotations}
              viewer="circular"
              showComplement={false}
              showIndex={false}
              disableExternalFonts
              rotateOnScroll
              onSelection={handleSelection}
              style={{ height: "560px" }}
            />
            {popover ? (
              <PartPopover
                part={parts[popover.index]}
                index={popover.index}
                dna={dna}
                x={popover.x}
                y={popover.y}
                copied={copied}
                onCopy={copy}
                onClose={closePopover}
              />
            ) : null}
          </div>
          <aside className="circular-side">
            <span className="eyebrow">Parts in this construct</span>
            <p>Click a part name or an arc to open its details in place.</p>
            <div className="circular-parts">
              {parts.map((part, index) => (
                <button
                  type="button"
                  key={`${part.name}-${index}`}
                  className={`circular-part${selectedPart === index ? " selected" : ""}`}
                  onClick={() => {
                    onSelectedPart(index);
                    setPopover({ index, x: 20, y: 20 });
                  }}
                >
                  <i style={{ background: colorForPart(part, index) }} />
                  <span className="circular-part-name">{part.name}</span>
                  <span className="circular-part-role">{part.role}</span>
                  <span className="circular-part-len">{formatBp(part.end - part.start)} bp</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}
      <p className="viewer-hint">
        {view === "linear"
          ? "Click an annotation band to inspect that part in place. Scroll horizontally to move through the construct."
          : "Click an arc to inspect that part in place. Scroll over the map to rotate it."}
      </p>
    </div>
  );
}

function PartPopover({ part, index, dna, x, y, copied, onCopy, onClose }) {
  if (!part) return null;
  const seq = dna.slice(part.start, part.end);
  const preview = seq.slice(0, 120);
  const color = colorForPart(part, index);
  const left = Math.max(8, Math.min(x + 12, 360));
  const top = Math.max(8, Math.min(y + 12, 300));

  return (
    <div
      className="part-popover"
      style={{ left, top }}
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-label={`Part ${index + 1}: ${part.name}`}
    >
      <div className="popover-head">
        <span className="eyebrow">
          <span className="part-swatch" style={{ background: color }} /> Part {index + 1}
        </span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close part details">
          <X size={13} />
        </button>
      </div>
      <strong className="popover-name">{part.name}</strong>
      <span className="popover-role">{part.role}</span>
      <dl className="popover-stats">
        <div>
          <dt>Start</dt>
          <dd>{formatBp(part.start)}</dd>
        </div>
        <div>
          <dt>End</dt>
          <dd>{formatBp(part.end)}</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>{formatBp(part.end - part.start)} bp</dd>
        </div>
        <div>
          <dt>GC</dt>
          <dd>{gcPercent(seq).toFixed(1)}%</dd>
        </div>
      </dl>
      <div className="popover-seq">
        <span>5′ → 3′ · first {Math.min(120, seq.length)} bp</span>
        <code>
          {preview.split("").map((base, baseIndex) => (
            <span key={baseIndex} className={`base-${base.toLowerCase()}`}>
              {base}
            </span>
          ))}
          {seq.length > 120 ? <span className="sequence-ellipsis"> …</span> : null}
        </code>
      </div>
      <button type="button" className="text-button" onClick={() => onCopy(seq, "part")}>
        {copied === "part" ? <Check size={12} /> : <Copy size={12} />}
        {copied === "part" ? "Copied" : "Copy part"}
      </button>
    </div>
  );
}

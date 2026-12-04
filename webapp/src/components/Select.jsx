import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export default function Select({ value, options, onChange, ariaLabel, className = "" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups = [];
  for (const option of options) {
    const name = option.group || "";
    let group = groups.find((entry) => entry.name === name);
    if (!group) {
      group = { name, items: [] };
      groups.push(group);
    }
    group.items.push(option);
  }

  function choose(next) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className={`select ${className}`} ref={rootRef}>
      <button
        type="button"
        className={`select-trigger${open ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="select-value">{selected?.label ?? "Select"}</span>
        <ChevronDown size={14} className="select-chevron" />
      </button>

      {open ? (
        <div className="select-menu" role="listbox" id={listId} aria-label={ariaLabel}>
          {groups.map((group) => (
            <div className="select-group" key={group.name || "default"}>
              {group.name ? <div className="select-group-label">{group.name}</div> : null}
              {group.items.map((option) => {
                const active = option.value === value;
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    key={option.value}
                    className={`select-option${active ? " active" : ""}`}
                    onClick={() => choose(option.value)}
                  >
                    <span>{option.label}</span>
                    {active ? <Check size={14} /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

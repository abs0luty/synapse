import { useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { Minus, Plus, Terminal } from "lucide-react";

const lightTheme = EditorView.theme(
  {
    "&": { backgroundColor: "#ffffff", color: "#0f1b24" },
    ".cm-content": { caretColor: "#0b6b5f", padding: "10px 0" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#0b6b5f" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "#e5f1ed",
    },
    ".cm-gutters": {
      backgroundColor: "#f5f7f6",
      color: "#8a969c",
      border: "none",
      paddingRight: "4px",
    },
    ".cm-activeLine": { backgroundColor: "#f3f7f5" },
    ".cm-activeLineGutter": { backgroundColor: "#eaf1ee", color: "#0b6b5f" },
    ".cm-foldPlaceholder": {
      backgroundColor: "#e5f1ed",
      border: "none",
      color: "#0b6b5f",
    },
    ".cm-tooltip": {
      border: "1px solid #d5dddf",
      backgroundColor: "#ffffff",
      color: "#1c2430",
    },
    ".cm-lineNumbers .cm-gutterElement": { padding: "0 10px 0 6px" },
  },
  { dark: false },
);

const lightHighlight = HighlightStyle.define([
  { tag: t.keyword, color: "#0b6b5f", fontWeight: "600" },
  { tag: [t.string, t.special(t.string)], color: "#a86417" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "#7a8783", fontStyle: "italic" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "#6d4c9a" },
  { tag: [t.function(t.variableName), t.definition(t.variableName)], color: "#1d4e89" },
  { tag: [t.className, t.typeName], color: "#6d4c9a" },
  { tag: [t.operator, t.punctuation, t.bracket], color: "#2f6f6b" },
  { tag: [t.propertyName, t.variableName], color: "#1c2430" },
]);

export default function EditorPanel({ code, onCode, logs }) {
  const [fontSize, setFontSize] = useState(15);

  return (
    <div className="program-view">
      <div className="program-main">
        <div className="program-head">
          <h2>Circuit specification</h2>
        </div>

        <div className="editor-frame" style={{ "--code-font-size": `${fontSize}px` }}>
          <CodeMirror
            value={code}
            height="470px"
            theme={lightTheme}
            extensions={[python(), syntaxHighlighting(lightHighlight)]}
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
          <span>Pyodide · Python 3.12 · local WebAssembly</span>
          <div className="font-control">
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.max(12, size - 1))}
              aria-label="Decrease code font size"
            >
              <Minus size={13} />
            </button>
            <span>{fontSize}px</span>
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.min(22, size + 1))}
              aria-label="Increase code font size"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>

        <div className="panel-subhead">
          <span>
            <Terminal size={13} /> Compiler log
          </span>
          <span className="run-hint">⌘↵ to run</span>
        </div>
        <pre className="log-view" aria-live="polite">
          {logs.length ? logs.join("\n") : "No compilation yet. Choose a target and run the program."}
        </pre>
      </div>
    </div>
  );
}

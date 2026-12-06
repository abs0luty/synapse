/* Pyodide worker: runs user Python and returns a JSON design result. */
importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js");

let ready = null;

// The Python library lives at the repository root as synapse/. The npm
// dev/build scripts sync it into public/synapse/, and the worker copies
// each module into the virtual filesystem before the user program runs.
const SYNAPSE_MODULES = [
  "__init__.py",
  "data.py",
  "construct.py",
  "logic.py",
  "analog.py",
  "clocks.py",
  "temporal.py",
  "state.py",
  "adder.py",
  "design.py",
];

async function init() {
  const pyodide = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",
  });
  pyodide.FS.mkdir("/home/pyodide/synapse");
  for (const name of SYNAPSE_MODULES) {
    const source = await fetch(`synapse/${name}`).then((r) => {
      if (!r.ok) throw new Error(`synapse/${name}: HTTP ${r.status}`);
      return r.text();
    });
    pyodide.FS.writeFile(`/home/pyodide/synapse/${name}`, source);
  }
  pyodide.setStdout({
    batched: (line) => self.postMessage({ type: "log", line }),
  });
  pyodide.setStderr({
    batched: (line) => self.postMessage({ type: "log", line }),
  });
  return pyodide;
}

function boot() {
  if (!ready) {
    ready = init()
      .then((pyodide) => {
        self.postMessage({ type: "ready" });
        return pyodide;
      })
      .catch((err) => {
        self.postMessage({ type: "error", message: String(err) });
        throw err;
      });
  }
  return ready;
}

boot();

self.onmessage = async (event) => {
  if (event.data?.type !== "run") return;
  try {
    const pyodide = await boot();
    self.postMessage({ type: "start" });
    const code = String(event.data.code ?? "");
    const wrapped = `${code}
import json as __json
__result = result.to_dict() if hasattr(result, "to_dict") else result
if isinstance(__result, dict) and isinstance(__result.get("design"), dict):
    __design = __result.pop("design")
    __design.update(__result)
    __result = __design
__json.dumps(__result)
`;
    const json = await pyodide.runPythonAsync(wrapped);
    self.postMessage({ type: "done", result: JSON.parse(json) });
  } catch (err) {
    self.postMessage({
      type: "error",
      message: err?.message ? String(err.message) : String(err),
    });
  }
};

/* Pyodide worker: runs user Python and returns a JSON design result. */
importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js");

let ready = null;

async function init() {
  const pyodide = await loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",
  });
  const designer = await fetch("synapse.py").then((r) => {
    if (!r.ok) throw new Error(`synapse.py: HTTP ${r.status}`);
    return r.text();
  });
  pyodide.FS.writeFile("/home/pyodide/synapse.py", designer);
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
    const host = String(event.data.host ?? "E. coli K-12");
    const params = event.data.params && typeof event.data.params === "object" ? event.data.params : {};
    pyodide.globals.set("__HOST", host);
    pyodide.globals.set("__PARAMS_JSON", JSON.stringify(params));
    pyodide.runPython(`
import json
import synapse
synapse.ORGANISM = __HOST
synapse.PARAMS = json.loads(__PARAMS_JSON)
ORGANISM = synapse.ORGANISM
PARAMS = synapse.PARAMS
`);
    const wrapped = `${code}
import json as __json
__result = result.to_dict() if hasattr(result, "to_dict") else result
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

import { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header";
import Primer from "./components/Primer";
import Workspace from "./components/Workspace";
import { ALL_EXAMPLES, findAnyExample } from "./lib/examples";
import { HOSTS } from "./lib/hosts";

const DEFAULT_EXAMPLE = ALL_EXAMPLES[0];

function parseRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "").trim();
  if (!hash) return { page: "primer", exampleId: DEFAULT_EXAMPLE.id };
  const id = decodeURIComponent(hash.split("/")[0]);
  if (id === "workbench") return { page: "workbench", exampleId: DEFAULT_EXAMPLE.id };
  const example = ALL_EXAMPLES.find((item) => item.id === id);
  if (example) return { page: "workbench", exampleId: example.id };
  return { page: "primer", exampleId: DEFAULT_EXAMPLE.id };
}

function routeHash(page, exampleId) {
  return page === "workbench" ? `#/${exampleId}` : "#/";
}

export default function App() {
  const initialRoute = parseRoute();
  const initial = ALL_EXAMPLES.find((item) => item.id === initialRoute.exampleId) || DEFAULT_EXAMPLE;
  const [page, setPage] = useState(initialRoute.page);
  const [exampleId, setExampleId] = useState(initial.id);
  const [code, setCode] = useState(initial.code);
  const [host, setHost] = useState("E. coli K-12");
  const [build, setBuild] = useState({
    promoter: "native",
    rbs: "host",
    terminator: "B0015",
    backbone: "host",
    reporter: "sfGFP",
  });
  const [status, setStatus] = useState("booting");
  const [result, setResult] = useState(null);
  const [logs, setLogs] = useState([]);
  const [tab, setTab] = useState("program");
  const [selectedPart, setSelectedPart] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [stale, setStale] = useState(false);
  const workerRef = useRef(null);
  const startedRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(`${import.meta.env.BASE_URL}worker.js`);
    workerRef.current = worker;
    worker.onmessage = (event) => {
      const msg = event.data;
      if (msg.type === "ready") {
        setStatus("ready");
      } else if (msg.type === "start") {
        startedRef.current = performance.now();
        setStatus("running");
        setElapsed(0);
        setLogs([]);
        setResult(null);
        setSelectedPart(null);
        setSelectedNode(null);
      } else if (msg.type === "log") {
        setLogs((prev) => [...prev.slice(-240), msg.line]);
      } else if (msg.type === "done") {
        setStatus("complete");
        setResult(msg.result);
        setStale(false);
        setSelectedPart(null);
        setSelectedNode(null);
        setTab("design");
      } else if (msg.type === "error") {
        setStatus("error");
        setLogs((prev) => [...prev, `ERROR: ${msg.message}`]);
        setTab("program");
      }
    };
    worker.onerror = (event) => {
      setStatus("error");
      setLogs((prev) => [...prev, `WORKER: ${event.message}`]);
    };
    worker.postMessage({ type: "boot" });
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    if (status !== "running") return undefined;
    const id = window.setInterval(() => {
      setElapsed((performance.now() - startedRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    const applyRoute = () => {
      const route = parseRoute();
      if (route.page === "primer") {
        setPage("primer");
        return;
      }
      const example = ALL_EXAMPLES.find((item) => item.id === route.exampleId) || DEFAULT_EXAMPLE;
      setPage("workbench");
      setExampleId(example.id);
      setCode(example.code);
      setResult(null);
      setLogs([]);
      setSelectedPart(null);
      setSelectedNode(null);
      setStale(false);
      setTab("program");
    };
    window.addEventListener("hashchange", applyRoute);
    window.addEventListener("popstate", applyRoute);
    return () => {
      window.removeEventListener("hashchange", applyRoute);
      window.removeEventListener("popstate", applyRoute);
    };
  }, []);

  const currentExample = findAnyExample(exampleId);
  const activeMode = result?.mode ?? currentExample.mode;

  const run = useCallback(() => {
    if (!workerRef.current || status === "running" || status === "booting") return;
    workerRef.current.postMessage({ type: "run", code, host, params: build });
  }, [code, host, build, status]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  function switchExample(id) {
    const example = findAnyExample(id);
    setExampleId(id);
    setCode(example.code);
    setResult(null);
    setLogs([]);
    setSelectedPart(null);
    setSelectedNode(null);
    setStale(false);
    setTab("program");
    window.history.replaceState(null, "", routeHash("workbench", id));
  }

  function openWorkbench() {
    setPage("workbench");
    window.history.pushState(null, "", routeHash("workbench", exampleId));
  }

  function openPrimer() {
    setPage("primer");
    window.history.pushState(null, "", routeHash("primer"));
  }

  function switchHost(next) {
    setHost(next);
    if (result) setStale(true);
  }

  function setBuildValue(key, value) {
    setBuild((prev) => ({ ...prev, [key]: value }));
    if (result) setStale(true);
  }

  return (
    <div className="app-shell">
      {page === "primer" ? (
        <Primer onOpen={openWorkbench} />
      ) : (
        <>
          <Header status={status} elapsed={elapsed} onRun={run} onPrimer={openPrimer} />

          <main className="workspace">
            <Workspace
              code={code}
              onCode={setCode}
              examples={ALL_EXAMPLES}
              exampleId={exampleId}
              onExample={switchExample}
              host={host}
              hostNames={Object.keys(HOSTS)}
              onHost={switchHost}
              build={build}
              onBuild={setBuildValue}
              logs={logs}
              status={status}
              elapsed={elapsed}
              onRun={run}
              result={result}
              mode={activeMode}
              tab={tab}
              onTab={setTab}
              stale={stale}
              selectedPart={selectedPart}
              onSelectedPart={setSelectedPart}
              selectedNode={selectedNode}
              onSelectedNode={setSelectedNode}
            />
          </main>
        </>
      )}

      <footer className="app-footer">
        <span className="app-author">Made by Adi Salimgereyev</span>
      </footer>
    </div>
  );
}

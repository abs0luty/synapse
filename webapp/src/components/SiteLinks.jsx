import { BookOpen, Github, Home, SquareTerminal } from "lucide-react";

export default function SiteLinks({ current }) {
  const report = `${import.meta.env.BASE_URL}SYNAPSE_TECHNICAL_REPORT.pdf`;
  return (
    <nav className="header-links site-nav" aria-label="Site">
      <a
        href="#/"
        className={current === "main" ? "is-current" : undefined}
        aria-current={current === "main" ? "page" : undefined}
      >
        <Home size={14} /> Main page
      </a>
      <span className="dot">·</span>
      <a
        href="#/workbench"
        className={current === "workbench" ? "is-current" : undefined}
        aria-current={current === "workbench" ? "page" : undefined}
      >
        <SquareTerminal size={14} /> Workbench
      </a>
      <span className="dot">·</span>
      <a href="https://github.com/abs0luty/synapse" target="_blank" rel="noreferrer">
        <Github size={14} /> GitHub
      </a>
      <span className="dot">·</span>
      <a href={report} target="_blank" rel="noreferrer">
        <BookOpen size={14} /> Technical report
      </a>
    </nav>
  );
}

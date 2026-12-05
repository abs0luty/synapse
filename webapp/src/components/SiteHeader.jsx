import SiteLinks from "./SiteLinks";

export default function SiteHeader({ current }) {
  return (
    <header className="site-header">
      <div className="site-brand">
        <a className="site-wordmark" href="#/">
          SYNAPSE
        </a>
      </div>
      <SiteLinks current={current} />
    </header>
  );
}

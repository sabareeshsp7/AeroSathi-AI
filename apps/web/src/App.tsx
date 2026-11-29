export function App() {
  return (
    <main className="shell">
      <header className="brand">
        <span className="mark" aria-hidden="true">
          A
        </span>
        <div>
          <p className="eyebrow">URBAN AIR QUALITY ASSISTANT</p>
          <h1>AeroSathi AI</h1>
        </div>
      </header>
      <section className="hero" aria-labelledby="phase-title">
        <p className="status">
          <span aria-hidden="true" /> System foundation ready
        </p>
        <h2 id="phase-title">
          Cleaner-air decisions,
          <br />
          grounded in real data.
        </h2>
        <p className="lede">
          Phase 00 establishes the secure application foundation. Live environmental measurements
          and personalized guidance will appear only after verified providers are connected.
        </p>
        <div className="notice" role="status">
          <strong>No live air-quality data loaded</strong>
          <span>
            This screen does not display simulated measurements. API integrations begin in Phase 01.
          </span>
        </div>
      </section>
      <footer>
        Health endpoint: <code>/api/health</code> · Data states: observed, forecast, estimated,
        cached, unavailable
      </footer>
    </main>
  );
}

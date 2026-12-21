import { Link } from "../router";
import { IconCheck, IconLock, IconShield } from "./Icons";

function ArrowRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

export function HomeExplore() {
  return (
    <>
      <section className="band band-white" aria-labelledby="explore-title">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="explore-title" className="section-title">
                Explore live testnet verification
              </h2>
              <p className="section-lead">
                Every claim on this site maps to a live Soroban contract, verified transaction hash,
                or interactive simulation.
              </p>
            </div>
          </div>

          <div className="portal-grid">
            <Link to="/safety" className="portal-card">
              <div>
                <div className="pillar-icon" style={{ width: 36, height: 36 }} aria-hidden="true">
                  <IconCheck size={17} />
                </div>
                <h3 className="portal-title">Safety Check</h3>
                <p className="portal-copy">
                  Live pre-deposit verdicts for all 4 registered assets plus the full 6-probe Circle
                  USDC SAC baseline.
                </p>
              </div>
              <span className="portal-cta">Open Safety Check <ArrowRight /></span>
            </Link>

            <Link to="/proofs" className="portal-card">
              <div>
                <div className="pillar-icon" style={{ width: 36, height: 36 }} aria-hidden="true">
                  <IconLock size={17} />
                </div>
                <h3 className="portal-title">Onchain Proofs</h3>
                <p className="portal-copy">
                  Walk through upgrade lockout (#4), auth-order traps (#14), and the synthetic
                  YieldBlox 100× spike replay.
                </p>
              </div>
              <span className="portal-cta">Inspect Proofs <ArrowRight /></span>
            </Link>

            <Link to="/market-depth" className="portal-card">
              <div>
                <div className="pillar-icon" style={{ width: 36, height: 36 }} aria-hidden="true">
                  <IconShield size={17} />
                </div>
                <h3 className="portal-title">Market Depth</h3>
                <p className="portal-copy">
                  Live Reflector XLM prices, integer ±2% Horizon order-book depth, and stored keeper
                  snapshot freshness.
                </p>
              </div>
              <span className="portal-cta">View Market Depth <ArrowRight /></span>
            </Link>

            <Link to="/integrate" className="portal-card">
              <div>
                <div className="pillar-icon" style={{ width: 36, height: 36 }} aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="16 18 22 12 16 6" />
                    <polyline points="8 6 2 12 8 18" />
                  </svg>
                </div>
                <h3 className="portal-title">Integrate &amp; Simulate</h3>
                <p className="portal-copy">
                  Simulate check_borrow with zero wallet, test signed DemoLender borrows, or copy the
                  3-line Rust integration snippet.
                </p>
              </div>
              <span className="portal-cta">Open Simulator <ArrowRight /></span>
            </Link>
          </div>
        </div>
      </section>

      <section className="band band-ink" style={{ padding: "64px 0" }}>
        <div className="container cta-band-inner">
          <div>
            <h2 className="section-title" style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.2rem)" }}>
              Ready to test TaronGuard?
            </h2>
            <p className="section-lead" style={{ marginTop: 8 }}>
              Run a read-only <code>check_borrow</code> simulation against live Stellar Testnet
              contracts in one click — zero wallet required.
            </p>
          </div>
          <div className="hero-cta-row">
            <Link to="/integrate" className="btn btn-primary-dark btn-lg">
              Launch Simulator
            </Link>
            <Link to="/safety" className="btn btn-outline-dark btn-lg">
              Check Assets
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

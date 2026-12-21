import type { StatusResponse } from "../api";
import { Link } from "../router";
import { IconExternal } from "./Icons";

interface FooterCaveatsProps {
  status: StatusResponse | null;
}

export function FooterCaveats({ status }: FooterCaveatsProps) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="nav-brand" style={{ marginBottom: 12 }}>
              <span className="nav-mark" aria-hidden="true">T</span>
              <span>Taron Finance</span>
            </div>
            <p style={{ margin: 0, maxWidth: "36ch", fontSize: 13 }}>
              Atomic collateral safety guard for Stellar Soroban lending markets. Built for Stellar
              Hacks: Full Orbit — <strong>TESTNET ONLY</strong>.
            </p>
          </div>

          <div>
            <h3 className="footer-heading">Pages</h3>
            <ul className="footer-list">
              <li><Link to="/">Overview</Link></li>
              <li><Link to="/safety">Safety Check</Link></li>
              <li><Link to="/proofs">Onchain Proofs</Link></li>
              <li><Link to="/market-depth">Market Depth</Link></li>
              <li><Link to="/integrate">Integrate &amp; Simulate</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Live Contracts</h3>
            <ul className="footer-list">
              {status ? (
                <>
                  <li>
                    <a
                      href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.taronGuard}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ext-link"
                    >
                      TaronGuard <IconExternal size={11} />
                    </a>
                  </li>
                  <li>
                    <a
                      href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.demoLender}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ext-link"
                    >
                      DemoLender <IconExternal size={11} />
                    </a>
                  </li>
                  <li>
                    <a
                      href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.reflectorCexDex}`}
                      target="_blank"
                      rel="noreferrer"
                      className="ext-link"
                    >
                      Reflector CEX/DEX <IconExternal size={11} />
                    </a>
                  </li>
                </>
              ) : (
                <li>Loading contract links…</li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="footer-heading">Resources</h3>
            <ul className="footer-list">
              <li>
                <a
                  href="https://github.com/velkang/taronfinance"
                  target="_blank"
                  rel="noreferrer"
                  className="ext-link"
                >
                  GitHub Repository <IconExternal size={11} />
                </a>
              </li>
              <li><a href="/api/status" target="_blank" rel="noreferrer">Live /api/status JSON</a></li>
              <li><a href="/api/orderbook" target="_blank" rel="noreferrer">Live /api/orderbook JSON</a></li>
              <li><a href="/api/scenarios" target="_blank" rel="noreferrer">Scenario Manifest JSON</a></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div style={{ maxWidth: "74ch" }}>
            <strong style={{ color: "#e2e8f0" }}>
              Prior-storage caveat (verbatim, <code>soroban-sdk v30.1.0 address.rs:334-354</code>):
            </strong>{" "}
            <code>Address::executable()</code> does NOT guarantee prior storage written before an
            upgrade; it is safe only for checking a callee immediately before invocation.
            <div style={{ marginTop: 8 }}>
              <strong style={{ color: "#e2e8f0" }}>Trust boundaries:</strong> Single-org demo
              keepers in P0; classic SDEX <code>/order_book</code> depth is an off-chain keeper
              snapshot (not a trustless onchain read). <code>R-XLM-012</code> (CometDEX $717.5K) is
              excluded from the headline (<code>~$10.12M–$11.09M</code>). Not an audit certificate.
            </div>
          </div>
          <div className="mono" style={{ whiteSpace: "nowrap" }}>
            Cron: {status?.cronStatus ?? "loading"} · MIT License
          </div>
        </div>
      </div>
    </footer>
  );
}

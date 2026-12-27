import type { StatusResponse } from "../api";
import { Link } from "../router";
import { NAV_ITEMS } from "./TopBar";
import { contractUrl, ExtLink } from "./ui";

interface FooterCaveatsProps {
  status: StatusResponse | null;
  /** Exact trust-boundary wording; Home shows the plain version instead. */
  technical?: boolean;
}

export function FooterCaveats({ status, technical = true }: FooterCaveatsProps) {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer-caveats" aria-label="Trust boundaries and caveats">
          <p>
            TaronFi is a hackathon project on Stellar's test network. It hasn't been audited, and we
            run the price reporters ourselves.
          </p>
          {technical && (
            <>
              <p>
                <strong>Prior-storage caveat (verbatim, <code>soroban-sdk v30.1.0 address.rs:334-354</code>):</strong>{" "}
                <code>Address::executable()</code> does NOT guarantee prior storage written before an
                upgrade; it is safe only for checking a callee immediately before invocation.
              </p>
              <p>
                <strong>Trust boundaries:</strong> Single-org demo keepers in P0; classic SDEX{" "}
                <code>/order_book</code> depth is an off-chain keeper snapshot (not a trustless onchain
                read). <code>R-XLM-012</code> (CometDEX $717.5K) is excluded from the headline
                (<code>~$10.12M–$11.09M</code>). Not an audit certificate.
              </p>
            </>
          )}
        </div>

        <div className="footer-grid">
          <div>
            <div className="brand"><span className="brand-mark" aria-hidden="true">T</span><span className="brand-name">Taron Finance</span></div>
            <p className="muted small">Safety checks for crypto loans. Stellar Hacks: Full Orbit — <strong>TESTNET ONLY</strong>.</p>
          </div>
          <nav aria-label="Footer">
            <h3 className="footer-h">Pages</h3>
            <ul>{NAV_ITEMS.map((n) => <li key={n.path}><Link to={n.path}>{n.label}</Link></li>)}</ul>
          </nav>
          <div>
            <h3 className="footer-h">Live contracts</h3>
            <ul>
              {status ? (
                <>
                  <li><ExtLink href={contractUrl(status.contracts.taronGuard)}>TaronGuard</ExtLink></li>
                  <li><ExtLink href={contractUrl(status.contracts.demoLender)}>DemoLender</ExtLink></li>
                  <li><ExtLink href={contractUrl(status.contracts.reflectorCexDex)}>Reflector CEX/DEX</ExtLink></li>
                </>
              ) : (
                <li className="muted">Loading contract links…</li>
              )}
            </ul>
          </div>
          <div>
            <h3 className="footer-h">Raw data</h3>
            <ul>
              <li><ExtLink href="https://github.com/velkang/taronfinance">GitHub repository</ExtLink></li>
              <li><a href="/api/status" target="_blank" rel="noreferrer">/api/status</a></li>
              <li><a href="/api/orderbook" target="_blank" rel="noreferrer">/api/orderbook</a></li>
              <li><a href="/api/scenarios" target="_blank" rel="noreferrer">/api/scenarios</a></li>
            </ul>
          </div>
        </div>
        <div className="footer-base mono muted small">
          <span>Cron: {status?.cronStatus ?? "loading"}</span>
          <span>MIT License</span>
        </div>
      </div>
    </footer>
  );
}

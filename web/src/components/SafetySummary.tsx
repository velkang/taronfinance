import type { StatusResponse, OrderBookResponse } from "../api";
import { fmtScaled } from "../api";

interface SafetySummaryProps {
  status: StatusResponse | null;
  orderbook: OrderBookResponse | null;
  viewMode: "user" | "curator";
  onChangeView: (mode: "user" | "curator") => void;
}

export function SafetySummary({
  status,
  orderbook,
  viewMode,
  onChangeView,
}: SafetySummaryProps) {
  const usdc = status?.assets.find((a) => a.key === "circleUsdc");
  const yusdc = status?.assets.find((a) => a.key === "yusdcFixture");
  const authFirst = status?.assets.find((a) => a.key === "authFirstFixture");

  const usdcOk = Boolean(usdc?.attestation?.passed && usdc.assertAttestedOk);
  const yusdcBorrowOk = Boolean(yusdc?.checkBorrowOk);
  const spreadBps = orderbook?.spreadBps ?? null;
  const bidDepth = orderbook ? fmtScaled(orderbook.bidDepthQuote, 7, 2) : "—";

  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-top">
        <div>
          <span className="pill pill-info">Read-Only Pre-Deposit Check · No Wallet Needed</span>
          <h1 id="hero-heading">Check Before You Deposit</h1>
          <p>
            Before borrowing against or lending into a Stellar Soroban market, verify two failure
            classes that drove <strong>~$10.12M–$11.09M</strong> in 2026 losses (
            <code>R-XLM-001</code> YieldBlox + <code>R-XLM-013</code> Ultra/Aquarius): live
            negative-transfer safety (<code>#8</code> parity) and real exit-market depth.
          </p>
        </div>

        <div className="tabs" role="tablist" aria-label="Audience view">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "user"}
            className={`tab-btn ${viewMode === "user" ? "active" : ""}`}
            onClick={() => onChangeView("user")}
          >
            Everyday DeFi User
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "curator"}
            className={`tab-btn ${viewMode === "curator" ? "active" : ""}`}
            onClick={() => onChangeView("curator")}
          >
            Pool Curator / Integrator
          </button>
        </div>
      </div>

      <div className="verdict-grid">
        <div className="verdict-tile">
          <div className="verdict-tile-label">Circle USDC SAC</div>
          <div className="verdict-tile-value" style={{ color: usdcOk ? "var(--pass-text)" : "var(--fail-text)" }}>
            {usdcOk ? "Safe (6/6 #8 PASS)" : "Loading / Blocked"}
          </div>
          <div className="verdict-tile-note">
            Native Stellar Asset Contract rejects negative amounts before auth.
          </div>
        </div>

        <div className="verdict-tile">
          <div className="verdict-tile-label">Auth-First Custom Token</div>
          <div className="verdict-tile-value" style={{ color: "var(--fail-text)" }}>
            {authFirst && !authFirst.assertAttestedOk
              ? `Blocked (#${authFirst.assertAttestedErrorCode ?? 14})`
              : "Blocked (fail-closed)"}
          </div>
          <div className="verdict-tile-note">
            Checks auth before amount; TaronGuard refuses to trust it blindly.
          </div>
        </div>

        <div className="verdict-tile">
          <div className="verdict-tile-label">XLM/USDC Live ±2% Bid Depth</div>
          <div
            className="verdict-tile-value tabular"
            style={{ color: orderbook && BigInt(orderbook.bidDepthQuote) > 0n ? "var(--pass-text)" : "var(--warn-text)" }}
          >
            ${bidDepth}
          </div>
          <div className="verdict-tile-note">
            {spreadBps !== null
              ? `Spread ${spreadBps} bps (${(spreadBps / 100).toFixed(2)}%) — off-chain keeper input.`
              : "Fetching Horizon testnet /order_book…"}
          </div>
        </div>

        <div className="verdict-tile">
          <div className="verdict-tile-label">yUSDC Demo Market Right Now</div>
          <div
            className="verdict-tile-value"
            style={{ color: yusdcBorrowOk ? "var(--pass-text)" : "var(--fail-text)" }}
          >
            {yusdc?.checkBorrowOk === undefined
              ? "Checking…"
              : yusdcBorrowOk
                ? "Borrow Allowed"
                : `Paused/Blocked (#${yusdc.checkBorrowErrorCode})`}
          </div>
          <div className="verdict-tile-note">
            {yusdc?.checkBorrowErrorName
              ? `Live guard reverted: ${yusdc.checkBorrowErrorName}`
              : "2-of-3 keeper quorum + live Reflector check."}
          </div>
        </div>
      </div>

      {viewMode === "curator" && (
        <div className="callout" style={{ marginTop: 14 }}>
          <strong>Integrator snippet:</strong> Call{" "}
          <code>
            guard.check_borrow(borrower, collateral_token, collateral_amount, debt_amount_quote)
          </code>{" "}
          <em>immediately before</em> token transfers (see{" "}
          <code>DemoLender</code>{" "}
          {status ? <code>{status.contracts.demoLender}</code> : null}).{" "}
          <code>TaronGuard</code>:{" "}
          {status ? <code>{status.contracts.taronGuard}</code> : null}.
        </div>
      )}

      <table className="not-table" aria-label="Scope and positioning">
        <thead>
          <tr>
            <th>What TaronFi IS</th>
            <th>What TaronFi is NOT</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Atomic borrow-time Soroban guard combining live <code>Address::executable()</code>{" "}
              6-probe <code>#8</code> checks + <code>k-of-n</code> <code>±2%</code> order-book
              depth + Reflector SEP-40 cross-checks.
            </td>
            <td>
              <strong>Not a replacement for manual audits</strong>, not a Blend fork, and not an
              off-chain scanner alone (catches post-deploy upgrades atomically onchain).
            </td>
          </tr>
          <tr>
            <td>
              Honest P0 headline: <strong>~$10.12M–$11.09M</strong> (<code>R-XLM-001</code> +{" "}
              <code>R-XLM-013</code>).
            </td>
            <td>
              <strong>Not covering AMM math or issuer clawbacks.</strong>{" "}
              <code>R-XLM-012</code> (CometDEX $717.5K) is explicitly excluded from P0.
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

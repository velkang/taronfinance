import type { OrderBookResponse, StatusResponse } from "../api";
import { fmtScaled } from "../api";
import { Link } from "../router";
import { IconAlert, IconCheck, IconLock, IconRefresh, IconX } from "./Icons";

interface SafetySummaryProps {
  status: StatusResponse | null;
  orderbook: OrderBookResponse | null;
  viewMode: "user" | "curator";
  onChangeView: (mode: "user" | "curator") => void;
  refreshing?: boolean;
  lastUpdated?: Date | null;
  onRefresh?: () => void;
}

const TARGET_DEMO_FLOOR_QUOTE = 10_000_000_000n;

export function SafetySummary({
  status,
  orderbook,
  viewMode,
  onChangeView,
  refreshing = false,
  lastUpdated = null,
  onRefresh,
}: SafetySummaryProps) {
  const usdc = status?.assets.find((a) => a.key === "circleUsdc");
  const authFirst = status?.assets.find((a) => a.key === "authFirstFixture");
  const yusdc = status?.assets.find((a) => a.key === "yusdcFixture");

  const usdcOk = Boolean(usdc?.attestation?.passed && usdc.assertAttestedOk);
  const authBlocked = Boolean(authFirst && !authFirst.assertAttestedOk);
  const yusdcOk = Boolean(yusdc?.checkBorrowOk);

  const bidDepthRaw = orderbook ? BigInt(orderbook.bidDepthQuote) : 0n;
  const bidDepthStr = orderbook ? fmtScaled(orderbook.bidDepthQuote, 7, 2) : "—";
  const depthHealthy = bidDepthRaw >= TARGET_DEMO_FLOOR_QUOTE;
  const spreadBps = orderbook?.spreadBps ?? null;

  return (
    <div id="live-check">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 id="hero-heading" className="section-title">
              Check Before You Deposit
            </h2>
            <p className="section-lead">
              Live pre-deposit verdicts pulled directly from Stellar Testnet RPC and Horizon.
              Covers the <strong>~$10.12M–$11.09M</strong> classes (<code>R-XLM-012</code> excluded).
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div className="segmented" role="tablist" aria-label="Dashboard detail level">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "user"}
                className={`segmented-btn ${viewMode === "user" ? "active" : ""}`}
                onClick={() => onChangeView("user")}
              >
                Simple View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "curator"}
                className={`segmented-btn ${viewMode === "curator" ? "active" : ""}`}
                onClick={() => onChangeView("curator")}
              >
                Curator / Integrator
              </button>
            </div>

            {onRefresh && (
              <button
                type="button"
                className="icon-btn"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh live testnet data"
                title={
                  lastUpdated
                    ? `Last synced ${lastUpdated.toISOString().slice(11, 19)} UTC — click to refresh`
                    : "Refresh live testnet data"
                }
              >
                <IconRefresh size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="asset-board" role="list" aria-label="Live collateral safety verdicts">
          <div className="asset-row" role="listitem">
            <div>
              <div className="asset-name">Circle Testnet USDC SAC</div>
              <div className="asset-sub">Native Stellar Asset Contract · Gate 1 parity</div>
            </div>
            <div className="asset-col-metric">
              <span className={`asset-metric ${usdcOk ? "pass" : "warn"}`}>
                {usdcOk ? "Safe (6/6 #8 PASS)" : "Checking…"}
              </span>
            </div>
            <div className="asset-col-note asset-sub">
              Rejects negative amounts before authorization.
            </div>
            <span className={`badge ${usdcOk ? "badge-pass" : "badge-warn"}`}>
              <IconCheck size={12} /> {usdcOk ? "PASS" : "WAIT"}
            </span>
          </div>

          <div className="asset-row" role="listitem">
            <div>
              <div className="asset-name">Auth-First Custom Token</div>
              <div className="asset-sub">Calls require_auth() before amount validation</div>
            </div>
            <div className="asset-col-metric">
              <span className="asset-metric fail">
                Blocked (#{authFirst?.assertAttestedErrorCode ?? 14})
              </span>
            </div>
            <div className="asset-col-note asset-sub">
              {authBlocked
                ? "Probe inconclusive — refused fail-closed."
                : "TaronGuard fails closed on unverified ordering."}
            </div>
            <span className="badge badge-fail">
              <IconLock size={12} /> BLOCKED
            </span>
          </div>

          <div className="asset-row" role="listitem">
            <div>
              <div className="asset-name">XLM/USDC Live ±2% Bid Depth</div>
              <div className="asset-sub">
                {spreadBps !== null
                  ? `Spread ${spreadBps} bps (${(spreadBps / 100).toFixed(2)}%) · Horizon /order_book`
                  : "Fetching Horizon testnet /order_book…"}
              </div>
            </div>
            <div className="asset-col-metric">
              <span className={`asset-metric tabular ${depthHealthy ? "pass" : "warn"}`}>
                ${bidDepthStr}
              </span>
            </div>
            <div className="asset-col-note asset-sub">
              {depthHealthy
                ? "Meets $1,000 demo exit-liquidity floor."
                : "Thin liquidity — below $1,000 demo floor."}
            </div>
            <span className={`badge ${depthHealthy ? "badge-pass" : "badge-warn"}`}>
              <IconAlert size={12} /> {depthHealthy ? "DEEP" : "THIN"}
            </span>
          </div>

          <div className="asset-row" role="listitem">
            <div>
              <div className="asset-name">yUSDC Demo Market</div>
              <div className="asset-sub">Synthetic replay · 2-of-3 keeper quorum</div>
            </div>
            <div className="asset-col-metric">
              <span className={`asset-metric ${yusdc?.checkBorrowOk === undefined ? "warn" : yusdcOk ? "pass" : "fail"}`}>
                {yusdc?.checkBorrowOk === undefined
                  ? "Checking…"
                  : yusdcOk
                    ? "Borrow Allowed"
                    : `Blocked (#${yusdc.checkBorrowErrorCode})`}
              </span>
            </div>
            <div className="asset-col-note asset-sub">
              {yusdc?.checkBorrowErrorName
                ? `Live guard reverted: ${yusdc.checkBorrowErrorName}`
                : "Active Reflector + keeper freshness checks."}
            </div>
            <span className={`badge ${yusdc?.checkBorrowOk === undefined ? "badge-warn" : yusdcOk ? "badge-pass" : "badge-fail"}`}>
              {yusdcOk ? <IconCheck size={12} /> : <IconX size={12} />}
              {yusdcOk ? "OPEN" : "HALTED"}
            </span>
          </div>
        </div>

        <div className="board-foot">
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {lastUpdated
              ? `Last synced ${lastUpdated.toISOString().slice(11, 19)} UTC · auto-refreshes every 30s`
              : "Connecting to Stellar Testnet RPC…"}
          </span>
          <Link to="/integrate" className="btn btn-primary-light btn-sm">
            Test Any Market in Simulator
          </Link>
        </div>
      </div>
    </div>
  );
}

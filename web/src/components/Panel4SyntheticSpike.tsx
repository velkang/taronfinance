import type { ScenariosResponse, StatusResponse } from "../api";
import type { NetworkCheckResult } from "../wallet";
import { BorrowWidget } from "./BorrowWidget";

interface Panel4Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

export function Panel4SyntheticSpike({
  status,
  scenarios,
  walletAddress,
  networkCheck,
}: Panel4Props) {
  const sc4 = scenarios?.scenarios.find((s) => s.id === "scenario-4");
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");

  return (
    <section className="card" id="panel-4">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            Panel 4 — Synthetic YieldBlox 100× Spike &amp; Stale Keeper Fail-Closed
          </h2>
          <p className="card-subtitle">
            Replays how <code>TaronGuard</code> defeats thin-book oracle manipulation and halts
            borrowing atomically if keepers stop reporting.
          </p>
        </div>
        <span className="pill pill-warn" data-testid="synthetic-badge">
          SYNTHETIC REPLAY of R-XLM-001 (USTRY/USDC) scaled to testnet
        </span>
      </div>

      <div className="timeline">
        <div className="step-box pass">
          <div className="metric-label">Step A · Healthy Quorum</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--pass-text)" }}>
            approved: true (2-of-3 fresh)
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            Honest keepers agree on Reflector-aligned spot and sufficient bid depth.{" "}
            <code>DemoLender.borrow</code> executes atomically.
          </div>
        </div>

        <div className="step-box fail">
          <div className="metric-label">Step B · 100× Thin-Book Spike</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--fail-text)" }}>
            REVERT #10 / #11
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            <code>MIN</code> bid depth defeats a single rogue keeper reporting spoofed high depth;
            even/majority deviation triggers <code>#11 PriceDeviationTooHigh</code>. Balances stay
            unchanged.
          </div>
        </div>

        <div className="step-box warn">
          <div className="metric-label">Step C · Stale Keeper Fail-Closed</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--warn-text)" }}>
            Live now:{" "}
            {yusdc?.checkBorrowOk
              ? "APPROVED"
              : `#${yusdc?.checkBorrowErrorCode ?? 9} ${yusdc?.checkBorrowErrorName ?? "SdexSnapshotStale"}`}
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            When snapshots age past <code>max_snapshot_age_s</code> or exceed{" "}
            <code>15s</code> future skew, borrowing halts with <code>#9 SdexSnapshotStale</code>.
          </div>
        </div>
      </div>

      {sc4 && sc4.txHashes.length > 0 && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12, fontSize: 12 }}>
          {sc4.txHashes.map((t) => (
            <a key={t.hash} href={t.url} target="_blank" rel="noreferrer">
              {t.label} ↗
            </a>
          ))}
        </div>
      )}

      <BorrowWidget
        status={status}
        walletAddress={walletAddress}
        networkCheck={networkCheck}
        defaultCollateralToken={status.contracts.yusdcFixture}
        label="Simulate or Sign DemoLender Check (yUSDC Synthetic Replay)"
      />

      <div className="callout callout-warn" data-testid="p4-footnote">
        Single-org demo keepers in P0; <code>R-XLM-012</code> CometDEX excluded from P0.
      </div>
    </section>
  );
}

import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";

interface Panel1Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
}

export function Panel1Baseline({ status, scenarios }: Panel1Props) {
  const usdc = status.assets.find((a) => a.key === "circleUsdc");
  const att = usdc?.attestation;
  const sc1 = scenarios?.scenarios.find((s) => s.id === "scenario-1");

  return (
    <section className="card" id="panel-1">
      <div className="card-header">
        <div>
          <h2 className="card-title">Panel 1 — Gate 1 Baseline (Circle Testnet USDC SAC)</h2>
          <p className="card-subtitle">
            Native Stellar Asset Contract parity baseline — verifies all 6 negative-amount calls
            reject with exact <code>ContractError #8</code> before auth.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="pill pill-info">
            Executable::{att?.executableKind ?? "StellarAsset"}
          </span>
          <span className={`pill ${att?.passed ? "pill-pass" : "pill-fail"}`}>
            {att?.passed ? "6/6 #8 PASS" : "CHECK FAILED"}
          </span>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric">
          <div className="metric-label">Token Contract</div>
          <div className="metric-val mono" style={{ fontSize: 13 }}>
            <a
              href={`https://stellar.expert/explorer/testnet/contract/${status.contracts.circleUsdcSac}`}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddr(status.contracts.circleUsdcSac, 8, 6)} ↗
            </a>
          </div>
          <div className="metric-sub">Circle Testnet USDC SAC (not Blend USDC)</div>
        </div>
        <div className="metric">
          <div className="metric-label">Overall Status</div>
          <div className="metric-val" style={{ color: att?.passed ? "var(--pass-text)" : "var(--fail-text)" }}>
            {att?.overallStatus ?? "—"}
          </div>
          <div className="metric-sub">Live RPC attestation</div>
        </div>
        <div className="metric">
          <div className="metric-label">Verified Onchain Proof</div>
          <div className="metric-val" style={{ fontSize: 13 }}>
            {sc1?.txHashes[0] ? (
              <a href={sc1.txHashes[0].url} target="_blank" rel="noreferrer">
                {shortAddr(sc1.txHashes[0].hash, 10, 6)} ↗
              </a>
            ) : (
              "—"
            )}
          </div>
          <div className="metric-sub">stellar.expert testnet tx</div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Function</th>
              <th>Test Amount</th>
              <th>Observed Error</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(att?.checks ?? []).map((c, idx) => (
              <tr key={`${c.fnName}-${c.testAmount}-${idx}`}>
                <td className="mono">{c.fnName}</td>
                <td className="mono">{c.testAmount === "-1" ? "-1" : "i128::MIN"}</td>
                <td className="mono">#{c.observedErrCode}</td>
                <td>
                  <span className={`pill ${c.status === "Passed" ? "pill-pass" : "pill-fail"}`}>
                    {c.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="callout">
        <strong>Prior-storage caveat (<code>soroban-sdk v30.1.0 address.rs:334-354</code>):</strong>{" "}
        <code>Address::executable()</code> does NOT guarantee prior storage written before an
        upgrade; it is safe only for checking a callee immediately before invocation.
      </div>
    </section>
  );
}

import type { ScenariosResponse, StatusResponse } from "../api";
import { shortAddr } from "../api";
import type { NetworkCheckResult } from "../wallet";
import { BorrowWidget } from "./BorrowWidget";

interface Panel2Props {
  status: StatusResponse;
  scenarios: ScenariosResponse | null;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

export function Panel2UpgradeLock({
  status,
  scenarios,
  walletAddress,
  networkCheck,
}: Panel2Props) {
  const yusdc = status.assets.find((a) => a.key === "yusdcFixture");
  const authFirst = status.assets.find((a) => a.key === "authFirstFixture");
  const sc2 = scenarios?.scenarios.find((s) => s.id === "scenario-2");

  return (
    <section className="card" id="panel-2">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            Panel 2 — Upgrade Lockout &amp; Auth-Order Trap
          </h2>
          <p className="card-subtitle">
            Proves forensic persistence of failed probes (<code>Ok(att)</code>), immediate hash
            invalidation after a 1-line upgrade, and fail-closed rejection of auth-first tokens.
          </p>
        </div>
        <span className="pill pill-fail">R-XLM-013 CLASS</span>
      </div>

      <div className="timeline">
        <div className="step-box fail">
          <div className="metric-label">1. yusdc_bad (no-op)</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--fail-text)" }}>
            Persisted passed=false (#5)
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            Negative transfer returns <code>Ok(())</code> instead of <code>#8</code>.{" "}
            <code>probe_and_attest</code> persists evidence without rollback;{" "}
            <code>assert_attested</code> reverts <strong>#5 NegativeTransferAccepted</strong>.
          </div>
          <div className="mono" style={{ fontSize: 11, marginTop: 6 }}>
            hash: {shortAddr(status.wasmHashes.yusdcBad, 8, 6)}
          </div>
        </div>

        <div className="step-box pass">
          <div className="metric-label">2. yusdc_patched</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--pass-text)" }}>
            Re-attested 6/6 (#8 PASS)
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            Checks <code>amount &lt; 0</code> before <code>require_auth()</code> and traps with{" "}
            <code>#8</code>, matching native SAC ordering.
          </div>
          <div className="mono" style={{ fontSize: 11, marginTop: 6 }}>
            hash: {shortAddr(status.wasmHashes.yusdcPatched, 8, 6)}
          </div>
        </div>

        <div className="step-box warn">
          <div className="metric-label">3. yusdc_v2 upgrade</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--warn-text)" }}>
            Auto-invalidated (#4)
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            1-line upgrade changes bytecode hash. Before re-attestation,{" "}
            <code>assert_attested</code> reverts <strong>#4 WasmHashMismatch</strong>. Live now:{" "}
            <code>{yusdc?.attestation?.passed ? "re-attested v2" : "locked"}</code>.
          </div>
          <div className="mono" style={{ fontSize: 11, marginTop: 6 }}>
            hash: {shortAddr(status.wasmHashes.yusdcV2, 8, 6)}
          </div>
        </div>

        <div className="step-box fail">
          <div className="metric-label">4. auth_first_fixture</div>
          <div style={{ fontWeight: 700, marginTop: 4, color: "var(--fail-text)" }}>
            Blocked (#{authFirst?.assertAttestedErrorCode ?? 14})
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            Calls <code>require_auth()</code> before amount check. Live status:{" "}
            <strong>{authFirst?.attestation?.overallStatus ?? "AuthBeforeAmountOrHostError"}</strong>{" "}
            → reverts <strong>#14 ProbeInconclusive</strong>.
          </div>
          <div className="mono" style={{ fontSize: 11, marginTop: 6 }}>
            contract: {shortAddr(status.contracts.authFirstFixture, 6, 4)}
          </div>
        </div>
      </div>

      {sc2 && sc2.txHashes.length > 0 && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12, fontSize: 12 }}>
          {sc2.txHashes.map((t) => (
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
        label="Try Borrow (DemoLender · yUSDC Collateral)"
      />
    </section>
  );
}

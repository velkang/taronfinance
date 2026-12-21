import { useState } from "react";
import type { StatusResponse } from "../api";
import { simulateCheckBorrow, submitDemoBorrow, toUnits, type BorrowResult } from "../borrowActions";
import type { NetworkCheckResult } from "../walletGuard";
import { IntegrationSnippet } from "./IntegrationSnippet";
import { ExtLink, Panel } from "./ui";

interface BorrowWidgetProps {
  status: StatusResponse;
  walletAddress: string | null;
  networkCheck: NetworkCheckResult | null;
}

/** Why signing is unavailable, or null when the signed borrow may run. Pure for testing. */
export function signingBlockReason(
  walletAddress: string | null,
  networkCheck: NetworkCheckResult | null,
  isDemoLenderCollateral: boolean,
): string | null {
  if (!isDemoLenderCollateral) return "Signed DemoLender.borrow uses yUSDC collateral; simulation works for all 4 assets.";
  if (!walletAddress) return "Connect a Testnet wallet in the top bar to sign. Simulation needs no wallet.";
  if (!networkCheck || networkCheck.mismatch) return "Signing blocked — switch Freighter to Stellar Testnet.";
  return null;
}

function ResultNote({ result }: { result: BorrowResult }) {
  return (
    <div className={`result tone-${result.kind}`} role="status" aria-live="polite">
      <div className="result-title">
        {result.title}
      </div>
      <div className="result-detail">{result.detail}</div>
      {result.txUrl && <ExtLink href={result.txUrl}>View on stellar.expert</ExtLink>}
    </div>
  );
}

export function BorrowWidget({ status, walletAddress, networkCheck }: BorrowWidgetProps) {
  const [token, setToken] = useState(status.contracts.yusdcFixture);
  const [collateral, setCollateral] = useState("100");
  const [debt, setDebt] = useState("10");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BorrowResult | null>(null);

  const blockReason = signingBlockReason(walletAddress, networkCheck, token === status.contracts.yusdcFixture);

  async function run(kind: "simulate" | "borrow") {
    const col = toUnits(collateral, 1);
    const dbt = toUnits(debt, 0);
    if (col === null || dbt === null) {
      setResult({ kind: "fail", title: "Enter valid amounts", detail: "Collateral must be ≥ 1 and debt ≥ 0 (TaronError #24 InvalidAmount)." });
      return;
    }
    setBusy(true);
    setResult(null);
    const res =
      kind === "simulate"
        ? await simulateCheckBorrow(status, walletAddress ?? status.globalConfig.admin, token, col, dbt)
        : walletAddress && !blockReason
          ? await submitDemoBorrow(status, walletAddress, col, dbt)
          : { kind: "fail" as const, title: "Signing blocked", detail: blockReason ?? "" };
    setResult(res);
    setBusy(false);
  }

  return (
    <div className="split">
      <Panel id="workbench" kicker="TESTNET ONLY" title="Try check_borrow live">
        <p className="panel-lead">
          Simulate any registered testnet asset with no wallet, or connect a Testnet wallet to sign
          an atomic <code>DemoLender.borrow</code>.
        </p>
        <div className="form-grid">
          <label className="field full">
            <span>Collateral asset</span>
            <select value={token} onChange={(e) => { setToken(e.target.value); setResult(null); }}>
              <option value={status.contracts.yusdcFixture}>yUSDC fixture (v2 · DemoLender)</option>
              <option value={status.contracts.nativeXlmSac}>Native XLM SAC</option>
              <option value={status.contracts.circleUsdcSac}>Circle Testnet USDC SAC</option>
              <option value={status.contracts.authFirstFixture}>Auth-first fixture (expect #14)</option>
            </select>
          </label>
          <label className="field">
            <span>Collateral amount</span>
            <input type="number" min="1" step="1" inputMode="numeric" value={collateral} onChange={(e) => setCollateral(e.target.value)} />
          </label>
          <label className="field">
            <span>Debt (quote)</span>
            <input type="number" min="0" step="1" inputMode="numeric" value={debt} onChange={(e) => setDebt(e.target.value)} />
          </label>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => void run("simulate")} disabled={busy}>
            {busy ? "Working…" : "Simulate check_borrow"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void run("borrow")} disabled={busy || blockReason !== null}>
            Sign borrow (DemoLender)
          </button>
        </div>
        {blockReason && <p className="muted small">{blockReason}</p>}
        {result && <ResultNote result={result} />}
      </Panel>
      <IntegrationSnippet status={status} />
    </div>
  );
}
